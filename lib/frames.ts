// Takes pictures out of a video the app holds in memory, with the web view's own player.

export interface Shot { at: number; jpeg: string }

/** Ubuntu and others leave H.264 out until asked. */
const LINUX = typeof navigator !== 'undefined' && /Linux/.test(navigator.userAgent);
export const failed = () => new Error(`The picture of this video could not be read on this computer.${LINUX ? ' It may lack H.264 video: install the package gstreamer1.0-libav, then restart the app.' : ''}`);

/** Lets the page do other things for a while. Timers hardly run in a covered window, and not at all with the display off. */
export const pause = (ms = 0) => new Promise<void>((resolve) => {
  const until = performance.now() + ms;
  const c = new MessageChannel();
  c.port1.onmessage = () => {
    if (performance.now() < until) return c.port2.postMessage(0);
    c.port1.close();
    resolve();
  };
  c.port2.postMessage(0);
});

/** Opens a video for as long as `work` runs. `see` goes to a second and draws that picture on a canvas. */
export async function withVideo<T>(data: ArrayBuffer, work: (see: (at: number, canvas: HTMLCanvasElement) => Promise<void>, length: number) => Promise<T>): Promise<T> {
  const url = URL.createObjectURL(new Blob([data], { type: 'video/mp4' }));
  const video = document.createElement('video');
  Object.assign(video, { muted: true, playsInline: true, preload: 'auto' });
  video.style.cssText = 'position:fixed;width:2px;height:2px;opacity:0.01;pointer-events:none';
  video.setAttribute('aria-hidden', 'true');
  const wait = (event: string, go: () => void) => new Promise<void>((resolve, reject) => {
    const done = (then: () => void) => () => { clearTimeout(timer); video.removeEventListener(event, ok); video.removeEventListener('error', bad); then(); };
    const ok = done(resolve);
    const bad = done(() => reject(failed()));
    const timer = setTimeout(bad, 20_000);
    video.addEventListener(event, ok);
    video.addEventListener('error', bad);
    go();
  });
  try {
    await wait('loadeddata', () => { video.src = url; });
    return await work(async (at, canvas) => {
      await wait('seeked', () => { video.currentTime = at; });
      const g = canvas.getContext('2d', { willReadFrequently: true })!;
      // The whole picture, also of an upright video.
      const scale = Math.min(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
      const [w, h] = [video.videoWidth * scale, video.videoHeight * scale];
      // Whether there was a picture to draw. The web view does not say so, but leaves the canvas empty.
      const draw = () => {
        g.clearRect(0, 0, canvas.width, canvas.height);
        g.drawImage(video, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
        return g.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3] > 0;
      };
      for (let tries = 0; !draw(); tries++) {
        // Better no answer than one from empty pictures.
        if (tries === 10) throw failed();
        await pause(60);
        // While the display of a Mac is off, the first picture only comes late. On Linux none comes until the video is
        // part of the page.
        if (tries === 3) {
          document.body.append(video);
          await wait('seeked', () => { video.currentTime = Math.max(0, at - 0.02); });
        }
      }
      g.globalCompositeOperation = 'destination-over';
      g.fillStyle = 'black';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.globalCompositeOperation = 'source-over';
    }, video.duration);
  } finally {
    video.removeAttribute('src');
    video.load();
    video.remove();
    URL.revokeObjectURL(url);
  }
}

export function canvasOf(width: number, height: number) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}

export const jpegOf = (c: HTMLCanvasElement) => c.toDataURL('image/jpeg', 0.85).split(',')[1];

/** The picture in greys, one byte per dot. */
export function greys(c: HTMLCanvasElement): Uint8Array {
  const { data } = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height);
  const out = new Uint8Array(data.length / 4);
  for (let i = 0; i < out.length; i++) out[i] = (data[i * 4] * 3 + data[i * 4 + 1] * 6 + data[i * 4 + 2]) / 10;
  return out;
}

/** The share of the picture that changed. */
export function difference(a: Uint8Array, b: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 24) n++;
  return n / a.length;
}

const plain = (p: Uint8Array) => {
  const mean = p.reduce((n, x) => n + x, 0) / p.length;
  return p.reduce((n, x) => n + (x - mean) ** 2, 0) / p.length < 64;
};

/**
 * Which pictures of a series are worth a look. The last one before the screen changes is the fullest: the slide is
 * built up, the code typed. Near-copies are left out, and when there are too many, those most like the one before.
 */
export async function moments(pictures: Uint8Array[], most: number, breathe: () => Promise<void> = async () => {}): Promise<number[]> {
  const kept: number[] = [];
  let last: number | null = null;
  for (let i = 0; i < pictures.length; i++) {
    if (i % 25 === 0) await breathe();
    const end = i === pictures.length - 1;
    const cut = !end && difference(pictures[i], pictures[i + 1]) > 0.12;
    // Little by little, as when typing: looked at now and then.
    const grown: boolean = last === null ? i >= 5 : i - last >= 10 && difference(pictures[i], pictures[last]) > 0.03;
    if (!(cut || end || grown) || plain(pictures[i])) continue;
    if (kept.every((k) => difference(pictures[i], pictures[k]) > 0.03)) kept.push(i);
    last = i;
  }
  const gain = kept.map((k, n) => (n ? difference(pictures[k], pictures[kept[n - 1]]) * Math.min(8, k - kept[n - 1]) : Infinity));
  while (kept.length > most) {
    const n = gain.indexOf(Math.min(...gain));
    kept.splice(n, 1);
    gain.splice(n, 1);
    if (kept[n] !== undefined && n) gain[n] = difference(pictures[kept[n]], pictures[kept[n - 1]]) * Math.min(8, kept[n] - kept[n - 1]);
  }
  return kept;
}

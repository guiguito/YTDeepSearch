// Takes pictures out of a video the app holds in memory, with the web view's own player.

export interface Shot { at: number; jpeg: string }

const failed = () => new Error('The picture of this video could not be read on this computer.');

/** Opens a video for as long as `work` runs. `see` goes to a second and draws that picture on a canvas. */
export async function withVideo<T>(data: ArrayBuffer, work: (see: (at: number, canvas: HTMLCanvasElement) => Promise<void>, length: number) => Promise<T>): Promise<T> {
  const url = URL.createObjectURL(new Blob([data], { type: 'video/mp4' }));
  const video = document.createElement('video');
  Object.assign(video, { muted: true, playsInline: true, preload: 'auto' });
  // On Linux a video draws nothing unless it is part of the page.
  video.style.cssText = 'position:fixed;width:2px;height:2px;opacity:0.01;pointer-events:none';
  video.setAttribute('aria-hidden', 'true');
  document.body.append(video);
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
      g.fillStyle = 'black';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(video, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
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

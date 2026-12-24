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

/**
 * Draws the picture of each of these seconds on the canvas, whole and in the middle, and calls `each`. Decodes the
 * file itself: a <video> says it has moved before its picture has, and in a covered window may stay on an old one.
 */
export async function pictures(data: ArrayBuffer, seconds: (length: number) => number[], canvas: HTMLCanvasElement, each: (at: number) => void): Promise<void> {
  const { BufferSource, Input, MP4, VideoSampleSink } = await import('mediabunny');
  const input = new Input({ formats: [MP4], source: new BufferSource(data) });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) throw failed();
    const at = seconds(await track.computeDuration());
    const g = canvas.getContext('2d', { willReadFrequently: true })!;
    let n = 0;
    for await (const picture of new VideoSampleSink(track).samplesAtTimestamps(at)) {
      // Better no answer than one from missing pictures.
      if (!picture) throw failed();
      const scale = Math.min(canvas.width / picture.displayWidth, canvas.height / picture.displayHeight);
      const [w, h] = [picture.displayWidth * scale, picture.displayHeight * scale];
      g.fillStyle = 'black';
      g.fillRect(0, 0, canvas.width, canvas.height);
      picture.draw(g, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      picture.close();
      each(at[n++]);
    }
  } finally {
    input.dispose();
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

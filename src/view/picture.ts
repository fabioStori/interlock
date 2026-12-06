// Crops a painting to the grid, brightens it a little, and reads each piece's colours.
import type { Overpaint } from '../core/earlier';
import { cropOf } from '../core/marks';
import { pictureSize } from './quality';

export interface Picture { canvas: HTMLCanvasElement; sketch: HTMLCanvasElement; looks: Float32Array[]; colors: number[] }

const cache = new Map<string, Promise<HTMLImageElement>>();
export function loadImage(url: string): Promise<HTMLImageElement> {
  let p = cache.get(url);
  if (!p) {
    const img = new Image();
    img.src = url;
    p = img.decode().then(() => img);
    cache.set(url, p);
  }
  return p;
}

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const cube = (v: number) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
/** Colours as the eye compares them. */
function lab(R: number, G: number, B: number): [number, number, number] {
  const r = linear(R), g = linear(G), b = linear(B);
  const x = cube((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.9505), y = cube(r * 0.2126 + g * 0.7152 + b * 0.0722), z = cube((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function surface(w: number, h: number, readBack = false) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d', { willReadFrequently: readBack })! };
}

/** Milliseconds the last picture took to prepare, for the painting log. */
export let preparedMs = 0;
export function preparePicture(img: HTMLImageElement | HTMLCanvasElement, rows: number, cols: number): Picture {
  const t0 = performance.now();
  try { return prepare(img, rows, cols); } finally { preparedMs = performance.now() - t0; }
}
function prepare(img: HTMLImageElement | HTMLCanvasElement, rows: number, cols: number): Picture {
  const cell = Math.min(256, Math.floor(1536 / cols)), w = cols * cell, h = rows * cell;
  const crop = img instanceof HTMLImageElement ? cropOf(img.naturalWidth, img.naturalHeight, rows, cols) : cropOf(img.width, img.height, rows, cols);
  const a = surface(w, h);
  // Dark paintings are lifted more, so every board reads at a glance.
  const probe = surface(16, 16, true);
  probe.g.drawImage(img, 0, 0, 16, 16);
  const px = probe.g.getImageData(0, 0, 16, 16).data;
  let light = 0;
  for (let i = 0; i < px.length; i += 4) light += (px[i]! * 0.3 + px[i + 1]! * 0.59 + px[i + 2]! * 0.11) / 255 / 256;
  a.g.filter = `brightness(${Math.min(1.5, Math.max(1.02, 0.54 / light)).toFixed(2)}) saturate(1.4) contrast(1.04)`;
  a.g.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);

  // Colours are always read at full size, so Light plays exactly like Full; only what is drawn is smaller.
  const looks = measure(a.c, rows, cols), k = pictureSize().scale;
  if (k >= 1) return { canvas: a.c, sketch: sketchOf(a.c), ...looks };
  const s = surface(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
  s.g.drawImage(a.c, 0, 0, s.c.width, s.c.height);
  return { canvas: s.c, sketch: sketchOf(s.c), ...looks };
}

/** The pencil-grey underdrawing of a prepared picture. */
function sketchOf(c: HTMLCanvasElement): HTMLCanvasElement {
  const b = surface(c.width, c.height);
  b.g.filter = 'grayscale(1) contrast(1.15) brightness(1.2)';
  b.g.drawImage(c, 0, 0);
  return b.c;
}

/** The reference as it was before: each block painted over with another passage of the picture, its edges feathered. */
export function overpainted(p: Picture, cols: number, parts: readonly Overpaint[]): { canvas: HTMLCanvasElement; sketch: HTMLCanvasElement } {
  const cell = p.canvas.width / cols, out = surface(p.canvas.width, p.canvas.height);
  out.g.drawImage(p.canvas, 0, 0);
  for (const o of parts) {
    const pad = Math.round(cell * 0.18), w = o.w * cell + pad * 2, h = o.h * cell + pad * 2, patch = surface(w, h), fade = surface(w, h);
    patch.g.save();
    if (o.flip) { patch.g.translate(w, 0); patch.g.scale(-1, 1); }
    patch.g.drawImage(p.canvas, o.fromX * cell - pad, o.fromY * cell - pad, w, h, 0, 0, w, h);
    patch.g.restore();
    // Rings of faint black, each a little smaller, make a soft edge; no canvas filter, so Safari draws it the same.
    const steps = 8;
    fade.g.fillStyle = `rgba(0,0,0,${1 / steps})`;
    fade.g.globalCompositeOperation = 'lighter'; // the rings add up, to solid in the middle
    for (let k = 0; k < steps; k++) { const i = (pad * 2 * k) / steps; fade.g.fillRect(i, i, w - i * 2, h - i * 2); }
    patch.g.globalCompositeOperation = 'destination-in';
    patch.g.drawImage(fade.c, 0, 0);
    out.g.drawImage(patch.c, o.x * cell - pad, o.y * cell - pad);
  }
  return { canvas: out.c, sketch: sketchOf(out.c) };
}

/** Each piece's colours, read from a prepared picture. */
export function measure(c: HTMLCanvasElement, rows: number, cols: number): Pick<Picture, 'looks' | 'colors'> {
  const N = 16, small = surface(cols * N, rows * N, true);
  small.g.drawImage(c, 0, 0, cols * N, rows * N);
  const looks: Float32Array[] = [], colors: number[] = [];
  for (let p = 0; p < rows * cols; p++) {
    const d = small.g.getImageData((p % cols) * N, Math.floor(p / cols) * N, N, N).data, look = new Float32Array(48);
    let r = 0, g = 0, bl = 0;
    for (let i = 0; i < d.length; i += 4) {
      const R = d[i]! / 255, G = d[i + 1]! / 255, B = d[i + 2]! / 255, at = (Math.floor(i / 4 / N / 4) * 4 + Math.floor(((i / 4) % N) / 4)) * 3;
      r += R; g += G; bl += B;
      lab(R, G, B).forEach((v, k) => { look[at + k]! += v / 16; });
    }
    looks.push(look);
    // Splashes use the piece's colour, pushed brighter so they read against the table.
    const n = d.length / 4, rgb = [r / n, g / n, bl / n], mean = (rgb[0]! + rgb[1]! + rgb[2]!) / 3;
    const [x, y, z] = rgb.map((v) => Math.round(255 * Math.min(1, Math.max(0, mean + (v - mean) * 2 + 0.22))));
    colors.push((x! << 16) | (y! << 8) | z!);
  }
  return { looks, colors };
}

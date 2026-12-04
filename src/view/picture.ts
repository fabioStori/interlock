// Crops a painting to the grid, brightens it a little, and reads each piece's colours.
import { cropOf } from '../core/marks';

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

export function preparePicture(img: HTMLImageElement | HTMLCanvasElement, rows: number, cols: number): Picture {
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

  const b = surface(w, h); // pencil-grey underdrawing
  b.g.filter = 'grayscale(1) contrast(1.15) brightness(1.2)';
  b.g.drawImage(a.c, 0, 0);

  return { canvas: a.c, sketch: b.c, ...measure(a.c, rows, cols) };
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

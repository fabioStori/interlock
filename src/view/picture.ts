// Crops a painting to the grid, brightens it a little, and reads each piece's colour.
import { cropOf } from '../core/marks';
import type { Layout } from '../core/layout';

export interface Picture { canvas: HTMLCanvasElement; sketch: HTMLCanvasElement; families: number[]; colors: number[] }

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

function surface(w: number, h: number, readBack = false) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d', { willReadFrequently: readBack })! };
}

export function preparePicture(img: HTMLImageElement, rows: number, cols: number, layout?: Layout): Picture {
  const cell = Math.min(256, Math.floor(1536 / cols)), w = cols * cell, h = rows * cell;
  const crop = cropOf(img.naturalWidth, img.naturalHeight, rows, cols);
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

  const N = 16, small = surface(cols * N, rows * N, true);
  small.g.drawImage(a.c, 0, 0, cols * N, rows * N);
  const families: number[] = [], colors: number[] = [];
  for (let p = 0; p < rows * cols; p++) {
    const d = small.g.getImageData((p % cols) * N, Math.floor(p / cols) * N, N, N).data, votes = [0, 0, 0, 0, 0];
    let r = 0, g = 0, bl = 0;
    for (let i = 0; i < d.length; i += 4) {
      const R = d[i]! / 255, G = d[i + 1]! / 255, B = d[i + 2]! / 255, max = Math.max(R, G, B), min = Math.min(R, G, B), ch = max - min;
      r += R; g += G; bl += B;
      if (ch < 0.1) { votes[4]! += 0.1; continue; }
      const hue = (max === R ? ((G - B) / ch + 6) % 6 : max === G ? (B - R) / ch + 2 : (R - G) / ch + 4) * 60;
      votes[hue < 28 || hue > 320 ? 0 : hue < 62 ? 1 : hue < 165 ? 2 : 3]! += ch;
    }
    families.push(votes.indexOf(Math.max(...votes)));
    // Splashes use the piece's colour, pushed brighter so they read against the table.
    const n = d.length / 4, rgb = [r / n, g / n, bl / n], mean = (rgb[0]! + rgb[1]! + rgb[2]!) / 3;
    const [x, y, z] = rgb.map((v) => Math.round(255 * Math.min(1, Math.max(0, mean + (v - mean) * 2 + 0.22))));
    colors.push((x! << 16) | (y! << 8) | z!);
  }
  if (layout) for (let p = 0; p < rows * cols; p++) if (!layout.has(p)) for (const s of [a, b]) s.g.clearRect((p % cols) * cell, Math.floor(p / cols) * cell, cell, cell);
  return { canvas: a.c, sketch: b.c, families, colors };
}

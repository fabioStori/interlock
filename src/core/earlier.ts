// Pentimento: parts of the reference show the painting as it was, before the painter changed it. The pieces show it as it is.
import { difference } from './alike.ts';
import { makeRng } from './cut.ts';

/** A block of places the reference shows painted over with another passage of the same painting, from `fromX`, `fromY`. */
export interface Overpaint { x: number; y: number; w: number; h: number; fromX: number; fromY: number; flip: boolean }

/** How many parts are painted over: three at the boss, fewer while practising. */
export const earlierCount = (strength = 1): number => Math.max(1, Math.round(3 * strength));

/** Blocks of whole places inside the canvas, a place apart from each other; each takes the passage least like it of a few tried. */
export function overpaints(cells: readonly number[], rows: number, cols: number, n: number, seed: number, looks?: readonly ArrayLike<number>[]): Overpaint[] {
  const rng = makeRng(seed ^ 0x9e11), set = new Set(cells), w = cols >= 6 ? 2 : 1, h = rows >= 5 ? 2 : 1;
  const fits = (x: number, y: number) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!set.has((y + j) * cols + x + i)) return false; return true; };
  const spots: [number, number][] = [];
  for (let y = 0; y + h <= rows; y++) for (let x = 0; x + w <= cols; x++) if (fits(x, y)) spots.push([x, y]);
  for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [spots[i], spots[j]] = [spots[j]!, spots[i]!]; }
  const unlike = (x: number, y: number, fx: number, fy: number) => {
    if (!looks) return 0;
    let d = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = looks[(y + j) * cols + x + i], b = looks[(fy + j) * cols + fx + i]; if (a && b) d += difference(a, b); }
    return d;
  };
  const out: Overpaint[] = [];
  for (const [x, y] of spots) {
    if (out.length >= n) break;
    if (out.some((o) => Math.abs(o.x - x) < w + 1 && Math.abs(o.y - y) < h + 1)) continue;
    let best: [number, number] | null = null, bestD = -1;
    for (let k = 0; k < 8; k++) {
      const fx = Math.floor(rng() * (cols - w + 1)), fy = Math.floor(rng() * (rows - h + 1));
      if (Math.max(Math.abs(fx - x), Math.abs(fy - y)) < 2) continue;
      const d = unlike(x, y, fx, fy);
      if (d > bestD) { bestD = d; best = [fx, fy]; }
    }
    if (best) out.push({ x, y, w, h, fromX: best[0], fromY: best[1], flip: rng() < 0.5 });
  }
  return out;
}

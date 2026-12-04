// Which pieces look alike. Each piece has a look: the colours of a 4 × 4 grid over it, in Lab.
import { makeRng } from './cut.ts';

/** Closer than this, two pieces cannot be told apart at a glance. */
export const ALIKE = 13;
/** How many of a kind a level keeps, and the most of a level that is painted in. */
export const KEEP = 3, PAINTED = 0.25;

export function difference(a: ArrayLike<number> | undefined, b: ArrayLike<number> | undefined): number {
  if (!a || !b) return 0;
  let sum = 0;
  for (let i = 0; i < a.length; i += 3) sum += Math.hypot(a[i]! - b[i]!, a[i + 1]! - b[i + 1]!, a[i + 2]! - b[i + 2]!);
  return sum / (a.length / 3);
}

/** The candidates that look most like a piece, best first. */
export function closest(looks: readonly ArrayLike<number>[] | undefined, p: number, among: readonly number[], n: number): number[] {
  return among.map((q) => ({ q, d: difference(looks?.[p], looks?.[q]) })).sort((x, y) => x.d - y.d || x.q - y.q).slice(0, n).map((x) => x.q);
}

/** Up to n pieces that look most like each other. */
export function mostAlike(looks: readonly ArrayLike<number>[] | undefined, among: readonly number[], n: number): number[] {
  if (!looks) return among.slice(0, n);
  let best: number[] = [], least = Infinity;
  for (const p of among) {
    const group = closest(looks, p, among, n), total = group.reduce((a, q) => a + difference(looks[p], looks[q]), 0);
    if (total < least) { least = total; best = group; }
  }
  return best;
}

/** Pieces beyond the first few of each look: the ones a level starts with already painted in. */
export function spareLooks(looks: readonly ArrayLike<number>[] | undefined, cells: readonly number[], seed: number): number[] {
  if (!looks) return [];
  const left = new Set(cells), out: { group: number; p: number }[] = [], rng = makeRng(seed);
  for (let g = 0; ; g++) {
    let best: number[] = [];
    for (const p of left) {
      const group = [...left].filter((q) => difference(looks[p], looks[q]) < ALIKE);
      if (group.length > best.length) best = group;
    }
    if (best.length <= KEEP) break;
    for (const p of best) left.delete(p);
    const order = best.map((p) => ({ p, k: rng() })).sort((x, y) => x.k - y.k).map((x) => x.p);
    for (const p of order.slice(KEEP)) out.push({ group: g, p });
  }
  return out.slice(0, Math.floor(cells.length * PAINTED)).map((x) => x.p);
}

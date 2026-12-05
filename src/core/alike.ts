// Which pieces look alike. Each piece has a look: the colours of a 4 × 4 grid over it, in Lab.

/** Closer than this, two pieces cannot be told apart at a glance. */
export const ALIKE = 13;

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

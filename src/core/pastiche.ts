// Pastiche: two paintings cut the same way. A piece of the second pays by how close its colours are to the first's at that place.

/** For each piece, from 0 (they clash) to 1 (the same colours): the mean colour distance over its parts. */
export function closeness(a: readonly ArrayLike<number>[], b: readonly ArrayLike<number>[]): number[] {
  return a.map((x, p) => {
    const y = b[p];
    if (!y) return 0;
    let d = 0, n = 0;
    for (let i = 0; i + 2 < x.length; i += 3, n++) d += Math.hypot(x[i]! - y[i]!, x[i + 1]! - y[i + 1]!, x[i + 2]! - y[i + 2]!);
    return Math.max(0, Math.min(1, 1 - d / Math.max(1, n) / 60));
  });
}

/** What a piece of the second painting adds to a placement. */
export const pastichePay = (close: number): number => Math.round(90 * close - 30);
/** Share of pieces that come out showing the second painting. */
export const SECOND_SHARE = 0.4;
/** What a gold piece of a wall of paintings adds. */
export const GOLD_LEAF = 25;

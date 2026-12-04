// The painting comes alive: parts of a painting that help once they are finished.
import type { Subject } from './marks.ts';

export type Kind = 'sky' | 'water' | 'greenery' | 'figures';
export const KINDS: Kind[] = ['figures', 'greenery', 'sky', 'water'];
/** What each part does once it is finished, for the rest of the level. */
export const ALIVE: Record<Kind, { name: string; text: string }> = {
  sky: { name: 'The sky clears', text: '+8 seconds' },
  water: { name: 'The water flows', text: '2 loose pieces float home' },
  greenery: { name: 'The leaves grow', text: '+15 paint for each piece placed' },
  figures: { name: 'The figures stir', text: '+1 multiplier' },
};
export const SKY_SECONDS = 8, FLOATS = 2, FLOAT_PAINT = 10, LEAF_PAINT = 15;
/** Fewer cells than this make no part. */
export const LEAST_CELLS = 3;

/** The average colour of a piece, as Lab. */
function mean(look: ArrayLike<number>): [number, number, number] {
  let L = 0, a = 0, b = 0;
  const n = look.length / 3;
  for (let i = 0; i < look.length; i += 3) { L += look[i]!; a += look[i + 1]!; b += look[i + 2]!; }
  return [L / n, a / n, b / n];
}

/** The part each cell belongs to, if any: figures and greenery from the marks, then sky and water by colour. */
export function regionsOf(looks: readonly ArrayLike<number>[] | undefined, rows: number, cols: number, marks: Partial<Record<Subject, number[]>> = {}): (Kind | null)[] {
  const out: (Kind | null)[] = Array.from({ length: rows * cols }, () => null), face = new Set(marks.face ?? []), tree = new Set(marks.tree ?? []);
  for (let p = 0; p < rows * cols; p++) {
    if (face.has(p)) { out[p] = 'figures'; continue; }
    if (tree.has(p)) { out[p] = 'greenery'; continue; }
    const look = looks?.[p];
    if (!look) continue;
    const [L, a, b] = mean(look), chroma = Math.hypot(a, b), hue = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360, high = Math.floor(p / cols) < rows / 2;
    const blue = chroma > 7 && hue > 195 && hue < 300, green = chroma > 8 && hue > 100 && hue <= 195, pale = L > 76 && chroma < 16;
    if (green) out[p] = 'greenery';
    else if (blue || (pale && high)) out[p] = high ? 'sky' : 'water';
  }
  for (const k of KINDS) if (out.filter((x) => x === k).length < LEAST_CELLS) for (let p = 0; p < out.length; p++) if (out[p] === k) out[p] = null;
  return out;
}

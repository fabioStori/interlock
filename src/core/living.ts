// The painting comes alive: parts of a painting that help once they are finished.
import type { Part } from './marks.ts';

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

/** The part each cell belongs to, if any, from the marks alone: figures (with their faces), greenery (trees and green fields), sky and water. */
export function regionsOf(cells: Partial<Record<Part, readonly number[]>>, n: number): (Kind | null)[] {
  const out: (Kind | null)[] = Array.from({ length: n }, () => null);
  const set = (list: readonly number[] | undefined, k: Kind) => { for (const p of list ?? []) if (p < n && !out[p]) out[p] = k; };
  set(cells.face, 'figures'); set(cells.figure, 'figures'); set(cells.tree, 'greenery'); set(cells.sky, 'sky'); set(cells.water, 'water'); set(cells.field, 'greenery');
  for (const k of KINDS) if (out.filter((x) => x === k).length < LEAST_CELLS) for (let p = 0; p < out.length; p++) if (out[p] === k) out[p] = null;
  return out;
}

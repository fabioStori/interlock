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

// ---- The painting comes alive, the other way round: a part stirs, and must be finished in time.
/** The most places in one part that stirs: bigger parts are cut in two, left and right. */
export const STIR_MOST = 8;
/** Seconds into a level before the first part stirs, and between one part and the next. */
export const STIR_FIRST = 8, STIR_GAP = 5;
/** Seconds a stirring part gives on top of those for each empty place. */
export const STIR_BASE = 6;
/** The parts that can stir on a level: the cells of each kind, and the rest, each cut in two until small enough. */
export function stirParts(cells: readonly number[], regions: readonly (Kind | null)[] | undefined, cols: number, most = STIR_MOST): number[][] {
  const by = new Map<string, number[]>();
  for (const p of [...cells].sort((a, b) => a - b)) { const k = regions?.[p] ?? 'rest'; by.set(k, [...(by.get(k) ?? []), p]); }
  const out: number[][] = [], cut = (part: number[]): void => {
    if (part.length <= most) { if (part.length >= 2) out.push(part); return; }
    const s = [...part].sort((a, b) => (a % cols) - (b % cols) || a - b), half = Math.ceil(s.length / 2);
    cut(s.slice(0, half).sort((a, b) => a - b));
    cut(s.slice(half).sort((a, b) => a - b));
  };
  for (const k of [...KINDS, 'rest']) { const part = by.get(k); if (part) cut(part); }
  return out;
}
/** Seconds a part gets to be finished, with so many places still empty: more at a gentle strength. */
export const stirTime = (open: number, per: number, strength = 1): number => Math.round(STIR_BASE + open * per * (1 + (1 - strength) * 1.5));

/** The part each cell belongs to, if any, from the marks alone: figures (with their faces), greenery (trees and green fields), sky and water. */
export function regionsOf(cells: Partial<Record<Part, readonly number[]>>, n: number): (Kind | null)[] {
  const out: (Kind | null)[] = Array.from({ length: n }, () => null);
  const set = (list: readonly number[] | undefined, k: Kind) => { for (const p of list ?? []) if (p < n && !out[p]) out[p] = k; };
  set(cells.face, 'figures'); set(cells.figure, 'figures'); set(cells.tree, 'greenery'); set(cells.sky, 'sky'); set(cells.water, 'water'); set(cells.field, 'greenery');
  for (const k of KINDS) if (out.filter((x) => x === k).length < LEAST_CELLS) for (let p = 0; p < out.length; p++) if (out[p] === k) out[p] = null;
  return out;
}

// Mixing paintings: a part borrowed from a painting you hung, and a patron's commission. Pure rules, no DOM.
import { KINDS, LEAST_CELLS, type Kind } from './living.ts';
import type { Layout } from './layout.ts';
import type { Subject } from './marks.ts';

/** What a gold piece of a wall of paintings adds. */
export const GOLD_LEAF = 25;
/** What a borrowed piece adds on top of the 10 every piece pays: double paint. */
export const BORROWED_PAINT = 10;
/** What a commission done with no mistakes and nothing grey pays. */
export const COMMISSION_PRIZE = 3;

/** A part of this painting swapped for the same cells of another. */
export interface Borrow { kind: Kind; from: string }
/** A patron's request: an area of this painting from another one. */
export interface Commission { from: string; area: Area; prize: number }
export type Area = 'figures' | 'trees' | 'window';

export const KIND_WORDS: Record<Kind, { the: string; a: string }> = {
  sky: { the: 'The sky', a: 'a sky' },
  water: { the: 'The water', a: 'water' },
  greenery: { the: 'The greenery', a: 'greenery' },
  figures: { the: 'The figures', a: 'figures' },
};
export const AREA_WORDS: Record<Area, string> = { figures: 'the figures from', trees: 'the trees from', window: 'a window onto' };

/** The name a painting with a borrowed part hangs under. */
export const mixTitle = (title: string, b: Borrow, artist: string): string => `${title}, with ${KIND_WORDS[b.kind].a} by ${artist}`;

/** For each part of this painting, the other painting whose same part covers most of the same cells, if one covers enough. */
export function borrowable(mine: readonly (Kind | null)[], cells: readonly number[], others: readonly { id: string; regions: readonly (Kind | null)[] }[]): { kind: Kind; from: string; cells: number[] }[] {
  const out: { kind: Kind; from: string; cells: number[] }[] = [];
  for (const kind of KINDS) {
    const here = cells.filter((p) => mine[p] === kind);
    if (here.length < LEAST_CELLS) continue;
    let best: string | null = null, most = 0.25;
    for (const o of others) {
      const share = here.filter((p) => o.regions[p] === kind).length / here.length;
      if (share > most) { most = share; best = o.id; }
    }
    if (best) out.push({ kind, from: best, cells: here });
  }
  return out;
}

/** The cells a borrowed part takes: that part of this painting. */
export const borrowedCells = (mine: readonly (Kind | null)[], cells: readonly number[], kind: Kind): number[] => cells.filter((p) => mine[p] === kind);

/** Which area a commission asks for, from what the other painting shows here. */
export function areaOf(marks: Partial<Record<Subject, number[]>>, layout: Layout): Area {
  const n = layout.cells.length, fits = (list?: number[]) => !!list && list.length >= 1 && grow(list, layout).length <= n * 0.45;
  return fits(marks.face) ? 'figures' : fits(marks.tree) ? 'trees' : 'window';
}

/** The cells of a commission's area: the marked pieces and those around them, or a window of about a quarter of the canvas. */
export function areaCells(area: Area, marks: Partial<Record<Subject, number[]>>, layout: Layout, seed: number): number[] {
  if (area === 'figures' && marks.face?.length) return grow(marks.face, layout);
  if (area === 'trees' && marks.tree?.length) return grow(marks.tree, layout);
  const { rows, cols } = layout, h = Math.max(2, Math.round(rows / 2)), w = Math.max(2, Math.round(cols / 2)), r = (Math.imul(seed, 0x9e3779b1) >>> 0) / 2 ** 32;
  const top = Math.floor(r * (rows - h + 1)), left = Math.floor(((r * 7.31) % 1) * (cols - w + 1)), inside = new Set(layout.cells);
  const out: number[] = [];
  for (let y = top; y < top + h; y++) for (let x = left; x < left + w; x++) if (inside.has(y * cols + x)) out.push(y * cols + x);
  return out;
}

/** The pieces and the ones beside them, on the canvas. */
function grow(list: readonly number[], layout: Layout): number[] {
  const inside = new Set(layout.cells), out = new Set<number>();
  for (const p of list) if (inside.has(p)) { out.add(p); for (const q of layout.neighbours(p)) out.add(q); }
  return [...out].filter((p) => inside.has(p)).sort((a, b) => a - b);
}

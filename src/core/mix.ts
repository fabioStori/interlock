// Mixing paintings: a part borrowed from a painting you hung, and a patron's commission. Pure rules, no DOM.
// A sky takes the place of a sky, a green field of a green field, a whole face of a whole face: the other painting's part is moved and scaled onto this one's.
import { LEAST_CELLS } from './living.ts';
import type { Layout } from './layout.ts';
import { AREAS, PARTS, type Area, type Box, type Part, type Parts, type Thing } from './marks.ts';

/** What a gold piece of a wall of paintings adds. */
export const GOLD_LEAF = 25;
/** What a borrowed piece adds on top of the 10 every piece pays: double paint. */
export const BORROWED_PAINT = 10;
/** What a commission done with no mistakes and nothing grey pays. */
export const COMMISSION_PRIZE = 3;

/** A part of this painting taken from another. */
export interface Borrow { kind: Part; from: string }
/** A patron's request: a part of this painting from another one. */
export interface Commission { from: string; area: Part; prize: number }
/** A part saved by an older version may no longer exist. */
export const isPart = (k: unknown): k is Part => PARTS.includes(k as Part);

export const KIND_WORDS: Record<Part, { the: string; a: string }> = {
  sky: { the: 'The sky', a: 'a sky' },
  water: { the: 'The water', a: 'water' },
  field: { the: 'The green fields', a: 'green fields' },
  gold: { the: 'The golden fields', a: 'golden fields' },
  tree: { the: 'The trees', a: 'trees' },
  figure: { the: 'The figures', a: 'figures' },
  face: { the: 'The faces', a: 'faces' },
};

/** The name a painting with a borrowed part hangs under. */
export const mixTitle = (title: string, b: Borrow, artist: string): string => `${title}, with ${KIND_WORDS[b.kind].a} by ${artist}`;

/** A piece of another painting set into this one: that painting is drawn so its box `from` lands on `to`, seen only through these cells. */
export interface Graft { cells: number[]; from: Box; to: Box }
/** At most this share of the board is borrowed. */
export const MOST_BORROWED = 0.6;
/** No part is drawn larger or smaller than this, and a sky or sea is stretched at most this much one way. */
const ZOOM_IN = 3.5, ZOOM_OUT = 0.3, STRETCH = 1.6;
/** A face, figure or tree takes the place of one about its shape, drawn at most this much larger or smaller. */
const SHAPE = 0.6, THING_IN = 2.5, THING_OUT = 0.4;
/** Faces smaller than this share of a piece are too small to swap. */
const FACE_SIDE = 0.5;
/** Which parts are offered first, and asked for first. */
const OFFER: Part[] = ['sky', 'face', 'figure', 'water', 'field', 'gold', 'tree'];
const ASK: Part[] = ['figure', 'face', 'sky', 'water', 'field', 'gold', 'tree'];

/** The largest rectangle of whole cells in a set. */
export function largestBox(cells: readonly number[], layout: Pick<Layout, 'rows' | 'cols'>): Box | null {
  const { rows, cols } = layout, set = new Set(cells), heights = Array<number>(cols).fill(0);
  let best: Box | null = null, most = 0;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) heights[x] = set.has(y * cols + x) ? heights[x]! + 1 : 0;
    for (let x0 = 0; x0 < cols; x0++) {
      let h = Infinity;
      for (let x1 = x0; x1 < cols && heights[x1]; x1++) {
        h = Math.min(h, heights[x1]!);
        if ((x1 - x0 + 1) * h > most) { most = (x1 - x0 + 1) * h; best = { x: x0, y: y - h + 1, w: x1 - x0 + 1, h }; }
      }
    }
  }
  return best;
}
/** The groups of cells that touch side by side. */
function groups(cells: readonly number[], cols: number): number[][] {
  const left = new Set(cells), out: number[][] = [];
  for (const start of cells) {
    if (!left.delete(start)) continue;
    const group = [start];
    for (let i = 0; i < group.length; i++) {
      const p = group[i]!, x = p % cols;
      for (const q of [p - cols, p + cols, x > 0 ? p - 1 : -1, x < cols - 1 ? p + 1 : -1]) if (left.delete(q)) group.push(q);
    }
    out.push(group.sort((a, b) => a - b));
  }
  return out;
}
const around = (cells: readonly number[], cols: number): Box => {
  const xs = cells.map((p) => p % cols), ys = cells.map((p) => Math.floor(p / cols)), x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) + 1 - x, h: Math.max(...ys) + 1 - y };
};
const sorted = (list: Iterable<number>) => [...new Set(list)].sort((a, b) => a - b);

/** How another painting's part takes the place of this one's, or null if it cannot be done well. Lower cost is a closer fit. */
export function graftsFor(kind: Part, mine: Parts, theirs: Parts, layout: Pick<Layout, 'rows' | 'cols' | 'cells'>): { grafts: Graft[]; cost: number } | null {
  const n = layout.cells.length, { cols } = layout;
  if ((AREAS as Part[]).includes(kind)) {
    const here = mine.cells[kind as Area], from = largestBox(theirs.cells[kind as Area], layout);
    if (here.length < LEAST_CELLS || here.length > n * MOST_BORROWED || !from || from.w * from.h < 2) return null;
    let cost = 0;
    const grafts: Graft[] = [];
    for (const cells of groups(here, cols)) {
      const b = around(cells, cols), sx = b.w / from.w, sy = b.h / from.h, kx = Math.max(sx, sy / STRETCH), ky = Math.max(sy, sx / STRETCH);
      if (Math.max(kx, ky) > ZOOM_IN) return null;
      grafts.push({ cells, from, to: { x: b.x + (b.w - from.w * kx) / 2, y: b.y + (b.h - from.h * ky) / 2, w: from.w * kx, h: from.h * ky } });
      cost += (Math.abs(Math.log(kx / ky)) + Math.abs(Math.log(Math.sqrt(kx * ky))) * 0.5) * cells.length;
    }
    return { grafts, cost: cost / here.length };
  }
  const R = mine.things[kind as Thing], D = theirs.things[kind as Thing];
  if (!R.length || !D.length || sorted(R.flatMap((r) => r.cells)).length > n * MOST_BORROWED) return null;
  if (kind === 'face' && R.some((r) => Math.min(r.box.w, r.box.h) < FACE_SIDE)) return null;
  const uses = D.map(() => 0), grafts: Graft[] = [];
  let cost = 0;
  for (const r of [...R].sort((a, b) => b.box.w * b.box.h - a.box.w * a.box.h)) {
    let pick = -1, low = Infinity, zoom = 1;
    D.forEach((d, i) => {
      const s = Math.max(r.box.w / d.box.w, r.box.h / d.box.h);
      const shape = Math.abs(Math.log(r.box.w / r.box.h / (d.box.w / d.box.h)));
      if (s > THING_IN || s < THING_OUT || shape > SHAPE) return;
      const c = shape + Math.abs(Math.log(s)) * 0.6 + uses[i]! * 0.25;
      if (c < low) { low = c; pick = i; zoom = s; }
    });
    if (pick < 0) return null;
    uses[pick]!++;
    cost += low;
    const d = D[pick]!.box, cx = r.box.x + r.box.w / 2, cy = r.box.y + r.box.h / 2;
    grafts.push({ cells: r.cells, from: d, to: { x: cx - (d.w * zoom) / 2, y: cy - (d.h * zoom) / 2, w: d.w * zoom, h: d.h * zoom } });
  }
  // Where things overlap, each piece is drawn once, by the largest thing in it.
  const taken = new Set<number>();
  for (const g of grafts) { g.cells = g.cells.filter((p) => !taken.has(p)); g.cells.forEach((p) => taken.add(p)); }
  return { grafts: grafts.filter((g) => g.cells.length), cost: cost / R.length };
}

/** The cells a set of grafts takes. */
export const graftedCells = (grafts: readonly Graft[]): number[] => sorted(grafts.flatMap((g) => g.cells));

/** For each part of this painting, the other painting whose same part fits it best; at most four. */
export function borrowable(mine: Parts, layout: Pick<Layout, 'rows' | 'cols' | 'cells'>, others: readonly { id: string; parts: Parts }[]): { kind: Part; from: string; grafts: Graft[]; cost: number }[] {
  const out: { kind: Part; from: string; grafts: Graft[]; cost: number }[] = [];
  for (const kind of OFFER) {
    let best: { from: string; grafts: Graft[]; cost: number } | null = null;
    for (const o of others) {
      const g = graftsFor(kind, mine, o.parts, layout);
      if (g && (!best || g.cost < best.cost)) best = { from: o.id, ...g };
    }
    if (best && out.length < 4) out.push({ kind, from: best.from, grafts: best.grafts, cost: best.cost });
  }
  return out;
}

/** The borrow that fits best: the least stretched for each piece it covers, a larger part winning a near tie, sky first when two fit as well. */
export function bestBorrow(mine: Parts, layout: Pick<Layout, 'rows' | 'cols' | 'cells'>, others: readonly { id: string; parts: Parts }[]): Borrow | null {
  let best: { b: Borrow; k: number } | null = null;
  for (const b of borrowable(mine, layout, others)) {
    const size = b.grafts.reduce((n, g) => n + g.cells.length, 0), k = b.cost / Math.max(1, size) - Math.min(0.15, size / 400);
    if (!best || k < best.k - 1e-9) best = { b: { kind: b.kind, from: b.from }, k };
  }
  return best?.b ?? null;
}

/** The part a patron asks for: one both paintings have, figures first. */
export function areaOf(mine: Parts, theirs: Parts, layout: Pick<Layout, 'rows' | 'cols' | 'cells'>): Part | null {
  return ASK.find((k) => graftsFor(k, mine, theirs, layout)) ?? null;
}

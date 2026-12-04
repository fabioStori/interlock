// Where each subject is in a painting, drawn once on the uncropped image and read for any cut.
import type { Layout } from './layout.ts';

/** What the Eyes look for. */
export type Subject = 'face' | 'tree';
export const SUBJECTS: Subject[] = ['face', 'tree'];
/** Everything marked: things (each rectangle is one face, one figure or one tree) and areas (sky, water, green fields, golden fields of wheat or hay). */
export type Part = 'face' | 'figure' | 'tree' | 'sky' | 'water' | 'field' | 'gold';
export type Thing = 'face' | 'figure' | 'tree';
export type Area = 'sky' | 'water' | 'field' | 'gold';
export const PARTS: Part[] = ['sky', 'water', 'field', 'gold', 'tree', 'figure', 'face'];
export const THINGS: Thing[] = ['face', 'figure', 'tree'];
export const AREAS: Area[] = ['sky', 'water', 'field', 'gold'];
/** Rectangles [column, row, width, height] on a 24 × 18 grid over the whole image; halves are allowed. */
export type MarkRect = readonly [number, number, number, number];
export type Marks = Partial<Record<Part, MarkRect[]>>;
export const MARK_COLS = 24, MARK_ROWS = 18;
/** Above this share an Eye lights only the fullest cells; below the lower one the painting does not count. */
export const MOST = 0.45, LEAST = 0.1;
/** A piece shows a thing when it holds this much of the thing, or the thing fills this much of the piece: a face is never cut in half. */
const WHOLE: Record<Thing, { of: number; fill: number }> = { face: { of: 0.06, fill: 0.06 }, figure: { of: 0.15, fill: 0.3 }, tree: { of: 0.25, fill: 0.25 } };
/** A piece is sky, water or a field when that fills half of it, and no figure or tree stands in it. */
const AREA_FILL = 0.5, NO_FIGURE = 0.15, NO_TREE = 0.3;
const TREE_EYE = 0.18;

/** A box on the board, in cells. */
export interface Box { x: number; y: number; w: number; h: number }

/** The part of an image that fills a board, as used when the picture is prepared: cover, centred, a little high. */
export function cropOf(iw: number, ih: number, rows: number, cols: number): { x: number; y: number; w: number; h: number } {
  const cell = Math.min(iw / cols, ih / rows), w = cell * cols, h = cell * rows;
  return { x: (iw - w) / 2, y: (ih - h) * 0.4, w, h };
}

/** A marked rectangle on the board, in cells. */
export function onBoard([c, r, w, h]: MarkRect, iw: number, ih: number, rows: number, cols: number): Box {
  const k = cropOf(iw, ih, rows, cols), X = (m: number) => ((m / MARK_COLS) * iw - k.x) / k.w * cols, Y = (m: number) => ((m / MARK_ROWS) * ih - k.y) / k.h * rows;
  return { x: X(c), y: Y(r), w: X(c + w) - X(c), h: Y(r + h) - Y(r) };
}
const overlap = (a: Box, x: number, y: number) => Math.max(0, Math.min(a.x + a.w, x + 1) - Math.max(a.x, x)) * Math.max(0, Math.min(a.y + a.h, y + 1) - Math.max(a.y, y));
/** How much of each piece some boxes fill together. */
function filled(boxes: readonly Box[], layout: Layout): Map<number, number> {
  const S = 8, out = new Map<number, number>(), { cols } = layout;
  for (const p of layout.cells) {
    const x = p % cols, y = Math.floor(p / cols);
    if (!boxes.some((b) => overlap(b, x, y) > 0)) continue;
    let n = 0;
    for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) {
      const px = x + (i + 0.5) / S, py = y + (j + 0.5) / S;
      if (boxes.some((b) => px >= b.x && px < b.x + b.w && py >= b.y && py < b.y + b.h)) n++;
    }
    if (n) out.set(p, n / (S * S));
  }
  return out;
}
/** The pieces that hold one thing whole. */
function wholeOf(b: Box, thing: Thing, layout: Layout): number[] {
  const { of, fill } = WHOLE[thing], area = b.w * b.h, { cols } = layout;
  return layout.cells.filter((p) => { const o = overlap(b, p % cols, Math.floor(p / cols)); return o > 0 && (o / area >= of || o >= fill); });
}

/** The pieces that show a subject, for the Eyes. */
export function markedPieces(rects: readonly MarkRect[], subject: Subject, iw: number, ih: number, layout: Layout): number[] {
  const boxes = rects.map((r) => onBoard(r, iw, ih, layout.rows, layout.cols)), fill = filled(boxes, layout);
  const list = subject === 'face' ? [...new Set(boxes.flatMap((b) => wholeOf(b, 'face', layout)))] : [...fill].filter(([, n]) => n >= TREE_EYE).map(([p]) => p);
  return list.sort((a, b) => (fill.get(b) ?? 0) - (fill.get(a) ?? 0) || a - b).slice(0, Math.floor(layout.cells.length * MOST)).sort((a, b) => a - b);
}

/** One face, figure or tree on the board: where it is, and the pieces that hold it. */
export interface Placed { box: Box; cells: number[] }
/** Every marked part of a painting on a board: the pieces of each, and each thing on its own. */
export interface Parts { cells: Record<Part, number[]>; things: Record<Thing, Placed[]> }
export const noParts = (): Parts => ({ cells: { sky: [], water: [], field: [], gold: [], tree: [], figure: [], face: [] }, things: { face: [], figure: [], tree: [] } });

/** The parts of a painting on a board. A thing counts if most of it is on the board; a figure's pieces take its face whole. */
export function partsOn(marks: Marks, iw: number, ih: number, layout: Layout): Parts {
  const { rows, cols } = layout, out = noParts(), n = rows * cols;
  const boxes = (k: Part) => (marks[k] ?? []).map((r) => onBoard(r, iw, ih, rows, cols));
  const seen = (b: Box) => (Math.max(0, Math.min(b.x + b.w, cols) - Math.max(b.x, 0)) * Math.max(0, Math.min(b.y + b.h, rows) - Math.max(b.y, 0))) / (b.w * b.h) >= 0.7;
  for (const t of THINGS) out.things[t] = boxes(t).filter(seen).map((box) => ({ box, cells: wholeOf(box, t, layout) })).filter((x) => x.cells.length);
  for (const f of out.things.figure) {
    const inside = out.things.face.filter((x) => { const cx = x.box.x + x.box.w / 2, cy = x.box.y + x.box.h / 2; return cx >= f.box.x && cx <= f.box.x + f.box.w && cy >= f.box.y && cy <= f.box.y + f.box.h; });
    f.cells = [...new Set([...f.cells, ...inside.flatMap((x) => x.cells)])].sort((a, b) => a - b);
  }
  const union = (list: Placed[]) => [...new Set(list.flatMap((x) => x.cells))].sort((a, b) => a - b);
  out.cells.face = union(out.things.face);
  out.cells.figure = [...new Set([...union(out.things.figure), ...out.cells.face])].sort((a, b) => a - b);
  out.cells.tree = union(out.things.tree).filter((p) => !out.cells.figure.includes(p));
  const people = filled([...boxes('figure'), ...boxes('face')], layout), trees = filled(boxes('tree'), layout);
  const fills = AREAS.map((k) => filled(boxes(k), layout));
  for (let p = 0; p < n; p++) {
    if ((people.get(p) ?? 0) >= NO_FIGURE || (trees.get(p) ?? 0) >= NO_TREE || out.cells.figure.includes(p) || out.cells.tree.includes(p)) continue;
    let best = -1, most = AREA_FILL - 1e-9;
    fills.forEach((f, i) => { const v = f.get(p) ?? 0; if (v > most) { most = v; best = i; } });
    if (best >= 0) out.cells[AREAS[best]!].push(p);
  }
  return out;
}

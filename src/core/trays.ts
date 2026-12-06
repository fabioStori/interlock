// Sort and fit: the sorter files pieces into trays beside the canvas, and the fitter places only what lies in a tray.
import type { Layout } from './layout.ts';
import { KINDS, type Kind } from './living.ts';

export type TrayKind = Kind | 'rest' | 'edges' | 'middle' | 'left' | 'right' | 'top' | 'bottom' | 'centre';
/** How a level's pieces are sorted: by part of the painting, edges from the middle, by place, or (a boss) by thirds. */
export type Sort = 'parts' | 'edges' | 'place' | 'thirds';
export interface Tray {
  kind: TrayKind;
  /** The places whose pieces belong here. A place on the line between two trays belongs to both. */
  cells: ReadonlySet<number>;
}
export const TRAY_NAMES: Record<TrayKind, string> = {
  sky: 'Sky', water: 'Water', greenery: 'Greenery', figures: 'Figures', rest: 'The rest',
  edges: 'Edges', middle: 'Middle', left: 'Left', right: 'Right', top: 'Top', bottom: 'Bottom', centre: 'Centre',
};
/** The words after "Not": what a piece put in the wrong tray is not. */
export const NOT_NAMES: Record<TrayKind, string> = {
  sky: 'sky', water: 'water', greenery: 'greenery', figures: 'figures', rest: 'for the rest',
  edges: 'an edge', middle: 'from the middle', left: 'from the left', right: 'from the right', top: 'from the top', bottom: 'from the bottom', centre: 'from the centre',
};

/** Room beside the canvas when sorting: the pile on one side, the trays on the other. */
export const SORT_SIDE = 3;
/** The strip at the top of a tray that holds its sign. */
export const TRAY_TAB = 0.34;
/** From one slot in a tray to the next. */
const PITCH = 1.1;
/** A tray holds at most this many single pieces. */
const MOST_SLOTS = 4;
/** A wrong tray: the piece rests this long before the sorter may take it again. */
export const REST_SECONDS = 1;
/** Sorted by Place: seconds a wrong tray costs. */
export const WRONG_SECONDS = 2;

export interface Box { x: number; y: number; w: number; h: number }

/** Where `k` trays lie, in cells: a column right of the canvas, or a row under it on an upright phone. */
export function trayBoxes(k: number, rows: number, cols: number, tall: boolean): Box[] {
  const gap = 0.2;
  if (tall) {
    const x0 = -0.6, span = cols + 1.2, w = (span - gap * (k - 1)) / k, h = TRAY_TAB + 2 * PITCH + 0.1;
    return Array.from({ length: k }, (_, i) => ({ x: x0 + i * (w + gap), y: rows + 0.3, w, h }));
  }
  const y0 = -0.55, span = rows + 1.1, h = (span - gap * (k - 1)) / k, w = 2 * PITCH;
  return Array.from({ length: k }, (_, i) => ({ x: cols + 0.2, y: y0 + i * (h + gap), w, h }));
}
/** The top-left corner of each place for a single piece in a tray, row by row. */
export function slotsIn(b: Box): [number, number][] {
  const nx = Math.max(0, Math.floor((b.w + 0.05) / PITCH)), ny = Math.max(0, Math.floor((b.h - TRAY_TAB + 0.05) / PITCH)), out: [number, number][] = [];
  const x0 = b.x + (b.w - nx * PITCH + 0.1) / 2, y0 = b.y + TRAY_TAB + (b.h - TRAY_TAB - ny * PITCH + 0.1) / 2;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (out.length < MOST_SLOTS) out.push([x0 + i * PITCH, y0 + j * PITCH]);
  return out;
}
/** The most trays the table has room for: each must hold at least two pieces. */
export function mostTrays(rows: number, cols: number, tall: boolean): number {
  for (let k = 3; k > 2; k--) if (trayBoxes(k, rows, cols, tall).every((b) => slotsIn(b).length >= 2)) return k;
  return 2;
}

export interface TrayAsk {
  /** The places of the level in play. */
  cells: readonly number[];
  layout: Layout;
  regions?: readonly (Kind | null)[];
  /** At most this many trays. */
  most: number;
  /** Sorted by Place, the boss: always thirds. */
  thirds?: boolean;
  /** How the level before was sorted, so the next is sorted another way when it can be. */
  last?: Sort | null;
}

/** How a level is sorted, and its trays. Two or three trays, never one. */
export function traysFor(a: TrayAsk): { sort: Sort; trays: Tray[] } {
  if (a.thirds) return { sort: 'thirds', trays: byPlace(a, 3) };
  const ways: [Sort, Tray[] | null][] = [['parts', byParts(a)], ['edges', byEdges(a)], ['place', byPlace(a, 2)]];
  const open = ways.filter((w): w is [Sort, Tray[]] => !!w[1]);
  const pick = open.find(([s]) => s !== a.last) ?? open[0]!;
  return { sort: pick[0], trays: pick[1] };
}

/** One tray for each big part of the painting, and one for the rest. */
function byParts(a: TrayAsk): Tray[] | null {
  const r = a.regions;
  if (!r) return null;
  const least = Math.max(3, Math.ceil(a.cells.length * 0.2));
  const big = KINDS.map((k) => [k, a.cells.filter((p) => r[p] === k)] as const).filter(([, c]) => c.length >= least).sort((x, y) => y[1].length - x[1].length);
  if (!big.length) return null;
  let chosen = big.slice(0, a.most);
  const left = () => a.cells.filter((p) => !chosen.some(([k]) => r[p] === k));
  if (left().length && chosen.length >= a.most) chosen = chosen.slice(0, a.most - 1);
  const rest = left(), trays: Tray[] = chosen.map(([kind, c]) => ({ kind, cells: new Set(c) }));
  if (rest.length) trays.push({ kind: 'rest', cells: new Set(rest) });
  return trays.length >= 2 ? trays : null;
}
/** Edge pieces, and the rest from the middle, when each is a quarter of the level or more. */
function byEdges(a: TrayAsk): Tray[] | null {
  const edges = a.cells.filter((p) => a.layout.isBorder(p)), middle = a.cells.filter((p) => !a.layout.isBorder(p));
  const least = a.cells.length * 0.25;
  return edges.length >= least && middle.length >= least ? [{ kind: 'edges', cells: new Set(edges) }, { kind: 'middle', cells: new Set(middle) }] : null;
}
/** The level cut in `k` along its longer side, or in thirds from left to right. A place across a line belongs to both trays. */
function byPlace(a: TrayAsk, k: 2 | 3): Tray[] {
  const { cols } = a.layout, xs = a.cells.map((p) => p % cols), ys = a.cells.map((p) => Math.floor(p / cols));
  const across = k === 3 || Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
  const at = across ? xs : ys, lo = Math.min(...at), span = Math.max(...at) + 1 - lo;
  const kinds: TrayKind[] = k === 3 ? ['left', 'centre', 'right'] : across ? ['left', 'right'] : ['top', 'bottom'];
  return kinds.map((kind, i) => {
    const a0 = lo + (span * i) / k, a1 = lo + (span * (i + 1)) / k;
    return { kind, cells: new Set(a.cells.filter((_, n) => at[n]! + 1 > a0 + 1e-6 && at[n]! < a1 - 1e-6)) };
  });
}

/** A group belongs in a tray when half its pieces or more do. */
export const accepts = (t: Tray, members: readonly number[]): boolean => 2 * members.filter((p) => t.cells.has(p)).length >= members.length;

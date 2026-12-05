// A custom game: one painting with every rule chosen by the player, and the address that brings it back.
import { CUTS, type CutStyle } from './cut.ts';
import { BOOSTERS, BOSSES, CURIOS, EYES, THEMED, VILLAINS, type Boss } from './items.ts';
import { makeLayout, MASKS, SHAPE_NAMES, shapeLayout, type Layout, type Shape } from './layout.ts';
import type { Level } from './round.ts';
import { BOOSTER_SLOTS, CURIO_SLOTS } from './run.ts';
import { fittedSections, outsideIn } from './sections.ts';

export type Split = '1' | '3' | 'outside';
export interface Custom {
  /** A painting, or any. */
  art: string | null;
  /** Rows by columns, or the name of a shape. */
  board: string;
  split: Split;
  /** Seconds for each level; 0 for no clock. */
  secs: number;
  /** Points; 0 for no goal. */
  goal: number;
  boss: string | null;
  cut: CutStyle;
  /** Help with look-alikes, as in the campaign's rules: 0 none, 1 forgiven, 2 forgiven and outlined. */
  alike: number;
  curios: string[];
  boosters: string[];
  seed: number | null;
}
export const PLAIN: Custom = { art: null, board: '5x7', split: '3', secs: 60, goal: 0, boss: null, cut: 'classic', alike: 1, curios: [], boosters: [], seed: null };
export const ALL_BOSSES: Boss[] = [...new Map([...THEMED, ...BOSSES, ...VILLAINS].map((b) => [b.id, b])).values()];
export const SPLITS: [Split, string][] = [['1', 'One level'], ['3', 'Three levels'], ['outside', 'Three levels, border first']];
type Odd = Exclude<Shape, 'rect'>;
const ODD = Object.keys(MASKS) as Odd[];
export const BOARDS: string[] = ['3x4', '4x5', '4x6', '5x6', '5x7', '6x8', '7x10', ...ODD.flatMap((s) => [s, `${s}-large`])];
const LIMITS = { rows: [3, 8], cols: [3, 10] } as const;

/** Null for a board that does not exist. */
export function boardLayout(id: string): Layout | null {
  const rect = /^(\d{1,2})x(\d{1,2})$/.exec(id);
  if (rect) {
    const r = Number(rect[1]), c = Number(rect[2]);
    return r >= LIMITS.rows[0] && r <= LIMITS.rows[1] && c >= LIMITS.cols[0] && c <= LIMITS.cols[1] ? makeLayout(r, c) : null;
  }
  const odd = ODD.find((s) => id === s || id === `${s}-large`);
  return odd ? shapeLayout(odd, id !== odd) : null;
}
export function boardName(id: string): string {
  const odd = ODD.find((s) => id === s || id === `${s}-large`);
  return `${odd ? `${id === odd ? '' : 'Large '}${SHAPE_NAMES[odd]}`.replace(/(?<=Large )\w/, (x) => x.toLowerCase()) : id.replace('x', ' × ')}, ${boardLayout(id)?.cells.length ?? 0} pieces`;
}

/** Whatever cannot be read counts as not given. */
export function fromQuery(q: URLSearchParams): Custom {
  const n = (key: string, max: number): number | null => { const raw = q.get(key), v = Number(raw); return raw && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v))) : null; };
  const list = (key: string, known: readonly { id: string }[]) => (q.get(key) ?? '').split(',').filter((id) => known.some((x) => x.id === id));
  const board = q.get('board') ?? '', boss = q.get('boss'), secs = n('secs', 999), art = q.get('art') ?? '';
  return {
    art: /^[a-z0-9-]+$/.test(art) ? art : null,
    board: boardLayout(board) ? board : PLAIN.board,
    split: SPLITS.find(([id]) => id === q.get('levels'))?.[0] ?? PLAIN.split,
    secs: secs === null ? PLAIN.secs : secs && Math.max(5, secs),
    goal: n('goal', 1e9) ?? 0,
    boss: ALL_BOSSES.some((b) => b.id === boss) ? boss : null,
    cut: CUTS.find((x) => x === q.get('cut')) ?? PLAIN.cut,
    alike: Math.min(2, Math.max(0, Math.round(Number(q.get('alike') ?? 1)) || 0)),
    curios: [...new Set(list('curios', [...CURIOS, ...EYES]))].slice(0, CURIO_SLOTS),
    boosters: list('boosters', BOOSTERS).slice(0, BOOSTER_SLOTS),
    seed: n('seed', 2 ** 31 - 1),
  };
}
export function toQuery(c: Custom): string {
  const all: [string, string | number | null][] = [['mode', 'custom'], ['art', c.art], ['board', c.board], ['levels', c.split], ['secs', c.secs], ['goal', c.goal || null], ['boss', c.boss], ['cut', c.cut === PLAIN.cut ? null : c.cut], ['alike', c.alike === PLAIN.alike ? null : c.alike], ['curios', c.curios.join()], ['boosters', c.boosters.join()], ['seed', c.seed]];
  return `?${all.filter(([, v]) => v !== null && v !== '').map(([k, v]) => `${k}=${v}`).join('&')}`;
}

export function customLevels(c: Custom, layout: Layout, colors: readonly number[], seed: number): Level[] {
  let parts = c.split === '1' ? [[...layout.cells]] : c.split === 'outside' ? outsideIn(layout) : [];
  // Some boards have no middle to leave for last.
  if (!parts.length || parts.some((p) => p.length < 2)) parts = fittedSections(layout, colors, seed);
  return parts.map((cells) => ({ cells, time: c.secs || 1 }));
}

// What opens as you play (v0.107): the ways to play beside the campaign open one at a time, each by any of a few deeds,
// so a new player meets one thing at a time (PLAN §3.4b). Players from before keep everything open.
// Since v0.109 the collections and the shop's schools open too, by a choice after each campaign.
import { COLLECTIONS } from './collections.ts';
import { makeRng } from './cut.ts';
import { CURIO_SHELVES, SHELVES, type ShelfId } from './items.ts';

/** What has been done, over all campaigns. */
export interface Deeds {
  /** Paintings hung in the gallery. */
  hung: number;
  /** Bosses beaten. */
  bosses: number;
  /** Campaigns played to their end, won or lost. */
  ended: number;
  /** Campaigns won. */
  won: number;
}

/** One way to open a thing: a deed and how many of it. */
export interface Route { /** The deed, for "Hang a painting" or "End 2 campaigns". */ text: (n: number) => string; need: number; count: (d: Deeds) => number }

export type OpeningId = 'daily' | 'arcade' | 'custom';
export interface Opening {
  id: OpeningId;
  name: string;
  /** What it is, in a line, said when it opens. */
  what: string;
  /** On the menu while it is closed, in a few words. */
  short: string;
  /** Any one of these opens it. */
  routes: readonly Route[];
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const hang: Route = { text: (n) => (n === 1 ? 'Hang a painting' : `Hang ${n} paintings`), need: 1, count: (d) => d.hung };
const boss: Route = { text: (n) => (n === 1 ? 'Beat a boss' : `Beat ${n} bosses`), need: 1, count: (d) => d.bosses };
const ended = (need: number): Route => ({ text: (n) => `End ${plural(n, 'campaign')}, won or lost`, need, count: (d) => d.ended });
const won: Route = { text: () => 'Win a campaign', need: 1, count: (d) => d.won };

export const OPENINGS: readonly Opening[] = [
  { id: 'daily', name: 'The daily', what: 'One painting a day, the same for everyone, with your best score kept', short: 'Opens: a painting hung', routes: [hang] },
  { id: 'arcade', name: 'Arcade', what: 'Quick rounds, one painting each, as far as you can go', short: 'Opens: a boss or 2 campaigns', routes: [boss, ended(2)] },
  { id: 'custom', name: 'Custom', what: 'One painting with your own rules: its size, clock, goal and boss', short: 'Opens: a win or 3 campaigns', routes: [won, ended(3)] },
];
export const openingOf = (id: string): Opening | undefined => OPENINGS.find((o) => o.id === id);

// ---- chosen (v0.109): after every campaign, choose what opens next, among the collections and the schools of the shop

/** A thing opened by choice: a collection to play, a school of tools in the campaign's shop, or a new kind of canvas on the doors (v0.111). */
export interface Choosable { id: string; kind: 'collection' | 'school' | 'canvas'; key: string; name: string; text: string }
export const CHOOSABLE: readonly Choosable[] = [
  ...COLLECTIONS.filter((c) => c.tag).map((c): Choosable => ({ id: `collection:${c.id}`, kind: 'collection', key: c.id, name: c.name, text: c.text })),
  ...CURIO_SHELVES.map((s): Choosable => ({ id: `school:${s}`, kind: 'school', key: s, name: SHELVES[s].name, text: SHELVES[s].text })),
  { id: 'canvas:study', kind: 'canvas', key: 'study', name: 'The Study', text: 'A smaller canvas on shorter clocks, with coins for its prize' },
  { id: 'canvas:copy', kind: 'canvas', key: 'copy', name: 'The Master copy', text: 'No supplies and no helps, with a tool for its prize' },
  { id: 'canvas:under', kind: 'canvas', key: 'under', name: 'The Underpainting', text: 'Pieces painted in for you as each level starts' },
];
export const choosableOf = (id: string): Choosable | undefined => CHOOSABLE.find((c) => c.id === id);
/** Open from the start for a new player: the whole gallery and two collections, and the four schools the shop has from the first painting. */
export const STARTING: readonly string[] = ['collection:water', 'collection:gold', 'school:mosaic', 'school:singles', 'school:flow', 'school:studio'];
/** A campaign won offers two choices, any other end one. */
export const choicesFor = (won: boolean): number => (won ? 2 : 1);
/** Three things still closed to choose among, at least one a collection while any is closed. Seeded by the campaign, so a reload offers the same. */
export function offerOf(opened: Opened, seed: number, n = 3): string[] {
  const closed = CHOOSABLE.filter((c) => !isOpened(c.id, opened)), rng = makeRng(seed ^ 0x0be7);
  const mixed = <T>(list: readonly T[]): T[] => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; } return a; };
  const first = mixed(closed.filter((c) => c.kind === 'collection'))[0];
  return [...(first ? [first] : []), ...mixed(closed.filter((c) => c !== first))].slice(0, n).map((c) => c.id);
}
/** The schools a new campaign's shop has; null for all of them. */
export const schoolsOpen = (opened: Opened): ShelfId[] | null => (opened === 'all' ? null : CURIO_SHELVES.filter((s) => isOpened(`school:${s}`, opened)));

/** What is open: everything, for players from before, or the ids opened so far (with STARTING always). */
export type Opened = 'all' | readonly string[];
/** A new kind of canvas (v0.111) opens only by choice, for players from before too: 'all' does not hold them. */
export const isCanvasId = (id: string): boolean => id.startsWith('canvas:');
export const isOpened = (id: string, opened: Opened): boolean => (isCanvasId(id) ? opened !== 'all' && opened.includes(id) : opened === 'all' || opened.includes(id) || STARTING.includes(id) || (!openingOf(id) && !choosableOf(id)));
/** Everything a player from before has open, as a list, with the canvases they have chosen since. */
export const allBut = (canvases: readonly string[]): string[] => [...OPENINGS.map((o) => o.id), ...CHOOSABLE.filter((c) => !isCanvasId(c.id)).map((c) => c.id), ...canvases.filter(isCanvasId)];
/** Ready to open now: not yet open, and one of its routes done. */
export const ready = (d: Deeds, opened: Opened): Opening[] => OPENINGS.filter((o) => !isOpened(o.id, opened) && o.routes.some((r) => r.count(d) >= r.need));

/** How far a route is: done of need, and how far as a share. */
export interface Toward { opening: Opening; routes: { text: string; done: number; need: number }[]; share: number }
/** The things still closed, nearest first: for "Next to open". */
export function nextToOpen(d: Deeds, opened: Opened, n = 3): Toward[] {
  return OPENINGS.filter((o) => !isOpened(o.id, opened))
    .map((o) => {
      const routes = o.routes.map((r) => ({ text: r.text(r.need), done: Math.min(r.need, r.count(d)), need: r.need }));
      return { opening: o, routes, share: Math.max(...routes.map((r) => r.done / r.need)) };
    })
    .sort((a, b) => b.share - a.share)
    .slice(0, n);
}
/** "Beat a boss, or end 2 campaigns, won or lost": how it opens, in a line. */
export const howItOpens = (o: Opening): string => o.routes.map((r, i) => (i ? r.text(r.need).replace(/^./, (c) => c.toLowerCase()) : r.text(r.need))).join(', or ');

/** A stored value read safely: 'all', or the ids of openings. */
export function readOpened(v: unknown): Opened | null {
  if (v === 'all') return 'all';
  return Array.isArray(v) ? v.filter((id): id is string => typeof id === 'string' && (!!openingOf(id) || !!choosableOf(id))) : null;
}

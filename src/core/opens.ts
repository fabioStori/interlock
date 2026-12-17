// What opens as you play (v0.107): the ways to play beside the campaign open one at a time, each by any of a few deeds,
// so a new player meets one thing at a time (PLAN §3.4b). Players from before keep everything open.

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

/** What is open: every opening, for players from before, or the ids opened so far. */
export type Opened = 'all' | readonly string[];
export const isOpened = (id: string, opened: Opened): boolean => opened === 'all' || opened.includes(id) || !openingOf(id);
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
  return Array.isArray(v) ? v.filter((id): id is string => typeof id === 'string' && !!openingOf(id)) : null;
}

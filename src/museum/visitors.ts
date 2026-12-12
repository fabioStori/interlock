// The opening hour: visitors come in at the front door, walk the rooms, stop at paintings and leave.
// Some come looking for something (a painter, a century, a collection) and some have a question; the curator can help.
// Pure, so it can be tested without a screen: randomness comes in as rng.
import type { Hung, Thing, World } from './world';

export type Kind = 'adult' | 'child' | 'elder' | 'student';
export interface Wish { kind: 'painter' | 'century' | 'collection'; value: string; /** Short, for the bubble over their head. */ short: string; /** For the hint. */ text: string }
/** A painting to stop at. */
export interface Stop { floor: number; x: number; art: string; id: string; /** Hangs high, out of a child's reach. */ high: boolean }
export interface Visitor {
  id: number; kind: Kind;
  /** Which coat, hair and so on, as a number to pick colours from. */
  look: number;
  floor: number; x: number; face: 1 | -1; phase: number;
  speed: number;
  stops: Stop[];
  /** Seconds left looking at the painting they stand at; 0 while walking. */
  wait: number;
  /** The painting they stand at, while looking. */
  at: Stop | null;
  wish: Wish | null;
  /** Has a question for the curator about the painting they look at. */
  question: boolean;
  met: boolean; guided: boolean; answered: boolean;
  /** Seconds left beaming. */
  beam: number;
  leaving: boolean; gone: boolean;
}
export interface Tally { visitors: number; wishes: number; answers: number; straightened: number; donations: number; listened: number }
export interface Hour {
  /** A gallery talk was given this hour: one an hour. */
  talked: boolean;
  t: number;
  /** Seconds the doors stay open. */
  length: number;
  /** Visitors still to come, and when the next one does. */
  toCome: number; next: number;
  visitors: Visitor[];
  /** Paintings a child bumped, by their thing id, until the curator straightens them. */
  crooked: Set<string>;
  tally: Tally;
  /** Paintings the visitors like a little more: the restored ones. */
  restored: ReadonlySet<string>;
  closing: boolean;
  ids: number;
}
export type Event = { kind: 'arrive' | 'beam' | 'bump' | 'leave'; visitor: number };

export const LENGTH = 150, WISH_GIFT = 3, ANSWER_GIFT = 2, STRAIGHT_GIFT = 1, VISIT_GIFT = 1, RESTORED_GIFT = 1;
const KINDS: Kind[] = ['adult', 'adult', 'elder', 'student', 'child'];

/** How many come: more for a fuller museum, and one more for each gold cord on the great hall's wall. */
export function crowd(hung: number, links: number): number {
  return Math.min(16, 5 + Math.floor(hung / 6) + links);
}

const lastName = (artist: string): string => {
  const w = artist.split(' ');
  return w.length > 1 && /^[a-z]/.test(w.at(-2)!) ? w.slice(-2).join(' ') : w.at(-1)!;
};
const century = (date = ''): number | null => { const y = /\d{4}/.exec(date); return y ? Math.floor(Number(y[0]) / 100) : null; };

/** Something to look for, from a painting that hangs, so it can always be found. */
export function wishFor(a: Hung, themes: readonly { name: string; tag: string; artist: boolean }[], rng: () => number): Wish {
  const c = century(a.date), them = themes.filter((t) => !t.artist && a.tags?.includes(t.tag));
  const r = rng();
  if (them.length && r < 0.34) { const t = them[Math.floor(rng() * them.length)]!; return { kind: 'collection', value: t.tag, short: `${t.name}?`, text: `something from ${t.name}` }; }
  if (c !== null && r < 0.6) return { kind: 'century', value: String(c), short: `${c}00s?`, text: `a painting from the ${c}00s` };
  return { kind: 'painter', value: a.artist ?? '', short: `${lastName(a.artist ?? '')}?`, text: `a painting by ${a.artist ?? ''}` };
}

/** A painting meets a wish. */
export function meets(w: Wish, a: Hung): boolean {
  return w.kind === 'painter' ? a.artist === w.value : w.kind === 'century' ? String(century(a.date)) === w.value : !!a.tags?.includes(w.value);
}

/** Every painting on show, as places to stop. */
export function stopsIn(world: World): Stop[] {
  return world.floors.flatMap((p, floor) => p.things.filter((t: Thing) => t.art && (t.kind === 'painting' || t.kind === 'slot')).map((t) => ({ floor, x: t.x, art: t.art!, id: t.id, high: t.y0 > 40 })));
}

export function startHour(count: number, restored: ReadonlySet<string> = new Set()): Hour {
  return { t: 0, length: LENGTH, toCome: count, next: 1, visitors: [], crooked: new Set(), tally: { visitors: 0, wishes: 0, answers: 0, straightened: 0, donations: 0, listened: 0 }, restored, closing: false, ids: 0, talked: false };
}

/** How far to one side of a painting a visitor stands. */
const aside = (v: Visitor): number => (v.look % 2 ? 1 : -1) * (6 + (v.look >> 1) % 4);
const give = (h: Hour, n: number) => { h.tally.donations += n; };
const stairsX = (world: World, floor: number): number => world.floors[floor]!.things.find((t) => t.kind === 'stairs')?.x ?? 0;

/** The visitors after one step of time. art finds a painting by id; themes give collection wishes. */
export function tickHour(h: Hour, dt: number, world: World, art: (id: string) => Hung | undefined, themes: readonly { name: string; tag: string; artist: boolean }[], rng: () => number): Event[] {
  const events: Event[] = [];
  h.t += dt;
  const all = stopsIn(world), door = world.start - 30;
  // newcomers, spread over the first part of the hour
  if (!h.closing && h.toCome > 0 && h.t >= h.next && all.length) {
    h.toCome--;
    // the first few come in together, the rest spread over the first part of the hour
    h.next = h.t + (h.tally.visitors < 2 ? 2 + rng() * 2 : (LENGTH * 0.6 - h.t) / Math.max(1, h.toCome + 1) * (0.6 + rng() * 0.8));
    const kind = KINDS[Math.floor(rng() * KINDS.length)]!, n = 2 + Math.floor(rng() * 2);
    const pick = [...all].sort(() => rng() - 0.5).slice(0, n).sort((a, b) => a.floor - b.floor || a.x - b.x);
    const question = rng() < 0.3, seed = art(all[Math.floor(rng() * all.length)]!.art);
    const v: Visitor = { id: ++h.ids, kind, look: Math.floor(rng() * 1000), floor: 0, x: door, face: 1, phase: 0, speed: kind === 'child' ? 30 : kind === 'elder' ? 16 : 20 + rng() * 5,
      stops: pick, wait: 0, at: null, wish: !question && seed ? wishFor(seed, themes, rng) : null, question, met: false, guided: false, answered: false, beam: 0, leaving: false, gone: false };
    // now and then, someone finds what they came for by themselves
    if (v.wish && rng() < 0.25) { const find = all.find((s) => meets(v.wish!, art(s.art) ?? { id: '', title: '', w: 1, h: 1 })); if (find) v.stops.splice(1, 0, find); }
    h.visitors.push(v);
    h.tally.visitors++;
    events.push({ kind: 'arrive', visitor: v.id });
  }
  if (h.t >= h.length) h.closing = true;
  for (const v of h.visitors) {
    if (v.gone) continue;
    v.beam = Math.max(0, v.beam - dt);
    if (h.closing && !v.leaving) { v.leaving = true; v.stops = []; v.wait = Math.min(v.wait, 0.5); }
    if (v.wait > 0) {
      v.wait -= dt;
      if (v.wait > 0) continue;
      v.at = null;
    }
    const next = v.stops[0];
    // the way out, or to the next painting, by the stairs if it is on the other floor
    // at a painting, a little to one side of it, so the curator can stand in front
    const goal = next ? (next.floor === v.floor ? next.x + aside(v) : stairsX(world, v.floor)) : v.floor === 0 ? door : stairsX(world, v.floor);
    const d = goal - v.x, step = v.speed * (v.leaving ? 1.4 : 1) * dt;
    if (Math.abs(d) > step) { v.x += Math.sign(d) * step; v.face = d > 0 ? 1 : -1; v.phase += step / 9; continue; }
    v.x = goal;
    if (next && next.floor !== v.floor) { v.floor = next.floor; continue; }
    if (!next && v.floor !== 0) { v.floor = 0; continue; }
    if (!next) {
      v.gone = true;
      give(h, VISIT_GIFT);
      events.push({ kind: 'leave', visitor: v.id });
      continue;
    }
    // at a painting: a good long look
    v.stops.shift();
    v.at = next;
    v.wait = v.kind === 'elder' ? 6 + rng() * 3 : 3.5 + rng() * 3;
    const a = art(next.art);
    if (v.wish && !v.met && a && meets(v.wish, a)) { v.met = true; v.beam = 2.5; h.tally.wishes++; give(h, WISH_GIFT); events.push({ kind: 'beam', visitor: v.id }); }
    else if (h.restored.has(next.art) && rng() < 0.5) { v.beam = 1.5; give(h, RESTORED_GIFT); events.push({ kind: 'beam', visitor: v.id }); }
    // a child runs ahead and bumps the frame
    if (v.kind === 'child' && !next.high && rng() < 0.5 && !h.crooked.has(next.id)) { h.crooked.add(next.id); events.push({ kind: 'bump', visitor: v.id }); }
  }
  return events;
}

/** The curator shows a visitor the way to what they wish for: it becomes their next stop. Returns false if nothing on show meets it. */
export function guide(h: Hour, v: Visitor, world: World, art: (id: string) => Hung | undefined): boolean {
  if (!v.wish || v.met || v.guided || v.leaving) return false;
  const all = stopsIn(world).filter((s) => { const a = art(s.art); return a && meets(v.wish!, a); });
  if (!all.length) return false;
  const best = all.sort((a, b) => (a.floor !== v.floor ? 1000 : 0) + Math.abs(a.x - v.x) - ((b.floor !== v.floor ? 1000 : 0) + Math.abs(b.x - v.x)))[0]!;
  v.stops.unshift(best);
  v.guided = true;
  v.wait = Math.min(v.wait, 0.3);
  return true;
}

/** The curator answered a visitor's question, rightly or not. */
export function answer(h: Hour, v: Visitor, right: boolean): void {
  if (!v.question || v.answered) return;
  v.answered = true;
  if (right) { h.tally.answers++; give(h, ANSWER_GIFT); v.beam = 2; }
}

/** The curator straightened a frame a child bumped. */
export function straighten(h: Hour, id: string): boolean {
  if (!h.crooked.delete(id)) return false;
  h.tally.straightened++;
  give(h, STRAIGHT_GIFT);
  return true;
}

/** The doors close now: everyone still in leaves, each leaving a little in the box. */
export function closeNow(h: Hour): void {
  h.closing = true;
  h.toCome = 0;
  for (const v of h.visitors) if (!v.gone) { v.gone = true; give(h, VISIT_GIFT); }
}

/** The hour is over: the doors are closed and the last visitor has gone. */
export const over = (h: Hour): boolean => h.closing && h.visitors.every((v) => v.gone);

/** Three painters to choose from for "Who painted this?", the right one among them, in an order from rng. */
export function choices(right: string, painters: readonly string[], rng: () => number): string[] {
  const others = [...new Set(painters)].filter((p) => p && p !== right).sort(() => rng() - 0.5).slice(0, 2);
  return [right, ...others].sort(() => rng() - 0.5);
}

/** A gallery talk was given: its listeners and what they gave join the hour's tally, and they leave pleased. */
export function talked(h: Hour, listeners: readonly number[], heard: number, given: number): void {
  h.talked = true;
  h.tally.listened += heard;
  h.tally.donations += given;
  for (const v of h.visitors) if (listeners.includes(v.id)) v.beam = 1.5;
}
/** The visitors who could sit for a talk: those inside, not on their way out. */
export const audience = (h: Hour): Visitor[] => h.visitors.filter((v) => !v.gone && !v.leaving);

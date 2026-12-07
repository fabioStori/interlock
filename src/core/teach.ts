// What the tutorial teaches, and what the player has shown they know. Nothing here waits for an order: any event at any
// time teaches what it shows, and the step shown is always the first lesson not yet learned. Pure, so a bot can play it.
import type { Cluster } from './clusters';
import type { GameEvent, Round, Special } from './round';

export type LessonId = 'place' | 'join' | 'palette' | 'quick' | 'finish' | 'block' | 'splash' | 'stroke' | 'swatch' | 'supply' | 'goal';

/** The lessons of each of the tutorial's three paintings, in the order they are shown. */
export const LESSONS: readonly (readonly LessonId[])[] = [
  ['place', 'join', 'palette', 'quick', 'finish'],
  ['block', 'splash', 'stroke', 'swatch'],
  ['supply', 'goal'],
];
/** The bonus piece each lesson is about, if any. */
export const MARKS: Partial<Record<LessonId, readonly Special[]>> = { splash: ['bomb'], stroke: ['row', 'col'], swatch: ['prism'] };

/** What one event shows the player knows. `known` is what was known before it. */
export function learned(e: GameEvent, known: ReadonlySet<LessonId>): LessonId[] {
  const out: LessonId[] = [];
  // Quick: two fits in a row, fast. The first fit of a painting is always fast, so it counts once pieces have been placed together.
  const quick = 'grade' in e && !!e.grade && known.has('palette');
  if (e.type === 'join') { out.push('join'); if (quick) out.push('quick'); }
  else if (e.type === 'slam') {
    out.push('place');
    if (e.size >= 2) out.push('join', 'palette'); // placing joined pieces shows the join as well
    if (quick) out.push('quick');
    for (const [id, kinds] of Object.entries(MARKS) as [LessonId, readonly Special[]][]) if (e.blasts.some((b) => kinds.includes(b.kind))) out.push(id);
  } else if (e.type === 'special' && e.kind === 'bomb') out.push('block');
  else if (e.type === 'painting') out.push('finish');
  else if (e.type === 'target') out.push('goal');
  return out;
}

/** The lesson to show: the first of the painting's not yet learned, or null when all are. */
export const current = (part: number, known: ReadonlySet<LessonId>): LessonId | null => LESSONS[part]!.find((id) => !known.has(id)) ?? null;

/** Fits on the quick step before it is let go anyway: a slow hand is never stuck there. */
export const PATIENCE = 6;

/** What one painting of the tutorial has taught so far. The coach on screen and the test bot both run on this. */
export class Lessons {
  readonly known = new Set<LessonId>();
  readonly part: number;
  /** Fits made on the quick step without being quick. */
  private slow = 0;
  constructor(part: number) { this.part = part; }
  /** The lesson shown, or null once all are learned. */
  get id(): LessonId | null { return current(this.part, this.known); }
  get done(): boolean { return this.id === null; }
  /** Learns from what just happened. Returns what was newly learned. */
  see(events: readonly GameEvent[]): LessonId[] {
    const out: LessonId[] = [];
    const add = (id: LessonId) => { if (!this.known.has(id)) { this.known.add(id); out.push(id); } };
    for (const e of events) {
      const was = this.id;
      for (const id of learned(e, this.known)) add(id);
      if (was === 'quick' && !this.known.has('quick') && (e.type === 'join' || e.type === 'slam') && ++this.slow >= PATIENCE) add('quick');
      if (e.type === 'target' && this.part === 2) for (const id of LESSONS[2]!) add(id); // the goal ends it, whatever is left
    }
    return out;
  }
  /** Learns from the table as it is: a joined cluster shows a join; with no supply held there is nothing to use. */
  look(r: Round, supplies: number): void {
    if (r.loose().some((c) => c.members.length > 1)) this.known.add('join');
    if (this.id === 'supply' && supplies === 0) this.known.add('supply');
  }
  /** A supply was used. */
  used(): void { this.known.add('supply'); }
}

// ---- what the table offers: a step is never shown without a way to do it

/** Loose clusters beside this one that it can be joined to. */
export function partners(r: Round, c: Cluster, within?: ReadonlySet<number>): Cluster[] {
  const out = new Set<Cluster>();
  for (const p of c.members) for (const q of r.table.neighbours(p)) {
    const to = r.table.clusterOf(q);
    if (to === c || to.locked || r.hidden(q) || (within && !within.has(q))) continue;
    out.add(to);
  }
  return [...out];
}
/** Every 2×2 block of loose places whose clusters lie inside it, the closest to done first. */
export function blocks(r: Round): Cluster[][] {
  const { cols, rows } = r.board, out: Cluster[][] = [];
  for (let y = 0; y < rows - 1; y++) for (let x = 0; x < cols - 1; x++) {
    const cells = [y * cols + x, y * cols + x + 1, (y + 1) * cols + x, (y + 1) * cols + x + 1];
    if (!cells.every((p) => r.isLoose(p))) continue;
    const cs = [...new Set(cells.map((p) => r.table.clusterOf(p)))];
    if (cs.some((c) => c.members.some((p) => !cells.includes(p)))) continue;
    const inside = new Set(cells);
    if (cs.length > 1 && !cs.some((c) => partners(r, c, inside).length)) continue;
    out.push(cs);
  }
  return out.sort((a, b) => a.length - b.length);
}
/** A loose cluster with one of these marks. */
export const marked = (r: Round, kinds: readonly Special[]): Cluster | null => r.loose().find((c) => c.members.some((p) => kinds.includes(r.specials.get(p)!))) ?? null;

/** What the table needs before the lesson can be done. */
export type Need = 'ok' | 'mark' | 'board' | 'wait';
/**
 * Can the lesson be done on the table as it is? 'mark': a bonus piece must be given; 'board': a new board must be dealt;
 * 'wait': the painting is finished and the next board is on its way.
 */
export function need(r: Round, id: LessonId, supplies: number): Need {
  const loose = r.loose();
  if (id === 'supply') return supplies > 0 ? 'ok' : 'wait';
  if (!loose.length) return 'wait';
  const kinds = MARKS[id];
  if (kinds) return marked(r, kinds) ? 'ok' : 'mark';
  const pair = () => loose.some((c) => partners(r, c).length > 0);
  if (id === 'join') return pair() ? 'ok' : 'board';
  if (id === 'palette') return loose.some((c) => c.members.length > 1) || pair() ? 'ok' : 'board';
  if (id === 'block') return blocks(r).length ? 'ok' : 'board';
  return 'ok'; // place, quick, finish, goal: any loose piece will do
}

// ---- what the coach says: one short line a step, and nothing that isn't on the screen

/** What is on the screen as the line is chosen. */
export interface Seen {
  /** The yellow outline of where the glowing piece goes is drawn. */
  outline: boolean;
  /** A joined cluster is loose on the table. */
  joined: boolean;
  /** A mouse and keys, rather than touch. */
  desktop: boolean;
  /** The painting's goal. */
  target: number;
}
export const TITLES: Record<LessonId, string> = {
  place: 'Place a piece', join: 'Join two pieces', palette: 'Place them together', quick: 'Be quick', finish: 'Finish the painting',
  block: 'Earn a Splash', splash: 'Set off the Splash', stroke: 'A Stroke', swatch: 'A Swatch', supply: 'Use a supply', goal: 'Reach the goal',
};
/** The line for a lesson: at most 12 words, the word that matters in bold. */
export function line(id: LessonId, s: Seen): string {
  switch (id) {
    case 'place': return s.outline ? 'Drag the <b>glowing</b> piece onto its outline.' : 'Drag a piece to its <b>place</b> on the canvas.';
    case 'join': return s.outline ? 'Drag the glowing piece to the outline <b>beside</b> its neighbour.' : '<b>Join</b> two neighbouring pieces off the canvas.';
    case 'palette':
      if (!s.joined) return s.outline ? 'First <b>join</b> two: drag the glowing piece to the outline.' : 'First <b>join</b> two neighbouring pieces off the canvas.';
      return 'Place the <b>joined</b> pieces: they score together.';
    case 'quick': return 'Fit two pieces <b>fast</b>, one right after the other.';
    case 'finish': return 'Place the <b>rest</b>. Not sure? Clear table costs nothing.';
    case 'block': return s.outline ? 'Before placing, join the four glowing pieces into a <b>2×2 block</b>.' : 'Before placing, join four pieces into a <b>2×2 block</b> off the canvas.';
    case 'splash': return s.outline ? 'Place the piece with the <b>star</b>: its neighbours paint in.' : 'A <b>Splash</b> is coming: four joined in a block earn one.';
    case 'stroke': return s.outline ? 'Place the piece with the <b>arrow</b>: its line paints in.' : 'A <b>Stroke</b> is coming: it paints a whole line.';
    case 'swatch': return s.outline ? 'Place the <b>rainbow</b> piece: its look-alikes paint in.' : 'A <b>Swatch</b> is coming: it paints in look-alikes.';
    case 'supply': return s.desktop ? 'Click a <b>supply</b> under One use, or press its number.' : 'Tap a <b>supply</b> under One use.';
    case 'goal': return `Reach <b>${s.target.toLocaleString('en')}</b> points before the clock runs out.`;
  }
}
export type Nudge = 'miss' | 'park' | 'mark' | 'crow' | 'early';
/** A word after a slip, under the step's line. Null: better said with nothing. */
export function nudge(n: Nudge, s: Pick<Seen, 'outline'>): string | null {
  if (n === 'early') return 'That fit, but alone. Join the <b>four</b> first, then place them.';
  if (n === 'crow') return 'A crow took a loose piece. <b>Joined</b> pieces are safe.';
  if (n === 'miss') return s.outline ? 'Not there: drop it right on the <b>outline</b>.' : 'Not there. Not sure? Clear table costs nothing.';
  if (n === 'park') return s.outline ? 'Parked, which is free. The <b>outline</b> shows where.' : null;
  return s.outline ? 'Good one. The piece with the <b>mark</b> sets it off.' : null;
}
/** Words in a line, without its markup. */
export const words = (html: string): number => html.replace(/<[^>]+>/g, '').split(/\s+/).filter(Boolean).length;

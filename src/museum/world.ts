// The museum as a side view: two floors, each a row of rooms, and the things in them that can be used.
import type { Ledge } from './walker';

// Pure data. One unit is about 3.5 cm: a room is 100 units from floor to ceiling, and the curator about 42 tall.

export type ThingKind = 'door' | 'table' | 'painting' | 'blank' | 'easel' | 'crates' | 'bench' | 'desk' | 'plaque' | 'stairs' | 'mailbox' | 'slot' | 'scaffold' | 'lectern';

export interface Thing {
  id: string;
  kind: ThingKind;
  /** The middle of the thing along the floor. */
  x: number;
  /** Its width along the floor, for taps and drawing. */
  w: number;
  /** Its height above the floor: the bottom and the top, for taps. */
  y0: number; y1: number;
  /** What using it does, as a short verb phrase for the hint. Empty: it cannot be used. */
  action: string;
  /** A painting's id in puzzles.json. */
  art?: string;
  /** A plaque's collection. */
  collection?: string;
  /** A plaque's collection is won. */
  won?: boolean;
  /** The floor the stairs lead to. */
  to?: number;
  /** Where it can be reached from: the floor (the default), the plank of the scaffolding, or either. */
  from?: Reach;
  /** A place on the great hall's wall, by its number. */
  slot?: number;
}

export type Reach = 'floor' | 'plank' | 'any';
/** Two paintings side by side on the great hall's wall that go together, by their places, and why. */
export interface Link { a: number; b: number; why: string }

export interface Room { id: string; name: string; x: number; w: number; /** A collection room's wall colour, by its place. */ tone?: number }
/** One floor: its rooms side by side, and what is in them. */
export interface Plan { rooms: Room[]; things: Thing[]; width: number; /** Scaffolding to stand on, lowest first. */ ledges: Ledge[]; links: Link[] }
export interface World { floors: Plan[]; start: number }

/** A painting of the gallery, as much as the world needs. */
export interface Hung { id: string; title: string; w: number; h: number; tags?: readonly string[]; artist?: string; date?: string }
/** A themed collection, as much as the world needs. */
export interface Theme { id: string; name: string; tag: string; upstairs: boolean }

/** Room heights, in units. */
export const CEILING = 100;
/** The tallest a painting hangs, and the widest. Collection rooms hang two rows, a little smaller. */
const PAINT_H = 30, PAINT_W = 38, ROW_H = 24, ROW_W = 30, GAP = 10, STEP = 17;
/** The middle of the two rows, above the floor. */
export const ROWS = [69, 39] as const;
/** How near the curator must stand to use a thing. */
export const REACH = 16;
/** The stairs, in the hall below and on the landing above. */
const STAIRS = 172;
/** The plank of the great hall's scaffolding: the high row is reached from it. */
export const PLANK = 28;
/** The great hall's wall: three rows, the middle one set between the others so each place has its own spot to stand. */
const SALON = [{ y: 15, from: 'floor', first: 60, n: 8 }, { y: 46, from: 'any', first: 78, n: 7 }, { y: 74, from: 'plank', first: 60, n: 8 }] as const;
const SALON_W = 28, SALON_H = 19, SALON_STEP = 36;
/** Places on the great hall's wall. */
export const SLOTS = SALON.reduce((n, r) => n + r.n, 0);

/** A place on the wall: its row, its column, and where it is in the room. */
export function slotPlace(i: number): { row: number; col: number; x: number; y: number; from: Reach } {
  let row = 0, col = i;
  while (row < SALON.length - 1 && col >= SALON[row]!.n) col -= SALON[row++]!.n;
  const r = SALON[row]!;
  return { row, col, x: r.first + col * SALON_STEP, y: r.y, from: r.from };
}

/** The places beside a place in its row. */
export function besides(i: number): number[] {
  const p = slotPlace(i);
  return [i - 1, i + 1].filter((j) => j >= 0 && j < SLOTS && slotPlace(j).row === p.row);
}

/** The wall as stored: one painting id or null for each place, no painting twice. */
export function readSalon(raw: unknown): (string | null)[] {
  const seen = new Set<string>();
  return Array.from({ length: SLOTS }, (_, i) => {
    const v: unknown = Array.isArray(raw) ? raw[i] : null;
    if (typeof v !== 'string' || !v || seen.has(v)) return null;
    seen.add(v);
    return v;
  });
}

const century = (date = ''): number | null => { const y = /\d{4}/.exec(date); return y ? Math.floor(Number(y[0]) / 100) : null; };
/** Why two paintings go together side by side, if they do. */
export function pair(a: Hung, b: Hung): string | null {
  if (a.artist && a.artist === b.artist) return 'Same painter';
  if (a.tags?.some((t) => b.tags?.includes(t))) return 'Same collection';
  const c = century(a.date);
  return c !== null && c === century(b.date) ? 'Same century' : null;
}

/** The size a painting hangs at: its own shape, inside the largest box. */
export function hangSize(p: { w: number; h: number }, w = PAINT_W, h = PAINT_H): { w: number; h: number } {
  const k = Math.min(w / p.w, h / p.h);
  return { w: p.w * k, h: p.h * k };
}

/**
 * The museum for a gallery: `all` is every painting in gallery order, `hung` the ones won.
 * A collection room opens once one of its paintings hangs; it shows all its paintings, blanks for those not won yet.
 * Artists are on the ground floor; styles, subjects and colours upstairs.
 */
export function buildWorld(all: readonly Hung[], hung: ReadonlySet<string>, themes: readonly Theme[] = [], won: ReadonlySet<string> = new Set(), salon: readonly (string | null)[] = []): World {
  const ground: Plan = { rooms: [], things: [], width: 0, ledges: [], links: [] }, upper: Plan = { rooms: [], things: [], width: 0, ledges: [], links: [] };
  const add = (p: Plan, id: string, name: string, w: number, tone?: number): Room => {
    const r: Room = { id, name, x: p.width, w, ...(tone === undefined ? {} : { tone }) };
    p.rooms.push(r); p.width += w;
    return r;
  };
  const hall = add(ground, 'hall', 'Entrance hall', 200);
  ground.things.push(
    { id: 'door', kind: 'door', x: hall.x + 26, w: 30, y0: 0, y1: 62, action: 'Leave for the menu' },
    { id: 'mailbox', kind: 'mailbox', x: hall.x + 54, w: 12, y0: 0, y1: 50, action: 'Read the letters' },
    { id: 'desk', kind: 'desk', x: hall.x + 80, w: 30, y0: 0, y1: 30, action: 'Open the catalogue' },
    { id: 'bench', kind: 'bench', x: hall.x + 124, w: 30, y0: 0, y1: 12, action: '' },
    { id: 'stairs-up', kind: 'stairs', x: hall.x + STAIRS, w: 28, y0: 0, y1: 60, action: 'Go upstairs', to: 1 },
  );
  const studio = add(ground, 'studio', 'The studio', 170);
  ground.things.push(
    { id: 'easel', kind: 'easel', x: studio.x + 32, w: 22, y0: 0, y1: 58, action: '' },
    { id: 'table', kind: 'table', x: studio.x + 92, w: 50, y0: 0, y1: 30, action: 'Restore' },
    { id: 'crates', kind: 'crates', x: studio.x + 145, w: 24, y0: 0, y1: 22, action: '' },
  );
  // the great hall: a salon wall from the wainscot to the cornice, its top row reached from scaffolding
  const great = add(ground, 'salon', 'The great hall', SALON[0].first + (SALON[0].n - 1) * SALON_STEP + 44);
  ground.ledges.push({ x0: great.x + 14, x1: great.x + 44, y: 14, up: great.x + 24 }, { x0: great.x + 34, x1: great.x + great.w - 10, y: PLANK, up: great.x + 39 });
  ground.things.push({ id: 'scaffold', kind: 'scaffold', x: great.x + 26, w: 22, y0: 0, y1: PLANK, action: 'Climb the scaffold' });
  const on = (i: number): Hung | null => { const id = salon[i]; return id && hung.has(id) ? all.find((a) => a.id === id) ?? null : null; };
  for (let i = 0; i < SLOTS; i++) {
    const p = slotPlace(i), a = on(i), s = a ? hangSize(a, SALON_W, SALON_H) : { w: 24, h: 17 };
    ground.things.push({ id: `slot:${i}`, kind: 'slot', x: great.x + p.x, w: s.w, y0: p.y - s.h / 2, y1: p.y + s.h / 2, action: a ? 'Change the painting' : 'Hang a painting', from: p.from, slot: i, ...(a ? { art: a.id } : {}) });
    const b = besides(i).find((j) => j > i), c = b === undefined ? null : on(b), why = a && c ? pair(a, c) : null;
    if (why) ground.links.push({ a: i, b: b!, why });
  }
  const landing = add(upper, 'landing', 'The upper landing', 200);
  upper.things.push(
    { id: 'stairs-down', kind: 'stairs', x: landing.x + STAIRS, w: 28, y0: 0, y1: 40, action: 'Go downstairs', to: 0 },
    { id: 'bench-up', kind: 'bench', x: landing.x + 90, w: 30, y0: 0, y1: 12, action: '' },
  );
  // the lecture corner: a lectern and benches for the gallery talk
  const lecture = add(upper, 'lecture', 'The lecture corner', 170);
  upper.things.push(
    { id: 'lectern', kind: 'lectern', x: lecture.x + 40, w: 16, y0: 0, y1: 36, action: 'Give a talk' },
    { id: 'bench-talk', kind: 'bench', x: lecture.x + 90, w: 30, y0: 0, y1: 12, action: '' },
    { id: 'bench-talk-2', kind: 'bench', x: lecture.x + 132, w: 30, y0: 0, y1: 12, action: '' },
  );
  let tone = 0;
  const gallery = (p: Plan, id: string, name: string, paintings: readonly Hung[], plaque: Theme | null) => {
    if (!paintings.some((a) => hung.has(a.id))) return;
    // a salon hang, low and high in turn, each painting a step along from the last so each has its own place to stand
    const sizes = paintings.map((a) => hangSize(a, ROW_W, ROW_H)), xs: number[] = [];
    const lead = plaque ? 34 : 18;
    sizes.forEach((s, i) => {
      const prev = xs[i - 1], twoBack = xs[i - 2];
      xs.push(Math.max(prev === undefined ? lead + s.w / 2 : prev + STEP, twoBack === undefined ? -Infinity : twoBack + (sizes[i - 2]!.w + s.w) / 2 + GAP));
    });
    const r = add(p, id, name, Math.max(150, (xs.at(-1) ?? 0) + (sizes.at(-1)?.w ?? 0) / 2 + 20), tone++);
    if (plaque) p.things.push({ id: `plaque:${plaque.id}`, kind: 'plaque', x: r.x + 17, w: 12, y0: 36, y1: 52, action: 'Read the plaque', collection: plaque.id, won: won.has(plaque.id) });
    paintings.forEach((a, i) => {
      const s = sizes[i]!, y = ROWS[i % 2]!, on = hung.has(a.id);
      p.things.push({ id: `${on ? 'painting' : 'blank'}:${id}:${a.id}`, kind: on ? 'painting' : 'blank', x: r.x + xs[i]!, w: s.w, y0: y - s.h / 2, y1: y + s.h / 2, action: on ? 'Read the label' : '', art: a.id });
    });
  };
  for (const t of themes) gallery(t.upstairs ? upper : ground, `room:${t.id}`, t.name, all.filter((a) => a.tags?.includes(t.tag)), t);
  // paintings in no collection hang together at the far end
  const loose = all.filter((a) => !themes.some((t) => a.tags?.includes(t.tag)));
  gallery(ground, 'room:more', 'More paintings', loose, null);
  return { floors: [ground, upper], start: hall.x + 54 };
}

/** The room at a place along a floor. */
export function roomAt(plan: Plan, x: number): Room {
  return plan.rooms.find((r) => x >= r.x && x < r.x + r.w) ?? plan.rooms[x < 0 ? 0 : plan.rooms.length - 1]!;
}

/** A thing can be reached standing at this height: on the floor, or up on the plank. */
export function reaches(from: Reach | undefined, y: number): boolean {
  return from === 'any' || (from === 'plank' ? y >= PLANK - 1 : y < 6);
}

/** The nearest usable thing within reach, if any, for the curator standing at a height. */
export function nearest(plan: Plan, x: number, reach = REACH, y = 0): Thing | null {
  let best: Thing | null = null, bestD = Infinity;
  for (const t of plan.things) {
    if (!t.action || !reaches(t.from, y)) continue;
    // paintings overlap along the floor, low and high, so the one whose middle is nearest is the one at hand
    // and the great hall's places: the one whose middle is nearest
    const d = t.kind === 'painting' ? Math.abs(t.x - x) - Math.min(t.w / 2, STEP / 2) : t.kind === 'slot' ? Math.abs(t.x - x) - 2 : Math.max(0, Math.abs(t.x - x) - t.w / 2);
    if (d <= reach && d < bestD) { best = t; bestD = d; }
  }
  return best;
}

/** The thing under a point, x along the floor and y above it, if any. */
export function thingAt(plan: Plan, x: number, y: number): Thing | null {
  const hits = plan.things.filter((t) => t.action && Math.abs(t.x - x) <= t.w / 2 + 3 && y >= t.y0 - 3 && y <= t.y1 + 3);
  return hits.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0] ?? null;
}

/** Where to stand to use a thing: in front of it, a little to the side the curator comes from. */
export function standAt(t: Thing, from: number): number {
  if (t.kind === 'painting' || t.kind === 'stairs' || t.kind === 'plaque' || t.kind === 'mailbox' || t.kind === 'slot') return t.x;
  const side = from < t.x ? -1 : 1;
  return t.x + side * Math.min(t.w / 2 + 2, REACH - 2) * (t.kind === 'table' ? 0.5 : 0.3);
}

/** The floor a thing is on, and the thing. */
export function find(world: World, id: string): { floor: number; thing: Thing } | null {
  for (const [floor, p] of world.floors.entries()) {
    const thing = p.things.find((t) => t.id === id);
    if (thing) return { floor, thing };
  }
  return null;
}

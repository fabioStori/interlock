// The museum as a side view: rooms in a row along one floor, and the things in them that can be used.
// Pure data. One unit is about 3.5 cm: a room is 100 units from floor to ceiling, and the curator about 42 tall.

export type ThingKind = 'door' | 'table' | 'painting' | 'easel' | 'crates' | 'bench';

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
}

export interface Room { id: string; name: string; x: number; w: number }
export interface World { rooms: Room[]; things: Thing[]; width: number; start: number }

/** A hung painting, as much as the world needs. */
export interface Hung { id: string; title: string; w: number; h: number }

/** Room heights, in units. */
export const CEILING = 100;
/** The tallest a painting hangs, and the widest. */
const PAINT_H = 30, PAINT_W = 38, GAP = 18;
/** How near the curator must stand to use a thing. */
export const REACH = 16;

/** The size a painting hangs at: its own shape, inside the largest box. */
export function hangSize(p: { w: number; h: number }): { w: number; h: number } {
  const k = Math.min(PAINT_W / p.w, PAINT_H / p.h);
  return { w: p.w * k, h: p.h * k };
}

export function buildWorld(hung: readonly Hung[]): World {
  const rooms: Room[] = [], things: Thing[] = [];
  let x = 0;
  const hall: Room = { id: 'hall', name: 'Entrance hall', x, w: 170 };
  rooms.push(hall);
  things.push({ id: 'door', kind: 'door', x: hall.x + 26, w: 30, y0: 0, y1: 62, action: 'Leave for the menu' });
  things.push({ id: 'bench', kind: 'bench', x: hall.x + 112, w: 34, y0: 0, y1: 12, action: '' });
  x += hall.w;
  const studio: Room = { id: 'studio', name: 'The studio', x, w: 170 };
  rooms.push(studio);
  things.push({ id: 'easel', kind: 'easel', x: studio.x + 32, w: 22, y0: 0, y1: 58, action: '' });
  things.push({ id: 'table', kind: 'table', x: studio.x + 92, w: 50, y0: 0, y1: 30, action: 'Restore' });
  things.push({ id: 'crates', kind: 'crates', x: studio.x + 145, w: 24, y0: 0, y1: 22, action: '' });
  x += studio.w;
  // The collection: every painting hung, in the gallery's order, with room for each.
  const widths = hung.map((p) => hangSize(p).w);
  const collection: Room = { id: 'collection', name: 'The collection', x, w: Math.max(160, widths.reduce((s, w) => s + w + GAP, GAP + 24)) };
  rooms.push(collection);
  let at = collection.x + GAP + 12;
  hung.forEach((p, i) => {
    const s = hangSize(p);
    things.push({ id: `painting:${p.id}`, kind: 'painting', x: at + s.w / 2, w: s.w, y0: 50 - s.h / 2, y1: 50 + s.h / 2, action: 'Read the label', art: p.id });
    at += widths[i]! + GAP;
  });
  x += collection.w;
  return { rooms, things, width: x, start: hall.x + 52 };
}

/** The room at a place along the floor. */
export function roomAt(world: World, x: number): Room {
  return world.rooms.find((r) => x >= r.x && x < r.x + r.w) ?? world.rooms[x < 0 ? 0 : world.rooms.length - 1]!;
}

/** The nearest usable thing within reach, if any. */
export function nearest(world: World, x: number, reach = REACH): Thing | null {
  let best: Thing | null = null, bestD = Infinity;
  for (const t of world.things) {
    if (!t.action) continue;
    const d = Math.max(0, Math.abs(t.x - x) - t.w / 2);
    if (d <= reach && d < bestD) { best = t; bestD = d; }
  }
  return best;
}

/** The thing under a point, x along the floor and y above it, if any. */
export function thingAt(world: World, x: number, y: number): Thing | null {
  const hits = world.things.filter((t) => t.action && Math.abs(t.x - x) <= t.w / 2 + 3 && y >= t.y0 - 3 && y <= t.y1 + 3);
  return hits.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0] ?? null;
}

/** Where to stand to use a thing: in front of it, a little to the side the curator comes from. */
export function standAt(t: Thing, from: number): number {
  if (t.kind === 'painting') return t.x;
  const side = from < t.x ? -1 : 1;
  return t.x + side * Math.min(t.w / 2 + 2, REACH - 2) * (t.kind === 'table' ? 0.5 : 0.3);
}

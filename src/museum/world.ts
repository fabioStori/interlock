// The museum as a cross-section: two floors, each a row of rooms, and the things in them that can be used.
// It starts small, an entrance hall and a studio; a collection's room is built once its collection is won,
// and the great hall and the lecture corner are built with what visitors leave in the donation box.

// Pure data. One unit is about 3.5 cm: a room is 100 units from floor to ceiling, and a visitor about 40 tall.

export type ThingKind = 'door' | 'table' | 'painting' | 'blank' | 'easel' | 'crates' | 'bench' | 'desk' | 'plaque' | 'stairs' | 'mailbox' | 'slot' | 'lectern' | 'bell' | 'board' | 'build'
  | 'coat' | 'notice' | 'calendar' | 'ledger' | 'stand' | 'workbench' | 'stool';

/** The ways to play, and the other places the menu used to hold: each is a thing in the building. */
export type Mode = 'campaign' | 'ledger' | 'arcade' | 'custom' | 'learn' | 'duo' | 'daily' | 'looks' | 'patches';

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
  /** A room to build with donations. */
  builds?: Building;
  /** A place on the great hall's wall, by its number. */
  slot?: number;
  /** A way to play, or another place of the menu, that this thing opens. */
  mode?: Mode;
}

/** Rooms bought with donations. */
export type Building = 'salon' | 'lecture';
/** What each costs, from the donation box. */
export const COSTS: Record<Building, number> = { salon: 20, lecture: 40 };
/** How many of the newest paintings hang in the entrance hall. */
export const HALL_WALL = 3;
/** Two paintings side by side on the great hall's wall that go together, by their places, and why. */
export interface Link { a: number; b: number; why: string }

export interface Room { id: string; name: string; x: number; w: number; /** A collection room's wall colour, by its place. */ tone?: number; /** Not built yet: scaffolding behind a sheet. */ sheet?: boolean }
/** One floor: its rooms side by side, and what is in them. */
export interface Plan { rooms: Room[]; things: Thing[]; width: number; links: Link[] }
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
/** The entrance hall's width, and where the stairs stand in it, below and on the landing above. */
const HALL_W = 330, STAIRS = 346;
/** The great hall's wall: three rows, the middle one set between the others. */
const SALON = [{ y: 15, first: 40, n: 8 }, { y: 46, first: 58, n: 7 }, { y: 74, first: 40, n: 8 }] as const;
const SALON_W = 28, SALON_H = 19, SALON_STEP = 36;
/** Places on the great hall's wall. */
export const SLOTS = SALON.reduce((n, r) => n + r.n, 0);

/** A place on the wall: its row, its column, and where it is in the room. */
export function slotPlace(i: number): { row: number; col: number; x: number; y: number } {
  let row = 0, col = i;
  while (row < SALON.length - 1 && col >= SALON[row]!.n) col -= SALON[row++]!.n;
  const r = SALON[row]!;
  return { row, col, x: r.first + col * SALON_STEP, y: r.y };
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

/** What the building is made of, from what is saved. */
export interface Saved {
  /** Every painting, in gallery order. */
  all: readonly Hung[];
  /** The paintings won. */
  hung: ReadonlySet<string>;
  /** The newest paintings won, newest last: the entrance hall shows the last few. */
  newest?: readonly string[];
  themes?: readonly Theme[];
  /** The collections won: each has its room. */
  won?: ReadonlySet<string>;
  /** The great hall's wall. */
  salon?: readonly (string | null)[];
  /** Rooms built with donations. */
  built?: ReadonlySet<Building>;
}

/**
 * The museum, from what is saved. Downstairs: the entrance hall, the studio, the great hall once built, and the rooms of
 * painters' collections won. Upstairs, once there is something to go up to: the landing, the lecture corner once built,
 * and the rooms of the other collections won. Each floor ends in scaffolding behind a sheet, where the next room will go.
 */
export function buildWorld(saved: Saved): World {
  const { all, hung, newest = [], themes = [], won = new Set<string>(), salon = [], built = new Set<Building>() } = saved;
  const ground: Plan = { rooms: [], things: [], width: 0, links: [] }, upper: Plan = { rooms: [], things: [], width: 0, links: [] };
  const add = (p: Plan, id: string, name: string, w: number, more: Partial<Room> = {}): Room => {
    const r: Room = { id, name, x: p.width, w, ...more };
    p.rooms.push(r); p.width += w;
    return r;
  };
  const upstairs = themes.filter((t) => t.upstairs && won.has(t.id));
  const climb = built.has('lecture') || upstairs.length > 0;
  const hall = add(ground, 'hall', 'Entrance hall', climb ? HALL_W + 30 : HALL_W);
  ground.things.push(
    // a friend comes in at the front door to play along
    { id: 'door', kind: 'door', x: hall.x + 22, w: 30, y0: 0, y1: 62, action: 'Two players: a friend joins your campaign', mode: 'duo' },
    { id: 'coat', kind: 'coat', x: hall.x + 54, w: 12, y0: 0, y1: 44, action: 'Looks: how the pieces and the table look', mode: 'looks' },
    { id: 'notice', kind: 'notice', x: hall.x + 82, w: 14, y0: 46, y1: 64, action: 'Patch notes: what is new', mode: 'patches' },
    { id: 'mailbox', kind: 'mailbox', x: hall.x + 110, w: 12, y0: 0, y1: 48, action: 'Read the letters' },
    // the bell hangs over the mailbox, and each has its words above it
    { id: 'bell', kind: 'bell', x: hall.x + 110, w: 9, y0: 66, y1: 78, action: 'Ring the bell' },
    { id: 'calendar', kind: 'calendar', x: hall.x + 140, w: 16, y0: 44, y1: 66, action: 'Daily: a new challenge every day', mode: 'daily' },
    { id: 'board', kind: 'board', x: hall.x + 190, w: 40, y0: 30, y1: 72, action: 'Read the collections board' },
    { id: 'desk', kind: 'desk', x: hall.x + 190, w: 34, y0: 0, y1: 26, action: 'Open the catalogue' },
  );
  // the newest paintings, on the hall's short wall
  const fresh = [...new Set(newest.filter((id) => hung.has(id)))].slice(-HALL_WALL);
  fresh.forEach((id, i) => {
    const a = all.find((x) => x.id === id);
    if (!a) return;
    const s = hangSize(a, 26, 22), x = hall.x + 246 + i * 28;
    ground.things.push({ id: `painting:hall:${id}`, kind: 'painting', x, w: s.w, y0: 52 - s.h / 2, y1: 52 + s.h / 2, action: 'Read the label', art: id });
  });
  if (climb) ground.things.push({ id: 'stairs-up', kind: 'stairs', x: hall.x + STAIRS, w: 28, y0: 0, y1: 60, action: 'Go upstairs', to: 1 });
  // the studio: where paintings are made, in every way there is to play
  const studio = add(ground, 'studio', 'The studio', 300);
  ground.things.push(
    { id: 'easel', kind: 'easel', x: studio.x + 30, w: 24, y0: 0, y1: 60, action: 'The campaign', mode: 'campaign' },
    { id: 'ledger', kind: 'ledger', x: studio.x + 68, w: 26, y0: 44, y1: 72, action: 'The campaign route, and your paintbox', mode: 'ledger' },
    { id: 'stand', kind: 'stand', x: studio.x + 100, w: 18, y0: 0, y1: 44, action: 'Arcade: quick rounds, more pieces each time', mode: 'arcade' },
    { id: 'table', kind: 'table', x: studio.x + 160, w: 50, y0: 0, y1: 30, action: 'Restore' },
    { id: 'workbench', kind: 'workbench', x: studio.x + 226, w: 40, y0: 0, y1: 26, action: 'Custom: one painting, your own rules', mode: 'custom' },
    { id: 'stool', kind: 'stool', x: studio.x + 274, w: 16, y0: 0, y1: 22, action: 'Tutorial: learn to play', mode: 'learn' },
  );
  if (built.has('salon')) {
    // the great hall: a salon wall from the wainscot to the cornice
    const great = add(ground, 'salon', 'The great hall', SALON[0].first + (SALON[0].n - 1) * SALON_STEP + 36);
    const on = (i: number): Hung | null => { const id = salon[i]; return id && hung.has(id) ? all.find((a) => a.id === id) ?? null : null; };
    for (let i = 0; i < SLOTS; i++) {
      const p = slotPlace(i), a = on(i), s = a ? hangSize(a, SALON_W, SALON_H) : { w: 24, h: 17 };
      ground.things.push({ id: `slot:${i}`, kind: 'slot', x: great.x + p.x, w: s.w, y0: p.y - s.h / 2, y1: p.y + s.h / 2, action: a ? 'Change the painting' : 'Hang a painting', slot: i, ...(a ? { art: a.id } : {}) });
      const b = besides(i).find((j) => j > i), c = b === undefined ? null : on(b), why = a && c ? pair(a, c) : null;
      if (why) ground.links.push({ a: i, b: b!, why });
    }
  }
  if (climb) {
    const landing = add(upper, 'landing', 'The upper landing', hall.w);
    upper.things.push(
      { id: 'stairs-down', kind: 'stairs', x: landing.x + STAIRS, w: 28, y0: 0, y1: 40, action: 'Go downstairs', to: 0 },
      { id: 'bench-up', kind: 'bench', x: landing.x + 110, w: 30, y0: 0, y1: 12, action: '' },
    );
    if (built.has('lecture')) {
      // the lecture corner: a lectern and benches for the gallery talk
      const lecture = add(upper, 'lecture', 'The lecture corner', 170);
      upper.things.push(
        { id: 'lectern', kind: 'lectern', x: lecture.x + 40, w: 16, y0: 0, y1: 36, action: 'Give a talk' },
        { id: 'bench-talk', kind: 'bench', x: lecture.x + 90, w: 30, y0: 0, y1: 12, action: '' },
        { id: 'bench-talk-2', kind: 'bench', x: lecture.x + 132, w: 30, y0: 0, y1: 12, action: '' },
      );
    }
  }
  let tone = 0;
  const gallery = (p: Plan, t: Theme) => {
    const paintings = all.filter((a) => a.tags?.includes(t.tag));
    // a salon hang, low and high in turn, each a step along from the last
    const sizes = paintings.map((a) => hangSize(a, ROW_W, ROW_H)), xs: number[] = [];
    const lead = 34;
    sizes.forEach((s, i) => {
      const prev = xs[i - 1], twoBack = xs[i - 2];
      xs.push(Math.max(prev === undefined ? lead + s.w / 2 : prev + STEP, twoBack === undefined ? -Infinity : twoBack + (sizes[i - 2]!.w + s.w) / 2 + GAP));
    });
    const id = `room:${t.id}`, r = add(p, id, t.name, Math.max(150, (xs.at(-1) ?? 0) + (sizes.at(-1)?.w ?? 0) / 2 + 20), { tone: tone++ });
    p.things.push({ id: `plaque:${t.id}`, kind: 'plaque', x: r.x + 17, w: 12, y0: 36, y1: 52, action: 'Read the plaque', collection: t.id, won: true });
    paintings.forEach((a, i) => {
      const s = sizes[i]!, y = ROWS[i % 2]!, on = hung.has(a.id);
      p.things.push({ id: `${on ? 'painting' : 'blank'}:${id}:${a.id}`, kind: on ? 'painting' : 'blank', x: r.x + xs[i]!, w: s.w, y0: y - s.h / 2, y1: y + s.h / 2, action: on ? 'Read the label' : '', art: a.id });
    });
  };
  for (const t of themes) if (won.has(t.id)) gallery(t.upstairs ? upper : ground, t);
  // the next room: scaffolding behind a sheet, with what it waits for
  const sheet = (p: Plan, id: string, builds: Building | null) => {
    const r = add(p, id, builds === 'salon' ? 'The great hall, to build' : builds === 'lecture' ? 'The lecture corner, to build' : 'The next room', 120, { sheet: true });
    if (builds) p.things.push({ id: `build:${builds}`, kind: 'build', x: r.x + 60, w: 56, y0: 30, y1: 66, action: builds === 'salon' ? 'Build the great hall' : 'Build the lecture corner', builds });
  };
  sheet(ground, 'sheet-ground', built.has('salon') ? null : 'salon');
  // the lecture corner waits until the great hall stands: one thing to build at a time
  if (climb || built.has('salon')) sheet(upper, 'sheet-upper', built.has('lecture') ? null : 'lecture');
  return { floors: [ground, upper], start: hall.x + 52 };
}

/** The room at a place along a floor. */
export function roomAt(plan: Plan, x: number): Room {
  return plan.rooms.find((r) => x >= r.x && x < r.x + r.w) ?? plan.rooms[x < 0 ? 0 : plan.rooms.length - 1]!;
}

/** The floor a thing is on, and the thing. */
export function find(world: World, id: string): { floor: number; thing: Thing } | null {
  for (const [floor, p] of world.floors.entries()) {
    const thing = p.things.find((t) => t.id === id);
    if (thing) return { floor, thing };
  }
  return null;
}

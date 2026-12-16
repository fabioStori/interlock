// The museum as a cross-section: a tall building, one room to a storey, that grows upward.
// It starts small: the restoration workshop in the cellar, the entrance hall on the ground and the studio over it.
// The great hall and the lecture corner are built with what visitors leave in the donation box, and a collection's
// room is built once its collection is won, each a storey higher. On top, scaffolding behind a sheet waits for the next.

// Pure data. One unit is 5 cm: a storey is 320 units wide (16 m) and 100 high (5 m), and a visitor 34 tall.
// Heights are above the room's floor; depth z runs from the back wall (0) to the cut-away front (1).

export type ThingKind = 'door' | 'table' | 'painting' | 'blank' | 'easel' | 'crates' | 'bench' | 'desk' | 'plaque' | 'mailbox' | 'slot' | 'lectern' | 'bell' | 'board' | 'build'
  | 'coat' | 'notice' | 'calendar' | 'ledger' | 'stand' | 'workbench' | 'stool' | 'decor' | 'crate';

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
  /** How far forward of the back wall it stands: 0 on the wall, toward 1 at the cut-away front. */
  z?: number;
  /** What using it does, as a short verb phrase for the hint. Empty: it cannot be used. */
  action: string;
  /** A painting's id in puzzles.json. */
  art?: string;
  /** A plaque's collection. */
  collection?: string;
  /** A plaque's collection is won. */
  won?: boolean;
  /** A room to build with donations. */
  builds?: Building;
  /** A place on the great hall's wall, by its number. */
  slot?: number;
  /** A way to play, or another place of the menu, that this thing opens. */
  mode?: Mode;
  /** A piece of decor bought for the room, by its id in DECOR. */
  decor?: string;
}

/** Rooms bought with donations, in the order they are built. */
export type Building = 'salon' | 'lecture' | 'attic';
export const BUILDINGS: readonly Building[] = ['salon', 'lecture', 'attic'];
/** What each costs, from the donation box. */
export const COSTS: Record<Building, number> = { salon: 20, lecture: 40, attic: 30 };
const BUILD_NAMES: Record<Building, string> = { salon: 'The great hall', lecture: 'The lecture corner', attic: 'The attic' };

/** Rooms that can be done up, from level 1 (plain) to 3. */
export type Upgradable = 'cellar' | 'hall' | 'studio' | 'salon' | 'lecture';
export const UPGRADABLE: readonly Upgradable[] = ['cellar', 'hall', 'studio', 'salon', 'lecture'];
export const MAX_LEVEL = 3;
/** What it costs to bring a room up to a level, from the donation box. */
export const LEVEL_COSTS: Record<2 | 3, number> = { 2: 30, 3: 60 };
/** What a level adds to a room, in a few words. */
export const LEVEL_LOOKS: Record<Upgradable, Record<2 | 3, string>> = {
  cellar: { 2: 'Lime-washed vault, a second lamp', 3: 'Brick floor, lanterns on the piers' },
  hall: { 2: 'Wallpaper and wall lights', 3: 'Gilt cornice and rail' },
  studio: { 2: 'Wallpaper and wall lights', 3: 'Gilt cornice and rail' },
  salon: { 2: 'Wallpaper and wall lights', 3: 'Gilt cornice and rail' },
  lecture: { 2: 'Wallpaper and wall lights', 3: 'Gilt cornice and rail' },
};
export const isUpgradable = (id: string): id is Upgradable => (UPGRADABLE as readonly string[]).includes(id);

/** A piece of decor: the room it is for, its name, its price, and its place (the middle along the floor, its depth, its size). */
export interface Decor { id: string; room: Upgradable; name: string; cost: number; x: number; z: number; w: number; h: number; /** On the back wall at this height, not on the floor. */ wall?: number }
export const DECOR: readonly Decor[] = [
  { id: 'hall-rug', room: 'hall', name: 'A long rug', cost: 12, x: 150, z: 0.74, w: 120, h: 0 },
  { id: 'hall-bust', room: 'hall', name: 'A marble bust', cost: 20, x: 258, z: 0.2, w: 12, h: 38 },
  { id: 'hall-palm', room: 'hall', name: 'A palm in a pot', cost: 14, x: 292, z: 0.78, w: 20, h: 40 },
  { id: 'studio-plant', room: 'studio', name: 'A plant on the sill', cost: 10, x: 166, z: 0.16, w: 14, h: 22 },
  { id: 'studio-cast', room: 'studio', name: 'A plaster cast', cost: 18, x: 190, z: 0.74, w: 12, h: 30 },
  { id: 'studio-lamp', room: 'studio', name: 'A tall lamp', cost: 16, x: 304, z: 0.72, w: 12, h: 52 },
  { id: 'cellar-shelf', room: 'cellar', name: 'A shelf of jars', cost: 8, x: 88, z: 0, w: 34, h: 16, wall: 30 },
  { id: 'cellar-clock', room: 'cellar', name: 'A wall clock', cost: 12, x: 252, z: 0, w: 12, h: 12, wall: 42 },
  { id: 'cellar-stove', room: 'cellar', name: 'A stove', cost: 25, x: 250, z: 0.3, w: 18, h: 24 },
  { id: 'salon-rug', room: 'salon', name: 'A round rug', cost: 12, x: 160, z: 0.8, w: 90, h: 0 },
  { id: 'salon-rope', room: 'salon', name: 'Brass posts and a rope', cost: 15, x: 160, z: 0.32, w: 260, h: 14 },
  { id: 'salon-palm', room: 'salon', name: 'A palm in a pot', cost: 14, x: 22, z: 0.8, w: 20, h: 40 },
  { id: 'lecture-board', room: 'lecture', name: 'A blackboard', cost: 14, x: 252, z: 0, w: 40, h: 26, wall: 40 },
  { id: 'lecture-globe', room: 'lecture', name: 'A globe', cost: 18, x: 34, z: 0.45, w: 14, h: 28 },
  { id: 'lecture-plant', room: 'lecture', name: 'A plant in a pot', cost: 10, x: 286, z: 0.3, w: 14, h: 26 },
];
/** How many of the newest paintings hang in the entrance hall. */
export const HALL_WALL = 3;
/** Two paintings side by side on the great hall's wall that go together, by their places, and why. */
export interface Link { a: number; b: number; why: string }

export interface Room { id: string; name: string; x: number; w: number; /** A collection room's wall colour, by its place. */ tone?: number; /** Not built yet: scaffolding behind a sheet. */ sheet?: boolean; /** How far it is done up, 1 to 3. */ level?: number }
/** One storey: its room, what is in it, and its size. */
export interface Plan { rooms: Room[]; things: Thing[]; width: number; height: number; links: Link[] }
/** The storeys from the cellar up; ground is the entrance hall's; visitors come in at start and climb at stair. */
export interface World { floors: Plan[]; ground: number; start: number; stair: number }

/** A painting of the gallery, as much as the world needs. */
export interface Hung { id: string; title: string; w: number; h: number; tags?: readonly string[]; artist?: string; date?: string }
/** A themed collection, as much as the world needs. */
export interface Theme { id: string; name: string; tag: string; upstairs: boolean }

/** A storey's width and its usual height, in units; the cellar is lower. */
export const RW = 320, CEILING = 100, CELLAR = 70, ATTIC = 84;
/** The wainscot's top and the picture rail, above the floor. */
export const WAINSCOT = 18, RAIL = 94;
/** The tallest a painting hangs, and the widest. */
const PAINT_H = 30, PAINT_W = 38;
/** Where visitors take the stairs: a doorway at the right end of every storey. */
const STAIR = RW - 14;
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

/** A collection room's wall: how many rows, how many to a row, how high the room, and each painting's place and box. */
export function hangRows(n: number): { rows: number; per: number; height: number; place: (i: number) => { x: number; y: number; w: number; h: number } } {
  const rows = Math.max(2, Math.ceil(n / 8)), per = Math.max(1, Math.ceil(n / rows));
  const height = rows <= 3 ? CEILING : 32 + rows * 24;
  const pitch = (height - 6 - WAINSCOT - 6) / rows, left = 34, span = RW - left - 34, step = span / per;
  return { rows, per, height, place: (i) => {
    const r = Math.floor(i / per), c = i % per;
    // the top row first, as a wall is read; a row with fewer paintings is set in the middle
    const inRow = Math.min(per, n - r * per), x = left + step * (c + 0.5) + (per - inRow) * step / 2;
    return { x, y: height - 6 - pitch * (r + 0.5), w: Math.min(PAINT_W, step - 8), h: Math.min(PAINT_H, pitch * 0.72) };
  } };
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
  /** How far each room is done up; 1 if missing. */
  levels?: Partial<Record<Upgradable, number>>;
  /** The decor bought, by id. */
  decor?: ReadonlySet<string>;
  /** Henry's crate in the attic has been opened. */
  crate?: boolean;
}

/**
 * The museum, from what is saved, from the cellar up: the restoration workshop, the entrance hall, the studio, the great
 * hall and the lecture corner once built, the rooms of the collections won, and scaffolding behind a sheet on top.
 */
export function buildWorld(saved: Saved): World {
  const { all, hung, newest = [], themes = [], won = new Set<string>(), salon = [], built = new Set<Building>(), levels = {}, decor = new Set<string>() } = saved;
  const floors: Plan[] = [];
  const storey = (id: string, name: string, height = CEILING, more: Partial<Room> = {}): Plan => {
    const level = isUpgradable(id) ? levelOf(levels, id) : undefined;
    const p: Plan = { rooms: [{ id, name, x: 0, w: RW, ...more, ...(level ? { level } : {}) }], things: [], width: RW, height, links: [] };
    // the decor bought for it, painted into the room: nothing to use
    if (isUpgradable(id)) for (const d of DECOR) if (d.room === id && decor.has(d.id)) p.things.push(decorThing(d));
    floors.push(p);
    return p;
  };
  // the cellar: the restoration workshop, a bench under a lamp, crates against the wall
  const cellar = storey('cellar', 'Restoration', CELLAR);
  cellar.things.push({ id: 'table', kind: 'table', x: 170, w: 70, y0: 0, y1: 22, z: 0.5, action: 'Restore' });
  const ground = floors.length;
  const hall = storey('hall', 'Entrance hall');
  hall.things.push(
    // the front door is the way out, to the menu
    { id: 'door', kind: 'door', x: 28, w: 34, y0: 0, y1: 62, action: 'The way out: back to the menu' },
    { id: 'coat', kind: 'coat', x: 62, w: 14, y0: 0, y1: 40, z: 0.3, action: 'Looks: how the pieces and the table look', mode: 'looks' },
    // the things on the wall hang high, in one row under the picture rail, so the wall is used and their tags have room under them
    { id: 'notice', kind: 'notice', x: 64, w: 16, y0: 62, y1: 82, action: 'Patch notes: what is new', mode: 'patches' },
    { id: 'mailbox', kind: 'mailbox', x: 116, w: 13, y0: 0, y1: 26, z: 0.2, action: 'Read the letters' },
    // the Open/Closed sign hangs over the mailbox (still a 'bell' to the code)
    { id: 'bell', kind: 'bell', x: 112, w: 14, y0: 66, y1: 78, action: 'The sign on the door: open the museum to visitors' },
    { id: 'calendar', kind: 'calendar', x: 160, w: 16, y0: 60, y1: 82, action: 'Daily: a new challenge every day', mode: 'daily' },
    { id: 'board', kind: 'board', x: 204, w: 44, y0: 52, y1: 88, action: 'Read the collections board' },
    { id: 'desk', kind: 'desk', x: 198, w: 52, y0: 0, y1: 21, z: 0.32, action: 'Open the catalogue' },
  );
  // the newest paintings, on the hall's wall by the stairs; the doorway to them is at the right end
  const fresh = [...new Set(newest.filter((id) => hung.has(id)))].slice(-HALL_WALL);
  fresh.forEach((id, i) => {
    const a = all.find((x) => x.id === id);
    if (!a) return;
    const s = hangSize(a, 20, 20), x = 240 + i * 22;
    hall.things.push({ id: `painting:hall:${id}`, kind: 'painting', x, w: s.w, y0: 70 - s.h / 2, y1: 70 + s.h / 2, action: 'Read the label', art: id });
  });
  // the studio: where paintings are made, in every way there is to play
  const studio = storey('studio', 'The studio');
  studio.things.push(
    { id: 'easel', kind: 'easel', x: 52, w: 34, y0: 0, y1: 66, z: 0.42, action: 'The campaign', mode: 'campaign' },
    { id: 'ledger', kind: 'ledger', x: 98, w: 24, y0: 58, y1: 84, action: 'The campaign route, and your paintbox', mode: 'ledger' },
    { id: 'stand', kind: 'stand', x: 132, w: 20, y0: 0, y1: 44, z: 0.25, action: 'Arcade: quick rounds, more pieces each time', mode: 'arcade' },
    { id: 'workbench', kind: 'workbench', x: 236, w: 44, y0: 0, y1: 24, z: 0.45, action: 'Custom: one painting, your own rules', mode: 'custom' },
    { id: 'stool', kind: 'stool', x: 284, w: 16, y0: 0, y1: 18, z: 0.55, action: 'Tutorial: learn to play', mode: 'learn' },
  );
  if (built.has('salon')) {
    // the great hall: a salon wall from the wainscot to the cornice
    const great = storey('salon', 'The great hall');
    const on = (i: number): Hung | null => { const id = salon[i]; return id && hung.has(id) ? all.find((a) => a.id === id) ?? null : null; };
    for (let i = 0; i < SLOTS; i++) {
      const p = slotPlace(i), a = on(i), s = a ? hangSize(a, SALON_W, SALON_H) : { w: 24, h: 17 }, y = p.y + 10;
      great.things.push({ id: `slot:${i}`, kind: 'slot', x: p.x - 6, w: s.w, y0: y - s.h / 2, y1: y + s.h / 2, action: a ? 'Change the painting' : 'Hang a painting', slot: i, ...(a ? { art: a.id } : {}) });
      const b = besides(i).find((j) => j > i), c = b === undefined ? null : on(b), why = a && c ? pair(a, c) : null;
      if (why) great.links.push({ a: i, b: b!, why });
    }
  }
  if (built.has('lecture')) {
    // the lecture corner: a lectern and benches for the gallery talk
    const lecture = storey('lecture', 'The lecture corner');
    lecture.things.push(
      { id: 'lectern', kind: 'lectern', x: 76, w: 18, y0: 0, y1: 34, z: 0.3, action: 'Give a talk' },
      { id: 'bench-talk', kind: 'bench', x: 160, w: 44, y0: 0, y1: 10, z: 0.55, action: '' },
      { id: 'bench-talk-2', kind: 'bench', x: 226, w: 44, y0: 0, y1: 10, z: 0.55, action: '' },
    );
  }
  let tone = 0;
  for (const t of themes) {
    if (!won.has(t.id)) continue;
    const paintings = all.filter((a) => a.tags?.includes(t.tag)), wall = hangRows(paintings.length);
    const id = `room:${t.id}`, p = storey(id, t.name, wall.height, { tone: tone++ });
    p.things.push({ id: `plaque:${t.id}`, kind: 'plaque', x: 16, w: 12, y0: 34, y1: 50, action: 'Read the plaque', collection: t.id, won: true });
    paintings.forEach((a, i) => {
      const at = wall.place(i), s = hangSize(a, at.w, at.h), on = hung.has(a.id);
      p.things.push({ id: `${on ? 'painting' : 'blank'}:${id}:${a.id}`, kind: on ? 'painting' : 'blank', x: at.x, w: s.w, y0: at.y - s.h / 2, y1: at.y + s.h / 2, action: on ? 'Read the label' : '', art: a.id });
    });
  }
  if (built.has('attic')) {
    // the attic under the roof: Henry's things, and his crate
    const attic = storey('attic', 'The attic', ATTIC);
    attic.things.push(saved.crate
      ? { id: 'crate', kind: 'crate', x: 150, w: 40, y0: 0, y1: 22, z: 0.45, action: '' }
      : { id: 'crate', kind: 'crate', x: 150, w: 40, y0: 0, y1: 22, z: 0.45, action: 'Open Henry’s crate' });
  }
  // the next room: scaffolding behind a sheet on top, with what it waits for; one thing to build at a time. Once all are
  // built, the attic is the top storey, under the roof.
  const next = nextBuilding(built);
  if (next) {
    const sheet = storey('sheet', `${BUILD_NAMES[next]}, to build`, CEILING, { sheet: true });
    sheet.things.push({ id: `build:${next}`, kind: 'build', x: RW / 2, w: 70, y0: 30, y1: 70, action: `Build ${BUILD_NAMES[next].replace(/^The /, 'the ')}`, builds: next });
  }
  return { floors, ground, start: 28 + 30, stair: STAIR };
}

/** The next room to build, or null once all are. */
export const nextBuilding = (built: ReadonlySet<Building>): Building | null => BUILDINGS.find((b) => !built.has(b)) ?? null;
/** A room's level, 1 to 3. */
export function levelOf(levels: Partial<Record<Upgradable, number>>, room: Upgradable): number {
  const n = levels[room];
  return typeof n === 'number' && Number.isInteger(n) ? Math.max(1, Math.min(MAX_LEVEL, n)) : 1;
}
/** The visitors the rooms done up bring to an opening hour: one for each level above the first. */
export const levelVisitors = (levels: Partial<Record<Upgradable, number>>): number => UPGRADABLE.reduce((n, r) => n + levelOf(levels, r) - 1, 0);
function decorThing(d: Decor): Thing {
  const y0 = d.wall ?? 0;
  return { id: `decor:${d.id}`, kind: 'decor', x: d.x, w: d.w, y0, y1: y0 + d.h, z: d.z, action: '', decor: d.id };
}

/** The room at a place along a floor: a storey has one. */
export function roomAt(plan: Plan, _x?: number): Room {
  return plan.rooms[0]!;
}

/** The floor a thing is on, and the thing. */
export function find(world: World, id: string): { floor: number; thing: Thing } | null {
  for (const [floor, p] of world.floors.entries()) {
    const thing = p.things.find((t) => t.id === id);
    if (thing) return { floor, thing };
  }
  return null;
}

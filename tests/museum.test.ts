import { describe, expect, it } from 'vitest';
import { besides, buildWorld, RW, COSTS, DECOR, find, HALL_WALL, LEVEL_COSTS, levelVisitors, MAX_LEVEL, nextBuilding, UPGRADABLE, hangSize, pair, readSalon, roomAt, slotPlace, SLOTS, type Building, type Hung, type Theme } from '../src/museum/world';

const hung: Hung[] = [{ id: 'a', title: 'A', w: 800, h: 600, tags: ['mo'] }, { id: 'b', title: 'B', w: 500, h: 900, tags: ['mo', 'blue'] }, { id: 'c', title: 'C', w: 1200, h: 400, tags: ['mo'] }, { id: 'd', title: 'D', w: 700, h: 700, tags: ['blue'] }, { id: 'e', title: 'E', w: 700, h: 500 }];
const themes: Theme[] = [{ id: 'monet', name: 'Monet', tag: 'mo', upstairs: false }, { id: 'blue', name: 'Blue', tag: 'blue', upstairs: true }, { id: 'red', name: 'Red', tag: 'red', upstairs: true }];
const all = (...ids: string[]) => new Set(ids);
const built = (...b: Building[]) => new Set<Building>(b);
const ids = (w: ReturnType<typeof buildWorld>) => w.floors.map((p) => p.rooms.map((r) => r.id));

describe('the museum building', () => {
  it('starts small: the cellar workshop, the entrance hall, the studio, and the great hall waiting under a sheet on top', () => {
    const w = buildWorld({ all: hung, hung: all('a', 'b'), themes });
    expect(ids(w)).toEqual([['cellar'], ['hall'], ['studio'], ['sheet']]);
    expect(w.ground).toBe(1);
    expect(find(w, 'build:salon')).toMatchObject({ floor: 3, thing: { kind: 'build', builds: 'salon' } });
    expect(find(w, 'build:lecture')).toBeNull();
    for (const [id, floor] of [['door', 1], ['bell', 1], ['mailbox', 1], ['board', 1], ['desk', 1], ['easel', 2], ['table', 0]] as const) expect(find(w, id)!.floor).toBe(floor);
    expect(w.floors[0]!.height).toBeLessThan(w.floors[1]!.height);
  });

  it('a collection room opens only once its collection is won, a storey of its own, with blanks for paintings not hung', () => {
    const w = buildWorld({ all: hung, hung: all('a', 'b'), themes, won: all('monet', 'blue') });
    expect(ids(w)).toEqual([['cellar'], ['hall'], ['studio'], ['room:monet'], ['room:blue'], ['sheet']]);
    const monet = w.floors[3]!.things.filter((t) => /:(a|b|c)$/.test(t.id));
    expect(monet.map((t) => t.kind)).toEqual(['painting', 'painting', 'blank']);
    expect(w.floors[4]!.things.filter((t) => t.kind === 'painting' || t.kind === 'blank').map((t) => t.id)).toEqual(['painting:room:blue:b', 'blank:room:blue:d']);
    expect(w.floors[3]!.things.find((t) => t.kind === 'plaque')).toMatchObject({ collection: 'monet', won: true });
    expect(w.floors[3]!.rooms[0]!.tone).toBe(0);
    expect(w.floors[4]!.rooms[0]!.tone).toBe(1);
    // hung paintings of a collection not won yet open no room
    expect(ids(buildWorld({ all: hung, hung: all('a', 'b', 'c'), themes })).flat()).not.toContain('room:monet');
    for (const p of w.floors) expect(p.width).toBe(RW);
  });

  it('the great hall and lecture corner are built one after the other, each a storey on top, under the next sheet', () => {
    const one = buildWorld({ all: hung, hung: all(), themes, built: built('salon') });
    expect(ids(one)).toEqual([['cellar'], ['hall'], ['studio'], ['salon'], ['sheet']]);
    expect(find(one, 'build:lecture')!.floor).toBe(4);
    const both = buildWorld({ all: hung, hung: all(), themes, built: built('salon', 'lecture') });
    expect(ids(both)).toEqual([['cellar'], ['hall'], ['studio'], ['salon'], ['lecture'], ['sheet']]);
    expect(find(both, 'lectern')!.floor).toBe(4);
    expect(find(both, 'build:salon')).toBeNull();
    expect(find(both, 'build:attic')!.floor).toBe(5);
    expect(both.floors.at(-1)!.rooms[0]!.sheet).toBe(true);
    expect(COSTS.salon).toBeLessThan(COSTS.lecture);
  });

  it('the attic is built last, under the roof over every room, and holds Henry’s crate until it is opened', () => {
    expect(nextBuilding(built())).toBe('salon');
    expect(nextBuilding(built('salon', 'lecture'))).toBe('attic');
    expect(nextBuilding(built('salon', 'lecture', 'attic'))).toBeNull();
    const w = buildWorld({ all: hung, hung: all('a'), themes, won: all('monet'), built: built('salon', 'lecture', 'attic') });
    expect(ids(w)).toEqual([['cellar'], ['hall'], ['studio'], ['salon'], ['lecture'], ['room:monet'], ['attic']]);
    expect(find(w, 'crate')!.thing.action).not.toBe('');
    const opened = buildWorld({ all: hung, hung: all('a'), themes, built: built('salon', 'lecture', 'attic'), crate: true });
    expect(find(opened, 'crate')!.thing.action).toBe('');
  });

  it('rooms are done up to level 3, each level bringing a visitor, and the decor bought stands in its room', () => {
    expect(levelVisitors({})).toBe(0);
    expect(levelVisitors({ hall: 2, cellar: 3 })).toBe(3);
    expect(LEVEL_COSTS[2]).toBeLessThan(LEVEL_COSTS[3]);
    expect(MAX_LEVEL).toBe(3);
    const w = buildWorld({ all: hung, hung: all(), themes, built: built('salon', 'lecture'), levels: { hall: 3 }, decor: all('hall-rug', 'salon-palm') });
    expect(w.floors[1]!.rooms[0]!.level).toBe(3);
    expect(w.floors[2]!.rooms[0]!.level).toBe(1);
    expect(find(w, 'decor:hall-rug')).toMatchObject({ floor: 1, thing: { kind: 'decor', action: '' } });
    expect(find(w, 'decor:salon-palm')!.floor).toBe(3);
    expect(find(w, 'decor:hall-bust')).toBeNull();
    // every room that can be done up has decor, and every piece stands inside its room
    for (const r of UPGRADABLE) expect(DECOR.some((d) => d.room === r)).toBe(true);
    for (const d of DECOR) { expect(d.x - d.w / 2).toBeGreaterThanOrEqual(0); expect(d.x + d.w / 2).toBeLessThanOrEqual(RW); }
  });

  it('the newest paintings hang in the hall, no more than its wall holds', () => {
    const w = buildWorld({ all: hung, hung: all('a', 'b', 'c', 'd', 'e'), newest: ['a', 'b', 'c', 'd', 'e'], themes });
    const wall = w.floors[1]!.things.filter((t) => t.id.startsWith('painting:hall:'));
    expect(wall.map((t) => t.art)).toEqual(['c', 'd', 'e'].slice(-HALL_WALL));
    for (const t of wall) expect(t.x + t.w / 2).toBeLessThan(RW);
  });

  it('hangs a collection room in rows, the top row first, none overlapping, all inside the storey', () => {
    const many: Hung[] = Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, title: '', w: 400 + i * 120, h: 600, tags: ['mo'] }));
    const w = buildWorld({ all: many, hung: all(...many.map((p) => p.id)), themes, won: all('monet') });
    const plan = w.floors.find((p) => p.rooms[0]!.id === 'room:monet')!;
    const ps = plan.things.filter((t) => t.kind === 'painting');
    expect(ps).toHaveLength(9);
    const rows = [...new Set(ps.map((t) => (t.y0 + t.y1) / 2))];
    expect(rows.length).toBeGreaterThan(1);
    expect(rows).toEqual([...rows].sort((x, y) => y - x));
    for (const t of ps) {
      expect(t.x - t.w / 2).toBeGreaterThan(0);
      expect(t.x + t.w / 2).toBeLessThan(RW);
      expect(t.y1).toBeLessThan(plan.height);
    }
    for (const [i, p] of ps.entries()) for (const q of ps.slice(i + 1)) {
      const apart = p.x + p.w / 2 <= q.x - q.w / 2 || q.x + q.w / 2 <= p.x - p.w / 2 || p.y1 <= q.y0 || q.y1 <= p.y0;
      expect(apart).toBe(true);
    }
  });

  it('paintings keep their shape inside the largest frame', () => {
    for (const p of hung) {
      const s = hangSize(p);
      expect(s.w / s.h).toBeCloseTo(p.w / p.h);
      expect(s.w).toBeLessThanOrEqual(38.0001);
      expect(s.h).toBeLessThanOrEqual(30.0001);
    }
  });

  it('every thing sits inside one room', () => {
    const w = buildWorld({ all: hung, hung: all('a', 'b', 'd'), newest: ['a', 'b', 'd'], themes, won: all('monet', 'blue'), built: built('salon', 'lecture') });
    for (const p of w.floors) for (const t of p.things) {
      const r = roomAt(p, t.x);
      expect(t.x).toBeGreaterThanOrEqual(r.x);
      expect(t.x).toBeLessThan(r.x + r.w);
    }
  });
});

describe('the great hall', () => {
  const art: Hung[] = [
    { id: 'a', title: 'A', w: 800, h: 600, artist: 'Monet', date: '1899', tags: ['mo'] },
    { id: 'b', title: 'B', w: 600, h: 800, artist: 'Monet', date: '1904', tags: ['mo'] },
    { id: 'c', title: 'C', w: 700, h: 700, artist: 'Degas', date: 'c. 1880', tags: ['blue'] },
    { id: 'd', title: 'D', w: 700, h: 700, artist: 'Vermeer', date: '1665' },
  ];

  it('has three rows of places, the middle one set between the others, beside each other only along a row', () => {
    expect(SLOTS).toBe(23);
    const rows = Array.from({ length: SLOTS }, (_, i) => slotPlace(i));
    expect(rows.filter((p) => p.row === 0)).toHaveLength(8);
    expect(rows.filter((p) => p.row === 1)).toHaveLength(7);
    expect(rows.filter((p) => p.row === 2)).toHaveLength(8);
    expect(slotPlace(8).x).toBe((slotPlace(0).x + slotPlace(1).x) / 2);
    expect(besides(0)).toEqual([1]);
    expect(besides(7)).toEqual([6]);
    expect(besides(8)).toEqual([9]);
    expect(besides(16)).toEqual([15, 17]);
  });

  it('knows why paintings go together: the same painter, then the same collection, then the same century', () => {
    expect(pair(art[0]!, art[1]!)).toBe('Same painter');
    expect(pair(art[0]!, { ...art[2]!, tags: ['mo'] })).toBe('Same collection');
    expect(pair(art[0]!, { ...art[2]!, date: '1850' })).toBe('Same century');
    expect(pair(art[0]!, art[3]!)).toBeNull();
  });

  it('keeps a stored wall sound: the right length, no painting twice, nothing strange', () => {
    const wall = readSalon(['a', 'a', 7, null, 'b']);
    expect(wall).toHaveLength(SLOTS);
    expect(wall.slice(0, 5)).toEqual(['a', null, null, null, 'b']);
    expect(readSalon('nonsense').every((x) => x === null)).toBe(true);
  });

  it('hangs what is on the wall, joins neighbours that go together, and leaves out paintings no longer hung', () => {
    const wall = readSalon([]);
    wall[0] = 'a'; wall[1] = 'b'; wall[2] = 'd'; wall[15] = 'c';
    const w = buildWorld({ all: art, hung: all('a', 'b', 'c'), salon: wall, built: built('salon') }), ground = w.floors.find((p) => p.rooms[0]!.id === 'salon')!;
    const slots = ground.things.filter((t) => t.kind === 'slot');
    expect(slots).toHaveLength(SLOTS);
    expect(slots.slice(0, 3).map((t) => t.art ?? null)).toEqual(['a', 'b', null]);
    expect(slots[0]!.action).toBe('Change the painting');
    expect(slots[2]!.action).toBe('Hang a painting');
    expect(ground.links).toEqual([{ a: 0, b: 1, why: 'Same painter' }]);
    for (const t of slots) expect(roomAt(ground, t.x).id).toBe('salon');
  });

  it('is not there until it is built', () => {
    expect(buildWorld({ all: art, hung: all('a') }).floors.some((p) => p.things.some((t) => t.kind === 'slot'))).toBe(false);
  });
});

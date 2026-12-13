import { describe, expect, it } from 'vitest';
import { besides, buildWorld, COSTS, find, HALL_WALL, hangSize, pair, readSalon, roomAt, slotPlace, SLOTS, type Building, type Hung, type Theme } from '../src/museum/world';

const hung: Hung[] = [{ id: 'a', title: 'A', w: 800, h: 600, tags: ['mo'] }, { id: 'b', title: 'B', w: 500, h: 900, tags: ['mo', 'blue'] }, { id: 'c', title: 'C', w: 1200, h: 400, tags: ['mo'] }, { id: 'd', title: 'D', w: 700, h: 700, tags: ['blue'] }, { id: 'e', title: 'E', w: 700, h: 500 }];
const themes: Theme[] = [{ id: 'monet', name: 'Monet', tag: 'mo', upstairs: false }, { id: 'blue', name: 'Blue', tag: 'blue', upstairs: true }, { id: 'red', name: 'Red', tag: 'red', upstairs: true }];
const all = (...ids: string[]) => new Set(ids);
const built = (...b: Building[]) => new Set<Building>(b);
const ids = (w: ReturnType<typeof buildWorld>) => w.floors.map((p) => p.rooms.map((r) => r.id));

describe('the museum building', () => {
  it('starts small: the entrance hall, the studio and scaffolding for the great hall, nothing upstairs', () => {
    const w = buildWorld({ all: hung, hung: all('a', 'b'), themes });
    expect(ids(w)).toEqual([['hall', 'studio', 'sheet-ground'], []]);
    expect(find(w, 'build:salon')!.thing).toMatchObject({ kind: 'build', builds: 'salon' });
    expect(find(w, 'build:lecture')).toBeNull();
    expect(find(w, 'stairs-up')).toBeNull();
    for (const id of ['door', 'bell', 'mailbox', 'board', 'desk', 'table']) expect(find(w, id)).not.toBeNull();
    expect(roomAt(w.floors[0]!, find(w, 'table')!.thing.x).id).toBe('studio');
    expect(roomAt(w.floors[0]!, w.start).id).toBe('hall');
  });

  it('a collection room opens only once its collection is won: artists below, the rest upstairs, blanks for paintings not hung', () => {
    const w = buildWorld({ all: hung, hung: all('a', 'b'), themes, won: all('monet', 'blue') });
    expect(ids(w)).toEqual([['hall', 'studio', 'room:monet', 'sheet-ground'], ['landing', 'room:blue', 'sheet-upper']]);
    const monet = w.floors[0]!.things.filter((t) => /:(a|b|c)$/.test(t.id));
    expect(monet.map((t) => t.kind)).toEqual(['painting', 'painting', 'blank']);
    expect(w.floors[1]!.things.filter((t) => t.kind === 'painting' || t.kind === 'blank').map((t) => t.id)).toEqual(['painting:room:blue:b', 'blank:room:blue:d']);
    expect(w.floors[0]!.things.find((t) => t.kind === 'plaque')).toMatchObject({ collection: 'monet', won: true });
    // hung paintings of a collection not won yet open no room
    expect(ids(buildWorld({ all: hung, hung: all('a', 'b', 'c'), themes }))[0]).not.toContain('room:monet');
    for (const p of w.floors) expect(p.width).toBe(p.rooms.at(-1)!.x + p.rooms.at(-1)!.w);
  });

  it('the great hall and lecture corner are built one after the other, and the stairs come with something upstairs', () => {
    const one = buildWorld({ all: hung, hung: all(), themes, built: built('salon') });
    expect(ids(one)).toEqual([['hall', 'studio', 'salon', 'sheet-ground'], ['sheet-upper']]);
    expect(find(one, 'build:lecture')!.floor).toBe(1);
    expect(find(one, 'stairs-up')).toBeNull();
    const both = buildWorld({ all: hung, hung: all(), themes, built: built('salon', 'lecture') });
    expect(ids(both)).toEqual([['hall', 'studio', 'salon', 'sheet-ground'], ['landing', 'lecture', 'sheet-upper']]);
    expect(find(both, 'lectern')!.floor).toBe(1);
    expect(find(both, 'build:salon')).toBeNull();
    const up = find(both, 'stairs-up')!, down = find(both, 'stairs-down')!;
    expect([up.floor, up.thing.to, down.floor, down.thing.to]).toEqual([0, 1, 1, 0]);
    expect(up.thing.x).toBe(down.thing.x);
    expect(COSTS.salon).toBeLessThan(COSTS.lecture);
  });

  it('the newest paintings hang in the hall, no more than its wall holds', () => {
    const w = buildWorld({ all: hung, hung: all('a', 'b', 'c', 'd', 'e'), newest: ['a', 'b', 'c', 'd', 'e'], themes });
    const wall = w.floors[0]!.things.filter((t) => t.id.startsWith('painting:hall:'));
    expect(wall.map((t) => t.art)).toEqual(['c', 'd', 'e'].slice(-HALL_WALL));
    for (const t of wall) expect(roomAt(w.floors[0]!, t.x).id).toBe('hall');
  });

  it('hangs a collection room low and high in turn, with no two on a row overlapping', () => {
    const many: Hung[] = Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, title: '', w: 400 + i * 120, h: 600, tags: ['mo'] }));
    const w = buildWorld({ all: many, hung: all(...many.map((p) => p.id)), themes, won: all('monet') });
    const room = w.floors[0]!.rooms.find((r) => r.id === 'room:monet')!;
    const ps = w.floors[0]!.things.filter((t) => t.kind === 'painting' && t.id.startsWith('painting:room:'));
    for (let i = 0; i < ps.length; i++) {
      expect(ps[i]!.y0 > 50).toBe(i % 2 === 0);
      expect(ps[i]!.x - ps[i]!.w / 2).toBeGreaterThan(room.x);
      expect(ps[i]!.x + ps[i]!.w / 2).toBeLessThan(room.x + room.w);
      if (i >= 2) expect(ps[i]!.x - ps[i]!.w / 2).toBeGreaterThan(ps[i - 2]!.x + ps[i - 2]!.w / 2);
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
    const w = buildWorld({ all: art, hung: all('a', 'b', 'c'), salon: wall, built: built('salon') }), ground = w.floors[0]!;
    const slots = ground.things.filter((t) => t.kind === 'slot');
    expect(slots).toHaveLength(SLOTS);
    expect(slots.slice(0, 3).map((t) => t.art ?? null)).toEqual(['a', 'b', null]);
    expect(slots[0]!.action).toBe('Change the painting');
    expect(slots[2]!.action).toBe('Hang a painting');
    expect(ground.links).toEqual([{ a: 0, b: 1, why: 'Same painter' }]);
    for (const t of slots) expect(roomAt(ground, t.x).id).toBe('salon');
  });

  it('is not there until it is built', () => {
    expect(buildWorld({ all: art, hung: all('a') }).floors[0]!.things.some((t) => t.kind === 'slot')).toBe(false);
  });
});

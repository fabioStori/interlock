import { describe, expect, it } from 'vitest';
import { besides, buildWorld, find, hangSize, nearest, pair, PLANK, readSalon, roomAt, slotPlace, SLOTS, standAt, thingAt, type Hung, type Theme } from '../src/museum/world';
import { DASH, drop, fall, FAR, HOLD, jump, RUN, WALK, walk, walker, type Ledge, type Walker } from '../src/museum/walker';

const hung: Hung[] = [{ id: 'a', title: 'A', w: 800, h: 600, tags: ['mo'] }, { id: 'b', title: 'B', w: 500, h: 900, tags: ['mo', 'blue'] }, { id: 'c', title: 'C', w: 1200, h: 400, tags: ['mo'] }, { id: 'd', title: 'D', w: 700, h: 700, tags: ['blue'] }, { id: 'e', title: 'E', w: 700, h: 500 }];
const themes: Theme[] = [{ id: 'monet', name: 'Monet', tag: 'mo', upstairs: false }, { id: 'blue', name: 'Blue', tag: 'blue', upstairs: true }, { id: 'red', name: 'Red', tag: 'red', upstairs: true }];
const all = (...ids: string[]) => new Set(ids);

describe('the museum world', () => {
  it('opens a room for each collection with a painting hung: artists below, the rest upstairs, blanks for paintings not won', () => {
    const w = buildWorld(hung, all('a', 'b'), themes, all('monet'));
    const [ground, upper] = w.floors;
    expect(ground!.rooms.map((r) => r.id)).toEqual(['hall', 'studio', 'salon', 'room:monet']);
    expect(upper!.rooms.map((r) => r.id)).toEqual(['landing', 'lecture', 'room:blue']);
    const monet = ground!.things.filter((t) => t.id.endsWith(':a') || t.id.endsWith(':b') || t.id.endsWith(':c'));
    expect(monet.map((t) => t.kind)).toEqual(['painting', 'painting', 'blank']);
    expect(upper!.things.filter((t) => t.kind === 'painting' || t.kind === 'blank').map((t) => t.id)).toEqual(['painting:room:blue:b', 'blank:room:blue:d']);
    expect(ground!.things.find((t) => t.kind === 'plaque')).toMatchObject({ collection: 'monet', won: true });
    expect(upper!.things.find((t) => t.kind === 'plaque')).toMatchObject({ collection: 'blue', won: false });
    expect(roomAt(ground!, w.start).id).toBe('hall');
    for (const p of w.floors) expect(p.width).toBe(p.rooms.at(-1)!.x + p.rooms.at(-1)!.w);
  });

  it('hangs a salon wall, low and high in turn, with no two on a row overlapping and each with its own place to stand', () => {
    const many: Hung[] = Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, title: '', w: 400 + i * 120, h: 600, tags: ['mo'] }));
    const w = buildWorld(many, all('p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'), themes);
    const ps = w.floors[0]!.things.filter((t) => t.kind === 'painting'), room = w.floors[0]!.rooms.at(-1)!;
    for (let i = 0; i < ps.length; i++) {
      expect(ps[i]!.y0 > 50).toBe(i % 2 === 0);
      expect(ps[i]!.x - ps[i]!.w / 2).toBeGreaterThan(room.x);
      expect(ps[i]!.x + ps[i]!.w / 2).toBeLessThan(room.x + room.w);
      if (i >= 2) expect(ps[i]!.x - ps[i]!.w / 2).toBeGreaterThan(ps[i - 2]!.x + ps[i - 2]!.w / 2);
      expect(nearest(w.floors[0]!, ps[i]!.x)?.id).toBe(ps[i]!.id);
    }
  });

  it('paintings in no collection hang in a room of their own; with nothing hung there are only the hall, studio, great hall and landing', () => {
    expect(buildWorld(hung, all('e'), themes).floors[0]!.rooms.at(-1)!.id).toBe('room:more');
    const w = buildWorld(hung, all(), themes);
    expect(w.floors.map((p) => p.rooms.map((r) => r.id))).toEqual([['hall', 'studio', 'salon'], ['landing', 'lecture']]);
    expect(roomAt(w.floors[0]!, find(w, 'table')!.thing.x).id).toBe('studio');
  });

  it('the stairs meet: up from the hall and down from the landing, at the same place', () => {
    const w = buildWorld(hung, all('a'), themes), up = find(w, 'stairs-up')!, down = find(w, 'stairs-down')!;
    expect([up.floor, up.thing.to, down.floor, down.thing.to]).toEqual([0, 1, 1, 0]);
    expect(up.thing.x).toBe(down.thing.x);
    expect(nearest(w.floors[0]!, up.thing.x)?.id).toBe('stairs-up');
    expect(nearest(w.floors[0]!, find(w, 'desk')!.thing.x)?.id).toBe('desk');
  });

  it('paintings keep their shape inside the largest frame', () => {
    for (const p of hung) {
      const s = hangSize(p);
      expect(s.w / s.h).toBeCloseTo(p.w / p.h);
      expect(s.w).toBeLessThanOrEqual(38.0001);
      expect(s.h).toBeLessThanOrEqual(30.0001);
    }
  });

  it('finds what is in reach and what is tapped, and where to stand to use it', () => {
    const world = buildWorld(hung, all('a', 'b', 'c'), themes), w = world.floors[0]!, table = w.things.find((t) => t.id === 'table')!;
    expect(nearest(w, table.x)?.id).toBe('table');
    expect(nearest(w, standAt(table, 0))?.id).toBe('table');
    expect(nearest(w, standAt(table, w.width))?.id).toBe('table');
    expect(nearest(w, w.things.find((t) => t.id === 'bench')!.x)).toBeNull(); // a bench is only to look at
    expect(thingAt(w, table.x, 20)?.id).toBe('table');
    expect(thingAt(w, table.x, 80)).toBeNull();
    const p = w.things.find((t) => t.art === 'b')!;
    expect(thingAt(w, p.x, (p.y0 + p.y1) / 2)?.id).toBe(p.id);
    const blank = buildWorld(hung, all('a'), themes).floors[0]!.things.find((t) => t.kind === 'blank')!;
    expect(thingAt(buildWorld(hung, all('a'), themes).floors[0]!, blank.x, (blank.y0 + blank.y1) / 2)).toBeNull(); // a place not won yet
  });
});

describe('the curator walking', () => {
  it('walks with keys, speeding up, runs when they are held, and stops when they are let go', () => {
    const me = walker(50);
    for (let i = 0; i < 30; i++) walk(me, 1 / 60, 1, 0, 900);
    expect(me.v).toBeCloseTo(WALK);
    for (let i = 0; i < 60 * HOLD + 30; i++) walk(me, 1 / 60, 1, 0, 900);
    expect(me.v).toBeCloseTo(RUN);
    expect(me.face).toBe(1);
    for (let i = 0; i < 30; i++) walk(me, 1 / 60, 0, 0, 900);
    expect(me.v).toBe(0);
    for (let i = 0; i < 30; i++) walk(me, 1 / 60, -1, 0, 900);
    expect(me.face).toBe(-1);
  });

  it('runs to a far place tapped, arrives exactly without overshooting, and says so once', () => {
    const me = walker(10);
    me.target = 10 + FAR * 3;
    let top = 0, arrivals = 0, most = 0;
    for (let i = 0; i < 600; i++) { if (walk(me, 1 / 60, 0, 0, 1000)) arrivals++; top = Math.max(top, Math.abs(me.v)); most = Math.max(most, me.x); }
    expect(top).toBeGreaterThan(WALK);
    expect(top).toBeLessThanOrEqual(RUN);
    expect(me.x).toBe(10 + FAR * 3);
    expect(most).toBeLessThanOrEqual(10 + FAR * 3 + 0.001);
    expect(arrivals).toBe(1);
  });

  it('dashes to a very far place', () => {
    const me = walker(0);
    me.target = 1500;
    let top = 0;
    for (let i = 0; i < 900 && me.target !== null; i++) { walk(me, 1 / 60, 0, 0, 2000); top = Math.max(top, me.v); }
    expect(top).toBeGreaterThan(DASH);
    expect(top).toBeLessThanOrEqual(DASH * 3);
    expect(me.x).toBe(1500);
  });

  it('keys win over a tapped place, and the walls hold', () => {
    const me = walker(20);
    me.target = 200;
    walk(me, 1 / 60, -1, 0, 300);
    expect(me.target).toBeNull();
    for (let i = 0; i < 200; i++) walk(me, 1 / 60, -1, 5, 300);
    expect(me.x).toBe(5);
    me.target = 400;
    let arrived = false;
    for (let i = 0; i < 600 && !arrived; i++) arrived = walk(me, 1 / 60, 0, 5, 300);
    expect(arrived).toBe(true);
    expect(me.x).toBe(300);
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
    expect(rows.map((p) => p.from)).toEqual([...Array(8).fill('floor'), ...Array(7).fill('any'), ...Array(8).fill('plank')]);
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
    const w = buildWorld(art, new Set(['a', 'b', 'c']), [], new Set(), wall), ground = w.floors[0]!;
    const slots = ground.things.filter((t) => t.kind === 'slot');
    expect(slots).toHaveLength(SLOTS);
    expect(slots.slice(0, 3).map((t) => t.art ?? null)).toEqual(['a', 'b', null]);
    expect(slots[0]!.action).toBe('Change the painting');
    expect(slots[2]!.action).toBe('Hang a painting');
    expect(ground.links).toEqual([{ a: 0, b: 1, why: 'Same painter' }]);
    for (const t of slots) expect(roomAt(ground, t.x).id).toBe('salon');
  });

  it('reaches the low row from the floor, the high row from the plank, the middle row from either', () => {
    const ground = buildWorld(art, new Set(), []).floors[0]!, slot = (i: number) => ground.things.find((t) => t.slot === i)!;
    expect(nearest(ground, slot(0).x, undefined, 0)?.id).toBe('slot:0');
    expect(nearest(ground, slot(15).x, undefined, 0)?.id).toBe('slot:0');
    expect(nearest(ground, slot(15).x, undefined, PLANK)?.id).toBe('slot:15');
    expect(nearest(ground, slot(8).x, undefined, 0)?.id).toBe('slot:8');
    expect(nearest(ground, slot(8).x, undefined, PLANK)?.id).toBe('slot:8');
    expect(nearest(ground, find(buildWorld(art, new Set(), []), 'table')!.thing.x, undefined, PLANK)).toBeNull();
  });
});

describe('jumping on the scaffolding', () => {
  const step: Ledge = { x0: 14, x1: 44, y: 14, up: 24 }, plank: Ledge = { x0: 34, x1: 300, y: 28, up: 39 }, ledges = [step, plank];
  const run = (w: Walker, secs: number, dir = 0) => { let landed = false; for (let t = 0; t < secs; t += 1 / 60) { walk(w, 1 / 60, dir, 0, 400); landed = fall(w, 1 / 60, ledges) || landed; } return landed; };

  it('a jump from the floor lands on the step, not the plank, and comes back down where there is no step', () => {
    const w = walker(step.up);
    jump(w);
    run(w, 1);
    expect([w.on, w.y]).toEqual([0, 14]);
    const free = walker(100);
    jump(free);
    run(free, 0.2);
    expect(free.y).toBeGreaterThan(15);
    expect(free.y).toBeLessThan(PLANK);
    run(free, 1);
    expect([free.on, free.y]).toEqual([-1, 0]);
  });

  it('from the step onto the plank, along it, and off its end down to the floor', () => {
    const w = walker(plank.up);
    w.y = 14; w.on = 0;
    jump(w);
    run(w, 1);
    expect([w.on, w.y]).toEqual([1, PLANK]);
    run(w, 3, 1);
    expect(w.x).toBeGreaterThan(plank.x1);
    expect([w.on, w.y]).toEqual([-1, 0]);
  });

  it('drops down through the plank, and a jump pressed just before landing still happens', () => {
    const w = walker(200);
    w.y = PLANK; w.on = 1;
    expect(drop(w)).toBe(true);
    run(w, 1);
    expect([w.on, w.y]).toEqual([-1, 0]);
    expect(drop(w)).toBe(false);
    const late = walker(200);
    jump(late);
    run(late, 0.5);
    expect(late.on).toBe(null);
    jump(late);
    let jumped = false;
    for (let t = 0; t < 0.5; t += 1 / 60) { fall(late, 1 / 60, ledges); if (late.on === null && late.vy > 0 && t > 0.05) jumped = true; }
    expect(jumped).toBe(true);
  });
});

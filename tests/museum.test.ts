import { describe, expect, it } from 'vitest';
import { buildWorld, find, hangSize, nearest, roomAt, standAt, thingAt, type Hung, type Theme } from '../src/museum/world';
import { DASH, FAR, HOLD, RUN, WALK, walk, walker } from '../src/museum/walker';

const hung: Hung[] = [{ id: 'a', title: 'A', w: 800, h: 600, tags: ['mo'] }, { id: 'b', title: 'B', w: 500, h: 900, tags: ['mo', 'blue'] }, { id: 'c', title: 'C', w: 1200, h: 400, tags: ['mo'] }, { id: 'd', title: 'D', w: 700, h: 700, tags: ['blue'] }, { id: 'e', title: 'E', w: 700, h: 500 }];
const themes: Theme[] = [{ id: 'monet', name: 'Monet', tag: 'mo', upstairs: false }, { id: 'blue', name: 'Blue', tag: 'blue', upstairs: true }, { id: 'red', name: 'Red', tag: 'red', upstairs: true }];
const all = (...ids: string[]) => new Set(ids);

describe('the museum world', () => {
  it('opens a room for each collection with a painting hung: artists below, the rest upstairs, blanks for paintings not won', () => {
    const w = buildWorld(hung, all('a', 'b'), themes, all('monet'));
    const [ground, upper] = w.floors;
    expect(ground!.rooms.map((r) => r.id)).toEqual(['hall', 'studio', 'room:monet']);
    expect(upper!.rooms.map((r) => r.id)).toEqual(['landing', 'room:blue']);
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

  it('paintings in no collection hang in a room of their own; with nothing hung there are only the hall, studio and landing', () => {
    expect(buildWorld(hung, all('e'), themes).floors[0]!.rooms.at(-1)!.id).toBe('room:more');
    const w = buildWorld(hung, all(), themes);
    expect(w.floors.map((p) => p.rooms.map((r) => r.id))).toEqual([['hall', 'studio'], ['landing']]);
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

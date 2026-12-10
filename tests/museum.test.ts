import { describe, expect, it } from 'vitest';
import { buildWorld, hangSize, nearest, roomAt, standAt, thingAt } from '../src/museum/world';
import { FAR, RUN, WALK, walk, walker } from '../src/museum/walker';

const hung = [{ id: 'a', title: 'A', w: 800, h: 600 }, { id: 'b', title: 'B', w: 500, h: 900 }, { id: 'c', title: 'C', w: 1200, h: 400 }];

describe('the museum world', () => {
  it('lays out the hall, the studio and a room for every painting hung, in order', () => {
    const w = buildWorld(hung);
    expect(w.rooms.map((r) => r.id)).toEqual(['hall', 'studio', 'collection']);
    const paintings = w.things.filter((t) => t.kind === 'painting');
    expect(paintings.map((t) => t.art)).toEqual(['a', 'b', 'c']);
    for (let i = 1; i < paintings.length; i++) expect(paintings[i]!.x - paintings[i]!.w / 2).toBeGreaterThan(paintings[i - 1]!.x + paintings[i - 1]!.w / 2);
    const room = w.rooms[2]!;
    for (const p of paintings) { expect(p.x - p.w / 2).toBeGreaterThan(room.x); expect(p.x + p.w / 2).toBeLessThan(room.x + room.w); }
    expect(w.width).toBe(room.x + room.w);
    expect(roomAt(w, w.start).id).toBe('hall');
  });

  it('an empty collection still has a room, and the table is always in the studio', () => {
    const w = buildWorld([]);
    expect(w.rooms.at(-1)!.w).toBeGreaterThan(100);
    expect(roomAt(w, w.things.find((t) => t.id === 'table')!.x).id).toBe('studio');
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
    const w = buildWorld(hung), table = w.things.find((t) => t.id === 'table')!;
    expect(nearest(w, table.x)?.id).toBe('table');
    expect(nearest(w, standAt(table, 0))?.id).toBe('table');
    expect(nearest(w, standAt(table, w.width))?.id).toBe('table');
    expect(nearest(w, w.things.find((t) => t.id === 'bench')!.x)).toBeNull(); // a bench is only to look at
    expect(thingAt(w, table.x, 20)?.id).toBe('table');
    expect(thingAt(w, table.x, 80)).toBeNull();
    const p = w.things.find((t) => t.art === 'b')!;
    expect(thingAt(w, p.x, (p.y0 + p.y1) / 2)?.id).toBe(p.id);
  });
});

describe('the curator walking', () => {
  it('walks with keys, speeding up, and stops when they are let go', () => {
    const me = walker(50);
    for (let i = 0; i < 60; i++) walk(me, 1 / 60, 1, 0, 500);
    expect(me.v).toBeCloseTo(WALK);
    expect(me.face).toBe(1);
    for (let i = 0; i < 30; i++) walk(me, 1 / 60, 0, 0, 500);
    expect(me.v).toBe(0);
    for (let i = 0; i < 30; i++) walk(me, 1 / 60, -1, 0, 500);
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

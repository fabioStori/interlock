import { describe, expect, it } from 'vitest';
import { buildWorld, type Hung, type Theme } from '../src/museum/world';
import { answer, choices, closeNow, crowd, guide, LENGTH, meets, over, startHour, stopsIn, straighten, stroll, strollers, tickHour, wishFor, type Hour } from '../src/museum/visitors';

const art: Hung[] = [
  { id: 'iris', title: 'Irises', w: 800, h: 600, artist: 'Vincent van Gogh', date: '1889', tags: ['vg'] },
  { id: 'sun', title: 'Sunflowers', w: 600, h: 800, artist: 'Vincent van Gogh', date: '1888', tags: ['vg', 'yellow'] },
  { id: 'lily', title: 'Water Lilies', w: 900, h: 600, artist: 'Claude Monet', date: '1906', tags: ['mo'] },
  { id: 'old', title: 'The Milkmaid', w: 500, h: 600, artist: 'Johannes Vermeer', date: 'c. 1658', tags: [] },
];
const themes: Theme[] = [{ id: 'vg', name: 'Vincent van Gogh', tag: 'vg', upstairs: false }, { id: 'mo', name: 'Claude Monet', tag: 'mo', upstairs: false }, { id: 'yellow', name: 'Yellow', tag: 'yellow', upstairs: true }];
const wishThemes = [{ name: 'Vincent van Gogh', tag: 'vg', artist: true }, { name: 'Claude Monet', tag: 'mo', artist: true }, { name: 'Yellow', tag: 'yellow', artist: false }];
const world = buildWorld({ all: art, hung: new Set(art.map((a) => a.id)), newest: art.map((a) => a.id), themes, won: new Set(['vg', 'mo', 'yellow']), built: new Set(['salon', 'lecture']) });
const find = (id: string) => art.find((a) => a.id === id);
/** A repeatable stand-in for Math.random. */
const seeded = (seed = 7) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
/** Runs the hour until it is over or the time runs out. */
const run = (h: Hour, rng = seeded(), until = LENGTH + 120) => { for (let t = 0; t < until && !over(h); t += 0.05) tickHour(h, 0.05, world, find, wishThemes, rng); };

describe('the opening hour', () => {
  it('brings more visitors to a fuller museum and a wall with more gold cords, up to a limit', () => {
    expect(crowd(0, 0)).toBe(5);
    expect(crowd(12, 2)).toBe(9);
    expect(crowd(200, 20)).toBe(16);
  });

  it('wishes for something that hangs, so every wish can be met', () => {
    const rng = seeded(3);
    for (let i = 0; i < 40; i++) {
      const a = art[i % art.length]!, w = wishFor(a, wishThemes, rng);
      expect(meets(w, a)).toBe(true);
      // collections named for a painter are wished for as the painter, never as a collection
      if (w.kind === 'collection') expect(w.value).toBe('yellow');
    }
    expect(meets({ kind: 'century', value: '16', short: '', text: '' }, art[3]!)).toBe(true);
    expect(wishFor(art[2]!, [], () => 0.9)).toMatchObject({ kind: 'painter', short: 'Monet?' });
  });

  it('stops at every painting on show, on every storey, the great hall included', () => {
    const stops = stopsIn(world);
    expect(new Set(stops.map((s) => s.art))).toEqual(new Set(art.map((a) => a.id)));
    expect(new Set(stops.map((s) => s.floor)).size).toBeGreaterThan(1);
  });

  it('lets everyone in, walks them round and out again, each leaving something in the box', () => {
    const h = startHour(6);
    run(h);
    expect(over(h)).toBe(true);
    expect(h.tally.visitors).toBe(6);
    expect(h.visitors.every((v) => v.gone && v.floor === world.ground)).toBe(true);
    expect(h.tally.donations).toBeGreaterThanOrEqual(6);
    expect(h.t).toBeGreaterThanOrEqual(LENGTH);
  });

  it('beams and gives more when a visitor is shown the way to what they wished for', () => {
    const h = startHour(1), rng = seeded(11);
    let v = h.visitors[0];
    for (let t = 0; !v || !v.wish; t++) {
      if (t > 50) throw new Error('no visitor with a wish');
      Object.assign(h, startHour(1));
      tickHour(h, 1.1, world, find, wishThemes, rng);
      v = h.visitors[0];
    }
    v.stops = [];
    expect(guide(h, v, world, find)).toBe(true);
    expect(guide(h, v, world, find)).toBe(false);
    for (let t = 0; t < 60 && !v.met; t += 0.05) tickHour(h, 0.05, world, find, wishThemes, rng);
    expect(v.met).toBe(true);
    expect(h.tally.wishes).toBe(1);
    expect(h.tally.donations).toBeGreaterThanOrEqual(3);
  });

  it('gives for a right answer only, and only once', () => {
    const h = startHour(0), v = { question: true, answered: false, beam: 0 } as Parameters<typeof answer>[1];
    answer(h, v, false);
    answer(h, v, true);
    expect(h.tally).toMatchObject({ answers: 0, donations: 0 });
    const w = { question: true, answered: false, beam: 0 } as Parameters<typeof answer>[1];
    answer(h, w, true);
    expect(h.tally).toMatchObject({ answers: 1, donations: 2 });
  });

  it('lets a child bump a low frame, and the curator straighten it once', () => {
    const h = startHour(0);
    h.crooked.add('slot:3');
    expect(straighten(h, 'slot:3')).toBe(true);
    expect(straighten(h, 'slot:3')).toBe(false);
    expect(h.tally).toMatchObject({ straightened: 1, donations: 1 });
    // over many hours, children only ever bump frames they can reach
    const high = new Set(stopsIn(world).filter((s) => s.high).map((s) => s.id));
    for (let seed = 1; seed < 30; seed++) { const k = startHour(8); run(k, seeded(seed)); for (const id of k.crooked) expect(high.has(id)).toBe(false); }
  });

  it('closes early: no one else comes, and everyone still in leaves at once', () => {
    const h = startHour(10), rng = seeded(5);
    for (let t = 0; t < 30; t += 0.05) tickHour(h, 0.05, world, find, wishThemes, rng);
    const came = h.tally.visitors, inside = h.visitors.filter((v) => !v.gone).length, given = h.tally.donations;
    closeNow(h);
    expect(over(h)).toBe(true);
    expect(h.tally.donations).toBe(given + inside);
    tickHour(h, 5, world, find, wishThemes, rng);
    expect(h.tally.visitors).toBe(came);
  });

  it('asks who painted it with three different painters, the right one among them', () => {
    const c = choices('Claude Monet', ['Claude Monet', 'Vincent van Gogh', 'Vincent van Gogh', 'Johannes Vermeer', 'Rembrandt'], seeded(2));
    expect(c).toHaveLength(3);
    expect(new Set(c).size).toBe(3);
    expect(c).toContain('Claude Monet');
  });
});

describe('between opening hours', () => {
  it('a few people stroll from painting to painting, storey to storey, and never leave or give', () => {
    let seed = 7;
    const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const vs = strollers(world, 3, rng);
    expect(vs).toHaveLength(3);
    const floors = new Set<number>(), stops = stopsIn(world);
    for (let t = 0; t < 600; t += 0.05) { stroll(vs, 0.05, world, rng); for (const v of vs) floors.add(v.floor); }
    expect(vs.every((v) => !v.gone && !v.leaving && !v.wish && !v.question)).toBe(true);
    expect(floors.size).toBeGreaterThan(1);
    for (const v of vs) { expect(v.floor).toBeGreaterThanOrEqual(0); expect(v.floor).toBeLessThan(world.floors.length); }
    expect(stops.length).toBeGreaterThan(0);
  });
});

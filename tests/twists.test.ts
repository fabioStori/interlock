import { describe, expect, it } from 'vitest';
import { Round, TORN_PAINT, TORN_SECONDS, type GameEvent, type RoundSpec } from '../src/core/round';
import { BUILT_IN, readTwists } from '../src/core/twists';
import { bossOf, gentle, practiceText } from '../src/core/items';
import { daily } from '../src/core/daily';
import { regionsOf, SKY_SECONDS, type Kind } from '../src/core/living';
import { areaOf, graftedCells, graftsFor } from '../src/core/mix';
import { markedPieces, partsOn, type Marks } from '../src/core/marks';
import { makeLayout } from '../src/core/layout';

const make = (over: Partial<RoundSpec> = {}, rows = 3, cols = 4): Round => {
  const r = new Round({ board: { rows, cols, seed: 5 }, time: 60, target: 1e9, curios: [], boss: null, memo: {}, ...over });
  r.running = true;
  return r;
};
const place = (r: Round, p: number, x: number, y: number) => { const c = r.table.clusterOf(p); r.table.move(c, x, y); return r.drop(c); };
const home = (r: Round, p: number) => place(r, p, 0.1, 0);
const kind = <T extends GameEvent['type']>(events: GameEvent[], type: T) => events.find((e) => e.type === type) as Extract<GameEvent, { type: T }> | undefined;
/** Every boxed piece onto the table, far apart. */
const unpack = (r: Round) => { r.box.forEach((p, i) => r.table.move(r.table.clusterOf(p), 30 + i * 9, 30)); r.box = []; };
const BIN = { x: 1, y: 4, w: 2, h: 1 };
const toBin = (r: Round, p: number) => { const c = r.table.clusterOf(p); r.table.move(c, 1.5 - (p % 4), 4 - Math.floor(p / 4)); return r.drop(c); };

describe('twists', () => {
  it('reads what is stored and what the address asks for', () => {
    expect([...readTwists(['museum', 'briefs', 'nope'])]).toEqual(['briefs']);
    expect([...readTwists([], '?try=all')].sort()).toEqual(['briefs']);
    expect([...readTwists(null, '?try=briefs,commission,zzz')]).toEqual(['briefs']);
  });
  it('commissions and the wall of paintings are part of every campaign, not ideas to turn on', () => {
    expect([...BUILT_IN].sort()).toEqual(['abyme', 'commission']);
    for (const id of BUILT_IN) expect(readTwists([id]).has(id)).toBe(false);
  });
});

describe('The Forger', () => {
  const forger = bossOf('forger')!;
  it('deals its fakes on each level, and its act practises with one', () => {
    expect(forger).toMatchObject({ tier: 2, art: 'maid-asleep', rules: { forgeries: 2 } });
    expect(make({ rules: forger.rules }, 4, 5).forged.size).toBe(2);
    expect([0.6, 0.8].map((s) => gentle(forger, s).forgeries)).toEqual([1, 1]);
    expect(practiceText(forger, gentle(forger, 0.6))).toMatch(/^One loose piece on each level is a fake.*bin/);
    expect(make({ rules: forger.rules, forgeries: 0 }, 4, 5).forged.size).toBe(0);
  });
  it('a fake that will not join gives itself away, with no mistake', () => {
    const r = make({ forgeries: 2 });
    unpack(r);
    const f = [...r.forged][0]!, n = r.table.neighbours(f).find((q) => !r.forged.has(q))!;
    const c = r.table.clusterOf(f), o = r.table.clusterOf(n);
    expect(place(r, f, o.x, o.y).some((e) => e.type === 'mistake' || e.type === 'join')).toBe(false);
    r.table.move(c, 60, 60);
    expect(place(r, n, c.x, c.y).some((e) => e.type === 'mistake' || e.type === 'join')).toBe(false);
  });
  it('never comes as the boss of a daily challenge, so the days stay as they were', () => {
    const art = Array.from({ length: 40 }, (_, i) => ({ id: 'a' + i, title: '', artist: '', date: '', subject: '', w: 1536, h: 1024, marks: {} }));
    for (let i = 0; i < 300; i++) expect(daily(new Date((20700 + i) * 864e5).toISOString().slice(0, 10), art as never).boss).not.toBe('forger');
  });
});

describe('forgeries', () => {
  it('picks fakes from their own dice, so the deal is the same as without them', () => {
    const plain = make(), fakes = make({ forgeries: 2 });
    expect(fakes.forged.size).toBe(2);
    expect(fakes.box).toEqual(plain.box);
    expect(fakes.loose().map((c) => c.members[0])).toEqual(plain.loose().map((c) => c.members[0]));
  });
  it('a fake never joins, placing it is a mistake that shows it, and the bin turns it real', () => {
    const r = make({ forgeries: 2 });
    r.bin = BIN;
    unpack(r);
    const f = [...r.forged][0]!, n = r.table.neighbours(f)[0]!;
    const c = r.table.clusterOf(n);
    expect(place(r, f, c.x, c.y).some((e) => e.type === 'join')).toBe(false);
    const m = kind(home(r, f), 'mistake')!;
    expect(m.forgery).toBe(true);
    expect(r.spotted.has(f)).toBe(true);
    expect(r.table.clusterOf(f).locked).toBe(false);
    const pot = r.pot, clock = r.clock, torn = kind(toBin(r, f), 'unmasked')!;
    expect(torn).toMatchObject({ piece: f, chips: TORN_PAINT, seconds: TORN_SECONDS });
    expect(r.pot).toBe(pot + TORN_PAINT);
    expect(r.clock).toBe(clock + TORN_SECONDS);
    expect(r.forged.has(f)).toBe(false);
    expect(r.inBin(r.table.clusterOf(f))).toBe(false);
    expect(kind(home(r, f), 'slam')).toBeTruthy();
  });
  it('a real piece in the bin is a mistake', () => {
    const r = make({ forgeries: 2 });
    r.bin = BIN;
    unpack(r);
    const real = r.layout.cells.find((p) => !r.forged.has(p))!;
    expect(kind(toBin(r, real), 'mistake')).toBeTruthy();
  });
  it('the Loupe shows every fake, and supplies leave fakes alone', () => {
    const r = make({ forgeries: 3 });
    unpack(r);
    expect(kind(r.use('loupe')!, 'spotted')!.pieces.length).toBe(3);
    expect(r.use('loupe')).toBeNull();
    for (let i = 0; i < 6; i++) r.use('knife');
    for (const p of r.forged) expect(r.table.clusterOf(p).locked).toBe(false);
    expect(r.use('magnet')).toBeNull();
  });
  it('fakes are real again once a painting completes itself', () => {
    const r = make({ forgeries: 2, levels: [{ cells: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], time: 40 }], settle: true, target: 1 });
    unpack(r);
    const real = r.layout.cells.find((p) => !r.forged.has(p))!;
    expect(kind(home(r, real), 'settled')).toBeTruthy();
    expect(r.forged.size).toBe(0);
  });
});

describe('the painting comes alive', () => {
  it('takes every part from the marks alone, never from colour', () => {
    const k = regionsOf({ sky: [0, 1, 2, 3], tree: [4, 5], field: [6, 7], face: [8, 9, 10], water: [11] }, 12);
    expect(k.slice(0, 4)).toEqual(['sky', 'sky', 'sky', 'sky']);
    expect(k.slice(4, 8)).toEqual(['greenery', 'greenery', 'greenery', 'greenery']);
    expect(k.slice(8, 11)).toEqual(['figures', 'figures', 'figures']);
    expect(k[11]).toBe(null); // one water cell is too few
    expect(regionsOf({}, 12).every((x) => x === null)).toBe(true);
  });
  it('a finished sky gives seconds, leaves give paint and figures give multiplier', () => {
    const living: (Kind | null)[] = ['sky', 'sky', 'sky', null, 'greenery', 'greenery', 'greenery', null, 'figures', 'figures', 'figures', null];
    const r = make({ living });
    unpack(r);
    expect(r.sleeping.map((s) => s.kind).sort()).toEqual(['figures', 'greenery', 'sky']);
    home(r, 0); home(r, 1);
    const clock = r.clock, e = home(r, 2), alive = kind(e, 'alive')!;
    expect(alive).toMatchObject({ kind: 'sky', cells: [0, 1, 2], seconds: SKY_SECONDS });
    expect(r.clock).toBeCloseTo(clock + SKY_SECONDS);
    r.specials.clear();
    home(r, 4); home(r, 5); home(r, 6);
    expect(r.lush).toBe(15);
    home(r, 8); home(r, 9); home(r, 10);
    expect(r.lively).toBe(1);
    r.specials.clear();
    const last = r.layout.cells.find((p) => !r.table.clusterOf(p).locked)!, after = kind(home(r, last), 'slam')!;
    expect(after.mult).toBe(r.mult + 1);
  });
  it('a finished stretch of water floats loose pieces home', () => {
    const living: (Kind | null)[] = [null, null, null, null, null, null, null, null, 'water', 'water', 'water', null];
    const r = make({ living });
    unpack(r);
    home(r, 8); home(r, 9);
    const alive = kind(home(r, 10), 'alive')!;
    expect(alive.pieces.length).toBe(2);
    for (const p of alive.pieces) expect(r.table.clusterOf(p).locked).toBe(true);
  });
});

describe('parts from another painting', () => {
  // A 3 × 6 board over a 600 × 300 image: each piece is 4 mark columns wide and 6 mark rows high.
  const layout = makeLayout(3, 6), on = (m: Marks) => partsOn(m, 600, 300, layout);
  it('a face is taken whole, and sky stops where a figure stands', () => {
    const p = on({ face: [[3, 4, 2, 4]], figure: [[3, 4, 2, 13]], sky: [[0, 0, 24, 6]] });
    expect(p.cells.face).toEqual([0, 1, 6, 7]); // the face crosses four pieces, each holds part of it
    expect(markedPieces([[3, 4, 2, 4]], 'face', 600, 300, layout)).toEqual([0, 1, 6, 7]);
    expect(p.cells.sky).toEqual([2, 3, 4, 5]);
    expect(p.cells.figure).toEqual([0, 1, 6, 7, 12, 13]);
  });
  it('a sky takes the place of a sky, moved and scaled onto it', () => {
    const mine = on({ sky: [[0, 0, 16, 12]] }), theirs = on({ sky: [[0, 0, 24, 6]], water: [[0, 6, 24, 12]] });
    const g = graftsFor('sky', mine, theirs, layout)!;
    expect(graftedCells(g.grafts)).toEqual([0, 1, 2, 3, 6, 7, 8, 9]);
    expect(g.grafts[0]!.from).toEqual({ x: 0, y: 0, w: 6, h: 1 }); // only their sky, never their sea
    expect(g.grafts[0]!.to.y).toBeLessThanOrEqual(0);
    expect(g.grafts[0]!.to.y + g.grafts[0]!.to.h).toBeGreaterThanOrEqual(2);
    expect(graftsFor('water', mine, theirs, layout)).toBe(null); // there is no water here to swap
  });
  it('faces swap whole for whole, and are left alone when too small', () => {
    const big = on({ face: [[4, 0, 4, 6]] }), other = on({ face: [[16, 6, 4, 8]] }), tiny = on({ face: [[4, 0, 1, 1]] });
    const g = graftsFor('face', big, other, layout)!;
    expect(g.grafts).toHaveLength(1);
    expect(g.grafts[0]!.cells).toEqual([1]);
    expect(g.grafts[0]!.to).toMatchObject({ x: 1, w: 1, h: expect.closeTo(4 / 3) }); // their face, scaled to cover this one
    expect(graftsFor('face', tiny, other, layout)).toBe(null);
  });
  it('a patron asks for a part both paintings have, figures first', () => {
    const mine = on({ sky: [[0, 0, 24, 6]], figure: [[8, 6, 4, 12]] });
    const a = { id: 'a', parts: on({ sky: [[0, 0, 8, 6]] }) }, b = { id: 'b', parts: on({ sky: [[0, 0, 24, 6]], figure: [[0, 6, 4, 12]] }) };
    expect(graftsFor('sky', mine, a.parts, layout)).not.toBe(null);
    expect(areaOf(mine, b.parts, layout)).toBe('figure');
    expect(areaOf(mine, on({}), layout)).toBe(null);
  });
});

describe('commissions', () => {
  it('is done when all of its pieces are placed with no mistakes', () => {
    const r = make({ commission: [0, 1] });
    unpack(r);
    home(r, 0);
    expect(r.commissionKept).toBe(false);
    home(r, 1);
    expect(r.commissionKept).toBe(true);
  });
  it('a mistake with one of its pieces loses it', () => {
    const r = make({ commission: [0, 1] });
    unpack(r);
    expect(kind(place(r, 0, 1, 1), 'mistake')).toBeDefined();
    expect(r.spoiled).toBe(true);
    home(r, 0); home(r, 1);
    expect(r.commissionKept).toBe(false);
  });
  it('a mistake elsewhere does not', () => {
    const r = make({ commission: [0, 1] });
    unpack(r);
    expect(kind(place(r, 6, 1, 1), 'mistake')).toBeDefined();
    expect(r.spoiled).toBe(false);
  });
});

describe('what a placement will score', () => {
  it('is worked out exactly as the placement is', () => {
    const r = make();
    unpack(r);
    for (const p of [5, 6, 0, 1, 10]) {
      const c = r.table.clusterOf(p), ahead = r.forecast(c)!;
      const slam = kind(home(r, p), 'slam')!;
      expect(ahead.gained).toBe(slam.gained);
      expect(ahead.parts).toEqual(slam.parts);
    }
  });
  it('a join pays the palette what it says, and joins are found', () => {
    const r = make();
    unpack(r);
    const a = r.table.clusterOf(0), b = r.table.clusterOf(1);
    r.table.move(b, 200, 30);
    r.table.move(a, 200, 30); // side by side, as they are in the painting
    expect(r.partners(a)).toContain(b);
    const pay = r.joinPay, before = r.pot;
    r.drop(a);
    expect(r.pot - before).toBe(pay);
  });
});

describe('a wall of paintings', () => {
  it('gold cells pay more', () => {
    const r = make({ gilded: [0] }), s = make();
    unpack(r); unpack(s);
    expect(kind(home(r, 0), 'slam')!.chips - kind(home(s, 0), 'slam')!.chips).toBe(25);
  });
});

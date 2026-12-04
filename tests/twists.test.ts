import { describe, expect, it } from 'vitest';
import { Round, TORN_PAINT, TORN_SECONDS, type GameEvent, type RoundSpec } from '../src/core/round';
import { readTwists } from '../src/core/twists';
import { regionsOf, SKY_SECONDS, type Kind } from '../src/core/living';
import { areaCells, areaOf, borrowable, mixTitle } from '../src/core/mix';
import { makeLayout } from '../src/core/layout';
import { buy, collect, emptyMuseum, hangIn, nextPrice, OPENING_GIFT, pair, perksOf, rate, readMuseum, waiting, type Piece } from '../src/core/museum';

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
    expect([...readTwists(['living', 'nope'])]).toEqual(['living']);
    expect(readTwists([], '?try=all').size).toBe(6);
    expect([...readTwists(null, '?try=borrowed,commission,zzz')]).toEqual(['borrowed', 'commission']);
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
  const look = (L: number, a: number, b: number) => Array.from({ length: 48 }, (_, i) => [L, a, b][i % 3]!);
  it('finds sky above, water below, greenery by colour or marks, and figures by marks', () => {
    const looks = Array.from({ length: 12 }, (_, p) => (p < 4 ? look(70, -5, -30) : p < 8 ? look(50, -30, 20) : look(40, -2, -25)));
    const k = regionsOf(looks, 3, 4, { face: [8, 9, 10] });
    expect(k.slice(0, 4)).toEqual(['sky', 'sky', 'sky', 'sky']);
    expect(k.slice(4, 8)).toEqual(['greenery', 'greenery', 'greenery', 'greenery']);
    expect(k.slice(8, 11)).toEqual(['figures', 'figures', 'figures']);
    expect(k[11]).toBe(null); // one water cell is too few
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

describe('borrowed sky', () => {
  it('borrowed pieces pay double paint', () => {
    const r = make({ borrowed: [0] }), s = make();
    unpack(r); unpack(s);
    const a = kind(home(r, 0), 'slam')!, b = kind(home(s, 0), 'slam')!;
    expect(a.chips - b.chips).toBe(10);
    expect(a.parts.borrowed).toBe(10);
    expect(a.borrowed).toBe(10);
  });
  it('offers each part from the painting that has it in most of the same places', () => {
    const mine: (Kind | null)[] = ['sky', 'sky', 'sky', 'sky', null, null, null, null, 'water', 'water', null, null];
    const others = [{ id: 'a', regions: ['sky', 'sky', null, null, null, null, null, null, null, null, null, null] as (Kind | null)[] }, { id: 'b', regions: ['sky', 'sky', 'sky', 'sky', null, null, null, null, null, null, null, null] as (Kind | null)[] }];
    const cells = Array.from({ length: 12 }, (_, i) => i);
    expect(borrowable(mine, cells, others)).toEqual([{ kind: 'sky', from: 'b', cells: [0, 1, 2, 3] }]); // the water is too small, and nobody has it
    expect(mixTitle('Wheat Field', { kind: 'sky', from: 'b' }, 'Hokusai')).toBe('Wheat Field, with a sky by Hokusai');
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
  it('asks for the figures and the pieces around them, or a window', () => {
    const layout = makeLayout(4, 6);
    expect(areaOf({ face: [8] }, layout)).toBe('figures');
    expect(areaCells('figures', { face: [8] }, layout, 1)).toEqual([2, 7, 8, 9, 14]);
    expect(areaOf({}, layout)).toBe('window');
    expect(areaCells('window', {}, layout, 1).length).toBe(6);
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

describe('your museum', () => {
  const art: Record<string, Piece> = {
    a: { id: 'a', artist: 'Monet', date: '1872' }, b: { id: 'b', artist: 'Monet', date: '1880' },
    c: { id: 'c', artist: 'Hokusai', date: 'c. 1831', tags: ['sea'] }, d: { id: 'd', artist: 'Turner', date: '1840', tags: ['sea'] },
    e: { id: 'e', artist: 'Bosch', date: '1500' },
  };
  const find = (id: string) => art[id], gold = (id: string) => id === 'a';
  it('pairs paintings by painter, by subject and by century', () => {
    expect(pair(art.a!, art.b!)?.tickets).toBe(3);
    expect(pair(art.c!, art.d!)?.why).toBe('Go together');
    expect(pair(art.a!, art.d!)?.why).toBe('Same century');
    expect(pair(art.a!, art.e!)).toBeNull();
  });
  it('counts visitors, waits at most a day, and collects', () => {
    const m = emptyMuseum(0);
    hangIn(m, 0, 0, 'a'); hangIn(m, 0, 1, 'b'); hangIn(m, 0, 3, 'e');
    expect(rate(m, find, gold)).toBe(2 + 1 + 3 + 1);
    hangIn(m, 0, 2, 'a'); // moves, not copies
    expect(m.rooms[0]).toEqual([null, 'b', 'a', 'e', null, null]);
    expect(waiting(m, 10, 3.6e6 * 2.5)).toBe(25);
    expect(waiting(m, 10, 3.6e6 * 100)).toBe(240);
    expect(collect(m, 10, 3.6e6)).toBe(10);
    expect(m.tickets).toBe(OPENING_GIFT + 10);
    expect(waiting(m, 10, 3.6e6)).toBe(0);
  });
  it('buys help for every campaign, and rooms', () => {
    const m = emptyMuseum(0);
    m.tickets = 500;
    expect(buy(m, 'framer')).toBe(true);
    expect(buy(m, 'framer')).toBe(true);
    expect(nextPrice(m, 'framer')).toBe(60);
    expect(buy(m, 'room')).toBe(true);
    expect(m.rooms.length).toBe(2);
    expect(perksOf(m)).toEqual({ coins: 6, seconds: 0, boosters: [] });
    m.tickets = 0;
    expect(buy(m, 'guard')).toBe(false);
  });
  it('gives back the tickets of the Restorer, whose spare canvases are gone', () => {
    const m = readMuseum({ rooms: [[]], tickets: 5, since: 0, perks: { restorer: 1, framer: 1 } }, 0);
    expect([m.tickets, m.perks]).toEqual([45, { framer: 1 }]);
    expect(readMuseum(JSON.parse(JSON.stringify(m)), 0).tickets).toBe(45); // once
  });
  it('repairs whatever was stored', () => {
    expect(readMuseum(null, 5).tickets).toBe(OPENING_GIFT);
    const m = readMuseum({ rooms: [['a', 3]], tickets: -4, since: 1e15, perks: { room: 9, framer: 'x' } }, 100);
    expect(m.rooms.length).toBe(3);
    expect(m.rooms[0]).toEqual(['a', null, null, null, null, null]);
    expect(m.tickets).toBe(0);
    expect(m.since).toBe(100);
    expect(m.perks).toEqual({ room: 2 });
  });
});

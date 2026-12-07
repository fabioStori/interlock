import { describe, expect, it } from 'vitest';
import { Round, type GameEvent, type RoundSpec } from '../src/core/round';
import { ARCADE_POOL, arcadePlan, PICKS, Run, SIZES } from '../src/core/run';
import { BOOSTERS, BOSSES, CURIOS, CURIO_SHELVES, SHELVES, THEMED } from '../src/core/items';
import { FIZZLE } from '../src/core/round';
import { EYES, LEVELS, PAIRS, curio, fill } from '../src/core/items';

/** Every piece has one of a few looks, so many of them are alike. */
const looks = (n: number, seed: number) => Array.from({ length: n }, (_, p) => Array.from({ length: 48 }, (_, i) => ((p * 7 + seed) % 4) * 30 + (i % 3)));

const make = (over: Partial<RoundSpec> = {}, rows = 3, cols = 4): Round => {
  const r = new Round({ board: { rows, cols, seed: 5 }, time: 60, target: 1e9, curios: [], boss: null, memo: {}, ...over });
  r.running = true;
  return r;
};
const looseOf = (r: Round) => r.loose().flatMap((c) => c.members);
const place = (r: Round, p: number, x: number, y: number) => { const c = r.table.clusterOf(p); r.table.move(c, x, y); return r.drop(c); };
const home = (r: Round, p: number) => place(r, p, 0.1, 0);
const kind = <T extends GameEvent['type']>(events: GameEvent[], type: T) => events.find((e) => e.type === type) as Extract<GameEvent, { type: T }> | undefined;
/** Joins piece b to piece a on the table. */
const join = (r: Round, a: number, b: number) => { const c = r.table.clusterOf(a); return place(r, b, c.x, c.y); };
/** Unpacks the whole box so any piece can be used. */
const unpack = (r: Round) => { r.box.forEach((p, i) => r.table.move(r.table.clusterOf(p), 30 + i * 9, 30)); r.box = []; };
/** Puts everything else in place. */
const leave = (r: Round, keep: number[]) => { unpack(r); for (const c of [...r.loose()]) if (!keep.includes(c.members[0]!)) { r.table.move(c, 0, 0); r.table.release(c); } };

describe('a round', () => {
  it('scores chips Ã— mult, and faster fits score more', () => {
    const quick = make(), slow = make();
    const a = kind(home(quick, looseOf(quick)[0]!), 'slam')!;
    slow.tick(5);
    const b = kind(home(slow, looseOf(slow)[0]!), 'slam')!;
    expect(a.grade).toBe('masterstroke');
    expect(b.grade).toBe('');
    expect(a.gained).toBe((10 + 30) * 1.5);
    expect(b.gained).toBe(10 * 1.5);
    expect(quick.score).toBe(a.gained);
  });

  it('banks the pot on a slam, multiplied by the cluster size', () => {
    const r = make();
    unpack(r);
    join(r, 0, 1);
    join(r, 0, 4);
    expect(r.pot).toBe(2 * 10 + 2 * 30);
    const s = kind(home(r, 0), 'slam')!;
    expect(s.size).toBe(3);
    expect(s.mult).toBe(1 + 3 * 0.5 + 2);
    expect(s.pot).toBe(80);
    expect(r.pot).toBe(0);
  });

  it('a wrong drop on the canvas burns the pot, halves the chain and costs 3 seconds', () => {
    const r = make();
    unpack(r);
    join(r, 0, 1);
    for (const p of [5, 6, 7]) home(r, p);
    join(r, 8, 9);
    const combo = r.combo, e = kind(place(r, 2, -1, 1), 'mistake')!;
    expect(e).toMatchObject({ seconds: 3, potLost: 40, forgiven: false });
    expect(r.combo).toBe(Math.floor(combo / 2));
    expect(r.pot).toBe(0);
    expect(r.clock).toBe(57);
  });

  it('only judges drops near the canvas or another piece', () => {
    const r = make();
    unpack(r);
    expect(place(r, 3, 60, -40)).toEqual([]);
    // Piece 11 pushed against piece 0's right side, where piece 1 belongs.
    const c = r.table.clusterOf(0);
    expect(kind(place(r, 11, c.x + 1 - 3, c.y - 2), 'mistake')).toBeDefined();
  });

  it('a mistake cannot be used to dodge the clock', () => {
    const r = make({ time: 2 });
    place(r, looseOf(r)[0]!, 0, 1.2 - Math.floor(looseOf(r)[0]! / 4) * 0.6);
    r.clock = Math.min(r.clock, 0);
    expect(kind(r.tick(0.01), 'end')).toEqual({ type: 'end', won: false });
  });

  it('the chain cools with time', () => {
    const r = make();
    home(r, looseOf(r)[0]!);
    home(r, looseOf(r)[0]!);
    expect(r.combo).toBe(2);
    for (let i = 0; i < 70; i++) r.tick(0.1);
    expect(r.combo).toBeLessThan(2);
  });

  it('a 2Ã—2 slam earns a bomb, and bombs set off the pieces around them, chaining', () => {
    const r = make({}, 4, 5);
    unpack(r);
    for (const p of [1, 5, 6]) join(r, 0, p);
    expect(kind(home(r, 0), 'special')?.kind).toBe('bomb');
    r.specials.clear();
    r.specials.set(12, 'bomb');
    r.specials.set(13, 'row');
    const s = kind(home(r, 12), 'slam')!;
    expect(s.blasts.map((b) => b.kind)).toEqual(['bomb', 'row']);
    for (const p of [7, 8, 11, 13, 16, 17, 18, 10, 14]) expect(r.table.clusterOf(p).locked).toBe(true);
    for (const p of [12, 13]) expect(r.specials.has(p)).toBe(false);
  });

  it('every fourth join or placement earns a Stroke, and five pieces a Swatch', () => {
    const r = make({}, 4, 5);
    unpack(r);
    const all = [1, 2, 3, 4].flatMap((p) => join(r, 0, p)).concat(home(r, 0));
    expect(all.filter((x) => x.type === 'special').map((x) => (x as any).kind)).toEqual([expect.stringMatching(/row|col/), 'prism']);
  });

  it('finishing pays a bonus, doubled when flawless; the target then ends the round', () => {
    const r = make({ target: 1 });
    let last: GameEvent[] = [];
    while (!r.complete) last = home(r, looseOf(r)[0]!);
    expect(kind(last, 'painting')).toMatchObject({ flawless: true, bonus: Math.round(120 * r.mult * 2) });
    expect(kind(last, 'end')).toEqual({ type: 'end', won: true });
  });

  it('finishing below target continues with a fresh painting', () => {
    const r = make();
    while (!r.complete) home(r, looseOf(r)[0]!);
    expect(r.complete).toBe(true);
    expect(r.over).toBe(false);
    r.loadBoard(r.board);
    expect(r.complete).toBe(false);
    expect(looseOf(r).length).toBe(8);
  });

  it('bosses: the miser voids single slams and the critic costs 6 seconds', () => {
    const m = make({ boss: 'miser' });
    home(m, looseOf(m)[0]!);
    expect(m.score).toBe(0);
    const c = make({ boss: 'critic' });
    unpack(c);
    expect(kind(place(c, 0, 1, 1), 'mistake')!.seconds).toBe(6);
  });

  it('curios apply left to right', () => {
    const mult = (curios: string[]) => { const r = make({ curios }); return kind(home(r, looseOf(r)[0]!), 'slam')!.mult; };
    expect(mult(['solo', 'encore'])).toBe((1.5 + 6) * 1.5);
    expect(mult(['encore', 'solo'])).toBe(1.5 * 1.5 + 6);
  });
});

describe('kinds of tool', () => {
  it('Stipple grows with single pieces placed in a row, and a mistake starts it again', () => {
    const r = make({ curios: ['stipple'] }, 4, 5);
    unpack(r);
    const m1 = kind(home(r, looseOf(r)[0]!), 'slam')!.mult, m2 = kind(home(r, looseOf(r)[0]!), 'slam')!.mult;
    expect(m2 - m1).toBeGreaterThan(0.9);
    const p = looseOf(r).find((q) => r.table.clusterOf(q).members.length === 1)!;
    place(r, p, 2, 2); // far from home
    const m3 = kind(home(r, looseOf(r)[0]!), 'slam')!.mult;
    expect(m3).toBeLessThan(m2);
  });
  it('Stretcher Bars deal the border first, and Cartouche pays for closing it', () => {
    const r = make({ curios: ['stretcher', 'cartouche'] }, 4, 5);
    expect(looseOf(r).every((p) => r.layout.isBorder(p))).toBe(true);
    leave(r, [0]);
    const e = kind(home(r, 0), 'slam')!;
    expect(e.curios).toContain('cartouche');
  });
  it('Impasto: a Masterstroke adds flow, and a mistake loses all of it', () => {
    const r = make({ curios: ['impasto'] }, 4, 5);
    unpack(r);
    home(r, looseOf(r)[0]!);
    expect(r.combo).toBe(2);
    const p = looseOf(r)[0]!;
    place(r, p, 2, 2);
    expect(r.combo).toBe(0);
  });
  it('a pairing is only in the shop once a tool of each of its kinds is owned', () => {
    const offered = (curios: string[]) => {
      const seen = new Set<string>();
      for (let seed = 1; seed < 200; seed++) {
        const run = new Run(seed);
        run.curios = curios;
        run.openShop();
        for (const s of run.shelves) { run.openShop(); if (run.shelves.includes(s) && run.open(s)) run.offers.forEach((o) => seen.add(o.id)); }
      }
      return seen;
    };
    expect(offered([]).has('divisionism')).toBe(false);
    expect(offered(['solo', 'hot']).has('divisionism')).toBe(true);
  });
  it('a campaign round makes only the bonus pieces taught so far, unless a tool makes them', () => {
    const splashes = (over: Partial<RoundSpec>) => {
      const r = make(over, 4, 5);
      unpack(r);
      join(r, 0, 1); join(r, 0, 5); join(r, 0, 6);
      home(r, 0);
      return [...r.specials.values()].filter((k) => k === 'bomb').length;
    };
    expect(splashes({})).toBe(1);
    expect(splashes({ kinds: ['row', 'col'] })).toBe(0);
    expect(splashes({ kinds: ['row', 'col'], curios: ['powder'] })).toBe(1);
  });
});

describe('specials', () => {
  it('the Paint Bucket widens a Splash a ring a level, and the last level only part of a ring', () => {
    const reach = (level?: number) => make({ curios: level ? ['powder'] : [], ...(level ? { polish: { powder: level } } : {}) }, 9, 9).area('bomb', 40).length;
    expect([reach(), reach(1), reach(2), reach(3)]).toEqual([8, 24, 48, 60]);
    expect(curio('powder').text).toContain('{24|48|60}');
  });
  /** Places everything but these, by hand, without earning marks. */
  it('a comet turns when its own line is done', () => {
    const r = make({}, 4, 5);
    leave(r, [0, 5, 9, 18]);
    r.specials.set(0, 'row');
    expect(kind(home(r, 18), 'turn')).toMatchObject({ piece: 0, kind: 'col' });
    expect(r.gain('col', 0)).toBe(1);
  });
  it('a special with nothing left moves to a piece that has', () => {
    const r = make({}, 4, 5);
    leave(r, [0, 12, 13, 19]);
    r.specials.set(0, 'bomb');
    expect(kind(home(r, 19), 'special')).toMatchObject({ kind: 'bomb' });
    expect([12, 13]).toContain([...r.specials.keys()][0]);
  });
  it('and pays into the pot when there is none', () => {
    const r = make({}, 4, 5);
    leave(r, [0, 12, 19]);
    r.specials.set(0, 'bomb');
    expect(kind(home(r, 19), 'fizzle')).toMatchObject({ piece: 0, chips: FIZZLE });
    expect(r.specials.size).toBe(0);
    expect(r.pot).toBe(FIZZLE);
  });
  it('there are ten supplies', () => { expect(new Set(BOOSTERS.map((b) => b.id)).size).toBe(10); });
});

describe('boosters', () => {
  it('each works on a fresh table, and none leaves the round broken', () => {
    for (const { id } of BOOSTERS) for (let seed = 0; seed < 25; seed++) {
      const r = make({ board: { rows: 4, cols: 5, seed } });
      r.use(id);
      for (let i = 0; i < 20 && !r.complete; i++) home(r, looseOf(r)[0]!);
      expect(r.complete, `${id} ${seed}`).toBe(true);
    }
  });
  it('do what they say', () => {
    const r = make();
    r.use('hourglass');
    expect(r.clock).toBe(72);
    r.use('ice');
    r.tick(1);
    expect(r.clock).toBe(72);
    expect(kind(r.use('knife')!, 'slam')!.pieces.length).toBe(2);
    expect(r.use('wand')!.length).toBe(2);
  });
  it('are stronger a level higher', () => {
    const r = make({}, 4, 5);
    r.use('hourglass', 3);
    expect(r.clock).toBe(90);
    r.use('turps', 2);
    r.use('ice', 2);
    r.tick(11);
    expect(r.clock).toBe(90);
    expect(kind(r.use('knife', 3)!, 'slam')!.pieces.length).toBe(4);
    expect(r.use('wand', 3)!.length).toBe(4);
    expect(r.use('roller', 3)).toEqual([]);
    expect(r.combo).toBe(20);
    const m = make({}, 4, 5);
    expect(kind(m.use('magnet', 3)!, 'slam')!.pieces.length).toBe(2);
  });
});

describe('supply levels', () => {
  it('a second of the same raises the one held instead of taking room, up to level 3', () => {
    const run = new Run(1);
    run.boosters = [];
    run.supplySlots = 2;
    const offer = (id: string) => ({ kind: 'booster' as const, id, price: 3, sold: false });
    run.coins = 100;
    expect(run.buy(offer('knife'))).toBe(true);
    expect(run.buy(offer('knife'))).toBe(true);
    expect(run.buy(offer('ice'))).toBe(true);
    expect([run.boosters, run.grade('knife'), run.coins]).toEqual([['knife', 'ice'], 2, 91]);
    expect(run.buy(offer('turps'))).toBe(false); // no room for a third kind
    expect(run.buy(offer('knife'))).toBe(true);
    expect(run.buy(offer('knife'))).toBe(false); // level 3 is the top
    expect([run.grade('knife'), run.supplyWorth('knife'), run.supplyList]).toEqual([3, 4, ['knife', 'knife', 'knife', 'ice']]);
    const got = run.takeSupply(0)!;
    expect([got, run.boosters, run.grade('knife')]).toEqual([{ id: 'knife', level: 3 }, ['ice'], 1]);
    run.putBack(0, got);
    expect([run.boosters, run.grade('knife')]).toEqual([['knife', 'ice'], 3]);
    run.sell('booster', 0);
    expect([run.boosters, run.strength, run.coins]).toEqual([['ice'], {}, 88 + 4]);
  });
  it('their badges and texts read their level', () => {
    const knife = BOOSTERS.find((b) => b.id === 'knife')!, glass = BOOSTERS.find((b) => b.id === 'hourglass')!;
    expect([fill(knife.badge, knife), fill(knife.badge, knife, 3), fill(glass.text, glass, 2)]).toEqual(['2', '4', '+20 seconds']);
    for (const b of BOOSTERS) for (const l of [1, 2, 3]) expect(fill(b.text, b, l), b.id).not.toMatch(/[{}|]/);
  });
});

describe('random play', () => {
  it('never loses a piece or wedges, with every curio and boss', () => {
    for (let seed = 1; seed <= 150; seed++) {
      let s = seed;
      const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
      const r = make({ board: { rows: 4, cols: 5, seed, looks: looks(20, seed) }, time: 1e6, curios: [0, 1, 2, 3, 4].map(() => CURIOS[Math.floor(rnd() * CURIOS.length)]!.id), boss: [null, 'hoarder', 'miser', 'draft', 'critic'][seed % 5]! });
      for (let i = 0; i < 400 && !r.complete; i++) {
        const l = r.loose();
        expect(l.length).toBeGreaterThan(0);
        const c = l[Math.floor(rnd() * l.length)]!, roll = rnd();
        if (roll < 0.35) r.table.move(c, rnd() * 0.4, 0);
        else if (roll < 0.6) { const o = l[Math.floor(rnd() * l.length)]!; r.table.move(c, o.x, o.y); }
        else if (roll < 0.95) r.table.move(c, rnd() * 10 - 5, rnd() * 8 - 4);
        else { r.use(BOOSTERS[Math.floor(rnd() * BOOSTERS.length)]!.id); continue; }
        r.drop(c);
        r.tick(0.5);
        const members = [...r.table.clusters.values()].flatMap((x) => x.members).sort((a, b) => a - b);
        expect(members).toEqual(Array.from({ length: 20 }, (_, p) => p));
        expect(Number.isFinite(r.score)).toBe(true);
        // A special always has something to place.
        if (!r.complete) for (const [p, k] of r.specials) { expect(r.table.clusterOf(p).locked).toBe(false); expect(r.gain(k, p), `${k} at ${p}, seed ${seed}`).toBeGreaterThan(0); }
      }
      expect(r.complete, `seed ${seed}`).toBe(true);
    }
  });
});

describe('a run', () => {
  it('deals one painting a round, more pieces every second round and a higher goal every round, with no end', () => {
    const plans = Array.from({ length: 30 }, (_, i) => arcadePlan(i)), pieces = plans.map((p) => p.rows * p.cols);
    expect(pieces[0]).toBe(12);
    for (let i = 1; i < plans.length; i++) {
      expect(pieces[i]).toBeGreaterThanOrEqual(pieces[i - 1]!);
      expect(plans[i]!.target).toBeGreaterThan(plans[i - 1]!.target);
      if (i % 2 === 0 && i / 2 < SIZES.length) expect(pieces[i]).toBeGreaterThan(pieces[i - 1]!);
    }
    expect(pieces.at(-1)).toBe(70);
    expect(new Run(3).plan(5)).toEqual(arcadePlan(5));
  });
  it('offers four picks, tools and supplies, new or a level higher, and never one that cannot be taken', () => {
    for (let seed = 1; seed < 40; seed++) {
      const run = new Run(seed);
      for (let round = 0; round < 25; round++) {
        run.index = round;
        const picks = run.offerPicks();
        expect(picks.length).toBeLessThanOrEqual(PICKS);
        expect(new Set(picks.map((p) => `${p.kind}${p.id}`)).size).toBe(picks.length);
        if (round === 0) expect(picks.length).toBe(PICKS);
        if (round === 0) expect(new Set(picks.map((p) => p.kind)).size).toBe(2);
        for (const p of picks) {
          if (p.kind === 'curio') {
            expect(ARCADE_POOL.some((c) => c.id === p.id), p.id).toBe(true);
            expect(p.upgrade).toBe(run.curios.includes(p.id));
            if (p.upgrade) expect(p.level).toBe(run.level(p.id) + 1);
          } else expect(p.upgrade).toBe(run.boosters.includes(p.id));
        }
        if (!picks.length) continue;
        const p = picks[round % picks.length]!, before = p.kind === 'curio' ? run.level(p.id) : run.grade(p.id);
        expect(run.take(p)).toBe(true);
        expect(run.take(p)).toBe(false); // picked once only
        if (p.upgrade) expect(p.kind === 'curio' ? run.level(p.id) : run.grade(p.id)).toBe(before + 1);
        else expect(p.kind === 'curio' ? run.curios : run.boosters).toContain(p.id);
        expect(run.curios.length).toBeLessThanOrEqual(run.toolSlots);
        expect(run.boosters.length).toBeLessThanOrEqual(run.supplyRoom);
      }
    }
  });
  it('picks the same for the same seed and round, and never draws a tool for coins or canvases', () => {
    expect(new Run(9).offerPicks()).toEqual(new Run(9).offerPicks());
    for (const id of ['patron', 'dealer', 'connoisseur']) expect(ARCADE_POOL.some((c) => c.id === id)).toBe(false);
  });
  it('shops only within means and slots, and never offers an owned curio', () => {
    const run = new Run(3);
    run.coins = 100;
    for (let i = 0; i < 30; i++) {
      run.openShop();
      expect(run.offers).toEqual([]);
      expect(run.shelves.length).toBe(2);
      expect(run.open(run.shelves[i % 2]!)).toBe(true);
      for (const o of run.offers) {
        if (o.kind === 'curio') expect(run.curios).not.toContain(o.id);
        run.buy(o);
      }
    }
    expect(run.curios.length).toBeLessThanOrEqual(5);
    expect(new Set(run.curios).size).toBe(run.curios.length);
    expect(run.boosters.length).toBe(run.supplyRoom);
    run.coins = 0;
    run.openShop();
    run.open(run.shelves[0]!);
    expect(run.buy(run.offers[0]!)).toBe(false);
    expect(run.reroll()).toBe(false);
  });
  it('keeps the kinds apart: two shelves to choose from, one kind on each', () => {
    const boosters = new Set<boolean>();
    for (let seed = 1; seed < 60; seed++) {
      const run = new Run(seed);
      run.openShop();
      const [a, b] = run.shelves;
      expect(a).not.toBe(b);
      expect(run.shelves.some((s) => CURIO_SHELVES.includes(s))).toBe(true);
      boosters.add(run.shelves.includes('boosters'));
      const other = run.shelves[1]!;
      expect(run.open(a!)).toBe(true);
      expect(run.offers.length).toBeGreaterThan(1);
      for (const o of run.offers) { expect(SHELVES[a!].ids).toContain(o.id); if (o.kind === 'curio') expect(curio(o.id).subject).toBeUndefined(); /* those are the campaign's */ expect(o.kind).toBe(a === 'boosters' ? 'booster' : 'curio'); }
      expect(run.open(other)).toBe(false); // the other one is gone
      run.coins = 9;
      run.reroll();
      expect([run.shelves.length, run.offers.length]).toEqual([2, 0]);
    }
    expect(boosters.size).toBe(2);
  });
  it('puts every tool on one shelf, a few that bridge two kinds on two, and each pairing on both of its own', () => {
    const all = CURIO_SHELVES.flatMap((s) => SHELVES[s].ids), twice = new Set(['missing', 'quick', 'steady', 'drybrush', 'edge-eye']);
    for (const c of [...CURIOS, ...EYES]) expect(all.filter((id) => id === c.id).length, c.id).toBe(twice.has(c.id) ? 2 : 1);
    for (const p of PAIRS) for (const s of p.pair!) expect(SHELVES[s].ids, p.id).toContain(p.id);
  });
});

describe('tools', () => {
  it('say something at every level, with nothing left to fill in', () => {
    for (const c of [...CURIOS, ...EYES]) for (let l = 1; l <= LEVELS; l++) for (const t of [c.text, c.badge]) expect(fill(t, c, l), c.id).not.toMatch(/[{}|]|undefined|NaN/);
  });
  it('are polished twice, for more each time, and lose it when sold', () => {
    const run = new Run(3);
    run.curios = ['glue', 'solo'];
    run.coins = 13;
    expect([run.polishUp('hot'), run.polishUp('glue'), run.polishUp('glue'), run.polishUp('glue')]).toEqual([false, true, true, false]);
    expect([run.coins, run.level('glue'), run.level('solo')]).toEqual([0, 3, 1]);
    const mult = (polish: Record<string, number>) => { const r = make({ curios: ['solo'], polish }); return kind(home(r, looseOf(r)[0]!), 'slam')!.mult; };
    expect([mult({}), mult({ solo: 2 }), mult({ solo: 3 })]).toEqual([7.5, 10.5, 14.5]);
    run.sell('curio', 0);
    expect([run.curios, run.level('glue')]).toEqual([['solo'], 1]);
    expect(run.coins).toBeGreaterThan(0);
  });
  it('can be put in any order', () => {
    const run = new Run(3);
    run.curios = ['a', 'b', 'c', 'd'];
    run.moveCurio(0, 2);
    expect(run.curios).toEqual(['b', 'c', 'a', 'd']);
    run.moveCurio(3, 0);
    expect(run.curios).toEqual(['d', 'b', 'c', 'a']);
  });
});

describe('look-alikes', () => {
  const board = { rows: 4, cols: 6, seed: 3, looks: looks(24, 1) }; // pieces p and p + 4k look the same
  it('are no longer painted in, though an assistant still paints in its pieces', () => {
    expect([make({ board }, 4, 6).primed, make({ board }, 4, 6).pot]).toEqual([[], 0]);
    const r = make({ board, curios: ['assistant'] }, 4, 6);
    expect(r.primed.length).toBe(1);
    expect(r.pot).toBe(r.primedPay);
  });
  it('know which empty places look just like a piece, its own among them', () => {
    const r = make({ board }, 4, 6);
    expect(r.twins(0)).toEqual([0, 4, 8, 12, 16, 20]);
    home(r, 4);
    expect(r.twins(0)).toEqual([0, 8, 12, 16, 20]);
  });
  it('forgive a drop on a look-alikeâ€™s place, unless the rules give no help', () => {
    const r = make({ board }, 4, 6);
    expect(place(r, 0, 4, 0)).toEqual([{ type: 'twin', piece: 0, place: 4 }]);
    expect(r.mistakes).toBe(0);
    expect(kind(place(r, 0, 1, 0), 'mistake')).toBeTruthy(); // a place that does not look like it
    const strict = make({ board, alike: 0 }, 4, 6);
    expect(kind(place(strict, 0, 4, 0), 'mistake')).toBeTruthy();
    expect(make({ board }, 4, 6).help).toBe(1);
  });
  it('make the painted-in tools pay, and so do bonus pieces', () => {
    const plain = make({ board, curios: ['assistant'] }, 4, 6), under = make({ board, curios: ['assistant', 'undercoat'] }, 4, 6), ground = make({ board, curios: ['assistant', 'ground'] }, 4, 6);
    expect(under.pot).toBeGreaterThan(plain.pot);
    expect(ground.combo).toBe(Math.min(10, ground.primed.length));
    for (const curios of [['undercoat'], ['drybrush']]) {
      const run = (with_: string[]) => { const r = make({ curios: with_ }, 4, 5); r.running = true; leave(r, [0, 1, 2, 3, 4, 7, 12]); r.specials.set(0, 'row'); const before = r.clock; home(r, 0); return [r.score + r.pot, r.clock - before] as const; };
      const a = run([]), b = run(curios);
      expect(b[curios[0] === 'undercoat' ? 0 : 1]).toBeGreaterThan(a[curios[0] === 'undercoat' ? 0 : 1]);
    }
  });
});

describe('numbers', () => {
  it('are one to a piece, whatever was placed in between', () => {
    const r = make();
    r.use('numbers');
    const all = [...r.numbers.values()];
    expect(all.length).toBeGreaterThan(0);
    home(r, looseOf(r)[0]!);
    r.use('numbers');
    expect(new Set(r.numbers.values()).size).toBe(r.numbers.size);
    for (const p of looseOf(r)) expect(r.numbers.has(p)).toBe(true);
  });
});


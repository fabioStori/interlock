import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACT_ENDS, Campaign, STANDARD, type Art } from '../src/core/campaign';
import { makeRng } from '../src/core/cut';
import { CHALLENGES, drawActs, type Challenge } from '../src/core/duo';
import { bossOf, gentle, mainRule, practiceText, touched } from '../src/core/items';
import { OMEN_SECONDS, Round, type RoundSpec } from '../src/core/round';
import { STIR_MOST, stirParts, stirTime } from '../src/core/living';

const art = JSON.parse(readFileSync('public/puzzles/puzzles.json', 'utf8')) as Art[];

describe('acts', () => {
  it('are paintings 1 to 4, 5 to 7 and 8 to 10, each ending with its boss, gentle at first', () => {
    expect(ACT_ENDS).toEqual([3, 6, 9]);
    const c = new Campaign(3, art);
    expect(STANDARD.map((_, i) => c.act(i))).toEqual([0, 0, 0, 0, 1, 1, 1, 2, 2, 2]);
    expect(STANDARD.map((_, i) => c.strength(i))).toEqual([0.4, 0.6, 0.8, 1, 0.6, 0.8, 1, 0.6, 0.8, 1]);
  });

  it('for one player, practise the boss ahead with its main rule, gently, and leave the boss its own', () => {
    for (let seed = 1; seed < 30; seed++) {
      const c = new Campaign(seed, art);
      for (let i = 0; i < STANDARD.length; i++) {
        const boss = c.boss(i), r = c.rulesAt(i);
        if (boss) { expect(r).toBeUndefined(); expect(c.ahead(i)).toBeNull(); continue; }
        const ahead = c.ahead(i)!, k = mainRule(ahead);
        expect(ahead.id).toBe(c.boss(ACT_ENDS[c.act(i)]!)!.id);
        if (!k) continue;
        expect(Object.keys(r!)).toContain(k);
        expect(practiceText(ahead, r!)).not.toBe('');
      }
    }
  });

  it('make a rule gentle: longer waits, fewer pieces touched, milder numbers', () => {
    const crows = bossOf('crows')!, cards = bossOf('cards')!, miser = bossOf('miser')!, salon = bossOf('salon')!;
    expect(gentle(crows, 0.4)).toEqual({ thief: 10 });
    expect(gentle(crows, 0.6)).toEqual({ thief: 9 });
    expect(gentle(crows, 1)).toEqual({ thief: 7 });
    expect(gentle(cards, 0.6)).toEqual({ facedown: true, strength: 0.6 });
    expect(gentle(miser, 0.5).solo).toBeCloseTo(0.5);
    expect(mainRule(salon)).toBe('shuffle');
    const some = Array.from({ length: 1000 }, (_, p) => touched(p, 0.4)).filter(Boolean).length;
    expect(some).toBeGreaterThan(330);
    expect(some).toBeLessThan(470);
    expect(touched(5, 1)).toBe(true);
    expect(practiceText(crows, { thief: 10 })).toBe('Every 10 seconds a crow takes a piece back to the box: the one in your hand, if you hold one');
    expect(practiceText(salon, { shuffle: 9 })).toBe('Every 9 seconds the loose pieces change places');
  });

  it('for two, draw three different challenges, the first easy to learn, and never Eyes and Hands at one screen', () => {
    for (let seed = 1; seed < 200; seed++) {
      const two = drawActs(makeRng(seed)), one = drawActs(makeRng(seed), true);
      for (const acts of [two, one]) {
        expect(new Set(acts).size).toBe(3);
        expect(CHALLENGES[acts[0]!].from).toBe(1);
        expect(CHALLENGES[acts[1]!].from).toBe(2);
      }
      expect(one).not.toContain('eyes');
    }
  });

  it('for two, set goals and bosses by act, and keep them in the save', () => {
    const acts: Challenge[] = ['reach', 'warden', 'sweep'], c = new Campaign(5, art, undefined, undefined, 'all', true);
    c.useActs(acts);
    expect([3, 6, 9].map((i) => c.boss(i)!.id)).toEqual(['line', 'magpies', 'exhibition']);
    expect(c.duoAt(1)).toMatchObject({ act: 'reach', challenges: ['reach'], boss: false, strength: 0.6 });
    expect(c.duoAt(6)).toMatchObject({ act: 'warden', boss: true, strength: 1 });
    const solo = new Campaign(5, art);
    expect(c.plan(1).goal).toBe(Math.round((solo.plan(1).goal * CHALLENGES.reach.goal) / 100) * 100);
    const back = Campaign.fromJSON(structuredClone(c.toJSON()), art)!;
    expect(back.acts).toEqual(acts);
    expect(back.boss(6)!.id).toBe('magpies');
    // A save for two from before the acts starts fresh.
    const old = structuredClone(c.toJSON());
    delete old.acts;
    expect(Campaign.fromJSON(old, art)).toBeNull();
  });

  it('for two at one computer, Eyes and Hands is Reach with Varnishing, its boss The Dark Room, and asks a little less', () => {
    const c = new Campaign(5, art, undefined, undefined, 'all', true);
    c.useActs(['halves', 'eyes', 'sweep']);
    const two = c.plan(4).goal;
    c.oneScreen = true;
    expect(c.duoAt(4).challenges).toEqual(['reach', 'sweep']);
    expect(c.boss(6)!.name).toBe('The Dark Room');
    expect(c.boss(6)!.id).toBe('eyes');
    expect(c.plan(4).goal).toBeLessThan(two);
  });
});

describe('boss twists at the table', () => {
  const make = (over: Partial<RoundSpec>): Round => new Round({ board: { rows: 4, cols: 6, seed: 5 }, time: 60, target: 1e9, curios: [], boss: null, memo: {}, ...over });

  it('Back to Back: a missed brief costs up to 5 seconds, never the last one', () => {
    const r = make({ briefs: 'back' }) as unknown as { clock: number; missed: (b: unknown) => { seconds: number } };
    r.clock = 30;
    expect(r.missed({}).seconds).toBe(-5);
    expect(r.clock).toBe(25);
    r.clock = 3;
    expect(r.missed({}).seconds).toBe(-2);
    expect(r.clock).toBe(1);
    const usual = make({ briefs: true }) as unknown as typeof r;
    usual.clock = 30;
    expect(usual.missed({}).seconds).toBe(0);
  });

  it('a gentle varnish line runs slower, and two lines run from both sides', () => {
    const r = make({ sweep: true, rules: { sweep: true, strength: 0.5 } });
    expect(r.sweepBoth).toBe(false);
    expect(make({ sweep: 'both' }).sweepBoth).toBe(true);
    expect(make({ boss: 'exhibition' }).sweepBoth).toBe(true);
  });

  it('a rule set for a painting brings its carrier, and takes the place of the boss\'s', () => {
    expect(make({ rules: { thief: 12 }, by: 'crow' }).carrier).toBe('crow');
    expect(make({ boss: 'magpies' }).carrier).toBe('crow');
  });

  const big = (over: Partial<RoundSpec>): Round => { const r = make({ board: { rows: 8, cols: 10, seed: 5 }, ...over }); r.running = true; return r; };
  const until = (r: Round, type: string) => { for (let i = 0; i < 400; i++) { const ev = r.tick(0.05); const e = ev.find((x) => x.type === type); if (e) return { e, ev }; } return { e: undefined, ev: [] }; };

  it('the crows are seen coming 1.5 seconds ahead, and one takes the single piece in your hand', () => {
    const r = big({ boss: 'crows' });
    expect(r.handy).toBe('crow');
    const omen = until(r, 'omen').e as { by: string; seconds: number };
    expect(omen.by).toBe('crow');
    expect(r.mischief).toBeGreaterThan(OMEN_SECONDS - 0.1);
    expect(r.mischief).toBeLessThanOrEqual(OMEN_SECONDS);
    const c = r.loose().find((x) => x.members.length === 1)!;
    r.holding.add(c);
    const taken = until(r, 'taken').e as { piece: number; held?: boolean };
    expect(taken).toMatchObject({ piece: c.members[0], held: true });
    expect(r.holding.size).toBe(0);
    expect(until(r, 'omen').e).toBeTruthy(); // and again before the next
  });

  it('the wind knocks the piece you hold beside the canvas, and blows the loose pieces too', () => {
    const r = big({ boss: 'mistral' });
    expect(r.handy).toBe('wind');
    const c = r.loose().find((x) => x.members.length === 1)!;
    r.holding.add(c);
    r.table.move(c, 3, 3); // over the canvas
    const { e, ev } = until(r, 'blown');
    expect(e).toMatchObject({ pieces: c.members, x: 3, y: 3 });
    expect(ev.some((x) => x.type === 'stirred')).toBe(true);
    expect(r.holding.size).toBe(0);
    const at = c.x + (c.members[0]! % 10);
    expect(at < 0 || at >= 10).toBe(true); // on the pile, beside the canvas
  });

  it('two players see the magpies coming too, and keep the piece they hold', () => {
    for (const spec of [{ boss: 'magpies' }, { rules: { thief: 12 }, by: 'crow' as const }]) {
      const r = big({ ...spec, duo: { warden: 0 } });
      expect(r.omens).toBe('crow');
      expect(r.handy).toBe(null);
      expect((until(r, 'omen').e as { by: string }).by).toBe('crow');
      const c = r.loose().find((x) => x.members.length === 1)!;
      r.holding.add(c);
      const taken = until(r, 'taken').e as { piece: number; held?: boolean };
      expect(taken.held).toBeUndefined();
      expect(taken.piece).not.toBe(c.members[0]);
      expect(r.holding.has(c)).toBe(true);
    }
  });

  it('no warning for rules without birds or wind', () => {
    expect(big({}).omens).toBe(null);
    expect(big({ boss: 'pickpockets' }).omens).toBe(null);
  });
});

describe('the painting comes alive (The Harvesters)', () => {
  const make = (): Round => { const r = new Round({ board: { rows: 8, cols: 10, seed: 5 }, time: 200, target: 1e9, curios: [], boss: 'harvesters', memo: {} }); r.running = true; return r; };
  const until = (r: Round, type: string) => { for (let i = 0; i < 2000; i++) { const e = r.tick(0.05).find((x) => x.type === type); if (e) return e; } return undefined; };
  const home = (r: Round, p: number) => { const x = r as unknown as { lockHome: (p: number) => void; box: number[] }; x.box = x.box.filter((q) => q !== p); x.lockHome(p); };

  it('cuts the canvas into parts of at most 8 places, every place in one', () => {
    const cells = Array.from({ length: 80 }, (_, i) => i), parts = stirParts(cells, undefined, 10);
    expect(parts.every((p) => p.length >= 2 && p.length <= STIR_MOST)).toBe(true);
    expect(parts.flat().sort((a, b) => a - b)).toEqual(cells);
    expect(stirTime(4, 2.5)).toBe(16);
    expect(stirTime(4, 2.5, 0.4)).toBeGreaterThan(16);
  });

  it('only a part with pieces placed stirs; finished in time it calms', () => {
    const r = make();
    for (let i = 0; i < 400; i++) r.tick(0.05);
    expect(r.astir).toBeNull(); // nothing placed, nothing to lose
    for (const p of [0, 1, 2, 10, 11, 12, 40, 41, 42, 70, 71, 72]) home(r, p);
    const e = until(r, 'astir') as { cells: number[]; seconds: number };
    expect(e.cells.some((p) => r.table.clusterOf(p).locked)).toBe(true);
    expect(r.astir!.left).toBe(e.seconds);
    for (const p of e.cells) home(r, p);
    expect(until(r, 'calm')).toMatchObject({ cells: e.cells });
    expect(r.astir).toBeNull();
  });

  it('when its time runs out, the pieces placed there come loose beside the canvas, and can be placed again', () => {
    const r = make();
    for (const p of [0, 1, 2, 10, 11, 12, 40, 41, 42, 70, 71, 72]) home(r, p);
    const e = until(r, 'astir') as { cells: number[] }, was = e.cells.filter((p) => r.table.clusterOf(p).locked);
    const lost = until(r, 'loosened') as { pieces: number[] };
    expect([...lost.pieces].sort()).toEqual([...was].sort());
    const ids = new Set<number>();
    for (const p of lost.pieces) { const c = r.table.clusterOf(p); expect(c.locked).toBe(false); expect(c.members).toEqual([p]); ids.add(c.id); expect(r.loose()).toContain(c); }
    expect(ids.size).toBe(lost.pieces.length);
    for (const p of [0, 1, 2, 10, 11, 12, 40, 41, 42, 70, 71, 72].filter((q) => !lost.pieces.includes(q))) expect(r.table.clusterOf(p).locked).toBe(true);
    const c = r.table.clusterOf(lost.pieces[0]!);
    r.table.move(c, 0, 0);
    expect(r.drop(c).some((x) => x.type === 'slam')).toBe(true);
    expect(r.table.clusterOf(lost.pieces[0]!).locked).toBe(true);
  });

  it('is The Harvesters’ main rule, practised with more time', () => {
    const b = bossOf('harvesters')!;
    expect(mainRule(b)).toBe('wake');
    expect(gentle(b, 0.6)).toEqual({ wake: 2.5, strength: 0.6 });
  });
});

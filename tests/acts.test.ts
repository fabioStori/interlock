import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACT_ENDS, Campaign, STANDARD, type Art } from '../src/core/campaign';
import { makeRng } from '../src/core/cut';
import { CHALLENGES, drawActs, type Challenge } from '../src/core/duo';
import { bossOf, gentle, mainRule, practiceText, touched } from '../src/core/items';
import { Round, type RoundSpec } from '../src/core/round';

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
    expect(gentle(crows, 0.4)).toEqual({ thief: 20 });
    expect(gentle(crows, 1)).toEqual({ thief: 8 });
    expect(gentle(cards, 0.6)).toEqual({ facedown: true, strength: 0.6 });
    expect(gentle(miser, 0.5).solo).toBeCloseTo(0.5);
    expect(mainRule(salon)).toBe('shuffle');
    const some = Array.from({ length: 1000 }, (_, p) => touched(p, 0.4)).filter(Boolean).length;
    expect(some).toBeGreaterThan(330);
    expect(some).toBeLessThan(470);
    expect(touched(5, 1)).toBe(true);
    expect(practiceText(crows, { thief: 20 })).toBe('Every 20 seconds a crow takes a loose piece back to the box');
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
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Campaign, type Art } from '../src/core/campaign';
import { difficultyOf, HELP_SPARES, PRESETS, readRules, type Rules } from '../src/core/difficulty';
import { makeLayout } from '../src/core/layout';
import { Round, type GameEvent } from '../src/core/round';

const art = JSON.parse(readFileSync('public/puzzles/puzzles.json', 'utf8')) as Art[];
const round = (extra: { helper?: number; gift?: number }) => {
  const layout = makeLayout(3, 4);
  const r = new Round({ board: { rows: 3, cols: 4, seed: 5, layout }, time: 0, target: 1e9, curios: [], boss: null, memo: {}, alike: false,
    levels: [{ cells: layout.cells, time: 600 }], ...extra });
  r.running = true;
  return r;
};
const run = (r: Round, secs: number): GameEvent[] => { const out: GameEvent[] = []; for (let t = 0; t < secs * 10; t++) out.push(...r.tick(0.1)); return out; };
const left = (r: Round) => [...r.active].filter((p) => !r.table.clusterOf(p).locked).length;

describe('the kinder rules of a Sunday Painter', () => {
  it('only the Sunday Painter has them', () => {
    expect(PRESETS.sunday).toMatchObject({ coins: 125, helper: 15, gift: 25 });
    for (const r of [PRESETS.studio, PRESETS.master]) expect(r).toMatchObject({ coins: 100, helper: 0, gift: 0 });
  });

  it('rules kept before them keep their preset, and steps are kept in bounds', () => {
    const { coins, helper, gift, ...old } = PRESETS.sunday;
    void coins; void helper; void gift;
    expect(readRules(old)).toEqual(PRESETS.sunday);
    expect(difficultyOf(readRules(old)).id).toBe('sunday');
    expect(readRules({ ...PRESETS.studio, coins: 900, helper: -4, gift: 7 })).toMatchObject({ coins: 150, helper: 0, gift: 7 });
  });

  it('a helper paints in a piece now and then, but never the last few', () => {
    const r = round({ helper: 15 });
    const all = left(r);
    expect(run(r, 14.9).filter((e) => e.type === 'helped')).toHaveLength(0);
    expect(run(r, 0.2).filter((e) => e.type === 'helped')).toHaveLength(1);
    expect(left(r)).toBe(all - 1);
    run(r, 15 * all);
    expect(left(r)).toBe(HELP_SPARES);
  });

  it('a gift marks a loose piece, and the next waits until it is used', () => {
    const r = round({ gift: 25 });
    expect(run(r, 24.9).some((e) => e.type === 'special')).toBe(false);
    const first = run(r, 0.2).filter((e) => e.type === 'special');
    expect(first).toHaveLength(1);
    expect(run(r, 60).some((e) => e.type === 'special')).toBe(false);
  });

  it('pay follows the rule', () => {
    const pay = (rules: Rules) => {
      const c = new Campaign(3, art, undefined, rules), x = c.choices()[0]!;
      c.choose(x);
      const layout = c.layout(x), r = new Round({ board: { rows: layout.rows, cols: layout.cols, seed: c.boardSeed, layout }, time: 0, target: x.goal, curios: [], boss: null, memo: {}, levels: c.levels(x, new Array(layout.rows * layout.cols).fill(0)) });
      r.score = x.goal;
      r.targetHit = true;
      return c.finish(r).pay;
    };
    const usual = pay(PRESETS.studio), kind = pay({ ...PRESETS.studio, coins: 125 }), less = pay({ ...PRESETS.studio, coins: 75 });
    expect(usual.rules).toBe(0);
    expect(kind.total).toBe(Math.round(usual.total * 1.25));
    expect(less.total).toBe(Math.round(usual.total * 0.75));
  });
});

// A round left mid-level and taken up again goes on exactly as it would have.
import { describe, expect, it } from 'vitest';
import { Round, type RoundSpec } from '../src/core/round';
import { makeLayout } from '../src/core/layout';

const layout = makeLayout(6, 8);
const thirds = [0, 1, 2].map((k) => layout.cells.filter((p) => Math.floor((p % 8) / 3) === k || (k === 2 && p % 8 >= 6)));
const spec = (over: Partial<RoundSpec>): RoundSpec => ({ board: { rows: 6, cols: 8, seed: 9, layout }, time: 0, target: 1e9, curios: ['hot', 'frame'], boss: null, memo: {}, levels: thirds.map((cells) => ({ cells, time: 60 })), ...over });

/** The same moves for any round: time passes, and now and then a loose piece is put home, or a little off. */
function play(r: Round, steps: number, from = 0): void {
  for (let i = from; i < from + steps && !r.over && !r.between; i++) {
    r.tick(0.1);
    if (i % 6 === 0) {
      const c = r.loose().find((g) => !r.holding.has(g));
      if (c) { r.table.move(c, i % 30 === 0 ? 1.4 : 0, 0); r.drop(c); }
    }
  }
}
const same = (r: Round) => JSON.stringify(r.snapshot());

describe('save and quit mid-level', () => {
  const cases: [string, Partial<RoundSpec>][] = [
    ['the crows', { boss: 'crows' }],
    ['two varnish lines and a crowd', { rules: { sweep: 'both', crowd: true, thief: 8 }, by: 'wind' }],
    ['the painting comes alive', { boss: 'harvesters', levels: undefined, time: 200 }],
    ['fakes and a helper', { forgeries: 3, helper: 4 }],
  ];
  for (const [name, over] of cases) it(`${name}: the state comes back, and play goes on the same`, () => {
    const a = new Round(spec(over));
    a.running = true;
    play(a, 140);
    expect(a.score).toBeGreaterThan(0);
    expect([...a.table.clusters.values()].some((g) => g.locked)).toBe(true);
    const kept = JSON.parse(JSON.stringify(a.snapshot()));
    const b = new Round(spec(over));
    expect(b.restore(kept)).toBe(true);
    expect(b.running).toBe(false); // the clock waits for the first piece
    expect([b.score, b.clock, b.combo, b.level, b.elapsed, b.box.length, b.table.clusters.size]).toEqual([a.score, a.clock, a.combo, a.level, a.elapsed, a.box.length, a.table.clusters.size]);
    expect(same(b)).toBe(same(a));
    a.running = b.running = true;
    play(a, 200, 140);
    play(b, 200, 140);
    expect(same(b)).toBe(same(a));
  });

  it('a snapshot of another board is refused, and changes nothing', () => {
    const a = new Round(spec({})), other = new Round({ ...spec({}), board: { rows: 4, cols: 4, seed: 9 }, levels: undefined });
    a.running = true;
    play(a, 60);
    const before = same(other);
    expect(other.restore(JSON.parse(JSON.stringify(a.snapshot())))).toBe(false);
    expect(same(other)).toBe(before);
  });
});

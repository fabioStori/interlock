import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Campaign, joinedTime, LEVEL_GOAL, type Art, type Save } from '../src/core/campaign';

const art = JSON.parse(readFileSync('public/puzzles/puzzles.json', 'utf8')) as Art[];
const at = (n: number) => {
  const c = new Campaign(3, art);
  c.levelCount = n;
  const x = c.choices()[0]!, cells = c.layout(x).cells.length;
  return { c, x, levels: c.levels(x, Array.from({ length: cells }, (_, i) => i * 997)), cells };
};

describe('levels a painting', () => {
  it('join the parts and their clocks, every piece still dealt once', () => {
    const three = at(3), two = at(2), one = at(1);
    expect([three, two, one].map((o) => o.levels.length)).toEqual([3, 2, 1]);
    for (const o of [three, two, one]) {
      expect(o.levels.flatMap((l) => l.cells).sort((a, b) => a - b)).toEqual([...o.c.layout(o.x).cells].sort((a, b) => a - b));
      expect(o.c.levelSizes(o.x)).toEqual(o.levels.map((l) => l.cells.length));
      expect(o.c.levelSecs(o.x)).toEqual(o.levels.map((l) => l.time));
    }
    const [a, b, c] = three.x.secs;
    expect(two.levels.map((l) => l.time)).toEqual([joinedTime(a + b, 2), c]); // the whole canvas open goes faster, so a joined clock is shorter
    expect(joinedTime(a + b, 2)).toBeLessThan(a + b);
    expect(one.levels[0]!.time).toBe(joinedTime(a + b + c, 3));
    expect(joinedTime(100, 3)).toBe(80);
    expect(joinedTime(100, 2)).toBe(90);
    three.c.run.extra = 10; one.c.run.extra = 10; // time a tool adds comes once a level, not once a part
    expect(one.c.levels(one.x, Array.from({ length: one.cells }, (_, i) => i * 997))[0]!.time).toBe(joinedTime(a + b + c, 3) + 10);
    expect(two.levels[0]!.pace! / two.x.goal).toBeCloseTo(three.levels[1]!.pace! / three.x.goal, 1); // the pace of the second part
    expect(two.levels[1]!.pace).toBeUndefined();
    expect(one.levels[0]!.pace).toBeUndefined();
  });

  it('bring the goals down by as much as the simulator asks', () => {
    const three = new Campaign(3, art), one = new Campaign(3, art);
    one.levelCount = 1;
    expect(LEVEL_GOAL[2]).toBe(1);
    expect(one.plan(4).goal).toBeLessThan(three.plan(4).goal);
    expect(Math.abs(one.plan(4).goal - three.plan(4).goal * LEVEL_GOAL[0]) <= 100).toBe(true);
  });

  it('are kept in a save, and 3 is left out', () => {
    const c = new Campaign(3, art);
    expect(c.toJSON().levels).toBeUndefined();
    c.levelCount = 2;
    const d = Campaign.fromJSON(JSON.parse(JSON.stringify(c.toJSON())) as Save, art)!;
    expect(d.levelCount).toBe(2);
    expect(Campaign.fromJSON({ ...c.toJSON(), levels: 7 } as Save, art)!.levelCount).toBe(3);
  });
});

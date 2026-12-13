import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Campaign, type Art } from '../src/core/campaign';
import { EMPTY } from '../src/core/paintbox';
import { ARCADE_POOL } from '../src/core/run';
import { curio } from '../src/core/items';

const art = JSON.parse(readFileSync('public/puzzles/puzzles.json', 'utf8')) as Art[];
const camera = (level: number) => {
  const c = new Campaign(3, art);
  c.run.curios.push('infrared');
  if (level > 1) c.run.polish = { ...c.run.polish, infrared: level };
  return c;
};

describe('the Infrared Camera', () => {
  it('is a tool that sees, for the campaign only', () => {
    expect(curio('infrared').sees).toBe(true);
    expect(ARCADE_POOL).not.toContain('infrared');
  });

  it('shows nothing without it, and its level with it', () => {
    expect(new Campaign(3, art, { ...EMPTY }).seeing).toBe(0);
    for (const level of [1, 2, 3]) expect(camera(level).seeing).toBe(level);
  });

  it('lets you choose a canvas\'s prize only at level 3', () => {
    for (const level of [0, 1, 2, 3]) {
      const c = level ? camera(level) : new Campaign(3, art), x = c.choices()[0]!;
      expect(x.prizes?.length).toBeGreaterThan(1);
      const other = x.prizes!.findIndex((p) => JSON.stringify(p) !== JSON.stringify(x.reward));
      c.choose(x, other);
      expect(c.canvas!.reward).toEqual(level === 3 ? x.prizes![other] : x.reward);
    }
  });
});

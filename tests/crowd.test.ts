import { describe, expect, it } from 'vitest';
import { crowdCount, LOOK_SECONDS, visitors, WALK_SPEED } from '../src/core/crowd';

describe('a crowd at the gallery', () => {
  it('has two visitors at the boss and one while practising gently', () => {
    expect(crowdCount()).toBe(2);
    expect(crowdCount(0.4)).toBe(1);
  });

  it('keeps each visitor before the canvas, the same for a seed, and moves them no faster than a walk', () => {
    for (const [rows, cols] of [[6, 8], [4, 5], [8, 10]] as const) for (let seed = 1; seed < 20; seed++) {
      let last = visitors(0, cols, rows, 2, seed);
      for (let t = 0.25; t < 120; t += 0.25) {
        const now = visitors(t, cols, rows, 2, seed);
        for (const [i, v] of now.entries()) {
          expect(v.x - v.w / 2).toBeGreaterThanOrEqual(-1e-9);
          expect(v.x + v.w / 2).toBeLessThanOrEqual(cols + 1e-9);
          expect(v.tall).toBeLessThanOrEqual(rows);
          expect(Math.abs(v.x - last[i]!.x)).toBeLessThanOrEqual(WALK_SPEED * 0.25 + 1e-9);
          expect(v.w).toBe(last[i]!.w);
        }
        last = now;
      }
      expect(visitors(50, cols, rows, 2, seed)).toEqual(visitors(50, cols, rows, 2, seed));
    }
  });

  it('stand still a while, then walk on', () => {
    const a = visitors(0, 8, 6, 1, 3)[0]!.x, moved = [1, 2, 3, 4, 5].map((k) => visitors(k * LOOK_SECONDS * 2, 8, 6, 1, 3)[0]!.x);
    expect(moved.some((x) => Math.abs(x - a) > 1)).toBe(true);
    const still = [0, 1, 2, 3, 4, 5, 6].map((s) => visitors(s * 0.1, 8, 6, 1, 3)[0]!.x);
    expect(new Set(still.map((x) => x.toFixed(6))).size).toBeLessThan(still.length);
  });
});

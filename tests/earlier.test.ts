import { describe, expect, it } from 'vitest';
import { earlierCount, overpaints } from '../src/core/earlier';

const all = (rows: number, cols: number) => Array.from({ length: rows * cols }, (_, i) => i);

describe('an earlier version', () => {
  it('paints over three parts at the boss and fewer while practising', () => {
    expect(earlierCount()).toBe(3);
    expect(earlierCount(0.4)).toBe(1);
    expect(earlierCount(0.6)).toBe(2);
  });

  it('keeps each part inside the canvas, a place apart, its passage taken from at least two places away, the same for a seed', () => {
    for (const [rows, cols] of [[6, 8], [4, 5], [8, 10]] as const) for (let seed = 1; seed < 40; seed++) {
      const cells = all(rows, cols).filter((i) => seed % 3 || i % cols !== 0), set = new Set(cells);
      const o = overpaints(cells, rows, cols, 3, seed);
      expect(o.length).toBeLessThanOrEqual(3);
      expect(o.length).toBeGreaterThan(0);
      for (const a of o) {
        for (let j = 0; j < a.h; j++) for (let i = 0; i < a.w; i++) expect(set.has((a.y + j) * cols + a.x + i)).toBe(true);
        expect(a.fromX + a.w).toBeLessThanOrEqual(cols);
        expect(a.fromY + a.h).toBeLessThanOrEqual(rows);
        expect(Math.max(Math.abs(a.fromX - a.x), Math.abs(a.fromY - a.y))).toBeGreaterThanOrEqual(2);
        for (const b of o) if (b !== a) expect(Math.abs(a.x - b.x) >= a.w + 1 || Math.abs(a.y - b.y) >= a.h + 1).toBe(true);
      }
      expect(overpaints(cells, rows, cols, 3, seed)).toEqual(o);
    }
  });

  it('takes the passage least like the part it covers', () => {
    const rows = 6, cols = 8, looks = all(rows, cols).map((i) => [i % cols < 4 ? 0 : 255, 0, 0]);
    for (const o of overpaints(all(rows, cols), rows, cols, 3, 7, looks)) { let d = 0; for (let i = 0; i < o.w; i++) d += +((o.x + i < 4) !== (o.fromX + i < 4)); expect(d).toBeGreaterThan(0); }
  });
});

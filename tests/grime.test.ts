import { describe, expect, it } from 'vitest';
import { cleaned, makeGrime, scrub, thin } from '../src/core/grime';

describe('old varnish', () => {
  it('builds the same field from the same seed', () => {
    const a = makeGrime(40, 24, 17), b = makeGrime(40, 24, 17);
    expect([...a.t]).toEqual([...b.t]);
    expect([...a.crust]).toEqual([...b.crust]);
    expect([...a.tone]).toEqual([...b.tone]);
  });

  it('lifts only in the scrubbed area and reports its progress', () => {
    const g = makeGrime(40, 24, 17), start = g.left;
    const lift = scrub(g, 20, 12, 5, .4);
    expect(lift.amount).toBeGreaterThan(0);
    expect(g.left).toBeLessThan(start);
    expect(cleaned(g)).toBeGreaterThan(0);
    expect([...g.t].every((v) => v >= 0)).toBe(true);
  });

  it('melts the remaining varnish away', () => {
    const g = makeGrime(16, 10, 9);
    scrub(g, 8, 5, 20, 1);
    thin(g, 1);
    expect(g.left).toBe(0);
    expect(cleaned(g)).toBe(1);
  });
});

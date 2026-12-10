import { describe, expect, it } from 'vitest';
import { cleaned, CRUST_TAPS, crustAt, LAYOUTS, makeGrime, scrub, signCover, tapCrust, thin } from '../src/core/grime';

describe('old varnish', () => {
  it('builds the same field from the same seed', () => {
    const a = makeGrime(40, 24, 17), b = makeGrime(40, 24, 17);
    expect([...a.t]).toEqual([...b.t]);
    expect([...a.crust]).toEqual([...b.crust]);
    expect([...a.tone]).toEqual([...b.tone]);
    expect(a.crusts).toEqual(b.crusts);
  });

  it('lifts only in the scrubbed area and reports its progress', () => {
    const g = makeGrime(40, 24, 17), start = g.left;
    const i = g.t.indexOf(Math.max(...g.t.filter((v, k) => !g.crust[k])));
    const lift = scrub(g, i % 40, Math.floor(i / 40), 5, .4);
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

  it('lays the varnish out differently by seed, never over the whole painting', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const g = makeGrime(120, 80, seed), covered = g.t.filter((v) => v > 0).length / g.t.length;
      seen.add(g.layout);
      expect(covered).toBeGreaterThan(0.2);
      expect(covered).toBeLessThan(0.85);
      expect(signCover(g)).toBeGreaterThan(0.5);
    }
    expect(seen.size).toBe(LAYOUTS.length);
  });

  it('cracks a crust off with the scalpel, which a swab hardly moves', () => {
    const g = makeGrime(120, 80, 5), c = g.crusts[0]!;
    expect(g.crusts.length).toBeGreaterThanOrEqual(3);
    const i = Math.floor(c.y) * 120 + Math.floor(c.x), had = g.t[i]!;
    scrub(g, c.x, c.y, 2, .4);
    expect(g.t[i]!).toBeGreaterThan(had * 0.85);
    expect(crustAt(g, c.x + c.r, c.y)).toBe(c);
    for (let k = 1; k < CRUST_TAPS; k++) expect(tapCrust(g, c)).toBe(0);
    expect(tapCrust(g, c)).toBeGreaterThan(0);
    expect(g.t[i]).toBe(0);
    expect(c.off).toBe(true);
    expect(crustAt(g, c.x, c.y)).not.toBe(c);
  });
});

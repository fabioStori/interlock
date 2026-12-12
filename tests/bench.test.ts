import { describe, expect, it } from 'vitest';
import { BEAT, FLAT, flakes, lift, offBeat, straight, tackOrder } from '../src/core/bench';
import { seeded } from '../src/core/retouch';

describe('setting the lifting paint', () => {
  it('breathes: flat a moment, then up and back down', () => {
    expect(lift(0, 2, 0)).toBe(0);
    expect(lift(0.3, 2, 0)).toBe(0);
    expect(lift(1.2, 2, 0)).toBeCloseTo(1, 5);
    expect(lift(1.0, 2, 0)).toBeGreaterThan(FLAT);
    expect(lift(2.1, 2, 0)).toBe(0);
    expect(lift(-0.5, 2, 0)).toBeGreaterThanOrEqual(0);
  });

  it('places flakes apart, each at its own pace', () => {
    const list = flakes(seeded(9), 5);
    expect(list).toHaveLength(5);
    for (const f of list) {
      expect(f.period).toBeGreaterThanOrEqual(1.6);
      expect(f.period).toBeLessThanOrEqual(2.9);
      for (const g of list) if (g !== f) expect(Math.hypot(f.x - g.x, f.y - g.y)).toBeGreaterThan(0.2);
    }
    expect(flakes(seeded(9), 5)).toEqual(list);
  });
});

describe('tacking the canvas', () => {
  it('goes to the opposite side each time, middles first', () => {
    const order = tackOrder();
    expect(order).toHaveLength(12);
    expect(order.slice(0, 4).map((t) => t.side)).toEqual(['top', 'bottom', 'left', 'right']);
    expect(order.slice(0, 4).every((t) => t.at === 0.5)).toBe(true);
    expect(new Set(order.map((t) => `${t.side}${t.at}`)).size).toBe(12);
  });

  it('judges a tap by the nearest beat', () => {
    expect(offBeat(BEAT * 3 + 0.05)).toBeCloseTo(0.05);
    expect(offBeat(BEAT * 3 - 0.05)).toBeCloseTo(-0.05);
    expect(straight(BEAT * 2 + 0.1)).toBe(true);
    expect(straight(BEAT * 2 + 0.3)).toBe(false);
    expect(straight(1.5 + 0.2, 1.5)).toBe(true); // a slower beat gives more room
  });
});

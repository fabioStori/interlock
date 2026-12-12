import { describe, expect, it } from 'vitest';
import { CLOSE, difference, grade, hint, INVISIBLE, losses, mix, palette, PIGMENTS, seeded, type Rgb } from '../src/core/retouch';

describe('retouching', () => {
  it('mixes like paint: one paint is itself, and two make a darker colour between them', () => {
    const yellow = PIGMENTS.find((p) => p.name === 'Cadmium yellow')!.rgb, blue = PIGMENTS.find((p) => p.name === 'Ultramarine')!.rgb;
    expect(mix([yellow, blue], [3, 0])).toEqual(yellow);
    const green = mix([yellow, blue], [1, 1]);
    expect(green[0] + green[1] + green[2]).toBeLessThan(yellow[0] + yellow[1] + yellow[2]);
    expect(green[1]).toBeGreaterThan(green[0]);
    expect(mix([yellow], [0])).toEqual([246, 242, 232]);
  });

  it('judges how near a match is', () => {
    expect(difference([120, 80, 40], [120, 80, 40])).toBe(0);
    expect(grade(INVISIBLE - 0.1)).toBe('invisible');
    expect(grade(CLOSE - 0.1)).toBe('close');
    expect(grade(CLOSE + 1)).toBe('visible');
    expect(hint([200, 200, 200], [60, 60, 60])).toBe('Too light');
    expect(hint([60, 60, 200], [60, 60, 60])).toBe('Too blue');
  });

  it('sets out four paints for a loss, one spare, with a recipe that makes the colour exactly and near the paint around it', () => {
    const rng = seeded(7);
    for (const around of [[120, 90, 60], [70, 110, 160], [220, 200, 150], [40, 60, 50], [190, 70, 60]] as Rgb[]) {
      const p = palette(around, rng);
      expect(p.paints).toHaveLength(4);
      expect(p.recipe.filter((d) => d === 0)).toHaveLength(1);
      expect(p.recipe.every((d) => d <= 3)).toBe(true);
      expect(difference(mix(p.paints.map((x) => x.rgb), p.recipe), p.target)).toBe(0);
      expect(difference(p.target, around)).toBeLessThan(CLOSE * 1.5);
      expect(new Set(p.paints.map((x) => x.name)).size).toBe(4);
    }
  });

  it('places losses apart and the same for the same seed', () => {
    const a = losses(seeded(42), 4), b = losses(seeded(42), 4);
    expect(a).toEqual(b);
    expect(a).toHaveLength(4);
    for (const p of a) for (const q of a) if (p !== q) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(0.2);
  });
});

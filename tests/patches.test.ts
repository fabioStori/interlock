import { expect, it } from 'vitest';
import { PATCHES, VERSION } from '../src/patches';

it('numbers the patches from v0.1 up, one each, newest first', () => {
  // A branch may hold one patch at the top whose number is given when it is merged.
  const numbered = PATCHES[0]?.version === 'next' ? PATCHES.slice(1) : PATCHES;
  // v0.1 to v0.99, then the hundredth is v1.00, the next v1.01
  const name = (n: number) => (n < 100 ? `v0.${n}` : `v${Math.floor(n / 100)}.${String(n % 100).padStart(2, '0')}`);
  expect(numbered.map((p) => p.version)).toEqual(numbered.map((_, i) => name(numbered.length - i)));
  expect(VERSION).toBe(numbered === PATCHES ? name(PATCHES.length) : 'next');
  for (const p of PATCHES) {
    expect(p.title.length).toBeGreaterThan(0);
    expect(p.notes.length).toBeGreaterThan(0);
    expect(p.date).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
  }
});

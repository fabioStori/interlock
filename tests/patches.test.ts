import { expect, it } from 'vitest';
import { PATCHES, VERSION } from '../src/patches';

it('numbers the patches from v0.1 up, one each, newest first', () => {
  // A branch may hold one patch at the top whose number is given when it is merged.
  const numbered = PATCHES[0]?.version === 'next' ? PATCHES.slice(1) : PATCHES;
  expect(numbered.map((p) => p.version)).toEqual(numbered.map((_, i) => `v0.${numbered.length - i}`));
  expect(VERSION).toBe(numbered === PATCHES ? `v0.${PATCHES.length}` : 'next');
  for (const p of PATCHES) {
    expect(p.title.length).toBeGreaterThan(0);
    expect(p.notes.length).toBeGreaterThan(0);
    expect(p.date).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
  }
});

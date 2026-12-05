import { expect, it } from 'vitest';
import { PATCHES, VERSION } from '../src/patches';

it('numbers the patches from v0.1 up, one each, newest first', () => {
  expect(PATCHES.map((p) => p.version)).toEqual(PATCHES.map((_, i) => `v0.${PATCHES.length - i}`));
  expect(VERSION).toBe(`v0.${PATCHES.length}`);
  for (const p of PATCHES) {
    expect(p.title.length).toBeGreaterThan(0);
    expect(p.notes.length).toBeGreaterThan(0);
    expect(p.date).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
  }
});

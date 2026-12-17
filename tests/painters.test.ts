import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nearestPreset } from '../src/core/progress';
import { deedDone, NO_FEATS, presetOpen, STARTS, startOf } from '../src/core/starts';

describe('presets open by their tools or by a deed (v0.110)', () => {
  it('every preset but the Apprentice has a deed, each in the way it plays, in painting and jigsaw words', () => {
    for (const s of STARTS) {
      if (s.always) { expect(s.deed).toBeUndefined(); continue; }
      expect(s.deed, s.id).toBeTruthy();
      expect(s.deed!.need, s.id).toBeGreaterThan(0);
      expect(s.deed!.text, s.id).not.toMatch(/unlock|deck|card|chip|poker|joker/i);
    }
  });
  it('a deed done opens its preset without its tools; its tools still open it too', () => {
    const mosaicist = startOf('mosaicist')!;
    expect(presetOpen(mosaicist, [], [], NO_FEATS)).toBe(false);
    expect(presetOpen(mosaicist, [], [], { ...NO_FEATS, group: 5 })).toBe(false);
    expect(presetOpen(mosaicist, [], [], { ...NO_FEATS, group: 6 })).toBe(true);
    expect(presetOpen(mosaicist, ['glue', 'block'], [], NO_FEATS)).toBe(true);
    expect(deedDone(startOf('framer')!, { ...NO_FEATS, gold: 5 })).toBe(true);
    expect(deedDone(startOf('copyist')!, { ...NO_FEATS, step: 2 })).toBe(false);
  });
  it('Your progress names the preset nearest by either way, with how far its deed is', () => {
    const near = nearestPreset([], ['apprentice'], () => true, { ...NO_FEATS, bosses: 4 });
    expect(near?.start.id).toBe('action');
    expect(near?.deed).toEqual({ text: 'Beat 5 bosses', done: 4, need: 5 });
    // a preset whose tools cannot be sold yet is still near by its deed
    expect(nearestPreset([], ['apprentice'], () => false, { ...NO_FEATS, hung: 4 })?.start.id).toBe('restorer');
  });
});

describe('deeds kept in storage', () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 });
    vi.resetModules();
  });
  it('keeps the best of each, and opens presets by them', async () => {
    const s = await import('../src/store');
    s.noteFeat('group', 5);
    s.noteFeat('group', 3);
    expect(s.feats().group).toBe(5);
    expect(s.openPresets([], []).map((p) => p.id)).toEqual(['apprentice']);
    s.noteFeat('group', 9);
    expect(s.openPresets([], []).map((p) => p.id)).toContain('mosaicist');
  });
  it('a preset a deed opens is told once, on the next card; what was open when it was first asked is not news', async () => {
    const s = await import('../src/store');
    s.cleanPainting(); s.cleanPainting(); s.cleanPainting();
    expect(s.feats().clean).toBe(3);
    expect(s.tellPresets()).toEqual([]); // the first time: already open, not news
    s.noteFeat('spare', 29);
    expect(s.tellPresets()).toEqual([]);
    s.noteFeat('spare', 35);
    s.noteFeat('group', 6);
    // one a card: two opened at once are told on two cards
    expect(s.tellPresets().map((p) => p.id)).toEqual(['mosaicist']);
    expect(s.tellPresets().map((p) => p.id)).toEqual(['watercolourist']);
    expect(s.tellPresets()).toEqual([]);
  });
});

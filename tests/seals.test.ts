import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Campaign, type Art } from '../src/core/campaign';
import { COLLECTIONS } from '../src/core/collections';
import { SEALS, sealOf, TRAITS } from '../src/core/traits';

const ART: Art[] = Array.from({ length: 40 }, (_, i) => ({ id: `a${i}`, title: '', artist: '', date: '', file: '', subject: '', w: 1536, h: 1024, marks: {}, tags: [['water', 'vangogh', 'japan'][i % 3]!] }));

/** Counts of things: a piece in hand, a supply, a bonus piece, a placement, all or nothing. */
const WHOLE = ['capacity', 'startBonus', 'supplies', 'strokeEvery', 'wipeFlow', 'assist'];

describe('seals (v0.112): a collection won lends its way, its numbers halved', () => {
  it('every collection with a way has a seal of the same name, which gives and takes, in painting and jigsaw words', () => {
    expect(Object.keys(SEALS).sort()).toEqual(Object.keys(TRAITS).sort());
    for (const [id, s] of Object.entries(SEALS)) {
      expect(s.name, id).toBe(TRAITS[id]!.name);
      expect(s.text, id).toMatch(/, but /); // a give and a take
      expect(s.text, id).not.toMatch(/unlock|deck|card|chip|poker|joker/i);
      // the way's own give and take, each number halved (rounded near), a single one kept whole; the clock halfway to the usual
      const way = (TRAITS[id]!.mods ?? {}) as Record<string, number>, mine = (s.mods ?? {}) as Record<string, number>;
      expect(Object.keys(mine).sort(), id).toEqual(Object.keys(way).sort());
      for (const [k, w] of Object.entries(way)) {
        const v = mine[k]!;
        expect(Math.sign(v), `${id} ${k}`).toBe(Math.sign(w));
        if (Math.abs(w) === 1 && WHOLE.includes(k)) expect(v, `${id} ${k} stays whole`).toBe(w);
        else expect(Math.abs(v - w / 2), `${id} ${k} halved`).toBeLessThanOrEqual(0.5);
      }
      expect(!!s.clock, id).toBe(!!TRAITS[id]!.clock);
      if (s.clock) expect(Math.abs(s.clock - (1 + TRAITS[id]!.clock!) / 2), id).toBeLessThanOrEqual(0.01);
    }
    for (const c of COLLECTIONS) if (c.tag) expect(sealOf(c.id), c.id).toBeTruthy();
  });
  it('adds its rules and clock to every painting, on top of the collection’s own way', () => {
    const plain = new Campaign(3, ART, undefined, undefined, 'vangogh'), sealed = new Campaign(3, ART, undefined, undefined, 'vangogh');
    sealed.seal = 'water';
    expect(sealed.startMods()?.heat).toBeCloseTo((plain.startMods()?.heat ?? 0) + SEALS.water!.mods!.heat!);
    expect(sealed.startMods()?.specialChips).toBe(plain.startMods()?.specialChips); // its own way stays
    expect(sealed.plan(9).secs[2]).toBeLessThan(plain.plan(9).secs[2]); // clocks 5% shorter (rounded to 5 s)
    expect(sealed.wayNews(0).some((l) => l.startsWith('Seal of Waters'))).toBe(true);
    expect(sealed.wayNews(1).some((l) => l.startsWith('Seal of'))).toBe(false); // said once, as it begins
  });
  it('rests where its own collection’s way plays already', () => {
    const c = new Campaign(3, ART, undefined, undefined, 'water');
    c.seal = 'water';
    expect(c.sealAt(0)).toBeNull();
    expect(c.startMods()?.heat).toBe(TRAITS.water!.mods!.heat);
  });
  it('in the Exhibition it rests through an act from its own collection, and is named again as it comes back', () => {
    const c = new Campaign(3, ART, undefined, undefined, 'exhibition');
    c.useRooms(['vangogh', 'water', 'japan']);
    c.seal = 'water';
    expect(c.sealAt(0)).toBeTruthy();
    expect(c.sealAt(4)).toBeNull(); // act 2 is Waters'
    expect(c.sealAt(7)).toBeTruthy();
    expect(c.wayNews(7).some((l) => l.startsWith('Seal of Waters'))).toBe(true);
  });
  it('a save keeps it; an unknown one is dropped', () => {
    const c = new Campaign(3, ART, undefined, undefined, 'vangogh');
    c.seal = 'japan';
    const back = Campaign.fromJSON(JSON.parse(JSON.stringify(c.toJSON())), ART)!;
    expect(back.seal).toBe('japan');
    const odd = { ...JSON.parse(JSON.stringify(c.toJSON())), seal: 'nowhere' };
    expect(Campaign.fromJSON(odd, ART)!.seal).toBeNull();
    const old = JSON.parse(JSON.stringify(c.toJSON()));
    delete old.seal;
    expect(Campaign.fromJSON(old, ART)!.seal).toBeNull();
  });
});

describe('seals kept in storage', () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 });
    vi.resetModules();
  });
  it('the setup keeps a seal only of a collection won', async () => {
    localStorage.setItem('interlock.campaign', JSON.stringify({ collection: 'vangogh', seal: 'water' }));
    const s = await import('../src/store');
    expect(s.lastChoice().seal).toBeNull();
    s.winIn('water');
    expect(s.lastChoice().seal).toBe('water');
  });
  it('a painting hung with a seal keeps the latest', async () => {
    const s = await import('../src/store');
    s.sealHung('a1', 'water');
    s.sealHung('a1', 'japan');
    s.sealHung('a2', 'nowhere');
    expect(s.sealed()).toEqual({ a1: 'japan' });
  });
  it('a preset opened by its deed stays chosen on the setup', async () => {
    localStorage.setItem('interlock.campaign', JSON.stringify({ start: 'action' }));
    localStorage.setItem('interlock.deeds', JSON.stringify({}));
    const s = await import('../src/store');
    expect(s.lastChoice().start).toBeNull();
    for (let i = 0; i < 5; i++) s.bossDown();
    expect(s.lastChoice().start).toBe('action');
  });
});

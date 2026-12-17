import { describe, expect, it } from 'vitest';
import { Campaign, STANDARD, type Art } from '../src/core/campaign';
import { COLLECTIONS } from '../src/core/collections';
import { STARTS } from '../src/core/starts';
import { addMods, TRAITS, traitOf } from '../src/core/traits';

const ART: Art[] = Array.from({ length: 40 }, (_, i) => ({ id: `a${i}`, title: '', artist: '', date: '', file: '', subject: '', w: 1536, h: 1024, marks: {}, tags: [['water', 'vangogh', 'japan'][i % 3]!] }));

describe('each collection plays its own way (v0.108)', () => {
  it('every themed collection has a way, and the whole gallery has none', () => {
    for (const c of COLLECTIONS) expect(!!traitOf(c.id), c.id).toBe(!!c.tag);
    expect(traitOf('all')).toBeNull();
    expect(traitOf('nonsense')).toBeNull();
    expect(Object.keys(TRAITS).every((id) => COLLECTIONS.some((c) => c.id === id))).toBe(true);
  });
  it('each gives and takes: its text says what with a "but"', () => {
    for (const [id, t] of Object.entries(TRAITS)) {
      expect(t.text, id).toMatch(/, but /);
      expect(!!t.mods || !!t.clock, id).toBe(true);
      expect(`${t.name} ${t.text}`, id).not.toMatch(/unlock|deck|card|chip|poker|joker/i);
    }
  });
  it('no way repeats a preset’s rule outright', () => {
    for (const [id, t] of Object.entries(TRAITS)) for (const s of STARTS) if (s.mods) expect(JSON.stringify(t.mods) === JSON.stringify(s.mods) && (t.clock ?? 1) === (s.clock ?? 1), `${id} = ${s.id}`).toBe(false);
  });
  it('adds rules up, a preset’s and a collection’s together', () => {
    expect(addMods({ heat: 1, capacity: -1 }, { heat: -0.5 })).toEqual({ heat: 0.5, capacity: -1 });
    expect(addMods(undefined, undefined)).toBeUndefined();
  });
  it('a campaign plays its collection’s way: its rules, and its clocks', () => {
    const plain = new Campaign(7, ART, undefined, undefined, 'all'), water = new Campaign(7, ART, undefined, undefined, 'water');
    expect(plain.trait()).toBeNull();
    expect(plain.startMods()).toBeUndefined();
    expect(water.trait()?.name).toBe('Still water');
    expect(water.startMods()).toEqual(TRAITS.water!.mods);
    expect(water.plan(0).secs[0]).toBeLessThan(plain.plan(0).secs[0]);
    const both = new Campaign(7, ART, undefined, undefined, 'vangogh');
    both.useStart('watercolourist');
    expect(both.startMods()).toEqual({ heat: 1, ...TRAITS.vangogh!.mods });
  });
  it('the way is told as the campaign begins, not on every painting', () => {
    const c = new Campaign(7, ART, undefined, undefined, 'japan');
    expect(c.news(new Set(), 0)[0]).toBe(`Woodblocks: ${TRAITS.japan!.brief}`);
    expect(c.news(new Set(), 1).some((l) => l.startsWith('Woodblocks'))).toBe(false);
  });
  it('the Exhibition plays each act the way of its collection, told as each act begins', () => {
    const c = new Campaign(7, ART, undefined, undefined, 'exhibition');
    c.useRooms(['water', 'vangogh', 'japan']);
    expect([0, 4, 7].map((i) => c.trait(i)?.name)).toEqual(['Still water', 'Thick paint', 'Woodblocks']);
    expect(c.news(new Set(), 4)[0]).toMatch(/^Thick paint/);
    expect(c.news(new Set(), 5).some((l) => l.startsWith('Thick paint'))).toBe(false);
    expect(STANDARD.length).toBe(10);
  });
  it('the shop reads a way’s supplies and discount, from the start and after loading', () => {
    const plain = new Campaign(7, ART, undefined, undefined, 'all'), tubes = new Campaign(7, ART, undefined, undefined, 'modern'), prints = new Campaign(7, ART, undefined, undefined, 'hokusai');
    expect(tubes.run.supplyRoom).toBe(plain.run.supplyRoom + 1);
    expect(prints.run.standing.discount).toBe(TRAITS.hokusai!.mods!.discount);
    const back = Campaign.fromJSON(JSON.parse(JSON.stringify(tubes.toJSON())), ART)!;
    expect(back.trait()?.name).toBe('Paint in tubes');
    expect(back.run.supplyRoom).toBe(tubes.run.supplyRoom);
  });
  it('a way’s room for supplies counts from the first supplies stocked', () => {
    const rules = { ...new Campaign(7, ART).rules, supplies: 1 }; // a high ladder step: room for one supply
    const plain = new Campaign(7, ART, undefined, rules, 'all'), tubes = new Campaign(7, ART, undefined, rules, 'modern');
    expect(plain.run.boosters.length).toBe(1);
    expect(tubes.run.boosters.length).toBe(2);
  });
  it('the Exhibition’s shop follows the act it leads to, also after loading', () => {
    const c = new Campaign(7, ART, undefined, undefined, 'exhibition');
    c.useRooms(['hokusai', 'modern', 'water']);
    expect(c.run.standing.discount).toBe(2);
    const save = { ...JSON.parse(JSON.stringify(c.toJSON())), index: 5, phase: 'choice' };
    const back = Campaign.fromJSON(save, ART)!;
    expect(back.trait()?.name).toBe('Paint in tubes');
    expect(back.run.standing.discount ?? 0).toBe(0);
    expect(back.run.standing.supplies).toBe(1);
    const shop = { ...save, index: 3, phase: 'shop' }, s = Campaign.fromJSON(shop, ART)!;
    expect(s.run.standing.supplies).toBe(1); // after painting 4, the shop leads into act 2
  });
  it('a campaign saved before the ways goes on the usual way', () => {
    const c = new Campaign(7, ART, undefined, undefined, 'water'), old = JSON.parse(JSON.stringify(c.toJSON()));
    delete old.ways;
    const back = Campaign.fromJSON(old, ART)!;
    expect(back.trait()).toBeNull();
    expect(back.startMods()).toBeUndefined();
    expect(back.plan(0).secs[0]).toBe(new Campaign(7, ART, undefined, undefined, 'all').plan(0).secs[0]);
    expect(Campaign.fromJSON(JSON.parse(JSON.stringify(back.toJSON())), ART)!.trait()).toBeNull();
  });
});

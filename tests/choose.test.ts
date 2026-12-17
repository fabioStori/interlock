import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Campaign, type Art } from '../src/core/campaign';
import { COLLECTIONS } from '../src/core/collections';
import { CURIO_SHELVES, CURIOS, EYES, PAIRS, shelvesOf } from '../src/core/items';
import { nearestPreset } from '../src/core/progress';
import { STARTS } from '../src/core/starts';
import { CHOOSABLE, choicesFor, isOpened, offerOf, readOpened, schoolsOpen, STARTING } from '../src/core/opens';

const ART: Art[] = Array.from({ length: 40 }, (_, i) => ({ id: `a${i}`, title: '', artist: '', date: '', file: '', subject: '', w: 1536, h: 1024, marks: {}, tags: [['water', 'vangogh', 'japan'][i % 3]!] }));

describe('choose what opens next (v0.109): the things', () => {
  it('every themed collection and every school of tools can be chosen; the whole gallery and the Exhibition are not', () => {
    expect(CHOOSABLE.filter((c) => c.kind === 'collection').length).toBe(COLLECTIONS.filter((c) => c.tag).length);
    expect(CHOOSABLE.filter((c) => c.kind === 'school').map((c) => c.key)).toEqual([...CURIO_SHELVES]);
    expect(isOpened('collection:all', [])).toBe(true);
    expect(isOpened('collection:exhibition', [])).toBe(true); // its own rule: three collections won
  });
  it('a new player begins with the whole gallery, Waters and Gold, and the four schools of the first painting', () => {
    const open = CHOOSABLE.filter((c) => isOpened(c.id, [])).map((c) => c.id).sort();
    expect(open).toEqual([...STARTING].sort());
    expect(schoolsOpen([])).toEqual(['mosaic', 'singles', 'flow', 'studio']);
    expect(schoolsOpen('all')).toBeNull();
    expect(isOpened('collection:monet', ['collection:monet'])).toBe(true);
  });
  it('every tool sits in some school, so closing schools never strands one', () => {
    for (const c of [...CURIOS, ...EYES]) expect(shelvesOf(c.id).length, c.id).toBeGreaterThan(0);
  });
  it('offers three things still closed, at least one a collection while any is closed, the same for the same campaign', () => {
    for (let seed = 1; seed < 60; seed++) {
      const ids = offerOf([], seed);
      expect(ids.length).toBe(3);
      expect(new Set(ids).size).toBe(3);
      expect(ids.some((id) => id.startsWith('collection:'))).toBe(true);
      for (const id of ids) expect(isOpened(id, [])).toBe(false);
      expect(offerOf([], seed)).toEqual(ids);
    }
    const allButOne = CHOOSABLE.filter((c) => c.id !== 'school:frame').map((c) => c.id);
    expect(offerOf(allButOne, 3)).toEqual(['school:frame']);
    expect(offerOf(CHOOSABLE.map((c) => c.id), 3)).toEqual([]);
    // a player from before has everything open but the new kinds of canvas (v0.111)
    expect(offerOf('all', 3).sort()).toEqual(['canvas:copy', 'canvas:study', 'canvas:under']);
  });
  it('a win gives two choices, any other end one', () => {
    expect(choicesFor(true)).toBe(2);
    expect(choicesFor(false)).toBe(1);
  });
  it('reads chosen things back from storage, and drops what it does not know', () => {
    expect(readOpened(['daily', 'collection:monet', 'school:makers', 'nonsense', 3])).toEqual(['daily', 'collection:monet', 'school:makers']);
  });
});

describe('a campaign’s shop keeps to the schools open when it began', () => {
  it('stocks only open schools, also for a canvas’s prize of tools, and keeps them through a save', () => {
    const c = new Campaign(11, ART, undefined, undefined, 'water');
    c.schools = ['mosaic', 'studio'];
    for (let k = 0; k < 6; k++) {
      c.index = k;
      (c as unknown as { stock(): void }).stock();
      if (c.run.shelves?.length) for (const s of c.run.shelves) expect(['mosaic', 'studio', 'boosters']).toContain(s);
    }
    const back = Campaign.fromJSON(JSON.parse(JSON.stringify(c.toJSON())), ART)!;
    expect(back.schools).toEqual(['mosaic', 'studio']);
    const plain = Campaign.fromJSON(JSON.parse(JSON.stringify(new Campaign(11, ART).toJSON())), ART)!;
    expect(plain.schools).toBeNull();
  });
  it('a pairing needs both its schools open, even when a tool on two shelves counts for one', () => {
    const c = new Campaign(11, ART, undefined, undefined, 'water');
    c.schools = ['flow', 'mosaic'];
    const schooled = (id: string) => (c as unknown as { schooled(x: unknown): boolean }).schooled(PAIRS.find((p) => p.id === id) ?? CURIOS.find((p) => p.id === id));
    const sfumato = PAIRS.find((p) => p.pair?.includes('flow') && p.pair.includes('makers'));
    if (sfumato) expect(schooled(sfumato.id)).toBe(false);
    c.schools = ['flow', 'makers'];
    if (sfumato) expect(schooled(sfumato.id)).toBe(true);
  });
  it('the preset nearest to opening is one the shop can help with', () => {
    const copyist = STARTS.find((s) => s.id === 'copyist')!;
    const near = nearestPreset([], [], (tool) => !copyist.tools.includes(tool));
    expect(near?.start.id).not.toBe('copyist');
    // with no tool for sale, a preset is still near by its deed (v0.110)
    expect(nearestPreset([], [], () => false)?.deed).toBeTruthy();
  });
});

describe('the choice, kept in storage', () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 });
    vi.resetModules();
  });
  it('one choice per campaign ended, two for a win; a reload does not draw it again; a waiting choice gains the next one’s', async () => {
    const s = await import('../src/store');
    localStorage.setItem('interlock.opened', '[]');
    const first = s.offerAfter(5, false)!;
    expect(first.left).toBe(1);
    expect(s.offerAfter(5, false)).toEqual(first); // the same card drawn again
    const opened = s.chooseOpen(first.ids[0]!)!;
    expect(opened.left).toBe(0);
    expect(s.chooseOpen(first.ids[1]!)!.chosen).toEqual([first.ids[0]]); // no more than given
    expect(s.openedNow()).toContain(first.ids[0]);
    expect(s.choiceWaiting()).toBeNull();
    const won = s.offerAfter(6, true)!;
    expect(won.left).toBe(2);
    const later = s.offerAfter(7, false)!; // not chosen yet: it gains this one's
    expect(later.ids).toEqual(won.ids);
    expect(later.left).toBe(3);
    const more = s.offerAfter(8, true)!; // five picks: more closed things join, none is lost
    expect(more.left).toBe(5);
    expect(more.ids.length).toBe(5);
    expect(more.ids.slice(0, 3)).toEqual(won.ids);
    expect(new Set(more.ids).size).toBe(5);
  });
  it('players from before choose only among the new kinds of canvas (v0.111); collections played before v0.109 stay open', async () => {
    const s = await import('../src/store');
    localStorage.setItem('interlock.opened', '"all"');
    expect(s.offerAfter(5, true)!.ids.every((id) => id.startsWith('canvas:'))).toBe(true);
    localStorage.removeItem('interlock.offer');
    localStorage.setItem('interlock.opened', '[]');
    localStorage.setItem('interlock.past', JSON.stringify([{ day: '2026-12-17', collection: 'monet', begun: 'bare', rules: 'Step 0', score: 1, reached: 3, won: false, tools: [] }]));
    expect(isOpened('collection:monet', s.openedNow())).toBe(true);
  });
});

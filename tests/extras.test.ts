import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Campaign, type Art } from '../src/core/campaign';
import { COLLECTIONS, paintingsIn } from '../src/core/collections';
import { boardLayout } from '../src/core/custom';
import { daily, dayKey, dayNumber, logDaily, readDaily } from '../src/core/daily';
import { difficultyOf, PRESETS, readRules, rulesOf, USUAL } from '../src/core/difficulty';
import { BOOSTERS, curio } from '../src/core/items';

const art = JSON.parse(readFileSync('public/puzzles/puzzles.json', 'utf8')) as (Art & { tags: string[]; facts: string[]; file: string })[];
const date = (n: number) => new Date(n * 864e5).toISOString().slice(0, 10);

describe('the daily challenge', () => {
  it('is the same all day, for everybody', () => {
    for (let i = 0; i < 400; i++) expect(daily(date(20700 + i), art)).toEqual(daily(date(20700 + i), art));
    expect(dayKey(new Date(2026, 1, 3, 23, 59))).toBe('2026-02-03');
    expect([dayNumber('2026-02-30'), dayNumber('today'), dayNumber('1970-01-02')]).toEqual([null, null, 1]);
  });
  it('can always be played, and shows every painting before one comes back', () => {
    const start = Math.ceil(20700 / art.length) * art.length, seen = new Set<string>();
    for (let i = 0; i < art.length; i++) {
      const c = daily(date(start + i), art), l = boardLayout(c.board)!;
      seen.add(c.art!);
      expect(l.cells.length).toBeGreaterThan(19);
      expect(c.goal).toBeGreaterThan(3000);
      expect(c.secs).toBeGreaterThan(20);
      expect([new Set(c.curios).size, new Set(c.boosters).size]).toEqual([3, 2]);
      for (const id of c.curios) expect(curio(id)).toBeTruthy();
      for (const id of c.boosters) expect(BOOSTERS.some((b) => b.id === id)).toBe(true);
    }
    expect(seen.size).toBe(art.length);
  });
  it('counts the days in a row', () => {
    let log = readDaily(null, '2026-03-01');
    expect(log).toEqual({ day: '2026-03-01', best: 0, met: false, streak: 0, last: null, mended: null, missed: false });
    log = logDaily(log, 900, false);
    expect([log.best, log.streak]).toEqual([900, 0]);
    log = logDaily(logDaily(log, 5000, true), 4000, true);
    expect([log.best, log.met, log.streak]).toEqual([5000, true, 1]);
    log = readDaily(JSON.parse(JSON.stringify(log)), '2026-03-02');
    expect([log.best, log.met, log.streak]).toEqual([0, false, 1]);
    log = logDaily(log, 6000, true);
    expect(log.streak).toBe(2);
    expect(readDaily(log, '2026-03-05').streak).toBe(0);
    expect(readDaily({ day: 5, streak: 'x', last: 'never' }, '2026-03-04').streak).toBe(0);
  });
  it('forgives one missed day a week', () => {
    const stored = (l: object, day: string) => readDaily(JSON.parse(JSON.stringify(l)), day);
    let log = logDaily(readDaily({ day: '2026-03-02', streak: 3, last: '2026-03-02' }, '2026-03-02'), 0, false);
    log = stored(log, '2026-03-04'); // the 3rd missed
    expect([log.streak, log.missed]).toEqual([3, true]);
    log = logDaily(log, 5000, true);
    expect([log.streak, log.mended, log.missed]).toEqual([4, '2026-03-04', false]);
    log = logDaily(stored(log, '2026-03-05'), 5000, true);
    expect(stored(log, '2026-03-07').streak).toBe(0); // a second miss within the week
    log = logDaily(stored(log, '2026-03-09'), 0, false);
    expect(stored({ ...log, last: '2026-03-09', streak: 6 }, '2026-03-11')).toMatchObject({ streak: 6, missed: true }); // a week on, forgiven again
    expect(stored(log, '2026-03-12').streak).toBe(0);
  });
});

describe('themed campaigns', () => {
  it.each(COLLECTIONS.map((c) => [c.name, c] as const))('%s has paintings for a whole campaign and something to tell', (_n, c) => {
    const ids = paintingsIn(c.id, art);
    expect(ids.length).toBeGreaterThanOrEqual(10);
    if (c.tag) expect(c.notes!.every((x) => x.length > 30)).toBe(true);
    const camp = new Campaign(9, art, undefined, USUAL, c.id);
    for (const x of camp.choices()) expect(ids).toContain(x.art);
  });
  it('every painting has two facts of its own and a file', () => {
    expect(new Set(art.flatMap((a) => a.facts)).size).toBe(art.length * 2);
    for (const a of art) {
      expect(readFileSync(`public/${a.file}`).length, a.id).toBeGreaterThan(20000);
      expect(a.tags.every((t) => COLLECTIONS.some((c) => c.tag === t)), a.id).toBe(true);
    }
  });
});

describe('difficulty', () => {
  it('knows its own rules by name', () => {
    for (const id of ['sunday', 'studio', 'master'] as const) expect(difficultyOf(rulesOf(id, null)).id).toBe(id);
    expect(difficultyOf({ ...USUAL, tools: 2 }).id).toBe('own');
    expect(rulesOf('own', { tools: 99, clock: 'x', alike: false })).toEqual({ ...USUAL, tools: 6, alike: 0 });
    expect(rulesOf('own', { tools: 5, supplies: 4, level: 3, goal: 60, clock: 120, alike: true }).alike).toBe(2); // a Sunday kept before v0.32
    expect(rulesOf('own', { alike: 7 }).alike).toBe(2);
    expect(readRules('nonsense')).toEqual(USUAL);
  });
  it('limits what can be held', () => {
    const c = new Campaign(4, art, undefined, PRESETS.master);
    expect([c.rules.alike, c.run.toolSlots, c.run.supplyRoom]).toEqual([0, 4, 2]);
    expect(c.plan(0).goal).toBeGreaterThan(new Campaign(4, art).plan(0).goal);
    expect(c.plan(0).secs[0]).toBeLessThan(new Campaign(4, art).plan(0).secs[0]);
    const back = Campaign.fromJSON(JSON.parse(JSON.stringify(c.toJSON())), art)!;
    expect(back.rules).toEqual(PRESETS.master);
  });
});

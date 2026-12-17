import { describe, expect, it } from 'vitest';
import { howItOpens, isOpened, nextToOpen, OPENINGS, openingOf, readOpened, ready, type Deeds } from '../src/core/opens';

const none: Deeds = { hung: 0, bosses: 0, ended: 0, won: 0 };

describe('the ways to play open one at a time (v0.107)', () => {
  it('a new player has nothing open beside the campaign and a friend', () => {
    for (const o of OPENINGS) expect(isOpened(o.id, [])).toBe(false);
    expect(isOpened('duo', [])).toBe(true); // not an opening: always there
    expect(ready(none, [])).toEqual([]);
  });
  it('players from before have everything', () => {
    for (const o of OPENINGS) expect(isOpened(o.id, 'all')).toBe(true);
    expect(ready({ hung: 9, bosses: 9, ended: 9, won: 9 }, 'all')).toEqual([]);
    expect(nextToOpen(none, 'all')).toEqual([]);
  });
  it('a painting hung opens the daily', () => {
    expect(ready({ ...none, hung: 1 }, []).map((o) => o.id)).toEqual(['daily']);
  });
  it('every way opens by more than one route, except the daily, which any campaign reaches', () => {
    expect(ready({ ...none, bosses: 1 }, []).map((o) => o.id)).toEqual(['arcade']);
    expect(ready({ ...none, ended: 2 }, []).map((o) => o.id)).toEqual(['arcade']);
    expect(ready({ ...none, won: 1 }, []).map((o) => o.id)).toEqual(['custom']);
    expect(ready({ ...none, ended: 3 }, []).map((o) => o.id)).toEqual(['arcade', 'custom']);
    for (const o of OPENINGS) if (o.id !== 'daily') expect(o.routes.length).toBeGreaterThan(1);
  });
  it('what is open already is not opened again', () => {
    expect(ready({ ...none, hung: 3, bosses: 2 }, ['daily']).map((o) => o.id)).toEqual(['arcade']);
  });
  it('next to open puts the nearest first, with how far each route is', () => {
    const next = nextToOpen({ ...none, ended: 1 }, ['daily']);
    expect(next.map((t) => t.opening.id)).toEqual(['arcade', 'custom']);
    expect(next[0]!.routes).toEqual([{ text: 'Beat a boss', done: 0, need: 1 }, { text: 'End 2 campaigns, won or lost', done: 1, need: 2 }]);
  });
  it('says how each opens in a line, in plain words', () => {
    expect(howItOpens(openingOf('arcade')!)).toBe('Beat a boss, or end 2 campaigns, won or lost');
    for (const o of OPENINGS) expect(`${o.name} ${o.what} ${o.short} ${howItOpens(o)}`).not.toMatch(/unlock|loot|deck|card|roll/i);
  });
  it('reads what is stored, whatever is there', () => {
    expect(readOpened('all')).toBe('all');
    expect(readOpened(['daily', 'nonsense', 3])).toEqual(['daily']);
    expect(readOpened(null)).toBeNull();
    expect(readOpened('x')).toBeNull();
  });
});

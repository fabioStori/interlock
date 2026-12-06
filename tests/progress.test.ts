import { describe, expect, it } from 'vitest';
import { BOOK, bookHtml } from '../src/cards';
import { CURIOS, EYES, PAIRS } from '../src/core/items';
import { addPast, nearestPreset, PAST_KEPT, pointsLine, readBefore, readPast, type Past } from '../src/core/progress';

const past = (n: number): Past => ({ day: '2026-12-06', collection: 'vangogh', begun: 'bare', rules: 'Studio Painter', reached: n % 10, won: false, score: n, tools: ['glue'] });

describe('past campaigns', () => {
  it('keeps the last 20, oldest dropped', () => {
    let list: Past[] = [];
    for (let i = 0; i < 25; i++) list = addPast(list, past(i));
    expect(list).toHaveLength(PAST_KEPT);
    expect(list[0]!.score).toBe(5);
    expect(list.at(-1)!.score).toBe(24);
  });
  it('reads only what can be read, and drops tools that no longer exist', () => {
    const read = readPast([past(1), { ...past(2), begun: 'nobody' }, null, 'x', { ...past(3), tools: ['glue', 'gone'] }]);
    expect(read.map((p) => p.score)).toEqual([1, 3]);
    expect(read[1]!.tools).toEqual(['glue']);
    expect(readPast(null)).toEqual([]);
  });
});

describe('the next step', () => {
  it('names the closed preset with the fewest tools still to keep', () => {
    const n = nearestPreset(['corner'], ['apprentice']);
    expect(n!.start.id).toBe('framer');
    expect(n!.need).toEqual(['edge-eye']);
  });
  it('in the order presets are listed when all need as many', () => expect(nearestPreset([], ['apprentice'])!.start.id).toBe('mosaicist'));
  it('none once every preset is open', () => expect(nearestPreset([], ['apprentice', 'mosaicist', 'miniaturist', 'watercolourist', 'restorer', 'framer', 'copyist', 'action'])).toBeNull());
});

describe('the book', () => {
  it('lists every tool once', () => {
    expect(new Set(BOOK).size).toBe(BOOK.length);
    expect(BOOK.length).toBe(CURIOS.length + EYES.length + PAIRS.length);
  });
  it('shows kept tools with their text, and blanks for the rest', () => {
    const html = bookHtml(['glue'], ['apprentice'], 6);
    expect(html).toContain(`Kept 1 of ${BOOK.length}`);
    expect(html).toContain('Placing 2 or more pieces');
    expect(html.match(/class="blank"/g)!.length).toBe(BOOK.length - 1 + 7);
  });
});

describe('the paintbox row', () => {
  it('points, what was gained and what gives the next', () => {
    expect(pointsLine({ bosses: 2, hung: 4, gold: 0 }, 5)).toBe('7 of 30 points (+2 this campaign); next: 1 more boss beaten, or 1 more painting hung, or 5 more paintings in gold');
    expect(pointsLine({ bosses: 0, hung: 0, gold: 0 }, null)).toContain('5 of 30 points; next');
    expect(pointsLine({ bosses: 12, hung: 100, gold: 100 }, 30)).toBe('30 of 30 points; the most there is');
  });
  it('reads where progress stood', () => {
    expect(readBefore({ points: 5, hung: 1, gold: 0, ids: ['a'] })).toEqual({ points: 5, hung: 1, gold: 0, ids: ['a'] });
    expect(readBefore({ points: 5 })).toBeNull();
  });
});

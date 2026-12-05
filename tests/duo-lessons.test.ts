import { describe, expect, it } from 'vitest';
import { challengeLines, DUO_PLAN } from '../src/core/duo';
import { lessonHtml, newRules } from '../src/duo-lessons';

describe('lessons for two', () => {
  it('come only with rules no earlier painting asked for', () => {
    expect(newRules(0, false)).toEqual(['halves']);
    expect(newRules(1, false)).toEqual(['relay']);
    expect(newRules(5, false)).toEqual([]); // reach and briefs, both met before
    expect(newRules(3, true)).toEqual(['sweep']); // at one screen, Eyes becomes Reach, met before, and Varnishing
    expect(newRules(7, false)).toEqual(['sweep']);
    expect(newRules(DUO_PLAN.length + 3, false)).toEqual([]);
  });

  it('show three steps for each rule, each with a picture and the players by name', () => {
    for (let i = 0; i < DUO_PLAN.length; i++) for (const c of DUO_PLAN[i]!.challenges) {
      const html = lessonHtml(c, i, ['Ana', 'Ben']);
      expect(html.match(/<li>/g)).toHaveLength(3);
      expect(html.match(/<svg/g)).toHaveLength(3);
    }
    expect(lessonHtml('relay', 1, ['Ana', 'Ben'])).toMatch(/Ben.*sorts/);
    expect(lessonHtml('relay', 1, ['<b>', 'Ben'])).not.toContain('<b><');
  });

  it('name who does what in the rule lines', () => {
    expect(challengeLines(1, ['Ana', 'Ben'])[0]).toContain('Ben joins loose pieces');
    expect(challengeLines(1, ['Ana', 'Ben'])[0]).toContain('Ana places only lit pieces');
  });
});

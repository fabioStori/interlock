import { describe, expect, it } from 'vitest';
import { atScreen, CHALLENGES, challengeLines, type Challenge, type DuoAt } from '../src/core/duo';
import { lessonHtml, lessonsAt, newRules } from '../src/duo-lessons';

const at = (i: number, act: Challenge, o: { boss?: boolean; one?: boolean } = {}): DuoAt =>
  ({ i, act, challenges: atScreen(act, !!o.one), boss: !!o.boss, strength: o.boss ? 1 : 0.6 });
/** Acts of halves, relay and eyes over ten paintings, the bosses at 4, 7 and 10. */
const ACTS: Challenge[] = ['halves', 'relay', 'eyes'];
const plan = (one = false) => (j: number): DuoAt => {
  const act = j <= 3 ? 0 : j <= 6 ? 1 : 2;
  return at(j, ACTS[act]!, { boss: j === 3 || j === 6 || j === 9, one });
};

describe('lessons for two', () => {
  it('come with rules no earlier painting asked for, and with each boss', () => {
    expect(newRules(plan(), 0)).toEqual(['halves']);
    expect(newRules(plan(), 1)).toEqual([]);
    expect(newRules(plan(), 3)).toEqual(['boss']); // halves is known, The Corners Turn is new
    expect(newRules(plan(), 4)).toEqual(['relay']);
    expect(newRules(plan(), 7)).toEqual(['eyes']);
    expect(newRules(plan(true), 7)).toEqual(['reach', 'sweep']); // at one screen, Eyes becomes Reach and Varnishing
    expect(newRules(plan(true), 8)).toEqual([]);
    expect(lessonsAt(plan()(6))).toEqual(['relay', 'boss']);
  });

  it('show three steps for each rule and one for each boss, with a picture and the players by name', () => {
    for (const c of Object.keys(CHALLENGES) as Challenge[]) for (const boss of [false, true]) {
      const html = lessonHtml(c, at(4, c, { boss }), ['Ana', 'Ben']);
      expect(html.match(/<li>/g)).toHaveLength(3);
      expect(html.match(/<svg/g)).toHaveLength(3);
      const twist = lessonHtml('boss', at(6, c, { boss: true }), ['Ana', 'Ben']);
      expect(twist.match(/<li>/g)).toHaveLength(1);
      expect(twist.match(/<svg/g)).toHaveLength(1);
    }
    expect(lessonHtml('relay', at(1, 'relay'), ['Ana', 'Ben'])).toMatch(/Ben.*sorts/);
    expect(lessonHtml('relay', at(1, 'relay'), ['<b>', 'Ben'])).not.toContain('<b><');
    expect(lessonHtml('boss', at(3, 'halves', { boss: true }), ['Ana', 'Ben'])).toContain('The Corners Turn');
    expect(lessonHtml('boss', at(9, 'eyes', { boss: true, one: true }), ['Ana', 'Ben'], true)).toContain('The Dark Room');
  });

  it('keep the room lit for Eyes and Hands until its boss, and count the magpies as they come', () => {
    expect(lessonHtml('eyes', at(4, 'eyes'), ['Ana', 'Ben'])).not.toContain('dark');
    expect(lessonHtml('warden', at(4, 'warden'), ['Ana', 'Ben'])).toContain('Every 12 seconds');
    expect(lessonHtml('warden', at(6, 'warden', { boss: true }), ['Ana', 'Ben'])).toContain('Every 5 seconds');
  });

  it('name who does what in the rule lines', () => {
    expect(challengeLines(at(1, 'relay'), ['Ana', 'Ben'])[0]).toContain('Ben files loose pieces in the trays');
    expect(challengeLines(at(1, 'relay'), ['Ana', 'Ben'])[0]).toContain('Ana places only pieces from the trays');
    expect(challengeLines(at(6, 'relay', { boss: true }), ['Ana', 'Ben'])[0]).toContain('left, centre and right');
    expect(lessonHtml('relay', at(1, 'relay'), ['Ana', 'Ben'])).toContain('files each in its tray');
  });
});

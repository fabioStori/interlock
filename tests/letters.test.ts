import { describe, expect, it } from 'vitest';
import { answer, arrived, deliver, LETTERS, MOST_WAITING, open, readLetters, sealed, see, waiting, welcome, type Facts } from '../src/core/letters';
import { budget, sources } from '../src/core/paintbox';

const none: Facts = { restored: 0, hung: 0, gold: 0, won: 0, seen: [] };
const all: Facts = { restored: 5, hung: 50, gold: 9, won: 2, seen: ['plaque'] };

describe('the patron\'s letters', () => {
  it('reads what was kept, and nothing that cannot be', () => {
    expect(readLetters(null)).toEqual({ sent: 0, opened: [], answered: [], seen: [] });
    expect(readLetters({ sent: 99, opened: ['opens', 'opens', 3], answered: ['nope'], seen: ['plaque'] })).toEqual({ sent: LETTERS.length, opened: ['opens'], answered: [], seen: ['plaque'] });
    // a letter not come yet cannot be open or answered
    expect(readLetters({ sent: 1, opened: ['rooms'], answered: ['rooms'] })).toMatchObject({ opened: [], answered: [] });
  });

  it('the first comes when the museum opens, then one after each campaign, with at most two waiting', () => {
    let s = readLetters(null);
    expect(deliver(s)).toBe(s); // not before the museum has opened
    s = welcome(s);
    expect(arrived(s).map((l) => l.id)).toEqual(['opens']);
    expect(welcome(s)).toBe(s);
    s = deliver(s);
    expect(waiting(s)).toHaveLength(MOST_WAITING);
    expect(deliver(s)).toBe(s);
    expect(sealed(s)).toHaveLength(2);
  });

  it('a letter is answered once it is open and its request is met, for a paintbox point', () => {
    let s = welcome(readLetters(null));
    expect(answer(s, 'opens', all)).toBe(s); // still sealed
    s = open(s, 'opens');
    expect(answer(s, 'opens', none)).toBe(s); // not done yet
    s = answer(s, 'opens', all);
    expect(s.answered).toEqual(['opens']);
    expect(answer(s, 'opens', all)).toBe(s); // once
    expect(budget({ bosses: 0, hung: 0, gold: 0, letters: s.answered.length })).toBe(budget({ bosses: 0, hung: 0, gold: 0 }) + 1);
    expect(sources({ bosses: 0, hung: 0, gold: 0, letters: 1 })[3]).toMatchObject({ name: 'letters answered', points: 1, next: null });
  });

  it('every letter asks for something the game can check', () => {
    for (const l of LETTERS) { expect(l.done(none)).toBe(false); expect(l.done(all)).toBe(true); }
    expect(see(see(readLetters(null), 'plaque'), 'plaque').seen).toEqual(['plaque']);
  });

  it('all five come in turn, as letters are answered', () => {
    let s = welcome(readLetters(null));
    for (let i = 0; i < 10; i++) { for (const l of waiting(s)) s = answer(open(s, l.id), l.id, all); s = deliver(s); }
    expect(s.sent).toBe(LETTERS.length);
    expect(waiting(s)).toHaveLength(0);
  });
});

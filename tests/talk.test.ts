import { describe, expect, it } from 'vitest';
import { advance, at, calibrate, ended, GOOD, judge, levelFor, PERFECT, PHRASES, press, release, result, song, startTalk, TEMPI } from '../src/museum/talk';

const seeded = (seed = 7) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe('the gallery talk', () => {
  it('writes a tune with its notes on the beat, in phrases, busier at higher levels', () => {
    const counts = ([0, 1, 2] as const).map((l) => {
      const s = song(l, seeded(3));
      expect(s.bpm).toBe(TEMPI[l]);
      for (const n of s.notes) {
        expect(n.beat * 2).toBe(Math.round(n.beat * 2)); // on a beat or halfway
        expect(n.phrase).toBe(Math.floor(n.beat / 8));
        // every note to hit is heard in the tune
        expect(s.tune.some((p) => !p.bass && p.beat === n.beat)).toBe(true);
      }
      expect(new Set(s.notes.map((n) => n.phrase)).size).toBe(PHRASES);
      expect(s.notes.filter((n) => n.hold > 0)).toHaveLength(PHRASES);
      return s.notes.length;
    });
    expect(counts[0]).toBeLessThan(counts[1]!);
    expect(counts[1]).toBeLessThan(counts[2]!);
    // a talk lasts under a minute, and a slower one is longer
    const s = song(0, seeded(1));
    expect((s.beats + 2) * 60 / s.bpm).toBeLessThan(60);
    expect(song(0, seeded(1), false, true).bpm).toBeLessThan(s.bpm);
    expect(song(1, seeded(2), true).notes.every((n) => n.lane === 0)).toBe(true);
    expect(new Set(song(1, seeded(2)).notes.map((n) => n.lane)).size).toBe(2);
  });

  it('judges a hit by how near the beat it is', () => {
    expect(judge(0)).toBe('perfect');
    expect(judge(-PERFECT)).toBe('perfect');
    expect(judge(PERFECT + 0.01)).toBe('good');
    expect(judge(-GOOD)).toBe('good');
    expect(judge(GOOD + 0.01)).toBeNull();
  });

  it('plays a perfect talk: every note hit, every phrase lights a detail, and the crowd grows', () => {
    const s = song(1, seeded(5)), t = startTalk(s, 4, true);
    let joined = 0;
    for (const [i, n] of s.notes.entries()) {
      for (const e of advance(t, at(t, n) - 0.01)) if (e.kind === 'miss') throw new Error(`missed ${i}`);
      for (const e of press(t, n.lane, at(t, n) + 0.01)) if (e.kind === 'join') joined++;
      if (n.hold) release(t, n.lane, at(t, n) + n.hold * t.spb);
    }
    advance(t, (s.beats + 2) * t.spb);
    expect(ended(t, (s.beats + 2) * t.spb)).toBe(true);
    const r = result(t);
    expect(r).toMatchObject({ perfect: s.notes.length, good: 0, miss: 0, lit: PHRASES, best: s.notes.length });
    expect(joined).toBeGreaterThan(0);
    expect(r.listeners).toBe(4 + joined);
    expect(r.given).toBeGreaterThan(r.listeners);
  });

  it('lets listeners wander off when the notes are missed, but the talk goes on to the end', () => {
    const s = song(0, seeded(9)), t = startTalk(s, 5, true);
    for (let now = 0; now < (s.beats + 2) * t.spb; now += 0.05) advance(t, now);
    const r = result(t);
    expect(r.miss).toBe(s.notes.length);
    expect(r.lit).toBe(0);
    expect(r.listeners).toBeLessThan(5);
    expect(t.interest).toBe(0);
  });

  it('gives a held note only when kept to its end, and nothing in a rehearsal', () => {
    const s = song(0, seeded(4)), t = startTalk(s, 0, false), i = s.notes.findIndex((n) => n.hold > 0), n = s.notes[i]!;
    press(t, n.lane, at(t, n));
    expect(t.holding[n.lane]).toBe(i);
    release(t, n.lane, at(t, n) + 0.1);
    expect(t.grades[i]).toBe('good');
    expect(result(t).given).toBe(0);
    // a press far from any note does nothing
    expect(press(t, 0, -5)).toEqual([]);
  });

  it('livens up as more paintings have their details found, and reads the timing from taps along', () => {
    expect([0, 2, 3, 7, 8, 20].map(levelFor)).toEqual([0, 0, 1, 1, 2, 2]);
    expect(calibrate([])).toBe(0);
    expect(calibrate([0.05, 0.06, 0.5, 0.04, 0.055])).toBe(0.055);
    expect(calibrate([0.9, 0.8, 0.7])).toBe(0.25);
  });
});

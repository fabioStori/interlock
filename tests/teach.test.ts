// The tutorial is learned by playing, in any order, and never waits for a button. A bot plays each of its paintings over
// many seeds, never pressing Show me, and must always reach the end; and the coach never speaks of what isn't on screen.
import { describe, expect, it } from 'vitest';
import { Round, type GameEvent } from '../src/core/round';
import { bossOf, gentle } from '../src/core/items';
import { Lessons, LESSONS, MARKS, PATIENCE, TITLES, blocks, line, marked, need, nudge, partners, words, type LessonId, type Seen } from '../src/core/teach';
import { ACT_BOSS, ACT_STRENGTH, PARTS } from '../src/tutorial';
import type { Cluster } from '../src/core/clusters';

/** A tiny seeded random. */
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };

function round(part: number, seed: number): Round {
  const p = PARTS[part]!, crows = bossOf(ACT_BOSS)!;
  const r = new Round({
    board: { rows: p.rows, cols: p.cols, seed }, time: p.time || 60, target: p.target, curios: [], boss: null, memo: {},
    ...(part === 2 ? { rules: gentle(crows, ACT_STRENGTH), by: crows.by } : {}), ...(part === 0 ? { start: { strokeEvery: 100 } } : {}),
  });
  r.running = true;
  return r;
}
const drop = (r: Round, c: Cluster, x: number, y: number): GameEvent[] => { r.table.move(c, x, y); return r.drop(c); };

interface Outcome { done: boolean; timeUp: boolean; moves: number; redeals: number }
/**
 * Plays one painting of the tutorial as a player would, now on the step, now anywhere: places, joins, parks, wrong drops,
 * pauses. What the coach does for the table (a mark, a new board, the next board after a finished painting) is done
 * here too. Show me is never pressed.
 */
function play(part: number, seed: number, careful: number): Outcome {
  const rand = rng(seed), pick = <T>(xs: readonly T[]): T | undefined => xs[Math.floor(rand() * xs.length)];
  const p = PARTS[part]!, L = new Lessons(part);
  let r = round(part, seed), supplies = part === 2 ? 1 : 0, redeals = 0, boards = 1;
  const redeal = () => { redeals++; r.loadBoard({ rows: p.rows, cols: p.cols, seed: seed * 31 + boards++ }); r.running = true; };
  for (let moves = 0; moves < 600; moves++) {
    L.look(r, supplies);
    if (L.done) return { done: true, timeUp: false, moves, redeals };
    if (r.over) return { done: false, timeUp: true, moves, redeals };
    const id = L.id!, needs = need(r, id, supplies);
    if (needs === 'mark' && !r.grant(MARKS[id]![0]!)) redeal();
    else if (needs === 'board' || (needs === 'wait' && r.complete)) redeal();
    const loose = r.loose(), events: GameEvent[] = [];
    const home = (c: Cluster | undefined) => { if (c) events.push(...drop(r, c, 0, 0)); };
    const join = (c: Cluster | undefined, within?: ReadonlySet<number>) => { const to = c && pick(partners(r, c, within)); if (c && to) events.push(...drop(r, c, to.x, to.y)); };
    if (rand() < careful) { // the step, as the coach shows it
      const kinds = MARKS[id];
      if (id === 'supply') { const e = r.use('knife'); if (e) { supplies = 0; L.used(); events.push(...e); } }
      else if (kinds) home(marked(r, kinds) ?? undefined);
      else if (id === 'join') join(pick(loose.filter((c) => partners(r, c).length)));
      else if (id === 'palette') { const j = loose.find((c) => c.members.length > 1); if (j) home(j); else join(pick(loose.filter((c) => partners(r, c).length))); }
      else if (id === 'block') { const b = blocks(r)[0]; if (b?.length === 1) home(b[0]); else if (b) join(pick(b), new Set(b.flatMap((c) => c.members))); }
      else home(pick(loose));
    } else { // anything at all
      const c = pick(loose), what = rand();
      if (!c) { /* nothing loose */ }
      else if (what < 0.25) home(c);
      else if (what < 0.45) join(c);
      else if (what < 0.6) events.push(...drop(r, c, -1 - rand() * 2, rand() * 2)); // parked, or dropped in a wrong place
      else if (what < 0.75) events.push(...drop(r, c, Math.floor(rand() * 3) - 1, Math.floor(rand() * 3) - 1)); // a near miss
      else if (what < 0.8 && supplies) { const e = r.use('knife'); if (e) { supplies = 0; L.used(); events.push(...e); } }
    }
    if (!p.time) r.clock = 1000; // no clock: the game sets it to 1 every frame
    events.push(...r.tick(rand() < 0.1 ? 5 : 0.4)); // now and then a long think
    L.see(events);
    if (events.some((e) => e.type === 'painting') && !L.done) redeal(); // the tutorial's paintings never run out
  }
  return { done: false, timeUp: false, moves: 600, redeals };
}

describe('the tutorial bot', () => {
  for (const [part, careful] of [[0, 0.5], [0, 0.15], [1, 0.5], [1, 0.2], [2, 0.5], [2, 0.2]] as const) {
    it(`finishes painting ${part + 1} on every seed, playing ${careful >= 0.5 ? 'half on the step' : 'mostly anywhere'}`, () => {
      const stuck: string[] = [];
      let finished = 0;
      for (let seed = 1; seed <= 220; seed++) {
        const o = play(part, seed, careful);
        if (o.done) finished++;
        else if (!(part === 2 && o.timeUp)) stuck.push(`seed ${seed}: ${o.moves} moves`); // the third painting's clock may run out: Try again
      }
      expect(stuck).toEqual([]);
      expect(finished, 'most players finish').toBeGreaterThan(careful >= 0.5 ? 200 : 150);
    });
  }
});

describe('lessons', () => {
  it('learns in any order: placing joined pieces first teaches the join and the palette too', () => {
    const L = new Lessons(0);
    L.see([{ type: 'slam', size: 2, chips: 40, mult: 2, gained: 80, grade: '', blasts: [] } as unknown as GameEvent]);
    expect([...L.known].sort()).toEqual(['join', 'palette', 'place']);
    expect(L.id).toBe('quick');
  });
  it('lets a slow hand past the quick step', () => {
    const L = new Lessons(0);
    for (const id of ['place', 'join', 'palette'] as LessonId[]) L.known.add(id);
    for (let i = 0; i < PATIENCE; i++) L.see([{ type: 'join', grade: '' } as unknown as GameEvent]);
    expect(L.known.has('quick')).toBe(true);
  });
  it('finishes the painting during any step without waiting', () => {
    for (const id of LESSONS[0]!) {
      const L = new Lessons(0);
      for (const k of LESSONS[0]!) { if (k === id) break; L.known.add(k); }
      L.see([{ type: 'painting', bonus: 0, flawless: true }]);
      expect(L.known.has('finish')).toBe(true);
    }
  });
  it('the goal of the third painting ends it, even before a supply is used', () => {
    const L = new Lessons(2);
    L.see([{ type: 'target' }]);
    expect(L.done).toBe(true);
  });
  it('with no supply held there is nothing to learn about supplies', () => {
    const L = new Lessons(2);
    L.look(round(2, 1), 0);
    expect(L.id).toBe('goal');
  });
});

describe('what the coach says', () => {
  const ids = Object.keys(TITLES) as LessonId[];
  const all: Seen[] = [];
  for (const outline of [false, true]) for (const joined of [false, true]) for (const desktop of [false, true]) all.push({ outline, joined, desktop, target: 1000 });

  it('one line a step, 12 words at most, with a word in bold', () => {
    for (const id of ids) for (const s of all) {
      const l = line(id, s);
      expect(words(l), `${id}: ${l}`).toBeLessThanOrEqual(12);
      expect(l).toMatch(/<b>[^<]+<\/b>/);
    }
  });
  it('never names an outline or a glow while none is drawn', () => {
    for (const id of ids) for (const s of all.filter((x) => !x.outline)) expect(line(id, s), id).not.toMatch(/outline|glow/i);
    for (const n of ['miss', 'park', 'mark', 'crow', 'early'] as const) {
      const said = nudge(n, { outline: false });
      if (said) expect(said, n).not.toMatch(/outline|glow/i);
    }
  });
  it('nudges are short too', () => {
    for (const n of ['miss', 'park', 'mark', 'crow', 'early'] as const) for (const outline of [false, true]) {
      const said = nudge(n, { outline });
      if (said) expect(words(said), said).toBeLessThanOrEqual(12);
    }
  });
  it('uses no words from cards games', () => {
    for (const id of ids) for (const s of all) expect(line(id, s)).not.toMatch(/\b(chips?|pot|hand|deck|poker|bet)\b/i);
  });
});

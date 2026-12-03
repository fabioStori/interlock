import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Campaign, STANDARD, type Art, type Canvas } from '../src/core/campaign';
import { makeCut } from '../src/core/cut';
import { CHAIN_CAP, curio } from '../src/core/items';
import { makeLayout, shapeLayout, type Layout, type Shape } from '../src/core/layout';
import { markedPieces } from '../src/core/marks';
import { Round, SECOND_POINTS, type GameEvent, type RoundSpec } from '../src/core/round';
import { connected, fittedSections, outsideIn, sizes } from '../src/core/sections';
import { LOOK_ORDER, unlocked } from '../src/view/looks';

const art = JSON.parse(readFileSync('public/puzzles/puzzles.json', 'utf8')) as Art[];
const SHAPES: Exclude<Shape, 'rect'>[] = ['frame', 'cross', 'steps'];
const boards: [string, Layout][] = [['rect', makeLayout(5, 7)], ['boss', makeLayout(7, 10)], ...SHAPES.flatMap((s): [string, Layout][] => [[s, shapeLayout(s)], [`${s} large`, shapeLayout(s, true)]])];
const noise = (n: number, seed: number) => Array.from({ length: n }, (_, p) => (Math.imul(p + 7, 2654435761 ^ (seed * 977)) >>> 8) & 0xffffff);
const kind = <T extends GameEvent['type']>(events: GameEvent[], type: T) => events.find((e) => e.type === type) as Extract<GameEvent, { type: T }> | undefined;

describe.each(boards)('the %s board', (_name, layout) => {
  it('is in one piece, and every place can be reached', () => {
    expect(connected(layout, layout.cells)).toBe(true);
    for (const p of layout.cells) expect(layout.inside((p % layout.cols) + 0.5, Math.floor(p / layout.cols) + 0.5)).toBe(p);
    for (const p of layout.cells) for (const q of layout.neighbours(p)) expect(layout.neighbours(q)).toContain(p);
  });

  it.each([1, 2, 3, 4, 5])('splits into three connected sections, seed %i', (seed) => {
    const parts = fittedSections(layout, noise(layout.rows * layout.cols, seed), seed, 120);
    expect(parts.map((p) => p.length)).toEqual(sizes(layout.cells.length));
    expect([...parts.flat()].sort((a, b) => a - b)).toEqual([...layout.cells]);
    for (const p of parts) expect(connected(layout, p)).toBe(true);
  });

  it.each([1, 2, 3, 4, 5])('can be solved piece by piece, seed %i', (seed) => {
    const r = new Round({ board: { rows: layout.rows, cols: layout.cols, seed, families: noise(layout.rows * layout.cols, seed).map((c) => c % 5), layout }, time: 1e6, target: 1e12, curios: [], boss: null, memo: {} });
    r.running = true;
    let steps = 0;
    while (!r.complete && steps++ < 200) {
      const c = r.loose()[0]!;
      r.table.move(c, 0.1, 0);
      expect(kind(r.drop(c), 'slam')).toBeTruthy();
    }
    expect(r.complete).toBe(true);
    expect(r.mistakes).toBe(0);
  });
});

it('splits a board from the outside in', () => {
  const l = makeLayout(6, 8), parts = outsideIn(l);
  expect(parts.map((p) => p.length)).toEqual([12, 12, 24]);
  for (const p of parts) expect(connected(l, p)).toBe(true);
});

it('cuts straight edges around a hole', () => {
  const l = shapeLayout('frame'), hole = l.cols * 2 + 2;
  expect(l.has(hole)).toBe(false);
  expect(l.edges(hole - 1)[1]).toBe(true);
  expect(makeCut(6, 6, 3, l).polygons.length).toBe(36);
});

describe('levels', () => {
  const make = (over: Partial<RoundSpec> = {}) => {
    const l = makeLayout(3, 4), cells = [[0, 1, 4, 5], [2, 3, 6, 7], [8, 9, 10, 11]];
    const r = new Round({ board: { rows: 3, cols: 4, seed: 5, families: l.cells.map((p) => p % 5) }, time: 0, target: 1e9, curios: [], boss: null, memo: {}, levels: cells.map((c, i) => ({ cells: c, time: 40, ...(i < 2 ? { pace: 100 } : {}) })), ...over });
    r.running = true;
    return r;
  };
  const place = (r: Round, p: number, x = 0.1, y = 0) => { const c = r.table.clusterOf(p); r.table.move(c, x, y); return r.drop(c); };
  const clear = (r: Round) => { let out: GameEvent[] = []; while (!r.between && !r.over) out = place(r, r.loose()[0]!.members[0]!); return out; };

  it('deals only the section in play', () => {
    const r = make();
    expect(r.loose().flatMap((c) => c.members).sort((a, b) => a - b)).toEqual([0, 1, 4, 5]);
    expect(r.waiting.size).toBe(8);
  });

  it('carries score and chain on, pays seconds and marks the pace', () => {
    const r = make();
    const e = kind(clear(r), 'level')!;
    expect(e).toMatchObject({ index: 0, last: false, missing: 0, seconds: 40, paid: 40 * SECOND_POINTS, pace: true, flawless: true });
    const { score, combo } = r;
    r.nextLevel();
    expect(r.level).toBe(1);
    expect([r.score, r.combo, r.clock]).toEqual([score, combo, 40]);
    expect(r.loose().flatMap((c) => c.members).sort((a, b) => a - b)).toEqual([2, 3, 6, 7]);
  });

  it('patches what is missing when the clock runs out', () => {
    const r = make();
    place(r, 0);
    const e = kind(r.tick(60), 'level')!;
    expect(e).toMatchObject({ missing: 3, bonus: 0, paid: 0 });
    expect(r.over).toBe(false);
    expect(kind(r.patch(), 'patch')!.pieces.sort((a, b) => a - b)).toEqual([1, 4, 5]);
    expect(r.patched.length).toBe(3);
    expect(r.patch()).toEqual([]);
    r.nextLevel();
    clear(r); r.nextLevel();
    const last = clear(r);
    expect(kind(last, 'level')!.last).toBe(true);
    expect(kind(last, 'end')).toBeTruthy();
    expect(r.over).toBe(true);
  });

  it('sends a piece back, unpunished, from a part that is not in play', () => {
    const r = make(), out = place(r, 0, 2, 0);
    expect(kind(out, 'back')).toBeTruthy();
    expect(r.mistakes).toBe(0);
    expect(kind(place(r, 0, 1, 0), 'mistake')).toBeTruthy();
  });

  it('caps the chain on the last level only', () => {
    const r = make({ chainCap: CHAIN_CAP });
    r.combo = 10;
    expect(r.mult).toBe(6);
    clear(r); r.nextLevel(); clear(r); r.nextLevel();
    r.combo = 10;
    expect(r.mult).toBe(1 + CHAIN_CAP * 0.5);
  });

  it('is picked up again at the start of a level', () => {
    const r = make();
    place(r, 0); r.tick(60); r.patch(); r.nextLevel();
    const again = make({ resume: structuredClone(r.resumePoint()) });
    expect([again.level, again.score, again.combo, again.patched]).toEqual([r.level, r.score, r.combo, r.patched]);
    expect(again.loose().flatMap((c) => c.members).sort((a, b) => a - b)).toEqual([2, 3, 6, 7]);
  });

  it('cannot be cashed in', () => {
    const r = make({ target: 1 });
    expect(kind(place(r, 0), 'target')).toBeTruthy();
    expect(r.cashIn()).toEqual([]);
  });

  it('gives the same time to every level from Spare Minute', () => {
    const r = make({ curios: ['clock'] });
    expect(r.clock).toBe(52);
    clear(r); r.nextLevel();
    expect(r.clock).toBe(52);
  });
});

describe('a campaign', () => {
  const colors = (c: Campaign, x: Canvas) => noise(c.layout(x).rows * c.layout(x).cols, 3);
  const board = (c: Campaign, x: Canvas) => new Round({ board: { rows: c.layout(x).rows, cols: c.layout(x).cols, seed: c.boardSeed, families: colors(c, x).map((k) => k % 5), layout: c.layout(x), marks: c.marks(x) }, time: 0, target: x.goal, curios: c.run.curios, boss: c.boss()?.id ?? null, memo: c.run.memo, levels: c.levels(x, colors(c, x)), ...(c.chainCap === undefined ? {} : { chainCap: c.chainCap }) });
  /** Plays one painting by hand-feeding a score. */
  const play = (c: Campaign, met: boolean, pick = 0) => {
    const x = c.choices()[pick]!;
    c.choose(x);
    const r = board(c, x);
    r.score = met ? x.goal : 0;
    r.targetHit = met;
    return c.finish(r);
  };

  it('has ten paintings and three bosses, the last one biggest', () => {
    expect(STANDARD.length).toBe(10);
    expect(STANDARD.filter((p) => p.boss).length).toBe(3);
    expect(STANDARD[9]).toMatchObject({ rows: 7, cols: 10, boss: true });
  });

  it.each([1, 2, 3, 4, 5, 6])('never repeats a painting and can be won, seed %i', (seed) => {
    const c = new Campaign(seed, art);
    const seen = new Set<number>(), bosses = new Set<string>();
    let special = 0;
    for (let i = 0; i < 10; i++) {
      const pair = c.choices();
      expect(c.choices()).toEqual(pair);
      expect(pair[0].art).not.toBe(pair[1].art);
      for (const x of pair) {
        expect(seen.has(x.art)).toBe(false);
        const l = c.layout(x), levels = c.levels(x, colors(c, x));
        expect(levels.flatMap((v) => v.cells).length).toBe(l.cells.length);
        expect(levels.map((v) => v.cells.length)).toEqual(c.levelSizes(x));
        if (x.special) special++;
      }
      if (c.boss()) bosses.add(c.boss()!.id);
      const o = play(c, true, i % 2);
      seen.add(art.findIndex((a) => a.id === c.gallery[i]!.id));
      expect(o.met).toBe(true);
      if (i < 9) { expect(c.phase).toBe('shop'); c.leaveShop(); } else expect(o.won).toBe(true);
    }
    expect(seen.size).toBe(10);
    expect(bosses.size).toBe(3);
    expect(special).toBe(3);
    expect(c.phase).toBe('done');
  });

  it('covers two misses with spare canvases, then ends', () => {
    const c = new Campaign(3, art);
    expect(play(c, false)).toMatchObject({ spare: true, lost: false, reward: null });
    c.leaveShop();
    expect(play(c, false).spare).toBe(true);
    c.leaveShop();
    expect(play(c, false).lost).toBe(true);
    expect(c.phase).toBe('done');
  });

  it('ends when a boss is missed, spares or not', () => {
    const c = new Campaign(3, art);
    c.index = 3;
    expect(play(c, false)).toMatchObject({ spare: false, lost: true });
  });

  it('comes back from a save exactly as it was, in every phase', () => {
    const c = new Campaign(11, art);
    const same = () => { const s = JSON.parse(JSON.stringify(c.toJSON())), d = Campaign.fromJSON(s, art)!; expect(d.toJSON()).toEqual(c.toJSON()); return d; };
    expect(same().choices()).toEqual(c.choices());
    const x = c.choices()[1];
    c.choose(x);
    c.resume = { level: 1, score: 500, combo: 4, patched: [1], paces: 1, secondsLeft: 9, mistakes: 2 };
    expect(same().boardSeed).toBe(c.boardSeed);
    const r = board(c, x);
    r.targetHit = true;
    c.finish(r);
    c.run.coins = 50;
    const d = same();
    d.reroll(); c.reroll();
    expect(d.run.offers).toEqual(c.run.offers);
    d.leaveShop(); c.leaveShop();
    expect(d.choices()).toEqual(c.choices());
  });

  it('refuses a save it cannot read', () => {
    const s = new Campaign(1, art).toJSON();
    expect(Campaign.fromJSON(null, art)).toBe(null);
    expect(Campaign.fromJSON({ ...s, version: 2 } as never, art)).toBe(null);
    expect(Campaign.fromJSON({ ...s, curios: ['gone'] }, art)).toBe(null);
    expect(Campaign.fromJSON({ ...s, phase: 'level' }, art)).toBe(null);
    expect(Campaign.fromJSON({} as never, art)).toBe(null);
  });

  it('gives a free passive from a special canvas', () => {
    const c = new Campaign(2, art), seen: string[][] = [];
    for (let i = 0; i < 9 && !seen.length; i++) {
      const pair = c.choices(), at = pair.findIndex((x) => x.special), o = play(c, true, Math.max(0, at));
      if (o.reward?.kind === 'curios') seen.push(o.reward.ids); else c.leaveShop();
    }
    const id = seen[0]![0]!;
    expect(c.gift).toContain(id);
    expect(c.take(id)).toBe(true);
    expect(c.run.curios).toContain(id);
    expect(c.gift).toEqual([]);
  });
});

describe('marks', () => {
  it('cover only pieces that exist', () => {
    for (const a of art) for (const [, l] of boards) for (const s of ['face', 'tree'] as const) {
      const list = markedPieces(a.marks[s] ?? [], s, a.w, a.h, l);
      for (const p of list) expect(l.has(p)).toBe(true);
      expect(list.length).toBeLessThanOrEqual(l.cells.length * 0.45);
    }
  });
  it('feed the passives that count them', () => {
    const make = (curios: string[]) => { const r = new Round({ board: { rows: 2, cols: 2, seed: 1, families: [0, 1, 2, 3], marks: { face: [0, 1, 2, 3] } }, time: 60, target: 1e9, curios, boss: null, memo: {} }); const c = r.loose()[0]!; r.table.move(c, 0.1, 0); return kind(r.drop(c), 'slam')!; };
    expect(curio('portraitist').subject).toBe('face');
    expect(make(['portraitist']).mult).toBe(make([]).mult + 2);
  });
});

it('hands over one look for each boss until none is left', () => {
  expect(unlocked(0)).toEqual(['theatre']);
  expect(unlocked(4)).toEqual(LOOK_ORDER);
  expect(unlocked(5)).toEqual(LOOK_ORDER);
});

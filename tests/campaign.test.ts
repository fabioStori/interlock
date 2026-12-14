import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Campaign, drawRooms, STANDARD, type Art, type Canvas, type Save } from '../src/core/campaign';
import { exhibitionOpen, paintingsIn, themedWon } from '../src/core/collections';
import { MASTER_STEP, PRESETS, readRules, STEP_ADDS, stepName, stepOf, stepRules, STEPS, TOP_STEP } from '../src/core/difficulty';
import { ALL_BOSSES, BOARDS, boardLayout, boardName, customLevels, fromQuery, PLAIN, SPLITS, toQuery, type Custom } from '../src/core/custom';
import { guideHtml } from '../src/guide';
import { makeCut } from '../src/core/cut';
import { CHAIN_CAP, curio, ENCORES, THEMED } from '../src/core/items';
import { MASKS, makeLayout, shapeLayout, type Layout, type Shape } from '../src/core/layout';
import { markedPieces } from '../src/core/marks';
import { Round, SECOND_POINTS, type GameEvent, type RoundSpec } from '../src/core/round';
import { connected, fittedSections, islands, levelSizes, outsideIn } from '../src/core/sections';
import { EMPTY, allowed, budget, cost, readPack, sources } from '../src/core/paintbox';
import { firstMine, FRAMES, STEP_FRAMES, isMine, LOOK_ORDER, resolve, unlocked } from '../src/view/looks';

const art = JSON.parse(readFileSync('public/puzzles/puzzles.json', 'utf8')) as Art[];
const SHAPES = Object.keys(MASKS) as Exclude<Shape, 'rect'>[];
const boards: [string, Layout][] = [['rect', makeLayout(5, 7)], ['boss', makeLayout(7, 10)], ...SHAPES.flatMap((s): [string, Layout][] => [[s, shapeLayout(s)], [`${s} large`, shapeLayout(s, true)]])];
const noise = (n: number, seed: number) => Array.from({ length: n }, (_, p) => (Math.imul(p + 7, 2654435761 ^ (seed * 977)) >>> 8) & 0xffffff);
const kind = <T extends GameEvent['type']>(events: GameEvent[], type: T) => events.find((e) => e.type === type) as Extract<GameEvent, { type: T }> | undefined;

describe.each(boards)('the %s board', (_name, layout) => {
  it('is in one piece, and every place can be reached', () => {
    expect(islands(layout).length).toBe(_name.startsWith('triptych') ? 3 : 1);
    for (const p of layout.cells) expect(layout.inside((p % layout.cols) + 0.5, Math.floor(p / layout.cols) + 0.5)).toBe(p);
    for (const p of layout.cells) for (const q of layout.neighbours(p)) expect(layout.neighbours(q)).toContain(p);
  });

  it.each([1, 2, 3, 4, 5])('splits into three connected sections, seed %i', (seed) => {
    const parts = fittedSections(layout, noise(layout.rows * layout.cols, seed), seed, 120);
    expect(parts.map((p) => p.length)).toEqual(levelSizes(layout));
    expect([...parts.flat()].sort((a, b) => a - b)).toEqual([...layout.cells]);
    for (const p of parts) expect(connected(layout, p)).toBe(true);
  });

  it.each([1, 2, 3, 4, 5])('can be solved piece by piece, seed %i', (seed) => {
    const r = new Round({ board: { rows: layout.rows, cols: layout.cols, seed, layout }, time: 1e6, target: 1e12, curios: [], boss: null, memo: {} });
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
    const r = new Round({ board: { rows: 3, cols: 4, seed: 5, layout: l }, time: 0, target: 1e9, curios: [], boss: null, memo: {}, levels: cells.map((c, i) => ({ cells: c, time: 40, ...(i < 2 ? { pace: 100 } : {}) })), ...over });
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

  it('completes itself once the goal is reached', () => {
    const r = make({ target: 1, settle: true }), out = place(r, 0);
    expect(out.map((e) => e.type).slice(-3)).toEqual(['target', 'settled', 'end']);
    const e = kind(out, 'settled')!;
    expect(e).toMatchObject({ from: 0, bonus: 0, seconds: 40, paid: 40 * SECOND_POINTS });
    expect(e.pieces).toHaveLength(11);
    expect([r.over, r.targetHit, r.paces, r.secondsLeft, r.patched.length]).toEqual([true, true, 2, 120, 0]);
    expect(r.layout.cells.every((p) => r.table.clusterOf(p).locked)).toBe(true);
    expect([r.loose(), r.box, r.waiting.size, r.patch(), r.tick(9)]).toEqual([[], [], 0, [], []]);
  });

  it('completes itself when the bonus for a level or the seconds left reach the goal', () => {
    const probe = make(), e = (() => { let out: GameEvent[] = []; for (let i = 0; i < 4; i++) { if (i === 3) probe.score = 0; out = place(probe, [0, 1, 4, 5][i]!); } return kind(out, 'level')!; })(), last = probe.score - e.bonus - e.paid;
    for (const target of [last + e.bonus, last + e.bonus + e.paid]) {
      const r = make({ target, settle: true });
      for (const p of [0, 1, 4]) place(r, p);
      r.score = 0;
      r.targetHit = false;
      expect(r.over).toBe(false);
      const out = place(r, 5);
      expect(kind(out, 'level')).toBeUndefined();
      expect(kind(out, 'settled')).toMatchObject({ bonus: e.bonus, paid: e.paid });
      expect([r.score, r.over]).toEqual([last + e.bonus + e.paid, true]);
    }
  });

  it('keeps the pieces that were left grey when it completes itself', () => {
    const r = make({ target: 1e6, settle: true });
    place(r, 0); r.tick(60); r.patch(); r.nextLevel();
    r.score = 1e6;
    expect(kind(place(r, 2), 'settled')!.pieces).toHaveLength(7);
    expect(r.patched).toHaveLength(3);
  });

  it('completes itself without paying again when it is picked up after the goal', () => {
    const r = make({ target: 1, settle: true });
    place(r, 0);
    const again = make({ target: 1, settle: true, resume: structuredClone(r.resumePoint()) });
    expect(again.targetHit).toBe(true);
    const e = kind(again.settleUp(), 'settled')!;
    expect(e).toMatchObject({ paid: 0, from: -1 });
    expect([again.over, again.score, again.paces]).toEqual([true, r.score, r.paces]);
    expect(again.settleUp()).toEqual([]);
    expect(make({ settle: true }).settleUp()).toEqual([]);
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
  const board = (c: Campaign, x: Canvas) => new Round({ board: { rows: c.layout(x).rows, cols: c.layout(x).cols, seed: c.boardSeed, layout: c.layout(x), marks: c.marks(x) }, time: 0, target: x.goal, curios: c.run.curios, boss: c.boss()?.id ?? null, memo: c.run.memo, levels: c.levels(x, colors(c, x)), ...(c.chainCap === undefined ? {} : { chainCap: c.chainCap }) });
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
    expect(special).toBe(4);
    expect(c.phase).toBe('done');
  });

  it('ends at the first missed goal, with no prize and no shop', () => {
    const c = new Campaign(3, art);
    expect(play(c, true)).toMatchObject({ met: true, lost: false });
    c.leaveShop();
    expect(play(c, false)).toMatchObject({ met: false, lost: true, won: false, reward: null });
    expect(c.phase).toBe('done');
    expect(c.gallery.map((h) => h.met)).toEqual([true, false]);
  });

  it('ends at a missed boss too, and pays extra only for a beaten one', () => {
    const c = new Campaign(3, art);
    c.index = 6;
    expect(play(c, true).pay).toMatchObject({ base: 6, clean: 2 });
    const d = new Campaign(3, art);
    d.index = 3;
    const o = play(d, false);
    expect(o).toMatchObject({ lost: true });
    expect([o.pay.base, o.pay.clean]).toEqual([4, 0]);
  });

  it('is won on the last painting', () => {
    const c = new Campaign(3, art);
    c.index = 9;
    expect(play(c, true)).toMatchObject({ won: true, lost: false });
    expect(c.phase).toBe('done');
  });

  it('says when a supply won as a prize has no room', () => {
    for (let seed = 1; seed < 60; seed++) {
      const c = new Campaign(seed, art), pick = c.choices().findIndex((x) => x.reward.kind === 'booster');
      if (pick < 0) continue;
      const id = (c.choices()[pick]!.reward as { id: string }).id;
      c.run.boosters = ['knife', 'hourglass', 'ice', 'magnet', 'turps', 'clamp'].filter((x) => x !== id).slice(0, c.run.supplyRoom);
      const o = play(c, true, pick);
      expect([o.noRoom, c.run.boosters.length]).toEqual([true, c.run.supplyRoom]);
      return;
    }
    throw new Error('no supply prize found');
  });

  it('drops a save made during another go at the last painting, which spares used to buy', () => {
    const c = new Campaign(3, art);
    c.index = 9;
    const s = { ...c.toJSON(), tries: 1 };
    expect(Campaign.fromJSON(s, art)).toBeNull();
    expect(Campaign.fromJSON({ ...c.toJSON(), spares: 2, studies: ['pose'] } as Save, art)?.index).toBe(9);
  });

  it('starts gently: small boards, a first boss that is not hard, and no cap on its chain', () => {
    expect(STANDARD[0]!.rows * STANDARD[0]!.cols).toBe(24);
    for (let seed = 1; seed < 40; seed++) {
      const c = new Campaign(seed, art);
      expect(c.boss(3)!.hard).toBeFalsy();
      c.index = 3; expect(c.chainCap).toBeUndefined();
      c.index = 6; expect(c.chainCap).toBe(CHAIN_CAP);
    }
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
    expect(d.run.shelves).toEqual(c.run.shelves);
    for (const y of [c, d]) expect(y.open(c.run.shelves[0] ?? c.run.shelf!)).toBe(true);
    expect(d.run.offers).toEqual(c.run.offers);
    expect(same().run.shelf).toBe(c.run.shelf);
    d.leaveShop(); c.leaveShop();
    expect(d.choices()).toEqual(c.choices());
  });

  it('refuses a save it cannot read', () => {
    const s = new Campaign(1, art).toJSON();
    expect(Campaign.fromJSON(null, art)).toBe(null);
    expect(Campaign.fromJSON({ ...s, version: 2 } as never, art)).toBe(null);
    expect(Campaign.fromJSON({ ...s, phase: 'level' }, art)).toBe(null);
    expect(Campaign.fromJSON({} as never, art)).toBe(null);
  });

  it('opens an older save, without the cards that no longer exist', () => {
    const { shelves, shelf, ...old } = new Campaign(1, art).toJSON();
    const c = Campaign.fromJSON({ ...old, boosters: ['broom', 'ice'], curios: ['gone', 'glue'], offers: [{ kind: 'booster', id: 'broom', price: 3, sold: false }, { kind: 'curio', id: 'hot', price: 7, sold: false }], phase: 'shop' } as Save, art)!;
    expect([c.run.boosters, c.run.curios, c.run.offers.map((o) => o.id)]).toEqual([['ice'], ['glue'], ['hot']]);
    expect([shelves, shelf]).toEqual([[], null]);
    expect(c.nextIndex).toBe(1);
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

  it('never holds a tool twice: not from the prize and the shelf, nor from an older save', () => {
    const c = new Campaign(2, art);
    c.run.coins = 100;
    c.gift = ['colour-eye'];
    c.run.offers = [{ kind: 'curio', id: 'colour-eye', price: 7, sold: false }];
    expect(c.take('colour-eye')).toBe(true);
    expect(c.run.buy(c.run.offers[0]!)).toBe(false);
    expect(c.run.coins).toBe(100);
    c.gift = ['colour-eye'];
    expect(c.take('colour-eye')).toBe(false);
    expect(c.run.curios.filter((id) => id === 'colour-eye')).toHaveLength(1);
    const back = Campaign.fromJSON({ ...c.toJSON(), curios: ['colour-eye', 'glue', 'colour-eye'] }, art)!;
    expect(back.run.curios).toEqual(['colour-eye', 'glue']);
  });
});

describe('custom games', () => {
  const read = (q: string) => fromQuery(new URLSearchParams(q));
  it.each(BOARDS)('can be won on %s, however it is split', (board) => {
    const layout = boardLayout(board)!, colors = noise(layout.rows * layout.cols, 5);
    expect(boardName(board)).toContain(`${layout.cells.length} pieces`);
    for (const [split] of SPLITS) {
      const levels = customLevels({ ...PLAIN, board, split }, layout, colors, 5);
      expect(levels.length).toBe(split === '1' ? 1 : 3);
      expect(levels.flatMap((l) => l.cells).sort((a, b) => a - b)).toEqual([...layout.cells]);
      const r = new Round({ board: { rows: layout.rows, cols: layout.cols, seed: 5, layout }, time: 0, target: Infinity, curios: [], boss: null, memo: {}, levels });
      for (let i = 0; i < 200 && !r.over; i++) { if (r.between) r.nextLevel(); const c = r.loose()[0]!; r.table.move(c, 0.1, 0); r.drop(c); }
      expect([r.over, r.patched.length]).toEqual([true, 0]);
    }
  });
  it('splits every board an address can ask for', () => {
    for (let rows = 3; rows <= 8; rows++) for (let cols = 3; cols <= 10; cols++) for (const [split] of SPLITS) {
      const l = boardLayout(`${rows}x${cols}`)!, levels = customLevels({ ...PLAIN, split }, l, noise(rows * cols, 2), 2);
      expect(levels.flatMap((x) => x.cells).length).toBe(rows * cols);
      for (const x of levels) expect(x.cells.length).toBeGreaterThan(0);
    }
  });
  it('come back from their own address', () => {
    const full: Custom = { art: art[2]!.id, board: 'frame-large', split: 'outside', secs: 0, goal: 9000, boss: 'miser', cut: 'key', alike: 0, curios: ['glue', 'face-eye'], boosters: ['ice', 'ice', 'wand'], seed: 12 };
    for (const c of [PLAIN, full, ...ALL_BOSSES.map((b) => ({ ...PLAIN, boss: b.id }))]) expect(read(toQuery(c))).toEqual(c);
  });
  it('ignore what cannot be read', () => {
    expect(read('')).toEqual(PLAIN);
    expect(read('board=99x99&levels=7&secs=soon&goal=-4&boss=me&curios=gone,glue,glue&boosters=broom,ice&art=<b>&seed=x')).toEqual({ ...PLAIN, curios: ['glue'], boosters: ['ice'] });
    expect(read('board=2x4').board).toBe(PLAIN.board);
    expect(read('secs=1').secs).toBe(5);
    expect(read('curios=glue,hot,solo,encore,frame,corner').curios.length).toBe(5);
  });
});

it('the guide has a page for each mode, and the hacks come last', () => {
  const html = guideHtml(art), pages = [...html.matchAll(/data-page="(\w+)"/g)].map((m) => m[1]);
  expect(pages).toEqual(['basics', 'campaign', 'arcade', 'custom', 'duo', 'items', 'controls', 'hacks']);
  expect(html).toContain('Sorted by Place');
  for (const p of STANDARD) expect(html).toContain(p.goal.toLocaleString('en'));
  for (const b of BOARDS.filter((x) => !/\d/.test(x))) expect(html).toContain(`<code>${b}</code>`);
  expect(html).not.toMatch(/broom|undefined|NaN/i);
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
    const make = (curios: string[]) => { const r = new Round({ board: { rows: 2, cols: 2, seed: 1, marks: { face: [0, 1, 2, 3] } }, time: 60, target: 1e9, curios, boss: null, memo: {} }); const c = r.loose()[0]!; r.table.move(c, 0.1, 0); return kind(r.drop(c), 'slam')!; };
    expect(curio('portraitist').subject).toBe('face');
    expect(make(['portraitist']).mult).toBe(make([]).mult + 2);
  });
});

it('hands over one look for each boss until none is left', () => {
  expect(unlocked(0)).toEqual(['monet']);
  expect(unlocked(4)).toEqual(LOOK_ORDER.slice(0, 5));
  expect(unlocked(5)).toEqual(LOOK_ORDER);
  expect(unlocked(9)).toEqual(LOOK_ORDER);
});

it('keeps a look of your own only when it is whole, and dresses it in its frame', () => {
  expect(isMine(firstMine())).toBe(true);
  expect(isMine({ ...firstMine(), colors: ['#000000'] })).toBe(false);
  expect(isMine({ ...firstMine(), brush: 'theatre' })).toBe(false);
  expect(isMine({ ...firstMine(), frame: 'plastic' })).toBe(false);
  const r = resolve('mine', { ...firstMine(), brush: 'vermeer', frame: 'ebony', seed: 12 });
  expect([r.look.id, r.seed]).toEqual(['vermeer', 12]);
  expect(r.table.frame).toEqual(FRAMES.ebony.rings);
  expect(resolve('mine', { ...firstMine(), frame: 'own' }).table).toBe(resolve('monet', null).table);
  expect(resolve('mine', null).look.id).toBe('monet');
});

describe('the paintbox', () => {
  const owned = ['glue', 'hot'];
  it('packs what the points allow', () => {
    expect(allowed(EMPTY, [], 5)).toBe(true);
    expect(allowed({ ...EMPTY, curios: ['glue'] }, owned, 5)).toBe(true); // 5 of 5
    expect(allowed({ ...EMPTY, curios: ['hot'] }, owned, 5)).toBe(false); // 7 of 5
    expect(allowed({ ...EMPTY, curios: ['hot'] }, owned, 7)).toBe(true); // 7 of 7
    expect(allowed({ ...EMPTY, curios: ['solo'] }, owned, 20)).toBe(false); // not owned
    expect(allowed({ ...EMPTY, boosters: ['ice', 'ice'] }, owned, 20)).toBe(false);
  });
  it('grows with bosses, paintings hung and paintings in gold, up to 30', () => {
    expect(budget({ bosses: 0, hung: 0, gold: 0 })).toBe(5);
    expect(budget({ bosses: 3, hung: 12, gold: 5 })).toBe(5 + 3 + 2 + 1);
    expect(budget({ bosses: 40, hung: 0, gold: 0 })).toBe(5 + 12); // bosses count up to 12
    expect(budget({ bosses: 99, hung: 999, gold: 999 })).toBe(30);
    const [boss, hung, gold] = sources({ bosses: 3, hung: 12, gold: 5 });
    expect([boss!.next, hung!.next, gold!.next]).toEqual([1, 3, 5]);
    expect(sources({ bosses: 12, hung: 0, gold: 0 })[0]!.next).toBeNull();
  });
  it('polishes a packed tool for 5 points, then 8 more, within the highest level', () => {
    expect(cost({ ...EMPTY, curios: ['glue'], polish: { glue: 3 } })).toBe(5 + 5 + 8);
    expect(cost({ ...EMPTY, curios: ['edge-eye'], polish: { 'edge-eye': 3 } })).toBe(7 + 7 + 10); // the Eyes polish dearer
    expect(allowed({ ...EMPTY, curios: ['glue'], polish: { glue: 3 } }, owned, 18)).toBe(true);
    expect(allowed({ ...EMPTY, curios: ['glue'], polish: { glue: 3 } }, owned, 17)).toBe(false);
    expect(allowed({ ...EMPTY, curios: ['glue'], polish: { glue: 3 } }, owned, 30, 5, 2)).toBe(false); // Old Master stops at 2
    expect(allowed({ ...EMPTY, curios: ['glue'], polish: { hot: 2 } }, owned, 30)).toBe(false); // not packed
    const c = new Campaign(3, art, { ...EMPTY, curios: ['glue'], polish: { glue: 3 } }, PRESETS.master);
    expect(c.run.polish).toEqual({ glue: 2 });
  });
  it('is read back only if it still fits', () => {
    const p = { curios: ['glue'], boosters: [], coins: 0, polish: { glue: 2 } };
    expect(readPack(p, owned, 10)).toEqual(p);
    expect(readPack(p, owned, 9)).toEqual(EMPTY);
    expect(readPack(p, [], 10)).toEqual(EMPTY);
    expect(readPack({ ...p, polish: { glue: 3 } }, owned, 30, 5, 2)).toEqual(p); // brought down to the highest level
    for (const x of [null, 3, {}, { curios: 'glue', coins: 'x' }, { coins: -1 }, { coins: 1e9 }]) expect(readPack(x, owned, 5)).toEqual(EMPTY);
  });
  it('packs supplies up to the room for them, in place of the two that come along', () => {
    const four = { ...EMPTY, boosters: ['ice', 'magnet', 'turps', 'clamp'] };
    expect(allowed(four, owned, 30, 5, 3, PRESETS.sunday.supplies)).toBe(true);
    expect(allowed(four, owned, 30, 5, 3, PRESETS.studio.supplies)).toBe(false);
    expect(allowed({ ...EMPTY, boosters: ['ice', 'ice'] }, owned, 30, 5, 3, 4)).toBe(false); // one of each
    expect(allowed(four, owned, 10, 5, 3, 4)).toBe(false); // 11 points
    expect(new Campaign(3, art, four, PRESETS.sunday).run.boosters).toEqual(four.boosters);
    expect(new Campaign(3, art, { ...EMPTY, boosters: ['ice'] }, PRESETS.studio).run.boosters).toEqual(['knife', 'hourglass', 'ice']);
    expect(new Campaign(3, art, { ...EMPTY, boosters: ['ice', 'magnet'] }, PRESETS.studio).run.boosters).toEqual(['knife', 'ice', 'magnet']);
  });
  it('packs the Palette Knife a level higher than the one every campaign starts with, and keeps supply levels in a save', () => {
    const c = new Campaign(3, art, { ...EMPTY, boosters: ['knife', 'ice'] }, PRESETS.studio);
    expect([c.run.boosters, c.run.grade('knife'), c.run.grade('ice'), c.run.grade('hourglass')]).toEqual([['knife', 'hourglass', 'ice'], 2, 1, 1]);
    c.run.gain('ice');
    c.run.gain('ice');
    const back = Campaign.fromJSON(JSON.parse(JSON.stringify(c.toJSON())), art)!;
    expect([back.run.boosters, back.run.strength]).toEqual([['knife', 'hourglass', 'ice'], { knife: 2, ice: 3 }]);
    // an older save with the same supply twice holds it once, a level higher
    const old = Campaign.fromJSON({ ...JSON.parse(JSON.stringify(c.toJSON())), boosters: ['turps', 'turps', 'clamp'], strength: undefined }, art)!;
    expect([old.run.boosters, old.run.strength]).toEqual([['turps', 'clamp'], { turps: 2 }]);
  });
});

describe('the Exhibition', () => {
  const won = ['all', 'monet', 'vangogh', 'japan', 'water', 'blue'];
  it('opens with campaigns won in 5 collections, the whole gallery not counting', () => {
    expect(exhibitionOpen(won)).toBe(true);
    expect(exhibitionOpen(won.slice(0, 5))).toBe(false);
    expect(themedWon(['all', 'exhibition', 'red'])).toEqual(['red']);
  });
  it('draws three different collections won, one per act, with bosses that grow and paintings only from them', () => {
    for (let seed = 1; seed < 40; seed++) {
      const rooms = drawRooms(won, seed, art);
      expect(new Set(rooms).size).toBe(3);
      expect(rooms.every((id) => won.includes(id) && id !== 'all')).toBe(true);
      const c = new Campaign(seed, art, undefined, undefined, 'exhibition');
      c.useRooms(rooms);
      expect([3, 6, 9].map((i) => c.boss(i)!.tier)).toEqual([1, 2, 3]);
      const mine = new Set(rooms.flatMap((id) => paintingsIn(id, art)));
      expect(c.deck.every((i) => mine.has(i))).toBe(true);
    }
  });
  it('keeps its collections and bosses through a save', () => {
    const c = new Campaign(3, art, undefined, undefined, 'exhibition');
    c.useRooms(drawRooms(won, 3, art));
    const back = Campaign.fromJSON(JSON.parse(JSON.stringify(c.toJSON())), art)!;
    expect(back.rooms).toEqual(c.rooms);
    expect([3, 6, 9].map((i) => back.boss(i)!.id)).toEqual([3, 6, 9].map((i) => c.boss(i)!.id));
    expect(back.deck).toEqual(c.deck);
  });
});

describe('the ladder', () => {
  it('each step keeps every rule of the step below and makes one thing harder', () => {
    expect(STEP_ADDS.length).toBe(TOP_STEP);
    expect(stepRules(0)).toEqual(PRESETS.studio);
    for (let n = 1; n <= TOP_STEP; n++) {
      const was = stepRules(n - 1), now = stepRules(n);
      expect(JSON.stringify(now), String(n)).not.toBe(JSON.stringify(was));
      for (const k of Object.keys(STEPS) as (keyof typeof STEPS)[]) {
        if (['goal', 'encore', 'price', 'early', 'whole'].includes(k)) expect(now[k], `${n} ${k}`).toBeGreaterThanOrEqual(was[k]);
        else expect(now[k], `${n} ${k}`).toBeLessThanOrEqual(was[k]);
      }
    }
  });
  it('every step has its frame, each wider than the one below', () => {
    expect(STEP_FRAMES.length).toBe(TOP_STEP);
    for (let i = 1; i < STEP_FRAMES.length; i++) expect(STEP_FRAMES[i]!.rings[0]![0]).toBeGreaterThan(STEP_FRAMES[i - 1]!.rings[0]![0]);
  });
  it('step 4 is the Old Master, and old campaigns find their step', () => {
    expect(stepRules(MASTER_STEP)).toMatchObject({ goal: PRESETS.master.goal, clock: PRESETS.master.clock, alike: 0, encore: 1 });
    expect(stepName(MASTER_STEP)).toBe('Step 4 · Old Master');
    expect(stepName(0)).toBe('Step 0 · Studio Painter');
    expect(stepName(6)).toBe('Step 6');
    expect(stepOf(null, PRESETS.master)).toBe(MASTER_STEP);
    expect(stepOf(null, PRESETS.studio)).toBe(0);
    expect(stepOf(7, stepRules(7))).toBe(7);
  });
  it('the shop asks more, painting 2 meets a taste of a boss, and the last painting is one level', () => {
    const low = new Campaign(3, art, undefined, stepRules(3)), high = new Campaign(3, art, undefined, stepRules(TOP_STEP));
    expect(high.run.markup - low.run.markup).toBe(1);
    expect(low.early(1)).toBe(false);
    expect(high.early(1)).toBe(true);
    expect(high.ahead(1)?.id).toBe((high as any).bosses[1].id);
    expect(low.ahead(1)?.id).toBe((low as any).bosses[0].id);
    expect(high.levelsAt(STANDARD.length - 1)).toBe(1);
    expect(low.levelsAt(STANDARD.length - 1)).toBe(low.levelCount);
    const duo = new Campaign(3, art, undefined, stepRules(TOP_STEP), 'all', true);
    expect([duo.early(1), duo.levelsAt(STANDARD.length - 1)]).toEqual([false, duo.levelCount]);
  });
});

describe('boss encores', () => {
  it('every themed boss has one; tier 3 makes a rule stronger and adds none', () => {
    for (const b of THEMED) {
      const e = ENCORES[b.id]!, was = Object.keys(b.rules).sort(), now = Object.keys(e.rules).sort();
      expect(e, b.id).toBeTruthy();
      expect(e.rules.thief && e.rules.shuffle, b.id).toBeFalsy();
      if (b.tier === 3) { expect(now.length, b.id).toBe(was.length); expect(JSON.stringify(e.rules), b.id).not.toBe(JSON.stringify(b.rules)); }
      else expect(now.length, b.id).toBeGreaterThan(was.length - (b.id === 'varnishing' || b.id === 'forger' ? 1 : 0));
    }
  });
  it('come with the Old Master only, for one player, on the boss painting', () => {
    const master = new Campaign(3, art, undefined, { ...PRESETS.master }), studio = new Campaign(3, art, undefined, { ...PRESETS.studio });
    expect(master.boss(3)!.encore).toBeTruthy();
    expect(master.boss(3)!.rules).toEqual(ENCORES[master.boss(3)!.id]!.rules);
    expect(studio.boss(3)!.encore).toBeUndefined();
    expect(master.rulesAt(2)).toEqual(studio.rulesAt(2));
    const duo = new Campaign(3, art, undefined, { ...PRESETS.master }, 'all', true);
    expect(duo.boss(3)?.encore).toBeUndefined();
  });
  it('old saved rules keep what their preset gives now', () => {
    const { encore: _m, ...oldMaster } = PRESETS.master, { encore: _s, ...oldStudio } = PRESETS.studio;
    expect(readRules(oldMaster).encore).toBe(1);
    expect(readRules(oldStudio).encore).toBe(0);
    expect(readRules({ ...oldMaster, encore: 0 }).encore).toBe(0);
  });
});

describe('a friend joins a campaign', () => {
  it('between paintings: a goal for two and a challenge each painting, saved with the campaign', () => {
    const c = new Campaign(5, art, undefined, { ...PRESETS.studio }), alone = c.plan().goal, boss = c.boss(3)!.id;
    c.together(false);
    expect([c.duo, c.forTwo, c.acts.length]).toEqual([true, false, 3]);
    expect(c.plan().goal).not.toBe(alone);
    const back = Campaign.fromJSON(JSON.parse(JSON.stringify(c.toJSON())) as Save, art)!;
    expect([back.duo, back.forTwo, back.acts]).toEqual([true, false, c.acts]);
    expect(back.boss(3)!.id).toBe(c.boss(3)!.id);
    back.alone();
    expect([back.duo, back.plan().goal, back.boss(3)!.id]).toEqual([false, alone, boss]);
    const solo = Campaign.fromJSON(JSON.parse(JSON.stringify(back.toJSON())) as Save, art)!;
    expect([solo.duo, solo.acts]).toEqual([false, c.acts]); // the friend's challenges stay, for the next time
  });
  it('not in the middle of a painting; leaving mid-painting gives the goal for one', () => {
    const c = new Campaign(5, art, undefined, { ...PRESETS.studio });
    c.together(true);
    c.choose(c.choices(new Set())[0]!);
    const two = c.canvas!.goal;
    c.alone();
    expect(c.duo).toBe(false);
    expect(c.canvas!.goal).toBeLessThanOrEqual(Math.max(two, c.plan().goal));
    const d = new Campaign(6, art, undefined, { ...PRESETS.studio });
    d.choose(d.choices(new Set())[0]!);
    d.together(false);
    expect(d.duo).toBe(false);
  });
  it('an old campaign for two stays one', () => {
    const old = new Campaign(3, art, undefined, { ...PRESETS.studio }, 'all', true);
    old.alone();
    expect(old.duo).toBe(true);
    expect(Campaign.fromJSON(JSON.parse(JSON.stringify(old.toJSON())) as Save, art)!.forTwo).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { awards, challengeLines, challengeNames, challengesAt, corners, creditLine, DUO_PLAN, duoRules, leadAt, roleLines, swappable } from '../src/core/duo';
import { makeLayout } from '../src/core/layout';
import { HANDOVERS, Round, type GameEvent, type RoundSpec } from '../src/core/round';

const make = (over: Partial<RoundSpec> = {}): Round => {
  const r = new Round({ board: { rows: 3, cols: 4, seed: 5 }, time: 60, target: 1e9, curios: [], boss: null, memo: {}, ...over });
  r.running = true;
  r.box.forEach((p, i) => r.table.move(r.table.clusterOf(p), 30 + i * 9, 30));
  r.box = [];
  return r;
};
const first = (r: Round) => r.loose()[0]!;
/** A hand puts a group down at x, y: 0, 0 is its place on the canvas. */
const put = (r: Round, p: number, x: number, y: number, by: number) => { const c = r.table.clusterOf(p); r.table.move(c, x, y); return r.drop(c, by); };
const kind = <T extends GameEvent['type']>(ev: GameEvent[], type: T) => ev.find((e) => e.type === type) as Extract<GameEvent, { type: T }> | undefined;
import { inParts, joiner } from '../src/net';

describe('the campaign for two', () => {
  it('swaps who leads every painting', () => {
    expect([0, 1, 2, 3].map((i) => leadAt(i))).toEqual([0, 1, 0, 1]);
    expect([0, 1, 2, 3].map((i) => leadAt(i, true))).toEqual([1, 0, 1, 0]);
  });

  it('gives each player two opposite corners', () => {
    const own = corners(makeLayout(4, 6));
    expect(own[0]).toBe(0); // top left
    expect(own[5]).toBe(1); // top right
    expect(own[18]).toBe(1); // bottom left
    expect(own[23]).toBe(0); // bottom right
    expect(own.filter((x) => x === 0).length).toBe(12);
  });

  it('asks more of a pair than of one player, and every painting has a line and a name for each challenge', () => {
    const names = ['Ana', 'Ben'];
    DUO_PLAN.forEach((p, i) => {
      expect(p.goal).toBeGreaterThan(1.1);
      expect(p.goal).toBeLessThanOrEqual(1.8);
      expect(challengeLines(i, names)).toHaveLength(p.challenges.length);
      expect(roleLines(i, names)).toHaveLength(p.challenges.length);
      expect(challengeNames(i).length).toBeGreaterThan(0);
    });
  });

  it('turns a painting\'s challenges into rules, the lead taking the first part', () => {
    const layout = makeLayout(4, 4);
    expect(duoRules(0, layout).duo.owner).toHaveLength(16);
    expect(duoRules(1, layout).duo.sorter).toBe(1);
    expect(roleLines(1, ['Ana', 'Ben'])).toEqual(['Ben sorts · Ana fits']);
    expect(duoRules(4, layout).briefs).toBe(true);
    expect(duoRules(7, layout)).toMatchObject({ sweep: true });
    expect(duoRules(6, layout).duo.warden).toBe(0);
    // Past the plan, the last painting repeats.
    expect(challengeNames(40)).toBe(challengeNames(DUO_PLAN.length - 1));
  });

  it('swaps parts before a painting: who sorts, which corners and which side', () => {
    const layout = makeLayout(4, 4), names = ['Ana', 'Ben'];
    expect(duoRules(1, layout, false, true).duo.sorter).toBe(0);
    expect(roleLines(1, names, false, true)).toEqual(['Ana sorts · Ben fits']);
    const own = duoRules(0, layout).duo.owner!, swapped = duoRules(0, layout, false, true).duo.owner!;
    expect(swapped.every((p, q) => p === 1 - own[q]!)).toBe(true);
    const reach = DUO_PLAN.findIndex((p) => p.challenges.includes('reach'));
    expect(duoRules(reach, layout, false, true).duo.left).toBe(1);
    expect(roleLines(reach, names, false, true)[0]).toBe('Ben: left side · Ana: right side');
    expect(swappable(DUO_PLAN.findIndex((p) => p.challenges.join() === 'briefs'))).toBe(false);
    expect(swappable(1)).toBe(true);
    const r = make({ duo: { reach: true, left: 1 } }), c = first(r);
    expect(r.reachX(1, c, 100)).toBeLessThan(100); // Ben now stops at the middle going right
    expect(r.reachX(0, c, -100)).toBeGreaterThan(-100);
  });

  it('credits each part to whoever placed most of it, and hands out one honour each at most', () => {
    const names = ['Ana', 'Ben'];
    expect(creditLine([{ sky: 6, all: 6 }, { sky: 1, all: 1 }], names)).toBe('The sky by Ana');
    expect(creditLine([{ all: 2 }, { all: 2 }], names)).toBe('Painted by Ana and Ben, piece for piece');
    const a = awards([{ all: 9, best: 3, slips: 2 }, { all: 4, best: 6, slips: 0 }], names);
    expect(a).toEqual(['Busiest brush: Ana (9 pieces)', 'Biggest group: Ben (6 at once)']);
  });
});

describe('the challenges at the table', () => {
  it('Eyes and Hands: the Eyes takes nothing, the Hands takes anything', () => {
    const r = make({ duo: { eyes: 1 } });
    expect(r.mayGrab(1, first(r))).toBe(false);
    expect(r.mayGrab(0, first(r))).toBe(true);
  });

  it('Sort and fit: the fitter waits for a pass, which goes down beside the canvas, and a quick fit after it adds flow', () => {
    const r = make({ duo: { sorter: 0 } }), c = first(r), p = c.members[0]!;
    expect(r.mayGrab(1, c)).toBe(false);
    expect(r.mayGrab(0, c)).toBe(true);
    expect(put(r, p, 0, 0, 0)[0]!.type).toBe('back'); // the sorter places nothing on the canvas
    expect(kind(put(r, p, 40, 40, 0), 'passed')).toBeTruthy();
    expect(r.mayGrab(1, r.table.clusterOf(p))).toBe(true);
    r.tick(1);
    const fit = kind(put(r, p, 0, 0, 1), 'slam')!;
    expect(fit).toBeTruthy();
    expect(fit.relay).toBe(true);
  });

  it('Sort and fit: picking a piece up and putting it back hands nothing over, and single pieces are rationed', () => {
    const r = make({ duo: { sorter: 0 } }), ps = r.loose().map((c) => c.members[0]!);
    const lift = (p: number, dx: number, dy: number) => { const c = r.table.clusterOf(p), from = { x: c.x, y: c.y }; r.table.move(c, c.x + dx, c.y + dy); return r.drop(c, 0, from); };
    expect(kind(lift(ps[0]!, 0.3, 0), 'kept')?.why).toBe('near'); // a tap in place
    expect(r.mayGrab(1, r.table.clusterOf(ps[0]!))).toBe(false);
    expect(r.handovers).toBe(HANDOVERS);
    for (let i = 0; i < HANDOVERS; i++) expect(kind(lift(ps[i]!, 0, 30), 'passed')).toBeTruthy();
    expect(r.handovers).toBe(0);
    expect(kind(lift(ps[HANDOVERS]!, 0, 30), 'kept')?.why).toBe('spent');
    expect(r.mayGrab(1, r.table.clusterOf(ps[HANDOVERS]!))).toBe(false);
    expect(lift(ps[0]!, 0.2, 0)).toEqual([]); // a lit piece nudged stays lit, and costs nothing
    expect(r.mayGrab(1, r.table.clusterOf(ps[0]!))).toBe(true);
  });

  it('Sort and fit: a join hands the whole group over and gives a single hand-over back', () => {
    const r = make({ board: { rows: 2, cols: 2, seed: 5 }, duo: { sorter: 0 } });
    r.handovers = 0;
    // 0 and 1 sit side by side in the picture: put 1 just right of 0, away from the canvas.
    const a = r.table.clusterOf(0), b = r.table.clusterOf(1);
    r.table.move(a, 40, 40);
    const from = { x: b.x, y: b.y };
    r.table.move(b, 40, 40);
    const ev = r.drop(b, 0, from);
    expect(kind(ev, 'kept')).toBeUndefined();
    expect(r.table.clusterOf(0)).toBe(r.table.clusterOf(1));
    expect(r.mayGrab(1, r.table.clusterOf(0))).toBe(true);
    expect(r.handovers).toBe(1);
    // A group of two carried far enough goes over without a hand-over of one.
    const c = r.table.clusterOf(0), was = { x: c.x, y: c.y };
    r.table.move(c, c.x, c.y + 5);
    expect(kind(r.drop(c, 0, was), 'passed')).toBeTruthy();
    expect(r.handovers).toBe(1);
  });

  it('Builder and Warden: the warden places nothing, and pins three groups at most', () => {
    const r = make({ duo: { warden: 0 } }), ps = r.loose().map((c) => c.members[0]!);
    expect(kind(put(r, ps[0]!, 0, 0, 0), 'slam')).toBeUndefined();
    for (const p of ps.slice(0, 4)) expect(r.pin(0, r.table.clusterOf(p))).toBe(true);
    expect(r.pinned(r.table.clusterOf(ps[0]!))).toBe(false); // the oldest pin gave way
    expect(r.pinned(r.table.clusterOf(ps[3]!))).toBe(true);
    expect(r.pin(1, r.table.clusterOf(ps[0]!))).toBe(false); // the builder pins nothing
    expect(kind(put(r, ps[1]!, 0, 0, 1), 'slam')).toBeTruthy();
  });

  it('Colour Eye: numbers count up through a level, and only a hand that places uses them up', () => {
    const r = make({ curios: ['colour-eye'] }), ps = r.loose().map((c) => c.members[0]!);
    expect(r.hold(ps[0]!)).toBe(true);
    expect(r.numbers.get(ps[0]!)).toBe(1);
    put(r, ps[0]!, 0, 0, 0); // placed: its number goes with it
    expect(r.hold(ps[1]!)).toBe(true);
    expect(r.numbers.get(ps[1]!)).toBe(2); // not 1 again
    expect(r.hold(ps[1]!)).toBe(false); // holding it again costs nothing
    expect(r.hold(ps[2]!)).toBe(true);
    expect(r.hold(ps[3]!)).toBe(false); // three on the first level
    const sorting = make({ curios: ['colour-eye'], duo: { sorter: 1 } }), q = sorting.loose()[0]!.members[0]!;
    expect(sorting.hold(q, 1)).toBe(false); // the sorter only joins
    expect(sorting.hold(q, 0)).toBe(true);
    const pinning = make({ curios: ['colour-eye'], duo: { warden: 0 } });
    expect(pinning.hold(pinning.loose()[0]!.members[0]!, 0)).toBe(false);
  });

  it('Halves: your own corners pay double', () => {
    const owner = Array.from({ length: 12 }, (_, p) => (p < 6 ? 0 : 1));
    const mine = make({ duo: { owner } }), theirs = make({ duo: { owner } });
    const own = kind(put(mine, 0, 0, 0, 0), 'slam')!, other = kind(put(theirs, 0, 0, 0, 1), 'slam')!;
    expect(own.gained).toBe(other.gained * 2);
  });

  it('Reach: each hand stops a little past the middle', () => {
    const r = make({ duo: { reach: true } }), c = first(r);
    expect(r.reachX(0, c, 100)).toBeLessThan(100);
    expect(r.reachX(1, c, -100)).toBeGreaterThan(-100);
    expect(r.reachX(0, c, -100)).toBe(-100);
  });

  it('on one computer, Eyes and Hands gives way to Reach with Varnishing, since nothing can be hidden', () => {
    const i = DUO_PLAN.findIndex((p) => p.challenges.includes('eyes'));
    expect(challengesAt(i, true)).toEqual(['reach', 'sweep']);
    expect(challengesAt(i)).toEqual(['eyes']);
    const rules = duoRules(i, makeLayout(4, 4), true);
    expect(rules.duo.eyes).toBeUndefined();
    expect(rules).toMatchObject({ sweep: true, duo: { reach: true } });
    expect(challengeNames(i, true)).toBe('Reach and Varnishing');
    expect(roleLines(i, ['Ana', 'Ben'], true)).toHaveLength(2);
    for (let j = 0; j < DUO_PLAN.length; j++) if (j !== i) expect(challengesAt(j, true)).toEqual(challengesAt(j));
  });
});

describe('long messages between devices', () => {
  it('go in parts and come back whole', () => {
    const got: unknown[] = [], wire: unknown[] = [];
    const take = joiner((m) => got.push(m));
    const send = inParts((m) => wire.push(m));
    const big = { t: 'paint', spec: 'x'.repeat(10000) };
    send({ t: 'ops', n: 1 });
    send(big);
    expect(wire.length).toBe(1 + 3);
    wire.forEach(take);
    expect(got).toEqual([{ t: 'ops', n: 1 }, big]);
  });

  it('drops a part that makes no sense', () => {
    const got: unknown[] = [];
    const take = joiner((m) => got.push(m));
    take({ __part: 'a', i: 5, n: 2, s: 'x' });
    take({ __part: 'a', i: 0, n: 9999, s: 'x' });
    expect(got).toEqual([]);
  });
});

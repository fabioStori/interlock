import { describe, expect, it } from 'vitest';
import { awards, CHALLENGES, challengeLines, challengeNames, corners, creditLine, duoRules, leadAt, roleLines, swappable, atScreen, type Challenge, type DuoAt } from '../src/core/duo';
import { makeLayout } from '../src/core/layout';
import { HANDOVERS, Round, type GameEvent, type RoundSpec } from '../src/core/round';

const make = (over: Partial<RoundSpec> = {}): Round => {
  const r = new Round({ board: { rows: 3, cols: 4, seed: 5 }, time: 60, target: 1e9, curios: [], boss: null, memo: {}, ...over });
  r.running = true;
  r.box.forEach((p, i) => r.table.move(r.table.clusterOf(p), 30 + i * 9, 30));
  r.box = [];
  return r;
};
/** A painting of an act, as its rules need it. */
const at = (i: number, act: Challenge, o: { boss?: boolean; swap?: boolean; one?: boolean; strength?: number } = {}): DuoAt =>
  ({ i, act, challenges: atScreen(act, !!o.one), boss: !!o.boss, strength: o.strength ?? (o.boss ? 1 : 0.6), ...(o.swap ? { swap: true } : {}) });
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

  it('asks more of a pair than of one player, and every challenge has a line and a name', () => {
    const names = ['Ana', 'Ben'];
    for (const [c, info] of Object.entries(CHALLENGES) as [Challenge, (typeof CHALLENGES)[Challenge]][]) {
      for (const g of [info.goal, info.bossGoal]) { expect(g).toBeGreaterThan(1); expect(g).toBeLessThanOrEqual(1.8); }
      expect(info.bossGoal).toBeLessThanOrEqual(info.goal);
      for (const boss of [false, true]) {
        expect(challengeLines(at(4, c, { boss }), names)).toHaveLength(1);
        expect(roleLines(at(4, c, { boss }), names)).toHaveLength(1);
      }
      expect(challengeNames(at(4, c))).toBe(info.name);
    }
  });

  it('turns a painting\'s challenges into rules, the lead taking the first part', () => {
    const layout = makeLayout(4, 4);
    expect(duoRules(at(0, 'halves'), layout).duo.owner).toHaveLength(16);
    expect(duoRules(at(1, 'relay'), layout).duo.sorter).toBe(1);
    expect(roleLines(at(1, 'relay'), ['Ana', 'Ben'])).toEqual(['Ben sorts · Ana fits']);
    expect(duoRules(at(4, 'briefs'), layout).briefs).toBe(true);
    expect(duoRules(at(7, 'sweep'), layout)).toMatchObject({ sweep: true });
    expect(duoRules(at(6, 'warden'), layout).duo.warden).toBe(0);
  });

  it('makes each boss its act\'s challenge with a twist', () => {
    const layout = makeLayout(4, 4);
    expect(duoRules(at(3, 'halves', { boss: true }), layout).duo.turn).toBe(true);
    expect(duoRules(at(2, 'halves'), layout).duo.turn).toBeUndefined();
    expect(duoRules(at(3, 'reach', { boss: true }), layout).duo.shift).toBe(true);
    expect(duoRules(at(6, 'relay', { boss: true }), layout).duo.sides).toBe(true);
    expect(duoRules(at(3, 'briefs', { boss: true }), layout).briefs).toBe('back');
    // Before The Magpies, magpies come slowly, then a little faster; the boss brings its own.
    expect(duoRules(at(4, 'warden', { strength: 0.6 }), layout)).toMatchObject({ rules: { thief: 12 }, by: 'crow' });
    expect(duoRules(at(5, 'warden', { strength: 0.8 }), layout).rules).toEqual({ thief: 9 });
    expect(duoRules(at(6, 'warden', { boss: true }), layout).rules).toBeUndefined();
    expect(challengeLines(at(6, 'warden', { boss: true }), ['Ana', 'Ben'])[0]).toContain('every 5 seconds');
  });

  it('swaps parts before a painting: who sorts, which corners and which side', () => {
    const layout = makeLayout(4, 4), names = ['Ana', 'Ben'];
    expect(duoRules(at(1, 'relay', { swap: true }), layout).duo.sorter).toBe(0);
    expect(roleLines(at(1, 'relay', { swap: true }), names)).toEqual(['Ana sorts · Ben fits']);
    const own = duoRules(at(0, 'halves'), layout).duo.owner!, swapped = duoRules(at(0, 'halves', { swap: true }), layout).duo.owner!;
    expect(swapped.every((p, q) => p === 1 - own[q]!)).toBe(true);
    expect(duoRules(at(2, 'reach', { swap: true }), layout).duo.left).toBe(1);
    expect(roleLines(at(2, 'reach', { swap: true }), names)[0]).toBe('Ben: left side · Ana: right side');
    expect(swappable(at(2, 'briefs'))).toBe(false);
    expect(swappable(at(1, 'relay'))).toBe(true);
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

  it('Edge Eye: lights every border piece, but numbers only the first 1, 3 or 5 held on each level', () => {
    const border = (r: Round) => r.loose().map((c) => c.members[0]!).filter((p) => r.layout.isBorder(p));
    const plain = make({ curios: ['edge-eye'] }), b = border(plain);
    expect(plain.hold(5)).toBe(false); // not on the border
    expect(plain.hold(b[0]!)).toBe(true);
    expect(plain.hold(b[1]!)).toBe(false); // one at level 1
    expect(plain.numbers.size).toBe(1);
    const top = make({ curios: ['edge-eye'], polish: { 'edge-eye': 3 } }), t = border(top);
    expect(t.map((p) => top.hold(p)).filter(Boolean)).toHaveLength(5);
    const off = make({ curios: ['edge-eye'] });
    expect(off.hold(border(off)[0]!, 0, ['colour'])).toBe(false); // switched off
    const both = make({ curios: ['edge-eye', 'colour-eye'] }), e = border(both);
    expect(both.hold(e[0]!)).toBe(true); // Edge Eye's number
    expect(both.hold(e[1]!)).toBe(true); // then Colour Eye's
    expect(both.litLeft('edge')).toBe(0);
  });

  it('Edge Eye: only the pieces it numbered earn its paint', () => {
    const r = make({ curios: ['edge-eye'], polish: { 'edge-eye': 2 } }), b = r.loose().map((c) => c.members[0]!).filter((p) => r.layout.isBorder(p));
    expect(r.hold(b[0]!)).toBe(true);
    expect(kind(put(r, b[0]!, 0, 0, 0), 'slam')!.curios).toContain('edge-eye');
    expect(kind(put(r, b[1]!, 0, 0, 0), 'slam')!.curios).not.toContain('edge-eye'); // placed without its number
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
    const one = at(4, 'eyes', { one: true });
    expect(one.challenges).toEqual(['reach', 'sweep']);
    expect(at(4, 'eyes').challenges).toEqual(['eyes']);
    const rules = duoRules(one, makeLayout(4, 4));
    expect(rules.duo.eyes).toBeUndefined();
    expect(rules).toMatchObject({ sweep: true, duo: { reach: true } });
    expect(challengeNames(one)).toBe('Reach and Varnishing');
    expect(roleLines(one, ['Ana', 'Ben'])).toHaveLength(2);
    for (const c of Object.keys(CHALLENGES) as Challenge[]) if (c !== 'eyes') expect(atScreen(c, true)).toEqual([c]);
  });

  it('The Corners Turn and The Moving Line change at each level', () => {
    const owner = Array.from({ length: 12 }, (_, p) => (p < 6 ? 0 : 1)), r = make({ duo: { owner, turn: true, reach: true, shift: true } });
    expect(r.ownerAt(0)).toBe(0);
    expect(r.reachMid).toBeCloseTo(4 / 3);
    r.level = 1;
    expect(r.ownerAt(0)).toBe(1);
    expect(r.reachMid).toBe(2);
    r.level = 2;
    expect(r.ownerAt(0)).toBe(0);
    expect(r.reachMid).toBeCloseTo(8 / 3);
  });

  it('Sorted by Side: a group handed over on the wrong side of the table stays unlit', () => {
    const r = make({ duo: { sorter: 0, sides: true } }), p = 0; // piece 0 belongs top left
    const c = r.table.clusterOf(p), was = { x: c.x, y: c.y };
    r.table.move(c, 10, 0); // to the right of the canvas
    expect(kind(r.drop(c, 0, was), 'kept')?.why).toBe('side');
    expect(r.mayGrab(1, r.table.clusterOf(p))).toBe(false);
    const d = r.table.clusterOf(p), from = { x: d.x, y: d.y };
    r.table.move(d, -10, 0); // to the left, its side
    expect(kind(r.drop(d, 0, from), 'passed')).toBeTruthy();
    expect(r.mayGrab(1, r.table.clusterOf(p))).toBe(true);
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

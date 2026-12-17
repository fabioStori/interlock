import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Campaign, CANVAS_KINDS, KIND_NEWS, STANDARD, STUDY, UNDER, type Art, type CanvasKind } from '../src/core/campaign';
import { CHOOSABLE, isOpened } from '../src/core/opens';

const ART: Art[] = Array.from({ length: 40 }, (_, i) => ({ id: `a${i}`, title: '', artist: '', date: '', file: '', subject: '', w: 1536, h: 1024, marks: {} }));
/** A campaign at painting `index` whose first door is always `kind` when it may be. */
const at = (kind: CanvasKind, index: number, seed = 5): Campaign => {
  const c = new Campaign(seed, ART);
  c.canvasKinds = [kind];
  c.kindChance = 1;
  c.index = index;
  return c;
};
/** A painting that is neither a boss nor a canvas of another shape, for this seed. */
const plainSpot = (c: Campaign): number => [1, 2, 4, 5, 7, 8].find((i) => { c.index = i; return !c.choices().some((x) => x.special); })!;

describe('new canvases on the doors (v0.111)', () => {
  it('a Study is a row and a column fewer, its goal and clocks by its size, and pays coins', () => {
    const c = at('study', 1), i = plainSpot(c), doors = c.choices(), x = doors.find((d) => d.kind === 'study')!, plain = doors.find((d) => !d.kind)!;
    expect(i).toBeGreaterThan(0);
    expect(doors.filter((d) => d.kind).length).toBe(1); // one door: the other stays plain
    const p = c.plan(i), small = c.layout(x), full = c.layout(plain);
    expect([small.rows, small.cols]).toEqual([p.rows - STUDY.less, p.cols - STUDY.less]);
    expect(small.cells.length).toBeLessThan(full.cells.length);
    expect(x.goal).toBeLessThan(plain.goal);
    expect(x.secs[0]).toBeLessThan(plain.secs[0]);
    expect(x.reward).toEqual({ kind: 'coins', coins: STUDY.coins });
    expect(x.prizes).toBeUndefined();
  });
  it('a Master copy pays one of two tools not held, and takes away the supplies and the helps', () => {
    const c = at('copy', 1);
    plainSpot(c);
    const x = c.choices().find((d) => d.kind === 'copy')!;
    expect(x.reward.kind).toBe('curios');
    if (x.reward.kind === 'curios') { expect(x.reward.ids.length).toBe(2); for (const id of x.reward.ids) expect(c.run.curios).not.toContain(id); }
    expect(c.bare).toBe(false); // not until it is chosen
    c.choose(x);
    expect(c.bare).toBe(true);
    expect(c.helps).toEqual({ alike: 0, helper: 0, gift: 0 });
  });
  it('an Underpainting paints pieces in as each level starts, for a higher goal', () => {
    const c = at('under', 1);
    plainSpot(c);
    const doors = c.choices(), x = doors.find((d) => d.kind === 'under')!, plain = doors.find((d) => !d.kind)!;
    expect(x.goal).toBe(Math.round((plain.goal * UNDER.goal) / 100) * 100);
    expect(c.news(new Set())).not.toContain(KIND_NEWS.under);
    expect(c.paintMods()?.assist).toBeUndefined();
    c.choose(x);
    expect(c.paintMods()?.assist).toBe(UNDER.assist);
    expect(c.bare).toBe(false);
    expect(c.news(new Set())).toContain(KIND_NEWS.under); // said as it begins
  });
  it('never beside a canvas of another shape, and no Master copy where fakes first come', () => {
    for (let seed = 1; seed <= 30; seed++) for (const kind of CANVAS_KINDS) for (let i = 1; i < STANDARD.length; i++) {
      const c = at(kind, i, seed), doors = c.choices();
      if (doors.some((d) => d.special)) expect(doors.some((d) => d.kind), `seed ${seed} painting ${i}`).toBe(false);
      const fakes = !!c.rulesAt()?.forgeries && !(i > 0 && !c.boss(i - 1) && c.rulesAt(i - 1)?.forgeries);
      if (kind === 'copy' && fakes) expect(doors.some((d) => d.kind)).toBe(false);
    }
  });
  it('never on the first painting, on a boss, for two, or when none is open', () => {
    for (const kind of CANVAS_KINDS) {
      expect(at(kind, 0).choices().some((d) => d.kind)).toBe(false);
      for (const b of STANDARD.flatMap((p, i) => (p.boss ? [i] : []))) expect(at(kind, b).choices().some((d) => d.kind), `${kind} at ${b}`).toBe(false);
      const two = new Campaign(5, ART, undefined, undefined, 'all', true);
      Object.assign(two, { canvasKinds: [kind], kindChance: 1, index: 1 });
      expect(two.choices().some((d) => d.kind)).toBe(false);
    }
    const none = new Campaign(5, ART);
    none.index = 1;
    expect(none.choices().some((d) => d.kind)).toBe(false);
  });
  it('about half the paintings where one may be, the same each time the doors are looked at, and the other door as before', () => {
    let seen = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const c = new Campaign(seed, ART), plain = new Campaign(seed, ART);
      c.canvasKinds = ['study']; c.index = 1; plain.index = 1;
      const doors = c.choices();
      expect(c.choices()).toEqual(doors);
      if (doors.some((d) => d.kind)) seen++;
      // the doors are drawn as before: the same paintings behind them
      expect(doors.map((d) => d.art).sort()).toEqual(plain.choices().map((d) => d.art).sort());
    }
    expect(seen).toBeGreaterThan(10);
    expect(seen).toBeLessThan(30);
  });
  it('a save keeps the kinds open and the canvas chosen', () => {
    const c = at('copy', 1);
    plainSpot(c);
    c.choose(c.choices().find((d) => d.kind)!);
    const back = Campaign.fromJSON(JSON.parse(JSON.stringify(c.toJSON())), ART)!;
    expect(back.canvasKinds).toEqual(['copy']);
    expect(back.canvas?.kind).toBe('copy');
    expect(back.bare).toBe(true);
    const odd = JSON.parse(JSON.stringify(c.toJSON()));
    odd.canvas.kind = 'mural'; odd.kinds = ['mural', 'study'];
    const read = Campaign.fromJSON(odd, ART)!;
    expect(read.canvas?.kind).toBeUndefined();
    expect(read.canvasKinds).toEqual(['study']);
    // a save from before v0.111 has none
    const old = JSON.parse(JSON.stringify(c.toJSON()));
    delete old.kinds; delete old.canvas.kind;
    const was = Campaign.fromJSON(old, ART)!;
    expect(was.canvasKinds).toEqual([]);
    expect(was.bare).toBe(false);
  });
});

describe('the new canvases open by choice, for players from before too', () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 });
    vi.resetModules();
  });
  it('each kind can be chosen, and none is open from the start, nor by "all"', () => {
    expect(CHOOSABLE.filter((c) => c.kind === 'canvas').map((c) => c.key)).toEqual([...CANVAS_KINDS]);
    for (const k of CANVAS_KINDS) { expect(isOpened(`canvas:${k}`, 'all')).toBe(false); expect(isOpened(`canvas:${k}`, [])).toBe(false); }
  });
  it('a player from before is offered the canvases, keeps "all", and has the one chosen', async () => {
    localStorage.setItem('interlock.opened', JSON.stringify('all'));
    const s = await import('../src/store');
    expect(s.canvasKindsOpen()).toEqual([]);
    const o = s.offerAfter(77, false)!;
    expect(o.ids.sort()).toEqual(['canvas:copy', 'canvas:study', 'canvas:under']);
    expect(o.left).toBe(1);
    s.chooseOpen('canvas:under');
    expect(s.canvasKindsOpen()).toEqual(['under']);
    expect(s.openedNow()).toBe('all');
    expect(s.shopSchools()).toBeNull();
    // the next campaign offers the two left
    expect(s.offerAfter(78, true)!.ids.sort()).toEqual(['canvas:copy', 'canvas:study']);
    s.chooseOpen('canvas:study'); s.chooseOpen('canvas:copy');
    expect(s.canvasKindsOpen()).toEqual(['study', 'copy', 'under']);
    expect(s.offerAfter(79, false)).toBeNull();
  });
  it('a new player meets them among the other things still closed', async () => {
    const s = await import('../src/store');
    for (let seed = 1; seed < 200; seed++) { const o = s.offerAfter(seed, false); if (o?.ids.some((id) => id.startsWith('canvas:'))) { const id = o.ids.find((x) => x.startsWith('canvas:'))!; s.chooseOpen(id); expect(s.canvasKindsOpen()).toEqual([id.slice(7)]); return; } localStorage.removeItem('interlock.offer'); }
    throw new Error('no canvas offered in 200 campaigns');
  });
});

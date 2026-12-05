import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Campaign, type Art, type Save } from '../src/core/campaign';
import { BOOSTERS, curio } from '../src/core/items';
import { makeLayout } from '../src/core/layout';
import { Round } from '../src/core/round';
import { NO_FEATS, STARTS, isStart, startOf } from '../src/core/starts';

const art = JSON.parse(readFileSync('public/puzzles/puzzles.json', 'utf8')) as Art[];
const round = (start?: Parameters<typeof startOf>[0]) => {
  const layout = makeLayout(3, 4);
  return new Round({ board: { rows: 3, cols: 4, seed: 5, layout }, time: 60, target: 1e9, curios: [], boss: null, memo: {}, ...(startOf(start)?.mods ? { start: startOf(start)!.mods } : {}) });
};

describe('starts', () => {
  it('name real tools and supplies, and tell every rule they have', () => {
    expect(new Set(STARTS.map((s) => s.id)).size).toBe(STARTS.length);
    for (const s of STARTS) {
      for (const id of s.tools) expect(curio(id), id).toBeTruthy();
      for (const id of s.supplies ?? []) expect(BOOSTERS.some((b) => b.id === id), id).toBe(true);
      for (const id of Object.keys(s.polish ?? {})) expect(s.tools).toContain(id);
      if (s.mods || s.clock || s.slots || s.polish) expect(s.rule, s.id).toBeTruthy();
    }
    expect(isStart('mosaicist')).toBe(true);
    expect(isStart('poker')).toBe(false);
  });

  it('two are open from the start, and the rest open with what a player does', () => {
    expect(STARTS.filter((s) => s.open(NO_FEATS)).map((s) => s.id)).toEqual(['apprentice', 'mosaicist']);
    const all = { bosses: 10, gold: 5, furthest: 3, clean: true };
    expect(STARTS.every((s) => s.open(all))).toBe(true);
    expect(startOf('miniaturist')!.open({ ...NO_FEATS, furthest: 1 })).toBe(true);
    expect(startOf('watercolourist')!.open({ ...NO_FEATS, furthest: 1 })).toBe(false);
    expect(startOf('restorer')!.open({ ...NO_FEATS, clean: true })).toBe(true);
    expect(startOf('framer')!.open({ ...NO_FEATS, gold: 4 })).toBe(false);
    expect(startOf('action')!.open({ ...NO_FEATS, bosses: 10 })).toBe(true);
  });

  it('put their tools first, polished, with their supplies', () => {
    const c = new Campaign(3, art);
    c.useStart('copyist');
    expect(c.start).toBe('copyist');
    expect(c.run.curios).toEqual(['face-eye', 'colour-eye']);
    expect(c.run.polish).toEqual({ 'face-eye': 2, 'colour-eye': 2 });
    const a = new Campaign(3, art);
    a.useStart('apprentice');
    expect(a.run.curios).toEqual(['clock']);
    expect(a.run.boosters.slice(0, 2)).toEqual(['hourglass', 'turps']);
    expect(a.run.boosters.length).toBeLessThanOrEqual(a.run.supplyRoom);
  });

  it('leave the paintbox the slots that are left', () => {
    const c = new Campaign(3, art, { curios: ['hot', 'solo', 'candle', 'chain', 'spark'], boosters: [], coins: 0, polish: { hot: 3 } });
    c.useStart('restorer');
    expect(c.run.toolSlots).toBe(4);
    expect(c.run.curios).toEqual(['undercoat', 'glaze', 'hot', 'solo']);
    expect(c.run.polish).toEqual({ hot: 3 });
  });

  it('shorten the clocks of the Watercolourist', () => {
    const c = new Campaign(3, art), w = new Campaign(3, art);
    w.useStart('watercolourist');
    expect(w.plan(0).secs[0]).toBeLessThan(c.plan(0).secs[0]);
    expect(w.plan(0).goal).toBe(c.plan(0).goal);
  });

  it('are kept in a save, with their slots', () => {
    const c = new Campaign(3, art);
    c.useStart('restorer');
    const d = Campaign.fromJSON(JSON.parse(JSON.stringify(c.toJSON())) as Save, art)!;
    expect(d.start).toBe('restorer');
    expect(d.run.toolSlots).toBe(c.run.toolSlots);
    expect(d.toJSON()).toEqual(c.toJSON());
    const old = Campaign.fromJSON({ ...c.toJSON(), start: 'nobody' } as Save, art)!;
    expect(old.start).toBeNull();
  });

  it('change every painting by their rule', () => {
    const plain = round(), m = round('mosaicist'), mini = round('miniaturist'), act = round('action');
    expect(m.mods.joinPaint).toBe(plain.mods.joinPaint + 10);
    expect(m.mods.capacity).toBe(plain.mods.capacity - 1);
    expect(mini.mods.freeMistakes).toBe(1);
    expect(act.mods.strokeEvery).toBe(plain.mods.strokeEvery - 1);
    expect(round('framer').mods.borderFirst).toBe(1);
  });
});

import { describe, expect, it } from 'vitest';
import { doneOf, emptyRestore, finish, gain, gridFor, isRestored, nextStep, pickDetails, planOf, readRestore, seedOf, share, unrestored, MAX_READY, PIECES_PER_STEP, STEPS } from '../src/core/restore';

describe('restoration', () => {
  it('earns a step per 40 pieces and keeps the remainder', () => {
    let state = gain(emptyRestore(), 39);
    expect(state).toMatchObject({ ready: 0, pieces: 39 });
    state = gain(state, 42);
    expect(state).toMatchObject({ ready: 2, pieces: 1 });
    expect(share(state)).toBe(1 / PIECES_PER_STEP);
  });

  it('caps waiting steps and discards pieces above the cap', () => {
    const state = gain(gain(emptyRestore(), 79), 80);
    expect(state).toMatchObject({ ready: MAX_READY, pieces: 0 });
    expect(gain(state, 400)).toBe(state);
  });

  it('spends a ready step only when a painting step finishes', () => {
    const waiting = gain(emptyRestore(), 40);
    expect(finish(waiting, 'irises')).toMatchObject({ ready: 0, paintings: { irises: { done: 1 } } });
    const empty = emptyRestore();
    expect(finish(empty, 'irises')).toBe(empty);
  });

  it('keeps found places through the final restoration step', () => {
    const cells = { cols: 5, rows: 3, cells: [2, 7, 14] };
    let state = gain(emptyRestore(), 160);
    state = finish(state, 'irises');
    state = finish(state, 'irises', cells);
    expect(nextStep(state, 'irises')).toBe('varnish');
    state = finish(state, 'irises');
    state = finish(state, 'irises');
    expect(state.paintings.irises).toEqual({ done: 3, details: cells, plan: ['clean', 'find', 'varnish'] });
    expect(doneOf(state, 'irises')).toBe(3);
    expect(nextStep(state, 'irises')).toBeNull();
    expect(unrestored(state, ['irises', 'toledo'])).toEqual(['toledo']);
  });

  it('varnishes last on every new plan, and keeps plans begun before the varnish came', () => {
    for (const id of ['irises', 'toledo', 'sunflowers', 'wheat-field', 'the-kiss', 'a', 'b', 'c']) {
      const plan = planOf(undefined, id);
      expect(plan[plan.length - 1]).toBe('varnish');
      expect(plan).toContain('clean');
      expect(plan.length === 3 || plan.length === 4).toBe(true);
    }
    // restored before v0.101: a kept plan without the varnish, done, stays restored
    const old = readRestore({ pieces: 0, ready: 0, paintings: { irises: { done: 2, plan: ['clean', 'find'] }, toledo: { done: 3, plan: ['set', 'clean', 'find'] }, sunflowers: { done: 2 } } });
    for (const id of ['irises', 'toledo', 'sunflowers']) { expect(isRestored(old, id)).toBe(true); expect(nextStep(old, id)).toBeNull(); }
    expect(planOf(old.paintings.sunflowers, 'sunflowers')).toEqual(STEPS);
    // a stored plan with the varnish reads back whole
    expect(readRestore({ paintings: { irises: { done: 5, plan: ['set', 'tack', 'clean', 'retouch', 'find', 'varnish'] } } }).paintings.irises).toEqual({ done: 5, plan: ['set', 'tack', 'clean', 'retouch', 'find', 'varnish'] });
  });

  it('sanitises malformed saved state', () => {
    expect(readRestore({ pieces: 999, ready: 999, paintings: { bad: { done: -4 }, good: { done: 2, details: { cols: 2, rows: 2, cells: [0, 0, 9] } } } }))
      .toEqual({ pieces: 0, ready: 3, paintings: { good: { done: 2, details: { cols: 2, rows: 2, cells: [0] } } } });
    expect(readRestore(null)).toEqual(emptyRestore());
  });

  it('uses a stable painting seed and near-square grids', () => {
    expect(seedOf('irises')).toBe(seedOf('irises'));
    expect(seedOf('irises')).not.toBe(seedOf('toledo'));
    expect(gridFor(1200, 800, 5)).toEqual({ cols: 5, rows: 3 });
    expect(gridFor(800, 1200, 5)).toEqual({ cols: 3, rows: 5 });
  });

  it('chooses details apart where possible, with deterministic ties', () => {
    const cells = pickDetails([9, 8, 7, 6, 5, 4, 3, 2, 1], 3, 3);
    expect(cells).toEqual([0, 2, 6]);
    expect(new Set(cells).size).toBe(3);
  });
});

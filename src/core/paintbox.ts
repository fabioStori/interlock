// The paintbox: tools kept for good from earlier campaigns, and what can be packed for the next one.
import { booster, curio } from './items.ts';
import { BOOSTER_SLOTS, CURIO_SLOTS } from './run.ts';

/** What goes along. Spares are counted from the usual number. */
export interface Pack { curios: string[]; boosters: string[]; /** Points spent on coins. */ coins: number; spares: number }
export const EMPTY: Pack = { curios: [], boosters: [], coins: 0, spares: 0 };

export const POINTS = 5, MOST_POINTS = 18, COINS_PER_POINT = 2, SPARE_POINTS = 6, MOST_COINS = 4, FEWER = 2;
/** Points to pack with, after beating this many bosses over all campaigns. */
export const budget = (bosses: number): number => Math.min(MOST_POINTS, POINTS + bosses);
/** What can be kept from a campaign in which this many bosses were beaten. */
export const keeps = (bosses: number): number => 1 + bosses;

/** Points a pack costs. One canvas fewer gives 4 back, two give 7. */
export function cost(p: Pack): number {
  const spare = p.spares > 0 ? p.spares * SPARE_POINTS : p.spares === 0 ? 0 : p.spares === -1 ? -4 : -7;
  return p.curios.reduce((a, id) => a + curio(id).price, 0) + p.boosters.reduce((a, id) => a + booster(id).price, 0) + p.coins + spare;
}
/** A stored pack, as far as it can be read and still fits. */
export function readPack(x: unknown, owned: readonly string[], bosses: number, slots = CURIO_SLOTS): Pack {
  const o = (x && typeof x === 'object' ? x : {}) as Partial<Record<keyof Pack, unknown>>, list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((id) => typeof id === 'string') : []), n = (v: unknown) => (Number.isInteger(v) ? (v as number) : 0);
  const p: Pack = { curios: list(o.curios).filter((id) => owned.includes(id)), boosters: list(o.boosters).filter((id) => booster(id)), coins: n(o.coins), spares: n(o.spares) };
  return allowed(p, owned, bosses, slots) ? p : EMPTY;
}
/** Boosters packed come after the two that always come along. */
export function allowed(p: Pack, owned: readonly string[], bosses: number, slots = CURIO_SLOTS): boolean {
  return cost(p) <= budget(bosses) && p.curios.length <= slots && new Set(p.curios).size === p.curios.length && p.curios.every((id) => owned.includes(id))
    && p.boosters.length <= BOOSTER_SLOTS - 2 && p.boosters.every((id) => booster(id)) && p.coins >= 0 && p.coins <= MOST_COINS && p.spares <= 1 && p.spares >= -FEWER;
}

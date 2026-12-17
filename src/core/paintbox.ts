// The paintbox: tools kept for good from earlier campaigns, and what can be packed for the next one.
import { booster, curio, LEVELS, POLISH } from './items.ts';
import { BOOSTER_SLOTS, CURIO_SLOTS } from './run.ts';

/** What goes along. */
export interface Pack { curios: string[]; boosters: string[]; /** Points spent on coins. */ coins: number; /** Tool levels above 1. */ polish?: Record<string, number> }
export const EMPTY: Pack = { curios: [], boosters: [], coins: 0, polish: {} };

export const POINTS = 5, MOST_POINTS = 30, COINS_PER_POINT = 2, MOST_COINS = 4;
/** Bosses count up to this many points; paintings hung, and those hung in gold, a point for each so many. */
export const BOSS_POINTS = 12, HUNG_EACH = 5, GOLD_EACH = 5;

/** What counts toward the points, over all campaigns; and letters answered in the old museum (before v0.106), a point each, kept. */
export interface Progress { bosses: number; hung: number; gold: number; letters?: number }
export interface Source { name: string; /** The name for one. */ one: string; count: number; points: number; /** How many more give the next point, if any can. */ next: number | null }
/** Where the points come from. */
export function sources(p: Progress): Source[] {
  const each = (name: string, one: string, count: number, per: number): Source => ({ name, one, count, points: Math.floor(count / per), next: per - (count % per) });
  return [
    { name: 'bosses beaten', one: 'boss beaten', count: p.bosses, points: Math.min(BOSS_POINTS, p.bosses), next: p.bosses < BOSS_POINTS ? 1 : null },
    each('paintings hung', 'painting hung', p.hung, HUNG_EACH),
    each('paintings in gold', 'painting in gold', p.gold, GOLD_EACH),
    // letters were answered in the museum, put away in v0.106: the points stay, shown only to those who earned them
    ...(p.letters ? [{ name: 'letters answered', one: 'letter answered', count: p.letters, points: p.letters, next: null }] : []),
  ];
}
/** Points to pack with. */
export const budget = (p: Progress): number => Math.min(MOST_POINTS, POINTS + sources(p).reduce((a, s) => a + s.points, 0));
/** What can be kept from a campaign in which this many bosses were beaten. */
export const keeps = (bosses: number): number => 1 + bosses;

/** A packed tool's level. */
export const levelOf = (p: Pack, id: string): number => p.polish?.[id] ?? 1;
/** Points to polish a tool from level 1 to this level: as many as the shop asks in coins. */
export const polishPoints = (level: number, id?: string): number => ((id && curio(id)?.polish) || POLISH).slice(0, Math.max(0, level - 1)).reduce((a, b) => a + b, 0);
/** Points a pack costs. */
export function cost(p: Pack): number {
  return p.curios.reduce((a, id) => a + curio(id).price + polishPoints(levelOf(p, id), id), 0) + p.boosters.reduce((a, id) => a + booster(id).price, 0) + p.coins;
}
/** A stored pack, as far as it can be read and still fits. */
export function readPack(x: unknown, owned: readonly string[], points: number, slots = CURIO_SLOTS, top = LEVELS, room = BOOSTER_SLOTS): Pack {
  const o = (x && typeof x === 'object' ? x : {}) as Partial<Record<keyof Pack, unknown>>, list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((id) => typeof id === 'string') : []), n = (v: unknown) => (Number.isInteger(v) ? (v as number) : 0);
  const curios = list(o.curios).filter((id) => owned.includes(id)), raw = (o.polish && typeof o.polish === 'object' ? o.polish : {}) as Record<string, unknown>;
  const polish = Object.fromEntries(curios.filter((id) => n(raw[id]) > 1).map((id) => [id, Math.min(top, n(raw[id]))]).filter(([, l]) => (l as number) > 1));
  const p: Pack = { curios, boosters: list(o.boosters).filter((id) => booster(id)), coins: n(o.coins), polish };
  return allowed(p, owned, points, slots, top, room) ? p : EMPTY;
}
/** Supplies packed take the place of the two that come along, up to the campaign's room for supplies. */
export function allowed(p: Pack, owned: readonly string[], points: number, slots = CURIO_SLOTS, top = LEVELS, room = BOOSTER_SLOTS): boolean {
  return cost(p) <= points && p.curios.length <= slots && new Set(p.curios).size === p.curios.length && p.curios.every((id) => owned.includes(id))
    && Object.entries(p.polish ?? {}).every(([id, l]) => p.curios.includes(id) && Number.isInteger(l) && l >= 1 && l <= top)
    && p.boosters.length <= room && new Set(p.boosters).size === p.boosters.length && p.boosters.every((id) => booster(id)) && p.coins >= 0 && p.coins <= MOST_COINS;
}

// Test options in the address. Anything unreadable counts as not given.
import { isChallenge, type Challenge } from './core/duo';
import { booster, curio } from './core/items';

export const params = new URLSearchParams(location.search);
const asked = (mode: string): boolean => params.get('mode') === mode || params.get('auto') === mode;
/** The daily challenge, by its address. */
export const daily = asked('daily');
/** Custom games and daily challenges read the address by themselves, so it changes nothing else. */
export const custom = asked('custom') || daily;
export const has = (name: string): boolean => params.has(name);
export const text = (name: string): string | null => params.get(name);
/** A whole number within bounds, or null. */
export function whole(name: string, min: number, max: number): number | null {
  const raw = params.get(name), v = Number(raw);
  return !custom && raw && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : null;
}
const ids = (name: string, known: (id: string) => unknown, slots: number): string[] | null =>
  !custom && params.has(name) ? params.get(name)!.split(',').filter(known).slice(0, slots) : null;
export const curiosAsked = (slots: number): string[] | null => ids('curios', curio, slots);
export const boostersAsked = (slots: number): string[] | null => ids('boosters', booster, slots);
/** For two, the challenge of each act, as acts=halves,relay,sweep. */
export const actsAsked = (): Challenge[] | null => { const a = ids('acts', isChallenge, 3) as Challenge[] | null; return a?.length === 3 ? a : null; };

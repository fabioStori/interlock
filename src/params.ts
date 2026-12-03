// Test options in the address. Anything unreadable counts as not given.
import { booster, curio } from './core/items';

const params = new URLSearchParams(location.search);
export const has = (name: string): boolean => params.has(name);
export const text = (name: string): string | null => params.get(name);
/** A whole number within bounds, or null. */
export function whole(name: string, min: number, max: number): number | null {
  const raw = params.get(name), v = Number(raw);
  return raw && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : null;
}
const ids = (name: string, known: (id: string) => unknown, slots: number): string[] | null =>
  params.has(name) ? params.get(name)!.split(',').filter(known).slice(0, slots) : null;
export const curiosAsked = (slots: number): string[] | null => ids('curios', curio, slots);
export const boostersAsked = (slots: number): string[] | null => ids('boosters', booster, slots);

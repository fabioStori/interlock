// What is kept between visits, all in local storage.
import type { Save } from './core/campaign';
import { curio } from './core/items';
import { isLook, unlocked, type LookId } from './view/looks';

/** A stored value that may be missing, blocked or malformed. */
export function stored<T>(key: string, fallback: T): T {
  try { return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? fallback; } catch { return fallback; }
}
export function store(key: string, value: unknown): void { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } }

export const BEST = 'interlock.best', LOG = 'interlock.rounds', TAUGHT = 'interlock.taught', PAINTINGS = 'interlock.paintings', MUSIC = 'interlock.music';
/** The last custom setup, as an address. */
export const CUSTOM = 'interlock.custom';
const SAVE = 'interlock.save', GALLERY = 'interlock.gallery', LOOKS = 'interlock.looks', KEEPSAKE = 'interlock.keepsake', PAINTBOX = 'interlock.paintbox', PACK = 'interlock.pack', TIPS = 'interlock.tips';

export const readSave = (): Save | null => stored<Save | null>(SAVE, null);
export const writeSave = (s: Save | null): void => store(SAVE, s);

/** Tools kept for good. An older version kept a single one under another name. */
export function paintbox(): string[] {
  const list = stored<unknown>(PAINTBOX, []), old = stored<unknown>(KEEPSAKE, null);
  return [...new Set([...(Array.isArray(list) ? list : []), old])].filter((id): id is string => typeof id === 'string' && !!curio(id));
}
export const keep = (ids: readonly string[]): void => { store(PAINTBOX, [...new Set(ids)]); store(KEEPSAKE, null); };
/** What was packed last time. */
export const lastPack = (): unknown => stored<unknown>(PACK, null);
export const keepPack = (p: object): void => store(PACK, p);

/** True the first time a tip is asked for. */
export function firstTip(id: string): boolean {
  const seen = stored<string[]>(TIPS, []);
  if (!Array.isArray(seen) || seen.includes(id)) return false;
  store(TIPS, [...seen, id]);
  return true;
}

export type Frame = 'gold' | 'patched';
export const gallery = (): Record<string, Frame> => stored(GALLERY, {});
/** A gold frame is never lost to a later patched one. */
export function hang(id: string, frame: Frame): void {
  const g = gallery();
  if (g[id] !== 'gold') store(GALLERY, { ...g, [id]: frame });
}

interface Wardrobe { bosses: number; look: LookId }
export function wardrobe(): Wardrobe {
  const w = stored<Partial<Wardrobe>>(LOOKS, {}), bosses = Number.isFinite(w.bosses) ? Math.max(0, w.bosses!) : 0;
  return { bosses, look: isLook(w.look) && unlocked(bosses).includes(w.look) ? w.look : 'theatre' };
}
export const keepLook = (look: LookId): void => store(LOOKS, { ...wardrobe(), look });
/** Counts a defeated boss and says which look it hands over, if any is left. */
export function bossDown(): LookId | null {
  const w = wardrobe(), had = unlocked(w.bosses).length, now = unlocked(w.bosses + 1);
  store(LOOKS, { ...w, bosses: w.bosses + 1 });
  return now.length > had ? now[now.length - 1]! : null;
}

export const logPainting = (entry: object): void => store(PAINTINGS, [...stored<object[]>(PAINTINGS, []).slice(-199), entry]);

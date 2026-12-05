// What is kept between visits, all in local storage.
import type { Save } from './core/campaign';
import { collection, type Collection } from './core/collections';
import { readDaily, type DailyLog } from './core/daily';
import { isDifficulty, type DifficultyId } from './core/difficulty';
import { curio } from './core/items';
import { readMuseum, type Museum } from './core/museum';
import type { Progress } from './core/paintbox';
import { isStart, STARTS, type Feats, type Start, type StartId } from './core/starts';
import { BUILT_IN, readTwists, type TwistId } from './core/twists';
import { firstMine, isLook, isMine, unlocked, type LookId, type Mine, type Worn } from './view/looks';

/** A stored value that may be missing, blocked or malformed. */
export function stored<T>(key: string, fallback: T): T {
  try { return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? fallback; } catch { return fallback; }
}
export function store(key: string, value: unknown): void { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } }

export const BEST = 'interlock.best', LOG = 'interlock.rounds', TAUGHT = 'interlock.taught', PAINTINGS = 'interlock.paintings', MUSIC = 'interlock.music';
/** The last custom setup, as an address. */
export const CUSTOM = 'interlock.custom';
const SAVE = 'interlock.save', GALLERY = 'interlock.gallery', LOOKS = 'interlock.looks', KEEPSAKE = 'interlock.keepsake', PAINTBOX = 'interlock.paintbox', PACK = 'interlock.pack', TIPS = 'interlock.tips', CHOICE = 'interlock.campaign', NOTES = 'interlock.notes', DAILY = 'interlock.daily';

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

/** How the last campaign was set up: its difficulty, its collection, the player's own rules, and how it began. */
export interface Choice { difficulty: DifficultyId; own: unknown; collection: string; start: StartId | null; levels: number }
export function lastChoice(): Choice {
  const c = stored<Partial<Choice>>(CHOICE, {}), f = feats();
  const start = isStart(c.start) && STARTS.find((s) => s.id === c.start)!.open(f) ? c.start : null;
  return { difficulty: isDifficulty(c.difficulty) ? c.difficulty : 'studio', own: c.own ?? null, collection: collection(c.collection).id, start, levels: c.levels === 1 || c.levels === 2 ? c.levels : 3 };
}
/** True until a campaign was set up once. */
export const newcomer = (): boolean => stored<unknown>(CHOICE, null) === null;
export const keepChoice = (c: Choice): void => store(CHOICE, c);

/** How many notes of each collection have been earned. */
export function notesOf(c: Collection): number {
  const n = stored<Record<string, unknown>>(NOTES, {})[c.id];
  return typeof n === 'number' && Number.isFinite(n) && c.notes ? Math.min(c.notes.length, Math.max(0, Math.round(n))) : 0;
}
/** Notes come in order, whichever boss is beaten. The next one, if any is left. */
export function earnNote(c: Collection): string | null {
  const n = notesOf(c), note = c.notes?.[n] ?? null;
  if (note) store(NOTES, { ...stored<Record<string, unknown>>(NOTES, {}), [c.id]: n + 1 });
  return note;
}

export const dailyLog = (today: string): DailyLog => readDaily(stored<unknown>(DAILY, null), today);
export const keepDaily = (log: DailyLog): void => store(DAILY, log);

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

const MIXES = 'interlock.mixes';
/** Names of hung paintings that have a borrowed part. */
export const mixes = (): Record<string, string> => stored(MIXES, {});
/** A painting hangs under the name of its last mix, or its own. */
export function nameMix(id: string, name: string | null): void {
  const { [id]: _, ...rest } = mixes();
  store(MIXES, name ? { ...rest, [id]: name } : rest);
}

interface Wardrobe { bosses: number; look: Worn; mine: Mine }
export function wardrobe(): Wardrobe {
  const w = stored<Partial<Wardrobe>>(LOOKS, {}), bosses = Number.isFinite(w.bosses) ? Math.max(0, w.bosses!) : 0, have = unlocked(bosses);
  // Looks from before the painted ones, or not yet earned, fall back to the first.
  const mine = isMine(w.mine) && have.includes(w.mine.brush) ? w.mine : firstMine();
  return { bosses, look: w.look === 'mine' || (isLook(w.look) && have.includes(w.look)) ? w.look : 'monet', mine };
}
export const keepLook = (look: Worn): void => store(LOOKS, { ...wardrobe(), look });
export const keepMine = (mine: Mine): void => store(LOOKS, { ...wardrobe(), mine, look: 'mine' });
/** Counts a defeated boss and says which look it hands over, if any is left. */
export function bossDown(): LookId | null {
  const w = wardrobe(), had = unlocked(w.bosses).length, now = unlocked(w.bosses + 1);
  store(LOOKS, { ...w, bosses: w.bosses + 1 });
  return now.length > had ? now[now.length - 1]! : null;
}

/** What counts toward the paintbox points: bosses beaten, paintings hung, and those hung in gold. */
export function progress(): Progress {
  const g = Object.values(gallery());
  return { bosses: wardrobe().bosses, hung: g.length, gold: g.filter((f) => f === 'gold').length };
}

const FEATS = 'interlock.feats';
/** What opens the starts: bosses and gold frames as counted elsewhere, and the furthest boss and a clean painting kept here. */
export function feats(): Feats {
  const f = stored<Partial<Feats>>(FEATS, {}), p = progress();
  return { bosses: p.bosses, gold: p.gold, furthest: Number.isFinite(f.furthest) ? Math.max(0, Math.min(3, Math.floor(f.furthest!))) : 0, clean: f.clean === true };
}
/** Keeps what a painting did. */
export function noteFeats(furthest: number, clean: boolean): void {
  const f = feats();
  store(FEATS, { furthest: Math.max(f.furthest, furthest), clean: f.clean || clean });
}
/** Starts open now that were not open before. */
export const opened = (before: Feats, now = feats()): Start[] => STARTS.filter((s) => !s.open(before) && s.open(now));

export const logPainting = (entry: object): void => store(PAINTINGS, [...stored<object[]>(PAINTINGS, []).slice(-199), entry]);

const TWISTS = 'interlock.twists', MUSEUM = 'interlock.museum';
/** Ideas on trial that are switched on, and those every campaign has. The address can add more with ?try=. */
export const twists = (): Set<TwistId> => new Set([...readTwists(stored<unknown>(TWISTS, []), typeof location === 'undefined' ? '' : location.search), ...BUILT_IN]);
export const trying = (id: TwistId): boolean => twists().has(id);
export const keepTwists = (on: Iterable<TwistId>): void => store(TWISTS, [...on].filter((id) => !BUILT_IN.includes(id)));
/** Hours that have passed, as far as the museum knows: ?visitors=H pretends more have. */
export const museumNow = (): number => Date.now() + (typeof location === 'undefined' ? 0 : Math.max(0, Number(new URLSearchParams(location.search).get('visitors')) || 0) * 3.6e6);
export const readMuseumStore = (): Museum => readMuseum(stored<unknown>(MUSEUM, null), museumNow());
export const keepMuseum = (m: Museum): void => store(MUSEUM, m);

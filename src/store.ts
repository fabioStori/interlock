// What is kept between visits, all in local storage.
import type { Save } from './core/campaign';
import { besides, BUILDINGS, COSTS, DECOR, LEVEL_COSTS, levelOf, MAX_LEVEL, pair, readSalon, SLOTS, type Building, type Hung, type Upgradable } from './museum/world';
import type { RoundSnap } from './core/round';
import { collection, EXHIBITION, exhibitionOpen, type Collection } from './core/collections';
import { readDaily, type DailyLog } from './core/daily';
import { isDifficulty, MASTER_STEP, rulesOf, stepRules, TOP_STEP, type DifficultyId, type Rules } from './core/difficulty';
import { curio } from './core/items';
import type { Progress } from './core/paintbox';
import { addPast, before, readBefore, readPast, type Before, type Past } from './core/progress';
import { isStart, presetOpen, STARTS, type Start, type StartId } from './core/starts';
import { BUILT_IN, readTwists, type TwistId } from './core/twists';
import { firstMine, isLook, isMine, unlocked, type LookId, type Mine, type Worn } from './view/looks';
import { doneOf, isRestored, readRestore, type RestoreState, type Step } from './core/restore';
import { deliver, readLetters, type Facts, type Letters } from './core/letters';

/** A stored value that may be missing, blocked or malformed. */
export function stored<T>(key: string, fallback: T): T {
  try { return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? fallback; } catch { return fallback; }
}
export function store(key: string, value: unknown): void { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } }

/** The furthest arcade round reached. */
export const FURTHEST = 'interlock.furthest', ARCADE_SKIP = 'interlock.arcadeSkip';
export const BEST = 'interlock.best', LOG = 'interlock.rounds', TAUGHT = 'interlock.taught', PAINTINGS = 'interlock.paintings', MUSIC = 'interlock.music';
/** The last custom setup, as an address. */
export const CUSTOM = 'interlock.custom';
const SAVE = 'interlock.save', GALLERY = 'interlock.gallery', LOOKS = 'interlock.looks', KEEPSAKE = 'interlock.keepsake', PAINTBOX = 'interlock.paintbox', PACK = 'interlock.pack', TIPS = 'interlock.tips', CHOICE = 'interlock.campaign', NOTES = 'interlock.notes', DAILY = 'interlock.daily';

export const readSave = (): Save | null => stored<Save | null>(SAVE, null);
export const writeSave = (s: Save | null): void => store(SAVE, s);
/** A campaign painting left mid-level: which campaign, painting and level, and the round as it was. */
export interface MidSave { seed: number; index: number; art: number; level: number; round: RoundSnap }
const MID = 'interlock.midlevel';
export const readMid = (): MidSave | null => stored<MidSave | null>(MID, null);
export const writeMid = (m: MidSave | null): void => { if (m || localStorage.getItem(MID) !== null) store(MID, m); };

/** Tools kept for good. An older version kept a single one under another name. */
export function paintbox(): string[] {
  const list = stored<unknown>(PAINTBOX, []), old = stored<unknown>(KEEPSAKE, null);
  return [...new Set([...(Array.isArray(list) ? list : []), old])].filter((id): id is string => typeof id === 'string' && !!curio(id));
}
export const keep = (ids: readonly string[]): void => { store(PAINTBOX, [...new Set(ids)]); store(KEEPSAKE, null); };
/** What was packed last time. */
export const lastPack = (): unknown => stored<unknown>(PACK, null);
export const keepPack = (p: object): void => store(PACK, p);

/** How a campaign begins: a preset, a paintbox packed by points, or nothing (Bare canvas). */
export type BeginWith = StartId | 'custom' | null;
/** How the last campaign was set up: its difficulty, its collection, the player's own rules, and how it began. The Studio Painter is the ladder, at `step`. */
export interface Choice { difficulty: DifficultyId; own: unknown; collection: string; start: BeginWith; levels: number; step: number }
/** The rules a choice gives. */
export const choiceRules = (c: Choice): Rules => (c.difficulty === 'studio' ? stepRules(c.step) : rulesOf(c.difficulty, c.own));
export function lastChoice(): Choice {
  const kept = keptOpen(), c = stored<Partial<Choice>>(CHOICE, {}), owned = paintbox();
  const start = c.start === 'custom' && canPack() ? 'custom' : isStart(c.start) && presetOpen(STARTS.find((s) => s.id === c.start)!, owned, kept) ? c.start : null;
  const top = topStep(), master = c.difficulty === 'master', step = master ? Math.min(MASTER_STEP, top) : typeof c.step === 'number' && Number.isFinite(c.step) ? Math.min(top, Math.max(0, Math.round(c.step))) : top;
  // Old Master is step 4 of the ladder now.
  return { difficulty: isDifficulty(c.difficulty) && !master ? c.difficulty : 'studio', own: c.own ?? null, step, collection: c.collection === EXHIBITION.id && !exhibitionOpen(wonIn()) ? 'all' : collection(c.collection).id, start, levels: c.levels === 1 || c.levels === 2 ? c.levels : 3 };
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

/** What counts toward the paintbox points: bosses beaten, paintings hung, those hung in gold, and letters answered. */
export function progress(): Progress {
  const g = Object.values(gallery());
  return { bosses: wardrobe().bosses, hung: g.length, gold: g.filter((f) => f === 'gold').length, letters: letters().answered.length };
}

/** Custom is offered once there is something to pack it with: a tool kept, or points earned. */
export const canPack = (): boolean => { const p = progress(); return paintbox().length > 0 || p.bosses > 0 || p.hung > 0; };

const FEATS = 'interlock.feats', KEPT_OPEN = 'interlock.presets', SEEN = 'interlock.presets-seen';
/** Before v0.47 presets opened by what a player had done. */
const OLD_OPENS: Record<StartId, (f: { bosses: number; gold: number; furthest: number; clean: boolean }) => boolean> = {
  apprentice: () => true, mosaicist: () => true, miniaturist: (f) => f.furthest >= 1, watercolourist: (f) => f.furthest >= 2,
  restorer: (f) => f.clean, framer: (f) => f.gold >= 5, copyist: (f) => f.furthest >= 3, action: (f) => f.bosses >= 10,
};
/** Presets a player opened before v0.47 stay open. Worked out once, the first time it is asked. */
export function keptOpen(): StartId[] {
  const v = stored<unknown>(KEPT_OPEN, null);
  if (Array.isArray(v)) return v.filter(isStart);
  const c = stored<Partial<Choice> | null>(CHOICE, null), p = progress(), played = c !== null || p.bosses > 0 || p.hung > 0;
  const f = stored<{ furthest?: number; clean?: boolean }>(FEATS, {}), was = { bosses: p.bosses, gold: p.gold, furthest: Number(f.furthest) || 0, clean: f.clean === true };
  const kept = played ? STARTS.filter((s) => OLD_OPENS[s.id](was)).map((s) => s.id) : [];
  store(KEPT_OPEN, kept);
  store(SEEN, openPresets(kept).map((s) => s.id));
  // A paintbox used to come with any start: whoever packed one with Bare canvas goes on with Custom.
  if (c && !c.start && canPack()) store(CHOICE, { ...c, start: 'custom' });
  return kept;
}
/** The presets open now. */
export const openPresets = (kept = keptOpen(), owned = paintbox()): Start[] => STARTS.filter((s) => presetOpen(s, owned, kept));
/** Presets opened since the last time the setup was shown; this time counts as seen. */
export function newPresets(): StartId[] {
  const seen = stored<unknown>(SEEN, []), open = openPresets().map((s) => s.id);
  store(SEEN, open);
  return Array.isArray(seen) ? open.filter((id) => !seen.includes(id)) : [];
}

const PAST = 'interlock.past', WON = 'interlock.won', BEFORE = 'interlock.before', STEP = 'interlock.step';
/** One more than the highest step won, so 0 before any; past the top step, the ladder is climbed. Before the ladder, a Studio win opens step 1 and an Old Master win step 5. */
function climbed(): number {
  const v = stored<unknown>(STEP, null);
  if (typeof v === 'number' && Number.isFinite(v)) return Math.min(TOP_STEP + 1, Math.max(0, Math.round(v)));
  const won = pastCampaigns().filter((p) => p.won).map((p) => p.rules);
  return won.includes('Old Master') ? MASTER_STEP + 1 : won.includes('Studio Painter') ? 1 : 0;
}
/** The highest step open. */
export const topStep = (): number => Math.min(TOP_STEP, climbed());
/** Whether the top step has been won. */
export const ladderClimbed = (): boolean => climbed() > TOP_STEP;
/** After a win at `step`: the next step opens if this was the highest open. The step opened, or null. */
export function climb(step: number): number | 'top' | null {
  const was = climbed();
  if (step + 1 <= was) return null;
  store(STEP, Math.min(TOP_STEP + 1, step + 1));
  const c = stored<Partial<Choice>>(CHOICE, {});
  if (c.difficulty === 'studio' && c.step === step && step < TOP_STEP) store(CHOICE, { ...c, step: step + 1 });
  return step < TOP_STEP ? step + 1 : 'top';
}
const FRAMED = 'interlock.framed', BEST_STEP = 'interlock.best-step';
/** Steps kept by key, from 1 to the top step. */
const steps = (key: string): Record<string, number> => {
  const v = stored<unknown>(key, {});
  return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, n]) => Number.isInteger(n) && n >= 1 && n <= TOP_STEP)) as Record<string, number> : {};
};
const raise = (key: string, id: string, step: number): boolean => { const s = steps(key); if (step < 1 || step <= (s[id] ?? 0)) return false; store(key, { ...s, [id]: Math.min(TOP_STEP, step) }); return true; };
/** The best step each painting was hung at, for its frame in the gallery. */
export const framed = (): Record<string, number> => steps(FRAMED);
export const frameAt = (id: string, step: number): boolean => raise(FRAMED, id, step);
/** The highest step won with each way of beginning: a preset, 'bare' or 'custom'. */
export const bestSteps = (): Record<string, number> => steps(BEST_STEP);
export const bestAt = (begun: string, step: number): boolean => raise(BEST_STEP, begun, step);
/** Campaigns played to their end, oldest first. */
export const pastCampaigns = (): Past[] => readPast(stored<unknown>(PAST, []));
export const keepPast = (p: Past): void => store(PAST, addPast(pastCampaigns(), p));
/** Collections a campaign was won in, alone or for two on this device. */
export const wonIn = (): string[] => { const v = stored<unknown>(WON, []); return Array.isArray(v) ? v.filter((id): id is string => typeof id === 'string') : []; };
/** Notes a collection won; true if it is the first time. */
export function winIn(id: string): boolean { const w = wonIn(); if (w.includes(id)) return false; store(WON, [...w, id]); return true; }
/** Where progress stood as the campaign began. */
export const markBefore = (): void => store(BEFORE, before(progress(), Object.keys(gallery()), framed()));
export const readBeforeStore = (): Before | null => readBefore(stored<unknown>(BEFORE, null));

export const logPainting = (entry: object): void => store(PAINTINGS, [...stored<object[]>(PAINTINGS, []).slice(-199), entry]);
/** What has been played here, to save as a file and send to whoever runs a playtest: past campaigns, the last 200 campaign
 *  paintings, the last Arcade rounds, the ladder and the gallery. Nothing about the player but their play. */
export function playRecord(version: string): object {
  const hung = gallery();
  const restoration = restoreState();
  return {
    game: 'Interlock', version, saved: new Date().toISOString(),
    ladder: { open: topStep(), climbed: ladderClimbed() },
    gallery: { hung: Object.keys(hung).length, gold: Object.values(hung).filter((f) => f === 'gold').length },
    restoration: { ready: restoration.ready, restored: Object.keys(hung).filter((id) => isRestored(restoration, id)).length },
    campaigns: pastCampaigns(), paintings: stored<unknown[]>(PAINTINGS, []), rounds: stored<unknown[]>(LOG, []),
  };
}

/** The ideas every campaign has. The idea on trial (briefs) is hidden now: switches kept in an old save
 *  (interlock.twists) are left alone and ignored, and only the address can still try one, with ?try=. */
export const twists = (): Set<TwistId> => new Set([...readTwists([], typeof location === 'undefined' ? '' : location.search), ...BUILT_IN]);

/** Restoration steps, kept separately from campaigns and keyed by stable painting ID. */
const RESTORE = 'interlock.restore';
export const restoreState = (): RestoreState => readRestore(stored<unknown>(RESTORE, null));
export const keepRestore = (state: RestoreState): void => store(RESTORE, state);

/** The museum's own save: for now, the patron's letters and what was done for them. */
const MUSEUM = 'interlock.museum2';
export const letters = (): Letters => readLetters(stored<{ letters?: unknown }>(MUSEUM, {}).letters);
export const keepLetters = (l: Letters): void => store(MUSEUM, { ...stored<object>(MUSEUM, {}), letters: l });
/** The great hall's wall: a painting id or null for each place. */
export const salon = (): (string | null)[] => readSalon(stored<{ salon?: unknown }>(MUSEUM, {}).salon);
export const keepSalon = (wall: readonly (string | null)[]): void => store(MUSEUM, { ...stored<object>(MUSEUM, {}), salon: wall });
/** The front doors can open for an hour: once after each campaign. */
export const doorsReady = (): boolean => stored<{ doors?: unknown }>(MUSEUM, {}).doors !== false;
const keepDoors = (open: boolean): void => store(MUSEUM, { ...stored<object>(MUSEUM, {}), doors: open });
/** What the visitors have left in the donation box, in all. */
export const donations = (): number => { const n = stored<{ box?: unknown }>(MUSEUM, {}).box; return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; };
/** What the museum keeps count of for the letters and the critic: opening hours held, talks given to visitors, the most wishes met in an hour. */
export function hourStats(): { hours: number; talks: number; bestWishes: number } {
  const m = stored<{ hours?: unknown; talks?: unknown; bestWishes?: unknown }>(MUSEUM, {}), n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  return { hours: n(m.hours), talks: n(m.talks), bestWishes: n(m.bestWishes) };
}
/** An opening hour is over: the doors stay shut until the next campaign, the box holds what was given, and the hour is counted. */
export const hourDone = (given: number, hour: { wishes?: number; talked?: boolean } = {}): void => {
  const was = hourStats();
  store(MUSEUM, { ...stored<object>(MUSEUM, {}), box: donations() + Math.max(0, Math.floor(given)), hours: was.hours + 1, talks: was.talks + (hour.talked ? 1 : 0), bestWishes: Math.max(was.bestWishes, Math.floor(hour.wishes ?? 0)) });
  keepDoors(false);
};
/** How far each room is done up. */
export const levels = (): Partial<Record<Upgradable, number>> => { const l = stored<{ levels?: unknown }>(MUSEUM, {}).levels; return l && typeof l === 'object' ? (l as Partial<Record<Upgradable, number>>) : {}; };
/** Does a room up one level with what is in the donation box. False if it is at the top or the box holds too little. */
export function upgrade(room: Upgradable): boolean {
  const l = levels(), now = levelOf(l, room), box = donations();
  if (now >= MAX_LEVEL) return false;
  const cost = LEVEL_COSTS[(now + 1) as 2 | 3];
  if (box < cost) return false;
  store(MUSEUM, { ...stored<object>(MUSEUM, {}), levels: { ...l, [room]: now + 1 }, box: box - cost });
  return true;
}
/** The decor bought. */
export const decor = (): Set<string> => { const d = stored<{ decor?: unknown }>(MUSEUM, {}).decor; return new Set(Array.isArray(d) ? d.filter((x): x is string => typeof x === 'string' && DECOR.some((k) => k.id === x)) : []); };
/** Buys a piece of decor with what is in the donation box. False if it is bought already or the box holds too little. */
export function buyDecor(id: string): boolean {
  const d = DECOR.find((k) => k.id === id), has = decor(), box = donations();
  if (!d || has.has(id) || box < d.cost) return false;
  store(MUSEUM, { ...stored<object>(MUSEUM, {}), decor: [...has, id], box: box - d.cost });
  return true;
}
/** The painting found in Henry's crate, once it is opened. */
export const crateArt = (): string | null => { const c = stored<{ crate?: unknown }>(MUSEUM, {}).crate; return typeof c === 'string' && c ? c : null; };
/**
 * Opens Henry's crate: the painting in it hangs in the gallery in a patched frame, needing every treatment there is.
 * pick chooses it from the paintings not hanging yet. Null if the crate was opened before or nothing is left to find.
 */
export function openCrate(pick: (free: readonly string[]) => string | null, all: readonly string[], plan: readonly Step[]): string | null {
  if (crateArt()) return null;
  const g = gallery(), id = pick(all.filter((a) => !g[a]));
  if (!id) return null;
  hang(id, 'patched');
  const r = restoreState();
  keepRestore({ ...r, paintings: { ...r.paintings, [id]: { done: 0, plan: [...plan] } } });
  store(MUSEUM, { ...stored<object>(MUSEUM, {}), crate: id });
  return id;
}
/**
 * The rooms built with donations. A museum from before rooms were built keeps what it used: the great hall if a painting
 * hangs on its wall, the lecture corner if a talk was given there.
 */
export function built(): Set<Building> {
  const m = stored<{ built?: unknown; salon?: unknown; talk?: unknown }>(MUSEUM, {}), out = new Set<Building>();
  if (Array.isArray(m.built)) for (const b of m.built) if ((BUILDINGS as readonly unknown[]).includes(b)) out.add(b as Building);
  if (m.built === undefined) { if (readSalon(m.salon).some(Boolean)) out.add('salon'); if (m.talk) out.add('lecture'); }
  return out;
}
/** Builds a room with what is in the donation box. False if it is built already or the box holds too little. */
export function build(room: Building): boolean {
  const has = built(), box = donations();
  if (has.has(room) || box < COSTS[room]) return false;
  store(MUSEUM, { ...stored<object>(MUSEUM, {}), built: [...has, room], box: box - COSTS[room] });
  return true;
}
/** The gallery talk's choices: the timing allowance from the check, one lane, and the slower tempo. */
export function talkSettings(): { offset: number; oneLane: boolean; slow: boolean } {
  const t = stored<{ talk?: { offset?: unknown; oneLane?: unknown; slow?: unknown } }>(MUSEUM, {}).talk ?? {};
  const offset = typeof t.offset === 'number' && Number.isFinite(t.offset) ? Math.max(-0.25, Math.min(0.25, t.offset)) : 0;
  return { offset, oneLane: t.oneLane === true, slow: t.slow === true };
}
export const keepTalk = (t: { offset: number; oneLane: boolean; slow: boolean }): void => store(MUSEUM, { ...stored<object>(MUSEUM, {}), talk: t });
/** A campaign ended: the next letter may come, and the doors can open again. */
export const letterAfterCampaign = (): void => { const was = letters(), now = deliver(was); if (now !== was) keepLetters(now); keepDoors(true); };
/** What the letters can check, as things stand. art, the paintings, tells which on the great hall's wall go together. */
export function letterFacts(art: readonly Hung[] = []): Facts {
  const g = gallery(), r = restoreState(), wall = built().has('salon') ? salon() : [], crate = crateArt();
  const on = (i: number) => { const id = wall[i]; return id && g[id] ? art.find((a) => a.id === id) ?? null : null; };
  let cords = 0;
  for (let i = 0; i < SLOTS; i++) { const a = on(i), j = besides(i).find((k) => k > i), b = j === undefined ? null : on(j); if (a && b && pair(a, b)) cords++; }
  return {
    restored: Object.keys(g).filter((id) => doneOf(r, id) > 0).length, hung: Object.keys(g).length, gold: Object.values(g).filter((f) => f === 'gold').length, won: wonIn().length, seen: letters().seen,
    ...hourStats(), fullyRestored: Object.keys(g).filter((id) => isRestored(r, id)).length, cords, built: [...built()],
    crate: { opened: !!crate, restored: !!crate && isRestored(r, crate), inGreatHall: !!crate && wall.includes(crate) },
  };
}

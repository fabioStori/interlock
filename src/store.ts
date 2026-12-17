// What is kept between visits, all in local storage.
import { CANVAS_KINDS, type CanvasKind, type Save } from './core/campaign';
import { sealOf } from './core/traits';
import type { RoundSnap } from './core/round';
import { collection, EXHIBITION, exhibitionOpen, type Collection } from './core/collections';
import { readDaily, type DailyLog } from './core/daily';
import { isDifficulty, MASTER_STEP, rulesOf, stepRules, TOP_STEP, type DifficultyId, type Rules } from './core/difficulty';
import { curio, shelvesOf } from './core/items';
import type { Progress } from './core/paintbox';
import { addPast, before, readBefore, readPast, type Before, type Past } from './core/progress';
import { allBut, CHOOSABLE, choicesFor, choosableOf, isCanvasId, isOpened, offerOf, readOpened, ready, schoolsOpen, type Deeds, type Opened, type Opening } from './core/opens';
import { deedDone, isStart, NO_FEATS, presetOpen, STARTS, type Feats, type Start, type StartId } from './core/starts';
import { BUILT_IN, readTwists, type TwistId } from './core/twists';
import { firstMine, isLook, isMine, unlocked, type LookId, type Mine, type Worn } from './view/looks';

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
export interface Choice { difficulty: DifficultyId; own: unknown; collection: string; start: BeginWith; levels: number; step: number; /** A collection won whose seal lends its way (v0.112). */ seal: string | null }
/** The rules a choice gives. */
export const choiceRules = (c: Choice): Rules => (c.difficulty === 'studio' ? stepRules(c.step) : rulesOf(c.difficulty, c.own));
export function lastChoice(): Choice {
  const kept = keptOpen(), c = stored<Partial<Choice>>(CHOICE, {}), owned = paintbox();
  const start = c.start === 'custom' && canPack() ? 'custom' : isStart(c.start) && presetOpen(STARTS.find((s) => s.id === c.start)!, owned, kept, feats()) ? c.start : null; // a preset opened by its deed stays chosen too
  const top = topStep(), master = c.difficulty === 'master', step = master ? Math.min(MASTER_STEP, top) : typeof c.step === 'number' && Number.isFinite(c.step) ? Math.min(top, Math.max(0, Math.round(c.step))) : top;
  // Old Master is step 4 of the ladder now.
  return { difficulty: isDifficulty(c.difficulty) && !master ? c.difficulty : 'studio', own: c.own ?? null, step, collection: c.collection === EXHIBITION.id && !exhibitionOpen(wonIn()) ? 'all' : collection(c.collection).id, start, levels: c.levels === 1 || c.levels === 2 ? c.levels : 3, seal: typeof c.seal === 'string' && sealOf(c.seal) && wonIn().includes(c.seal) ? c.seal : null };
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
  return { bosses: wardrobe().bosses, hung: g.length, gold: g.filter((f) => f === 'gold').length, letters: lettersAnswered() };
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
// ---- deeds that open presets (v0.110)
const DEEDS = 'interlock.deeds', TOLD = 'interlock.presets-told';
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : 0);
/** What has been done, for the presets' deeds. */
export function feats(): Feats {
  const f = stored<Partial<Feats>>(DEEDS, {}), p = progress();
  return { ...NO_FEATS, group: count(f.group), clean: count(f.clean), spare: count(f.spare), hung: p.hung, gold: p.gold, bosses: p.bosses, step: Math.max(0, ...Object.values(framed())) };
}
/** A deed done in play: kept if it beats the best so far. */
export function noteFeat(key: 'group' | 'spare', v: number): void {
  const f = stored<Partial<Feats>>(DEEDS, {});
  if (v > count(f[key])) store(DEEDS, { ...f, [key]: v });
}
/** One more painting hung with no mistakes. */
export function cleanPainting(): void { const f = stored<Partial<Feats>>(DEEDS, {}); store(DEEDS, { ...f, clean: count(f.clean) + 1 }); }
/** A preset a deed has opened and no card has told yet; told now, one a card (one thing at a time). Those opened by their tools are told where the tools are kept. */
export function tellPresets(): Start[] {
  const f = feats(), owned = paintbox(), kept = keptOpen(), byDeed = STARTS.filter((s) => !s.always && !kept.includes(s.id) && !s.tools.every((id) => owned.includes(id)) && deedDone(s, f));
  const was = stored<unknown>(TOLD, null), told = Array.isArray(was) ? was : null;
  if (!told) { store(TOLD, byDeed.map((s) => s.id)); return []; } // the first time asked, what was open already is not news
  const now = byDeed.filter((s) => !told.includes(s.id)).slice(0, 1);
  if (now.length) store(TOLD, [...told, now[0]!.id]);
  return now;
}
/** The first time v0.110 runs, presets a deed opened already are noted as told: not news. Later, nothing. */
export const seedTold = (): void => { if (stored<unknown>(TOLD, null) === null) tellPresets(); };
/** The presets open now. */
export const openPresets = (kept = keptOpen(), owned = paintbox(), f = feats()): Start[] => STARTS.filter((s) => presetOpen(s, owned, kept, f));
/** Presets opened since the last time the setup was shown; this time counts as seen. */
export function newPresets(): StartId[] {
  const seen = stored<unknown>(SEEN, []), open = openPresets().map((s) => s.id);
  store(SEEN, open);
  // seen here, marked New: no card need tell it after (v0.110)
  const told = stored<unknown>(TOLD, null);
  if (Array.isArray(told)) store(TOLD, [...new Set([...told, ...open])]);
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
// ---- seals (v0.112): a painting hung in a campaign begun with a seal carries that seal
const SEALED = 'interlock.sealed';
/** The seal on each painting hung with one: the latest. */
export const sealed = (): Record<string, string> => { const v = stored<Record<string, unknown>>(SEALED, {}); return Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter((e): e is [string, string] => typeof e[1] === 'string' && !!sealOf(e[1]))); };
export const sealHung = (id: string, seal: string): void => { if (sealOf(seal)) store(SEALED, { ...sealed(), [id]: seal }); };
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
  return {
    game: 'Interlock', version, saved: new Date().toISOString(),
    ladder: { open: topStep(), climbed: ladderClimbed() },
    gallery: { hung: Object.keys(hung).length, gold: Object.values(hung).filter((f) => f === 'gold').length },
    campaigns: pastCampaigns(), paintings: stored<unknown[]>(PAINTINGS, []), rounds: stored<unknown[]>(LOG, []),
  };
}

/** The ideas every campaign has. The idea on trial (briefs) is hidden now: switches kept in an old save
 *  (interlock.twists) are left alone and ignored, and only the address can still try one, with ?try=. */
export const twists = (): Set<TwistId> => new Set([...readTwists([], typeof location === 'undefined' ? '' : location.search), ...BUILT_IN]);

const OPENED = 'interlock.opened', OPENED_NEW = 'interlock.opened-new';
/** Played here before the ways to play opened one at a time (v0.107): a campaign set up, a painting hung, an Arcade round, a daily or a game of Custom. The tutorial alone is not playing before. */
const playedBefore = (): boolean => [CHOICE, LOG, DAILY, PAST, BEST, CUSTOM, FURTHEST, PAINTBOX, WON, STEP, 'interlock.museum2'].some((k) => { try { return localStorage.getItem(k) !== null; } catch { return false; } }) || Object.keys(gallery()).length > 0;
/** What is open. The first time it is asked, players from before get everything, for nothing earned is taken away. */
export function opened(): Opened {
  const v = readOpened(stored<unknown>(OPENED, null));
  if (v !== null) return v;
  const now: Opened = playedBefore() ? 'all' : [];
  store(OPENED, now);
  return now;
}
/** What has been done, for what opens. */
export const deeds = (): Deeds => { const past = pastCampaigns(); return { hung: Object.keys(gallery()).length, bosses: wardrobe().bosses, ended: past.length, won: past.filter((p) => p.won).length }; };
/** Opens whatever its deeds have earned; what opened now, to be told. */
export function openNow(): Opening[] {
  const was = opened(), now = ready(deeds(), was);
  if (!now.length || was === 'all') return [];
  store(OPENED, [...was, ...now.map((o) => o.id)]);
  store(OPENED_NEW, [...freshlyOpened(), ...now.map((o) => o.id)]);
  return now;
}
/** Opened and not yet tried: the menu marks them New. */
export const freshlyOpened = (): string[] => { const v = stored<unknown>(OPENED_NEW, []); return Array.isArray(v) ? v.filter((id): id is string => typeof id === 'string') : []; };
export const tried = (id: string): void => { const f = freshlyOpened(); if (f.includes(id)) store(OPENED_NEW, f.filter((x) => x !== id)); };

// ---- choose what opens next (v0.109)
const OFFER = 'interlock.offer', KEPT_PLAYED = 'interlock.opened-played';
/** The choice a campaign's end gave: what it offers, how many may still be chosen, and what was. `from` is the campaign's seed, so one end gives one choice. */
export interface OpenChoice { from: number; ids: string[]; left: number; chosen: string[] }
const readOffer = (): OpenChoice | null => {
  const v = stored<Partial<OpenChoice> | null>(OFFER, null);
  if (!v || typeof v.from !== 'number' || !Array.isArray(v.ids) || typeof v.left !== 'number') return null;
  const ids = v.ids.filter((id): id is string => typeof id === 'string' && !!choosableOf(id));
  return { from: v.from, ids, left: Math.max(0, Math.min(ids.length, Math.round(v.left))), chosen: Array.isArray(v.chosen) ? v.chosen.filter((id): id is string => ids.includes(id)) : [] };
};
/** What is open now, with every collection already played here kept open (for players who began between v0.107 and v0.109: nothing earned is taken away). */
export function openedNow(): Opened {
  const was = opened();
  if (was === 'all' || stored<boolean>(KEPT_PLAYED, false)) return was;
  const played = [...pastCampaigns().map((p) => p.collection), readSave()?.collection, ...wonIn()].map((id) => `collection:${id}`).filter((id) => choosableOf(id) && !isOpened(id, was));
  const now = [...was, ...new Set(played)];
  store(OPENED, now); store(KEPT_PLAYED, true);
  return now;
}
const CANVASES = 'interlock.canvases';
/** What is open, as a list: for a player from before, everything but the canvases, and those they chose (v0.111). */
export function openedList(): readonly string[] {
  const o = openedNow();
  if (o !== 'all') return o;
  const v = stored<unknown>(CANVASES, []);
  return allBut(Array.isArray(v) ? v.filter((id): id is string => typeof id === 'string') : []);
}
/** The new kinds of canvas open, for a campaign beginning now. */
export const canvasKindsOpen = (): CanvasKind[] => { const o = openedList(); return CANVAS_KINDS.filter((k) => isOpened(`canvas:${k}`, o)); };
/** The choice waiting, if any is left to make. */
export const choiceWaiting = (): OpenChoice | null => { const o = readOffer(); return o && o.left > 0 && o.ids.some((id) => !o.chosen.includes(id)) ? o : null; };
/** A campaign ended: its choice, made once per campaign. A choice still waiting gains this one's picks instead (at most all it offers). Null when nothing is closed. */
export function offerAfter(seed: number, won: boolean): OpenChoice | null {
  const was = openedList(), now = readOffer();
  if (now && now.from === seed) return now;
  const waiting = choiceWaiting();
  if (waiting) {
    // its picks add up; past the tiles left, more closed things join it, so no pick is lost
    const want = waiting.left + choicesFor(won), unchosen = waiting.ids.length - waiting.chosen.length;
    const ids = want <= unchosen ? waiting.ids : [...waiting.ids, ...offerOf(was, seed, CHOOSABLE.length).filter((id) => !waiting.ids.includes(id)).slice(0, want - unchosen)];
    const o = { ...waiting, ids, from: seed, left: Math.min(want, ids.length - waiting.chosen.length) };
    store(OFFER, o);
    return o;
  }
  const ids = offerOf(was, seed);
  if (!ids.length) return null;
  const o: OpenChoice = { from: seed, ids, left: Math.min(ids.length, choicesFor(won)), chosen: [] };
  store(OFFER, o);
  return o;
}
/** Opens one of the things offered; the offer as it stands after. */
export function chooseOpen(id: string): OpenChoice | null {
  const o = readOffer(), was = openedNow();
  if (!o || o.left <= 0 || !o.ids.includes(id) || o.chosen.includes(id) || (was === 'all' && !isCanvasId(id))) return o;
  if (was === 'all') store(CANVASES, [...new Set([...openedList().filter(isCanvasId), id])]); // a player from before keeps 'all', and the canvases beside it
  else if (!isOpened(id, was)) store(OPENED, [...was, id]);
  if (id.startsWith('collection:')) store(OPENED_NEW, [...freshlyOpened(), id]); // marked New on the setup until played
  const after = { ...o, left: o.left - 1, chosen: [...o.chosen, id] };
  store(OFFER, after);
  return after;
}
/** The schools a new campaign's shop has; null for all. */
export const shopSchools = () => schoolsOpen(openedNow());
/** Whether a campaign's shop can offer this tool now: one of its schools is open. */
export const canKeep = (tool: string): boolean => { const s = shopSchools(); return !s || shelvesOf(tool).some((x) => s.includes(x)); };

/** Letters answered in the museum before it was put away (v0.106): their paintbox points are kept, since nothing earned is taken away. */
const lettersAnswered = (): number => { const a = stored<{ letters?: { answered?: unknown } }>('interlock.museum2', {}).letters?.answered; return Array.isArray(a) ? a.length : 0; };

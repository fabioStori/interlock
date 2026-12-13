// The daily challenge: one game a day, the same for everybody, drawn from the date alone.
import { ALL_BOSSES, boardLayout, PLAIN, type Custom, type Split } from './custom.ts';
import { CUTS, makeRng } from './cut.ts';
import { BOOSTERS, CURIOS, EYES, curio } from './items.ts';
import type { Shape } from './layout.ts';
import type { Subject } from './marks.ts';

/** The date where the player is, as YYYY-MM-DD. */
export function dayKey(d: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}
/** Days since 1970, or null for a date that does not exist. */
export function dayNumber(day: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const at = Date.parse(`${day}T00:00:00Z`);
  return Number.isFinite(at) && new Date(at).toISOString().startsWith(day) ? Math.round(at / 864e5) : null;
}

interface Subjects { id: string; marks: Partial<Record<Subject, readonly unknown[]>> }
/** Tools that only matter between paintings have nothing to do here. */
const IDLE = ['patron', 'dealer', 'pochade', 'connoisseur', 'infrared', 'society', 'pleinair', 'years', 'thread'];
const RECTS = ['5x6', '5x7', '5x7', '5x8', '6x7', '6x8'];
const ODD: Exclude<Shape, 'rect'>[] = ['frame', 'cross', 'steps', 'tondo', 'arch', 'fan', 'lozenge', 'triptych'];
/** Points asked for each piece. */
const ASK = 280, ASK_BOSS = 230;

function shuffled<T>(list: readonly T[], rng: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
}

/** The game of a day. Every painting comes up once before any comes up again. */
export function daily(day: string, art: readonly Subjects[]): Custom {
  const n = dayNumber(day) ?? 0, seed = (Math.imul(n, 0x9e3779b1) ^ 0x5bd1e995) >>> 1, rng = makeRng(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;
  const cycle = Math.floor(n / art.length), order = shuffled(art.map((_, i) => i), makeRng((Math.imul(cycle, 0x85ebca6b) ^ 0x1b873593) >>> 1));
  const painting = art[order[n % art.length]!]!;
  const odd = rng() < 0.4, board = odd ? pick(ODD) : pick(RECTS), pieces = boardLayout(board)!.cells.length;
  const roll = rng(), split: Split = roll < 0.15 ? '1' : !odd && roll < 0.35 ? 'outside' : '3';
  const boss = rng() < 1 / 3 ? pick(ALL_BOSSES.filter((b) => b.id !== 'forger')).id : null; // the days stay as they were before The Forger
  const suits = (id: string) => { const s = curio(id).subject; return !IDLE.includes(id) && (!s || !!painting.marks[s]?.length); };
  const tools = shuffled([...CURIOS, ...EYES].map((c) => c.id).filter(suits), rng).slice(0, 3);
  const supplies = shuffled(BOOSTERS.map((b) => b.id), rng).slice(0, 2);
  const levels = split === '1' ? 1 : 3;
  return {
    ...PLAIN, art: painting.id, board, split, boss, cut: pick(CUTS), curios: tools, boosters: supplies, seed,
    secs: Math.round((pieces * 4.8) / levels / 5) * 5,
    goal: Math.round((pieces * (boss ? ASK_BOSS : ASK)) / 250) * 250,
  };
}

/** What is kept about the daily challenges: today's best, and the days in a row whose goal was reached. */
/** Days between two missed days that are forgiven: one a week. */
export const MEND_EVERY = 7;
/** Today's best and the row of days the goal was reached. One missed day a week is forgiven: `mended` is the day that last mended a row, and `missed` says the row holds over a day missed. */
export interface DailyLog { day: string; best: number; met: boolean; streak: number; last: string | null; mended: string | null; missed: boolean }
const isDay = (x: unknown): x is string => typeof x === 'string' && dayNumber(x) !== null;
export function readDaily(x: unknown, today: string): DailyLog {
  const o = (x && typeof x === 'object' ? x : {}) as Partial<DailyLog>;
  const last = isDay(o.last) ? o.last : null, mended = isDay(o.mended) ? o.mended : null, now = dayNumber(today)!;
  const gap = last ? now - dayNumber(last)! : Infinity, spare = !mended || now - dayNumber(mended)! >= MEND_EVERY;
  const holds = gap >= 0 && (gap <= 1 || (gap === 2 && spare));
  const streak = holds && Number.isInteger(o.streak) ? Math.max(0, o.streak!) : 0;
  const same = o.day === today;
  return { day: today, best: same && Number.isFinite(o.best) ? Math.max(0, o.best!) : 0, met: same && o.met === true, streak, last: streak ? last : null, mended, missed: !!streak && gap === 2 };
}
/** The log after a finished game of today. */
export function logDaily(log: DailyLog, score: number, met: boolean): DailyLog {
  const first = met && !log.met;
  return { day: log.day, best: Math.max(log.best, score), met: log.met || met, streak: first ? log.streak + 1 : log.streak, last: first ? log.day : log.last, mended: first && log.missed ? log.day : log.mended, missed: first ? false : log.missed };
}

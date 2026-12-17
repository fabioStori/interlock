// Progress across campaigns: what each campaign gave, the next step on each track, and the campaigns played before.
import { curio } from './items.ts';
import { budget, MOST_POINTS, sources, type Progress } from './paintbox.ts';
import { counted, deedSoFar, isStart, missing, NO_FEATS, STARTS, type Feats, type Start, type StartId } from './starts.ts';

/** How a campaign began. */
export type Begun = StartId | 'custom' | 'bare';
/** A campaign played to its end, won or lost. */
export interface Past {
  /** When it ended, as a day: 2026-12-06. */
  day: string;
  collection: string;
  begun: Begun;
  /** The difficulty's name. */
  rules: string;
  /** Paintings whose goal was met. */
  reached: number;
  won: boolean;
  score: number;
  /** Tools held at the end. */
  tools: string[];
}
export const PAST_KEPT = 20;

const isBegun = (x: unknown): x is Begun => x === 'custom' || x === 'bare' || isStart(x);
/** Past campaigns as stored, the ones that can be read. */
export function readPast(x: unknown): Past[] {
  if (!Array.isArray(x)) return [];
  return x.filter((p): p is Past => !!p && typeof p === 'object' && typeof p.day === 'string' && typeof p.collection === 'string' && isBegun(p.begun)
    && typeof p.rules === 'string' && Number.isInteger(p.reached) && typeof p.won === 'boolean' && Number.isFinite(p.score) && Array.isArray(p.tools))
    .map((p) => ({ ...p, tools: p.tools.filter((id) => typeof id === 'string' && !!curio(id)) }))
    .slice(-PAST_KEPT);
}
/** The list with one more at the end, the oldest dropped past the number kept. */
export const addPast = (list: readonly Past[], p: Past): Past[] => [...list, p].slice(-PAST_KEPT);

/** The closed preset nearest to opening: fewest tools still to keep, then in the order presets are listed. */
export function nearestPreset(owned: readonly string[], open: readonly StartId[], canKeep: (tool: string) => boolean = () => true, f: Feats = NO_FEATS): { start: Start; need: string[]; tools: boolean; /** Its deed is further along than its tools: Your progress names that way. */ viaDeed: boolean; deed: { text: string; done: number; need: number } | null } | null {
  // nearest by either way it opens: its tools (only if the shop can offer them now: their school open, v0.109) or its deed (v0.110)
  const shut = STARTS.filter((s) => !open.includes(s.id)).map((start) => {
    const need = missing(start, owned), can = need.every(canKeep), tools = can ? 1 - need.length / start.tools.length : -1;
    const deed = start.deed ? { text: start.deed.text, done: deedSoFar(start, f), need: counted(start) ? start.deed.need : 0 } : null;
    const byDeed = start.deed ? deedSoFar(start, f) / start.deed.need : -1;
    return { start, need, can, deed, viaDeed: byDeed > tools, share: Math.max(tools, byDeed) };
  }).filter((x) => x.share >= 0);
  const near = shut.sort((a, b) => b.share - a.share)[0];
  return near ? { start: near.start, need: near.need, tools: near.can, deed: near.deed, viaDeed: near.viaDeed } : null;
}

/** What progress stood at when a campaign began, to tell what it gave. */
export interface Before { points: number; hung: number; gold: number; ids: string[]; /** The best step each painting was hung at. */ framed?: Record<string, number> }
export const before = (p: Progress, ids: readonly string[], framed: Record<string, number> = {}): Before => ({ points: budget(p), hung: p.hung, gold: p.gold, ids: [...ids], framed: { ...framed } });
export function readBefore(x: unknown): Before | null {
  const b = x as Partial<Before> | null;
  return b && typeof b === 'object' && Number.isInteger(b.points) && Number.isInteger(b.hung) && Number.isInteger(b.gold) && Array.isArray(b.ids) ? b as Before : null;
}

/** The paintbox row: points now, gained, and what gives the next. */
export function pointsLine(p: Progress, was: number | null): string {
  const now = budget(p), gained = was === null ? 0 : Math.max(0, now - was);
  const next = sources(p).filter((s) => s.next !== null);
  const tail = now >= MOST_POINTS ? 'the most there is' : `next: ${next.map((s) => `${s.next} more ${s.next === 1 ? s.one : s.name}`).join(', or ')}`;
  return `${now} of ${MOST_POINTS} points${gained ? ` (+${gained} this campaign)` : ''}; ${tail}`;
}

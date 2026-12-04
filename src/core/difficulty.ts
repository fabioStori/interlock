// How hard a campaign is: what can be held, what is asked, and whether look-alikes are painted in.
export interface Rules {
  /** Tools and supplies that can be held, spare canvases at the start, studies at once, and the highest tool level. */
  tools: number; supplies: number; spares: number; studies: number; level: number;
  /** Percent of the usual goal and clock. */
  goal: number; clock: number;
  /** Look-alike pieces are painted in when a level starts. */
  alike: boolean;
}
export type DifficultyId = 'sunday' | 'studio' | 'master' | 'own';
export interface Difficulty { id: DifficultyId; name: string; text: string }
export const DIFFICULTIES: Difficulty[] = [
  { id: 'sunday', name: 'Sunday Painter', text: 'Longer clocks, lower goals, more room for mistakes' },
  { id: 'studio', name: 'Studio Painter', text: 'The usual rules' },
  { id: 'master', name: 'Old Master', text: 'Higher goals, shorter clocks, less to hold, no look-alikes painted in' },
  { id: 'own', name: 'Your own', text: 'Set every rule yourself' },
];
export const PRESETS: Record<Exclude<DifficultyId, 'own'>, Rules> = {
  sunday: { tools: 5, supplies: 4, spares: 5, studies: 3, level: 3, goal: 70, clock: 120, alike: true },
  studio: { tools: 5, supplies: 3, spares: 3, studies: 2, level: 3, goal: 100, clock: 100, alike: true },
  master: { tools: 4, supplies: 2, spares: 1, studies: 1, level: 2, goal: 120, clock: 85, alike: false },
};
export const USUAL: Rules = PRESETS.studio;

/** The steps of each rule: lowest, highest, and how far one step goes. */
export const STEPS: Record<Exclude<keyof Rules, 'alike'>, readonly [number, number, number]> = {
  tools: [1, 6, 1], supplies: [0, 5, 1], spares: [0, 6, 1], studies: [0, 3, 1], level: [1, 3, 1], goal: [50, 200, 10], clock: [60, 160, 10],
};
export const RULE_NAMES: Record<keyof Rules, string> = {
  tools: 'Tools held', supplies: 'Supplies held', spares: 'Spare canvases', studies: 'Studies at once', level: 'Highest tool level', goal: 'Goals', clock: 'Clocks', alike: 'Look-alikes painted in',
};
export const isDifficulty = (x: unknown): x is DifficultyId => DIFFICULTIES.some((d) => d.id === x);
/** Stored rules, as far as they can be read. */
export function readRules(x: unknown): Rules {
  const o = (x && typeof x === 'object' ? x : {}) as Partial<Record<keyof Rules, unknown>>, out = { ...USUAL };
  for (const k of Object.keys(STEPS) as (keyof typeof STEPS)[]) {
    const [least, most] = STEPS[k], v = o[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.min(most, Math.max(least, Math.round(v)));
  }
  if (typeof o.alike === 'boolean') out.alike = o.alike;
  return out;
}
export const rulesOf = (id: DifficultyId, own: unknown): Rules => (id === 'own' ? readRules(own) : { ...PRESETS[id] });
/** The name of a set of rules. */
export function difficultyOf(r: Rules): Difficulty {
  const same = (a: Rules) => (Object.keys(a) as (keyof Rules)[]).every((k) => a[k] === r[k]);
  return DIFFICULTIES.find((d) => d.id !== 'own' && same(PRESETS[d.id])) ?? DIFFICULTIES[3]!;
}

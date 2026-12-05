// How hard a campaign is: what can be held, what is asked, and whether look-alikes are painted in.
export interface Rules {
  /** Tools and supplies that can be held, and the highest tool level. */
  tools: number; supplies: number; level: number;
  /** Percent of the usual goal and clock. */
  goal: number; clock: number;
  /** Percent of the usual pay after a painting. */
  coins: number;
  /** Seconds between pieces a helper paints in, and between bonus marks given to a loose piece. 0: none. */
  helper: number; gift: number;
  /** Look-alike pieces are painted in when a level starts. */
  alike: boolean;
}
export type DifficultyId = 'sunday' | 'studio' | 'master' | 'own';
export interface Difficulty { id: DifficultyId; name: string; text: string }
export const DIFFICULTIES: Difficulty[] = [
  { id: 'sunday', name: 'Sunday Painter', text: 'Longer clocks, lower goals, more pay, and a helper' },
  { id: 'studio', name: 'Studio Painter', text: 'The usual rules' },
  { id: 'master', name: 'Old Master', text: 'Higher goals, shorter clocks, less to hold, no look-alikes painted in' },
  { id: 'own', name: 'Your own', text: 'Set every rule yourself' },
];
export const PRESETS: Record<Exclude<DifficultyId, 'own'>, Rules> = {
  sunday: { tools: 5, supplies: 4, level: 3, goal: 60, clock: 120, coins: 125, helper: 15, gift: 25, alike: true },
  studio: { tools: 5, supplies: 3, level: 3, goal: 100, clock: 100, coins: 100, helper: 0, gift: 0, alike: true },
  master: { tools: 4, supplies: 2, level: 2, goal: 110, clock: 85, coins: 100, helper: 0, gift: 0, alike: false },
};
export const USUAL: Rules = PRESETS.studio;

/** The steps of each rule: lowest, highest, and how far one step goes. Goals stop at 120%: above it an expert on the hardest rules otherwise misses late paintings more than 1 time in 10 (tools/cap-check.mjs). */
export const STEPS: Record<Exclude<keyof Rules, 'alike'>, readonly [number, number, number]> = {
  tools: [1, 6, 1], supplies: [0, 5, 1], level: [1, 3, 1], goal: [50, 120, 10], clock: [60, 160, 10],
  coins: [75, 150, 25], helper: [0, 30, 5], gift: [0, 60, 5],
};
export const RULE_NAMES: Record<keyof Rules, string> = {
  tools: 'Tools held', supplies: 'Supplies held', level: 'Highest tool level', goal: 'Goals', clock: 'Clocks', coins: 'Pay', helper: 'A piece painted in every', gift: 'A bonus mark every', alike: 'Look-alikes painted in',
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
  // Rules kept before pay, the helper and gifts: a preset keeps what it gives now.
  if (o.coins === undefined && o.helper === undefined && o.gift === undefined) {
    const was = Object.values(PRESETS).find((p) => (['tools', 'supplies', 'level', 'goal', 'clock', 'alike'] as const).every((k) => p[k] === out[k]));
    if (was) Object.assign(out, { coins: was.coins, helper: was.helper, gift: was.gift });
  }
  return out;
}
export const rulesOf = (id: DifficultyId, own: unknown): Rules => (id === 'own' ? readRules(own) : { ...PRESETS[id] });
/** The name of a set of rules. */
export function difficultyOf(r: Rules): Difficulty {
  const same = (a: Rules) => (Object.keys(a) as (keyof Rules)[]).every((k) => a[k] === r[k]);
  return DIFFICULTIES.find((d) => d.id !== 'own' && same(PRESETS[d.id])) ?? DIFFICULTIES[3]!;
}
/** Pieces the helper never paints in: the last ones of a level are the player's. */
export const HELP_SPARES = 3;

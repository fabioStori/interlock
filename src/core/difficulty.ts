// How hard a campaign is: what can be held, what is asked, and how much help look-alikes get.
export interface Rules {
  /** Tools and supplies that can be held, and the highest tool level. */
  tools: number; supplies: number; level: number;
  /** Percent of the usual goal and clock. */
  goal: number; clock: number;
  /** Percent of the usual pay after a painting. */
  coins: number;
  /** Seconds between pieces a helper paints in, and between bonus marks given to a loose piece. 0: none. */
  helper: number; gift: number;
  /** Help with pieces that look alike: 0 none, 1 a piece dropped on a look-alike's place goes back at no cost, 2 as well their places are outlined while one is held. */
  alike: number;
  /** 1: each boss of a campaign for one comes with its encore. */
  encore: number;
  /** Coins added to every price in the shop. */
  price: number;
  /** 1: painting 2 brings the second boss's rule early, gently. */
  early: number;
  /** 1: the last painting is one level, the whole canvas. */
  whole: number;
}
export type DifficultyId = 'sunday' | 'studio' | 'master' | 'own';
export interface Difficulty { id: DifficultyId; name: string; text: string }
export const DIFFICULTIES: Difficulty[] = [
  { id: 'sunday', name: 'Sunday Painter', text: 'Longer clocks, lower goals, more pay, and a helper' },
  { id: 'studio', name: 'Studio Painter', text: 'The usual rules' },
  { id: 'master', name: 'Old Master', text: 'Higher goals, shorter clocks, less to hold, no help with look-alikes, and bosses with their encores' },
  { id: 'own', name: 'Your own', text: 'Set every rule yourself' },
];
export const PRESETS: Record<Exclude<DifficultyId, 'own'>, Rules> = {
  sunday: { tools: 5, supplies: 4, level: 3, goal: 60, clock: 120, coins: 125, helper: 15, gift: 25, alike: 2, encore: 0, price: 0, early: 0, whole: 0 },
  studio: { tools: 5, supplies: 3, level: 3, goal: 100, clock: 100, coins: 100, helper: 0, gift: 0, alike: 1, encore: 0, price: 0, early: 0, whole: 0 },
  master: { tools: 4, supplies: 2, level: 2, goal: 110, clock: 85, coins: 100, helper: 0, gift: 0, alike: 0, encore: 1, price: 0, early: 0, whole: 0 },
};
export const USUAL: Rules = PRESETS.studio;

/** The steps of each rule: lowest, highest, and how far one step goes. Goals stop at 120%: above it an expert on the hardest rules otherwise misses late paintings more than 1 time in 10 (tools/cap-check.mjs). */
export const STEPS: Record<keyof Rules, readonly [number, number, number]> = {
  tools: [1, 6, 1], supplies: [0, 5, 1], level: [1, 3, 1], goal: [50, 120, 10], clock: [60, 160, 10],
  coins: [75, 150, 25], helper: [0, 30, 5], gift: [0, 60, 5], alike: [0, 2, 1], encore: [0, 1, 1], price: [0, 2, 1], early: [0, 1, 1], whole: [0, 1, 1],
};
/** The help with look-alikes, by step. */
export const ALIKE_HELP = ['None', 'Forgiven', 'Outlined'] as const;
export const RULE_NAMES: Record<keyof Rules, string> = {
  tools: 'Tools held', supplies: 'Supplies held', level: 'Highest tool level', goal: 'Goals', clock: 'Clocks', coins: 'Pay', helper: 'A piece painted in every', gift: 'A bonus mark every', alike: 'Help with look-alikes', encore: 'Boss encores', price: 'Shop prices', early: 'A boss rule on painting 2', whole: 'The last painting in one level',
};
export const isDifficulty = (x: unknown): x is DifficultyId => DIFFICULTIES.some((d) => d.id === x);
/** Stored rules, as far as they can be read. */
export function readRules(x: unknown): Rules {
  const o = (x && typeof x === 'object' ? x : {}) as Partial<Record<keyof Rules, unknown>>, out = { ...USUAL };
  for (const k of Object.keys(STEPS) as (keyof typeof STEPS)[]) {
    const [least, most] = STEPS[k], v = o[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.min(most, Math.max(least, Math.round(v)));
  }
  // Before v0.32 look-alikes were painted in, or not: a preset takes the help it gives now.
  if (typeof o.alike === 'boolean') {
    const was = Object.values(PRESETS).find((p) => (['tools', 'supplies', 'level', 'goal', 'clock'] as const).every((k) => p[k] === out[k]) && p.alike > 0 === o.alike);
    out.alike = was ? was.alike : o.alike ? 1 : 0;
  }
  // Rules kept before pay, the helper and gifts: a preset keeps what it gives now.
  if (o.coins === undefined && o.helper === undefined && o.gift === undefined) {
    const was = Object.values(PRESETS).find((p) => (['tools', 'supplies', 'level', 'goal', 'clock', 'alike'] as const).every((k) => p[k] === out[k]));
    if (was) Object.assign(out, { coins: was.coins, helper: was.helper, gift: was.gift });
  }
  // Rules kept before encores: Old Master keeps what it gives now.
  if (o.encore === undefined) out.encore = (['tools', 'supplies', 'level', 'goal', 'clock', 'coins', 'helper', 'gift', 'alike'] as const).every((k) => PRESETS.master[k] === out[k]) ? 1 : 0;
  return out;
}
export const rulesOf = (id: DifficultyId, own: unknown): Rules => (id === 'own' ? readRules(own) : { ...PRESETS[id] });
/** A rule's value as the setup card and the guide show it. */
export function ruleValue(k: keyof Rules, v: number): string {
  if (k === 'alike') return ALIKE_HELP[v] ?? '';
  if (k === 'encore' || k === 'early' || k === 'whole') return v ? 'On' : 'Off';
  if (k === 'price') return v ? `+$${v}` : 'Usual';
  if (k === 'goal' || k === 'clock' || k === 'coins') return `${v}%`;
  if (k === 'helper' || k === 'gift') return v ? `${v}s` : 'Off';
  return String(v);
}

// ---- the ladder: the Studio Painter's rules at step 0, then 8 steps, each keeping the rules below it and adding one.
export const TOP_STEP = 8;
/** The step Old Master's name moves to. */
export const MASTER_STEP = 4;
/** What each step adds, from step 1. */
export const STEP_ADDS: readonly string[] = [
  'Goals 105%',
  'Goals 110%',
  'One supply fewer held, and clocks 90%',
  'The Old Master’s step: no help with look-alikes, each boss comes with its encore, shop prices $1 higher, and clocks 85%',
  'One tool fewer held',
  'Only one supply held, painting 2 brings the second boss’s rule early, gently, and clocks 80%',
  'Tools only up to level 2',
  'The last painting is one level, the whole canvas, and goals 115%',
];
export function stepRules(n: number): Rules {
  const r: Rules = { ...PRESETS.studio };
  if (n >= 1) r.goal = 105;
  if (n >= 2) r.goal = 110;
  if (n >= 3) Object.assign(r, { supplies: 2, clock: 90 });
  if (n >= 4) Object.assign(r, { alike: 0, encore: 1, price: 1, clock: 85 });
  if (n >= 5) r.tools = 4;
  if (n >= 6) Object.assign(r, { supplies: 1, early: 1, clock: 80 });
  if (n >= 7) r.level = 2;
  if (n >= 8) Object.assign(r, { whole: 1, goal: 115 });
  return r;
}
export const stepName = (n: number): string => (n === 0 ? 'Step 0 · Studio Painter' : n === MASTER_STEP ? `Step ${n} · Old Master` : `Step ${n}`);
/** The step a campaign was won at, for the ladder: its own step, or for a campaign begun before the ladder, Studio at 0 and Old Master at 4. */
export const stepOf = (step: number | null, r: Rules): number | null => step ?? (difficultyOf(r).id === 'studio' ? 0 : difficultyOf(r).id === 'master' ? MASTER_STEP : null);
/** The name of a set of rules. */
export function difficultyOf(r: Rules): Difficulty {
  const same = (a: Rules) => (Object.keys(a) as (keyof Rules)[]).every((k) => a[k] === r[k]);
  return DIFFICULTIES.find((d) => d.id !== 'own' && same(PRESETS[d.id])) ?? DIFFICULTIES[3]!;
}
/** Pieces the helper never paints in: the last ones of a level are the player's. */
export const HELP_SPARES = 3;

import type { Subject } from './marks.ts';

// Content as data: curios (passive), boosters (one use), bosses. Hooks run left to right, so order matters.
export const FAMILIES = ['Red', 'Gold', 'Green', 'Blue', 'Shade'] as const;
export const FAMILY_COLORS = [0xff4b3a, 0xffc21a, 0x1fc98b, 0x3b7bff, 0xb9a6d9];

export interface Mods {
  capacity: number; time: number; heat: number; speed: number; freeMistakes: number;
  mistakeTime: number; bombReach: number; crossComets: number; chainCombo: number; specialChips: number; clearCoins: number;
}
export const baseMods = (): Mods => ({
  capacity: 8, time: 0, heat: 4.5, speed: 1, freeMistakes: 0,
  mistakeTime: 3, bombReach: 1, crossComets: 0, chainCombo: 0, specialChips: 0, clearCoins: 0,
});

/** What a slam looked like, for curios to score. */
export interface SlamContext {
  size: number; block: boolean; line: boolean; placed: number[]; families: number[]; corners: number; borders: number;
  /** Placed pieces that show each subject. */
  marks: Record<Subject, number>;
  combo: number; detonations: number; slamIndex: number; memo: Record<string, number>;
}
export interface Tally { chips: number; mult: number }

export interface Curio {
  id: string; name: string; icon: string; price: number; text: string;
  mods?: Partial<Mods>;
  /** Lights the pieces and places of a subject. */
  eye?: Subject;
  /** Needs paintings that show this subject. */
  subject?: Subject;
  slam?: (c: SlamContext, t: Tally) => void;
}

const pigment = (f: number, id: string, name: string, icon: string): Curio => ({
  id, name, icon, price: 5, text: `+1 mult for each ${FAMILIES[f]!.toLowerCase()} piece placed`,
  slam: (c, t) => { t.mult += c.families.filter((x) => x === f).length; },
});

export const CURIOS: Curio[] = [
  pigment(0, 'vermilion', 'Vermilion', '🔴'), pigment(1, 'cadmium', 'Cadmium', '🟡'),
  pigment(2, 'viridian', 'Viridian', '🟢'), pigment(3, 'cobalt', 'Cobalt', '🔵'),
  { id: 'corner', name: 'Brass Corner', icon: '📐', price: 4, text: 'Corner pieces: +60 chips', slam: (c, t) => { t.chips += 60 * c.corners; } },
  { id: 'frame', name: 'Gilt Frame', icon: '🖼️', price: 4, text: 'Border pieces: +15 chips', slam: (c, t) => { t.chips += 15 * c.borders; } },
  { id: 'glue', name: 'Strong Glue', icon: '🧴', price: 5, text: 'Slams of 2 or more: +4 mult', slam: (c, t) => { if (c.size >= 2) t.mult += 4; } },
  { id: 'block', name: 'Block Print', icon: '🧱', price: 7, text: 'Slams holding a 2×2 block: ×3 mult', slam: (c, t) => { if (c.block) t.mult *= 3; } },
  { id: 'ribbon', name: 'Ribbon', icon: '🎀', price: 6, text: 'Straight slams of 3 or more: ×2.5 mult', slam: (c, t) => { if (c.line && c.size >= 3) t.mult *= 2.5; } },
  { id: 'hot', name: 'Hot Streak', icon: '🔥', price: 7, text: 'Chain of 8 or more: ×1.5 mult', slam: (c, t) => { if (c.combo >= 8) t.mult *= 1.5; } },
  { id: 'solo', name: 'Soloist', icon: '🎻', price: 5, text: 'Single-piece slams: +6 mult', slam: (c, t) => { if (c.size === 1) t.mult += 6; } },
  { id: 'encore', name: 'Encore', icon: '👏', price: 6, text: 'First 3 slams each round: ×2 mult', slam: (c, t) => { if (c.slamIndex < 3) t.mult *= 2; } },
  { id: 'thread', name: 'Loose Thread', icon: '🧵', price: 6, text: 'Each Pair slam gives +0.5 mult for the run (up to +10)',
    slam: (c, t) => { if (c.size === 2) c.memo.thread = Math.min(10, (c.memo.thread ?? 0) + 0.5); t.mult += c.memo.thread ?? 0; } },
  { id: 'quick', name: 'Quick Hands', icon: '⚡', price: 5, text: 'Speed bonuses are doubled', mods: { speed: 1 } },
  { id: 'candle', name: 'Slow Candle', icon: '🕯️', price: 5, text: 'The chain takes 1.5s longer to cool', mods: { heat: 1.5 } },
  { id: 'table', name: 'Long Table', icon: '🍽️', price: 5, text: 'Hold 2 more pieces', mods: { capacity: 2 } },
  { id: 'net', name: 'Safety Net', icon: '🕸️', price: 4, text: 'First 2 mistakes each round are free', mods: { freeMistakes: 2 } },
  { id: 'clock', name: 'Spare Minute', icon: '⏱️', price: 5, text: 'Rounds last 12s longer', mods: { time: 12 } },
  { id: 'powder', name: 'Powder Keg', icon: '💣', price: 7, text: 'Bombs reach 2 cells', mods: { bombReach: 1 } },
  { id: 'star', name: 'Stargazer', icon: '🌠', price: 6, text: 'Comets clear row and column; specials: +10 chips a piece', mods: { crossComets: 1, specialChips: 10 } },
  { id: 'chain', name: 'Chain Reaction', icon: '⛓️', price: 6, text: 'Every piece a special places adds +1 chain', mods: { chainCombo: 1 } },
  { id: 'spark', name: 'Sparkler', icon: '🎇', price: 5, text: 'Pieces placed by specials: +20 chips', mods: { specialChips: 20 } },
  { id: 'gamble', name: 'Daredevil', icon: '🎲', price: 6, text: '+5 mult, but mistakes cost twice the time', mods: { mistakeTime: 3 }, slam: (_c, t) => { t.mult += 5; } },
  { id: 'patron', name: 'Patron', icon: '💰', price: 4, text: '+$2 for each finished painting', mods: { clearCoins: 2 } },
];

/** Campaign only: these read the marks on the paintings. */
export const EYES: Curio[] = [
  { id: 'face-eye', name: 'Face Eye', icon: '🎭', price: 6, text: 'Lights pieces that show a face, and where faces go', eye: 'face', subject: 'face' },
  { id: 'tree-eye', name: 'Tree Eye', icon: '🌳', price: 6, text: 'Lights pieces that show trees or plants, and where they go', eye: 'tree', subject: 'tree' },
  { id: 'portraitist', name: 'Portraitist', icon: '👤', price: 5, text: 'Pieces that show a face: +2 mult each', subject: 'face', slam: (c, t) => { t.mult += 2 * c.marks.face; } },
  { id: 'gardener', name: 'Head Gardener', icon: '🌿', price: 6, text: 'Slams of 3 or more, all trees or plants: ×2.5 mult', subject: 'tree', slam: (c, t) => { if (c.placed.length >= 3 && c.marks.tree === c.placed.length) t.mult *= 2.5; } },
];

export interface Booster { id: string; name: string; icon: string; price: number; text: string }
export const BOOSTERS: Booster[] = [
  { id: 'knife', name: 'Palette Knife', icon: '🔪', price: 3, text: 'Places 2 loose pieces for you' },
  { id: 'hourglass', name: 'Hourglass', icon: '⏳', price: 3, text: '+12 seconds' },
  { id: 'ice', name: 'Ice', icon: '🧊', price: 3, text: 'Clock and chain freeze for 8s' },
  { id: 'magnet', name: 'Magnet', icon: '🧲', price: 3, text: 'Joins every matching loose piece' },
  { id: 'wand', name: 'Spark Brush', icon: '🖌️', price: 4, text: 'Turns 2 loose pieces into specials' },
];

/** What the shop sorts its goods into: five kinds of curio, and the boosters. */
export type ShelfId = 'slams' | 'colours' | 'studio' | 'specials' | 'subjects' | 'boosters';
export const SHELVES: Record<ShelfId, { name: string; icon: string; text: string; ids: readonly string[] }> = {
  slams: { name: 'Slams', icon: '💥', text: 'Score more from how you slam', ids: ['corner', 'frame', 'glue', 'block', 'ribbon', 'solo', 'encore', 'thread', 'gamble'] },
  colours: { name: 'Colours', icon: '🎨', text: 'Score more from one colour', ids: ['vermilion', 'cadmium', 'viridian', 'cobalt'] },
  studio: { name: 'Studio', icon: '🕰️', text: 'More time, chain, room or coins', ids: ['hot', 'quick', 'candle', 'table', 'net', 'clock', 'patron'] },
  specials: { name: 'Specials', icon: '🌠', text: 'Stronger bombs, comets and prisms', ids: ['powder', 'star', 'chain', 'spark'] },
  subjects: { name: 'Subjects', icon: '👁️', text: 'Faces and trees, lit up or worth more', ids: ['face-eye', 'tree-eye', 'portraitist', 'gardener'] },
  boosters: { name: 'Boosters', icon: '🧰', text: 'Tools for a tight spot', ids: BOOSTERS.map((b) => b.id) },
};
export const CURIO_SHELVES = (Object.keys(SHELVES) as ShelfId[]).filter((s) => s !== 'boosters');

export interface BossRules {
  /** Strength of the grey underdrawing. */
  sketch?: number;
  /** What single-piece slams are worth. */
  solo?: number;
  /** At least this many seconds per mistake. */
  mistakeTime?: number;
  /** Multiplies how long the chain stays warm. */
  heat?: number;
  /** Added to how many pieces can be held. */
  capacity?: number;
}
export interface Boss { id: string; name: string; text: string; rules: BossRules; /** Too much for a first boss. */ hard?: boolean }
export const BOSSES: Boss[] = [
  { id: 'fog', name: 'The Fog', text: 'The canvas sketch is hidden', rules: { sketch: 0 } },
  { id: 'miser', name: 'The Miser', text: 'Single-piece slams score nothing', rules: { solo: 0 }, hard: true },
  { id: 'draft', name: 'The Draft', text: 'The chain cools twice as fast', rules: { heat: 0.5 } },
  { id: 'critic', name: 'The Critic', text: 'Every mistake costs 6 seconds', rules: { mistakeTime: 6 } },
];
/** Campaign bosses. All but the first also stop the Chain at ×3 on the last level. */
export const VILLAINS: Boss[] = [...BOSSES.filter((b) => b.id !== 'draft'), { id: 'hoarder', name: 'The Hoarder', text: 'You can hold only 5 pieces', rules: { capacity: -3 } }];
export const CHAIN_CAP = 4;
/** The same bosses, never a hard one first. */
export function gentleFirst(list: readonly Boss[]): Boss[] {
  const i = list.findIndex((b) => !b.hard), first = list[i];
  return first ? [first, ...list.filter((b) => b !== first)] : [...list];
}

export const curio = (id: string): Curio => (CURIOS.find((c) => c.id === id) ?? EYES.find((c) => c.id === id))!;
export const bossOf = (id: string | null): Boss | null => VILLAINS.find((b) => b.id === id) ?? BOSSES.find((b) => b.id === id) ?? null;
export const booster = (id: string): Booster => BOOSTERS.find((b) => b.id === id)!;
export function modsFor(ids: string[]): Mods {
  const m = baseMods();
  for (const id of ids) for (const [k, v] of Object.entries(curio(id).mods ?? {})) m[k as keyof Mods] += v;
  return m;
}

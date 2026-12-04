import type { Subject } from './marks.ts';

// Content as data: tools (always on), supplies (one use), bosses. Tools work left to right, so order matters.
// Names in the code and on screen: curio = tool, booster = supply, chips = paint, pot = palette, mult = multiplier,
// slam = placement, combo = flow, special = bonus piece, bomb = Splash, row and col = Stroke, prism = Swatch.

export interface Mods {
  capacity: number; time: number; heat: number; speed: number; freeMistakes: number;
  mistakeTime: number; bombReach: number; crossComets: number; chainCombo: number; specialChips: number; clearCoins: number;
  /** Joins and placements for each Stroke. */
  strokeEvery: number;
  /** Placements this large make a Splash (0: only blocks do), and how many. */
  splashFrom: number; splashes: number;
  /** Placements this large make a Swatch, and how many. */
  swatchFrom: number; swatches: number;
  /** Bonus pieces at the start of each level. */
  startBonus: number;
  /** Bonus pieces set off for each new one, and Masterstrokes for each Splash; 0 for never. */
  wheelEvery: number; steadyEvery: number;
  /** Studies: percent of each level painted in, pieces numbered as they are dealt, and the least the flow falls to. */
  prepaint: number; numbered: number; flowFloor: number;
  /** Pieces painted in: more at the start of a level, and what each adds in paint, in flow at the start, and in seconds when a bonus piece does it. */
  assist: number; fillPaint: number; fillFlow: number; fillTime: number;
  /** Pieces that Colour Eye numbers on each level. */
  heldNumbers: number;
  /** In the shop: more supplies held, dollars off every price. */
  supplies: number; discount: number;
}
export const baseMods = (): Mods => ({
  capacity: 8, time: 0, heat: 4.5, speed: 1, freeMistakes: 0,
  mistakeTime: 3, bombReach: 1, crossComets: 0, chainCombo: 0, specialChips: 0, clearCoins: 0,
  strokeEvery: 4, splashFrom: 0, splashes: 1, swatchFrom: 5, swatches: 1, startBonus: 0, wheelEvery: 0, steadyEvery: 0,
  prepaint: 0, numbered: 0, flowFloor: 0, assist: 0, fillPaint: 0, fillFlow: 0, fillTime: 0, heldNumbers: 0, supplies: 0, discount: 0,
});

/** What a placement looked like, for tools to score. */
export interface SlamContext {
  size: number; block: boolean; line: boolean; placed: number[]; corners: number; borders: number;
  /** Placed pieces that show each subject. */
  marks: Record<Subject, number>;
  /** Bonus pieces still on the table. */
  waiting: number;
  /** Pieces painted in on this level so far, and whether this placement touches one from before. */
  filled: number; beside: boolean;
  /** Placed by hand with no neighbour in place, or with all of them. */
  alone: boolean; closing: boolean;
  /** Seconds left, and no mistake on this level. */
  clock: number; clean: boolean;
  combo: number; detonations: number; slamIndex: number; memo: Record<string, number>;
}
export interface Tally { chips: number; mult: number }
/** Lights pieces and places: a subject, the border, or places that look like the held piece. */
export type Eye = Subject | 'edge' | 'colour';

export interface Curio {
  id: string; name: string; price: number;
  /** Values at level 1, 2 and 3. */
  v: readonly [number, number, number];
  /** {} is the value; {a|b|c} is picked by level. */
  text: string;
  /** The effect in a few characters, for the icon. */
  badge: string;
  mods?: (v: number, level: number) => Partial<Mods>;
  eye?: Eye;
  /** Needs paintings that show this subject. */
  subject?: Subject;
  slam?: (c: SlamContext, t: Tally, v: number) => void;
  /** When a level, or a painting without levels, is finished whole. */
  done?: (memo: Record<string, number>, v: number) => void;
  /** Campaign only: the subject the next canvases show, if they can, and how many canvases there are to choose from. */
  steers?: Subject; doors?: number;
}

export const CURIOS: Curio[] = [
  { id: 'corner', name: 'Brass Corner', price: 4, v: [60, 100, 160], badge: '+{}', text: 'Each corner piece placed: +{} paint', slam: (c, t, v) => { t.chips += v * c.corners; } },
  { id: 'frame', name: 'Gilt Frame', price: 4, v: [15, 25, 40], badge: '+{}', text: 'Each border piece placed: +{} paint', slam: (c, t, v) => { t.chips += v * c.borders; } },
  { id: 'glue', name: 'Strong Glue', price: 5, v: [4, 6, 9], badge: '+{}', text: 'Placing 2 or more pieces: +{} multiplier', slam: (c, t, v) => { if (c.size >= 2) t.mult += v; } },
  { id: 'block', name: 'Block Print', price: 7, v: [3, 3.5, 4.5], badge: '×{}', text: 'Placing a 2×2 block: ×{} multiplier', slam: (c, t, v) => { if (c.block) t.mult *= v; } },
  { id: 'ribbon', name: 'Panorama', price: 6, v: [2.5, 3, 4], badge: '×{}', text: 'Placing 3 or more in a straight line: ×{} multiplier', slam: (c, t, v) => { if (c.line && c.size >= 3) t.mult *= v; } },
  { id: 'hot', name: 'Wet on Wet', price: 7, v: [1.5, 1.8, 2.2], badge: '×{}', text: 'Flow of 8 or more: ×{} multiplier', slam: (c, t, v) => { if (c.combo >= 8) t.mult *= v; } },
  { id: 'solo', name: 'Pointillist', price: 5, v: [6, 9, 13], badge: '+{}', text: 'Placing a single piece: +{} multiplier', slam: (c, t, v) => { if (c.size === 1) t.mult += v; } },
  { id: 'encore', name: 'First Coat', price: 6, v: [2, 2.5, 3.2], badge: '×{}', text: 'First 3 placements each round: ×{} multiplier', slam: (c, t, v) => { if (c.slamIndex < 3) t.mult *= v; } },
  { id: 'thread', name: 'Diptych', price: 6, v: [0.5, 1, 1.5], badge: '+{}…', text: 'Each pair you place adds +{} multiplier for good (up to +{10|14|20})',
    slam: (c, t, v) => { if (c.size === 2) c.memo.thread = Math.max(c.memo.thread ?? 0, Math.min(v === 0.5 ? 10 : v === 1 ? 14 : 20, (c.memo.thread ?? 0) + v)); t.mult += c.memo.thread ?? 0; } },
  { id: 'quick', name: 'Quick Sketch', price: 5, v: [1, 2, 3], badge: '×{2|3|4}', text: 'Speed bonuses are {doubled|tripled|four times as big}', mods: (v) => ({ speed: v }) },
  { id: 'candle', name: 'Linseed Oil', price: 5, v: [1.5, 2.5, 4], badge: '+{}s', text: 'Flow takes {}s longer to dry', mods: (v) => ({ heat: v }) },
  { id: 'table', name: 'Long Table', price: 5, v: [2, 3, 4], badge: '+{}', text: 'Hold {} more pieces', mods: (v) => ({ capacity: v }) },
  { id: 'net', name: 'Masking Tape', price: 4, v: [2, 3, 5], badge: '{}', text: 'First {} mistakes each round are free', mods: (v) => ({ freeMistakes: v }) },
  { id: 'clock', name: 'North Light', price: 5, v: [12, 18, 26], badge: '+{}s', text: 'Rounds last {}s longer', mods: (v) => ({ time: v }) },
  { id: 'fine', name: 'Fine Brush', price: 6, v: [1, 2, 2], badge: 'every {3|2|2}', text: 'A Stroke every {3|2|2} joins or placements{||, and bonus pieces earn +15 paint a piece}', mods: (v, l) => ({ strokeEvery: -v, specialChips: l > 2 ? 15 : 0 }) },
  { id: 'splatter', name: 'Splatter', price: 6, v: [3, 3, 2], badge: '{}+', text: 'Placing {} or more pieces makes {a Splash|2 Splashes|2 Splashes}', mods: (v, l) => ({ splashFrom: v, splashes: l > 1 ? 1 : 0 }) },
  { id: 'swatches', name: 'Swatch Book', price: 7, v: [1, 2, 2], badge: '{4|3|3}+', text: 'Placing {4|3|3} or more pieces makes {a Swatch|a Swatch|2 Swatches}', mods: (v, l) => ({ swatchFrom: -v, swatches: l > 2 ? 1 : 0 }) },
  { id: 'primed', name: 'Primed Canvas', price: 5, v: [1, 2, 3], badge: '+{}', text: 'Each round starts with {a bonus piece|2 bonus pieces|3 bonus pieces}', mods: (v) => ({ startBonus: v }) },
  { id: 'wheel', name: 'Colour Wheel', price: 7, v: [3, 2, 1], badge: '1 in {}', text: '{Every 3rd|Every 2nd|Every} bonus piece you set off makes another', mods: (v) => ({ wheelEvery: v }) },
  { id: 'steady', name: 'Steady Hand', price: 6, v: [4, 3, 2], badge: '1 in {}', text: 'Every {4th|3rd|2nd} Masterstroke makes a Splash', mods: (v) => ({ steadyEvery: v }) },
  { id: 'powder', name: 'Paint Bucket', price: 7, v: [1, 2, 3], badge: 'reach {2|3|4}', text: 'Splashes reach {2|3|4} cells', mods: (v) => ({ bombReach: v }) },
  { id: 'star', name: 'Crosshatching', price: 6, v: [10, 20, 35], badge: '+{}', text: 'Strokes fill row and column; bonus pieces earn +{} paint a piece', mods: (v) => ({ crossComets: 1, specialChips: v }) },
  { id: 'chain', name: 'Drip Painting', price: 6, v: [1, 2, 3], badge: '+{}', text: 'Every piece a bonus piece places adds +{} flow', mods: (v) => ({ chainCombo: v }) },
  { id: 'spark', name: 'Gold Leaf', price: 5, v: [20, 35, 60], badge: '+{}', text: 'Pieces placed by bonus pieces: +{} paint each', mods: (v) => ({ specialChips: v }) },
  { id: 'stamp', name: 'Collector’s Stamp', price: 6, v: [1.5, 2.5, 4], badge: '+{}', text: '+{} multiplier for each bonus piece waiting on the table', slam: (c, t, v) => { t.mult += v * c.waiting; } },
  { id: 'gamble', name: 'Bold Stroke', price: 6, v: [5, 8, 12], badge: '+{}', text: '+{} multiplier, but mistakes cost twice the time', mods: () => ({ mistakeTime: 3 }), slam: (_c, t, v) => { t.mult += v; } },
  { id: 'patron', name: 'Patron', price: 4, v: [2, 3, 5], badge: '+${}', text: '+${} for each finished painting', mods: (v) => ({ clearCoins: v }) },
  { id: 'negative', name: 'Negative Space', price: 5, v: [5, 8, 12], badge: '+{}', text: 'Placing where no neighbour is in place yet: +{} multiplier', slam: (c, t, v) => { if (c.alone) t.mult += v; } },
  { id: 'missing', name: 'Missing Piece', price: 6, v: [1.6, 2, 2.6], badge: '×{}', text: 'Filling a hole, with every neighbour in place: ×{} multiplier', slam: (c, t, v) => { if (c.closing) t.mult *= v; } },
  { id: 'varnishing', name: 'Varnishing Day', price: 6, v: [1.8, 2.2, 2.8], badge: '×{}', text: 'Last 20 seconds of a round: ×{} multiplier', slam: (c, t, v) => { if (c.clock <= 20) t.mult *= v; } },
  { id: 'clean', name: 'Clean Brush', price: 6, v: [4, 6, 9], badge: '+{}', text: 'No mistakes yet this round: +{} multiplier', slam: (c, t, v) => { if (c.clean) t.mult += v; } },
  { id: 'years', name: 'Years of Practice', price: 6, v: [0.5, 0.8, 1.2], badge: '+{}…', text: 'Each level or painting you finish whole adds +{} multiplier for good (up to +{8|12|18})', done: (m, v) => { m.years = Math.max(m.years ?? 0, Math.min(v === 0.5 ? 8 : v === 0.8 ? 12 : 18, (m.years ?? 0) + v)); }, slam: (c, t) => { t.mult += c.memo.years ?? 0; } },
  { id: 'pochade', name: 'Pochade Box', price: 4, v: [1, 2, 3], badge: '+{}', text: 'Room for {1 more supply|2 more supplies|3 more supplies}', mods: (v) => ({ supplies: v }) },
  { id: 'dealer', name: 'Art Dealer', price: 5, v: [1, 2, 3], badge: '-${}', text: 'Everything on the shelves costs ${} less', mods: (v) => ({ discount: v }) },
  { id: 'undercoat', name: 'Undercoat', price: 5, v: [15, 25, 40], badge: '+{}', text: 'Each piece painted in for you: +{} paint', mods: (v) => ({ fillPaint: v }) },
  { id: 'pentimento', name: 'Pentimento', price: 6, v: [0.5, 0.8, 1.2], badge: '+{}', text: 'Each piece painted in for you: +{} multiplier until the round ends', slam: (c, t, v) => { t.mult += v * c.filled; } },
  { id: 'glaze', name: 'Glaze', price: 7, v: [1.5, 1.8, 2.2], badge: '×{}', text: 'Placing beside a piece that was painted in for you: ×{} multiplier', slam: (c, t, v) => { if (c.beside) t.mult *= v; } },
  { id: 'assistant', name: 'Studio Assistant', price: 6, v: [1, 2, 3], badge: '+{}', text: 'Paints in {a piece|2 pieces|3 pieces} when a round or level starts', mods: (v) => ({ assist: v }) },
  { id: 'ground', name: 'Tinted Ground', price: 5, v: [1, 2, 3], badge: '+{}', text: 'Each piece painted in when a round or level starts: +{} flow, up to 10', mods: (v) => ({ fillFlow: v }) },
  { id: 'drybrush', name: 'Dry Brush', price: 6, v: [0.4, 0.7, 1], badge: '+{}s', text: 'Each piece a bonus piece paints in: +{}s on the clock', mods: (v) => ({ fillTime: v }) },
  { id: 'edge-eye', name: 'Edge Eye', price: 7, v: [0, 15, 35], badge: '1 2 3', text: 'Lights and numbers border pieces, and their places{|; they earn +15 paint|; they earn +35 paint}', eye: 'edge', slam: (c, t, v) => { t.chips += v * c.borders; } },
  { id: 'colour-eye', name: 'Colour Eye', price: 7, v: [10, 7, 5], badge: '{}', text: 'Hold a piece: the {} places whose colours match it best light up, and the first {3|5|8} pieces held on each level show their number', eye: 'colour', mods: (_v, l) => ({ heldNumbers: [3, 5, 8][l - 1]! }) },
];

/** Campaign only: these read the marks on the paintings. */
export const EYES: Curio[] = [
  { id: 'face-eye', name: 'Face Eye', price: 7, v: [0, 25, 60], badge: '1 2 3', text: 'Lights and numbers pieces that show a face, and their places{|; they earn +25 paint|; they earn +60 paint}', eye: 'face', subject: 'face', slam: (c, t, v) => { t.chips += v * c.marks.face; } },
  { id: 'tree-eye', name: 'Tree Eye', price: 7, v: [0, 15, 40], badge: '1 2 3', text: 'Lights and numbers pieces that show trees or plants, and their places{|; they earn +15 paint|; they earn +40 paint}', eye: 'tree', subject: 'tree', slam: (c, t, v) => { t.chips += v * c.marks.tree; } },
  { id: 'portraitist', name: 'Portraitist', price: 5, v: [2, 3, 5], badge: '+{}', text: 'Each piece placed that shows a face: +{} multiplier', subject: 'face', slam: (c, t, v) => { t.mult += v * c.marks.face; } },
  { id: 'gardener', name: 'Landscape Painter', price: 6, v: [2.5, 3, 4], badge: '×{}', text: 'Placing 3 or more, all trees or plants: ×{} multiplier', subject: 'tree', slam: (c, t, v) => { if (c.placed.length >= 3 && c.marks.tree === c.placed.length) t.mult *= v; } },
  { id: 'society', name: 'Society Portraits', price: 5, v: [15, 30, 50], badge: '+{}', text: 'The canvases you choose from show faces, if any are left; pieces with a face earn +{} paint', subject: 'face', steers: 'face', slam: (c, t, v) => { t.chips += v * c.marks.face; } },
  { id: 'pleinair', name: 'Plein Air', price: 5, v: [8, 16, 30], badge: '+{}', text: 'The canvases you choose from show trees or plants, if any are left; pieces with them earn +{} paint', subject: 'tree', steers: 'tree', slam: (c, t, v) => { t.chips += v * c.marks.tree; } },
  { id: 'connoisseur', name: 'Connoisseur', price: 5, v: [1, 2, 3], badge: '3', text: 'Three canvases to choose from{|, and they pay $1 more|, and they pay $3 more}', doors: 3 },
];

export interface Booster { id: string; name: string; price: number; text: string; badge: string }
export const BOOSTERS: Booster[] = [
  { id: 'knife', name: 'Palette Knife', price: 3, badge: '2', text: 'Places 2 loose pieces for you' },
  { id: 'hourglass', name: 'Hourglass', price: 3, badge: '+12s', text: '+12 seconds' },
  { id: 'ice', name: 'Varnish', price: 3, badge: '8s', text: 'Clock and flow stop for 8s' },
  { id: 'magnet', name: 'Magnet', price: 3, badge: 'all', text: 'Joins every matching loose piece' },
  { id: 'wand', name: 'Spark Brush', price: 4, badge: '2', text: 'Turns 2 loose pieces into bonus pieces' },
  { id: 'numbers', name: 'Paint by Numbers', price: 4, badge: '1 2 3', text: 'Numbers every loose piece, and its place on the canvas' },
  { id: 'gesso', name: 'Gesso', price: 4, badge: '3', text: 'Paints in 3 pieces that are still in the box; 50 paint each' },
  { id: 'roller', name: 'Paint Roller', price: 3, badge: '12', text: 'Raises the flow to 12' },
  { id: 'turps', name: 'Turpentine', price: 2, badge: '3', text: 'The next 3 mistakes on this level are free' },
];

/** Supplies that come only with an idea on trial, never from the shop. */
export const TRIAL_SUPPLIES: Booster[] = [
  { id: 'loupe', name: 'Loupe', price: 3, badge: 'fakes', text: 'Shows every fake on this level' },
];

/** Help after a missed goal, kept until a goal is reached. All of them grow with each goal missed in a row. */
export interface Study { id: string; name: string; v: readonly [number, number, number]; text: string; badge: string; mods: (v: number) => Partial<Mods> }
export const STUDIES: Study[] = [
  { id: 'underpainting', name: 'Underpainting', v: [20, 30, 40], badge: '{}%', text: '{}% of the pieces on each level are painted in for you, and add 100 paint each', mods: (v) => ({ prepaint: v }) },
  { id: 'grid', name: 'Transfer Grid', v: [4, 6, 9], badge: '1 2 3', text: 'The first {} pieces on each level show a number, as does their place', mods: (v) => ({ numbered: v }) },
  { id: 'pose', name: 'Long Pose', v: [15, 25, 40], badge: '+{}s', text: 'Levels last {}s longer', mods: (v) => ({ time: v }) },
  { id: 'trial', name: 'Colour Study', v: [2, 3, 4], badge: '+{}', text: 'Each level starts with {} bonus pieces', mods: (v) => ({ startBonus: v }) },
  { id: 'gesture', name: 'Gesture Drawing', v: [4, 6, 8], badge: '{}', text: 'The flow starts each level at {}, and never falls below it', mods: (v) => ({ flowFloor: v }) },
];
export const study = (id: string): Study => STUDIES.find((s) => s.id === id)!;

export const LEVELS = 3;
/** What polishing to level 2, then 3, costs. */
export const POLISH = [5, 8] as const;
export const polishCost = (level: number): number | null => POLISH[level - 1] ?? null;
/** A tool with its polish: what it is worth when sold. */
export const worth = (c: { price: number }, level = 1): number => Math.floor((c.price + POLISH.slice(0, level - 1).reduce((a, b) => a + b, 0)) / 2);
export const valueOf = (c: { v: Curio['v'] }, level = 1): number => c.v[Math.min(LEVELS, Math.max(1, level)) - 1]!;
/** Fills a card's text or badge in for a level. */
export const fill = (s: string, c: Curio | Booster | Study, level = 1): string =>
  'v' in c ? s.replace(/\{([^}]*)\}/g, (_, x: string) => (x ? x.split('|')[Math.min(LEVELS, Math.max(1, level)) - 1] ?? '' : String(valueOf(c, level)))) : s;

/** What the shop sorts its goods into: six kinds of tool, and the supplies. */
export type ShelfId = 'slams' | 'studio' | 'makers' | 'specials' | 'fills' | 'subjects' | 'boosters';
export const SHELVES: Record<ShelfId, { name: string; text: string; ids: readonly string[] }> = {
  slams: { name: 'Placing', text: 'Score more from how you place', ids: ['corner', 'frame', 'glue', 'block', 'ribbon', 'solo', 'encore', 'thread', 'gamble', 'negative', 'missing', 'clean', 'varnishing'] },
  studio: { name: 'Studio', text: 'More time, flow, room or coins', ids: ['hot', 'quick', 'candle', 'table', 'net', 'clock', 'patron', 'years', 'pochade', 'dealer'] },
  makers: { name: 'More bonus pieces', text: 'Make bonus pieces more often', ids: ['fine', 'splatter', 'swatches', 'primed', 'wheel', 'steady'] },
  specials: { name: 'Stronger bonus pieces', text: 'Splashes, Strokes and Swatches do more', ids: ['powder', 'star', 'chain', 'spark', 'stamp'] },
  fills: { name: 'Painted in', text: 'Score from pieces painted in for you', ids: ['undercoat', 'pentimento', 'glaze', 'assistant', 'ground', 'drybrush'] },
  subjects: { name: 'Eyes and subjects', text: 'See where pieces go, and choose what is painted', ids: ['edge-eye', 'colour-eye', 'face-eye', 'tree-eye', 'portraitist', 'gardener', 'society', 'pleinair', 'connoisseur'] },
  boosters: { name: 'Supplies', text: 'One use each, for a tight spot', ids: BOOSTERS.map((b) => b.id) },
};
export const CURIO_SHELVES = (Object.keys(SHELVES) as ShelfId[]).filter((s) => s !== 'boosters');
export const shelfOf = (id: string): ShelfId => (Object.keys(SHELVES) as ShelfId[]).find((s) => SHELVES[s].ids.includes(id)) ?? 'boosters';

export interface BossRules {
  /** What placing a single piece is worth. */
  solo?: number;
  /** At least this many seconds per mistake. */
  mistakeTime?: number;
  /** Multiplies how long the flow lasts. */
  heat?: number;
  /** Added to how many pieces can be held. */
  capacity?: number;
  /** Multiplies the joins and placements a Stroke takes. */
  stroke?: number;
  /** The most paint the palette holds. */
  palette?: number;
}
export interface Boss { id: string; name: string; text: string; rules: BossRules; /** Too much for a first boss. */ hard?: boolean }
export const BOSSES: Boss[] = [
  { id: 'miser', name: 'The Miser', text: 'Placing a single piece scores nothing', rules: { solo: 0 }, hard: true },
  { id: 'draft', name: 'The Draft', text: 'The flow dries twice as fast', rules: { heat: 0.5 } },
  { id: 'critic', name: 'The Critic', text: 'Every mistake costs 6 seconds', rules: { mistakeTime: 6 } },
];
/** Campaign bosses. All but the first also stop the flow at ×3 on the last level. */
export const VILLAINS: Boss[] = [...BOSSES.filter((b) => b.id !== 'draft'), { id: 'hoarder', name: 'The Hoarder', text: 'You can hold only 5 pieces', rules: { capacity: -3 } },
  { id: 'purist', name: 'The Purist', text: 'Strokes come half as often', rules: { stroke: 2 } }, { id: 'minimalist', name: 'The Minimalist', text: 'The palette holds at most 60 paint', rules: { palette: 60 } }];
export const CHAIN_CAP = 4;
/** The same bosses, never a hard one first. */
export function gentleFirst(list: readonly Boss[]): Boss[] {
  const i = list.findIndex((b) => !b.hard), first = list[i];
  return first ? [first, ...list.filter((b) => b !== first)] : [...list];
}

export const curio = (id: string): Curio => (CURIOS.find((c) => c.id === id) ?? EYES.find((c) => c.id === id))!;
export const bossOf = (id: string | null): Boss | null => VILLAINS.find((b) => b.id === id) ?? BOSSES.find((b) => b.id === id) ?? null;
export const booster = (id: string): Booster => (BOOSTERS.find((b) => b.id === id) ?? TRIAL_SUPPLIES.find((b) => b.id === id))!;
export function modsFor(ids: readonly string[], polish: Record<string, number> = {}, studies: readonly string[] = []): Mods {
  const m = baseMods();
  for (const id of ids) {
    const c = curio(id), level = polish[id] ?? 1;
    for (const [k, v] of Object.entries(c.mods?.(valueOf(c, level), level) ?? {})) m[k as keyof Mods] += v;
  }
  for (const id of studies) for (const [k, v] of Object.entries(study(id).mods(valueOf(study(id), studies.length)))) m[k as keyof Mods] += v;
  m.strokeEvery = Math.max(1, m.strokeEvery);
  return m;
}

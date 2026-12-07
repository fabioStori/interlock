import type { Subject } from './marks.ts';
import { crowdCount } from './crowd.ts';
import { earlierCount } from './earlier.ts';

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
  /** Pieces painted in: more at the start of a level, and what each adds in paint, in flow at the start, and in seconds when a bonus piece does it. */
  assist: number; fillPaint: number; fillFlow: number; fillTime: number;
  /** Pieces that Colour Eye numbers on each level. */
  heldNumbers: number;
  /** In the shop: more supplies held, dollars off every price. */
  supplies: number; discount: number;
  /** More paint on the palette for each join; flow added by each Masterstroke, and whether a mistake loses all of it; border pieces dealt first. */
  joinPaint: number; masterFlow: number; wipeFlow: number; borderFirst: number;
}
export const baseMods = (): Mods => ({
  capacity: 8, time: 0, heat: 4.5, speed: 1, freeMistakes: 0,
  mistakeTime: 3, bombReach: 1, crossComets: 0, chainCombo: 0, specialChips: 0, clearCoins: 0,
  strokeEvery: 4, splashFrom: 0, splashes: 1, swatchFrom: 5, swatches: 1, startBonus: 0, wheelEvery: 0, steadyEvery: 0,
  assist: 0, fillPaint: 0, fillFlow: 0, fillTime: 0, heldNumbers: 0, supplies: 0, discount: 0,
  joinPaint: 0, masterFlow: 0, wipeFlow: 0, borderFirst: 0,
});

/** What a placement looked like, for tools to score. */
export interface SlamContext {
  size: number; block: boolean; line: boolean; placed: number[]; corners: number; borders: number;
  /** Placed pieces that an Eye numbered, by Eye. */
  numbered: Partial<Record<Eye, number>>;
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
  /** How fast it was: 'masterstroke', 'brilliant', 'quick' or ''. */
  grade: string;
  /** Single pieces placed one after another just before this one, on this level. */
  singles: number;
  /** This placement finishes the border of the level. */
  frameClosed: boolean;
  /** Placed pieces that show a face or a tree. */
  shown: number;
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
  /** What polishing to level 2, then 3, costs, if not the usual. */
  polish?: readonly [number, number];
  /** Needs paintings that show this subject. */
  subject?: Subject;
  slam?: (c: SlamContext, t: Tally, v: number) => void;
  /** When a level, or a painting without levels, is finished whole. */
  done?: (memo: Record<string, number>, v: number) => void;
  /** Campaign only: the subject the next canvases show, if they can, and how many canvases there are to choose from. */
  steers?: Subject; doors?: number;
  /** A pairing: offered only to a player who owns a tool from each of these shelves. */
  pair?: readonly [ShelfId, ShelfId];
}

/** The Eyes polish dearer: their numbers make places sure. */
export const EYE_POLISH = [7, 10] as const;
/** How many lit pieces held on each level an Edge, Face or Tree Eye numbers, by level. */
export const LIT_NUMBERS = [1, 3, 5] as const;
export const CURIOS: Curio[] = [
  { id: 'corner', name: 'Brass Corner', price: 4, v: [60, 100, 140], badge: '+{}', text: 'Each corner piece placed: +{} paint', slam: (c, t, v) => { t.chips += v * c.corners; } },
  { id: 'frame', name: 'Gilt Frame', price: 4, v: [15, 20, 25], badge: '+{}', text: 'Each border piece placed: +{} paint', slam: (c, t, v) => { t.chips += v * c.borders; } },
  { id: 'glue', name: 'Strong Glue', price: 5, v: [4, 6, 7], badge: '+{}', text: 'Placing 2 or more pieces: +{} multiplier', slam: (c, t, v) => { if (c.size >= 2) t.mult += v; } },
  { id: 'block', name: 'Block Print', price: 7, v: [3, 3.5, 4.5], badge: '×{}', text: 'Placing a 2×2 block: ×{} multiplier', slam: (c, t, v) => { if (c.block) t.mult *= v; } },
  { id: 'ribbon', name: 'Panorama', price: 6, v: [2.5, 3, 4], badge: '×{}', text: 'Placing 3 or more in a straight line: ×{} multiplier', slam: (c, t, v) => { if (c.line && c.size >= 3) t.mult *= v; } },
  { id: 'hot', name: 'Wet on Wet', price: 7, v: [1.5, 1.8, 2.2], badge: '×{}', text: 'Flow of 8 or more: ×{} multiplier', slam: (c, t, v) => { if (c.combo >= 8) t.mult *= v; } },
  { id: 'solo', name: 'Pointillist', price: 5, v: [6, 9, 13], badge: '+{}', text: 'Placing a single piece: +{} multiplier', slam: (c, t, v) => { if (c.size === 1) t.mult += v; } },
  { id: 'encore', name: 'First Coat', price: 6, v: [1.5, 1.7, 2], badge: '×{}', text: 'First 3 placements each round: ×{} multiplier', slam: (c, t, v) => { if (c.slamIndex < 3) t.mult *= v; } },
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
  { id: 'powder', name: 'Paint Bucket', price: 7, v: [1, 2, 3], badge: '{24|48|60} around', text: 'A Splash places up to {24|48|60} pieces around it, not 8', mods: (v) => ({ bombReach: v }) },
  { id: 'star', name: 'Crosshatching', price: 6, v: [10, 20, 35], badge: '+{}', text: 'Strokes fill row and column; bonus pieces earn +{} paint a piece', mods: (v) => ({ crossComets: 1, specialChips: v }) },
  { id: 'chain', name: 'Drip Painting', price: 6, v: [1, 2, 3], badge: '+{}', text: 'Every piece a bonus piece places adds +{} flow', mods: (v) => ({ chainCombo: v }) },
  { id: 'spark', name: 'Gold Leaf', price: 5, v: [20, 35, 40], badge: '+{}', text: 'Pieces placed by bonus pieces: +{} paint each', mods: (v) => ({ specialChips: v }) },
  { id: 'stamp', name: 'Collector’s Stamp', price: 6, v: [1.5, 2.5, 4], badge: '+{}', text: '+{} multiplier for each bonus piece waiting on the table', slam: (c, t, v) => { t.mult += v * c.waiting; } },
  { id: 'gamble', name: 'Bold Stroke', price: 6, v: [5, 8, 10], badge: '+{}', text: '+{} multiplier, but mistakes cost twice the time', mods: () => ({ mistakeTime: 3 }), slam: (_c, t, v) => { t.mult += v; } },
  { id: 'patron', name: 'Patron', price: 4, v: [2, 3, 5], badge: '+${}', text: '+${} for each finished painting', mods: (v) => ({ clearCoins: v }) },
  { id: 'negative', name: 'Negative Space', price: 5, v: [5, 8, 12], badge: '+{}', text: 'Placing where no neighbour is in place yet: +{} multiplier', slam: (c, t, v) => { if (c.alone) t.mult += v; } },
  { id: 'missing', name: 'Missing Piece', price: 6, v: [1.6, 2, 2.6], badge: '×{}', text: 'Filling a hole, with every neighbour in place: ×{} multiplier', slam: (c, t, v) => { if (c.closing) t.mult *= v; } },
  { id: 'varnishing', name: 'Varnishing Day', price: 6, v: [1.8, 2.2, 2.8], badge: '×{}', text: 'Last 20 seconds of a round: ×{} multiplier', slam: (c, t, v) => { if (c.clock <= 20) t.mult *= v; } },
  { id: 'clean', name: 'Clean Brush', price: 6, v: [4, 6, 9], badge: '+{}', text: 'No mistakes yet this round: +{} multiplier', slam: (c, t, v) => { if (c.clean) t.mult += v; } },
  { id: 'years', name: 'Years of Practice', price: 6, v: [0.5, 0.8, 1], badge: '+{}…', text: 'Each level or painting you finish whole adds +{} multiplier for good (up to +{8|12|15})', done: (m, v) => { m.years = Math.max(m.years ?? 0, Math.min(v === 0.5 ? 8 : v === 0.8 ? 12 : 15, (m.years ?? 0) + v)); }, slam: (c, t) => { t.mult += c.memo.years ?? 0; } },
  { id: 'pochade', name: 'Pochade Box', price: 4, v: [1, 2, 3], badge: '+{}', text: 'Room for {1 more supply|2 more supplies|3 more supplies}', mods: (v) => ({ supplies: v }) },
  { id: 'dealer', name: 'Art Dealer', price: 5, v: [1, 2, 3], badge: '-${}', text: 'Everything on the shelves costs ${} less', mods: (v) => ({ discount: v }) },
  { id: 'undercoat', name: 'Undercoat', price: 5, v: [15, 25, 40], badge: '+{}', text: 'Each piece painted in for you: +{} paint', mods: (v) => ({ fillPaint: v }) },
  { id: 'pentimento', name: 'Pentimento', price: 6, v: [0.5, 0.8, 1.2], badge: '+{}', text: 'Each piece painted in for you: +{} multiplier until the round ends', slam: (c, t, v) => { t.mult += v * c.filled; } },
  { id: 'glaze', name: 'Glaze', price: 7, v: [1.3, 1.6, 2], badge: '×{}', text: 'Paints in a piece when each round or level starts. Placing beside a piece painted in for you: ×{} multiplier', mods: () => ({ assist: 1 }), slam: (c, t, v) => { if (c.beside) t.mult *= v; } },
  { id: 'assistant', name: 'Studio Assistant', price: 6, v: [1, 2, 3], badge: '+{}', text: 'Paints in {a piece|2 pieces|3 pieces} when a round or level starts', mods: (v) => ({ assist: v }) },
  { id: 'ground', name: 'Tinted Ground', price: 5, v: [1, 2, 3], badge: '+{}', text: 'Each piece painted in when a round or level starts: +{} flow, up to 10', mods: (v) => ({ fillFlow: v }) },
  { id: 'drybrush', name: 'Dry Brush', price: 6, v: [0.4, 0.7, 1], badge: '+{}s', text: 'Each piece a bonus piece paints in: +{}s on the clock', mods: (v) => ({ fillTime: v }) },
  { id: 'edge-eye', name: 'Edge Eye', price: 7, v: [0, 15, 35], badge: '1 2 3', text: 'Lights border pieces and their places; the first {1|3|5} held on each level show their number{|, and they earn +15 paint|, and they earn +35 paint}', eye: 'edge', polish: EYE_POLISH, slam: (c, t, v) => { t.chips += v * (c.numbered.edge ?? 0); } },
  { id: 'tesserae', name: 'Tesserae', price: 5, v: [6, 10, 16], badge: '+{}', text: 'Each join on the table puts +{} more paint on the palette', mods: (v) => ({ joinPaint: v }) },
  { id: 'stipple', name: 'Stipple', price: 6, v: [1, 1.5, 2.5], badge: '+{}…', text: 'Single pieces placed one after another: +{} multiplier for each in the run (up to +{8|12|20}). Placing 2 or more at once, or a mistake, starts it again',
    slam: (c, t, v) => { if (c.size === 1) t.mult += Math.min(v === 1 ? 8 : v === 1.5 ? 12 : 20, v * (c.singles + 1)); } },
  { id: 'impasto', name: 'Impasto', price: 6, v: [1, 2, 3], badge: '+{}', text: 'Each Masterstroke adds +{} flow, but a mistake loses all of it', mods: (v) => ({ masterFlow: v, wipeFlow: 1 }) },
  { id: 'stretcher', name: 'Stretcher Bars', price: 4, v: [10, 20, 30], badge: '+{}', text: 'Border pieces come out of the box first; each one placed: +{} paint', mods: () => ({ borderFirst: 1 }), slam: (c, t, v) => { t.chips += v * c.borders; } },
  { id: 'cartouche', name: 'Cartouche', price: 7, v: [3, 4, 5.5], badge: '×{}', text: 'The placement that finishes the border of a level: ×{} multiplier', slam: (c, t, v) => { if (c.frameClosed) t.mult *= v; } },
  { id: 'colour-eye', name: 'Colour Eye', price: 7, v: [10, 7, 5], badge: '{}', text: 'Hold a piece: the {} places whose colours match it best light up, and the first {3|5|8} pieces held on each level show their number', eye: 'colour', polish: EYE_POLISH, mods: (_v, l) => ({ heldNumbers: [3, 5, 8][l - 1]! }) },
];

/** Campaign only: these read the marks on the paintings. */
export const EYES: Curio[] = [
  { id: 'face-eye', name: 'Face Eye', price: 7, v: [0, 25, 60], badge: '1 2 3', text: 'Lights pieces that show a face and their places; the first {1|3|5} held on each level show their number{|, and they earn +25 paint|, and they earn +60 paint}', eye: 'face', polish: EYE_POLISH, subject: 'face', slam: (c, t, v) => { t.chips += v * (c.numbered.face ?? 0); } },
  { id: 'tree-eye', name: 'Tree Eye', price: 7, v: [0, 15, 40], badge: '1 2 3', text: 'Lights pieces that show trees or plants and their places; the first {1|3|5} held on each level show their number{|, and they earn +15 paint|, and they earn +40 paint}', eye: 'tree', polish: EYE_POLISH, subject: 'tree', slam: (c, t, v) => { t.chips += v * (c.numbered.tree ?? 0); } },
  { id: 'portraitist', name: 'Portraitist', price: 5, v: [2, 3, 5], badge: '+{}', text: 'Each piece placed that shows a face: +{} multiplier', subject: 'face', slam: (c, t, v) => { t.mult += v * c.marks.face; } },
  { id: 'gardener', name: 'Landscape Painter', price: 6, v: [2.5, 3, 4], badge: '×{}', text: 'Placing 3 or more, all trees or plants: ×{} multiplier', subject: 'tree', slam: (c, t, v) => { if (c.placed.length >= 3 && c.marks.tree === c.placed.length) t.mult *= v; } },
  { id: 'society', name: 'Society Portraits', price: 5, v: [15, 30, 50], badge: '+{}', text: 'The canvases you choose from show faces, if any are left; pieces with a face earn +{} paint', subject: 'face', steers: 'face', slam: (c, t, v) => { t.chips += v * c.marks.face; } },
  { id: 'pleinair', name: 'Plein Air', price: 5, v: [8, 16, 30], badge: '+{}', text: 'The canvases you choose from show trees or plants, if any are left; pieces with them earn +{} paint', subject: 'tree', steers: 'tree', slam: (c, t, v) => { t.chips += v * c.marks.tree; } },
  { id: 'connoisseur', name: 'Connoisseur', price: 5, v: [1, 2, 3], badge: '3', text: 'Three canvases to choose from{|, and they pay $1 more|, and they pay $3 more}', doors: 3 },
];

/** Pairings: each joins two kinds of tool, and is offered only to a player who owns both kinds. */
export const PAIRS: Curio[] = [
  { id: 'fresco', name: 'Fresco', price: 6, v: [1.7, 2.1, 2.6], badge: '×{}', text: 'Paints in a piece when each round or level starts. Placing 2 or more beside a piece painted in for you: ×{} multiplier', mods: () => ({ assist: 1 }), pair: ['fills', 'mosaic'], slam: (c, t, v) => { if (c.beside && c.size >= 2) t.mult *= v; } },
  { id: 'sfumato', name: 'Sfumato', price: 6, v: [3, 5, 8], badge: '+{}', text: 'Each bonus piece set off with a flow of 8 or more: +{} multiplier', pair: ['flow', 'makers'], slam: (c, t, v) => { if (c.combo >= 8) t.mult += v * c.detonations; } },
  { id: 'divisionism', name: 'Divisionism', price: 6, v: [2, 2.5, 3.2], badge: '×{}', text: 'A single piece placed at Masterstroke speed: ×{} multiplier', pair: ['singles', 'flow'], slam: (c, t, v) => { if (c.size === 1 && c.grade === 'masterstroke') t.mult *= v; } },
  { id: 'silhouette', name: 'Silhouette', price: 5, v: [8, 12, 18], badge: '+{}', text: 'Placing a single border piece: +{} multiplier', pair: ['frame', 'singles'], slam: (c, t, v) => { if (c.size === 1 && c.borders === 1) t.mult += v; } },
  { id: 'tableau', name: 'Tableau Vivant', price: 6, v: [2.5, 3, 4], badge: '×{}', text: 'Placing 2 or more that all show a face, trees or plants: ×{} multiplier', pair: ['subjects', 'mosaic'], subject: 'face', slam: (c, t, v) => { if (c.placed.length >= 2 && c.shown === c.placed.length) t.mult *= v; } },
];

/** A supply. `power` is its strength at levels 1, 2 and 3: a second of the same raises it a level. */
export interface Booster { id: string; name: string; price: number; text: string; badge: string; power?: readonly [number, number, number] }
export const BOOSTERS: Booster[] = [
  { id: 'knife', name: 'Palette Knife', price: 3, badge: '{}', text: 'Places {} loose pieces for you', power: [2, 3, 4] },
  { id: 'hourglass', name: 'Hourglass', price: 3, badge: '+{}s', text: '+{} seconds', power: [12, 20, 30] },
  { id: 'ice', name: 'Varnish', price: 3, badge: '{}s', text: 'Clock and flow stop for {}s', power: [8, 12, 16] },
  { id: 'magnet', name: 'Magnet', price: 3, badge: 'all{|+1|+2}', text: 'Joins every matching loose piece{|, then places 1 for you|, then places 2 for you}', power: [0, 1, 2] },
  { id: 'wand', name: 'Spark Brush', price: 4, badge: '{}', text: 'Turns {} loose pieces into bonus pieces', power: [2, 3, 4] },
  { id: 'numbers', name: 'Paint by Numbers', price: 4, badge: '1 2 3', text: 'Numbers every loose piece, and its place on the canvas{|, and the next 4 in the box|, and the next 8 in the box}', power: [0, 4, 8] },
  { id: 'gesso', name: 'Gesso', price: 4, badge: '{}', text: 'Paints in {} pieces that are still in the box; 50 paint each', power: [3, 5, 7] },
  { id: 'roller', name: 'Paint Roller', price: 3, badge: '{}', text: 'Raises the flow to {}', power: [12, 16, 20] },
  { id: 'turps', name: 'Turpentine', price: 2, badge: '{}', text: 'The next {} mistakes on this level are free', power: [3, 5, 7] },
  { id: 'clamp', name: 'Frame Clamp', price: 3, badge: '{}', text: 'Places {} border pieces for you', power: [2, 3, 4] },
];

/** Supplies that come only with an idea on trial, never from the shop. */
export const TRIAL_SUPPLIES: Booster[] = [
  { id: 'loupe', name: 'Loupe', price: 3, badge: 'fakes', text: 'Shows every fake on this level' },
];

export const LEVELS = 3;
/** What polishing to level 2, then 3, costs. */
export const POLISH = [5, 8] as const;
export const polishCost = (level: number, c?: { polish?: readonly number[] }): number | null => (c?.polish ?? POLISH)[level - 1] ?? null;
/** A tool with its polish: what it is worth when sold. */
export const worth = (c: { price: number; polish?: readonly number[] }, level = 1): number => Math.floor((c.price + (c.polish ?? POLISH).slice(0, level - 1).reduce((a, b) => a + b, 0)) / 2);
export const valueOf = (c: { v: Curio['v'] }, level = 1): number => c.v[Math.min(LEVELS, Math.max(1, level)) - 1]!;
/** A supply's strength at a level: seconds, pieces, mistakes. */
export const powerOf = (b: Booster, level = 1): number => b.power?.[Math.min(LEVELS, Math.max(1, level)) - 1] ?? 0;
/** Fills a card's text or badge in for a level. */
export const fill = (s: string, c: Curio | Booster, level = 1): string =>
  s.replace(/\{([^}]*)\}/g, (_, x: string) => (x ? x.split('|')[Math.min(LEVELS, Math.max(1, level)) - 1] ?? '' : String('v' in c ? valueOf(c, level) : powerOf(c, level))));

/** What the shop sorts its goods into: eight kinds of tool, and the supplies. A tool that bridges two kinds sits on both shelves. */
export type ShelfId = 'mosaic' | 'singles' | 'flow' | 'makers' | 'fills' | 'frame' | 'subjects' | 'studio' | 'boosters';
export const SHELVES: Record<ShelfId, { name: string; text: string; ids: readonly string[] }> = {
  mosaic: { name: 'Mosaic', text: 'Groups, blocks and lines', ids: ['glue', 'block', 'ribbon', 'thread', 'missing', 'table', 'tesserae', 'fresco', 'tableau'] },
  singles: { name: 'Pointillism', text: 'One piece at a time', ids: ['solo', 'negative', 'clean', 'net', 'gamble', 'stipple', 'missing', 'quick', 'divisionism', 'silhouette'] },
  flow: { name: 'Alla prima', text: 'Speed and flow', ids: ['hot', 'quick', 'candle', 'encore', 'varnishing', 'impasto', 'steady', 'sfumato', 'divisionism'] },
  makers: { name: 'Action painting', text: 'Strokes, Splashes and Swatches', ids: ['fine', 'splatter', 'swatches', 'primed', 'wheel', 'steady', 'powder', 'star', 'chain', 'spark', 'stamp', 'drybrush', 'sfumato'] },
  fills: { name: 'Workshop', text: 'Pieces painted in for you', ids: ['assistant', 'undercoat', 'pentimento', 'glaze', 'ground', 'drybrush', 'fresco'] },
  frame: { name: 'Framer', text: 'Corners and the border', ids: ['corner', 'frame', 'edge-eye', 'stretcher', 'cartouche', 'silhouette'] },
  subjects: { name: 'Studies', text: 'Faces, trees and Eyes', ids: ['face-eye', 'tree-eye', 'portraitist', 'gardener', 'society', 'pleinair', 'edge-eye', 'tableau'] },
  studio: { name: 'Studio', text: 'Time, room and coins', ids: ['clock', 'patron', 'years', 'pochade', 'dealer', 'connoisseur', 'colour-eye'] },
  boosters: { name: 'Supplies', text: 'One use each, for a tight spot', ids: BOOSTERS.map((b) => b.id) },
};
export const CURIO_SHELVES = (Object.keys(SHELVES) as ShelfId[]).filter((s) => s !== 'boosters');
/** The first shelf a tool sits on, which colours its tile. */
export const shelfOf = (id: string): ShelfId => (Object.keys(SHELVES) as ShelfId[]).find((s) => SHELVES[s].ids.includes(id)) ?? 'boosters';
/** Every shelf a tool sits on, pairings left out. */
export const shelvesOf = (id: string): ShelfId[] => (curio(id)?.pair ? [] : CURIO_SHELVES.filter((s) => SHELVES[s].ids.includes(id)));
/** A pairing is offered once a tool of each of its kinds is owned. */
export const paired = (c: Curio, owned: readonly string[]): boolean => !c.pair || c.pair.every((s) => owned.some((id) => shelvesOf(id).includes(s)));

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
  /** Every so many seconds of play, a loose piece is carried back to the box. */
  thief?: number;
  /** Every so many seconds of play, the loose pieces change places. */
  shuffle?: number;
  /** Loose pieces lie in the dark: lit only near the hand, by a wandering spotlight too, or by lightning now and then. */
  dark?: 'lamp' | 'spot' | 'storm';
  /** Loose pieces darken as the clock of the level runs down. */
  dusk?: boolean;
  /** Loose pieces show their backs until picked up. */
  facedown?: boolean;
  /** Loose pieces lie upside down until picked up. */
  mirror?: boolean;
  /** The reference is blurred. */
  fog?: boolean;
  /** The reference is broken into blocks of colour. */
  planes?: boolean;
  /** London Fog: the reference is blurred or in blocks of colour, one or the other for each painting, and fog comes and goes over the grey picture on the canvas, more often as the boss nears. */
  veil?: boolean;
  /** Parts of the reference show an earlier version, painted over since; the pieces show the painting as it is. */
  earlier?: boolean;
  /** Visitors stand before part of the canvas and move along, hiding what is behind them. */
  crowd?: boolean;
  /** A varnish line crosses each level; empty places it passes go grey and count as missing. */
  sweep?: boolean | 'both';
  /** A crowded show: a supply for every so many placements, and a bonus piece with each one. */
  chaos?: number;
  /** So many loose pieces on each level are fakes. */
  forgeries?: number;
  /** A bigger canvas: this many more rows and columns. */
  grow?: number;
  /** Now and then a part of the painting comes alive: it must be finished in time, so many seconds for each empty place, or its placed pieces come loose. */
  wake?: number;
  /** How strong the rule is, from gentle (0.4) to the boss's own (1): a lighter dark, fewer pieces turned, a slower line. */
  strength?: number;
}
export interface Boss {
  id: string; name: string; text: string; rules: BossRules; /** Too much for a first boss. */ hard?: boolean;
  /** The painting it is named after, which hangs as the boss painting when it can. */ art?: string;
  /** Whether it comes first, second or last in a campaign. */ tier?: 1 | 2 | 3;
  /** What carries pieces away, or moves them. */ by?: 'crow' | 'wind' | 'hand' | 'wave' | 'dance';
  /** Two players at one screen, where a part it names cannot be played: its name and text there. */ one?: { name: string; text: string };
  /** With its encore: what the encore adds, in a line. */ encore?: string;
}
export const BOSSES: Boss[] = [
  { id: 'miser', name: 'The Miser', text: 'Placing a single piece scores nothing', rules: { solo: 0 }, hard: true },
  { id: 'draft', name: 'The Draft', text: 'The flow dries twice as fast', rules: { heat: 0.5 } },
  { id: 'critic', name: 'The Critic', text: 'Every mistake costs 6 seconds', rules: { mistakeTime: 6 } },
];
/** Bosses named after paintings, each with a way of its own. Campaigns meet these. */
export const THEMED: Boss[] = [
  { id: 'kitchen', name: 'The Dark Kitchen', art: 'fireplace', tier: 1, text: 'Loose pieces lie in the dark. Only the ones near your hand are lit', rules: { dark: 'lamp' } },
  { id: 'crows', name: 'The Crows', art: 'wheat-field', tier: 2, by: 'crow', text: 'Every 7 seconds crows fly over the canvas, and one carries a piece back to the box: the one in your hand, if you hold one', rules: { thief: 7 } },
  { id: 'mistral', name: 'The Mistral', art: 'cypresses', tier: 3, by: 'wind', text: 'Every 7 seconds the wind blows the loose pieces to new places and knocks the piece you hold from your hand, and the flow dries faster', rules: { shuffle: 7, heat: 0.7 } },
  { id: 'reflections', name: 'Reflections', art: 'water-lilies', tier: 2, text: 'Loose pieces lie upside down, like reflections in the pond, until you pick them up', rules: { mirror: true } },
  { id: 'dusk', name: 'Dusk', art: 'wheatstacks', tier: 3, text: 'The light fades as the clock runs down, and loose pieces lie upside down until you pick them up', rules: { dusk: true, mirror: true } },
  { id: 'cards', name: 'The Card Players', art: 'card-players', tier: 1, text: 'Loose pieces lie face down until you pick them up', rules: { facedown: true } },
  { id: 'fog', name: 'London Fog', art: 'parliament', tier: 2, text: `Every ${veilPeriod(1)} seconds fog drifts over the grey picture on the canvas and clears again, and the reference is lost in fog or broken into blocks of colour`, rules: { veil: true } },
  { id: 'table', name: 'The Tilted Table', art: 'basket-apples', tier: 3, by: 'wave', text: 'Every 8 seconds the loose pieces roll to new places, and the reference is in blocks of colour', rules: { shuffle: 8, planes: true } },
  { id: 'star', name: 'The Star', art: 'the-star', tier: 1, text: 'The stage is dark. A spotlight wanders over the loose pieces, and your hand lights a few', rules: { dark: 'spot' } },
  { id: 'class', name: 'The Dance Class', art: 'dance-class', tier: 2, by: 'dance', text: 'Every 7 seconds the loose pieces change places, like dancers', rules: { shuffle: 7 } },
  { id: 'opera', name: 'Opening Night', art: 'opera-ballet', tier: 3, by: 'dance', text: 'A dark stage with a wandering spotlight, and every 9 seconds the loose pieces change places', rules: { dark: 'spot', shuffle: 9 } },
  { id: 'ejiri', name: 'The Wind at Ejiri', art: 'ejiri', tier: 1, by: 'wind', text: 'Every 8 seconds the wind blows a loose piece back into the box and knocks the piece you hold from your hand', rules: { thief: 8 } },
  { id: 'wave', name: 'The Great Wave', art: 'great-wave', tier: 2, by: 'wave', text: 'Every 8 seconds a wave washes the loose pieces to new places', rules: { shuffle: 8 } },
  { id: 'storm', name: 'Storm below the Summit', art: 'storm-fuji', tier: 3, by: 'wind', text: 'Darkness, lit by lightning every few seconds, and every 9 seconds the wind takes a loose piece and knocks the piece you hold from your hand', rules: { dark: 'storm', thief: 9 } },
  { id: 'pickpockets', name: 'The Pickpockets', art: 'fortune-teller', tier: 2, by: 'hand', text: 'Every 8 seconds a pickpocket slips a loose piece back into the box', rules: { thief: 8 } },
  { id: 'toledo', name: 'Storm over Toledo', art: 'toledo', tier: 3, by: 'wind', text: 'Darkness, lit by lightning every few seconds, and every 8 seconds the wind moves the loose pieces and knocks the piece you hold from your hand', rules: { dark: 'storm', shuffle: 8 } },
  { id: 'gulf', name: 'The Gulf Stream', art: 'gulf-stream', tier: 1, by: 'wave', text: 'Every 10 seconds a wave washes the loose pieces to new places', rules: { shuffle: 10 } },
  { id: 'musicians', name: 'The Musicians', art: 'musicians', tier: 1, text: 'Parts of the reference show an earlier version of the painting, painted over since. There, go by the pieces', rules: { earlier: true } },
  { id: 'garden', name: 'The Monet Family', art: 'monet-family', tier: 1, text: 'Visitors stand before the canvas, look a while and move along. They hide the places behind them, but take nothing', rules: { crowd: true } },
  { id: 'northeaster', name: 'Northeaster', art: 'northeaster', tier: 2, by: 'wind', text: 'Every 7 seconds the gale blows a loose piece back into the box and knocks the piece you hold from your hand', rules: { thief: 7 } },
  { id: 'crossing', name: 'The Night Crossing', art: 'delaware', tier: 3, by: 'wave', text: 'Loose pieces lie in the dark, lit only near your hand, and every 9 seconds the ice moves them', rules: { dark: 'lamp', shuffle: 9 } },
  { id: 'varnishing', name: 'Varnishing Day', art: 'salisbury', tier: 2, text: 'A varnish line crosses the canvas each level, left to right. Places it passes before you fill them go grey', rules: { sweep: true } },
  { id: 'harvesters', name: 'The Harvesters', art: 'harvesters', tier: 2, text: 'Now and then a part of the painting comes alive and starts to stir. Finish it before its time runs out, or the pieces you placed there come loose again', rules: { wake: 2.5 } },
  { id: 'forger', name: 'The Forger', art: 'maid-asleep', tier: 2, text: 'Two loose pieces on each level are fakes, a little off in colour. They never join. Drop them in the bin for fakes; placing one is a mistake', rules: { forgeries: 2 } },
  { id: 'salon', name: 'The Salon', art: 'horse-fair', tier: 3, by: 'hand', text: 'A bigger, crowded canvas: a supply for every 6 placements and a bonus piece with each, but every 8 seconds the crowd jostles the loose pieces', rules: { shuffle: 8, grow: 1, chaos: 6 } },
];
/** What a themed boss adds from the encore step on: its rules then, all of them, its text then, and a line on what is new. Tier 3 makes one rule stronger instead of adding one. */
export interface Encore { line: string; text: string; rules: BossRules; by?: Boss['by'] }
export const ENCORES: Record<string, Encore> = {
  kitchen: { line: 'The flow dries faster', text: 'Loose pieces lie in the dark. Only the ones near your hand are lit, and the flow dries faster', rules: { dark: 'lamp', heat: 0.8 } },
  fog: { line: 'Every 12 seconds the loose pieces change places', text: `Every ${veilPeriod(1)} seconds fog drifts over the grey picture on the canvas, the reference is lost in fog or broken into blocks of colour, and every 12 seconds the loose pieces change places`, rules: { veil: true, shuffle: 12 } },
  cards: { line: 'Every 10 seconds a hand slips a loose piece back into the box', text: 'Loose pieces lie face down until you pick them up, and every 10 seconds a hand slips one back into the box', rules: { facedown: true, thief: 10 }, by: 'hand' },
  star: { line: 'Every 12 seconds the loose pieces change places, like dancers', text: 'The stage is dark. A spotlight wanders over the loose pieces, your hand lights a few, and every 12 seconds they change places', rules: { dark: 'spot', shuffle: 12 }, by: 'dance' },
  ejiri: { line: 'The reference is lost in mist', text: 'Every 8 seconds the wind blows a loose piece back into the box and knocks the piece you hold from your hand, and the reference is lost in mist', rules: { thief: 8, fog: true } },
  gulf: { line: 'Loose pieces lie upside down until you pick them up', text: 'Every 10 seconds a wave washes the loose pieces to new places, and they lie upside down until you pick them up', rules: { shuffle: 10, mirror: true } },
  crows: { line: 'The reference is lost in mist', text: 'Every 7 seconds crows fly over the canvas, and one carries a piece back to the box: the one in your hand, if you hold one. The reference is lost in mist', rules: { thief: 7, fog: true } },
  reflections: { line: 'Every 12 seconds ripples move the loose pieces', text: 'Loose pieces lie upside down, like reflections in the pond, until you pick them up, and every 12 seconds ripples move them', rules: { mirror: true, shuffle: 12 }, by: 'wave' },
  class: { line: 'Loose pieces lie upside down until you pick them up', text: 'Every 7 seconds the loose pieces change places, like dancers, and they lie upside down until you pick them up', rules: { shuffle: 7, mirror: true } },
  wave: { line: 'The reference is lost in spray', text: 'Every 8 seconds a wave washes the loose pieces to new places, and the reference is lost in spray', rules: { shuffle: 8, fog: true } },
  pickpockets: { line: 'Loose pieces lie face down until you pick them up', text: 'Loose pieces lie face down until you pick them up, and every 8 seconds a pickpocket slips one back into the box', rules: { thief: 8, facedown: true } },
  northeaster: { line: 'Loose pieces lie upside down until you pick them up', text: 'Every 7 seconds the gale blows a loose piece back into the box and knocks the piece you hold from your hand, and loose pieces lie upside down until you pick them up', rules: { thief: 7, mirror: true } },
  varnishing: { line: 'A second varnish line comes from the other side', text: 'Two varnish lines cross the canvas each level, one from each side. Places they pass before you fill them go grey', rules: { sweep: 'both' } },
  harvesters: { line: 'The reference is lost in the noon haze', text: 'Now and then a part of the painting comes alive and starts to stir. Finish it before its time runs out, or the pieces you placed there come loose again. The reference is lost in the noon haze', rules: { wake: 2.5, fog: true } },
  musicians: { line: 'The reference is a little misty as well', text: 'Parts of the reference show an earlier version of the painting, painted over since, and the reference is misty', rules: { earlier: true, fog: true } },
  garden: { line: 'The reference is a little misty as well', text: 'Visitors stand before the canvas, look a while and move along, and the reference is misty', rules: { crowd: true, fog: true } },
  forger: { line: 'Three fakes on each level, not two', text: 'Three loose pieces on each level are fakes, a little off in colour. They never join. Drop them in the bin for fakes; placing one is a mistake', rules: { forgeries: 3 } },
  mistral: { line: 'The wind blows every 6 seconds, not 7', text: 'Every 6 seconds the wind blows the loose pieces to new places and knocks the piece you hold from your hand, and the flow dries faster', rules: { shuffle: 6, heat: 0.7 } },
  dusk: { line: 'Loose pieces lie face down, not upside down', text: 'The light fades as the clock runs down, and loose pieces lie face down until you pick them up', rules: { dusk: true, facedown: true } },
  table: { line: 'The pieces roll every 6 seconds, not 8', text: 'Every 6 seconds the loose pieces roll to new places, and the reference is in blocks of colour', rules: { shuffle: 6, planes: true } },
  opera: { line: 'The dancers move every 7 seconds, not 9', text: 'A dark stage with a wandering spotlight, and every 7 seconds the loose pieces change places', rules: { dark: 'spot', shuffle: 7 } },
  storm: { line: 'The wind takes a piece every 7 seconds, not 9', text: 'Darkness, lit by lightning every few seconds, and every 7 seconds the wind takes a loose piece and knocks the piece you hold from your hand', rules: { dark: 'storm', thief: 7 } },
  toledo: { line: 'The wind moves the pieces every 6 seconds, not 8', text: 'Darkness, lit by lightning every few seconds, and every 6 seconds the wind moves the loose pieces and knocks the piece you hold from your hand', rules: { dark: 'storm', shuffle: 6 } },
  crossing: { line: 'The ice moves the pieces every 7 seconds, not 9', text: 'Loose pieces lie in the dark, lit only near your hand, and every 7 seconds the ice moves them', rules: { dark: 'lamp', shuffle: 7 } },
  salon: { line: 'The crowd jostles every 6 seconds, not 8', text: 'A bigger, crowded canvas: a supply for every 6 placements and a bonus piece with each, but every 6 seconds the crowd jostles the loose pieces', rules: { shuffle: 6, grow: 1, chaos: 6 } },
};
/** A boss with its encore, where it has one. */
export function encored(b: Boss): Boss {
  const e = ENCORES[b.id];
  return e ? { ...b, text: e.text, rules: e.rules, ...(e.by ?? b.by ? { by: e.by ?? b.by } : {}), encore: e.line } : b;
}
/** The bosses of the campaign for two: each challenge made harder. What is only for two is in the challenge's own rules (src/core/duo.ts). */
export const DUO_BOSSES: Boss[] = [
  { id: 'corners', name: 'The Corners Turn', text: 'The corners change hands at each new level: blue becomes orange, and orange blue', rules: {} },
  { id: 'line', name: 'The Moving Line', text: 'The middle line moves at each level: a third of the way across, then half way, then two thirds', rules: {} },
  { id: 'back-to-back', name: 'Back to Back', text: 'One brief after another, with hardly a pause, and a missed one costs 5 seconds', rules: {} },
  { id: 'by-place', name: 'Sorted by Place', text: 'Three trays, one for each third of the canvas: left, centre and right. A piece in the wrong tray costs 2 seconds', rules: {} },
  { id: 'eyes', name: 'Eyes and Hands', text: 'The room is dark. The Eyes carry the lamp and move nothing; the Hands move pieces only where the lamp shines', rules: { dark: 'lamp' },
    one: { name: 'The Dark Room', text: 'The room is dark. Loose pieces are lit only near each hand' } },
  { id: 'magpies', name: 'The Magpies', by: 'crow', text: 'Every 5 seconds a magpie carries a loose piece back to the box. The Warden pins groups where no magpie can take them', rules: { thief: 5 } },
  { id: 'exhibition', name: 'The Summer Exhibition', text: 'A bigger, crowded canvas with a supply for every 5 placements and a bonus piece with each, while two varnish lines cross each level, one from each side', rules: { grow: 1, chaos: 5, sweep: 'both' } },
];
/** Bosses of the arcade and of your own rules, from before. All but the first also stop the flow at ×3 on the last level. */
export const VILLAINS: Boss[] = [...BOSSES.filter((b) => b.id !== 'draft'), { id: 'hoarder', name: 'The Hoarder', text: 'You can hold only 5 pieces', rules: { capacity: -3 } },
  { id: 'purist', name: 'The Purist', text: 'Strokes come half as often', rules: { stroke: 2 } }, { id: 'minimalist', name: 'The Minimalist', text: 'The palette holds at most 60 paint', rules: { palette: 60 } }];
/** A campaign's three bosses: ones whose paintings it holds where it can, so an artist meets their own; the first gentle, the last the hardest. */
export function bossesFor(has: (art: string) => boolean, rng: () => number): Boss[] {
  const used = new Set<string>();
  return ([1, 2, 3] as const).map((tier) => {
    const all = THEMED.filter((b) => b.tier === tier && !used.has(b.id));
    const held = all.filter((b) => has(b.art!)), from = held.length ? held : all, b = from[Math.floor(rng() * from.length)]!;
    used.add(b.id);
    return b;
  });
}

// ---- Acts: the paintings before a boss play its main rule gently, a little stronger each time.
/** The rule an act practises: the boss's first, leaving out a bigger canvas and the crowd. */
export function mainRule(b: Boss): keyof BossRules | null {
  return (Object.keys(b.rules) as (keyof BossRules)[]).find((k) => k !== 'grow' && k !== 'chaos' && k !== 'strength') ?? null;
}
/** A boss's main rule at a strength below 1: waits a little longer (at most 45% at the gentlest), a lighter dark, fewer pieces turned, a slower line. */
export function gentle(b: Boss, s: number): BossRules {
  const k = mainRule(b);
  if (!k) return {};
  if (s >= 1) return { [k]: b.rules[k] };
  const v = b.rules[k], toward = (usual: number) => usual + ((v as number) - usual) * s;
  switch (k) {
    case 'thief': case 'shuffle': return { [k]: Math.round((v as number) * (1 + (1 - s) * 0.75)) };
    case 'palette': return { palette: Math.round((v as number) / s) };
    case 'heat': case 'solo': case 'stroke': return { [k]: toward(1) };
    case 'mistakeTime': case 'capacity': return { [k]: Math.round(toward(0)) };
    case 'forgeries': return { forgeries: Math.max(1, Math.floor((v as number) * s)) };
    default: return { [k]: v, strength: s };
  }
}
/** London Fog: how many seconds pass between one fog over the canvas and the next, at a strength. Shorter as the boss nears: 16 at the gentlest, 6 at the boss. */
export function veilPeriod(s = 1): number { return Math.round(22 - 16 * s); }
/** How the reference is hidden: blurred, in blocks of colour, or not at all. London Fog picks one for each painting, by its seed. */
export function veilKind(r: BossRules, seed: number): 'fog' | 'planes' | null {
  if (r.veil) return Math.imul(seed | 0, 0x9e3779b1) >>> 31 ? 'planes' : 'fog';
  return r.fog ? 'fog' : r.planes ? 'planes' : null;
}
/** Whether a rule that touches only some pieces at this strength touches this one. The same pieces every time. */
export const touched = (p: number, s = 1): boolean => s >= 1 || (Math.imul(p + 1, 0x9e3779b1) >>> 0) / 2 ** 32 < s;
const AGENTS: Record<NonNullable<Boss['by']>, string> = { crow: 'a crow', wind: 'the wind', hand: 'a hand', wave: 'a wave', dance: 'a dancer' };
/** What a gentle rule does, in a line, for the door and the banner. */
export function practiceText(b: Boss, r: BossRules): string {
  const some = (r.strength ?? 1) < 0.7 ? 'Some' : 'Most';
  const hand = b.by === 'crow' ? ': the one in your hand, if you hold one' : b.by === 'wind' ? ' and knocks the piece you hold from your hand' : '';
  if (r.thief) return `Every ${r.thief} seconds ${AGENTS[b.by ?? 'hand']} takes ${b.by === 'crow' ? 'a piece' : 'a loose piece'} back to the box${hand}`;
  if (r.shuffle) return `Every ${r.shuffle} seconds the loose pieces change places${b.by === 'wind' ? hand : ''}`;
  if (r.dark === 'lamp') return 'The room is dim. Loose pieces are brighter near your hand';
  if (r.dark === 'spot') return 'The stage is dim. A spotlight wanders over the loose pieces';
  if (r.dark === 'storm') return 'The table is dim, and lightning lights it now and then';
  if (r.veil) return `Every ${veilPeriod(r.strength)} seconds fog drifts over the grey picture on the canvas, and the reference is a little misty or in blocks of colour`;
  if (r.fog) return 'The reference is a little misty';
  if (r.forgeries) return `${r.forgeries === 1 ? 'One loose piece on each level is a fake' : `${r.forgeries} loose pieces on each level are fakes`}, a little off in colour. Drop fakes in the bin`;
  if (r.planes) return 'The reference is broken into small blocks of colour';
  if (r.earlier) { const n = earlierCount(r.strength); return `${n === 1 ? 'One part' : `${n} parts`} of the reference ${n === 1 ? 'shows' : 'show'} an earlier version of the painting`; }
  if (r.crowd) { const n = crowdCount(r.strength); return `${n === 1 ? 'A visitor stands' : `${n} visitors stand`} before the canvas now and then, hiding the places behind`; }
  if (r.facedown) return `${some} loose pieces lie face down until you pick them up`;
  if (r.mirror) return `${some} loose pieces lie upside down until you pick them up`;
  if (r.dusk) return 'The light dims a little as the clock runs down';
  if (r.sweep) return 'A slow varnish line crosses each level. Empty places it passes go grey';
  if (r.heat) return 'The flow dries a little faster';
  if (r.mistakeTime) return `Every mistake costs ${r.mistakeTime} seconds`;
  if (r.solo !== undefined) return 'Placing a single piece scores less';
  if (r.capacity) return `You can hold ${-r.capacity} piece${r.capacity === -1 ? '' : 's'} fewer`;
  if (r.stroke) return 'Strokes come a little less often';
  if (r.palette) return `The palette holds at most ${r.palette} paint`;
  return b.text;
}

export const CHAIN_CAP = 4;
/** The same bosses, never a hard one first. */
export function gentleFirst(list: readonly Boss[]): Boss[] {
  const i = list.findIndex((b) => !b.hard), first = list[i];
  return first ? [first, ...list.filter((b) => b !== first)] : [...list];
}

export const curio = (id: string): Curio => (CURIOS.find((c) => c.id === id) ?? EYES.find((c) => c.id === id) ?? PAIRS.find((c) => c.id === id))!;
export const bossOf = (id: string | null): Boss | null => VILLAINS.find((b) => b.id === id) ?? BOSSES.find((b) => b.id === id) ?? THEMED.find((b) => b.id === id) ?? DUO_BOSSES.find((b) => b.id === id) ?? null;
export const booster = (id: string): Booster => (BOOSTERS.find((b) => b.id === id) ?? TRIAL_SUPPLIES.find((b) => b.id === id))!;
export function modsFor(ids: readonly string[], polish: Record<string, number> = {}): Mods {
  const m = baseMods();
  for (const id of ids) {
    const c = curio(id), level = polish[id] ?? 1;
    for (const [k, v] of Object.entries(c.mods?.(valueOf(c, level), level) ?? {})) m[k as keyof Mods] += v;
  }
  m.strokeEvery = Math.max(1, m.strokeEvery);
  return m;
}

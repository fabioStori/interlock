// Each collection plays its own way (v0.108): a small give and a small take, from what its paintings are known for.
// Chosen with the campaign's collection, so opening a collection opens a new kind of puzzle, not only new pictures (PLAN §3.4b).
// Rules a tool sets as a threshold (Splash, Swatch, Colour Wheel) are left alone: added on, they would make the tool worse than its card.
// Some share a knob with a preset (Vermilion with the Action Painter, Layered greens with the Restorer): they add up, as tools do.
// The bot keeps each close to the usual win rate (tools/traits-check.mjs).
import type { Mods } from './items.ts';

export interface Trait {
  /** Its name, in a few words. */
  name: string;
  /** What it gives and takes in a few words, for the banner as a campaign begins (no time to read in play). */
  brief: string;
  /** What it gives and what it takes, in a line. */
  text: string;
  /** Added to every painting's rules. */
  mods?: Partial<Mods>;
  /** Clocks are this much as long. */
  clock?: number;
}

export const TRAITS: Readonly<Record<string, Trait>> = {
  vangogh: { name: 'Thick paint', brief: 'bonus pieces pay more, mistakes cost more', text: 'Pieces placed by bonus pieces earn +4 paint each, but a mistake costs 2 seconds more', mods: { specialChips: 4, mistakeTime: 2 } },
  monet: { name: 'Open air', brief: 'longer flow, one piece fewer in hand', text: 'The flow takes 0.75 seconds longer to dry, but you hold one piece fewer', mods: { heat: 0.75, capacity: -1 } },
  cezanne: { name: 'Planes of colour', brief: 'one more piece in hand, mistakes cost more', text: 'You hold one piece more, but a mistake costs a second more', mods: { capacity: 1, mistakeTime: 1 } },
  degas: { name: 'Stage lights', brief: 'a bonus piece each level, shorter clocks', text: 'Each level starts with a bonus piece, but clocks are 5% shorter', mods: { startBonus: 1 }, clock: 0.95 },
  hokusai: { name: 'Prints for all', brief: 'cheaper shop, shorter flow', text: 'Everything on the shelves costs $2 less, but the flow dries a quarter of a second sooner', mods: { discount: 2, heat: -0.25 } },
  japan: { name: 'Woodblocks', brief: 'joins pay more, mistakes cost more', text: 'Each join puts +3 more paint on the palette, but a mistake costs 2 seconds more', mods: { joinPaint: 3, mistakeTime: 2 } },
  modern: { name: 'Paint in tubes', brief: 'room for a supply more, shorter clocks', text: 'You have room for one more supply, but clocks are 5% shorter', mods: { supplies: 1 }, clock: 0.95 },
  masters: { name: 'Slow glazes', brief: 'longer clocks, two pieces fewer in hand', text: 'Clocks are 20% longer, but you hold two pieces fewer', mods: { capacity: -2 }, clock: 1.2 },
  america: { name: 'Wide country', brief: 'longer levels, shorter flow', text: 'Each level is 10 seconds longer, but the flow dries a quarter of a second sooner', mods: { time: 10, heat: -0.25 } },
  water: { name: 'Still water', brief: 'longer flow, shorter clocks', text: 'The flow takes 1.25 seconds longer to dry, but clocks are 10% shorter', mods: { heat: 1.25 }, clock: 0.9 },
  people: { name: 'A steady sitter', brief: 'Masterstrokes add flow, mistakes lose it', text: 'Each Masterstroke adds +2 flow, but a mistake loses all of it', mods: { masterFlow: 2, wipeFlow: 1 } },
  blue: { name: 'Cool light', brief: 'two more pieces in hand, shorter clocks', text: 'You hold two pieces more, but clocks are 10% shorter', mods: { capacity: 2 }, clock: 0.9 },
  gold: { name: 'Gilding', brief: 'gold pays more, mistakes cost more', text: 'Each painting hung in gold pays $2 more, but a mistake costs 2 seconds more', mods: { clearCoins: 2, mistakeTime: 2 } },
  green: { name: 'Layered greens', brief: 'a piece painted in each level, shorter flow', text: 'A piece is painted in when each level starts, but the flow dries a quarter of a second sooner', mods: { assist: 1, heat: -0.25 } },
  red: { name: 'Vermilion', brief: 'Strokes come sooner, mistakes cost more', text: 'A Stroke comes one placement sooner, but a mistake costs 2 seconds more', mods: { strokeEvery: -1, mistakeTime: 2 } },
};

// ---- Seals (v0.112): a collection won gives its seal, which lends its way to another campaign, lighter: every number
// of the way halved (a half second or a tenth of a second where it must be rounded); one piece in hand, one supply, one
// bonus piece or one placement cannot be halved, so it stays whole. Same name and brief as the way: the same give and take.
// tools/seals-check.mjs weighs each against no seal.
const sealed = (id: string, text: string, mods: Partial<Mods>, clock?: number): Trait => ({ name: TRAITS[id]!.name, brief: TRAITS[id]!.brief, text, mods, ...(clock ? { clock } : {}) });
export const SEALS: Readonly<Record<string, Trait>> = {
  vangogh: sealed('vangogh', 'Pieces placed by bonus pieces earn +2 paint each, but a mistake costs a second more', { specialChips: 2, mistakeTime: 1 }),
  monet: sealed('monet', 'The flow takes 0.4 seconds longer to dry, but you hold one piece fewer', { heat: 0.4, capacity: -1 }),
  cezanne: sealed('cezanne', 'You hold one piece more, but a mistake costs half a second more', { capacity: 1, mistakeTime: 0.5 }),
  degas: sealed('degas', 'Each level starts with a bonus piece, but clocks are 3% shorter', { startBonus: 1 }, 0.97),
  hokusai: sealed('hokusai', 'Everything on the shelves costs $1 less, but the flow dries a tenth of a second sooner', { discount: 1, heat: -0.1 }),
  japan: sealed('japan', 'Each join puts +2 more paint on the palette, but a mistake costs a second more', { joinPaint: 2, mistakeTime: 1 }),
  modern: sealed('modern', 'You have room for one more supply, but clocks are 3% shorter', { supplies: 1 }, 0.97),
  masters: sealed('masters', 'Clocks are 10% longer, but you hold one piece fewer', { capacity: -1 }, 1.1),
  america: sealed('america', 'Each level is 5 seconds longer, but the flow dries a tenth of a second sooner', { time: 5, heat: -0.1 }),
  water: sealed('water', 'The flow takes 0.6 seconds longer to dry, but clocks are 5% shorter', { heat: 0.6 }, 0.95),
  people: sealed('people', 'Each Masterstroke adds +1 flow, but a mistake loses all of it', { masterFlow: 1, wipeFlow: 1 }),
  blue: sealed('blue', 'You hold one piece more, but clocks are 5% shorter', { capacity: 1 }, 0.95),
  gold: sealed('gold', 'Each painting hung in gold pays $1 more, but a mistake costs a second more', { clearCoins: 1, mistakeTime: 1 }),
  green: sealed('green', 'A piece is painted in when each level starts, but the flow dries a tenth of a second sooner', { assist: 1, heat: -0.1 }),
  red: sealed('red', 'A Stroke comes one placement sooner, but a mistake costs a second more', { strokeEvery: -1, mistakeTime: 1 }),
};
/** The letters on a seal: one for most, two where one would be shared. */
export const SEAL_LETTERS: Readonly<Record<string, string>> = { vangogh: 'VG', monet: 'M', cezanne: 'C', degas: 'D', hokusai: 'H', japan: 'J', modern: 'I', masters: 'O', america: 'A', water: 'W', people: 'P', blue: 'B', gold: 'Go', green: 'Gr', red: 'R' };/** A collection's seal, if it has one. */
export const sealOf = (collection: string | null | undefined): Trait | null => (collection && SEALS[collection]) || null;

/** The way a collection plays; none for the whole gallery or anything unknown. */
export const traitOf = (collection: string | null | undefined): Trait | null => (collection && TRAITS[collection]) || null;

/** Rules added up: a preset's and a collection's together. */
export function addMods(...all: (Partial<Mods> | undefined)[]): Partial<Mods> | undefined {
  const out: Partial<Mods> = {};
  for (const m of all) for (const [k, v] of Object.entries(m ?? {})) out[k as keyof Mods] = (out[k as keyof Mods] ?? 0) + (v as number);
  return Object.keys(out).length ? out : undefined;
}

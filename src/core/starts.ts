// Presets: ways to begin a campaign, each with a pair of tools, maybe supplies, and one small rule of its own.
// A campaign begins with a preset, or with a paintbox packed by points (Custom), never both.
import type { Mods } from './items';

export type StartId = 'apprentice' | 'mosaicist' | 'miniaturist' | 'watercolourist' | 'restorer' | 'framer' | 'copyist' | 'action';

export interface Start {
  id: StartId;
  name: string;
  /** Who it suits, in a few words. */
  suits: string;
  tools: readonly string[];
  /** Tools that start polished, and to what level. */
  polish?: Readonly<Record<string, number>>;
  supplies?: readonly string[];
  /** Its own rule, in words, if it has one. */
  rule?: string;
  /** Its rule, as it changes every painting. */
  mods?: Partial<Mods>;
  /** Clocks are this much as long. */
  clock?: number;
  /** Tool slots more, or fewer. */
  slots?: number;
  /** Open from the start, whatever is in the paintbox. */
  always?: true;
  /** A deed that opens it too, in the way it plays (v0.110): its tools kept, or this. */
  deed?: Deed;
}

/** What a player has done, for the deeds that open presets (v0.110). */
export interface Feats {
  /** The most joined pieces placed as one group. */ group: number;
  /** Paintings hung with no mistakes. */ clean: number;
  /** The most seconds left on a level finished. */ spare: number;
  /** Paintings hung, and in gold. */ hung: number; gold: number;
  /** The highest step of the ladder a painting is hung at. */ step: number;
  /** Bosses beaten. */ bosses: number;
}
export interface Deed { key: keyof Feats; need: number; /** "Place 8 pieces at once": how it opens, in a few words. */ text: string }
export const NO_FEATS: Feats = { group: 0, clean: 0, spare: 0, hung: 0, gold: 0, step: 0, bosses: 0 };

export const STARTS: readonly Start[] = [
  { id: 'apprentice', name: 'The Apprentice', suits: 'New players', always: true, tools: ['clock'], supplies: ['hourglass', 'turps'] },
  { id: 'mosaicist', name: 'The Mosaicist', suits: 'Big groups', tools: ['glue', 'block'], rule: 'Each join puts +10 more paint on the palette, but you hold one piece fewer', mods: { joinPaint: 10, capacity: -1 }, deed: { key: 'group', need: 6, text: 'Place a group of 6 joined pieces' } },
  { id: 'miniaturist', name: 'The Miniaturist', suits: 'Careful single pieces', tools: ['solo', 'clean'], rule: 'The first mistake on each level is free', mods: { freeMistakes: 1 }, deed: { key: 'clean', need: 3, text: 'Hang 3 paintings with no mistakes' } },
  { id: 'watercolourist', name: 'The Watercolourist', suits: 'Fast players', tools: ['hot', 'quick'], rule: 'Flow takes 1s longer to dry, but clocks are 15% shorter', mods: { heat: 1 }, clock: 0.85, deed: { key: 'spare', need: 30, text: 'Finish a level with 30 seconds left' } },
  { id: 'restorer', name: 'The Restorer', suits: 'Steady players', tools: ['undercoat', 'glaze'], rule: 'A piece is painted in when each level starts, but there is one tool slot fewer', mods: { assist: 1 }, slots: -1, deed: { key: 'hung', need: 5, text: 'Hang 5 paintings' } },
  { id: 'framer', name: 'The Framer', suits: 'Players who start with the edge', tools: ['corner', 'edge-eye'], rule: 'Border pieces come out of the box first', mods: { borderFirst: 1 }, deed: { key: 'gold', need: 5, text: 'Hang 5 paintings in gold' } },
  { id: 'copyist', name: 'The Copyist', suits: 'Players who read the picture', tools: ['face-eye', 'colour-eye'], polish: { 'face-eye': 2, 'colour-eye': 2 }, rule: 'Both Eyes start at level 2', deed: { key: 'step', need: 3, text: 'Hang a painting at Step 3' } },
  { id: 'action', name: 'The Action Painter', suits: 'Bonus pieces', tools: ['splatter', 'fine'], rule: 'A Stroke comes one placement sooner', mods: { strokeEvery: -1 }, deed: { key: 'bosses', need: 5, text: 'Beat 5 bosses' } },
];

export const startOf = (id: string | null | undefined): Start | null => STARTS.find((s) => s.id === id) ?? null;
export const isStart = (id: unknown): id is StartId => typeof id === 'string' && STARTS.some((s) => s.id === id);

/** A preset is open once all its tools are in the paintbox, or its deed is done (v0.110); `kept` are those opened before v0.47, by what a player had done. */
export const presetOpen = (s: Start, owned: readonly string[], kept: readonly string[] = [], feats: Feats = NO_FEATS): boolean => !!s.always || kept.includes(s.id) || s.tools.every((id) => owned.includes(id)) || deedDone(s, feats);
/** Its deed done: how many of it, at most what it needs. */
export const deedDone = (s: Start, f: Feats): boolean => !!s.deed && f[s.deed.key] >= s.deed.need;
/** A deed told with how far (3 of 5): one counted, not a best or a once. */
export const counted = (s: Start): boolean => !!s.deed && ['hung', 'gold', 'bosses', 'clean'].includes(s.deed.key);
export const deedSoFar = (s: Start, f: Feats): number => (s.deed ? Math.min(s.deed.need, f[s.deed.key]) : 0);
/** The tools a preset still needs in the paintbox. */
export const missing = (s: Start, owned: readonly string[]): string[] => s.tools.filter((id) => !owned.includes(id));

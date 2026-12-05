// Starts: ways to begin a campaign, each with a pair of tools, maybe supplies, and one small rule of its own.
import type { Mods } from './items';

export type StartId = 'apprentice' | 'mosaicist' | 'miniaturist' | 'watercolourist' | 'restorer' | 'framer' | 'copyist' | 'action';

/** What counts toward opening a start, across campaigns. */
export interface Feats {
  /** Bosses beaten in all. */
  bosses: number;
  /** Paintings hung in gold. */
  gold: number;
  /** The furthest boss beaten in one campaign: 1, 2 or 3 (a campaign won). */
  furthest: number;
  /** A painting finished with no mistakes. */
  clean: boolean;
}
export const NO_FEATS: Feats = { bosses: 0, gold: 0, furthest: 0, clean: false };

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
  /** What opens it, in words, and whether it is open. */
  opens: string;
  open: (f: Feats) => boolean;
}

export const STARTS: readonly Start[] = [
  { id: 'apprentice', name: 'The Apprentice', suits: 'New players', tools: ['clock'], supplies: ['hourglass', 'turps'], opens: 'Open from the start', open: () => true },
  { id: 'mosaicist', name: 'The Mosaicist', suits: 'Big groups', tools: ['glue', 'block'], rule: 'Each join puts +10 more paint on the palette, but you hold one piece fewer', mods: { joinPaint: 10, capacity: -1 }, opens: 'Open from the start', open: () => true },
  { id: 'miniaturist', name: 'The Miniaturist', suits: 'Careful single pieces', tools: ['solo', 'clean'], rule: 'The first mistake on each level is free', mods: { freeMistakes: 1 }, opens: 'Beat a first boss', open: (f) => f.furthest >= 1 },
  { id: 'watercolourist', name: 'The Watercolourist', suits: 'Fast players', tools: ['hot', 'quick'], rule: 'Flow takes 1s longer to dry, but clocks are 15% shorter', mods: { heat: 1 }, clock: 0.85, opens: 'Beat a second boss', open: (f) => f.furthest >= 2 },
  { id: 'restorer', name: 'The Restorer', suits: 'Steady players', tools: ['undercoat', 'glaze'], rule: 'A piece is painted in when each level starts, but there is one tool slot fewer', mods: { assist: 1 }, slots: -1, opens: 'Finish a painting with no mistakes', open: (f) => f.clean },
  { id: 'framer', name: 'The Framer', suits: 'Players who start with the edge', tools: ['corner', 'edge-eye'], rule: 'Border pieces come out of the box first', mods: { borderFirst: 1 }, opens: 'Hang 5 paintings in gold', open: (f) => f.gold >= 5 },
  { id: 'copyist', name: 'The Copyist', suits: 'Players who read the picture', tools: ['face-eye', 'colour-eye'], polish: { 'face-eye': 2, 'colour-eye': 2 }, rule: 'Both Eyes start at level 2', opens: 'Win a campaign', open: (f) => f.furthest >= 3 },
  { id: 'action', name: 'The Action Painter', suits: 'Bonus pieces', tools: ['splatter', 'fine'], rule: 'A Stroke comes one placement sooner', mods: { strokeEvery: -1 }, opens: 'Beat 10 bosses', open: (f) => f.bosses >= 10 },
];

export const startOf = (id: string | null | undefined): Start | null => STARTS.find((s) => s.id === id) ?? null;
export const isStart = (id: unknown): id is StartId => typeof id === 'string' && STARTS.some((s) => s.id === id);

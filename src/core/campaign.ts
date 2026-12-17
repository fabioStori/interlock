// A campaign: ten paintings from one box, three levels each, a shop after each painting, two covered canvases to choose from.
import { collection, paintingsIn, themedWon } from './collections.ts';
import type { Commission } from './mix.ts';
import { CUTS, makeRng, type CutStyle } from './cut.ts';
import { TOP_STEP, USUAL, readRules, type Rules } from './difficulty.ts';
/** On the ladder's step 7, the painting that brings the second boss's rule early, and how strongly. */
export const EARLY_AT = 1, EARLY_STRENGTH = 0.6;
import { CHAIN_CAP, CURIOS, CURIO_SHELVES, EYES, gentle, PAIRS, SHELVES, shelvesOf, booster, bossOf, curio, BOOSTERS, bossesFor, encored, THEMED, type Boss, type BossRules, type Curio, type Mods, type ShelfId } from './items.ts';
import { atScreen, CHALLENGES, drawActs, isChallenge, type Challenge, type DuoAt } from './duo.ts';
import { TWISTS, type TwistId } from './twists.ts';
import { makeLayout, MASKS, shapeLayout, type Layout, type Shape } from './layout.ts';
import { LEAST, markedPieces, partsOn, SUBJECTS, type Marks, type Parts, type Subject } from './marks.ts';
import type { Level, Resume, Round, Special } from './round.ts';
import type { Pack } from './paintbox.ts';
import { COINS_PER_POINT } from './paintbox.ts';
import { Run, type Offer } from './run.ts';
import { isStart, startOf, type StartId } from './starts.ts';
import { addMods, sealOf, traitOf, type Trait } from './traits.ts';
import { fittedSections, levelSizes, outsideIn } from './sections.ts';

/** Goals with 1, 2 or 3 levels a painting. Fewer levels pay fewer level-end bonuses, so the goals come down to keep the same chance (simulator: average player). */
export const LEVEL_GOAL = [0.65, 0.9, 1] as const;
/** A level made of n parts gets this share of their clocks added up: with more of the canvas open at once, places are found faster (playtest, 5 Dec 2026). */
export const joinedTime = (secs: number, n: number): number => (n <= 1 ? secs : Math.round((secs * (1 - 0.1 * (n - 1))) / 5) * 5);
export interface PaintingPlan { rows: number; cols: number; secs: readonly [number, number, number]; goal: number; boss: boolean }
const plan = (rows: number, cols: number, a: number, b: number, c: number, goal: number, boss = false): PaintingPlan => ({ rows, cols, secs: [a, b, c], goal, boss });
/** Goals come from tools/campaign-check.mjs. */
export const STANDARD: PaintingPlan[] = [
  plan(4, 6, 45, 45, 60, 4000), plan(5, 6, 45, 45, 60, 6000), plan(5, 7, 50, 50, 65, 9000), plan(5, 8, 65, 65, 80, 13000, true),
  plan(6, 6, 55, 55, 70, 19000), plan(5, 8, 60, 60, 75, 24000), plan(6, 9, 85, 85, 100, 27500, true),
  plan(6, 8, 70, 70, 90, 34000), plan(6, 9, 80, 80, 95, 39500), plan(7, 10, 105, 105, 125, 41500, true),
];
/** The last painting of each act, its boss: paintings 1 to 4, 5 to 7 and 8 to 10. */
export const ACT_ENDS = STANDARD.flatMap((p, i) => (p.boss ? [i] : []));
/** Ideas on trial that make a painting easier ask for this much more, each. */
export const HELPFUL: Partial<Record<TwistId, number>> = { briefs: 0.05 };
export const START_BOOSTERS = ['knife', 'hourglass'];
/** A special canvas asks for this much more than its size would. */
export const SPECIAL_GOAL = 1.15, SPECIALS = 4;
/** How often a canvas is cut in the usual way: always at first, then mostly, then less. */
const CLASSIC = 0.45, MOSTLY_CLASSIC = 0.7;

// ---- What a campaign brings in, painting by painting (0 is the first). Arcade, daily and custom games have everything from the start.
/** The first painting with Splashes, with Swatches, with new cuts, with canvases of other shapes. */
export const TAUGHT = { splash: 1, swatch: 2, cuts: 2, odd: 4 } as const;
/** The painting after which each shelf is in the shop. */
export const SHELF_FROM: Record<ShelfId, number> = { mosaic: 0, singles: 0, flow: 0, studio: 0, boosters: 0, makers: 1, frame: 2, fills: 3, subjects: 3 };
/** The painting after which pairings can be on a shelf. */
export const PAIRS_FROM = 4;
/** The first painting of each idea: those on trial if switched on, commissions and the wall of the last painting always. */
export const IDEA_FROM: Record<TwistId, number> = { commission: 2, briefs: 2, abyme: 9 };
/** Supplies a covered canvas can hold before Swatches come in. */
const SIMPLE_SUPPLIES = ['hourglass', 'ice', 'knife', 'turps'];
/** The paintings that can be a canvas of another shape: after the second boss's teaching, none on a boss. */
const ODD_SPOTS = [4, 5, 7, 8];
/** Painting score that earns a coin after levels 1 and 2, as a share of the goal. */
export const PACE = [0.28, 0.6] as const;

// ---- New canvases on the doors (v0.111): each opened by a choice at a campaign's end; for one player, never on a boss.
export type CanvasKind = 'study' | 'copy' | 'under';
export const CANVAS_KINDS: readonly CanvasKind[] = ['study', 'copy', 'under'];
export const isCanvasKind = (v: unknown): v is CanvasKind => CANVAS_KINDS.includes(v as CanvasKind);
/** From this painting on (0 is the first), one door is one of the kinds open this often, when the others are plain canvases. */
export const KINDS_FROM = 1, KIND_CHANCE = 0.5;
/** A Study: a row and a column fewer, its clocks by its size, its goal a little under its size (fewer pieces build less flow), and coins for its prize. */
export const STUDY = { less: 1, goal: 0.85, coins: 5 } as const;
/** A Master copy asks a little less, for its lack of supplies. */
export const COPY = { goal: 0.92 } as const;
/** A new kind of canvas, said as its painting begins. */
export const KIND_NEWS: Record<CanvasKind, string> = { study: 'A Study: a smaller canvas on shorter clocks', copy: 'A Master copy: no supplies and no helps', under: 'An Underpainting: pieces painted in for you as each level starts' };
/** An Underpainting: pieces painted in as each level starts; its goal a little lower, since fewer pieces are left to place (tools/canvas-check.mjs). */
export const UNDER = { assist: 3, goal: 0.95 } as const;

export interface Art { id: string; title: string; artist: string; date: string; file: string; subject: string; w: number; h: number; marks: Marks; /** The track it plays, if not its own. */ music?: string; /** The collections it hangs in. */ tags?: string[]; /** For its label on the wall. */ facts?: string[]; museum?: string; source?: string }
export type Reward = { kind: 'coins'; coins: number } | { kind: 'booster'; id: string } | { kind: 'reroll' } | { kind: 'curios'; ids: string[] };
export interface Canvas { art: number; shape: Shape; split: 'fitted' | 'outside'; special: boolean; cut?: CutStyle; goal: number; secs: [number, number, number]; reward: Reward;
  /** The prizes it could give: an Infrared Camera polished to level 3 chooses among them. */
  prizes?: Reward[];
  /** A patron's request, when one was made. */
  commission?: Commission;
  /** A Study, a Master copy or an Underpainting (v0.111); a plain canvas has none. */
  kind?: CanvasKind }
export interface Hung { id: string; score: number; gold: boolean; /** The goal was met. */ met?: boolean }
export type Phase = 'choice' | 'level' | 'shop' | 'done';
export interface Save {
  version: 1; /** Set from v0.108: the collections' ways apply. */ ways?: boolean; /** The shop's schools, when not all (v0.109). */ schools?: ShelfId[]; seed: number; index: number; phase: Phase; score: number; canvas: Canvas | null; resume: Resume | null;
  coins: number; curios: string[]; boosters: string[]; memo: Record<string, number>; offers: Offer[]; shelves?: ShelfId[]; shelf?: ShelfId | null; rerollCost: number; rerolls: number; freeRerolls: number;
  gallery: Hung[]; used: number[]; won: boolean; gift: string[];
  polish?: Record<string, number>; strength?: Record<string, number>; extra?: number; guard?: number; lifted?: boolean;
  rules?: Rules; collection?: string;
  /** For the Exhibition, the collection of each act. */
  rooms?: string[];
  /** The bosses it meets, so a change to the list of bosses leaves a campaign under way alone. */
  bosses?: string[];
  /** The old campaign for two, which only two played. */
  duo?: boolean;
  /** A friend's challenge in each act, once a friend has joined. */
  pair?: string[];
  /** Saved while a friend played along. */
  together?: boolean;
  /** Its challenge in each act, for two; for one, the bosses again. Saves from before the acts have none. */
  acts?: string[];
  /** How it began. */
  start?: string;
  /** Begun with the paintbox packed (Custom). */
  packed?: boolean;
  /** Levels a painting, if not 3. */
  levels?: number;
  /** The step of the ladder it was begun at. */
  step?: number;
  /** The new kinds of canvas open when it began (v0.111). */
  kinds?: CanvasKind[];
  /** The seal it was begun with: a collection won, lending its way (v0.112). */
  seal?: string;
}
export interface Pay { base: number; pace: number; time: number; whole: number; clean: number; /** More, or less, by the rules of the campaign. */ rules: number; total: number }
export interface Outcome { met: boolean; lost: boolean; won: boolean; gold: boolean; pay: Pay; reward: Reward | null; score: number;
  /** The goal was reached before the end, so the rest placed itself. */ settled: boolean; /** The prize was a supply, with no room for it. */ noRoom: boolean }

/** A bigger canvas, with clocks and goal to match. */
function grown(p: PaintingPlan, g: number): PaintingPlan {
  const rows = p.rows + g, cols = p.cols + g, ratio = (rows * cols) / (p.rows * p.cols);
  return { ...p, rows, cols, secs: p.secs.map((s) => Math.round((s * ratio) / 5) * 5) as unknown as [number, number, number], goal: Math.round((p.goal * ratio) / 500) * 500 };
}

/** Dollars for each painting at tool levels 1 to 3. */
const DOOR_PAY = [0, 1, 3];

const mix = (seed: number, n: number) => (Math.imul(seed ^ (n * 0x9e3779b1), 0x85ebca6b) ^ (n * 7919)) | 0;

/** The pieces that show each subject. */
/** Three of the collections won, for the Exhibition's acts, each with a boss of its act's strength where it has one. */
export function drawRooms(won: readonly string[], seed: number, art: readonly Art[]): string[] {
  const rng = makeRng(mix(seed, 13)), left = shuffled(themedWon(won), rng);
  return ([1, 2, 3] as const).flatMap((tier) => {
    const at = left.findIndex((id) => { const held = new Set(paintingsIn(id, art).map((i) => art[i]!.id)); return THEMED.some((b) => b.tier === tier && held.has(b.art!)); });
    return left.splice(at < 0 ? 0 : at, 1);
  });
}
export function marksOn(a: Art, layout: Layout): Partial<Record<Subject, number[]>> {
  return Object.fromEntries(SUBJECTS.map((s) => {
    const list = markedPieces(a.marks[s] ?? [], s, a.w, a.h, layout);
    return [s, list.length >= layout.cells.length * LEAST ? list : []];
  }));
}

/** Every marked part of a painting on a board. Flowers in a vase are not trees to lend or take. */
export function partsOf(a: Art, layout: Layout): Parts {
  const parts = partsOn(a.marks, a.w, a.h, layout);
  if ((a.subject === 'Flowers' || a.subject === 'Still life') && !a.marks.sky?.length) parts.things.tree = [];
  return parts;
}

export class Campaign {
  readonly seed: number;
  readonly art: readonly Art[];
  readonly run: Run;
  readonly rules: Rules;
  /** The themed campaign, and its paintings. */
  readonly collection: string;
  deck: readonly number[];
  /** For the Exhibition: the collection each act comes from. */
  rooms: string[] = [];
  index = 0;
  phase: Phase = 'choice';
  score = 0;
  canvas: Canvas | null = null;
  resume: Resume | null = null;
  gallery: Hung[] = [];
  won = false;
  /** Passives to choose one or two from, before the shop. */
  gift: string[] = [];
  freeRerolls = 0;
  /** Seconds added to every level (once given by the old museum's perks; kept for old saves). */
  guard = 0;
  /** The start the campaign began with, if one was chosen. */
  start: StartId | null = null;
  /** Begun with the paintbox packed (Custom). */
  packed = false;
  /** Levels a painting: 3 as usual, or its parts joined into 2 or 1. */
  levelCount = 3;
  /** The step of the ladder it was begun at; null off the ladder. */
  step: number | null = null;
  private used: number[] = [];
  private rerolls = 0;
  private bosses: Boss[];
  /** The old campaign for two, begun by two and only ever played by two. */
  readonly forTwo: boolean;
  /** Two play it now: the campaign for two, or a friend who joined this campaign. */
  duo: boolean;
  /** For two, the challenge of each act. */
  acts: Challenge[] = [];
  /** For two, played at one computer, where nothing can be hidden from either player. */
  oneScreen = false;
  private readonly specials: Map<number, Exclude<Shape, 'rect'> | 'outside'>;

  constructor(seed: number, art: readonly Art[], pack?: Pack, rules: Rules = USUAL, collection = 'all', duo = false, oneScreen = false) {
    this.seed = seed;
    this.duo = duo;
    this.forTwo = duo;
    this.oneScreen = oneScreen;
    this.art = art;
    this.rules = rules;
    this.collection = collection;
    this.deck = paintingsIn(collection, art);
    if (!this.deck.length) this.deck = art.map((_, i) => i);
    this.run = new Run(seed, art.length);
    Object.assign(this.run, { toolSlots: rules.tools, supplySlots: rules.supplies, topLevel: rules.level, markup: rules.price });
    if (pack) {
      this.run.curios = pack.curios.slice(0, rules.tools);
      this.run.polish = Object.fromEntries(Object.entries(pack.polish ?? {}).filter(([id, l]) => this.run.curios.includes(id) && l > 1).map(([id, l]) => [id, Math.min(rules.level, l)]));
      this.run.coins += pack.coins * COINS_PER_POINT;
    }
    // Supplies packed come first; the two every campaign starts with fill the room left, or raise the same one packed a level
    const packed = pack?.boosters ?? [], order = [...START_BOOSTERS, ...packed];
    this.stand(); // a way's room for supplies counts from the start
    this.run.stockSupplies([...packed, ...START_BOOSTERS]);
    this.run.boosters.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    const rng = makeRng(mix(seed, 1));
    const ids = new Set(this.deck.map((i) => art[i]!.id));
    this.bosses = bossesFor((id) => ids.has(id), rng);
    if (duo) this.useActs(drawActs(makeRng(mix(seed, 7)), oneScreen));
    const spots = shuffled(ODD_SPOTS, rng).slice(0, SPECIALS);
    const kinds = shuffled([...(Object.keys(MASKS) as Exclude<Shape, 'rect'>[]), 'outside' as const], rng);
    this.specials = new Map(spots.map((s, i) => [s, kinds[i]!]));
  }

  plan(i = this.index): PaintingPlan {
    const at = Math.min(i, STANDARD.length - 1), grow = this.boss(i)?.rules.grow ?? 0, p = grow ? grown(STANDARD[at]!, grow) : STANDARD[at]!, clock = this.rules.clock * (startOf(this.start)?.clock ?? 1) * (this.trait(i)?.clock ?? 1) * (this.sealAt(i)?.clock ?? 1);
    const goal = this.rules.goal * (this.duo ? this.duoGoal(i) : 1) * LEVEL_GOAL[this.levelsAt(i) - 1]!;
    return { ...p, goal: Math.round((p.goal * goal) / 10000) * 100, secs: p.secs.map((s) => Math.round((s * clock) / 500) * 5) as unknown as [number, number, number] };
  }
  /** How the paintings play: the collection's way, or in the Exhibition the way of the act's collection (v0.108). */
  trait(i = this.index): Trait | null { return this.ways ? traitOf(this.wayFrom(i)) : null; }
  /** The collection whose way painting i plays. */
  wayFrom(i = this.index): string { return this.rooms.length ? this.rooms[this.act(i)]! : this.collection; }
  /** False for a campaign saved before the collections had ways (v0.108): it goes on the way it began. */
  ways = true;
  /** The shop's schools open when this campaign began (v0.109); null for all of them. */
  schools: ShelfId[] | null = null;
  /** The new kinds of canvas open when this campaign began (v0.111). */
  canvasKinds: CanvasKind[] = [];
  /** How often a door may be one of them (tests ask for always). */
  kindChance: number = KIND_CHANCE;
  /** The seal chosen as it began: a collection won, whose way it lends, its numbers halved (v0.112). */
  seal: string | null = null;
  /** The seal's way at painting i: none where that collection's own way plays already. */
  sealAt(i = this.index): Trait | null { return this.seal && this.seal !== this.wayFrom(i) ? sealOf(this.seal) : null; }
  /** A Master copy: no supplies and no helps on this painting. */
  get bare(): boolean { return this.phase === 'level' && this.canvas?.kind === 'copy'; }
  /** Hands the shop the rules the campaign adds for its whole length (its supplies and discount). */
  private stand(): void { this.run.standing = this.startMods(this.nextUp) ?? {}; }
  /** What the start and the collection add to every painting's rules. */
  startMods(i = this.index): Partial<Mods> | undefined { return addMods(startOf(this.start)?.mods, this.trait(i)?.mods, this.sealAt(i)?.mods); }
  /** What the painting being played adds to its rules: the start's and the way's, and an Underpainting's pieces painted in. */
  paintMods(): Partial<Mods> | undefined { return addMods(this.startMods(), this.phase === 'level' && this.canvas?.kind === 'under' ? { assist: UNDER.assist } : undefined); }
  /** The helps of the campaign's rules for the painting being played: none on a Master copy. */
  get helps(): { alike: number; helper: number; gift: number } { return this.bare ? { alike: 0, helper: 0, gift: 0 } : { alike: this.rules.alike, helper: this.rules.helper, gift: this.rules.gift }; }
  boss(i = this.index): Boss | null {
    const at = Math.min(i, STANDARD.length - 1), n = STANDARD.slice(0, at + 1).filter((p) => p.boss).length;
    const b = this.actBoss(n - 1)!;
    return STANDARD[at]!.boss ? this.asSeen(this.rules.encore && !this.duo ? encored(b) : b) : null;
  }
  /** At one computer, a boss for two that names a part no one can play there shows its other face. */
  private asSeen(b: Boss): Boss { return this.duo && this.oneScreen && b.one ? { ...b, ...b.one } : b; }
  get last(): boolean { return this.index === STANDARD.length - 1; }
  /** Which act a painting is in: 0, 1 or 2. */
  act(i = this.index): number { const n = ACT_ENDS.findIndex((e) => i <= e); return n < 0 ? ACT_ENDS.length - 1 : n; }
  /** How far into its act a painting is: its boss at 1, and the paintings before it from 0.4 or 0.6 up to 0.8. */
  strength(i = this.index): number {
    const at = Math.min(i, STANDARD.length - 1);
    if (STANDARD[at]!.boss) return 1;
    const end = ACT_ENDS[this.act(at)]!;
    return Math.round((0.8 - 0.2 * (end - 1 - at)) * 10) / 10;
  }
  /** Levels painting `i` plays: as the campaign chose, but the last painting is one level on the ladder's top step. */
  levelsAt(i = this.index): number { return this.rules.whole && !this.duo && i >= STANDARD.length - 1 ? 1 : this.levelCount; }
  /** On the ladder's step 7, painting 2 brings the second boss's rule early. */
  early(i = this.index): boolean { return !!this.rules.early && !this.duo && i === EARLY_AT; }
  /** For one player, the paintings before a boss practise its main rule, gently at first. Bosses bring their own rules. */
  rulesAt(i = this.index): BossRules | undefined {
    if (this.duo || this.boss(i)) return undefined;
    const b = this.bosses[this.early(i) ? 1 : this.act(i)];
    return b ? gentle(b, this.early(i) ? EARLY_STRENGTH : this.strength(i)) : undefined;
  }
  /** The boss an ordinary painting practises for. */
  ahead(i = this.index): Boss | null { const b = this.boss(i) ? undefined : this.actBoss(this.early(i) ? 1 : this.act(i)); return b ? this.asSeen(b) : null; }
  /** Act `k`'s boss: a friend who joined meets the boss of the act's challenge, as two always did. */
  private actBoss(k: number): Boss | undefined { return (this.duo && !this.forTwo && this.acts[k] ? bossOf(CHALLENGES[this.acts[k]!].boss) : null) ?? this.bosses[k]; }
  /** For two, what a painting asks of the pair. */
  duoAt(i = this.index, swap = false): DuoAt {
    const act = this.acts[this.act(i)] ?? 'halves';
    return { i, act, challenges: atScreen(act, this.oneScreen), boss: !!this.boss(i), strength: this.strength(i), ...(swap ? { swap } : {}) };
  }
  /** For two, the goal against one player's. At one computer, Reach with Varnishing asks a little less than Eyes and Hands. */
  private duoGoal(i: number): number {
    const act = this.acts[this.act(i)] ?? 'halves', c = CHALLENGES[act], boss = !!STANDARD[Math.min(i, STANDARD.length - 1)]!.boss;
    const g = boss ? c.bossGoal : c.goal;
    return this.oneScreen && act === 'eyes' ? g - 0.15 : g;
  }
  /** For two, sets the challenge of each act, with their bosses. */
  /** The Exhibition: its paintings come from the collections of its acts, and each act's boss from its own collection. */
  useRooms(rooms: readonly string[]): void {
    this.rooms = rooms.slice(0, ACT_ENDS.length);
    this.stand();
    const deck = [...new Set(this.rooms.flatMap((id) => paintingsIn(id, this.art)))].sort((a, b) => a - b);
    if (deck.length) this.deck = deck;
    const rng = makeRng(mix(this.seed, 11)), used = new Set<string>();
    this.bosses = this.rooms.map((id, k) => {
      const held = new Set(paintingsIn(id, this.art).map((i) => this.art[i]!.id)), all = THEMED.filter((b) => b.tier === k + 1 && !used.has(b.id));
      const here = all.filter((b) => held.has(b.art!)), from = here.length ? here : all, b = from[Math.floor(rng() * from.length)]!;
      used.add(b.id);
      return b;
    });
  }
  useActs(acts: readonly Challenge[]): void {
    this.acts = [...acts];
    this.bosses = acts.map((c) => bossOf(CHALLENGES[c].boss)!);
  }

  layout(c: Canvas, i = this.index): Layout {
    const p = this.plan(i);
    const less = c.kind === 'study' ? STUDY.less : 0;
    return c.shape === 'rect' ? makeLayout(p.rows - less, p.cols - less) : shapeLayout(c.shape, i >= 4);
  }
  /** The kind one door is, if any: seeded on its own, so the doors are drawn as before. */
  private kindAt(): CanvasKind | null {
    if (this.duo || !this.canvasKinds.length || this.index < KINDS_FROM || this.plan().boss || this.specials.has(this.index)) return null;
    const rng = makeRng(mix(this.seed, 400 + this.index)), hit = rng() < this.kindChance, pick = rng();
    // no Master copy where fakes first come: the Loupe given with them could not be used
    const firstFakes = !!this.rulesAt()?.forgeries && !(this.index > 0 && !this.boss(this.index - 1) && this.rulesAt(this.index - 1)?.forgeries);
    const kinds = this.canvasKinds.filter((k) => k !== 'copy' || !firstFakes);
    return hit && kinds.length ? kinds[Math.floor(pick * kinds.length)]! : null;
  }
  /** Two tools not held, of the schools open, that this collection can show: a special canvas's prize, and a Master copy's. */
  private rareTools(rng: () => number): string[] {
    const mine = new Set(this.run.curios);
    return shuffled([...CURIOS, ...EYES].filter((c) => !mine.has(c.id) && this.fits(c.subject) && this.schooled(c)), rng).slice(0, 2).map((c) => c.id);
  }
  /** Makes a plain canvas one of the new kinds. */
  private dress(x: Canvas, kind: CanvasKind, p: PaintingPlan): void {
    const rng = makeRng(mix(this.seed, 500 + this.index));
    x.kind = kind;
    if (kind === 'study') {
      const ratio = ((p.rows - STUDY.less) * (p.cols - STUDY.less)) / (p.rows * p.cols);
      x.goal = Math.round((p.goal * ratio * STUDY.goal) / 100) * 100;
      x.secs = p.secs.map((s) => Math.max(25, Math.round((s * ratio) / 5) * 5)) as [number, number, number];
      x.reward = { kind: 'coins', coins: STUDY.coins };
    } else if (kind === 'copy') {
      x.goal = Math.round((p.goal * COPY.goal) / 100) * 100;
      const ids = this.rareTools(rng);
      x.reward = ids.length ? { kind: 'curios', ids } : { kind: 'coins', coins: STUDY.coins };
    } else x.goal = Math.round((p.goal * UNDER.goal) / 100) * 100;
    if (kind !== 'under') delete x.prizes;
  }

  /** Covered canvases, two unless a tool says otherwise. The same every time they are looked at. */
  choices(on: ReadonlySet<TwistId> = new Set()): Canvas[] {
    const rng = makeRng(mix(this.seed, 100 + this.index)), lift = 1 + [...this.ideas(on)].reduce((s, id) => s + (HELPFUL[id] ?? 0), 0);
    const p0 = this.plan(), p = { ...p0, goal: Math.round((p0.goal * lift) / 100) * 100 };
    const tools = this.run.curios.map(curio), doors = Math.max(2, ...tools.map((c) => c.doors ?? 0)), wanted = tools.flatMap((c) => c.steers ?? []);
    // A boss hangs the painting it is named after; until then, that painting is kept for it.
    const named = (b: Boss | null) => this.deck.find((i) => b?.art === this.art[i]!.id && !this.used.includes(i)) ?? -1, own = named(this.boss());
    const kept = this.bosses.map(named).filter((i) => i >= 0 && i !== own), open = this.deck.filter((i) => !this.used.includes(i) && !kept.includes(i) && i !== own);
    const fresh = [...(own >= 0 ? [own] : []), ...shuffled(open.length >= 3 ? open : this.deck.filter((i) => !this.used.includes(i) && i !== own), rng)], all = [...fresh, ...shuffled(this.deck.filter((i) => this.used.includes(i)), rng)];
    const shows = (i: number) => wanted.filter((s) => (this.art[i]!.marks[s]?.length ?? 0) > 0).length;
    const left = wanted.length ? all.sort((a, b) => Number(b === own) - Number(a === own) || Number(fresh.includes(b)) - Number(fresh.includes(a)) || shows(b) - shows(a)) : all;
    const supplies = this.index < TAUGHT.swatch ? BOOSTERS.filter((b) => SIMPLE_SUPPLIES.includes(b.id)) : BOOSTERS;
    const rewards: Reward[] = shuffled<Reward>([{ kind: 'coins', coins: 3 }, { kind: 'booster', id: shuffled(supplies, rng)[0]!.id }, { kind: 'reroll' }], rng);
    const classic = this.index < TAUGHT.cuts ? 1 : this.index < TAUGHT.odd ? MOSTLY_CLASSIC : CLASSIC;
    const cuts = [0, 1, 2].map((): CutStyle => { const a = rng(), b = rng(); return a < classic ? 'classic' : CUTS[1 + Math.floor(b * (CUTS.length - 1))]!; });
    const normal = (n: number): Canvas => ({ art: left[n % left.length]!, shape: 'rect', split: 'fitted', special: false, cut: cuts[n]!, goal: p.goal, secs: [...p.secs], reward: rewards[n]!, prizes: rewards.map((r) => ({ ...r })) });
    const odd = this.specials.get(this.index), second = normal(1);
    if (odd) {
      second.special = true;
      if (odd === 'outside') second.split = 'outside'; else second.shape = odd;
      const n = this.layout(second).cells.length, full = p.rows * p.cols, ratio = n / full;
      second.goal = Math.round((p.goal * ratio * SPECIAL_GOAL) / 500) * 500;
      second.secs = second.split === 'outside' ? [p.secs[0] + 10, p.secs[1] + 10, p.secs[2]] : (p.secs.map((s) => Math.max(30, Math.round((s * ratio) / 5) * 5)) as [number, number, number]);
      delete second.prizes;
      second.reward = { kind: 'curios', ids: this.rareTools(rng) };
    }
    const first = normal(0), kind = this.kindAt();
    if (kind) this.dress(first, kind, p);
    const list = [first, second, ...(doors > 2 ? [normal(2)] : [])];
    return shuffled(list, rng);
  }
  /** How much the canvases show before one is chosen: 0 covered, 1 in grey, 2 in colour, 3 in colour with the prize to choose. */
  get seeing(): number { const id = this.run.curios.find((t) => curio(t).sees); return id ? this.run.level(id) : 0; }
  /** Chooses a canvas, and with the Infrared Camera at level 3, which of its prizes. */
  choose(c: Canvas, prize?: number): void {
    const pick = prize === undefined || this.seeing < 3 ? undefined : c.prizes?.[prize];
    this.canvas = pick ? { ...c, reward: pick } : c;
    this.used.push(c.art);
    this.resume = null;
    this.phase = 'level';
  }

  /** The seed of this painting's cut and deal. */
  get boardSeed(): number { return mix(this.seed, 300 + this.index) >>> 1; }
  marks(c: Canvas, i = this.index): Partial<Record<Subject, number[]>> { return marksOn(this.art[c.art]!, this.layout(c, i)); }
  parts(c: Canvas, i = this.index): Parts { return partsOf(this.art[c.art]!, this.layout(c, i)); }
  levels(c: Canvas, colors: readonly number[]): Level[] {
    const layout = this.layout(c), parts = c.split === 'outside' ? outsideIn(layout) : fittedSections(layout, colors, this.boardSeed);
    const each = parts.map((cells, i) => ({ cells, secs: c.secs[i]!, n: 1, ...(i < 2 ? { pace: Math.round((c.goal * PACE[i]!) / 100) * 100 } : {}) }));
    const joined = this.joined(each, (a, b) => ({ cells: [...a.cells, ...b.cells], secs: a.secs + b.secs, n: a.n + b.n, ...(b.pace !== undefined ? { pace: b.pace } : {}) }));
    return joined.map(({ secs, n, ...l }) => ({ ...l, time: joinedTime(secs, n) + this.run.extra + this.guard }));
  }
  levelSizes(c: Canvas): number[] {
    const l = this.layout(c);
    return this.joined(c.split === 'outside' ? outsideIn(l).map((x) => x.length) : levelSizes(l), (a, b) => a + b);
  }
  /** Seconds on each level's clock. */
  levelSecs(c: Canvas): number[] { return this.joined(c.secs.map((secs) => ({ secs, n: 1 })), (a, b) => ({ secs: a.secs + b.secs, n: a.n + b.n })).map((p) => joinedTime(p.secs, p.n)); }
  /** A painting's three parts, joined into as many levels as the campaign plays: the first two, or all three. */
  private joined<T>(parts: T[], add: (a: T, b: T) => T): T[] {
    const n = this.levelsAt();
    if (n >= parts.length || parts.length < 3) return parts;
    return n === 1 ? [parts.reduce(add)] : [add(parts[0]!, parts[1]!), ...parts.slice(2)];
  }
  /** The bonus pieces taught by this painting. Those a tool makes come anyway. */
  kinds(i = this.index): Special[] { return ['row', 'col', ...(i >= TAUGHT.splash ? ['bomb' as const] : []), ...(i >= TAUGHT.swatch ? ['prism' as const] : [])]; }
  /** The ideas on trial in play at this painting, of those switched on. */
  ideas(on: ReadonlySet<TwistId>, i = this.index): Set<TwistId> { return new Set([...on].filter((id) => i >= IDEA_FROM[id])); }
  /** The collection's way, as the campaign begins, and in the Exhibition as each act begins. */
  wayNews(i = this.index): string[] {
    const way = this.trait(i), actStart = i === 0 || ACT_ENDS.includes(i - 1);
    const seal = this.sealAt(i), sealed = seal && (i === 0 || !this.sealAt(i - 1)) ? [`Seal of ${collection(this.seal!).name}: ${seal.brief}`] : [];
    return [...(way && (i === 0 || (this.rooms.length && actStart)) ? [`${way.name}: ${way.brief}`] : []), ...sealed];
  }
  /** What this painting brings in, one line each, for its opening. */
  news(on: ReadonlySet<TwistId>, i = this.index): string[] {
    return [
      ...this.wayNews(i),
      ...(i === this.index && this.phase === 'level' && this.canvas?.kind ? [KIND_NEWS[this.canvas.kind]] : []),
      ...(i === TAUGHT.splash ? ['New: placing a 2×2 block makes a Splash'] : []),
      ...(i === TAUGHT.swatch ? ['New: placing 5 or more at once makes a Swatch'] : []),
      ...(on.has('commission') && i === IDEA_FROM.commission ? ['New: a patron may ask for a commission on one of the canvases'] : []),
      ...TWISTS.filter((t) => on.has(t.id) && IDEA_FROM[t.id] === i).map((t) => `New idea: ${t.name}`),
    ];
  }
  /** The first boss leaves the flow alone. */
  get chainCap(): number | undefined { return !this.duo && this.plan().boss && STANDARD.slice(0, this.index).some((p) => p.boss) ? CHAIN_CAP : undefined; }

  /** The painting is over: pays, hangs it, and says what comes next. A missed goal ends the campaign. */
  finish(r: Round): Outcome {
    const c = this.canvas!, met = r.targetHit, boss = this.plan().boss, gold = r.patched.length === 0, lost = !met;
    this.score += r.score;
    this.gallery.push({ id: this.art[c.art]!.id, score: r.score, gold, met });
    const pay: Pay = { base: (boss && met ? 6 : 4) + this.doorPay, pace: r.paces + (met ? 3 - this.levelsAt() : 0), time: Math.min(4, Math.floor(r.secondsLeft / 12)), whole: gold ? r.mods.clearCoins + 1 : 0, clean: met && r.mistakes === 0 ? 2 : 0, rules: 0, total: 0 };
    const sum = pay.base + pay.pace + pay.time + pay.whole + pay.clean;
    pay.rules = Math.round((sum * (this.rules.coins - 100)) / 100);
    pay.total = sum + pay.rules;
    this.won = met && this.last;
    const reward = met ? c.reward : null;
    this.resume = null;
    if (lost || this.won) { this.phase = 'done'; return { met, lost, won: this.won, gold, pay, reward: null, score: r.score, settled: r.settled, noRoom: false }; }
    this.run.extra = 0;
    this.run.coins += pay.total;
    this.gift = [];
    if (reward?.kind === 'coins') this.run.coins += reward.coins;
    const noRoom = reward?.kind === 'booster' && !this.run.canGain(reward.id);
    if (reward?.kind === 'booster' && !noRoom) this.run.gain(reward.id);
    if (reward?.kind === 'reroll') this.freeRerolls++;
    if (reward?.kind === 'curios') this.gift = [...reward.ids];
    this.phase = 'shop';
    this.stand(); // the shop prices for the painting it leads to (in the Exhibition, perhaps the next act's way)
    this.rerolls = 0;
    this.run.rerollCost = 2;
    this.stock();
    return { met, lost, won: false, gold, pay, reward, score: r.score, settled: r.settled, noRoom };
  }
  /** What a tool with more canvases to choose from pays for each. */
  private get doorPay(): number { return this.run.curios.some((id) => curio(id).doors) ? DOOR_PAY[this.run.level(this.run.curios.find((id) => curio(id).doors)!) - 1] ?? 0 : 0; }
  /** Takes one of the passives on offer. */
  take(id: string): boolean {
    if (!this.gift.includes(id) || this.run.curios.includes(id) || this.run.curios.length >= this.run.toolSlots) return false;
    this.run.curios.push(id);
    this.gift = [];
    return true;
  }

  get rerollCost(): number { return this.freeRerolls ? 0 : this.run.rerollCost; }
  reroll(): boolean {
    if (this.run.coins < this.rerollCost) return false;
    if (this.freeRerolls) this.freeRerolls--; else this.run.coins -= this.run.rerollCost++;
    this.rerolls++;
    this.stock();
    return true;
  }
  /** An Eye is only sold if at least 30% of the paintings left suit it. */
  private fits(s: Subject | undefined): boolean {
    if (!s) return true;
    const left = this.deck.filter((i) => !this.used.includes(i));
    return left.filter((i) => (this.art[i]!.marks[s]?.length ?? 0) > 0).length >= left.length * 0.3;
  }
  /** A tool of a school this campaign has open; a pairing needs both its schools open. */
  private schooled(c: Curio): boolean { const s = this.schools; return !s || (c.pair ? c.pair.every((k) => s.includes(k)) : shelvesOf(c.id).some((k) => s.includes(k))); }
  private get pool(): Curio[] { return [...CURIOS, ...EYES, ...(this.index >= PAIRS_FROM ? PAIRS : [])].filter((c) => this.fits(c.subject) && this.schooled(c)); }
  private shopRng(n: number): () => number { return makeRng(mix(this.seed, n + this.index * 40 + this.rerolls)); }
  private stock(): void { this.run.stock(this.pool, this.shopRng(1000), CURIO_SHELVES.filter((s) => this.index >= SHELF_FROM[s] && (!this.schools || this.schools.includes(s)))); }
  open(id: ShelfId): boolean { return this.run.open(id, this.pool, this.shopRng(60000)); }
  /** Bosses beaten so far in this campaign. */
  get beaten(): number { return this.gallery.filter((h, i) => i < STANDARD.length - 1 && STANDARD[i]!.boss && h.met !== false).length + (this.won ? 1 : 0); }
  /** Where the shop leads. */
  get nextIndex(): number { return this.index + 1; }
  /** The painting that is played next, or now. */
  get nextUp(): number { return this.phase === 'shop' ? this.nextIndex : this.index; }
  leaveShop(): void {
    this.gift = [];
    this.index = this.nextIndex;
    this.canvas = null;
    this.phase = 'choice';
    this.stand();
  }

  /** Begins the campaign as a start: its tools come first, the paintbox fills the slots left, and its supplies go on top. */
  /** A friend joins at the next painting: each act draws its challenge for two, once, and keeps it. Not mid-painting. */
  together(oneScreen: boolean): void {
    if (this.phase === 'level' || this.phase === 'done') return;
    this.duo = true;
    this.oneScreen = oneScreen;
    if (!this.acts.length) this.acts = drawActs(makeRng(mix(this.seed, 7)), oneScreen);
  }
  /** The friend left: the campaign goes on for one. A painting under way keeps its progress, with the goal for one. */
  alone(): void {
    if (this.forTwo || !this.duo) return;
    const c = this.canvas, mid = this.phase === 'level' && c, two = this.plan().goal, levels = this.levelsAt();
    this.duo = false;
    this.oneScreen = false;
    if (!mid) return;
    c.goal = Math.max(100, Math.round((c.goal * this.plan().goal) / Math.max(1, two) / 100) * 100);
    if (this.levelsAt() !== levels) this.resume = null;
  }
  /** Sets the challenges a friend meets, without changing the bosses for one (tests and links). */
  pairUp(acts: readonly Challenge[]): void { this.acts = [...acts]; }
  useStart(id: StartId): void {
    const s = startOf(id);
    if (!s || this.start) return;
    this.start = id;
    const run = this.run;
    run.toolSlots = Math.max(1, run.toolSlots + (s.slots ?? 0));
    run.curios = [...new Set([...s.tools, ...run.curios])].slice(0, run.toolSlots);
    run.polish = Object.fromEntries(Object.entries({ ...run.polish, ...Object.fromEntries(Object.entries(s.polish ?? {}).map(([t, l]) => [t, Math.max(l, run.polish[t] ?? 1)])) }).filter(([t]) => run.curios.includes(t)).map(([t, l]) => [t, Math.min(run.topLevel, l)]));
    this.stand();
    run.stockSupplies([...(s.supplies ?? []), ...run.supplyList]);
  }

  toJSON(): Save {
    const { seed, index, phase, score, canvas, resume, gallery, used, won, gift, rerolls, freeRerolls, run } = this;
    return { version: 1, ...(this.ways ? { ways: true } : {}), ...(this.schools ? { schools: this.schools } : {}), ...(this.canvasKinds.length ? { kinds: this.canvasKinds } : {}), ...(this.seal ? { seal: this.seal } : {}), bosses: this.bosses.map((b) => b.id), ...(this.forTwo ? { duo: true, acts: this.acts } : { acts: this.bosses.map((b) => b.id), ...(this.acts.length ? { pair: this.acts } : {}), ...(this.duo ? { together: true } : {}) }), rules: this.rules, collection: this.collection, ...(this.rooms.length ? { rooms: this.rooms } : {}), polish: run.polish, ...(Object.keys(run.strength).length ? { strength: run.strength } : {}), extra: run.extra, ...(this.guard ? { guard: this.guard } : {}), ...(this.start ? { start: this.start } : {}), ...(this.packed ? { packed: true } : {}), ...(this.levelCount !== 3 ? { levels: this.levelCount } : {}), ...(this.step !== null ? { step: this.step } : {}), shelves: run.shelves, shelf: run.shelf, seed, index, phase, score, canvas, resume, gallery, used, won, gift, rerolls, freeRerolls, coins: run.coins, curios: run.curios, boosters: run.boosters, memo: run.memo, offers: run.offers, rerollCost: run.rerollCost };
  }
  /** Null if the save cannot be read by this version. */
  static fromJSON(s: Save | null, art: readonly Art[]): Campaign | null {
    try {
      if (!s || s.version !== 1 || s.phase === 'done' || !(s.index >= 0 && s.index < STANDARD.length)) return null;
      if (s.phase === 'level' && !s.canvas) return null;
      // Saved during another go at the last painting, which a spare canvas bought. Spares are gone, so that campaign ended there.
      const old = s as { retry?: boolean; tries?: number };
      if (old.retry || old.tries) return null;
      if (s.canvas && !art[s.canvas.art]) return null;
      // A campaign for two from before the acts starts fresh.
      if (s.duo && !(s.acts?.length === ACT_ENDS.length && s.acts.every(isChallenge))) return null;
      const c = new Campaign(s.seed, art, undefined, readRules(s.rules), collection(s.collection).id, !!s.duo), copy = structuredClone(s);
      if (s.duo) c.useActs(s.acts as Challenge[]);
      else {
        if (c.collection === 'exhibition' && copy.rooms?.length === ACT_ENDS.length) c.useRooms(copy.rooms.map((id) => collection(id).id));
        // Blind Orion and The Mountain became London Fog in v0.74, and The Monet Family left in v0.80: a campaign under way meets London Fog or The Musicians in their place.
        const ids = (copy.bosses ?? []).map((id) => (id === 'orion' || id === 'mountain' ? 'fog' : id === 'garden' ? 'musicians' : id)), bosses = ids.map(bossOf);
        if (bosses.length === c.bosses.length && bosses.every(Boolean) && new Set(ids).size === ids.length) c.bosses = bosses as Boss[];
      }
      // Cards that no longer exist are dropped, so an older save still opens.
      copy.curios = [...new Set(copy.curios.filter((id) => curio(id)))]; // and a tool owned twice, once
      copy.boosters = copy.boosters.filter((id) => booster(id));
      copy.gift = copy.gift.filter((id) => curio(id));
      copy.offers = copy.offers.filter((o) => (o.kind === 'curio' ? curio(o.id) : booster(o.id)));
      const r = copy.canvas?.reward;
      if (r?.kind === 'booster' && !booster(r.id)) r.id = BOOSTERS[0]!.id;
      if (r?.kind === 'curios') r.ids = r.ids.filter((id) => curio(id));
      const shelves = (copy.shelves ?? []).filter((x) => SHELVES[x]), shelf = copy.shelf && SHELVES[copy.shelf] ? copy.shelf : null;
      // Bosses at paintings 4 and 7 grew a size with the acts: a level left there starts its painting again on the new canvas.
      if (!s.duo && !s.acts && s.phase === 'level' && s.canvas?.shape === 'rect' && STANDARD[s.index]!.boss && s.index < STANDARD.length - 1) copy.resume = null;
      if (!s.duo && Array.isArray(s.pair) && s.pair.length === ACT_ENDS.length && s.pair.every(isChallenge)) { c.acts = s.pair as Challenge[]; c.duo = s.together === true; }
      if (copy.levels === 1 || copy.levels === 2) c.levelCount = copy.levels;
      if (typeof copy.step === 'number' && copy.step >= 0 && copy.step <= TOP_STEP) c.step = Math.round(copy.step);
      if (copy.packed === true) c.packed = true;
      if (isStart(copy.start)) { c.start = copy.start; c.run.toolSlots += startOf(c.start)!.slots ?? 0; }
      c.ways = copy.ways === true;
      if (Array.isArray(copy.schools)) c.schools = copy.schools.filter((s) => (CURIO_SHELVES as readonly string[]).includes(s));
      if (Array.isArray(copy.kinds)) c.canvasKinds = copy.kinds.filter(isCanvasKind);
      if (sealOf(copy.seal) && !s.duo) c.seal = copy.seal!;
      if (copy.canvas && copy.canvas.kind !== undefined && !isCanvasKind(copy.canvas.kind)) delete copy.canvas.kind;
      Object.assign(c, { index: copy.index, phase: copy.phase, score: copy.score, canvas: copy.canvas, resume: copy.resume, gallery: copy.gallery, used: copy.used, won: copy.won, gift: copy.gift, rerolls: copy.rerolls, freeRerolls: copy.freeRerolls, guard: copy.guard ?? 0 });
      c.stand(); // after the index: in the Exhibition the way is the act's
      const polish = Object.fromEntries(Object.entries(copy.polish ?? {}).filter(([id]) => copy.curios.includes(id)));
      Object.assign(c.run, { polish, extra: copy.extra ?? 0, coins: copy.coins, curios: copy.curios, boosters: copy.boosters, memo: copy.memo, offers: copy.offers, shelves, shelf, rerollCost: copy.rerollCost });
      c.run.stockSupplies(copy.boosters.flatMap((id) => Array<string>(copy.strength?.[id] ?? 1).fill(id)), Infinity);
      return c;
    } catch { return null; }
  }
}

function shuffled<T>(list: readonly T[], rng: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

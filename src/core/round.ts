// One timed round. Pure rules: no DOM, no Pixi, time only advances through tick().
import { HELP_SPARES } from './difficulty.ts';
import { ALIKE, closest, difference, mostAlike } from './alike.ts';
import { ClusterTable, type Cluster } from './clusters.ts';
import { isRng, makeRng, type CutStyle } from './cut.ts';
import { makeLayout, type Layout } from './layout.ts';
import { SUBJECTS, type Subject } from './marks.ts';
import { FLOAT_PAINT, FLOATS, KINDS, LEAF_PAINT, LEAST_CELLS, SKY_SECONDS, STIR_FIRST, STIR_GAP, stirParts, stirTime, type Kind } from './living.ts';
import { GOLD_LEAF } from './mix.ts';
import { accepts, mostTrays, REST_SECONDS, slotsIn, SORT_SIDE, TRAY_TAB, trayBoxes, traysFor, WRONG_SECONDS, type Box, type Sort, type Tray } from './trays.ts';
import { booster, bossOf, curio, LIT_NUMBERS, modsFor, powerOf, valueOf, type Boss, type Eye, type BossRules, type Mods, type SlamContext } from './items.ts';

export type Special = 'row' | 'col' | 'bomb' | 'prism';
export type Grade = 'masterstroke' | 'brilliant' | 'quick' | '';

export interface Blast { piece: number; kind: Special; targets: number[] }
export type GameEvent =
  | { type: 'join'; pieces: number[]; size: number; chips: number; grade: Grade }
  | { type: 'slam'; pieces: number[]; size: number; chips: number; mult: number; gained: number; grade: Grade; pot: number; blasts: Blast[]; curios: string[]; /** How the score was made up. */ parts: Parts; /** What gold pieces added. */ gilt?: number; /** Two players: who placed it, and whether it came after the other one's placement or moments after a pass. */ by?: number; tandem?: boolean; relay?: boolean }
  | { type: 'mistake'; piece: number; seconds: number; potLost: number; forgiven: boolean; /** A fake was placed. */ forgery?: boolean }
  /** A fake went in the bin; the real piece comes back. */
  | { type: 'unmasked'; piece: number; chips: number; seconds: number }
  /** The Loupe shows the fakes. */
  | { type: 'spotted'; pieces: number[] }
  /** A part of the painting is finished and helps from now on. `pieces` are any it placed. */
  | { type: 'alive'; kind: Kind; cells: number[]; pieces: number[]; seconds: number; chips: number }
  /** A part of the painting comes alive: finish it in so many seconds. */
  | { type: 'astir'; cells: number[]; seconds: number }
  /** The part that stirred was finished in time. */
  | { type: 'calm'; cells: number[] }
  /** Time ran out on the part that stirred: the pieces placed there came loose. */
  | { type: 'loosened'; cells: number[]; pieces: number[] }
  | { type: 'special'; piece: number; kind: Special }
  /** A comet now points the other way. */
  | { type: 'turn'; piece: number; kind: Special }
  /** Nothing was left for this special, so it paid into the pot. */
  | { type: 'fizzle'; piece: number; chips: number }
  | { type: 'target' }
  | { type: 'painting'; bonus: number; flawless: boolean }
  | { type: 'back'; piece: number }
  /** Dropped on the place of a piece that looks just like it: it goes back at no cost. */
  | { type: 'twin'; piece: number; place: number }
  | LevelEnd
  | { type: 'patch'; pieces: number[]; /** Dried by the varnish line before the level ended. */ swept?: boolean }
  /** Painted in before the start, by an assistant. */
  | { type: 'primed'; pieces: number[]; chips: number }
  /** Painted in by a supply. */
  | { type: 'gesso'; pieces: number[]; chips: number }
  /** Painted in by the helper of the easiest rules. */
  | { type: 'helped'; piece: number; chips: number }
  /** The goal is reached, so the rest of the painting completes itself. */
  | Settled
  /** A boss carried a loose piece back to the box, from where it lay; others may have been dealt. */
  | { type: 'taken'; piece: number; x: number; y: number; dealt: number[]; held?: boolean }
  /** The crows, magpies or the wind come in a moment, `seconds` from now. */
  | { type: 'omen'; by: 'crow' | 'wind'; seconds: number }
  /** The wind knocked a held group from the hand: where it was, before it landed beside the canvas. */
  | { type: 'blown'; pieces: number[]; x: number; y: number }
  /** A boss moved the loose pieces: where each lay before. */
  | { type: 'stirred'; moves: { piece: number; x: number; y: number }[] }
  /** Two players: the sorter filed pieces in a tray for the fitter. */
  | { type: 'passed'; pieces: number[]; tray: number }
  /** Two players: the sorter put a group in a tray it does not belong in, or one too full for it. It goes back; a wrong tray may cost seconds. */
  | { type: 'kept'; piece: number; why: 'tray' | 'full'; tray: number; seconds: number }
  /** A side goal began, was met or ran out. */
  | { type: 'brief'; brief: Brief; state: 'new' | 'done' | 'failed'; points: number; seconds: number }
  /** A supply given for placing, at a crowded show. */
  | { type: 'gift'; id: string }
  | { type: 'end'; won: boolean };
/** `pieces` are the ones that place themselves. `bonus` is for the level, when it was finished whole. */
export interface Settled { type: 'settled'; pieces: number[]; from: number; bonus: number; seconds: number; paid: number }
/** How a placement's score is made up: the paint, then the multiplier. */
export interface Parts {
  palette: number; pieces: number; edges: number; speed: number; gold: number; leaves: number; tools: number;
  flow: number; group: number; bonus: number; figures: number; toolsMult: number;
  /** A boss's share for a single piece. */
  solo: number;
  /** Two players on a split canvas: up to double for placing your own pieces. */
  own: number;
}
/** What placing some pieces now would do: worked out without changing anything. */
export interface Work {
  lead: number[]; placed: number[]; blasts: Blast[]; size: number; block: boolean; auto: number; grade: Grade;
  chips: number; mult: number; gained: number; fired: string[]; memo: Record<string, number>; parts: Parts;
}
/** A section is finished or out of time. */
export interface LevelEnd { type: 'level'; index: number; last: boolean; missing: number; bonus: number; flawless: boolean; seconds: number; paid: number; pace: boolean }

export interface BoardSpec { rows: number; cols: number; seed: number; /** The look of each piece, for pieces that look alike. */ looks?: readonly ArrayLike<number>[]; /** Cells that exist, if not all. */ layout?: Layout; /** How the edges are cut. */ cut?: CutStyle; /** Pieces that show each subject. */ marks?: Partial<Record<Subject, number[]>> }
/** One section of a painting: its cells, its seconds and the painting score that earns a coin. */
export interface Level { cells: number[]; time: number; pace?: number }
/** Where a painting is picked up again: at the start of a level. */
export interface Resume { level: number; score: number; combo: number; patched: number[]; paces: number; secondsLeft: number; mistakes: number }
export interface RoundSpec { board: BoardSpec; time: number; target: number; curios: string[]; boss: string | null; memo: Record<string, number>;
  /** Rules of its own, in place of the boss's: an act's gentle form of its boss. */
  rules?: BossRules;
  /** What carries pieces off or moves them, under those rules. */
  by?: Boss['by'];
  /** Tool levels above 1. */
  polish?: Record<string, number>;
  /** The rule of the start the campaign began with, added to what the tools do. */
  start?: Partial<Mods>;
  /** A painting built section by section. Without it the round is a timed run of whole boards. */
  levels?: Level[];
  /** Longest chain that counts on the last level. */
  chainCap?: number;
  /** Campaign: the bonus pieces taught so far. Those a tool makes are always allowed. Without it, all of them. */
  kinds?: Special[];
  resume?: Resume;
  /** Reaching the goal ends a painting in levels: what is left places itself. */
  settle?: boolean;
  /** A Master copy (v0.111): supplies cannot be used. */
  bare?: boolean;
  /** Help with look-alikes: 0 none, 1 (the usual) a drop on a look-alike's place goes back at no cost, 2 as well their places are outlined while one is held. */
  alike?: number;
  /** Seconds between pieces a helper paints in, never the last few of a level. */
  helper?: number;
  /** Seconds between bonus marks given to a loose piece, counted once the last one is used. */
  gift?: number;
  /** Fakes dealt on each level. */
  forgeries?: number;
  /** The part of the painting each cell belongs to, for a painting that comes alive. */
  living?: readonly (Kind | null)[];
  /** Cells a patron asked for from another painting: no mistakes there and none grey wins a prize. */
  commission?: readonly number[];
  /** Cells that pay more: gold paintings on a wall of them. */
  gilded?: readonly number[];
  /** The part of the painting each cell shows, for briefs and for who painted what. */
  regions?: readonly (Kind | null)[];
  /** Two players, and who may do what. */
  duo?: DuoSpec;
  /** Side goals against the clock, one after another; back to back, with a missed one costing seconds. */
  briefs?: boolean | 'back';
  /** A varnish line crosses each level, or two, one from each side; empty places they pass go grey. */
  sweep?: boolean | 'both';
  /** A crowded show: a supply every so many placements, and a bonus piece with every one. */
  chaos?: number;
}
/** Two players at one painting, player 0 and player 1. */
export interface DuoSpec {
  /** A split canvas: whose each cell is. Placing your own pieces pays up to double. */
  owner?: readonly number[];
  /** Sort and fit: this player files pieces in trays; the other places only pieces from the trays. */
  sorter?: number;
  /** Builder and Warden: this player pins pieces where no boss can touch them, and places none. */
  warden?: number;
  /** Eyes and Hands: this player sees the painting and moves nothing. */
  eyes?: number;
  /** Each hand stays on its own side of the middle of the canvas. */
  reach?: boolean;
  /** Under Reach, who works the left side: the first player unless the parts were swapped. */
  left?: number;
  /** The corners change hands at each new level. */
  turn?: boolean;
  /** Under Reach, the middle line moves at each level: a third across, half, two thirds. */
  shift?: boolean;
  /** Sort and fit, the boss: the trays are the thirds of the canvas, and a wrong tray costs seconds. */
  thirds?: boolean;
}
/** A side goal against the clock. */
export interface Brief { kind: 'place' | 'edge' | 'part' | 'group' | 'clean'; need: number; got: number; time: number; left: number; part?: Kind }
export const PART_NAMES: Record<Kind, string> = { sky: 'the sky', water: 'the water', greenery: 'the greenery', figures: 'the figures' };
/** What a brief asks, in a few words. */
export function briefText(b: Brief): string {
  switch (b.kind) {
    case 'place': return `Place ${b.need} pieces`;
    case 'edge': return `Place ${b.need} edge pieces`;
    case 'part': return `Place ${b.need} pieces of ${PART_NAMES[b.part!]}`;
    case 'group': return `Place a group of ${b.need} at once`;
    case 'clean': return `No mistakes for ${b.time} seconds`;
  }
}
/** A Splash reaches the pieces within `reach` rings of it, 3 at most; a fourth ring adds only the middle three of each side. */
export const splashes = (dr: number, dc: number, reach: number): boolean => { const d = Math.max(Math.abs(dr), Math.abs(dc)); return d <= Math.min(reach, 3) || (reach >= 4 && d === 4 && Math.min(Math.abs(dr), Math.abs(dc)) <= 1); };
/** Seconds of warning before the crows or the wind come. */
export const OMEN_SECONDS = 1.5;
/** Seconds after a piece is filed in which placing it counts as a relay. */
export const RELAY_SECONDS = 2;
/** Groups the warden can keep pinned at once. */
export const PINS = 3;
/** How far a hand reaches past the middle of the canvas, in cells. */
export const REACH = 0.75;
/** Briefs: the wait before the first of a level and between them, and the seconds one gives. */
export const BRIEF_FIRST = 8, BRIEF_GAP = 6, BRIEF_SECONDS = 5;
/** Back to back: the waits are short. */
export const BACK_FIRST = 3, BACK_GAP = 1.5;
/** Where the middle line is under a moving line, level by level, as a share of the canvas. */
export const SHIFTS = [1 / 3, 1 / 2, 2 / 3] as const;
/** The varnish line starts this far into a level and has crossed it by this far. */
export const SWEEP_FROM = 0.25, SWEEP_TO = 0.95;
/** What a crowded show gives. */
export const GIFTS = ['hourglass', 'ice', 'knife', 'turps', 'gesso', 'clamp', 'wand', 'magnet'];
/** Where fakes are torn up, in cells from the canvas corner. */
export interface Bin { x: number; y: number; w: number; h: number }
/** What tearing up a fake pays. */
export const TORN_PAINT = 40, TORN_SECONDS = 3;

/** The speed bonus: within so many seconds of the last fit, its name and the paint it adds. */
export const GRADES: readonly (readonly [number, Grade, number])[] = [[1.3, 'masterstroke', 30], [2.3, 'brilliant', 18], [3.6, 'quick', 8]];
/** Table space beside the canvas, in cells; tighter on wide boards so pieces stay large. */
export const sideOf = (cols: number): number => (cols >= 8 ? 2 : 2.5);
export const MAX_COMBO = 20;
/** What a special pays into the pot when nothing is left for it to do. */
export const FIZZLE = 20;
/** What each piece that was painted in beforehand pays into the pot. */
export const PRIMED = 25, GESSO = 50;
/** The most flow Tinted Ground gives. */
export const MOST_GROUND = 10;
/** Points for each second left when a section is finished. */
export const SECOND_POINTS = 25;
export const comboMult = (combo: number): number => 1 + combo * 0.5;

/** A round kept mid-level. */
export interface RoundSnap { v: 1; cells: number; level: number; fields: Record<string, unknown>; table: { groups: Cluster[]; fresh: number } }
/** What a snapshot leaves out: what the spec makes, and what holds a group by reference. */
const SNAP_SKIP = new Set(['spec', 'mods', 'rules', 'layout', 'board', 'table', 'gilded', 'commission', 'holding', 'running', 'bin']);
/** Values for JSON: sets, maps, endless waits and dice positions kept as such. */
function pack(v: unknown): unknown {
  if (isRng(v)) return { $rng: v.at() };
  if (typeof v === 'number') return Number.isFinite(v) ? v : { $num: String(v) };
  if (v instanceof Set) return { $set: [...v].map(pack) };
  if (v instanceof Map) return { $map: [...v].map(([a, b]) => [pack(a), pack(b)]) };
  if (Array.isArray(v)) return v.map(pack);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([a, b]) => [a, pack(b)]));
  return v;
}
function unpack(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(unpack);
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if (typeof o.$num === 'string') return Number(o.$num);
    if (Array.isArray(o.$set)) return new Set(o.$set.map(unpack));
    if (Array.isArray(o.$map)) return new Map((o.$map as [unknown, unknown][]).map(([a, b]) => [unpack(a), unpack(b)]));
    return Object.fromEntries(Object.entries(o).map(([a, b]) => [a, unpack(b)]));
  }
  return v;
}

export class Round {
  table!: ClusterTable;
  board!: BoardSpec;
  readonly spec: RoundSpec;
  readonly mods: Mods;
  layout!: Layout;
  readonly rules: BossRules;
  box: number[] = [];
  /** Section in play, its cells, and the cells of later sections. */
  level = 0;
  active: Set<number> = new Set();
  waiting: Set<number> = new Set();
  /** Filled in by the workshop. */
  patched: number[] = [];
  /** Painted in at the start of this section. */
  primed: number[] = [];
  /** Painted in for the player on this section, at the start or since. */
  filled = new Set<number>();
  /** Loose pieces that show a number, as does their place. */
  numbers = new Map<number, number>();
  /** A section has ended and the next has not begun. */
  between = false;
  paces = 0; secondsLeft = 0;
  specials = new Map<number, Special>();
  score = 0; pot = 0; combo = 0; heat = 0; clock: number; frozen = 0;
  sinceFit = 0; slams = 0; joins = 0; mistakes = 0; paintings = 0; mistakesThisPainting = 0; bestSlam = 0; bestCombo = 0;
  running = false; over = false; targetHit = false;
  /** The painting completed itself. */
  settled = false;
  private levelMistakes = 0;
  /** Mistakes a supply has made free on this section. */
  private pardons = 0;
  /** Pieces Colour Eye can still number on this section; for Edge, Face and Tree Eye, lit pieces each can still number. */
  private toHold = 0;
  private toLight = new Map<Eye, number>();
  /** Pieces an Eye numbered on being held, and which Eye: the number comes back if the piece is taken. */
  private heldNumbers = new Map<number, Eye>();
  /** The last number given on this section: numbers count up, and are not given twice. */
  private counted = 0;
  private coolTimer = 0;
  private steps = 0;
  /** Single pieces placed by hand one after another on this level. */
  private singles = 0;
  private wheel = 0;
  private steady = 0;
  private rng: () => number;
  /** The boss's own dice, so its tricks leave the deal as it would be without them. */
  private trick: () => number;
  /** Seconds of play until the boss next carries off or moves pieces. */
  mischief = Infinity;
  /** Whether the crows or the wind have been seen coming this time. */
  private omened = false;
  /** What the players hold. Only the crows and the wind touch it, for one player. */
  readonly holding = new Set<Cluster>();
  /** Seconds of play on this painting, and on this level. Only tick() moves them. */
  elapsed = 0;
  private levelTime = 0;
  /** Two players: whose drop is being judged, and who placed last. */
  private by = 0;
  private lastBy = -1;
  /** Pieces the sorter filed in a tray, and when. */
  readonly passed = new Map<number, number>();
  /** Sort and fit: the trays of the level in play, and how it is sorted. */
  trays: Tray[] = [];
  sort: Sort | null = null;
  /** Pieces put in a wrong tray, and until when they rest. */
  readonly resting = new Map<number, number>();
  /** Pinned groups, oldest first: one piece of each. */
  pins: number[] = [];
  /** For the plaque, by player: pieces placed of each part and in all ('all'), the biggest group ('best') and mistakes ('slips'). */
  readonly credits: Record<string, number>[] = [{}, {}];
  /** The side goal in play, and the seconds until the next one. */
  brief: Brief | null = null;
  private briefWait = BRIEF_FIRST;
  private failed: Brief | null = null;
  /** The varnish line, in columns from the left of the canvas, while a level is swept. */
  sweep: number | null = null;
  /** The second line, from the right, when two cross. */
  sweepBack: number | null = null;
  /** Pieces the varnish dried on this level. */
  private dried = 0;
  private placements = 0;
  /** Dice for briefs and gifts, so the deal stays as it would be without them. */
  private briefRng: () => number;
  private giftRng: () => number;
  /** Fakes among the pieces of this level. They never join. */
  forged = new Set<number>();
  /** Fakes the Loupe has shown, or that were placed. */
  spotted = new Set<number>();
  /** Where fakes are torn up. Set by whoever shows the table. */
  bin: Bin | null = null;
  /** A mistake was made with a piece of the commission. */
  spoiled = false;
  /** Parts of the painting still to finish on this level. */
  sleeping: { kind: Kind; cells: number[] }[] = [];
  /** Parts finished on this level. */
  awake: Kind[] = [];
  /** The part of the painting that stirs now, with the seconds it had and has left. */
  astir: { cells: number[]; left: number; time: number } | null = null;
  private stirWait = Infinity;
  /** The parts of this level that can stir. */
  private stirrable: number[][] = [];
  private gilded: ReadonlySet<number>;
  readonly commission: ReadonlySet<number>;

  constructor(spec: RoundSpec) {
    this.spec = spec;
    this.mods = modsFor(spec.curios, spec.polish);
    for (const [k, v] of Object.entries(spec.start ?? {})) this.mods[k as keyof Mods] += v;
    this.mods.strokeEvery = Math.max(1, this.mods.strokeEvery);
    this.rules = spec.rules ?? bossOf(spec.boss)?.rules ?? {};
    this.mods.mistakeTime = Math.max(this.rules.mistakeTime ?? 0, this.mods.mistakeTime);
    this.mods.heat *= this.rules.heat ?? 1;
    this.mods.capacity += this.rules.capacity ?? 0;
    this.mods.strokeEvery *= this.rules.stroke ?? 1;
    const from = spec.resume;
    if (from) Object.assign(this, { level: from.level, score: from.score, combo: from.combo, patched: [...from.patched], paces: from.paces, secondsLeft: from.secondsLeft, mistakes: from.mistakes });
    this.targetHit = this.score >= spec.target;
    this.clock = spec.time + this.mods.time;
    this.rng = makeRng(spec.board.seed ^ 0x2f6e);
    this.trick = makeRng(spec.board.seed ^ 0x7a11);
    this.briefRng = makeRng(spec.board.seed ^ 0xb21e);
    this.giftRng = makeRng(spec.board.seed ^ 0x6f17);
    this.rewind();
    this.gilded = new Set(spec.gilded ?? []);
    this.commission = new Set(spec.commission ?? []);
    this.loadBoard(spec.board);
  }

  get mult(): number { return comboMult(Math.min(this.combo, this.cap)); }
  /** Longest chain that counts right now. */
  get cap(): number { return this.spec.chainCap !== undefined && this.lastLevel ? this.spec.chainCap : MAX_COMBO; }
  get lastLevel(): boolean { return !this.spec.levels || this.level === this.spec.levels.length - 1; }
  /** Seconds before the chain cools; a longer chain is harder to keep. */
  get heatWindow(): number { return this.mods.heat * (1 - 0.028 * this.combo); }
  get pieces(): number { return this.active.size; }
  /** A varnish line crosses each level. */
  get sweeping(): boolean { return !!(this.rules.sweep || this.spec.sweep) && !!this.spec.levels; }
  /** Two varnish lines, one from each side. */
  get sweepBoth(): boolean { return this.rules.sweep === 'both' || this.spec.sweep === 'both'; }
  /** What carries pieces off or moves them. */
  get carrier(): Boss['by'] { return this.spec.rules ? this.spec.by : bossOf(this.spec.boss)?.by; }
  /** For one player, the crows take a piece from the hand and the wind knocks one out of it. */
  /** Birds or wind that take or stir pieces, seen coming a moment before, by one player or two. */
  get omens(): 'crow' | 'wind' | null { const by = this.carrier; return (this.rules.thief || this.rules.shuffle) && (by === 'crow' || by === 'wind') ? by : null; }
  /** Playing alone, they reach into the hand too; two players keep what they hold. */
  get handy(): 'crow' | 'wind' | null { return this.spec.duo ? null : this.omens; }
  private rewind(): void { this.mischief = this.rules.thief ?? this.rules.shuffle ?? Infinity; this.omened = false; }
  /** Whose a cell is on a split canvas, this level: the corners may turn. */
  ownerAt(p: number): number | undefined { const d = this.spec.duo, o = d?.owner?.[p]; return o === undefined ? undefined : d!.turn && this.level % 2 ? 1 - o : o; }
  /** Where the middle line is under Reach, in columns. */
  get reachMid(): number { return this.board.cols * (this.spec.duo?.shift ? SHIFTS[this.level % 3]! : 0.5); }
  /** Placements between gifts at a crowded show; 0 when there are none. */
  /** Fakes on each level, asked for or brought by a boss. */
  get forgeries(): number { return this.spec.forgeries ?? this.rules.forgeries ?? 0; }
  get chaos(): number { return this.rules.chaos ?? this.spec.chaos ?? 0; }
  /** A piece is in a hand. */
  inHand(p: number): boolean { return this.holding.has(this.table.clusterOf(p)); }
  /** A group no boss may touch. */
  pinned(c: Cluster): boolean { return this.pins.some((p) => c.members.includes(p)); }
  private middle(c: Cluster, x: number): number { const { cols } = this.board; return x + c.members.reduce((a, p) => a + (p % cols) + 0.5, 0) / c.members.length; }
  /** Where a player's hand may take a group across: past the middle of the canvas by a little at most. */
  reachX(player: number, c: Cluster, x: number): number {
    if (!this.spec.duo?.reach) return x;
    const mid = this.reachMid, m = this.middle(c, x) - x;
    return player === (this.spec.duo.left ?? 0) ? Math.min(x, mid + REACH - m) : Math.max(x, mid - REACH - m);
  }
  /** Whether a player may pick up a group: their part allowing, within reach, and in nobody's hand. */
  mayGrab(player: number, c: Cluster): boolean {
    const d = this.spec.duo;
    if (c.locked || this.holding.has(c)) return false;
    if (!d) return true;
    if (d.eyes === player) return false;
    if (d.sorter !== undefined && d.sorter !== player && !c.members.some((p) => this.passed.has(p))) return false;
    if (d.sorter === player && c.members.some((p) => (this.resting.get(p) ?? -1) > this.elapsed)) return false;
    return this.reachX(player, c, c.x) === c.x;
  }
  /** Players who sort or ward put pieces down, never on the canvas. */
  passes(player: number): boolean { const d = this.spec.duo; return !!d && (d.sorter === player || d.warden === player); }
  /** Sort and fit is played: pieces are filed in trays. */
  get sorting(): boolean { return this.spec.duo?.sorter !== undefined && this.trays.length > 0; }
  /** Loose pieces the box keeps out for the sorter, not counting those in the trays. */
  get pileRoom(): number { return this.mods.capacity; }
  /** Where the trays lie now. */
  trayBoxes(): Box[] { return trayBoxes(this.trays.length, this.board.rows, this.board.cols, this.tall); }
  /** The tray a group lies in, by its middle, or -1. */
  trayOf(c: Cluster): number { const [x, y] = this.centreOf(c); return this.trayBoxes().findIndex((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h); }
  /** Pieces lying in a tray, without one group. */
  private inTray(k: number, but?: Cluster): [number, number][] {
    const { cols } = this.board, out: [number, number][] = [];
    for (const c of this.loose()) if (c !== but && !this.holding.has(c) && this.trayOf(c) === k) for (const q of c.members) out.push([c.x + (q % cols), c.y + Math.floor(q / cols)]);
    return out;
  }
  /** A group put in a tray: a single piece to the free place nearest, a group to the middle. */
  private file(c: Cluster, k: number): void {
    const { cols } = this.board, box = this.trayBoxes()[k]!, [cx, cy] = this.centreOf(c);
    if (c.members.length === 1) {
      const p = c.members[0]!, taken = this.inTray(k, c), at = [cx - 0.5, cy - 0.5] as const;
      const free = slotsIn(box).filter(([x, y]) => !taken.some(([a, b]) => Math.abs(a - x) < 0.6 && Math.abs(b - y) < 0.6)).sort((u, v) => Math.hypot(u[0] - at[0], u[1] - at[1]) - Math.hypot(v[0] - at[0], v[1] - at[1]))[0];
      if (free) { this.table.move(c, free[0] - (p % cols), free[1] - Math.floor(p / cols)); return; }
    }
    this.table.move(c, c.x + box.x + box.w / 2 - cx, c.y + box.y + (box.h + TRAY_TAB) / 2 - cy);
  }
  /** Sort and fit: how the level in play is sorted, and its trays. */
  private chooseTrays(): void {
    const d = this.spec.duo;
    if (d?.sorter === undefined) { this.trays = []; return; }
    const { rows, cols } = this.board, most = Math.min(mostTrays(rows, cols, false), mostTrays(rows, cols, true));
    const t = traysFor({ cells: [...this.active], layout: this.layout, regions: this.spec.regions, most, thirds: d.thirds, last: this.sort });
    this.trays = t.trays;
    this.sort = t.sort;
  }
  /** The warden pins a group where it lies, or unpins it. No boss touches a pinned group. */
  pin(player: number, c: Cluster): boolean {
    if (this.spec.duo?.warden !== player || c.locked || this.hidden(c.members[0]!)) return false;
    const mine = this.pins.filter((p) => c.members.includes(p));
    if (mine.length) this.pins = this.pins.filter((p) => !mine.includes(p));
    else { this.pins.push(c.members[0]!); if (this.pins.length > PINS) this.pins.shift(); }
    return true;
  }
  get complete(): boolean { for (const p of this.active) if (!this.table.clusterOf(p).locked) return false; return true; }
  /** Not on the table: still in the box, or part of a later section. */
  hidden(p: number): boolean { return this.waiting.has(p) || this.box.includes(p); }

  loadBoard(board: BoardSpec): void {
    this.board = board;
    const n = board.rows * board.cols;
    // Boxed pieces wait far away, each at its own place, so they can never join anything.
    this.layout = board.layout ?? makeLayout(board.rows, board.cols);
    this.table = new ClusterTable(board.rows, board.cols, Array.from({ length: n }, (_, p): [number, number] => [1000 + p * 50, 1000]), 0.34, this.layout);
    this.table.aloft = (p) => this.inHand(p);
    const levels = this.spec.levels;
    if (levels) for (const l of levels.slice(0, this.level)) for (const p of l.cells) this.lockHome(p);
    this.begin();
  }

  /** Deals the section in play. Without sections, the whole board. */
  private begin(): void {
    const levels = this.spec.levels, level = levels?.[this.level];
    this.active = new Set(level ? level.cells : this.layout.cells);
    this.waiting = new Set(levels ? levels.slice(this.level + 1).flatMap((l) => l.cells) : []);
    this.toHold = this.mods.heldNumbers;
    this.toLight = new Map(this.spec.curios.flatMap((id) => { const e = curio(id).eye; return e && e !== 'colour' ? [[e, LIT_NUMBERS[Math.min(LIT_NUMBERS.length, this.spec.polish?.[id] ?? 1) - 1]!] as [Eye, number]] : []; }));
    if (level) { this.clock = level.time + this.mods.time; this.slams = 0; this.pot = 0; this.frozen = 0; this.levelMistakes = 0; this.pardons = 0; this.heat = this.combo ? 1 : 0; this.singles = 0; }
    this.specials.clear();
    this.numbers.clear();
    this.heldNumbers.clear();
    this.counted = 0;
    this.rewind();
    this.primeSpares();
    this.box = [...this.active].filter((p) => !this.table.clusterOf(p).locked);
    this.shuffle(this.box);
    if (this.mods.borderFirst) this.box.sort((a, b) => Number(this.layout.isBorder(b)) - Number(this.layout.isBorder(a)));
    this.twists();
    this.mistakesThisPainting = 0;
    this.sinceFit = 0;
    this.brief = null;
    this.briefWait = this.back ? BACK_FIRST : BRIEF_FIRST;
    this.levelTime = 0;
    this.dried = 0;
    this.sweep = this.sweeping ? -1 : null;
    this.sweepBack = null;
    this.passed.clear();
    this.resting.clear();
    this.chooseTrays();
    this.pins = [];
    this.helpWait = this.spec.helper || Infinity;
    this.giftWait = this.spec.gift || Infinity;
    this.gifted = -1;
    this.deal();
    const kinds: Special[] = ['bomb', 'prism', 'row'];
    for (let i = 0; i < this.mods.startBonus; i++) {
      this.shuffle(kinds);
      for (const k of kinds) if (this.pushSpecial([], k)) break;
    }
  }

  /** Fakes and parts of the painting for this level, each from its own dice so the rest is dealt as without them. */
  private twists(): void {
    const seed = this.board.seed ^ (this.level * 7919), pool = [...this.box].sort((a, b) => a - b);
    this.forged = new Set();
    this.spotted = new Set();
    const rng = makeRng(seed ^ 0xf07), n = Math.min(this.forgeries, Math.floor(pool.length / 4)), left = [...pool];
    while (this.forged.size < n) this.forged.add(left.splice(Math.floor(rng() * left.length), 1)[0]!);
    this.table.apart = this.forged;
    this.sleeping = [];
    this.awake = [];
    const living = this.spec.living;
    if (living) for (const kind of KINDS) {
      const cells = [...this.active].filter((p) => living[p] === kind).sort((a, b) => a - b);
      if (cells.length >= LEAST_CELLS && cells.some((p) => !this.table.clusterOf(p).locked)) this.sleeping.push({ kind, cells });
    }
    this.astir = null;
    this.stirWait = this.rules.wake ? STIR_FIRST : Infinity;
    this.stirrable = this.rules.wake ? stirParts([...this.active].filter((p) => !this.forged.has(p)), this.spec.regions, this.board.cols) : [];
  }
  get lush(): number { return this.awake.includes('greenery') ? LEAF_PAINT : 0; }
  get lively(): number { return this.awake.includes('figures') ? 1 : 0; }

  /** Parts of the painting that are now finished come alive. One may finish another. */
  private wake(out: GameEvent[]): void {
    for (let i = 0; i < this.sleeping.length; i++) {
      const r = this.sleeping[i]!;
      if (r.cells.some((p) => !this.table.clusterOf(p).locked)) continue;
      this.sleeping.splice(i, 1);
      this.awake.push(r.kind);
      const e: Extract<GameEvent, { type: 'alive' }> = { type: 'alive', kind: r.kind, cells: r.cells, pieces: [], seconds: 0, chips: 0 };
      if (r.kind === 'sky') { this.clock += SKY_SECONDS; e.seconds = SKY_SECONDS; }
      if (r.kind === 'water') {
        const singles = this.loose().filter((c) => c.members.length === 1 && !this.forged.has(c.members[0]!)).map((c) => c.members[0]!);
        for (const p of singles.slice(0, FLOATS)) { this.lockHome(p); this.filled.add(p); this.numbers.delete(p); e.pieces.push(p); }
        e.chips = FLOAT_PAINT * e.pieces.length;
        this.fillPot(e.chips);
      }
      out.push(e);
      i = -1;
    }
  }

  /** The commission was done: every piece of it placed, none grey, and no mistake with one. */
  get commissionKept(): boolean {
    return this.commission.size > 0 && !this.spoiled && [...this.commission].every((p) => this.table.clusterOf(p).locked && !this.patched.includes(p));
  }

  /** Inside the bin, for a cluster where it lies. */
  inBin(c: Cluster): boolean {
    const b = this.bin;
    if (!b) return false;
    const [x, y] = this.centreOf(c);
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  }
  /** The middle of a group where it lies, in cells. */
  private centreOf(c: Cluster): [number, number] {
    const { cols } = this.board, n = c.members.length;
    return [c.x + c.members.reduce((a, p) => a + (p % cols) + 0.5, 0) / n, c.y + c.members.reduce((a, p) => a + Math.floor(p / cols) + 0.5, 0) / n];
  }
  /** Some piece of the group lies over the canvas. */
  private overCanvas(c: Cluster): boolean { const { cols } = this.board; return c.members.some((p) => this.layout.inside(c.x + (p % cols) + 0.5, c.y + Math.floor(p / cols) + 0.5) >= 0); }
  /** A fake is torn up and the real piece comes back. Anything else in the bin is a mistake. */
  private tear(c: Cluster): GameEvent[] {
    const p = c.members[0]!;
    if (c.members.length > 1 || !this.forged.has(p)) return [this.mistake(p)];
    this.forged.delete(p);
    this.spotted.delete(p);
    this.fillPot(TORN_PAINT);
    this.clock += TORN_SECONDS;
    const [x, y] = this.slot(p);
    this.table.move(c, x, y);
    return [{ type: 'unmasked', piece: p, chips: TORN_PAINT, seconds: TORN_SECONDS }];
  }
  private fake(c: Cluster): boolean { return c.members.some((p) => this.forged.has(p)); }

  /** An assistant paints in pieces when a level starts, never the last 3. */
  private primeSpares(): void {
    const rest = [...this.active].sort((a, b) => a - b), rng = makeRng(this.board.seed ^ (this.level * 7919) ^ 0x51f3), want = Math.min(Math.max(0, rest.length - 3), this.mods.assist);
    this.primed = [];
    while (this.primed.length < want) this.primed.push(...rest.splice(Math.floor(rng() * rest.length), 1));
    for (const p of this.primed) this.lockHome(p);
    this.filled = new Set(this.primed);
    this.fillPot(this.primedPay * this.primed.length);
    const flow = Math.min(MOST_GROUND, this.mods.fillFlow * this.primed.length);
    if (flow) { this.combo = Math.min(MAX_COMBO, this.combo + flow); this.heat = 1; }
  }
  /** Paint goes onto the palette, as far as it holds. */
  private fillPot(n: number): void { this.pot = Math.min(this.rules.palette ?? Infinity, this.pot + n); }

  private lockHome(p: number): void {
    const c = this.table.clusterOf(p);
    if (c.locked) return;
    this.table.move(c, 0, 0);
    this.table.release(c);
  }

  /** Fills the holes of a section that ran out of time. */
  patch(): GameEvent[] {
    if (!this.between) return [];
    const missing = [...this.active].filter((p) => !this.table.clusterOf(p).locked);
    this.box = [];
    this.forged.clear();
    for (const p of missing) this.lockHome(p);
    this.patched.push(...missing);
    return missing.length ? [{ type: 'patch', pieces: missing }] : [];
  }

  /** Deals the next section. The chain carries over; the pot does not. */
  nextLevel(): GameEvent[] {
    if (!this.between || this.over || this.lastLevel) return [];
    this.between = false;
    this.level++;
    this.begin();
    return this.primed.length ? [{ type: 'primed', pieces: [...this.primed], chips: this.primedPay * this.primed.length }] : [];
  }

  /** Where this painting can be picked up again: the start of the section in play. */
  /** Everything that changes during a level, so it can be left and taken up again just as it was: the pieces and groups,
   *  clocks, flow, score and every boss's timers. The spec, the board and what follows from them are made again from the spec.
   *  Nothing is in a hand afterwards, and the clock waits for the first piece. */
  snapshot(): RoundSnap {
    const fields: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(this)) if (!SNAP_SKIP.has(k) && (typeof v !== 'function' || isRng(v))) fields[k] = pack(v);
    return { v: 1, cells: this.layout.cells.length, level: this.level, fields, table: this.table.snapshot() };
  }
  /** Takes up a snapshot made of a round from the same spec. False, and nothing changed, if it does not fit. */
  restore(s: RoundSnap): boolean {
    if (s?.v !== 1 || s.cells !== this.layout.cells.length || !s.table?.groups) return false;
    const pieces = s.table.groups.flatMap((g) => g.members).sort((a, b) => a - b), cells = [...this.layout.cells].sort((a, b) => a - b);
    if (pieces.length !== cells.length || pieces.some((p, i) => p !== cells[i])) return false;
    const self = this as unknown as Record<string, unknown>;
    for (const [k, v] of Object.entries(s.fields)) {
      if (SNAP_SKIP.has(k) || !(k in self)) continue;
      const now = self[k];
      if (isRng(now)) { if (typeof (v as { $rng?: number })?.$rng === 'number') now.to((v as { $rng: number }).$rng); continue; }
      if (typeof now === 'function') continue;
      const val = unpack(v);
      if (now instanceof Set && val instanceof Set) { now.clear(); for (const x of val) now.add(x); }
      else if (now instanceof Map && val instanceof Map) { now.clear(); for (const [a, b] of val) now.set(a, b); }
      else self[k] = val;
    }
    this.table.restore(s.table);
    this.table.apart = this.forged;
    this.holding.clear();
    this.running = false;
    return true;
  }

  resumePoint(): Resume {
    return { level: this.level, score: this.score, combo: this.combo, patched: [...this.patched], paces: this.paces, secondsLeft: this.secondsLeft, mistakes: this.mistakes };
  }

  private endLevel(): GameEvent[] {
    const missing = [...this.active].filter((p) => !this.table.clusterOf(p).locked).length + this.dried, done = missing === 0;
    this.brief = null;
    this.sweep = null;
    this.sweepBack = null;
    const flawless = this.mistakesThisPainting === 0, bonus = done ? Math.round(this.pieces * 10 * this.mult * (flawless ? 2 : 1)) : 0;
    const seconds = done ? Math.floor(this.clock) : 0, paid = seconds * SECOND_POINTS, mark = this.spec.levels![this.level]!.pace;
    this.score += bonus;
    if (this.spec.settle && this.score + paid >= this.spec.target) return this.settle(bonus);
    this.score += paid;
    this.secondsLeft += seconds;
    const pace = mark !== undefined && this.score >= mark, out: GameEvent[] = [];
    if (pace) this.paces++;
    if (done) this.wholeDone();
    this.pot = 0;
    this.running = false;
    this.between = true;
    out.push(...this.checkTarget(), { type: 'level', index: this.level, last: this.lastLevel, missing, bonus, flawless: done && flawless, seconds, paid, pace });
    if (this.lastLevel) out.push(this.finish());
    return out;
  }

  /** A painting whose goal was already reached when it was picked up again completes itself, and pays nothing more. */
  settleUp(): GameEvent[] { return this.spec.settle && this.spec.levels && this.targetHit && !this.over ? this.settle(0, false) : []; }

  /** Wins the painting here and now. What is still to come counts as finished, and its time as saved. */
  private settle(bonus = 0, pays = true): GameEvent[] {
    const levels = this.spec.levels!.slice(this.level), from = this.lastPlaced;
    const seconds = pays ? Math.floor(this.clock) : 0, paid = seconds * SECOND_POINTS;
    this.score += paid;
    if (pays) {
      this.secondsLeft += levels.slice(1).reduce((a, l) => a + l.time + this.mods.time, seconds);
      for (const l of levels) { this.wholeDone(); if (l.pace !== undefined) this.paces++; }
    }
    const out = this.checkTarget(), pieces = this.layout.cells.filter((p) => !this.table.clusterOf(p).locked);
    this.box = [];
    this.waiting = new Set();
    this.specials.clear();
    this.numbers.clear();
    this.forged.clear();
    for (const p of pieces) this.lockHome(p);
    this.active = new Set(this.layout.cells);
    this.pot = 0;
    this.settled = true;
    out.push({ type: 'settled', pieces, from, bonus, seconds, paid }, this.finish());
    return out;
  }
  private lastPlaced = -1;

  private wholeDone(): void { for (const id of this.spec.curios) { const c = curio(id); c.done?.(this.spec.memo, valueOf(c, this.spec.polish?.[id])); } }

  private checkTarget(): GameEvent[] {
    if (this.targetHit || this.score < this.spec.target) return [];
    this.targetHit = true;
    return [{ type: 'target' }];
  }

  isLoose(p: number): boolean { return this.layout.has(p) && !this.table.clusterOf(p).locked && !this.hidden(p); }
  loose(): Cluster[] { return [...this.table.clusters.values()].filter((c) => !c.locked && !this.hidden(c.members[0]!)); }

  tick(dt: number): GameEvent[] {
    if (this.over || !this.running) return [];
    if (this.frozen > 0) { this.frozen -= dt; return []; }
    this.elapsed += dt;
    this.levelTime += dt;
    this.sinceFit += dt;
    this.clock -= dt;
    this.heat = Math.max(0, this.heat - dt / this.heatWindow);
    if (this.heat === 0 && this.combo > 0) {
      this.coolTimer += dt;
      if (this.coolTimer >= 0.6) { this.coolTimer = 0; this.combo--; }
    }
    if (this.clock <= 0) { this.clock = 0; return this.spec.levels ? this.endLevel() : [this.finish()]; }
    if (this.settled || this.between) return [];
    const out = [...this.briefTick(dt), ...this.sweepTick(), ...this.stirTick(dt)];
    if (this.over || this.between) return out;
    out.push(...this.helpTick(dt), ...this.giftTick(dt));
    if (this.over || this.between) return out;
    this.mischief -= dt;
    const seen = this.omens, by = this.handy;
    if (seen && !this.omened && this.mischief <= OMEN_SECONDS) { this.omened = true; out.push({ type: 'omen', by: seen, seconds: Math.max(0, this.mischief) }); }
    if (this.mischief > 0) return out;
    this.rewind();
    const held = by ? [...this.holding].find((c) => !c.locked && this.table.clusters.has(c.id)) : undefined;
    if (by === 'crow' && held && this.rules.thief && held.members.length === 1 && !this.forged.has(held.members[0]!) && this.box.length) return [...out, ...this.steal(held)];
    out.push(...(this.rules.thief ? this.steal() : this.stir()));
    if (by === 'wind' && held) out.push(this.blow(held));
    return out;
  }

  // ---- the helper and gifts of the easiest rules

  private helpWait = Infinity;
  private giftWait = Infinity;
  /** The loose piece that was last given a bonus mark. */
  private gifted = -1;
  private helpTick(dt: number): GameEvent[] {
    if (!this.spec.helper || !this.spec.levels) return [];
    this.helpWait -= dt;
    if (this.helpWait > 0) return [];
    this.helpWait = this.spec.helper;
    const left = [...this.active].filter((p) => !this.table.clusterOf(p).locked);
    if (left.length <= HELP_SPARES) return [];
    // One from the box first, so nothing in hand moves; else a loose piece on its own.
    const boxed = this.box.find((p) => !this.forged.has(p));
    const lone = this.loose().filter((c) => c.members.length === 1 && !this.forged.has(c.members[0]!) && !this.specials.has(c.members[0]!)).map((c) => c.members[0]!);
    const piece = boxed ?? lone[Math.floor(this.rng() * lone.length)];
    if (piece === undefined) return [];
    this.box = this.box.filter((p) => p !== piece);
    this.lockHome(piece);
    this.filled.add(piece);
    this.numbers.delete(piece);
    const chips = this.primedPay, out: GameEvent[] = [{ type: 'helped', piece, chips }];
    this.fillPot(chips);
    this.wake(out);
    if (this.complete) { out.push(...this.endLevel()); return out; }
    this.deal();
    this.freshen(out);
    return out;
  }
  private giftTick(dt: number): GameEvent[] {
    if (!this.spec.gift || !this.spec.levels) return [];
    if (this.gifted >= 0 && this.specials.has(this.gifted) && this.isLoose(this.gifted)) return [];
    this.gifted = -1;
    this.giftWait -= dt;
    if (this.giftWait > 0) return [];
    const out: GameEvent[] = [], kinds: Special[] = ['bomb', 'prism', 'row'];
    this.shuffle(kinds);
    if (!kinds.some((k) => this.pushSpecial(out, k))) return [];
    this.giftWait = this.spec.gift;
    const e = out[0];
    if (e?.type === 'special') this.gifted = e.piece;
    return out;
  }

  // ---- briefs

  /** Side goals come one after another while a level is played. */
  private briefTick(dt: number): GameEvent[] {
    if (!this.spec.briefs || !this.spec.levels) return [];
    const b = this.brief;
    if (!b) {
      this.briefWait -= dt;
      if (this.briefWait > 0) return [];
      this.brief = this.newBrief();
      if (!this.brief) { this.briefWait = this.back ? BACK_GAP : BRIEF_GAP; return []; }
      return [{ type: 'brief', brief: { ...this.brief }, state: 'new', points: 0, seconds: 0 }];
    }
    b.left -= dt;
    if (b.left > 0) return [];
    const out = this.briefEnd(b.kind === 'clean');
    out.push(...this.checkTarget());
    if (this.targetHit && this.spec.settle) out.push(...this.settle());
    return out;
  }
  /** Briefs back to back: short waits, and a missed one costs seconds. */
  private get back(): boolean { return this.spec.briefs === 'back'; }
  /** A brief ran out, or a mistake spoiled it. Back to back, that costs seconds. */
  private missed(b: Brief): GameEvent {
    const seconds = this.back ? -Math.min(BRIEF_SECONDS, Math.max(0, this.clock - 1)) : 0;
    this.clock += seconds;
    return { type: 'brief', brief: b, state: 'failed', points: 0, seconds };
  }
  /** What a brief that is met pays. */
  get briefPoints(): number { const t = this.spec.target; return Number.isFinite(t) ? Math.max(100, Math.round((t * 0.02) / 10) * 10) : 250; }
  private briefEnd(done: boolean): GameEvent[] {
    const b = this.brief!;
    this.brief = null;
    this.briefWait = this.back ? BACK_GAP : BRIEF_GAP;
    if (!done) return [this.missed(b)];
    const points = this.briefPoints;
    this.score += points;
    this.clock += BRIEF_SECONDS;
    return [{ type: 'brief', brief: b, state: 'done', points, seconds: BRIEF_SECONDS }];
  }
  /** One of the briefs this level still allows. */
  private newBrief(): Brief | null {
    const left = [...this.active].filter((p) => !this.table.clusterOf(p).locked), rng = this.briefRng, regions = this.spec.regions;
    if (left.length < 4) return null;
    const make = (kind: Brief['kind'], need: number, time: number, part?: Kind): Brief => ({ kind, need, got: 0, time, left: time, ...(part ? { part } : {}) });
    const n = Math.min(6, left.length - 2), edges = left.filter((p) => this.layout.isBorder(p)).length;
    const options = [make('place', n, 10 + 3 * n), make('clean', 0, 25)];
    if (edges >= 3) options.push(make('edge', Math.min(4, edges), 14 + 4 * Math.min(4, edges)));
    if (left.length >= 8) options.push(make('group', 3, 30));
    const parts = KINDS.map((k) => [k, left.filter((p) => regions?.[p] === k).length] as const).filter(([, c]) => c >= 3);
    if (parts.length) { const [k, c] = parts[Math.floor(rng() * parts.length)]!, need = Math.min(4, c); options.push(make('part', need, 16 + 4 * need, k)); }
    return options[Math.floor(rng() * options.length)]!;
  }
  /** Placed pieces count towards the brief in play. */
  private briefProgress(placed: readonly number[], size: number): GameEvent[] {
    const b = this.brief;
    if (!b || b.kind === 'clean') return [];
    if (b.kind === 'place') b.got += placed.length;
    if (b.kind === 'edge') b.got += placed.filter((p) => this.layout.isBorder(p)).length;
    if (b.kind === 'part') b.got += placed.filter((p) => this.spec.regions?.[p] === b.part).length;
    if (b.kind === 'group' && size >= b.need) b.got = b.need;
    b.got = Math.min(b.got, b.need);
    return b.got >= b.need ? this.briefEnd(true) : [];
  }

  // ---- a part of the painting comes alive

  /** A part with pieces placed in it stirs; finished in time it calms, or what was placed there comes loose. */
  private stirTick(dt: number): GameEvent[] {
    const set = (p: number) => this.table.clusterOf(p).locked, a = this.astir;
    const placed = (c: readonly number[]) => c.filter((p) => set(p) && !this.patched.includes(p));
    if (a) {
      if (a.cells.every(set)) { this.astir = null; this.stirWait = STIR_GAP; return [{ type: 'calm', cells: a.cells }]; }
      a.left -= dt;
      if (a.left > 0) return [];
      this.astir = null;
      this.stirWait = STIR_GAP;
      const pieces = placed(a.cells);
      for (const p of pieces) { const [x, y] = this.slot(p); this.table.detach(p, x, y); this.filled.delete(p); }
      const out: GameEvent[] = [{ type: 'loosened', cells: a.cells, pieces }];
      this.freshen(out);
      return out;
    }
    if (!this.stirrable.length) return [];
    this.stirWait -= dt;
    if (this.stirWait > 0) return [];
    // The more of a part is placed, the likelier it stirs: there is always something to lose.
    const open = (c: readonly number[]) => c.filter((p) => !set(p)).length, ready = this.stirrable.filter((c) => open(c) > 0 && placed(c).length > 0);
    if (!ready.length) { this.stirWait = 1; return []; }
    const weights = ready.map((c) => placed(c).length);
    let r = this.trick() * weights.reduce((x, y) => x + y, 0), i = 0;
    while (i < ready.length - 1 && r >= weights[i]!) r -= weights[i++]!;
    const cells = ready[i]!, time = stirTime(open(cells), this.rules.wake!, this.rules.strength ?? 1);
    this.astir = { cells, left: time, time };
    return [{ type: 'astir', cells, seconds: time }];
  }

  // ---- the varnish line

  /** The line crosses the level in play; empty places it has passed go grey, with any loose group that holds one. */
  private sweepTick(): GameEvent[] {
    if (this.sweep === null) return [];
    const level = this.spec.levels![this.level]!, total = level.time + this.mods.time, { cols } = this.board, act = [...this.active];
    const lo = Math.min(...act.map((p) => p % cols)), hi = Math.max(...act.map((p) => p % cols)) + 1;
    // A gentle line is slower, and may not cross the whole level. Two lines meet in the middle.
    const s = this.rules.sweep ? (this.rules.strength ?? 1) : 1, f = (this.levelTime - total * SWEEP_FROM) / ((total * (SWEEP_TO - SWEEP_FROM)) / s), span = (hi - lo) / (this.sweepBoth ? 2 : 1);
    this.sweep = lo + f * span;
    this.sweepBack = this.sweepBoth ? hi - f * span : null;
    const back = this.sweepBack ?? Infinity, dry = act.filter((p) => ((p % cols) + 1 <= this.sweep! || p % cols >= back) && !this.table.clusterOf(p).locked);
    if (!dry.length) return [];
    const pieces = [...new Set(dry.map((p) => this.table.clusterOf(p)))].flatMap((c) => c.members);
    this.box = this.box.filter((p) => !pieces.includes(p));
    for (const p of pieces) { this.forged.delete(p); this.lockHome(p); this.specials.delete(p); this.numbers.delete(p); this.passed.delete(p); }
    this.patched.push(...pieces);
    this.dried += pieces.length;
    const out: GameEvent[] = [{ type: 'patch', pieces, swept: true }];
    if (this.complete) { out.push(...this.endLevel()); return out; }
    this.deal();
    this.freshen(out);
    return out;
  }

  /** Loose single pieces a boss may touch: not held, not fakes. */
  private strays(): Cluster[] { return this.loose().filter((c) => c.members.length === 1 && !this.holding.has(c) && !this.pinned(c) && !this.forged.has(c.members[0]!) && !this.passed.has(c.members[0]!)); }
  /** Carries one loose piece back to the bottom of the box; the box deals in its place. */
  private steal(held?: Cluster): GameEvent[] {
    const all = held ? [held] : this.strays(), c = all[Math.floor(this.trick() * all.length)];
    if (!c || !this.box.length) return this.rules.shuffle ? this.stir() : [];
    const p = c.members[0]!, { x, y } = c;
    this.table.move(c, 1000 + p * 50, 1000);
    this.box.push(p);
    this.numbers.delete(p);
    const eye = this.heldNumbers.get(p); // an Eye's number comes back with the piece taken
    if (eye) { this.heldNumbers.delete(p); if (eye === 'colour') this.toHold++; else this.toLight.set(eye, (this.toLight.get(eye) ?? 0) + 1); }
    const was = new Set(this.box);
    this.deal();
    if (held) this.holding.delete(held);
    return [{ type: 'taken', piece: p, x, y, dealt: [...was].filter((q) => !this.box.includes(q)), ...(held ? { held: true } : {}) }];
  }
  /** The wind knocks a group from the hand, and it lands in a free place beside the canvas. */
  private blow(c: Cluster): GameEvent {
    const { x, y } = c;
    this.holding.delete(c);
    const [sx, sy] = this.slot(c.members[0]!);
    this.table.move(c, sx, sy);
    return { type: 'blown', pieces: [...c.members], x, y };
  }
  /** The loose single pieces swap places, none keeping its own. */
  private stir(): GameEvent[] {
    const all = this.strays(), { cols } = this.board;
    if (all.length < 2) return [];
    const at = all.map((c) => [c.x + (c.members[0]! % cols), c.y + Math.floor(c.members[0]! / cols)] as const), order = all.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(this.trick() * (i + 1)); [order[i], order[j]] = [order[j]!, order[i]!]; }
    const moves = all.map((c) => ({ piece: c.members[0]!, x: c.x, y: c.y }));
    order.forEach((i, n) => { // each takes the place of the next in a ring, so none keeps its own
      const c = all[i]!, [x, y] = at[order[(n + 1) % order.length]!]!, p = c.members[0]!;
      this.table.move(c, x - (p % cols), y - Math.floor(p / cols));
    });
    return [{ type: 'stirred', moves }];
  }

  /** Ends the round early once the target is met. */
  cashIn(): GameEvent[] { return this.targetHit && !this.over && !this.spec.levels ? [this.finish()] : []; }
  /** Ends the round now, won or not: in Arcade a painting finished short of the goal ends the run. */
  close(): GameEvent[] { return this.over ? [] : [this.finish()]; }

  /** `player` is whose hand let go, when two play. */
  drop(cluster: Cluster, player = 0): GameEvent[] {
    this.by = player;
    const touched = this.commission.size > 0 && cluster.members.some((p) => this.commission.has(p)), out = this.passes(player) ? this.pass(cluster) : this.aside(cluster) ? [{ type: 'back', piece: cluster.members[0]! } as GameEvent] : this.dropping(cluster);
    if (touched && out.some((e) => e.type === 'mistake')) this.spoiled = true;
    if (this.failed) { out.push(this.missed(this.failed)); this.failed = null; }
    return out;
  }
  /** Sort and fit: the fitter put a group down beside the canvas, where only the sorter works. It goes back. */
  private aside(c: Cluster): boolean {
    return this.sorting && this.spec.duo!.sorter !== this.by && !c.locked && !this.over && !this.between && !this.inBin(c) && !this.overCanvas(c);
  }
  /** A sorter or warden puts a group down beside the canvas, and may join it to others there. Over the canvas it goes back. The sorter files groups in trays. */
  private pass(cluster: Cluster): GameEvent[] {
    if (cluster.locked || this.over || this.between) return [];
    const first = cluster.members[0]!, members = [...cluster.members];
    if (this.inBin(cluster) || this.overCanvas(cluster)) return [{ type: 'back', piece: first }];
    const k = this.sorting && this.spec.duo?.sorter === this.by ? this.trayOf(cluster) : -1;
    if (k < 0) {
      for (const p of members) this.passed.delete(p);
      const result = this.table.release(cluster);
      return result.joined ? this.joined(result.cluster, result.joined) : [];
    }
    if (!accepts(this.trays[k]!, members)) { // a wrong tray: back to the pile, to rest a moment
      const until = this.elapsed + REST_SECONDS, seconds = this.spec.duo!.thirds ? -WRONG_SECONDS : 0;
      for (const p of members) this.resting.set(p, until);
      if (seconds) this.clock = Math.max(0.5, this.clock + seconds);
      return [{ type: 'back', piece: first }, { type: 'kept', piece: first, why: 'tray', tray: k, seconds }];
    }
    const used = this.inTray(k, cluster).length, room = slotsIn(this.trayBoxes()[k]!).length;
    if (used > 0 && used + members.length > room) return [{ type: 'back', piece: first }, { type: 'kept', piece: first, why: 'full', tray: k, seconds: 0 }];
    const again = members.every((p) => this.passed.has(p));
    this.file(cluster, k);
    const result = this.table.release(cluster), all = result.cluster.members;
    for (const p of all) if (!this.passed.has(p) || !again) this.passed.set(p, this.elapsed);
    const out = result.joined ? this.joined(result.cluster, result.joined) : [];
    if (!again) out.push({ type: 'passed', pieces: [...all], tray: k });
    this.deal(); // the pile fills up again
    return out;
  }
  private dropping(cluster: Cluster): GameEvent[] {
    if (cluster.locked) return [];
    if (this.over || this.between) return [];
    const { cols } = this.board;
    if (this.inBin(cluster)) return this.tear(cluster);
    if (Math.abs(cluster.x) < 0.5 && Math.abs(cluster.y) < 0.5) {
      if (!this.fake(cluster)) return this.slam([cluster]);
      for (const p of cluster.members) if (this.forged.has(p)) this.spotted.add(p);
      return [this.mistake(cluster.members[0]!, true)];
    }
    const held = [...cluster.members];
    const result = this.table.release(cluster);
    if (result.joined) return this.joined(result.cluster, result.joined);
    const over = held.map((p) => this.layout.inside(cluster.x + (p % cols) + 0.5, cluster.y + Math.floor(p / cols) + 0.5)).filter((q) => q >= 0);
    if (over.some((q) => !this.waiting.has(q)) || held.some((p) => this.misfit(p))) {
      const p = held[0]!, q = over[0];
      if (held.length === 1 && over.length === 1 && q !== undefined && q !== p && this.help >= 1 && !this.misfit(p) && this.twins(p).includes(q)) return [{ type: 'twin', piece: p, place: q }];
      return [this.mistake(p)];
    }
    return over.length ? [{ type: 'back', piece: held[0]! }] : []; // a part of the canvas that is not in play yet
  }

  /** Uses a supply, as strong as its level. */
  use(id: string, level = 1): GameEvent[] | null {
    if (this.over || this.between || this.spec.bare) return null;
    const loose = this.loose().filter((c) => !this.fake(c)), n = booster(id) ? powerOf(booster(id), level) : 0;
    switch (id) {
      case 'loupe': {
        const fresh = [...this.forged].filter((p) => !this.spotted.has(p));
        if (!fresh.length) return null;
        for (const p of fresh) this.spotted.add(p);
        return [{ type: 'spotted', pieces: fresh }];
      }
      case 'hourglass': this.clock += n; return [];
      case 'ice': this.frozen = n; return [];
      case 'knife': {
        const pick = loose.sort((a, b) => a.members.length - b.members.length).slice(0, n);
        return pick.length ? this.slam(pick, false) : null;
      }
      case 'numbers': {
        const all = [...loose.flatMap((c) => c.members), ...this.box.filter((p) => !this.forged.has(p)).slice(0, n)].filter((p) => !this.numbers.has(p));
        if (!all.length) return null;
        for (const p of all) this.number(p);
        return [];
      }
      case 'gesso': {
        const pieces = this.box.filter((p) => !this.forged.has(p)).slice(0, n);
        if (!pieces.length) return null;
        this.box = this.box.filter((p) => !pieces.includes(p));
        const chips = (GESSO + this.mods.fillPaint) * pieces.length, out: GameEvent[] = [{ type: 'gesso', pieces, chips }];
        for (const p of pieces) { this.lockHome(p); this.filled.add(p); }
        this.fillPot(chips);
        this.wake(out);
        if (this.complete && this.spec.levels) { out.push(...this.endLevel()); return out; }
        this.deal();
        this.freshen(out);
        return out;
      }
      case 'roller': { const to = Math.min(this.cap, n); if (this.combo >= to) return null; this.combo = to; this.bestCombo = Math.max(this.bestCombo, to); this.heat = 1; this.coolTimer = 0; return []; }
      case 'turps': this.pardons += n; return [];
      case 'clamp': {
        const pick = loose.filter((c) => c.members.some((p) => this.layout.isBorder(p))).sort((a, b) => a.members.length - b.members.length).slice(0, n);
        return pick.length ? this.slam(pick, false) : null;
      }
      case 'wand': {
        const out: GameEvent[] = [];
        for (let i = 0; i < n; i++) {
          const kinds: Special[] = ['bomb', 'prism', 'row'];
          this.shuffle(kinds);
          for (const k of kinds) if (this.pushSpecial(out, k)) break;
        }
        return out.length ? out : null;
      }
      case 'magnet': {
        const events: GameEvent[] = [];
        for (const c of loose) {
          if (!this.table.clusters.has(c.id)) continue;
          for (;;) {
            if (this.holding.has(c)) break;
            const other = c.members.flatMap((p) => this.table.neighbours(p)).map((q) => this.table.clusterOf(q))
              .find((o) => o !== c && !o.locked && !this.hidden(o.members[0]!) && !this.fake(o) && !this.holding.has(o));
            if (!other) break;
            this.table.move(c, other.x, other.y);
            const r = this.table.release(c);
            this.sinceFit = Infinity; // speed praise is for hands, not magnets
            events.push(...this.joined(r.cluster, r.joined));
            if (r.cluster !== c) break;
          }
        }
        // Raised, it then places pieces, as the Palette Knife does
        const rest = n && !this.over && !this.between ? this.loose().filter((c) => !this.fake(c)).sort((a, b) => a.members.length - b.members.length).slice(0, n) : [];
        if (rest.length) events.push(...this.slam(rest, false));
        return events.length ? events : null;
      }
    }
    return null;
  }

  /** What each piece painted in beforehand pays. */
  get primedPay(): number { return PRIMED + this.mods.fillPaint; }

  /** Whether an Edge, Face or Tree Eye lights a piece and its place. */
  private lights(e: Eye, p: number): boolean { return e === 'edge' ? this.layout.isBorder(p) : e !== 'colour' && !!this.board.marks?.[e]?.includes(p); }
  /** Eyes number the first pieces held on each section by a hand that places them, not by one who only sorts or pins: Edge, Face and Tree Eye only the pieces they light. `on` is the Eyes switched on, if not all. */
  hold(p: number, by = 0, on?: readonly Eye[]): boolean {
    if (this.numbers.has(p) || !this.isLoose(p) || this.passes(by)) return false;
    const eye = [...this.toLight].find(([e, n]) => n > 0 && (!on || on.includes(e)) && this.lights(e, p))?.[0] ?? (this.toHold > 0 && (!on || on.includes('colour')) ? 'colour' : null);
    if (!eye) return false;
    if (eye === 'colour') this.toHold--; else this.toLight.set(eye, this.toLight.get(eye)! - 1);
    this.heldNumbers.set(p, eye);
    this.number(p);
    return true;
  }
  /** Numbers an Edge, Face or Tree Eye can still give on this section, by Eye. */
  litLeft(e: Eye): number { return this.toLight.get(e) ?? 0; }
  private number(p: number): void {
    if (this.numbers.has(p)) return;
    this.counted = Math.max(this.counted, ...this.numbers.values()) + 1;
    this.numbers.set(p, this.counted);
  }

  // ---- scoring

  /** The praise and speed bonus a fit would get now. */
  private graded(): { grade: Grade; speed: number } {
    const g = GRADES.find(([limit]) => this.sinceFit <= limit);
    return { grade: g?.[1] ?? '', speed: (g?.[2] ?? 0) * this.mods.speed };
  }
  /** What a join would put on the palette now. */
  get joinPay(): number { return 10 + this.graded().speed; }
  /** Loose pieces a cluster would join if it were put beside them. */
  partners(cluster: Cluster): Cluster[] {
    const out = new Set<Cluster>();
    for (const p of cluster.members) {
      if (this.forged.has(p)) continue;
      for (const q of this.table.neighbours(p)) {
        const o = this.table.clusterOf(q);
        if (o !== cluster && !o.locked && !this.forged.has(q) && !this.hidden(q)) out.add(o);
      }
    }
    return [...out];
  }
  /** What placing a held cluster now would score, worked out exactly as the placement will be. */
  forecast(cluster: Cluster, player = this.by): Work | null {
    if (this.over || this.between || cluster.locked || this.hidden(cluster.members[0]!)) return null; // a fake gets a number too, or the number would tell it apart
    const by = this.by;
    this.by = player;
    const w = this.workOut([cluster], true);
    this.by = by;
    return w;
  }
  /** Two players: a step more flow for placing after the other one, and one for placing a piece moments after it was passed. */
  private teamSteps(lead: readonly number[], byHand: boolean): { tandem: boolean; relay: boolean } {
    if (!byHand || !this.spec.duo) return { tandem: false, relay: false };
    return { tandem: this.lastBy >= 0 && this.lastBy !== this.by, relay: lead.some((p) => this.elapsed - (this.passed.get(p) ?? -Infinity) <= RELAY_SECONDS) };
  }
  /** Who placed what, for the plaque. */
  private credit(lead: readonly number[], size: number): void {
    const c = this.credits[this.by]!, regions = this.spec.regions;
    c.all = (c.all ?? 0) + lead.length;
    c.best = Math.max(c.best ?? 0, size);
    for (const p of lead) { const k = regions?.[p]; if (k) c[k] = (c[k] ?? 0) + 1; }
  }

  private fit(steps: number): { grade: Grade; speed: number } {
    const g = this.graded();
    this.sinceFit = 0;
    this.heat = 1;
    this.coolTimer = 0;
    const before = this.combo;
    this.combo = Math.min(MAX_COMBO, this.combo + steps + (g.grade === 'masterstroke' ? this.mods.masterFlow : 0));
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.steps += this.combo > before ? this.combo - before : 1;
    this.cometDue = this.steps >= this.mods.strokeEvery;
    if (this.cometDue) this.steps %= this.mods.strokeEvery;
    this.steadyDue = g.grade === 'masterstroke' && this.mods.steadyEvery > 0 && ++this.steady % this.mods.steadyEvery === 0;
    return g;
  }
  private cometDue = false;
  private steadyDue = false;

  private joined(cluster: Cluster, count: number): GameEvent[] {
    const { grade, speed } = this.fit(1);
    const chips = 10 * count + speed + this.mods.joinPaint;
    this.fillPot(chips);
    this.joins++;
    const out: GameEvent[] = [{ type: 'join', pieces: [...cluster.members], size: cluster.members.length, chips, grade }];
    this.earn(out);
    this.freshen(out);
    return out;
  }
  private earn(out: GameEvent[]): void {
    if (this.cometDue) this.pushSpecial(out, 'row');
    if (this.steadyDue) this.pushSpecial(out, 'bomb');
  }

  /** What placing these clusters would do, with the same sums as the placement, but nothing changed. `slam` does it. */
  private workOut(clusters: Cluster[], byHand: boolean): Work {
    const { cols, marks } = this.board;
    const before = new Set<number>();
    for (const p of this.layout.cells) if (this.table.clusterOf(p).locked) before.add(p);
    const taken = new Set(before);
    const lead = clusters.flatMap((c) => c.members).filter((p) => !before.has(p));
    const size = clusters.length > 1 ? 1 : lead.length;
    const block = clusters.length === 1 && lead.some((p) => p % cols < cols - 1 && [p + 1, p + cols, p + cols + 1].every((q) => lead.includes(q)));
    const line = new Set(lead.map((p) => Math.floor(p / cols))).size === 1 || new Set(lead.map((p) => p % cols)).size === 1;
    const beside = byHand && lead.some((p) => this.table.neighbours(p).some((q) => this.filled.has(q) && before.has(q)));
    const outer = [...new Set(lead.flatMap((p) => this.table.neighbours(p)).filter((q) => !lead.includes(q)))];
    const alone = byHand && !outer.some((q) => before.has(q)), closing = byHand && outer.length > 1 && outer.every((q) => before.has(q));
    const placed: number[] = [];
    const lock = (members: readonly number[]) => { for (const p of members) if (!taken.has(p)) { taken.add(p); placed.push(p); } };
    for (const c of clusters) lock(c.members);
    const blasts: Blast[] = [];
    for (let i = 0; i < placed.length; i++) {
      const p = placed[i]!, kind = this.specials.get(p);
      if (!kind) continue;
      const targets = this.area(kind, p, taken).filter((q) => !taken.has(q) && !this.forged.has(q));
      for (const q of targets) lock(this.table.clusterOf(q).members);
      blasts.push({ piece: p, kind, targets });
    }
    const auto = placed.length - lead.length, filled = new Set(this.filled);
    for (const p of placed.slice(lead.length)) filled.add(p);
    if (!byHand) for (const p of lead) filled.add(p);
    const team = this.teamSteps(lead, byHand), { grade, speed } = this.graded(), combo = Math.min(MAX_COMBO, this.combo + 1 + Number(team.tandem) + Number(team.relay) + this.mods.chainCombo * auto + (grade === 'masterstroke' ? this.mods.masterFlow : 0));
    let seams = 0;
    for (const p of placed) for (const q of this.table.neighbours(p)) if (before.has(q)) seams++;
    const parts: Parts = {
      palette: this.pot, pieces: 10 * placed.length, edges: 4 * seams, speed,
      gold: GOLD_LEAF * placed.filter((p) => this.gilded.has(p)).length, leaves: this.lush * placed.length,
      tools: this.mods.specialChips * auto + this.mods.fillPaint * (auto + (byHand ? 0 : lead.length)),
      flow: comboMult(Math.min(combo, this.cap)), group: size - 1, bonus: 2 * blasts.length, figures: this.lively, toolsMult: 0, solo: 1, own: 1,
    };
    const tally = { chips: Math.max(0, parts.palette + parts.pieces + parts.edges + parts.speed + parts.tools + parts.gold + parts.leaves), mult: parts.flow + parts.group + parts.bonus + parts.figures };
    const start = { ...tally }, memo = { ...this.spec.memo };
    const ctx: SlamContext = {
      size, block, line, placed, waiting: this.specials.size - blasts.length, filled: filled.size, beside, alone, closing, clock: this.clock + this.mods.fillTime * auto, clean: this.mistakesThisPainting === 0,
      combo, detonations: blasts.length, slamIndex: this.slams, memo,
      numbered: Object.fromEntries((['edge', 'face', 'tree', 'colour'] as const).map((e) => [e, placed.filter((p) => this.heldNumbers.get(p) === e).length])),
      corners: placed.filter((p) => this.layout.isCorner(p)).length, borders: placed.filter((p) => this.layout.isBorder(p)).length,
      marks: Object.fromEntries(SUBJECTS.map((s) => [s, placed.filter((p) => marks?.[s]?.includes(p)).length])) as Record<Subject, number>,
      grade, singles: byHand ? this.singles : 0, shown: placed.filter((p) => SUBJECTS.some((s) => marks?.[s]?.includes(p))).length,
      frameClosed: placed.some((p) => this.layout.isBorder(p)) && [...this.active].every((p) => !this.layout.isBorder(p) || taken.has(p)),
    };
    const fired: string[] = [];
    for (const id of this.spec.curios) {
      const c = curio(id), chips = tally.chips, mult = tally.mult;
      c.slam?.(ctx, tally, valueOf(c, this.spec.polish?.[id]));
      if (tally.chips !== chips || tally.mult !== mult) fired.push(id);
    }
    parts.tools += tally.chips - start.chips;
    parts.toolsMult = tally.mult - start.mult;
    let gained = Math.round(tally.chips * tally.mult);
    if (size === 1 && !blasts.length && this.rules.solo !== undefined) { parts.solo = this.rules.solo; gained = Math.round(gained * this.rules.solo); }
    if (this.spec.duo?.owner && byHand && lead.length) { parts.own = 1 + lead.filter((p) => this.ownerAt(p) === this.by).length / lead.length; gained = Math.round(gained * parts.own); }
    return { lead, placed, blasts, size, block, auto, grade, chips: tally.chips, mult: tally.mult, gained, fired, memo, parts };
  }

  private slam(clusters: Cluster[], byHand = true): GameEvent[] {
    const w = this.workOut(clusters, byHand), { placed, blasts, size, block, auto, gained, parts } = w, pot = this.pot;
    const placing = new Set(placed);
    for (const p of placed) {
      const c = this.table.clusterOf(p);
      if (!c.locked) { this.table.move(c, 0, 0); this.table.release(c); }
      this.numbers.delete(p);
    }
    for (const b of blasts) this.specials.delete(b.piece);
    this.box = this.box.filter((p) => !placing.has(p));
    this.lastPlaced = placed[0] ?? -1;
    for (const p of placed.slice(w.lead.length)) this.filled.add(p);
    if (!byHand) for (const p of w.lead) this.filled.add(p); // placed by a supply
    this.clock += this.mods.fillTime * auto;
    const team = this.teamSteps(w.lead, byHand), { grade } = this.fit(1 + this.mods.chainCombo * auto + Number(team.tandem) + Number(team.relay));
    if (team.tandem || team.relay || (byHand && this.spec.duo)) { this.lastBy = this.by; this.credit(w.lead, size); }
    for (const p of placed) this.passed.delete(p);
    if (this.pins.length) this.pins = this.pins.filter((p) => !this.table.clusterOf(p).locked);
    this.slams++;
    if (byHand) this.singles = size === 1 ? this.singles + 1 : 0;
    this.pot = 0;
    Object.assign(this.spec.memo, w.memo);
    this.score += gained;
    this.bestSlam = Math.max(this.bestSlam, gained);
    const briefs = this.briefProgress(placed, size);
    const out: GameEvent[] = [{ type: 'slam', pieces: placed, size, chips: Math.round(w.chips), mult: w.mult, gained, grade, pot, blasts, curios: w.fired, parts, ...(parts.gold ? { gilt: parts.gold } : {}),
      ...(this.spec.duo && byHand ? { by: this.by } : {}), ...(team.tandem ? { tandem: true } : {}), ...(team.relay ? { relay: true } : {}) }, ...briefs];
    this.wake(out);
    if (this.complete && !this.spec.levels) {
      const flawless = this.mistakesThisPainting === 0;
      const bonus = Math.round(this.pieces * 10 * this.mult * (flawless ? 2 : 1));
      this.score += bonus;
      this.paintings++;
      this.wholeDone();
      out.push({ type: 'painting', bonus, flawless });
    }
    out.push(...this.checkTarget());
    if (this.complete && this.spec.levels) { out.push(...this.endLevel()); return out; }
    if (this.targetHit && this.spec.settle && this.spec.levels) { out.push(...this.settle()); return out; }
    if (this.complete) {
      if (this.targetHit) out.push(this.finish());
      return out;
    }
    this.deal();
    const { swatchFrom, swatches, splashFrom, splashes, wheelEvery } = this.mods, kinds: Special[] = ['bomb', 'prism', 'row'];
    if (size >= swatchFrom) for (let i = 0; i < swatches; i++) this.pushSpecial(out, 'prism');
    if (splashFrom && size >= splashFrom) for (let i = 0; i < splashes; i++) this.pushSpecial(out, 'bomb');
    else if (block && size < swatchFrom) this.pushSpecial(out, 'bomb');
    this.earn(out);
    if (this.chaos && byHand) {
      if (++this.placements % this.chaos === 0) out.push({ type: 'gift', id: GIFTS[Math.floor(this.giftRng() * GIFTS.length)]! });
      this.pushSpecial(out, kinds[Math.floor(this.giftRng() * kinds.length)]!);
    }
    if (wheelEvery) for (let i = 0; i < blasts.length; i++) if (++this.wheel % wheelEvery === 0) {
      this.shuffle(kinds);
      for (const k of kinds) if (this.pushSpecial(out, k)) break;
    }
    this.freshen(out);
    return out;
  }

  private mistake(piece: number, forgery = false): GameEvent {
    if (this.spec.duo) { const c = this.credits[this.by]!; c.slips = (c.slips ?? 0) + 1; }
    if (this.brief?.kind === 'clean') { this.failed = this.brief; this.brief = null; this.briefWait = this.back ? BACK_GAP : BRIEF_GAP; }
    this.mistakes++;
    this.mistakesThisPainting++;
    this.levelMistakes++;
    if (this.levelMistakes <= this.mods.freeMistakes || this.pardons > 0) {
      if (this.levelMistakes > this.mods.freeMistakes) this.pardons--;
      return { type: 'mistake', piece, seconds: 0, potLost: 0, forgiven: true, ...(forgery ? { forgery } : {}) };
    }
    const potLost = this.pot, seconds = this.mods.mistakeTime;
    this.pot = 0;
    this.combo = this.mods.wipeFlow ? 0 : Math.floor(this.combo / 2);
    this.steps = 0;
    this.singles = 0;
    this.heat = Math.min(this.heat, 0.3);
    this.clock = Math.max(0, this.clock - seconds); // a round that hits 0 ends on the next tick
    return { type: 'mistake', piece, seconds, potLost, forgiven: false, ...(forgery ? { forgery } : {}) };
  }

  private finish(): GameEvent {
    this.over = true;
    this.running = false;
    return { type: 'end', won: this.targetHit };
  }

  // ---- specials

  /** Marks a loose piece, if there is one where this kind would place something. A comet points whichever way does. */
  /** A kind of bonus piece not taught yet in a campaign is not made, unless a tool makes it. */
  private allows(kind: Special): boolean {
    const taught = this.spec.kinds, m = this.mods;
    if (!taught || this.chaos) return true;
    if (kind === 'bomb') return taught.includes('bomb') || m.splashFrom > 0 || m.steadyEvery > 0 || m.bombReach > 1;
    if (kind === 'prism') return taught.includes('prism') || m.swatchFrom < 5 || m.swatches > 1;
    return true;
  }
  /** The tutorial: a mark of this kind on a loose piece, where it would place something. */
  grant(kind: Special): GameEvent[] | null { const out: GameEvent[] = []; return this.pushSpecial(out, kind) ? out : null; }
  private pushSpecial(out: GameEvent[], kind: Special): boolean {
    if (!this.allows(kind)) return false;
    const kinds: Special[] = kind === 'row' || kind === 'col' ? ['row', 'col'] : [kind];
    const spots = this.loose().flatMap((c) => c.members).filter((p) => !this.specials.has(p) && !this.forged.has(p))
      .flatMap((piece) => kinds.map((k) => ({ piece, kind: k, gain: this.gain(k, piece) }))).filter((s) => s.gain > 0);
    if (!spots.length) return false;
    const good = Math.min(2, Math.max(...spots.map((s) => s.gain))), best = spots.filter((s) => s.gain >= good), s = best[Math.floor(this.rng() * best.length)]!;
    this.specials.set(s.piece, s.kind);
    out.push({ type: 'special', piece: s.piece, kind: s.kind });
    return true;
  }

  /** The empty places that look most like a piece. Its own is always among them. */
  /** How look-alikes are helped: see `RoundSpec.alike`. */
  get help(): number { return this.spec.alike ?? 1; }
  /** The places still empty whose pieces look just like this one, its own among them. Empty when it has no look-alike, or is a fake. */
  twins(p: number): number[] {
    const looks = this.board.looks;
    if (!looks?.[p] || this.forged.has(p)) return [];
    const out = [...this.active].filter((q) => !this.table.clusterOf(q).locked && difference(looks[p], looks[q]) < ALIKE);
    return out.length > 1 ? out : [];
  }
  matches(p: number, n: number): number[] {
    return closest(this.board.looks, p, [...this.active].filter((q) => !this.table.clusterOf(q).locked), n);
  }

  /** How many pieces it would place beyond the ones slammed with it. */
  gain(kind: Special, p: number): number {
    const own = this.table.clusterOf(p);
    return this.area(kind, p).filter((q) => { const c = this.table.clusterOf(q); return !c.locked && c !== own && !this.forged.has(q); }).length;
  }

  /** A special that would no longer place anything turns, moves to another piece, or pays out. */
  private freshen(out: GameEvent[]): void {
    for (const [p, kind] of [...this.specials]) {
      if (this.gain(kind, p) > 0) continue;
      const turned = kind === 'row' ? 'col' : kind === 'col' ? 'row' : null;
      if (turned && this.gain(turned, p) > 0) { this.specials.set(p, turned); out.push({ type: 'turn', piece: p, kind: turned }); continue; }
      this.specials.delete(p);
      if (this.pushSpecial(out, kind)) continue;
      this.fillPot(FIZZLE);
      out.push({ type: 'fizzle', piece: p, chips: FIZZLE });
    }
  }

  /** The pieces a special at `p` reaches. `taken` are pieces counted as placed already. */
  area(kind: Special, p: number, taken?: ReadonlySet<number>): number[] {
    const { cols, looks } = this.board, r = Math.floor(p / cols), c = p % cols, all = [...this.active].sort((a, b) => a - b);
    if (kind === 'prism') return mostAlike(looks, all.filter((q) => q !== p && !this.table.clusterOf(q).locked && !taken?.has(q)), 6);
    if (kind === 'bomb') return all.filter((q) => q !== p && splashes(Math.floor(q / cols) - r, (q % cols) - c, this.mods.bombReach));
    const row = kind === 'row' || this.mods.crossComets > 0, col = kind === 'col' || this.mods.crossComets > 0;
    return all.filter((q) => q !== p && ((row && Math.floor(q / cols) === r) || (col && q % cols === c)));
  }

  // ---- table

  /** Dropped beside a piece as if it fitted, when it does not. A fake that will not join is how it gives itself away, so no mistake. */
  private misfit(p: number): boolean {
    if (this.forged.has(p)) return false;
    const { cols } = this.board, own = this.table.clusterOf(p), x = own.x + (p % cols), y = own.y + Math.floor(p / cols);
    for (const c of this.loose())
      if (c !== own && !(this.spec.duo && this.holding.has(c)))
        for (const q of c.members) {
          if (this.forged.has(q)) continue;
          const dx = Math.abs(x - c.x - (q % cols)), dy = Math.abs(y - c.y - Math.floor(q / cols));
          if (Math.hypot(Math.max(dx, dy) - 1, Math.min(dx, dy)) < 0.2) return true;
        }
    return false;
  }

  private deal(): void {
    const room = this.sorting ? this.pileRoom : this.mods.capacity, count = () => this.loose().reduce((a, c) => a + c.members.filter((p) => !this.passed.has(p)).length, 0);
    while (this.box.length && count() < room) this.dealPiece(this.box.shift()!);
  }

  /** Loose pieces lie above and below the canvas instead of beside it. Only where they lie changes, never which come or when. */
  tall = false;
  /** For a screen turned round: lays the loose pieces out again. Joined ones stay together. */
  arrange(tall: boolean): void {
    const { rows, cols } = this.board, all = this.loose().filter((c) => !this.holding.has(c));
    const filed = this.sorting ? all.map((c) => [c, this.trayOf(c)] as const).filter(([, k]) => k >= 0) : [], loose = all.filter((c) => !filed.some(([f]) => f === c)), single = loose.filter((c) => c.members.length === 1);
    this.tall = tall;
    for (const c of [...single, ...filed.map(([f]) => f)]) this.table.move(c, 1000, 1000);
    for (const [c, k] of filed) this.file(c, k);
    for (const c of loose) {
      if (c.members.length === 1) continue;
      const xs = c.members.map((p) => p % cols), ys = c.members.map((p) => Math.floor(p / cols)), [left, right, high, low] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const before = tall ? c.x + (left + right) / 2 < (cols - 1) / 2 : c.y + (high + low) / 2 < (rows - 1) / 2; // left goes up, right goes down, and back
      const mid = tall ? (cols - left - right - 1) / 2 : (rows - high - low - 1) / 2;
      if (tall) this.table.move(c, mid, before || this.sorting ? -1.3 - low : rows + 0.3 - high);
      else this.table.move(c, before || this.sorting ? -1.3 - right : cols + 0.3 - left, mid);
    }
    for (const c of single) { const [x, y] = this.slot(c.members[0]!); this.table.move(c, x, y); }
  }

  private dealPiece(p: number): void {
    const [x, y] = this.slot(p), j = () => (this.rng() - 0.5) * 0.1;
    this.table.move(this.table.clusterOf(p), x + j(), y + j());
  }

  /** One column of slots on each side of the canvas (or a row above and below), with inner ones for when those are covered. */
  private slot(p: number): [number, number] {
    const { rows, cols } = this.board, side = sideOf(cols), taken: [number, number][] = [];
    for (const c of this.loose()) if (!(this.spec.duo && this.holding.has(c))) for (const q of c.members) if (q !== p) taken.push([c.x + (q % cols), c.y + Math.floor(q / cols)]);
    const sorting = this.sorting, n = Math.ceil((sorting ? this.pileRoom : this.mods.capacity) / 2), along = (this.tall ? cols : rows) - 1, span = Math.max(1.2 * (n - 1), along);
    // Sorting, the pile lies on one side only: the trays take the other.
    const lanes = sorting ? (this.tall ? [[-1.35, 0], [-2.4, 0]] as const : [[0.3 - SORT_SIDE, 0], [-1.55, 0]] as const)
      : this.tall ? [[-1.35, 0], [rows + 0.35, 0], [-2.4, 0.7], [rows + 1.4, 0.7]] as const : [[0.3 - side, 0], [cols + side - 1.3, 0], [-1.15, 0.7], [cols + 0.15, 0.7]] as const;
    let best: [number, number] = [0, 0], bestD = -9;
    for (const [lane, cost] of lanes)
      for (let j = 0; j < n; j++) {
        const at = along / 2 - span / 2 + (span * j) / (n - 1), [x, y] = this.tall ? [at, lane] : [lane, at];
        const d = Math.min(1.3, ...taken.map(([a, b]) => Math.hypot(a - x, b - y))) - cost;
        if (d > bestD + 0.01) { bestD = d; best = [x, y]; }
      }
    return [best[0] - (p % cols), best[1] - Math.floor(p / cols)];
  }

  private shuffle<T>(a: T[]): void {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [a[i], a[j]] = [a[j]!, a[i]!];
    }
  }
}

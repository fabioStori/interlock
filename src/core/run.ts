// A run: nine timed rounds in three galleries, with a shop between rounds.
import { makeRng } from './cut.ts';
import { CUTS, type CutStyle } from './cut.ts';
import { BOSSES, THEMED, CURIOS, CURIO_SHELVES, LEVELS, PAIRS, SHELVES, booster, curio, gentleFirst, modsFor, paired, polishCost, shelvesOf, worth, type Boss, type Curio, type ShelfId } from './items.ts';
import type { Round } from './round.ts';

export interface RoundPlan { rows: number; cols: number; time: number; target: number; boss: boolean }
export const ROUNDS: RoundPlan[] = [
  { rows: 3, cols: 4, time: 75, target: 700, boss: false },
  { rows: 3, cols: 4, time: 75, target: 1300, boss: false },
  { rows: 3, cols: 5, time: 75, target: 2200, boss: true },
  { rows: 4, cols: 5, time: 80, target: 4000, boss: false },
  { rows: 4, cols: 5, time: 80, target: 6500, boss: false },
  { rows: 4, cols: 5, time: 75, target: 10000, boss: true },
  { rows: 4, cols: 6, time: 85, target: 14000, boss: false },
  { rows: 4, cols: 6, time: 85, target: 20000, boss: false },
  { rows: 5, cols: 6, time: 95, target: 30000, boss: true },
];
export const CURIO_SLOTS = 5, BOOSTER_SLOTS = 3, SHELF_SIZE = 3;
/** The tools of a run with no subjects marked: all but those about faces and trees. */
export const PLAIN_POOL: readonly Curio[] = [...CURIOS, ...PAIRS.filter((c) => !c.subject)];
/** How much likelier a shelf of a kind already owned is to be put out, and a pairing to be on its shelf. */
const OWNED_SHELF = 3, PAIR_WEIGHT = 2;
/** A longer sitting: seconds on each level of the next painting, and its price. */
export const SITTING = 10, SITTING_PRICE = 5;

export interface Offer { kind: 'curio' | 'booster'; id: string; price: number; sold: boolean }
export interface Payout { base: number; time: number; paintings: number; flawless: number; total: number }

export class Run {
  index = 0;
  coins = 4;
  curios: string[] = [];
  boosters: string[] = ['knife'];
  memo: Record<string, number> = {};
  /** Tool levels above 1. */
  polish: Record<string, number> = {};
  /** Supply levels above 1: one of each is held, and another of the same raises it. */
  strength: Record<string, number> = {};
  /** Seconds bought for each level of the next painting. */
  extra = 0;
  /** Two shelves to choose between; none once one is open. */
  shelves: ShelfId[] = [];
  /** The open shelf and what is on it. */
  shelf: ShelfId | null = null;
  offers: Offer[] = [];
  rerollCost = 2;
  /** What can be held, and how far a tool can be polished. */
  toolSlots = CURIO_SLOTS;
  supplySlots = BOOSTER_SLOTS;
  topLevel = LEVELS;
  /** Coins added to every price in the shop. */
  markup = 0;
  readonly seed: number;
  private readonly rng: () => number;
  private readonly bosses: Boss[];
  /** The bosses of rounds 3, 6 and 9: one named after a painting of each tier. */
  private readonly ladder: Boss[];
  /** Endless: the bosses named after paintings, each once before any comes again. */
  private readonly encores: Boss[];
  private readonly pictures: number[];

  constructor(seed: number, pictureCount = 16) {
    this.seed = seed;
    this.rng = makeRng(seed);
    this.bosses = gentleFirst(this.shuffled(BOSSES));
    this.pictures = this.shuffled(Array.from({ length: pictureCount }, (_, i) => i));
    const rng = makeRng(seed ^ 0x51ed27), pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)]!;
    this.ladder = ([1, 2, 3] as const).map((t) => pick(THEMED.filter((b) => b.tier === t)));
    const rest = THEMED.filter((b) => !this.ladder.includes(b)).map((b) => [rng(), b] as const).sort((a, b) => a[0] - b[0]).map(([, b]) => b);
    this.encores = [...rest, ...this.ladder];
  }

  /** Beyond round nine the last plan repeats with steeper targets. A boss with a bigger canvas grows the round, its clock and its goal. */
  plan(i = this.index): RoundPlan {
    const last = ROUNDS.length - 1, p = i <= last ? ROUNDS[i]! : { ...ROUNDS[last]!, target: Math.round((ROUNDS[last]!.target * 1.6 ** (i - last)) / 500) * 500, boss: i % 3 === 2 };
    const g = p.boss ? this.bossAt(i).rules.grow ?? 0 : 0;
    if (!g) return p;
    const rows = p.rows + g, cols = p.cols + g, ratio = (rows * cols) / (p.rows * p.cols);
    return { ...p, rows, cols, time: Math.round((p.time * ratio) / 5) * 5, target: Math.round((p.target * ratio) / 500) * 500 };
  }
  /** Rounds 3, 6 and 9 meet a boss named after a painting, gentle to hardest; endless then takes turns, one named after a painting, then one of the first bosses. */
  private bossAt(i: number): Boss {
    const k = Math.floor(i / 3);
    if (k < 3) return this.ladder[k]!;
    const j = k - 3;
    return j % 2 === 0 ? this.encores[(j / 2) % this.encores.length]! : this.bosses[((j - 1) / 2) % this.bosses.length]!;
  }
  boss(i = this.index): Boss | null { return this.plan(i).boss ? this.bossAt(i) : null; }
  /** A different picture each time, cycling only when all have been used. */
  private drawn = 0;
  nextPicture(): number { return this.pictures[this.drawn++ % this.pictures.length]!; }

  /** How the pieces are cut: the usual way in the first gallery. */
  cut(i = this.index): CutStyle {
    const rng = makeRng(this.seed ^ (i * 7919 + 77));
    return i < 3 || rng() < 0.4 ? 'classic' : CUTS[1 + Math.floor(rng() * (CUTS.length - 1))]!;
  }
  /** Places for supplies, with what the tools add. */
  get supplyRoom(): number { return this.supplySlots + modsFor(this.curios, this.polish).supplies; }

  payout(r: Round): Payout {
    const base = this.plan().boss ? 6 : 4, time = Math.min(5, Math.floor(r.clock / 8));
    const paintings = r.paintings * (1 + r.mods.clearCoins), flawless = r.mistakes === 0 ? 2 : 0;
    return { base, time, paintings, flawless, total: base + time + paintings + flawless };
  }

  openShop(): void { this.rerollCost = 2; this.stock(); }
  reroll(): boolean {
    if (this.coins < this.rerollCost) return false;
    this.coins -= this.rerollCost++;
    this.stock();
    return true;
  }
  /** A supply's level, 1 to 3. */
  grade(id: string): number { return this.strength[id] ?? 1; }
  /** Whether a supply could be had: room for it, or one held that can go a level higher. */
  canGain(id: string, room = this.supplyRoom): boolean { return this.boosters.includes(id) ? this.grade(id) < LEVELS : this.boosters.length < room; }
  /** A supply gained: one already held goes up a level, a new one takes a place. */
  gain(id: string, room = this.supplyRoom): boolean {
    if (!this.canGain(id, room)) return false;
    if (this.boosters.includes(id)) this.strength[id] = this.grade(id) + 1;
    else this.boosters.push(id);
    return true;
  }
  /** The supplies held made again from a list: the same one twice is one a level higher. */
  stockSupplies(ids: readonly string[], room = this.supplyRoom): void {
    this.boosters = [];
    this.strength = {};
    for (const id of ids) this.gain(id, room);
  }
  /** Each supply held as often as its level: what stockSupplies makes again. */
  get supplyList(): string[] { return this.boosters.flatMap((id) => Array<string>(this.grade(id)).fill(id)); }
  /** Takes a supply out to be used, with its level. */
  takeSupply(i: number): { id: string; level: number } | null {
    const id = this.boosters[i];
    if (!id) return null;
    const level = this.grade(id);
    this.boosters.splice(i, 1);
    delete this.strength[id];
    return { id, level };
  }
  /** Gives back a supply that did nothing. */
  putBack(i: number, s: { id: string; level: number }): void {
    this.boosters.splice(i, 0, s.id);
    if (s.level > 1) this.strength[s.id] = s.level;
  }
  buy(o: Offer): boolean {
    if (o.sold || this.coins < o.price) return false;
    if (o.kind === 'booster') {
      if (!this.gain(o.id)) return false;
    } else {
      if (this.curios.length >= this.toolSlots || this.curios.includes(o.id)) return false; // one of each tool: a second would count twice
      this.curios.push(o.id);
    }
    this.coins -= o.price;
    o.sold = true;
    return true;
  }
  sell(kind: 'curio' | 'booster', i: number): void {
    const list = kind === 'curio' ? this.curios : this.boosters, id = list[i];
    if (!id) return;
    this.coins += kind === 'curio' ? worth(curio(id), this.level(id)) : this.supplyWorth(id);
    list.splice(i, 1);
    if (kind === 'curio') delete this.polish[id]; else delete this.strength[id];
  }
  /** What a supply sells for: half of what each of its levels cost. */
  supplyWorth(id: string): number { return Math.floor((booster(id).price * this.grade(id)) / 2); }
  /** The next polish of a tool, or null if it cannot go higher. */
  polishCost(id: string): number | null { return this.level(id) >= this.topLevel ? null : polishCost(this.level(id), curio(id)); }
  level(id: string): number { return this.polish[id] ?? 1; }
  /** Raises a tool one level. */
  polishUp(id: string): boolean {
    const cost = this.polishCost(id);
    if (!this.curios.includes(id) || cost === null || this.coins < cost) return false;
    this.coins -= cost;
    this.polish[id] = this.level(id) + 1;
    return true;
  }
  buySitting(): boolean {
    if (this.extra || this.coins < SITTING_PRICE) return false;
    this.coins -= SITTING_PRICE;
    this.extra = SITTING;
    return true;
  }
  /** Left-to-right order matters, so curios can be moved to another place. */
  moveCurio(from: number, to: number): void {
    if (from < 0 || from >= this.curios.length) return;
    const [id] = this.curios.splice(from, 1);
    this.curios.splice(Math.min(this.curios.length, Math.max(0, to)), 0, id!);
  }

  /** Puts out two shelves: one of curios, and either another or the boosters. Kinds of tool already owned come up more often. */
  stock(pool: readonly Curio[] = PLAIN_POOL, rng = this.rng, allowed: readonly ShelfId[] = CURIO_SHELVES): void {
    const owned = new Set(this.curios.flatMap(shelvesOf));
    const full = this.weighted(CURIO_SHELVES.filter((s) => allowed.includes(s) && this.goods(s, pool).length >= 2), (s) => (owned.has(s) ? OWNED_SHELF : 1), rng);
    const [first = 'boosters', other = 'boosters'] = full, second: ShelfId = rng() < 0.5 ? 'boosters' : other;
    this.shelves = first === second ? [first] : this.shuffled([first, second], rng);
    this.shelf = null;
    this.offers = [];
  }
  /** Opens one of the two. The other is gone. */
  open(id: ShelfId, pool: readonly Curio[] = PLAIN_POOL, rng = this.rng): boolean {
    if (!this.shelves.includes(id)) return false;
    const kind = id === 'boosters' ? 'booster' : 'curio', { discount } = modsFor(this.curios, this.polish);
    this.offers = this.weighted(this.goods(id, pool), (x) => (kind === 'curio' && curio(x).pair ? PAIR_WEIGHT : 1), rng).slice(0, SHELF_SIZE).map((x): Offer => ({ kind, id: x, price: Math.max(1, (kind === 'curio' ? curio(x) : booster(x)).price - discount) + this.markup, sold: false }));
    this.shelf = id;
    this.shelves = [];
    return true;
  }
  private goods(s: ShelfId, pool: readonly Curio[]): string[] {
    return s === 'boosters' ? [...SHELVES.boosters.ids] : SHELVES[s].ids.filter((id) => !this.curios.includes(id) && pool.some((c) => c.id === id) && paired(curio(id), this.curios));
  }
  /** A random order where heavier ones tend to come first (each gets the key r^(1/w)). */
  private weighted<T>(list: readonly T[], weight: (x: T) => number, rng = this.rng): T[] {
    return list.map((x) => ({ x, k: rng() ** (1 / weight(x)) })).sort((a, b) => b.k - a.k).map((e) => e.x);
  }
  private shuffled<T>(list: readonly T[], rng = this.rng): T[] {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j]!, a[i]!];
    }
    return a;
  }
}

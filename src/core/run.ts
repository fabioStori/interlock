// A run of Arcade: one painting a round, each with more pieces and a higher goal, and one pick between rounds.
import { makeRng } from './cut.ts';
import { CUTS, type CutStyle } from './cut.ts';
import { CURIOS, CURIO_SHELVES, LEVELS, PAIRS, SHELVES, booster, curio, modsFor, paired, polishCost, shelvesOf, worth, type Curio, type Mods, type ShelfId } from './items.ts';

export interface RoundPlan { rows: number; cols: number; time: number; target: number }
/** Board sizes in turn: a step up every second round, up to the last. */
export const SIZES: readonly (readonly [number, number])[] = [[3, 4], [3, 5], [4, 5], [4, 6], [5, 6], [5, 7], [6, 7], [6, 8], [7, 8], [7, 9], [7, 10]];
/** Points a piece asks for in round 1, and how much more each round asks. */
export const PER_PIECE = 45, STEEPER = 1.25;
/** The clock: seconds to begin with, and for each piece. */
export const BASE_TIME = 40, TIME_PER_PIECE = 3;
/** Things on offer between rounds. */
export const PICKS = 4;
export const CURIO_SLOTS = 5, BOOSTER_SLOTS = 3, SHELF_SIZE = 3;
/** The tools of a run with no subjects marked: all but those about faces and trees. */
export const PLAIN_POOL: readonly Curio[] = [...CURIOS, ...PAIRS.filter((c) => !c.subject)];
/** Arcade has no coins and no canvases to choose: tools about those are not offered. */
export const ARCADE_POOL: readonly Curio[] = PLAIN_POOL.filter((c) => !c.text.includes('$') && !c.doors && !c.sees);
/** How much likelier a shelf of a kind already owned is to be put out, and a pairing to be on its shelf. */
const OWNED_SHELF = 3, PAIR_WEIGHT = 2;
/** A longer sitting: seconds on each level of the next painting, and its price. */
export const SITTING = 10, SITTING_PRICE = 5;

export interface Offer { kind: 'curio' | 'booster'; id: string; price: number; sold: boolean }
/** One of the things to pick between rounds: new, or a level higher than the one held. */
export interface Pick { kind: 'curio' | 'booster'; id: string; level: number; upgrade: boolean }

/** Round i of Arcade (from 0): its board, clock and goal. */
export function arcadePlan(i: number): RoundPlan {
  const [rows, cols] = SIZES[Math.min(Math.floor(i / 2), SIZES.length - 1)]!, n = rows * cols;
  return { rows, cols, time: Math.round((BASE_TIME + TIME_PER_PIECE * n) / 5) * 5, target: Math.round((n * PER_PIECE * STEEPER ** i) / 50) * 50 };
}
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
  /** Rules the campaign adds for its whole length, a preset's and a collection's: the shop reads their supplies and discount too. */
  standing: Partial<Mods> = {};
  /** The tools' rules with the campaign's added. */
  private shopMods(): Mods { const m = modsFor(this.curios, this.polish); return { ...m, supplies: m.supplies + (this.standing.supplies ?? 0), discount: m.discount + (this.standing.discount ?? 0) }; }
  readonly seed: number;
  private readonly rng: () => number;
  private readonly pictures: number[];
  /** What is on offer between rounds. */
  picks: Pick[] = [];

  constructor(seed: number, pictureCount = 16) {
    this.seed = seed;
    this.rng = makeRng(seed);
    this.rng(); this.rng(); // drawn for bosses once, kept so that a seed deals the same pictures as before
    this.pictures = this.shuffled(Array.from({ length: pictureCount }, (_, i) => i));
  }

  /** The round's board, clock and goal. */
  plan(i = this.index): RoundPlan { return arcadePlan(i); }
  /** A different picture each time, cycling only when all have been used. */
  private drawn = 0;
  nextPicture(): number { return this.pictures[this.drawn++ % this.pictures.length]!; }

  /** How the pieces are cut: the usual way in the first rounds. */
  cut(i = this.index): CutStyle {
    const rng = makeRng(this.seed ^ (i * 7919 + 77));
    return i < 3 || rng() < 0.4 ? 'classic' : CUTS[1 + Math.floor(rng() * (CUTS.length - 1))]!;
  }
  /** Places for supplies, with what the tools add. */
  get supplyRoom(): number { return this.supplySlots + this.shopMods().supplies; }

  /** What could be picked now, each with how likely: a new tool if there is room, a new supply if there is room, or one held a level higher. */
  private pickable(pool: readonly Curio[]): { pick: Pick; w: number }[] {
    const out: { pick: Pick; w: number }[] = [];
    for (const id of this.curios) if (this.level(id) < this.topLevel) out.push({ pick: { kind: 'curio', id, level: this.level(id) + 1, upgrade: true }, w: 1.5 });
    if (this.curios.length < this.toolSlots) for (const c of pool) if (!this.curios.includes(c.id) && paired(c, this.curios)) out.push({ pick: { kind: 'curio', id: c.id, level: 1, upgrade: false }, w: c.pair ? PAIR_WEIGHT : 1 });
    for (const id of SHELVES.boosters.ids) {
      if (this.boosters.includes(id)) { if (this.grade(id) < LEVELS) out.push({ pick: { kind: 'booster', id, level: this.grade(id) + 1, upgrade: true }, w: 1 }); }
      else if (this.boosters.length < this.supplyRoom) out.push({ pick: { kind: 'booster', id, level: 1, upgrade: false }, w: 0.6 });
    }
    return out;
  }
  /** Puts out what to pick from: up to four, at least one tool and one supply where there are any. */
  offerPicks(pool: readonly Curio[] = ARCADE_POOL, n = PICKS): Pick[] {
    const rng = makeRng(this.seed ^ ((this.index + 1) * 0x9e37 + 0x5bd1)), all = this.pickable(pool);
    const order = this.weighted(all, (x) => x.w, rng).map((x) => x.pick), chosen = order.slice(0, n);
    for (const kind of ['curio', 'booster'] as const) {
      if (chosen.some((p) => p.kind === kind)) continue;
      const other = order.slice(n).find((p) => p.kind === kind), last = [...chosen].reverse().findIndex((p) => chosen.filter((q) => q.kind === p.kind).length > 1);
      if (other && last >= 0) chosen[chosen.length - 1 - last] = other;
    }
    return (this.picks = chosen);
  }
  /** Takes one of the picks: a new tool or supply, or the one held a level higher. */
  take(p: Pick): boolean {
    if (!this.picks.includes(p)) return false;
    if (p.kind === 'booster') { if (!this.gain(p.id)) return false; }
    else if (p.upgrade) { if (!this.curios.includes(p.id) || this.level(p.id) >= this.topLevel) return false; this.polish[p.id] = this.level(p.id) + 1; }
    else { if (this.curios.length >= this.toolSlots || this.curios.includes(p.id)) return false; this.curios.push(p.id); }
    this.picks = [];
    return true;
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
    const kind = id === 'boosters' ? 'booster' : 'curio', { discount } = this.shopMods();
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

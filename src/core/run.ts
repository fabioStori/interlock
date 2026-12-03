// A run: nine timed rounds in three galleries, with a shop between rounds.
import { makeRng } from './cut.ts';
import { BOSSES, CURIOS, CURIO_SHELVES, SHELVES, booster, curio, gentleFirst, type Boss, type Curio, type ShelfId } from './items.ts';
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

export interface Offer { kind: 'curio' | 'booster'; id: string; price: number; sold: boolean }
export interface Payout { base: number; time: number; paintings: number; flawless: number; total: number }

export class Run {
  index = 0;
  coins = 4;
  curios: string[] = [];
  boosters: string[] = ['knife'];
  memo: Record<string, number> = {};
  /** Two shelves to choose between; none once one is open. */
  shelves: ShelfId[] = [];
  /** The open shelf and what is on it. */
  shelf: ShelfId | null = null;
  offers: Offer[] = [];
  rerollCost = 2;
  readonly seed: number;
  private readonly rng: () => number;
  private readonly bosses: Boss[];
  private readonly pictures: number[];

  constructor(seed: number, pictureCount = 16) {
    this.seed = seed;
    this.rng = makeRng(seed);
    this.bosses = gentleFirst(this.shuffled(BOSSES));
    this.pictures = this.shuffled(Array.from({ length: pictureCount }, (_, i) => i));
  }

  /** Beyond round nine the last plan repeats with steeper targets. */
  plan(i = this.index): RoundPlan {
    const last = ROUNDS.length - 1;
    if (i <= last) return ROUNDS[i]!;
    return { ...ROUNDS[last]!, target: Math.round((ROUNDS[last]!.target * 1.6 ** (i - last)) / 500) * 500, boss: i % 3 === 2 };
  }
  boss(i = this.index): Boss | null { return this.plan(i).boss ? this.bosses[Math.floor(i / 3) % this.bosses.length]! : null; }
  /** A different picture each time, cycling only when all have been used. */
  private drawn = 0;
  nextPicture(): number { return this.pictures[this.drawn++ % this.pictures.length]!; }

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
  buy(o: Offer): boolean {
    const list = o.kind === 'curio' ? this.curios : this.boosters;
    if (o.sold || this.coins < o.price || list.length >= (o.kind === 'curio' ? CURIO_SLOTS : BOOSTER_SLOTS)) return false;
    this.coins -= o.price;
    o.sold = true;
    list.push(o.id);
    return true;
  }
  sell(kind: 'curio' | 'booster', i: number): void {
    const list = kind === 'curio' ? this.curios : this.boosters, id = list.splice(i, 1)[0];
    if (id) this.coins += Math.floor((kind === 'curio' ? curio(id) : booster(id)).price / 2);
  }
  /** Left-to-right order matters, so curios can be moved. */
  moveCurio(i: number, by: number): void {
    const j = i + by;
    if (j < 0 || j >= this.curios.length) return;
    [this.curios[i], this.curios[j]] = [this.curios[j]!, this.curios[i]!];
  }

  /** Puts out two shelves: one of curios, and either another or the boosters. */
  stock(pool: readonly Curio[] = CURIOS, rng = this.rng): void {
    const full = this.shuffled(CURIO_SHELVES.filter((s) => this.goods(s, pool).length >= 2), rng);
    const [first = 'boosters', other = 'boosters'] = full, second: ShelfId = rng() < 0.5 ? 'boosters' : other;
    this.shelves = first === second ? [first] : this.shuffled([first, second], rng);
    this.shelf = null;
    this.offers = [];
  }
  /** Opens one of the two. The other is gone. */
  open(id: ShelfId, pool: readonly Curio[] = CURIOS, rng = this.rng): boolean {
    if (!this.shelves.includes(id)) return false;
    const kind = id === 'boosters' ? 'booster' : 'curio';
    this.offers = this.shuffled(this.goods(id, pool), rng).slice(0, SHELF_SIZE).map((x): Offer => ({ kind, id: x, price: (kind === 'curio' ? curio(x) : booster(x)).price, sold: false }));
    this.shelf = id;
    this.shelves = [];
    return true;
  }
  private goods(s: ShelfId, pool: readonly Curio[]): string[] {
    return s === 'boosters' ? [...SHELVES.boosters.ids] : SHELVES[s].ids.filter((id) => !this.curios.includes(id) && pool.some((c) => c.id === id));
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

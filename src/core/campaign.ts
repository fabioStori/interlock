// A campaign: ten paintings from one box, three levels each, a shop after each painting, two covered canvases to choose from.
import { collection, paintingsIn } from './collections.ts';
import { CUTS, makeRng, type CutStyle } from './cut.ts';
import { USUAL, readRules, type Rules } from './difficulty.ts';
import { CHAIN_CAP, CURIOS, EYES, SHELVES, VILLAINS, booster, curio, BOOSTERS, gentleFirst, study, STUDIES, type Boss, type Curio, type ShelfId } from './items.ts';
import { makeLayout, MASKS, shapeLayout, type Layout, type Shape } from './layout.ts';
import { LEAST, markedPieces, SUBJECTS, type Marks, type Subject } from './marks.ts';
import type { Level, Resume, Round } from './round.ts';
import type { Pack } from './paintbox.ts';
import { COINS_PER_POINT } from './paintbox.ts';
import { Run, type Offer } from './run.ts';
import { fittedSections, levelSizes, outsideIn } from './sections.ts';

export interface PaintingPlan { rows: number; cols: number; secs: readonly [number, number, number]; goal: number; boss: boolean }
const plan = (rows: number, cols: number, a: number, b: number, c: number, goal: number, boss = false): PaintingPlan => ({ rows, cols, secs: [a, b, c], goal, boss });
/** Goals come from tools/campaign-check.mjs. */
export const STANDARD: PaintingPlan[] = [
  plan(4, 6, 45, 45, 60, 4500), plan(5, 6, 45, 45, 60, 6000), plan(5, 7, 50, 50, 65, 8000), plan(5, 7, 55, 55, 70, 9500, true),
  plan(6, 6, 55, 55, 70, 13000), plan(5, 8, 60, 60, 75, 16000), plan(6, 8, 75, 75, 90, 19000, true),
  plan(6, 8, 70, 70, 90, 23500), plan(6, 9, 80, 80, 95, 28500), plan(7, 10, 105, 105, 125, 32000, true),
];
/** Goals that can be missed before a miss ends the campaign. */
export const SPARES = 3;
/** Canvases that can be held beyond those at the start, and what another costs: more each time. */
export const MORE_SPARES = 2, SPARE_PRICE = 12, SPARE_RISE = 4, LIFT_PRICE = 4;
export const START_BOOSTERS = ['knife', 'hourglass'];
/** A special canvas asks for this much more than its size would. */
export const SPECIAL_GOAL = 1.15, SPECIALS = 4;
/** How often a canvas is cut in the usual way. */
const CLASSIC = 0.45;
/** Painting score that earns a coin after levels 1 and 2, as a share of the goal. */
export const PACE = [0.28, 0.6] as const;

export interface Art { id: string; title: string; artist: string; date: string; file: string; subject: string; w: number; h: number; marks: Marks; /** The track it plays, if not its own. */ music?: string; /** The collections it hangs in. */ tags?: string[]; /** For its label on the wall. */ facts?: string[] }
export type Reward = { kind: 'coins'; coins: number } | { kind: 'booster'; id: string } | { kind: 'reroll' } | { kind: 'curios'; ids: string[] };
export interface Canvas { art: number; shape: Shape; split: 'fitted' | 'outside'; special: boolean; cut?: CutStyle; goal: number; secs: [number, number, number]; reward: Reward }
export interface Hung { id: string; score: number; gold: boolean; /** The goal was met. */ met?: boolean }
export type Phase = 'choice' | 'level' | 'shop' | 'done';
export interface Save {
  version: 1; seed: number; index: number; phase: Phase; spares: number; score: number; canvas: Canvas | null; resume: Resume | null;
  coins: number; curios: string[]; boosters: string[]; memo: Record<string, number>; offers: Offer[]; shelves?: ShelfId[]; shelf?: ShelfId | null; tries?: number; retry?: boolean; rerollCost: number; rerolls: number; freeRerolls: number;
  gallery: Hung[]; used: number[]; won: boolean; gift: string[];
  polish?: Record<string, number>; extra?: number; guard?: number; bought?: number; lifted?: boolean; studies?: string[]; studyOffer?: string[];
  rules?: Rules; collection?: string;
}
export interface Pay { base: number; pace: number; time: number; whole: number; clean: number; total: number }
export interface Outcome { met: boolean; spare: boolean; /** The last painting, to be tried again. */ again: boolean; lost: boolean; won: boolean; gold: boolean; pay: Pay; reward: Reward | null; score: number }

/** Dollars for each painting at tool levels 1 to 3. */
const DOOR_PAY = [0, 1, 3];

const mix = (seed: number, n: number) => (Math.imul(seed ^ (n * 0x9e3779b1), 0x85ebca6b) ^ (n * 7919)) | 0;

/** The pieces that show each subject. */
export function marksOn(a: Art, layout: Layout): Partial<Record<Subject, number[]>> {
  return Object.fromEntries(SUBJECTS.map((s) => {
    const list = markedPieces(a.marks[s] ?? [], s, a.w, a.h, layout);
    return [s, list.length >= layout.cells.length * LEAST ? list : []];
  }));
}

export class Campaign {
  readonly seed: number;
  readonly art: readonly Art[];
  readonly run: Run;
  readonly rules: Rules;
  /** The themed campaign, and its paintings. */
  readonly collection: string;
  readonly deck: readonly number[];
  index = 0;
  phase: Phase = 'choice';
  spares: number;
  score = 0;
  canvas: Canvas | null = null;
  resume: Resume | null = null;
  gallery: Hung[] = [];
  won = false;
  /** Passives to choose one or two from, before the shop. */
  gift: string[] = [];
  freeRerolls = 0;
  /** One for each goal missed in a row, and those to choose the next from. */
  studies: string[] = [];
  studyOffer: string[] = [];
  /** Goes at the last painting so far. */
  tries = 0;
  /** Spare canvases bought so far. */
  bought = 0;
  /** The cloths are off the next two canvases. */
  lifted = false;
  /** Seconds the museum adds to every level. */
  guard = 0;
  private used: number[] = [];
  private rerolls = 0;
  private retry = false;
  private readonly bosses: Boss[];
  private readonly specials: Map<number, Exclude<Shape, 'rect'> | 'outside'>;

  constructor(seed: number, art: readonly Art[], pack?: Pack, rules: Rules = USUAL, collection = 'all') {
    this.seed = seed;
    this.art = art;
    this.rules = rules;
    this.collection = collection;
    this.deck = paintingsIn(collection, art);
    if (!this.deck.length) this.deck = art.map((_, i) => i);
    this.spares = rules.spares;
    this.run = new Run(seed, art.length);
    Object.assign(this.run, { toolSlots: rules.tools, supplySlots: rules.supplies, topLevel: rules.level });
    this.run.boosters = [...START_BOOSTERS];
    if (pack) {
      this.run.curios = pack.curios.slice(0, rules.tools);
      this.run.boosters.push(...pack.boosters);
      this.run.coins += pack.coins * COINS_PER_POINT;
      this.spares = Math.max(0, this.spares + pack.spares);
    }
    this.run.boosters = this.run.boosters.slice(-this.run.supplyRoom || this.run.boosters.length).slice(0, this.run.supplyRoom);
    const rng = makeRng(mix(seed, 1));
    this.bosses = gentleFirst(shuffled(VILLAINS, rng)).slice(0, 3);
    const spots = shuffled(STANDARD.flatMap((p, i) => (p.boss || i === 0 ? [] : [i])), rng).slice(0, SPECIALS);
    const kinds = shuffled([...(Object.keys(MASKS) as Exclude<Shape, 'rect'>[]), 'outside' as const], rng);
    this.specials = new Map(spots.map((s, i) => [s, kinds[i]!]));
  }

  plan(i = this.index): PaintingPlan {
    const p = STANDARD[Math.min(i, STANDARD.length - 1)]!, { goal, clock } = this.rules;
    return { ...p, goal: Math.round((p.goal * goal) / 10000) * 100, secs: p.secs.map((s) => Math.round((s * clock) / 500) * 5) as unknown as [number, number, number] };
  }
  boss(i = this.index): Boss | null {
    const n = STANDARD.slice(0, i + 1).filter((p) => p.boss).length;
    return this.plan(i).boss ? this.bosses[n - 1]! : null;
  }
  get last(): boolean { return this.index === STANDARD.length - 1; }

  layout(c: Canvas, i = this.index): Layout {
    const p = this.plan(i);
    return c.shape === 'rect' ? makeLayout(p.rows, p.cols) : shapeLayout(c.shape, i >= 4);
  }

  /** Covered canvases, two unless a tool says otherwise. The same every time they are looked at. */
  choices(): Canvas[] {
    const rng = makeRng(mix(this.seed, 100 + this.index + this.tries * 50)), p = this.plan();
    const tools = this.run.curios.map(curio), doors = Math.max(2, ...tools.map((c) => c.doors ?? 0)), wanted = tools.flatMap((c) => c.steers ?? []);
    const fresh = shuffled(this.deck.filter((i) => !this.used.includes(i)), rng), all = [...fresh, ...shuffled(this.deck.filter((i) => this.used.includes(i)), rng)];
    const shows = (i: number) => wanted.filter((s) => (this.art[i]!.marks[s]?.length ?? 0) > 0).length;
    const left = wanted.length ? all.sort((a, b) => Number(fresh.includes(b)) - Number(fresh.includes(a)) || shows(b) - shows(a)) : all;
    const rewards: Reward[] = shuffled<Reward>([{ kind: 'coins', coins: 3 }, { kind: 'booster', id: shuffled(BOOSTERS, rng)[0]!.id }, { kind: 'reroll' }], rng);
    const cuts = [0, 1, 2].map((): CutStyle => { const a = rng(), b = rng(); return this.index === 0 || a < CLASSIC ? 'classic' : CUTS[1 + Math.floor(b * (CUTS.length - 1))]!; });
    const normal = (n: number): Canvas => ({ art: left[n % left.length]!, shape: 'rect', split: 'fitted', special: false, cut: cuts[n]!, goal: p.goal, secs: [...p.secs], reward: rewards[n]! });
    const odd = this.specials.get(this.index), second = normal(1);
    if (odd) {
      second.special = true;
      if (odd === 'outside') second.split = 'outside'; else second.shape = odd;
      const n = this.layout(second).cells.length, full = p.rows * p.cols, ratio = n / full;
      second.goal = Math.round((p.goal * ratio * SPECIAL_GOAL) / 500) * 500;
      second.secs = second.split === 'outside' ? [p.secs[0] + 10, p.secs[1] + 10, p.secs[2]] : (p.secs.map((s) => Math.max(30, Math.round((s * ratio) / 5) * 5)) as [number, number, number]);
      const mine = new Set(this.run.curios);
      second.reward = { kind: 'curios', ids: shuffled([...CURIOS, ...EYES].filter((c) => !mine.has(c.id) && this.fits(c.subject)), rng).slice(0, 2).map((c) => c.id) };
    }
    const list = [normal(0), second, ...(doors > 2 ? [normal(2)] : [])];
    return shuffled(list, rng);
  }
  choose(c: Canvas): void {
    this.canvas = c;
    this.used.push(c.art);
    this.resume = null;
    this.lifted = false;
    this.phase = 'level';
  }

  /** The seed of this painting's cut and deal. */
  get boardSeed(): number { return mix(this.seed, 300 + this.index + this.tries * 50) >>> 1; }
  marks(c: Canvas, i = this.index): Partial<Record<Subject, number[]>> { return marksOn(this.art[c.art]!, this.layout(c, i)); }
  levels(c: Canvas, colors: readonly number[]): Level[] {
    const layout = this.layout(c), parts = c.split === 'outside' ? outsideIn(layout) : fittedSections(layout, colors, this.boardSeed);
    return parts.map((cells, i) => ({ cells, time: c.secs[i]! + this.run.extra + this.guard, ...(i < 2 ? { pace: Math.round((c.goal * PACE[i]!) / 100) * 100 } : {}) }));
  }
  levelSizes(c: Canvas): number[] {
    const l = this.layout(c);
    return c.split === 'outside' ? outsideIn(l).map((x) => x.length) : levelSizes(l);
  }
  /** The first boss leaves the flow alone. */
  get chainCap(): number | undefined { return this.plan().boss && STANDARD.slice(0, this.index).some((p) => p.boss) ? CHAIN_CAP : undefined; }

  /** The painting is over: pays, hangs it, and says what comes next. */
  finish(r: Round): Outcome {
    const c = this.canvas!, met = r.targetHit, boss = this.plan().boss, gold = r.patched.length === 0;
    const spare = !met && this.spares > 0, lost = !met && !spare, again = spare && this.last;
    if (spare) this.spares--;
    if (met) this.studies = [];
    this.studyOffer = spare && this.studies.length < this.rules.studies ? shuffled(STUDIES.filter((s) => !this.studies.includes(s.id)), makeRng(mix(this.seed, 7000 + this.index + this.tries * 50))).slice(0, 3).map((s) => s.id) : [];
    this.score += r.score;
    this.gallery.push({ id: this.art[c.art]!.id, score: r.score, gold, met });
    const pay: Pay = { base: (boss && met ? 6 : 4) + this.doorPay, pace: r.paces, time: Math.min(4, Math.floor(r.secondsLeft / 12)), whole: gold ? r.mods.clearCoins + 1 : 0, clean: met && r.mistakes === 0 ? 2 : 0, total: 0 };
    pay.total = pay.base + pay.pace + pay.time + pay.whole + pay.clean;
    this.won = met && this.last;
    const reward = met ? c.reward : null;
    this.resume = null;
    if (lost || this.won) { this.phase = 'done'; return { met, spare, again, lost, won: this.won, gold, pay, reward: null, score: r.score }; }
    this.run.extra = 0;
    this.run.coins += pay.total;
    this.gift = [];
    if (reward?.kind === 'coins') this.run.coins += reward.coins;
    if (reward?.kind === 'booster' && this.run.boosters.length < this.run.supplyRoom) this.run.boosters.push(reward.id);
    if (reward?.kind === 'reroll') this.freeRerolls++;
    if (reward?.kind === 'curios') this.gift = [...reward.ids];
    if (again) this.tries++;
    this.retry = again;
    this.phase = 'shop';
    this.rerolls = 0;
    this.run.rerollCost = 2;
    this.stock();
    return { met, spare, again, lost, won: false, gold, pay, reward, score: r.score };
  }
  /** What a tool with more canvases to choose from pays for each. */
  private get doorPay(): number { return this.run.curios.some((id) => curio(id).doors) ? DOOR_PAY[this.run.level(this.run.curios.find((id) => curio(id).doors)!) - 1] ?? 0 : 0; }
  /** Takes one of the passives on offer. */
  take(id: string): boolean {
    if (!this.gift.includes(id) || this.run.curios.length >= this.run.toolSlots) return false;
    this.run.curios.push(id);
    this.gift = [];
    return true;
  }

  takeStudy(id: string): boolean {
    if (!this.studyOffer.includes(id)) return false;
    this.studies.push(id);
    this.studyOffer = [];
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
  private get pool(): Curio[] { return [...CURIOS, ...EYES].filter((c) => this.fits(c.subject)); }
  private shopRng(n: number): () => number { return makeRng(mix(this.seed, n + (this.index + this.tries * 10) * 40 + this.rerolls)); }
  private stock(): void { this.run.stock(this.pool, this.shopRng(1000)); }
  open(id: ShelfId): boolean { return this.run.open(id, this.pool, this.shopRng(60000)); }
  get sparePrice(): number { return SPARE_PRICE + SPARE_RISE * this.bought; }
  get mostSpares(): number { return this.rules.spares + MORE_SPARES; }
  buySpare(): boolean {
    if (this.spares >= this.mostSpares || this.run.coins < this.sparePrice) return false;
    this.run.coins -= this.sparePrice;
    this.bought++;
    this.spares++;
    return true;
  }
  /** Shows both canvases before one is chosen. */
  lift(): boolean {
    if (this.lifted || this.run.coins < LIFT_PRICE) return false;
    this.run.coins -= LIFT_PRICE;
    this.lifted = true;
    return true;
  }
  /** Bosses beaten so far in this campaign. */
  get beaten(): number { return this.gallery.filter((h, i) => i < STANDARD.length - 1 && STANDARD[i]!.boss && h.met !== false).length + (this.won ? 1 : 0); }
  /** Where the shop leads. */
  get nextIndex(): number { return this.retry ? this.index : this.index + 1; }
  /** The painting that is played next, or now. */
  get nextUp(): number { return this.phase === 'shop' ? this.nextIndex : this.index; }
  leaveShop(): void {
    this.gift = [];
    this.studyOffer = [];
    this.index = this.nextIndex;
    this.retry = false;
    this.canvas = null;
    this.phase = 'choice';
  }

  toJSON(): Save {
    const { seed, index, phase, spares, score, canvas, resume, gallery, used, won, gift, rerolls, freeRerolls, tries, retry, run } = this;
    return { version: 1, rules: this.rules, collection: this.collection, polish: run.polish, extra: run.extra, ...(this.guard ? { guard: this.guard } : {}), bought: this.bought, lifted: this.lifted, studies: this.studies, studyOffer: this.studyOffer, tries, retry, shelves: run.shelves, shelf: run.shelf, seed, index, phase, spares, score, canvas, resume, gallery, used, won, gift, rerolls, freeRerolls, coins: run.coins, curios: run.curios, boosters: run.boosters, memo: run.memo, offers: run.offers, rerollCost: run.rerollCost };
  }
  /** Null if the save cannot be read by this version. */
  static fromJSON(s: Save | null, art: readonly Art[]): Campaign | null {
    try {
      if (!s || s.version !== 1 || s.phase === 'done' || !(s.index >= 0 && s.index < STANDARD.length)) return null;
      if (s.phase === 'level' && !s.canvas) return null;
      if (s.canvas && !art[s.canvas.art]) return null;
      const c = new Campaign(s.seed, art, undefined, readRules(s.rules), collection(s.collection).id), copy = structuredClone(s);
      // Cards that no longer exist are dropped, so an older save still opens.
      copy.curios = copy.curios.filter((id) => curio(id));
      copy.boosters = copy.boosters.filter((id) => booster(id));
      copy.gift = copy.gift.filter((id) => curio(id));
      copy.offers = copy.offers.filter((o) => (o.kind === 'curio' ? curio(o.id) : booster(o.id)));
      const r = copy.canvas?.reward;
      if (r?.kind === 'booster' && !booster(r.id)) r.id = BOOSTERS[0]!.id;
      if (r?.kind === 'curios') r.ids = r.ids.filter((id) => curio(id));
      const shelves = (copy.shelves ?? []).filter((x) => SHELVES[x]), shelf = copy.shelf && SHELVES[copy.shelf] ? copy.shelf : null;
      Object.assign(c, { index: copy.index, phase: copy.phase, spares: copy.spares, score: copy.score, canvas: copy.canvas, resume: copy.resume, gallery: copy.gallery, used: copy.used, won: copy.won, gift: copy.gift, rerolls: copy.rerolls, freeRerolls: copy.freeRerolls, tries: copy.tries ?? 0, retry: copy.retry ?? false, guard: copy.guard ?? 0, bought: copy.bought ?? 0, lifted: copy.lifted ?? false, studies: (copy.studies ?? []).filter((id) => study(id)), studyOffer: (copy.studyOffer ?? []).filter((id) => study(id)) });
      const polish = Object.fromEntries(Object.entries(copy.polish ?? {}).filter(([id]) => copy.curios.includes(id)));
      Object.assign(c.run, { polish, extra: copy.extra ?? 0, coins: copy.coins, curios: copy.curios, boosters: copy.boosters, memo: copy.memo, offers: copy.offers, shelves, shelf, rerollCost: copy.rerollCost });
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

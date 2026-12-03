// Plays a campaign: choosing a canvas, the three levels, the result, the shop, and saving in between.
import { sounds } from './audio/sounds';
import { choiceHtml, overHtml, resultHtml } from './cards';
import { Campaign, STANDARD, type Art, type Canvas, type Outcome } from './core/campaign';
import { Round, type LevelEnd } from './core/round';
import type { Run } from './core/run';
import { BOOSTER_SLOTS, CURIO_SLOTS } from './core/run';
import * as ask from './params';
import { bossDown, hang, logPainting, readSave, writeSave } from './store';
import { loadImage, preparePicture, type Picture } from './view/picture';
import type { TableView } from './view/table';
import type { LookId } from './view/looks';

export interface ShopOptions {
  campaign: boolean; title: string; rows: string; button: string;
  next: () => string; gift: () => readonly string[]; rerollCost: () => number;
  reroll: () => void; leave: () => void; take?: (id: string) => boolean; quit?: () => void;
  /** After anything was bought, sold or moved. */
  changed?: () => void;
}
export interface Begin { round: Round; run: Run; info: Art; picture: Picture; sketch: number; name: string; note: string; boss: boolean }

export interface Host {
  view: TableView; art: readonly Art[]; base: string;
  card: (html: string, solid?: boolean) => void;
  banner: (text: string, note: string, seconds: number, aside?: boolean) => void;
  begin: (b: Begin) => void;
  /** Takes the table away from the player; the painting stays in view. */
  stop: () => void;
  shop: (o: ShopOptions) => void;
  /** Shows this run's coins and cards. */
  show: (run: Run) => void;
  drawLevels: () => void;
  title: () => void;
  /** Runs one thing at a time, so a double click cannot start two. */
  once: (job: () => Promise<void>) => void;
}

const $ = (id: string) => document.getElementById(id)!;
const num = (v: number) => Math.round(v).toLocaleString('en');

export class CampaignUi {
  c: Campaign | null = null;
  private readonly host: Host;
  private round: Round | null = null;
  private picture: Picture | null = null;

  constructor(host: Host) { this.host = host; }

  saved(): Campaign | null { return Campaign.fromJSON(readSave(), this.host.art); }

  fresh(seed: number): void {
    this.c = new Campaign(seed, this.host.art);
    const { c } = this;
    c.index = (ask.whole('painting', 1, STANDARD.length) ?? 1) - 1;
    c.run.curios = ask.curiosAsked(CURIO_SLOTS) ?? c.run.curios;
    c.run.boosters = ask.boostersAsked(BOOSTER_SLOTS) ?? c.run.boosters;
    this.go();
  }
  resume(): void { this.c = this.saved(); if (this.c) this.go(); }

  private save(): void { writeSave(this.c && this.c.phase !== 'done' ? this.c.toJSON() : null); }

  /** Whatever comes next. */
  private go(): void {
    const c = this.c!;
    this.save();
    this.host.show(c.run);
    if (c.phase === 'choice') this.choose();
    else if (c.phase === 'level') this.host.once(() => this.paint());
    else if (c.phase === 'shop') this.shop();
  }

  quit = (): void => {
    if (this.round) this.round.over = true;
    this.round = null;
    this.host.stop();
    this.host.title();
  };

  private choose(): void {
    const c = this.c!, pair = c.choices();
    for (const x of pair) void loadImage(this.host.base + c.art[x.art]!.file); // both are ready when one is picked
    document.body.classList.add('title'); // only the scene shows behind the doors
    this.host.card(choiceHtml(c, pair));
    $('quit').onclick = this.quit;
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-door]')) b.onclick = () => this.host.once(async () => {
      if (c.phase !== 'choice') return;
      c.choose(pair[+b.dataset.door!] as Canvas);
      this.save();
      sounds.pick();
      await this.paint();
    });
  }

  private async paint(): Promise<void> {
    const c = this.c!, x = c.canvas!, layout = c.layout(x), { rows, cols } = layout, boss = c.boss(), art = c.art[x.art]!;
    const picture = preparePicture(await loadImage(this.host.base + art.file), rows, cols);
    const time = ask.whole('time', 1, 9999), levels = c.levels(x, picture.colors);
    if (time) for (const l of levels) l.time = time;
    const round = new Round({
      board: { rows, cols, seed: c.boardSeed, families: picture.families, layout, marks: c.marks(x) },
      time: 0, target: ask.whole('target', 1, 1e9) ?? x.goal, curios: c.run.curios, boss: boss?.id ?? null, memo: c.run.memo,
      levels, ...(c.chainCap !== undefined ? { chainCap: c.chainCap } : {}), ...(c.resume ? { resume: c.resume } : {}),
    });
    this.round = round;
    this.picture = picture;
    const act = STANDARD.slice(0, c.index).filter((p) => p.boss).length;
    this.host.begin({ round, run: c.run, info: art, picture, sketch: round.rules.sketch ?? [0.5, 0.4, 0.32][Math.min(act, 2)]!, name: boss ? boss.name : `Painting ${c.index + 1}`, note: boss ? boss.text : `of ${STANDARD.length}`, boss: !!boss });
    this.host.banner(`Level ${round.level + 1} of ${levels.length}`, round.level ? 'The clock starts with your first piece' : `Goal ${num(round.spec.target)} over ${levels.length} levels. The clock starts with your first piece`, 2.4, true);
  }

  onLevel(e: LevelEnd): void {
    const { view, banner } = this.host, r = this.round!, c = this.c!;
    view.blocked = true;
    view.release();
    const missing = [...r.active].filter((p) => !r.table.clusterOf(p).locked), same = () => this.round === r && !r.over;
    if (!e.last) {
      // Kept at once, so leaving now does not bring the level back.
      c.resume = { ...r.resumePoint(), level: r.level + 1, patched: [...r.patched, ...missing] };
      this.save();
    }
    const notes = [
      e.missing ? `${e.missing} ${e.missing === 1 ? 'piece' : 'pieces'} left grey` : `Section +${num(e.bonus)}`,
      ...(e.paid ? [`${e.seconds} seconds left +${num(e.paid)}`] : []),
      ...(e.pace ? ['On pace: +$1'] : []),
    ];
    view.after(0.45, () => {
      if (e.missing) sounds.lose(); else sounds.complete();
      banner(e.missing ? 'Time!' : e.flawless ? 'Flawless!' : `Level ${e.index + 1} done!`, notes.join('\n'), 1.5);
    });
    if (e.last) return;
    view.after(1, () => { if (same()) view.apply(() => r.patch()); });
    view.after(2, () => {
      if (!same()) return;
      view.apply(() => r.nextLevel());
      this.host.drawLevels();
      view.blocked = false;
      banner(`Level ${r.level + 1}`, r.lastLevel && r.spec.chainCap !== undefined ? 'The chain stops at ×3' : '', 1.1, true);
    });
    view.after(2.6, () => { if (same() && !r.between) r.running = true; });
  }

  onEnd(): void {
    const { view } = this.host, r = this.round!, c = this.c!;
    this.host.stop();
    view.after(1, () => view.apply(() => r.patch()));
    view.after(1.7, () => {
      const boss = c.boss(), painted = c.art[c.canvas!.art]!, goal = r.spec.target, o = c.finish(r);
      const unlock = o.met && boss ? bossDown() : null;
      if (o.met) hang(painted.id, o.gold ? 'gold' : 'patched');
      this.save();
      logPainting({ painting: c.index + 1, id: painted.id, boss: boss?.id ?? null, canvas: c.canvas?.shape, split: c.canvas?.split, goal, score: r.score, met: o.met, gold: o.gold, patched: r.patched.length, mistakes: r.mistakes, bestCombo: r.bestCombo, bestSlam: r.bestSlam, curios: [...c.run.curios] });
      if (o.met) { sounds.target(); view.reveal(); }
      view.after(o.met ? 1.9 : 0.3, () => this.result(o, painted, goal, unlock, o.met && boss ? boss.name : null));
    });
  }

  private result(o: Outcome, painted: Art, goal: number, unlock: LookId | null, boss: string | null): void {
    const c = this.c!, { host } = this;
    if (o.lost || o.won) {
      host.card(overHtml(c, o, goal, unlock, host.base));
      $('home').onclick = () => host.title();
      $('go').onclick = () => this.fresh(Math.floor(Math.random() * 2 ** 31));
    } else {
      host.card(resultHtml(c, o, painted, goal, this.snapshot(), unlock, boss));
      host.show(c.run);
      $('go').onclick = () => this.shop();
    }
    $('go').focus();
  }

  /** The painting as it was left, grey patches and all. */
  private snapshot(): string {
    const p = this.picture!.canvas, r = this.round!, { rows, cols } = r.board, w = 640, h = Math.round((w * p.height) / p.width);
    const el = document.createElement('canvas'), g = el.getContext('2d')!;
    el.width = w;
    el.height = h;
    g.drawImage(p, 0, 0, w, h);
    const cell = (q: number) => [((q % cols) * w) / cols, (Math.floor(q / cols) * h) / rows, w / cols + 0.5, h / rows + 0.5] as const;
    g.fillStyle = '#9a948c';
    for (const q of r.patched) g.fillRect(...cell(q));
    for (let q = 0; q < rows * cols; q++) if (!r.layout.has(q)) g.clearRect(...cell(q));
    return el.toDataURL('image/png');
  }

  private shop(): void {
    const c = this.c!;
    sounds.cash();
    this.host.shop({
      campaign: true, title: 'Shop', rows: '', button: 'Next painting',
      next: () => { const b = c.boss(c.index + 1); return `Next: <b>Painting ${c.index + 2} of ${STANDARD.length}</b>${b ? `. Boss: <b>${b.name}</b>. ${b.text}` : ''}`; },
      gift: () => c.gift, rerollCost: () => c.rerollCost, reroll: () => { c.reroll(); }, take: (id) => c.take(id),
      changed: () => this.save(), quit: this.quit,
      leave: () => { c.leaveShop(); this.go(); },
    });
  }
}

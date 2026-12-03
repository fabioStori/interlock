// Plays a campaign: choosing a canvas, the three levels, the result, the shop, and saving in between.
import { sounds } from './audio/sounds';
import { adviceFor, choiceHtml, esc, introHtml, num, overHtml, resultHtml, routeHtml, sparesHtml, sparesText, standingHtml } from './cards';
import { Campaign, STANDARD, type Art, type Canvas, type Outcome } from './core/campaign';
import { curio, type ShelfId } from './core/items';
import { Round, type LevelEnd } from './core/round';
import type { Run } from './core/run';
import { BOOSTER_SLOTS, CURIO_SLOTS } from './core/run';
import { levelOver, paintingOver, snapshot } from './levels';
import * as ask from './params';
import { bossDown, hang, keep, keepsake, logPainting, readSave, writeSave } from './store';
import { loadImage, preparePicture, type Picture } from './view/picture';
import type { TableView } from './view/table';
import type { LookId } from './view/looks';

export interface ShopOptions {
  campaign: boolean; title: string; rows: string; button: string;
  next: () => string; gift: () => readonly string[]; rerollCost: () => number;
  open: (id: ShelfId) => boolean;
  reroll: () => void; leave: () => void; take?: (id: string) => boolean; quit?: () => void;
  /** After anything was bought, sold or moved. */
  changed?: () => void;
}
export type Mode = 'arcade' | 'campaign' | 'custom' | 'practice';
export interface Begin {
  round: Round; run: Run; info: Art; picture: Picture; sketch: number; name: string; boss: boolean;
  /** The lines under the name, which follow the levels. */
  note: () => string;
  /** What the pause card says about the goal. */
  aim: () => string;
  /** Takes as long as it takes. */
  clockless?: boolean;
}

export interface Host {
  view: TableView; art: readonly Art[]; base: string;
  card: (html: string, solid?: boolean) => void;
  banner: (text: string, note: string, seconds: number, aside?: boolean) => void;
  begin: (b: Begin) => void;
  /** Takes the table away from the player; the painting stays in view. */
  stop: () => void;
  shop: (o: ShopOptions) => void;
  /** Shows this run's coins and cards. */
  show: (run: Run, mode: Mode) => void;
  drawLevels: () => void;
  title: () => void;
  /** Runs one thing at a time, so a double click cannot start two. */
  once: (job: () => Promise<void>) => void;
}

const $ = (id: string) => document.getElementById(id)!;

export class CampaignUi {
  c: Campaign | null = null;
  private readonly host: Host;
  private round: Round | null = null;
  private picture: Picture | null = null;

  constructor(host: Host) { this.host = host; }

  saved(): Campaign | null { return Campaign.fromJSON(readSave(), this.host.art); }

  /** With `intro`, the rules of a campaign are told first, and nothing is saved until it starts. */
  fresh(seed: number, intro = false): void {
    const c = new Campaign(seed, this.host.art), kept = keepsake(), asked = ask.curiosAsked(CURIO_SLOTS);
    c.index = (ask.whole('painting', 1, STANDARD.length) ?? 1) - 1;
    c.run.curios = asked ?? (kept ? [kept] : []);
    c.run.boosters = ask.boostersAsked(BOOSTER_SLOTS) ?? c.run.boosters;
    const start = () => { this.c = c; this.go(); };
    if (!intro) { start(); return; }
    document.body.classList.add('title');
    this.host.card(introHtml(c, asked ? null : kept));
    $('home').onclick = () => this.host.title();
    $('go').onclick = start;
    $('go').focus();
  }
  resume(): void { this.c = this.saved(); if (this.c) this.go(); }

  private save(): void { writeSave(this.c && this.c.phase !== 'done' ? this.c.toJSON() : null); }

  /** Whatever comes next. */
  private go(): void {
    const c = this.c!;
    this.save();
    this.host.show(c.run, 'campaign');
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
    this.host.begin({
      round, run: c.run, info: art, picture, sketch: round.rules.sketch ?? [0.5, 0.4, 0.32][Math.min(act, 2)]!, boss: !!boss,
      name: boss ? boss.name : `Painting ${c.index + 1} of ${STANDARD.length}`,
      note: () => [`Level ${round.level + 1} of ${levels.length} · ${sparesText(c.spares)}`, boss?.text].filter(Boolean).join('\n'),
      aim: () => standingHtml(c, round),
    });
    this.host.banner(`Level ${round.level + 1} of ${levels.length}`, round.level ? this.opening() : `Reach ${num(round.spec.target)} over ${levels.length} levels\nThe clock starts with your first piece`, 2.6, true);
  }

  /** How the goal stands as a level begins. */
  private opening = (): string => {
    const r = this.round!, goal = r.spec.target, pace = r.spec.levels![r.level]!.pace;
    return [
      r.targetHit ? 'Goal reached. Finish it for gold' : `${num(goal - r.score)} to go`,
      ...(!r.targetHit && pace && r.score < pace ? [`${num(pace)} by the end of this level pays $1`] : []),
      ...(r.lastLevel && r.spec.chainCap !== undefined ? ['The chain stops at ×3'] : []),
    ].join('\n');
  };

  onLevel(e: LevelEnd): void {
    const r = this.round!, c = this.c!;
    if (!e.last) {
      // Kept at once, so leaving now does not bring the level back.
      const missing = [...r.active].filter((p) => !r.table.clusterOf(p).locked);
      c.resume = { ...r.resumePoint(), level: r.level + 1, patched: [...r.patched, ...missing] };
      this.save();
    }
    levelOver(this.host, r, e, this.opening);
  }

  onEnd(): void {
    const { view } = this.host, r = this.round!, c = this.c!;
    this.host.stop();
    paintingOver(view, r, () => {
      const boss = c.boss(), painted = c.art[c.canvas!.art]!, goal = r.spec.target, o = c.finish(r);
      const unlock = o.met && boss ? bossDown() : null;
      if (o.met) hang(painted.id, o.gold ? 'gold' : 'patched');
      if (o.won) keep(null);
      this.save();
      logPainting({ painting: c.index + 1, id: painted.id, boss: boss?.id ?? null, canvas: c.canvas?.shape, split: c.canvas?.split, goal, score: r.score, met: o.met, spares: c.spares, gold: o.gold, patched: r.patched.length, mistakes: r.mistakes, joins: r.joins, slams: r.slams, bestCombo: r.bestCombo, bestSlam: r.bestSlam, curios: [...c.run.curios], boosters: [...c.run.boosters] });
      if (o.met) { sounds.target(); view.reveal(); }
      const advice = o.met ? null : adviceFor(r, c.run);
      view.after(o.met ? 1.9 : 0.3, () => this.result(o, painted, goal, unlock, o.met && boss ? boss.name : null, advice));
    });
  }

  private result(o: Outcome, painted: Art, goal: number, unlock: LookId | null, boss: string | null, advice: string | null): void {
    const c = this.c!, { host } = this;
    if (o.lost || o.won) {
      // The dearest curio, unless the player chooses another.
      let kept: string | null = null;
      if (o.lost) { kept = [...c.run.curios].sort((a, b) => curio(b).price - curio(a).price)[0] ?? null; keep(kept); }
      host.card(overHtml(c, o, goal, unlock, host.base, kept, advice));
      for (const b of $('card').querySelectorAll<HTMLElement>('[data-keep]')) b.onclick = () => {
        keep(b.dataset.keep!);
        sounds.pick();
        for (const x of $('card').querySelectorAll<HTMLElement>('[data-keep]')) x.setAttribute('aria-pressed', String(x === b));
      };
      $('home').onclick = () => host.title();
      $('go').onclick = () => this.fresh(Math.floor(Math.random() * 2 ** 31));
    } else {
      host.card(resultHtml(c, o, painted, goal, snapshot(this.picture!, this.round!), unlock, boss, advice));
      host.show(c.run, 'campaign');
      $('go').onclick = () => this.shop();
    }
    $('go').focus();
  }

  private shop(): void {
    const c = this.c!;
    sounds.cash();
    this.host.shop({
      campaign: true, title: 'Shop', rows: '', button: 'Next painting',
      next: () => {
        const i = c.nextIndex, b = c.boss(i);
        return `${routeHtml(c)}<p>Next: <b>painting ${i + 1} of ${STANDARD.length}</b>${i === c.index ? ', once more' : ''}${b ? `. Boss: <b>${esc(b.name)}</b>. ${esc(b.text)}` : ''}. Spares ${sparesHtml(c.spares)}</p>`;
      },
      gift: () => c.gift, rerollCost: () => c.rerollCost, open: (id) => c.open(id), reroll: () => { c.reroll(); }, take: (id) => c.take(id),
      changed: () => this.save(), quit: this.quit,
      leave: () => { c.leaveShop(); this.go(); },
    });
  }
}

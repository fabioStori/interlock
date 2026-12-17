// Plays a campaign: choosing a canvas, the three levels, the result, the shop, and saving in between.
import { sounds } from './audio/sounds';
import { atOf, beforeAt, encoreSeen, lessonHtml, markEncore, markSeen, rulesAt, type Topic } from './lessons';
import { lessonsOn } from './settings';
import { noParts } from './core/marks';
import { adviceFor, sealLineHtml, choiceHtml, openedHtml, wayHtml, esc, noteHtml, num, opensHtml, overHtml, packHtml, prizeOf, prizeText, resultHtml, routeHtml, setupHtml, standingHtml, wallLabel, type Service, type Tracks } from './cards';
import { collection, COLLECTIONS, EXHIBITION, exhibitionOpen, paintingsIn } from './core/collections';
import { dayKey } from './core/daily';
import { difficultyOf } from './core/difficulty';
import { pointsLine } from './core/progress';
import { Campaign, drawRooms, isCanvasKind, STANDARD, type Art, type Canvas, type Outcome } from './core/campaign';
import { stepName, stepOf, STEPS, TOP_STEP, type DifficultyId, type Rules } from './core/difficulty';
import { isStart, startOf } from './core/starts';
import { curio, practiceText, type ShelfId } from './core/items';
import { budget, EMPTY, keeps, readPack, type Pack, type Progress } from './core/paintbox';
import { Round, type LevelEnd } from './core/round';
import { BOOSTER_SLOTS, CURIO_SLOTS, SITTING, SITTING_PRICE, type Run } from './core/run';
import { levelOver, paintingOver, snapshot } from './levels';
import { themeOf } from './view/finale';
import { stageWall } from './view/gallery-wall';
import * as ask from './params';
import { openNow, openedNow, canvasKindsOpen, sealHung, canKeep, feats, cleanPainting, tellPresets, freshlyOpened, tried, bestAt, bestSteps, frameAt, framed, bossDown, canPack, choiceRules, climb, topStep, earnNote, gallery, hang, keep, keepChoice, keepPast, keptOpen, markBefore, newPresets, openPresets, keepPack, lastChoice, lastPack, logPainting, newcomer, notesOf, paintbox, progress, readBeforeStore, readMid, readSave, twists, winIn, wonIn, writeMid, writeSave } from './store';
import { commissioned, commissionHtml, commissionResult, extrasFor, wallOf } from './twists-ui';
import { bindChoice, choiceAfter } from './opens-ui';
import { isOpened, schoolsOpen } from './core/opens';
import { loadImage, preparePicture, type Picture } from './view/picture';
import type { TableView } from './view/table';
import type { LookId } from './view/looks';

export interface ShopOptions {
  campaign: boolean; title: string; rows: string; button: string;
  next: () => string; gift: () => readonly string[]; rerollCost: () => number;
  open: (id: ShelfId) => boolean;
  /** What the counter sells, and selling it. */
  counter: () => readonly Service[]; serve: (id: Service['id']) => boolean;
  reroll: () => void; leave: () => void; take?: (id: string) => boolean; quit?: () => void;
  /** After anything was bought, sold or moved. */
  changed?: () => void;
  /** A shared shop: clicks are asked for here instead of done. */
  ask?: (what: ShopAsk, value: string) => void;
  /** After the shop was drawn. */
  drawn?: () => void;
}
/** A longer sitting, which every shop sells. */
export const sitting = (run: Run, next: string): Service => ({ id: 'sitting', name: 'Longer sitting', text: `+${SITTING}s ${next}`, price: SITTING_PRICE, done: run.extra ? 'Bought' : null });
export type Mode = 'arcade' | 'campaign' | 'custom' | 'practice' | 'duo';
/** What a click in the shop asks for, when the shop is shared. */
export type ShopAsk = 'buy' | 'shelf' | 'take' | 'sell' | 'polish' | 'counter' | 'reroll' | 'move';
export interface Begin {
  round: Round; run: Run; info: Art; picture: Picture; sketch: number; name: string; boss: boolean;
  /** The lines under the name, which follow the levels. */
  note: () => string;
  /** What the pause card says about the goal. */
  aim: () => string;
  /** The painting's rules in pictures, for the pause card. */
  rules?: () => string;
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
  /** Opens the shop; returns what draws it again. */
  shop: (o: ShopOptions) => () => void;
  /** Shows this run's coins and cards. */
  show: (run: Run, mode: Mode) => void;
  drawLevels: () => void;
  title: () => void;
  /** Runs one thing at a time, so a double click cannot start two. */
  once: (job: () => Promise<void>) => void;
  /** A friend joins the saved campaign, from its doors or its shop. */
  join?: () => void;
}

const $ = (id: string) => document.getElementById(id)!;

export class CampaignUi {
  c: Campaign | null = null;
  private readonly host: Host;
  private round: Round | null = null;
  private picture: Picture | null = null;
  /** Mise en abyme: the last painting is a wall of this campaign's, shown under its own name. */
  private wall: Art | null = null;

  constructor(host: Host) { this.host = host; }

  /** The saved campaign, played alone: a friend who played along has left. */
  saved(): Campaign | null { const c = Campaign.fromJSON(readSave(), this.host.art); c?.alone(); return c; }
  /** Asked on the pause card: a friend joins at the next doors or shop. */
  friendNext = false;
  /** A friend joins now, between paintings: the campaign is saved and handed over. */
  private friend(): boolean {
    const c = this.c;
    if (!this.friendNext || !c || !this.host.join || (c.phase !== 'choice' && c.phase !== 'shop')) return false;
    this.friendNext = false;
    this.save();
    this.c = null;
    this.host.join();
    return true;
  }
  /** The button for a friend to join, beside Save and quit. */
  private friendButton(): void {
    const quit = document.getElementById('quit');
    if (!this.host.join || !quit || document.getElementById('friend-joins')) return;
    quit.insertAdjacentHTML('afterend', '<button class="quiet" id="friend-joins" title="A second player joins this campaign, on this computer or another device">A friend joins</button>');
    $('friend-joins').onclick = () => { this.friendNext = true; this.friend(); };
  }

  /** With `intro`, the rules of a campaign are told first, and nothing is saved until it starts. */
  fresh(seed: number, intro = false): void {
    const owned = paintbox(), have = progress(), asked = ask.curiosAsked(CURIO_SLOTS);
    const packs = !asked && canPack();
    let choice = lastChoice();
    // what is open (v0.109): a collection still closed cannot be chosen, and the shop keeps to the schools open now
    const now = openedNow(), shut = COLLECTIONS.filter((x) => !isOpened(`collection:${x.id}`, now)).map((x) => x.id);
    if (shut.includes(choice.collection)) choice = { ...choice, collection: COLLECTIONS[0]!.id };
    const rules = () => choiceRules(choice);
    const start = (pack: Pack) => {
      const c = intro ? new Campaign(seed, this.host.art, pack, rules(), choice.collection) : new Campaign(seed, this.host.art, pack);
      if (intro && choice.collection === EXHIBITION.id && exhibitionOpen(wonIn())) c.useRooms(drawRooms(wonIn(), seed, this.host.art));
      if (intro && isStart(choice.start)) c.useStart(choice.start);
      if (intro && choice.start === 'custom') c.packed = true;
      if (intro && choice.seal && choice.seal !== choice.collection) c.seal = choice.seal; // a seal lends a way: its own collection's plays in full already
      if (intro) { markBefore(); c.schools = schoolsOpen(now); c.canvasKinds = canvasKindsOpen(); tried(`collection:${c.collection}`); }
      const door = ask.text('door'); // for tests: ?door=study makes a door a Study whenever it may be one
      if (isCanvasKind(door)) { c.canvasKinds = [door]; c.kindChance = 1; }
      if (intro) c.levelCount = choice.levels;
      if (intro && choice.difficulty === 'studio') c.step = choice.step;
      c.index = (ask.whole('painting', 1, STANDARD.length) ?? 1) - 1;
      c.run.curios = asked ?? c.run.curios;
      c.run.boosters = ask.boostersAsked(BOOSTER_SLOTS) ?? c.run.boosters;
      this.c = c;
      this.go();
    };
    if (!intro) { start(EMPTY); return; }
    document.body.classList.add('title');
    let first = true, open = newcomer();
    const sample = new Campaign(seed, this.host.art), hung = gallery();
    // A preset, or the paintbox (Custom), never both.
    const begin = { open: openPresets().map((s) => s.id), owned, fresh: newPresets(), points: packs ? budget(have) : false as const, won: wonIn(), top: topStep(), best: bestSteps(), closed: shut, canKeep, feats: feats(), newly: freshlyOpened().filter((id) => id.startsWith('collection:')).map((id) => id.slice(11)) };
    const draw = (focus = '') => {
      sample.levelCount = choice.levels;
      const html = setupHtml(sample, choice, hung, this.host.base, begin, open);
      if (first) this.host.card(html); else $('card').innerHTML = html;
      first = false;
      $('card').querySelector<HTMLElement>(focus || '#go')?.focus();
      $('card').querySelector('details')!.ontoggle = (e) => { open = (e.target as HTMLDetailsElement).open; };
      $('home').onclick = () => { keepChoice(choice); this.host.title(); };
      $('go').onclick = () => { keepChoice(choice); if (choice.start === 'custom') this.pack(owned, have, rules(), start); else start(EMPTY); };
      const each = (name: string, act: (v: string) => void) => {
        for (const b of $('card').querySelectorAll<HTMLElement>(`[data-${name}]`)) b.onclick = () => { const v = b.dataset[name]!; act(v); sounds.pick(); draw(`[data-${name}="${v}"]`); };
      };
      each('theme', (id) => { choice = { ...choice, collection: id, seal: choice.seal === id ? null : choice.seal }; });
      each('seal', (id) => { choice = { ...choice, seal: id === 'none' ? null : id }; });
      each('levels', (n) => { choice = { ...choice, levels: Number(n) }; });
      each('climb', (by) => { choice = { ...choice, step: Math.min(begin.top, Math.max(0, choice.step + Number(by))) }; });
      each('start', (id) => { choice = { ...choice, start: id === 'custom' ? 'custom' : isStart(id) ? id : null }; });
      // Your own rules start from the ones they replace.
      each('level', (id) => { choice = { ...choice, difficulty: id as DifficultyId, own: id === 'own' && !choice.own ? rules() : choice.own }; });
      each('rule', (v) => {
        const [k, by] = v.split(',') as [keyof Rules, string], now = rules();
        choice = { ...choice, own: { ...now, [k]: Math.min(STEPS[k][1], Math.max(STEPS[k][0], now[k] + Number(by))) } };
      });
    };
    draw();
  }

  /** Spends the points on tools, supplies and coins. */
  private pack(owned: readonly string[], have: Progress, rules: Rules, start: (p: Pack) => void): void {
    const points = budget(have);
    let p = readPack(lastPack(), owned, points, rules.tools, rules.level, rules.supplies), first = true;
    const draw = () => {
      const html = packHtml(p, owned, have, rules.level, rules.supplies);
      if (first) { this.host.card(html); $('go').focus(); } else $('card').innerHTML = html;
      first = false;
      $('home').onclick = () => { keepPack(p); this.host.title(); };
      $('none').onclick = () => { p = EMPTY; sounds.pick(); draw(); };
      $('go').onclick = () => { keepPack(p); start(p); };
      const redraw = (mark: string) => { sounds.pick(); draw(); $('card').querySelector<HTMLElement>(mark)?.focus(); };
      for (const b of $('card').querySelectorAll<HTMLElement>('[data-pack]')) b.onclick = () => {
        const id = b.dataset.pack!, tool = owned.includes(id);
        const list = tool ? p.curios : p.boosters, most = tool ? rules.tools : rules.supplies;
        const now = list.includes(id) ? list.filter((x) => x !== id) : [...list.slice(list.length < most ? 0 : 1), id];
        p = tool ? { ...p, curios: now, polish: Object.fromEntries(Object.entries(p.polish ?? {}).filter(([x]) => now.includes(x))) } : { ...p, boosters: now };
        redraw(`[data-pack="${id}"]`);
      };
      for (const b of $('card').querySelectorAll<HTMLElement>('[data-polish]')) b.onclick = () => {
        const [id, by] = b.dataset.polish!.split(',') as [string, string], l = Math.min(rules.level, Math.max(1, (p.polish?.[id] ?? 1) + Number(by)));
        const polish = { ...p.polish, [id]: l };
        if (l === 1) delete polish[id];
        p = { ...p, polish };
        redraw(`[data-polish="${id},${by}"]`);
      };
      for (const b of $('card').querySelectorAll<HTMLElement>('[data-step]')) b.onclick = () => {
        const [k, by] = b.dataset.step!.split(',') as ['coins', string];
        p = { ...p, [k]: p[k] + Number(by) };
        redraw(`[data-step="${k},${by}"]`);
      };
    };
    draw();
  }
  resume(): void { this.c = this.saved(); if (this.c) this.go(); }

  private save(): void { writeSave(this.c && this.c.phase !== 'done' ? this.c.toJSON() : null); }

  /** Whatever comes next. */
  private go(): void {
    const c = this.c!;
    this.save();
    this.host.show(c.run, 'campaign');
    if (c.phase === 'choice') this.choose();
    else if (c.phase === 'level') {
      // chosen but not yet begun (left on its lesson): the lesson again; partly painted: straight back in
      const mid = readMid(), begun = !!c.resume || (!!mid && mid.seed === c.seed && mid.index === c.index);
      if (begun || !this.teach()) this.host.once(() => this.paint());
    }
    else if (c.phase === 'shop') this.shop();
  }

  /** Keeps the painting in play just as it is, so leaving mid-level and coming back finds it so. */
  checkpoint = (): void => {
    const r = this.round, c = this.c;
    if (!r || !c || !c.canvas || c.phase !== 'level' || r.over || r.between || r.targetHit || r.settled) return;
    this.save();
    writeMid({ seed: c.seed, index: c.index, art: c.canvas.art, level: r.level, round: r.snapshot() });
  };
  private keeper = 0;
  private keepEvery(on: boolean): void {
    clearInterval(this.keeper);
    if (on) this.keeper = window.setInterval(() => { if (this.round?.running) this.checkpoint(); }, 4000);
  }

  quit = (): void => {
    this.checkpoint();
    this.keepEvery(false);
    if (this.round) this.round.over = true;
    this.round = null;
    this.host.stop();
    this.host.title();
  };

  private choose(): void {
    const c = this.c!;
    if (this.friend()) return;
    const pair = c.ideas(twists()).has('commission') && !c.boss() ? commissioned(c.choices(twists()), c.art, c.seed ^ (c.index * 0x2c1b), (x) => c.layout(x)) : c.choices(twists());
    for (const x of pair) void loadImage(this.host.base + c.art[x.art]!.file); // both are ready when one is picked
    document.body.classList.add('title'); // only the scene shows behind the doors
    const picks: (number | undefined)[] = [];
    this.host.card(choiceHtml(c, pair, this.host.base, c.boss(), picks));
    pair.forEach((x, i) => { if (x.commission) $('card').querySelector(`[data-door="${i}"]`)?.insertAdjacentHTML('beforeend', commissionHtml(x.commission, this.host.art)); });
    const how = rulesAt(c, twists());
    if (how.length) $('card').querySelector('.doors')?.insertAdjacentHTML('afterend', `<details class="how lessons"><summary>How it works, in pictures</summary>${how.map((t) => lessonHtml(t, atOf(c))).join('')}</details>`);
    $('quit').onclick = this.quit;
    this.friendButton();
    // The Infrared Camera at level 3: each canvas's prize is chosen before the canvas is
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-prize]')) b.onclick = () => {
      const [i, k] = b.dataset.prize!.split(':').map(Number) as [number, number], x = pair[i]!;
      picks[i] = k;
      for (const o of b.parentElement!.children) o.setAttribute('aria-pressed', String(o === b));
      const shown = $('card').querySelector(`[data-door="${i}"] .prize > span`);
      if (shown) shown.innerHTML = prizeText(prizeOf(x, k));
      sounds.pick();
    };
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-door]')) b.onclick = () => this.host.once(async () => {
      if (c.phase !== 'choice') return;
      const i = +b.dataset.door!;
      c.choose(pair[i] as Canvas, picks[i]);
      this.save();
      sounds.pick();
      if (!this.teach()) await this.paint();
    });
  }

  /** The painting whose lesson was read, so it isn't shown twice. */
  private readFor = -1;
  /** Once a painting is chosen, its lesson if there's one to read; tells whether it showed one. */
  private teach(): boolean {
    const c = this.c!, before = lessonsOn() && this.readFor !== c.index ? beforeAt(c, twists()) : [];
    if (before.length) this.lesson(before);
    return before.length > 0;
  }
  /** After a painting is chosen, before it starts: its rules in pictures, and anything else met for the first time. */
  private lesson(topics: Topic[]): void {
    const c = this.c!, boss = c.boss(), ahead = c.ahead(), rules = c.rulesAt(), at = atOf(c);
    const encore = boss?.encore && !encoreSeen(boss.id) ? `<p class="callout"><b>Encore.</b> ${esc(boss.encore)}.</p>` : '';
    const head = boss ? `<h2>${esc(boss.name)}</h2><p>${esc(boss.text)}.</p>${encore}`
      : ahead && rules && Object.keys(rules).length ? `<h2>Painting ${c.index + 1}: ahead of ${esc(ahead.name)}</h2><p>${esc(practiceText(ahead, rules))}.</p>`
        : `<h2>New on painting ${c.index + 1}</h2>`;
    document.body.classList.add('title');
    this.host.card(`${head}${topics.map((t) => lessonHtml(t, at)).join('')}<p class="small">These pictures come once you choose a painting, before it starts. Turn them off in Settings: <b>Picture lessons</b>.</p><div class="row"><button class="big-btn" id="lesson-ok">Got it</button></div>`);
    const ok = $('lesson-ok');
    ok.focus({ preventScroll: true }); // the card opens at its top: the first picture is the newest thing
    $('card').scrollTop = 0;
    ok.onclick = () => { markSeen(topics); if (boss?.encore) markEncore(boss.id); this.readFor = c.index; sounds.pick(); this.host.once(() => this.paint()); };
  }

  private async paint(): Promise<void> {
    const c = this.c!, x = c.canvas!, layout = c.layout(x), { rows, cols } = layout, boss = c.boss(), on = c.ideas(twists()), rules = c.rulesAt(), ahead = c.ahead();
    const practice = ahead && rules && Object.keys(rules).length ? `Ahead of ${ahead.name}: ${practiceText(ahead, rules)}` : '';
    const fakes = (boss ? boss.rules.forgeries : rules?.forgeries) ?? 0, before = c.index > 0 && !c.boss(c.index - 1) ? (c.rulesAt(c.index - 1)?.forgeries ?? 0) : 0;
    if (fakes && !before && !c.resume && !c.run.boosters.includes('loupe') && c.run.boosters.length < c.run.supplyRoom) { c.run.boosters = [...c.run.boosters, 'loupe']; this.save(); } // a Loupe with the first fakes
    const hungHere = c.gallery.filter((h, i, all) => all.findIndex((o) => o.id === h.id) === i).map((h) => ({ art: this.host.art.find((a) => a.id === h.id)!, gold: h.gold, met: h.met !== false })).filter((f) => f.art);
    const walled = on.has('abyme') && c.last && hungHere.length >= 2, real = c.art[x.art]!;
    const art: Art = walled ? { ...real, title: 'Mise en abyme', artist: 'Your campaign', date: '', facts: ['Every painting of this campaign, on one wall.'], music: real.music ?? real.id } : real;
    this.wall = walled ? art : null;
    const made = walled ? await wallOf(hungHere, this.host.base, rows, cols) : null;
    const plain = preparePicture(made?.canvas ?? (await loadImage(this.host.base + art.file)), rows, cols), marks = walled ? {} : c.marks(x);
    const board = { art: this.host.art, base: this.host.base, info: art, picture: plain, layout, parts: walled ? noParts() : c.parts(x), cutSeed: c.boardSeed, cut: x.cut };
    const extra = await extrasFor(on, { ...board, commission: walled ? undefined : x.commission });
    const picture = extra.picture;
    const time = ask.whole('time', 1, 9999), levels = c.levels(x, picture.colors), helps = c.helps;
    if (time) for (const l of levels) l.time = time;
    const round = new Round({
      board: { rows, cols, seed: c.boardSeed, looks: picture.looks, layout, marks, ...(x.cut ? { cut: x.cut } : {}) }, alike: helps.alike, ...(helps.helper ? { helper: helps.helper } : {}), ...(helps.gift ? { gift: helps.gift } : {}), ...(c.bare ? { bare: true } : {}), ...extra.spec, ...(made?.gilded.length ? { gilded: made.gilded } : {}),
      time: 0, target: ask.whole('target', 1, 1e9) ?? x.goal, curios: c.run.curios, polish: c.run.polish, boss: boss?.id ?? null, memo: c.run.memo, ...(boss?.encore ? { rules: boss.rules, ...(boss.by ? { by: boss.by } : {}) } : practice ? { rules, ...(ahead!.by ? { by: ahead!.by } : {}) } : {}),
      levels, settle: true, kinds: c.kinds(), ...(c.paintMods() ? { start: c.paintMods() } : {}), ...(c.chainCap !== undefined ? { chainCap: c.chainCap } : {}), ...(c.resume ? { resume: c.resume } : {}),
    });
    const mid = readMid(), back = !!mid && mid.seed === c.seed && mid.index === c.index && mid.art === x.art && mid.level === round.level && !round.targetHit && round.restore(mid.round);
    if (mid && !back) writeMid(null);
    this.round = round;
    this.picture = picture;
    const act = STANDARD.slice(0, c.index).filter((p) => p.boss).length;
    this.keepEvery(true);
    this.host.begin({
      round, run: c.run, info: art, picture, sketch: [0.5, 0.45, 0.4][Math.min(act, 2)]!, boss: !!boss,
      name: boss ? boss.name : `Painting ${c.index + 1}\u00a0of\u00a0${STANDARD.length}`, // "1 of 10" stays together when the name wraps
      note: () => [`Level ${round.level + 1} of ${levels.length}`, boss?.text ?? practice].filter(Boolean).join('\n'),
      aim: () => standingHtml(c, round),
      rules: () => `${c.trait() ? wayHtml(c.trait()!, collection(c.wayFrom()).name) : ''}${c.sealAt() ? sealLineHtml(c.seal!) : ''}${rulesAt(c, on).map((t) => lessonHtml(t, atOf(c))).join('')}`,
    });
    if (round.targetHit) { // it was left while it completed itself
      this.host.view.blocked = true;
      this.host.view.after(0.6, () => this.host.view.apply(() => round.settleUp()));
    } else if (back) this.host.banner('Welcome back', [`Level ${round.level + 1} of ${levels.length}, as you left it`, `${num(Math.max(0, round.spec.target - round.score))} to go`, 'The clock starts with your next piece'].join('\n'), 3, true);
    else this.host.banner(`Level ${round.level + 1} of ${levels.length}`, round.level ? this.opening() : [`Reach ${num(round.spec.target)} ${levels.length === 1 ? 'in one level' : `over ${levels.length} levels`}`, ...c.news(on), ...(practice ? [practice] : []), 'The clock starts with your first piece'].join('\n'), c.news(on).length || practice ? 3.6 : 2.6, true);
  }

  /** How the goal stands as a level begins. */
  private opening = (): string => {
    const r = this.round!, goal = r.spec.target, pace = r.spec.levels![r.level]!.pace;
    return [
      `${num(goal - r.score)} to go`,
      ...(pace && r.score < pace ? [`${num(pace)} by the end of this level pays $1`] : []),
      ...(r.lastLevel && r.spec.chainCap !== undefined ? ['The flow stops at ×3'] : []),
    ].join('\n');
  };

  onLevel(e: LevelEnd): void {
    const r = this.round!, c = this.c!;
    writeMid(null);
    if (!e.last) {
      // Kept at once, so leaving now does not bring the level back.
      const missing = [...r.active].filter((p) => !r.table.clusterOf(p).locked);
      c.resume = { ...r.resumePoint(), level: r.level + 1, patched: [...r.patched, ...missing] };
      this.save();
    }
    levelOver(this.host, r, e, this.opening);
  }

  onEnd(): void {
    const { view } = this.host, r = this.round!, c = this.c!, painted = this.wall ?? c.art[c.canvas!.art]!;
    this.host.stop();
    this.keepEvery(false);
    writeMid(null);
    if (r.settled) { c.resume = r.resumePoint(); this.save(); } // the win is kept, whatever happens meanwhile
    paintingOver(this.host, r, painted, () => {
      if (this.round !== r) return;
      const boss = c.boss(), goal = r.spec.target, asked = c.canvas?.commission, lent = !!c.sealAt(), o = c.finish(r); // lent: the seal's way played on this painting
      const unlock = o.met && boss ? bossDown() : null;
      if (o.met && !this.wall) { hang(painted.id, o.gold ? 'gold' : 'patched'); if (!c.duo) frameAt(painted.id, stepOf(c.step, c.rules) ?? 0); if (lent) sealHung(painted.id, c.seal!); }
      const patron = o.met && asked && r.commission.size ? commissionResult(asked, r.commissionKept, r.spoiled) : '';
      if (patron && r.commissionKept) c.run.coins += asked!.prize;
      const theme = collection(c.collection), note = o.met && boss ? earnNote(theme) : null;
      const told = patron + (o.met ? wallLabel(painted, o.gold) : '') + (note ? noteHtml(theme, notesOf(theme), note) : '');
      this.save();
      logPainting({ painting: c.index + 1, id: painted.id, boss: boss?.id ?? null, canvas: c.canvas?.shape, split: c.canvas?.split, goal, score: r.score, met: o.met, gold: o.gold, patched: r.patched.length, mistakes: r.mistakes, joins: r.joins, slams: r.slams, bestCombo: r.bestCombo, bestSlam: r.bestSlam, curios: [...c.run.curios], boosters: [...c.run.boosters], ...this.host.view.pace.report() });
      const advice = o.met ? null : adviceFor(r, c.run);
      view.after(0.3, () => this.result(o, painted, goal, unlock, o.met && boss ? boss.name : null, advice, told));
    }, { theme: themeOf([collection(c.collection).tag, ...(painted.tags ?? [])]), fireworks: c.last ? 2 : c.boss() ? 1 : 0 });
  }

  private result(o: Outcome, painted: Art, goal: number, unlock: LookId | null, boss: string | null, advice: string | null, told: string): void {
    const c = this.c!, { host } = this;
    if (o.met && o.pay.clean) cleanPainting(); // a painting hung with no mistakes: the Miniaturist's deed (v0.110)
    if (o.lost || o.won) {
      // The dearest tools, unless the player chooses others.
      const before = paintbox(), from = c.run.curios.filter((id) => !before.includes(id)), n = keeps(c.beaten);
      let chosen = [...from].sort((a, b) => curio(b).price - curio(a).price).slice(0, n);
      const byDeed = opensHtml(tellPresets()); // told before tools are kept, so a preset both open is told once, here
      const was = openPresets().map((s) => s.id), opens = () => { $('opens').innerHTML = opensHtml(openPresets(keptOpen(), paintbox()).filter((s) => !was.includes(s.id))); };
      keep([...before, ...chosen]);
      const tracks = this.tracks(o.won); // the campaign is counted first, so what its end opens is told on this card
      host.card(overHtml(c, o, goal, unlock, host.base, { from, chosen, n }, advice, told, tracks, openedHtml(openNow()) + byDeed + choiceAfter(c.seed, o.won, host.art, host.base)));
      bindChoice($('card'), host.art, host.base);
      if (o.won && this.wall) $('card').querySelector('h1, h2')?.insertAdjacentHTML('afterend', `<figure class="abyme"><img src="${snapshot(this.picture!, this.round!)}" alt="Your campaign, on one wall"></figure>`);
      const buttons = [...$('card').querySelectorAll<HTMLElement>('[data-keep]')];
      if (buttons.length) opens();
      for (const b of buttons) b.onclick = () => {
        const id = b.dataset.keep!;
        if (chosen.includes(id)) return;
        chosen = [...chosen.slice(chosen.length < n ? 0 : 1), id];
        keep([...before, ...chosen]);
        opens();
        sounds.pick();
        for (const x of buttons) x.setAttribute('aria-pressed', String(chosen.includes(x.dataset.keep!)));
      };
      $('home').onclick = () => host.title();
      $('go').onclick = () => this.fresh(Math.floor(Math.random() * 2 ** 31), true);
    } else {
      host.card(resultHtml(c, o, painted, goal, snapshot(this.picture!, this.round!), unlock, boss, advice, told, openedHtml(openNow()) + opensHtml(tellPresets())));
      stageWall();
      host.show(c.run, 'campaign');
      $('go').onclick = () => this.shop();
    }
    $('go').focus();
  }

  /** Notes the campaign among those played, and tells what it gave on each track. */
  private tracks(won: boolean): Tracks {
    const c = this.c!, art = this.host.art, hung = gallery(), was = readBeforeStore(), theme = collection(c.collection);
    const met = c.gallery.filter((h) => h.met !== false), first = won && !c.duo && winIn(theme.id) && !!theme.tag;
    const begun = c.start ?? (c.packed ? 'custom' : 'bare');
    keepPast({ day: dayKey(new Date()), collection: theme.id, begun, rules: c.step !== null ? stepName(c.step) : difficultyOf(c.rules).name, reached: met.length, won, score: c.score, tools: [...c.run.curios] });
    const at = c.duo ? null : stepOf(c.step, c.rules), top = topStep(), opened = won && at !== null ? climb(at) : null;
    if (won && at !== null) bestAt(begun, at);
    const now = framed(), raised = was?.framed ? Object.keys(now).filter((id) => now[id]! > (was.framed![id] ?? 0)).length : 0;
    const fresh = was ? Object.keys(hung).filter((id) => !was.ids.includes(id)).length : null, mine = paintingsIn(theme.id, art);
    const picture = art[mine[0] ?? 0]!;
    return {
      points: pointsLine(progress(), was?.points ?? null), hung: met.length, fresh, freshGold: was ? Math.max(0, progress().gold - was.gold) : 0,
      all: [Object.keys(hung).length, art.length], theme: theme.tag ? { name: theme.name, n: mine.filter((i) => hung[art[i]!.id]).length, of: mine.length } : null,
      won: first ? { name: theme.name, img: this.host.base + picture.file, seal: theme.id } : null,
      ...(at !== null && at <= TOP_STEP ? { step: { at, won, opened, top, raised } } : {}),
    };
  }

  private shop(): void {
    const c = this.c!;
    if (this.friend()) return;
    sounds.cash();
    this.host.shop({
      campaign: true, title: 'Shop', rows: '', button: 'Next painting',
      next: () => {
        const i = c.nextIndex, b = c.boss(i);
        return `${routeHtml(c)}<p>Next: <b>painting ${i + 1} of ${STANDARD.length}</b>${b ? `. Boss: <b>${esc(b.name)}</b>. ${esc(b.text)}` : ''}.</p>`;
      },
      counter: () => [
        sitting(c.run, 'on each level of the next painting'),
      ],
      serve: () => c.run.buySitting(),
      gift: () => c.gift, rerollCost: () => c.rerollCost, open: (id) => c.open(id), reroll: () => { c.reroll(); }, take: (id) => c.take(id),
      changed: () => this.save(), quit: this.quit, drawn: () => this.friendButton(),
      leave: () => { c.leaveShop(); this.go(); },
    });
  }
}

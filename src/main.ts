import 'pixi.js/unsafe-eval'; // lets the page forbid code built from text
import { Application } from 'pixi.js';
import { setVolume, sounds, unlockAudio } from './audio/sounds';
import { CampaignUi, type Begin, type ShopOptions } from './campaign-ui';
import { esc, galleryHtml, looksHtml, num, payRows, shopHtml, textOf } from './cards';
import { Coach } from './coach';
import { GUIDE, READY } from './guide';
import { PACE, STANDARD, type Art } from './core/campaign';
import { booster, curio } from './core/items';
import type { Subject } from './core/marks';
import { Round, type BoardSpec, type GameEvent } from './core/round';
import { BOOSTER_SLOTS, CURIO_SLOTS, ROUNDS, Run, type Offer } from './core/run';
import * as ask from './params';
import { BEST, gallery, keepLook, LOG, PAINTINGS, store, stored, TAUGHT, wardrobe } from './store';
import { Fx } from './view/fx';
import { isLook, wear, type LookId } from './view/looks';
import { loadImage, preparePicture, type Picture } from './view/picture';
import { EYE_COLORS, TableView } from './view/table';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const fmtMult = (v: number) => (v >= 100 ? num(v) : String(Math.round(v * 10) / 10));
const base = import.meta.env.BASE_URL;
const randomSeed = () => ask.whole('seed', 0, 2 ** 31 - 1) ?? Math.floor(Math.random() * 2 ** 31);

async function main(): Promise<void> {
  const app = new Application();
  await app.init({ backgroundAlpha: 0, resizeTo: window, antialias: true, autoDensity: true, resolution: Math.min(2, devicePixelRatio), preference: 'webgl' });
  $('stage').append(app.canvas);
  const fx = new Fx($('words')), view = new TableView(app, fx);
  const art = (await (await fetch(`${base}puzzles/puzzles.json`)).json()) as Art[];

  let run = new Run(1, art.length), round: Round | null = null, info = art[0]!, runScore = 0, campaign = false;
  let playing = false, paused = false, shownScore = 0, lastSecond = 0, formulaUntil = 0, clockTime = 0;
  let coach: Coach | null = null; // set during the practice round
  const eyesOff = new Set<Subject>();

  // ---- the look, and the room it leaves for the table

  /** The table fills what the plaque, the cards and the column beside it leave free. */
  function fit(): void {
    const chain = $('chain'), low = [$('curios'), $('boosters'), ...(getComputedStyle(chain).position === 'fixed' ? [chain] : [])].map((e) => e.getBoundingClientRect().top);
    view.insets = { left: $('curios').getBoundingClientRect().left, right: innerWidth - $('boosters').getBoundingClientRect().right, top: $('plaque').getBoundingClientRect().bottom + 2, bottom: innerHeight - Math.min(...low) + 4 };
    view.resetCamera();
  }
  function dress(id: LookId): void {
    view.look = wear(id).table;
    fit();
  }
  $('links').innerHTML = Array.from({ length: 20 }, (_, i) => `<i style="--n:${i}"></i>`).join('');
  drawCards();
  const asked = ask.text('look');
  dress(isLook(asked) ? asked : wardrobe().look);
  app.renderer.on('resize', fit);
  document.fonts.addEventListener('loadingdone', fit);

  // ---- boards

  let next: Promise<{ info: Art; img: HTMLImageElement }> | null = null;
  const drawPainting = () => {
    const p = art[run.nextPicture()]!;
    return loadImage(base + p.file).then((img) => ({ info: p, img }));
  };
  /** The following painting is always loaded ahead, so a new board never waits on the network. */
  async function takeBoard(): Promise<{ board: BoardSpec; picture: Picture; info: Art }> {
    const got = await (next ?? drawPainting());
    next = drawPainting();
    const { rows, cols } = run.plan(), picture = preparePicture(got.img, rows, cols);
    return { board: { rows, cols, seed: randomSeed(), families: picture.families }, picture, info: got.info };
  }
  const sketch = () => run.boss()?.rules.sketch ?? [0.5, 0.36, 0.24][Math.min(2, Math.floor(run.index / 3))]!;
  /** The reference shows the same crop and colours as the board. */
  function showLid(i: Art, picture: Picture): void {
    info = i;
    const c = document.createElement('canvas');
    c.width = 720;
    c.height = Math.round((720 * picture.canvas.height) / picture.canvas.width);
    c.getContext('2d')!.drawImage(picture.canvas, 0, 0, c.width, c.height);
    $<HTMLImageElement>('lid').src = c.toDataURL('image/jpeg', 0.9);
    $('lid-title').textContent = `${i.title}, ${i.artist}`;
    $<HTMLImageElement>('lid').alt = `The finished painting: ${i.title}`;
  }

  let starting = false; // a double click must not start two rounds
  function once(job: () => Promise<void>): void {
    if (starting) return;
    starting = true;
    void job().finally(() => { starting = false; });
  }
  function begin(b: Begin): void {
    coach?.finish();
    coach = null;
    document.body.classList.remove('title');
    $('card').onclick = null;
    ({ round, run } = b);
    shownScore = round.score;
    lastSecond = 0;
    $('round-name').textContent = b.name;
    $('round-note').textContent = b.note;
    $('hud').classList.toggle('boss', b.boss);
    $('target').textContent = Number.isFinite(round.spec.target) ? num(round.spec.target) : '∞';
    showLid(b.info, b.picture);
    drawCards();
    drawLevels();
    closeCard();
    fit();
    view.load(round, b.picture, b.sketch);
    syncEyes();
    view.blocked = false;
    playing = true;
  }
  const startRound = (practice = false) => once(async () => {
    campaign = false;
    const plan = run.plan(), boss = run.boss(), got = await takeBoard();
    const r = new Round({ board: got.board, time: ask.whole('time', 1, 9999) ?? plan.time, target: practice ? Infinity : ask.whole('target', 1, 1e9) ?? plan.target, curios: run.curios, boss: boss?.id ?? null, memo: run.memo });
    const name = boss ? boss.name : `Round ${run.index + 1}`;
    begin({ round: r, run, info: got.info, picture: got.picture, sketch: sketch(), boss: !!boss, name: practice ? 'Practice' : name, note: practice ? 'No clock, no target' : boss ? boss.text : run.index < ROUNDS.length ? `of ${ROUNDS.length}` : 'Endless' });
    if (practice) coach = new Coach(view, r, practiceDone);
    else banner(name, boss ? boss.text : `Score ${num(r.spec.target)}. The clock starts with your first piece`, 2.2, true);
  });

  async function nextBoard(): Promise<void> {
    const r = round!, got = await takeBoard();
    if (r !== round || r.over) return;
    r.loadBoard(got.board);
    showLid(got.info, got.picture);
    view.load(r, got.picture, sketch());
    view.blocked = false;
    coach?.refresh();
    view.after(0.35, () => { if (!r.over) r.running = true; });
  }

  /** On the first move the painting flies from the canvas into its frame, which shows where to find it. */
  view.onPreviewEnd = () => {
    const lid = $<HTMLImageElement>('lid'), to = lid.getBoundingClientRect(), from = view.canvasRect;
    if (fx.reduced || !to.width) return;
    const img = lid.cloneNode() as HTMLImageElement;
    img.removeAttribute('id');
    img.alt = '';
    img.className = 'flying';
    Object.assign(img.style, { left: `${from.x}px`, top: `${from.y}px`, width: `${from.w}px`, height: `${from.h}px` });
    document.body.append(img);
    img.animate([{ opacity: 0.9 }, { transform: `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(${to.width / from.w}, ${to.height / from.h})`, opacity: 0.9 }], { duration: 380, easing: 'cubic-bezier(.5,0,.2,1)' })
      .onfinish = () => { img.remove(); replay(lid, 'landed'); };
  };
  view.onGrab = () => { if (round && !round.running && !round.over && !round.between && !view.blocked) { round.running = true; $('banner').hidden = true; } };
  view.onEvents = (events) => {
    const closing = events.some((e) => e.type === 'level' || e.type === 'end');
    for (const e of events) {
      if (e.type === 'slam') {
        formula(e.chips, e.mult, e.pot ? `pot ${num(e.pot)} banked` : `${e.pieces.length} ${e.pieces.length === 1 ? 'piece' : 'pieces'}`);
        for (const id of e.curios) replay(document.querySelector(`#curios [data-id="${id}"]`), 'fire');
      } else if (e.type === 'join') { replay($('chips'), 'pop'); replay($('mult'), 'pop'); }
      else if (e.type === 'mistake') { if (!e.forgiven) replay($('flash'), 'on'); }
      else if (e.type === 'target') {
        if (campaign && closing) continue; // told with the level
        sounds.target();
        if (campaign) banner('Goal reached!', 'Finish the painting for gold', 1.4, true);
        else { $('cash').hidden = false; banner('Target beaten!', 'Keep going for coins, or cash in', 1.4, true); }
      }
      else if (e.type === 'painting') finishPainting(e);
      else if (e.type === 'level') camp.onLevel(e);
      else if (e.type === 'end') { if (campaign) camp.onEnd(); else endRound(e.won); }
    }
    coach?.see(events);
  };

  function finishPainting(e: Extract<GameEvent, { type: 'painting' }>): void {
    const r = round!;
    r.running = false; // no clock while the painting is admired
    view.blocked = true;
    view.after(0.75, () => {
      sounds.complete();
      view.reveal();
      banner(e.flawless ? 'Flawless!' : 'Finished!', `+${num(e.bonus)}\n${info.title}\n${info.artist}`, 1.4);
    });
    view.after(2.2, () => { if (!r.over) void nextBoard(); });
  }

  /** Nothing can be moved any more. */
  function stop(): void {
    playing = false;
    paused = false;
    view.blocked = true;
    view.release();
    $('cash').hidden = true;
  }
  function endRound(won: boolean): void {
    const r = round!;
    stop();
    runScore += r.score;
    store(LOG, [...stored<object[]>(LOG, []).slice(-199), { round: run.index + 1, won, score: r.score, target: r.spec.target, secondsLeft: Math.round(r.clock), slams: r.slams, mistakes: r.mistakes, paintings: r.paintings, bestCombo: r.bestCombo, bestSlam: r.bestSlam, curios: [...run.curios] }]);
    if (!won) { sounds.lose(); banner('Time!', '', 1); }
    const wait = r.complete ? 2.3 : 1.1;
    view.after(wait, () => (won ? (run.index === ROUNDS.length - 1 ? victory(r) : arcadeShop(r)) : defeat(r)));
  }

  // ---- heads-up display

  let bannerTimer = 0;
  function banner(text: string, note: string, seconds: number, aside = false): void {
    const b = $('banner');
    b.hidden = true;
    b.classList.toggle('aside', aside); // during play, stays off the canvas
    b.textContent = text;
    if (note) b.append(Object.assign(document.createElement('small'), { textContent: note }));
    void b.offsetWidth; // restart the animation
    b.hidden = false;
    clearTimeout(bannerTimer);
    bannerTimer = window.setTimeout(() => { b.hidden = true; }, seconds * 1000);
  }
  function replay(el: Element | null, cls: string): void {
    if (!el) return;
    el.classList.remove(cls);
    void (el as HTMLElement).offsetWidth;
    el.classList.add(cls);
  }
  function formula(chips: number, mult: number, note: string): void {
    $('chips').textContent = num(chips);
    $('mult').textContent = fmtMult(mult);
    $('formula-note').textContent = note;
    replay($('chips'), 'pop');
    replay($('mult'), 'pop');
    formulaUntil = clockTime + 0.9;
  }
  function setText(id: string, text: string): void { const el = $(id); if (el.textContent !== text) el.textContent = text; }

  let shownLinks = '', shownHeat = -1;
  function hud(dt: number): void {
    const r = round;
    if (!r) return;
    shownScore = Math.abs(r.score - shownScore) < 1 ? r.score : shownScore + (r.score - shownScore) * (1 - Math.exp(-dt * 9));
    setText('score', num(shownScore));
    $('progress').style.transform = `scaleX(${Math.min(1, shownScore / r.spec.target)})`;
    if (clockTime >= formulaUntil) {
      setText('chips', num(r.pot));
      setText('mult', fmtMult(r.mult));
      setText('formula-note', r.pot ? 'pot × mult: slam to bank it' : 'pot × mult');
    }
    setText('clock', coach ? '∞' : r.frozen > 0 ? `❄ ${r.frozen.toFixed(1)}` : r.clock < 10 ? r.clock.toFixed(1) : String(Math.ceil(r.clock)));
    $('clock-box').classList.toggle('low', r.running && r.clock < 10 && r.frozen <= 0);
    $('clock-box').classList.toggle('ice', r.frozen > 0);
    const sec = Math.ceil(r.clock);
    if (sec !== lastSecond) {
      if (r.running && sec <= 10 && r.frozen <= 0) sounds.clock();
      $('clock-box').style.setProperty('--left', String(Math.min(1, sec / ((r.spec.levels?.[r.level]?.time ?? r.spec.time) + r.mods.time))));
    }
    lastSecond = sec;
    setText('combo', String(r.combo));
    const links = `${r.combo},${r.cap}`;
    if (links !== shownLinks) {
      shownLinks = links;
      $('links').classList.toggle('capped', r.cap < 20);
      [...$('links').children].forEach((e, i) => { e.className = `${i < r.combo ? 'on' : ''} ${i >= r.cap ? 'over' : ''}`; });
    }
    $('heat').style.transform = `scaleX(${r.heat})`;
    setText('coins', String(run.coins));
    const heat = playing ? Math.round(Math.min(1, r.combo / 12) * 10) / 10 : 0;
    if (heat !== shownHeat) { shownHeat = heat; $('glow').style.setProperty('--heat', String(heat)); }
  }
  /** Which level is in play, and the scores that keep pace. */
  function drawLevels(): void {
    const n = round?.spec.levels?.length ?? 0;
    $('levels').hidden = !n;
    $('levels').innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i < round!.level ? 'past' : i === round!.level ? 'now' : ''}"></i>`).join('');
    $('levels').title = n ? `Level ${round!.level + 1} of ${n}` : '';
    for (const u of document.querySelectorAll('#plaque u')) u.remove();
    if (n) for (const p of PACE) $('progress').insertAdjacentHTML('afterend', `<u style="left:${p * 100}%"></u>`);
  }

  function drawCards(): void {
    $('curios').innerHTML = Array.from({ length: CURIO_SLOTS }, (_, i) => {
      const c = run.curios[i] ? curio(run.curios[i]!) : null;
      if (!c) return '<div class="chip empty" title="Room for a curio"></div>';
      const body = `<span class="icon">${c.icon}</span>${esc(c.name)}<span class="tip">${textOf(c, campaign)}${c.eye ? ' (E)' : ''}</span>`;
      return c.eye ? `<button class="chip eye" data-id="${c.id}" data-eye="${c.eye}" aria-pressed="${!eyesOff.has(c.eye)}" style="--eye:#${EYE_COLORS[c.eye].toString(16)}">${body}</button>` : `<div class="chip" tabindex="0" data-id="${c.id}">${body}</div>`;
    }).join('');
    $('boosters').innerHTML = Array.from({ length: BOOSTER_SLOTS }, (_, i) => {
      const b = run.boosters[i] ? booster(run.boosters[i]!) : null;
      return b ? `<button class="chip" data-slot="${i}"><span class="icon">${b.icon}</span>${esc(b.name)} <kbd>${i + 1}</kbd><span class="tip">${esc(b.text)}</span></button>` : '<div class="chip empty" title="Room for a booster"></div>';
    }).join('');
  }
  const ownedEyes = () => run.curios.flatMap((id) => curio(id).eye ?? []);
  function syncEyes(): void { if (round) view.setEyes(ownedEyes().filter((s) => !eyesOff.has(s))); }
  function flipEyes(list: Subject[]): void {
    if (!list.length) return;
    const off = list.some((s) => !eyesOff.has(s));
    for (const s of list) if (off) eyesOff.add(s); else eyesOff.delete(s);
    drawCards();
    syncEyes();
  }
  $('curios').onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-eye]');
    if (b) flipEyes([b.dataset.eye as Subject]);
  };
  function useBooster(i: number): void {
    const id = run.boosters[i];
    if (!id || !round || !playing || paused || view.blocked) return;
    unlockAudio();
    run.boosters.splice(i, 1); // before the effect, since it may end the round
    if (view.apply(() => round!.use(id))) sounds.boost();
    else { run.boosters.splice(i, 0, id); sounds.deny(); }
    drawCards();
  }
  $('boosters').onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-slot]');
    if (b) { useBooster(+b.dataset.slot!); (document.activeElement as HTMLElement | null)?.blur(); }
  };
  function cashIn(): void {
    if (round && playing && !paused && !view.blocked) for (const e of round.cashIn()) if (e.type === 'end') endRound(e.won);
  }
  $('cash').onclick = cashIn;

  // ---- title, shop, results

  function card(html: string, solid = false): void {
    $('card').innerHTML = html;
    $('card').onclick = null;
    $('overlay').classList.toggle('solid', solid);
    $('overlay').hidden = false;
    const c = $('card');
    c.scrollTop = 0;
    c.style.animation = 'none';
    void c.offsetWidth;
    c.style.animation = '';
  }
  function closeCard(): void { $('overlay').hidden = true; }

  const camp = new CampaignUi({
    view, art, base, card, banner, begin, stop, shop, drawLevels, title, once,
    show: (r) => { campaign = true; run = r; drawCards(); fit(); },
  });

  let afterPractice = newRun;
  function practice(then: () => void): void {
    if (starting) return;
    afterPractice = then;
    unlockAudio();
    run = new Run(Math.floor(Math.random() * 2 ** 31), art.length);
    run.boosters = [];
    const first = art.find((p) => p.id === 'water-pitcher') ?? art[0]!; // easy to read: every piece looks different
    next = loadImage(base + first.file).then((img) => ({ info: first, img }));
    startRound(true);
  }
  function practiceDone(): void {
    const r = round!;
    r.over = true;
    stop();
    store(TAUGHT, true);
    view.after(1.5, () => {
      card(READY);
      if (afterPractice !== newRun) $('go').textContent = 'Start the campaign';
      $('go').onclick = () => afterPractice();
      $('go').focus();
    });
  }
  $('skip').onclick = () => {
    if (starting || !round) return;
    round.over = true;
    stop();
    coach?.finish();
    coach = null;
    store(TAUGHT, true);
    afterPractice();
  };
  /** Play teaches anyone who has never played here. */
  function taught(then: () => void): void { if (stored(TAUGHT, false) || stored<object[]>(LOG, []).length) then(); else practice(then); }

  function newRun(): void {
    if (starting) return;
    unlockAudio();
    run = new Run(randomSeed(), art.length);
    run.index = (ask.whole('round', 1, 99) ?? 1) - 1;
    run.curios = ask.curiosAsked(CURIO_SLOTS) ?? run.curios;
    run.boosters = ask.boostersAsked(BOOSTER_SLOTS) ?? run.boosters;
    runScore = 0;
    next = null;
    startRound();
  }
  const newCampaign = (): void => { unlockAudio(); camp.fresh(randomSeed()); };
  function title(): void {
    const best = stored(BEST, 0), save = camp.saved();
    stop();
    if (round) round.over = true;
    coach?.finish();
    coach = null;
    document.body.classList.add('title');
    $('banner').hidden = true;
    const fan = ['sunflowers', 'great-wave', 'water-pitcher', 'toledo', 'irises'].map((id, i) => `<img src="${base}puzzles/${id}.jpg" alt="" style="--i:${i - 2}">`).join('');
    card(`<h1>Interlock</h1><p>Old masters, fast hands. Rebuild paintings against the clock.</p><div class="fan">${fan}</div>
      <div class="row">${save ? `<button class="big-btn" id="campaign">Continue, painting ${save.index + 1} of ${STANDARD.length}</button><button class="quiet" id="fresh">New campaign</button>` : '<button class="big-btn" id="campaign">Campaign</button>'}</div>
      <div class="row"><button class="quiet" id="go">Arcade</button><button class="quiet" id="learn">Tutorial</button><button class="quiet" data-guide>Guide</button><button class="quiet" id="hall">Gallery</button><button class="quiet" id="looks">Looks</button></div>
      <p class="phone">Interlock is made for a mouse. It plays best on a computer.</p>
      ${best ? `<p>Best arcade run: ${num(best)}</p>` : ''}
      <p class="foot"><button class="link" id="log">Copy my log</button> <a href="./licenses.txt" target="_blank" rel="noopener">Credits</a></p>`);
    $('log').onclick = async () => {
      const log = JSON.stringify({ arcade: stored(LOG, []), campaign: stored(PAINTINGS, []) });
      $('log').textContent = await navigator.clipboard.writeText(log).then(() => 'Copied. Paste it in a message', () => 'This browser blocked copying');
    };
    $('campaign').onclick = save ? () => { unlockAudio(); camp.resume(); } : () => taught(newCampaign);
    if (save) $('fresh').onclick = () => { if ($('fresh').dataset.sure) newCampaign(); else { $('fresh').dataset.sure = '1'; $('fresh').textContent = 'Give up the saved one?'; } };
    $('go').onclick = () => taught(newRun);
    $('learn').onclick = () => practice(newRun);
    $('hall').onclick = () => { card(galleryHtml(art, gallery(), base)); $('home').onclick = title; };
    $('looks').onclick = looks;
    $('campaign').focus();
  }
  function looks(): void {
    card(looksHtml(wardrobe().bosses, document.body.dataset.look as LookId));
    $('home').onclick = title;
  }
  $('card').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-wear]');
    if (!b) return;
    const id = b.dataset.wear as LookId;
    keepLook(id);
    dress(id);
    sounds.special();
    if (b.classList.contains('lookcard')) for (const x of $('card').querySelectorAll<HTMLElement>('.lookcard')) x.setAttribute('aria-pressed', String(x === b));
    else { b.textContent = 'On!'; (b as HTMLButtonElement).disabled = true; }
  });

  function shop(o: ShopOptions): void {
    let first = true;
    const draw = () => {
      const html = shopHtml(run, { title: o.title, rows: o.rows, next: o.next(), button: o.button, rerollCost: o.rerollCost(), gift: o.gift(), campaign: o.campaign });
      if (first) { card(html); $('card').onclick = pick; } else $('card').innerHTML = html;
      first = false;
      $('reroll').onclick = () => { o.reroll(); sounds.pick(); o.changed?.(); draw(); };
      $('go').onclick = () => { if (!starting) o.leave(); };
      if (o.quit) $('quit').onclick = o.quit;
      drawCards();
    };
    const pick = (e: MouseEvent) => {
      const t = e.target as HTMLElement, get = (k: string) => t.closest<HTMLElement>(`[data-${k}]`)?.dataset[k];
      const buy = get('buy'), sell = get('sell'), move = get('move'), take = get('take');
      if (buy) { if (!run.buy(run.offers[+buy] as Offer)) return; sounds.cash(); }
      else if (take) { if (!o.take?.(take)) return; sounds.special(); }
      else if (sell) { const [k, i] = sell.split(','); run.sell(k as 'curio' | 'booster', +i!); sounds.pick(); }
      else if (move) { const [i, by] = move.split(','); run.moveCurio(+i!, +by!); sounds.pick(); }
      else return;
      o.changed?.();
      draw();
    };
    draw();
  }
  function arcadeShop(r: Round): void {
    const pay = run.payout(r);
    run.coins += pay.total;
    run.openShop();
    sounds.cash();
    const boss = run.boss(run.index + 1), plan = run.plan(run.index + 1);
    shop({
      campaign: false, title: 'Shop', button: 'Next round',
      rows: payRows([['Round won', pay.base], ['Time left', pay.time], ['Paintings finished', pay.paintings], ['No mistakes', pay.flawless]]),
      next: () => `Next: <b>${boss ? `${boss.name}. ${boss.text}` : `Round ${run.index + 2}`}</b>. Target ${num(plan.target)}, ${plan.rows * plan.cols} pieces, ${plan.time}s`,
      gift: () => [], rerollCost: () => run.rerollCost, reroll: () => { run.reroll(); },
      leave: () => { run.index++; startRound(); },
    });
  }

  function saveBest(): string {
    const best = stored(BEST, 0);
    if (runScore <= best) return `Best run: ${num(best)}`;
    store(BEST, runScore);
    return 'New best run!';
  }
  function defeat(r: Round): void {
    card(`<h2>${num(r.spec.target - r.score)} short</h2><p>${esc($('round-name').textContent ?? '')}: ${num(r.score)} of ${num(r.spec.target)}</p>
      <p>Best slam ${num(r.bestSlam)} · Longest chain ${r.bestCombo} · Mistakes ${r.mistakes}</p><p>Run total ${num(runScore)}. ${saveBest()}</p>
      <div class="row"><button class="quiet" id="home">Title</button><button class="big-btn" id="go">Go again <kbd>Enter</kbd></button></div>`);
    $('go').onclick = newRun;
    $('home').onclick = title;
    $('go').focus();
  }
  function victory(r: Round): void {
    sounds.target();
    card(`<h2>The gallery is complete!</h2><p>Run total ${num(runScore)}. ${saveBest()}</p><p>Best slam ${num(r.bestSlam)} · Longest chain ${r.bestCombo}</p>
      <div class="row"><button class="quiet" id="home">Title</button><button class="quiet" id="more">Keep going (endless)</button><button class="big-btn" id="go">New run</button></div>`);
    $('go').onclick = newRun;
    $('home').onclick = title;
    $('more').onclick = () => arcadeShop(r);
  }

  // ---- settings and keys

  const toggle = (id: string, on: boolean, apply: (v: boolean) => void) => {
    const b = $<HTMLButtonElement>(id), show = () => { b.setAttribute('aria-pressed', String(on)); apply(on); };
    b.onclick = () => { on = !on; show(); b.blur(); };
    show();
  };
  toggle('sound', true, (v) => setVolume(v ? 0.6 : 0));
  toggle('motion', matchMedia('(prefers-reduced-motion: reduce)').matches, (v) => { fx.reduced = v; document.body.classList.toggle('calm', v); });
  function pause(): void {
    if (!playing || paused) return;
    paused = true;
    view.release();
    card(`<h2>Paused</h2><div class="row"><button class="quiet" id="quit">${campaign ? 'Save and quit' : 'Quit'}</button><button class="quiet" data-guide>Guide</button><button class="big-btn" id="go">Resume</button></div>${campaign ? '<p>A level you leave starts again from its beginning.</p>' : ''}`, true); // opaque, so pausing gives no free look
    $('go').onclick = resume;
    $('quit').onclick = campaign ? camp.quit : title;
    $('go').focus();
  }
  function resume(): void { paused = false; closeCard(); }
  $('pause').onclick = () => { $('pause').blur(); pause(); };
  // The guide stops the clock, and hides the table so that reading gives no free look.
  const guide = $<HTMLDialogElement>('guide');
  guide.innerHTML = GUIDE;
  let guideStopped = false;
  function openGuide(): void {
    if (starting || guide.open) return;
    guideStopped = playing && !paused;
    if (guideStopped) { paused = true; view.release(); }
    guide.showModal();
    guide.scrollTop = 0;
  }
  guide.addEventListener('close', () => { if (guideStopped) paused = false; guideStopped = false; });
  guide.onclick = (e) => { if ((e.target as HTMLElement).closest('[data-close]')) guide.close(); };
  $('help').onclick = () => { $('help').blur(); openGuide(); };
  $('card').addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('[data-guide]')) openGuide(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.key === 'g' || e.key === 'G') { if (guide.open) guide.close(); else openGuide(); return; }
    if (guide.open) return; // Escape closes it by itself
    if (e.key === 'Escape' || e.key === 'p') { if (paused) resume(); else pause(); }
    else if (e.key >= '1' && e.key <= '3') useBooster(+e.key - 1);
    else if (e.key === 'e' || e.key === 'E') flipEyes(ownedEyes());
    else if (e.key === ' ' && !$('cash').hidden && $('overlay').hidden) { e.preventDefault(); cashIn(); }
  });

  app.ticker.add((t) => {
    const dt = t.deltaMS / 1000;
    clockTime += dt;
    if (!paused) {
      if (round && playing) { const events = (coach && (round.clock = 60), round.tick(dt)); if (events.length) view.onEvents(events); }
      view.update(dt);
    }
    hud(dt);
  });

  title();
  Object.assign(window, { __game: { view, camp, get round() { return round; }, get run() { return run; } } });
  if (ask.text('auto') === 'campaign') newCampaign();
  else if (ask.has('auto')) newRun();
}

void main();

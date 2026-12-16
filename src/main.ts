import 'pixi.js/unsafe-eval'; // lets the page forbid code built from text
import { Application, UPDATE_PRIORITY } from 'pixi.js';
import { music, onTrack, trackLine, trackNow } from './audio/music';
import { sounds, unlockAudio } from './audio/sounds';
import { CampaignUi, sitting, type Begin, type Host, type Mode, type ShopOptions } from './campaign-ui';
import { adviceFor, arcadeIntroHtml, picksHtml, bookHtml, esc, galleryHtml, hangHtml, askHtml, tallyHtml, furnishHtml, crateHtml, labelHtml, lettersHtml, plaqueHtml, boardHtml, looksHtml, nextStepsHtml, num, patchesHtml, plural, routeHtml, shopHtml, textOf, tipHtml, type Service } from './cards';
import { difficultyOf, stepName } from './core/difficulty';
import { budget } from './core/paintbox';
import { nearestPreset } from './core/progress';
import { ACT_BOSS, ACT_STRENGTH, PARTS, Tutor } from './tutorial';
import { tour, type Stop } from './tour';
import { CustomUi } from './custom-ui';
import { DuoUi } from './duo-ui';
import { bindKeys, keysHtml } from './keys';
import { fromQuery } from './core/custom';
import { settling } from './levels';
import { sortable } from './drag';
import { phone, say, short, touch, watch } from './device';
import { pips, tile } from './icons';
import { bindGuide, CROSS, guideHtml, readyHtml, turnTo, type Page } from './guide';
import { ACT_ENDS, STANDARD, START_BOOSTERS, type Art } from './core/campaign';
import { dayKey, dayNumber } from './core/daily';
import { booster, bossOf, curio, gentle, veilKind, type BossRules, type Eye, type ShelfId } from './core/items';
import { briefText, Round, type BoardSpec, type GameEvent, type Parts } from './core/round';
import { BOOSTER_SLOTS, CURIO_SLOTS, Run, type Offer, type Pick } from './core/run';
import * as ask from './params';
import { VERSION } from './patches';
import { markSeen, rulesHtml } from './lessons';
import { bindSettings, readSettings, settingsHtml, startSettings } from './settings';
import { quality, resolutionFor } from './view/quality';
import { startPad } from './pad';
import { ARCADE_SKIP, BEST, FURTHEST, canPack, framed, ladderClimbed, topStep, dailyLog, firstTip, gallery, keepLook, keepMine, keptOpen, LOG, openPresets, paintbox, pastCampaigns, playRecord, progress, restoreState, keepRestore, letters, keepLetters, letterFacts, salon as salonWall, keepSalon, doorsReady, hourDone, donations, built as builtRooms, build as buildRoom, levels as roomLevels, upgrade as upgradeRoom, decor as boughtDecor, buyDecor, crateArt, openCrate, talkSettings, keepTalk, store, stored, TAUGHT, twists, wardrobe, wonIn } from './store';
import { gain as gainRestore, doneOf, isRestored, share as restoreShare, workOf, TREATMENTS } from './core/restore';
import { seeded } from './core/retouch';
import { choices } from './museum/visitors';
import { levelFor } from './museum/talk';
import { openTalk } from './museum/talkui';
import { answer as answerLetter, arrived as arrivedLetters, open as openLetter, sealed, see, waiting, welcome } from './core/letters';
import { RestorationUi } from './restore-ui';
import { Museum } from './museum/ui';
import { besides, pair, levelOf } from './museum/world';
import { collection } from './core/collections';
import { Fx } from './view/fx';
import { FRAME_ORDER, FRAMES, isLook, LOOKS, paletteFrom, unlocked, wear, type Mine, type Worn } from './view/looks';
import { loadImage, overpainted, preparePicture, type Picture } from './view/picture';
import { earlierCount, overpaints } from './core/earlier';
import { EYE_COLORS, TableView } from './view/table';
import { startCursor } from './view/cursor';
import { startLessonPager } from './lesson-pager';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const EXPLAINED = 'interlock.explained', EXPLAIN_FOR = 3;
/** Coins to try the shop with, in the tutorial. */
const TUTOR_COINS = 10;
const fmtMult = (v: number) => (v >= 100 ? num(v) : String(Math.round(v * 10) / 10));
const base = import.meta.env.BASE_URL;
const randomSeed = () => ask.whole('seed', 0, 2 ** 31 - 1) ?? Math.floor(Math.random() * 2 ** 31);

async function main(): Promise<void> {
  const app = new Application();
  // Light graphics draw without smooth edges; that is chosen here, so a change to it waits for a reload.
  await app.init({ backgroundAlpha: 0, resizeTo: window, antialias: readSettings().graphics !== 'light', autoDensity: true, resolution: Math.min(2, devicePixelRatio), preference: 'webgl' });
  $('stage').append(app.canvas);
  const fx = new Fx($('words')), view = new TableView(app, fx);
  const art = (await (await fetch(`${base}puzzles/puzzles.json`)).json()) as Art[];

  let run = new Run(1, art.length), round: Round | null = null, info = art[0]!, runScore = 0, mode: Mode = 'arcade';
  let playing = false, paused = false, shownScore = 0, lastSecond = 0, formulaUntil = 0, clockTime = 0;
  let restoration = restoreState();
  /** How the last brief ended, shown in its card for a moment. */
  let briefEnd: { html: string; cls: string; until: number } | null = null, shownBrief = '';
  let explaining = false, lastParts: { parts: Parts; size: number; gained: number } | null = null, breakdownTimer = 0;
  let clockless = false, noteOf = () => '', aimOf = () => '', rulesOf = () => '';
  let tutor: Tutor | null = null; // set during the tutorial's paintings
  const eyesOff = new Set<Eye>();

  // ---- the look, and the room it leaves for the table

  /** The table fills what the plaque, the cards and the column beside it leave free. */
  function fit(): void {
    placeCoach();
    if (phone()) {
      const box = (id: string) => $(id).getBoundingClientRect(), bar = Math.max(box('reference').bottom, box('clock-box').bottom, box('plate').bottom), bottom = Math.min(box('chain').top, box('ticket').top);
      document.body.style.setProperty('--bar', `${Math.round(bar)}px`);
      document.body.style.setProperty('--low', `${Math.round(innerHeight - bottom)}px`);
      const top = bar + (document.body.classList.contains('briefs') ? $('brief').offsetHeight + 4 : 0);
      view.insets = { left: 0, right: 0, top, bottom: innerHeight - bottom };
      view.resetCamera();
      return;
    }
    const chain = $('chain'), low = [...(tutor ? [$('coach')] : [$('curios'), $('boosters')]), ...(getComputedStyle(chain).position === 'fixed' ? [chain] : [])].map((e) => e.getBoundingClientRect().top);
    const under = $('plaque').getBoundingClientRect().bottom;
    document.body.style.setProperty('--under', `${Math.round(under + 6)}px`);
    view.insets = { left: $('curios').getBoundingClientRect().left, right: innerWidth - $('boosters').getBoundingClientRect().right, top: document.body.classList.contains('briefs') ? under + 8 + $('brief').offsetHeight : under + 2, bottom: innerHeight - Math.min(...low) + 4 };
    view.resetCamera();
  }
  /** In the tutorial's last painting the tools and supplies are shown: the steps sit above them. */
  function placeCoach(): void {
    const c = $('coach');
    c.style.bottom = '';
    if (tutor?.part !== 2 || phone()) return; // on a phone they have rows of their own
    const tops = [$('curios'), $('boosters')].filter((e) => e.childElementCount).map((e) => e.getBoundingClientRect().top);
    if (tops.length) c.style.bottom = `${Math.round(innerHeight - Math.min(...tops) + 2)}px`;
  }
  function dress(id: Worn): void {
    view.look = wear(id, wardrobe().mine);
    fit();
  }
  $('links').innerHTML = Array.from({ length: 20 }, (_, i) => `<i style="--n:${i}"></i>`).join('');
  drawCards();
  const asked = ask.text('look');
  dress(isLook(asked) || asked === 'mine' ? asked : wardrobe().look);
  watch(() => { view.shape(phone(), short()); fit(); });
  view.shape(phone(), short());
  fit();
  app.renderer.on('resize', fit);
  app.renderer.on('resize', squeeze);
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
    const { rows, cols } = tutorSize ?? run.plan(), picture = preparePicture(got.img, rows, cols);
    return { board: { rows, cols, seed: randomSeed(), looks: picture.looks, ...(mode === 'arcade' ? { cut: run.cut() } : {}) }, picture, info: got.info };
  }
  const sketch = () => [0.5, 0.36, 0.24][Math.min(2, Math.floor(run.index / 3))]!;
  /** The reference shows the same crop and colours as the board. */
  function showLid(i: Art, picture: Picture, rules: BossRules = {}): void {
    info = i;
    const c = document.createElement('canvas'), w = 720, g = c.getContext('2d')!;
    c.width = w;
    c.height = Math.round((w * picture.canvas.height) / picture.canvas.width);
    const kind = veilKind(rules, round?.board.seed ?? 0);
    if (kind === 'planes') { // a boss breaks it into blocks of colour, about two to a piece's width; gently, smaller ones
      const small = document.createElement('canvas'), across = Math.max(6, Math.round(((round?.board.cols ?? 6) * 2) / (rules.strength ?? 1)));
      small.width = across;
      small.height = Math.max(4, Math.round((across * c.height) / w));
      small.getContext('2d')!.drawImage(picture.canvas, 0, 0, small.width, small.height);
      g.imageSmoothingEnabled = false;
      g.drawImage(small, 0, 0, w, c.height);
    } else g.drawImage(picture.canvas, 0, 0, w, c.height);
    $('lid').classList.toggle('fog', kind === 'fog');
    $('lid').style.setProperty('--fog', String(rules.strength ?? 1));
    $<HTMLImageElement>('lid').src = c.toDataURL('image/jpeg', 0.9);
    $('lid-title').textContent = `${i.title}, ${i.artist}`;
    $<HTMLImageElement>('lid').alt = `The finished painting: ${i.title}`;
  }

  // What plays: under the painting, and in the pause card.
  onTrack(() => {
    const t = trackNow(), el = $('track');
    el.textContent = trackLine(t);
    el.title = t ? `${t.composer}: ${t.title}${t.performer ? `, played by ${t.performer}` : ''}` : '';
  });

  let starting = false; // a double click must not start two rounds
  function once(job: () => Promise<void>): void {
    if (starting) return;
    starting = true;
    void job().finally(() => { starting = false; });
  }
  function begin(b: Begin): void {
    tutor?.finish();
    tutor = null;
    document.body.classList.remove('title');
    museum.close(); // a round begun from anywhere (the guide's Try it, a link) leaves the museum
    $('card').onclick = null;
    ({ round, run } = b);
    shownScore = round.score;
    lastSecond = 0;
    $('round-name').textContent = b.name;
    noteOf = b.note;
    aimOf = b.aim;
    rulesOf = b.rules ?? (() => '');
    $('plate').classList.toggle('has-rules', !!rulesOf());
    clockless = !!b.clockless;
    $('hud').classList.toggle('boss', b.boss);
    $('target').textContent = Number.isFinite(round.spec.target) ? num(round.spec.target) : 'None';
    // Pentimento: the reference and the underdrawing show an earlier version in places; the pieces stay as the painting is.
    const before = round.rules.earlier ? overpainted(b.picture, round.board.cols, overpaints(round.layout.cells, round.board.rows, round.board.cols, earlierCount(round.rules.strength), round.board.seed, round.board.looks)) : null;
    showLid(b.info, before ? { ...b.picture, canvas: before.canvas } : b.picture, round.rules);
    // The tutorial and the first few paintings explain each score; later, a tap on the ticket does.
    explaining = mode === 'practice' || stored<number>(EXPLAINED, 0) < EXPLAIN_FOR;
    if (explaining && mode !== 'practice') store(EXPLAINED, stored<number>(EXPLAINED, 0) + 1);
    lastParts = null;
    briefEnd = null;
    shownBrief = '';
    // A painting with briefs keeps room for their card under the score.
    document.body.classList.toggle('briefs', !!round.spec.briefs);
    hideBreakdown();
    drawCards();
    drawLevels();
    closeCard();
    hideTip();
    fit();
    view.load(round, before ? { ...b.picture, sketch: before.sketch } : b.picture, b.sketch);
    syncEyes();
    view.blocked = false;
    playing = true;
    updateRestoreStrip();
    music.play(b.info.music ?? b.info.id);
    if (round.help > 1 && round.active.size > 0) view.after(1.2, () => tip('twins', 'Some pieces <b>look alike</b>. Hold one and their places are outlined; a drop on the wrong one of them costs nothing.'));
    const r0 = round;
    if (r0.forgeries) view.after(1.6, () => tip('forgeries', 'Some pieces are <b>fakes</b>, a little off in colour. They never join. Drop one in the <b>bin for fakes</b> for paint and time; placing one is a mistake.'));
    else if (r0.sleeping.length) view.after(1.6, () => tip('living', 'While you hold a piece, parts of the painting show a coloured outline. Finish one and it <b>comes alive</b>, helping you for the rest of the level.'));
    else if (r0.commission.size) view.after(1.6, () => tip('commission', 'While you hold a piece, the <b>commission</b> shows a gold outline. Place all of it with no mistakes and nothing grey for the patron’s prize.'));
    if (ownedEyes().length) view.after(3, () => tip('eyes', `An <b>Eye</b> lights up pieces and the places they go. ${say('Press <kbd>E</kbd>', 'Tap it')} to turn it off and on.`));
  }
  const startRound = () => once(async () => {
    mode = 'arcade';
    const plan = run.plan(), got = await takeBoard();
    const r = new Round({ board: got.board, time: ask.whole('time', 1, 9999) ?? plan.time + run.extra, target: ask.whole('target', 1, 1e9) ?? plan.target, curios: run.curios, polish: run.polish, boss: null, memo: run.memo });
    run.extra = 0;
    const name = `Round ${run.index + 1}`;
    begin({
      round: r, run, info: got.info, picture: got.picture, sketch: sketch(), boss: false, name,
      note: () => `${plan.rows * plan.cols} pieces`,
      rules: () => '',
      aim: () => (`<p><b>Round ${run.index + 1}.</b> ${num(r.score)} of ${num(r.spec.target)} points so far. ${r.targetHit ? 'The round is won: finish the painting for its bonus, or sign it.' : 'Run out of time or finish the painting short of the goal, and the run ends.'}</p>`),
    });
    banner(name, `Reach ${num(r.spec.target)} in this painting\nThe clock starts with your first piece`, 2.4, true);
  });

  async function nextBoard(): Promise<void> {
    const r = round!, got = await takeBoard();
    if (r !== round || r.over) return;
    r.loadBoard(got.board);
    showLid(got.info, got.picture);
    view.load(r, got.picture, sketch());
    view.blocked = false;
    tutor?.fresh();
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
  $('ticket').onclick = () => { if (!lastParts) return; if ($('breakdown').hidden) showBreakdown(lastParts); else hideBreakdown(); };
  view.onGrab = () => { if (view.duo) return; if (round && !round.running && !round.over && !round.between && !view.blocked) { round.running = true; $('banner').hidden = true; } };
  view.onEvents = (events) => {
    const closing = events.some((e) => e.type === 'level' || e.type === 'end');
    for (const e of events) {
      if (e.type === 'slam') {
        if (mode === 'campaign' || mode === 'arcade' || mode === 'custom' || mode === 'duo') {
          const previous = restoration, before = restoration.ready;
          restoration = gainRestore(restoration, e.pieces.length);
          if (restoration !== previous) keepRestore(restoration);
          if (restoration.ready !== before) {
            sounds.glint();
            const strip = document.getElementById('restore-strip');
            strip?.classList.remove('glint'); void strip?.offsetWidth; strip?.classList.add('glint');
            if (firstTip('restore-ready')) tip('restore-ready', 'A <b>restoration step</b> is ready. Spend it at the bench in the museum’s cellar.');
          }
          updateRestoreStrip();
        }
        formula(e.chips, e.mult, e.pot ? `palette ${num(e.pot)} used` : `${e.pieces.length} ${e.pieces.length === 1 ? 'piece' : 'pieces'}`);
        lastParts = { parts: e.parts, size: e.size, gained: e.gained };
        // On a phone it would cover the tools and supplies: there it opens only when the score is tapped.
        if (explaining && !document.body.classList.contains('phone')) showBreakdown(lastParts);
        for (const id of e.curios) replay(document.querySelector(`#curios [data-id="${id}"]`), 'fire');
      } else if (e.type === 'join') { replay($('chips'), 'pop'); replay($('mult'), 'pop'); }
      else if (e.type === 'mistake') {
        if (e.forgery) { replay($('flash'), 'on'); tip('forgery', 'That was a <b>fake</b>: it is marked now. Drop it in the <b>bin for fakes</b>.'); }
        else if (!e.forgiven) { replay($('flash'), 'on'); tip('mistake', 'A wrong place costs the palette, half the flow and time. <b>Not sure? Drop it on clear table</b>, which is free.'); }
      } else if (e.type === 'unmasked' || e.type === 'alive') { replay($('chips'), 'pop'); }
      else if (e.type === 'special') tip('special', 'A <b>bonus piece</b>! Place the piece with the mark to set it off.');
      else if (e.type === 'target') {
        if (mode !== 'arcade' && closing) continue; // told with the level, or as it completes itself
        sounds.target();
        if (mode === 'arcade') { $('cash').hidden = false; banner('Goal reached!', 'Finish the painting for its bonus, or sign it', 1.4, true); } else banner('Goal reached!', 'Keep going for a better score', 1.4, true);
      }
      else if (e.type === 'painting') finishPainting(e);
      else if (e.type === 'settled') settling(host, e);
      else if (e.type === 'level') { if (mode === 'duo') duo.onLevel(e); else (mode === 'custom' ? own : camp).onLevel(e); }
      else if (e.type === 'end') { if (mode === 'custom') own.onEnd(); else if (mode === 'campaign') camp.onEnd(); else if (mode === 'duo') duo.onEnd(); else if (mode === 'practice') tutorTime(round!); else endRound(e.won); }
      else if (e.type === 'gift') {
        if (!run.gain(e.id)) continue;
        drawCards();
        replay(document.querySelector(`#boosters [data-slot="${run.boosters.indexOf(e.id)}"]`), 'pop');
        tip('gift', 'A <b>free supply</b> turned up. Use it before it is lost with the painting.');
      } else if (e.type === 'brief') {
        const until = performance.now() + 1800;
        if (e.state === 'done') { sounds.special(); briefEnd = { html: `<b class="tag">Brief met</b><span class="ask">+${num(e.points)} points, +${e.seconds} seconds</span>`, cls: 'met', until }; }
        else if (e.state === 'failed') briefEnd = { html: `<b class="tag">Brief missed</b><span class="ask">${e.seconds < 0 ? `−${-e.seconds} seconds` : 'It cost nothing'}</span>`, cls: 'missed', until };
        else if (e.state === 'new') tip('brief', 'A <b>brief</b>: a small side goal, in the card under the score. Meet it before its bar runs out, for points and 5 more seconds.');
      } else if (e.type === 'patch' && e.swept) tip('sweep', 'The <b>varnish line</b> dries what it passes: places still empty behind it go grey.');
    }
    tutor?.see(events);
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
    view.after(2.2, () => { if (r.over) return; if (mode === 'arcade') { r.close(); endRound(r.targetHit, true); } else void nextBoard(); }); // in Arcade, one painting a round
  }

  /** Nothing can be moved any more. */
  function stop(): void {
    playing = false;
    paused = false;
    view.blocked = true;
    view.release();
    hideTip();
    $('cash').hidden = true;
  }
  function endRound(won: boolean, short = false): void {
    const r = round!;
    stop();
    runScore += r.score;
    store(LOG, [...stored<object[]>(LOG, []).slice(-199), { round: run.index + 1, won, score: r.score, target: r.spec.target, secondsLeft: Math.round(r.clock), slams: r.slams, mistakes: r.mistakes, paintings: r.paintings, bestCombo: r.bestCombo, bestSlam: r.bestSlam, curios: [...run.curios], ...view.pace.report() }]);
    if (!won) { sounds.lose(); banner(short ? 'Finished short' : 'Time!', '', 1); }
    const wait = r.complete && !short ? 2.3 : 1.1;
    view.after(wait, () => (won ? arcadePick(r) : defeat(r)));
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
  // Things worth knowing, each told once, when it first matters.
  let tipTimer = 0;
  function tip(id: string, html: string): void {
    if (tutor || !playing || !$('tipbox').hidden || !firstTip(id)) return;
    const box = $('tipbox');
    box.innerHTML = html;
    // Never over the pieces: upright phones put it over the bar above the table (in CSS); elsewhere it covers the reference painting in the side column.
    if (phone()) box.removeAttribute('style');
    else {
      const col = $('ticket').getBoundingClientRect(), ref = $('reference').getBoundingClientRect();
      Object.assign(box.style, { left: `${col.left}px`, width: `${col.width}px`, top: `${ref.height ? ref.top : 8}px`, translate: 'none', maxWidth: 'none' });
    }
    box.hidden = false;
    tipTimer = window.setTimeout(hideTip, 7000);
  }
  function hideTip(): void { clearTimeout(tipTimer); $('tipbox').hidden = true; }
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
  /** How a score was made up: the paint, the multiplier, and what they make. */
  function showBreakdown(b: { parts: Parts; size: number; gained: number }): void {
    const p = b.parts, list = (xs: [number, string][]) => xs.filter(([v]) => Math.abs(v) >= 0.05).map(([v, t]) => `${v < 0 ? '−' : ''}${fmtMult(Math.abs(v))} ${t}`).join(', ');
    const paint = p.palette + p.pieces + p.edges + p.speed + p.gold + p.leaves + p.tools, times = p.flow + p.group + p.bonus + p.figures + p.toolsMult;
    const el = $('breakdown');
    el.innerHTML = `<p><b>${num(Math.max(0, paint))} paint:</b> ${esc(list([[p.palette, 'from the palette'], [p.pieces, 'from pieces'], [p.edges, 'from edges'], [p.speed, 'from speed'], [p.gold, 'from gold leaf'], [p.leaves, 'from the greenery'], [p.tools, 'from tools']]))}</p>
      <p><b>× ${fmtMult(times)}:</b> ${esc(list([[p.flow, 'from the flow'], [p.group, `for a group of ${b.size}`], [p.bonus, 'for bonus pieces'], [p.figures, 'from the figures'], [p.toolsMult, 'from tools']]))}</p>
      ${p.solo !== 1 ? `<p><b>× ${fmtMult(p.solo)}</b> for a single piece, by the boss’s rule</p>` : ''}${p.own && p.own !== 1 ? `<p><b>× ${fmtMult(p.own)}</b> for your own corners</p>` : ''}<p class="total">= <b>${num(b.gained)}</b> points</p>`;
    el.hidden = false;
    replay(el, 'on');
    clearTimeout(breakdownTimer);
    breakdownTimer = setTimeout(hideBreakdown, 5000);
  }
  function hideBreakdown(): void { clearTimeout(breakdownTimer); $('breakdown').hidden = true; }
  function setText(id: string, text: string): void { const el = $(id); if (el.textContent !== text) el.textContent = text; }

  let shownLinks = '', shownHeat = -1;
  function hud(dt: number): void {
    const r = round;
    if (!r) return;
    shownScore = Math.abs(r.score - shownScore) < 1 ? r.score : shownScore + (r.score - shownScore) * (1 - Math.exp(-dt * 9));
    setText('score', num(shownScore));
    // Without a goal the bar follows the painting.
    const share = Number.isFinite(r.spec.target) ? shownScore / r.spec.target : r.layout.cells.filter((p) => r.table.clusterOf(p).locked).length / r.layout.cells.length;
    $('progress').style.transform = `scaleX(${Math.min(1, share)})`;
    const ahead = view.forecast;
    if (ahead) tip('ahead', 'The number by the piece you hold is what <b>placing it now</b> scores. It falls as the speed bonus drains. A blue <b>+paint</b> on a loose piece is what joining it adds to the palette.');
    if (clockTime >= formulaUntil) {
      setText('chips', num(ahead ? Math.round(ahead.chips) : r.pot));
      setText('mult', fmtMult(ahead ? ahead.mult : r.mult));
      setText('formula-note', ahead ? `Place now: ${num(ahead.gained)}` : r.pot ? 'palette × multiplier: place to score' : 'palette × multiplier');
    }
    $('ticket').classList.toggle('ahead', !!ahead && clockTime >= formulaUntil);
    setText('clock', clockless && r.frozen <= 0 ? '∞' : r.frozen > 0 ? `❄ ${r.frozen.toFixed(1)}` : r.clock < 10 ? r.clock.toFixed(1) : String(Math.ceil(r.clock)));
    $('clock-box').classList.toggle('low', !clockless && r.running && r.clock < 10 && r.frozen <= 0);
    if (!clockless && r.running && r.clock < 15 && run.boosters.length) tip('booster', `Short of time? Use a <b>supply</b>: ${say('click it, or press <kbd>1</kbd>', 'tap it')}.`);
    $('clock-box').classList.toggle('ice', r.frozen > 0);
    const sec = Math.ceil(r.clock);
    music.rush(playing && !paused && !clockless && r.running && r.clock < 10 && r.frozen <= 0);
    if (sec !== lastSecond) {
      if (!clockless && r.running && sec <= 10 && r.frozen <= 0) sounds.clock();
      $('clock-box').style.setProperty('--left', String(clockless ? 1 : Math.min(1, sec / ((r.spec.levels?.[r.level]?.time ?? r.spec.time) + r.mods.time))));
    }
    lastSecond = sec;
    setText('combo', String(r.combo));
    const links = `${r.combo},${r.cap}`;
    if (links !== shownLinks) {
      shownLinks = links;
      $('links').classList.toggle('capped', r.cap < 20);
      [...$('links').children].forEach((e, i) => { e.className = `${i < r.combo ? 'on' : ''} ${i >= r.cap ? 'over' : ''}`; });
    }
    $('heat').style.transform = `scaleX(${Math.max(0.004, r.heat)})`; // always drawn, or its first appearance stalls the GPU mid-placement
    setText('coins', String(run.coins));
    const heat = playing ? Math.round(Math.min(1, r.combo / 12) * 10) / 10 : 0;
    if (heat !== shownHeat) { shownHeat = heat; $('glow').style.setProperty('--heat', String(heat)); }
    const b = r.brief;
    setText('round-note', noteOf());
    const end = !b && briefEnd && performance.now() < briefEnd.until ? briefEnd : null, card = $('brief');
    const said = b ? `<b class="tag">Brief</b><span class="ask">${briefText(b)}</span><span class="got">${b.kind === 'clean' ? '' : `${b.got} of ${b.need} · `}${Math.ceil(b.left)}s</span><span class="left"><i></i></span>` : end?.html ?? '';
    if (said !== shownBrief) { shownBrief = said; card.innerHTML = said; card.className = b ? '' : end?.cls ?? ''; }
    if (b) card.querySelector<HTMLElement>('.left i')!.style.transform = `scaleX(${Math.max(0.004, b.left / b.time)})`;
    card.classList.toggle('idle', (!b && !end) || r.over);
  }
  /** Which level is in play, and the scores that keep pace. */
  function drawLevels(): void {
    const n = round?.spec.levels?.length ?? 0;
    $('levels').hidden = n < 2;
    $('round-note').textContent = noteOf();
    $('levels').innerHTML = Array.from({ length: n }, (_, i) => `<i class="${round!.settled || i < round!.level ? 'past' : i === round!.level ? 'now' : ''}"></i>`).join('');
    $('levels').title = n ? `Level ${round!.level + 1} of ${n}` : '';
    for (const u of document.querySelectorAll('#plaque u')) u.remove();
    for (const l of round?.spec.levels ?? []) if (l.pace) $('progress').insertAdjacentHTML('afterend', `<u style="left:${Math.min(100, (l.pace / round!.spec.target) * 100)}%"></u>`);
    $('purse').hidden = mode === 'custom' || mode === 'practice' || mode === 'arcade';
  }

  function drawCards(): void {
    // Only what is held: room left over is shown in the shop.
    $('curios').innerHTML = run.curios.map((id) => {
      const c = curio(id);
      const level = run.level(c.id), tip = `<span class="tip"><b class="who">${esc(c.name)} ${level > 1 ? pips(level) : ''}</b>${textOf(c, mode !== 'arcade', level)}${c.eye ? say(' (E)', '') : ''}</span>`;
      const body = `<span class="icon">${tile(c.id, level)}</span><span class="name">${esc(c.name)}</span>${tip}`;
      return c.eye ? `<button class="chip eye" data-id="${c.id}" data-eye="${c.eye}" aria-pressed="${!eyesOff.has(c.eye)}" style="--eye:#${EYE_COLORS[c.eye].toString(16)}">${body}</button>` : `<div class="chip" tabindex="0" data-id="${c.id}">${body}</div>`;
    }).join('');
    $('boosters').innerHTML = run.boosters.map((id, i) => {
      const b = booster(id), level = run.grade(id);
      return `<button class="chip" data-slot="${i}"><span class="icon">${tile(b.id, level)}</span><span class="name">${esc(b.name)} <kbd>${i + 1}</kbd></span><span class="tip"><b class="who">${esc(b.name)} ${level > 1 ? pips(level) : ''}</b>${textOf(b, mode !== 'arcade', level)}</span></button>`;
    }).join('');
    if (mode === 'duo') duo.session?.decorate();
    squeeze();
  }
  /** Names make way when the tools would run under the supplies. */
  function squeeze(): void {
    const on = document.body.classList, edge = (id: string, side: 'left' | 'right', at: 'first' | 'last') => $(id)[`${at}ElementChild`]?.getBoundingClientRect()[side] ?? 0;
    on.remove('tight');
    if (!on.contains('phone') && !on.contains('short')) on.toggle('tight', edge('curios', 'right', 'last') > edge('boosters', 'left', 'first') - 6);
  }
  const ownedEyes = () => run.curios.flatMap((id) => curio(id).eye ?? []);
  function syncEyes(): void { if (round) view.setEyes(ownedEyes().filter((s) => !eyesOff.has(s))); }
  function flipEyes(list: Eye[]): void {
    if (!list.length) return;
    const off = list.some((s) => !eyesOff.has(s));
    for (const s of list) if (off) eyesOff.add(s); else eyesOff.delete(s);
    drawCards();
    syncEyes();
  }
  $('curios').onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-eye]');
    if (b && !held) flipEyes([b.dataset.eye as Eye]);
  };
  function useBooster(i: number): void {
    const id = run.boosters[i];
    if (!id || !round || !playing || paused || view.blocked) return;
    unlockAudio();
    const s = mode === 'duo' ? duo.session : null;
    if (s) { // a supply takes both hands: the same one, pressed by each within about a second
      s.act(['u', s.me, id]);
      tip('duet', `Supplies take <b>both of you</b>: ${esc(s.names[1 - s.me]!)} presses the same one within about a second.`);
      return;
    }
    const got = run.takeSupply(i)!; // before the effect, since it may end the round
    if (view.apply(() => round!.use(id, got.level))) { sounds.boost(); tutor?.used(); }
    else { run.putBack(i, got); sounds.deny(); }
    drawCards();
  }
  $('boosters').onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-slot]');
    if (b && !held) { useBooster(+b.dataset.slot!); (document.activeElement as HTMLElement | null)?.blur(); }
  };
  // A finger cannot hover: tapping a tool, or holding any card, shows what it does until the next touch.
  let held = false, holdTimer = 0, wasBig = false;
  $('reference').onclick = () => { if (!wasBig && phone()) $('reference').classList.add('big'); };
  addEventListener('pointerdown', (e) => {
    view.hurry();
    clearTimeout(holdTimer);
    held = false;
    for (const c of document.querySelectorAll('.chip.peek')) c.classList.remove('peek');
    const t = e.target as HTMLElement;
    wasBig = $('reference').classList.contains('big');
    $('reference').classList.remove('big');
    const chip = e.pointerType === 'mouse' ? null : t.closest<HTMLElement>('.chip');
    if (!chip) return;
    const show = () => chip.classList.add('peek');
    if (chip.matches('div')) show(); else holdTimer = window.setTimeout(() => { held = true; show(); }, 320);
  }, true);
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { clearTimeout(holdTimer); }, true);
  // Holding a finger down must not open the browser's menu over the table.
  addEventListener('contextmenu', (e) => { if (touch() && !(e.target as HTMLElement).closest('input, select, a, #guide')) e.preventDefault(); });

  function cashIn(): void {
    if (round && playing && !paused && !view.blocked) for (const e of round.cashIn()) if (e.type === 'end') endRound(e.won);
  }
  $('cash').onclick = cashIn;

  // ---- title, shop, results

  function card(html: string, solid = false): void {
    $('card').classList.remove('loading');
    $('card').removeAttribute('role');
    $('card').innerHTML = html;
    $('card').onclick = null;
    $('overlay').classList.toggle('solid', solid);
    $('overlay').hidden = false;
    const c = $('card');
    c.scrollTop = 0;
    c.style.animation = 'none';
    void c.offsetWidth;
    c.style.animation = '';
    music.hush(true);
  }
  function closeCard(): void { $('card').classList.remove('loading'); $('card').removeAttribute('role'); $('overlay').hidden = true; music.hush(false); }

  function restoreDone(): Record<string, ReturnType<typeof workOf>> {
    return Object.fromEntries(Object.keys(gallery()).map((id) => [id, workOf(restoration, id)]));
  }
  function updateRestoreStrip(): void {
    const root = document.getElementById('restore-strip');
    if (!root) return;
    root.hidden = phone() || short() || mode === 'practice' || mode === 'duo' || !playing;
    const meter = root.querySelector<HTMLElement>('.restore-strip-meter i');
    if (meter) meter.style.transform = `scaleX(${restoreShare(restoration)})`;
    const status = root.querySelector<HTMLElement>('.restore-strip-status');
    if (status) status.textContent = restoration.ready >= 3 ? '3 steps waiting' : `${restoration.ready} ready · ${restoration.pieces}/40`;
  }
  const restorationUi = new RestorationUi({
    art, base, card, get: () => restoration, keep: (s) => { restoration = s; keepRestore(s); updateRestoreStrip(); },
    hung: gallery,
  });
  const museum = new Museum({
    art, base, hung: gallery, ready: () => restoration.ready,
    restore: (back) => restorationUi.open(() => { restorationUi.close(); closeCard(); back(); }, true),
    label: (id, back) => {
      const a = art.find((x) => x.id === id), hung = gallery();
      if (!a || !hung[id]) { back(); return; }
      card(labelHtml(a, hung[id]!, base, framed()[id], doneOf(restoration, id), restoration.ready, restoration.pieces, restoration.paintings[id]), true);
      $('back').onclick = () => { closeCard(); back(); };
      $('back').focus({ preventScroll: true });
    },
    won: () => wonIn(),
    plaque: (id, back) => {
      keepLetters(see(letters(), 'plaque'));
      card(plaqueHtml(collection(id), art, gallery(), wonIn().includes(id)), true);
      $('back').onclick = () => { closeCard(); back(); };
      $('back').focus({ preventScroll: true });
    },
    board: (back) => {
      card(boardHtml(art, gallery(), wonIn()), true);
      $('back').onclick = () => { closeCard(); back(); };
      $('back').focus({ preventScroll: true });
    },
    box: () => donations(),
    levels: () => roomLevels(),
    decor: () => boughtDecor(),
    crateOpen: () => !!crateArt(),
    openCrate: (back) => {
      // Henry's last painting: one not yet won, the same one for the same collection
      const id = crateArt() ?? openCrate((free) => (free.length ? free[Math.floor(seeded(free.length * 7919 + 17)() * free.length)]! : null), art.map((a) => a.id), TREATMENTS);
      const a = art.find((x) => x.id === id);
      if (!a) { museum.say('The crate is empty: every painting already hangs in your museum.'); back(); return; }
      sounds.cash();
      card(crateHtml(a, base), true);
      $('back').onclick = () => { closeCard(); back(); };
      $('back').focus({ preventScroll: true });
    },
    furnish: (room, back) => {
      const show = (focus = '#back') => {
        const name = museum.roomName(room);
        card(furnishHtml(room, name, levelOf(roomLevels(), room), donations(), boughtDecor()), true);
        for (const b of $('card').querySelectorAll<HTMLButtonElement>('[data-level]')) b.onclick = () => { if (upgradeRoom(room)) { sounds.cash(); show('[data-level], #back'); } };
        for (const b of $('card').querySelectorAll<HTMLButtonElement>('[data-decor]')) b.onclick = () => { if (buyDecor(b.dataset.decor!)) { sounds.cash(); show(`[data-decor="${b.dataset.decor}"]`); } };
        $('back').onclick = () => { closeCard(); back(); };
        $('card').querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
      };
      show();
    },
    guests: () => {
      const l = letters(), got = arrivedLetters(l).map((x) => x.id), henry = crateArt(), g = gallery();
      const guests: ('critic' | 'agnes')[] = [];
      if (got.includes('critic') && !l.answered.includes('review')) guests.push('critic');
      if (got.includes('visit') && henry && g[henry] && !l.seen.includes('agnes')) guests.push('agnes');
      return { guests, henry: henry && g[henry] ? henry : null };
    },
    built: () => builtRooms(),
    build: (room) => buildRoom(room),
    catalogue: (back) => hall('all', () => { closeCard(); back(); }),
    mail: () => { const l = letters(); return { sealed: sealed(l).length, waiting: waiting(l).length }; },
    letters: (back) => {
      const show = (thanks = '', focus = '#back') => {
        card(lettersHtml(letters(), letterFacts(art), thanks), true);
        for (const b of $('card').querySelectorAll<HTMLElement>('[data-seal]')) b.onclick = () => { keepLetters(openLetter(letters(), b.dataset.seal!)); sounds.pick(); show('', `[data-answer="${b.dataset.seal}"], .letter h3`); };
        for (const b of $('card').querySelectorAll<HTMLElement>('[data-answer]')) b.onclick = () => {
          const was = letters(), now = answerLetter(was, b.dataset.answer!, letterFacts(art));
          if (now === was) return;
          keepLetters(now);
          sounds.cash();
          show('Answered. Your paintbox has one more point to pack with.');
        };
        $('back').onclick = () => { closeCard(); back(); };
        $('card').querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
      };
      show();
    },
    salon: () => salonWall(),
    hang: (slot, back) => {
      const wall = salonWall(), hung = gallery(), id = wall[slot];
      const free = art.filter((a) => hung[a.id] && !wall.includes(a.id)), now = id ? art.find((a) => a.id === id) ?? null : null;
      card(hangHtml(slot, now, free, wall, art, hung, base), true);
      const put = (choice: string | null) => {
        const w = salonWall();
        w[slot] = choice;
        keepSalon(w);
        // a gold cord rings out
        const a = art.find((x) => x.id === choice), beside = besides(slot).map((j) => art.find((x) => x.id === w[j]));
        if (a && beside.some((b) => b && pair(a, b))) sounds.cash(); else sounds.pick();
        closeCard(); back();
      };
      for (const b of $('card').querySelectorAll<HTMLElement>('[data-hang]')) b.onclick = () => put(b.dataset.hang!);
      const down = $('card').querySelector<HTMLElement>('#take-down');
      if (down) down.onclick = () => put(null);
      $('back').onclick = () => { closeCard(); back(); };
      $('back').focus({ preventScroll: true });
    },
    doors: () => doorsReady(),
    restored: () => new Set(Object.keys(gallery()).filter((id) => isRestored(restoration, id))),
    ask: (id, back) => {
      const a = art.find((x) => x.id === id);
      if (!a) { back(null); return; }
      card(askHtml(a, choices(a.artist, art.map((x) => x.artist), Math.random), base), true);
      for (const b of $('card').querySelectorAll<HTMLElement>('[data-painter]')) b.onclick = () => {
        const right = b.dataset.painter === a.artist;
        if (!right) sounds.miss();
        closeCard(); back(right);
      };
      $('back').onclick = () => { closeCard(); back(null); };
      $('card').querySelector<HTMLElement>('[data-painter]')?.focus({ preventScroll: true });
    },
    talk: (listeners, open, back) => {
      // the painting with the most details found, of those hung; the talk livens up as more paintings have theirs found
      const hung = Object.keys(gallery()), found = (id: string) => restoration.paintings[id]?.details?.cells.length ?? 0;
      const pick = [...hung].sort((a, b) => found(b) - found(a))[0] ?? art[0]!.id, a = art.find((x) => x.id === pick) ?? art[0]!;
      const level = levelFor(hung.filter((id) => found(id) > 0).length);
      openTalk({ title: a.title, image: base + a.file, details: restoration.paintings[a.id]?.details ?? null, level, listeners, open, settings: talkSettings(), save: keepTalk, done: back });
    },
    hourOver: (t, back) => {
      hourDone(t.donations, { wishes: t.wishes, talked: t.listened > 0 });
      if (t.agnesSaw) keepLetters(see(letters(), 'agnes'));
      if (!back) return;
      const critic = arrivedLetters(letters()).some((x) => x.chapter >= 2) ? letterFacts(art) : null;
      card(tallyHtml(t, donations(), critic), true);
      $('back').onclick = () => { closeCard(); back(); };
      $('back').focus({ preventScroll: true });
    },
    play: (m) => {
      museum.close();
      if (m === 'campaign') startCampaign();
      else if (m === 'ledger') ledger();
      else if (m === 'arcade') taught('arcade', stored(ARCADE_SKIP, false) ? newRun : arcadeIntro);
      else if (m === 'custom') { unlockAudio(); own.form(); }
      else if (m === 'duo') { unlockAudio(); duo.setup(); }
      else if (m === 'daily') { unlockAudio(); own.dailyForm(); }
      else if (m === 'learn') tutorMenu();
      else if (m === 'looks') looks();
      else patches();
    },
    note: (m) => {
      if (m === 'campaign') { const save = camp.saved(); return save ? `Continue · ${save.nextUp + 1} of ${STANDARD.length}` : 'Start a campaign'; }
      if (m === 'arcade') { const best = stored(BEST, 0); return best ? `Arcade · best ${num(best)}` : 'Arcade'; }
      if (m === 'daily') { const p = dailyLog(dayKey(new Date())); return p.streak ? `Daily · ${plural(p.streak, 'day')} in a row` : p.best ? `Daily · best ${num(p.best)}` : 'Daily'; }
      return { ledger: 'Route', custom: 'Custom', learn: 'Tutorial', duo: 'A friend joins', looks: 'Looks', patches: 'News' }[m];
    },
    guide: () => openGuide(),
    prefs: () => { museum.close(); prefs(); },
  });

  const host: Host = {
    view, art, base, card, banner, begin, stop, shop, drawLevels, title, once,
    museum: () => title(),
    join: () => { unlockAudio(); duo.setup(); },
    show: (r, m) => { mode = m; run = r; drawCards(); fit(); },
  };
  const camp = new CampaignUi(host), own = new CustomUi(host);
  const duo = new DuoUi({ ...host, drawCards, pause: (on) => (on ? pause(true) : resume(true)), campaign: () => startCampaign() });

  /** Where the tutorial leads. */
  let onward: 'title' | 'campaign' | 'arcade' = 'title';
  /** The size of the tutorial's boards, while it plays. */
  let tutorSize: { rows: number; cols: number } | null = null;
  /** The tutorial, from one of its three paintings. The third begins with the shop. */
  function practice(then: typeof onward, part = 0): void {
    if (starting) return;
    onward = then;
    unlockAudio();
    run = new Run(Math.floor(Math.random() * 2 ** 31), art.length);
    run.boosters = [];
    if (part === 2) tutorShop(); else lesson(part);
  }
  /** One painting of the tutorial. */
  const lesson = (part: number) => once(async () => {
    mode = 'practice';
    const p = PARTS[part]!, first = art.find((a) => a.id === p.art) ?? art[0]!, clock = p.time > 0;
    tutorSize = { rows: p.rows, cols: p.cols };
    next = loadImage(base + first.file).then((img) => ({ info: first, img }));
    if (part === 2 && !run.boosters.length) run.gain('knife'); // a supply to try
    const crows = bossOf(ACT_BOSS)!, rules = part === 2 ? gentle(crows, ACT_STRENGTH) : undefined, got = await takeBoard();
    const r = new Round({ board: got.board, time: (p.time || 60) + run.extra, target: p.target, curios: run.curios, polish: run.polish, boss: null, memo: run.memo,
      ...(rules ? { rules, by: crows.by } : {}), ...(part === 0 ? { start: { strokeEvery: 100 } } : {}) }); // the first painting has no bonus pieces yet
    run.extra = 0;
    begin({
      round: r, run, info: got.info, picture: got.picture, sketch: 0.5, boss: false, clockless: !clock, name: 'Tutorial',
      note: () => `Painting ${part + 1} of ${PARTS.length}`,
      rules: () => (rules ? rulesHtml(rules, crows.by) : ''),
      aim: () => (clock ? `<p>${num(r.score)} of ${num(r.spec.target)} points so far.</p>` : '<p>Nothing is timed here.</p>'),
    });
    tutor = new Tutor(view, r, part, { done: () => lessonDone(part), redeal: () => void nextBoard(), supply: () => useBooster(0), supplies: () => run.boosters.filter(Boolean).length });
    drawLevels();
    fit();
    banner(p.title, clock ? `Reach ${num(r.spec.target)}\nThe clock starts with your first piece` : `Painting ${part + 1} of ${PARTS.length}`, 2.2, true);
  });
  function lessonDone(part: number): void {
    halt();
    if (part === 0) { firstTip('mistake'); view.after(2.6, () => lesson(1)); }
    else if (part === 1) { markSeen(['splash', 'swatch']); firstTip('special'); view.after(1.6, tutorShop); }
    else { firstTip('booster'); view.after(1.6, ready); } // supplies were taught
  }
  /** The shop, one part at a time, the first time it opens. */
  const shopStops = (): Stop[] => [
    { at: '.shop .purse', html: `After each painting you are paid in <b>coins</b>, to spend here. Here are <b>$${TUTOR_COINS}</b> to try it.` },
    { at: '.shop .zone.sale', html: 'Open <b>one of the two shelves</b> to see what is on it. The other goes away.' },
    { at: '#reroll', html: '<b>New shelves</b> puts out two more, for a few coins.' },
    { at: '.shop .zone.mine', html: `<b>Tools</b> are always on. You hold up to ${CURIO_SLOTS}, and they work from left to right, so their order counts. <b>Polish</b> one to make it stronger.` },
    { at: '.shop .zone.bench', html: `<b>Supplies</b> work once, when you use them in play. You hold up to ${BOOSTER_SLOTS}, and buying one you have raises its level. Here are two to start.` },
    { at: '.shop .zone.counter', html: 'The <b>counter</b> is always here, whatever the shelves hold.' },
    { at: '#go', html: 'Buy what you like, then go on to the <b>next painting</b>.' },
  ];
  /** Between the second painting and the third: the shop, with coins to try it. */
  function tutorShop(): void {
    let toured = stored(TAUGHT, false); // walked through by itself the first time; How the shop works shows it again
    mode = 'practice';
    run.coins = TUTOR_COINS;
    run.boosters = [...START_BOOSTERS];
    run.openShop();
    sounds.cash();
    shop({
      campaign: true, title: 'The shop', button: 'Next painting',
      rows: `<p class="teach"><span>Here are <b>$${TUTOR_COINS}</b> to try the shop.</span><button class="quiet" id="tour-again">How the shop works</button></p>`,
      next: () => `<p>Next: <b>painting 3 of ${PARTS.length}</b>, the start of an act, with a clock and a goal.</p>`,
      counter: () => [sitting(run, 'in the next painting')], serve: () => run.buySitting(),
      gift: () => [], rerollCost: () => run.rerollCost, open: (id) => run.open(id), reroll: () => { run.reroll(); },
      drawn: () => {
        $('quit')?.remove(); // nothing to save
        const again = document.getElementById('tour-again');
        if (again) again.onclick = (e) => { e.stopPropagation(); tour(shopStops()); };
        if (!toured) { toured = true; setTimeout(() => { if (document.getElementById('slots')) tour(shopStops()); }, 350); } // once the card has landed
      },
      leave: actCard,
    });
  }
  /** How a campaign is built, with the Crows for an example. */
  function actCard(): void {
    const crows = bossOf(ACT_BOSS)!, rules = gentle(crows, ACT_STRENGTH);
    document.body.classList.add('title');
    card(`<h2>Acts and bosses</h2><p>A campaign is ${STANDARD.length} paintings in ${ACT_ENDS.length} acts. Each act ends with a <b>boss</b>, a painting with a hard rule of its own. The paintings before it bring the same rule in a gentler form, so you learn it on the way.</p>
      <p>Your next painting begins an act that ends with <b>${esc(crows.name)}</b>. Before each painting with a rule, pictures like these show it.</p>${rulesHtml(rules, crows.by)}
      <div class="row"><button class="big-btn" id="lesson-ok">Play it</button></div>`);
    const ok = $('lesson-ok');
    ok.focus();
    ok.onclick = () => { sounds.pick(); lesson(2); };
  }
  /** The third painting's clock ran out before its goal. */
  function tutorTime(r: Round): void {
    halt();
    sounds.lose();
    card(`<h2>Time!</h2><p>${num(r.score)} of ${num(r.spec.target)} points. In a campaign, a missed goal ends it. Here you can try again.</p>
      <div class="row"><button class="quiet" id="on">Go on</button><button class="big-btn" id="again">Try again</button></div>`);
    $('again').onclick = () => lesson(2);
    $('on').onclick = ready;
    $('again').focus();
  }
  /** The title's Tutorial button: once it was played, any of its paintings. */
  function tutorMenu(): void {
    if (!stored(TAUGHT, false)) { practice('title'); return; }
    card(`<h2>Tutorial</h2><p>Three paintings, a few minutes. Start from any of them.</p><div class="modes">${PARTS.map((p, i) => `<button class="mode" data-part="${i}"><b>${i + 1}. ${p.title}</b><span>${p.about}</span></button>`).join('')}</div>
      <div class="row"><button class="quiet" id="home">Back</button></div>`);
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-part]')) b.onclick = () => practice('title', +b.dataset.part!);
    $('home').onclick = title;
    $('card').querySelector<HTMLElement>('[data-part]')?.focus();
  }
  /** The tutorial is over, finished or not. */
  function halt(): void {
    if (round) round.over = true;
    stop();
    tutor?.finish();
    tutor = null;
    tutorSize = null;
  }
  function ready(): void {
    store(TAUGHT, true);
    card(readyHtml({ title: 'To the museum', campaign: 'Start the campaign', arcade: 'Start playing' }[onward], onward !== 'title'));
    $('go').onclick = { title, campaign: newCampaign, arcade: () => (stored(ARCADE_SKIP, false) ? newRun() : arcadeIntro()) }[onward];
    if (onward !== 'title') $('home').onclick = title;
    $('go').focus();
  }
  $('skip').onclick = () => {
    if (starting || !tutor) return;
    halt();
    ready();
  };
  /** Play teaches anyone who has never played here. */
  function taught(then: 'campaign' | 'arcade', go: () => void): void { if (stored(TAUGHT, false) || stored<object[]>(LOG, []).length) go(); else practice(then); }

  function newRun(): void {
    if (starting) return;
    unlockAudio();
    run = new Run(randomSeed(), art.length);
    run.index = (ask.whole('round', 1, 99) ?? 1) - 1;
    run.curios = ask.curiosAsked(CURIO_SLOTS) ?? run.curios;
    run.stockSupplies(ask.boostersAsked(BOOSTER_SLOTS) ?? run.boosters, BOOSTER_SLOTS);
    runScore = 0;
    next = null;
    startRound();
  }
  /** How Arcade works, before a run, unless the player asked to go straight in. */
  function arcadeIntro(): void {
    document.body.classList.add('title');
    card(arcadeIntroHtml(stored(BEST, 0), stored(FURTHEST, 0), stored(ARCADE_SKIP, false)));
    $('home').onclick = title;
    $<HTMLInputElement>('straight').onchange = (e) => store(ARCADE_SKIP, (e.target as HTMLInputElement).checked);
    $('start').onclick = newRun;
    $('start').focus();
  }
  function newCampaign(): void { unlockAudio(); mode = 'campaign'; camp.fresh(randomSeed(), true); }
  /** The easel: the saved campaign goes on, or a new one begins, after the tutorial for anyone new. */
  function startCampaign(): void {
    if (camp.saved()) { unlockAudio(); camp.resume(); } else taught('campaign', newCampaign);
  }
  /** The campaign's route on the studio wall: where the campaign stands, the paintbox's next steps, and a new start. */
  function ledger(): void {
    const save = camp.saved(), owned = paintbox();
    const steps = pastCampaigns().length || canPack() || topStep() ? nextStepsHtml(nearestPreset(owned, openPresets(keptOpen(), owned).map((s) => s.id)), budget(progress()), [Object.keys(gallery()).length, art.length], wonIn(), topStep(), ladderClimbed()) : '';
    const where = save ? `Painting ${save.nextUp + 1} of ${STANDARD.length}, ${save.step !== null ? stepName(save.step) : difficultyOf(save.rules).name}` : `${STANDARD.length} paintings, 3 bosses, saved as you go`;
    card(`<h2>The campaign</h2><section class="camp-panel" aria-label="Campaign">${routeHtml(save)}<p>${where}</p>${steps}</section>
      <div class="row"><button class="quiet" id="home">Back</button>${save ? '<button class="quiet" id="fresh">New campaign</button>' : ''}<button class="big-btn" id="ledger-go">${save ? 'Continue' : 'Start a campaign'}</button></div>`);
    $('home').onclick = title;
    $('ledger-go').onclick = startCampaign;
    if (save) $('fresh').onclick = () => { if ($('fresh').dataset.sure) newCampaign(); else { $('fresh').dataset.sure = '1'; $('fresh').textContent = 'Give up the saved one? Press again'; } };
    document.getElementById('book')?.addEventListener('click', () => {
      card(bookHtml(owned, openPresets(keptOpen(), owned).map((s) => s.id), budget(progress())));
      $('home').onclick = ledger;
      $('home').focus({ preventScroll: true });
    });
    $('ledger-go').focus({ preventScroll: true });
  }
  /** The notices by the door: the patch notes, a copy of the play log to send, and the credits. */
  function patches(): void {
    card(patchesHtml());
    $('home').insertAdjacentHTML('beforebegin', '<button class="quiet" id="log">Copy my log</button><a class="quiet-link" href="./licenses.txt" target="_blank" rel="noopener">Credits</a>');
    $('log').onclick = async () => {
      const log = JSON.stringify(playRecord(VERSION));
      $('log').textContent = await navigator.clipboard.writeText(log).then(() => 'Copied. Paste it in a message', () => 'This browser blocked copying');
    };
    $('home').onclick = title;
    $('home').focus({ preventScroll: true });
  }
  function prefs(): void {
    card(`<div class="book-head"><h2>Settings</h2><button class="shut" id="home" aria-label="Back" title="Back">${CROSS}</button></div>${settingsHtml()}<details class="how"><summary>Keys for the second player, in a game for two</summary>${keysHtml()}</details>`);
    bindSettings($('card'));
    bindKeys($('card'));
    $('home').onclick = title;
    $('card').querySelector('input')?.focus();
  }

  /** The start of the game: the menu, over the museum; every way to play is a button on it or a thing in the rooms. The first letter waits the first time. */
  function title(): void {
    duo.end();
    halt();
    mode = 'arcade';
    document.body.classList.add('title');
    $('banner').hidden = true;
    closeCard();
    // nothing of the last card stays behind to answer to its buttons' names
    $('card').innerHTML = '';
    keepLetters(welcome(letters()));
    museum.close();
    museum.open();
    music.play('title');
    music.hush(false);
  }
  /** The gallery card; from the museum's catalogue desk, Back goes back there. */
  function hall(shown = 'all', back?: () => void): void {
    const hung = gallery();
    card(galleryHtml(art, hung, base, pastCampaigns(), shown, wonIn(), framed(), restoreDone()), !!back);
    $('home').onclick = back ?? title;
    $('record').onclick = () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(playRecord(VERSION), null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `interlock-play-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    };
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-room]')) b.onclick = () => {
      const at = $('card').scrollTop, id = b.dataset.room!;
      hall(id, back);
      $('card').scrollTop = at;
      $('card').querySelector<HTMLElement>(`[data-room="${id}"]`)?.focus({ preventScroll: true });
    };
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-label]')) b.onclick = () => showLabel(b.dataset.label!, shown, $('card').scrollTop, back);
  }
  function showLabel(id: string, shown: string, at: number, home?: () => void): void {
    const hung = gallery(), a = art.find((x) => x.id === id);
    if (!a || !hung[id]) { hall(shown, home); return; }
    const back = () => { hall(shown, home); $('card').scrollTop = at; $('card').querySelector<HTMLElement>('[data-label="' + id + '"]')?.focus({ preventScroll: true }); };
    const draw = () => {
      card(labelHtml(a, hung[id]!, base, framed()[id], doneOf(restoration, id), restoration.ready, restoration.pieces, restoration.paintings[id]), !!home);
      $('card').scrollTop = 0;
      $('back').onclick = back;
      $('back').focus({ preventScroll: true });
    };
    draw();
  }
  function looks(keepScroll = false): void {
    const w = wardrobe(), hung = gallery(), at = $('card').scrollTop, draft = w.mine;
    const walls = art.filter((a) => hung[a.id]).map((a) => ({ id: a.id, name: `${a.title}, ${a.artist}`, src: base + a.file }));
    const golds = art.filter((a) => hung[a.id] === 'gold').length;
    card(looksHtml(w.bosses, (document.body.dataset.worn ?? w.look) as Worn, draft, walls, golds));
    if (keepScroll) $('card').scrollTop = at;
    $('home').onclick = title;
    // The studio: every change is worn at once.
    const put = (m: Mine) => { keepMine(m); dress('mine'); sounds.special(); looks(true); };
    const owned = unlocked(w.bosses), frames = FRAME_ORDER.filter((id) => FRAMES[id].golds <= golds);
    const colours = async (from: string): Promise<string[]> => (isLook(from) ? [...LOOKS[from].palette] : paletteFrom(await loadImage(walls.find((x) => x.id === from)!.src)));
    const seed = () => 1 + Math.floor(Math.random() * 1e9);
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-brush]')) b.onclick = () => put({ ...draft, brush: b.dataset.brush as Mine['brush'] });
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-colors]')) b.onclick = async () => { const from = b.dataset.colors!; put({ ...draft, from, colors: await colours(from) }); };
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-frame]')) b.onclick = () => put({ ...draft, frame: b.dataset.frame as Mine['frame'] });
    $('repaint').onclick = () => put({ ...draft, seed: seed() });
    $('surprise').onclick = async () => {
      const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!, from = pick([...owned, ...walls.map((x) => x.id)]);
      put({ brush: pick(owned), from, colors: await colours(from), frame: pick(frames), seed: seed() });
    };
  }
  $('card').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-wear]');
    if (!b) return;
    const id = b.dataset.wear as Worn;
    keepLook(id);
    dress(id);
    sounds.special();
    if ($('card').querySelector('.studio')) looks(true);
    else if (b.classList.contains('lookcard')) for (const x of $('card').querySelectorAll<HTMLElement>('.lookcard')) x.setAttribute('aria-pressed', String(x === b));
    else { b.textContent = 'On!'; (b as HTMLButtonElement).disabled = true; }
  });

  function shop(o: ShopOptions): () => void {
    let first = true;
    const draw = () => {
      if (!first && !document.getElementById('slots')) return; // the shop was left
      const html = shopHtml(run, { counter: o.counter(), title: o.title, rows: o.rows, next: o.next(), button: o.button, rerollCost: o.rerollCost(), gift: o.gift(), campaign: o.campaign });
      if (first) { card(html); $('card').onclick = pick; } else $('card').innerHTML = html;
      first = false;
      $('reroll').onclick = () => { if (o.ask) { o.ask('reroll', ''); return; } o.reroll(); sounds.pick(); o.changed?.(); draw(); };
      $('go').onclick = () => { if (!starting) o.leave(); };
      if (o.quit) $('quit').onclick = o.quit;
      sortable($('slots'), '[data-tool]', '.grab', (from, to, keys) => {
        if (o.ask) { o.ask('move', `${from},${to}`); return; }
        run.moveCurio(from, to);
        sounds.pick();
        o.changed?.();
        draw();
        if (keys) document.querySelector<HTMLElement>(`[data-tool="${to}"]`)?.focus();
      });
      drawCards();
      o.drawn?.();
    };
    const pick = (e: MouseEvent) => {
      const t = e.target as HTMLElement, get = (k: string) => t.closest<HTMLElement>(`[data-${k}]`)?.dataset[k];
      const buy = get('buy'), shelf = get('shelf') as ShelfId | undefined, sell = get('sell'), polish = get('polish'), take = get('take'), counter = get('counter') as Service['id'] | undefined;
      if (o.ask) { // a shared shop: the one who keeps it decides
        const asked = ([['buy', buy], ['shelf', shelf], ['take', take], ['sell', sell], ['polish', polish], ['counter', counter]] as const).find(([, v]) => v !== undefined);
        if (asked) o.ask(asked[0], asked[1]!);
        return;
      }
      if (buy) { if (!run.buy(run.offers[+buy] as Offer)) return; sounds.cash(); }
      else if (shelf) { if (!o.open(shelf)) return; sounds.pick(); }
      else if (take) { if (!o.take?.(take)) return; sounds.special(); }
      else if (sell) { const [k, i] = sell.split(','); run.sell(k as 'curio' | 'booster', +i!); sounds.pick(); }
      else if (polish) { if (!run.polishUp(polish)) return; sounds.special(); }
      else if (counter) { if (!o.serve(counter)) return; sounds.cash(); }
      else return;
      o.changed?.();
      draw();
      if (polish) replay(document.querySelector(`[data-tool="${run.curios.indexOf(polish)}"] .tile`), 'pop');
    };
    draw();
    return draw;
  }
  /** Keys 1 to 4 on the pick card. */
  let pickKey: ((n: number) => void) | null = null;
  /** Between Arcade rounds: pick one of four, and the next round starts at once. */
  function arcadePick(r: Round): void {
    const picks = run.offerPicks();
    sounds.target();
    card(picksHtml(run, picks, { score: r.score, target: r.spec.target, total: runScore }));
    const go = (p?: Pick) => {
      if (starting || (p && !run.take(p))) return;
      pickKey = null;
      if (p) sounds.special();
      run.index++;
      startRound();
    };
    pickKey = (n) => { if (picks[n]) go(picks[n]); };
    $('card').onclick = (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-pick]'); if (b) go(picks[+b.dataset.pick!]); };
    if (picks.length) document.querySelector<HTMLElement>('[data-pick="0"]')!.focus();
    else { $('go').onclick = () => go(); $('go').focus(); }
    drawCards();
  }

  function saveBest(): string {
    const best = stored(BEST, 0), reached = run.index + 1;
    if (reached > stored(FURTHEST, 0)) store(FURTHEST, reached);
    if (runScore <= best) return `Best run: ${num(best)}`;
    store(BEST, runScore);
    return 'New best run!';
  }
  function defeat(r: Round): void {
    const advice = adviceFor(r, run);
    card(`<h2>${num(r.spec.target - r.score)} short</h2><p>${esc($('round-name').textContent ?? '')}: ${num(r.score)} of ${num(r.spec.target)}. ${r.complete ? 'The painting was finished short of the goal.' : 'The clock ran out.'}</p>
      <p>Best placement ${num(r.bestSlam)} · Longest flow ${r.bestCombo} · Mistakes ${r.mistakes}</p><p>Run total ${num(runScore)}. ${saveBest()}</p>${advice ? tipHtml(advice) : ''}
      <div class="row"><button class="quiet" id="home">Museum</button><button class="big-btn" id="go">Go again <kbd>Enter</kbd></button></div>`);
    $('go').onclick = newRun;
    $('home').onclick = title;
    $('go').focus();
  }

  // ---- settings and keys

  keptOpen(); // presets opened before v0.47 are noted before anything new is done
  /** Light graphics, on or off: the drawing resolution changes at once, piece sizes from the next board. */
  let slowSeen = false; // Auto saw slow frames this visit
  const drawLight = (on: boolean) => {
    quality.light = fx.light = on;
    const res = resolutionFor(on, devicePixelRatio);
    if (app.renderer.resolution !== res) { app.renderer.resize(app.screen.width, app.screen.height, res); fit(); }
  };
  startCursor();
  startLessonPager();
  startSettings((still) => { fx.reduced = still; document.body.classList.toggle('calm', still); }, () => { view.restyle(); dispatchEvent(new Event('resize')); }, (g) => { quality.mode = g; drawLight(g === 'light' || (g === 'auto' && slowSeen)); });
  /** Auto: frames stayed slow, so Light is on for the rest of the visit. */
  const slowFrames = () => {
    if (quality.mode !== 'auto' || quality.light) return;
    slowSeen = true;
    drawLight(true);
    tip('light', 'The game was running slowly here, so it now draws <b>Light</b> graphics. Settings can change it.');
  };
  /** The column's settings open beside it, and the game goes on. */
  const panel = $('settings-panel'), gear = $('settings');
  const showPanel = (open: boolean) => {
    panel.hidden = !open;
    gear.setAttribute('aria-expanded', String(open));
    if (!open) return;
    panel.innerHTML = `<h3>Settings</h3>${settingsHtml()}`;
    bindSettings(panel);
    panel.querySelector('input')?.focus();
  };
  gear.onclick = () => showPanel(panel.hasAttribute('hidden'));
  addEventListener('pointerdown', (e) => { if (!panel.hidden && !panel.contains(e.target as Node) && !gear.contains(e.target as Node)) showPanel(false); }, true);
  panel.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') { showPanel(false); gear.focus(); } };
  /** `quiet`: the other player paused, so it is not sent back. */
  /** `rules`: opened from the name plate, to read the painting's rules in pictures. */
  function pause(quiet = false, rules = false): void {
    if (!playing || paused) return;
    paused = true;
    updateRestoreStrip();
    view.release();
    hideTip(); // a tip left over the pause card reads as part of it
    const s = mode === 'duo' ? duo.session : null;
    if (s && !quiet) s.send({ t: 'pause', on: true });
    const leave = mode === 'campaign' ? 'Save and quit' : s ? (s.guest ? 'Leave' : s.link ? 'Save and leave' : 'Save and quit') : 'Quit';
    const drawPause = () => {
      card(`<h2>Paused</h2>${s && quiet ? `<p>${esc(s.names[1 - s.me]!)} paused the game</p>` : ''}${aimOf()}${rulesOf() ? `<details class="how lessons"${rules ? ' open' : ''}><summary>This painting’s rules, in pictures</summary>${rulesOf()}</details>` : ''}${s ? duo.pauseHtml() : ''}${trackLine() ? `<p class="small track-line">${esc(trackLine())}</p>` : ''}<div class="row"><button class="quiet" id="quit">${leave}</button>${mode === 'campaign' ? `<button class="quiet" id="friend-next" aria-pressed="${camp.friendNext}" title="A second player joins this campaign once this painting is done">A friend joins next</button>` : ''}<button class="quiet" data-guide>Guide</button><button class="big-btn" id="go">Resume</button></div>${settings()}`, true); // opaque, so pausing gives no free look
      $('go').onclick = () => resume();
      $('quit').onclick = mode === 'campaign' ? camp.quit : s ? () => duo.leave() : title;
      const friend = document.getElementById('friend-next');
      if (friend) friend.onclick = () => { camp.friendNext = !camp.friendNext; friend.setAttribute('aria-pressed', String(camp.friendNext)); sounds.pick(); };
      bindSettings($('card'));
      if (s) duo.bindPause($('card'));
      $('go').focus();
    };
    drawPause();
  }
  /** On a small screen the column's settings are in the pause card. */
  const settings = () => (phone() || short() ? settingsHtml() : '');
  function resume(quiet = false): void {
    if (!paused) return;
    restorationUi.close();
    paused = false;
    updateRestoreStrip();
    closeCard();
    if (mode === 'duo' && !quiet) duo.session?.send({ t: 'pause', on: false });
  }
  $('pause').onclick = () => { $('pause').blur(); pause(); };
  $('plate').onclick = () => { if (rulesOf()) pause(false, true); };
  // The guide stops the clock, and hides the table so that reading gives no free look.
  const guide = $<HTMLDialogElement>('guide');
  guide.innerHTML = guideHtml(art);
  bindGuide(guide);
  let guideStopped = false;
  function openGuide(): void {
    if (starting || guide.open) return;
    if (mode === 'duo') pause(); // two clocks: the game waits on the pause card for both
    guideStopped = playing && !paused;
    if (guideStopped) { paused = true; view.release(); updateRestoreStrip(); }
    const here: Record<Mode, Page> = { arcade: 'arcade', campaign: 'campaign', custom: 'custom', practice: 'basics', duo: 'duo' };
    guide.classList.toggle('can-try', !playing && document.body.classList.contains('title') && $('overlay').hidden === true); // Try it: from the museum only
    turnTo(guide, document.querySelector('#card .form') ? 'custom' : document.body.classList.contains('title') && mode !== 'campaign' ? 'basics' : here[mode]);
    guide.showModal();
    music.hush(true);
  }
  guide.addEventListener('close', () => { music.hush(!$('overlay').hidden && !document.body.classList.contains('title')); if (guideStopped) paused = false; guideStopped = false; updateRestoreStrip(); });
  guide.onclick = (e) => {
    const t = e.target as HTMLElement, page = t.closest<HTMLElement>('[data-page]')?.dataset.page;
    const tryIt = t.closest<HTMLElement>('[data-try]')?.dataset.try;
    if (page) turnTo(guide, page as Page);
    else if (tryIt !== undefined) { if (guide.classList.contains('can-try')) { guide.close(); practice('title', +tryIt); } }
    else if (t.closest('[data-close]')) guide.close();
  };
  guide.onkeydown = (e) => {
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, tabs = [...guide.querySelectorAll<HTMLElement>('[data-page]')];
    if (!by) return;
    const to = tabs[(tabs.findIndex((b) => b.getAttribute('aria-selected') === 'true') + by + tabs.length) % tabs.length]!;
    turnTo(guide, to.dataset.page as Page);
    to.focus();
  };
  $('help').onclick = () => { $('help').blur(); openGuide(); };
  $('card').addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('[data-guide]')) openGuide(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); if (mode === 'campaign') camp.checkpoint(); } });
  addEventListener('pagehide', () => { if (mode === 'campaign') camp.checkpoint(); });
  addEventListener('keydown', (e) => {
    const s = mode === 'duo' ? duo.session : null;
    if (s) { // two players: the second hand's keys, Escape and the guide; the one-player keys rest
      if ((e.target as HTMLElement).closest?.('input, select, textarea') && e.key !== 'Escape') return;
      if (guide.open) return;
      if (s.keys && !paused && $('overlay').hidden && s.keys.key(e.code, true, e.repeat)) { e.preventDefault(); return; }
      if (e.repeat) return;
      if (e.key === 'Escape') { if (paused) resume(); else pause(); } else if (e.key === 'g' || e.key === 'G') openGuide();
      return;
    }
    if (e.repeat || ((e.target as HTMLElement).closest?.('input, select') && e.key !== 'Escape')) return;
    if (e.key === 'g' || e.key === 'G') { if (guide.open) guide.close(); else openGuide(); return; }
    if (guide.open) return; // Escape closes it by itself
    view.hurry();
    if (e.key === 'Escape' || e.key === 'p') { if (paused) resume(); else pause(); }
    else if (e.key >= '1' && e.key <= '9') { if (pickKey && !$('overlay').hidden) pickKey(+e.key - 1); else useBooster(+e.key - 1); }
    else if (e.key === 'e' || e.key === 'E') flipEyes(ownedEyes());
    else if (e.key === ' ' && !$('cash').hidden && $('overlay').hidden) { e.preventDefault(); cashIn(); }
  });

  addEventListener('keyup', (e) => { if (mode === 'duo') duo.session?.keys?.key(e.code, false); });
  startPad({
    view,
    live: () => !!round && playing && !paused && !view.blocked && !round.over && !guide.open && $('overlay').hidden && !(mode === 'duo' && duo.session),
    pause: () => pause(), paused: () => paused, resume: () => resume(),
    supplies: () => (mode === 'duo' ? 0 : run.boosters.length), useSupply: (i) => { view.hurry(); useBooster(i); },
    flipEyes: () => flipEyes(ownedEyes()),
    sign: () => { if (!$('cash').hidden) cashIn(); },
  });

  app.ticker.add((t) => {
    const dt = t.deltaMS / 1000, elapsed = Math.min(0.25, t.elapsedMS / 1000);
    clockTime += dt;
    if (!paused) {
      // Keep gameplay clocks tied to wall time on slow screens; cap catch-up to avoid a jump after a stall.
      if (round && playing && !(mode === 'duo' && duo.session)) { const events = (clockless && (round.clock = 1), round.tick(elapsed)); if (events.length) { view.react(events); view.onEvents(events); } }
      view.pace.tick();
      // Auto graphics watches real frame spacing; Pixi caps deltaMS at 100 ms for simulation.
      if (round && playing && view.pace.frame(t.elapsedMS / 1000)) slowFrames();
      // Once play is stopped, card and reveal timers should follow real time on slow screens too.
      view.update(playing ? dt : elapsed);
    }
    if (mode === 'duo') duo.session?.frame(paused ? 0 : dt, !paused && !!round && playing);
    hud(dt);
  });

  // the museum covers the play table completely: the table stops drawing behind it, and starts again on leaving.
  // Only the drawing stops: the clocks and a friend's connection (a join card can sit over the museum) keep running.
  let drawing = true;
  new MutationObserver(() => {
    const covered = document.body.classList.contains('in-museum');
    if (covered === !drawing) return;
    drawing = !covered;
    if (covered) app.ticker.remove(app.render, app); else app.ticker.add(app.render, app, UPDATE_PRIORITY.LOW);
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  title();
  Object.assign(window, { __game: { view, camp, own, duo, quality, get round() { return round; }, get run() { return run; },
    /** Textures held by the renderer: flat from board to board when nothing is left behind. */
    get textures() { return (app.renderer.texture as { managedTextures?: readonly unknown[] }).managedTextures?.filter(Boolean).length ?? -1; }, get resolution() { return app.renderer.resolution; } } });
  const auto = ask.text('auto');
  if (ask.daily) {
    const asked = ask.text('day'), day = asked && dayNumber(asked) !== null ? asked : undefined;
    if (auto === 'daily') own.playDaily(day); else own.dailyForm(day);
  } else if (auto === 'custom') own.play(fromQuery(ask.params));
  else if (ask.custom) own.form(fromQuery(ask.params));
  else if (auto === 'campaign') { unlockAudio(); camp.fresh(randomSeed()); }
  else if (auto === 'duo') { unlockAudio(); duo.oneComputer(); }
  else if (ask.has('join')) duo.joinCard(undefined, ask.text('join') ?? '');
  else if (ask.has('auto')) newRun();
}

void main().catch((e: unknown) => { // the loading screen says so, rather than turning forever
  const t = document.getElementById('loading-text');
  if (t) t.textContent = 'The game could not start in this browser. Try reloading the page.';
  document.querySelector('#card.loading .loader')?.remove();
  throw e;
});

import { sounds, unlockAudio } from './audio/sounds';
import { doneOf, finish, gridFor, isRestored, nextStep, pickDetails, planOf, seedOf, STEP_MARKS, STEP_NAMES, STEP_WHY, type RestoreState, type Step } from './core/restore';
import { esc, labelHtml, plural } from './cards';
import type { Art } from './core/campaign';
import { loadImage } from './view/picture';
import { cleanVarnish, type Cleaning, type Tool } from './view/restore-clean';
import { firstTip, talkSettings } from './store';
import { findDetails } from './restore-find';
import { LOSSES, retouchLosses } from './restore-retouch';
import { FLAKES, setFlakes } from './restore-set';
import { tackCanvas } from './restore-tack';
import { varnishPainting } from './restore-varnish';
import { quality } from './view/quality';

export interface RestorationHost {
  art: readonly Art[];
  base: string;
  card: (html: string, solid?: boolean) => void;
  get: () => RestoreState;
  keep: (state: RestoreState) => void;
  hung: () => Record<string, 'gold' | 'patched'>;
}

const MARKS = STEP_MARKS;
const safe = (s: string): string => esc(s);

/** The Gallery's calm room for restoring a painting, one ready step at a time. */
export class RestorationUi {
  private readonly host: RestorationHost;
  private returnTo: () => void = () => {};
  private solid = false;
  private direct = false;
  private opened = false;
  private generation = 0;
  private selected = '';
  private tab: 'waiting' | 'restored' = 'waiting';
  private cleaning: Cleaning | null = null;
  private stopAttempt: () => void = () => {};

  constructor(host: RestorationHost) {
    this.host = host;
    window.addEventListener('pagehide', () => this.finish());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.opened) { this.finish(); this.room(); } });
  }

  open(returnTo: () => void, solid = false, id?: string): void {
    this.returnTo = returnTo;
    this.solid = solid;
    this.selected = id ?? '';
    this.direct = !!id;
    this.opened = true;
    document.body.classList.toggle('restore-light', quality.light);
    this.tab = 'waiting';
    unlockAudio();
    if (id) void this.begin(id);
    else this.room();
  }

  ready(): number { return this.host.get().ready; }

  close(): void { this.finish(); this.opened = false; this.selected = ''; this.direct = false; document.body.classList.remove('restore-light'); }

  private get art(): readonly Art[] { return this.host.art; }
  private a(id = this.selected): Art | undefined { return this.art.find((x) => x.id === id); }
  private state(): RestoreState { return this.host.get(); }
  private finish(): void { this.generation++; this.cleaning?.stop(); this.cleaning = null; this.stopAttempt(); this.stopAttempt = () => {}; }
  private backButton(): string { return '<button class="quiet" id="restore-back" title="Leave; the step stays ready">Back</button>'; }
  private bindBack(): void { const b = document.getElementById('restore-back'); if (b) b.onclick = () => { if (this.direct) this.backToOrigin(); else { this.finish(); this.room(); } }; }

  private room(): void {
    this.finish();
    const state = this.state(), hung = this.host.hung(), ordered = this.art.filter((a) => hung[a.id]);
    const waiting = ordered.filter((a) => !isRestored(state, a.id)).sort((a, b) => doneOf(state, b.id) - doneOf(state, a.id));
    const restored = ordered.filter((a) => isRestored(state, a.id));
    const shown = this.tab === 'waiting' ? waiting : restored;
    const tiles = shown.map((a) => {
      const done = doneOf(state, a.id), plan = planOf(state.paintings[a.id], a.id), next = plan[done];
      return `<button class="restore-tile" data-restore-painting="${safe(a.id)}"><span class="restore-thumb${done ? '' : ' amber'}${done >= plan.length ? ' restored' : ''}"><img src="${this.host.base}${a.file}" alt="" loading="lazy"></span><span class="restore-dots">${plan.map((s, i) => `<i class="${i < done ? 'done' : ''}" aria-label="${MARKS[s]}">${i < done ? '●' : '○'}</i>`).join('')}</span><b>${safe(a.title)}</b><small>${next ? STEP_NAMES[next] : 'Restored'}</small></button>`;
    }).join('');
    const message = !ordered.length ? '<p>Reach a goal in a campaign, a Custom painting or the Daily to hang a painting. Then it can be restored here.</p>' : !waiting.length && this.tab === 'waiting' ? '<p>Every painting you have hung is restored. Hang another to go on.</p>' : !shown.length ? '<p>No restored paintings yet. Finish every step a painting needs to see it here.</p>' : '';
    const progress = state.ready >= 3 ? '3 steps ready · the room is full' : `${state.ready} ${plural(state.ready, 'step')} ready · ${state.pieces} of 40 pieces toward the next`;
    this.host.card(`<div class="restore-room"><header><div><h2>Restoration</h2><p>${progress}</p></div><div class="restore-meter" role="meter" aria-label="Pieces toward next restoration step" aria-valuemin="0" aria-valuemax="40" aria-valuenow="${state.pieces}"><i style="transform:scaleX(${state.ready >= 3 ? 1 : state.pieces / 40})"></i></div></header><div class="restore-tabs"><button class="quiet" data-restore-tab="waiting" aria-pressed="${this.tab === 'waiting'}">Waiting (${waiting.length})</button><button class="quiet" data-restore-tab="restored" aria-pressed="${this.tab === 'restored'}">Restored (${restored.length})</button></div>${message ? `<div class="restore-empty">${message}</div>` : `<div class="restore-wall">${tiles}</div>`}<div class="row">${this.backButton()}</div></div>`, this.solid);
    for (const b of document.querySelectorAll<HTMLElement>('[data-restore-tab]')) b.onclick = () => { this.tab = b.dataset.restoreTab as 'waiting' | 'restored'; this.room(); };
    for (const b of document.querySelectorAll<HTMLElement>('[data-restore-painting]')) b.onclick = () => {
      const id = b.dataset.restorePainting!;
      if (this.tab === 'restored') { this.label(id); return; }
      this.selected = id;
      this.report(id);
    };
    document.getElementById('restore-back')!.onclick = () => this.backToOrigin();
    (document.querySelector<HTMLElement>('[data-restore-painting]') ?? document.getElementById('restore-back'))?.focus({ preventScroll: true });
  }

  /** The condition report: what the painting needs, in order, what is done, and the next treatment if a step is ready. */
  private report(id: string): void {
    const a = this.a(id)!, state = this.state(), plan = planOf(state.paintings[id], id), done = doneOf(state, id), ready = state.ready > 0;
    const rows = plan.map((step, i) => `<li class="${i < done ? 'done' : i === done ? 'next' : ''}"><b>${i < done ? '✓' : i + 1}</b><span><strong>${STEP_NAMES[step]}</strong><small>${i < done ? STEP_MARKS[step] : STEP_WHY[step]}</small></span></li>`).join('');
    const footer = ready ? `<button class="big-btn" id="report-begin">${STEP_NAMES[plan[done]!]}</button>` : `<p>Place ${40 - state.pieces} more pieces to make a restoration step ready.</p>`;
    this.host.card(`<section class="restore-report"><h2>Condition report</h2><div class="report-body"><figure class="restore-preview"><img src="${this.host.base}${a.file}" alt=""></figure><div><h3>${safe(a.title)}</h3><p class="small">${safe(a.artist)} · ${plan.length} treatments</p><ol class="report-steps">${rows}</ol></div></div>${footer}<div class="row"><button class="quiet" id="restore-back">Back</button></div></section>`, this.solid);
    const begin = document.getElementById('report-begin'); if (begin) begin.onclick = () => void this.begin(id);
    document.getElementById('restore-back')!.onclick = () => (this.direct ? this.backToOrigin() : this.room());
    (begin ?? document.getElementById('restore-back')!).focus({ preventScroll: true });
  }

  private label(id: string, back: () => void = () => this.room()): void {
    const a = this.a(id)!;
    this.host.card(labelHtml(a, this.host.hung()[id]!, this.host.base, 0, doneOf(this.state(), id), this.state().ready, this.state().pieces, this.state().paintings[id]), this.solid);
    document.getElementById('back')!.onclick = back;
    document.getElementById('back')!.focus({ preventScroll: true });
  }

  private async begin(id: string): Promise<void> {
    const a = this.a(id), state = this.state(), step = nextStep(state, id);
    if (!a || !step || state.ready < 1) { this.room(); return; }
    this.selected = id;
    this.finish();
    const generation = ++this.generation;
    this.host.card(`<h2>${STEP_NAMES[step]}</h2><p>Loading the painting…</p><div class="row">${this.backButton()}</div>`, this.solid);
    this.bindBack();
    let img: HTMLImageElement;
    try { img = await loadImage(this.host.base + a.file); }
    catch {
      if (generation !== this.generation || this.selected !== id) return;
      this.host.card(`<h2>${STEP_NAMES[step]}</h2><p>The painting could not be loaded. The step stays ready.</p><div class="row">${this.backButton()}</div>`, this.solid);
      this.bindBack(); return;
    }
    if (generation !== this.generation || this.selected !== id) return;
    if (step === 'clean') this.clean(a, img);
    else if (step === 'retouch') this.retouch(a, img);
    else if (step === 'set') this.setPaint(a, img);
    else if (step === 'tack') this.tack(a, img);
    else if (step === 'varnish') this.varnish(a, img);
    else this.find(a, img);
  }

  private clean(a: Art, img: HTMLImageElement): void {
    this.host.card(`<section class="restore-step clean-step"><h2>Clean the varnish</h2><p>Swab the varnish off in long, steady strokes. Crack the dark crusts off with the scalpel. A signature hides under the thickest varnish.</p><div class="clean-tools" role="group" aria-label="Tool"><button class="quiet" data-tool="swab" aria-pressed="true">Swab</button><button class="quiet" data-tool="scalpel" aria-pressed="false">Scalpel</button></div><div id="clean-stage" class="clean-stage"></div><div class="restore-progress"><span>Varnish lifted</span><div class="restore-meter"><i id="clean-meter"></i></div><b id="clean-percent">0%</b><span id="clean-swabs">Swabs used: 1</span><span id="clean-crusts"></span></div><div class="row"><button class="quiet" id="clean-auto" aria-pressed="false">Let the swab work</button>${this.backButton()}</div><p class="small" role="status" id="clean-status">Move the swab across the painting to lift the varnish. On a keyboard: arrows rub, Space taps with the scalpel.</p></section>`, this.solid);
    const root = document.getElementById('clean-stage')!;
    if (firstTip('restore-clean')) document.getElementById('clean-status')!.textContent = 'Rub back and forth across the varnish to lift it.';
    let finished = false, meltStarted = false, announced = 0;
    const tools = document.querySelectorAll<HTMLButtonElement>('[data-tool]');
    const showTool = (t: Tool) => { for (const b of tools) b.setAttribute('aria-pressed', String(b.dataset.tool === t)); };
    const say = (text: string) => { const status = document.getElementById('clean-status'); if (status) status.textContent = text; };
    const crustLine = () => { const t = controller.tally(), el = document.getElementById('clean-crusts'); if (el) el.textContent = t.of ? `Crusts: ${t.crusts} of ${t.of}` : ''; };
    const controller = cleanVarnish(root, img, seedOf(a.id), a.artist, {
      say: (text) => { say(text); crustLine(); },
      tool: showTool,
      progress: (p, swabs) => { const n = Math.floor(p * 100), meter = document.getElementById('clean-meter'); if (meter) meter.style.transform = `scaleX(${p})`; const pct = document.getElementById('clean-percent'); if (pct) pct.textContent = `${n}%`; const count = document.getElementById('clean-swabs'); if (count) count.textContent = `Swabs used: ${swabs}`; const status = document.getElementById('clean-status'); if (p >= 1) { meltStarted = true; const back = document.getElementById('restore-back'); if (back) back.title = 'The varnish is melting; leaving finishes the step'; if (status) status.textContent = 'All the varnish is lifted. The last of it is melting away.'; announced = 100; } else if (n >= announced + 25) { announced = Math.floor(n / 25) * 25; if (status) status.textContent = `${announced}% of the varnish lifted.`; } },
      finished: () => { if (finished) return; finished = true; const canvas = root.querySelector('canvas'); let after = ''; try { after = canvas?.toDataURL() ?? ''; } catch { /* the reward still works if a browser cannot snapshot */ } this.finishStep(a, 'clean', { before: controller.before, after, notes: notes() }); },
    });
    this.cleaning = controller;
    crustLine();
    const notes = () => { const t = controller.tally(); return [t.signature ? `Signature found: ${a.artist}.` : 'The signature stayed under the varnish this time.', t.of ? `Crusts cracked off with the scalpel: ${t.crusts} of ${t.of}.` : ''].filter(Boolean); };
    for (const b of tools) b.onclick = () => { const t = b.dataset.tool as Tool; controller.tool(t); showTool(t); root.querySelector<HTMLCanvasElement>('canvas')?.focus({ preventScroll: true }); };
    root.querySelector<HTMLCanvasElement>('canvas')?.focus({ preventScroll: true });
    const auto = document.getElementById('clean-auto')!;
    auto.onclick = () => { const on = auto.getAttribute('aria-pressed') !== 'true'; auto.setAttribute('aria-pressed', String(on)); auto.textContent = on ? 'Stop the swab' : 'Let the swab work'; controller.auto(on); };
    root.addEventListener('auto', (e) => { const on = (e as CustomEvent<boolean>).detail; auto.setAttribute('aria-pressed', String(on)); auto.textContent = on ? 'Stop the swab' : 'Let the swab work'; });
    const back = document.getElementById('restore-back')!;
    back.title = 'Leave; the step stays ready';
    back.onclick = () => {
      if (meltStarted) { let after = ''; try { after = root.querySelector('canvas')?.toDataURL() ?? ''; } catch { /* the reward still works if a browser cannot snapshot */ } this.finishStep(a, 'clean', { before: controller.before, after, notes: notes() }); return; }
      this.finish(); if (this.direct) this.backToOrigin(); else this.room();
    };
  }

  private find(a: Art, img: HTMLImageElement): void {
    const grid = gridFor(img.naturalWidth, img.naturalHeight, 5), scores = this.detailScores(img, grid.cols, grid.rows), cells = pickDetails(scores, grid.cols, 3);
    const buttons = Array.from({ length: grid.cols * grid.rows }, (_, i) => `<button style="--x:${i % grid.cols};--y:${Math.floor(i / grid.cols)}" aria-label="Place ${i % grid.cols + 1}, row ${Math.floor(i / grid.cols) + 1}" data-find-cell="${i}"></button>`).join('');
    const first = firstTip('restore-find');
    this.host.card(`<section class="restore-step find-step"><h2>Find the details</h2><p>Move the loupe over the painting. Its rim warms near the place a close-up came from and turns gold over it. <b id="find-count">1 of 3</b></p><div class="find-layout"><div class="find-wrap"><div class="find-board" style="--cols:${grid.cols};--rows:${grid.rows};aspect-ratio:${img.naturalWidth}/${img.naturalHeight}"><img src="${this.host.base}${a.file}" alt="${safe(a.title)}"><svg class="find-threads" viewBox="0 0 ${grid.cols} ${grid.rows}" preserveAspectRatio="none" aria-hidden="true"></svg>${buttons}</div><div class="loupe" hidden aria-hidden="true"><canvas></canvas></div></div><div class="find-card"><canvas aria-label="Close-up of the painting"></canvas><b>Close-up</b><span class="find-slots" aria-hidden="true"><i></i><i></i><i></i></span><em id="find-streak" hidden></em></div></div><p id="find-hint" class="small" role="status">${first ? 'On a phone, hold your finger down: the loupe sits just above it. Lift it where the rim is gold.' : 'Press where the rim of the loupe turns gold.'}</p><div class="row">${this.backButton()}</div></section>`, this.solid);
    const finding = findDetails(document.querySelector<HTMLElement>('.find-step')!, img, cells, grid.cols, grid.rows, {
      done: (order) => this.finishStep(a, 'find', { cells: { cols: grid.cols, rows: grid.rows, cells: order } }),
    });
    this.stopAttempt = () => finding.stop();
    this.bindBack();
    document.querySelector<HTMLButtonElement>('[data-find-cell]')?.focus({ preventScroll: true });
  }

  private retouch(a: Art, img: HTMLImageElement): void {
    const first = firstTip('restore-retouch');
    this.host.card(`<section class="restore-step retouch-step"><h2>Retouch the losses</h2><p>Where paint has fallen away, the white ground shows. Mix drops of the paints set out until the colour matches the paint around the loss, then dab it on. <b id="retouch-count">1 of ${LOSSES}</b></p><div class="retouch-layout"><canvas class="retouch-board" tabindex="0" aria-label="${safe(a.title)}, with losses to retouch"></canvas><div class="retouch-side"><canvas class="retouch-near" width="180" height="180" aria-label="Close-up of the loss with the mix in it"></canvas><div class="retouch-reading"><div class="restore-meter"><i id="retouch-meter"></i></div><b id="retouch-grade">No paint mixed</b></div><div class="retouch-paints" role="group" aria-label="Paints"></div><div class="retouch-tools"><button class="quiet" id="retouch-undo">Take a drop back</button><button class="quiet" id="retouch-wipe">Wipe the palette</button><button class="big-btn" id="retouch-dab">Dab it on</button><button class="quiet" id="retouch-next" hidden>Next loss</button></div></div></div><p id="retouch-status" class="small" role="status">${first ? 'Each press adds one drop. Paints mix as paint does, not as light: strong colours take over fast, so add them a drop at a time.' : 'Loss 1: mix the colour of the paint around it.'}</p><div class="row">${this.backButton()}</div></section>`, this.solid);
    const doing = retouchLosses(document.querySelector<HTMLElement>('.retouch-step')!, img, seedOf(a.id), { done: (notes) => this.finishStep(a, 'retouch', { notes }) });
    this.stopAttempt = () => doing.stop();
    this.bindBack();
    document.querySelector<HTMLButtonElement>('[data-paint]')?.focus({ preventScroll: true });
  }

  private setPaint(a: Art, img: HTMLImageElement): void {
    const first = firstTip('restore-set');
    this.host.card(`<section class="restore-step set-step"><h2>Set the lifting paint</h2><p>Flakes of paint are lifting and falling, slowly, like breathing. Press the warm spatula on each one while it lies flat. <b id="set-count">0 of ${FLAKES}</b></p><canvas class="set-board" tabindex="0" aria-label="${safe(a.title)}, with flakes of paint lifting"></canvas><div class="row"><button class="big-btn" id="set-press">Press the spatula</button></div><p id="set-status" class="small" role="status">${first ? 'Tap a flake as its shadow goes and it lies flat. Pressing while it is lifted crumples it a little.' : 'Tap a flake while it lies flat. The arrow keys choose one, Space presses.'}</p><div class="row">${this.backButton()}</div></section>`, this.solid);
    const doing = setFlakes(document.querySelector<HTMLElement>('.set-step')!, img, seedOf(a.id), { done: (notes) => this.finishStep(a, 'set', { notes }) });
    this.stopAttempt = () => doing.stop();
    this.bindBack();
    document.querySelector<HTMLCanvasElement>('.set-board')?.focus({ preventScroll: true });
  }

  private tack(a: Art, img: HTMLImageElement): void {
    const first = firstTip('restore-tack'), settings = talkSettings();
    this.host.card(`<section class="restore-step tack-step"><h2>Tack the canvas</h2><p>The canvas has come loose from its stretcher. Tap on the beat to drive in the marked tack; they go in on opposite sides in turn. <b id="tack-count">0 of 12</b></p><canvas class="tack-board" aria-label="${safe(a.title)}, loose on its stretcher"></canvas><div class="restore-progress"><span>Tension</span><div class="restore-meter"><i id="tack-meter"></i></div></div><div class="row"><button class="big-btn" id="tack-hammer">Hammer</button><button class="quiet" id="tack-slower" aria-pressed="false">Slower</button></div><p id="tack-status" class="small" role="status">${first ? 'Listen to the beat and watch the light. Tap the canvas, the Hammer button or Space just as it pulses.' : 'Tap on the beat: the canvas, Hammer or Space.'}</p><div class="row">${this.backButton()}</div></section>`, this.solid);
    const doing = tackCanvas(document.querySelector<HTMLElement>('.tack-step')!, img, settings, { done: (notes) => this.finishStep(a, 'tack', { notes }) });
    this.stopAttempt = () => doing.stop();
    this.bindBack();
    document.getElementById('tack-hammer')?.focus({ preventScroll: true });
  }

  private varnish(a: Art, img: HTMLImageElement): void {
    const first = firstTip('restore-varnish');
    this.host.card(`<section class="restore-step varnish-step"><h2>Varnish the painting</h2><p>Lay a fresh coat with the wide brush, in long strokes right across the painting. The lamp is low at the side: where the varnish lies it shines, where it is missing the paint looks dull.</p><canvas class="varnish-board" tabindex="0" aria-label="${safe(a.title)}, to varnish"></canvas><div class="restore-progress"><span>Coat</span><div class="restore-meter"><i id="varnish-meter"></i></div><b id="varnish-percent">0%</b></div><div class="row"><button class="big-btn" id="varnish-stroke">Brush a stroke</button></div><p id="varnish-status" class="small" role="status">${first ? 'Draw the brush across the painting and lift it at the far edge. Let the strokes overlap a little, so no dull line is left between them.' : 'Long strokes, overlapping a little. Space or Brush a stroke lays the next one.'}</p><div class="row">${this.backButton()}</div></section>`, this.solid);
    const doing = varnishPainting(document.querySelector<HTMLElement>('.varnish-step')!, img, { done: (notes) => this.finishStep(a, 'varnish', { notes }) });
    this.stopAttempt = () => doing.stop();
    this.bindBack();
    document.querySelector<HTMLCanvasElement>('.varnish-board')?.focus({ preventScroll: true });
  }

  private detailScores(img: HTMLImageElement, cols: number, rows: number): number[] {
    const c = document.createElement('canvas'); c.width = cols * 16; c.height = rows * 16;
    const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height).data;
    return Array.from({ length: cols * rows }, (_, n) => { const ox = n % cols * 16, oy = Math.floor(n / cols) * 16; let sum = 0, sum2 = 0, edge = 0; for (let y = 0; y < 16; y++) for (let z = 0; z < 16; z++) { const i = ((oy + y) * c.width + ox + z) * 4, v = d[i]! * .3 + d[i + 1]! * .59 + d[i + 2]! * .11, j = i + 4, k = i + c.width * 4; sum += v; sum2 += v * v; edge += Math.abs(v - (z < 15 ? d[j]! * .3 + d[j + 1]! * .59 + d[j + 2]! * .11 : v)) + Math.abs(v - (y < 15 ? d[k]! * .3 + d[k + 1]! * .59 + d[k + 2]! * .11 : v)); } return sum2 / 256 - (sum / 256) ** 2 + edge / 512; });
  }

  private finishStep(a: Art, step: Step, extra?: { before?: string; after?: string; notes?: string[]; cells?: { cols: number; rows: number; cells: number[] } }): void {
    this.finish();
    const state = finish(this.state(), a.id, extra?.cells);
    this.host.keep(state); sounds.stamp();
    const done = doneOf(state, a.id), restored = isRestored(state, a.id), stamp = restored ? 'Restored' : MARKS[step];
    const second = restored && a.facts?.[1] ? `<p>${safe(a.facts[1])}</p>${this.host.hung()[a.id] === 'gold' ? '<p>This fact was already on the gold-frame label; restoration adds the museum.</p>' : ''}` : '';
    const compare = extra?.before && extra.after ? `<label class="restore-compare"><span>Before</span><input type="range" min="0" max="100" value="50" aria-label="Compare before and after"><span>After</span><figure><img class="before" src="${extra.before}" alt="Before cleaning"><img class="after" src="${extra.after}" alt="After cleaning"></figure></label>` : '';
    const detailGrid = extra?.cells;
    const details = detailGrid ? `<div class="catalogue-card"><b>Catalogue card</b><div class="restore-detail-tiles">${detailGrid.cells.map((cell, i) => `<figure><div style="background-image:url('${this.host.base}${a.file}');background-size:${detailGrid.cols * 100}% ${detailGrid.rows * 100}%;background-position:${(cell % detailGrid.cols) / (detailGrid.cols - 1) * 100}% ${Math.floor(cell / detailGrid.cols) / (detailGrid.rows - 1) * 100}%" role="img" aria-label="Detail ${i + 1}"></div><figcaption>${i + 1}</figcaption></figure>`).join('')}</div></div>` : '';
    const reward = `<section class="restore-reward"><h2>${restored ? 'Painting restored' : `${STEP_NAMES[step]} complete`}</h2><div class="restore-stamp">${stamp}</div><figure class="restore-preview"><img src="${this.host.base}${a.file}" alt="${safe(a.title)}"></figure>${compare}${extra?.notes?.length ? `<ul class="restore-notes">${extra.notes.map((n) => `<li>${safe(n)}</li>`).join('')}</ul>` : ''}${details}${a.facts?.[0] ? `<p>${safe(a.facts[0])}</p>` : ''}${restored ? `${second}<p>Museum: ${safe(a.museum ?? 'Not listed')}.</p>` : ''}<div class="row">${state.ready > 0 && !restored ? `<button class="quiet" id="restore-next">Next: ${STEP_NAMES[nextStep(state, a.id)!]}</button>` : ''}<button class="quiet" id="restore-reward-gallery">Gallery label</button><button class="big-btn" id="restore-done">Done</button></div></section>`;
    this.host.card(reward, this.solid);
    const range = document.querySelector<HTMLInputElement>('.restore-compare input');
    range?.addEventListener('input', () => { const after = document.querySelector<HTMLElement>('.restore-compare .after'); if (after) after.style.clipPath = `inset(0 ${100 - Number(range.value)}% 0 0)`; });
    const next = document.getElementById('restore-next'); if (next) next.onclick = () => void this.begin(a.id);
    document.getElementById('restore-reward-gallery')!.onclick = () => this.label(a.id, () => this.backToOrigin());
    document.getElementById('restore-done')!.onclick = () => this.backToOrigin();
    document.getElementById('restore-done')!.focus();
    // a tap meant for the step (a hammer blow, a spatula press) must not land on the reward's buttons as they appear
    const guarded = [...document.querySelectorAll<HTMLButtonElement>('.restore-reward .row button')];
    for (const b of guarded) b.disabled = true;
    window.setTimeout(() => { for (const b of guarded) b.disabled = false; document.getElementById('restore-done')?.focus(); }, 450);
  }

  private backToOrigin(): void { this.finish(); this.opened = false; document.body.classList.remove('restore-light'); this.returnTo(); }
}

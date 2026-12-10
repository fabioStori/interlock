import { sounds, unlockAudio } from './audio/sounds';
import { doneOf, finish, gridFor, pickDetails, RESTORED, seedOf, STEP_MARKS, STEP_NAMES, STEPS, type RestoreState, type Step } from './core/restore';
import { esc, labelHtml, plural } from './cards';
import type { Art } from './core/campaign';
import { loadImage } from './view/picture';
import { cleanVarnish, type Cleaning } from './view/restore-clean';
import { firstTip } from './store';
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
  private flight: Animation | null = null;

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
  private finish(): void { this.generation++; this.cleaning?.stop(); this.cleaning = null; this.flight?.cancel(); this.flight = null; this.stopAttempt(); this.stopAttempt = () => {}; }
  private backButton(): string { return '<button class="quiet" id="restore-back" title="Leave; the step stays ready">Back</button>'; }
  private bindBack(): void { const b = document.getElementById('restore-back'); if (b) b.onclick = () => { if (this.direct) this.backToOrigin(); else { this.finish(); this.room(); } }; }

  private room(): void {
    this.finish();
    const state = this.state(), hung = this.host.hung(), ordered = this.art.filter((a) => hung[a.id]);
    const waiting = ordered.filter((a) => doneOf(state, a.id) < RESTORED).sort((a, b) => doneOf(state, b.id) - doneOf(state, a.id));
    const restored = ordered.filter((a) => doneOf(state, a.id) >= RESTORED);
    const shown = this.tab === 'waiting' ? waiting : restored;
    const tiles = shown.map((a) => {
      const done = doneOf(state, a.id), next = STEPS[done];
      return `<button class="restore-tile" data-restore-painting="${safe(a.id)}"><span class="restore-thumb${done ? '' : ' amber'}${done >= RESTORED ? ' restored' : ''}"><img src="${this.host.base}${a.file}" alt="" loading="lazy"></span><span class="restore-dots">${STEPS.map((s, i) => `<i class="${i < done ? 'done' : ''}" aria-label="${MARKS[s]}">${i < done ? '●' : '○'}</i>`).join('')}</span><b>${safe(a.title)}</b><small>${next ? STEP_NAMES[next] : 'Restored'}</small></button>`;
    }).join('');
    const message = !ordered.length ? '<p>Reach a goal in a campaign, a Custom painting or the Daily to hang a painting. Then it can be restored here.</p>' : !waiting.length && this.tab === 'waiting' ? '<p>Every painting you have hung is restored. Hang another to go on.</p>' : !shown.length ? '<p>No restored paintings yet. Finish both steps to see them here.</p>' : '';
    const progress = state.ready >= 3 ? '3 steps ready · the room is full' : `${state.ready} ${plural(state.ready, 'step')} ready · ${state.pieces} of 40 pieces toward the next`;
    this.host.card(`<div class="restore-room"><header><div><h2>Restoration</h2><p>${progress}</p></div><div class="restore-meter" role="meter" aria-label="Pieces toward next restoration step" aria-valuemin="0" aria-valuemax="40" aria-valuenow="${state.pieces}"><i style="transform:scaleX(${state.ready >= 3 ? 1 : state.pieces / 40})"></i></div></header><div class="restore-tabs"><button class="quiet" data-restore-tab="waiting" aria-pressed="${this.tab === 'waiting'}">Waiting (${waiting.length})</button><button class="quiet" data-restore-tab="restored" aria-pressed="${this.tab === 'restored'}">Restored (${restored.length})</button></div>${message ? `<div class="restore-empty">${message}</div>` : `<div class="restore-wall">${tiles}</div>`}<div class="row">${this.backButton()}</div></div>`, this.solid);
    for (const b of document.querySelectorAll<HTMLElement>('[data-restore-tab]')) b.onclick = () => { this.tab = b.dataset.restoreTab as 'waiting' | 'restored'; this.room(); };
    for (const b of document.querySelectorAll<HTMLElement>('[data-restore-painting]')) b.onclick = () => {
      const id = b.dataset.restorePainting!;
      if (this.tab === 'restored') { this.label(id); return; }
      this.selected = id;
      if (this.state().ready > 0) void this.begin(id); else this.preview(id);
    };
    document.getElementById('restore-back')!.onclick = () => this.backToOrigin();
    (document.querySelector<HTMLElement>('[data-restore-painting]') ?? document.getElementById('restore-back'))?.focus({ preventScroll: true });
  }

  private preview(id: string): void {
    const a = this.a(id)!;
    this.host.card(`<h2>${safe(a.title)}</h2><figure class="restore-preview"><img src="${this.host.base}${a.file}" alt=""></figure><p>Next step: ${STEP_NAMES[STEPS[doneOf(this.state(), id)]!]}. Place ${40 - this.state().pieces} more pieces to make a restoration step ready.</p><div class="row"><button class="quiet" id="restore-back">Back</button></div>`, this.solid);
    document.getElementById('restore-back')!.onclick = () => this.room();
    document.getElementById('restore-back')!.focus({ preventScroll: true });
  }

  private label(id: string, back: () => void = () => this.room()): void {
    const a = this.a(id)!;
    this.host.card(labelHtml(a, this.host.hung()[id]!, this.host.base, 0, doneOf(this.state(), id), this.state().ready, this.state().pieces, this.state().paintings[id]), this.solid);
    document.getElementById('back')!.onclick = back;
    document.getElementById('back')!.focus({ preventScroll: true });
  }

  private async begin(id: string): Promise<void> {
    const a = this.a(id), state = this.state(), step = STEPS[doneOf(state, id)];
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
    else this.find(a, img);
  }

  private clean(a: Art, img: HTMLImageElement): void {
    this.host.card(`<section class="restore-step clean-step"><h2>Clean the varnish</h2><p>Rub the old varnish off. Hard crusts take a scrub back and forth.</p><div id="clean-stage" class="clean-stage"></div><div class="restore-progress"><span>Varnish lifted</span><div class="restore-meter"><i id="clean-meter"></i></div><b id="clean-percent">0%</b><span id="clean-swabs">Swabs used: 1</span></div><div class="row"><button class="quiet" id="clean-auto" aria-pressed="false">Let the swab work</button>${this.backButton()}</div><p class="small" role="status" id="clean-status">Move the swab across the painting to lift the varnish.</p></section>`, this.solid);
    const root = document.getElementById('clean-stage')!;
    if (firstTip('restore-clean')) document.getElementById('clean-status')!.textContent = 'Rub back and forth across the varnish to lift it.';
    let finished = false, meltStarted = false, announced = 0;
    const controller = cleanVarnish(root, img, seedOf(a.id), {
      progress: (p, swabs) => { const n = Math.floor(p * 100), meter = document.getElementById('clean-meter'); if (meter) meter.style.transform = `scaleX(${p})`; const pct = document.getElementById('clean-percent'); if (pct) pct.textContent = `${n}%`; const count = document.getElementById('clean-swabs'); if (count) count.textContent = `Swabs used: ${swabs}`; const status = document.getElementById('clean-status'); if (p >= 1) { meltStarted = true; const back = document.getElementById('restore-back'); if (back) back.title = 'The varnish is melting; leaving finishes the step'; if (status) status.textContent = 'All the varnish is lifted. The last of it is melting away.'; announced = 100; } else if (n >= announced + 25) { announced = Math.floor(n / 25) * 25; if (status) status.textContent = `${announced}% of the varnish lifted.`; } },
      finished: () => { if (finished) return; finished = true; const canvas = root.querySelector('canvas'); let after = ''; try { after = canvas?.toDataURL() ?? ''; } catch { /* the reward still works if a browser cannot snapshot */ } this.finishStep(a, 'clean', { before: controller.before, after }); },
    });
    this.cleaning = controller;
    root.querySelector<HTMLCanvasElement>('canvas')?.focus({ preventScroll: true });
    const auto = document.getElementById('clean-auto')!;
    auto.onclick = () => { const on = auto.getAttribute('aria-pressed') !== 'true'; auto.setAttribute('aria-pressed', String(on)); auto.textContent = on ? 'Stop the swab' : 'Let the swab work'; controller.auto(on); };
    root.addEventListener('auto', (e) => { const on = (e as CustomEvent<boolean>).detail; auto.setAttribute('aria-pressed', String(on)); auto.textContent = on ? 'Stop the swab' : 'Let the swab work'; });
    const back = document.getElementById('restore-back')!;
    back.title = 'Leave; the step stays ready';
    back.onclick = () => {
      if (meltStarted) { let after = ''; try { after = root.querySelector('canvas')?.toDataURL() ?? ''; } catch { /* the reward still works if a browser cannot snapshot */ } this.finishStep(a, 'clean', { before: controller.before, after }); return; }
      this.finish(); if (this.direct) this.backToOrigin(); else this.room();
    };
  }

  private find(a: Art, img: HTMLImageElement): void {
    const grid = gridFor(img.naturalWidth, img.naturalHeight, 5), scores = this.detailScores(img, grid.cols, grid.rows), cells = pickDetails(scores, grid.cols, 3);
    const found = new Set<number>(); let misses = 0, index = 0;
    const draw = () => {
      const cell = cells[index]!, x = cell % grid.cols, y = Math.floor(cell / grid.cols), src = document.createElement('canvas');
      const closeAspect = (img.naturalWidth / img.naturalHeight) / (grid.cols / grid.rows);
      src.width = 180; src.height = Math.max(90, Math.min(260, Math.round(180 / closeAspect))); const sx = img.naturalWidth * x / grid.cols, sy = img.naturalHeight * y / grid.rows;
      src.getContext('2d')!.drawImage(img, sx, sy, img.naturalWidth / grid.cols, img.naturalHeight / grid.rows, 0, 0, src.width, src.height);
      this.host.card(`<section class="restore-step find-step"><h2>Find the details</h2><p>Where is this on the painting? <b>${index + 1} of 3</b></p><div class="find-layout"><div class="find-board" style="--cols:${grid.cols};--rows:${grid.rows};aspect-ratio:${img.naturalWidth}/${img.naturalHeight}"><img src="${this.host.base}${a.file}" alt="${safe(a.title)}">${cells.map((target, i) => found.has(i) ? `<i class="find-found" data-detail="${i}" style="--x:${target % grid.cols};--y:${Math.floor(target / grid.cols)}">${i + 1}</i>` : misses >= 4 && i === index ? `<i class="find-hint-target" style="--x:${target % grid.cols};--y:${Math.floor(target / grid.cols)}" aria-label="Hint"></i>` : '').join('')}${Array.from({ length: grid.cols * grid.rows }, (_, i) => `<button style="--x:${i % grid.cols};--y:${Math.floor(i / grid.cols)}" aria-label="Place ${i % grid.cols + 1}, row ${Math.floor(i / grid.cols) + 1}" data-find-cell="${i}" ${found.has(cells.indexOf(i)) ? 'disabled' : ''}></button>`).join('')}</div><div class="magnifier"><canvas width="${src.width}" height="${src.height}" aria-label="Close-up of the painting"></canvas><b>Close-up</b></div></div><p id="find-hint" class="small" role="status">Tap the place you think it came from.</p><div class="row">${this.backButton()}</div></section>`, this.solid);
      const close = document.querySelector<HTMLCanvasElement>('.magnifier canvas')!; close.getContext('2d')!.drawImage(src, 0, 0);
      const status = document.getElementById('find-hint')!;
      status.textContent = found.size ? `Found ${found.size} of 3 details. ${misses >= 4 ? 'Look for the softly glowing square.' : misses >= 2 ? 'Compare the colours and shapes around the edges.' : ''}` : misses >= 4 ? 'Look for the softly glowing square.' : misses >= 2 ? 'A hint: compare the colours and shapes around the edges.' : 'Tap the place you think it came from.';
      for (const b of document.querySelectorAll<HTMLButtonElement>('[data-find-cell]')) b.onclick = () => {
        const tapped = Number(b.dataset.findCell), correct = tapped === cell;
        if (correct) {
          found.add(index); sounds.settle(index); draw();
          const lens = document.querySelector<HTMLElement>('.magnifier'), marker = document.querySelector<HTMLElement>(`.find-found[data-detail="${index}"]`);
          if (lens && marker && !document.body.classList.contains('calm') && typeof lens.animate === 'function') {
            document.querySelector<HTMLElement>('.find-layout')?.classList.add('finding');
            const from = lens.getBoundingClientRect(), to = marker.getBoundingClientRect(), dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
            const flight = this.flight = lens.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${dx}px,${dy}px) scale(.28)`, opacity: .15 }], { duration: 380, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
            flight.onfinish = () => { if (this.flight !== flight) return; this.flight = null; index++; if (index >= cells.length) { sounds.complete(); this.finishStep(a, 'find', { cells: { cols: grid.cols, rows: grid.rows, cells } }); } else draw(); };
          } else { index++; if (index >= cells.length) { sounds.complete(); this.finishStep(a, 'find', { cells: { cols: grid.cols, rows: grid.rows, cells } }); } else draw(); }
        } else { misses++; sounds.miss(); draw(); }
      };
      this.bindBack();
      document.querySelector<HTMLButtonElement>('[data-find-cell]:not(:disabled)')?.focus({ preventScroll: true });
    };
    draw();
  }

  private detailScores(img: HTMLImageElement, cols: number, rows: number): number[] {
    const c = document.createElement('canvas'); c.width = cols * 16; c.height = rows * 16;
    const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height).data;
    return Array.from({ length: cols * rows }, (_, n) => { const ox = n % cols * 16, oy = Math.floor(n / cols) * 16; let sum = 0, sum2 = 0, edge = 0; for (let y = 0; y < 16; y++) for (let z = 0; z < 16; z++) { const i = ((oy + y) * c.width + ox + z) * 4, v = d[i]! * .3 + d[i + 1]! * .59 + d[i + 2]! * .11, j = i + 4, k = i + c.width * 4; sum += v; sum2 += v * v; edge += Math.abs(v - (z < 15 ? d[j]! * .3 + d[j + 1]! * .59 + d[j + 2]! * .11 : v)) + Math.abs(v - (y < 15 ? d[k]! * .3 + d[k + 1]! * .59 + d[k + 2]! * .11 : v)); } return sum2 / 256 - (sum / 256) ** 2 + edge / 512; });
  }

  private finishStep(a: Art, step: Step, extra?: { before?: string; after?: string; cells?: { cols: number; rows: number; cells: number[] } }): void {
    this.finish();
    const state = finish(this.state(), a.id, extra?.cells);
    this.host.keep(state); sounds.stamp();
    const done = doneOf(state, a.id), restored = done >= RESTORED, stamp = restored ? 'Restored' : MARKS[step];
    const second = restored && a.facts?.[1] ? `<p>${safe(a.facts[1])}</p>${this.host.hung()[a.id] === 'gold' ? '<p>This fact was already on the gold-frame label; restoration adds the museum.</p>' : ''}` : '';
    const compare = extra?.before && extra.after ? `<label class="restore-compare"><span>Before</span><input type="range" min="0" max="100" value="50" aria-label="Compare before and after"><span>After</span><figure><img class="before" src="${extra.before}" alt="Before cleaning"><img class="after" src="${extra.after}" alt="After cleaning"></figure></label>` : '';
    const detailGrid = extra?.cells;
    const details = detailGrid ? `<div class="restore-detail-tiles">${detailGrid.cells.map((cell, i) => `<figure><div style="background-image:url('${this.host.base}${a.file}');background-size:${detailGrid.cols * 100}% ${detailGrid.rows * 100}%;background-position:${(cell % detailGrid.cols) / (detailGrid.cols - 1) * 100}% ${Math.floor(cell / detailGrid.cols) / (detailGrid.rows - 1) * 100}%" role="img" aria-label="Detail ${i + 1}"></div></figure>`).join('')}</div>` : '';
    const reward = `<section class="restore-reward"><h2>${restored ? 'Painting restored' : `${STEP_NAMES[step]} complete`}</h2><div class="restore-stamp">${stamp}</div><figure class="restore-preview"><img src="${this.host.base}${a.file}" alt="${safe(a.title)}"></figure>${compare}${details}${a.facts?.[0] ? `<p>${safe(a.facts[0])}</p>` : ''}${restored ? `${second}<p>Museum: ${safe(a.museum ?? 'Not listed')}.</p>` : ''}<div class="row">${state.ready > 0 && done < RESTORED ? '<button class="quiet" id="restore-next">Next step</button>' : ''}<button class="quiet" id="restore-reward-gallery">Gallery label</button><button class="big-btn" id="restore-done">Done</button></div></section>`;
    this.host.card(reward, this.solid);
    const range = document.querySelector<HTMLInputElement>('.restore-compare input');
    range?.addEventListener('input', () => { const after = document.querySelector<HTMLElement>('.restore-compare .after'); if (after) after.style.clipPath = `inset(0 ${100 - Number(range.value)}% 0 0)`; });
    const next = document.getElementById('restore-next'); if (next) next.onclick = () => void this.begin(a.id);
    document.getElementById('restore-reward-gallery')!.onclick = () => this.label(a.id, () => this.backToOrigin());
    document.getElementById('restore-done')!.onclick = () => this.backToOrigin();
    document.getElementById('restore-done')!.focus();
  }

  private backToOrigin(): void { this.finish(); this.opened = false; document.body.classList.remove('restore-light'); this.returnTo(); }
}

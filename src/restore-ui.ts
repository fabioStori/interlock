import { sounds, unlockAudio } from './audio/sounds';
import { doneOf, finish, gridFor, pickDetails, seedOf, STEP_MARKS, STEP_NAMES, type RestoreState, type Step } from './core/restore';
import { makeCut, makeRng } from './core/cut';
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

const STEPS: Step[] = ['clean', 'find', 'mend'];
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
    const waiting = ordered.filter((a) => doneOf(state, a.id) < 3).sort((a, b) => doneOf(state, b.id) - doneOf(state, a.id));
    const restored = ordered.filter((a) => doneOf(state, a.id) === 3);
    const shown = this.tab === 'waiting' ? waiting : restored;
    const tiles = shown.map((a) => {
      const done = doneOf(state, a.id), next = STEPS[done];
      return `<button class="restore-tile" data-restore-painting="${safe(a.id)}"><span class="restore-thumb${done ? '' : ' amber'}${done === 3 ? ' restored' : ''}"><img src="${this.host.base}${a.file}" alt="" loading="lazy"></span><span class="restore-dots">${STEPS.map((s, i) => `<i class="${i < done ? 'done' : ''}" aria-label="${MARKS[s]}">${i < done ? '●' : '○'}</i>`).join('')}</span><b>${safe(a.title)}</b><small>${next ? STEP_NAMES[next] : 'Restored'}</small></button>`;
    }).join('');
    const message = !ordered.length ? '<p>Reach a goal in a campaign, a Custom painting or the Daily to hang a painting. Then it can be restored here.</p>' : !waiting.length && this.tab === 'waiting' ? '<p>Every painting you have hung is restored. Hang another to go on.</p>' : !shown.length ? '<p>No restored paintings yet. Finish all three steps to see them here.</p>' : '';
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
    else if (step === 'find') this.find(a, img);
    else this.mend(a, img);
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

  private mend(a: Art, img: HTMLImageElement): void {
    const rows = 3, cols = 4, cut = makeCut(rows, cols, seedOf(a.id)), n = rows * cols;
    const slots = Array.from({ length: n }, (_, i) => i), rng = makeRng(seedOf(a.id) ^ 0x6d656e64);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [slots[i], slots[j]] = [slots[j]!, slots[i]!]; }
    const pos = Array.from({ length: n }, (_, i) => ({ x: slots[i]! % cols, y: rows + Math.floor(slots[i]! / cols), placed: false }));
    const ghost = document.createElement('canvas'); ghost.width = Math.min(900, img.naturalWidth); ghost.height = Math.max(1, Math.round(ghost.width * img.naturalHeight / img.naturalWidth));
    const gx = ghost.getContext('2d', { willReadFrequently: true })!; gx.drawImage(img, 0, 0, ghost.width, ghost.height);
    const grey = gx.getImageData(0, 0, ghost.width, ghost.height);
    for (let i = 0; i < grey.data.length; i += 4) { const g = (grey.data[i]! * .3 + grey.data[i + 1]! * .59 + grey.data[i + 2]! * .11) * .62; grey.data[i] = g; grey.data[i + 1] = g; grey.data[i + 2] = g; grey.data[i + 3] = 255; }
    gx.putImageData(grey, 0, 0);
    let canvas!: HTMLCanvasElement, ctx!: CanvasRenderingContext2D, boardX = 8, boardY = 8, boardW = 0, boardH = 0, cellW = 0, cellH = 0, active = -1, dx = 0, dy = 0;
    const draw = () => {
      const host = document.getElementById('mend-stage')!;
      if (!canvas) { canvas = document.createElement('canvas'); canvas.className = 'mend-canvas'; canvas.setAttribute('role', 'application'); canvas.setAttribute('aria-label', 'Jigsaw pieces to mend the painting'); host.append(canvas); ctx = canvas.getContext('2d')!; }
      const width = Math.max(1, host.clientWidth), dpr = quality.light ? 1 : Math.min(2, devicePixelRatio || 1);
      boardW = width - 16; boardH = boardW * img.naturalHeight / img.naturalWidth; cellW = boardW / cols; cellH = boardH / rows;
      canvas.style.width = `${width}px`; canvas.style.height = `${boardH + cellH * 3 + 28}px`; canvas.width = Math.round(width * dpr); canvas.height = Math.round((boardH + cellH * 3 + 28) * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, boardH + cellH * 3 + 28);
      ctx.globalAlpha = .3; ctx.drawImage(ghost, boardX, boardY, boardW, boardH); ctx.globalAlpha = 1; ctx.strokeStyle = 'rgba(60,55,47,.42)'; ctx.lineWidth = 1;
      for (let i = 0; i < n; i++) {
        const r = Math.floor(i / cols), c = i % cols, p = pos[i]!;
        if (p.placed) continue;
        const ox = p.x - c, oy = p.y - r, polygon = cut.polygons[i]!;
        ctx.save(); ctx.translate(ox * cellW, oy * cellH); ctx.beginPath(); polygon.forEach(([x, y], j) => j ? ctx.lineTo(boardX + x * cellW, boardY + y * cellH) : ctx.moveTo(boardX + x * cellW, boardY + y * cellH)); ctx.closePath(); ctx.shadowColor = 'rgba(0,0,0,.34)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2; ctx.clip(); ctx.drawImage(img, boardX, boardY, boardW, boardH); ctx.shadowColor = 'transparent'; ctx.strokeStyle = '#f6eee0'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
      }
      if (pos.every((p) => p.placed)) { ctx.globalAlpha = .18; ctx.fillStyle = '#fff5ca'; ctx.fillRect(boardX, boardY, boardW, boardH); ctx.globalAlpha = 1; }
    };
    this.host.card(`<section class="restore-step mend-step"><h2>Mend the canvas</h2><p>Set each piece over its place in the grey painting.</p><div id="mend-stage" class="mend-stage"></div><p class="small" role="status" id="mend-status">Drag a piece into the outline, or set the next piece.</p><div class="row"><button class="quiet" id="mend-set">Set a piece</button>${this.backButton()}</div></section>`, this.solid);
    draw();
    let timer = 0, completed = false;
    const celebrate = () => {
      if (completed) return;
      completed = true;
      sounds.complete();
      document.getElementById('mend-stage')?.classList.add('mended');
      timer = window.setTimeout(() => this.finishStep(a, 'mend'), 580);
    };
    const point = (e: PointerEvent) => { const b = canvas.getBoundingClientRect(); return { x: (e.clientX - b.left) * canvas.clientWidth / b.width, y: (e.clientY - b.top) * canvas.clientHeight / b.height }; };
    canvas.onpointerdown = (e) => { const p = point(e); active = -1; for (let i = n - 1; i >= 0; i--) { const q = pos[i]!; if (!q.placed && p.x >= boardX + q.x * cellW - 5 && p.x <= boardX + (q.x + 1) * cellW + 5 && p.y >= boardY + q.y * cellH - 5 && p.y <= boardY + (q.y + 1) * cellH + 5) { active = i; dx = p.x - (boardX + q.x * cellW); dy = p.y - (boardY + q.y * cellH); canvas.setPointerCapture(e.pointerId); sounds.pick(); break; } } };
    canvas.onpointermove = (e) => { if (active < 0) return; const p = point(e), i = active; pos[i]!.x = Math.max(-0.15, Math.min(cols - 0.85, (p.x - dx - boardX) / cellW)); pos[i]!.y = Math.max(-0.15, Math.min(rows + 2.85, (p.y - dy - boardY) / cellH)); draw(); };
    const announcePieces = () => { const count = pos.filter((p) => p.placed).length; if (count && (count % 3 === 0 || count === n)) { const status = document.getElementById('mend-status'); if (status) status.textContent = `${count} of ${n} pieces set.`; } };
    canvas.onpointerup = () => { if (active < 0) return; const i = active, c = i % cols, r = Math.floor(i / cols), p = pos[i]!; if (Math.hypot((p.x - c) * cellW, (p.y - r) * cellH) < Math.min(cellW, cellH) * .3) { p.x = c; p.y = r; p.placed = true; sounds.join(1); } else sounds.drop(); active = -1; draw(); announcePieces(); if (pos.every((v) => v.placed)) celebrate(); };
    canvas.onpointercancel = () => { active = -1; draw(); };
    document.getElementById('mend-set')!.onclick = () => { const i = pos.findIndex((p) => !p.placed); if (i < 0) return; pos[i]!.x = i % cols; pos[i]!.y = Math.floor(i / cols); pos[i]!.placed = true; sounds.join(1); draw(); announcePieces(); if (pos.every((p) => p.placed)) celebrate(); };
    this.bindBack();
    const resize = new ResizeObserver(draw); resize.observe(document.getElementById('mend-stage')!);
    this.stopAttempt = () => { resize.disconnect(); if (timer) clearTimeout(timer); };
    document.getElementById('mend-set')!.focus({ preventScroll: true });
  }

  private finishStep(a: Art, step: Step, extra?: { before?: string; after?: string; cells?: { cols: number; rows: number; cells: number[] } }): void {
    this.finish();
    const state = finish(this.state(), a.id, extra?.cells);
    this.host.keep(state); sounds.stamp();
    const done = doneOf(state, a.id), restored = done === 3, stamp = MARKS[step];
    const second = restored && a.facts?.[1] ? `<p>${safe(a.facts[1])}</p>${this.host.hung()[a.id] === 'gold' ? '<p>This fact was already on the gold-frame label; restoration adds the museum.</p>' : ''}` : '';
    const compare = extra?.before && extra.after ? `<label class="restore-compare"><span>Before</span><input type="range" min="0" max="100" value="50" aria-label="Compare before and after"><span>After</span><figure><img class="before" src="${extra.before}" alt="Before cleaning"><img class="after" src="${extra.after}" alt="After cleaning"></figure></label>` : '';
    const detailGrid = extra?.cells;
    const details = detailGrid ? `<div class="restore-detail-tiles">${detailGrid.cells.map((cell, i) => `<figure><div style="background-image:url('${this.host.base}${a.file}');background-size:${detailGrid.cols * 100}% ${detailGrid.rows * 100}%;background-position:${(cell % detailGrid.cols) / (detailGrid.cols - 1) * 100}% ${Math.floor(cell / detailGrid.cols) / (detailGrid.rows - 1) * 100}%" role="img" aria-label="Detail ${i + 1}"></div></figure>`).join('')}</div>` : '';
    const reward = `<section class="restore-reward"><h2>${restored ? 'Painting restored' : `${STEP_NAMES[step]} complete`}</h2><div class="restore-stamp">${stamp}</div><figure class="restore-preview"><img src="${this.host.base}${a.file}" alt="${safe(a.title)}"></figure>${compare}${details}${a.facts?.[0] ? `<p>${safe(a.facts[0])}</p>` : ''}${restored ? `${second}<p>Museum: ${safe(a.museum ?? 'Not listed')}.</p>` : ''}<div class="row">${state.ready > 0 && done < 3 ? '<button class="quiet" id="restore-next">Next step</button>' : ''}<button class="quiet" id="restore-reward-gallery">Gallery label</button><button class="big-btn" id="restore-done">Done</button></div></section>`;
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

// Find the details: a brass loupe goes over the painting, magnifying what is under it. Its rim warms as it nears the
// place a close-up came from and turns gold over it; there a press (or lifting a finger) pins it. Pins drop in, a gold
// thread outlines the place, and quick finds build a streak. The grid of buttons under the loupe keeps keys, screen
// readers and plain clicks working.
import { sounds } from './audio/sounds';

export interface FindEvents {
  /** All three found, with the cells in the order found. */
  done(cells: number[]): void;
}
export interface Finding { stop(): void }

/** How much the loupe magnifies. */
const ZOOM = 2.5;
/** A quick find, for the streak, in ms. */
const QUICK = 7000;

const rim = (warm: number, on: boolean): string => {
  if (on) return '#ffd24a';
  const cool = [138, 122, 98], hot = [232, 132, 58];
  return `rgb(${cool.map((c, i) => Math.round(c + (hot[i]! - c) * warm)).join(',')})`;
};

/** Draws the part of `img` around (u, v), in image pixels, magnified, into a round lens canvas. */
function lens(ctx: CanvasRenderingContext2D, img: HTMLImageElement, u: number, v: number, sw: number, sh: number): void {
  const cw = ctx.canvas.width, ch = ctx.canvas.height, iw = img.naturalWidth, ih = img.naturalHeight;
  ctx.fillStyle = '#2a2420';
  ctx.fillRect(0, 0, cw, ch);
  // Clip the source to the picture: Safari draws nothing when a source rectangle leaves the image.
  let x0 = u - sw / 2, y0 = v - sh / 2, x1 = x0 + sw, y1 = y0 + sh;
  const dx0 = x0 < 0 ? (-x0 / sw) * cw : 0, dy0 = y0 < 0 ? (-y0 / sh) * ch : 0;
  const dx1 = x1 > iw ? cw - ((x1 - iw) / sw) * cw : cw, dy1 = y1 > ih ? ch - ((y1 - ih) / sh) * ch : ch;
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(iw, x1); y1 = Math.min(ih, y1);
  if (x1 > x0 && y1 > y0 && dx1 > dx0 && dy1 > dy0) ctx.drawImage(img, x0, y0, x1 - x0, y1 - y0, dx0, dy0, dx1 - dx0, dy1 - dy0);
}

/** Fills a close-up canvas with one cell of the painting; `tight` crops to its middle, for a harder last detail. */
export function closeUp(canvas: HTMLCanvasElement, img: HTMLImageElement, cell: number, cols: number, rows: number, tight: boolean): void {
  const x = cell % cols, y = Math.floor(cell / cols), cw = img.naturalWidth / cols, ch = img.naturalHeight / rows;
  const k = tight ? 0.6 : 1, sw = cw * k, sh = ch * k, sx = x * cw + (cw - sw) / 2, sy = y * ch + (ch - sh) / 2;
  const aspect = sw / sh;
  canvas.width = 220;
  canvas.height = Math.max(110, Math.min(300, Math.round(220 / aspect)));
  canvas.getContext('2d')!.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
}

export function findDetails(root: HTMLElement, img: HTMLImageElement, cells: readonly number[], cols: number, rows: number, on: FindEvents): Finding {
  const wrap = root.querySelector<HTMLElement>('.find-wrap')!, board = root.querySelector<HTMLElement>('.find-board')!;
  const loupe = root.querySelector<HTMLElement>('.loupe')!, glass = loupe.querySelector('canvas')!, lctx = glass.getContext('2d')!;
  const card = root.querySelector<HTMLElement>('.find-card')!, close = card.querySelector('canvas')!;
  const threads = root.querySelector<SVGSVGElement>('.find-threads')!, status = root.querySelector<HTMLElement>('#find-hint')!;
  const count = root.querySelector<HTMLElement>('#find-count')!, streakTag = root.querySelector<HTMLElement>('#find-streak')!;
  const calm = document.body.classList.contains('calm');
  const found: number[] = [], timers = new Set<number>();
  let index = 0, misses = 0, streak = 0, lastFound = performance.now(), opened = performance.now(), level = -1, lastTone = 0;
  let at: { x: number; y: number } | null = null, raf = 0, touchedAt = 0, busy = false, stopped = false;
  const later = (f: () => void, ms: number) => { const t = window.setTimeout(() => { timers.delete(t); if (!stopped) f(); }, ms); timers.add(t); };

  const target = () => cells[index]!;
  const helped = () => misses >= 3 || performance.now() - opened > 15000;
  function showCard(): void { closeUp(close, img, target(), cols, rows, index === cells.length - 1); }
  function say(text: string): void { status.textContent = text; }

  /** Where the loupe looks, as 0..1 of the board. */
  function place(x: number, y: number): void {
    at = { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) };
    if (!raf) raf = requestAnimationFrame(drawLoupe);
  }
  function drawLoupe(): void {
    raf = 0;
    if (!at || stopped) return;
    const b = board.getBoundingClientRect(), w = wrap.getBoundingClientRect(), d = loupe.offsetWidth || 120;
    loupe.hidden = false;
    loupe.style.transform = `translate(${b.left - w.left + at.x * b.width - d / 2}px, ${b.top - w.top + at.y * b.height - d / 2}px)`;
    const ratio = Math.min(2, devicePixelRatio || 1);
    if (glass.width !== Math.round(d * ratio)) glass.width = glass.height = Math.round(d * ratio);
    const sw = (d / b.width) * img.naturalWidth / ZOOM, sh = (d / b.height) * img.naturalHeight / ZOOM;
    lens(lctx, img, at.x * img.naturalWidth, at.y * img.naturalHeight, sw, sh);
    if (index >= cells.length) return;
    // Warmth: how near the loupe is to the place, in cells.
    const t = target(), cx = (t % cols + 0.5) / cols, cy = (Math.floor(t / cols) + 0.5) / rows;
    const on = Math.floor(at.x * cols) === t % cols && Math.floor(at.y * rows) === Math.floor(t / cols);
    const dist = Math.hypot((at.x - cx) * cols, (at.y - cy) * rows), reach = helped() ? 4 : 2.5;
    const warm = on ? 1 : Math.max(0, Math.min(0.85, 1 - (dist - 0.5) / reach));
    loupe.style.setProperty('--rim', rim(warm, on));
    loupe.style.setProperty('--glow', String(on ? 1 : warm * 0.7));
    loupe.classList.toggle('on', on);
    const next = on ? 4 : Math.floor(warm * 4);
    const now = performance.now();
    if (next > level && next > 0 && now - lastTone > 110) { sounds.warm(next); lastTone = now; }
    level = next;
  }

  function pin(cell: number, n: number): void {
    const x = cell % cols, y = Math.floor(cell / cols);
    const mark = document.createElement('i');
    mark.className = 'find-pin';
    mark.dataset.detail = String(n);
    mark.style.setProperty('--x', String(x));
    mark.style.setProperty('--y', String(y));
    mark.textContent = String(n + 1);
    board.append(mark);
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', String(x + 0.06)); rect.setAttribute('y', String(y + 0.06));
    rect.setAttribute('width', '0.88'); rect.setAttribute('height', '0.88');
    rect.setAttribute('pathLength', '1');
    rect.setAttribute('vector-effect', 'non-scaling-stroke');
    threads.append(rect);
    root.querySelector<HTMLElement>(`.find-slots i:nth-child(${n + 1})`)?.classList.add('done');
  }

  function check(cell: number): void {
    if (busy || stopped || index >= cells.length) return;
    if (cell !== target()) {
      misses++;
      sounds.miss();
      loupe.classList.remove('nope'); void loupe.offsetWidth; loupe.classList.add('nope');
      if (misses >= 5) board.querySelector('.find-hint-target')?.removeAttribute('hidden');
      say(misses >= 5 ? 'Look for the softly glowing square.' : misses >= 2 ? 'Not there. Watch the rim of the loupe: it warms as it nears the place.' : 'Not there. Look a little more.');
      if (misses >= 5) showHint();
      return;
    }
    const now = performance.now();
    streak = index > 0 && now - lastFound < QUICK ? streak + 1 : 1;
    lastFound = now;
    found.push(cell);
    sounds.pin();
    pin(cell, index);
    board.querySelector('.find-hint-target')?.remove();
    index++;
    misses = 0;
    opened = now;
    level = -1;
    if (streak >= 2) {
      streakTag.hidden = false;
      streakTag.textContent = `Streak ×${streak}`;
      streakTag.classList.remove('pop'); void streakTag.offsetWidth; streakTag.classList.add('pop');
      if (streak >= 3 && !calm) sparkle(cell);
      sounds.settle(streak + 2);
    }
    if (index >= cells.length) {
      count.textContent = '3 of 3';
      card.classList.add('flip');
      say('All three details found.');
      busy = true;
      later(() => { sounds.complete(); on.done(found); }, calm ? 250 : 900);
      return;
    }
    count.textContent = `${index + 1} of 3`;
    say(`Found ${index} of 3. ${index === cells.length - 1 ? 'The last one is a closer look.' : 'Here is the next close-up.'}`);
    if (calm) { showCard(); return; }
    card.classList.add('flip');
    later(() => { showCard(); card.classList.remove('flip'); }, 260);
  }

  function showHint(): void {
    if (board.querySelector('.find-hint-target')) return;
    const t = target(), h = document.createElement('i');
    h.className = 'find-hint-target';
    h.setAttribute('aria-label', 'Hint');
    h.style.setProperty('--x', String(t % cols));
    h.style.setProperty('--y', String(Math.floor(t / cols)));
    board.append(h);
  }

  function sparkle(cell: number): void {
    for (let k = 0; k < 8; k++) {
      const s = document.createElement('i');
      s.className = 'find-spark';
      s.style.setProperty('--x', String(cell % cols));
      s.style.setProperty('--y', String(Math.floor(cell / cols)));
      s.style.setProperty('--a', `${k * 45}deg`);
      board.append(s);
      later(() => s.remove(), 700);
    }
  }

  // ---- pointer: a mouse looks by hovering and clicks; a finger holds the loupe just above itself and lifts to check
  const point = (e: PointerEvent, lift: boolean) => {
    const b = board.getBoundingClientRect(), up = lift ? (loupe.offsetWidth || 120) * 0.8 : 0;
    return { x: (e.clientX - b.left) / b.width, y: (e.clientY - up - b.top) / b.height };
  };
  const cellAt = (p: { x: number; y: number }) => Math.min(cols - 1, Math.floor(p.x * cols)) + Math.min(rows - 1, Math.floor(p.y * rows)) * cols;
  let touching = false;
  wrap.onpointermove = (e) => {
    if (e.pointerType === 'mouse') { const p = point(e, false); if (p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1) place(p.x, p.y); return; }
    if (touching) { const p = point(e, true); place(p.x, p.y); }
  };
  wrap.onpointerleave = (e) => { if (e.pointerType === 'mouse') { at = null; loupe.hidden = true; } };
  wrap.onpointerdown = (e) => {
    if (e.pointerType === 'mouse') return;
    touching = true;
    try { wrap.setPointerCapture(e.pointerId); } catch { /* the loupe still follows */ }
    const p = point(e, true); place(p.x, p.y);
  };
  wrap.onpointerup = (e) => {
    if (e.pointerType === 'mouse' || !touching) return;
    touching = false;
    touchedAt = performance.now();
    const p = point(e, true);
    place(p.x, p.y);
    check(cellAt({ x: Math.max(0, Math.min(0.999, p.x)), y: Math.max(0, Math.min(0.999, p.y)) }));
  };
  wrap.onpointercancel = () => { touching = false; };
  for (const b of board.querySelectorAll<HTMLButtonElement>('[data-find-cell]')) {
    const cell = Number(b.dataset.findCell);
    b.onclick = () => { if (performance.now() - touchedAt < 500) return; check(cell); };
    b.onfocus = () => { if (b.matches(':focus-visible')) place((cell % cols + 0.5) / cols, (Math.floor(cell / cols) + 0.5) / rows); };
  }
  const watch = new ResizeObserver(() => { if (at) place(at.x, at.y); });
  watch.observe(board);
  const nudge = window.setInterval(() => { if (!stopped && index < cells.length && performance.now() - opened > 30000) showHint(); }, 2000);

  showCard();
  return {
    stop: () => { stopped = true; cancelAnimationFrame(raf); for (const t of timers) clearTimeout(t); clearInterval(nudge); watch.disconnect(); },
  };
}

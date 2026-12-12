// Retouch the losses: small places where the paint has fallen away show the white ground. For each, a few real pigments
// are set out; drops mix on the palette (as paint mixes, not as light), the close-up shows the mix in the hole, and a
// dab fills it. A match the eye cannot tell from the paint around it lets the painting show through again.
import { sounds } from './audio/sounds';
import { difference, grade, hint, losses, mix, MOST_DROPS, MOST_ON_PALETTE, palette, seeded, type Palette, type Rgb } from './core/retouch';

export interface RetouchEvents { done(notes: string[]): void }
export interface Retouching { stop(): void }

/** How many losses a painting has. */
export const LOSSES = 4;
const GROUND: Rgb = [244, 239, 228];
const GRADE_WORDS = { invisible: 'Invisible', close: 'Close', visible: 'Visible' } as const;
const css = (c: Rgb): string => `rgb(${c[0]},${c[1]},${c[2]})`;

interface Loss { x: number; y: number; r: number; shape: number[]; around: Rgb; set: Palette; dabbed: Rgb | null; matched: boolean }

/** An irregular outline: a radius scale for each of 14 angles. */
const outline = (rng: () => number): number[] => Array.from({ length: 14 }, () => 0.7 + rng() * 0.5);

function trace(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, shape: readonly number[]): void {
  ctx.beginPath();
  const n = shape.length, at = (i: number) => { const a = (i / n) * Math.PI * 2, k = r * shape[(i + n) % n]!; return [x + Math.cos(a) * k, y + Math.sin(a) * k] as const; };
  const [sx, sy] = at(0);
  ctx.moveTo((sx + at(-1)[0]) / 2, (sy + at(-1)[1]) / 2);
  for (let i = 0; i < n; i++) { const [px, py] = at(i), [qx, qy] = at(i + 1); ctx.quadraticCurveTo(px, py, (px + qx) / 2, (py + qy) / 2); }
  ctx.closePath();
}

/** The mean colour of a ring of paint around (x, y) in the image data. */
function ring(d: ImageData, x: number, y: number, r: number): Rgb {
  const sum: [number, number, number] = [0, 0, 0]; let n = 0;
  for (let yy = Math.floor(y - r * 2); yy <= y + r * 2; yy++) for (let xx = Math.floor(x - r * 2); xx <= x + r * 2; xx++) {
    const k = Math.hypot(xx - x, yy - y);
    if (k < r * 1.25 || k > r * 2 || xx < 0 || yy < 0 || xx >= d.width || yy >= d.height) continue;
    const i = (yy * d.width + xx) * 4; sum[0] += d.data[i]!; sum[1] += d.data[i + 1]!; sum[2] += d.data[i + 2]!; n++;
  }
  return (n ? sum.map((v) => Math.round(v / n)) : [128, 128, 128]) as unknown as Rgb;
}

/** Runs the step in `root` (a .retouch-step holding the board, close-up, palette and buttons). */
export function retouchLosses(root: HTMLElement, img: HTMLImageElement, seed: number, events: RetouchEvents): Retouching {
  const board = root.querySelector<HTMLCanvasElement>('.retouch-board')!, near = root.querySelector<HTMLCanvasElement>('.retouch-near')!;
  const paintsEl = root.querySelector<HTMLElement>('.retouch-paints')!, status = root.querySelector<HTMLElement>('#retouch-status')!;
  const meter = root.querySelector<HTMLElement>('#retouch-meter')!, gradeEl = root.querySelector<HTMLElement>('#retouch-grade')!, countEl = root.querySelector<HTMLElement>('#retouch-count')!;
  const dab = root.querySelector<HTMLButtonElement>('#retouch-dab')!, wipe = root.querySelector<HTMLButtonElement>('#retouch-wipe')!, undo = root.querySelector<HTMLButtonElement>('#retouch-undo')!, next = root.querySelector<HTMLButtonElement>('#retouch-next')!;
  const scale = Math.min(1, 900 / img.naturalWidth), w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
  board.width = w; board.height = h;
  const bx = board.getContext('2d', { willReadFrequently: true })!;
  bx.drawImage(img, 0, 0, w, h);
  const original = bx.getImageData(0, 0, w, h);
  const rng = seeded(seed ^ 0x5eed), r = Math.max(9, Math.min(w, h) * 0.035);
  const list: Loss[] = losses(seeded(seed), LOSSES).map((p) => {
    const x = p.x * w, y = p.y * h, around = ring(original, x, y, r);
    return { x, y, r, shape: outline(rng), around, set: palette(around, rng), dabbed: null, matched: false };
  });
  let current = 0, drops: number[] = [], history: number[] = [], stopped = false, timer = 0, frame = 0, pulse = 0;

  const loss = (): Loss => list[current]!;
  const mixed = (): Rgb => (drops.some((n) => n > 0) ? mix(loss().set.paints.map((p) => p.rgb), drops) : GROUND);
  const say = (text: string): void => { status.textContent = text; };

  function fillLoss(ctx: CanvasRenderingContext2D, l: Loss, k = 1, ox = 0, oy = 0, live?: Rgb): void {
    ctx.save();
    trace(ctx, (l.x - ox) * k, (l.y - oy) * k, l.r * k, l.shape);
    if (l.matched) { ctx.clip(); ctx.drawImage(img, -ox * k, -oy * k, w * k, h * k); ctx.restore(); return; }
    ctx.fillStyle = css(live ?? l.dabbed ?? GROUND); ctx.fill();
    if (!live && !l.dabbed) { ctx.clip(); ctx.strokeStyle = '#b9ae9a'; ctx.lineWidth = Math.max(1, k * 0.8); for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo((l.x - ox - l.r) * k, (l.y - oy + i * l.r * 0.4) * k); ctx.lineTo((l.x - ox + l.r) * k, (l.y - oy + i * l.r * 0.4 + l.r * 0.3) * k); ctx.stroke(); } }
    ctx.restore();
    ctx.save(); trace(ctx, (l.x - ox) * k, (l.y - oy) * k, l.r * k, l.shape); ctx.strokeStyle = l.dabbed || live ? '#0003' : '#7a6a5288'; ctx.lineWidth = Math.max(1, k * 0.7); ctx.stroke(); ctx.restore();
  }

  function drawBoard(): void {
    bx.putImageData(original, 0, 0);
    list.forEach((l, i) => fillLoss(bx, l, 1, 0, 0, i === current && !l.matched && drops.some((n) => n > 0) ? mixed() : undefined));
    const l = loss();
    if (!l.matched) {
      bx.save(); bx.strokeStyle = '#ffd24a'; bx.lineWidth = 2.5; bx.globalAlpha = 0.55 + 0.45 * Math.sin(pulse);
      bx.beginPath(); bx.arc(l.x, l.y, l.r * 1.9, 0, Math.PI * 2); bx.stroke(); bx.restore();
    }
  }

  // the painting with its losses as they stand, padded so a close-up near an edge stays inside it (Safari draws nothing otherwise)
  const pad = Math.ceil(r * 3), plain = document.createElement('canvas');
  plain.width = w + pad * 2; plain.height = h + pad * 2;
  const px = plain.getContext('2d')!;
  function drawPlain(): void {
    px.fillStyle = '#2a2420'; px.fillRect(0, 0, plain.width, plain.height);
    px.putImageData(original, pad, pad);
    list.forEach((l) => fillLoss(px, l, 1, -pad, -pad));
  }

  function drawNear(): void {
    const l = loss(), size = near.width, view = l.r * 4.5, k = size / view, ox = l.x - view / 2, oy = l.y - view / 2, nx = near.getContext('2d')!;
    drawPlain();
    nx.drawImage(plain, ox + pad, oy + pad, view, view, 0, 0, size, size);
    if (!l.matched && drops.some((n) => n > 0)) fillLoss(nx, l, k, ox, oy, mixed());
  }

  function show(): void {
    const l = loss(), m = mixed(), any = drops.some((n) => n > 0), d = difference(m, l.set.target), g = grade(d);
    for (const [i, b] of [...paintsEl.querySelectorAll<HTMLButtonElement>('[data-paint]')].entries()) {
      const n = drops[i] ?? 0, total = drops.reduce((s, v) => s + v, 0);
      b.querySelector('b')!.textContent = n ? '●'.repeat(n) : '';
      b.disabled = l.matched || n >= MOST_DROPS || total >= MOST_ON_PALETTE;
      b.setAttribute('aria-label', `${l.set.paints[i]!.name}: ${n} ${n === 1 ? 'drop' : 'drops'}`);
    }
    meter.style.transform = `scaleX(${any ? Math.max(0.04, 1 - d / 30) : 0})`;
    meter.className = any ? g : '';
    gradeEl.textContent = l.matched ? 'Invisible' : any ? `${GRADE_WORDS[g]}${g === 'invisible' ? '' : ` · ${hint(m, l.set.target)}`}` : 'No paint mixed';
    dab.disabled = l.matched || !any;
    wipe.disabled = undo.disabled = l.matched || !any;
    countEl.textContent = `${Math.min(LOSSES, list.filter((x) => x.matched || x.dabbed).length + (l.matched || l.dabbed ? 0 : 1))} of ${LOSSES}`;
    drawBoard(); drawNear();
  }

  function setOut(): void {
    const l = loss();
    paintsEl.innerHTML = l.set.paints.map((p, i) => `<button class="quiet" data-paint="${i}"><i style="background:${css(p.rgb)}"></i><span>${p.name}</span><b aria-hidden="true"></b></button>`).join('');
    for (const b of paintsEl.querySelectorAll<HTMLButtonElement>('[data-paint]')) b.onclick = () => add(Number(b.dataset.paint));
    drops = l.set.paints.map(() => 0); history = [];
    next.hidden = true;
    show();
  }

  function add(i: number): void {
    const total = drops.reduce((s, v) => s + v, 0);
    if (loss().matched || (drops[i] ?? 0) >= MOST_DROPS || total >= MOST_ON_PALETTE) { sounds.deny(); return; }
    drops[i]!++; history.push(i); sounds.drop(); show();
  }

  function dabIt(): void {
    const l = loss();
    if (l.matched || !drops.some((n) => n > 0)) return;
    const m = mixed(), d = difference(m, l.set.target), g = grade(d);
    if (g === 'invisible') {
      l.matched = true; l.dabbed = m; sounds.glint();
      say(`The loss is gone: the eye cannot find it. ${list.filter((x) => x.matched).length} of ${LOSSES} invisible.`);
      show();
      timer = window.setTimeout(() => moveOn(), 900);
      return;
    }
    l.dabbed = m; sounds.pick();
    say(g === 'close' ? `Close: it shows only from near. ${hint(m, l.set.target)}. Mix again and dab, or go to the next loss.` : `Still visible. ${hint(m, l.set.target)}. Wipe the palette or add drops, then dab again.`);
    next.hidden = false;
    show();
  }

  function moveOn(): void {
    if (stopped) return;
    const open = list.findIndex((x, i) => i > current && !x.matched && !x.dabbed), any = open >= 0 ? open : list.findIndex((x) => !x.matched && !x.dabbed);
    if (any < 0) { finishAll(); return; }
    current = any; say(`Loss ${current + 1}: mix the colour of the paint around it.`); setOut();
  }

  function finishAll(): void {
    if (stopped) return;
    stopped = true; cancelAnimationFrame(frame); clearTimeout(timer);
    const matched = list.filter((x) => x.matched).length;
    events.done([`Losses retouched invisibly: ${matched} of ${LOSSES}.`, matched === LOSSES ? 'Not one can be found, even from near.' : 'The others show only to a close look.']);
  }

  board.onclick = (e) => {
    const box = board.getBoundingClientRect(), x = (e.clientX - box.left) * (w / box.width), y = (e.clientY - box.top) * (h / box.height);
    const hit = list.findIndex((l) => Math.hypot(l.x - x, l.y - y) < l.r * 2);
    if (hit < 0) return;
    if (hit === current) { dabIt(); return; }
    if (list[hit]!.matched) return;
    current = hit; say(`Loss ${current + 1}: mix the colour of the paint around it.`); setOut();
  };
  near.onclick = () => dabIt();
  dab.onclick = () => dabIt();
  wipe.onclick = () => { drops = drops.map(() => 0); history = []; sounds.miss(); show(); };
  undo.onclick = () => { const i = history.pop(); if (i !== undefined) { drops[i]!--; show(); } };
  next.onclick = () => moveOn();
  const key = (e: KeyboardEvent) => {
    if (stopped || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^[1-4]$/.test(e.key)) { add(Number(e.key) - 1); e.preventDefault(); }
    else if (e.key === 'Enter' && document.activeElement === board) { dabIt(); e.preventDefault(); }
    else if (e.key === 'Backspace') { undo.click(); e.preventDefault(); }
  };
  document.addEventListener('keydown', key);
  const tick = () => { if (stopped) return; pulse += 0.08; drawBoard(); frame = requestAnimationFrame(tick); };
  frame = requestAnimationFrame(tick);
  setOut();
  return { stop() { stopped = true; cancelAnimationFrame(frame); clearTimeout(timer); document.removeEventListener('keydown', key); } };
}

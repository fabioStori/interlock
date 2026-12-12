// Set the lifting paint: flakes of paint lift and fall slowly, like breathing. A press of the warm spatula while a
// flake lies flat sets it with a soft sound and a glow at its edge; a press while it is lifted crumples it a little.
import { sounds } from './audio/sounds';
import { FLAT, flakes, lift, MOST_CRUMPLES, type Flake } from './core/bench';
import { seeded } from './core/retouch';

export interface SettingEvents { done(notes: string[]): void }
export interface Setting { stop(): void }

/** How many flakes a painting has lifting. */
export const FLAKES = 5;

interface Piece extends Flake { px: number; py: number; shape: number[]; patch: HTMLCanvasElement; crumples: number; setAt: number }

function trace(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, shape: readonly number[]): void {
  const n = shape.length, at = (i: number) => { const a = (i / n) * Math.PI * 2, k = r * shape[(i + n) % n]!; return [x + Math.cos(a) * k, y + Math.sin(a) * k] as const; };
  ctx.beginPath();
  ctx.moveTo(...at(0));
  for (let i = 1; i <= n; i++) ctx.lineTo(...at(i));
  ctx.closePath();
}

/** Runs the step in `root` (a .set-step holding the board, the press button and the status line). */
export function setFlakes(root: HTMLElement, img: HTMLImageElement, seed: number, events: SettingEvents): Setting {
  const board = root.querySelector<HTMLCanvasElement>('.set-board')!, status = root.querySelector<HTMLElement>('#set-status')!;
  const countEl = root.querySelector<HTMLElement>('#set-count')!, press = root.querySelector<HTMLButtonElement>('#set-press')!;
  const scale = Math.min(1, 900 / img.naturalWidth), w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
  board.width = w; board.height = h;
  const ctx = board.getContext('2d')!, rng = seeded(seed ^ 0x5e7), r = Math.max(10, Math.min(w, h) * 0.05);
  const list: Piece[] = flakes(seeded(seed ^ 0xf1a), FLAKES).map((f) => {
    const px = f.x * w, py = f.y * h, shape = Array.from({ length: 9 }, () => 0.65 + rng() * 0.5);
    const patch = document.createElement('canvas'), size = Math.ceil(r * 2.6);
    patch.width = patch.height = size;
    const p = patch.getContext('2d')!;
    trace(p, size / 2, size / 2, r, shape); p.clip();
    p.drawImage(img, (size / 2 - px) , (size / 2 - py), w, h);
    return { ...f, px, py, shape, patch, crumples: 0, setAt: -1 };
  });
  const start = performance.now() / 1000;
  let chosen = 0, stopped = false, frame = 0, timer = 0;
  const now = (): number => performance.now() / 1000 - start;
  const open = (): number[] => list.flatMap((f, i) => (f.setAt < 0 ? [i] : []));
  const say = (text: string): void => { status.textContent = text; };
  const count = (): void => { countEl.textContent = `${list.length - open().length} of ${list.length}`; };

  function draw(): void {
    const t = now();
    ctx.drawImage(img, 0, 0, w, h);
    list.forEach((f, i) => {
      const up = f.setAt >= 0 ? 0 : lift(t, f.period, f.phase), size = f.patch.width;
      // the gap under a lifted flake
      if (up > 0.02) { ctx.save(); trace(ctx, f.px, f.py, r, f.shape); ctx.fillStyle = `rgba(30,22,16,${0.25 + up * 0.5})`; ctx.fill(); ctx.restore(); }
      ctx.save();
      ctx.translate(f.px, f.py - up * r * 0.28);
      ctx.scale(1 + up * 0.1, 1 + up * 0.1);
      if (up > 0.02) { ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 4 + up * 10; ctx.shadowOffsetY = up * r * 0.3; }
      ctx.drawImage(f.patch, -size / 2, -size / 2);
      ctx.shadowColor = 'transparent';
      // the lifted edge catches the light
      trace(ctx, 0, 0, r, f.shape);
      ctx.lineWidth = 1.5; ctx.strokeStyle = up > 0.02 ? `rgba(255,244,220,${0.3 + up * 0.5})` : 'rgba(40,28,18,.35)'; ctx.stroke();
      for (let c = 0; c < f.crumples; c++) { ctx.beginPath(); ctx.moveTo(-r * 0.6, (c - 1) * r * 0.35); ctx.lineTo(r * 0.1, (c - 1) * r * 0.35 + r * 0.2); ctx.lineTo(r * 0.55, (c - 1) * r * 0.35 - r * 0.1); ctx.strokeStyle = 'rgba(30,20,12,.5)'; ctx.lineWidth = 1.2; ctx.stroke(); }
      ctx.restore();
      if (f.setAt >= 0 && t - f.setAt < 1.2) { ctx.save(); trace(ctx, f.px, f.py, r * 1.05, f.shape); ctx.strokeStyle = `rgba(255,210,74,${1 - (t - f.setAt) / 1.2})`; ctx.lineWidth = 4; ctx.stroke(); ctx.restore(); }
      if (i === chosen && f.setAt < 0) { ctx.save(); ctx.setLineDash([5, 5]); ctx.strokeStyle = 'rgba(255,240,200,.85)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f.px, f.py, r * 1.6, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
    });
  }

  function choose(i: number): void { chosen = i; }

  function pressOn(i: number): void {
    const f = list[i];
    if (stopped || !f || f.setAt >= 0) return;
    chosen = i;
    const up = lift(now(), f.period, f.phase);
    if (up <= FLAT || f.crumples >= MOST_CRUMPLES) {
      f.setAt = now(); sounds.drop();
      if (!f.crumples) sounds.glint();
      say(f.crumples ? 'Set, a little crumpled.' : 'Set flat: not a crease.');
      count();
      const left = open();
      if (!left.length) { timer = window.setTimeout(finishAll, 900); return; }
      chosen = left[0]!;
      return;
    }
    f.crumples++; sounds.miss();
    say(`It was lifted, so it crumpled a little. Press while it lies flat.${f.crumples >= MOST_CRUMPLES ? ' The next press sets it.' : ''}`);
  }

  function finishAll(): void {
    if (stopped) return;
    stopped = true; cancelAnimationFrame(frame); document.removeEventListener('keydown', key);
    const clean = list.filter((f) => !f.crumples).length;
    events.done([`Flakes set flat at the first press: ${clean} of ${list.length}.`, clean === list.length ? 'Not a crease in the paint.' : 'A few fine creases stay, too small to see from the floor.']);
  }

  board.addEventListener('pointerdown', (e) => {
    const box = board.getBoundingClientRect(), x = (e.clientX - box.left) * (w / box.width), y = (e.clientY - box.top) * (h / box.height);
    let best = -1, near = r * 2;
    list.forEach((f, i) => { const d = Math.hypot(f.px - x, f.py - y); if (f.setAt < 0 && d < near) { near = d; best = i; } });
    if (best >= 0) pressOn(best);
  });
  press.onclick = () => pressOn(chosen);
  const key = (e: KeyboardEvent): void => {
    if (stopped || e.metaKey || e.ctrlKey || e.altKey) return;
    const left = open(), at = left.indexOf(chosen);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { choose(left[(at + 1) % left.length]!); e.preventDefault(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { choose(left[(at - 1 + left.length) % left.length]!); e.preventDefault(); }
    else if ((e.key === ' ' || e.key === 'Enter') && document.activeElement === board) { pressOn(chosen); e.preventDefault(); }
  };
  document.addEventListener('keydown', key);
  const tick = (): void => { if (stopped) return; draw(); frame = requestAnimationFrame(tick); };
  count();
  tick();
  return { stop() { stopped = true; cancelAnimationFrame(frame); clearTimeout(timer); document.removeEventListener('keydown', key); } };
}

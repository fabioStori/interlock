// Tack the canvas: a loose canvas goes back on its stretcher. A beat plays and a light pulses with it; tap on the beat
// to drive the marked tack in straight. Tacks go in on opposite sides in turn, the way it is really done, and the
// canvas grows tauter, its ripples flattening. An off-beat tap leaves a tack crooked; crooked ones get one more tap.
import { sounds } from './audio/sounds';
import { BEAT, offBeat, ON_BEAT, tackOrder, type Tack } from './core/bench';

export interface TackingEvents { done(notes: string[]): void }
export interface Tacking { stop(): void }
export interface TackOptions { offset: number; slow: boolean }

type State = 'loose' | 'straight' | 'crooked';

/** Runs the step in `root` (a .tack-step holding the board, the meter, the beat light and the buttons). */
export function tackCanvas(root: HTMLElement, img: HTMLImageElement, options: TackOptions, events: TackingEvents): Tacking {
  const board = root.querySelector<HTMLCanvasElement>('.tack-board')!, status = root.querySelector<HTMLElement>('#tack-status')!;
  const meter = root.querySelector<HTMLElement>('#tack-meter')!, countEl = root.querySelector<HTMLElement>('#tack-count')!;
  const hammer = root.querySelector<HTMLButtonElement>('#tack-hammer')!, slower = root.querySelector<HTMLButtonElement>('#tack-slower')!;
  const fit = Math.min(1, 760 / img.naturalWidth), pw = Math.round(img.naturalWidth * fit), ph = Math.round(img.naturalHeight * fit);
  const band = Math.round(Math.max(18, Math.min(pw, ph) * 0.07)), w = pw + band * 2, h = ph + band * 2;
  board.width = w; board.height = h;
  const ctx = board.getContext('2d')!, order = tackOrder(), states: State[] = order.map(() => 'loose');
  let beat = options.slow ? BEAT * 1.4 : BEAT, zero = performance.now() / 1000 + beat * 2, lastTick = -3;
  let queue: number[] = order.map((_, i) => i), retrying = false, lastTap = -1, struck = -1, struckAt = -9, stopped = false, frame = 0, timer = 0;
  const now = (): number => performance.now() / 1000;
  const say = (text: string): void => { status.textContent = text; };
  const tension = (): number => states.reduce((s, x) => s + (x === 'straight' ? 1 : x === 'crooked' ? 0.6 : 0), 0) / states.length;

  const spot = (t: Tack): [number, number] => {
    const x = band + t.at * pw, y = band + t.at * ph;
    return t.side === 'top' ? [x, band / 2] : t.side === 'bottom' ? [x, h - band / 2] : t.side === 'left' ? [band / 2, y] : [w - band / 2, y];
  };

  function show(): void {
    meter.style.transform = `scaleX(${tension()})`;
    countEl.textContent = `${states.filter((s) => s !== 'loose').length} of ${states.length}`;
  }

  function draw(): void {
    const t = now(), slack = 1 - tension();
    // the stretcher bars
    ctx.fillStyle = '#7a5634'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#93693f'; ctx.fillRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#2a2018'; ctx.fillRect(band - 2, band - 2, pw + 4, ph + 4);
    // the canvas, rippling while it is loose: drawn in strips that sway
    const strips = 48, sw = pw / strips, iw = img.naturalWidth / strips;
    for (let i = 0; i < strips; i++) {
      const dy = Math.sin(i * 0.55 + t * 2.2) * slack * band * 0.32;
      ctx.drawImage(img, i * iw, 0, iw + 0.5, img.naturalHeight, band + i * sw, band + dy, sw + 0.6, ph);
      const shade = Math.cos(i * 0.55 + t * 2.2) * slack * 0.22;
      if (Math.abs(shade) > 0.01) { ctx.fillStyle = shade > 0 ? `rgba(255,250,235,${shade})` : `rgba(20,14,8,${-shade})`; ctx.fillRect(band + i * sw, band + dy, sw + 0.6, ph); }
    }
    // the canvas folds over the bars at the edges
    ctx.fillStyle = 'rgba(232,220,196,.92)';
    ctx.fillRect(band - 4, 0, pw + 8, band * 0.55); ctx.fillRect(band - 4, h - band * 0.55, pw + 8, band * 0.55);
    ctx.fillRect(0, band - 4, band * 0.55, ph + 8); ctx.fillRect(w - band * 0.55, band - 4, band * 0.55, ph + 8);
    // tacks
    const next = queue[0];
    order.forEach((tack, i) => {
      const [x, y] = spot(tack), s = states[i]!;
      if (i === next && !stopped) {
        const k = 1 - Math.min(1, Math.abs(offBeat(t - zero, beat)) / (beat / 2));
        ctx.beginPath(); ctx.arc(x, y, band * (0.42 + k * 0.12), 0, Math.PI * 2); ctx.strokeStyle = `rgba(255,210,74,${0.5 + k * 0.5})`; ctx.lineWidth = 3; ctx.stroke();
      }
      if (s === 'loose') { ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fillStyle = 'rgba(60,40,24,.6)'; ctx.fill(); return; }
      ctx.save(); ctx.translate(x, y);
      if (s === 'crooked') { ctx.rotate(0.6); ctx.fillStyle = '#5a5048'; ctx.fillRect(-1.5, -band * 0.28, 3, band * 0.32); }
      ctx.beginPath(); ctx.ellipse(0, 0, band * 0.16, band * (s === 'crooked' ? 0.1 : 0.16), 0, 0, Math.PI * 2);
      ctx.fillStyle = s === 'straight' ? '#c9c2b4' : '#8d8478'; ctx.fill(); ctx.strokeStyle = '#3a3028'; ctx.lineWidth = 1; ctx.stroke();
      ctx.restore();
    });
    // the hammer, for a moment after each tap
    if (struck >= 0 && t - struckAt < 0.18) {
      const [x, y] = spot(order[struck]!), k = (t - struckAt) / 0.18;
      ctx.save(); ctx.translate(x, y); ctx.rotate(-0.9 + k * 0.6);
      ctx.fillStyle = '#6b4a2c'; ctx.fillRect(-3, -band * 2.2, 6, band * 2);
      ctx.fillStyle = '#4a4440'; ctx.fillRect(-band * 0.5, -band * 0.45, band, band * 0.4);
      ctx.restore();
    }
    // the beat light
    const k = 1 - Math.min(1, Math.abs(offBeat(t - zero, beat)) / 0.16);
    ctx.beginPath(); ctx.arc(w - band * 1.6, band * 1.6, band * 0.55, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${Math.round(120 + 135 * k)},${Math.round(70 + 140 * k)},40,${0.55 + k * 0.45})`; ctx.fill();
    ctx.strokeStyle = '#2a2018'; ctx.lineWidth = 2; ctx.stroke();
  }

  function tap(): void {
    if (stopped) return;
    const t = now();
    if (t - lastTap < 0.22) return;
    lastTap = t;
    const i = queue[0];
    if (i === undefined) return;
    if (t < zero - beat / 2) { say('Wait for the beat: the light pulses with it.'); return; }
    const off = offBeat(t - zero - options.offset, beat), on = Math.abs(off) <= ON_BEAT * (beat / BEAT);
    struck = i; struckAt = t;
    states[i] = on ? 'straight' : 'crooked';
    sounds.tap(on ? 2 : 0); if (!on) sounds.miss();
    queue.shift();
    say(on ? 'Straight in.' : off < 0 ? 'Early: the tack went in crooked.' : 'Late: the tack went in crooked.');
    if (!queue.length && !retrying) {
      const crooked = states.flatMap((s, n) => (s === 'crooked' ? [n] : []));
      if (crooked.length) { retrying = true; queue = crooked; say(`${crooked.length} crooked. One more tap each, on the beat, sets them straight.`); }
    }
    show();
    if (!queue.length) timer = window.setTimeout(finishAll, 700);
  }

  function finishAll(): void {
    if (stopped) return;
    stopped = true; cancelAnimationFrame(frame); document.removeEventListener('keydown', key);
    const good = states.filter((s) => s === 'straight').length;
    events.done([`Tacks driven straight: ${good} of ${states.length}.`, good === states.length ? 'The canvas is drum-tight.' : 'The canvas is taut; a few tacks lean.']);
  }

  board.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(); });
  hammer.onclick = () => tap();
  hammer.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') { e.preventDefault(); tap(); } });
  slower.setAttribute('aria-pressed', String(options.slow));
  slower.onclick = () => {
    const on = slower.getAttribute('aria-pressed') !== 'true';
    slower.setAttribute('aria-pressed', String(on));
    beat = on ? BEAT * 1.4 : BEAT; zero = now() + beat; lastTick = Math.floor((now() - zero) / beat);
  };
  const key = (e: KeyboardEvent): void => {
    if (stopped || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'f' || e.key === 'j') { if (document.activeElement instanceof HTMLButtonElement && document.activeElement !== hammer) return; e.preventDefault(); tap(); }
  };
  document.addEventListener('keydown', key);
  const tick = (): void => {
    if (stopped) return;
    const n = Math.floor((now() - zero) / beat);
    if (n > lastTick) { lastTick = n; sounds.clock(); }
    draw(); frame = requestAnimationFrame(tick);
  };
  show();
  tick();
  return { stop() { stopped = true; cancelAnimationFrame(frame); clearTimeout(timer); document.removeEventListener('keydown', key); } };
}

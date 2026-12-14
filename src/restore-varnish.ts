// Varnish the painting: the last treatment. A wide flat brush lays a fresh coat in long strokes. A lamp low at one
// side rakes across the surface, so the coat shines where it lies and any gap stays dull and chalky. Each stroke coats
// a place once, so a gap is mended by brushing over it, not by scrubbing; strokes that overlap a little give an even
// coat. When the coat is whole, a shine sweeps across the picture.
import { sounds } from './audio/sounds';

export interface VarnishEvents { done(notes: string[]): void; progress?(share: number): void }
export interface Varnishing { stop(): void }

/** Share of the surface that must be coated for the step to finish. */
export const COVERED = 0.94;
/** A place counts as coated from this much varnish. */
const COAT = 0.85;

interface Stroke { pts: [number, number][]; cover: Float32Array }

/** Runs the step in `root` (a .varnish-step holding the board, the stroke button, the meter and the status line). */
export function varnishPainting(root: HTMLElement, img: HTMLImageElement, events: VarnishEvents): Varnishing {
  const board = root.querySelector<HTMLCanvasElement>('.varnish-board')!, status = root.querySelector<HTMLElement>('#varnish-status')!;
  const meter = root.querySelector<HTMLElement>('#varnish-meter'), pct = root.querySelector<HTMLElement>('#varnish-percent');
  const strokeBtn = root.querySelector<HTMLButtonElement>('#varnish-stroke')!;
  const scale = Math.min(1, 900 / img.naturalWidth), w = Math.max(60, Math.round(img.naturalWidth * scale)), h = Math.max(60, Math.round(img.naturalHeight * scale));
  board.width = w; board.height = h;
  const ctx = board.getContext('2d')!;

  // the painting twice: dull and chalky as it is after cleaning, and deep and saturated under fresh varnish
  const { matte, gloss } = surfaces(img, w, h);
  // how much varnish lies on each place of a coarse grid
  const cols = 36, rows = Math.max(8, Math.round((cols * h) / w)), coat = new Float32Array(cols * rows);
  const mask = document.createElement('canvas'); mask.width = cols; mask.height = rows;
  const mctx = mask.getContext('2d')!, maskData = mctx.createImageData(cols, rows);
  const layer = document.createElement('canvas'); layer.width = w; layer.height = h;
  const lctx = layer.getContext('2d')!;
  // the brush marks: fine bristle lines along each stroke, seen in the raking light
  const marks = document.createElement('canvas'); marks.width = w; marks.height = h;
  const kctx = marks.getContext('2d')!;
  const brush = Math.max(18, Math.min(w, h) * 0.2), half = brush / 2;
  // bands for the strokes the button lays, edge to edge, close enough that neighbours overlap
  const bands = Math.max(3, Math.ceil((h - half * 1.1) / (half * 1.4)) + 1);

  let stopped = false, frame = 0, timer = 0, finishing = -1, strokes = 0, current: Stroke | null = null, auto: { k: number; at: number } | null = null, hover: [number, number] | null = null;
  const start = performance.now();
  const now = (): number => (performance.now() - start) / 1000;
  const say = (text: string): void => { status.textContent = text; };
  const covered = (): number => { let n = 0; for (const c of coat) if (c >= COAT) n++; return n / coat.length; };
  let announced = 0;

  /** Lays the stroke's coat along its newest segment: each place takes the most the brush gave it in this stroke. */
  function lay(s: Stroke, a: [number, number], b: [number, number]): void {
    const cw = w / cols, ch = h / rows, dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy || 1;
    const x0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - half) / cw)), x1 = Math.min(cols - 1, Math.floor((Math.max(a[0], b[0]) + half) / cw));
    const y0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - half) / ch)), y1 = Math.min(rows - 1, Math.floor((Math.max(a[1], b[1]) + half) / ch));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = (x + 0.5) * cw, py = (y + 0.5) * ch, t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / len2));
      const d = Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t), give = d < half * 0.72 ? 1 : d < half ? 0.45 * (1 - (d - half * 0.72) / (half * 0.28)) + 0.3 : 0;
      const i = y * cols + x;
      if (give > s.cover[i]!) { coat[i] = Math.min(2, coat[i]! + give - s.cover[i]!); s.cover[i] = give; }
    }
    // the bristles: a handful of fine lines across the brush's width
    kctx.lineCap = 'round';
    for (let k = 0; k < 9; k++) {
      const off = (k / 8 - 0.5) * brush * 0.9, n = Math.hypot(dx, dy) || 1, ox = (-dy / n) * off, oy = (dx / n) * off;
      kctx.strokeStyle = k % 3 ? 'rgba(255,250,235,0.08)' : 'rgba(60,40,20,0.07)'; kctx.lineWidth = 1 + (k % 2);
      kctx.beginPath(); kctx.moveTo(a[0] + ox, a[1] + oy); kctx.lineTo(b[0] + ox, b[1] + oy); kctx.stroke();
    }
  }

  function to(s: Stroke, p: [number, number]): void {
    const last = s.pts[s.pts.length - 1];
    if (last) { if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 2) return; lay(s, last, p); }
    else lay(s, p, [p[0] + 0.01, p[1]]);
    s.pts.push(p);
  }
  function begin(p: [number, number]): void { if (finishing >= 0 || stopped) return; current = { pts: [], cover: new Float32Array(coat.length) }; to(current, p); sounds.drop(); }
  function end(): void {
    const s = current; current = null;
    if (!s) return;
    strokes++;
    let len = 0; for (let i = 1; i < s.pts.length; i++) len += Math.hypot(s.pts[i]![0] - s.pts[i - 1]![0], s.pts[i]![1] - s.pts[i - 1]![1]);
    check(len / w);
  }

  function check(lastLength = 1): void {
    const c = covered(), n = Math.min(100, Math.round((c / COVERED) * 100));
    if (meter) meter.style.transform = `scaleX(${Math.min(1, c / COVERED)})`;
    if (pct) pct.textContent = `${n}%`;
    events.progress?.(c);
    if (c >= COVERED) { shine(); return; }
    if (lastLength < 0.3) say('Short dabs leave a patchy coat. Draw the brush right across the painting, in one long stroke.');
    else if (n >= announced + 25) { announced = Math.floor(n / 25) * 25; say(`${n}% of the coat laid. The dull places in the raking light still need varnish.`); }
  }

  function shine(): void {
    if (finishing >= 0) return;
    finishing = now(); sounds.glint();
    strokeBtn.disabled = true;
    say('The coat is whole. The light runs across it.');
    timer = window.setTimeout(done, 1500);
  }

  function done(): void {
    if (stopped) return;
    stop();
    const even = evenness();
    events.done([
      `Strokes of the brush: ${strokes}.`,
      even >= 0.8 ? 'An even coat from edge to edge.' : even >= 0.6 ? 'A good coat, a little thicker where the strokes overlapped.' : 'The coat is thick in places, but it will settle as it dries.',
    ]);
  }
  /** How even the coat is: the share of places with one coat, neither thin nor doubled. */
  function evenness(): number { let n = 0; for (const c of coat) if (c >= COAT && c <= 1.6) n++; return n / coat.length; }

  /** The next long stroke along the next band, for a keyboard or the stroke button; it sweeps across over a moment. */
  function autoStroke(): void {
    if (finishing >= 0 || stopped || auto) return;
    // the band nearest the most places still dull, so a gap left by hand is found too
    const need = new Array<number>(bands).fill(0), step = (h - half * 1.1) / (bands - 1);
    for (let r = 0; r < rows; r++) {
      const k = Math.max(0, Math.min(bands - 1, Math.round(((r + 0.5) * (h / rows) - half * 0.55) / step)));
      for (let c = 0; c < cols; c++) if (coat[r * cols + c]! < COAT) need[k]!++;
    }
    let best = 0;
    for (let k = 1; k < bands; k++) if (need[k]! > need[best]!) best = k;
    auto = { k: best, at: now() };
    begin([best % 2 ? w + half * 0.2 : -half * 0.2, bandY(best)]);
  }
  const bandY = (k: number): number => half * 0.55 + (k * (h - half * 1.1)) / (bands - 1);
  const AUTO_TIME = 0.55;

  function draw(): void {
    const t = now();
    if (auto && current) {
      const p = Math.min(1, (t - auto.at) / AUTO_TIME), y = bandY(auto.k), l = -half * 0.2, r = w + half * 0.2;
      to(current, [auto.k % 2 ? r + (l - r) * p : l + (r - l) * p, y + Math.sin(p * Math.PI) * brush * 0.06]);
      if (p >= 1) { auto = null; end(); }
    }
    // the coat as a soft mask
    for (let i = 0; i < coat.length; i++) { const a = Math.min(1, coat[i]! / COAT); maskData.data[i * 4 + 3] = Math.round(a * 255); }
    mctx.putImageData(maskData, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(matte, 0, 0);
    lctx.globalCompositeOperation = 'copy'; lctx.imageSmoothingEnabled = true; lctx.drawImage(mask, 0, 0, w, h);
    lctx.globalCompositeOperation = 'source-in'; lctx.drawImage(gloss, 0, 0);
    ctx.drawImage(layer, 0, 0);
    // the raking light: low from the left, catching the brush marks and the wet coat
    lctx.globalCompositeOperation = 'copy'; lctx.drawImage(mask, 0, 0, w, h);
    lctx.globalCompositeOperation = 'source-in';
    const rake = lctx.createLinearGradient(0, 0, w, h * 0.35);
    rake.addColorStop(0, 'rgba(255,240,205,0.32)'); rake.addColorStop(0.35, 'rgba(255,236,200,0.1)'); rake.addColorStop(0.7, 'rgba(255,236,200,0.03)'); rake.addColorStop(1, 'rgba(255,236,200,0.08)');
    lctx.fillStyle = rake; lctx.fillRect(0, 0, w, h);
    lctx.globalCompositeOperation = 'source-atop'; lctx.drawImage(marks, 0, 0);
    ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(layer, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    // the lamp's falloff across the whole picture
    const fall = ctx.createLinearGradient(0, 0, w, 0);
    fall.addColorStop(0, 'rgba(255,220,160,0.10)'); fall.addColorStop(0.5, 'rgba(0,0,0,0)'); fall.addColorStop(1, 'rgba(20,10,0,0.22)');
    ctx.fillStyle = fall; ctx.fillRect(0, 0, w, h);
    // the shine that sweeps across once the coat is whole
    if (finishing >= 0) {
      const p = Math.min(1, (t - finishing) / 1.2), x = -w * 0.4 + p * w * 1.8, band = w * 0.22;
      const g = ctx.createLinearGradient(x - band, 0, x + band * 0.4, h * 0.5);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,252,236,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.globalCompositeOperation = 'source-over';
    }
    // the brush, where the hand is
    const at = current?.pts[current.pts.length - 1] ?? hover;
    if (at && finishing < 0) {
      // a wide flat brush seen edge on: wet bristles, a brass ferrule, the handle off to the lower right
      const bw = Math.max(6, brush * 0.12);
      ctx.save(); ctx.translate(at[0], at[1]);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-bw / 2 + 3, -half + 3, bw, brush);
      ctx.strokeStyle = '#3a2412'; ctx.lineWidth = bw * 0.7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bw * 1.6, 0); ctx.lineTo(bw * 1.6 + brush * 0.9, brush * 0.5); ctx.stroke();
      ctx.strokeStyle = '#8a4b22'; ctx.lineWidth = bw * 0.45;
      ctx.beginPath(); ctx.moveTo(bw * 1.6, 0); ctx.lineTo(bw * 1.6 + brush * 0.9, brush * 0.5); ctx.stroke();
      ctx.fillStyle = '#c9a046'; ctx.strokeStyle = '#5a3c0d'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(bw * 0.4, -half * 0.92, bw * 1.3, brush * 0.92, bw * 0.3); ctx.fill(); ctx.stroke();
      const bristle = ctx.createLinearGradient(-bw / 2, 0, bw * 0.5, 0);
      bristle.addColorStop(0, 'rgba(255,236,190,0.95)'); bristle.addColorStop(1, 'rgba(176,128,70,0.95)');
      ctx.fillStyle = bristle; ctx.strokeStyle = 'rgba(70,46,24,0.9)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(-bw / 2, -half, bw, brush, [bw * 0.5, 0, 0, bw * 0.5]); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  const point = (e: PointerEvent): [number, number] => { const box = board.getBoundingClientRect(); return [(e.clientX - box.left) * (w / box.width), (e.clientY - box.top) * (h / box.height)]; };
  board.addEventListener('pointerdown', (e) => { if (auto) return; board.setPointerCapture?.(e.pointerId); begin(point(e)); e.preventDefault(); });
  board.addEventListener('pointermove', (e) => { const p = point(e); if (current && !auto) to(current, p); else hover = e.pointerType === 'mouse' ? p : null; });
  const up = (): void => { if (!auto) end(); };
  board.addEventListener('pointerup', up);
  board.addEventListener('pointercancel', up);
  board.addEventListener('pointerleave', () => { hover = null; });
  strokeBtn.onclick = () => autoStroke();
  const key = (e: KeyboardEvent): void => {
    if (stopped || e.metaKey || e.ctrlKey || e.altKey || document.activeElement !== board) return;
    if (e.key === ' ' || e.key === 'Enter' || e.key.startsWith('Arrow')) { autoStroke(); e.preventDefault(); }
  };
  document.addEventListener('keydown', key);
  const tick = (): void => { if (stopped) return; draw(); frame = requestAnimationFrame(tick); };
  function stop(): void { stopped = true; cancelAnimationFrame(frame); clearTimeout(timer); document.removeEventListener('keydown', key); }
  tick();
  return { stop };
}

/** The painting dull (a pale bloom, low contrast) and glossy (deeper, a touch more saturated), at w × h. */
function surfaces(img: HTMLImageElement, w: number, h: number): { matte: HTMLCanvasElement; gloss: HTMLCanvasElement } {
  const make = (): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0, w, h); return [c, x]; };
  const [matte, m] = make(), [gloss, g] = make();
  try {
    const a = m.getImageData(0, 0, w, h), b = g.getImageData(0, 0, w, h), d = a.data, e = b.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i]!, gr = d[i + 1]!, bl = d[i + 2]!, l = r * 0.3 + gr * 0.59 + bl * 0.11;
      // matte: toward a pale grey bloom
      d[i] = l + (r - l) * 0.45 + (206 - l) * 0.34; d[i + 1] = l + (gr - l) * 0.45 + (202 - l) * 0.34; d[i + 2] = l + (bl - l) * 0.45 + (192 - l) * 0.34;
      // gloss: more saturated, darks deeper
      const k = 1.18, dl = l * 0.94 - 4;
      e[i] = dl + (r - l) * k; e[i + 1] = dl + (gr - l) * k; e[i + 2] = dl + (bl - l) * k;
    }
    m.putImageData(a, 0, 0); g.putImageData(b, 0, 0);
  } catch {
    // a browser that cannot read the pixels: a pale wash for the matte, the painting as it is for the gloss
    m.fillStyle = 'rgba(220,214,200,0.35)'; m.fillRect(0, 0, w, h);
  }
  return { matte, gloss };
}

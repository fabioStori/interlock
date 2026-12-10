// Clean the varnish: a cotton swab lifts old yellow varnish off a painting, and a scalpel cracks off the hard crusts.
// The varnish is a field of thickness (core/grime.ts), drawn over the painting each frame. Rubbing lifts it, only while
// the swab moves; a long, steady stroke builds a clean stroke that lifts faster. The swab browns as it works and goes
// on a pile beside the painting; a crust takes a few taps of the scalpel and cracks off in one chip; the thickest
// varnish hides the painter's signature, which shines when it is uncovered.
import { scrubber, sounds } from '../audio/sounds';
import { cleaned, crustAt, makeGrime, scrub, signCover, tapCrust, thin, type Crust, type Grime } from '../core/grime';
import { quality } from './quality';

export interface Cleaning {
  /** The painting as it looked under varnish when this step opened. */
  before: string;
  /** Lets the swab work by itself, back and forth over the painting, or stops it. */
  auto(on: boolean): void;
  /** Picks the tool a press uses. */
  tool(which: Tool): void;
  /** Crusts cracked off, of all; and whether the signature was found. */
  tally(): { crusts: number; of: number; signature: boolean };
  stop(): void;
}
export interface CleanEvents {
  /** How far along, 0 to 1 (1 once enough is lifted for the rest to melt away). */
  progress(share: number, swabs: number): void;
  finished(): void;
  /** Something worth a word: a crust cracked off, the signature found, a swab put aside. */
  say?(text: string): void;
  /** The tool changed, by a key. */
  tool?(which: Tool): void;
}
export type Tool = 'swab' | 'scalpel';

/** Lifted this share of the varnish, the rest melts off at once. */
const ENOUGH = 0.85;
/** How much a dab lifts at its centre, at a full stride. */
const STRENGTH = 0.34;
/** Swabs a whole painting takes, about. */
const SWABS = 12;

interface Bit { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; rot: number; spin: number; color: string; chip: boolean; corners: number[] }

/** The colour of varnish this thick, of this tone and hardness: amber when thin, brown when built up. */
function shade(g: Grime, i: number): [number, number, number] {
  const tone = g.tone[i]!, dark = 1 - g.crust[i]! * 0.35;
  return [(168 - tone * 88) * dark, (120 - tone * 64) * dark, (46 - tone * 24) * dark];
}

/** A small tile of grain, laid over the varnish only, so it reads as a surface and not a tint. */
function grain(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const x = c.getContext('2d')!, d = x.createImageData(96, 96);
  for (let i = 0; i < d.data.length; i += 4) {
    const light = Math.random() < 0.5, v = light ? 255 : 30;
    d.data[i] = v; d.data[i + 1] = v * 0.92; d.data[i + 2] = v * 0.75; d.data[i + 3] = Math.random() * (light ? 34 : 60);
  }
  x.putImageData(d, 0, 0);
  return c;
}

export function cleanVarnish(host: HTMLElement, img: HTMLImageElement, seed: number, artist: string, on: CleanEvents): Cleaning {
  const long = quality.light ? 120 : 160, aspect = img.naturalWidth / img.naturalHeight;
  const gw = Math.round(aspect >= 1 ? long : long * aspect), gh = Math.round(aspect >= 1 ? long / aspect : long);
  const g = makeGrime(gw, gh, seed), wet = new Float32Array(gw * gh), r = Math.max(4, long * 0.05);
  const calm = document.body.classList.contains('calm'), most = calm ? 60 : quality.light ? 140 : 300;

  const canvas = document.createElement('canvas');
  canvas.className = 'clean-canvas';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'group');
  canvas.setAttribute('aria-label', 'The painting under old varnish. Rub it with the swab, or move it with the arrow keys');
  host.append(canvas);
  const ctx = canvas.getContext('2d')!;
  const field = document.createElement('canvas');
  field.width = gw;
  field.height = gh;
  const fx = field.getContext('2d')!, pixels = fx.createImageData(gw, gh);
  const coat = document.createElement('canvas'), cx = coat.getContext('2d')!;
  const base = document.createElement('canvas'), bx = base.getContext('2d')!;
  const pile = document.createElement('div');
  pile.className = 'cotton-pile';
  pile.setAttribute('aria-hidden', 'true');
  host.append(pile);
  const texture = cx.createPattern(grain(), 'repeat')!;

  let cw = 0, ch = 0, ratio = 1, cell = 1;
  function size(): void {
    const room = host.clientWidth || 600, high = Math.min(innerHeight * (document.body.classList.contains('phone') ? 0.29 : 0.56), 560);
    cw = Math.max(160, Math.min(room, high * aspect));
    ch = cw / aspect;
    ratio = quality.light ? 1 : Math.min(2, devicePixelRatio || 1);
    canvas.style.width = `${cw}px`;
    canvas.style.height = `${ch}px`;
    canvas.width = coat.width = base.width = Math.round(cw * ratio);
    canvas.height = coat.height = base.height = Math.round(ch * ratio);
    cell = canvas.width / gw;
    dirty = true;
    drawBase();
  }

  /** The painting, with the signature in the corner the varnish hides: the artist's name as listed. */
  function drawBase(): void {
    bx.drawImage(img, 0, 0, base.width, base.height);
    const s = g.sign, k = base.width / gw, name = artist.replace(/\s*\(.*\)$/, '');
    if (!name) return;
    let px = s.h * k * 0.95;
    bx.font = `italic 600 ${px}px "Segoe Script", "Brush Script MT", "Snell Roundhand", cursive`;
    const fit = bx.measureText(name).width;
    if (fit > s.w * k) { px *= (s.w * k) / fit; bx.font = `italic 600 ${px}px "Segoe Script", "Brush Script MT", "Snell Roundhand", cursive`; }
    bx.textBaseline = 'middle';
    bx.textAlign = 'center';
    bx.fillStyle = 'rgba(60,28,14,.82)';
    bx.fillText(name, (s.x + s.w / 2) * k, (s.y + s.h / 2) * k);
  }

  // ---- the swab
  let swab: { x: number; y: number } | null = null, rubbing = false, load = 0, swabs = 1, dirty = true, speed = 0, stride = 0, flakes = 0, lastFlake = 0;
  let tool: Tool = 'swab', flow = 0, idle = 0, signed = false, cracked = 0, glowAt = -1, lastTap = 0;
  const crusts = g.crusts.length;
  const bits: Bit[] = [];
  const hiss = scrubber();

  function spawn(x: number, y: number, chip: boolean, color: string, fling = 1): void {
    if (bits.length >= most) return;
    const a = Math.random() * Math.PI * 2, v = (chip ? 40 + Math.random() * 90 : 8 + Math.random() * 20) * fling;
    bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (chip ? 60 : 10), life: 0, max: chip ? 0.9 + Math.random() * 0.6 : 0.6 + Math.random() * 0.5,
      size: chip ? 1.6 + Math.random() * 2.8 : 0.8 + Math.random() * 1.2, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 14, color, chip,
      corners: Array.from({ length: 4 }, () => 0.6 + Math.random() * 0.6) });
  }

  /** One dab: lifts varnish, wets the paint, and browns the swab. */
  function dab(x: number, y: number, push: number): void {
    const hit = scrub(g, x, y, r, STRENGTH * push * (1 - load * 0.3) * (1 + Math.min(1, flow / 1.4)));
    if (!hit.amount) return;
    dirty = true;
    const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(gw - 1, Math.ceil(x + r)), y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(gh - 1, Math.ceil(y + r));
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      const d = ((xx - x) ** 2 + (yy - y) ** 2) / (r * r);
      if (d < 1) { const i = yy * gw + xx; wet[i] = Math.min(1, wet[i]! + 0.35 * (1 - d)); }
    }
    stride += hit.amount;
    load += (hit.amount * SWABS) / g.start;
    const i = Math.min(gh - 1, Math.max(0, Math.round(y))) * gw + Math.min(gw - 1, Math.max(0, Math.round(x)));
    const [cr, cg, cb] = shade(g, i), color = `rgb(${cr | 0},${cg | 0},${cb | 0})`;
    flakes += hit.flakes;
    while (flakes > 0.5) {
      flakes -= 0.5;
      spawn((x + (Math.random() - 0.5) * r) * cell, (y + (Math.random() - 0.5) * r) * cell, true, color);
      const now = performance.now();
      if (now - lastFlake > 70) { lastFlake = now; sounds.flake(); }
    }
    if (Math.random() < hit.amount * 0.4) spawn((x + (Math.random() - 0.5) * r * 1.4) * cell, (y + (Math.random() - 0.5) * r * 1.4) * cell, false, color);
    if (load >= 1) { // a brown swab is put aside for a fresh one
      load = 0;
      swabs++;
      if (!calm) for (let k = 0; k < 6; k++) spawn(x * cell, y * cell, false, 'rgb(150,104,48)', 3);
      sounds.pick();
      const ball = document.createElement('i');
      ball.style.setProperty('--tone', String(Math.min(1, 0.45 + swabs * 0.05)));
      ball.style.setProperty('--turn', `${(swabs * 47) % 360}deg`);
      pile.append(ball);
      if (pile.children.length > 14) pile.firstElementChild?.remove();
    }
  }
  /** The swab moved from one place to another, in cells: dabs all along the way, harder the longer the stride. */
  function rub(x0: number, y0: number, x1: number, y1: number): void {
    const gap = r * 0.3, dist = Math.hypot(x1 - x0, y1 - y0), n = Math.min(60, Math.ceil(dist / gap));
    for (let k = 1; k <= n; k++) dab(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, Math.min(1, dist / n / gap));
  }
  function moveTo(x: number, y: number, press: boolean): void {
    x = Math.max(0, Math.min(gw, x));
    y = Math.max(0, Math.min(gh, y));
    if (swab && press && !melting) { rub(swab.x, swab.y, x, y); speed += Math.hypot(x - swab.x, y - swab.y); }
    swab = { x, y };
  }

  /** A tap of the scalpel at (x, y), in cells. */
  function cut(x: number, y: number, slack = 1.6): boolean {
    const c = crustAt(g, x, y, slack);
    if (!c) { sounds.miss(); on.say?.('The scalpel is for the hard crusts: the dark lumps. Rub the rest with the swab.'); return false; }
    knock(c);
    return true;
  }
  function knock(c: Crust): void {
    const lifted = tapCrust(g, c);
    dirty = true;
    lastTap = performance.now();
    const i = Math.min(gh - 1, Math.floor(c.y)) * gw + Math.min(gw - 1, Math.floor(c.x)), [cr, cg, cb] = shade(g, i);
    const color = `rgb(${cr | 0},${cg | 0},${cb | 0})`;
    if (!c.off) {
      sounds.tap(c.hits);
      for (let k = 0; k < 3; k++) spawn((c.x + (Math.random() - 0.5) * c.r) * cell, (c.y + (Math.random() - 0.5) * c.r) * cell, true, color, 0.6);
      return;
    }
    cracked++;
    sounds.crack();
    // One big chip, and a spray of small ones.
    if (bits.length < most) bits.push({ x: c.x * cell, y: c.y * cell, vx: (Math.random() - 0.5) * 80, vy: -120, life: 0, max: 1.4, size: c.r * cell / ratio * 0.9, rot: 0, spin: (Math.random() - 0.5) * 6, color: 'rgb(110,70,30)', chip: true, corners: [0.9, 1.1, 0.8, 1] });
    if (!calm) for (let k = 0; k < 10; k++) spawn(c.x * cell, c.y * cell, true, color, 1.4);
    if (lifted) stride += lifted * 0.2;
    on.say?.(cracked >= crusts ? 'Every crust is off.' : `A crust cracked off: ${cracked} of ${crusts}.`);
  }

  // ---- pointer, keys and the swab that works by itself
  const at = (e: PointerEvent): [number, number] => { const b = canvas.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * gw, ((e.clientY - b.top) / b.height) * gh]; };
  canvas.onpointerdown = (e) => {
    if (melting) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    autoOn(false);
    const [x, y] = at(e);
    swab = { x, y };
    if (tool === 'scalpel') { cut(x, y, e.pointerType === 'mouse' ? 1.3 : 1.8); return; }
    rubbing = true;
    flow = 0;
  };
  canvas.onpointermove = (e) => {
    const list = rubbing && typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    for (const p of list.length ? list : [e]) { const [x, y] = at(p); moveTo(x, y, rubbing); }
  };
  canvas.onpointerup = canvas.onpointercancel = () => { rubbing = false; flow = 0; };
  canvas.onpointerleave = (e) => { if (e.pointerType === 'mouse' && !rubbing) swab = null; };
  const held = new Set<string>();
  canvas.onkeydown = (e) => {
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat && !melting) { swab ??= { x: gw / 2, y: gh / 2 }; cut(swab.x, swab.y, 2.2); } return; }
    if (e.key === 't' || e.key === 'T') { setTool(tool === 'swab' ? 'scalpel' : 'swab'); on.tool?.(tool); return; }
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    held.add(e.key);
    autoOn(false);
    swab ??= { x: gw / 2, y: gh / 2 };
  };
  canvas.onkeyup = (e) => { held.delete(e.key); if (!held.size) flow = 0; };
  canvas.onblur = () => { held.clear(); flow = 0; };
  function setTool(t: Tool): void { tool = t; canvas.classList.toggle('scalpel', t === 'scalpel'); }

  let auto: { dirX: number; dirY: number; t: number } | null = null;
  function autoOn(v: boolean): void {
    if (v === !!auto) return;
    auto = v ? { dirX: 1, dirY: 1, t: 0 } : null;
    if (v) swab = { x: r * 0.6, y: r * 0.7 };
    host.dispatchEvent(new CustomEvent('auto', { detail: v }));
  }
  function autoStep(dt: number): void {
    if (!auto || !swab) return;
    auto.t += dt;
    const lane = r * 0.9, pace = gw * 1.65;
    let x = swab.x + auto.dirX * pace * dt, y = swab.y;
    if (x < r * 0.5 || x > gw - r * 0.5) {
      x = Math.max(r * 0.5, Math.min(gw - r * 0.5, x));
      auto.dirX *= -1;
      if (y + auto.dirY * lane > gh - r * 0.4 || y + auto.dirY * lane < r * 0.4) { auto.dirY *= -1; y += auto.dirY * lane * 0.5; } else y += auto.dirY * lane;
    }
    // It stops at a crust it comes to and taps it with the scalpel until it cracks off.
    const near = crustAt(g, swab.x, swab.y, 1.1);
    if (near) { if (performance.now() - lastTap > 170) knock(near); return; } // it stops at a crust until it cracks off
    // A little wobble across the lane: a swab is rolled, never pushed in a straight line.
    moveTo(x, Math.max(0, Math.min(gh, y + Math.sin(auto.t * 18) * r * 0.25 - Math.sin((auto.t - dt) * 18) * r * 0.25)), true);
  }

  // ---- drawing
  function paint(): void {
    const d = pixels.data;
    for (let i = 0, p = 0; i < gw * gh; i++, p += 4) {
      const t = g.t[i]!, w = wet[i]!;
      let a = t > 0 ? 1 - Math.exp(-t * 1.25) : 0;
      let [cr, cg, cb] = t > 0 ? shade(g, i) : [255, 250, 232];
      if (t > 0) { const k = 1 - w * 0.28; cr *= k; cg *= k; cb *= k; a = Math.min(1, a * (1 + w * 0.15)); }
      const s = w * 0.2 * (1 - a), all = a + s; // the wet shine on paint, under what is left
      if (all > 0) { cr = (cr * a + 255 * s) / all; cg = (cg * a + 250 * s) / all; cb = (cb * a + 232 * s) / all; }
      d[p] = cr; d[p + 1] = cg; d[p + 2] = cb; d[p + 3] = all * 255;
    }
    fx.putImageData(pixels, 0, 0);
    cx.globalCompositeOperation = 'copy';
    cx.imageSmoothingEnabled = true;
    cx.drawImage(field, 0, 0, coat.width, coat.height);
    cx.globalCompositeOperation = 'source-atop';
    cx.fillStyle = texture;
    cx.fillRect(0, 0, coat.width, coat.height);
    cx.globalCompositeOperation = 'source-over';
  }
  function frame(dt: number): void {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(base, 0, 0);
    if (dirty) { paint(); dirty = false; }
    ctx.drawImage(coat, 0, 0);
    for (let k = bits.length - 1; k >= 0; k--) {
      const b = bits[k]!;
      b.life += dt;
      if (b.life >= b.max) { bits.splice(k, 1); continue; }
      b.vy += (b.chip ? 420 : 30) * dt;
      b.vx *= 1 - dt * (b.chip ? 0.6 : 2.5);
      b.x += b.vx * dt * ratio;
      b.y += b.vy * dt * ratio;
      b.rot += b.spin * dt;
      ctx.globalAlpha = Math.min(1, (1 - b.life / b.max) * 1.6) * (b.chip ? 1 : 0.55);
      ctx.fillStyle = b.color;
      const s = b.size * ratio;
      if (b.chip) {
        ctx.setTransform(Math.cos(b.rot), Math.sin(b.rot), -Math.sin(b.rot), Math.cos(b.rot), b.x, b.y);
        ctx.beginPath();
        ctx.moveTo(-s * b.corners[0]!, -s * 0.7);
        ctx.lineTo(s * b.corners[1]!, -s * 0.5);
        ctx.lineTo(s * b.corners[2]!, s * 0.6);
        ctx.lineTo(-s * b.corners[3]!, s * 0.4);
        ctx.fill();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      } else { ctx.beginPath(); ctx.arc(b.x, b.y, s, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    if (swab && !melting && tool === 'scalpel' && !auto) { // the scalpel's point, and a ring on the crust under it
      const px = swab.x * cell, py = swab.y * cell, c = crustAt(g, swab.x, swab.y, 1.6);
      if (c) { ctx.strokeStyle = 'rgba(255,236,170,.85)'; ctx.lineWidth = 2 * ratio; ctx.setLineDash([4 * ratio, 3 * ratio]); ctx.beginPath(); ctx.arc(c.x * cell, c.y * cell, c.r * cell * 1.25, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
      ctx.strokeStyle = 'rgba(230,236,240,.95)'; ctx.lineWidth = 2 * ratio;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 14 * ratio, py - 14 * ratio); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px, py, 2 * ratio, 0, Math.PI * 2); ctx.fill();
    } else if (swab && !melting) { // the cotton tip, browner as it works
      const px = swab.x * cell, py = swab.y * cell, rad = r * cell, glow = Math.min(1, flow / 1.4);
      if (glow > 0.05 && !calm) { ctx.fillStyle = `rgba(255,214,110,${glow * 0.35})`; ctx.beginPath(); ctx.arc(px, py, rad * (1.25 + glow * 0.35), 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = `rgba(${255 - load * 95 | 0},${250 - load * 140 | 0},${238 - load * 190 | 0},${rubbing || auto || held.size ? 0.28 : 0.16})`;
      ctx.beginPath(); ctx.arc(px, py, rad, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 1.5 * ratio;
      ctx.strokeStyle = 'rgba(255,255,255,.75)';
      ctx.stroke();
    }
    if (glowAt >= 0) { // the signature, uncovered, catches the light
      glowAt += dt;
      const s = g.sign, k = cell, a = Math.max(0, 1 - glowAt / 1.6);
      if (a <= 0) glowAt = -1;
      else { ctx.strokeStyle = `rgba(255,226,140,${a})`; ctx.lineWidth = 2 * ratio; ctx.strokeRect((s.x - 1) * k, (s.y - 1) * k, (s.w + 2) * k, (s.h + 2) * k); }
    }
    if (shine >= 0) { // a band of light across the clean painting
      const span = canvas.width + canvas.height, at = -0.3 * span + shine * 1.6 * span;
      const band = ctx.createLinearGradient(at - span * 0.12, 0, at + span * 0.12, span * 0.4);
      band.addColorStop(0, 'rgba(255,255,255,0)');
      band.addColorStop(0.5, `rgba(255,252,240,${calm ? .18 : .38})`);
      band.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = band;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  // ---- the loop
  let last = performance.now(), raf = 0, melting = false, melt = 0, shine = -1, told = -1, wetLeft = true, level = 0;
  function loop(now: number): void {
    const elapsed = Math.min(0.25, Math.max(0, (now - last) / 1000)), dt = Math.min(0.05, elapsed);
    last = now;
    if (!melting) {
      autoStep(elapsed);
      if (held.size && swab) {
        const step = gw * 0.8 * dt, dx = (held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0), dy = (held.has('ArrowDown') ? 1 : 0) - (held.has('ArrowUp') ? 1 : 0);
        // Held keys scrub with a little jitter, as a hand would.
        moveTo(swab.x + dx * step + Math.sin(now / 40) * r * 0.2, swab.y + dy * step + Math.cos(now / 50) * r * 0.2, true);
      }
    }
    if (wetLeft) { // wet varnish and paint dry off
      const k = Math.exp(-1.5 * dt);
      wetLeft = false;
      for (let i = 0; i < wet.length; i++) if (wet[i]!) { const v = wet[i]! * k; wet[i] = v < 0.01 ? 0 : v; wetLeft ||= v >= 0.01; }
      dirty = true;
    }
    // A clean stroke: one that keeps lifting, without a stop, lifts faster the longer it goes.
    if ((rubbing || held.size) && stride > 0) { flow += dt; idle = 0; } else if (idle += dt, idle > 0.18) flow = 0;
    if (!signed && signCover(g) < 0.12) {
      signed = true;
      glowAt = 0;
      sounds.glint();
      if (!calm) for (let k = 0; k < 14; k++) spawn((g.sign.x + Math.random() * g.sign.w) * cell, (g.sign.y + Math.random() * g.sign.h) * cell, false, 'rgb(255,226,140)', 2);
      on.say?.(`The signature: ${artist}.`);
    }
    // The hiss follows how fast the swab goes, and how much it lifts, and rises in a clean stroke.
    const target = Math.min(1, speed / Math.max(elapsed, 0.001) / (gw * 1.4)) * (stride > 0 ? 1 : 0.3) * (1 + Math.min(1, flow / 1.4) * 0.4);
    level += (target - level) * Math.min(1, dt * 12);
    hiss.set(melting ? 0 : level);
    speed = 0;
    if (stride) wetLeft = true;
    stride = 0;
    const share = Math.min(1, cleaned(g) / ENOUGH), shown = Math.floor(share * 100);
    if (shown !== told) { told = shown; on.progress(share, swabs); }
    if (!melting && share >= 1) {
      melting = true;
      autoOn(false);
      sounds.varnish();
    }
    if (melting) {
      melt += dt;
      if (melt < 1) { thin(g, Math.min(1, dt * 4)); dirty = true; } else if (g.left) { thin(g, 1); dirty = true; }
      if (melt > 0.5) shine = Math.min(1, (melt - 0.5) / 1.1);
      if (melt > 1.6 && shine === 1) { shine = 2; sounds.glint(); on.finished(); }
    }
    frame(dt);
    if (shine < 2) raf = requestAnimationFrame(loop);
    else { shine = -1; frame(0); }
  }

  size();
  frame(0);
  const before = canvas.toDataURL();
  const watch = new ResizeObserver(() => { const was = cw; size(); if (Math.abs(was - cw) > 1) frame(0); });
  watch.observe(host);
  raf = requestAnimationFrame(loop);
  return {
    before,
    auto: (v) => { if (!melting) autoOn(v); },
    tool: setTool,
    tally: () => ({ crusts: cracked, of: crusts, signature: signed }),
    stop: () => { cancelAnimationFrame(raf); hiss.stop(); watch.disconnect(); },
  };
}

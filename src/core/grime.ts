// Old varnish over a painting, as a field of thickness. Each painting's seed lays it out its own way (smoke in a band
// across the top, patches, a frame of dirt at the edges, or a heavy corner), so a painting is never covered evenly.
// Hard crusts sit in it: a swab barely moves them, a scalpel cracks them off. One spot of thick varnish hides the
// painter's signature. Scrubbing lifts it away.
import { makeRng } from './cut';

export type Layout = 'band' | 'patches' | 'frame' | 'corner';
export interface Crust { x: number; y: number; r: number; hits: number; off: boolean }
export interface Grime {
  w: number;
  h: number;
  /** Thickness per cell: 0 is clean. */
  t: Float32Array;
  /** How hard it is, 0 to 1: a crust gives way slowly, and in flakes. */
  crust: Float32Array;
  /** Colour, 0 amber to 1 brown. */
  tone: Float32Array;
  /** Thickness at the start, and now. */
  start: number;
  left: number;
  layout: Layout;
  crusts: Crust[];
  /** Where the signature lies, in cells, under the thickest varnish. */
  sign: { x: number; y: number; w: number; h: number };
}

export const LAYOUTS: readonly Layout[] = ['band', 'patches', 'frame', 'corner'];
/** Taps of the scalpel a crust takes. */
export const CRUST_TAPS = 3;

/** Smooth value noise in [0, 1], from a lattice of random values. */
function noise(w: number, h: number, step: number, rng: () => number): Float32Array {
  const gw = Math.ceil(w / step) + 2, gh = Math.ceil(h / step) + 2, lattice = Float32Array.from({ length: gw * gh }, rng), out = new Float32Array(w * h);
  const ease = (v: number) => v * v * (3 - 2 * v);
  for (let y = 0; y < h; y++) {
    const fy = y / step, y0 = Math.floor(fy), ty = ease(fy - y0);
    for (let x = 0; x < w; x++) {
      const fx = x / step, x0 = Math.floor(fx), tx = ease(fx - x0), i = y0 * gw + x0;
      const top = lattice[i]! + (lattice[i + 1]! - lattice[i]!) * tx, bottom = lattice[i + gw]! + (lattice[i + gw + 1]! - lattice[i + gw]!) * tx;
      out[y * w + x] = top + (bottom - top) * ty;
    }
  }
  return out;
}

const soft = (v: number): number => Math.max(0, Math.min(1, v / 0.07 + 0.5));

export function makeGrime(w: number, h: number, seed: number): Grime {
  const rng = makeRng(seed), n = w * h, size = Math.max(w, h);
  const broad = noise(w, h, size / 4, rng), fine = noise(w, h, size / 14, rng), tone = noise(w, h, size / 6, rng);
  const layout = LAYOUTS[Math.floor(rng() * LAYOUTS.length)]!, corner = Math.floor(rng() * 4);
  const right = rng() < 0.5;
  const sign = { w: Math.max(6, Math.round(w * 0.26)), h: Math.max(3, Math.round(h * 0.08)), x: 0, y: 0 };
  sign.x = right ? Math.round(w * 0.95) - sign.w : Math.round(w * 0.05);
  sign.y = Math.round(h * 0.93) - sign.h;
  /** How much varnish the layout puts at a cell, 0 to 1, with a soft, uneven edge. */
  const cover = (x: number, y: number, i: number): number => {
    const wobble = (broad[i]! - 0.5) * 0.22 + (fine[i]! - 0.5) * 0.06;
    if (layout === 'band') return soft(0.5 + wobble - y / h);
    if (layout === 'patches') return soft(broad[i]! * 0.8 + fine[i]! * 0.2 - 0.5);
    if (layout === 'frame') return soft(0.17 + wobble - Math.min(x / w, y / h, 1 - x / w, 1 - y / h));
    const cx = corner & 1 ? 1 : 0, cy = corner & 2 ? 1 : 0;
    return soft(0.84 + wobble - Math.hypot(x / w - cx, y / h - cy));
  };
  const t = new Float32Array(n), crust = new Float32Array(n), mask = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // Around the signature the varnish thins out softly, so the spot does not show as a box.
    const i = y * w + x, out = Math.hypot(Math.max(sign.x - x, 0, x - (sign.x + sign.w - 1)), Math.max(sign.y - y, 0, y - (sign.y + sign.h - 1)));
    mask[i] = Math.max(cover(x, y, i), Math.max(0, Math.min(1, 1.3 - out / (sign.h * 1.2) + (fine[i]! - 0.5) * 0.6)));
  }
  // Crusts: a few hard lumps, where there is varnish.
  const crusts: Crust[] = [];
  for (let tries = 0, want = 3 + Math.floor(rng() * 3); crusts.length < want && tries < 200; tries++) {
    const x = size * 0.06 + rng() * (w - size * 0.12), y = size * 0.06 + rng() * (h - size * 0.12), r = size * (0.035 + rng() * 0.025);
    const i = Math.floor(y) * w + Math.floor(x);
    if (mask[i]! < 0.8 || crusts.some((c) => Math.hypot(c.x - x, c.y - y) < c.r + r + size * 0.04)) continue;
    if (x + r > sign.x - 1 && x - r < sign.x + sign.w + 1 && y + r > sign.y - 1 && y - r < sign.y + sign.h + 1) continue;
    crusts.push({ x, y, r, hits: 0, off: false });
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, m = mask[i]!, edge = Math.min(x, y, w - 1 - x, h - 1 - y) / (size * 0.12);
    let c = 0;
    for (const k of crusts) { const d = Math.hypot(x - k.x, y - k.y) / k.r; if (d < 1.15) c = Math.max(c, Math.min(1, (1.15 - d) * 4) * (0.85 + fine[i]! * 0.3)); }
    crust[i] = Math.min(1, c);
    const out = Math.hypot(Math.max(sign.x - x, 0, x - (sign.x + sign.w - 1)), Math.max(sign.y - y, 0, y - (sign.y + sign.h - 1)));
    const over = Math.max(0, Math.min(1, 1 - out / (sign.h * 0.9) + (fine[i]! - 0.5) * 0.5)) * 0.6;
    const v = (0.45 + broad[i]! * 0.35 + fine[i]! * 0.25 + Math.max(0, 1 - edge) * 0.35 + over) * m + crust[i]! * 1.3;
    t[i] = v < 0.06 ? 0 : v;
  }
  for (let k = Math.round(n / 300); k > 0; k--) { // specks of dirt: small and hard, only in the varnish
    const x = Math.floor(rng() * w), y = Math.floor(rng() * h), i = y * w + x;
    if (mask[i]! < 0.5) continue;
    t[i] = t[i]! + 1.2;
    crust[i] = Math.max(crust[i]!, 0.8);
  }
  let start = 0;
  for (let i = 0; i < n; i++) start += t[i]!;
  return { w, h, t, crust, tone, start, left: start, layout, crusts, sign };
}

export interface Lifted { amount: number; flakes: number }

/** One dab of the swab at (x, y), in cells: lifts up to `strength` thickness at its centre, less toward its rim. A crust
 * hardly gives way to a swab. */
export function scrub(g: Grime, x: number, y: number, r: number, strength: number): Lifted {
  let amount = 0, flakes = 0;
  const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(g.w - 1, Math.ceil(x + r)), y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(g.h - 1, Math.ceil(y + r));
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    const d = ((cx - x) ** 2 + (cy - y) ** 2) / (r * r);
    if (d >= 1) continue;
    const i = cy * g.w + cx, had = g.t[i]!;
    if (!had) continue;
    const hard = g.crust[i]!, lift = strength * (1 - d) ** 2 * (1 - hard * 0.88);
    const now = had - lift < 0.05 ? 0 : had - lift;
    g.t[i] = now;
    amount += had - now;
    flakes += (had - now) * hard;
  }
  g.left = Math.max(0, g.left - amount);
  return { amount, flakes };
}

/** The crust under (x, y), in cells, that is still on, if any; a little slack, for a finger. */
export function crustAt(g: Grime, x: number, y: number, slack = 1.5): Crust | undefined {
  let best: Crust | undefined, near = Infinity;
  for (const c of g.crusts) {
    if (c.off) continue;
    const d = Math.hypot(c.x - x, c.y - y);
    if (d < c.r * slack && d < near) { best = c; near = d; }
  }
  return best;
}

/** A tap of the scalpel on a crust. After CRUST_TAPS it cracks off in one chip, and the varnish under it goes with it;
 * returns how much was lifted then (0 for a tap that only cracks it further). */
export function tapCrust(g: Grime, c: Crust): number {
  if (c.off) return 0;
  c.hits++;
  if (c.hits < CRUST_TAPS) return 0;
  c.off = true;
  let amount = 0;
  const reach = c.r * 1.25, x0 = Math.max(0, Math.floor(c.x - reach)), x1 = Math.min(g.w - 1, Math.ceil(c.x + reach)), y0 = Math.max(0, Math.floor(c.y - reach)), y1 = Math.min(g.h - 1, Math.ceil(c.y + reach));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const d = Math.hypot(x - c.x, y - c.y) / reach;
    if (d >= 1) continue;
    const i = y * g.w + x, had = g.t[i]!;
    const now = d < 0.8 ? 0 : had * 0.4;
    g.t[i] = now < 0.05 ? 0 : now;
    g.crust[i] = 0;
    amount += had - g.t[i]!;
  }
  g.left = Math.max(0, g.left - amount);
  return amount;
}

/** How thick the varnish still is over the signature, on average. */
export function signCover(g: Grime): number {
  let sum = 0, n = 0;
  for (let y = g.sign.y; y < g.sign.y + g.sign.h; y++) for (let x = g.sign.x; x < g.sign.x + g.sign.w; x++) { sum += g.t[y * g.w + x] ?? 0; n++; }
  return n ? sum / n : 0;
}

/** How much has been lifted, 0 to 1. */
export const cleaned = (g: Grime): number => (g.start ? 1 - g.left / g.start : 1);

/** Everything left fades by `k` (0 to 1), for the last of it to melt away at once. */
export function thin(g: Grime, k: number): void {
  let left = 0;
  for (let i = 0; i < g.t.length; i++) { const v = g.t[i]! * (1 - k); g.t[i] = v < 0.02 ? 0 : v; left += g.t[i]!; }
  g.left = left;
}

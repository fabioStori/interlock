// Old varnish over a painting, as a field of thickness: thin in most places, built up at the edges,
// with hard crusts that take several passes and specks of dirt. Scrubbing lifts it away.
import { makeRng } from './cut';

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
}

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

export function makeGrime(w: number, h: number, seed: number): Grime {
  const rng = makeRng(seed), n = w * h, size = Math.max(w, h);
  const broad = noise(w, h, size / 4, rng), fine = noise(w, h, size / 14, rng), tone = noise(w, h, size / 6, rng);
  const t = new Float32Array(n), crust = new Float32Array(n);
  const blooms = Array.from({ length: 3 + Math.floor(rng() * 3) }, () => ({ x: rng() * w, y: rng() * h, r: size * (0.07 + rng() * 0.09) }));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, edge = Math.min(x, y, w - 1 - x, h - 1 - y) / (size * 0.12);
    let c = 0;
    for (const b of blooms) c = Math.max(c, Math.exp(-((x - b.x) ** 2 + (y - b.y) ** 2) / (b.r * b.r)) * (0.7 + fine[i]! * 0.6));
    crust[i] = Math.min(1, c);
    t[i] = 0.45 + broad[i]! * 0.4 + fine[i]! * 0.25 + Math.max(0, 1 - edge) * 0.55 + crust[i]! * 1.1;
  }
  for (let k = Math.round(n / 260); k > 0; k--) { // specks of dirt: small and hard
    const x = Math.floor(rng() * w), y = Math.floor(rng() * h), i = y * w + x;
    t[i] = t[i]! + 1.2;
    crust[i] = Math.max(crust[i]!, 0.8);
  }
  let start = 0;
  for (let i = 0; i < n; i++) start += t[i]!;
  return { w, h, t, crust, tone, start, left: start };
}

export interface Lifted { amount: number; flakes: number }

/** One dab of the swab at (x, y), in cells: lifts up to `strength` thickness at its centre, less toward its rim. */
export function scrub(g: Grime, x: number, y: number, r: number, strength: number): Lifted {
  let amount = 0, flakes = 0;
  const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(g.w - 1, Math.ceil(x + r)), y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(g.h - 1, Math.ceil(y + r));
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    const d = ((cx - x) ** 2 + (cy - y) ** 2) / (r * r);
    if (d >= 1) continue;
    const i = cy * g.w + cx, had = g.t[i]!;
    if (!had) continue;
    const hard = g.crust[i]!, lift = strength * (1 - d) ** 2 * (1 - hard * 0.65);
    const now = had - lift < 0.05 ? 0 : had - lift;
    g.t[i] = now;
    amount += had - now;
    flakes += (had - now) * hard;
  }
  g.left = Math.max(0, g.left - amount);
  return { amount, flakes };
}

/** How much has been lifted, 0 to 1. */
export const cleaned = (g: Grime): number => (g.start ? 1 - g.left / g.start : 1);

/** Everything left fades by `k` (0 to 1), for the last of it to melt away at once. */
export function thin(g: Grime, k: number): void {
  let left = 0;
  for (let i = 0; i < g.t.length; i++) { const v = g.t[i]! * (1 - k); g.t[i] = v < 0.02 ? 0 : v; left += g.t[i]!; }
  g.left = left;
}

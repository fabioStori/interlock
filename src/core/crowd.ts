// A crowd at the gallery: visitors stand before part of the canvas, look a while and move along. They hide what is behind them and take nothing.
import { makeRng } from './cut.ts';

/** One visitor: where they stand, in places from the canvas's left edge (`x` is their middle), how wide and how tall, and how they look. */
export interface Visitor { x: number; w: number; tall: number; shade: number; hat: boolean }

/** Seconds a visitor stands looking, and how fast they walk on, in places a second. */
export const LOOK_SECONDS = 7;
export const WALK_SPEED = 0.9;

/** How many visitors: two at the boss, one while practising gently. */
export const crowdCount = (strength = 1): number => Math.max(1, Math.round(2 * strength));

/** Where each visitor is `t` seconds in. The same for a seed; each stops at a new place a little apart from where they were. */
export function visitors(t: number, cols: number, rows: number, n: number, seed: number): Visitor[] {
  const out: Visitor[] = [];
  for (let i = 0; i < n; i++) {
    const rng = makeRng((seed ^ 0x6a11e) + i * 7919), w = Math.min(cols * 0.4, 1.5 + rng() * 0.5), tall = Math.min(rows, rows * (0.5 + rng() * 0.15) + 0.5);
    const shade = Math.floor(rng() * 4), hat = rng() < 0.4, lo = w / 2, hi = cols - w / 2;
    const stop = () => lo + rng() * (hi - lo);
    let at = lo + ((i + 0.5) / n) * (hi - lo), left = t - rng() * LOOK_SECONDS; // each starts at their own place along, some way into their look
    for (;;) {
      if (left < LOOK_SECONDS) break;
      left -= LOOK_SECONDS;
      let to = stop();
      for (let k = 0; k < 4 && Math.abs(to - at) < cols * 0.3; k++) to = stop();
      const walk = Math.abs(to - at) / WALK_SPEED;
      if (left < walk) { at += (to - at) * (left / walk); left = -1; break; }
      left -= walk;
      at = to;
    }
    out.push({ x: at, w, tall, shade, hat });
  }
  return out;
}

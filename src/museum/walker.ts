// The curator's movement along the floor: walking with keys or a stick, or toward a place tapped, running when it is far.
// Pure, so it can be tested without a screen.

export interface Walker {
  x: number;
  /** Speed, units per second; negative is to the left. */
  v: number;
  /** The way the curator faces. */
  face: 1 | -1;
  /** A place to walk to, from a tap. */
  target: number | null;
  /** Steps taken, for the walk cycle. */
  phase: number;
  /** Seconds a direction has been held: held long, a walk becomes a run. */
  hold: number;
}

export const WALK = 62, RUN = 125, DASH = 220, ACCEL = 520, STOP = 900;
/** Farther than this, a walk to a tapped place is a run. */
export const FAR = 70;
/** Farther than this, it is a dash; and holding a key this long runs. */
export const VERY_FAR = 320, HOLD = 0.6;

export const walker = (x: number): Walker => ({ x, v: 0, face: 1, target: null, phase: 0, hold: 0 });

/** One step of time. dir is held keys or the stick, from -1 to 1; it wins over a tapped place. Returns true on arriving. */
export function walk(w: Walker, dt: number, dir: number, lo: number, hi: number): boolean {
  let want = 0, arrived = false;
  w.hold = dir ? w.hold + dt : 0;
  if (dir) { w.target = null; want = dir * (w.hold > HOLD ? RUN : WALK); }
  else if (w.target !== null) {
    const d = w.target - w.x;
    if (Math.abs(d) < 0.6) { w.x = w.target; w.target = null; w.v = 0; arrived = true; }
    else {
      // across a long room or two, faster still
      const top = Math.abs(d) > VERY_FAR ? Math.min(DASH * 3, DASH + (Math.abs(d) - VERY_FAR) * 0.8) : Math.abs(d) > FAR ? RUN : WALK;
      // Slow down near the end, so it never overshoots.
      want = Math.sign(d) * Math.min(top, Math.sqrt(2 * STOP * Math.abs(d)) * 0.9);
    }
  }
  const speeding = want !== 0 && (w.v === 0 || Math.sign(want) === Math.sign(w.v)) && Math.abs(want) > Math.abs(w.v);
  const rate = speeding ? ACCEL : STOP;
  w.v = w.v < want ? Math.min(want, w.v + rate * dt) : Math.max(want, w.v - rate * dt);
  w.x += w.v * dt;
  if (w.x < lo) { w.x = lo; w.v = 0; if (w.target !== null && w.target <= lo) { w.target = null; arrived = true; } }
  if (w.x > hi) { w.x = hi; w.v = 0; if (w.target !== null && w.target >= hi) { w.target = null; arrived = true; } }
  if (w.target !== null && Math.abs(w.target - w.x) < 0.6 && Math.abs(w.v) < 30) { w.x = w.target; w.target = null; w.v = 0; arrived = true; }
  if (Math.abs(w.v) > 2) w.face = w.v > 0 ? 1 : -1;
  w.phase += Math.min(Math.abs(w.v), RUN * 1.2) * dt / 14;
  return arrived;
}

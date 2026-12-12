// The curator's movement: walking with keys or a stick, or toward a place tapped, running when it is far;
// and up and down, jumping onto the great hall's scaffolding and dropping off it.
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
  /** Height above the floor, and speed up or down. */
  y: number; vy: number;
  /** What the curator stands on: -1 the floor, a ledge's index, or null in the air. */
  on: number | null;
  /** Seconds since last standing on something, so a jump just after stepping off still counts. */
  air: number;
  /** Seconds left on a jump pressed a little before landing. */
  buffer: number;
}

/** Something to stand on above the floor: a step or plank of scaffolding, one way, so it is jumped onto from below. */
export interface Ledge { x0: number; x1: number; y: number; /** Where to jump from to land on it. */ up: number }

export const WALK = 62, RUN = 125, DASH = 220, ACCEL = 520, STOP = 900;
/** Farther than this, a walk to a tapped place is a run. */
export const FAR = 70;
/** Farther than this, it is a dash; and holding a key this long runs. */
export const VERY_FAR = 320, HOLD = 0.6;

/** A jump rises about 23 units: from the floor onto a step, from a step onto the plank, never both at once. */
export const GRAVITY = 560, JUMP = 160, COYOTE = 0.1, BUFFER = 0.14;

export const walker = (x: number): Walker => ({ x, v: 0, face: 1, target: null, phase: 0, hold: 0, y: 0, vy: 0, on: -1, air: 0, buffer: 0 });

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

/** Asks for a jump: it happens on the next step of time, or on landing if that is very soon. */
export function jump(w: Walker): void { w.buffer = BUFFER; }

/** Down through the ledge stood on, to whatever is under it. Returns false on the floor. */
export function drop(w: Walker): boolean {
  if (w.on === null || w.on < 0) return false;
  w.on = null; w.y -= 0.01; w.vy = 0; w.air = COYOTE + 1;
  return true;
}

/** Up and down for one step of time: jumping, falling, landing on the floor or a ledge. Returns true on landing. */
export function fall(w: Walker, dt: number, ledges: readonly Ledge[]): boolean {
  w.buffer = Math.max(0, w.buffer - dt);
  if (w.on !== null && w.on >= 0) {
    const l = ledges[w.on];
    // walked off the end
    if (!l || w.x < l.x0 || w.x > l.x1) w.on = null;
  }
  if (w.on !== null) w.air = 0; else w.air += dt;
  if (w.buffer > 0 && w.air <= COYOTE) { w.buffer = 0; w.on = null; w.vy = JUMP; w.air = COYOTE + 1; }
  if (w.on !== null) return false;
  const was = w.y;
  w.vy = Math.max(-400, w.vy - GRAVITY * dt);
  w.y += w.vy * dt;
  if (w.vy > 0) return false;
  // land on the highest thing passed on the way down
  let best = -1, top = 0;
  ledges.forEach((l, i) => { if (w.x >= l.x0 && w.x <= l.x1 && was >= l.y && w.y <= l.y && l.y >= top) { best = i; top = l.y; } });
  if (best < 0 && w.y > 0) return false;
  w.y = top; w.vy = 0; w.on = best; w.air = 0;
  return true;
}
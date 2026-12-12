// Timing for the two bench treatments: flakes of lifting paint that breathe up and down, set when they lie flat, and
// tacks driven into a stretcher on a beat, opposite sides in turn. Pure, so it can be tested.

/** How far a flake is lifted at time t (seconds): 0 flat, 1 highest. It rests flat a moment at the bottom of each breath. */
export function lift(t: number, period: number, phase: number): number {
  const x = (((t / period + phase) % 1) + 1) % 1;
  // flat for the first fifth of each breath, then up and down again
  return x < 0.2 ? 0 : Math.sin(((x - 0.2) / 0.8) * Math.PI) ** 2;
}

/** A press at or below this lift sets the flake. */
export const FLAT = 0.12;
/** Presses on a lifted flake before the next press sets it anyway. */
export const MOST_CRUMPLES = 3;

export interface Flake { x: number; y: number; period: number; phase: number }

/** Where the flakes are and how each breathes: apart from one another, each at its own pace. */
export function flakes(rng: () => number, n: number): Flake[] {
  const out: Flake[] = [];
  for (let tries = 0; out.length < n && tries < 400; tries++) {
    const x = 0.16 + rng() * 0.68, y = 0.16 + rng() * 0.68;
    if (out.every((f) => Math.hypot(f.x - x, f.y - y) > 0.2)) out.push({ x, y, period: 1.6 + rng() * 1.3, phase: rng() });
  }
  return out;
}

/** Seconds between beats while tacking. */
export const BEAT = 0.75;
/** A tap within this many seconds of a beat drives the tack straight; any other leaves it crooked. */
export const ON_BEAT = 0.13;

export type Side = 'top' | 'bottom' | 'left' | 'right';
export interface Tack { side: Side; at: number }

/** The tacks in the order they go in: the middle of each side first, then outwards, always the opposite side next. */
export function tackOrder(): Tack[] {
  const rounds: [number, number][] = [[0.5, 0.5], [0.25, 0.75], [0.75, 0.25]];
  return rounds.flatMap(([a, b]) => [{ side: 'top', at: a }, { side: 'bottom', at: b }, { side: 'left', at: a }, { side: 'right', at: b }] as Tack[]);
}

/** How far a tap at time t (seconds since the first beat) is from the nearest beat, in seconds; negative is early. */
export function offBeat(t: number, beat = BEAT): number {
  const k = Math.round(t / beat);
  return t - k * beat;
}

/** Whether a tap drives its tack straight. */
export const straight = (t: number, beat = BEAT): boolean => Math.abs(offBeat(t, beat)) <= ON_BEAT * (beat / BEAT);

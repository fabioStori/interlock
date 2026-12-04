// One track per painting, fetched only when it is played. Tracks fade into each other.
import { context } from './sounds';

const LOUD = 0.5, QUIET = 0.2, STEP = 50;

let want = '', quiet = false, rush = false, scale = 1;
let now: HTMLAudioElement | null = null;
const leaving = new Set<HTMLAudioElement>();
/** How loud each track is meant to be. Kept here, as on iPhones a track's own volume stays at 1 whatever it is set to. */
const loud = new Map<HTMLAudioElement, number>();
/** Where a track's own volume cannot change, it goes through the sound engine, which can. */
const gains = new Map<HTMLAudioElement, GainNode>();
let timer = 0;
let fadable: boolean | null = null;
/** Whether this browser lets a page change a track's volume. iPhones and iPads do not. */
const canFade = (): boolean => {
  if (fadable === null) { const probe = new Audio(); probe.volume = 0.5; fadable = Math.abs(probe.volume - 0.5) < 0.01; }
  return fadable;
};

const level = () => (quiet ? QUIET : LOUD) * scale;
const may = () => scale > 0 && !document.hidden;
const setLoud = (a: HTMLAudioElement, v: number) => {
  loud.set(a, v);
  a.volume = v;
  const g = gains.get(a);
  if (g) g.gain.value = v;
};
/** Can this track get softer? Where it cannot, it stops at once instead of fading. */
const fades = (a: HTMLAudioElement) => canFade() || gains.has(a);
function route(a: HTMLAudioElement): void {
  const ctx = context();
  if (canFade() || gains.has(a) || !ctx) return;
  try {
    const g = ctx.createGain();
    g.gain.value = loud.get(a) ?? 0;
    ctx.createMediaElementSource(a).connect(g).connect(ctx.destination);
    gains.set(a, g);
  } catch { /* plays at full volume, as before */ }
}

function stop(a: HTMLAudioElement): void {
  a.pause();
  a.removeAttribute('src');
  a.load();
  leaving.delete(a);
  loud.delete(a);
  gains.get(a)?.disconnect();
  gains.delete(a);
}
function fade(): void {
  for (const a of leaving) {
    const v = Math.max(0, (loud.get(a) ?? 0) - 0.05);
    if (v === 0 || !fades(a)) stop(a);
    else setLoud(a, v);
  }
  if (now) {
    const v = loud.get(now) ?? 0, to = level();
    setLoud(now, !fades(now) || Math.abs(to - v) < 0.02 ? to : v + Math.sign(to - v) * 0.02);
  }
  if (!leaving.size && (!now || loud.get(now) === level())) { clearInterval(timer); timer = 0; }
}
function sync(): void {
  if (now) {
    route(now);
    now.playbackRate = rush ? 1.12 : 1;
    if (!may()) now.pause();
    else if (now.paused) void now.play().catch(() => { /* not before the first touch: tried again then */ });
  }
  if (!timer) timer = window.setInterval(fade, STEP);
  fade();
}

export const music = {
  /** The track for a painting, or the title's. Keeps going if it already plays. */
  play(id: string): void {
    rush = false;
    if (id !== want) {
      want = id;
      if (now) { if (fades(now)) leaving.add(now); else stop(now); }
      now = new Audio(`${import.meta.env.BASE_URL}music/${id}.mp3`);
      now.loop = true;
      now.preload = 'none';
      setLoud(now, 0);
    }
    sync();
  },
  /** Softer behind cards. */
  hush(v: boolean): void { if (quiet !== v) { quiet = v; sync(); } },
  /** Faster while the clock runs out. */
  rush(v: boolean): void { if (rush !== v) { rush = v; sync(); } },
  /** From 0, silent, to 1. */
  volume(v: number): void { scale = Math.max(0, Math.min(1, v)); sync(); },
  get state() { return { track: want, playing: !!now && !now.paused }; },
};
// Touches count as a gesture only once the finger lifts.
for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown']) addEventListener(type, () => { if (now && (now.paused || (!canFade() && !gains.has(now))) && may()) sync(); }, true);
document.addEventListener('visibilitychange', sync);

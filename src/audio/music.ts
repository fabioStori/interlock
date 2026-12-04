// One track per painting, fetched only when it is played. Tracks fade into each other.
const LOUD = 0.5, QUIET = 0.2, STEP = 50;

let want = '', quiet = false, rush = false, on = true, soundOn = true;
let now: HTMLAudioElement | null = null;
const leaving = new Set<HTMLAudioElement>();
let timer = 0;

const level = () => (quiet ? QUIET : LOUD);
const may = () => on && soundOn && !document.hidden;

function fade(): void {
  for (const a of leaving) {
    a.volume = Math.max(0, a.volume - 0.05);
    if (a.volume === 0) { a.pause(); a.removeAttribute('src'); a.load(); leaving.delete(a); }
  }
  if (now) now.volume = Math.abs(level() - now.volume) < 0.02 ? level() : now.volume + Math.sign(level() - now.volume) * 0.02;
  if (!leaving.size && (!now || now.volume === level())) { clearInterval(timer); timer = 0; }
}
function sync(): void {
  if (now) {
    now.playbackRate = rush ? 1.12 : 1;
    if (!may()) now.pause();
    else if (now.paused) void now.play().catch(() => { /* not before the first click: tried again then */ });
  }
  if (!timer) timer = window.setInterval(fade, STEP);
}

export const music = {
  /** The track for a painting, or the title's. Keeps going if it already plays. */
  play(id: string): void {
    rush = false;
    if (id !== want) {
      want = id;
      if (now) leaving.add(now);
      now = new Audio(`${import.meta.env.BASE_URL}music/${id}.mp3`);
      now.loop = true;
      now.volume = 0;
      now.preload = 'none';
    }
    sync();
  },
  /** Softer behind cards. */
  hush(v: boolean): void { if (quiet !== v) { quiet = v; sync(); } },
  /** Faster while the clock runs out. */
  rush(v: boolean): void { if (rush !== v) { rush = v; sync(); } },
  toggle(v: boolean): void { on = v; sync(); },
  withSound(v: boolean): void { soundOn = v; sync(); },
  get state() { return { track: want, playing: !!now && !now.paused }; },
};
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { if (now?.paused && may()) sync(); }, true);
document.addEventListener('visibilitychange', sync);

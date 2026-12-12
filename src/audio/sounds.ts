// Synthesised sounds with a little random variation, so repeats never sound identical.
let ctx: AudioContext | null = null;
let bus: DynamicsCompressorNode | null = null;
let volume = 0.6;
export const setVolume = (v: number): void => { volume = v; };
/** The sound engine, once a touch or click has started it. */
export const context = (): AudioContext | null => ctx;

/** The sound engine's maker: older iPhones name it differently, and some browsers have none, so the game plays on in silence. */
const Engine: typeof AudioContext | undefined = globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

/** Browsers only allow audio after a user gesture. */
export function unlockAudio(): void {
  if (!ctx) {
    if (!Engine) return;
    // On iPhones these sounds would follow the silent switch while the music plays on: both play alike instead.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'playback';
    try {
      ctx = new Engine();
      bus = ctx.createDynamicsCompressor(); // cascades stack many notes
      bus.connect(ctx.destination);
    } catch { ctx = null; bus = null; return; }
  }
  // Safari also stops sounds as 'interrupted', after a call or a trip to another app.
  if (ctx.state !== 'running') void ctx.resume().catch(() => { /* tried again at the next touch */ });
}
// A touch counts as a gesture only once the finger lifts, so pressing a piece alone cannot start sounds on a phone.
for (const type of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(type, () => { if (!ctx || ctx.state !== 'running') unlockAudio(); }, true);

const vary = (v: number, amount = 0.06) => v * (1 + (Math.random() - 0.5) * 2 * amount);
const SCALE = [0, 2, 4, 7, 9];
/** Nth note of a major pentatonic scale: any two sound good together. */
const note = (n: number, base = 330) => base * 2 ** ((SCALE[n % 5]! + 12 * Math.floor(n / 5)) / 12);

function tone(freq: number, at: number, length: number, gain: number, type: OscillatorType = 'sine', slide = 1): void {
  if (!ctx || volume === 0) return;
  const t = ctx.currentTime + at, osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide !== 1) osc.frequency.exponentialRampToValueAtTime(freq * slide, t + length);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain * volume, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(g).connect(bus!);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

function knock(freq: number, length: number, gain: number): void {
  if (!ctx || volume === 0) return;
  const n = Math.floor(ctx.sampleRate * length), buffer = ctx.createBuffer(1, n, ctx.sampleRate), d = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buffer;
  filter.type = 'bandpass';
  filter.frequency.value = vary(freq, 0.12);
  filter.Q.value = 1.4;
  g.gain.value = gain * volume;
  src.connect(filter).connect(g).connect(bus!);
  src.start();
}

/** A plucked string, like a harpsichord, at a time on the sound engine's clock: the gallery talk's tune is played ahead of time with these. */
export function pluckAt(freq: number, when: number, length = 0.4, gain = 0.06): void {
  if (!ctx) return;
  const at = Math.max(0, when - ctx.currentTime);
  tone(freq, at, length, gain, 'triangle');
  tone(freq * 2, at, length * 0.5, gain * 0.35, 'square');
  tone(freq * 3, at, length * 0.25, gain * 0.15, 'sine');
}

export const sounds = {
  pick: () => knock(2100, 0.04, 0.5),
  drop: () => knock(420, 0.06, 0.4),
  /** Pitch climbs with the chain. */
  join: (combo: number) => {
    const n = Math.min(combo, 12);
    knock(2600, 0.03, 0.6);
    tone(note(n), 0, 0.13, 0.14, 'triangle');
    tone(note(n + 2), 0.05, 0.18, 0.1, 'triangle');
  },
  slam: (size: number, combo: number) => {
    knock(200, 0.14, 1.1);
    tone(vary(95), 0, 0.2, 0.3 + size * 0.04, 'sine', 0.6);
    for (let i = 0; i < Math.min(4, size + 1); i++) tone(note(Math.min(combo, 12) + i * 2), 0.03 + i * 0.045, 0.22, 0.1, 'triangle');
  },
  tick: (i: number) => tone(note(Math.min(i, 14), 440), 0, 0.08, 0.07, 'square'),
  mistake: () => { knock(140, 0.2, 1); tone(155, 0, 0.28, 0.14, 'sawtooth', 0.6); tone(164, 0, 0.28, 0.1, 'sawtooth', 0.6); },
  special: () => [0, 4, 7, 9].forEach((n, i) => tone(note(n, 523), i * 0.05, 0.25, 0.07)),
  blast: (kind: string) => {
    if (kind === 'bomb') { knock(90, 0.5, 2); tone(120, 0, 0.5, 0.35, 'sine', 0.3); }
    else if (kind === 'prism') for (let i = 0; i < 8; i++) tone(note(i, 392), i * 0.04, 0.3, 0.08, 'triangle');
    else tone(300, 0, 0.35, 0.12, 'sawtooth', 5);
  },
  target: () => [0, 2, 4, 5, 7].forEach((n, i) => tone(note(n, 392), i * 0.08, 0.5, 0.13, 'triangle')),
  complete: () => [261.6, 329.6, 392, 523.3, 659.3].forEach((f, i) => tone(f, i * 0.07, 1.2, 0.12, 'triangle')),
  /** A piece finds its own place. */
  settle: (i: number) => { knock(900, 0.03, 0.2); tone(note(Math.round(i), 262), 0, 0.4, 0.06); },
  varnish: () => [196, 293.7, 392, 493.9, 587.3, 784].forEach((f, i) => { tone(f, i * 0.2, 2.6, 0.07); tone(f * 1.003, i * 0.2, 2.6, 0.04, 'triangle'); }),
  /** A glint of gold or a clean shine at the end of a painting. */
  glint: () => [1568, 2093, 2349, 3136].forEach((f, i) => tone(f, i * 0.07, 0.6, 0.035)),
  /** A firework opening. */
  /** What a boss does to the loose pieces. */
  caw: () => { tone(vary(560), 0, 0.16, 0.06, 'sawtooth', 0.75); tone(vary(520), 0.2, 0.2, 0.06, 'sawtooth', 0.7); },
  gust: () => { knock(700, 0.6, 0.7); knock(1100, 0.45, 0.4); },
  wave: () => { knock(320, 0.8, 0.9); knock(1600, 0.5, 0.25); },
  twirl: () => [0, 2, 4, 7].forEach((n, i) => tone(note(n, 660), i * 0.05, 0.2, 0.05, 'triangle')),
  snatch: () => { knock(3200, 0.05, 0.4); tone(900, 0.03, 0.12, 0.04, 'triangle', 0.5); },
  thunder: () => { knock(70, 1.4, 1.6); knock(150, 0.7, 0.8); },
  burst: () => { knock(110, 0.35, 0.8); tone(vary(880, 0.2), 0.05, 0.5, 0.025, 'triangle', 0.5); },
  cash: () => { tone(988, 0, 0.1, 0.08, 'square'); tone(1319, 0.08, 0.25, 0.08, 'square'); },
  deny: () => tone(180, 0, 0.12, 0.1, 'square'),
  clock: () => knock(1500, 0.03, 0.5),
  lose: () => [392, 349, 311, 247].forEach((f, i) => tone(f, i * 0.16, 0.5, 0.12, 'triangle')),
  boost: () => tone(400, 0, 0.3, 0.14, 'triangle', 2.5),
  /** A crust of old varnish cracks off. */
  flake: () => knock(vary(3600, 0.2), 0.03, 0.22),
  /** The scalpel taps a crust: a dry tick, higher with each tap (1 to 3). */
  tap: (n: number) => { knock(vary(1800 + n * 500, 0.06), 0.025, 0.4); knock(260, 0.04, 0.3); },
  /** A whole crust cracks off in one chip. */
  crack: () => { knock(4200, 0.03, 0.5); knock(900, 0.06, 0.6); knock(180, 0.12, 0.8); tone(note(9, 392), 0.03, 0.25, 0.035, 'triangle'); },
  /** A wrong place in Find the details: soft, it costs nothing. */
  miss: () => knock(500, 0.05, 0.25),
  /** The loupe nears a detail: a soft note, higher the closer it is (level 0 to 4). */
  warm: (level: number) => tone(note(level * 2 + 3, 392), 0, 0.16, 0.03, 'sine'),
  /** A brass pin goes in: a light tap, then a wooden tock. */
  pin: () => { knock(2400, 0.02, 0.35); knock(320, 0.09, 0.7); tone(note(7, 392), 0.02, 0.3, 0.04, 'triangle'); },
  /** A footstep on the museum's wooden floor. */
  step: () => knock(vary(190, 0.12), 0.035, 0.12),
  /** Into another room of the museum. */
  bell: () => { tone(1046.5, 0, 1.3, 0.07, 'sine'); tone(1318.5, 0.01, 1.1, 0.045, 'sine'); tone(2093, 0, 0.6, 0.025, 'sine'); },
  room: () => tone(note(5, 392), 0, 0.22, 0.025, 'sine'),
  /** A stamp on a gallery label. */
  stamp: () => { knock(140, 0.16, 1.1); knock(1200, 0.04, 0.35); },
};

/** A swab on old varnish: a hiss that rises and falls with how fast it moves. */
export function scrubber(): { set: (level: number) => void; stop: () => void } {
  if (!ctx || !bus) return { set: () => {}, stop: () => {} };
  const c = ctx, n = Math.floor(c.sampleRate * 1.5), buffer = c.createBuffer(1, n, c.sampleRate), d = buffer.getChannelData(0);
  for (let i = 0, last = 0; i < n; i++) { last = last * 0.55 + (Math.random() * 2 - 1) * 0.45; d[i] = last; }
  const src = c.createBufferSource(), band = c.createBiquadFilter(), g = c.createGain();
  src.buffer = buffer; src.loop = true; band.type = 'bandpass'; band.frequency.value = 1000; band.Q.value = 0.9; g.gain.value = 0;
  src.connect(band).connect(g).connect(bus); src.start();
  let stopped = false;
  return {
    set: (level) => { if (stopped) return; const v = Math.max(0, Math.min(1, level)); g.gain.setTargetAtTime(v * 0.5 * volume, c.currentTime, 0.04); band.frequency.setTargetAtTime(800 + v * 2200, c.currentTime, 0.06); },
    stop: () => { if (stopped) return; stopped = true; g.gain.setTargetAtTime(0, c.currentTime, 0.04); src.stop(c.currentTime + 0.3); },
  };
}

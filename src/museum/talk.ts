// The gallery talk: a rhythm game at the lecture corner. A plucked tune plays and notes come down two lanes;
// hitting them on the beat keeps the listeners interested, and every phrase played well lights up a detail of the painting.
// Pure: the tune, the notes, the judging and the crowd, with time in seconds from the first beat. randomness comes in as rng.

/** A note to hit: on a beat (from 0), in a lane, held for some beats if hold > 0. */
export interface Note { beat: number; lane: 0 | 1; hold: number; phrase: number }
/** A sound in the tune: the melody's plucks and the bass, in semitones from middle C. */
export interface Pluck { beat: number; pitch: number; length: number; bass: boolean }
export interface Song { bpm: number; beats: number; phrases: number; notes: Note[]; tune: Pluck[] }
export type Grade = 'perfect' | 'good' | 'miss';

/** Beats in a bar and bars in a phrase; phrases in a talk. */
export const BAR = 4, PHRASE = 2, PHRASES = 8;
/** How far off a hit may be, in seconds, either side of the beat. */
export const PERFECT = 0.06, GOOD = 0.13;
/** The tempo for each level: slower for a first talk, faster with more details found. */
export const TEMPI = [84, 96, 108] as const;

// I, vi, IV, V in C, as chord tones in semitones from middle C
const CHORDS = [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]] as const;

/** The tune and its notes for a talk: level 0, 1 or 2 sets the tempo and how busy the notes are; one lane puts every note in the first. */
export function song(level: 0 | 1 | 2, rng: () => number, oneLane = false, slow = false): Song {
  const bpm = TEMPI[level] - (slow ? 16 : 0), bars = PHRASES * PHRASE, notes: Note[] = [], tune: Pluck[] = [];
  let last = 12, lane: 0 | 1 = 0;
  for (let bar = 0; bar < bars; bar++) {
    const chord = CHORDS[bar % 4]!, phrase = Math.floor(bar / PHRASE), end = bar % PHRASE === PHRASE - 1, b0 = bar * BAR;
    tune.push({ beat: b0, pitch: chord[0] - 12, length: 1.8, bass: true }, { beat: b0 + 2, pitch: chord[0] - 12 + (rng() < 0.5 ? 7 : 0), length: 1.8, bass: true });
    // the melody walks the chord in eighths, a phrase ending on a held note
    let walk = Math.floor(rng() * 3), up = rng() < 0.5 ? 1 : -1;
    for (let e = 0; e < BAR * 2; e++) {
      const beat = b0 + e / 2;
      if (end && e > 4) break;
      if (rng() < 0.25) up = -up;
      walk = Math.max(0, Math.min(5, walk + up));
      const pitch = chord[walk % 3]! + 12 * Math.floor(walk / 3);
      const hold = end && e === 4 ? 1.5 : 0;
      tune.push({ beat, pitch, length: hold ? hold * 0.9 : 0.45, bass: false });
      // which of these are notes to hit: half the beats at first, every beat later, some eighths at the top level
      const onBeat = e % 2 === 0, strong = e % 4 === 0;
      const note = hold > 0 || (level === 0 ? strong : onBeat || (level === 2 && rng() < 0.3));
      if (!note) continue;
      if (!oneLane) lane = pitch > last ? 1 : pitch < last ? 0 : (1 - lane) as 0 | 1;
      last = pitch;
      notes.push({ beat, lane: oneLane ? 0 : lane, hold, phrase });
    }
  }
  // the closing chord
  tune.push({ beat: bars * BAR, pitch: -12, length: 2.5, bass: true }, { beat: bars * BAR, pitch: 12, length: 2.5, bass: false }, { beat: bars * BAR, pitch: 16, length: 2.5, bass: false });
  return { bpm, beats: bars * BAR, phrases: PHRASES, notes, tune };
}

/** The frequency of a pitch, in semitones from middle C. */
export const hz = (pitch: number): number => 261.63 * 2 ** (pitch / 12);

/** How good a hit is, this far from its beat in seconds, or null if too far to be this note. */
export function judge(off: number): Grade | null {
  const d = Math.abs(off);
  return d <= PERFECT ? 'perfect' : d <= GOOD ? 'good' : null;
}

export interface Talk {
  song: Song;
  /** Seconds per beat. */
  spb: number;
  /** Each note's grade, once judged. */
  grades: (Grade | undefined)[];
  /** A held note in each lane, by index, while held. */
  holding: [number | null, number | null];
  streak: number; best: number;
  /** From 0 to 1: how taken the listeners are. */
  interest: number;
  listeners: number;
  /** Listeners when the talk began, and the most the benches may hold. */
  started: number; seats: number;
  /** Phrases played well, each lighting a detail. */
  lit: number[];
  /** When the last listener wandered off, so not all go at once. */
  lastLeft: number;
  /** Visitors can come over: during the opening hour, not in a rehearsal. */
  open: boolean;
}
export type TalkEvent = { kind: 'hit'; grade: Grade; lane: 0 | 1 } | { kind: 'miss'; lane: 0 | 1 } | { kind: 'phrase'; phrase: number } | { kind: 'join' } | { kind: 'leave' };

export function startTalk(s: Song, listeners: number, open: boolean): Talk {
  return { song: s, spb: 60 / s.bpm, grades: s.notes.map(() => undefined), holding: [null, null], streak: 0, best: 0, interest: 0.5, listeners, started: listeners, seats: Math.max(listeners, 10), lit: [], lastLeft: -9, open };
}

/** The time of a note, in seconds from the first beat. */
export const at = (t: Talk, n: Note): number => n.beat * t.spb;

const gain = (t: Talk, g: Grade, ev: TalkEvent[]) => {
  t.interest = Math.min(1, t.interest + (g === 'perfect' ? 0.045 : 0.025));
  t.streak++;
  t.best = Math.max(t.best, t.streak);
  // a long run of good notes draws a passer-by to the benches
  if (t.open && t.streak % 10 === 0 && t.listeners < t.seats) { t.listeners++; ev.push({ kind: 'join' }); }
};
const lose = (t: Talk, now: number, ev: TalkEvent[]) => {
  t.interest = Math.max(0, t.interest - 0.08);
  t.streak = 0;
  // when interest is low, now and then someone yawns and wanders off; the talk goes on
  if (t.interest < 0.35 && t.listeners > 0 && now - t.lastLeft > 3) { t.listeners--; t.lastLeft = now; ev.push({ kind: 'leave' }); }
};

/** A lane pressed at a time: the nearest note waiting in it, if near enough. */
export function press(t: Talk, lane: 0 | 1, now: number): TalkEvent[] {
  const ev: TalkEvent[] = [];
  let best = -1, bestD = Infinity;
  t.song.notes.forEach((n, i) => {
    if (n.lane !== lane || t.grades[i]) return;
    const d = Math.abs(now - at(t, n));
    if (d < bestD) { best = i; bestD = d; }
  });
  const g = best < 0 ? null : judge(now - at(t, t.song.notes[best]!));
  if (!g) return ev;
  t.grades[best] = g;
  if (t.song.notes[best]!.hold > 0) t.holding[lane] = best;
  gain(t, g, ev);
  ev.push({ kind: 'hit', grade: g, lane });
  phraseDone(t, t.song.notes[best]!.phrase, ev);
  return ev;
}

/** A lane let go: a held note let go too early loses its sweep. */
export function release(t: Talk, lane: 0 | 1, now: number): TalkEvent[] {
  const ev: TalkEvent[] = [], i = t.holding[lane];
  if (i === null) return ev;
  t.holding[lane] = null;
  const n = t.song.notes[i]!, end = at(t, n) + n.hold * t.spb;
  if (now < end - GOOD * 1.5) { t.grades[i] = 'good'; lose(t, now, ev); }
  return ev;
}

/** Time passes: notes gone by unplayed are missed, and holds kept to their end are done. */
export function advance(t: Talk, now: number): TalkEvent[] {
  const ev: TalkEvent[] = [];
  t.song.notes.forEach((n, i) => {
    if (t.grades[i] || now - at(t, n) <= GOOD) return;
    t.grades[i] = 'miss';
    lose(t, now, ev);
    ev.push({ kind: 'miss', lane: n.lane });
    phraseDone(t, n.phrase, ev);
  });
  for (const lane of [0, 1] as const) {
    const i = t.holding[lane];
    if (i !== null && now >= at(t, t.song.notes[i]!) + t.song.notes[i]!.hold * t.spb) t.holding[lane] = null;
  }
  return ev;
}

/** Once every note of a phrase is judged: played well (at most one miss), it lights a detail. */
function phraseDone(t: Talk, phrase: number, ev: TalkEvent[]): void {
  const mine = t.song.notes.map((n, i) => (n.phrase === phrase ? t.grades[i] : 'x'));
  if (mine.some((g) => g === undefined) || t.lit.includes(phrase)) return;
  if (mine.filter((g) => g === 'miss').length <= 1) { t.lit.push(phrase); ev.push({ kind: 'phrase', phrase }); }
}

/** The talk is over once the closing chord has rung. */
export const ended = (t: Talk, now: number): boolean => now >= (t.song.beats + 2) * t.spb;

export interface TalkResult { perfect: number; good: number; miss: number; best: number; listeners: number; lit: number; given: number }
/** How the talk went, and what the listeners give: more for more of them, more taken, and more details shown. */
export function result(t: Talk): TalkResult {
  const count = (g: Grade) => t.grades.filter((x) => x === g).length;
  return { perfect: count('perfect'), good: count('good'), miss: t.grades.filter((x) => x !== 'perfect' && x !== 'good').length, best: t.best, listeners: t.listeners, lit: t.lit.length,
    given: t.open ? Math.round(t.listeners * (0.5 + t.interest * 2)) + t.lit.length : 0 };
}

/** The level of a talk: livelier once more paintings have had their details found. */
export const levelFor = (found: number): 0 | 1 | 2 => (found >= 8 ? 2 : found >= 3 ? 1 : 0);

/** The timing offset from taps along to a click: the middle of how late they were, in seconds, within reason. */
export function calibrate(offsets: readonly number[]): number {
  if (!offsets.length) return 0;
  const s = [...offsets].sort((a, b) => a - b), mid = s[Math.floor(s.length / 2)]!;
  return Math.max(-0.25, Math.min(0.25, mid));
}

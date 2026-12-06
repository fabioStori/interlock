// The campaign for two: what each painting asks of the pair, who does what, and who painted what.
import { KINDS, type Kind } from './living.ts';
import type { Layout } from './layout.ts';
import type { BossRules } from './items.ts';
import { PART_NAMES, type DuoSpec, type RoundSpec } from './round.ts';
import type { TwistId } from './twists.ts';

/** The challenges a painting can set. Each act practises one, and its boss is the same challenge made harder. */
export type Challenge = 'halves' | 'relay' | 'reach' | 'briefs' | 'sweep' | 'eyes' | 'warden';
export interface ChallengeInfo {
  name: string;
  /** The goal against one player's, on the act's ordinary paintings and on its boss. */
  goal: number; bossGoal: number;
  /** Its boss, in DUO_BOSSES. */
  boss: string;
  /** The first act it may come in. */
  from: 1 | 2;
  /** Needs a screen each, so it is never drawn at one computer. */
  two?: boolean;
}
export const CHALLENGES: Record<Challenge, ChallengeInfo> = {
  halves: { name: 'Halves', goal: 1.8, bossGoal: 1.6, boss: 'corners', from: 1 },
  reach: { name: 'Reach', goal: 1.15, bossGoal: 1.05, boss: 'line', from: 1 },
  briefs: { name: 'Briefs', goal: 1.5, bossGoal: 1.4, boss: 'back-to-back', from: 1 },
  relay: { name: 'Sort and fit', goal: 1.4, bossGoal: 1.3, boss: 'by-place', from: 2 },
  warden: { name: 'Builder and Warden', goal: 1.35, bossGoal: 1.3, boss: 'magpies', from: 2 },
  sweep: { name: 'Varnishing', goal: 1.5, bossGoal: 1.45, boss: 'exhibition', from: 2 },
  eyes: { name: 'Eyes and Hands', goal: 1.25, bossGoal: 1.2, boss: 'eyes', from: 2, two: true },
};
export const isChallenge = (x: unknown): x is Challenge => typeof x === 'string' && Object.hasOwn(CHALLENGES, x);
/** Three different challenges, one an act: the first from those easiest to learn, the second from the others. */
export function drawActs(rng: () => number, oneScreen = false): Challenge[] {
  const all = (Object.keys(CHALLENGES) as Challenge[]).filter((c) => !(oneScreen && CHALLENGES[c].two));
  const pick = (from: Challenge[]) => from[Math.floor(rng() * from.length)]!;
  const a = pick(all.filter((c) => CHALLENGES[c].from === 1)), later = all.filter((c) => c !== a);
  const b = pick(later.filter((c) => CHALLENGES[c].from === 2));
  return [a, b, pick(later.filter((c) => c !== b))];
}
/** Ideas on trial in the campaign for two. The others ask too much of a pair at once, or need things a pair does not share. */
export const DUO_TWISTS: readonly TwistId[] = ['commission'];
export const PLAYER_COLOURS = [0x5aa9ff, 0xffa24a] as const;
export const PLAYER_CSS = ['#5aa9ff', '#ffa24a'] as const;
export const DEFAULT_NAMES = ['Player 1', 'Player 2'] as const;

/** A painting of the campaign for two, as its rules need it. */
export interface DuoAt {
  i: number;
  /** The act's challenge. */
  act: Challenge;
  /** What the painting asks: the act's challenge, or two in its place at one computer. */
  challenges: Challenge[];
  /** The act's boss: its challenge made harder. */
  boss: boolean;
  /** How far into its act: 0.4 to 0.8 before the boss, 1 for it. */
  strength: number;
  /** The pair swapped parts for it. */
  swap?: boolean;
}
/** At one computer both see one screen, so nothing can be hidden from the Hands: Eyes and Hands gives way to Reach with Varnishing. */
export const atScreen = (c: Challenge, oneScreen: boolean): Challenge[] => (oneScreen && c === 'eyes' ? ['reach', 'sweep'] : [c]);
/** The boss's twist is on the act's own challenge. */
const twisted = (at: DuoAt, c: Challenge): boolean => at.boss && c === at.act;

/** Who leads at a painting: the parts swap every painting, and again if the pair swapped them before it began. */
export const leadAt = (i: number, swap = false): number => (i + Number(swap)) % 2;
/** Who has the first corners under Halves, and the left side under Reach. */
export const firstAt = (swap = false): number => Number(swap);
/** Whether swapping parts changes anything at a painting: Briefs and Varnishing are the same for both. */
export const swappable = (at: DuoAt): boolean => at.challenges.some((c) => c !== 'briefs' && c !== 'sweep');
/** Seconds between magpies on the paintings before The Magpies. */
export const magpieWait = (strength: number): number => (strength < 0.7 ? 12 : 9);

/** Two corners of the canvas each: top left and bottom right for the first player. */
export function corners(layout: Layout): number[] {
  const { rows, cols } = layout, out: number[] = [];
  for (const p of layout.cells) { const r = Math.floor(p / cols), c = p % cols; out[p] = r < rows / 2 === c < cols / 2 ? 0 : 1; }
  return out;
}

/** The rules a painting of the campaign for two adds to the round. */
export function duoRules(at: DuoAt, layout: Layout): Pick<RoundSpec, 'duo' | 'briefs' | 'sweep' | 'rules' | 'by'> {
  const has = (c: Challenge) => at.challenges.includes(c), lead = leadAt(at.i, at.swap), duo: DuoSpec = {};
  if (has('halves')) { duo.owner = at.swap ? corners(layout).map((p) => 1 - p) : corners(layout); if (twisted(at, 'halves')) duo.turn = true; }
  if (has('relay')) { duo.sorter = lead; if (twisted(at, 'relay')) duo.thirds = true; }
  if (has('reach')) { duo.reach = true; if (at.swap) duo.left = 1; if (twisted(at, 'reach')) duo.shift = true; }
  if (has('eyes')) duo.eyes = lead;
  if (has('warden')) duo.warden = lead;
  const rules: BossRules | null = has('warden') && !at.boss ? { thief: magpieWait(at.strength) } : null; // the boss brings its own magpies
  return { duo, ...(has('briefs') ? { briefs: twisted(at, 'briefs') ? ('back' as const) : true } : {}), ...(has('sweep') ? { sweep: true } : {}), ...(rules ? { rules, by: 'crow' as const } : {}) };
}

/** With colour marks the second player's side is outlined in dashes: said where its colour is. */
const dashedWhere = (lines: string[], marks: boolean): string[] => (marks ? lines.map((l) => l.replace(/\borange (corners|ones)\b/, 'orange $1, dashed').replace(/\bin orange\b/, 'in orange dashes')) : lines);
/** What a painting asks of the pair, a line each, with their names. `marks`: colour marks are on. */
export function challengeLines(at: DuoAt, names: readonly string[], marks = false): string[] {
  const { i, swap } = at, a = names[leadAt(i, swap)]!, b = names[1 - leadAt(i, swap)]!, l = names[firstAt(swap)]!, r = names[1 - firstAt(swap)]!;
  const lines: Record<Challenge, string> = {
    halves: `${names[firstAt(swap)]} has the two blue corners, ${names[1 - firstAt(swap)]} the two orange ones. Pieces you place in your own corners pay up to double${twisted(at, 'halves') ? '. At each new level the corners change hands' : ''}`,
    relay: twisted(at, 'relay') ? `${a} files loose pieces in three trays, one for each third of the canvas: left, centre and right. A piece in the wrong tray costs 2 seconds. ${b} places only pieces from the trays` : `${a} files loose pieces in the trays beside the canvas, by part of the painting, edges or place; each level says how. ${a} can’t place any. ${b} places only pieces from the trays. Placing one within 2 seconds of its filing adds flow`,
    reach: `${l} works the left side, outlined in ${swap ? 'orange' : 'blue'}, ${r} the right, in ${swap ? 'blue' : 'orange'}. No hand crosses the middle line, so leave pieces near it for the other${twisted(at, 'reach') ? '. At each new level the line moves: a third of the way across, then half way, then two thirds' : ''}`,
    briefs: twisted(at, 'briefs') ? 'One brief after another, each with its own short clock. Each one met pays points and 5 seconds; each one missed costs 5 seconds' : 'Now and then a side goal with its own short clock. Each one met pays points and 5 seconds; a missed one costs nothing',
    sweep: twisted(at, 'sweep') ? 'Two varnish lines cross the canvas each level, one from each side, meeting in the middle. Empty places they pass go grey for good' : 'Part way through each level, a varnish line crosses the canvas from left to right. Empty places it passes go grey for good',
    eyes: at.boss ? `Only ${a} sees the painting and carries the lamp that lights the room. ${b} moves the pieces, seeing them only where the lamp shines` : `Only ${a} sees the painting, and points with a lamp to show where pieces go. ${b} moves the pieces`,
    warden: `A magpie takes a loose piece every ${at.boss ? 5 : magpieWait(at.strength)} seconds. ${a} taps up to 3 groups to pin them out of its reach, and places none. ${b} builds`,
  };
  return dashedWhere(at.challenges.map((c) => lines[c]), marks);
}

/** Who does what at a painting, short, for the banner as it starts. */
export function roleLines(at: DuoAt, names: readonly string[], marks = false): string[] {
  const { i, swap } = at, a = names[leadAt(i, swap)]!, b = names[1 - leadAt(i, swap)]!, l = names[firstAt(swap)]!, r = names[1 - firstAt(swap)]!;
  const lines: Record<Challenge, string> = {
    halves: `${names[firstAt(swap)]}: blue corners · ${names[1 - firstAt(swap)]}: orange corners`,
    relay: `${a} sorts · ${b} fits`,
    reach: `${l}: left side · ${r}: right side`,
    briefs: twisted(at, 'briefs') ? 'Briefs back to back: a missed one costs 5 seconds' : 'Briefs: side goals for points and time',
    sweep: twisted(at, 'sweep') ? 'Two varnish lines cross each level' : 'A varnish line crosses each level',
    eyes: `${a}: Eyes · ${b}: Hands`,
    warden: `${a}: Warden · ${b}: Builder`,
  };
  return dashedWhere(at.challenges.map((c) => lines[c]), marks);
}

/** Each challenge's short name. */
export const CHALLENGE_NAMES: Record<Challenge, string> = Object.fromEntries(Object.entries(CHALLENGES).map(([k, v]) => [k, v.name])) as Record<Challenge, string>;
/** Short names of what a painting asks, for a door. */
export function challengeNames(at: Pick<DuoAt, 'challenges'>): string {
  return at.challenges.map((c) => CHALLENGE_NAMES[c]).join(' and ');
}

/** For the plaque, by player: pieces of each part, in all, the biggest group, and mistakes. */
export type Credits = readonly Record<string, number>[];

/** "The sky by Ana, the figures by Ben": who placed most of each part that has pieces. */
export function creditLine(credits: Credits, names: readonly string[]): string {
  const by = new Map<number, Kind[]>();
  for (const k of KINDS) {
    const a = credits[0]?.[k] ?? 0, b = credits[1]?.[k] ?? 0;
    if (a + b < 3 || a === b) continue;
    const p = a > b ? 0 : 1;
    by.set(p, [...(by.get(p) ?? []), k]);
  }
  const said = [0, 1].filter((p) => by.has(p)).map((p) => `${list(by.get(p)!.map((k) => PART_NAMES[k]))} by ${names[p]}`);
  if (said.length) return cap(said.join(', '));
  const all = [credits[0]?.all ?? 0, credits[1]?.all ?? 0], more = all[0]! > all[1]! ? 0 : 1;
  return all[0] === all[1] ? `Painted by ${names[0]} and ${names[1]}, piece for piece` : `Painted by ${names[more]}, with ${names[1 - more]}`;
}

/** Small honours for the plaque, one per player at most. */
export function awards(credits: Credits, names: readonly string[]): string[] {
  const n = (p: number, k: string) => credits[p]?.[k] ?? 0, out: string[] = [];
  const most = n(0, 'all') === n(1, 'all') ? -1 : n(0, 'all') > n(1, 'all') ? 0 : 1;
  const best = n(0, 'best') === n(1, 'best') ? -1 : n(0, 'best') > n(1, 'best') ? 0 : 1;
  const steady = n(0, 'slips') === n(1, 'slips') ? -1 : n(0, 'slips') < n(1, 'slips') ? 0 : 1;
  if (most >= 0) out.push(`Busiest brush: ${names[most]} (${n(most, 'all')} pieces)`);
  if (best >= 0 && best !== most) out.push(`Biggest group: ${names[best]} (${n(best, 'best')} at once)`);
  if (steady >= 0 && steady !== most && steady !== best) out.push(`Steadiest hand: ${names[steady]}`);
  return out;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
function list(xs: readonly string[]): string { return xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`; }

// The campaign for two: what each painting asks of the pair, who does what, and who painted what.
import { KINDS, type Kind } from './living.ts';
import type { Layout } from './layout.ts';
import { PART_NAMES, type DuoSpec, type RoundSpec } from './round.ts';
import type { TwistId } from './twists.ts';

/** The challenges a painting can set. Small ones come between bosses; the bosses bring the hard ones. */
export type Challenge = 'halves' | 'relay' | 'reach' | 'briefs' | 'sweep' | 'eyes' | 'warden';
export interface DuoPainting { challenges: Challenge[]; /** The goal, against one player's. */ goal: number }
export const DUO_PLAN: DuoPainting[] = [
  { challenges: ['halves'], goal: 1.8 },
  { challenges: ['relay'], goal: 1.4 },
  { challenges: ['reach'], goal: 1.15 },
  { challenges: ['eyes'], goal: 1.2 },
  { challenges: ['briefs'], goal: 1.5 },
  { challenges: ['reach', 'briefs'], goal: 1.45 },
  { challenges: ['warden'], goal: 1.3 },
  { challenges: ['halves', 'sweep'], goal: 1.65 },
  { challenges: ['relay', 'briefs'], goal: 1.45 },
  { challenges: ['halves'], goal: 1.6 },
];
/** Ideas on trial in the campaign for two. The others ask too much of a pair at once, or need things a pair does not share. */
export const DUO_TWISTS: readonly TwistId[] = ['living', 'commission'];
export const PLAYER_COLOURS = [0x5aa9ff, 0xffa24a] as const;
export const PLAYER_CSS = ['#5aa9ff', '#ffa24a'] as const;
export const DEFAULT_NAMES = ['Player 1', 'Player 2'] as const;

/** What a painting asks. On one computer both see one screen, so nothing can be hidden from the Hands: Eyes and Hands gives way to Reach with Varnishing. */
export function challengesAt(i: number, oneScreen = false): Challenge[] {
  const c = DUO_PLAN[Math.min(i, DUO_PLAN.length - 1)]!.challenges;
  return oneScreen && c.includes('eyes') ? [...new Set(c.flatMap((x): Challenge[] => (x === 'eyes' ? ['reach', 'sweep'] : [x])))] : c;
}

/** Who leads at a painting: the parts swap every painting, and again if the pair swapped them before it began. */
export const leadAt = (i: number, swap = false): number => (i + Number(swap)) % 2;
/** Who has the first corners under Halves, and the left side under Reach. */
export const firstAt = (swap = false): number => Number(swap);
/** Whether swapping parts changes anything at a painting: Briefs and Varnishing are the same for both. */
export const swappable = (i: number, oneScreen = false): boolean => challengesAt(i, oneScreen).some((c) => c !== 'briefs' && c !== 'sweep');

/** Two corners of the canvas each: top left and bottom right for the first player. */
export function corners(layout: Layout): number[] {
  const { rows, cols } = layout, out: number[] = [];
  for (const p of layout.cells) { const r = Math.floor(p / cols), c = p % cols; out[p] = r < rows / 2 === c < cols / 2 ? 0 : 1; }
  return out;
}

/** The rules a painting of the campaign for two adds to the round. */
export function duoRules(i: number, layout: Layout, oneScreen = false, swap = false): Pick<RoundSpec, 'duo' | 'briefs' | 'sweep'> {
  const plan = challengesAt(i, oneScreen), has = (c: Challenge) => plan.includes(c), lead = leadAt(i, swap), duo: DuoSpec = {};
  if (has('halves')) duo.owner = swap ? corners(layout).map((p) => 1 - p) : corners(layout);
  if (has('relay')) duo.sorter = lead;
  if (has('reach')) { duo.reach = true; if (swap) duo.left = 1; }
  if (has('eyes')) duo.eyes = lead;
  if (has('warden')) duo.warden = lead;
  return { duo, ...(has('briefs') ? { briefs: true } : {}), ...(has('sweep') ? { sweep: true } : {}) };
}

/** What a painting asks of the pair, a line each, with their names. */
export function challengeLines(i: number, names: readonly string[], oneScreen = false, swap = false): string[] {
  const a = names[leadAt(i, swap)]!, b = names[1 - leadAt(i, swap)]!, l = names[firstAt(swap)]!, r = names[1 - firstAt(swap)]!;
  const lines: Record<Challenge, string> = {
    halves: `${names[0]} has the two blue corners, ${names[1]} the two orange ones. Pieces you place in your own corners pay up to double`,
    relay: `${a} joins loose pieces beside the canvas but can’t place any. A group lights up in ${b}’s colour once ${a} joins it or carries it two places, and ${b} places only lit pieces. Single pieces: three a level, one back for each join. Placing one within 2 seconds adds flow`,
    reach: `${l} works the left side, outlined in ${swap ? 'orange' : 'blue'}, ${r} the right, in ${swap ? 'blue' : 'orange'}. No hand crosses the middle line, so leave pieces near it for the other`,
    briefs: 'Now and then a side goal with its own short clock. Each one met pays points and 5 seconds; a missed one costs nothing',
    sweep: 'Part way through each level, a varnish line crosses the canvas from left to right. Empty places it passes go grey for good',
    eyes: `Only ${a} sees the painting and carries the lamp that lights the room. ${b} moves the pieces, seeing them only where the lamp shines`,
    warden: `A magpie takes a loose piece every 5 seconds. ${a} taps up to 3 groups to pin them out of its reach, and places none. ${b} builds`,
  };
  return challengesAt(i, oneScreen).map((c) => lines[c]);
}

/** Who does what at a painting, short, for the banner as it starts. */
export function roleLines(i: number, names: readonly string[], oneScreen = false, swap = false): string[] {
  const a = names[leadAt(i, swap)]!, b = names[1 - leadAt(i, swap)]!, l = names[firstAt(swap)]!, r = names[1 - firstAt(swap)]!;
  const lines: Record<Challenge, string> = {
    halves: `${names[0]}: blue corners · ${names[1]}: orange corners`,
    relay: `${a} sorts · ${b} fits`,
    reach: `${l}: left side · ${r}: right side`,
    briefs: 'Briefs: side goals for points and time',
    sweep: 'A varnish line crosses each level',
    eyes: `${a}: Eyes · ${b}: Hands`,
    warden: `${a}: Warden · ${b}: Builder`,
  };
  return challengesAt(i, oneScreen).map((c) => lines[c]);
}

/** Each challenge's short name. */
export const CHALLENGE_NAMES: Record<Challenge, string> = { halves: 'Halves', relay: 'Sort and fit', reach: 'Reach', briefs: 'Briefs', sweep: 'Varnishing', eyes: 'Eyes and Hands', warden: 'Builder and Warden' };
/** Short names of what a painting asks, for a door. */
export function challengeNames(i: number, oneScreen = false): string {
  return challengesAt(i, oneScreen).map((c) => CHALLENGE_NAMES[c]).join(' and ');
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

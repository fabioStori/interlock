// Before a rule is met for the first time in a campaign for two: three small pictures, in the players' colours, of how it goes.
import { CHALLENGES, firstAt, leadAt, magpieWait, PLAYER_CSS, type Challenge, type DuoAt } from './core/duo';
import { bossOf } from './core/items';
import { esc } from './cards';
import { signAt } from './tray-signs';
import type { TrayKind } from './core/trays';

/** A lesson: a rule, or the boss's twist on it. */
export type Fresh = Challenge | 'boss';
/** Every lesson for a painting: its rules, and its boss's twist. */
export const lessonsAt = (at: DuoAt): Fresh[] => [...at.challenges, ...(at.boss ? ['boss' as const] : [])];
/** Lessons at this painting that no painting before it needed: rules met for the first time, and any boss, since each is new. */
export function newRules(atOf: (j: number) => DuoAt, i: number): Fresh[] {
  const before = new Set(Array.from({ length: i }, (_, j) => atOf(j).challenges).flat());
  return lessonsAt(atOf(i)).filter((c) => c === 'boss' || !before.has(c));
}

// ---- the pictures: a canvas, pieces, hands (the rings the players move), arrows

export const INK = '#2b2238', SKY = '#8db9dc', SAND = '#d8b27a', LEAF = '#8fbf7f', GREY = '#a7a3ad';
const FRAME = /<!--frame([\s\S]*?)frame-->/g, TOP = /<!--top([\s\S]*?)top-->/g;
/** Drawn after everything else: a canvas's frame, then hands and arrows. */
const later = (layer: 'frame' | 'top', body: string) => `<!--${layer}${body}${layer}-->`;
/** A picture. Frames go over the pieces, so knobs at the edge tuck under them, and hands and arrows over all. */
export const svg = (body: string) => {
  const frames: string[] = [], tops: string[] = [];
  const rest = body.replace(FRAME, (_, f: string) => (frames.push(f), '')).replace(TOP, (_, t: string) => (tops.push(t), ''));
  return `<svg viewBox="0 0 160 100" aria-hidden="true">${rest}${frames.join('')}${tops.join('')}</svg>`;
};
/** A canvas in a gilt frame, with a soft shadow and faint lines where the pieces go. */
export const canvas = (x: number, y: number, w: number, h: number, stroke = '#c9962b') =>
  `<rect x="${x - 2}" y="${y}" width="${w + 7}" height="${h + 7}" rx="5" fill="#000" opacity=".16"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f4ecd8"/>` +
  later('frame', `<rect x="${x - 2.25}" y="${y - 2.25}" width="${w + 4.5}" height="${h + 4.5}" rx="2.5" fill="none" stroke="${stroke}" stroke-width="5"/><rect x="${x - 2.8}" y="${y - 2.8}" width="${w + 5.6}" height="${h + 5.6}" rx="3" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1"/><rect x="${x - 4.75}" y="${y - 4.75}" width="${w + 9.5}" height="${h + 9.5}" rx="4" fill="none" stroke="${INK}" stroke-opacity=".45" stroke-width="1"/><rect x="${x + 0.25}" y="${y + 0.25}" width="${w - 0.5}" height="${h - 0.5}" fill="none" stroke="${INK}" stroke-opacity=".25" stroke-width=".8"/>`) +
  Array.from({ length: Math.floor(w / 16) - 1 }, (_, k) => `<line x1="${x + 16 * (k + 1)}" y1="${y + 2}" x2="${x + 16 * (k + 1)}" y2="${y + h - 2}" stroke="#0001"/>`).join('') +
  Array.from({ length: Math.floor(h / 16) - 1 }, (_, k) => `<line x1="${x + 2}" y1="${y + 16 * (k + 1)}" x2="${x + w - 2}" y2="${y + 16 * (k + 1)}" stroke="#0001"/>`).join('');
/** A tray of Sort and fit, with its sign in the corner. */
export const tray = (x: number, y: number, w: number, h: number, kind: TrayKind, n = 2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="#3a3150" fill-opacity=".14" stroke="${INK}" stroke-width="2"/>${signAt(kind, x + 3, y + 2, 13, n)}`;
/** A jigsaw piece 16 across: knobs right and below, sockets left and above, so pieces 16 apart lock together. */
export const jig = (x: number, y: number) => `M${x} ${y}h6.4a2.2 2.2 0 1 0 3.2 0h6.4v6.4a2.2 2.2 0 1 1 0 3.2v6.4h-6.4a2.2 2.2 0 1 1 -3.2 0h-6.4v-6.4a2.2 2.2 0 1 0 0 -3.2z`;
/** A piece's shape, filled and stroked as asked. */
export const shape = (x: number, y: number, paint: string) => `<path d="${jig(x, y)}" stroke-linejoin="round" ${paint}/>`;
export const piece = (x: number, y: number, fill = SKY) => shape(x, y, `fill="${fill}" stroke="${INK}" stroke-width="1.5"`) + `<path d="M${x + 2} ${y + 13}V${y + 2}h3.4" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.3" stroke-linecap="round"/>`;
/** A piece lit in a player's colour: theirs to take. */
export const lit = (x: number, y: number, colour: string, fill = SKY) => `<rect x="${x - 4}" y="${y - 4}" width="24" height="24" rx="6" fill="${colour}" opacity=".45"/>${piece(x, y, fill)}${shape(x, y, `fill="none" stroke="${colour}" stroke-width="3"`)}`;
/** A player's pointer, its tip on what it holds. */
export const hand = (x: number, y: number, colour: string) => {
  const d = `M${x} ${y}v15.5l3.9 -3.7 3 6.4 3 -1.4 -3 -6.2 5.5 -.3z`;
  return later('top', `<path d="${d}" fill="none" stroke="#fff" stroke-width="3.5" stroke-linejoin="round"/><path d="${d}" fill="${colour}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>`);
};
const f = (n: number) => +n.toFixed(1);
/** A move from one point to another: a solid line that bows upward, or to the left, when it is long enough. */
export function arrow(x1: number, y1: number, x2: number, y2: number, colour = INK): string {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, bend = len < 20 ? 0 : Math.min(14, len * 0.16);
  let nx = -dy / len, ny = dx / len;
  if (ny > 0 || (ny === 0 && nx > 0)) { nx = -nx; ny = -ny; }
  const cx = (x1 + x2) / 2 + nx * bend, cy = (y1 + y2) / 2 + ny * bend, a = Math.atan2(y2 - cy, x2 - cx), h = 7.5;
  const p = (t: number) => `${f(x2 - h * Math.cos(a + t))},${f(y2 - h * Math.sin(a + t))}`;
  const d = `M${f(x1)} ${f(y1)}Q${f(cx)} ${f(cy)} ${f(x2 - 5 * Math.cos(a))} ${f(y2 - 5 * Math.sin(a))}`, head = `${x2},${y2} ${p(0.42)} ${p(-0.42)}`;
  return later('top', `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="5.5" stroke-linecap="round"/><polygon points="${head}" fill="#fff" fill-opacity=".7" stroke="#fff" stroke-opacity=".7" stroke-width="3" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${colour}" stroke-width="2.6" stroke-linecap="round"/><polygon points="${head}" fill="${colour}" stroke="${colour}" stroke-width="1" stroke-linejoin="round"/>`);
}
export const no = (x: number, y: number) => later('top', `<circle cx="${x}" cy="${y}" r="9" fill="#fff" stroke="#d64545" stroke-width="3"/><line x1="${x - 6}" y1="${y + 6}" x2="${x + 6}" y2="${y - 6}" stroke="#d64545" stroke-width="3"/>`);
export const word = (x: number, y: number, text: string, colour = INK, size = 14) => later('top', `<text x="${x}" y="${y}" font-size="${size}" font-weight="800" fill="${colour}" text-anchor="middle" font-family="Arial, sans-serif">${text}</text>`);
export const pin = (x: number, y: number, colour: string) => `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 10}" stroke="${INK}" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="5" fill="${colour}" stroke="${INK}" stroke-width="2"/>`;
/** Outlines a box inside the canvas, in a player's colour. */
export const side = (x: number, y: number, w: number, h: number, colour: string) => `<rect x="${x + 3}" y="${y + 3}" width="${w - 6}" height="${h - 6}" rx="2" fill="${colour}" fill-opacity=".14" stroke="${colour}" stroke-width="3.5"/>`;
export const bird = (x: number, y: number, colour = INK) => `<path d="M${x - 9} ${y} q4.5 -6 9 0 q4.5 -6 9 0" fill="none" stroke="${colour}" stroke-width="3" stroke-linecap="round"/>`;
export const painting = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h * 0.55}" fill="${SKY}"/><rect x="${x}" y="${y + h * 0.55}" width="${w}" height="${h * 0.45}" fill="${SAND}"/><circle cx="${x + w * 0.75}" cy="${y + h * 0.25}" r="${h * 0.1}" fill="#f6e27a"/>`;

// ---- the lessons

type Who = (p: number) => string;
interface Lesson { title: string; steps: [string, string][] }

function lesson(c: Challenge, at: DuoAt, who: Who): Lesson {
  const { i, swap = false } = at, lead = leadAt(i, swap), A = PLAYER_CSS[lead]!, B = PLAYER_CSS[1 - lead]!, f = firstAt(swap), P0 = PLAYER_CSS[f]!, P1 = PLAYER_CSS[1 - f]!, a = who(lead), b = who(1 - lead);
  const [blue, orange] = f ? ['orange', 'blue'] : ['blue', 'orange'];
  switch (c) {
    case 'halves': return {
      title: 'Halves',
      steps: [
        [svg(canvas(40, 10, 80, 80) + side(40, 10, 40, 40, P0) + side(80, 50, 40, 40, P0) + side(80, 10, 40, 40, P1) + side(40, 50, 40, 40, P1)),
          `The canvas is split into four corners: two for ${who(f)}, outlined in ${blue}, and two for ${who(1 - f)}, outlined in ${orange}.`],
        [svg(canvas(40, 10, 80, 80) + side(40, 10, 40, 40, P0) + piece(6, 40) + hand(14, 48, P0) + arrow(26, 42, 52, 26, P0) + word(140, 40, '×2', P0, 20)),
          'Pieces you place in your own corners pay up to double.'],
        [svg(canvas(40, 10, 80, 80) + side(40, 10, 40, 40, P0) + side(80, 10, 40, 40, P1) + piece(132, 22) + hand(140, 30, P1) + arrow(130, 42, 60, 58, P1) + hand(52, 66, P0)),
          'Either of you may place anywhere, but your own corners pay more. Leave pieces near their owner’s corners.'],
      ],
    };
    case 'relay': return {
      title: 'Sort and fit',
      steps: [
        [svg(piece(8, 24) + piece(8, 48, SAND) + piece(8, 72, LEAF) + canvas(40, 14, 64, 72, B) + tray(114, 6, 42, 42, 'sky') + tray(114, 52, 42, 42, 'rest') + piece(132, 26) + hand(30, 30, A) + arrow(34, 22, 124, 22, A)),
          `${a} sorts: takes loose pieces from the pile and files each in its tray, beside the canvas. Each level says how: by part of the painting, like sky and the rest; edges and middle; or left and right.`],
        [svg(piece(8, 40) + canvas(40, 14, 64, 72, B) + tray(114, 6, 42, 42, 'sky') + tray(114, 52, 42, 42, 'rest') + piece(132, 26) + piece(126, 72, SAND) + piece(138, 22, SAND) + no(146, 22) + arrow(126, 40, 20, 52, A) + word(72, 98, 'Not sky', '#d64545', 12)),
          `A piece in the wrong tray goes back to the pile and rests a moment before ${a} can take it again. A full tray takes no more: two to four pieces, or one group.`],
        [svg(piece(8, 66, SAND) + no(30, 74) + canvas(40, 14, 64, 72, B) + tray(114, 6, 42, 42, 'sky') + lit(132, 26, B) + hand(140, 34, B) + arrow(126, 34, 76, 40, B)),
          `${b} fits: places only pieces from the trays on the canvas, which is outlined in ${b}’s colour, and can’t take from the pile. Placing one within 2 seconds of its filing adds flow.`],
      ],
    };
    case 'reach': return {
      title: 'Reach',
      steps: [
        [svg(canvas(30, 10, 100, 80) + side(30, 10, 50, 80, P0) + side(80, 10, 50, 80, P1) + '<line x1="80" y1="4" x2="80" y2="96" stroke="#fff" stroke-width="3" stroke-dasharray="6 4"/>'),
          `A dashed line splits the canvas. ${who(f)} works on the left side, outlined in ${blue}, and ${who(1 - f)} on the right, in ${orange}.`],
        [svg(canvas(30, 10, 100, 80) + side(30, 10, 50, 80, P0) + '<line x1="80" y1="4" x2="80" y2="96" stroke="#fff" stroke-width="3" stroke-dasharray="6 4"/>' + piece(58, 40) + hand(66, 48, P0) + arrow(78, 48, 104, 48, '#d64545') + no(112, 48)),
          'Your hand can’t carry a piece past the middle line.'],
        [svg(canvas(30, 10, 100, 80) + '<line x1="80" y1="4" x2="80" y2="96" stroke="#fff" stroke-width="3" stroke-dasharray="6 4"/>' + hand(50, 30, P0) + arrow(56, 34, 68, 44, P0) + piece(70, 44) + hand(96, 70, P1) + arrow(90, 64, 82, 58, P1)),
          'Leave a piece near the line, and the other carries it across.'],
      ],
    };
    case 'eyes': return {
      title: 'Eyes and Hands',
      steps: [
        [svg(`<rect x="8" y="16" width="66" height="54" rx="4" fill="#fff" stroke="${A}" stroke-width="4"/>` + painting(13, 21, 56, 44) + `<rect x="86" y="16" width="66" height="54" rx="4" fill="#fff" stroke="${B}" stroke-width="4"/>` + canvas(91, 21, 56, 44) + word(41, 90, 'Eyes', A, 13) + word(119, 90, 'Hands', B, 13)),
          `${a} is the Eyes: only ${a}’s screen shows the finished painting. ${b} is the Hands and sees only the canvas.`],
        [svg(canvas(84, 14, 64, 72) + `<circle cx="112" cy="40" r="18" fill="${A}" opacity=".3"/><circle cx="112" cy="40" r="9" fill="${A}" opacity=".35"/>` + hand(112, 40, A) + piece(14, 30) + piece(30, 60, SAND)),
          `${a} carries a lamp. Click or tap to make it glow on a spot, and show ${b} where a piece goes. ${a} moves nothing.`],
        [svg(canvas(84, 14, 64, 72) + `<circle cx="112" cy="40" r="18" fill="${A}" opacity=".3"/>` + hand(112, 40, A) + piece(20, 50) + hand(28, 58, B) + arrow(40, 56, 100, 44, B)),
          `${b} moves the pieces. Talk it through: which piece, and where it goes.`],
      ],
    };
    case 'warden': return {
      title: 'Builder and Warden',
      steps: [
        [svg(bird(20, 16) + bird(38, 24) + bird(56, 16) + piece(30, 50) + piece(60, 62, SAND) + piece(100, 40, LEAF) + bird(108, 22) + arrow(110, 36, 140, 12) + `<rect x="128" y="70" width="26" height="20" rx="3" fill="#b98b52" stroke="${INK}" stroke-width="2"/>`),
          `Every ${at.boss ? 5 : magpieWait(at.strength)} seconds a magpie carries a loose piece back to the box. A flock crosses the table a moment before, so you see them coming. What you hold is safe.`],
        [svg(piece(40, 44) + piece(56, 44, SAND) + pin(56, 38, A) + hand(72, 60, A) + bird(120, 30) + no(120, 50)),
          `${a} is the Warden: click or tap a group to pin it, and no magpie can take it. Up to 3 pins at once; a fourth frees the oldest. ${a} places nothing on the canvas.`],
        [svg(canvas(84, 14, 64, 72, B) + piece(16, 44) + piece(32, 44, SAND) + pin(32, 38, A) + hand(24, 70, B) + arrow(36, 66, 100, 50, B)),
          `${b} builds: places pieces as usual, pinned ones included. The canvas is outlined in ${b}’s colour.`],
      ],
    };
    case 'briefs': return {
      title: 'Briefs',
      steps: [
        [svg(`<rect x="12" y="22" width="136" height="56" rx="8" fill="#fff" stroke="${INK}" stroke-width="2.5"/>` + word(80, 46, 'Place 4 edge pieces', INK, 11) + `<rect x="34" y="58" width="92" height="8" rx="4" fill="#ddd"/><rect x="34" y="58" width="60" height="8" rx="4" fill="#f2c14e"/>`),
          'Now and then a brief appears in a card under the score: a side goal with its own short clock.'],
        [svg(word(80, 44, '+ points', '#3c8d4f', 20) + word(80, 74, '+5 seconds', '#3c8d4f', 18)),
          'Meet it in time for points and 5 more seconds on the clock.'],
        [svg(`<rect x="20" y="22" width="120" height="56" rx="8" fill="#fff" stroke="${GREY}" stroke-width="2.5" stroke-dasharray="6 4"/>` + word(80, 47, 'Brief missed', GREY, 13) + word(80, 64, 'It cost nothing', GREY, 11)),
          'Miss one and it just goes away. Either of you can work on it.'],
      ],
    };
    case 'sweep': return {
      title: 'Varnishing',
      steps: [
        [svg(canvas(20, 14, 120, 72) + '<rect x="56" y="8" width="16" height="84" fill="#ffd36b" opacity=".3"/><line x1="64" y1="8" x2="64" y2="92" stroke="#e0a91f" stroke-width="5"/>' + arrow(72, 50, 104, 50, '#e0a91f')),
          'Each level, a varnish line crosses the canvas from left to right, starting part way through the level.'],
        [svg(canvas(20, 14, 120, 72) + `<rect x="22" y="16" width="42" height="68" fill="${GREY}"/>` + '<line x1="64" y1="8" x2="64" y2="92" stroke="#e0a91f" stroke-width="5"/>' + no(43, 50)),
          'Empty places it passes are painted grey, and their pieces are gone: no points for them.'],
        [svg(canvas(20, 14, 120, 72) + piece(24, 18) + piece(24, 34, SAND) + piece(40, 18) + piece(40, 50, SAND) + '<line x1="64" y1="8" x2="64" y2="92" stroke="#e0a91f" stroke-width="5"/>' + piece(110, 56) + arrow(106, 60, 84, 60)),
          'Fill the left side first, and stay ahead of the line.'],
      ],
    };
  }
}

/** A name, in its player's colour. */
export const nameTag = (names: readonly string[], p: number): string => `<b class="name-tag" style="--who:${PLAYER_CSS[p]}">${esc(names[p] ?? '')}</b>`;
/** "Ana’s" reads as one word: the possessive goes inside the colour. */
export const tagged = (html: string): string => html.replace(/<\/b>’s\b/g, '’s</b>');

/** The boss's twist on the act's rule, in one picture. */
function twist(at: DuoAt, oneScreen: boolean): Lesson {
  const b = bossOf(CHALLENGES[at.act].boss)!, { name, text } = oneScreen && b.one ? b.one : b;
  const { i, swap = false } = at, lead = leadAt(i, swap), A = PLAYER_CSS[lead]!, B = PLAYER_CSS[1 - lead]!, f = firstAt(swap), P0 = PLAYER_CSS[f]!, P1 = PLAYER_CSS[1 - f]!;
  const line = (x: number) => `<line x1="${x}" y1="4" x2="${x}" y2="96" stroke="#fff" stroke-width="3" stroke-dasharray="6 4"/>`;
  const varnish = (x: number) => `<line x1="${x}" y1="8" x2="${x}" y2="92" stroke="#e0a91f" stroke-width="5"/>`;
  const dark = `<rect width="160" height="100" rx="8" fill="#15102b"/><circle cx="62" cy="50" r="30" fill="${A}" opacity=".22"/><circle cx="62" cy="50" r="16" fill="${A}" opacity=".3"/>` + piece(54, 42) + shape(110, 30, 'fill="#333" stroke="#4a4458" stroke-width="1"') + shape(18, 68, 'fill="#333" stroke="#4a4458" stroke-width="1"') + hand(62, 50, A);
  const pics: Record<Challenge, string> = {
    halves: svg(canvas(10, 20, 56, 56) + side(10, 20, 28, 28, P0) + side(38, 48, 28, 28, P0) + side(38, 20, 28, 28, P1) + side(10, 48, 28, 28, P1) + arrow(72, 48, 88, 48) + canvas(94, 20, 56, 56) + side(94, 20, 28, 28, P1) + side(122, 48, 28, 28, P1) + side(122, 20, 28, 28, P0) + side(94, 48, 28, 28, P0)),
    reach: svg(canvas(20, 10, 120, 80) + side(20, 10, 40, 80, P0) + side(60, 10, 80, 80, P1) + line(60) + arrow(64, 50, 76, 50) + '<line x1="80" y1="4" x2="80" y2="96" stroke="#fff" stroke-width="2" stroke-dasharray="2 4" opacity=".7"/>' + arrow(84, 50, 96, 50) + '<line x1="100" y1="4" x2="100" y2="96" stroke="#fff" stroke-width="2" stroke-dasharray="2 4" opacity=".7"/>'),
    briefs: svg(`<rect x="10" y="24" width="64" height="40" rx="6" fill="#fff" stroke="${GREY}" stroke-width="2.5" stroke-dasharray="6 4"/>` + word(42, 49, 'Missed', GREY, 12) + `<rect x="86" y="24" width="64" height="40" rx="6" fill="#fff" stroke="${INK}" stroke-width="2.5"/>` + word(118, 49, 'Next', INK, 12) + word(42, 88, '−5 seconds', '#d64545', 13)),
    relay: svg(canvas(8, 14, 72, 54, B) + [32, 56].map((x) => `<line x1="${x}" y1="10" x2="${x}" y2="72" stroke="#0004" stroke-width="2" stroke-dasharray="4 4"/>`).join('') + tray(90, 4, 66, 28, 'left', 3) + tray(90, 36, 66, 28, 'centre', 3) + tray(90, 68, 66, 28, 'right', 3) + piece(112, 8) + piece(130, 76, SAND) + word(44, 90, '−2 seconds', '#d64545', 13)),
    eyes: svg(dark),
    warden: svg(piece(30, 50) + piece(60, 62, SAND) + piece(100, 40, LEAF) + bird(108, 22) + bird(60, 30) + arrow(110, 36, 140, 12) + word(40, 20, '5 s', INK, 16)),
    sweep: svg(canvas(20, 14, 120, 72) + varnish(48) + varnish(112) + arrow(52, 50, 70, 50, '#e0a91f') + arrow(108, 50, 90, 50, '#e0a91f')),
  };
  return { title: name, steps: [[pics[at.act], text + '.']] };
}

/** The pictures of one rule, as three steps, or of the boss's twist on it. */
export function lessonHtml(c: Fresh, at: DuoAt, names: readonly string[], oneScreen = false): string {
  const who: Who = (p) => nameTag(names, p), l = c === 'boss' ? twist(at, oneScreen) : lesson(c, at, who);
  return `<div class="lesson" data-lesson="${c}"><b class="kicker">${esc(l.title)}</b><ol>${l.steps.map(([pic, text]) => `<li>${pic}<p>${tagged(text)}</p></li>`).join('')}</ol></div>`;
}

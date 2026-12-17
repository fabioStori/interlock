// For one player: before each painting, a few small pictures of its rules. Bonus pieces, the helper and ideas are shown
// only the first time. Settings can turn them off; the pause card and the door card keep them a click away.
import { esc } from './cards';
import { IDEA_FROM, STUDY, UNDER, type Campaign, type CanvasKind } from './core/campaign';
import { HELP_SPARES } from './core/difficulty';
import { earlierCount } from './core/earlier';
import { veilPeriod, type Boss, type BossRules } from './core/items';
import type { TwistId } from './core/twists';
import { arrow, bird, canvas, GREY, hand as pointer, INK, LEAF, no, painting, piece, SAND, shape, side, SKY, svg, word } from './duo-lessons';
import { store, stored } from './store';

/** What a lesson is about: a bonus piece, a kind rule, an idea, or a rule of a boss. */
export type Topic = 'sunday' | 'twins' | 'splash' | 'swatch' | 'commission' | 'briefs' | CanvasKind | Exclude<keyof BossRules, 'strength'>;
interface Lesson { title: string; steps: [string, string][] }
/** What a lesson needs to know about the painting it comes before. */
export interface At { rules: BossRules; by?: Boss['by']; helper: number; gift: number; /** Help with look-alikes, as in `Rules.alike`. */ alike: number }

const SEEN = 'interlock.lessons', HAND = '#e0568a', GOLD = '#e0a91f', OFF = '#b4cde4';
const RULES: readonly Topic[] = ['forgeries', 'thief', 'shuffle', 'dark', 'veil', 'fog', 'planes', 'earlier', 'facedown', 'mirror', 'dusk', 'sweep', 'wake', 'heat', 'mistakeTime', 'solo', 'capacity', 'stroke', 'palette', 'grow', 'chaos'];

// ---- what each painting brings

/** The rules of a boss, or of a painting before one, that have pictures. */
export const topicsOf = (rules: BossRules): Topic[] => RULES.filter((k) => { const v = rules[k as keyof BossRules]; return v !== undefined && v !== false; });
export function atOf(c: Campaign, i = c.index): At {
  const b = c.boss(i), ahead = c.ahead(i), h = i === c.index ? c.helps : c.rules; // none on a Master copy
  return { rules: b ? b.rules : (c.rulesAt(i) ?? {}), by: (b ?? ahead)?.by, helper: h.helper, gift: h.gift, alike: h.alike };
}
/** Everything a painting asks the player to know. */
export function topicsAt(c: Campaign, on: ReadonlySet<TwistId>, i = c.index): Topic[] {
  const at = atOf(c, i), kinds = c.kinds(i);
  const kind = i === c.index && c.phase === 'level' ? c.canvas?.kind : undefined;
  return [
    ...(kind ? [kind] : []),
    ...(at.helper || at.gift ? ['sunday' as const] : []),
    ...(at.alike ? ['twins' as const] : []),
    ...(kinds.includes('bomb') ? ['splash' as const] : []),
    ...(kinds.includes('prism') ? ['swatch' as const] : []),
    ...(on.has('commission') && i >= IDEA_FROM.commission && !c.boss(i) ? ['commission' as const] : []),
    ...(on.has('briefs') && i >= IDEA_FROM.briefs ? ['briefs' as const] : []),
    ...topicsOf(at.rules),
  ];
}
const seen = (): unknown[] => { const v = stored<unknown>(SEEN, []); return Array.isArray(v) ? v : []; };
/** What to show before a painting: its rules, every time, and anything else never shown before. */
export function beforeAt(c: Campaign, on: ReadonlySet<TwistId>, i = c.index): Topic[] {
  const list = seen();
  return topicsAt(c, on, i).filter((t) => RULES.includes(t) || !list.includes(t));
}
export function markSeen(topics: readonly Topic[]): void { store(SEEN, [...new Set([...seen(), ...topics])]); }
/** Whether a boss's encore has been told. */
export const encoreSeen = (id: string): boolean => seen().includes(`encore:${id}`);
export function markEncore(id: string): void { store(SEEN, [...new Set([...seen(), `encore:${id}`])]); }
/** The rules a painting brings, for the door card. Bonus pieces and the helper are told once. */
export const rulesAt = (c: Campaign, on: ReadonlySet<TwistId>, i = c.index): Topic[] => topicsAt(c, on, i).filter((t) => t !== 'sunday' && t !== 'twins' && t !== 'splash' && t !== 'swatch');

// ---- the pictures

const star = (x: number, y: number, r = 7) => `<polygon points="${Array.from({ length: 10 }, (_, k) => { const d = k % 2 ? r * 0.55 : r, a = (k / 10) * 2 * Math.PI - Math.PI / 2; return `${(x + d * Math.cos(a)).toFixed(1)},${(y + d * Math.sin(a)).toFixed(1)}`; }).join(' ')}" fill="#ff5a36" stroke="#fff1c9" stroke-width="1.5"/>`;
const prism = (x: number, y: number, r = 7) => ['#ff4b3a', '#ffc21a', '#1fc98b', '#3b7bff', '#b9a6d9'].map((col, k) => {
  const p = (n: number) => `${(x + r * Math.cos((n * 2 * Math.PI) / 5)).toFixed(1)} ${(y + r * Math.sin((n * 2 * Math.PI) / 5)).toFixed(1)}`;
  return `<path d="M${x} ${y}L${p(k)}A${r} ${r} 0 0 1 ${p(k + 1)}Z" fill="${col}"/>`;
}).join('') + `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#fff" stroke-width="1.5"/>`;
const hand = (x: number, y: number) => pointer(x, y, HAND);
const glow = (x: number, y: number, w = 16, h = 16) => `<rect x="${x - 3}" y="${y - 3}" width="${w + 6}" height="${h + 6}" rx="5" fill="#fff3a8" opacity=".85"/>`;
const box = (x: number, y: number) => `<path d="M${x} ${y + 6} h34 v22 h-34 z" fill="#b98a55" stroke="${INK}" stroke-width="2"/><path d="M${x} ${y + 6} l6 -6 h22 l6 6" fill="#d6a86c" stroke="${INK}" stroke-width="2"/>`;
const bin = (x: number, y: number) => `<path d="M${x} ${y} h26 l-3 30 h-20 z" fill="#8a8590" stroke="${INK}" stroke-width="2"/><line x1="${x - 3}" y1="${y}" x2="${x + 29}" y2="${y}" stroke="${INK}" stroke-width="3"/>`;
const back = (x: number, y: number) => `${shape(x, y, `fill="#9c7b5b" stroke="${INK}" stroke-width="1.5"`)}<path d="M${x + 3} ${y + 3}l10 10M${x + 13} ${y + 3}l-10 10" stroke="#0003" stroke-width="2"/>`;
const tick = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="9" fill="#fff" stroke="#2f9e5b" stroke-width="3"/><path d="M${x - 4} ${y}l3 3 5 -6" fill="none" stroke="#2f9e5b" stroke-width="3"/>`;
const row = (x: number, y: number, n: number, fill = SKY) => Array.from({ length: n }, (_, k) => piece(x + 16 * k, y, fill)).join('');
const bar = (x: number, y: number, w: number, full: number, colour = GOLD) => `<rect x="${x}" y="${y}" width="${w}" height="10" rx="5" fill="#0002"/><rect x="${x}" y="${y}" width="${w * full}" height="10" rx="5" fill="${colour}"/>`;
const varnish = (x: number, top: number, bottom: number) => `<line x1="${x}" y1="${top}" x2="${x}" y2="${bottom}" stroke="${GOLD}" stroke-width="5"/>`;
const outline = (x: number, y: number) => shape(x, y, `fill="${HAND}" fill-opacity=".12" stroke="${HAND}" stroke-width="2.2" stroke-dasharray="3 2"`);
/** Light to dark, left to right, in strips: no gradient, which needs an id that two pictures on a page could share. */
const dusk = () => '<rect x="10" y="20" width="20" height="60" rx="8" fill="#f4ecd8"/>' + Array.from({ length: 12 }, (_, k) => {
  const t = (k + 1) / 13, c = (a: number, b: number) => Math.round(a + (b - a) * t).toString(16).padStart(2, '0');
  return `<rect x="${20 + 10 * k}" y="20" width="10.5" height="60" fill="#${c(0xf4, 0x2a)}${c(0xec, 0x21)}${c(0xd8, 0x40)}"/>`;
}).join('') + '<path d="M140 20h2a8 8 0 0 1 8 8v44a8 8 0 0 1 -8 8h-2z" fill="#2a2140"/>';
const lower = (x: number) => row(x, 42, 6, SAND) + row(x, 58, 6, SAND) + row(x, 74, 6, SAND);
const AGENTS: Record<NonNullable<Boss['by']>, string> = { crow: 'a crow', wind: 'the wind', hand: 'a hand', wave: 'a wave', dance: 'a dancer' };
const gust = (x: number, y: number, w = 50) => `<path d="M${x} ${y} q${w / 2} -10 ${w} 0" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" opacity=".45"/>`;
/** For one player, what the crows or the wind do to the piece in your hand. */
const fromHand = (by: Boss['by'], keep: string): [string, string] | null =>
  by === 'crow' ? [svg(canvas(30, 10, 84, 80) + piece(48, 26) + piece(64, 26) + piece(48, 58) + `<g opacity=".72">${[[62, 46, 26, 13], [86, 40, 20, 11], [92, 55, 17, 10], [46, 54, 13, 9]].map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#15121a"/>`).join('')}</g>` + bird(58, 46, '#fff') + bird(80, 39, '#fff') + bird(92, 55, '#fff') + bird(122, 28) + arrow(124, 34, 131, 59, '#15121a') + piece(126, 64) + hand(134, 72)),
    `Crows fly over the canvas first, and hide part of it. If you still hold a single piece when they come, a crow takes it from your hand, so put it down. ${keep}`]
    : by === 'wind' ? [svg(canvas(40, 14, 72, 72) + gust(4, 30, 60) + gust(16, 56, 70) + gust(2, 80, 50) + piece(70, 30) + hand(78, 38) + arrow(92, 46, 128, 66) + piece(132, 66)),
      `Wind lines blow across first. When the wind comes, it knocks the piece you hold from your hand, even a group, and it lands beside the canvas. ${keep}`]
      : null;

function lesson(t: Topic, at: At): Lesson {
  const r = at.rules, some = (r.strength ?? 1) < 0.7 ? 'Some' : 'Most';
  switch (t) {
    case 'sunday': return {
      title: 'A helping hand',
      steps: [
        ...(at.helper ? [
          [svg(box(6, 40) + arrow(42, 50, 86, 34, GOLD) + canvas(64, 10, 80, 80) + row(64, 10, 5, SAND) + row(64, 26, 2, SAND) + glow(96, 26) + piece(96, 26, SAND) + word(24, 30, `${at.helper} s`, INK, 13)),
            `Every ${at.helper} seconds a helper paints in a piece for you, and its paint goes on the palette.`],
          [svg(canvas(64, 10, 80, 80) + row(64, 10, 5, SAND) + row(64, 26, 5, SAND) + row(64, 42, 5, SAND) + row(64, 58, 4, SAND) + row(64, 74, 3, SAND) + piece(10, 30) + piece(30, 52) + piece(14, 72) + hand(38, 60)),
            `It leaves the last ${HELP_SPARES} pieces of each level to you.`],
        ] as [string, string][] : []),
        ...(at.gift ? [
          [svg(piece(30, 42) + piece(72, 42) + star(80, 50) + piece(114, 42) + word(80, 26, `${at.gift} s`, INK, 13)),
            `Every ${at.gift} seconds a loose piece is given a bonus mark. The next waits until that one is used, so place it soon.`],
        ] as [string, string][] : []),
      ],
    };
    case 'twins': return {
      title: 'Look-alikes',
      steps: [
        [svg(canvas(56, 10, 96, 80) + lower(56) + glow(72, 10) + piece(14, 40) + hand(22, 48) + arrow(32, 44, 118, 22) + arrow(116, 32, 34, 62, GOLD)),
          'Some pieces look just like others. Drop one on the place of a look-alike and it comes back at no cost, while its own place glows.'],
        ...(at.alike > 1 ? [
          [svg(canvas(56, 10, 96, 80) + lower(56) + outline(72, 10) + outline(104, 26) + outline(136, 10) + piece(14, 40) + hand(22, 48)),
            'While you hold one, the places of all its look-alikes are outlined. Its own is one of them.'],
        ] as [string, string][] : []),
      ],
    };
    case 'splash': return {
      title: 'Splash',
      steps: [
        [svg(row(14, 30, 2) + row(14, 46, 2) + arrow(54, 46, 82, 46) + canvas(88, 14, 64, 64) + side(104, 30, 32, 32, HAND)),
          'Join four pieces into a 2×2 block, then place the block on the canvas.'],
        [svg(piece(14, 42) + star(22, 50) + arrow(38, 50, 66, 50) + canvas(72, 10, 80, 80) + glow(88, 26, 48, 48) + row(88, 26, 3, LEAF) + row(88, 42, 1, LEAF) + piece(104, 42) + row(120, 42, 1, LEAF) + row(88, 58, 3, LEAF)),
          'That puts a Splash mark on a loose piece. Place it, and every piece around its place is painted in.'],
      ],
    };
    case 'swatch': return {
      title: 'Swatch',
      steps: [
        [svg(row(40, 8, 5) + arrow(80, 30, 80, 50) + canvas(32, 56, 96, 40) + word(140, 22, '5+', HAND, 16)),
          'Place 5 or more pieces at once.'],
        [svg(piece(14, 42, LEAF) + prism(22, 50) + arrow(38, 50, 62, 50) + [70, 92, 114, 136].map((x, k) => glow(x, k % 2 ? 30 : 56) + piece(x, k % 2 ? 30 : 56, LEAF)).join('') + glow(92, 72) + piece(92, 72, LEAF) + glow(136, 12) + piece(136, 12, LEAF)),
          'That puts a Swatch mark on a loose piece. Place it, and up to 6 pieces that look like it are painted in.'],
      ],
    };
    case 'commission': return {
      title: 'A commission',
      steps: [
        [svg(`<rect x="14" y="14" width="56" height="72" rx="6" fill="#f4ecd8" stroke="${INK}" stroke-width="2.5"/><rect x="90" y="14" width="56" height="72" rx="6" fill="#f4ecd8" stroke="${GOLD}" stroke-width="4"/>` + painting(98, 22, 40, 34) + word(118, 76, '$', GOLD, 18)),
          'Now and then a patron asks for a commission on one of the two canvases: a part painted from another work, for a prize.'],
        [svg(canvas(56, 10, 96, 80) + side(88, 26, 48, 32, GOLD) + piece(14, 44) + hand(22, 52) + arrow(36, 48, 90, 40)),
          'While you hold a piece, the commission shows a gold outline. Place all of it with no mistakes, and nothing grey, for the prize.'],
      ],
    };
    case 'briefs': {
      const card = (stroke: string, dash = '') => `<rect x="8" y="22" width="144" height="56" rx="8" fill="#fff" stroke="${stroke}" stroke-width="2.5"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
      return {
        title: 'Briefs',
        steps: [
          [svg(card(INK) + word(30, 40, 'BRIEF', HAND, 10) + word(122, 40, '1 of 4', INK, 11) + word(80, 57, 'Place 4 edge pieces', INK, 12) + bar(20, 64, 120, 0.6)),
            'Now and then a <b>brief</b> appears in a card under the score: a small side goal, like placing 4 edge pieces. Its bar is the time it has left.'],
          [svg(canvas(84, 12, 66, 76) + piece(84, 12) + piece(100, 12) + piece(116, 12) + glow(132, 12) + piece(132, 12) + word(40, 44, '+ points', '#2f9e5b', 15) + word(40, 68, '+5 seconds', '#2f9e5b', 12)),
            'Meet it before the bar runs out: points on the score, and 5 more seconds on the clock.'],
          [svg(card(GREY, '6 4') + word(80, 46, 'Brief missed', GREY, 13) + word(80, 64, 'It cost nothing', GREY, 11)),
            'Miss one and it goes away, at no cost. Keep painting: another comes a few seconds later.'],
        ],
      };
    }
    case 'forgeries': {
      const n = r.forgeries ?? 1;
      return {
        title: 'Fakes',
        steps: [
          [svg(piece(24, 42) + piece(56, 42) + piece(88, 42, OFF) + word(96, 30, '?', HAND, 16) + piece(120, 42)),
            `${n === 1 ? 'One loose piece on each level is a fake' : `${n} loose pieces on each level are fakes`}: a little off in colour, with no place on the canvas.`],
          [svg(piece(30, 30, OFF) + hand(38, 38) + arrow(48, 44, 104, 58) + bin(108, 52)),
            'Drop fakes in the bin. A Loupe, a supply, shows every fake on a level.'],
        ],
      };
    }
    case 'thief': return {
      title: 'Taken back',
      steps: [
        [svg(piece(20, 60) + piece(56, 70) + piece(84, 30) + (at.by === 'crow' ? bird(100, 18) : '') + arrow(98, 36, 124, 52) + box(118, 54) + word(40, 30, `${r.thief} s`, INK, 13)),
          `Every ${r.thief} seconds ${AGENTS[at.by ?? 'hand']} carries a single piece back to the box. Another comes out in its place.`],
        fromHand(at.by, 'Joined pieces are safe.') ?? [svg(row(20, 40, 2) + tick(36, 24) + piece(94, 40) + hand(102, 48) + tick(102, 24)),
          'Only single loose pieces are taken. Joined pieces, and the piece in your hand, are safe.'],
      ],
    };
    case 'shuffle': return {
      title: 'Stirred',
      steps: [
        [svg(piece(24, 20) + piece(120, 20) + piece(24, 64) + piece(120, 64) + arrow(44, 28, 114, 70) + arrow(116, 28, 46, 70) + word(80, 14, `${r.shuffle} s`, INK, 13)),
          `Every ${r.shuffle} seconds the single loose pieces change places.`],
        fromHand(at.by === 'wind' ? 'wind' : undefined, 'Joined pieces on the table stay where they are.') ?? [svg(row(30, 40, 2) + tick(46, 24) + piece(104, 40) + hand(112, 48) + tick(112, 24)),
          'Joined pieces, and the piece in your hand, stay where they are. Join pieces to keep them put.'],
      ],
    };
    case 'dark': {
      const night = `<rect width="160" height="100" rx="8" fill="#15102b"/>`, dim = (x: number, y: number) => shape(x, y, 'fill="#333" stroke="#4a4458" stroke-width="1"');
      const pic = r.dark === 'spot' ? night + `<ellipse cx="104" cy="54" rx="30" ry="22" fill="#fff6c0" opacity=".25"/>` + piece(96, 46) + dim(26, 30) + dim(40, 70) + arrow(70, 20, 90, 34, '#fff6c0')
        : r.dark === 'storm' ? night + `<polyline points="92,4 80,40 94,40 78,78" fill="none" stroke="#fff6c0" stroke-width="4"/>` + piece(30, 40) + piece(116, 60) + piece(124, 20)
          : night + `<circle cx="62" cy="50" r="30" fill="${HAND}" opacity=".22"/>` + piece(54, 42) + dim(110, 30) + dim(18, 68) + hand(62, 50);
      const text = r.dark === 'spot' ? 'The stage is dim. A spotlight wanders over the loose pieces, and pieces near your hand are brighter too.'
        : r.dark === 'storm' ? 'The table is dim, and lightning lights it now and then. Look where pieces lie while you can.'
          : 'The room is dim. Loose pieces are brighter near your hand.';
      return { title: r.dark === 'spot' ? 'A spotlight' : r.dark === 'storm' ? 'A storm' : 'A dim room', steps: [[svg(pic), text]] };
    }
    case 'veil': {
      const mist = [[62, 32, 26, 11], [100, 48, 26, 12], [72, 68, 30, 11]].map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#fff" opacity=".6"/>`).join('');
      const grey = `<rect x="30" y="14" width="100" height="72" fill="${GREY}" opacity=".5"/>`;
      return {
        title: 'Fog that comes and goes',
        steps: [
          [svg(canvas(30, 14, 100, 72) + grey + mist),
            `Every ${veilPeriod(r.strength)} seconds fog drifts over the grey picture on the canvas, then clears again. Place what you can while it is clear. Nearer the boss, it comes more often.`],
          [svg(painting(8, 22, 58, 56) + `<rect x="8" y="22" width="58" height="56" fill="#fff" opacity=".45"/>` + word(80, 55, 'or', INK, 12) + `<rect x="94" y="22" width="58" height="30" fill="${SKY}"/><rect x="123" y="22" width="29" height="15" fill="#f6e27a"/><rect x="94" y="52" width="58" height="26" fill="${SAND}"/><rect x="108" y="52" width="15" height="13" fill="${LEAF}"/>`),
            'The reference is lost in fog or broken into blocks of colour, one or the other each painting. Go by the pieces too: their colours, and the edges they share.'],
        ],
      };
    }
    case 'fog': return {      title: 'Mist',
      steps: [[svg(painting(30, 14, 100, 72) + '<rect x="30" y="14" width="100" height="72" fill="#fff" opacity=".3"/>' + [[48, 30, 30, 12], [100, 44, 34, 14], [62, 62, 40, 13], [112, 76, 22, 8], [40, 80, 18, 6]].map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#fff" opacity=".55"/>`).join('')),
        'The reference beside the table is misty. Go by the pieces themselves: their colours, and the edges they share.']],
    };
    case 'planes': return {
      title: 'Blocks of colour',
      steps: [[svg(`<rect x="30" y="14" width="100" height="40" fill="${SKY}"/><rect x="105" y="14" width="25" height="20" fill="#f6e27a"/><rect x="30" y="54" width="100" height="32" fill="${SAND}"/><rect x="55" y="54" width="25" height="16" fill="${LEAF}"/>`),
        'The reference is broken into blocks of colour. It still shows where each colour goes.']],
    };
    case 'earlier': {
      const n = earlierCount(r.strength), tree = (x: number, y: number) => `<rect x="${x}" y="${y}" width="26" height="26" fill="${SKY}"/><rect x="${x + 11}" y="${y + 14}" width="4" height="12" fill="#7a5230"/><circle cx="${x + 13}" cy="${y + 11}" r="9" fill="${LEAF}"/>`;
      return {
        title: 'An earlier version',
        steps: [
          [svg(painting(30, 14, 100, 72) + tree(92, 22) + side(89, 19, 32, 32, GOLD)),
            `${n === 1 ? 'One part' : `${n} parts`} of the reference ${n === 1 ? 'shows' : 'show'} the painting as it was before: what the painter first put there, painted over since.`],
          [svg(tree(36, 30) + word(49, 74, 'reference', INK, 11) + arrow(70, 43, 92, 43) + piece(104, 34, SKY) + piece(120, 34, SKY) + word(120, 74, 'pieces', INK, 11)),
            'The pieces show the painting as it is now. Where they and the reference disagree, go by the pieces and the edges they share.'],
        ],
      };
    }
    case 'facedown': return {
      title: 'Face down',
      steps: [[svg(back(20, 40) + back(48, 60) + back(76, 30) + arrow(98, 44, 116, 44) + piece(122, 36) + hand(130, 44)),
        `${some} loose pieces lie face down. Pick one up to see its face.`]],
    };
    case 'mirror': {
      // Two colours on one piece: the lower one fills it, the upper one covers the top half but the socket.
      const two = (x: number, y: number, top: string, low: string) => shape(x, y, `fill="${low}"`) + `<path d="M${x + 0.7} ${y + 0.7}H${x + 5.2}V${y + 4.4}H${x + 10.8}V${y + 0.7}H${x + 15.3}V${y + 8}H${x + 0.7}z" fill="${top}"/>` + shape(x, y, `fill="none" stroke="${INK}" stroke-width="1.5"`);
      const flip = (x: number, y: number) => two(x, y, SAND, SKY), right = (x: number, y: number) => two(x, y, SKY, SAND);
      return { title: 'Upside down', steps: [[svg(flip(24, 40) + flip(56, 60) + arrow(82, 48, 108, 48) + right(116, 40) + hand(124, 48)), `${some} loose pieces lie upside down. Pick one up and it turns the right way.`]] };
    }
    case 'dusk': return {
      title: 'Dusk',
      steps: [[svg(dusk() + piece(26, 42) + shape(118, 42, 'fill="#444" stroke="#2a2140" stroke-width="1.5"') + bar(30, 86, 100, 0.25, HAND)),
        'The loose pieces darken as the clock of each level runs down. Place the hard ones early.']],
    };
    case 'sweep': {
      const both = r.sweep === 'both';
      return {
        title: both ? 'Two varnish lines' : 'Varnish',
        steps: [
          [svg(canvas(16, 14, 128, 72) + `<rect x="18" y="16" width="30" height="68" fill="${GREY}"/>` + varnish(48, 14, 86) + arrow(52, 50, 72, 50, GOLD) + (both ? varnish(128, 14, 86) + arrow(124, 50, 104, 50, GOLD) : '')),
            `${both ? 'Two varnish lines cross each level, one from each side.' : 'A slow varnish line crosses each level.'} Empty places it passes go grey and count as missing.`],
          [svg(canvas(16, 14, 128, 72) + varnish(40, 14, 86) + piece(18, 40) + glow(48, 40) + piece(48, 40) + hand(56, 48)),
            'Fill the places just ahead of the line first.'],
        ],
      };
    }
    case 'heat': return {
      title: 'Quick to dry',
      steps: [[svg(bar(20, 30, 120, 0.9) + arrow(80, 50, 80, 64) + bar(20, 72, 120, 0.3) + word(150, 84, '!', HAND, 16)),
        'The flow dries faster. Keep fitting pieces to keep it going.']],
    };
    case 'mistakeTime': return {
      title: 'Dear mistakes',
      steps: [[svg(canvas(70, 14, 80, 72) + piece(20, 40) + arrow(38, 48, 86, 34) + no(94, 30) + word(40, 84, `−${r.mistakeTime} s`, '#d64545', 16)),
        `Every mistake costs ${r.mistakeTime} seconds of the clock. Be sure before you drop.`]],
    };
    case 'solo': return {
      title: 'Join first',
      steps: [[svg(piece(30, 30) + word(38, 70, 'less', '#d64545', 13) + row(96, 30, 2) + row(96, 46, 1) + word(112, 84, 'more', '#2f9e5b', 13)),
        'Placing a single piece scores less. Join pieces beside the canvas, then place them together.']],
    };
    case 'capacity': return {
      title: 'A small table',
      steps: [[svg(piece(20, 30) + piece(52, 56) + piece(84, 30) + shape(116, 56, `fill="none" stroke="${GREY}" stroke-width="2" stroke-dasharray="4 3"`) + no(124, 64)),
        `Fewer loose pieces are out on the table at once: ${-(r.capacity ?? 0)} fewer than usual.`]],
    };
    case 'stroke': return {
      title: 'Fewer Strokes',
      steps: [[svg(`<polygon points="34,50 46,40 46,46 74,46 74,40 86,50 74,60 74,54 46,54 46,60" fill="#ffe14a" stroke="${INK}" stroke-width="2"/>` + word(120, 56, `×${(r.stroke ?? 1).toFixed(1).replace(/\.0$/, '')}`, INK, 16)),
        'Strokes come less often: each takes more joins and placements to earn.']],
    };
    case 'palette': return {
      title: 'A small palette',
      steps: [[svg(`<ellipse cx="62" cy="52" rx="44" ry="30" fill="#e9d3a8" stroke="${INK}" stroke-width="2.5"/><circle cx="44" cy="44" r="7" fill="#ff4b3a"/><circle cx="64" cy="38" r="7" fill="#3b7bff"/><circle cx="82" cy="48" r="7" fill="#ffc21a"/>` + word(132, 58, `${r.palette}`, HAND, 18)),
        `The palette holds at most ${r.palette} paint. Place often rather than saving it up.`]],
    };
    case 'wake': {
      const base = canvas(24, 14, 96, 64) + row(24, 14, 6, SAND) + row(24, 30, 3, SAND) + row(24, 46, 2, SAND), part = side(72, 30, 48, 32, HAND);
      return {
        title: 'The painting comes alive',
        steps: [
          [svg(base + piece(72, 30, LEAF) + piece(88, 30, LEAF) + piece(72, 46, LEAF) + part + word(142, 52, '12 s', HAND, 15)),
            `Now and then a part of the painting comes alive. It is outlined, with the seconds it gives you${(r.strength ?? 1) < 1 ? ', more while you practise' : ''}. The more of a part you have placed, the likelier it stirs.`],
          [svg(base + row(72, 30, 3, LEAF) + row(72, 46, 3, LEAF) + part + tick(142, 46)),
            'Fill every place in it before the time runs out, and it calms down.'],
          [svg(base + part + arrow(84, 40, 132, 22, HAND) + arrow(96, 50, 132, 54, HAND) + piece(136, 12, LEAF) + piece(136, 46, LEAF) + piece(136, 72, LEAF) + arrow(84, 56, 132, 78, HAND)),
            'If it runs out, the pieces you placed there come loose and lie beside the canvas again.'],
        ],
      };
    }
    case 'study': return {
      title: 'A Study',
      steps: [[svg(canvas(12, 14, 64, 64) + arrow(84, 46, 100, 46) + canvas(108, 22, 40, 40) + word(128, 90, `$${STUDY.coins}`, GOLD, 15)),
        `A smaller canvas: a row and a column fewer, on shorter clocks, and a smaller goal. Its prize is $${STUDY.coins}.`]],
    };
    case 'copy': {
      const supply = (x: number) => `<rect x="${x}" y="30" width="34" height="34" rx="7" fill="#fff" stroke="${INK}" stroke-width="2.5"/>` + piece(x + 9, 39, SAND);
      return {
        title: 'A Master copy',
        steps: [
          [svg(supply(30) + supply(96) + no(64, 30) + no(130, 30)), 'No supplies on this painting, and no helps: a piece dropped on a look-alike’s place is a mistake, and on easier rules no helper paints pieces in and no bonus marks are given. Your tools work as usual.'],
          [svg(canvas(14, 14, 64, 64) + painting(14, 14, 64, 64) + arrow(86, 46, 104, 46) + piece(112, 30, LEAF) + word(136, 42, 'or', INK, 12) + piece(112, 54, SKY)), 'Its prize: one of two tools you do not have yet, yours for the rest of the campaign.'],
        ],
      };
    }
    case 'under': return {
      title: 'An Underpainting',
      steps: [[svg(canvas(40, 10, 80, 80) + piece(40, 10, SAND) + piece(88, 26, SAND) + piece(56, 58, SAND) + glow(104, 58) + piece(104, 58, SAND) + word(20, 54, `+${UNDER.assist}`, GOLD, 15)),
        `As each level starts, ${UNDER.assist} pieces are painted in for you, so the goal is a little lower. Tools that pay for pieces painted in pay for these too.`]],
    };
    case 'grow': return {
      title: 'A bigger canvas',
      steps: [[svg(canvas(14, 30, 48, 48) + arrow(70, 54, 88, 54) + canvas(96, 14, 64, 80)),
        `The canvas is bigger: ${r.grow === 1 ? 'one more row and column' : `${r.grow} more rows and columns`} of pieces.`]],
    };
    case 'chaos': return {
      title: 'A crowd',
      steps: [[svg(row(20, 42, 3) + word(44, 30, `×${r.chaos}`, INK, 13) + arrow(72, 50, 96, 50) + `<rect x="104" y="36" width="28" height="28" rx="6" fill="#fff" stroke="${INK}" stroke-width="2.5"/>` + star(118, 50, 8)),
        `A supply for every ${r.chaos} placements, each with a bonus mark on a loose piece.`]],
    };
  }
}

/** The pictures of one topic, as steps. */
export function lessonHtml(t: Topic, at: At): string {
  const l = lesson(t, at);
  return `<div class="lesson" data-lesson="${t}"><b class="kicker">${esc(l.title)}</b><ol>${l.steps.map(([pic, text]) => `<li>${pic}<p>${text}</p></li>`).join('')}</ol></div>`;
}
/** A boss's rules in pictures, for any mode. Empty when none has pictures. */
export const rulesHtml = (rules: BossRules, by?: Boss['by']): string => topicsOf(rules).map((t) => lessonHtml(t, { rules, by, helper: 0, gift: 0, alike: 0 })).join('');

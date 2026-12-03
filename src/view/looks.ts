// The five looks: what stands behind the table, how the board is framed, and which type is used.
// Everything else about a look is in src/looks.css, under body[data-look="…"].
import type { Grade } from '../core/round';

export interface TableLook {
  tray: number; trayAlpha: number; trayLine: number;
  /** Outlines around the board, [how far out, colour], outer first. */
  frame: [number, number][];
  canvas: number;
  /** Cells of sections still to come. */
  blank: number;
  section: number;
  cheers: Record<Exclude<Grade, ''>, string>;
}
export type LookId = 'theatre' | 'affiche' | 'rose' | 'night' | 'pop';
export interface Look { id: LookId; name: string; note: string; side: 'left' | 'right'; table: TableLook; scene: string; drift: string; fonts: () => Promise<unknown> }

const range = (n: number) => [...Array(n).keys()];
const R = (x: number, y: number, w: number, h: number, fill: string, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
const svg = (body: string) => `<svg viewBox="0 0 1280 800" preserveAspectRatio="none" aria-hidden="true">${body}</svg>`;

// ---- Paper Theatre
const curtain = (x: number, w: number, flip: boolean) => `<g ${flip ? `transform="translate(${2 * x + w} 0) scale(-1 1)"` : ''}>` + range(5).map((i) => `<path d="M${x + (i * w) / 5} 40V${770 - i * 34}Q${x + ((i + 0.5) * w) / 5} ${800 - i * 34} ${x + ((i + 1) * w) / 5} ${770 - i * 34}V40Z" fill="${['#c8382f', '#a92a29', '#d24a3b', '#97231f', '#bb322c'][i]}" filter="url(#cut)"/>`).join('') + '</g>';
const theatreScene = svg(`<defs><filter id="cut" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="5" stdDeviation="4" flood-color="#0009"/></filter></defs>
  <g filter="url(#cut)"><path d="M0 590Q160 530 330 575T640 570T960 575T1280 550V800H0Z" fill="#0d4348"/></g>
  ${R(0, 680, 1280, 120, '#7b4a25')}${range(14).map((i) => `<path d="M${i * 98} 680L${i * 112 - 88} 800" stroke="#5f371a" stroke-width="2"/>`).join('')}
  ${curtain(-12, 296, false)}${curtain(1196, 96, true)}
  <g filter="url(#cut)"><path d="M0 0H1280V66Q1160 104 1040 70Q920 110 800 74Q720 102 640 76Q560 102 480 74Q360 110 240 70Q120 104 0 66Z" fill="#c8382f"/><path d="M0 0H1280V44Q1160 78 1040 48Q920 84 800 52Q720 76 640 54Q560 76 480 52Q360 84 240 48Q120 78 0 44Z" fill="#e2594a"/></g>`);
const theatreDrift = '<i class="rays"></i><i class="sun"></i>';

// ---- Affiche
const afficheScene = svg(`<defs><filter id="litho" x="0" y="0" width="100%" height="100%"><feTurbulence baseFrequency=".9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.4 .86"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs>
  <path d="M0 0H470L120 800H0Z" fill="#e63b22"/><path d="M1280 800V120L820 800Z" fill="#153f7a"/>
  <text font-size="104" font-weight="900" letter-spacing="-5" fill="#f5e6c4" transform="translate(60 700) rotate(-65.8)">MERVEILLE</text>
  ${R(0, 0, 1280, 800, '#000', 'filter="url(#litho)" opacity=".2"')}`);

// ---- Rose Window
const roseScene = svg(`<defs><radialGradient id="stone" cx=".55" cy=".42" r=".8"><stop offset="0" stop-color="#5a5f7c"/><stop offset=".6" stop-color="#2b2e44"/><stop offset="1" stop-color="#141624"/></radialGradient></defs>
  ${R(0, 0, 1280, 800, 'url(#stone)')}${range(9).map((r) => range(9).map((c) => `<rect x="${c * 160 - (r % 2) * 80}" y="${r * 92}" width="158" height="90" fill="none" stroke="#0003" stroke-width="3"/>`).join('')).join('')}
  <path d="M286 800V330C286 170 520 60 760 10C1000 60 1234 170 1234 330V800" fill="#0c0d16" fill-opacity=".4" stroke="#0c0d16" stroke-width="16"/><path d="M286 800V330C286 170 520 60 760 10C1000 60 1234 170 1234 330V800" fill="none" stroke="#8a8fb0" stroke-width="7"/>`);

// ---- Night Shift
const nightScene = svg(`<defs><radialGradient id="spot" cx=".5" cy=".46" r=".5"><stop offset="0" stop-color="#4d8a72"/><stop offset=".55" stop-color="#1f5145"/><stop offset="1" stop-color="#0f2a25"/></radialGradient><linearGradient id="fl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b1512"/><stop offset="1" stop-color="#3a2a20"/></linearGradient></defs>
  ${R(0, 0, 1280, 800, '#0f2a25')}<ellipse cx="770" cy="350" rx="640" ry="430" fill="url(#spot)"/>${R(0, 690, 1280, 110, 'url(#fl)')}${R(0, 680, 1280, 10, '#081714')}`);

// ---- Gift Shop
const popScene = svg(`<defs><pattern id="half" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="8" cy="8" r="3.4" fill="#fff" opacity=".35"/></pattern></defs>
  <path d="M-10 650C240 590 360 710 640 670S1060 590 1290 660V810H-10Z" fill="#23c4e8" stroke="#17131f" stroke-width="5"/><path d="M-10 650C240 590 360 710 640 670S1060 590 1290 660V810H-10Z" fill="url(#half)"/>`);

export const LOOKS: Record<LookId, Look> = {
  theatre: {
    id: 'theatre', name: 'Paper Theatre', note: 'A toy theatre of cut paper', side: 'left', scene: theatreScene, drift: theatreDrift,
    table: { tray: 0x0a2f33, trayAlpha: 0.5, trayLine: 0xfbefd5, frame: [[26, 0x2a1a2b], [23, 0xf2c14e], [10, 0x8a5a2e]], canvas: 0xefe3c8, blank: 0xefe3c8, section: 0xc8382f, cheers: { masterstroke: 'Bravissimo!', brilliant: 'Brilliant!', quick: 'Quick!' } },
    fonts: () => import('@fontsource-variable/noto-serif/wdth.css'),
  },
  affiche: {
    id: 'affiche', name: 'Affiche', note: 'A Paris street poster in four inks', side: 'right', scene: afficheScene, drift: '<i class="dots"></i>',
    table: { tray: 0x1b1a1f, trayAlpha: 0.22, trayLine: 0x1b1a1f, frame: [[22, 0x1b1a1f], [17, 0xf5e6c4], [6, 0x1b1a1f]], canvas: 0xefe3c8, blank: 0xefe3c8, section: 0xe63b22, cheers: { masterstroke: 'Merveille!', brilliant: 'Épatant!', quick: 'Vite!' } },
    fonts: () => Promise.all([import('@fontsource/poppins/latin-400.css'), import('@fontsource/poppins/latin-700.css'), import('@fontsource/poppins/latin-900.css')]),
  },
  rose: {
    id: 'rose', name: 'Rose Window', note: 'A cathedral that lights up as you play', side: 'left', scene: roseScene, drift: '<i class="light"></i>',
    table: { tray: 0x0c0d16, trayAlpha: 0.55, trayLine: 0x8a8fb0, frame: [[24, 0x0c0d16], [16, 0x8a8fb0], [8, 0x0c0d16]], canvas: 0xd9d4c4, blank: 0xd9d4c4, section: 0xb8860b, cheers: { masterstroke: 'Radiant!', brilliant: 'Luminous!', quick: 'Quick!' } },
    fonts: () => Promise.all([import('@fontsource/libertinus-serif/latin-400.css'), import('@fontsource/libertinus-serif/latin-600.css'), import('@fontsource/libertinus-serif/latin-700.css')]),
  },
  night: {
    id: 'night', name: 'Night Shift', note: 'A museum after closing, by torchlight', side: 'left', scene: nightScene, drift: '<i class="torch"></i>',
    table: { tray: 0x081714, trayAlpha: 0.5, trayLine: 0x9db8a9, frame: [[24, 0x14110c], [20, 0xc9a24c], [6, 0x7d5f22]], canvas: 0xefe3c8, blank: 0xefe3c8, section: 0x0f7a4a, cheers: { masterstroke: 'Clean getaway!', brilliant: 'Smooth!', quick: 'Quick!' } },
    fonts: () => Promise.all([import('@fontsource/barlow/latin-400.css'), import('@fontsource/barlow/latin-600.css'), import('@fontsource/barlow/latin-700.css')]),
  },
  pop: {
    id: 'pop', name: 'Gift Shop', note: 'Old masters as a sheet of stickers', side: 'left', scene: popScene, drift: '<i class="checks"></i>',
    table: { tray: 0xffffff, trayAlpha: 0.85, trayLine: 0x17131f, frame: [[26, 0x17131f], [21, 0xffffff], [7, 0x17131f]], canvas: 0xefe3c8, blank: 0xefe3c8, section: 0x17131f, cheers: { masterstroke: 'Yum!', brilliant: 'Tasty!', quick: 'Zip!' } },
    fonts: () => Promise.all([import('@fontsource/rubik/latin-400.css'), import('@fontsource/rubik/latin-700.css'), import('@fontsource/rubik/latin-900.css')]),
  },
};
/** The first is everyone's; each boss defeated hands over the next. */
export const LOOK_ORDER: LookId[] = ['theatre', 'affiche', 'rose', 'night', 'pop'];
export const isLook = (id: unknown): id is LookId => LOOK_ORDER.includes(id as LookId);
/** Looks owned after defeating this many bosses, over all campaigns. */
export const unlocked = (bosses: number): LookId[] => LOOK_ORDER.slice(0, 1 + Math.max(0, Math.min(bosses, LOOK_ORDER.length - 1)));

/** Dresses the page. */
export function wear(id: LookId): Look {
  const look = LOOKS[id], body = document.body;
  body.dataset.look = id;
  body.classList.toggle('right', look.side === 'right');
  document.getElementById('scene')!.innerHTML = look.scene;
  document.getElementById('drift')!.innerHTML = look.drift;
  void look.fonts().catch(() => { /* the fallback type stays */ });
  return look;
}

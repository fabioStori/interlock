// Every tool, supply and counter service as a small drawing, on a tile coloured by its kind.
import { BOOSTERS, TRIAL_SUPPLIES, curio, booster, fill, shelfOf, type ShelfId } from './core/items';

const R = '#ff5a4f', O = '#ff9a2e', Y = '#ffd23f', G = '#2fc878', B = '#3f8cff', V = '#9a63ff', P = '#ff7db8', W = '#fff8e6', K = '#2b1840', T = '#c98a4b', S = '#8fd8ff', M = '#c7cede';
const f = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const l = (d: string, color = K, w = 3) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"/>`;
const c = (x: number, y: number, r: number, fill: string, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
const b = (x: number, y: number, w: number, h: number, fill: string, rx = 2, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" ${more}/>`;
const bare = 'stroke="none"';
const spark = (x: number, y: number, s: number, fill = Y) => f(`M${x} ${y - s}q${s * 0.2} ${s * 0.8} ${s} ${s}q${-s * 0.8} ${s * 0.2} ${-s} ${s}q${-s * 0.2} ${-s * 0.8} ${-s} ${-s}q${s * 0.8} ${-s * 0.2} ${s} ${-s}z`, fill, 'stroke-width="2"');
/** A brush from its tip, pointing down and left. */
const brush = (color: string, thin = false) => `<g transform="rotate(45 32 32)">${b(thin ? 30 : 28.5, 4, thin ? 4 : 7, 26, T, 2)}${b(thin ? 29 : 26.5, 30, thin ? 6 : 11, 8, M, 1)}${f(thin ? 'M29 38h6l-1 10-2 8-2-8z' : 'M26 38h12q2 10-6 20q-8-10-6-20z', color)}</g>`;
const eye = (iris: string) => `${f('M4 32q28-34 56 0q-28 34-56 0z', W)}${iris}`;
const leaf = (x: number, y: number, r: number) => `${c(x, y, r, G)}${c(x - r * 0.75, y + r * 0.7, r * 0.75, G)}${c(x + r * 0.75, y + r * 0.7, r * 0.75, G)}${c(x, y + r * 0.6, r * 0.8, G, bare)}`;
const splat = (x: number, y: number, s: number, fill: string) => `<g transform="translate(${x} ${y}) scale(${s})">${f('M0-20q5 8 9-1q6-6 7 3q-3 8 5 6q8 1 3 8q-9 2-3 8q4 8-5 8q-6-5-8 3q-4 7-9 0q-2-8-8-4q-9 2-6-6q5-6-3-8q-6-7 3-8q8 0 5-7q0-8 5-6q4 8 5 4z', fill)}</g>`;
const jig = (x: number, y: number, s: number, fill: string) => `<g transform="translate(${x} ${y}) scale(${s})">${f('M0 8h9a5 5 0 1 1 8 0h9v9a5 5 0 1 1 0 8v9H0z', fill)}</g>`;
const canvasOn = (x: number, y: number, w: number, h: number, fill: string) => b(x, y, w, h, T, 2) + b(x + 4, y + 4, w - 8, h - 8, fill, 1, 'stroke-width="2"');

const ART: Record<string, string> = {
  corner: f('M9 9h46v15H24v31H9z', Y) + c(17, 17, 3, O) + c(46, 16.5, 3, O) + c(16.5, 46, 3, O),
  frame: b(6, 9, 52, 46, Y, 4) + b(14, 17, 36, 30, S, 1) + f('M14 47V38l10-9 8 8 7-6 11 10v6z', G, 'stroke-width="2"') + c(41, 24, 4, R, bare),
  glue: f('M28 5h8l3 13H25z', R) + b(17, 18, 30, 41, W, 7) + b(17, 31, 30, 15, B, 0) + jig(26, 31.5, 0.36, Y),
  block: jig(6, 4, 0.82, R) + jig(34, 4, 0.82, Y) + jig(6, 32, 0.82, B) + jig(34, 32, 0.82, G),
  ribbon: b(3, 17, 58, 30, S, 3) + c(47, 26, 5, Y) + f('M3 47V38l13-11 11 11 9-7 12 10 13-4v7z', G),
  solo: [[32, 12, R], [47, 18, O], [53, 33, Y], [46, 48, G], [31, 53, B], [16, 47, V], [10, 32, P], [17, 17, R], [32, 24, Y], [40, 34, G], [31, 42, B], [23, 32, P]].map(([x, y, k]) => c(x as number, y as number, 5, k as string, 'stroke-width="2"')).join(''),
  encore: b(8, 8, 42, 17, R, 4) + l('M50 16h7v15H33v8', K, 4) + b(28, 38, 10, 20, T, 3) + f('M12 25h14v13q-3 5-5 0t-4 2-5-2z', R),
  thread: f('M5 11l25 5v38l-25 5z', T) + f('M59 11l-25 5v38l25 5z', T) + f('M10 18l15 3v28l-15 3z', S, 'stroke-width="2"') + f('M54 18l-15 3v28l15 3z', P, 'stroke-width="2"') + c(32, 25, 2.5, Y) + c(32, 45, 2.5, Y),
  gamble: l('M8 46q10-32 20-18t-2 20q18-4 14-20', K, 15) + l('M8 46q10-32 20-18t-2 20q18-4 14-20', R, 9) + f('M36 30l-6-12 13 1z', T) + f('M40 18L54 4l6 6-14 14z', Y),
  hot: f('M23 8q17 20 17 31a17 17 0 0 1-34 0q0-11 17-31z', R) + f('M41 8q17 20 17 31a17 17 0 0 1-34 0q0-11 17-31z', B, 'fill-opacity=".85"') + f('M32 21q8 12 8 18q0 9-8 14q-8-5-8-14q0-6 8-18z', V, 'stroke-width="2"'),
  quick: l('M6 56q8-12 14-4t12-6 12-2', K, 4) + `<g transform="rotate(45 36 26)">${b(30, -2, 12, 34, Y, 1)}${b(30, -6, 12, 8, P, 2)}${f('M30 32h12l-6 13z', W)}${f('M34 41h4l-2 4z', K)}</g>` + l('M5 14h14M3 23h12M8 32h8', W, 4),
  candle: b(26, 4, 12, 9, T, 2) + f('M26 13h12v9q12 4 12 17v15q0 5-5 5H19q-5 0-5-5V39q0-13 12-17z', W) + f('M14 42h36v12q0 5-5 5H19q-5 0-5-5z', O) + f('M32 29q6 8 6 12a6 6 0 0 1-12 0q0-4 6-12z', Y, 'stroke-width="2"'),
  table: jig(12, 8, 0.5, R) + jig(34, 8, 0.5, B) + b(3, 28, 58, 9, T, 3) + f('M9 37h8l-2 21h-5zM47 37h8l-1 21h-5z', T),
  net: c(27, 32, 23, Y) + c(27, 32, 10, W) + c(27, 32, 4, K, bare) + f('M27 55q18 0 23-13l11 4q-6 15-26 15h-8z', O),
  clock: b(10, 6, 38, 44, S, 3) + f('M14 10h30v36H14z', W, 'stroke="none" opacity=".35"') + l('M29 6v44M10 28h38') + f('M14 54l34 0 12 6H22z', Y) + l('M50 10l8 8M50 24l9 4M18 14l8 8', Y, 4),
  patron: f('M22 16h20l5 8q12 10 12 22q0 14-27 14T5 46q0-12 12-22z', T) + b(19, 12, 26, 8, R, 4) + f('M22 12q-4-8 3-7 7-5 14 0 7-1 3 7z', T) + c(32, 41, 11, Y) + `<text x="32" y="47" text-anchor="middle" font-size="17" font-weight="900" fill="${K}" stroke="none" font-family="sans-serif">$</text>`,
  fine: l('M6 57q8-9 15-6t11-6', K, 7) + l('M6 57q8-9 15-6t11-6', B, 3) + `<g transform="translate(7 -7)">${brush(B, true)}</g>`,
  splatter: splat(28, 34, 1.15, R) + c(54, 12, 5, R) + c(8, 8, 4, R) + c(57, 52, 4, R) + c(20, 28, 5, P, bare),
  swatches: [['-38', R], ['-14', Y], ['10', G], ['34', B]].map(([a, k]) => `<g transform="rotate(${a} 32 56)">${b(23, 6, 18, 48, W, 3)}${b(25.5, 9, 13, 30, k!, 1, 'stroke-width="2"')}</g>`).join('') + c(32, 52, 3, K, bare),
  primed: l('M14 60l10-24M50 60L40 36M32 12V4', K, 5) + canvasOn(9, 10, 46, 38, W) + spark(32, 29, 13),
  wheel: [R, O, Y, G, B, V].map((k, i) => { const a = (i * Math.PI) / 3, z = a + Math.PI / 3, p = (t: number) => `${(32 + 26 * Math.cos(t)).toFixed(1)} ${(32 + 26 * Math.sin(t)).toFixed(1)}`; return f(`M32 32L${p(a)}A26 26 0 0 1 ${p(z)}z`, k); }).join('') + c(32, 32, 8, W),
  steady: c(26, 38, 22, W) + c(26, 38, 14.5, R) + c(26, 38, 7, W) + `<g transform="translate(13 -13) scale(.86)">${brush(V)}</g>`,
  powder: l('M16 25Q30-6 48 25', K, 3) + f('M10 24h44l-5 32q-17 6-34 0z', M) + `<ellipse cx="32" cy="24" rx="22" ry="7" fill="${R}"/>` + f('M12 26q8 6 16 5v14q-3 5-6 0v-6q-4 5-8-1z', R, 'stroke-width="2"'),
  star: b(8, 8, 48, 48, W, 4) + l('M8 24L24 8M8 40L40 8M8 56L56 8M24 56L56 24M40 56L56 40', B, 3.5) + l('M40 8L56 24M24 8L56 40M8 8L56 56M8 24L40 56M8 40L24 56', R, 3.5) + b(8, 8, 48, 48, 'none', 4),
  chain: f('M4 5h56v18q-2 8-7 2v12q-4 9-8 0v-9q-4-6-8 1v22q-5 10-10 0V30q-4-7-8 0v9q-4 8-8 0V24q-5 6-7-3z', V) + l('M12 12h22', W, 3),
  spark: f('M10 52Q4 20 34 10q14-5 22-2q2 18-8 32Q36 56 14 50z', Y) + l('M8 58q18-24 34-36M22 42l-2-14M30 33l14 1') + spark(52, 50, 9, W) + spark(12, 14, 7, W),
  stamp: c(32, 13, 10, T) + f('M27 21h10l3 17H24z', T) + b(10, 37, 44, 12, R, 4) + l('M14 57h36', R, 5),
  'edge-eye': eye(c(32, 32, 14, Y)) + f('M24 24h16v5H29v11h-5z', K, bare),
  'colour-eye': eye([R, Y, G, B].map((k, i) => f(['M32 32V17a15 15 0 0 1 15 15z', 'M32 32h15a15 15 0 0 1-15 15z', 'M32 32v15a15 15 0 0 1-15-15z', 'M32 32H17a15 15 0 0 1 15-15z'][i]!, k, 'stroke-width="2"')).join('') + c(32, 32, 5, K, bare)),
  'face-eye': eye(c(32, 32, 15, O) + c(27, 29, 2.4, K, bare) + c(37, 29, 2.4, K, bare) + l('M25 36q7 7 14 0')),
  'tree-eye': eye(c(32, 32, 15, S) + b(30, 34, 4, 10, T, 0, 'stroke-width="2"') + f('M32 19l9 17H23z', G, 'stroke-width="2"')),
  portraitist: `<ellipse cx="32" cy="32" rx="24" ry="28" fill="${Y}"/><ellipse cx="32" cy="32" rx="17" ry="21" fill="${S}"/>` + f('M19 46q3-9 13-9t13 9q-5 7-13 7t-13-7z', R, 'stroke-width="2"') + c(32, 28, 9, '#ffd9b0') + f('M23 27q1-11 9-11t9 11q-9-5-18 0z', T, 'stroke-width="2"'),
  gardener: canvasOn(5, 8, 54, 48, S) + f('M9 52V44q22-9 46 0v8z', G, 'stroke-width="2"') + b(29, 30, 6, 16, T, 1, 'stroke-width="2"') + leaf(32, 22, 9),
  knife: `<g transform="rotate(45 32 32)">${b(28, 36, 9, 26, T, 4)}${b(30.5, 28, 4, 9, M, 0)}${f('M22 28q-1-20 10.500-28q10 8 9.500 28z', M)}${l('M28 22q0-10 4-15', W, 3)}</g>`,
  hourglass: b(13, 5, 38, 8, T, 3) + b(13, 51, 38, 8, T, 3) + f('M18 13h28q0 13-10 19q10 6 10 19H18q0-13 10-19q-10-6-10-19z', W) + f('M22 20h20q-3 7-10 11q-7-4-10-11zM32 38q8 5 9 13H23q1-8 9-13z', Y, 'stroke-width="2"'),
  ice: b(20, 4, 24, 10, M, 2) + b(12, 14, 40, 45, S, 7) + b(12, 27, 40, 20, W, 0) + l('M32 30v14M26 33l12 8M38 33l-12 8', B, 3),
  magnet: f('M10 8h15v25q0 8 7 8t7-8V8h15v26q0 24-22 24T10 34z', R) + b(10, 8, 15, 11, W, 0) + b(39, 8, 15, 11, W, 0),
  wand: `<g transform="translate(4 -2)">${brush(P)}</g>` + spark(14, 16, 10) + spark(48, 48, 9) + spark(28, 8, 5, W),
  numbers: canvasOn(5, 7, 54, 50, W) + [[19, 29, 1, R], [40, 26, 2, B], [30, 46, 3, G]].map(([x, y, n, k]) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="20" font-weight="900" font-family="sans-serif" fill="${k}" stroke="${K}" stroke-width="1.200">${n}</text>`).join(''),
  sitting: f('M16 6h26l-3 26H19z', R) + b(13, 32, 32, 9, T, 3) + l('M17 41l-3 18M41 41l3 18M21 41v12M37 41v12', K, 4) + c(48, 18, 12, W) + l('M48 11v7l5 3'),
  lift: canvasOn(8, 12, 48, 44, S) + f('M8 48V42l12-9 9 8 8-6 10 9v8H12z', G, 'stroke-width="2"') + f('M5 7h54v17q-4 8-9 0q-5 10-11 1q-6 13-14 2q-7 8-11 0q-5 6-9-1z', V),
  canvas: canvasOn(8, 10, 48, 44, S) + f('M12 50V42l10-9 9 8 8-6 13 10v5z', G, 'stroke-width="2"') + c(42, 24, 5, Y),
  coin: c(32, 32, 24, Y) + c(32, 32, 17, O, 'stroke-width="2"') + `<text x="32" y="41" text-anchor="middle" font-size="26" font-weight="900" fill="${K}" stroke="none" font-family="sans-serif">$</text>`,
  negative: b(8, 8, 48, 48, W, 3) + f('M8 11q0-3 3-3h21q-8 12 0 18t0 30H11q-3 0-3-3z', V, 'stroke-width="2"') + jig(34, 20, 0.6, 'none'),
  missing: jig(4, 4, 0.8, B) + jig(33, 4, 0.8, B) + jig(4, 33, 0.8, B) + `<g stroke-dasharray="5 5">${jig(35, 35, 0.78, 'none')}</g>` + spark(46, 46, 8),
  varnishing: f('M12 14h24v8q8 3 8 12v22q0 4-4 4H8q-4 0-4-4V34q0-9 8-12z', O) + b(10, 6, 28, 10, M, 2) + b(4, 36, 40, 14, W, 0) + c(48, 20, 13, W) + l('M48 12v8l6 4'),
  clean: `<g transform="translate(-4 -4)">${brush(W)}</g>` + spark(50, 46, 10) + spark(16, 14, 8, S) + c(34, 54, 4, S) + c(56, 26, 3, S),
  years: b(10, 8, 40, 50, W, 3) + b(10, 8, 40, 12, R, 3) + l('M20 4v9M40 4v9') + l('M19 30v18M26 30v18M33 30v18M15 46l23-15', V, 3.5),
  pochade: f('M6 30h52v26q0 3-3 3H9q-3 0-3-3z', T) + f('M6 30L12 6h40l6 24z', S) + f('M12 28l8-11 7 6 8-9 15 14z', G, 'stroke-width="2"') + c(18, 44, 5, R, 'stroke-width="2"') + c(32, 44, 5, Y, 'stroke-width="2"') + c(46, 44, 5, B, 'stroke-width="2"'),
  dealer: canvasOn(6, 6, 44, 36, S) + f('M10 38v-5l9-8 8 7 6-5 13 8v3z', G, 'stroke-width="2"') + f('M30 38l10-8h18v22H40l-10-8z', Y) + c(38, 41, 2.5, K, bare) + `<text x="49" y="47" text-anchor="middle" font-size="16" font-weight="900" fill="${K}" stroke="none" font-family="sans-serif">$</text>`,
  undercoat: canvasOn(6, 8, 52, 48, W) + f('M12 14h40v13q-5 6-9 0-5 12-11 3-6 9-11-2-5 5-9-1z', O, 'stroke-width="2"') + l('M16 42h18M16 48h10', M, 3),
  pentimento: canvasOn(6, 8, 52, 48, Y) + `<g opacity=".55">${c(25, 28, 8, P)}${f('M12 50q2-14 13-14t13 14z', P)}</g>` + c(38, 28, 8, '#ffd9b0') + f('M25 50q2-14 13-14t13 14z', B, 'stroke-width="2"'),
  glaze: jig(6, 18, 0.95, G) + f('M26 8h30v30H26z', S, 'fill-opacity=".8"') + l('M32 14l12 12M32 24l6 6', W, 4),
  assistant: c(32, 16, 11, '#ffd9b0') + f('M18 15q1-13 14-13t14 13q-14-6-28 0z', T) + f('M12 60q0-30 20-30t20 30z', M) + f('M24 32h16l3 28H21z', W, 'stroke-width="2"') + c(28, 46, 3, R, bare) + c(36, 51, 3.500, B, bare) + c(33, 41, 2.500, G, bare),
  ground: f('M4 46q14-8 28 0t28 0v14H4z', T) + canvasOn(10, 6, 44, 36, O) + l('M18 30q8-12 14-4t14-6', R, 4),
  drybrush: l('M8 58q14-6 24-14M12 60q12-4 20-12M6 53q12-4 22-12', B, 2.5) + `<g transform="translate(8 -10) scale(.95)">${brush(B)}</g>` + c(14, 18, 10, W) + l('M14 12v6l4 3', K, 2.5),
  society: b(6, 4, 52, 56, Y, 4) + b(13, 11, 38, 42, V, 1) + f('M17 53q2-15 15-15t15 15z', R, 'stroke-width="2"') + c(32, 28, 9, '#ffd9b0') + f('M22 24q-1-10 10-10t10 10q-10-4-20 0z', K, bare) + c(27, 47, 2, W, bare) + c(32, 49, 2, W, bare) + c(37, 47, 2, W, bare),
  pleinair: f('M6 24q26-30 52 0z', R) + f('M22 24q4-16 10-18 6 2 10 18z', W, 'stroke-width="2"') + l('M32 24v34', T, 4) + canvasOn(34, 32, 26, 22, S) + leaf(14, 42, 8) + l('M14 54v6', T, 4),
  connoisseur: canvasOn(2, 20, 22, 28, R) + canvasOn(40, 20, 22, 28, B) + canvasOn(17, 10, 30, 36, Y) + c(38, 42, 11, S, 'fill-opacity=".85"') + l('M46 50l10 10', T, 6),
  infrared: b(6, 20, 52, 34, M, 5) + b(14, 13, 14, 9, M, 2) + c(34, 37, 13, K) + c(34, 37, 8, R, 'fill-opacity=".9"') + c(31, 34, 2.5, W, bare) + b(48, 24, 6, 5, R, 1),
  gesso: f('M10 22h44l-4 34q-18 6-36 0z', M) + `<ellipse cx="32" cy="22" rx="22" ry="8" fill="${W}"/>` + f('M14 24q8 6 15 5v12q-3 5-6 0v-5q-4 4-8-1z', W, 'stroke-width="2"') + `<g transform="translate(12 -16) scale(.75)">${brush(W)}</g>`,
  roller: b(8, 8, 40, 18, R, 5) + l('M48 17h8v16H32v6', K, 4) + b(27, 38, 10, 22, T, 4) + l('M14 13h24', W, 3),
  loupe: l('M38 38l18 18', K, 11) + l('M38 38l18 18', T, 6) + c(26, 26, 18, Y) + c(26, 26, 12, S, 'stroke-width="2"') + l('M19 21q4-6 10-6', W, 3),
  turps: b(26, 4, 12, 10, T, 2) + f('M24 14h16v8q12 4 12 14v18q0 6-6 6H18q-6 0-6-6V36q0-10 12-14z', G) + b(12, 34, 40, 16, W, 0) + f('M32 35q6 7 6 10a6 6 0 0 1-12 0q0-3 6-10z', B, 'stroke-width="2"'),
  ticket: b(6, 8, 24, 48, T, 3) + b(34, 8, 24, 48, T, 3) + l('M8 24h20M8 40h20M36 24h20M36 40h20', K, 3) + c(14, 18, 3, R) + c(22, 34, 3, B) + c(42, 34, 3, G) + c(50, 18, 3, Y) + c(44, 50, 3, P),
  box: f('M6 28h52v28q0 3-3 3H9q-3 0-3-3z', T) + f('M6 28L12 8h40l6 20z', O) + c(18, 20, 4, R, 'stroke-width="2"') + c(32, 18, 4, Y, 'stroke-width="2"') + c(46, 20, 4, B, 'stroke-width="2"') + b(27, 26, 10, 10, Y, 2),
  gift: b(8, 26, 48, 32, R, 3) + b(5, 17, 54, 12, P, 3) + b(28, 17, 8, 41, Y, 0) + f('M32 17Q16 14 18 6q8-4 14 11q6-15 14-11q2 8-14 11z', Y),
  tesserae: [[6, 6, R], [25, 6, Y], [44, 8, B], [6, 25, G], [26, 25, O], [44, 27, R], [8, 44, B], [26, 44, V], [44, 45, Y]].map(([x, y, k]) => b(x as number, y as number, 15, 14, k as string, 2, 'stroke-width="2"')).join(''),
  stipple: canvasOn(5, 7, 54, 50, W) + [[16, 18, R], [24, 22, R], [32, 18, O], [40, 24, O], [48, 20, Y], [20, 32, B], [30, 34, B], [40, 36, G], [48, 32, G], [24, 44, V], [36, 46, V], [46, 44, P]].map(([x, y, k]) => c(x as number, y as number, 3, k as string, bare)).join(''),
  impasto: l('M6 52q10-20 22-10t26-12', K, 13) + l('M6 52q10-20 22-10t26-12', O, 8) + l('M10 48q8-12 18-6', Y, 3) + spark(48, 16, 10) + `<g transform="translate(-2 2) rotate(-90 20 18) scale(.6)">${b(10, 4, 20, 34, M, 3)}${b(16, 38, 8, 20, T, 3)}</g>`,
  stretcher: f('M6 6h52v10H16v42H6z', T) + f('M58 6v52H6V48h42V6z', T) + l('M14 14l8 8M50 14l-8 8M14 50l8-8M50 50l-8-8', K, 3) + b(26, 26, 12, 12, Y, 2, 'stroke-width="2"'),
  cartouche: f('M32 4q8 6 18 4q4 10 10 14-4 10 0 20-6 4-10 14-10-2-18 4-8-6-18-4-4-10-10-14 4-10 0-20 6-4 10-14 10 2 18-4z', Y) + b(18, 20, 28, 24, S, 3, 'stroke-width="2"') + f('M18 44V38l8-7 6 6 5-4 9 7v4z', G, 'stroke-width="2"'),
  fresco: f('M4 6h56v52H4z', '#e8d2a8') + f('M4 6h28v24q-6 8-14 2T4 34z', P, 'stroke-width="2"') + f('M60 58H30q2-14 12-16t18-10z', B, 'stroke-width="2"') + l('M20 40l8 6M34 20l6 4M44 12l-4 8', T, 2.5) + c(46, 22, 5, Y),
  sfumato: `<g opacity=".45">${c(22, 28, 18, V, bare)}${c(42, 36, 18, B, bare)}</g>` + `<g opacity=".7">${c(30, 30, 11, P, bare)}${c(38, 34, 10, S, bare)}</g>` + c(34, 32, 5, W) + spark(52, 12, 7) + spark(10, 52, 6, W),
  divisionism: [R, O, Y, G, B, V].flatMap((k, i) => [0, 1, 2].map((j) => c(12 + i * 8, 14 + j * 16 + (i % 2) * 8, 3.5, k, bare))).join('') + `<g transform="translate(26 -6) scale(.7)">${brush(Y, true)}</g>`,
  silhouette: canvasOn(5, 5, 54, 54, W) + f('M22 52q-2-12 6-16-6-6-2-14t12-4 6 12-4 8q8 4 8 14z', K, bare) + jig(4, 4, 0.36, R),
  tableau: b(4, 8, 56, 50, Y, 4) + b(10, 14, 44, 38, S, 1) + c(22, 28, 6, '#ffd9b0') + f('M14 52q1-14 8-14t8 14z', R, 'stroke-width="2"') + c(42, 28, 6, '#ffd9b0') + f('M34 52q1-14 8-14t8 14z', B, 'stroke-width="2"') + leaf(32, 22, 4),
  clamp: f('M10 8h34v12H22v30h22v12H10z', B) + b(40, 22, 6, 26, M, 1) + l('M46 35h12', K, 4) + b(54, 26, 6, 18, T, 2) + b(26, 24, 12, 22, Y, 1, 'stroke-width="2"'),
  face: c(32, 32, 24, O) + c(24, 27, 3.500, K, bare) + c(40, 27, 3.500, K, bare) + l('M20 38q12 12 24 0', K, 4),
  tree: b(28, 38, 8, 20, T, 2) + leaf(32, 18, 13),
};

/** The drawing alone. */
export const art = (id: string): string => `<svg class="art" viewBox="0 0 64 64" aria-hidden="true"><g stroke="${K}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${ART[id] ?? ART.canvas}</g></svg>`;
export const has = (id: string): boolean => id in ART;

const SHELF_ICON: Record<ShelfId, string> = { mosaic: 'block', singles: 'solo', flow: 'candle', makers: 'splatter', fills: 'undercoat', frame: 'frame', subjects: 'colour-eye', studio: 'clock', boosters: 'knife' };
export const shelfIcon = (id: ShelfId): string => `<span class="tile kind-${id}">${art(SHELF_ICON[id])}</span>`;
/** A card's tile: its drawing, its kind's colour, and its effect in a few characters. */
export function tile(id: string, level = 1, badge = true): string {
  const isSupply = BOOSTERS.some((x) => x.id === id) || TRIAL_SUPPLIES.some((x) => x.id === id), x = isSupply ? booster(id) : curio(id);
  if (!x) return `<span class="tile kind-counter">${art(id)}</span>`;
  const text = badge ? fill(x.badge, x, level) : '';
  const grade = isSupply && level > 1 ? ` lv${Math.min(3, level)}` : ''; // a supply raised: ultramarine, then gilded
  return `<span class="tile kind-${shelfOf(id)}${grade}">${art(id)}${text ? `<i class="badge">${text}</i>` : ''}</span>`;
}
/** Three dots, filled up to the level. */
export const pips = (level: number): string => `<span class="pips" role="img" aria-label="Level ${level} of 3">${[1, 2, 3].map((n) => `<i class="${n <= level ? 'on' : ''}"></i>`).join('')}</span>`;

/** The ways to play beside the campaign, drawn as on the menu: line drawings in the colour of the words. */
export const WAY_ICONS = {
  daily: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
  arcade: '<svg viewBox="0 0 24 24"><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><circle cx="12" cy="12" r="4"/></svg>',
  custom: '<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
} as const;

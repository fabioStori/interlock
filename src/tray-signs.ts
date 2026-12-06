// The sign on each tray of Sort and fit: a small drawing, shared by the table and the picture lessons.
import type { TrayKind } from './core/trays';

const K = '#2b1840', S = '#8fd8ff', B = '#3f8cff', G = '#2fc878', P = '#ff7db8', T = '#c98a4b', W = '#fff8e6', O = '#ff9a2e', V = '#9a63ff', M = '#c7cede';
const line = 'stroke="#2b1840" stroke-width="2"';
/** A canvas cut in n parts across (or down), part k of them filled. */
const part = (k: number, n: number, down = false) => {
  const L = 28, D = 20, o = 2, p = 6, s = L / n;
  const [x, y, w, h] = down ? [p, o + s * k, D, s] : [o + s * k, p, s, D];
  const cuts = Array.from({ length: n - 1 }, (_, i) => o + s * (i + 1)).map((c) => down ? `M${p} ${c}H${p + D}` : `M${c} ${p}V${p + D}`).join('');
  const frame = down ? [p, o, D, L] : [o, p, L, D];
  return `<rect x="${frame[0]}" y="${frame[1]}" width="${frame[2]}" height="${frame[3]}" fill="${W}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${O}"/><path d="${cuts}" stroke="#2b1840" stroke-width="1.5" stroke-dasharray="2.5 2"/><rect x="${frame[0]}" y="${frame[1]}" width="${frame[2]}" height="${frame[3]}" rx="2" fill="none" ${line}/>`;
};

/** The drawing on a tray's sign, in a 32 by 32 box. `n` is how many trays the level has, for a canvas cut in halves or thirds. */
export function signBody(kind: TrayKind, n = 2): string {
  const m = n === 3 ? 3 : 2;
  switch (kind) {
    case 'sky': return `<path d="M9 24C3 24 3 16 9 16C9 9 19 7 21 13C27 12 30 19 25 23Q25 24 23 24Z" fill="${S}" ${line}/>`;
    case 'water': return `<path d="M3 12Q6 8 9.5 12Q13 16 16 12Q19 8 22.5 12Q26 16 29 12" fill="none" stroke="${B}" stroke-width="3.5"/><path d="M3 21Q6 17 9.5 21Q13 25 16 21Q19 17 22.5 21Q26 25 29 21" fill="none" stroke="${B}" stroke-width="3.5"/>`;
    case 'greenery': return `<rect x="14" y="18" width="4" height="11" fill="${T}" ${line}/><circle cx="16" cy="13" r="9" fill="${G}" ${line}/>`;
    case 'figures': return `<path d="M6 29Q6 17 16 17Q26 17 26 29Z" fill="${P}" ${line}/><circle cx="16" cy="10" r="5.5" fill="${P}" ${line}/>`;
    case 'rest': return `<circle cx="7" cy="16" r="3.5" fill="${M}" ${line}/><circle cx="16" cy="16" r="3.5" fill="${M}" ${line}/><circle cx="25" cy="16" r="3.5" fill="${M}" ${line}/>`;
    case 'edges': return `<rect x="7" y="7" width="20" height="20" rx="2" fill="${W}" ${line}/><path d="M7 27V7H27" fill="none" stroke="${O}" stroke-width="5"/>`;
    case 'middle': return `<rect x="4" y="4" width="24" height="24" rx="2" fill="${W}" ${line}/><rect x="10" y="10" width="12" height="12" rx="1" fill="${V}" ${line}/>`;
    case 'left': return part(0, m);
    case 'right': return part(m - 1, m);
    case 'top': return part(0, m, true);
    case 'bottom': return part(m - 1, m, true);
    case 'centre': return part(1, 3);
  }
}
/** A tray's sign as a whole drawing, for the table. */
export const signSvg = (kind: TrayKind, n = 2): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32">${signBody(kind, n)}</svg>`;
/** A tray's sign inside a picture, its top left at x, y. */
export const signAt = (kind: TrayKind, x: number, y: number, size = 16, n = 2): string => `<g transform="translate(${x} ${y}) scale(${size / 32})">${signBody(kind, n)}</g>`;

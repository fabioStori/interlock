// The looks: a painted backdrop after a painter, how the board is framed, and which type is used.
// The backdrops are painted at runtime, stroke by stroke (painters.ts), so they fit any screen.
// Everything else about a look is in src/looks.css, under body[data-look="…"].
import type { Grade } from '../core/round';
import { hexOf, lightness, type Marks, type Palette } from './brush';
import { paintOn } from './painters';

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
export type LookId = 'monet' | 'vangogh' | 'hokusai' | 'seurat' | 'cezanne' | 'vermeer';
/** A look, or the one mixed in the studio. */
export type Worn = LookId | 'mine';
export interface Look {
  id: LookId; name: string; artist: string; note: string; side: 'left' | 'right';
  /** The painter as the studio's buttons name them. */
  short: string;
  /** Eight colours, darkest first; each painter knows what each one is for. */
  palette: Palette;
  table: TableLook;
  /** What moves over the backdrop, placed by the marks the painter left. */
  drift: (m: Marks) => string;
  fonts: () => Promise<unknown>;
}

const at = (l: { x: number; y: number }) => `left:${(l.x * 100).toFixed(2)}%;top:${(l.y * 100).toFixed(2)}%`;
const lit = (m: Marks, cls: string, most = 40) => m.lights.slice(0, most).map((l, i) => `<i class="${cls}" style="${at(l)};--r:${(l.r * 100).toFixed(2)}vmin;--d:${((i * 0.77) % 5).toFixed(2)}s"></i>`).join('');
const motes = (n: number) => Array.from({ length: n }, (_, i) => `<i class="mote" style="--x:${((i * 37) % 100) / 100};--y:${((i * 61) % 100) / 100};--d:${((i * 1.3) % 9).toFixed(1)}s"></i>`).join('');

export const LOOKS: Record<LookId, Look> = {
  monet: {
    id: 'monet', name: 'Water Lilies', artist: 'Claude Monet', short: 'Monet', note: 'Monet’s lily pond at Giverny, sky and willows on the water', side: 'left',
    palette: ['#18284a', '#2f5a4e', '#3f64a0', '#5f8f5a', '#7d9fd4', '#a7c48a', '#e78fb3', '#e9ecf7'],
    drift: (m) => `<i class="shimmer"></i>${lit(m, 'glint', 14)}`,
    table: { tray: 0x080e20, trayAlpha: 0.34, trayLine: 0xe9ecf7, frame: [[13, 0x3a2c14], [11, 0xe0bd6a], [7, 0xb08a3e], [3, 0x5e4a1e]], canvas: 0xf3eee0, blank: 0xf3eee0, section: 0x3f64a0, cheers: { masterstroke: 'Impression!', brilliant: 'Luminous!', quick: 'Quick!' } },
    fonts: () => Promise.all([import('@fontsource/jost/latin-400.css'), import('@fontsource/jost/latin-500.css'), import('@fontsource/jost/latin-600.css'), import('@fontsource/jost/latin-700.css'), import('@fontsource/fraunces/latin-600.css'), import('@fontsource/fraunces/latin-700.css')]),
  },
  vangogh: {
    id: 'vangogh', name: 'Starry Night', artist: 'Vincent van Gogh', short: 'Van Gogh', note: 'A night sky that swirls, as Van Gogh painted it at Saint-Rémy in 1889', side: 'left',
    palette: ['#0d1a3f', '#1b3d2f', '#1f4fa0', '#3a78c2', '#7fb0dd', '#c9b44a', '#f5d547', '#f9f1c8'],
    drift: (m) => lit(m, 'star'),
    table: { tray: 0x0d1a3f, trayAlpha: 0.55, trayLine: 0xf9f1c8, frame: [[26, 0x0a1230], [21, 0xc9b44a], [9, 0x6b5a1e]], canvas: 0xf2ead2, blank: 0xf2ead2, section: 0x1f4fa0, cheers: { masterstroke: 'Starry!', brilliant: 'Brilliant!', quick: 'Swift!' } },
    fonts: () => Promise.all([import('@fontsource/alegreya-sans/latin-400.css'), import('@fontsource/alegreya-sans/latin-700.css'), import('@fontsource/alegreya-sans/latin-800.css'), import('@fontsource/caveat-brush/latin-400.css')]),
  },
  hokusai: {
    id: 'hokusai', name: 'Floating World', artist: 'Katsushika Hokusai', short: 'Hokusai', note: 'A woodblock print: Fuji beyond the waves. Ukiyo-e means “pictures of the floating world”', side: 'left',
    palette: ['#14233f', '#1f4e79', '#4f7fa6', '#9fb8c8', '#c7a77a', '#d96c4a', '#e9d8b4', '#f6efe0'],
    drift: () => '<i class="mist a"></i><i class="mist b"></i>',
    table: { tray: 0x14233f, trayAlpha: 0.4, trayLine: 0xf6efe0, frame: [[24, 0x14233f], [19, 0x5a3e26], [7, 0x14233f]], canvas: 0xf6efe0, blank: 0xf6efe0, section: 0xd96c4a, cheers: { masterstroke: 'Great wave!', brilliant: 'Brilliant!', quick: 'Swift!' } },
    fonts: () => Promise.all([import('@fontsource/zen-kaku-gothic-new/latin-400.css'), import('@fontsource/zen-kaku-gothic-new/latin-700.css'), import('@fontsource/shippori-mincho-b1/latin-700.css'), import('@fontsource/shippori-mincho-b1/latin-800.css')]),
  },
  seurat: {
    id: 'seurat', name: 'Grande Jatte', artist: 'Georges Seurat', short: 'Seurat', note: 'A Sunday by the Seine in dots of pure colour, as Seurat painted La Grande Jatte', side: 'left',
    palette: ['#23331f', '#4b3b6b', '#2f6f8f', '#4f8a3a', '#e0823a', '#9cc35a', '#f0d36a', '#f3efe2'],
    drift: () => '<i class="sun"></i>',
    table: { tray: 0x23331f, trayAlpha: 0.35, trayLine: 0xf3efe2, frame: [[24, 0x23331f], [19, 0x4b3b6b], [8, 0xe0823a]], canvas: 0xf3efe2, blank: 0xf3efe2, section: 0x2f6f8f, cheers: { masterstroke: 'Spot on!', brilliant: 'Brilliant!', quick: 'Quick!' } },
    fonts: () => Promise.all([import('@fontsource/jost/latin-400.css'), import('@fontsource/jost/latin-600.css'), import('@fontsource/jost/latin-700.css'), import('@fontsource/bodoni-moda/latin-700.css'), import('@fontsource/bodoni-moda/latin-900.css'), import('@fontsource/bodoni-moda/latin-700-italic.css')]),
  },
  cezanne: {
    id: 'cezanne', name: 'Sainte-Victoire', artist: 'Paul Cézanne', short: 'Cézanne', note: 'Cézanne’s mountain in Provence, built from patches of colour', side: 'left',
    palette: ['#2c3a4a', '#4a6b4e', '#8a8fc0', '#9a6b4a', '#c98a52', '#93b0c9', '#d9c38f', '#eee6d2'],
    drift: () => '<i class="cloud"></i>',
    table: { tray: 0x2c3a4a, trayAlpha: 0.4, trayLine: 0xeee6d2, frame: [[26, 0x2a1e14], [22, 0x9a6b4a], [9, 0xc98a52]], canvas: 0xeee6d2, blank: 0xeee6d2, section: 0x4a6b4e, cheers: { masterstroke: 'Solid!', brilliant: 'Brilliant!', quick: 'Quick!' } },
    fonts: () => Promise.all([import('@fontsource/libertinus-serif/latin-400.css'), import('@fontsource/libertinus-serif/latin-700.css'), import('@fontsource/fraunces/latin-700.css'), import('@fontsource/fraunces/latin-900.css')]),
  },
  vermeer: {
    id: 'vermeer', name: 'Window Light', artist: 'Johannes Vermeer', short: 'Vermeer', note: 'A quiet room in Delft, light falling from a window on the left', side: 'right',
    palette: ['#1c1a1f', '#2d3f7a', '#5a4d3d', '#8f8775', '#c49a3a', '#c9c2ad', '#e8c45a', '#f1ece0'],
    drift: (m) => `${m.lights[0] ? `<i class="beam" style="${at(m.lights[0])}"></i>` : ''}${motes(16)}`,
    table: { tray: 0x1c1a1f, trayAlpha: 0.5, trayLine: 0xf1ece0, frame: [[26, 0x0e0c0e], [21, 0x1c1a1f], [8, 0xc49a3a]], canvas: 0xf1ece0, blank: 0xf1ece0, section: 0x2d3f7a, cheers: { masterstroke: 'Exquisite!', brilliant: 'Brilliant!', quick: 'Quick!' } },
    fonts: () => Promise.all([import('@fontsource/eb-garamond/latin-400.css'), import('@fontsource/eb-garamond/latin-700.css'), import('@fontsource/im-fell-english/latin-400.css'), import('@fontsource/im-fell-english/latin-400-italic.css')]),
  },
};
/** The first is everyone's; each boss defeated hands over the next. */
export const LOOK_ORDER: LookId[] = ['monet', 'vangogh', 'hokusai', 'seurat', 'cezanne', 'vermeer'];
export const isLook = (id: unknown): id is LookId => LOOK_ORDER.includes(id as LookId);
/** Looks owned after defeating this many bosses, over all campaigns. */
export const unlocked = (bosses: number): LookId[] => LOOK_ORDER.slice(0, 1 + Math.max(0, Math.min(bosses, LOOK_ORDER.length - 1)));

// ---- the studio: a look of your own
export type FrameId = 'own' | 'gilt' | 'walnut' | 'ebony' | 'silver' | 'white' | 'lacquer';
export interface FrameStyle { name: string; golds: number; rings: [number, number][] | null }
/** Frames for a look of your own; each wants so many paintings hung in gold. */
export const FRAMES: Record<FrameId, FrameStyle> = {
  own: { name: 'The look’s own', golds: 0, rings: null },
  gilt: { name: 'Gilt', golds: 0, rings: [[28, 0x2a1d0c], [24, 0xe0b34a], [16, 0xa8792a], [9, 0xf0d27a], [4, 0x6b4a14]] },
  walnut: { name: 'Walnut', golds: 1, rings: [[26, 0x1e130b], [21, 0x6a4428], [9, 0x3a2414]] },
  ebony: { name: 'Ebony', golds: 3, rings: [[26, 0x050505], [20, 0x18141a], [6, 0xb08a3a]] },
  silver: { name: 'Silver leaf', golds: 6, rings: [[26, 0x2a2c30], [21, 0xc9ccd2], [12, 0x8d929a], [5, 0xe6e8ec]] },
  white: { name: 'Gallery white', golds: 10, rings: [[24, 0x8a8478], [20, 0xf4f0e6], [6, 0xd8d2c4]] },
  lacquer: { name: 'Red lacquer', golds: 15, rings: [[26, 0x1a0606], [21, 0xa8231c], [8, 0x1a0606]] },
};
export const FRAME_ORDER = Object.keys(FRAMES) as FrameId[];
/** The frames of the ladder, steps 1 to 8, each a little grander: old frame styles, plain to carved. Rings as in FRAMES, outer first. */
export const STEP_FRAMES: readonly { name: string; rings: readonly [number, number][] }[] = [
  { name: 'Oak', rings: [[8, 0x3b2a17], [6, 0x9c7a4c], [2, 0x5a3f22]] },
  { name: 'Dutch ripple', rings: [[10, 0x0a0806], [8, 0x2a211a], [5, 0x0a0806], [2, 0x3a2e24]] },
  { name: 'Cassetta', rings: [[11, 0x1d140a], [9, 0x6b4a2a], [5, 0xc9a24a], [2, 0x6b4a2a]] },
  { name: 'Watts', rings: [[12, 0x5a4212], [10, 0xd8b45a], [6, 0xb08a3a], [3, 0xe8cc7a]] },
  { name: 'Florentine', rings: [[13, 0x3a2608], [11, 0xe0b34a], [7, 0x8a6420], [4, 0xf0d27a], [2, 0x8a6420]] },
  { name: 'Sansovino', rings: [[14, 0x140c04], [12, 0x2a1a0c], [9, 0xd4a840], [5, 0x2a1a0c], [2, 0xd4a840]] },
  { name: 'Louis XIV', rings: [[16, 0x4a3008], [13, 0xf0c860], [9, 0xb8862a], [6, 0xffe08a], [3, 0x9a6e1e]] },
  { name: 'Tabernacle', rings: [[18, 0x1a0606], [15, 0xe0b34a], [12, 0x6b1a14], [8, 0xf0d27a], [5, 0x2a1d0c], [2, 0xe0b34a]] },
];
export const isFrame = (id: unknown): id is FrameId => FRAME_ORDER.includes(id as FrameId);
/** Brushwork from one look, colours from a look or a hung painting, a frame, and the seed it was painted with. */
export interface Mine { brush: LookId; from: string; colors: string[]; frame: FrameId; seed: number }
export const firstMine = (): Mine => ({ brush: 'monet', from: 'monet', colors: [...LOOKS.monet.palette], frame: 'own', seed: 7 });
const hex = /^#[0-9a-f]{6}$/i;
export const isMine = (m: unknown): m is Mine => {
  const x = m as Partial<Mine> | null;
  return !!x && isLook(x.brush) && typeof x.from === 'string' && Array.isArray(x.colors) && x.colors.length === 8 && x.colors.every((c) => typeof c === 'string' && hex.test(c)) && isFrame(x.frame) && Number.isFinite(x.seed);
};

/** Eight colours from an image, darkest first, the way the painters' palettes are ordered. */
export function paletteFrom(img: CanvasImageSource): string[] {
  const n = 56, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, n, n);
  const d = g.getImageData(0, 0, n, n).data, px: [number, number, number][] = [];
  for (let i = 0; i < d.length; i += 4) px.push([d[i]!, d[i + 1]!, d[i + 2]!]);
  // k-means, seeded along the run of lightness so dark and light both get a share
  px.sort((a, b) => lightness(hexOf(a)) - lightness(hexOf(b)));
  let centres = Array.from({ length: 8 }, (_, k) => [...px[Math.floor(((k + 0.5) / 8) * px.length)]!] as [number, number, number]);
  for (let round = 0; round < 8; round++) {
    const sums = centres.map((): [number, number, number, number] => [0, 0, 0, 0]);
    for (const p of px) {
      let best = 0, bd = Infinity;
      centres.forEach((q, k) => { const dd = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; if (dd < bd) { bd = dd; best = k; } });
      const s = sums[best]!; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
    }
    centres = centres.map((q, k) => { const s = sums[k]!; return s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : q; });
  }
  // Averages come out greyer than the paint they stand for, so each is pushed a little away from grey.
  const vivid = (q: [number, number, number]): [number, number, number] => { const grey = (q[0] + q[1] + q[2]) / 3; return q.map((v) => Math.max(0, Math.min(255, grey + (v - grey) * 1.3))) as [number, number, number]; };
  return centres.map((q) => hexOf(vivid(q))).sort((a, b) => lightness(a) - lightness(b));
}

/** What a worn look comes to: its own, or the studio's mix on top of one. */
export function resolve(id: Worn, mine: Mine | null): { look: Look; palette: Palette; table: TableLook; seed: number } {
  if (id === 'mine' && mine) {
    const look = LOOKS[mine.brush], rings = FRAMES[mine.frame].rings;
    return { look, palette: mine.colors, table: rings ? { ...look.table, frame: rings } : look.table, seed: mine.seed };
  }
  const look = LOOKS[id === 'mine' ? 'monet' : id];
  return { look, palette: look.palette, table: look.table, seed: 7 };
}

// ---- painting the page
let worn: { look: Look; palette: Palette; seed: number } | null = null, painted = { key: '', w: 0, h: 0 }, timer = 0;
function paintScene(force = false): void {
  if (!worn) return;
  const host = document.getElementById('scene')!, dpr = Math.min(devicePixelRatio || 1, 1.5);
  const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr), key = `${worn.look.id}|${worn.palette.join()}|${worn.seed}`;
  // A phone's toolbar coming and going changes the height a little: the canvas stretches to cover that.
  const near = key === painted.key && Math.abs(w - painted.w) < painted.w * 0.12 && Math.abs(h - painted.h) < painted.h * 0.12 && (w > h) === (painted.w > painted.h);
  if (near && !force) return;
  painted = { key, w, h };
  let c = host.querySelector('canvas');
  if (!c) { host.innerHTML = ''; c = document.createElement('canvas'); host.append(c); }
  c.width = w; c.height = h;
  const marks = paintOn(c, worn.look.id, worn.palette, worn.seed);
  soften(c);
  document.getElementById('drift')!.innerHTML = worn.look.drift(marks);
}

/** Blurs and darkens the painted page once, behind the table: a CSS filter would cost every frame on some browsers. */
function soften(c: HTMLCanvasElement): void {
  const ctx = c.getContext('2d');
  if (!ctx) return;
  // halved three times and doubled back in steps: one big stretch would show squares
  const steps: HTMLCanvasElement[] = [c];
  for (let i = 0; i < 3; i++) {
    const from = steps[i]!, to = document.createElement('canvas');
    to.width = Math.max(1, Math.round(from.width / 2)); to.height = Math.max(1, Math.round(from.height / 2));
    const g = to.getContext('2d');
    if (!g) return;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(from, 0, 0, to.width, to.height);
    steps.push(to);
  }
  for (let i = steps.length - 1; i > 1; i--) {
    const g = steps[i - 1]!.getContext('2d')!;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(steps[i]!, 0, 0, steps[i - 1]!.width, steps[i - 1]!.height);
  }
  ctx.save();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  // a little larger than the page, so the soft edges fall outside it
  const m = 12;
  ctx.drawImage(steps[1]!, -m, -m, c.width + m * 2, c.height + m * 2);
  ctx.fillStyle = 'rgba(14, 20, 40, 0.36)';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.restore();
}

/** Dresses the page, and says how the table should look. */
export function wear(id: Worn, mine: Mine | null = null): TableLook {
  const r = resolve(id, mine), body = document.body;
  body.dataset.look = r.look.id;
  body.dataset.worn = id;
  body.classList.toggle('right', r.look.side === 'right');
  if (!worn) addEventListener('resize', () => { clearTimeout(timer); timer = window.setTimeout(() => paintScene(), 250); });
  worn = { look: r.look, palette: r.palette, seed: r.seed };
  paintScene();
  void r.look.fonts().catch(() => { /* the fallback type stays */ });
  return r.table;
}

const minis = new Map<string, string>();
/** A small painting of a look for its card, as an image. */
export function miniOf(id: LookId, palette: Palette = LOOKS[id].palette, seed = 7): string {
  if (typeof document === 'undefined') return '';
  const key = `${id}|${palette.join()}|${seed}`;
  let url = minis.get(key);
  if (!url) {
    const c = document.createElement('canvas'); c.width = 320; c.height = 200;
    paintOn(c, id, palette, seed);
    url = c.toDataURL('image/jpeg', 0.85);
    minis.set(key, url);
  }
  return url;
}
/** A strip of the colours, for choosing them. */
export const swatches = (colors: Palette): string => `<span class="swatches">${colors.map((c) => `<i style="background:${c}"></i>`).join('')}</span>`;

/** The look's painting, sharp and undimmed, on a canvas of its own: the world the menu stands in. Null before a look is worn. */
export function paintSharp(c: HTMLCanvasElement): { palette: Palette; key: string } | null {
  if (!worn) return null;
  paintOn(c, worn.look.id, worn.palette, worn.seed);
  return { palette: worn.palette, key: wornKey() };
}
/** Which look is worn, as a key: the same key paints the same picture. Empty before a look is worn. */
export const wornKey = (): string => (worn ? `${worn.look.id}|${worn.palette.join()}|${worn.seed}` : '');

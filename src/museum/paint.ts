// The museum painted with the game's own brush: each storey a one-point box seen through the cut-away front,
// the limestone front around it, the pediment on top, the bank it stands on, and the visitors walking about.
// Everything is measured in the world's units (5 cm) and painted onto a canvas at some pixels a unit, once;
// the things that can be used are buttons laid over the painting by ui.ts, at the places lens() gives.
import { Brush, mix, TAU } from '../view/brush';
import { RW, WAINSCOT, type Thing } from './world';

/** The limestone front: the pilasters either side, the slab under each storey, the pediment and the frieze. */
export const PIL = 8, SLAB = 7, ROOF = 28, FRIEZE = 10, EAVE = 10, PEAK = 6;
/** The whole front's width, from eave to eave. */
export const FRONT = RW + 2 * (PIL + EAVE);
/** The easel's ledge and the top of the canvas on it, above the floor. */
export const EASEL = { ledge: 16, top: 55 };
/** The doorway to the stairs at the right end of each storey, where visitors climb out of sight. */
export const DOORWAY = { x0: 300, x1: 316, h: 46 };

export const STONE = ['#e2d3b2', '#d5c39c', '#ecdfc3', '#cbb78f', '#dccaa5'] as const;
/** The frame round a doorway: walnut, like the doors and the wainscot, so it reads as one with them (no cream border). */
const FRAME = ['#4a3122', '#3c281b', '#57392a', '#40291c'] as const;
export const INK = '#4a3a22';
const GILT = ['#b8862b', '#e0b34a', '#f0d27a', '#a8792a', '#c99a2e'] as const;
const OAK = ['#7a4c2e', '#6b4127', '#8a5a36', '#74482a'] as const;
const WALNUT = ['#5a3620', '#4a2c1a', '#6b4127'] as const;
/** Each room's wall. Collection rooms take the tones in turn. */
const WALLS = {
  hall: ['#8e3d31', '#80352b', '#9c4a3b', '#702c25'],
  studio: ['#a9773f', '#9b6b38', '#b98a50', '#8c5f31'],
  salon: ['#3f6a52', '#375f49', '#4a775c', '#30543f'],
  lecture: ['#34466a', '#2e3e5e', '#3e527a', '#283654'],
  cellar: ['#3a302a', '#463a30', '#2e2620'],
  sheet: ['#c9bea6', '#bfb39a', '#d3c9b2', '#b5a98f'],
} as const;
const TONES = [
  ['#5e3348', '#53293f', '#6b3d54', '#47233a'], ['#3c5470', '#334963', '#46607e', '#2b3f56'], ['#5d6534', '#525a2c', '#6a733d', '#474e25'],
  ['#2f5f60', '#285354', '#376c6d', '#224849'], ['#8a4a55', '#7c3f4a', '#985663', '#6e3640'], ['#7a5a36', '#6c4e2e', '#886640', '#5e4428'],
] as const;

type Pt = [number, number];
type Cols = readonly string[];

/** How a storey of this height is seen: the back wall K times the cut, so the floor shows the same depth in every room. */
export function lens(H: number, phone: boolean) {
  const K = Math.max(phone ? 0.86 : 0.8, 1 - 20 / H), sc = (z: number) => K + (1 - K) * z;
  return { K, sc, x: (X: number, z: number) => RW / 2 + (X - RW / 2) * sc(z), y: (Y: number, z: number) => H / 2 + (H / 2 - Y) * sc(z) };
}

// ---- the painter's state while a canvas is painted: painting is synchronous, so one at a time
let g!: CanvasRenderingContext2D, b!: Brush, S = 1, H = 100, K = 0.8, OX = 0;
/** The storey being painted: how far it is done up, and the decor bought for it. */
let LVL = 1, DECO: readonly Thing[] = [];
const sc = (z: number) => K + (1 - K) * z;
/** A point in the room: X along the floor, Y above it, z from the back wall (0) to the cut (1). */
const P = (X: number, Y: number, z: number): Pt => { const s = sc(z); return [OX + RW / 2 + (X - RW / 2) * s, H / 2 + (H / 2 - Y) * s]; };
/** Pixels, as units: for lines that should be thin at any size. */
const px = (n: number) => n / Math.max(0.5, S);

function start(c: HTMLCanvasElement, w: number, h: number, scale: number, seed: number): void {
  S = scale;
  c.width = Math.max(1, Math.round(w * S)); c.height = Math.max(1, Math.round(h * S));
  g = c.getContext('2d')!;
  g.setTransform(S, 0, 0, S, 0, 0);
  g.clearRect(0, 0, w, h);
  b = new Brush(g, w, h, seed);
  b.minLine = px(0.7);
}

function path(pts: readonly Pt[]): void { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }
function clip(x: number, y: number, w: number, h: number, f: () => void): void { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); f(); g.restore(); }
/** A surface laid in with strokes running one way, every stroke a little different. */
function lay(x: number, y: number, w: number, h: number, cols: Cols, angle: number, len: number, width: number, alpha: number, dens = 1): void {
  clip(x, y, w, h, () => {
    g.fillStyle = cols[0]!; g.fillRect(x, y, w, h);
    for (let i = 0, n = ((w * h) / (len * width)) * 2.2 * dens; i < n; i++) b.stroke(b.rand(x - 3, x + w + 3), b.rand(y - 2, y + h + 2), angle + b.rand(-0.08, 0.08), len * b.rand(0.6, 1.3), width * b.rand(0.7, 1.2), b.pick(cols), alpha, b.rand(-0.7, 0.7), 5);
  });
}
const bbox = (pts: readonly Pt[]) => { const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; };
function layIn(pts: readonly Pt[], cols: Cols, angle: number, len: number, width: number, alpha: number, dens = 1): void { const r = bbox(pts); g.save(); path(pts); g.clip(); lay(r.x, r.y, r.w, r.h, cols, angle, len, width, alpha, dens); g.restore(); }
function fillIn(pts: readonly Pt[], style: string | CanvasGradient): void { path(pts); g.fillStyle = style; g.fill(); }
function wash(x: number, y: number, w: number, h: number, grad: CanvasGradient): void { g.save(); g.fillStyle = grad; g.fillRect(x, y, w, h); g.restore(); }
const hexA = (col: string, a: number) => col + Math.round(a * 255).toString(16).padStart(2, '0');
function glow(x: number, y: number, r: number, col: string, a: number): void { wash(x - r, y - r, r * 2, r * 2, b.radial(x, y, r, [[0, hexA(col, a)], [1, hexA(col, 0)]])); }
/** The grain of the canvas over what is painted inside a shape (overlay would tint the clear parts). */
function grain(pts: readonly Pt[], a = 0.06): void { g.save(); path(pts); g.clip(); b.grain(a, 0.8); g.restore(); }
function line(x0: number, y0: number, x1: number, y1: number, col: string, w: number): void { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
const seg = (a: Pt, c: Pt, col: string, w: number) => line(a[0], a[1], c[0], c[1], col, w);
const dark = (cols: Cols, t: number) => cols.map((c) => mix(c, '#000000', t));
const light = (cols: Cols, t: number) => cols.map((c) => mix(c, '#ffffff', t));
/** A soft shadow of a shape: drawn far off the canvas, its blurred shadow thrown back where it belongs (no canvas filters: Safari). */
function soft(pts: readonly Pt[], a: number, blur: number, dx = 0, dy = 0): void {
  const off = 5000;
  g.save(); g.shadowColor = `rgba(10,6,2,${a})`; g.shadowBlur = blur * S; g.shadowOffsetX = (off + dx) * S; g.shadowOffsetY = dy * S;
  path(pts.map(([x, y]) => [x - off, y] as Pt)); g.fillStyle = '#000'; g.fill(); g.restore();
}
const rect = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

/** The empty box: back wall, side walls, ceiling and floor, a wainscot all round. */
function shell(wall: Cols, floor: 'oak' | 'marble' | 'flags' | 'bare'): void {
  const back: Pt[] = [P(0, H, 0), P(RW, H, 0), P(RW, 0, 0), P(0, 0, 0)];
  const side = (X: number): Pt[] => [P(X, H, 1), P(X, H, 0), P(X, 0, 0), P(X, 0, 1)];
  const ceil: Pt[] = [P(0, H, 1), P(RW, H, 1), P(RW, H, 0), P(0, H, 0)];
  const flo: Pt[] = [P(0, 0, 0), P(RW, 0, 0), P(RW, 0, 1), P(0, 0, 1)];
  layIn(back, wall, Math.PI / 2 + 0.05, 20, 4.5, 0.35);
  for (const X of [0, RW]) layIn(side(X), dark(wall, 0.28), Math.PI / 2, 16, 4, 0.35);
  layIn(ceil, dark(wall, 0.55), 0, 13, 2.6, 0.5);
  if (floor === 'oak' || floor === 'bare') {
    layIn(flo, floor === 'bare' ? light(OAK, 0.25) : OAK, 0, 13, 1.3, 0.85);
    g.save(); path(flo); g.clip();
    for (let X = -20; X < RW + 20; X += 11) seg(P(X, 0, 0), P(X, 0, 1.2), '#2a160a44', px(1));
    g.restore();
  } else if (floor === 'marble') {
    fillIn(flo, '#e6dcc6');
    g.save(); path(flo); g.clip();
    for (let i = -2; i < RW / 18 + 2; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) fillIn([P(i * 18, 0, j / 3), P((i + 1) * 18, 0, j / 3), P((i + 1) * 18, 0, (j + 1) / 3), P(i * 18, 0, (j + 1) / 3)], '#3b3430');
    g.restore();
  } else {
    layIn(flo, ['#5a4c40', '#4e4238', '#62544a'], 0, 6, 2, 0.9);
    g.save(); path(flo); g.clip();
    for (let X = 0; X < RW; X += 14) seg(P(X, 0, 0), P(X, 0, 1.2), '#00000040', px(1));
    for (const z of [0.33, 0.66]) seg(P(0, 0, z), P(RW, 0, z), '#00000040', px(1));
    g.restore();
  }
  if (floor !== 'flags') {
    // a wainscot on all three walls, panelled on the back wall, and a picture rail under the ceiling
    const wy = WAINSCOT;
    layIn([P(0, wy, 0), P(RW, wy, 0), P(RW, 0, 0), P(0, 0, 0)], ['#4a2c1a', '#56341f', '#3f2616', '#62402a'], 0, 16, 2, 0.6);
    for (const X of [0, RW]) layIn([P(X, wy, 1), P(X, wy, 0), P(X, 0, 0), P(X, 0, 1)], ['#3a2214', '#2e1a0e'], 0, 13, 2, 0.8);
    const n = Math.round(RW / 32);
    for (let k = 0; k < n; k++) {
      const [ax, ay] = P((k * RW) / n + 2.4, wy - 2.8, 0), [cx, cy] = P(((k + 1) * RW) / n - 2.4, 4, 0);
      g.strokeStyle = '#00000055'; g.lineWidth = px(2); g.strokeRect(ax, ay, cx - ax, cy - ay);
      g.strokeStyle = '#ffe2b026'; g.lineWidth = px(1); g.strokeRect(ax + px(1.5), ay + px(1.5), cx - ax, cy - ay);
    }
    seg(P(0, wy, 0), P(RW, wy, 0), '#2a1a0e', px(3));
    for (const X of [0, RW]) seg(P(X, wy, 0), P(X, wy, 1), '#2a1a0e', px(3));
    seg(P(0, H - 6, 0), P(RW, H - 6, 0), '#00000044', px(2));
    for (const X of [0, RW]) seg(P(X, H - 6, 0), P(X, H - 6, 1), '#00000044', px(2));
  }
  // the corners where walls meet, a little darker
  for (const X of [0, RW]) { seg(P(X, H, 0), P(X, 0, 0), '#00000055', px(2)); seg(P(X, 0, 0), P(X, 0, 1), '#00000066', px(2)); seg(P(X, H, 0), P(X, H, 1), '#00000044', px(2)); }
  seg(P(0, 0, 0), P(RW, 0, 0), '#00000066', px(2)); seg(P(0, H, 0), P(RW, H, 0), '#00000044', px(2));
  if (floor !== 'flags') doneUp(wall);
  for (const t of DECO) if (t.decor === 'hall-rug' || t.decor === 'salon-rug') rug(t);
}

/** A room done up: wallpaper and wall lights at level 2, a gilt cornice and rail at level 3. */
function doneUp(wall: Cols): void {
  if (LVL < 2) return;
  const wy = WAINSCOT, top = H - 6, [ax, ay] = P(0, top, 0), [cx, cy] = P(RW, wy, 0);
  // wallpaper: a lattice of small flowers a shade lighter than the wall, and fine stripes
  g.save(); g.beginPath(); g.rect(ax, ay, cx - ax, cy - ay); g.clip();
  const step = 9 * K, pale = mix(wall[0]!, '#f6e3b8', 0.32);
  g.globalAlpha = 0.16;
  for (let x = ax; x < cx; x += step * 2) { g.fillStyle = pale; g.fillRect(x, ay, px(1.2), cy - ay); }
  g.globalAlpha = 0.42;
  for (let r = 0, y = ay + step / 2; y < cy; r++, y += step) for (let x = ax + (r % 2) * step + step / 2; x < cx; x += step * 2) {
    b.dot(x, y, 1.1 * K, pale, 0.8); for (let k = 0; k < 4; k++) b.dot(x + Math.cos(k * Math.PI / 2) * 1.7 * K, y + Math.sin(k * Math.PI / 2) * 1.7 * K, 0.6 * K, pale, 0.7);
  }
  g.globalAlpha = 1; g.restore();
  if (LVL >= 3) {
    // a gilt cornice under the ceiling, its dentils, and a gilt rail on the wainscot
    layIn([P(0, H, 0), P(RW, H, 0), P(RW, top, 0), P(0, top, 0)], GILT, 0, 6, 1, 0.9);
    for (let X = 2; X < RW; X += 5) { const [dx, dy] = P(X, top + 1.6, 0); g.fillStyle = '#5a3c0d88'; g.fillRect(dx, dy, 1.6 * K, 1.4 * K); }
    for (const X of [0, RW]) layIn([P(X, H, 1), P(X, H, 0), P(X, top, 0), P(X, top, 1)], dark(GILT, 0.3), 0, 6, 1, 0.9);
    seg(P(0, top, 0), P(RW, top, 0), '#5a3c0d', px(1.5));
    seg(P(0, wy, 0), P(RW, wy, 0), '#e0b34a', px(2.2)); for (const X of [0, RW]) seg(P(X, wy, 0), P(X, wy, 1), '#c99a2e', px(2.2));
  }
}
/** Two brass wall lights either side, lit (level 2 and up). */
function sconces(xs: readonly number[] = [44, 276], Y = 82): void {
  if (LVL < 2) return;
  for (const X of xs) {
    const [x, y] = P(X, Y, 0), m = sc(0);
    glow(x, y - 2 * m, 18 * m, '#ffd890', LVL >= 3 ? 0.5 : 0.38);
    g.fillStyle = '#8a6420'; g.fillRect(x - 0.6 * m, y, 1.2 * m, 5 * m); g.beginPath(); g.ellipse(x, y + 5 * m, 2.6 * m, 0.9 * m, 0, 0, TAU); g.fill();
    for (const k of [-1.6, 1.6]) { line(x + k * m, y + 1 * m, x + k * m, y - 3 * m, '#efe7d3', 0.9 * m); b.dot(x + k * m, y - 4 * m, 0.8 * m, '#fff4d0'); }
  }
}
/** A rug on the floor: a long one with a border, or a round one. */
function rug(t: Thing): void {
  const z = t.z ?? 0.7, round = t.decor === 'salon-rug', half = t.w / 2;
  if (round) {
    const [cx, cy] = P(t.x, 0, z), [ex] = P(t.x + half, 0, z), [, fy] = P(t.x, 0, z + 0.14), rx = ex - cx, ry = Math.abs(fy - cy);
    for (const [k, c] of [[1, '#2d3f7a'], [0.86, '#c99a2e'], [0.78, '#3a5a7e'], [0.4, '#b3261e'], [0.3, '#c99a2e']] as const) { g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy, rx * k, ry * k, 0, 0, TAU); g.fill(); }
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; b.dot(cx + Math.cos(a) * rx * 0.6, cy + Math.sin(a) * ry * 0.6, 0.7, '#e8d8a8', 0.8); }
    return;
  }
  const q: Pt[] = [P(t.x - half, 0, z - 0.12), P(t.x + half, 0, z - 0.12), P(t.x + half, 0, z + 0.12), P(t.x - half, 0, z + 0.12)];
  soft(q, 0.3, 0.8); layIn(q, ['#8a241e', '#9a2f26', '#7a1e18'], 0, 8, 1.2, 1);
  const inner = (k: number): Pt[] => [P(t.x - half + k, 0, z - 0.12 + k / 60), P(t.x + half - k, 0, z - 0.12 + k / 60), P(t.x + half - k, 0, z + 0.12 - k / 60), P(t.x - half + k, 0, z + 0.12 - k / 60)];
  path(inner(3)); g.strokeStyle = '#e0b34a'; g.lineWidth = px(1.6); g.stroke();
  path(inner(5)); g.strokeStyle = '#2d3f7a'; g.lineWidth = px(1.2); g.stroke();
  for (let X = t.x - half + 12; X < t.x + half - 8; X += 14) { const [mx, my] = P(X, 0, z); g.fillStyle = '#e0b34a'; g.beginPath(); g.moveTo(mx, my - 1.2); g.lineTo(mx + 2.4, my); g.lineTo(mx, my + 1.2); g.lineTo(mx - 2.4, my); g.closePath(); g.fill(); }
  for (const X of [t.x - half, t.x + half]) for (let k = 0; k < 6; k++) { const [fx, fy] = P(X, 0, z - 0.1 + k * 0.04); line(fx, fy, fx + (X < t.x ? -1.6 : 1.6), fy, '#e8d8b0', px(0.8)); }
}
/** A pot of terracotta, standing on the floor at X, w wide and h high. */
function pot(X: number, z: number, w: number, h: number): Pt {
  floorShadow(X - w / 2, X + w / 2, z - 0.04, z + 0.04, 0.35);
  block(X - w / 2, X + w / 2, z - 0.03, z + 0.03, 0, h, ['#a8583a', '#b86a48', '#94482e']);
  block(X - w / 2 - 0.8, X + w / 2 + 0.8, z - 0.035, z + 0.035, h - 1.4, h, ['#8a4428', '#9a5232']);
  return P(X, h, z);
}
/** The decor bought for the room, painted in from the back to the front. */
function furnish(): void {
  for (const t of [...DECO].sort((a, c) => (a.z ?? 0) - (c.z ?? 0))) {
    const z = t.z ?? 0, m = sc(z), X = t.x;
    switch (t.decor) {
      case 'hall-bust': case 'studio-cast': {
        // a plaster or marble head on a plinth
        floorShadow(X - 5, X + 5, z - 0.05, z + 0.05, 0.35);
        const ph = (t.y1 - t.y0) - 13, stone = t.decor === 'hall-bust' ? ['#e8e2d6', '#d8d0c0', '#f2ece0'] : ['#ece6da', '#e0d8c8', '#f6f0e4'];
        block(X - 5, X + 5, z - 0.05, z + 0.05, 0, ph, t.decor === 'hall-bust' ? ['#3b3430', '#4a423c', '#2e2824'] : WALNUT);
        block(X - 6, X + 6, z - 0.055, z + 0.055, ph - 1.2, ph, stone);
        const [bx, by] = P(X, ph, z);
        g.fillStyle = stone[1]!; g.beginPath(); g.ellipse(bx, by - 2.5 * m, 5.6 * m, 3 * m, 0, Math.PI, 0); g.fill();
        g.fillStyle = stone[0]!; g.fillRect(bx - 1.6 * m, by - 6.5 * m, 3.2 * m, 2.5 * m);
        b.dot(bx, by - 9.5 * m, 3.4 * m, stone[2]!); b.dot(bx - 0.9 * m, by - 10.6 * m, 3 * m, stone[1]!, 0.6);
        b.stroke(bx + 1.8 * m, by - 9 * m, Math.PI / 2, 4 * m, 1.2 * m, '#00000022', 1, 0, 2);
        break;
      }
      case 'hall-palm': case 'salon-palm': {
        const [px0, py0] = pot(X, z, 8, 9);
        for (let k = 0; k < 9; k++) {
          const a = -Math.PI / 2 + (k - 4) * 0.36, len = ((t.y1 - t.y0) - 9) * m * b.rand(0.7, 1);
          const ex = px0 + Math.cos(a) * len, ey = py0 + Math.sin(a) * len * 0.9;
          g.strokeStyle = '#3a5a2a'; g.lineWidth = px(1.2); g.beginPath(); g.moveTo(px0, py0); g.quadraticCurveTo((px0 + ex) / 2, Math.min(py0, ey) - 6 * m, ex, ey + 4 * m); g.stroke();
          for (let j = 1; j < 9; j++) { const u = j / 9, qx = px0 + (ex - px0) * u, qy = py0 + (ey + 4 * m - py0) * u - Math.sin(u * Math.PI) * 6 * m; b.stroke(qx, qy, a + Math.PI / 2 * (j % 2 ? 1 : -1) * 0.6 + 0.6, 4.5 * m, 1 * m, b.pick(['#3f6a32', '#4f7a3a', '#2f5a28']), 1, 0, 1); }
        }
        break;
      }
      case 'studio-plant': case 'lecture-plant': {
        const [px0, py0] = pot(X, z, 6, 7);
        for (let k = 0; k < 14; k++) { const a = -Math.PI / 2 + b.rand(-1.1, 1.1), r = b.rand(3, (t.y1 - t.y0) - 8) * m; b.dot(px0 + Math.cos(a) * r * 0.7, py0 + Math.sin(a) * r, b.rand(1.6, 2.6) * m, b.pick(['#3f6a32', '#5a8a3e', '#2f5a28', '#6a9a48']), 0.95); }
        break;
      }
      case 'studio-lamp': {
        floorShadow(X - 4, X + 4, z - 0.04, z + 0.04, 0.35);
        const [fx, fy] = P(X, 0, z), [tx, ty] = P(X, (t.y1 - t.y0) - 8, z);
        g.fillStyle = '#2a1a0e'; g.beginPath(); g.ellipse(fx, fy, 4 * m, 1 * m, 0, 0, TAU); g.fill();
        line(fx, fy, tx, ty, '#3a2a1a', 1 * m);
        glow(tx, ty + 4 * m, 30 * m, '#ffd890', 0.42);
        path([[tx - 3 * m, ty - 7 * m], [tx + 3 * m, ty - 7 * m], [tx + 6 * m, ty + 1 * m], [tx - 6 * m, ty + 1 * m]]); g.fillStyle = '#e8d0a0'; g.fill(); g.strokeStyle = '#8a6a42'; g.lineWidth = px(1); g.stroke();
        break;
      }
      case 'cellar-shelf': {
        const r = onWall(t);
        block(X - t.w / 2, X + t.w / 2, 0, 0.07, t.y0 - 1.2, t.y0, WALNUT);
        for (const [dx, col, hh] of [[-13, '#c99a2e', 9], [-7, '#5d7a8a', 12], [-1, '#8a3f4f', 8], [5, '#3f6a32', 11], [11, '#d8ccb0', 9]] as const) {
          const [jx, jy] = P(X + dx, t.y0, 0.04), w = 4.4 * sc(0.04), hgt = hh * sc(0.04) * 0.8;
          g.fillStyle = col; g.globalAlpha = 0.85; g.fillRect(jx - w / 2, jy - hgt, w, hgt); g.globalAlpha = 1;
          g.fillStyle = '#fff6e055'; g.fillRect(jx - w / 2 + 0.6, jy - hgt + 1, 0.8, hgt - 2);
          g.fillStyle = '#3a2a1a'; g.fillRect(jx - w / 2 - 0.3, jy - hgt - 1, w + 0.6, 1.2);
        }
        void r;
        break;
      }
      case 'cellar-clock': {
        const [cx, cy] = P(X, t.y0 + (t.y1 - t.y0) / 2, 0), r = t.w / 2 * sc(0);
        soft([[cx - r, cy - r], [cx + r, cy - r], [cx + r, cy + r], [cx - r, cy + r]], 0.4, 1.2, 0.8, 1);
        g.fillStyle = '#5a3620'; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
        g.fillStyle = '#efe7d3'; g.beginPath(); g.arc(cx, cy, r * 0.8, 0, TAU); g.fill();
        for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; b.dot(cx + Math.cos(a) * r * 0.66, cy + Math.sin(a) * r * 0.66, 0.35, '#3a2a1a'); }
        line(cx, cy, cx + r * 0.4, cy - r * 0.3, '#1c120a', px(1.4)); line(cx, cy, cx - r * 0.05, cy - r * 0.6, '#1c120a', px(1));
        break;
      }
      case 'cellar-stove': {
        floorShadow(X - t.w / 2, X + t.w / 2, z - 0.06, z + 0.08, 0.4);
        const st = block(X - t.w / 2, X + t.w / 2, z - 0.06, z + 0.08, 2, (t.y1 - t.y0), ['#2a2622', '#34302a', '#1e1a16']);
        for (const dx of [-t.w / 2 + 1.4, t.w / 2 - 2.8]) block(X + dx, X + dx + 1.4, z + 0.05, z + 0.07, 0, 2, ['#1a1612']);
        const [dx0, dy0] = st.front[0]!, [dx1, dy1] = st.front[2]!, dw = dx1 - dx0, dh = dy1 - dy0;
        g.fillStyle = '#ff9a3a'; g.fillRect(dx0 + dw * 0.3, dy0 + dh * 0.4, dw * 0.4, dh * 0.3);
        glow(dx0 + dw / 2, dy0 + dh * 0.55, 26, '#ff9a3a', 0.35);
        g.strokeStyle = '#8a6a42'; g.lineWidth = px(1); g.strokeRect(dx0 + dw * 0.3, dy0 + dh * 0.4, dw * 0.4, dh * 0.3);
        const [qx, qy] = P(X + 3, (t.y1 - t.y0), z), [, ry] = P(X + 3, H, z);
        g.fillStyle = '#2a2622'; g.fillRect(qx - 1.6 * m, ry, 3.2 * m, qy - ry);
        break;
      }
      case 'salon-rope': {
        const n = 6, x0 = X - t.w / 2, step = t.w / (n - 1);
        const tops: Pt[] = [];
        for (let k = 0; k < n; k++) { const px1 = x0 + k * step; floorShadow(px1 - 2, px1 + 2, z - 0.02, z + 0.02, 0.3); const [fx, fy] = P(px1, 0, z), [tx, ty] = P(px1, (t.y1 - t.y0), z); g.fillStyle = '#8a6420'; g.beginPath(); g.ellipse(fx, fy, 2.6 * m, 0.8 * m, 0, 0, TAU); g.fill(); line(fx, fy, tx, ty, '#c99a2e', 1.1 * m); b.dot(tx, ty, 1.2 * m, '#e0b34a'); tops.push([tx, ty]); }
        g.strokeStyle = '#8a1e18'; g.lineWidth = 1.2 * m;
        for (let k = 0; k < n - 1; k++) { const [ax, ay] = tops[k]!, [cx, cy] = tops[k + 1]!; g.beginPath(); g.moveTo(ax, ay + 0.6 * m); g.quadraticCurveTo((ax + cx) / 2, ay + 7 * m, cx, cy + 0.6 * m); g.stroke(); }
        break;
      }
      case 'lecture-board': {
        const r = onWall(t);
        soft(rect(r.x, r.y, r.w, r.h), 0.45, 1.5, 1, 1.5);
        lay(r.x, r.y, r.w, r.h, WALNUT, 0, 5, 1, 1);
        lay(r.x + 1.6, r.y + 1.6, r.w - 3.2, r.h - 3.2, ['#2a3a30', '#243228', '#30423a'], 0, 6, 2, 0.8);
        // chalk: a frame drawn, a few lines of writing, and a sketch of a vanishing point
        g.strokeStyle = '#efe7d3aa'; g.lineWidth = px(0.9);
        g.strokeRect(r.x + r.w * 0.08, r.y + r.h * 0.2, r.w * 0.34, r.h * 0.55);
        for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(r.x + r.w * 0.08, r.y + r.h * 0.2 + (k % 2) * r.h * 0.55); g.lineTo(r.x + r.w * 0.25, r.y + r.h * 0.47); g.stroke(); }
        for (let k = 0; k < 4; k++) line(r.x + r.w * 0.5, r.y + r.h * (0.25 + k * 0.15), r.x + r.w * (0.86 - (k % 2) * 0.12), r.y + r.h * (0.25 + k * 0.15), '#efe7d388', px(0.9));
        block(X - t.w / 2, X + t.w / 2, 0, 0.04, t.y0 - 1.2, t.y0, WALNUT);
        break;
      }
      case 'lecture-globe': {
        floorShadow(X - 5, X + 5, z - 0.04, z + 0.04, 0.35);
        const [fx, fy] = P(X, 0, z), [gx, gy] = P(X, (t.y1 - t.y0) - 7, z), r = 6.4 * m;
        for (const k of [-1, 0, 1]) line(fx + k * 4 * m, fy, gx, gy + r + 1 * m, '#5a3620', 1 * m);
        g.fillStyle = '#3a6a8a'; g.beginPath(); g.arc(gx, gy, r, 0, TAU); g.fill();
        for (let k = 0; k < 5; k++) b.dot(gx + b.rand(-r * 0.6, r * 0.6), gy + b.rand(-r * 0.6, r * 0.6), b.rand(1, 2.2) * m, b.pick(['#c9a25a', '#8aa05a', '#b8904a']), 0.9);
        g.fillStyle = '#ffffff30'; g.beginPath(); g.arc(gx - r * 0.3, gy - r * 0.3, r * 0.45, 0, TAU); g.fill();
        g.strokeStyle = '#c99a2e'; g.lineWidth = 0.9 * m; g.beginPath(); g.ellipse(gx, gy, r * 1.15, r * 1.15, 0.4, -Math.PI * 0.9, Math.PI * 0.1); g.stroke();
        break;
      }
    }
  }
}
/** Light falls off toward the ceiling and the cut. */
function falloff(): void {
  wash(OX, 0, RW, H, b.linear(0, 0, 0, H, [[0, 'rgba(14,8,4,0.4)'], [0.25, 'rgba(14,8,4,0)'], [0.9, 'rgba(14,8,4,0)'], [1, 'rgba(14,8,4,0.25)']]));
}

/** A box standing in the room: the side that faces the middle, the top if the eye is above it, then the front. */
function block(X0: number, X1: number, z0: number, z1: number, Y0: number, Y1: number, cols: Cols) {
  const top: Pt[] = [P(X0, Y1, z0), P(X1, Y1, z0), P(X1, Y1, z1), P(X0, Y1, z1)];
  const front: Pt[] = [P(X0, Y1, z1), P(X1, Y1, z1), P(X1, Y0, z1), P(X0, Y0, z1)];
  const sx = X1 < RW / 2 ? X1 : X0 > RW / 2 ? X0 : null;
  g.strokeStyle = '#1c120a'; g.lineWidth = px(1);
  if (sx !== null) { const s: Pt[] = [P(sx, Y1, z0), P(sx, Y1, z1), P(sx, Y0, z1), P(sx, Y0, z0)]; layIn(s, dark(cols, 0.35), 0, 4.5, 1, 1); path(s); g.stroke(); }
  if (Y1 < H / 2) { layIn(top, light(cols, 0.12), 0, 5, 1, 1); path(top); g.stroke(); }
  if (Y0 > H / 2) fillIn([P(X0, Y0, z0), P(X1, Y0, z0), P(X1, Y0, z1), P(X0, Y0, z1)], mix(cols[0]!, '#000000', 0.5));
  layIn(front, cols, 0, 6.5, 1, 1); path(front); g.stroke();
  return { top, front };
}
/** The soft dark a thing leaves on the floor under it. */
function floorShadow(X0: number, X1: number, z0: number, z1: number, a = 0.35): void {
  soft([P(X0 - 2, 0, z0 - 0.04), P(X1 + 2, 0, z0 - 0.04), P(X1 + 3, 0, z1 + 0.04), P(X0 - 1, 0, z1 + 0.04)], a, 1.2);
}
/** A brass picture light on an arm over a painting on the back wall, and the warm cone it throws down the wall. */
function pictureLight(t: Thing): void {
  const [cx, top] = P(t.x, t.y1, 0), w = t.w * sc(0), barY = top - 2 * K - 5.6 * K * 0.5, floorY = P(0, 0, 0)[1];
  g.save(); g.beginPath(); g.rect(OX, 0, RW, H); g.clip();
  g.beginPath(); g.moveTo(cx - w * 0.22, barY); g.lineTo(cx + w * 0.22, barY); g.lineTo(cx + w * 0.75, floorY); g.lineTo(cx - w * 0.75, floorY); g.closePath(); g.clip();
  g.fillStyle = b.linear(0, barY, 0, floorY, [[0, 'rgba(255,226,160,0.32)'], [1, 'rgba(255,226,160,0)']]); g.fillRect(OX, 0, RW, H);
  g.restore();
  g.fillStyle = '#6b4a14'; g.fillRect(cx - px(1), barY, px(2), top - barY);
  g.fillStyle = '#c99a3e'; g.beginPath(); g.roundRect(cx - w * 0.22, barY - 1, w * 0.44, 1.7, 0.8); g.fill();
  g.fillStyle = '#fff1c066'; g.fillRect(cx - w * 0.2, barY - 0.7, w * 0.4, px(1));
}
/** A thing's box on the back wall, as painted. */
function onWall(t: Thing): { x: number; y: number; w: number; h: number } {
  const [x0, y0] = P(t.x - t.w / 2, t.y1, 0), [x1, y1] = P(t.x + t.w / 2, t.y0, 0);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
/** The doorway at the right end where the stairs go up and down, out of sight. */
function doorway(): void {
  const { x0, x1, h } = DOORWAY, [ax, ay] = P(x0, h, 0), [cx, cy] = P(x1, 0, 0), w = cx - ax, r = w / 2;
  const arch = () => { g.beginPath(); g.moveTo(ax, cy); g.lineTo(ax, ay + r); g.arc(ax + r, ay + r, r, Math.PI, 0); g.lineTo(cx, cy); g.closePath(); };
  g.save(); g.translate(ax + r, cy); g.scale(1.16, 1.04); g.translate(-ax - r, -cy); arch(); g.clip(); lay(ax - 6, ay - 4, w + 12, cy - ay + 4, FRAME, Math.PI / 2, 6, 1.4, 0.9); g.restore();
  g.save(); arch(); g.clip(); g.fillStyle = '#1c1612'; g.fillRect(ax, ay, w, cy - ay);
  // the first steps going up into the dark
  for (let k = 0; k < 7; k++) { const y = cy - (k + 1) * 3.2 * K; g.fillStyle = mix('#6b5a48', '#1c1612', k / 7); g.fillRect(ax, y, w, 1.2 * K); }
  wash(ax, ay, w, cy - ay, b.linear(ax, 0, cx, 0, [[0, 'rgba(0,0,0,0.5)'], [1, 'rgba(0,0,0,0)']]));
  g.restore();
  g.strokeStyle = INK; g.lineWidth = px(1.5); arch(); g.stroke();
}
/** A window in the back wall from Y0 to Y1, the look's painting outside it, a sill under it and its light across the floor. */
function windowPane(WX: number, ww: number, Y0: number, Y1: number, sky: HTMLCanvasElement | null, from: number): void {
  const m0 = sc(0), [wx, wy] = P(WX - ww / 2, Y1, 0), [wx1, wy1] = P(WX + ww / 2, Y0, 0), wW = wx1 - wx, wH = wy1 - wy;
  g.save(); g.beginPath(); g.rect(wx, wy, wW, wH); g.clip();
  if (sky) g.drawImage(sky, sky.width * from, 0, sky.width * 0.25, sky.height * 0.38, wx, wy, wW, wH); else { g.fillStyle = '#7d9fd4'; g.fillRect(wx, wy, wW, wH); }
  g.restore();
  wash(wx, wy, wW, wH, b.linear(wx, wy, wx + wW, wy + wH, [[0, 'rgba(255,255,255,0.18)'], [0.5, 'rgba(255,255,255,0)']]));
  fillIn([P(WX - ww / 2, 0, 0), P(WX + ww / 2, 0, 0), P(WX + ww / 2 - 18, 0, 0.95), P(WX - ww / 2 - 32, 0, 0.95)], 'rgba(255,236,190,0.14)');
  // a walnut frame and sill, like the doors: no pale border (DESIGN-RULES)
  const frameC = '#5a3620', fw = 2 * m0;
  g.strokeStyle = '#2a1a0e'; g.lineWidth = fw + px(3); g.strokeRect(wx, wy, wW, wH);
  g.strokeStyle = frameC; g.lineWidth = fw; g.strokeRect(wx, wy, wW, wH);
  g.lineWidth = fw * 0.5; g.beginPath(); g.moveTo(wx + wW / 2, wy); g.lineTo(wx + wW / 2, wy + wH);
  for (const f of [0.34, 0.67]) { g.moveTo(wx, wy + wH * f); g.lineTo(wx + wW, wy + wH * f); }
  g.stroke();
  block(WX - ww / 2 - 3, WX + ww / 2 + 3, 0, 0.05, Y0 - 1.6, Y0, [frameC, '#4a2c1a']);
}
/** Three studies on paper pinned to the wall around X, the lowest at Y: a few strokes each, a pin at the top. */
function studies(X: number, Y: number): void {
  for (const [dx, dy, w, h, a] of [[-16, 6, 13, 17, -0.05], [0, 10, 12, 15, 0.04], [15, 4, 14, 18, -0.02]] as const) {
    const [cx, cy] = P(X + dx, Y + dy + h / 2, 0), m = sc(0);
    g.save(); g.translate(cx, cy); g.rotate(a);
    const W = w * m, Hh = h * m;
    g.save(); g.shadowColor = 'rgba(10,6,2,0.35)'; g.shadowBlur = 1.2 * S; g.shadowOffsetX = 0.6 * S; g.shadowOffsetY = 0.9 * S;
    g.fillStyle = '#efe7d3'; g.fillRect(-W / 2, -Hh / 2, W, Hh); g.restore();
    for (let k = 0; k < 4; k++) line(-W * 0.3 + b.rand(-1, 1), -Hh * 0.25 + k * Hh * 0.15, W * 0.25 + b.rand(-1, 1), -Hh * 0.2 + k * Hh * 0.16, '#5a4632aa', px(0.9));
    b.dot(0, -Hh / 2 + 1, 0.6, '#b3261e');
    g.restore();
  }
}
const legTo = (a: Pt, c: Pt, w: number, col: string) => b.stroke((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, Math.atan2(c[1] - a[1], c[0] - a[0]), Math.hypot(c[0] - a[0], c[1] - a[1]), w, col, 1, 0, 3);

// ---- the rooms
function hall(things: readonly Thing[], sky: HTMLCanvasElement | null): void {
  shell(WALLS.hall, 'marble');
  doorway();
  const m0 = sc(0);
  for (const t of things) {
    if (t.kind === 'door') {
      const dw = t.w * m0 * 0.82, dh = t.y1 * m0, [dcx, base] = P(t.x, 0, 0), dx = dcx - dw / 2;
      const door = () => { g.beginPath(); g.moveTo(dx, base); g.lineTo(dx, base - dh + dw / 2); g.arc(dx + dw / 2, base - dh + dw / 2, dw / 2, Math.PI, 0); g.lineTo(dx + dw, base); g.closePath(); };
      g.save(); g.translate(dx + dw / 2, base); g.scale(1.14, 1.05); g.translate(-dx - dw / 2, -base); door(); g.clip(); lay(dx - 7, base - dh - 7, dw + 14, dh + 7, FRAME, Math.PI / 2, 6.5, 1.3, 0.9); g.restore();
      g.save(); door(); g.clip(); lay(dx, base - dh, dw, dh, ['#3a2416', '#4a2c1a', '#2e1c10'], Math.PI / 2, 10, 1.6, 0.9);
      g.beginPath(); g.arc(dx + dw / 2, base - dh + dw / 2, dw / 2 - 3 * m0, Math.PI, 0); g.closePath(); g.clip();
      if (sky) g.drawImage(sky, sky.width * 0.2, sky.height * 0.1, sky.width * 0.2, sky.height * 0.1, dx, base - dh, dw, dw / 2);
      else { g.fillStyle = '#7d9fd4'; g.fillRect(dx, base - dh, dw, dw / 2); }
      g.restore();
      g.strokeStyle = INK; g.lineWidth = px(2); door(); g.stroke();
      line(dx + dw / 2, base - dh + dw / 2, dx + dw / 2, base, '#00000066', px(2));
      b.dot(dx + dw * 0.42, base - 22 * m0, 1 * m0, '#e0b34a'); b.dot(dx + dw * 0.58, base - 22 * m0, 1 * m0, '#e0b34a');
    } else if (t.kind === 'coat') {
      const z = t.z ?? 0.3, m = sc(z), [x, y] = P(t.x, 0, z), top = y - t.y1 * m;
      soft([[x - 6 * m, y - 1], [x + 6 * m, y - 1], [x + 6 * m, y + 1], [x - 6 * m, y + 1]], 0.4, 1.2);
      for (const a of [-0.5, 0.5]) b.stroke(x + a * 6 * m, y - 1.2 * m, a * 0.5, 9 * m, 1.2 * m, '#3a2214', 1, 0, 2);
      b.stroke(x, (y + top) / 2, Math.PI / 2, y - top, 1.6 * m, '#5a3620', 1, 0, 3);
      b.dot(x, top, 1.4 * m, '#c99a2e');
      for (const s of [-1, 1]) b.stroke(x + s * 2.4 * m, top + 3 * m, Math.PI / 2 - s * 0.9, 5 * m, 0.8 * m, '#2a1a0e', 1, 0, 2);
      // a coat on one hook, a hat on the other
      const cy = top + 4 * m;
      path([[x - 2 * m, cy], [x - 0.5 * m, cy], [x - 1 * m, cy + 20 * m], [x - 9 * m, cy + 21 * m], [x - 7 * m, cy + 3 * m]]); g.fillStyle = '#2f4a6a'; g.fill();
      for (let k = 0; k < 6; k++) b.stroke(x - 5 * m + b.rand(-2, 2) * m, cy + b.rand(4, 18) * m, Math.PI / 2 + 0.1, 6 * m, 1 * m, mix('#2f4a6a', k % 2 ? '#ffffff' : '#000000', 0.18), 0.7, 0, 2);
      g.fillStyle = '#6e1f1c'; g.beginPath(); g.ellipse(x + 4.5 * m, top + 4.5 * m, 4 * m, 1 * m, 0, 0, TAU); g.fill(); g.fillRect(x + 2.2 * m, top + 1 * m, 4.6 * m, 3.6 * m);
    } else if (t.kind === 'notice') {
      const r = onWall(t);
      soft(rect(r.x, r.y, r.w, r.h), 0.45, 1.5, 1.2, 1.6);
      lay(r.x, r.y, r.w, r.h, WALNUT, 0, 5, 1, 1);
      lay(r.x + 1.2, r.y + 1.2, r.w - 2.4, r.h - 2.4, ['#b88a52', '#a67a46', '#c89a62'], 0.6, 2, 0.8, 0.9, 2);
      for (const [fx, fy, fw, fh, a, pin] of [[0.12, 0.14, 0.42, 0.48, -0.06, '#b3261e'], [0.5, 0.22, 0.38, 0.36, 0.05, '#1f3f8f'], [0.2, 0.6, 0.6, 0.28, 0.02, '#e0b22a']] as const) {
        g.save(); g.translate(r.x + r.w * (fx + fw / 2), r.y + r.h * (fy + fh / 2)); g.rotate(a);
        g.fillStyle = '#f1ece0'; g.fillRect(-r.w * fw / 2, -r.h * fh / 2, r.w * fw, r.h * fh);
        for (let k = 1; k < 4; k++) line(-r.w * fw / 2 + 0.8, -r.h * fh / 2 + k * r.h * fh / 4.5, r.w * fw / 2 - 0.8, -r.h * fh / 2 + k * r.h * fh / 4.5, '#8a7a5a88', px(0.8));
        b.dot(0, -r.h * fh / 2 + 0.8, 0.7, pin);
        g.restore();
      }
    } else if (t.kind === 'mailbox') {
      const z = t.z ?? 0.2;
      floorShadow(t.x - 4, t.x + 4, z - 0.02, z + 0.06, 0.4);
      block(t.x - 1.6, t.x + 1.6, z, z + 0.03, 0, 13, ['#2a1a0e', '#3a2214']);
      block(t.x - t.w / 2, t.x + t.w / 2, z - 0.02, z + 0.07, 13, t.y1 - 1.5, ['#8a241e', '#9a2f26', '#7a1e18']);
      block(t.x - t.w / 2 - 0.8, t.x + t.w / 2 + 0.8, z - 0.03, z + 0.08, t.y1 - 1.5, t.y1, ['#5e1a16', '#6e1f1c']);
      const [sx, sy] = P(t.x, t.y1 - 5, z + 0.07), m = sc(z);
      g.fillStyle = '#1c120a'; g.fillRect(sx - 3.5 * m, sy, 7 * m, 1 * m); g.fillStyle = '#e0b34a'; g.fillRect(sx - 3.8 * m, sy - 0.4 * m, 7.6 * m, 0.4 * m);
    } else if (t.kind === 'bell') {
      // the Open/Closed sign hangs on a cord from a nail; the sign itself is a button
      const [x, top] = P(t.x, t.y1 + 4, 0), [, edge] = P(t.x, t.y1 - 3, 0), m = sc(0), half = t.w * m * 0.34;
      line(x, top, x - half, edge, '#2a1a0e', 0.6 * m); line(x, top, x + half, edge, '#2a1a0e', 0.6 * m);
      b.dot(x, top, 0.9 * m, '#8a6a42');
    } else if (t.kind === 'calendar') {
      const r = onWall(t);
      soft(rect(r.x, r.y, r.w, r.h), 0.45, 1.2, 0.8, 1.2);
      g.fillStyle = '#f1ece0'; g.fillRect(r.x, r.y, r.w, r.h);
      lay(r.x, r.y, r.w, r.h * 0.24, ['#b3261e', '#a32019', '#c0342a'], 0, 4, 1, 1);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.fillRect(0, 0, 0, 0), b.dot(r.x + r.w * (0.2 + i * 0.2), r.y + r.h * (0.38 + j * 0.15), 0.5, i === 2 && j === 1 ? '#b3261e' : '#8a7a5a');
      g.strokeStyle = '#8a7a5a'; g.lineWidth = px(1); g.strokeRect(r.x, r.y, r.w, r.h);
      b.dot(r.x + r.w / 2, r.y - 1, 0.7, '#2a1a0e');
    } else if (t.kind === 'board') {
      const r = onWall(t);
      soft(rect(r.x, r.y, r.w, r.h), 0.5, 2, 1.5, 2);
      lay(r.x, r.y, r.w, r.h, WALNUT, 0, 6, 1.2, 1);
      g.fillStyle = '#2a1a0e'; g.fillRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
      g.strokeStyle = '#e0b34a88'; g.lineWidth = px(1); g.strokeRect(r.x + 0.6, r.y + 0.6, r.w - 1.2, r.h - 1.2);
    } else if (t.kind === 'desk') {
      const z0 = t.z ?? 0.32, z1 = z0 + 0.13;
      floorShadow(t.x - t.w / 2, t.x + t.w / 2, z0, z1, 0.4);
      const d = block(t.x - t.w / 2, t.x + t.w / 2, z0, z1, 0, t.y1 - 1.2, ['#5a3620', '#4a2c1a', '#6b4127']);
      const [ax, ay] = d.front[0]!, [cx, cy] = d.front[2]!, pw = (cx - ax - 4) / 3;
      for (let k = 0; k < 3; k++) { g.strokeStyle = '#00000044'; g.lineWidth = px(1.5); g.strokeRect(ax + 2 + k * pw + 1, ay + 2.2, pw - 2, cy - ay - 4.2); }
      block(t.x - t.w / 2 - 2, t.x + t.w / 2 + 2, z0 - 0.02, z1 + 0.02, t.y1 - 1.2, t.y1, ['#7a4c2e', '#8a5a36']);
      // a ledger, a pen and the catalogue cards on top
      const m = sc(z0 + 0.07), [lx, ly] = P(t.x - t.w * 0.25, t.y1, z0 + 0.07);
      g.fillStyle = '#efe7d3'; g.strokeStyle = '#8a7a5a'; g.lineWidth = px(0.8);
      g.fillRect(lx - 5 * m, ly - 0.8 * m, 10 * m, 1.2 * m); g.fillRect(lx - 3.6 * m, ly - 2 * m, 9 * m, 1.2 * m); b.dot(lx + 0.8 * m, ly - 1.4 * m, 0.9 * m, '#b3261e');
      const [kx, ky] = P(t.x + t.w * 0.25, t.y1, z0 + 0.07);
      block(t.x + t.w * 0.18, t.x + t.w * 0.34, z0 + 0.03, z0 + 0.1, t.y1, t.y1 + 4, ['#6b4127', '#5a3620']);
      for (let k = 0; k < 5; k++) g.fillStyle = '#f1ece0', g.fillRect(kx - 3 * m + k * 1.3 * m, ky - 5.2 * m, 0.7 * m, 1.6 * m);
    } else if (t.kind === 'painting') pictureLight(t);
  }
  // a chandelier hung from the ceiling on a short chain, by the front door, clear of the row of things on the wall
  const CX = 30, cz = 0.5, m = sc(cz), [tx, ty] = P(CX, H, cz), [lx, ly] = P(CX, 88, cz);
  line(tx, ty, lx, ly - 3 * m, '#2a1a0e', px(2));
  glow(lx, ly + 10 * m, H * 0.8, '#ffcf80', 0.16);
  g.strokeStyle = '#b8862b'; g.lineWidth = 0.9 * m; g.beginPath(); g.ellipse(lx, ly, 15 * m, 3.2 * m, 0, 0, Math.PI); g.stroke();
  for (const k of [-14, -4.8, 4.8, 14]) { const ky = ly + Math.sqrt(Math.max(0, 1 - (k / 15) ** 2)) * 3.2 * m; line(lx + k * m, ky, lx + k * m, ly - 3.2 * m, '#efe7d3', 0.9 * m); glow(lx + k * m, ly - 4.8 * m, 8 * m, '#ffd890', 0.6); b.dot(lx + k * m, ly - 4.8 * m, 0.8 * m, '#fff4d0'); }
  sconces([88, 136]);
}

function studio(things: readonly Thing[], sky: HTMLCanvasElement | null): void {
  shell(WALLS.studio, 'oak');
  doorway();
  sconces([120, 290]);
  // a tall window in the back wall, from the wainscot nearly to the rail, its light lying across the floor
  windowPane(180, 34, 22, 84, sky, 0.6);
  // a few studies pinned up over the workbench: the upper wall used, calmly
  studies(236, 62);
  // blank canvases stacked face to the wall in the far corner
  for (const [X, hh, w2, z] of [[14, 24, 18, 0.06], [17, 18, 14, 0.12]] as const) { floorShadow(X - w2 / 2, X + w2 / 2, z - 0.04, z + 0.02, 0.3); block(X - w2 / 2, X + w2 / 2, z - 0.03, z, 0, hh, ['#c9b48a', '#bfa87c']); }
  for (const t of things) {
    const z = t.z ?? 0, m = sc(z);
    if (t.kind === 'easel') {
      // two front legs and a back leg to the floor, a ledge, the canvas itself is a picture laid over by ui.ts
      floorShadow(t.x - 10, t.x + 10, z - 0.3, z + 0.06, 0.3);
      legTo(P(t.x, EASEL.top + 0.5, z - 0.02), P(t.x, 0, z - 0.32), 1.4 * m, '#8a5a32');
      legTo(P(t.x, EASEL.top + 2, z), P(t.x - 12, 0, z + 0.04), 1.6 * m, '#b07a44');
      legTo(P(t.x, EASEL.top + 2, z), P(t.x + 12, 0, z + 0.04), 1.6 * m, '#b07a44');
      block(t.x - t.w / 2 + 2, t.x + t.w / 2 - 2, z, z + 0.06, EASEL.ledge - 1.6, EASEL.ledge, ['#7a4c2e', '#8a5a32']);
      const [tx, ty] = P(t.x, EASEL.top + 2, z); g.fillStyle = '#7a4c2e'; g.fillRect(tx - 4 * m, ty, 8 * m, 1.2 * m);
    } else if (t.kind === 'ledger') {
      // a shelf on the wall, the campaign's ledger standing open on it
      const r = onWall(t);
      block(t.x - t.w / 2 - 2, t.x + t.w / 2 + 2, 0, 0.08, t.y0 - 2, t.y0, WALNUT);
      soft(rect(r.x, r.y, r.w, r.h), 0.45, 1.4, 1, 1.4);
      g.fillStyle = '#5a2418'; g.beginPath(); g.roundRect(r.x - 0.6, r.y + r.h * 0.04, r.w + 1.2, r.h * 0.98, 0.8); g.fill();
      for (const s of [0, 1]) {
        const x0 = r.x + (s ? r.w / 2 + 0.2 : 0.8), w = r.w / 2 - 1;
        path([[x0, r.y + (s ? 1.4 : 0.6)], [x0 + w, r.y + (s ? 0.6 : 1.4)], [x0 + w, r.y + r.h - 1], [x0, r.y + r.h - 1]]); g.fillStyle = s ? '#efe7d3' : '#e6dcc4'; g.fill();
        for (let k = 0; k < 6; k++) line(x0 + 1, r.y + 3.5 + k * (r.h - 6) / 6, x0 + w - 1, r.y + 3.5 + k * (r.h - 6) / 6, '#8a7a5a77', px(0.8));
      }
      line(r.x + r.w / 2, r.y + 1, r.x + r.w / 2, r.y + r.h - 1, '#5a3c1e', px(1.2));
      b.stroke(r.x + r.w / 2 + 1.5, r.y + r.h - 1, Math.PI / 2, 5, 0.8, '#b3261e', 1, 0, 2);
    } else if (t.kind === 'stand') {
      // a sketching stand: three legs and a board tipped toward the eye, a drawing begun on it
      floorShadow(t.x - 7, t.x + 7, z - 0.1, z + 0.05, 0.3);
      legTo(P(t.x, 30, z), P(t.x - 7, 0, z + 0.04), 1 * m, '#8a5a32');
      legTo(P(t.x, 30, z), P(t.x + 7, 0, z + 0.04), 1 * m, '#8a5a32');
      legTo(P(t.x, 30, z - 0.02), P(t.x, 0, z - 0.14), 0.9 * m, '#6b4127');
      const q: Pt[] = [P(t.x - t.w / 2, t.y1, z - 0.04), P(t.x + t.w / 2, t.y1, z - 0.04), P(t.x + t.w / 2 + 1, 27, z + 0.02), P(t.x - t.w / 2 - 1, 27, z + 0.02)];
      soft(q, 0.4, 1, 0.8, 1); fillIn(q, '#7a4c2e');
      const [a0, a1, a2, a3] = q as [Pt, Pt, Pt, Pt], inset = (u: number, v: number): Pt => [a0[0] + (a1[0] - a0[0]) * u + (a3[0] - a0[0]) * v, a0[1] + (a3[1] - a0[1]) * v + (a1[1] - a0[1]) * u];
      void a2;
      fillIn([inset(0.08, 0.1), inset(0.92, 0.1), inset(0.92, 0.9), inset(0.08, 0.9)], '#f1ece0');
      for (let k = 0; k < 6; k++) { const p0 = inset(b.rand(0.2, 0.5), b.rand(0.25, 0.75)), p1 = inset(b.rand(0.45, 0.85), b.rand(0.25, 0.75)); line(p0[0], p0[1], p1[0], p1[1], '#3a2a1888', px(1)); }
    } else if (t.kind === 'workbench') {
      // the workbench for one painting made your own way: a vice, a palette, a jar of brushes, a stretched canvas
      const z0 = z, z1 = z + 0.22, top = t.y1;
      floorShadow(t.x - t.w / 2, t.x + t.w / 2, z0, z1, 0.4);
      for (const lx of [t.x - t.w / 2 + 1, t.x + t.w / 2 - 2.6]) for (const lz of [z0 + 0.01, z1 - 0.03]) block(lx, lx + 1.6, lz, lz + 0.02, 0, top - 1.6, ['#33200f']);
      block(t.x - t.w / 2, t.x + t.w / 2, z0, z1, top - 1.6, top, ['#6b4127', '#7a4c2e']);
      block(t.x - t.w / 2 + 2, t.x + t.w / 2 - 2, z0 + 0.04, z1 - 0.04, 5, 6.4, ['#4a2c1a']);
      const mm = sc((z0 + z1) / 2), [px0, py0] = P(t.x - 8, top, (z0 + z1) / 2);
      g.fillStyle = '#c08a52'; g.beginPath(); g.ellipse(px0, py0, 6.4 * mm, 1.4 * mm, 0, 0, TAU); g.fill(); g.strokeStyle = '#5a3620'; g.lineWidth = px(1); g.stroke();
      ['#b3261e', '#1f3f8f', '#e0b22a', '#f1ece0', '#2f6b3a', '#b04f7c'].forEach((c, k) => b.dot(px0 - 4.4 * mm + k * 1.7 * mm, py0 - 0.2 * mm + (k % 2) * 0.6 * mm, 0.7 * mm, c));
      const [jx, jy] = P(t.x + 12, top, (z0 + z1) / 2);
      ['#b3261e', '#e0b22a', '#1f3f8f'].forEach((c, k) => { const a = -Math.PI / 2 + (k - 1) * 0.18; b.stroke(jx + Math.cos(a) * 3 * mm, jy - 2.8 * mm + Math.sin(a) * 3 * mm, a, 6.8 * mm, 0.8 * mm, '#6e1f1c', 1, 0, 1); b.dot(jx + Math.cos(a) * 6.4 * mm, jy - 2.8 * mm + Math.sin(a) * 6.4 * mm, 0.7 * mm, c); });
      g.fillStyle = '#5d7a8a'; g.fillRect(jx - 1.6 * mm, jy - 4 * mm, 3.2 * mm, 4 * mm); g.strokeStyle = '#1c120a'; g.strokeRect(jx - 1.6 * mm, jy - 4 * mm, 3.2 * mm, 4 * mm);
      block(t.x - t.w / 2 - 1, t.x - t.w / 2 + 5, z0 + 0.02, z0 + 0.12, top, top + 4, ['#3a3a3a', '#4a4a4a']);
    } else if (t.kind === 'stool') {
      floorShadow(t.x - 6, t.x + 6, z - 0.05, z + 0.08, 0.35);
      for (const [dx, dz] of [[-4.5, 0.04], [4.5, 0.04], [0, -0.06]] as const) legTo(P(t.x + dx * 0.4, t.y1 - 1, z), P(t.x + dx, 0, z + dz), 1 * m, '#5a3620');
      const [sx, sy] = P(t.x, t.y1, z);
      g.fillStyle = '#6b4127'; g.beginPath(); g.ellipse(sx, sy + 0.8 * m, 6.5 * m, 1.8 * m, 0, 0, TAU); g.fill();
      g.fillStyle = '#8a5a36'; g.beginPath(); g.ellipse(sx, sy, 6.5 * m, 1.6 * m, 0, 0, TAU); g.fill();
      g.strokeStyle = '#2a1a0e'; g.lineWidth = px(1); g.stroke();
    }
  }
}

function cellar(things: readonly Thing[]): void {
  g.fillStyle = '#2a221c'; g.fillRect(OX, 0, RW, H);
  shell(WALLS.cellar, 'flags');
  // brick courses on the back wall
  { const [ax, ay] = P(0, H, 0), [cx, cy] = P(RW, 0, 0), bw2 = 8.4 * sc(0), bh = 2.8 * sc(0);
    g.save(); g.beginPath(); g.rect(ax, ay, cx - ax, cy - ay); g.clip();
    g.strokeStyle = '#00000030'; g.lineWidth = px(1);
    for (let rr = 0; ay + rr * bh < cy; rr++) for (let c = -1; ax + c * bw2 < cx; c++) g.strokeRect(ax + c * bw2 + (rr % 2) * bw2 / 2, ay + rr * bh, bw2, bh);
    g.restore(); }
  // piers on the back wall carrying the vault, arches between them
  const n = 4;
  for (let k = 0; k <= n; k++) { const X = (k * RW) / n; layIn([P(X - 5, H, 0), P(X + 5, H, 0), P(X + 5, 0, 0), P(X - 5, 0, 0)], ['#6a5a48', '#5a4c3c', '#76644e'], Math.PI / 2, 3, 1, 1); }
  for (let k = 0; k < n; k++) {
    const X0 = (k * RW) / n + 5, X1 = ((k + 1) * RW) / n - 5;
    const [ax, ay] = P(X0, H * 0.55, 0), [cx] = P(X1, H * 0.55, 0), [, topY] = P(0, H - 1, 0);
    g.strokeStyle = '#6a5a48'; g.lineWidth = 4.4 * sc(0); g.beginPath(); g.ellipse((ax + cx) / 2, ay, (cx - ax) / 2, ay - topY, 0, Math.PI, 0); g.stroke();
  }
  if (LVL >= 2) {
    // lime-washed: the vault and the brick a good deal lighter
    g.save(); path([P(0, H, 0), P(RW, H, 0), P(RW, 0, 0), P(0, 0, 0)]); g.clip(); g.globalAlpha = 0.55; g.fillStyle = '#e9e0c8'; g.fillRect(OX - 20, -H, RW + 40, H * 3); g.globalAlpha = 0.18; lay(OX, 0, RW, H, ['#f4ecd8', '#ddd2b8', '#ece2ca'], Math.PI / 2, 14, 2, 0.4); g.globalAlpha = 1; g.restore();
  }
  if (LVL >= 3) {
    // a brick floor in rows, and a lantern on each pier
    g.save(); path([P(0, 0, 0), P(RW, 0, 0), P(RW, 0, 1), P(0, 0, 1)]); g.clip();
    for (let r = 0; r < 8; r++) for (let X = -10 + (r % 2) * 5; X < RW + 10; X += 10) fillIn([P(X + 0.4, 0, r / 8 + 0.01), P(X + 9.6, 0, r / 8 + 0.01), P(X + 9.6, 0, (r + 1) / 8 - 0.01), P(X + 0.4, 0, (r + 1) / 8 - 0.01)], b.pick(['#8a4a32', '#7a3e2a', '#9a5638', '#844630']));
    g.restore();
    for (let k = 1; k < n; k++) { const [lx, ly] = P((k * RW) / n, H * 0.62, 0), m = sc(0); glow(lx, ly, 30 * m, '#ffcf80', 0.5); line(lx, ly - 3.4 * m, lx, ly - 6 * m, '#2a1a0e', 0.8 * m); g.fillStyle = '#2a1a0e'; g.beginPath(); g.moveTo(lx - 2.6 * m, ly - 3 * m); g.lineTo(lx + 2.6 * m, ly - 3 * m); g.lineTo(lx, ly - 4.6 * m); g.closePath(); g.fill(); g.fillRect(lx - 2.2 * m, ly - 3 * m, 4.4 * m, 6 * m); g.fillStyle = '#ffe2a0'; g.fillRect(lx - 1.5 * m, ly - 2.3 * m, 3 * m, 4.4 * m); b.dot(lx, ly, 0.9 * m, '#fff6d8'); }
  }
  // crates of paintings waiting against the back wall
  for (const [X, s] of [[16, 1], [32, 0.75], [302, 1]] as const) {
    floorShadow(X - 7 * s, X + 7 * s, 0.04, 0.3, 0.3);
    const c = block(X - 7 * s, X + 7 * s, 0.04, 0.3, 0, 12 * s, ['#8a6a44', '#7a5c3a', '#9a7a50']);
    seg(c.front[0]!, c.front[2]!, '#2a1a0e88', px(1));
  }
  // the restoration bench under a hanging lamp, a picture lying face up on it
  for (const t of things) {
    if (t.kind !== 'table') continue;
    const z0 = 0.42, z1 = 0.7, top = t.y1 - 5, tw = t.w / 2, lm = sc(0.56), LX = t.x;
    const [lx, lt] = P(LX, H, 0.56), [, lb] = P(LX, H - 9, 0.56);
    glow(lx, lb + 4 * lm, Math.min(RW * 0.45, 64), '#ffd08a', 0.5);
    floorShadow(LX - tw, LX + tw, z0, z1, 0.4);
    for (const lx2 of [LX - tw + 1, LX + tw - 2.6]) for (const lz of [z0 + 0.01, z1 - 0.03]) block(lx2, lx2 + 1.6, lz, lz + 0.02, 0, top - 1.2, ['#4a2c1a']);
    const bench = block(LX - tw, LX + tw, z0, z1, top - 1.2, top, ['#6b4127', '#5a3620']);
    const [a, c, d, e] = bench.top as [Pt, Pt, Pt, Pt];
    const inset = (u0: number, v0: number): Pt => { const u = 0.5 + (u0 - 0.5) * 0.5, v = 0.5 + (v0 - 0.5) * 0.6; const x0 = a[0] + (c[0] - a[0]) * u, y0 = a[1] + (c[1] - a[1]) * u, x1 = e[0] + (d[0] - e[0]) * u, y1 = e[1] + (d[1] - e[1]) * u; return [x0 + (x1 - x0) * v, y0 + (y1 - y0) * v]; };
    const pic: Pt[] = [inset(0, 0), inset(1, 0), inset(1, 1), inset(0, 1)]; fillIn(pic, '#c99a3e'); path(pic); g.strokeStyle = '#5a3c0d'; g.lineWidth = px(1); g.stroke();
    fillIn([inset(0.1, 0.15), inset(0.9, 0.15), inset(0.9, 0.85), inset(0.1, 0.85)], '#4a5a7a');
    line(lx, lt, lx, lb - 4 * lm, '#1a120c', px(2));
    path([[lx - 5.6 * lm, lb], [lx + 5.6 * lm, lb], [lx + 2.4 * lm, lb - 4 * lm], [lx - 2.4 * lm, lb - 4 * lm]]); g.fillStyle = '#2f4a3a'; g.fill();
    b.dot(lx, lb + px(1), 1.4 * lm, '#fff0c8');
  }
  if (LVL >= 2) {
    // a second lamp over the crates
    const lm = sc(0.4), [lx, lt] = P(48, H, 0.4), [, lb] = P(48, H - 9, 0.4);
    glow(lx, lb + 4 * lm, 40, '#ffd08a', 0.35);
    line(lx, lt, lx, lb - 4 * lm, '#1a120c', px(2));
    path([[lx - 5 * lm, lb], [lx + 5 * lm, lb], [lx + 2.2 * lm, lb - 3.6 * lm], [lx - 2.2 * lm, lb - 3.6 * lm]]); g.fillStyle = '#2f4a3a'; g.fill();
    b.dot(lx, lb + px(1), 1.3 * lm, '#fff0c8');
  }
}

function salon(things: readonly Thing[]): void {
  shell(WALLS.salon, 'oak');
  doorway();
  for (const t of things) if (t.kind === 'slot' && t.art) pictureLight(t);
  bench(160, 0.6, 40);
}

function bench(X: number, z0: number, w: number): void {
  const z1 = z0 + 0.12;
  floorShadow(X - w / 2, X + w / 2, z0, z1);
  for (const lx of [X - w / 2 + 2, X + w / 2 - 3.6]) for (const lz of [z0 + 0.01, z1 - 0.03]) block(lx, lx + 1.6, lz, lz + 0.02, 0, 8, ['#2a1a0e']);
  block(X - w / 2, X + w / 2, z0, z1, 7.6, 9.2, ['#2f4a6a', '#3a5a7e', '#284060']);
}

function lecture(things: readonly Thing[], sky: HTMLCanvasElement | null): void {
  shell(WALLS.lecture, 'oak');
  doorway();
  // three tall windows, the lectern between the first two: the wall reads as a room, not a strip of things along the floor
  for (const [X, from] of [[40, 0.2], [112, 0.35], [184, 0.5]] as const) windowPane(X, 26, 26, 84, sky, from);
  sconces([76, 148]);
  for (const t of things) {
    const z = t.z ?? 0.3;
    if (t.kind === 'lectern') {
      floorShadow(t.x - 6, t.x + 6, z - 0.04, z + 0.1, 0.4);
      block(t.x - 6, t.x + 6, z - 0.02, z + 0.08, 0, 1.6, WALNUT);
      block(t.x - 2.4, t.x + 2.4, z, z + 0.05, 1.6, t.y1 - 7, ['#6b4127', '#7a4c2e']);
      const q: Pt[] = [P(t.x - t.w / 2, t.y1, z - 0.04), P(t.x + t.w / 2, t.y1, z - 0.04), P(t.x + t.w / 2, t.y1 - 7, z + 0.1), P(t.x - t.w / 2, t.y1 - 7, z + 0.1)];
      layIn(q, ['#7a4c2e', '#8a5a36', '#6b4127'], 0, 4, 1, 1); path(q); g.strokeStyle = '#1c120a'; g.lineWidth = px(1); g.stroke();
      const [bx0, by0] = P(t.x, t.y1 - 1.5, z); g.fillStyle = '#efe7d3'; g.fillRect(bx0 - 5 * sc(z), by0 - 1.5 * sc(z), 10 * sc(z), 3 * sc(z));
    } else if (t.kind === 'bench') bench(t.x, t.z ?? 0.55, t.w);
  }
}

function collection(things: readonly Thing[], tone: number): void {
  shell(TONES[tone % TONES.length]!, 'oak');
  doorway();
  for (const t of things) {
    if (t.kind === 'painting') pictureLight(t);
    else if (t.kind === 'plaque') {
      const r = onWall(t);
      soft(rect(r.x, r.y, r.w, r.h), 0.45, 1, 0.8, 1);
      // a plain card in a walnut frame, the room's own words on it: no gilt
      lay(r.x, r.y, r.w, r.h, WALNUT, Math.PI / 2, 4, 0.8, 0.9, 2);
      g.fillStyle = '#efe7d3'; g.fillRect(r.x + 1.2, r.y + 1.2, r.w - 2.4, r.h - 2.4);
      for (let k = 0; k < 5; k++) line(r.x + 2.6, r.y + 3.4 + k * (r.h - 7) / 4, r.x + r.w - 2.6 - (k % 2) * 2, r.y + 3.4 + k * (r.h - 7) / 4, '#5a463288', px(1));
    }
  }
}

/** The next storey: bare plaster, scaffolding, and a dust sheet hung across the front, open where the sign stands. */
function sheet(things: readonly Thing[]): void {
  shell(WALLS.sheet, 'bare');
  const z = 0.18, m = sc(z), wood = ['#a07a4a', '#8a6a42', '#b08a5a'] as const;
  for (const X of [22, 100, 220, 298]) legTo(P(X, 0, z), P(X, H - 4, z), 2 * m, b.pick(wood));
  for (const Y of [34, 68]) { block(14, RW - 14, z - 0.06, z + 0.1, Y - 1.4, Y, wood); }
  legTo(P(22, 2, z), P(100, 32, z), 1.2 * m, '#8a6a42'); legTo(P(220, 34, z), P(298, 66, z), 1.2 * m, '#8a6a42');
  // a ladder up to the first boards, and a bucket of plaster
  legTo(P(122, 0, 0.5), P(128, 34, z + 0.1), 1 * m, '#6b4127'); legTo(P(132, 0, 0.5), P(138, 34, z + 0.1), 1 * m, '#6b4127');
  for (let k = 1; k < 6; k++) { const t = k / 6; seg(P(122 + 6 * t, 34 * t, 0.5 - (0.5 - z - 0.1) * t), P(132 + 6 * t, 34 * t, 0.5 - (0.5 - z - 0.1) * t), '#6b4127', 0.8 * m); }
  block(250, 258, 0.6, 0.66, 0, 7, ['#8a8a8a', '#9a9a9a', '#7a7a7a']);
  falloff();
  // the dust sheet, hung from the top of the cut in two drapes
  const open = things.some((t) => t.kind === 'build');
  const drape = (x0: number, x1: number, inward: 1 | -1) => {
    const top = 2, bottom = H - 2;
    g.save(); path([[OX + x0, top], [OX + x1, top], [OX + x1 + inward * 8, bottom], [OX + x0, bottom]]); g.clip();
    lay(OX + x0 - 2, top, x1 - x0 + 14, bottom - top, ['#efe7d3', '#e2d7bf', '#f6f0e2', '#d8ccb0'], Math.PI / 2, 22, 4, 0.55, 1.2);
    for (let k = 0; k < (x1 - x0) / 9; k++) { const x = OX + x0 + 4 + k * 9 + b.rand(-2, 2); line(x, top, x + inward * b.rand(1, 6), bottom, '#8a7a5a44', px(1.5)); }
    g.restore();
    g.globalAlpha = 0.12; g.fillStyle = '#ffffff'; g.fillRect(OX + x0, top, x1 - x0, bottom - top); g.globalAlpha = 1;
  };
  if (open) { drape(0, 112, 1); drape(208, RW, -1); } else drape(0, RW, 1);
  line(OX, 2, OX + RW, 2, '#6b4127', 1.4);
}

/** The attic under the roof: the slope of the roof inside, rafters, a round window, Henry's things under dust, and his crate. */
function attic(things: readonly Thing[], sky: HTMLCanvasElement | null): void {
  shell(['#9a8468', '#8c785e', '#a89274', '#806c54'], 'bare');
  doorway();
  // the roof slopes down to each side: the planks under it, and rafters across
  const slope = 46, eave = 34;
  for (const s of [-1, 1] as const) {
    const X0 = s < 0 ? 0 : RW, X1 = s < 0 ? slope + 40 : RW - slope - 40;
    const q: Pt[] = [P(X0, H, 0), P(X1, H, 0), P(X0, H - eave, 0)];
    layIn(q, ['#5a3e26', '#4e3420', '#64462c'], Math.atan2(eave, X1 - X0) * -s, 10, 1.4, 1);
    for (let k = 0; k < 5; k++) { const u = k / 5; seg(P(X0 + (X1 - X0) * (1 - u), H, 0), P(X0, H - eave * (1 - u), 0), '#2a1a0e66', px(1)); }
    seg(P(X1, H, 0), P(X0, H - eave, 0), '#2a1a0e', px(3));
    layIn([P(X0, H, 1), P(X0, H, 0), P(X0, H - eave, 0), P(X0, H - eave, 1)], ['#4a3220', '#3e2a1a'], 0, 8, 1.4, 1);
  }
  for (const X of [60, 130, 190, 260]) seg(P(X, H, 0), P(X, H, 1), '#3a2616', 1.6);
  // the round window under the ridge, and the light it lets in lying in the dust
  const [ox, oy] = P(RW / 2, H - 18, 0), r = 9 * sc(0);
  g.save(); g.beginPath(); g.arc(ox, oy, r, 0, TAU); g.clip();
  if (sky) g.drawImage(sky, sky.width * 0.4, 0, sky.width * 0.2, sky.height * 0.2, ox - r, oy - r, r * 2, r * 2); else { g.fillStyle = '#7d9fd4'; g.fillRect(ox - r, oy - r, r * 2, r * 2); }
  g.restore();
  g.strokeStyle = '#efe4cc'; g.lineWidth = 1.6 * sc(0); g.beginPath(); g.arc(ox, oy, r, 0, TAU); g.stroke();
  line(ox - r, oy, ox + r, oy, '#efe4cc', 0.8 * sc(0)); line(ox, oy - r, ox, oy + r, '#efe4cc', 0.8 * sc(0));
  fillIn([[ox - r * 0.7, oy], [ox + r * 0.7, oy], P(RW / 2 + 40, 0, 0.8), P(RW / 2 - 10, 0, 0.8)], 'rgba(255,236,190,0.12)');
  for (let k = 0; k < 18; k++) b.dot(ox + b.rand(-12, 24), oy + b.rand(10, 50), 0.35, '#fff6e0', 0.6);
  // a trunk, a rocking chair, empty frames leaning on the wall
  floorShadow(22, 54, 0.2, 0.36, 0.35);
  block(22, 54, 0.2, 0.36, 0, 12, ['#5a3620', '#4a2c1a', '#6b4127']);
  block(21, 55, 0.19, 0.37, 12, 14, ['#3a2214', '#4a2c1a']);
  for (const X of [26, 50]) block(X - 0.6, X + 0.6, 0.36, 0.365, 0, 14, ['#b8862b']);
  for (const [X, w, h2, z] of [[262, 26, 20, 0.06], [270, 20, 26, 0.1], [282, 18, 15, 0.14]] as const) {
    const q: Pt[] = [P(X - w / 2, h2, z - 0.03), P(X + w / 2, h2, z - 0.03), P(X + w / 2, 0, z), P(X - w / 2, 0, z)];
    path(q); g.strokeStyle = b.pick(GILT); g.lineWidth = 2 * sc(z); g.stroke();
  }
  { const X = 226, z = 0.55, m = sc(z), [sx, sy] = P(X, 12, z);
    floorShadow(X - 8, X + 8, z - 0.06, z + 0.06, 0.3);
    g.strokeStyle = '#4a2c1a'; g.lineWidth = 1.4 * m; g.beginPath(); g.ellipse(sx, P(X, 0, z)[1] - 1 * m, 9 * m, 2.4 * m, 0, 0, Math.PI); g.stroke();
    for (const dx of [-5, 5]) legTo(P(X + dx, 12, z), P(X + dx, 0, z), 1 * m, '#4a2c1a');
    g.fillStyle = '#6b4127'; g.fillRect(sx - 6 * m, sy - 1 * m, 12 * m, 2 * m);
    for (const dx of [-5, -1.6, 1.6, 5]) legTo(P(X + dx, 12, z - 0.02), P(X + dx * 0.9, 32, z - 0.05), 0.9 * m, '#5a3620');
    legTo(P(X - 5.5, 32, z - 0.05), P(X + 5.5, 32, z - 0.05), 1.4 * m, '#6b4127'); }
  // cobwebs in the top corners
  for (const s of [0, 1]) { const [cx, cy] = P(s ? RW - 46 - 40 : 46 + 40, H - 1, 0); for (let k = 0; k < 4; k++) { const a = (s ? Math.PI : 0) + (s ? -1 : 1) * (0.2 + k * 0.35); line(cx, cy, cx + Math.cos(a) * 10, cy + Math.sin(a) * 10, '#ffffff33', px(0.7)); } }
  for (const t of things) if (t.kind === 'crate') crate(t);
}
/** Henry's crate: nailed shut and marked in his hand, or open with its straw spilling out. */
function crate(t: Thing): void {
  const z = t.z ?? 0.45, open = !t.action, x0 = t.x - t.w / 2, x1 = t.x + t.w / 2, z1 = z + 0.12, wood = ['#a07a4a', '#8a6a42', '#b08a5a'];
  floorShadow(x0, x1, z, z1, 0.45);
  if (open) {
    // the lid leant against it, the painting gone, straw everywhere
    const c = block(x0, x1, z, z1, 0, t.y1 - 4, wood);
    const q: Pt[] = [P(x1 + 2, t.y1 + 6, z - 0.06), P(x1 + 16, t.y1 + 6, z - 0.06), P(x1 + 18, 0, z + 0.02), P(x1 + 2, 0, z + 0.02)];
    layIn(q, wood, Math.PI / 2, 6, 1.4, 1); path(q); g.strokeStyle = '#2a1a0e'; g.lineWidth = px(1); g.stroke();
    const [ax, ay] = c.top[0]!, [cx2] = c.top[1]!;
    for (let k = 0; k < 40; k++) b.stroke(b.rand(ax - 4, cx2 + 4), ay + b.rand(-3, 3), b.rand(-0.6, 0.6), b.rand(3, 7), 0.5, b.pick(['#e0c070', '#c9a24a', '#f0d890']), 0.9, 0.5, 1);
    for (let k = 0; k < 18; k++) { const [fx, fy] = P(b.rand(x0 - 10, x1 + 20), 0, b.rand(z1, z1 + 0.15)); b.stroke(fx, fy, b.rand(0, Math.PI), b.rand(2, 5), 0.5, '#d8b860', 0.9, 0.3, 1); }
    return;
  }
  const c = block(x0, x1, z, z1, 0, t.y1, wood);
  const [fx0, fy0] = c.front[0]!, [fx1, fy1] = c.front[2]!, fw = fx1 - fx0, fh = fy1 - fy0;
  // battens and nails, and Henry's mark stencilled on
  for (const u of [0.04, 0.96]) { g.fillStyle = '#6b4a2a'; g.fillRect(fx0 + fw * u - fw * 0.03, fy0, fw * 0.06, fh); }
  g.fillStyle = '#6b4a2a'; g.fillRect(fx0, fy0 + fh * 0.45, fw, fh * 0.1);
  for (const [u, v] of [[0.04, 0.1], [0.96, 0.1], [0.04, 0.9], [0.96, 0.9], [0.5, 0.5]] as const) b.dot(fx0 + fw * u, fy0 + fh * v, 0.5, '#2a2a2a');
  g.save(); g.fillStyle = '#2a1a0ecc'; g.font = `700 ${fh * 0.26}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('H. H.', fx0 + fw * 0.3, fy0 + fh * 0.26); g.font = `italic ${fh * 0.18}px Georgia, serif`; g.fillText('with care', fx0 + fw * 0.68, fy0 + fh * 0.76); g.restore();
  // a dust sheet half over it
  const [lx, ly] = c.top[0]!, [rx] = c.top[1]!;
  g.fillStyle = '#e6dcc4cc'; g.beginPath(); g.moveTo(lx - 1, ly + 1); g.lineTo((lx + rx) / 2 + 4, ly - 1); g.lineTo((lx + rx) / 2 - 2, fy0 + fh * 0.4); g.lineTo(fx0 - 1, fy0 + fh * 0.55); g.closePath(); g.fill();
}

/** The limestone front around a storey: a pilaster each side and the slab under it, with its capital on top or base at the ground. */
function front(h: number, top: boolean, ground: boolean): void {
  for (const x of [0, PIL + RW]) {
    lay(x, 0, PIL, h + SLAB, STONE, Math.PI / 2, 10, 2, 0.75);
    for (const f of [0.3, 0.5, 0.7]) line(x + PIL * f, top ? 5 : 0, x + PIL * f, h + SLAB - (ground ? 5 : 0), '#00000020', px(1.5));
    line(x, 0, x, h + SLAB, '#00000030', px(1)); line(x + PIL, 0, x + PIL, h + SLAB, '#00000030', px(1));
  }
  lay(0, h, RW + PIL * 2, SLAB, STONE, 0, 12, 1.6, 0.85);
  line(0, h, RW + PIL * 2, h, '#fff6e0aa', px(1)); line(0, h + SLAB, RW + PIL * 2, h + SLAB, INK, px(1.2));
  if (top) for (const x of [0, PIL + RW]) { lay(x - 1, 0, PIL + 2, 3.3, STONE, 0, 3, 1, 1); line(x - 1, 3.3, x + PIL + 1, 3.3, INK, px(1)); }
  if (ground) for (const x of [0, PIL + RW]) { lay(x - 1, h + SLAB - 4, PIL + 2, 4, STONE, 0, 3, 1, 1); line(x - 1, h + SLAB - 4, x + PIL + 1, h + SLAB - 4, INK, px(1)); }
}

export type StoreyKind = 'cellar' | 'hall' | 'studio' | 'salon' | 'lecture' | 'collection' | 'sheet' | 'attic';
export interface Storey { kind: StoreyKind; height: number; tone?: number; things: readonly Thing[]; top: boolean; ground: boolean; phone: boolean; /** How far the room is done up, 1 to 3. */ level?: number }

/** A storey's canvas, in units: the room between its pilasters, and the slab under it (the cellar has neither). */
export function storeySize(s: { kind: StoreyKind; height: number }): { w: number; h: number } {
  return { w: RW + PIL * 2, h: s.height + (s.kind === 'cellar' ? 0 : SLAB) };
}

/** Paints a storey at scale pixels a unit. sky is the look's painting, for the windows. */
export function paintStorey(c: HTMLCanvasElement, s: Storey, scale: number, sky: HTMLCanvasElement | null, seed: number): void {
  const size = storeySize(s);
  start(c, size.w, size.h, scale, seed);
  H = s.height; K = lens(H, s.phone).K; OX = PIL;
  LVL = s.level ?? 1; DECO = s.things.filter((t) => t.kind === 'decor');
  g.save(); g.beginPath(); g.rect(OX, 0, RW, H); g.clip();
  switch (s.kind) {
    case 'cellar': cellar(s.things); break;
    case 'hall': hall(s.things, sky); break;
    case 'studio': studio(s.things, sky); break;
    case 'salon': salon(s.things); break;
    case 'lecture': lecture(s.things, sky); break;
    case 'collection': collection(s.things, s.tone ?? 0); break;
    case 'sheet': sheet(s.things); break;
    case 'attic': attic(s.things, sky); break;
  }
  furnish();
  if (s.kind !== 'sheet') falloff();
  g.restore();
  if (s.kind === 'cellar') { g.strokeStyle = '#1a120c'; g.lineWidth = px(3); g.strokeRect(OX, 0, RW, H); }
  else front(H, s.top, s.ground);
  grain(s.kind === 'cellar' ? rect(OX, 0, RW, H) : rect(0, 0, size.w, size.h));
}

/** The pediment: a limestone front with a raking cornice, a round window, a gilt palmette and urns; the frieze under it. */
export function paintRoof(c: HTMLCanvasElement, scale: number): void {
  const W = FRONT, top0 = PEAK + ROOF;
  start(c, W, top0 + FRIEZE, scale, 23);
  const cx = W / 2, roofTop = PEAK;
  const ped: Pt[] = [[0, top0], [cx, roofTop], [W, top0]];
  soft(ped, 0.35, 3, 1.5, 2);
  g.save(); path(ped); g.clip(); lay(0, roofTop, W, ROOF, STONE, 0, 10, 2.3, 0.75); g.restore();
  const inset = 5, slope = ROOF / (W / 2);
  const tym: Pt[] = [[inset / slope * 1.4, top0 - inset * 0.6], [cx, roofTop + inset * 1.15], [W - inset / slope * 1.4, top0 - inset * 0.6]];
  g.save(); path(tym); g.clip(); lay(EAVE, roofTop, W - EAVE * 2, ROOF, ['#cbb790', '#bfa982', '#d3c09a'], 0, 8.5, 2, 0.8);
  wash(0, roofTop, W, ROOF, b.linear(0, roofTop, 0, top0, [[0, 'rgba(40,28,10,0.35)'], [1, 'rgba(40,28,10,0.05)']])); g.restore();
  g.lineJoin = 'round';
  g.strokeStyle = INK; g.lineWidth = px(2); path(ped); g.stroke(); g.strokeStyle = '#fff6e099'; g.lineWidth = px(1); path(tym); g.stroke();
  // the oculus: the attic, dark and not yet built
  { const oy = roofTop + ROOF * 0.6, r = ROOF * 0.2;
    g.fillStyle = INK; g.beginPath(); g.arc(cx, oy, r + 1.3, 0, TAU); g.fill();
    lay(cx - r - 1, oy - r - 1, r * 2 + 2, r * 2 + 2, STONE, 0, 3, 1, 1);
    g.fillStyle = '#1d1a24'; g.beginPath(); g.arc(cx, oy, r, 0, TAU); g.fill();
    glow(cx, oy + r * 0.3, r, '#ffcf80', 0.25);
    g.strokeStyle = '#cbb790'; g.lineWidth = px(2); g.beginPath(); g.moveTo(cx - r, oy); g.lineTo(cx + r, oy); g.moveTo(cx, oy - r); g.lineTo(cx, oy + r); g.stroke(); }
  // a gilt palmette at the peak and stone urns at the corners
  { const r = 3;
    g.fillStyle = INK; g.beginPath(); g.ellipse(cx, roofTop - r * 0.6, r * 0.75 + 0.5, r + 0.5, 0, 0, TAU); g.fill();
    g.save(); g.beginPath(); g.ellipse(cx, roofTop - r * 0.6, r * 0.75, r, 0, 0, TAU); g.clip(); lay(cx - r, roofTop - r * 1.8, r * 2, r * 2.4, ['#d9b562', '#f0d48a', '#b8862b'], Math.PI / 2, 2.6, 1, 1, 3); g.restore();
    for (const x of [2, W - 2]) { const u = 2.6; lay(x - u, top0 - u * 2.2, u * 2, u * 2.2, STONE, 0, 2.6, 1, 1, 3); g.strokeStyle = INK; g.lineWidth = px(1.2); g.strokeRect(x - u, top0 - u * 2.2, u * 2, u * 2.2); b.dot(x, top0 - u * 2.6, u * 0.6, '#d9b562'); } }
  // the entablature: a cornice strip, then the frieze with dentils that carries the name
  const e = EAVE * 0.6;
  lay(EAVE - e, top0, W - (EAVE - e) * 2, 2.3, STONE, 0, 10, 1, 0.9);
  line(EAVE - e, top0 + 2.3, W - (EAVE - e), top0 + 2.3, INK, px(1.5));
  lay(EAVE - 2, top0 + 2.3, W - (EAVE - 2) * 2, FRIEZE - 2.3, STONE, 0, 11, 2, 0.8);
  g.fillStyle = '#00000022'; for (let x = EAVE - 1.4; x < W - EAVE; x += 3) g.fillRect(x, top0 + 2.6, 1.7, 1.3);
  line(EAVE - 2, top0 + FRIEZE, W - (EAVE - 2), top0 + FRIEZE, INK, px(1.5));
  grain([[0, top0], [cx, roofTop], [W, top0], [W - EAVE + 2, top0 + FRIEZE], [EAVE - 2, top0 + FRIEZE]]);
}

/** The bank the museum stands on, wider than any screen: grass, hedges and two bay trees in pots, and earth where the cellar is dug in. */
export function paintGrounds(c: HTMLCanvasElement, scale: number, palette: readonly string[], size: { w: number; h: number; ground: number; left: number }): void {
  const { w: W, h: Hh, ground: G, left } = size, p = (i: number) => palette[i % palette.length]!;
  start(c, W, Hh, scale, 31);
  lay(0, G, W, Hh - G, [mix(p(1), '#3a2a1a', 0.45), mix(p(3), p(1), 0.5), '#3d2c1c', mix(p(1), p(0), 0.35)], 0, 13, 3, 0.75);
  lay(0, G - 1.3, W, 3.3, [p(5), p(3), mix(p(5), '#ffffff', 0.2)], 0, 5, 1.3, 0.9);
  wash(0, G, W, Hh - G, b.linear(0, G, 0, Hh, [[0, 'rgba(10,10,20,0.05)'], [1, 'rgba(10,10,20,0.5)']]));
  // the building's shadow on the world, either side of it
  soft([[left - 2, 0], [left + RW + PIL * 2 + 2, 0], [left + RW + PIL * 2 + 4, G], [left - 2, G]], 0.4, 4, 2, 2);
  for (const side of [-1, 1] as const) {
    const ex = side < 0 ? left : left + RW + PIL * 2;
    for (let k = 0; ; k++) {
      const x = ex + side * (5 + k * 10) + b.rand(-2, 2), r = b.rand(5, 8);
      if (x < 0 || x > W) break;
      soft([[x - r, G - r], [x + r, G - r], [x + r, G], [x - r, G]], 0.25, 1.6, 1, 1);
      for (let s = 0; s < 26; s++) b.stroke(x + b.rand(-r, r), G - r * 0.6 + b.rand(-r * 0.5, r * 0.4), b.rand(-0.6, 0.6), b.rand(2, 4), 1.3, b.pick([p(1), p(3), p(5), mix(p(1), '#000000', 0.3)]), 0.9, 0, 3);
    }
    const tx = ex + side * 20, r = 11;
    lay(tx - 1.3, G - 23, 2.6, 23, ['#4a2c1a', '#3a2416'], Math.PI / 2, 4.5, 1, 1);
    for (let s = 0; s < 160; s++) { const a = b.rand(0, TAU), d = Math.sqrt(b.rand()) * r; b.stroke(tx + Math.cos(a) * d, G - 33 + Math.sin(a) * d, b.rand(-1, 1), b.rand(2.3, 4.3), 1.3, b.pick([p(1), p(3), p(5), mix(p(3), '#ffffff', 0.25), mix(p(1), '#000000', 0.35)]), 0.95, 0, 3); }
    lay(tx - 5.3, G - 7.3, 10.6, 7.3, ['#8a4a2e', '#9a5a36', '#7a3e26'], 0, 4, 1, 1);
  }
  grain(rect(0, G - 2, W, Hh - G + 2), 0.05);
}

// ---- the visitors: painted figures, the only things that walk about
const COATS = ['#2d3f7a', '#6e1f1c', '#c08a2e', '#2f5a4e', '#5a3a6e', '#7a4b3a', '#3a5a7e', '#8a3f4f'];
const HAIR = ['#2a1a12', '#5a3a1e', '#8a5a2a', '#c9973a', '#1a1a1a', '#6e3a1c'];
const SKIN = ['#e0b090', '#d9a070', '#a8714a', '#7a4f32', '#f0c8a8'];
export interface Walker { kind: 'adult' | 'child' | 'elder' | 'student' | 'critic' | 'agnes'; look: number; face: 1 | -1; phase: number; walking: boolean; beam: number; t: number }

/** A visitor standing on the floor at (x, base), tall units high, painted with their own seed so they look the same every frame. */
export function paintVisitor(cg: CanvasRenderingContext2D, x: number, base: number, tall: number, v: Walker, seed: number): void {
  const vb = new Brush(cg, 1, 1, seed), n = v.look, kid = v.kind === 'child', critic = v.kind === 'critic', agnes = v.kind === 'agnes', old = v.kind === 'elder' || agnes;
  // the critic in black with a red scarf; Agnes Hale in lavender, a wide hat with a flower on it
  const coat = critic ? '#22201f' : agnes ? '#8a76a8' : COATS[n % COATS.length]!, hair = old ? '#e4e0d8' : critic ? '#1a1a1a' : HAIR[(n >> 3) % HAIR.length]!, skin = agnes ? '#f0c8a8' : critic ? '#e0b090' : SKIN[(n >> 5) % SKIN.length]!;
  const skirt = agnes || critic || (!kid && ((n >> 2) & 1) === 1), hat = v.kind === 'elder' || (v.kind === 'adult' && n % 3 === 0);
  const s = tall / 60, f = v.face, hgt = (kid ? 40 : old ? 56 : 60) * s, sw = (kid ? 11 : 15) * s;
  const swing = v.walking ? Math.sin(v.phase * Math.PI) : 0, hop = v.beam > 0 ? Math.abs(Math.sin(v.t * 9)) * 2 * s : v.walking ? Math.abs(swing) * 0.8 * s : 0;
  vb.minLine = 0.3 * s;
  cg.fillStyle = 'rgba(0,0,0,0.3)'; cg.beginPath(); cg.ellipse(x, base, sw * 1.1, 2.6 * s, 0, 0, TAU); cg.fill();
  const y0 = base - hop, hip = y0 - hgt * 0.4, neck = y0 - hgt * 0.8;
  if (!skirt) for (const k of [-1, 1]) { const a = Math.PI / 2 + k * swing * 0.35; vb.stroke(x + k * sw * 0.25 + Math.cos(a) * 0, (hip + y0) / 2, a, y0 - hip, 4.5 * s, '#1c1410', 1, 0, 2); }
  else for (const k of [-1, 1]) vb.stroke(x + k * sw * 0.2 + k * swing * 2 * s, y0 - 2 * s, Math.PI / 2, 4 * s, 3 * s, '#1c1410', 1, 0, 2);
  // the coat, wider at the hem
  const hem = skirt ? y0 - 3 * s : hip + hgt * 0.06;
  cg.beginPath(); cg.moveTo(x - sw * 0.38, neck); cg.lineTo(x + sw * 0.38, neck); cg.lineTo(x + sw * 0.62, hem); cg.lineTo(x - sw * 0.62, hem); cg.closePath(); cg.fillStyle = coat; cg.fill();
  for (let k = 0; k < 7; k++) vb.stroke(x + vb.rand(-sw * 0.4, sw * 0.4), vb.rand(neck + 4 * s, hem - 2 * s), Math.PI / 2, hgt * 0.18, 3 * s, mix(coat, k % 2 ? '#ffffff' : '#000000', 0.18), 0.7, 0, 2);
  if (v.kind === 'student') { cg.fillStyle = '#c9a25a'; cg.fillRect(x - f * sw * 0.7 - 3 * s, hip - 6 * s, 6 * s, 8 * s); }
  // an arm, swinging as they walk, held behind as they look
  vb.stroke(x + f * sw * 0.32, neck + hgt * 0.17, Math.PI / 2 - f * (0.12 + swing * 0.3), hgt * 0.32, 4.5 * s, mix(coat, '#000000', 0.25), 1, 0, 2);
  if (critic) {
    // a notebook held up in front, a pencil at it, and the red scarf
    cg.fillStyle = '#f1ece0'; cg.fillRect(x + f * sw * 0.45 - 3.5 * s, neck + hgt * 0.12, 7 * s, 9 * s);
    cg.strokeStyle = '#8a7a5a'; cg.lineWidth = 0.6 * s; for (let k = 1; k < 4; k++) { cg.beginPath(); cg.moveTo(x + f * sw * 0.45 - 2.5 * s, neck + hgt * 0.12 + k * 2.2 * s); cg.lineTo(x + f * sw * 0.45 + 2.5 * s, neck + hgt * 0.12 + k * 2.2 * s); cg.stroke(); }
    vb.stroke(x + f * sw * 0.75, neck + hgt * 0.16, Math.PI / 2 + f * 0.6, 6 * s, 1 * s, '#c99a2e', 1, 0, 1);
    vb.stroke(x, neck + 1.5 * s, 0, sw * 0.8, 3.2 * s, '#b3261e', 1, 0, 2); vb.stroke(x - f * sw * 0.2, neck + 7 * s, Math.PI / 2, 10 * s, 2.6 * s, '#9a2019', 1, 0, 2);
  }
  if (old) vb.stroke(x + f * sw * 0.8, (neck + hgt * 0.3 + y0) / 2, Math.PI / 2 - f * 0.08, y0 - neck - hgt * 0.3, 1.6 * s, '#5a3a1e', 1, 0, 1);
  const hy = neck - 6 * s;
  vb.dot(x + f * 1 * s, hy, 6.2 * s, skin); vb.dot(x - f * 1.6 * s, hy - 1.4 * s, 5.6 * s, hair);
  if (hat) { cg.fillStyle = '#1c1410'; cg.beginPath(); cg.ellipse(x, hy - 4.5 * s, 9 * s, 2.2 * s, 0, 0, TAU); cg.fill(); cg.fillRect(x - 5.5 * s, hy - 13 * s, 11 * s, 9 * s); }
  if (critic) { cg.fillStyle = '#1c1410'; cg.beginPath(); cg.ellipse(x - f * 1 * s, hy - 5 * s, 7 * s, 3.4 * s, -f * 0.2, 0, TAU); cg.fill(); vb.dot(x - f * 1 * s, hy - 8 * s, 1 * s, '#1c1410'); }
  if (agnes) {
    cg.fillStyle = '#5a3a6e'; cg.beginPath(); cg.ellipse(x, hy - 4.5 * s, 12 * s, 2.6 * s, 0, 0, TAU); cg.fill();
    cg.beginPath(); cg.ellipse(x, hy - 7 * s, 6.5 * s, 4.5 * s, 0, Math.PI, 0); cg.fill();
    vb.dot(x + f * 4 * s, hy - 7 * s, 2 * s, '#e8b4c8'); vb.dot(x + f * 5.5 * s, hy - 6 * s, 1.2 * s, '#f6e8b0');
  }
  if (v.beam > 0) {
    // delight: a few gold sparks over the head
    for (let i = 0; i < 3; i++) { const sx = x + (i - 1) * 6 * s, sy = hy - 16 * s - Math.sin(v.t * 6 + i) * 2 * s; cg.fillStyle = '#f2c94c'; cg.beginPath(); for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, d = k % 2 ? 0.7 * s : 2.2 * s; cg.lineTo(sx + Math.cos(a) * d, sy + Math.sin(a) * d); } cg.fill(); }
  }
}

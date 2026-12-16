// The player's hand: a pointing hand from the margins of old books (a manicule), with a cuff and a sleeve,
// drawn in canvas so every finger can bend, and dressed for each look.
// The fingertip is the cursor's hotspot: it never lags. The rest of the hand swings about it on springs.
// The art was approved in art/mock/hand.html; src/view/cursor.ts puts it under the mouse.
import { rng, mix, TAU } from './brush';

export type LookId = 'monet' | 'vangogh' | 'hokusai' | 'seurat' | 'cezanne' | 'vermeer';
export const LOOK_IDS: LookId[] = ['monet', 'vangogh', 'hokusai', 'seurat', 'cezanne', 'vermeer'];

// ---------- poses ----------
/** Everything a spring can move. curl: 0 straight, 1 folded. thumb: 0 out, 1 tucked. lift: how far off the canvas. */
export interface Pose { curl: [number, number, number, number]; spread: number; thumb: number; tilt: number; squash: number; lift: number }
export const POSES = {
  idle: { curl: [0.1, 0.18, 0.26, 0.34], spread: 0.35, thumb: 0.35, tilt: -0.3, squash: 1, lift: 1 },
  open: { curl: [0, 0, 0, 0], spread: 0.85, thumb: 0.1, tilt: -0.3, squash: 1, lift: 1 },
  point: { curl: [0, 1, 1, 1], spread: 0.2, thumb: 0.75, tilt: -0.34, squash: 1, lift: 1 },
  press: { curl: [0.24, 1, 1, 1], spread: 0.15, thumb: 0.8, tilt: -0.26, squash: 0.9, lift: 0.1 },
  reach: { curl: [0.3, 0.4, 0.48, 0.56], spread: 0.45, thumb: 0.5, tilt: -0.3, squash: 1, lift: 0.85 },
  grab: { curl: [0.86, 0.92, 0.92, 0.88], spread: 0, thumb: 0.95, tilt: -0.24, squash: 0.97, lift: 0.4 },
} satisfies Record<string, Pose>;
export type PoseId = keyof typeof POSES;
const toVec = (p: Pose) => [...p.curl, p.spread, p.thumb, p.tilt, p.squash, p.lift];
const fromVec = (v: number[]): Pose => ({ curl: [v[0]!, v[1]!, v[2]!, v[3]!], spread: v[4]!, thumb: v[5]!, tilt: v[6]!, squash: v[7]!, lift: v[8]! });

// ---------- styles: the same hand, painted in each master's manner ----------
type Cuff = 'lace' | 'roll' | 'kimono' | 'dotband' | 'shirt' | 'ermine';
type Mode = 'engrave' | 'impasto' | 'woodblock' | 'dots' | 'facets' | 'glaze';
export interface HandStyle { line: string; lw: number; skin: string; shade: string; light: string; warm: string; sleeve: string; trim: string; cuffCol: string; cuff: Cuff; dab: string; mode: Mode; shadow: 'soft' | 'hard' | 'deep' }
export const STYLES: Record<LookId, HandStyle> = {
  // pen and ink: fine hatching, a lace ruffle, the cards' navy and gilt
  monet: { line: '#2a1d14', lw: 1.5, skin: '#f7f0e2', shade: '#d8c2b8', light: '#ffffff', warm: '#f2c9cf', sleeve: '#1f2c4f', trim: '#c9a55a', cuffCol: '#fffaf0', cuff: 'lace', dab: '#c9628f', mode: 'engrave', shadow: 'soft' },
  // loaded brush: thick wobbling contour, strokes that follow each finger, blue in the shadows
  vangogh: { line: '#0d1a3f', lw: 2.4, skin: '#f6ecc0', shade: '#8fb0d0', light: '#fffbe6', warm: '#f0c860', sleeve: '#1f4fa0', trim: '#f5d547', cuffCol: '#f5d547', cuff: 'roll', dab: '#e8a21c', mode: 'impasto', shadow: 'soft' },
  // woodblock: one even key line, flat colour, a hard printed shadow, a wave-patterned sleeve
  hokusai: { line: '#14233f', lw: 1.9, skin: '#f6efe0', shade: '#e3cfa4', light: '#fffaf0', warm: '#efd8bc', sleeve: '#1f4e79', trim: '#f6efe0', cuffCol: '#f6efe0', cuff: 'kimono', dab: '#d96c4a', mode: 'woodblock', shadow: 'hard' },
  // pure dots: violet in the shade, yellow in the light, an orange band
  seurat: { line: '#23331f', lw: 1.4, skin: '#f3efe2', shade: '#6b5a8f', light: '#f0d36a', warm: '#e0823a', sleeve: '#4b3b6b', trim: '#e0823a', cuffCol: '#f3efe2', cuff: 'dotband', dab: '#e0823a', mode: 'dots', shadow: 'soft' },
  // patches: the form built from flat planes of warm and cool, outlined in blue
  cezanne: { line: '#2f4f8a', lw: 1.8, skin: '#eee3cc', shade: '#b98a62', light: '#f7efdc', warm: '#d9a070', sleeve: '#566d8c', trim: '#d9c38f', cuffCol: '#eee6d2', cuff: 'shirt', dab: '#8a8fc0', mode: 'facets', shadow: 'soft' },
  // glazes: soft light from a window on the left, a pearl highlight, a yellow jacket with ermine
  vermeer: { line: '#3a2e24', lw: 1.1, skin: '#f1e4cc', shade: '#a88a68', light: '#fffaf0', warm: '#e8c8a0', sleeve: '#e0b84a', trim: '#f1ece0', cuffCol: '#f1ece0', cuff: 'ermine', dab: '#2d3f7a', mode: 'glaze', shadow: 'deep' },
};

// ---------- geometry ----------
// Hand space: the index fingertip of the point pose is (0, 0); the wrist is near y = 76.
const F = [
  // real proportions: middle longest, ring and index close, little finger ending at the ring's last joint; knuckles on an arc
  { bx: 2.5, by: 33, len: 33, w: 9.6 },
  { bx: 12.5, by: 31, len: 36, w: 9.8 },
  { bx: 21.5, by: 32.5, len: 33, w: 9.2 },
  { bx: 29.5, by: 36.5, len: 25.5, w: 8 },
];
interface Seg { x0: number; y0: number; x1: number; y1: number; w0: number; w1: number; ang: number; len: number }
function tube(path: Path2D, x0: number, y0: number, ang: number, len: number, w0: number, w1: number): Seg {
  const c = Math.cos(ang), s = Math.sin(ang), nx = -s, ny = c, x1 = x0 + c * len, y1 = y0 + s * len;
  path.moveTo(x0 + (nx * w0) / 2, y0 + (ny * w0) / 2); path.lineTo(x1 + (nx * w1) / 2, y1 + (ny * w1) / 2);
  path.arc(x1, y1, w1 / 2, ang + Math.PI / 2, ang - Math.PI / 2, true);
  path.lineTo(x0 - (nx * w0) / 2, y0 - (ny * w0) / 2); path.arc(x0, y0, w0 / 2, ang - Math.PI / 2, ang + Math.PI / 2, true); path.closePath();
  return { x0, y0, x1, y1, w0, w1, ang, len };
}
function build(p: Pose) {
  const fingers = F.map((f, k) => {
    const c = p.curl[k]!, path = new Path2D();
    const ang = -Math.PI / 2 + (k - 1.1) * 0.11 * p.spread + c * (k - 1.5) * 0.04;
    // curling, seen from the back of the hand, foreshortens the finger down to its knuckle
    const len = Math.max(f.len * (1 - 0.82 * c), 5.5);
    return { path, seg: tube(path, f.bx, f.by, ang, len, c > 0.5 ? f.w * 1.06 : f.w, c > 0.5 ? f.w * 1.1 : f.w * (0.8 - 0.06 * (1 - c))), curled: c > 0.5, c };
  });
  const palm = new Path2D();
  palm.moveTo(-2.5, 35); palm.bezierCurveTo(5, 28.5, 26, 29.5, 34, 38);
  palm.bezierCurveTo(37, 50, 35, 66, 29, 76); palm.lineTo(5, 77); palm.bezierCurveTo(-2, 70, -5, 52, -2.5, 35); palm.closePath();
  // the thumb: two joints, swung out when open and laid along the index when tucked
  // the thumb has three bones and grows from the wrist on the index side: out and up when open, laid along the index when tucked
  const thumb = new Path2D(), t = p.thumb, H = Math.PI / 2;
  const a0 = -H - 0.8 + t * 0.45, a1 = a0 + 0.15 + t * 0.2, a2 = a1 + 0.2 + t * 0.15;
  const m = tube(thumb, 5, 70, a0, 17, 13, 11), s1 = tube(thumb, m.x1, m.y1, a1, 11 - t * 1.2, 11, 10), s2 = tube(thumb, s1.x1, s1.y1, a2, 9.5 - t * 1.4, 10, 8.6);
  return { fingers, palm, thumb, thumbSegs: [s1, s2] };
}

// one reusable scratch canvas for the paint inside the contour
const BOX = { x: -44, y: -16, w: 116, h: 140 };
let scratch: HTMLCanvasElement | null = null;
function layer(h: CanvasRenderingContext2D, s: number, draw: (o: CanvasRenderingContext2D) => void) {
  const k = Math.min(4, Math.max(1, s * (devicePixelRatio || 1)));
  scratch ??= document.createElement('canvas');
  const W = Math.ceil(BOX.w * k), H = Math.ceil(BOX.h * k);
  if (scratch.width !== W || scratch.height !== H) { scratch.width = W; scratch.height = H; }
  const o = scratch.getContext('2d')!;
  o.setTransform(1, 0, 0, 1, 0, 0); o.globalAlpha = 1; o.globalCompositeOperation = 'source-over'; o.filter = 'none'; o.clearRect(0, 0, W, H);
  o.setTransform(k, 0, 0, k, -BOX.x * k, -BOX.y * k); o.lineCap = 'round'; o.lineJoin = 'round';
  draw(o);
  h.drawImage(scratch, BOX.x, BOX.y, BOX.w, BOX.h);
}

/** Draws the hand with its fingertip on (x, y). s is the scale; seed keeps the brushwork still between frames.
 * plain draws it the way a cursor wants it: flat colour, a clean outline, no brushwork, creases or cuff detail. */
export function drawHand(h: CanvasRenderingContext2D, x: number, y: number, p: Pose, s: number, st: HandStyle, seed = 3, plain = false) {
  const G = build(p), parts = [...G.fingers.map((f) => f.path), G.thumb, G.palm];
  h.save(); h.translate(x, y); h.scale(s, s); h.rotate(p.tilt);
  // squash toward the fingertip, a little wider as it squashes: the hand keeps its volume
  h.scale(1 + (1 - p.squash) * 0.6, p.squash);
  h.lineCap = 'round'; h.lineJoin = 'round';
  // 1. the shadow it casts, farther away the higher the hand is lifted
  h.save();
  if (st.shadow === 'hard') { h.translate(3 + p.lift * 2, 3 + p.lift * 2); h.fillStyle = st.line; h.globalAlpha = 0.85; }
  else { const d = st.shadow === 'deep' ? 1.4 : 1; h.translate((2 + p.lift * 3) * d, (3 + p.lift * 6) * d); h.filter = `blur(${(1.5 + p.lift * 2.5) * d}px)`; h.fillStyle = '#000'; h.globalAlpha = 0.3 - p.lift * 0.06; }
  for (const q of parts) h.fill(q);
  narrow(h); sleeveShape(h, st, true);
  h.restore();
  // 2-3. we see the back of the hand, so the thumb is behind it: ink and paint the thumb first, a shade darker,
  // then the palm and fingers over it, so the palm's edge crosses the thumb and not the other way round.
  const front = parts.filter((q) => q !== G.thumb);
  const inkAndPaint = (qs: Path2D[], back: boolean) => {
    // one clean contour round the group: every part inked a line-width wider, then painted over
    h.fillStyle = st.line; h.strokeStyle = st.line; h.lineWidth = st.lw * 2;
    for (const q of qs) { h.fill(q); h.stroke(q); }
    layer(h, s, (o) => {
      o.fillStyle = st.skin; for (const q of qs) o.fill(q);
      o.globalCompositeOperation = 'source-atop';
      if (!plain) paint(o, st, G, p, rng(seed));
      if (back) { o.fillStyle = st.shade; o.globalAlpha = 0.28; o.fillRect(BOX.x, BOX.y, BOX.w, BOX.h); o.globalAlpha = 1; }
      o.globalCompositeOperation = 'source-over';
    });
  };
  inkAndPaint([G.thumb], true);
  if (plain) { inkAndPaint(front, false); cuffAndSleeve(h, s, st, true); h.restore(); return; }
  // the thumbnail, seen from the side, at the tip: covered by the hand when the thumb is tucked
  { const g = G.thumbSegs[1]!, nx = -Math.sin(g.ang), ny = Math.cos(g.ang), tx = g.x1 - Math.cos(g.ang) * 2.6 - nx * 1.6, ty = g.y1 - Math.sin(g.ang) * 2.6 - ny * 1.6; h.strokeStyle = st.line; h.lineWidth = st.lw * 0.7; h.globalAlpha = 0.55; h.beginPath(); h.arc(tx, ty, g.w1 * 0.28, g.ang + 0.6, g.ang + Math.PI * 2 - 0.6, true); h.stroke(); h.globalAlpha = 1; }
  inkAndPaint(front, false);
  // 4. inner lines: where folded fingers meet, the thumb over the palm, nails, knuckle creases
  h.strokeStyle = st.line; h.lineWidth = st.lw * 0.7;
  G.fingers.forEach((f, k) => {
    const g = f.seg;
    if (f.curled && k > 0) { h.globalAlpha = 0.85; h.beginPath(); h.moveTo(g.x0 - g.w0 / 2 + 0.6, g.y1 - g.w1 * 0.1); h.quadraticCurveTo(g.x0 - g.w0 / 2 - 0.3, g.y0 - 4, g.x0 - g.w0 / 2 + 1.5, g.y0 - 1); h.stroke(); }
    if (!f.curled) {
      // a crease at the middle knuckle, and the nail at the tip
      const t = 0.5, cx = g.x0 + (g.x1 - g.x0) * t, cy = g.y0 + (g.y1 - g.y0) * t, nx = -Math.sin(g.ang), ny = Math.cos(g.ang);
      h.globalAlpha = 0.45; h.beginPath(); h.moveTo(cx - nx * g.w1 * 0.25, cy - ny * g.w1 * 0.25); h.lineTo(cx + nx * g.w1 * 0.2, cy + ny * g.w1 * 0.2); h.stroke();
      const tx = g.x1 - Math.cos(g.ang) * 3.2, ty = g.y1 - Math.sin(g.ang) * 3.2;
      h.globalAlpha = 0.55; h.beginPath(); h.arc(tx, ty, g.w1 * 0.3, g.ang + 0.4, g.ang + Math.PI * 2 - 0.4, true); h.stroke();
    }
  });
  h.globalAlpha = 1;
  // the knuckle line, for folded fingers: one soft curve
  if (G.fingers.filter((f) => f.curled).length >= 2) { h.globalAlpha = 0.5; h.lineWidth = st.lw * 0.6; h.beginPath(); h.moveTo(8, 40); h.quadraticCurveTo(21, 38.5, 33, 45); h.stroke(); h.globalAlpha = 1; }
  // 5. cuff and sleeve over the wrist
  cuffAndSleeve(h, s, st);
  h.restore();
}

/** The brushwork inside the contour, one manner per look. Light comes from the upper left. */
function paint(o: CanvasRenderingContext2D, st: HandStyle, G: ReturnType<typeof build>, p: Pose, r: () => number) {
  const rand = (a: number, b: number) => a + (b - a) * r();
  const segs: Seg[] = [...G.fingers.map((f) => f.seg), ...G.thumbSegs];
  const along = (g: Seg, t: number, side: number) => { const nx = -Math.sin(g.ang), ny = Math.cos(g.ang), w = g.w0 + (g.w1 - g.w0) * t; return [g.x0 + (g.x1 - g.x0) * t + nx * side * w * 0.5, g.y0 + (g.y1 - g.y0) * t + ny * side * w * 0.5] as const; };
  // the shadow side of a finger is its right edge (side +1 when pointing up: the normal points right... flip by angle)
  const shadeSide = (g: Seg) => (Math.cos(g.ang + Math.PI / 2) > 0 ? 1 : -1);
  switch (st.mode) {
    case 'engrave': {
      // a blush of warmth, then hatching on the shadow side, denser into the corner
      o.fillStyle = st.warm; o.globalAlpha = 0.35; o.beginPath(); o.ellipse(16, 56, 16, 12, 0, 0, TAU); o.fill();
      o.globalAlpha = 0.42; o.strokeStyle = st.line; o.lineWidth = 0.7;
      for (const g of segs) { if (g.len < 12) continue; const sd = shadeSide(g); for (let t = 0.08; t < 0.95; t += 0.11) { const [ax, ay] = along(g, t, sd * 0.15), [bx, by] = along(g, t + 0.06, sd * 0.95); o.beginPath(); o.moveTo(ax, ay); o.lineTo(bx, by); o.stroke(); } }
      for (let k = 0; k < 13; k++) { const yy = 44 + k * 2.6; o.beginPath(); o.moveTo(26 - k * 0.3, yy + 2); o.lineTo(38, yy - 6); o.stroke(); }
      o.globalAlpha = 0.25; for (let k = 0; k < 8; k++) { const yy = 50 + k * 3; o.beginPath(); o.moveTo(29, yy); o.lineTo(38, yy + 4); o.stroke(); }
      o.globalAlpha = 0.8; o.strokeStyle = st.light; o.lineWidth = 1.4;
      for (const g of segs.slice(0, 4)) { const [ax, ay] = along(g, 0.15, -0.45), [bx, by] = along(g, 0.75, -0.45); o.beginPath(); o.moveTo(ax, ay); o.lineTo(bx, by); o.stroke(); }
      break;
    }
    case 'impasto': {
      // strokes that run along each finger: cream and gold in the light, blue in the shade
      for (const g of segs) for (let k = 0; k < 8; k++) {
        const side = rand(-0.9, 0.9), t = rand(0, 0.7), [ax, ay] = along(g, t, side), [bx, by] = along(g, Math.min(1, t + rand(0.25, 0.45)), side + rand(-0.15, 0.15));
        o.strokeStyle = side * shadeSide(g) > 0.45 ? (r() < 0.7 ? st.shade : mix(st.shade, st.skin, 0.5)) : r() < 0.3 ? st.warm : r() < 0.5 ? st.light : st.skin;
        o.lineWidth = rand(1.8, 3.2); o.globalAlpha = 0.9; o.beginPath(); o.moveTo(ax, ay); o.lineTo(bx, by); o.stroke();
      }
      for (let k = 0; k < 26; k++) {
        const cx = rand(-4, 36), cy = rand(38, 76), a = Math.atan2(cy - 58, cx - 16) + Math.PI / 2, l = rand(5, 9);
        o.strokeStyle = cx > 25 ? (r() < 0.65 ? st.shade : st.skin) : r() < 0.35 ? st.warm : r() < 0.6 ? st.light : st.skin;
        o.lineWidth = rand(2, 3.4); o.globalAlpha = 0.85; o.beginPath(); o.moveTo(cx - Math.cos(a) * l / 2, cy - Math.sin(a) * l / 2); o.quadraticCurveTo(cx + 1.5, cy + 1.5, cx + Math.cos(a) * l / 2, cy + Math.sin(a) * l / 2); o.stroke();
      }
      break;
    }
    case 'woodblock': {
      // one flat block of shade on each part, cut with a clean edge, and nothing else
      o.fillStyle = st.shade;
      for (const g of segs) { const sd = shadeSide(g); const [a0, a1] = along(g, 0, sd * 0.1), [b0, b1] = along(g, 1, sd * 0.1), [c0, c1] = along(g, 1, sd * 1.4), [d0, d1] = along(g, 0, sd * 1.4); o.beginPath(); o.moveTo(a0, a1); o.lineTo(b0, b1); o.lineTo(c0, c1); o.lineTo(d0, d1); o.fill(); }
      o.beginPath(); o.moveTo(24, 40); o.bezierCurveTo(28, 52, 26, 66, 20, 80); o.lineTo(44, 80); o.lineTo(44, 40); o.fill();
      o.fillStyle = st.warm; o.globalAlpha = 0.9; o.beginPath(); o.ellipse(8, 62, 5, 3, -0.3, 0, TAU); o.fill();
      break;
    }
    case 'dots': {
      // light dots on the lit side, violet on the shade side, a few of the complementary orange between
      for (let k = 0; k < 340; k++) {
        const x = rand(-26, 42), y = rand(-6, 80), dark = (x - 6) / 34 + (y - 40) / 120 + rand(-0.35, 0.35);
        o.fillStyle = dark > 0.55 ? st.shade : dark > 0.3 ? (r() < 0.5 ? st.warm : mix(st.shade, st.skin, 0.4)) : dark < -0.1 ? st.light : r() < 0.25 ? '#9fc0e0' : st.skin;
        o.globalAlpha = dark > 0.3 || dark < -0.1 ? 0.9 : 0.45; o.beginPath(); o.arc(x, y, rand(0.6, 1.05), 0, TAU); o.fill();
      }
      break;
    }
    case 'facets': {
      // flat planes, each laid in with short parallel strokes on a slant, warm against cool
      const planes: [number, number][][] = [[[22, 40], [37, 47], [36, 62], [24, 58]], [[24, 58], [36, 62], [31, 76], [20, 76]], [[-4, 44], [8, 40], [6, 60], [-5, 58]], [[8, 58], [22, 56], [20, 76], [5, 76]]];
      const cols = [st.shade, mix(st.shade, '#8aa0c8', 0.45), st.light, st.warm];
      planes.forEach((pl, i) => {
        o.save(); o.beginPath(); pl.forEach(([x, y], k) => (k ? o.lineTo(x, y) : o.moveTo(x, y))); o.closePath(); o.clip();
        o.fillStyle = cols[i]!; o.globalAlpha = 0.5; o.fill();
        o.strokeStyle = cols[i]!; o.lineWidth = 2; o.globalAlpha = 0.6;
        for (let d = -60; d < 90; d += 5.5) { o.beginPath(); o.moveTo(d, 30); o.lineTo(d + 30, 86); o.stroke(); }
        o.restore();
      });
      for (const g of segs) { if (g.len < 12) continue; const sd = shadeSide(g); o.strokeStyle = mix(st.shade, '#8aa0c8', 0.3); o.lineWidth = 2; o.globalAlpha = 0.65; for (let t = 0.12; t < 0.95; t += 0.22) { const [ax, ay] = along(g, t, sd * 0.2), [bx, by] = along(g, t + 0.08, sd * 1); o.beginPath(); o.moveTo(ax, ay); o.lineTo(bx, by); o.stroke(); } }
      break;
    }
    case 'glaze': {
      // a soft fall of light from the left, a warm glow in the palm, a pearl of light on each knuckle
      const gr = o.createLinearGradient(-10, 0, 40, 10); gr.addColorStop(0, st.light); gr.addColorStop(0.45, st.skin); gr.addColorStop(1, st.shade);
      o.fillStyle = gr; o.globalAlpha = 0.9; o.fillRect(BOX.x, BOX.y, BOX.w, BOX.h);
      o.filter = 'blur(3px)'; o.fillStyle = st.warm; o.globalAlpha = 0.45; o.beginPath(); o.ellipse(14, 60, 12, 9, 0, 0, TAU); o.fill();
      o.fillStyle = mix(st.shade, '#3a2e24', 0.35); o.globalAlpha = 0.5; o.beginPath(); o.ellipse(38, 60, 6, 22, 0, 0, TAU); o.fill(); o.filter = 'none';
      o.globalAlpha = 0.95;
      for (const g of segs.slice(0, 4)) { const [px, py] = along(g, g.len > 12 ? 0.82 : 0.6, -0.35); const rg = o.createRadialGradient(px, py, 0, px, py, 2.6); rg.addColorStop(0, '#ffffff'); rg.addColorStop(1, '#ffffff00'); o.fillStyle = rg; o.fillRect(px - 3, py - 3, 6, 6); }
      break;
    }
  }
  o.globalAlpha = 1;
}

/** The cuff and sleeve were drawn wide; the wrist is narrower than the palm, so squeeze them about its middle. */
const narrow = (c: CanvasRenderingContext2D) => { c.translate(18, 76); c.scale(0.8, 1); c.translate(-18, -76); };
function sleeveShape(h: CanvasRenderingContext2D, st: HandStyle, fill = false) {
  h.beginPath();
  if (st.cuff === 'kimono') { h.moveTo(-10, 74); h.lineTo(45, 74); h.lineTo(54, 104); h.lineTo(-18, 104); }
  else { h.moveTo(-6, 76); h.lineTo(41, 76); h.lineTo(42, 102); h.lineTo(-6, 102); }
  h.closePath(); if (fill) h.fill();
}
function cuffAndSleeve(h: CanvasRenderingContext2D, s: number, st: HandStyle, plain = false) {
  // the sleeve, its pattern, fading out: the arm is only suggested
  h.save(); narrow(h);
  layer(h, s, (o) => {
    sleeveShape(o, st); o.fillStyle = st.sleeve; o.fill();
    o.save(); sleeveShape(o, st); o.clip();
    if (plain) { /* a flat sleeve */ }
    else if (st.cuff === 'kimono') { o.strokeStyle = mix(st.sleeve, '#ffffff', 0.35); o.lineWidth = 1; for (let row = 0; row < 4; row++) for (let c = -2; c < 9; c++) { const cx = -16 + c * 9 + (row % 2) * 4.5, cy = 84 + row * 5; for (const r of [4, 2.4]) { o.beginPath(); o.arc(cx, cy, r, Math.PI, 0); o.stroke(); } } }
    if (!plain && st.mode === 'impasto') { for (let k = 0; k < 40; k++) { o.strokeStyle = k % 3 ? mix(st.sleeve, '#0d1a3f', 0.3) : '#3a78c2'; o.lineWidth = 2.2; const x = -6 + (k % 10) * 5, y = 79 + Math.floor(k / 10) * 6; o.beginPath(); o.moveTo(x, y); o.lineTo(x + 2, y + 6); o.stroke(); } }
    if (!plain && st.mode === 'dots') { for (let k = 0; k < 160; k++) { o.fillStyle = k % 4 ? mix(st.sleeve, '#2f6f8f', (k % 3) * 0.25) : st.warm; o.beginPath(); o.arc(-6 + ((k * 37) % 48), 77 + ((k * 13) % 26), 1, 0, TAU); o.fill(); } }
    if (!plain && st.mode === 'facets') { o.fillStyle = mix(st.sleeve, st.trim, 0.35); o.beginPath(); o.moveTo(-6, 82); o.lineTo(14, 78); o.lineTo(10, 102); o.lineTo(-6, 102); o.fill(); o.fillStyle = mix(st.sleeve, '#1c2a3a', 0.35); o.beginPath(); o.moveTo(28, 78); o.lineTo(42, 80); o.lineTo(42, 102); o.lineTo(24, 102); o.fill(); }
    if (!plain && st.mode === 'glaze') { const gr = o.createLinearGradient(-6, 0, 42, 0); gr.addColorStop(0, '#fff3c0'); gr.addColorStop(0.5, st.sleeve); gr.addColorStop(1, '#8a6a20'); o.fillStyle = gr; o.globalAlpha = 0.85; o.fillRect(-20, 74, 80, 30); o.globalAlpha = 1; }
    else if (!plain && st.mode !== 'woodblock') { o.fillStyle = '#ffffff'; o.globalAlpha = 0.14; o.fillRect(-3, 80, 3, 18); o.globalAlpha = 1; }
    o.restore();
    o.strokeStyle = st.line; o.lineWidth = st.lw * 1.4; o.beginPath();
    if (st.cuff === 'kimono') { o.moveTo(-18, 104); o.lineTo(-10, 74); o.lineTo(45, 74); o.lineTo(54, 104); } else { o.moveTo(-6, 102); o.lineTo(-6, 76); o.lineTo(41, 76); o.lineTo(42, 102); }
    o.stroke();
    if (!plain && st.cuff === 'lace') { o.fillStyle = st.trim; o.fillRect(-6, 79, 47, 1.6); }
    o.globalCompositeOperation = 'destination-in';
    const fade = o.createLinearGradient(0, 84, 0, 104); fade.addColorStop(0, '#000'); fade.addColorStop(1, '#0000');
    o.fillStyle = fade; o.fillRect(BOX.x, BOX.y, BOX.w, BOX.h);
  });
  // the cuff over the wrist
  h.lineWidth = st.lw; h.strokeStyle = st.line;
  const ink = () => { h.stroke(); };
  // the plain cursor: one flat band, the look's own colour
  if (plain) { h.beginPath(); h.roundRect(-8, 70, 51, 9, 3); h.fillStyle = st.cuffCol; h.fill(); ink(); h.restore(); return; }
  switch (st.cuff) {
    case 'lace': {
      h.beginPath(); h.moveTo(-8, 80);
      for (let k = 0; k <= 8; k++) h.arc(-6 + k * 6, 72.5 + (k % 2), 3.1, Math.PI, 0);
      h.lineTo(44, 80); h.closePath(); h.fillStyle = st.cuffCol; h.fill(); ink();
      h.globalAlpha = 0.45; h.lineWidth = 0.7; for (let k = 0; k <= 8; k++) { h.beginPath(); h.moveTo(-6 + k * 6, 73); h.lineTo(-5.5 + k * 6, 79); h.stroke(); } h.globalAlpha = 1;
      break;
    }
    case 'roll': {
      h.beginPath(); h.roundRect(-8, 70, 51, 10, 5); h.fillStyle = st.cuffCol; h.fill(); ink();
      h.strokeStyle = mix(st.cuffCol, '#8a5a10', 0.5); h.lineWidth = 1.6; for (let k = 0; k < 8; k++) { h.beginPath(); h.moveTo(-4 + k * 6, 72); h.lineTo(-2 + k * 6, 78); h.stroke(); }
      break;
    }
    case 'kimono': {
      h.beginPath(); h.moveTo(-9, 71); h.lineTo(44, 71); h.lineTo(45, 77); h.lineTo(-10, 77); h.closePath(); h.fillStyle = st.cuffCol; h.fill(); ink();
      h.fillStyle = '#d96c4a'; h.fillRect(-9.5, 75, 54, 2);
      break;
    }
    case 'dotband': {
      h.beginPath(); h.roundRect(-7, 71, 49, 8, 3); h.fillStyle = st.cuffCol; h.fill(); ink();
      for (let k = 0; k < 40; k++) { h.fillStyle = k % 2 ? st.warm : '#e0823a'; h.beginPath(); h.arc(-5 + (k % 20) * 2.4, 73.5 + Math.floor(k / 20) * 3, 0.9, 0, TAU); h.fill(); }
      break;
    }
    case 'shirt': {
      h.beginPath(); h.moveTo(-8, 70); h.lineTo(43, 72); h.lineTo(43, 81); h.lineTo(-8, 80); h.closePath(); h.fillStyle = st.cuffCol; h.fill(); ink();
      h.fillStyle = mix(st.cuffCol, '#8aa0c8', 0.4); h.beginPath(); h.moveTo(18, 71); h.lineTo(43, 72); h.lineTo(43, 81); h.lineTo(22, 80.5); h.fill();
      h.fillStyle = st.line; h.beginPath(); h.arc(35, 76, 1.4, 0, TAU); h.fill();
      break;
    }
    case 'ermine': {
      h.beginPath(); h.moveTo(-9, 79); h.bezierCurveTo(-8, 69, 44, 68, 44, 79); h.closePath(); h.fillStyle = st.cuffCol; h.fill(); h.lineWidth = st.lw * 0.8; ink();
      h.fillStyle = '#1c1a1f'; for (const [dx, dy] of [[2, 75], [12, 73], [22, 73], [32, 75], [7, 78], [27, 78]] as const) { h.beginPath(); h.moveTo(dx, dy - 2); h.lineTo(dx + 1.2, dy + 1.5); h.lineTo(dx - 1.2, dy + 1.5); h.fill(); }
      break;
    }
  }
  h.restore();
}

// ---------- motion: springs between poses ----------
/** What the hand does, and how fast. k is the spring's stiffness, z its damping (1 = no bounce, lower = more). */
export const TRANSITIONS = {
  reach: { to: 'reach', k: 420, z: 0.6, note: 'near a piece: the fingers half close, ready to take it' },
  hover: { to: 'point', k: 520, z: 0.55, note: 'over something you can press: the finger rises with a small wobble, about 0.15 s' },
  leave: { to: 'idle', k: 220, z: 0.85, note: 'off it again: the hand relaxes slowly, no bounce' },
  press: { to: 'press', k: 1800, z: 0.9, note: 'press: the hand dips to the canvas, the finger bends, the shadow tightens, a ring of paint spreads from the tip. A kick on top so it lands in 0.05 s' },
  release: { to: 'point', k: 650, z: 0.32, note: 'release: it springs back past rest and settles, the bounce that says it worked' },
  grab: { to: 'grab', k: 900, z: 0.65, note: 'pick up a piece: the fingers close one after the other, little finger first' },
  drag: { to: 'grab', k: 300, z: 0.7, note: 'carrying: the hand leans into the motion and is lifted higher; it swings back when it stops' },
  drop: { to: 'open', k: 520, z: 0.38, note: 'let go: the fingers spring open, past straight, then settle; three drops of paint land' },
  wait: { to: 'idle', k: 260, z: 0.7, note: 'still for 2.5 s: the fingers drum, little finger to index, every 1.8 s, and the hand taps' },
} as const;
export type Phase = keyof typeof TRANSITIONS;
export interface HandInput { x: number; y: number; down: boolean; over: 'button' | 'piece' | null }

export class HandRig {
  v: number[] = toVec(POSES.idle); vel: number[] = this.v.map(() => 0);
  phase: Phase = 'leave'; t = 0; still = 0; since = 0;
  x = 0; y = 0; vx = 0; vy = 0;
  private wasDown = false; holding = false;
  /** Breathing and drumming while still. The game's cursor turns them off, so that a resting hand costs nothing. */
  ambient = true;
  /** Paint marks left by presses and drops; drawFx draws them, they fade in 0.4 s. */
  fx: { kind: 'ring' | 'drops'; x: number; y: number; age: number }[] = [];
  get pose(): Pose { return fromVec(this.v); }
  update(dt: number, inp: HandInput) {
    const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;
    // pointer velocity, smoothed, for the lean
    const ivx = (inp.x - this.x) / Math.max(dt, 1e-4), ivy = (inp.y - this.y) / Math.max(dt, 1e-4);
    this.vx += (ivx - this.vx) * Math.min(1, dt * 14); this.vy += (ivy - this.vy) * Math.min(1, dt * 14);
    const moved = Math.hypot(inp.x - this.x, inp.y - this.y) > 0.5; this.x = inp.x; this.y = inp.y;
    this.t += dt; this.since += dt; this.still = moved || inp.down ? 0 : this.still + dt;
    // which phase are we in
    let next: Phase = this.phase;
    if (inp.down && !this.wasDown) { this.holding = inp.over !== 'button'; next = this.holding ? 'grab' : 'press'; if (!this.holding) { this.kick(7, -2.2); this.fx.push({ kind: 'ring', x: inp.x, y: inp.y, age: 0 }); } }
    else if (inp.down) { if (this.holding && Math.hypot(this.vx, this.vy) > 40) next = 'drag'; }
    else if (this.wasDown) { next = this.holding ? 'drop' : 'release'; if (this.holding) this.fx.push({ kind: 'drops', x: inp.x, y: inp.y, age: 0 }); this.holding = false; }
    else if ((this.phase === 'release' || this.phase === 'drop') && this.since < 0.45) { /* let the bounce finish */ }
    else if (inp.over === 'button') next = 'hover';
    else if (inp.over === 'piece') next = 'reach';
    else if (this.ambient && this.still > 2.5) next = 'wait';
    else next = 'leave';
    if (next !== this.phase) { this.phase = next; this.since = 0; }
    this.wasDown = inp.down;
    for (const f of this.fx) f.age += dt; this.fx = this.fx.filter((f) => f.age < 0.45);
    const tr = TRANSITIONS[this.phase], target = toVec(POSES[tr.to]);
    // living touches on top of the target pose
    const breathe = Math.sin(this.t * 1.4);
    if (this.ambient && (this.phase === 'leave' || this.phase === 'wait')) { target[6]! += breathe * 0.025; target[4]! += breathe * 0.05; }
    if (this.phase === 'wait') {
      const c = (this.t % 1.8) / 1.8;
      for (let k = 1; k <= 3; k++) { const at = 0.12 + (3 - k) * 0.09, d = (c - at) / 0.06; target[k] = 0.12 + 0.85 * Math.exp(-d * d); }
      const d0 = (c - 0.39) / 0.06; target[0] = 0.08 + 0.7 * Math.exp(-d0 * d0);
      // the index lands hardest: the whole hand dips with it
      target[8] = 1 - 0.5 * Math.exp(-d0 * d0); target[6]! += 0.05 * Math.exp(-d0 * d0);
    }
    if (this.phase === 'drag' || this.phase === 'grab') {
      target[6]! += Math.max(-0.45, Math.min(0.45, this.vx * 0.0011));
      target[7]! = 1 + Math.max(-0.05, Math.min(0.05, -this.vy * 0.00008));
      target[8] = this.phase === 'drag' ? 1.6 : 0.6;
    }
    // grabbing closes the little finger first: stagger by delaying each finger's target
    if (this.phase === 'grab') for (let k = 0; k < 4; k++) if (this.since < (3 - k) * 0.035) target[k] = this.v[k]!;
    const w = Math.sqrt(tr.k), c = 2 * tr.z * w;
    for (let s = 0; s < n; s++) for (let i = 0; i < this.v.length; i++) {
      const a = tr.k * (target[i]! - this.v[i]!) - c * this.vel[i]!;
      this.vel[i]! += a * h; this.v[i]! += this.vel[i]! * h;
    }
  }
  /** Less motion: straight to the pose, no swing, no overshoot. Call after update. */
  settle() { this.v = toVec(POSES[TRANSITIONS[this.phase].to]); this.vel = this.v.map(() => 0); this.fx = []; }
  /** Nothing left to move: the springs have landed and the paint marks have faded. */
  resting(): boolean {
    if (this.fx.length || this.phase === 'drag' || this.phase === 'grab' || ((this.phase === 'release' || this.phase === 'drop') && this.since < 0.45)) return false;
    const target = toVec(POSES[TRANSITIONS[this.phase].to]);
    return this.v.every((x, i) => Math.abs(x - target[i]!) < 0.004 && Math.abs(this.vel[i]!) < 0.03);
  }
  /** A nudge on the springs' velocity (Game Developer's "springs explained"): a press lands at once without new motion code. */
  kick(squashV: number, liftV: number) { this.vel[7]! -= squashV * 0.06; this.vel[8]! += liftV; this.vel[0]! += 3; }
}

/** The marks a press or a drop leaves: a ring of the look's paint, or three drops flung out. */
export function drawFx(h: CanvasRenderingContext2D, fx: HandRig['fx'], st: HandStyle, s = 1) {
  for (const f of fx) {
    const t = f.age / 0.45, e = 1 - (1 - t) ** 3;
    h.save(); h.globalAlpha = (1 - t) * 0.9;
    if (f.kind === 'ring') {
      h.strokeStyle = st.dab; h.lineWidth = (4 - 3 * t) * s; h.beginPath(); h.arc(f.x, f.y, (5 + 20 * e) * s, 0, TAU); h.stroke();
      h.strokeStyle = st.line; h.globalAlpha *= 0.4; h.lineWidth = 1 * s; h.beginPath(); h.arc(f.x, f.y, (3 + 13 * e) * s, 0, TAU); h.stroke();
    } else {
      h.fillStyle = st.dab;
      h.globalAlpha = Math.min(1, (1 - t) * 1.6);
      for (let k = 0; k < 3; k++) { const a = Math.PI * (0.15 + k * 0.35), d = (14 + 16 * e) * s, px = f.x + 14 * s + Math.cos(a) * d, py = f.y + 30 * s + Math.sin(a) * d * 0.45; h.fillStyle = st.dab; h.beginPath(); h.ellipse(px, py, (5 - 2 * t) * s, (3.6 - 1.4 * t) * s, a, 0, TAU); h.fill(); h.strokeStyle = st.line; h.lineWidth = 0.8 * s; h.stroke(); }
    }
    h.restore();
  }
}

/** A jigsaw piece held in the hand, hanging from the fingertip and swinging with it. */
export function drawPiece(h: CanvasRenderingContext2D, x: number, y: number, s: number, tilt: number, lift: number, st: HandStyle, fill: string) {
  h.save(); h.translate(x, y); h.scale(s, s); h.rotate(tilt * 0.6);
  const p = new Path2D(), a = 34, x0 = -6, y0 = 6;
  p.moveTo(x0, y0); p.lineTo(x0 + 12, y0); p.arc(x0 + a / 2, y0 - 1, 5.5, Math.PI * 0.8, Math.PI * 0.2, false); p.lineTo(x0 + a, y0);
  p.lineTo(x0 + a, y0 + 12); p.arc(x0 + a + 1, y0 + a / 2, 5.5, Math.PI * 1.3, Math.PI * 0.7, false); p.lineTo(x0 + a, y0 + a);
  p.lineTo(x0, y0 + a); p.lineTo(x0, y0 + 22); p.arc(x0 + 1, y0 + a / 2, 5.5, Math.PI * 0.7, Math.PI * 1.3, true); p.closePath();
  h.save(); h.translate(2 + lift * 4, 3 + lift * 7); h.filter = `blur(${2 + lift * 2}px)`; h.globalAlpha = 0.28; h.fillStyle = '#000'; h.fill(p); h.restore();
  h.fillStyle = fill; h.fill(p);
  h.save(); h.clip(p); h.globalAlpha = 0.35; h.strokeStyle = '#ffffff'; h.lineWidth = 3; for (let k = -40; k < 40; k += 7) { h.beginPath(); h.moveTo(x0 + k, y0 + a); h.lineTo(x0 + k + a, y0); h.stroke(); } h.restore();
  h.strokeStyle = st.line; h.lineWidth = st.lw; h.stroke(p);
  h.restore();
}

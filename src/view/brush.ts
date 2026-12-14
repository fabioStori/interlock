// The brush that the backdrops are painted with, stroke by stroke on a canvas.
// The painters themselves are in painters.ts.

export type Palette = readonly string[];
export type Rgb = [number, number, number];
/** Spots for the drifting layer, as fractions of the width and height: stars to twinkle, a window to shine. */
export interface Marks { lights: { x: number; y: number; r: number }[] }
export type Painter = (b: Brush, p: Palette) => Marks;
export const TAU = Math.PI * 2;

export function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rgbOf = (hex: string): Rgb => { const n = parseInt(hex.slice(1, 7), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export const hexOf = ([r, g, b]: Rgb): string => '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
export const mix = (a: string, b: string, t: number): string => { const x = rgbOf(a), y = rgbOf(b); return hexOf([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]); };
export const lightness = (hex: string): number => { const [r, g, b] = rgbOf(hex); return 0.299 * r + 0.587 * g + 0.114 * b; };

/** One canvas and the tools to paint on it. Lengths are in units: a thousandth of the canvas's diagonal size. */
export class Brush {
  readonly g: CanvasRenderingContext2D;
  readonly w: number;
  readonly h: number;
  readonly u: number;
  readonly r: () => number;
  /** The thinnest a bristle goes, in the canvas's own units. */
  minLine = 0.6;
  constructor(g: CanvasRenderingContext2D, w: number, h: number, seed: number) {
    this.g = g; this.w = w; this.h = h; this.u = Math.sqrt(w * h) / 1000; this.r = rng(seed);
  }
  /** Between a and b. */
  rand(a = 0, b = 1): number { return a + (b - a) * this.r(); }
  pick<T>(xs: readonly T[]): T { return xs[Math.floor(this.r() * xs.length)]!; }
  /** A colour nudged a little lighter or darker and off its hue. */
  vary(hex: string, amount = 14): string {
    const [r, g, b] = rgbOf(hex), l = (this.r() - 0.5) * amount * 2, d = amount * 0.45;
    return hexOf([r + l + (this.r() - 0.5) * d, g + l + (this.r() - 0.5) * d, b + l + (this.r() - 0.5) * d]);
  }
  fill(style: string | CanvasGradient, alpha = 1): void {
    const { g } = this; g.globalAlpha = alpha; g.fillStyle = style; g.fillRect(0, 0, this.w, this.h); g.globalAlpha = 1;
  }
  linear(x0: number, y0: number, x1: number, y1: number, stops: [number, string][]): CanvasGradient {
    const gr = this.g.createLinearGradient(x0, y0, x1, y1);
    for (const [t, c] of stops) gr.addColorStop(t, c);
    return gr;
  }
  radial(x: number, y: number, r: number, stops: [number, string][]): CanvasGradient {
    const gr = this.g.createRadialGradient(x, y, 0, x, y, r);
    for (const [t, c] of stops) gr.addColorStop(t, c);
    return gr;
  }
  /** A loaded brush dragged along a line: several bristles, each a slightly different colour, thinning at the ends. */
  stroke(x: number, y: number, angle: number, len: number, width: number, color: string, alpha = 0.8, bend = 0, bristles = 5): void {
    const { g } = this, c = Math.cos(angle), s = Math.sin(angle), nx = -s, ny = c;
    const x0 = x - (c * len) / 2, y0 = y - (s * len) / 2, x1 = x + (c * len) / 2, y1 = y + (s * len) / 2;
    g.lineCap = 'round';
    g.lineWidth = Math.max(this.minLine, (width / bristles) * 1.9);
    for (let k = 0; k < bristles; k++) {
      const o = (bristles === 1 ? 0 : k / (bristles - 1) - 0.5) * width, t0 = this.r() * 0.18, t1 = 1 - this.r() * 0.22;
      const ax = x0 + (x1 - x0) * t0 + nx * o, ay = y0 + (y1 - y0) * t0 + ny * o, bx = x0 + (x1 - x0) * t1 + nx * o, by = y0 + (y1 - y0) * t1 + ny * o;
      g.globalAlpha = alpha * (0.55 + this.r() * 0.45);
      g.strokeStyle = this.vary(color, 10);
      g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo((ax + bx) / 2 + nx * bend, (ay + by) / 2 + ny * bend, bx, by); g.stroke();
    }
    g.globalAlpha = 1;
  }
  /** A stroke along a path of points, its bristles following each bend. */
  trail(pts: readonly [number, number][], width: number, color: string, alpha = 0.8, bristles = 5): void {
    if (pts.length < 2) return;
    const { g } = this, n = pts.length;
    const normals = pts.map((_, i) => { const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(n - 1, i + 1)]!, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l] as const; });
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.lineWidth = Math.max(this.minLine, (width / bristles) * 1.9);
    for (let k = 0; k < bristles; k++) {
      const o = (bristles === 1 ? 0 : k / (bristles - 1) - 0.5) * width, from = Math.floor(this.r() * n * 0.15), to = n - Math.floor(this.r() * n * 0.2);
      if (to - from < 2) continue;
      g.globalAlpha = alpha * (0.55 + this.r() * 0.45);
      g.strokeStyle = this.vary(color, 10);
      g.beginPath();
      for (let i = from; i < to; i++) { const [px, py] = pts[i]!, [qx, qy] = normals[i]!; if (i === from) g.moveTo(px + qx * o, py + qy * o); else g.lineTo(px + qx * o, py + qy * o); }
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  dot(x: number, y: number, r: number, color: string, alpha = 1): void {
    const { g } = this; g.globalAlpha = alpha; g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
  }
  shape(pts: readonly [number, number][], color: string | CanvasGradient, alpha = 1): void {
    const { g } = this; g.globalAlpha = alpha; g.fillStyle = color; g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath(); g.fill(); g.globalAlpha = 1;
  }
  /** The weave of the canvas, or the grain of paper, laid over everything. */
  grain(strength = 0.08, size = 2): void {
    const t = document.createElement('canvas'), n = 96; t.width = t.height = n;
    const tg = t.getContext('2d')!, img = tg.createImageData(n, n);
    for (let i = 0; i < n * n; i++) { const v = this.r() * 255; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
    tg.putImageData(img, 0, 0);
    const { g } = this, pat = g.createPattern(t, 'repeat')!;
    pat.setTransform(new DOMMatrix().scale(size * Math.max(1, this.u)));
    g.globalCompositeOperation = 'overlay'; g.globalAlpha = strength; g.fillStyle = pat; g.fillRect(0, 0, this.w, this.h);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  vignette(color = '#000', strength = 0.35): void {
    const { w, h } = this, c = rgbOf(color);
    this.fill(this.radial(w / 2, h / 2, Math.hypot(w, h) / 2, [[0.55, `rgba(${c},0)`], [1, `rgba(${c},${strength})`]]));
  }
}


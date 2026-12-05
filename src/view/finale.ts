// The flourish once a painting is varnished: a quick pop in the painting's own colours, with the painter's touch and how it went.
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { sounds } from '../audio/sounds';

export type Theme = 'stars' | 'petals' | 'light' | 'footlights' | 'candle' | 'confetti';
export interface Flourish {
  theme: Theme;
  /** 0 none, 1 after a boss painting, 2 for the last painting of a campaign. */
  fireworks: 0 | 1 | 2;
  /** No grey holes. */
  gold?: boolean;
  /** No mistakes. */
  clean?: boolean;
}

/** The look of the flourish, from a campaign's tag and the painting's own tags, the first that has one. */
export function themeOf(tags: readonly (string | null | undefined)[]): Theme {
  for (const t of tags) {
    if (t === 'vangogh') return 'stars';
    if (t === 'hokusai' || t === 'japan') return 'petals';
    if (t === 'degas') return 'footlights';
    if (t === 'masters') return 'candle';
    if (t === 'monet' || t === 'cezanne' || t === 'modern' || t === 'water') return 'light';
  }
  return 'confetti';
}

/** How long the flourish holds the screen before the result shows: short, a little longer for a boss and the last painting. */
export const leadOf = (f: Flourish): number => (f.fireworks === 2 ? 1.7 : f.fireworks ? 1.2 : 0.9);

let textures: Record<'glow' | 'petal' | 'star' | 'band' | 'ring', Texture> | null = null;
function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  return c;
}
const tex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => Texture.from(canvas(w, h, draw));
function made(): NonNullable<typeof textures> {
  return (textures ??= {
    glow: tex(64, 64, (g) => {
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, 'rgba(255,255,255,1)');
      r.addColorStop(0.35, 'rgba(255,255,255,0.45)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
    }),
    petal: tex(32, 32, (g) => {
      g.fillStyle = '#fff';
      g.beginPath();
      g.moveTo(16, 3);
      g.bezierCurveTo(29, 10, 25, 26, 16, 29);
      g.bezierCurveTo(7, 26, 3, 10, 16, 3);
      g.fill();
    }),
    star: tex(64, 64, (g) => {
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 14);
      r.addColorStop(0, 'rgba(255,255,255,0.9)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
      g.fillStyle = '#fff';
      for (const [w, h] of [[3, 30], [30, 3]] as const) {
        g.beginPath();
        g.moveTo(32 - w, 32); g.lineTo(32, 32 - h); g.lineTo(32 + w, 32); g.lineTo(32, 32 + h);
        g.fill();
      }
    }),
    band: tex(128, 4, (g) => {
      const r = g.createLinearGradient(0, 0, 128, 0);
      r.addColorStop(0, 'rgba(255,255,255,0)');
      r.addColorStop(0.42, 'rgba(255,255,255,0.55)');
      r.addColorStop(0.5, 'rgba(255,255,255,1)');
      r.addColorStop(0.58, 'rgba(255,255,255,0.55)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 128, 4);
    }),
    ring: tex(128, 128, (g) => {
      const r = g.createRadialGradient(64, 64, 40, 64, 64, 64);
      r.addColorStop(0, 'rgba(255,255,255,0)');
      r.addColorStop(0.7, 'rgba(255,255,255,0.9)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 128, 128);
    }),
  });
}

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
/** Rays from the middle, in turn in the painting's colours, fading out at the rim. */
function raysTexture(colors: readonly number[]): Texture {
  const n = 18, size = 512, m = size / 2;
  return Texture.from(canvas(size, size, (g) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = a + (Math.PI * 2) / n / 2;
      g.fillStyle = hex(light(colors[i % colors.length]!, 0.3));
      g.beginPath(); g.moveTo(m, m); g.arc(m, m, m, a, b); g.closePath(); g.fill();
    }
    g.globalCompositeOperation = 'destination-in';
    const r = g.createRadialGradient(m, m, 0, m, m, m);
    r.addColorStop(0, 'rgba(0,0,0,0.2)');
    r.addColorStop(0.3, 'rgba(0,0,0,1)');
    r.addColorStop(0.75, 'rgba(0,0,0,0.6)');
    r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, size, size);
  }));
}

interface Bit {
  s: Sprite; x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number; spin: number;
  /** Pull downward, in world units a second squared. */
  fall: number; drag: number;
  /** Sideways sway, and twinkle. */
  sway: number; twinkle: number; phase: number;
  peak: number;
  /** Grows as it lives, for rings. */
  grow: number;
  /** Seconds before it shows. */
  wait: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
/** Part way to white. */
const light = (c: number, k = 0.5) => {
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255, m = (v: number) => Math.round(v + (255 - v) * k);
  return (m(r) << 16) | (m(g) << 8) | m(b);
};
/** The liveliest of a painting's colours, so the rays are not all brown. */
function vivid(colors: readonly number[]): number[] {
  const sat = (c: number) => { const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255; return Math.max(r, g, b) - Math.min(r, g, b); };
  const list = [...colors].sort((a, b) => sat(b) - sat(a)).slice(0, 4);
  return list.length ? list : [0xffd04a, 0xff7a6a, 0x8fd0ff];
}

export class Finale {
  /** Behind the painting, out over the table. */
  readonly back = new Container();
  /** Over the painting and beyond it. */
  readonly layer = new Container();
  /** Kept inside the painting's outline. */
  readonly inside = new Container();
  private bits: Bit[] = [];
  private t = 0;
  private readonly lead: number;
  private readonly s: number;
  private readonly tex = made();
  private readonly rays: Sprite;
  private readonly flash: Graphics;
  private sweep: Sprite | null = null;
  private bursts: number[] = [];
  private shone = false;

  private readonly w: number;
  private readonly h: number;
  private readonly colors: number[];
  private readonly f: Flourish;
  /** Centres of the cells showing faces and trees, in world units. */
  private readonly marks: { face: [number, number][]; tree: [number, number][] };

  constructor(w: number, h: number, colors: readonly number[], f: Flourish, marks: { face: [number, number][]; tree: [number, number][] }) {
    this.w = w; this.h = h; this.colors = vivid(colors); this.f = f; this.marks = marks;
    this.layer.addChild(this.inside);
    this.lead = leadOf(f);
    this.s = Math.max(0.6, Math.min(w, h) / 600);
    const r = (this.rays = new Sprite(raysTexture(this.colors)));
    r.anchor.set(0.5);
    r.position.set(w / 2, h / 2);
    r.alpha = 0;
    this.back.addChild(r);
    this.flash = new Graphics().rect(0, 0, w, h).fill(0xffffff);
    this.flash.blendMode = 'add';
    this.flash.alpha = 0;
    this.inside.addChild(this.flash);
    if (f.fireworks) this.bursts = f.fireworks === 2 ? [0.12, 0.45, 0.8] : [0.15];
    if (f.gold) {
      const b = (this.sweep = new Sprite(this.tex.band));
      b.anchor.set(0.5);
      b.blendMode = 'add';
      b.tint = 0xffe2a0;
      b.alpha = 0;
      b.rotation = 0.38;
      b.width = Math.max(320, w * 0.45);
      b.height = Math.hypot(w, h) * 1.3;
      this.inside.addChild(b);
    }
    sounds.glint();
    this.pop();
  }

  /** How much bigger the painting shows just now: a punch, then a quick settle. */
  get zoom(): number {
    const t = this.t, peak = this.f.fireworks ? 0.085 : 0.065;
    if (t < 0.1) { const k = t / 0.1; return 1 + peak * k * (2 - k); }
    return 1 + peak * Math.exp(-(t - 0.1) * 9) * Math.cos((t - 0.1) * 17);
  }

  private bit(tex: Texture, x: number, y: number, o: Partial<Bit> & { tint: number; add?: boolean; parent?: Container }): Bit {
    const s = new Sprite(tex);
    s.anchor.set(0.5);
    s.tint = o.tint;
    if (o.add !== false) s.blendMode = 'add';
    (o.parent ?? this.layer).addChild(s);
    const max = o.max ?? 0.8;
    const b: Bit = { s, x, y, vx: 0, vy: 0, life: max, max, size: 1, spin: 0, fall: 0, drag: 1, sway: 0, twinkle: 0, phase: Math.random() * 6.3, peak: 1, grow: 0, wait: 0, ...o };
    s.position.set(x, y);
    s.scale.set(0);
    this.bits.push(b);
    return b;
  }

  /** Everything at once: colour flies off the frame, light falls on the subjects, and the painter's touch. */
  private pop(): void {
    const { w, h, s, colors } = this, n = this.f.fireworks ? 54 : 40;
    const shape = this.f.theme === 'stars' || this.f.theme === 'candle' ? this.tex.star : this.f.theme === 'petals' || this.f.theme === 'confetti' ? this.tex.petal : this.tex.glow;
    for (let i = 0; i < n; i++) {
      // A point on the frame, flung outward.
      const k = (i / n + rand(-0.01, 0.01)) * 2 * (w + h);
      const [x, y, nx, ny] = k < w ? [k, 0, 0, -1] : k < w + h ? [w, k - w, 1, 0] : k < 2 * w + h ? [w - (k - w - h), h, 0, 1] : [0, h - (k - 2 * w - h), -1, 0];
      const v = rand(260, 520) * s, a = Math.atan2(ny, nx) + rand(-0.7, 0.7);
      this.bit(shape, x, y, {
        tint: Math.random() < 0.18 ? 0xffffff : light(pick(colors), 0.2), add: shape !== this.tex.petal, size: rand(0.45, 0.8) * s * (shape === this.tex.glow ? 1 : 0.9),
        max: rand(0.5, 0.8), vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 4.5, fall: 120, spin: rand(-9, 9),
      });
    }
    this.bit(this.tex.ring, w / 2, h / 2, { tint: light(colors[0]!, 0.5), size: (Math.max(w, h) / 128) * 0.5, grow: 2.2, max: 0.45, peak: 0.7 });
    for (const [x, y] of this.marks.face.slice(0, 8)) this.bit(this.tex.glow, x, y, { tint: 0xfff0dc, size: 2.4 * s, max: 0.8, peak: 0.35, parent: this.inside });
    for (const [x, y] of this.marks.tree.slice(0, 8)) {
      this.bit(this.tex.petal, x + rand(-30, 30), y + rand(-20, 20), { tint: pick([0x9fd27a, 0xc8e08a, 0x6fae5a]), add: false, size: rand(0.4, 0.6) * s, max: rand(0.6, 0.9), vx: rand(-90, 90), vy: rand(-120, -40), fall: 260, spin: rand(-6, 6), peak: 0.9 });
    }
    this.touch();
  }

  /** The painter's own touch, quick. */
  private touch(): void {
    const { w, h, s } = this;
    switch (this.f.theme) {
      case 'stars': // stars wink on across the sky
        for (let i = 0; i < 9; i++) this.bit(this.tex.star, rand(0.08, 0.92) * w, rand(0.05, 0.55) * h, { tint: pick([0xffe27a, 0xfff4c0, 0xbfd8ff, 0xffd04a]), size: rand(1, 1.7) * s, max: rand(0.5, 0.8), spin: rand(-3, 3), twinkle: 18, wait: i * 0.04 });
        break;
      case 'petals': // a gust of blossom across the painting
        for (let i = 0; i < 18; i++) this.bit(this.tex.petal, -rand(0, 0.3) * w, rand(0, 1) * h, { tint: pick([0xffc4d4, 0xffe2ea, 0xfff4f6, 0xf7a8be]), add: false, size: rand(0.8, 1.3) * s, max: rand(0.7, 0.9), vx: rand(1.4, 2) * w, vy: rand(-60, 60), sway: 40, spin: rand(-6, 6), peak: 0.95, wait: rand(0, 0.15) });
        break;
      case 'light': // sunlight dapples the painting
        for (let i = 0; i < 10; i++) this.bit(this.tex.glow, rand(0, w), rand(0, h), { tint: Math.random() < 0.5 ? 0xfff6d8 : light(pick(this.colors), 0.6), size: rand(1.6, 3) * s, max: rand(0.5, 0.8), peak: rand(0.25, 0.4), parent: this.inside, wait: rand(0, 0.2) });
        break;
      case 'footlights': { // the footlights come up
        const glow = this.bit(this.tex.glow, w / 2, h + 10, { tint: 0xffb24a, size: 0, max: this.lead, peak: 0.5, parent: this.inside });
        glow.s.width = w * 1.6; glow.s.height = h * 0.8;
        for (let i = 0; i < 12; i++) this.bit(this.tex.glow, rand(0.05, 0.95) * w, h + rand(-5, 10), { tint: pick([0xffc46b, 0xffe2a8, 0xffa040]), size: rand(0.5, 0.9) * s, max: rand(0.5, 0.8), vy: -rand(500, 800) * s, drag: 2, twinkle: 12, wait: rand(0, 0.15) });
        break;
      }
      case 'candle': // a warm glow swells and goes
        this.bit(this.tex.glow, w / 2, h / 2, { tint: 0xffb060, size: (Math.max(w, h) / 64) * 1.3, max: this.lead, peak: 0.3, parent: this.inside });
        break;
      case 'confetti':
        for (let i = 0; i < 20; i++) this.bit(this.tex.petal, rand(0, 1) * w, -rand(0, 40), { tint: light(pick(this.colors), 0.25), add: false, size: rand(0.55, 0.9) * s, max: rand(0.6, 0.9), vx: rand(-80, 80), vy: rand(400, 700) * s, drag: 1.5, spin: rand(-12, 12) });
        break;
    }
  }

  private firework(): void {
    const { w, h, s } = this, x = rand(0.2, 0.8) * w, y = rand(0.15, 0.45) * h;
    const base = pick([0xffd04a, 0xff7a6a, 0x8fd0ff, 0xc8a0ff, ...this.colors.map((c) => light(c, 0.35))]);
    const n = 36, speed = rand(520, 640) * s;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.08, 0.08), v = speed * rand(0.8, 1.05);
      this.bit(this.tex.glow, x, y, { tint: Math.random() < 0.2 ? 0xffffff : base, size: rand(0.4, 0.6) * s, max: rand(0.55, 0.75), vx: Math.cos(a) * v, vy: Math.sin(a) * v, fall: 220, drag: 3.5, twinkle: 18 });
    }
    this.bit(this.tex.ring, x, y, { tint: base, size: 0.6 * s, grow: 7 * s, max: 0.35, peak: 0.8 });
    sounds.burst();
  }

  private shine(): void {
    // A clean painting: light runs round its edge.
    const { w, h, s } = this, n = 16;
    for (let i = 0; i < n; i++) {
      const k = (i / n) * 2 * (w + h);
      const [x, y] = k < w ? [k, 0] : k < w + h ? [w, k - w] : k < 2 * w + h ? [w - (k - w - h), h] : [0, h - (k - 2 * w - h)];
      this.bit(this.tex.star, x, y, { tint: 0xffffff, size: rand(0.7, 1) * s, max: 0.45, spin: 2, peak: 0.95, wait: 0.1 + i * 0.02 }); // they light up in turn
    }
  }

  /** True once nothing is left to show. */
  update(dt: number): boolean {
    this.t += dt;
    const t = this.t, L = this.lead;
    // A white flash on the painting, and the rays swing out behind it.
    this.flash.alpha = Math.max(0, 0.5 * (1 - t / 0.22));
    const grow = Math.min(1, t / 0.18), out = Math.min(1, Math.max(0, (L - t) / 0.3));
    this.rays.alpha = (this.f.fireworks ? 0.62 : 0.48) * grow * out;
    const r = Math.max(this.w, this.h) * (1.5 + 0.25 * grow * (2 - grow));
    this.rays.width = this.rays.height = r * 2;
    this.rays.rotation = t * 0.9;
    while (this.bursts.length && t >= this.bursts[0]!) { this.bursts.shift(); this.firework(); }
    if (!this.shone && this.f.clean) { this.shone = true; this.shine(); }
    if (this.sweep) {
      const k = Math.min(1, Math.max(0, (t - 0.05) / 0.5)), ease = k * k * (3 - 2 * k);
      this.sweep.position.set(-this.w * 0.35 + ease * this.w * 1.7, this.h / 2);
      this.sweep.alpha = Math.sin(k * Math.PI) * 0.7;
      if (k >= 1) { this.sweep.destroy(); this.sweep = null; }
    }
    this.bits = this.bits.filter((b) => {
      if (b.wait > 0) { b.wait -= dt; return true; }
      b.life -= dt;
      if (b.life <= 0) { b.s.destroy(); return false; }
      const age = b.max - b.life, k = b.life / b.max;
      b.vy += b.fall * dt;
      const d = Math.exp(-dt * b.drag);
      b.vx *= d; b.vy *= d;
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.s.position.set(b.x + Math.sin(age * 6 + b.phase) * b.sway * 0.4, b.y);
      b.s.rotation += b.spin * dt;
      const fade = Math.min(1, age / 0.06, k / 0.4);
      b.s.alpha = b.peak * fade * (b.twinkle ? 0.65 + 0.35 * Math.sin(age * b.twinkle + b.phase) : 1);
      if (b.size) b.s.scale.set(b.size * (b.grow ? 1 + b.grow * (1 - k) : 0.5 + 0.5 * Math.min(1, age / 0.08)));
      return true;
    });
    return t > L && !this.bits.length && !this.sweep && !this.bursts.length;
  }

  destroy(): void {
    const t = this.rays.texture;
    this.back.destroy({ children: true });
    t.destroy(true);
    this.layer.destroy({ children: true });
    this.bits = [];
  }
}

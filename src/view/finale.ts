// The flourish once a painting is varnished: it depends on the painter, what the painting shows and how it went.
import { Container, Sprite, Texture } from 'pixi.js';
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

/** How long the flourish holds the screen before the result shows. */
export const leadOf = (f: Flourish): number => (f.fireworks === 2 ? 3.4 : f.fireworks ? 2.4 : 1.7);

let textures: Record<'glow' | 'petal' | 'star' | 'band', Texture> | null = null;
function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): Texture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  return Texture.from(c);
}
function made(): NonNullable<typeof textures> {
  return (textures ??= {
    glow: canvas(64, 64, (g) => {
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, 'rgba(255,255,255,1)');
      r.addColorStop(0.35, 'rgba(255,255,255,0.45)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
    }),
    petal: canvas(32, 32, (g) => {
      g.fillStyle = '#fff';
      g.beginPath();
      g.moveTo(16, 3);
      g.bezierCurveTo(29, 10, 25, 26, 16, 29);
      g.bezierCurveTo(7, 26, 3, 10, 16, 3);
      g.fill();
    }),
    star: canvas(64, 64, (g) => {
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
    band: canvas(128, 4, (g) => {
      const r = g.createLinearGradient(0, 0, 128, 0);
      r.addColorStop(0, 'rgba(255,255,255,0)');
      r.addColorStop(0.42, 'rgba(255,255,255,0.55)');
      r.addColorStop(0.5, 'rgba(255,255,255,1)');
      r.addColorStop(0.58, 'rgba(255,255,255,0.55)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 128, 4);
    }),
  });
}

interface Bit {
  s: Sprite; x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number; spin: number;
  /** Pull downward, in world units a second squared. */
  fall: number; drag: number;
  /** Sideways sway, and twinkle. */
  sway: number; twinkle: number; phase: number;
  /** Turns round a point, for swirling stars. */
  orbit?: { cx: number; cy: number; r: number; speed: number };
  peak: number;
  /** Seconds before it shows. */
  wait: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
/** Halfway to white. */
const light = (c: number, k = 0.5) => {
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255, m = (v: number) => Math.round(v + (255 - v) * k);
  return (m(r) << 16) | (m(g) << 8) | m(b);
};

export class Finale {
  /** Over the painting and beyond it. */
  readonly layer = new Container();
  /** Kept inside the painting's outline. */
  readonly inside = new Container();
  private bits: Bit[] = [];
  private t = 0;
  private readonly lead: number;
  private readonly s: number;
  private readonly tex = made();
  private sweep: Sprite | null = null;
  private bursts: number[] = [];
  private glinted = false;
  private emit = 0;

  private readonly w: number;
  private readonly h: number;
  private readonly colors: readonly number[];
  private readonly f: Flourish;
  /** Centres of the cells showing faces and trees, in world units. */
  private readonly marks: { face: [number, number][]; tree: [number, number][] };

  constructor(w: number, h: number, colors: readonly number[], f: Flourish, marks: { face: [number, number][]; tree: [number, number][] }) {
    this.w = w; this.h = h; this.colors = colors; this.f = f; this.marks = marks;
    this.layer.addChild(this.inside);
    this.lead = leadOf(f);
    this.s = Math.max(0.6, Math.min(w, h) / 600);
    if (f.fireworks) {
      const n = f.fireworks === 2 ? 9 : 3;
      for (let i = 0; i < n; i++) this.bursts.push(0.35 + (i * (this.lead - 0.9)) / Math.max(1, n - 1) + rand(-0.08, 0.08));
    }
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
    this.start();
  }

  private bit(tex: Texture, x: number, y: number, o: Partial<Bit> & { tint: number; add?: boolean; parent?: Container }): Bit {
    const s = new Sprite(tex);
    s.anchor.set(0.5);
    s.tint = o.tint;
    if (o.add !== false) s.blendMode = 'add';
    (o.parent ?? this.layer).addChild(s);
    const max = o.max ?? 1.5;
    const b: Bit = { s, x, y, vx: 0, vy: 0, life: max, max, size: 1, spin: 0, fall: 0, drag: 1, sway: 0, twinkle: 0, phase: Math.random() * 6.3, peak: 1, wait: 0, ...o };
    s.position.set(x, y);
    s.scale.set(0);
    this.bits.push(b);
    return b;
  }

  /** What shows at once: the light settling on the subjects. */
  private start(): void {
    const { s } = this;
    for (const [x, y] of this.marks.face.slice(0, 8)) this.bit(this.tex.glow, x, y, { tint: 0xfff0dc, size: 2.4 * s, max: 1.6, peak: 0.32, parent: this.inside });
    for (const [x, y] of this.marks.tree.slice(0, 10)) {
      for (let i = 0; i < 2; i++) {
        this.bit(this.tex.petal, x + rand(-40, 40), y + rand(-30, 30), {
          tint: pick([0x9fd27a, 0xc8e08a, 0x6fae5a]), add: false, size: rand(0.35, 0.55) * s, max: rand(1.4, 2.2),
          vx: rand(-20, 20), vy: rand(-30, 10), fall: 40, sway: 40, spin: rand(-3, 3), peak: 0.9,
        });
      }
    }
    if (this.f.theme === 'petals') for (let i = 0; i < 16; i++) this.theme();
    if (this.f.theme === 'light') {
      for (let i = 0; i < 14; i++) this.dapple();
    }
    if (this.f.theme === 'candle') {
      this.bit(this.tex.glow, this.w / 2, this.h / 2, { tint: 0xffb060, size: (Math.max(this.w, this.h) / 64) * 1.3, max: this.lead + 0.6, peak: 0.22, parent: this.inside });
    }
    if (this.f.theme === 'footlights') {
      const glow = this.bit(this.tex.glow, this.w / 2, this.h + 20, { tint: 0xffb24a, size: 1, max: this.lead + 0.6, peak: 0.4, parent: this.inside });
      glow.s.width = this.w * 1.6; glow.s.height = this.h * 0.9;
      glow.size = 0; // keeps the size given above
    }
  }

  private dapple(): void {
    const c = Math.random() < 0.5 ? 0xfff6d8 : light(pick(this.colors.length ? this.colors : [0xffffff]), 0.6);
    this.bit(this.tex.glow, rand(0, this.w), rand(0, this.h), { tint: c, size: rand(1.4, 3.2) * this.s, max: rand(1.1, 1.9), peak: rand(0.18, 0.34), sway: 12, parent: this.inside });
  }

  /** The painter's own touch, a little at a time. */
  private theme(): void {
    const { w, h, s } = this;
    switch (this.f.theme) {
      case 'stars': {
        const cx = rand(0.1, 0.9) * w, cy = rand(0.05, 0.6) * h;
        this.bit(this.tex.star, cx, cy, {
          tint: pick([0xffe27a, 0xfff4c0, 0xbfd8ff, 0xffd04a]), size: rand(0.8, 1.5) * s, max: rand(1.2, 1.9), twinkle: 9, spin: rand(-1, 1),
          orbit: { cx, cy, r: rand(14, 40) * s, speed: rand(2.2, 3.6) * (Math.random() < 0.5 ? -1 : 1) },
        });
        break;
      }
      case 'petals':
        this.bit(this.tex.petal, rand(-0.1, 1.05) * w, (this.t < 0.1 ? rand(-0.1, 0.7) : rand(-0.15, 0.05)) * h, {
          tint: pick([0xffc4d4, 0xffe2ea, 0xfff4f6, 0xf7a8be]), add: false, size: rand(0.75, 1.25) * s, max: rand(2.2, 3), vx: rand(10, 50), vy: rand(100, 170) * s, sway: 55, spin: rand(-2.5, 2.5), peak: 0.95,
        });
        break;
      case 'light': this.dapple(); break;
      case 'footlights':
        this.bit(this.tex.glow, rand(0.05, 0.95) * w, h + rand(-10, 20), {
          tint: pick([0xffc46b, 0xffe2a8, 0xffa040]), size: rand(0.55, 1) * s, max: rand(1.3, 2), vy: -rand(90, 170) * s, sway: 22, twinkle: 6, peak: 0.85,
        });
        break;
      case 'candle':
        this.bit(this.tex.star, rand(0.05, 0.95) * w, rand(0.05, 0.95) * h, { tint: pick([0xffd27a, 0xffe9b0, 0xf0b850]), size: rand(0.6, 1.1) * s, max: rand(0.7, 1.2), spin: rand(-0.6, 0.6), peak: 0.9 });
        break;
      case 'confetti':
        this.bit(this.tex.petal, rand(0, 1) * w, -rand(10, 60), {
          tint: light(pick(this.colors.length ? this.colors : [0xffffff]), 0.25), add: false, size: rand(0.55, 0.9) * s, max: rand(1.6, 2.4), vx: rand(-40, 40), vy: rand(80, 160) * s, fall: 60, drag: 0.6, sway: 30, spin: rand(-8, 8),
        });
        break;
    }
  }

  private firework(): void {
    const { w, h, s } = this, x = rand(0.15, 0.85) * w, y = rand(0.1, 0.5) * h;
    const base = pick([0xffd04a, 0xff7a6a, 0x8fd0ff, 0xc8a0ff, 0x9ff0a0, ...this.colors.slice(0, 3).map((c) => light(c, 0.35))]);
    const n = 40, speed = rand(380, 480) * s;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.08, 0.08), v = speed * rand(0.75, 1.05);
      this.bit(this.tex.glow, x, y, { tint: Math.random() < 0.2 ? 0xffffff : base, size: rand(0.4, 0.6) * s, max: rand(1, 1.4), vx: Math.cos(a) * v, vy: Math.sin(a) * v, fall: 160, drag: 2.2, twinkle: 14 });
    }
    this.bit(this.tex.glow, x, y, { tint: 0xffffff, size: 4.5 * s, max: 0.4, peak: 0.8 });
    sounds.burst();
  }

  private shine(): void {
    // A clean painting: light runs round its edge.
    const { w, h, s } = this, n = 16;
    for (let i = 0; i < n; i++) {
      const k = (i / n) * 2 * (w + h);
      const [x, y] = k < w ? [k, 0] : k < w + h ? [w, k - w] : k < 2 * w + h ? [w - (k - w - h), h] : [0, h - (k - 2 * w - h)];
      this.bit(this.tex.star, x, y, { tint: 0xffffff, size: rand(0.7, 1) * s, max: 0.9, spin: 1.2, peak: 0.95, wait: i * 0.05 }); // they light up in turn
    }
  }

  /** True once nothing is left to show. */
  update(dt: number): boolean {
    this.t += dt;
    const t = this.t;
    if (t < this.lead) {
      this.emit += dt * (this.f.theme === 'light' ? 6 : this.f.theme === 'candle' ? 10 : 14);
      for (; this.emit >= 1; this.emit--) this.theme();
    }
    while (this.bursts.length && t >= this.bursts[0]!) { this.bursts.shift(); this.firework(); }
    if (!this.glinted && t > 0.25 && (this.f.gold || this.f.clean)) {
      this.glinted = true;
      sounds.glint();
      if (this.f.clean) this.shine();
    }
    if (this.sweep) {
      const k = Math.min(1, Math.max(0, (t - 0.05) / 1.2)), ease = k * k * (3 - 2 * k);
      this.sweep.position.set(-this.w * 0.35 + ease * this.w * 1.7, this.h / 2);
      this.sweep.alpha = Math.sin(k * Math.PI) * 0.6;
      if (k >= 1) { this.sweep.destroy(); this.sweep = null; }
    }
    this.bits = this.bits.filter((b) => {
      if (b.wait > 0) { b.wait -= dt; return true; }
      b.life -= dt;
      if (b.life <= 0) { b.s.destroy(); return false; }
      const age = b.max - b.life, k = b.life / b.max;
      if (b.orbit) {
        const o = b.orbit, a = b.phase + age * o.speed;
        b.x = o.cx + Math.cos(a) * o.r; b.y = o.cy + Math.sin(a) * o.r * 0.6;
      } else {
        b.vy += b.fall * dt;
        const d = Math.exp(-dt * b.drag);
        b.vx *= d; b.vy *= d;
        b.x += b.vx * dt; b.y += b.vy * dt;
      }
      b.s.position.set(b.x + Math.sin(age * 2.4 + b.phase) * b.sway * 0.4, b.y);
      b.s.rotation += b.spin * dt;
      const fade = Math.min(1, age / 0.25, k / 0.35);
      b.s.alpha = b.peak * fade * (b.twinkle ? 0.65 + 0.35 * Math.sin(age * b.twinkle + b.phase) : 1);
      if (b.size) b.s.scale.set(b.size * (0.6 + 0.4 * Math.min(1, age / 0.25)));
      return true;
    });
    return t > this.lead && !this.bits.length && !this.sweep && !this.bursts.length;
  }

  destroy(): void { this.layer.destroy({ children: true }); this.bits = []; }
}

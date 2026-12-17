// Paint splashes, beams, screen shake and floating words.
import { Container, Graphics, Particle, ParticleContainer, Texture } from 'pixi.js';

interface Dot { s: Particle; vx: number; vy: number; life: number; max: number; size: number; spin: number }

/** Half the width of a letter, by kind of word, on a phone. */
const WIDE: Record<string, number> = { masterstroke: 9, special: 8, 'score big': 10, 'score huge': 13 };

function blobTexture(): Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.beginPath();
  g.ellipse(16, 16, 14, 11, 0.4, 0, Math.PI * 2);
  g.fill();
  return Texture.from(c);
}

/** The sparks' shader is built the first time sparks are drawn, and building it stalled the first placement of a visit
 *  by a quarter of a second (17 Dec 2026, measured: 259 ms in Edge). One spark, too small to see, is drawn at start-up instead. */
export function warmSparks(renderer: { render: (o: { container: Container; clear?: boolean }) => void }): void {
  const warm = new ParticleContainer({ dynamicProperties: { position: true, rotation: true, vertex: true, color: true } });
  warm.addParticle(new Particle({ texture: Texture.WHITE, scaleX: 0, scaleY: 0 }));
  renderer.render({ container: warm });
  warm.destroy();
}

export class Fx {
  readonly layer = new Container();
  reduced = false;
  /** Light graphics: fewer sparks, no shake, no varnish reveal, without the stillness of Less motion. */
  light = false;
  /** Fewer effects, for Less motion or for Light graphics. */
  get lean(): boolean { return this.reduced || this.light; }
  shakeX = 0;
  shakeY = 0;
  private readonly words: HTMLElement;
  private readonly blob = blobTexture();
  /** Sparks, drawn together in one batch. */
  private readonly sparks = new ParticleContainer({ dynamicProperties: { position: true, rotation: true, vertex: true, color: true } });
  private dots: Dot[] = [];
  private pool: Particle[] = [];
  private beams: { g: Graphics; life: number; max: number }[] = [];
  private shakePower = 0;

  constructor(words: HTMLElement) {
    this.words = words;
    this.layer.addChild(this.sparks);
  }

  splash(x: number, y: number, color: number, count: number, power = 1): void {
    if (this.lean) count = Math.ceil(count / 4);
    for (let i = 0; i < count && this.dots.length < 600; i++) {
      const s = this.pool.pop() ?? new Particle({ texture: this.blob, anchorX: 0.5, anchorY: 0.5 }), a = Math.random() * Math.PI * 2, v = (120 + Math.random() * 420) * power;
      s.tint = Math.random() < 0.15 ? 0xffffff : color;
      s.x = x;
      s.y = y;
      s.rotation = a;
      s.scaleX = s.scaleY = 0;
      this.sparks.addParticle(s);
      const max = 0.35 + Math.random() * 0.45;
      this.dots.push({ s, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: max, max, size: 0.25 + Math.random() * 0.75 * power, spin: (Math.random() - 0.5) * 12 });
    }
  }

  confetti(x: number, y: number, w: number, h: number, colors: number[]): void {
    for (let i = 0; i < 26; i++) this.splash(x + Math.random() * w, y + Math.random() * h, colors[Math.floor(Math.random() * colors.length)]!, 10, 1.4);
  }

  ring(x: number, y: number, radius: number, color: number): void {
    const g = new Graphics().circle(0, 0, radius).stroke({ width: 14, color });
    g.position.set(x, y);
    this.add(g, 0.35);
  }

  beam(x1: number, y1: number, x2: number, y2: number, color: number, width = 26): void {
    this.add(new Graphics().moveTo(x1, y1).lineTo(x2, y2).stroke({ width, color, cap: 'round' }).moveTo(x1, y1).lineTo(x2, y2).stroke({ width: width * 0.4, color: 0xffffff, cap: 'round' }), 0.4);
  }

  private add(g: Graphics, max: number): void {
    g.blendMode = 'add';
    this.layer.addChild(g);
    this.beams.push({ g, life: max, max });
  }

  shake(power: number): void { if (!this.lean) this.shakePower = Math.min(14, Math.max(this.shakePower, power)); }

  /** A floating word at a screen position. `kind` is a CSS class. */
  word(text: string, x: number, y: number, kind = ''): void {
    if (this.words.childElementCount > 40) this.words.firstElementChild?.remove();
    const el = document.createElement('div');
    el.className = `word ${kind}`;
    el.textContent = text;
    const half = Math.min(innerWidth / 2, text.length * (WIDE[kind] ?? 7)); // near enough to stay on a narrow screen
    el.style.left = `${Math.round(innerWidth < 700 ? Math.max(half, Math.min(innerWidth - half, x)) : x)}px`;
    el.style.top = `${Math.round(y)}px`;
    el.style.setProperty('--tilt', `${(Math.random() - 0.5) * 14}deg`);
    el.addEventListener('animationend', () => el.remove());
    this.words.append(el);
  }

  /** A word of praise. One at a time: a new one takes the place of the last. */
  cheer(text: string, x: number, y: number, kind: string): void {
    this.words.querySelector('.cheer')?.remove();
    this.word(text, x, y, kind);
    this.words.lastElementChild?.classList.add('cheer');
  }

  /** Fades every effect, to leave a clear view. 1 shows them in full. */
  fade(v: number): void {
    this.layer.alpha = v;
    this.words.style.opacity = v < 1 ? String(v) : '';
  }

  update(dt: number): void {
    this.shakePower *= Math.exp(-dt * 9);
    this.shakeX = (Math.random() - 0.5) * 2 * this.shakePower;
    this.shakeY = (Math.random() - 0.5) * 2 * this.shakePower;
    const drag = Math.exp(-dt * 2.5);
    const before = this.dots.length;
    this.dots = this.dots.filter((d) => {
      d.life -= dt;
      if (d.life <= 0) { this.pool.push(d.s); return false; }
      d.vy += 700 * dt;
      d.vx *= drag;
      d.vy *= drag;
      d.s.x += d.vx * dt;
      d.s.y += d.vy * dt;
      d.s.rotation += d.spin * dt;
      d.s.scaleX = d.s.scaleY = d.size * Math.min(1, (d.life / d.max) * 1.6);
      return true;
    });
    if (this.dots.length < before) { // the spent ones leave in one pass, in the order they came
      const kept = this.sparks.particleChildren;
      kept.length = 0;
      for (const d of this.dots) kept.push(d.s);
      this.sparks.update();
    }
    this.beams = this.beams.filter((b) => {
      b.life -= dt;
      if (b.life <= 0) { b.g.destroy(); return false; }
      b.g.alpha = b.life / b.max;
      return true;
    });
  }
}

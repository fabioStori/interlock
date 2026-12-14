// The gallery wall a finished painting hangs on: a green wall laid in with the brush, a darker floor under it,
// and a gilt frame whose gold is brushed too. Painted once per screen size, then kept; nothing moves on it.
// The picture light and its warm pool are in kit.css, on the painting itself, so they stay with it as the card scrolls.
import { Brush, type Palette } from './brush';

const WALL: Palette = ['#3a5f4c', '#375b48', '#3d6350', '#41684f', '#35584a'];
const FLOOR: Palette = ['#2b3a34', '#27352f', '#2f3f38'];
const GOLD: Palette = ['#b8862b', '#e0b34a', '#f0d27a', '#a8792a', '#c99a2e'];

let wall: HTMLCanvasElement | null = null;
let size = '';
let gilt = false;

/** Strokes laid all over a box, at one angle: a ground of paint. */
function lay(b: Brush, x: number, y: number, w: number, h: number, cols: Palette, angle: number, len: number, width: number, alpha: number): void {
  const { g } = b;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = cols[0]!; g.fillRect(x, y, w, h);
  for (let i = 0, n = ((w * h) / (len * width)) * 2.2; i < n; i++) b.stroke(b.rand(x - 10, x + w + 10), b.rand(y - 6, y + h + 6), angle + b.rand(-0.08, 0.08), len * b.rand(0.6, 1.3), width * b.rand(0.7, 1.2), b.pick(cols), alpha, b.rand(-2, 2), 5);
  g.restore();
}

/** The wall and the floor, at w×h CSS pixels, s device pixels to each. */
function paintWall(c: HTMLCanvasElement, w: number, h: number, s: number, phone: boolean): void {
  c.width = Math.round(w * s); c.height = Math.round(h * s);
  const g = c.getContext('2d')!;
  g.setTransform(s, 0, 0, s, 0, 0);
  const b = new Brush(g, w, h, 11), fy = Math.round(h * (phone ? 0.6 : 0.84));
  lay(b, 0, 0, w, fy, WALL, 1.5, 40, 8, 0.25);
  // a little lighter where the room's light falls, darker into the corners
  b.fill(b.radial(w * (phone ? 0.5 : 0.36), h * 0.12, Math.hypot(w, h) * 0.7, [[0, 'rgba(255,240,200,0.07)'], [0.6, 'rgba(0,0,0,0)'], [1, 'rgba(8,20,14,0.3)']]));
  // the floor, and the skirting where it meets the wall
  lay(b, 0, fy, w, h - fy, FLOOR, 0, 70, 6, 0.18);
  g.fillStyle = b.linear(0, fy, 0, h, [[0, 'rgba(15,22,19,0)'], [1, 'rgba(15,22,19,0.5)']]); g.fillRect(0, fy, w, h - fy);
  g.fillStyle = '#1b2622'; g.fillRect(0, fy - 4, w, 4);
  g.fillStyle = 'rgba(150,190,165,0.18)'; g.fillRect(0, fy - 5, w, 1);
  g.fillStyle = b.linear(0, fy, 0, fy + 18, [[0, 'rgba(0,0,0,0.35)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(0, fy, w, 18);
  b.grain(0.05);
}

/** One square of gilt frame, four mitred sides brushed along their length, lit from the top left; used as a border image. */
function paintGilt(): string {
  const T = 160, B = 40, c = document.createElement('canvas');
  c.width = c.height = T;
  const g = c.getContext('2d')!, b = new Brush(g, T, T, 23);
  const sides: { pts: [number, number][]; angle: number; light: [number, number, number, number]; shade: number }[] = [
    { pts: [[0, 0], [T, 0], [T - B, B], [B, B]], angle: 0, light: [0, 0, 0, B], shade: 0.32 },
    { pts: [[0, 0], [B, B], [B, T - B], [0, T]], angle: Math.PI / 2, light: [0, 0, B, 0], shade: 0.18 },
    { pts: [[0, T], [B, T - B], [T - B, T - B], [T, T]], angle: 0, light: [0, T, 0, T - B], shade: -0.22 },
    { pts: [[T, 0], [T, T], [T - B, T - B], [T - B, B]], angle: Math.PI / 2, light: [T, 0, T - B, 0], shade: -0.12 },
  ];
  for (const s of sides) {
    g.save(); g.beginPath(); s.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.clip();
    g.fillStyle = '#c99a2e'; g.fillRect(0, 0, T, T);
    for (let i = 0; i < 420; i++) b.stroke(b.rand(-10, T + 10), b.rand(-10, T + 10), s.angle + b.rand(-0.06, 0.06), 30 * b.rand(0.6, 1.3), 7 * b.rand(0.7, 1.2), b.pick(GOLD), 0.8, b.rand(-2, 2), 5);
    // the moulding's round: a bright ridge a third of the way in, a dark lip at the picture's edge
    const [x0, y0, x1, y1] = s.light;
    g.fillStyle = b.linear(x0, y0, x1, y1, [[0, 'rgba(60,40,10,0.35)'], [0.12, 'rgba(255,241,190,0.35)'], [0.4, 'rgba(255,241,190,0)'], [0.78, 'rgba(70,45,10,0.12)'], [0.9, 'rgba(50,32,8,0.5)'], [1, 'rgba(40,26,8,0.85)']]);
    g.fillRect(0, 0, T, T);
    g.fillStyle = s.shade > 0 ? `rgba(255,243,200,${s.shade})` : `rgba(70,45,10,${-s.shade})`; g.fillRect(0, 0, T, T);
    g.restore();
  }
  g.strokeStyle = '#4a3a16'; g.lineWidth = 2; g.strokeRect(1, 1, T - 2, T - 2);
  return c.toDataURL('image/png');
}

/** Puts the gallery wall behind the result card now showing; it shows only while the card is a painting's result (kit.css). */
export function stageWall(): void {
  const overlay = document.getElementById('overlay');
  if (!overlay) return;
  if (!gilt) { gilt = true; document.documentElement.style.setProperty('--gilt-paint', `url("${paintGilt()}")`); }
  if (!wall) {
    wall = document.createElement('canvas');
    wall.id = 'gallery-wall';
    wall.setAttribute('aria-hidden', 'true');
    overlay.prepend(wall);
    let queued = false;
    addEventListener('resize', () => {
      if (queued) return;
      queued = true;
      setTimeout(() => { queued = false; if (!overlay.hidden && overlay.querySelector('#card > .result')) stageWall(); }, 200);
    });
  }
  const w = Math.max(1, overlay.clientWidth || innerWidth), h = Math.max(1, overlay.clientHeight || innerHeight);
  const s = Math.min(devicePixelRatio || 1, 1.5), phone = document.body.classList.contains('phone') || w < 640, key = `${w}x${h}@${s}${phone ? 'p' : ''}`;
  if (key === size) return;
  size = key;
  paintWall(wall, w, h, s, phone);
}

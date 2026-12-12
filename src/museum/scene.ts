// Drawing the museum with the 2D canvas: the rooms in warm evening light, the paintings in their frames, and the curator.
// Everything is painted by code; there are no picture files but the paintings themselves.
import { CEILING, type Plan, type Room, type Thing } from './world';
import type { Ledge } from './walker';

export interface View {
  /** Canvas size in pixels. */
  w: number; h: number;
  /** Pixels per unit, and the floor line in pixels from the top. */
  s: number; floor: number;
  /** The world x at the left edge of the screen. */
  cam: number;
}

export interface Pose {
  /** Steps taken, for the walk cycle. */
  phase: number;
  /** 0 standing, 1 running. */
  pace: number;
  /** From -1 (facing left) to 1, through 0 while turning. */
  turn: number;
  blink: boolean;
  /** Squash after stopping, from 0. */
  squash: number;
  t: number;
}

export interface Look {
  images: ReadonlyMap<string, HTMLImageElement>;
  hung: Readonly<Record<string, 'gold' | 'patched'>>;
  near: Thing | null;
  ready: number;
  t: number;
  light: boolean;
  calm: boolean;
  /** The floor: 0 the ground floor, 1 upstairs. */
  level: number;
  /** Sealed letters in the mailbox: its flag is up. */
  mail: number;
  /** Paintings a child bumped during the opening hour, by thing id: they hang askew. */
  crooked?: ReadonlySet<string>;
}

/** A visitor during the opening hour, as drawn. */
export interface Figure {
  kind: 'adult' | 'child' | 'elder' | 'student';
  look: number;
  face: 1 | -1;
  phase: number;
  walking: boolean;
  /** Seconds left beaming. */
  beam: number;
  /** What shows over their head: what they look for, or a question mark. */
  bubble: string;
  t: number;
}

/** The scale and floor for a screen: the whole room height on a wide screen, a band across the middle of an upright one. */
export function frame(w: number, h: number): { s: number; floor: number } {
  const s = Math.min(h / 112, w / 118);
  return { s, floor: Math.min(h - 10 * s, h / 2 + 50 * s) };
}

const WALLS: Record<string, [string, string]> = { hall: ['#3f5a4d', '#2c4237'], studio: ['#8a6c48', '#6a5034'], landing: ['#4d4a62', '#35334a'], lecture: ['#5e4a38', '#413226'], salon: ['#7a2f2c', '#561f1d'] };
/** Collection rooms take these in turn: claret, deep blue, olive, plum, slate, ochre. */
const TONES: [string, string][] = [['#6e3036', '#4f1f26'], ['#2f4a6b', '#1f334d'], ['#5b6136', '#3f4424'], ['#5a3558', '#3e223d'], ['#3f5560', '#2a3b44'], ['#86622e', '#62451d']];
const TAU = Math.PI * 2;

type G = CanvasRenderingContext2D;
const sx = (v: View, x: number) => (x - v.cam) * v.s;
const sy = (v: View, y: number) => v.floor - y * v.s;

export function drawScene(g: G, world: Plan, v: View, look: Look): void {
  g.clearRect(0, 0, v.w, v.h);
  for (const r of world.rooms) if (sx(v, r.x + r.w) > -2 && sx(v, r.x) < v.w + 2) room(g, v, r, look);
  // the floor runs under every room
  const fy = v.floor;
  const floor = g.createLinearGradient(0, fy, 0, v.h);
  floor.addColorStop(0, '#6b4a2f'); floor.addColorStop(1, '#3a2617');
  g.fillStyle = floor; g.fillRect(0, fy, v.w, v.h - fy);
  g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = Math.max(1, v.s * 0.25);
  const plank = 26;
  for (let x = Math.floor(v.cam / plank) * plank; sx(v, x) < v.w; x += plank) { g.beginPath(); g.moveTo(sx(v, x), fy); g.lineTo(sx(v, x) - v.s * 10, v.h); g.stroke(); }
  g.fillStyle = 'rgba(255,220,160,.10)'; g.fillRect(0, fy, v.w, v.s * 1.4);
  for (const l of world.ledges) if (sx(v, l.x1) > -10 && sx(v, l.x0) < v.w + 10) ledge(g, v, l, l === world.ledges.at(-1));
  for (const t of world.things) if (sx(v, t.x + t.w) > -40 && sx(v, t.x - t.w) < v.w + 40) thing(g, v, t, look);
  // gold cords between paintings that go together
  for (const k of world.links) {
    const a = world.things.find((t) => t.slot === k.a), b = world.things.find((t) => t.slot === k.b);
    if (!a || !b || sx(v, b.x) < -20 || sx(v, a.x) > v.w + 20) continue;
    const y = sy(v, (a.y0 + a.y1) / 2), x0 = sx(v, a.x + a.w / 2) + v.s * 2.6, x1 = sx(v, b.x - b.w / 2) - v.s * 2.6, mid = (x0 + x1) / 2;
    g.strokeStyle = '#e8c35a'; g.lineWidth = Math.max(1, v.s * 0.7);
    g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo(mid, y + v.s * 2.2, x1, y); g.stroke();
    g.fillStyle = '#f7dc8a'; g.beginPath(); g.arc(mid, y + v.s * 1.1, v.s * 1.1, 0, TAU); g.fill();
  }
}

/** A step or the long plank of the great hall's scaffolding, on trestles. */
function ledge(g: G, v: View, l: Ledge, plank: boolean): void {
  const x0 = sx(v, l.x0), x1 = sx(v, l.x1), top = sy(v, l.y), th = v.s * 2.6;
  if (!plank) {
    // the step: a sturdy box to climb on
    g.fillStyle = '#7b5532'; g.fillRect(x0, top, x1 - x0, v.floor - top);
    g.strokeStyle = '#4a311c'; g.lineWidth = v.s * 0.6; g.strokeRect(x0, top, x1 - x0, v.floor - top);
    g.beginPath(); g.moveTo(x0, v.floor); g.lineTo(x1, top + th); g.stroke();
  } else {
    // posts between the low paintings, braced
    g.fillStyle = '#5e4127'; g.strokeStyle = 'rgba(94,65,39,.8)'; g.lineWidth = v.s * 0.5;
    const posts = [l.x0 + 3];
    for (let x = l.x0 + 44; x < l.x1 - 6; x += 36) posts.push(x);
    posts.push(l.x1 - 3);
    for (const x of posts) g.fillRect(sx(v, x) - v.s * 0.8, top, v.s * 1.6, v.floor - top);
  }
  g.fillStyle = '#9a6d3c'; g.fillRect(x0, top, x1 - x0, th);
  g.fillStyle = 'rgba(255,230,180,.25)'; g.fillRect(x0, top, x1 - x0, v.s * 0.6);
  g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x0, top + th, x1 - x0, v.s * 0.6);
}

/** What passes in front of the curator: the pillars between rooms, a little faster than the floor. */
export function drawFront(g: G, world: Plan, v: View): void {
  const par = 1.18, mid = v.cam + v.w / v.s / 2;
  for (const r of world.rooms.slice(1)) {
    const x = (r.x - mid) * par + mid, px = sx(v, x), w = 9 * v.s;
    if (px < -w || px > v.w + w) continue;
    const top = Math.min(0, sy(v, CEILING + 20));
    const grad = g.createLinearGradient(px - w / 2, 0, px + w / 2, 0);
    grad.addColorStop(0, '#2b1e16'); grad.addColorStop(0.35, '#5b4331'); grad.addColorStop(0.7, '#3b2a1e'); grad.addColorStop(1, '#1d140e');
    g.fillStyle = grad; g.fillRect(px - w / 2, top, w, v.h - top);
    g.fillStyle = 'rgba(255,214,150,.12)'; g.fillRect(px - w / 2 + v.s, top, v.s * 1.2, v.h - top);
  }
}

function room(g: G, v: View, r: Room, look: Look): void {
  const x0 = sx(v, r.x), x1 = sx(v, r.x + r.w), top = 0, ceil = sy(v, CEILING);
  const [hi, lo] = WALLS[r.id] ?? TONES[(r.tone ?? 0) % TONES.length]!;
  const wall = g.createLinearGradient(0, top, 0, v.floor);
  wall.addColorStop(0, lo!); wall.addColorStop(0.55, hi!); wall.addColorStop(1, lo!);
  g.fillStyle = wall; g.fillRect(x0, top, x1 - x0, v.floor - top);
  // faint wallpaper stripes
  g.fillStyle = 'rgba(255,255,255,.035)';
  for (let x = r.x + 4; x < r.x + r.w; x += 8) g.fillRect(sx(v, x), Math.max(top, ceil), v.s * 3, sy(v, 24) - Math.max(top, ceil));
  // on a tall screen, the roof beams show above the upper floor, and the dark upper floor above the ground floor, behind its balustrade
  if (ceil > top && look.level > 0) {
    g.fillStyle = '#17110c'; g.fillRect(x0, top, x1 - x0, ceil - top);
    g.fillStyle = '#3a2a1d';
    for (let x = r.x + 6; x < r.x + r.w; x += 30) { g.beginPath(); g.moveTo(sx(v, x), ceil); g.lineTo(sx(v, x + 15), ceil - 40 * v.s); g.lineTo(sx(v, x + 17), ceil - 40 * v.s); g.lineTo(sx(v, x + 3), ceil); g.fill(); }
    g.fillStyle = 'rgba(160,190,230,.10)';
    for (let x = r.x + 30; x + 24 < r.x + r.w; x += 70) g.fillRect(sx(v, x), ceil - 22 * v.s, 24 * v.s, 12 * v.s);
  } else if (ceil > top) {
    g.fillStyle = '#1e1610'; g.fillRect(x0, top, x1 - x0, ceil - top);
    g.fillStyle = 'rgba(255,220,160,.06)';
    for (let x = r.x + 10; x < r.x + r.w; x += 40) g.fillRect(sx(v, x), ceil - 40 * v.s, 22 * v.s, 30 * v.s);
    g.fillStyle = '#4a3524';
    for (let x = r.x + 2; x < r.x + r.w; x += 5) g.fillRect(sx(v, x), ceil - 9 * v.s, v.s * 1.6, 9 * v.s);
    g.fillStyle = '#6b4c33'; g.fillRect(x0, ceil - 10 * v.s, x1 - x0, v.s * 1.6);
  }
  g.fillStyle = '#d9c39a'; g.fillRect(x0, ceil, x1 - x0, v.s * 2.2);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x0, ceil + v.s * 2.2, x1 - x0, v.s * 0.8);
  // the wainscot
  g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x0, sy(v, 24), x1 - x0, 24 * v.s);
  g.fillStyle = '#c9ab78'; g.fillRect(x0, sy(v, 24), x1 - x0, v.s * 1.3);
  g.strokeStyle = 'rgba(255,230,180,.12)'; g.lineWidth = Math.max(1, v.s * 0.4);
  for (let x = r.x + 6; x + 18 < r.x + r.w; x += 24) g.strokeRect(sx(v, x), sy(v, 20), 18 * v.s, 15 * v.s);
  if (r.x > 0) {
    // a pilaster where one room opens into the next
    const px = sx(v, r.x);
    g.fillStyle = '#c9ab78'; g.fillRect(px - 3 * v.s, ceil, 6 * v.s, v.floor - ceil);
    g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(px + 1.6 * v.s, ceil, 1.4 * v.s, v.floor - ceil);
    g.fillStyle = 'rgba(255,240,210,.25)'; g.fillRect(px - 3 * v.s, ceil, v.s, v.floor - ceil);
  }
  if (r.id === 'hall') windows(g, v, r, look);
  // lamps on the wall, with their pools of light; collection rooms have picture lights instead
  if (r.tone === undefined) for (let x = r.x + 40; x < r.x + r.w - 20; x += 64) lamp(g, v, x, look);
}

function windows(g: G, v: View, r: Room, look: Look): void {
  for (const x of [r.x + 70, r.x + 140]) {
    const px = sx(v, x - 11), py = sy(v, 82), w = 22 * v.s, h = 48 * v.s;
    const sky = g.createLinearGradient(0, py, 0, py + h);
    sky.addColorStop(0, '#2c3a6b'); sky.addColorStop(0.6, '#b0627a'); sky.addColorStop(1, '#f0a868');
    g.fillStyle = '#d9c39a'; g.fillRect(px - v.s * 1.5, py - v.s * 1.5, w + v.s * 3, h + v.s * 3);
    g.fillStyle = sky; g.beginPath(); g.moveTo(px, py + h); g.lineTo(px, py + w / 2); g.arc(px + w / 2, py + w / 2, w / 2, Math.PI, 0); g.lineTo(px + w, py + h); g.fill();
    g.strokeStyle = '#d9c39a'; g.lineWidth = v.s * 0.9;
    g.beginPath(); g.moveTo(px + w / 2, py); g.lineTo(px + w / 2, py + h); g.moveTo(px, py + h * 0.55); g.lineTo(px + w, py + h * 0.55); g.stroke();
    if (look.light) continue;
    // evening light falls across the floor, with dust drifting in it
    g.save();
    g.globalCompositeOperation = 'lighter';
    const beam = g.createLinearGradient(px, py, px + w * 1.8, v.floor);
    beam.addColorStop(0, 'rgba(255,190,120,.16)'); beam.addColorStop(1, 'rgba(255,190,120,0)');
    g.fillStyle = beam;
    g.beginPath(); g.moveTo(px, py + w / 2); g.lineTo(px + w, py + w / 2); g.lineTo(px + w * 2.6, v.floor); g.lineTo(px + w * 1.2, v.floor); g.fill();
    if (!look.calm) for (let i = 0; i < 14; i++) {
      const k = (i * 0.618 + look.t * 0.02 * (1 + (i % 3) * 0.3)) % 1, wob = Math.sin(look.t * 0.7 + i * 2.1);
      const mx = px + w * (0.3 + k * 1.9) + wob * v.s * 2, my = py + w / 2 + (v.floor - py - w / 2) * ((i * 0.37 + look.t * 0.015) % 1);
      g.fillStyle = `rgba(255,236,200,${0.25 + 0.2 * wob})`;
      g.beginPath(); g.arc(mx, my, v.s * 0.35, 0, TAU); g.fill();
    }
    g.restore();
  }
}

function lamp(g: G, v: View, x: number, look: Look): void {
  const px = sx(v, x), py = sy(v, 74);
  if (!look.light) {
    const pool = g.createRadialGradient(px, py, 0, px, py, 34 * v.s);
    pool.addColorStop(0, 'rgba(255,214,150,.22)'); pool.addColorStop(1, 'rgba(255,214,150,0)');
    g.fillStyle = pool; g.fillRect(px - 34 * v.s, py - 34 * v.s, 68 * v.s, 68 * v.s);
  }
  g.fillStyle = '#b58a3a'; g.fillRect(px - v.s * 0.5, py, v.s, v.s * 4);
  g.fillStyle = '#ffe7b0'; g.beginPath(); g.moveTo(px - v.s * 2.5, py); g.lineTo(px + v.s * 2.5, py); g.lineTo(px + v.s * 1.4, py - v.s * 3.4); g.lineTo(px - v.s * 1.4, py - v.s * 3.4); g.fill();
}

function thing(g: G, v: View, t: Thing, look: Look): void {
  const near = look.near?.id === t.id;
  if (near && !look.calm) {
    const pulse = 0.5 + 0.5 * Math.sin(look.t * 4);
    g.save();
    g.shadowColor = 'rgba(242,201,76,.9)'; g.shadowBlur = v.s * (3 + pulse * 3);
  }
  const askew = look.crooked?.has(t.id);
  if (askew) {
    // hanging from its hook, a little crooked
    const hx = sx(v, t.x), hy = sy(v, t.y1) - v.s * 2.6;
    g.save(); g.translate(hx, hy); g.rotate(0.12); g.translate(-hx, -hy);
  }
  if (t.kind === 'painting') painting(g, v, t, look);
  else if (t.kind === 'table') table(g, v, t, look);
  else if (t.kind === 'door') door(g, v, t);
  else if (t.kind === 'easel') easel(g, v, t);
  else if (t.kind === 'crates') crates(g, v, t);
  else if (t.kind === 'bench') bench(g, v, t);
  else if (t.kind === 'blank') blank(g, v, t);
  else if (t.kind === 'desk') desk(g, v, t);
  else if (t.kind === 'plaque') plaque(g, v, t);
  else if (t.kind === 'stairs') stairs(g, v, t, look);
  else if (t.kind === 'mailbox') mailbox(g, v, t, look);
  else if (t.kind === 'slot') { if (t.art) painting(g, v, t, look, false); else place(g, v, t); }
  else if (t.kind === 'scaffold') ladder(g, v, t);
  else if (t.kind === 'lectern') lectern(g, v, t);
  if (askew) g.restore();
  if (near && !look.calm) g.restore();
  if (near) {
    // a small gold mark under what can be used
    g.fillStyle = 'rgba(242,201,76,.75)';
    // under a place on the great hall's wall, the mark is under its frame
    g.beginPath(); g.ellipse(sx(v, t.x), t.kind === 'slot' ? sy(v, t.y0) + v.s * 4.5 : v.floor + v.s * 1.5, (t.w / 2 + 3) * v.s, v.s * 1.4, 0, 0, TAU); g.fill();
  }
}

function painting(g: G, v: View, t: Thing, look: Look, label = true): void {
  const x = sx(v, t.x - t.w / 2), y = sy(v, t.y1), w = t.w * v.s, h = (t.y1 - t.y0) * v.s, b = 2.6 * v.s;
  const gold = look.hung[t.art!] === 'gold';
  // the picture light above it
  if (!look.light) {
    const glow = g.createRadialGradient(x + w / 2, y - b, 0, x + w / 2, y + h / 2, h * 1.1);
    glow.addColorStop(0, 'rgba(255,226,170,.28)'); glow.addColorStop(1, 'rgba(255,226,170,0)');
    g.fillStyle = glow; g.fillRect(x - w * 0.4, y - b * 3, w * 1.8, h * 1.9);
  }
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x - b + v.s, y - b + v.s * 1.4, w + b * 2, h + b * 2);
  if (gold) {
    const f = g.createLinearGradient(x - b, y - b, x + w + b, y + h + b);
    f.addColorStop(0, '#f7dc8a'); f.addColorStop(0.5, '#b5852a'); f.addColorStop(1, '#f1cf6d');
    g.fillStyle = f;
  } else g.fillStyle = '#6e4a2c';
  g.fillRect(x - b, y - b, w + b * 2, h + b * 2);
  if (!gold) { g.fillStyle = '#9a7048'; g.fillRect(x - b, y + h * 0.3, b, h * 0.25); g.fillRect(x + w * 0.6, y + h, w * 0.2, b); }
  const img = look.images.get(t.art!);
  if (img && img.complete && img.naturalWidth) g.drawImage(img, x, y, w, h);
  else { g.fillStyle = '#2a211a'; g.fillRect(x, y, w, h); }
  g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = Math.max(1, v.s * 0.3); g.strokeRect(x, y, w, h);
  g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x, y, w, v.s * 0.8);
  g.shadowBlur = 0;
  // the little label beside it, at eye height for the low row and under the high one
  if (label) { g.fillStyle = '#efe3c8'; g.fillRect(x + w + b + v.s * 1.5, t.y0 > 50 ? y + h - v.s * 3.4 : sy(v, 46), v.s * 4, v.s * 2.8); }
}

/** An empty place on the great hall's wall: a hook and a faint outline, waiting. */
function place(g: G, v: View, t: Thing): void {
  const x = sx(v, t.x - t.w / 2), y = sy(v, t.y1), w = t.w * v.s, h = (t.y1 - t.y0) * v.s;
  g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x, y, w, h);
  g.strokeStyle = 'rgba(255,226,170,.3)'; g.lineWidth = Math.max(1, v.s * 0.5);
  g.setLineDash([v.s * 1.6, v.s * 1.4]); g.strokeRect(x, y, w, h); g.setLineDash([]);
  g.fillStyle = 'rgba(255,226,170,.5)'; g.beginPath(); g.arc(x + w / 2, y - v.s * 2.2, v.s * 0.8, 0, TAU); g.fill();
  g.fillRect(x + w / 2 - v.s * 2, y + h / 2 - v.s * 0.35, v.s * 4, v.s * 0.7); g.fillRect(x + w / 2 - v.s * 0.35, y + h / 2 - v.s * 2, v.s * 0.7, v.s * 4);
}

/** A ladder leaning on the scaffold's step, so it is plain it can be climbed. */
function ladder(g: G, v: View, t: Thing): void {
  const x = sx(v, t.x - t.w / 2 + 2), top = sy(v, t.y1 + 6), w = v.s * 7;
  g.strokeStyle = '#c99a5b'; g.lineWidth = v.s * 1.1;
  g.beginPath(); g.moveTo(x, v.floor); g.lineTo(x + v.s * 5, top); g.moveTo(x + w, v.floor); g.lineTo(x + w + v.s * 5, top); g.stroke();
  g.lineWidth = v.s * 0.7;
  for (let k = 0.12; k < 1; k += 0.16) { const yy = v.floor + (top - v.floor) * k, dx = v.s * 5 * k; g.beginPath(); g.moveTo(x + dx, yy); g.lineTo(x + w + dx, yy); g.stroke(); }
}

/** A painting not won yet: its place on the wall, kept for it. */
function blank(g: G, v: View, t: Thing): void {
  const x = sx(v, t.x - t.w / 2), y = sy(v, t.y1), w = t.w * v.s, h = (t.y1 - t.y0) * v.s;
  g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x, y, w, h);
  g.strokeStyle = 'rgba(255,236,200,.22)'; g.lineWidth = Math.max(1, v.s * 0.5);
  g.setLineDash([v.s * 1.6, v.s * 1.4]); g.strokeRect(x, y, w, h); g.setLineDash([]);
  // the hook it will hang from
  g.fillStyle = 'rgba(255,236,200,.35)'; g.beginPath(); g.arc(x + w / 2, y - v.s * 2.4, v.s * 0.7, 0, TAU); g.fill();
}

/** The catalogue desk: a ledger open on a writing desk, with a lamp. */
function desk(g: G, v: View, t: Thing): void {
  const x = sx(v, t.x - t.w / 2), w = t.w * v.s, top = sy(v, 24);
  g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x + w / 2, v.floor + v.s, w * 0.55, v.s * 1.5, 0, 0, TAU); g.fill();
  g.fillStyle = '#5a3a22'; g.fillRect(x, top, w, v.floor - top);
  g.fillStyle = '#734b2c'; g.fillRect(x - v.s, top - v.s * 1.6, w + v.s * 2, v.s * 2);
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = Math.max(1, v.s * 0.4);
  for (const k of [0, 1]) g.strokeRect(x + v.s * 2 + k * w / 2, top + v.s * 3, w / 2 - v.s * 4, (v.floor - top) - v.s * 6);
  g.fillStyle = '#e8c35a';
  for (const k of [0, 1]) { g.beginPath(); g.arc(x + w / 4 + k * w / 2, top + (v.floor - top) / 2, v.s * 0.7, 0, TAU); g.fill(); }
  // the open ledger
  const by = top - v.s * 1.6;
  g.fillStyle = '#7a2e2a'; g.fillRect(x + w * 0.18, by - v.s * 1.4, w * 0.5, v.s * 1.4);
  g.fillStyle = '#f2e6c8';
  g.beginPath(); g.moveTo(x + w * 0.2, by - v.s * 1.2); g.quadraticCurveTo(x + w * 0.31, by - v.s * 3.2, x + w * 0.43, by - v.s * 1.6); g.quadraticCurveTo(x + w * 0.55, by - v.s * 3.2, x + w * 0.66, by - v.s * 1.2); g.closePath(); g.fill();
  // a green banker's lamp
  const lx = x + w * 0.82;
  g.fillStyle = '#b58a3a'; g.fillRect(lx - v.s * 0.4, by - v.s * 6, v.s * 0.8, v.s * 6);
  g.fillStyle = '#2f6b52'; g.beginPath(); g.ellipse(lx, by - v.s * 6.4, v.s * 3.2, v.s * 1.4, 0, Math.PI, 0); g.fill();
}

/** A collection room's plaque by its door: brass with a star once the collection is won, plain wood before. */
function plaque(g: G, v: View, t: Thing): void {
  const x = sx(v, t.x - t.w / 2), y = sy(v, t.y1), w = t.w * v.s, h = (t.y1 - t.y0) * v.s;
  g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x + v.s * 0.6, y + v.s * 0.8, w, h);
  if (t.won) {
    const f = g.createLinearGradient(x, y, x + w, y + h);
    f.addColorStop(0, '#f3d88a'); f.addColorStop(0.5, '#b8892e'); f.addColorStop(1, '#ecc867');
    g.fillStyle = f;
  } else g.fillStyle = '#6b4a2e';
  g.beginPath(); g.roundRect(x, y, w, h, v.s * 1.2); g.fill();
  g.strokeStyle = t.won ? 'rgba(90,60,10,.6)' : 'rgba(255,230,190,.25)'; g.lineWidth = Math.max(1, v.s * 0.4);
  g.strokeRect(x + v.s * 1.2, y + v.s * 1.2, w - v.s * 2.4, h - v.s * 2.4);
  g.fillStyle = t.won ? 'rgba(70,45,10,.55)' : 'rgba(255,236,200,.35)';
  for (let i = 0; i < 3; i++) g.fillRect(x + v.s * 2.6, y + h * (0.42 + i * 0.14), w - v.s * 5.2, v.s * 0.6);
  if (t.won) { g.fillStyle = '#fff2c4'; star(g, x + w / 2, y + h * 0.24, v.s * 2); }
}

/** The stairs: up from the hall through the ceiling, or down through the floor from the landing. */
function stairs(g: G, v: View, t: Thing, look: Look): void {
  const x0 = sx(v, t.x - t.w / 2), w = t.w * v.s, n = 8;
  if (t.to! > look.level) {
    // a flight rising to the right, into the dark of the floor above
    const rise = 100 / n, run = t.w / n;
    for (let i = 0; i < n; i++) {
      const sx0 = x0 + i * run * v.s, top = sy(v, (i + 1) * rise);
      g.fillStyle = i % 2 ? '#5d3f27' : '#6b4a2e'; g.fillRect(sx0, top, run * v.s + 1, v.floor - top);
      g.fillStyle = '#8a6440'; g.fillRect(sx0, top, run * v.s + 1, v.s * 1.1);
    }
    const dark = g.createLinearGradient(0, sy(v, CEILING), 0, sy(v, 55));
    dark.addColorStop(0, 'rgba(14,10,8,.9)'); dark.addColorStop(1, 'rgba(14,10,8,0)');
    g.fillStyle = dark; g.fillRect(x0, sy(v, CEILING), w + v.s, sy(v, 55) - sy(v, CEILING));
    // the banister
    g.strokeStyle = '#3b2717'; g.lineWidth = v.s * 1.2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0 - v.s * 2, sy(v, 30)); g.lineTo(x0 + w, sy(v, CEILING + 26)); g.stroke();
    g.lineWidth = v.s * 0.6;
    for (let i = 0; i <= n; i += 2) { const bx = x0 + i * run * v.s, by = sy(v, i * rise + 2); g.beginPath(); g.moveTo(bx, by); g.lineTo(bx - v.s * 2 * (1 - i / n), by - 26 * v.s - v.s * 2 * (1 - i / n)); g.stroke(); }
    g.fillStyle = '#c99a3c'; g.beginPath(); g.arc(x0 - v.s * 2, sy(v, 30), v.s * 1.4, 0, TAU); g.fill();
  } else {
    // the stairwell: an opening in the floor with a rail around it, the top steps going down
    g.fillStyle = '#120d09'; g.fillRect(x0, v.floor, w, v.h - v.floor);
    for (let i = 0; i < 4; i++) { g.fillStyle = `rgba(107,74,46,${0.9 - i * 0.2})`; g.fillRect(x0 + w - (i + 1) * w / 5, v.floor + i * 5 * v.s, w / 5, v.s * 1.2); }
    g.fillStyle = '#3b2717';
    g.fillRect(x0 - v.s, sy(v, 22), w + v.s * 2, v.s * 1.6);
    for (let i = 0; i <= 6; i++) g.fillRect(x0 + i * (w - v.s) / 6, sy(v, 21), v.s, 21 * v.s);
    g.fillStyle = '#c99a3c'; g.beginPath(); g.arc(x0 - v.s, sy(v, 22.6), v.s * 1.3, 0, TAU); g.arc(x0 + w + v.s, sy(v, 22.6), v.s * 1.3, 0, TAU); g.fill();
  }
}

function table(g: G, v: View, t: Thing, look: Look): void {
  const x = sx(v, t.x - t.w / 2), w = t.w * v.s, top = sy(v, 26);
  g.fillStyle = '#3b2717';
  for (const lx of [0.08, 0.88]) g.fillRect(x + w * lx, top, v.s * 2.2, v.floor - top);
  g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x + w / 2, v.floor + v.s, w * 0.55, v.s * 1.6, 0, 0, TAU); g.fill();
  g.fillStyle = '#7b5532'; g.fillRect(x - v.s, top - v.s * 2, w + v.s * 2, v.s * 2.6);
  g.fillStyle = '#5b3d22'; g.fillRect(x - v.s, top + v.s * 0.6, w + v.s * 2, v.s * 0.8);
  // a painting lies on the table, amber if a step is ready for it
  const pw = w * 0.5, ph = v.s * 2.2, px = x + w * 0.22;
  g.fillStyle = look.ready ? '#b0802f' : '#8a7458'; g.fillRect(px, top - v.s * 2 - ph, pw, ph);
  g.fillStyle = '#e9d6a8'; g.fillRect(px + pw * 0.08, top - v.s * 2 - ph * 0.8, pw * 0.84, ph * 0.5);
  // jars and a swab
  for (const [jx, jh, c] of [[0.8, 5, 'rgba(210,170,90,.85)'], [0.88, 3.5, 'rgba(150,190,200,.8)']] as const) {
    g.fillStyle = c; g.fillRect(x + w * jx, top - v.s * (2 + jh), v.s * 2.4, v.s * jh);
    g.fillStyle = '#2b2b2b'; g.fillRect(x + w * jx - v.s * 0.2, top - v.s * (2.6 + jh), v.s * 2.8, v.s * 0.8);
  }
  // the lamp on its arm, lit over the work
  const ax = x + w * 0.08, ay = sy(v, 54);
  g.strokeStyle = '#2d2d2d'; g.lineWidth = v.s * 0.9; g.lineCap = 'round';
  g.beginPath(); g.moveTo(ax, top - v.s * 2); g.lineTo(ax + v.s * 4, ay); g.lineTo(x + w * 0.45, ay + v.s * 4); g.stroke();
  g.fillStyle = '#3a6b5a'; g.beginPath(); g.moveTo(x + w * 0.4, ay + v.s * 3); g.lineTo(x + w * 0.52, ay + v.s * 3); g.lineTo(x + w * 0.55, ay + v.s * 7); g.lineTo(x + w * 0.37, ay + v.s * 7); g.fill();
  if (!look.light) {
    g.save(); g.globalCompositeOperation = 'lighter';
    const cone = g.createLinearGradient(0, ay + v.s * 7, 0, top);
    cone.addColorStop(0, `rgba(255,232,170,${look.ready ? 0.32 : 0.16})`); cone.addColorStop(1, 'rgba(255,232,170,0)');
    g.fillStyle = cone; g.beginPath(); g.moveTo(x + w * 0.37, ay + v.s * 7); g.lineTo(x + w * 0.55, ay + v.s * 7); g.lineTo(x + w * 0.8, top - v.s * 2); g.lineTo(x + w * 0.12, top - v.s * 2); g.fill();
    g.restore();
  }
  if (look.ready && !look.calm) {
    // a sparkle over the work while a step waits
    const k = (look.t * 0.8) % 1, px2 = px + pw * (0.2 + 0.6 * ((look.t * 0.37) % 1)), py2 = top - v.s * (6 + k * 6);
    g.fillStyle = `rgba(255,236,170,${1 - k})`;
    star(g, px2, py2, v.s * 1.4);
  }
}

function star(g: G, x: number, y: number, r: number): void {
  g.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, d = i % 2 ? r * 0.35 : r; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
  g.fill();
}

function door(g: G, v: View, t: Thing): void {
  const x = sx(v, t.x - t.w / 2), w = t.w * v.s, h = (t.y1 - t.y0) * v.s, y = v.floor - h;
  g.fillStyle = '#d9c39a'; g.fillRect(x - v.s * 2, y - v.s * 2, w + v.s * 4, h + v.s * 2);
  g.fillStyle = '#4a2c1a'; g.fillRect(x, y, w, h);
  g.fillStyle = '#ffd98a'; g.fillRect(x + v.s * 2, y + v.s * 2, w - v.s * 4, v.s * 7);
  g.strokeStyle = '#2c1a0f'; g.lineWidth = v.s * 0.8;
  g.beginPath(); g.moveTo(x + w / 2, y + v.s * 10); g.lineTo(x + w / 2, v.floor); g.stroke();
  for (const k of [0, 1]) for (const r of [0, 1]) g.strokeRect(x + v.s * 2.4 + k * w / 2, y + v.s * 12 + r * (h - v.s * 14) / 2, w / 2 - v.s * 4.8, (h - v.s * 16) / 2);
  g.fillStyle = '#e8c35a'; g.beginPath(); g.arc(x + w / 2 - v.s * 2, y + h * 0.58, v.s * 0.9, 0, TAU); g.arc(x + w / 2 + v.s * 2, y + h * 0.58, v.s * 0.9, 0, TAU); g.fill();
  // the bell beside it, rung to open the doors
  g.fillStyle = '#c99a3c'; g.beginPath(); g.arc(x + w + v.s * 5, y + h * 0.45, v.s * 1.6, Math.PI, 0); g.lineTo(x + w + v.s * 7, y + h * 0.45 + v.s * 0.8); g.lineTo(x + w + v.s * 3, y + h * 0.45 + v.s * 0.8); g.fill();
}

function easel(g: G, v: View, t: Thing): void {
  const cx = sx(v, t.x), top = sy(v, t.y1);
  g.strokeStyle = '#6b4a2a'; g.lineWidth = v.s * 1.4; g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx, top); g.lineTo(cx - v.s * 9, v.floor); g.moveTo(cx, top); g.lineTo(cx + v.s * 9, v.floor); g.moveTo(cx, top + v.s * 4); g.lineTo(cx + v.s * 2, v.floor); g.stroke();
  g.fillStyle = '#efe6d2'; g.fillRect(cx - v.s * 9, top + v.s * 6, v.s * 18, v.s * 22);
  g.strokeStyle = 'rgba(80,60,40,.6)'; g.lineWidth = v.s * 0.5;
  g.beginPath(); g.moveTo(cx - v.s * 6, top + v.s * 24); g.quadraticCurveTo(cx - v.s * 2, top + v.s * 10, cx + v.s * 6, top + v.s * 20); g.arc(cx + v.s * 2, top + v.s * 14, v.s * 3, 0, TAU); g.stroke();
  g.fillStyle = '#6b4a2a'; g.fillRect(cx - v.s * 10, top + v.s * 28, v.s * 20, v.s * 1.4);
}

function crates(g: G, v: View, t: Thing): void {
  const x = sx(v, t.x - t.w / 2), w = t.w * v.s;
  const box = (bx: number, bw: number, bh: number, by: number) => {
    g.fillStyle = '#9b7447'; g.fillRect(bx, by - bh, bw, bh);
    g.strokeStyle = '#5d4126'; g.lineWidth = v.s * 0.6; g.strokeRect(bx, by - bh, bw, bh);
    g.beginPath(); g.moveTo(bx, by - bh); g.lineTo(bx + bw, by); g.moveTo(bx, by - bh / 2); g.lineTo(bx + bw, by - bh / 2); g.stroke();
  };
  box(x, w * 0.62, v.s * 14, v.floor);
  box(x + w * 0.5, w * 0.5, v.s * 9, v.floor);
  box(x + w * 0.08, w * 0.46, v.s * 8, v.floor - v.s * 14);
}

/** The mailbox by the door, on its post: the red flag is up while a letter is sealed. */
function mailbox(g: G, v: View, t: Thing, look: Look): void {
  const cx = sx(v, t.x), w = t.w * v.s, top = sy(v, t.y1), boxH = v.s * 9;
  g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(cx, v.floor + v.s, w * 0.5, v.s * 1.2, 0, 0, TAU); g.fill();
  g.fillStyle = '#3a2617'; g.fillRect(cx - v.s * 0.9, top + boxH, v.s * 1.8, v.floor - top - boxH);
  // the box, with a rounded lid
  g.fillStyle = '#2f5a48'; g.beginPath(); g.roundRect(cx - w / 2, top, w, boxH, [w / 2, w / 2, v.s * 0.6, v.s * 0.6]); g.fill();
  g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(cx - w / 2 + v.s, top + v.s * 3, v.s * 1.2, boxH - v.s * 4);
  g.fillStyle = '#1c2b25'; g.fillRect(cx - w * 0.3, top + boxH * 0.55, w * 0.6, v.s * 0.9);
  // the flag: up with a letter in it, down when it is empty
  const up = look.mail > 0, fx = cx + w / 2;
  g.save(); g.translate(fx, top + boxH * 0.6); g.rotate(up ? -Math.PI / 2 + (look.calm ? 0 : Math.sin(look.t * 3) * 0.06) : 0);
  g.fillStyle = '#b0322b'; g.fillRect(0, -v.s * 0.4, v.s * 6, v.s * 0.8); g.fillRect(v.s * 4, -v.s * 0.4, v.s * 2, v.s * 2.4);
  g.restore();
  if (up) {
    // a letter peeking out
    g.fillStyle = '#f2e6c8'; g.fillRect(cx - w * 0.22, top + boxH * 0.55 - v.s * 1.6, w * 0.44, v.s * 1.8);
    g.fillStyle = '#8f2a24'; g.beginPath(); g.arc(cx, top + boxH * 0.55 - v.s * 0.7, v.s * 0.6, 0, TAU); g.fill();
  }
}

/** The lectern in the lecture corner, with a little lamp and notes on it. */
function lectern(g: G, v: View, t: Thing): void {
  const cx = sx(v, t.x), top = sy(v, t.y1), w = t.w * v.s;
  g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(cx, v.floor + v.s, w * 0.6, v.s * 1.2, 0, 0, TAU); g.fill();
  g.fillStyle = '#4a311c'; g.fillRect(cx - w * 0.35, v.floor - v.s * 2, w * 0.7, v.s * 2);
  g.fillStyle = '#6b4a2a'; g.fillRect(cx - v.s * 2, top + v.s * 4, v.s * 4, v.floor - top - v.s * 5);
  // the slanted top, with the talk's notes
  g.fillStyle = '#7b5532'; g.beginPath(); g.moveTo(cx - w / 2, top + v.s * 5); g.lineTo(cx + w / 2, top); g.lineTo(cx + w / 2, top + v.s * 3); g.lineTo(cx - w / 2, top + v.s * 8); g.fill();
  g.fillStyle = '#f2e6c8'; g.beginPath(); g.moveTo(cx - w * 0.3, top + v.s * 3.6); g.lineTo(cx + w * 0.3, top + v.s * 0.6); g.lineTo(cx + w * 0.3, top + v.s * 1.8); g.lineTo(cx - w * 0.3, top + v.s * 4.8); g.fill();
  g.fillStyle = '#e8c35a'; g.beginPath(); g.arc(cx + w * 0.4, top - v.s * 2, v.s * 1.2, 0, TAU); g.fill();
  g.strokeStyle = '#3a2617'; g.lineWidth = v.s * 0.5; g.beginPath(); g.moveTo(cx + w * 0.4, top - v.s); g.lineTo(cx + w * 0.4, top + v.s * 0.4); g.stroke();
}

function bench(g: G, v: View, t: Thing): void {
  const x = sx(v, t.x - t.w / 2), w = t.w * v.s, top = sy(v, 11);
  g.fillStyle = '#3a2617'; g.fillRect(x + v.s * 2, top, v.s * 1.6, v.floor - top); g.fillRect(x + w - v.s * 3.6, top, v.s * 1.6, v.floor - top);
  g.fillStyle = '#7d2f35'; g.beginPath(); g.roundRect(x, top - v.s * 3, w, v.s * 4, v.s * 1.6); g.fill();
  g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + v.s, top - v.s * 2.6, w - v.s * 2, v.s * 0.8);
}

const COATS = ['#7a4b3a', '#3f5f4a', '#6b5a8a', '#8a6b2f', '#4a5f7a', '#8a3f4f', '#5a5a5a'];
const HAIR = ['#2a1a12', '#5a3a1e', '#8a5a2a', '#c9a25a', '#1a1a1a', '#7a2f1e'];
const SKIN = ['#f0c39b', '#d9a070', '#a8714a', '#7a4f32', '#f4d2b4'];

/** A visitor on the floor at screen x: smaller than the curator, a coat, a hat or a bag, and what they wish for over their head. */
export function drawVisitor(g: G, x: number, floor: number, s: number, f: Figure): void {
  const n = f.look, coat = COATS[n % COATS.length]!, hair = f.kind === 'elder' ? '#d8d4cc' : HAIR[(n >> 3) % HAIR.length]!, skin = SKIN[(n >> 5) % SKIN.length]!;
  const size = f.kind === 'child' ? 0.62 : f.kind === 'elder' ? 0.88 : 0.92;
  const swing = f.walking ? Math.sin(f.phase * Math.PI) * 0.45 : 0;
  const hop = f.beam > 0 ? Math.abs(Math.sin(f.t * 9)) * 2 : 0;
  g.save();
  g.translate(x, floor);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, s * 0.5, s * 5 * size, s * 1.1, 0, 0, TAU); g.fill();
  const k = s * 0.86 * size;
  g.save();
  g.scale(k * f.face, -k);
  g.translate(0, hop + (f.walking ? Math.abs(Math.sin(f.phase * Math.PI)) : 0));
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const a of [-swing, swing]) {
    g.strokeStyle = '#2a2630'; g.lineWidth = 3.2;
    g.beginPath(); g.moveTo(0, 13); g.lineTo(Math.sin(a) * 12, 13 - Math.cos(a) * 12); g.stroke();
  }
  if (f.kind === 'elder') { g.strokeStyle = '#5a3a1e'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(8, 18); g.lineTo(9, 0); g.stroke(); }
  // the coat
  g.fillStyle = coat;
  g.beginPath(); g.moveTo(-4.6, 28); g.lineTo(4.6, 28); g.quadraticCurveTo(7, 18, 7.4, 10); g.lineTo(-7.4, 10); g.quadraticCurveTo(-7, 18, -4.6, 28); g.fill();
  if (f.kind === 'student') { g.fillStyle = '#c9a25a'; g.fillRect(-9, 12, 4, 7); g.strokeStyle = '#7a5a2a'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-7, 19); g.lineTo(3, 27); g.stroke(); }
  g.strokeStyle = coat; g.lineWidth = 3; g.beginPath(); g.moveTo(1, 26); g.lineTo(1 + Math.sin(-swing) * 7, 26 - Math.cos(swing) * 9); g.stroke();
  // the head
  g.fillStyle = skin; g.beginPath(); g.arc(0.6, 34, 7, 0, TAU); g.fill();
  g.fillStyle = hair; g.beginPath(); g.arc(0.2, 35, 7.3, 0.2 * Math.PI, 1.1 * Math.PI); g.fill();
  if (f.kind === 'adult' && n % 3 === 0) { g.fillStyle = '#2a2630'; g.fillRect(-7, 39.5, 15, 1.6); g.fillRect(-4.5, 40, 10, 4.5); }
  g.fillStyle = '#2a1a12'; g.beginPath(); g.arc(4.4, 34.4, f.beam > 0 ? 0.5 : 0.8, 0, TAU); g.fill();
  if (f.beam > 0) { g.strokeStyle = '#2a1a12'; g.lineWidth = 0.7; g.beginPath(); g.arc(4.2, 31.6, 1.6, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
  g.restore();
  const top = -(44 + hop) * k;
  if (f.beam > 0) {
    // delight: a few gold sparks
    g.fillStyle = '#f2c94c';
    for (let i = 0; i < 3; i++) star(g, (i - 1) * s * 4, top - s * (2 + Math.sin(f.t * 6 + i) * 1.2), s * 1.2);
  } else if (f.bubble) {
    g.font = `600 ${Math.min(17, Math.max(12, s * 2.5))}px system-ui, sans-serif`;
    const w = g.measureText(f.bubble).width + s * 3, h = s * 5.4, by = top - h - s * 1.5;
    g.fillStyle = 'rgba(250,244,230,.95)'; g.beginPath(); g.roundRect(-w / 2, by, w, h, s * 1.6); g.fill();
    g.beginPath(); g.moveTo(-s, by + h); g.lineTo(s, by + h); g.lineTo(0, by + h + s * 1.5); g.fill();
    g.fillStyle = '#3a2617'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(f.bubble, 0, by + h / 2 + s * 0.2);
  }
  g.restore();
}

/** The curator, standing on the floor at screen x. */
export function drawCurator(g: G, x: number, floor: number, s: number, p: Pose): void {
  const swing = Math.sin(p.phase * Math.PI) * (0.25 + 0.4 * p.pace);
  const moving = Math.min(1, p.pace * 3);
  const bob = Math.abs(Math.sin(p.phase * Math.PI)) * 1.4 * moving + Math.sin(p.t * 2.2) * 0.25 * (1 - moving);
  g.save();
  g.translate(x, floor);
  // the shadow stays on the floor
  g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(0, s * 0.6, s * (7 - bob), s * 1.4, 0, 0, TAU); g.fill();
  const turn = Math.abs(p.turn) < 0.12 ? 0.12 * Math.sign(p.turn || 1) : p.turn;
  const k = s * 0.86;
  g.scale(k * turn * (1 + p.squash), -k * (1 - p.squash));
  g.translate(0, bob);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const leg = (a: number, c: string) => {
    const fx = Math.sin(a) * 13, fy = 13 - Math.cos(a) * 13;
    g.strokeStyle = c; g.lineWidth = 3.6;
    g.beginPath(); g.moveTo(0, 14); g.lineTo(fx, fy + 1); g.stroke();
    g.fillStyle = '#1d1512'; g.beginPath(); g.ellipse(fx + 1.4, fy + 0.6, 2.8, 1.5, 0, 0, TAU); g.fill();
  };
  const arm = (a: number, back: boolean) => {
    const sx0 = back ? -1 : 1, hx = sx0 + Math.sin(a) * 9, hy = 26 - Math.cos(a) * 9, ex = sx0 + Math.sin(a) * 4.5, ey = 26 - Math.cos(a) * 4.5;
    g.strokeStyle = back ? '#3e6488' : '#4f7aa0'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(sx0, 26); g.lineTo(ex, ey); g.stroke();
    g.strokeStyle = back ? '#d9a882' : '#f0c39b'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(ex, ey); g.lineTo(hx, hy); g.stroke();
    g.fillStyle = back ? '#d9a882' : '#f0c39b'; g.beginPath(); g.arc(hx, hy, 1.6, 0, TAU); g.fill();
  };
  leg(-swing, '#24222c');
  arm(swing * 0.9, true);
  leg(swing, '#2f2c38');
  // the smock, and the apron over it with brushes in its pocket
  g.fillStyle = '#4f7aa0';
  g.beginPath(); g.moveTo(-5, 28.5); g.lineTo(5, 28.5); g.quadraticCurveTo(7.6, 20, 7.8, 12); g.lineTo(-7.8, 12); g.quadraticCurveTo(-7.6, 20, -5, 28.5); g.fill();
  g.fillStyle = '#efe3c8';
  g.beginPath(); g.moveTo(-2, 25); g.lineTo(5.4, 25); g.quadraticCurveTo(7, 18, 7, 12.6); g.lineTo(-3, 12.6); g.closePath(); g.fill();
  for (const [bx, c] of [[2.6, '#c0392b'], [3.8, '#f2c94c'], [5, '#2e86c1']] as const) {
    g.strokeStyle = '#7a5532'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(bx, 17); g.lineTo(bx + 0.3, 21.5); g.stroke();
    g.fillStyle = c; g.beginPath(); g.arc(bx + 0.3, 21.8, 0.6, 0, TAU); g.fill();
  }
  g.fillStyle = '#d8c9a8'; g.fillRect(1.6, 15, 4.6, 3);
  // the head
  g.fillStyle = '#e8b48c'; g.fillRect(-1.2, 27.5, 2.4, 2.4);
  g.fillStyle = '#f0c39b'; g.beginPath(); g.arc(0.6, 35, 8, 0, TAU); g.fill();
  g.fillStyle = '#3b2618';
  g.beginPath(); g.arc(0.2, 36, 8.3, 0.25 * Math.PI, 1.15 * Math.PI); g.quadraticCurveTo(-2, 39, 4, 40.5); g.quadraticCurveTo(7.5, 40, 8.4, 37.4); g.fill();
  g.beginPath(); g.arc(-7.4, 38.6, 3.1, 0, TAU); g.fill();
  g.fillStyle = '#e3a882'; g.beginPath(); g.arc(-1.4, 34.4, 1.6, 0, TAU); g.fill();
  g.fillStyle = 'rgba(230,110,110,.35)'; g.beginPath(); g.arc(4.6, 31.8, 1.6, 0, TAU); g.fill();
  g.fillStyle = '#e6ad86'; g.beginPath(); g.arc(8.4, 33.6, 1.1, 0, TAU); g.fill();
  if (p.blink) { g.strokeStyle = '#2a1a12'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(4, 35); g.lineTo(6, 35); g.stroke(); }
  else { g.fillStyle = '#2a1a12'; g.beginPath(); g.ellipse(5, 35.2, 0.8, 1.1, 0, 0, TAU); g.fill(); }
  g.strokeStyle = '#8a6a3a'; g.lineWidth = 0.55;
  g.beginPath(); g.arc(5, 35.2, 2.3, 0, TAU); g.moveTo(2.7, 35.6); g.lineTo(-0.2, 36.2); g.stroke();
  arm(-swing * 0.9, false);
  g.restore();
}

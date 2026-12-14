// The visitors, drawn on a canvas: in the opening hour over the building, and on the benches at a gallery talk.

/** A visitor during the opening hour, as drawn. */
export interface Figure {
  kind: 'adult' | 'child' | 'elder' | 'student' | 'critic' | 'agnes';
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

const TAU = Math.PI * 2;
type G = CanvasRenderingContext2D;

function star(g: G, x: number, y: number, r: number): void {
  g.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, d = i % 2 ? r * 0.35 : r; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
  g.fill();
}

const COATS = ['#7a4b3a', '#3f5f4a', '#6b5a8a', '#8a6b2f', '#4a5f7a', '#8a3f4f', '#5a5a5a'];
const HAIR = ['#2a1a12', '#5a3a1e', '#8a5a2a', '#c9a25a', '#1a1a1a', '#7a2f1e'];
const SKIN = ['#f0c39b', '#d9a070', '#a8714a', '#7a4f32', '#f4d2b4'];

/** A visitor on the floor at screen x: smaller than the curator, a coat, a hat or a bag, and what they wish for over their head. */
export function drawVisitor(g: G, x: number, floor: number, s: number, f: Figure): void {
  const old = f.kind === 'elder' || f.kind === 'agnes';
  const n = f.look, coat = f.kind === 'critic' ? '#22201f' : f.kind === 'agnes' ? '#8a76a8' : COATS[n % COATS.length]!, hair = old ? '#d8d4cc' : HAIR[(n >> 3) % HAIR.length]!, skin = SKIN[(n >> 5) % SKIN.length]!;
  const size = f.kind === 'child' ? 0.62 : old ? 0.88 : 0.92;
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
  if (old) { g.strokeStyle = '#5a3a1e'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(8, 18); g.lineTo(9, 0); g.stroke(); }
  // the coat
  g.fillStyle = coat;
  g.beginPath(); g.moveTo(-4.6, 28); g.lineTo(4.6, 28); g.quadraticCurveTo(7, 18, 7.4, 10); g.lineTo(-7.4, 10); g.quadraticCurveTo(-7, 18, -4.6, 28); g.fill();
  if (f.kind === 'student') { g.fillStyle = '#c9a25a'; g.fillRect(-9, 12, 4, 7); g.strokeStyle = '#7a5a2a'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-7, 19); g.lineTo(3, 27); g.stroke(); }
  g.strokeStyle = coat; g.lineWidth = 3; g.beginPath(); g.moveTo(1, 26); g.lineTo(1 + Math.sin(-swing) * 7, 26 - Math.cos(swing) * 9); g.stroke();
  // the head
  g.fillStyle = skin; g.beginPath(); g.arc(0.6, 34, 7, 0, TAU); g.fill();
  g.fillStyle = hair; g.beginPath(); g.arc(0.2, 35, 7.3, 0.2 * Math.PI, 1.1 * Math.PI); g.fill();
  if (f.kind === 'critic') { g.fillStyle = '#b3261e'; g.fillRect(-5, 26, 10, 2.4); g.fillStyle = '#f1ece0'; g.fillRect(5, 14, 5, 7); }
  if (f.kind === 'agnes') { g.fillStyle = '#5a3a6e'; g.fillRect(-9, 39.5, 19, 1.8); g.beginPath(); g.ellipse(0.5, 41, 6, 4, 0, 0, Math.PI); g.fill(); }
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

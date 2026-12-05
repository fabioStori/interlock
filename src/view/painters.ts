// Six backdrops, each painted in the manner of one painter. Each takes eight colours, so it can be repainted in the colours of any painting.
import { Brush, mix, TAU, type Marks, type Painter, type Palette } from './brush';

type Eight = [string, string, string, string, string, string, string, string];
type Pt = [number, number];
const cubic = (a: Pt, b: Pt, c: Pt, d: Pt, t: number): Pt => { const s = 1 - t; return [s * s * s * a[0] + 3 * s * s * t * b[0] + 3 * s * t * t * c[0] + t * t * t * d[0], s * s * s * a[1] + 3 * s * s * t * b[1] + 3 * s * t * t * c[1] + t * t * t * d[1]]; };

// ---- Monet: the lily pond at Giverny, willows hanging in the water, pads in flower
export const monet: Painter = (b, p) => {
  const { w, h, u } = b, [deep, willow, blue, pad, lilac, padLight, flower, pale] = p as Eight;
  b.fill(b.linear(0, 0, 0, h, [[0, mix(pale, lilac, 0.45)], [0.28, lilac], [0.62, blue], [1, mix(deep, blue, 0.35)]]));
  const tint = (y: number): string[] => (y < 0.3 ? [pale, lilac, lilac, mix(lilac, flower, 0.3), mix(pale, padLight, 0.3)] : y < 0.65 ? [lilac, blue, blue, mix(blue, pad, 0.3), mix(lilac, flower, 0.25), deep] : [blue, deep, deep, mix(deep, willow, 0.5), lilac, mix(blue, pad, 0.35)]);
  // broad wet strokes first, to melt the colours into one another
  for (let i = 0, n = (w * h) / (2400 * u * u); i < n; i++) { const x = b.rand(-60, w + 60), y = b.rand(-30, h + 30); b.stroke(x, y, b.rand(-0.12, 0.12), b.rand(80, 150) * u, b.rand(22, 34) * u, b.pick(tint(y / h)), 0.2, b.rand(-6, 6) * u, 7); }
  // willow reflections hanging from the top, dark at their roots
  const curtains = Math.max(2, Math.round(w / (360 * u)));
  for (let c = 0; c < curtains; c++) {
    const cx = ((c + b.rand(0.2, 0.8)) / curtains) * w, cw = b.rand(110, 210) * u, deepest = h * b.rand(0.34, 0.6);
    for (let i = 0, n = (cw * deepest) / (420 * u * u); i < n; i++) { const y = Math.pow(b.r(), 1.8) * deepest, x = cx + (b.r() - 0.5) * cw; b.stroke(x, y, Math.PI / 2, b.rand(50, 100) * u, b.rand(16, 26) * u, mix(deep, willow, 0.5), 0.16 * (1 - y / deepest), 0, 6); }
    for (let i = 0, n = (cw * deepest) / (240 * u * u); i < n; i++) {
      const y = Math.pow(b.r(), 1.5) * deepest, x = cx + (b.r() - 0.5) * cw * (1 - (y / deepest) * 0.4);
      b.stroke(x, y, Math.PI / 2 + b.rand(-0.14, 0.14), b.rand(26, 64) * u, b.rand(4, 8) * u, b.pick([willow, willow, deep, mix(willow, padLight, 0.35), mix(willow, blue, 0.5)]), 0.55 * (1 - (y / deepest) * 0.75), b.rand(-5, 5) * u, 4);
    }
  }
  // the ripples: smaller strokes that keep to the water's level
  for (let i = 0, n = (w * h) / (2400 * u * u); i < n; i++) { const x = b.rand(-30, w + 30), y = b.rand(-10, h + 10); b.stroke(x, y, b.rand(-0.1, 0.1), b.rand(36, 90) * u, b.rand(7, 13) * u, b.pick(tint(y / h)), 0.24, b.rand(-5, 5) * u, 6); }
  // sky caught on the surface
  for (let i = 0, n = (w * h) / (11000 * u * u); i < n; i++) { const y = Math.pow(b.r(), 1.6) * h, x = b.rand(0, w); b.stroke(x, y, b.rand(-0.06, 0.06), b.rand(16, 40) * u, b.rand(3, 5) * u, b.pick([pale, pale, mix(pale, flower, 0.3), mix(pale, padLight, 0.3)]), 0.38 * (1 - (y / h) * 0.6), b.rand(-2, 2) * u, 3); }
  // lily pads: small and flat far away, wide near the bottom
  const lights: Marks['lights'] = [];
  const clusters = Math.round((w * h) / (60000 * u * u));
  for (let c = 0; c < clusters; c++) {
    const cy = (0.08 + Math.pow(b.r(), 0.75) * 0.98) * h, cx = b.rand(-0.05, 1.05) * w, near = cy / h, spread = (50 + 150 * near) * u;
    for (let k = 0, pads = Math.round(b.rand(2, 7)); k < pads; k++) {
      const x = cx + (b.r() - 0.5) * spread * 2, y = cy + (b.r() - 0.5) * spread * 0.45, depth = Math.max(0.06, y / h);
      const rx = (12 + 62 * Math.pow(depth, 1.3)) * u * b.rand(0.75, 1.2), ry = rx * b.rand(0.3, 0.4), notch = b.rand(0, TAU);
      b.g.globalAlpha = 0.35; b.g.fillStyle = mix(deep, willow, 0.4); b.g.beginPath(); b.g.ellipse(x + rx * 0.06, y + ry * 0.28, rx * 1.02, ry * 1.02, 0, 0, TAU); b.g.fill();
      b.g.globalAlpha = 0.9; b.g.fillStyle = mix(pad, willow, 0.35); b.g.beginPath(); b.g.ellipse(x, y, rx, ry, 0, notch + 0.25, notch + TAU - 0.25); b.g.lineTo(x, y); b.g.fill(); b.g.globalAlpha = 1;
      for (let d = 0, dabs = Math.max(5, Math.round(rx / (2.6 * u))); d < dabs; d++) {
        const a = b.rand(0, TAU), rr = Math.sqrt(b.r()) * 0.82, px = x + Math.cos(a) * rx * rr, py = y + Math.sin(a) * ry * rr;
        b.stroke(px, py, b.rand(-0.3, 0.3), rx * b.rand(0.25, 0.5), ry * b.rand(0.22, 0.4), b.pick([pad, pad, padLight, mix(pad, willow, 0.5), mix(padLight, pale, 0.3)]), 0.7, 0, 4);
      }
      b.stroke(x - rx * 0.15, y - ry * 0.35, b.rand(-0.1, 0.1), rx * 0.7, Math.max(2 * u, ry * 0.16), mix(padLight, pale, 0.4), 0.5, 0, 3);
      if (b.r() < 0.3 && depth > 0.15) {
        const fx = x + b.rand(-0.3, 0.3) * rx, fy = y - ry * 0.3, fr = Math.max(7 * u, rx * 0.3);
        for (let q = 0; q < 11; q++) { const a = -Math.PI / 2 + b.rand(-1.35, 1.35); b.stroke(fx + Math.cos(a) * fr * 0.35, fy + Math.sin(a) * fr * 0.3, a, fr * b.rand(0.55, 0.85), fr * 0.32, b.pick([flower, flower, mix(flower, pale, 0.55), pale]), 0.92, 0, 3); }
        b.dot(fx, fy, fr * 0.2, mix(pale, '#ffcf40', 0.65), 0.95);
        lights.push({ x: fx / w, y: fy / h, r: (fr * 2.4) / Math.min(w, h) });
      }
    }
  }
  b.fill(b.radial(w * 0.6, h * 0.1, Math.max(w, h) * 0.7, [[0, 'rgba(255,250,235,0.18)'], [1, 'rgba(255,250,235,0)']]));
  b.grain(0.06);
  b.vignette(deep, 0.3);
  return { lights };
};

// ---- Van Gogh: a night sky that swirls, stars with halos, a cypress like a flame
export const vangogh: Painter = (b, p) => {
  const { w, h, u } = b, [night, cypress, cobalt, blue, sky, ochre, star, cream] = p as Eight;
  const tall = h > w, horizon = h * (tall ? 0.78 : 0.72), m = Math.min(w, h);
  b.fill(b.linear(0, 0, 0, h, [[0, mix(night, cobalt, 0.5)], [0.5, cobalt], [0.72, mix(cobalt, blue, 0.6)], [1, night]]));
  const swirls = [{ x: w * 0.47, y: horizon * 0.42, r: m * 0.3, s: 1 }, { x: w * 0.2, y: horizon * 0.62, r: m * 0.18, s: -1 }, { x: w * 0.78, y: horizon * 0.66, r: m * 0.16, s: 1 }];
  const stars = (tall
    ? [[0.12, 0.1, 26], [0.5, 0.06, 22], [0.82, 0.24, 26], [0.2, 0.44, 22], [0.6, 0.5, 20], [0.9, 0.62, 18], [0.32, 0.74, 18]]
    : [[0.07, 0.14, 30], [0.3, 0.08, 26], [0.56, 0.1, 22], [0.7, 0.3, 28], [0.95, 0.4, 24], [0.12, 0.58, 20], [0.4, 0.68, 18], [0.6, 0.58, 20]]
  ).map(([x, y, r]) => ({ x: x! * w, y: y! * horizon, r: r! * u * (tall ? 1.4 : 1) }));
  const moon = { x: w * (tall ? 0.78 : 0.88), y: h * 0.12, r: 46 * u * (tall ? 1.4 : 1) }, lights = [...stars, moon];
  const flow = (x: number, y: number): number => {
    let vx = 1, vy = Math.sin(x / (w * 0.18) + y / (h * 0.3)) * 0.35;
    for (const s of swirls) { const dx = x - s.x, dy = y - s.y, d = Math.sqrt(dx * dx + dy * dy) + 1, f = Math.exp(-(d * d) / (s.r * s.r)) * 3.2; vx += (-dy / d) * f * s.s; vy += (dx / d) * f * s.s; }
    for (const s of lights) { const dx = x - s.x, dy = y - s.y, d = Math.sqrt(dx * dx + dy * dy) + 1, f = Math.exp(-(d * d) / (s.r * s.r * 9)) * 2.5; vx += (-dy / d) * f; vy += (dx / d) * f; }
    return Math.atan2(vy, vx);
  };
  const glow = (x: number, y: number): number => { let v = 0; for (const s of lights) v = Math.max(v, Math.exp(-((x - s.x) ** 2 + (y - s.y) ** 2) / (s.r * s.r * 10))); return v; };
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0, n = (w * horizon) / ((pass ? 480 : 1000) * u * u); i < n; i++) {
      let x = b.rand(-30, w + 30), y = b.rand(-20, horizon + 30 * u);
      const pts: Pt[] = [[x, y]], steps = Math.round(b.rand(5, 11)), step = (pass ? 5 : 8) * u;
      for (let k = 0; k < steps; k++) { const a = flow(x, y); x += Math.cos(a) * step; y += Math.sin(a) * step; pts.push([x, y]); }
      const lit = glow(x, y), col = lit > 0.35 ? b.pick([cream, star, sky]) : lit > 0.12 ? b.pick([sky, blue, cream]) : b.pick(pass ? [blue, sky, cobalt, blue] : [cobalt, blue, night, cobalt]);
      b.trail(pts, (pass ? 5 : 9) * u, col, pass ? 0.85 : 0.7, pass ? 4 : 5);
    }
  }
  // stars and moon: a soft glow, a broken halo of thick strokes, a bright heart
  for (const s of lights) {
    const isMoon = s === moon;
    b.fill(b.radial(s.x, s.y, s.r * 2.6, [[0, `${cream}66`], [0.5, `${star}22`], [1, `${star}00`]]));
    for (const [rr, cols] of [[s.r * 1.9, [sky, cream, sky, blue]], [s.r * 1.25, [star, cream, ochre]]] as const) {
      for (let k = 0, n = Math.round(rr / (4.5 * u)) + 6; k < n; k++) {
        if (b.r() < 0.25) continue;
        const a = (k / n) * TAU + b.rand(-0.12, 0.12), r = rr * b.rand(0.9, 1.1);
        b.stroke(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, a + Math.PI / 2 + b.rand(-0.15, 0.15), rr * b.rand(0.35, 0.6), 6 * u, b.pick(cols), 0.9, rr * 0.06, 3);
      }
    }
    b.dot(s.x, s.y, s.r * 0.72, isMoon ? star : mix(star, cream, 0.3), 0.95);
    for (let k = 0; k < 22; k++) { const a = b.rand(0, TAU), r = Math.sqrt(b.r()) * s.r * 0.6; b.stroke(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, a + Math.PI / 2, s.r * 0.4, 4.5 * u, b.pick(isMoon ? [star, ochre, cream] : [cream, star, cream]), 0.9, 0, 3); }
    if (isMoon) { b.g.save(); b.g.beginPath(); b.g.arc(s.x, s.y, s.r * 0.74, 0, TAU); b.g.clip(); b.dot(s.x + s.r * 0.32, s.y - s.r * 0.18, s.r * 0.6, mix(cobalt, night, 0.2), 0.92); b.g.restore(); }
  }
  // rolling hills, painted along their own slopes, and a village at their foot
  const hill = (x: number, k: number) => horizon + Math.sin(x / (w * 0.21) + k * 2) * h * 0.035 + Math.sin(x / (w * 0.07) + k) * h * 0.012 + k * h * 0.07;
  for (let k = 0; k < 3; k++) {
    b.shape([[0, h], ...Array.from({ length: 41 }, (_, i) => [(i / 40) * w, hill((i / 40) * w, k)] as Pt), [w, h]], mix(night, k === 1 ? cypress : cobalt, 0.45 - k * 0.12));
    for (let i = 0, n = (w * h * 0.1) / (220 * u * u); i < n; i++) {
      const x = b.rand(-20, w + 20), base = hill(x, k), y = base + Math.pow(b.r(), 1.5) * h * 0.1, a = Math.atan2(hill(x + 4, k) - hill(x - 4, k), 8);
      if (k < 2 && y > hill(x, k + 1)) continue;
      b.stroke(x, y, a + b.rand(-0.12, 0.12), b.rand(22, 44) * u, 6 * u, b.pick(k === 1 ? [cypress, night, mix(cypress, ochre, 0.3), blue] : [cobalt, night, blue, mix(cypress, cobalt, 0.5), sky]), 0.85, b.rand(-2, 2) * u, 4);
    }
  }
  for (let i = 0, n = Math.round(w / (48 * u)); i < n; i++) {
    const x = b.rand(0.03, 0.97) * w, y = hill(x, 1) + b.rand(0.005, 0.04) * h, s = b.rand(10, 17) * u;
    b.shape([[x - s, y], [x - s, y - s * 0.9], [x - s * 1.1, y - s * 0.9], [x, y - s * 1.6], [x + s * 1.1, y - s * 0.9], [x + s, y - s * 0.9], [x + s, y]], b.pick([mix(night, cobalt, 0.35), mix(night, ochre, 0.25)]));
    if (b.r() < 0.75) b.stroke(x + b.rand(-0.45, 0.45) * s, y - s * 0.45, 0, s * 0.5, s * 0.4, b.pick([star, ochre, cream]), 0.95, 0, 2);
  }
  const sx = w * 0.42, sy = hill(w * 0.42, 1) + 0.01 * h;
  b.shape([[sx - 8 * u, sy], [sx - 8 * u, sy - 40 * u], [sx, sy - 90 * u], [sx + 8 * u, sy - 40 * u], [sx + 8 * u, sy]], mix(night, cobalt, 0.3));
  // a cypress rising in flames at the side
  const cx = w * (tall ? 0.88 : 0.93), base = h * 1.02, top = h * (tall ? 0.4 : 0.18), half = Math.min(w * 0.07, 72 * u);
  for (let i = 0; i < 300; i++) {
    const t = b.r(), y = base - (base - top) * t, wid = half * Math.sin(Math.min(1, (1 - t) * 1.3) * Math.PI * 0.55) * (1 - t * 0.55), x = cx + (b.r() - 0.5) * wid * 2 + Math.sin(t * 9) * half * 0.15;
    const pts: Pt[] = [[x, y]]; let px = x, py = y;
    for (let k = 0; k < 7; k++) { py -= 7 * u; px += Math.sin(py / (28 * u) + i) * 2.5 * u; pts.push([px, py]); }
    b.trail(pts, 7 * u, b.pick([cypress, cypress, night, mix(cypress, ochre, 0.3), mix(cypress, sky, 0.2)]), 0.9, 4);
  }
  b.grain(0.08);
  b.vignette(night, 0.32);
  return { lights: lights.map((s) => ({ x: s.x / w, y: s.y / h, r: (s.r * 2.4) / m })) };
};

// ---- Hokusai: a woodblock print, flat inks graded by hand, a great wave and Fuji far off
export const hokusai: Painter = (b, p) => {
  const { w, h, u } = b, [ink, prussian, blue, paleBlue, tan, red, paper, foam] = p as Eight, g = b.g;
  const tall = h > w, m = Math.min(w, h);
  b.fill(b.linear(0, 0, 0, h, [[0, mix(prussian, ink, 0.3)], [0.12, mix(prussian, paleBlue, 0.3)], [0.3, paper], [0.6, mix(paper, tan, 0.3)], [1, tan]]));
  // mist bands, flat and rounded, in a warm ink
  for (let i = 0, n = tall ? 5 : 4; i < n; i++) {
    const y = h * (0.14 + i * 0.1), x = b.rand(-0.2, 0.55) * w, len = b.rand(0.3, 0.55) * w, t = b.rand(16, 26) * u;
    g.globalAlpha = 0.5; g.fillStyle = mix(paper, red, 0.3); g.beginPath(); g.roundRect(x, y, len, t, t / 2); g.fill(); g.globalAlpha = 1;
  }
  // Fuji, far off, snow on its head
  const fx = w * (tall ? 0.6 : 0.62), fy = h * (tall ? 0.46 : 0.42), fw = m * (tall ? 0.34 : 0.26), fh = fw * 0.5;
  b.shape([[fx - fw, fy + fh], [fx - fw * 0.13, fy], [fx + fw * 0.13, fy], [fx + fw, fy + fh]], b.linear(0, fy, 0, fy + fh, [[0, blue], [1, mix(blue, paper, 0.45)]]));
  b.shape([[fx - fw * 0.42, fy + fh * 0.42], [fx - fw * 0.13, fy], [fx + fw * 0.13, fy], [fx + fw * 0.42, fy + fh * 0.42], [fx + fw * 0.28, fy + fh * 0.33], [fx + fw * 0.16, fy + fh * 0.46], [fx + fw * 0.02, fy + fh * 0.3], [fx - fw * 0.12, fy + fh * 0.44], [fx - fw * 0.26, fy + fh * 0.32]], foam);
  // the sea: swell after swell, each flat blue under a pale crest line
  const sea = fy + fh * 0.9;
  for (let row = 0; row < 8; row++) {
    const y0 = sea + row * (h - sea) * 0.16, amp = (5 + row * 3.5) * u, len = (70 + row * 26) * u, off = b.rand(0, len);
    const crest: Pt[] = [];
    for (let x = -len; x <= w + len; x += 5 * u) crest.push([x, y0 - Math.abs(Math.sin(((x + off) / len) * Math.PI)) * amp * 2]);
    b.shape([[0, h], ...crest, [w, h]], row % 2 ? blue : mix(prussian, blue, 0.45));
    for (const [col, lw, dy, a] of [[paleBlue, 2.6, 4, 0.9], [ink, 1.4, 0, 0.55]] as const) {
      g.strokeStyle = col; g.lineWidth = lw * u; g.globalAlpha = a; g.beginPath(); crest.forEach(([x, y], i) => (i ? g.lineTo(x, y + dy * u) : g.moveTo(x, y + dy * u))); g.stroke();
    }
    g.globalAlpha = 1;
  }
  // a great wave rearing up, its crest breaking into claws of foam
  const wave = (ox: number, oy: number, s: number, flip: number) => {
    const P = ([x, y]: Pt): Pt => [ox + x * s * flip, oy + y * s];
    const segs: [Pt, Pt, Pt, Pt][] = [
      [[0, 1], [0.02, 0.62], [0.1, 0.38], [0.3, 0.2]],
      [[0.3, 0.2], [0.45, 0.06], [0.68, 0.03], [0.82, 0.14]],
      [[0.82, 0.14], [0.94, 0.23], [0.96, 0.38], [0.88, 0.46]],
      [[0.88, 0.46], [0.84, 0.37], [0.78, 0.33], [0.72, 0.37]],
      [[0.72, 0.37], [0.62, 0.45], [0.6, 0.72], [0.7, 1]],
    ];
    const path = () => { g.beginPath(); g.moveTo(...P(segs[0]![0])); for (const [, c1, c2, e] of segs) g.bezierCurveTo(...P(c1), ...P(c2), ...P(e)); g.closePath(); };
    path(); g.fillStyle = b.linear(ox, oy, ox + s * 0.7 * flip, oy + s, [[0, blue], [0.45, prussian], [1, mix(prussian, ink, 0.5)]]); g.fill();
    // lines of water inside the wave, following its back
    g.save(); path(); g.clip(); g.strokeStyle = paleBlue; g.lineWidth = 2.2 * u; g.globalAlpha = 0.8;
    for (let k = 1; k < 9; k++) { const t = k * 0.07, sh = ([x, y]: Pt): Pt => P([x + t * 0.55, y + t * 0.9]); g.beginPath(); g.moveTo(...sh(segs[0]![0])); for (const [, c1, c2, e] of segs.slice(0, 2)) g.bezierCurveTo(...sh(c1), ...sh(c2), ...sh(e)); g.stroke(); }
    g.restore(); g.globalAlpha = 1;
    g.strokeStyle = ink; g.lineWidth = 2 * u; path(); g.stroke();
    // the lip of foam along the crest
    const crest: Pt[] = [];
    for (const sg of segs.slice(1, 4)) for (let t = 0; t < 1; t += 0.05) crest.push(P(cubic(...sg, t)));
    g.strokeStyle = foam; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = s * 0.045; g.beginPath(); crest.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.stroke();
    // claws: fingers of foam reaching forward and curling down
    for (let i = 4; i < crest.length - 2; i++) {
      const [x, y] = crest[i]!, [x2, y2] = crest[i + 1]!, ta = Math.atan2(y2 - y, x2 - x), out = ta - Math.PI / 2 * flip, L = s * b.rand(0.05, 0.085) * (0.6 + i / crest.length);
      const ex = x + Math.cos(out) * L + Math.cos(ta) * L * 0.6, ey = y + Math.sin(out) * L + Math.sin(ta) * L * 0.6;
      for (const [col, lw] of [[ink, s * 0.03], [foam, s * 0.02]] as const) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(out) * L * 1.1, y + Math.sin(out) * L * 1.1, ex, ey); g.stroke(); }
    }
    // spray thrown off the crest
    for (let k = 0; k < 60; k++) { const [x, y] = crest[Math.floor(b.rand(crest.length * 0.3, crest.length))]!; b.dot(x + b.rand(-0.02, 0.14) * s * flip, y + b.rand(-0.1, 0.12) * s, b.rand(1.5, 4.5) * u, foam, 0.95); }
  };
  const ws = m * (tall ? 0.55 : 0.62);
  wave(-ws * (tall ? 0.18 : 0.1), h - ws * 0.98, ws, 1);
  wave(w + ws * 0.12, h - ws * 0.62, ws * 0.62, -1);
  // a red seal in the corner, as printers stamped their sheets
  const ss = 22 * u, sx = w - ss * 2.2, sy = ss * 1.2;
  g.fillStyle = red; g.globalAlpha = 0.9; g.beginPath(); g.roundRect(sx, sy, ss, ss * 1.3, 2 * u); g.fill(); g.globalAlpha = 1;
  g.strokeStyle = paper; g.lineWidth = 1.6 * u; g.strokeRect(sx + 3 * u, sy + 3 * u, ss - 6 * u, ss * 1.3 - 6 * u);
  // the grain of the woodblock, and paper fibres
  g.globalAlpha = 0.045; g.strokeStyle = ink; g.lineWidth = u;
  for (let i = 0; i < h; i += 3 * u) { g.beginPath(); g.moveTo(0, i); g.bezierCurveTo(w * 0.3, i + b.rand(-4, 4) * u, w * 0.7, i + b.rand(-4, 4) * u, w, i); g.stroke(); }
  g.globalAlpha = 1;
  b.grain(0.1, 1.5);
  return { lights: [] };
};

// ---- Seurat: a summer park by the river, all in dots of pure colour
export const seurat: Painter = (b, p) => {
  const { w, h, u } = b, [shade, violet, river, grass, orange, sun, yellow, light] = p as Eight;
  const tall = h > w, skyLine = h * (tall ? 0.22 : 0.26), shore = h * (tall ? 0.27 : 0.32), bank = (x: number) => h * (tall ? 0.42 : 0.5) + Math.sin(x / (w * 0.17)) * h * 0.015;
  b.fill(b.linear(0, 0, 0, h, [[0, mix(light, yellow, 0.2)], [skyLine / h, mix(light, river, 0.35)], [skyLine / h + 0.001, mix(grass, shade, 0.4)], [shore / h, mix(grass, shade, 0.4)], [shore / h + 0.001, river], [(tall ? 0.42 : 0.5), mix(river, light, 0.2)], [(tall ? 0.43 : 0.51), grass], [1, mix(grass, sun, 0.55)]]));
  // trees: crowns of several rounded masses, lit from the upper right, and their shadows on the grass
  const nTrees = Math.max(3, Math.round(w / (280 * u))), trees = Array.from({ length: nTrees }, (_, i) => {
    const x = ((i + b.rand(0.15, 0.85)) / nTrees) * w, r = b.rand(80, 130) * u, top = b.rand(-0.12, 0.08) * h;
    return { x, r, top, foot: bank(x) + b.rand(0.02, 0.18) * h, blobs: Array.from({ length: 5 }, () => ({ x: x + b.rand(-0.7, 0.7) * r, y: top + r + b.rand(-0.5, 0.6) * r, r: r * b.rand(0.55, 0.85) })) };
  });
  const crown = (x: number, y: number) => { for (const t of trees) for (const o of t.blobs) { const d = ((x - o.x) ** 2 + (y - o.y) ** 2) / (o.r * o.r); if (d < 1) return { lit: (x - o.x) / o.r - (y - o.y) / o.r > 0.25 }; } return null; };
  const trunk = (x: number, y: number) => trees.some((t) => Math.abs(x - t.x - (y - t.top) * 0.03) < t.r * 0.06 && y > t.top + t.r && y < t.foot);
  const shadow = (x: number, y: number) => trees.some((t) => { const sx = t.x - t.r * 0.8, sy = t.foot + t.r * 0.08; return ((x - sx) ** 2) / (t.r * t.r * 2.6) + ((y - sy) ** 2) / (t.r * t.r * 0.09) < 1; });
  const zone = (x: number, y: number): string[] => {
    const c = crown(x, y);
    if (c) return c.lit ? [grass, sun, yellow, orange, grass] : [shade, shade, violet, grass, river];
    if (trunk(x, y)) return [shade, violet, orange, shade];
    if (y < skyLine) return [light, light, mix(light, river, 0.4), yellow, mix(light, orange, 0.3)];
    if (y < shore) return [mix(grass, shade, 0.4), grass, violet, shade];
    if (y < bank(x)) return [river, river, mix(river, light, 0.45), light, violet, mix(river, orange, 0.25)];
    if (shadow(x, y)) return [violet, shade, river, grass, violet];
    return y > h * 0.8 ? [grass, sun, sun, yellow, orange, mix(grass, sun, 0.5)] : [grass, grass, sun, yellow, orange, mix(grass, river, 0.3)];
  };
  // underpainting for the masses, then the dots
  for (const t of trees) for (const o of t.blobs) b.dot(o.x, o.y, o.r, mix(shade, grass, 0.4), 0.9);
  for (let i = 0, n = (w * h) / (15 * u * u); i < n; i++) {
    const x = b.rand(0, w), y = b.rand(0, h);
    b.dot(x, y, b.rand(1.5, 2.6) * u, b.vary(b.pick(zone(x, y)), 8), 0.92);
  }
  // sails on the river
  for (let k = 0, n = Math.max(2, Math.round(w / (380 * u))); k < n; k++) {
    const x = b.rand(0.1, 0.9) * w, y = b.rand(shore + 30 * u, bank(x) - 10 * u), s = b.rand(16, 30) * u;
    for (let i = 0; i < (s * s * 0.5) / (u * u); i++) { const t = b.r(), q = b.r(); b.dot(x + q * s * 0.7 * (1 - t), y - t * s * 1.6, 1.5 * u, b.pick([light, light, yellow, orange]), 0.95); }
    for (let i = 0; i < 40; i++) b.dot(x - s * 0.3 + b.rand(0, s * 1.1), y + b.rand(0, 5) * u, 1.5 * u, b.pick([shade, violet, orange]), 0.9);
  }
  b.grain(0.05);
  b.vignette(shade, 0.22);
  return { lights: [] };
};

// ---- Cézanne: Provence built out of patches of parallel strokes, a mountain at the centre
export const cezanne: Painter = (b, p) => {
  const { w, h, u } = b, [slate, pine, mountain, earth, ochre, sky, wheat, pale] = p as Eight, g = b.g;
  const tall = h > w, peak = w * (tall ? 0.55 : 0.6), base = h * (tall ? 0.42 : 0.46), plain = h * (tall ? 0.5 : 0.55);
  const ridge = (x: number) => { const t = (x - peak) / (w * (tall ? 0.6 : 0.38)); return base - Math.max(0, 1 - Math.abs(t)) ** (t < 0 ? 1.3 : 1.8) * h * (tall ? 0.15 : 0.22) + Math.sin(x / (w * 0.03)) * h * 0.004; };
  // underpainting: sky, the mountain, the plain
  b.fill(b.linear(0, 0, 0, plain, [[0, mix(sky, pale, 0.2)], [1, mix(sky, pale, 0.55)]]));
  b.shape([[0, base + 2], ...Array.from({ length: 81 }, (_, i) => [(i / 80) * w, ridge((i / 80) * w)] as Pt), [w, base + 2], [w, plain], [0, plain]], b.linear(0, base - h * 0.2, 0, plain, [[0, mix(mountain, pale, 0.35)], [1, mix(mountain, earth, 0.3)]]));
  g.fillStyle = b.linear(0, plain, 0, h, [[0, mix(pine, ochre, 0.4)], [0.4, ochre], [1, mix(earth, pine, 0.35)]]); g.fillRect(0, plain - 2, w, h);
  const fields = [[ochre, wheat, earth], [pine, mix(pine, ochre, 0.4), wheat], [earth, ochre, mix(earth, pale, 0.3)], [wheat, pale, ochre], [mix(pine, wheat, 0.4), pine, ochre]];
  const field = (x: number, y: number) => fields[(((Math.floor(x / (w * 0.11) + Math.floor((y - plain) / (h * 0.07)) * 2.3) % 5) + 5) % 5)]!;
  const colors = (x: number, y: number): string[] => {
    const r = ridge(x);
    if (y < r) return [sky, sky, pale, mix(sky, pine, 0.2), mix(sky, mountain, 0.25), mix(pale, ochre, 0.15)];
    if (y < base + (plain - base) * 0.4) return x < peak - w * 0.05 ? [mix(pale, ochre, 0.3), mix(mountain, pale, 0.5), pale, mix(earth, pale, 0.5)] : [mountain, mix(mountain, slate, 0.25), mix(mountain, pale, 0.3), sky];
    if (y < plain) return [pine, mix(pine, mountain, 0.5), ochre, mix(pine, slate, 0.3)];
    return field(x, y);
  };
  // patches: a few strokes side by side, all leaning the same way
  const patch = (x: number, y: number, size: number, col: string, alpha: number) => {
    const a = -0.95 + b.rand(-0.22, 0.22), n = Math.round(b.rand(3, 6)), c = b.vary(col, 12), nx = Math.cos(a + Math.PI / 2), ny = Math.sin(a + Math.PI / 2);
    for (let k = 0; k < n; k++) { const o = (k - n / 2) * size * 0.3; b.stroke(x + nx * o, y + ny * o, a, size * b.rand(0.85, 1.2), size * 0.32, c, alpha, 0, 3); }
  };
  for (const [div, sz, alpha] of [[900, 40, 0.55], [520, 26, 0.7], [900, 16, 0.8]] as const)
    for (let i = 0, n = (w * h) / (div * u * u); i < n; i++) { const x = b.rand(-20, w + 20), y = b.rand(-20, h + 20); patch(x, y, sz * u, b.pick(colors(x, y)), alpha); }
  // houses in the plain: ochre walls, red roofs, plain geometry
  for (let i = 0, n = Math.round(w / (110 * u)); i < n; i++) {
    const x = b.rand(0.05, 0.95) * w, y = b.rand(plain + 0.03 * h, plain + 0.2 * h), s = b.rand(14, 24) * u * (0.6 + (y - plain) / (h * 0.3));
    g.fillStyle = mix(wheat, pale, 0.3); g.fillRect(x, y - s * 0.7, s, s * 0.7); g.fillStyle = mix(wheat, earth, 0.35); g.fillRect(x + s, y - s * 0.7, s * 0.5, s * 0.7);
    b.shape([[x - s * 0.08, y - s * 0.68], [x + s * 0.5, y - s * 1.05], [x + s * 1.58, y - s * 1.0], [x + s * 1.08, y - s * 0.68]], mix(earth, '#c0502e', 0.5));
  }
  // the mountain's outline, drawn again in blue, broken in places
  for (let pass = 0; pass < 2; pass++) {
    let pts: Pt[] = [];
    const line = mix(mountain, slate, 0.4), flush = () => { if (pts.length > 3) b.trail(pts, b.rand(2.4, 3.6) * u, line, 0.45, 2); pts = []; };
    for (let x = 0; x <= w * 1.02; x += 7 * u) {
      // only where the mountain stands clear of the plain, and lifted off now and then
      if (base - ridge(x) < h * 0.03 || b.r() < 0.07) { flush(); continue; }
      pts.push([x, ridge(x) + b.rand(-2, 2) * u]);
    }
    flush();
  }
  // a tall pine at the side, its branches reaching across the sky
  const tx = w * (tall ? 0.1 : 0.07);
  b.trail([[tx, h * 1.05], [tx + 8 * u, h * 0.7], [tx - 4 * u, h * 0.38], [tx + 12 * u, h * 0.06], [tx + 6 * u, -10 * u]], 16 * u, mix(slate, earth, 0.45), 0.95, 6);
  for (let k = 0; k < 4; k++) {
    const y0 = h * (0.06 + k * 0.08), reach = w * b.rand(0.22, 0.42) * (tall ? 1.5 : 1), sag = h * b.rand(0.02, 0.06), pts: Pt[] = [];
    for (let t = 0; t <= 1.0001; t += 0.05) pts.push([tx + t * reach, y0 + Math.sin(t * Math.PI) * sag - t * h * 0.02]);
    b.trail(pts, 6 * u * (1 - k * 0.15), mix(slate, earth, 0.45), 0.9, 4);
    for (let i = 0, n = reach / (5 * u); i < n; i++) { const t = b.r(), [x, y] = pts[Math.min(pts.length - 1, Math.floor(t * pts.length))]!; patch(x + b.rand(-1, 1) * 18 * u, y + b.rand(-1.2, 0.8) * 22 * u, 20 * u, b.pick([pine, pine, slate, mix(pine, ochre, 0.3), mix(pine, sky, 0.25)]), 0.85); }
  }
  b.grain(0.07);
  b.vignette(slate, 0.25);
  return { lights: [] };
};

// ---- Vermeer: a quiet room in Delft, light coming in at a window on the left
export const vermeer: Painter = (b, p) => {
  const { w, h, u } = b, [black, ultramarine, umber, shade, ochre, wall, lemon, pearl] = p as Eight, g = b.g;
  const tall = h > w, floor = h * (tall ? 0.86 : 0.82), wx = w * (tall ? 0.06 : 0.05), ww = Math.min(w * (tall ? 0.4 : 0.22), 320 * u), wy = h * 0.07, wh = h * (tall ? 0.48 : 0.6);
  const wallFill = () => b.linear(0, 0, w, 0, [[0, mix(wall, pearl, 0.45)], [0.3, wall], [0.7, mix(wall, shade, 0.5)], [1, mix(shade, umber, 0.55)]]);
  b.fill(wallFill());
  // old plaster: soft patches of light and shade
  for (let i = 0, n = (w * floor) / (1800 * u * u); i < n; i++) { const x = b.rand(0, w), y = b.rand(0, floor); b.stroke(x, y, b.rand(0, TAU), b.rand(30, 80) * u, b.rand(20, 34) * u, b.pick([wall, pearl, shade, mix(wall, ochre, 0.35)]), 0.06, 0, 5); }
  // the sunlight thrown across the wall from the window
  b.shape([[wx + ww, wy + wh * 0.04], [wx + ww + w * 0.5, wy + h * 0.1], [wx + ww + w * 0.55, floor], [wx + ww, wy + wh * 0.98]], b.linear(wx + ww, 0, wx + ww + w * 0.55, 0, [[0, 'rgba(255,246,214,0.38)'], [1, 'rgba(255,246,214,0)']]));
  // a map of the Low Countries hanging on the wall, on its rods
  const mx = wx + ww + w * (tall ? 0.12 : 0.1), my = h * 0.1, mw = Math.min(w * (tall ? 0.42 : 0.28), w - mx - 24 * u), mh = mw * 0.68;
  g.save(); g.shadowColor = 'rgba(30,20,10,0.45)'; g.shadowBlur = 18 * u; g.shadowOffsetX = 10 * u; g.shadowOffsetY = 8 * u;
  g.fillStyle = b.linear(mx, my, mx + mw, my + mh, [[0, mix(ochre, pearl, 0.45)], [1, mix(ochre, umber, 0.4)]]); g.fillRect(mx, my, mw, mh); g.restore();
  g.save(); g.beginPath(); g.rect(mx + 8 * u, my + 8 * u, mw - 16 * u, mh - 16 * u); g.clip();
  {
    // sea to the west, land to the east, a ragged coast between them
    const sea = mix(mix(pearl, ultramarine, 0.22), ochre, 0.25), land = mix(ochre, pearl, 0.3), ink = mix(umber, black, 0.35);
    g.fillStyle = sea; g.fillRect(mx, my, mw, mh);
    const coast: Pt[] = [];
    for (let i = 0; i <= 40; i++) { const t = i / 40; coast.push([mx + mw * (0.42 + Math.sin(t * 5.3) * 0.06 + (t - 0.5) * 0.12 + b.rand(-0.025, 0.025)), my + t * mh]); }
    const landPath = () => { g.beginPath(); g.moveTo(mx + mw, my); coast.forEach(([x, y]) => g.lineTo(x, y)); g.lineTo(mx + mw, my + mh); g.closePath(); };
    landPath(); g.fillStyle = land; g.fill();
    // fields and provinces, faintly washed in
    g.save(); landPath(); g.clip();
    for (let i = 0; i < 9; i++) b.dot(mx + mw * b.rand(0.5, 1), my + mh * b.rand(0, 1), mw * b.rand(0.06, 0.14), b.pick([mix(land, '#7f8f4a', 0.35), mix(land, '#c0703e', 0.25), mix(land, pearl, 0.4)]), 0.45);
    g.strokeStyle = mix(sea, ultramarine, 0.25); g.lineWidth = 1.4 * u; g.globalAlpha = 0.75;
    for (let r = 0; r < 3; r++) { const y0 = my + mh * b.rand(0.15, 0.85); g.beginPath(); g.moveTo(coast[Math.round(((y0 - my) / mh) * 40)]![0], y0); let x = coast[Math.round(((y0 - my) / mh) * 40)]![0], y = y0; while (x < mx + mw) { x += mw * 0.04; y += b.rand(-1, 1) * mh * 0.04; g.lineTo(x, y); } g.stroke(); }
    g.globalAlpha = 1; g.restore();
    // the coast drawn in ink, with a shading of short lines along the sea side
    g.strokeStyle = ink; g.lineWidth = 1.3 * u; g.globalAlpha = 0.8; g.beginPath(); coast.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    g.lineWidth = 0.8 * u; g.globalAlpha = 0.35; g.beginPath(); coast.forEach(([x, y], i) => (i ? g.lineTo(x - 4 * u, y) : g.moveTo(x - 4 * u, y))); g.stroke();
    // islands off the coast
    for (let i = 0; i < 4; i++) { const ix = mx + mw * b.rand(0.22, 0.36), iy = my + mh * b.rand(0.12, 0.6); g.globalAlpha = 1; g.fillStyle = land; g.beginPath(); g.ellipse(ix, iy, mw * b.rand(0.02, 0.05), mh * 0.012, b.rand(-0.4, 0.4), 0, TAU); g.fill(); g.globalAlpha = 0.7; g.stroke(); }
    // lines of the grid, a compass rose, and a title in its cartouche
    g.globalAlpha = 0.18; g.lineWidth = 0.8 * u;
    for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo(mx + (mw * k) / 5, my); g.lineTo(mx + (mw * k) / 5, my + mh); g.moveTo(mx, my + (mh * k) / 5); g.lineTo(mx + mw, my + (mh * k) / 5); g.stroke(); }
    const cx = mx + mw * 0.18, cy = my + mh * 0.74, cr = mw * 0.07;
    g.globalAlpha = 0.6; g.beginPath(); g.arc(cx, cy, cr, 0, TAU); g.stroke();
    for (let k = 0; k < 8; k++) { const a = (k * TAU) / 8, l = k % 2 ? cr * 0.6 : cr * 1.25; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l); g.stroke(); }
    const tx0 = mx + mw * 0.06, ty0 = my + mh * 0.08, tw = mw * 0.3, th = mh * 0.17;
    g.globalAlpha = 0.85; g.fillStyle = mix(pearl, ochre, 0.25); g.fillRect(tx0, ty0, tw, th); g.globalAlpha = 0.7; g.strokeRect(tx0, ty0, tw, th);
    g.globalAlpha = 0.5; g.lineWidth = 2 * u;
    for (const [f, l] of [[0.35, 0.75], [0.62, 0.55]] as const) { g.beginPath(); g.moveTo(tx0 + tw * (0.5 - l / 2), ty0 + th * f); g.lineTo(tx0 + tw * (0.5 + l / 2), ty0 + th * f); g.stroke(); }
    g.globalAlpha = 1;
    // age: the paper browned towards its edges
    b.fill(b.radial(mx + mw / 2, my + mh / 2, mw * 0.65, [[0.5, 'rgba(0,0,0,0)'], [1, `rgba(${parseInt(umber.slice(1, 3), 16)},${parseInt(umber.slice(3, 5), 16)},${parseInt(umber.slice(5, 7), 16)},0.35)`]]));
  }
  g.strokeStyle = mix(umber, black, 0.3); g.lineWidth = 1.2 * u; g.globalAlpha = 0.5; g.strokeRect(mx + 14 * u, my + 14 * u, mw - 28 * u, mh - 28 * u); g.globalAlpha = 1;
  g.restore();
  for (const y of [my - 4 * u, my + mh - 4 * u]) { g.fillStyle = mix(black, umber, 0.3); g.beginPath(); g.roundRect(mx - 8 * u, y, mw + 16 * u, 9 * u, 4 * u); g.fill(); for (const x of [mx - 10 * u, mx + mw + 10 * u]) b.dot(x, y + 4.5 * u, 6 * u, mix(ochre, black, 0.3)); }
  // a nail, long empty, and its small shadow
  const nx = mx + mw * 0.5, ny = my + mh + h * 0.12;
  b.dot(nx + 6 * u, ny + 5 * u, 2.6 * u, shade, 0.45); b.dot(nx, ny, 2 * u, black, 0.85);
  // the window: deep reveal, leaded panes, light pouring through
  g.fillStyle = mix(wall, shade, 0.35); g.beginPath(); g.moveTo(wx + ww, wy + wh * 0.04); g.lineTo(wx + ww + 26 * u, wy - 6 * u); g.lineTo(wx + ww + 26 * u, wy + wh + 10 * u); g.lineTo(wx + ww, wy + wh * 0.96); g.fill();
  g.save(); g.shadowColor = 'rgba(255,240,205,0.7)'; g.shadowBlur = 60 * u;
  b.shape([[wx, wy], [wx + ww, wy + wh * 0.04], [wx + ww, wy + wh * 0.96], [wx, wy + wh]], mix(pearl, '#dfe9f0', 0.4)); g.restore();
  g.save(); g.beginPath(); g.moveTo(wx, wy); g.lineTo(wx + ww, wy + wh * 0.04); g.lineTo(wx + ww, wy + wh * 0.96); g.lineTo(wx, wy + wh); g.closePath(); g.clip();
  b.fill(b.radial(wx + ww * 0.35, wy + wh * 0.3, wh, [[0, 'rgba(255,255,248,0.95)'], [0.6, 'rgba(220,232,236,0.5)'], [1, 'rgba(170,190,200,0.4)']]));
  g.strokeStyle = mix(black, umber, 0.3); g.lineWidth = 1.6 * u; g.globalAlpha = 0.55;
  const cell = ww / 5;
  for (let k = -14; k < 24; k++) { for (const d of [1, -1]) { g.beginPath(); g.moveTo(wx + k * cell, wy); g.lineTo(wx + k * cell + d * wh * 0.55, wy + wh); g.stroke(); } }
  g.globalAlpha = 1; g.restore();
  g.fillStyle = mix(black, umber, 0.4);
  const bar = (x: number, y: number, bw: number, bh: number) => g.fillRect(x, y, bw, bh), t = 10 * u;
  bar(wx - t, wy - t, ww + 2 * t, t * 1.2); bar(wx - t, wy + wh - t * 0.2, ww + 2 * t, t * 1.3); bar(wx - t, wy - t, t * 1.2, wh + 2 * t); bar(wx + ww - t * 0.2, wy - t, t * 1.2, wh + 2 * t);
  bar(wx + ww / 2 - t * 0.4, wy, t * 0.8, wh); bar(wx, wy + wh * 0.45, ww, t * 0.7);
  // a heavy blue curtain at the left edge, falling in folds
  const cw = ww * 0.85, folds = 5;
  for (let k = folds - 1; k >= 0; k--) {
    const x0 = -cw * 0.2 + (k / folds) * cw, x1 = x0 + cw / folds * 1.5, bottom = h * (0.66 + k * 0.03);
    const edge = (x: number, t: number) => x + Math.sin(t * 5 + k) * 6 * u + t * t * cw * 0.12 * (k / folds);
    g.beginPath(); g.moveTo(edge(x0, 0), -5);
    for (let t = 0; t <= 1.0001; t += 0.05) g.lineTo(edge(x0, t), t * bottom);
    for (let t = 1; t >= -0.0001; t -= 0.05) g.lineTo(edge(x1, t), t * bottom);
    g.closePath();
    g.fillStyle = b.linear(x0, 0, x1, 0, [[0, mix(ultramarine, black, 0.55)], [0.45, mix(ultramarine, pearl, 0.18 - k * 0.02)], [0.6, ultramarine], [1, mix(ultramarine, black, 0.5)]]); g.fill();
  }
  // the floor: black and white tiles running away from us
  const vx = w * 0.62, vy = h * 0.38;
  g.fillStyle = mix(pearl, shade, 0.3); g.fillRect(0, floor, w, h - floor);
  for (let r = 0; r < 7; r++) {
    const y0 = floor + (h - floor) * Math.pow(r / 7, 1.5), y1 = floor + (h - floor) * Math.pow((r + 1) / 7, 1.5), sc = (y: number) => (y - vy) / (floor - vy), tw = w * 0.09;
    for (let c = -24; c < 24; c++) { if ((r + c) % 2 === 0) continue; const X = (cx: number, y: number) => vx + (cx * tw - (vx - w * 0.5)) * sc(y); b.shape([[X(c, y0), y0], [X(c + 1, y0), y0], [X(c + 1, y1), y1], [X(c, y1), y1]], mix(black, umber, 0.25), 0.9); }
  }
  b.fill(b.linear(0, floor, 0, h, [[0, 'rgba(0,0,0,0.3)'], [0.25, 'rgba(0,0,0,0)']]));
  b.fill(b.radial(wx + ww * 1.6, floor + (h - floor) * 0.5, w * 0.35, [[0, 'rgba(255,244,210,0.25)'], [1, 'rgba(255,244,210,0)']]));
  g.fillStyle = mix(umber, black, 0.35); g.fillRect(0, floor - 7 * u, w, 8 * u);
  b.fill(b.radial(wx + ww * 2, floor - h * 0.2, w * 0.3, [[0, `${mix(lemon, pearl, 0.4)}44`], [1, `${lemon}00`]]));
  b.grain(0.06);
  b.vignette(black, 0.32);
  return { lights: [{ x: (wx + ww / 2) / w, y: (wy + wh / 2) / h, r: ww / Math.min(w, h) }] };
};

export const PAINTERS = { monet, vangogh, hokusai, seurat, cezanne, vermeer } as const;
export type Brushwork = keyof typeof PAINTERS;

/** Paints a backdrop onto a canvas at its own pixel size. */
export function paintOn(canvas: HTMLCanvasElement, brushwork: Brushwork, palette: Palette, seed: number): Marks {
  const g = canvas.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, canvas.width, canvas.height);
  return PAINTERS[brushwork](new Brush(g, canvas.width, canvas.height, seed), palette);
}

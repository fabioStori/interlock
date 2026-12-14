// The guide's first page in pictures: each move drawn with real pieces cut from one painting (after art/mock/screens).
const W = 400, H = 300, S = 70, ROWS = 3, COLS = 4, X0 = 60, Y0 = 45;
const INK = '#b04f7c', GOLD = '#e0b34a';

/** The four pictures: a title and one short line under each. */
export const PICTURES: readonly (readonly [string, string])[] = [
  ['Place', 'Placed on the canvas, a piece scores.'],
  ['Join', 'Two neighbours, off the canvas.'],
  ['Paint × multiplier', 'Place several pieces at once.'],
  ['Be quick', 'A quick fit adds a speed bonus.'],
];

const knob = (r: number, c: number, k: number) => ((r * 7 + c * 13 + k * 5) % 3 === 0 ? -1 : 1);
/** The outline of the piece at row r, column c, its top-left corner at (x, y). */
function piecePath(g: CanvasRenderingContext2D, x: number, y: number, r: number, c: number): void {
  const t = r === 0 ? 0 : -knob(r - 1, c, 1), rt = c === COLS - 1 ? 0 : knob(r, c, 2), bt = r === ROWS - 1 ? 0 : knob(r, c, 1), lt = c === 0 ? 0 : -knob(r, c - 1, 2);
  const edge = (x0: number, y0: number, x1: number, y1: number, k: number) => {
    const dx = x1 - x0, dy = y1 - y0;
    const p = (u: number, v: number): [number, number] => [x0 + dx * u + dy * v * k, y0 + dy * u - dx * v * k];
    if (!k) { g.lineTo(x1, y1); return; }
    g.lineTo(...p(0.36, 0)); g.bezierCurveTo(...p(0.42, 0.02), ...p(0.28, 0.24), ...p(0.5, 0.25)); g.bezierCurveTo(...p(0.72, 0.24), ...p(0.58, 0.02), ...p(0.64, 0)); g.lineTo(x1, y1);
  };
  g.beginPath(); g.moveTo(x, y); edge(x, y, x + S, y, t); edge(x + S, y, x + S, y + S, rt); edge(x + S, y + S, x, y + S, bt); edge(x, y + S, x, y, lt); g.closePath();
}

function draw(g: CanvasRenderingContext2D, img: HTMLImageElement, i: number): void {
  g.fillStyle = '#efe6d2'; g.fillRect(0, 0, W, H);
  const outline = (r: number, c: number, glow = false) => { g.save(); piecePath(g, X0 + c * S, Y0 + r * S, r, c); g.strokeStyle = glow ? GOLD : '#8a7a5a88'; g.lineWidth = glow ? 3 : 1.5; g.setLineDash(glow ? [] : [5, 5]); g.stroke(); g.restore(); };
  const set = (r: number, c: number) => { g.save(); piecePath(g, X0 + c * S, Y0 + r * S, r, c); g.clip(); g.drawImage(img, X0, Y0, S * COLS, S * ROWS); g.restore(); };
  /** A loose piece, lifted off the table, at (x, y). */
  const loose = (r: number, c: number, x: number, y: number) => {
    g.save(); g.shadowColor = 'rgba(10,8,20,0.45)'; g.shadowBlur = 6; g.shadowOffsetY = 3;
    piecePath(g, x, y, r, c); g.fillStyle = '#3a2a14'; g.fill(); g.restore();
    g.save(); piecePath(g, x, y, r, c); g.clip(); g.drawImage(img, x - c * S, y - r * S, S * COLS, S * ROWS);
    g.strokeStyle = 'rgba(255,248,225,0.55)'; g.lineWidth = 2; g.stroke(); g.restore();
  };
  const arrow = (x0: number, y0: number, x1: number, y1: number) => {
    const top = Math.min(y0, y1) - 40, a = Math.atan2(y1 - top, x1 - (x0 + x1) / 2);
    g.save(); g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2, top, x1, y1); g.stroke();
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - 14 * Math.cos(a - 0.5), y1 - 14 * Math.sin(a - 0.5)); g.lineTo(x1 - 14 * Math.cos(a + 0.5), y1 - 14 * Math.sin(a + 0.5)); g.closePath(); g.fill(); g.restore();
  };
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) outline(r, c);
  if (i === 0) { set(0, 0); set(0, 1); outline(1, 1, true); loose(1, 1, 300, 200); arrow(320, 205, X0 + 1.6 * S, Y0 + 1.6 * S); }
  if (i === 1) { set(0, 0); loose(1, 2, 170, 120); loose(1, 3, 240, 120); g.fillStyle = GOLD; g.beginPath(); g.arc(240, 155, 10, 0, 7); g.fill(); }
  if (i === 2) { set(0, 0); set(0, 1); set(1, 0); set(1, 1); g.strokeStyle = GOLD; g.lineWidth = 4; g.strokeRect(X0 - 4, Y0 - 4, S * 2 + 8, S * 2 + 8); g.font = '700 54px Fraunces, Georgia, serif'; g.fillStyle = INK; g.fillText('×4', 280, 160); }
  if (i === 3) {
    set(0, 0); set(0, 1); set(0, 2);
    g.save(); g.translate(300, 200); g.beginPath(); g.arc(0, 0, 46, 0, 7); g.fillStyle = '#f6e3a8'; g.fill(); g.strokeStyle = '#6b4a14'; g.lineWidth = 4; g.stroke();
    g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -30); g.moveTo(0, 0); g.lineTo(22, 10); g.stroke(); g.restore();
  }
}

/** The cards, empty until paintPictures draws them. */
export const picturesHtml = (): string => `<div class="pics">${PICTURES.map(([t, s], i) => `<figure class="pic"><canvas data-pic="${i}" width="${W}" height="${H}" aria-hidden="true"></canvas><figcaption><b>${t}</b><span>${s}</span></figcaption></figure>`).join('')}</div>`;

/** Draws the pictures under root once the painting has loaded (and the fonts, for the ×4). */
export function paintPictures(root: ParentNode): void {
  const canvases = [...root.querySelectorAll<HTMLCanvasElement>('canvas[data-pic]')];
  if (!canvases.length) return;
  const img = new Image();
  img.onload = () => void document.fonts.ready.then(() => {
    for (const cv of canvases) { const g = cv.getContext('2d'); if (g) draw(g, img, Number(cv.dataset.pic)); }
  });
  img.src = `${import.meta.env.BASE_URL}puzzles/low-tide.jpg`;
}

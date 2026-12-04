// Ideas on trial, as they reach a painting: what each one adds to a round.
import { esc } from './cards';
import { partsOf, type Art, type Canvas } from './core/campaign';
import { makeCut, type CutStyle, type Path } from './core/cut';
import type { Layout } from './core/layout';
import { regionsOf } from './core/living';
import type { Part, Parts } from './core/marks';
import { areaOf, borrowable, COMMISSION_PRIZE, graftedCells, graftsFor, isPart, KIND_WORDS, mixTitle, type Borrow, type Commission, type Graft } from './core/mix';
import type { RoundSpec } from './core/round';
import type { TwistId } from './core/twists';
import { loadImage, measure, preparePicture, type Picture } from './view/picture';

/** What the ideas on trial add: rules for the round, the picture that is played and hung, and its name if it changed. */
export interface Extras { spec: Pick<RoundSpec, 'forgeries' | 'living' | 'borrowed' | 'commission'>; picture: Picture; title: string | null }

/** A painting about to be played: what it is, where its parts are, and how it is cut. */
export interface Board { art: readonly Art[]; base: string; info: Art; picture: Picture; layout: Layout; parts: Parts; cutSeed: number; cut?: CutStyle | undefined }

const pick = <T>(list: readonly T[], seed: number): T => list[(Math.imul(seed, 0x9e3779b1) >>> 0) % list.length]!;
const prepared = async (base: string, a: Art, rows: number, cols: number): Promise<Picture> => preparePicture(await loadImage(base + a.file), rows, cols);
const polygons = (o: Board): Path[] => makeCut(o.layout.rows, o.layout.cols, o.cutSeed, o.layout, o.cut).polygons;

/** One painting with parts of others, each moved onto the same part of this one and cut along its own pieces, so the board, the reference and the wall all show the same mix. */
function mixed(a: Picture, parts: readonly { picture: Picture; grafts: readonly Graft[] }[], polys: readonly Path[], rows: number, cols: number): Picture {
  const draw = (base: HTMLCanvasElement, from: (p: Picture) => HTMLCanvasElement): HTMLCanvasElement => {
    const out = document.createElement('canvas'), sx = base.width / cols, sy = base.height / rows;
    out.width = base.width;
    out.height = base.height;
    const g = out.getContext('2d')!;
    g.drawImage(base, 0, 0);
    for (const part of parts) for (const graft of part.grafts) {
      const src = from(part.picture), dx = src.width / cols, dy = src.height / rows, { from: f, to: t } = graft;
      const kx = (t.w * sx) / (f.w * dx), ky = (t.h * sy) / (f.h * dy);
      g.save();
      g.beginPath();
      for (const p of graft.cells) { polys[p]!.forEach(([x, y], i) => (i ? g.lineTo(x * sx, y * sy) : g.moveTo(x * sx, y * sy))); g.closePath(); }
      g.clip();
      g.drawImage(src, t.x * sx - f.x * dx * kx, t.y * sy - f.y * dy * ky, src.width * kx, src.height * ky);
      g.restore();
    }
    return out;
  };
  const canvas = draw(a.canvas, (p) => p.canvas);
  return { canvas, sketch: draw(a.sketch, (p) => p.sketch), ...measure(canvas, rows, cols) };
}

/** Fakes, parts that come alive, a borrowed part and a commission, as asked. */
export async function extrasFor(on: ReadonlySet<TwistId>, o: Board & { forgeries: number; borrow?: Borrow | null | undefined; commission?: Commission | undefined }): Promise<Extras> {
  const { rows, cols } = o.layout, spec: Extras['spec'] = {};
  if (on.has('forgeries') && o.forgeries > 0) spec.forgeries = o.forgeries;
  if (on.has('living')) spec.living = regionsOf(o.parts.cells, rows * cols);
  const parts: { picture: Picture; grafts: Graft[] }[] = [], find = (id: string) => o.art.find((a) => a.id === id);
  let title: string | null = null, asked = new Set<number>();
  const graft = (kind: Part, a: Art) => graftsFor(kind, o.parts, partsOf(a, o.layout), o.layout)?.grafts ?? [];
  const patron = on.has('commission') && o.commission && isPart(o.commission.area) ? find(o.commission.from) : undefined;
  if (patron && o.commission) {
    const grafts = graft(o.commission.area, patron), cells = graftedCells(grafts);
    if (cells.length) { spec.commission = cells; asked = new Set(cells); parts.push({ picture: await prepared(o.base, patron, rows, cols), grafts }); }
  }
  const lender = on.has('borrowed') && o.borrow && isPart(o.borrow.kind) ? find(o.borrow.from) : undefined;
  if (lender && o.borrow) {
    const grafts = graft(o.borrow.kind, lender).map((g) => ({ ...g, cells: g.cells.filter((p) => !asked.has(p)) })).filter((g) => g.cells.length); // the patron's part comes first
    const cells = graftedCells(grafts);
    if (cells.length) { spec.borrowed = cells; title = mixTitle(o.info.title, o.borrow, lender.artist); parts.push({ picture: await prepared(o.base, lender, rows, cols), grafts }); }
  }
  return { spec, picture: parts.length ? mixed(o.picture, parts, polygons(o), rows, cols) : o.picture, title };
}

// ---- Borrowed parts

export interface BorrowOption { kind: Part; from: Art; thumb: string }
/** Parts of this painting that a hung painting (or, with none hung, another painting) also has, each with a picture of the mix. */
export async function borrowOptions(o: Board & { hung: readonly string[]; seed: number }): Promise<{ options: BorrowOption[]; hung: boolean }> {
  const { rows, cols } = o.layout;
  const hung = o.art.filter((a) => a.id !== o.info.id && o.hung.includes(a.id)), from = hung.length ? hung : o.art.filter((a) => a.id !== o.info.id);
  const pool: Art[] = [], left = [...from];
  for (let i = 0; i < 20 && left.length; i++) pool.push(left.splice((Math.imul(o.seed + i, 0x9e3779b1) >>> 0) % left.length, 1)[0]!);
  const found = borrowable(o.parts, o.layout, pool.map((a) => ({ id: a.id, parts: partsOf(a, o.layout) })));
  const polys = polygons(o);
  const options = await Promise.all(found.map(async (b) => {
    const art = pool.find((a) => a.id === b.from)!, mix = mixed(o.picture, [{ picture: await prepared(o.base, art, rows, cols), grafts: b.grafts }], polys, rows, cols);
    return { kind: b.kind, from: art, thumb: thumb(mix.canvas) };
  }));
  return { options, hung: hung.length > 0 };
}
function thumb(c: HTMLCanvasElement): string {
  const out = document.createElement('canvas'), w = 320;
  out.width = w;
  out.height = Math.round((w * c.height) / c.width);
  out.getContext('2d')!.drawImage(c, 0, 0, out.width, out.height);
  return out.toDataURL('image/jpeg', 0.85);
}

/** Asks which part to borrow, if any. */
export function askBorrow(card: (html: string) => void, info: Art, options: readonly BorrowOption[], hung: boolean): Promise<Borrow | null> {
  card(`<h2>Borrow a part?</h2><p>Swap one part of <b>${esc(info.title)}</b> for the same part of ${hung ? 'a painting you have hung' : 'another painting'}: a sky for a sky, a face for a face. <b>Borrowed pieces pay double paint</b>: 20 a piece instead of 10. The painting is hung with the mix.</p>
    <div class="row borrows">${options.map((x, i) => `<button class="door borrow" data-borrow="${i}"><img src="${x.thumb}" alt=""><b>${KIND_WORDS[x.kind].the}</b><span>from ${esc(x.from.title)}, ${esc(x.from.artist)}</span></button>`).join('')}</div>
    <div class="row"><button class="big-btn quiet" data-borrow="none">Paint it as it is</button></div>`);
  return new Promise((done) => {
    for (const b of document.querySelectorAll<HTMLElement>('#card [data-borrow]')) b.onclick = () => {
      const x = b.dataset.borrow === 'none' ? null : options[+b.dataset.borrow!]!;
      done(x ? { kind: x.kind, from: x.from.id } : null);
    };
  });
}

// ---- Commissions

/** One canvas of each choice carries a patron's request for a part both paintings have, unless it is an outlined one. */
export function commissioned(pair: readonly Canvas[], art: readonly Art[], seed: number, layoutOf: (x: Canvas) => Layout): Canvas[] {
  const plain = pair.map((x, i) => (x.special ? -1 : i)).filter((i) => i >= 0);
  if (!plain.length) return [...pair];
  const at = pick(plain, seed);
  return pair.map((x, i) => {
    if (i !== at) return x;
    const layout = layoutOf(x), mine = partsOf(art[x.art]!, layout), left = art.filter((_, k) => k !== x.art);
    for (let tries = 0; tries < 12 && left.length; tries++) {
      const from = left.splice((Math.imul(seed ^ 0x5ca1, 0x9e3779b1) + tries * 7919 >>> 0) % left.length, 1)[0]!, area = areaOf(mine, partsOf(from, layout), layout);
      if (area) return { ...x, commission: { from: from.id, area, prize: COMMISSION_PRIZE } };
    }
    return x;
  });
}
/** The request, as written on the canvas. */
export function commissionHtml(c: Commission, art: readonly Art[]): string {
  const a = art.find((x) => x.id === c.from);
  return a && isPart(c.area) ? `<span class="commission"><small>Commission: $${c.prize} if placed with no mistakes</small><span>With ${KIND_WORDS[c.area].a} from <i>${esc(a.title)}</i>, ${esc(a.artist)}</span></span>` : '';
}
/** How the commission went, for the card after the painting. */
export function commissionResult(c: Commission, kept: boolean, spoiled: boolean): string {
  return kept ? `<p class="commission-done"><b>Commission done: +$${c.prize}.</b> The patron is pleased.</p>`
    : `<p class="commission-done">The commission was not done: ${spoiled ? 'a mistake was made with its pieces' : 'some of its pieces stayed grey'}.</p>`;
}

/** Fakes on a painting of a campaign: none on the first, then more, and one more on a boss. */
export const forgeriesAt = (index: number, boss: boolean): number => (index === 0 ? 0 : Math.min(3, Math.floor((index - 1) / 3) + 1) + (boss ? 1 : 0));

export interface Framed { art: Art; gold: boolean; met: boolean }
/** Mise en abyme: the paintings of this campaign hung on one wall, the shape of the board. Gold ones shine, missed ones are grey. */
export async function wallOf(list: readonly Framed[], base: string, rows: number, cols: number): Promise<{ canvas: HTMLCanvasElement; gilded: number[] }> {
  const W = cols * 160, H = rows * 160, n = list.length, out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const g = out.getContext('2d')!;
  g.fillStyle = '#4a3a33';
  g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,0.035)';
  for (let x = 0; x < W; x += 48) g.fillRect(x, 0, 22, H);
  // As many across as makes each place close to a landscape frame.
  let across = 1;
  for (let k = 1; k <= n; k++) if (Math.abs(Math.log(W / k / (H / Math.ceil(n / k)) / 1.25)) < Math.abs(Math.log(W / across / (H / Math.ceil(n / across)) / 1.25))) across = k;
  const down = Math.ceil(n / across), cw = W / across, ch = H / down, gold: [number, number, number, number][] = [];
  const images = await Promise.all(list.map((f) => loadImage(base + f.art.file)));
  list.forEach((f, i) => {
    const row = Math.floor(i / across), inRow = Math.min(across, n - row * across), x0 = (W - inRow * cw) / 2 + (i % across) * cw, y0 = row * ch;
    const m = Math.min(cw, ch) * 0.1, x = x0 + m, y = y0 + m, w = cw - m * 2, h = ch - m * 2, edge = Math.max(6, Math.min(w, h) * 0.07);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(x + edge * 0.4, y + edge * 0.6, w, h);
    g.fillStyle = f.gold ? '#d8a83a' : '#6d4c33';
    g.fillRect(x, y, w, h);
    g.strokeStyle = f.gold ? '#fff0b8' : '#9a7350';
    g.lineWidth = 2;
    g.strokeRect(x + 1, y + 1, w - 2, h - 2);
    const img = images[i]!, iw = w - edge * 2, ih = h - edge * 2, s = Math.max(iw / img.naturalWidth, ih / img.naturalHeight), sw = iw / s, sh = ih / s;
    g.filter = f.gold ? 'saturate(1.15)' : f.met ? 'saturate(0.7) brightness(0.95)' : 'grayscale(1) brightness(0.85)';
    g.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x + edge, y + edge, iw, ih);
    g.filter = 'none';
    if (f.gold) gold.push([x, y, w, h]);
  });
  const gilded: number[] = [];
  for (let p = 0; p < rows * cols; p++) {
    const cx = ((p % cols) + 0.5) * (W / cols), cy = (Math.floor(p / cols) + 0.5) * (H / rows);
    if (gold.some(([x, y, w, h]) => cx >= x && cx <= x + w && cy >= y && cy <= y + h)) gilded.push(p);
  }
  return { canvas: out, gilded };
}

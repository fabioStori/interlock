// Ideas on trial, as they reach a painting: what each one adds to a round.
import { esc } from './cards';
import { marksOn, type Art, type Canvas } from './core/campaign';
import { makeCut, type CutStyle, type Path } from './core/cut';
import type { Layout } from './core/layout';
import { regionsOf, type Kind } from './core/living';
import type { Subject } from './core/marks';
import { AREA_WORDS, areaCells, areaOf, borrowable, borrowedCells, COMMISSION_PRIZE, KIND_WORDS, mixTitle, type Borrow, type Commission } from './core/mix';
import type { RoundSpec } from './core/round';
import type { TwistId } from './core/twists';
import { loadImage, preparePicture, type Picture } from './view/picture';

/** What the ideas on trial add: rules for the round, the picture that is played and hung, and its name if it changed. */
export interface Extras { spec: Pick<RoundSpec, 'forgeries' | 'living' | 'borrowed' | 'commission'>; picture: Picture; title: string | null }

/** A painting about to be played: what it is, and how it is cut. */
export interface Board { art: readonly Art[]; base: string; info: Art; picture: Picture; layout: Layout; marks: Partial<Record<Subject, number[]>>; cutSeed: number; cut?: CutStyle | undefined }

const pick = <T>(list: readonly T[], seed: number): T => list[(Math.imul(seed, 0x9e3779b1) >>> 0) % list.length]!;
const prepared = async (base: string, a: Art, rows: number, cols: number): Promise<Picture> => preparePicture(await loadImage(base + a.file), rows, cols);
const polygons = (o: Board): Path[] => makeCut(o.layout.rows, o.layout.cols, o.cutSeed, o.layout, o.cut).polygons;

/** One painting with some pieces of others, each cut along its own outline, so the board, the reference and the wall all show the same mix. */
function mixed(a: Picture, parts: readonly { picture: Picture; cells: readonly number[] }[], polys: readonly Path[], rows: number, cols: number): Picture {
  const draw = (base: HTMLCanvasElement, from: (p: Picture) => HTMLCanvasElement): HTMLCanvasElement => {
    const out = document.createElement('canvas'), sx = base.width / cols, sy = base.height / rows;
    out.width = base.width;
    out.height = base.height;
    const g = out.getContext('2d')!;
    g.drawImage(base, 0, 0);
    for (const part of parts) {
      g.save();
      g.beginPath();
      for (const p of part.cells) { polys[p]!.forEach(([x, y], i) => (i ? g.lineTo(x * sx, y * sy) : g.moveTo(x * sx, y * sy))); g.closePath(); }
      g.clip();
      g.drawImage(from(part.picture), 0, 0, base.width, base.height);
      g.restore();
    }
    return out;
  };
  const owner = new Map<number, Picture>();
  for (const part of parts) for (const p of part.cells) owner.set(p, part.picture);
  return { canvas: draw(a.canvas, (p) => p.canvas), sketch: draw(a.sketch, (p) => p.sketch), looks: a.looks.map((l, p) => owner.get(p)?.looks[p] ?? l), colors: a.colors.map((c, p) => owner.get(p)?.colors[p] ?? c) };
}

/** Fakes, parts that come alive, a borrowed part and a commission, as asked. */
export async function extrasFor(on: ReadonlySet<TwistId>, o: Board & { forgeries: number; borrow?: Borrow | null | undefined; commission?: Commission | undefined }): Promise<Extras> {
  const { rows, cols } = o.layout, spec: Extras['spec'] = {}, regions = regionsOf(o.picture.looks, rows, cols, o.marks);
  if (on.has('forgeries') && o.forgeries > 0) spec.forgeries = o.forgeries;
  if (on.has('living')) spec.living = regions;
  const parts: { picture: Picture; cells: number[] }[] = [], find = (id: string) => o.art.find((a) => a.id === id);
  let title: string | null = null, asked = new Set<number>();
  const patron = on.has('commission') && o.commission ? find(o.commission.from) : undefined;
  if (patron && o.commission) {
    const cells = areaCells(o.commission.area, marksOn(patron, o.layout), o.layout, o.cutSeed);
    if (cells.length) { spec.commission = cells; asked = new Set(cells); parts.push({ picture: await prepared(o.base, patron, rows, cols), cells }); }
  }
  const lender = on.has('borrowed') && o.borrow ? find(o.borrow.from) : undefined;
  if (lender && o.borrow) {
    const cells = borrowedCells(regions, o.layout.cells, o.borrow.kind).filter((p) => !asked.has(p)); // the patron's area comes first
    if (cells.length) { spec.borrowed = cells; title = mixTitle(o.info.title, o.borrow, lender.artist); parts.push({ picture: await prepared(o.base, lender, rows, cols), cells }); }
  }
  return { spec, picture: parts.length ? mixed(o.picture, parts, polygons(o), rows, cols) : o.picture, title };
}

// ---- Borrowed sky

export interface BorrowOption { kind: Kind; from: Art; thumb: string }
/** Parts of this painting that a hung painting (or, with none hung, another painting) has in about the same place, each with a picture of the mix. */
export async function borrowOptions(o: Board & { hung: readonly string[]; seed: number }): Promise<{ options: BorrowOption[]; hung: boolean }> {
  const { rows, cols } = o.layout, mine = regionsOf(o.picture.looks, rows, cols, o.marks);
  const hung = o.art.filter((a) => a.id !== o.info.id && o.hung.includes(a.id)), from = hung.length ? hung : o.art.filter((a) => a.id !== o.info.id);
  const pool: Art[] = [], left = [...from];
  for (let i = 0; i < 6 && left.length; i++) pool.push(left.splice((Math.imul(o.seed + i, 0x9e3779b1) >>> 0) % left.length, 1)[0]!);
  const others = await Promise.all(pool.map(async (a) => {
    const picture = await prepared(o.base, a, rows, cols);
    return { id: a.id, art: a, picture, regions: regionsOf(picture.looks, rows, cols, marksOn(a, o.layout)) };
  }));
  const polys = polygons(o);
  const options = borrowable(mine, o.layout.cells, others).map((b) => {
    const other = others.find((x) => x.id === b.from)!, mix = mixed(o.picture, [{ picture: other.picture, cells: b.cells }], polys, rows, cols);
    return { kind: b.kind, from: other.art, thumb: thumb(mix.canvas) };
  });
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
  card(`<h2>Borrow a part?</h2><p>Swap one part of <b>${esc(info.title)}</b> for the same part of ${hung ? 'a painting you have hung' : 'another painting'}. <b>Borrowed pieces pay double paint</b>: 20 a piece instead of 10. The painting is hung with the mix.</p>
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

/** One canvas of each choice carries a patron's request, unless it is an outlined one. */
export function commissioned(pair: readonly Canvas[], art: readonly Art[], seed: number, layoutOf: (x: Canvas) => Layout): Canvas[] {
  const plain = pair.map((x, i) => (x.special ? -1 : i)).filter((i) => i >= 0);
  if (!plain.length) return [...pair];
  const at = pick(plain, seed);
  return pair.map((x, i) => {
    if (i !== at) return x;
    const others = art.filter((a, k) => k !== x.art), faces = others.filter((a) => a.marks.face?.length), from = pick(faces.length ? faces : others, seed ^ 0x5ca1), layout = layoutOf(x);
    return { ...x, commission: { from: from.id, area: areaOf(marksOn(from, layout), layout), prize: COMMISSION_PRIZE } };
  });
}
/** The request, as written on the canvas. */
export function commissionHtml(c: Commission, art: readonly Art[]): string {
  const a = art.find((x) => x.id === c.from);
  return a ? `<span class="commission"><small>Commission: $${c.prize} if placed with no mistakes</small><span>With ${AREA_WORDS[c.area]} <i>${esc(a.title)}</i>, ${esc(a.artist)}</span></span>` : '';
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

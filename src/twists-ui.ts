// Ideas on trial, as they reach a painting: what each one adds to a round.
import type { Art } from './core/campaign';
import { regionsOf } from './core/living';
import type { Subject } from './core/marks';
import { closeness } from './core/pastiche';
import type { RoundSpec } from './core/round';
import type { TwistId } from './core/twists';
import { loadImage, preparePicture, type Picture } from './view/picture';

export interface Extras { spec: Pick<RoundSpec, 'forgeries' | 'living' | 'pastiche'>; second: Picture | null; secondInfo: Art | null }

const pick = <T>(list: readonly T[], seed: number): T => list[(Math.imul(seed, 0x9e3779b1) >>> 0) % list.length]!;

/** Fakes, parts that come alive, and a second painting, as asked. */
export async function extrasFor(on: ReadonlySet<TwistId>, o: {
  art: readonly Art[]; base: string; info: Art; picture: Picture; rows: number; cols: number; marks: Partial<Record<Subject, number[]>>; forgeries: number; seed: number;
}): Promise<Extras> {
  const spec: Extras['spec'] = {};
  if (on.has('forgeries') && o.forgeries > 0) spec.forgeries = o.forgeries;
  if (on.has('living')) spec.living = regionsOf(o.picture.looks, o.rows, o.cols, o.marks);
  let second: Picture | null = null, secondInfo: Art | null = null;
  const others = o.art.filter((a) => a.id !== o.info.id);
  if (on.has('pastiche') && others.length) {
    secondInfo = pick(others, o.seed ^ 0x2f1);
    second = preparePicture(await loadImage(o.base + secondInfo.file), o.rows, o.cols);
    spec.pastiche = { close: closeness(o.picture.looks, second.looks) };
  }
  return { spec, second, secondInfo };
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

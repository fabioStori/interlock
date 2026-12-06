import { Rectangle, Texture } from 'pixi.js';
import { TAB_REACH, type Cut, type Path } from '../core/cut';
import { atlasSize } from './quality';

/** Padding around a cell, in cells: tab reach plus room for shadow blur. */
export const PAD = TAB_REACH + 0.1;
const TILE = 1 + PAD * 2;

export interface Atlas {
  pieces: Texture[];
  shadows: Texture[];
  /** Texture pixels per cell. */
  scale: number;
  destroy(): void;
}

function trace(g: CanvasRenderingContext2D, o: Path, map: (x: number, y: number) => [number, number]): void {
  g.beginPath();
  g.moveTo(...map(o[0]![0], o[0]![1]));
  for (let i = 1; i + 2 < o.length; i += 3)
    g.bezierCurveTo(...map(o[i]![0], o[i]![1]), ...map(o[i + 1]![0], o[i + 1]![1]), ...map(o[i + 2]![0], o[i + 2]![1]));
  g.closePath();
}

/** Clips every piece once into one atlas, with bevel baked in; shadows go in a smaller second atlas. */
export function buildAtlas(cut: Cut, image: CanvasImageSource, maxSize = atlasSize().max, cellMax = atlasSize().cell): Atlas {
  const perRow = cut.cols;
  const scale = Math.min(cellMax, Math.floor(maxSize / (Math.max(perRow, cut.rows) * TILE)));
  const draw = (s: number, paint: (g: CanvasRenderingContext2D, p: number, ox: number, oy: number, map: (x: number, y: number) => [number, number]) => void) => {
    const tile = Math.ceil(TILE * s);
    const canvas = document.createElement('canvas');
    canvas.width = tile * perRow;
    canvas.height = tile * cut.rows;
    const g = canvas.getContext('2d')!;
    cut.outlines.forEach((o, p) => {
      if (!o.length) return; // no such cell
      const c = p % cut.cols, r = Math.floor(p / cut.cols), tx = c * tile, ty = r * tile;
      const ox = tx + (PAD - c) * s, oy = ty + (PAD - r) * s;
      g.save();
      g.beginPath();
      g.rect(tx, ty, tile, tile);
      g.clip();
      paint(g, p, ox, oy, (x, y) => [ox + x * s, oy + y * s]);
      g.restore();
    });
    const base = Texture.from(canvas);
    base.source.autoGenerateMipmaps = true;
    base.source.scaleMode = 'linear';
    const textures = cut.outlines.map((_, p) =>
      new Texture({ source: base.source, frame: new Rectangle((p % cut.cols) * tile, Math.floor(p / cut.cols) * tile, TILE * s, TILE * s) }));
    return { base, textures };
  };

  const pieces = draw(scale, (g, p, ox, oy, map) => {
    trace(g, cut.outlines[p]!, map);
    g.clip();
    g.drawImage(image, ox, oy, cut.cols * scale, cut.rows * scale);
    const w = scale * 0.02;
    g.lineWidth = w * 2;
    g.strokeStyle = 'rgba(255,248,225,0.4)';
    trace(g, cut.outlines[p]!, (x, y) => { const [a, b] = map(x, y); return [a + w * 0.5, b + w * 0.5]; });
    g.stroke();
    g.strokeStyle = 'rgba(25,12,4,0.45)';
    trace(g, cut.outlines[p]!, (x, y) => { const [a, b] = map(x, y); return [a - w * 0.5, b - w * 0.5]; });
    g.stroke();
  });

  const shadows = draw(Math.round(scale / 4), (g, p, _ox, _oy, map) => {
    g.shadowColor = '#000';
    g.shadowBlur = scale / 4 * 0.09;
    g.fillStyle = '#000';
    trace(g, cut.outlines[p]!, map);
    g.fill();
  });

  return {
    pieces: pieces.textures, shadows: shadows.textures, scale,
    destroy() {
      for (const t of [...pieces.textures, ...shadows.textures]) t.destroy();
      pieces.base.destroy(true);
      shadows.base.destroy(true);
    },
  };
}

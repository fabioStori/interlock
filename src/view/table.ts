import { Application, ColorMatrixFilter, Container, Graphics, RendererType, Sprite, Text, Texture } from 'pixi.js';
import { insidePolygon, makeCut, type Cut } from '../core/cut';
import type { Cluster } from '../core/clusters';
import { curio, touched, valueOf, veilKind, veilPeriod, type Eye } from '../core/items';
import { RELAY_SECONDS, sideOf, type GameEvent, type Round, type Special, type Work } from '../core/round';
import { PLAYER_COLOURS } from '../core/duo';
import { ALIVE, type Kind } from '../core/living';
import { crowdCount, visitors } from '../core/crowd';
import { SORT_SIDE, slotsIn, TRAY_NAMES, TRAY_TAB } from '../core/trays';
import { signSvg } from '../tray-signs';
import { LOOKS, type TableLook } from './looks';
import { sounds, unlockAudio } from '../audio/sounds';
import { buildAtlas, PAD, type Atlas } from './atlas';
import type { Fx } from './fx';
import { preparedMs, type Picture } from './picture';
import { Pace } from './quality';
import { Varnish } from './varnish';
import { Finale, leadOf, type Flourish } from './finale';
import { marksOn } from '../settings';

const CELL = 100; // world units per cell
const GOLD = 0xf2c14e;
const PAD_ID = -7; // the pointer a controller plays with
const FINGER = 46; // how far above a finger a held piece floats, in px
/** One colour and one icon per Eye, so colour is never the only signal. */
export const EYE_COLORS: Record<Eye, number> = { face: 0xff2f86, tree: 0x2fd45b, edge: 0xffc21f, colour: 0xa56bff };
/** How strongly the outlines of parts of the painting show while a piece is held. */
const REGION_ALPHA = 0.6;
/** How far marks and effects fade while a piece is held. */
const DIM = 0.16;
/** How high a piece is lifted as it glides. */
const GLIDE_LIFT = 0.07;
const RAINBOW = [0xff5a4f, 0xffd23f, 0x2fc878, 0x3f8cff, 0x9a63ff];
/** The outline of each part of a painting that can come alive. */
export const KIND_COLORS: Record<Kind, number> = { sky: 0x8fd8ff, water: 0x3f8cff, greenery: 0x2fc878, figures: 0xff7db8 };
/** The outline of a part of the painting that has come alive, while it stirs. */
const STIR_COLOR = 0xff5fa2;
/** Coats of the visitors at a crowded gallery: dark, a little warm or cool. */
const CROWD_SHADES = [0x2b2238, 0x3a2f2a, 0x26323a, 0x3b2a33];
const EDGES = [[0, 0, 1, 0], [1, 0, 1, 1], [0, 1, 1, 1], [0, 0, 0, 1]] as const;
const FAKE_RED = 0xff4b3e;

/** Traces the outer edge of a group of places: each side that does not touch another place of the group. */
/** London Fog over the grey picture: blurred, or in blocks of colour about two to a piece's width (gently, smaller ones). Plain canvas work, so it is the same in every browser. */
function fogged(src: HTMLCanvasElement, kind: 'fog' | 'planes', cols: number, s: number): HTMLCanvasElement {
  const out = document.createElement('canvas'), g = out.getContext('2d')!;
  out.width = src.width;
  out.height = src.height;
  const across = kind === 'planes' ? Math.max(6, Math.round((cols * 2) / s)) : Math.max(3, Math.round(cols * (1.6 - 0.8 * s)));
  const small = document.createElement('canvas');
  small.width = across;
  small.height = Math.max(3, Math.round((across * src.height) / src.width));
  small.getContext('2d')!.drawImage(src, 0, 0, small.width, small.height);
  if (kind === 'planes') { g.imageSmoothingEnabled = false; g.drawImage(small, 0, 0, out.width, out.height); return out; }
  // Up in two steps, so the blur is soft rather than square, and a pale wash over it like fog.
  const mid = document.createElement('canvas'), m = mid.getContext('2d')!;
  mid.width = small.width * 4;
  mid.height = small.height * 4;
  m.imageSmoothingEnabled = true;
  m.drawImage(small, 0, 0, mid.width, mid.height);
  g.imageSmoothingEnabled = true;
  g.drawImage(mid, 0, 0, out.width, out.height);
  g.fillStyle = 'rgba(236, 232, 224, 0.22)';
  g.fillRect(0, 0, out.width, out.height);
  return out;
}

function traceEdge(line: Graphics, cells: Iterable<number>, inside: (p: number) => boolean, cols: number): Graphics {
  for (const p of cells) {
    const x = p % cols, y = Math.floor(p / cols), around = [y > 0 ? p - cols : -1, x < cols - 1 ? p + 1 : -1, p + cols, x > 0 ? p - 1 : -1];
    EDGES.forEach(([a, b, c, d], i) => { if (!inside(around[i]!)) line.moveTo((x + a) * CELL, (y + b) * CELL).lineTo((x + c) * CELL, (y + d) * CELL); });
  }
  return line;
}

interface PieceView {
  sprite: Sprite; shadow: Sprite; flash: Sprite; mark: Graphics | null; rim: Container | null; tag: Container | null; handed: Graphics | null;
  /** Its back, shown while it lies face down. */
  back: Graphics | null;
  /** How lit it is, 0 to 1; upside down; a tremble before a boss moves it. */
  lum: number; flip: boolean; jig: number;
  /** Visual lag behind the true position; decays to 0 once `wait` runs out. */
  ox: number; oy: number; wait: number; glow: number;
  /** On its own way home, once the painting completes itself. */
  glide: Glide | null;
}
interface Glide { x: number; y: number; bend: number; t: number; seconds: number; fades: boolean; landed: () => void }
interface ClusterView { root: Container; shadows: Container; pieces: Container; lift: number; tilt: number; /** Where it was last frame, for the tilt of a held group. */ lastX: number }
interface Held { cluster: Cluster; dx: number; dy: number; fromX: number; fromY: number; /** How far above the finger it may rise, in cells, and where the finger came down. */ rise: number; risen: number; downX: number; downY: number; /** When it was picked up, in ms. */ at: number }

const SPECIAL_NAMES: Record<Special, string> = { row: 'Stroke!', col: 'Stroke!', bomb: 'Splash!', prism: 'Swatch!' };
const BLAST_COLORS: Record<Special, number> = { row: 0xffe14a, col: 0xffe14a, bomb: 0xff5a36, prism: 0xe86bff };

/** A move of a hand while two play: pick up (with where the group lay, filled in by whoever decides), move, put down, put back, pin, point. */
export type HandOp = ['g', number, number, number, number, number?, number?] | ['m', number, number, number] | ['d', number, number, number] | ['r', number] | ['pin', number, number] | ['dab', number, number, number];
/** Two players at one table. */
export interface DuoHooks {
  /** The player of this pointer. */
  me: number;
  /** The guest asks, and the host decides. */
  guest: boolean;
  names: readonly string[];
  act: (op: HandOp) => void;
  /** Whose hand a group is in, and the spot it was taken by. */
  hand: (c: Cluster) => { p: number; dx: number; dy: number } | null;
  /** The screen asks for the other layout. Only the host changes it, for both tables. */
  turn: (tall: boolean) => void;
  /** Why a group cannot be taken. */
  say: (text: string, x: number, y: number) => void;
  /** Both hands at one screen. */
  shared?: boolean;
}

export class TableView {
  insets = { left: 0, right: 0, top: 0, bottom: 0 };
  onEvents: (events: GameEvent[]) => void = () => {};
  onGrab: () => void = () => {};
  look: TableLook = LOOKS.monet.table;
  blocked = false;
  round!: Round;
  private readonly app: Application;
  private readonly fx: Fx;
  private readonly world = new Container();
  private readonly boardLayer = new Container();
  private readonly lockedLayer = new Container();
  private readonly looseLayer = new Container();
  private cut!: Cut;
  private atlas: Atlas | null = null;
  private picture!: Picture;
  /** Frame times and build time of this board, for the painting log and Auto graphics. */
  readonly pace = new Pace();
  /** While a piece is held: what placing it would score, and what joining pays. */
  private ahead: Container | null = null;
  private aheadKey = '';
  private aheadAt = 0;
  /** What placing the held piece now would score, for the ticket. */
  forecast: Work | null = null;
  /** Parts of the painting still to come alive, with their names. */
  private regions: Container | null = null;
  private regionsKey = '';
  /** The part that stirs, always shown, with the seconds it has left. */
  private stirView: Container | null = null;
  /** Visitors before the canvas, at a crowded gallery. */
  private crowdView: Container | null = null;
  private stirShown: { at: object | null; left: number; tall: boolean } = { at: null, left: 0, tall: false };
  private partCells = new WeakMap<Container, ReadonlySet<number>>();
  private binView: Container | null = null;
  private hue: ColorMatrixFilter | null = null;
  private pieces: PieceView[] = [];
  private views = new Map<number, ClusterView>();
  private finished: Sprite | null = null;
  /** London Fog: the grey picture, a fogged copy over it that comes and goes, and how strong the grey picture is. */
  private veil: { clear: Sprite; fogged: Sprite; alpha: number; period: number } | null = null;
  private cover: Graphics | null = null; // blank cells of later sections, and the edge of the one in play
  private places: Graphics | null = null; // where lit pieces go
  private patches: Graphics | null = null;
  private numbers: Container | null = null; // Paint by Numbers: the numbers on the canvas
  private numbersKey = '';
  /** Eyes switched on. */
  lit: Eye[] = [];
  private guesses: Graphics | null = null; // Colour Eye: places that look like the held piece
  private guessing = -1;
  private twinMarks: Graphics | null = null; // help with look-alikes: their places while one is held
  private twinKey = '';
  /** The place that glows after a piece was dropped on a look-alike's place. */
  private twinGlow: { p: number; until: number } | null = null;
  /** 0 at rest, 1 while a piece is held. */
  private dim = 0;
  private side = 2.5;
  private trays = new Graphics();
  /** Sort and fit: the trays the sorter files pieces in, and how each is lit or shaken. */
  private sortTrays = new Container();
  private trayKey = '';
  private trayFx: { glow: number; shake: number; bad: boolean }[] = [];
  /** The layout for an upright phone: loose pieces above and below the canvas. */
  private tall = false;
  /** Little height to spare. */
  private tight = false;
  private revealing = false;
  /** The finished painting lies on the canvas until the first move. */
  private preview = false;
  /** Seconds until the last gliding piece is home. */
  gliding = 0;
  /** Where the varnish starts, in cells. */
  private heart: [number, number] | null = null;
  private varnish: Varnish | null = null;
  private finale: Finale | null = null;
  /** The table's scale, before any punch. */
  private scale0 = 1;
  private flourish: Flourish | null = null;
  /** What comes after the flourish, if it is still showing. */
  private flourished: (() => void) | null = null;
  private unveiled: (() => void) | null = null;
  /** The painting is completing itself; a tap makes it quicker. */
  private ending = false;
  private endingFor = 0;
  private hurried = false;
  onPreviewEnd: () => void = () => {};
  /** Pieces the tutorial makes glow. */
  hint: number[] = [];
  /** Where the tutorial wants a cluster put: its outline is drawn there. Asked every frame, with what is held. */
  aim: ((held: Cluster | null) => { cluster: Cluster; x: number; y: number } | null) | null = null;
  private ghost: Graphics | null = null;
  private ghostKey = '';
  private textures: Texture[] = [];
  private held: Held | null = null;
  /** Two players at this table, or one. */
  duo: DuoHooks | null = null;
  /** The other hands' pointers, in cells, by player: over the network, or the keys of this computer. */
  readonly cursors = new Map<number, { x: number; y: number }>();
  /** The layout the screen asks for. */
  wantTall = false;
  /** The finished painting is not shown first. */
  noPreview = false;
  /** The Hands in Eyes and Hands: what the Eyes show on the canvas (lit places, numbers, Colour Eye's guesses) is for the Eyes to tell. */
  hideHomes = false;
  /** Halves and Reach, drawn on the canvas. */
  private duoMarks: Graphics | null = null;
  /** The level the duo marks were drawn for. */
  private duoLevel = -1;
  /** The varnish line, pins and the other hands, drawn each frame. */
  private readonly overlay = new Graphics();
  private readonly hands = new Container();
  private readonly tags = new Map<number, Container>();
  /** Where light comes from this frame. */
  private lights: ({ x: number; y: number } | null)[] = [];
  private pointerId: number | null = null;
  private timers: { at: number; run: () => void }[] = [];
  private time = 0;
  private origin = { x: 0, y: 0 };
  private top = 0.75; // table space above and below the canvas, in cells
  /** Where the pointer or finger last was, in world units: it lights the dark. */
  private hand: { x: number; y: number } | null = null;
  /** A wandering spotlight, and where it heads. */
  private spot = { x: 0, y: 0, tx: 0, ty: 0, next: 0 };
  private spotGlow: Sprite | null = null;
  /** Lightning: when it last struck and when it strikes next. */
  private struck = -9;
  private nextStrike = 3;
  private bolt: Graphics | null = null;
  /** Pieces carried off, waves and gusts, on their way out. */
  private flyers: { c: Container; t: number; life: number; vx: number; vy: number; spin: number; grow: number; flap?: Container; phase?: number }[] = [];

  constructor(app: Application, fx: Fx) {
    this.app = app;
    this.fx = fx;
    this.world.addChild(this.boardLayer, this.lockedLayer, this.looseLayer, this.overlay, this.hands, fx.layer);
    app.stage.addChild(this.world);
    app.stage.eventMode = 'none';
    const el = app.canvas;
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.moved(e));
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', (e) => this.drop(e));
    app.renderer.on('resize', () => this.resetCamera());
  }

  /** Shows the round's current board. `sketch` is the strength of the grey underdrawing. */
  load(round: Round, picture: Picture, sketch: number): void {
    const t0 = performance.now();
    this.clear();
    this.round = round;
    this.picture = picture;
    const { rows, cols, seed } = round.board;
    if (round.tall !== this.tall) round.arrange(this.tall);
    this.cut = makeCut(rows, cols, seed, round.layout, round.board.cut);
    this.atlas = buildAtlas(this.cut, picture.canvas);
    this.drawBoard(sketch);
    if (round.forgeries) this.boardLayer.addChild((this.binView = new Container()));
    this.world.addChildAt((this.regions = new Container()), this.world.getChildIndex(this.looseLayer));
    this.world.addChildAt((this.stirView = new Container()), this.world.getChildIndex(this.looseLayer));
    if (round.rules.crowd) this.drawCrowd();
    this.preview = !this.noPreview;
    this.finished!.alpha = this.preview ? 1 : 0;
    this.drawDuo();
    for (const p of round.layout.cells) {
      const make = (t: Texture, res: number) => { const s = new Sprite(t); s.scale.set(CELL / res); return s; };
      const shadow = make(this.atlas.shadows[p]!, Math.round(this.atlas.scale / 4)), flash = make(this.atlas.pieces[p]!, this.atlas.scale);
      shadow.alpha = 0.5;
      flash.blendMode = 'add';
      flash.visible = false;
      this.pieces[p] = { sprite: make(this.atlas.pieces[p]!, this.atlas.scale), shadow, flash, mark: null, rim: null, tag: null, handed: null, back: round.rules.facedown && touched(p, round.rules.strength) ? this.cardBack(p) : null, lum: 1, flip: false, jig: 0, ox: 0, oy: 0, wait: 0, glow: 0, glide: null };
      this.attach(round.table.clusterOf(p), p);
    }
    if (round.rules.dark === 'spot') {
      this.spotGlow = new Sprite(glowTexture());
      this.spotGlow.anchor.set(0.5);
      this.spotGlow.blendMode = 'add';
      this.spotGlow.alpha = 0.22;
      this.spotGlow.scale.set((4.2 * CELL) / 128);
      this.world.addChildAt(this.spotGlow, this.world.getChildIndex(this.looseLayer));
      this.spot = { x: cols / 2 * CELL, y: rows / 2 * CELL, tx: 0, ty: 0, next: 0 };
    }
    if (round.rules.dark === 'storm') { this.bolt = new Graphics().rect(-40 * CELL, -40 * CELL, 80 * CELL, 80 * CELL).fill(0xe8f0ff); this.bolt.alpha = 0; this.world.addChild(this.bolt); this.nextStrike = 2.5; this.struck = -9; }
    this.resetCamera();
    this.syncLevel();
    this.syncMarks();
    this.syncEyes();
    this.syncTwists();
    this.showPrimed(round.primed);
    this.pourIn(this.pieces.map((_, p) => p).filter((p) => round.isLoose(p)));
    this.pace.start(performance.now() - t0 + preparedMs);
  }

  resetCamera(): void {
    if (!this.cut) return;
    const { width, height } = this.app.screen, { rows, cols } = this.cut, i = this.insets, aw = width - i.left - i.right, ah = height - i.top - i.bottom;
    const room = Math.ceil(this.round.mods.capacity / 2) * 1.2 + 0.4; // what a line of slots takes
    const need = this.round.forgeries ? (this.tall ? 3.35 : 1.3) : 0; // room for the bin
    const duo = !!this.duo; // two tables keep one shape, so that what lies where is the same on both
    const sorting = this.round.sorting; // the pile on one side, the trays on the other
    this.side = this.tall ? Math.max(sorting ? 0.75 : 0.35, (room - cols) / 2) : sorting ? SORT_SIDE : sideOf(cols);
    this.top = Math.max(need, this.tall ? (sorting ? 3.05 : 1.75) : Math.max(this.tight && !duo ? 0.4 : 0.75, (room + 0.2 - rows) / 2));
    const s = Math.min(aw / ((cols + this.side * 2) * CELL), ah / ((rows + this.top * 2) * CELL));
    if (this.tall && !duo) { this.side = (aw / (s * CELL) - cols) / 2; this.top = Math.max(need, Math.min(3, (ah / (s * CELL) - rows) / 2)); } // what is left over is table too
    this.drawTrays();
    this.drawBin();
    this.world.scale.set((this.scale0 = s));
    this.origin = { x: i.left + (aw - this.cut.cols * CELL * s) / 2, y: i.top + (ah - this.cut.rows * CELL * s) / 2 };
    this.world.position.set(this.origin.x, this.origin.y);
    if (!duo) for (const c of this.round.loose()) if (c !== this.held?.cluster) this.keepOnTable(c); // the table may have shrunk
  }

  /** Follows the shape of the screen. Pieces already out are laid out to suit. */
  shape(tall: boolean, tight: boolean): void {
    this.wantTall = tall;
    if (this.duo) { // the host turns both tables; the guest's screen only moves its camera
      this.tight = tight;
      if (this.round && this.atlas) this.duo.turn(tall); // the game decides whether both tables turn
      this.resetCamera();
      return;
    }
    const turned = tall !== this.tall;
    this.tall = tall;
    this.tight = tight;
    if (!this.round || !this.atlas) return;
    if (turned) { this.release(); this.round.arrange(tall); for (const v of this.pieces) if (v) v.ox = v.oy = v.wait = 0; }
    this.resetCamera();
  }

  /** Two players: the layout both tables use, set before a board is shown. */
  useTall(tall: boolean): void { this.tall = tall; }
  /** Two players: both tables turn together. Groups in a hand stay where they are. */
  turn(tall: boolean): void {
    this.tall = tall;
    if (!this.round || !this.atlas) return;
    if (this.round.tall !== tall) this.round.arrange(tall);
    for (const v of this.pieces) if (v) v.ox = v.oy = v.wait = 0;
    this.resetCamera();
  }

  /** Runs a rule change, then animates every piece from where it was to where it is now. */
  apply(act: () => GameEvent[] | null): GameEvent[] | null {
    this.endPreview();
    const before = this.pieces.map((v, p) => {
      const c = this.round.table.clusterOf(p);
      return { x: c.x * CELL + v.ox, y: c.y * CELL + v.oy, id: c.id, boxed: this.round.hidden(p) };
    });
    const events = act();
    if (!events) return null;
    for (const c of this.round.loose()) if (this.duo ? !this.round.holding.has(c) : c !== this.held?.cluster) this.keepOnTable(c);
    const h = this.held?.cluster;
    if (h && (h.locked || !this.round.table.clusters.has(h.id) || this.round.hidden(h.members[0]!))) { if (this.duo) this.letGo(); else this.release(); }
    const { rows, cols } = this.round.board, fresh: number[] = [], boxed: boolean[] = [];
    this.pieces.forEach((v, p) => {
      const c = this.round.table.clusterOf(p), b = before[p]!;
      if (b.id !== c.id) this.attach(c, p);
      if (this.round.hidden(p)) { v.ox = v.oy = 0; return; }
      if (b.boxed && !c.locked) { v.ox = v.oy = 0; fresh.push(p); return; }
      // A piece blasted straight from the box flies up from below the canvas.
      if (this.round.settled) boxed[p] = b.boxed;
      const sx = b.boxed ? (cols / 2 - 0.5 - (p % cols)) * CELL : b.x, sy = b.boxed ? (rows + 2 - Math.floor(p / cols)) * CELL : b.y;
      v.ox = this.fx.reduced ? 0 : sx - c.x * CELL;
      v.oy = this.fx.reduced ? 0 : sy - c.y * CELL;
    });
    for (const [id, v] of this.views)
      if (!this.round.table.clusters.has(id)) { v.root.destroy({ children: true }); this.views.delete(id); }
    for (const c of this.round.table.clusters.values()) {
      const root = this.views.get(c.id)!.root;
      if (c.locked && root.parent !== this.lockedLayer) this.lockedLayer.addChild(root);
    }
    this.pourIn(fresh, 0.1);
    this.syncMarks();
    this.syncLevel();
    this.syncEyes();
    this.syncTwists();
    this.show(events);
    this.trayEvents(events);
    for (const e of events) if (e.type === 'settled') this.glideHome(e.pieces, e.from, boxed);
    this.onEvents(events);
    return events;
  }

  /** Lets go of whatever is held, without judging it. */
  release(): void {
    const h = this.held;
    this.letGo();
    if (!h || !this.round) return;
    if (this.duo) this.duo.act(['r', this.duo.me]); // put back on both tables
    else this.round.holding.delete(h.cluster);
  }
  /** Forgets the hand here, and nothing else. */
  letGo(): void {
    this.held = null;
    this.pointerId = null;
    this.app.canvas.style.cursor = 'default';
  }
  /** Two players: another hand took this group first. */
  lose(c: Cluster): void { if (this.held?.cluster.id === c.id) this.letGo(); }
  /** Two players: a hand took a group, here or on the other table. */
  took(c: Cluster): void {
    for (const p of c.members) { const v = this.pieces[p]; if (v) v.ox = v.oy = v.wait = 0; }
    const v = this.views.get(c.id);
    if (v) this.looseLayer.addChild(v.root);
    this.endPreview();
  }
  /** Two players: the Eyes point at a spot. */
  dab(p: number, x: number, y: number): void {
    const color = PLAYER_COLOURS[p] ?? GOLD;
    this.fx.ring(x * CELL, y * CELL, 60, color);
    this.after(0.14, () => this.fx.ring(x * CELL, y * CELL, 110, color));
  }
  /** What this pointer holds, and where it was taken from. */
  get grasp(): { cluster: Cluster; fromX: number; fromY: number } | null { return this.held; }
  /** The marks and numbers drawn again, after a change made outside apply. */
  marksChanged(): void { if (this.round && this.pieces.length) this.syncMarks(); }
  /** The colour-marks setting changed: the Eyes' places, the fakes and the sides of two players drawn again. */
  restyle(): void {
    if (!this.round || !this.pieces.length) return;
    this.syncEyes();
    if (this.duoMarks) { this.duoMarks.destroy(); this.drawDuo(); }
  }
  /** A short word at a spot on the table, in cells. */
  note(text: string, x: number, y: number): void { if (!this.cut) return; const s = this.toScreen(x, y); this.fx.word(text, s.x, s.y, 'say'); }
  /** The pointer here, in cells. */
  get pointer(): { x: number; y: number } | null { return this.hand && { x: this.hand.x / CELL, y: this.hand.y / CELL }; }
  /** Where groups may lie, in cells. */
  get bounds(): { x0: number; x1: number; y0: number; y1: number } { const { rows, cols } = this.cut; return { x0: -this.side, x1: cols + this.side, y0: -this.top, y1: rows + this.top }; }
  /** The loose group at a spot, in cells. */
  at(x: number, y: number, reach?: number): Cluster | null { return this.round && this.cut ? this.hit(x * CELL, y * CELL, reach) : null; }

  after(seconds: number, run: () => void): void { this.timers.push({ at: this.time + seconds, run }); }

  /** Fades the seams so the painting shows whole. */
  reveal(): void {
    this.revealing = true;
    for (const g of [this.places, this.numbers, this.guesses, this.twinMarks]) if (g) g.visible = false;
    if (this.patches) this.world.addChild(this.patches, this.fx.layer); // the holes stay grey
    this.fx.confetti(0, 0, this.cut.cols * CELL, this.cut.rows * CELL, this.picture.colors);
  }

  /** Varnish spreads over the painting, its paint stirs once, and then it is done. */
  unveil(then: () => void, flourish?: Flourish): void {
    const { cols, rows } = this.cut;
    this.ending = true;
    this.flourish = flourish ?? null;
    for (const g of [this.places, this.numbers, this.guesses, this.twinMarks]) if (g) g.visible = false;
    sounds.varnish();
    this.unveiled = then;
    if (this.fx.lean || this.app.renderer.type !== RendererType.WEBGL || !this.finished) {
      this.revealing = true;
      if (this.patches) this.world.addChild(this.patches, this.fx.layer);
      this.after(1, () => this.rest());
      return;
    }
    const [x, y] = this.heart ?? [cols / 2, rows / 2], v = (this.varnish = new Varnish(this.finished.texture, cols, rows, CELL, x, y));
    const m = this.canvasMask(1, 1);
    if (m) { v.mesh.addChild(m); v.mesh.mask = m; }
    this.world.addChild(v.mesh);
    if (this.patches) this.world.addChild(this.patches); // the holes stay grey
    this.world.addChild(this.fx.layer);
  }
  private rest(): void {
    const then = this.unveiled;
    this.unveiled = null;
    if (this.finished) { this.revealing = true; this.finished.alpha = 1; }
    this.ending = false;
    this.varnish?.mesh.destroy({ children: true });
    this.varnish = null;
    const f = this.flourish;
    this.flourish = null;
    if (!f || this.fx.lean || !then) { then?.(); return; }
    this.flourishing(f);
    this.flourished = then;
    this.after(leadOf(f), () => this.flourishDone());
  }
  /** The painter's own flourish, then what the painting shows, then what the player achieved. */
  private flourishing(f: Flourish): void {
    const { cols, rows } = this.cut, marks = this.round.board.marks, at = (p: number): [number, number] => [((p % cols) + 0.5) * CELL, (Math.floor(p / cols) + 0.5) * CELL];
    this.finale?.destroy();
    const fin = (this.finale = new Finale(cols * CELL, rows * CELL, this.picture.colors, f, { face: (marks?.face ?? []).map(at), tree: (marks?.tree ?? []).map(at) }));
    const m = this.canvasMask(1, 1) ?? new Graphics().rect(0, 0, cols * CELL, rows * CELL).fill(0xffffff);
    fin.inside.addChild(m);
    fin.inside.mask = m;
    this.world.addChildAt(fin.back, 0);
    this.world.addChild(fin.layer, this.fx.layer);
  }
  private flourishDone(): void {
    const then = this.flourished;
    this.flourished = null;
    then?.();
  }
  /** Makes a painting that completes itself hurry up. */
  hurry(): void {
    if (this.ending && this.endingFor > 0.8) this.hurried = true;
    if (this.flourished) this.flourishDone();
  }

  /** Every piece that is left rises and glides home, the nearest to the last one placed first. */
  private glideHome(list: number[], from: number, boxed: boolean[]): void {
    const { cols, rows } = this.cut;
    this.ending = true;
    const [hx, hy] = (this.heart = from >= 0 ? [(from % cols) + 0.5, Math.floor(from / cols) + 0.5] : [cols / 2, rows / 2]);
    this.gliding = 0.7;
    if (this.fx.reduced) { for (const p of list) this.pieces[p]!.glow = 0.4; return; }
    const at = (p: number) => Math.hypot((p % cols) + 0.5 - hx, Math.floor(p / cols) + 0.5 - hy);
    const order = [...list].sort((a, b) => at(a) - at(b) || a - b), gap = Math.min(0.09, 1.7 / Math.max(1, order.length));
    order.forEach((p, i) => {
      const v = this.pieces[p]!, c = Math.floor(p / cols), r = p % cols;
      let x = v.ox, y = v.oy;
      if (boxed[p]) {
        // Out of the box they rise from the trays, on the side they are closest to.
        if (this.tall) { x = (Math.random() - 0.5) * CELL * 1.5; y = (c < rows / 2 ? -1.3 - c : rows + 0.3 - c) * CELL; } else { x = (r < cols / 2 ? -1.6 - r : cols + 0.6 - r) * CELL; y = (Math.random() - 0.5) * CELL * 1.5; }
      }
      v.ox = x;
      v.oy = y;
      v.wait = 0.35 + i * gap;
      const reach = Math.hypot(x, y), seconds = 0.62 + Math.min(0.38, (reach / CELL) * 0.045), bend = (i % 2 ? 1 : -1) * Math.min(0.16, 30 / Math.max(60, reach));
      v.glide = { x, y, bend, t: 0, seconds, fades: boxed[p]!, landed: () => { v.glow = 0.28; if (i % Math.ceil(order.length / 18) === 0) sounds.settle((i / order.length) * 14); } };
      this.gliding = Math.max(this.gliding, v.wait + seconds + 0.25);
      // The later a piece lands, the higher it flies.
      const to = v.sprite.parent!;
      to.addChild(v.sprite, v.flash);
    });
  }

  private endPreview(): void {
    if (!this.preview) return;
    this.preview = false;
    this.onPreviewEnd();
  }

  /** The canvas on screen. */
  get canvasRect(): { x: number; y: number; w: number; h: number } {
    return { ...this.toScreen(0, 0), w: this.cut.cols * this.cellPx, h: this.cut.rows * this.cellPx };
  }

  /** A controller's hand, at a point on the screen: it presses, moves and lets go just as a mouse does. */
  pad(what: 'down' | 'move' | 'up' | 'cancel', clientX: number, clientY: number): void {
    const e = { pointerId: PAD_ID, pointerType: 'pad', button: 0, clientX, clientY } as unknown as PointerEvent;
    if (what === 'down') { this.down(e); if (this.held) this.moved(e); } // on a whole place at once
    else if (what === 'move') this.moved(e); else if (what === 'up') this.up(e); else this.drop(e);
  }
  /** True while the controller holds a group. */
  get padHolds(): boolean { return !!this.held && this.pointerId === PAD_ID; }

  /** Screen centre of a piece, or of its place on the canvas. */
  screen(p: number, home = false): { x: number; y: number } {
    const c = home ? { x: 0, y: 0 } : this.round.table.clusterOf(p);
    return this.toScreen(c.x + (p % this.cut.cols) + 0.5, c.y + Math.floor(p / this.cut.cols) + 0.5);
  }
  get cellPx(): number { return CELL * this.world.scale.x; }

  // ---- showing what happened

  private show(events: GameEvent[]): void {
    const { fx, round } = this;
    for (const e of events) {
      if (e.type === 'join') {
        sounds.join(round.combo);
        for (const p of e.pieces) this.pieces[p]!.glow = 0.6;
        const c = round.table.clusterOf(e.pieces[0]!), mid = this.middle(e.pieces);
        fx.splash((c.x + mid[0]) * CELL, (c.y + mid[1]) * CELL, 0xffe9a8, 8, 0.6);
        const at = this.toScreen(c.x + mid[0], c.y + mid[1]);
        fx.word(`+${e.chips}`, at.x, at.y - 6, 'chips');
        if (e.grade && !round.settled) fx.cheer(this.look.cheers[e.grade], at.x, at.y - 44, e.grade);
      } else if (e.type === 'slam') this.showSlam(e);
      else if (e.type === 'mistake') {
        sounds.mistake();
        fx.shake(9);
        const at = this.screen(e.piece);
        fx.word(e.forgiven ? 'Saved by the tape' : e.forgery ? `Forgery! −${e.seconds}s` : e.potLost ? `Oops! −${e.seconds}s, palette lost` : `Oops! −${e.seconds}s`, at.x, at.y - 30, 'oops');
      } else if (e.type === 'special') {
        const at = this.screen(e.piece);
        this.pieces[e.piece]!.glow = 1;
        this.after(0.25, () => { sounds.special(); fx.word(SPECIAL_NAMES[e.kind], at.x, at.y - 34, 'special'); });
      } else if (e.type === 'primed') this.showPrimed(e.pieces);
      else if (e.type === 'twin') this.showTwin(e.piece, e.place);
      else if (e.type === 'gesso') this.flashFills(e.pieces, Math.round(e.chips / e.pieces.length), 0.05);
      else if (e.type === 'helped') this.flashFills([e.piece], e.chips, 0.05);
      else if (e.type === 'turn') this.pieces[e.piece]!.glow = 1;
      else if (e.type === 'alive') {
        const color = KIND_COLORS[e.kind], mid = this.middle(e.cells), at = this.toScreen(mid[0], mid[1]), told = ALIVE[e.kind];
        e.cells.forEach((p, i) => this.after(0.05 + i * 0.05, () => { this.pieces[p]!.glow = 1; fx.splash(...this.home(p), color, 8, 0.8); }));
        this.after(0.3, () => { sounds.special(); fx.word(`${told.name}! ${told.text}`, at.x, at.y - 30, 'special'); });
      } else if (e.type === 'astir') {
        sounds.twirl();
        for (const p of e.cells) if (round.table.clusterOf(p).locked) this.pieces[p]!.glow = 0.8;
        const mid = this.middle(e.cells), at = this.toScreen(mid[0], mid[1]);
        fx.word(`It comes alive! Finish it in ${e.seconds}s`, at.x, at.y - 40, 'notice');
      } else if (e.type === 'calm') {
        sounds.special();
        e.cells.forEach((p, i) => this.after(i * 0.04, () => fx.splash(...this.home(p), STIR_COLOR, 6, 0.6)));
        const mid = this.middle(e.cells), at = this.toScreen(mid[0], mid[1]);
        fx.word('Calm again', at.x, at.y - 30, 'special');
      } else if (e.type === 'loosened') {
        sounds.gust();
        const mid = this.middle(e.cells), at = this.toScreen(mid[0], mid[1]);
        fx.word(e.pieces.length ? `${e.pieces.length} ${e.pieces.length === 1 ? 'piece comes' : 'pieces come'} loose` : 'Time is up', at.x, at.y - 30, 'notice');
      } else if (e.type === 'unmasked') {
        sounds.special();
        this.pieces[e.piece]!.glow = 1;
        const b = round.bin;
        if (b) {
          fx.splash((b.x + b.w / 2) * CELL, (b.y + b.h / 2) * CELL, FAKE_RED, 20, 1.2);
          const at = this.toScreen(b.x + b.w / 2, b.y);
          fx.word(`Fake torn up! +${e.chips} +${e.seconds}s`, at.x, at.y - 24, 'special');
        }
      } else if (e.type === 'spotted') {
        for (const p of e.pieces) this.pieces[p]!.glow = 1;
        const { x, y, w } = this.canvasRect;
        fx.word(e.pieces.length === 1 ? '1 fake shown' : `${e.pieces.length} fakes shown`, x + w / 2, y + 24, 'notice');
      } else if (e.type === 'fizzle') {
        const at = this.screen(e.piece);
        fx.word(`+${e.chips}`, at.x, at.y - 6, 'chips');
      }
    }
  }

  /** Pieces that were painted in before a start flash, with what they paid. */
  private showPrimed(list: number[]): void { this.flashFills(list, this.round.primedPay, 0.5); }
  /** A look-alike's place: the piece goes back, and its own place glows for a moment. */
  private showTwin(p: number, wrong: number): void {
    const [x, y] = this.home(p), at = this.screen(wrong, true);
    this.fx.word('A look-alike: not this one', at.x, at.y - 30, 'notice');
    this.fx.splash(x, y, 0xfff3c4, 12, 0.9);
    this.twinGlow = { p, until: this.time + 1.6 };
  }
  private flashFills(list: number[], pay: number, start: number): void {
    list.forEach((p, i) => this.after(start + i * 0.12, () => {
      this.pieces[p]!.glow = 1;
      this.fx.splash(...this.home(p), this.picture.colors[p]!, 8, 0.7);
      const at = this.screen(p);
      if (pay) this.fx.word(`+${pay}`, at.x, at.y - 6, 'chips');
    }));
  }

  private showSlam(e: Extract<GameEvent, { type: 'slam' }>): void {
    const { fx, round } = this, reach = Math.min(3, round.mods.bombReach), cross = round.mods.crossComets > 0;
    sounds.slam(e.size, round.combo);
    const blasted = new Map<number, number>(); // piece -> when it flies in
    let start = 0.04;
    for (const b of e.blasts) {
      start = Math.max(start + 0.12, (blasted.get(b.piece) ?? 0) + 0.12);
      b.targets.forEach((q, i) => blasted.set(q, start + 0.06 + i * 0.045));
      this.after(start, () => {
        const [x, y] = this.home(b.piece), w = this.cut.cols * CELL, h = this.cut.rows * CELL, color = BLAST_COLORS[b.kind];
        sounds.blast(b.kind);
        if (b.kind === 'row' || (b.kind === 'col' && cross)) fx.beam(-20, y, w + 20, y, color);
        if (b.kind === 'col' || (b.kind === 'row' && cross)) fx.beam(x, -20, x, h + 20, color);
        if (b.kind === 'bomb') for (const r of [60, 110, 160]) fx.ring(x, y, r * reach, color);
        if (b.kind === 'prism') for (const q of b.targets) fx.beam(x, y, ...this.home(q), this.picture.colors[q]!, 12);
        fx.splash(x, y, color, 24, 1.4);
        fx.shake(b.kind === 'bomb' ? 14 : 8);
      });
    }
    e.pieces.forEach((p, i) => {
      const auto = blasted.get(p);
      this.pieces[p]!.wait = auto ?? 0;
      this.after(auto === undefined ? 0.03 + i * 0.03 : auto + 0.12, () => {
        this.pieces[p]!.glow = 1;
        fx.splash(...this.home(p), this.picture.colors[p]!, 10, 0.9);
        if (auto !== undefined) sounds.tick(round.combo + i);
      });
    });
    fx.shake(2 + e.size * 1.6);
    const lead = e.pieces.filter((p) => !blasted.has(p)), mid = this.middle(lead), at = this.toScreen(mid[0], mid[1]);
    if (e.grade && !round.settled) fx.cheer(this.look.cheers[e.grade], at.x, Math.min(at.y - 50, this.toScreen(0, -0.35).y), e.grade); // above the canvas, off the landing spots
    this.after(blasted.size ? Math.min(0.9, start + 0.3) : 0.05, () =>
      fx.word(`+${e.gained.toLocaleString('en')}`, at.x, at.y, e.gained > round.spec.target * 0.25 ? 'score huge' : e.gained > round.spec.target * 0.1 ? 'score big' : 'score'));
  }

  private home(p: number): [number, number] { return [((p % this.cut.cols) + 0.5) * CELL, (Math.floor(p / this.cut.cols) + 0.5) * CELL]; }
  private middle(list: number[]): [number, number] {
    const n = list.length, c = this.cut.cols;
    return [list.reduce((a, p) => a + (p % c) + 0.5, 0) / n, list.reduce((a, p) => a + Math.floor(p / c) + 0.5, 0) / n];
  }
  private toScreen(x: number, y: number): { x: number; y: number } {
    const s = this.world.scale.x;
    return { x: this.origin.x + x * CELL * s, y: this.origin.y + y * CELL * s };
  }

  private pourIn(list: number[], base = 0.05): void {
    if (this.fx.reduced) return;
    const { rows, cols } = this.round.board;
    list.forEach((p, i) => {
      const v = this.pieces[p]!, c = this.round.table.clusterOf(p);
      v.ox = (cols / 2 - 0.5 - (p % cols) - c.x) * CELL;
      v.oy = (rows + 2 - Math.floor(p / cols) - c.y) * CELL;
      v.wait = base + i * 0.04;
    });
  }

  private syncMarks(): void {
    this.pieces.forEach((v, p) => {
      const kind = this.round.specials.get(p);
      if (v.mark && v.mark.label !== (kind ?? '')) { v.mark.destroy(); v.mark = null; }
      if (kind && !v.mark) {
        v.mark = this.makeMark(kind);
        v.mark.label = kind;
        v.sprite.parent!.addChild(v.mark);
      }
      const n = this.round.isLoose(p) ? this.round.numbers.get(p) : undefined, key = n ? String(n) : '';
      if ((v.tag?.label ?? '') === key) return;
      v.tag?.destroy({ children: true });
      v.tag = n ? makeTag(n) : null;
      if (v.tag) v.sprite.parent!.addChild(v.tag);
    });
    const key = [...this.round.numbers].join(';');
    if (!this.numbers || key === this.numbersKey) return;
    this.numbersKey = key;
    for (const c of this.numbers.removeChildren()) c.destroy({ children: true });
    for (const [p, n] of this.round.numbers) {
      const tag = makeTag(n);
      tag.position.set(...this.home(p));
      tag.alpha = 0.92;
      this.numbers.addChild(tag);
    }
  }

  private drawBoard(sketch: number): void {
    const w = this.cut.cols * CELL, h = this.cut.rows * CELL, { look } = this, { cells } = this.round.layout, { cols } = this.cut;
    this.boardLayer.addChild((this.trays = new Graphics()), (this.sortTrays = new Container()));
    this.trayKey = '';
    // The frame is a stack of outlines around all cells, so it follows any shape.
    const g = new Graphics(), ring = (grow: number, color: number, alpha = 1, dy = 0) => {
      for (const p of cells) g.rect((p % cols) * CELL - grow, Math.floor(p / cols) * CELL - grow + dy, CELL + grow * 2, CELL + grow * 2);
      g.fill({ color, alpha });
    };
    if (cells.length === this.cut.rows * cols) g.roundRect(-26, -18, w + 52, h + 52, 8).fill({ color: 0, alpha: 0.35 });
    else ring(22, 0x0d0a12, 1, 12);
    for (const [grow, color] of look.frame) ring(grow, color);
    ring(0, look.canvas);
    this.boardLayer.addChild(g);
    const add = (src: HTMLCanvasElement, alpha: number, to: Container) => {
      const t = Texture.from(src), s = new Sprite(t);
      this.textures.push(t);
      s.width = w;
      s.height = h;
      s.alpha = alpha;
      to.addChild(s);
      const m = this.canvasMask(1 / s.scale.x, 1 / s.scale.y);
      if (m) { s.addChild(m); s.mask = m; }
      return s;
    };
    const under = add(this.picture.sketch, sketch, this.boardLayer), kind = this.round.rules.veil ? veilKind(this.round.rules, this.round.board.seed) : null;
    if (kind && sketch > 0) this.veil = { clear: under, fogged: add(fogged(this.picture.sketch, kind, cols, this.round.rules.strength ?? 1), 0, this.boardLayer), alpha: sketch, period: veilPeriod(this.round.rules.strength) };
    const weave = new Graphics();
    for (const p of cells) {
      const x0 = (p % cols) * CELL, y0 = Math.floor(p / cols) * CELL;
      for (let t = 0; t < CELL; t += 5) weave.moveTo(x0 + t, y0).lineTo(x0 + t, y0 + CELL).moveTo(x0, y0 + t).lineTo(x0 + CELL, y0 + t);
    }
    this.boardLayer.addChild(weave.stroke({ width: 1, color: 0x6b5a38, alpha: 0.13 }));
    this.boardLayer.addChild((this.cover = new Graphics()), (this.places = new Graphics()), (this.guesses = new Graphics()), (this.twinMarks = new Graphics()), (this.numbers = new Container()));
    for (const g of [this.places, this.guesses, this.twinMarks, this.numbers]) g.visible = !this.hideHomes;
    this.finished = add(this.picture.canvas, 0, this.world);
    this.ghost = new Graphics();
    this.world.addChild(this.ghost);
    this.world.addChildAt((this.patches = new Graphics()), this.world.getChildIndex(this.looseLayer));
    this.world.addChild(this.fx.layer);
  }

  /** Nothing is painted where there are no cells. Full boards need no mask. */
  private canvasMask(sx: number, sy: number): Graphics | null {
    const { cells } = this.round.layout, { cols, rows } = this.cut;
    if (cells.length === rows * cols) return null;
    const m = new Graphics();
    for (const p of cells) m.rect((p % cols) * CELL, Math.floor(p / cols) * CELL, CELL, CELL);
    m.fill(0xffffff).scale.set(sx, sy);
    return m;
  }

  private drawTrays(): void {
    const { look, tall } = this, w = this.cut.cols * CELL, h = this.cut.rows * CELL, side = this.side * CELL, top = this.top * CELL, gap = 0.38 * CELL;
    const [x, y, tw, th] = tall ? [14 - side, 6 - top, w + side * 2 - 28, top - gap] : [6 - side, 14 - top, side - gap, h + top * 2 - 28];
    this.trays.clear();
    const sorting = this.round.sorting; // sorting, the pile lies on one side only
    const lanes = tall ? [[x, y], [x, h + gap - 6]] : [[x, y], [w + gap - 6, y]];
    for (const [a, b] of lanes.slice(0, sorting ? 1 : 2))
      this.trays.roundRect(a!, b!, tw, th, 26).fill({ color: look.tray, alpha: look.trayAlpha }).stroke({ width: 2, color: look.trayLine, alpha: 0.25 });
    this.drawSortTrays();
  }
  /** Sort and fit: a tray for each way the level is sorted, with its sign and name, and faint places for single pieces. */
  private drawSortTrays(): void {
    const r = this.round, { look } = this;
    this.trayKey = `${r.level}|${r.tall}|${r.trays.map((t) => t.kind).join()}`;
    for (const c of this.sortTrays.removeChildren()) c.destroy({ children: true });
    this.trayFx = r.trays.map(() => ({ glow: 0, shake: 0, bad: false }));
    if (!r.sorting) return;
    const boxes = r.trayBoxes(), n = r.trays.length;
    r.trays.forEach((t, k) => {
      const b = boxes[k]!, w = b.w * CELL, h = b.h * CELL, tab = TRAY_TAB * CELL, accent = t.kind in KIND_COLORS ? KIND_COLORS[t.kind as Kind] : look.trayLine;
      const tray = new Container({ label: t.kind }), g = new Graphics();
      tray.position.set(b.x * CELL, b.y * CELL);
      g.roundRect(0, 0, w, h, 18).fill({ color: look.tray, alpha: Math.min(0.85, look.trayAlpha + 0.2) }).stroke({ width: 3, color: accent, alpha: 0.75 });
      g.moveTo(12, tab).lineTo(w - 12, tab).stroke({ width: 2, color: look.trayLine, alpha: 0.2 });
      for (const [sx, sy] of slotsIn(b)) g.roundRect((sx - b.x) * CELL + 6, (sy - b.y) * CELL + 6, CELL - 12, CELL - 12, 10).fill({ color: look.trayLine, alpha: 0.07 });
      const sign = new Graphics().svg(signSvg(t.kind, n));
      sign.scale.set(26 / 32);
      sign.position.set(10, 4);
      const name = new Text({ text: TRAY_NAMES[t.kind], style: { fontFamily: 'Arial, sans-serif', fontSize: 21, fontWeight: '800', fill: look.trayLine }, resolution: 2 });
      name.position.set(42, (tab - name.height) / 2 + 1);
      const flash = new Graphics().roundRect(0, 0, w, h, 18).fill({ color: 0xffffff });
      flash.alpha = 0;
      tray.addChild(g, sign, name, flash);
      this.sortTrays.addChild(tray);
    });
  }
  /** A tray lights up when a group goes in, and shakes when one is turned away. */
  private trayEvents(events: readonly GameEvent[]): void {
    for (const e of events) {
      const f = (e.type === 'passed' || e.type === 'kept') && this.trayFx[e.tray];
      if (!f) continue;
      if (e.type === 'passed') { f.glow = 1; f.bad = false; }
      else { f.glow = 1; f.shake = 1; f.bad = true; }
    }
  }
  private updateTrays(dt: number): void {
    const r = this.round;
    if (`${r.level}|${r.tall}|${r.trays.map((t) => t.kind).join()}` !== this.trayKey) this.drawSortTrays();
    const boxes = r.sorting ? r.trayBoxes() : [];
    this.sortTrays.children.forEach((tray, k) => {
      const f = this.trayFx[k], b = boxes[k];
      if (!f || !b) return;
      f.glow = Math.max(0, f.glow - dt * 2.4);
      f.shake = Math.max(0, f.shake - dt * 3);
      const flash = tray.children[3] as Graphics;
      flash.tint = f.bad ? 0xd64545 : PLAYER_COLOURS[1 - (r.spec.duo?.sorter ?? 0)] ?? GOLD;
      flash.alpha = f.glow * 0.35;
      tray.x = b.x * CELL + (this.fx.reduced ? 0 : Math.sin(this.time * 46) * 9 * f.shake);
    });
    this.sortTrays.alpha = this.trays.alpha;
  }

  private drawGhost(): void {
    const g = this.ghost, to = this.aim?.(this.held?.cluster ?? null) ?? null;
    if (!g) return;
    g.visible = !!to;
    if (!to) return;
    const key = to.cluster.members.join();
    if (key !== this.ghostKey) {
      this.ghostKey = key;
      g.clear();
      for (const p of to.cluster.members) g.poly(this.cut.polygons[p]!.flatMap(([x, y]) => [x * CELL, y * CELL]));
      g.fill({ color: 0xffffff, alpha: 0.3 });
      for (const p of to.cluster.members) {
        const line = this.cut.polygons[p]!.flatMap(([x, y]) => [x * CELL, y * CELL]);
        g.poly(line).stroke({ width: 9, color: 0x15102b, join: 'round' }).poly(line).stroke({ width: 5, color: 0xffe14a, join: 'round' });
      }
    }
    g.position.set(to.x * CELL, to.y * CELL);
    g.alpha = this.fx.reduced ? 0.9 : 0.75 + Math.sin(this.time * 6) * 0.2;
  }

  private makeMark(kind: Special): Graphics {
    const g = new Graphics();
    if (kind === 'bomb') return g.star(0, 0, 10, 30, 21).fill(0xff5a36).stroke({ width: 4, color: 0xfff1c9 }).circle(0, 0, 12).fill(0x2a1030);
    if (kind === 'prism') {
      for (let i = 0; i < 5; i++) g.moveTo(0, 0).arc(0, 0, 27, (i / 5) * 6.2832, ((i + 1) / 5) * 6.2832).lineTo(0, 0).fill(RAINBOW[i]!);
      return g.circle(0, 0, 27).stroke({ width: 4, color: 0xffffff });
    }
    g.poly([-46, 0, -24, -18, -24, -8, 24, -8, 24, -18, 46, 0, 24, 18, 24, 8, -24, 8, -24, 18]).fill(0xffe14a).stroke({ width: 4, color: 0x2a1030 });
    if (kind === 'col') g.rotation = Math.PI / 2;
    return g;
  }

  private attach(cluster: Cluster, p: number): void {
    let v = this.views.get(cluster.id);
    if (!v) {
      v = { root: new Container(), shadows: new Container(), pieces: new Container(), lift: 0, tilt: 0, lastX: 0 };
      v.root.addChild(v.shadows, v.pieces);
      (cluster.locked ? this.lockedLayer : this.looseLayer).addChild(v.root);
      this.views.set(cluster.id, v);
    }
    const piece = this.pieces[p]!;
    v.shadows.addChild(piece.shadow);
    v.pieces.addChild(piece.sprite, piece.flash);
    if (piece.back) v.pieces.addChild(piece.back);
    if (piece.rim) v.pieces.addChild(piece.rim);
    if (piece.handed) v.pieces.addChild(piece.handed);
    if (piece.mark) v.pieces.addChild(piece.mark);
    if (piece.tag) v.pieces.addChild(piece.tag);
  }

  private level = -1;
  private patchCount = -1;
  /** Blanks the sections still to come, outlines the one in play, greys what the workshop filled in. */
  private syncLevel(): void {
    const { round, cover, patches } = this, { cols } = this.cut;
    if (cover && round.level !== this.level) {
      this.level = round.level;
      cover.clear();
      if (round.spec.levels) {
        for (const p of round.waiting) cover.rect((p % cols) * CELL - 0.5, Math.floor(p / cols) * CELL - 0.5, CELL + 1, CELL + 1);
        if (round.waiting.size) cover.fill(this.look.blank);
        if (round.active.size < round.layout.cells.length) traceEdge(cover, round.active, (q) => round.active.has(q), cols);
        cover.stroke({ width: 5, color: this.look.section, cap: 'round' });
      }
    }
    if (patches && round.patched.length !== this.patchCount) {
      this.patchCount = round.patched.length;
      patches.clear();
      for (const p of round.patched) patches.poly(this.cut.polygons[p]!.flatMap(([x, y]) => [x * CELL, y * CELL])).fill(0x9b968f).stroke({ width: 3, color: 0x5f5a55 });
    }
  }

  private syncTwists(): void {
    this.syncFakes();
    this.syncRegions();
  }
  /** Fakes are a little off in colour. */
  private syncFakes(): void {
    const webgl = this.app.renderer.type === RendererType.WEBGL;
    this.pieces.forEach((v, p) => {
      const fake = this.round.forged.has(p);
      if (!webgl) { v.sprite.tint = fake ? 0xffd6c4 : 0xffffff; return; }
      if ((v.sprite.filters?.length ?? 0) > 0 === fake) return;
      if (fake && !this.hue) { this.hue = new ColorMatrixFilter(); this.hue.hue(this.round.spec.boss ? 18 : 28, false); this.hue.saturate(0.12, true); }
      v.sprite.filters = fake ? [this.hue!] : null;
    });
  }
  /** Outlines and names of the parts of the painting that come alive once finished. */
  private syncRegions(): void {
    const g = this.regions, { round } = this, { cols } = this.cut;
    if (!g) return;
    const open = (cells: ReadonlySet<number>) => [...cells].filter((p) => round.layout.has(p) && !round.table.clusterOf(p).locked).length;
    const asked = round.commission.size && open(round.commission) ? round.commission : null;
    const key = `${round.level}:${round.sleeping.map((s) => s.kind).join()}:${!!asked}:${round.spoiled}`;
    if (key === this.regionsKey) return;
    this.regionsKey = key;
    for (const c of g.removeChildren()) c.destroy({ children: true });
    const marked = [
      ...round.sleeping.map((s) => ({ cells: s.cells, color: KIND_COLORS[s.kind], name: ALIVE[s.kind].name, text: ALIVE[s.kind].text, top: false })),
      ...(asked ? [{ cells: [...asked], color: round.spoiled ? 0x9b968f : GOLD, name: round.spoiled ? 'Commission lost' : 'Commission', text: round.spoiled ? 'a mistake was made here' : 'no mistakes, nothing grey', top: true }] : []),
    ];
    for (const s of marked) {
      const { color } = s, set = new Set(s.cells);
      // A stroke uses up its path, so the dark edge and the colour each trace the outline.
      const trace = (line: Graphics) => traceEdge(line, s.cells, (q) => set.has(q), cols);
      const part = new Container();
      this.partCells.set(part, set);
      part.addChild(trace(new Graphics()).stroke({ width: 8, color: 0x15102b, alpha: 0.4, cap: 'round' }), trace(new Graphics()).stroke({ width: 4, color, cap: 'round' }));
      g.addChild(part);
      // Living parts are named in the middle; a commission at its top, so that names do not cover each other.
      const mid = this.middle(s.cells), far = (p: number) => Math.hypot((p % cols) + 0.5 - mid[0], (s.top ? Math.floor(p / cols) * 4 : Math.floor(p / cols) + 0.5 - mid[1]));
      const at = s.cells.reduce((a, p) => (far(p) < far(a) ? p : a));
      const tag = regionTag(s.name, this.tall ? '' : s.text, color);
      tag.position.set(...this.home(at));
      tag.scale.set(this.tall ? 0.85 : 1);
      part.addChild(tag);
    }
  }
  /** The part of the painting that stirs: an outline that beats faster as its time runs out, and the seconds left. */
  private syncStir(): void {
    const g = this.stirView, a = this.round?.astir, { cols } = this.cut;
    if (!g) return;
    const left = a ? Math.ceil(a.left) : 0, s = this.stirShown;
    if (a !== s.at || left !== s.left || this.tall !== s.tall) { // drawn again only when the part, its seconds or the layout change
      this.stirShown = { at: a, left, tall: this.tall };
      for (const c of g.removeChildren()) c.destroy({ children: true });
      if (a) {
        const set = new Set(a.cells), trace = (line: Graphics) => traceEdge(line, a.cells, (q) => set.has(q), cols);
        const fill = new Graphics();
        for (const p of a.cells) fill.poly(this.cut.polygons[p]!.flatMap(([x, y]) => [x * CELL, y * CELL]));
        fill.fill({ color: STIR_COLOR, alpha: 0.12 });
        g.addChild(fill, trace(new Graphics()).stroke({ width: 10, color: 0x15102b, alpha: 0.5, cap: 'round' }), trace(new Graphics()).stroke({ width: 5, color: STIR_COLOR, cap: 'round' }));
        const mid = this.middle(a.cells), far = (p: number) => Math.hypot((p % cols) + 0.5 - mid[0], Math.floor(p / cols) + 0.5 - mid[1]);
        const at = a.cells.reduce((b, p) => (far(p) < far(b) ? p : b));
        const tag = regionTag(`Alive: ${left} s`, this.tall ? '' : 'finish it in time', STIR_COLOR);
        tag.position.set(...this.home(at));
        tag.scale.set(this.tall ? 1.25 : 1);
        g.addChild(tag);
      }
    }
    if (a) { const beat = this.fx.reduced ? 1 : 0.7 + 0.3 * Math.sin(this.time * (a.left < 5 ? 14 : 6)); g.children.forEach((c, i) => { c.alpha = i === g.children.length - 1 ? 1 : beat; }); } // the outline beats, the tag stays easy to read
  }

  /** Visitors before the canvas: dark figures standing on its lower edge, under the loose pieces and the hand. */
  private drawCrowd(): void {
    const { rows, cols, seed } = this.round.board, n = crowdCount(this.round.rules.strength);
    this.world.addChildAt((this.crowdView = new Container()), this.world.getChildIndex(this.looseLayer));
    for (const v of visitors(0, cols, rows, n, seed)) {
      const g = new Graphics(), w = v.w * CELL, top = -v.tall * CELL, r = w * 0.19, neck = top + r * 1.75, foot = 0.12 * CELL;
      const colour = CROWD_SHADES[v.shade % CROWD_SHADES.length]!;
      g.moveTo(-w / 2, foot).lineTo(-w / 2, neck + r * 2.2).bezierCurveTo(-w / 2, neck + r * 0.3, -w * 0.3, neck, 0, neck).bezierCurveTo(w * 0.3, neck, w / 2, neck + r * 0.3, w / 2, neck + r * 2.2).lineTo(w / 2, foot).closePath().fill({ color: colour });
      g.ellipse(0, top + r, r * 0.9, r).fill({ color: colour });
      if (v.hat) g.rect(-r * 1.5, top + r * 0.2, r * 3, r * 0.25).fill({ color: colour }).rect(-r * 0.95, top - r * 0.75, r * 1.9, r * 1.05).fill({ color: colour });
      g.alpha = 0.93;
      g.y = rows * CELL;
      this.crowdView.addChild(g);
    }
    this.syncCrowd();
  }
  /** The visitors stand a while and walk on, by the round's own time. */
  private syncCrowd(): void {
    const g = this.crowdView;
    if (!g) return;
    const { rows, cols, seed } = this.round.board;
    visitors(this.round.elapsed, cols, rows, g.children.length, seed).forEach((v, i) => { g.children[i]!.x = v.x * CELL; });
  }

  /** The bin for fakes, under the canvas. */
  private drawBin(): void {
    const g = this.binView;
    if (!g) { this.round.bin = null; return; }
    const { rows, cols } = this.cut, b = this.tall ? { x: cols / 2 - 1.1, y: rows + 2.45, w: 2.2, h: 0.82 } : { x: cols / 2 - 1.1, y: rows + 0.4, w: 2.2, h: this.top - 0.5 };
    this.round.bin = b;
    for (const c of g.removeChildren()) c.destroy({ children: true });
    const label = new Text({ text: 'Bin for fakes', style: { fontFamily: 'Arial, sans-serif', fontSize: 28, fontWeight: '800', fill: 0xffe1da }, resolution: 2 });
    label.anchor.set(0.5);
    label.position.set((b.x + b.w / 2) * CELL, (b.y + b.h / 2) * CELL);
    g.addChild(new Graphics().roundRect(b.x * CELL, b.y * CELL, b.w * CELL, b.h * CELL, 18).fill({ color: 0x2a0d12, alpha: 0.6 }).stroke({ width: 5, color: FAKE_RED, alpha: 0.9 }), label);
  }

  /** Rims on lit pieces; dashed outlines on every place in play still waiting for one. */
  private syncEyes(): void {
    const { round, places } = this, { cols } = this.cut, marks = round.board.marks ?? {};
    const shown = this.lit.filter((s) => s !== 'colour'); // Colour Eye lights places only while a piece is held
    const has = (s: Eye, p: number) => (s === 'edge' ? round.layout.isBorder(p) : s !== 'colour' && !!marks[s]?.includes(p));
    if (!places) return;
    places.clear();
    shown.forEach((s, k) => {
      const inset = 7 + k * 9, size = CELL - inset * 2;
      for (const p of round.layout.cells) {
        if (!has(s, p) || !round.active.has(p) || round.table.clusterOf(p).locked || !round.layout.has(p)) continue;
        const x = (p % cols) * CELL + inset, y = Math.floor(p / cols) * CELL + inset;
        for (let t = 0; t < size; t += 20) {
          const e = Math.min(size, t + 12);
          places.moveTo(x + t, y).lineTo(x + e, y).moveTo(x + t, y + size).lineTo(x + e, y + size).moveTo(x, y + t).lineTo(x, y + e).moveTo(x + size, y + t).lineTo(x + size, y + e);
        }
      }
      places.stroke({ width: 6, color: EYE_COLORS[s], cap: 'round' });
      if (marksOn()) for (const p of round.layout.cells) { // Colour marks: each place carries its Eye's sign as well as its colour
        if (!has(s, p) || !round.active.has(p) || round.table.clusterOf(p).locked || !round.layout.has(p)) continue;
        eyeGlyph(places, s, (p % cols) * CELL + inset + 4, Math.floor(p / cols) * CELL + inset + 4, 0.6);
      }
    });
    this.pieces.forEach((v, p) => {
      const on = shown.filter((s) => has(s, p) && round.isLoose(p)), fake = round.spotted.has(p) && round.isLoose(p);
      const striped = !fake && marksOn() && round.forged.has(p) && round.isLoose(p), key = on.join() + (fake ? '|fake' : '') + (striped ? '|striped' : '');
      if ((v.rim?.label ?? '') === key) return;
      v.rim?.destroy({ children: true });
      v.rim = null;
      if (!on.length && !fake && !striped) return;
      const rim = (v.rim = new Container({ label: key })), c = p % cols, r = Math.floor(p / cols);
      const line = this.cut.polygons[p]!.flatMap(([x, y]) => [(x - c) * CELL, (y - r) * CELL]);
      if (striped) { // Colour marks: a fake, a little off in colour, is striped as well
        const stripes = new Graphics(), shape = new Graphics().poly(line).fill(0xffffff);
        for (let t = -CELL; t < CELL * 2; t += 22) stripes.moveTo(t, -CELL * 0.4).lineTo(t + CELL * 1.8, CELL * 1.4);
        stripes.stroke({ width: 7, color: 0xffffff, alpha: 0.4 });
        stripes.mask = shape;
        rim.addChild(shape, stripes);
      }
      if (fake) rim.addChild(new Graphics().poly(line).stroke({ width: 10, color: FAKE_RED, join: 'round' }), regionTag('Fake', '', FAKE_RED, 50, 22));
      on.forEach((s, k) => rim.addChild(new Graphics().poly(line).stroke({ width: Math.max(2, 9 - k * 4), color: EYE_COLORS[s], join: 'round' })));
      on.forEach((s, k) => { const b = eyeIcon(s); b.position.set(84 - k * 30, 16); rim.addChild(b); });
      const to = this.views.get(round.table.clusterOf(p).id)!.pieces;
      to.addChild(rim);
      if (v.mark) to.addChild(v.mark);
      if (v.tag) to.addChild(v.tag); // the number stays on top
    });
  }
  /** Colour Eye: lights the places whose colours match the piece in hand. */
  private syncGuesses(): void {
    const g = this.guesses, h = this.held, { cols } = this.cut;
    if (!g) return;
    const at = this.guessFrom(h);
    if (at === this.guessing) return;
    this.guessing = at;
    g.clear();
    if (at < 0) return;
    const c = curio('colour-eye');
    for (const q of this.round.matches(at, valueOf(c, this.round.spec.polish?.[c.id]))) g.roundRect((q % cols) * CELL + 8, Math.floor(q / cols) * CELL + 8, CELL - 16, CELL - 16, 14);
    g.fill({ color: EYE_COLORS.colour, alpha: 0.34 }).stroke({ width: 6, color: EYE_COLORS.colour });
  }
  /** Help with look-alikes: their places outlined while one is held, and the right place glowing after a mix-up. */
  private syncTwins(): void {
    const g = this.twinMarks, r = this.round, h = this.held;
    if (!g) return;
    const glow = this.twinGlow && this.time < this.twinGlow.until ? this.twinGlow.p : -1;
    const p = r.help > 1 && h && h.cluster.members.length === 1 && !r.over ? h.cluster.members[0]! : -1;
    const key = `${p},${glow},${glow >= 0 ? Math.floor(this.time * 10) : 0}`;
    if (key === this.twinKey) return;
    this.twinKey = key;
    g.clear();
    const { cols } = this.cut, box = (q: number) => g.roundRect((q % cols) * CELL + 6, Math.floor(q / cols) * CELL + 6, CELL - 12, CELL - 12, 12);
    const list = p >= 0 ? r.twins(p) : [];
    if (list.length) { for (const q of list) box(q); g.stroke({ width: 5, color: 0xffffff, alpha: 0.75 }); }
    if (glow >= 0) { box(glow); g.fill({ color: 0xfff3c4, alpha: 0.3 + 0.2 * Math.sin(this.time * 10) }).stroke({ width: 7, color: 0xfff3c4, alpha: 0.95 }); }
  }
  /** The piece of a held cluster that lies under the pointer. */
  /** The piece Colour Eye looks at: the one in this pointer's hand; else at one screen the keyboard hand's, and for the Eyes the Hands'. */
  private guessFrom(h: Held | null): number {
    if (!this.lit.includes('colour')) return -1;
    if (h) return this.grabbed(h);
    const d = this.duo;
    if (!d || !(d.shared || this.round.spec.duo?.eyes === d.me)) return -1;
    for (const c of this.round.holding) { const o = d.hand(c); if (o && o.p !== d.me) return this.grabbed({ cluster: c, dx: o.dx, dy: o.dy }); }
    return -1;
  }
  private grabbed(h: { cluster: Cluster; dx: number; dy: number }): number {
    const { cols } = this.cut, far = (q: number) => Math.hypot(h.dx - (q % cols) - 0.5, h.dy - Math.floor(q / cols) - 0.5);
    return h.cluster.members.reduce((a, p) => (far(p) < far(a) ? p : a));
  }
  setEyes(list: Eye[]): void {
    this.lit = list;
    if (this.round && this.atlas) this.syncEyes();
  }

  // ---- input

  private toWorld(e: PointerEvent): { x: number; y: number } {
    const b = this.app.canvas.getBoundingClientRect(), s = this.world.scale.x; // ignores shake, so aim stays steady
    return { x: (e.clientX - b.left - this.origin.x) / s, y: (e.clientY - b.top - this.origin.y) / s };
  }

  private hit(x: number, y: number, reach = 0.62): Cluster | null {
    const order = this.looseLayer.children, cols = this.cut.cols;
    let best: Cluster | null = null, bestIndex = -1, near: Cluster | null = null, nearD = reach;
    for (const c of this.round.loose()) {
      const index = order.indexOf(this.views.get(c.id)!.root), px = x / CELL - c.x, py = y / CELL - c.y;
      for (const p of c.members) {
        const d = Math.hypot(px - (p % cols) - 0.5, py - Math.floor(p / cols) - 0.5);
        if (d < nearD) { nearD = d; near = c; }
        if (index > bestIndex && insidePolygon(this.cut.polygons[p]!, px, py)) { best = c; bestIndex = index; }
      }
    }
    return best ?? near; // a near miss still grabs, so fast play feels reliable
  }

  private down(e: PointerEvent): void {
    unlockAudio();
    if (!this.round || this.pointerId !== null || e.button !== 0 || this.blocked || this.round.over) return;
    const w = this.toWorld(e), cluster = this.hit(w.x, w.y, e.pointerType === 'touch' ? 0.8 : undefined), duo = this.duo;
    if (duo) {
      this.hand = w;
      if (!cluster || !this.round.mayGrab(duo.me, cluster)) { this.refused(cluster, w); return; }
    }
    if (!cluster) return;
    this.pointerId = e.pointerId;
    if (e.pointerId !== PAD_ID) this.app.canvas.setPointerCapture(e.pointerId);
    for (const p of cluster.members) { const v = this.pieces[p]!; v.ox = v.oy = v.wait = 0; }
    this.hand = w;
    if (!duo) this.round.holding.add(cluster);
    this.held = { cluster, dx: w.x / CELL - cluster.x, dy: w.y / CELL - cluster.y, fromX: cluster.x, fromY: cluster.y, rise: e.pointerType === 'touch' ? FINGER / this.cellPx : 0, risen: 0, downX: e.clientX, downY: e.clientY, at: performance.now() };
    this.looseLayer.addChild(this.views.get(cluster.id)!.root); // bring to front
    this.app.canvas.style.cursor = 'grabbing';
    sounds.pick();
    this.endPreview();
    if (duo) { duo.act(['g', duo.me, cluster.id, this.held.dx, this.held.dy]); return; }
    if (this.lit.length) {
      const g = this.grabbed(this.held);
      if ([g, ...cluster.members.filter((q) => q !== g)].some((q) => this.round.hold(q, 0, this.lit))) this.syncMarks();
    }
    this.onGrab();
  }

  /** Two players: a tap that takes nothing. The Eyes point with it; anyone else hears why not. */
  private refused(c: Cluster | null, w: { x: number; y: number }): void {
    const d = this.round.spec.duo, duo = this.duo!, me = duo.me, x = w.x / CELL, y = w.y / CELL;
    if (d?.eyes === me) { duo.act(['dab', me, x, y]); return; }
    if (!c || c.locked) return;
    const other = duo.hand(c);
    if (other) duo.say((duo.names[other.p] ?? 'The other hand') + ' has it', x, y);
    else if (d?.sorter !== undefined && d.sorter !== me) duo.say('Only pieces from the trays', x, y);
    else if (d?.sorter === me && c.members.some((p) => (this.round.resting.get(p) ?? -1) > this.round.elapsed)) duo.say('It rests a moment', x, y);
    else if (d?.reach) duo.say('Out of reach', x, y);
  }

  private moved(e: PointerEvent): void {
    if (!this.round || (this.pointerId !== null && e.pointerId !== this.pointerId)) return;
    const w = this.toWorld(e);
    this.hand = w;
    if (!this.held) {
      this.app.canvas.style.cursor = !this.blocked && this.hit(w.x, w.y) ? 'grab' : 'default';
      return;
    }
    const { cluster, dx, dy, rise, downX, downY } = this.held;
    // A finger hides what it holds, so the piece rises above it over the first stretch of a drag.
    this.held.risen = Math.max(this.held.risen, Math.min(1, Math.max(0, Math.hypot(e.clientX - downX, e.clientY - downY) - 6) / 34));
    const d = this.duo, pad = e.pointerId === PAD_ID; // a controller puts groups on whole places, so that it can aim
    let x = d ? this.round.reachX(d.me, cluster, w.x / CELL - dx) : w.x / CELL - dx, y = w.y / CELL - dy - rise * this.held.risen;
    if (pad) { x = Math.round(x); y = Math.round(y); }
    this.round.table.move(cluster, x, y);
    d?.act(['m', d.me, x, y]);
    this.place(cluster); // position is exact and immediate; only tilt, lift and shadow are sprung
  }

  private up(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    const held = this.held;
    if (this.duo) { // judged where the game is kept, the same on both tables
      const d = this.duo;
      this.letGo();
      if (!held) return;
      const tap = Math.hypot(e.clientX - held.downX, e.clientY - held.downY) < 8 && performance.now() - held.at < 320;
      if (tap && this.round.spec.duo?.warden === d.me) { d.act(['r', d.me]); d.act(['pin', d.me, held.cluster.id]); }
      else d.act(['d', d.me, held.cluster.x, held.cluster.y]);
      return;
    }
    this.release();
    if (!held || this.round.over || this.blocked) return;
    const { cluster, fromX, fromY } = held;
    this.apply(() => {
      const events = this.round.drop(cluster);
      if (events.some((x) => x.type === 'mistake' || x.type === 'back' || x.type === 'twin')) this.round.table.move(cluster, fromX, fromY); // bounces back
      if (!events.length || events[0]!.type === 'back' || events[0]!.type === 'twin') sounds.drop();
      return events;
    });
  }

  /** The system took the finger away: that was no move, so nothing is judged. */
  private drop(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    const held = this.held;
    this.release();
    if (held && !this.round.over && !this.duo) this.round.table.move(held.cluster, held.fromX, held.fromY);
  }

  /** Joins and drops may reach past the table edge; the whole cluster is brought back in. */
  private keepOnTable(c: Cluster): void {
    const { rows, cols } = this.cut, xs = c.members.map((p) => p % cols), ys = c.members.map((p) => Math.floor(p / cols));
    const fit = (v: number, a: number, b: number, lo: number, hi: number) => Math.max(lo + 0.12 - a, Math.min(hi - 1.12 - b, v));
    this.round.table.move(c, fit(c.x, Math.min(...xs), Math.max(...xs), -this.side, cols + this.side), fit(c.y, Math.min(...ys), Math.max(...ys), -this.top, rows + this.top));
  }

  // ---- frame

  private place(cluster: Cluster): void {
    const v = this.views.get(cluster.id)!, grip = this.grip(cluster), held = !!grip;
    // Scale and tilt about the pointer so the grabbed spot stays under it.
    const px = grip ? grip.dx * CELL : 0, py = grip ? grip.dy * CELL : 0;
    v.root.pivot.set(px, py);
    v.root.position.set(cluster.x * CELL + px, cluster.y * CELL + py);
    const depth = cluster.locked ? 1 : 4 + v.lift * 10;
    v.root.scale.set(1 + (held ? v.lift * 0.05 : 0));
    v.root.rotation = held ? v.tilt : 0;
    v.shadows.position.set(depth * 0.5, depth);
    for (const p of cluster.members) {
      const view = this.pieces[p]!, x = (p % this.cut.cols - PAD) * CELL + view.ox + view.jig, y = (Math.floor(p / this.cut.cols) - PAD) * CELL + view.oy;
      view.sprite.position.set(x, y);
      view.shadow.position.set(x, y);
      view.back?.position.set(view.ox + view.jig, view.oy);
      for (const s of [view.sprite, view.shadow, view.flash]) if (s.rotation !== (view.flip ? Math.PI : 0)) s.rotation = view.flip ? Math.PI : 0;
      if (view.flip) { const w = (1 + 2 * PAD) * CELL; view.sprite.position.set(x + w, y + w); view.shadow.position.set(x + w, y + w); }
      if (view.glide) {
        const g = view.glide, up = Math.sin(Math.PI * g.t) * GLIDE_LIFT, half = (PAD + 0.5) * CELL * up, seen = g.fades ? Math.min(1, g.t * 5) : 1;
        view.sprite.scale.set((CELL / this.atlas!.scale) * (1 + up));
        view.sprite.position.set(x - half, y - half);
        view.shadow.position.set(x + up * 60, y + up * 160);
        view.sprite.alpha = seen;
        view.shadow.alpha = 0.5 * seen;
      }
      view.flash.position.set(x + (view.flip ? (1 + 2 * PAD) * CELL : 0), y + (view.flip ? (1 + 2 * PAD) * CELL : 0));
      const cx = x + (PAD + 0.5) * CELL, cy = y + (PAD + 0.5) * CELL;
      view.mark?.position.set(cx, cy);
      view.tag?.position.set(cx - (view.mark ? 24 : 0), cy + (view.mark ? 26 : 0));
      view.tag?.scale.set(view.mark ? 0.8 : 1);
      view.rim?.position.set(x + PAD * CELL, y + PAD * CELL);
      view.handed?.position.set(x + PAD * CELL, y + PAD * CELL);
    }
  }

  /** The spot a hand holds a group by: this pointer's, or while two play, any hand's. */
  private grip(c: Cluster): { dx: number; dy: number } | null {
    return this.held?.cluster === c ? this.held : (this.duo?.hand(c) ?? null);
  }

  update(dt: number): void {
    if (this.ending) { this.endingFor += dt; if (this.hurried) dt *= 4; }
    this.time += dt;
    const due = this.timers.filter((t) => t.at <= this.time);
    this.timers = this.timers.filter((t) => t.at > this.time);
    for (const t of due) t.run();
    this.fx.update(dt);
    if (!this.round || !this.atlas) return;
    const z = this.finale?.zoom ?? 1, grow = (1 - z) * this.scale0 * CELL / 2; // the painting punches toward you from its middle
    if (z !== 1 || this.world.scale.x !== this.scale0) this.world.scale.set(this.scale0 * z);
    this.world.position.set(this.origin.x + this.fx.shakeX + grow * this.cut.cols, this.origin.y + this.fx.shakeY + grow * this.cut.rows);
    const decay = Math.exp(-dt * 16), ease = 1 - Math.exp(-dt * 26), pulse = this.fx.reduced ? 1 : 1 + Math.sin(this.time * 7) * 0.09;
    const boxed = new Set([...this.round.box, ...this.round.waiting]), r = this.round, rules = r.rules, quiet = r.settled || this.ending || r.over;
    const lamps = !!(rules.dark || rules.dusk), warn = (rules.thief || rules.shuffle) && r.running && r.frozen <= 0 && !quiet && r.mischief < 0.9 && !this.fx.reduced ? 1 - r.mischief / 0.9 : 0;
    this.weather(dt, quiet);
    if (this.veil) this.drift();
    const passed = r.spec.duo?.sorter !== undefined && r.passed.size > 0, fitter = PLAYER_COLOURS[1 - (r.spec.duo?.sorter ?? 0)] ?? GOLD;
    this.lights = this.lightSources();
    const d = r.spec.duo;
    if (this.duoMarks && (d?.turn || d?.shift) && this.duoLevel !== r.level) { this.duoMarks.destroy(); this.drawDuo(); } // the corners turn, or the line moves
    for (const c of this.round.table.clusters.values()) {
      const v = this.views.get(c.id);
      if (!v) continue;
      v.root.visible = !boxed.has(c.members[0]!);
      if (!v.root.visible) continue;
      const held = !!this.grip(c);
      v.lift += ((held ? 1 : 0) - v.lift) * ease;
      if (held) {
        const x = c.x * CELL, speed = (x - v.lastX) / Math.max(dt, 0.001);
        v.lastX = x;
        const target = this.fx.reduced ? 0 : Math.max(-0.12, Math.min(0.12, speed * 0.00008));
        v.tilt += (target - v.tilt) * ease;
      } else { v.tilt = 0; v.lastX = c.x * CELL; }
      for (const p of c.members) {
        const piece = this.pieces[p]!;
        if (piece.wait > 0) piece.wait -= dt;
        else if (piece.glide) this.glideOn(piece, dt);
        else {
          piece.ox = Math.abs(piece.ox) < 0.05 ? 0 : piece.ox * decay;
          piece.oy = Math.abs(piece.oy) < 0.05 ? 0 : piece.oy * decay;
        }
        piece.glow = Math.max(0, piece.glow - dt * 3.2);
        const filed = passed && !held && !c.locked ? r.passed.get(p) : undefined, handed = filed !== undefined && r.elapsed - filed <= RELAY_SECONDS ? filed : undefined;
        if (handed !== undefined) { // just filed: outlined in the fitter's colour, pulsing while it still adds flow
          if (!piece.handed) {
            const { cols: k } = this.cut, line = this.cut.polygons[p]!.flatMap(([x, y]) => [(x - (p % k)) * CELL, (y - Math.floor(p / k)) * CELL]);
            piece.handed = new Graphics().poly(line).fill({ color: fitter, alpha: 0.16 }).stroke({ width: 9, color: fitter, join: 'round' });
            v.pieces.addChild(piece.handed);
            if (piece.mark) v.pieces.addChild(piece.mark);
            if (piece.tag) v.pieces.addChild(piece.tag);
          }
          piece.handed.alpha = !this.fx.reduced ? 0.75 + Math.sin(this.time * 9) * 0.25 : 0.9;
        } else if (piece.handed) { piece.handed.destroy(); piece.handed = null; }
        if (!held && this.hint.includes(p)) {
          piece.glow = Math.max(piece.glow, this.fx.reduced ? 0.5 : 0.36 + Math.sin(this.time * 9) * 0.14);
          if (!this.fx.reduced && Math.abs(piece.oy) < 12) piece.oy = -Math.abs(Math.sin(this.time * 4.5)) * 11; // a hop shows on any painting
        }
        const loose = !c.locked && !held && !quiet && !piece.glide, { cols } = this.cut;
        if (lamps) {
          const want = loose ? this.lightAt((c.x + (p % cols) + 0.5) * CELL, (c.y + Math.floor(p / cols) + 0.5) * CELL) : 1;
          piece.lum += (want - piece.lum) * Math.min(1, dt * (want > piece.lum ? 14 : 5));
          const g = Math.round(piece.lum * 255), tint = (g << 16) | (g << 8) | g;
          if (piece.sprite.tint !== tint) piece.sprite.tint = tint;
          // An Eye's rim glimmers in the dark, so a lit piece can be found; its number reads only in the light.
          if (piece.rim) piece.rim.alpha = 0.3 + 0.7 * piece.lum;
          if (piece.tag) piece.tag.alpha = Math.max(0, Math.min(1, (piece.lum - 0.3) / 0.5));
        }
        if (piece.back) piece.back.visible = loose;
        piece.flip = !!rules.mirror && loose && touched(p, rules.strength);
        piece.jig = warn && loose && c.members.length === 1 ? Math.sin(this.time * 48 + p) * 7 * warn : 0;
        piece.flash.visible = piece.glow > 0;
        piece.flash.alpha = piece.glow;
        piece.mark?.scale.set(pulse);
      }
      this.place(c);
    }
    this.drawGhost();
    this.syncAhead();
    this.syncGuesses();
    this.syncTwins();
    this.clearView(ease);
    this.drawOverlay();
    if (this.round.settled && this.cover) this.cover.alpha = this.fx.reduced ? 0 : Math.max(0, this.cover.alpha - dt * 1.6); // the parts still to come open up
    if (this.round.settled && this.trays) this.trays.alpha = Math.max(0, this.trays.alpha - dt * 0.6);
    this.updateTrays(dt);
    if (this.varnish?.update(dt)) this.rest();
    if (this.finale?.update(dt)) { this.finale.destroy(); this.finale = null; }
    this.flyers = this.flyers.filter((f) => {
      f.t += dt;
      f.c.position.set(f.c.x + f.vx * dt, f.c.y + f.vy * dt);
      f.c.rotation += f.spin * dt;
      f.c.scale.set(f.c.scale.x * (1 + f.grow * dt));
      f.c.alpha = Math.min(1, 4 * (1 - f.t / f.life));
      if (f.flap) f.flap.scale.y = 0.55 + 0.45 * Math.sin(f.t * 12 + (f.phase ?? 0));
      if (f.t < f.life) return true;
      f.c.destroy({ children: true });
      return false;
    });
    if (this.finished && this.revealing) this.finished.alpha = Math.min(1, this.finished.alpha + dt * 3);
    else if (this.finished && !this.preview) this.finished.alpha = Math.max(0, this.finished.alpha - dt * 5);
  }

  /** While a piece is held: what placing it now would score, by the piece (not at its home, which would tell where it goes), and what joining pays, on each loose piece it would join. */
  private syncAhead(): void {
    const held = this.held, r = this.round;
    if (!held || r.over || r.settled || this.blocked || this.ending) {
      if (this.ahead) { this.ahead.destroy({ children: true }); this.ahead = null; this.aheadKey = ''; }
      this.forecast = null;
      return;
    }
    const { cluster } = held, { cols } = this.cut;
    if (!this.ahead) { this.ahead = new Container(); this.world.addChild(this.ahead); this.aheadAt = 0; }
    if (this.time >= this.aheadAt) { // the speed bonus drains, so the number is worked out again a few times a second
      this.aheadAt = this.time + 0.12;
      this.forecast = !this.duo ? r.forecast(cluster) : r.passes(this.duo.me) ? null : r.forecast(cluster, this.duo.me);
      const partners = r.partners(cluster), pay = r.joinPay, key = `${this.forecast?.gained}:${pay}:${partners.map((c) => c.id).join()}`;
      if (key !== this.aheadKey) {
        this.aheadKey = key;
        for (const c of this.ahead.removeChildren()) c.destroy({ children: true });
        const own = regionTag(this.forecast ? `+${this.forecast.gained.toLocaleString('en-US')}` : '', this.forecast ? 'if placed now' : '', GOLD);
        own.label = 'own';
        own.visible = !!this.forecast;
        this.ahead.addChild(own);
        for (const o of partners) {
          const tag = regionTag(`+${pay} paint`, '', 0x7fd1ff);
          tag.label = `join:${o.id}`;
          this.ahead.addChild(tag);
        }
      }
    }
    // The labels follow what they are about.
    for (const tag of this.ahead.children) {
      const c = tag.label === 'own' ? cluster : r.table.clusters.get(+tag.label.slice(5));
      if (!c) { tag.visible = false; continue; }
      const top = Math.min(...c.members.map((p) => Math.floor(p / cols))), xs = c.members.filter((p) => Math.floor(p / cols) === top).map((p) => p % cols);
      const x = (Math.min(...xs) + Math.max(...xs)) / 2 + 0.5, lift = tag.label === 'own' ? held.rise * held.risen : 0;
      tag.position.set((c.x + x) * CELL, (c.y + top - lift - 0.15) * CELL - 40);
    }
  }

  /** While a piece is held, marks and effects fade, so that the picture can be seen. What tells where the held piece goes stays. */
  private clearView(ease: number): void {
    const to = this.held ? 1 : 0;
    this.dim = Math.abs(to - this.dim) < 0.01 ? to : this.dim + (to - this.dim) * ease * 0.6;
    const faded = 1 - this.dim * (1 - DIM), members = this.held?.cluster.members ?? [];
    this.fx.fade(faded);
    if (this.places) this.places.alpha = faded;
    this.syncStir();
    this.syncCrowd();
    if (this.regions) { // shown only while a piece is held, and faintly: the name only on the parts the held piece touches
      this.regions.alpha = this.dim * REGION_ALPHA;
      this.regions.visible = this.dim > 0.01;
      if (this.regions.visible) for (const part of this.regions.children) {
        const cells = this.partCells.get(part) ?? new Set<number>(), mine = members.some((p) => cells.has(p) && !this.round.table.clusterOf(p).locked);
        const tag = part.children[2];
        if (tag) tag.alpha = mine ? 1 : 0.25;
      }
    }
    const own = new Set(members.map((p) => String(this.round.numbers.get(p) ?? '')));
    for (const tag of this.numbers?.children ?? []) tag.alpha = 0.92 * (own.has(tag.label) ? 1 : faded);
    const held = new Set(members);
    this.pieces.forEach((v, p) => {
      if (v.mark) v.mark.alpha = faded;
      if (v.rim) v.rim.alpha = faded;
      if (v.tag) v.tag.alpha = held.has(p) ? 1 : faded;
    });
  }

  private glideOn(v: PieceView, dt: number): void {
    const g = v.glide!;
    g.t = Math.min(1, g.t + dt / g.seconds);
    const k = g.t < 0.5 ? 4 * g.t ** 3 : 1 - (2 - 2 * g.t) ** 3 / 2, arc = Math.sin(Math.PI * k) * g.bend;
    v.ox = g.x * (1 - k) - g.y * arc;
    v.oy = g.y * (1 - k) + g.x * arc;
    if (g.t < 1) return;
    v.ox = v.oy = 0;
    v.glide = null;
    v.sprite.scale.set(CELL / this.atlas!.scale);
    v.sprite.alpha = 1;
    v.shadow.alpha = 0.5;
    g.landed();
  }

  private clear(): void {
    this.letGo();
    this.overlay.clear();
    for (const t of this.tags.values()) t.visible = false;
    this.duoMarks?.destroy();
    this.duoMarks = null;
    this.varnish?.mesh.destroy({ children: true });
    this.varnish = this.unveiled = this.heart = this.flourish = this.flourished = null;
    this.finale?.destroy();
    this.finale = null;
    this.ending = this.hurried = false;
    this.endingFor = this.gliding = 0;
    this.timers = [];
    this.hint = [];
    this.ghost?.destroy();
    this.ghost = null;
    this.ghostKey = '';
    this.revealing = false;
    this.finished?.destroy({ children: true });
    this.finished = null;
    this.veil = null;
    for (const v of this.views.values()) v.root.destroy({ children: true });
    this.views.clear();
    this.pieces = [];
    this.patches?.destroy();
    this.patches = this.cover = this.places = this.numbers = this.guesses = this.twinMarks = null;
    this.numbersKey = this.twinKey = '';
    this.twinGlow = null;
    this.guessing = -1;
    this.dim = 0;
    this.level = this.patchCount = -1;
    this.boardLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    for (const t of this.textures) t.destroy(true);
    this.textures = [];
    this.atlas?.destroy();
    this.atlas = null;
    this.binView = null;
    this.ahead?.destroy({ children: true });
    this.ahead = this.forecast = null;
    this.aheadKey = '';
    this.regions?.destroy({ children: true });
    this.regions = null;
    this.regionsKey = '';
    this.stirView?.destroy({ children: true });
    this.stirView = null;
    this.crowdView?.destroy({ children: true });
    this.crowdView = null;
    this.stirShown = { at: null, left: 0, tall: false };
    this.spotGlow?.destroy();
    this.bolt?.destroy();
    this.spotGlow = this.bolt = null;
    for (const f of this.flyers) f.c.destroy({ children: true });
    this.flyers = [];
  }

  // ---- two players

  /** Where light comes from: the pointer, or while two play, both hands, or only the Eyes'. */
  private lightSources(): ({ x: number; y: number } | null)[] {
    const d = this.duo;
    if (!d) return [this.hand];
    const at = (p: number) => { if (p === d.me) return this.hand; const c = this.cursors.get(p); return c ? { x: c.x * CELL, y: c.y * CELL } : null; };
    const eyes = this.round.spec.duo?.eyes;
    return eyes !== undefined ? [at(eyes)] : [at(0), at(1)];
  }

  /** Two players, in colour: owned corners, each side under Reach, or the whole canvas in the colour of whoever places on it. */
  private drawDuo(): void {
    const d = this.round.spec.duo;
    if (!d) return;
    const g = (this.duoMarks = new Graphics()), { rows, cols } = this.cut, r = this.round, layout = r.layout;
    const placer = d.sorter ?? d.eyes ?? d.warden, half = r.reachMid;
    this.duoLevel = r.level;
    // Whose each cell is: owned corners first, then the side under Reach, then the one who places.
    const whose = (p: number): number | undefined => d.owner ? r.ownerAt(p) : d.reach ? ((p % cols) + 0.5 < half ? (d.left ?? 0) : (p % cols) + 0.5 > half ? 1 - (d.left ?? 0) : undefined) : placer === undefined ? undefined : 1 - placer;
    const inward = [[0, 1], [-1, 0], [0, -1], [1, 0]] as const, inset = 7, dashed = marksOn();
    for (const who of [0, 1]) {
      let any = false;
      for (const p of layout.cells) {
        if (whose(p) !== who) continue;
        any = true;
        const r = Math.floor(p / cols), c = p % cols, next = [p - cols, p + 1, p + cols, p - 1];
        EDGES.forEach(([x1, y1, x2, y2], i) => {
          const q = next[i]!, out = (i === 1 && c === cols - 1) || (i === 3 && c === 0) || !layout.has(q);
          if (!out && whose(q) === who) return;
          const [nx, ny] = inward[i]!, ax = (c + x1) * CELL + nx * inset, ay = (r + y1) * CELL + ny * inset, bx = (c + x2) * CELL + nx * inset, by = (r + y2) * CELL + ny * inset;
          if (who === 0 || !dashed) { g.moveTo(ax, ay).lineTo(bx, by); return; }
          for (let t = 0; t < 1; t += 0.4) g.moveTo(ax + (bx - ax) * t, ay + (by - ay) * t).lineTo(ax + (bx - ax) * Math.min(1, t + 0.22), ay + (by - ay) * Math.min(1, t + 0.22)); // Colour marks: the second player's side in dashes
        });
      }
      if (any) g.stroke({ width: 7, color: PLAYER_COLOURS[who] ?? GOLD, alpha: 0.8, cap: 'round' });
    }
    if (d.reach) {
      const x = half * CELL;
      for (let y = -2 * CELL; y < (rows + 2) * CELL; y += 44) g.moveTo(x, y).lineTo(x, y + 24);
      g.stroke({ width: 5, color: 0xffffff, alpha: 0.45 });
    }
    this.world.addChildAt(g, this.world.getChildIndex(this.looseLayer));
  }

  /** Drawn each frame: the varnish line, the warden's pins, and the other hands with their names. */
  private drawOverlay(): void {
    const g = this.overlay, r = this.round, { rows, cols } = this.cut;
    g.clear();
    if (r.sweep !== null && r.sweep >= 0 && !r.over && !r.settled && !this.ending) {
      const x = r.sweep * CELL;
      g.rect(x - 14, -10, 28, rows * CELL + 20).fill({ color: 0xffd36b, alpha: 0.16 });
      g.moveTo(x, -10).lineTo(x, rows * CELL + 10).stroke({ width: 6, color: 0xffd36b, alpha: 0.9 });
      if (r.sweepBack !== null) {
        const x2 = r.sweepBack * CELL;
        g.rect(x2 - 14, -10, 28, rows * CELL + 20).fill({ color: 0xffd36b, alpha: 0.16 });
        g.moveTo(x2, -10).lineTo(x2, rows * CELL + 10).stroke({ width: 6, color: 0xffd36b, alpha: 0.9 });
      }
    }
    const warden = r.spec.duo?.warden;
    if (warden !== undefined) for (const p of r.pins) {
      const c = r.table.clusterOf(p);
      if (c.locked || r.hidden(p)) continue;
      const x = (c.x + (p % cols) + 0.5) * CELL, y = (c.y + Math.floor(p / cols) + 0.3) * CELL;
      g.moveTo(x, y).lineTo(x, y + 30).stroke({ width: 6, color: 0x14101f });
      g.circle(x, y, 15).fill(PLAYER_COLOURS[warden] ?? GOLD).stroke({ width: 4, color: 0x14101f });
    }
    for (const [p, at] of this.cursors) {
      const x = at.x * CELL, y = at.y * CELL, color = PLAYER_COLOURS[p] ?? GOLD, name = this.duo?.names[p] ?? '';
      g.circle(x, y, 22).stroke({ width: 9, color: 0x14101f, alpha: 0.55 });
      g.circle(x, y, 22).stroke({ width: 5, color });
      let tag = this.tags.get(p);
      if (tag && tag.label !== name) { tag.destroy({ children: true }); tag = undefined; }
      if (!tag) { tag = regionTag(name, '', color); tag.label = name; this.hands.addChild(tag); this.tags.set(p, tag); }
      tag.position.set(x, y + 54);
    }
    for (const [p, tag] of this.tags) tag.visible = this.cursors.has(p);
  }

  // ---- bosses

  /** How lit a loose piece is at this spot, by the boss's darkness and the lights against it. */
  private lightAt(x: number, y: number): number {
    const rules = this.round.rules, near = (at: { x: number; y: number } | null, radius: number) => {
      if (!at) return 0;
      const t = Math.max(0, Math.min(1, (1 - Math.hypot(x - at.x, y - at.y) / (radius * CELL)) * 1.8));
      return t * t * (3 - 2 * t);
    };
    const hands = (radius: number) => this.lights.reduce((m, at) => Math.max(m, near(at, radius)), 0);
    // A gentle dark is dimmer than lit, never black, and the hand lights further.
    let b = 1;
    const s = rules.strength ?? 1, floor = (full: number) => 1 - (1 - full) * s, wide = 2 - s;
    if (rules.dark) b = Math.max(floor(rules.dark === 'storm' ? 0.06 : 0.09), hands((rules.dark === 'spot' ? 1.2 : 1.8) * wide), rules.dark === 'spot' ? near(this.spot, 2.1 * wide) : 0, rules.dark === 'storm' ? this.flashLevel : 0);
    if (rules.dusk) b = Math.min(b, Math.max(this.duskLevel, hands(1.3)));
    return b;
  }
  /** London Fog: the fog comes over the grey picture for the second half of each turn, fading in and out, and clears again. */
  private drift(): void {
    const v = this.veil!, t = this.time % v.period, start = v.period * 0.5, fade = Math.min(1.2, v.period * 0.12);
    const raw = t < start ? 0 : t < start + fade ? (t - start) / fade : t < v.period - fade ? 1 : (v.period - t) / fade, f = raw * raw * (3 - 2 * raw);
    v.clear.alpha = v.alpha * (1 - f);
    v.fogged.alpha = v.alpha * f;
  }
  /** Lightning lights everything for a moment, flickering. */  private get flashLevel(): number {
    const t = this.time - this.struck;
    return t < 0.07 ? 1 : t < 0.15 ? 0.3 : t < 0.24 ? 0.95 : Math.max(0, 0.95 - (t - 0.24) * 1.5);
  }
  /** The light left as the clock runs down: full until 70% of the level's time is gone, then fading. */
  private get duskLevel(): number {
    const r = this.round, level = r.spec.levels?.[r.level], total = (level ? level.time : r.spec.time) + r.mods.time;
    if (!r.running || !total) return 1;
    const t = r.clock / total;
    const end = 1 - 0.92 * (r.rules.strength ?? 1); // a gentle dusk fades less
    return t >= 0.7 ? 1 : end + (1 - end) * (t / 0.7) ** 1.3;
  }
  /** Moves the spotlight and brings the lightning. */
  private weather(dt: number, quiet: boolean): void {
    const r = this.round;
    if (this.spotGlow) {
      const s = this.spot;
      if (this.time >= s.next) {
        const list = r.loose().filter((c) => c !== this.held?.cluster), c = list[Math.floor(Math.random() * list.length)], { cols } = this.cut;
        if (c) { const p = c.members[0]!; s.tx = (c.x + (p % cols) + 0.5) * CELL; s.ty = (c.y + Math.floor(p / cols) + 0.5) * CELL; }
        s.next = this.time + 2.2;
      }
      const k = 1 - Math.exp(-dt * 2.4);
      s.x += (s.tx - s.x) * k;
      s.y += (s.ty - s.y) * k;
      this.spotGlow.position.set(s.x, s.y);
      this.spotGlow.visible = !quiet;
    }
    if (this.bolt) {
      if (!quiet && r.running && r.frozen <= 0) this.nextStrike -= dt;
      if (this.nextStrike <= 0) {
        this.struck = this.time;
        this.nextStrike = 3.2 + Math.random() * 2.6;
        this.after(0.25 + Math.random() * 0.3, () => sounds.thunder());
      }
      this.bolt.alpha = quiet ? 0 : this.flashLevel * 0.28;
    }
  }
  /** The back of a piece lying face down: card red with a cream border. */
  private cardBack(p: number): Graphics {
    const poly = this.cut.polygons[p]!.flatMap(([x, y]) => [x * CELL, y * CELL]), { cols } = this.cut, cx = (p % cols + 0.5) * CELL, cy = (Math.floor(p / cols) + 0.5) * CELL;
    return new Graphics().poly(poly).fill(0x7b2230).stroke({ width: 6, color: 0xead9b0, alignment: 1 })
      .poly([cx, cy - 22, cx + 16, cy, cx, cy + 22, cx - 16, cy]).fill(0xead9b0).circle(cx, cy, 34).stroke({ width: 3, color: 0xead9b0, alpha: 0.6 });
  }
  /** The crows come: a flock crosses the table over the canvas, and hides part of it as it passes. It is over the middle as they strike. */
  private flock(lead: number): void {
    sounds.caw();
    if (this.fx.reduced) return;
    const { rows, cols } = this.cut, dir = Math.random() < 0.5 ? 1 : -1, span = (cols + this.side * 2 + 4) * CELL, T = lead * 2 + 0.4, vx = (dir * span) / T;
    const from = dir > 0 ? -(this.side + 2) * CELL : (cols + this.side + 2) * CELL, band = (0.2 + Math.random() * 0.6) * rows * CELL, ink = 0x15121a;
    for (let k = 0; k < 6; k++) {
      const rank = Math.ceil(k / 2), up = k % 2 ? -1 : 1, back = rank * 0.8 * CELL;
      const c = new Container(), body = new Container(), wings = new Graphics();
      wings.poly([-1, 0, -0.5, -0.62, 0, -0.1, 0.5, -0.62, 1, 0, 0.5, -0.3, 0, 0.12, -0.5, -0.3].map((v) => v * 88)).fill(ink);
      body.addChild(wings, new Graphics().ellipse(0, 0, 26, 15).fill(ink).circle(30, -4, 12).fill(ink).poly([40, -7, 56, -2, 40, 2]).fill(0x3a3040));
      body.scale.x = dir;
      c.addChild(body);
      c.position.set(from - dir * back, band + up * rank * 0.65 * CELL + (Math.random() - 0.5) * 24);
      this.world.addChild(c);
      this.flyers.push({ c, t: 0, life: (span + back) / Math.abs(vx), vx, vy: 0, spin: 0, grow: 0, flap: wings, phase: k * 1.3 });
    }
  }
  /** The wind comes: lines blow across the table before it strikes. */
  private windLines(lead: number): void {
    if (this.fx.reduced) return;
    const { rows, cols } = this.cut, span = (cols + this.side * 2 + 4) * CELL;
    for (let k = 0; k < 11; k++) {
      const w = 140 + Math.random() * 140, g = new Graphics().moveTo(0, 0).quadraticCurveTo(w / 2, -18, w, 0).quadraticCurveTo(w + 22, 8, w + 8, 20).stroke({ width: 6, color: 0xffffff, alpha: 0.85, cap: 'round' });
      const life = lead * (0.7 + Math.random() * 0.5);
      g.position.set(-(this.side + 2) * CELL - Math.random() * 200, (-this.top + Math.random() * (rows + this.top * 2)) * CELL);
      this.world.addChild(g);
      this.flyers.push({ c: g, t: 0, life, vx: span / life, vy: 0, spin: 0, grow: 0 });
    }
  }
  /** Shows what a boss did to the loose pieces. Called with the events of each tick. */
  react(events: GameEvent[]): void {
    if (!this.atlas) return;
    const { rows, cols } = this.cut, by = this.round.carrier, reduced = this.fx.reduced;
    for (const e of events) {
      if (e.type === 'omen') {
        if (e.by === 'crow') this.flock(e.seconds); else this.windLines(e.seconds);
      } else if (e.type === 'blown') { // knocked from the hand: it glides from there to where it landed
        const c = this.round.table.clusterOf(e.pieces[0]!);
        this.lose(c);
        for (const p of e.pieces) { const v = this.pieces[p]!; v.ox += (e.x - c.x) * CELL; v.oy += (e.y - c.y) * CELL; v.wait = 0; }
      } else if (e.type === 'loosened') { // each piece leaves its place on the canvas and glides to the side
        for (const p of e.pieces) { const c = this.round.table.clusterOf(p), v = this.pieces[p]!; this.attach(c, p); v.ox = reduced ? 0 : -c.x * CELL; v.oy = reduced ? 0 : -c.y * CELL; v.wait = 0; }
      } else if (e.type === 'taken') {
        if (e.held) this.lose(this.round.table.clusterOf(e.piece));
        const v = this.pieces[e.piece]!, x = (e.x + (e.piece % cols) + 0.5) * CELL, y = (e.y + Math.floor(e.piece / cols) + 0.5) * CELL;
        const c = new Container(), s = new Sprite(v.sprite.texture);
        s.scale.copyFrom(v.sprite.scale);
        s.position.set(-(PAD + 0.5) * CELL, -(PAD + 0.5) * CELL);
        s.tint = v.sprite.tint;
        c.addChild(s);
        if (by === 'crow') c.addChild(new Graphics().moveTo(-70, -66).quadraticCurveTo(-35, -110, 0, -70).quadraticCurveTo(35, -110, 70, -66).stroke({ width: 12, color: 0x15121a, cap: 'round' }).ellipse(0, -66, 16, 9).fill(0x15121a));
        if (by === 'wind') for (const k of [-1, 0, 1]) c.addChild(new Graphics().moveTo(-120, k * 34).quadraticCurveTo(-60, k * 34 - 18, 0, k * 34).stroke({ width: 6, color: 0xffffff, alpha: 0.75, cap: 'round' }));
        c.position.set(x, y);
        this.world.addChild(c);
        const side = x < (cols / 2) * CELL ? -1 : 1;
        if (by === 'hand') { this.fx.splash(x, y, 0xead9b0, 14, 0.6); this.flyers.push({ c, t: 0, life: 0.35, vx: 0, vy: 0, spin: 0, grow: -2.2 }); sounds.snatch(); }
        else this.flyers.push({ c, t: 0, life: reduced ? 0.3 : 0.9, vx: side * (by === 'wind' ? 900 : 380), vy: by === 'wind' ? -120 : -760, spin: side * (by === 'wind' ? 5 : 1.5), grow: -0.4 });
        if (by === 'crow') sounds.caw(); else if (by === 'wind') sounds.gust();
        for (const p of e.dealt) { const d = this.pieces[p]!; d.ox = d.oy = 0; }
        this.pourIn(e.dealt, 0.25);
      } else if (e.type === 'stirred') {
        e.moves.forEach((m, i) => {
          const c = this.round.table.clusterOf(m.piece), v = this.pieces[m.piece]!;
          v.ox += (m.x - c.x) * CELL;
          v.oy += (m.y - c.y) * CELL;
          v.wait = reduced ? 0 : by === 'wave' ? 0.02 * i : 0.04 * i;
          if (by === 'dance' && !reduced) this.fx.splash((c.x + (m.piece % cols) + 0.5) * CELL, (c.y + Math.floor(m.piece / cols) + 0.5) * CELL, 0xffb3d1, 6, 0.5);
        });
        if (reduced) { /* no sweep */ }
        else if (by === 'wave') {
          const g = new Graphics().rect(-CELL, -(this.top + 1) * CELL, CELL * 1.6, (rows + this.top * 2 + 2) * CELL).fill({ color: 0x3f8cff, alpha: 0.35 }).rect(CELL * 0.4, -(this.top + 1) * CELL, CELL * 0.25, (rows + this.top * 2 + 2) * CELL).fill({ color: 0xffffff, alpha: 0.5 });
          g.position.set(-(this.side + 1) * CELL, 0);
          this.world.addChild(g);
          this.flyers.push({ c: g, t: 0, life: 0.55, vx: ((cols + this.side * 2 + 2) * CELL) / 0.55, vy: 0, spin: 0, grow: 0 });
        } else if (by === 'wind') {
          for (let k = 0; k < 7; k++) {
            const g = new Graphics().moveTo(0, 0).quadraticCurveTo(110, -26, 220, 0).stroke({ width: 7, color: 0xffffff, alpha: 0.6, cap: 'round' });
            g.position.set(-(this.side + 2) * CELL - Math.random() * 300, (-this.top + Math.random() * (rows + this.top * 2)) * CELL);
            this.world.addChild(g);
            this.flyers.push({ c: g, t: 0, life: 0.6, vx: ((cols + this.side * 2 + 4) * CELL) / 0.6, vy: 0, spin: 0, grow: 0 });
          }
        }
        if (by === 'wave') sounds.wave(); else if (by === 'wind') sounds.gust(); else sounds.twirl();
      }
    }
    this.regroup();
  }

  /** Groups the clock changed (a piece painted in, pieces come loose): each piece goes to its group's view, and views of groups gone are cleared. */
  private regroup(): void {
    const t = this.round.table;
    this.pieces.forEach((v, p) => { const c = t.clusterOf(p); if (v.sprite.parent !== this.views.get(c.id)?.pieces) this.attach(c, p); });
    for (const [id, w] of this.views) if (!t.clusters.has(id)) { w.root.destroy({ children: true }); this.views.delete(id); }
    for (const c of t.clusters.values()) { const root = this.views.get(c.id)?.root; if (root && c.locked && root.parent !== this.lockedLayer) this.lockedLayer.addChild(root); else if (root && !c.locked && root.parent === this.lockedLayer) this.looseLayer.addChild(root); }
  }
}

/** A soft round light. */
let glow: Texture | null = null;
function glowTexture(): Texture {
  if (glow) return glow;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,240,200,1)');
  r.addColorStop(0.5, 'rgba(255,230,180,0.45)');
  r.addColorStop(1, 'rgba(255,220,160,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return (glow = Texture.from(c));
}

/** A numbered dot for Paint by Numbers. */
function makeTag(n: number): Container {
  const tag = new Container({ label: String(n) }), text = new Text({ text: String(n), style: { fontFamily: 'Arial, sans-serif', fontSize: 34, fontWeight: '900', fill: 0x15102b }, resolution: 2 });
  text.anchor.set(0.5);
  tag.addChild(new Graphics().circle(0, 0, 27).fill(0xfff8e6).stroke({ width: 5, color: 0x15102b }), text);
  return tag;
}

/** A dark label with a coloured edge: a name, and what it does below. */
function regionTag(name: string, text: string, color: number, x = 0, y = 0): Container {
  const tag = new Container(), style = { fontFamily: 'Arial, sans-serif', fill: 0xffffff, align: 'center' as const, wordWrap: true, wordWrapWidth: 200 };
  const a = new Text({ text: name, style: { ...style, fontSize: 20, fontWeight: '900' }, resolution: 2 }), b = text ? new Text({ text, style: { ...style, fontSize: 16, fontWeight: '600' }, resolution: 2 }) : null;
  a.anchor.set(0.5, 0);
  b?.anchor.set(0.5, 0);
  const w = Math.max(a.width, b?.width ?? 0) + 20, h = a.height + (b ? b.height + 2 : 0) + 10;
  a.position.set(0, -h / 2 + 5);
  b?.position.set(0, -h / 2 + 7 + a.height);
  tag.addChild(new Graphics().roundRect(-w / 2, -h / 2, w, h, 10).fill({ color: 0x15102b, alpha: 0.82 }).stroke({ width: 3, color }), a, ...(b ? [b] : []));
  tag.position.set(x, y);
  return tag;
}

const eyeIcon = (s: Eye): Graphics => eyeGlyph(new Graphics(), s);
/** An Eye's sign drawn into `g`, centred at x, y, at scale k. */
function eyeGlyph(g: Graphics, s: Eye, x = 0, y = 0, k = 1): Graphics {
  const pts = (a: number[]) => a.map((v, i) => (i % 2 ? y : x) + v * k);
  g.circle(x, y, 15 * k).fill(EYE_COLORS[s]).stroke({ width: 3 * k, color: 0x15102b });
  if (s === 'edge') return g.poly(pts([-8, -8, 9, -8, 9, -2, -2, -2, -2, 9, -8, 9])).fill(0x15102b);
  if (s === 'tree') return g.poly(pts([0, -10, 9, 4, -9, 4])).fill(0x15102b).rect(x - 2 * k, y + 4 * k, 4 * k, 6 * k).fill(0x15102b);
  return g.circle(x - 5 * k, y - 4 * k, 2.4 * k).circle(x + 5 * k, y - 4 * k, 2.4 * k).fill(0x15102b).moveTo(x - 7 * k, y + 3 * k).quadraticCurveTo(x, y + 11 * k, x + 7 * k, y + 3 * k).stroke({ width: 3 * k, color: 0x15102b });
}

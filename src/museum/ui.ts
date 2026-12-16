// The game opens on the home menu (home.ts): the campaign, the other ways to play, and the way into the museum.
// The museum is a tall limestone building seen with its front cut away, a room to a storey,
// that grows upward as collections are won and rooms are built. Inside a room, the stairs go up and down a storey,
// and Menu (or the front door, or Escape) goes back out to the home menu.
// Every way to play is also a thing in it: the easel holds the campaign, the sketching stand Arcade, the calendar the daily
// challenge, the workbench Custom, the stool the tutorial; the front door is the way out to the menu.
// The bench in the cellar opens Restoration; a hung painting shows its label; the catalogue desk opens the gallery card;
// the mailbox holds the patron's letters; the collections board shows how each collection is going.
// After a campaign, the sign on the door turns from Closed to Open for an hour: visitors walk in, and a click helps them.
// The rooms are painted with the game's brush once, onto a canvas each, and the things are buttons laid over them.
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-700.css';
import '@fontsource/cormorant-garamond/latin-700-italic.css';
import '@fontsource/eb-garamond/latin-400.css';
import type { Art } from '../core/campaign';
import { COLLECTIONS } from '../core/collections';
import { sounds, unlockAudio } from '../audio/sounds';
import { quality } from '../view/quality';
import { paintSharp } from '../view/looks';
import { answer, audience, closeNow, crowd, guide, over, startHour, straighten, stroll, strollers, talked, tickHour, type Guest, type Hour, type Tally, type Visitor } from './visitors';
import type { TalkResult } from './talk';
import { buildWorld, COSTS, isUpgradable, levelVisitors, RW, type Building, type Upgradable, type Mode, type Plan, type Room, type Thing, type World } from './world';
import { fitHeroArt, homeHtml, homeIcon } from './home';
import { EASEL, EAVE, FRIEZE, FRONT, lens, paintGrounds, paintRoof, paintStorey, paintVisitor, PEAK, PIL, ROOF, SLAB, storeySize, type StoreyKind } from './paint';

export interface MuseumHost {
  art: readonly Art[];
  base: string;
  hung: () => Record<string, 'gold' | 'patched'>;
  /** Restoration steps ready. */
  ready: () => number;
  /** Opens Restoration over the museum; back comes here again. */
  restore: (back: () => void) => void;
  /** Shows a hung painting's label over the museum. */
  label: (id: string, back: () => void) => void;
  /** The collections won. */
  won: () => readonly string[];
  /** Shows a collection room's plaque over the museum. */
  plaque: (id: string, back: () => void) => void;
  /** Shows the collections board over the museum: how each collection is going. */
  board: (back: () => void) => void;
  /** Opens the gallery card over the museum. */
  catalogue: (back: () => void) => void;
  /** Letters still sealed, and letters waiting for an answer. */
  mail: () => { sealed: number; waiting: number };
  /** Opens the letters over the museum. */
  letters: (back: () => void) => void;
  /** The great hall's wall: a painting id or null for each place. */
  salon: () => readonly (string | null)[];
  /** Chooses the painting for a place on the wall, over the museum. */
  hang: (slot: number, back: () => void) => void;
  /** The doors can open for an hour now. */
  doors: () => boolean;
  /** What the donation box holds. */
  box: () => number;
  /** The rooms built with donations. */
  built: () => ReadonlySet<Building>;
  /** Builds a room with donations; false if the box holds too little. */
  build: (room: Building) => boolean;
  /** How far each room is done up. */
  levels: () => Partial<Record<Upgradable, number>>;
  /** The decor bought, by id. */
  decor: () => ReadonlySet<string>;
  /** Henry's crate in the attic has been opened. */
  crateOpen: () => boolean;
  /** Opens Henry's crate, over the museum. */
  openCrate: (back: () => void) => void;
  /** A room's swatch card, over the museum: its level and its decor, bought with donations. */
  furnish: (room: Upgradable, back: () => void) => void;
  /** Who comes to the next opening hour besides the visitors, and Henry's painting if it hangs. */
  guests: () => { guests: Guest[]; henry: string | null };
  /** Paintings fully restored: visitors like them a little more. */
  restored: () => ReadonlySet<string>;
  /** "Who painted this?" about a painting, over the museum; back says if the answer was right, or null if left unanswered. */
  ask: (art: string, back: (right: boolean | null) => void) => void;
  /** The gallery talk at the lectern, for these listeners; open during the opening hour. back has how it went, or null if stopped. */
  talk: (listeners: readonly { kind: Visitor['kind']; look: number }[], open: boolean, back: (r: TalkResult | null) => void) => void;
  /** The opening hour is over: keep what was given, and show it, over the museum, if back is given. */
  hourOver: (tally: Tally, back: (() => void) | null) => void;
  /** Starts a way to play, or opens another place the menu used to hold. The museum closes first. */
  play: (mode: Mode) => void;
  /** The short words under a way to play, such as today's best for the daily challenge. */
  note: (mode: Mode) => string;
  /** Opens the guide over the museum. */
  guide: () => void;
  /** Opens the settings. */
  prefs: () => void;
}

/** The ids the ways to play answer to, as the menu's buttons did. */
const DOM_ID: Partial<Record<string, string>> = { desk: 'hall' };
/** Ways to play the home menu holds: their things in the rooms still start them, but the id is the menu's. */
const ON_HOME = new Set<string>(['campaign', 'daily', 'arcade', 'duo']);

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** The collections, for what visitors come looking for. */
const THEMES = COLLECTIONS.filter((c) => c.tag).map((c) => ({ name: c.name, tag: c.tag!, artist: c.kind === 'Artist' }));
const calmNow = () => document.body.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
/** The pediment and frieze over the top storey, in units. */
const TOP = PEAK + ROOF + FRIEZE;
/** Earth between the ground and the cellar's ceiling, and under its floor. */
const EARTH = 6, UNDER = 14;
/** How far the grounds reach either side of the building. */
const GX = 320;
/** A visitor's height, and how far into the room they walk. */
const TALL = 34, WALK_Z = 0.5;
/** Colours for the grounds before a look is worn. */
const MEADOW = ['#2f4a3a', '#5d7a4a', '#7d9a5a', '#a8b878', '#c9c08a', '#6e8a4a'];
const coarse = () => matchMedia('(max-width: 640px)').matches;

/** Painted canvases, by what is painted on them: going back into a room does not paint it again. */
const painted = new Map<string, HTMLCanvasElement>();
function cached(key: string, paint: (c: HTMLCanvasElement) => void): HTMLCanvasElement {
  let c = painted.get(key);
  if (!c) {
    if (painted.size > 30) painted.clear();
    c = document.createElement('canvas');
    paint(c);
    painted.set(key, c);
  }
  return c;
}
/** Pixels a unit to paint at, for pixels a unit on the screen: in steps, so a small change does not paint again. */
const sharpness = (u: number) => {
  const dpr = Math.min(2, devicePixelRatio || 1), most = quality.light ? 2 : 4;
  return Math.min(most, Math.max(1, Math.ceil(u * dpr * 2) / 2));
};

/** How a storey sits in the building: its kind for the painter, where its top is, and how tall it is. */
interface Place { kind: StoreyKind; top: number; h: number; tone?: number; level?: number }

export class Museum {
  private readonly host: MuseumHost;
  private root: HTMLElement | null = null;
  private view!: HTMLElement;
  private bld!: HTMLElement;
  private title!: HTMLElement;
  private sub!: HTMLElement;
  private whole!: HTMLButtonElement;
  private boxChip!: HTMLElement;
  private clock!: HTMLElement;
  private toast!: HTMLElement;
  private tip!: HTMLElement;
  private sky!: HTMLCanvasElement;
  private skyKey = '';
  private palette: readonly string[] = MEADOW;
  private world: World = buildWorld({ all: [], hung: new Set() });
  /** Each storey's place, by floor. */
  private places: Place[] = [];
  private furnishChip!: HTMLButtonElement;
  /** The building's height in units, and the ground line. */
  private bh = 0;
  private ground = 0;
  private phone = false;
  /** The last thing done was a key, not a pointer: focus then shows the card beside a thing. */
  private keyed = false;
  /** A few people strolling between opening hours, and whether they were drawn standing still (calm). */
  private idle: Visitor[] = [];
  private idleDrawn = false;
  /** The storeys that had a visitor drawn on them last frame: an empty one is cleared once and then left alone. */
  private drawn: boolean[] = [];
  private odd = false;
  /** The room gone into, by id, or null for the whole building. */
  private room: string | null = null;
  /** Pixels per unit now. */
  private u = 1;
  /** Where the camera has the building: its top left corner on the screen, and how far it may go. */
  private cam = { x: 0, y: 0, x0: 0, x1: 0, y0: 0, y1: 0 };
  /** Fingers or the mouse on the building: a drag pans, two fingers pinch. */
  private touches = new Map<number, { x: number; y: number }>();
  private drag: { x: number; y: number; cx: number; cy: number; moved: boolean; pinch: number; done: boolean } | null = null;
  private dragged = false;
  private wheel = { acc: 0, until: 0 };
  private glideTimer = 0;
  private sharpTimer = 0;
  private opened = false;
  private paused = false;
  private raf = 0;
  private last = 0;
  private t = 0;
  /** The opening hour, while the doors are open. */
  private hour: Hour | null = null;
  private canvases: HTMLCanvasElement[] = [];
  private asks = new Map<number, HTMLButtonElement>();
  private crookedWas = '';
  /** The home menu is showing, over the building. */
  private atHome = false;
  private homeEl!: HTMLElement;
  private stairs!: HTMLElement;
  private toastTimer = 0;
  private resizeTimer = 0;
  private tagTimer = 0;
  /** Watches the tags' and signs' sizes, and the sizes they had when laid out. */
  private sizes: ResizeObserver | null = null;
  private measured = new WeakMap<HTMLElement, string>();

  constructor(host: MuseumHost) {
    this.host = host;
    addEventListener('keydown', (e) => this.key(e));
    addEventListener('resize', () => {
      if (!this.opened) return;
      if (coarse() !== this.phone) this.render();
      this.fit(false);
      if (this.atHome) fitHeroArt(this.homeEl);
      clearTimeout(this.resizeTimer);
      this.resizeTimer = window.setTimeout(() => this.paintSky(), 200);
    });
  }

  get isOpen(): boolean { return this.opened; }

  open(): void {
    unlockAudio();
    this.build();
    this.opened = true;
    this.paused = false;
    this.root!.hidden = false;
    this.root!.inert = false;
    document.body.classList.add('in-museum');
    this.paintSky();
    this.room = null;
    this.render();
    this.fit(false);
    this.home();
    // the tags are measured in the museum's own fonts
    void document.fonts?.ready.then(() => this.layTags());
  }

  /** The home menu, over the building: the way in to every part of the game. */
  private home(): void {
    this.atHome = true;
    this.hideTip();
    cancelAnimationFrame(this.raf);
    this.root!.classList.add('at-home');
    this.homeEl.hidden = false;
    this.stairs.hidden = true;
    this.paintHome();
    this.focusHere();
  }

  private paintHome(): void {
    const hung = this.host.hung(), art = this.host.art.find((a) => !hung[a.id]) ?? this.host.art[0];
    this.homeEl.innerHTML = homeHtml({
      art, base: this.host.base, campaign: this.host.note('campaign'), daily: this.host.note('daily'), arcade: this.host.note('arcade'),
      ready: this.host.ready(), sealed: this.host.mail().sealed, open: !!this.hour, hung: Object.keys(hung).length, of: this.host.art.length, box: this.host.box(),
    });
    fitHeroArt(this.homeEl);
  }

  /** Out of the home menu and into the museum, at a room. */
  private visit(room: string): void {
    this.atHome = false;
    this.root!.classList.remove('at-home');
    this.homeEl.hidden = true;
    this.room = null;
    this.enter(room);
    this.last = performance.now();
    cancelAnimationFrame(this.raf);
    this.loop(this.last);
  }

  /** What a button on the home menu does. */
  private homeClick(e: MouseEvent): void {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b || this.paused || !this.atHome) return;
    const id = b.id;
    if (b.matches('[data-guide]')) { this.host.guide(); return; }
    if (id === 'prefs') { sounds.pick(); this.host.prefs(); return; }
    sounds.pick();
    if (id === 'museum-visit') this.visit('hall');
    else if (id === 'home-restore') { this.pause(); this.host.restore(() => this.resume()); }
    else if (id === 'home-board') { this.pause(); this.host.board(() => this.resume()); }
    else if (id === 'home-letters') { this.pause(); this.host.letters(() => this.resume()); }
    else if (ON_HOME.has(id)) this.host.play(id as Mode);
  }

  close(): void {
    if (!this.opened) return;
    // leaving during the hour closes the doors behind the last visitor
    this.endHour(true);
    this.opened = false;
    cancelAnimationFrame(this.raf);
    // gone, not hidden: a game has buttons of its own, and none should answer to the same name
    this.root?.remove();
    this.root = null;
    this.room = null;
    this.skyKey = '';
    document.body.classList.remove('in-museum');
  }

  /** Back from a card shown over the museum. */
  resume(): void {
    if (!this.opened) return;
    this.paused = false;
    this.root!.inert = false;
    this.paintSky();
    this.render();
    this.fit(false);
    if (this.atHome) { this.paintHome(); this.focusHere(); return; }
    this.last = performance.now();
    cancelAnimationFrame(this.raf);
    this.loop(this.last);
    this.focusHere();
  }

  private pause(): void {
    this.paused = true;
    this.root!.inert = true;
    this.hideTip();
    cancelAnimationFrame(this.raf);
  }

  private build(): void {
    if (this.root) return;
    const root = document.createElement('div');
    root.id = 'museum-world';
    root.hidden = true;
    root.innerHTML = `<canvas class="museum-sky" aria-hidden="true"></canvas><div class="museum-vignette" aria-hidden="true"></div>
      <div class="museum-home" hidden></div>
      <div class="bld-view"><div class="bld"></div></div>
      <header class="museum-hud">
        <div class="museum-head"><h2 class="museum-title" aria-live="polite"></h2><p class="museum-sub"></p></div>
        <div class="museum-chips"><button class="quiet" id="museum-menu">${homeIcon('out')}Menu</button><button class="quiet" id="museum-furnish" hidden>Furnish</button><span class="museum-box" title="The donation box"><i class="coin" aria-hidden="true"></i><span></span></span></div>
      </header>
      <nav class="museum-stairs" aria-label="Stairs" hidden></nav>
      <div class="museum-clock" hidden></div>
      <div class="museum-tip" aria-hidden="true" hidden><b></b><span></span></div>
      <div class="museum-toast" role="status" hidden></div>`;
    document.body.append(root);
    this.root = root;
    this.sky = root.querySelector('.museum-sky')!;
    this.view = root.querySelector('.bld-view')!;
    this.bld = root.querySelector('.bld')!;
    this.title = root.querySelector('.museum-title')!;
    this.sub = root.querySelector('.museum-sub')!;
    this.whole = root.querySelector('#museum-menu')!;
    this.homeEl = root.querySelector('.museum-home')!;
    this.stairs = root.querySelector('.museum-stairs')!;
    this.homeEl.addEventListener('click', (e) => this.homeClick(e));
    this.stairs.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-stairs]'); if (b && !this.paused) this.enter(b.dataset.stairs!); });
    this.boxChip = root.querySelector('.museum-box > span')!;
    this.clock = root.querySelector('.museum-clock')!;
    this.toast = root.querySelector('.museum-toast')!;
    this.tip = root.querySelector('.museum-tip')!;
    this.whole.onclick = () => { sounds.room(); this.home(); };
    this.furnishChip = root.querySelector('#museum-furnish')!;
    this.furnishChip.onclick = () => { const r = this.room; if (!r || !isUpgradable(r) || this.paused) return; sounds.pick(); this.pause(); this.host.furnish(r, () => this.resume()); };
    // a drag is not a click: the click that ends it is swallowed before anything hears it
    this.view.addEventListener('click', (e) => { if (this.dragged) { this.dragged = false; e.stopPropagation(); e.preventDefault(); } }, true);
    // a click on the sky, the grounds or the gaps steps back out to the whole building
    this.view.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      if (this.room && !el.closest('.room') && !el.closest('.visitor-ask')) this.enter(null);
    });
    this.bld.addEventListener('click', (e) => this.click(e));
    this.view.addEventListener('pointerdown', (e) => this.down(e));
    this.view.addEventListener('pointermove', (e) => this.move(e));
    for (const end of ['pointerup', 'pointercancel'] as const) this.view.addEventListener(end, (e) => this.up(e));
    this.view.addEventListener('wheel', (e) => this.wheeled(e), { passive: false });
    // the browser scrolls a hidden overflow to show something: the camera moves that far instead
    this.view.addEventListener('scroll', () => {
      const dx = this.view.scrollLeft, dy = this.view.scrollTop;
      if (!dx && !dy) return;
      this.view.scrollLeft = 0; this.view.scrollTop = 0;
      this.bld.classList.remove('glide');
      this.place(this.cam.x - dx, this.cam.y - dy);
      // the browser only knows the window: what it scrolled to must not end under the museum's own title
      this.show(document.activeElement as HTMLElement | null, false);
    });
    // the card beside a thing comes with the keyboard's focus, not with a click's or the museum's own
    addEventListener('keydown', () => { this.keyed = true; }, true);
    addEventListener('pointerdown', () => { this.keyed = false; }, true);
    this.view.addEventListener('focusin', (e) => { this.show(e.target as HTMLElement); if (this.keyed) this.tipFor(e.target as HTMLElement); });
    this.view.addEventListener('focusout', () => this.hideTip());
    this.view.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse' && !this.drag) this.tipFor(e.target as HTMLElement); });
    this.view.addEventListener('pointerleave', () => this.hideTip());
    // a font arriving late changes the size of the words and the signs: the tags are laid out again
    document.fonts?.addEventListener?.('loadingdone', () => { if (this.opened) this.layTags(); });
    // and whatever else changes a tag's or a sign's size after it was measured (a slow machine, a late style)
    if (typeof ResizeObserver !== 'undefined') this.sizes = new ResizeObserver((entries) => {
      if (entries.some((e) => { const el = e.target as HTMLElement, was = this.measured.get(el); return was !== undefined && was !== `${el.offsetWidth}x${el.offsetHeight}`; })) {
        clearTimeout(this.tagTimer);
        this.tagTimer = window.setTimeout(() => this.layTags(), 60);
      }
    });
  }

  /** The world the museum stands in: the look's painting, sharp, behind it. */
  private paintSky(): void {
    const dpr = Math.min(1.5, devicePixelRatio || 1), w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
    const key = `${w}x${h}`;
    if (this.skyKey.startsWith(key + '|')) return;
    this.sky.width = w; this.sky.height = h;
    const worn = paintSharp(this.sky);
    this.skyKey = `${key}|${worn?.key ?? ''}`;
    if (worn) this.palette = worn.palette;
  }

  /** The world from what is saved, and the building drawn from it. */
  private render(): void {
    const hung = this.host.hung();
    const themes = COLLECTIONS.filter((c) => c.tag).map((c) => ({ id: c.id, name: c.name, tag: c.tag!, upstairs: c.kind !== 'Artist' }));
    this.world = buildWorld({ all: this.host.art, hung: new Set(Object.keys(hung)), newest: Object.keys(hung), themes, won: new Set(this.host.won()), salon: this.host.salon(), built: this.host.built(), levels: this.host.levels(), decor: this.host.decor(), crate: this.host.crateOpen() });
    if (this.room && !this.roomOf(this.room)) this.room = null;
    this.idle = strollers(this.world, coarse() ? 2 : 3, Math.random);
    this.idleDrawn = false;
    this.phone = coarse();
    // the storeys from the top down to the ground, then the cellar dug in under it
    const f = this.world.floors;
    this.places = [];
    let y = TOP;
    for (let i = f.length - 1; i >= 1; i--) { // a storey is as tall on a phone as anywhere: no bare wall over the things (16 Dec 2026)
      const h = f[i]!.height;
      this.places[i] = { ...this.kindOf(f[i]!), top: y, h }; y += h + SLAB; }
    this.ground = y;
    this.places[0] = { kind: 'cellar', top: y + EARTH, h: f[0]!.height, level: f[0]!.rooms[0]!.level ?? 1 };
    this.bh = y + EARTH + f[0]!.height + UNDER;
    this.bld.style.setProperty('--bw', String(FRONT));
    this.bld.style.setProperty('--bh', String(this.bh));
    const storeys = f.map((p, i) => this.storeyHtml(p, i)).join('');
    this.bld.innerHTML = `<div class="grounds" style="--l:${-GX};--t:${this.ground - 48};--w:${FRONT + GX * 2};--h:${this.bh - this.ground + 48}"></div>
      <div class="roof" style="--l:0;--t:0;--w:${FRONT};--h:${TOP}"><span class="roof-sign" style="--t:${PEAK + ROOF + FRIEZE / 2 + 1.1}">Interlock</span></div>${storeys}`;
    this.sizes?.disconnect(); // the old storeys' tags are gone
    this.canvases = [...this.bld.querySelectorAll<HTMLCanvasElement>('canvas.visitors')];
    this.asks.clear();
    this.crookedWas = '';
    this.hud();
    this.mark();
  }

  private kindOf(p: Plan): { kind: StoreyKind; tone?: number; level?: number } {
    const r = p.rooms[0]!;
    if (r.sheet) return { kind: 'sheet' };
    if (r.id === 'attic') return { kind: 'attic' };
    if (r.id === 'hall' || r.id === 'studio' || r.id === 'salon' || r.id === 'lecture' || r.id === 'cellar') return { kind: r.id, level: r.level ?? 1 };
    return { kind: 'collection', tone: r.tone ?? 0 };
  }

  private storeyHtml(p: Plan, f: number): string {
    const r = p.rooms[0]!, at = this.places[f]!, size = storeySize({ kind: at.kind, height: at.h });
    const cls = r.sheet ? 'sheet' : r.id.startsWith('room:') ? 'collection' : r.id;
    const up = f > this.world.ground ? ', upstairs' : f < this.world.ground ? ', downstairs' : '';
    return `<section class="room storey room-${cls}" data-floor="${f}" data-room="${esc(r.id)}" style="--l:${EAVE};--t:${at.top};--w:${size.w};--h:${size.h};--rh:${at.h}" aria-label="${esc(r.name)}">
      <div class="shell"></div>
      <button class="room-enter" data-enter="${esc(r.id)}" aria-label="Go into ${esc(r.name.replace(/^The /, 'the '))}${up}"></button>
      ${p.things.map((t) => this.thingHtml(t, at.h)).join('')}
      <canvas class="visitors" aria-hidden="true" style="--l:${PIL};--t:0;--w:${RW};--h:${at.h}"></canvas>
      <h3 class="room-name">${esc(r.name)}</h3></section>`;
  }

  /** Where a thing is seen in its storey, in units from the storey's top left. */
  private boxOf(t: Thing, H: number): { l: number; t: number; w: number; h: number } {
    const L = lens(H, this.phone), z = t.z ?? 0;
    const x0 = L.x(t.x - t.w / 2, z), x1 = L.x(t.x + t.w / 2, z), y0 = L.y(t.y1, z), y1 = L.y(t.y0, z);
    return { l: PIL + x0, t: y0, w: x1 - x0, h: y1 - y0 };
  }

  private thingHtml(t: Thing, H: number): string {
    if (t.kind === 'decor') return ''; // painted into the room; nothing to use
    const b = this.boxOf(t, H), style = `--l:${b.l};--t:${b.t};--w:${b.w};--h:${b.h}`;
    const art = t.art ? this.host.art.find((a) => a.id === t.art) : undefined;
    const img = art ? `<img src="${this.host.base}${art.file}" alt="" loading="lazy" decoding="async" draggable="false">` : '';
    const inner = t.kind === 'painting' || (t.kind === 'slot' && art) ? `<span class="frame${this.host.hung()[t.art!] === 'gold' ? ' gold' : ''}">${img}</span>`
      : t.kind === 'board' ? this.boardHtml()
      : t.kind === 'build' ? `<span class="sign"><b>${esc(t.action)}</b><small>${COSTS[t.builds!]} from the donation box</small></span>`
      : t.kind === 'easel' ? this.easelHtml(t, H, b)
      : t.kind === 'bell' ? `<span class="open-sign${this.hour ? ' open' : ''}">${this.hour ? 'Open' : 'Closed'}</span>`
      : '';
    if (!t.action) return `<div class="thing t-${t.kind}" style="${style}" aria-hidden="true">${inner}</div>`;
    const name = art ? `${t.action}: ${art.title}` : t.action;
    const lit = (t.kind === 'mailbox' && this.host.mail().sealed) || (t.kind === 'table' && this.host.ready()) || (t.kind === 'bell' && !this.hour && this.host.doors());
    const id = (t.mode && !ON_HOME.has(t.mode) ? t.mode : undefined) ?? DOM_ID[t.id], tag = this.tag(t);
    return `<button class="thing t-${t.kind}${t.mode ? ' play' : ''}${lit ? (t.kind === 'mailbox' ? ' has' : ' ready') : ''}"${id ? ` id="${id}"` : ''} data-thing="${esc(t.id)}" style="${style}" aria-label="${esc(t.mode && tag ? `${name}. ${tag}` : name)}">${inner}<span class="thing-tag" aria-hidden="true">${esc(tag)}</span></button>`;
  }

  /** The canvas on the easel: the campaign's painting, painted on the left, its underdrawing still showing on the right. */
  private easelHtml(t: Thing, H: number, b: { l: number; t: number }): string {
    const hung = this.host.hung(), art = this.host.art.find((a) => !hung[a.id]) ?? this.host.art[0];
    if (!art) return '';
    const L = lens(H, this.phone), z = t.z ?? 0, half = 15;
    const x0 = PIL + L.x(t.x - half, z), x1 = PIL + L.x(t.x + half, z), y0 = L.y(EASEL.top, z), y1 = L.y(EASEL.ledge, z);
    const src = `${this.host.base}${art.file}`;
    return `<span class="easel-canvas" style="--l:${x0 - b.l};--t:${y0 - b.t};--w:${x1 - x0};--h:${y1 - y0}"><img class="under" src="${src}" alt="" draggable="false"><img class="paint" src="${src}" alt="" draggable="false"></span>`;
  }

  /** The collections board's face: a cell for each collection, filled as its paintings hang, gold once it is won. */
  private boardHtml(): string {
    const hung = this.host.hung(), won = this.host.won();
    const cells = COLLECTIONS.filter((c) => c.tag).map((c) => {
      const all = this.host.art.filter((a) => a.tags?.includes(c.tag!)), n = all.filter((a) => hung[a.id]).length;
      return `<i class="${won.includes(c.id) ? 'won' : ''}" style="--fill:${all.length ? n / all.length : 0}"></i>`;
    }).join('');
    return `<span class="board-face">${cells}</span>`;
  }

  /** The short words under a thing. */
  private tag(t: Thing): string {
    const ready = this.host.ready(), mail = this.host.mail(), h = this.hour;
    if (t.mode) return this.host.note(t.mode);
    switch (t.kind) {
      case 'table': return ready ? `Restore · ${ready} ready` : 'Restore';
      case 'mailbox': return mail.sealed ? `Letters · ${mail.sealed} new` : mail.waiting ? `Letters · ${mail.waiting} to answer` : 'Letters';
      case 'bell': return h ? 'Close the doors' : this.host.doors() ? 'Open the doors' : '';
      case 'door': return 'Way out';
      case 'board': return 'Collections';
      case 'crate': return 'Henry’s crate';
      case 'desk': return 'Catalogue';
      case 'lectern': return h && !h.talked ? 'Give a talk' : 'Rehearse a talk';
      case 'plaque': return 'Plaque';
      case 'slot': return t.art ? '' : 'Hang';
      case 'build': return `${this.host.box()} of ${COSTS[t.builds!]}`;
      default: return '';
    }
  }

  private roomOf(id: string): { room: Room; floor: number } | null {
    for (const [floor, p] of this.world.floors.entries()) { const room = p.rooms.find((r) => r.id === id); if (room) return { room, floor }; }
    return null;
  }

  /** Into a room, or out to the whole building with null. */
  private enter(id: string | null): void {
    if (id === this.room) return;
    this.room = id;
    sounds.room();
    this.hideTip();
    this.mark();
    this.fit(!calmNow());
    this.focusHere();
  }

  /** Marks the room gone into. Things in the other rooms can still be clicked: that goes into their room as well. */
  private mark(): void {
    for (const s of this.bld.querySelectorAll<HTMLElement>('.room')) {
      const here = s.dataset.room === this.room;
      s.classList.toggle('here', here);
      s.querySelector<HTMLElement>('.room-enter')!.hidden = here;
    }
    this.root!.classList.toggle('inside', !!this.room);
    this.whole.hidden = false;
    this.stairsFor();
    this.furnishChip.hidden = !this.room || !isUpgradable(this.room) || !!this.hour;
    this.title.textContent = this.room ? this.roomOf(this.room)?.room.name ?? '' : 'Your museum';
    const hung = Object.keys(this.host.hung()).length;
    this.sub.textContent = `${hung} of ${this.host.art.length} hung`;
  }

  /** The stairs from the room gone into: a storey up and a storey down, named. */
  private stairsFor(): void {
    const at = this.room ? this.roomOf(this.room) : null;
    if (!at || this.atHome) { this.stairs.hidden = true; return; }
    const up = this.world.floors[at.floor + 1]?.rooms[0], down = this.world.floors[at.floor - 1]?.rooms[0];
    const step = (r: Room | undefined, way: 'up' | 'down') => r ? `<button class="quiet" data-stairs="${esc(r.id)}">${homeIcon(way)}<span><b>${esc(r.sheet ? 'Build a room' : r.name)}</b><small>${way === 'up' ? 'Upstairs' : 'Downstairs'}</small></span></button>` : '';
    this.stairs.innerHTML = step(up, 'up') + step(down, 'down');
    this.stairs.hidden = false;
  }

  private focusHere(): void {
    // on the menu the keys start on the campaign; a mouse or a finger is not shown a focus ring it did not ask for
    if (this.atHome) { if (this.keyed) this.homeEl.querySelector<HTMLElement>('#campaign')?.focus({ preventScroll: true }); return; }
    const first = this.room ? this.bld.querySelector<HTMLElement>(`.room.here button.thing[data-thing]`) : this.bld.querySelector<HTMLElement>('[data-thing="easel"]');
    (first ?? this.whole).focus({ preventScroll: true });
  }

  private hudHeight(): number {
    // the title card and the chips: a room is never under them (on a phone the chips stand down the right side, lower than the card)
    const parts = [...this.root!.querySelectorAll<HTMLElement>('.museum-head, .museum-chips > :not([hidden])')].map((el) => el.getBoundingClientRect().bottom);
    return Math.max(this.phone ? 60 : 0, ...parts.filter((b) => b > 0));
  }

  /** The stairs along the bottom: a room is never under them. */
  private stairsHeight(): number {
    if (this.stairs.hidden || this.atHome) return 0;
    const r = this.stairs.getBoundingClientRect();
    return r.height ? this.view.clientHeight - r.top : 0;
  }

  /** The scale and camera for the whole building, or for the room gone into. */
  private fit(animate: boolean): void {
    const before = animate ? this.bld.getBoundingClientRect() : null;
    const vw = this.view.clientWidth, vh = this.view.clientHeight, top = this.hudHeight(), pad = 12, low = this.stairsHeight();
    const at = this.room ? this.roomOf(this.room) : null, place = at ? this.places[at.floor]! : null;
    let u: number;
    if (place) {
      // a room fills the screen; on a narrow phone it stays big enough to read, and is dragged sideways
      const size = storeySize({ kind: place.kind, height: place.h }), fitW = (vw - pad * 2) / size.w, fitH = (vh - top - low - pad * 2) / size.h;
      u = this.phone ? Math.max(fitW, Math.min(fitH, 2)) : Math.min(fitW, fitH);
    } else {
      // the whole building as wide as the approved picture: a tall one is panned up and down
      // and as tall: the roof and the three lowest storeys between the top of the screen and the cellar peeking under the ground
      const bw = this.phone ? vw - 34 : vw / vh < 0.9 ? Math.min(vw - 90, 760) : Math.min(vw * 0.52, 780);
      let tall = TOP;
      for (let i = this.world.ground; i < Math.min(this.places.length, this.world.ground + 3); i++) tall += this.places[i]!.h + SLAB;
      u = Math.min(bw / (RW + PIL * 2), (vh - (this.phone ? 120 : 92) - (this.phone ? top + 60 : 8)) / tall);
    }
    this.u = Math.max(0.3, u);
    this.bld.style.setProperty('--u', String(this.u));
    // how far the camera may go: the building and its grounds, never off into the empty sky
    const cw = FRONT * this.u, ch = this.bh * this.u, c = this.cam;
    [c.x0, c.x1] = cw <= vw - pad * 2 ? [(vw - cw) / 2, (vw - cw) / 2] : [vw - pad - cw, pad];
    [c.y0, c.y1] = ch <= vh - top - pad * 2 ? [top + (vh - top - ch) / 2, top + (vh - top - ch) / 2] : [vh - ch, top + pad];
    let x: number, y: number;
    if (at && place) {
      const size = storeySize({ kind: place.kind, height: place.h }), rw = size.w * this.u;
      x = rw > vw - pad * 2 ? pad - EAVE * this.u : vw / 2 - (EAVE + size.w / 2) * this.u;
      // a room wider than the screen opens at its left end, but always with its first thing whole in view (the sign on the sheet)
      const first = this.world.floors[at.floor]!.things.find((t) => t.action);
      if (first && rw > vw - pad * 2) {
        const b = this.boxOf(first, place.h), right = x + (EAVE + b.l + b.w) * this.u;
        if (right > vw - pad) x -= right - (vw - pad);
      }
      // between the title card and the stairs; the cellar, with only the grounds under it, sits down by the stairs
      y = at.floor === 0 ? vh - low - pad - (place.top + size.h) * this.u : (vh - low + top) / 2 - (place.top + size.h / 2) * this.u;
      y = Math.max(y, top + pad - place.top * this.u);
      c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y);
    } else {
      x = (c.x0 + c.x1) / 2;
      // the ground near the bottom of the screen, the cellar just peeking under it
      const peek = this.phone ? 120 : 92;
      y = ch <= vh - top - pad * 2 ? c.y0 : vh - peek - this.ground * this.u;
    }
    this.place(x, y);
    this.paintAll();
    this.sizeCanvases();
    if (before) this.glide(before);
    // the room gone into, painted again as sharp as it is now seen, once it has stopped moving
    clearTimeout(this.sharpTimer);
    if (at) this.sharpTimer = window.setTimeout(() => { if (this.opened) this.paintAll(); }, animate ? 460 : 0);
  }

  /** Each storey, the roof and the grounds painted at the sharpness they are seen at; painted canvases are kept. */
  private paintAll(): void {
    const S = sharpness(this.u), skyCanvas = this.sky.width > 1 ? this.sky : null, look = this.skyKey;
    this.world.floors.forEach((p, f) => {
      const at = this.places[f]!, slot = this.bld.querySelector<HTMLElement>(`.storey[data-floor="${f}"] > .shell`);
      if (!slot) return;
      const have = slot.firstElementChild as HTMLCanvasElement | null, haveS = Number(have?.dataset.s ?? 0);
      // the whole building paints a little softer; a room gone into is sharp
      const want = this.room === p.rooms[0]!.id ? S : Math.min(S, sharpness(Math.min(this.u, 2.5)));
      if (have && haveS >= want && have.dataset.look === look) return;
      const key = [f, at.kind, at.h, at.tone ?? '', at.level ?? '', this.phone, want, look, p.things.map((t) => t.id + (t.art ?? '') + (t.kind === 'crate' ? t.action : '')).join()].join('|');
      const c = cached(key, (cv) => paintStorey(cv, { kind: at.kind, height: at.h, tone: at.tone, things: p.things, top: f === this.world.floors.length - 1, ground: f === this.world.ground, phone: this.phone, level: at.level }, want, skyCanvas, 7 + f * 131));
      c.dataset.s = String(want); c.dataset.look = look;
      if (have !== c) slot.replaceChildren(c);
    });
    const roof = this.bld.querySelector<HTMLElement>('.roof'), rs = Math.min(S, 3);
    if (roof && Number((roof.querySelector('canvas') as HTMLCanvasElement | null)?.dataset.s ?? 0) < rs) {
      const c = cached(`roof|${rs}`, (cv) => paintRoof(cv, rs)); c.dataset.s = String(rs);
      roof.querySelector('canvas')?.remove(); roof.prepend(c);
    }
    const ground = this.bld.querySelector<HTMLElement>('.grounds'), gs = Math.min(S, 2);
    if (ground) {
      const key = `grounds|${gs}|${this.palette.join()}|${this.bh}|${this.ground}`;
      if ((ground.firstElementChild as HTMLElement | null)?.dataset.key !== key) {
        const c = cached(key, (cv) => paintGrounds(cv, gs, this.palette, { w: FRONT + GX * 2, h: this.bh - this.ground + 48, ground: 48, left: GX + EAVE }));
        c.dataset.key = key; ground.replaceChildren(c);
      }
    }
  }

  /** Puts the building where the camera says, kept inside its bounds. */
  private place(x: number, y: number): void {
    const c = this.cam;
    c.x = Math.min(c.x1, Math.max(c.x0, x));
    c.y = Math.min(c.y1, Math.max(c.y0, y));
    this.bld.style.transform = `translate(${c.x}px, ${c.y}px)`;
    this.hideTip();
    // the tags are laid out again once the camera stops
    clearTimeout(this.tagTimer);
    this.tagTimer = window.setTimeout(() => this.layTags(), 120);
  }

  /** From where the building was drawn to where it is now, smoothly: drawn once at its new size, and moved and scaled into it. */
  private glide(from: DOMRect): void {
    if (calmNow()) return;
    const to = this.bld.getBoundingClientRect(), s = from.width / Math.max(1, to.width);
    this.bld.classList.remove('glide');
    this.bld.style.transform = `translate(${from.left}px, ${from.top}px) scale(${s})`;
    void this.bld.offsetWidth;
    this.bld.classList.add('glide');
    this.bld.style.transform = `translate(${this.cam.x}px, ${this.cam.y}px)`;
    clearTimeout(this.glideTimer);
    this.glideTimer = window.setTimeout(() => this.bld.classList.remove('glide'), 450);
  }

  /** A room under a point on the screen. */
  private roomUnder(x: number, y: number): string | null {
    for (const el of document.elementsFromPoint(x, y)) { const r = (el as HTMLElement).closest?.<HTMLElement>('.room'); if (r && this.bld.contains(r)) return r.dataset.room ?? null; }
    return null;
  }

  private down(e: PointerEvent): void {
    if (this.paused || (e.pointerType === 'mouse' && e.button !== 0)) return;
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...this.touches.values()];
    if (pts.length === 1) this.drag = { x: e.clientX, y: e.clientY, cx: this.cam.x, cy: this.cam.y, moved: false, pinch: 0, done: false };
    else if (pts.length === 2 && this.drag) this.drag.pinch = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
  }

  private move(e: PointerEvent): void {
    const d = this.drag;
    if (!d || !this.touches.has(e.pointerId)) return;
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...this.touches.values()];
    if (pts.length >= 2) {
      // two fingers: spread to go into the room between them, pinch to step back out
      d.moved = true;
      if (d.done || !d.pinch) return;
      const r = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y) / d.pinch;
      const into = this.roomUnder((pts[0]!.x + pts[1]!.x) / 2, (pts[0]!.y + pts[1]!.y) / 2);
      if (r > 1.25 && into && into !== this.room) { d.done = true; this.enter(into); }
      else if (r < 0.8 && this.room) { d.done = true; this.enter(null); }
      return;
    }
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 8) return;
    if (!d.moved) { d.moved = true; this.view.classList.add('dragging'); this.bld.classList.remove('glide'); try { this.view.setPointerCapture(e.pointerId); } catch { /* gone already */ } }
    this.place(d.cx + dx, d.cy + dy);
  }

  private up(e: PointerEvent): void {
    this.touches.delete(e.pointerId);
    const d = this.drag;
    if (!d || this.touches.size) return;
    this.drag = null;
    this.view.classList.remove('dragging');
    if (!d.moved) return;
    this.dragged = true;
    setTimeout(() => { this.dragged = false; }, 0);
    if (d.done || !this.room) return;
    // dragged in a room: the storey left in the middle of the screen is the one gone into
    const top = this.hudHeight(), near = this.roomUnder(this.view.clientWidth / 2, (this.view.clientHeight + top) / 2);
    if (near && near !== this.room) this.enter(near);
    else if (!this.phone) this.fit(true);
  }

  /** The wheel or a trackpad: it pans up and down the building, or in a room goes a storey up or down; a pinch goes in and out. */
  private wheeled(e: WheelEvent): void {
    if (this.paused) return;
    e.preventDefault();
    const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    if (!e.ctrlKey && (Math.abs(e.deltaX) > Math.abs(e.deltaY) || !this.room)) {
      this.bld.classList.remove('glide');
      this.place(this.cam.x - e.deltaX * k, this.cam.y - e.deltaY * k);
      return;
    }
    const now = performance.now();
    if (now < this.wheel.until) return;
    this.wheel.acc += e.deltaY * k * (e.ctrlKey ? 4 : 1);
    if (Math.abs(this.wheel.acc) < 60) return;
    const inward = this.wheel.acc < 0;
    this.wheel = { acc: 0, until: now + 450 };
    if (e.ctrlKey) {
      if (inward) { const into = this.roomUnder(e.clientX, e.clientY); if (into && into !== this.room) this.enter(into); }
      else if (this.room) this.enter(null);
      return;
    }
    // in a room, the wheel is the stairs: up a storey or down one
    const at = this.roomOf(this.room!);
    const next = at ? this.world.floors[at.floor + (inward ? 1 : -1)] : undefined;
    if (next) this.enter(next.rooms[0]!.id);
  }

  /** A thing focused off the screen (the keys, a controller) brings the camera to it. */
  private show(el: HTMLElement | null, glide = true): void {
    // a thing comes into view whole; anything else in a storey (a room's own door) brings its storey, top first
    const what = el?.closest<HTMLElement>('.thing') ?? (el?.closest('.storey') ? el.closest<HTMLElement>('.storey') : null);
    // while the camera glides into a room, the room is placed already: what is seen mid-glide is not where it will be
    if (this.drag || !what || this.bld.classList.contains('glide')) return;
    const r = what.getBoundingClientRect(), vw = this.view.clientWidth, vh = this.view.clientHeight, top = this.hudHeight();
    let dx = 0, dy = 0;
    if (r.width > vw - 24) { if (r.left > 12) dx = 12 - r.left; else if (r.right < vw - 12) dx = vw - 12 - r.right; }
    else if (r.left < 12) dx = 12 - r.left; else if (r.right > vw - 12) dx = vw - 12 - r.right;
    const low = this.stairsHeight();
    if (r.top < top + 12 || r.height > vh - top - low - 24) dy = top + 12 - r.top; else if (r.bottom > vh - low - 12) dy = vh - low - 12 - r.bottom;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    if (!glide) { this.place(this.cam.x + dx, this.cam.y + dy); return; }
    if (!dx && !dy) return;
    const from = this.bld.getBoundingClientRect();
    this.place(this.cam.x + dx, this.cam.y + dy);
    this.glide(from);
  }

  /** The card beside a thing under the pointer or focused: what using it does, and how it stands. */
  private tipFor(el: HTMLElement): void {
    const b = el.closest<HTMLElement>('button.thing');
    if (!b || this.paused) { if (!el.closest('.museum-tip')) this.hideTip(); return; }
    const p = this.world.floors.flatMap((x) => x.things).find((x) => x.id === b.dataset.thing);
    if (!p) return;
    const art = p.art ? this.host.art.find((a) => a.id === p.art) : undefined;
    const [head, ...rest] = p.action.split(': '), tag = this.tag(p), more = [rest.join(': '), art?.title ?? '', tag !== head ? tag : ''].filter(Boolean);
    this.tip.querySelector('b')!.textContent = head!;
    this.tip.querySelector('span')!.textContent = [...new Set(more)].join(' · ');
    this.tip.hidden = false;
    this.root!.querySelectorAll('.thing.lit').forEach((x) => x.classList.remove('lit'));
    b.classList.add('lit');
    const r = b.getBoundingClientRect(), tw = this.tip.offsetWidth, th = this.tip.offsetHeight, vw = innerWidth, gap = 14;
    const right = r.right + gap + tw < vw - 8;
    const x = right ? r.right + gap : Math.max(8, r.left - gap - tw), y = Math.min(innerHeight - th - 8, Math.max(8, r.top + r.height / 2 - th / 2));
    this.tip.classList.toggle('right', right);
    this.tip.classList.toggle('left', !right);
    this.tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  /**
   * The short words under the things in the room gone into, on a touch screen (no hover, so they are always shown there).
   * Always readable (DESIGN-RULES): each tag goes under its thing, or over it, or beside it, wherever it overlaps no other
   * tag, no other thing, the title card, the chips or the stairs, and stays on the screen. Where none of those places is
   * free the tag is left out: fewer words, never stacked ones. Things with news and the ways to play are placed first.
   */
  private layTags(): void {
    clearTimeout(this.tagTimer);
    if (!this.root) return;
    const here = this.room ? this.roomOf(this.room) : null;
    const touch = matchMedia('(hover: none)').matches;
    for (const el of this.bld.querySelectorAll<HTMLElement>('.thing-tag.shown')) el.classList.remove('shown');
    if (!here || !touch || this.atHome || this.paused) return;
    const plan = this.world.floors[here.floor]!, at = this.places[here.floor]!, u = this.u, storey = this.bld.querySelector<HTMLElement>(`.storey[data-floor="${here.floor}"]`);
    if (!storey) return;
    type Box = { l: number; t: number; r: number; b: number };
    const vw = this.view.clientWidth, vh = this.view.clientHeight, gap = 3, edge = 4;
    const meets = (a: Box, b: Box) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5;
    const taken: Box[] = [...this.root.querySelectorAll<HTMLElement>('.museum-head, .museum-chips > :not([hidden]), .museum-stairs button, .museum-clock:not([hidden])')]
      .map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0).map((r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom }));
    // where each thing is on the screen, from the camera itself: right even while the building glides there
    const ox = this.cam.x + EAVE * u, oy = this.cam.y + at.top * u;
    const things = plan.things.filter((t) => t.kind !== 'decor').map((t) => {
      const b = this.boxOf(t, at.h), box = { l: ox + b.l * u, t: oy + b.t * u, r: ox + (b.l + b.w) * u, b: oy + (b.t + b.h) * u };
      // the Open/Closed sign is centred on its thing and can be larger than it, with its ring round it when the doors can open
      const sign = storey.querySelector<HTMLElement>(`[data-thing="${CSS.escape(t.id)}"] .open-sign`);
      const base = { ...box };
      if (sign) {
        // and it sways a little (8 degrees on its cord) while the doors can open: room for that too
        const sw = sign.offsetWidth, sh = sign.offsetHeight, cx = (box.l + box.r) / 2, cy = (box.t + box.b) / 2, hw = sw / 2 + sh * 0.15 + 6, hh = sh / 2 + sw * 0.15 + 6;
        box.l = Math.min(box.l, cx - hw); box.r = Math.max(box.r, cx + hw); box.t = Math.min(box.t, cy - hh); box.b = Math.max(box.b, cy + hh);
      }
      if (sign) this.watch(sign);
      return { t, box, base, el: storey.querySelector<HTMLElement>(`[data-thing="${CSS.escape(t.id)}"] > .thing-tag`) };
    });
    const rank = (t: Thing) => {
      const lit = (t.kind === 'mailbox' && this.host.mail().sealed) || (t.kind === 'table' && this.host.ready()) || (t.kind === 'bell' && !this.hour && this.host.doors());
      return lit ? 0 : t.mode ? 1 : 2;
    };
    const wanted = things.filter((x) => x.el && x.el.textContent && !['painting', 'slot', 'plaque'].includes(x.t.kind))
      .sort((a, b) => rank(a.t) - rank(b.t) || a.box.l - b.box.l);
    const placed: Box[] = [];
    for (const { t, box, base, el } of wanted) {
      // only a thing on the screen, and not under the title card or the stairs, has its words shown
      const cx = (box.l + box.r) / 2, cy = (box.t + box.b) / 2;
      if (cx < 0 || cx > vw || cy < 0 || cy > vh || taken.some((k) => cx > k.l && cx < k.r && cy > k.t && cy < k.b)) continue;
      // a thing mostly off the side of the screen: its words would seem to belong to whatever is beside them
      if ((Math.min(box.r, vw) - Math.max(box.l, 0)) / Math.max(1, box.r - box.l) < 0.6) continue;
      const w = el!.offsetWidth, h = el!.offsetHeight;
      this.watch(el!);
      const spots: [number, number][] = [[cx - w / 2, box.b + gap], [cx - w / 2, box.t - gap - h], [box.r + gap + 1, cy - h / 2], [box.l - gap - 1 - w, cy - h / 2]];
      let spot: Box | null = null;
      for (const [x0, y0] of spots) {
        // kept on the screen by a small shift along the thing, never so far that it seems to belong to another
        const x = Math.min(Math.max(x0, edge), vw - edge - w);
        if (Math.abs(x - x0) > w / 2 || y0 < edge || y0 + h > vh - edge) continue;
        const s = { l: x, t: y0, r: x + w, b: y0 + h };
        // a little air round each tag: widths are measured in whole pixels, and two tags touching read as one
        const air = { l: s.l - 3, t: s.t - 2, r: s.r + 3, b: s.b + 2 };
        if (taken.some((k) => meets(air, k)) || placed.some((k) => meets(air, k)) || things.some((o) => o.t !== t && meets(s, o.box))) continue;
        spot = s;
        break;
      }
      if (!spot) continue;
      placed.push(spot);
      el!.style.left = `${spot.l - base.l}px`;
      el!.style.top = `${spot.t - base.t}px`;
      el!.classList.add('shown');
    }
  }

  /** Keeps the size a tag or sign had when the tags were laid out, and watches it for a change. */
  private watch(el: HTMLElement): void {
    this.measured.set(el, `${el.offsetWidth}x${el.offsetHeight}`);
    this.sizes?.observe(el);
  }

  private hideTip(): void {
    if (!this.tip || this.tip.hidden) return;
    this.tip.hidden = true;
    this.root?.querySelectorAll('.thing.lit').forEach((x) => x.classList.remove('lit'));
  }

  private sizeCanvases(): void {
    // as sharp as the room is seen (they were capped at 1x and 2x and looked soft up close); Light keeps a lower ceiling
    const ratio = Math.min(quality.light ? 2 : 3, Math.max(1, Math.ceil(this.u * Math.min(2, devicePixelRatio || 1) * 2) / 2));
    this.canvases.forEach((c, f) => {
      const w = Math.max(1, Math.round(RW * ratio)), h = Math.max(1, Math.round(this.places[f]!.h * ratio));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; this.drawn[f] = true; }
      c.dataset.ratio = String(ratio);
    });
    this.draw();
  }

  private click(e: MouseEvent): void {
    if (this.paused) return;
    const el = e.target as HTMLElement;
    const ask = el.closest<HTMLElement>('.visitor-ask');
    if (ask) { const v = this.hour?.visitors.find((x) => x.id === Number(ask.dataset.visitor)); if (v) this.help(v); return; }
    const go = el.closest<HTMLElement>('[data-enter]');
    if (go) { this.enter(go.dataset.enter!); return; }
    const b = el.closest<HTMLElement>('[data-thing]');
    if (!b) return;
    const floor = this.world.floors.findIndex((p) => p.things.some((x) => x.id === b.dataset.thing));
    const t = this.world.floors[floor]?.things.find((x) => x.id === b.dataset.thing);
    if (!t) return;
    b.classList.remove('knock'); void b.offsetWidth; b.classList.add('knock');
    // a thing in another room: into that room first, unless it starts a game and the museum closes anyway
    const room = this.world.floors[floor]!.rooms[0]!.id;
    if (!t.mode && room !== this.room) this.enter(room);
    this.act(t);
  }

  private act(t: Thing): void {
    if (this.paused || !this.opened) return;
    sounds.pick();
    if (this.hour?.crooked.has(t.id)) { straighten(this.hour, t.id); sounds.settle(2); this.say('Straight again.'); this.mark(); }
    else if (t.kind === 'table') { this.pause(); this.host.restore(() => this.resume()); }
    else if (t.kind === 'painting' && t.art) { this.pause(); this.host.label(t.art, () => this.resume()); }
    else if (t.kind === 'plaque' && t.collection) { this.pause(); this.host.plaque(t.collection, () => this.resume()); }
    else if (t.kind === 'board') { this.pause(); this.host.board(() => this.resume()); }
    else if (t.kind === 'desk') { this.pause(); this.host.catalogue(() => this.resume()); }
    else if (t.kind === 'mailbox') { this.pause(); this.host.letters(() => this.resume()); }
    else if (t.kind === 'slot') { this.pause(); this.host.hang(t.slot!, () => this.resume()); }
    else if (t.kind === 'lectern') this.lecture();
    else if (t.kind === 'build' && t.builds) this.raise(t.builds);
    else if (t.kind === 'crate' && t.action) { this.pause(); this.host.openCrate(() => this.resume()); }
    else if (t.kind === 'door') this.home();
    else if (t.kind === 'bell') { if (this.hour) this.endHour(); else if (this.host.doors()) this.ring(); else this.say('The museum opens again after your next campaign painting.'); }
    else if (t.mode) this.host.play(t.mode);
  }

  /** Builds a room with donations, and goes into it: the building grows a storey. */
  private raise(room: Building): void {
    if (!this.host.build(room)) { this.say(`The donation box holds ${this.host.box()} of the ${COSTS[room]} it takes. Visitors give during an opening hour.`); return; }
    sounds.cash();
    this.render();
    this.room = null;
    this.enter(room);
  }

  /** The words under the Open/Closed sign and the lectern, which change as the doors open and close. */
  private retag(): void {
    for (const t of this.world.floors.flatMap((p) => p.things)) {
      if (t.kind !== 'bell' && t.kind !== 'lectern') continue;
      const el = this.bld.querySelector(`[data-thing="${t.id}"] .thing-tag`);
      if (el) el.textContent = this.tag(t);
      const sign = this.bld.querySelector(`[data-thing="${t.id}"] .open-sign`);
      if (sign) { sign.textContent = this.hour ? 'Open' : 'Closed'; sign.classList.toggle('open', !!this.hour); }
    }
    this.layTags();
  }

  /** A room's name, as its sign says it. */
  roomName(id: string): string { return this.roomOf(id)?.room.name ?? ''; }

  /** A short line at the bottom of the screen. */
  say(text: string): void {
    this.toast.textContent = text;
    this.toast.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => { this.toast.hidden = true; }, 3200);
  }

  /** The bell rings and the doors open: visitors start to come in. */
  private ring(): void {
    const hung = Object.keys(this.host.hung()).length;
    const g = this.host.guests();
    this.hour = startHour(crowd(hung, this.world.floors.reduce((n, p) => n + p.links.length, 0)) + levelVisitors(this.host.levels()), this.host.restored(), g.guests, g.henry);
    this.furnishChip.hidden = true;
    sounds.bell();
    this.root!.classList.add('open-hour');
    this.retag();
    this.hud();
  }

  /** The hour is over, by the clock or the sign: the tally, then the museum again. */
  private endHour(quiet = false): void {
    const h = this.hour;
    if (!h) return;
    closeNow(h);
    this.hour = null;
    this.clock.hidden = true;
    this.root?.classList.remove('open-hour');
    this.retag();
    for (const b of this.asks.values()) b.remove();
    this.asks.clear();
    this.draw();
    if (quiet) { this.host.hourOver(h.tally, null); return; }
    sounds.complete();
    this.pause();
    this.host.hourOver(h.tally, () => this.resume());
  }

  /** What a visitor wants, given: the way to a painting, or an answer. */
  private help(v: Visitor): void {
    const h = this.hour;
    if (!h || this.paused) return;
    if (v.wish && !v.met && !v.guided) {
      guide(h, v, this.world, this.find);
      v.guided = true;
      sounds.pick();
      this.say(`Shown the way to ${v.wish.text}.`);
      return;
    }
    if (v.question && !v.answered && v.at) {
      const art = v.at.art;
      sounds.pick();
      this.pause();
      this.host.ask(art, (right) => {
        if (right !== null && this.hour) { answer(this.hour, v, right); if (right) sounds.glint(); }
        this.resume();
      });
    }
  }

  /** A talk at the lectern: to the visitors inside during the hour, once an hour, or a rehearsal to empty benches. */
  private lecture(): void {
    const h = this.hour, open = !!h && !h.talked, who = open ? audience(h!) : [];
    this.pause();
    this.host.talk(who.map((v) => ({ kind: v.kind, look: v.look })), open, (r) => {
      if (r && open && this.hour) talked(this.hour, who.map((v) => v.id), r.listeners, r.given);
      this.resume();
    });
  }

  private readonly find = (id: string) => this.host.art.find((a) => a.id === id);

  private key(e: KeyboardEvent): void {
    // the home menu is the start: Escape goes back to it from anywhere in the museum, and no further
    if (!this.opened || this.paused || e.key !== 'Escape' || this.atHome || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    sounds.room();
    this.home();
  }

  private loop(now: number): void {
    if (!this.opened || this.paused || this.atHome) return;
    this.raf = requestAnimationFrame((n) => this.loop(n));
    // on Light the visitors move at half the frames: the hour keeps its pace all the same
    if (quality.light && (this.odd = !this.odd)) return;
    // a slow device draws few frames: the hour keeps its pace, in small steps, but a long stall is not made up
    let dt = Math.min(0.25, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.t += dt;
    const h = this.hour;
    if (!h) {
      // between hours: the strollers walk, or with calm on stand where they are, drawn once
      if (calmNow()) { if (!this.idleDrawn) { this.idleDrawn = true; this.draw(); } return; }
      while (dt > 0) { const step = Math.min(0.05, dt); dt -= step; stroll(this.idle, step, this.world, Math.random); }
      this.draw();
      return;
    }
    while (dt > 0) {
      const step = Math.min(0.05, dt);
      dt -= step;
      for (const e of tickHour(h, step, this.world, this.find, THEMES, Math.random)) {
        if (e.kind === 'beam') sounds.glint();
        else if (e.kind === 'bump') sounds.drop();
        else if (e.kind === 'agnes') { sounds.settle(3); this.say('Agnes Hale stands at Henry’s painting.'); }
      }
      if (over(h)) { this.endHour(); return; }
    }
    this.draw();
    this.hud();
  }

  /** The visitors in each storey, painted, and a button over each who could use help. */
  private draw(): void {
    const calm = calmNow(), h = this.hour;
    this.canvases.forEach((c, f) => {
      const here = (h ? h.visitors : this.idle).some((v) => !v.gone && v.floor === f && v.climb <= 0);
      if (!here && this.drawn[f] === false) return;
      this.drawn[f] = here;
      const g = c.getContext('2d')!, ratio = Number(c.dataset.ratio ?? 1), H = this.places[f]!.h, L = lens(H, this.phone), s = L.sc(WALK_Z);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      for (const v of h ? h.visitors : this.idle) {
        // on the stairs between two storeys, out of sight
        if (v.gone || v.floor !== f || v.climb > 0) continue;
        paintVisitor(g, L.x(v.x, WALK_Z), L.y(0, WALK_Z), TALL * s, { kind: v.kind, look: v.look, face: v.at ? (v.at.x >= v.x ? 1 : -1) : v.face, phase: v.phase, walking: v.wait <= 0, beam: calm ? Math.min(v.beam, 0.01) : v.beam, t: this.t }, v.id * 7919 + v.look);
      }
    });
    if (!h) return;
    // a button over each visitor who wants something
    const want = new Set<number>();
    for (const v of h.visitors) {
      const wish = !!v.wish && !v.met && !v.guided, q = v.question && !v.answered && !!v.at;
      if (v.gone || v.leaving || !v.at || v.climb > 0 || (!wish && !q)) continue;
      want.add(v.id);
      let b = this.asks.get(v.id);
      if (!b) {
        b = document.createElement('button');
        b.className = 'visitor-ask';
        b.dataset.visitor = String(v.id);
        b.textContent = wish ? v.wish!.short : '?';
        b.setAttribute('aria-label', wish ? `A visitor looks for ${v.wish!.text}: show the way` : 'A visitor asks who painted this');
        this.bld.querySelector(`.storey[data-floor="${v.floor}"]`)?.append(b);
        this.asks.set(v.id, b);
      }
      const L = lens(this.places[v.floor]!.h, this.phone), s = L.sc(WALK_Z);
      b.style.setProperty('--l', String(PIL + L.x(v.x, WALK_Z)));
      b.style.setProperty('--t', String(L.y(0, WALK_Z) - TALL * s - 2));
    }
    for (const [id, b] of this.asks) if (!want.has(id)) { b.remove(); this.asks.delete(id); }
    // frames a child bumped hang askew until straightened
    const crooked = [...h.crooked].sort().join();
    if (crooked !== this.crookedWas) {
      this.crookedWas = crooked;
      for (const el of this.bld.querySelectorAll<HTMLElement>('[data-thing]')) el.classList.toggle('crooked', h.crooked.has(el.dataset.thing!));
    }
  }

  private hud(): void {
    const box = `Box ${this.host.box()}`;
    if (this.boxChip.textContent !== box) this.boxChip.textContent = box;
    const h = this.hour;
    if (!h) { this.clock.hidden = true; return; }
    const left = Math.max(0, Math.ceil(h.length - h.t)), inside = h.visitors.filter((v) => !v.gone).length;
    const txt = h.closing ? 'Closing time' : `Open · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} · ${inside} ${inside === 1 ? 'visitor' : 'visitors'}`;
    if (this.clock.textContent !== txt) this.clock.textContent = txt;
    this.clock.hidden = false;
  }
}

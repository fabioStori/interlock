// The museum is the start of the game: a cross-section of a building, like a doll's house, that grows room by room.
// Click a room to go into it, click a thing to use it, and Back (or a click outside it) to see the whole building again.
// Every way to play is a thing in it: the easel holds the campaign, the sketching stand Arcade, the calendar the daily
// challenge, the workbench Custom, the stool the tutorial, and a friend comes in at the front door to play along.
// The studio table opens Restoration; a hung painting shows its label; the catalogue desk opens the gallery card;
// the mailbox holds the patron's letters; the collections board shows how each collection is going.
// After a campaign, the bell by the door opens the museum for an hour: visitors walk in, and a click helps them.
import type { Art } from '../core/campaign';
import { COLLECTIONS } from '../core/collections';
import { sounds, unlockAudio } from '../audio/sounds';
import { quality } from '../view/quality';
import { drawVisitor } from './figures';
import { answer, audience, closeNow, crowd, guide, over, startHour, straighten, talked, tickHour, type Hour, type Tally, type Visitor } from './visitors';
import type { TalkResult } from './talk';
import { buildWorld, CEILING, COSTS, roomAt, type Building, type Mode, type Plan, type Room, type Thing, type World } from './world';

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

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** The collections, for what visitors come looking for. */
const THEMES = COLLECTIONS.filter((c) => c.tag).map((c) => ({ name: c.name, tag: c.tag!, artist: c.kind === 'Artist' }));
const calmNow = () => document.body.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Heights in units: the roof, a floor with its slab, and the street. */
const ROOF = 26, STOREY = CEILING + 6, STREET = 16, HEIGHT = ROOF + STOREY * 2 + STREET;
/** Room-wall colours: the hall, the studio and the rest by name; collection rooms take TONES in turn. */
const TONES = 6;

export class Museum {
  private readonly host: MuseumHost;
  private root: HTMLElement | null = null;
  private view!: HTMLElement;
  private bld!: HTMLElement;
  private title!: HTMLElement;
  private whole!: HTMLButtonElement;
  private boxChip!: HTMLElement;
  private clock!: HTMLElement;
  private toast!: HTMLElement;
  private world: World = buildWorld({ all: [], hung: new Set() });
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
  /** Units cut from the top when nothing stands upstairs. */
  private lift = 0;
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
  private toastTimer = 0;

  constructor(host: MuseumHost) {
    this.host = host;
    addEventListener('keydown', (e) => this.key(e));
    addEventListener('resize', () => { if (this.opened) this.fit(false); });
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
    this.render();
    this.fit(false);
    this.focusHere();
    this.last = performance.now();
    this.loop(this.last);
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
    document.body.classList.remove('in-museum');
  }

  /** Back from a card shown over the museum. */
  resume(): void {
    if (!this.opened) return;
    this.paused = false;
    this.root!.inert = false;
    this.render();
    this.fit(false);
    this.last = performance.now();
    cancelAnimationFrame(this.raf);
    this.loop(this.last);
    this.focusHere();
  }

  private pause(): void {
    this.paused = true;
    this.root!.inert = true;
    cancelAnimationFrame(this.raf);
  }

  private build(): void {
    if (this.root) return;
    const root = document.createElement('div');
    root.id = 'museum-world';
    root.hidden = true;
    root.innerHTML = `<header class="museum-hud"><button class="quiet" id="museum-whole" hidden>Whole building</button><h2 class="museum-title" aria-live="polite"></h2>
        <span class="museum-box" title="The donation box"></span><button class="quiet" data-guide>Guide</button><button class="quiet" id="prefs">Settings</button></header>
      <div class="museum-clock" hidden></div>
      <div class="bld-view"><div class="bld"></div></div>
      <div class="museum-toast" role="status" hidden></div>`;
    document.body.append(root);
    this.root = root;
    this.view = root.querySelector('.bld-view')!;
    this.bld = root.querySelector('.bld')!;
    this.title = root.querySelector('.museum-title')!;
    this.whole = root.querySelector('#museum-whole')!;
    this.boxChip = root.querySelector('.museum-box')!;
    this.clock = root.querySelector('.museum-clock')!;
    this.toast = root.querySelector('.museum-toast')!;
    root.querySelector<HTMLElement>('[data-guide]')!.onclick = () => this.host.guide();
    root.querySelector<HTMLElement>('#prefs')!.onclick = () => { sounds.pick(); this.host.prefs(); };
    this.whole.onclick = () => this.enter(null);
    // a drag is not a click: the click that ends it is swallowed before anything hears it
    this.view.addEventListener('click', (e) => { if (this.dragged) { this.dragged = false; e.stopPropagation(); e.preventDefault(); } }, true);
    // a click on the sky, the street or the gaps steps back out to the whole building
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
    });
    this.view.addEventListener('focusin', (e) => this.show(e.target as HTMLElement));
  }

  /** The world from what is saved, and the building drawn from it. */
  private render(): void {
    const hung = this.host.hung();
    const themes = COLLECTIONS.filter((c) => c.tag).map((c) => ({ id: c.id, name: c.name, tag: c.tag!, upstairs: c.kind !== 'Artist' }));
    this.world = buildWorld({ all: this.host.art, hung: new Set(Object.keys(hung)), newest: Object.keys(hung), themes, won: new Set(this.host.won()), salon: this.host.salon(), built: this.host.built() });
    if (this.room && !this.roomOf(this.room)) this.room = null;
    const width = Math.max(...this.world.floors.map((p) => p.width));
    this.bld.style.setProperty('--bw', String(width));
    const climb = this.world.floors[1]!.rooms.some((r) => !r.sheet);
    // with nothing upstairs at all, no empty sky over the roof
    this.lift = this.world.floors[1]!.rooms.length ? 0 : STOREY;
    this.bld.style.setProperty('--bh', String(HEIGHT - this.lift));
    const floors = this.world.floors.map((p, f) => `<div class="storey${f && !climb ? ' attic' : ''}" data-floor="${f}" style="--top:${ROOF + (1 - f) * STOREY - this.lift};--fw:${p.width}">
      ${p.rooms.map((r) => this.roomHtml(p, r, f)).join('')}
      <canvas class="visitors" aria-hidden="true"></canvas></div>`).join('');
    this.bld.innerHTML = `<div class="bld-in"><div class="roof" style="--top:${climb ? 0 : ROOF + STOREY - 26 - this.lift};--fw:${(climb ? this.world.floors[1]! : this.world.floors[0]!).width}"><span class="roof-sign">Interlock</span></div>${floors}<div class="street" style="--top:${ROOF + STOREY * 2 - this.lift}"></div></div>`;
    this.canvases = [...this.bld.querySelectorAll<HTMLCanvasElement>('canvas.visitors')];
    this.asks.clear();
    this.crookedWas = '';
    this.hud();
    this.mark();
  }

  private roomHtml(p: Plan, r: Room, f: number): string {
    const things = p.things.filter((t) => t.x >= r.x && t.x < r.x + r.w);
    const tone = r.tone !== undefined ? ` tone-${r.tone % TONES}` : '';
    return `<section class="room room-${r.sheet ? 'sheet' : r.id.startsWith('room:') ? 'collection' : r.id}${tone}" data-room="${esc(r.id)}" style="--x:${r.x};--w:${r.w}" aria-label="${esc(r.name)}">
      <div class="room-in">${r.sheet ? '<div class="scaffold"></div>' : `<div class="lamp"></div>`}${things.map((t) => this.thingHtml(t, r)).join('')}</div>
      <h3 class="room-name">${esc(r.name)}</h3>
      <button class="room-enter" data-enter="${esc(r.id)}" aria-label="Go into ${esc(r.name.replace(/^The /, 'the '))}${f ? ', upstairs' : ''}"></button></section>`;
  }

  private thingHtml(t: Thing, r: Room): string {
    const style = `--x:${t.x - r.x - t.w / 2};--y:${t.y0};--w:${t.w};--h:${t.y1 - t.y0}`;
    const art = t.art ? this.host.art.find((a) => a.id === t.art) : undefined;
    const img = art ? `<img src="${this.host.base}${art.file}" alt="" loading="lazy" decoding="async" draggable="false">` : '';
    const inner = t.kind === 'painting' || (t.kind === 'slot' && art) ? `<span class="frame${this.host.hung()[t.art!] === 'gold' ? ' gold' : ''}">${img}</span>`
      : t.kind === 'board' ? this.boardHtml()
      : t.kind === 'build' ? `<span class="sign"><b>${esc(t.action)}</b><small>${COSTS[t.builds!]} from the donation box</small></span>`
      : '';
    if (!t.action) return `<div class="thing t-${t.kind}" style="${style}" aria-hidden="true">${inner}</div>`;
    const name = art ? `${t.action}: ${art.title}` : t.action;
    const lit = (t.kind === 'mailbox' && this.host.mail().sealed) || (t.kind === 'table' && this.host.ready()) || (t.kind === 'bell' && !this.hour && this.host.doors());
    const id = t.mode ?? DOM_ID[t.id], tag = this.tag(t);
    return `<button class="thing t-${t.kind}${t.mode ? ' play' : ''}${lit ? (t.kind === 'mailbox' ? ' has' : ' ready') : ''}"${id ? ` id="${id}"` : ''} data-thing="${esc(t.id)}" style="${style}" aria-label="${esc(t.mode && tag ? `${name}. ${tag}` : name)}">${inner}<span class="thing-tag" aria-hidden="true">${esc(tag)}</span></button>`;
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
      case 'bell': return h ? 'Close the doors' : this.host.doors() ? 'Ring to open' : 'Bell';
      case 'board': return 'Collections';
      case 'desk': return 'Catalogue';
      case 'stairs': return t.to ? 'Upstairs' : 'Downstairs';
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
    this.whole.hidden = !this.room;
    this.title.textContent = this.room ? this.roomOf(this.room)?.room.name ?? '' : 'Your museum';
  }

  private focusHere(): void {
    const first = this.room ? this.bld.querySelector<HTMLElement>(`.room.here .thing[data-thing]`) : this.bld.querySelector<HTMLElement>('[data-thing="easel"]');
    (first ?? this.whole).focus({ preventScroll: true });
  }

  /** The scale and camera for the whole building, or for the room gone into. */
  private fit(animate: boolean): void {
    const before = animate ? this.bld.getBoundingClientRect() : null;
    const vw = this.view.clientWidth, vh = this.view.clientHeight, top = (this.root!.querySelector('.museum-hud') as HTMLElement).offsetHeight;
    const width = Math.max(...this.world.floors.map((p) => p.width)), pad = 12;
    const at = this.room ? this.roomOf(this.room) : null;
    let u: number;
    // a room fills the screen; on a narrow phone it stays big enough to read, and is dragged sideways
    if (at) { const fitW = (vw - pad * 2) / at.room.w, fitH = (vh - top - pad * 2) / (STOREY + 8); u = vw < 640 ? Math.max(fitW, Math.min(fitH, 2)) : Math.min(fitW, fitH); }
    // the whole building fits the screen, all of it: a tap or a spread goes into a room to see it close
    else u = Math.min((vh - top - pad * 2) / (HEIGHT - this.lift), (vw - pad * 2) / width);
    this.u = Math.max(0.2, u);
    // big enough, the whole building shows what each thing is without a hover
    this.root!.classList.toggle('roomy', !at && this.u >= 1.45);
    this.bld.style.setProperty('--u', String(this.u));
    // how far the camera may go: a building smaller than the screen stays in its middle
    const cw = width * this.u, ch = (HEIGHT - this.lift) * this.u, c = this.cam;
    [c.x0, c.x1] = cw <= vw - pad * 2 ? [(vw - cw) / 2, (vw - cw) / 2] : [vw - pad - cw, pad];
    [c.y0, c.y1] = ch <= vh - top - pad * 2 ? [top + (vh - top - ch) / 2, top + (vh - top - ch) / 2] : [vh - pad - ch, top + pad];
    let x: number, y: number;
    if (at) {
      // the room in the middle of the screen; one wider than a phone shows its left end first
      const rw = at.room.w * this.u;
      x = rw > vw - pad * 2 ? pad - at.room.x * this.u : vw / 2 - (at.room.x + at.room.w / 2) * this.u;
      y = (vh + top) / 2 - (ROOF + (1 - at.floor) * STOREY - this.lift + STOREY / 2) * this.u;
      // a room at the end of the building may still stand in the middle of the screen
      c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y);
    } else { x = c.x1; y = (c.y0 + c.y1) / 2; }
    this.place(x, y);
    this.sizeCanvases();
    if (before) this.glide(before);
  }

  /** Puts the building where the camera says, kept inside its bounds. */
  private place(x: number, y: number): void {
    const c = this.cam;
    c.x = Math.min(c.x1, Math.max(c.x0, x));
    c.y = Math.min(c.y1, Math.max(c.y0, y));
    this.bld.style.transform = `translate(${c.x}px, ${c.y}px)`;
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
    // dragged in a room: the room left in the middle of the screen is the one gone into
    const here = this.bld.querySelector<HTMLElement>('.room.here')?.getBoundingClientRect();
    const near = here ? this.roomUnder(this.view.clientWidth / 2, here.top + here.height / 2) : null; // along the same floor
    if (near && near !== this.room) this.enter(near);
    else { const at = this.roomOf(this.room); if (at && at.room.w * this.u <= this.view.clientWidth - 24) this.fit(true); }
  }

  /** The wheel or a trackpad: sideways moves along, up goes into the room under the pointer, down steps back out. */
  private wheeled(e: WheelEvent): void {
    if (this.paused) return;
    e.preventDefault();
    const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { this.bld.classList.remove('glide'); this.place(this.cam.x - e.deltaX * k, this.cam.y); return; }
    const now = performance.now();
    if (now < this.wheel.until) return;
    this.wheel.acc += e.deltaY * k * (e.ctrlKey ? 4 : 1);
    if (Math.abs(this.wheel.acc) < 60) return;
    const inward = this.wheel.acc < 0;
    this.wheel = { acc: 0, until: now + 450 };
    if (inward) { const into = this.roomUnder(e.clientX, e.clientY); if (into && into !== this.room) this.enter(into); }
    else if (this.room) this.enter(null);
  }

  /** A thing focused off the screen (the keys, a controller) brings the camera to it. */
  private show(el: HTMLElement): void {
    if (this.drag || !el.closest('.thing')) return;
    const r = el.getBoundingClientRect(), vw = this.view.clientWidth, vh = this.view.clientHeight, top = (this.root!.querySelector('.museum-hud') as HTMLElement).offsetHeight;
    let dx = 0, dy = 0;
    if (r.left < 12) dx = 12 - r.left; else if (r.right > vw - 12) dx = vw - 12 - r.right;
    if (r.top < top + 12) dy = top + 12 - r.top; else if (r.bottom > vh - 12) dy = vh - 12 - r.bottom;
    if (!dx && !dy) return;
    const from = this.bld.getBoundingClientRect();
    this.place(this.cam.x + dx, this.cam.y + dy);
    this.glide(from);
  }

  private sizeCanvases(): void {
    const ratio = quality.light ? 1 : Math.min(2, devicePixelRatio || 1);
    this.canvases.forEach((c, f) => {
      const w = this.world.floors[f]!.width * this.u, h = CEILING * this.u;
      c.width = Math.max(1, Math.round(w * ratio)); c.height = Math.max(1, Math.round(h * ratio));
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
    const room = roomAt(this.world.floors[floor]!, t.x).id;
    if (!t.mode && room !== this.room) this.enter(room);
    this.act(t);
  }

  private act(t: Thing): void {
    if (this.paused || !this.opened) return;
    if (t.kind === 'stairs') { const other = this.world.floors[t.to!]!.rooms.find((r) => !r.sheet); if (other) this.enter(other.id); return; }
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
    else if (t.kind === 'bell') { if (this.hour) this.endHour(); else if (this.host.doors()) this.ring(); else this.say('The bell rings again after your next campaign.'); }
    else if (t.mode) this.host.play(t.mode);
  }

  /** Builds a room with donations, and goes into it. */
  private raise(room: Building): void {
    if (!this.host.build(room)) { this.say(`The donation box holds ${this.host.box()} of the ${COSTS[room]} it takes. Visitors give during an opening hour.`); return; }
    sounds.cash();
    this.render();
    this.room = null;
    this.enter(room === 'salon' ? 'salon' : 'lecture');
  }

  /** The words under the bell and the lectern, which change as the doors open and close. */
  private retag(): void {
    for (const t of this.world.floors.flatMap((p) => p.things)) {
      if (t.kind !== 'bell' && t.kind !== 'lectern') continue;
      const el = this.bld.querySelector(`[data-thing="${t.id}"] .thing-tag`);
      if (el) el.textContent = this.tag(t);
    }
  }

  /** A short line at the bottom of the screen. */
  private say(text: string): void {
    this.toast.textContent = text;
    this.toast.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => { this.toast.hidden = true; }, 3200);
  }

  /** The bell rings and the doors open: visitors start to come in. */
  private ring(): void {
    const hung = Object.keys(this.host.hung()).length;
    this.hour = startHour(crowd(hung, this.world.floors[0]!.links.length), this.host.restored());
    sounds.bell();
    this.root!.classList.add('open-hour');
    this.retag();
    this.hud();
  }

  /** The hour is over, by the clock or the bell: the tally, then the museum again. */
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
    // the museum is the start: Escape steps out of a room, and no further
    if (!this.opened || this.paused || e.key !== 'Escape' || !this.room || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    this.enter(null);
  }

  private loop(now: number): void {
    if (!this.opened || this.paused) return;
    this.raf = requestAnimationFrame((n) => this.loop(n));
    // a slow device draws few frames: the hour keeps its pace, in small steps, but a long stall is not made up
    let dt = Math.min(0.25, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.t += dt;
    const h = this.hour;
    if (!h) return;
    while (dt > 0) {
      const step = Math.min(0.05, dt);
      dt -= step;
      for (const e of tickHour(h, step, this.world, this.find, THEMES, Math.random)) {
        if (e.kind === 'beam') sounds.glint();
        else if (e.kind === 'bump') sounds.drop();
      }
      if (over(h)) { this.endHour(); return; }
    }
    this.draw();
    this.hud();
  }

  /** The visitors over each floor, and a button over each who could use help. */
  private draw(): void {
    const calm = calmNow(), h = this.hour, ratio = this.canvases[0] ? this.canvases[0].width / Math.max(1, this.world.floors[0]!.width * this.u) : 1;
    this.canvases.forEach((c, f) => {
      const g = c.getContext('2d')!;
      g.clearRect(0, 0, c.width, c.height);
      for (const v of h?.visitors ?? []) {
        if (v.gone || v.floor !== f) continue;
        drawVisitor(g, v.x * this.u * ratio, c.height, this.u * ratio, { kind: v.kind, look: v.look, face: v.at ? (v.at.x >= v.x ? 1 : -1) : v.face, phase: v.phase, walking: v.wait <= 0, beam: calm ? Math.min(v.beam, 0.01) : v.beam, bubble: '', t: this.t });
      }
    });
    if (!h) return;
    // a button over each visitor who wants something
    const want = new Set<number>();
    for (const v of h.visitors) {
      const wish = !!v.wish && !v.met && !v.guided, q = v.question && !v.answered && !!v.at;
      if (v.gone || v.leaving || !v.at || (!wish && !q)) continue;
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
      b.style.setProperty('--x', String(v.x));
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

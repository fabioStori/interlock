// The museum between campaigns: a side view to walk through with a tap, keys or a controller.
// The studio table opens Restoration; a hung painting shows its label; the front door goes back to the menu.
import type { Art } from '../core/campaign';
import { sounds, unlockAudio } from '../audio/sounds';
import { quality } from '../view/quality';
import { drawCurator, drawFront, drawScene, frame, type View } from './scene';
import { buildWorld, nearest, roomAt, standAt, thingAt, type Thing, type World } from './world';
import { walk, walker, type Walker } from './walker';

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
  /** Back to the menu. */
  leave: () => void;
}

const A = 0, START = 9, LEFT = 14, RIGHT = 15, DEAD = 0.3;
const coarse = () => matchMedia('(pointer: coarse)').matches;

export class Museum {
  private readonly host: MuseumHost;
  private root: HTMLElement | null = null;
  private canvas!: HTMLCanvasElement;
  private g!: CanvasRenderingContext2D;
  private use!: HTMLButtonElement;
  private roomName!: HTMLElement;
  private world: World = buildWorld([]);
  private me: Walker = walker(0);
  private view: View = { w: 1, h: 1, s: 1, floor: 1, cam: 0 };
  private readonly images = new Map<string, HTMLImageElement>();
  private opened = false;
  private paused = false;
  private raf = 0;
  private last = 0;
  private t = 0;
  private held = { left: false, right: false };
  private padWas: boolean[] = [];
  /** Something tapped, used on arriving. */
  private pending: string | null = null;
  private near: Thing | null = null;
  /** A thing pressed while standing at it: used once the press is over. */
  private pressed: Thing | null = null;
  private turn = 1;
  private squash = 0;
  private wasMoving = false;
  private blinkAt = 3;
  private lastRoom = '';
  /** Where the curator stood, so coming back finds them there. */
  private stood: { x: number; face: 1 | -1; cam: number } | null = null;

  constructor(host: MuseumHost) {
    this.host = host;
    addEventListener('keydown', (e) => this.key(e, true));
    addEventListener('keyup', (e) => this.key(e, false));
    addEventListener('resize', () => { if (this.opened) this.fit(); });
  }

  get isOpen(): boolean { return this.opened; }

  open(): void {
    unlockAudio();
    this.build();
    const hung = this.host.hung();
    this.world = buildWorld(this.host.art.filter((a) => hung[a.id]).map((a) => ({ id: a.id, title: a.title, w: a.w, h: a.h })));
    const at = Math.min(this.stood?.x ?? this.world.start, this.world.width - 8);
    this.me = walker(at);
    this.me.face = this.stood?.face ?? 1;
    this.turn = this.me.face;
    this.pending = null;
    this.opened = true;
    this.paused = false;
    this.root!.hidden = false;
    document.body.classList.add('in-museum');
    this.fit();
    this.view.cam = this.stood ? Math.max(Math.min(this.stood.cam, this.camFor(this.me.face) + 40), this.camFor(this.me.face) - 40) : this.camFor(1);
    this.lastRoom = '';
    this.loop(performance.now());
    this.canvas.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.opened) return;
    this.stood = { x: this.me.x, face: this.me.face, cam: this.view.cam };
    this.opened = false;
    cancelAnimationFrame(this.raf);
    if (this.root) this.root.hidden = true;
    document.body.classList.remove('in-museum');
  }

  /** Back from a card shown over the museum. */
  resume(): void {
    if (!this.opened) return;
    this.paused = false;
    this.root!.inert = false;
    this.last = performance.now();
    cancelAnimationFrame(this.raf);
    this.loop(this.last);
    this.canvas.focus({ preventScroll: true });
  }

  private pause(): void {
    this.paused = true;
    this.held = { left: false, right: false };
    this.me.v = 0; this.me.target = null; this.pending = null;
    this.root!.inert = true;
    cancelAnimationFrame(this.raf);
  }

  private build(): void {
    if (this.root) return;
    const root = document.createElement('div');
    root.id = 'museum-world';
    root.hidden = true;
    root.innerHTML = `<canvas class="museum-canvas" tabindex="0" aria-label="The museum. Walk with the arrow keys or by tapping the floor; use what is near with E or Enter."></canvas>
      <header class="museum-hud"><button class="quiet" id="museum-leave">Menu</button><b class="museum-room" aria-live="polite"></b>
        <nav class="museum-go" aria-label="Walk to"><button class="quiet" data-go="door">Door</button><button class="quiet" data-go="table">Table</button><button class="quiet" data-go="collection">Paintings</button></nav></header>
      <button class="museum-use" id="museum-use" hidden></button>`;
    document.body.append(root);
    this.root = root;
    this.canvas = root.querySelector('canvas')!;
    this.g = this.canvas.getContext('2d')!;
    this.use = root.querySelector('#museum-use')!;
    this.roomName = root.querySelector('.museum-room')!;
    root.querySelector<HTMLElement>('#museum-leave')!.onclick = () => this.host.leave();
    this.use.onclick = () => { if (this.near) this.act(this.near); };
    for (const b of root.querySelectorAll<HTMLElement>('[data-go]')) b.onclick = () => this.goTo(b.dataset.go!);
    this.canvas.addEventListener('pointerdown', (e) => this.tap(e));
    this.canvas.addEventListener('pointerup', () => { const t = this.pressed; this.pressed = null; if (t) this.afterClick(t); });
    this.canvas.addEventListener('pointercancel', () => { this.pressed = null; });
  }

  private fit(): void {
    const r = this.root!.getBoundingClientRect(), ratio = quality.light ? 1 : Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(r.width * ratio);
    this.canvas.height = Math.round(r.height * ratio);
    const f = frame(this.canvas.width, this.canvas.height);
    this.view = { ...this.view, w: this.canvas.width, h: this.canvas.height, s: f.s, floor: f.floor };
  }

  /** Where the camera wants to be: the curator a little behind the middle, so there is more to see ahead. */
  private camFor(face: number): number {
    const span = this.view.w / this.view.s;
    if (this.world.width <= span) return (this.world.width - span) / 2;
    return Math.max(0, Math.min(this.world.width - span, this.me.x - span / 2 + face * span * 0.12));
  }

  private goTo(what: string): void {
    const t = what === 'collection' ? this.world.things.find((x) => x.kind === 'painting') : this.world.things.find((x) => x.id === what);
    if (t) { this.me.target = standAt(t, this.me.x); this.pending = null; }
    else if (what === 'collection') { const r = this.world.rooms.find((x) => x.id === 'collection')!; this.me.target = r.x + r.w / 2; }
    this.canvas.focus({ preventScroll: true });
  }

  private tap(e: PointerEvent): void {
    if (this.paused) return;
    e.preventDefault();
    this.canvas.focus({ preventScroll: true });
    const r = this.canvas.getBoundingClientRect(), k = this.canvas.width / r.width;
    const wx = this.view.cam + (e.clientX - r.left) * k / this.view.s, wy = (this.view.floor - (e.clientY - r.top) * k) / this.view.s;
    const t = thingAt(this.world, wx, wy);
    if (t) {
      // a thing tapped: walk there and use it, except the door, which only shows how to leave
      this.me.target = standAt(t, this.me.x);
      this.pending = t.kind === 'door' ? null : t.id;
      if (this.pending && Math.abs(this.me.target - this.me.x) < 1) { this.me.target = null; this.pending = null; this.pressed = t; }
    } else { this.me.target = Math.max(4, Math.min(this.world.width - 4, wx)); this.pending = null; }
  }

  private key(e: KeyboardEvent, down: boolean): void {
    if (!this.opened || this.paused) return;
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') { this.held.left = down; e.preventDefault(); return; }
    if (k === 'arrowright' || k === 'd') { this.held.right = down; e.preventDefault(); return; }
    if (!down) return;
    const onButton = (document.activeElement as HTMLElement | null)?.closest('#museum-world button');
    if ((k === 'e' || ((k === 'enter' || k === ' ') && !onButton)) && this.near) { e.preventDefault(); this.act(this.near); }
    if (k === 'escape') { e.preventDefault(); this.host.leave(); }
  }

  /** Uses a thing once the click that follows a press has gone by, so it cannot land on the card that opens. */
  private afterClick(t: Thing): void {
    let done = false;
    const go = () => { if (done) return; done = true; removeEventListener('click', swallow, true); this.act(t); };
    const swallow = (e: Event) => { e.stopPropagation(); e.preventDefault(); setTimeout(go, 0); };
    addEventListener('click', swallow, true);
    setTimeout(go, 350);
  }

  private act(t: Thing): void {
    if (this.paused || !this.opened) return;
    this.pending = null;
    sounds.pick();
    if (t.kind === 'table') { this.pause(); this.host.restore(() => this.resume()); }
    else if (t.kind === 'painting' && t.art) { this.pause(); this.host.label(t.art, () => this.resume()); }
    else if (t.kind === 'door') this.host.leave();
  }

  private pad(): number {
    const p = [...(navigator.getGamepads?.() ?? [])].find((x) => x && x.connected);
    if (!p) return 0;
    const down = Array.from(p.buttons, (b) => b.pressed || b.value > 0.5), pressed = (i: number) => !!down[i] && !this.padWas[i];
    const ax = Math.abs(p.axes[0] ?? 0) > DEAD ? p.axes[0]! : 0;
    if (pressed(A) && this.near) this.act(this.near);
    else if (pressed(START)) this.host.leave();
    this.padWas = down;
    return down[LEFT] ? -1 : down[RIGHT] ? 1 : ax;
  }

  private loop(now: number): void {
    if (!this.opened || this.paused) return;
    this.raf = requestAnimationFrame((n) => this.loop(n));
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.t += dt;
    const stick = this.pad();
    if (!this.opened || this.paused) return;
    const dir = (this.held.right ? 1 : 0) - (this.held.left ? 1 : 0) || stick;
    const step = Math.floor(this.me.phase);
    const arrived = walk(this.me, dt, dir, 4, this.world.width - 4);
    if (Math.floor(this.me.phase) !== step) sounds.step();
    const moving = Math.abs(this.me.v) > 4;
    if (this.wasMoving && !moving) this.squash = 0.07;
    this.wasMoving = moving;
    this.squash = Math.max(0, this.squash - dt * 0.4);
    this.turn += Math.max(-1, Math.min(1, this.me.face - this.turn)) * Math.min(1, dt * 12);
    this.near = nearest(this.world, this.me.x);
    if (arrived && this.pending) {
      const t = this.world.things.find((x) => x.id === this.pending);
      if (t && this.near?.id === t.id) { this.act(t); return; }
      this.pending = null;
    }
    this.view.cam += (this.camFor(this.me.face) - this.view.cam) * Math.min(1, dt * 3.5);
    this.loadNear();
    this.draw();
    this.hud();
  }

  /** The paintings near the camera are loaded as it comes to them. */
  private loadNear(): void {
    const span = this.view.w / this.view.s;
    for (const t of this.world.things) {
      if (t.kind !== 'painting' || this.images.has(t.art!) || t.x < this.view.cam - span || t.x > this.view.cam + span * 2) continue;
      const a = this.host.art.find((x) => x.id === t.art), img = new Image();
      img.decoding = 'async';
      if (a) img.src = this.host.base + a.file;
      this.images.set(t.art!, img);
    }
  }

  private draw(): void {
    const calm = document.body.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const look = { images: this.images, hung: this.host.hung(), near: this.near, ready: this.host.ready(), t: this.t, light: quality.light, calm };
    drawScene(this.g, this.world, this.view, look);
    if (this.t > this.blinkAt + 0.14) this.blinkAt = this.t + 2.5 + Math.random() * 3;
    const x = (this.me.x - this.view.cam) * this.view.s;
    drawCurator(this.g, x, this.view.floor, this.view.s, { phase: this.me.phase, pace: Math.min(1, Math.abs(this.me.v) / 125), turn: this.turn, blink: this.t > this.blinkAt, squash: calm ? 0 : this.squash, t: this.t });
    drawFront(this.g, this.world, this.view);
  }

  private hud(): void {
    const room = roomAt(this.world, this.me.x);
    if (room.id !== this.lastRoom) { this.lastRoom = room.id; this.roomName.textContent = room.name; if (this.t > 0.5) sounds.room(); }
    const t = this.near;
    if (!t) { this.use.hidden = true; this.use.dataset.thing = ''; return; }
    const ready = this.host.ready();
    const text = t.kind === 'table' ? `Restore<small>${ready ? `${ready} ${ready === 1 ? 'step' : 'steps'} ready` : 'No step ready yet'}</small>` : t.kind === 'painting' ? `Read the label<small>${this.title(t.art!)}</small>` : t.action;
    const sign = coarse() ? '' : '<kbd>E</kbd>';
    const html = sign + text;
    if (this.use.dataset.thing !== t.id || this.use.dataset.ready !== String(ready)) { this.use.innerHTML = html; this.use.dataset.thing = t.id; this.use.dataset.ready = String(ready); }
    this.use.hidden = false;
    const r = this.canvas.getBoundingClientRect(), k = r.width / this.view.w;
    const px = (t.x - this.view.cam) * this.view.s * k, py = (this.view.floor - (Math.max(t.y1, 40) + 5) * this.view.s) * k;
    const bw = this.use.offsetWidth, bh = this.use.offsetHeight;
    this.use.style.left = `${Math.max(6, Math.min(r.width - bw - 6, px - bw / 2))}px`;
    this.use.style.top = `${Math.max(56, Math.min(r.height - bh - 6, py - bh))}px`;
  }

  private title(id: string): string {
    const a = this.host.art.find((x) => x.id === id);
    return a ? a.title.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`) : '';
  }
}

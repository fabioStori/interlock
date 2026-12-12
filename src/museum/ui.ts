// The museum between campaigns: a side view to walk through with a tap, keys or a controller.
// The studio table opens Restoration; a hung painting shows its label; the catalogue desk opens the gallery card;
// the mailbox holds the patron's letters; the stairs lead to the rooms upstairs; the front door goes back to the menu.
// In the great hall, paintings hang on a salon wall, its top row reached by jumping up the scaffolding.
// After a campaign, the bell by the door opens the museum for an hour: visitors walk in, and the curator helps them.
import type { Art } from '../core/campaign';
import { COLLECTIONS } from '../core/collections';
import { sounds, unlockAudio } from '../audio/sounds';
import { quality } from '../view/quality';
import { drawCurator, drawFront, drawScene, drawVisitor, frame, type View } from './scene';
import { answer, audience, closeNow, crowd, guide, over, startHour, straighten, talked, tickHour, type Hour, type Tally, type Visitor } from './visitors';
import type { TalkResult } from './talk';
import { buildWorld, find, nearest, PLANK, reaches, roomAt, standAt, thingAt, type Plan, type Reach, type Thing, type World } from './world';
import { drop, fall, jump, walk, walker, type Walker } from './walker';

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
  /** Paintings fully restored: visitors like them a little more. */
  restored: () => ReadonlySet<string>;
  /** "Who painted this?" about a painting, over the museum; back says if the answer was right, or null if left unanswered. */
  ask: (art: string, back: (right: boolean | null) => void) => void;
  /** The gallery talk at the lectern, for these listeners; open during the opening hour. back has how it went, or null if stopped. */
  talk: (listeners: readonly { kind: Visitor['kind']; look: number }[], open: boolean, back: (r: TalkResult | null) => void) => void;
  /** The opening hour is over: keep what was given, and show it, over the museum, if back is given. */
  hourOver: (tally: Tally, back: (() => void) | null) => void;
  /** Back to the menu. */
  leave: () => void;
}

const A = 0, B = 1, START = 9, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15, DEAD = 0.3;
/** Seconds the climb takes; the floor changes halfway, in the dark. */
const CLIMB = 0.5;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const coarse = () => matchMedia('(pointer: coarse)').matches;
/** The collections, for what visitors come looking for. */
const THEMES = COLLECTIONS.filter((c) => c.tag).map((c) => ({ name: c.name, tag: c.tag!, artist: c.kind === 'Artist' }));
/** How near a visitor must be to help them. */
const HELP = 12;
const calmNow = () => document.body.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Museum {
  private readonly host: MuseumHost;
  private root: HTMLElement | null = null;
  private canvas!: HTMLCanvasElement;
  private g!: CanvasRenderingContext2D;
  private use!: HTMLButtonElement;
  private roomName!: HTMLElement;
  private world: World = buildWorld([], new Set());
  private level = 0;
  private mail = { sealed: 0, waiting: 0 };
  /** What the use bubble shows now, so it is only written when it changes. */
  private shown = '';
  /** Climbing the stairs: time so far, and the floor it leads to. */
  private climb: { t: number; to: number; swapped: boolean } | null = null;
  /** Where to walk once on the other floor. */
  private after: string | null = null;
  private rooms!: HTMLElement;
  private roomBtn!: HTMLButtonElement;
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
  /** Where the curator is going, and what they must stand on there: the scaffolding is climbed or left on the way. */
  private goal: { x: number; from: Reach } | null = null;
  /** Paintings hung but not yet on the great hall's wall. */
  private spare = 0;
  private near: Thing | null = null;
  /** A thing pressed while standing at it: used once the press is over. */
  private pressed: Thing | null = null;
  private turn = 1;
  private squash = 0;
  private wasMoving = false;
  private blinkAt = 3;
  private lastRoom = '';
  /** The opening hour, while the doors are open. */
  private hour: Hour | null = null;
  /** A visitor near enough to help, who could use it. */
  private helping: Visitor | null = null;
  /** A visitor tapped, helped on arriving. */
  private seek: number | null = null;
  private clock!: HTMLElement;
  /** Where the curator stood, so coming back finds them there. */
  private stood: { x: number; face: 1 | -1; cam: number; level: number } | null = null;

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
    this.rebuild();
    this.level = this.stood?.level ?? 0;
    this.climb = null; this.after = null;
    const at = Math.min(this.stood?.x ?? this.world.start, this.plan.width - 8);
    this.me = walker(at);
    this.me.face = this.stood?.face ?? 1;
    this.goal = null;
    this.turn = this.me.face;
    this.pending = null;
    this.mail = this.host.mail();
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

  /** The world from what is saved: what hangs, the collections won, the great hall's wall. */
  private rebuild(): void {
    const hung = this.host.hung();
    const themes = COLLECTIONS.filter((c) => c.tag).map((c) => ({ id: c.id, name: c.name, tag: c.tag!, upstairs: c.kind !== 'Artist' }));
    const wall = this.host.salon();
    this.world = buildWorld(this.host.art, new Set(Object.keys(hung)), themes, new Set(this.host.won()), wall);
    this.spare = Object.keys(hung).filter((id) => !wall.includes(id)).length;
    // the door: ring the bell when the doors can open, close them during the hour, or leave
    const door = this.world.floors[0]!.things.find((t) => t.kind === 'door');
    if (door) door.action = this.hour ? 'Close the doors' : this.host.doors() ? 'Ring the bell' : 'Leave for the menu';
  }

  /** The bell rings and the doors open: visitors start to come in. */
  private ring(): void {
    const hung = Object.keys(this.host.hung()).length;
    this.hour = startHour(crowd(hung, this.world.floors[0]!.links.length), this.host.restored());
    sounds.bell();
    this.rebuild();
    this.shown = '';
  }

  /** The hour is over, by the clock or the curator closing the doors: the tally, then the museum again. */
  private endHour(quiet = false): void {
    const h = this.hour;
    if (!h) return;
    closeNow(h);
    this.hour = null; this.helping = null; this.seek = null;
    this.clock.hidden = true;
    if (quiet) { this.host.hourOver(h.tally, null); return; }
    sounds.complete();
    this.pause();
    this.host.hourOver(h.tally, () => this.resume());
  }

  /** What a visitor wants, and the curator gives it: the way to a painting, or an answer. */
  private help(v: Visitor): void {
    const h = this.hour;
    if (!h || this.paused) return;
    this.seek = null;
    if (v.wish && !v.met && !v.guided) {
      guide(h, v, this.world, this.find);
      v.guided = true;
      sounds.pick();
      this.shown = '';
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

  /** A visitor near the curator who could use some help. */
  private needsHelp(): Visitor | null {
    const h = this.hour;
    if (!h || this.climb || this.me.on === null || this.me.y > 6) return null;
    let best: Visitor | null = null, bestD = HELP;
    for (const v of h.visitors) {
      if (v.gone || v.leaving || v.floor !== this.level) continue;
      // helped while they stand at a painting, not stopped on their way
      const wants = !!v.at && ((v.wish && !v.met && !v.guided) || (v.question && !v.answered));
      const d = Math.abs(v.x - this.me.x);
      if (wants && d < bestD) { best = v; bestD = d; }
    }
    return best;
  }

  close(): void {
    if (!this.opened) return;
    // leaving during the hour closes the doors behind the last visitor
    this.endHour(true);
    // coming back finds the curator on the floor
    this.stood = { x: this.me.x, face: this.me.face, cam: this.view.cam, level: this.level };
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
    this.rebuild();
    this.mail = this.host.mail();
    this.shown = '';
    this.last = performance.now();
    cancelAnimationFrame(this.raf);
    this.loop(this.last);
    this.canvas.focus({ preventScroll: true });
  }

  private pause(): void {
    this.paused = true;
    this.held = { left: false, right: false };
    this.me.v = 0; this.me.target = null; this.pending = null; this.after = null; this.goal = null;
    this.rooms.hidden = true;
    this.root!.inert = true;
    cancelAnimationFrame(this.raf);
  }

  private build(): void {
    if (this.root) return;
    const root = document.createElement('div');
    root.id = 'museum-world';
    root.hidden = true;
    root.innerHTML = `<canvas class="museum-canvas" tabindex="0" aria-label="The museum. Walk with the arrow keys or by tapping the floor; use what is near with E or Enter."></canvas>
      <header class="museum-hud"><button class="quiet" id="museum-leave">Menu</button><button class="quiet museum-room" aria-haspopup="true" aria-expanded="false" title="Walk to a room"><span aria-live="polite"></span></button>
        <nav class="museum-go" aria-label="Walk to"><button class="quiet" data-go="door">Door</button><button class="quiet" data-go="table">Table</button><button class="quiet" data-go="collection">Paintings</button></nav></header>
      <div class="museum-rooms" hidden role="menu" aria-label="Rooms"></div>
      <div class="museum-clock" hidden></div>
      <button class="museum-use" id="museum-use" hidden></button>`;
    document.body.append(root);
    this.root = root;
    this.canvas = root.querySelector('canvas')!;
    this.g = this.canvas.getContext('2d')!;
    this.use = root.querySelector('#museum-use')!;
    this.roomBtn = root.querySelector('.museum-room')!;
    this.roomName = this.roomBtn.querySelector('span')!;
    this.rooms = root.querySelector('.museum-rooms')!;
    this.clock = root.querySelector('.museum-clock')!;
    this.roomBtn.onclick = () => this.roomList(this.rooms.hidden === true);
    root.querySelector<HTMLElement>('#museum-leave')!.onclick = () => this.host.leave();
    this.use.onclick = () => this.useNow();
    for (const b of root.querySelectorAll<HTMLElement>('[data-go]')) b.onclick = () => this.goTo(b.dataset.go!);
    this.canvas.addEventListener('pointerdown', (e) => { this.roomList(false); this.tap(e); });
    this.canvas.addEventListener('pointerup', () => { const t = this.pressed; this.pressed = null; if (t) this.afterClick(t); });
    this.canvas.addEventListener('pointercancel', () => { this.pressed = null; });
  }

  /** Uses what is at hand: a visitor to help first, or the thing near. */
  private useNow(): void {
    if (this.helping) this.help(this.helping);
    else if (this.near) this.act(this.near);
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
    const width = this.plan.width;
    if (width <= span) return (width - span) / 2;
    return Math.max(0, Math.min(width - span, this.me.x - span / 2 + face * span * 0.12));
  }

  /** The floor the curator is on. */
  private get plan(): Plan { return this.world.floors[this.level]!; }

  /** Walks to a thing or a room, by the stairs if it is on the other floor. */
  private goTo(what: string): void {
    this.roomList(false);
    const id = what === 'collection' ? (this.plan.things.find((x) => x.kind === 'painting') ?? this.world.floors.flatMap((p) => p.things).find((x) => x.kind === 'painting'))?.id ?? '' : what;
    const room = this.world.floors.findIndex((p) => p.rooms.some((r) => r.id === id));
    const at = find(this.world, id), floor = at ? at.floor : room;
    if (floor < 0) return;
    this.pending = null;
    if (floor !== this.level) {
      const stairs = this.plan.things.find((x) => x.kind === 'stairs' && x.to === floor)!;
      this.aim(stairs.x, 'floor'); this.pending = stairs.id; this.after = id;
    } else this.walkTo(id);
    this.canvas.focus({ preventScroll: true });
  }

  /** Walks to a thing or a room on this floor. */
  private walkTo(id: string): void {
    const t = this.plan.things.find((x) => x.id === id), r = this.plan.rooms.find((x) => x.id === id);
    if (t) this.aim(standAt(t, this.me.x), t.from ?? 'floor');
    else if (r) {
      // a room: by its plaque, if it has one
      const plaque = this.plan.things.find((x) => x.kind === 'plaque' && x.x > r.x && x.x < r.x + r.w);
      this.aim(plaque ? plaque.x : Math.min(r.x + 40, r.x + r.w / 2), 'floor');
    }
  }

  /** Sets off for a place, standing on the floor, the plank, or wherever the curator is. */
  private aim(x: number, from: Reach): void {
    this.goal = { x: Math.max(4, Math.min(this.plan.width - 4, x)), from };
    this.me.target = this.goal.x;
  }

  /** On the way to the goal: up the scaffolding a step at a time, or down off it, then along. */
  private route(): void {
    const g = this.goal, m = this.me, ledges = this.plan.ledges;
    if (!g || m.on === null) return;
    if (g.from === 'plank' && m.y < PLANK - 1) {
      const next = ledges[m.on + 1];
      if (!next) { this.goal = null; return; }
      if (Math.abs(m.x - next.up) < 1.5) { m.x = next.up; m.target = null; m.v = 0; jump(m); }
      else m.target = next.up;
      return;
    }
    if (g.from === 'floor' && m.on >= 0) { m.target = null; drop(m); return; }
    if (Math.abs(m.x - g.x) >= 0.6) m.target = g.x;
  }

  /** The goal is reached when the curator stands there, at a height that will do. */
  private get there(): boolean {
    const g = this.goal;
    return !!g && this.me.target === null && this.standing(g);
  }

  /** Standing at a goal now, on something that will do. */
  private standing(g: { x: number; from: Reach }): boolean {
    return this.me.on !== null && Math.abs(this.me.x - g.x) < 1 && (g.from === 'any' || reaches(g.from, this.me.y));
  }

  /** The list of rooms to walk to, from the room's name. */
  private roomList(show: boolean): void {
    if (!this.rooms) return;
    if (show) {
      const here = roomAt(this.plan, this.me.x).id;
      this.rooms.innerHTML = this.world.floors.map((p, i) => `<b>${i ? 'Upstairs' : 'Ground floor'}</b>${p.rooms.map((r) => `<button class="quiet" role="menuitem" data-room="${r.id}"${r.id === here && i === this.level ? ' aria-current="true"' : ''}>${esc(r.name)}</button>`).join('')}`).join('');
      for (const b of this.rooms.querySelectorAll<HTMLElement>('[data-room]')) b.onclick = () => this.goTo(b.dataset.room!);
    }
    this.rooms.hidden = !show;
    this.roomBtn.setAttribute('aria-expanded', String(show));
    if (show) this.rooms.querySelector<HTMLElement>('[aria-current]')?.focus({ preventScroll: true });
  }

  private tap(e: PointerEvent): void {
    if (this.paused) return;
    e.preventDefault();
    this.canvas.focus({ preventScroll: true });
    const r = this.canvas.getBoundingClientRect(), k = this.canvas.width / r.width;
    const wx = this.view.cam + (e.clientX - r.left) * k / this.view.s, wy = (this.view.floor - (e.clientY - r.top) * k) / this.view.s;
    if (this.climb) return;
    this.after = null; this.seek = null;
    // a visitor tapped: walk over to help them
    const v = this.hour?.visitors.find((x) => !x.gone && x.floor === this.level && Math.abs(x.x - wx) < 5 && wy < 34);
    if (v) { this.aim(v.x - Math.sign(v.x - this.me.x || 1) * 4, 'floor'); this.pending = null; this.seek = v.id; return; }
    const t = thingAt(this.plan, wx, wy);
    if (t) {
      // a thing tapped: walk there and use it, except the door when it leads out, which only shows how to leave
      this.aim(standAt(t, this.me.x), t.from ?? 'floor');
      this.pending = t.kind === 'door' && t.action === 'Leave for the menu' ? null : t.id;
      if (this.pending && this.goal && this.standing(this.goal)) { this.me.target = null; this.goal = null; this.pending = null; this.pressed = t; }
    } else {
      // empty wall above the plank: up onto it; anywhere else: on the floor
      const plank = this.plan.ledges.at(-1);
      this.aim(wx, plank && wy >= PLANK - 3 && wx >= plank.x0 && wx <= plank.x1 ? 'plank' : 'floor');
      this.pending = null;
    }
  }

  private key(e: KeyboardEvent, down: boolean): void {
    if (!this.opened || this.paused) return;
    const k = e.key.toLowerCase();
    if (k === 'escape' && down && !this.rooms.hidden) { e.preventDefault(); this.roomList(false); this.canvas.focus({ preventScroll: true }); return; }
    if (!this.rooms.hidden) return;
    if (k === 'arrowleft' || k === 'a') { this.held.left = down; if (down) this.goal = null; e.preventDefault(); return; }
    if (k === 'arrowright' || k === 'd') { this.held.right = down; if (down) this.goal = null; e.preventDefault(); return; }
    if (!down) return;
    const onButton = (document.activeElement as HTMLElement | null)?.closest('#museum-world button');
    if ((k === 'e' || ((k === 'enter' || k === ' ') && !onButton)) && (this.near || this.helping)) { e.preventDefault(); this.useNow(); }
    if (k === 'arrowup' || k === 'w') { e.preventDefault(); if (this.near?.kind === 'stairs' && this.near.to! > this.level) this.act(this.near); else this.hop(); }
    if (k === 'arrowdown' || k === 's') { e.preventDefault(); if (this.near?.kind === 'stairs' && this.near.to! < this.level) this.act(this.near); else this.down(); }
    if (k === 'escape') { e.preventDefault(); this.host.leave(); }
  }

  /** A jump, by hand. */
  private hop(): void {
    if (this.climb) return;
    this.goal = null; this.pending = null;
    jump(this.me);
  }

  /** Down off the scaffolding, by hand. */
  private down(): void {
    if (this.climb) return;
    this.goal = null; this.pending = null; this.me.target = null;
    drop(this.me);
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
    if (this.paused || !this.opened || this.climb) return;
    this.pending = null;
    if (t.kind === 'stairs') { this.climb = { t: 0, to: t.to!, swapped: false }; this.me.target = null; this.me.v = 0; sounds.room(); return; }
    sounds.pick();
    this.after = null;
    if (this.hour?.crooked.has(t.id)) { straighten(this.hour, t.id); sounds.settle(2); this.shown = ''; }
    else if (t.kind === 'table') { this.pause(); this.host.restore(() => this.resume()); }
    else if (t.kind === 'painting' && t.art) { this.pause(); this.host.label(t.art, () => this.resume()); }
    else if (t.kind === 'plaque' && t.collection) { this.pause(); this.host.plaque(t.collection, () => this.resume()); }
    else if (t.kind === 'desk') { this.pause(); this.host.catalogue(() => this.resume()); }
    else if (t.kind === 'mailbox') { this.pause(); this.host.letters(() => this.resume()); }
    else if (t.kind === 'slot') { this.pause(); this.host.hang(t.slot!, () => this.resume()); }
    else if (t.kind === 'scaffold') { const plank = this.plan.ledges.at(-1); if (plank) this.aim(plank.up + 6, 'plank'); }
    else if (t.kind === 'lectern') this.lecture();
    else if (t.kind === 'door') { if (this.hour) this.endHour(); else if (this.host.doors()) this.ring(); else this.host.leave(); }
  }

  private pad(): number {
    const p = [...(navigator.getGamepads?.() ?? [])].find((x) => x && x.connected);
    if (!p) return 0;
    const down = Array.from(p.buttons, (b) => b.pressed || b.value > 0.5), pressed = (i: number) => !!down[i] && !this.padWas[i];
    const ax = Math.abs(p.axes[0] ?? 0) > DEAD ? p.axes[0]! : 0;
    if (pressed(A) && (this.near || this.helping)) this.useNow();
    else if (pressed(START)) this.host.leave();
    else if ((pressed(UP) || pressed(DOWN)) && this.near?.kind === 'stairs' && (this.near.to! > this.level) === pressed(UP)) this.act(this.near);
    else if (pressed(B) || pressed(UP)) this.hop();
    else if (pressed(DOWN)) this.down();
    this.padWas = down;
    return down[LEFT] ? -1 : down[RIGHT] ? 1 : ax;
  }

  private loop(now: number): void {
    if (!this.opened || this.paused) return;
    this.raf = requestAnimationFrame((n) => this.loop(n));
    const real = Math.max(0, (now - this.last) / 1000), dt = Math.min(0.05, real);
    this.last = now;
    this.t += dt;
    const stick = this.pad();
    if (!this.opened || this.paused) return;
    if (this.climb) this.climbing(dt);
    const dir = this.climb ? 0 : (this.held.right ? 1 : 0) - (this.held.left ? 1 : 0) || stick;
    if (dir) { this.goal = null; this.pending = null; }
    const step = Math.floor(this.me.phase), flying = this.me.on === null;
    // a slow frame walks in small steps, so a slow device keeps time without overshooting
    let landed = false;
    for (let left = Math.min(0.25, real); left > 1e-6; left -= 0.03) {
      const d = Math.min(0.03, left);
      this.route();
      walk(this.me, d, dir, 4, this.plan.width - 4);
      landed = fall(this.me, d, this.plan.ledges) || landed;
    }
    if (landed && flying) { this.squash = calmNow() ? 0 : 0.1; sounds.step(); }
    else if (Math.floor(this.me.phase) !== step && this.me.on !== null) sounds.step();
    const moving = Math.abs(this.me.v) > 4;
    if (this.wasMoving && !moving) this.squash = 0.07;
    this.wasMoving = moving;
    this.squash = Math.max(0, this.squash - dt * 0.4);
    this.turn += Math.max(-1, Math.min(1, this.me.face - this.turn)) * Math.min(1, dt * 12);
    this.near = this.climb || this.me.on === null ? null : nearest(this.plan, this.me.x, undefined, this.me.y);
    if (this.hour) {
      for (const e of tickHour(this.hour, dt, this.world, this.find, THEMES, Math.random)) {
        if (e.kind === 'beam') sounds.glint();
        else if (e.kind === 'bump' && this.hour.visitors.find((v) => v.id === e.visitor)?.floor === this.level) sounds.drop();
      }
      if (over(this.hour)) { this.endHour(); return; }
    }
    this.helping = this.needsHelp();
    if (this.there) {
      const id = this.pending, t = id ? this.plan.things.find((x) => x.id === id) : undefined, seek = this.seek;
      this.goal = null; this.pending = null; this.seek = null;
      if (t && this.near?.id === t.id) { this.act(t); return; }
      if (seek !== null && this.helping?.id === seek) { this.help(this.helping); if (this.paused) return; }
    }
    this.view.cam += (this.camFor(this.me.face) - this.view.cam) * Math.min(1, dt * 3.5);
    this.loadNear();
    this.draw();
    this.hud();
  }

  /** The paintings near the camera are loaded as it comes to them. */
  private loadNear(): void {
    const span = this.view.w / this.view.s;
    for (const t of this.plan.things) {
      if (!t.art || (t.kind !== 'painting' && t.kind !== 'slot') || this.images.has(t.art) || t.x < this.view.cam - span || t.x > this.view.cam + span * 2) continue;
      const a = this.host.art.find((x) => x.id === t.art), img = new Image();
      img.decoding = 'async';
      if (a) img.src = this.host.base + a.file;
      this.images.set(t.art!, img);
    }
  }

  private draw(): void {
    const calm = calmNow();
    const look = { images: this.images, hung: this.host.hung(), near: this.helping ? null : this.near, ready: this.host.ready(), t: this.t, light: quality.light, calm, level: this.level, mail: this.mail.sealed, ...(this.hour ? { crooked: this.hour.crooked } : {}) };
    drawScene(this.g, this.plan, this.view, look);
    for (const v of this.hour?.visitors ?? []) {
      if (v.gone || v.floor !== this.level) continue;
      const bubble = v.wish && !v.met && !v.guided ? v.wish.short : v.question && !v.answered && v.at ? '?' : '';
      drawVisitor(this.g, (v.x - this.view.cam) * this.view.s, this.view.floor, this.view.s, { kind: v.kind, look: v.look, face: v.at ? (v.at.x >= v.x ? 1 : -1) : v.face, phase: v.phase, walking: v.wait <= 0, beam: calm ? Math.min(v.beam, 0.01) : v.beam, bubble, t: this.t });
    }
    if (this.t > this.blinkAt + 0.14) this.blinkAt = this.t + 2.5 + Math.random() * 3;
    const x = (this.me.x - this.view.cam) * this.view.s;
    drawCurator(this.g, x, this.view.floor - this.me.y * this.view.s, this.view.s, { phase: this.me.phase, pace: Math.min(1, Math.abs(this.me.v) / 125), turn: this.turn, blink: this.t > this.blinkAt, squash: calm ? 0 : this.squash, t: this.t });
    drawFront(this.g, this.plan, this.view);
    if (this.climb) {
      // the climb fades through the dark, and the floor changes there
      this.g.fillStyle = `rgba(14,10,8,${Math.max(0, 1 - Math.abs(this.climb.t - CLIMB / 2) / (CLIMB / 2))})`;
      this.g.fillRect(0, 0, this.view.w, this.view.h);
    }
  }

  private climbing(dt: number): void {
    const c = this.climb!;
    c.t += dt;
    if (!c.swapped && c.t >= CLIMB / 2) {
      c.swapped = true;
      const from = this.level;
      this.level = c.to;
      const stairs = this.plan.things.find((x) => x.kind === 'stairs' && x.to === from);
      this.me = walker(stairs ? stairs.x - 14 : this.world.start);
      this.me.face = -1; this.turn = -1;
      this.view.cam = this.camFor(-1);
      this.lastRoom = '';
    }
    if (c.t >= CLIMB) {
      this.climb = null;
      if (this.after) { const id = this.after; this.after = null; this.walkTo(id); }
    }
  }

  private hud(): void {
    const room = roomAt(this.plan, this.me.x);
    if (room.id !== this.lastRoom) { this.lastRoom = room.id; this.roomName.textContent = room.name; if (this.t > 0.5) sounds.room(); }
    const h = this.hour;
    if (h) {
      const left = Math.max(0, Math.ceil(h.length - h.t)), inside = h.visitors.filter((v) => !v.gone).length;
      const txt = h.closing ? 'Closing time' : `Open · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} · ${inside} ${inside === 1 ? 'visitor' : 'visitors'}`;
      if (this.clock.textContent !== txt) this.clock.textContent = txt;
      this.clock.hidden = false;
    }
    const v = this.helping;
    if (v) {
      const sign = coarse() ? '' : '<kbd>E</kbd>';
      const html = sign + (v.wish && !v.met && !v.guided ? `Show the way<small>Looking for ${esc(v.wish.text)}</small>` : 'Answer a question<small>“Who painted this?”</small>');
      if (this.shown !== html) { this.use.innerHTML = html; this.use.dataset.thing = `visitor:${v.id}`; this.shown = html; }
      this.use.hidden = false;
      this.place(v.x, 44);
      return;
    }
    const t = this.near;
    if (!t) { this.use.hidden = true; this.use.dataset.thing = ''; if (this.use.firstChild) this.use.textContent = ''; this.shown = ''; return; }
    const ready = this.host.ready();
    const text = h?.crooked.has(t.id) ? `Straighten the frame<small>${t.art ? this.title(t.art) : ''}</small>`
      : t.kind === 'table' ? `Restore<small>${ready ? `${ready} ${ready === 1 ? 'step' : 'steps'} ready` : 'No step ready yet'}</small>`
      : t.kind === 'painting' ? `Read the label<small>${this.title(t.art!)}</small>`
        : t.kind === 'plaque' ? `Read the plaque<small>${esc(roomAt(this.plan, t.x).name)}${t.won ? ' · won' : ''}</small>`
          : t.kind === 'slot' ? `${t.action}<small>${t.art ? this.title(t.art) + this.why(t.slot!) : this.spare ? `${this.spare} ${this.spare === 1 ? 'painting' : 'paintings'} to choose from` : 'Every painting is up'}</small>`
          : t.kind === 'scaffold' && !coarse() ? `${t.action}<small>or ↑ to jump</small>`
          : t.kind === 'mailbox' ? `Read the letters<small>${this.mail.sealed ? `${this.mail.sealed} new` : this.mail.waiting ? `${this.mail.waiting} to answer` : 'Empty for now'}</small>`
          : t.kind === 'stairs' && !coarse() ? `${t.action}<small>or ${t.to! > this.level ? '↑' : '↓'}</small>`
          : t.kind === 'lectern' ? (h && !h.talked ? `Give a talk<small>${audience(h).length} ${audience(h).length === 1 ? 'visitor' : 'visitors'} in the museum</small>` : `Rehearse a talk<small>${h ? 'One talk an hour' : 'Give one during an opening hour'}</small>`)
          : t.kind === 'door' && t.action === 'Ring the bell' ? `Ring the bell<small>Open the doors for an hour</small>`
          : t.kind === 'door' && h ? `Close the doors<small>End the hour now</small>` : t.action;
    const sign = coarse() ? '' : '<kbd>E</kbd>';
    const html = sign + text;
    if (this.shown !== html) { this.use.innerHTML = html; this.use.dataset.thing = t.id; this.shown = html; }
    this.use.hidden = false;
    this.place(t.x, Math.max(t.y1, 40) + 5);
  }

  /** Puts the use bubble over a place in the world. */
  private place(x: number, y: number): void {
    const r = this.canvas.getBoundingClientRect(), k = r.width / this.view.w;
    const px = (x - this.view.cam) * this.view.s * k, py = (this.view.floor - y * this.view.s) * k;
    const bw = this.use.offsetWidth, bh = this.use.offsetHeight;
    this.use.style.left = `${Math.max(6, Math.min(r.width - bw - 6, px - bw / 2))}px`;
    this.use.style.top = `${Math.max(56, Math.min(r.height - bh - 6, py - bh))}px`;
  }

  /** Why a place's painting goes with its neighbours, if it does. */
  private why(slot: number): string {
    const whys = [...new Set(this.plan.links.filter((l) => l.a === slot || l.b === slot).map((l) => l.why))];
    return whys.length ? ` · ${whys.join(' · ')}` : '';
  }

  private title(id: string): string {
    const a = this.host.art.find((x) => x.id === id);
    return a ? esc(a.title) : '';
  }
}

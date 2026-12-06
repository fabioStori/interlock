// Two players at one painting. Every change to the game is an op, applied in the same order on both tables:
// the host checks each one, applies it and sends the list on; the guest applies the lists it is sent.
// Time moves only with the host's 't' ops, so both rounds stay the same, piece for piece.
// On one computer there is no guest: the second hand is a cursor moved with keys, and its ops go straight in.
import { sounds } from './audio/sounds';
import type { Cluster } from './core/clusters';
import { PLAYER_CSS } from './core/duo';
import { curio } from './core/items';
import { makeLayout, type Layout } from './core/layout';
import type { GameEvent, Round, RoundSpec } from './core/round';
import type { Run } from './core/run';
import { actionOf, readKeys, type Action, type Keys } from './keys';
import type { Step } from './levels';
import type { Link } from './net';
import type { DuoHooks, HandOp, TableView } from './view/table';
import { NOT_NAMES } from './core/trays';

/** Seconds in which both halves of a supply must be pressed. */
export const DUET = 1.2;
/** The keys: the wait before a held direction repeats, and between repeats. */
const FIRST_REPEAT = 0.2, REPEAT = 0.09;
/** Seconds a supply chosen with the keys stays chosen. */
const CHOSEN_SECONDS = 3;

export type Op = HandOp | ['t', number] | ['u', number, string] | ['U', string] | ['step', Step] | ['settleUp'] | ['arr', boolean] | ['at', number, number, number];
/** The ops a guest may send, always for its own hand. */
const GUEST_OPS = new Set(['g', 'm', 'd', 'r', 'pin', 'dab', 'u']);

interface Hand { cluster: Cluster; dx: number; dy: number; fromX: number; fromY: number }
type Msg = Record<string, unknown>;

export interface SessionHooks {
  view: TableView;
  round: () => Round | null;
  run: () => Run | null;
  /** A step between levels, taken on both tables. */
  step: (s: Step) => void;
  drawCards: () => void;
  /** The first piece was picked up: the clock runs. */
  started: () => void;
  /** The other player paused, or played on. */
  pause: (on: boolean) => void;
  /** The other player left, or the connection was lost. */
  left: () => void;
  /** Messages about the campaign rather than the play. */
  message: (msg: Msg) => void;
}

export class Session {
  readonly me: number;
  readonly guest: boolean;
  link: Link | null;
  readonly hooks: SessionHooks;
  /** The other device said it was leaving, so a closed connection is a goodbye, not a drop. */
  saidBye = false;
  names: string[];
  /** What each hand holds, the same on both tables. */
  readonly hands: (Hand | null)[] = [null, null];
  /** Supply halves pressed and not yet matched. */
  presses: { id: string; p: number; at: number }[] = [];
  /** Seconds of play on this painting, moved only by 't'. */
  clock = 0;
  /** Paintings shown together: ops sent for another are not for this one. */
  epoch = 0;
  /** The guest has the painting in front of it. */
  ready = true;
  /** Times the guest's round came out different from the host's. */
  desyncs = 0;
  /** The second hand on this computer. */
  keys: KeyHand | null = null;
  readonly table: DuoHooks;
  private queue: Op[] = [];
  private pendingMove: Op | null = null;
  private replaying = false;
  private released: number[] = [];
  /** The guest's own grab, before the host has said yes: where the group lies on the host's table. */
  private shadow: { id: number; x: number; y: number } | null = null;
  /** Grabs the guest sent, or the host was sent, so that a late no is not taken for a later grab. */
  private grabs = 0;
  private letGoSent = true;
  private sentCursor = '';
  private cursorWait = 0;
  private waiters: (() => void)[] = [];
  private tallHere: boolean;
  private tallThere = false;
  private sentTall: boolean | null = null;

  constructor(hooks: SessionHooks, o: { me: number; link: Link | null; names: string[] }) {
    this.hooks = hooks;
    this.me = o.me;
    this.guest = o.me !== 0;
    this.link = o.link;
    this.names = o.names;
    const names = () => this.names;
    this.table = {
      me: o.me,
      guest: this.guest,
      get names() { return names(); },
      act: (op) => this.act(op),
      hand: (c) => this.handOf(c),
      turn: (tall) => this.wantTall(tall),
      say: (text, x, y) => hooks.view.note(text, x, y),
      shared: !o.link,
    };
    this.tallHere = hooks.view.wantTall;
    if (o.link) this.bind(o.link);
  }
  private bind(link: Link): void {
    link.onMessage = (m) => this.receive(m);
    link.onClose = () => this.hooks.left();
    if (this.guest) this.wantTall(this.tallHere);
  }
  /** The host: the guest came back on a new connection. The old one is forgotten; nothing is in either hand. */
  relink(link: Link): void {
    if (this.link) { this.link.onMessage = () => {}; this.link.onClose = () => {}; }
    for (let p = 0; p < this.hands.length; p++) if (this.hands[p]) this.take(['r', p]);
    this.link = link;
    this.saidBye = false;
    this.tallThere = false;
    this.sentTall = null;
    this.bind(link);
  }

  /** The layout both tables use: tall if either screen is. */
  get tall(): boolean { return this.tallHere || this.tallThere; }
  /** Whose hand a group is in. */
  handOf(c: Cluster): { p: number; dx: number; dy: number } | null {
    for (let p = 0; p < this.hands.length; p++) { const h = this.hands[p]; if (h && h.cluster.id === c.id) return { p, dx: h.dx, dy: h.dy }; }
    return null;
  }
  /** A message to the other device. */
  send(msg: Msg): void { this.link?.send(msg); }

  /** The host goes on to a new painting: nothing is played on it until the guest has it too. */
  newEpoch(): number { this.epoch++; this.ready = !this.link; this.waiters = []; this.clear(); return this.epoch; }
  /** The guest is shown a new painting. */
  joinEpoch(n: number): void { this.epoch = n; this.clear(); }
  /** The guest has the painting in front of it. */
  sayReady(): void { this.send({ t: 'ready', n: this.epoch, tall: this.tallHere }); }
  /** Runs now, or once the guest has the painting. */
  whenReady(run: () => void): void { if (this.ready) run(); else this.waiters.push(run); }
  private clear(): void {
    this.hands.fill(null);
    this.presses = [];
    this.queue = [];
    this.pendingMove = null;
    this.shadow = null;
    this.clock = 0;
    this.letGoSent = true;
    this.keys?.reset();
  }
  /** Leaves: the other device is told, and this table is one player's again. */
  close(): void {
    if (this.link) { this.link.onClose = () => {}; this.link.send({ t: 'bye' }); this.link.close(); }
    const v = this.hooks.view;
    if (v.duo === this.table) v.duo = null;
    v.cursors.clear();
    v.noPreview = false;
    v.hideHomes = false;
    this.keys = null;
  }

  /** An op from a hand at this device: the host applies it, the guest sends it. */
  act(op: Op): void {
    if (this.replaying || !this.hooks.round()) return;
    if (this.guest) this.post(op);
    else if (this.ready) this.take(op);
  }

  /** The host: an op checked, applied, and kept for the guest. */
  private take(op: Op): boolean {
    const r = this.hooks.round();
    if (!r) return false;
    if (op[0] === 'm') {
      if (!this.hands[op[1]]) return false;
      const last = this.queue[this.queue.length - 1];
      if (last && last[0] === 'm' && last[1] === op[1]) this.queue.pop(); // only the last place counts
    }
    const at = this.queue.length, before = this.released, mine: number[] = [];
    this.queue.push(op);
    this.released = mine;
    let ok = false;
    try { ok = this.apply(op); } finally { this.released = before; }
    if (!ok) { this.queue.splice(at, 1); this.refuse(op); return false; }
    this.tidy();
    for (const id of mine) { const c = r.table.clusters.get(id); if (c && !c.locked && !r.holding.has(c)) this.take(['at', id, c.x, c.y]); } // where the host had them
    return true;
  }

  /** A grab the host said no to: the hand that tried lets go. */
  private refuse(op: Op): void {
    if (op[0] !== 'g') return;
    const [, p, id] = op, c = this.hooks.round()?.table.clusters.get(id);
    if (p === this.me) { if (c) this.hooks.view.lose(c); return; }
    if (!this.link) return; // the keys look at their hand themselves
    this.flush(); // what came before goes first, then where the group really is
    this.send({ t: 'deny', id, k: this.grabs, ...(c ? { x: c.x, y: c.y } : {}) });
  }

  /** One op on this table. False when it changes nothing, and is not kept. */
  private apply(op: Op): boolean {
    const r = this.hooks.round(), v = this.hooks.view;
    if (!r) return false;
    const t = r.table;
    switch (op[0]) {
      case 'g': {
        const [, p, id, dx, dy] = op, c = t.clusters.get(id);
        if (!c || c.locked || r.holding.has(c) || this.hands[p]) return false;
        if (!this.guest && (r.over || r.between || !r.mayGrab(p, c))) return false;
        if (!this.guest) { op[5] = c.x; op[6] = c.y; }
        const x = op[5] ?? c.x, y = op[6] ?? c.y, own = this.guest && p === this.me;
        if (!own) t.move(c, x, y); // the hand here is ahead of its own echo
        r.holding.add(c);
        this.hands[p] = { cluster: c, dx, dy, fromX: x, fromY: y };
        if (own || this.shadow?.id === id) this.shadow = null;
        if (p !== this.me) v.lose(c);
        v.took(c);
        if (!r.running && !r.over && !r.between) { r.running = true; this.hooks.started(); }
        if (r.spec.curios.some((id) => curio(id).eye)) {
          const cols = r.board.cols, far = (q: number) => Math.hypot(dx - (q % cols) - 0.5, dy - Math.floor(q / cols) - 0.5);
          if ([...c.members].sort((a, b) => far(a) - far(b)).some((q) => r.hold(q, p))) v.marksChanged();
        }
        return true;
      }
      case 'm': {
        const [, p, x, y] = op, h = this.hands[p];
        if (!h) return false;
        if (!(this.guest && p === this.me)) t.move(h.cluster, r.reachX(p, h.cluster, x), y);
        return true;
      }
      case 'd': {
        const [, p, x, y] = op, h = this.hands[p];
        if (!h) return false;
        const c = h.cluster;
        this.hands[p] = null;
        r.holding.delete(c);
        if (r.over || r.between) { t.move(c, h.fromX, h.fromY); return true; }
        t.move(c, r.reachX(p, c, x), y);
        v.apply(() => {
          const ev = r.drop(c, p);
          if (ev.some((e) => e.type === 'mistake' || e.type === 'back' || e.type === 'twin')) t.move(c, h.fromX, h.fromY); // bounces back
          const kept = ev.find((e) => e.type === 'kept');
          if (kept && (!this.link || p === this.me)) v.note(kept.why === 'full' ? 'That tray is full' : `Not ${NOT_NAMES[r.trays[kept.tray]?.kind ?? 'rest']}${kept.seconds ? ` · −${-kept.seconds} seconds` : ''}`, c.x + (kept.piece % r.board.cols) + 0.5, c.y + Math.floor(kept.piece / r.board.cols) + 0.5);
          this.saw(ev);
          if (!ev.length || ev[0]!.type === 'back' || ev[0]!.type === 'twin') sounds.drop();
          return ev;
        });
        return true;
      }
      case 'r': {
        const [, p] = op, h = this.hands[p];
        if (!h) return false;
        t.move(h.cluster, h.fromX, h.fromY);
        r.holding.delete(h.cluster);
        this.hands[p] = null;
        return true;
      }
      case 'pin': {
        const [, p, id] = op, c = t.clusters.get(id);
        return !!c && !r.holding.has(c) && r.pin(p, c);
      }
      case 'dab': {
        const [, p, x, y] = op;
        if (!(this.guest && p === this.me)) v.dab(p, x, y); // shown here already
        return true;
      }
      case 't': {
        this.clock += op[1];
        const ev = r.tick(op[1]);
        if (ev.length) { this.saw(ev); v.react(ev); v.onEvents(ev); }
        return true;
      }
      case 'u': {
        const [, p, id] = op, run = this.hooks.run();
        if (!run?.boosters.includes(id) || r.over || r.between) return false;
        this.presses = this.presses.filter((q) => q.p !== p && this.clock - q.at <= DUET);
        if (!this.presses.some((q) => q.id === id)) this.presses.push({ id, p, at: this.clock });
        else if (!this.guest) this.take(['U', id]); // the second half: the host uses it, on both tables
        this.hooks.drawCards();
        return true;
      }
      case 'U': {
        const id = op[1], run = this.hooks.run(), i = run ? run.boosters.indexOf(id) : -1;
        this.presses = [];
        if (run && i >= 0) {
          const s = run.takeSupply(i)!;
          const done = v.apply(() => { const e = r.use(id, s.level); if (e) this.saw(e); return e; });
          if (done) sounds.boost(); else { run.putBack(i, s); sounds.deny(); }
        }
        this.hooks.drawCards();
        return true;
      }
      case 'step': this.hooks.step(op[1]); return true;
      case 'settleUp': v.apply(() => { const ev = r.settleUp(); this.saw(ev); return ev; }); return true;
      case 'arr': v.turn(op[1]); return true;
      case 'at': {
        const [, id, x, y] = op, c = t.clusters.get(id);
        if (c && !c.locked && !r.holding.has(c)) t.move(c, x, y);
        return true;
      }
    }
    return false;
  }

  /** A level or the painting ended: every hand lets go, here and on the other table. */
  private saw(ev: readonly GameEvent[]): void {
    if (!ev.some((e) => e.type === 'level' || e.type === 'end')) return;
    const r = this.hooks.round()!;
    for (let p = 0; p < this.hands.length; p++) {
      const h = this.hands[p];
      if (!h) continue;
      r.holding.delete(h.cluster);
      this.hands[p] = null;
      if (!this.guest) this.released.push(h.cluster.id);
    }
    this.presses = [];
    this.shadow = null;
    this.hooks.view.letGo();
  }

  /** Hands on groups that were placed, joined to others or put away let go. */
  private tidy(): void {
    const r = this.hooks.round();
    if (!r) return;
    const gone = (c: Cluster) => c.locked || r.table.clusters.get(c.id) !== c || r.hidden(c.members[0]!);
    for (let p = 0; p < this.hands.length; p++) { const h = this.hands[p]; if (h && gone(h.cluster)) { r.holding.delete(h.cluster); this.hands[p] = null; } }
    const g = this.hooks.view.grasp;
    if (g && gone(g.cluster)) { this.hooks.view.letGo(); this.shadow = null; }
  }

  // ---- the guest

  private post(op: Op): void {
    if (!this.link) return;
    if (op[0] === 'm') { this.pendingMove = op; return; } // sent once a frame
    this.flushMove();
    if (op[0] === 'g') {
      const c = this.hooks.round()?.table.clusters.get(op[2]);
      this.shadow = c ? { id: c.id, x: c.x, y: c.y } : null;
      this.grabs++;
      this.letGoSent = false;
    } else if (op[0] === 'd' || op[0] === 'r') this.letGoSent = true;
    else if (op[0] === 'dab') this.hooks.view.dab(op[1], op[2], op[3]);
    this.link.send({ t: 'op', op, n: this.epoch });
  }
  private flushMove(): void {
    if (!this.pendingMove || !this.link) return;
    this.link.send({ t: 'op', op: this.pendingMove, n: this.epoch });
    this.pendingMove = null;
  }

  /** The host's list, applied here. The guest's own grab, not yet agreed, waits where the host has it. */
  private replay(m: { ops: Op[]; n: number; score: number }): void {
    const r = this.hooks.round(), v = this.hooks.view;
    if (!r || m.n !== this.epoch || v.round !== r) return;
    const g = v.grasp, mine = g && !this.hands[this.me] && this.shadow?.id === g.cluster.id ? g.cluster : null;
    const lx = mine?.x ?? 0, ly = mine?.y ?? 0;
    if (mine && this.shadow) r.table.move(mine, this.shadow.x, this.shadow.y);
    this.replaying = true;
    try { for (const op of m.ops) { this.apply(op); this.tidy(); } } finally { this.replaying = false; }
    if (mine && v.grasp?.cluster === mine && r.table.clusters.get(mine.id) === mine) {
      if (this.shadow && !this.hands[this.me]) { this.shadow.x = mine.x; this.shadow.y = mine.y; }
      r.table.move(mine, lx, ly);
    }
    const h = this.hands[this.me];
    if (h && v.grasp?.cluster !== h.cluster && !this.letGoSent) this.post(['r', this.me]); // agreed after the hand here had let go
    if (r.score !== m.score) { this.desyncs++; console.warn(`The two tables differ: ${r.score} here, ${m.score} on the host`); }
  }

  /** The host said no to a grab: the group goes back to where the host has it. */
  private denied(m: { id: number; k: number; x?: number; y?: number }): void {
    const r = this.hooks.round(), v = this.hooks.view;
    if (!r || m.k !== this.grabs) return; // a later grab is on its way
    const c = r.table.clusters.get(m.id);
    if (v.grasp?.cluster.id === m.id) v.letGo();
    if (c && !c.locked && !r.holding.has(c) && typeof m.x === 'number' && typeof m.y === 'number') r.table.move(c, m.x, m.y);
    this.shadow = null;
    this.letGoSent = true;
  }

  // ---- both

  private receive(raw: unknown): void {
    if (!raw || typeof raw !== 'object') return;
    const m = raw as Msg, v = this.hooks.view;
    switch (m.t) {
      case 'op': if (!this.guest && m.n === this.epoch && this.ready) this.fromGuest(m.op); return;
      case 'ops': if (this.guest && Array.isArray(m.ops)) this.replay(m as unknown as { ops: Op[]; n: number; score: number }); return;
      case 'deny': if (this.guest) this.denied(m as unknown as { id: number; k: number; x?: number; y?: number }); return;
      case 'cur': if (typeof m.x === 'number' && typeof m.y === 'number' && m.p === 1 - this.me) v.cursors.set(m.p, { x: m.x, y: m.y }); return;
      case 'ready':
        if (this.guest || m.n !== this.epoch) return;
        this.tallThere = !!m.tall;
        this.ready = true;
        for (const run of this.waiters.splice(0)) run();
        this.retune();
        return;
      case 'tall': if (!this.guest) { this.tallThere = !!m.on; this.retune(); } return;
      case 'pause': this.hooks.pause(!!m.on); return;
      case 'bye': this.saidBye = true; return;
      default: this.hooks.message(m);
    }
  }

  /** The host: an op from the guest's hand, if it is one. */
  private fromGuest(raw: unknown): void {
    if (!Array.isArray(raw) || !GUEST_OPS.has(raw[0]) || raw[1] !== 1 - this.me) return;
    const op = raw as unknown[];
    if (op[0] === 'u' ? typeof op[2] !== 'string' || op.length !== 3 : op.slice(1).some((x) => typeof x !== 'number' || !Number.isFinite(x))) return;
    if (op[0] === 'g') { op.length = 5; this.grabs++; } // the host says where the group was
    this.take(op as Op);
  }

  /** The screen here asks for a layout. The host turns both tables. */
  private wantTall(tall: boolean): void {
    this.tallHere = tall;
    if (!this.guest) { this.retune(); return; }
    if (this.sentTall !== tall) { this.sentTall = tall; this.send({ t: 'tall', on: tall }); }
  }
  private retune(): void {
    const r = this.hooks.round();
    if (r && this.ready && !r.over && this.hooks.view.round === r && r.tall !== this.tall) this.take(['arr', this.tall]);
  }

  /** Once a frame: time moves on the host, the keys repeat, and what changed is sent. */
  frame(dt: number, live: boolean): void {
    const r = this.hooks.round(), v = this.hooks.view;
    if (!this.guest && live && this.ready && r && !r.over && v.round === r) this.take(['t', dt]);
    this.keys?.frame(dt);
    this.cursorWait -= dt;
    const p = v.pointer;
    if (this.link && p && this.cursorWait <= 0) {
      const x = Math.round(p.x * 100) / 100, y = Math.round(p.y * 100) / 100, key = `${x},${y}`;
      if (key !== this.sentCursor) { this.sentCursor = key; this.cursorWait = 1 / 30; this.send({ t: 'cur', p: this.me, x, y }); }
    }
    this.decorate();
    this.flush();
  }
  private flush(): void {
    if (this.guest) { this.flushMove(); return; }
    if (!this.queue.length) return;
    if (this.link) this.link.send({ t: 'ops', ops: this.queue, n: this.epoch, score: this.hooks.round()?.score ?? 0 });
    this.queue = [];
  }

  /** The supply chips show a half that waits for the other hand, and the one the keys chose. */
  decorate(): void {
    const run = this.hooks.run();
    if (!run) return;
    for (const el of document.querySelectorAll<HTMLElement>('#boosters [data-slot]')) {
      const slot = Number(el.dataset.slot), press = this.presses.find((q) => q.id === run.boosters[slot]);
      el.classList.toggle('half', !!press);
      if (press) el.style.setProperty('--who', PLAYER_CSS[press.p] ?? '#fff');
      el.classList.toggle('chosen', this.keys?.chosen === slot);
    }
  }
}

/** Why a hand cannot take a group, in a few words; nothing when there is no group. */
export function whyNot(r: Round, p: number, c: Cluster | null, s: Session): string {
  if (!c || c.locked) return '';
  const d = r.spec.duo, other = s.handOf(c);
  if (other) return `${s.names[other.p] ?? 'The other hand'} has it`;
  if (d?.sorter !== undefined && d.sorter !== p) return 'Only pieces from the trays';
  if (d?.sorter === p && c.members.some((q) => (r.resting.get(q) ?? -1) > r.elapsed)) return 'It rests a moment';
  if (d?.reach) return 'Out of reach';
  return '';
}

/** The second hand on one computer: a cursor that steps a cell at a time, and what it holds moves with it. */
export class KeyHand {
  readonly p: number;
  x = 0;
  y = 0;
  /** The supply the keys chose, or -1. */
  chosen = -1;
  private chosenFor = 0;
  private placed = false;
  private lastId = -1;
  /** Direction keys held down, and the seconds to their next step. */
  private readonly down = new Map<Action, number>();
  private keys: Keys = readKeys();
  private readonly s: Session;

  constructor(s: Session, p = 1) { this.s = s; this.p = p; }

  setKeys(k: Keys): void { this.keys = k; this.down.clear(); }
  /** A new painting: the cursor starts again beside the canvas. */
  reset(): void { this.placed = false; this.chosen = -1; this.lastId = -1; this.down.clear(); }

  /** A key went down or up. True when it is one of the keys of this hand. */
  key(code: string, pressed: boolean, repeat = false): boolean {
    const a = actionOf(this.keys, code);
    if (!a) return false;
    if (!pressed) { this.down.delete(a); return true; }
    if (repeat) return true;
    if (a === 'up' || a === 'down' || a === 'left' || a === 'right') { this.down.set(a, FIRST_REPEAT); this.go(a); }
    else if (a === 'grab') this.grab();
    else if (a === 'next') this.next();
    else if (a === 'act') this.use();
    else this.choose();
    return true;
  }

  frame(dt: number): void {
    const r = this.live(), v = this.s.hooks.view;
    if (!r) { v.cursors.delete(this.p); return; }
    if (!this.placed) this.home(r);
    for (const [a, wait] of this.down) {
      const w = wait - dt;
      this.down.set(a, w > 0 ? w : Math.max(0, w + REPEAT));
      if (w <= 0) this.go(a);
    }
    if (this.chosen >= 0 && (this.chosenFor -= dt) <= 0) this.chosen = -1;
    const h = this.s.hands[this.p];
    if (h) { this.x = h.cluster.x + h.dx; this.y = h.cluster.y + h.dy; } else this.fit();
    v.cursors.set(this.p, { x: this.x, y: this.y });
  }

  private live(): Round | null { const r = this.s.hooks.round(); return r && this.s.hooks.view.round === r ? r : null; }
  /** To the right of the canvas, halfway down: the second player's side. */
  private home(r: Round): void {
    this.x = r.board.cols + 0.5;
    this.y = Math.floor(r.board.rows / 2) + 0.5;
    this.placed = true;
    this.fit();
  }
  private fit(): void {
    const b = this.s.hooks.view.bounds;
    this.x = Math.max(Math.ceil(b.x0) + 0.5, Math.min(Math.floor(b.x1) - 0.5, this.x));
    this.y = Math.max(Math.ceil(b.y0) + 0.5, Math.min(Math.floor(b.y1) - 0.5, this.y));
  }

  private go(a: Action): void {
    if (!this.live()) return;
    const [mx, my] = a === 'left' ? [-1, 0] : a === 'right' ? [1, 0] : a === 'up' ? [0, -1] : [0, 1];
    const h = this.s.hands[this.p];
    if (h) { this.place(h, Math.round(h.cluster.x) + mx, Math.round(h.cluster.y) + my); return; }
    this.x += mx;
    this.y += my;
    this.fit();
  }
  /** What the keys hold goes to a whole place, on the table and within reach. */
  private place(h: Hand, x: number, y: number): void {
    const r = this.s.hooks.round()!, b = this.s.hooks.view.bounds, cols = r.board.cols, c = h.cluster;
    const xs = c.members.map((q) => q % cols), ys = c.members.map((q) => Math.floor(q / cols));
    const fit = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
    let nx = fit(x, Math.ceil(b.x0 - Math.min(...xs)), Math.floor(b.x1 - Math.max(...xs) - 1));
    const ny = fit(y, Math.ceil(b.y0 - Math.min(...ys)), Math.floor(b.y1 - Math.max(...ys) - 1));
    nx = this.p === 0 ? Math.floor(r.reachX(this.p, c, nx)) : Math.ceil(r.reachX(this.p, c, nx));
    if (nx !== c.x || ny !== c.y) this.s.act(['m', this.p, nx, ny]);
  }

  /** Picks up the group under the cursor, or puts down the one held. */
  private grab(): void {
    const r = this.live(), v = this.s.hooks.view;
    if (!r || v.blocked || r.over) return;
    const h = this.s.hands[this.p];
    if (h) { this.s.act(['d', this.p, h.cluster.x, h.cluster.y]); return; }
    const c = v.at(this.x, this.y);
    if (!c || !r.mayGrab(this.p, c)) { this.refused(r, c); return; }
    const cols = r.board.cols, far = (q: number) => Math.hypot(c.x + (q % cols) + 0.5 - this.x, c.y + Math.floor(q / cols) + 0.5 - this.y);
    const q = c.members.reduce((a, b) => (far(b) < far(a) ? b : a));
    this.s.act(['g', this.p, c.id, (q % cols) + 0.5, Math.floor(q / cols) + 0.5]);
    const held = this.s.hands[this.p];
    if (!held) return;
    sounds.pick();
    this.place(held, Math.round(c.x), Math.round(c.y));
  }
  private refused(r: Round, c: Cluster | null): void {
    if (r.spec.duo?.eyes === this.p) { this.s.act(['dab', this.p, this.x, this.y]); return; }
    const why = whyNot(r, this.p, c, this.s);
    if (why) this.s.hooks.view.note(why, this.x, this.y);
  }

  /** The cursor jumps to the next group this hand may take. */
  private next(): void {
    const r = this.live();
    if (!r || this.s.hands[this.p]) return;
    const list = r.loose().filter((c) => r.mayGrab(this.p, c)).sort((a, b) => a.id - b.id);
    const c = list.find((x) => x.id > this.lastId) ?? list[0];
    if (!c) return;
    this.lastId = c.id;
    const cols = r.board.cols, q = c.members[0]!;
    this.x = c.x + (q % cols) + 0.5;
    this.y = c.y + Math.floor(q / cols) + 0.5;
  }

  /** Presses the other half of a supply, pins, points, or uses the chosen supply. */
  private use(): void {
    const r = this.live(), v = this.s.hooks.view, run = this.s.hooks.run();
    if (!r || v.blocked || r.over) return;
    const waiting = this.s.presses.find((q) => q.p !== this.p);
    if (waiting) { this.s.act(['u', this.p, waiting.id]); return; }
    const d = r.spec.duo;
    if (d?.warden === this.p) {
      const h = this.s.hands[this.p];
      if (h) this.s.act(['d', this.p, h.cluster.x, h.cluster.y]);
      const c = v.at(this.x, this.y);
      if (c && !c.locked) this.s.act(['pin', this.p, c.id]);
      return;
    }
    if (d?.eyes === this.p) { this.s.act(['dab', this.p, this.x, this.y]); return; }
    const id = run && this.chosen >= 0 ? run.boosters[this.chosen] : undefined;
    if (id) { this.s.act(['u', this.p, id]); this.chosen = -1; }
  }
  private choose(): void {
    const run = this.s.hooks.run();
    if (!run?.boosters.length) return;
    this.chosen = (this.chosen + 1) % run.boosters.length;
    this.chosenFor = CHOSEN_SECONDS;
  }
}

// ---- a round's spec, sent whole: typed arrays, sets, maps and layouts kept as they were

const TYPED: Record<string, new (a: number[]) => ArrayLike<number>> = { Float32Array, Float64Array, Int8Array, Int16Array, Int32Array, Uint8Array, Uint16Array, Uint32Array, Uint8ClampedArray };
const isLayout = (v: object): v is Layout => typeof (v as Layout).has === 'function' && Array.isArray((v as Layout).cells) && typeof (v as Layout).cols === 'number';

export function packSpec(spec: RoundSpec): string {
  return JSON.stringify(spec, (_k, v: unknown) => {
    if (typeof v === 'number' && !Number.isFinite(v)) return { __num: String(v) };
    if (!v || typeof v !== 'object') return v;
    if (ArrayBuffer.isView(v) && !(v instanceof DataView)) return { __ta: v.constructor.name, v: Array.from(v as unknown as ArrayLike<number>, (x) => (v instanceof Float32Array ? Math.round(x * 100) / 100 : x)) };
    if (v instanceof Set) return { __set: [...v] };
    if (v instanceof Map) return { __map: [...v] };
    if (isLayout(v)) return { __layout: { rows: v.rows, cols: v.cols, cells: [...v.cells] } };
    return v;
  });
}

export function unpackSpec(text: string): RoundSpec {
  return JSON.parse(text, (_k, v: unknown) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
    const o = v as Record<string, unknown>;
    if (typeof o.__num === 'string') return Number(o.__num);
    if (typeof o.__ta === 'string' && Array.isArray(o.v)) return new (TYPED[o.__ta] ?? Float64Array)(o.v as number[]);
    if (Array.isArray(o.__set)) return new Set(o.__set);
    if (Array.isArray(o.__map)) return new Map(o.__map as [unknown, unknown][]);
    if (o.__layout && typeof o.__layout === 'object') {
      const { rows, cols, cells } = o.__layout as { rows: number; cols: number; cells: number[] }, on = new Set(cells);
      return makeLayout(rows, cols, (r, c) => on.has(r * cols + c));
    }
    return v;
  }) as RoundSpec;
}

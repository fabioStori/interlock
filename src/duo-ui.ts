// A friend joins a campaign: finding each other, the doors, the paintings, the results and the shop, on both devices.
// The host keeps the campaign, its own one, and decides; the guest is shown it, and asks for what its player chooses.
// The old campaigns for two, saved apart, are offered once to finish.
import { marksOn } from './settings';
import { sounds } from './audio/sounds';
import { sitting, type Host, type ShopAsk } from './campaign-ui';
import { adviceFor, sealLineHtml, choiceHtml, esc, openedHtml, opensHtml, num, plural, resultHtml, routeHtml, standingHtml, tipHtml, wallLabel, wayHtml } from './cards';
import { Campaign, STANDARD, type Art, type Canvas, type Outcome, type Reward, type Save } from './core/campaign';
import { collection } from './core/collections';
import { difficultyOf, stepName } from './core/difficulty';
import { awards, CHALLENGE_NAMES, challengeLines, challengeNames, creditLine, type DuoAt, DEFAULT_NAMES, DUO_TWISTS, duoRules, PLAYER_CSS, roleLines, swappable } from './core/duo';
import { lessonHtml, lessonsAt, nameTag, newRules, tagged, type Fresh } from './duo-lessons';
import { bindChoice, choiceAfter } from './opens-ui';
import { booster, curio, SHELVES, type Boss, type ShelfId } from './core/items';
import type { Commission } from './core/mix';
import { Round, type LevelEnd, type RoundSpec, type RoundSnap } from './core/round';
import { TRAY_NAMES } from './core/trays';
import type { TwistId } from './core/twists';
import { KeyHand, packSpec, Session, unpackSpec } from './duo-play';
import { bindKeys, keysHtml } from './keys';
import { levelOver, paintingOver, snapshot, step } from './levels';
import { cleanCode, netHost, netJoin, newCode, qrSvg, tabHost, tabJoin, type Link, type Room } from './net';
import * as ask from './params';
import { bossDown, hang, sealHung, keepPast, cleanPainting, openNow, tellPresets, readSave, store, stored, winIn, writeSave } from './store';
import { dayKey } from './core/daily';
import { startOf } from './core/starts';
import { commissioned, commissionHtml, commissionResult, extrasFor } from './twists-ui';
import { themeOf } from './view/finale';
import { stageWall } from './view/gallery-wall';
import { loadImage, preparePicture, type Picture } from './view/picture';

const $ = (id: string) => document.getElementById(id)!;
/** SAVE: an old campaign for two, kept only until it is finished. SWAP: the painting of the campaign whose parts the pair swapped. */
const SAVE = 'interlock.duo', NAMES = 'interlock.duo.names', SWAP = 'interlock.duo.swap';
/** Seconds in which the other player can undo a buy. */
const DUO_ON: ReadonlySet<TwistId> = new Set(DUO_TWISTS);
const ASKS = new Set<string>(['buy', 'shelf', 'take', 'sell', 'polish', 'counter', 'reroll', 'move', 'undo', 'ready']);
const SOUNDS = { cash: () => sounds.cash(), pick: () => sounds.pick(), special: () => sounds.special() } as const;
type Sound = keyof typeof SOUNDS;

/** A name typed here or sent from the other device: short, plain, never empty. */
const cleanName = (s: unknown, fallback: string): string => (typeof s === 'string' && s.trim() ? s.trim().replace(/\s+/g, ' ').slice(0, 16) : fallback);
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const seed = () => ask.whole('seed', 0, 2 ** 31 - 1) ?? Math.floor(Math.random() * 2 ** 31);
const tab = () => ask.text('duo') === 'tab';

/** `swap`: the painting whose parts the pair swapped before it began. */
interface DuoSave { camp: Save; swap?: number }
/** What the campaign for two needs of the page, beyond what a campaign does. */
export interface DuoHost extends Host { drawCards: () => void; pause: (on: boolean) => void; /** The saved campaign, alone, or a new one. */ campaign: () => void }

/** A tool's or supply's name, for the Undo button. */
const itemName = (kind: 'curio' | 'booster', id: string): string => (kind === 'curio' ? curio(id) : booster(id))?.name ?? 'an item';

export class DuoUi {
  session: Session | null = null;
  private camp: Campaign | null = null;
  /** The campaign, which knows whether it is played at one screen. */
  get c(): Campaign | null { return this.camp; }
  set c(v: Campaign | null) { this.camp = v; if (v) v.oneScreen = this.one; }
  private readonly host: DuoHost;
  private room: Room | null = null;
  /** The room's code: the host shows it while waiting for the guest to come back, and the guest joins it again. */
  private code = '';
  /** The host: the painting in play, as it was sent, to send again to a guest who comes back. */
  private packed = '';
  private round: Round | null = null;
  private picture: Picture | null = null;
  private art: Art | null = null;
  private pair: Canvas[] = [];
  /** The patron's request on the painting in play. */
  private asked: Commission | undefined;
  /** Bumped when anything starts over, so that late answers are dropped. */
  private token = 0;
  private redraw: (() => void) | null = null;
  /** Who is ready to go on, by player. */
  private ready = [false, false];
  /** The host: the campaign before each change in the shop this visit, newest last, and what each change was. */
  private undos: { before: Save; what: string }[] = [];
  /** The guest: what Undo would take back, as the host has it. */
  private undoText: string | null = null;
  /** One computer: who the shop's clicks are for. */
  /** The guest: the result, once the host sent it and the painting was varnished here. */
  private outcome: { o: Outcome; goal: number } | null = null;
  private animDone = false;
  private hello: ((name: string) => void) | null = null;
  /** Who has read the pictures of this painting's new rules, by player, and for which painting. */
  private reads = [false, false];
  private readsFor = -1;
  private welcomed = false;
  /** The painting whose parts were swapped, or -1. */
  private swapAt = -1;
  /** An old campaign for two is being finished, saved apart. */
  private legacy = false;

  constructor(host: DuoHost) { this.host = host; }

  // ---- finding each other

  private saved(): { save: DuoSave; c: Campaign } | null {
    const s = stored<DuoSave | null>(SAVE, null);
    if (!s || typeof s !== 'object' || !s.camp) return null;
    try { const c = Campaign.fromJSON(s.camp, this.host.art); return c?.duo ? { save: s, c } : null; } catch { return null; }
  }
  private names(): { me: string; friend: string } {
    const n = stored<{ me?: unknown; friend?: unknown }>(NAMES, {});
    return { me: cleanName(n.me, DEFAULT_NAMES[0]), friend: cleanName(n.friend, DEFAULT_NAMES[1]) };
  }

  /** The campaign saved on this device, if a friend can join it now: between paintings. */
  private mine(): Campaign | null {
    try { const c = Campaign.fromJSON(readSave(), this.host.art); return c && !c.forTwo ? c : null; } catch { return null; }
  }

  /** With a friend, on the menu: a friend joins the saved campaign, on this computer or another device; or this device joins a friend's. `old`: an old campaign for two, being finished. */
  setup(old: { save: DuoSave; c: Campaign } | null = null): void {
    this.end();
    document.body.classList.add('title');
    const n = this.names(), saved = old ? null : this.saved(), c = old ? null : this.mine(), at = (k: Campaign) => `painting ${k.nextUp + 1} of ${STANDARD.length}`;
    if (saved) { this.offer(saved); return; }
    const between = !!old || (!!c && (c.phase === 'choice' || c.phase === 'shop'));
    const why = old ? `<p>Finishing your campaign for two: ${at(old.c)}. It is not kept once it ends.</p>`
      : !c ? '<p>A friend joins your campaign. Begin one first: your friend can join it before any painting.</p>'
      : !between ? `<p>Your campaign is in the middle of ${at(c)}. Finish it alone, and your friend can join at the next doors or shop.</p>`
      : `<p>Your campaign, at ${at(c)}, goes on with a friend: one goal for the pair, and each painting asks something of the two of you, such as corners of your own, or one sorting while the other fits. One purse in the shop. Either of you can stop between paintings, and the campaign goes on alone.</p>`;
    const modes = between ? `
        <button class="mode main" id="one-pc"><b>On this computer</b><span>One plays with the mouse, the other with W A S D and J K L</span></button>
        <button class="mode" id="host-net"><b>On another device</b><span>Shows a code for your friend’s device</span></button>`
      : `<button class="mode main" id="mine"><b>${c ? `Go on with ${at(c)}` : 'Begin a campaign'}</b><span>Alone for now</span></button>`;
    this.host.card(`<h2>A friend joins</h2>${why}
      <div class="duo-names"><label>Your name <input id="me" maxlength="16" value="${esc(n.me)}" autocomplete="off" spellcheck="false"></label>
        ${between ? `<label>Second player <small>this computer only</small> <input id="friend" maxlength="16" value="${esc(n.friend)}" autocomplete="off" spellcheck="false"></label>` : ''}</div>
      <div class="row modes duo-modes">${modes}
        <button class="mode" id="join-net"><b>Join a friend</b><span>Type the code shown on your friend’s screen</span></button></div>
      ${between ? `<details class="how"><summary>Keys for the second player</summary>${keysHtml()}</details>` : ''}
      <div class="row"><button class="quiet" id="home">Menu</button><button class="quiet" data-guide>Guide</button></div>`);
    if (between) bindKeys($('card'));
    const read = () => {
      const f = document.getElementById('friend') as HTMLInputElement | null;
      const got = { me: cleanName(($('me') as HTMLInputElement).value, DEFAULT_NAMES[0]), friend: f ? cleanName(f.value, DEFAULT_NAMES[1]) : this.names().friend };
      store(NAMES, got);
      return got;
    };
    if (between) {
      $('one-pc').onclick = () => { const g = read(); this.oneComputer(g.me, g.friend, old?.save ?? null); };
      $('host-net').onclick = () => { const g = read(); void this.hostNet(g.me, old?.save ?? null); };
    } else $('mine').onclick = () => { read(); this.host.campaign(); };
    $('join-net').onclick = () => { const g = read(); this.joinCard(g.me); };
    $('home').onclick = () => this.host.title();
    $(between ? 'one-pc' : 'mine').focus();
  }

  /** An old campaign for two, saved apart: offered once to finish, then let go. */
  private offer(saved: { save: DuoSave; c: Campaign }): void {
    this.host.card(`<h2>Your campaign for two</h2>
      <p>A campaign for two is saved here, at painting ${saved.c.nextUp + 1} of ${STANDARD.length}. Two players now play your own campaign, a friend joining it; this one can be finished first, and is not kept after.</p>
      <div class="row"><button class="quiet" id="drop">Let it go</button><button class="big-btn" id="go">Finish it</button></div>`);
    $('drop').onclick = () => { store(SAVE, null); this.setup(); };
    $('go').onclick = () => this.setup(saved);
    $('go').focus();
  }

  /** Both at one computer: the mouse is the first player, the keys the second. */
  oneComputer(me = this.names().me, friend = this.names().friend, resume: DuoSave | null = null): void {
    this.end();
    const s = this.open(0, null, [me, friend === me ? `${friend} 2` : friend]);
    s.keys = new KeyHand(s, 1);
    this.start(resume);
  }

  private async hostNet(me: string, resume: DuoSave | null): Promise<void> {
    this.end();
    const t = this.token;
    this.host.card('<h2>Two devices</h2><p>Opening a game…</p><div class="row"><button class="quiet" id="back">Back</button></div>');
    $('back').onclick = () => this.setup();
    const onGuest = (link: Link) => {
      if (t !== this.token) { link.close(); return; }
      const was = this.session;
      if (was?.link && this.c) { this.relink(was, link); return; } // the guest came back
      const s = this.open(0, link, [me, DEFAULT_NAMES[1]]);
      this.hello = (name) => { s.names = [me, cleanName(name, DEFAULT_NAMES[1])]; this.start(resume); };
    };
    let room: Room;
    try { room = tab() ? tabHost(newCode(), onGuest) : await netHost(onGuest); } catch (e) {
      if (t !== this.token) return;
      this.host.card(`<h2>Two devices</h2><p class="why">${esc((e as Error).message)}</p><div class="row"><button class="quiet" id="back">Back</button></div>`);
      $('back').onclick = () => this.setup();
      return;
    }
    if (t !== this.token) { room.close(); return; }
    this.room = room;
    this.code = room.code;
    if (this.session) return; // the guest is already here
    const code = room.code, link = `${location.origin}${location.pathname}?join=${code}${tab() ? '&duo=tab' : ''}`;
    this.host.card(`<h2>Two devices</h2>
      <p>On your friend’s device, open the game, choose <b>With a friend</b> on the menu, then <b>Join a friend</b>, and type this code:</p>
      <p class="code" aria-label="Code ${code.split('').join(' ')}">${code}</p>
      <div class="qr" aria-hidden="true"></div>
      <p>Or open this link there: <a href="${esc(link)}" target="_blank" rel="noopener">${esc(link)}</a></p>
      <p class="small">The two devices talk to each other directly. A public server only introduces them, and sees their internet addresses, nothing of the game.</p>
      <div class="row"><button class="quiet" id="back">Back</button></div>`);
    $('back').onclick = () => this.setup();
    void qrSvg(link).then((svg) => { if (t === this.token) { const q = $('card').querySelector('.qr'); if (q) q.innerHTML = svg; } }, () => {});
  }

  /** The code from the host's screen. A link with the code joins at once. */
  joinCard(me = this.names().me, code = ''): void {
    this.end();
    document.body.classList.add('title');
    this.host.card(`<h2>Join a game</h2><p>Type the code shown on the host’s screen.</p>
      <input id="code" class="code-in" maxlength="4" value="${esc(cleanCode(code))}" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Code">
      <p class="why" id="why" role="alert"></p>
      <div class="row"><button class="quiet" id="back">Back</button><button class="big-btn" id="go">Join</button></div>`);
    const input = $('code') as HTMLInputElement;
    input.oninput = () => { input.value = cleanCode(input.value); };
    input.onkeydown = (e) => { if (e.key === 'Enter') void this.join(me, input.value); };
    $('go').onclick = () => void this.join(me, input.value);
    $('back').onclick = () => this.setup();
    if (cleanCode(code).length === 4) void this.join(me, code); else input.focus();
  }

  private async join(me: string, raw: string): Promise<void> {
    const code = cleanCode(raw), why = $('why'), go = $('go') as HTMLButtonElement;
    if (code.length !== 4) { why.textContent = 'The code has 4 letters'; return; }
    const t = ++this.token;
    why.textContent = 'Joining…';
    go.disabled = true;
    let link: Link;
    try { link = await (tab() ? tabJoin(code) : netJoin(code)); } catch (e) {
      if (t !== this.token) return;
      why.textContent = (e as Error).message;
      go.disabled = false;
      return;
    }
    if (t !== this.token) { link.close(); return; }
    if (me === DEFAULT_NAMES[0]) me = DEFAULT_NAMES[1]; // a guest who gave no name is the second player
    this.code = code;
    this.greet(t, link, me, DEFAULT_NAMES[0]!);
    this.host.card('<h2>Joined</h2><p>Waiting for the host to begin…</p><div class="row"><button class="quiet" id="back">Leave</button></div>');
    $('back').onclick = () => this.leave();
  }
  /** The guest says hello until the host answers. */
  private greet(t: number, link: Link, me: string, hostName: string): void {
    const s = this.open(1, link, [hostName, me]);
    this.welcomed = false;
    const hi = () => { if (t !== this.token || this.welcomed || this.session !== s) return; s.send({ t: 'hello', name: me }); setTimeout(hi, 1000); };
    hi();
  }

  private open(me: number, link: Link | null, names: string[]): Session {
    const { host } = this;
    this.session = new Session({
      view: host.view,
      round: () => this.round,
      run: () => this.c?.run ?? null,
      step: (s) => { if (this.round) step(host, this.round, s, this.openingText); },
      drawCards: () => host.drawCards(),
      started: () => { $('banner').hidden = true; },
      pause: (on) => host.pause(on),
      left: this.gone,
      message: this.message,
    }, { me, link, names });
    document.body.classList.add('duo');
    return this.session;
  }

  // ---- the campaign, kept by the host

  /** The host: the saved campaign, played together from here; `old`, an old campaign for two to finish. */
  private start(old: DuoSave | null): void {
    let c: Campaign | null = null;
    try { c = old ? Campaign.fromJSON(old.camp, this.host.art) : null; } catch { c = null; }
    this.legacy = !!c?.forTwo;
    if (!this.legacy) c = ask.text('auto') === 'duo' ? null : this.mine();
    if (!c) { // `?auto=duo`: a campaign begins at once
      c = new Campaign(seed(), this.host.art, undefined, undefined, collection(ask.text('collection')).id);
      const acts = ask.actsAsked();
      if (acts) c.pairUp(acts);
      c.index = (ask.whole('painting', 1, STANDARD.length) ?? 1) - 1;
    }
    c.together(this.one);
    if (!c.duo) { this.end(); this.host.campaign(); return; } // mid-painting: finished alone first
    const sw = stored<{ seed?: unknown; index?: unknown } | null>(SWAP, null);
    this.swapAt = this.legacy ? (typeof old?.swap === 'number' ? old.swap : -1) : sw && sw.seed === c.seed && typeof sw.index === 'number' ? sw.index : -1;
    this.c = c;
    this.undos = [];
    this.ready = [false, false];
    this.go();
  }

  private save(): void {
    const s = this.session, c = this.c;
    if (!s || s.guest || !c) return;
    if (this.legacy) { store(SAVE, c.phase === 'done' ? null : { camp: clone(c.toJSON()), ...(this.swapAt === c.index ? { swap: c.index } : {}) }); return; }
    writeSave(c.phase === 'done' ? null : clone(c.toJSON()));
    store(SWAP, this.swapAt === c.index && c.phase !== 'done' ? { seed: c.seed, index: c.index } : null);
  }
  /** The host: the friend goes, and the campaign goes on alone from here. */
  private alone(): void {
    const c = this.c;
    if (!c || this.legacy) return;
    c.alone();
    this.save();
    this.end();
    this.host.campaign();
  }
  /** Play on alone, beside Save and quit: on the host, between paintings. */
  private aloneButton(): void {
    const s = this.session, quit = document.getElementById('quit');
    if (!s || s.guest || this.legacy || !quit || document.getElementById('alone')) return;
    quit.insertAdjacentHTML('afterend', '<button class="quiet" id="alone" title="Your friend goes; the campaign goes on with you alone">Play on alone</button>');
    $('alone').onclick = () => this.alone();
  }
  /** The campaign as it stands, to send. */
  private snap(): Save { return clone(this.c!.toJSON()); }
  private on(): Set<TwistId> { return this.c!.ideas(DUO_ON); }

  private go(): void {
    const c = this.c!;
    this.save();
    this.redraw = null;
    this.host.show(c.run, 'duo');
    if (c.phase === 'choice') this.choose();
    else if (c.phase === 'level') { if (c.resume || this.readAll) this.host.once(() => this.paint()); else this.teach(); }
    else if (c.phase === 'shop') this.shop();
  }

  /** The guest is shown the campaign as the host has it. */
  private mirror(raw: unknown): boolean {
    if (!raw || typeof raw !== 'object') return false;
    const s = raw as Save, done = s.phase === 'done';
    let c: Campaign | null = null;
    try { c = Campaign.fromJSON(done ? { ...s, phase: 'shop' } : s, this.host.art); } catch { return false; }
    if (!c?.duo) return false;
    if (done) c.phase = 'done';
    this.c = c;
    this.host.show(c.run, 'duo');
    return true;
  }

  // ---- the doors

  private choose(): void {
    const c = this.c!, on = this.on(), list = c.choices(on);
    this.pair = on.has('commission') && !c.boss() ? commissioned(list, c.art, c.seed ^ (c.index * 0x2c1b), (x) => c.layout(x)) : list;
    this.session!.send({ t: 'doors', camp: this.snap(), pair: this.pair, names: this.session!.names, swap: this.swapped });
    this.doors();
  }

  private doors(): void {
    const c = this.c!, s = this.session!, pair = this.pair;
    for (const x of pair) { const a = c.art[x.art]; if (a) void loadImage(this.host.base + a.file); }
    document.body.classList.add('title');
    this.teaching = -1;
    this.host.card(choiceHtml(c, pair, this.host.base, this.bossAt()));
    pair.forEach((x, i) => { if (x.commission) $('card').querySelector(`[data-door="${i}"]`)?.insertAdjacentHTML('beforeend', commissionHtml(x.commission, this.host.art)); });
    $('card').querySelector('.doors')?.insertAdjacentHTML('beforebegin', `${this.planHtml()}${this.swapHtml()}${this.lessonsHtml()}<p>Either of you can choose.</p>`);
    const quit = $('quit');
    quit.textContent = s.guest ? 'Leave' : s.link ? 'Save and leave' : 'Save and quit';
    quit.onclick = () => this.leave();
    this.aloneButton();
    this.bindSwap();
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-door]')) b.onclick = () => {
      const i = Number(b.dataset.door);
      if (!s.guest) { this.pick(i); return; }
      s.send({ t: 'ask', what: 'door', value: String(i) });
      b.setAttribute('aria-pressed', 'true');
      sounds.pick();
    };
  }
  /** Rules this painting asks for that the campaign has not asked for before. */
  private get fresh(): Fresh[] { const c = this.c; return c ? newRules((j) => c.duoAt(j), c.index) : []; }
  /** A painting as its rules need it, with the pair's swap. */
  private at(i?: number, k: Campaign = this.c!): DuoAt { const j = i ?? k.index; return k.duoAt(j, this.swapAt === j); }
  private readUp(): void { if (this.c && this.readsFor !== this.c.index) { this.readsFor = this.c.index; this.reads = [false, false]; } }
  /** Both have read the new rules, or there are none: the doors open. */
  private get readAll(): boolean { this.readUp(); return !this.fresh.length || (this.reads[0]! && this.reads[1]!); }
  /** The painting chosen, not yet begun, whose new rules are being read. */
  private teaching = -1;
  /** The host, once a painting is chosen with a rule met for the first time: both devices show how it goes. */
  private teach(): void {
    const c = this.c!, s = this.session!;
    this.teaching = c.index;
    this.readUp();
    s.send({ t: 'teach', camp: this.snap(), names: s.names, swap: this.swapped, reads: this.reads });
    this.lessonOrWait();
  }
  /** The guest: the host chose a painting with a new rule. */
  private taught(m: Record<string, unknown>): void {
    if (!this.mirror(m.camp)) return;
    const c = this.c!;
    this.token++;
    this.readNames(m.names);
    this.swapAt = m.swap === true ? c.index : -1;
    this.redraw = null;
    this.host.stop();
    this.teaching = c.index;
    this.readUp();
    if (Array.isArray(m.reads)) this.reads = [m.reads[0] === true, m.reads[1] === true];
    this.lessonOrWait();
  }
  /** The lesson, or, once read here, the wait for the other. */
  private lessonOrWait(): void {
    const s = this.session!;
    if (!this.reads[s.me]) { this.lesson(); return; }
    const left = !this.readAll;
    document.body.classList.add('title');
    this.host.card(`<h2>${this.fresh.length > 1 ? 'New rules' : 'A new rule'}</h2><p class="lesson-wait">${left ? `Waiting for ${nameTag(s.names, 1 - s.me)} to read it` : 'The painting is on its way'}</p>${this.swapHtml()}${this.lessonsHtml()}<div class="row"><button class="quiet" id="quit">${s.guest ? 'Leave' : s.link ? 'Save and leave' : 'Save and quit'}</button></div>`);
    $('quit').onclick = () => this.leave();
    this.bindSwap();
  }
  /** Once a painting is chosen, before it starts, if it brings a rule met for the first time: how it goes, in pictures. Both read it before it starts. */
  private lesson(): void {
    const c = this.c!, s = this.session!, fresh = this.fresh;
    document.body.classList.add('title');
    this.host.card(`<h2>${fresh.length > 1 ? 'New rules' : 'A new rule'}</h2>
      <p class="lesson-roles">${roleLines(this.at(), s.names, marksOn()).map((l) => this.named(l)).join('<br>')}</p>
      ${fresh.map((f) => lessonHtml(f, this.at(c.index), s.names, this.one)).join('')}
      <div class="row">${this.swapHtml(false)}<button class="big-btn" id="lesson-ok">Got it</button></div>`);
    this.bindSwap();
    const ok = $('lesson-ok');
    ok.focus();
    ok.onclick = () => this.readIt();
  }
  private readIt(): void {
    const s = this.session, c = this.c;
    if (!s || !c) return;
    this.readUp();
    if (!s.link) this.reads = [true, true];
    else {
      this.reads[s.me] = true;
      if (s.guest) s.send({ t: 'ask', what: 'read', value: String(c.index) });
      else s.send({ t: 'read', index: c.index, reads: this.reads });
    }
    sounds.pick();
    this.afterRead();
  }
  /** Both have read: the host begins the painting. Otherwise the wait. */
  private afterRead(): void {
    if (!this.session!.guest && this.readAll) { this.host.once(() => this.paint()); return; }
    this.lessonOrWait();
  }
  /** The other read the new rules: the painting begins, or the wait goes on. */
  private otherRead(index: number, reads: unknown): void {
    const c = this.c, s = this.session;
    if (!c || !s || index !== c.index || this.teaching !== c.index) return;
    this.readUp();
    const r = Array.isArray(reads) ? reads : [];
    if (s.guest) this.reads[0] = this.reads[0] || r[0] === true;
    else { this.reads[1] = true; s.send({ t: 'read', index: c.index, reads: this.reads }); }
    if (this.reads[s.me]) this.afterRead();
  }
  /** Names in a line of text, each in its player's colour. */
  private named(line: string): string {
    const n = this.session!.names;
    let out = esc(line);
    [0, 1].sort((x, y) => n[y]!.length - n[x]!.length).forEach((p) => { out = out.split(esc(n[p]!)).join(`\u0001${p}\u0001`); });
    return tagged(out.replace(/\u0001(\d)\u0001/g, (_, p: string) => nameTag(n, Number(p))));
  }
  /** The pictures of every rule at this painting, folded away. */
  private lessonsHtml(i = this.c!.index): string {
    return `<details class="how lessons"><summary>How it works, in pictures</summary>${this.lessonPictures(i)}</details>`;
  }
  private lessonPictures(i: number): string { return lessonsAt(this.at(i)).map((f) => lessonHtml(f, this.at(i), this.session!.names, this.one)).join(''); }
  /** Whether the pair swapped parts for the painting about to start or in play. */
  private get swapped(): boolean { return !!this.c && this.swapAt === this.c.index; }
  /** Before a painting starts, either player may swap parts with the other. */
  private swapHtml(row = true): string {
    if (!this.beforeStart || !swappable(this.at())) return '';
    const b = `<button class="quiet" id="swap-parts" title="Swap who does what in this painting">Swap parts</button>`;
    return row ? `<div class="row swap-row">${b}</div>` : b;
  }
  private bindSwap(): void {
    const b = document.getElementById('swap-parts');
    if (!b) return;
    b.onclick = () => {
      const s = this.session, c = this.c;
      if (!s || !c) return;
      if (s.guest) { s.send({ t: 'ask', what: 'swap', value: String(c.index) }); (b as HTMLButtonElement).disabled = true; return; }
      this.swapParts();
    };
  }
  /** The host swaps the parts at this painting, and tells the other device. */
  private swapParts(): void {
    const c = this.c, s = this.session;
    if (!c || !s || !this.beforeStart || !swappable(c.duoAt(c.index))) return;
    this.swapAt = this.swapped ? -1 : c.index;
    this.save();
    s.send({ t: 'swap', index: c.index, on: this.swapped });
    sounds.pick();
    this.again();
  }
  /** The guest: the host swapped the parts. */
  private otherSwapped(index: unknown, on: unknown): void {
    const c = this.c;
    if (!c || index !== c.index || !this.beforeStart) return;
    this.swapAt = on === true ? c.index : -1;
    sounds.pick();
    this.again();
  }
  /** On the doors, or on a chosen painting's lesson: before it starts. */
  private get beforeStart(): boolean { const c = this.c; return !!c && (c.phase === 'choice' || (c.phase === 'level' && this.teaching === c.index)); }
  /** The card before a painting, drawn again. */
  private again(): void { if (this.c?.phase === 'choice') this.doors(); else this.lessonOrWait(); }
  /** Both at one screen: nothing can be hidden from either. */
  private get one(): boolean { return !this.session?.link; }
  /** A painting's boss, as it is at this screen. */
  private bossAt(i?: number): Boss | null { const b = this.c?.boss(i) ?? null; return b && this.one && b.one ? { ...b, ...b.one } : b; }
  /** What this painting asks of the two, by name. */
  private planHtml(i = this.c!.index): string {
    return `<div class="duo-plan"><b class="kicker">${esc(challengeNames(this.at(i)))}</b><ul>${this.planLines(i)}</ul><p class="small">${esc(difficultyOf(this.c!.rules).name)}</p></div>`;
  }

  /** One line a rule; with two rules, each says which it is. */
  private planLines(i: number): string {
    const at = this.at(i), rules = at.challenges, lines = challengeLines(at, this.session!.names, marksOn());
    return lines.map((l, k) => `<li>${rules.length > 1 ? `<b>${esc(CHALLENGE_NAMES[rules[k]!])}:</b> ` : ''}${this.named(l)}</li>`).join('');
  }

  private pick(i: number): void {
    this.host.once(async () => {
      const c = this.c, x = this.pair[i];
      if (!c || c.phase !== 'choice' || !x) return;
      c.choose(x);
      this.save();
      sounds.pick();
      if (this.readAll) await this.paint(); else this.teach();
    });
  }

  // ---- a painting

  private still(t: number): boolean { return t === this.token && !!this.session && !!this.c; }

  /** The host sets the painting up, plays it, and sends it whole, so both rounds are the same. */
  private async paint(): Promise<void> {
    const c = this.c!, s = this.session!, t = this.token, x = c.canvas!, layout = c.layout(x), { rows, cols } = layout, boss = c.boss(), art = c.art[x.art]!;
    this.teaching = -1;
    const img = await loadImage(this.host.base + art.file);
    if (!this.still(t)) return;
    const plain = preparePicture(img, rows, cols);
    const extra = await extrasFor(this.on(), { art: this.host.art, base: this.host.base, info: art, picture: plain, layout, parts: c.parts(x), cutSeed: c.boardSeed, cut: x.cut, commission: x.commission });
    if (!this.still(t)) return;
    const picture = extra.picture, levels = c.levels(x, picture.colors), time = ask.whole('time', 1, 9999);
    if (time) for (const l of levels) l.time = time;
    const spec: RoundSpec = {
      board: { rows, cols, seed: c.boardSeed, looks: picture.looks, layout, marks: c.marks(x), ...(x.cut ? { cut: x.cut } : {}) }, alike: c.helps.alike, ...(c.bare ? { bare: true } : {}), ...extra.spec,
      time: 0, target: ask.whole('target', 1, 1e9) ?? x.goal, curios: c.run.curios, polish: c.run.polish, boss: boss?.id ?? null, memo: c.run.memo,
      levels, settle: true, kinds: c.kinds(), ...duoRules(this.at(), layout), ...(c.paintMods() ? { start: c.paintMods() } : {}), ...(c.resume ? { resume: c.resume } : {}),
    };
    // Both tables play the spec as it was sent; the run's own lists go in, as they do for one player.
    const packed = packSpec(spec), mine = unpackSpec(packed);
    Object.assign(mine, { curios: c.run.curios, polish: c.run.polish, memo: c.run.memo });
    const n = s.newEpoch();
    this.asked = x.commission;
    this.packed = packed;
    const round = this.play(mine, picture, art, s.tall);
    if (!round) return;
    s.send({ t: 'paint', n, camp: this.snap(), spec: packed, tall: s.tall, names: s.names, swap: this.swapped });
    const { view } = this.host;
    if (s.link) {
      view.blocked = true;
      this.host.banner(`Waiting for ${s.names[1]}`, 'The painting is on its way to the other device', 30, true);
    }
    s.whenReady(() => {
      if (this.round !== round) return;
      view.blocked = false;
      this.opening(true);
    });
  }

  /** The guest: the painting the host sent. */
  private async painted(m: Record<string, unknown>): Promise<void> {
    const s = this.session!, t = ++this.token;
    if (typeof m.spec !== 'string' || typeof m.n !== 'number' || !this.mirror(m.camp)) return;
    const c = this.c!, x = c.canvas;
    this.swapAt = m.swap === true ? c.index : -1;
    if (!x || !c.art[x.art]) return;
    this.readNames(m.names);
    s.joinEpoch(m.n);
    this.redraw = null;
    let spec: RoundSpec;
    try { spec = unpackSpec(m.spec); } catch { this.broken(); return; }
    const art = c.art[x.art]!, layout = c.layout(x), { rows, cols } = layout;
    const img = await loadImage(this.host.base + art.file);
    if (!this.still(t)) return;
    const plain = preparePicture(img, rows, cols);
    const extra = await extrasFor(this.on(), { art: this.host.art, base: this.host.base, info: art, picture: plain, layout, parts: c.parts(x), cutSeed: c.boardSeed, cut: x.cut, commission: x.commission });
    if (!this.still(t)) return;
    Object.assign(spec, { curios: c.run.curios, polish: c.run.polish, memo: c.run.memo });
    this.asked = x.commission;
    // A guest who comes back mid-painting is sent the table as it stands.
    const snap = m.snap && typeof m.snap === 'object' ? m.snap as RoundSnap : null;
    if (!this.play(spec, extra.picture, art, m.tall === true, snap, m.running === true)) return;
    s.sayReady();
    this.opening(true);
  }

  private play(spec: RoundSpec, picture: Picture, art: Art, tall: boolean, snap: RoundSnap | null = null, running = false): Round | null {
    const s = this.session!, c = this.c!, { view } = this.host, boss = this.bossAt();
    let round: Round;
    try { round = new Round(spec); } catch (e) { console.error(e); this.broken(); return null; }
    if (snap) {
      if (!round.restore(snap)) { this.broken(); return null; }
      round.running = running; // the host's clock: both tables tick together
    }
    this.round = round;
    this.picture = picture;
    this.art = art;
    this.outcome = null;
    this.animDone = false;
    view.useTall(tall);
    view.duo = s.table;
    // The Hands do not see the finished painting: the Eyes tell them where things go.
    const blind = !!s.link && spec.duo?.eyes !== undefined && spec.duo.eyes !== s.me;
    document.body.classList.toggle('blind', blind);
    view.noPreview = blind;
    view.hideHomes = blind;
    const levels = spec.levels!.length, act = STANDARD.slice(0, c.index).filter((p) => p.boss).length;
    this.host.begin({
      round, run: c.run, info: art, picture, boss: !!boss, sketch: blind ? 0 : [0.5, 0.45, 0.4][Math.min(act, 2)]!,
      name: boss ? boss.name : `Painting ${c.index + 1}\u00a0of\u00a0${STANDARD.length}`, // as for one: "1 of 10" stays together
      note: () => [`Level ${round.level + 1} of ${levels}`, challengeNames(this.at(c.index, c)), round.sorting ? `Trays: ${round.trays.map((t) => TRAY_NAMES[t.kind]).join(' · ')}` : '', boss?.text].filter(Boolean).join('\n'),
      aim: () => standingHtml(c, round),
      // the way and the pair's rules in one fold on the pause card, which the name plate opens too
      rules: () => `${c.trait() ? wayHtml(c.trait()!, collection(c.wayFrom()).name) : ''}${c.sealAt() ? sealLineHtml(c.seal!) : ''}${this.lessonPictures(c.index)}`,
    });
    return round;
  }

  /** The banner as a painting starts or comes back. */
  private opening(start = false): void {
    const r = this.round, s = this.session, c = this.c;
    if (!r || !s || !c) return;
    const { view } = this.host;
    if (r.targetHit) { // it was left while it completed itself
      view.blocked = true;
      if (!s.guest) view.after(0.6, () => s.act(['settleUp']));
      return;
    }
    const n = r.spec.levels!.length;
    const lines = start && !r.level ? [`Reach ${num(r.spec.target)} together over ${n} levels`, ...c.wayNews(), ...roleLines(this.at(c.index, c), s.names, marksOn()), 'The clock starts with the first piece'] : [this.openingText()];
    this.host.banner(`Level ${r.level + 1} of ${n}`, lines.join('\n'), start ? 4.5 : 1.6, true);
  }
  private openingText = (): string => {
    const r = this.round;
    if (!r) return '';
    const pace = r.spec.levels![r.level]!.pace;
    return [`${num(r.spec.target - r.score)} to go`, ...(pace && r.score < pace ? [`${num(pace)} by the end of this level pays $1`] : [])].join('\n');
  };

  onLevel(e: LevelEnd): void {
    const r = this.round, c = this.c, s = this.session;
    if (!r || !c || !s) return;
    if (!s.guest && !e.last) {
      // Kept at once, so leaving now does not bring the level back.
      const missing = [...r.active].filter((p) => !r.table.clusterOf(p).locked);
      c.resume = { ...r.resumePoint(), level: r.level + 1, patched: [...r.patched, ...missing] };
      this.save();
    }
    levelOver(this.host, r, e, this.openingText, s.guest ? () => {} : (st) => s.act(['step', st]));
  }

  onEnd(): void {
    const r = this.round, c = this.c, s = this.session, painted = this.art;
    if (!r || !c || !s || !painted) return;
    const { view } = this.host;
    this.host.stop();
    document.body.classList.remove('blind');
    if (!s.guest && r.settled) { c.resume = r.resumePoint(); this.save(); } // the win is kept, whatever happens meanwhile
    paintingOver(this.host, r, painted, () => {
      if (this.round !== r || !this.session) return;
      if (s.guest) { this.animDone = true; this.maybeResult(); return; }
      const goal = r.spec.target, asked = this.asked, lent = !!c.sealAt(), o = c.finish(r);
      if (o.met) { hang(painted.id, o.gold ? 'gold' : 'patched'); if (lent) sealHung(painted.id, c.seal!); } // a friend joined a sealed campaign
      if (o.met && asked && r.commission.size && r.commissionKept) c.run.coins += asked.prize;
      this.save();
      s.send({ t: 'result', camp: this.snap(), o, goal });
      view.after(0.3, () => this.result(o, goal));
    }, { theme: themeOf([collection(c.collection).tag, ...(painted.tags ?? [])]), fireworks: c.last ? 2 : c.boss() ? 1 : 0 });
  }

  /** The guest: the result is shown once the host has sent it and the painting here is varnished. */
  private maybeResult(): void {
    const got = this.outcome, r = this.round;
    if (!got || !this.animDone || !r || !this.art) return;
    this.outcome = null;
    if (got.o.met) { hang(this.art.id, got.o.gold ? 'gold' : 'patched'); if (this.c?.sealAt()) sealHung(this.art.id, this.c.seal!); } // the guest's gallery carries the seal too
    this.host.view.after(0.3, () => this.result(got.o, got.goal));
  }

  private result(o: Outcome, goal: number): void {
    const c = this.c, r = this.round, s = this.session, painted = this.art;
    if (!c || !r || !s || !painted) return;
    const patron = o.met && this.asked && r.commission.size ? commissionResult(this.asked, r.commissionKept, r.spoiled) : '';
    const told = patron + (o.met ? wallLabel(painted, o.gold) : '') + this.creditsHtml(r);
    const advice = o.met ? null : adviceFor(r, c.run), boss = this.bossAt();
    if (o.met && boss) bossDown(); // a boss beaten counts on each device, for the paintbox points and the looks
    if (o.met && o.pay.clean) cleanPainting(); // hung with no mistakes, by the pair: the Miniaturist's deed on each device
    if (o.lost || o.won) { this.over(o, goal, told, advice); return; }
    this.host.card(resultHtml(c, o, painted, goal, snapshot(this.picture!, r), null, o.met && boss ? boss.name : null, advice, told, openedHtml(openNow()) + opensHtml(tellPresets())));
    stageWall();
    this.host.show(c.run, 'duo');
    $('go').onclick = () => this.shop();
    $('go').focus();
  }

  private creditsHtml(r: Round): string {
    const names = this.session!.names, list = awards(r.credits, names);
    return `<aside class="label credits"><b class="kicker">On the plaque</b><p>${esc(creditLine(r.credits, names))}</p>${list.length ? `<ul>${list.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}</aside>`;
  }

  /** The campaign is over, won or lost. */
  /** The seed of the campaign last counted here, so a card shown again does not count it twice. */
  private counted = -1;
  private over(o: Outcome, goal: number, told: string, advice: string | null): void {
    const c = this.c!, met = c.gallery.filter((h) => h.met !== false), gold = met.filter((h) => h.gold).length, theme = collection(c.collection);
    let first = false;
    if (this.counted !== c.seed) {
      this.counted = c.seed;
      keepPast({ day: dayKey(new Date()), collection: theme.id, begun: c.start ?? 'bare', rules: `${c.step !== null && !c.forTwo ? stepName(c.step) : difficultyOf(c.rules).name}, ${c.forTwo ? 'for two' : 'with a friend'}`, reached: met.length, won: !!o.won, score: c.score, tools: [...c.run.curios] });
      first = !!o.won && !!theme.tag && winIn(theme.id);
    }
    const counts = `<p class="which">Counted on this device just as a campaign alone: the paintings hung go to your gallery, the bosses beaten to your paintbox points${o.won && theme.tag ? ', and the collection won to the Exhibition' : ''}. It is listed among your past campaigns.</p>${first ? `<div class="unlock big"><div><b>Collection won: ${esc(theme.name)}</b><span>The first campaign you have won with its paintings</span></div></div>` : ''}`;
    const wall = `<div class="wall">${met.map((h) => { const a = c.art.find((x) => x.id === h.id); return a ? `<figure class="hung ${h.gold ? 'gold' : 'patched'}"><img src="${this.host.base}${a.file}" alt="${esc(a.title)}"></figure>` : ''; }).join('')}</div>`;
    const text = o.won
      ? `${plural(met.length, 'painting')} hung, ${gold} in gold frames. Campaign score ${num(c.score)}.`
      : `${num(o.score)} of ${num(goal)}: the goal was missed, so the campaign ends at painting ${c.index + 1} of ${STANDARD.length}, with a score of ${num(c.score)}.`;
    if (o.won) sounds.target();
    this.host.card(`<h2>${o.won ? 'The gallery is complete!' : `${num(Math.max(1, goal - o.score))} short`}</h2>${routeHtml(c)}<p>${text}</p>${advice ? tipHtml(advice) : ''}${told}${wall}${counts}${openedHtml(openNow()) + opensHtml(tellPresets())}${choiceAfter(c.seed, o.won, this.host.art, this.host.base)}
      <div class="row"><button class="big-btn" id="home">Menu</button></div>`);
    bindChoice($('card'), this.host.art, this.host.base);
    $('home').onclick = () => this.leave();
    $('home').focus();
  }

  // ---- the shop: one purse, as much as you like, and Undo for a slip

  private shop(): void {
    const ui = this, c = () => ui.c!;
    sounds.cash();
    this.redraw = this.host.shop({
      campaign: true, title: 'Shop',
      get rows() { return ui.bar(); },
      get button() { return ui.leaveText(); },
      next: () => {
        const k = c(), i = k.nextIndex, b = ui.bossAt(i);
        return `${routeHtml(k)}<p>Next: <b>painting ${i + 1} of ${STANDARD.length}</b>, ${esc(challengeNames(k.duoAt(i)))}${b ? `. Boss: <b>${esc(b.name)}</b>. ${esc(b.text)}` : ''}.</p>`;
      },
      counter: () => [
        sitting(c().run, 'on each level of the next painting'),
      ],
      serve: () => false, open: () => false, reroll: () => {}, take: () => false,
      gift: () => c().gift, rerollCost: () => c().rerollCost,
      ask: (what, value) => this.shopAsk(what, value),
      drawn: () => this.shopDrawn(),
      quit: () => this.leave(),
      leave: () => this.shopAsk('ready', ''),
    });
  }
  private bar(): string {
    const s = this.session!, n = s.names, last = this.lastUndo;
    const ready = s.link ? [0, 1].map((p) => `<span class="who" style="--who:${PLAYER_CSS[p]}"><b>${esc(n[p]!)}</b> ${this.ready[p] ? '<i>ready</i>' : 'shopping'}</span>`).join('') : '';
    const undo = last ? `<button class="quiet undo" id="undo" title="Takes back the last change in this shop">Undo: ${esc(last)}</button>` : '';
    return `<div class="duo-bar">${ready}${undo}<p class="small">One purse: either of you may buy as much as it holds. Undo takes back the last buy, sale or change.</p></div>`;
  }
  /** What Undo would take back, or null. */
  private get lastUndo(): string | null { return this.session?.guest ? this.undoText : (this.undos.at(-1)?.what ?? null); }
  private leaveText(): string {
    const s = this.session!;
    if (!s.link) return 'Next painting';
    const other = s.names[1 - s.me]!;
    return this.ready[s.me] ? `Waiting for ${other}` : this.ready[1 - s.me] ? `${other} is ready: go on` : 'Ready for the next painting';
  }
  private shopDrawn(): void {
    const s = this.session;
    if (!s) return;
    const quit = document.getElementById('quit');
    if (quit) quit.textContent = s.guest ? 'Leave' : s.link ? 'Save and leave' : 'Save and quit';
    this.aloneButton();
    document.getElementById('undo')?.addEventListener('click', () => this.shopAsk('undo', ''));
  }

  private shopAsk(what: ShopAsk | 'undo' | 'ready', value: string): void {
    const s = this.session;
    if (!s) return;
    if (s.guest) { s.send({ t: 'ask', what, value }); return; }
    this.shopAct(s.me, what, value);
  }

  /** The host: something a player asked for in the shop, if it may be done. */
  private shopAct(p: number, what: string, v: string): void {
    const c = this.c, s = this.session;
    if (!c || !s || c.phase !== 'shop') return;
    const run = c.run, int = (x: string | undefined) => (x !== undefined && /^\d{1,3}$/.test(x) ? Number(x) : -1);
    const before = clone(c.toJSON()), who = s.link ? `${s.names[p]} ` : '';
    let sound: Sound | null = null, done = '';
    switch (what) {
      case 'buy': { const o = run.offers[int(v)]; if (!o || !run.buy(o)) return; sound = 'cash'; done = `bought ${itemName(o.kind, o.id)}`; break; }
      case 'shelf': if (!(v in SHELVES) || !c.open(v as ShelfId)) return; sound = 'pick'; done = `opened ${SHELVES[v as ShelfId].name}`; break;
      case 'take': if (!c.take(v)) return; sound = 'special'; done = `took ${itemName('curio', v)}`; break;
      case 'sell': {
        const [k, i] = v.split(','), at = int(i), list = k === 'curio' ? run.curios : k === 'booster' ? run.boosters : null;
        if (!list || at < 0 || at >= list.length) return;
        const id = list[at]!;
        run.sell(k as 'curio' | 'booster', at);
        sound = 'pick';
        done = `sold ${itemName(k as 'curio' | 'booster', id)}`;
        break;
      }
      case 'polish': if (!run.polishUp(v)) return; sound = 'special'; done = `polished ${itemName('curio', v)}`; break;
      case 'counter': {
        if (!(v === 'sitting' ? run.buySitting() : false)) return;
        sound = 'cash';
        done = v === 'sitting' ? 'bought the sitting' : '';
        break;
      }
      case 'reroll': if (!c.reroll()) return; sound = 'pick'; done = 'new stock'; break; // the same stock comes again after an undo
      case 'move': {
        const [a, b] = v.split(',').map(int);
        if (a === undefined || b === undefined || a < 0 || b < 0 || a >= run.curios.length || b >= run.curios.length) return;
        run.moveCurio(a, b);
        sound = 'pick';
        done = 'moved a tool';
        break;
      }
      case 'undo': {
        const last = this.undos.pop(), back = last ? Campaign.fromJSON(last.before, this.host.art) : null;
        if (!back) return;
        this.c = back;
        this.host.show(back.run, 'duo');
        sound = 'pick';
        break;
      }
      case 'ready': {
        if (!s.link) { this.leaveShop(); return; }
        this.ready[p] = !this.ready[p];
        if (this.ready[0] && this.ready[1]) { this.leaveShop(); return; }
        break;
      }
      default: return;
    }
    if (done) this.undos.push({ before, what: who + done });
    if (this.undos.length > 30) this.undos.shift();
    this.shopChanged(sound);
  }
  private shopChanged(sound: Sound | null): void {
    this.save();
    this.session?.send({ t: 'shop', camp: this.snap(), ready: this.ready, undo: this.lastUndo, sound });
    if (sound) SOUNDS[sound]();
    this.redraw?.();
  }
  private leaveShop(): void {
    const c = this.c!;
    c.leaveShop();
    this.undos = [];
    this.ready = [false, false];
    this.go();
  }

  /** The guest: the shop as the host has it. */
  private shopMirror(m: Record<string, unknown>): void {
    if (!this.mirror(m.camp)) return;
    const pair = (v: unknown, f: (x: unknown) => number | boolean) => (Array.isArray(v) && v.length === 2 ? v.map(f) : null);
    this.ready = (pair(m.ready, (x) => x === true) as boolean[] | null) ?? this.ready;
    this.undoText = typeof m.undo === 'string' ? m.undo.slice(0, 80) : null;
    if (typeof m.sound === 'string' && m.sound in SOUNDS) SOUNDS[m.sound as Sound]();
    this.redraw?.();
  }

  // ---- messages

  private readNames(raw: unknown): void {
    const s = this.session;
    if (!s || !Array.isArray(raw)) return;
    s.names = [cleanName(raw[0], DEFAULT_NAMES[0]), s.names[1]!];
  }

  private message = (m: Record<string, unknown>): void => {
    const s = this.session;
    if (!s) return;
    if (s.guest) {
      switch (m.t) {
        case 'welcome': this.welcomed = true; this.readNames(m.names); return;
        case 'doors':
          if (!Array.isArray(m.pair) || !m.pair.every((x) => x && typeof x === 'object' && Number.isInteger((x as Canvas).art) && this.host.art[(x as Canvas).art]) || !this.mirror(m.camp)) return;
          this.token++;
          this.readNames(m.names);
          this.pair = m.pair as Canvas[];
          this.swapAt = m.swap === true ? this.c!.index : -1;
          this.redraw = null;
          this.host.stop();
          try { this.doors(); } catch (e) { console.error(e); this.broken(); }
          return;
        case 'paint': this.teaching = -1; void this.painted(m); return;
        case 'teach': try { this.taught(m); } catch (e) { console.error(e); this.broken(); } return;
        case 'result': {
          if (!this.mirror(m.camp)) return;
          const o = readOutcome(m.o);
          if (o) { this.outcome = { o, goal: typeof m.goal === 'number' ? m.goal : 0 }; this.maybeResult(); }
          return;
        }
        case 'shop':
          if (m.back === true) { if (!this.mirror(m.camp)) return; this.token++; this.round = null; this.host.stop(); this.shop(); } // back after a drop, in the shop
          this.shopMirror(m);
          return;
        case 'read': if (typeof m.index === 'number') this.otherRead(m.index, m.reads); return;
        case 'swap': this.otherSwapped(m.index, m.on); return;
      }
      return;
    }
    if (m.t === 'hello') {
      s.send({ t: 'welcome', names: s.names });
      const h = this.hello;
      this.hello = null;
      h?.(String(m.name ?? ''));
      return;
    }
    if (m.t !== 'ask' || typeof m.what !== 'string' || typeof m.value !== 'string' || m.value.length > 40) return;
    const c = this.c;
    if (!c) return;
    if (m.what === 'read') { if (/^\d+$/.test(m.value)) this.otherRead(Number(m.value), null); }
    else if (m.what === 'swap') { if (m.value === String(c.index)) this.swapParts(); }
    else if (m.what === 'door') { if (c.phase === 'choice' && /^\d$/.test(m.value)) this.pick(Number(m.value)); }
    else if (ASKS.has(m.what)) this.shopAct(1, m.what, m.value);
  };

  // ---- the pause card

  pauseHtml(): string {
    const s = this.session;
    if (!s || !this.c) return '';
    return `${this.planHtml()}${s.link ? '' : `<details class="how"><summary>Keys for the second player</summary>${keysHtml()}</details>`}`;
  }
  bindPause(root: HTMLElement): void { if (this.session && !this.session.link) bindKeys(root, (k) => this.session?.keys?.setKeys(k)); }

  // ---- leaving

  private broken(): void {
    this.host.stop();
    this.end();
    this.host.card('<h2>Something went wrong</h2><p>The painting could not be set up on this device.</p><div class="row"><button class="big-btn" id="home">Menu</button></div>');
    $('home').onclick = () => this.host.title();
  }

  /** The other player left, or the connection dropped. A drop is waited out: the guest joins again, and the host keeps the game. */
  private gone = (): void => {
    const s = this.session;
    if (!s) return;
    if (this.c?.phase === 'done') { if (!this.outcome) this.end(); return; } // the last card stays up
    if (!s.saidBye && s.link && this.c && this.code) { if (s.guest) this.rejoin(); else this.wait(); return; }
    const other = s.names[1 - s.me] ?? 'The other player', hosting = !s.guest && !!this.c, legacy = this.legacy;
    this.host.stop();
    this.end();
    document.body.classList.add('title');
    const goOn = hosting && !legacy;
    this.host.card(`<h2>${esc(other)} left</h2><p>Or the connection dropped.</p><p>${goOn ? 'Your campaign is saved, and goes on alone from here. A friend can join again with <b>With a friend</b> on the menu.' : hosting ? 'The campaign for two is saved on this device; finish it from the menu.' : 'The campaign is kept on your friend’s device.'}</p><div class="row"><button class="${goOn ? 'quiet' : 'big-btn'}" id="home">Menu</button>${goOn ? '<button class="big-btn" id="go">Go on alone</button>' : ''}</div>`);
    $('home').onclick = () => this.host.title();
    if (goOn) { $('go').onclick = () => this.host.campaign(); $('go').focus(); }
  };

  /** The host: the guest dropped out. The painting is paused, and the room stays open under the same code. */
  private wait(): void {
    const s = this.session!, other = esc(s.names[1]!), r = this.round;
    if (r && !r.over && this.c!.phase === 'level') this.host.pause(true);
    this.host.card(`<h2>Waiting for ${other}</h2><p>The connection dropped, or ${other} closed the game. ${other} can join again with this code, and the game goes on where it was:</p>
      <p class="code" aria-label="Code ${this.code.split('').join(' ')}">${this.code}</p>
      <p class="small">The campaign is saved on this device.</p><div class="row"><button class="quiet" id="home">Save and leave</button></div>`, true);
    $('home').onclick = () => this.leave();
  }
  /** The host: the guest is back on a new connection. Once it has said hello, it is sent the game as it stands. */
  private relink(s: Session, link: Link): void {
    s.relink(link);
    this.hello = (name) => { s.names = [s.names[0]!, cleanName(name, s.names[1]!)]; this.back(); };
  }
  private back(): void {
    const s = this.session, c = this.c, r = this.round, { view } = this.host;
    if (!s || !c) return;
    if (c.phase === 'level' && r && !r.over && this.packed) {
      const n = s.newEpoch();
      s.send({ t: 'paint', n, camp: this.snap(), spec: this.packed, tall: s.tall, names: s.names, swap: this.swapped, snap: r.snapshot(), running: r.running });
      view.blocked = true;
      this.host.banner(`Waiting for ${s.names[1]}`, 'The painting is on its way to the other device', 30, true);
      s.whenReady(() => {
        if (this.round !== r || this.session !== s) return;
        view.blocked = false;
        $('banner').hidden = true;
        this.host.pause(false);
        if (!$('overlay').hidden && !r.over) $('overlay').hidden = true; // the waiting card, if the painting was not paused
      });
    } else if (c.phase === 'level' && this.teaching === c.index) {
      this.teach();
    } else if (c.phase === 'choice') {
      s.send({ t: 'doors', camp: this.snap(), pair: this.pair, names: s.names, swap: this.swapped });
      this.doors();
    } else if (c.phase === 'shop') {
      this.ready = [false, false];
      if (r) r.over = true;
      this.host.stop();
      s.send({ t: 'shop', camp: this.snap(), ready: this.ready, undo: this.lastUndo, back: true });
      this.shop();
    }
  }
  /** The guest: the connection dropped. It joins the same code again for a minute, then says where the campaign is. */
  private rejoin(): void {
    const s = this.session!, other = s.names[0]!, me = s.names[1]!, code = this.code;
    this.host.stop();
    this.end();
    document.body.classList.add('title');
    const t = this.token, until = Date.now() + 60000;
    this.host.card(`<h2>Connection lost</h2><p>Joining ${esc(other)}’s game again…</p><div class="row"><button class="quiet" id="back">Leave</button></div>`);
    $('back').onclick = () => this.leave();
    const attempt = async (): Promise<void> => {
      let link: Link;
      try { link = await (tab() ? tabJoin(code) : netJoin(code)); } catch {
        if (t !== this.token) return;
        if (Date.now() < until) { setTimeout(() => { if (t === this.token) void attempt(); }, 2000); return; }
        this.host.card(`<h2>${esc(other)} could not be reached</h2><p>The campaign is kept on ${esc(other)}’s device. When ${esc(other)} chooses With a friend on the menu again, join with the new code to go on.</p><div class="row"><button class="quiet" id="home">Menu</button><button class="big-btn" id="go">Try again</button></div>`);
        $('home').onclick = () => this.host.title();
        $('go').onclick = () => { this.code = code; this.joinCard(me, code); };
        return;
      }
      if (t !== this.token) { link.close(); return; }
      this.code = code;
      this.greet(t, link, me, other);
      this.host.card(`<h2>Joined again</h2><p>Waiting for ${esc(other)}’s game…</p><div class="row"><button class="quiet" id="back">Leave</button></div>`);
      $('back').onclick = () => this.leave();
    };
    void attempt();
  }

  /** Back to the menu; the campaign stays saved on the host. */
  leave(): void { this.host.title(); }

  /** Closes everything of the game together. Safe to call at any time. */
  end(): void {
    this.token++;
    this.undos = [];
    const s = this.session;
    this.legacy = false;
    this.session = null;
    s?.close(); // says goodbye first, then the room shuts
    this.room?.close();
    this.room = null;
    this.packed = '';
    if (this.round) this.round.over = true;
    this.round = null;
    this.redraw = null;
    this.hello = null;
    this.outcome = null;
    this.c = null;
    document.body.classList.remove('duo', 'blind');
  }
}

/** A result sent by the host, read with care. */
function readOutcome(raw: unknown): Outcome | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>, n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0), b = (v: unknown) => v === true;
  const p = (o.pay && typeof o.pay === 'object' ? o.pay : {}) as Record<string, unknown>, r = o.reward as Record<string, unknown> | null | undefined;
  let reward: Reward | null = null;
  if (r && typeof r === 'object') {
    if (r.kind === 'coins') reward = { kind: 'coins', coins: n(r.coins) };
    else if (r.kind === 'booster' && typeof r.id === 'string' && booster(r.id)) reward = { kind: 'booster', id: r.id };
    else if (r.kind === 'reroll') reward = { kind: 'reroll' };
    else if (r.kind === 'curios' && Array.isArray(r.ids) && r.ids.every((id) => typeof id === 'string' && curio(id))) reward = { kind: 'curios', ids: r.ids as string[] };
  }
  return {
    met: b(o.met), lost: b(o.lost), won: b(o.won), gold: b(o.gold), score: n(o.score), settled: b(o.settled), noRoom: b(o.noRoom), reward,
    pay: { base: n(p.base), pace: n(p.pace), time: n(p.time), whole: n(p.whole), clean: n(p.clean), rules: n(p.rules), total: n(p.total) },
  };
}

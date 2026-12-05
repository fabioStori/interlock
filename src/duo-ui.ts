// The campaign for two: finding each other, the doors, the paintings, the results and the shop, on both devices.
// The host keeps the campaign and decides; the guest is shown it, and asks for what its player chooses.
import { sounds } from './audio/sounds';
import { sitting, type Host, type ShopAsk } from './campaign-ui';
import { adviceFor, choiceHtml, esc, num, plural, resultHtml, routeHtml, standingHtml, tipHtml, wallLabel } from './cards';
import { Campaign, LIFT_PRICE, STANDARD, type Art, type Canvas, type Outcome, type Reward, type Save } from './core/campaign';
import { collection } from './core/collections';
import { USUAL } from './core/difficulty';
import { awards, CHALLENGE_NAMES, challengeLines, challengeNames, challengesAt, creditLine, DEFAULT_NAMES, DUO_TWISTS, duoRules, PLAYER_CSS, roleLines, type Challenge } from './core/duo';
import { lessonHtml, nameTag, newRules, tagged } from './duo-lessons';
import { booster, curio, SHELVES, type ShelfId } from './core/items';
import type { Commission } from './core/mix';
import { Round, type LevelEnd, type RoundSpec } from './core/round';
import type { TwistId } from './core/twists';
import { KeyHand, packSpec, Session, unpackSpec } from './duo-play';
import { bindKeys, keysHtml } from './keys';
import { levelOver, paintingOver, snapshot, step } from './levels';
import { cleanCode, netHost, netJoin, newCode, qrSvg, tabHost, tabJoin, type Link, type Room } from './net';
import * as ask from './params';
import { hang, store, stored } from './store';
import { commissioned, commissionHtml, commissionResult, extrasFor } from './twists-ui';
import { themeOf } from './view/finale';
import { loadImage, preparePicture, type Picture } from './view/picture';

const $ = (id: string) => document.getElementById(id)!;
const SAVE = 'interlock.duo', NAMES = 'interlock.duo.names';
/** Seconds in which the other player can undo a buy. */
const VETO_SECONDS = 4;
const DUO_ON: ReadonlySet<TwistId> = new Set(DUO_TWISTS);
const ASKS = new Set<string>(['buy', 'shelf', 'take', 'sell', 'polish', 'counter', 'reroll', 'move', 'veto', 'ready']);
const SOUNDS = { cash: () => sounds.cash(), pick: () => sounds.pick(), special: () => sounds.special() } as const;
type Sound = keyof typeof SOUNDS;

/** A name typed here or sent from the other device: short, plain, never empty. */
const cleanName = (s: unknown, fallback: string): string => (typeof s === 'string' && s.trim() ? s.trim().replace(/\s+/g, ' ').slice(0, 16) : fallback);
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const seed = () => ask.whole('seed', 0, 2 ** 31 - 1) ?? Math.floor(Math.random() * 2 ** 31);
const tab = () => ask.text('duo') === 'tab';

interface DuoSave { camp: Save; vetoes: number[] }
/** What the campaign for two needs of the page, beyond what a campaign does. */
export interface DuoHost extends Host { drawCards: () => void; pause: (on: boolean) => void }

export class DuoUi {
  session: Session | null = null;
  c: Campaign | null = null;
  private readonly host: DuoHost;
  private room: Room | null = null;
  private round: Round | null = null;
  private picture: Picture | null = null;
  private art: Art | null = null;
  private pair: Canvas[] = [];
  /** The patron's request on the painting in play. */
  private asked: Commission | undefined;
  /** Bumped when anything starts over, so that late answers are dropped. */
  private token = 0;
  private redraw: (() => void) | null = null;
  /** Buys this visit, vetoes left this campaign, and who is ready to go on, by player. */
  private picks = [0, 0];
  private vetoes = [1, 1];
  private ready = [false, false];
  private veto: { by: number; p: number; before: Save | null; until: number; timer: number } | null = null;
  /** One computer: who the shop's clicks are for. */
  private chooser = 0;
  /** The guest: the result, once the host sent it and the painting was varnished here. */
  private outcome: { o: Outcome; goal: number } | null = null;
  private animDone = false;
  private hello: ((name: string) => void) | null = null;
  /** Who has read the pictures of this painting's new rules, by player, and for which painting. */
  private reads = [false, false];
  private readsFor = -1;
  private welcomed = false;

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

  /** Names, a saved campaign, and how the two play: on one computer, or on two devices. */
  setup(): void {
    this.end();
    document.body.classList.add('title');
    const n = this.names(), saved = this.saved();
    this.host.card(`<h2>Two players</h2>
      <p>A campaign of ${STANDARD.length} paintings for two, with one goal for the pair. Each painting asks something of you: corners of your own, one sorting while the other fits, a lamp and a pair of hands. The roles swap every painting.</p>
      <div class="duo-names"><label>Your name <input id="me" maxlength="16" value="${esc(n.me)}" autocomplete="off" spellcheck="false"></label>
        <label>Second player <small>one computer only</small> <input id="friend" maxlength="16" value="${esc(n.friend)}" autocomplete="off" spellcheck="false"></label></div>
      ${saved ? `<label class="check"><input type="checkbox" id="saved" checked> Continue the saved campaign: painting ${saved.c.nextUp + 1} of ${STANDARD.length}</label>` : ''}
      <div class="row modes duo-modes">
        <button class="mode main" id="one-pc"><b>One computer</b><span>One plays with the mouse, the other with W A S D and J K L</span></button>
        <button class="mode" id="host-net"><b>Two devices: host</b><span>Opens a game, with a code for the other device</span></button>
        <button class="mode" id="join-net"><b>Two devices: join</b><span>Type the code shown on the host’s screen</span></button></div>
      <details class="how"><summary>Keys for the second player</summary>${keysHtml()}</details>
      <div class="row"><button class="quiet" id="home">Main menu</button><button class="quiet" data-guide>Guide</button></div>`);
    bindKeys($('card'));
    const read = () => {
      const got = { me: cleanName(($('me') as HTMLInputElement).value, DEFAULT_NAMES[0]), friend: cleanName(($('friend') as HTMLInputElement).value, DEFAULT_NAMES[1]) };
      store(NAMES, got);
      return got;
    };
    const resume = () => (saved && (document.getElementById('saved') as HTMLInputElement | null)?.checked ? saved.save : null);
    $('one-pc').onclick = () => { const g = read(); this.oneComputer(g.me, g.friend, resume()); };
    $('host-net').onclick = () => { const g = read(); void this.hostNet(g.me, resume()); };
    $('join-net').onclick = () => { const g = read(); this.joinCard(g.me); };
    $('home').onclick = () => this.host.title();
    $('one-pc').focus();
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
      this.room = null;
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
    if (this.session) return; // the guest is already here
    this.room = room;
    const code = room.code, link = `${location.origin}${location.pathname}?join=${code}${tab() ? '&duo=tab' : ''}`;
    this.host.card(`<h2>Two devices</h2>
      <p>On the other device, open the game, choose <b>Two players</b>, then <b>Two devices: join</b>, and type this code:</p>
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
    const s = this.open(1, link, [DEFAULT_NAMES[0], me]);
    this.welcomed = false;
    const hi = () => { if (t !== this.token || this.welcomed || this.session !== s) return; s.send({ t: 'hello', name: me }); setTimeout(hi, 1000); };
    hi();
    this.host.card('<h2>Joined</h2><p>Waiting for the host to begin…</p><div class="row"><button class="quiet" id="back">Leave</button></div>');
    $('back').onclick = () => this.leave();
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

  private start(resume: DuoSave | null): void {
    let c: Campaign | null = null;
    try { c = resume ? Campaign.fromJSON(resume.camp, this.host.art) : null; } catch { c = null; }
    if (c?.duo) this.vetoes = [0, 1].map((p) => (resume!.vetoes?.[p] === 0 ? 0 : 1));
    else {
      c = new Campaign(seed(), this.host.art, undefined, USUAL, 'all', true);
      c.index = (ask.whole('painting', 1, STANDARD.length) ?? 1) - 1;
      this.vetoes = [1, 1];
    }
    this.c = c;
    this.picks = [0, 0];
    this.ready = [false, false];
    this.go();
  }

  private save(): void {
    const s = this.session, c = this.c;
    if (!s || s.guest || !c) return;
    store(SAVE, c.phase === 'done' ? null : { camp: clone(c.toJSON()), vetoes: this.vetoes });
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
    else if (c.phase === 'level') this.host.once(() => this.paint());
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
    this.pair = on.has('commission') ? commissioned(list, c.art, c.seed ^ (c.index * 0x2c1b), (x) => c.layout(x)) : list;
    this.session!.send({ t: 'doors', camp: this.snap(), pair: this.pair, names: this.session!.names });
    this.doors();
  }

  private doors(): void {
    const c = this.c!, s = this.session!, pair = this.pair;
    for (const x of pair) { const a = c.art[x.art]; if (a) void loadImage(this.host.base + a.file); }
    document.body.classList.add('title');
    this.readUp();
    if (this.fresh.length && !this.reads[s.me]) { this.lesson(); return; }
    this.host.card(choiceHtml(c, pair, this.host.base));
    pair.forEach((x, i) => { if (x.commission) $('card').querySelector(`[data-door="${i}"]`)?.insertAdjacentHTML('beforeend', commissionHtml(x.commission, this.host.art)); });
    const other = 1 - s.me, waiting = !this.readAll;
    $('card').querySelector('.doors')?.insertAdjacentHTML('beforebegin', `${this.planHtml()}${this.lessonsHtml()}<p class="${waiting ? 'lesson-wait' : ''}">${waiting ? `Waiting for ${nameTag(s.names, other)} to read the new rule` : 'Either of you can choose.'}</p>`);
    if (waiting) for (const b of $('card').querySelectorAll<HTMLButtonElement>('[data-door]')) b.disabled = true;
    const quit = $('quit');
    quit.textContent = s.guest ? 'Leave' : s.link ? 'Save and leave' : 'Save and quit';
    quit.onclick = () => this.leave();
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-door]')) b.onclick = () => {
      const i = Number(b.dataset.door);
      if (!s.guest) { this.pick(i); return; }
      s.send({ t: 'ask', what: 'door', value: String(i) });
      b.setAttribute('aria-pressed', 'true');
      sounds.pick();
    };
  }
  /** Rules this painting asks for that the campaign has not asked for before. */
  private get fresh(): Challenge[] { return this.c ? newRules(this.c.index, this.one) : []; }
  private readUp(): void { if (this.c && this.readsFor !== this.c.index) { this.readsFor = this.c.index; this.reads = [false, false]; } }
  /** Both have read the new rules, or there are none: the doors open. */
  private get readAll(): boolean { this.readUp(); return !this.fresh.length || (this.reads[0]! && this.reads[1]!); }
  /** Before a painting with a rule met for the first time: how it goes, in pictures. Both read it before either chooses. */
  private lesson(): void {
    const c = this.c!, s = this.session!, fresh = this.fresh;
    this.host.card(`<h2>${fresh.length > 1 ? 'New rules' : 'A new rule'}</h2>
      <p class="lesson-roles">${roleLines(c.index, s.names, this.one).map((l) => this.named(l)).join('<br>')}</p>
      ${fresh.map((ch) => lessonHtml(ch, c.index, s.names)).join('')}
      <div class="row"><button class="big-btn" id="lesson-ok">Got it</button></div>`);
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
    this.doors();
  }
  /** The other read the new rules: the doors open, or they wait on. */
  private otherRead(index: number, reads: unknown): void {
    const c = this.c, s = this.session;
    if (!c || !s || index !== c.index || c.phase !== 'choice') return;
    this.readUp();
    const r = Array.isArray(reads) ? reads : [];
    if (s.guest) this.reads[0] = this.reads[0] || r[0] === true;
    else { this.reads[1] = true; s.send({ t: 'read', index: c.index, reads: this.reads }); }
    if (this.reads[s.me]) this.doors();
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
    return `<details class="how lessons"><summary>How it works, in pictures</summary>${challengesAt(i, this.one).map((ch) => lessonHtml(ch, i, this.session!.names)).join('')}</details>`;
  }
  /** Both at one screen: nothing can be hidden from either. */
  private get one(): boolean { return !this.session?.link; }
  /** What this painting asks of the two, by name. */
  private planHtml(i = this.c!.index): string {
    return `<div class="duo-plan"><b class="kicker">${esc(challengeNames(i, this.one))}</b><ul>${this.planLines(i)}</ul></div>`;
  }

  /** One line a rule; with two rules, each says which it is. */
  private planLines(i: number): string {
    const rules = challengesAt(i, this.one), lines = challengeLines(i, this.session!.names, this.one);
    return lines.map((l, k) => `<li>${rules.length > 1 ? `<b>${esc(CHALLENGE_NAMES[rules[k]!])}:</b> ` : ''}${this.named(l)}</li>`).join('');
  }

  private pick(i: number): void {
    this.host.once(async () => {
      const c = this.c, x = this.pair[i];
      if (!c || c.phase !== 'choice' || !x || !this.readAll) return;
      c.choose(x);
      this.save();
      sounds.pick();
      await this.paint();
    });
  }

  // ---- a painting

  private still(t: number): boolean { return t === this.token && !!this.session && !!this.c; }

  /** The host sets the painting up, plays it, and sends it whole, so both rounds are the same. */
  private async paint(): Promise<void> {
    const c = this.c!, s = this.session!, t = this.token, x = c.canvas!, layout = c.layout(x), { rows, cols } = layout, boss = c.boss(), art = c.art[x.art]!;
    const img = await loadImage(this.host.base + art.file);
    if (!this.still(t)) return;
    const plain = preparePicture(img, rows, cols);
    const extra = await extrasFor(this.on(), { art: this.host.art, base: this.host.base, info: art, picture: plain, layout, parts: c.parts(x), cutSeed: c.boardSeed, cut: x.cut, forgeries: 0, commission: x.commission });
    if (!this.still(t)) return;
    const picture = extra.picture, levels = c.levels(x, picture.colors), time = ask.whole('time', 1, 9999);
    if (time) for (const l of levels) l.time = time;
    const spec: RoundSpec = {
      board: { rows, cols, seed: c.boardSeed, looks: picture.looks, layout, marks: c.marks(x), ...(x.cut ? { cut: x.cut } : {}) }, alike: c.rules.alike, ...extra.spec,
      time: 0, target: ask.whole('target', 1, 1e9) ?? x.goal, curios: c.run.curios, polish: c.run.polish, boss: boss?.id ?? null, memo: c.run.memo,
      levels, settle: true, kinds: c.kinds(), ...duoRules(c.index, layout, this.one), ...(c.resume ? { resume: c.resume } : {}),
    };
    // Both tables play the spec as it was sent; the run's own lists go in, as they do for one player.
    const packed = packSpec(spec), mine = unpackSpec(packed);
    Object.assign(mine, { curios: c.run.curios, polish: c.run.polish, memo: c.run.memo });
    const n = s.newEpoch();
    this.asked = x.commission;
    const round = this.play(mine, picture, art, extra.title, s.tall);
    if (!round) return;
    s.send({ t: 'paint', n, camp: this.snap(), spec: packed, tall: s.tall, names: s.names });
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
    const extra = await extrasFor(this.on(), { art: this.host.art, base: this.host.base, info: art, picture: plain, layout, parts: c.parts(x), cutSeed: c.boardSeed, cut: x.cut, forgeries: 0, commission: x.commission });
    if (!this.still(t)) return;
    Object.assign(spec, { curios: c.run.curios, polish: c.run.polish, memo: c.run.memo });
    this.asked = x.commission;
    if (!this.play(spec, extra.picture, art, extra.title, m.tall === true)) return;
    s.sayReady();
    this.opening(true);
  }

  private play(spec: RoundSpec, picture: Picture, art: Art, title: string | null, tall: boolean): Round | null {
    const s = this.session!, c = this.c!, { view } = this.host, boss = c.boss();
    let round: Round;
    try { round = new Round(spec); } catch (e) { console.error(e); this.broken(); return null; }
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
    const levels = spec.levels!.length, act = STANDARD.slice(0, c.index).filter((p) => p.boss).length;
    this.host.begin({
      round, run: c.run, info: art, picture, title, boss: !!boss, sketch: blind ? 0 : [0.5, 0.45, 0.4][Math.min(act, 2)]!,
      name: boss ? boss.name : `Painting ${c.index + 1} of ${STANDARD.length}`,
      note: () => [`Level ${round.level + 1} of ${levels}`, challengeNames(c.index, this.one), boss?.text].filter(Boolean).join('\n'),
      aim: () => standingHtml(c, round),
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
    const lines = start && !r.level ? [`Reach ${num(r.spec.target)} together over ${n} levels`, ...roleLines(c.index, s.names, this.one), 'The clock starts with the first piece'] : [this.openingText()];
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
      const goal = r.spec.target, asked = this.asked, o = c.finish(r);
      if (o.met) hang(painted.id, o.gold ? 'gold' : 'patched');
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
    if (got.o.met) hang(this.art.id, got.o.gold ? 'gold' : 'patched');
    this.host.view.after(0.3, () => this.result(got.o, got.goal));
  }

  private result(o: Outcome, goal: number): void {
    const c = this.c, r = this.round, s = this.session, painted = this.art;
    if (!c || !r || !s || !painted) return;
    const patron = o.met && this.asked && r.commission.size ? commissionResult(this.asked, r.commissionKept, r.spoiled) : '';
    const told = patron + (o.met ? wallLabel(painted, o.gold) : '') + this.creditsHtml(r);
    const advice = o.met ? null : adviceFor(r, c.run), boss = c.boss();
    if (o.lost || o.won) { this.over(o, goal, told, advice); return; }
    this.host.card(resultHtml(c, o, painted, goal, snapshot(this.picture!, r), null, o.met && boss ? boss.name : null, advice, told));
    this.host.show(c.run, 'duo');
    $('go').onclick = () => this.shop();
    $('go').focus();
  }

  private creditsHtml(r: Round): string {
    const names = this.session!.names, list = awards(r.credits, names);
    return `<aside class="label credits"><b class="kicker">On the plaque</b><p>${esc(creditLine(r.credits, names))}</p>${list.length ? `<ul>${list.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}</aside>`;
  }

  /** The campaign is over, won or lost. */
  private over(o: Outcome, goal: number, told: string, advice: string | null): void {
    const c = this.c!, s = this.session!, met = c.gallery.filter((h) => h.met !== false), gold = met.filter((h) => h.gold).length;
    const wall = `<div class="wall">${met.map((h) => { const a = c.art.find((x) => x.id === h.id); return a ? `<figure class="hung ${h.gold ? 'gold' : 'patched'}"><img src="${this.host.base}${a.file}" alt="${esc(a.title)}"></figure>` : ''; }).join('')}</div>`;
    const text = o.won
      ? `${plural(met.length, 'painting')} hung, ${gold} in gold frames. Campaign score ${num(c.score)}.`
      : `${num(o.score)} of ${num(goal)}: the goal was missed, so the campaign for two ends at painting ${c.index + 1} of ${STANDARD.length}, with a score of ${num(c.score)}.`;
    if (o.won) sounds.target();
    this.host.card(`<h2>${o.won ? 'The gallery is complete!' : `${num(Math.max(1, goal - o.score))} short`}</h2>${routeHtml(c)}<p>${text}</p>${advice ? tipHtml(advice) : ''}${told}${wall}
      <div class="row"><button class="quiet" id="home">Main menu</button><button class="big-btn" id="go">New campaign for two</button></div>`);
    $('home').onclick = () => this.leave();
    $('go').onclick = () => {
      if (!s.guest) { this.start(null); return; }
      s.send({ t: 'ask', what: 'again', value: '' });
      $('go').textContent = `Asked ${s.names[0]}`;
    };
    $('go').focus();
  }

  // ---- the shop: one purse, one buy each per visit, and a veto each per campaign

  private shop(): void {
    const ui = this, c = () => ui.c!;
    sounds.cash();
    this.redraw = this.host.shop({
      campaign: true, title: 'Shop',
      get rows() { return ui.bar(); },
      get button() { return ui.leaveText(); },
      next: () => {
        const k = c(), i = k.nextIndex, b = k.boss(i);
        return `${routeHtml(k)}<p>Next: <b>painting ${i + 1} of ${STANDARD.length}</b>, ${esc(challengeNames(i, ui.one))}${b ? `. Boss: <b>${esc(b.name)}</b>. ${esc(b.text)}` : ''}.</p>`;
      },
      counter: () => [
        sitting(c().run, 'on each level of the next painting'),
        { id: 'lift', name: 'Lift the cloths', text: 'Shows the next paintings before you choose', price: LIFT_PRICE, done: c().lifted ? 'Bought' : null },
      ],
      serve: () => false, open: () => false, reroll: () => {}, take: () => false,
      gift: () => c().gift, rerollCost: () => c().rerollCost,
      ask: (what, value) => this.shopAsk(what, value),
      drawn: () => this.shopDrawn(),
      quit: () => this.leave(),
      leave: () => this.shopAsk('ready', ''),
    });
  }
  /** The player whose clicks these are. */
  private get me(): number { const s = this.session!; return s.link ? s.me : this.chooser; }
  private bar(): string {
    const s = this.session!, n = s.names, w = this.veto, now = Date.now();
    const who = (p: number) => `<span class="who" style="--who:${PLAYER_CSS[p]}"><b>${esc(n[p]!)}</b> ${this.picks[p] ? 'has chosen this visit' : 'may buy one thing'} · ${this.vetoes[p] ? 'a veto left' : 'no veto left'}${s.link && this.ready[p] ? ' · <i>ready</i>' : ''}</span>`;
    const turn = s.link ? '' : `<div class="turn" role="group" aria-label="Who is buying">Buying: ${[0, 1].map((p) => `<button class="quiet" data-turn="${p}" aria-pressed="${p === this.chooser}" style="--who:${PLAYER_CSS[p]}">${esc(n[p]!)}</button>`).join('')}</div>`;
    const veto = w && w.until > now && this.vetoes[w.by]
      ? (!s.link || w.by === s.me ? `<button class="quiet veto" id="veto" style="--who:${PLAYER_CSS[w.by]}">${esc(n[w.by]!)}: veto ${esc(n[w.p]!)}’s buy</button>` : `<p class="veto-wait">${esc(n[w.by]!)} may veto that buy for a few seconds</p>`)
      : '';
    return `<div class="duo-bar">${who(0)}${who(1)}${turn}${veto}<p class="small">One purse. Each of you may buy one tool or supply per visit, and once a campaign you can veto the other’s buy within ${VETO_SECONDS} seconds.</p></div>`;
  }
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
    document.getElementById('veto')?.addEventListener('click', () => this.shopAsk('veto', ''));
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-turn]')) b.onclick = () => { this.chooser = Number(b.dataset.turn) ? 1 : 0; sounds.pick(); this.redraw?.(); };
  }

  private shopAsk(what: ShopAsk | 'veto' | 'ready', value: string): void {
    const s = this.session;
    if (!s) return;
    if ((what === 'buy' || what === 'shelf') && this.picks[this.me]) { sounds.deny(); this.host.banner('One buy each', `${s.names[this.me]} has bought this visit`, 1.6, true); return; }
    if (s.guest) { s.send({ t: 'ask', what, value }); return; }
    this.shopAct(what === 'veto' && !s.link ? (this.veto?.by ?? 0) : this.me, what, value);
  }

  /** The host: something a player asked for in the shop, if it may be done. */
  private shopAct(p: number, what: string, v: string): void {
    const c = this.c, s = this.session;
    if (!c || !s || c.phase !== 'shop') return;
    const run = c.run, int = (x: string | undefined) => (x !== undefined && /^\d{1,3}$/.test(x) ? Number(x) : -1);
    let sound: Sound | null = null;
    switch (what) {
      case 'buy': case 'shelf': {
        if (this.picks[p]) return;
        const before = clone(c.toJSON());
        if (what === 'buy') { const o = run.offers[int(v)]; if (!o || !run.buy(o)) return; sound = 'cash'; }
        else { if (!(v in SHELVES) || !c.open(v as ShelfId)) return; sound = 'pick'; }
        this.picks[p]!++;
        this.openVeto(1 - p, p, before);
        break;
      }
      case 'take': if (!c.take(v)) return; sound = 'special'; break;
      case 'sell': {
        const [k, i] = v.split(','), at = int(i), list = k === 'curio' ? run.curios : k === 'booster' ? run.boosters : null;
        if (!list || at < 0 || at >= list.length) return;
        run.sell(k as 'curio' | 'booster', at);
        sound = 'pick';
        break;
      }
      case 'polish': if (!run.polishUp(v)) return; sound = 'special'; break;
      case 'counter': if (!(v === 'lift' ? c.lift() : v === 'sitting' ? run.buySitting() : false)) return; sound = 'cash'; break;
      case 'reroll': if (!c.reroll()) return; sound = 'pick'; break;
      case 'move': {
        const [a, b] = v.split(',').map(int);
        if (a === undefined || b === undefined || a < 0 || b < 0 || a >= run.curios.length || b >= run.curios.length) return;
        run.moveCurio(a, b);
        sound = 'pick';
        break;
      }
      case 'veto': {
        const w = this.veto;
        if (!w || w.by !== p || !this.vetoes[p] || Date.now() > w.until || !w.before) return;
        const back = Campaign.fromJSON(w.before, this.host.art);
        if (!back) return;
        clearTimeout(w.timer);
        this.veto = null;
        this.c = back;
        this.host.show(back.run, 'duo');
        this.vetoes[p]!--;
        this.picks[w.p] = 0;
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
    this.shopChanged(sound);
  }
  private shopChanged(sound: Sound | null): void {
    const w = this.veto;
    this.save();
    this.session?.send({ t: 'shop', camp: this.snap(), picks: this.picks, vetoes: this.vetoes, ready: this.ready, veto: w ? { by: w.by, p: w.p, ms: Math.max(0, w.until - Date.now()) } : null, sound });
    if (sound) SOUNDS[sound]();
    this.redraw?.();
  }
  private openVeto(by: number, p: number, before: Save | null): void {
    if (this.veto) clearTimeout(this.veto.timer);
    if (!this.vetoes[by]) { this.veto = null; return; }
    const until = Date.now() + VETO_SECONDS * 1000;
    const timer = window.setTimeout(() => {
      if (this.veto?.until !== until) return;
      this.veto = null;
      if (this.session?.guest) this.redraw?.(); else if (this.c?.phase === 'shop') this.shopChanged(null);
    }, VETO_SECONDS * 1000 + 50);
    this.veto = { by, p, before, until, timer };
  }
  private leaveShop(): void {
    const c = this.c!;
    if (this.veto) clearTimeout(this.veto.timer);
    this.veto = null;
    c.leaveShop();
    this.picks = [0, 0];
    this.ready = [false, false];
    this.go();
  }

  /** The guest: the shop as the host has it. */
  private shopMirror(m: Record<string, unknown>): void {
    if (!this.mirror(m.camp)) return;
    const pair = (v: unknown, f: (x: unknown) => number | boolean) => (Array.isArray(v) && v.length === 2 ? v.map(f) : null);
    this.picks = (pair(m.picks, (x) => (x === 1 ? 1 : 0)) as number[] | null) ?? this.picks;
    this.vetoes = (pair(m.vetoes, (x) => (x === 0 ? 0 : 1)) as number[] | null) ?? this.vetoes;
    this.ready = (pair(m.ready, (x) => x === true) as boolean[] | null) ?? this.ready;
    const w = m.veto as { by?: unknown; p?: unknown; ms?: unknown } | null;
    if (w && (w.by === 0 || w.by === 1) && (w.p === 0 || w.p === 1) && typeof w.ms === 'number' && w.ms > 0) {
      this.openVeto(w.by, w.p, null);
      if (this.veto) this.veto.until = Date.now() + Math.min(w.ms, VETO_SECONDS * 1000);
    } else { if (this.veto) clearTimeout(this.veto.timer); this.veto = null; }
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
          this.redraw = null;
          this.host.stop();
          try { this.doors(); } catch (e) { console.error(e); this.broken(); }
          return;
        case 'paint': void this.painted(m); return;
        case 'result': {
          if (!this.mirror(m.camp)) return;
          const o = readOutcome(m.o);
          if (o) { this.outcome = { o, goal: typeof m.goal === 'number' ? m.goal : 0 }; this.maybeResult(); }
          return;
        }
        case 'shop': this.shopMirror(m); return;
        case 'read': if (typeof m.index === 'number') this.otherRead(m.index, m.reads); return;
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
    else if (m.what === 'door') { if (c.phase === 'choice' && /^\d$/.test(m.value)) this.pick(Number(m.value)); }
    else if (m.what === 'again') { if (c.phase === 'done') this.start(null); }
    else if (ASKS.has(m.what)) this.shopAct(1, m.what, m.value);
  };

  // ---- the pause card

  pauseHtml(): string {
    const s = this.session;
    if (!s || !this.c) return '';
    return `${this.planHtml()}${this.lessonsHtml()}${s.link ? '' : `<details class="how"><summary>Keys for the second player</summary>${keysHtml()}</details>`}`;
  }
  bindPause(root: HTMLElement): void { if (this.session && !this.session.link) bindKeys(root, (k) => this.session?.keys?.setKeys(k)); }

  // ---- leaving

  private broken(): void {
    this.host.stop();
    this.end();
    this.host.card('<h2>Something went wrong</h2><p>The painting could not be set up on this device.</p><div class="row"><button class="big-btn" id="home">Main menu</button></div>');
    $('home').onclick = () => this.host.title();
  }

  /** The other player left, or the connection dropped. */
  private gone = (): void => {
    const s = this.session;
    if (!s) return;
    const other = s.names[1 - s.me] ?? 'The other player', hosting = !s.guest && !!this.c && this.c.phase !== 'done';
    this.host.stop();
    this.end();
    document.body.classList.add('title');
    this.host.card(`<h2>${esc(other)} left</h2><p>Or the connection dropped.</p><p>${hosting ? 'The campaign is saved on this device. Choose <b>Two players</b> and continue it to pick it up again.' : 'The campaign is kept on the host’s device.'}</p><div class="row"><button class="big-btn" id="home">Main menu</button></div>`);
    $('home').onclick = () => this.host.title();
  };

  /** Back to the main menu; the campaign stays saved on the host. */
  leave(): void { this.host.title(); }

  /** Closes everything of the campaign for two. Safe to call at any time. */
  end(): void {
    this.token++;
    this.room?.close();
    this.room = null;
    if (this.veto) clearTimeout(this.veto.timer);
    this.veto = null;
    const s = this.session;
    this.session = null;
    s?.close();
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
    pay: { base: n(p.base), pace: n(p.pace), time: n(p.time), whole: n(p.whole), clean: n(p.clean), total: n(p.total) },
  };
}

// What the cards say. Pure text: main.ts, campaign-ui.ts and custom-ui.ts wire the buttons.
import { SPARES, STANDARD, type Art, type Campaign, type Canvas, type Outcome, type Reward } from './core/campaign';
import { ALL_BOSSES, BOARDS, boardName, SPLITS, type Custom } from './core/custom';
import { BOOSTERS, booster, curio, fill, LEVELS, polishCost, shelfOf, SHELVES, study, worth, type Booster, type Curio, type ShelfId } from './core/items';
import { SHAPE_NAMES, type Layout } from './core/layout';
import { SUBJECTS, type Subject } from './core/marks';
import { budget, COINS_PER_POINT, cost, FEWER, MOST_COINS, SPARE_POINTS, type Pack } from './core/paintbox';
import type { Round } from './core/round';
import { BOOSTER_SLOTS, CURIO_SLOTS, SHELF_SIZE, type Offer, type Run } from './core/run';
import { say } from './device';
import { pips, shelfIcon, tile } from './icons';
import type { Frame } from './store';
import { LOOK_ORDER, LOOKS, unlocked, type LookId } from './view/looks';

export const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export const num = (v: number): string => Math.round(v).toLocaleString('en');
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
/** Where there are levels, clocks run per level. */
export function textOf(x: Curio | Booster, levels: boolean, level = 1): string {
  const t = fill(x.text, x, level);
  return esc(levels ? t.replace('each round', 'each level').replace('Each round', 'Each level').replace('Rounds last', 'Levels last') : t);
}
const item = (id: string): Curio | Booster => curio(id) ?? booster(id);
/** A card's small drawing and its name, for use within a line. */
const named = (id: string): string => `<span class="named">${tile(id, 1, false)}${esc(item(id).name)}</span>`;
const note = (id: string, text: string): string => `<span class="named">${tile(id, 1, false)}${text}</span>`;

const SUBJECT_NAMES: Record<Subject, string> = { face: 'faces', tree: 'trees or plants' };

function rewardText(r: Reward): string {
  switch (r.kind) {
    case 'coins': return note('coin', `$${r.coins}`);
    case 'booster': return named(r.id);
    case 'reroll': return note('ticket', 'New shelves, once for free');
    case 'curios': return r.ids.map(named).join(' or ');
  }
}

/** A canvas under a cloth: only its outline shows. */
function covered(l: Layout): string {
  const cells = l.cells.map((p) => `M${p % l.cols} ${Math.floor(p / l.cols)}h1v1h-1z`).join('');
  return `<svg class="covered" viewBox="-.35 -.35 ${l.cols + 0.7} ${l.rows + 0.7}" aria-hidden="true"><path class="edge" d="${cells}"/><path class="cloth" d="${cells}"/></svg>`;
}

// ---- campaign

export const sparesText = (n: number): string => (n ? plural(n, 'spare') : 'no spares');
export const sparesHtml = (n: number): string => `<span class="spares" role="img" aria-label="${plural(n, 'spare canvas', 'spare canvases')}">${'▣'.repeat(n)}${'▢'.repeat(Math.max(0, SPARES - n))}</span>`;

/** The ten paintings: how the past ones went, where the player is, and where the bosses wait. */
export function routeHtml(c: Campaign): string {
  const over = c.phase === 'done', entries = c.index + c.tries + (over || (c.phase === 'shop' && c.nextIndex > c.index) ? 1 : 0);
  const skipped = entries - c.gallery.length, now = over ? -1 : c.phase === 'shop' ? c.nextIndex : c.index;
  return `<ol class="route" aria-label="The campaign's paintings">${STANDARD.map((p, i) => {
    // The last painting may have been tried more than once.
    const h = i === now || i > c.index ? undefined : i === STANDARD.length - 1 ? c.gallery[c.gallery.length - 1] : c.gallery[i - skipped];
    const state = i === now ? 'now' : h ? (h.met === false ? 'missed' : h.gold ? 'gold' : 'met') : i < c.index ? 'met' : 'ahead';
    const say = { now: 'you are here', missed: 'goal missed', gold: 'gold frame', met: 'goal reached', ahead: 'ahead' }[state];
    const mark = { now: String(i + 1), missed: '✗', gold: '★', met: '✓', ahead: p.boss ? '♛' : String(i + 1) }[state];
    return `<li class="${state}${p.boss ? ' boss' : ''}" title="Painting ${i + 1}${p.boss ? ', boss' : ''}: ${say}">${p.boss && state === 'now' ? '♛' : mark}</li>`;
  }).join('')}</ol>`;
}

/** What a missed goal would cost, right now. */
export function missText(c: Campaign): string {
  if (!c.spares) return '<b>No spares left: missing this goal ends the campaign.</b>';
  return c.last ? 'Miss it, and a spare canvas buys another go, with a study to help.' : 'Miss it, and a spare canvas covers you: you go on without the reward, but with a study to help.';
}
/** A study as it would be, or is, with this many held. */
const studyText = (id: string, held: number): string => esc(fill(study(id).text, study(id), held));
/** The studies at work, if any. */
export function studiesHtml(c: Campaign): string {
  const n = c.studies.length;
  return n ? `<div class="studies"><b>${n === 1 ? 'Your study' : 'Your studies'}</b>${c.studies.map((id) => `<span class="named">${tile(id, n, false)}<span><b>${study(id).name}.</b> ${studyText(id, n)}</span></span>`).join('')}</div>` : '';
}
const sparesLine = (c: Campaign): string => `Spare canvases ${sparesHtml(c.spares)}`;

/** With something to pack, the paintbox comes next. */
export function introHtml(c: Campaign, pack: boolean): string {
  const bosses = STANDARD.flatMap((p, i) => (p.boss ? [i + 1] : []));
  return `<h2>The campaign</h2>${routeHtml(c)}
    <dl class="plain"><dt>Aim</dt><dd>Finish <b>${STANDARD.length} paintings</b>. Numbers ${bosses.slice(0, -1).join(', ')} and ${bosses[bosses.length - 1]} are bosses.</dd>
    <dt>Each painting</dt><dd><b>3 levels</b>, each with its own clock, and <b>one goal</b> for all three together. Out of time? The holes are filled in grey and you play on.</dd>
    <dt>Missed goals</dt><dd>You have <b>${SPARES} spare canvases</b> ${sparesHtml(c.spares)}. Each covers one missed goal, and you choose a <b>study</b>: strong help until you reach a goal again, and stronger with each miss in a row. Miss with no spare left and the campaign ends.</dd>
    <dt>If it ends</dt><dd>You keep looks, the gallery, and <b>a tool for your paintbox</b>, one more for each boss beaten. What is in the paintbox is yours for good, and can be packed for any campaign.</dd></dl>
    <div class="row"><button class="quiet" id="home">Title</button><button class="quiet" data-guide>Guide</button><button class="big-btn" id="go">${pack ? 'Pack your paintbox' : 'Start'}</button></div>`;
}

/** What goes along on a campaign, bought with points. */
export function packHtml(p: Pack, owned: readonly string[], bosses: number): string {
  const all = budget(bosses), left = all - cost(p);
  const swap = p.boosters.reduce((a, id) => a + booster(id).price, 0); // the one packed makes way
  const card = (id: string, on: boolean, attr: string) => {
    const x = item(id);
    return `<button class="stock kind-${shelfOf(id)}" ${attr} aria-pressed="${on}" ${!on && x.price > left + (owned.includes(id) ? 0 : swap) ? 'disabled' : ''}>${tile(id)}<span><b>${esc(x.name)}</b><small>${textOf(x, true)}</small></span><i class="points">${x.price}</i></button>`;
  };
  const step = (id: string, icon: string, name: string, text: string, less: boolean, more: boolean) =>
    `<div class="stock step">${tile(icon)}<span><b>${name}</b><small>${text}</small></span><button data-step="${id},-1" ${less ? '' : 'disabled'} aria-label="Less">−</button><button data-step="${id},1" ${more ? '' : 'disabled'} aria-label="More">+</button></div>`;
  const spares = SPARES + p.spares, fits = (d: Partial<Pack>) => cost({ ...p, ...d }) <= all;
  return `<h2>Pack your paintbox</h2>
    <p class="budget"><b>${left}</b> of ${all} points left <span class="dots" aria-hidden="true">${Array.from({ length: all }, (_, i) => `<i class="${i < left ? 'on' : ''}"></i>`).join('')}</span></p>
    <h3>Tools <small>yours for good</small></h3>
    ${owned.length ? `<div class="stocks">${owned.map((id) => card(id, p.curios.includes(id), `data-pack="${id}"`)).join('')}</div>` : '<p>Empty so far. Finish a campaign, won or lost, to keep tools here.</p>'}
    <h3>Supplies <small>one at most</small></h3>
    <div class="stocks">${BOOSTERS.map((b) => card(b.id, p.boosters.includes(b.id), `data-pack="${b.id}"`)).join('')}</div>
    <h3>Start with</h3>
    <div class="stocks two">${step('coins', 'coin', `$${4 + p.coins * COINS_PER_POINT}`, `1 point for $${COINS_PER_POINT} more`, p.coins > 0, p.coins < MOST_COINS && left > 0)}
      ${step('spares', 'spare', plural(spares, 'spare canvas', 'spare canvases'), `${SPARE_POINTS} points for one more. One fewer gives 4 points back, two give 7`, p.spares > -FEWER && fits({ spares: p.spares - 1 }), p.spares < 1 && fits({ spares: p.spares + 1 }))}</div>
    <p>Each boss you beat, in any campaign, adds a point.</p>
    <div class="row foot-row"><button class="quiet" id="home">Title</button><button class="quiet" id="none">Take nothing</button><button class="big-btn" id="go">Start</button></div>`;
}

export function choiceHtml(c: Campaign, pair: readonly Canvas[], base: string): string {
  const boss = c.boss(), needs = SUBJECTS.filter((s) => c.run.curios.some((id) => curio(id).subject === s));
  const option = (x: Canvas, i: number) => {
    const l = c.layout(x), marks = needs.length ? c.marks(x) : {}, sizes = c.levelSizes(x);
    const eyes = needs.map((s) => { const n = marks[s]?.length ?? 0; return `<span class="${n ? 'has' : 'none'}">${tile(s)} ${n ? `${SUBJECT_NAMES[s]} on ${plural(n, 'piece')}` : `no ${SUBJECT_NAMES[s]} here`}</span>`; }).join('');
    const kind = x.split === 'outside' ? 'Outside in' : SHAPE_NAMES[x.shape];
    return `<button class="door ${x.special ? 'special' : ''}" data-door="${i}">${c.lifted ? `<img class="covered" src="${base}${c.art[x.art]!.file}" alt="">` : covered(l)}<b>${esc(c.lifted ? c.art[x.art]!.title : c.art[x.art]!.subject)}</b><span>${kind}, ${l.cells.length} pieces</span>
      <small>${sizes.map((n, k) => `${n} in ${x.secs[k]}s`).join(' · ')}</small><span class="goal">Goal ${num(x.goal)}</span>${eyes}<span class="reward">Reward: ${rewardText(x.reward)}</span></button>`;
  };
  return `<h2>Painting ${c.index + 1} of ${STANDARD.length}</h2>${routeHtml(c)}
    ${boss ? `<p class="villain"><b>Boss: ${esc(boss.name)}</b> ${esc(boss.text)}.${c.chainCap === undefined ? '' : ' The flow stops at ×3 on the last level.'}</p>` : ''}
    <p>Choose a canvas. Reach its goal over its three levels together.</p>
    <div class="row doors">${pair.map(option).join('')}</div>
    ${studiesHtml(c)}<p>${missText(c)}</p>
    <p>${sparesLine(c)} &nbsp; Coins <b>$${c.run.coins}</b></p>
    <div class="row"><button class="quiet" data-guide>Guide</button><button class="quiet" id="quit">Save and quit</button></div>`;
}

/** The pause card's account of where things stand. */
export function standingHtml(c: Campaign, r: Round): string {
  return `<p><b>Painting ${c.index + 1} of ${STANDARD.length}, level ${r.level + 1} of ${r.spec.levels!.length}.</b> ${r.targetHit ? 'The goal is reached: finish the painting for a gold frame.' : `${num(r.score)} of ${num(r.spec.target)} points so far.`}</p>
    ${routeHtml(c)}${studiesHtml(c)}<p>${r.targetHit ? '' : missText(c)}</p><p>${sparesLine(c)}</p><p>Quitting saves the campaign. A level you leave starts again from its beginning.</p>`;
}

export function payRows(rows: readonly (readonly [string, number])[]): string {
  return `<div class="payout">${rows.filter(([, v]) => v).map(([t, v]) => `<span>${t}</span><b>+$${v}</b>`).join('')}</div>`;
}

export function resultHtml(c: Campaign, o: Outcome, a: Art, goal: number, img: string, unlock: LookId | null, boss: string | null, advice: string | null): string {
  const p = o.pay, head = boss ? `${esc(boss)} is beaten!` : !o.met ? 'Goal missed' : o.gold ? 'Painting finished!' : 'Painting saved!';
  const spare = !o.spare ? '' : `<p class="callout"><b>A spare canvas covers this one.</b> ${o.again ? 'You get another go at the last painting' : `You go on to painting ${c.nextIndex + 1}, without the reward`}. <b>Choose a study in the shop: it helps until you reach a goal.</b> ${c.spares ? `Left: ${sparesHtml(c.spares)}` : 'That was the last one: the next missed goal ends the campaign.'}</p>`;
  return `<h2>${head}</h2>${routeHtml(c)}<figure class="hung ${o.gold ? 'gold' : 'patched'}"><img src="${img}" alt=""><figcaption>${esc(a.title)}, ${esc(a.artist)}, ${esc(a.date)}</figcaption></figure>
    <p><b>${num(o.score)}</b> of ${num(goal)}${o.gold ? '' : '. Missed pieces stay grey'}</p>${spare}${advice ? tipHtml(advice) : ''}
    ${payRows([[boss ? 'Boss' : 'Painting', p.base], ['On pace', p.pace], ['Time left', p.time], ['Every piece placed', p.whole], ['No mistakes', p.clean]])}
    ${o.reward ? `<p>Reward: <b>${rewardText(o.reward)}</b>${o.reward.kind === 'curios' ? ', waiting in the shop' : ''}</p>` : ''}
    ${unlock ? unlockHtml(unlock) : ''}
    <div class="row"><button class="big-btn" id="go">To the shop</button></div>`;
}
const unlockHtml = (id: LookId): string => `<div class="unlock"><div class="mini" data-mini="${id}">${LOOKS[id].scene}</div><div><b>New look: ${LOOKS[id].name}</b><span>${LOOKS[id].note}</span></div><button class="quiet" data-wear="${id}">Wear it</button></div>`;

export function overHtml(c: Campaign, o: Outcome, goal: number, unlock: LookId | null, base: string, keep: { from: readonly string[]; chosen: readonly string[]; n: number }, advice: string | null): string {
  const met = c.gallery.filter((h) => h.met !== false), gold = met.filter((h) => h.gold).length;
  const wall = `<div class="wall">${met.map((h) => { const a = c.art.find((x) => x.id === h.id)!; return `<figure class="hung ${h.gold ? 'gold' : 'patched'}"><img src="${base}${a.file}" alt="${esc(a.title)}"></figure>`; }).join('')}</div>`;
  if (o.won) return `<h2>The gallery is complete!</h2>${routeHtml(c)}<p>${plural(met.length, 'painting')} hung, ${gold} in gold frames. Campaign score ${num(c.score)}.</p>
    ${wall}${unlock ? unlockHtml(unlock) : ''}${keepHtml(keep)}<div class="row"><button class="quiet" id="home">Title</button><button class="big-btn" id="go">New campaign</button></div>`;
  return `<h2>${num(Math.max(1, goal - o.score))} short</h2>${routeHtml(c)}
    <p>${num(o.score)} of ${num(goal)}, with no spare canvas left. The campaign ends at painting ${c.index + 1} of ${STANDARD.length}, with a score of ${num(c.score)}.</p>
    ${advice ? tipHtml(advice) : ''}${keepHtml(keep)}
    <dl class="plain"><dt>Kept</dt><dd>Looks, beaten bosses, the gallery and your paintbox</dd><dt>Starts over</dt><dd>Coins, supplies, the other tools, their polish and your place. All ${SPARES} spares are back</dd></dl>
    ${wall}<div class="row"><button class="quiet" id="home">Title</button><button class="big-btn" id="go">Try again</button></div>`;
}

/** Which tools go into the paintbox for good. */
function keepHtml(k: { from: readonly string[]; chosen: readonly string[]; n: number }): string {
  if (!k.from.length) return '<p class="callout">No new tool for the paintbox this time.</p>';
  const n = Math.min(k.n, k.from.length);
  return `<div class="giftbox"><b>Keep ${n === 1 ? 'a tool' : `${n} tools`} for good</b><p>${n === 1 ? 'It goes' : 'They go'} into your paintbox, ready to pack for any campaign.</p>
    <div class="stocks">${k.from.map((id) => `<button class="stock kind-${shelfOf(id)}" data-keep="${id}" aria-pressed="${k.chosen.includes(id)}">${tile(id)}<span><b>${esc(curio(id).name)}</b><small>${textOf(curio(id), true)}</small></span></button>`).join('')}</div></div>`;
}

// ---- after a missed goal

export const tipHtml = (text: string): string => `<p class="callout"><b>Tip:</b> ${text}</p>`;
/** The one thing that would have helped most. */
export function adviceFor(r: Round, run: Run): string | null {
  if (run.boosters.length) return `You still had ${plural(run.boosters.length, 'supply', 'supplies')}. Use them: ${say('press <kbd>1</kbd>', 'tap one')} as soon as a level turns tight.`;
  if (r.mistakes >= 4) return `${plural(r.mistakes, 'mistake')} cost you time, the palette and the flow. Not sure about a piece? Park it on clear table, which is free.`;
  if (r.slams >= 6 && r.joins * 2 < r.slams) return 'Most of your placements were single pieces. Join two or three beside the canvas first: the palette and the size both raise the score.';
  if (r.bestCombo < 8) return `Your longest flow was ${r.bestCombo}. Each step adds +0.5 to the multiplier, so keep fitting pieces without a pause.`;
  return null;
}

// ---- shop

/** Something sold over the counter, at any visit. */
export interface Service { id: 'spare' | 'sitting' | 'lift'; name: string; text: string; price: number; /** Why there is nothing more to buy. */ done: string | null }
export interface ShopView { title: string; rows: string; next: string; button: string; rerollCost: number; gift: readonly string[]; campaign: boolean; counter: readonly Service[]; studies: { offer: readonly string[]; held: readonly string[] } }

const price = (cost: number, coins: number): string => `<span class="price ${cost > coins ? 'dear' : ''}">$${cost}</span>`;
export function shopHtml(run: Run, v: ShopView): string {
  const room = run.curios.length < CURIO_SLOTS;
  const offer = (id: string, attr: string, off: boolean, tag: string) =>
    `<button class="offer kind-${shelfOf(id)}" ${attr} ${off ? 'disabled' : ''}>${tile(id)}<b>${esc(item(id).name)}</b><span class="text">${textOf(item(id), v.campaign)}</span>${tag}</button>`;
  const gift = v.gift.length ? `<section class="zone giftbox"><h3>Your reward <small>take one</small></h3><div class="row">${v.gift.map((id) => offer(id, `data-take="${id}"`, !room, `<span class="price">${room ? 'Free' : 'Sell one first'}</span>`)).join('')}</div></section>` : '';
  const { offer: lessons, held } = v.studies, one = (id: string, n: number) => `${tile(id, n)}<span><b>${study(id).name}</b><small>${studyText(id, n)}</small></span>`;
  const help = !lessons.length && !held.length ? '' : `<section class="zone help"><h3>${lessons.length ? `Choose a study <small>it helps until you reach a goal${held.length ? ', and makes the others stronger' : ''}</small>` : 'Your studies <small>until you reach a goal</small>'}</h3>
    <div class="stocks">${lessons.map((id) => `<button class="stock kind-study" data-study="${id}">${one(id, held.length + 1)}</button>`).join('')}${held.map((id) => `<div class="stock held">${one(id, held.length + (lessons.length ? 1 : 0))}</div>`).join('')}</div></section>`;
  const shelf = (id: ShelfId) => {
    const s = SHELVES[id], prices = s.ids.map((x) => item(x).price), low = Math.min(...prices), high = Math.max(...prices);
    return `<button class="offer shelf kind-${id}" data-shelf="${id}">${shelfIcon(id)}<b>${s.name}</b><span class="text">${s.text}</span><span class="price">Up to ${SHELF_SIZE}, $${low}${high > low ? `⁠–⁠${high}` : ''}</span></button>`;
  };
  const offers = run.offers.map((o: Offer, i) => {
    if (o.sold) return `<div class="offer sold" role="img" aria-label="${esc(item(o.id).name)}, bought"><span class="hook">${tile(o.id, 1, false)}</span><b>Bought</b></div>`;
    const full = o.kind === 'curio' ? !room : run.boosters.length >= BOOSTER_SLOTS;
    return offer(o.id, `data-buy="${i}"`, o.price > run.coins || full, full ? '<span class="price dear">No room</span>' : price(o.price, run.coins));
  }).join('');
  const head = run.shelves.length > 1 ? 'open one of two shelves, the other goes away' : run.shelves.length ? 'open the shelf' : run.shelf ? `${SHELVES[run.shelf].name}, ${run.shelf === 'boosters' ? 'one use each' : 'always on'}` : '';
  const tools = Array.from({ length: CURIO_SLOTS }, (_, i) => {
    const id = run.curios[i];
    if (!id) return `<li class="slot empty"><i class="n">${i + 1}</i><small>Room for a tool</small></li>`;
    const x = curio(id), level = run.level(id), up = polishCost(level), now = fill(x.badge, x, level), after = level < LEVELS ? fill(x.badge, x, level + 1) : now;
    return `<li class="slot tool kind-${shelfOf(id)}" data-tool="${i}" tabindex="0" aria-label="${esc(x.name)}, number ${i + 1}. Arrow keys move it"><i class="n">${i + 1}</i><span class="grab">${tile(id, level)}</span><b>${esc(x.name)}</b>${pips(level)}<span class="text">${textOf(x, v.campaign, level)}</span>
      <span class="acts">${up === null ? '<em>Fully polished</em>' : `<button class="polish" data-polish="${id}" ${up > run.coins ? 'disabled' : ''} title="Polished: ${textOf(x, v.campaign, level + 1)}">Polish $${up}${after !== now ? `<small>${esc(now)} → ${esc(after)}</small>` : ''}</button>`}<button data-sell="curio,${i}">Sell $${worth(x, level)}</button></span></li>`;
  }).join('');
  const supplies = Array.from({ length: BOOSTER_SLOTS }, (_, i) => {
    const id = run.boosters[i];
    return id ? `<li class="slot supply kind-boosters">${tile(id)}<span><b>${esc(booster(id).name)}</b><small>${textOf(booster(id), v.campaign)}</small></span><button data-sell="booster,${i}">Sell $${worth(booster(id))}</button></li>` : '<li class="slot supply empty"><small>Room for a supply</small></li>';
  }).join('');
  const counter = v.counter.map((s) => `<button class="stock service" data-counter="${s.id}" ${s.done !== null || s.price > run.coins ? 'disabled' : ''}>${tile(s.id)}<span><b>${s.name}</b><small>${s.text}</small></span>${s.done === null ? price(s.price, run.coins) : `<span class="price done">${s.done}</span>`}</button>`).join('');
  return `<div class="shop"><header><h2>${v.title}</h2><span class="purse" title="Your coins">${tile('coin')}<b>$${run.coins}</b></span></header>${v.rows}${help}${gift}
    <div class="cols">
      <section class="zone sale"><h3>For sale <small>${head}</small></h3><div class="row">${run.shelves.length ? run.shelves.map(shelf).join('') : offers}</div></section>
      <section class="zone counter"><h3>Counter <small>always here</small></h3>${counter}</section>
      <section class="zone mine"><h3>Your tools <small>always on, worked from 1 to ${CURIO_SLOTS}${run.curios.length > 1 ? `. Drag ${say('one', 'a picture')} to change the order` : ''}</small></h3><ol class="slots" id="slots">${tools}</ol></section>
      <section class="zone"><h3>Your supplies <small>one use each</small></h3><ul class="supplies">${supplies}</ul></section>
    </div>
    <div class="next">${v.next}</div>
    <div class="row foot-row"><button class="quiet" data-guide>Guide</button>${v.campaign ? '<button class="quiet" id="quit">Save and quit</button>' : ''}<button class="quiet" id="reroll" title="Draws two new shelves" ${run.coins < v.rerollCost ? 'disabled' : ''}>New shelves ${v.rerollCost ? `$${v.rerollCost}` : 'free'}</button><button class="big-btn" id="go" ${lessons.length ? 'disabled title="Choose a study first"' : ''}>${v.button}</button></div></div>`;
}

// ---- custom

export function customHtml(c: Custom, art: readonly Art[]): string {
  const opt = (value: string, name: string, on: boolean) => `<option value="${esc(value)}" ${on ? 'selected' : ''}>${esc(name)}</option>`;
  const pick = (id: string, label: string, body: string, value = '') => `<label>${label}<select name="${id}" ${value}>${body}</select></label>`;
  const write = (id: string, label: string, value: number | null, hint: string) => `<label>${label}<input name="${id}" type="number" min="0" step="1" value="${value ?? ''}" placeholder="${hint}"></label>`;
  const boards = BOARDS.includes(c.board) ? BOARDS : [c.board, ...BOARDS];
  const curios = (id: string | undefined) => `<option value="">–</option>${(Object.keys(SHELVES) as ShelfId[]).filter((s) => s !== 'boosters').map((s) => `<optgroup label="${SHELVES[s].name}">${SHELVES[s].ids.map((x) => opt(x, curio(x).name, x === id)).join('')}</optgroup>`).join('')}`;
  const boosters = (id: string | undefined) => `<option value="">–</option>${BOOSTERS.map((b) => opt(b.id, b.name, b.id === id)).join('')}`;
  return `<h2>Custom</h2><p>One painting, your rules. Nothing is at stake.</p>
    <div class="form">
      ${pick('art', 'Painting', opt('', 'Any', !c.art) + art.map((a) => opt(a.id, a.title, a.id === c.art)).join(''))}
      ${pick('board', 'Board', boards.map((b) => opt(b, boardName(b), b === c.board)).join(''))}
      ${pick('levels', 'Levels', SPLITS.map(([id, name]) => opt(id, name, id === c.split)).join(''))}
      ${write('secs', 'Seconds a level <small>0: no clock</small>', c.secs, '60')}
      ${write('goal', 'Goal <small>empty: none</small>', c.goal || null, 'None')}
      ${pick('boss', 'Boss', opt('', 'None', !c.boss) + ALL_BOSSES.map((b) => opt(b.id, `${b.name}: ${b.text}`, b.id === c.boss)).join(''))}
    </div>
    <fieldset class="form"><legend>Tools, always on</legend>${Array.from({ length: CURIO_SLOTS }, (_, i) => `<select name="curio" aria-label="Tool ${i + 1}">${curios(c.curios[i])}</select>`).join('')}</fieldset>
    <div class="form two"><fieldset class="form"><legend>Supplies, one use</legend>${Array.from({ length: BOOSTER_SLOTS }, (_, i) => `<select name="booster" aria-label="Supply ${i + 1}">${boosters(c.boosters[i])}</select>`).join('')}</fieldset>
      ${write('seed', 'Seed <small>empty: a new deal each time</small>', c.seed, 'Random')}</div>
    <div class="row"><button class="quiet" id="home">Title</button><button class="quiet" id="plain">Reset</button><button class="quiet" id="copy">Copy link</button><button class="big-btn" id="go">Play</button></div>`;
}

export function customResultHtml(r: Round, a: Art, img: string, met: boolean): string {
  const goal = Number.isFinite(r.spec.target), left = r.patched.length, gold = left === 0;
  return `<h2>${met ? (goal ? 'Goal reached!' : 'Painting finished!') : goal ? `${num(r.spec.target - r.score)} short` : 'Out of time'}</h2><figure class="hung ${gold ? 'gold' : 'patched'}"><img src="${img}" alt=""><figcaption>${esc(a.title)}, ${esc(a.artist)}, ${esc(a.date)}</figcaption></figure>
    <p><b>${num(r.score)}</b>${goal ? ` of ${num(r.spec.target)}` : ' points'}${left ? `. ${plural(left, 'piece')} left grey` : ''}</p>
    <p>Best placement ${num(r.bestSlam)} · Longest flow ${r.bestCombo} · Mistakes ${r.mistakes}</p>
    <div class="row"><button class="quiet" id="home">Title</button><button class="quiet" id="change">Change</button><button class="big-btn" id="go">Again</button></div>`;
}

// ---- gallery and looks

export function galleryHtml(art: readonly Art[], hung: Record<string, Frame>, base: string): string {
  const n = art.filter((a) => hung[a.id]).length, gold = art.filter((a) => hung[a.id] === 'gold').length;
  return `<h2>Gallery</h2><p>${n} of ${art.length} paintings hung, ${gold} in gold frames. Reach a goal in the campaign to hang a painting; place every piece in time for gold.</p>
    <div class="wall">${art.map((a) => (hung[a.id] ? `<figure class="hung ${hung[a.id]}"><img src="${base}${a.file}" alt=""><figcaption>${esc(a.title)}, ${esc(a.artist)}</figcaption></figure>` : '<figure class="hung empty"><span>?</span></figure>')).join('')}</div>
    <div class="row"><button class="big-btn" id="home">Back</button></div>`;
}

export function looksHtml(bosses: number, worn: LookId): string {
  const have = unlocked(bosses);
  return `<h2>Looks</h2><p>Each boss you defeat in the campaign hands you the next look.</p><div class="row looks">${LOOK_ORDER.map((id, i) => {
    const l = LOOKS[id], ok = have.includes(id);
    return `<button class="lookcard" data-wear="${id}" ${ok ? '' : 'disabled'} aria-pressed="${id === worn}"><div class="mini" data-mini="${id}">${l.scene}</div><b>${l.name}</b><small>${ok ? (id === worn ? 'In use' : l.note) : `Defeat ${plural(i - bosses, 'more boss', 'more bosses')}`}</small></button>`;
  }).join('')}</div><div class="row"><button class="big-btn" id="home">Back</button></div>`;
}

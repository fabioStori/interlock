// What the cards say. Pure text: main.ts, campaign-ui.ts and custom-ui.ts wire the buttons.
import { SPARES, STANDARD, type Art, type Campaign, type Canvas, type Outcome, type Reward } from './core/campaign';
import { ALL_BOSSES, BOARDS, boardName, SPLITS, type Custom } from './core/custom';
import { BOOSTERS, booster, curio, SHELVES, type Booster, type Curio, type ShelfId } from './core/items';
import { SHAPE_NAMES, type Layout } from './core/layout';
import { SUBJECTS, type Subject } from './core/marks';
import type { Round } from './core/round';
import { BOOSTER_SLOTS, CURIO_SLOTS, SHELF_SIZE, type Offer, type Run } from './core/run';
import { say } from './device';
import type { Frame } from './store';
import { LOOK_ORDER, LOOKS, unlocked, type LookId } from './view/looks';

export const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export const num = (v: number): string => Math.round(v).toLocaleString('en');
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
/** Where there are levels, clocks run per level. */
export const textOf = (x: Curio | Booster, levels: boolean): string => esc(levels ? x.text.replace('each round', 'each level').replace('Rounds last', 'Levels last') : x.text);

const SUBJECT_NAMES: Record<Subject, string> = { face: 'faces', tree: 'trees or plants' };
const ICONS: Record<Subject, string> = { face: '🎭', tree: '🌳' };

function rewardText(r: Reward): string {
  switch (r.kind) {
    case 'coins': return `$${r.coins}`;
    case 'booster': return `${booster(r.id).icon} ${esc(booster(r.id).name)}`;
    case 'reroll': return '🎟️ A free reroll';
    case 'curios': return `🎁 ${r.ids.map((id) => esc(curio(id).name)).join(' or ')}`;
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
  return c.last ? 'Miss it, and a spare canvas buys another go.' : 'Miss it, and a spare canvas covers you: you go on, without the reward.';
}
const sparesLine = (c: Campaign): string => `Spare canvases ${sparesHtml(c.spares)}`;

export function introHtml(c: Campaign, kept: string | null): string {
  const bosses = STANDARD.flatMap((p, i) => (p.boss ? [i + 1] : []));
  return `<h2>The campaign</h2>${routeHtml(c)}
    <dl class="plain"><dt>Aim</dt><dd>Finish <b>${STANDARD.length} paintings</b>. Numbers ${bosses.slice(0, -1).join(', ')} and ${bosses[bosses.length - 1]} are bosses.</dd>
    <dt>Each painting</dt><dd><b>3 levels</b>, each with its own clock, and <b>one goal</b> for all three together. Out of time? The holes are filled in grey and you play on.</dd>
    <dt>Missed goals</dt><dd>You have <b>${SPARES} spare canvases</b> ${sparesHtml(c.spares)}. Each covers one missed goal. Miss with none left and the campaign ends.</dd>
    <dt>If it ends</dt><dd>You keep looks, the gallery and one curio of your choice. Coins and the rest start over.</dd></dl>
    ${kept ? `<p>Your keepsake from last time: <b>${curio(kept).icon} ${esc(curio(kept).name)}</b>. ${textOf(curio(kept), true)}.</p>` : ''}
    <div class="row"><button class="quiet" id="home">Title</button><button class="quiet" data-guide>Guide</button><button class="big-btn" id="go">Start</button></div>`;
}

export function choiceHtml(c: Campaign, pair: readonly Canvas[]): string {
  const boss = c.boss(), needs = SUBJECTS.filter((s) => c.run.curios.some((id) => curio(id).subject === s));
  const option = (x: Canvas, i: number) => {
    const l = c.layout(x), marks = needs.length ? c.marks(x) : {}, sizes = c.levelSizes(x);
    const eyes = needs.map((s) => { const n = marks[s]?.length ?? 0; return `<span class="${n ? 'has' : 'none'}">${ICONS[s]} ${n ? `${SUBJECT_NAMES[s]} on ${plural(n, 'piece')}` : `no ${SUBJECT_NAMES[s]} here`}</span>`; }).join('');
    const kind = x.split === 'outside' ? 'Outside in' : SHAPE_NAMES[x.shape];
    return `<button class="door ${x.special ? 'special' : ''}" data-door="${i}">${covered(l)}<b>${esc(c.art[x.art]!.subject)}</b><span>${kind}, ${l.cells.length} pieces</span>
      <small>${sizes.map((n, k) => `${n} in ${x.secs[k]}s`).join(' · ')}</small><span class="goal">Goal ${num(x.goal)}</span>${eyes}<span class="reward">Reward: ${rewardText(x.reward)}</span></button>`;
  };
  return `<h2>Painting ${c.index + 1} of ${STANDARD.length}</h2>${routeHtml(c)}
    ${boss ? `<p class="villain"><b>Boss: ${esc(boss.name)}</b> ${esc(boss.text)}.${c.chainCap === undefined ? '' : ' The chain stops at ×3 on the last level.'}</p>` : ''}
    <p>Choose a canvas. Reach its goal over its three levels together.</p>
    <div class="row doors">${pair.map(option).join('')}</div>
    <p>${missText(c)}</p>
    <p>${sparesLine(c)} &nbsp; Coins <b>$${c.run.coins}</b></p>
    <div class="row"><button class="quiet" data-guide>Guide</button><button class="quiet" id="quit">Save and quit</button></div>`;
}

/** The pause card's account of where things stand. */
export function standingHtml(c: Campaign, r: Round): string {
  return `<p><b>Painting ${c.index + 1} of ${STANDARD.length}, level ${r.level + 1} of ${r.spec.levels!.length}.</b> ${r.targetHit ? 'The goal is reached: finish the painting for a gold frame.' : `${num(r.score)} of ${num(r.spec.target)} points so far.`}</p>
    ${routeHtml(c)}<p>${r.targetHit ? '' : missText(c)}</p><p>${sparesLine(c)}</p><p>Quitting saves the campaign. A level you leave starts again from its beginning.</p>`;
}

export function payRows(rows: readonly (readonly [string, number])[]): string {
  return `<div class="payout">${rows.filter(([, v]) => v).map(([t, v]) => `<span>${t}</span><b>+$${v}</b>`).join('')}</div>`;
}

export function resultHtml(c: Campaign, o: Outcome, a: Art, goal: number, img: string, unlock: LookId | null, boss: string | null, advice: string | null): string {
  const p = o.pay, head = boss ? `${esc(boss)} is beaten!` : !o.met ? 'Goal missed' : o.gold ? 'Painting finished!' : 'Painting saved!';
  const spare = !o.spare ? '' : `<p class="callout"><b>A spare canvas covers this one.</b> ${o.again ? 'You get another go at the last painting' : `You go on to painting ${c.nextIndex + 1}, without the reward`}. ${c.spares ? `Left: ${sparesHtml(c.spares)}` : 'That was the last one: the next missed goal ends the campaign.'}</p>`;
  return `<h2>${head}</h2>${routeHtml(c)}<figure class="hung ${o.gold ? 'gold' : 'patched'}"><img src="${img}" alt=""><figcaption>${esc(a.title)}, ${esc(a.artist)}, ${esc(a.date)}</figcaption></figure>
    <p><b>${num(o.score)}</b> of ${num(goal)}${o.gold ? '' : '. Missed pieces stay grey'}</p>${spare}${advice ? tipHtml(advice) : ''}
    ${payRows([[boss ? 'Boss' : 'Painting', p.base], ['On pace', p.pace], ['Time left', p.time], ['Every piece placed', p.whole], ['No mistakes', p.clean]])}
    ${o.reward ? `<p>Reward: <b>${rewardText(o.reward)}</b>${o.reward.kind === 'curios' ? ', waiting in the shop' : ''}</p>` : ''}
    ${unlock ? unlockHtml(unlock) : ''}
    <div class="row"><button class="big-btn" id="go">To the shop</button></div>`;
}
const unlockHtml = (id: LookId): string => `<div class="unlock"><div class="mini" data-mini="${id}">${LOOKS[id].scene}</div><div><b>New look: ${LOOKS[id].name}</b><span>${LOOKS[id].note}</span></div><button class="quiet" data-wear="${id}">Wear it</button></div>`;

export function overHtml(c: Campaign, o: Outcome, goal: number, unlock: LookId | null, base: string, kept: string | null, advice: string | null): string {
  const met = c.gallery.filter((h) => h.met !== false), gold = met.filter((h) => h.gold).length;
  const wall = `<div class="wall">${met.map((h) => { const a = c.art.find((x) => x.id === h.id)!; return `<figure class="hung ${h.gold ? 'gold' : 'patched'}"><img src="${base}${a.file}" alt="${esc(a.title)}"></figure>`; }).join('')}</div>`;
  if (o.won) return `<h2>The gallery is complete!</h2>${routeHtml(c)}<p>${plural(met.length, 'painting')} hung, ${gold} in gold frames. Campaign score ${num(c.score)}.</p>
    ${wall}${unlock ? unlockHtml(unlock) : ''}<div class="row"><button class="quiet" id="home">Title</button><button class="big-btn" id="go">New campaign</button></div>`;
  const keep = c.run.curios.length
    ? `<p><b>Choose a keepsake.</b> Your next campaign starts with it.</p><div class="row keep">${c.run.curios.map((id) => `<button class="quiet" data-keep="${id}" aria-pressed="${id === kept}" title="${textOf(curio(id), true)}">${curio(id).icon} ${esc(curio(id).name)}</button>`).join('')}</div>`
    : '<p>You owned no curio, so there is no keepsake to take along this time.</p>';
  return `<h2>${num(Math.max(1, goal - o.score))} short</h2>${routeHtml(c)}
    <p>${num(o.score)} of ${num(goal)}, with no spare canvas left. The campaign ends at painting ${c.index + 1} of ${STANDARD.length}, with a score of ${num(c.score)}.</p>
    ${advice ? tipHtml(advice) : ''}${keep}
    <dl class="plain"><dt>Kept</dt><dd>Looks, beaten bosses, the gallery${c.run.curios.length ? ', the keepsake' : ''}</dd><dt>Starts over</dt><dd>Coins, boosters, the other curios and your place. All ${SPARES} spares are back</dd></dl>
    ${wall}<div class="row"><button class="quiet" id="home">Title</button><button class="big-btn" id="go">Try again</button></div>`;
}

// ---- after a missed goal

export const tipHtml = (text: string): string => `<p class="callout"><b>Tip:</b> ${text}</p>`;
/** The one thing that would have helped most. */
export function adviceFor(r: Round, run: Run): string | null {
  if (run.boosters.length) return `You still had ${plural(run.boosters.length, 'booster')}. Use them: ${say('press <kbd>1</kbd>', 'tap one')} as soon as a level turns tight.`;
  if (r.mistakes >= 4) return `${plural(r.mistakes, 'mistake')} cost you time, the pot and the chain. Not sure about a piece? Park it on clear table, which is free.`;
  if (r.slams >= 6 && r.joins * 2 < r.slams) return 'Most of your slams were single pieces. Join two or three beside the canvas first: the pot and the size both raise the score.';
  if (r.bestCombo < 8) return `Your longest chain was ${r.bestCombo}. Each link adds +0.5 to the multiplier, so keep fitting pieces without a pause.`;
  return null;
}

// ---- shop

export interface ShopView { title: string; rows: string; next: string; button: string; rerollCost: number; gift: readonly string[]; campaign: boolean }
export function shopHtml(run: Run, v: ShopView): string {
  const mine = (kind: 'curio' | 'booster', ids: string[], slots: number) => `<div class="own"><span class="kind">${kind === 'curio' ? 'Always on' : 'One use'} <small>${ids.length}/${slots}</small></span>${ids.map((id, i) => {
    const x = kind === 'curio' ? curio(id) : booster(id);
    return `<div class="mine" title="${textOf(x, v.campaign)}"><span>${x.icon} ${esc(x.name)}</span>${kind === 'curio' ? `<button data-move="${i},-1" aria-label="Move ${esc(x.name)} left">◀</button><button data-move="${i},1" aria-label="Move ${esc(x.name)} right">▶</button>` : ''}<button data-sell="${kind},${i}">Sell $${Math.floor(x.price / 2)}</button></div>`;
  }).join('') || '<small>none yet</small>'}</div>`;
  const room = run.curios.length < CURIO_SLOTS;
  const offer = (x: Curio | Booster, cls: string, attr: string, off: boolean, price: string) =>
    `<button class="offer ${cls}" ${attr} ${off ? 'disabled' : ''}><span class="icon">${x.icon}</span>${esc(x.name)}<span class="text">${textOf(x, v.campaign)}</span><span class="price">${price}</span></button>`;
  const gift = v.gift.length ? `<div class="giftbox"><b>Your reward: take one</b><div class="row">${v.gift.map((id) => offer(curio(id), 'gift', `data-take="${id}"`, !room, room ? 'Free' : 'Sell one first')).join('')}</div></div>` : '';
  const shelf = (id: ShelfId) => {
    const s = SHELVES[id], one = id === 'boosters', prices = s.ids.map((x) => (one ? booster(x) : curio(x)).price), low = Math.min(...prices), high = Math.max(...prices);
    return `<button class="offer shelf ${one ? 'booster' : 'curio'}" data-shelf="${id}"><span class="kind">${one ? 'One use' : 'Always on'}</span><span class="icon">${s.icon}</span>${s.name}<span class="text">${s.text}<br>Up to ${SHELF_SIZE} to choose from</span><span class="price">$${low}${high > low ? `–${high}` : ''}</span></button>`;
  };
  const offers = run.offers.map((o: Offer, i) => {
    const full = o.kind === 'curio' ? !room : run.boosters.length >= BOOSTER_SLOTS;
    return offer(o.kind === 'curio' ? curio(o.id) : booster(o.id), `${o.kind} ${o.sold ? 'sold' : ''}`, `data-buy="${i}"`, o.price > run.coins || full, full ? 'No room' : `$${o.price}`);
  }).join('');
  const open = run.shelf ? SHELVES[run.shelf] : null;
  const head = run.shelves.length ? `<p>${run.shelves.length > 1 ? '<b>Open one of two shelves.</b> The other goes away.' : 'Open the shelf.'}</p>` : open ? `<p><b>${open.icon} ${open.name}</b>, ${run.shelf === 'boosters' ? 'one use each' : 'always on'}</p>` : '';
  return `<h2>${v.title} <span class="purse">$${run.coins}</span></h2>${v.rows}${gift}${head}
    <div class="row">${run.shelves.length ? run.shelves.map(shelf).join('') : offers}</div>
    <div class="owned">${mine('curio', run.curios, CURIO_SLOTS)}${mine('booster', run.boosters, BOOSTER_SLOTS)}</div>
    <div>${v.next}</div>
    <div class="row"><button class="quiet" data-guide>Guide</button>${v.campaign ? '<button class="quiet" id="quit">Save and quit</button>' : ''}<button class="quiet" id="reroll" title="Draws two new shelves" ${run.coins < v.rerollCost ? 'disabled' : ''}>New shelves ${v.rerollCost ? `$${v.rerollCost}` : 'free'}</button><button class="big-btn" id="go">${v.button}</button></div>`;
}

// ---- custom

export function customHtml(c: Custom, art: readonly Art[]): string {
  const opt = (value: string, name: string, on: boolean) => `<option value="${esc(value)}" ${on ? 'selected' : ''}>${esc(name)}</option>`;
  const pick = (id: string, label: string, body: string, value = '') => `<label>${label}<select name="${id}" ${value}>${body}</select></label>`;
  const write = (id: string, label: string, value: number | null, hint: string) => `<label>${label}<input name="${id}" type="number" min="0" step="1" value="${value ?? ''}" placeholder="${hint}"></label>`;
  const boards = BOARDS.includes(c.board) ? BOARDS : [c.board, ...BOARDS];
  const curios = (id: string | undefined) => `<option value="">–</option>${(Object.keys(SHELVES) as ShelfId[]).filter((s) => s !== 'boosters').map((s) => `<optgroup label="${SHELVES[s].name}">${SHELVES[s].ids.map((x) => opt(x, `${curio(x).icon} ${curio(x).name}`, x === id)).join('')}</optgroup>`).join('')}`;
  const boosters = (id: string | undefined) => `<option value="">–</option>${BOOSTERS.map((b) => opt(b.id, `${b.icon} ${b.name}`, b.id === id)).join('')}`;
  return `<h2>Custom</h2><p>One painting, your rules. Nothing is at stake.</p>
    <div class="form">
      ${pick('art', 'Painting', opt('', 'Any', !c.art) + art.map((a) => opt(a.id, a.title, a.id === c.art)).join(''))}
      ${pick('board', 'Board', boards.map((b) => opt(b, boardName(b), b === c.board)).join(''))}
      ${pick('levels', 'Levels', SPLITS.map(([id, name]) => opt(id, name, id === c.split)).join(''))}
      ${write('secs', 'Seconds a level <small>0: no clock</small>', c.secs, '60')}
      ${write('goal', 'Goal <small>empty: none</small>', c.goal || null, 'None')}
      ${pick('boss', 'Boss', opt('', 'None', !c.boss) + ALL_BOSSES.map((b) => opt(b.id, `${b.name}: ${b.text}`, b.id === c.boss)).join(''))}
    </div>
    <fieldset class="form"><legend>Curios, always on</legend>${Array.from({ length: CURIO_SLOTS }, (_, i) => `<select name="curio" aria-label="Curio ${i + 1}">${curios(c.curios[i])}</select>`).join('')}</fieldset>
    <div class="form two"><fieldset class="form"><legend>Boosters, one use</legend>${Array.from({ length: BOOSTER_SLOTS }, (_, i) => `<select name="booster" aria-label="Booster ${i + 1}">${boosters(c.boosters[i])}</select>`).join('')}</fieldset>
      ${write('seed', 'Seed <small>empty: a new deal each time</small>', c.seed, 'Random')}</div>
    <div class="row"><button class="quiet" id="home">Title</button><button class="quiet" id="plain">Reset</button><button class="quiet" id="copy">Copy link</button><button class="big-btn" id="go">Play</button></div>`;
}

export function customResultHtml(r: Round, a: Art, img: string, met: boolean): string {
  const goal = Number.isFinite(r.spec.target), left = r.patched.length, gold = left === 0;
  return `<h2>${met ? (goal ? 'Goal reached!' : 'Painting finished!') : goal ? `${num(r.spec.target - r.score)} short` : 'Out of time'}</h2><figure class="hung ${gold ? 'gold' : 'patched'}"><img src="${img}" alt=""><figcaption>${esc(a.title)}, ${esc(a.artist)}, ${esc(a.date)}</figcaption></figure>
    <p><b>${num(r.score)}</b>${goal ? ` of ${num(r.spec.target)}` : ' points'}${left ? `. ${plural(left, 'piece')} left grey` : ''}</p>
    <p>Best slam ${num(r.bestSlam)} · Longest chain ${r.bestCombo} · Mistakes ${r.mistakes}</p>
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

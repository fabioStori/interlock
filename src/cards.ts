// What the cards say. Pure text: main.ts and campaign-ui.ts wire the buttons.
import { SPARES, STANDARD, type Art, type Campaign, type Canvas, type Outcome, type Reward } from './core/campaign';
import { booster, curio, type Booster, type Curio } from './core/items';
import { SHAPE_NAMES, type Layout } from './core/layout';
import { SUBJECTS, type Subject } from './core/marks';
import { BOOSTER_SLOTS, CURIO_SLOTS, type Offer, type Run } from './core/run';
import type { Frame } from './store';
import { LOOK_ORDER, LOOKS, unlocked, type LookId } from './view/looks';

export const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export const num = (v: number): string => Math.round(v).toLocaleString('en');
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
/** Campaign clocks run per level. */
export const textOf = (x: Curio | Booster, campaign: boolean): string => esc(campaign ? x.text.replace('each round', 'each level').replace('Rounds last', 'Levels last') : x.text);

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

export const sparesHtml = (n: number): string => `<span class="spares" role="img" aria-label="${plural(n, 'spare canvas', 'spare canvases')}">${'▣'.repeat(n)}${'▢'.repeat(Math.max(0, SPARES - n))}</span>`;

export function choiceHtml(c: Campaign, pair: readonly Canvas[]): string {
  const boss = c.boss(), needs = SUBJECTS.filter((s) => c.run.curios.some((id) => curio(id).subject === s));
  const option = (x: Canvas, i: number) => {
    const l = c.layout(x), marks = needs.length ? c.marks(x) : {}, sizes = c.levelSizes(x);
    const eyes = needs.map((s) => { const n = marks[s]?.length ?? 0; return `<span class="${n ? 'has' : 'none'}">${ICONS[s]} ${n ? `${SUBJECT_NAMES[s]} on ${plural(n, 'piece')}` : `no ${SUBJECT_NAMES[s]} here`}</span>`; }).join('');
    const kind = x.split === 'outside' ? 'Outside in' : SHAPE_NAMES[x.shape];
    return `<button class="door ${x.special ? 'special' : ''}" data-door="${i}">${covered(l)}<b>${esc(c.art[x.art]!.subject)}</b><span>${kind}, ${l.cells.length} pieces</span>
      <small>${sizes.map((n, k) => `${n} in ${x.secs[k]}s`).join(' · ')}</small><span class="goal">Goal ${num(x.goal)}</span>${eyes}<span class="reward">Reward: ${rewardText(x.reward)}</span></button>`;
  };
  return `<h2>Painting ${c.index + 1} of ${STANDARD.length}</h2>
    ${boss ? `<p class="villain"><b>Boss: ${esc(boss.name)}</b> ${esc(boss.text)}. The chain stops at ×3 on the last level, and a spare canvas cannot save you.</p>` : '<p>Choose a canvas. Three levels each, and the score carries on between them.</p>'}
    <div class="row doors">${pair.map(option).join('')}</div>
    <p>Spare canvases ${sparesHtml(c.spares)} &nbsp; Coins <b>$${c.run.coins}</b></p>
    <div class="row"><button class="quiet" data-guide>Guide</button><button class="quiet" id="quit">Save and quit</button></div>`;
}

export function payRows(rows: readonly (readonly [string, number])[]): string {
  return `<div class="payout">${rows.filter(([, v]) => v).map(([t, v]) => `<span>${t}</span><b>+$${v}</b>`).join('')}</div>`;
}

export function resultHtml(c: Campaign, o: Outcome, a: Art, goal: number, img: string, unlock: LookId | null, boss: string | null): string {
  const p = o.pay, head = boss ? `${esc(boss)} is beaten!` : !o.met ? 'Goal missed' : o.gold ? 'Painting finished!' : 'Painting saved!';
  return `<h2>${head}</h2><figure class="hung ${o.gold ? 'gold' : 'patched'}"><img src="${img}" alt=""><figcaption>${esc(a.title)}, ${esc(a.artist)}, ${esc(a.date)}</figcaption></figure>
    <p><b>${num(o.score)}</b> of ${num(goal)}${o.gold ? '' : '. Missed pieces stay grey'}</p>
    ${o.spare ? `<p>A spare canvas covers this one. Left: ${sparesHtml(c.spares)}</p>` : ''}
    ${payRows([[boss ? 'Boss' : 'Painting', p.base], ['On pace', p.pace], ['Time left', p.time], ['Every piece placed', p.whole], ['No mistakes', p.clean]])}
    ${o.reward ? `<p>Reward: <b>${rewardText(o.reward)}</b>${o.reward.kind === 'curios' ? ', waiting in the shop' : ''}</p>` : ''}
    ${unlock ? unlockHtml(unlock) : ''}
    <div class="row"><button class="big-btn" id="go">To the shop</button></div>`;
}
const unlockHtml = (id: LookId): string => `<div class="unlock"><div class="mini" data-mini="${id}">${LOOKS[id].scene}</div><div><b>New look: ${LOOKS[id].name}</b><span>${LOOKS[id].note}</span></div><button class="quiet" data-wear="${id}">Wear it</button></div>`;

export function overHtml(c: Campaign, o: Outcome, goal: number, unlock: LookId | null, base: string): string {
  const gold = c.gallery.filter((h) => h.gold).length;
  const wall = `<div class="wall">${c.gallery.slice(0, o.won ? undefined : -1).map((h) => { const a = c.art.find((x) => x.id === h.id)!; return `<figure class="hung ${h.gold ? 'gold' : 'patched'}"><img src="${base}${a.file}" alt="${esc(a.title)}"></figure>`; }).join('')}</div>`;
  return `${o.won
    ? `<h2>The gallery is complete!</h2><p>${plural(c.gallery.length, 'painting', 'paintings')}, ${gold} in gold frames. Campaign score ${num(c.score)}.</p>`
    : `<h2>${num(Math.max(1, goal - o.score))} short</h2><p>${num(o.score)} of ${num(goal)}. The campaign ends at painting ${c.index + 1} of ${STANDARD.length}, with a score of ${num(c.score)}.</p>`}
    ${wall}${unlock ? unlockHtml(unlock) : ''}<div class="row"><button class="quiet" id="home">Title</button><button class="big-btn" id="go">${o.won ? 'New campaign' : 'Try again'}</button></div>`;
}

export interface ShopView { title: string; rows: string; next: string; button: string; rerollCost: number; gift: readonly string[]; campaign: boolean }
export function shopHtml(run: Run, v: ShopView): string {
  const mine = (kind: 'curio' | 'booster', ids: string[]) => ids.map((id, i) => {
    const x = kind === 'curio' ? curio(id) : booster(id);
    return `<div class="mine" title="${textOf(x, v.campaign)}"><span>${x.icon} ${esc(x.name)}</span>${kind === 'curio' ? `<button data-move="${i},-1" aria-label="Move ${esc(x.name)} left">◀</button><button data-move="${i},1" aria-label="Move ${esc(x.name)} right">▶</button>` : ''}<button data-sell="${kind},${i}">Sell $${Math.floor(x.price / 2)}</button></div>`;
  }).join('');
  const room = run.curios.length < CURIO_SLOTS;
  const offer = (x: Curio | Booster, cls: string, attr: string, off: boolean, price: string) =>
    `<button class="offer ${cls}" ${attr} ${off ? 'disabled' : ''}><span class="icon">${x.icon}</span>${esc(x.name)}<span class="text">${textOf(x, v.campaign)}</span><span class="price">${price}</span></button>`;
  const gift = v.gift.length ? `<div class="giftbox"><b>Your reward: take one</b><div class="row">${v.gift.map((id) => offer(curio(id), 'gift', `data-take="${id}"`, !room, room ? 'Free' : 'Sell one first')).join('')}</div></div>` : '';
  const offers = run.offers.map((o: Offer, i) => {
    const full = o.kind === 'curio' ? !room : run.boosters.length >= BOOSTER_SLOTS;
    return offer(o.kind === 'curio' ? curio(o.id) : booster(o.id), `${o.kind} ${o.sold ? 'sold' : ''}`, `data-buy="${i}"`, o.price > run.coins || full, full ? 'No room' : `$${o.price}`);
  }).join('');
  return `<h2>${v.title} <span class="purse">$${run.coins}</span></h2>${v.rows}${gift}
    <div class="row">${offers}</div>
    <div class="row">${mine('curio', run.curios)}${mine('booster', run.boosters)}</div>
    <p>${v.next}</p>
    <div class="row"><button class="quiet" data-guide>Guide</button>${v.campaign ? '<button class="quiet" id="quit">Save and quit</button>' : ''}<button class="quiet" id="reroll" ${run.coins < v.rerollCost ? 'disabled' : ''}>Reroll ${v.rerollCost ? `$${v.rerollCost}` : 'free'}</button><button class="big-btn" id="go">${v.button}</button></div>`;
}

export function galleryHtml(art: readonly Art[], hung: Record<string, Frame>, base: string): string {
  const n = art.filter((a) => hung[a.id]).length, gold = art.filter((a) => hung[a.id] === 'gold').length;
  return `<h2>Gallery</h2><p>${n} of ${art.length} paintings hung, ${gold} in gold frames. Place every piece in time for gold.</p>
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

// What the cards say. Pure text: main.ts, campaign-ui.ts and custom-ui.ts wire the buttons.
import { ACT_ENDS, STANDARD, START_BOOSTERS, type Art, type Campaign, type Canvas, type CanvasKind, type Outcome, type Reward } from './core/campaign';
import { COLLECTIONS, collection, EXHIBITION, EXHIBITION_OPENS, exhibitionOpen, paintingsIn, themedWon, type Collection } from './core/collections';
import { ALL_BOSSES, BOARDS, boardName, SPLITS, type Custom } from './core/custom';
import { CUT_NAMES, CUTS, type CutStyle } from './core/cut';
import type { DailyLog } from './core/daily';
import { DIFFICULTIES, difficultyOf, HELP_SPARES, RULE_NAMES, ruleValue, STEP_ADDS, stepName, STEPS, TOP_STEP, type Rules } from './core/difficulty';
import { BOOSTERS, booster, CURIO_SHELVES, curio, shelvesOf, fill, polishCost, practiceText, shelfOf, SHELVES, worth, type Boss, type Booster, type Curio, type ShelfId } from './core/items';
import { SHAPE_NAMES, type Layout } from './core/layout';
import { SUBJECTS, type Subject } from './core/marks';
import { budget, COINS_PER_POINT, cost, levelOf, polishPoints, MOST_COINS, MOST_POINTS, POINTS, sources, type Pack, type Progress } from './core/paintbox';
import type { Round } from './core/round';
import { arcadePlan, BOOSTER_SLOTS, CURIO_SLOTS, SHELF_SIZE, type Offer, type Pick, type Run } from './core/run';
import { say } from './device';
import { pips, shelfIcon, tile } from './icons';
import { PATCHES, VERSION } from './patches';
import { choiceRules, notesOf, shopSchools as schools, type BeginWith, type Choice, type Frame } from './store';
import { counted, deedSoFar, missing, NO_FEATS, STARTS, type Feats, type Start, type StartId } from './core/starts';
import { choosableOf, type Opening, type Toward } from './core/opens';
import type { OpenChoice } from './store';
import { SEAL_LETTERS, sealOf, traitOf, type Trait } from './core/traits';
import { WAY_ICONS } from './icons';
import { PAST_KEPT, type Past } from './core/progress';
import { FRAME_ORDER, FRAMES, STEP_FRAMES, LOOK_ORDER, LOOKS, miniOf, swatches, unlocked, type LookId, type Mine, type Worn } from './view/looks';

export const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export const num = (v: number): string => Math.round(v).toLocaleString('en');
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
/** Where there are levels, clocks run per level. */
export function textOf(x: Curio | Booster, levels: boolean, level = 1): string {
  const t = fill(x.text, x, level);
  return esc(levels ? t.replace(/round or level/g, 'level').replace(/\b([Ee]ach|this|a|the) round/g, '$1 level').replace('Rounds last', 'Levels last') : t.replace(/round or level/g, 'round').replace('level or painting', 'painting').replace('on each level', 'each round').replace('on this level', 'this round'));
}
const item = (id: string): Curio | Booster => curio(id) ?? booster(id);
/** A card's small drawing and its name, for use within a line. */
const named = (id: string): string => `<span class="named">${tile(id, 1, false)}${esc(item(id).name)}</span>`;
const note = (id: string, text: string): string => `<span class="named">${tile(id, 1, false)}${text}</span>`;

const SUBJECT_NAMES: Record<Subject, string> = { face: 'faces', tree: 'trees or plants' };

const lower = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
/** A painting's prize, and what it is. */
export function prizeText(r: Reward): string {
  switch (r.kind) {
    case 'coins': return `${note('coin', `$${r.coins}`)} more to spend in the shop`;
    case 'booster': return `${named(r.id)}, a supply: ${lower(textOf(booster(r.id), true))}`;
    case 'reroll': return `${note('ticket', 'New shelves')} once for free in the shop`;
    case 'curios': return `${r.ids.map(named).join(' or ')}: one tool to take, free in the shop`;
  }
}
/** Where a prize went, once won. */
function prizeWon(o: Outcome): string {
  const r = o.reward;
  if (!r) return '';
  const where = r.kind === 'coins' ? `${note('coin', `$${r.coins}`)}, added to your coins`
    : r.kind === 'booster' ? `${named(r.id)}${o.noRoom ? ', but your supplies are full, so it is lost' : ', added to your supplies'}`
    : r.kind === 'reroll' ? `${note('ticket', 'New shelves')} once for free in the shop` : `${r.ids.map(named).join(' or ')}: take one in the shop`;
  return `<p class="prize">Prize: ${where}</p>`;
}

/** A canvas under a cloth: only its outline shows. */
function covered(l: Layout): string {
  const cells = l.cells.map((p) => `M${p % l.cols} ${Math.floor(p / l.cols)}h1v1h-1z`).join('');
  return `<svg class="covered" viewBox="-.35 -.35 ${l.cols + 0.7} ${l.rows + 0.7}" aria-hidden="true"><path class="edge" d="${cells}"/><path class="cloth" d="${cells}"/><path class="fold" d="${cells}" fill="url(#cloth-fold)"/></svg>`;
}

// ---- campaign

/** The ten paintings: how the past ones went, where the player is, and where the bosses wait. With no campaign, all of them ahead. */
export function routeHtml(c: Campaign | null): string {
  const now = !c || c.phase === 'done' ? -1 : c.phase === 'shop' ? c.nextIndex : c.index, at = c?.index ?? -1;
  return `<ol class="route" aria-label="The campaign's paintings">${STANDARD.map((p, i) => {
    const h = i === now || i > at ? undefined : c?.gallery[i];
    const state = i === now ? 'now' : h ? (h.met === false ? 'missed' : h.gold ? 'gold' : 'met') : i < at ? 'met' : 'ahead';
    const say = { now: 'you are here', missed: 'goal missed', gold: 'gold frame', met: 'goal reached', ahead: 'ahead' }[state];
    const mark = { now: String(i + 1), missed: '✗', gold: '★', met: '✓', ahead: p.boss ? '♛' : String(i + 1) }[state];
    return `<li class="${state}${p.boss ? ' boss' : ''}" title="Painting ${i + 1}${p.boss ? ', boss' : ''}: ${say}">${p.boss && state === 'now' ? '♛' : mark}</li>`;
  }).join('')}</ol>`;
}


/** A short account of a set of rules. */
export function rulesText(r: Rules): string {
  const parts = [plural(r.tools, 'tool'), r.supplies ? plural(r.supplies, 'supply', 'supplies') : 'no supplies'];
  const kind = [r.coins !== 100 ? `Pay ${r.coins}%.` : '', r.helper ? `A piece is painted in every ${r.helper}s, never the last ${HELP_SPARES} of a level.` : '', r.gift ? `A loose piece is given a bonus mark every ${r.gift}s, once the last one is used.` : ''].filter(Boolean).join(' ');
  return `${parts.join(', ')}; tools up to level ${r.level}. Goals ${r.goal}%, clocks ${r.clock}%.${kind ? ` ${kind}` : ''} ${alikeText(r.alike)}${r.encore ? ' Each boss comes with its encore: one more rule, or one made stronger.' : ''}${r.price ? ` Shop prices $${r.price} higher.` : ''}${r.early ? ' Painting 2 brings the second boss’s rule early, gently.' : ''}${r.whole ? ' The last painting is one level, the whole canvas.' : ''}`;
}
/** What the help with look-alikes does, in a sentence or two. */
export function alikeText(help: number): string {
  return help ? `A piece dropped on the place of a look-alike goes back at no cost.${help > 1 ? ' While you hold one, the places of its look-alikes are outlined.' : ''}` : 'No help with look-alikes: a wrong place is a mistake.';
}
/** Difficulty and collection, before anything is packed. The rules of a campaign are told on the same card. */
export function setupHtml(c: Campaign, pick: Choice, hung: Record<string, Frame>, base: string, begin: Begins, newcomer: boolean): string {
  const rules = choiceRules(pick), kinds = [...new Set(COLLECTIONS.map((x) => x.kind))];
  const chip = (x: Collection) => {
    const list = paintingsIn(x.id, c.art).map((i) => c.art[i]!), n = list.filter((a) => hung[a.id]).length, face = list.find((a) => hung[a.id]) ?? list[0]!;
    // closed: a plain note on how it opens, not a button (DESIGN-RULES §2e)
    if (begin.closed?.includes(x.id)) return `<div class="stock theme closed" data-closed="${x.id}" role="note"><img src="${base}${face.file}" alt="" loading="lazy"><span><b>${esc(x.name)}</b><small>${esc(x.text)}</small><small class="way">Opens: your choice after a campaign</small></span></div>`;
    return `<button class="stock theme" data-theme="${x.id}" aria-pressed="${x.id === pick.collection}"><img src="${base}${face.file}" alt="" loading="lazy"><span><b>${esc(x.name)}${begin.newly?.includes(x.id) ? ' <i class="new-mark">New</i>' : ''}</b><small>${esc(x.text)}</small>${traitOf(x.id) ? `<small class="way">${esc(traitOf(x.id)!.name)}${x.id === pick.collection ? `: ${esc(traitOf(x.id)!.text)}` : ''}</small>` : ''}<small class="count">${n} of ${list.length} hung${x.notes ? ` · notes ${notesOf(x)} of ${x.notes.length}` : ''}</small></span></button>`;
  };
  const won = begin.won ?? [], n = Math.min(EXHIBITION_OPENS, themedWon(won).length), open = exhibitionOpen(won), face = c.art.find((a) => hung[a.id] === 'gold') ?? c.art.find((a) => hung[a.id]) ?? c.art[0]!;
  const exhibit = `<button class="stock theme exhibit" data-theme="${EXHIBITION.id}" aria-pressed="${pick.collection === EXHIBITION.id}" ${open ? '' : 'disabled'}><img src="${base}${face.file}" alt="" loading="lazy"><span><b>${EXHIBITION.name}</b><small>${open ? `${EXHIBITION.text}. Its paintings come from those three, each act’s boss from its own collection, and painting 10 closes it` : `Opens: win a campaign in ${EXHIBITION_OPENS} different collections`}</small><small class="count">${n} of ${EXHIBITION_OPENS} collections won${won.includes(EXHIBITION.id) ? ' · Won' : ''}</small></span></button>`;
  const top = begin.top ?? 0, step = pick.step;
  const level = (d: (typeof DIFFICULTIES)[number]) => d.id === 'studio'
    ? `<button class="stock level" data-level="studio" aria-pressed="${pick.difficulty === 'studio'}"><span><b>The ladder</b><small>The usual rules at step 0, and a step harder each time you win at the highest open. Step ${top} of ${TOP_STEP} open</small></span></button>`
    : `<button class="stock level" data-level="${d.id}" aria-pressed="${d.id === pick.difficulty}"><span><b>${d.name}</b><small>${d.text}</small></span></button>`;
  const ladder = `<div class="rules ladder"><div class="stock step"><span><b>${stepName(step)}</b><small>${step ? STEP_ADDS[step - 1] : 'The usual rules'}</small></span><button data-climb="-1" ${step > 0 ? '' : 'disabled'} aria-label="A step lower">−</button><button data-climb="1" ${step < top ? '' : 'disabled'} aria-label="A step higher">+</button></div>
    ${step > 1 ? `<p class="small">With the steps below: ${esc(STEP_ADDS.slice(0, step - 1).map((s, i) => (i ? s[0]!.toLowerCase() + s.slice(1) : s)).join('; '))}.</p>` : ''}<p class="small">${step === top ? (top < TOP_STEP ? `Win a campaign here to open Step ${top + 1}. ${esc(STEP_ADDS[top]!)}.` : 'The top step.') : `Step ${top} is open.`}</p><p class="rules">${rulesText(rules)}</p></div>`;
  const own = pick.difficulty === 'studio' ? ladder : pick.difficulty !== 'own' ? `<p class="rules">${rulesText(rules)}</p>` : `<div class="rules own">${(Object.keys(STEPS) as (keyof typeof STEPS)[]).map((k) => {
    const [least, most, by] = STEPS[k], v = rules[k];
    return `<div class="stock step"><span><b>${ruleValue(k, v)}</b><small>${RULE_NAMES[k]}</small></span><button data-rule="${k},${-by}" ${v > least ? '' : 'disabled'} aria-label="${RULE_NAMES[k]}: less">−</button><button data-rule="${k},${by}" ${v < most ? '' : 'disabled'} aria-label="${RULE_NAMES[k]}: more">+</button></div>`;
  }).join('')}</div>`;
  return `<h2>New campaign</h2>
    <details class="how" ${newcomer ? 'open' : ''}><summary>How a campaign works</summary>${howHtml(c)}</details>
    <h3>Difficulty</h3><div class="stocks four">${DIFFICULTIES.filter((d) => d.id !== 'master').map(level).join('')}</div>${own}
    <h3>Levels a painting <small>a trial: fewer levels join a painting's parts, and their clocks, a little shorter: more of the canvas open goes faster</small></h3><div class="stocks four">${LEVEL_CHOICES.map(([n, name, text]) => `<button class="stock level" data-levels="${n}" aria-pressed="${n === pick.levels}"><span><b>${name}</b><small>${text}</small></span></button>`).join('')}</div>
    <h3>How you begin <small>a preset, with its tools and a rule of its own; or Custom, your paintbox packed with points</small></h3>
    ${startsHtml(pick.start, begin)}
    ${sealsHtml(pick, won)}
    <h3>Paintings <small>each collection plays its own way, and each boss beaten in it tells you a little more about its subject</small></h3>
    ${kinds.map((k) => `<div class="themes" role="group" aria-label="${k}">${k === 'All' ? '' : `<h4>By ${k.toLowerCase()}</h4>`}<div class="stocks">${COLLECTIONS.filter((x) => x.kind === k).map(chip).join('')}${k === 'All' ? exhibit : ''}</div></div>`).join('')}
    <div class="row foot-row"><button class="quiet" id="home">Menu</button><button class="quiet" data-guide>Guide</button><button class="big-btn" id="go">${pick.start === 'custom' ? 'Pack your paintbox' : 'Start'}</button></div>`;
}
/** On the pause card: the seal this campaign was begun with, and the way it lends (v0.112). */
export const sealLineHtml = (id: string): string => `<p class="way-line seal-line">${sealMark(id, true)} <b>The seal of ${esc(collection(id).name)} · ${esc(sealOf(id)!.name)}.</b> ${esc(sealOf(id)!.text)}.</p>`;
/** A collection's seal (v0.112): a vermilion seal with its letters, as printers and collectors marked their sheets. */
export const sealMark = (id: string, small = false): string => `<svg class="seal-mark${small ? ' small' : ''}" viewBox="0 0 40 40" aria-hidden="true"><rect x="3" y="3" width="34" height="34" rx="5" fill="#c8372d"/><rect x="7" y="7" width="26" height="26" rx="3" fill="none" stroke="#fbe9dc" stroke-width="2"/><text x="20" y="${(SEAL_LETTERS[id] ?? '').length > 1 ? 26 : 27.5}" font-size="${(SEAL_LETTERS[id] ?? '').length > 1 ? 15 : 20}" font-weight="700" fill="#fbe9dc" text-anchor="middle" font-family="Georgia, serif">${esc(SEAL_LETTERS[id] ?? '')}</text></svg>`;
/** The setup's seals (v0.112): one chosen, or none, among the collections won but the one played. Nothing before a win: one system at a time (the win's card tells it). */
function sealsHtml(pick: Choice, won: readonly string[]): string {
  const ids = won.filter((id) => sealOf(id) && id !== pick.collection);
  const head = '<h3>Seal <small>a collection you have won lends its way to this campaign, lighter: its numbers halved</small></h3>';
  if (!ids.length) return '';
  const tile = (id: string) => {
    const s = sealOf(id)!;
    return `<button class="stock seal" data-seal="${id}" aria-pressed="${pick.seal === id}">${sealMark(id)}<span><b>The seal of ${esc(collection(id).name)}</b><small class="way">${esc(s.name)}: ${esc(s.text)}</small></span></button>`;
  };
  return `${head}<div class="stocks seals"><button class="stock seal" data-seal="none" aria-pressed="${!pick.seal}"><span><b>No seal</b><small>The campaign as it is</small></span></button>${ids.map(tile).join('')}</div>`;
}
/** On the pause card: the way this painting plays, from the collection it belongs to (v0.108). */
export const wayHtml = (t: Trait, from: string): string => `<p class="way-line"><b>The way of ${esc(from)} · ${esc(t.name)}.</b> ${esc(t.text)}.</p>`;
const LEVEL_CHOICES: [number, string, string][] = [[3, '3 levels', 'The usual: a part at a time'], [2, '2 levels', 'The first two parts together on a clock 10% shorter, then the last; goals 10% lower'], [1, '1 level', 'The whole painting on one clock, 20% shorter; goals 35% lower']];
/** What the ways to begin need to know: the presets open, the tools kept, those opened since last time, and the points for Custom (false: nothing to pack yet; left out: no Custom, as for two players). */
export interface Begins { open: readonly StartId[]; owned: readonly string[]; fresh?: readonly StartId[]; points?: number | false; /** Collections won, for the Exhibition. */ won?: readonly string[]; /** The highest step of the ladder open. */ top?: number; /** The highest step won with each way of beginning. */ best?: Record<string, number>; /** Collections not yet open (v0.109). */ closed?: readonly string[]; /** Collections opened by a choice and not yet played: marked New. */ newly?: readonly string[]; /** Whether a campaign's shop can offer a tool now (its school open). */ canKeep?: (tool: string) => boolean; /** What has been done, for the presets' deeds. */ feats?: Feats }
/** The ways to begin: Bare canvas, the presets, and Custom; a locked preset names the tools it still needs. */
export const startsHtml = (chosen: BeginWith, b: Begins): string => `<div class="stocks starts">${startHtml(null, chosen, b)}${STARTS.map((s) => startHtml(s, chosen, b)).join('')}${b.points === undefined ? '' : ownPackHtml(chosen, b.points, stepWon(b, 'custom'))}</div>`;
const list = (names: string[]) => names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names.join('');
/** A way to begin: its tools, supplies and rule, or what opens it. */
function startHtml(s: Start | null, chosen: BeginWith, b: Begins): string {
  if (!s) return `<button class="stock start" data-start="none" aria-pressed="${chosen === null}"><span><b>Bare canvas</b><small>No tools to begin with: buy them all in the shop</small>${stepWon(b, 'bare') ? `<small class="count">${stepWon(b, 'bare')}</small>` : ''}</span></button>`;
  const open = b.open.includes(s.id), fresh = b.fresh?.includes(s.id) ? '<b class="fresh">New</b> · ' : '';
  const what = [`${list(s.tools.map((id) => curio(id).name))}${s.polish ? ', polished' : ''}`, s.supplies ? `${list(s.supplies.map((id) => booster(id).name))} in the supplies` : '', s.rule ?? ''].filter(Boolean).join('. ');
  // a tool whose school is still closed (v0.109) cannot be kept yet: the chip names the school to choose first
  const need = missing(s, b.owned), shut = [...new Set(need.filter((id) => b.canKeep && !b.canKeep(id)).map((id) => SHELVES[shelvesOf(id)[0] ?? shelfOf(id)].name))];
  const deed = s.deed ? `; or ${esc(lower(s.deed.text))}${counted(s) ? ` (${deedSoFar(s, b.feats ?? NO_FEATS)} of ${s.deed.need})` : ''}` : '';
  const how = `Opens: keep ${esc(list(need.map((id) => curio(id).name)))} in your paintbox${shut.length ? `, once ${esc(list(shut))} ${shut.length > 1 ? 'are' : 'is'} open` : ''}${deed}`;
  return `<button class="stock start" data-start="${s.id}" aria-pressed="${chosen === s.id}" ${open ? '' : 'disabled'}>${tile(s.tools[0]!, s.polish?.[s.tools[0]!] ?? 1)}<span><b>${esc(s.name)}</b><small>${open ? esc(what) : how}</small><small class="count">${fresh}${esc(s.suits)}${stepWon(b, s.id) ? ` · ${stepWon(b, s.id)}` : ''}</small></span></button>`;
}
/** The mark of the highest step won with a way of beginning. */
const stepWon = (b: Begins, id: string): string => (b.best?.[id] ? `<b class="step-won">Won to Step ${b.best[id]}</b>` : '');
/** Custom: the paintbox, packed with points. */
function ownPackHtml(chosen: BeginWith, points: number | false, won = ''): string {
  return `<button class="stock start" data-start="custom" aria-pressed="${chosen === 'custom'}" ${points === false ? 'disabled' : ''}><span><b>Custom</b><small>${points === false ? 'Opens: finish a campaign, won or lost, to keep tools for it' : 'Your paintbox: spend points on tools you have kept, supplies and coins. No rule of its own'}</small>${points === false ? '' : `<small class="count">${points} points${won ? ` · ${won}` : ''}</small>`}</span></button>`;
}
/** Presets the tools kept would open, said under the keep buttons. */
/** Presets the tools chosen would open, each shown as it opens. */
/** Ways to play that opened just now (v0.107), each with what it is and where it is. */
export const openedHtml = (list: readonly Opening[]): string => list.map((o) => `<div class="unlock big opened"><span class="way-mark" aria-hidden="true">${WAY_ICONS[o.id]}</span><div><b>Opens: ${esc(o.name)}</b><span>${esc(o.what)}. It is on the menu now.</span></div></div>`).join('');
/** A new kind of canvas, drawn small: a Study smaller, a Master copy with its painting, an Underpainting with pieces in. */
const canvasMark = (k: CanvasKind): string => {
  const frame = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="#f4ecd8" stroke="#c9962b" stroke-width="3"/>`;
  const body = k === 'study' ? frame(10, 10, 20, 20)
    : k === 'copy' ? frame(4, 6, 32, 28) + '<rect x="6" y="8" width="28" height="13" fill="#8db9dc"/><rect x="6" y="21" width="28" height="11" fill="#d8b27a"/><circle cx="27" cy="13" r="3" fill="#f6e27a"/>'
      : frame(4, 6, 32, 28) + '<rect x="6" y="8" width="9" height="8" fill="#d8b27a"/><rect x="24" y="16" width="9" height="8" fill="#d8b27a"/><rect x="12" y="24" width="9" height="8" fill="#d8b27a"/>';
  return `<svg viewBox="0 0 40 40" aria-hidden="true">${body}</svg>`;
};
/** After a campaign, won or lost: choose what opens next (v0.109). Tiles like the setup's collections; a chosen one says it is open. */
export function chooseHtml(o: OpenChoice, art: readonly Art[], base: string, hung: Record<string, Frame>, title: 'h2' | 'h3' = 'h3'): string {
  const tile = (id: string) => {
    const c = choosableOf(id)!, chosen = o.chosen.includes(id), shut = !chosen && o.left === 0;
    let pic: string, more: string;
    if (c.kind === 'collection') {
      const list = paintingsIn(c.key, art).map((i) => art[i]!), face = list.find((a) => hung[a.id]) ?? list[0];
      pic = face ? `<img src="${base}${face.file}" alt="" loading="lazy">` : '';
      more = `${plural(list.length, 'painting')}${traitOf(c.key) ? `, played its own way: ${traitOf(c.key)!.name}` : ''}`;
    } else if (c.kind === 'canvas') {
      pic = `<span class="school-mark canvas-mark">${canvasMark(c.key as CanvasKind)}</span>`;
      more = 'Now and then on a door, from painting 2, for one player';
    } else {
      pic = `<span class="school-mark">${shelfIcon(c.key as ShelfId)}</span>`;
      // the tools it adds: not pairings, not already sold on a shelf that is open
      const open = schools(), fresh = SHELVES[c.key as ShelfId].ids.filter((x) => !curio(x)?.pair && !(open && shelvesOf(x).some((k) => open.includes(k))));
      more = `${plural(fresh.length, 'new tool')} for the campaign’s shop`;
    }
    return `<button class="stock theme open-pick${chosen ? ' chosen' : ''}" data-open-pick="${id}" aria-pressed="${chosen}"${shut ? ' disabled' : ''}>${pic}<span><b>${esc(c.name)}</b><small>${esc(c.text)}</small><small class="way">${esc(more)}</small>${chosen ? '<small class="count">Open now</small>' : ''}</span></button>`;
  };
  const many = o.ids.length - o.chosen.length > 1;
  const head = !o.left ? 'Opened' : o.left > 1 && many ? `Choose what opens next <small>${o.left === 2 ? 'two' : o.left} of these</small>` : `Choose what opens next <small>${o.chosen.length ? 'one more' : many ? 'one of these' : 'this one'}</small>`;
  // a card of its own (from Your progress) titles it with its h2; on a campaign's last card it is a part, under an h3
  return `<section class="choose-open" data-title="${title}" aria-label="Choose what opens next"><${title}>${head}</${title}><div class="stocks">${o.ids.map(tile).join('')}</div></section>`;
}
/** A row of Your progress (v0.109): a choice still waiting, or what is left to open by choice. Empty once all is open. */
export function chooseRowHtml(waiting: boolean, collections: number, schools: number, canvases = 0): string {
  if (!waiting && !collections && !schools && !canvases) return '';
  const left = list([collections ? plural(collections, 'collection') : '', schools ? plural(schools, 'school') : '', canvases ? plural(canvases, 'kind') + ' of canvas' : ''].filter(Boolean));
  if (waiting) return '<li class="choose-row waiting"><button class="quiet" id="choose-open">Choose what opens next</button></li>';
  return `<li class="choose-row"><b>Choose what opens next</b> <span>After each campaign, won or lost: ${left} still closed</span></li>`;
}
/** The ways still closed, nearest first, each with every way it opens and how far each is. */
export function nextOpenHtml(list: readonly Toward[]): string {
  if (!list.length) return '';
  const route = (r: Toward['routes'][number]) => `${esc(r.text)}${r.need > 1 ? ` <small>(${r.done} of ${r.need})</small>` : ''}`;
  // a row of the progress list, like the ladder's: a short screen keeps the nearest only
  return `<li class="next-open"><b>Next to open</b> <span>${list.map((t) => `<span class="next-one"><b>${esc(t.opening.name)}:</b> ${t.routes.map((r) => route(r).replace(/^./, (c) => c.toLowerCase())).join(', or ')}</span>`).join('')}</span></li>`;
}
export const opensHtml = (opened: readonly Start[]): string => opened.map((s) => `<div class="unlock big">${tile(s.tools[0]!, s.polish?.[s.tools[0]!] ?? 1)}<div><b>A preset opens: ${esc(s.name)}</b><span>${esc(startText(s))}</span></div></div>`).join('');
const startText = (s: Start): string => [list(s.tools.map((id) => curio(id).name)), s.rule].filter(Boolean).join('. ');

/** The menu's next step on each track. */
export function nextStepsHtml(near: { start: Start; need: readonly string[]; tools?: boolean; viaDeed?: boolean; deed?: { text: string; done: number; need: number } | null } | null, points: number, hung: [number, number], wonIds: readonly string[], top = 0, climbed = false, more = '', first = ''): string {
  const won = themedWon(wonIds).length, show = wonIds.includes(EXHIBITION.id) ? ' · The Exhibition won' : exhibitionOpen(wonIds) ? ' · The Exhibition is open' : won ? ` · ${won} of ${EXHIBITION_OPENS} collections won for the Exhibition` : '';
  // the nearer of its two ways, short enough for a phone: its deed (v0.110), or its tools if the shop can sell them (v0.109); the setup names both
  const deed = near?.deed ? `${esc(lower(near.deed.text))}${near.deed.need > 1 ? ` (${near.deed.done} of ${near.deed.need})` : ''}` : '';
  const how = !near ? '' : (near.viaDeed || near.tools === false) && deed ? deed : `keep ${esc(list(near.need.map((id) => curio(id).name)))}`;
  const box = near ? `${esc(near.start.name)}: ${how}` : 'Every preset is open';
  return `<ul class="next-steps" aria-label="Your progress">${first}<li><button class="link" id="book" aria-label="Paintbox: see every tool">Paintbox</button> ${box} · ${points} of ${MOST_POINTS} points</li><li><button class="link" id="to-hall" aria-label="Gallery: see every painting hung">Gallery</button> ${hung[0]} of ${hung[1]} hung</li><li><button class="link" id="to-board" aria-label="Collections: see each collection">Collections</button> ${won ? `${won} won` : 'none won yet'}${show}</li><li><b>Ladder</b> ${climbed ? `every step won, up to Step ${TOP_STEP}` : `Step ${top} of ${TOP_STEP} open${top < TOP_STEP ? `: win there to open Step ${top + 1}` : ''}`}</li>${more}</ul>`;
}

const dl = (rows: readonly (readonly [string, string])[]): string => `<dl class="plain">${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;

/** What a campaign gave, on each track. */
export interface Tracks { points: string; hung: number; /** Null when it is not known what hung before. */ fresh: number | null; freshGold: number; all: [number, number]; theme: { name: string; n: number; of: number } | null; won: { name: string; img: string; /** The collection, whose seal it gives (v0.112). */ seal?: string } | null; /** On the ladder: the step played, and the one it opened ('top' for the top step won). */ step?: { at: number; won: boolean; opened: number | 'top' | null; top: number; /** Paintings raised to a better frame this campaign. */ raised?: number } }
export function tracksHtml(t: Tracks, more: readonly (readonly [string, string])[] = []): string {
  const here = t.hung ? `${plural(t.hung, 'painting')} hung this campaign${t.fresh === null ? '' : t.fresh ? `, ${t.fresh} new to your gallery` : ', none new to your gallery'}${t.freshGold ? `, ${t.freshGold} newly in gold` : ''}. ` : 'No painting hung this campaign. ';
  const where = `Your gallery: ${t.all[0]} of ${t.all[1]}${t.theme ? `; ${esc(t.theme.name)}: ${t.theme.n} of ${t.theme.of}` : ''}.`;
  const s = t.step, climbLine = s ? (s.won ? `Won at ${stepName(s.at)}.${s.opened === 'top' ? ' The top step: the ladder is climbed.' : s.opened !== null ? ` Step ${s.opened} is open.` : ''}` : `Played at ${stepName(s.at)}.${s.at === s.top && s.top < TOP_STEP ? ` Win here to open Step ${s.top + 1}.` : ''}`) + (s.raised && s.at >= 1 ? ` ${plural(s.raised, 'painting')} now in the ${STEP_FRAMES[s.at - 1]!.name} frame.` : '') : '';
  const opened = s?.opened === 'top' ? `<div class="unlock big"><span class="mini step-mark">${TOP_STEP}</span><div><b>The ladder is climbed</b><span>Every step won, up to Step ${TOP_STEP}</span></div></div>` : s && s.opened !== null ? `<div class="unlock big"><span class="mini step-mark">${s.opened}</span><div><b>Step ${s.opened} opens</b><span>${esc(STEP_ADDS[s.opened - 1]!)}</span></div></div>` : '';
  if (climbLine) more = [['Ladder', climbLine], ...more];
  return `<section class="tracks" aria-label="What this campaign gave">${opened}${t.won ? `<div class="unlock big"><img class="mini" src="${t.won.img}" alt=""><div><b>Collection won: ${esc(t.won.name)}</b><span>The first campaign you have won with its paintings.${t.won.seal && sealOf(t.won.seal) ? ` ${sealMark(t.won.seal, true)} Its seal is yours: on the setup it lends ${esc(sealOf(t.won.seal)!.name)} to a campaign in another collection, lighter.` : ''}</span></div></div>` : ''}
    ${dl([['Paintbox', t.points], ['Gallery', here + where], ...more])}</section>`;
}
function howHtml(c: Campaign): string {
  const bosses = STANDARD.flatMap((p, i) => (p.boss ? [i + 1] : []));
  return `${routeHtml(c)}
    <dl class="plain"><dt>Aim</dt><dd>Finish <b>${STANDARD.length} paintings</b>. Numbers ${bosses.slice(0, -1).join(', ')} and ${bosses[bosses.length - 1]} are bosses.</dd>
    <dt>Each painting</dt><dd>${c.levelCount === 1 ? '<b>One level</b>, the whole painting on one clock, and <b>one goal</b>.' : `<b>${c.levelCount} levels</b>, each with its own clock, and <b>one goal</b> for all ${c.levelCount === 2 ? 'both' : 'three'} together.`} Out of time? The holes are filled in grey and you play on.</dd>
    <dt>Goals</dt><dd>Reach the goal to go on to the next painting. <b>Miss it and the campaign ends.</b></dd>
    <dt>If it ends</dt><dd>You keep looks, the gallery, and <b>a tool for your paintbox</b>, one more for each boss beaten. What is in the paintbox is yours for good: pack it with Custom, and it opens presets.</dd></dl>`;
}

/** Every tool there is, each once, under the first school it belongs to. */
export const BOOK: readonly string[] = CURIO_SHELVES.flatMap((s) => SHELVES[s].ids.filter((id) => shelfOf(id) === s));
/** A tool in the book: kept, with what it does, or a blank in its school's colour. */
const page = (id: string, owned: readonly string[]): string => owned.includes(id)
  ? `<li class="kept">${tile(id)}<span><b>${esc(curio(id).name)}</b><small>${textOf(curio(id), true)}</small></span></li>`
  : `<li class="blank"><span class="tile kind-${shelfOf(id)} blank" aria-hidden="true"></span><span><b>${esc(curio(id).name)}</b><small>Not kept yet</small></span></li>`;
/** The tools of the book, school by school. */
export const bookToolsHtml = (owned: readonly string[]): string => CURIO_SHELVES.map((s) => {
  const ids = BOOK.filter((id) => shelfOf(id) === s), n = ids.filter((id) => owned.includes(id)).length;
  return `<h4>${esc(SHELVES[s].name)} <small>${esc(SHELVES[s].text)} · ${n} of ${ids.length}</small></h4><ul class="book">${ids.map((id) => page(id, owned)).join('')}</ul>`;
}).join('');
/** The paintbox as a book: every tool, kept or not, and each preset with what it still needs. */
export function bookHtml(owned: readonly string[], open: readonly StartId[], points: number, feats: Feats = NO_FEATS): string {
  const kept = BOOK.filter((id) => owned.includes(id)).length;
  const preset = (s: Start) => {
    const on = open.includes(s.id), need = missing(s, owned);
    const tiles = s.tools.map((id) => owned.includes(id) || on ? tile(id, s.polish?.[id] ?? 1) : `<span class="tile kind-${shelfOf(id)} blank" aria-hidden="true"></span>`).join('');
    const what = on ? [s.always ? 'Open from the start' : 'Open', startText(s)].join('. ') : `Keep ${list(need.map((id) => curio(id).name))} to open it${s.deed ? `; or ${lower(s.deed.text)}${counted(s) ? ` (${deedSoFar(s, feats)} of ${s.deed.need})` : ''}` : ''}`;
    return `<li class="${on ? 'kept' : 'blank'}"><span class="pair">${tiles}</span><span><b>${esc(s.name)}</b><small>${esc(what)}</small></span></li>`;
  };
  return `<h2>Your paintbox</h2>
    <p class="book-count"><b>Kept ${kept} of ${BOOK.length}</b> tools · ${points} of ${MOST_POINTS} points · ${open.length} of ${STARTS.length} presets open</p>
    <p class="book-how">Finish a campaign, won or lost, to keep a tool, one more for each boss beaten. A preset opens once all its tools are kept, or once you do the deed it names.</p>
    <h3>Presets</h3><ul class="book presets">${STARTS.map(preset).join('')}</ul>
    <h3>Tools <small>each under its first school</small></h3>${bookToolsHtml(owned)}
    <div class="row"><button class="big-btn" id="home">Back</button></div>`;
}

/** What goes along on a campaign, bought with points. */
export function packHtml(p: Pack, owned: readonly string[], progress: Progress, top: number, room = 1): string {
  const all = budget(progress), left = all - cost(p);
  const swap = p.boosters.length >= room ? booster(p.boosters[0]!).price : 0; // when full, the first packed makes way
  const card = (id: string, on: boolean, attr: string) => {
    const x = item(id), l = on && owned.includes(id) ? levelOf(p, id) : 1, shown = on && START_BOOSTERS.includes(id) ? 2 : l; // packed, a supply you start with goes a level higher
    return `<button class="stock kind-${shelfOf(id)}" ${attr} aria-pressed="${on}" ${!on && x.price > left + (owned.includes(id) ? 0 : swap) ? 'disabled' : ''}>${tile(id, shown)}<span><b>${esc(x.name)}</b><small>${textOf(x, true, shown)}</small></span><i class="points">${x.price + polishPoints(l, id)}</i></button>`;
  };
  const polish = (id: string) => {
    const x = curio(id), l = levelOf(p, id), up = polishCost(l, x) ?? undefined;
    return `<div class="stock step">${tile(id, l)}<span><b>${esc(x.name)} ${pips(l)}</b><small>${textOf(x, true, l)}${up !== undefined && l < top ? `<br>Level ${l + 1}: ${up} points more` : ''}</small></span><button data-polish="${id},-1" ${l > 1 ? '' : 'disabled'} aria-label="Less polish">−</button><button data-polish="${id},1" ${l < top && up !== undefined && up <= left ? '' : 'disabled'} aria-label="Polish${up !== undefined && l < top ? ` for ${up} points` : ''}">+</button></div>`;
  };
  const from = sources(progress).filter((s) => s.count || s.points), next = sources(progress).filter((s) => s.next !== null && all < MOST_POINTS);
  const step = (id: string, icon: string, name: string, text: string, less: boolean, more: boolean) =>
    `<div class="stock step">${tile(icon)}<span><b>${name}</b><small>${text}</small></span><button data-step="${id},-1" ${less ? '' : 'disabled'} aria-label="Less">−</button><button data-step="${id},1" ${more ? '' : 'disabled'} aria-label="More">+</button></div>`;
  return `<h2>Pack your paintbox</h2>
    <p class="budget"><span><b>${left}</b> of ${all} points left</span> <span class="dots" aria-hidden="true">${Array.from({ length: all }, (_, i) => `<i class="${i < left ? 'on' : ''}"></i>`).join('')}</span></p>
    <h3>Tools <small>yours for good</small></h3>
    ${owned.length ? `<div class="stocks">${owned.map((id) => card(id, p.curios.includes(id), `data-pack="${id}"`)).join('')}</div>` : '<p>Empty so far. Finish a campaign, won or lost, to keep tools here.</p>'}
    <details class="book-more"><summary>Kept ${BOOK.filter((id) => owned.includes(id)).length} of ${BOOK.length}: every tool, kept or not</summary>${bookToolsHtml(owned)}</details>
    ${p.curios.length && top > 1 ? `<h3>Polish <small>up to level ${top}</small></h3><div class="stocks">${p.curios.map(polish).join('')}</div>` : ''}
    <h3>Supplies <small>${room === 1 ? 'one at most' : `up to ${room}`}; the Palette Knife and Hourglass you start with fill any room left, and packed go to level 2</small></h3>
    <div class="stocks">${BOOSTERS.map((b) => card(b.id, p.boosters.includes(b.id), `data-pack="${b.id}"`)).join('')}</div>
    <h3>Start with</h3>
    <div class="stocks">${step('coins', 'coin', `$${4 + p.coins * COINS_PER_POINT}`, `1 point for $${COINS_PER_POINT} more`, p.coins > 0, p.coins < MOST_COINS && left > 0)}</div>
    <p class="sources"><b>Your points:</b> ${[`${POINTS} to begin`, ...from.map((s) => `${s.name} ${s.count}, +${s.points}`)].join(' · ')}${all >= MOST_POINTS ? `. That is the most, ${MOST_POINTS}.` : `. Next point: ${next.map((s) => `${s.next} more ${s.next === 1 ? s.one : s.name}`).join(', or ')}.`}</p>
    <div class="row foot-row"><button class="quiet" id="home">Menu</button><button class="quiet" id="none">Take nothing</button><button class="big-btn" id="go">Start</button></div>`;
}

/** The collection and the difficulty, in a line. */
export const whichText = (c: Campaign): string => [c.collection === 'all' ? '' : collection(c.collection).name, difficultyOf(c.rules).name].filter(Boolean).map(esc).join(' · ');

/** A prize in a word or two, for the Infrared Camera's choice. */
const prizeShort = (r: Reward): string => (r.kind === 'coins' ? note('coin', `$${r.coins}`) : r.kind === 'booster' ? named(r.id) : r.kind === 'reroll' ? note('ticket', 'New shelves') : r.ids.map(named).join(' or '));
const samePrize = (a: Reward, b: Reward): boolean => JSON.stringify(a) === JSON.stringify(b);
/** The prize a canvas gives, with the one chosen for it if any. */
export const prizeOf = (x: Canvas, pick?: number): Reward => (pick === undefined ? x.reward : x.prizes?.[pick] ?? x.reward);

/** A new kind of canvas on a door, in a line (v0.111). */
export const KIND_LINE: Record<CanvasKind, string> = { study: 'A Study: smaller, on shorter clocks', copy: 'A Master copy: no supplies, no helps', under: 'An Underpainting: pieces painted in for you' };
/** The canvases to choose from. Under cloths, unless an Infrared Camera shows them: in grey, in colour, then with the prize to choose too (`picks`, where the screen allows it). */
export function choiceHtml(c: Campaign, pair: readonly Canvas[], base: string, boss = c.boss(), picks: readonly (number | undefined)[] | null = null): string {
  const needs = SUBJECTS.filter((s) => c.run.curios.some((id) => curio(id).subject === s));
  const option = (x: Canvas, i: number) => {
    const l = c.layout(x), marks = needs.length ? c.marks(x) : {}, sizes = c.levelSizes(x);
    const eyes = needs.map((s) => { const n = marks[s]?.length ?? 0; return `<span class="${n ? 'has' : 'none'}">${tile(s)} ${n ? `${SUBJECT_NAMES[s]} on ${plural(n, 'piece')}` : `no ${SUBJECT_NAMES[s]} here`}</span>`; }).join('');
    const kind = x.split === 'outside' ? 'Outside in' : SHAPE_NAMES[x.shape], cut = x.cut && x.cut !== 'classic' ? `, cut in ${CUT_NAMES[x.cut].toLowerCase()}` : '';
    const a = c.art[x.art]!, sees = c.seeing, choosing = !!picks && sees >= 3 && !!x.prizes?.length;
    const at = choosing ? picks![i] ?? x.prizes!.findIndex((r) => samePrize(r, x.reward)) : -1;
    const look = sees ? `<img class="covered seen${sees < 2 ? ' grey' : ''}" src="${base}${a.file}" alt="">` : covered(l);
    const odd = x.special ? 'Special canvas: a harder goal, a tool for a prize' : x.kind ? KIND_LINE[x.kind] : '';
    const door = `<button class="door ${odd ? 'special' : ''}" data-door="${i}"${x.kind ? ` data-kind="${x.kind}"` : ''}>${look}<b>${esc(sees ? a.title : a.subject)}</b>${odd ? `<em class="odd">${odd}</em>` : ''}<span>${kind}, ${l.cells.length} pieces${cut}</span>
      <small>${sizes.map((n, k) => `${n} in ${c.levelSecs(x)[k]}s`).join(' · ')}</small><span class="goal">Goal ${num(x.goal)}</span>${eyes}<span class="prize"><small>${choosing ? 'Prize you chose, if you reach the goal' : 'Prize if you reach the goal'}</small><span>${prizeText(choosing ? prizeOf(x, at) : x.reward)}</span></span></button>`;
    if (!choosing) return door;
    return `<div class="door-col">${door}<div class="prize-picks" role="group" aria-label="Its prize">${x.prizes!.map((r, k) => `<button class="prize-pick" data-prize="${i}:${k}" aria-pressed="${k === at}">${prizeShort(r)}</button>`).join('')}</div></div>`;
  };
  return `<div class="choose"><header class="camp-head"><div><span class="kit-label">Campaign</span><h2>Painting ${c.index + 1} of ${STANDARD.length}</h2><p class="which">${whichText(c)}</p></div>${routeHtml(c)}<span class="coins">Coins <b>$${c.run.coins}</b></span>
    ${aheadHtml(c, boss)}
    ${boss ? `<p class="villain"><b>Boss: ${esc(boss.name)}</b> ${esc(boss.text)}.${c.chainCap === undefined ? '' : ' The flow stops at ×3 on the last level.'}</p>` : ''}
    <p class="rules">Choose a canvas. Reach its goal${c.levelsAt() === 1 ? '' : ` over its ${c.levelsAt() === 2 ? 'two' : 'three'} levels together`}.${c.levelsAt() < c.levelCount ? ' The last painting is one level: the whole canvas.' : ''} <b>Miss it and the campaign ends.</b></p></header>
    <div class="row doors ${pair.length > 2 ? 'three' : ''}">${pair.map(option).join('')}</div>
    <div class="row foot-row"><button class="quiet" data-guide>Guide</button><button class="quiet" id="quit">Save and quit</button></div></div>`;
}

/** Which act a painting is in, and what it practises for the boss at the act's end. */
function aheadHtml(c: Campaign, boss: Boss | null): string {
  const room = c.rooms[c.act()], act = `Act ${c.act() + 1} of ${ACT_ENDS.length}${room ? `, from ${esc(collection(room).name)}` : ''}`, ahead = c.ahead(), rules = c.rulesAt();
  if (boss) return `<p class="act">${act}: its boss${boss.encore ? ', with its encore' : ''}</p>`;
  if (!ahead) return '';
  const practice = rules && Object.keys(rules).length ? ` ${esc(practiceText(ahead, rules))}.` : '';
  return `<p class="act"><b>${act}, ${c.early() ? 'an early taste of' : 'ahead of'} ${esc(ahead.name)}.</b>${practice}</p>`;
}

/** The pause card's account of where things stand. */
export function standingHtml(c: Campaign, r: Round): string {
  return `<p><b>Painting ${c.index + 1} of ${STANDARD.length}, level ${r.level + 1} of ${r.spec.levels!.length}.</b> ${r.targetHit ? 'The goal is reached.' : `${num(r.score)} of ${num(r.spec.target)} points so far.`}</p>
    ${routeHtml(c)}${r.targetHit ? '' : '<p>Miss the goal and the campaign ends.</p>'}<p>Quitting saves the campaign, and this level just as it is.</p>`;
}

export function payRows(rows: readonly (readonly [string, number])[]): string {
  return `<div class="payout">${rows.filter(([, v]) => v).map(([t, v]) => `<span>${t}</span><b>${v < 0 ? '−' : '+'}$${Math.abs(v)}</b>`).join('')}</div>`;
}

/** A finished painting hung on the gallery wall, its name under it, and whatever hangs beside it. */
const hungArt = (a: Art, img: string, gold: boolean, beside: string): string =>
  `<div class="result-art"><figure class="hung ${gold ? 'gold' : 'patched'}"><img src="${img}" alt=""><figcaption><b>${esc(a.title)}</b><span>${[a.artist, a.date].filter(Boolean).map(esc).join(', ')}</span></figcaption></figure>${beside}</div>`;
/** Whether the goal was reached, in small capitals over the score. */
const goalLabel = (met: boolean): string => `<span class="kit-label ${met ? 'won' : 'missed'}">${met ? 'Goal reached' : 'Goal missed'}</span>`;
/** The score against its goal: the stroke filled as far as the score went. */
const scoreBar = (score: number, goal: number): string =>
  `<div class="score-bar" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, (score / Math.max(1, goal)) * 100)).toFixed(1)}%"></i></div><div class="score-ends"><span>Score</span><span>Goal ${num(goal)}</span></div>`;

export function resultHtml(c: Campaign, o: Outcome, a: Art, goal: number, img: string, unlock: LookId | null, boss: string | null, advice: string | null, wall: string, opened = ''): string {
  const p = o.pay, head = boss ? `${esc(boss)} is beaten!` : o.gold ? 'Painting finished!' : 'Painting saved!';
  const why = o.settled ? `You reached the goal of ${num(goal)}, so the rest of the painting placed itself and its time left is paid.` : `You reached the goal of ${num(goal)}.`;
  return `<div class="result">${hungArt(a, img, o.gold, wall)}<div class="result-card">
    <span class="kit-label won">Goal reached</span><h2>${head}</h2><p class="score-line"><b class="big-score">${num(o.score)}</b> points.</p>${scoreBar(o.score, goal)}
    <div class="result-tags">${p.total ? `<span>${note('coin', `+$${p.total}`)}</span>` : ''}<span class="hung-tag">Hung in your gallery${o.gold ? ', in gold' : ''}</span></div>${routeHtml(c)}
    <p class="why">${why}${o.gold ? '' : ' Pieces missed when a clock ran out stay grey.'}</p>${advice ? tipHtml(advice) : ''}
    ${payRows([[boss ? 'Boss' : 'Painting', p.base], ['On pace', p.pace], ['Time left', p.time], ['Nothing left grey', p.whole], ['No mistakes', p.clean], [`Pay at ${c.rules.coins}%`, p.rules]])}
    ${prizeWon(o)}
    ${unlock ? unlockHtml(unlock) : ''}${opened}
    <div class="row"><button class="big-btn" id="go">To the shop</button></div></div></div>`;
}
const unlockHtml = (id: LookId): string => `<div class="unlock"><img class="mini" src="${miniOf(id)}" alt=""><div><b>New look: ${LOOKS[id].name}</b><span>${LOOKS[id].note}</span></div><button class="quiet" data-wear="${id}">Wear it</button></div>`;

/** What the label beside a painting tells. A gold frame tells the rest. */
export function wallLabel(a: Art, open: boolean): string {
  const [one, two] = a.facts ?? [];
  return one ? `<aside class="label"><b class="kicker">Did you know?</b><p>${esc(one)}</p>${two ? (open ? `<p>${esc(two)}</p>` : '<p class="more"><i class="gilt"></i>One more fact: hang it in gold.</p>') : ''}</aside>` : '';
}
export const noteHtml = (c: Collection, n: number, text: string): string => `<aside class="label note"><b class="kicker">${esc(c.name)} · note ${n} of ${c.notes!.length}</b><p>${esc(text)}</p></aside>`;

export function overHtml(c: Campaign, o: Outcome, goal: number, unlock: LookId | null, base: string, keep: { from: readonly string[]; chosen: readonly string[]; n: number }, advice: string | null, label = '', tracks: Tracks | null = null, opened = ''): string {
  const lost: [string, string][] = [['Kept', 'Looks, beaten bosses, the gallery and your paintbox'], ['Starts over', 'Coins, supplies, the other tools, their polish and your place']];
  const met = c.gallery.filter((h) => h.met !== false), gold = met.filter((h) => h.gold).length;
  const wall = `<div class="wall">${met.map((h) => { const a = c.art.find((x) => x.id === h.id)!; return `<figure class="hung ${h.gold ? 'gold' : 'patched'}"><img src="${base}${a.file}" alt="${esc(a.title)}"></figure>`; }).join('')}</div>`;
  const closing = c.rooms.length ? `<p class="callout"><b>The Exhibition is hung.</b> ${esc(list(c.rooms.map((id) => collection(id).name)))}: three collections, and their three bosses beaten. This is the end of the road. Every campaign stays open, and the paintbox and the gallery still have more to keep.</p>` : '';
  if (o.won) return `<h2>${c.rooms.length ? 'The Exhibition is hung!' : 'The gallery is complete!'}</h2>${routeHtml(c)}${closing}<p>${plural(met.length, 'painting')} hung, ${gold} in gold frames. Campaign score ${num(c.score)}.</p>
    ${wall}${label}${unlock ? unlockHtml(unlock) : ''}${opened}${keepHtml(keep)}${tracks ? tracksHtml(tracks) : ''}<div class="row"><button class="quiet" id="home">Back to the menu</button><button class="big-btn" id="go">New campaign</button></div>`;
  return `<h2>${num(Math.max(1, goal - o.score))} short</h2>${routeHtml(c)}
    <p>${num(o.score)} of ${num(goal)}: the goal was missed, so the campaign ends at painting ${c.index + 1} of ${STANDARD.length}, with a score of ${num(c.score)}.</p>
    ${advice ? tipHtml(advice) : ''}${opened}${keepHtml(keep)}${tracks ? tracksHtml(tracks, lost) : dl(lost)}
    ${wall}<div class="row"><button class="quiet" id="home">Back to the menu</button><button class="big-btn" id="go">Try again</button></div>`;
}

/** Which tools go into the paintbox for good. */
function keepHtml(k: { from: readonly string[]; chosen: readonly string[]; n: number }): string {
  if (!k.from.length) return '<p class="callout">No new tool for the paintbox this time.</p>';
  const n = Math.min(k.n, k.from.length);
  return `<div class="giftbox"><b>Keep ${n === 1 ? 'a tool' : `${n} tools`} for good</b><p>${n === 1 ? 'It goes' : 'They go'} into your paintbox, to pack with Custom. A preset opens once all its tools are there, or by its deed.</p>
    <div class="stocks">${k.from.map((id) => `<button class="stock kind-${shelfOf(id)}" data-keep="${id}" aria-pressed="${k.chosen.includes(id)}">${tile(id)}<span><b>${esc(curio(id).name)}</b><small>${textOf(curio(id), true)}</small></span></button>`).join('')}</div><div class="opened" id="opens" aria-live="polite"></div></div>`;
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
export interface Service { id: 'sitting'; name: string; text: string; price: number; /** Why there is nothing more to buy. */ done: string | null }
export interface ShopView { title: string; rows: string; next: string; button: string; rerollCost: number; gift: readonly string[]; campaign: boolean; counter: readonly Service[] }

const price = (cost: number, coins: number): string => `<span class="price ${cost > coins ? 'dear' : ''}">$${cost}</span>`;
export function shopHtml(run: Run, v: ShopView): string {
  const room = run.curios.length < run.toolSlots, shown = Math.max(run.toolSlots, run.curios.length), bench = Math.max(run.supplyRoom, run.boosters.length);
  const offer = (id: string, attr: string, off: boolean, tag: string, level = 1, note = '') =>
    `<button class="offer kind-${shelfOf(id)}" ${attr} ${off ? 'disabled' : ''}>${tile(id, level)}<b>${esc(item(id).name)}${note ? ` <small class="raise">${note}</small>` : ''}</b><span class="text">${textOf(item(id), v.campaign, level)}</span>${tag}</button>`;
  const gift = v.gift.length ? `<section class="zone giftbox"><h3>Your prize <small>take one tool, free</small></h3><div class="row">${v.gift.map((id) => { const mine = run.curios.includes(id); return offer(id, `data-take="${id}"`, !room || mine, `<span class="price">${mine ? 'Already yours' : room ? 'Free' : 'Sell one first'}</span>`); }).join('')}</div></section>` : '';
  const shelf = (id: ShelfId) => {
    const s = SHELVES[id], prices = s.ids.map((x) => item(x).price), low = Math.min(...prices), high = Math.max(...prices);
    return `<button class="offer shelf kind-${id}" data-shelf="${id}">${shelfIcon(id)}<b>${s.name}</b><span class="text">${s.text}</span><span class="price">Up to ${SHELF_SIZE}, $${low}${high > low ? `⁠–⁠${high}` : ''}</span></button>`;
  };
  const offers = run.offers.map((o: Offer, i) => {
    if (o.sold) return `<div class="offer sold" role="img" aria-label="${esc(item(o.id).name)}, bought"><span class="hook">${tile(o.id, 1, false)}</span><b>Bought</b></div>`;
    const full = o.kind === 'curio' ? !room : !run.canGain(o.id), mine = o.kind === 'curio' && run.curios.includes(o.id);
    if (mine) return offer(o.id, `data-buy="${i}"`, true, '<span class="price">Already yours</span>');
    if (o.kind === 'booster' && run.boosters.includes(o.id)) { // a second of the same raises the one held
      const l = run.grade(o.id);
      return l >= 3 ? offer(o.id, `data-buy="${i}"`, true, '<span class="price">Yours is at level 3</span>', 3) : offer(o.id, `data-buy="${i}"`, o.price > run.coins, price(o.price, run.coins), l + 1, `yours to level ${l + 1}`);
    }
    return offer(o.id, `data-buy="${i}"`, o.price > run.coins || full, full ? '<span class="price dear">No room</span>' : price(o.price, run.coins));
  }).join('');
  const head = run.shelves.length > 1 ? 'open one of two shelves, the other goes away' : run.shelves.length ? 'open the shelf' : run.shelf ? `${SHELVES[run.shelf].name}, ${run.shelf === 'boosters' ? 'one use each' : 'always on'}` : '';
  const tools = Array.from({ length: shown }, (_, i) => {
    const id = run.curios[i];
    if (!id) return `<li class="slot empty"><i class="n">${i + 1}</i><small>Room for a tool</small></li>`;
    const x = curio(id), level = run.level(id), up = run.polishCost(id), now = fill(x.badge, x, level), after = up !== null ? fill(x.badge, x, level + 1) : now;
    return `<li class="slot tool kind-${shelfOf(id)}" data-tool="${i}" tabindex="0" aria-label="${esc(x.name)}, number ${i + 1}. Arrow keys move it"><i class="n">${i + 1}</i><span class="grab">${tile(id, level)}</span><b>${esc(x.name)}</b>${pips(level)}<span class="text">${textOf(x, v.campaign, level)}</span>
      <span class="acts">${up === null ? '<em>Fully polished</em>' : `<button class="polish" data-polish="${id}" ${up > run.coins ? 'disabled' : ''} title="Polished: ${textOf(x, v.campaign, level + 1)}">Polish $${up}${after !== now ? `<small>${esc(now)} → ${esc(after)}</small>` : ''}</button>`}<button data-sell="curio,${i}">Sell $${worth(x, level)}</button></span></li>`;
  }).join('');
  const supplies = Array.from({ length: bench }, (_, i) => {
    const id = run.boosters[i];
    const l = id ? run.grade(id) : 1;
    return id ? `<li class="slot supply kind-boosters">${tile(id, l)}<span><b>${esc(booster(id).name)} ${l > 1 ? pips(l) : ''}</b><small>${textOf(booster(id), v.campaign, l)}</small></span><button data-sell="booster,${i}">Sell $${run.supplyWorth(id)}</button></li>` : '<li class="slot supply empty"><small>Room for a supply</small></li>';
  }).join('');
  const counter = v.counter.map((s) => `<button class="stock service" data-counter="${s.id}" ${s.done !== null || s.price > run.coins ? 'disabled' : ''}>${tile(s.id)}<span><b>${s.name}</b><small>${s.text}</small></span>${s.done === null ? price(s.price, run.coins) : `<span class="price done">${s.done}</span>`}</button>`).join('');
  return `<div class="shop"><header><h2>${v.title}</h2><span class="purse" title="Your coins">${tile('coin')}<b>$${run.coins}</b></span></header>${v.rows}${gift}
    <div class="cols">
      <section class="zone sale"><h3>For sale <small>${head}</small></h3><div class="row">${run.shelves.length ? run.shelves.map(shelf).join('') : offers}</div></section>
      <section class="zone counter"><h3>Counter <small>always here</small></h3>${counter}</section>
      <section class="zone mine"><h3>Your tools <small>always on, worked from 1 to ${shown}${run.curios.length > 1 ? `. Drag ${say('one', 'a picture')} to change the order` : ''}</small></h3><ol class="slots" id="slots">${tools}</ol></section>
      <section class="zone bench"><h3>Your supplies <small>one use each; buy the same again for a level higher</small></h3><ul class="supplies">${supplies}</ul></section>
    </div>
    <div class="next">${v.next}</div>
    <div class="row foot-row"><button class="quiet" data-guide>Guide</button>${v.campaign ? `<button class="quiet" id="quit">Save and quit</button>` : ''}<button class="quiet" id="reroll" title="Draws two new shelves" ${run.coins < v.rerollCost ? 'disabled' : ''}>New shelves ${v.rerollCost ? `$${v.rerollCost}` : 'free'}</button><button class="big-btn" id="go">${v.button}</button></div></div>`;
}

// ---- arcade

/** Between Arcade rounds: four things to pick from, one click each, and what comes next. */
export function picksHtml(run: Run, picks: readonly Pick[], won: { score: number; target: number; total: number }): string {
  const next = arcadePlan(run.index + 1);
  const what = (p: Pick) => p.upgrade ? `${p.kind === 'curio' ? 'Tool' : 'Supply'} to level ${p.level}` : p.kind === 'curio' ? 'New tool, always on' : 'New supply, used once';
  const cards = picks.map((p, i) => `<button class="offer pick kind-${shelfOf(p.id)}${p.upgrade ? ' up' : ''}" data-pick="${i}"><kbd>${i + 1}</kbd>${tile(p.id, p.level)}<b>${esc(item(p.id).name)}${p.level > 1 ? ` ${pips(p.level)}` : ''}</b><span class="price">${what(p)}</span><span class="text">${textOf(item(p.id), false, p.level)}</span></button>`).join('');
  const tools = run.curios.map((id) => `<li title="${esc(curio(id).name)}">${tile(id, run.level(id))}</li>`).join('') + Array.from({ length: Math.max(0, run.toolSlots - run.curios.length) }, () => '<li class="empty"></li>').join('');
  const supplies = run.boosters.map((id) => `<li title="${esc(booster(id).name)}">${tile(id, run.grade(id))}</li>`).join('') + Array.from({ length: Math.max(0, run.supplyRoom - run.boosters.length) }, () => '<li class="empty"></li>').join('');
  return `<div class="picks"><h2>Round ${run.index + 1} won</h2><p class="which">${num(won.score)} of ${num(won.target)} · run total ${num(won.total)}</p>
    ${picks.length ? `<h3>Pick one <small>${say('or press 1 to 4', 'to go on')}</small></h3><div class="pick-row">${cards}</div>` : '<p>Everything you hold is at its top level.</p>'}
    <div class="held"><div><span>Tools</span><ul>${tools}</ul></div><div><span>Supplies</span><ul>${supplies}</ul></div></div>
    <p class="next">Next: <b>Round ${run.index + 2}</b>. ${next.rows * next.cols} pieces, goal ${num(next.target)}, ${next.time}s</p>
    <div class="row foot-row"><button class="quiet" data-guide>Guide</button>${picks.length ? '' : '<button class="big-btn" id="go">Next round</button>'}</div></div>`;
}
/** Before an Arcade run: how a round goes, what ends it and what comes between. */
export function arcadeIntroHtml(best: number, furthest: number, skip: boolean): string {
  const first = arcadePlan(0);
  return `<h2>Arcade</h2><p class="which">Quick rounds, one after another${best ? `. Best run ${num(best)}${furthest ? `, round ${furthest}` : ''}` : ''}</p>
    <dl class="plain"><dt>A round</dt><dd>One painting, one clock and one goal. The first has <b>${first.rows * first.cols} pieces</b> and a goal of <b>${num(first.target)}</b>; each round asks for more points, and every second round the painting has more pieces.</dd>
    <dt>Goal reached</dt><dd>The round is won, even if the clock then runs out. Finish the painting for its bonus, or <b>Sign it</b>${say(' (Space)', '')} to go on at once.</dd>
    <dt>Between rounds</dt><dd><b>Pick one of four</b>: a tool, always on, or a supply, used once. Picking one you already have takes it a level higher.</dd>
    <dt>The end</dt><dd><b>Run out of time, or finish the painting short of the goal, and the run is over.</b> There are no saves, and no last round: see how far you get.</dd></dl>
    <label class="check"><input type="checkbox" id="straight"${skip ? ' checked' : ''}> Go straight to the first round next time</label>
    <div class="row"><button class="quiet" id="home">Menu</button><button class="big-btn" id="start">Start</button></div>`;
}

// ---- custom

export function customHtml(c: Custom, art: readonly Art[]): string {
  const opt = (value: string, name: string, on: boolean) => `<option value="${esc(value)}" ${on ? 'selected' : ''}>${esc(name)}</option>`;
  const pick = (id: string, label: string, body: string, value = '') => `<label>${label}<select name="${id}" ${value}>${body}</select></label>`;
  const write = (id: string, label: string, value: number | null, hint: string) => `<label>${label}<input name="${id}" type="number" min="0" step="1" value="${value ?? ''}" placeholder="${hint}"></label>`;
  const boards = BOARDS.includes(c.board) ? BOARDS : [c.board, ...BOARDS];
  const curios = (id: string | undefined) => `<option value="">–</option>${(Object.keys(SHELVES) as ShelfId[]).filter((s) => s !== 'boosters').map((s) => `<optgroup label="${SHELVES[s].name}">${SHELVES[s].ids.filter((x) => shelfOf(x) === s).map((x) => opt(x, curio(x).name, x === id)).join('')}</optgroup>`).join('')}`;
  const boosters = (id: string | undefined) => `<option value="">–</option>${BOOSTERS.map((b) => opt(b.id, b.name, b.id === id)).join('')}`;
  return `<h2>Custom</h2><p>One painting, your rules. Nothing is at stake.</p>
    <div class="form">
      ${pick('art', 'Painting', opt('', 'Any', !c.art) + art.map((a) => opt(a.id, a.title, a.id === c.art)).join(''))}
      ${pick('board', 'Board', boards.map((b) => opt(b, boardName(b), b === c.board)).join(''))}
      ${pick('levels', 'Levels', SPLITS.map(([id, name]) => opt(id, name, id === c.split)).join(''))}
      ${pick('cut', 'Cut', CUTS.map((x: CutStyle) => opt(x, CUT_NAMES[x], x === c.cut)).join(''))}
      ${pick('alike', 'Look-alikes', opt('2', 'Forgiven and outlined', c.alike === 2) + opt('1', 'Forgiven', c.alike === 1) + opt('0', 'No help', c.alike === 0))}
      ${write('secs', 'Seconds a level <small>0: no clock</small>', c.secs, '60')}
      ${write('goal', 'Goal <small>empty: none</small>', c.goal || null, 'None')}
      ${pick('boss', 'Boss', opt('', 'None', !c.boss) + ALL_BOSSES.map((b) => opt(b.id, `${b.name}: ${b.text}`, b.id === c.boss)).join(''))}
    </div>
    <fieldset class="form"><legend>Tools, always on</legend>${Array.from({ length: CURIO_SLOTS }, (_, i) => `<select name="curio" aria-label="Tool ${i + 1}">${curios(c.curios[i])}</select>`).join('')}</fieldset>
    <div class="form two"><fieldset class="form"><legend>Supplies, one use</legend>${Array.from({ length: BOOSTER_SLOTS }, (_, i) => `<select name="booster" aria-label="Supply ${i + 1}">${boosters(c.boosters[i])}</select>`).join('')}</fieldset>
      ${write('seed', 'Seed <small>empty: a new deal each time</small>', c.seed, 'Random')}</div>
    <div class="row"><button class="quiet" id="home">Menu</button><button class="quiet" id="plain">Reset</button><button class="quiet" id="copy">Copy link</button><button class="big-btn" id="go">Play</button></div>`;
}

export function customResultHtml(r: Round, a: Art, img: string, met: boolean): string {
  const goal = Number.isFinite(r.spec.target), left = r.patched.length, gold = left === 0;
  return `<div class="result">${hungArt(a, img, gold, '')}<div class="result-card">${goal ? goalLabel(met) : ''}
    <h2>${met ? (goal ? 'Goal reached!' : 'Painting finished!') : goal ? `${num(r.spec.target - r.score)} short` : 'Out of time'}</h2>
    <p class="score-line"><b class="big-score">${num(r.score)}</b>${goal ? ` of ${num(r.spec.target)}` : ' points'}${left ? `. ${plural(left, 'piece')} left grey` : ''}${r.settled ? '. The goal was reached, so the rest of the painting placed itself' : ''}</p>${goal ? scoreBar(r.score, r.spec.target) : ''}
    <p class="why">Best placement ${num(r.bestSlam)} · Longest flow ${r.bestCombo} · Mistakes ${r.mistakes}</p>
    <div class="row"><button class="quiet" id="home">Menu</button><button class="quiet" id="change">Change</button><button class="big-btn" id="go">Again</button></div></div></div>`;
}

// ---- gallery and looks

// ---- daily challenge

const listed = (ids: readonly string[]): string => ids.map(named).join(' ');
export function dailyHtml(c: Custom, a: Art, log: DailyLog, date: string): string {
  const boss = ALL_BOSSES.find((b) => b.id === c.boss), n = c.split === '1' ? 1 : 3;
  return `<h2>Daily challenge</h2><p class="which">${esc(date)}</p>
    <p>The same painting, pieces, tools and goal for everyone, today only. Play it as often as you like. Reach the goal and the painting hangs in your gallery.</p>
    <dl class="plain"><dt>Painting</dt><dd>${esc(a.subject)}</dd>
    <dt>Board</dt><dd>${boardName(c.board)}${c.cut === 'classic' ? '' : `, cut in ${CUT_NAMES[c.cut].toLowerCase()}`}</dd>
    <dt>Clock</dt><dd>${n === 1 ? `${c.secs}s, one level` : `${n} levels of ${c.secs}s${c.split === 'outside' ? ', border first' : ''}`}</dd>
    <dt>Goal</dt><dd><b>${num(c.goal)}</b></dd>
    ${boss ? `<dt>Boss</dt><dd><b>${esc(boss.name)}.</b> ${esc(boss.text)}</dd>` : ''}
    <dt>Tools</dt><dd>${listed(c.curios)}</dd><dt>Supplies</dt><dd>${listed(c.boosters)}</dd>
    <dt>So far</dt><dd>${log.best ? `Best today <b>${num(log.best)}</b>${log.met ? ', goal reached' : ''}. ` : 'Not played yet today. '}${log.streak ? `Goal reached ${plural(log.streak, 'day')} in a row.${log.missed ? ' Yesterday was missed, and is forgiven if you reach the goal today: one missed day a week is.' : ''}` : ''}</dd></dl>
    <div class="row"><button class="quiet" id="home">Menu</button><button class="big-btn" id="go">Play</button></div>`;
}
export function dailyResultHtml(r: Round, a: Art, img: string, met: boolean, log: DailyLog, date: string, best: boolean, hung = ''): string {
  const left = r.patched.length;
  return `<div class="result">${hungArt(a, img, !left, wallLabel(a, !left))}<div class="result-card">${goalLabel(met)}
    <h2>${met ? 'Goal reached!' : `${num(r.spec.target - r.score)} short`}</h2><p class="which">Daily challenge, ${esc(date)}</p>
    <p class="score-line"><b class="big-score">${num(r.score)}</b> of ${num(r.spec.target)}${best ? ', your best today' : log.best > r.score ? `. Your best today is ${num(log.best)}` : ''}</p>${scoreBar(r.score, r.spec.target)}
    ${hung ? `<div class="result-tags"><span class="hung-tag">${hung}</span></div>` : ''}<p class="why">${log.streak ? `Goal reached <b>${plural(log.streak, 'day')} in a row</b>${log.mended === log.day && log.met ? ', the missed day forgiven' : ''}. A new challenge comes tomorrow.` : 'Reach the goal to start a row of days.'}</p>
    <div class="row"><button class="quiet" id="home">Menu</button><button class="quiet" id="copy">Copy result</button><button class="big-btn" id="go">Again</button></div></div></div>`;
}

/** The collections: each one, its paintings hung, and whether a campaign in it was won. */
export function boardHtml(art: readonly Art[], hung: Record<string, unknown>, won: readonly string[]): string {
  const rows = COLLECTIONS.filter((c) => c.tag).map((c) => {
    const ids = paintingsIn(c.id, art).map((i) => art[i]!.id), up = ids.filter((id) => hung[id]).length, w = won.includes(c.id);
    return `<li class="${w ? 'won' : ''}"><span class="board-name"><b>${esc(c.name)}</b><small>${esc(c.kind)}</small></span><span class="board-bar" style="--fill:${ids.length ? up / ids.length : 0}"><i></i></span><span class="board-count">${up} of ${ids.length}</span><span class="board-room">${w ? 'Won' : 'Not won yet'}</span></li>`;
  }).join('');
  const n = themedWon(won).length;
  return `<p class="kicker">Your progress</p><h2>Collections</h2><p>Choose a collection when you set up a campaign, and win it to count it here. ${n ? `${plural(n, 'collection')} won` : 'None won yet'}; ${EXHIBITION_OPENS} open the Exhibition.</p>
    <ul class="board-list">${rows}</ul><div class="row"><button class="big-btn" id="back">Back</button></div>`;
}
/** A hung painting, seen close, with what its label tells. */
export function labelHtml(a: Art, frame: Frame, base: string, step = 0, seal: string | null = null): string {
  const f = stepFrame(step, 1);
  return `<h2>${esc(a.title)}</h2><p class="which">${esc(a.artist)}, ${esc(a.date)}</p><figure class="hung close ${frame}${f.fig}"><img src="${base}${a.file}" alt=""${f.img}>${seal ? `<span class="seal-on">${sealMark(seal)}</span>` : ''}</figure>${wallLabel(a, frame === 'gold')}
    ${step ? `<p class="which">In the ${STEP_FRAMES[step - 1]!.name} frame: hung at Step ${step}</p>` : ''}
    ${seal ? `<p class="which">With the seal of ${esc(collection(seal).name)}: hung in a campaign it lent ${esc(sealOf(seal)!.name)} to</p>` : ''}
    <p class="which">Hangs in: ${COLLECTIONS.filter((c) => c.tag && a.tags?.includes(c.tag)).map((c) => esc(c.name)).join(', ') || 'The whole gallery'}</p>
    <div class="row"><button class="big-btn" id="back">Back to the gallery</button></div>`;
}

/** Every version so far, newest first. */
export function patchesHtml(): string {
  const list = PATCHES.map((p) => `<section class="patch${p.version === VERSION ? ' now' : ''}"><h3><b>${p.version}</b> ${esc(p.title)}<small>${p.date}</small></h3><ul>${p.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></section>`).join('');
  return `<h2>Patch notes</h2><p>You are playing Interlock ${VERSION}.</p><div class="patches">${list}</div><div class="row"><button class="big-btn" id="home">Back</button></div>`;
}

/** Campaigns played to their end, newest first. */
export function pastHtml(past: readonly Past[]): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = (d: string) => { const [, m, n] = d.split('-').map(Number); return m && n ? `${n} ${months[m - 1]}` : d; };
  const begun = (b: Past['begun']) => (b === 'bare' ? 'Bare canvas' : b === 'custom' ? 'Custom' : STARTS.find((s) => s.id === b)!.name);
  const rows = [...past].reverse().map((p) => `<li><b>${p.won ? 'Won' : `Ended at painting ${Math.min(STANDARD.length, p.reached + 1)}`}</b><span>${esc(collection(p.collection).name)} · ${esc(begun(p.begun))} · ${esc(p.rules)}</span><span>Score ${num(p.score)} · ${day(p.day)}${p.tools.length ? ` · ${esc(p.tools.map((id) => curio(id).name).join(', '))}` : ''}</span></li>`).join('');
  return `<h3>Past campaigns <small>the last ${PAST_KEPT}, newest first</small></h3>${rows ? `<ol class="past">${rows}</ol>` : '<p>A campaign played to its end, won or lost, is listed here.</p>'}`;
}

/** One room of the gallery per collection: how much of it hangs, and whether a campaign there was won. */
function roomsHtml(art: readonly Art[], hung: Record<string, Frame>, shown: string, won: readonly string[]): string {
  const rooms = COLLECTIONS.map((c) => {
    const ids = paintingsIn(c.id, art), n = ids.filter((i) => hung[art[i]!.id]).length;
    return `<button class="opt room${won.includes(c.id) ? ' won' : ''}" data-room="${c.id}" aria-pressed="${c.id === shown}"><b>${esc(c.name)}</b><small>${n} of ${ids.length}${won.includes(c.id) ? ' · Won' : ''}</small></button>`;
  }).join('');
  const c = collection(shown), ids = paintingsIn(c.id, art), n = ids.filter((i) => hung[art[i]!.id]).length;
  const state = won.includes(c.id) ? 'Campaign won here' : 'No campaign won here yet';
  return `<div class="rooms" role="group" aria-label="Collections">${rooms}</div>
    <p class="which room-line"><b>${esc(c.name)}</b>: ${esc(c.text)}. ${n} of ${ids.length} hung · ${state}.</p>`;
}
/** A painting on the wall in the frame of the best step it was hung at. */
const stepFrame = (step: number | undefined, scale: number): { fig: string; img: string } => {
  const f = step ? STEP_FRAMES[step - 1] : undefined;
  return f ? { fig: ` framed" style="padding:${Math.round(f.rings[0]![0] * scale)}px`, img: ` style="${frameCss(f.rings, scale)}"` } : { fig: '', img: '' };
};
export function galleryHtml(art: readonly Art[], hung: Record<string, Frame>, base: string, past: readonly Past[] = [], shown = 'all', won: readonly string[] = [], steps: Record<string, number> = {}, seals: Record<string, string> = {}): string {
  const told = COLLECTIONS.filter((c) => c.notes && notesOf(c)), all = COLLECTIONS.filter((c) => c.notes).length;
  const notes = `<h3>Notes <small>beat bosses in themed campaigns to read more</small></h3>${told.length ? told.map((c) => `<details class="label note"><summary><b>${esc(c.name)}</b> ${notesOf(c)} of ${c.notes!.length}</summary>${c.notes!.slice(0, notesOf(c)).map((x) => `<p>${esc(x)}</p>`).join('')}</details>`).join('') : `<p>${all} themed campaigns have three notes each to find.</p>`}`;
  const n = art.filter((a) => hung[a.id]).length, gold = art.filter((a) => hung[a.id] === 'gold').length, framedN = art.filter((a) => hung[a.id] && steps[a.id]).length;
  const room = paintingsIn(shown, art).map((i) => art[i]!), themed = won.filter((id) => collection(id).tag).length;
  const wall = room.map((a) => {
    if (!hung[a.id]) return '<figure class="hung empty"><span>?</span></figure>';
    const f = stepFrame(steps[a.id], 0.5);
    return `<button class="plainbtn" data-label="${a.id}"><figure class="hung ${hung[a.id]}${f.fig}"><img src="${base}${a.file}" alt="" loading="lazy"${f.img}>${seals[a.id] ? `<span class="seal-on">${sealMark(seals[a.id]!, true)}</span>` : ''}<figcaption>${esc(a.title)}, ${esc(a.artist)}</figcaption></figure></button>`;
  }).join('');
  return `<h2>Gallery</h2><p>${n} of ${art.length} paintings hung, ${gold} in gold frames${framedN ? `, ${framedN} in frames of the ladder` : ''}${themed ? `, ${plural(themed, 'collection')} won` : ''}. Reach a goal in the campaign to hang a painting; leave no piece grey for gold. Pick a collection to see its room; open a hung painting to read its label.</p>
    ${roomsHtml(art, hung, shown, won)}
    <div class="wall">${wall}</div>
    ${notes}${pastHtml(past)}<div class="row"><button class="quiet" id="record" title="A file of the campaigns and paintings played here, to send to whoever runs a playtest">Save play record</button><button class="big-btn" id="home">Back</button></div>`;
}

/** A frame drawn in CSS the way the table draws it: rings, outer first. */
const frameCss = (rings: readonly [number, number][], scale: number): string => `box-shadow:${[...rings].reverse().map(([grow, c]) => `0 0 0 ${Math.max(1, Math.round(grow * scale))}px #${c.toString(16).padStart(6, '0')}`).join(',')}`;

export interface Hung { id: string; name: string; src: string }
export function looksHtml(bosses: number, worn: Worn, mine: Mine, hung: readonly Hung[], golds: number): string {
  const have = unlocked(bosses), mineLook = LOOKS[mine.brush];
  const cards = LOOK_ORDER.map((id, i) => {
    const l = LOOKS[id], ok = have.includes(id);
    return `<button class="lookcard" data-wear="${id}" ${ok ? '' : 'disabled'} aria-pressed="${id === worn}"><img class="mini" src="${miniOf(id)}" alt=""><b>${l.name}</b><small class="by">after ${l.artist}</small><small>${ok ? (id === worn ? 'In use' : l.note) : `Defeat ${plural(i - bosses, 'more boss', 'more bosses')}`}</small></button>`;
  }).join('');
  const opt = (attr: string, value: string, on: boolean, body: string, off = '', cls = 'opt', title = off) => `<button class="${cls}" data-${attr}="${value}" aria-pressed="${on}" ${off ? 'disabled' : ''} ${title ? `title="${title}"` : ''}>${body}</button>`;
  const brushes = have.map((id) => opt('brush', id, mine.brush === id, `<b>${LOOKS[id].short}</b>`)).join('');
  const palettes = have.map((id) => opt('colors', id, mine.from === id, `${swatches(LOOKS[id].palette)}<small>${LOOKS[id].name}</small>`)).join('');
  const borrowed = hung.map((a) => opt('colors', a.id, mine.from === a.id, `<img src="${a.src}" alt="${esc(a.name)}" loading="lazy">`, '', 'opt thumb', esc(a.name))).join('');
  const frames = FRAME_ORDER.map((id) => { const f = FRAMES[id], short = f.golds - golds; return opt('frame', id, mine.frame === id, f.name, short > 0 ? `Hang ${plural(short, 'more painting')} in gold` : ''); }).join('');
  const rings = FRAMES[mine.frame].rings ?? mineLook.table.frame;
  return `<h2>Looks</h2><p>Each boss you defeat in the campaign hands you the next look.</p><div class="row looks">${cards}</div>
    <section class="studio" aria-label="Studio">
      <h3>Studio <small>mix a look of your own. It is worn as you change it</small></h3>
      <div class="studio-body">
        <figure class="easel"><img id="studio-view" src="${miniOf(mine.brush, mine.colors, mine.seed)}" alt="Your look" style="${frameCss(rings, 0.32)}" ${worn === 'mine' ? 'class="worn"' : ''}>
          <figcaption>${swatches(mine.colors)}<span>${worn === 'mine' ? 'In use' : '<button class="link" data-wear="mine">Wear it</button>'}</span></figcaption></figure>
        <div class="knobs">
          <div class="knob"><label>Brushwork</label><div class="opts">${brushes}</div></div>
          <div class="knob"><label>Colours <small>from a look, or from any painting you have hung</small></label><div class="opts">${palettes}</div>${borrowed ? `<div class="opts borrowed">${borrowed}</div>` : '<small class="hint">Hang paintings in the campaign to borrow their colours.</small>'}</div>
          <div class="knob"><label>Frame <small>${plural(golds, 'painting')} hung in gold</small></label><div class="opts">${frames}</div></div>
          <div class="row"><button class="quiet" id="repaint">Paint it again</button><button class="quiet" id="surprise">Surprise me</button></div>
        </div>
      </div>
    </section>
    <div class="row"><button class="big-btn" id="home">Back</button></div>`;
}

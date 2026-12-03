// The player's guide and the tutorial texts: a SNAPSHOT of the rules, dated below.
// The wording is rewritten only when asked for, not with each feature, so it may lag behind the code.
// Lists of curios, boosters, bosses, goals and paintings are read from the rules, so those are always current.
import { PACE, SPARES, STANDARD, type Art } from './core/campaign';
import { ALL_BOSSES, BOARDS } from './core/custom';
import { BOOSTERS, booster, BOSSES, curio, SHELVES, VILLAINS, type ShelfId } from './core/items';
import { ROUNDS } from './core/run';
import { say } from './device';
import { LOOK_ORDER } from './view/looks';

const SNAPSHOT = '3 December 2026';

export const COACH_STEPS = [
  { title: 'slam a piece', text: 'Drag the glowing piece onto its outline on the canvas. Placing a piece is a <b>slam</b>, and slams score.' },
  { title: 'join two pieces', text: 'Stay off the canvas this time. Drag one glowing piece to the outline <b>beside the other</b>. <b>Joins</b> fill the <b>pot</b>.' },
  { title: 'bank the pot', text: 'Now slam the joined pieces onto the canvas. A slam <b>banks the pot</b>, and more pieces at once multiply it.' },
  { title: 'use a special', text: 'Playing well earns <b>specials</b>. Slam the piece with the mark to set it off.' },
] as const;

export const readyHtml = (go: string, withTitle: boolean): string => `<h2>The rules in short</h2>
  <ul><li><b>Reach the goal</b> before the clock runs out. The clock starts with your first piece.</li>
  <li><b>Be quick.</b> Every fit adds to the chain, which raises your multiplier. Stop, and it cools.</li>
  <li><b>Be right.</b> A wrong drop costs the pot, half the chain and 3 seconds. Parking a piece on clear table is free.</li>
  <li><b>Use your boosters.</b> Each works once: ${say('click it, or press <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>', 'tap it. Hold it to read what it does')}.</li>
  <li><b>Forgot a rule?</b> ${say('Press <kbd>G</kbd> for the guide', 'Tap <b>Pause</b>, then <b>Guide</b>')}. It stops the clock.</li></ul>
  <div class="row">${withTitle ? '<button class="quiet" id="home">Title</button>' : ''}<button class="big-btn" id="go">${go}</button></div>`;

const svg = (body: string) => `<svg viewBox="-50 -50 100 100" aria-hidden="true">${body}</svg>`;
const star = Array.from({ length: 20 }, (_, i) => { const r = i % 2 ? 29 : 42, a = (i / 20) * 2 * Math.PI - Math.PI / 2; return `${(r * Math.cos(a)).toFixed(1)},${(r * Math.sin(a)).toFixed(1)}`; }).join(' ');
const bomb = svg(`<polygon points="${star}" fill="#ff5a36" stroke="#fff1c9" stroke-width="6"/><circle r="16" fill="#2a1030"/>`);
const prism = svg(['#ff4b3a', '#ffc21a', '#1fc98b', '#3b7bff', '#b9a6d9'].map((c, i) => {
  const at = (k: number) => `${(40 * Math.cos((k * 2 * Math.PI) / 5)).toFixed(1)} ${(40 * Math.sin((k * 2 * Math.PI) / 5)).toFixed(1)}`;
  return `<path d="M0 0L${at(i)}A40 40 0 0 1 ${at(i + 1)}Z" fill="${c}"/>`;
}).join('') + '<circle r="40" fill="none" stroke="#fff" stroke-width="6"/>');
const comet = svg('<polygon points="-46,0 -24,-18 -24,-8 24,-8 24,-18 46,0 24,18 24,8 -24,8 -24,18" fill="#ffe14a" stroke="#2a1030" stroke-width="4"/>');
const dab = (sides: number, color: string, name: string) => {
  const pts = Array.from({ length: sides }, (_, i) => { const a = (i / sides) * 2 * Math.PI - Math.PI / 2; return `${(38 * Math.cos(a)).toFixed(1)},${(38 * Math.sin(a)).toFixed(1)}`; }).join(' ');
  return `<span class="dab">${svg(sides ? `<polygon points="${pts}" fill="${color}" stroke="#15102b" stroke-width="8"/>` : `<circle r="32" fill="${color}" stroke="#15102b" stroke-width="8"/>`)}${name}</span>`;
};

const num = (v: number) => v.toLocaleString('en');
const part = (title: string, body: string) => `<section><h3>${title}</h3>${body}</section>`;
const dl = (rows: readonly (readonly [string, string])[]) => `<dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
const listed = (n: readonly number[]) => `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;

const basics = () => [
  part('In short', '<p>Rebuild the painting shown beside the table. Placing pieces on the canvas is a <b>slam</b>, and slams score. Joining pieces off the canvas fills the <b>pot</b>, and your next slam banks it.</p><p>The clock starts with your first piece. Be quick, be right, and slam several pieces at once.</p>'),
  part('Scoring a slam', `<p class="sum"><b class="c">chips</b> × <b class="m">mult</b></p>
  <dl><dt class="c">Chips</dt><dd>The pot, <b>+10</b> a piece, <b>+4</b> for each side touching a placed piece, and the speed bonus</dd>
  <dt class="m">Mult</dt><dd>1, <b>+0.5</b> per chain link, <b>+1</b> for each piece after the first, <b>+2</b> per special set off</dd></dl>
  <p>Curios then change both, from left to right.</p>`),
  part('Pot', '<p>Each join adds <b>10</b> and its speed bonus. Your next slam banks all of it, so fill it, then slam something big.</p>'),
  part('Speed bonus', `<p>Time since your last fit. A fit is a join or a slam.</p>
  <dl><dt style="color:var(--pink)">Masterstroke</dt><dd>within 1.3s: <b>+30</b> chips</dd><dt style="color:var(--gold)">Brilliant</dt><dd>within 2.3s: <b>+18</b></dd><dt style="color:var(--green)">Quick</dt><dd>within 3.6s: <b>+8</b></dd></dl>`),
  part('Chain', '<p>Each fit adds 1 link, up to 20, and refills the bar. The bar lasts about 4.5s, less as the chain grows. Once it is empty, you lose links until your next fit.</p>'),
  part('Mistakes', '<p>A wrong place on the canvas, or against a piece it doesn’t fit. You lose the <b>pot</b>, <b>half the chain</b> and <b>3 seconds</b>. Parking on clear table is free.</p>'),
  part('Specials', `<p>The mark lands on a loose piece. Slam that piece to set it off. A special caught in the blast goes off too.</p>
  <dl class="marks"><dt>${bomb}</dt><dd><b>Bomb.</b> Earned by slamming a 2×2 block. Places every piece around it.</dd>
  <dt>${comet}</dt><dd><b>Comet.</b> Earned at every 5 chain links. Places the row or column it points along.</dd>
  <dt>${prism}</dt><dd><b>Prism.</b> Earned by slamming 5 or more. Places up to 6 pieces of its colour.</dd></dl>
  <p>A mark with nothing left to place turns, moves to another piece, or pays <b>20</b> into the pot.</p>`),
  part('Colours', `<p>Every piece counts as one colour. The marks show while you own a colour curio.</p>
  <p class="dabs">${dab(3, '#ff4b3a', 'Red')}${dab(4, '#ffc21a', 'Gold')}${dab(5, '#1fc98b', 'Green')}${dab(6, '#3b7bff', 'Blue')}${dab(0, '#b9a6d9', 'Shade')}</p>`),
];

const campaign = () => [
  part('The aim', `<p>Finish <b>${STANDARD.length} paintings</b>. Paintings ${listed(STANDARD.flatMap((p, i) => (p.boss ? [i + 1] : [])))} are bosses. Each painting has <b>3 levels</b> and <b>one goal</b> for all three together: the score carries on from level to level.</p>`),
  part('When it ends', `<p>You start with <b>${SPARES} spare canvases</b>. Missing a goal uses one, and you go on to the next painting. On the last painting a spare gives you another go.</p><p><b>The campaign ends when you miss a goal with no spare left.</b> Spares don’t come back.</p>`),
  part('What you keep', `${dl([['Kept', 'Looks, the gallery, beaten bosses, and one curio you choose as a <b>keepsake</b>. You start the next campaign with it'], ['Lost', 'Coins, boosters, the other curios and your place']])}<p>Leaving is safe: the game saves itself. A level you leave starts again from its beginning.</p>`),
  part('Levels', '<p>Each level is a part of the painting, with its own clock. When time runs out, the missing pieces are filled in <b>grey</b> and the next level starts. You can still reach the goal.</p><p>A finished level pays <b>10</b> a piece × the chain’s multiplier, <b>doubled</b> with no mistakes, and <b>25</b> for each second left. The chain carries over, the pot doesn’t.</p>'),
  part('Choosing a canvas', '<p>Before each painting you choose between two covered canvases. Both show their pieces, clocks, goal and reward. <b>Outlined</b> ones have an odd shape or order, and pay a curio.</p><p>The reward is yours only if you reach the goal.</p>'),
  part('Coins', `${dl([['$4', 'for a painting, <b>$6</b> for a beaten boss'], ['$1', `for being on pace: ${Math.round(PACE[0] * 100)}% of the goal after level 1, and again at ${Math.round(PACE[1] * 100)}% after level 2`], ['$1', 'per 12s left over, up to $4'], ['$1', 'for placing every piece in time'], ['$2', 'for a goal reached with no mistakes']])}<p>A missed goal still pays.</p>`),
  part('Goals', `<table><tr><th>Painting</th><th>Pieces</th><th>Goal</th></tr>${STANDARD.map((p, i) => `<tr><td>${i + 1}${p.boss ? ' ♛' : ''}</td><td>${p.rows * p.cols}</td><td>${num(p.goal)}</td></tr>`).join('')}</table>`),
  part('Bosses', `${dl(VILLAINS.map((b) => [b.name, b.text] as const))}<p>From the second boss on, the chain stops at ×3 on the last level. Beating a boss unlocks a <b>look</b>.</p>`),
  part('Gold frames', '<p>Place every piece in time and the painting hangs in a gold frame. With pieces filled in grey, the frame is grey.</p>'),
];

const arcade = () => [
  part('The aim', `<p>Beat <b>${ROUNDS.length} rounds</b> in one sitting. Every third is a boss. Then keep going in endless, with steeper goals.</p>`),
  part('When it ends', '<p>There are no spares and no saves: <b>the first goal you miss ends the run</b>. Your best total is kept.</p>'),
  part('A round', '<p>One clock, one goal. Finish a painting under the goal and another is dealt. A finished painting pays <b>10</b> a piece × the chain’s multiplier, <b>doubled</b> with no mistake on it.</p><p>Once the goal is reached the round is won, even if time runs out. <b>Cash in</b> now, or finish the painting.</p>'),
  part('Coins', dl([['$4', 'for the round, <b>$6</b> for a boss'], ['$1', 'per 8s left, up to $5'], ['$1', 'per finished painting'], ['$2', 'for a round with no mistakes']])),
  part('Rounds', `<table><tr><th>Round</th><th>Pieces</th><th>Time</th><th>Goal</th></tr>${ROUNDS.map((p, i) => `<tr><td>${i + 1}${p.boss ? ' ♛' : ''}</td><td>${p.rows * p.cols}</td><td>${p.time}s</td><td>${num(p.target)}</td></tr>`).join('')}</table>`),
  part('Bosses', dl(BOSSES.map((b) => [b.name, b.text] as const))),
];

const custom = () => [
  part('Your own rules', '<p>One painting, set up as you like: the board, levels, clock, goal, boss, up to 5 curios and 3 boosters. Nothing is at stake, and nothing is recorded.</p>'),
  part('Good for', '<ul><li>Building a painting with <b>no clock</b> and no goal</li><li>Practising a boss</li><li>Trying curios together</li><li>Setting a friend a challenge</li></ul>'),
  part('How it ends', '<p>With a goal, you win by reaching it before the last level ends. Without one, you win by placing every piece in time. With no clock either, take as long as you like.</p>'),
  part('Sharing', '<p><b>Copy link</b> gives an address that opens the same setup. Fill in a <b>seed</b> and the pieces are cut and dealt the same way too.</p>'),
];

const items = () => [
  part('Two kinds', '<p><b>Curios</b> are always on. They work from left to right, so put <b>+</b> before <b>×</b>: reorder them in the shop. You can hold 5.</p><p><b>Boosters</b> work once, when you click them or press <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>. You can hold 3.</p>'),
  part('The shop', '<p>Two closed shelves are drawn at random. Open one to see up to three items; the other goes away. A reroll draws two new shelves. Selling pays half the price.</p>'),
  ...(Object.keys(SHELVES) as ShelfId[]).map((id) => {
    const s = SHELVES[id], rows = s.ids.map((x) => { const i = id === 'boosters' ? booster(x) : curio(x); return [`${i.icon} ${i.name}`, `${i.text} <span class="cost">$${i.price}</span>`] as const; });
    return part(`${s.icon} ${s.name} <small>${id === 'boosters' ? 'one use' : 'always on'}</small>`, `${id === 'subjects' ? '<p>Not in Arcade.</p>' : ''}${dl(rows)}`);
  }),
];

const controls = () => [
  part('Keys', dl([['Drag', 'Move a piece'], ['<kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>', 'Use a booster'], ['<kbd>E</kbd>', 'Eyes on or off'], ['<kbd>Space</kbd>', 'Cash in (Arcade)'], ['<kbd>Esc</kbd> <kbd>P</kbd>', 'Pause'], ['<kbd>G</kbd>', 'This guide']])),
  part('Buttons', dl([['Sound', 'On or off'], ['Calm', 'Less motion'], ['Pause', 'Stops the clock and hides the table'], ['Guide', 'Stops the clock and opens here']])),
  part('Gallery and looks', '<p>The <b>gallery</b> hangs every painting whose goal you reached in a campaign. <b>Looks</b> change the whole scene; each beaten boss hands over the next one.</p>'),
  part('Tutorial', '<p>Four steps, about a minute, no clock. Start it from the title at any time: it leaves a saved campaign alone.</p>'),
];

const ids = (list: readonly string[]) => `<p class="ids">${list.map((x) => `<code>${x}</code>`).join(' ')}</p>`;
const link = (q: string, what: string) => `<p><a href="${q.replace(/&/g, '&amp;')}">${what}</a><br><code>${q.replace(/&/g, '&amp;')}</code></p>`;
const hacks = (art: readonly Art[]) => [
  part('How it works', '<p>Add these to the end of the address: a <code>?</code> first, then <code>&amp;</code> between them. Anything that can’t be read is ignored.</p><p>A hacked campaign is a real one, so it <b>replaces your saved campaign</b>. Custom never touches it.</p>'),
  part('Try one', [
    link('?auto=campaign&painting=4', 'The first campaign boss, right away'), link('?auto=1&round=9&curios=glue,block,hot', 'The last arcade round, with three curios'),
    link('?auto=custom&board=7x10&levels=1&secs=0', '70 pieces, no clock'), link('?auto=custom&board=frame-large&boss=hoarder&secs=90&goal=15000', 'The Hoarder on a large frame'),
    link('?auto=1&boosters=wand,wand,wand', 'Nothing but specials'), link('?look=night', 'Another look, for this visit'),
  ].join('')),
  part('Any mode', dl([
    ['<code>auto=</code>', 'Skips the title: <code>1</code> for Arcade, <code>campaign</code> or <code>custom</code>'], ['<code>seed=</code>', 'A whole number. The same seed deals the same game'],
    ['<code>curios=</code>', 'To start with, up to 5, with commas'], ['<code>boosters=</code>', 'To start with, up to 3'], ['<code>look=</code>', LOOK_ORDER.map((l) => `<code>${l}</code>`).join(' ')],
  ])),
  part('Campaign and Arcade', dl([['<code>painting=</code>', `Campaign: start at 1 to ${STANDARD.length}`], ['<code>round=</code>', 'Arcade: start at 1 or later'], ['<code>target=</code>', 'The goal'], ['<code>time=</code>', 'Seconds for each round or level']])),
  part('Custom', `<p>Use <code>mode=custom</code> to open the form filled in, or <code>auto=custom</code> to play at once.</p>${dl([['<code>art=</code>', 'A painting. Leave it out for any'], ['<code>board=</code>', 'Rows x columns, such as <code>5x7</code> (3–8 by 3–10), or a shape'], ['<code>levels=</code>', '<code>1</code>, <code>3</code> or <code>outside</code> (border first)'], ['<code>secs=</code>', 'Seconds a level. <code>0</code> for no clock'], ['<code>goal=</code>', 'Points. Leave it out for none'], ['<code>boss=</code>', 'A boss']])}`),
  part('Curio names', ids(Object.values(SHELVES).filter((s) => s !== SHELVES.boosters).flatMap((s) => s.ids))),
  part('Booster names', ids(BOOSTERS.map((b) => b.id))),
  part('Boss names', ids(ALL_BOSSES.map((b) => b.id))),
  part('Shape names', ids(BOARDS.filter((b) => !/\d/.test(b)))),
  part('Painting names', ids(art.map((a) => a.id))),
];

export type Page = 'basics' | 'campaign' | 'arcade' | 'custom' | 'items' | 'controls' | 'hacks';
const PAGES: [Page, string][] = [['basics', 'Basics'], ['campaign', 'Campaign'], ['arcade', 'Arcade'], ['custom', 'Custom'], ['items', 'Curios & boosters'], ['controls', 'Controls'], ['hacks', 'Hacks']];
export function guideHtml(art: readonly Art[]): string {
  const body: Record<Page, () => string[]> = { basics, campaign, arcade, custom, items, controls, hacks: () => hacks(art) };
  return `<header><h2>Guide</h2><span>Rules as of ${SNAPSHOT}</span><button class="big-btn" data-close autofocus>Close <kbd>G</kbd></button></header>
<nav role="tablist" aria-label="Guide pages">${PAGES.map(([p, name]) => `<button role="tab" data-page="${p}" id="tab-${p}" aria-controls="page-${p}">${name.replace('&', '&amp;')}</button>`).join('')}</nav>
${PAGES.map(([p]) => `<div class="cols" role="tabpanel" id="page-${p}" aria-labelledby="tab-${p}" hidden>${body[p]().join('\n')}</div>`).join('\n')}`;
}
export function turnTo(guide: HTMLElement, page: Page): void {
  for (const b of guide.querySelectorAll<HTMLElement>('[data-page]')) b.setAttribute('aria-selected', String(b.dataset.page === page));
  for (const d of guide.querySelectorAll<HTMLElement>('[role=tabpanel]')) d.hidden = d.id !== `page-${page}`;
  guide.scrollTop = 0;
}

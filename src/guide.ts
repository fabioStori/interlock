// The player's guide and the tutorial texts: a SNAPSHOT of the rules, dated below.
// It is rewritten only when asked for, not with each feature, so it may lag behind the code.
const SNAPSHOT = '3 December 2026';

export const COACH_STEPS = [
  'Drag any piece to its place on the canvas. That is a <b>slam</b>, and slams score.',
  'Don’t slam yet: drag one glowing piece so it fits against the other. <b>Joins</b> fill the <b>pot</b>.',
  'Now slam the joined pieces. A slam <b>banks the pot</b>, and more pieces at once means a bigger multiplier.',
  'You earn <b>specials</b> by playing well. Slam a marked piece to set it off.',
];

export const READY = `<h2>You’re ready</h2>
  <ul><li><b>Beat the target</b> before the clock runs out. The clock starts with your first piece.</li>
  <li><b>Be quick.</b> Every fit adds to the chain, which raises your multiplier. Stop, and it cools.</li>
  <li><b>Be right.</b> A wrong drop loses the pot, half the chain and 3 seconds. Parking a piece on clear table is free.</li>
  <li><b>Stuck on a rule?</b> Press <kbd>G</kbd> for the guide. It pauses the clock.</li></ul>
  <button class="big-btn" id="go">Start round 1</button>`;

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

export const GUIDE = `
<header><h2>Guide</h2><span>Rules as of ${SNAPSHOT}</span><button class="big-btn" data-close autofocus>Close <kbd>G</kbd></button></header>
<div class="cols">
<section><h3>Scoring a slam</h3>
  <p class="sum"><b class="c">chips</b> × <b class="m">mult</b></p>
  <dl><dt class="c">Chips</dt><dd>The pot, <b>+10</b> a piece, <b>+4</b> for each side touching a placed piece, and the speed bonus</dd>
  <dt class="m">Mult</dt><dd>1, <b>+0.5</b> per chain link, <b>+1</b> for each piece after the first, <b>+2</b> per special set off</dd></dl>
  <p>Curios then change both, from left to right.</p></section>
<section><h3>Pot</h3><p>Each join adds <b>10</b> and its speed bonus. Your next slam banks all of it, so fill it, then slam something big.</p></section>
<section><h3>Speed bonus</h3><p>Time since your last fit. A fit is a join or a slam.</p>
  <dl><dt style="color:var(--pink)">Masterstroke</dt><dd>within 1.3s: <b>+30</b> chips</dd><dt style="color:var(--gold)">Brilliant</dt><dd>within 2.3s: <b>+18</b></dd><dt style="color:var(--green)">Quick</dt><dd>within 3.6s: <b>+8</b></dd></dl></section>
<section><h3>Chain</h3><p>Each fit adds 1 link, up to 20, and refills the bar. The bar lasts about 4.5s, less as the chain grows. Once it is empty, you lose links until your next fit.</p></section>
<section><h3>Mistakes</h3><p>A wrong place on the canvas, or against a piece it doesn’t fit. You lose the <b>pot</b>, <b>half the chain</b> and <b>3 seconds</b>.</p></section>
<section><h3>Specials</h3><p>The mark lands on a loose piece. Slam that piece to set it off. A special caught in the blast goes off too.</p>
  <dl class="marks"><dt>${bomb}</dt><dd><b>Bomb.</b> Earned by slamming a 2×2 block. Places every piece around it.</dd>
  <dt>${comet}</dt><dd><b>Comet.</b> Earned at every 5 chain links. Places the row or column it points along.</dd>
  <dt>${prism}</dt><dd><b>Prism.</b> Earned by slamming 5 or more. Places up to 6 pieces of its colour.</dd></dl></section>
<section><h3>Colours</h3><p>Every piece counts as one colour. The marks show while you own a colour curio.</p>
  <p class="dabs">${dab(3, '#ff4b3a', 'Red')}${dab(4, '#ffc21a', 'Gold')}${dab(5, '#1fc98b', 'Green')}${dab(6, '#3b7bff', 'Blue')}${dab(0, '#b9a6d9', 'Shade')}</p></section>
<section><h3>Finishing a painting</h3><p><b>10</b> a piece × the chain’s multiplier, <b>doubled</b> if you made no mistake on it. Still under the target? A new painting arrives.</p></section>
<section><h3>Beating the target</h3><p>The round is won, even if time runs out. Cash in now or finish the painting. You are paid:</p>
  <dl><dt>$4</dt><dd>for the round, <b>$6</b> for a boss</dd><dt>$1</dt><dd>per 8s left, up to $5</dd><dt>$1</dt><dd>per finished painting</dd><dt>$2</dt><dd>for a round with no mistakes</dd></dl></section>
<section><h3>Curios and boosters</h3><p><b>Curios</b> always work, from left to right: put <b>+</b> before <b>×</b>. Reorder them in the shop. <b>Boosters</b> work once. Point at either to read it.</p></section>
<section><h3>The run</h3><p>Beat 9 rounds to win. Every third is a boss with its own rule, named in the shop before it.</p></section>
<section><h3>Controls</h3><dl><dt><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></dt><dd>Use a booster</dd><dt><kbd>Space</kbd></dt><dd>Cash in</dd><dt><kbd>Esc</kbd></dt><dd>Pause</dd><dt><kbd>G</kbd></dt><dd>This guide</dd><dt>Calm</dt><dd>Less motion</dd></dl></section>
</div>`;

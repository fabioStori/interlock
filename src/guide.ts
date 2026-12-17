// The player's guide and the tutorial texts. Brought up to date with every patch, and dated below.
// Lists of tools, supplies, bosses, goals and paintings are read from the rules, so those are always current.
import { PACE, STANDARD, type Art } from './core/campaign';
import { COLLECTIONS, EXHIBITION_OPENS } from './core/collections';
import { CUTS, CUT_NAMES } from './core/cut';
import { DIFFICULTIES, HELP_SPARES, MASTER_STEP, PRESETS, RULE_NAMES, ruleValue, STEP_ADDS, stepName, STEPS, type Rules } from './core/difficulty';
import { GESSO, GRADES, PRIMED } from './core/round';
import { ALL_BOSSES, BOARDS } from './core/custom';
import { howItOpens, OPENINGS } from './core/opens';
import { traitOf } from './core/traits';
import { BOOSTERS, booster, ENCORES, THEMED, bossOf, curio, fill, modsFor, SHELVES, veilPeriod, type ShelfId } from './core/items';
import { CHALLENGES, type Challenge } from './core/duo';
import { REST_SECONDS, TRAY_NAMES, WRONG_SECONDS } from './core/trays';
import { arcadePlan, PICKS, SIZES } from './core/run';
import { say } from './device';
import { shelfIcon, tile } from './icons';
import { GRADE_NAMES, speedLine } from './tutorial';
import { paintPictures, picturesHtml } from './guide-pictures';

const GRADE_COLORS: Record<string, string> = { masterstroke: 'pink', brilliant: 'gold', quick: 'green' };
import { LOOK_ORDER, STEP_FRAMES } from './view/looks';

const SNAPSHOT = '6 December 2026';

/** The tutorial's last card: everything it taught, in short. */
export const readyHtml = (go: string, withTitle: boolean): string => `<h2>The rules in short</h2>
  <ul><li><b>Reach the goal</b> before the clock runs out. The clock starts with your first piece. Once the goal is reached, the rest of the painting places itself.</li>
  <li><b>Levels.</b> A campaign painting can come in up to three levels, each a part of it with its own clock. Out of time, the holes are filled in <b>grey</b> and the next level starts. With none in grey, the painting hangs in a <b>gold frame</b>.</li>
  <li><b>Join, then place.</b> Joins fill the palette; a placement scores <b>paint × multiplier</b>, and more pieces at once raise the multiplier.</li>
  <li><b>Be quick.</b> ${speedLine()}. Every fit adds to the flow, which raises the multiplier; stop, and it dries.</li>
  <li><b>Be right.</b> A wrong drop costs the palette, half the flow and ${modsFor([]).mistakeTime} seconds. Parking a piece on clear table is free, and a look-alike’s place is forgiven.</li>
  <li><b>Bonus pieces.</b> A 2×2 block earns a <b>Splash</b>, 5 pieces at once a <b>Swatch</b>, every 4th fit a <b>Stroke</b>.</li>
  <li><b>Shop between paintings.</b> Tools are always on; supplies work once: ${say('click one, or press its number', 'tap one. Hold it to read what it does')}.</li>
  <li><b>Each act ends with a boss</b>, and the paintings before it practise its rule. Once you choose a painting, pictures show its rules before it starts.</li>
  <li><b>Forgot a rule?</b> ${say('Press <kbd>G</kbd> for the guide', 'Tap <b>Pause</b>, then <b>Guide</b>')}. It stops the clock.</li></ul>
  <div class="row">${withTitle ? '<button class="quiet" id="home">Menu</button>' : ''}<button class="big-btn" id="go">${go}</button></div>`;

const svg = (body: string) => `<svg viewBox="-50 -50 100 100" aria-hidden="true">${body}</svg>`;
const star = Array.from({ length: 20 }, (_, i) => { const r = i % 2 ? 29 : 42, a = (i / 20) * 2 * Math.PI - Math.PI / 2; return `${(r * Math.cos(a)).toFixed(1)},${(r * Math.sin(a)).toFixed(1)}`; }).join(' ');
const bomb = svg(`<polygon points="${star}" fill="#ff5a36" stroke="#fff1c9" stroke-width="6"/><circle r="16" fill="#2a1030"/>`);
const prism = svg(['#ff4b3a', '#ffc21a', '#1fc98b', '#3b7bff', '#b9a6d9'].map((c, i) => {
  const at = (k: number) => `${(40 * Math.cos((k * 2 * Math.PI) / 5)).toFixed(1)} ${(40 * Math.sin((k * 2 * Math.PI) / 5)).toFixed(1)}`;
  return `<path d="M0 0L${at(i)}A40 40 0 0 1 ${at(i + 1)}Z" fill="${c}"/>`;
}).join('') + '<circle r="40" fill="none" stroke="#fff" stroke-width="6"/>');
const comet = svg('<polygon points="-46,0 -24,-18 -24,-8 24,-8 24,-18 46,0 24,18 24,8 -24,8 -24,18" fill="#ffe14a" stroke="#2a1030" stroke-width="4"/>');

const num = (v: number) => v.toLocaleString('en');
const part = (title: string, body: string) => `<section><h3>${title}</h3>${body}</section>`;
const dl = (rows: readonly (readonly [string, string])[]) => `<dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
const EASY = DIFFICULTIES.filter((d): d is typeof d & { id: keyof typeof PRESETS } => d.id !== 'own');
/** Plays a painting of the tutorial again; shown only when the guide is opened from the menu. */
const tryIt = (part: number, what = 'Try it') => `<button class="quiet try" data-try="${part}">${what}</button>`;
const listed = (n: readonly number[]) => `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;

const basics = () => [
  part('In short', '<p>Rebuild the painting shown beside the table. <b>Placing</b> pieces on the canvas scores. Joining pieces off the canvas puts paint on the <b>palette</b>, and your next placement scores it.</p><p>The clock starts with your first piece. Be quick, be right, and place several pieces at once.</p>'),
  part('Scoring a placement', `<p class="sum"><b class="c">paint</b> × <b class="m">multiplier</b></p>
  <dl><dt class="c">Paint</dt><dd>The palette, <b>+10</b> a piece, <b>+4</b> for each side touching a placed piece, and the speed bonus</dd>
  <dt class="m">Multiplier</dt><dd>1, <b>+0.5</b> per step of the flow, <b>+1</b> for each piece after the first, <b>+2</b> per bonus piece set off</dd></dl>
  <p>Tools then change both, from left to right.</p>${tryIt(0)}`),
  part('Palette', `<p>Each join adds <b>10</b> paint and its speed bonus. Your next placement scores all of it, so fill it, then place something big.</p>${tryIt(0)}`),
  part('Speed bonus', `<p>Time since your last fit. A fit is a join or a placement.</p>
  <dl>${GRADES.map(([s, g, paint]) => `<dt style="color:var(--${GRADE_COLORS[g]})">${GRADE_NAMES[g as keyof typeof GRADE_NAMES]}</dt><dd>within ${s}s: <b>+${paint}</b> paint</dd>`).join('')}</dl>${tryIt(0)}`),
  part('Flow', '<p>Each fit adds 1 step, up to 20, and refills the bar. The bar lasts about 4.5s, less as the flow grows. Once it is dry, you lose steps until your next fit.</p>'),
  part('Mistakes', '<p>A wrong place on the canvas, or against a piece it doesn’t fit. You lose the <b>palette</b>, <b>half the flow</b> and <b>3 seconds</b>. Parking on clear table is free.</p>'),
  part('Painted in for you', `<p>Pieces you did not place by hand. Some tools pay for them.</p>${dl([
    ['Bonus pieces', 'Every piece they place'], ['Supplies', `Palette Knife, and Gesso: <b>${GESSO}</b> paint each`], ['Studio Assistant, Glaze and Fresco', `Tools: a few each level, <b>${PRIMED}</b> paint each`],
  ])}<p>They pay more with the tools on the <b>${SHELVES.fills.name}</b> shelf.</p>`),
  part('Look-alikes', `<p>Some pieces look just like others. Drop one on the place of a look-alike and it comes back <b>at no cost</b>, while its own place glows.</p><p>On the ${DIFFICULTIES[0]!.name}’s rules, while you hold one, the places of all its look-alikes are <b>outlined</b>. On the ${DIFFICULTIES[2]!.name}’s rules there is no help: a wrong place is a mistake.</p>`),
  part('A clear view', '<p>While you hold a piece, the marks, badges, outlines and words fade. The number of the piece you hold, and of its place, stay.</p>'),
  part('Bonus pieces', `<p>The mark lands on a loose piece. Place that piece to set it off. A bonus piece placed by another goes off too.</p>
  <dl class="marks"><dt>${bomb}</dt><dd><b>Splash.</b> Earned by placing a 2×2 block. Places every piece around it.</dd>
  <dt>${comet}</dt><dd><b>Stroke.</b> Earned every 4 joins or placements. Places the row or column it points along.</dd>
  <dt>${prism}</dt><dd><b>Swatch.</b> Earned by placing 5 or more. Places up to 6 pieces that look like it.</dd></dl>
  <p>A mark with nothing left to place turns, moves to another piece, or adds <b>20</b> paint to the palette.</p>${tryIt(1)}`),
];

const campaign = () => [
  part('The aim', `<p>Finish <b>${STANDARD.length} paintings</b>. Paintings ${listed(STANDARD.flatMap((p, i) => (p.boss ? [i + 1] : [])))} are bosses. Each painting has <b>3 levels</b> and <b>one goal</b> for all three together: the score carries on from level to level.</p><p><b>Levels a painting</b>, on the setup card, can join the parts into 2 levels or 1. A joined level’s clock is a little shorter than its parts’ added up, 10% for two parts and 20% for all three, since more of the canvas open goes faster; the goals come down too, by 10% and 35%.</p>`),
  part('Colour marks', '<p>For anyone who reads some colours alike, <b>Colour marks</b> in Settings adds a sign or pattern wherever colour alone tells things apart. The places an Eye lights carry its sign as well as its colour: a face, a tree or a corner. A fake still in play is striped as well as a little off in colour. And when two players each have a side of the canvas, the second player’s side is outlined in dashes.</p>'),
  part('Saved as you go', '<p>A campaign is saved after every painting and every level, and every few seconds while you paint. <b>Save and quit</b>, in the pause card, or closing the game mid-level keeps the painting just as it was: the pieces and groups, the clock, the flow, the score, your supplies, and the boss’s timers. Continue from the main menu and the clock waits for your next piece.</p>'),
  part('Before you start', '<p>Choose a <b>difficulty</b> and which <b>paintings</b> can come up. Your last choice is remembered, and so is how you begin. Begin with <b>Custom</b> and you pack your paintbox next. You can also pack supplies, as many as the difficulty lets you hold; the Palette Knife and Hourglass you start with fill any room left, and if you pack one of them it starts at level 2.</p>'),
  part('The ladder', `<p>A campaign is played on the <b>Sunday Painter’s</b> rules, on <b>your own</b>, or on the <b>ladder</b>. Step 0 is the Studio Painter’s rules, the usual ones. Win a campaign at the highest step open, with any way of beginning and any paintings, and the next step opens. Each step keeps the rules below it and adds one. You can always play a lower step. <b>Your progress</b>, on the menu, says which step is open, and the last card of a campaign says what it opened.</p>${dl(STEP_ADDS.map((a, i) => [stepName(i + 1), a] as const))}<p>Old Master is step ${MASTER_STEP} now. A Studio win from before the ladder opens step 1, and an Old Master win step ${MASTER_STEP + 1}. Sunday wins and your own rules count for the paintbox, the gallery and the Exhibition, not for the ladder.</p><p>Each step has a <b>frame</b>. A painting hung at a step takes its frame in the gallery, and keeps the frame of the highest step it was ever hung at; gold still shows inside it. Step 0 has none.</p>${dl(STEP_FRAMES.map((f, i) => [stepName(i + 1), `The ${f.name} frame`] as const))}<p>Each way of beginning, the presets, Bare canvas and Custom, shows the highest step won with it.</p>`),
  part('Difficulties', `<table><tr><th></th>${EASY.map((d) => `<th>${d.name}</th>`).join('')}</tr>${(Object.keys(RULE_NAMES) as (keyof Rules)[]).map((k) => `<tr><td>${RULE_NAMES[k]}</td>${EASY.map((d) => `<td>${ruleValue(k, PRESETS[d.id][k])}</td>`).join('')}</tr>`).join('')}</table><p>Old Master is for two players now; alone, it is step ${MASTER_STEP} of the ladder, with rules of its own.</p>
  <p>A <b>helper</b> paints in one piece now and then, never the last ${HELP_SPARES} of a level, and adds its paint to the palette. A <b>bonus mark</b> lands on a loose piece now and then; the next waits until it is used. <b>Pay</b> raises or lowers all the coins a painting earns.</p><p><b>Your own</b> lets you set every one of these. Goals go up to ${STEPS.goal[1]}%: about the most a strong player with a good paintbox can meet all the way through.</p>`),
  part('Themed campaigns', `<p>Only paintings of one artist, style, subject or colour come up.</p><p>Each boss you beat in one tells you a <b>note</b> about its theme. There are three for each, kept in the gallery.</p>${dl(COLLECTIONS.filter((c) => c.tag).map((c) => [c.name, c.text] as const))}`),
  part('Each collection’s way', `<p>Every collection plays its own way, a small give and a small take from what its paintings are known for. The whole gallery plays the usual way; the Exhibition plays each act the way of its collection. The way is shown when you choose the paintings, as the campaign begins, and on the pause card; during a painting, click its name at the top to read it again. Two players share it. A campaign begun before the ways goes on the usual way.</p>${dl(COLLECTIONS.filter((c) => traitOf(c.id)).map((c) => [`<b>${c.name}</b> · ${traitOf(c.id)!.name}`, traitOf(c.id)!.text]))}`),
    part('The Exhibition', `<p>Win a campaign in ${EXHIBITION_OPENS} different collections, at any difficulty, and <b>the Exhibition</b> opens among the paintings when you start a campaign. The whole gallery does not count as a collection. <b>Your progress</b>, on the menu, counts how many you have won.</p><p>It draws three of the collections you have won, one for each act. Its paintings come from those three, and each act's boss from its own collection, gentle first and hardest last. The choice of canvas names each act's collection. Painting 10 closes it, and winning it is the end of the road. Every campaign stays open after it.</p>`),
  part('How you begin', '<p>A new campaign begins one of three ways. <b>Bare canvas</b>: nothing, and you buy every tool in the shop. A <b>preset</b>: a pair of tools, sometimes supplies, and a small rule of its own for the whole campaign. <b>Custom</b>: your paintbox, packed with points, with no rule. A preset and the paintbox never go together.</p><p>The Apprentice is open from the start. Every other preset opens once all its tools are in your paintbox: keep them when a campaign ends. Presets opened before version 0.47 stay open.</p><p>When a friend joins your campaign, it keeps its preset and tools.</p>'),
  part('Picture lessons', '<p>Once you choose a painting with its own rules, a card shows them in <b>pictures</b> before it starts. The doors keep them too, folded, under <b>How it works, in pictures</b>. Bonus pieces and the helper get one the first time they come up. During the painting, click its name at the top to see its rules again. <b>Picture lessons</b> in Settings turns the cards off.</p>'),
  part('Wall labels', '<p>A painting you hang has a <b>label</b> that tells something about it. A <b>gold frame</b> tells a second thing. Read them again by opening the painting in the gallery.</p>'),
  part('Reaching the goal', '<p>Once the score reaches the goal, the rest of the painting <b>places itself</b>. The seconds left on that level are paid, and its later levels count as finished in time. You win the canvas’s prize, then go to the shop.</p>'),
  part('When it ends', '<p><b>Miss a goal and the campaign ends.</b> There is no second try. Grey patches alone do not end it: what counts is the score when the last level is over.</p>'),
  part('What you keep', `${dl([['Kept', 'Looks, the gallery, beaten bosses, and the tools you choose for your <b>paintbox</b>, one and another for each boss beaten. Pack them with Custom for any later campaign; they also open presets'], ['Lost', 'Coins, supplies, the other tools and your place']])}<p>When a campaign ends, won or lost, its last card shows what it gave: the tools you keep and any preset they open, your paintbox points and what gives the next one, and the paintings it hung, with how many were new to your gallery. <b>Your progress</b>, on the menu, names the next step: the tools that open the nearest preset, your points, your gallery and your collections.</p><p>Press <b>Paintbox</b> there to see the whole paintbox as a book: every tool, school by school, those you have kept with what they do and the rest as blanks in their school’s colour, and each preset with its tools and what it still needs. The same list folds out on the screen where you pack the paintbox.</p><p>Leaving is safe: the game saves itself, and a level you leave comes back just as it was.</p>`),
  part('Levels', '<p>Each level is a part of the painting, with its own clock. When time runs out, the missing pieces are filled in <b>grey</b> and the next level starts. You can still reach the goal.</p><p>A finished level pays <b>10</b> a piece × the flow’s multiplier, <b>doubled</b> with no mistakes, and <b>25</b> for each second left. The flow carries over, the palette doesn’t.</p>'),
  part('Briefs', '<p>In <b>Back to Back</b>, a boss for two players, small side goals come up while you paint: place so many pieces, edge pieces or pieces of the sky, place a group of three at once, or make no mistakes for a while.</p><p>A brief shows in a <b>card under the score</b>, with what it asks, how far you are, and a <b>bar</b> for the time it has left. Meet it for points and <b>5 seconds</b> on the clock. Miss it and the clock loses 5 seconds.</p>'),
  part('Choosing a canvas', `<p>Before each painting you choose between two covered canvases. Both show their pieces, clocks, goal and the <b>prize</b> for reaching it. <b>Outlined</b> ones have an odd shape or order, and their prize is a tool. From the second painting on, pieces can also be <b>cut</b> in another way: ${CUTS.filter((c) => c !== 'classic').map((c) => CUT_NAMES[c].toLowerCase()).join(', ')}.</p></p>${dl([['Coins', 'More to spend in the shop'], ['A supply', 'Goes straight to your supplies. If they are full, it is lost'], ['New shelves', 'Draw new shelves once for free in the shop'], ['Two tools', 'Take one of them free in the shop']])}`),
  part('Coins', `${dl([['$4', 'for a painting, <b>$6</b> for a beaten boss'], ['$1', `for being on pace: ${Math.round(PACE[0] * 100)}% of the goal after level 1, and again at ${Math.round(PACE[1] * 100)}% after level 2`], ['$1', 'per 12s left over, up to $4'], ['$1', 'for placing every piece in time'], ['$2', 'for a goal reached with no mistakes'], ['Pay', 'All of it, raised or lowered by the difficulty’s pay']])}`),
  part('Goals', `<p>At 100%.</p><table><tr><th>Painting</th><th>Pieces</th><th>Goal</th></tr>${STANDARD.map((p, i) => `<tr><td>${i + 1}${p.boss ? ' ♛' : ''}</td><td>${p.rows * p.cols}</td><td>${num(p.goal)}</td></tr>`).join('')}</table>`),
  part('Bosses', `<p>Each act ends with a boss named after a painting: a gentle one first, the hardest last. The paintings before it practise its main rule, gently at first. From the second boss on, the flow stops at ×3 on the last level. Beating a boss unlocks a <b>look</b>.</p><p>At <b>The Harvesters</b> a part of the canvas comes alive now and then: an outline shows over it, with its seconds. Fill every place in it in time and it calms again. If time runs out, the pieces you placed there come loose beside the canvas, to be placed again.</p><p>At <b>London Fog</b> fog drifts over the grey picture on the canvas and clears again, every ${veilPeriod(1)} seconds; the paintings before it practise the same, the fog coming less often at first. Each painting, the reference is either lost in fog or broken into blocks of colour.</p><p>At <b>The Musicians</b> parts of the reference show an earlier version of the painting, painted over since. The pieces show the painting as it is: where the two disagree, go by the pieces and their edges.</p>${dl(([1, 2, 3] as const).map((t) => [`Act ${t}`, THEMED.filter((b) => b.tier === t).map((b) => b.name).join(', ')] as const))}`),
  part('Boss encores', `<p>On the ${DIFFICULTIES[2]!.name}’s rules, each boss comes with its <b>encore</b>. The first two acts’ bosses add one rule from their own mood. The last act’s bosses already have two rules, so the encore makes one of them stronger instead. The picture lesson says what the encore adds the first time you meet it. Only the boss painting changes: the paintings before it practise as before.</p>${dl(THEMED.map((b) => [b.name, ENCORES[b.id]!.line] as const))}`),
  part('Gold frames', '<p>Finish with no piece filled in grey and the painting hangs in a gold frame. Pieces that place themselves once the goal is reached count. With pieces filled in grey, the frame is grey.</p>'),
];

const arcade = () => [
  part('The aim', '<p>Quick rounds, one after another, for as long as you can keep up. Each round is one painting; the paintings grow and the goals rise as you go. There are no bosses and no coins in Arcade.</p><p>Before a run, a card tells how Arcade works. Tick <b>Go straight to the first round next time</b> to skip it.</p>'),
  part('When it ends', '<p>There are no saves: <b>run out of time, or finish the painting short of the goal, and the run is over</b>. Your best total and the furthest round you reached are kept, and shown on the Arcade button.</p>'),
  part('A round', '<p>One painting, one clock, one goal. A finished painting pays <b>10</b> a piece × the flow’s multiplier, <b>doubled</b> with no mistake on it.</p><p>Once the goal is reached the round is won, even if time runs out. <b>Sign it</b> to go on at once, or finish the painting for its bonus.</p>'),
  part('Between rounds', `<p><b>Pick one of ${PICKS}</b>, drawn from every tool and supply: a new tool, always on; a new supply, used once; or one you already have, a level higher. There is at least one tool and one supply among them when there can be. Picking one starts the next round straight away. Press <kbd>1</kbd> to <kbd>${PICKS}</kbd> to pick by key.</p><p>Tools and supplies that only work with coins or with a choice of canvases are not drawn here.</p>`),
  part('Rounds', `<p>Every second round the painting has more pieces, up to ${(([r, c]) => r! * c!)(SIZES[SIZES.length - 1]!)}; every round the goal is a quarter higher for each piece.</p><table><tr><th>Round</th><th>Pieces</th><th>Time</th><th>Goal</th></tr>${Array.from({ length: 12 }, (_, i) => arcadePlan(i)).map((p, i) => `<tr><td>${i + 1}</td><td>${p.rows * p.cols}</td><td>${p.time}s</td><td>${num(p.target)}</td></tr>`).join('')}</table>`),
];

const custom = () => [
  part('Your own rules', '<p>One painting, set up as you like: the board, cut, levels, clock, goal, boss, look-alikes, up to 5 tools and 3 supplies. Nothing is at stake, and nothing is recorded.</p>'),
  part('Good for', '<ul><li>Building a painting with <b>no clock</b> and no goal</li><li>Practising a boss</li><li>Trying tools together</li><li>Setting a friend a challenge</li></ul>'),
  part('How it ends', '<p>With a goal, you win by reaching it before the last level ends. Without one, you win by placing every piece in time. With no clock either, take as long as you like.</p>'),
  part('Sharing', '<p><b>Copy link</b> gives an address that opens the same setup. Fill in a <b>seed</b> and the pieces are cut and dealt the same way too.</p>'),
  part('The daily challenge', '<p>One game a day, the same for everyone: painting, board, cut, tools, supplies and goal all come from the date. Play it as often as you like; your best of the day is kept. Reach the goal and the painting <b>hangs in your gallery</b>, gold with no grey patch, and counts toward your paintbox points as a campaign painting does.</p><p>Reach the goal on several days <b>in a row</b> and the count grows. <b>One missed day a week is forgiven</b>: reach the goal the day after it and the row holds. Miss two days, or a second one within the week, and it starts over. <b>Copy result</b> gives a line to send to a friend.</p>'),
];

const items = () => [
  part('Two kinds', '<p><b>Tools</b> are always on. They work from left to right, so put <b>+</b> before <b>×</b>: drag them in the shop. You can hold 5.</p><p><b>Supplies</b> work once, when you click them or press their number. You can hold 3.</p><p>Get a supply you already hold, bought or as a prize, and it goes a <b>level</b> higher instead of taking room, up to level 3. Its tile turns <b>ultramarine</b> at level 2 and <b>gold</b> at level 3. Used, the whole supply is gone.</p><p>In a campaign the difficulty can change both, and some tools make more room.</p>'),
  part('Eyes', '<p>An <b>Eye</b> lights and <b>numbers</b> pieces and the places they go: the same number, the same place. <b>Colour Eye</b> lights the places whose colours match the piece you hold, and numbers the first few you pick up on each level. <kbd>E</kbd> turns Eyes off and on.</p>'),
  part('The shop', '<p>Two closed shelves are drawn at random. Open one to see up to three items; the other goes away. <b>New shelves</b> draws two others. Selling pays half the price.</p><p>Arcade has no shop: between rounds you pick one of four instead.</p><p>In a campaign the <b>counter</b> is always there: <b>Longer sitting</b> adds 10 seconds to each level of the next painting.</p><p><b>Infrared Camera</b> (a tool, in a campaign only): the canvases you choose from show their paintings. Level 1 shows them in grey, as the underdrawing; level 2 in colour; level 3 in colour, and under each canvas you choose the prize it gives. Playing with a second player, level 3 shows colour only.</p>'),
  ...(Object.keys(SHELVES) as ShelfId[]).map((id) => {
    const s = SHELVES[id], rows = s.ids.map((x) => { const i = id === 'boosters' ? booster(x) : curio(x); return [`<span class="named">${tile(x, 1, false)}${i.name}</span>`, `${fill(i.text, i)} <span class="cost">$${i.price}</span>${id === 'boosters' && fill(i.text, i, 3) !== fill(i.text, i) ? `<br><small>At level 3: ${fill(i.text, i, 3)}</small>` : ''}`] as const; });
    return part(`<span class="named">${shelfIcon(id)}${s.name}</span> <small>${id === 'boosters' ? 'one use' : 'always on'}</small>`, `${id === 'subjects' ? '<p>Faces and trees: not in Arcade.</p>' : ''}${dl(rows)}`);
  }),
];

const controls = () => [
  part('The score', `<p>${say('For your first few games, each placement shows how it was counted. Click the score to see the last one', 'Tap the score to see how the last placement was counted')}: its paint, then each part of the multiplier.</p>`),
  part('Keys', dl([['Drag', 'Move a piece'], ['<kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>…', 'Use a supply'], ['<kbd>E</kbd>', 'Eyes on or off'], ['<kbd>Space</kbd>', 'Sign it (Arcade)'], ['<kbd>Esc</kbd> <kbd>P</kbd>', 'Pause'], ['<kbd>G</kbd>', 'This guide']])),
  part('Controller', `<p>Plug in or pair a controller and press any button. Its signs show on the screen while you use it, and go when you touch the mouse, the screen or the keys.</p>${dl([['Left stick', 'Moves the hand over the table'], ['D-pad', 'Steps the hand one place; what it holds moves a whole place, so it can be put just where it goes'], ['A', 'Picks up the group under the hand, or puts it down'], ['B', 'Puts back what the hand holds'], ['RB, LB', 'The hand goes to the next loose group, or the one before'], ['Y, X', 'Chooses a supply, then uses it'], ['Back', 'Eyes on or off'], ['RT', 'Sign it (Arcade)'], ['Start', 'Pause, and back to the painting']])}<p>On cards, in the shop and in this guide, the D-pad or stick goes from button to button, <b>A</b> presses, and <b>B</b> goes back. In a game for two on one computer, the controller works the cards; the second hand plays with the keys.</p>`),
  part('Buttons', dl([['The menu', `The game opens on the menu. The big button starts or continues the <b>campaign</b>, with the painting on the easel above it. Below are <b>Daily</b>, <b>Arcade</b>, <b>With a friend</b> and <b>Custom</b>. A new player meets them one at a time, With a friend always there, the others opening as you play (${OPENINGS.map((o) => `<b>${o.name}</b>: ${howItOpens(o).toLowerCase()}`).join('; ')}). Until then a way shows how it opens, and once open it is marked <b>New</b> until you try it. Then comes <b>Your progress</b>: the campaign’s ten paintings, your next steps, the paintbox, the gallery, the collections, what opens next and <b>New campaign</b>. Last come <b>Gallery</b>, <b>Looks</b>, <b>Guide</b> and <b>Settings</b>, and <b>News</b> at the top: the patch notes, your log and the credits. Leaving any of them comes back to the menu`], ['Settings', 'Volume for all sound, the music and the effects, each on its own (the music starts off: turn it up to hear it), <b>Less motion</b>: fewer sparks, and no shaking, bouncing or swaying, <b>Picture lessons</b>: a painting’s rules in pictures before it starts, <b>Colour marks</b>: a sign or pattern wherever colour alone tells things apart, <b>Text size</b>: Usual, Large or Largest, for every word outside the canvas, and <b>Graphics</b>: Light draws fewer pixels, smaller pieces and fewer sparks, for slower devices, and Auto turns it on by itself when the game runs slowly, and <b>Cursor</b>: the painted hand, or your computer’s own pointer. Opening the settings during a painting pauses it'], ['Pause', 'Stops the clock and hides the table. When the painting has rules of its own, it shows them in pictures. <b>Settings</b> on it opens the settings'], ['The painting’s name', 'With ⓘ beside it, opens its rules in pictures. On a small screen a long rule ends in …: this shows all of it'], ['Guide', 'Stops the clock and opens here']])),
  part('Gallery and looks', '<p>The <b>gallery</b> hangs every painting whose goal you reached in a campaign. It has a room for each collection: each shows how many of its paintings hang and whether you have won a campaign there, and the whole gallery is the first. Open a hung painting to read its label. The notes of themed campaigns come after the paintings, then your last 20 campaigns: how far each went, where and how it began, its score and the tools it ended with. <b>Save play record</b>, at the bottom, saves those campaigns and your last paintings and rounds as a file, to send to whoever runs a playtest; <b>Copy my log</b>, in <b>News</b> on the menu, copies the same. <b>Looks</b> change the whole scene; each beaten boss hands over the next one.</p>'),
  part('Tutorial', `<p>Three paintings, a few minutes, learned by playing: placing, joining and fitting fast; the bonus pieces; then the shop, and the start of an act with its rule, a clock and a goal. Each step is one short line and a target on the table, done the moment you do it, in any order. Stuck? A hand shows the move, and <b>Show me</b> does it for you. For the 2×2 block, the hand shows each join in turn and four small squares fill as the pieces come together; for a supply, it taps the supply.</p><p>The first time the shop opens, it is shown one part at a time, with the rest dimmed: <b>Next</b> goes on, <b>Skip</b> or Escape ends it, and <b>How the shop works</b> shows it again.</p><p>It plays before your first game. Start it again from this page, opened from the menu, from any of its paintings: it leaves a saved campaign alone.</p><p class="tries">${tryIt(0, 'Painting 1')}${tryIt(1, 'Painting 2')}${tryIt(2, 'Painting 3')}</p>`),
];

const ids = (list: readonly string[]) => `<p class="ids">${list.map((x) => `<code>${x}</code>`).join(' ')}</p>`;
const link = (q: string, what: string) => `<p><a href="${q.replace(/&/g, '&amp;')}">${what}</a><br><code>${q.replace(/&/g, '&amp;')}</code></p>`;
const hacks = (art: readonly Art[]) => [
  part('How it works', '<p>Add these to the end of the address: a <code>?</code> first, then <code>&amp;</code> between them. Anything that can’t be read is ignored.</p><p>A hacked campaign is a real one, so it <b>replaces your saved campaign</b>. Custom never touches it.</p>'),
  part('Try one', [
    link('?auto=campaign&painting=4', 'The first campaign boss, right away'), link('?auto=1&round=9&curios=glue,block,hot', 'Arcade from round 9, with three tools'),
    link('?auto=custom&board=7x10&levels=1&secs=0', '70 pieces, no clock'), link('?auto=custom&board=frame-large&boss=hoarder&secs=90&goal=15000', 'The Hoarder on a large frame'),
    link('?auto=1&boosters=wand,wand,wand', 'Nothing but bonus pieces'), link('?auto=custom&board=tondo-large&cut=wave&secs=0', 'A round canvas cut in waves'), link('?look=night', 'Another look, for this visit'),
  ].join('')),
  part('Any mode', dl([
    ['<code>auto=</code>', 'Skips the title: <code>1</code> for Arcade, <code>campaign</code>, <code>custom</code> or <code>daily</code>'], ['<code>seed=</code>', 'A whole number. The same seed deals the same game'],
    ['<code>curios=</code>', 'To start with, up to 5, with commas'], ['<code>boosters=</code>', 'To start with, up to 3'], ['<code>look=</code>', LOOK_ORDER.map((l) => `<code>${l}</code>`).join(' ')],
  ])),
  part('Campaign and Arcade', dl([['<code>painting=</code>', `Campaign: start at 1 to ${STANDARD.length}`], ['<code>round=</code>', 'Arcade: start at 1 or later'], ['<code>target=</code>', 'The goal'], ['<code>time=</code>', 'Seconds for each round or level']])),
  part('Custom', `<p>Use <code>mode=custom</code> to open the form filled in, or <code>auto=custom</code> to play at once.</p>${dl([['<code>art=</code>', 'A painting. Leave it out for any'], ['<code>board=</code>', 'Rows x columns, such as <code>5x7</code> (3–8 by 3–10), or a shape'], ['<code>levels=</code>', '<code>1</code>, <code>3</code> or <code>outside</code> (border first)'], ['<code>secs=</code>', 'Seconds a level. <code>0</code> for no clock'], ['<code>goal=</code>', 'Points. Leave it out for none'], ['<code>boss=</code>', 'A boss'], ['<code>cut=</code>', CUTS.map((c) => `<code>${c}</code>`).join(' ')], ['<code>alike=</code>', 'Help with look-alikes: <code>0</code> none, <code>1</code> forgiven, <code>2</code> forgiven and outlined']])}`),
  part('Daily', `<p>Use <code>mode=daily</code> to open it, or <code>auto=daily</code> to play at once.</p>${dl([['<code>day=</code>', 'Another day, such as <code>2026-12-25</code>. Only today’s counts']])}`),
  part('Tool names', ids([...new Set(Object.values(SHELVES).filter((s) => s !== SHELVES.boosters).flatMap((s) => s.ids))])),
  part('Supply names', ids(BOOSTERS.map((b) => b.id))),
  part('Boss names', ids(ALL_BOSSES.map((b) => b.id))),
  part('Shape names', ids(BOARDS.filter((b) => !/\d/.test(b)))),
  part('Painting names', ids(art.map((a) => a.id))),
];

/** What each challenge for two asks, in short. */
const CHALLENGE_TEXT: Record<Challenge, string> = {
  halves: 'Each of you has two corners of the canvas. Pieces you place in your own corners pay up to double',
  reach: 'One works the left side, the other the right. No hand crosses the middle line, so leave pieces near it for the other',
  briefs: 'Now and then a side goal with its own short clock. Each one met pays points and 5 seconds',
  relay: 'One sorts the loose pieces into trays beside the canvas, the other places only pieces from the trays',
  warden: 'A magpie takes a loose piece every few seconds; a flock crosses the table a moment before. The Warden pins up to 3 groups out of its reach, and places none',
  sweep: 'Part way through each level a varnish line crosses the canvas. Empty places it passes go grey for good',
  eyes: 'Only the Eyes see the painting, and point with a lamp. The Hands move the pieces. On two devices only',
};
const duo = () => [
  part('Playing together', '<p><b>A friend joins</b> your own campaign: with <b>With a friend</b> on the menu, from the doors or the shop between paintings, or with <b>A friend joins next</b> on the pause card. Two players paint one painting together, on <b>one computer</b>, one with the mouse and the other with the keys, or on <b>two devices</b>, yours and your friend’s, with a code. Together you have one goal for the pair, and the shop has one purse.</p><p>Each act draws a <b>challenge</b>, a rule for the pair, and ends with a boss: the same challenge made harder. On one computer a painting may ask two challenges at once. Once you choose a painting with a rule met for the first time, picture lessons show how it goes; on two devices both of you read them before it starts. <b>Swap parts</b> is on the doors and on the lesson.</p><p>Either of you can stop between paintings: <b>Play on alone</b>, and your campaign goes on as before. If your friend leaves in the middle of a painting, it starts again with the goal for one. The campaign stays saved on your device. Your friend’s device keeps what was played there: the paintings hang in its gallery. A campaign that ends while two play is listed among past campaigns and counts for its collection, but not on the ladder. A campaign for two saved before version 0.101 can be finished once, then it is let go.</p>'),
  part('Two devices', '<p>The host opens a game and gets a <b>code</b> of four letters; the guest types it, or opens the link or QR code. The two devices talk to each other directly.</p><p>If the connection drops, or the guest’s page is closed, the host’s game <b>pauses</b> and shows the code again. The guest joins again by itself for a minute, or with the code later, and the game goes on just where it was: the same pieces, clock and score. If the host’s device can’t be reached, the campaign is kept there, saved, to go on another time.</p><p>Leave from the pause card or the shop and the other player is told you left.</p>'),
  part('Challenges', dl((Object.keys(CHALLENGES) as Challenge[]).map((c) => { const b = bossOf(CHALLENGES[c].boss); return [CHALLENGES[c].name, `${CHALLENGE_TEXT[c]}.${b ? ` Its boss, <b>${b.name}</b>: ${b.text}.` : ''}`]; }))),
  part('Sort and fit', `<p>One player <b>sorts</b>: takes loose pieces from the pile on one side of the canvas and files each in a <b>tray</b> on the other side. The other <b>fits</b>: places only pieces from the trays, and can’t take from the pile. The sorter places none.</p><p>Each level has two or three trays, and says how to sort: by <b>part of the painting</b> (${(['sky', 'water', 'greenery', 'figures', 'rest'] as const).map((k) => TRAY_NAMES[k]).join(', ')}), <b>${TRAY_NAMES.edges}</b> and <b>${TRAY_NAMES.middle}</b>, or by <b>place</b> (${TRAY_NAMES.left} and ${TRAY_NAMES.right}, or ${TRAY_NAMES.top} and ${TRAY_NAMES.bottom}). A group goes where most of its pieces belong; a place on the line between two trays belongs to both.</p><p>A piece in the wrong tray goes back to the pile and rests ${REST_SECONDS} second before the sorter can take it again. A tray holds a few single pieces or one group; a full one takes no more. Placing a piece within 2 seconds of its filing adds flow. At the boss, <b>Sorted by Place</b>, the trays are the thirds of the canvas, and a wrong tray costs ${WRONG_SECONDS} seconds.</p>`),
];

export type Page = 'basics' | 'campaign' | 'arcade' | 'custom' | 'duo' | 'items' | 'controls' | 'hacks';
const PAGES: [Page, string][] = [['basics', 'Basics'], ['campaign', 'Campaign'], ['arcade', 'Arcade'], ['custom', 'Custom'], ['duo', 'Two players'], ['items', 'Tools & supplies'], ['controls', 'Controls'], ['hacks', 'Hacks']];
/** A drawn ✕ for a round close button. */
export const CROSS = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
/** The guide as a book: its name over it, a round close in the corner, a ribbon for each page, and a way on to the next page at the foot of each. */
export function guideHtml(art: readonly Art[]): string {
  const body: Record<Page, () => string[]> = { basics, campaign, arcade, custom, duo, items, controls, hacks: () => hacks(art) };
  const name = (s: string) => s.replace('&', '&amp;');
  return `<header><h2>Guide</h2><span>Rules as of ${SNAPSHOT}</span><button class="shut" data-close autofocus aria-label="Close" aria-keyshortcuts="G" title="Close (G)">${CROSS}</button></header>
<nav role="tablist" aria-label="Guide pages">${PAGES.map(([p, n]) => `<button role="tab" data-page="${p}" id="tab-${p}" aria-controls="page-${p}">${name(n)}</button>`).join('')}</nav>
${PAGES.map(([p, n], i) => { const next = PAGES[i + 1]; return `<div class="page" role="tabpanel" id="page-${p}" aria-labelledby="tab-${p}" hidden><h3 class="page-name">${name(n)}</h3>${p === 'basics' ? picturesHtml() : ''}<div class="cols">${body[p]().join('\n')}</div>${next ? `<p class="next-row"><button class="next" data-next="${next[0]}">Next: ${name(next[1])} ›</button></p>` : ''}</div>`; }).join('\n')}`;
}
/** Makes the guide's own parts work: the way on to the next page, and the pictures. */
export function bindGuide(guide: HTMLElement): void {
  guide.addEventListener('click', (e) => {
    const next = (e.target as HTMLElement).closest<HTMLElement>('[data-next]')?.dataset.next as Page | undefined;
    if (!next) return;
    turnTo(guide, next);
    guide.querySelector<HTMLElement>(`#tab-${next}`)?.focus();
  });
  paintPictures(guide);
}
export function turnTo(guide: HTMLElement, page: Page): void {
  for (const b of guide.querySelectorAll<HTMLElement>('[data-page]')) b.setAttribute('aria-selected', String(b.dataset.page === page));
  for (const d of guide.querySelectorAll<HTMLElement>('[role=tabpanel]')) { d.hidden = d.id !== `page-${page}`; d.scrollTop = 0; }
  guide.scrollTop = 0;
}

// What changed in each version: one patch for each published change, newest first.
export interface Patch { version: string; date: string; title: string; notes: string[] }

export const PATCHES: Patch[] = [
  {
    version: 'v0.112', date: '17 December 2026', title: 'Seals',
    notes: [
      'Win a campaign in a collection and its seal is yours. On the setup, under How you begin, choose one seal, or none: it lends that collection’s way to a campaign in another collection, lighter, with its numbers halved. One piece in hand, one supply or one bonus piece cannot be halved, so it stays whole. The seal of Waters, for one: the flow takes 0.6 seconds longer to dry, but clocks are 5% shorter.',
      'Each seal gives a little and takes a little, like the ways themselves: a choice of how to play, not more strength.',
      'The seal is named as the campaign begins and on the pause card, and every painting you hang while it lends its way carries it. Open one in the gallery to see it.',
      'Collections you have won before this version give their seals already.',
      'Fixed: a preset opened by its deed was forgotten on the setup the next time.',
    ],
  },
  {
    version: 'v0.111', date: '17 December 2026', title: 'New canvases on the doors',
    notes: [
      'Three new kinds of canvas can be behind a door. The Study: a row and a column fewer, on shorter clocks, with $5 for its prize. The Master copy: no supplies and no helps, with one of two tools you do not have for its prize. The Underpainting: 3 pieces painted in for you as each level starts.',
      'Each opens by choice at a campaign’s end, like the collections and schools. Played before? Everything else is open already: the three new canvases are what you choose among now.',
      'Once open, one of the doors is now and then one of them, from the second painting on, for one player and never on a boss. The others are plain canvases, as before.',
      'Each kind brings its lesson in pictures the first time you choose it, and keeps it on the pause card. On a Master copy your supplies are greyed out and wait for the next painting.',
    ],
  },
  {
    version: 'v0.110', date: '17 December 2026', title: 'Painters open by what you do',
    notes: [
      'Every preset but the Apprentice now opens one of two ways: its tools kept in your paintbox, as before, or a deed in the way it plays. The Mosaicist: place a group of 6 joined pieces. The Miniaturist: hang 3 paintings with no mistakes. The Watercolourist: finish a level with 30 seconds left. The Restorer: hang 5 paintings. The Framer: hang 5 paintings in gold. The Copyist: hang a painting at Step 3. The Action Painter: beat 5 bosses.',
      'A closed preset says both ways, and how far you are, on the setup and in your paintbox. Your progress names the preset you are nearest, and the nearer of its two ways.',
      'A preset a deed opens is told on the next card of a campaign, one a card, or marked New on the setup if you get there first.',
      'Groups and time left count in every way to play except the tutorial; with a friend, only your own groups. Paintings hung, in gold and bosses beaten before this version count already.',
    ],
  },
  {
    version: 'v0.109', date: '17 December 2026', title: 'Choose what opens next',
    notes: [
      'Every campaign you end, won or lost, now offers three things still closed: choose one to open, or two after a win. Each is a collection, with its own way of playing, or a school of tools for the campaign’s shop.',
      'A new player begins with the whole gallery, Waters and Gold, and four schools in the campaign’s shop: Mosaic, Pointillism, Alla prima and Studio. The other collections say how they open, and open one choice at a time.',
      'A choice you leave waits on Your progress. Arcade, the daily and Custom still have every tool.',
      'Played before? Everything stays open, as it was; a collection you have played stays open too.',
      'Presets still closed now say how they open ("Opens: keep … in your paintbox"), and which school must open first. On a small phone, Your progress fits without a scroll.',
    ],
  },
  {
    version: 'v0.108', date: '17 December 2026', title: 'Each collection plays its own way',
    notes: [
      'Every collection now plays a little differently: a small give and a small take, from what its paintings are known for. Van Gogh’s thick paint pays bonus pieces more, Monet’s open air lets the flow last longer, the Old Masters’ slow glazes give longer clocks but fewer pieces in hand, Hokusai’s prints make the shop cheaper, and so on for all fifteen.',
      'The way shows on each collection when you choose the paintings (in full on the one you chose), in the banner as the campaign begins, and on the pause card: click the painting’s name at the top to read it again. With a friend too. The guide lists them all under Each collection’s way.',
      'A campaign begun before this version goes on the usual way.',
      'On a phone held sideways, the pause card and the rules in pictures now fit the screen.',
      'The whole gallery plays the usual way. The Exhibition plays each act the way of its collection.',
      'The ways were tried in hundreds of campaigns played by the game itself, so none makes a campaign much easier or harder than the whole gallery.',
    ],
  },
  {
    version: 'v0.107', date: '17 December 2026', title: 'One thing at a time',
    notes: [
      'A new player meets the ways to play one at a time. The daily opens with your first painting hung, Arcade with your first boss beaten or two campaigns ended, and Custom with a campaign won or three ended. With a friend is there from the start.',
      'Until it opens, a way on the menu says how. When it opens, the card that opened it tells you, and the menu marks it New until you try it.',
      'Your progress has a Next to open list: each way still closed, every way it opens, and how far you are.',
      'Played before? Everything stays open, as it was.',
      'This is the first step of a new progression on the puzzle itself: next, each collection plays its own way.',
    ],
  },
  {
    version: 'v0.106', date: '17 December 2026', title: 'Back to the puzzle',
    notes: [
      'The museum is put away for now, with Restoration, the letters and the gallery talk, so the game is all about the puzzle and its campaign. What you earned there stays yours: paintbox points from answered letters still count.',
      'The menu keeps its look. Under the campaign are Daily, Arcade, With a friend and Custom; then Your progress, with the campaign’s route, the paintbox, the gallery, the collections and the ladder; then Gallery, Looks, the guide and the settings, and News at the top.',
      'Opening the settings during a painting pauses it, and the pause card has a Settings button of its own.',
      'Settings has a Cursor choice: the painted hand, or your computer’s usual pointer.',
      'On a phone, Paintbox, Gallery and Collections on Your progress are full buttons, easy to tap.',
      'The music starts off. Turn it up in Settings to hear a recording for each painting.',
      'The game is smaller to load, and smoother: the first piece you place catches less, and the menu’s sky is painted once instead of on every visit.',
    ],
  },
  {
    version: 'v0.105', date: '16 December 2026', title: 'The bars above the table, in order',
    notes: [
      'On a phone, the score and the goal share one line, with the stroke and the level dots under them, so the dots never sit on GOAL however high the score climbs.',
      'The painting’s name keeps to its plate, with its level under it; a tap on the plate (ⓘ) still opens the whole note.',
      'The purse shows its dollar sign once, and keeps within its circle at the largest text.',
      'The palette’s two swatches and the flow keep within their cards at the largest text, and on a phone on its side the opening words sit under the score, not over it.',
    ],
  },
  {
    version: 'v0.104', date: '16 December 2026', title: 'The sign sways alone',
    notes: [
      'When the doors can open, only the Open/Closed sign sways on its cord: the words under it stay still, so they never swing into the words beside them.',
    ],
  },
  {
    version: 'v0.103', date: '16 December 2026', title: 'Every word can be read',
    notes: [
      'On a phone, the words under the things in a room never cover each other, a thing, the title or the stairs, and never run off the screen. Where there is no room for one, it is left out rather than squeezed in.',
      'The rooms are shorter on a phone, so there is no bare wall over the things. The things on the entrance hall’s wall hang in one row up high, the chandelier hangs by the front door, the studio has a taller window and studies pinned over the workbench, and the lecture corner has three tall windows.',
      'A room always sits between the title and the stairs, so the stairs at the bottom never cover it.',
      'The name plaques under each storey are plain cards in the look’s own colours instead of shiny gold, and inside a room they step aside: the title at the top names it. A collection room’s plaque is a plain card in a walnut frame.',
      'The menu fits the screen on every phone at every text size: at the largest text the bottom row (Collections, Letters, the guide and the settings) no longer drops off a tall phone, and the names stay whole on a small one.',
    ],
  },
  {
    version: 'v0.102', date: '16 December 2026', title: 'A menu again',
    notes: [
      'The game opens on a menu: the campaign first and biggest, with the painting on the easel half painted above it, then Daily, Restoration, Arcade and With a friend, then your museum, Collections, Letters, the guide and the settings. It fits the screen on a phone, a phone on its side and a computer.',
      'Your museum opens in the entrance hall. The stairs at the bottom go a storey up or down, each named; Menu, the front door or Escape go back to the menu.',
      'The bell by the door is now a sign: Closed, until you turn it to Open for an opening hour.',
      'The doors and the stairs have walnut frames instead of pale stone.',
      'Buttons are plain rounded rectangles everywhere, with words that say what they do.',
      '"How it works, in pictures" opens as a card that fits the screen, one lesson at a time, instead of making the page scroll. Anything that still has to scroll has the same thin bar.',
      'The hand cursor is about the size of a usual cursor, and simpler: flat colour and a clean outline.',
      'Visitors are drawn sharper up close.',
      'Smoother on slower computers: the play table stops drawing while the museum covers it, a controller is only looked for once one is plugged in, and empty storeys are not drawn again each frame.',
    ],
  },
  {
    version: 'v0.101', date: '13 December 2026', title: 'The house fills up',
    notes: [
      'Furnish, in the cellar, the entrance hall, the studio, the great hall and the lecture corner: buy decor with the donation box, a rug, a bust, a palm, a stove, a globe and more, and it stands in the room.',
      'Do a room up to level 2 and level 3: wallpaper and wall lights, then a gilt cornice and rail; the cellar gets lime-wash, then a brick floor and lanterns. Each level brings one more visitor to every opening hour.',
      'A third room to build, the attic under the roof, for 30 from the box. Henry’s crate stands in it.',
      'Agnes Hale’s letters go on, in four chapters: a critic comes to the opening hours and gives the museum stars, Henry’s crate is opened and his last painting restored, and at the end Agnes comes to see it herself.',
      'The tally after an opening hour shows the critic’s stars and the next one to earn; the mailbox shows each chapter.',
      'Restoration has a last step, Varnish the painting: lay a fresh coat in long strokes under a raking light, and watch the shine run across it. Paintings restored before keep their plan.',
      'A friend joins your campaign: from the front door, the doors, the shop or the pause card, a second player joins the campaign you are playing, on this computer or another device, and either can leave between paintings while the campaign goes on alone. Old campaigns for two can be finished one last time.',
      'At the largest text size: the score and goal fit on a phone, the Custom choices are no longer clipped, the side column fits beside a long boss name, and Settings scroll when they run long. The result card no longer spills over the edge on a phone.',
      'On the doors for two, the challenge is in dark words again, and on a small phone the two canvases fit side by side.',
    ],
  },
  {
    version: 'v0.100', date: '13 December 2026', title: 'Smoother on small screens',
    notes: [
      'On short windows the column beside the table tightens, so the reference painting stays large.',
      'The softened table behind the puzzle is painted once instead of every frame: smoother play, above all in Safari, and no blocky edges.',
    ],
  },
  {
    version: 'v0.99', date: '13 December 2026', title: 'A new finish',
    notes: [
      'The canvases you choose from in a campaign are covered now: you see their shape, cut, levels, goal and prize, but not the painting.',
      'New tool, the Infrared Camera ($4, campaign only): at level 1 the covered canvases show their paintings in grey, as the underdrawing; at level 2 in colour; at level 3 in colour, and you choose the prize each canvas gives. With a second player, level 3 shows colour only.',
      'Lift the cloths is gone from the service shelf; the Infrared Camera takes its place.',
      'A new look for the whole game: new type, cream cards with soft shadows, the palette and multiplier as paint swatches, a round clock, a gold bar for briefs, and a softened, darker table behind the puzzle.',
      'Choosing a canvas: one header holds the painting, the route, your coins and the boss, and the two canvases are large below it, over a dimmed museum.',
      'After a painting, it hangs on the left and a small card on the right gives the score and the prize.',
      'The guide is a sketchbook, with ribbon tabs for its sections.',
    ],
  },
  {
    version: 'v0.98', date: '13 December 2026', title: 'The museum is the start',
    notes: [
      'The game now opens in your museum. There is no main menu any more: every way to play is something in the museum to tap.',
      'In the studio: the easel starts or continues the campaign, the route board beside it shows its ten paintings, your next steps and the paintbox, the sketching stand is Arcade, the workbench is Custom and the stool is the tutorial.',
      'In the entrance hall: the front door is for two players, the coat stand holds your looks, the notices are the patch notes, your log and the credits, the calendar is the daily challenge, and the catalogue desk opens the gallery.',
      'Guide and Settings are in the top corner. Every Main menu button is now Museum, and leads back there.',
      'Tapping a thing from the whole building uses it straight away.',
      'The museum has a camera instead of scroll bars: drag to look around, and let go over the next room to go into it. Spread two fingers, scroll up or pinch on a trackpad to go into the room under them; pinch or scroll down to step back out. The rooms no longer show scroll bars of their own.',
    ],
  },
  {
    version: 'v0.97', date: '13 December 2026', title: 'The building, small',
    notes: [
      'The museum is now a building seen from the side, like a doll\'s house, and you move through it by tapping: tap a room to go in, tap what is inside to use it, and Whole building or Escape steps back out. There is no curator to walk any more.',
      'A new museum starts small: an entrance hall and a restoration studio. The three paintings you hung last are in the entrance hall.',
      'A collection\'s room is built once you win its campaign. The new collections board in the entrance hall shows how far each collection has come.',
      'Visitors\' donations now build the museum. The sheet over the scaffolding says what the next room takes: the great hall comes first, then the lecture corner upstairs.',
      'Museums from before keep their great hall and lecture corner if they were already in use.',
      'On a slow phone the opening hour keeps its pace, and Restoration runs faster from the museum.',
    ],
  },
  {
    version: 'v0.96', date: '12 December 2026', title: 'Two players count like one',
    notes: [
      'Playing with a second player now moves your museum on just as playing alone does: the pieces placed ready restoration steps, and a campaign for two can bring a letter in the mail and opens the museum\'s doors.',
      'On two devices, each device counts for its own museum.',
      'This is the first step toward a friend joining your own campaign, instead of a separate campaign for two.',
    ],
  },
  {
    version: 'v0.95', date: '12 December 2026', title: 'Setting and tacking',
    notes: [
      'Two new restoration treatments join the pool, done before cleaning, as a restorer would.',
      'Set the lifting paint: flakes of paint lift and fall slowly, like breathing, each at its own pace. Press the warm spatula on each while it lies flat. A press while it is lifted crumples it a little.',
      'Tack the canvas: a loose canvas goes back on its stretcher. Tap on the beat to drive each tack in straight, on opposite sides in turn, and watch the ripples flatten. Off-beat tacks go in crooked, and each gets one more tap at the end. "Slower" eases the beat.',
      'A third of paintings need only cleaning and finding the details; the rest need one more treatment: setting, tacking or retouching. Paintings already begun keep the treatments they had.',
    ],
  },
  {
    version: 'v0.94', date: '12 December 2026', title: 'Retouch the losses',
    notes: [
      'A new restoration treatment: Retouch the losses. Where paint has fallen away, the white ground shows through. Mix drops of real pigments, such as yellow ochre, vermilion or ultramarine, until the colour matches the paint around the loss, then dab it on.',
      'Paints mix as paint does, not as light: blue and yellow make green, and a strong colour takes over in a drop or two. A meter shows how near the mix is, and a word says what it most needs.',
      'A match the eye cannot find lets the painting show through again. The reward card counts how many of the four losses were matched invisibly.',
      'Each painting now needs its own treatments. Tap a painting at the studio table to read its condition report: what it needs, in order, with the done ones ticked.',
      'Most paintings now need retouching as well as cleaning and finding the details. Paintings you had already begun keep their two steps, and restored ones stay restored.',
    ],
  },
  {
    version: 'v0.93', date: '12 December 2026', title: 'The gallery talk',
    notes: [
      'Upstairs, past the landing, the museum has a lecture corner with a lectern and benches.',
      'Give a gallery talk there: a plucked tune plays as you talk about your painting with the most details found. Notes fall down two lanes. Press each lane as its note reaches the line, and hold the long ones. Every phrase played well shows a detail of the painting.',
      'During the opening hour, the visitors inside sit down to listen, once an hour. Keep them interested and they leave more in the donation box. A long run of good notes draws in passers-by, and too many misses send a listener wandering off.',
      'Any other time it is a rehearsal to empty benches. The talk livens up as more of your paintings have their details found.',
      '"One lane" puts every note in one lane, "Slower" eases the tempo, and "Check the timing" allows for speakers or headphones that lag. Keys, a controller\'s shoulder buttons or taps on either half of a phone screen all play.',
    ],
  },
  {
    version: 'v0.92', date: '12 December 2026', title: 'The opening hour',
    notes: [
      'After each campaign, ring the bell by the museum\'s front door to open the doors for a couple of minutes. Visitors walk in, stroll the rooms on both floors, stop at the paintings and leave a little in the donation box on their way out.',
      'More visitors come to a fuller museum, and one more for each gold cord on the great hall\'s wall.',
      'Some come looking for something, shown in a bubble over their head: a painter, a century or a collection. Walk up while they stand at a painting and show them the way. A question mark means a question: say who painted the painting in front of them.',
      'Children run ahead and bump the low frames crooked. Straighten them before the hour is out.',
      'Close the doors to end the hour early. A tally shows who came and what they gave, and the doors open again after your next campaign.',
    ],
  },
  {
    version: 'v0.91', date: '10 December 2026', title: 'The great hall',
    notes: [
      'Past the studio, the museum has a great hall with a salon wall: three rows of places to hang any painting you have won, in whatever order you like.',
      'The top row is reached from the scaffolding. Climb the ladder, or jump: the up arrow, W or a controller\'s B button. Drop down with the down arrow or S. On a phone, tap a high place and the curator climbs up by themselves.',
      'Paintings side by side in a row that share a painter, a collection or a century are joined by a gold cord. The choices that would make one are marked when you pick a painting.',
      'Change a painting or take it down whenever you like. The wall is kept between visits.',
    ],
  },
  {
    version: 'v0.90', date: '10 December 2026', title: 'Letters from the patron',
    notes: [
      'A mailbox stands by the museum\'s front door. Agnes Hale, whose late husband dreamed up the museum, writes to you there: the first letter is waiting the first time you come, and another comes after each campaign, with at most two waiting.',
      'Tap the wax seal to open a letter. Each asks for one thing, such as a restoration step or a painting in gold. Once it is done, answer it for one more paintbox point.',
      'The mailbox\'s red flag is up while a letter is sealed, and the menu\'s Museum button says when one is waiting.',
      'After a campaign, won or lost, Back to the museum goes straight there.',
      'On a slow device the curator now keeps pace, and long walks across the museum are quicker.',
    ],
  },
  {
    version: 'v0.89', date: '10 December 2026', title: 'Every collection, a room',
    notes: [
      'Each collection now has its own room in the museum, opened once one of its paintings hangs. Its paintings hang in two rows, with an empty place for each one you have not won yet.',
      'Painters are on the ground floor. Styles, subjects and colours are upstairs: take the stairs in the entrance hall (E, Enter, the up and down arrows, or a tap).',
      'Tap the room\'s name at the top to walk to any room, even on the other floor. A long walk turns into a run, and holding a key runs too.',
      'Each room has a plaque by its door that tells its collection. It turns brass once you win that collection, and then holds its three notes.',
      'The catalogue desk in the entrance hall opens the gallery card.',
      'The old museum on trial, with its tickets and help for campaigns, is gone.',
    ],
  },
  {
    version: 'v0.88', date: '10 December 2026', title: 'The museum opens',
    notes: [
      'A Museum button on the menu opens your museum: walk through the entrance hall, the restoration studio and your collection, every hung painting on its wall.',
      'Tap where you want to go, use the arrow keys or A and D (hold to keep walking), or a controller. E, Enter or a tap uses what you stand beside.',
      'Restoration now happens at the studio table. The table glows when a step is ready, and you come back to the studio when you are done.',
      'Stand beside a painting to read its label.',
    ],
  },
  {
    version: 'v0.87', date: '10 December 2026', title: 'A scalpel and a signature',
    notes: [
      'Old varnish no longer covers a painting evenly. Each painting has its own: smoke in a band across the top, patches, dirt around the edges, or a heavy corner. There is less to rub, and the rest melts away a little sooner.',
      'A scalpel joins the swab. Tap a dark crust with it a few times and it cracks off in one chip; the swab hardly moves crusts now.',
      'A long, steady stroke with the swab glows and lifts faster, and the hiss rises with it. A stop ends it.',
      'The painter\'s signature is hidden under the thickest varnish, and shines when you uncover it. Used cotton piles up beside the painting.',
      'On a keyboard, Space taps with the scalpel and T changes the tool.',
    ],
  },
  {
    version: 'v0.86', date: '10 December 2026', title: 'A loupe for the details',
    notes: [
      'Find the details now has a brass loupe that magnifies the painting under it. Its rim warms as it nears the place a close-up came from and turns gold over it, with a soft note that rises as you get closer.',
      'On a phone, hold your finger down: the loupe sits just above it so your finger does not hide the paint. Lift it where the rim is gold.',
      'A found detail gets a brass pin and a gold thread around it. Finding the next one quickly builds a streak, and the last close-up is a closer look.',
      'The finished step shows a catalogue card with the three details, numbered.',
    ],
  },
  {
    version: 'v0.85', date: '10 December 2026', title: 'Restoration in two steps',
    notes: [
      'Mend the canvas is gone: setting torn pieces back was too much like a painting, only smaller. A painting is now restored after Clean the varnish and Find the details.',
      'A painting that had two or three steps done is now restored, with its second fact and museum on the label.',
      'This is the first step toward a museum to walk through between campaigns, with a restoration table, letters from a patron and visitors. It comes in small updates.',
    ],
  },
  {
    version: 'v0.84', date: '9 December 2026', title: 'A steadier varnish line',
    notes: [
      'The varnish line is drawn once and then slides across the canvas, instead of being drawn again every frame. It looks the same; a phone does a little less work while it crosses.',
    ],
  },
  {
    version: 'v0.83', date: '9 December 2026', title: 'Lighter labels',
    notes: [
      'The labels on the table, the score by the piece you hold, the paint a join adds and the numbers in Paint by Numbers, are written from one shared set of letters. The score by a held piece changes a few times a second, and now costs a phone far less each time.',
    ],
  },
  {
    version: 'v0.82', date: '9 December 2026', title: 'Lighter splashes',
    notes: [
      'Paint splashes are drawn all together in one go, so a burst of colour costs a phone less time each frame. They look the same.',
    ],
  },
  {
    version: 'v0.81', date: '9 December 2026', title: 'Checks for slow machines',
    notes: [
      'Behind the scenes: the browser checks now allow for the machines that run them, which have no graphics card. Nothing changes at the table.',
    ],
  },
  {
    version: 'v0.80', date: '7 December 2026', title: 'The visitors leave',
    notes: [
      'The Monet Family is no longer a boss, and visitors no longer stand before the canvas. Its lesson is gone too.',
      'A campaign under way that was to meet The Monet Family meets The Musicians in its place. Acts and daily challenges that drew it draw another boss.',
    ],
  },
  {
    version: 'v0.79', date: '7 December 2026', title: 'Restoration',
    notes: [
      'The Research computer is gone. In its place is Restoration: every 40 pieces you place in a campaign, Arcade, Custom or the Daily readies a step of work on a painting in your gallery, up to 3 waiting.',
      'Clean the varnish: rub old varnish off with a swab. It lifts as you rub, crusts crack off in flakes, and the last of it melts away in a shine. Or let the swab work by itself.',
      'Find the details: tap where the magnifier’s close-up is on the painting. Mend the canvas: set the torn pieces back, with the same snap as the table.',
      'A restored painting hangs clean in the gallery, keeps its details on its label, and tells its second fact and its museum, even in a patched frame. Open Restoration from the menu, the pause card or the campaign shop; a small meter beside the table shows the next step coming.',
      'The guide has a part on Restoration.',
    ],
  },
  {
    version: 'v0.78', date: '7 December 2026', title: 'Published straight away',
    notes: [
      'An update is published as soon as it builds and its quick checks pass. The browser checks still run, and anything they find is fixed afterwards.',
    ],
  },
  {
    version: 'v0.77', date: '7 December 2026', title: 'Updates go live sooner',
    notes: [
      'The checks each update must pass before it is published now run on four machines at once in Edge, beside Safari, so a new version reaches the game sooner.',
    ],
  },
  {
    version: 'v0.76', date: '7 December 2026', title: 'Quicker Arcade',
    notes: [
      'Arcade is one painting a round. Reach the goal and the round is won: finish the painting for its bonus, or Sign it to go on at once. Run out of time, or finish the painting short of the goal, and the run is over.',
      'The shop is gone from Arcade. Between rounds you pick one of four, drawn from every tool and supply; picking one you already have takes it a level higher. One click or a key from 1 to 4, and the next round starts.',
      'No bosses and no coins in Arcade, and no last round. Every round asks for more points, and every second round the painting has more pieces, from 12 up to 70.',
      'The card before a run, the Arcade button and the guide tell the new rules. Campaigns, the daily painting and Custom are as before.',
    ],
  },
  {
    version: 'v0.75', date: '7 December 2026', title: 'How Arcade works',
    notes: [
      'Before an Arcade run, a card tells how it goes: one clock and one goal a round, another painting dealt when one is finished short of the goal, Sign it once the goal is reached, the shop, the bosses, and that one missed goal ends the run.',
      'Tick Go straight to the first round next time to skip it. The Arcade page of the guide keeps the same rules.',
    ],
  },
  {
    version: 'v0.74', date: '6 December 2026', title: 'London Fog over the canvas',
    notes: [
      'London Fog, Blind Orion and The Mountain are now one boss: London Fog, the second boss of a campaign. Their paintings, Blind Orion Searching for the Rising Sun and Mont Sainte-Victoire, still come up as paintings.',
      'At London Fog, fog drifts over the grey picture on the canvas every 6 seconds and clears again. The paintings before it practise the same, with the fog up to 16 seconds apart at first, then more often as the boss nears.',
      'Each painting, the reference is either lost in fog or broken into blocks of colour. Other bosses whose reference is misty keep the mist on the reference only.',
      'A campaign under way that was to meet Blind Orion or The Mountain meets London Fog instead. With two fewer bosses, the bosses drawn for a seed and for the daily challenge can change.',
    ],
  },
  {
    version: 'v0.73', date: '6 December 2026', title: 'Clearer steps in the tutorial',
    notes: [
      'Earn a Splash now says to join the four pieces before placing them. The hand shows each join in turn, and four small squares fill as the block comes together. Placing one of them alone first gets a word about it.',
      'On Use a supply, the hand comes down and taps the supply.',
      'The first time the shop opens, it is shown one part at a time, with the rest dimmed. Next goes on, Skip ends it, and How the shop works shows it again.',
    ],
  },
  {
    version: 'v0.72', date: '6 December 2026', title: 'Lessons after the choice, for two',
    notes: [
      'Two players now choose a painting first; a new rule is shown in pictures after the choice, just before the painting starts. On two devices, the painting starts once both of you have read it.',
      'Swap parts is on the lesson card too, so you can see who does what and change it.',
      'If the other device drops while the lesson is open, it comes back to the lesson, and a lesson already read stays read.',
    ],
  },
  {
    version: 'v0.71', date: '6 December 2026', title: 'Lessons after the choice',
    notes: [
      'In a campaign, the picture lessons now come once you have chosen a painting, just before it starts, instead of before the choice. The doors still keep the rules, folded, under How it works, in pictures.',
      'A campaign left on a lesson card comes back to it.',
    ],
  },
  {
    version: 'v0.70', date: '6 December 2026', title: 'Learning by playing, and Light graphics',
    notes: [
      'The tutorial is learned by doing. Each step is one short line and a target on the table, and it is done the moment you do it, in any order. No step waits for a button: the step that only asked you to read how a placement scores is gone, and the score card shows it as you place.',
      'The tutorial never stops moving on. Finishing the painting early, doing steps out of order, or holding no supply no longer leaves it stuck, and the table always offers what the step needs.',
      'The coach only speaks of the yellow outline when one is drawn. After a slip, a short word sits under the step’s line and goes once you play well.',
      'A hand shows the move the first time, after a slip, and after about 20 seconds without a move. Show me is still there, and does the move for you.',
      'When a crow takes a piece in the third painting, the coach says joined pieces are safe.',
      'In the guide, opened from the main menu, Try it plays a painting of the tutorial again.',
      'While the game opens, four pieces of a small painting come together on the screen, where an empty bar used to sit. If the game cannot start in your browser, that screen now says so.',
      'Settings has Graphics: Auto, Full or Light. Light is for slower devices: it draws fewer pixels, makes the pieces from smaller pictures and shows fewer sparks, and the painting plays exactly the same. Auto starts Full and turns Light on if the game runs slowly, with a tip to say so. Smooth edges change after a reload.',
      'Each painting now notes how smoothly it ran and how long its board took to make, in the log you can copy from the main menu.',
    ],
  },
  {
    version: 'v0.69', date: '6 December 2026', title: 'No words cut off',
    notes: [
      'On a phone held sideways, a long boss rule over the table now ends in an ellipsis, so Pause stays on screen. Tap the rule to read all of it.',
      'Every boss, every page of the guide, Arcade, the daily challenge and the cards for two players were checked at the largest text, on phones and on a computer: no other words were cut off.',
      'A tip no longer stays on screen over the pause card or the card that waits for the other player.',
    ],
  },
  {
    version: 'v0.68', date: '6 December 2026', title: 'A play record',
    notes: [
      'Save play record, at the bottom of the gallery: a file of your past campaigns, your last 200 campaign paintings and your last Arcade rounds, with the version, your ladder step and how much of the gallery hangs. Send it to whoever runs a playtest.',
      'Copy my log on the main menu copies the same record.',
    ],
  },
  {
    version: 'v0.67', date: '6 December 2026', title: 'Two devices: back after a drop',
    notes: [
      'When the connection between two devices drops, or the guest’s page is closed, the game is no longer over. The host’s painting pauses and shows the code; the guest joins again by itself, or with the code, and both go on just where they were: the same pieces, clock, flow and score.',
      'It works at the doors and in the shop too. If the host can’t be reached for a minute, the guest is told the campaign is kept, saved, on the host’s device.',
      'Leaving on purpose still tells the other player at once.',
      'The guide’s Two players page has a part on two devices.',
    ],
  },
  {
    version: 'v0.66', date: '6 December 2026', title: 'A controller',
    notes: [
      'A whole campaign can be played with a controller. The left stick moves a hand over the table and the D-pad steps it one place at a time; what it holds moves a whole place, so it can be put just where it goes.',
      'A picks up and puts down, B puts back, RB and LB go to the next loose group, Y chooses a supply and X uses it, Back turns the Eyes on or off, and Start pauses.',
      'On cards, in the shop and in the guide, the D-pad goes from button to button, A presses and B goes back.',
      'The controller’s signs show only while it is being used. The guide has a part on it.',
    ],
  },
  {
    version: 'v0.65', date: '6 December 2026', title: 'Colour marks and larger text',
    notes: [
      'Colour marks, in Settings: wherever colour alone tells things apart, a sign or pattern too. The places an Eye lights carry its sign; a fake still in play is striped; the second player’s side is outlined in dashes.',
      'Text size, in Settings: Usual, Large or Largest, for every word outside the canvas.',
      'On a phone, a long boss name and rule at the top of the screen now end in “…” rather than being cut through; ⓘ shows the whole rule.',
      'The pause card and the guide no longer say a level you leave starts again from its beginning: since v0.64 it comes back just as it was.',
    ],
  },
  {
    version: 'v0.64', date: '6 December 2026', title: 'Save and quit, mid-level',
    notes: [
      'A campaign painting left mid-level now comes back just as it was: the pieces and groups where they lay, the clock, the flow, the score, the supplies you hold, and every boss’s timers, from the crows and the wind to the crowd, the parts that come alive and the varnish line.',
      'It is kept every few seconds while you paint, when you pause, when you choose Save and quit, and when the game is closed or put away on a phone.',
      'Continue, and a card says welcome back; the clock waits for your next piece.',
    ],
  },
  {
    version: 'v0.63', date: '6 December 2026', title: 'Fewer switches',
    notes: [
      'New ideas is gone from the main menu, and with it the switches for Your museum and Briefs. Both are put away for now.',
      'A save with either switched on still opens and plays as before, without them. Your museum’s rooms and tickets are kept.',
      'Briefs stay in Back to Back, the boss for two players.',
    ],
  },
  {
    version: 'v0.62', date: '6 December 2026', title: 'An even ladder',
    notes: [
      'The steps of the ladder are spread out again, so each one is a little harder than the one below, with no wall in the middle.',
      'Goals rise in two steps, 105% and then 110%. Step 3 holds one supply fewer with clocks at 90%. Step 4, the Old Master’s step, takes away help with look-alikes, adds the encores, raises shop prices by $1 and sets clocks to 85%.',
      'Step 5 holds one tool fewer. Step 6 holds one supply, brings the second boss’s rule early on painting 2 and sets clocks to 80%. Tools stay at level 2 only from step 7.',
      'Step 8 makes the last painting one level, with goals of 115% where they were 120%.',
      'Campaigns already begun keep the rules they were begun with.',
    ],
  },
  {
    version: 'v0.61', date: '6 December 2026', title: 'Tidying the studio',
    notes: [
      'Nothing changes in play. The outlines of levels, of parts that come alive and of the part that stirs are now drawn by one shared piece of code.',
      'The stirring part is redrawn only when it or its seconds change, with less work done on every frame.',
    ],
  },
  {
    version: 'v0.60', date: '6 December 2026', title: 'The tutorial says more',
    notes: [
      'The tutorial’s goal step says that once the goal is reached, the rest of the painting places itself.',
      'The rules in short, after the tutorial, explain levels: up to three in a campaign painting, each with its own clock, holes filled in grey when time runs out, and a gold frame with none in grey.',
    ],
  },
  {
    version: 'v0.59', date: '6 December 2026', title: 'A crowd at the gallery',
    notes: [
      'A new boss for the first act of Green, The Monet Family: visitors stand before the canvas, look a while and move along. They hide the places behind them, but take nothing.',
      'The paintings before it practise the rule with one visitor. On the Old Master’s rules its encore makes the reference a little misty as well.',
      'A picture lesson shows the rule the first time, and the guide explains it. The Monet Family is a boss for one player.',
      'With one more boss, the bosses drawn for a seed and for the daily challenge can change.',
    ],
  },
  {
    version: 'v0.58', date: '6 December 2026', title: 'An earlier version',
    notes: [
      'A new boss for the first act, The Musicians: parts of the reference show an earlier version of the painting, painted over since. The pieces show the painting as it is, so go by them there.',
      'The paintings before it practise the rule with fewer parts. On the Old Master’s rules its encore makes the reference a little misty as well.',
      'A picture lesson shows the rule the first time, and the guide explains it. The Musicians is a boss for one player.',
      'With one more boss, the bosses drawn for a seed and for the daily challenge can change.',
    ],
  },
  {
    version: 'v0.57', date: '6 December 2026', title: 'The painting comes alive',
    notes: [
      'A new boss for the second act, The Harvesters: now and then a part of the painting comes alive, outlined, with its seconds. Fill it in time and it calms again; if time runs out, the pieces placed there come loose beside the canvas.',
      'The paintings before it practise the rule with more time. On the Old Master’s rules its encore hides the reference in the noon haze.',
      'A picture lesson shows the rule the first time, and the guide explains it. The Harvesters is a boss for one player.',
      'With one more boss, the bosses drawn for a seed and for the daily challenge can change.',
      'Fixed: a piece painted in by the Sunday Painter’s helper could leave the table frozen between levels.',
    ],
  },
  {
    version: 'v0.56', date: '6 December 2026', title: 'The daily and two players count',
    notes: [
      'Reach the goal of today’s daily challenge and its painting hangs in your gallery, gold with no grey patch, and counts toward your paintbox points.',
      'The row of days forgives one missed day a week: reach the goal the day after it and the row holds. The daily card says when a missed day is waiting to be forgiven.',
      'A campaign for two counts on each device that plays it: bosses beaten count toward paintbox points and looks, a win counts for its collection and the Exhibition, and it is listed among past campaigns. Its last card says so.',
      'The guide says how the daily and campaigns for two count.',
    ],
  },
  {
    version: 'v0.55', date: '6 December 2026', title: 'Frames of the ladder',
    notes: [
      'Each step of the ladder has a frame, from Oak at step 1 to Tabernacle at step 8, old frame styles, each a little grander.',
      'A painting hung at a step takes its frame in the gallery, and keeps the frame of the highest step it was ever hung at. A gold painting stays gold inside it. Its label says which frame and which step.',
      'The last card of a campaign counts the paintings it raised to a better frame. The gallery’s first line counts the paintings in frames of the ladder.',
      'Each preset, Bare canvas and Custom shows the highest step won with it.',
      'The guide lists the frames.',
    ],
  },
  {
    version: 'v0.54', date: '6 December 2026', title: 'The ladder',
    notes: [
      'The ladder replaces the Studio Painter and Old Master choices for one player: step 0 is the usual rules, then 8 steps, each keeping the rules below it and adding one.',
      'Win a campaign at the highest step open, with any way of beginning and any paintings, and the next step opens. Any lower step can still be played.',
      'The steps: clocks 90%; one supply fewer; goals 110% and tools up to level 2; the Old Master’s rules, with boss encores (Step 4 · Old Master); shop prices $1 higher and clocks 80%; only one supply held; painting 2 brings the second boss’s rule early; the last painting in one level, goals 120%.',
      'A Studio win from before opens step 1, and an Old Master win step 5. A saved Old Master campaign plays on as it was, and counts as step 4.',
      'The main menu shows the step open, and the last card of a campaign the step it opened. Your own rules can set the new rules too.',
      'Sunday wins and your own rules still count for the paintbox, the gallery and the Exhibition, not for the ladder. Two players keep their three difficulties.',
      'The guide has a part on the ladder.',
    ],
  },
  {
    version: 'v0.53', date: '6 December 2026', title: 'Boss encores',
    notes: [
      'On the Old Master’s rules, each boss of a campaign comes with its encore.',
      'The bosses of the first two acts add one rule from their own mood: London Fog moves the loose pieces every 12 seconds, the Card Players bring a hand that slips pieces back into the box, the Crows bring mist.',
      'The bosses of the last act already have two rules, so the encore makes one stronger instead: the Mistral blows every 6 seconds, Dusk turns the pieces face down.',
      'The picture lesson says what the encore adds the first time you meet it, and the choice of canvas says the boss comes with its encore.',
      'Your own rules can turn Boss encores on or off.',
      'The guide lists every encore, and its campaign bosses by act.',
    ],
  },
  {
    version: 'v0.52', date: '6 December 2026', title: 'The Exhibition',
    notes: [
      'Win a campaign in 5 different collections, at any difficulty, and the Exhibition opens beside the whole gallery when you start a campaign.',
      'It draws three of the collections you have won, one for each act. Its paintings come from those three, and each act’s boss from its own collection, gentle first and hardest last.',
      'The choice of canvas names each act’s collection. Painting 10 closes it, with a closing card: the end of the road. Every campaign stays open after it.',
      'The main menu counts the collections won toward it, then says when it is open and when it is won.',
      'The guide has a part on the Exhibition.',
    ],
  },
  {
    version: 'v0.51', date: '6 December 2026', title: 'A room for each collection',
    notes: [
      'The gallery has a room for each collection, from the whole gallery to Red. Each shows how many of its paintings hang, with blanks for the rest.',
      'A collection where you have won a campaign is marked Won, and its room says so.',
      'The gallery’s first line counts the collections won.',
      'The guide explains the rooms.',
    ],
  },
  {
    version: 'v0.50', date: '6 December 2026', title: 'Painting bosses in the arcade',
    notes: [
      'Arcade rounds 3, 6 and 9 now meet the bosses named after paintings, the ones campaigns meet: a gentle one first and the hardest last, drawn anew each run, each shown in pictures first.',
      'The Salon’s bigger, crowded canvas makes its round bigger, with more time and a higher goal.',
      'In endless, the bosses take turns: one named after a painting, then the Miser, the Draft or the Critic. Each painting boss comes once before any comes again.',
      'The Arcade button shows the furthest round you reached beside your best run.',
      'The guide lists which bosses each boss round can meet.',
      'A long boss line at the start of a round now wraps instead of running off the screen.',
    ],
  },
  {
    version: 'v0.49', date: '6 December 2026', title: 'The paintbox as a book',
    notes: [
      'Press Paintbox on the main menu to see every tool, school by school: those you have kept with what they do, the rest as blanks in their school’s colour.',
      'Each preset has a row with its two tools: its rule once it is open, or the tools it still needs.',
      'The book counts what you have: tools kept, of all there are, your points and the presets open.',
      'The screen where you pack your paintbox folds out the same list of tools.',
      'Glaze and Fresco read “when each level starts” in campaigns, not “each level or level”.',
    ],
  },
  {
    version: 'v0.48', date: '6 December 2026', title: 'Your progress',
    notes: [
      'When a campaign ends, won or lost, its last card shows what it gave: the tools you keep, your paintbox points and what gives the next one, and the paintings it hung, with how many are new to your gallery and how many of its collection you have.',
      'A preset that the tools you keep would open is shown large, with its tools and rule, and so is the first campaign won with a collection’s paintings.',
      'The main menu names your next steps: the tools that open the nearest preset, your points, the paintings hung and the collections won.',
      'The gallery lists your last 20 campaigns: how far each went, its collection, how it began, its difficulty, its score, the day and the tools it ended with.',
    ],
  },
  {
    version: 'v0.47', date: '6 December 2026', title: 'Presets or your paintbox',
    notes: [
      'A campaign begins one of three ways: a bare canvas, a preset with its tools and a rule of its own, or Custom, your paintbox packed with points. A preset and the paintbox no longer go together, so each preset plays as it was made.',
      'A preset opens once all its tools are in your paintbox, kept at the end of your campaigns. The Apprentice is open from the start.',
      'Presets you had already opened stay open.',
      'When a campaign ends, the card says which presets the tools you keep would open, and a preset newly opened is marked New.',
      'Two players choose a preset as before, from those the host has opened.',
      'The guide explains the three ways to begin.',
    ],
  },
  {
    version: 'v0.46', date: '6 December 2026', title: 'Clearer pictures',
    notes: [
      'The pictures that show a rule before its painting are redrawn: pieces are jigsaw-shaped and fit together, canvases hang in gilt frames, your hand is a pointer, and arrows curve from where a piece starts to where it goes.',
      'Marks, words and arrows sit above everything else in a picture, so a frame or a piece never covers them.',
      'The mist, the dusk and the two-sided pieces are drawn more simply, and look the same in Safari as in other browsers.',
      'The Crows picture shows the flock over the canvas before a crow takes the piece from your hand.',
      'Two players: the Briefs picture of a missed brief fits its card.',
    ],
  },
  {
    version: 'v0.45', date: '6 December 2026', title: 'A new tutorial, a tidier game, and Safari',
    notes: [
      'The tutorial is three paintings, like the start of a campaign: placing, joining and how a placement scores, with the names of each speed (Quick, Brilliant, Masterstroke); then the Splash, the Stroke and the Swatch, played on the table; then the shop, with 10 coins to spend, and the first painting of an act, with the Crows, a clock and a goal.',
      'Played once, the Tutorial button on the title offers any of its three paintings.',
      'What the tutorial teaches is no longer explained again before your first paintings. The rule of each act is still shown before its painting.',
      'The guide’s speed bonus and the tutorial’s last card take their times from the game itself, so they always agree with it.',
      'In a browser with no sound engine the game used to stop on the title, before the tutorial. It now plays on in silence; older iPhones get their sounds the old way.',
      'Holding a finger on the table no longer opens the iPhone’s menu for images, and text boxes still take typing in Safari.',
      'The guide and the cards fit the screen in Safari on phones, under its address bar.',
      'The last of Borrowed sky, taken out in v0.27, is gone: paintings once hung under a borrowed name hang under their own again.',
      'Code no longer used is gone, so later changes have less to break.',
    ],
  },
  {
    version: 'v0.44', date: '5 December 2026', title: 'The magpies seen coming',
    notes: [
      'Two players: a flock of birds crosses the table a moment before the magpies strike, on the paintings of Builder and Warden and in The Magpies, as the crows do for one player.',
      'When two play, a magpie never takes a piece from a hand: what you hold is safe.',
      'The Builder and Warden lesson and the Two players guide say so.',
    ],
  },
  {
    version: 'v0.43', date: '5 December 2026', title: 'A goal check for the crows and the wind',
    notes: [
      'Since v0.41 the Crows, the Mistral, the Wind at Ejiri, Storm below the Summit, Storm over Toledo and the Northeaster strike a second sooner, and the paintings before them practise closer to the boss.',
      'In the simulator, whole campaigns at each level of skill with each of these bosses in its place: the paintings before them and the bosses themselves are met as often as before v0.41, within a few in a hundred. No goal changes.',
      'The simulator does not hold pieces, so a crow taking the piece in your hand is not in these numbers.',
    ],
  },
  {
    version: 'v0.42', date: '5 December 2026', title: 'Joined clocks, and the Paint Bucket back',
    notes: [
      'The Paint Bucket is back to 24 and 48 pieces around a Splash on its first two levels, as before v0.40. Only its last level is smaller: 60 pieces, where it reached 80.',
      'With fewer levels a painting, a joined level no longer gets its parts’ clocks added up in full: with more of the canvas open at once, places are found faster. Two parts together get 10% less time, and the whole painting on one level 20% less.',
      'Time a tool or supply adds to each level now comes once a joined level, not once for each part in it.',
      'The setup card and the guide say so.',
    ],
  },
  {
    version: 'v0.41', date: '5 December 2026', title: 'Crows and wind',
    notes: [
      'The Crows come every 7 seconds, not 8, and the wind bosses every 7 to 9 seconds, not 8 to 10. The practice paintings before them waited up to two and a half times as long as the boss, and now wait less than half as long again: 10, 9 then 8 seconds before the Crows, not 20, 13 then 10.',
      'You see them coming: a flock of crows flies across the table a moment before, and hides part of the canvas as it passes; lines of wind blow across before a gust.',
      'Playing alone, a crow takes the single piece in your hand if you still hold one when it comes, and the wind knocks the piece or group you hold from your hand, to a place beside the canvas.',
      'New lesson pictures for both.',
    ],
  },
  {
    version: 'v0.40', date: '5 December 2026', title: 'A smaller Paint Bucket',
    notes: [
      'The Paint Bucket was too strong: polished, a Splash covered most of a canvas. Now a Splash still places the 8 pieces around it, and the Paint Bucket adds the ring beyond: up to 12 pieces, then 20, then 24 when fully polished, where it was 24, 48 and 80.',
    ],
  },
  {
    version: 'v0.39', date: '5 December 2026', title: 'Sorting trays',
    notes: [
      'Sort and fit is new. The sorter takes loose pieces from a pile on one side of the canvas and files each in a tray on the other side; the fitter places only pieces from the trays. The sorter always has pieces to sort, and the old count of single hand-overs is gone.',
      'Each level has two or three trays, each with its sign and name, and says how to sort: by part of the painting (sky, water, greenery, figures and the rest), edges and middle, or left and right. The next level is sorted another way when it can be.',
      'A piece in the wrong tray goes back to the pile and rests a moment. A tray holds a few pieces or one group. A tray lights up when a piece goes in, and shakes when one is turned away.',
      'The boss of Sort and fit is now Sorted by Place: three trays for the thirds of the canvas, and a wrong tray costs 2 seconds.',
      'New picture lessons for Sort and fit and its boss, and the guide has a new page, Two players, with every challenge and its boss.',
    ],
  },
  {
    version: 'v0.38', date: '5 December 2026', title: 'Briefs you can see',
    notes: [
      'A brief now shows in its own card under the score, with what it asks, how far you are, and a bar for the time it has left. The table leaves room for it, on a phone too, where briefs were not shown before.',
      'When a brief ends, its card says so for a moment: met, with the points and seconds it paid, or missed.',
      'Before the first painting with briefs, a picture lesson explains them, and the guide has a part on them.',
      'A brief to make no mistakes no longer shows a count of 0 of 0.',
    ],
  },
  {
    version: 'v0.37', date: '5 December 2026', title: 'Starts for two',
    notes: [
      'Two players can begin a campaign with a start too: choose it on the Two players card, under the difficulty. Its tools, supplies and rule are shared by both.',
      'On two devices the host chooses, from the starts open to the host.',
      'The guide has a new part, How you begin.',
    ],
  },
  {
    version: 'v0.36', date: '5 December 2026', title: 'Arcade bosses in pictures',
    notes: [
      'In arcade, a boss with rules of its own now comes after a card that shows them in pictures, as campaign paintings do.',
      'Picture lessons in Settings turns these cards off too. During the round, Pause still shows the rules.',
    ],
  },
  {
    version: 'v0.35', date: '5 December 2026', title: 'Supplies that grow',
    notes: [
      'Buy a supply you already hold, or win one as a prize, and it goes a level higher instead of taking more room, up to level 3.',
      'Each level is stronger: the Hourglass gives 12, 20 or 30 seconds, the Palette Knife places 2, 3 or 4 pieces, Turpentine forgives 3, 5 or 7 mistakes, and so on. The guide lists every supply at level 3.',
      'A supply’s tile shows its level in colour: teal, then ultramarine at level 2, then gold at level 3.',
      'In the shop, a supply you hold says which level it would go to. Sold, it pays half of what all its levels cost.',
      'In the paintbox, packing the Palette Knife or Hourglass you start with sends it to level 2.',
    ],
  },
  {
    version: 'v0.34', date: '5 December 2026', title: 'A fuller paintbox',
    notes: [
      'The paintbox now packs as many supplies as the difficulty lets you hold: 4 on the Sunday Painter’s rules, 3 on the Studio’s, 2 on the Old Master’s. Each still costs its points, and one of each.',
      'The Palette Knife and Hourglass you start with fill any room the packed supplies leave.',
      'On a phone, the points left in the paintbox wrap onto a second row instead of running off the page.',
    ],
  },
  {
    version: 'v0.33', date: '5 December 2026', title: 'A new main menu',
    notes: [
      'The campaign has a panel of its own at the top of the main menu, with its ten paintings and how far you are.',
      'Continue and New campaign now sit side by side. New campaign still asks once before it gives up the saved one.',
      'Two players, Daily, Arcade and Custom are four even buttons below it, two by two on a phone.',
      'The tutorial, the guide, the gallery, looks, settings and new ideas are in a quieter row underneath.',
      'The menu takes the colours of the look you wear, and the fan of paintings no longer covers the line under the title.',
    ],
  },
  {
    version: 'v0.32', date: '5 December 2026', title: 'Look-alikes',
    notes: [
      'Pieces that look alike are no longer painted in for you when a level starts. You place them all yourself.',
      'In return, a piece dropped on the place of one that looks just like it now goes back at no cost, and its own place glows for a moment.',
      'On the Sunday Painter’s rules, while you hold such a piece, the places of all its look-alikes are outlined. The Old Master gives no help: a wrong place is a mistake, as before.',
      'Help with look-alikes is a step in your own rules and in custom games: none, forgiven, or forgiven and outlined.',
      'Glaze and Fresco now paint in a piece when each round or level starts, so there is always one to place beside. Their multipliers are a little lower to match.',
      'A picture lesson shows look-alikes the first time they come up, and the guide has a part about them.',
    ],
  },
  {
    version: 'v0.31', date: '5 December 2026', title: 'Picture lessons',
    notes: [
      'Before a painting with rules of its own, a card now shows them in pictures, step by step: the varnish line, mist, the dark, stirred and taken-back pieces, fakes and every other boss rule, and the gentler rules of the paintings before a boss.',
      'Bonus pieces, the Sunday helper and commissions get a card the first time they come up.',
      'While you play, the painting’s name at the top has a ⓘ: tap or click it to see its rules again. Pause shows them too, and so does “How it works” on the two canvases.',
      'Picture lessons can be turned off in Settings.',
      'On a phone, how a placement was counted no longer opens by itself over your tools and supplies. Tap the score to see it.',
      'The guide is brought up to date: the Sunday helper, bonus marks, pay, the score breakdown and picture lessons.',
    ],
  },
  {
    version: 'v0.30', date: '5 December 2026', title: 'A kinder Sunday',
    notes: [
      'The Sunday Painter now has a helper: every 15 seconds a piece is painted in for you, with paint for the palette, but never the last 3 pieces of a level.',
      'Every 25 seconds a loose piece is given a bonus mark. The next one waits until that one is used.',
      'Sunday pays 125% after each painting, shown as its own line on the result.',
      'Your own rules have steps for each of these: pay from 75% to 150%, and the helper and the bonus marks from off to every 5 seconds.',
      'Goals in your own rules now stop at 120%. Above that, in the simulator, even a strong player on the hardest rules misses the late paintings too often.',
    ],
  },
  {
    version: 'v0.29', date: '5 December 2026', title: 'Levels a painting',
    notes: [
      'A trial setting on the new campaign card: play each painting in 3 levels as usual, in 2 (the first two parts together, then the last), or in 1, the whole painting on one clock.',
      'The clocks of the parts are added together. Goals are 10% lower with 2 levels and 35% lower with 1, because fewer levels pay fewer level-end bonuses; in the simulator all three are about as hard.',
      'The coins for being on pace that a missing level would have paid come with a goal reached, so the shop is the same in every mode.',
    ],
  },
  {
    version: 'v0.28', date: '5 December 2026', title: 'How you begin',
    notes: [
      'A new campaign now asks how you begin. Each start gives you two tools, or one tool and supplies, and many add a rule of their own for the whole campaign. Bare canvas begins with no tools, as before.',
      'The Apprentice (North Light, Hourglass and Turpentine) and The Mosaicist (Strong Glue and Block Print; each join puts +10 more paint on the palette, but you hold one piece fewer) are open from the start.',
      'Six more open as you play: The Miniaturist after a first boss, The Watercolourist after a second, The Restorer after a painting with no mistakes, The Framer after 5 paintings in gold, The Copyist after a campaign won, and The Action Painter after 10 bosses.',
      'A start’s tools come first, and your paintbox fills the tool slots left.',
      'Mise en abyme: the paintings on the last wall hang closer together and fill the wall, so you see much more of them.',
    ],
  },
  {
    version: 'v0.27', date: '5 December 2026', title: 'Ideas that stay',
    notes: [
      'Commissions are now part of every campaign, from painting 3: a patron may ask for a part of another painting on one of the two canvases, with coins if it is placed with no mistakes. There is always a canvas without one, and bosses are never commissioned, so a whole campaign can be played on the paintings as they are.',
      'Mise en abyme is now part of every campaign too: the last painting hangs the paintings of your campaign on one wall.',
      'Fakes now belong to a boss: The Forger, at A Maid Asleep, deals two fakes on each level. Its act practises with one, and you get a Loupe with your first fakes. A fake beside a piece it would fit no longer counts as a mistake: it does not join, and that is how it gives itself away. Placing one on the canvas is still a mistake.',
      'Borrowed sky and The painting comes alive are gone for now, so there is less to read while you play.',
      'The New ideas card now holds Your museum and Briefs, still on trial.',
    ],
  },
  {
    version: 'v0.26', date: '5 December 2026', title: 'No tool carries alone',
    notes: [
      'Edge Eye, Face Eye and Tree Eye still light all their pieces and places, but now number only the first piece held on each level, then 3 at level 2 and 5 at level 3. A piece carried off gives its number back.',
      'Their paint at levels 2 and 3 now goes only to the pieces they numbered, as their cards say. Before, every lit piece placed earned it.',
      'Polishing an Eye costs more: 7 coins, then 10, in the shop, and 7 points, then 10, in the paintbox.',
      'Seven tools won a whole campaign almost on their own at level 3, so their top levels are lower: Strong Glue +7 multiplier (was +9), Gilt Frame +20 and +25 paint (was +25 and +40), Brass Corner +140 (was +160), Gold Leaf +40 paint (was +60), Years of Practice +1 up to +15 (was +1.2 up to +18), Bold Stroke +10 (was +12). First Coat is now ×1.5, ×1.7 and ×2 (was ×2, ×2.5 and ×3.2). Strong builds of several tools are still strong.',
    ],
  },
  {
    version: 'v0.25', date: '5 December 2026', title: 'A paintbox that grows',
    notes: [
      'The points for packing your paintbox now grow with all you have done: 5 to begin, one for each boss beaten (up to 12), one for every 5 paintings hung, and one for every 5 hung in gold, up to 30 in all. The paintbox card shows where your points come from and what gives the next one.',
      'Tools can be packed polished: level 2 costs 5 points more, level 3 another 8. One tool fully polished costs about as much as three plain ones, so you can start with one strong tool or a few different ones. Old Master still stops at level 2.',
      'For one player for now. Campaigns for two start without a paintbox, as before.',
    ],
  },
  {
    version: 'v0.24', date: '5 December 2026', title: 'Acts',
    notes: [
      'A campaign now runs in three acts: paintings 1 to 4, 5 to 7 and 8 to 10. The paintings of each act practise the rule of the boss at its end, gently at first and a little more each time.',
      'One player: before The Crows, a crow comes now and then; before Reflections, some loose pieces lie upside down; before a dark boss, the room is dim. The doors and the banner say which act you are in and what the boss ahead brings.',
      'The bosses at paintings 4 and 7 have bigger canvases, 5 by 8 and 6 by 9, with clocks and goals to match.',
      'Two players: each campaign draws three challenges, one for each act, the first from Halves, Reach and Briefs. Each act ends with its challenge made harder: The Corners Turn, The Moving Line, Back to Back, Sorted by Side, The Magpies, two varnish lines at The Summer Exhibition, or the dark room for Eyes and Hands.',
      'Two players: each boss comes with a short lesson of its own. Eyes and Hands is played in a lit room until its boss, and before The Magpies a magpie comes every 12 seconds, then every 9.',
      'At one computer, Eyes and Hands is no longer drawn.',
      'A campaign for two saved before this version starts fresh.',
    ],
  },
  {
    version: 'v0.23', date: '5 December 2026', title: 'Your part, your choice',
    notes: [
      'Two players: a Swap parts button before each painting, on the new-rule card and above the canvases. Either of you can press it to change who sorts, who pins, who is the Eyes, and whose corners or side are whose.',
      'The parts still change hands every painting as before. A swap counts only for the painting about to start, and is kept if you save and come back.',
    ],
  },
  {
    version: 'v0.22', date: '5 December 2026', title: 'Sorting that counts',
    notes: [
      'Two players, Sort and fit: picking a piece up and putting it back where it lay no longer hands it over. The sorter hands a group over by joining it to another or by carrying it two places or more.',
      'The sorter can hand over three single pieces each level, and each join gives one back. Dots beside the painting show how many are left. A group of two or more always goes over when carried far enough.',
      'A piece that was not handed over says why: carry it further, or join it to another.',
    ],
  },
  {
    version: 'v0.21', date: '5 December 2026', title: 'What is playing, and how hard',
    notes: [
      'The music playing is named in small letters under the painting’s caption, and on the pause card. Hover over it for who plays it. On upright phones it shows when the painting is opened large.',
      'Two players: choose Sunday Painter, Studio Painter or Old Master for a new campaign, as in a campaign for one. On two devices, the host’s choice counts.',
    ],
  },
  {
    version: 'v0.20', date: '5 December 2026', title: 'The eyes, set right',
    notes: [
      'A tool you already have can no longer be bought again or taken as a prize. A second copy counted twice: two Colour Eyes numbered twice as many pieces. In the shop, a copy shows as Already yours. A save holding a tool twice keeps one.',
      'Colour Eye’s numbers now count up through each level: 1, 2, 3 and on, instead of starting again at 1 after each piece is placed.',
      'Two players: in Sort and fit and in Builder and Warden, only the hand that places uses up Colour Eye’s numbers. Picking a piece up to join or pin it no longer spends one.',
      'A piece the magpies or the wind carry off gives its Colour Eye number back.',
      'In the dark, the eyes’ rims glimmer faintly and the numbers on pieces can be read only where the light falls.',
      'Eyes and Hands: the Hands no longer sees the places, numbers or matching colours on the canvas. The Eyes now sees where the piece the Hands holds would match.',
      'At one computer, the first boss for two is The Dark Room, since there is no Eyes there. Both hands can see Colour Eye’s matches.',
    ],
  },
  {
    version: 'v0.19', date: '5 December 2026', title: 'A kinder third painting for two',
    notes: [
      'Two players: the third painting, the first with Reach, asks for fewer points. Its usual goal falls from 12,600 to 10,400.',
    ],
  },
  {
    version: 'v0.18', date: '5 December 2026', title: 'A freer shop for two',
    notes: [
      'Two players: either of you may now buy as much as the shared purse holds. The one-buy limit and the veto are gone.',
      'An Undo button takes back the last buy, sale or other change in the shop, one step at a time, for as long as you stay in that shop. Lifting the cloths cannot be taken back, since the paintings under them have been seen.',
    ],
  },
  {
    version: 'v0.17', date: '5 December 2026', title: 'Rules for two, in pictures',
    notes: [
      'Two players: before a painting brings a rule for the first time, a short lesson shows how it goes in three small pictures, in your colours. On two devices, neither of you can choose a painting until both have read it.',
      'The pictures are there again under How it works, before each painting and in the pause.',
      'More colour on the table: the canvas is outlined in the colour of whoever places on it, each side under Reach in its player’s colour, and groups handed over in Sort and fit light up in the fitter’s colour.',
      'Clearer rules, with your names in your colours. Reaching for a group that has not been handed over yet now says who to wait for.',
    ],
  },
  {
    version: 'v0.16', date: '5 December 2026', title: 'Nothing over the pieces',
    notes: [
      'On phones, the breakdown of each score now shows over the bar below the table instead of over the bottom pieces. Tap it to close it.',
      'Hints no longer cover the table: on upright phones they show over the bar above it, and elsewhere over the painting in the side column.',
      'On computers and sideways phones, the score breakdown stays inside the side column.',
    ],
  },
  {
    version: 'v0.15', date: '5 December 2026', title: 'Two players',
    notes: [
      'A campaign for two, from Two players on the main menu: at one computer, one with the mouse and one with the keyboard, or on two devices joined with a four-letter code or a QR code.',
      'Each painting sets the pair a challenge. Halves: two corners each, and your own pieces pay up to double. Sort and fit: one joins pieces beside the canvas, the other places them. Reach: a side of the canvas each. Eyes and Hands, on two devices: only the Eyes sees the painting and points with a lamp, while the Hands moves the pieces. At one computer this painting asks for Reach and Varnishing instead. Builder and Warden: one pins groups out of the magpies’ reach, the other builds. The parts swap every painting. The bosses bring the hardest challenges, and some paintings between them ask for two at once.',
      'Supplies need both of you: each presses their key within about a second of the other.',
      'Briefs, a new idea: side goals against the clock, each paying points and 5 seconds. Varnishing: a line crosses the canvas each level, and places it passes go grey.',
      'One purse in the shop. Each of you may buy one thing per visit, and once a campaign either of you can veto the other’s buy.',
      'The plaque says who painted what, with small honours for the busiest brush, the biggest group and the steadiest hand.',
      'A pause on one device pauses both. The second player’s keys can be changed in Settings.',
    ],
  },
  {
    version: 'v0.14', date: '4 December 2026', title: 'Patch notes',
    notes: [
      'These patch notes, opened from the main menu.',
      'The buttons that went back to the title screen are now called Main menu.',
    ],
  },
  {
    version: 'v0.13', date: '4 December 2026', title: 'Painted looks',
    notes: [
      'Six new looks after Monet, Van Gogh, Hokusai, Seurat, Cézanne and Vermeer, replacing the old five. Each is painted in your browser, so it fits any screen.',
      'Each look moves a little: light on the lily pond, stars that twinkle, mist over the waves, summer sun, cloud shadows on the mountain, a beam from Vermeer’s window.',
      'Each look has its own lettering, colours and frame.',
      'The Studio, on the Looks card: choose a painter’s brushwork, take colours from a look or from any painting you have hung, and pick a frame. More frames come with paintings hung in gold.',
    ],
  },
  {
    version: 'v0.12', date: '4 December 2026', title: 'Themed bosses',
    notes: [
      'Each campaign’s bosses play on its paintings: crows that carry pieces off, the mistral and the great wave stirring the table, London fog over the reference, lightning storms and more.',
      'Goals rise, gently at first, and more so when helpful ideas are on.',
      'A finished painting now pops in under a second.',
      'Wall labels and notes are museum plaques, and the gold frame is explained.',
    ],
  },
  {
    version: 'v0.11', date: '4 December 2026', title: 'Artist campaigns',
    notes: [
      'Monet, Cézanne, Degas and Hokusai campaigns, with 31 new paintings.',
      'The campaign brings in tools, shelves and new ideas a few at a time.',
      'New tools meant to work together as schools of play.',
      'Finished paintings celebrate by painter, subject and how it went.',
      'Regions show faintly, and only while a piece is held.',
    ],
  },
  {
    version: 'v0.10', date: '4 December 2026', title: 'Parts marked by hand',
    notes: [
      'Every painting has its skies, water, fields, trees, figures and faces marked by hand.',
      'Borrowing and commissions swap sky for sky and fields for fields, and whole faces for whole faces.',
    ],
  },
  {
    version: 'v0.9', date: '4 December 2026', title: 'Mixing paintings',
    notes: [
      'Borrowed sky, an idea on trial: swap a part for the same part of a painting you have hung.',
      'Commissions, an idea on trial: a patron’s area from another painting on your canvas.',
      'While a piece is held, the points it would make show beside it.',
      'Separate volume for music and for effects, and more music.',
    ],
  },
  {
    version: 'v0.8', date: '4 December 2026', title: 'Sound on iPhones',
    notes: ['On iPhones, music tracks no longer pile up, and piece sounds play.'],
  },
  {
    version: 'v0.7', date: '4 December 2026', title: 'New ideas on trial',
    notes: [
      'Five ideas to switch on from the New ideas card: forgeries, the painting comes alive, pastiche, your museum and mise en abyme.',
      'They change campaigns and custom games, never the daily challenge or arcade.',
    ],
  },
  {
    version: 'v0.6', date: '3 December 2026', title: 'A painting finishes itself',
    notes: ['Once its goal is reached, the pieces left glide home and varnish spreads over the painting.'],
  },
  {
    version: 'v0.5', date: '3 December 2026', title: 'Daily challenge',
    notes: [
      'A daily challenge, the same for everyone each day.',
      'Themed campaigns and difficulty settings.',
      '57 new paintings.',
      'Five new board shapes, more cuts, tools and supplies, and wall labels.',
      'A clear view of the painting while holding a piece.',
    ],
  },
  {
    version: 'v0.4', date: '3 December 2026', title: 'Shop and paintbox',
    notes: [
      'A new shop: a drawing for every item, and drag to reorder.',
      'The paintbox: tools kept for good, packed before a campaign.',
      'Studies to choose after a missed goal, and easier goals from the fifth painting.',
      'Pieces that look alike are painted in for you.',
      'A track of music for each painting.',
    ],
  },
  {
    version: 'v0.3', date: '3 December 2026', title: 'Phones',
    notes: ['A layout for phones, upright and on their side, with touch controls and the same rules.'],
  },
  {
    version: 'v0.2', date: '3 December 2026', title: 'A first player’s pass',
    notes: [
      'The tutorial can no longer get stuck, and has Next and End tutorial buttons.',
      'A full guide, with a page for each mode.',
      'Campaign: an introduction, a route, a keepsake, and a gentler start and first boss.',
      'Custom mode, with a link to share your rules.',
    ],
  },
  {
    version: 'v0.1', date: '3 December 2026', title: 'The first version',
    notes: ['Arcade and campaign: rebuild old master paintings piece by piece against the clock.'],
  },
];

/** The version being played. */
export const VERSION = PATCHES[0]!.version;

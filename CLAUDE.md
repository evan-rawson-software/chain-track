# CLAUDE.md

chain-track is a prototype of a co-op roguelite where players arrange shaped pieces on one shared
board and a spark runs through them by itself. Every enemy has a board of its own. A run is three
floors (each a map of fights, events, shops and rests, ending in a boss), played alone or by up to four players on a device each, who
join with an invite code. (The name is left over from a first version that
used a track.) **docs/DESIGN.md is the design**: read it before changing rules. It marks
what the owner has decided and what is only proposed. Do not turn a proposal into a decision.

Live build: https://evan-rawson-software.github.io/chain-track/

## Commands

```bash
npm run dev        # Vite dev server
npm test           # the fast test set (Vitest project `fast`): after every change
npm run test:full  # the fast and the full set (whole runs, the full content sweep): before every push, and in the deploy check
npm run typecheck  # tsc --noEmit
npm run build      # typecheck + production build to dist/
npm run sim        # single fights against every enemy, with two automated parties: -- <deals> <players> <enemy strength %>
npm run sim:run    # whole runs with an automated party: -- <runs> <players> [fixed] [class,class]
npm run sim:choices # which decisions matter: the same seeds with each decision made carelessly, same arguments as sim:run
npm run test:e2e   # the browser walk through the screens at 390 and 1280 wide (tests/e2e); builds first
```

Pushing to `main` deploys to GitHub Pages after the full test set, the build and the browser walk pass. Run
`npm run sim:choices` with every balance pass (the owner's decision, 2026-12-12) and record the table.
`test:e2e` serves the build on port `E2E_PORT` (default 4182, never reused) and uses Playwright's
own Chromium, or with `E2E_CHANNEL=chrome` a Chrome installed on the machine (here:
`E2E_CHANNEL=chrome npm run test:e2e`), or with `E2E_BROWSER=webkit` Playwright's WebKit, as Safari on
the owner's phone may be (`npx playwright install webkit` first). Screenshots of every screen it passes go to `tests/e2e/out/`.

The owner playtests on the live build and has asked (2026-12-05) that prototype changes be
committed to `main` and deployed without asking first. Run `npm test` after each change, and
`npm run test:full`, the typecheck, the build and the browser walk, and look at the changed screens
at phone width, before pushing: the walk checks the owner's rules, not how a screen looks, so
changed screens are still looked at by eye.

The owner has asked (2026-12-10) that coding be done by Opus agents: hand the code changes for a
task to a subagent running on Opus, with a brief that says what the owner asked for and points it
at this file, then check its work (tests, typecheck, build, the changed screens) before pushing.

## Conventions

- **The browser walk checks the screens** (the owner's choice, 2026-12-12): `tests/e2e/walk.e2e.ts`
  plays through the real screens at 390 and 1280 wide (menu, lobby, starting shop with a drag, a tap
  and a turn, map, a fight that plays by itself to its result dialog (its speed changed as it plays),
  reward, shop, event, leaving and carrying on, a reload, `?seats=3`, `?net=local` with two pages, a
  lost run's end screen after a reload in the middle of its fight, and a lost run again with
  reduced motion emulated) and checks the owner's
  screen rules at every screen: no console errors, no sideways scroll at 390, four menu options, no
  digit inside a piece or over a board, `#party-health` and `#party-block` in a fight, the arranging
  trace where the board can be arranged, no tally, number or bolt before a fight, no spare pieces and
  nothing to move a piece with in a fight, the run kept and carried on, the coin counter landing on what
  is left, the reward's trophy last, and nothing moving outside a fight under reduced motion (screen feel).
  It finds its way by words and roles; the few selectors it needs are listed at its top. Its moves
  are planned with the rules before it starts (`tests/e2e/plan.ts`, which picks the first seed that
  goes the way the walk needs, so content changes do not strand it). **A change to the screens updates
  the walk in the same change**, and a new screen rule from the owner becomes a check there. No
  pixel comparisons: the owner did not choose them.
- **Rules are separate from screens.** `src/rules/` has no DOM, no browser APIs, no wall clock and
  no randomness except the seeded generator in `rng.ts`. Functions are pure: they return a new
  board or fight and never change the one they were given. The game is meant to go online and
  perhaps to Godot, so the same inputs must give the same result everywhere. Integer maths only;
  divisions round down.
- **Content is data.** Pieces, enemies and tunable numbers live in `content/*.json`. A balance
  change should not need a code change. `contentProblems()` in `src/rules/content.ts` checks the
  files and is run by the tests. It refuses two written pieces that are lookalikes (the same cells,
  sockets, tabs, anchoring and effects apart from amounts, `lookalikeProblems`): the owner had such
  sets merged, so make a new piece differ in more than its numbers.
- **Every rule has a test.** Tests use the small fixed set in `tests/helpers.ts`, not the real
  content, so tuning does not break them. A test goes in the fast set (`tests/*.test.ts`) unless it
  plays whole runs or sweeps the real content in full: those go in the full set
  (`tests/*.full.test.ts`; `vitest.config.ts` sorts them). The whole-run tests
  (`tests/runs*.test.ts`, with the checks in `tests/runcheck.ts`) play the real content with the
  automated party of `scripts/play.ts` (which drafts by trying: `want` puts a piece on the party's board,
  at its open tabs and at the head of a quick rebuild, and scores the first 48 beats of a fight against the
  last enemy board met, `LOOK_AHEAD` in `scripts/bot.ts`; not by `pieceStrength`) and check every rule after
  every action (a played fight among them: played again from its start it must come out the same); when a new rule
  holds for every run, add its check to `runProblem` there. `contentProblems('quick')` is for the
  fast set only: the game and the full set use the full sweep. In the tests fights are set up with both
  boards written out; `firstSparks` in `tests/helpers.ts` plays each side's first spark (what a round was),
  and `playFight(fight, defs, rules, until)` a stretch of a fight up to a beat.
- **The screens hold no rules.** `src/ui/` asks `src/rules` what is legal and what will happen,
  and draws the answer. The only way a screen changes a run is `dispatch(action)` in `app.ts`,
  with an `Action` from `src/rules/action.ts`: plain data, so the same call works on one device
  and across devices.
- **No forecast.** The owner had the summary of what a round will do removed. Do not add text or
  marks that work out the fight for the players. What is marked before and in a fight (the owner's answer
  of 2026-12-12, built): the lines an enemy's threats aim at, as bands on the party's board (red for
  a smash, purple for a jam, cut or sever; faint and dashed while a countdown threat waits), and the
  threat pieces themselves, with a red warning edge on the enemy's board. The screens ask
  `threatsOf(fight, defs)` and draw (`aims`, `threats` and `pips` in `BoardView`); they work nothing
  out. Never shown: amounts on the board, beats, "you will take", whether a guard will be in time.
  A jam or a cut that lands is still drawn as hatching only once its piece fires.
  **The arranging trace** (the owner's answer of 2026-12-12, built): wherever the party's board can
  be arranged (the starting shop, the map, before a fight), a faint spark loops along
  the path, by distance, brighter and bigger with the Charge it brings into each piece; no numbers, no
  result, nothing about the enemy, every piece crossed as if it fires. `traceOf` in
  `stage/director.ts` makes it, `syncTrace` in `stage/player.ts` plays it (endless Web Animations,
  called after every `render()`; it starts again from the entries only when the board changes, and is
  hidden while a piece is held). Under reduced motion it is a still faint line along the path.
  **The fight's total** is after the fact only: the tallies by the bars count up during the fight (hits
  and burn, not fatigue) and stay until the next fight starts, and "You dealt 87, took 12."
  (`fightSummary` in `text.ts`, `totalsOf` in `stage/director.ts`) is said at its end, in the result's
  dialog and panel, and as the last line of the Combat log.
- **No numbers on pieces, not even the firing order.** The owner found amounts too small to read
  and later had the order numbers removed as well: players follow the spark to read the order. A
  piece is drawn with an icon for each kind of effect (`label` in `draw.ts`); the amounts are in
  the tooltip and in the card shown when a piece is tapped (`pieceFacts`, `foeFacts` in `fightscreen.ts`).
  An enemy's piece is described with its real amounts, scaled to the enemy's strength by
  `effectsAt` in `fight.ts`; a piece with Charge adds a "Charge N (+X%): …" line.
  The arranging trace (built 2026-12-12) shows the order by motion, never as numbers. In a fight,
  numbers appear only where a hit lands: on the health bar, at the edge of what is left, sized by
  the hit's share of full health (`float` in `stage/stage.ts`). The browser walk checks that no
  digit is drawn over a board (`.spark-layer`).
- **The main menu is four options and nothing else:** Single player, Multiplayer, Settings, Exit.
  Run settings are chosen in the lobby each of the first two opens. The owner had the "How it
  works" text removed as a wall of text: do not add long explanations to the menu.
- **Phone first, and wide screens too.** The owner plays on a phone: check screens at about 390px
  wide. From 900px the screens have two columns (`columns()` in `src/ui/dom.ts` sorts a screen's
  parts into them, and the last section of `style.css` lays them out), so check about 1280px too.
- **On a phone the fight is one screen** (built 2026-12-12; the owner chose "One-screen layout":
  health bars at the top, a smaller enemy board, the party's board large, no scrolling while a fight
  plays). Below 900px, arranging before a fight and the fight fit the window's height: the heading,
  where the party is on one line, both health bars facing each other (the party's at the left with
  its block, the enemy's at the right), one line for the enemy's board (with the Fatigue chip once fatigue
  starts and a "Combat log" button) that the running words replace while the fight plays, both boards, a line under the
  party's board (how many pieces the spark reaches, while arranging),
  and the buttons. It is all in "the one-screen fight on a phone" in `style.css`: the stage's cards
  have no boxes there (`display: contents`) and each part is put in a grid. Both boards' wrappers
  fill one place and the pictures are sized inside it from `--ratio` (the party's as large as it can
  be with the enemy's at least half as wide above it, or side by side when that makes the party's
  bigger, on a short phone with a tall board); so `inLayer` and `onScreen` in `stage.ts` measure the
  picture, not its wrapper. Over the screen open: while arranging, the spare pieces, as a drawer from
  the "Spare pieces" button (`drawerView` in `fightscreen.ts`; pressing a piece in it closes it, and
  while any piece is carried it is hidden, not taken out of the page; "Take off" puts a piece back;
  none of this in the fight itself, where nothing can be moved); the card
  of a tapped piece of the party's (in a fight it only says what the piece does) (over the health bars and the top of the boards); the Combat
  log; and the enemy's board at full size when the small one or the enemy's name is tapped
  (`zoomView`), with its one line and the card of a tapped piece. From 900px none of this shows
  and the fight is as before. The browser walk checks, at 390 by 844 while the fight plays, that
  nothing scrolls and both boards, both bars and every piece of the party's board are in the
  window, the board above the buttons.
- **Pieces are dragged.** The drag code is in `drag.ts`. It does not redraw the
  screen while a piece is held, because replacing the element under a finger ends a touch drag. A
  drop goes through `change`, the same as a tap, so the rules still decide what is allowed. The
  piece in hand follows the pointer and a faint copy shows the cell it would land on. Do not mark
  the cells a piece fits: the owner wants players to work that out.
- **Keep tooltips short.** The owner has had lines removed that repeat what the piece already
  shows or that players are meant to work out: its place in the firing order, that tabs split the
  spark or that none ends it, where a piece comes from (which enemy's it is, which class's
  pool it is in), how many cells it has, and the "Here: …" line of what it comes to with no Charge.
  (*Changed 2026-12-12, built: a reward's trophy frame shows the beaten enemy's own piece, "Won from
  …" (`trophy` in `runscreens.ts`); tooltips stay as they are.*)
  Say what a piece does and, with Charge, what that comes to. Write an added amount as "+N", not "N more",
  several hits and doubling as "×N" ("Deal 1 damage ×4", ", ×2 while the opponent is at half health or less"),
  "per", not "for each" ("+2 per spark"), "through its next spark" for what a side holds for a
  while (`untilText`, from `rules.fight.lasts`: 2 since 2026-12-13; 1 reads "until its spark starts again"), "the opponent",
  not "the other side", "you" and "your", not "your side", and "takes N damage", not "takes N". The
  Charge line reads "Charge 2 (+40%): 9 damage." in the same words as the description above it
  (`resultText` in `text.ts`). The fight's log uses the same style but stays in the third person
  ("its side") and says "ignoring block", since it has no chips.
- **A keyword is a chip, not a sentence.** A word that stands for a rule (Anchored, Piercing, Fixed, Fatigue, Countdown, Burn, Ignite, Prime, Barb, Alone) is shown
  by name only, as a dark chip beside the connector chips; what it means shows when the chip is
  hovered or tapped (the owner's request). Keywords are in `KEYWORDS` in `text.ts`; `connChips` in
  `parts.ts` draws them, and the style sheet shows `data-about`. Add a new keyword there, not as a
  line in a piece's facts. `keywordsOf` gives the ones a piece has by what it is (Piercing for damage
  with `pierce`, so the description does not say "ignores block"; Burn for a piece with burn: the line says "Burn N"
  and the chip what burn does. Lasting was retired on 2026-12-12). A rainbow connector's chip ("Rainbow tab", "Rainbow
  socket", 2026-12-13) works the same way: its meaning, `RAINBOW_ABOUT` ("Links with any colour."), shows on hover or tap.
- **One coin icon.** It has its own colours in `icons.ts`, so it looks the same in the counter and on
  a price button. Do not recolour it with CSS.
- **A piece that fires fills outward from its socket** (the owner changed this on 2026-12-12, "Spread
  from the socket"; it replaces "fills from left to right like a progress bar"): inside a piece the
  spark spreads from the cell it came in by towards every tab at once, and each branch leaves when it
  reaches its tab, so a split goes both ways at the same time and nothing runs back. The fill lasts as
  long as the spark takes to reach the piece's farthest cell (`takes`). Several pieces fill at once. It
  is the `.wipe` path in `boardSvg`, uncovered by the player (`light` and `spreadFrames` in
  `stage/player.ts`) as a circle growing from the `light` cue's `from` (the edge the spark came in
  across), started again where it had got to when a jam or cut makes the board be drawn again. The
  director gives a spark for each way through a piece (`sparksFor`, `route`, `visitsOf`).
- **Screen feel** (the owner's "All of it", 2026-12-12; how it looks is proposed, DESIGN.md "Screen
  feel"). `feel.ts` moves what the screens drew, outside a fight, and every motion there is absent
  under reduced motion and finished by a tap. Use its helpers in new screens rather than new motion:
  `transition` (setRun in `app.ts` calls it for a new screen and for a piece bought, sold or taken: the
  View Transitions API, a cut where it is missing; `feelOf` decides), `snap` (a piece put down squashes
  and its links flicker, after the drop only), `pop`, `refuse` (a refused drop shakes the piece in hand,
  then it goes back; `dispatch` and `change` return an `Outcome` for it), `nudge` (a refusal's line),
  `flip` (a reroll), `tickCoins` (every `[data-coins]` counter counts to its new amount; `coinCounter`
  makes them), `deal` (the reward's cards deal in and flip, the trophy last) and `celebrate` (a won
  run's floor marks light, then `replay` in the player runs the final board's spark once).
  **Transition names** are `data-vt` attributes, given as `view-transition-name` only during a
  transition (one element a name; the lowest `data-vt-rank` wins): `p-<piece id>` on a piece's picture
  (shop and reward cards, spare pieces rank 0, sell tiles 1, small pictures 2), `card-<id>` and
  `tile-<id>` on a card for sale and a tile to sell, `board` on the party's board, `place` on the enemy's
  board, the shop and the event (the map's tapped place opens into it, `markPlace`), `strip` on the
  run's status line. A new screen part that should keep its identity gets a `data-vt`.
  **The trophy frame**: in a reward the beaten enemy's own piece (`def.enemy`) comes last, framed in
  the enemy's colour (`foeColor` in `draw.ts`, picked from its id, proposed) with a "Won from …" tab.
  **The endings** play on the stage once a fight has been shown and before its result dialog
  (`playEnding` in the player, from `endingOf` in the director, the convention of cues): a win drops
  the enemy's pieces off its board after a hit-stop, an elite fight the same bigger (`Ending` 'elite'), a boss's board
  shatters and, before the last floor, "Floor cleared", the party's bar refills and the new row slides
  on; a defeat puts the party's sparks out piece by piece and greys its board. The cue kinds are
  `flash`, `drop`, `gone`, `banner`, `row`, `fade` and `grey`; what they leave (`gone`, `greyed`, the
  row) stays under the dialog until "See the board" (`clearEnding` in `stage.ts`). A tap or Skip skips
  it, and the tap is not passed on.
- **The fight is a stage** (built 2026-12-12; the owner chose a web stage that stays on screen and
  plays a timeline). `stage/stage.ts` holds, from the first arranging screen of a fight until the
  party leaves it, the enemy's card with its board, the ticker, the party's health and board, a
  spark layer over each board and an overlay above both. `render()` never takes them out of the
  page: `place` in `dom.ts` puts the screen's other parts round them, and a board whose picture
  changes is drawn again inside its own wrapper (only when the picture differs). A fight is shown
  in two steps (since 2026-12-12 the rules play it all as it starts; see "Fights and the enemy's board").
  `stage/director.ts` is pure (no DOM, tested in `tests/stage.test.ts`): it turns the fight's events,
  the fight at its start (`fightAtStart`) and the rules' path (`pathOf`) into cues, plain data with a
  time in milliseconds from the start of the fight (`Cue`), keeping the events' `time` and `takes`
  exactly, each side's sparks placed by their `spark` events. It makes the whole fight's cues at once
  (a few thousand at most) and the player starts them by index. `stage/player.ts` (`showFight`) plays
  them in one `requestAnimationFrame` loop, with Speed (which can change while the fight plays: it
  goes on from where it was), Skip (`endState`) and reduced motion handled there and nowhere else.
  The Combat log is made from the fight itself (`logFor`, `logOf` in the player), not from what was
  shown. **A new thing to show in a fight is a new kind of cue**: make it in `direct`, give it
  a case in the player's `startCue`, and keep it free of DOM references. A kind of event the
  director does not know is passed over. Under reduced motion the spark still moves but has no
  trail, and a piece is lit for its time instead of filling.
  **The spark show** (built 2026-12-12, the owner's "Full show"; the details are proposed): the spark
  grows and glows with its Charge (`power` on a `spark` cue); each piece punches as it fires, a little
  harder than the one before it (`punch`); what it does flies from it to where it lands (`bolt`: the
  other side's bar, its own block bar or health bar, or the lines it aims at) and lands `FLIGHT` of a beat
  later, when the bar, number, counter or hatching change; a jam or a cut sweeps its lines (`sweep`); a
  cut or a sever puffs where the spark loses its Charge or stops (`puff`); burn and thorns flicker the
  bar of the side that pays (`sting`; burn as that side's spark starts again); a smash slams down its lines, and a guard that stops it punches
  and the lines say "Stopped" (`threat` with `guard`); a hit of `SHAKES` of full health or more shakes
  its side (`shake`), and one of `BIG` or more holds the show for 40 to 80 ms (`hold`, at most `HOLDS`
  in each of the party's sparks, the only thing that makes a fight longer than the rules' time); `tally`
  and `summary` are the fight's total. Each side's pieces punch from softly again as its spark starts again. Under reduced motion there is no bolt, punch, shake, hold or puff, and everything
  lands as its piece fires. Skip keeps the bars, counters, marks, tallies and the summary.
- **The lobby's class picker is each class's name and a few words, nothing more.** A class has no
  starting pieces to show, and the owner had the section listing the pieces only that class is
  offered removed: do not list a class's pool in the lobby. The owner found two-sentence class
  descriptions too long: keep a class's `blurb` in `content/classes.json` to a few words.
- **A run begins in a shop** (the owner's decision, 2026-12-11): no starting pieces, enough coins
  for about 4 to 6 pieces and one or two rerolls. It is an ordinary shop with `Shop.start` set:
  each player has a shelf of their own (`ShopItem.player`), the heading is "Choose your first
  pieces", the leave button reads "Set out", and the board can be arranged there as on the map.
  What a shelf holds and the reroll's price are proposals in `content/run.json` (`startShop`,
  `shop.reroll`); `SHELF_NEEDS` in `run.ts` is what every shelf must have. Every shop has the
  Reroll button. No paragraph of instructions on that screen.
- **The enemy's card is its name, health, one line and its board.** The owner had the "How its
  board works" list and the sentence naming its new or moved pieces removed. Since 2026-12-12 its
  board never changes in a fight, and the one line is "It keeps this board all fight." (proposed).
  That is the card on a wide screen. In the one-screen phone fight
  (built 2026-12-12) the name and health are at the top and the one line is in the enemy's board at
  full size, opened by tapping the board or the name. *Still to come: an enemy's passive rule may
  take the line's place.*
- **The result of a fight is a dialog** (`resultView` and `resultDialog` in `fightscreen.ts`), over the
  dimmed fight screen once the fight has been shown; it says what the fight came to. "See the board" or Escape closes it
  (`resultClosed`, screen state in `appstate.ts`, not in the run) and the result stays at the top of the screen.
  A defeat's button is plain white: green is for good news.
- **An event shows the party's health by its choices** (the owner's words, 2026-12-12: "You need to be able to see your
  health at rest sites"): `healthMeter` in `runscreens.ts`, a bar like the fight's above the choices (and the outcome),
  on every event, a rest included; the strip leaves out its pill there. The browser walk checks it.
- **The end-of-run screen shows the floors, the numbers and the final board, not the map** (`endScreen`
  in `runscreens.ts`): three floor marks, one line, tiles, the buttons in the same card, then the board.
- **The Combat log keeps the whole fight, newest first** (the owner's choice), under a heading for each of
  the party's sparks ("Your spark 3", 2026-12-12: there are no rounds), the enemy's events in between in
  time order, and "You dealt 87, took 12." last (`logView` in `fightscreen.ts`). It is screen state
  (`State.log`), made on each device from the fight itself, played again from its start (`logFor` in
  `stage/player.ts`), so it is there after a reload and for a guest; a new fight starts it empty. On a
  phone it opens as a sheet over the bottom of the screen.
- **In a fight the party's board has no heading and no status line.** The owner had "Your board"
  and "The spark reaches..." removed from the fight screen. They are still shown while arranging
  (on a phone without the heading). Nor are there spare pieces, a "Take off" or a turn in a fight: once
  it begins nothing on the board can be moved (below).
- **On a wide screen the party's health is above its board, as the enemy's is above the enemy's**
  (the owner's request of 2026-12-11): before and in a fight, the stage's party card (`partyCard` in
  `stage/stage.ts`: the "Party" line with its tally and the health bar, made like the
  enemy's) has them at the top of the board's section; there is no separate party card. On a phone
  the owner chose the one-screen fight instead (2026-12-12): the same elements are laid out with
  both bars at the top (see above). Keep the ids `party-health`, `party-block`, `enemy-health` and
  `enemy-block`, and the stage's `setBar` and `setBlock`, which tests and tools look for.
- **Block is a blue bar on the health bar** (the owner's words, 2026-12-13: "Display block as a blue
  bar over top of the health bar"; the look is proposed, docs/DESIGN.md "Block as a blue bar on the
  health bar"). There is no block chip: each side's block is `.block-bar` (`#party-block`,
  `#enemy-block`) inside its health bar (`#party-health`, `#enemy-health`), riding on the bar's top
  edge in the block blue (`--block`, BLUE in `draw.ts`), as long as the block's share of full health
  (at most the bar), from the end the health fills from, with its number (`.n`) at the outer end,
  hidden while the side has none. `setBlock` sets it (from the full health `setBar` was last given);
  block flies to its far end (`blockPoint`). It moves as the health bar does, not under reduced motion.
- **The way back to the menu is the small button at the top left** (`menuButton` in `parts.ts`),
  on every screen in a run. The owner had the "Leave for now" button removed from the buttons at
  the bottom.
- The board can be arranged on the map and in the starting shop as well as before a fight
  (`canArrange` in `run.ts`). The party cannot set out from the starting shop while a player
  owns no piece, unless that player can afford nothing on their shelf with their own coins (the owner's rule; the
  exception is a proposal): `stillToBuy` in `run.ts`, which `leave` checks and "Set out" asks.
- **The pieces for sale in a shop are cards of one height on wide screens** (the owner's request): the
  `.shelf` grid in `style.css`, as tall as its tallest card, in every shop from 900px; on a phone each
  card takes its own height (the owner's choice, 2026-12-11).
- **The shop's "Sell pieces" is an open section of tiles, not an accordion** (the owner's request):
  one tile a piece (picture, name, a tag only when on the board or Fixed, a "Sell [coin] N" button),
  spare pieces first. `sellPanel` in `runscreens.ts`; online it shows only this player's pieces.
  It is left out while there is nothing to sell, as at the start of a run.
- **The app is split by job.** `app.ts` holds the state, the run and `dispatch`, playing together,
  and `render`, which picks the screen. It makes one `App` (`appstate.ts`) and hands it to the
  parts: `lobbies.ts` (menu, lobbies, settings), `fightscreen.ts` (arranging and the fight, which
  it lays out on the fight's stage, `stage/stage.ts`), `stage/player.ts` (showing a fight, from the
  cues of `stage/director.ts`), `drag.ts` and `tooltip.ts`. `runscreens.ts` has the map, rewards,
  events and shop. A part reads `app.defs` and `app.session` each time it needs them, because both
  change, and never keeps a copy.
- Plain language in everything the player reads.
- **Shared bits of screen live in `parts.ts`** (`icon`, `pieceName`, `connChips`, `keywordChip`,
  `pieceCard`, `messageLine`) and wording in `text.ts` (`effectText`, `resultText`, `list`). Use
  them instead of writing the markup or the sentence again.
- **The look is "Pop"**, chosen by the owner: flat bright colour, one dark outline colour
  (`--ink`), hard shadows, white cards on a blue ground, pill buttons, Fredoka. The tokens are at
  the top of `src/ui/style.css` and the top of `src/ui/draw.ts`. Text is either on the ground
  (white) or on a card (dark): use `--text` and `--dim`, which follow whichever it is, and keep
  text at 4.5:1 contrast or better. Do not use a player's colour or a connector's colour for text.
- **A piece's colour says what it does**, on both boards: the owner asked for red for damage and
  blue for block. Orange, purple and green for the rest are a proposal (`EFFECT_COLOR` in
  `draw.ts`; `mainEffect` in `content.ts` picks the effect). A new kind of effect needs a colour
  there. A player's colour is only a dot on their pieces, shown when several play. The owner also
  asked for tabs and sockets to stand out: tabs are filled and sockets banded in the connector's
  colour. A rainbow one (2026-12-13, the look proposed) is a gem-shaped knob (widest halfway out, flat tip) filled,
  or banded, with the three connector colours side by side across it: two gradients, `rainbow-across` and
  `rainbow-down`, kept once in the page by `rainbowDefs` (put in by `main.ts`, so a hidden picture never takes them
  with it); its chip is striped (a tab) or outlined (a socket) in the three colours, with a gem mark
  (`CONNECTOR_SHAPE`). A spark that comes in by a rainbow tab glows in the socket's colour (white, rainbow into rainbow).

## The board

One grid for the whole party: `boardWidth` cells wide, `rowsBase + rowsPerPlayer * players` tall
(`baseRows`), plus the rows gained in the run (`Run.rowsGained`: one after each of the first two
bosses, the owner's decision; the numbers are `afterBoss` in `content/run.json`). A gained row is
added at the bottom (`growBoard`), and the spark enters where it did on the board before any rows
were gained (`boardFrame`), so nothing on a board moves when it grows. Make a board with
`makeBoard(rules, hands, gained)` or `boardFrame`, never by working out a height yourself;
`rowsGainedBy(board, …)` reads the rows gained back off a board. Cells are x, y from the top-left,
0-based; the screens number columns and rows from 1.

A piece is a set of cells that always includes `[0, 0]`, its **handle**, plus jigsaw connectors
(`ports`) on outer edges. Each port is a `tab` or a `socket` of one of three shapes (`type`); the types `ember`, `tide`, `gale` are shown to players as Red, Blue and Green (`CONNECTOR_NAME` in `src/rules/types.ts`, used by the screens and the rules' messages).
**Rainbow connectors** (the owner's decision, 2026-12-13: "Wildcard connectors: some tabs and sockets are rainbow and link
with any colour; they show up more on pieces with two sockets"): a fourth `type`, `rainbow` (`PortType`, `RAINBOW`),
shown as "Rainbow" (proposed). A rainbow tab links with a socket of any colour, a rainbow socket takes a tab of any
colour, and rainbow links with rainbow: ask `linksWith(tab, socket)` in `types.ts`, never compare two types yourself
(`scan`, `canLinkAll`, the enemy's `openSlots` and `attach`, the bot's `openings` and `scripts/play.ts` all do). `Connector`
and `CONNECTORS` stay the three colours (leanings are by colour); `PORT_TYPES` has all four.
Some pieces of three or four cells have a second socket; a test keeps smaller pieces to one. `shapeOf(def, rot)` gives its cells after `rot` quarter turns clockwise.
**What a tab may face** (`scan` in `board.ts`): a socket it links with (`linksWith`: its colour, or either one
rainbow), an empty cell, and since 2026-12-12 the edge of the board or a flat side of another piece (the owner's
decision: the spark simply goes no further that way). It may not face another tab (a rainbow one neither) or a socket
it does not link with (proposed).
So a tab never needs somewhere to go; the board's margins (`MARGIN` in `draw.ts`) hold a knob at the edge.
**Tabs and sockets stay on the edges** (the owner, 2026-12-13): whole-square connectors, "Dot and ring" and "Shape keys"
were tried and reverted at the owner's word; making placing easier is to be found another way (docs/DESIGN.md): the
first way tried is the rainbow connectors above.
Pieces are placed by saying where the handle goes. `Placed.x, y` store the top-left of the
bounding box, so use `handleOf` and `placePiece` and do not do that sum by hand.

**Every piece a player meets is a copy with connectors of its own** (the owner's decision,
2026-12-11: connectors random per copy, in position and colour, leaning on pool and effect; the
number of sockets and tabs stays as designed). In `content/pieces.json` a piece's `ports` now say
only how many sockets and tabs it has: where they are written is used only by tests and other code
that uses a written piece as it is, and as the fallback below. `makeCopy` in `copies.ts` makes a
copy: a `PieceDef` with an id of its own (`<written id>~<n>`, `base` set to the written id), the
same name, cells and effects, and rolled `ports`: the same counts, on outer edges, none sharing an
edge, rolled again until `canStart` holds (turned some way, a socket takes the spark at the entry of
the smallest board, asked of `placePiece` and `pathOf`), falling back on `firstStartable`. A
content check proves every written piece has such a placing. Then some connectors are rainbow (`drawRainbows`, after
the places, before the colours; `rules.connectors.rainbow`, the owner's "About 1 in 6: roughly one piece in three has
one; pieces with two sockets get one more often", the numbers proposed): each connector `percent` (15) of the time,
but on a piece with exactly two sockets one of the two, never both, `twoSocketsPercent` (50) of the time; the same on
an enemy's copies (`attachCopy`: the socket at the open place takes the tab's colour unless it rolled rainbow, or the
tab is) and on rare pieces (`generateRare`, drawn last). With `rainbow` unset (the tests' rules) none are, and nothing
is drawn from the generator. A rainbow connector does not change a piece's strength (proposed: it is rolled per copy
and only helps placing). Each other connector's colour is drawn by
the pool's leaning (`connectors` in `content/classes.json`, or `rules.connectors.generic`) times the
main effect's (`rules.connectors.effects`). The numbers are proposals. **A copy's two sockets sit side by
side** (the owner's decision, 2026-12-12: "Sockets rolled side by side"): on the same side of the piece, on two
neighbouring cells (`socketPairs`, `rollPlaces`, `firstStartable`, and so the enemy's `attachCopy`), colours rolled
each on its own (proposed); a rare piece's extra sockets go down the west of its first column. A content check
proves every written two-socket piece has such a placing that can start a board.

- **Anything that puts a piece in front of a player must make a copy**: `copyOf` in `run.ts`, as the
  starting shelves (`shelfCopies`), shops, rerolls, fight rewards (the enemy's own piece too),
  events that give or offer pieces, and the event that copies a piece (a new roll) all do. A rare
  piece is one of a kind and is offered as it is.
- **Fewer repeats is off for offers and on for enemy boards** (the owner's choice, 2026-12-11: it
  came from misreading "There are too many duplicate pieces", which meant lookalike pieces).
  `fewerRepeats` in `content/run.json` is false, so offers draw as they always did; the code is kept
  as a switch: when true, every such draw first avoids pieces the receiving player owns, by base
  (`ownedBy`; a shop's shared stock avoids a piece only when every player who `mayTake` it owns
  one, `ownedByParty`), at the floor's sizes and then any size, and a reroll then avoids what it
  replaces (`avoiding` in `run.ts`). A new way of offering pieces should still go through
  `avoiding`. An enemy's board holds one of each piece unless nothing else fits (`foe.copies`, 1).
- **Ask `baseOf(id)` which piece an id is.** Class (`classOfPiece` does it for you, so `mayTake` and
  "For a Keeper" see through a copy), whether a shelf or an enemy's board already has one, an
  enemy's own pieces, prices by size: all go by the base. Never compare a copy's id with a written id.
- The run keeps its copies, and its rare pieces, in `Run.generated`, and `prune` forgets those that
  nobody owns or is offered. So anything that looks pieces up in a run must use `runDefs(run,
  content)`, as `app.ts` does (`app.defs` to the screens), not the written `defs` alone. `shapeOf`
  caches by the definition object, not its id, since copies from two runs can share an id.
- A starting shelf must also pass `shelfStarts`: some attack, block piece and two-tab piece on it
  link up on the smallest board (an exact search, `canLinkAll`). A shelf that fails rolls its
  connectors again (`connectors.shelfTries`), the same pieces.

Rare pieces are not in `content/pieces.json`. They are generated from a seed (`generate.ts`), with
connectors of their own, and are not rolled again. `dealAll` in `deal.ts` deals copies, and a rare
piece, for the single-fight check (`npm run sim`); a run does not use it.

Strength follows rules the owner set (more inputs stronger, more outputs weaker, no output
strongest, complex shapes stronger). Tests in `tests/content.test.ts` enforce them for written
pieces of the same size, so a new or retuned piece may need its numbers adjusted to pass.
*Changed 2026-12-12 (built): these rules hold for plain pieces only; the set-up and payoff pieces
that read the spark's path (`readsPath` in `strength.ts`) are priced by what they do alone, and the
strength tests leave them out.* *With the spark timers (2026-12-12) block lasts the whole fight: every
block amount was multiplied by 0.6 and a point of block counts 5/3 in `pieceStrength`, a bash's percent
8/5, a point of burn 2 (proposed), so pieces kept their strength. A piece's cells now also cost its
branch a beat each of every spark.* **Big pieces hit harder** (the owner's answer of 2026-12-13, "price speed
in"): `pieceStrength` divides a piece's amounts (`SPED`: damage, block, burn and the like, not counts, percents
or a smash) by its speed percent, 100% + 25% (`SPEED_PERCENT`, proposed) for every beat after the first that
the spark takes to cross it (`beatsOf`, its widest spread), so written big pieces carry bigger numbers
(`generate.ts` raises rare pieces' amounts the same way). A new big piece needs its amounts raised to match.

**Path-reading pieces** (the owner's answer of 2026-12-12; how they work is proposed, docs/DESIGN.md
"Path-reading pieces"). `playFight` keeps a **record of each spark** for each side (`Fired` in `types.ts`,
`Played.record`; in `fire`, `walk.record`): every firing in order, with its main effect and every kind it
landed (an ignited burn included), owner, branch (`branchesOf`: the stop where its branch began), hits
landed, whether the spark looped back into it and whether an echo doubled it. Fresh each time the side's
spark starts again (`freshSpark`). Set-ups
mark the pieces after them on their branch (the stops the spark reaches through them, `isBefore`):
`ignite` (each attack after it also adds that much burn, raised by Charge), `prime` (the first attack
after it deals ×2), `barb` (each block piece after it also hits for that percent of its block; a percent,
not raised by Charge). Payoffs: `per: { count, amount }` on damage or block, "+N per …" what it counts as it
fires (`PerCount`: burn, block, attack, steal, backlash, hit, twice, wall; `perCount` in `fight.ts`), scaled
on an enemy's board like `grow`; and `alone` on damage (×2 while no other piece stands in its columns).
Ignite, Prime, Barb and Alone are keyword chips; a payoff's words are `PER_WORDS` in `text.ts`. A content
check refuses a payoff with nothing to count among the pieces its players can be offered
(`payoffProblems`, `SETS_UP` in `content.ts`). Each class has a **signature piece** (`signature` in
`content/classes.json`), always for sale on its players' starting shelves until they own one (the owner's
decision, 2026-12-12; `drawShelf` in `run.ts`).

The spark's path (`pathOf`, in `board.ts`) is depth-first from each source, in through a socket and out
through the piece's tabs in the order its `ports` list them (for a copy, the order they were rolled). Each socket takes the spark
once a spark and a piece fires each time one does, so a two-socket piece can appear twice in the
steps (a loop) and nothing can fire without end. That order is part of the rules: changing it changes
which branch fires first, when two are reached at the same moment. Each stop (`Visit`) says the cell
it was entered by (`entry`) and the cell of the piece before that it left from (`exit`), for the timing below.

## Fights and the enemy's board

Both sides have a board (`Fight.board`, `Fight.foe`), and **a fight has no rounds** (the owner's decision of
2026-12-12, "Separate spark timers"; docs/DESIGN.md has the owner's words): each side's spark sets off at beat 0
and, as soon as its last branch has crossed its last piece, starts again from its entries, on its own timer,
until one side falls. Nothing on either board changes in a fight, so a side's spark always takes as long
(`sparkLength`, at least `rules.fight.leastBeats`) and a shorter path fires more often. `playFight` in `fight.ts`
plays the whole fight at once (or up to a beat, `until`, for tests and the automated party) and returns the fight
as it ended (`result`, `beats`, `sparks`, `tired`), every event in time order (`FightEvent`: `spark` as a side's
spark starts, `piece`, `fatigue`, `result`), and the record of each spark. `beginFight` (the run, and the action)
starts the fight and plays it; `openingFight` is the fight as it would begin, for the arranging screen; the fight
keeps the health each side began with (`Fight.start`) so `fightAtStart` gives it back for the screens, and played
again it comes out the same on every device. Inside a spark the spark goes by distance (the owner's choice):
inside a piece it spreads from the cell it came in by,
a beat a cell (the owner's decision of 2026-12-12, "Spread from the socket"), and a branch leaves when
the spread reaches its tab: a piece is reached the beats after its parent that the parent's cells
from entry to that tab take, both counted, by the shortest way through the parent's own cells, side to
side (`crossing` in `spread.ts`; one cell is 1 beat, so a tab beside the socket sends its branch sooner).
A piece's `takes` is the spread to its farthest cell (`spreadOf`). A piece fires when its spark reaches
it (`reachedAt`). At one moment, sparks that start again come first (the party's, then the enemy's), then
pieces (the party's first, and on one board in the order of its path), then fatigue. The details of the
count are a proposal. Piece events carry `time` (from the start of the fight), `takes` and their side's
`spark`, which the stage's director (`stage/director.ts`) uses to keep the sparks' time. Every effect lands
as its piece fires (the owner's rule), so block only stops later hits, and the fight ends the
moment either side reaches 0. **Block lasts the whole fight** (decided): only hits use it. **Other
effects last a number of sparks** (decided; the numbers are proposed, `rules.fight.lasts`): what lands on a
side (weaken, expose, jams, cuts, severs, staggers) until that side's spark has started again `landed` times,
what a side gives itself (thorns, wards, echoes) until its own has started again `own` times (both 2: the
owner's answer of 2026-12-13, "they last through the target's next whole spark", for `landed`; `own` proposed;
the tests' rules keep 1). **Burn** (decided) is stacks on a side: each time its spark starts again it takes
that much, which then halves; block stops it and is used up by it like any hit (the owner's answer of
2026-12-13), but it is not a hit for wards, weaken, expose or thorns. Charge, each socket's one firing, the record,
Ignite, Prime, Barb and the guards that stop a smash are for one spark of their side; `grow` is "+N per spark".
Countdowns (`fuse`) count their side's sparks, kept inside `playFight`. Put any new state of a fight there,
so a saved or sent fight plays the same. Lasting was retired (2026-12-12). Fights are tuned so a good board
wins an ordinary fight in about 15 to 25 seconds at normal speed (proposed; a beat is `PIECE_BEAT`, 480 ms,
in the director). A piece
means the same on either board: damage goes to the other side. Charge raises a piece's amounts, but
not a bash (the owner's rule, 2026-12-11): its percent of the block stays as written, and the Charge
line and the fight's log leave it out (`raisedByCharge` in `fight.ts`, `chargeLine` in `text.ts`).
`resolveChain` is one board's spark on its own, for drawing and tests.

**Fatigue** (the owner's rule, 2026-12-11; by time since 2026-12-12, decided: "after about 30 seconds of fight at
normal speed, both sides start losing a growing share of their health every few seconds") ends a fight that has
stalled: from a beat set by the enemy's tier, and every few beats after, `playFight` takes a share of each side's
full health from it, the enemy's first, and the share grows each time (`fatigueShare`, `fatigueAmount` in
`fight.ts`). It is not a hit. The numbers are `fatigue` in `content/run.json` (`fromBeat` by tier, 0 for none,
`everyBeats`, `percent`, `percentPerTick`; proposed); `beginFight` copies them into `Fight.fatigue` (`fatigueFor`
in `run.ts`), so a fight keeps them, and a fight without the field has none (it ends at `rules.fight.mostBeats`,
lost by the party). The fight screen shows the Fatigue chip from the moment it starts (`fatigueOn`, `Fight.tired`;
while the fight plays the player shows it at the first `fatigue` cue).

A jam or a cut is an effect of a piece (`{kind: 'jam' | 'cut', line: 'columns' | 'rows'}`) and
lands on the other board in the columns or rows where the piece stands on its own. A piece in a
jammed column or row does not fire; a piece in a cut one fires with no Charge. The owner found
the word "cut" confusing, so what players read describes both without the words. Each enemy has
at least one piece only it has (`unique` in `content/enemies.json`, marked `enemy` when loaded) and
a `pool` of ordinary ones. Unique pieces are in `defs` but not in `content.pieces`, so they are
never dealt, sold or given by events; they are won from that enemy.

What a piece does is its `effects` (`Effect` in `types.ts`). To add a kind of effect: give it a
case in `fire` and in `playFight` (`fight.ts`), a weight in `pieceStrength` and a check in
`pieceProblems` (`content.ts`), words in `effectText` and `resultText` (`text.ts`), an
icon in `icons.ts` (drawn on the piece by `glyphs` in `draw.ts`), a piece in `tests/helpers.ts` and a test. An
effect must work on either side's board. A new written piece has to keep the strength tests
passing: the simplest way is to give it the same strength as existing pieces of its size,
connectors and shape. About a third of the written pieces must have two tabs or two sockets (a
test counts them), so a batch of new pieces needs some of each.

**Threats** (the owner's answers of 2026-12-12; how they work is proposed, docs/DESIGN.md "Threats").
A threat is a piece with an aimed effect (`isThreat`, `AIMED` in `strength.ts`): a `smash` (one heavy
hit that block softens as any hit (the owner's answer of 2026-12-12), stopped entirely by a guard: a piece of the
opponent's in its lines with a block or ward effect that has already fired in its side's current spark; not raised by Charge), a
`sever` (the opponent's first piece still to be reached in its lines fires as usual, and every piece below it on
that branch fires with no Charge: "Sever only slows it", the owner's answer of 2026-12-12; a cut drains the pieces
standing in its lines, a sever the rest of a branch wherever its pieces stand, `ChainStep.broke` 'sever'),
a jam or a cut. A piece with `fuse: N` is a countdown: it waits N sparks of its side (crossed, passing its
Charge on, `skipped: 'fuse'`), fires, and starts again; one that is due and does not fire stays due.
An enemy keeps `rules.foe.threats[tier]` of its own threat pieces on its board (`Fight.foeThreats`,
set by the tier it is met at; 0 in a run's first fights) and none of its other threats. Its board never
changes in a fight (the owner's decision of 2026-12-12: "Never during a fight"), so its threats and the
marks on the party's board stand for the whole fight. With `rules.foe.aim` on, a threat goes where its lines hold the
most of the party's cells (a smash: the fewest guards first; `aimScore`); the opening board aims at
the party's board as it stands when the party meets the enemy (`startEncounter`). An enemy's
smashes and heavy pieces are at `Fight.threatPercent` (`tiers.*.threatPercent` a player in
`content/run.json`, `threatStrength` in `run.ts`), not its strength percent; `effectsAt` takes it, so
the tooltip says what it does. In the first fights every enemy puts down the big plain hit,
`earlyFights.bigHit` in `content/run.json` (a `heavy` plain damage piece, never offered). To add a
threat: give an enemy's own piece an aimed effect (and `fuse` for a countdown); a boss needs a
countdown threat of its own, and with threats on every enemy needs one (`runProblems`). Without
`foe.threats` (as in the tests' rules) an enemy builds its board as it always did.

The owner wants players to heal at rest sites or after a boss, not with pieces. `heal` and
`leech` are still in the rules, but `contentProblems()` refuses them on any piece a player can be
given: only a boss's own piece may heal, and such a piece is never offered after beating the boss. The owner also decided that
shops stay heal-free (`shop.heal.percent` in `content/run.json` is 0, which hides the shop's heal)
and that some events can offer healing; three of the ten do. Do not add an effect that restores
health, and do not turn the shop's heal back on.

`foe.ts` builds an enemy's board from a seed (`makeFoe`) once, when the party meets it; it never changes in the
fight (`changeFoe` was removed on 2026-12-12). Every piece on it is
on the spark's path. Every piece it adds is a new copy rolled to fit where it goes (`attachCopy`):
a socket turned to face the open place, with the shape of the tab there (any at an entry), the
rest rolled with the effect's leaning only, since an enemy has no class. A rare piece made for the fight goes down as it is. The copies are kept on the board
itself (`Board.defs`), which `defOf` reads first and `runDefs` merges, so they go with the fight;
"never two of the same own piece" and "at most `foe.copies` of an ordinary one" (1, in
`content/rules.json`; tests' rules keep 2) count by `baseOf`. A second copy goes down only when
nothing else fits; for the opening board, which must reach its number of pieces, a copy that
leaves room to grow comes before a piece that closes the board off (`roomFirst` in `grow`).
**The enemy's board is always the size of the party's**, rows gained included: `makeFoe` takes the
rows gained as its last argument (`startEncounter` passes `Run.rowsGained`; `startFight`, when it
lays the board out itself, reads them off the party's board). `contentProblems()` checks that every enemy can lay out a board
for every party size and every height it can meet on the floors where it appears (`rowsGainedOn`),
so a change to a pool can fail the content test. The enemy's pieces are a percent as strong as
written (`Fight.foePercent`), set by tier, floor and stop, mode and party size in `run.ts`. Against a bigger
party an enemy has its one-player health and `enemyHealthExtraPlayerPercent` of it again for every player beyond
the first (22 in `content/rules.json`), and its pieces are `foe.strengthPerExtraPlayerPercent` (12) points
stronger for each: tuned so parties win a little more often than a lone player, about 40–50% (the owner's
answer of 2026-12-13; eased for parties the same day, "Ease enemies for parties"; the numbers are proposed). Every
amount (health 200 a player, damage, block and the rest) was multiplied by 5 on 2026-12-12 (the owner's
decision) so that this percent, not the least a hit can do (1), decides how hard an enemy hits; the
strength rules' weights in `strength.ts` were multiplied with them. `atStrength` and `effectsAt` in `fight.ts` hold that scaling for both `fire` and
the screens, so what an enemy's piece says it does is what it does. In a run's first few fights (the owner's rule) an
enemy builds its board only from its simple pieces and none of its own: `earlyFights` in
`content/run.json` holds how many fights and what counts as simple (`isSimple` in `strength.ts`); `startEncounter`
decides it into `Run.encounter.early`, the fight keeps the rule in `Fight.foeSimple`, and `makeFoe` takes it. Fight rewards (`fightOffers`) follow the owner's rule: one piece from the
beaten enemy's pool, always one of the pieces only it has (a new copy, not the one on its board); one from the pool of the player's
class; and one generic piece. A rare piece made for the fight is offered as a fourth (a proposal). Taking none
(`pickReward` with `choice: null`) is "Skip" and pays `rewards.skipCoins` coins to the player who skipped, for an event's
offer of pieces too (the owner's word and "about 10"; the rest a proposal). After a
boss, the enemy's own place never offers a piece that heals (`heals` in `strength.ts`); with none
left it is a generic piece. So the content check lets only a boss's own pieces heal.

## Playing together

`src/net/` is not rules and not screens. `host.ts` is plain logic with tests: seats, who may do
what, and the steps that wait for every player (`needsEveryone` in `action.ts`). `link.ts` carries
messages over PeerJS (WebRTC, found through PeerJS's public broker by invite code) or, with
`?net=local`, over a BroadcastChannel between pages in one browser. `session.ts` is what `app.ts`
talks to. The host's device runs the rules; guests send actions and are sent the run.

To check it without the internet: `?net=local` with two pages in one browser context, or a local
PeerJS server (`npm i peer` somewhere outside the repo) and `?peer=127.0.0.1:9000`. `?seats=3`
plays three seats on one screen with no network.

## The run

`src/rules/run.ts` holds a run as plain data (`Run`) and pure functions that each return a new
run: `createRun`, `travel`, `arrange`, `beginFight` (which plays the fight to its end), `finishFight`,
`pickReward`, `chooseEvent`, `buy`, `sell`, `reroll`, `buyHeal`, `freePiece`, `leave`. `createRun`
returns a run in the starting shop on floor 1; leaving it goes to the map. `applyAction` in
`action.ts` calls these for the screens and the host, and nothing else changes a run. A run carries its own fight, so it can be saved at any point and,
later, sent between players. Every function takes a `Content` bundle (rules, run rules, pieces,
enemies, events); the app passes the real one from `content.ts` and the tests pass a small fixed
one. Randomness comes from the run's seed and its `draws` counter (`rngOf`), never from elsewhere.
Each player has coins of their own, `Run.purses` by seat (the owner's decision, 2026-12-11): what a
fight or an event pays goes to each player, and an action is paid by the player it belongs to
(`seatOf` in `action.ts`: the buyer, the player rerolling, the owner of a piece sold or freed), never
by another. An event's cost needs every player to afford their share (`cannotPay`). The screens show
the coins of the player on the device or acting (`coinCounter` in `parts.ts`); `partyCoins` is the total.
A change to a run's shape bumps `RUN_VERSION` in `run.ts` (14), the one constant that `Run.version`,
`appstate.ts` and `session.ts` read.

**Words.** A **floor** is one of the three big parts of a run, and only that (`Run.floor`, from 1;
`content/run.json` `floors`, one entry a floor with its boss). A **stop** is one row of a floor's
map (`RunMap.stops`, `MapNode.stop`, `MapRules.stops`, `minStop`; `stopOf(run)` is the stop the
party is at, from 1, and the boss is the stop after the last). A board's **rows** are rows of cells.
Players read the same words: "Floor 2 of 3", "Stop 5 of 6", "Boss" (`whereText` in `text.ts`).
Do not call a row of the map a floor. A hard fight is an **Elite** fight to players (the owner's words, 2026-12-12:
"Instead of hard fight, say elite"): "Elite" on the map and its legend (`KIND_NAME` in `runscreens.ts`), "Then an
elite fight, …" (`parts.ts`); the code already says `elite`.

A run is three floors (the owner's decision, 2026-12-11), each ending in its boss, in the order of
`floors` in `content/run.json` (Rust Colossus, Mirror Warden, The Unraveller; the order is a
proposal). `Run.map` is the current floor's map only (`map.ts`): stops of places with `next` links
to the next stop, then the boss. It is made from the run's seed and draws when the floor begins, so
a run is the same for a seed. The owner wants it drawn from the bottom up: stop 1 is the bottom row
and the boss is at the top. `finishFight` after a boss that is not the last calls `climb`: the
party is healed (`afterBoss.healPercent`, 100 as a proposal; healing after a boss is the owner's
rule), both boards gain a row (decided), up to `mostRows`, the next floor's map is made, and then
the party chooses pieces as after any fight. `bossPrize` says what that will bring and
`Run.climb` what it brought, until the party travels, for the screens. Beating the last floor's
boss wins the run. A floor in `floors` can let an earlier boss in as an elite fight (`alsoHard`,
`enemiesFor`). An ordinary or elite enemy can be kept to some floors (`floors` in
`content/enemies.json`; unset, every floor): `enemiesFor` picks by it, and the content checks lay
out its board only at the heights of those floors, and from simple pieces only if it can be met in
the early fights there (`winsBefore`); `floorProblems()` refuses a floor that does not exist and a
floor left with no ordinary or no elite enemy. Numbers for the map (`laterFloors` sets other limits for floors 2 and 3), enemy
scaling by stop and floor (`tiers`; the boss tier has no per-stop step, since a boss is met only at the top of its floor), piece sizes by floor and stop (`rewards.sizeWeights`),
rewards, the shop and the two modes are in `content/run.json`; `floorProblems()` checks them. Events are data in `content/events.json`: choices made of small effects
(`EventEffect`). Event amounts are per player. The text describing a choice is built from its
effects in `src/ui/parts.ts`, so add a line there when adding an effect.

Classes are data in `content/classes.json` (`ClassDef`: a `pool`, and no starting pieces). Each
player chooses one in the lobby and `Run.classes` holds them by seat. The owner decided that each
class has its own pool, offered in rewards beside the generic pieces everyone is offered, and
(2026-12-11) that a class has no default deck: a run starts in a shop. Which classes, which pieces
and the rest are proposals (see docs/DESIGN.md). A piece in a class's `pool` is that class's; a
piece in no pool is generic (`classOfPiece`, `genericPieces`). No player is ever given another
class's piece: use `mayTake` and `piecesFor` in `run.ts` when adding a way to gain pieces.
`runProblems()` checks that no piece is in two pools and that each class, from its own pool and
the generic pieces, can be offered everything `SHELF_NEEDS` asks of a starting shelf (an attack, a
block piece, by `mainEffect`, and a piece with two tabs), and that a class's `signature` is in its own
pool. So a change to a pool can fail the content test. `mainEffect` and `pieceStrength` are in `strength.ts`, so the run's rules can use
them.

Two modes, chosen when a run starts (`Run.mode`): `free`, and `fixed`, where a piece that has been
through a fight on the board cannot be moved again, between fights, until a shop frees it (`Run.locked`). The owner
asked for both modes; how `fixed` works in detail is a proposal (see docs/DESIGN.md). In `free` ("Pieces can move")
the board can be rearranged freely between fights.

**Nothing on the board changes once a fight begins** (the owner's decision of 2026-12-12: "pieces cant be moved during
combat ever"), in either mode: no piece is put down, moved, turned or taken off in a fight. There are no
adjustments (no `adjust`, `fightAdjust`, `movesLeft` or `adjustmentsPerRound`, and no `adjust` action; `RUN_VERSION`
went to 13). The board is arranged before the fight, on the arranging screen where the enemy's opening board is shown
(proposed reading: the owner said "during combat"). Since 2026-12-12 the enemy's board never changes either (decided).
The fight screen has no spare pieces, no "Take off" or turn, and a tapped piece's card only says what it does; the
browser walk checks that. The automated party (`scripts/play.ts`) arranges only before a fight, and the choice
report has no "adjusting" decision. The owner's next words (22:53), each side's spark restarting on its own timer
instead of rounds, are built: see "Fights and the enemy's board". The fight starts from the arranging screen's
"Fight" button and plays to its result by itself; online, the host plays it and sends it with its events, and
nothing waits on every player until its result. A reload while a fight is shown goes straight to its result
(proposed). `RUN_VERSION` went to 14.

Spare pieces cost nothing to keep, and the board grows only after a boss, by one row, twice in a
run (the owner's decision, 2026-12-11). Collections grow much faster than that, which is meant: the
owner wants board space to be the constraint late in a run. Do not add other ways for the board to
grow without asking.

# Co-op chain game: design notes

Status: early concept, started 2026-12-05. A prototype exists with a short run: a map, fights, events, a shop and a boss, in two modes (see "The prototype"). It is played on one screen; there is no online play yet. No final name yet; the repository is called chain-track, a name left over from the first version. "Decided" means the designer has said so. "Proposed" means Claude suggested it and it has not been confirmed. Numbers are placeholders.

## The game in one paragraph

An online co-op roguelite for up to 4 players. Between fights the party arranges shaped pieces on one shared board, as in an inventory-management game. Pieces have connectors and only link up in certain ways, so arranging is a puzzle. In a fight a spark runs through the linked pieces by itself and each piece fires as the spark reaches it. Fights run in rounds: the enemy shows what it will do next, the players make a few adjustments to the board, and the spark runs again. A run is a branching map of encounters with randomized rewards and lasts 1 to 2 hours.

## Pillars (decided)

1. **Online co-op for up to 4 players.**
2. **Run-based roguelite with randomized rewards**, for replayability.

These two come first when other choices conflict with them.

## Decided so far

### Run
- Runs last roughly 1 to 2 hours.
- A branching map of encounters, in the style of Slay the Spire.
- Randomized rewards.
- **Each player's starting pieces include one piece with two outputs and one with no outputs** (2026-12-07). Which pieces make up each set is proposed; see "The run in the prototype".
- **The map is climbed from the bottom to the top** (2026-12-07): the start is the bottom row and the boss is at the top.
- **Players can see the board while on the map, at a rest, in a shop and at an event** (2026-12-07). The prototype shows it under "Look at the board" on each of those screens. On the map it can be rearranged as well (see "The board"); at a rest, in a shop and at an event it can only be looked at.
- **A map, encounters, events and a shop, taking the three earlier games as inspiration** (asked for 2026-12-06). What was built is under "The run in the prototype"; its details are proposed.
- **Two game modes** (2026-12-06): one where the pieces on the board cannot be moved, and one where they can. How "cannot be moved" works in detail is proposed; see "The two modes".

### The board (decided 2026-12-06, replacing the track)
- **Pieces are 2D shapes that connect with each other**, and the game should feel like inventory management.
- **The spark follows connections.** It enters at one edge of the board and travels from piece to piece through matching connectors. The path is the firing order. A piece the spark never reaches does not fire.
- **One fully shared board.** Everyone places their shapes anywhere on a single board.
- **Loops are a real strategy, but they must not trigger without end** (2026-12-06).
- **Some pieces have more than one output. Some powerful pieces have more than one input** (2026-12-06).
- **There should be plenty of pieces with several inputs and/or outputs, and some pieces with no output** (2026-12-06).
- **Strength follows the connectors** (2026-12-06). A piece with more than one input is stronger, because it is harder to place. A piece with more than one output is weaker, because it splits the flow and lets more other pieces fire. A piece with no output is the strongest, most of all if it has several inputs.
- **The more complex the shape, the stronger the piece** (2026-12-06).
- **Rare pieces with odd shapes**, continuous and no more than 8 squares in area (2026-12-06). The designer's idea, put as a "maybe": big pieces have randomly generated shapes, and their effect is multiplied by a coefficient based on how complex the shape came out. The prototype does this.
- **By the end of a run, board space should be a constraint** (2026-12-06): a party should hold more than it can place.
- **The shapes are like jigsaw puzzle pieces** (asked for 2026-12-06, after the first 2D build looked like plain blocks with markers).
- Pieces are arranged between fights and fire automatically.
- **Placing pieces on the board is drag and drop** (2026-12-07). In the prototype a piece is dragged from the spare pieces to a cell, from cell to cell, or back to its owner's spare pieces. Turning is still a button: tap the piece, then Turn. Tapping a piece and then a cell still works as well.
- **Right click while dragging rotates the piece** (2026-12-07): a quarter turn clockwise each click. This is for a mouse; with a finger, turning is still the Turn button.
- **There is no undo button** (removed at the designer's request, 2026-12-07). A piece put down in the wrong place is moved again; in a fight that costs another adjustment.
- **Pieces have a hover tooltip** (2026-12-07). With a mouse, resting the pointer on a piece shows its name, owner, size, connectors and effects, and for a piece on the board when it fires and at what Charge. It works on the board, among the spare pieces and on the small pictures of pieces owned. A finger has no hover; tapping a piece shows the same facts.
- **Right clicking a piece that is on the board removes it** (2026-12-07): it goes back to its owner's spare pieces. In a fight that costs an adjustment, like any other way of taking a piece off. With a finger, drag the piece back to the spare pieces or use Take off.
- **The piece in hand moves smoothly and a ghost of it sits on the grid** (2026-12-07, after the first version snapped the piece itself to cells and felt sticky). The ghost shows the cell the piece would land on.
- **Nothing marks where a piece may go; the player works that out** (2026-12-07). The green circles on legal cells are gone. In the prototype the ghost appears on any cell, whether or not the piece fits there, and a drop the rules refuse says why. Whether the ghost should also stay silent about fit is Claude's reading of this, not something the designer said.
- **Players can place pieces while on the map** (2026-12-07), not only just before a fight. In the mode where pieces stay put, a piece put down on the map can still be moved until a fight begins with it on the board.

### Combat
- **Fights run in rounds.**
- **The enemy shows an intent each round**, as in Slay the Spire.
- **Some intents target the arrangement itself.**
- **Players get a few adjustments between rounds.**
- **No active abilities during playback.** Nothing is pressed while the spark runs.
- **No summary of whether the enemy will damage the party** (2026-12-07): the players work that out from the enemy's move and their own block. The prototype used to say "You take nothing" or "You lose 12", and "This loses the fight"; both are gone.

### Carried over from the track, and still wanted unless the designer says otherwise
These were decided for the track on 2026-12-05. The prototype keeps them in 2D form.
- **Three connector types to start.**
- **Unbroken runs build power.** Each piece along the path adds to a counter (Charge) that strengthens the pieces after it.
- **Connectors that meet must match.** On the track every touching pair of pieces had to match. On the board a tab must fit the socket it points at (see "The prototype").

### The look (decided 2026-12-06)
- **The art style is "Pop".** The designer chose it from four mock-ups of the fight screen (Runeglass, Tabletop, Field Notes, Pop). Pop is flat and bright: pieces in solid colour with thick dark outlines and hard drop shadows, white cards with the same outline, pill-shaped buttons and counters, and rounded chunky type. The mock-ups, with Pop carried over to the map, the shop and an event, are on a design canvas: https://claude.ai/artifact/PRSf1Xp9pXah6nLZa5263q
- The values are proposed, not decided: type Fredoka; outline #14142b; background blue #3b4be0; board navy #1b1f5e; player colours yellow #ffd23f, pink #ff8fb8, lilac #b79cff and cream #f4f1e6; connectors Ember #ff5a1f, Tide #19a7f0, Gale #1fbf6b; the main button mint #7df2a8.
- **It uses more of the screen on a computer monitor** (asked for 2026-12-07). On a phone every screen is one column. From 900px wide there are two: in a fight the board and spare pieces on the left, and the enemy, the party and the buttons on the right, where they stay in view; the board and the map grow to fit the window's height.
- **The prototype uses this style** (since 2026-12-07) on every screen. How it is applied: text is white on the blue ground and dark on white cards; a piece the spark reaches is solid with a hard shadow, one it does not reach is faded with a dashed outline; a linked tab has a white rim; a cut is a dashed white line; a jam is red hatching; a button that cannot be pressed is flat and grey.

### Building it
- **A TypeScript web app on GitHub Pages**, with the rules kept separate from the screens. It can be played on a phone, and the rules can carry over if the game moves to Godot.
- **Repository**: https://github.com/evan-rawson-software/chain-track
- **Prototype changes go straight to `main` and deploy**, without asking first.

## The prototype

Play it: https://evan-rawson-software.github.io/chain-track/

A short run for 1 to 4 players, all played on one screen: a map of 8 floors and a boss, with fights, events, shops and rests, in either of the two modes. A practice fight against any enemy with a full set of pieces still exists for testing, but the designer had it taken off the menu (2026-12-07); `?practice` in the address shows it. No online play yet. The first question it was built to answer still stands: is arranging the board, then repairing it round by round, fun? The run adds a second: does a collection that outgrows the board make for good choices?

Everything below was chosen by Claude to make the prototype playable. **All of it is proposed, none of it decided.** The numbers live in `content/*.json`.

- **Board:** 8 cells wide. 4 rows for one player, plus 2 rows for each further player (8 by 6 for two).
- **Spark:** enters from the left edge at a marked row. Three or four players get two entry points.
- **Pieces:** 49 written shapes of 1 to 4 cells, plus generated rare pieces of 5 to 8 cells. Bigger shapes have the bigger numbers. Each piece can be turned in quarter turns.
- **Tabs and sockets:** each piece has a socket (a notch) and usually one or more tabs (knobs that stick out). A socket is an input and a tab is an output. Of the 49 written pieces, 13 have two or three tabs, 9 have two sockets (none smaller than three cells), 8 have no tab at all, and 22 are plain with one of each. They come in three shapes: Ember is pointed, Tide is round, Gale is square. Each also has its own colour.
- **The look:** each piece is drawn as one continuous puzzle-piece outline with rounded corners. A tab is a knob on a narrow neck; a socket is the matching cut-out. (The designer asked twice for this, the second time for "closer to puzzle piece shapes".) Pieces are still built from square cells underneath.
- **Fit:** a tab fits a socket of the same shape, and then the two pieces are linked. A tab may also point at an empty cell. A tab may not press against a flat edge, another tab, a socket of another shape or the edge of the board. A socket may face anything.
- **Path:** the spark comes in through a piece's socket and goes out through its tabs. A piece with no tabs ends its branch, and hits harder for its size in return. A piece with two or three tabs splits the spark, which follows one branch to its end before the next.
- **Loops:** each socket takes the spark once a round, and a piece fires every time one of its sockets takes it. A two-socket piece therefore fires a second time if the spark is led back round into its other socket, with whatever Charge was built on the way round. Then the loop ends, because the sockets after it are used up. Nothing can fire more often than it has sockets. The second socket can also be fed by another branch of a split, with no loop at all, and the piece still fires twice.
- **Making a loop:** Monsoon, Meteor, Cyclone, Forge and Whirlpool each have their tab and their second socket one above the other on the same side. Three 2-cell hooks (Riptide, Backdraft, Recoil) take the spark in and send it straight back, so one hook of the right shapes closes a loop. Longer loops can be built from ordinary pieces. Each player is dealt one 3-cell and one 4-cell piece, and 9 of those 16 pieces are two-socket.
- **Strength of the written pieces:** set by hand to follow the decided rules, and held there by tests that compare pieces of the same size. Roughly: a plain piece is worth 4, 10, 20 or 28 for 1 to 4 cells; no tab multiplies that by about 1.75, two tabs by 0.7, three by 0.5; a second socket by about 1.4; and an L, T or zigzag outline adds 15% to 30% over a bar or square. The strongest written piece is Cataclysm: 4 cells, two sockets, no tab, 60 damage.
- **Rare pieces:** each player has a 50% chance per deal of one extra, rare piece, marked with a star. It is generated from the deal's number: a random continuous shape of 5 to 8 cells with no holes, at most 4 by 4, with one to three sockets and up to three tabs. Its strength is worked out, not chosen. It starts at 6 per cell. Then one percentage is added up: 8% for every corner in its outline beyond the 4 of a plain block, 40% for each extra socket, and by tabs +75% for none, nothing for one, -30% for two and -50% for three. The result is capped at 120, twice the strongest written piece. Those numbers are in `content/rules.json`. (At first the bonuses multiplied each other, and one piece came out near 190.)
- **Charge:** each piece on the path adds 1 for the pieces after it on its branch. Each of the first 4 points adds 20% to a piece's amounts, each of the next 4 adds 10%, and each point after that adds 3%. So Charge 4 is +80%, Charge 8 is +120% and Charge 20 is +156%. (Until 2026-12-06 every point added 20%, which ran away on long paths.) One long path through everybody's pieces is therefore worth more than several short ones, which is the main reason for players to link their pieces together.
- **Effects:** damage (sometimes several hits), block, heal, weaken (lowers the enemy's attack this round) and extra Charge. One piece is **anchored**: jams do not stop it.
- **Health:** one shared pool, 30 per player. Block lasts for the round.
- **Adjustments:** 2 per player per round. One adjustment moves and turns one of your own pieces, or takes it off the board. The screen lets this be set from 1 to 4.
- **Spare pieces:** every piece not on the board. There is no limit yet.
- **Deal (practice fight only):** each player gets 7 random written pieces (three of 1 cell, two of 2, one of 3, one of 4), and sometimes a rare piece as well. In a run, pieces come from a starting set and from rewards.
- **Intents that target the board:**
  - **Jam** a column or a row: a piece touching a jammed cell does not fire, and the spark leaves it with no Charge. Jams punish big pieces and long paths through the jammed line.
  - **Cut** between two columns or two rows: Charge resets for a link that crosses the line. One piece lying across the cut is safe, so cuts reward big pieces.
- **Other intents:** attack, guard (blocks the next chain's damage), thorns (the party takes damage per hit it lands) and exposed (the enemy takes double damage that round).
- **Enemies:** eight, in three tiers. Ordinary: Bramble Brute (attacks and one jam), Mire Toad (guards, and jams the bottom row), Thornling (thorns, so many small hits cost you), Shearwing (cuts). Hard: Lockjaw (jams or cuts every round), Rust Colossus (heavy guard, jams, a cut with thorns). Bosses: Mirror Warden (thorns, a big telegraphed attack, an exposed round), The Unraveller (a different cut, jam or thorns every round). Each repeats its list of moves and its attacks grow each time round.
- **Scaling with players:** enemy health and attacks are multiplied by the number of players. Health then gets a further 15% for each player beyond the first, because a bigger party shares longer paths and hits harder than its size alone suggests.
- **The forecast:** before the spark runs, the screen says how much health the enemy will lose, and the firing order is numbered on the board. It no longer says what the party will take (see "Combat" under "Decided so far").

A rough balance check of single practice fights with two automated parties (2 players, 60 deals): one that never adjusts wins about 78% against each ordinary enemy, 43% and 57% against the hard ones and 58% and 43% against the bosses; one that adjusts wins 83% to 88%, 60% and 73%, and 72% and 58%. Fights last 5 to 8 rounds. A late-run four-player board, arranged for power, deals about 380 damage a round against about 2,000 enemy health, so it needs five rounds or more. The automated party is poor at arranging a 2D board, so the figures understate what a person can do. It connects about 8 of its 14 pieces and does not build loops on purpose.

### The run in the prototype (built 2026-12-06)

All of this is proposed. The numbers are in `content/run.json`, the events in `content/events.json`. Where an idea came from one of the earlier games, it says so.

- **The map** (shape from Pass the Spark and Chain Spell): 8 floors of 2 or 3 places, then one boss. The party starts at any place on floor 1, drawn as the bottom row, and follows paths up the screen. Paths never cross, every place leads on, and every place can be reached. Floor 1 is all fights. Floor 8 offers a rest or a shop, the choice Chain Spell gave before its boss. Between them a place is a fight (weight 45), an event (24), a hard fight (14), a shop (11) or a rest (6). Hard fights and rests start at floor 4; events and shops at floor 2. A hard fight, a shop or a rest never follows another of its kind along a path. Three nodes a floor is the most that reads well at phone width.
- **One act.** The earlier games ran three acts. This is one, about 5 or 6 fights, to see whether the run works before making it longer. At the 1 to 2 hours the designer wants, it will need more floors or more acts.
- **Carried between places:** one health bar for the party (it does not refill), one purse of coins, each player's pieces, and the board with its arrangement.
- **Starting pieces** (the starter deck idea): each seat has its own fixed set of five pieces, 7 to 9 cells. As decided, each set has exactly one piece with two tabs and one with none; the other three have one tab each. All five can be linked on the smallest board that seat plays on. A content check holds the rule.
  - Seat 1, damage: Spark, Twinflame (two tabs), Breakwater, Inferno, Cinderfall (no tab).
  - Seat 2, block: Eddy, Gale Blade, Delta (two tabs), Tidal Wall, Lull (no tab).
  - Seat 3, many hits: Gust, Crosswind (two tabs), Updraft, Tempest, Cinderfall (no tab).
  - Seat 4, support: Prism (two tabs), Mend, Whirl, Whirlpool, Stillwater (no tab).
  A full practice deal is 14 cells.
- **Enemies grow by floor.** An enemy's health and attacks are a percent of what is written, rising each floor: ordinary fights start at 30% health and 50% attack and gain 10 and 7 points a floor; hard fights start at 35% and 55%; the boss is at 140% and 116% on floor 9. A written enemy is tuned for a full practice deal, which a party only matches late in a run.
- **After a fight** (personal offers picked by each player are from Pass the Spark): coins for the party (10 a player, 20 for a hard fight), and each player chooses one of three different pieces or takes none. Bigger pieces are offered more often on later floors. After a hard fight one of the three is a rare piece; after an ordinary fight there is a 10% chance of one.
- **Events** (the data format, with choices made of small effects, is from Chainwright; several of the scenes are from Pass the Spark and Chain Spell): ten, each with two or three choices. A choice can gain or cost coins, heal or hurt, raise full health, give each player a piece or a rare piece, take a small piece, copy a piece, offer a choice of pieces, or start a fight. Amounts are per player, so events keep their weight in a bigger party. An event never takes the party below 1 health. An event is not repeated until all have been seen. The words describing what a choice does are made from its effects, so they cannot drift from the rules. The ten: The Toll Bridge, The Tinker's Bench, The Wishing Well, The Sleeping Giant, The Spark Shrine, The Lost Courier, The Mirror Pond, The Leech-Keeper, The Rag-and-Bone Cart, The Challenge Post.
- **Rests** are an event with two choices, as in Slay the Spire: heal 30% of full health, or train for 4 more full health a player.
- **Shops** (stock of five and prices by rarity are from Pass the Spark and Chainwright): five pieces and one rare piece, priced 12, 20, 32 and 45 coins for 1 to 4 cells and 80 for a rare one. One heal a visit: 25% of full health for 10 coins a player. Any player's piece can be sold for half its price.
- **No paid removal, on purpose.** The earlier games sold card removal because a bad card in a deck gets drawn. Here a spare piece costs nothing to keep, so there is nothing to remove. Selling for coins takes its place, and in fixed mode so does paying to free a piece.
- **Board space.** The board does not grow during a run, and collections do: a player ends with about 10 or 11 pieces. For two players that is about 56 cells of pieces for a board of 48; for four, about 116 for a board of 80. So by the boss the party owns more than it can place, as decided.
- **Saving.** The run is plain data and is saved in the browser after every step, so it can be left and picked up again. `?run=1234` in the address starts a particular map.

### The two modes

The designer asked for two modes: one where the pieces on the board cannot be moved and one where they can. The reading below is proposed.

- **Pieces can move:** as before. Rearrange freely before every fight, and spend adjustments in a fight to put down, move, turn or take off pieces.
- **Pieces stay put:** once a fight begins with a piece on the board, that piece stays where it is for the rest of the run. It cannot be moved, turned or taken off. Spare pieces can still be put down, before a fight and as an adjustment during one; a piece put down in a fight can be moved again until the round is played. Fixed pieces are drawn with a pin.
- **What that changes:** the party cannot step out of a jam or a cut, only build round it, and every placement is a commitment. So enemies in this mode have 70% of their health and 85% of their attack.
- **Freeing a piece:** in this mode a shop will take a fixed piece off the board for 15 coins, rising by 10 each time (Pass the Spark's rising removal fee, put to a new use). A fixed piece cannot be sold until it is freed, and events take spare pieces first and never a fixed one.
- **Not yet known:** whether "cannot be moved" should instead mean only during a fight, with free rearranging between fights. That would be a small change to make.

### Balance of the run (measured 2026-12-07, with the new starting pieces)

An automated party played whole runs, taking a random path but resting when hurt. Pieces can move: two players won 57% of 100 runs and 91% reached the boss; one player won 47% of 60; four players won 93% of 40. Ordinary fights were won 99% of the time in about 3 rounds, hard fights 92% in 5, the boss 63% in 5.

With pieces staying put, two players won 59% of 100 runs and four players 85% of 40.

Two things changed when every starting set got a piece with two tabs (before that the figures were 46%, 58% and 60% with pieces free to move, and 8% and 28% with pieces staying put):
- **Four players became much too safe.** A splitter in each of four sets lets the party link far more of its pieces on the big board. The extra enemy health for each further player (15%) is now too little.
- **The mode where pieces stay put is no longer the harder one for the automated party.** It used to box its own open tabs in; a second tab in the starting set stops that. With enemies at 70% health and 85% attack in that mode, it now wins as often as when it may rearrange, so that allowance is probably too generous. It was a first guess and has not been retuned.

These are figures for an automated party that arranges poorly, so they are a rough guide only.

### How full a late board gets (measured 2026-12-06)
A search stood in for a four-player party late in a run: an 8 by 10 board, and about 14 pieces each including two rare ones, enough to cover the board 1.8 times over.
- **Placing pieces without a plan fills about 40% of the board.** The network runs out of free tabs: a plain piece uses one and offers one, and a dead end offers none.
- **Planning for it fills about 72% on average and up to 81%**, with about half the pieces left over. Planning means splitters early and dead ends last, taking the best of 40 tries per deal. At that point space is the limit, as the designer wants.
- **Letting tabs rest against flat edges and walls adds only about 5 points** (77% on average, 88% at best), so the strict jigsaw fit is not what keeps boards from filling.
- What this asks of the run: collections must outgrow the board, and players need a steady supply of pieces with two or more tabs, or the network closes up before the space does.

### Things the 2D version raises
- **Strong pieces and Charge multiply each other.** Eased on 2026-12-06 by the stepped Charge curve and the cap on rare pieces. The biggest single firing on a late board is still about 115 on average and can reach 200, so it is worth watching.
- **The jigsaw fit rules are strict.** A tab that cannot touch a flat edge or the board's edge makes packing harder, and fewer pieces end up connected. If arranging feels fiddly, the first thing to relax is letting a tab rest against a flat edge.
- **Reacting is harder than on a track.** Moving one piece in the middle of a path can disconnect everything after it. Two adjustments may be too few, or pieces may need a cheaper way to be nudged.
- **One entry point is a single point of failure.** A jam on the first piece removes Charge from the whole board.
- **Who owns what on a shared board.** The prototype lets a player move only their own pieces. Nothing reserves space, so players can crowd each other.

## Open questions

1. **Tabs and sockets:** what the three shapes are, and whether rarer ones arrive later.
1. **Loops:** is one extra firing per extra socket the right limit, should a closed loop pay anything more, and how easy should closing one be?
2. **Charge:** how much each piece adds, what it strengthens, and whether it should favour one long path this strongly.
3. **Board size:** how big it starts and how it grows during a run.
4. **Spark entry:** one point or several, fixed or chosen by the players, and whether there is an exit to reach.
5. **Adjustments:** how many per player per round, what counts as one, and whether spare pieces are limited. Spare pieces being free to keep is what lets a collection outgrow the board; a limit would change that.
6. **Ownership:** can players move each other's pieces, or pass pieces between them?
7. **Pieces:** shapes, effects, statuses and rarities. How much of Chainwright's 180 cards can be adapted.
8. **Enemies:** the list of intents, especially the ones that target the board.
9. **Rewards and the map:** a first version is built. Still open: how long a run is (floors and acts), whether pieces can be upgraded, and whether the board should grow, for example a row bought at a shop.
9. **Choosing together online:** on one screen the party just picks. Online, events and paths need a rule: a vote (as in Pass the Spark), a leader, or taking turns. The purse is shared, so buying needs one too.
9. **The mode where pieces stay put:** whether a piece is fixed for the whole run (as built) or only during a fight, and how much weaker enemies should be.
10. **Solo play:** confirm it is supported on a smaller board.
11. **Hidden or shown forecast:** partly decided: the party is not told whether the enemy will hurt it. Still open is whether to show what the board will do to the enemy; the prototype does. Pass the Spark 0.2 hid the damage total until the chain fired.
12. **Health:** one shared pool, or health per player?

## Considered and not chosen

- **A track with connectors** (chosen 2026-12-05, replaced 2026-12-06): a row of slots played left to right, pieces of length 1 to 3 with a connector on each end, one section of the track per player. It was built and played. The designer found the screen confusing and the sections read as separate boards, then asked for 2D shapes instead. The code is in the repository's history before the 2D commit.
- **Reading order on the grid:** every piece fires left to right, top to bottom.
- **No order, neighbours boost:** every piece fires at once, as in Backpack Hero.
- **One board with a region each**, or **a board each**, for co-op on the grid.
- **Active abilities on a cooldown during playback.** The designer does not want them.
- **Fully hands-off fights with the enemy's whole plan shown beforehand.** Fixes unfair punishment but leaves combat as something you only watch.

## What the predecessors showed

Three earlier games tried the same general idea. Each has two of the three things this design wants.

| | Pieces only fit certain ways | Arranged between fights | Plays automatically |
|---|---|---|---|
| Pass the Spark | Yes (spark in, spark out) | No (rebuilt each round from a drawn hand) | Yes (the cascade) |
| Chain Spell | Yes (coloured sockets, mana budget) | Yes (rune editor) | Partly (auto-casts, but aimed in real time) |
| Chainwright | No (any card can go anywhere) | Yes | Yes |

- **Chainwright** (https://github.com/evan-rawson-software/chainwright): the most built. The designer's main problem with it: there is no way to react to the enemy, so a chain built one way can be punished with no answer. Rounds, intents and adjustments are this design's response.
- **Pass the Spark** (https://github.com/evan-rawson-software/pass-the-spark): already has online co-op rooms where the host runs the rules, personal reward offers picked at the same time, and a run aimed at about 2 hours for four players. One of its redesigns was a branching cascade much like the spark's path here. Its simulations showed that with a small random hand, over half of turns offered only one playable domino.
- **Chain Spell** (https://github.com/evan-rawson-software/chain-spell-game): the spell is a tree of runes joined by coloured sockets, built between fights within a mana budget. The fight is a separate real-time aiming game.

All three keep the rules in a deterministic module with no screen code, and content as data. That makes automated balance runs and online play straightforward, and is worth keeping.

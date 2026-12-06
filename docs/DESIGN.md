# Co-op chain game: design notes

Status: early concept, started 2026-12-05. A one-fight prototype exists (see "The prototype"). No final name yet; the repository is called chain-track, a name left over from the first version. "Decided" means the designer has said so. "Proposed" means Claude suggested it and it has not been confirmed. Numbers are placeholders.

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

### Combat
- **Fights run in rounds.**
- **The enemy shows an intent each round**, as in Slay the Spire.
- **Some intents target the arrangement itself.**
- **Players get a few adjustments between rounds.**
- **No active abilities during playback.** Nothing is pressed while the spark runs.

### Carried over from the track, and still wanted unless the designer says otherwise
These were decided for the track on 2026-12-05. The prototype keeps them in 2D form.
- **Three connector types to start.**
- **Unbroken runs build power.** Each piece along the path adds to a counter (Charge) that strengthens the pieces after it.
- **Connectors that meet must match.** On the track every touching pair of pieces had to match. On the board a tab must fit the socket it points at (see "The prototype").

### Building it
- **A TypeScript web app on GitHub Pages**, with the rules kept separate from the screens. It can be played on a phone, and the rules can carry over if the game moves to Godot.
- **Repository**: https://github.com/evan-rawson-software/chain-track
- **Prototype changes go straight to `main` and deploy**, without asking first.

## The prototype

Play it: https://evan-rawson-software.github.io/chain-track/

One fight against one of three enemies, for 1 to 4 players all played on one screen. No map, rewards or online play. It exists to answer one question: is arranging the board, then repairing it round by round, fun?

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
- **Deal:** each player gets 7 random written pieces per fight (three of 1 cell, two of 2, one of 3, one of 4), and sometimes a rare piece as well. In the full game pieces would come from rewards.
- **Intents that target the board:**
  - **Jam** a column or a row: a piece touching a jammed cell does not fire, and the spark leaves it with no Charge. Jams punish big pieces and long paths through the jammed line.
  - **Cut** between two columns or two rows: Charge resets for a link that crosses the line. One piece lying across the cut is safe, so cuts reward big pieces.
- **Other intents:** attack, guard (blocks the next chain's damage), thorns (the party takes damage per hit it lands) and exposed (the enemy takes double damage that round).
- **Enemies:** Bramble Brute (attacks and one jam), Lockjaw (jams or cuts every round), Mirror Warden (thorns, a big telegraphed attack, an exposed round). Each repeats its list of moves and its attacks grow each time round.
- **Scaling with players:** enemy health and attacks are multiplied by the number of players. Health then gets a further 15% for each player beyond the first, because a bigger party shares longer paths and hits harder than its size alone suggests.
- **The forecast** of the round (damage dealt and taken) is always shown, with the firing order numbered on the board.

A rough balance check with two automated parties (2 players, 100 deals): one that never adjusts wins 76% / 43% / 59% against the three enemies; one that adjusts wins 87% / 58% / 70%. Fights last 6 to 8 rounds. With 4 players (30 deals) the figures are 83% / 50% / 73% and 100% / 83% / 93%, over 5 to 9 rounds. A late-run four-player board, arranged for power, deals about 380 damage a round against about 2,000 enemy health, so it needs five rounds or more. The automated party is poor at arranging a 2D board, so the figures understate what a person can do. It connects about 8 of its 14 pieces and does not build loops on purpose.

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
5. **Adjustments:** how many per player per round, what counts as one, and whether spare pieces are limited.
6. **Ownership:** can players move each other's pieces, or pass pieces between them?
7. **Pieces:** shapes, effects, statuses and rarities. How much of Chainwright's 180 cards can be adapted.
8. **Enemies:** the list of intents, especially the ones that target the board.
9. **Rewards and the map:** node types, what each player is offered, upgrades, shops.
10. **Solo play:** confirm it is supported on a smaller board.
11. **Hidden or shown forecast:** Pass the Spark 0.2 hid the damage total until the chain fired. The prototype shows everything.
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

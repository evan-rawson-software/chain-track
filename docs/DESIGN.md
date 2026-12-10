# Co-op chain game: design notes

Status: early concept, started 2026-12-05. A prototype exists with a short run: a map, fights against enemies that each have a board of their own, events, a shop and a boss, in two modes (see "The prototype"). It can be played alone, or by up to four players on a device each who join with an invite code. No final name yet; the repository is called chain-track, a name left over from the first version. "Decided" means the designer has said so. "Proposed" means Claude suggested it and it has not been confirmed. Numbers are placeholders.

## The game in one paragraph

An online co-op roguelite for up to 4 players. Between fights the party arranges shaped pieces on one shared board, as in an inventory-management game. Pieces have connectors and only link up in certain ways, so arranging is a puzzle. In a fight a spark runs through the linked pieces by itself and each piece fires as the spark reaches it. Fights run in rounds: the enemy shows what it will do next (its own board of pieces), the players make a few adjustments to their board, and the sparks run again. A run is a branching map of encounters with randomized rewards and lasts 1 to 2 hours.

## Pillars (decided)

1. **Online co-op for up to 4 players.**
2. **Run-based roguelite with randomized rewards**, for replayability.

These two come first when other choices conflict with them.

## Decided so far

### Run
- Runs last roughly 1 to 2 hours.
- A branching map of encounters, in the style of Slay the Spire.
- Randomized rewards.
- **Each player's starting pieces include one piece with two outputs and one with no outputs** (2026-12-07). Which pieces make up each set is proposed; see "Classes in the prototype".
- **Each class's starting pieces are themed, can all be played on the board, and include at least one attack and one block piece** (2026-12-09). How the prototype holds each of the three is proposed; see "Classes in the prototype".
- **Players choose a class in the lobby, from a list** (2026-12-08), in single player and in multiplayer.
- **The class decides the starting pieces** (2026-12-08).
- **The lobby does not show the pieces a class can be offered** (2026-12-09): the designer had that section removed. It still shows the class's starting pieces, under the heading "Starting pieces" (the designer's wording, in place of "A Stoker starts with"). A class's pool is met in rewards and shops as a run goes on.
- **Class descriptions are short** (2026-12-09): the designer found the two-sentence ones too long. The new wording is Claude's and proposed: Stoker "Big hits and burn.", Keeper "Builds block, then hits with it.", Skirmisher "Many small hits, and staggers.", Weaver "Splits the spark and makes pieces fire twice."
- **Each class has its own pool of pieces, which its players see in rewards along with the pool of generic pieces that everyone is offered** (2026-12-08). What the classes are and which pieces each has are proposed; see "Classes in the prototype".
- **One piece in a fight reward comes from the enemy's pool, one from the class's pool and one is generic** (2026-12-08). The designer said this after seeing the first build of classes, which always led with one of the enemy's own pieces and took its generic piece from the enemy's set.
- **The piece from the enemy's pool is always one of the pieces only that enemy has** (2026-12-08). The designer said "Always" when told that a plain draw from the enemy's whole pool offered such a piece about 1 fight in 10, and never after a hard fight.
- **Players heal at rest sites, or after a boss battle** (2026-12-08). The designer asked for healing to be removed from pieces, or made really rare, so that players have to heal there. What the prototype took out, and what it left, is proposed; see "Healing and the newer effects".
- **Shops stay heal-free, and some events can offer healing** (2026-12-09). The designer said this when asked whether taking healing out of shops and events, as well as off the pieces, was what was meant.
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
- **Pieces are colour coded by effect: red is damage and blue is block, and the rest can be other colours** (2026-12-09). Until then a piece had its owner's colour, and every enemy piece was teal.
- **The tabs and sockets on the pieces are to be more apparent** (2026-12-09).
- How the prototype does both is proposed:
  - **A piece takes the colour of the effect that makes up most of its strength**; of two that count the same, the one written first. Red: damage, damage equal to your block. Blue: block, wards. Orange: burn and thorns, which cost the other side as the round goes on. Purple: what hinders the other side, which is weaken, expose, stagger, stripping or taking block, and stopping pieces firing or taking their Charge. Green: what helps your own pieces, which is extra Charge, echoes and clearing your board. So a piece that deals 9 and blocks 5 is red, and Root Snare, which stops columns firing and deals 5, is purple.
  - **Both boards use the same colours**, so the enemy's board can be read the same way as your own.
  - **Whose piece it is**, with more than one player, is a small dot in that player's colour in the corner of the piece. With one player there is none. Spare pieces are already listed under each player's name.
  - **Tabs are filled with their connector's colour**, where they had a small dot, and **sockets are lined with a thick band of it**, where they had a thin rim. Both have a dark edge. The knobs are a little bigger, and the three connector colours are darker than any piece so that they show on all five. A tab sitting in a socket still has a white rim.
  - **Two icons on a piece go one above the other** when a socket takes room at the side, so the bigger connectors do not crowd them.
- **Pieces do not show their place in the firing order** (2026-12-09): the designer had the numbers removed from the pieces, on the party's board and the enemy's. The order is read by following the spark from piece to piece. Nothing else says it either: it had already come out of the tooltips, and Claude has not put it back there.
- **A piece that has fired fills like a progress bar, wiping from left to right, over the time until the next piece fires** (2026-12-09). In the prototype a lighter copy of the piece is uncovered from its left edge to its right, under the icons; then it clears. Since the sparks fire by distance (the same day) the bar takes as long as the spark takes to cross the piece, a beat a cell, about half a second each at normal speed, and it is full just as what follows that piece fires: Claude's reading of "the next piece", now that the next to fire anywhere may be on a branch or on the other board. Several pieces can be filling at once, on one board or both. The bar always runs left to right, whichever way the spark crosses the piece. A piece that is stopped from firing gets no bar. Someone who has asked their device for less motion sees the piece lit for that time instead.
- **The enemy's card has no "How its board works" section and does not name the pieces that are new or moved** (2026-12-09): the designer had both removed. The new or moved pieces are still ringed in white on its board, and the card still says in one line that it adds or moves a piece before every round. With the section gone, nothing on the screen says how strong the enemy's pieces are as a percent; a piece's real amounts are in its tooltip.
- **In a fight, nothing is written over the party's board** (2026-12-09): the designer had "Your board" and the line "The spark reaches all 5 pieces on the board. The numbers show the order." removed from the fight screen. Both are still there while arranging before a fight and on the map, where the line also says when the board is empty or a piece is not connected; the designer spoke only of the fight screen.
- **A tooltip does not say where a piece comes from** (2026-12-09). Gone: "A Keeper piece: only a Keeper is offered it", "An enemy's own piece: it is won, never bought or found", and "Thornling's piece" beside the name of a piece on the enemy's board. Claude took the first two off every place a piece's facts are listed, which is also the card shown when a piece is tapped, the lobby, and the cards for rewards and shop stock, since on a phone those are the tooltip. A shop still says "For a Keeper" under a piece another class cannot buy, because that says who may buy it.
- **Tooltips say only what the piece does not already show** (2026-12-08). The designer had four lines taken out as redundant text that bloats the tooltip: the two below about tabs, "On its board it fires 2nd" from an enemy's piece, and "Only Thornling has this piece". Claude took "Fires 2nd" off the party's own pieces for the same reason, since the number was then on the piece; what a piece comes to at its Charge is still there, and for an enemy's piece so are its real amounts.
- **There is no "Leave for now" button; a main menu button sits at the top left** (2026-12-08, "maybe the top left"). In the prototype it is a small button beside the heading of every screen in a run, and the heading stays at the top of the window so it can always be reached. Online it reads "Leave game". The run is saved at every step, so nothing is lost by pressing it.
- **The tooltip does not explain several tabs, or no tabs** (2026-12-08): the designer had the note that the spark splits removed, as already apparent to the player, and then the note that the spark stops at a piece with no tabs. Both are gone from the card shown when a piece is tapped as well. The note about two sockets is still there.
- **Pieces have a hover tooltip** (2026-12-07). With a mouse, resting the pointer on a piece shows its name, owner, size, connectors and effects, and for a piece on the board when it fires and at what Charge. It works on the board, among the spare pieces and on the small pictures of pieces owned. A finger has no hover; tapping a piece shows the same facts.
- **Right clicking a piece that is on the board removes it** (2026-12-07): it goes back to its owner's spare pieces. In a fight that costs an adjustment, like any other way of taking a piece off. With a finger, drag the piece back to the spare pieces or use Take off.
- **The piece in hand moves smoothly and a ghost of it sits on the grid** (2026-12-07, after the first version snapped the piece itself to cells and felt sticky). The ghost shows the cell the piece would land on.
- **Nothing marks where a piece may go; the player works that out** (2026-12-07). The green circles on legal cells are gone. In the prototype the ghost appears on any cell, whether or not the piece fits there, and a drop the rules refuse says why. Whether the ghost should also stay silent about fit is Claude's reading of this, not something the designer said.
- **A piece shows only the type of its effects, not numbers** (2026-12-08): the numbers on the pieces were too small to read. Players mouse over a piece to see the numbers. In the prototype each effect is an icon, and resting the pointer on a piece, or tapping it on a phone, shows what it does and what that comes to where it stands. The place in the firing order stayed on the piece for a day, as Claude's call, until the designer had that removed too (2026-12-09). Taking the Charge percent off the piece along with the amounts was also Claude's call.
- **More pieces, and more variety in what pieces do** (asked for 2026-12-08). Which pieces and which mechanics is proposed; see "The new pieces".
- **More effects** (asked for again 2026-12-08, after seeing the list of the 13 there were). Which effects is proposed; see "Healing and the newer effects".
- **The boards are one row bigger** (2026-12-08): the party's board and the enemy's each gained a row. In the prototype that is 5 rows for one player, up from 4.
- **Players can place pieces while on the map** (2026-12-07), not only just before a fight. In the mode where pieces stay put, a piece put down on the map can still be moved until a fight begins with it on the board.

### Combat
- **Fights run in rounds.**
- **The enemy shows what it will do each round**, as in Slay the Spire. Since 2026-12-07 what it shows is its board (below), not a written move.
- **Some of what the enemy does targets the arrangement itself.**
- **Players get a few adjustments between rounds.**
- **No active abilities during playback.** Nothing is pressed while the spark runs.
- **No summary of what the round will do** (2026-12-07): the players work it out. First the designer had the line about damage to the party removed ("You take nothing", "This loses the fight"), then the whole "If the spark runs now" line, including what the enemy would lose.
- **Each enemy has a board of its own** (2026-12-07). It is generated from a predefined set of pieces, and that set includes at least one piece that is unique to that enemy.
- **The enemy's board replaces its list of moves** (2026-12-07, the designer's choice from two options). A spark runs through the enemy's board and its pieces attack and block as the players' do. The written moves are gone.
- **A cut has to be easy to understand** (2026-12-08). The designer found Wing Shear's text too confusing ("what does cut mean in this context?") and asked for an easier description or a simpler design. Claude chose the simpler design; see "Enemy boards in the prototype".
- **The unique pieces do the jams and cuts** (2026-12-07, chosen from two options). Each enemy's special piece carries its trick: when it fires it jams or cuts the other side's board. A player who wins that piece uses it against the enemy's board in the same way.
- **The enemy's board changes each round** (2026-12-07, chosen from three options): it adds or moves a piece, and the players see the new board before they adjust.
- **Fight rewards come from the same pool of pieces as the enemy** that was beaten (2026-12-07). Since 2026-12-08 that is one of the three pieces offered; see "Run" above.
- **Effects trigger as they happen in the chain, not at the end of it** (2026-12-07). The designer's reason: players who do not block early enough in their chain may take damage even if their block is high later in the chain.
- **The two sparks fire by distance** (2026-12-09, the designer's choice from four options, after asking why the boards took turns). A piece fires when its spark has travelled as far as that piece, so long pieces and long paths fire later, and where a piece sits on its board sets when it fires against the other board. The other three are under "Considered and not chosen". How distance is counted is Claude's; see "Enemy boards in the prototype".

### Carried over from the track, and still wanted unless the designer says otherwise
These were decided for the track on 2026-12-05. The prototype keeps them in 2D form.
- **Three connector types to start.**
- **Unbroken runs build power.** Each piece along the path adds to a counter (Charge) that strengthens the pieces after it.
- **Connectors that meet must match.** On the track every touching pair of pieces had to match. On the board a tab must fit the socket it points at (see "The prototype").

### The look (decided 2026-12-06)
- **The art style is "Pop".** The designer chose it from four mock-ups of the fight screen (Runeglass, Tabletop, Field Notes, Pop). Pop is flat and bright: pieces in solid colour with thick dark outlines and hard drop shadows, white cards with the same outline, pill-shaped buttons and counters, and rounded chunky type. The mock-ups, with Pop carried over to the map, the shop and an event, are on a design canvas: https://claude.ai/artifact/PRSf1Xp9pXah6nLZa5263q
- The values are proposed, not decided: type Fredoka; outline #14142b; background blue #3b4be0; board navy #1b1f5e; player colours yellow #ffd23f, pink #ff8fb8, lilac #b79cff and cream #f4f1e6; connectors Ember #f2440a, Tide #0b7fd6, Gale #0e9a4f (darker since 2026-12-09); pieces by effect red #ff7a6b, blue #6cb8ff, orange #ffb347, purple #cfa6ff, green #8fe6a0; the main button mint #7df2a8. The player colours are now for a player's swatch, the tint of their panels and the dot on their pieces, not the pieces themselves.
- **It uses more of the screen on a computer monitor** (asked for 2026-12-07). On a phone every screen is one column. From 900px wide there are two: in a fight the board and spare pieces on the left, and the enemy, the party and the buttons on the right, where they stay in view; the board and the map grow to fit the window's height.
- **The prototype uses this style** (since 2026-12-07) on every screen. How it is applied: text is white on the blue ground and dark on white cards; a piece the spark reaches is solid with a hard shadow, one it does not reach is faded with a dashed outline; a linked tab has a white rim; where pieces lose their Charge is thin white stripes; a jam is red hatching; a button that cannot be pressed is flat and grey.

### Building it
- **A TypeScript web app on GitHub Pages**, with the rules kept separate from the screens. It can be played on a phone, and the rules can carry over if the game moves to Godot.
- **Repository**: https://github.com/evan-rawson-software/chain-track
- **Prototype changes go straight to `main` and deploy**, without asking first.
- **The main menu has four options: Single player, Multiplayer, Settings, Exit** (2026-12-08).
- **No "How it works" section** (2026-12-08): the designer had it removed as a wall of text nobody will read. Nothing replaces it; what a piece does is on the piece, when it is tapped or pointed at.
- **Single player and Multiplayer each open a lobby where the run's settings are chosen**, such as whether pieces can move or stay put (2026-12-08).
- **Multiplayer lobbies have 4 slots** (2026-12-08).
- **Settings has three sections: gameplay, audio and video** (2026-12-08). They can be placeholders for now.
- **There is a single player version** (asked for 2026-12-07).
- **Multiplayer has a lobby that players join with an invite code** (asked for 2026-12-07). How the prototype does both is under "Playing alone and together in the prototype"; all of that detail is proposed.

## The prototype

Play it: https://evan-rawson-software.github.io/chain-track/

A short run for one player, or for up to four on a device each with an invite code: a map of 8 floors and a boss, with fights, events, shops and rests, in either of the two modes. Every enemy has a board of its own. The first question it was built to answer still stands: is arranging the board, then repairing it round by round, fun? The run adds a second: does a collection that outgrows the board make for good choices? Enemy boards add a third: is reading the enemy's board, and timing your own against it, a good puzzle?

Everything below was chosen by Claude to make the prototype playable. **All of it is proposed, none of it decided.** The numbers live in `content/*.json`.

- **Board:** 8 cells wide. 5 rows for one player, plus 2 rows for each further player (8 by 7 for two, 8 by 11 for four). The enemy's board is the same size. The spark enters at the middle row.
- **Spark:** enters from the left edge at a marked row. Three or four players get two entry points.
- **Pieces:** 95 written shapes of 1 to 4 cells (49 until 2026-12-08), plus generated rare pieces of 5 to 8 cells. Bigger shapes have the bigger numbers. Each piece can be turned in quarter turns.
- **Tabs and sockets:** each piece has a socket (a notch) and usually one or more tabs (knobs that stick out). A socket is an input and a tab is an output. Of the 95 written pieces, 22 have two or three tabs, 12 have two sockets (none smaller than three cells), 19 have no tab at all, and 45 are plain with one of each. They come in three shapes: Ember is pointed, Tide is round, Gale is square. Each also has its own colour.
- **The look:** each piece is drawn as one continuous puzzle-piece outline with rounded corners. A tab is a knob on a narrow neck; a socket is the matching cut-out. (The designer asked twice for this, the second time for "closer to puzzle piece shapes".) Pieces are still built from square cells underneath.
- **Fit:** a tab fits a socket of the same shape, and then the two pieces are linked. A tab may also point at an empty cell. A tab may not press against a flat edge, another tab, a socket of another shape or the edge of the board. A socket may face anything.
- **Path:** the spark comes in through a piece's socket and goes out through its tabs. A piece with no tabs ends its branch, and hits harder for its size in return. A piece with two or three tabs splits the spark, which follows one branch to its end before the next.
- **Loops:** each socket takes the spark once a round, and a piece fires every time one of its sockets takes it. A two-socket piece therefore fires a second time if the spark is led back round into its other socket, with whatever Charge was built on the way round. Then the loop ends, because the sockets after it are used up. Nothing can fire more often than it has sockets. The second socket can also be fed by another branch of a split, with no loop at all, and the piece still fires twice.
- **Making a loop:** Monsoon, Meteor, Cyclone, Forge and Whirlpool each have their tab and their second socket one above the other on the same side. Three 2-cell hooks (Riptide, Backdraft, Recoil) take the spark in and send it straight back, so one hook of the right shapes closes a loop. Longer loops can be built from ordinary pieces. Each player is dealt one 3-cell and one 4-cell piece, and 9 of those 16 pieces are two-socket.
- **Strength of the written pieces:** set by hand to follow the decided rules, and held there by tests that compare pieces of the same size. Roughly: a plain piece is worth 4, 10, 20 or 28 for 1 to 4 cells; no tab multiplies that by about 1.75, two tabs by 0.7, three by 0.5; a second socket by about 1.4; and an L, T or zigzag outline adds 15% to 30% over a bar or square. The strongest written piece is Cataclysm: 4 cells, two sockets, no tab, 60 damage.
- **Rare pieces:** each player has a 50% chance per deal of one extra, rare piece, marked with a star. It is generated from the deal's number: a random continuous shape of 5 to 8 cells with no holes, at most 4 by 4, with one to three sockets and up to three tabs. Its strength is worked out, not chosen. It starts at 6 per cell. Then one percentage is added up: 8% for every corner in its outline beyond the 4 of a plain block, 40% for each extra socket, and by tabs +75% for none, nothing for one, -30% for two and -50% for three. The result is capped at 120, twice the strongest written piece. Those numbers are in `content/rules.json`. (At first the bonuses multiplied each other, and one piece came out near 190.)
- **Charge:** each piece on the path adds 1 for the pieces after it on its branch. Each of the first 4 points adds 20% to a piece's amounts, each of the next 4 adds 10%, and each point after that adds 3%. So Charge 4 is +80%, Charge 8 is +120% and Charge 20 is +156%. (Until 2026-12-06 every point added 20%, which ran away on long paths.) One long path through everybody's pieces is therefore worth more than several short ones, which is the main reason for players to link their pieces together.
- **Effects:** damage (sometimes several hits), block, weaken (for the rest of the round the other side's hits do that percent less, to a most of 75%), extra Charge, thorns (for the rest of the round the other side takes that much for every hit it lands), the jam and the cut described under "Enemy boards in the prototype", and the ones listed under "The new pieces" and "Healing and the newer effects". No piece a player can have heals. A piece means the same on either side's board: damage goes to the other side, and block to its own. Four pieces are **anchored** (Keystone, Rivet, Mooring, Stockade): they cannot be jammed or staggered.
- **Health:** one shared pool, 40 per player (30 until 2026-12-07; raised because an enemy board lands many small hits and some always get through). Block lasts for the round.
- **Adjustments:** 2 per player per round. One adjustment moves and turns one of your own pieces, or takes it off the board.
- **Spare pieces:** every piece not on the board. There is no limit yet.
- **Enemies:** eight, in three tiers, each with a board of its own. See "Enemy boards in the prototype" below.
- **No forecast:** the screen does not say what a round will do to either side (see "Combat" under "Decided so far"). The firing order is not marked on either board. A piece's amounts at its Charge are in its tooltip and in the card shown when it is tapped, not on the piece. A jam or a cut is not drawn on a board until the piece that causes it fires.

A rough check of single fights with two automated parties (`npm run sim`: 2 players, a full deal of 7 pieces each, enemy pieces at 40% strength, 30 deals): one that arranges for the enemy's opening board and never adjusts wins 47% to 97% depending on the enemy; one that also adjusts each round wins 57% to 100%, between 3 and 24 points more. Reacting to the enemy's changing board is worth most against Mire Toad and Mirror Warden. The automated party is poor at arranging a 2D board, so the figures understate what a person can do. It connects about 7 of its 14 pieces and does not build loops on purpose.

### Enemy boards in the prototype (built 2026-12-07)

The designer decided the six points under "Combat" above: a board for each enemy, made from its own set with a unique piece; the board replaces the moves; unique pieces jam and cut; the board changes each round; rewards come from the enemy's set; effects land as they happen. Everything below is how the prototype does that, and is **proposed**.

- **Same size as the party's board.** The enemy's board is 8 wide and as tall as the party's, with the spark entering at the same places. So a column or a row on one board means the same column or row on the other.
- **Both sparks run at once, and each piece fires when its spark reaches it.** That the order goes by distance is decided; these details are proposed. The two sparks set off together. A spark takes one beat to cross each cell of a piece, whatever the piece's shape and wherever its tab is, so a piece is reached once every cell of the pieces before it on its path has been crossed: the first piece at 0, a piece behind a two-cell piece at 2. A piece fires as it is reached, not once it has been crossed. After a split the spark goes down every branch at once, so branches keep step with each other instead of one waiting for the other; each piece still has the Charge of its own branch. A piece that is stopped from firing is still crossed, and takes as long. When pieces on the two boards are reached at the same moment the party's fires first, and two on one board fire in the order of the path (the first tab written first). Every effect lands the moment its piece fires: block stops only the hits that come after it, and the fight ends the moment either side reaches 0. So a small piece early on the path fires before a big one can be crossed: block or a ward behind one cell is up at beat 1, behind a four-cell piece not until beat 4. Until 2026-12-09 the boards took turns, the party's first piece, then the enemy's first, and so on, which was Claude's choice and made the size of a piece and the shape of a path count for nothing in the timing.
- **Everything ends with the round:** block, weaken, thorns, jams and cuts. Nothing is carried into the next round on either side.
- **A jam** stops a piece from firing if any of its cells is in a jammed column or row; the spark passes through it with no Charge. **A cut** takes the Charge from a piece if any of its cells is in a cut column or row: the piece still fires, but with no Charge, and the count starts again from it. Until 2026-12-08 a cut was a line between two columns or rows, and a link crossing it lost its Charge while a piece lying across it was safe. That was hard to say in a tooltip and hard to read on the board, so a cut now covers the same ground as a jam and the two differ only in what they do there. The first piece on a path has no Charge to lose.
- **Where a jam or a cut lands** is set by where the piece stands on its own board. A piece that jams or cuts columns does so, on the other board, in every column it stands in; a piece that jams or cuts rows, in every row. The tooltips say it without either word: "Pieces on the other board in the same columns as this one do not fire, for the rest of the round", and "...lose their Charge, for the rest of the round". So turning or moving such a piece changes what it hits, for the enemy and for a player who has won one.
- **When it lands** is set by where the piece comes in its side's path: only pieces that have yet to fire are troubled. A jam late in the enemy's path does little; one that fires first stops most of a board. This is the main thing the players read from the enemy's board.
- **Each enemy's own pieces:** Bramble Brute has Root Snare (jams columns). Mire Toad has Mud Slick (jams rows). Thornling has Bristle (thorns). Shearwing has Wing Shear (cuts columns). Lockjaw has Clamp (jams columns) and Split (cuts rows). Rust Colossus has Plating (block and thorns) and Quake (three cells wide, so it jams three columns). Mirror Warden has Thorn Mantle (thorns and block) and Reflecting Pool (jams rows and heals). The Unraveller has Pull Thread (cuts columns), Snarl (jams columns) and Fray (cuts rows and weakens). Each also does some damage or block. They are in `content/enemies.json` and are never dealt, sold or found in events.
- **Each enemy's set** is its own pieces plus 17 to 21 ordinary ones that suit it: the Brute's are mostly ember attackers, the Toad's mostly tide blockers, the Thornling's gale pieces with many small hits. A hard enemy's rare piece, made for the fight, joins its set and may be on its board.
- **Building the board.** The board is grown outwards from the spark's entry from a seed, so every piece on it is reached by the spark. One of the enemy's own pieces is always on it, never two of the same one, and at most two of the same ordinary piece unless nothing else fits. An ordinary enemy starts with 3 pieces against one player, a hard one with 5 and a boss with 6, and 2 more for each further player.
- **Small pieces early, big ones late.** The enemy reaches for sizes with the same weights that decide rewards by floor, so early boards are mostly one and two cells.
- **Changing each round.** Before each round after the first the enemy makes one change, or two against three or four players. Half the time it moves a piece that nothing hangs from to another spot; otherwise it adds a piece. If it can do neither it takes the end off a branch and builds it again differently. The pieces that are new or moved are ringed in white, and the players see the board before they adjust.
- **How strong its pieces are.** An enemy with full-strength pieces would end a party in a round, so its pieces are a percent as strong as written (see "The run in the prototype"). Damage, block, healing and thorns are scaled and never drop below 1; weaken is already a percent and is not scaled. The amounts shown for one of its pieces, when it is tapped or pointed at, are the scaled ones.
- **Scaling with players:** more pieces on a bigger board, as for the party. Enemy health is multiplied by the number of players and gets a further 15% for each player beyond the first; its pieces are 15% stronger for each player beyond the first, because a bigger party covers for itself better.
- **Rewards.** One of the three pieces each player is offered comes from the beaten enemy's set; see "Classes in the prototype". Until 2026-12-08 all three did: first one of the pieces only it has, then two ordinary ones.
- **Gone:** the written moves, the guard that lasted into the next round, and the round in which an enemy took double damage. Nothing replaces that last one yet.
- **The screen.** The enemy's board is drawn above the party's on a phone and beside it on a monitor, in a card of its own. Tapping one of its pieces, or resting the mouse on it, says what the piece does. During a round the piece that is firing lights up on whichever board it is on.
- **The practice fight is gone.** It was off the menu already; with fights now needing a run's numbers it was dropped rather than kept in step. `npm run sim` still fights every enemy on its own.

### The new pieces (added 2026-12-08)

The designer asked for more pieces and more variety of mechanics. These 32 pieces and what they do are **proposed**. Each new mechanic is on a few pieces of different sizes, so it can be tried small before it matters. All of them work the same on the enemy's board.

- **Damage that ignores block:** Needle, Splinter, Lance, Forked Lance, Harpoon, Maul. An answer to enemies that hide behind block.
- **Damage that heals by what gets through:** Siphon, Leech Vine, Bloodletter, Reaver and Tidewraith had it. It was taken off all five later the same day, when the designer asked for healing to go; see "Healing and the newer effects".
- **Taking block off the other side:** Riffle, Shatter, Scour. Worth most just before a big hit.
- **Stagger:** Trip and Bola. The other side's next piece does not fire, and passes the spark on with no Charge. "Next" is the next piece the other spark reaches after the stagger fires, so where the stagger sits on its path picks its target: fired at beat 2, it stops whatever the enemy's spark reaches next from beat 2 on (the party fires first when both are reached together). An enemy's stagger stops the party's next piece in the same way.
- **Clearing your own board:** Sweep and Tidebreak take every jam and cut off their own board for the pieces still to fire.
- **Backlash:** Wildfire and Meltdown hit very hard and cost their own side health, which block stops. So block has to fire before them.
- **Bashing with block:** Ram, Battering Ram and Citadel deal damage equal to the block their side has at that moment. The block is not spent. Enemy hits that land first use it up.
- **Growing with the fight:** Kindling, Smoulder and Ember Trail start weak and gain a fixed amount for every round the fight has lasted.
- **Stronger in a crowd:** Cobble, Barnacle, Stockade and Citadel gain a fixed amount for each other piece touching them, linked or not. This is the first effect that depends on how tightly the board is packed.
- **Anchored:** Rivet, Mooring and Stockade join Keystone. An anchored piece cannot be jammed or staggered.
- **Thorns for the party:** Caltrop is an ordinary piece with thorns of 1.
- **Rare pieces** can now also come with damage that ignores block, at three quarters of their worked-out strength, or damage that doubles against an enemy at half health, at two thirds. (The second was damage that heals until healing was removed.)
- **Strength.** Each new piece was given the same strength as existing pieces of its size, connectors and shape, counting the new mechanics roughly: ignoring block as a third more, healing as half as much again, a stagger as 8, a clear as 4, backlash as half its amount taken off, a bash of all your block as 10, growing as three rounds' worth and a crowd as two neighbours. These weights are guesses; the tests that hold the designer's strength rules still pass.
- **Where they turn up.** In shops and events like any other piece, and each enemy has five or six of them in its set, so they are on enemy boards and among fight rewards.

### Healing and the newer effects (changed 2026-12-08)

The designer asked two things: remove healing, or make it really rare, so that players have to heal at rest sites or after a boss battle; and more effects. Everything below is how the prototype did that, and is **proposed**.

**What no longer heals**

- **No piece a player can have heals.** The heal effect and damage that heals are still in the rules, but they are on no written piece, no rare piece and no piece that can be won from an enemy. A content check holds that.
- **The six pieces that healed do something else now**, at the same strength. Mend is renamed Veil: it wards off one hit and gains 3 block. Siphon takes up to 6 block from the other side. Leech Vine deals 5 and takes up to 6 block. Reaver deals 14 and takes up to 15 block. Tidewraith deals 12, takes up to 9 block and gains 10. Bloodletter deals 12, doubled against an enemy at half health.
- **Shops do not sell healing**, as the designer has since confirmed. It is one number (`shop.heal.percent` in `content/run.json`, now 0), and the shop's "Patch up" panel is hidden while it is 0.
- **Three event choices heal**, as they did before. For a day they did not: Claude had read "have to heal at the rest sites" as covering events too, and the designer then said that some events can offer healing. So Drink at the Wishing Well heals 8 for each player, bowing at the Spark Shrine heals 4, and the Leech-Keeper's tonic heals 12 for 12 coins. Which events heal, and how much, is proposed; these three of the ten are simply the ones that healed before.
- **What restores health:** a rest (30% of full health), those three event choices, and anything that raises full health, which raises health by the same amount: training at a rest and the Wishing Well's wish.
- **After a boss battle:** not built, because the boss ends the run. When a run has more than one boss, the party should heal after each.
- **One boss still heals itself.** Mirror Warden's Reflecting Pool heals the Warden. Its own pieces cannot be won, so no player can get it. This is the "really rare" that is left.

**The newer effects.** Each is on two to four pieces of different sizes, and works the same on the enemy's board.

- **Ward** (Aegis, Veil, Gatehouse, Sanctuary): the next hit on your side this round does nothing, whatever its size. A ward counts hits, so Charge does not make it bigger and a piece that hits four times uses up four. It stops a hit that ignores block, and a warded hit sets off no thorns. Good against a few big hits, where block is good against many small ones; an enemy's ward is best spent on a small hit before a big one.
- **Expose** (Glint, Hamstring): for the rest of the round every hit on the other side does that percent more, to a most of 100%. It is set against weaken on the same hit.
- **Burn** (Brand, Pyre, Furnace): for the rest of the round the other side takes that much each time one of its pieces fires. Block stops it, but only block raised before that piece fires. A piece that is jammed or staggered does not burn. Worth most fired early against a long board.
- **Stealing block** (Siphon, Leech Vine, Reaver, Tidewraith): takes up to that much block from the other side and adds it to yours. Nothing to take, nothing gained. The tooltip says "Steal 6 block" (the designer's wording, 2026-12-09, in place of "Take up to 6 block from the other side and keep it"); the round's log says how much it got.
- **Echo** (Echo, Chorus): your next piece fires twice (the designer's wording for it, 2026-12-08). Everything it does lands twice, except that extra Charge is not doubled. An echo waits for a piece that fires, and an echoed Echo doubles the next two.
- **Doubled when hurt** (Flare-up, Last Stand): the damage or block is doubled while the piece's own side is at or below half health. With healing gone a party spends more of a run there. On an enemy it is a second wind at half health.
- **Doubled against the hurt** (Stiletto, Bloodletter, Killing Blow, and some rare pieces): the damage is doubled while the other side is at or below half health. Half health is judged as the piece fires, so a hit earlier in the round can set it off.
- **The 14 new pieces.** Generic: Brand, Aegis, Glint. Stoker: Pyre, Flare-up, Furnace. Keeper: Gatehouse, Last Stand. Skirmisher: Stiletto, Hamstring, Killing Blow. Weaver: Echo, Chorus, Sanctuary. Pyre, Gatehouse, Hamstring and Chorus have two tabs and Last Stand has two sockets, to keep a third of the pieces splitting or joining the spark. Each enemy has three or four of them in the set it builds from.
- **Strength.** As before, each new piece has the strength of existing pieces of its size, connectors and shape, counting a ward as 5, expose as a third of its percent, burn as four times its amount, stolen block as two thirds, an echo as 10 and either doubling as half as much again. These weights are guesses.
- **On the screen.** Each effect has an icon: a dome over a dot for a ward, a dashed shield for expose, a flame for burn, a magnet for taking block, a fast-forward mark for an echo. A piece that doubles shows a target or a cracked heart beside what it does. The round's log says when a piece was doubled or fired twice, when a ward stopped a hit and what burn cost. There are no counters on the screen for wards, burn or expose, as there are none for thorns or weaken.
- **Not tried:** effects that last beyond the round, pieces that change other pieces, and anything that depends on the three connector shapes as colours to collect.

### Playing alone and together in the prototype (built 2026-12-08)

The designer asked for a single player version and for a multiplayer lobby joined by invite code. How they work is **proposed**.

- **Single player** opens a lobby with the choice of class, the run's settings and a Start button: one player, one seat, a board of 8 by 5. The run is saved in the browser after every step, and a run that is waiting is offered there to carry on.
- **Multiplayer** opens a lobby straight away, with a four-letter invite code of its own, four slots, a field for the player's name, the choice of class and the run's settings. To play in someone else's lobby instead, a player types that lobby's code under "Join a game", which closes their own. The host sees who has joined, chooses the settings and starts the run; the others see the settings but cannot change them. Opening a lobby for everyone who chooses Multiplayer, with joining inside it, is Claude's reading of "Multiplayer opens a lobby"; a screen that asks "create or join" first would be the other way to do it.
- **One device each.** A player moves, turns, sells and frees only their own pieces, chooses only their own reward and buys only for themselves. The purse and the health bar are shared, so any player can spend the party's coins on their own piece or on healing.
- **Steps that move the whole party on wait for everyone:** choosing where to go, starting a fight, playing a round, an event choice, and leaving a shop or an event. A player asks by pressing the button, and it happens once every connected player has asked for the same thing. Everyone sees who has asked and who is still to agree. Pressing again takes the request back. Any other change to the run clears the requests, so nobody starts a round on a board that has just changed.
- **The host's device runs the rules.** Everything a player does is sent to the host as a small piece of data (an action); the host applies it with the same rules as a single player run and sends the new run to everyone. Pass the Spark worked this way too.
- **No server of our own.** The page is static, so devices connect to each other directly (WebRTC). They find each other through PeerJS's free public service, using the invite code. No account is needed. If that service is down, new players cannot join; players already connected are not affected. This is the part most likely to need replacing: it has been tested with two browsers on one machine and a local copy of that service, not yet across the internet or on mobile data.
- **Dropping out and coming back.** If a player's connection drops, their seat is kept and the others are not held up waiting for them. They rejoin with the same code and get their seat back. The host can leave and carry the game on later under the same code, from the multiplayer lobby, which offers it before opening a new one; the others then join again. Nobody new can join once a run has started.
- **Settings:** Gameplay holds the one setting the prototype has, how fast a round plays back. Audio and Video say that there is nothing to set yet.
- **Exit:** a web page cannot close its own tab in most browsers. Exit tries, and if the page is still there it says goodbye and that the tab can be closed. Installed as an app, it would close.
- **Not done:** passing the host's role to another player, a way to see where another player is pointing, chat, and anything to stop a player spending the shared purse against the others' wishes.
- **For testing**, `?seats=3` in the address plays that many seats on one screen, as the whole prototype did until now, and `?net=local` connects pages in one browser without the network.

### Classes in the prototype (built 2026-12-08)

The designer asked for classes chosen in the lobby, with the class setting the starting pieces and each class having its own pool of pieces seen in rewards beside a generic pool. Everything below is **proposed**: the designer has not seen the four classes, their pieces or the rules round them. They are in `content/classes.json`.

- **Four classes**, grown from the four starting sets the seats used to have:
  - **Stoker.** Big single hits, pieces that grow as a fight goes on, and pieces that hit so hard they hurt their own side, and burn. Starts with Brand, Twinflame (two tabs), Breakwater, Inferno, Hammerfall (no tab): a burn, a split, the block, and two big hits. (Until 2026-12-09 it started with Spark and Cinderfall in place of Brand and Hammerfall, and had no burn.) 18 pieces of its own, among them Bellows, Hammerfall, Meteor, Ember Trail, Meltdown, Furnace and Maul.
  - **Keeper.** Builds block, then hits with it. Starts with Ripple, Spray (two tabs), Barnacle, Ram, Stillwater (no tab). 17 of its own, among them Seawall, Bulwark, Stockade, Mooring, Gatehouse, Battering Ram and Citadel.
  - **Skirmisher.** Many small hits, some that ignore block, staggers, expose, and pieces that finish off a hurt enemy. Starts with Crosswind (two tabs), Gale Blade, Eddy, Bola, Harpoon (no tab). 18 of its own, among them Tempest, Thunderhead, Cyclone, Needle, Caltrop, Trip and Killing Blow.
  - **Weaver.** Splits and joins the spark, wards off hits, takes the enemy's block, makes pieces fire twice, and clears jams and cuts. (Until healing was removed it healed.) Starts with Prism (two tabs), Echo, Breakwater, Cinderfall (no tab) and Siphon: Prism at the entry sends one branch up through Breakwater to Cinderfall and one down through Echo, which doubles Siphon. 17 of its own, among them Whirlpool, Confluence, Nexus, Veil, Reaver, Sanctuary and Sweep.
- **Every written piece is either one class's or generic.** 70 of the 95 belong to a class and 25 are generic: the plain one-cell pieces of each connector, Brand, Aegis and Glint, and Firebrand, Breakwater, Undertow, Keystone, Cinderfall, Stillwater, Lull, Cataclysm, Rivet, Shatter, Lance, Forked Lance and Bloodletter. Rare pieces and the enemies' own pieces belong to no class. No piece is in two classes.
- **Starting pieces** are five for each class. A class may start with generic pieces and its own, never another class's. As decided, each set has exactly one piece with two tabs and one with none. A content check holds that, and also that a player alone can link all five on the smallest board. The first sets tried could not: a Keeper's Ram, standing on Delta's upward tab, would have poked its own tab past the top of the board.
- **The designer's three rules for a starting set** (2026-12-09), and how the prototype reads each. The readings are proposed, and a content check holds each one.
  - **An attack and a block piece.** A piece counts by the effect that makes up most of it, which is also its colour: red for an attack, blue for block. The Keeper's attack is Ram, which deals damage equal to its side's block; if the designer wants a plain hit there instead, that is a change to make.
  - **Fully playable.** A player alone, on the smallest board, can link all five so that the spark reaches every one. This check was already there.
  - **Themed.** Most of a set is the class's own pieces (three of five for the Stoker, Keeper and Weaver, four for the Skirmisher), and each set shows what the class's description names: burn and big hits; block and a hit with it; many small hits and a stagger; a split and a piece that makes the next fire twice. Only the Stoker's set had to change.
  - **The block piece is a generic one for the Stoker, the Skirmisher and the Weaver** (Breakwater, Eddy, Breakwater). The Stoker and the Skirmisher have no block piece of their own, and the Weaver's own (Riptide, Veil) either cannot be linked with the rest or cost it a third of its wins in the automated runs. A block piece made for each of those classes would let every set be all its own.
  - **Sets tried and not used** (120 automated runs each, alone): Stoker with Pyre and Smoulder for the burn and the link to the block, 23% and 26% against 45%, because the block then fires late; Keeper with Cobble for Ripple, 28% against 54%; Weaver with Riptide for Breakwater, 36% against 49%; Skirmisher with Hamstring as its split, 16%, or Stiletto and Trip, 29%, against 26%. With the new Stoker set: 44% of 200 alone, 64% of 100 for two players, 60% of 40 for one of each class, none of it changed by more than the noise.
- **Two players may choose the same class.** Nothing stops a party of four Keepers. A player who has not chosen is a Stoker; the choice is remembered on the device.
- **After a fight**, as the designer decided, each player is offered three pieces: one from the beaten enemy's pool, always a piece only that enemy has; one from the pool of the player's class; and one generic piece. The rest of this point is how the prototype reads that, and is proposed.
  - **When an enemy has several pieces of its own**, each is as likely as the next, whatever its size. So the ordinary pieces an enemy builds from are no longer offered as its pieces; a generic one may still turn up as the generic piece.
  - **The generic piece** is drawn from all the generic pieces, by size for the floor, not only from those the enemy builds from.
  - **A rare piece is a fourth offer.** When the enemy had a rare piece made for the fight, every player is offered it as well as the three, last, and still takes one piece or none. A hard enemy always has one. For a few hours on 2026-12-08 the rare piece took the enemy's place among the three, which meant a hard enemy's own pieces were never offered; before that it took the generic piece's place.
  - **Not known:** whether the rare piece should instead replace one of the three, and whether a boss should offer anything, since the boss ends the run and its own pieces cannot be won.
- **Events** give and offer a player generic pieces and pieces of their own class.
- **Shops** stock generic pieces and pieces of the classes in the party, and a class's piece is sold only to a player of that class. In a party with more than one class, a player sees the others' pieces on the shelf with "For a Keeper" under the price.
- **Nobody is ever given another class's piece.** Pieces cannot yet be passed between players, so a class's pieces stay with that class.
- **In the lobby** the class is the first thing on the screen: four options with a few words each, and the five starting pieces drawn underneath. Until 2026-12-09 the class's own pieces were listed there too, behind "15 pieces only a Stoker is offered"; the designer had that section removed (see "Run" under "Decided so far"). Tapping a piece, or resting the pointer on it, shows what it does. In multiplayer every player chooses their own, and the list of players shows each one's class.
- **In a run** the class is named beside each player's pieces and beside each player's name on the reward screen, and online in the line that says who you are. Until 2026-12-09 a class's piece said "A Keeper piece: only a Keeper is offered it" wherever its facts were shown; the designer had the origin of a piece taken out of tooltips.
- **The classes are not balanced against each other.** An automated player alone, taking the strongest piece offered each time, won 29% of 200 runs as a Stoker, 42% as a Keeper, 26% as a Skirmisher and 35% as a Weaver. That is without healing; with it the Weaver won 61% and the Keeper 49%. Classes that find block in their own pool still do better alone than those that find only damage, because that player never chooses block over a bigger hit. The starting sets were chosen to narrow the gap: with the first sets tried it was 10% to 93%. Starting block matters a great deal: the sets that lost about 13 health in the first fight won clearly less often than the sets that lost about 5.
- **Old saved runs are dropped**, since a run now records each player's class.

### The run in the prototype (built 2026-12-06)

All of this is proposed. The numbers are in `content/run.json`, the events in `content/events.json`. Where an idea came from one of the earlier games, it says so.

- **The map** (shape from Pass the Spark and Chain Spell): 8 floors of 2 or 3 places, then one boss. The party starts at any place on floor 1, drawn as the bottom row, and follows paths up the screen. Paths never cross, every place leads on, and every place can be reached. Floor 1 is all fights. Floor 8 offers a rest or a shop, the choice Chain Spell gave before its boss. Between them a place is a fight (weight 45), an event (24), a hard fight (14), a shop (11) or a rest (6). Hard fights and rests start at floor 4; events and shops at floor 2. A hard fight, a shop or a rest never follows another of its kind along a path. Three nodes a floor is the most that reads well at phone width.
- **One act.** The earlier games ran three acts. This is one, about 5 or 6 fights, to see whether the run works before making it longer. At the 1 to 2 hours the designer wants, it will need more floors or more acts.
- **Carried between places:** one health bar for the party (it does not refill), one purse of coins, each player's pieces, and the board with its arrangement.
- **Starting pieces** (the starter deck idea): five for each player, set by the class they chose. See "Classes in the prototype". Until 2026-12-08 each seat had a fixed set instead.
- **Enemies grow by floor.** An enemy's health and the strength of its pieces are a percent of what is written, rising each floor. Ordinary fights start at 30% health and 12% strength and gain 8 and 3 points a floor; hard fights start at 34% and 16%; the boss, on floor 9, has 114% health and 42% strength. These are first guesses from the automated party. Below about 25% most small pieces hit for the least a piece can, 1, so early enemies are many hits of 1.
- **After a fight** (personal offers picked by each player are from Pass the Spark): coins for the party (10 a player, 20 for a hard fight), and each player chooses one of three pieces or passes: one of the enemy's own, one of the player's class, and one generic piece (see "Classes in the prototype"). A hard enemy always has a rare piece, and an ordinary one has a 1 in 10 chance of one; it is offered to every player as a fourth piece. The boss ends the run.
- **Events** (the data format, with choices made of small effects, is from Chainwright; several of the scenes are from Pass the Spark and Chain Spell): ten, each with two or three choices. A choice can gain or cost coins, heal or hurt, raise full health, give each player a piece or a rare piece, take a small piece, copy a piece, offer a choice of pieces, or start a fight. Amounts are per player, so events keep their weight in a bigger party. An event never takes the party below 1 health. An event is not repeated until all have been seen. The words describing what a choice does are made from its effects, so they cannot drift from the rules. The ten: The Toll Bridge, The Tinker's Bench, The Wishing Well, The Sleeping Giant, The Spark Shrine, The Lost Courier, The Mirror Pond, The Leech-Keeper, The Rag-and-Bone Cart, The Challenge Post.
- **Rests** are an event with two choices, as in Slay the Spire: heal 30% of full health, or train for 4 more full health a player.
- **Shops** (stock of five and prices by rarity are from Pass the Spark and Chainwright): five pieces, generic or of a class in the party, and one rare piece, priced 12, 20, 32 and 45 coins for 1 to 4 cells and 80 for a rare one. Until 2026-12-08 a shop sold one heal a visit, 25% of full health for 10 coins a player; it sells none now (see "Healing and the newer effects"). Any player's piece can be sold for half its price.
- **No paid removal, on purpose.** The earlier games sold card removal because a bad card in a deck gets drawn. Here a spare piece costs nothing to keep, so there is nothing to remove. Selling for coins takes its place, and in fixed mode so does paying to free a piece.
- **Board space.** The board does not grow during a run, and collections do: a player ends with about 10 pieces. Measured on 2026-12-08 with the bigger boards: one player ends with about 26 cells of pieces for a board of 40, two with about 55 for a board of 56, and four with about 113 for a board of 88. So only a party of four still owns clearly more than it can place by the boss. The designer decided that board space should be a constraint by the end of a run; with the extra row that is no longer true for one or two players, and was already not true for one. Longer runs, more rewards or bigger pieces would restore it.
- **Saving.** The run is plain data and is saved in the browser after every step, so it can be left and picked up again. `?run=1234` in the address starts a particular map.

### The two modes

The designer asked for two modes: one where the pieces on the board cannot be moved and one where they can. The reading below is proposed.

- **Pieces can move:** as before. Rearrange freely before every fight, and spend adjustments in a fight to put down, move, turn or take off pieces.
- **Pieces stay put:** once a fight begins with a piece on the board, that piece stays where it is for the rest of the run. It cannot be moved, turned or taken off. Spare pieces can still be put down, before a fight and as an adjustment during one; a piece put down in a fight can be moved again until the round is played. Fixed pieces are drawn with a pin.
- **What that changes:** the party cannot step out of a jam or a cut, only build round it, and every placement is a commitment. So enemies in this mode have 45% of their usual health and their pieces 65% of their usual strength (70% and 85% before enemy boards; the party can do even less about a board that changes every round).
- **Freeing a piece:** in this mode a shop will take a fixed piece off the board for 15 coins, rising by 10 each time (Pass the Spark's rising removal fee, put to a new use). A fixed piece cannot be sold until it is freed, and events take spare pieces first and never a fixed one.
- **Not yet known:** whether "cannot be moved" should instead mean only during a fight, with free rearranging between fights. That would be a small change to make.

### Balance of the run (measured 2026-12-08, with enemy boards)

An automated party played whole runs, taking a random path but resting when hurt. Before each fight it tries many arrangements against the enemy's opening board and keeps the best; each round it tries adjustments against the enemy's board as it now stands.

| Players | Pieces can move | Pieces stay put |
| --- | --- | --- |
| 1 | 34% of 80 runs | 32% of 50 |
| 2 | 60% of 80 | 36% of 50 |
| 3 | 60% of 50 | not measured |
| 4 | 72% of 50 | 50% of 40 |

These are with the boards one row bigger and the 32 new pieces. Nothing was retuned for either change. Before the new pieces the figures were 33%, 43%, 58% and 63% with pieces free to move and 37%, 40% and 70% with pieces staying put; before the extra row, 34%, 40%, 62% and 63%, and 20%, 42% and 70%. With 40 to 80 runs each, a difference of ten points either way is within the noise, so the only clear changes are that two players do better with the new pieces and that a lone player with pieces staying put does better on the bigger board.

With pieces free to move, ordinary fights were won 92% to 99% of the time in 3 to 5 rounds, hard fights 71% to 86% in 6 to 8, and the boss 60% to 88% in 4 to 8. An ordinary fight costs a lone player about 7 of 40 health.

- **These numbers were tuned in one sitting and are first guesses.** The aim was the old shape: cheap early fights, a boss that decides the run, and fights long enough (4 or more rounds) for the enemy's changing board to matter.
- **Small parties find it harder than before** (one player won 47% and two won 57% under the old rules) **and four players no longer walk through it** (93% before).
- **Early enemies are flat.** At low strength nearly every enemy hit is for 1, so the number of hits matters more than the percent. Thorns of 1 for each hit the party lands is the costliest thing on the first floors.
- **A careless arrangement can lose the first fight.** A scripted player who put down three of five pieces and never adjusted lost to a first-floor Thornling in 7 rounds.
- **Timing is hard for the automated party.** It often leaves its block third or fourth in the path, after the first hits have landed. People may do better or worse.

These are figures for an automated party that arranges poorly, so they are a rough guide only.

**With classes (measured 2026-12-08, nothing retuned).** The table above was measured with the old starting sets. With classes and the reward of one piece from each pool, one player with pieces free to move won 31% as a Stoker, 49% as a Keeper, 29% as a Skirmisher and 61% as a Weaver (200 runs each), and one of each class together won 63% of 40. Measured a few hours earlier, when the reward still led with the enemy's own piece: the same four alone won 30%, 44%, 29% and 56%, and together 80% of 40; two players won 40% as a Stoker and a Keeper and 70% as a Skirmisher and a Weaver (60 runs each); with pieces staying put, a lone Stoker won 33% of 60 and a Stoker with a Keeper 20% of 60. The change to rewards moved nothing by more than the noise. So which classes are in the party now matters about as much as how many players there are.

**Without healing (measured 2026-12-08, nothing retuned).** With healing off the pieces, out of the shops and out of events, and the 14 new pieces in: one player with pieces free to move won 29% as a Stoker, 42% as a Keeper, 26% as a Skirmisher and 35% as a Weaver (200 runs each). Two players won 42% as a Stoker and a Keeper and 37% as a Skirmisher and a Weaver (60 runs each), and one of each class won 40% of 40. With pieces staying put, a lone Stoker won 35% of 60 and a Stoker with a Keeper 13% of 60. So the classes are closer together, a full party is the most changed (it won 63% with healing), and two players with pieces staying put is too hard as it stands. A first fight costs a lone player 5 to 9 of 40 health, and the only way to get it back is a rest.

**With healing back in three events (measured 2026-12-09).** One player won 29% as a Stoker, 41% as a Keeper, 27% as a Skirmisher and 36% as a Weaver (200 runs each), and one of each class won 50% of 40. None of that differs from the day before by more than the noise: an event's heal is small and the automated party meets few of them.

**Firing by distance (measured 2026-12-09, nothing retuned).** With the sparks firing by distance the same automated party does much better, except as a Skirmisher: one player with pieces free to move won 45% as a Stoker, 54% as a Keeper, 26% as a Skirmisher and 49% as a Weaver (200 runs each). Two players (a Stoker and a Keeper) won 63% of 100, and 55% of 60 with pieces staying put, which was 13% the day before; one of each class won 70% of 40. The automated party tries arrangements against the real rules, so it does use the timing. Claude's guess at the cause, not measured: after a split every branch now fires at once, so a board with several branches, which a bigger party has more of, lands its damage and block in fewer beats than the enemy's. If the designer wants the old difficulty back the enemy's strength percent is the number to raise.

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
8. **Enemy boards:** whether the enemy's board should be the same size as the party's; how distance is counted now that the sparks fire by distance (a beat a cell as built, or the cells from socket to tab, or a beat a piece), whether a piece should fire when it is reached or once it is crossed, and which side fires first when both are reached together; whether a jam or a cut should last beyond the round, since one that fires late does little; how fast the enemy's board should grow; and whether weak enemy pieces hitting for 1 feels right.
9. **Rewards and the map:** a first version is built. Still open: how long a run is (floors and acts), whether pieces can be upgraded, and whether the board should grow, for example a row bought at a shop.
9. **Choosing together online:** as built, the steps that move the party on need every connected player to ask for the same thing, and any player can spend the shared purse on their own piece. Still open: whether that should be a majority or a leader instead, and whether buying needs agreement.
9. **Connecting players:** the prototype uses a free public service to introduce devices to each other. Whether to keep that, or run a small server of our own, depends on how it holds up in real play.
9. **The mode where pieces stay put:** whether a piece is fixed for the whole run (as built) or only during a fight, and how much weaker enemies should be.
9. **Classes:** whether these four are the right ones and which pieces each should own; whether a rare piece should be a fourth offer or take the place of one of the three; whether two players may share a class; whether a class's pieces can be passed to or bought by another class; and how even the classes should be for a player alone.
10. **Solo play:** decided on 2026-12-07: there is a single player version. It uses the 8 by 5 board.
11. **Hidden or shown forecast:** decided on 2026-12-07: hidden. Nothing sums up the round before it is played.
12. **Health:** one shared pool, or health per player?
13. **Healing:** which events should heal and how much (three of ten do, as before); how many rests a map should have and how much one restores, now that it is the main way to heal; whether a boss may heal itself; and what the party gets back after a boss once a run has more than one.

## Considered and not chosen

- **A track with connectors** (chosen 2026-12-05, replaced 2026-12-06): a row of slots played left to right, pieces of length 1 to 3 with a connector on each end, one section of the track per player. It was built and played. The designer found the screen confusing and the sections read as separate boards, then asked for 2D shapes instead. The code is in the repository's history before the 2D commit.
- **Reading order on the grid:** every piece fires left to right, top to bottom.
- **Three other orders for the two boards** (2026-12-09, when the designer chose firing by distance): taking turns, the party's first piece, then the enemy's first, and so on, which was built first and was Claude's choice; both boards at once, the party's Nth piece and the enemy's Nth landing together; and one whole board, then the other.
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

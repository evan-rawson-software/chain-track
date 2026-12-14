# Co-op chain game: design notes

Status: early concept, started 2026-12-05. A prototype exists with a short run: a map, fights against enemies that each have a board of their own, events, a shop and a boss, in two modes (see "The prototype"). It can be played alone, or by up to four players on a device each who join with an invite code. No final name yet; the repository is called chain-track, a name left over from the first version. "Decided" means the designer has said so. "Proposed" means Claude suggested it and it has not been confirmed. Numbers are placeholders.

## The game in one paragraph

An online co-op roguelite for up to 4 players. Between fights the party arranges shaped pieces on one shared board, as in an inventory-management game. Pieces have connectors and only link up in certain ways, so arranging is a puzzle. In a fight a spark runs through the linked pieces by itself and each piece fires as the spark reaches it. Fights run in rounds: the enemy shows what it will do next (its own board of pieces) and the sparks run again. *(Since 2026-12-12 nothing on the board changes once a fight begins: the party arranges before the fight; see "Nothing moves in a fight" under "Combat".)* A run is a branching map of encounters with randomized rewards and lasts 1 to 2 hours.

## Pillars (decided)

1. **Online co-op for up to 4 players.**
2. **Run-based roguelite with randomized rewards**, for replayability.

These two come first when other choices conflict with them.

## Decided so far

### Run
- Runs last roughly 1 to 2 hours.
- A branching map of encounters, in the style of Slay the Spire.
- Randomized rewards.
- **A hard fight is called an elite fight** (2026-12-12). The designer: "Instead of hard fight, say elite". Players read "Elite" on the map and in its legend, and "Then an elite fight, …" where an event sets one up. (Older entries below say "hard fight" for the same thing.)
- **No default deck for a class, only its own pool; a run starts with a shop** (2026-12-11). The designer: "The beginning of runs feels bad because you have no options on what to do before your first combat. Lets not have a default deck for each class, just a unique card pool. Then, at the beginning of each run, the player is given a shop and enough money to purchase about 4 to 6 pieces from the shop and reroll once or twice." So a class has no starting pieces, a run begins in a shop, and each player has enough coins there for about 4 to 6 pieces and one or two rerolls. How the prototype does it is proposed; see "The starting shop".
- **Each player buys at least one piece in the starting shop** (2026-12-11). The designer: "Require the player to buy at least one piece in the first shop". So the party cannot set out while a player owns no piece. The exception for a player who cannot afford one is proposed; see "The starting shop".
- **No two written pieces that are nearly the same; the occasional duplicate piece is fine** (2026-12-11). The designer, after playing the live build: "There are too many duplicate pieces". Claude first read that as being offered pieces you already own, and built "Fewer repeats". The designer then explained: "What i mean is there are multiple pieces with nearly identical stats. For example, there are multiple pieces that are 1x1 and give 4 block. I don't mind if players end up with the occasional duplicate piece, but to be offered 2 seemingly identical pieces in a reward feels bad". Asked what to do, the designer decided two things:
  - **Merge the lookalikes: one piece per set, and the extra names go** (the designer's choice: "Merge them: one piece per set; the extra names go. The pool drops from 95 pieces to about 85."). Near-twins are handled the same way. Which name was kept in each set, and that a set spanning classes became one generic piece, is proposed; see "Lookalikes merged". (For Sparkler and Bellows the designer has since decided: they stay generic, 2026-12-11.)
  - **The fewer-repeats rule is kept for enemy boards only** (the designer's choice: "Keep it for enemy boards only: enemies don't double pieces; your offers go back to how they were."). An enemy's board holds one of each piece; what players are offered is drawn as it was before. See "Fewer repeats".
- **A run is three floors, each ending in a boss; beating a boss adds a row to the board, for the party and its opponents, up to 2 more rows; beating the third boss wins the run** (2026-12-11). The designer: "As the run progresses, the size of the board for you and your opponent should increase. I'm thinking each floor has a boss, once you defeat the boss you get another row, up to 2 additional rows maximum. After defeating the third boss you win the run." So beating the first and the second boss each adds one row to the party's board and to the enemy's, and beating the third wins. How the prototype does it is proposed; see "The three floors".
- **A one-player board is 5 rows, then 6, then 7** (2026-12-11, the designer's answer "5, then 6, then 7"): it starts at the size it already was and grows from there.
- **Each floor has 8 stops before its boss** (2026-12-11, "8 stops each"): 24 stops and three bosses in a run. *(Changed 2026-12-12: 6 stops, below; see the review's answers, question 16.)*
- **Six stops a floor, the one before the boss a rest or a shop** (2026-12-12). Asked which of 5 or 6 stops, the designer chose "6, last is a rest or shop: six stops a floor; the stop before the boss is always a rest or a shop, as now." *Built 2026-12-12; see "The fight arc and shorter floors".*
- **A run of about an hour is fine for now** (2026-12-12). Told that a won run had come down to about 50 to 60 minutes, the designer chose "Shorter is fine: keep it at about an hour; it can grow later as builds and charms add depth."
- **About ten plain pieces retire** (2026-12-12). Asked what to do with plain pieces once the path-reading pieces were added, the designer chose "Retire about 10: drop roughly ten plain pieces that a new piece does better, so the pool stays near 110." Which ten, and why, is proposed; see "Path-reading pieces (built 2026-12-12)".
- **Each class's signature piece is always on its starting shelf** (2026-12-12). Asked where a class's signature piece is offered, the designer chose "Always on the starting shelf: it's always one of the pieces for sale in your first shop; you still choose whether to buy it." Which piece each class has is proposed; see "Path-reading pieces (built 2026-12-12)".
- **Rust Colossus becomes the first floor's boss, for now** (2026-12-11). There were two bosses; the designer chose "Promote Rust Colossus: the hard enemy becomes the first floor's boss for now. Quick, and easy to replace later."
- **How hard a run is, what may be changed to balance it, and how long fights last** (2026-12-11). Asked how hard a run should be, the designer answered: "About 1 in 3: every class wins 30 to 40% for the automated player; a person should do better." Asked what a balance pass may change, the designer allowed all four things offered: enemy health and strength (how tough enemies are by stop, floor and party size), piece numbers (damage, block and other amounts on existing pieces), which class has which piece (moving existing pieces between classes and the generic pool), and adding new pieces (for gaps, such as a block piece of the Stoker's own; each must differ in more than numbers). Asked how long fights should be, the designer answered: "Longer: ordinary fights 3 to 5 rounds all run, bosses 5 to 8." How the prototype was retuned is proposed; see "Balance overhaul (2026-12-11)". *(Changed 2026-12-12: the round targets give way to fights in which a good board wins in about 3 rounds; the 30% to 40% target stands. See the review's answers, question 6.)*
- **Weaken Keeper's pool** (2026-12-13). Told that a lone Keeper won about 54% with the rainbow connectors, against 28% to 40% for the other classes, and asked how to fix it, the designer chose "Weaken Keeper's pool": lower the amounts on a few Keeper pieces until a lone Keeper wins about 40%. Which pieces and how much is proposed; see "Keeper's pool weakened (2026-12-13)".
- **Ease enemies for parties** (2026-12-13). Told that after the Keeper's pool was weakened, parties with a Keeper had dropped under the 40–50% aimed for parties (Keeper and Weaver 37%, Stoker and Keeper 29%, 150 runs each), and asked what to do, the designer chose "Ease enemies for parties": lower the extra enemy health and/or strength an enemy gets for every player beyond the first. Which knob and by how much is proposed; see "Enemies eased for parties (2026-12-13)".
- **Strengthen Stoker's pool** (2026-12-13). Told that the Stoker was the weakest class (about 28% alone, against Keeper about 40%, Skirmisher 37%, Weaver 40%) and that every party still under 40% had a Stoker in it (Stoker and Keeper 38%, Stoker and Skirmisher 38%, Stoker, Keeper and Skirmisher 36%), and asked what to do, the designer chose "Strengthen Stoker's pool": raise a few Stoker pieces until a lone Stoker wins about 35–40%, which should lift its parties too. Which pieces and how much is proposed; see "Stoker's pool strengthened (2026-12-13)".
- **Bigger numbers everywhere: health, damage and block multiplied by about 5, with a full rebalance** (2026-12-11). Asked whether it was all right that enemy pieces were a small percent as strong as written and every hit did at least 1 damage, so that on floors 1 and 2 nearly every enemy hit was exactly 1 and what mattered was how many pieces an enemy had, the designer chose "Bigger numbers everywhere: multiply all health, damage and block by about 5 so weak hits can differ (2, 3, 7). A full rebalance." The targets above for the automated player still stand. What was multiplied and how the enemies were retuned is proposed; see "Bigger numbers (built 2026-12-12)".
- **Words: a run has three "floors", and the places along a floor are "stops"** (2026-12-11, the designer's word "floor" for the big parts of a run). Until then the game called each row of the map a floor ("Floor 3 of 9").
- ~~**Each player's starting pieces include one piece with two outputs and one with no outputs**~~ (2026-12-07; replaced 2026-12-11 by the starting shop, above). Its idea is carried over as a proposal: every shelf in the starting shop has a piece with two tabs.
- ~~**Each class's starting pieces are themed, can all be played on the board, and include at least one attack and one block piece**~~ (2026-12-09; replaced 2026-12-11 by the starting shop, above). Every shelf in the starting shop has an attack and a block piece, as a proposal.
- **Players choose a class in the lobby, from a list** (2026-12-08), in single player and in multiplayer.
- ~~**The class decides the starting pieces**~~ (2026-12-08; replaced 2026-12-11: a class has no starting pieces, only its pool).
- **The lobby does not show the pieces a class can be offered** (2026-12-09): the designer had that section removed. A class's pool is met in shops and rewards as a run goes on. Until 2026-12-11 it showed the class's starting pieces, under the heading "Starting pieces"; with no starting pieces the class picker is each class's name and its few words.
- **Class descriptions are short** (2026-12-09): the designer found the two-sentence ones too long. The new wording is Claude's and proposed: Stoker "Big hits and burn.", Keeper "Builds block, then hits with it.", Skirmisher "Many small hits, and staggers.", Weaver "Splits the spark and makes pieces fire twice."
- **Each class has its own pool of pieces, which its players see in rewards along with the pool of generic pieces that everyone is offered** (2026-12-08). What the classes are and which pieces each has are proposed; see "Classes in the prototype".
- **One piece in a fight reward comes from the enemy's pool, one from the class's pool and one is generic** (2026-12-08). The designer said this after seeing the first build of classes, which always led with one of the enemy's own pieces and took its generic piece from the enemy's set.
- **The piece from the enemy's pool is always one of the pieces only that enemy has** (2026-12-08). The designer said "Always" when told that a plain draw from the enemy's whole pool offered such a piece about 1 fight in 10, and never after a hard fight.
- **Taking none of the offered pieces is called "Skip" and pays about 10 coins; the button after a won fight says "Rewards"** (2026-12-11). The designer: "Take none should be called skip and it should give 10 gold or something" and "Take the winning should just be rewards". Gold here means coins. Where it applies is proposed; see "After a fight" under "The run in the prototype".
- **Skip pays a flat 15 coins** (2026-12-11). Asked whether a flat 10 was right when taking a piece and selling it pays 6 to 22, the designer chose "Skip pays more: a flat 15, so it roughly matches selling a typical piece."
- **Each player has their own coins; what a fight pays is divided evenly** (2026-12-11). Asked whether spending should need the others' agreement, since online any player could spend the party's one purse on their own pieces, the designer chose "Split the coins: each player has their own purse; fight coins are divided evenly." How the prototype does it is proposed; see "Each player's coins" under "Playing alone and together in the prototype".
- **Players heal at rest sites, or after a boss battle** (2026-12-08). The designer asked for healing to be removed from pieces, or made really rare, so that players have to heal there. What the prototype took out, and what it left, is proposed; see "Healing and the newer effects". When a run has more than one boss, the party should heal after each; since 2026-12-11 it has three, and the prototype heals the party after the first two, to full (decided 2026-12-11, "Heal to full"; see "The three floors").
- **Shops stay heal-free, and some events can offer healing** (2026-12-09). The designer said this when asked whether taking healing out of shops and events, as well as off the pieces, was what was meant.
- **A shop's "Sell pieces" is always open, not a collapsed accordion** (2026-12-10). The designer did not like how selling was presented, and in particular that it was an accordion closed by default. It is now a section with its own heading under the pieces for sale. Claude's choices, proposed and not decided: the pieces are a grid of tiles (picture, name, a tag only for "On the board" or the Fixed chip, and a button), spare pieces come first, then those on the board, then fixed ones; the button reads "Sell [coin] 6" ("Free [coin] 15" for a fixed piece); and a player on their own device sees only their own pieces, since the others' cannot be sold from there. On one device each player's pieces have a group under their name. The same day the designer asked for the section to be a bit smaller, so the tiles are small, three across on a phone and four in the wide layout's side column (sizes are Claude's choice).
- **The pieces for sale in a shop are cards of one height on wide screens only** (2026-12-11). The designer had asked "In the shop make the piece divs the same height", and the prototype made every card as tall as the tallest at every width. Asked about phones, where one long description made every card about twice the height of a short one, the designer chose "Same height on wide screens only: phone cards go back to their natural height; desktop rows stay even." So from 900px wide every row of cards is as tall as its tallest card; on a phone each card takes its own height.
- **The map is climbed from the bottom to the top** (2026-12-07): the start is the bottom row and the boss is at the top. Since 2026-12-11 each floor has a map of its own, drawn the same way with that floor's boss at the top.
- **Players can see the board while on the map, at a rest, in a shop and at an event** (2026-12-07). The prototype shows it under "Look at the board" on each of those screens. On the map it can be rearranged as well (see "The board"), and in the starting shop (Claude's choice, proposed), so pieces just bought can be put down; at a rest, in any other shop and at an event it can only be looked at.
- **A map, encounters, events and a shop, taking the three earlier games as inspiration** (asked for 2026-12-06). What was built is under "The run in the prototype"; its details are proposed.
- **Two game modes** (2026-12-06): one where the pieces on the board cannot be moved, and one where they can. How "cannot be moved" works in detail is proposed, except that a piece is locked for the whole run (decided 2026-12-11); see "The two modes".

### The board (decided 2026-12-06, replacing the track)
- **Pieces are 2D shapes that connect with each other**, and the game should feel like inventory management.
- **The spark follows connections.** It enters at one edge of the board and travels from piece to piece through matching connectors. The path is the firing order. A piece the spark never reaches does not fire.
- **One fully shared board.** Everyone places their shapes anywhere on a single board.
- **Loops are a real strategy, but they must not trigger without end** (2026-12-06).
- **Some pieces have more than one output. Some powerful pieces have more than one input** (2026-12-06).
- **There should be plenty of pieces with several inputs and/or outputs, and some pieces with no output** (2026-12-06).
- **Strength follows the connectors** (2026-12-06). A piece with more than one input is stronger, because it is harder to place. A piece with more than one output is weaker, because it splits the flow and lets more other pieces fire. A piece with no output is the strongest, most of all if it has several inputs. *(Changed 2026-12-12: for plain pieces only, not the set-up and payoff pieces; see the review's answers, question 2.)*
- **The more complex the shape, the stronger the piece** (2026-12-06). *(Changed 2026-12-12: for plain pieces only; see the review's answers, question 2.)*
- **A piece's two sockets sit side by side** (2026-12-12). The designer: "Pieces with multiple inputs are too difficult to fit. What can we do to make it easier?" Of four options (the second socket takes any colour; sockets rolled side by side; any tab fits any socket; both of the first two), the designer chose "Sockets rolled side by side: a copy's two sockets always sit next to each other on one side, so a two-tab piece or two neighbours can feed both. Colours still must match." How it is built is proposed: the two sockets are on the same side of the piece, on two neighbouring cells; their colours are rolled each on its own, by the leaning, as before; a rare piece with two or three sockets has them down the west of its first column.
- **A tab may face the edge of the board or a flat side** (2026-12-12). The designer: "Allow tabs to be placed against the edge of the board or a side of a piece that has no socket. The spark simply ends there but does not prevent placement of other pieces." Until then a tab had to fit a socket or face an empty cell. **Proposed** (Claude's reading, since the designer named only the edge and a side with no socket): a tab still may not press against another tab, or against a socket of another colour.
- **Tabs and sockets stay on the edges** (2026-12-13). On 2026-12-13 the designer had tabs and sockets made into whole squares ("a socket or a tab take an entire 1x1 square each and a tab square will connect to any socket square that is adjacent to it on the board"; colours still matched, one-cell pieces socket only, plain squares allowed), and tried two looks for them ("Dot and ring", then "Shape keys", chosen from four concepts on a design canvas). Then the designer reversed it: "I don't like this design for the pieces. I much preferred the original design with the tabs and sockets. Lets go back to that and we'll find a different way to make it easier to place pieces". **Decided:** the edge tabs and sockets (jigsaw knobs and banded sockets, as before) are back, with the rules, content and balance as they stood before the change (main at 730e39b: tabs may face the edge or a flat side, two sockets side by side, big pieces hit harder, block stops burn, effects last two sparks). Making pieces easier to place is still open and will be found another way.
- **Rainbow connectors** (2026-12-13). After going back to the edge tabs and sockets ("we'll find a different way to make it easier to place pieces"), the designer was asked which way to try first and chose "Wildcard connectors: some tabs and sockets are rainbow and link with any colour; they show up more on pieces with two sockets." Asked how often, the designer chose "About 1 in 6: roughly one piece in three has one; pieces with two sockets get one more often. Common enough to help, rare enough that colours still matter." **Decided:** a rainbow tab links with a socket of any colour and a rainbow socket takes a tab of any colour; about one connector in six is rainbow, so roughly one piece in three has one, and pieces with two sockets get one more often. The name "Rainbow", how it is drawn and the exact rates are **proposed**; see "Rainbow connectors" under "The prototype".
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
- **Pieces do not show their place in the firing order** (2026-12-09): the designer had the numbers removed from the pieces, on the party's board and the enemy's. The order is read by following the spark from piece to piece. Nothing else says it either: it had already come out of the tooltips, and Claude has not put it back there. *(Changed 2026-12-12: a spark trace while arranging shows the order by motion, never as numbers; see the review's answers, question 14, and "The spark show and the arranging trace".)*
- **A piece that has fired fills like a progress bar, wiping from left to right, over the time until the next piece fires** (2026-12-09). In the prototype a lighter copy of the piece is uncovered from its left edge to its right, under the icons; then it clears. Since the sparks fire by distance (the same day) the bar takes as long as the spark takes to cross the piece, a beat a cell, about half a second each at normal speed, and it is full just as what follows that piece fires: Claude's reading of "the next piece", now that the next to fire anywhere may be on a branch or on the other board. Several pieces can be filling at once, on one board or both. The bar always runs left to right, whichever way the spark crosses the piece. A piece that is stopped from firing gets no bar. Someone who has asked their device for less motion sees the piece lit for that time instead. *(Changed by the designer on 2026-12-12: the fill spreads outward from the socket the spark came in by, not from left to right; see "The spark spreads from the socket".)*
- **The enemy's card has no "How its board works" section and does not name the pieces that are new or moved** (2026-12-09): the designer had both removed. The new or moved pieces are still ringed in white on its board, and the card still says in one line that its board changes (since 2026-12-10, "Its board changes every round."). With the section gone, nothing on the screen says how strong the enemy's pieces are as a percent; a piece's real amounts are in its tooltip. *(Changed 2026-12-12: the one line moves off the card in the one-screen phone layout, and an enemy's passive rule may take its place; see the review's answers, questions 5 and 12. Built on a phone the same day: the line is in the enemy's board shown full size; see "The one-screen phone fight". The wide layout keeps the card as it was.)*
- **In a fight, nothing is written over the party's board** (2026-12-09): the designer had "Your board" and the line "The spark reaches all 5 pieces on the board. The numbers show the order." removed from the fight screen. Both are still there while arranging before a fight and on the map, where the line also says when the board is empty or a piece is not connected; the designer spoke only of the fight screen.
- **The party's health is above the party's board, as the enemy's health is above the enemy's board** (2026-12-11). The designer: "Party health should be above the players board just like enemy health is above the opponent board". *(Changed 2026-12-12: in a fight on a phone both health bars move to a strip at the top; see the review's answers, question 5. Built the same day, below 900 pixels wide only; see "The one-screen phone fight". What follows is still how the wide layout is.)* How it is laid out is **proposed**: while arranging before a fight and in a fight, the party's line ("Party" and its block counter; *since 2026-12-13 the block is a blue bar on the health bar*) and its health bar, in the same style as the enemy's, sit at the top of the board's section, directly above the board, on a phone and in the wide layout alike; there is no separate party card, so in the wide layout the side column holds only the enemy, the round's log and the buttons. While arranging, "Your board" and the line about what the spark reaches come between the bar and the board, as "Its board" does on the enemy's card. The party's board still sits on the blue ground and the enemy's on its white card. Once a fight is over the result says how it went and the bar is not shown, as before. The map and the starting shop show the party's health in the strip at the top, as before.
- **A piece's description does not say how many cells it has** (2026-12-10): that is apparent from the piece. With the size gone, Claude also stopped naming the owner beside a piece's name when only one player is playing, and a rare piece is marked by the star before its name alone.
- **A keyword is shown by its name, with a hover tooltip for what it does, and is displayed like the sockets and tabs** (2026-12-10). The designer's example was Anchored. In the prototype a keyword is a dark chip in the row of connector chips; resting the pointer on it, tapping it or reaching it with the keyboard shows what it means underneath. Three things are keywords so far. Anchored ("Cannot be jammed or staggered."); Fixed, Claude's choice, for a piece that has been through a fight in the mode where pieces stay put; and Piercing ("Its damage ignores block."), which the designer approved on 2026-12-10 in place of "that ignores block" in the description, for any piece whose damage ignores block, rare pieces included. The icon drawn on such a piece is unchanged. An enemy's anchored piece shows the chip too; before, its facts did not say it was anchored at all. One limit: the tooltip that follows the mouse over a piece cannot itself be pointed at, so there the chip is a name only, and its meaning is read from the card shown when the piece is clicked, or from a reward or shop card. Other words that could become keywords, if the designer wants: the two kinds of doubling.
- **A piece's description has no "Here: …" line** (2026-12-10): the designer had it removed from piece tooltips. It said what a piece came to where it stood with no Charge ("Here: hits for 8."), and on an enemy's piece what it really did at the enemy's strength ("Here: hits for 1, ignoring block.", "Here, at Charge 2: hits for 3."). What follows is **Claude's choice, proposed and not decided**: an enemy's piece now states its real amounts in its description itself, scaled to the enemy's strength as the fight scales them, so an enemy's Splinter at 12% reads "Deal 1 damage." with the Piercing chip, and nothing more; the Charge line ("Charge 3 (+60%): …", until 2026-12-10 "At Charge 3, up 60%: …") is kept on the party's pieces, and an enemy's piece reached with Charge now has the same line in the same words in place of "Here, at Charge N"; and a piece whose amount grows by round or with its neighbours no longer says what it comes to at Charge 0. For an enemy's piece that grows, the "+N" is scaled on its own and rounded down, while the fight scales the total, so late in a fight it can do a point more than its description adds up to.
- **An added amount is written "+N", not "N more"** (2026-12-10, the designer's wording, as more concise): "Gain 12 block, +5 for each piece touching it." and "Deal 4 damage, +2 for each round the fight has lasted." (shortened on 2026-12-10 to "+5 per piece touching it" and "+2 per round"; see the bullet on the approved rewordings below). Claude first left the two percent wordings as they were ("does 30% more", "do 15% less"); the designer has since reworded expose (see the bullet on "+15% damage" below).
- **A piece's description says "this round", not "for the rest of the round"** (2026-12-10, the designer's wording). "This round, the opponent deals -15% damage." The rule is unchanged: such an effect lasts from when its piece fires to the end of the round. Claude dropped the comma in the two that end with it, as in "Pieces on the opponent's board in the same columns as this one do not fire this round." (now "This round, the opponent's pieces in the same columns do not fire.")
- **A piece's description says "the opponent", not "the other side"** (2026-12-10, the designer's word). "The opponent loses 6 block", "This round, the opponent takes 2 damage whenever one of its pieces fires" (both as reworded on 2026-12-10), and in the round's log "takes 3 block off the opponent". It works for a piece on either board. Claude's choices: keeping the article "the", and saying "the opponent's board" in place of "the other board" to match ("This round, the opponent's pieces in the same columns do not fire"). Since 2026-12-10 a description says "you" where it said "your side"; the round's log still says "its side".
- **"Takes N" is written "takes N damage"** (2026-12-10, the designer's wording): "This round, the opponent takes 1 damage each time it hits you", "You take 3 damage" (as reworded on 2026-12-10). Claude carried it to the round's log, where a number was also bare: "its own side takes 3 damage" (was "costs its own side 3", then "deals 3 damage to its own side"), and "You take 2 damage from thorns." and "It takes 2 damage from burn." (were "Thorns cost you 2." and "Burn costs it 2.").
- **Expose reads "the opponent takes +15% damage"** (2026-12-10, the designer's wording, in place of "every hit on the opponent does 15% more damage"): "This round, the opponent takes +15% damage", and in the round's log "the opponent takes +18% damage". **Claude's choice, proposed:** weaken was reworded to match, so the two read as a pair: "This round, the opponent deals -15% damage" (was "the opponent's hits do 15% less"), and in the log "the opponent deals -18% damage". The minus is a plain hyphen.
- **Shorter wording for pieces and screens** (2026-12-10). The designer was shown Claude's proposed rewordings one by one and approved these. Most are Claude's proposals that the designer accepted; three are the designer's own choice of words. Piece descriptions: several hits "Deal 1 damage ×4"; doubling ", ×2 while the opponent is at half health or less" and ", ×2 while you are at half health or less"; growing "+2 per round", "+5 per piece touching it"; burn "This round, the opponent takes 2 damage whenever one of its pieces fires" (the designer's choice; they did not like "it fires"); thorns "This round, the opponent takes 1 damage each time it hits you" (the designer's choice; they did not like "it lands"); ward "Ignore the next hit this round" ("the next 2 hits"); "The opponent loses 6 block"; "+2 Charge for the pieces after it"; "Deal damage equal to your block" ("50% of your block"); "You take 8 damage"; jam "This round, the opponent's pieces in the same columns do not fire", cut "...lose their Charge"; "Clear the opponent's effects from your board this round"; "you" in place of "your side" throughout; and Piercing as a keyword (see the keyword bullet above). The Charge line reads "Charge 2 (+40%): 9 damage." in the same words as the description. Screens: a tapped piece "Drag it, or tap a cell." and in a fight "Costs 1 adjustment."; over the board "3 of 5 pieces connected." ("All 5 pieces connected.", "1 piece connected."); "Not connected."; a piece with two sockets "Fires once per socket the spark enters."; the enemy's card "Its board changes every round."; the lobby's modes "Rearrange freely between fights." and "Pieces lock in place after their first fight. Enemies are weaker."; the invite code "Share this code. Keep this page open: the game runs on your device."; the map "Choose where to start." and "Choose where to go next."; and an event's "+8 max health." (typed by the designer, in place of "Full health goes up by 8."). The enemies' one-line descriptions, which no screen showed, were deleted. **Claude's choices, proposed and not decided:** the round's log follows the same style where it reads well ("Firebrand (Charge 2): 9 damage.", "1 damage ×4", ", ×2" for a doubled hit), keeps ", ignoring block" since the log has no chips, and stays in the third person ("its own side takes 3 damage", "raises thorns of 1"); and the map's legend says "Heal, or train to raise max health." to match the designer's "max health".
- **The coin is the same icon everywhere** (2026-12-10). The designer noticed that a shop's prices had a different coin from the counter at the top right: it was the same drawing, gold in the counter and solid black on a price button. It is now one gold coin with a dark rim in both places.
- **A tooltip does not say where a piece comes from** (2026-12-09). *(Limited 2026-12-12: a reward's trophy frame will show that a piece is the beaten enemy's own; tooltips stay as they are. See the review's answers, question 15.)* Gone: "A Keeper piece: only a Keeper is offered it", "An enemy's own piece: it is won, never bought or found", and "Thornling's piece" beside the name of a piece on the enemy's board. Claude took the first two off every place a piece's facts are listed, which is also the card shown when a piece is tapped, the lobby, and the cards for rewards and shop stock, since on a phone those are the tooltip. A shop still says "For a Keeper" under a piece another class cannot buy, because that says who may buy it.
- **Tooltips say only what the piece does not already show** (2026-12-08). The designer had four lines taken out as redundant text that bloats the tooltip: the two below about tabs, "On its board it fires 2nd" from an enemy's piece, and "Only Thornling has this piece". Claude took "Fires 2nd" off the party's own pieces for the same reason, since the number was then on the piece; what a piece comes to at its Charge is still there, and for an enemy's piece so are its real amounts.
- **There is no "Leave for now" button; a main menu button sits at the top left** (2026-12-08, "maybe the top left"). In the prototype it is a small button beside the heading of every screen in a run, and the heading stays at the top of the window so it can always be reached. Online it reads "Leave game". The run is saved at every step, so nothing is lost by pressing it.
- **The tooltip does not explain several tabs, or no tabs** (2026-12-08): the designer had the note that the spark splits removed, as already apparent to the player, and then the note that the spark stops at a piece with no tabs. Both are gone from the card shown when a piece is tapped as well. The note about two sockets is still there.
- **Pieces have a hover tooltip** (2026-12-07). With a mouse, resting the pointer on a piece shows its name, owner, size, connectors and effects, and for a piece on the board when it fires and at what Charge. It works on the board, among the spare pieces and on the small pictures of pieces owned. A finger has no hover; tapping a piece shows the same facts.
- **Right clicking a piece that is on the board removes it** (2026-12-07): it goes back to its owner's spare pieces. In a fight that costs an adjustment, like any other way of taking a piece off. With a finger, drag the piece back to the spare pieces or use Take off.
- **The piece in hand moves smoothly and a ghost of it sits on the grid** (2026-12-07, after the first version snapped the piece itself to cells and felt sticky). The ghost shows the cell the piece would land on.
- **Nothing marks where a piece may go; the player works that out** (2026-12-07). The green circles on legal cells are gone. In the prototype the ghost appears on any cell, whether or not the piece fits there, and a drop the rules refuse says why. Whether the ghost should also stay silent about fit is Claude's reading of this, not something the designer said.
- **A piece shows only the type of its effects, not numbers** (2026-12-08): the numbers on the pieces were too small to read. Players mouse over a piece to see the numbers. In the prototype each effect is an icon, and resting the pointer on a piece, or tapping it on a phone, shows what it does and, where it has Charge, what that comes to. The place in the firing order stayed on the piece for a day, as Claude's call, until the designer had that removed too (2026-12-09). Taking the Charge percent off the piece along with the amounts was also Claude's call.
- **More pieces, and more variety in what pieces do** (asked for 2026-12-08). Which pieces and which mechanics is proposed; see "The new pieces".
- **More effects** (asked for again 2026-12-08, after seeing the list of the 13 there were). Which effects is proposed; see "Healing and the newer effects".
- **The boards are one row bigger** (2026-12-08): the party's board and the enemy's each gained a row. In the prototype that is 5 rows for one player, up from 4.
- **Players can place pieces while on the map** (2026-12-07), not only just before a fight. In the mode where pieces stay put, a piece put down on the map can still be moved until a fight begins with it on the board.
- **Where a piece's tabs and sockets sit, and their colours, are random; colours may lean on the piece's pool and effect** (2026-12-11). The designer: "Pieces' tabs and sockets positions and colors should be randomized but may prioritize certain colors based on their card pool and effect." Asked when the connectors are rolled, the designer chose "Each copy: every piece you are offered rolls its own. Two Firebrands in one run can differ." The designer also accepted that the number of tabs and sockets each piece is designed with stays as it is, so the strength rules above (more inputs stronger, more outputs weaker, no output strongest) still hold; only where they sit and their colour (the connector type: ember, tide or gale) is random. Nothing decided earlier is replaced; the hand-placed connectors of the written pieces, which were Claude's, are (see "Rolled connectors" under "The prototype").
- **Players read the three kinds of connector as red, green and blue** (2026-12-11), not Ember, Tide and Gale. The designer: "Instead of gale and ember and whatever the other one is, just use red green and blue".
  - *Proposed (Claude's, not decided):* ember is shown as Red, tide as Blue and gale as Green, following the colours they already had; every chip, tooltip and spoken label uses those words ("Red socket", "Blue tab"). The ids stay `ember`, `tide` and `gale` in the content, the rules, the code and saved runs. Red is made a truer red: #e01b14 on pieces (was #f2440a) and #ff3a2a on chips (was #ff5a1f; dark text on it 5.1:1). Blue and green are unchanged. The knob shapes stay pointed (red), round (blue) and square (green), a second cue for colour blindness. Piece colours by effect are unchanged. "Red" now means both a damage piece and a connector, and "blue" both a block piece and a connector; the designer has decided that is fine (2026-12-11, "It's fine"). A refused drop now reads, for example, "Delta's blue tab does not fit Sparkler's red socket."

### Combat
- ~~**Fights run in rounds.**~~ Replaced on 2026-12-12: fights have no rounds; see the next items and "Separate spark timers" under "The prototype".
- **Each side's spark runs on its own timer** (2026-12-12). The designer: "I want the rounds to happen automatically" (22:52), then "As soon as the last spark ends, start it again until the combat ends. Your spark and your opponents trigger on separate timers" (22:53). Asked how long effects last with no rounds: "Block lasts until combat ends. Other effects last a fixed number of sparks. For example, burn ticks every time the opponents spark restarts and then loses half its stacks". Asked when the enemy's board changes: "Never during a fight". Asked about fatigue: "After a set time: after about 30 seconds of fight at normal speed, both sides start losing a growing share of their health every few seconds." How it is built is proposed; see "Separate spark timers (built 2026-12-12)".
- **Big pieces hit harder** (2026-12-13). Asked whether the strength rules should price in what a piece's cells cost in speed, the designer chose "Big pieces hit harder: price speed in: a 3–4 cell piece gets bigger numbers to make up for slowing the spark, so big and small pieces stay worth taking." The older strength rules (more inputs stronger, more outputs weaker, no output strongest, complex shapes stronger) stay. How much is proposed; see "Speed, burn, how long effects last and party size (built 2026-12-13)".
- **Block stops burn** (2026-12-13). The designer chose "Block stops burn: burn is used up against block like any hit; stacked block also shuts burn out." (This replaces Claude's proposal that burn ignore block.)
- **What lands on a side lasts two sparks** (2026-12-13). The designer chose "Two sparks: they last through the target's next whole spark, so they always catch something." (weaken, expose, jams, cuts, severs, staggers).
- **A bigger party is tuned to a win rate** (2026-12-13). The designer chose "Tune to a win rate: keep the 35% as a starting point and tune it so parties win a little more often than a lone player (about 40–50%)."
- **The enemy shows what it will do each round**, as in Slay the Spire. Since 2026-12-07 what it shows is its board (below), not a written move.
- **Some of what the enemy does targets the arrangement itself.**
- ~~**Players get a few adjustments between rounds.**~~ Replaced on 2026-12-12, see the next item.
- **Nothing moves in a fight** (2026-12-12). The designer: "I want the rounds to happen automatically and pieces cant be moved during combat ever". Once a fight begins, no piece is put down, moved, turned or taken off, in either mode; there are no adjustments. (The designer had asked minutes before, "We need to remove the number of changes allowed per combat for the mode where changes are allowed", and replaced it with this.) **Proposed readings:** the board is still arranged before the fight, on the arranging screen where the enemy's opening board is shown (the designer said "during combat"); the enemy's board still changes between rounds; in "Pieces stay put" a piece that has been through a fight still stays where it is between fights. *The rounds happening automatically and the separate timers were built the same day: see "Separate spark timers (built 2026-12-12)".*
- **No active abilities during playback.** Nothing is pressed while the spark runs.
- **No summary of what the round will do** (2026-12-07): the players work it out. First the designer had the line about damage to the party removed ("You take nothing", "This loses the fight"), then the whole "If the spark runs now" line, including what the enemy would lose. *(Still stands. Limited 2026-12-12: the rows or columns that an enemy's threats aim at will be marked on the party's board before the round, with no amounts; see the review's answers, question 1.)*
- **The section "What happened last round" is called "Combat log"** (2026-12-11). The designer: "What happened last round should be called combat log". It is still a collapsed panel under the boards (proposed).
- **The Combat log keeps the whole fight** (2026-12-11). Asked whether it should keep the whole fight rather than only the last round, the designer chose "Whole fight, newest round first: every round under its own 'Round 3' heading, latest at the top." How it is built is proposed; see "Bash and Charge, and the whole-fight log" under "The prototype".
- **Bash ignores Charge** (2026-12-11). Asked how to bring the Keeper down from 54% of lone runs, the designer chose "Bash ignores Charge: those pieces deal damage equal to your block as it stands, with no Charge bonus on top. A small rule change; the strength rules stay." The details and the measurements are proposed; see "Bash and Charge, and the whole-fight log".
- **Each enemy has a board of its own** (2026-12-07). It is generated from a predefined set of pieces, and that set includes at least one piece that is unique to that enemy. (In a run's first few fights the enemy does not use its unique pieces: see 2026-12-11 below.)
- **The enemy's board replaces its list of moves** (2026-12-07, the designer's choice from two options). A spark runs through the enemy's board and its pieces attack and block as the players' do. The written moves are gone.
- **A cut has to be easy to understand** (2026-12-08). The designer found Wing Shear's text too confusing ("what does cut mean in this context?") and asked for an easier description or a simpler design. Claude chose the simpler design; see "Enemy boards in the prototype".
- **The unique pieces do the jams and cuts** (2026-12-07, chosen from two options). Each enemy's special piece carries its trick: when it fires it jams or cuts the other side's board. A player who wins that piece uses it against the enemy's board in the same way. (In a run's first few fights the enemy does not use them: see 2026-12-11 below.) Not every enemy's trick is a jam or a cut: Thornling's is thorns, and four of the six enemies the designer chose on 2026-12-12 carry a stagger, piercing hits, burn or doubling at half health, as the designer saw when choosing them (see below).
- ~~**The enemy's board changes each round** (2026-12-07, chosen from three options): it adds or moves a piece, and the players see the new board before they adjust.~~ Replaced on 2026-12-12: the enemy's board never changes during a fight (the designer: "Never during a fight").
- **Fight rewards come from the same pool of pieces as the enemy** that was beaten (2026-12-07). Since 2026-12-08 that is one of the three pieces offered; see "Run" above.
- **Effects trigger as they happen in the chain, not at the end of it** (2026-12-07). The designer's reason: players who do not block early enough in their chain may take damage even if their block is high later in the chain.
- **The two sparks fire by distance** (2026-12-09, the designer's choice from four options, after asking why the boards took turns). A piece fires when its spark has travelled as far as that piece, so long pieces and long paths fire later, and where a piece sits on its board sets when it fires against the other board. The other three are under "Considered and not chosen". How distance is counted is Claude's; see "Enemy boards in the prototype".
- **Fatigue** (2026-12-11). The designer: "After a few rounds start a fatigue system that damages both sides equally until one side wins". *By time since 2026-12-12 (decided): "after about 30 seconds of fight at normal speed, both sides start losing a growing share of their health every few seconds."*
- **No complex mechanics from enemies early in a run** (2026-12-11). The designer: "Complex Mechanics like jamming shouldn't be available for enemies until after the first few fights". What counts as complex is Claude's; see "Enemy boards in the prototype".
- **The first few fights are the first 2** (2026-12-11). Asked whether 3 was right, the designer chose "First 2 fights: tricks arrive sooner."
- **The first 2 fights have a big plain hit instead of tricks** (2026-12-12). Asked what a run's first 2 fights should have, now that enemies have aimed threats and those fights have no tricks, the designer chose "A big plain hit only: one heavy ordinary hit a round that block answers, with no aiming and no marked lanes until fight 3." How the prototype does it is proposed; see "Threats".
- **A countdown shows as dots on the piece** (2026-12-12). Asked how a threat that counts down ("in 2 rounds: heavy damage") should show on the enemy's board with no numbers on pieces, the designer chose "Pips on the piece: small dots on the piece, one per round left." (Not a drawn fuse.) How they are drawn, and the keyword, are proposed; see "Threats".
- **A missed threat costs about a quarter of the party's health** (2026-12-12). Asked how much a big threat nobody answers should cost, the designer chose "About a quarter of your health: one missed threat hurts; two in a fight is serious." How it was tuned and measured is proposed; see "Threats".
- **Smashes hit harder** (2026-12-12). Told that a smash nobody guarded cost a median of 0% of health for the Keeper and the Weaver and 6% to 16% for the others once block had softened it, the designer chose "Hit harder: raise smashes so one that gets past your block still costs about a quarter of your health." A guard still stops it entirely. How it was done is proposed; see "Path-reading pieces (built 2026-12-12)".
- **Fatigue stays, as a safety net, starting later** (2026-12-12). Asked what to do with fatigue once fights have an arc and are tuned to about 3 rounds, the designer chose "Keep as a safety net: it stays but starts later, so it only ever ends a fight that has truly stalled." *Built 2026-12-12: it starts in round 10, 12 and 14 (ordinary, hard, boss) where it started in 6, 8 and 10; see "The fight arc and shorter floors".*
- **Block also softens a smash** (2026-12-12). Asked, once threats were live, whether it is fair that a smash ignores block and is stopped entirely by a guard, the designer chose "Block also softens it: ordinary block reduces a smash too, and a guard in the lane still stops it outright." Built the same day; see "The fight arc and shorter floors".
- **The big plain hit of the first two fights is about 10% of a lone party's health** (2026-12-12). Told that it was about 3.5%, the designer chose "Raise it to about 10%: noticeable if you don't block, still survivable; retuned in the coming rebalance." Built the same day (20 of a lone party's 200).
- **Bosses keep both their threats** (2026-12-12). Asked whether bosses should keep two threats (the countdown blow and an older jam or cut), the designer chose "Keep both: bosses stay the hardest fights, with two things to answer; the rebalance tunes their numbers."
- **A sever only slows the spark** (2026-12-12). Told that a sever aimed at the entry row can cut off almost the whole board, the designer chose "Sever only slows it: pieces after a sever still fire, but with no Charge, like a cut." How it still differs from a cut, and that it keeps its name, is proposed; see "The fight arc and shorter floors".
- **New enemies for floors 2 and 3** (2026-12-12). Asked whether the later floors should have new enemies, the designer chose "Yes, propose some". Claude proposed six, three a floor: Hookbill, Bore Weevil and Twinscale (hard) on floor 2; Ash Moth, Gorehorn and Hollow Mantis (hard) on floor 3. Shown the six with their pieces and asked which to build, the designer said "Build them all". So the six exist and are met on those floors; their pieces, amounts, health, starting pieces and sets are proposed. Not answered: whether the first four ordinary enemies should still appear on floors 2 and 3. See "New enemies for floors 2 and 3".

### Carried over from the track, and still wanted unless the designer says otherwise
These were decided for the track on 2026-12-05. The prototype keeps them in 2D form.
- **Three connector types to start.**
- **Unbroken runs build power.** Each piece along the path adds to a counter (Charge) that strengthens the pieces after it.
- **Connectors that meet must match.** On the track every touching pair of pieces had to match. On the board a tab must fit the socket it points at (see "The prototype").

### The look (decided 2026-12-06)
- **The art style is "Pop".** The designer chose it from four mock-ups of the fight screen (Runeglass, Tabletop, Field Notes, Pop). Pop is flat and bright: pieces in solid colour with thick dark outlines and hard drop shadows, white cards with the same outline, pill-shaped buttons and counters, and rounded chunky type. The mock-ups, with Pop carried over to the map, the shop and an event, are on a design canvas: https://claude.ai/artifact/PRSf1Xp9pXah6nLZa5263q
- The values are proposed, not decided: type Fredoka; outline #14142b; background blue #3b4be0; board navy #1b1f5e; player colours yellow #ffd23f, pink #ff8fb8, lilac #b79cff and cream #f4f1e6; connectors Red #e01b14 (ember; #f2440a until 2026-12-11), Blue #0b7fd6 (tide), Green #0e9a4f (gale) (darker since 2026-12-09; chips use #ff3a2a, #19a7f0, #1fbf6b); pieces by effect red #ff7a6b, blue #6cb8ff, orange #ffb347, purple #cfa6ff, green #8fe6a0; the main button mint #7df2a8. The player colours are now for a player's swatch, the tint of their panels and the dot on their pieces, not the pieces themselves.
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
- **The defeat dialog and the end-of-run screen need work** (2026-12-11). The designer: "The defeat dialog and the run is over screen need work", without saying what is wrong or how. What the prototype now does is proposed; see "The end of a fight and the end of a run".
- **The end-of-run screen marks a floor lost before its boss differently** (2026-12-11). The floor the run ended on showed the boss's red crown with a cross even when an ordinary enemy had won. The designer chose "Different mark before the boss: a plain cross (no crown) when you fell before the boss; the red crown only when the boss beat you."
- **There is a single player version** (asked for 2026-12-07).
- **Multiplayer has a lobby that players join with an invite code** (asked for 2026-12-07). How the prototype does both is under "Playing alone and together in the prototype"; all of that detail is proposed.
- **Online, moving on from a fight's result waits for everyone** (2026-12-11). Any one player's "Rewards" or "Continue" moved the whole party on. The designer chose "Wait for everyone: the party moves on once every connected player has pressed it." It works as the other steps that wait do (see "Playing alone and together in the prototype").

### Answers of 2026-12-11 that change nothing
Asked the same night, the designer kept these as they are:
- Bigger parties winning more often than a lone player is fine ("Leave it").
- The enemy's own piece is still offered after a fight when the player already owns it ("Keep offering it").
- The four pieces named with the old connector words keep their names ("Leave them").
- Red and blue meaning both a piece's effect and a connector type is fine ("It's fine").
- Rerolls stay in every shop ("Every shop").
- In the mode where pieces stay put, a piece is locked for the rest of the run ("Yes, locked for the run").
- The party heals to full after the first two bosses ("Heal to full").
- The board stays behind "Look at your board" on the map, at rests, shops and events ("Leave it collapsed").
- The party shares one health bar ("Shared, as now").
- Sparkler and Bellows stay generic ("Yes, generic").

### The review of 2026-12-12 and the designer's answers

The designer felt the game was "missing something" and asked for four reviews: gameplay, the screens, variety and replayability, and the unit tests (2026-12-12). The reviewers came to one finding from four sides: in a fight there is nothing to answer, since the enemy threatens nothing in particular; in a run there is nothing to build toward, since no piece cares what it is linked to; and in a round there is nothing to watch, since the spark is never drawn. Their recommendations were merged into twenty questions, which the designer answered one at a time. The answers below are **decided**. **How each one will be built is not decided**: the builders will propose it, and it will be recorded here as proposed when it is built.

1. **Enemy threat.** Fights were decided before round 1: one early block soaked up the enemy's crowd of small hits, and a reviewer beat the first boss without a single adjustment. The designer chose "Big aimed threats, shown": each round the enemy has one or two big threats, and the rows or columns they target are marked on the party's board beforehand, with no damage totals. This changes the reading that a jam or a cut is drawn only once its piece fires (see "No forecast" under "The prototype"). Nothing adds up the round, so "No summary of what the round will do" stands.
2. **Builds.** No piece cares what it is linked to, and an automated player that takes the biggest number that fits meets the win targets. The designer chose "Path-reading pieces": about 30 set-up and payoff pieces that react to what fired before them on the spark's path, two themes per class. They are weak alone and strong together, so the strength rules of 2026-12-06 (more inputs stronger, more outputs weaker, complex shapes stronger) now apply to plain pieces only, not to these.
3. **Fight stage.** The whole screen is drawn again on every change, so a fight can barely move. The designer chose "Web stage": keep the web build and add a fight stage that stays on screen and plays each round as a timeline, drawn with today's shapes, with a faster renderer later only if effects need it. Not Godot for now.
4. **Spark show.** The spark is never drawn, and a big hit looks like a small one. The designer chose "Full show": a visible spark, effects that fly to their target, hits sized by amount, Charge shown on the spark, and a round total afterwards. Numbers appear only where a hit lands, never on pieces, and nothing is shown before the round.
5. **Phone fight.** On a phone only 1.5 to 2.5 rows of the party's own board showed while a round played. The designer chose "One-screen layout": health bars at the top, a smaller enemy board, the party's board large, and no scrolling while a round plays. This replaces the decision that the party's health sits directly above the party's board (2026-12-11), and the enemy card's one line moves off the card.
6. **Fight arc.** Round 5 played like round 1, and fatigue exists because some fights could not end. The designer chose "Arc and shorter fights": countdown blows, effects that carry between rounds, and fights tuned so that a good board wins in about 3 rounds. This replaces the round targets of 2026-12-11 (ordinary fights 3 to 5 rounds, bosses 5 to 8). The target of 30% to 40% of runs won by each class for the automated player is not changed by it.
7. **Charms.** Everything found in a run is a piece, coins or a little health, so nothing changes how the game plays for the rest of a run. The designer chose "Charms everywhere": about 25 charms, kept for the run, that bend a rule of the board, found after bosses and hard fights, in shops and at some events.
8. **Link colours.** A connector's colour only decides what may join what; the fight never looks at it. The designer chose "Colours give bonuses": each link colour adds a small effect as the spark crosses it, and some pieces count links of a colour.
9. **Fitting.** Many pieces never fit (4 of 10 in one reviewer's run). The designer chose "Workbench and try-on": repaint a connector, add a tab or upgrade a piece at rests and shops, some wildcard connectors, and trying a reward on the board before taking it. Connectors stay rolled for each copy.
10. **Class rules.** The four classes differ in their numbers, not in how they play. The designer chose "Signature piece each": classes stay pools, and each offers one signature piece that shows its idea. Not a rule or resource of its own for each class.
11. **Co-op.** No piece cares whose piece fed it. The designer chose "Hand-off bonus only": a bonus when the spark passes from one player's piece to another's. No pieces for pairs of classes, no passing pieces or coins, and no second class for a lone player.
12. **Encounters.** The same three bosses come in the same order every run, about half the enemies' own pieces are a jam or a cut, and all ten events are seen by a player's second run. The designer chose "All three": boss pools shown on the map, a passive rule for every enemy, and events that change pieces or give charms.
13. **Sound.** The game is silent. The designer chose "Not yet": it stays silent for now.
14. **Teaching.** Charge, the firing order, that short paths fire first and what jams do are learned only by failing. The designer chose "Trace and lesson fights": while arranging, a faint spark runs through the board showing the path and growing brighter with Charge, with no numbers and no result; and the first fights each teach one rule. The trace shows the firing order again, by motion, never as numbers.
15. **Screen feel.** Outside a round every change is a hard cut, and a boss falling ends like any win. The designer chose "All of it": moving transitions, feedback on every action, reward cards that deal in, tiered endings, and a trophy frame on the enemy's own piece in a reward, which shows where that piece came from (the tooltip decision of 2026-12-09 was about the length of tooltips).
16. **Run length.** A run is 24 stops, and most carry little. The designer chose "Cut to 5-6 stops": after the fight changes land, each floor has about 5 or 6 stops, every one a real choice. This replaces "8 stops each" (2026-12-11). The run's 1 to 2 hours stands.
17. **Empty choice.** Nothing checks whether a player's choices matter. The designer chose "Report every balance pass": the simulator reports how much each kind of decision moves the runs won whenever the game is rebalanced.
18. **Test speed.** The tests take 13 to 14 seconds, almost half of it two avoidable costs. The designer chose "Fast and full sets": quick tests after every change, the full set before each deploy and in the deploy check.
19. **Whole runs.** No test plays a whole run with the real content. The designer chose "Runs with rule checks": about 20 seeded runs to the end before each deploy, with every rule checked after every step.
20. **Screen tests.** The screens have no lasting tests. The designer chose "One lasting walk": a browser walk through the real screens with the designer's screen rules as checks, before every deploy.

The order of the work is a plan (kept outside the repository, with the reviews, in the coordinator's working folder), not a decision.

## The prototype

Play it: https://evan-rawson-software.github.io/chain-track/

A run for one player, or for up to four on a device each with an invite code: three floors, each a map of 8 stops and a boss, with fights, events, shops and rests, in either of the two modes. (Until 2026-12-11 it was one map of 8 rows, then called floors, and one boss.) Every enemy has a board of its own. The first question it was built to answer still stands: is arranging the board, then repairing it round by round, fun? The run adds a second: does a collection that outgrows the board make for good choices? Enemy boards add a third: is reading the enemy's board, and timing your own against it, a good puzzle?

Everything below was chosen by Claude to make the prototype playable. **All of it is proposed, none of it decided.** The numbers live in `content/*.json`.

- **Board:** 8 cells wide. 5 rows for one player, plus 2 rows for each further player (8 by 7 for two, 8 by 11 for four), and one more row for each of the first two bosses beaten (so 6 and 7 rows for one player, 13 for four on the last floor; the rows gained are decided, the rest is proposed). The enemy's board is the same size. The spark enters at the middle row of the board as it was before any rows were gained.
- **Spark:** enters from the left edge at a marked row. Three or four players get two entry points.
- **Pieces:** 93 written shapes of 1 to 4 cells (49 until 2026-12-08, 95 until lookalikes were merged on 2026-12-11, 83 until the balance overhaul added 10 the same day; see "Lookalikes merged" and "Balance overhaul"), plus generated rare pieces of 5 to 8 cells. Bigger shapes have the bigger numbers. Each piece can be turned in quarter turns.
- **Tabs and sockets:** each piece has a socket (a notch) and usually one or more tabs (knobs that stick out). A socket is an input and a tab is an output. Of the 93 written pieces, 21 have two or three tabs, 13 have two sockets (none smaller than three cells), 20 have no tab at all, and 42 are plain with one of each. They come in three shapes: Ember is pointed, Tide is round, Gale is square. Each also has its own colour. Since 2026-12-11 players read them as Red, Blue and Green. Since 2026-12-11 a written piece says only how many of each it has: every copy of it that a player is offered, and every piece on an enemy's board, rolls where they sit and their shapes (see "Rolled connectors"). Until then every copy of a piece was the same, with a socket on the west side of its first cell and the rest placed by hand.
- **The look:** each piece is drawn as one continuous puzzle-piece outline with rounded corners. A tab is a knob on a narrow neck; a socket is the matching cut-out. (The designer asked twice for this, the second time for "closer to puzzle piece shapes".) Pieces are still built from square cells underneath.
- **Fit:** a tab fits a socket of the same shape, and then the two pieces are linked. A tab may also point at an empty cell, and since 2026-12-12 at the edge of the board or a flat side of another piece (decided), where the spark goes no further. A tab may not press against another tab or a socket of another shape (proposed). A socket may face anything.
- **Path:** the spark comes in through a piece's socket and goes out through its tabs. A piece with no tabs ends its branch, and hits harder for its size in return. A piece with two or three tabs splits the spark, which follows one branch to its end before the next.
- **Loops:** each socket takes the spark once a round, and a piece fires every time one of its sockets takes it. A two-socket piece therefore fires a second time if the spark is led back round into its other socket, with whatever Charge was built on the way round. Then the loop ends, because the sockets after it are used up. Nothing can fire more often than it has sockets. The second socket can also be fed by another branch of a split, with no loop at all, and the piece still fires twice.
- **Making a loop:** any piece with two sockets can close a loop, if a path leads from one of its tabs back round to its other socket with matching shapes. Since connectors are rolled, how easy that is depends on the copy. *(Changed 2026-12-12: a copy's two sockets always sit side by side on one side (decided), so a piece with two tabs side by side, or two neighbouring pieces, can feed both; and the Weaver's path-reading pieces (Spindle, Bobbin, Loom) pay for a piece that fires twice. See "Path-reading pieces".)* Until 2026-12-11, Monsoon, Meteor, Cyclone, Forge and Whirlpool had their tab and their second socket one above the other on the same side, and three 2-cell hooks (Riptide, Backdraft, Recoil; since merged into Breakwater, Firebrand and Bellows) took the spark in and sent it straight back, so one hook of the right shapes closed a loop. The five big pieces' placings are still written in `content/pieces.json` (the tests and the strength rules read them), but no copy has them unless its roll comes out that way; a test makes its own hook to check them.
- **Strength of the written pieces:** set by hand to follow the decided rules, and held there by tests that compare pieces of the same size. Roughly: a plain piece is worth 20, 50, 100 or 140 for 1 to 4 cells (4, 10, 20 and 28 until every amount was multiplied by 5 on 2026-12-12; see "Bigger numbers"); no tab multiplies that by about 1.75, two tabs by 0.7, three by 0.5; a second socket by about 1.4; and an L, T or zigzag outline adds 15% to 30% over a bar or square. The strongest written piece is Cataclysm: 4 cells, two sockets, no tab, 300 damage (60 until 2026-12-12).
- **Rare pieces:** each player has a 50% chance per deal of one extra, rare piece, marked with a star. It is generated from the deal's number: a random continuous shape of 5 to 8 cells with no holes, at most 4 by 4, with one to three sockets and up to three tabs. Its strength is worked out, not chosen. It starts at 30 per cell (6 until 2026-12-12). Then one percentage is added up: 8% for every corner in its outline beyond the 4 of a plain block, 40% for each extra socket, and by tabs +75% for none, nothing for one, -30% for two and -50% for three. The result is capped at 600 (120 until 2026-12-12), twice the strongest written piece. Those numbers are in `content/rules.json`. (At first the bonuses multiplied each other, and one piece came out near 190.)
- **Charge:** each piece on the path adds 1 for the pieces after it on its branch. Each of the first 4 points adds 20% to a piece's amounts, each of the next 4 adds 10%, and each point after that adds 3%. So Charge 4 is +80%, Charge 8 is +120% and Charge 20 is +156%. (Until 2026-12-06 every point added 20%, which ran away on long paths.) One long path through everybody's pieces is therefore worth more than several short ones, which is the main reason for players to link their pieces together.
- **Effects:** damage (sometimes several hits), block, weaken (for the rest of the round the other side's hits do that percent less, to a most of 75%), extra Charge, thorns (for the rest of the round the other side takes that much for every hit it lands), the jam and the cut described under "Enemy boards in the prototype", and the ones listed under "The new pieces" and "Healing and the newer effects". No piece a player can have heals. A piece means the same on either side's board: damage goes to the other side, and block to its own. Four written pieces are **anchored** (Keystone, Rivet, Mooring, Stockade), and so is Gorehorn's own piece, Gore (since 2026-12-12): they cannot be jammed or staggered.
- **Health:** one shared pool, 200 per player (40 until 2026-12-12, when every amount was multiplied by 5; 30 until 2026-12-07, raised because an enemy board lands many small hits and some always get through). Block lasts for the round. *(Since 2026-12-12 block lasts the whole fight: see "Separate spark timers".)*
- ~~**Adjustments:** 2 per player per round. One adjustment moves and turns one of your own pieces, or takes it off the board.~~ None since 2026-12-12: nothing moves in a fight.
- **Spare pieces:** every piece not on the board. There is no limit yet.
- **Enemies:** fourteen, in three tiers, each with a board of its own: eight ordinary (Bramble Brute, Mire Toad, Thornling and Shearwing on every floor; since 2026-12-12 Hookbill and Bore Weevil on floor 2 only, Ash Moth and Gorehorn on floor 3 only), three hard (Lockjaw on every floor, Twinscale on floor 2, Hollow Mantis on floor 3) and three bosses (since 2026-12-11). Until 2026-12-12 there were eight: four ordinary, one hard and three bosses. See "Enemy boards in the prototype" below.
- **No forecast:** the screen does not say what a round will do to either side (see "Combat" under "Decided so far"). The firing order is not marked on either board. A piece's amounts at its Charge are in its tooltip and in the card shown when it is tapped, not on the piece. A jam or a cut is not drawn on a board until the piece that causes it fires. *(Changed 2026-12-12: the lines an enemy's threats aim at are marked on the party's board before each round, with no amounts; see "Threats".)*

A rough check of single fights with two automated parties (`npm run sim`: 2 players, a full deal of 7 pieces each, enemy pieces at 40% strength, 30 deals): one that arranges for the enemy's opening board and never adjusts wins 47% to 97% depending on the enemy; one that also adjusts each round wins 57% to 100%, between 3 and 24 points more. Reacting to the enemy's changing board is worth most against Mire Toad and Mirror Warden. The automated party is poor at arranging a 2D board, so the figures understate what a person can do. It connects about 7 of its 14 pieces and does not build loops on purpose.

### Enemy boards in the prototype (built 2026-12-07)

The designer decided the six points under "Combat" above: a board for each enemy, made from its own set with a unique piece; the board replaces the moves; unique pieces jam and cut; the board changes each round; rewards come from the enemy's set; effects land as they happen. Everything below is how the prototype does that, and is **proposed**.

- **Same size as the party's board.** The enemy's board is 8 wide and as tall as the party's, rows gained in the run included, with the spark entering at the same places. So a column or a row on one board means the same column or row on the other. That the enemy's board grows with the party's is decided (2026-12-11); the run gives it the party's rows gained when it lays the board out.
- **Both sparks run at once, and each piece fires when its spark reaches it.** That the order goes by distance is decided; these details are proposed. The two sparks set off together. A spark takes one beat to cross each cell of a piece, whatever the piece's shape and wherever its tab is, so a piece is reached once every cell of the pieces before it on its path has been crossed: the first piece at 0, a piece behind a two-cell piece at 2. A piece fires as it is reached, not once it has been crossed. After a split the spark goes down every branch at once, so branches keep step with each other instead of one waiting for the other; each piece still has the Charge of its own branch. A piece that is stopped from firing is still crossed, and takes as long. When pieces on the two boards are reached at the same moment the party's fires first, and two on one board fire in the order of the path (the first tab written first). Every effect lands the moment its piece fires: block stops only the hits that come after it, and the fight ends the moment either side reaches 0. So a small piece early on the path fires before a big one can be crossed: block or a ward behind one cell is up at beat 1, behind a four-cell piece not until beat 4. Until 2026-12-09 the boards took turns, the party's first piece, then the enemy's first, and so on, which was Claude's choice and made the size of a piece and the shape of a path count for nothing in the timing. *(Changed by the designer on 2026-12-12: inside a piece the spark now spreads from its socket and each branch leaves when it reaches its tab, so the cells counted are those from the socket to the tab, not every cell of the piece; see "The spark spreads from the socket".)*
- **Everything ends with the round:** block, weaken, thorns, jams and cuts. Nothing is carried into the next round on either side. *(Changed 2026-12-12: a countdown piece's rounds left are carried from round to round, the first state a fight carries; see "Threats". Effects that carry are still to come.)*
- **A jam** stops a piece from firing if any of its cells is in a jammed column or row; the spark passes through it with no Charge. **A cut** takes the Charge from a piece if any of its cells is in a cut column or row: the piece still fires, but with no Charge, and the count starts again from it. Until 2026-12-08 a cut was a line between two columns or rows, and a link crossing it lost its Charge while a piece lying across it was safe. That was hard to say in a tooltip and hard to read on the board, so a cut now covers the same ground as a jam and the two differ only in what they do there. The first piece on a path has no Charge to lose.
- **Where a jam or a cut lands** is set by where the piece stands on its own board. A piece that jams or cuts columns does so, on the other board, in every column it stands in; a piece that jams or cuts rows, in every row. The tooltips say it without either word: "This round, the opponent's pieces in the same columns do not fire", and "...lose their Charge". So turning or moving such a piece changes what it hits, for the enemy and for a player who has won one.
- **When it lands** is set by where the piece comes in its side's path: only pieces that have yet to fire are troubled. A jam late in the enemy's path does little; one that fires first stops most of a board. This is the main thing the players read from the enemy's board.
- **Each enemy's own pieces:** Bramble Brute has Root Snare (jams columns). Mire Toad has Mud Slick (jams rows). Thornling has Bristle (thorns). Shearwing has Wing Shear (cuts columns). Lockjaw has Clamp (jams columns) and Split (cuts rows). Rust Colossus has Plating (block and thorns) and Quake (three cells wide, so it jams three columns). Mirror Warden has Thorn Mantle (thorns and block) and Reflecting Pool (jams rows and heals). The Unraveller has Pull Thread (cuts columns), Snarl (jams columns) and Fray (cuts rows and weakens). Since 2026-12-12: Hookbill has Jab (staggers), Bore Weevil Gnaw (piercing hits that take block), Twinscale Twin Fang (an echo) and Shed Skin (wards and thorns), Ash Moth Smother (burn and weaken), Gorehorn Gore (anchored, doubled at half health), and Hollow Mantis Scythe (jams rows and cuts columns) and Molt (clears). Most also do some damage or block. They are in `content/enemies.json` and are never dealt, sold or found in events. *(Since 2026-12-12 every enemy also has a threat piece of its own, and its jams and cuts count as threats; see "Threats".)*
- **Each enemy's set** is its own pieces plus 18 to 27 ordinary ones that suit it (20 to 27 until 2026-12-12): the Brute's are attackers, the Toad's blockers, the Thornling's pieces with many small hits. (They were chosen when connectors were written, as mostly ember, mostly tide and mostly gale; since 2026-12-11 the shapes are rolled for each piece on the board.) A hard enemy's rare piece, made for the fight, joins its set and may be on its board.
- **Building the board.** The board is grown outwards from the spark's entry from a seed, so every piece on it is reached by the spark. One of the enemy's own pieces is always on it (except in a run's first few fights, below), never two of the same one, and since 2026-12-11 never two of the same ordinary piece unless nothing else fits (until then, at most two; see "Fewer repeats"). An ordinary enemy starts with 2 pieces against one player (Ash Moth 3, Bore Weevil 1), Lockjaw and Rust Colossus with 3, Twinscale and Hollow Mantis with 2, Mirror Warden and The Unraveller with 4 (3, 5, 5 and 6 until the balance overhaul; Ash Moth 2 and Twinscale and Hollow Mantis 3 until 2026-12-12, see "Bigger numbers"), and 2 more for each further player. Since 2026-12-11 every piece it adds is a new copy rolled to fit where it goes: one of its sockets is turned to face the open place and given the shape of the tab there (any shape at an entry), and the rest of its connectors are rolled as any copy's are. A piece it moves keeps its connectors, so it moves only to somewhere it fits. A rare piece made for the fight goes down as it is. The copies live on the enemy's board and are gone when the fight ends. *(Since 2026-12-12 an enemy's own threat pieces go down first, aimed at the party's board, and none of its other threats; see "Threats".)*
- **One of each piece** (2026-12-11; that an enemy does not double pieces is the designer's choice, how it works is proposed; see "Fewer repeats"): the most of the same ordinary piece on an enemy's board is a number in content (`foe.copies` in `content/rules.json`, 1), counted by the piece a copy is of, for the opening board and every change, early in a run and later. A second copy goes down only when nothing else fits. For the opening board, which must reach its number of pieces, a second copy that leaves room to grow is put down before a piece that would close the board off; without that, Rust Colossus and Mirror Warden could not lay out a full board from their simple pieces for four players.
- **Small pieces early, big ones late.** The enemy reaches for sizes with the same weights that decide rewards by floor and stop, so early boards are mostly one and two cells.
- **Changing each round.** Before each round after the first the enemy makes one change, or two against three or four players. 65 times in 100 it moves a piece that nothing hangs from to another spot (half the time until the balance overhaul); otherwise it adds a piece. If it can do neither it takes the end off a branch and builds it again differently. The pieces that are new or moved are ringed in white, and the players see the board before they adjust. *(Since 2026-12-12, from a run's third fight, that one change is a new or moved threat, and only the extra change against three or four players adds or moves another piece; see "Threats".)*
- **How strong its pieces are.** An enemy with full-strength pieces would end a party in a round, so its pieces are a percent as strong as written (see "The run in the prototype"). Damage, block, healing, thorns, burn and the rest of the amounts are scaled and never drop below 1; weaken is already a percent and is not scaled. A piece of its, when it is tapped or pointed at, is described with these scaled amounts (Claude's choice, 2026-12-10, proposed; see the "Here: …" line under "The board").
- **Scaling with players:** more pieces on a bigger board, as for the party. Enemy health is multiplied by the number of players and gets a further 15% for each player beyond the first; its pieces are 15% stronger for each player beyond the first, because a bigger party covers for itself better.
- **Rewards.** One of the three pieces each player is offered comes from the beaten enemy's set; see "Classes in the prototype". Until 2026-12-08 all three did: first one of the pieces only it has, then two ordinary ones.
- **Gone:** the written moves, the guard that lasted into the next round, and the round in which an enemy took double damage. Nothing replaces that last one yet.
- **The screen.** The enemy's board is drawn above the party's on a phone and beside it on a monitor, in a card of its own. Tapping one of its pieces, or resting the mouse on it, says what the piece does. During a round the piece that is firing lights up on whichever board it is on.
- **No complex mechanics in the first few fights** (built 2026-12-11). The designer decided the rule (see "Combat"); how it works is **proposed**:
  1. "The first few fights" are a run's first 2 (decided 2026-12-11; 3 until then): the rule holds while the party has won fewer than 2 fights (`earlyFights.fights` in `content/run.json`).
  2. "Complex" is every kind of effect except plain damage and plain block. Early, an enemy's board holds only pieces whose every effect is damage or block (several hits are fine, and so are their usual amounts), with no flag that changes how it works (ignoring block, healing by damage, doubling at half health, growing per round, more per neighbour) and not anchored. What is allowed is data (`earlyFights.simple`: the kinds, and whether flagged effects count).
  3. So an enemy's own pieces are left off its board in those fights, since each carries its trick. *(Since 2026-12-12 every enemy also puts down the big plain hit in those fights; see "Threats".)* This is the one exception to "one of the enemy's own pieces is always on its board". From the third fight on, boards are built as before.
  4. It covers the opening board and every change between rounds (adding, moving, rebuilding the end of a branch). It is decided when the fight is met and kept for the whole fight. A rare piece made for an early fight goes on the enemy's board only if it is simple; it is still offered as a reward.
  5. Rewards are unchanged: after an early fight a player is still offered one of that enemy's own pieces, as the decided reward rule says, even though the enemy did not use it.
  6. Which enemies appear early is unchanged. Each enemy's set must hold enough simple pieces to lay out and keep changing a board for every party size; the content check fails if it does not. Every enemy's set already did, so none was changed (between 8 and 12 simple pieces each). Since 2026-12-12 the check asks it only of an enemy that can be met in those fights, at the heights of the floors where it can: one kept to floors 2 and 3 never is, since reaching floor 2 means winning floor 1's first stop, which is always a fight, and its boss.
  7. It applies to every enemy met that early, whatever its tier. Most early fights are ordinary ones, but an event can set up a hard fight from stop 2, and in principle a party could reach the first boss with fewer than 2 fights won.
- **The practice fight is gone.** It was off the menu already; with fights now needing a run's numbers it was dropped rather than kept in step. `npm run sim` still fights every enemy on its own.

### The new pieces (added 2026-12-08)

The designer asked for more pieces and more variety of mechanics. These 32 pieces and what they do are **proposed**. Each new mechanic is on a few pieces of different sizes, so it can be tried small before it matters. All of them work the same on the enemy's board.

- **Damage that ignores block:** Needle, Splinter, Lance, Forked Lance, Harpoon, Maul. An answer to enemies that hide behind block.
- **Damage that heals by what gets through:** Siphon, Leech Vine, Bloodletter, Reaver and Tidewraith had it. It was taken off all five later the same day, when the designer asked for healing to go; see "Healing and the newer effects".
- **Taking block off the other side:** Riffle, Shatter, Scour. Worth most just before a big hit.
- **Stagger:** Trip and Bola. The other side's next piece does not fire, and passes the spark on with no Charge. "Next" is the next piece the other spark reaches after the stagger fires, so where the stagger sits on its path picks its target: fired at beat 2, it stops whatever the enemy's spark reaches next from beat 2 on (the party fires first when both are reached together). An enemy's stagger stops the party's next piece in the same way.
- **Clearing your own board:** Sweep and Tidebreak take every jam and cut off their own board for the pieces still to fire.
- **Backlash:** Wildfire and Meltdown hit very hard and cost their own side health, which block stops. So block has to fire before them.
- **Bashing with block:** Ram, Battering Ram and Citadel deal damage equal to a percent of the block their side has at that moment. The block is not spent. Enemy hits that land first use it up. Since 2026-12-11 Charge does not raise the percent (the designer's decision; see "Combat"), since the block was raised by Charge when it was gained.
- **Growing with the fight:** Kindling, Smoulder and Ember Trail start weak and gain a fixed amount for every round the fight has lasted.
- **Stronger in a crowd:** Cobble, Barnacle, Stockade and Citadel gain a fixed amount for each other piece touching them, linked or not. This is the first effect that depends on how tightly the board is packed.
- **Anchored:** Rivet, Mooring and Stockade join Keystone. An anchored piece cannot be jammed or staggered.
- **Thorns for the party:** Caltrop is an ordinary piece with thorns of 1.
- **Rare pieces** can now also come with damage that ignores block, at three quarters of their worked-out strength, or damage that doubles against an enemy at half health, at two thirds. (The second was damage that heals until healing was removed.)
- **Strength.** Each new piece was given the same strength as existing pieces of its size, connectors and shape, counting the new mechanics roughly: ignoring block as a third more, healing as half as much again, a stagger as 40, a clear as 20, backlash as half its amount taken off, a bash of all your block as 50 (8, 4 and 10 until the amounts were multiplied by 5 on 2026-12-12; anchoring counts 10, was 2), growing as three rounds' worth and a crowd as two neighbours. These weights are guesses; the tests that hold the designer's strength rules still pass.
- **Where they turn up.** In shops and events like any other piece, and each enemy has five or six of them in its set, so they are on enemy boards and among fight rewards.

### Healing and the newer effects (changed 2026-12-08)

The designer asked two things: remove healing, or make it really rare, so that players have to heal at rest sites or after a boss battle; and more effects. Everything below is how the prototype did that, and is **proposed**.

**What no longer heals**

- **No piece a player can have heals.** The heal effect and damage that heals are still in the rules, but they are on no written piece, no rare piece and no piece that can be won from an enemy. A content check holds that.
- **The six pieces that healed do something else now**, at the same strength. Mend is renamed Veil: it wards off one hit and gains 15 block. Siphon takes up to 30 block from the other side. Leech Vine deals 25 and takes up to 30 block. Reaver deals 70 and takes up to 75 block. Tidewraith deals 60, takes up to 45 block and gains 50. Bloodletter deals 60, doubled against an enemy at half health. (Amounts as multiplied by 5 on 2026-12-12.)
- **Shops do not sell healing**, as the designer has since confirmed. It is one number (`shop.heal.percent` in `content/run.json`, now 0), and the shop's "Patch up" panel is hidden while it is 0.
- **Three event choices heal**, as they did before. For a day they did not: Claude had read "have to heal at the rest sites" as covering events too, and the designer then said that some events can offer healing. So Drink at the Wishing Well heals 40 for each player, bowing at the Spark Shrine heals 20, and the Leech-Keeper's tonic heals 60 for 12 coins (8, 4 and 12 until 2026-12-12). Which events heal, and how much, is proposed; these three of the ten are simply the ones that healed before.
- **What restores health:** a rest (30% of full health), those three event choices, and anything that raises full health, which raises health by the same amount: training at a rest and the Wishing Well's wish.
- ~~**After a boss battle:** not built, because the boss ends the run.~~ (Replaced 2026-12-11.) Since a run has three bosses, beating the first or the second heals the party to full (the healing is decided, and "to full" since 2026-12-11; one number, `afterBoss.healPercent` in `content/run.json`). The third ends the run.
- **One boss still heals itself.** Mirror Warden's Reflecting Pool heals the Warden. Until 2026-12-11 a boss's own pieces could not be won because the boss ended the run. Now the first two bosses are followed by a reward, which offers one of that boss's own pieces; a piece that heals is never offered (proposed), so no player can get Reflecting Pool, and the Warden's offer is always Thorn Mantle. A boss with no piece it may offer would have a generic piece in that place. This is the "really rare" that is left.

**The newer effects.** Each is on two to four pieces of different sizes, and works the same on the enemy's board.

- **Ward** (Aegis, Veil, Gatehouse, Sanctuary): the next hit on your side this round does nothing, whatever its size. A ward counts hits, so Charge does not make it bigger and a piece that hits four times uses up four. It stops a hit that ignores block, and a warded hit sets off no thorns. Good against a few big hits, where block is good against many small ones; an enemy's ward is best spent on a small hit before a big one.
- **Expose** (Glint, Hamstring): for the rest of the round every hit on the other side does that percent more, to a most of 100%. It is set against weaken on the same hit.
- **Burn** (Brand, Pyre, Furnace): for the rest of the round the other side takes that much each time one of its pieces fires. Block stops it, but only block raised before that piece fires. A piece that is jammed or staggered does not burn. Worth most fired early against a long board.
- **Stealing block** (Siphon, Leech Vine, Reaver, Tidewraith): takes up to that much block from the other side and adds it to yours. Nothing to take, nothing gained. The tooltip says "Steal 6 block" (the designer's wording, 2026-12-09, in place of "Take up to 6 block from the other side and keep it"); the round's log says how much it got.
- **Echo** (Echo, Chorus): your next piece fires twice (the designer's wording for it, 2026-12-08). Everything it does lands twice, except that extra Charge is not doubled. An echo waits for a piece that fires, and an echoed Echo doubles the next two.
- **Doubled when hurt** (Flare-up, Last Stand): the damage or block is doubled while the piece's own side is at or below half health. With healing gone a party spends more of a run there. On an enemy it is a second wind at half health.
- **Doubled against the hurt** (Stiletto, Bloodletter, Killing Blow, and some rare pieces): the damage is doubled while the other side is at or below half health. Half health is judged as the piece fires, so a hit earlier in the round can set it off.
- **The 14 new pieces.** Generic: Brand, Aegis, Glint. Stoker: Pyre, Flare-up, Furnace. Keeper: Gatehouse, Last Stand. Skirmisher: Stiletto, Hamstring, Killing Blow. Weaver: Echo, Chorus, Sanctuary. Pyre, Gatehouse, Hamstring and Chorus have two tabs and Last Stand has two sockets, to keep a third of the pieces splitting or joining the spark. Each enemy has three or four of them in the set it builds from.
- **Strength.** As before, each new piece has the strength of existing pieces of its size, connectors and shape, counting a ward as 25, expose as five thirds of its percent, burn as four times its amount, stolen block as two thirds, an echo as 50 and either doubling as half as much again (a ward 5, expose a third and an echo 10 until 2026-12-12, when every amount was multiplied by 5). These weights are guesses.
- **On the screen.** Each effect has an icon: a dome over a dot for a ward, a dashed shield for expose, a flame for burn, a magnet for taking block, a fast-forward mark for an echo. A piece that doubles shows a target or a cracked heart beside what it does. The round's log says when a piece was doubled or fired twice, when a ward stopped a hit and what burn cost. There are no counters on the screen for wards, burn or expose, as there are none for thorns or weaken.
- **Not tried:** effects that last beyond the round, pieces that change other pieces, and anything that depends on the three connector shapes as colours to collect.

### Playing alone and together in the prototype (built 2026-12-08)

The designer asked for a single player version and for a multiplayer lobby joined by invite code. How they work is **proposed**.

- **Single player** opens a lobby with the choice of class, the run's settings and a Start button: one player, one seat, a board of 8 by 5. The run is saved in the browser after every step, and a run that is waiting is offered there to carry on.
- **Multiplayer** opens a lobby straight away, with a four-letter invite code of its own, four slots, a field for the player's name, the choice of class and the run's settings. To play in someone else's lobby instead, a player types that lobby's code under "Join a game", which closes their own. The host sees who has joined, chooses the settings and starts the run; the others see the settings but cannot change them. Opening a lobby for everyone who chooses Multiplayer, with joining inside it, is Claude's reading of "Multiplayer opens a lobby"; a screen that asks "create or join" first would be the other way to do it.
- **One device each.** A player moves, turns, sells and frees only their own pieces, chooses only their own reward and buys only for themselves. The health bar is shared; since 2026-12-11 the coins are not (decided; see "Each player's coins" below): a player spends only their own. Until then the party had one purse, and any player could spend it on their own piece or on healing.
- **Steps that move the whole party on wait for everyone:** choosing where to go, starting a fight, playing a round, moving on from a fight's result ("Rewards", "Continue" or "Finish the run"; since 2026-12-11, the designer's decision, until then any one player's press moved the party on), an event choice, and leaving a shop or an event. A player asks by pressing the button, and it happens once every connected player has asked for the same thing. Everyone sees who has asked and who is still to agree. Pressing again takes the request back. Any other change to the run clears the requests, so nobody starts a round on a board that has just changed.
- **The host's device runs the rules.** Everything a player does is sent to the host as a small piece of data (an action); the host applies it with the same rules as a single player run and sends the new run to everyone. Pass the Spark worked this way too.
- **No server of our own.** The page is static, so devices connect to each other directly (WebRTC). They find each other through PeerJS's free public service, using the invite code. No account is needed. If that service is down, new players cannot join; players already connected are not affected. This is the part most likely to need replacing: it has been tested with two browsers on one machine and a local copy of that service, not yet across the internet or on mobile data.
- **Dropping out and coming back.** If a player's connection drops, their seat is kept and the others are not held up waiting for them. They rejoin with the same code and get their seat back. The host can leave and carry the game on later under the same code, from the multiplayer lobby, which offers it before opening a new one; the others then join again. Nobody new can join once a run has started.
- **Settings:** Gameplay holds the one setting the prototype has, how fast a round plays back. Audio and Video say that there is nothing to set yet.
- **Exit:** a web page cannot close its own tab in most browsers. Exit tries, and if the page is still there it says goodbye and that the tab can be closed. Installed as an app, it would close.
- **Not done:** passing the host's role to another player, a way to see where another player is pointing, chat, and a way to give coins to another player (see "Each player's coins").
- **For testing**, `?seats=3` in the address plays that many seats on one screen, as the whole prototype did until now, and `?net=local` connects pages in one browser without the network.
- **Each player's coins** (built 2026-12-11, after the designer's decision under "Run" that each player has their own coins and a fight's coins are divided evenly). The rest is **proposed**:
  1. **The data.** The run holds one amount for each seat (`Run.purses`) in place of the party's one number. With one player nothing changes. Saved runs from before (version 8) are dropped, as with earlier changes to a run's shape.
  2. **Starting coins:** each player starts with 120 (`startingCoinsPerPlayer`), and the starting shop is paid from them.
  3. **Fights:** each player gets the amount a fight pays a player (10, 20 for a hard fight), which is the total divided evenly; the same after a boss (20 each).
  4. **Skip** pays its 15 coins to the player who skipped, after a fight and after an event's offer.
  5. **Shops:** a player buys with their own coins, and a piece sold pays its owner. In the starting shop each player's shelf and its reroll are paid by that player. In any other shop the shelf is shared: the player who buys a piece pays for it, and the player who presses Reroll pays for the reroll (its price still rises with each reroll of that shop, whoever paid). Freeing a fixed piece is paid by the piece's owner, and the shop's heal (switched off in the content) by the player who buys it. A player who is short is refused even when another could pay: "A reroll costs 10 coins and you have 6." alone, "A reroll costs 10 coins and Player 2 has 6." with several, and "That costs 20 coins and you have 6." (or "… and Player 2 has 6.") for a piece, freeing or the heal.
  6. **Events:** amounts are per player, as before. A choice that gives coins gives each player that amount; a choice that costs coins costs each player that amount, and can be chosen only if every player can pay it. Otherwise it is refused, saying who cannot: "You do not have 15 coins." alone, "Player 2 does not have 15 coins." or "Player 1 and Player 2 do not have 15 coins." with several. The choice is greyed out with "You have 6 coins." alone, or "Ann has 6 coins." (by the players' names) with several. The text of a choice says "Gain 15 coins." alone and "Each player gains 15 coins." (or "pays") with several.
  7. **Setting out from the starting shop:** a player is let off buying a piece when their own coins cannot pay for anything left on their own shelf (after rerolls, say), so a party is never stuck.
  8. **No giving coins** to another player.
  9. **On the screens:** alone, the counter at the top shows the player's coins as before. Online it shows the coins of the player on that device, after a dot of their colour. With several seats on one device, the counter shows the player acting where there is one (the shop's "Buying for" player) and otherwise one pill with each player's coins after their dot (map, events, rewards, the fight). Where a screen lists players or chooses who acts, each player's coins are beside their name: on the "Buying for" buttons ("P2 [coin] 95"), in the headings of the reward screen, and over each player's pieces under "Sell pieces". The end of a run counts the party's coins together.
  10. **The automated player** buys, rerolls and pays for events with each player's own coins; in an ordinary shop a piece goes to the player with the fewest pieces among those who may take it and can pay. Alone its results did not change (15 of 40 won before and after). Two players (Stoker and Keeper, pieces free to move) won 23 of 40 runs (58%) against 17 of 40 (43%) with one purse, and ended with about 180 coins unspent against 160. Forty runs are few, so the difference may be chance.
  11. **Online,** the host's rules decide whose coins pay: an action is paid by the player it belongs to (the buyer, the player rerolling, the owner of the piece sold or freed, the player skipping), and a player may act only for themselves, so no one can spend another player's coins.
  - **Not known:** whether the designer would rather the others could cover a player who is short of an event's cost; whether players should be able to pass coins to each other; and whether the shop's heal, if it comes back, should be paid by one player or shared.

### Classes in the prototype (built 2026-12-08)

The designer asked for classes chosen in the lobby, with the class setting the starting pieces and each class having its own pool of pieces seen in rewards beside a generic pool. On 2026-12-11 the designer took the starting pieces away: a class is now only its pool, and a run begins in a shop (see "The starting shop"). Everything below is **proposed**: the designer has not seen the four classes, their pieces or the rules round them. They are in `content/classes.json`.

- **Four classes**, grown from the four starting sets the seats used to have. The starting sets named below were in use until 2026-12-11 and are kept as a record; a class no longer starts with anything. Twinflame, Crosswind, Eddy and Prism, named in them, have since been merged into Fork, Sparkler, Ripple and Sparkler (see "Lookalikes merged").
  - **Stoker.** Big single hits, pieces that grow as a fight goes on, and pieces that hit so hard they hurt their own side, and burn. Starts with Brand, Twinflame (two tabs), Breakwater, Inferno, Hammerfall (no tab): a burn, a split, the block, and two big hits. (Until 2026-12-09 it started with Spark and Cinderfall in place of Brand and Hammerfall, and had no burn.) 21 pieces of its own (15 until the balance overhaul), among them Fork, Hammerfall, Meteor, Ember Trail, Meltdown, Furnace, Maul, Cataclysm and the block pieces Hearth, Flue, Kiln, Smelter and Firewall.
  - **Keeper.** Builds block, then hits with it. Starts with Ripple, Spray (two tabs), Barnacle, Ram, Stillwater (no tab). 15 of its own (16 until Monsoon became generic in the balance overhaul), among them Seawall, Bulwark, Stockade, Mooring, Gatehouse, Battering Ram and Citadel.
  - **Skirmisher.** Many small hits, some that ignore block, staggers, expose, and pieces that finish off a hurt enemy. Starts with Crosswind (two tabs), Gale Blade, Eddy, Bola, Harpoon (no tab). 19 of its own (16 until the balance overhaul), among them Tempest, Thunderhead, Cyclone, Needle, Caltrop, Trip, Killing Blow and the block pieces Riposte, Feint and Pinwheel.
  - **Weaver.** Splits and joins the spark, wards off hits, takes the enemy's block, makes pieces fire twice, and clears jams and cuts. (Until healing was removed it healed.) Starts with Prism (two tabs), Echo, Breakwater, Cinderfall (no tab) and Siphon: Prism at the entry sends one branch up through Breakwater to Cinderfall and one down through Echo, which doubles Siphon. 14 of its own, among them Whirlpool, Confluence, Nexus, Veil, Reaver, Sanctuary and Sweep.
- **Every written piece is either one class's or generic.** 69 of the 93 belong to a class and 24 are generic: Spark, Ripple, Cinder, Gust, Sparkler, Brand, Aegis and Glint, and Firebrand, Bellows, Breakwater, Undertow, Keystone, Cinderfall, Stillwater, Lull, Monsoon, Boulder, Rampart, Rivet, Shatter, Lance, Forked Lance and Bloodletter. (Until the balance overhaul, 61 of 83 and 22, with Cataclysm generic and Monsoon the Keeper's.) (Until 2026-12-11, 70 of 95 and 25; Sparkler and Bellows were the Stoker's until the lookalikes were merged.) Rare pieces and the enemies' own pieces belong to no class. No piece is in two classes.
- **Starting pieces (until 2026-12-11).** They were five for each class. A class may start with generic pieces and its own, never another class's. As decided, each set has exactly one piece with two tabs and one with none. A content check holds that, and also that a player alone can link all five on the smallest board. The first sets tried could not: a Keeper's Ram, standing on Delta's upward tab, would have poked its own tab past the top of the board.
- **The designer's three rules for a starting set** (2026-12-09, replaced 2026-12-11), and how the prototype read each. The content checks that held them are gone; the attack, the block piece and the piece with two tabs are now asked of every shelf in the starting shop.
  - **An attack and a block piece.** A piece counts by the effect that makes up most of it, which is also its colour: red for an attack, blue for block. The Keeper's attack is Ram, which deals damage equal to its side's block; if the designer wants a plain hit there instead, that is a change to make.
  - **Fully playable.** A player alone, on the smallest board, can link all five so that the spark reaches every one. This check was already there.
  - **Themed.** Most of a set is the class's own pieces (three of five for the Stoker, Keeper and Weaver, four for the Skirmisher), and each set shows what the class's description names: burn and big hits; block and a hit with it; many small hits and a stagger; a split and a piece that makes the next fire twice. Only the Stoker's set had to change.
  - **The block piece is a generic one for the Stoker, the Skirmisher and the Weaver** (Breakwater, Eddy, Breakwater). The Stoker and the Skirmisher have no block piece of their own, and the Weaver's own (Riptide, Veil) either cannot be linked with the rest or cost it a third of its wins in the automated runs. A block piece made for each of those classes would let every set be all its own.
  - **Sets tried and not used** (120 automated runs each, alone): Stoker with Pyre and Smoulder for the burn and the link to the block, 23% and 26% against 45%, because the block then fires late; Keeper with Cobble for Ripple, 28% against 54%; Weaver with Riptide for Breakwater, 36% against 49%; Skirmisher with Hamstring as its split, 16%, or Stiletto and Trip, 29%, against 26%. With the new Stoker set: 44% of 200 alone, 64% of 100 for two players, 60% of 40 for one of each class, none of it changed by more than the noise.
- **Signature pieces and two themes a class** (2026-12-12; the signature piece on the starting shelf is decided, the rest proposed): the Stoker has burn (Ignite) and Overheat, the Keeper block into damage (Barb) and walls, the Skirmisher hit count and finishers (Prime), the Weaver loops and theft; their signature pieces are Tinder, Palisade, Flurry and Spindle. See "Path-reading pieces (built 2026-12-12)".
- **Two players may choose the same class.** Nothing stops a party of four Keepers. A player who has not chosen is a Stoker; the choice is remembered on the device.
- **After a fight**, as the designer decided, each player is offered three pieces: one from the beaten enemy's pool, always a piece only that enemy has; one from the pool of the player's class; and one generic piece. The rest of this point is how the prototype reads that, and is proposed.
  - **When an enemy has several pieces of its own**, each is as likely as the next, whatever its size. So the ordinary pieces an enemy builds from are no longer offered as its pieces; a generic one may still turn up as the generic piece.
  - **The generic piece** is drawn from all the generic pieces, by size for the floor, not only from those the enemy builds from.
  - **A rare piece is a fourth offer.** When the enemy had a rare piece made for the fight, every player is offered it as well as the three, last, and still takes one piece or none. A hard enemy always has one. For a few hours on 2026-12-08 the rare piece took the enemy's place among the three, which meant a hard enemy's own pieces were never offered; before that it took the generic piece's place.
  - **Not known:** whether the rare piece should instead replace one of the three, and whether a boss should offer anything, since the boss ends the run and its own pieces cannot be won.
- **Events** give and offer a player generic pieces and pieces of their own class.
- **Shops** stock generic pieces and pieces of the classes in the party, and a class's piece is sold only to a player of that class. In a party with more than one class, a player sees the others' pieces on the shelf with "For a Keeper" under the price.
- **Nobody is ever given another class's piece.** Pieces cannot yet be passed between players, so a class's pieces stay with that class.
- **In the lobby** the class is the first thing on the screen: four options with a few words each. Until 2026-12-11 the five starting pieces were drawn underneath, and tapping one showed what it does. Until 2026-12-09 the class's own pieces were listed there too, behind "15 pieces only a Stoker is offered"; the designer had that section removed (see "Run" under "Decided so far"). In multiplayer every player chooses their own, and the list of players shows each one's class.
- **In a run** the class is named beside each player's pieces and beside each player's name on the reward screen, and online in the line that says who you are. Until 2026-12-09 a class's piece said "A Keeper piece: only a Keeper is offered it" wherever its facts were shown; the designer had the origin of a piece taken out of tooltips.
- **The classes are not balanced against each other** (measured 2026-12-08, before the balance overhaul; see that section for the classes now). An automated player alone, taking the strongest piece offered each time, won 29% of 200 runs as a Stoker, 42% as a Keeper, 26% as a Skirmisher and 35% as a Weaver. That is without healing; with it the Weaver won 61% and the Keeper 49%. Classes that find block in their own pool still do better alone than those that find only damage, because that player never chooses block over a bigger hit. The starting sets were chosen to narrow the gap: with the first sets tried it was 10% to 93%. Starting block matters a great deal: the sets that lost about 13 health in the first fight won clearly less often than the sets that lost about 5.
- **Old saved runs are dropped**, since a run now records each player's class. They were dropped again on 2026-12-11, when runs began in a shop.

### The run in the prototype (built 2026-12-06)

All of this is proposed. The numbers are in `content/run.json`, the events in `content/events.json`. Where an idea came from one of the earlier games, it says so.

- **The map of a floor** (shape from Pass the Spark and Chain Spell): 8 stops of 2 or 3 places, then the floor's boss. The party starts at any place of stop 1, drawn as the bottom row, and follows paths up the screen. Paths never cross, every place leads on, and every place can be reached. On floor 1, stop 1 is all fights. Stop 8 of every floor offers a rest or a shop, the choice Chain Spell gave before its boss. Between them a place is a fight (weight 45), an event (24), a hard fight (14), a shop (11) or a rest (6). On floor 1 hard fights and rests start at stop 4, events and shops at stop 2; on floors 2 and 3 any of them may come from stop 1, and stop 1 need not be all fights (proposed 2026-12-11: those limits are for a party that is new). A hard fight, a shop or a rest never follows another of its kind along a path. Three places a stop is the most that reads well at phone width. (Until 2026-12-11 the rows were called floors.) *(Since 2026-12-12 a floor has 6 stops: stop 6 offers the rest or the shop, and on floor 1 hard fights and rests start at stop 3; see "The fight arc and shorter floors".)*
- ~~**One act.** The earlier games ran three acts. This is one, about 5 or 6 fights, to see whether the run works before making it longer.~~ (Replaced 2026-12-11 by three floors; see "The three floors".)
- **Carried between places:** one health bar for the party (it does not refill), each player's coins (one purse for the party until 2026-12-11; see "Each player's coins"), each player's pieces, and the board with its arrangement.
- **The start** is a shop, as the designer decided on 2026-12-11; see "The starting shop". The party owns nothing until it buys there. Until then each player started with five pieces set by their class (the starter deck idea), and 15 coins; until 2026-12-08 each seat had a fixed set instead.
- **Enemies grow along the run.** An enemy's health and the strength of its pieces are a percent of what is written, rising with each stop along a floor and with each floor climbed. The numbers since 2026-12-11 are under "The three floors". ~~Until then: ordinary fights started at 30% health and 12% strength and gained 8 and 3 points a row; hard fights started at 34% and 16%; the boss, at the top, had 114% health and 42% strength.~~ Until 2026-12-12, below about 25% most small pieces hit for the least a piece can, 1, so early enemies were many hits of 1; with every amount multiplied by 5, an enemy's hits now differ by the piece that makes them (see "Bigger numbers").
- **After a fight** (personal offers picked by each player are from Pass the Spark): coins for each player (10 each, 20 after a hard fight; until 2026-12-11 the same total went into the party's one purse), and each player chooses one of three pieces or skips (see "Skip" below): one of the enemy's own, one of the player's class, and one generic piece (see "Classes in the prototype"). Since 2026-12-11 each place prefers a piece the player does not own (see "Fewer repeats"). A hard enemy always has a rare piece, and an ordinary one has a 1 in 10 chance of one; it is offered to every player as a fourth piece. ~~The boss ends the run.~~ Since 2026-12-11 the first and second bosses are followed by a reward as after a hard fight (20 coins a player and a piece each, with no rare piece), and the third ends the run; see "The three floors".
  - **Skip** (proposed, built 2026-12-11, after the designer's decision under "Run"): a player who takes none of their offered pieces presses "Skip", which shows what it pays ("Skip [coin] +15"). Each skip pays 15 coins to the player who skipped (10 until the designer's answer of 2026-12-11; into the party's one purse until each player had their own coins, the same day); nothing else announces it, the coin counter changes. Online each player skips for themselves, as before. The amount is flat (decided), `rewards.skipCoins` in `content/run.json`: it does not grow with the floor or the party size, and 0 would pay nothing and show plain "Skip". It is the same for an event's offer of pieces, which uses the same screen and action: the two events that offer pieces cost 15 and 20 coins a player, so skipping the Spark Shrine's offer gets the whole price back and the Tinker's Bench's some of it, but never makes any coins. A content check refuses a choice that offers pieces for less than a skip pays (proposed 2026-12-11, when skip went to 15; until then it refused one for no more than a skip pays, which the Spark Shrine's 15 would have failed). Selling a piece in a shop pays half its price (6, 10, 16 or 22 coins for 1 to 4 cells); the designer set 15 to roughly match selling a typical piece.
- **Events** (the data format, with choices made of small effects, is from Chainwright; several of the scenes are from Pass the Spark and Chain Spell): ten, each with two or three choices. A choice can gain or cost coins, heal or hurt, raise full health, give each player a piece or a rare piece, take a small piece, copy a piece, offer a choice of pieces, or start a fight. Amounts are per player, so events keep their weight in a bigger party. An event never takes the party below 1 health. An event is not repeated until all have been seen. The words describing what a choice does are made from its effects, so they cannot drift from the rules. The ten: The Toll Bridge, The Tinker's Bench, The Wishing Well, The Sleeping Giant, The Spark Shrine, The Lost Courier, The Mirror Pond, The Leech-Keeper, The Rag-and-Bone Cart, The Challenge Post.
- **Rests** are an event with two choices, as in Slay the Spire: heal 30% of full health, or train for 20 more full health a player (4 until 2026-12-12).
- **Shops** (stock of five and prices by rarity are from Pass the Spark and Chainwright): five pieces, generic or of a class in the party, and one rare piece, priced 12, 20, 32 and 45 coins for 1 to 4 cells and 80 for a rare one. Until 2026-12-08 a shop sold one heal a visit, 25% of full health for 10 coins a player; it sells none now (see "Healing and the newer effects"). Any player's piece can be sold for half its price, from the always-open "Sell pieces" section: one tile a piece, spare pieces first. Online a player sees and sells only their own. The section is left out while there is nothing to sell. Since 2026-12-11 every shop can be rerolled, as the starting shop can (see "The starting shop").
- **No paid removal, on purpose.** The earlier games sold card removal because a bad card in a deck gets drawn. Here a spare piece costs nothing to keep, so there is nothing to remove. Selling for coins takes its place, and in fixed mode so does paying to free a piece.
- **Board space.** ~~The board does not grow during a run~~ (replaced 2026-12-11: it gains a row after each of the first two bosses), and collections do: a player ended a one-floor run with about 10 pieces, and ends a three-floor run with 16 to 19. The figures below are from before the three floors; see "Balance of the three-floor run" for the new ones, where owned pieces come to one and a half times a lone player's board by the last boss. Measured on 2026-12-08 with the bigger boards: one player ends with about 26 cells of pieces for a board of 40, two with about 55 for a board of 56, and four with about 113 for a board of 88. So only a party of four still owns clearly more than it can place by the boss. The designer decided that board space should be a constraint by the end of a run; with the extra row that is no longer true for one or two players, and was already not true for one. Longer runs, more rewards or bigger pieces would restore it.
- **Saving.** The run is plain data and is saved in the browser after every step, so it can be left and picked up again. `?run=1234` in the address starts a particular map.

### The three floors (built 2026-12-11)

*(Since 2026-12-12 a floor has 6 stops, the boss is stop 7, the boss tier has no per-stop step and every number below was retuned; see "The fight arc and shorter floors".)* The designer decided that a run is three floors of 8 stops, each ending in a boss; that beating the first and the second boss adds a row to the party's board and to the enemy's (5, then 6, then 7 rows for one player); that beating the third wins; and that Rust Colossus is the first floor's boss for now (see "Run" under "Decided so far"). Everything below is how the prototype does that, and is **proposed** unless it says otherwise. The numbers are in `content/run.json` (`floors`, `afterBoss`, `map`, `tiers`, `rewards.sizeWeights`).

- **The bosses, in a fixed order:** Rust Colossus on floor 1, Mirror Warden on floor 2, The Unraveller on floor 3. Rust Colossus is now a boss, which left Lockjaw as the only hard enemy (until 2026-12-12, when Twinscale and Hollow Mantis were added for floors 2 and 3); so that hard fights are not always the same enemy, on floors 2 and 3 Rust Colossus may also be met as a hard fight (`alsoHard` on those floors in `content/run.json`), scaled and rewarded as a hard fight.
- **Each floor's map is made when the party reaches it,** from the run's seed and draws, so a run is still the same for a seed. The screens show only the current floor's map.
- **After the first or second boss,** in this order: coins as after a hard fight (20 a player; the boss paid nothing while it ended the run); the party is healed to full (healing after a boss is decided, and "to full" since 2026-12-11); both boards gain a row (decided); the next floor's map is made; and each player chooses a piece as after any fight. The enemy's own place in that choice is one of that boss's own pieces that a player may hold: never a piece that heals, so never Mirror Warden's Reflecting Pool. The fight's result says "Healed to full", "+1 board row" and "Floor 2 begins", with "Rewards" (until 2026-12-11 "Take the winnings"), and the reward screen opens with "Floor 1 cleared" and the same three. After the third boss the result button reads "Finish the run" and the end screen "Run won" and "All 3 floors climbed." (since 2026-12-11; see "The end of a fight and the end of a run").
- **The new row is added at the bottom,** and the spark enters on the rows it entered on before, so nothing already on the board moves or comes off the path, and in the mode where pieces stay put a fixed piece stays fixed. The rows gained per boss (1) and the most (2) are numbers in content. Two players have 7, 8 and 9 rows; four have 11, 12 and 13.
- **A tall enemy board shrinks** in the wide layout's side column so the buttons stay beside it (from about 11 rows at a 900px-high window).
- **Strength along the run:** an enemy's percent is its tier's first number, plus a number for each stop along the floor past the first (the boss is stop 9) and a number for each floor climbed. Since the bigger numbers (2026-12-12): ordinary fights: health 35%, +7 a stop, +100 a floor; strength 10%, +1 a stop, +3 a floor. Hard fights: health 50%, +7 a stop, +110 a floor; strength 9%, +1, +2. Bosses: health 90%, +7 a stop, +150 a floor; strength 10%, +1, +2, so the floor 1 boss (Rust Colossus) is at 146% health and 18% strength, the floor 2 boss at 296% and 20%, the floor 3 boss at 446% and 22%. So an ordinary fight is 35% and 10% at the first stop, 84% and 17% at stop 8, and 135% and 13% at the first stop of floor 2. (From the balance overhaul of 2026-12-11 until then the strengths were ordinary 6% +1 +3, hard 9% +1 +3, bosses 8% +1 +3; health is unchanged.) (Before the overhaul: ordinary 30% +4 +45 and 12% +1 +12, hard 34% and 16%, bosses 36% and 14% with the same steps; before 2026-12-11 the steps were 8 and 3 a row, and the one boss was at 114% and 42%.)
- **Piece sizes along the run** (rewards, shops and what an enemy reaches for), from 1 to 4 cells: floor 1 from stop 1, 30/40/25/5; from stop 4, 15/30/35/20; from stop 7, 10/20/35/35 (as before by row); floor 2, 5/15/35/45; floor 3, 5/10/35/50. The last two are first guesses and were not tuned.
- **On the screens:** the strip at the top says "Floor 2 of 3" and under it "Stop 5 of 8 · Pieces can move" ("Boss · …" at a boss; no stop before the first of a floor); the starting shop still says "Setting out". The map's legend says of the boss "Beat it to climb to the next floor.", and on the last floor "The last boss. Beat it to win the run." A lost run's end screen says where it ended and to what, as "Fell to Mire Toad on floor 2, stop 1." or "Fell to Mirror Warden, the boss of floor 2." (since 2026-12-11).
- **Saved runs** from before the change are dropped (the run's version went from 6 to 7).
- **Not known:** whether a later floor should start with something other than fights (as built it may); whether bosses should be met again as hard fights; and whether the reward after a boss should be bigger than a hard fight's.

### The starting shop (built 2026-12-11)

The designer decided that a class has no default deck and that a run begins in a shop with enough coins for about 4 to 6 pieces and one or two rerolls. Everything below is how the prototype does that, and is **proposed**.

- **It is an ordinary shop with different stock and a different heading.** The screen says "Choose your first pieces" at the top, then the health and coins, "Pieces for sale" with the same piece cards and price buttons as any shop, a "Reroll [coin] 5" button under them, the board with the spare pieces, and "Set out" at the bottom. No paragraph of instructions. "Sell pieces" appears once a player owns something. Setting out waits for every player online, like leaving any shop, and goes to the map, where floor 1 is still all fights.
- **Each player has a shelf of their own of 6 pieces.** About two thirds from their class's pool and a third generic (each place is drawn from the class with a chance of 67 in 100), sized as on floor 1 (mostly 1 and 2 cells), never a rare piece and never another class's. Every shelf has at least one attack and one block piece (counted by the piece's main effect, its colour) and one piece with two or more tabs, so a board can always be started; this carries the designer's earlier rules for a starting set over to what is on offer. With several seats on one device, "Buying for" chooses whose shelf is shown; online each player sees their own. A player cannot buy from another player's shelf.
- **The board can be arranged in the starting shop,** as on the map, so pieces can be put down as they are bought.
- **Setting out needs a piece each** (the designer's rule, 2026-12-11). "Set out" cannot be pressed, and online cannot be asked for, while a player owns no piece; the rules refuse it with "Buy a piece first." for one player, and "Player 2 has not bought a piece." (or "Player 1 and Player 3 have not bought a piece.") for several. Selling the only piece bought counts as owning none. **Proposed exception** (Claude's choice, so a party can never be stuck): a player who cannot afford any piece left on their own shelf with their own coins (after rerolls, say) is not held to the rule. It was made when the purse was shared, so that one player could not spend it all before another had bought. Alone with 120 coins this never happens, since the dearest piece costs 45. Ordinary shops can be left owning nothing, as before.
- **Coins:** 120 a player, each player's own (since 2026-12-11; from the party's one purse until then). With prices of 12, 20, 32 and 45 coins for 1 to 4 cells and the floor-1 sizes, a piece costs about 22 on average, so 120 buys about 5 and two rerolls. What is not spent is kept for the run.
- **Rerolls, in every shop** (one mechanic everywhere): a reroll replaces every piece still for sale on the shelf with newly drawn ones, by the same rules as the shelf was drawn; places already sold stay empty. It costs 5 coins, then 10, then 15, rising by 5 with each reroll of the same shelf in that shop. In the starting shop each player's shelf has its own count; in any other shop the party shares one shelf and one count, and a rare piece on offer is replaced by a new rare piece. A reroll is paid by the player who presses it, from their own coins, even on a shared shelf; one they cannot pay for is refused with "A reroll costs 10 coins and you have 6." ("… and Player 2 has 6." with several). Online a player rerolls only for themselves. A reroll after some pieces are sold draws fewer pieces, so a short shelf has what it needs only as far as there is room (an attack first, then a block piece, then two tabs).
- **Measured** (2026-12-11, automated runs; nothing retuned). The automated player buys the strongest piece on its shelf that its pieces can link to, an attack and a block piece first, then a piece with two tabs if it has none, keeping enough for four pieces, and rerolls (at most twice) when nothing on the shelf will do. It bought 4.7 to 5.1 pieces a player on average, 4 to 6 in 91% to 100% of runs depending on the class (a few Keeper and Skirmisher runs ended with 1 to 3, when the pieces it had bought had no tab that the rest of its shelf could link to), used 0.2 to 0.8 rerolls a player and kept about 10 to 14 coins. Alone, with pieces free to move: Stoker 30%, Keeper 77%, Skirmisher 31%, Weaver 60% (100 runs each), against 44%, 54%, 26% and 49% with the old starting sets. Two players (Stoker and Keeper) won 48% of 60 with pieces free to move (64% of 100 before) and 48% of 60 with pieces staying put; one of each class won 55% of 40. On average about as many runs are won as before, but the classes are further apart: a Keeper or a Weaver finds block in its own pool, while a Stoker's block must come from the generic third of its shelf. The number of coins hardly matters: at 100 a player (about 4 pieces) and 140 (about 6) a lone Stoker won 32% and 30%, a Keeper 63% and 76%, and two players 43% and 48%.
- **Answered:** rerolls stay in every shop (the designer, 2026-12-11, "Every shop"). **Not known:** whether a shelf should be bigger or smaller than 6; and whether the Stoker and the Skirmisher need a block piece of their own now that nothing hands them one.

### Fewer repeats (built 2026-12-11)

The designer said "There are too many duplicate pieces" (see "Run" under "Decided so far"). Claude read that as being offered pieces you already own, and built what is below. That was a misreading: the designer meant written pieces that are nearly the same, which have since been merged (see "Lookalikes merged"). Asked about this rule, the designer chose to keep it for enemy boards only: **an enemy's board holds one of each piece (point 4) is decided**; what players are offered goes back to how it was, so points 1 to 3 are switched off (`fewerRepeats: false` in `content/run.json`) but are still in the rules and their tests. How point 4 works is **proposed**, and so is the rest below, which is kept as a record with its measurements. "The same piece" always means the piece a copy is of: two copies with different connectors are still the same piece.

- **Measured first** (automated runs at the build before this, pieces free to move): about a third of what a player was offered was a piece they already owned, and so was about a third of a shop's stock; an early enemy board (built from its 8 to 12 simple pieces) had on average more than one doubled piece.
  1. **A player is not offered a piece they already own while there is another piece to offer.** This covers everything that puts a piece in front of a player. After a fight, the class's place and the generic place avoid pieces that player owns, on the board or spare. The enemy's own place keeps the decided rule (always one of the pieces only it has): of those it may offer, one the player does not own is chosen if there is one, and if the player owns them all it is still offered. A starting shelf and its rerolls avoid what the player owns (they may have bought some before rerolling). An ordinary shop's stock is shared, so it avoids a piece only when every player who may take it owns one; alone, that is simply what the player owns. An event that gives or offers pieces avoids what the receiving player owns. The event that copies a piece a player has is a deliberate second copy and is unchanged.
  2. **The order of preference** in each draw: a piece not owned of a size that suits the floor; then a piece not owned of any size; only then a piece already owned, drawn as before. An event keeps the sizes it names, so there a piece already owned comes before one of another size. No draw offers fewer pieces than before. On a starting shelf, what every shelf must have (an attack, a block piece and a piece with two tabs) still comes first, and the shelf must still be startable; a piece the player does not own is preferred from either source (class or generic) before one they own.
  3. **A reroll does not bring back what it just replaced** while there is anything else, in the starting shop and in any shop, after the preference above. (Until then the pieces being replaced could be drawn again.)
  4. **An enemy's board has no two of the same piece** unless nothing else fits; see "One of each piece" under "Enemy boards in the prototype". Before, it allowed two of an ordinary piece.
  5. **One switch.** Points 1 to 3 are on while `fewerRepeats` in `content/run.json` is true; false draws exactly as before. Since the designer's answer it is false. Point 4 is its own number, `foe.copies` in `content/rules.json` (1; 2 is how it was), and stays at 1.
  6. **Owning two of a piece is still allowed.** Nothing stops a player taking a repeat that is offered, and nothing is taken away.
- **Measured after** (2026-12-11; the same runs, nothing retuned):

  | | Keeper alone (40 runs) | Stoker alone (40) | Two players (20) |
  |---|---|---|---|
  | Reward offers of a piece the player owns | 31% → 5% (69 of 1418) | 27% → 4% (37 of 1037) | 32% → 4% (75 of 1672) |
  | Reward screens with at least one | 70% → 16% | 66% → 11% | 74% → 15% |
  | Of those, the enemy's own piece | 49 → 68 | 38 → 36 | 45 → 75 |
  | Shop stock the party owns | 38% → 0% | 32% → 0% | 32% → 7% (owned by one player, not the other who may take it) |
  | Second copies on an enemy's board, the first 3 fights | 136 on 116 boards → 12 on 107 | 85 on 116 → 1 on 119 | 86 on 60 → 10 on 60 |
  | Second copies on an enemy's board, later fights | 139 on 419 boards → 1 on 369 | 91 on 245 → 1 on 241 | 200 on 220 → 1 on 216 |
  | Pieces a player owns at the end / different ones | 21.0 / 14.0 → 19.6 / 18.6 | 15.2 / 11.2 → 15.2 / 14.7 | 21.1 / 14.2 → 20.7 / 19.7 |

  Nearly every repeat still offered after a fight is the enemy's own piece, when the player already owns every piece of its own it may offer (most enemies have one). Runs won alone, 60 each, before → after: Stoker 13% → 18%, Keeper 62% → 62%, Skirmisher 22% → 27%, Weaver 50% → 45%; two players (Stoker and Keeper), 40 runs, 38% → 40%. That is within the noise of runs this few. The automated players owned about a tenth fewer cells by the last boss (for one player, about 78 to 86 against 88 to 91), most likely because a piece not owned of a smaller size now comes before a big piece already owned late in a run.
- **Enemy boards that still double a piece.** Early in a run an enemy builds from 8 to 12 simple pieces, and against three or four players its board holds 9 to 12 pieces before it starts adding more each round, so a second copy is often unavoidable there: in a check of 30 seeds after four rounds of changes, most three- and four-player early boards had one, and Lockjaw (8 simple pieces, 5 to start) had one on a third of one-player boards. Later in a run, with 21 to 27 pieces in a set, a second copy is rare (at most 8 boards in 30, for Rust Colossus against four players). No pool was changed.
- **Answered:** the designer meant lookalike pieces, not repeats; an occasional duplicate piece is fine; offers go back to how they were and enemy boards keep one of each piece. (Until that answer this point listed what was not known: which places were meant, and whether repeats should go entirely.)

### Lookalikes merged (2026-12-11)

The designer decided that written pieces that are nearly the same are merged, one piece per set, and the extra names go (see "Run" under "Decided so far"). Since every copy rolls its own connectors, pieces that differed only in where their connectors were written, and their colours, had become the same piece under different names. Which name was kept in each set, and that a set spanning classes became one generic piece, is **proposed**.

- **What counts as lookalikes:** two written pieces with the same number of cells, of sockets and of tabs, both anchored or both not, and the same effects once amounts are left out (the same kinds, hits, jam or cut lines and flags such as ignoring block). The shape of the cells does not count. A size ladder (4 damage on 1 cell, 10 on 2) is not a set, and neither are pieces whose connector counts differ.
- **The sets, as built:**

  | Set | Kept | Removed |
  |---|---|---|
  | 1 cell, a socket and a tab, damage (all generic) | Spark (4) | Kindle, Updraft |
  | 1 cell, a socket and a tab, block (all generic) | Ripple (4) | Eddy, Whirl |
  | 1 cell, a socket and a tab, Charge (generic) | Cinder (+1) | Flint |
  | 2 cells, two tabs, damage (both Stoker) | Fork (7) | Twinflame |
  | 2 cells, two tabs, block (both Keeper) | Delta (7) | Sluice |
  | 1 cell, two tabs, damage (Stoker, Skirmisher, Weaver) | Sparkler (3), now generic | Crosswind, Prism |
  | 2 cells, a socket and a tab, damage (generic and Weaver) | Firebrand (10) | Backdraft (8) |
  | 2 cells, a socket and a tab, block (generic and Weaver) | Breakwater (10) | Riptide (8) |
  | 2 cells, a socket and a tab, Charge (Stoker and Skirmisher) | Bellows (+3), now generic | Recoil (+2) |

  The kept piece keeps its own amounts and cells. A set inside one class or among the generic pieces just lost its extra names; a set across classes became one generic piece, so every class that had one can still be offered it. Rivet (anchored) and Mooring (anchored) are not lookalikes of Spark and Breakwater. A search of every written piece found no other set.
- **Counts after the merge** (before the balance overhaul, which added 10 and moved two; see there): 83 written pieces (95 before); 22 generic (25), Stoker 15 (18), Keeper 16 (17), Skirmisher 16 (18), Weaver 14 (17). 18 have two or three tabs (22), 12 have two sockets (12), 19 have no tab (19), 37 are plain (45); 28 of 83 have two tabs or two sockets, still about a third. By size: 24 of 1 cell, 28 of 2, 21 of 3, 10 of 4.
- **Everywhere a removed piece was named** (the class pools and the enemies' sets) now names the kept one, without doubles. Events name no piece.
- **The enemies' sets** lost 1 to 6 names each, nearly all simple pieces. To keep each set as big, and with as many simple pieces, as before, other written pieces that suit it were added (Claude's choice, proposed): Bramble Brute Firebrand; Mire Toad Tidal Wall and Bulwark; Thornling and Shearwing Trident; Lockjaw Firebrand; Rust Colossus Stillwater; Mirror Warden Stillwater and Sparkler; The Unraveller Gust, Stillwater and Lull. Each set has the same number of ordinary pieces (20 to 25) and of simple ones (8 to 12) as before.
- **A content check** refuses two written pieces that are lookalikes, whatever their class, and names both. An enemy's own pieces and rare pieces are outside it.
- **Saved runs** from before are dropped, since one could hold a copy of a removed piece.
- **Measured** (automated runs, nothing retuned): offers holding two lookalikes, over 40 Keeper and 40 Weaver runs alone. Before (the build with fewer repeats on): Keeper 0 of 441 reward screens, 8 of 59 starting shelves, 4 of 84 shops; Weaver 6 of 480 reward screens (Backdraft beside Firebrand, Riptide beside Breakwater), 3 of 49 starting shelves, 6 of 86 shops. After: none. Runs won alone, 60 each (bosses 1 / 2 / 3 beaten): Stoker 30 / 9 / 3 (5%), Keeper 50 / 46 / 42 (70%), Skirmisher 44 / 28 / 12 (20%), Weaver 47 / 40 / 31 (52%); two players (Stoker and Keeper), 40 runs, 35 / 24 / 13 (33%). A player buys 4.3 to 4.9 pieces in the starting shop. Against the build before fewer repeats (Stoker 13%, Keeper 62%, Skirmisher 22%, Weaver 50%, two players 38%), the Stoker fell the most: its pool lost three pieces and two of the rest became generic.
- **Answered:** Sparkler and Bellows stay generic (the designer, 2026-12-11, "Yes, generic"). **Not known:** whether the designer wants new, different pieces to bring the count back up; whether the kept names and amounts are the right ones (Firebrand and Breakwater kept the generic amounts, 10, over the Weaver's 8); and whether the Stoker needs something to make up for its smaller pool.

### Rolled connectors (built 2026-12-11)

The designer decided that where a piece's tabs and sockets sit and their colours are random for each copy, may lean on the piece's pool and effect, and that each piece keeps the number of tabs and sockets it was designed with (see "The board" under "Decided so far"). Everything below is how the prototype does that, and is **proposed**. The numbers are in `content/rules.json` (`connectors`) and `content/classes.json`.

- **A copy is a piece of its own.** Whenever a piece is put in front of a player, a new copy of it is made with its own connectors: each place on a starting shelf (and each reroll of it), each piece in a shop and each reroll there, each piece offered after a fight (the enemy's own piece too), each piece an event gives or offers, and the second copy an event makes of a piece a player has, which rolls anew rather than repeating the first. Every piece put on an enemy's board is a copy as well. A rare piece is already one of a kind and is not copied, except by that event. A copy has the same name, shape and effects as the piece it copies and an id of its own (the written id, "~" and a number), and it is that piece for every other rule: its class, whether a shelf or an enemy's board already has one, an enemy's own pieces, and prices. Copies nobody owns or is offered are forgotten, as unused rare pieces are.
- **Counts:** a copy has exactly as many sockets and as many tabs as the written piece. So the strength rules, which the content tests check on the written pieces, are unchanged.
- **Where they sit:** each connector is on an outer edge of the piece, never two on one edge, and every outer edge is as likely as any other. Which of the chosen edges are sockets is random too. The order of a copy's tabs, which decides which branch the spark follows first, is the order they were rolled.
- **Every copy can start a board:** turned some way, one of its sockets takes the spark at the entry of the smallest board (one player), with the piece standing legally there. A roll that cannot is rolled again (up to 60 times); after that the first placing that can, in a fixed order, is used. A content check proves every written piece has one. With the real pieces a roll never needed to fall back in 21,600 tries (200 for each written piece and each enemy's own), and needed at most 11 attempts. The first cell of a piece, its handle and the white dot, are as before; the west socket on it is not.
- **Colour:** each connector's shape is drawn on its own, so a piece can mix colours. The weight of a shape is the pool's leaning times the effect's leaning. Pools: the Stoker leans ember, the Keeper tide and the Skirmisher gale, each 60/20/20; the Weaver is even, because splitting and joining across colours is its theme; generic pieces, rare pieces and every piece on an enemy's board are even (an enemy has no class). Effects, by the piece's main effect (its colour): attacks (damage, damage equal to your block) lean ember, block and wards lean tide, everything else leans gale, each 50/25/25. So a Stoker's attack is ember three times in four, and a Keeper's attack is a third ember, half tide and a sixth gale.
- **Rare pieces** roll their shape and connectors as before, with no leaning.
- **The starting shelf can be started.** As well as its attack, its block piece and its piece with two tabs, a shelf (and a rerolled one) is guaranteed that some attack, some block piece and some piece with two tabs on it (one piece may be more than one of these) can be put on the smallest board together so that the spark reaches all of them. This is checked exactly, by a search that puts the first piece at the entry and hangs each next one from an open tab, every way round, using the rules' own placing and path; any arrangement in which the spark reaches them all can be built that way. If a shelf fails, its connectors are rolled again, the same pieces, up to 40 times. Measured on 400 real shelves: a single roll passes 78% of the time (Keeper 90%, Skirmisher 78%, Weaver 77%, Stoker 68%), and every shelf as made passed. The check takes well under a millisecond.
- **On the screen** nothing is new: a piece is drawn with its own connectors everywhere, and its chips, tooltip and tapped card list its own. Two copies of one piece in a shop or among the spare pieces look different if their rolls differ. Nothing explains that connectors are random.
- **Measured** (2026-12-11, automated runs, nothing retuned; before the change in brackets, same seeds). Alone with pieces free to move: Stoker 27% (30%), Keeper 65% (77%), Skirmisher 25% (31%), Weaver 43% (60%), 100 runs each; over 300 runs, Keeper 63% (74%) and Weaver 48% (58%). Two players (Stoker and Keeper) 52% of 60 (48%); with pieces staying put 48% (48%); one of each class 50% of 40 (55%). A player still buys about 5 pieces at the start (4.7 to 5.2). Linking did not get harder: as the first fight begins the spark reaches 3.2 to 3.7 of a lone player's 5 pieces (3.0 to 4.1 before) and as the last begins 4.0 to 5.0 of about 9.6 (3.7 to 4.6); two players reach 6.5 of 10 and 8.9 of 21 (6.0 and 6.9), four 13.8 of 21 and 18.3 of 43 (12.3 and 14.5). What costs a lone Keeper and Weaver wins is mostly the enemy: a copy rolled to fit can be added where the old written pieces could not, so enemy boards end fights about 0.5 to 1.4 pieces bigger. Rolling the enemy's pieces but not the party's gave a Keeper 65% and a Weaver 54% of 300; rolling both, 63% and 48%. The Weaver's remaining loss is probably its loops, which no longer come ready-made. Leaning the classes harder (80/10/10) changed nothing beyond the noise (Stoker 23%, Keeper 63%, Skirmisher 27%, Weaver 43%, two players 43%), so it was left at 60/20/20.
- **Not known:** whether the designer wants pieces made for loops back (a copy could keep its second socket beside its tab, say; *since 2026-12-12 a copy's two sockets sit side by side, decided*); whether enemies should be held back now that their boards grow more easily; and whether the leaning should be stronger for a person, who may care about colour more than the automated party does.

### The end of a fight and the end of a run (2026-12-11)

The designer said only that the defeat dialog and the end-of-run screen need work (see "Building it" under "Decided so far"). Claude's reading of what was wrong: the result of a fight was a block at the top of a long page that a player looking at the boards could miss, the button after a defeat was the green "good news" button, and the end screen said little in an odd fragment, showed the map with a "Go" on it, and nothing of the board. Everything below is **proposed**.

- **The result of a fight is a dialog,** a card in the middle of the dimmed fight screen, shown once the last round has been played back, for victory and defeat alike and for every player online. The page behind does not scroll while it is open.
- **Defeat:** "Defeat", one line ("Mire Toad won in round 2."), two chips: the enemy's health left with the heart ("13 / 240") and where it happened ("Floor 2 · Stop 1", "Floor 1 · Boss"). Then "Continue", a plain white button, not the green one, which goes to the end of the run. Victory keeps its words, chips and green button.
- **"See the board",** a quiet button under the main one (or Escape), closes the dialog so the boards and the "Combat log" can be looked at. The result then stays at the top of the fight screen with its button, as before. This is the screen's state, not the run's: the next fight's result opens as a dialog again, and so does this one after a reload.
- **The end of a run** is one layout for a lost and a won run: "Run over" on pink or "Run won" on green; three marks in a row, one a floor, each with the boss's crown, beaten bosses yellow and ticked, the floor the run ended on red: the crown with a cross when the boss won, and a plain cross in place of the crown when the party fell before the boss (the designer's decision, 2026-12-11; the cross drawn in the same red circle, at the same place and size, is proposed), floors not reached faded and dashed; one line ("Fell to Mire Toad on floor 2, stop 1.", "Fell to Mirror Warden, the boss of floor 2.", "All 3 floors climbed."); tiles of the run in numbers (fights won, bosses beaten, pieces, coins (the party's together, since 2026-12-11), and health left on a win); "New run" and "Main menu" in the same card, so they are in view on a phone; then the board as it ended, under "Your board" ("The party's board" with several players). No map and no spare pieces. On a wide screen the summary is on the right and the board on the left.
- **Not known:** whether the designer meant something else entirely; and whether the floor marks should name each boss. **Answered** (2026-12-11): online, the party no longer moves on at one player's press; it waits until every connected player has pressed the result's button, and meanwhile the result shows who is still to press it, as the other steps that wait do.

### The two modes

The designer asked for two modes: one where the pieces on the board cannot be moved and one where they can. The reading below is proposed.

- **Pieces can move:** rearrange freely between fights. ~~Spend adjustments in a fight to put down, move, turn or take off pieces~~ (none since 2026-12-12: nothing moves in a fight, in either mode).
- **Pieces stay put:** once a fight begins with a piece on the board, that piece stays where it is for the rest of the run. It cannot be moved, turned or taken off. Spare pieces can still be put down before a fight ~~and as an adjustment during one~~. Fixed pieces are drawn with a pin.
- **What that changes:** the party cannot step out of a jam or a cut, only build round it, and every placement is a commitment. So enemies in this mode have 45% of their usual health and their pieces 65% of their usual strength (70% and 85% before enemy boards; the party can do even less about a board that changes every round).
- **Freeing a piece:** in this mode a shop will take a fixed piece off the board for 15 coins, rising by 10 each time (Pass the Spark's rising removal fee, put to a new use). A fixed piece cannot be sold until it is freed, and events take spare pieces first and never a fixed one.
- **Answered:** a piece is locked for the rest of the run, as built (the designer, 2026-12-11, "Yes, locked for the run"), not only during a fight.

### Balance of the run (measured 2026-12-08, with enemy boards)

*Measured before "Bigger numbers (built 2026-12-12)": health and every amount were a fifth of today's, and the enemies' strength percents were the older ones.*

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

### Balance of the three-floor run (measured 2026-12-11, before the balance overhaul)

*Measured before "Bigger numbers (built 2026-12-12)": health and every amount were a fifth of today's, and the enemies' strength percents were the older ones.*

The automated party played whole three-floor runs, as in "Balance of the run" below (a random path on each floor, resting when hurt). **Tuned:** only the enemy's percents (the steps by stop and by floor, and the bosses' first numbers) and the piece sizes for floors 2 and 3 (set once, as first guesses), in six batches of 30 runs for each class alone and four of two players. **Not tuned:** pieces, prices, coins (except that a boss before the last now pays as a hard fight does), the starting shop and the colour leanings. The aim (proposed): early fights on floor 1 stay cheap; most runs get past the first boss; no floor is a wall; a lone player wins between a fifth and two fifths of the time over the four classes, two players a little more often.

Reached and beat each boss, and runs won (pieces free to move unless it says otherwise):

| Party | Runs | Boss 1 | Boss 2 | Boss 3 | Won |
| --- | --- | --- | --- | --- | --- |
| Stoker alone | 60 | 44 / 38 | 27 / 20 | 10 / 7 | 12% |
| Keeper alone | 60 | 44 / 43 | 39 / 39 | 38 / 36 | 60% |
| Skirmisher alone | 60 | 50 / 45 | 38 / 31 | 17 / 12 | 20% |
| Weaver alone | 60 | 46 / 44 | 37 / 36 | 31 / 29 | 48% |
| Stoker and Keeper | 40 | 32 / 30 | 28 / 22 | 17 / 14 | 35% |
| Stoker and Keeper, pieces stay put | 30 | 25 / 21 | 16 / 14 | 11 / 9 | 30% |
| One of each class | 20 | 18 / 16 | 10 / 8 | 5 / 4 | 20% |

A lone player won 35% on average over the four classes (12% to 60%; before the three floors 27%, 65%, 25% and 43%, average 40%). 63% to 75% of lone runs got past the first boss. Two players won 35%, about the same as the average of their two classes alone (36%), not more; four won 20% of 20. Fights on floors 2 and 3 are short: an ordinary fight there takes about 2 rounds (3 to 6 on floor 1). Raising health by floor and lowering strength (+90 and +8 a floor) made them about 3 rounds but cut a lone player's wins to about 25%, so it was not kept.

Board space at each boss, as its fight began (cells of all the pieces the party owns, and cells on the board, against the board's cells):

| Party | Boss 1 | Boss 2 | Boss 3 |
| --- | --- | --- | --- |
| One player (four classes) | 40 cells: 29 to 32 owned (74% to 79%), 12 to 15 on it | 48: about 59 owned (123%), 18 to 22 on it | 56: about 88 owned (157% to 160%), 21 to 28 on it |
| Two players | 56: 62 owned (111%), 23 on it | 64: 125 (195%), 29 | 72: 188 (262%), 36 |
| Two, pieces stay put | 56: 60 (107%), 21 | 64: 114 (178%), 27 | 72: 171 (238%), 36 |
| Four players | 88: 125 (142%), 45 | 96: 230 (239%), 52 | 104: 368 (354%), 59 |

So from the second floor on every party owns more than its board holds, as the designer wants by the end of a run. The automated party puts only about 40% to 55% of the board to use, because it grows its arrangement at random from the entry; a person would fill more, and space would bind sooner.

- **The classes are as uneven as before, or more:** a Keeper or a Weaver gets through floors 2 and 3 easily, a Stoker or a Skirmisher mostly does not. Evening them out was not part of this change.
- **About one Keeper run in seven was lost at the first stop,** before any tuning could matter; it looks like a starting-shop or arranging weakness of the automated party, not the enemies.
- These are figures for an automated party, so they are a rough guide only.

### Balance overhaul (2026-12-11)

*Measured before "Bigger numbers (built 2026-12-12)": health and every amount were a fifth of today's, and the enemies' strength percents were the older ones.*

The designer set three targets (see "Run" under "Decided so far"): every class alone wins 30% to 40% of runs for the automated player; ordinary fights last 3 to 5 rounds on every floor; bosses 5 to 8. Those three are **decided**. Everything else below, the diagnosis, every change and the further aims, is **proposed**. Measured with `npm run sim:run`'s automated party on the same seeds before and after (200 runs for each class alone, 100 for each party of two or four).

**Further aims, proposed by Claude** (not decided): two players win 35% to 45%, four 30% to 50%; pieces staying put within about 10 points of pieces moving; hard fights 4 to 7 rounds; floor 1's first three fights cost a lone player about 5 health or less each, and under 5% of runs are lost at the first stop; 60% to 80% of runs beat the first boss and no floor is a wall; and from the second floor a party owns more cells of pieces than its board holds.

**Diagnosis (before).**
- **Fights were short because the party's damage outgrew enemy health.** A lone player dealt about 70 a round on floor 1, 200 on floor 2 and 320 on floor 3 (bigger pieces and more Charge), while an ordinary enemy had about 126, 273 and 412 health: about 2 rounds from floor 2 on, bosses included. The party nearly always won by killing; enemies rarely ended a fight.
- **Enemy damage was a count of hits.** At 12% to 46% strength nearly every enemy hit was for the least a hit can be, 1, so what an enemy did was the number of hits its board landed, and lowering its percent changed little. Any block raised early stopped all of it.
- **So the classes split on block.** The Keeper and the Weaver have block in their own pools and took 0.5 to 3 health a round; the Stoker (no block piece of its own) and the Skirmisher (only Caltrop) took 2 to 7, and lost runs to wear over many fights. A lone player taking 7 fights a floor cannot afford that on 40 health.
- **The Keeper's damage was the outlier, not its block.** Bash (damage equal to a percent of your block) was scaled by Charge on top of block that is itself scaled by Charge (no longer: see "Bash and Charge, and the whole-fight log"); Ram did 100% of it while counting as 10 in strength. The Keeper dealt as much as the Stoker on floor 1 and half again as much on floor 3. Cutting the Keeper's block by a sixth changed nothing; halving its block and bash together took it from about 70% to 42%.
- **Two generic pieces carried every board.** The generic pool had one piece of 3 cells (Keystone) and one of 4 (Cataclysm), so late in a run every generic offer was one of them; Cataclysm was on the board in about 80% of fights of every class.
- **Backlash** (Wildfire, Meltdown) costs the party at full strength every round, which matters more once fights are longer.
- **Mirror Warden's wards** (Sanctuary wards 3 hits) stop exactly what the Stoker does, big single hits, and it was the Stoker's wall on floor 2.

**Changes.** Old → new.

- *Enemy numbers* (`content/run.json` `tiers`): ordinary health 30% +4 a stop +45 a floor → 35% +7 +100; hard 34% → 50%, +7, +110 a floor; bosses 36% → 90%, +7, +150 a floor. Strength: ordinary 12% → 6%, hard 16% → 9%, bosses 14% → 8%, +1 a stop as before, +12 a floor → +3. Modes and party-size numbers unchanged.
- *Enemy boards* (`content/enemies.json`, `content/rules.json`): starting pieces Bramble Brute, Mire Toad, Thornling, Shearwing 3 → 2; Lockjaw 5 → 3; Rust Colossus 5 → 3; Mirror Warden and The Unraveller 6 → 4. `foe.movePercent` 50 → 65, so a board grows more slowly in a long fight. Pieces that ignore block added to sets (they appear from the fourth fight, being flagged): Brute Harpoon; Toad Lance, Needle; Thornling Splinter; Shearwing Lance; Lockjaw Harpoon, Needle; Colossus Maul, Lance; Warden Needle, Harpoon; Unraveller Lance, Splinter, Harpoon. The Warden's Sanctuary was swapped for Seawall. Each set now has 20 to 27 ordinary pieces.
- *Pieces retuned* (`content/pieces.json`): Ram bash 100% → 80% (the least the strength tests allow); Battering Ram block 10 → 13, bash 100% → 40%; Citadel block 20 → 23, bash 100% → 40%; Wildfire 16 damage and 8 backlash → 14 and 4; Meltdown 44 and 16 → 40 and 8; Inferno 23 → 27; Hammerfall 18 → 22; Meteor 40 → 46; Forge 32 → 35; Maul 40 → 44; Flare-up 12 → 14. All still pass the strength tests.
- *Pieces moved* (`content/classes.json`): Cataclysm generic → Stoker ("big hits"); Monsoon Keeper → generic.
- *Pieces added* (10; each differs from every other written piece in more than amounts):
  - Stoker: **Hearth**, 2 cells, a socket and a tab: gain 8 block, burn 1. **Flue**, 2 cells, a socket and two tabs: gain 3 block, burn 1. **Kiln**, 3 cells (L), a socket, no tab: gain 20 block, deal 18 damage. **Firewall**, 3 cells, a socket and a tab: gain 12 block, burn 2. **Smelter**, 4 cells (square), a socket and two tabs: gain 15 block, burn 2. Why: the Stoker had no block piece of its own; these keep its burn.
  - Skirmisher: **Riposte**, 2 cells, a socket and a tab: gain 5 block, deal 2 damage ×3. **Feint**, 2 cells, a socket and a tab: gain 4 block, stagger. **Pinwheel**, 3 cells, a socket and two tabs: gain 6 block, deal 2 damage ×3. Why: its only block was Caltrop; these keep its small hits and staggers.
  - Generic: **Boulder**, 4 cells (square), a socket and a tab: deal 28 damage. **Rampart**, 4 cells (square), two sockets and a tab: gain 38 block. Why: with Cataclysm gone the generic pool had no 4-cell piece; Rampart's second socket keeps a third of the pieces splitting or joining the spark (31 of 93).
- *The automated player* (`scripts/bot.ts`): of two arrangements that score the same, it prefers the one whose spark reaches more pieces (a tenth of a point a piece), so a round where nothing lands still leads somewhere. Measured alone, with the content unchanged: Stoker 10% → 10%, Keeper 74% → 72%, Skirmisher 17% → 18%, Weaver 48% → 47% (200 runs each), no change beyond the noise. Tried and not kept: insisting on a plain attack in the starting shop (Keeper first-stop losses 12 → 17), buying a first attack that does not link yet (worse), valuing a piece less for each copy already owned (Weaver 48% → 40%), and counting damage taken once for every round the board would need (Stoker 10% → 13%, but many more first-stop stalemates).

**Results.** Before → after, same seeds, pieces free to move unless said.

| Party | Runs | Won | Boss 1 reached / beaten | Boss 2 | Boss 3 |
| --- | --- | --- | --- | --- | --- |
| Stoker alone | 200 | 10% → 34% | 149/120 → 166/142 | 75/56 → 115/94 | 26/20 → 80/69 |
| Keeper alone | 200 | 74% → 54% | 180/172 → 161/148 | 162/157 → 132/117 | 151/147 → 110/107 |
| Skirmisher alone | 200 | 17% → 38% | 162/140 → 178/159 | 103/81 → 140/112 | 50/34 → 92/76 |
| Weaver alone | 200 | 48% → 35% | 170/164 → 164/147 | 140/128 → 125/104 | 105/95 → 85/70 |
| Stoker and Keeper | 100 | 26% → 54% | 91/85 → 95/92 | 64/56 → 83/77 | 34/26 → 63/54 |
| Skirmisher and Weaver | 100 | 19% → 44% | 97/90 → 99/94 | 73/61 → 83/76 | 31/19 → 59/44 |
| One of each class | 100 | 27% → 61% | 98/95 → 99/98 | 74/63 → 88/83 | 35/27 → 73/61 |
| Stoker alone, pieces stay put | 100 | 12% → 26% | 72/60 → 83/73 | 31/24 → 48/38 | 13/12 → 29/26 |
| Keeper alone, pieces stay put | 100 | 38% → 27% | 77/68 → 73/59 | 54/47 → 42/31 | 41/38 → 27/27 |
| Stoker and Keeper, pieces stay put | 100 | 37% → 54% | 88/79 → 91/87 | 62/57 → 69/66 | 41/37 → 62/54 |

Rounds per fight, average (median in brackets), ordinary / hard / boss, after:

| Party | Floor 1 | Floor 2 | Floor 3 |
| --- | --- | --- | --- |
| Stoker | 3.4 (3) / 4.3 / 6.0 (5) | 3.8 (3) / 5.1 / 6.5 (6) | 3.8 (3) / 4.9 / 6.6 (6) |
| Keeper | 6.4 (4) / 7.6 / 8.4 (6) | 4.3 (3) / 5.3 / 8.6 (6) | 3.2 (3) / 4.1 / 5.1 (5) |
| Skirmisher | 3.7 (3) / 4.8 / 6.4 (5) | 3.6 (3) / 4.9 / 6.6 (6) | 3.8 (3) / 4.9 / 6.1 (6) |
| Weaver | 5.9 (4) / 7.2 / 8.3 (6) | 4.3 (4) / 5.5 / 8.0 (6) | 4.1 (4) / 5.7 / 6.8 (6) |
| Four players | 2.9 / 4.9 / 7.1 | 4.2 / 6.7 / 9.1 | 4.5 / 7.8 / 11.2 |

Before, every class's ordinary fights and bosses were about 2 to 3 rounds from floor 2 on (medians 2). The Keeper's and the Weaver's averages on floor 1 are raised by fights the automated party cannot finish: it stops a fight at 40 rounds and counts it lost (below). (Since fatigue, such fights end in the rules; see "Fatigue".)

Health lost in each of the first three fights, alone: Stoker 8.4 / 6.7 / 5.1 → 4.5 / 3.9 / 4.2; Keeper 2.4 / 1.5 / 1.8 → 2.8 / 1.8 / 1.7; Skirmisher 5.4 / 4.3 / 4.4 → 2.9 / 2.6 / 3.1; Weaver 4.1 / 3.2 / 3.8 → 3.7 / 3.9 / 3.5. Runs lost at the first stop, of 200: Stoker 2 → 0, Keeper 12 → 9, Skirmisher 3 → 1, Weaver 10 → 8; nearly all of them, before and after, are 40-round stalemates where neither board deals damage (fatigue, added since, ends these; see "Fatigue"). Cells of pieces owned against the board at each boss are as before: alone about 31 of 40, 60 of 48 and 90 of 56; two players 64 of 56, 125 of 64, 185 of 72; four 126 of 88, 239 of 96, 350 of 104.

**Against the targets.**
- Each class alone 30% to 40% (decided): Stoker 34%, Skirmisher 38%, Weaver 35% met; **Keeper 54%, missed by 14 points** (since bash ignores Charge, 37%: see "Bash and Charge, and the whole-fight log"). Its block stops nearly every enemy hit (it loses 0.4 to 1 health a round), so neither enemy strength nor the size of its block moves it; lower bash, losing Monsoon and pierce on enemies brought it down from 74%. A further 10% of its runs are lost to stalemates of the automated party, so as a class it is stronger still.
- Ordinary fights 3 to 5 rounds (decided): met for the Stoker, the Skirmisher and the Weaver on every floor, and for the Keeper on floors 2 and 3; the Keeper's floor 1 average is 6.4 (median 4), raised by stalemates.
- Bosses 5 to 8 (decided): met for all four alone except the Keeper on floors 1 and 2 (8.4, 8.6; medians 6) and the Weaver on floor 1 (8.3, median 6). Four players' bosses are longer (9.1, 11.2).
- Hard fights 4 to 7: met alone, except the Keeper and the Weaver on floor 1 (7.6, 7.2); four players 7.8 on floor 3.
- Two players 35% to 45%: Skirmisher and Weaver 44% met; Stoker and Keeper 54% over. Four players 30% to 50%: 61%, over. The party-size numbers (`strengthPerExtraPlayerPercent`, `enemyHealthPerExtraPlayerPercent`) were not retuned. The designer has since decided that bigger parties winning more often is fine (2026-12-11, "Leave it").
- Pieces staying put within 10 points: Stoker 26% against 34% and two players 54% against 54% met; the Keeper 27% against 54% is not.
- First fights cheap: met (2 to 4.5 health each). First-stop losses under 5%: met for the Stoker, Skirmisher and Weaver; the Keeper's 4.5% (9 of 200) only just, and they are stalemates.
- First boss beaten by 60% to 80%: 71% to 80% alone. No floor a wall: of the runs that reach a floor, 80% to 94% reach its boss and 80% to 97% of those beat it, for every class.
- Owning more cells than the board holds from floor 2: met, as before.

**Not known.** Whether a person finds the Stoker's new block pieces and the longer fights better or slower; whether enemies whose hits are nearly all 1 feel right (the strength percent now does little before floor 3); whether Cataclysm belongs to the Stoker or should stay generic (moved, it took the Keeper, Skirmisher and Weaver down by 5 to 10 points); whether a fight neither side can win should end some other way, since a person would rearrange and the automated party does not (answered 2026-12-11: the designer chose fatigue; see "Fatigue"); and how much of each class's result is the automated party, which places block late, grabs dead ends and never builds loops on purpose.

### Fatigue (built 2026-12-11)

*Changed 2026-12-12: fatigue now comes by time, from about 30 seconds into a fight and every few seconds after (decided); see "Separate spark timers".*

*Measured before "Bigger numbers (built 2026-12-12)": health and every amount were a fifth of today's, and the enemies' strength percents were the older ones.*

Before this, a fight in which neither board could hurt the other never ended: nothing in the rules stopped it, and the automated party gave up at 40 rounds and counted it lost. Those stalemates were nearly all the runs lost at the first stop (about 4% of the Keeper's and the Weaver's runs). Asked what should happen, the designer decided fatigue (see "Combat"): after a few rounds both sides are damaged equally until one side wins. That much is **decided**. How it works below is **proposed** (Claude's, from the brief the designer's answer came with).

1. **When it starts.** In a set round of the fight, by the enemy's tier: ordinary fights from round 6, hard fights from round 8, bosses from round 10 (`fatigue.fromRound` in `content/run.json`; 0 for a tier means no fatigue there). The decided targets are ordinary fights of 3 to 5 rounds and bosses of 5 to 8, so for a party of one or two it falls only on fights already longer than the target. It is decided when the fight begins and kept in the fight (`Fight.fatigue`), as the early-fight rule is, so a saved or sent run plays the same. A fight saved before fatigue existed simply has none; the saved run's version did not change (still 8).
2. **"Equally" is the same share of full health, not the same number.** An enemy has several times the party's health (about 575 to a lone party's 200 on floor 1, thousands later; 115 and 40 until 2026-12-12), so the same number would end the party every time. In fatigue's first round each side loses 5% of its full health, in the second 10%, then 15%, up 5 points a round (`percent`, `percentPerRound`). Each amount is rounded down and is at least 1. So a fight ends within six rounds of fatigue starting (5 + 10 + … + 30 = 105%) for the health a party has (200 a player; 40 until 2026-12-12) and nearly every enemy's; rounding down can stretch it to a seventh round for some amounts of full health between 9 and 79 (an early enemy in the mode where pieces stay put can have one).
3. **When it lands:** at the end of the round, once both sparks have run, and only if the fight is still going. It is not a hit: block, wards, weaken, expose and thorns do not touch it, it sets off nothing, and it is not scaled by the enemy's strength percent.
4. **Who wins when both would fall:** the enemy takes its share first and the fight ends the moment a side reaches 0, as it always has, so if both would reach 0 in the same round the party wins.
5. **What players read.** The round's log has two lines in its usual third person, the enemy's first: "It takes 23 damage from fatigue." and "You take 4 damage from fatigue." During playback the two amounts float on the two health bars once the last piece has been crossed, and the two lines show where the pieces' lines show.
6. **So that players know the rule exists:** from the round fatigue starts (not before), a "Fatigue" keyword chip sits beside "Round N: its board" on the enemy's card, dark like the other keywords. Pointing at it or tapping it says "Both sides lose health at the end of each round, more each round." It names the rule and works nothing out: no amounts before they land and no countdown.
7. **Everywhere:** in both modes and for every party size. `npm run sim:run` keeps its 40-round stop as a safety net; with fatigue no fight reached it (below). `npm run sim` (single fights outside a run) has no fatigue.

**Measured** (`npm run sim:run`'s automated party, the same seeds before and after; each class alone 100 runs, Stoker and Keeper 60, four players, one of each class, 40; pieces free to move). Nothing else was retuned.

| Party | Runs won | Lost at the first stop | Fights reaching fatigue | Ended by fatigue: party won / enemy won | Longest fight | Party health lost to fatigue a run (estimated) |
| --- | --- | --- | --- | --- | --- | --- |
| Stoker alone | 33% → 31% | 0 → 0 | 105 of 1131 | 14 / 7 | 22 → 13 | 1.4 |
| Keeper alone | 54% → 51% | 8 (7 at 40 rounds) → 1 | 286 of 1195 | 109 / 27 | 40 (13 fights stopped) → 14 | 15.9 |
| Skirmisher alone | 33% → 28% | 1 → 0 | 132 of 1159 | 32 / 12 | 23 → 13 | 2.6 |
| Weaver alone | 38% → 35% | 4 (3 at 40 rounds) → 0 | 248 of 1115 | 82 / 29 | 40 (7 fights stopped) → 14 | 10.8 |
| Stoker and Keeper | 48% → 50% | 0 → 0 | 144 of 908 | 44 / 8 | 25 → 13 | 10.7 |
| Four players | 62% → 62% | 0 → 0 | 125 of 611 | 38 / 4 | 34 → 14 | 35.2 (of 160) |

No fight reached the 40-round stop after the change (20 did before, all the Keeper's and the Weaver's). Rounds per fight, average, ordinary / hard / boss, before → after:

| Party | Floor 1 | Floor 2 | Floor 3 |
| --- | --- | --- | --- |
| Stoker | 3.3 → 3.3 / 4.3 → 4.2 / 5.7 → 5.5 | 3.7 → 3.6 / 4.9 → 4.8 / 6.6 → 6.3 | 3.7 → 3.6 / 4.9 → 5.1 / 6.2 → 6.1 |
| Keeper | 7.1 → 4.9 / 7.0 → 6.2 / 7.4 → 6.8 | 4.2 → 3.8 / 5.4 → 4.6 / 9.0 → 7.2 | 3.3 → 3.0 / 3.8 → 4.0 / 5.5 → 5.1 |
| Skirmisher | 3.7 → 3.6 / 4.4 → 4.3 / 6.1 → 5.9 | 3.6 → 3.5 / 4.9 → 4.6 / 5.9 → 5.8 | 3.6 → 3.4 / 4.7 → 4.5 / 6.1 → 5.8 |
| Weaver | 5.9 → 4.7 / 7.8 → 6.4 / 7.2 → 6.4 | 4.1 → 3.8 / 5.6 → 5.2 / 8.0 → 7.0 | 3.7 → 3.7 / 6.1 → 5.7 / 6.5 → 6.6 |
| Stoker and Keeper | 3.4 → 3.4 / 5.1 → 5.0 / 6.3 → 6.1 | 3.9 → 3.8 / 5.9 → 5.5 / 8.3 → 7.6 | 3.9 → 3.8 / 5.9 → 5.4 / 7.6 → 6.8 |
| Four players | 2.9 → 2.9 / 4.9 → 4.9 / 7.3 → 7.1 | 4.4 → 4.3 / 6.7 → 6.2 / 9.1 → 7.6 | 4.4 → 4.3 / 9.0 → 8.0 / 13.5 → 10.1 |

What this shows:
- The stalemates are gone: first-stop losses fell from 13 to 1 in 400 lone runs, and the longest fight is 14 rounds, not 40.
- Every lone class won 2 to 5 points less. With 100 runs that is within the noise, but it goes the same way for all four. The likely cause: in a long fight the party would have won anyway, fatigue still costs it health, and the party carries its health from fight to fight while the enemy does not. The Keeper and the Weaver, whose fights run longest, pay most (about 16 and 11 health a run). The Keeper (51%) is still above the decided 30% to 40% (37% since bash ignores Charge; see the next section); the Skirmisher (28%) is now just under.
- **For four players the starting rounds cut into fights that are not stalls.** Before the change, 40% of four-player boss fights lasted to round 10 (18 of 28 on floor 3), 28% of their hard fights to round 8 (12 of 20 on floor 3) and 14% of their ordinary fights to round 6. Fatigue took floor 3's bosses from 13.5 rounds to 10.1 and cost a four-player party about 35 of its 160 health a run; it still won 62%. To touch no more than about one fight in ten of a four-player party's, fatigue would start in round 7 for ordinary fights, 13 for hard ones and 18 for bosses; those would leave a lone party's stalls running much longer. As built the numbers are the same for every party size.

**Not known:** whether "equally" should be the same number for both sides rather than the same share; when it should start, and whether that should depend on the party's size; whether a tie should go to the party; whether players notice and understand the chip; and whether a person, who rearranges between rounds as the automated party does not, ever meets a stall at all.

### Bash and Charge, and the whole-fight log (built 2026-12-11)

*Measured before "Bigger numbers (built 2026-12-12)": health and every amount were a fifth of today's, and the enemies' strength percents were the older ones.*

Two of the designer's answers of 2026-12-11 (see "Combat"): bash ignores Charge, and the Combat log keeps the whole fight, newest round first. Those are **decided**. Everything below is **proposed** (Claude's).

**Bash.**
- A bash deals the percent written on the piece of the block its side has when it fires; the piece's Charge does not raise that percent. It holds on either board and for any piece with a bash, a rare one included. An enemy's strength percent does not scale the percent either, as before: the enemy's block it bashes with is already scaled.
- Nothing else about a bash piece changes: block it gains first is still raised by Charge (Battering Ram, Citadel), it still passes on 1 Charge to the pieces after it, and an echo still makes it fire twice.
- What players read: the description stays "Deal damage equal to your block." or "Deal damage equal to 40% of your block." The Charge line lists only what Charge raises, so Ram, whose only effect is a bash, has no Charge line, and Citadel's reads "Charge 1 (+20%): +45 block." The round's log leaves out "(Charge N)" on a piece whose only effect is a bash ("Ram: 74 damage from its block."). No keyword chip was added: the description says what a bash does and never mentions Charge, and the Charge line not mentioning the bash shows the rest. (Wards, jams, cuts and the like are not raised by Charge either, but their Charge lines still list them, as before.)
- Measured with `npm run sim:run`'s automated party alone, pieces free to move, the same seeds before and after, the pieces' amounts as they were (Ram bash 80%; Battering Ram 13 block, bash 40%; Citadel 23 block, bash 40%):

| Party | Runs | Won before | Won after |
| --- | --- | --- | --- |
| Keeper | 150 | 49% | 37% |
| Stoker | 100 | 28% | 28% |
| Skirmisher | 100 | 30% | 33% |
| Weaver | 100 | 34% | 35% |
| Stoker and Keeper | 60 | 50% | 40% |

  The Keeper is now inside the decided 30% to 40%, so no amounts were changed and the bash weight in the strength rules is unchanged. The Keeper's fights are longer: rounds per ordinary fight on floors 1 / 2 / 3 about 5.3 → 5.8, 4.1 → 4.9, 3.3 → 4.3 (stops 1 to 4), bosses 6.7 → 7.5, 6.9 → 7.9, 5.1 → 6.8; so its floor 1 ordinary fights are a little over the decided 3 to 5 rounds, and its bosses inside 5 to 8. The other classes' small moves are within the noise of 100 runs (some enemies have bash pieces).

**The Combat log.**
- The panel is still the collapsed "Combat log" under the boards, closed at first. Each round of the current fight is under its own "Round N" heading, newest at the top; inside a round the lines keep their order and numbers as before (fatigue and "The enemy is defeated." included). If the player has opened it, it stays open as rounds are played. A long log scrolls with the page; there is no inner scroll box (an eight-round fight reads well enough at 390px).
- It is cleared when a new fight begins, and stays readable, the whole fight, while the result is showing ("See the board").
- Where it lives: in the screen's state on each device, built from the rounds that device plays back, not in the run. Keeping each round's events in the fight would make the saved run, and what the host sends each step, several times bigger: the events of a round come to about 4 KB for a lone party (10 KB at most) and 14 KB for four players (21 KB at most), against a whole run of about 10 KB and 37 KB, and describing an earlier round would also need the enemy's board as it then stood. The lines as text are small (an eight-round fight, about 4.9 KB), so each device also keeps the current fight's log in its own storage, and a reload gives it back. Online every player sees the same log, since each device builds it from the same rounds; what is lost is the earlier rounds for a guest who joins or reloads during a fight on a device that did not see them. The saved run is unchanged (version 8).

**Not known:** whether players miss Charge on a bash or find it plain; whether a log that is long late in a fight should keep fewer rounds open.

### New enemies for floors 2 and 3 (built 2026-12-12)

The designer asked for new enemies for the later floors to be proposed, was shown six with their pieces, and said "Build them all" (see "Combat" under "Decided so far"). That the six exist, and on which floors, is **decided**. Everything else below is **proposed**: the pieces, amounts, health, starting pieces and sets are Claude's, from the proposal the designer saw, with one change (below). Each enemy's trick rests on things the enemy's strength percent does not scale (stagger, echo, wards, jams, cuts, weaken, Charge, and burn and thorns, which count pieces or hits), since at floor 2 and 3 strength nearly every amount an enemy's piece had came out as 1 (until the amounts were multiplied by 5 on 2026-12-12). A piece is described here as a player who wins it reads it, with the amounts and health as multiplied by 5 on 2026-12-12; on the enemy's board its amounts are scaled (Jab there reads, at 16%, "Deal 1 damage ×2. The opponent's next piece does not fire.").

- **Hookbill** (floor 2, ordinary). It asks when your pieces fire: when its piece fires, the next piece of yours the spark reaches does not. **Jab**, 2 cells, a socket and a tab, purple: "Deal 10 damage ×2. The opponent's next piece does not fire." Health 1500 a player, 2 pieces to start, a set of 20 (13 simple): small quick pieces, and Trip, Bola and Feint for more staggers.
- **Bore Weevil** (floor 2, ordinary). It asks how much you rely on block, since its bite goes through it. **Gnaw**, 2 cells, a socket and a tab, red, Piercing chip: "Deal 10 damage ×2. The opponent loses 20 block." Health 1650, 1 piece to start, a set of 20 (11 simple): pieces that ignore block or take it away, and plain multi-hit attackers.
- **Twinscale** (floor 2, hard). Its danger is whatever its spark reaches right after its echo, which changes every round. **Twin Fang**, 3 cells in a line, a socket and a tab, green: "Deal 15 damage ×3. Your next piece fires twice." (On its own board "your" is the enemy's.) **Shed Skin**, 3 cells in a line, a socket and two tabs, blue: "Ignore the next 2 hits this round. This round, the opponent takes 5 damage each time it hits you." Health 1750, 2 pieces to start (3 until 2026-12-12), a set of 20 (17 simple): pieces that split the spark, and multi-hit attackers.
- **Ash Moth** (floor 3, ordinary). It asks how long your path is: every piece you fire after its piece costs you health. **Smother**, 2 cells, a socket and a tab, orange: "This round, the opponent takes 10 damage whenever one of its pieces fires. This round, the opponent deals -12% damage." Health 1500, 3 pieces to start (2 until 2026-12-12), a set of 20 (15 simple): sturdy block pieces and big attackers, and on purpose no other burn piece.
- **Gorehorn** (floor 3, ordinary). Below half health it hits twice as hard and cannot be stopped. **Gore**, 2 cells, a socket and a tab, red, Anchored chip: "Deal 10 damage ×3, ×2 while you are at half health or less." Health 1700, 2 pieces to start, a set of 19 (11 simple): pieces that double or grow, and plain big pieces.
- **Hollow Mantis** (floor 3, hard). It attacks rows and columns at once, and clears what you put on its board. **Scythe**, 3 cells in an L, a socket and two tabs, purple: "This round, the opponent's pieces in the same rows do not fire. This round, the opponent's pieces in the same columns lose their Charge. Deal 15 damage ×2." **Molt**, 2 cells, a socket and a tab, red: "Clear the opponent's effects from your board this round. Deal 10 damage ×3." Health 1850, 2 pieces to start (3 until 2026-12-12), a set of 18 (10 simple): anchored pieces, Charge pieces, Sweep and Tidebreak, which also clear, and big multi-hit attackers.

How it works:
- **An enemy can be kept to some floors** (`floors` in `content/enemies.json`; without it, every floor, as before). The run picks an ordinary or hard enemy only from those that may be met on its floor; a boss is still met where the run's floors put it, and Rust Colossus still returns as a hard fight on floors 2 and 3. The content check lays out and changes each enemy's board only at the heights of the floors where it can be met, and asks for enough simple pieces only of an enemy that can be met in the run's first 2 fights; it refuses a floor that a run does not have, a boss that names floors, and a floor left with no ordinary or no hard enemy.
- **The first four ordinary enemies still appear on floors 2 and 3** beside the new ones (Claude's choice; the designer was asked and has not answered). So floor 2 has six ordinary enemies and three hard ones (Lockjaw, Twinscale, and Rust Colossus returning), floor 3 likewise (Lockjaw, Hollow Mantis, Rust Colossus). Lockjaw is still a hard enemy on every floor.
- **Rewards** are as for any enemy: beating one offers a new copy of one of its own pieces; Twinscale and Hollow Mantis offer either of their two, about evenly.
- **A content test** used to require that every enemy's own piece jam, cut or raise thorns. Jab, Gnaw, Smother and Gore do none of those, so it now requires that each enemy's own piece do more than plain damage or block. The new pieces were checked by hand against the lookalike rule (which leaves enemies' own pieces out): none is a lookalike of a written piece, of another enemy's own piece or of another of the eight. None heals.
- **Changed from the proposal:** Bore Weevil starts with 1 piece, not 2, and Gnaw hits twice, not three times ("Deal 2 damage ×3" in the proposal). Measured as proposed, the party lost 8.9% of its fights against Bore Weevil (14 of 158) against 2.7% for the ordinary enemies already on floor 2, about three times as often, and a lone Stoker or Skirmisher lost 12 health a fight to it against 2 to 8 to the others. Lowering its health to 300 changed little (its fights were already the shortest); fewer hits on Gnaw did the most, and one starting piece the rest. Its set, which holds six pieces that ignore block, was left as proposed. Nothing else was changed.

*Measured before "Bigger numbers (built 2026-12-12)": health and every amount were a fifth of today's, and the enemies' strength percents were the older ones.*

**Measured** (`npm run sim:run`'s automated party, the same seeds before and after, pieces free to move; each class alone 100 runs, Stoker and Keeper 60). Runs won, before → after: Stoker 28% → 29%, Keeper 48% → 48%, Skirmisher 30% → 25%, Weaver 34% → 27%, Stoker and Keeper 50% → 52%. Floor 1 is unchanged (no new enemy is met there). The Skirmisher's and the Weaver's falls come from losses spread over floors 2 and 3 and their bosses, with no new enemy standing out; with 100 runs that is near the noise, but both go the same way.

Each enemy over all those runs, against the enemies already met there of its tier:

| Floor | Enemy | Fights | Party lost | Rounds, average (median) | Reached fatigue |
| --- | --- | --- | --- | --- | --- |
| 2 | Hookbill | 182 | 9 (4.9%) | 3.6 (3) | 11% |
| 2 | Bore Weevil | 157 | 7 (4.5%) | 3.2 (3) | 9% |
| 2 | The first four ordinary enemies | 782 | 18 (2.3%) | 3.7 (3) | 16% |
| 2 | Twinscale | 91 | 6 (6.6%) | 4.1 (4) | 5% |
| 2 | Lockjaw and Rust Colossus, hard | 167 | 9 (5.4%) | 5.0 (5) | 14% |
| 3 | Ash Moth | 144 | 1 (0.7%) | 3.1 (3) | 3% |
| 3 | Gorehorn | 121 | 3 (2.5%) | 2.9 (3) | 1% |
| 3 | The first four ordinary enemies | 533 | 14 (2.6%) | 3.4 (3) | 10% |
| 3 | Hollow Mantis | 77 | 6 (7.8%) | 5.0 (5) | 19% |
| 3 | Lockjaw and Rust Colossus, hard | 121 | 11 (9.1%) | 4.9 (4) | 12% |

Every new enemy's fights last about as long as its peers' (3 to 5 rounds, within the decided targets), and as few or fewer reach fatigue, except Hollow Mantis's (19% against 12%). Hookbill and Bore Weevil each beat the party about twice as often as the floor's other ordinary enemies, on few fights. Ash Moth, which the proposal thought might be the strongest ordinary enemy, is the weakest for the automated party, which never places its block early on purpose.

**Not known** (the proposal's open points):
- Whether the first four ordinary enemies should still appear on floors 2 and 3, or on floor 1 only (kept, as above).
- Whether Ash Moth's burn is too strong or harmless for a person: burn is at least 1 for each piece fired, so a long floor-3 path pays a lot unless block comes first.
- Whether the hard enemies' own pieces are too strong: they were matched to written pieces of their size, as players can win them, while older enemies' own pieces sit below that (Clamp 16 against L pieces at 24; Quake 14 against 20).
- Whether Twinscale can be read on a phone: "the next piece to fire" may be on another branch. If not, its set could drop the pieces that split the spark.
- Whether Molt matters: it only does if the party owns jams or cuts, which has not been measured.
- Whether the puzzles work at all: the automated party does not use decoys against Hookbill, put block early against Ash Moth, or time anything, so the figures above say how hard the six are, not whether they ask what they were meant to. That needs a person.
- Gnaw's "loses 4 block" scales to 1 on an enemy at today's numbers and matters mostly once a player owns it.
- The health numbers are guesses within each tier's range.

### Bigger numbers (built 2026-12-12)

The designer decided that health, damage and block be multiplied by about 5, with a full rebalance, so that weak enemy hits can differ (see "Run" under "Decided so far"); the decided targets for the automated player still stand (each class alone wins 30% to 40%, ordinary fights 3 to 5 rounds, bosses 5 to 8). Everything below, what exactly was multiplied, the diagnosis, every enemy number and the further aims, is **proposed**.

**What was multiplied, by exactly 5, so every ratio is kept:**
- The party's health, 40 → 200 a player (`partyHealthPerPlayer`), and everything that adds or takes health by an amount: event heals (Wishing Well 8 → 40, Spark Shrine 4 → 20, the Leech-Keeper's tonic 12 → 60), event hurts (7 → 35, 5 → 25, 8 → 40, 9 → 45, 6 → 30), "+3 max health" → "+15", and a rest's training, 4 → 20 a player.
- On every written piece, every enemy's own piece and in the rare-piece generator: every amount of damage, block, thorns, burn, block stripped or stolen, backlash and healing, and what an amount grows by ("+2 per round" → "+10", "+5 per piece touching it" → "+25"). The generator's numbers in `content/rules.json`: 6 per cell → 30, the cap 120 → 600.
- Every enemy's written health (`healthPerPlayer`, 300 to 380 → 1500 to 1900).
- The strength rules' weights for effects that are not amounts (`src/rules/strength.ts`): a point of extra Charge 4 → 20, a ward 5 → 25, an echo 10 → 50, a jam or a cut 6 → 30, a stagger 8 → 40, a clear 4 → 20, anchoring 2 → 10, three points of weaken or expose 1 → 5, ten points of a bash 1 → 5. In the content tests, the rare pieces' "6 cells at 6 each is 36" became 180 and the most a rare piece may round away 6 → 30.
- The automated player's thresholds in health and damage units (`scripts/bot.ts`, `scripts/run-sim.ts`): a win scores 50000 (was 10000), a loss −2500 (was −500), a piece reached +0.5 (was 0.1), room to build at most 180 at 10 a cell (was 36 at 2), and when buying, a piece that fits +500 (was 100), one with tabs +100 (was 20), the first attack and block +5000 (was 1000), the first two-tab piece +2500 (was 500). So it weighs everything as before.

**Not multiplied:** percents (weaken, expose, a bash's percent of block, Charge's steps, a rest's 30% heal, healing after a boss, fatigue's shares, enemy strength and health percents, chances), counts (hits, wards, Charge points, echoes, staggers, adjustments, pieces, rows, rounds), coins and prices, and the least a hit can do, 1. Saved runs from before hold copies of pieces with the old amounts, so the saved run's version went from 9 to 10 and they are dropped.

**Decided by Claude where it was not obvious:** strength is worked out in the same formulas, so where a piece's strength was rounded down from a fraction (damage that ignores block or doubles) it is now 5 times the amount before rounding, not 5 times the rounded number; eight pieces moved by 1 to 3 points (Splinter 10 → 13, Lance 50 → 53, Forked Lance 30 → 33, Harpoon 90 → 93, Maul 290 → 293, Stiletto 20 → 22, Last Stand 140 → 142, Gnaw 35 → 36), which broke some ties but changed no piece's colour and no strength test. The wording examples quoted in the decided bullets above (such as "Deal 1 damage ×4" or "Charge 2 (+40%): 9 damage.") are kept as the designer approved them; they are about wording, not amounts.

**Diagnosis.**
- *Before,* an enemy's hit was its piece's amount times its strength percent, at least 1. At the 6% to 22% enemies had, nearly every hit was 1: on a board at its tier's percent (one player, rounds 1 to 4, 20 boards each), 99% of hits at floor 1's first stop were 1, 96% at stop 6, 92% to 97% of an ordinary enemy's on floor 2, 72% to 85% of a boss's, and still 66% to 86% on floor 3. So an enemy did a count of hits, and a party's block of N stopped N hits whatever they were. Two side effects: weaken turned every hit of 1 into 0 (85% of 1 rounds down), and an enemy's thorns or burn of 1 cost a lone party a fortieth of its health for each hit or piece, the costliest thing on the first floors.
- *Multiplied alone,* the same percents now gave real sizes on the later floors but weak early enemies: at floor 1's first stop 79% of hits were still 1 and an ordinary enemy's raw damage fell from 6.6% of a lone party's health a round to 2.0% (stop 6: 8.5% → 5.2%; floor 2's first stop 11.3% → 6.4%), while hard enemies and bosses came out about the same as before (5.4% → 5.7%, 6.1% → 6.5% on floor 1; 14% to 17% on floors 2 and 3, as before). Measured over whole runs (100 each, same seeds), each class alone won 38% to 39% (before: 26% to 33%), and an ordinary floor 1 fight cost a lone Stoker 2.1% of its health a round against 3.1%.
- *So enemy strength now comes from the percent.* Raising the ordinary tier's first number from 6% to 10% puts floor 1 back at about the old pressure, with hits that differ; the hard and boss tiers needed only small moves. What an enemy's hits come to now, on such a board at its tier's percent (one player):

| Floor, tier, stop (percent) | Hits of 1 before | Hits now: median, 90th percentile, most | Most common now | Raw damage a round, share of a lone party's health, before → now |
| --- | --- | --- | --- | --- |
| 1, ordinary, stop 1 (6% → 10%) | 99% | 3, 7, 21 | 2 (30%), 3 (20%), 1 (15%), 4 (10%) | 6.6% → 6.5% |
| 1, ordinary, stop 6 (11% → 15%) | 96% | 3, 10, 32 | 1 (27%), 3 (19%), 4 (11%) | 8.5% → 7.4% |
| 1, hard, stop 6 (14%) | 82% | 5, 11, 25 | 5 (26%), 4 (14%), 2 (13%) | 5.4% → 5.7% |
| 1, boss (16% → 18%) | 85% | 8, 24, 38 | 8 (24%), 2 (14%), 10 (13%), 7 (12%) | 6.1% → 7.5% |
| 2, ordinary, stop 1 (9% → 13%) | 97% | 3, 9, 36 | 1 (34%), 3 (14%), 4 (13%) | 11.3% → 9.3% |
| 2, ordinary, stop 6 (14% → 18%) | 92% | 5, 12, 50 | 1 (22%), 2 (14%), 5, 6 (10% each) | 12.5% → 13.1% |
| 2, hard, stop 6 (17% → 16%) | 71% | 6, 21, 38 | 2 (25%), 8 (18%), 5 (10%) | 14.0% → 11.9% |
| 2, boss (19% → 20%) | 72% | 7, 19, 35 | 7 (20%), 6 (17%) | 14.2% → 17.8% |
| 3, ordinary, stop 1 (12% → 16%) | 86% | 5, 20, 66 | 1 (28%), 4 (10%), 5, 8 (8% each) | 11.9% → 14.1% |
| 3, ordinary, stop 6 (17% → 21%) | 75% | 6, 26, 86 | 2 (31%), 5 (9%), 11 (8%) | 15.0% → 19.1% |
| 3, hard, stop 6 (20% → 18%) | 66% | 6, 17, 55 | 2 (21%), 1 (12%), 7 (9%) | 16.5% → 12.4% |
| 3, boss (22%) | 74% | 6, 18, 70 | 3 (21%), 5, 6 (11% each) | 15.5% → 16.6% |

  (Before, the most a hit came to was 2 to 14.) Over whole runs, the mean enemy hit a lone party took is now about 4 on floor 1's ordinary fights, 8 to 10 against floor 1's hard enemies and boss, 5 to 6 on floor 2's ordinary fights and 9 on floor 3's: hits of 2, 3 and 7 side by side, as the designer asked.
- *What a round costs:* an ordinary floor 1 fight costs a lone Stoker 2.5% of its full health a round (3.0% before), a Skirmisher 1.7% (2.4%), a Weaver 1.6% (1.9%) and a Keeper 0.9% (1.1%), against block of about 40%, 30%, 70% and 100% of full health a round (Stoker, Skirmisher, Weaver, Keeper). Block now stops amounts, not hits: a Keeper's or a Weaver's block still stops most of what an ordinary enemy does, so they lose more of their health to fatigue in long fights than to hits. Bosses take 2% to 5% of a lone party's health a round.
- *What ends fights* is as before: the party kills the enemy in about nine fights in ten; 9% (Stoker) to 31% (Keeper) of a lone party's fights reach fatigue, and 3% (Stoker) to 16% (Keeper) end by it, nearly all won by the party. The fight lengths hardly moved with any of the changes below, because the party's damage and the enemies' health were multiplied together.
- *Thorns and burn on an enemy are now scaled like everything else,* so Thornling's Bristle (thorns 5 written) gives 1 for each party hit, a two-hundredth of a lone party's health where it was a fortieth; Thornling and Shearwing (many small hits) are now the weakest of the first four ordinary enemies, and Bramble Brute (a few big ones) the strongest. That follows the designer's choice and was left; restoring a third starting piece to the two was tried and made the run too hard for the Stoker (below).

**What was tuned** (four steps of 100 runs a class, then the final measurement):
1. Ordinary strength 6% → 9% and +3 → +1 a floor: all four classes 37% to 39%, little change; the danger had moved from ordinary enemies to hard enemies and bosses on floors 2 and 3.
2. Ordinary +1 → +3 a floor again, hard and boss +3 → +2 a floor: 34%, 37%, 42%, 38%.
3. Ordinary 9% → 10%, bosses 8% → 10%: 32%, 34%, 37%, 37%. Twinscale and Hollow Mantis took about half as much health again as the other hard enemies of their floors, Ash Moth less than its peers.
4. As 3, with Twinscale and Hollow Mantis starting with 2 pieces, Ash Moth with 3, and Thornling and Shearwing with 3: 29%, 29%, 37%, 33%; and with ordinary strength back at 9%: 28%, 31%, 39%, 36%. Thornling's and Shearwing's third piece was dropped again, as the Stoker fell under 30%.

**Every enemy number changed** (all amounts and health also multiplied by 5, above):
- `content/run.json` `tiers`: ordinary strength 6% → **10%** (+1 a stop, +3 a floor, unchanged); hard strength +3 → **+2 a floor** (9%, +1 a stop, unchanged); boss strength 8% → **10%**, +3 → **+2 a floor** (+1 a stop unchanged). So ordinary fights are 10% to 17% on floor 1, 13% to 20% on floor 2, 16% to 23% on floor 3; hard fights 12% to 16%, 14% to 18%, 16% to 20% (from stop 4); bosses 18%, 20%, 22%. Health percents, the modes and the party-size numbers are unchanged.
- `content/enemies.json` starting pieces: Ash Moth 2 → **3**; Twinscale 3 → **2**; Hollow Mantis 3 → **2**. No unique piece's amounts were changed beyond the multiplication.
- Not changed, measured: the starting pieces the balance overhaul cut and the piercing pieces it added. Restoring every cut piece (ordinary 3, Lockjaw and Rust Colossus 5, the later bosses 6, the new enemies one more each) at the same percents roughly doubles what a hard enemy or a boss does in a round on floors 2 and 3 (raw damage 15% → 26% to 37% of a lone party's health); to keep the targets, the hard and boss percents would have to fall by about half, back to hits of 3 or 4 where they are now 6 to 8, which is the opposite of what the designer asked for. The piercing pieces were left because a Keeper's and a Weaver's block already stops most of what ordinary enemies do. Bore Weevil (1 piece, Gnaw ×2) now costs about what its floor's other ordinary enemies cost (8.5% of a lone party's health a fight against 9.6%) and was left as it is.
- `content/rules.json` `foe`: unchanged.

**No piece of a class or the generic pool was retuned, and the automated player's play was not changed** beyond the thresholds multiplied above.

**Results** (`npm run sim:run`'s automated party; before is the commit before this change, after is with everything above; same seeds; 150 runs for each class alone, 60 for each other party; pieces free to move unless said):

| Party | Runs | Won before → after | Boss 1 reached / beaten | Boss 2 | Boss 3 | First-stop losses | Fights reaching fatigue (ended by it) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Stoker alone | 150 | 28% → 33% | 123/110 → 131/116 | 83/66 → 89/75 | 53/43 → 61/50 | 0 → 0 | 10% (43) → 9% (50) |
| Keeper alone | 150 | 32% → 32% | 102/94 → 107/94 | 76/59 → 78/59 | 52/49 → 50/48 | 2 → 1 | 32% (264) → 31% (244) |
| Skirmisher alone | 150 | 27% → 38% | 130/114 → 137/121 | 89/66 → 106/82 | 50/41 → 64/57 | 0 → 0 | 12% (64) → 10% (63) |
| Weaver alone | 150 | 26% → 33% | 107/97 → 119/107 | 81/68 → 90/73 | 50/39 → 59/50 | 0 → 0 | 23% (165) → 21% (159) |
| Stoker and Keeper | 60 | 48% → 55% | 57/54 → 56/53 | 48/43 → 48/44 | 33/29 → 37/33 | 0 → 0 | 20% (53) → 19% (55) |
| Skirmisher and Weaver | 60 | 36% → 30% | 58/54 → 56/52 | 44/37 → 41/33 | 31/22 → 25/18 | 0 → 0 | 16% (46) → 15% (29) |
| One of each class | 60 | 36% → 35% | 59/56 → 58/51 | 40/31 → 40/35 | 26/22 → 30/21 | 0 → 0 | 26% (64) → 26% (59) |
| Stoker alone, pieces stay put | 60 | 33% → 28% | 50/44 → 50/45 | 33/25 → 34/29 | 22/20 → 23/17 | 0 → 0 | 15% (38) → 16% (44) |
| Keeper alone, pieces stay put | 60 | 23% → 25% | 42/33 → 46/37 | 23/20 → 26/21 | 15/14 → 17/15 | 1 → 0 | 38% (112) → 39% (131) |

Rounds per fight, average (median), ordinary / hard / boss, before → after:

| Party | Floor 1 | Floor 2 | Floor 3 |
| --- | --- | --- | --- |
| Stoker alone | 3.4 (3) → 3.3 (3) / 4.3 (4) → 4.3 (4) / 5.8 (5) → 5.6 (5) | 3.6 (3) → 3.5 (3) / 4.6 (4) → 4.6 (4) / 6.3 (6) → 6.2 (6) | 3.6 (3) → 3.5 (3) / 5.0 (5) → 4.8 (4.5) / 6.2 (6) → 6.0 (6) |
| Keeper alone | 5.4 (5) → 5.3 (5) / 6.2 (6) → 6.4 (7) / 7.5 (7) → 7.8 (8) | 4.5 (4) → 4.4 (4) / 5.8 (5) → 5.6 (5) / 8.7 (9) → 8.0 (7.5) | 3.6 (3) → 3.5 (3) / 5.4 (5) → 5.2 (4) / 6.5 (6) → 6.0 (6) |
| Skirmisher alone | 3.6 (3) → 3.5 (3) / 4.8 (4) → 5.0 (4) / 6.0 (5) → 5.9 (5) | 3.6 (3) → 3.4 (3) / 4.3 (4) → 4.3 (4) / 6.4 (6) → 6.3 (6) | 3.4 (3) → 3.4 (3) / 5.1 (4) → 4.9 (4) / 5.9 (5) → 5.9 (5) |
| Weaver alone | 4.8 (4) → 4.7 (4) / 6.2 (6) → 6.2 (6) / 6.6 (6) → 6.5 (6) | 3.9 (3) → 3.8 (3) / 4.9 (5) → 5.2 (5) / 7.0 (7) → 7.1 (7) | 3.7 (3) → 3.6 (3) / 5.6 (5.5) → 5.3 (5) / 6.5 (6) → 6.6 (6) |
| Stoker and Keeper | 3.7 (3) → 3.7 (3) / 5.4 (5) → 5.3 (5) / 7.1 (6) → 6.9 (6.5) | 4.3 (4) → 4.2 (4) / 5.8 (5.5) → 5.5 (5) / 7.6 (7.5) → 7.9 (8) | 4.5 (4) → 4.6 (4) / 6.4 (6) → 6.3 (6) / 7.9 (8) → 8.2 (8) |
| Skirmisher and Weaver | 3.6 (3) → 3.5 (3) / 5.1 (5) → 4.9 (5) / 6.7 (6) → 6.4 (6) | 4.2 (4) → 4.2 (4) / 5.2 (4.5) → 5.2 (5) / 8.1 (8) → 8.0 (8) | 4.6 (4) → 4.4 (4) / 6.5 (6) → 5.6 (5) / 8.1 (8) → 7.8 (8) |
| One of each class | 3.4 (3) → 3.5 (3) / 5.5 (5) → 5.4 (5) / 7.9 (8) → 7.7 (7) | 4.7 (5) → 4.7 (5) / 6.6 (6) → 6.9 (7) / 8.8 (10) → 9.1 (9) | 5.5 (5) → 5.5 (6) / 7.4 (8) → 7.6 (8) / 10.0 (10.5) → 9.5 (10.5) |
| Stoker alone, pieces stay put | 2.6 (2) → 2.6 (2) / 3.6 (3) → 3.5 (3) / 6.1 (5) → 6.3 (5) | 4.1 (4) → 4.2 (4) / 4.9 (4) → 5.4 (5) / 6.1 (6) → 6.6 (6) | 4.1 (4) → 4.3 (4) / 5.2 (5) → 5.3 (5) / 6.4 (6) → 6.3 (6) |
| Keeper alone, pieces stay put | 4.7 (4) → 4.7 (4) / 6.2 (5.5) → 6.2 (5) / 8.5 (8) → 9.0 (10) | 5.0 (4.5) → 5.2 (5) / 5.9 (5) → 5.9 (6) / 9.2 (10) → 9.0 (10) | 4.2 (3) → 3.9 (3) / 6.1 (6) → 5.7 (5.5) / 7.5 (7) → 6.8 (7) |

Health lost in each of the first three fights, as a share of full health, before → after:

- Stoker alone: 12.3% / 9.3% / 13.1% → 8.8% / 8.1% / 10.7%
- Keeper alone: 17.6% / 10.7% / 14.7% → 15.0% / 10.2% / 13.0%
- Skirmisher alone: 8.5% / 7.4% / 12.2% → 5.4% / 5.7% / 9.8%
- Weaver alone: 16.2% / 14.1% / 16.6% → 12.6% / 13.5% / 13.8%
- Stoker and Keeper: 5.0% / 4.3% / 7.4% → 4.9% / 3.6% / 8.7%
- Skirmisher and Weaver: 3.9% / 3.4% / 6.4% → 3.7% / 2.8% / 6.0%
- One of each class: 3.0% / 2.5% / 6.3% → 3.2% / 2.6% / 7.4%
- Stoker alone, pieces stay put: 4.6% / 7.1% / 11.7% → 2.5% / 4.3% / 7.2%
- Keeper alone, pieces stay put: 9.5% / 7.7% / 20.0% → 5.2% / 4.6% / 18.4%

Multiplied alone, with the enemy percents as they were (100 runs each, same seeds): Stoker alone 38%, Keeper alone 38%, Skirmisher alone 39%, Weaver alone 38%, Stoker and Keeper 46%

Each enemy over the four lone classes' runs (150 each), before → after:

| Enemy | Floors | Fights | Party lost | Rounds, average (median) | Health lost a fight |
| --- | --- | --- | --- | --- | --- |
| Bramble Brute | 1,2,3 | 1027 → 1070 | 48 (4.7%) → 55 (5.1%) | 4.1 (4) → 4.0 (4) | 10.9% → 12.7% |
| Mire Toad | 1,2,3 | 984 → 1042 | 23 (2.3%) → 33 (3.2%) | 4.9 (4) → 4.8 (4) | 9.1% → 9.9% |
| Thornling | 1,2,3 | 931 → 987 | 34 (3.7%) → 18 (1.8%) | 3.6 (3) → 3.5 (3) | 12.2% → 7.1% |
| Shearwing | 1,2,3 | 1021 → 1062 | 40 (3.9%) → 20 (1.9%) | 3.8 (3) → 3.7 (3) | 11.4% → 8.4% |
| Lockjaw | 1,2,3 | 489 → 520 | 52 (10.6%) → 43 (8.3%) | 5.4 (5) → 5.4 (5) | 14.9% → 15.9% |
| Rust Colossus | 1,2,3 | 619 → 664 | 65 (10.5%) → 68 (10.2%) | 6.0 (5) → 5.9 (5) | 16.5% → 17.8% |
| Mirror Warden | 2 | 329 → 363 | 70 (21.3%) → 74 (20.4%) | 7.0 (7) → 6.8 (6) | 22.8% → 26.0% |
| The Unraveller | 3 | 205 → 234 | 33 (16.1%) → 29 (12.4%) | 6.3 (6) → 6.1 (6) | 18.4% → 19.9% |
| Hookbill | 2 | 209 → 217 | 14 (6.7%) → 17 (7.8%) | 4.0 (4) → 3.8 (3) | 14.3% → 15.2% |
| Bore Weevil | 2 | 190 → 209 | 15 (7.9%) → 8 (3.8%) | 3.3 (3) → 3.3 (3) | 18.7% → 8.5% |
| Twinscale | 2 | 128 → 138 | 13 (10.2%) → 8 (5.8%) | 4.6 (4) → 4.7 (4) | 23.1% → 15.1% |
| Ash Moth | 3 | 153 → 159 | 2 (1.3%) → 1 (0.6%) | 3.4 (3) → 3.3 (3) | 6.0% → 7.9% |
| Gorehorn | 3 | 139 → 167 | 7 (5.0%) → 9 (5.4%) | 3.2 (3) → 3.2 (3) | 15.8% → 13.4% |
| Hollow Mantis | 3 | 90 → 109 | 12 (13.3%) → 12 (11.0%) | 5.4 (5) → 5.2 (5) | 25.2% → 17.1% |

Before, the lone classes on these 150 seeds won a little less than on 200 (Stoker 28%, Keeper 34%, Skirmisher 28%, Weaver 28% of 200). With 150 runs a class, a difference of about 10 points is within the noise; with 60, about 15.

**Against the targets.**
- Each class alone 30% to 40% (decided): **met**, Stoker 33%, Keeper 32%, Skirmisher 38%, Weaver 33% (before, on the same seeds, 28%, 32%, 27%, 26%).
- Ordinary fights 3 to 5 rounds on every floor (decided): met for every lone class except the Keeper on floor 1, 5.3 on average (median 5), as before (5.4). Its fights are long because it deals 17% of an ordinary enemy's health a round, not because of the enemies.
- Bosses 5 to 8 rounds (decided): met for every lone class; the Keeper's floor 1 and 2 bosses average 7.8 and 8.0 (medians 8 and 7.5), at the edge. Two players' floor 3 bosses average 7.8 to 8.2.
- Hard fights 4 to 7 (proposed): met for every party.
- A tenth of full health or less in each of the first two or three fights (proposed): met by the Stoker (8.8% / 8.1% / 10.7%) and the Skirmisher (5.4% / 5.7% / 9.8%) and every party of two; missed by the Keeper (15.0% / 10.2% / 13.0%) and the Weaver (12.6% / 13.5% / 13.8%), lower than before (17.6% / 10.7% / 14.7% and 16.2% / 14.1% / 16.6%). Most of what those two lose early is fatigue in fights they are slow to finish, not hits.
- Fewer than 5% of runs lost at the first stop (proposed): met (1 of 600 lone runs).
- 60% to 80% of runs past the first boss (proposed): Stoker 77%, Keeper 63%, Skirmisher 81%, Weaver 71%: met, the Skirmisher 1 point over. No floor is a wall: of the lone runs that reach the first or the last boss, 82% to 96% beat it; Mirror Warden, on floor 2, is beaten by 76% to 84% of those that reach it (74% to 84% before); it is still the hardest fight in a run (20% of the party's fights against it lost).
- Pieces staying put within about 10 points of pieces moving (proposed): met, Stoker 28% against 33%, Keeper 25% against 32%.
- Fatigue ends stalled fights but reaches few normal ones (proposed): unchanged by this work; 9% to 31% of a lone party's fights reach it, the Keeper's and the Weaver's most.
- Bigger parties are reported, not tuned (the designer's decision): Stoker and Keeper 55% (48% before), Skirmisher and Weaver 30% (36%), one of each class 35% (36%); four players' bosses on floors 2 and 3 last 9.1 and 9.5 rounds on average, about as before (8.8 and 10.0).

**The new enemies against their peers** (lone runs, health lost a fight; the first four ordinary enemies and Lockjaw and Rust Colossus as hard enemies, on the same floor): floor 2, Hookbill 15.2% against 9.6% (lost 7.8% of its fights against 2.8%), Bore Weevil 8.5% (3.8%), Twinscale 15.1% against 13.7% (5.8% against 5.5%); floor 3, Ash Moth 7.9% against 9.6% (0.6% against 3.0%), Gorehorn 13.4% (5.4%), Hollow Mantis 17.1% against 16.0% (11.0% against 8.4%). Twinscale and Hollow Mantis are now with their peers (they were at 23% and 25%); Hookbill is still the strongest ordinary enemy of its floor and Ash Moth the weakest of its, both as before.

**Not known.**
- Whether hits of 2 to 10, with a few of 20 to 80 on floor 3, read well to a person, and whether floats of four- and five-digit amounts on a four-player boss's health bar (46,562 on floor 3) feel too big; nothing on the screens needed changing for them to fit (below).
- Whether Thornling and Shearwing, now the weakest early enemies, should get something back (a third starting piece took the Stoker under 30% in step 4), and whether an enemy's thorns and burn, now scaled like the rest, should count for more on an enemy's board.
- Whether the Keeper's and the Weaver's long early fights are the automated party's doing: it places block late and does not rearrange to finish a fight.
- Whether the strength weights for effects that are not amounts were right before; they were only multiplied.

**The screens.** Checked at 390px and 1280px with saved runs written into storage (`/home/claude/check/out/big-*.png` on the machine that built it): the starting shop's cards ("Gain 100 block. Deal 90 damage.", "Deal 135 damage."), a floor 1 fight mid-round ("577" health, floats of -25 and -2), a tapped piece's card with a Charge line ("Deal 175 damage. Charge 4 (+80%): 315 damage."), a four-player floor 3 boss at both widths ("46537 / 46562" and "435 / 960" in the bars), the Combat log ("Seawall (Charge 1): +108 block.", "Ram: 86 damage from its block."), an event ("Heal 40.", "+15 max health.", "Lose 25 health.") and the end of a run with a rare piece's card ("Charge 6 (+100%): 1094 damage."). Everything fits; no style was changed.


### Tests and the choice report (built 2026-12-12)

The designer's answers 17, 18 and 19 (see "The review of 2026-12-12"). That there are a fast and a full set, whole runs with rule checks, and a choice report with every balance pass is **decided**; how they are built, below, is **proposed**.

- **Two test sets.** `npm test` runs the fast set (`tests/*.test.ts`), meant for after every change; `npm run test:full` runs it and the full set (`tests/*.full.test.ts`), before every push and in the deploy check. The fast set checks the enemies' boards in the content with 2 seeds on the smallest board and 1 at the other heights (the test reviewer found that catches 21 of 25 planted breakages of an enemy's set); the full set runs the full check, 10 and 5, which is also what `contentProblems()` does when nothing asks for less. The test kit's starting shelves can now link up (a generic test piece with a socket and two tabs, and the old two-tab piece that no spark can reach left out of test runs), which cut its shelf rolls from about 29,500 to 3,200. On the build machine the whole suite took 13.2 to 13.9 seconds before (quiet) and 14.7 with other work running beside it; the fast set takes 7.9 to 8.9 seconds with that other work running, and the full set about 30.
- **Whole runs with rule checks.** The automated party (`scripts/play.ts`, also used by `npm run sim:run`) plays only through the same actions the screens send, and records them. The full set plays 20 runs with the real content to their end: each class alone in both modes, six parties of two, three of three and three of four. After every action it checks that the party's board and both fight boards are legal, nobody's coins are below 0, health is between 0 and the most, nobody owns another class's piece, the enemy's board is the party's size before and in a fight, every piece named anywhere is known, the run is plain data, and the same action on a saved copy of the run gives the same run. Then it replays the recorded actions from the seed and compares. No outcome is stored, since the numbers are retuned daily. The fast set plays one two-player run through floor 1 with the same checks.
- **The choice report.** `npm run sim:choices -- <runs> <players> [fixed] [classes]` plays the same seeds with the normal automated party and with each decision made carelessly in turn: the starting shop (random pieces it can afford, no rerolls), later shops (random pieces it can afford), rewards (a random offer), the map (a random place, not steering to a rest when hurt), arranging (one random arrangement that links instead of the best of 60) and adjusting (none), and events (the first choice it can pay for). It reports runs won, bosses beaten and health lost a fight, the change from the normal party and its noise (two standard errors), and marks a decision **empty** when its careless version is within the noise on both runs won and bosses beaten. It is a report, never a pass or a fail. Steering to a shop when the party has coins to spend was tried as part of the normal path and left out: it won fewer runs (26% against 30% for a lone Stoker and a lone Keeper over 50 seeds).

### Which decisions matter (measured 2026-12-12, baseline)

**Proposed reading, not a decision.** The automated party stands in for a player and is a poor one in places, so a decision that looks empty may show the bot's limits rather than the game's: read these as pointers. 50 runs a variant on seeds 2000 to 2049, alone, pieces free to move, at commit 6bea9ed. The noise is large at 50 runs (about ±18 points on runs won), so only big effects show.

Stoker alone:

| Careless at | Runs won | Change (noise) | Bosses beaten a run | Change (noise) | Health lost a fight | Reading |
|---|---|---|---|---|---|---|
| nothing (normal) | 15 of 50 (30%) | | 1.64 | | 27.7 | |
| starting shop | 14 (28%) | -2 (±18) | 1.44 | -0.20 (±0.46) | 29.2 | empty |
| later shops | 17 (34%) | +4 (±19) | 1.70 | +0.06 (±0.46) | 26.7 | empty |
| rewards | 7 (14%) | -16 (±16) | 1.06 | -0.58 (±0.44) | 30.8 | matters |
| map path | 14 (28%) | -2 (±18) | 1.52 | -0.12 (±0.45) | 27.9 | empty |
| arranging | 0 (0%) | -30 (±13) | 0.36 | -1.28 (±0.35) | 43.8 | matters most |
| adjusting | 7 (14%) | -16 (±16) | 1.10 | -0.54 (±0.44) | 27.9 | matters |
| events | 14 (28%) | -2 (±18) | 1.50 | -0.14 (±0.46) | 27.9 | empty |

Keeper alone:

| Careless at | Runs won | Change (noise) | Bosses beaten a run | Change (noise) | Health lost a fight | Reading |
|---|---|---|---|---|---|---|
| nothing (normal) | 15 of 50 (30%) | | 1.36 | | 26.1 | |
| starting shop | 20 (40%) | +10 (±19) | 1.48 | +0.12 (±0.51) | 26.0 | empty |
| later shops | 17 (34%) | +4 (±19) | 1.50 | +0.14 (±0.50) | 26.8 | empty |
| rewards | 18 (36%) | +6 (±19) | 1.44 | +0.08 (±0.51) | 25.9 | empty |
| map path | 23 (46%) | +16 (±19) | 1.68 | +0.32 (±0.52) | 23.3 | empty, but careless did better |
| arranging | 2 (4%) | -26 (±14) | 0.26 | -1.10 (±0.40) | 51.5 | matters most |
| adjusting | 11 (22%) | -8 (±17) | 1.16 | -0.20 (±0.48) | 29.6 | empty |
| events | 17 (34%) | +4 (±19) | 1.56 | +0.20 (±0.49) | 25.3 | empty |

- **Arranging the board is the one decision that clearly matters** for both classes: one random arrangement instead of the best of 60 wins almost no runs.
- **Adjusting in a fight matters for the Stoker** (30% to 14%) and not measurably for the Keeper (30% to 22%, within the noise).
- **Choosing rewards matters for the Stoker** (30% to 14%), at the edge of the noise, **and not for the Keeper**, whose careless version won as often (36%).
- **Buying in the starting shop and in later shops, the path on the map and event choices look empty** for both. For the Keeper, a random path that never steers to a rest won more runs (46% against 30%), just inside the noise: resting when hurt may cost more than it gives now that the party is healed after every boss.

### The fight stage (built 2026-12-12)

The designer chose a web stage (question 3 of the review): the fight stays on screen and plays each round as a timeline. **All of this is proposed**; only the stage itself and the fill (2026-12-09) are decided.

- **What the stage is.** From the first arranging screen of a fight until the party leaves it, the enemy's card with its board, the line of words between the boards, and the party's health and board stay on the page. Only the parts round them (the buttons, the spare pieces, the log, the card of a tapped piece, the result) are drawn again. A jam that lands redraws the picture of a board, not the board's place on the page, so what is moving on it carries on. The layout was as before at every width; the one-screen phone layout (question 5) followed, below.
- **A round as cues.** The rules' events for a round are turned into a list of cues, each with a time in milliseconds: a spark runs, a piece fills, a piece does not fire, jams and cuts are drawn, a bar moves, a block counter changes, a number rises, a line of words, fatigue lands, the fight ends, the round ends. The cues keep the rules' time exactly (a beat a cell, 480 milliseconds at normal speed), so a round lasts as long as before at both speeds. They are plain data, so a sound layer, or another engine, could play the same cues later.
- **The spark.** Each board's spark is drawn: a small white head with a dark edge and a soft glow in the colour of the connector it came in by (gold at an entry), and a short fainter copy just behind it as a trail. It comes in at the entry, and on each piece it rides the leading edge of the fill, so the fill the designer asked for is its wake; it moves from the height it came in at towards the height of the tab it leaves by, then runs along the link into the next piece's socket, arriving as that piece is reached. At a split it becomes two sparks at once. Over a piece that is jammed or staggered it is dimmed and has no glow: the spark crosses it, and nothing fires. No numbers are drawn on pieces. *(Changed 2026-12-12: the spark now spreads from the socket, a spark for each way through a piece, and the fill spreads with it; see "The spark spreads from the socket".)*
- **Less motion.** For someone who has asked their device for less motion, the spark head still moves (it is how the order is read) but has no trail, a piece is lit for the time it is crossed instead of filling, and a number appears by its health bar without rising.
- **The line of words** between the boards is two lines high while a round plays, each line cut short to fit, so the party's board no longer moves up and down; the Combat log keeps every line in full.

### The one-screen phone fight (built 2026-12-12)

The designer chose "One-screen layout" (question 5 of the review): health bars at the top, a smaller enemy board, the party's board large, and no scrolling while a round plays. That much is **decided**; how it is laid out below is **proposed**. It applies below 900 pixels wide, from arranging before a fight to the end of the fight; from 900 pixels the fight is as it was. The map and the starting shop keep their layout.

- **Top to bottom.** The heading with the menu button; where the party is, on one line, with the coins; the party's name, block and health bar at the left and the enemy's at the right, facing each other (the enemy's bar empties towards the middle); one line with the round ("Round 2: its board", the Fatigue chip from the round it starts, and a "Combat log" button), which the running words of the round replace while it plays, two lines high; the enemy's board, then the party's; one line under the party's board (how many pieces the spark reaches while arranging, the adjustments left between rounds in a fight); the buttons ("Spare pieces", "Speed", "Play round", or "Start fight", or "Skip").
- **The boards' sizes.** The party's board is as wide as it can be while the enemy's, above it, is at least half as wide; height left over goes to the enemy's board, up to 85% of the width. When the boards are tall for the room (four players late in a run, on a short phone), the two stand side by side instead, the enemy's at the left, if that makes the party's bigger. The boards keep their size while a round plays: nothing appears or goes away round them.
- **Over the screen.** The spare pieces are a drawer from the "Spare pieces" button, with a count on the button; pressing a piece in it closes it, and a piece can be dragged out of it onto the board or tapped and then a cell tapped. The card of a tapped piece of the party's lies over the health bars, the round's line and the top of the boards, so the party's board can still be tapped (when the boards stand side by side it covers the party's top rows). The Combat log opens as a sheet over the bottom. Tapping the small enemy board, or the enemy's name, opens it full size over the dimmed screen, between rounds only, with the line that the wide layout has on the enemy's card ("Its board changes every round.") and the card of a tapped piece; Close, Escape or a tap outside closes it. Everything closes when a round starts.
- **Measured** with the saved runs of the stage work, the number of the party's board's rows that showed while a round played, before and after: one player (6 rows) at 375 by 667, 0 then 6; at 390 by 844, about 3 then 6; at 430 by 932, about 4 then 6. Two players (7 rows): 0, 2 and 3 then all 7. Three players (9 rows): 0, 0 and 1 then all 9. Four players on floor 3 (13 rows): none at any size before, all 13 after. The cells of the party's board are as large as before with one or two players at 390 and 430 wide (42 and 46 pixels) and smaller with more: 38 pixels for three players at 390, 26 to 32 pixels for four on floor 3. The enemy's board is 13 to 39 pixels a cell, which is what the full-size view is for.
- **Not done:** a sideways phone (844 by 390) fits too, but its boards are small; tapping the party's board does not crop or zoom it; the "Take off" button on a piece's card stands in for dragging a piece back to the spare pieces, which are closed in a drawer.

### The browser walk (built 2026-12-12)
The designer's answer to question 20 ("One lasting walk"). `npm run test:e2e` builds the game, serves it and plays through the real screens in Chromium at 390 and 1280 wide, before every deploy: the menu, Settings (fast playback), the lobby, the starting shop (buy, reroll, a piece dragged, others tapped and turned), the map, a fight played to its result dialog ("See the board", Escape), a reward taken at one width and skipped at the other, a shop, an event, the menu and "Carry on", a reload; at 390 only, three seats on one screen, two pages playing together over `?net=local`, and a lost run's end screen. At every screen it checks the designer's screen rules: no errors in the console, nothing wider than a 390 phone, four menu options, no digit inside a piece; in a fight the party's health and block; the run kept and carried on. Its moves are planned with the rules beforehand, on the first seed that goes the way it needs (proposed). It takes about 40 seconds on the prototype's machine. It does not compare pictures, and it does not judge how a screen looks: that is still done by eye. Not covered yet: rests, hard fights, bosses and the climb to floor 2, fixed mode, adjustments during a fight, the tooltip and a tapped enemy piece, and PeerJS over the internet.

### Threats (built 2026-12-12)

*Changed 2026-12-12 ("Separate spark timers"): the enemy's board never changes in a fight, so its threats do not move; a countdown counts its own side's sparks; a guard is a block or ward piece that has fired in its side's current spark.*

The designer's answers 1 and 6 of the review ("Big aimed threats, shown"; countdown blows from "Arc and shorter fights") and the build answers of the same day (the big plain hit of the first 2 fights, dots for a countdown, a missed threat costs about a quarter of the party's health): those are **decided** (see "Combat"). Everything below, how they work, the pieces and every number, is **proposed**.

**The rules.**
- **Aimed effects.** An aimed effect lands on the opponent's board in the columns or rows where its piece stands, as jams and cuts always have. Two are new. *(Changed the same day by the designer's answers: block softens a smash, a sever only slows the spark, and the big hit is about 10%; see "The fight arc and shorter floors".)* A **smash** (`{ kind: 'smash', amount, line }`) is one heavy hit that ignores block and is **stopped entirely by a guard**: a piece of the opponent's standing in the smash's lines with a block or ward effect that has already fired this round (at the same beat, the party fires first, so its guard counts). A ward elsewhere stops it as it stops any hit; thorns, weaken and expose apply. Charge does not raise a smash, so its size can be read off the piece. A **sever** (`{ kind: 'sever', line }`): this round the opponent's first piece still to be reached in its lines fires as usual but passes the spark on to nothing; what hangs below it on that branch is not reached. A visit through a second socket from another branch is not cut off. Both work on either board.
- **Threats.** A threat is a piece with an aimed effect: a smash, a sever, a jam or a cut. An enemy keeps a number of its own threat pieces on its board (`foe.threats` in `content/rules.json`: ordinary 1, hard 1, boss 2, by the tier it is met at) and none of its other threats. A boss puts its countdown threat down first.
- **Countdowns.** A piece with `fuse: N` waits N rounds, then fires in full and starts again: in the rounds it waits the spark crosses it and it passes its Charge on, and does nothing else. One that is due and is jammed, staggered or not reached stays due and fires the next round it is reached. The rounds left are kept in the fight (`Fight.carry.fuses`, by piece, for each side), the first state a fight carries from round to round; a piece the enemy moves keeps its count, a new one starts full. A player who wins a countdown piece has one that fires every few rounds.
- **The enemy aims.** Each round from the run's third fight, the enemy's change is one new or moved threat, ringed as before: with fewer than it keeps it adds one of its own (a new copy rolled to fit), otherwise it moves one that nothing hangs from (never back where it was). Against three or four players its extra change still adds or moves another piece. Where it puts a threat: among the places on its spark's path, the one whose lines hold the most of the party's cells; for a smash, first of all the fewest cells of the party's block and ward pieces (each counts minus 100), so it asks for a guard where there is none. The opening board aims at the party's board as it stands when the party meets the enemy (it is shown before the fight, so it cannot follow the party's arranging). A switch in content turns aiming off (`foe.aim`).
- **How hard a threat hits.** An enemy's smashes, and its heavy piece, are at a percent of their own (`tiers.*.threatPercent` in `content/run.json`, 65 for every tier, per player in the party, times the mode's strength), not at its strength percent; the tooltip says what it really does. A player's copy does what is written.
- **The first 2 fights** (the designer's answer: "A big plain hit only"). There is no threat, no aiming and nothing marked. Every enemy puts down one more piece, **Big Hit** (2 cells, "Deal N damage.", `earlyFights.bigHit` in `content/run.json`, a `heavy` piece: at the threat percent, not raised by Charge), last on its opening board so that the party's block has time to come up before it, and keeps it on the board through the fight. It is never offered. Swapping it for an aimed threat would be a content change.

**What players see.**
- **Before a round** (until 2026-12-12 also while adjusting; since then nothing moves in a fight, so the marks before the first round inform the arrangement and later rounds' marks are for watching), the lines each threat aims at are marked on the party's board: a band in the threat's colour under the pieces (red for a smash, purple for a jam, a cut or a sever), with an edge over them, and the column or row numbers lit. A countdown threat that does not fire this round is faint and dashed. No amounts, no beats, nothing about whether a guard will be in time. On the enemy's board each threat has a red warning edge (dashed while it counts down), distinct from the white ring of a new or moved piece, which it can have as well.
- **Countdown dots** (the designer's answer): a white dot in the top right corner of the piece's first cell for each round left, and a small dark dot for each used, drawn over the tabs. With no white dot left it fires this round. The tooltip and the tapped card say it in words, "Fires in 2 rounds.", "Fires next round." or "Fires this round.", and the piece has the **Countdown** chip: "Fires only when its dots run out, then starts again."
- **Words.** A smash reads "Deal 52 damage, unless the opponent has fired a block piece in the same columns." with the Piercing chip; a sever "This round, the opponent's spark stops at its first piece in the same rows." The round's log: "Rust Colossus's Landslide: 52 damage, ignoring block.", "Mirror Warden's Glass Rain is stopped by Rampart.", "… The spark stops here." on the severed piece, and "… counts down." for a countdown piece that waits.
- **During a round** the lines of a smash flash on the party's board as it lands, red where it hits and white where a guard stops it, and purple where a sever lands; the amount rises off the health bar as any hit's does. Jams and cuts are still drawn as hatching once their piece fires.

**The pieces.** Every enemy keeps its own pieces and gains one threat piece of its own (Twinscale two). The new ones have a socket and no tab, so they end a branch and can always be moved. Their colour is red (smash) or purple (sever).

| Enemy | Threats of its own (new in bold) |
| --- | --- |
| Bramble Brute | **Crush** (3-cell L: smash 75 in columns, countdown 1), Root Snare |
| Mire Toad | **Sinkhole** (2 cells: sever in rows, block 25), Mud Slick |
| Thornling | **Spine** (1 cell: smash 75 in rows, thorns 5, countdown 1) |
| Shearwing | **Dive** (2 cells: smash 75 in columns, countdown 1), Wing Shear |
| Lockjaw (hard) | **Bite** (2 cells: smash 75 in columns, countdown 2), Clamp, Split |
| Rust Colossus (boss) | **Landslide** (3 cells in a row: smash 80 in columns, countdown 2), Quake |
| Mirror Warden (boss) | **Glass Rain** (2 cells: smash 80 in rows, countdown 2), Reflecting Pool |
| The Unraveller (boss) | **Unwind** (3-cell L: sever and smash 80 in columns, countdown 2), Pull Thread, Snarl, Fray |
| Hookbill | **Hook** (2 cells: smash 75 in rows and a stagger, countdown 1) |
| Bore Weevil | **Burrow** (2 cells: smash 75 in columns, the opponent loses 20 block, countdown 1) |
| Twinscale (hard) | **Coil** (3-cell L: smash 75 in rows, countdown 2), **Constrict** (2 cells: sever in columns, 15 damage ×2) |
| Ash Moth | **Ashfall** (1 cell: smash 75 in columns, burn 5, countdown 1) |
| Gorehorn | **Trample** (3 cells in a row, anchored: smash 75 in rows, countdown 1) |
| Hollow Mantis (hard) | **Reap** (2 cells: smash 75 in columns, countdown 2), Scythe |

*(Changed 2026-12-12, decided "Hit harder": every smash amount above is doubled, 150 and 160; see "Path-reading pieces".)* The content check now asks, with threats on, that every enemy have a threat among its own pieces and a boss a countdown one, and lays out and changes every enemy's board with its threats as a run has them; it refuses a big hit that is not plain and heavy.

**How it was tuned** (`npm run sim:run`'s automated party, alone, 100 runs, pieces free to move). Only the threat pieces' amounts and countdowns, the threat percent, the big hit and the number of threats kept were moved. As first proposed (every smash firing every round, 20% to 35% of health, hard enemies and bosses keeping 2, a big hit of about 25% of health a round), a lone Stoker won 0 to 2 runs in 20. What brought it back, in order of effect: one threat kept by hard enemies (Lockjaw, Twinscale and Hollow Mantis held two jams or cuts aimed at the party's busiest lines every round; Weaver 13% → 23%, Skirmisher 14% → 26%); countdowns on every smash (1 for ordinary enemies, 2 for hard ones and bosses), so a fight of 3 to 4 rounds has one or two, "two in a fight is serious"; and the big hit down from about 24% of health a round to 3.5%. Bosses keeping 2 (so Quake, Reflecting Pool and the Unraveller's cuts stay on their boards beside the countdown blow) is what still costs most: keeping 1 there gave the Weaver and the Skirmisher 34%, but took every boss's old trick off its board.

**Measured** (same seeds before and after: lone classes seeds 2000 to 2099; the rest seeds 3000 onwards).

- **A missed threat** (the party's health lost to a smash nobody guarded or warded, as a share of its full health; medians): one player 21.8% to 26% on every floor and tier (Stoker and Keeper, 100 runs each); two players (Stoker and Keeper, 40 runs) 22% to 24.3%; four players (20 runs) 21.7% to 26%. The bot guarded 57% (Stoker) and 66% (Keeper) of the smashes that fired. The big hit costs a lone party 3.5% of its health where nothing blocks it; the bot blocked most of it (about 1% of health lost a hit, 6 to 7 health a fight for the Stoker).
- **Runs won**, alone, before → after: Stoker 33% → 26%, Keeper 31% → 23%, Skirmisher 40% → 26%, Weaver 36% → 23%; Stoker and Keeper together (40 runs) 28% → 15%, four players (20 runs) 25% → 15%. Every lone class is inside the band for this package (15% to 55%), and below the decided 30% to 40%; parties lost more than lone players.
- **Rounds a fight**, average, before → after, alone. Stoker: ordinary 3.4 → 3.4, 3.3 → 3.4, 3.5 → 3.5 on floors 1, 2, 3; hard 4.7 → 4.5, 4.6 → 4.2, 4.4 → 4.6; bosses 5.7 → 6.8, 5.9 → 6.8, 5.1 → 6.8. Keeper: ordinary 5.8 → 5.8, 4.4 → 3.9, 3.8 → 3.6; hard 6.9 → 6.7, 6.0 → 5.7, 6.0 → 4.7; bosses 8.7 → 9.2, 7.7 → 8.1, 6.6 → 6.8. Bosses are about a round longer and beaten less often: the Stoker beats Rust Colossus (the floor 1 boss, and a hard fight later) in 81% of its fights against 90% before, Mirror Warden 80% against 90%, The Unraveller 81% against 79%; the Keeper 84% against 89%, 78% against 74%, 82% against 94%.
- **Fights reaching fatigue**: Stoker 9.5% → 12.5%, Keeper 36.9% → 35.7%, two players 24.5% → 21.5%, four players 23.5% → 26.5%.
- **The choice report** (50 runs a variant, seeds 2000 to 2049; before → after on the same seeds):

| Careless at | Stoker: runs won | Keeper: runs won |
| --- | --- | --- |
| nothing (normal) | 30% → 26% | 30% → 30% |
| starting shop | 28% → 16% | 40% → 22% |
| later shops | 34% → 28% | 34% → 28% |
| rewards | 14% → 20% | 36% → 8% (matters) |
| map path | 28% → 24% | 46% → 26% |
| arranging | 0% → 0% (matters) | 4% → 0% (matters) |
| adjusting | 14% → 18% | 22% → 22% |
| events | 28% → 14% | 34% → 24% |

  Never adjusting wins 8 points fewer runs than the normal party for both (16 and 8 before), short of the 10 the plan asked for and within the noise (about ±16 points at 50 runs). See "What the automated party misses".

**What the automated party misses.** It plays rounds through the same rules, so it sees threats. On hand-made boards it finds the obvious answers in one or two adjustments: a spare block piece put in the smash's lines before it fires, a spare jam put in the smash's column so the smash does not fire, a spare ward. It scores only the round about to be played, so it does nothing about a countdown threat until the round it fires, and then has only its two adjustments; it looks two adjustments ahead, so an answer that needs three (moving a block piece into the lines and mending the path it leaves) is out of reach; and it never keeps a guard in the lines a threat has been aiming at. A person who reads the dots should do better, so whether threats feel fair and readable is for the designer to say after playing.

**Not known:** whether a smash that ignores block but is stopped entirely by a guard is fair (the brief's alternative was block stopping it as usual, halved by a guard); whether a big hit of 3.5% of health is "big" enough to teach block (it was cut from about 24%, which the first fights could not stand); whether bosses should keep their old tricks beside the countdown blow; whether the sever is too strong when aimed at the row the spark enters by; and whether aiming a smash at the fewest guards reads as unfair.

### The spark show and the arranging trace (built 2026-12-12)

*Changed 2026-12-12 ("Separate spark timers"): the show plays a whole fight, both sparks looping on their own timers; the tallies and the summary are the fight's.*

The designer's answers 4 ("Full show": a visible spark, effects that fly to their target, hits sized by amount, Charge shown on the spark, and a round total afterwards; numbers only where a hit lands, never on pieces; nothing before the round), 14 (the trace: a faint spark that loops through the board while arranging, showing the path and glowing brighter as Charge grows, with no numbers and no result; it shows the firing order by motion) and 13 (no sound yet) are **decided**. How it is shown below, and every number, is **proposed**. The lesson fights of answer 14 are a later piece of work.

**In a round.**
- **The spark** grows and glows with the Charge it brings into each piece, up to Charge 8 (no number). Over a piece that does not fire it is dim and sputters; where a cut takes its Charge a white ring puffs at the socket; where a sever stops it a purple ring puffs at the end of the piece, and nothing after it is reached.
- **Each piece punches** as it fires, a short squash and stretch, each a little harder than the one before it on its board.
- **What a piece does flies** from the middle of the piece to where it lands, on a slight arc: a hit (red) to the edge of what is left of the other side's health bar; block and wards (blue) to its own block counter, which pops as it goes up (*since 2026-12-13 the far end of the blue block bar on its health bar; see "Block as a blue bar on the health bar"*); thorns (orange) to its own counter; burn (orange) and weaken, expose, stagger and taking block (purple) to the other side's bar; a jam, a cut, a sever (purple) and a smash (red) to the middle of the lines it aims at on the other board. It lands about a third of a beat after the piece fires (160 milliseconds at normal speed, 80 at double speed): only then do the bar, the number, the counter and the hatching change. Charge, echoes and clearing do not fly.
- **Where it lands.** The number shows on the bar at the edge of what is left, and pops in place instead of rising, so it no longer covers the block counter (the review's smaller point). Its size goes with its share of the side's full health, as big as it gets at 30%. A hit of 6% or more shakes that side's board and bar; one of 12% or more holds the whole show still for 40 to 80 milliseconds as it lands (a hit-stop), at most three a round. A jam or a cut sweeps a beam down its lines as the hatching appears; a smash slams down its lines in red, or flashes white where a guard stops it, the guard punches and the lines say "Stopped"; burn and thorns flicker the bar of the side that pays.
- **The round total.** Beside each side's block counter a dark tally counts up what that side has lost to hits this round ("−87"), from its first hit; fatigue is not counted. It stays until the next round starts. When the round ends the line says "You dealt 87, took 12."; on a wide screen it stays there between rounds, and it is the round's last line in the Combat log. It reports what happened, after the fact; nothing is shown before a round.
- **Less motion.** Nothing flies, punches, shakes, holds or puffs, and everything lands as its piece fires; the spark head, the numbers, the tallies and the total stay.
- **Speed and Skip.** Everything is timed by the round's beat, so double speed halves it; Skip leaves the bars, counters, marks, tallies and the total as the round left them.

**While arranging.** Wherever the party's board can be arranged (the starting shop, the map, before a fight and between rounds), a faint spark loops along the path from each entry, by distance, faster than a round (300 milliseconds a cell against 480), splitting at splits and ending at dead ends, brighter and bigger with the Charge it brings into each piece, then starts again after a pause of about a second. Every piece is crossed as if it fires: nothing about the enemy, no jams, no amounts, no result. It is hidden while a piece is held, starts again from the entries when the board changes, and carries on where it was when the screen is drawn again for anything else. With less motion it is a still faint line from each piece's middle, through the link, to the next one's (chosen over nothing, so the path can still be read).

**Measured.** Round lengths, worked out from the director with the saved runs of this work (a floor-3 boss with four players, a floor-1 boss, a jam, a smash that hits, one that is stopped, a big hit, three players): unchanged but for the hit-stops, +0 to 139 milliseconds at normal speed (at most 2% of a round) and +0 to 69 at double speed. Frame times through a round of the floor-3 boss with four players at 390 by 844, with the processor slowed four times, three rounds each: before, median 16.7 milliseconds, 95th percentile 33 to 50, longest 167 to 450; after, median 16.7, 95th percentile 17 to 33, longest 117 to 217, with no more frames over 100 milliseconds (1 to 2 a round against 2 to 6).

**Not done:** "hold to fast-forward" (2× and Skip stand in for it), short labels at the point of impact in place of the ticker's sentences (the ticker stays; only "Stopped" is said on the board), small events quicker and big ones with a beat of anticipation (the rules' time is kept; only the hit-stop adds to it), a countdown's dot burning down and amounts carried into a round (no carried amounts yet).

### The fight arc and shorter floors (built 2026-12-12)

*Changed 2026-12-12 ("Separate spark timers"): Lasting is retired (block lasts the whole fight, and burn halves each time its side's spark starts again), and fights are measured in seconds, not rounds.*

The designer's answers 6 ("Arc and shorter fights") and 16 ("Cut to 5-6 stops") of the review, the build answers "6, last is a rest or shop" and "Keep as a safety net: it stays but starts later", and the four answers asked after threats went live (block softens a smash, the big hit at about 10%, bosses keep both threats, a sever only slows): those are **decided** (see "Run" and "Combat" under "Decided so far"). Everything below, how they were built and every number, is **proposed**. The decided target that each class alone wins 30% to 40% of runs for the automated player stands.

**The rules.**
- **Lasting** (a keyword on block, burn and thorns: `lasting: true` on the effect). At the end of a round, half of what Lasting effects left on a side, rounded down, carries into that side's next round, and the carried part halves again each round after unless it is raised again. Of block, only what is still there counts (block not from a Lasting effect never carries); burn is what burns a side, thorns what a side has. The amounts are kept in the fight (`Fight.carry.lasting`, by side), beside the countdowns, and left out when they are all 0, so a fight with no Lasting effect carries and plays exactly what it did. The chip reads "Lasting" and says "Half carries into the next round." Carried block is on the side's block counter from the start of the round, as block always is; carried burn and thorns show only in the log when they hurt. Nothing forecasts. The strength rules count a Lasting effect half as much again (`effectStrength`).
- **Pieces with Lasting:** the Keeper's Bulwark (block 124) and Bastion (block 94), the Stoker's Furnace (burn 20) and Pyre (burn 5, damage 5): each kept the strength it had. Three enemies' own pieces, so a long fight builds pressure on the party: Rust Colossus's Plating (its thorns), Mirror Warden's Thorn Mantle (thorns) and Ash Moth's Smother (burn). Lasting block was tried on Plating and Seawall first and taken off again: on an enemy it made fights longer, the opposite of the aim.
- **A smash is softened by block** (decided): it is one hit that block reduces as it does any hit, and a guard in its lines still stops it outright. It lost the Piercing chip, and the log no longer says "ignoring block".
- **A sever only slows** (decided). As built: the opponent's first piece still to be reached in the sever's lines fires as usual, and every piece below it on that branch of the path fires with no Charge and passes none on, wherever those pieces stand. **It keeps its name** because it still differs from a cut: a cut takes the Charge of the pieces standing in its lines, and the pieces after them build it again; a sever takes the Charge of the rest of a branch, below the first piece it meets, and nothing there builds it again. A visit through a second socket fed by another branch is not touched. Players read "This round, the opponent's pieces after its first piece in the same rows lose their Charge", and the log "… The pieces after it lose their Charge." on the piece it lands on. The threat marks are as before (a purple band on the lines where it takes hold, a purple flash when it lands): the lines are still what it aims at.
- **The big plain hit** of the first two fights is 31 written (12 before), so 20 for a lone party, 10% of its 200 health (decided "about 10%"), and the same share for a bigger party.
- **Six stops a floor** (decided): `map.stops` 8 → 6; stop 6 is a rest or a shop on every floor (stop 8 before); on floor 1 stop 1 is all fights, hard fights and rests from stop 3 (4 before), shops and events from stop 2; the piece sizes move with them (floor 1's second and third steps from stop 3 and stop 5, 4 and 7 before). The boss is stop 7. "Stop 3 of 6" on the screens. The run's version went from 11 to 12, so saved runs from before are dropped.
- **Fatigue starts later** (decided): round 10 for ordinary fights, 12 for hard ones, 14 for bosses (6, 8 and 10 before). It is otherwise as it was.

**The rebalance** (every number changed, old → new; `content/run.json`, `content/rules.json`, the pieces and enemies):

| What | Before | After |
| --- | --- | --- |
| Ordinary enemies: health, + a stop, + a floor | 35%, +7, +100 | 25%, +6, +80 |
| Ordinary enemies: strength, + a stop, + a floor | 10%, +1, +3 | 18%, +1, +3 |
| Hard enemies: health | 50%, +7, +110 | 35%, +6, +85 |
| Hard enemies: strength | 9%, +1, +2 | 17%, +1, +2 |
| Bosses: health (no per-stop step now: a boss is met only at the top of its floor) | 90%, +7 a stop (146% at stop 9), +150 | 75%, +0, +90 |
| Bosses: strength | 10%, +1 a stop (18% at stop 9), +2 | 28%, +0, +2 |
| Threat percent (smashes, the big hit) | 65 a player | 65 a player (unchanged: a smash is still about a quarter of health before block) |
| Enemy health for each player beyond the first | +15% | +8% |
| Enemy strength for each player beyond the first | +15% | +10% |
| Mire Toad's health a player | 1600 | 1400 (its fights were the longest stalls) |
| Fatigue from round (ordinary, hard, boss) | 6, 8, 10 | 10, 12, 14 |
| Big Hit | damage 12 | damage 31 |

So an ordinary enemy is at 25% health and 18% strength at floor 1's first stop and 49% and 22% at its stop 5; 105% and 21% at floor 2's first stop; the bosses at 75% and 28%, 165% and 30%, 255% and 32% (146% and 18%, 296% and 20%, 446% and 22% before). Enemies are frailer and hit harder: that is what makes fights shorter.

Piece numbers (the strength rules still hold; the Keeper and the Skirmisher won about half their runs once the fights were shorter, the Stoker and the Weaver about a third):

| Class | Piece | Before | After |
| --- | --- | --- | --- |
| Keeper | Bastion | block 140 | block 94, Lasting |
| Keeper | Battering Ram | block 65, bash 40 | block 62, bash 40 |
| Keeper | Bulwark | block 200 | block 124, Lasting |
| Keeper | Seawall | block 90 | block 80 |
| Keeper | Stockade | block 60, +25 per piece touching it | block 55, +25 per piece touching it |
| Keeper | Tidal Wall | block 100 | block 85 |
| Skirmisher | Crossroads | damage 130 | damage 120 |
| Skirmisher | Feint | block 20, stagger | block 12, stagger |
| Skirmisher | Gale Blade | damage 20 ×3 | damage 14 ×3 |
| Skirmisher | Harpoon | damage 70, piercing | damage 60, piercing |
| Skirmisher | Killing Blow | damage 130, ×2 while the opponent is at half | damage 125, the same |
| Skirmisher | Needle | damage 15, piercing | damage 12, piercing |
| Skirmisher | Riposte | block 25, damage 10 ×3 | block 20, damage 10 ×3 |
| Skirmisher | Stiletto | damage 15, ×2 while the opponent is at half | damage 12, the same |
| Skirmisher | Tempest | damage 30 ×4 | damage 28 ×4 |
| Stoker | Ember Trail | damage 40, +20 per round | damage 50, +20 per round |
| Stoker | Firewall | block 60, burn 10 | block 70, burn 10 |
| Stoker | Flare-up | damage 70, ×2 while you are at half | damage 75, ×2 while you are at half |
| Stoker | Forge | damage 175 | damage 179 |
| Stoker | Furnace | burn 30, damage 65 | burn 20 Lasting, damage 65 |
| Stoker | Hammerfall | damage 110 | damage 120 |
| Stoker | Hearth | block 40, burn 5 | block 50, burn 5 |
| Stoker | Inferno | damage 135 | damage 139 |
| Stoker | Meteor | damage 230 | damage 238 |
| Stoker | Pyre | burn 5, damage 15 | burn 5 Lasting, damage 5 |
| Stoker | Smoulder | damage 20, +10 per round | damage 30, +10 per round |
| Stoker | Wildfire | damage 70, backlash 20 | damage 80, backlash 20 |
| Stoker | Zigzag | damage 45 ×4 | damage 46 ×4 |
| Weaver | Chorus | echo, block 25 | echo, block 30 |
| Weaver | Confluence | block 140 | block 155 |
| Weaver | Leech Vine | damage 25, steal 30 | damage 35, steal 30 |
| Weaver | Nexus | damage 180 | damage 184 |
| Weaver | Reaver | damage 70, steal 75 | damage 80, steal 75 |
| Weaver | Tidebreak | clear, block 50 | clear, block 60 |
| Weaver | Tidewraith | damage 60, steal 45, block 50 | damage 70, steal 45, block 50 |
| Weaver | Veil | ward 1, block 15 | ward 1, block 25 |
| Weaver | Whirlpool | damage 80, block 80 | damage 85, block 90 |

Enemies' own pieces made Lasting (amounts unchanged): Plating (thorns), Thorn Mantle (thorns), Smother (burn).

**Measured** (`npm run sim:run`'s automated party; the same seeds, 2000 onwards, before at commit 6da86ad and after; each class alone 150 runs, pieces free to move; Stoker and Keeper together 60; one of each class 60; the Stoker alone with pieces staying put 60).

| Party | Runs won | Bosses beaten (of those reached) | First boss beaten | Fights reaching fatigue (ended by it) | Health lost in fights 1 / 2 / 3 |
| --- | --- | --- | --- | --- | --- |
| Stoker | 27% → 31% | 101/122, 62/80, 40/47 → 116/132, 73/95, 47/54 | 67% → 77% | 6.9% (65) → 0.7% (6) | 8.9 / 8.6 / 10.9% → 11.5 / 11.4 / 13.8% |
| Keeper | 23% → 42% | 80/103, 47/63, 34/40 → 95/113, 77/83, 63/65 | 53% → 63% | 27.3% (245) → 7.0% (69) | 14.9 / 11.9 / 14.1% → 14.5 / 11.6 / 17.8% |
| Skirmisher | 27% → 41% | 103/135, 57/88, 41/48 → 109/134, 80/97, 62/69 | 69% → 73% | 6.5% (63) → 0.4% (4) | 6.0 / 6.6 / 11.1% → 9.5 / 14.0 / 11.0% |
| Weaver | 25% → 37% | 86/115, 52/72, 37/43 → 118/135, 81/105, 56/67 | 57% → 79% | 19.2% (176) → 3.4% (31) | 12.7 / 12.8 / 15.1% → 10.8 / 10.4 / 12.6% |
| Stoker and Keeper | 10% → 43% | 47/54, 18/33, 6/12 → 52/59, 34/43, 26/27 | 78% → 87% | 16.6% (67) → 1.3% (6) | 5.0 / 4.5 / 11.7% → 6.0 / 6.5 / 9.9% |
| One of each class | 15% → 52% | 49/59, 18/28, 9/12 → 58/60, 43/52, 31/36 | 82% → 97% | 12.9% (49) → 0.3% (2) | 3.7 / 2.4 / 11.2% → 4.8 / 5.9 / 13.0% |
| Stoker, pieces stay put | 35% → 32% | 48/54, 25/37, 21/23 → 50/56, 27/37, 19/22 | 80% → 83% | 11.1% (43) → 2.3% (10) | 2.9 / 4.6 / 7.3% → 4.8 / 7.1 / 12.9% |

Rounds a fight, average (median), ordinary / hard / boss, before → after:

| Party | Floor 1 | Floor 2 | Floor 3 |
| --- | --- | --- | --- |
| Stoker | 3.4 (3) / 4.4 (4) / 6.8 (6.5) → 2.4 (2) / 3.8 (4) / 5.2 (5) | 3.5 (3) / 5.0 (4.5) / 7.4 (7) → 3.0 (3) / 3.7 (3) / 5.8 (5) | 3.5 (3) / 4.6 (4) / 6.1 (6) → 3.0 (3) / 4.4 (4) / 4.4 (4) |
| Keeper | 5.4 (5) / 6.6 (7) / 9.1 (9) → 5.2 (4) / 6.9 (6) / 7.5 (6) | 4.4 (4) / 5.3 (5) / 9.1 (10) → 3.9 (3) / 6.0 (5) / 7.2 (6) | 3.6 (3) / 5.2 (4) / 6.2 (6) → 3.5 (3) / 5.0 (4) / 4.7 (4) |
| Skirmisher | 3.5 (3) / 4.9 (5) / 7.0 (6) → 2.8 (2) / 4.1 (3) / 5.2 (5) | 3.5 (3) / 4.4 (4) / 7.1 (7) → 3.1 (3) / 3.7 (4) / 5.3 (5) | 3.3 (3) / 4.5 (4) / 6.6 (6) → 3.0 (3) / 4.1 (4) / 4.4 (4) |
| Weaver | 4.7 (4) / 6.4 (6) / 7.8 (8) → 3.5 (3) / 5.1 (4) / 6.3 (5) | 3.9 (4) / 5.2 (5) / 8.8 (9) → 3.6 (3) / 4.8 (4) / 7.4 (7) | 3.7 (3) / 4.6 (4) / 7.4 (7) → 3.3 (3) / 4.7 (4) / 4.7 (4) |
| Stoker and Keeper | 4.0 (3) / 5.5 (5) / 8.5 (9) → 2.7 (2) / 4.1 (4) / 6.2 (5) | 4.5 (4) / 6.1 (6) / 9.2 (10) → 3.5 (3) / 4.6 (4) / 6.9 (6) | 4.5 (4) / 5.6 (5.5) / 6.8 (6) → 3.9 (4) / 6.0 (5) / 6.2 (6) |
| One of each class | 3.6 (3) / 5.4 (5) / 9.4 (9) → 2.3 (2) / 3.5 (3) / 6.1 (5) | 4.5 (4) / 6.3 (6) / 8.9 (10) → 3.9 (4) / 4.6 (4) / 6.1 (6) | 5.7 (6) / 6.6 (7) / 9.7 (10) → 4.3 (4) / 5.7 (5) / 6.7 (6) |

- **Threats.** A smash is still about a quarter of the party's health before block (median 23.6% to 24.4% of full health for every party); what gets through one nobody guarded is now a median of 0% (Keeper, Weaver, both parties) to 16% (Skirmisher), mean 7% to 14%, since block raised earlier in the round softens it. The big hit is 10.0% of health; what got through averaged 0.6% (Keeper) to 2.6% (Stoker) a hit.
- **Run length.** A won run is 13 fights and 43 to 58 rounds (Stoker 43, Keeper 58, Skirmisher 44, Weaver 53; 16.5 to 17 fights and 63 to 81 rounds before), over 18 stops and 3 bosses (24 and 3). Estimated at about half a minute a round for a person (the playback of a round is a few seconds; reading the enemy's board and two adjustments the rest), a minute a stop and a minute to arrange before each fight, a won run is about 50 to 60 minutes (about 70 to 85 before). That is at the short end of the designer's 1 to 2 hours, or under it.
- **Board space.** Cells of the pieces owned against the board's cells at each boss (one player): 26 of 40, 48 to 50 of 48, 72 to 73 of 56 (31, 60 to 62 and 91 to 95 before). Owned pieces fill the board from the second boss on, so board space still binds late in a run, though less than before; the lever, if it should bind more, is offers (rewards and shop), not the board.

**Which decisions matter after the rebalance** (the choice report, 50 runs a variant, seeds 2000 to 2049; before at 6da86ad, the same seeds):

| Careless at | Stoker: runs won, bosses beaten a run | Keeper: runs won, bosses beaten a run |
| --- | --- | --- |
| nothing (normal) | 26%, 1.26 → 36%, 1.72 | 30%, 1.12 → 38%, 1.46 |
| starting shop | 16%, 0.92 → 18%, 1.18 (**matters**) | 22%, 1.06 → 28%, 1.16 |
| later shops | 28%, 1.30 → 38%, 1.72 | 28%, 1.20 → 40%, 1.56 |
| rewards | 20%, 1.24 → 18%, 1.28 (**matters**) | 8%, 0.58 (matters) → 32%, 1.34 |
| map path | 24%, 1.28 → 40%, 1.76 | 26%, 1.20 → 34%, 1.40 |
| arranging | 0%, 0.40 (matters) → 0%, 0.56 (**matters**) | 0%, 0.18 (matters) → 4%, 0.54 (**matters**) |
| adjusting | 18%, 0.96 → 18%, 1.30 (**matters**) | 22%, 0.98 → 38%, 1.36 |
| events | 14%, 1.14 → 28%, 1.56 | 24%, 1.14 → 42%, 1.44 |

For the Stoker, four decisions now move runs won beyond the noise (about ±17 points): the starting shop, rewards, arranging and adjusting (never adjusting: 36% → 18%). For the Keeper only arranging does; the starting shop (−10), rewards (−6) and adjusting (0) are within the noise, so **for the Keeper adjusting, rewards and shops are empty** in this report. Later shops, the map path and events are empty for both. The automated party is a poor stand-in in places (see "What the automated party misses" under "Threats"): it never prepares for a countdown, and with block softening smashes a Keeper whose block is up rarely needs to adjust at all.

**Against the aims.**
- Each class alone 30% to 40% (decided): Stoker 31%, Weaver 37% met; Keeper 42% and Skirmisher 41% just over (with 150 runs the noise is about ±8 points).
- Parties win at least as often as lone players (the coordinator's aim, after the designer's "Leave it"): met, Stoker and Keeper 43%, one of each class 52% (10% and 15% before).
- A good board wins an ordinary fight in about 3 rounds (proposed: median 3): met on every floor for the Stoker, the Skirmisher and the Weaver (medians 2 to 3) and on floors 2 and 3 for the Keeper; the Keeper's floor 1 ordinary fights have a median of 4, as it deals little damage early. Hard fights median 3 to 4 (proposed): met except the Keeper (4 to 6). Bosses median 4 to 6 (proposed): met except the Weaver's floor 2 boss (7). Careless arranging was not measured by rounds.
- Fatigue reached in at most 5% of fights (proposed): met for the Stoker (0.7%), the Skirmisher (0.4%), the Weaver (3.4%) and the parties; the Keeper 7.0% (27% before), in fights that run past round 10.
- 60% to 80% of lone runs beat the first boss (proposed): met, 63% to 79%. No floor is a wall: of the runs that reach a boss, 84% to 97% beat it, except the second boss (Mirror Warden) for the Stoker, Skirmisher and Weaver (77% to 82%).
- Health lost early: 9.5% to 18% of health in each of the first three fights for a lone party (6% to 15% before); the big hit is the main part of what grew.

**Not known:** whether a smash that block softens still feels like a threat (for a party whose block is up it now costs little); whether a run of about an hour is long enough for the designer's 1 to 2 hours; whether Lasting reads well, and whether players notice carried burn and thorns, which show only in the log; whether the Keeper's slow early fights should be answered by its pieces rather than by enemies.

### Path-reading pieces (built 2026-12-12)

*Changed 2026-12-12 ("Separate spark timers"): what these pieces read "this round" they now read in their side's current spark; Ignite adds burn stacks.*

The designer's answers 2 ("Path-reading pieces") and 10 ("Signature piece each") of the review, and the answers of the same day on smashes ("Hit harder"), plain pieces ("Retire about 10"), the signature piece ("Always on the starting shelf"), sockets ("Sockets rolled side by side") and tabs (against the edge or a flat side): those are **decided** (see "Decided so far"). Everything below, how they were built, the pieces and every number, is **proposed**.

**The record of a round.** `clash` keeps, for each side, every firing in order (`Fired` in `types.ts`, returned as `Clash.record`): the piece, its owner, its main effect and every kind of effect it landed (an ignited burn included), the branch of the path it is on (the stop where that branch began: an entry, or the first stop after a split), the hits it landed, whether the spark looped back into it (reached again through another socket) and whether an echo made it fire twice. It is plain data, made afresh each round; nothing carries.

**The new effects** (five, each with a keyword chip where it names a rule; on either board; through the whole checklist in CLAUDE.md):
- **Ignite N** (set-up, chip "Ignite": "Your attacks after it on its branch also add this much burn."). Each attack that fires after it on its branch (a piece the spark reaches through it) also adds N burn to the opponent this round. Raised by Charge. Orange.
- **Prime** (set-up, chip "Prime": "Your next attack after it on its branch deals ×2."). The first attack to fire after it on its branch deals ×2; a split's two branches share one Prime, first come. Not raised by Charge. Green.
- **Barb N%** (set-up, chip "Barb": "Your block pieces after it on its branch also deal this share of their block as damage."). Each block piece after it on its branch also lands N% of the block it gains as one hit. A percent: neither Charge nor an enemy's strength changes it. Green. The log: "+18 block, and 9 damage from Barb."
- **"+N per …"** (payoff, a flag on damage or block, `per: { count, amount }`): this much more for each thing it counts at the moment it fires, on its own side, this round: a piece that burned (an ignited attack too), a block piece, an attack, a piece that stole, a piece that hurt you (backlash), a hit you have landed (a warded hit does not count), a piece that has fired twice (a loop back into it, this firing included, or an echo), or a block piece touching it. Words: "Deal 40 damage, +30 per piece that burned before it this round". The piece shows a tally icon after its effect icon.
- **Alone** (a flag on damage, chip "Alone": "×2 while no other piece stands in its columns."). A geometry payoff, for the generic Hermit and the Skirmisher's Duelist. A lone-column icon.

**Strength.** The strength rules of 2026-12-06 hold for plain pieces only (decided): the tests that compare written pieces of a size leave out every piece with a set-up or payoff (`readsPath`). Path-reading pieces are priced by what they do alone: a set-up counts for about what it adds to one piece after it (Ignite twice its amount, Prime 40, Barb like a bash), a payoff as if it counted once, Alone as a doubling that holds half the time. A content check refuses a payoff with no set-up for it among the pieces its players can be offered (its class's pool and the generic pieces, or the generic pieces alone for a generic payoff; `payoffProblems`).

**The pieces** (32; amounts as written, before Charge; S/T: sockets and tabs). Two themes a class:

| Class | Theme | Piece | Cells, S/T | What it does |
| --- | --- | --- | --- | --- |
| Stoker | Burn (set-up) | **Tinder** (signature) | 1, 1/1 | Ignite 25 |
| Stoker | Burn (set-up) | Firestarter | 2, 1/2 | Ignite 15, deal 15 |
| Stoker | Burn and Overheat (set-up) | Flashpoint | 1, 1/1 | Ignite 30, you take 10 |
| Stoker | Overheat (set-up) | Overdrive | 2, 1/1 | Prime, you take 25 |
| Stoker | Burn (payoff) | Bonfire | 2, 1/0 | Deal 40, +30 per piece that burned before it |
| Stoker | Burn (payoff) | Firestorm | 3, 2/0 | Deal 80, +40 per piece that burned before it |
| Stoker | Overheat (payoff) | Last Ember | 2, 1/1 | Deal 40, ×2 while you are at half health, +25 per piece that hurt you before it |
| Stoker | Overheat (payoff) | Red Line | 3, 1/0 | Gain 70 block, +50 per piece that hurt you before it |
| Keeper | Block into damage (set-up) | Barbed Wire | 1, 1/1 | Barb 40%, gain 10 block |
| Keeper | Block into damage (set-up) | **Palisade** (signature) | 2, 1/2 | Barb 25%, gain 25 block |
| Keeper | Block into damage (payoff) | Counterweight | 2, 1/0 | Deal 30, +20 per block piece before it |
| Keeper | Block into damage (payoff) | Siege Tower | 4, 2/1 | Deal 70, +35 per block piece before it |
| Keeper | Walls | Breastwork | 1, 1/1 | Gain 10 block, +10 per block piece touching it |
| Keeper | Walls | Buttress | 3, 1/1, anchored | Gain 40 block, +25 per block piece touching it |
| Keeper | Walls (payoff) | Watchtower | 3, 1/0 | Deal 50, +30 per block piece touching it |
| Keeper | Walls | Shield Wall | 4, 1/2 | Gain 60 block, +20 per block piece touching it |
| Skirmisher | Finishers (set-up) | Lunge | 2, 1/2 | Prime, deal 5 ×2 |
| Skirmisher | Finishers (set-up) | Opening | 1, 1/1 | Prime, the opponent takes +10% damage |
| Skirmisher | Hit count (payoff) | **Flurry** (signature) | 2, 1/1 | Deal 6 ×3, +3 per hit you have landed |
| Skirmisher | Hit count (payoff) | Crescendo | 3, 1/1 | Deal 25, +8 per hit you have landed |
| Skirmisher | Hit count (payoff) | Thousand Cuts | 4, 2/0 | Deal 10 ×4, +3 per hit you have landed |
| Skirmisher | Finishers (payoff) | Coup de Grace | 2, 1/0 | Deal 35, ×2 while the opponent is at half health, +5 per hit you have landed |
| Skirmisher | Finishers | Duelist | 2, 1/1 | Deal 30, Alone |
| Weaver | Loops (payoff) | **Spindle** (signature) | 3, 2/1 | Deal 45, +40 per piece that has fired twice |
| Weaver | Loops | Bobbin | 3, 2/2 | Gain 45 block, +35 per piece that has fired twice |
| Weaver | Loops | Loom | 2, 1/2 | Gain 25 block, +20 per piece that has fired twice |
| Weaver | Theft (set-up) | Lift | 2, 1/2 | Steal 25 block, Prime |
| Weaver | Theft (payoff) | Fence | 2, 1/0 | Deal 30, +40 per piece that stole before it |
| Weaver | Theft (payoff) | Hoard | 3, 1/1 | Gain 40 block, +45 per piece that stole before it |
| generic | Set-up | Focus | 1, 1/1 | Prime |
| generic | Geometry | Hermit | 1, 1/1 | Deal 15, Alone |
| generic | Payoff | Momentum | 2, 1/1 | Deal 20, +8 per attack before it |

The set-ups that are plain pieces already (burn pieces, block pieces, multi-hit attacks, steal pieces, Echo and Chorus, two-socket pieces) count for these payoffs too. None heals. Eleven of the 32 have two tabs or two sockets; of the 116 written pieces, more than a third do.

**Signature pieces** (one a class, the clearest piece of one of its themes, in its pool): Tinder (Stoker), Palisade (Keeper), Flurry (Skirmisher), Spindle (Weaver). `signature` in `content/classes.json`. As decided it is always one of the pieces for sale on that class's shelf in the starting shop, and still bought; a reroll that replaces it puts it back; once a player owns one it is drawn like the rest of the pool. A content check holds it to the class's own pool.

**Retired** (decided "about 10"; which ones is proposed): 9 plain pieces, each one a new piece does better. They left the class pools and the enemies' sets (no enemy needed a replacement: every board still lays out and changes).

| Piece | Class | Was | Done better by |
| --- | --- | --- | --- |
| Kindling | Stoker | 1 cell, deal 10, +5 per round | Tinder (the Stoker's 1-cell opener) |
| Smoulder | Stoker | 2 cells, deal 30, +10 per round | Bonfire (fights are about 3 rounds now, so growing pieces barely grow) |
| Cobble | Keeper | 1 cell, block 10, +5 per piece touching it | Breastwork (counts block pieces) |
| Barnacle | Keeper | 2 cells, block 20, +10 per piece touching it | Breastwork and Buttress |
| Spray | Keeper | 1 cell, two tabs, block 15 | Palisade (a block piece that splits, with a Barb) |
| Stiletto | Skirmisher | 1 cell, deal 12, ×2 at half health | Coup de Grace |
| Splinter | Skirmisher | 1 cell, two tabs, deal 10, piercing | Lunge (a split that primes) |
| Hamstring | Skirmisher | 2 cells, two tabs, expose 15, deal 10 | Opening and Lunge |
| Siphon | Weaver | 1 cell, steal 30 | Lift (steals and primes) |

Flue (the Stoker's split block piece) was retired at first and brought back: without it the Stoker lost about 6 points of runs won, having little block of its own.

**Smashes** (decided "Hit harder"). Every enemy's smash is doubled in the content: 75 to 150 written for ordinary and hard enemies, 80 to 160 for bosses, so at the threat percent (65 a player, unchanged, so the big hit of the first two fights stays at 10% of health) a smash is about half a lone party's health before block. A guard still stops it entirely, and block still softens it.

**The automated party drafts by trying** (`want` in `scripts/play.ts`). A piece offered after a fight, in a shop or on the starting shelf is valued by putting it on the party's board, hung from each open tab (up to 12 places) and at the head of a quick rebuild with the party's other pieces hung after it, so that a set-up has something after it; each board is scored by one round against the last enemy board the party met (before the first fight, an ordinary floor-1 enemy at 20%), with every countdown threat on it due, as the bot scores its arrangements (damage dealt against 1.5 times damage taken). Spare pieces are hung on quickly first, so a starting shelf is judged with the pieces already bought. A piece that fits nowhere is worth a third of its strength, since the party rearranges before each fight. Results are kept per piece and board, so a shop's sort does not work them out again. Fixed mode adds the fit bonuses as before.

**What the automated party still misses.** It builds loops only by chance (a two-socket piece has both sockets fed on 3% to 8% of its boards), so the Weaver's Spindle, Bobbin and Loom mostly count echoes; it values a set-up only at the head of the board or at an open tab, never in the middle of a chain it already has; it scores one round against one enemy board, so a Barb or an Ignite that pays more in a longer fight, and Overheat (which needs the party below half health), are undervalued; and it never plans a wall (Breastwork and Buttress beside block pieces) except as the arranger happens to place them.

**Measured** (`npm run sim:run`'s automated party alone, pieces free to move, seeds 2000 onwards; a measurement script kept outside the repository counted the rest from the same runs).

| Step | Runs | Stoker | Keeper | Skirmisher | Weaver |
| --- | --- | --- | --- | --- | --- |
| Before (main at bbd64b5) | 60 each | 35% | 42% | 42% | 37% |
| Tabs against the edge, sockets side by side | 60 each | 35% | 62% | 45% | 37% |
| … and smashes doubled | 60 each | 28% | 55% | 42% | 37% |
| … and the path-reading pieces, as tuned (this build) | 150 each | 26% | 44% | 31% | 29% |

(P05 measured 31%, 42%, 41% and 37% over 150 runs before this; the noise at 60 runs is about ±12 points, at 150 about ±8.) Every lone class is within this package's band of 25% to 55%; the Stoker is at its edge, and the Stoker, the Skirmisher and the Weaver are below the decided 30% to 40%, mostly from the harder smashes. Enemy tiers were not touched (the second full rebalance, P12).

- **A smash nobody guarded**, the party's health lost to it as a share of full health (median / mean): before, Stoker 7.9% / 11.3%, Keeper 12.1% / 10.1%, Skirmisher 12.3% / 12.7%, Weaver 0% / 6.6%; after, Stoker 21% / 21.9%, Keeper 0% / 13.5%, Skirmisher 33.2% / 28.8%, Weaver 15% / 21%. Near the designer's quarter for all but the Keeper, whose block (more than half its unguarded smashes cost it nothing) still soaks most of one.
- **Two-socket pieces with both sockets fed** as a fight begins: 1% to 3% before, 2% to 4% with sockets side by side, 3% to 8% in this build (the automated party does not build loops on purpose).
- **Offers that fit**: of the pieces offered after a fight, the share that can be put on the party's board as it stands so that the spark reaches it: 7% to 11% before, 9% to 13% with tabs allowed against the edge and flat sides, 11% to 14% in this build. The arranger links more pieces too: the Keeper, whose block pieces now go against an edge, won 62% where it won 42%.
- **Runaways**: the 99th percentile of what the party deals in a round was 1733 to 2023 before and is 1495 to 1812 now (largest single round 2778, before 3342). No runaway.
- **Burn the enemy takes** in a Stoker's round: about 26 on average (Ignite), up to 285 in a long ignited chain against a long enemy board.
- **How often each new piece is taken** (bought or chosen, 150 runs of its class) **and on the party's path when a fight begins** (of 1270 to 1464 fights): Stoker: Tinder 127 / 676, Flashpoint 51 / 200, Firestarter 33 / 172, Firestorm 29 / 122, Last Ember 25 / 164, Red Line 22 / 20, Bonfire 16 / 83, Overdrive 9 / 32. Keeper: Palisade 145 / 1239, Breastwork 73 / 481, Counterweight 65 / 554, Barbed Wire 59 / 409, Watchtower 57 / 288, Siege Tower 32 / 231, Buttress 22 / 77, Shield Wall 21 / 53. Skirmisher: Flurry 118 / 838, Opening 40 / 298, Crescendo 40 / 132, Lunge 30 / 161, Coup de Grace 18 / 78, Duelist 18 / 78, Thousand Cuts 17 / 32. Weaver: Spindle 129 / 903, Loom 107 / 699, Lift 50 / 314, Fence 33 / 190, Bobbin 20 / 78, Hoard 19 / 16. Generic (summed over the four): Momentum 80, Focus 35, Hermit 44 taken.
- **What a payoff comes to when it fires** (damage it dealt plus block it gained, average): Firestorm 272, Siege Tower 280, Thousand Cuts 380, Coup de Grace 179, Crescendo 164, Counterweight 165, Bonfire 140, Fence 121, Flurry 114, Spindle 74.

**Which decisions matter** (the choice report, 50 runs a variant, seeds 2000 to 2049; P05's numbers before the arrow):

| Careless at | Stoker: runs won, bosses beaten a run | Keeper: runs won, bosses beaten a run |
| --- | --- | --- |
| nothing (normal) | 36%, 1.72 → 26%, 1.44 | 38%, 1.46 → 48%, 1.92 |
| starting shop | 18%, 1.18 → 20%, 1.10 | 28%, 1.16 → 38%, 1.68 |
| later shops | 38%, 1.72 → 26%, 1.44 | 40%, 1.56 → 42%, 1.80 |
| rewards | 18%, 1.28 → 20%, 1.24 | 32%, 1.34 → 36%, 1.68 |
| map path | 40%, 1.76 → 14%, 1.32 | 34%, 1.40 → 46%, 1.80 |
| arranging | 0%, 0.56 → 2%, 0.48 (**matters**) | 4%, 0.54 → 0%, 0.40 (**matters**) |
| adjusting | 18%, 1.30 → 8%, 0.90 (**matters**) | 38%, 1.36 → 24%, 1.64 (**matters**) |
| events | 28%, 1.56 → 18%, 1.24 | 42%, 1.44 → 42%, 1.82 |

Careless drafting (a random reward) now loses 12 points for the Keeper, where P05's baseline showed 6, meeting the plan's 10; for the Stoker 6 (P05: 18). Both are within the noise at 50 runs (about ±17 to ±20 points). Adjusting now matters for both classes.

**Not known:** whether the set-ups and payoffs read well on a phone (each is one line and a chip); whether Ignite's burn, which lands only as the enemy's pieces fire after it, is felt; whether a Keeper's block should soak a smash as much as it does; whether nine retired pieces is the right "about 10"; and whether the Stoker, at 26%, needs more help before the second rebalance.

### The spark spreads from the socket (built 2026-12-12)

The designer said (2026-12-12): "When a Spark splits, right now it goes one way and then goes back and goes the other way, instead it should split and go both ways at the same time." Asked how, the designer chose **"Spread from the socket: inside a piece the spark spreads from where it came in toward every tab at once, and each branch leaves when it reaches its tab. The piece fills outward from its socket, not left to right. A tab near the socket sends its branch sooner, so timing changes a little."** That is **decided**, and it replaces the fill "from left to right like a progress bar" (2026-12-09). How it is counted and drawn below is **proposed**.

- **Timing (the rules).** The spark crosses a piece a beat a cell, by the shortest way through the piece's own cells, side to side (not corner to corner). A piece is reached the beats after the piece before it that it takes to go from the cell its socket is on to the cell of the tab that leads to it, both cells counted: in and out by the same cell is one beat, as a one-cell piece always was; across a three-cell bar end to end, three. A piece with two sockets counts from the socket that took the spark on that visit. A piece takes as long to fill as the spread takes to reach its farthest cell. A straight run of pieces entered at one end and left at the other is timed as before; a branch whose tab is nearer the socket now sets off sooner. The order of the path (`pathOf`) is unchanged; it decides only between pieces reached at the same moment.
- **The spark.** It comes into a piece across the edge of its socket and, inside, a spark sets off for each tab that leads on, all at once, cell by cell to its tab, and leaves across the tab's edge as the next piece is reached; into a piece that leads nowhere it runs to the piece's farthest cell. Nothing runs back. The arranging trace is the same spark.
- **The fill** spreads out from the socket's edge as a growing circle over the piece's time, and covers the whole piece, tabs and all, as the spark reaches its farthest cell. With less motion the piece is lit for that time, as before.
- **Not known:** whether the circle should follow the cells exactly round an L (it reaches the far leg's corner a little early); whether a split should show the Charge each branch carries differently.

### Screen feel (built 2026-12-12)

The designer's answer to question 15 of the review ("All of it": moving transitions, feedback on every action, reward cards that deal in, tiered endings, and a trophy frame on the enemy's own piece) is **decided**. How each looks below, and every time, is **proposed**. Every motion here is absent for someone who has asked for less motion, and a tap finishes it. Online, each device plays its own; the steps that wait for every player wait as before.

- **Moving transitions** (the View Transitions API; a cut where a browser does not have it). A new screen fades across and rises a little into place. What stays the same thing moves: a piece bought flies from its card to the spare pieces (in the starting shop) or to its tile under "Sell pieces"; the cards left on the shelf close up; a piece sold goes and the other tiles close up; a reward taken flies from its card to the spare pieces on the map; the place tapped on the map opens into the enemy's board, the shop or the event; the party's board, on the screens where it is open, and the status line slide rather than cut. Checked in Chrome and in Playwright's WebKit (Safari's engine), which both play them.
- **Feedback on every action.** A piece put down squashes into place and the white rims of the links it makes flicker yellow (after the drop only: nothing marks where a piece would fit). A drop the rules refuse shakes the piece in hand where it was dropped, then it shrinks back to where it was, and the refusal's line shakes as it shows (any refusal). A piece dropped where nothing goes shrinks back. A piece taken off the board pops among the spare pieces. Buying ticks the coins down in the counter, and selling, skipping a reward or any other gain ticks them up; the counter flashes pink for spending and green for gaining. A reroll flips the new cards over one by one.
- **The reward reveal.** The cards deal in from below face down, one after another, and flip face up; the beaten enemy's own piece comes last, in a **trophy frame** in the enemy's colour with a tab "Won from Mire Toad" (the designer's decision: the frame shows where the piece came from; tooltips stay as they are). Each enemy's colour is picked from its name, from eight Pop colours that are not the rare yellow. A rare piece's card shimmers. A tap finishes the deal; a tap on a card still turning only finishes it, so a piece is never taken by accident.
- **Tiered endings,** on the fight's stage after its last round and before the result dialog, which is as it was. An ordinary win: the last hit flashes the enemy's board and holds still for a moment, then its pieces fall off the board one by one, the last to fire first. A hard fight: the same, with a longer hold, a shake, and the pieces thrown further. A boss: its board flashes, shakes and shatters, every piece thrown out from its middle at once; then, before the last floor, "Floor cleared" on a yellow sticker, the party's bar refills (with the number healed) and the new row slides up onto the bottom of the party's board. The last boss shatters the same, and the run's end celebrates. A defeat, quietly: the party's sparks go out piece by piece along its path, each with a small white ring, and its board greys. What an ending leaves (an empty enemy board, a grey party board, the new row, the refilled bar) stays under the dialog; "See the board" shows the boards as the fight left them. About 1 to 3 seconds at normal speed, half at double speed; Skip or a tap anywhere skips it, and that tap does nothing else.
- **A won run's end:** the floor marks light up one by one, then the final board is replayed, the spark running once through every piece. A tap finishes it.
- **The browser walk** checks that the coin counter lands on what is left, that the enemy's own piece is last in its trophy frame, and, in a run lost with less motion emulated, that nothing moves outside a round and no ending is played. It passes in Chromium and in Playwright's WebKit (`E2E_BROWSER=webkit`).
- **Not done:** sound; the reward's "try it on the board" and the shop as a grid (question 9 and the review's #7, not asked for here); the stats counting up on the end screen; a transition between the fight and the arranging screen before it (they are one stage).

### Nothing moves in a fight, the elite fight and a balance pass (built 2026-12-12)

The decisions are under "Decided so far" ("Nothing moves in a fight" under "Combat", "A hard fight is called an elite fight" under "Run"). How they were built, and every number below, is **proposed**.

- **No adjustments.** The rules have no adjustment in a fight any more: no `adjust` action, no adjustments left per player, no `adjustmentsPerRound`. Arranging (`arrange`) is refused once the fight begins, in both modes, and a round leaves the party's board as it was. The fight no longer keeps its own list of pinned pieces; the pins shown in a fight are the run's (pieces that stay put after an earlier fight). The run's version went from 12 to 13, so saved runs from before are dropped.
- **The fight screen.** No "Spare pieces" button or drawer, no spare pieces under the board on a wide screen, no adjustments-left line, no "Costs 1 adjustment." or "no adjustments left"; a tapped piece's card says what the piece does, with only "Close" (no "Turn" or "Take off"), and a tap on the board only opens or closes a card. Before the fight the arranging screen is as it was. The "Play round" and "Speed" buttons stay until the rounds play by themselves (a package of its own). *(Built the same day: see "Separate spark timers". There is no "Play round" any more.)* The browser walk checks, at the first round of its fight, that there are no spare pieces and that a tapped piece's card has nothing to move it with.
- **The automated party** arranges before each fight and then only plays rounds; `npm run sim` has one party per enemy, and the choice report has no "adjusting" row.
- **Words.** "Elite" on the map and its legend, "go to the elite fight" while waiting for the others, "Then an elite fight, with a rare piece on offer if you win." where an event sets one up. The stage's ending for one is called `elite`. Lull's words were "This round, the opponent deals -20% damage"; a weaken now reads "This round, the opponent deals 20% less damage" (and in the log "the opponent deals 20% less damage").

**A balance pass** (content only, measured under the rules before "Nothing moves in a fight", with two adjustments a round; the automated party alone, pieces free to move, seeds 2000 onwards, 150 runs a class, 60 for parties unless marked). It was cut short when the rounds and adjustments changed, so there is no choice table for it.

| Party | Before (main at bc67136) | After |
| --- | --- | --- |
| Stoker | 25% | 29% (32% over 300 runs) |
| Keeper | 39% | 39% (45% over 300) |
| Skirmisher | 28% | 37% (34% over 300) |
| Weaver | 34% | 34% (32% over 300) |
| Stoker and Keeper | 25% | 34% over 120 runs (36% with one enemy piece fewer per extra player, not kept) |
| One of each class | 38% | 52% |

- **Stoker** (it took the most damage, had the least block and the fewest pieces on its path): Tinder Ignite 25 → 40, Flashpoint Ignite 30 → 50 and backlash 10 → 5, Firestarter Ignite 15 → 25 and damage 15 → 45, Overdrive backlash 25 → 5, Bonfire 40 +30 → 90 +40, Firestorm 80 +40 → 150 +60, Last Ember 40 +25 → 80 +40, Red Line block 70 +50 → 160 +80; plain pieces within the strength rules: Hearth block 50 → 58, Flue 15 → 19, Smelter 75 → 78, Kiln block 100 → 130 and damage 90 → 100, Flare-up 75 → 100, Cataclysm 300 → 360, Wildfire backlash 20 → 5, Meltdown backlash 40 → 30 (Wildfire and Meltdown are also in Ash Moth's and The Unraveller's sets, so those enemies hurt themselves a little less). Larger Ignite and payoff amounts alone moved the Stoker little; less backlash and more block did more. A stronger leaning to red connectors for the Stoker lost runs (25%) and was not kept.
- **Skirmisher:** Flurry 6 ×3 +3 → 8 ×3 +4, Crescendo 25 +8 → 35 +10, Thousand Cuts 10 ×4 +3 → 12 ×4 +4, Coup de Grace 35 +5 → 45 +6, Duelist 30 → 40, Lunge 5 ×2 → 8 ×2.
- **Parties:** enemy health for each player beyond the first +8% → 0%, enemy strength for each player beyond the first +10% → 0% (`content/rules.json`): an enemy's health is its health a player times the players, and its strength is the same for any party.
- **Tried and not kept:** Mirror Warden's health 1750 → 1550 (the Stoker still beat it 75% of the time: what it lacks there is defence, not damage); ordinary enemies' strength 18% → 16% (the Stoker did not gain).
- **With nothing moving in a fight** (the same content, measured once afterwards, 150 runs a class): Stoker 13%, Keeper 25%, Skirmisher 21%, Weaver 14%. Taking adjustments away costs the automated party 13 to 20 points, so every class is now below the decided 30% to 40%. Not tuned for, since the rounds are about to change again (each side's spark on its own timer).

### The party's health at rests and events (built 2026-12-12)

The designer (2026-12-12): "You need to be able to see your health at rest sites." **Decided.** Until then a rest, like every event, showed the party's health only as the small "106 / 200" pill in the status line at the top right, beside the coins: on a phone above the event's text, and on a wide screen across the window from the choices; for the moment the screen changed, the map still lay over it; and the choices ("Heal 60.", "+20 max health.") did not refer to it. How it is now is **proposed**: on every event, a rest included, the party's health is a bar made like the party's in a fight (the heart, a green bar, "106 / 200" in it), on a white card between the event's text and its choices, and after a choice between the text and what came of it, so a rest's heal shows at once. The status line leaves out its health pill on those screens, as it does in a fight, so the health is shown once. The map, the shops and the reward still show it in the status line, and a fight in its bar. The browser walk checks that the event shows the party's health in the window, by its choices, with what the run has, and waits for a screen's moving transition to finish before each screenshot.

### Separate spark timers (built 2026-12-12)

**Decided** (the designer's words, 2026-12-12):
- 22:52: "I want the rounds to happen automatically and pieces cant be moved during combat ever" (the second half was built first: see "Nothing moves in a fight").
- 22:53: "As soon as the last spark ends, start it again until the combat ends. Your spark and your opponents trigger on separate timers".
- How long effects last, with no rounds: "Block lasts until combat ends. Other effects last a fixed number of sparks. For example, burn ticks every time the opponents spark restarts and then loses half its stacks".
- When the enemy's board changes: "Never during a fight" (it lays out its board once; the party reads it before the fight and it stays).
- Fatigue: "After a set time: after about 30 seconds of fight at normal speed, both sides start losing a growing share of their health every few seconds."

Everything below, how it is built and every number, is **proposed**.

**The rules** (`playFight` in `src/rules/fight.ts`).
- A fight is one timeline in beats. Each side's spark sets off at beat 0 and runs its path as before (it spreads from the socket, splits at once, and a piece fires as it is reached). As soon as the last of its branches has crossed its last piece, that side's spark starts again from its entries. Nothing on either board changes in a fight, so a side's spark always takes as long (`sparkLength`): a side with a shorter path fires more often.
- A spark takes at least 6 beats (`rules.fight.leastBeats`; 4 was tried first, see the tuning), so a side with little or nothing on its path does not start again at once.
- The rules play the whole fight at once, as the fight starts: `beginFight` (the action) gives the run with the fight as it ended and every event, with its time and its side's spark number. The fight keeps the health each side began with (`Fight.start`), so it can be played again from its start (`fightAtStart`), which gives the same result on any device (a whole-run test checks it after every fight). A fight with no fatigue that has not ended by beat 2000 is lost by the party (`mostBeats`; only the tests' fights have no fatigue).
- At one moment: sparks that start again first (the party's, then the enemy's), then pieces (the party's first, and on one board in the order of the path), then fatigue (the enemy's first).
- **Block lasts the whole fight** (decided): it piles up and only hits use it.
- **What a side holds for a while** lasts until that side's spark has started again once (`rules.fight.lasts`, 1 and 1) *(changed 2026-12-13 by the designer's answer: 2 and 2, see "Speed, burn, how long effects last and party size")*: what lands on a side (weaken, expose, a jam, a cut, a sever, a stagger) until its own spark starts again; what a side gives itself (thorns, a ward, an echo) the same, by its own sparks. A ward, an echo or a stagger not used up by then is gone.
- **Burn** (decided: "ticks every time the opponents spark restarts and then loses half its stacks"): stacks on a side. Each time that side's spark starts again it takes damage equal to its stacks, which then halve, rounded down; a side's first spark has nothing to tick. Burn is not a hit: block does not stop it (proposed, since block now piles up all fight; until now block stopped burn) *(changed 2026-12-13, decided: block stops burn)*, and thorns, wards, weaken and expose do not touch it. Ignite adds stacks as before.
- **What was "this round" is now "this spark"** for a side's own bookkeeping: Charge, each socket firing once, the record that path-reading payoffs read, Ignite, Prime and Barb, and the guards that stop a smash (a block or ward piece that has fired in its side's current spark). `grow` ("+N per round") is "+N per spark" of its side.
- **Countdowns** count their own side's sparks: a countdown of 2 waits two sparks and fires in the third, then starts again; one that is due and does not fire (jammed, staggered) stays due.
- **The enemy's board never changes in a fight** (decided): it is laid out once (`makeFoe`, its threats aimed at the party's board as it stands when the fight is met) and stays. The board changes between rounds (`changeFoe`, the threat's move, the white ring on new or moved pieces) are gone, with `foe.changesPerRound` and `foe.movePercent`. The threat marks on the party's board stand for the whole fight.
- **Fatigue by time** (decided): from beat 62 of an ordinary fight (30 seconds at the normal speed of 480 ms a beat), 104 of an elite fight (50 s) and 125 of a boss's (60 s), and every 6 beats (about 3 s) after: 4% of each side's full health the first time and 2 points more each time after (`fatigue` in `content/run.json`). Not a hit, the enemy first, as before.
- **Lasting is retired** (it was "half carries into the next round"): block lasts anyway and burn wears off by halving. The keyword, the flag and `Fight.carry` are gone; the pieces that had it were retuned (below).
- **No rounds:** `fightRound`, `playRound`, `clash`, the `round` action and `Fight.round` are gone; `Fight.sparks` says how many sparks each side started, `Fight.beats` when it ended and `Fight.tired` how many times fatigue came. The run's version went from 13 to 14.
- **Enemy health for a bigger party** (`enemyHealthExtraPlayerPercent`, which replaces `enemyHealthPerExtraPlayerPercent`): an enemy has its one-player health, and 35% of that again for every player beyond the first (it had as many times its one-player health as there were players). A bigger party's path is longer, so it fires less often, and parties won 20% to 35% of runs with the old numbers.

**The screens.**
- The arranging screen's button is "Fight". Once pressed, the fight plays to its end with no button between its sparks: both sparks loop on the stage, each on its own timer. Speed (1×, 2× and 4×; the setting has "Fastest") can be changed while it plays: the show goes on from where it was. Skip goes to the end. Then the ending and the result's dialog, as before.
- The director makes the cues of the whole fight at once (a fight ends, by fatigue at the latest, so they are a few thousand plain objects at most) and the player starts them by index, so a long fight costs no more a frame. Hit-stops: at most 3 in each of the party's sparks. Pieces punch from softly again at each new spark.
- The tallies by the bars count the whole fight, burn included (fatigue not). "You dealt X, took Y." is in the result's dialog (and its panel once closed) and the last line of the Combat log.
- The Combat log is the whole fight, newest first, under a heading for each of the party's sparks ("Your spark 3"), with the enemy's events in between in time order. It is made from the fight itself (played again from its start), so it is there after a reload and for a guest who joins after the fight.
- The Fatigue chip shows beside "Its board" from the moment fatigue first comes, while the fight plays.
- The enemy card's one line is "It keeps this board all fight." (was "Its board changes every round.").
- The result reads "Shearwing fell in your spark 3, with the party on 191 of 200 health." or "Shearwing won in its spark 7." (was "in round N").
- Online: the host plays the fight and sends it with its events; guests watch; nothing waits on every player between "Fight" and the result.
- A reload while a fight plays goes straight to its result (the run is kept as the fight ended); the browser walk checks it.

**Words changed.**
- Weaken: "This round, the opponent deals N% less damage" → "The opponent deals N% less damage until its spark starts again". Expose: "This round, the opponent takes +N% damage" → "The opponent takes +N% damage until its spark starts again". Thorns: "This round, the opponent takes N damage each time it hits you" → "The opponent takes N damage each time it hits you, until your spark starts again". Ward: "Ignore the next hit this round" → "Ignore the next hit, until your spark starts again".
- Jam, cut, sever: "This round, the opponent's pieces in the same columns …" → "The opponent's pieces in the same columns …, until its spark starts again". Clear: "Clear the opponent's effects from your board this round" → "Clear the opponent's jams and cuts from your board".
- Burn: "This round, the opponent takes N damage whenever one of its pieces fires" → "Burn N", with a **Burn** chip: "Each time the opponent's spark starts again, it takes damage equal to its Burn, which then halves." In the log: "N burn on the opponent", and "You take N damage from burn." / "It takes N damage from burn." as a side's spark starts again.
- Payoffs: "… before it this round" → "… before it in this spark". Grow: "+N per round" → "+N per spark". Countdown: "Fires this round." / "Fires in 2 rounds." → "Fires in every third spark." (and "every second", "every 5th").
- Fatigue chip: "Both sides lose health at the end of each round, more each round." → "Both sides lose health every few seconds, more each time." The Lasting chip is gone.
- The tally's tooltip: "Dealt this round: N" → "Dealt in this fight: N". Settings: "How fast a round plays back." → "How fast a fight plays back.", with Normal, Fast and Fastest.
- When the words say "until its spark starts again", the rule's number is 1; with another number they say "until its spark has started again twice" (`untilText`). *(Changed 2026-12-13: with 2, the words say "through its next spark"; see below.)*

**The automated party** scores a board by playing the first 48 beats (about 23 s) of the fight against the enemy's opening board (`LOOK_AHEAD` in `scripts/bot.ts`), and drafts by the same score; the enemy's countdown threats land within that stretch, so the old "every countdown due" trick is gone.

**Tuning** (content and the proposed rule numbers only; the automated party alone, pieces free to move, seeds 2000 onwards).
- Straight after the rules changed, with the old content: Stoker 85%, Keeper 85%, Skirmisher 55%, Weaver 50%, Stoker and Keeper 60% (20 runs each); ordinary fights 8 to 10 s at normal speed.
- **Block**: every block amount ×0.6 (Lasting block ×0.9), and a point of block counts 5/3 in `pieceStrength` (was 1), so every piece's strength stayed where it was and the strength rules still hold. Block per-amounts of payoffs ×0.6. Generated rare pieces get 3/5 of their block share.
- **Burn**: every burn ×2 (Lasting burn ×3), counted as 2 a point in `pieceStrength` (was 4): about twice its stacks in all. Lasting thorns ×1.5 (Plating, Thorn Mantle).
- **Bash** (with block piling up all fight it grew without end: 1,280 damage a Keeper fight): Ram 80% → 25%, Battering Ram 40% → 13%, Citadel 40% → 13%; a point of percent counts 8/5 in `pieceStrength` (was 1/2).
- **Ignite**: Tinder 40 → 25, Firestarter 25 → 15, Flashpoint 50 → 30 (burn did most of a Stoker's damage).
- **Keeper Barb**: Barbed Wire 40% → 30%, Palisade 25% → 18%.
- **Skirmisher**: plain damage ×1.25 (Cyclone 60 → 72, Crossroads 120 → 139 and Thunderhead 45 → 46, held there by the strength rules), path-reading damage ×1.5 (Flurry 8 ×3 +4 → 12 ×3 +6, Coup de Grace 45 +6 → 68 +9, Crescendo 35 +10 → 52 +15, Thousand Cuts 12 ×4 +4 → 18 ×4 +6, Duelist 40 → 60, Lunge 8 ×2 → 12 ×2).
- **Weaver**: path-reading damage and block ×1.6 after the block cut (Spindle 45 +40 → 73 +65; Bobbin and Loom back about where they were).
- **Enemies** (`content/run.json`): health ordinary 25% → 45% (+6% → +10% a stop), elite 35% → 60% (+6% → +10%), boss 75% → 120%; strength ordinary 18% → 20%, elite 17% → 21%, boss 28% → 33%.
- The shortest spark 4 → 6 beats: small enemy boards (2 to 4 pieces) fired more often than a party's, and the Skirmisher, with little block, won 13%; at 6 it won 30%.

**Measured after tuning** (50 runs a class alone, the same seeds):

| Party | Runs won | Ordinary fights, median | Elite | Boss | Sparks a fight (party / enemy), ordinary | Fatigue dealt the last blow (ordinary / elite / boss) |
| --- | --- | --- | --- | --- | --- | --- |
| Stoker | 32% | 11.5 s | 20.2 s | 23.0 s | 4.5 / 5.2 | 2% / 8% / 3% |
| Keeper | 40% | 19.7 s | 29.8 s | 35.5 s | 6.7 / 8.2 | 12% / 9% / 7% |
| Skirmisher | 28% | 12.5 s | 19.2 s | 24.5 s | 4.8 / 5.5 | 5% / 2% / 5% |
| Weaver | 34% | 14.4 s | 20.6 s | 26.9 s | 5.0 / 5.9 | 5% / 4% / 7% |
| Stoker and Keeper | 36% | 14.4 s | 22.1 s | 27.4 s | 4.4 / 5.4 | 3% / 2% / 4% |

Skirmisher and Weaver 33%, Keeper and Weaver 37% (30 runs, just before the last Keeper and Weaver change); one of each class 25% (12 runs). Lone runs died on every floor; no floor is a wall.

**Path length** (every fight of 20 runs of each class alone; the party's spark length in beats):

| Party's spark | Fights | Pieces reached | Won | Dealt a second | Taken a second |
| --- | --- | --- | --- | --- | --- |
| 6 (the least) | 299 | 4.0 | 90% | 107 | 3.1 |
| 7 to 9 | 347 | 6.1 | 97% | 142 | 2.2 |
| 10 to 12 | 87 | 7.9 | 95% | 154 | 1.9 |
| 13 to 16 | 19 | 9.8 | 89% | 144 | 2.7 |

The enemy's spark averages 6.3 beats. Damage a second rises with a longer path up to about 12 beats and then flattens: a longer path brings more Charge and more pieces but fires less often. (Longer paths are also later in a run, against stronger enemies, so this is not a clean experiment.) The strength rules (more inputs stronger, more outputs weaker, no output strongest, complex shapes stronger) still hold in the content tests, but a piece's size now costs time as well as giving it bigger numbers: a big piece slows its branch by a beat a cell. **For the designer:** whether the strength rules should price in what a piece's cells cost in speed, and whether a no-tab piece (which ends its branch) is now worth more or less than the rules say.

**Which decisions matter** (`npm run sim:choices`, 30 runs, one Stoker):

| Variant | Runs won | Change | Noise (2 SE) | Bosses beaten a run | Change | Noise (2 SE) | Health lost a fight | Verdict |
|---|---|---|---|---|---|---|---|---|
| normal | 12 of 30 (40%) | | | 1.87 | | | 37.9 | |
| careless start | 13 of 30 (43%) | +3 pts | ±25 pts | 1.83 | -0.03 | ±0.61 | 39.8 | empty (within noise) |
| careless shop | 11 of 30 (37%) | -3 pts | ±25 pts | 1.77 | -0.10 | ±0.60 | 36.4 | empty (within noise) |
| careless rewards | 9 of 30 (30%) | -10 pts | ±24 pts | 1.53 | -0.33 | ±0.59 | 40.0 | empty (within noise) |
| careless path | 15 of 30 (50%) | +10 pts | ±26 pts | 1.93 | +0.07 | ±0.61 | 38.0 | empty (within noise) |
| careless arrange | 0 of 30 (0%) | -40 pts | ±18 pts | 0.17 | -1.70 | ±0.45 | 68.9 | matters |
| careless events | 13 of 30 (43%) | +3 pts | ±25 pts | 1.93 | +0.07 | ±0.59 | 38.0 | empty (within noise) |

(Measured just before the last Keeper Barb and Weaver change, which do not touch a lone Stoker's pieces.)

**Not met or not known.** The Keeper's fights are the longest (median 20 s) and fatigue deals the last blow in 12% of its ordinary fights: its block piles up and few enemies get through it, so it wins slowly. The Skirmisher and the Weaver are at the low end of 30% to 40%, and the noise is about ±13 points at 50 runs. Whether one spark of a jam, a weaken or a stagger is long enough to matter now that the two sides' sparks drift apart (`lasts` is a number in the rules), and whether burn that ignores block is right, are open.

### Speed, burn, how long effects last and party size (built 2026-12-13)

**Decided** (the designer's answers to the open questions of "Separate spark timers", 2026-12-13, the chosen options' words):
1. Speed and strength: "Big pieces hit harder: price speed in: a 3–4 cell piece gets bigger numbers to make up for slowing the spark, so big and small pieces stay worth taking." The older strength rules stay as they are.
2. Burn and block: "Block stops burn: burn is used up against block like any hit; stacked block also shuts burn out."
3. How long effects last: "Two sparks: they last through the target's next whole spark, so they always catch something." So `rules.fight.lasts.landed` is 2.
4. Party size: "Tune to a win rate: keep the 35% as a starting point and tune it so parties win a little more often than a lone player (about 40–50%)."
(Not asked: the 6-beat least spark stays as proposed.)

Everything below, how it is built and every number, is **proposed**.

**Speed in the strength rules** (`pieceStrength` in `src/rules/strength.ts`).
- A piece's **beats** (`beatsOf`) are the most beats the spark can take to cross it: the longest spread from any of its cells to its farthest cell (1 for one cell, 2 for two, 3 for a straight three or an L, 3 for a square of four, 4 for a straight four).
- Its amounts are worth 25% less for every beat after the first (`SPEED_PERCENT`, `speedPercent`: 100%, 125%, 150%, 175%): `pieceStrength` divides the amounts by that. So a straight four needs 175% of a one-cell piece's numbers, per cell, to be as strong. Only amounts are priced this way (damage, block, thorns, strip, backlash, burn, steal, ignite, heal: `SPED`); counts and percents (ward, echo, stagger, jam, cut, sever, weaken, expose, bash, barb, prime) and a smash are not, since a slower spark does not make a ward stop fewer hits.
- Why 25%: a cell costs its branch a beat of every spark, and a party's spark is 6 to 12 beats, so a cell is roughly a tenth of a spark; but a big piece also takes one socket and one place on the path where two small ones take two, so it costs less than a tenth per cell. 25% a beat (about 8% to 12% a cell) is between. Tried: 0, 20, 40 and 80 (below).
- Every written piece's amounts (and its `grow`, `near` and `per` amounts) were multiplied by its speed percent, so its strength stayed where it was and the older strength rules still hold; enemies' own pieces too. Heavy pieces (the big hit) and generated rare pieces were not; rare pieces now get their amounts raised the same way as they are made (`generate.ts`). Ram's bash was cut to 49% so that Seawall stays stronger than it (the strength test).
- Content tests: the beats of shapes, that speed prices amounts and not counts, and that a plain damage piece of 3 or more beats has about its speed percent more damage for its strength.

**Burn and block** (`playFight`): as a side's spark starts again its burn is a hit on its block: block takes what it can and is used up by it, the rest is damage, then the burn halves. It is still not a hit for wards, weaken, expose or thorns. The spark event says how much burn ticked (`burn`) and how much got through (`burnTaken`); the tally counts what got through.

**How long effects last** (`rules.fight.lasts` in `content/rules.json`): `landed` 2, by the decision; `own` (thorns, wards, echoes) also 2, by the same reasoning: with 1, a ward or thorns given late in a spark lasted only to the end of that spark and often caught nothing, so a side's own effects also last through its next whole spark. The tests' rules keep 1 and 1, and a test checks 2.

**Words changed.**
- `untilText`: 1 "until its spark starts again" (kept), 2 "through its next spark", N "through its next N−1 sparks". So: Weaken "The opponent deals N% less damage through its next spark"; Expose "The opponent takes +N% damage through its next spark"; Thorns "The opponent takes N damage each time it hits you, through your next spark"; Ward "Ignore the next hit, through your next spark"; jam, cut, sever "…, through its next spark".
- The Burn chip: "Each time the opponent's spark starts again, it takes damage equal to its Burn, which then halves. Block stops it."
- The log, as a side's spark starts again: "It takes N damage from burn." as before when nothing is stopped; "Its block stops N burn." when all is; "It takes N damage from burn; block stops M." when some is (and "Your …" for the party).

**Party size** (`content/rules.json`): an enemy has its one-player health and 30% of it again for every player beyond the first (`enemyHealthExtraPlayerPercent`, 35 → 30), and its pieces are 16 points stronger for every player beyond the first (`foe.strengthPerExtraPlayerPercent`, 0 → 16): a party's longer path fires less often, but four players' pieces piled up enough damage that health alone could not hold them to 40–50%. *(Changed 2026-12-13: 22% and 12 points; see "Enemies eased for parties".)*

**Uptake of big pieces** (the automated party alone, every reward and shop offer; taken = share of offers of that size taken; on the board = share of owned pieces of that size on the board at the end of each fight):

| Size | Taken, before | On the board, before | Taken, after | On the board, after |
| --- | --- | --- | --- | --- |
| 1 cell | 39% | 53% | 36% | 52% |
| 2 cells | 46% | 43% | 47% | 45% |
| 3 cells | 26% | 44% | 26% | 47% |
| 4 cells | 14% | 52% | 14% | 53% |
| 5 or more | 22% | 56% | 24% | 57% |

(Before: 40 runs on the content of "Separate spark timers"; after: 100 runs on the final content, all four classes.) The automated party drafts by playing 48 beats with the piece on its board, and there a big piece's slower spark outweighs its bigger numbers: at 0%, 20%, 40% and 80% a beat, 4-cell pieces were taken 14%, 14%, 17% and 19% of the times offered. So the uptake numbers barely move with the pricing; once on the board, big pieces stay there about as often as small ones. Whether people take them more is for playtests.

**Tuning** (content and the numbers above only; seeds 2000 onwards).
- Enemies (`tiers` in `content/run.json`): health ordinary 45% → 75% (+10% → +16% a stop), elite 60% → 100% (+10% → +16%), boss 120% → 135%; strength ordinary 20% → 17%, elite 21% → 18%, boss 33% → 25%. Fights had got shorter and enemies hit harder with effects lasting two sparks and burn stopped by block; longer fights with softer hits put the decisions back in arranging.
- Keeper: Barbed Wire's barb 30% → 80%, Palisade's 18% → 50% (block stops burn and lasts all fight, so a Keeper's damage came mostly from barbs); Ram's bash 25% → 49%, Battering Ram's 13% → 25%, Citadel's 13% → 25%; Keeper's path-reading damage ×1.6.
- Skirmisher: path-reading damage ×1.8. Stoker: path-reading damage and Ignite ×1.3 (block now eats burn). Weaver: path-reading damage and block ×0.75 (it was over).

**Measured after tuning** (100 runs a class alone):

| Party | Runs won | Ordinary fights, median | Elite | Boss | Fatigue came / dealt the last blow (ordinary · elite · boss) |
| --- | --- | --- | --- | --- | --- |
| Stoker | 31% | 10.1 s | 15.4 s | 22.1 s | 5/3 · 6/4 · 12/9 % |
| Keeper | 44% | 14.9 s | 21.6 s | 27.8 s | 12/6 · 7/5 · 12/9 % |
| Skirmisher | 34% | 9.1 s | 13.4 s | 17.3 s | 6/4 · 7/7 · 9/8 % |
| Weaver | 39% | 15.4 s | 24.0 s | 28.3 s | 15/10 · 12/6 · 14/11 % |

Parties (40 runs each): four players (one of each class) 45%, Keeper and Weaver 53%, Stoker and Keeper 38%, Skirmisher and Weaver 35%. With 8 points of strength a player instead of 16 (60 runs): Stoker and Keeper 40%, Skirmisher and Weaver 48%, Keeper and Weaver 58%, four players 63% (30 runs).

**Which decisions matter** (`npm run sim:choices`, 30 runs, one Stoker):

| Variant | Runs won | Change | Noise (2 SE) | Bosses beaten a run | Change | Noise (2 SE) | Health lost a fight | Verdict |
|---|---|---|---|---|---|---|---|---|
| normal | 12 of 30 (40%) | | | 1.57 | | | 37.7 | |
| careless start | 12 of 30 (40%) | +0 pts | ±25 pts | 1.53 | -0.03 | ±0.68 | 39.4 | empty (within noise) |
| careless shop | 10 of 30 (33%) | -7 pts | ±25 pts | 1.37 | -0.20 | ±0.68 | 38.9 | empty (within noise) |
| careless rewards | 7 of 30 (23%) | -17 pts | ±24 pts | 0.97 | -0.60 | ±0.67 | 38.5 | empty (within noise) |
| careless path | 11 of 30 (37%) | -3 pts | ±25 pts | 1.57 | +0.00 | ±0.67 | 35.4 | empty (within noise) |
| careless arrange | 0 of 30 (0%) | -40 pts | ±18 pts | 0.07 | -1.50 | ±0.49 | 70.4 | matters |
| careless events | 11 of 30 (37%) | -3 pts | ±25 pts | 1.53 | -0.03 | ±0.67 | 36.0 | empty (within noise) |

**Not met or not known.** Ordinary fights are 9 to 15 s at the median, under the 15 to 25 s aimed for, for the Stoker and the Skirmisher most (their boards are fast and hit hard; longer would mean still more enemy health, and lone runs already sit at 31% and 34%). Fatigue deals the last blow in under 10% of each class's fights overall, but in 10% of the Weaver's ordinary fights and 8% to 11% of the bosses. The Keeper (44%) is a little over 30–40% and its fights are no longer the longest; the Stoker is at the bottom edge. Parties of two vary by class pair, 35% to 53%, around the 40–50% aimed for; the noise is about ±15 points at 40 runs. Careless rewards cost 17 points, inside the noise at 30 runs.

### Block as a blue bar on the health bar (built 2026-12-13)

The designer (2026-12-13, 00:37): "Display block as a blue bar over top of the health bar". **Decided.** Until then each side's block was a counter chip (a shield and a number) on the line with its name, beside its health bar; since block lasts the whole fight it can pile up, and the chip did not show how much it is against the side's health. How it looks is **proposed**:
- **A blue bar riding on the top edge of the health bar**, both sides, before and in a fight, on a phone's one-screen fight and on a wide screen. It is the blue of a block piece, with the dark outline, and its bottom edge lies over the health bar's top edge, so the health stays whole and readable under it however much block piles up (laid over the health itself, block of more than the side's health would hide the health).
- **Its length is the block's share of the side's full health**, at most the whole bar, starting from the end the health fills from (the left; on a phone the enemy's from the right, as its health). It is never shorter than its number.
- **The number** sits in it at the bar's outer end, after a shield, dark on blue (8.5 to 1). With no block there is no blue bar and no number; the room above the health bar stays, so nothing moves when block comes.
- **It moves as the health bar does**: it grows and shrinks over 0.3 seconds, and swells a little as block is gained. Block flying from a piece lands at the bar's far end. Under less motion it changes at once and does not swell.
- The chip is gone. The bar keeps the counter's names (`party-block`, `enemy-block`) and the stage's `setBlock`.

### Rainbow connectors (built 2026-12-13)

The designer's decision is under "The board" ("Wildcard connectors…", "About 1 in 6…"). Everything below, how it is built, its look and every number, is **proposed**.

**The rule.** A fourth kind of connector, `rainbow`, shown to players as "Rainbow". A rainbow tab links with a socket of any colour, a rainbow socket takes a tab of any colour, and rainbow links with rainbow (`linksWith` in `types.ts`). Nothing else about what a tab may face changes: the edge, a flat side or an empty cell are fine; a tab facing a tab is refused (a rainbow one too); a tab facing a socket it cannot link with is refused, which never happens with a rainbow one on either side. The board's entry already took any socket. The exact search for a starting shelf (`canLinkAll`), the enemy's placing (`openSlots`, `attach`, `attachCopy`) and the automated party (`scripts/bot.ts`, `scripts/play.ts`) follow the same rule.

**How often** (`rules.connectors.rainbow` in `content/rules.json`: `percent` 15, `twoSocketsPercent` 50). After a copy's connectors are placed and before their colours are drawn (`drawRainbows` in `copies.ts`): on a piece with exactly two sockets, one of the two, either as likely, is rainbow half the time, never both; every other connector (a lone socket, every tab) is rainbow 15% of the time, each on its own. The rest are coloured by the leanings as before. The same rates on an enemy's copies (the socket at the open place takes the colour of the tab it hangs from unless it rolled rainbow, or the tab is rainbow) and on rare pieces (drawn last, so the rest of a rare piece is as it was). Measured on what the automated party was offered (every reward and shop, 400 lone runs): 16.5% to 17.5% of connectors rainbow (about 1 in 6), 31% to 36% of pieces with one, and 49% to 52% of pieces with two sockets with a rainbow socket, where a piece with one socket has it rainbow 15% of the time. The rates are a little over 15% because many offered pieces have two sockets.

**Strength.** A rainbow connector does not change a piece's strength or price: it is rolled per copy, like where the connectors sit, and only helps placing. The strength rules count sockets and tabs, not their colours.

**On the screen.** A rainbow tab is a gem-shaped knob (widest halfway out, with a flat tip: unlike the pointed red, round blue and square green, as a second cue for colour blindness), filled with the three connector colours side by side across it, with the dark edge; a rainbow socket's band is the same three colours. They are SVG gradients kept once in the page, so they show the same on both boards, the cards, the shelf, the spare pieces, the sell tiles and the small pictures, and under the white rim of a link and its flicker. Its chip reads "Rainbow tab" (striped in the three chip colours, dark text: 5:1 or better on each) or "Rainbow socket" (white, outlined in the three), with a gem mark where the others have ▲ ● ■, and like a keyword it says "Links with any colour." when hovered or tapped. A spark that comes in by a rainbow tab glows in the colour of the socket it went into, and white when both were rainbow. Nothing else explains it.

**Measured** (the automated party; the same seeds as `npm run sim:run`, 2000 onwards; "before" is main before this change). *Fits and links*: a piece offered after a fight or in a shop can be put down on the party's board as it stands, moving nothing, so that the spark reaches it. *A socket links*: one of its sockets links with an open tab on the path (colour only). *Reached*: pieces the spark reaches as a fight begins, of those owned.

| Party (runs) | Won, before | Won, after | Fits and links | A socket links | Reached |
|---|---|---|---|---|---|
| Stoker (100) | 31% | 28% | 8.0% → 8.6% | 17.0% → 18.5% | 45.9% → 49.8% |
| Keeper (100) | 44% | 47% | 10.5% → 11.3% | 22.2% → 26.1% | 47.5% → 49.4% |
| Skirmisher (100) | 34% | 37% | 10.4% → 13.9% | 22.0% → 25.1% | 47.9% → 50.6% |
| Weaver (100) | 39% | 40% | 15.2% → 16.4% | 32.7% → 37.7% | 49.7% → 52.6% |
| Keeper and Weaver (40) | 53% | 55% | 9.0% → 10.2% | 17.0% → 20.6% | 37.7% → 39.8% |
| Stoker and Keeper (40) | 38% | 45% | 4.9% → 5.2% | 10.5% → 10.0% | 35.9% → 36.9% |
| Skirmisher and Weaver (40) | 35% | 35% | 8.0% → 9.1% | 17.5% → 17.2% | 36.5% → 37.6% |
| Four players (40) | 45% | 35% | 6.6% → 6.2% | 14.7% → 13.9% | 32.1% → 33.1% |

With 300 runs each: Keeper 47% → 54%, Stoker 30% → 30%. A starting shelf's first roll can be started (`shelfStarts`) 83% of the time before and 93% after (400 shelves; Stoker 78% → 88%, Keeper 88% → 97%, Skirmisher 81% → 92%, Weaver 85% → 96%). Most offered pieces still cannot be added without moving anything (late boards are full or closed), so the gain shows more in how many pieces the spark reaches (about 2 to 4 points more) than in fits. Lone runs average 38% before and after, parties 42.5% before and after; the changes by class and pair are mostly inside the noise (about ±10 points at 100 runs, ±15 at 40), except that the Keeper gains (about 7 points at 300 runs).

**Not retuned.** The Keeper (54% at 300 runs; 47% before) and the Keeper and Weaver (55%) are over the aims (alone 30–40%, parties 40–50%), but the Stoker is at 30%, and the enemy tiers move every class together: tried on 200 runs each, enemies' health +8% left the Keeper at 54% and the Stoker at 30%; strength +2 points brought the Keeper to 50% and the Stoker to 28%. Bringing the Keeper to 40% that way would put the Stoker near 20%, so the tiers are as they were. The Keeper was already over before this change; trimming it is a class change, left for the designer. *(Done 2026-12-13: see "Keeper's pool weakened".)*

**Which decisions matter** (`npm run sim:choices`, 30 runs, one Stoker; 46 s):

| Variant | Runs won | Change | Noise (2 SE) | Bosses beaten a run | Change | Noise (2 SE) | Health lost a fight | Verdict |
|---|---|---|---|---|---|---|---|---|
| normal | 14 of 30 (47%) | | | 1.73 | | | 31.6 | |
| careless start | 16 of 30 (53%) | +7 pts | ±26 pts | 1.87 | +0.13 | ±0.69 | 38.5 | empty (within noise) |
| careless shop | 13 of 30 (43%) | -3 pts | ±26 pts | 1.67 | -0.07 | ±0.67 | 32.9 | empty (within noise) |
| careless rewards | 11 of 30 (37%) | -10 pts | ±25 pts | 1.47 | -0.27 | ±0.67 | 39.8 | empty (within noise) |
| careless path | 12 of 30 (40%) | -7 pts | ±26 pts | 1.67 | -0.07 | ±0.66 | 33.5 | empty (within noise) |
| careless arrange | 0 of 30 (0%) | -47 pts | ±18 pts | 0.13 | -1.60 | ±0.49 | 65.5 | matters |
| careless events | 16 of 30 (53%) | +7 pts | ±26 pts | 1.80 | +0.07 | ±0.68 | 31.7 | empty (within noise) |

As before, arranging is the one decision that matters for the automated party.

### Keeper's pool weakened (2026-12-13)

**Decided.** Told that a lone Keeper won about 54% with the rainbow connectors (Stoker 28%, Skirmisher 37%, Weaver 40%; the aim is about 30–40% alone) and asked how to fix it, the designer chose "Weaken Keeper's pool": lower the amounts on a few Keeper pieces until a lone Keeper wins about 40%. Which pieces and every amount below are **proposed**. Content only (`content/pieces.json`); no generic piece and no other class's piece changed, and nothing in the code.

**What changed** (all five read the spark's path, so the strength tests leave them out):

| Piece | Before | After |
|---|---|---|
| Palisade (the signature) | Barb 50%, block 19 | Barb 20%, block 6 |
| Barbed Wire | Barb 80%, block 6 | Barb 40%, block 6 |
| Breastwork | Block 6, +6 per block piece touching it | Block 3, +3 per block piece touching it |
| Counterweight | 61 damage, +40 per block | 37 damage, +24 per block |
| Siege Tower | 168 damage, +83 per block | 100 damage, +50 per block |

Palisade stays a two-tab barb set-up with a little block, as it was; its barb is near the 18% it had before "Speed, burn, how long effects last and party size" raised it to 50%, and Barbed Wire's near the 30% it had then.

**How the pieces were picked** (300 to 600 runs alone each, seeds 2000 onwards).
- Halving every amount of one Keeper piece at a time, the only one that moved a lone Keeper by more than the noise was Palisade (54% → 47%): it is always on the starting shelf and on the path in about 85% of runs. Each other piece moved it 0 to 3 points: the automated party takes another piece in its place.
- Halving the block of every Keeper piece brought it to 37%; halving every damage, bash and barb amount, to 46%. So most of the Keeper's strength is its plain block pieces (Bulwark, Bastion, Last Stand, Stockade, Seawall, Tidal Wall), but the strength tests leave them almost no room: each must stay stronger than another class's piece of its size (Bulwark 186 against the Stoker's Meltdown 185, Bastion 142 against Crossroads 138, and so on). Cutting every plain piece that had room (Ram, Mooring, Battering Ram, Citadel) with the path-reading pieces' block moved it only to 45%.
- So the cuts are on the pieces that read the path, which are free of those tests: the barbs that turn block into damage, and the payoffs that count block. Palisade's block made the most difference among them: with block 10 instead of 6 and everything else as above, 48% instead of 40% (600 runs). Ram, Mooring and Watchtower cuts on top made no measurable difference and were left out.

**Measured** (the automated party, pieces free to move, seeds 2000 onwards):

| Party (runs) | Won, before | Won, after | Bosses beaten (1st · 2nd · 3rd), before | After | Boss fights, median, before → after | Fatigue dealt the last blow (ordinary · elite · boss), before → after |
|---|---|---|---|---|---|---|
| Keeper (300) | 54% | 40% | 216 · 183 · 163 | 184 · 139 · 121 | 27.4 s → 32.2 s | 6 · 5 · 10% → 10 · 14 · 15% |
| Keeper (600) | 55% | 40% | | | | |
| Keeper and Weaver (150) | 55% | 37% | 126 · 103 · 83 | 106 · 82 · 55 | 27.4 s → 33.1 s | 5 · 7 · 5% → 7 · 8 · 7% |
| Stoker and Keeper (150) | 37% | 29% | 118 · 77 · 56 | 111 · 73 · 44 | 25.4 s → 25.9 s | 4 · 5 · 4% → 5 · 3 · 6% |

The other classes alone were not measured again: none of their pieces changed (Stoker 28%, Skirmisher 37%, Weaver 40% before, as given with the question).

**Which decisions matter** (`npm run sim:choices -- 100 1 keeper`, 100 runs, one Keeper; 109 s):

| Variant | Runs won | Change | Noise (2 SE) | Bosses beaten a run | Change | Noise (2 SE) | Health lost a fight | Verdict |
|---|---|---|---|---|---|---|---|---|
| normal | 35 of 100 (35%) | | | 1.40 | | | 31.3 | |
| careless start | 34 of 100 (34%) | -1 pts | ±13 pts | 1.33 | -0.07 | ±0.37 | 32.5 | empty (within noise) |
| careless shop | 38 of 100 (38%) | +3 pts | ±14 pts | 1.48 | +0.08 | ±0.37 | 29.8 | empty (within noise) |
| careless rewards | 38 of 100 (38%) | +3 pts | ±14 pts | 1.42 | +0.02 | ±0.38 | 29.8 | empty (within noise) |
| careless path | 46 of 100 (46%) | +11 pts | ±14 pts | 1.69 | +0.29 | ±0.38 | 28.3 | empty (within noise) |
| careless arrange | 1 of 100 (1%) | -34 pts | ±10 pts | 0.10 | -1.30 | ±0.27 | 75.8 | matters |
| careless events | 46 of 100 (46%) | +11 pts | ±14 pts | 1.68 | +0.28 | ±0.38 | 28.9 | empty (within noise) |

**Not met or not known.** A lone Keeper is at the top of 30–40%. Both parties with a Keeper are now under the 40–50% aimed for parties (Keeper and Weaver 37%, Stoker and Keeper 29%, ±8 points at 150 runs): why a party loses more than a lone Keeper is not known (a barb or a payoff also counts the block of the other player's pieces, which may be part of it). *(Eased the same day, by the designer's answer: see "Enemies eased for parties".)* The Keeper's fights are longer, and fatigue now deals the last blow in 14% of its elite fights and 15% of its bosses (from 5% and 10%). Careless path and careless events each came out 11 points above normal, inside the noise (±14 points at 100 runs).

### Enemies eased for parties (2026-12-13)

**Decided.** The designer's answer "Ease enemies for parties" (under "Run"): parties with a Keeper had dropped under 40–50% once the Keeper's pool was weakened, and the fix is to lower what an enemy gains for every player beyond the first, not to change any class. Everything below, which knobs and every number, is **proposed**. Content only (`content/rules.json`); nothing in the code.

**What changed.** For every player beyond the first an enemy has 22% of its one-player health again (`enemyHealthExtraPlayerPercent`, 30 → 22) and its pieces are 12 points stronger (`foe.strengthPerExtraPlayerPercent`, 16 → 12). So against two players an enemy has 122% of its health (was 130%) at 112% of its strength (was 116%); against three, 144% at 124% (was 160% at 132%); against four, 166% at 136% (was 190% at 148%). A lone player meets the same enemies as before: both knobs are multiplied by the players beyond the first (checked: one Keeper, 100 runs, 35 of 100 with the old numbers and with the new).

**Measured** (the automated party, pieces free to move, the same seeds before and after, 2000 onwards; two players 200 runs a pair, three players 150 runs a trio, four players 200 runs; noise about ±7 points at 200 runs and ±8 at 150):

| Party | Before (30%, 16 points) | After (22%, 12 points) |
|---|---|---|
| Stoker and Keeper | 31% | 38% |
| Stoker and Skirmisher | 36% | 38% |
| Stoker and Weaver | 38% | 44% |
| Keeper and Skirmisher | 42% | 47% |
| Keeper and Weaver | 40% | 49% |
| Skirmisher and Weaver | 39% | 43% |
| **Two players, average** | **38%** | **43%** |
| Stoker, Keeper and Skirmisher | 37% | 36% |
| Keeper, Skirmisher and Weaver | 45% | 51% |
| Stoker, Skirmisher and Weaver | 35% | 53% |
| **Three players, average** | **39%** | **47%** |
| Four players (one of each class) | 41% | 50% |

Lone players for comparison (unchanged): Stoker 28%, Keeper 40%, Skirmisher 37%, Weaver 40%, about 36% on average.

**How the numbers were picked.** Screens of 100 runs a party (six pairs, the three trios above, four players), as averages for two / three / four players: 30% and 16 points (the old numbers, 200 and 150 runs) 38 / 39 / 41%; 20% and 16 points 39 / 45 / 44%; 30% and 10 points 38 / 45 / 44%; 18% and 10 points 44 / 57 / –; 14% and 8 points 45 / 61 / –; 10% and 6 points 49 / 63 / 67%; none at all (0 and 0) 52 / 71 / 92%. At full size, 20% and 12 points gave 43 / 51 / 49% (pairs 39% to 46%, trios 45%, 54%, 53%). Two findings:
- Health and strength did the same: what mattered was roughly how much tougher the enemy was overall (its health times its strength), whichever knob gave it.
- Both knobs grow with every player beyond the first, so easing them helps three players about twice as much as two, and four players more still. The aim of about 45% for two players and at most 50% for three and four cannot both be met with these two knobs: two players at 45% (about 14% and 8 points) puts three players near 60% (and four players were at 67% with 10% and 6 points). 22% and 12 points is the point where every party size is inside 40–50% (43%, 47%, 50%), with two players a little under the 45% asked for.

**Which decisions matter** (`npm run sim:choices -- 100 2 keeper,weaver`, 100 runs, a Keeper and a Weaver; 230 s):

| Variant | Runs won | Change | Noise (2 SE) | Bosses beaten a run | Change | Noise (2 SE) | Health lost a fight | Verdict |
|---|---|---|---|---|---|---|---|---|
| normal | 53 of 100 (53%) | | | 2.08 | | | 62.4 | |
| careless start | 52 of 100 (52%) | -1 pts | ±14 pts | 1.92 | -0.16 | ±0.34 | 66.3 | empty (within noise) |
| careless shop | 54 of 100 (54%) | +1 pts | ±14 pts | 2.13 | +0.05 | ±0.31 | 60.3 | empty (within noise) |
| careless rewards | 49 of 100 (49%) | -4 pts | ±14 pts | 1.93 | -0.15 | ±0.33 | 61.4 | empty (within noise) |
| careless path | 47 of 100 (47%) | -6 pts | ±14 pts | 1.89 | -0.19 | ±0.33 | 61.7 | empty (within noise) |
| careless arrange | 0 of 100 (0%) | -53 pts | ±10 pts | 0.14 | -1.94 | ±0.24 | 167.7 | matters |
| careless events | 45 of 100 (45%) | -8 pts | ±14 pts | 1.87 | -0.21 | ±0.33 | 59.4 | empty (within noise) |

As before, arranging is the one decision that matters for the automated party. (The normal party's 53% is the first 100 of the 200 seeds above, where it won 49%.)

**Not met or not known.** Two players average 43%, a little under the 45% aimed for, because three and four players would go over 50% with more easing (above). The pairs with a Stoker are lowest (38%, 38%, 44%), as the Stoker is alone (28%); Stoker and Keeper is still under 40%, and so is the trio of Stoker, Keeper and Skirmisher (36%), both within the noise of 40%. Lifting two players more than three and four would need a knob that does not grow with every player (for example a fixed easing for two players), which is a code change and was not asked for; `foe.piecesPerExtraPlayer` (2) was left as it is, as the designer named health and strength. *(The Stoker's parties were lifted the same day, by the designer's answer: see "Stoker's pool strengthened".)*

### Stoker's pool strengthened (2026-12-13)

**Decided.** The designer's answer "Strengthen Stoker's pool" (under "Run"): raise a few Stoker pieces until a lone Stoker wins about 35–40%, which should lift its parties too. Which pieces and every amount below are **proposed**. Content only (`content/pieces.json`); no generic piece, no other class's piece and nothing in the code changed.

**What changed** (all three read the spark's path, so the strength tests leave them out; each amount ×1.5):

| Piece | Before | After |
|---|---|---|
| Tinder (the signature) | Ignite 32 | Ignite 48 |
| Last Ember | Deal 130, ×2 while you are at half health or less, +65 per piece that hurt you before it | Deal 195, ×2 while you are at half health or less, +98 per piece that hurt you before it |
| Red Line | Gain 144 block, +72 per piece that hurt you before it | Gain 216 block, +108 per piece that hurt you before it |

None of the three is in any enemy's pool, so the enemies are as they were, and so are the other classes alone.

**How the pieces were picked** (300 runs alone each, seeds 2000 onwards; the Stoker alone won 91 of 300, 30%, before; noise about ±5 points).
- Every amount of one Stoker piece ×1.5 at a time (backlash, a cost, left as it was): Tinder 36% and Hearth 34% were the only ones above the noise's edge; Kiln 33%, every other piece 30% to 32%. As with the Keeper, the automated party takes another piece in its place. Every piece of the pool ×1.5 together gave 43%, the plain pieces alone 42%, the path-reading pieces alone 40%.
- Thirteen of the Stoker's 27 pieces are also in enemies' pools (Fork, Inferno, Zigzag, Hammerfall, Meteor, Embertrail, Wildfire, Meltdown, Maul, Pyre, Flare-up, Furnace, Kiln): raising one makes the enemies that put it down stronger against every class. Tinder with Hammerfall and Flare-up ×1.5 gave 37%, with Kiln ×1.5 38%, with all three ×1.3 38%, but those were left out for that reason. Hearth, the plain piece that moved most, has almost no room under the strength tests (77, and it must stay under the Keeper's Seawall, 80).
- So the raises are on path-reading pieces in no enemy's pool. With Tinder ×1.5: Tinder ×2 33%, ×2.5 35% (no better than ×1.5, inside the noise); the three Ignite pieces (Tinder, Firestarter, Flashpoint) ×1.5 36%, ×2 37%; every path-reading piece ×1.3 37%; Tinder ×1.5 and the rest ×1.3 36%; Tinder ×1.5 and the burn pieces (Firestarter, Flashpoint, Bonfire, Firestorm) ×1.5 38%; Tinder, Last Ember and Red Line ×1.5 39%, the fewest pieces for the most, and kept. Last Ember and Red Line are the Overheat payoffs: they are what a Stoker has for a long fight once it has been hurt, and Red Line is its biggest block.

**Measured** (the automated party, pieces free to move, the same seeds before and after, 2000 onwards; noise about ±5 points at 300 runs alone, ±4 at 600, ±7 at 200, ±8 at 150):

| Party (runs) | Won, before | Won, after | Bosses beaten (1st · 2nd · 3rd), before | After | Boss fights, median, before → after | Fatigue dealt the last blow in a boss fight, before → after |
|---|---|---|---|---|---|---|
| Stoker (300) | 30% | 39% | 172 · 114 · 91 | 184 · 140 · 116 | 22.1 s → 19.7 s | 10% → 8% |
| Stoker (600) | 33% | 38% | | | | |
| Stoker and Keeper (200) | 38% | 42% | 154 · 115 · 75 | 149 · 114 · 83 | 25.4 s → 25.0 s | 5% → 6% |
| Stoker and Skirmisher (200) | 38% | 41% | 147 · 103 · 75 | 158 · 109 · 82 | 19.2 s → 18.2 s | 4% → 4% |
| Stoker and Weaver (200) | 44% | 43% | 158 · 109 · 87 | 161 · 117 · 85 | 24.0 s → 22.6 s | 4% → 5% |
| Stoker, Keeper and Skirmisher (150) | 36% | 48% | 109 · 85 · 54 | 122 · 97 · 72 | 20.6 s → 19.2 s | 2% → 2% |

Lone players of the other classes were not measured again: none of their pieces changed and no enemy's did (Keeper about 40%, Skirmisher 37%, Weaver 40%, as given with the question).

**Which decisions matter** (`npm run sim:choices -- 100 1 stoker`, 100 runs, one Stoker; 104 s):

| Variant | Runs won | Change | Noise (2 SE) | Bosses beaten a run | Change | Noise (2 SE) | Health lost a fight | Verdict |
|---|---|---|---|---|---|---|---|---|
| normal | 38 of 100 (38%) | | | 1.47 | | | 36.4 | |
| careless start | 33 of 100 (33%) | -5 pts | ±14 pts | 1.26 | -0.21 | ±0.38 | 41.2 | empty (within noise) |
| careless shop | 34 of 100 (34%) | -4 pts | ±14 pts | 1.39 | -0.08 | ±0.37 | 37.2 | empty (within noise) |
| careless rewards | 24 of 100 (24%) | -14 pts | ±13 pts | 1.14 | -0.33 | ±0.36 | 42.3 | matters |
| careless path | 35 of 100 (35%) | -3 pts | ±14 pts | 1.34 | -0.13 | ±0.37 | 36.0 | empty (within noise) |
| careless arrange | 0 of 100 (0%) | -38 pts | ±10 pts | 0.09 | -1.38 | ±0.27 | 68.4 | matters |
| careless events | 33 of 100 (33%) | -5 pts | ±14 pts | 1.32 | -0.15 | ±0.37 | 35.4 | empty (within noise) |

Arranging matters, as before. Careless rewards came out just past the noise (-14 points against ±13), the first time a decision other than arranging has for the automated party; at 100 runs that is as likely to be chance as not.

**Not met or not known.** A lone Stoker is at 38–39%, inside the 35–40% asked for. Every Stoker party is now inside 40–50% (41% to 48%) and none is over 50%. Stoker and Weaver did not move (44% → 43%, inside the noise), and the trio's rise of 12 points is more than the pairs' 3 to 4, which is likely partly noise at 150 runs. Why the Ignite pieces stop helping past ×1.5 (Tinder ×2 and ×2.5 were no better) is not known: burn halves each time it ticks and block stops it, so more of it may mostly be wasted on block.

### How full a late board gets (measured 2026-12-06)
A search stood in for a four-player party late in a run: an 8 by 10 board, and about 14 pieces each including two rare ones, enough to cover the board 1.8 times over.
- **Placing pieces without a plan fills about 40% of the board.** The network runs out of free tabs: a plain piece uses one and offers one, and a dead end offers none.
- **Planning for it fills about 72% on average and up to 81%**, with about half the pieces left over. Planning means splitters early and dead ends last, taking the best of 40 tries per deal. At that point space is the limit, as the designer wants.
- **Letting tabs rest against flat edges and walls adds only about 5 points** (77% on average, 88% at best), so the strict jigsaw fit is not what keeps boards from filling.
- What this asks of the run: collections must outgrow the board, and players need a steady supply of pieces with two or more tabs, or the network closes up before the space does.

### Things the 2D version raises
- **Strong pieces and Charge multiply each other.** Eased on 2026-12-06 by the stepped Charge curve and the cap on rare pieces. The biggest single firing on a late board is still about 115 on average and can reach 200, so it is worth watching.
- **The jigsaw fit rules are strict.** A tab that cannot touch a flat edge or the board's edge makes packing harder, and fewer pieces end up connected. If arranging feels fiddly, the first thing to relax is letting a tab rest against a flat edge. *(Done 2026-12-12, decided: a tab may face the edge of the board or a flat side.)*
- **Reacting is harder than on a track.** Moving one piece in the middle of a path can disconnect everything after it. Two adjustments may be too few, or pieces may need a cheaper way to be nudged.
- **One entry point is a single point of failure.** A jam on the first piece removes Charge from the whole board.
- **Who owns what on a shared board.** The prototype lets a player move only their own pieces. Nothing reserves space, so players can crowd each other.

## Open questions

1. **Tabs and sockets:** what the three shapes are, and whether rarer ones arrive later.
1. **Loops:** is one extra firing per extra socket the right limit, should a closed loop pay anything more, and how easy should closing one be?
2. **Charge:** how much each piece adds, what it strengthens, and whether it should favour one long path this strongly.
3. **Board size:** how big it starts and how it grows during a run. Decided 2026-12-11: a row after each of the first two bosses. Still open: whether a new row is best at the bottom (as built), and whether the board should also grow some other way.
4. **Spark entry:** one point or several, fixed or chosen by the players, and whether there is an exit to reach.
5. **Adjustments:** how many per player per round, what counts as one, and whether spare pieces are limited. Spare pieces being free to keep is what lets a collection outgrow the board; a limit would change that.
6. **Ownership:** can players move each other's pieces, or pass pieces between them?
7. **Pieces:** shapes, effects, statuses and rarities. How much of Chainwright's 180 cards can be adapted.
8. **Enemy boards:** whether the enemy's board should be the same size as the party's; how distance is counted now that the sparks fire by distance (a beat a cell as built, or the cells from socket to tab, or a beat a piece; answered 2026-12-12: from socket to tab, as the spark spreads from the socket), whether a piece should fire when it is reached or once it is crossed, and which side fires first when both are reached together; whether a jam or a cut should last beyond the round, since one that fires late does little; and how fast the enemy's board should grow. (Whether weak enemy pieces hitting for 1 felt right was answered 2026-12-11: every amount was multiplied by 5 so that hits differ; see "Bigger numbers".)
9. **Rewards and the map:** a first version is built. A run is three floors of 8 stops (decided 2026-12-11). Still open: whether pieces can be upgraded; whether later floors need new enemies and events of their own rather than stronger copies of floor 1's; and how long a three-floor run takes a person.
9. **Choosing together online:** as built, the steps that move the party on need every connected player to ask for the same thing. Still open: whether that should be a majority or a leader instead. (Whether buying needs agreement was answered 2026-12-11: each player has their own coins.)
9. **Connecting players:** the prototype uses a free public service to introduce devices to each other. Whether to keep that, or run a small server of our own, depends on how it holds up in real play.
9. **The mode where pieces stay put:** how much weaker enemies should be. Decided 2026-12-11: a piece is fixed for the whole run.
9. **Classes:** whether these four are the right ones and which pieces each should own; whether a rare piece should be a fourth offer or take the place of one of the three; whether two players may share a class; whether a class's pieces can be passed to or bought by another class; and how even the classes should be for a player alone.
10. **Solo play:** decided on 2026-12-07: there is a single player version. It uses the 8 by 5 board.
11. **Hidden or shown forecast:** decided on 2026-12-07: hidden. Nothing sums up the round before it is played. *(Limited 2026-12-12: the targets of enemy threats are shown; see the review's answers, question 1.)*
12. **Health:** decided 2026-12-11: one shared pool, as built.
13. **Healing:** which events should heal and how much (three of ten do, as before); how many rests a map should have and how much one restores, now that it is the main way to heal; and whether a boss may heal itself. Decided 2026-12-11: the party heals to full after the first two bosses.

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

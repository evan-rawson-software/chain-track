# chain-track

A prototype of a co-op roguelite about arranging linked pieces on a shared board. The name is left over from the first version, which used a track.

Play it: https://evan-rawson-software.github.io/chain-track/

The party shares one board and arranges shaped pieces on it, as in an inventory-management game.
Pieces are jigsaw-style: a tab on one fits a socket of the same shape on the next. A spark enters at the
edge of the board and runs along the links by itself, firing each piece it reaches. The enemy has a
board of its own, built from its own set of pieces. Fights run in rounds: the players read the
enemy's board, each makes a few adjustments, then both sparks run at once, each piece firing as its spark reaches it.

The design, with what is decided and what is still open: [docs/DESIGN.md](docs/DESIGN.md).

## What this prototype is for

Three questions. Is arranging the board, then repairing it round by round, fun? Does a
collection that outgrows the board make for good choices over a run? And is reading the enemy's
board, and timing your own against it, a good puzzle?

A run is three floors. Each floor is a map of 8 stops (fights, events, shops and rests) and then a
boss. Beating the first and second boss heals the party, adds a row to the board and opens the next
floor; beating the third wins the run. Health, coins, pieces and the board carry on from place to
place. It can be played alone, or by up to
four players on a device each: one creates a game and the others join with its invite code.

There are two modes. In one, pieces can be moved: rearrange before every fight and spend
adjustments during it. In the other, a piece stays where it is once a fight has begun with it on
the board, and the party can only add spare pieces.

## Rules in the prototype

- **Fit.** Pieces fit like jigsaw pieces. Each has a socket (an input) and usually some tabs
  (outputs), in three shapes: pointed, round and square. A tab fits a socket of the same shape, and then the pieces are
  linked. A tab may point at an empty cell, but not at a flat edge, another tab, the wrong socket or
  the edge of the board. Pieces can be turned.
- **Every copy is different.** A piece has a set number of sockets and tabs, but each copy you
  are offered, and each piece on an enemy's board, rolls where they sit and their shapes. Shapes
  lean by class (Stoker pointed, Keeper round, Skirmisher square, Weaver none) and by what the
  piece does (attacks pointed, block round, the rest square). Every copy can take the spark at
  the entry, and every starting shelf has an attack, a block piece and a piece with two tabs that
  can be linked together. The numbers are in `rules.json` (`connectors`) and `classes.json`.
- **The spark.** It comes in through the socket of the piece at the entry point and goes out
  through its tabs into the pieces they fit. A piece with no tabs ends its branch; one with two or three splits the spark. A piece the spark
  never reaches does nothing.
- **Loops.** Each socket takes the spark once a round, and a piece fires every time one of its
  sockets takes it. Some big pieces have two sockets. Feed the second from another branch, or lead the
  spark back round into it, and the piece fires again. Then that path ends.
- **Strength.** More inputs make a piece stronger, more outputs make it weaker, no output makes
  it strongest, and a more complex shape is stronger than a simple one of the same size. Tests
  hold the written pieces to this.
- **Rare pieces.** A starred piece of 5 to 8 cells whose shape and connectors are generated. One
  is won from a hard fight, and they turn up in shops and events. Its strength is worked out from
  its size, the corners in its outline, its sockets and its tabs, using the coefficients in `rules.json`.
- **Charge.** Each piece on the path adds 1 Charge for the pieces after it. The first 4 points add 20% each to
  a piece's amounts, the next 4 add 10% each and any beyond add 3% each, so one long path through everyone's pieces beats several short ones.
- **The enemy's board.** Every enemy has a board the same size as the party's, built from its own
  set of pieces, and a spark runs through it the same way. It is shown before every round, and it
  adds or moves a piece each round. Its pieces do to the party what the party's do to it, at a
  percent of their written strength.
- **A round.** Both sparks run at once and fire by distance: a spark takes a beat to cross each cell
  of a piece, and a piece fires when its spark reaches it. So what sits behind a long piece fires
  later, and the branches after a split fire side by side. When both boards are reached together
  the party's piece goes first. Every effect lands as its piece fires, so block only stops the
  hits that come after it.
- **Jams, cuts and thorns.** Every enemy has at least one piece that only it has. These **jam**
  the other board (a piece in a jammed column or row does not fire, and the spark leaves it with
  no Charge), **cut** it (a piece in a cut column or row fires with no Charge, and the count starts
  again from it) or raise **thorns** (the other side takes damage for every hit it lands). A jam or a cut
  lands in the columns or rows where the piece stands on its own board, from the moment it fires
  to the end of the round.
- **What pieces do.** Damage, block, weakening the other side's hits and extra Charge; damage
  that ignores block; taking block off the other side, or taking it for yourself; staggering its
  next piece so it does not fire; clearing jams and cuts from your own board; big hits with a
  backlash on your own side; damage equal to your block; pieces that grow each round, or with
  each piece touching them; wards that stop the next hit; exposing the other side so every hit
  does more; burn, which costs the other side each time one of its pieces fires; echoes that make
  your next piece fire twice; pieces that double when you are at half health, or when the enemy
  is; and anchored pieces that cannot be jammed or staggered.
- **No piece heals.** Health comes back at a rest, and in a few events. Shops do not sell healing.
- **Rewards.** After a win each player may take one of three pieces: one of the pieces only the
  beaten enemy has, one of their class, and one generic piece. An enemy's own piece does the same
  to the enemy from the party's board.
- **Adjustments.** Before the spark runs, each player may make 2 changes: put a spare piece
  down, move and turn one of their own pieces, or take one off the board.
- **Health** is one shared pool. Block lasts for the round.

## The run

- **The start.** A run begins in a shop, with 120 coins a player and nothing owned. Each player
  has a shelf of six pieces of their own, mostly of their class, always with an attack, a block
  piece and a piece with two tabs. A reroll replaces what is left on the shelf (5 coins, then 10,
  15…). What is not spent is kept. "Set out" goes to the map.
- **Floors and the map.** Three floors, each with its own map: 8 stops of 2 or 3 places, then the
  floor's boss (Rust Colossus, Mirror Warden, The Unraveller). Start anywhere at stop 1 and follow
  the paths. A place is a fight, a hard fight, an event, a shop or a rest; stop 8 is a rest or a
  shop. After the first and second boss: coins, a piece each, healed to full, a new row on the
  board (and on every enemy's), and the next floor's map.
- **Classes.** Each player chooses a class in the lobby: Stoker, Keeper, Skirmisher or Weaver. A
  class has a pool of pieces only its players are offered, and no starting pieces. The other
  pieces are generic: everyone is offered them.
- **Fights.** Enemies are scaled by stop and by floor: more health, stronger and bigger pieces. A win pays
  coins and a choice of three pieces each: one of the enemy's own, one of your class, and a
  generic one. A hard enemy always has a rare piece to win as well, offered as a fourth.
- **Events.** Ten, each with two or three choices, written as data in `content/events.json`. The
  description of each choice is made from its effects. A rest is an event: heal, or train. Three other events have a choice that heals a little.
- **Shops.** Five pieces (generic, or of a class in the party and sold only to that class) and a
  rare one, and any piece can be sold for half its price. The stock can be rerolled, as in the
  starting shop. Spare pieces cost nothing to keep.
- **Space.** The board is 8 wide and 5 rows for one player, with 2 more rows for each further
  player, and a row more after each of the first two bosses (5, 6 and 7 rows alone). The enemy's
  board is always the same size. Collections grow much faster: from the second boss on every party
  owns more than its board holds.
- **Pieces stay put.** In that mode a piece that has been through a fight on the board is drawn
  with a pin and cannot be moved, turned or taken off. A shop will free one for a rising fee.
  Enemies have 45% of their health and their pieces 65% of their strength.

A single player run is saved in the browser after every step. To replay or share a map, add its
number to the address: `?run=77`.

## Playing together

The main menu has four options: Single player, Multiplayer, Settings and Exit. Single player and
Multiplayer each open a lobby where the player chooses a class and the run's settings are chosen.

A multiplayer lobby has four slots and a four-letter invite code. To play in someone else's lobby,
a player chooses Multiplayer on their own device and types that lobby's code under "Join a game".
Each player moves only their own pieces, and buys and rerolls only for themselves. Steps that
move the whole party on (where to go, starting a fight, playing a round, an event choice, leaving
a shop or an event) happen once every connected player has asked for the same one.

The host's device runs the rules and sends the result to the others. There is no server: devices
connect to each other directly (WebRTC) and find each other through
[PeerJS](https://peerjs.com/)'s free public service, using the code. A player whose connection
drops can join again with the same code. The host can leave and carry the game on later.

For testing: `?seats=3` plays three seats on one screen, and `?net=local` connects pages in the
same browser without the network.

Simplifications, to be replaced later: later floors have the same enemies and events as the first; the host cannot be changed; any player can spend
the shared purse.

A piece shows an icon for each kind of thing it does and no amounts. Rest the pointer on a piece,
or tap it, to see the numbers.

## Numbers

Everything tunable is JSON in `content/`: `rules.json` (board size, adjustments, Charge percent,
party health, how an enemy builds and changes its board, how copies roll their connectors),
`pieces.json` (95 written pieces; only how many sockets and tabs each has counts, since every copy
rolls where they sit and their shapes; rare ones are generated), `enemies.json` (8 enemies in three tiers, each with its own pieces and the
set it builds from), `classes.json` (four classes, the pieces only they are offered and the
connector shapes they lean to),
`run.json` (starting coins, the starting shop, the floors and their bosses, what a boss brings, each floor's map, enemy scaling, rewards, shop prices and
rerolls, the two modes) and `events.json` (10 events and the rest).

`npm run sim:run` plays whole three-floor runs with an automated party and prints how many runs
reached and beat each boss, and how full the board was at each. With the current numbers
(measured 2026-12-11, after the enemy's strength was tuned for three floors):

| Party | Runs | Beat boss 1 | Beat boss 2 | Won |
|---|---|---|---|---|
| Stoker alone | 60 | 38 | 20 | 12% |
| Keeper alone | 60 | 43 | 39 | 60% |
| Skirmisher alone | 60 | 45 | 31 | 20% |
| Weaver alone | 60 | 44 | 36 | 48% |
| Stoker and Keeper | 40 | 30 | 22 | 35% |
| Stoker and Keeper, pieces stay put | 30 | 21 | 14 | 30% |
| One of each class | 20 | 16 | 8 | 20% |

A lone player wins 35% on average over the classes, which are far apart. By the last boss a lone
player owns about 88 cells of pieces for a board of 56, two players 188 for 72, four 368 for 104.
Earlier measurements, and the board-space table, are in docs/DESIGN.md.

`npm run sim` plays single fights against every enemy with two automated parties, one that never
adjusts and one that does. The automated party is poor at arranging a 2D board (it connects about
half its pieces and never builds a loop on purpose), so treat all of these as a rough guide.

## Development

```
npm install
npm run dev        # local dev server
npm test           # rules tests (Vitest)
npm run typecheck
npm run build      # static site in dist/
npm run sim        # single fights: npm run sim -- <deals> <players> <enemy strength %>
npm run sim:run    # whole runs:    npm run sim:run -- <runs> <players> [fixed] [class,class]
```

Pushing to `main` runs the tests and deploys to GitHub Pages (Settings > Pages > Source must be
"GitHub Actions").

## Layout

| Path | What it holds |
|---|---|
| `content/` | Pieces, enemies, events and tunable rules, as JSON |
| `src/rules/` | The rules: the board, shapes and fit (`board.ts`), the two sparks and fights (`fight.ts`), the enemy's board (`foe.ts`), dealing (`deal.ts`), the map (`map.ts`), the run (`run.ts`) and what a player can do to it, as data (`action.ts`). No DOM, no clock, integer maths, pure functions |
| `src/net/` | Playing together: the host's logic (`host.ts`), the messages (`protocol.ts`), the connection (`link.ts`) and the session the screens use (`session.ts`) |
| `src/ui/` | The screens. They ask the rules what is legal and what happens, and draw it. `app.ts` holds the state and picks the screen; the screens are in `lobbies.ts`, `fightscreen.ts` and `runscreens.ts`; `playback.ts` shows a round; `drag.ts` and `tooltip.ts` handle the pointer; the board is drawn as SVG in `draw.ts` |
| `tests/` | Rules tests, on a small fixed set of pieces so they do not move when content is tuned |
| `scripts/` | The balance checks (`sim.ts`, `run-sim.ts`) and the automated party they share (`bot.ts`) |

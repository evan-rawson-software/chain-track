# chain-track

A prototype of a co-op roguelite about arranging linked pieces on a shared board. The name is left over from the first version, which used a track.

Play it: https://evan-rawson-software.github.io/chain-track/

The party shares one board and arranges shaped pieces on it, as in an inventory-management game.
Pieces are jigsaw-style: a tab on one fits a socket of the same shape on the next. A spark enters at the
edge of the board and runs along the links by itself, firing each piece it reaches. Fights run in
rounds: the enemy shows what it will do, each player makes a few adjustments, the spark runs, the
enemy acts.

The design, with what is decided and what is still open: [docs/DESIGN.md](docs/DESIGN.md).

## What this prototype is for

Two questions. Is arranging the board, then repairing it round by round, fun? And does a
collection that outgrows the board make for good choices over a run?

It has a short run: a map of 8 floors and a boss, with fights, events, shops and rests. Health,
coins, pieces and the board carry on from place to place. All players are played on one screen
(1 to 4), so sharing a board can be tried without networking. There is no online play yet. There
is also a practice fight against any one enemy with a full set of pieces. It is not on the menu:
add `?practice` to the address to see it. It is kept for testing.

There are two modes. In one, pieces can be moved: rearrange before every fight and spend
adjustments during it. In the other, a piece stays where it is once a fight has begun with it on
the board, and the party can only add spare pieces.

## Rules in the prototype

- **Fit.** Pieces fit like jigsaw pieces. Each has a socket (an input) and usually some tabs
  (outputs), in three shapes: pointed, round and square. A tab fits a socket of the same shape, and then the pieces are
  linked. A tab may point at an empty cell, but not at a flat edge, another tab, the wrong socket or
  the edge of the board. Pieces can be turned.
- **The spark.** It comes in through the socket of the piece at the entry point and goes out
  through its tabs into the pieces they fit. A piece with no tabs ends its branch; one with two or three splits the spark. A piece the spark
  never reaches does nothing.
- **Loops.** Each socket takes the spark once a round, and a piece fires every time one of its
  sockets takes it. Nine big pieces have two sockets. Feed the second from another branch, or lead the
  spark back round into it, and the piece fires again. Then that path ends.
- **Strength.** More inputs make a piece stronger, more outputs make it weaker, no output makes
  it strongest, and a more complex shape is stronger than a simple one of the same size. Tests
  hold the written pieces to this.
- **Rare pieces.** Now and then a player is dealt a starred piece of 5 to 8 cells whose shape and
  connectors are generated for that deal. Its strength is worked out from its size, the corners in
  its outline, its sockets and its tabs, using the coefficients in `rules.json`.
- **Charge.** Each piece on the path adds 1 Charge for the pieces after it. The first 4 points add 20% each to
  a piece's amounts, the next 4 add 10% each and any beyond add 3% each, so one long path through everyone's pieces beats several short ones.
- **Intents.** Each round the enemy shows its move before the spark runs. Moves can attack, guard,
  **jam** a column or row (a piece touching a jammed cell does not fire, and the spark leaves it
  with no Charge), **cut** the board (Charge resets for a link crossing the line; a piece lying
  across it is safe), grow thorns (you take damage per hit you land) or leave the enemy exposed
  (double damage).
- **Adjustments.** Before the spark runs, each player may make 2 changes: put a spare piece
  down, move and turn one of their own pieces, or take one off the board.
- **Health** is one shared pool. Block lasts for the round.

## The run

- **Map.** 8 floors of 2 or 3 places, then a boss. Start anywhere on floor 1 and follow the paths.
  A place is a fight, a hard fight, an event, a shop or a rest.
- **Start.** Each seat has its own five starting pieces, one of them with two tabs and one with
  none, and the party has 15 coins a player.
- **Fights.** Enemies are scaled by floor. A win pays coins, and each player chooses one of three
  pieces or none. A hard fight always offers a rare piece.
- **Events.** Ten, each with two or three choices, written as data in `content/events.json`. The
  description of each choice is made from its effects. A rest is an event: heal, or train.
- **Shops.** Five pieces and a rare one, one heal a visit, and any piece can be sold for half its
  price. Spare pieces cost nothing to keep.
- **Space.** The board does not grow, and collections do, so by the boss the party owns more than
  it can place.
- **Pieces stay put.** In that mode a piece that has been through a fight on the board is drawn
  with a pin and cannot be moved, turned or taken off. A shop will free one for a rising fee.
  Enemies have 70% of their health and 85% of their attack.

The run is saved in the browser after every step. To replay or share a map, add its number to the
address: `?run=77`.

Simplifications, to be replaced later: one act; the party simply picks at events and shops (online
this will need a vote or a turn order); what the board will do to the enemy is always shown.

## Numbers

Everything tunable is JSON in `content/`: `rules.json` (board size, adjustments, Charge percent,
party health, the practice deal), `pieces.json` (49 written pieces; rare ones are generated),
`enemies.json` (8 enemies in three tiers), `run.json` (the map, starting pieces, enemy scaling,
rewards, shop prices, the two modes) and `events.json` (10 events and the rest).

`npm run sim:run` plays whole runs with an automated party. With the current numbers:

| Party | Pieces can move | Pieces stay put |
|---|---|---|
| 1 player | 47% of runs won | not measured |
| 2 players | 57% | 59% |
| 4 players | 93% | 85% |

Ordinary fights last about 3 rounds, hard fights 5, the boss 5. Four players are too safe, and the
mode where pieces stay put is no longer harder for the automated party, since every starting set
got a piece with two tabs. Neither has been retuned.

`npm run sim` plays single practice fights against every enemy with two automated parties, one
that never adjusts and one that does. The automated party is poor at arranging a 2D board (it
connects about half its pieces and never builds a loop on purpose), so treat all of these as a
rough guide.

To replay a practice deal, add its number to the address: `?deal=17`. That also shows the
practice fight on the menu.

## Development

```
npm install
npm run dev        # local dev server
npm test           # rules tests (Vitest)
npm run typecheck
npm run build      # static site in dist/
npm run sim        # single fights: npm run sim -- <deals> <players>
npm run sim:run    # whole runs:    npm run sim:run -- <runs> <players> [fixed]
```

Pushing to `main` runs the tests and deploys to GitHub Pages (Settings > Pages > Source must be
"GitHub Actions").

## Layout

| Path | What it holds |
|---|---|
| `content/` | Pieces, enemies, events and tunable rules, as JSON |
| `src/rules/` | The rules: the board, shapes and fit (`board.ts`), the spark and fights (`fight.ts`), dealing (`deal.ts`), the map (`map.ts`) and the run (`run.ts`). No DOM, no clock, integer maths, pure functions |
| `src/ui/` | The screens. They ask the rules what is legal and what happens, and draw it. The board is drawn as SVG in `draw.ts`; the run's screens are in `runscreens.ts` |
| `tests/` | Rules tests, on a small fixed set of pieces so they do not move when content is tuned |
| `scripts/` | The balance checks (`sim.ts`, `run-sim.ts`) and the automated party they share (`bot.ts`) |

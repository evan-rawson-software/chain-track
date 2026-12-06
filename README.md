# chain-track

A one-fight prototype for a co-op roguelite about arranging linked pieces on a shared board. The name is left over from the first version, which used a track.

Play it: https://evan-rawson-software.github.io/chain-track/

The party shares one board and arranges shaped pieces on it, as in an inventory-management game.
Pieces are jigsaw-style: a tab on one fits a socket of the same shape on the next. A spark enters at the
edge of the board and runs along the links by itself, firing each piece it reaches. Fights run in
rounds: the enemy shows what it will do, each player makes a few adjustments, the spark runs, the
enemy acts.

The design, with what is decided and what is still open: [docs/DESIGN.md](docs/DESIGN.md).

## What this prototype is for

One question: is arranging the board, then repairing it round by round, fun?

It has one fight against one of three enemies. All players are played on one screen (1 to 4), so
sharing a board can be tried without networking. There is no map, no rewards and no online play yet.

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
- **Adjustments.** Before the spark runs, each player may make 2 changes: move and turn one of
  their own pieces, or take one off the board.
- **Health** is one shared pool. Block lasts for the round.

Simplifications, to be replaced later: pieces are dealt at random for each fight instead of being
earned in a run; there is no limit on spare pieces; the full forecast of the round is always shown.

## Numbers

Everything tunable is JSON in `content/`: `rules.json` (board size, adjustments, Charge percent,
party health, the deal), `pieces.json` (49 written pieces; rare ones are generated) and `enemies.json` (3 enemies).

`npm run sim` plays every enemy with two automated parties, one that never adjusts and one that
does. With the current numbers, 100 deals, 2 players:

| Enemy | Never adjusts | Adjusts |
|---|---|---|
| Bramble Brute | 76% wins | 87% |
| Lockjaw | 43% | 58% |
| Mirror Warden | 59% | 70% |

Fights last 6 to 8 rounds.

The automated party is poor at arranging a 2D board (it connects about half its pieces and never builds a
loop on purpose), so both columns understate what a person can do. Treat the figures as a rough guide.

To replay or share a particular deal, add its number to the address: `?deal=17`.

## Development

```
npm install
npm run dev        # local dev server
npm test           # rules tests (Vitest)
npm run typecheck
npm run build      # static site in dist/
npm run sim        # balance check: npm run sim -- <deals> <players>
```

Pushing to `main` runs the tests and deploys to GitHub Pages (Settings > Pages > Source must be
"GitHub Actions").

## Layout

| Path | What it holds |
|---|---|
| `content/` | Pieces, enemies and tunable rules, as JSON |
| `src/rules/` | The rules: the board, shapes and fit (`board.ts`), the spark and fights (`fight.ts`), dealing (`deal.ts`). No DOM, no clock, integer maths, pure functions |
| `src/ui/` | The screens. They ask the rules what is legal and what happens, and draw it. The board is drawn as SVG in `draw.ts` |
| `tests/` | Rules tests, on a small fixed set of pieces so they do not move when content is tuned |
| `scripts/sim.ts` | The balance check |

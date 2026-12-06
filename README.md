# chain-track

A one-fight prototype for a co-op roguelite about arranging a chain. Working name.

Play it: https://evan-rawson-software.github.io/chain-track/

Each player owns a section of one long track and a handful of pieces. Pieces have different lengths
and a connector on each end, and pieces that touch must share a connector. The chain plays left to
right by itself. Fights run in rounds: the enemy shows what it will do, each player makes a few
adjustments, the chain plays, the enemy acts.

The design, with what is decided and what is still open: [docs/DESIGN.md](docs/DESIGN.md).

## What this prototype is for

One question: is arranging the chain, then repairing it round by round, fun?

It has one fight against one of three enemies. All players are played on one screen (1 to 4
sections), so the seam between players can be tried without networking. There is no map, no
rewards and no online play yet.

## Rules in the prototype

- **Fit.** Touching pieces must match: the right connector of one is the left connector of the
  next. This holds across the seam between two players. An empty slot is always allowed.
- **Charge.** Each piece in an unbroken run adds 1 Charge. Every point of Charge adds 20% to the
  amounts of the pieces after it. A gap resets it.
- **Intents.** Each round the enemy shows its move before the chain plays. Moves can attack, guard,
  **jam** slots (a piece touching a jammed slot does not fire, and the run breaks there), **cut**
  the chain (Charge resets where two pieces meet at the cut; one piece lying across it is safe),
  grow thorns (you take damage per hit you land) or leave the enemy exposed (double damage).
- **Adjustments.** Before the chain plays, each player may make 2 changes in their own section:
  move a piece, bench one, or swap two. The result must still fit.
- **Health** is one shared pool. Block lasts for the round.

Simplifications, to be replaced later: pieces are dealt at random for each fight instead of being
earned in a run; the bench is every piece not on the track, with no size limit; the full forecast
of the round is always shown.

## Numbers

Everything tunable is JSON in `content/`: `rules.json` (section length, adjustments, Charge
percent, party health, the deal), `pieces.json` (20 pieces) and `enemies.json` (3 enemies).

`npm run sim` plays every enemy with two automated players, one that never adjusts and one that
does. With the current numbers, 100 deals, 2 players:

| Enemy | Never adjusts | Adjusts |
|---|---|---|
| Bramble Brute | 94% wins | 99% |
| Lockjaw | 40% | 72% |
| Mirror Warden | 75% | 93% |

The gap between the columns is what reacting to intents is worth. The automated players are simple,
so treat the figures as a rough guide.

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
| `src/rules/` | The rules: the track and fit (`board.ts`), fights (`fight.ts`), dealing (`deal.ts`). No DOM, no clock, integer maths, pure functions |
| `src/ui/` | The screens. They ask the rules what is legal and what happens, and draw it |
| `tests/` | Rules tests, on a small fixed set of pieces so they do not move when content is tuned |
| `scripts/sim.ts` | The balance check |

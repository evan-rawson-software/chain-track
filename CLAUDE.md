# CLAUDE.md

chain-track is a prototype of a co-op roguelite where players arrange shaped pieces on one shared
board and a spark runs through them by itself. (The name is left over from a first version that
used a track.) **docs/DESIGN.md is the design**: read it before changing rules. It marks
what the owner has decided and what is only proposed. Do not turn a proposal into a decision.

Live build: https://evan-rawson-software.github.io/chain-track/

## Commands

```bash
npm run dev        # Vite dev server
npm test           # Vitest
npm run typecheck  # tsc --noEmit
npm run build      # typecheck + production build to dist/
npm run sim        # balance check with two automated players
```

Pushing to `main` deploys to GitHub Pages after the tests and build pass.

The owner playtests on the live build and has asked (2026-12-05) that prototype changes be
committed to `main` and deployed without asking first. Run the tests, typecheck and build, and
look at the changed screens at phone width, before pushing.

## Conventions

- **Rules are separate from screens.** `src/rules/` has no DOM, no browser APIs, no wall clock and
  no randomness except the seeded generator in `rng.ts`. Functions are pure: they return a new
  board or fight and never change the one they were given. The game is meant to go online and
  perhaps to Godot, so the same inputs must give the same result everywhere. Integer maths only;
  divisions round down.
- **Content is data.** Pieces, enemies and tunable numbers live in `content/*.json`. A balance
  change should not need a code change. `contentProblems()` in `src/rules/content.ts` checks the
  files and is run by the tests.
- **Every rule has a test.** Tests use the small fixed set in `tests/helpers.ts`, not the real
  content, so tuning does not break them.
- **The screens hold no rules.** `src/ui/` asks `src/rules` what is legal (`legalSpots`,
  `adjust`) and what will happen (`resolveChain`, `playRound`), and draws the answer.
- **Phone first.** The owner plays on a phone. Check screens at about 390px wide.
- Plain language in everything the player reads.

## The board

One grid for the whole party: `boardWidth` cells wide, `rowsBase + rowsPerPlayer * players` tall.
Cells are x, y from the top-left, 0-based; the screens number columns and rows from 1.

A piece is a set of cells that always includes `[0, 0]`, its **handle**, plus jigsaw connectors
(`ports`) on outer edges. Each port is a `tab` or a `socket` of one of three shapes (`type`). In
content every piece has a socket on the west side of its handle, so any piece can take the spark
at an entry point; a test checks this. Some pieces of three or four cells have a second socket; a test keeps smaller pieces to one. `shapeOf(def, rot)` gives its cells after `rot` quarter turns clockwise.
Pieces are placed by saying where the handle goes. `Placed.x, y` store the top-left of the
bounding box, so use `handleOf` and `placePiece` and do not do that sum by hand.

Rare pieces are not in `content/pieces.json`. `dealAll` generates them from the deal's seed
(`generate.ts`) and returns their definitions beside the hands. Anything that looks pieces up must
use the written `defs` merged with that deal's `generated` ones, as `app.ts` and `sim.ts` do.

Strength follows rules the owner set (more inputs stronger, more outputs weaker, no output
strongest, complex shapes stronger). Tests in `tests/content.test.ts` enforce them for written
pieces of the same size, so a new or retuned piece may need its numbers adjusted to pass.

The spark's path (`resolveChain`) is depth-first from each source, in through a socket and out
through the piece's tabs in the order they are written in content. Each socket takes the spark
once a round and a piece fires each time one does, so a two-socket piece can appear twice in the
steps (a loop) and nothing can fire without end. That order is part of the rules: changing it changes
which branch fires first.

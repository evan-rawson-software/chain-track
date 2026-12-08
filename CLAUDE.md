# CLAUDE.md

chain-track is a prototype of a co-op roguelite where players arrange shaped pieces on one shared
board and a spark runs through them by itself. It has a short run (map, fights, events, shop,
boss). A practice fight against any one enemy is kept for testing but is off the menu at the
owner's request: add `?practice` to the address to see it. (The name is left over from a first version that
used a track.) **docs/DESIGN.md is the design**: read it before changing rules. It marks
what the owner has decided and what is only proposed. Do not turn a proposal into a decision.

Live build: https://evan-rawson-software.github.io/chain-track/

## Commands

```bash
npm run dev        # Vite dev server
npm test           # Vitest
npm run typecheck  # tsc --noEmit
npm run build      # typecheck + production build to dist/
npm run sim        # single fights against every enemy, with two automated parties
npm run sim:run    # whole runs with an automated party: -- <runs> <players> [fixed]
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
- **Phone first, and wide screens too.** The owner plays on a phone: check screens at about 390px
  wide. From 900px the screens have two columns (`columns()` in `src/ui/dom.ts` sorts a screen's
  parts into them, and the last section of `style.css` lays them out), so check about 1280px too.
- **Pieces are dragged.** The drag code is in `app.ts` ("dragging a piece"). It does not redraw the
  screen while a piece is held, because replacing the element under a finger ends a touch drag. A
  drop goes through `change`, the same as a tap, so the rules still decide what is allowed. The
  piece in hand follows the pointer and a faint copy shows the cell it would land on. Do not mark
  the cells a piece fits: the owner wants players to work that out.
- The board can be arranged on the map as well as before a fight (`arrange` allows both phases).
- Plain language in everything the player reads.
- **The look is "Pop"**, chosen by the owner: flat bright colour, one dark outline colour
  (`--ink`), hard shadows, white cards on a blue ground, pill buttons, Fredoka. The tokens are at
  the top of `src/ui/style.css` and the top of `src/ui/draw.ts`. Text is either on the ground
  (white) or on a card (dark): use `--text` and `--dim`, which follow whichever it is, and keep
  text at 4.5:1 contrast or better. Do not use a player's colour or a connector's colour for text.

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

## The run

`src/rules/run.ts` holds a run as plain data (`Run`) and pure functions that each return a new
run: `createRun`, `travel`, `arrange`, `beginFight`, `fightAdjust`, `fightRound`, `finishFight`,
`pickReward`, `chooseEvent`, `buy`, `sell`, `buyHeal`, `freePiece`, `leave`. The screens call these
and nothing else changes a run. A run carries its own fight, so it can be saved at any point and,
later, sent between players. Every function takes a `Content` bundle (rules, run rules, pieces,
enemies, events); the app passes the real one from `content.ts` and the tests pass a small fixed
one. Randomness comes from the run's seed and its `draws` counter (`rngOf`), never from elsewhere.

The map (`map.ts`) is floors of places with `next` links to the next floor, then one boss. The
owner wants it drawn from the bottom up: floor 1 is the bottom row and the boss is at the top.
Numbers for the map, starting pieces, enemy scaling by floor, rewards, the shop and the two modes
are in `content/run.json`. Events are data in `content/events.json`: choices made of small effects
(`EventEffect`). Event amounts are per player. The text describing a choice is built from its
effects in `src/ui/parts.ts`, so add a line there when adding an effect.

Two modes, chosen when a run starts (`Run.mode`): `free`, and `fixed`, where a piece that has been
through a fight on the board cannot be moved (`Run.locked`, `Fight.locked`). The owner asked for
both modes; how `fixed` works in detail is a proposal (see docs/DESIGN.md).

Spare pieces cost nothing to keep, and the board does not grow during a run. That is deliberate:
the owner wants board space to be the constraint late in a run.

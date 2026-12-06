# CLAUDE.md

chain-track is a prototype of a co-op roguelite where players arrange pieces on a shared track and
the chain plays itself. **docs/DESIGN.md is the design**: read it before changing rules. It marks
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
- **The screens hold no rules.** `src/ui/` asks `src/rules` what is legal (`legalStarts`,
  `adjust`) and what will happen (`resolveChain`, `playRound`), and draws the answer.
- **Phone first.** The owner plays on a phone. Check screens at about 390px wide.
- Plain language in everything the player reads.

## Slots and sections

A board has one section per player, each `sectionLength` slots. Local slots are 0-based inside a
section; global slots run across the whole track (`section * sectionLength + local`). Content
(`jam.slots`, `sever.after`) uses local 0-based slots; the screens show global slots, 1-based, so the
track reads as one chain.

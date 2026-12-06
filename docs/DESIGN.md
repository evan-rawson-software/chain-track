# Co-op chain game: design notes

Status: early concept, started 2026-12-05. A one-fight prototype exists (see "First prototype"). No final name yet; the repository is called chain-track. "Decided" means the designer has said so. "Proposed" means Claude suggested it and it has not been confirmed. Numbers are placeholders.

## The game in one paragraph

An online co-op roguelite for up to 4 players. Between fights each player arranges their pieces into their own section of one long party chain. Pieces only fit in certain ways, so arranging is a puzzle, part deckbuilder and part inventory management. In a fight the chain plays automatically, in order. Fights run in rounds: the enemy shows what it will do next, the players make a few adjustments to the chain, and the chain plays again. A run is a branching map of encounters with randomized rewards and lasts 1 to 2 hours.

## Pillars (decided)

1. **Online co-op for up to 4 players.**
2. **Run-based roguelite with randomized rewards**, for replayability.

These two come first when other choices conflict with them.

## Decided so far

### Run
- Runs last roughly 1 to 2 hours.
- A branching map of encounters, in the style of Slay the Spire.
- Randomized rewards.

### The chain
- Players build a chain of pieces (cards, spells, items; the term is open). The pieces trigger effects that harm the enemy or help the players.
- The chain is arranged between fights and plays automatically in a fixed order.
- **The chain is a track**: a row with a fixed number of slots, played left to right.
- **Pieces have different lengths.** Stronger pieces take more slots, so space is the budget. (Proposed range: 1 to 3 slots.)
- **Each piece has a connector on each end.**

### How pieces fit
- **Three connector types to start.**
- **Touching pieces must match.** A piece cannot be placed against a neighbour whose connector differs.
- **An empty slot is always allowed.** A piece next to a gap needs no match on that side. A gap is the way out of a join that will not work, and it costs a slot.
- **Unbroken runs build power.** Each piece in a connected run adds to a counter that strengthens the pieces after it. A gap resets the counter.
- So matching is a hard rule, but a player is never stuck: they can always leave a gap, and they pay for it in space and in momentum.

### The party's track
- **One track, a section each.** The party shares one long track, divided into a section per player.
- Each player owns their section and arranges only their own pieces in it.
- The sections play in order as a single chain.
- **The seams between players follow the same fit rules.** If one player's last piece does not match the next player's first, one of them leaves a gap and the party's run resets there.
- The track has as many sections as there are players, so it scales from 1 to 4. (Proposed: solo play is a track of one section.)

### Combat
- **Fights run in rounds.**
- **The enemy shows an intent each round**, as in Slay the Spire.
- **Some intents target the chain itself**, by slot. Examples: "slots 3 and 4 are jammed next round", "whatever is in slot 1 takes the hit". A jam hurts more in the middle of a long run, and that round's adjustments are about repairing it.
- **Players get a few adjustments between rounds.** (Proposed: swap two pieces, or bring one in from a small bench of spares. A piece brought in must fit the gap in length and connectors.)
- **No active abilities during playback.** Nothing is pressed while the chain plays.

### Building it
- **Start as a TypeScript web app on GitHub Pages**, with the rules kept separate from the screens, as the predecessors did. It can be played on a phone, and the rules can carry over if the game moves to Godot.
- **A new repository**: https://github.com/evan-rawson-software/chain-track

## First prototype (built 2026-12-05)

Play it: https://evan-rawson-software.github.io/chain-track/

One fight against one of three enemies, with 1 to 4 sections all played on one screen. No map, rewards or online play. It exists to answer one question: is arranging the chain, then repairing it round by round, fun?

Everything below was chosen by Claude to make the prototype playable. **All of it is proposed, none of it decided.** The numbers live in `content/*.json`.

- **Connectors:** Ember, Tide and Gale (Pass the Spark's names), each with its own colour and shape.
- **Sections:** 8 slots each.
- **Charge** (the run counter): each piece in an unbroken run adds 1. Each point adds 20% to the amounts of the pieces after it.
- **Pieces:** 20, in lengths 1 to 3. Small pieces are cheap ways to build Charge; long pieces have the big numbers. Effects: damage (sometimes several hits), block, heal, weaken (lowers the enemy's attack this round) and extra Charge. One piece is **anchored**: jams do not stop it.
- **Health:** one shared pool, 30 per player. Block lasts for the round.
- **Adjustments:** 2 per player per round. One adjustment is moving a piece, benching one, or swapping two. The screen lets this be set from 1 to 4 to try other values.
- **Bench:** every piece not on the track. There is no size limit yet.
- **Deal:** each player gets 7 random pieces per fight (four of length 1, two of length 2, one of length 3). In the full game pieces would come from rewards.
- **A round:** the enemy's move is shown, players adjust, the chain plays once left to right, then the enemy acts.
- **Chain-targeting intents:**
  - **Jam:** a piece touching a jammed slot does not fire, and the run breaks there. Jams punish long pieces.
  - **Cut:** Charge resets where two pieces meet at the cut. One piece lying across the cut is not affected, so cuts reward long pieces. A cut can land on the seam between players.
- **Other intents:** attack, guard (blocks the next chain's damage), thorns (the party takes damage per hit it lands, which punishes many small hits) and exposed (the enemy takes double damage that round).
- **Enemies:** Bramble Brute (attacks and one jam), Lockjaw (jams and cuts every round), Mirror Warden (thorns, a big telegraphed attack, an exposed round). Each repeats its list of moves and its attacks grow each time round.
- **Scaling with players:** enemy health and attacks are multiplied by the number of players.
- **The forecast** of the round (damage dealt and taken) is always shown.

A rough balance check with two automated players (2 players, 100 deals): one that never adjusts wins 94% / 40% / 75% against the three enemies; one that adjusts wins 99% / 72% / 93%.

## Open questions

1. **Connectors:** what the three types are (elements, shapes, colours), and whether rarer types arrive later.
2. **The run counter:** how much each connected piece adds, and what it strengthens.
3. **Section length:** how many slots each player starts with, and how it grows during a run.
4. **Section order:** who decides which player's section comes first, and can it change between fights?
5. **Adjustments:** how many per player per round, what counts as one, and how big the bench is.
6. **Rounds:** is one round exactly one play-through of the chain?
7. **Pieces:** effects, statuses and rarities. How much of Chainwright's 180 cards can be adapted.
8. **Enemies:** the list of intents, especially the chain-targeting ones.
9. **Rewards and the map:** node types, what each player is offered, upgrades, shops.
10. **Solo play:** confirm it is supported as a one-section track.
11. **Hidden or shown forecast:** Pass the Spark 0.2 hid the damage total until the chain fired. The prototype shows everything.
12. **Health:** one shared pool, or health per player?

## Considered and not chosen

- **One fully shared track**, with every player's pieces in a single row and everyone editing it. Needs the most teamwork, hardest to keep tidy.
- **A separate track each.** Simplest, but teammates' choices barely affect each other.
- **Shapes on a 2D grid** for the jigsaw (as in Backpack Hero). Play order is harder to read and intents are harder to aim.
- **Active abilities on a cooldown during playback.** The designer does not want them.
- **Fully hands-off fights with the enemy's whole plan shown beforehand.** Fixes unfair punishment but leaves combat as something you only watch.

## What the predecessors showed

Three earlier games tried the same general idea. Each has two of the three things this design wants.

| | Pieces only fit certain ways | Arranged between fights | Plays automatically |
|---|---|---|---|
| Pass the Spark | Yes (spark in, spark out) | No (rebuilt each round from a drawn hand) | Yes (the cascade) |
| Chain Spell | Yes (coloured sockets, mana budget) | Yes (rune editor) | Partly (auto-casts, but aimed in real time) |
| Chainwright | No (any card can go anywhere) | Yes | Yes |

- **Chainwright** (https://github.com/evan-rawson-software/chainwright): the closest to this design and the most built. The designer's main problem with it: there is no way to react to the enemy, so a chain built one way can be punished with no answer. Rounds, intents and adjustments are this design's response.
- **Pass the Spark** (https://github.com/evan-rawson-software/pass-the-spark): already has online co-op rooms where the host runs the rules, personal reward offers picked at the same time, and a run aimed at about 2 hours for four players. Its 0.2 redesign had everyone build at once on a budget, with no turn order. Its simulations showed that with a small random hand, over half of turns offered only one playable domino.
- **Chain Spell** (https://github.com/evan-rawson-software/chain-spell-game): the spell is a tree of runes joined by coloured sockets, built between fights within a mana budget. The fight is a separate real-time aiming game.

All three keep the rules in a deterministic module with no screen code, and content as data. That makes automated balance runs and online play straightforward, and is worth keeping.

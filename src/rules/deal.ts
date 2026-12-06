// Dealing each player their pieces for a fight. In the full game pieces come
// from rewards during a run; the prototype deals a fresh set from the pool.

import { makeRng } from './rng';
import { generateRare } from './generate';
import type { Defs, PieceDef, PieceInstance, Rules } from './types';

/**
 * Each player gets rules.deal[size] different ordinary pieces of each size, where
 * size is the number of cells. A player never gets the same piece twice; two players
 * can hold the same piece.
 */
export function dealHands(pool: PieceDef[], rules: Rules, players: number, seed: number): PieceInstance[][] {
  const rng = makeRng(seed);
  const hands: PieceInstance[][] = [];
  for (let owner = 0; owner < players; owner++) {
    const hand: PieceInstance[] = [];
    for (const size of Object.keys(rules.deal).map(Number).sort((a, b) => a - b)) {
      const candidates = pool.filter((p) => !p.rare && p.cells.length === size);
      const want = Math.min(rules.deal[String(size)], candidates.length);
      for (let i = 0; i < want; i++) {
        const pick = candidates.splice(rng.int(candidates.length), 1)[0];
        hand.push({ uid: `p${owner + 1}-${pick.id}`, def: pick.id, owner });
      }
    }
    hands.push(hand);
  }
  return hands;
}

/**
 * The whole deal: the ordinary pieces, plus for some players one rare piece
 * generated from the seed. Returns the hands and the definitions of the
 * generated pieces, to be used alongside the ordinary ones.
 */
export function dealAll(pool: PieceDef[], rules: Rules, players: number, seed: number): { hands: PieceInstance[][]; generated: Defs } {
  const hands = dealHands(pool, rules, players, seed);
  const rng = makeRng(seed ^ 0x5eed);
  const generated: Defs = {};
  for (let owner = 0; owner < players; owner++) {
    if (rng.int(100) >= rules.rare.percent) continue;
    const def = generateRare(rng, `rare-${seed}-${owner + 1}`, rules);
    generated[def.id] = def;
    hands[owner].push({ uid: `p${owner + 1}-rare`, def: def.id, owner });
  }
  return { hands, generated };
}

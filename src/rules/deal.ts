// Dealing each player their pieces for a fight. In the full game pieces come
// from rewards during a run; the prototype deals a fresh set from the pool.

import { makeRng } from './rng';
import type { PieceDef, PieceInstance, Rules } from './types';

/**
 * Each player gets rules.deal[length] different pieces of each length. A player
 * never gets the same piece twice; two players can hold the same piece.
 */
export function dealHands(pool: PieceDef[], rules: Rules, players: number, seed: number): PieceInstance[][] {
  const rng = makeRng(seed);
  const hands: PieceInstance[][] = [];
  for (let owner = 0; owner < players; owner++) {
    const hand: PieceInstance[] = [];
    for (const length of Object.keys(rules.deal).map(Number).sort((a, b) => a - b)) {
      const candidates = pool.filter((p) => p.length === length);
      const want = Math.min(rules.deal[String(length)], candidates.length);
      for (let i = 0; i < want; i++) {
        const pick = candidates.splice(rng.int(candidates.length), 1)[0];
        hand.push({ uid: `p${owner + 1}-${pick.id}`, def: pick.id, owner });
      }
    }
    hands.push(hand);
  }
  return hands;
}

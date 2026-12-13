// A rough balance check. An automated party fights every enemy over many deals: it arranges once for the enemy's
// opening board, and then the rounds play (once a fight begins nothing on the board can change, 2026-12-12).
//
//   npm run sim               (60 deals, 2 players, enemy pieces at 50% strength)
//   npm run sim -- 200 3 70   (200 deals, 3 players, 70% strength)

import { dealAll, makeBoard, pathOf, playRound, startFight } from '../src/rules';
import type { EnemyDef } from '../src/rules';
import { defs as writtenDefs, enemyList, pieceList, rules } from '../src/rules/content';
import { makeBot } from './bot';

const deals = Number(process.argv[2] ?? 60);
const players = Number(process.argv[3] ?? 2);
/** How strong the enemy's pieces are, as a percent of what is written. A run sets this by how far through it the party is. */
const strength = Number(process.argv[4] ?? 50);

function play(enemy: EnemyDef, seed: number) {
  const dealt = dealAll(pieceList, rules, players, seed);
  const defs = { ...writtenDefs, ...dealt.generated };
  const { arrange } = makeBot(defs, rules);
  const options = { seed, foePercent: strength };
  const board = arrange(startFight(makeBoard(rules, dealt.hands), enemy, rules, defs, options), seed);
  let f = startFight(board, enemy, rules, defs, options);
  const reached = new Set(pathOf(board, defs).map((v) => v.uid)).size;
  // Once a fight begins nothing on the board can change (2026-12-12): the rounds just play.
  while (f.result === 'ongoing' && f.round <= 40) f = playRound(f, defs, rules).fight;
  return { won: f.result === 'won', rounds: f.round, health: f.party.health, reached, foe: f.foe.placed.length };
}

const pct = (n: number) => `${Math.round(n * 100)}%`.padStart(4);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0).toFixed(1).padStart(5);

console.log(`${deals} deals, ${players} player(s), enemy pieces at ${strength}% strength\n`);
console.log('enemy             wins  rounds  health left (wins)  pieces reached at start  enemy pieces at the end');
for (const enemy of enemyList) {
  const results = Array.from({ length: deals }, (_, i) => play(enemy, 1000 + i));
  const wins = results.filter((r) => r.won);
  console.log(
    enemy.name.padEnd(16),
    pct(wins.length / deals),
    avg(results.map((r) => r.rounds)),
    '      ',
    avg(wins.map((r) => r.health)),
    '            ',
    avg(results.map((r) => r.reached)),
    `of about ${players * 7}`.padEnd(14),
    avg(results.map((r) => r.foe)),
  );
}

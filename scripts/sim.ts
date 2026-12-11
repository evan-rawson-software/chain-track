// A rough balance check. Two automated parties fight every enemy over many deals:
//  - "static" arranges once for the enemy's opening board and never adjusts;
//  - "adjusting" also spends its adjustments each round on whatever helps most.
// The gap between them shows how much reacting to the enemy's board is worth.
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

function play(enemy: EnemyDef, seed: number, adjusting: boolean) {
  const dealt = dealAll(pieceList, rules, players, seed);
  const defs = { ...writtenDefs, ...dealt.generated };
  const { arrange, react } = makeBot(defs, rules);
  const options = { seed, foePercent: strength };
  const board = arrange(startFight(makeBoard(rules, dealt.hands), enemy, rules, defs, options), seed);
  let f = startFight(board, enemy, rules, defs, options);
  let used = 0;
  const reached = new Set(pathOf(board, defs).map((v) => v.uid)).size;
  while (f.result === 'ongoing' && f.round <= 40) {
    if (adjusting) {
      const before = f.movesLeft.reduce((a, b) => a + b, 0);
      f = react(f);
      used += before - f.movesLeft.reduce((a, b) => a + b, 0);
    }
    f = playRound(f, defs, rules).fight;
  }
  return { won: f.result === 'won', rounds: f.round, health: f.party.health, used, reached, foe: f.foe.placed.length };
}

const pct = (n: number) => `${Math.round(n * 100)}%`.padStart(4);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0).toFixed(1).padStart(5);

console.log(`${deals} deals, ${players} player(s), ${rules.adjustmentsPerRound} adjustments each per round, enemy pieces at ${strength}% strength\n`);
console.log('enemy            party       wins  rounds  health left (wins)  adjustments per round  pieces reached at start  enemy pieces at the end');
for (const enemy of enemyList) {
  for (const adjusting of [false, true]) {
    const results = Array.from({ length: deals }, (_, i) => play(enemy, 1000 + i, adjusting));
    const wins = results.filter((r) => r.won);
    console.log(
      enemy.name.padEnd(16),
      (adjusting ? 'adjusting' : 'static').padEnd(10),
      pct(wins.length / deals),
      avg(results.map((r) => r.rounds)),
      '      ',
      avg(wins.map((r) => r.health)),
      '            ',
      avg(results.map((r) => r.used / Math.max(1, r.rounds))),
      '              ',
      avg(results.map((r) => r.reached)),
      `of about ${players * 7}`.padEnd(14),
      avg(results.map((r) => r.foe)),
    );
  }
}

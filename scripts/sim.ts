// A rough balance check. Two automated parties fight every enemy over many deals:
//  - "static" arranges once for the opening intent and never adjusts;
//  - "adjusting" also spends its adjustments each round on whatever helps most.
// The gap between them shows how much reacting to intents is worth.
//
//   npm run sim            (60 deals, 2 players)
//   npm run sim -- 200 3   (200 deals, 3 players)

import { dealAll, intentFor, makeBoard, playRound, resolveChain, startFight } from '../src/rules';
import type { EnemyDef } from '../src/rules';
import { defs as writtenDefs, enemyList, pieceList, rules } from '../src/rules/content';
import { makeBot } from './bot';

const deals = Number(process.argv[2] ?? 60);
const players = Number(process.argv[3] ?? 2);

function play(enemy: EnemyDef, seed: number, adjusting: boolean) {
  const dealt = dealAll(pieceList, rules, players, seed);
  const defs = { ...writtenDefs, ...dealt.generated };
  const { arrange, react } = makeBot(defs, rules);
  const board = arrange(makeBoard(rules, dealt.hands), enemy, seed);
  let f = startFight(board, enemy, rules);
  let used = 0;
  const intent = intentFor(enemy, 1, board);
  const reached = resolveChain(board, defs, rules, { ...intent, jammed: [], cuts: [] }).length;
  while (f.result === 'ongoing' && f.round <= 40) {
    if (adjusting) {
      const before = f.movesLeft.reduce((a, b) => a + b, 0);
      f = react(f, enemy);
      used += before - f.movesLeft.reduce((a, b) => a + b, 0);
    }
    f = playRound(f, defs, enemy, rules).fight;
  }
  return { won: f.result === 'won', rounds: f.round, health: f.party.health, used, reached };
}

const pct = (n: number) => `${Math.round(n * 100)}%`.padStart(4);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0).toFixed(1).padStart(5);

console.log(`${deals} deals, ${players} player(s), ${rules.adjustmentsPerRound} adjustments each per round\n`);
console.log('enemy            party       wins  rounds  health left (wins)  adjustments per round  pieces reached at start');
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
      `of about ${players * 7}`,
    );
  }
}

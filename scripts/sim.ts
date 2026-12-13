// A rough balance check. An automated party fights every enemy over many deals: it arranges once for the enemy's
// opening board, and then the fight plays to its end (no rounds, and nothing on either board changes, 2026-12-12).
//
//   npm run sim               (60 deals, 2 players, enemy pieces at 50% strength)
//   npm run sim -- 200 3 70   (200 deals, 3 players, 70% strength)

import { dealAll, makeBoard, pathOf, playFight, startFight } from '../src/rules';
import { PIECE_BEAT } from '../src/ui/stage/director';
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
  const f = playFight(startFight(board, enemy, rules, defs, options), defs, rules).fight;
  const reached = new Set(pathOf(board, defs).map((v) => v.uid)).size;
  return { won: f.result === 'won', seconds: ((f.beats ?? 0) * PIECE_BEAT) / 1000, health: f.party.health, reached, foe: f.foe.placed.length };
}

const pct = (n: number) => `${Math.round(n * 100)}%`.padStart(4);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0).toFixed(1).padStart(5);

console.log(`${deals} deals, ${players} player(s), enemy pieces at ${strength}% strength\n`);
console.log('enemy             wins  seconds  health left (wins)  pieces reached at start  enemy pieces');
for (const enemy of enemyList) {
  const results = Array.from({ length: deals }, (_, i) => play(enemy, 1000 + i));
  const wins = results.filter((r) => r.won);
  console.log(
    enemy.name.padEnd(16),
    pct(wins.length / deals),
    avg(results.map((r) => r.seconds)),
    '       ',
    avg(wins.map((r) => r.health)),
    '            ',
    avg(results.map((r) => r.reached)),
    `of about ${players * 7}`.padEnd(14),
    avg(results.map((r) => r.foe)),
  );
}

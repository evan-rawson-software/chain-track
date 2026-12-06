// A rough balance check. Two automated players fight every enemy over many deals:
//  - "static" arranges once for the opening intent and never adjusts;
//  - "adjusting" also spends its adjustments each round on whatever helps most.
// The gap between them shows how much reacting to intents is worth.
//
//   npm run sim            (200 deals, 2 players)
//   npm run sim -- 500 3   (500 deals, 3 players)

import {
  adjust,
  chainTotals,
  dealHands,
  emptyBoard,
  intentFor,
  legalStarts,
  makeRng,
  movePiece,
  playRound,
  resolveChain,
  startFight,
} from '../src/rules';
import type { Adjustment, Board, EnemyDef, Fight } from '../src/rules';
import { defs, enemyList, pieceList, rules } from '../src/rules/content';

const deals = Number(process.argv[2] ?? 200);
const players = Number(process.argv[3] ?? 2);

/** How good a board is against this round's intent, for a party at this health. */
function score(board: Board, enemy: EnemyDef, fight: Pick<Fight, 'round' | 'party' | 'enemy'>): number {
  const intent = intentFor(enemy, fight.round, board);
  const t = chainTotals(resolveChain(board, defs, rules, intent), intent);
  const damage = Math.min(Math.max(0, t.damage - fight.enemy.block), fight.enemy.health);
  if (damage >= fight.enemy.health) return 10000 + damage;
  const thorns = t.hits * intent.thorns;
  const incoming = Math.max(0, intent.attack - t.weaken) + thorns;
  const taken = Math.max(0, incoming - t.block);
  const missing = fight.party.maxHealth - fight.party.health;
  const dying = taken >= fight.party.health ? 500 : 0;
  return damage - 1.5 * taken + 0.8 * Math.min(t.heal, missing) - dying;
}

/** Arrange from scratch: many random fills, keep the best against round 1. */
function arrange(board: Board, enemy: EnemyDef, seed: number): Board {
  const rng = makeRng(seed);
  const fresh = startFight(board, enemy, rules);
  let best = board;
  let bestScore = -Infinity;
  for (let attempt = 0; attempt < 120; attempt++) {
    let b = board;
    const uids = Object.keys(board.pieces);
    for (let i = uids.length - 1; i > 0; i--) {
      const j = rng.int(i + 1);
      [uids[i], uids[j]] = [uids[j], uids[i]];
    }
    for (const uid of uids) {
      const starts = legalStarts(b, defs, uid);
      if (starts.length === 0 || rng.int(6) === 0) continue;
      // Prefer packing left so runs form; sometimes pick anywhere.
      const start = rng.int(3) === 0 ? starts[rng.int(starts.length)] : starts[0];
      const r = movePiece(b, defs, uid, start);
      if (r.ok) b = r.value;
    }
    const s = score(b, enemy, fresh);
    if (s > bestScore) {
      bestScore = s;
      best = b;
    }
  }
  return best;
}

function options(fight: Fight, owner: number): Adjustment[] {
  const out: Adjustment[] = [];
  const mine = Object.values(fight.board.pieces).filter((p) => p.owner === owner);
  const placed = new Set(fight.board.sections[owner].placed.map((p) => p.uid));
  for (const p of mine) {
    for (const start of legalStarts(fight.board, defs, p.uid)) out.push({ kind: 'move', uid: p.uid, start });
    if (placed.has(p.uid)) out.push({ kind: 'bench', uid: p.uid });
    for (const q of mine) if (p.uid < q.uid) out.push({ kind: 'swap', a: p.uid, b: q.uid });
  }
  return out;
}

/** Spend adjustments greedily: best single change, repeated while it helps. */
function react(fight: Fight, enemy: EnemyDef): Fight {
  let f = fight;
  for (;;) {
    let best: Fight | null = null;
    let bestScore = score(f.board, enemy, f);
    for (let owner = 0; owner < players; owner++) {
      if (f.movesLeft[owner] <= 0) continue;
      for (const op of options(f, owner)) {
        const r = adjust(f, defs, op);
        if (!r.ok) continue;
        const s = score(r.value.board, enemy, r.value);
        if (s > bestScore + 0.01) {
          bestScore = s;
          best = r.value;
        }
      }
    }
    if (!best) return f;
    f = best;
  }
}

function play(enemy: EnemyDef, seed: number, adjusting: boolean) {
  const board = arrange(emptyBoard(rules.sectionLength, dealHands(pieceList, rules, players, seed)), enemy, seed);
  let f = startFight(board, enemy, rules);
  let used = 0;
  while (f.result === 'ongoing' && f.round <= 40) {
    if (adjusting) {
      const before = f.movesLeft.reduce((a, b) => a + b, 0);
      f = react(f, enemy);
      used += before - f.movesLeft.reduce((a, b) => a + b, 0);
    }
    f = playRound(f, defs, enemy, rules).fight;
  }
  return { won: f.result === 'won', rounds: f.round, health: f.party.health, used };
}

const pct = (n: number) => `${Math.round(n * 100)}%`.padStart(4);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0).toFixed(1).padStart(5);

console.log(`${deals} deals, ${players} player(s), ${rules.adjustmentsPerRound} adjustments each per round\n`);
console.log('enemy            player      wins  rounds  health left (wins)  adjustments used per round');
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
    );
  }
}

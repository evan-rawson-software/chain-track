// A rough balance check. Two automated parties fight every enemy over many deals:
//  - "static" arranges once for the opening intent and never adjusts;
//  - "adjusting" also spends its adjustments each round on whatever helps most.
// The gap between them shows how much reacting to intents is worth.
//
//   npm run sim            (60 deals, 2 players)
//   npm run sim -- 200 3   (200 deals, 3 players)

import {
  adjust,
  chainTotals,
  dealAll,
  defOf,
  intentFor,
  locate,
  makeBoard,
  makeRng,
  occupancy,
  onBoard,
  OPPOSITE,
  placePiece,
  playRound,
  resolveChain,
  shapeOf,
  startFight,
  STEP,
} from '../src/rules';
import type { Adjustment, Board, Connector, EnemyDef, Fight, Rot, Side } from '../src/rules';
import { defs as writtenDefs, enemyList, pieceList, rules } from '../src/rules/content';

/** The written pieces, plus any rare pieces generated for the deal being played. */
let defs = writtenDefs;

const deals = Number(process.argv[2] ?? 60);
const players = Number(process.argv[3] ?? 2);
const ROTS: Rot[] = [0, 1, 2, 3];

/** How good a board is against this round's intent, for a party at this health. */
function score(board: Board, enemy: EnemyDef, fight: Pick<Fight, 'round' | 'party' | 'enemy'>): number {
  const intent = intentFor(enemy, fight.round, board);
  const t = chainTotals(resolveChain(board, defs, rules, intent), intent);
  const damage = Math.min(Math.max(0, t.damage - fight.enemy.block), fight.enemy.health);
  if (damage >= fight.enemy.health) return 10000 + damage;
  const incoming = Math.max(0, intent.attack - t.weaken) + t.hits * intent.thorns;
  const taken = Math.max(0, incoming - t.block);
  const missing = fight.party.maxHealth - fight.party.health;
  return damage - 1.5 * taken + 0.8 * Math.min(t.heal, missing) - (taken >= fight.party.health ? 500 : 0);
}

interface Opening {
  x: number;
  y: number;
  /** The side of that cell a new piece's connector must be on. */
  side: Side;
  type: Connector | null;
}

/** Empty cells where a new piece's socket could link on: in front of an open tab, or at a source. */
function openings(board: Board): Opening[] {
  const grid = occupancy(board, defs);
  const free = (x: number, y: number) => x >= 0 && y >= 0 && x < board.width && y < board.height && grid[y * board.width + x] === null;
  const out: Opening[] = [];
  for (const s of board.sources) if (free(s.x, s.y)) out.push({ x: s.x, y: s.y, side: s.side, type: null });
  for (const p of onBoard(board, defs)) {
    for (const port of p.ports) {
      if (port.kind !== 'tab') continue;
      const x = port.x + STEP[port.side].dx;
      const y = port.y + STEP[port.side].dy;
      if (free(x, y)) out.push({ x, y, side: OPPOSITE[port.side], type: port.type });
    }
  }
  return out;
}

/** Every way to put this piece so one of its connectors meets an opening. */
function attachments(board: Board, uid: string, at: Opening[]): Adjustment[] {
  const def = defOf(board, defs, uid);
  const out: Adjustment[] = [];
  for (const o of at) {
    for (const rot of ROTS) {
      const shape = shapeOf(def, rot);
      for (const port of shape.ports) {
        if (port.kind !== 'socket' || port.side !== o.side || (o.type !== null && port.type !== o.type)) continue;
        out.push({ kind: 'place', uid, x: o.x - port.x + shape.handle.x, y: o.y - port.y + shape.handle.y, rot });
      }
    }
  }
  return out;
}

/** Arrange from scratch: grow outwards from the source many times, keep the best against round 1. */
function arrange(board: Board, enemy: EnemyDef, seed: number): Board {
  const rng = makeRng(seed);
  const fresh = startFight(board, enemy, rules);
  let best = board;
  let bestScore = -Infinity;
  for (let attempt = 0; attempt < 60; attempt++) {
    let b = board;
    let waiting = Object.keys(board.pieces);
    for (let guard = 0; guard < 60 && waiting.length > 0; guard++) {
      const open = openings(b);
      if (open.length === 0) break;
      const o = open[rng.int(open.length)];
      let placed = false;
      const tryOrder = [...waiting].sort(() => rng.int(3) - 1);
      for (const uid of tryOrder) {
        const options = attachments(b, uid, [o]);
        if (options.length === 0) continue;
        const op = options[rng.int(options.length)];
        if (op.kind !== 'place') continue;
        const r = placePiece(b, defs, uid, op.x, op.y, op.rot);
        if (!r.ok) continue;
        b = r.value;
        waiting = waiting.filter((u) => u !== uid);
        placed = true;
        break;
      }
      if (!placed && rng.int(4) === 0) break;
    }
    const s = score(b, enemy, fresh);
    if (s > bestScore) {
      bestScore = s;
      best = b;
    }
  }
  return best;
}

/** Every single adjustment open to the party, with the fight it leads to and its score. */
function options(f: Fight, enemy: EnemyDef): { fight: Fight; score: number }[] {
  const out: { fight: Fight; score: number }[] = [];
  for (const piece of Object.values(f.board.pieces)) {
    if (f.movesLeft[piece.owner] <= 0) continue;
    // Look for openings with this piece lifted, so it can also be turned or re-seated where it is.
    const here = locate(f.board, piece.uid);
    const lifted: Board = here ? { ...f.board, placed: f.board.placed.filter((q) => q.uid !== piece.uid) } : f.board;
    const ops: Adjustment[] = attachments(f.board, piece.uid, openings(lifted));
    if (here) ops.push({ kind: 'bench', uid: piece.uid });
    for (const op of ops) {
      const r = adjust(f, defs, op);
      if (r.ok) out.push({ fight: r.value, score: score(r.value.board, enemy, r.value) });
    }
  }
  return out.sort((x, y) => y.score - x.score);
}

/**
 * Spend adjustments: look two changes ahead from the eight most promising
 * first changes, take the best line found, and repeat while it helps.
 */
function react(fight: Fight, enemy: EnemyDef): Fight {
  let f = fight;
  for (;;) {
    let best: Fight | null = null;
    let bestScore = score(f.board, enemy, f) + 0.01;
    for (const first of options(f, enemy).slice(0, 8)) {
      if (first.score > bestScore) {
        bestScore = first.score;
        best = first.fight;
      }
      const second = options(first.fight, enemy)[0];
      if (second && second.score > bestScore) {
        bestScore = second.score;
        best = second.fight;
      }
    }
    if (!best) return f;
    f = best;
  }
}

function play(enemy: EnemyDef, seed: number, adjusting: boolean) {
  const dealt = dealAll(pieceList, rules, players, seed);
  defs = { ...writtenDefs, ...dealt.generated };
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

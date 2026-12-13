// The automated party used by the balance checks. It is not clever: it grows an
// arrangement outwards from the spark's entry many times and keeps the best, and
// in a fight it tries single adjustments and pairs of them.

import {
  adjust,
  clash,
  defOf,
  locate,
  makeRng,
  occupancy,
  onBoard,
  OPPOSITE,
  pathOf,
  placePiece,
  shapeOf,
  STEP,
} from '../src/rules';
import type { Adjustment, Board, Connector, Defs, Fight, Rot, Rules, Side } from '../src/rules';

const ROTS: Rot[] = [0, 1, 2, 3];

interface Opening {
  x: number;
  y: number;
  /** The side of that cell a new piece's connector must be on. */
  side: Side;
  type: Connector | null;
}

export function makeBot(defs: Defs, rules: Rules) {
  /**
   * How good a board is against the enemy's board this round: it plays the
   * round and weighs the damage done against the damage taken. Of two boards
   * that come out the same, the one whose spark reaches more pieces is better,
   * so a round where nothing lands still leads somewhere.
   */
  function score(board: Board, fight: Fight): number {
    const c = clash({ ...fight, board }, defs, rules);
    const damage = fight.enemy.health - c.enemyHealth;
    if (c.result === 'won') return 50000 + damage;
    const taken = fight.party.health - c.partyHealth;
    const reached = new Set(pathOf(board, defs).map((v) => v.uid)).size;
    return damage - 1.5 * taken - (c.result === 'lost' ? 2500 : 0) + 0.5 * reached;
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

  /** Room to build on: the free cells that can be reached from each open tab. Used when pieces will not be movable later. */
  function room(board: Board): number {
    const grid = occupancy(board, defs);
    let total = 0;
    for (const o of openings(board)) {
      if (o.type === null) continue;
      const seen = new Set([o.y * board.width + o.x]);
      const queue = [[o.x, o.y]];
      while (queue.length > 0 && seen.size < 12) {
        const [x, y] = queue.pop()!;
        for (const side of ['N', 'E', 'S', 'W'] as Side[]) {
          const [nx, ny] = [x + STEP[side].dx, y + STEP[side].dy];
          const i = ny * board.width + nx;
          if (nx < 0 || ny < 0 || nx >= board.width || ny >= board.height || grid[i] !== null || seen.has(i)) continue;
          seen.add(i);
          queue.push([nx, ny]);
        }
      }
      total += seen.size;
    }
    return Math.min(180, total * 10);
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

  /**
   * Arrange from scratch for the fight about to start: grow outwards from the source many times, keep the best
   * against round 1. With `careless`, grow once and keep that, whatever it scores (the choice report's careless arranger).
   */
  function arrange(fresh: Fight, seed: number, fixed: string[] = [], keepOpen = false, careless = false): Board {
    const rng = makeRng(seed);
    const board = fresh.board;
    // Pieces that cannot be moved stay; the rest are lifted and placed afresh.
    const start: Board = {
      ...board,
      placed: board.placed.filter((p) => fixed.includes(p.uid)),
      benches: board.benches.map((bench, owner) => [...bench, ...board.placed.filter((p) => !fixed.includes(p.uid) && board.pieces[p.uid].owner === owner).map((p) => p.uid)]),
    };
    let best = board;
    let bestScore = score(board, fresh) + (keepOpen ? room(board) : 0);
    for (let attempt = 0; attempt < (careless ? 1 : 60); attempt++) {
      let b = start;
      let waiting = Object.keys(board.pieces).filter((uid) => !fixed.includes(uid));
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
      // When pieces cannot be moved later, an arrangement with open tabs to build on is worth more.
      const s = score(b, fresh) + (keepOpen ? room(b) : 0);
      if (s > bestScore || careless) {
        bestScore = s;
        best = b;
      }
    }
    return best;
  }

  /** Every single adjustment open to the party, with the fight it leads to and its score. */
  function options(f: Fight, keepOpen: boolean): { op: Adjustment; fight: Fight; score: number }[] {
    const out: { op: Adjustment; fight: Fight; score: number }[] = [];
    for (const piece of Object.values(f.board.pieces)) {
      if (f.movesLeft[piece.owner] <= 0) continue;
      // Look for openings with this piece lifted, so it can also be turned or re-seated where it is.
      const here = locate(f.board, piece.uid);
      const lifted: Board = here ? { ...f.board, placed: f.board.placed.filter((q) => q.uid !== piece.uid) } : f.board;
      const ops: Adjustment[] = attachments(f.board, piece.uid, openings(lifted));
      if (here) ops.push({ kind: 'bench', uid: piece.uid });
      for (const op of ops) {
        const r = adjust(f, defs, op);
        if (r.ok) out.push({ op, fight: r.value, score: score(r.value.board, r.value) + (keepOpen ? room(r.value.board) : 0) });
      }
    }
    return out.sort((x, y) => y.score - x.score);
  }

  /**
   * Spend adjustments: look two changes ahead from the eight most promising
   * first changes, take the best line found, and repeat while it helps.
   */
  function react(fight: Fight, keepOpen = false): Fight {
    return reactSteps(fight, keepOpen).fight;
  }

  /** As `react`, with the adjustments it made, in order, so they can be played as actions. */
  function reactSteps(fight: Fight, keepOpen = false): { fight: Fight; ops: Adjustment[] } {
    let f = fight;
    const ops: Adjustment[] = [];
    for (;;) {
      let best: { fight: Fight; ops: Adjustment[] } | null = null;
      let bestScore = score(f.board, f) + (keepOpen ? room(f.board) : 0) + 0.01;
      for (const first of options(f, keepOpen).slice(0, 8)) {
        if (first.score > bestScore) {
          bestScore = first.score;
          best = { fight: first.fight, ops: [first.op] };
        }
        const second = options(first.fight, keepOpen)[0];
        if (second && second.score > bestScore) {
          bestScore = second.score;
          best = { fight: second.fight, ops: [first.op, second.op] };
        }
      }
      if (!best) return { fight: f, ops };
      f = best.fight;
      ops.push(...best.ops);
    }
  }

  return { score, arrange, react, reactSteps, openings, attachments };
}

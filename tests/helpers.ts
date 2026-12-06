import { makeBoard, placePiece } from '../src/rules';
import type { Board, Defs, Effect, PieceDef, PieceInstance, Port, Rot, Rules, Side } from '../src/rules';

export const testRules: Rules = {
  boardWidth: 8,
  rowsBase: 2,
  rowsPerPlayer: 2,
  adjustmentsPerRound: 2,
  chargePercent: 20,
  partyHealthPerPlayer: 30,
  deal: { '1': 3, '2': 2, '3': 1, '4': 1 },
};

const port = (x: number, y: number, side: Side, type: string): Port => ({ x, y, side, type }) as Port;
const piece = (id: string, cells: [number, number][], ports: Port[], effects: Effect[], anchor = false): PieceDef => ({
  id,
  name: id,
  cells,
  ports,
  effects,
  anchor,
});
const ONE: [number, number][] = [[0, 0]];
const straight = (a: string, b: string) => [port(0, 0, 'W', a), port(0, 0, 'E', b)];

/** A small fixed set, so tests do not move when the real content is tuned. */
export const testDefs: Defs = Object.fromEntries(
  [
    piece('ee', ONE, straight('ember', 'ember'), [{ kind: 'damage', amount: 10 }]),
    piece('et', ONE, straight('ember', 'tide'), [{ kind: 'damage', amount: 10 }]),
    piece('tt', ONE, straight('tide', 'tide'), [{ kind: 'block', amount: 10 }]),
    piece('blk', ONE, straight('ember', 'ember'), [{ kind: 'block', amount: 10 }]),
    piece('bend', ONE, [port(0, 0, 'W', 'ember'), port(0, 0, 'S', 'ember')], [{ kind: 'damage', amount: 10 }]),
    piece('fork', ONE, [port(0, 0, 'W', 'ember'), port(0, 0, 'N', 'ember'), port(0, 0, 'S', 'ember')], [{ kind: 'damage', amount: 10 }]),
    piece('up', ONE, [port(0, 0, 'S', 'ember'), port(0, 0, 'E', 'ember')], [{ kind: 'damage', amount: 10 }]),
    piece('end', ONE, [port(0, 0, 'W', 'ember')], [{ kind: 'damage', amount: 10 }]),
    piece('bar', [[0, 0], [1, 0]], [port(0, 0, 'W', 'ember'), port(1, 0, 'E', 'ember')], [{ kind: 'damage', amount: 10 }]),
    piece('ell', [[0, 0], [1, 0], [1, 1]], [port(0, 0, 'W', 'ember'), port(1, 1, 'S', 'ember')], [{ kind: 'damage', amount: 5, hits: 3 }]),
    piece('amp', ONE, straight('ember', 'ember'), [{ kind: 'charge', amount: 2 }]),
    piece('anchor', ONE, straight('ember', 'ember'), [{ kind: 'damage', amount: 10 }], true),
    piece('heal', ONE, straight('ember', 'ember'), [{ kind: 'heal', amount: 10 }]),
    piece('weak', ONE, straight('ember', 'ember'), [{ kind: 'weaken', amount: 10 }]),
  ].map((p) => [p.id, p]),
);

/**
 * Build a board for `players` from entries like "ee@0,1", "bend#2@3,1:1" or "2.tt":
 *   [player.]name[@x,y[:turns]]
 * The name is the uid; the part before "#" is the piece. With no "@" the piece
 * starts on its owner's bench. x,y is where the piece's handle goes.
 * One player: 8 by 4, spark enters at 0,1. Two players: 8 by 6, spark enters at 0,2.
 */
export function board(players: number, entries: string[], defs: Defs = testDefs): Board {
  const hands: PieceInstance[][] = Array.from({ length: players }, () => []);
  const todo: { uid: string; x: number; y: number; rot: Rot }[] = [];
  for (const entry of entries) {
    const m = /^(?:(\d)\.)?([^@]+)(?:@(\d+),(\d+)(?::(\d))?)?$/.exec(entry);
    if (!m) throw new Error(`Bad test entry ${entry}`);
    const owner = m[1] ? Number(m[1]) - 1 : 0;
    const uid = m[2];
    hands[owner].push({ uid, def: uid.split('#')[0], owner });
    if (m[3] !== undefined) todo.push({ uid, x: Number(m[3]), y: Number(m[4]), rot: Number(m[5] ?? 0) as Rot });
  }
  let b = makeBoard(testRules, hands);
  for (const t of todo) {
    const r = placePiece(b, defs, t.uid, t.x, t.y, t.rot);
    if (!r.ok) throw new Error(`Bad test layout: ${r.reason}`);
    b = r.value;
  }
  return b;
}

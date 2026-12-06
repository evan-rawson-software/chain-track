import { emptyBoard, movePiece } from '../src/rules';
import type { Board, Defs, PieceDef, PieceInstance, Rules } from '../src/rules';

export const testRules: Rules = {
  sectionLength: 8,
  adjustmentsPerRound: 2,
  chargePercent: 20,
  partyHealthPerPlayer: 30,
  deal: { '1': 4, '2': 2, '3': 1 },
};

const piece = (id: string, length: number, left: string, right: string, effects: PieceDef['effects'], anchor = false): PieceDef =>
  ({ id, name: id, length, left, right, effects, anchor }) as PieceDef;

/** A small fixed set, so tests do not move when the real content is tuned. */
export const testDefs: Defs = Object.fromEntries(
  [
    piece('ee', 1, 'ember', 'ember', [{ kind: 'damage', amount: 10 }]),
    piece('et', 1, 'ember', 'tide', [{ kind: 'damage', amount: 10 }]),
    piece('tt', 1, 'tide', 'tide', [{ kind: 'block', amount: 10 }]),
    piece('te', 1, 'tide', 'ember', [{ kind: 'block', amount: 10 }]),
    piece('ee2', 2, 'ember', 'ember', [{ kind: 'damage', amount: 10 }]),
    piece('ee3', 3, 'ember', 'ember', [{ kind: 'damage', amount: 5, hits: 3 }]),
    piece('amp', 1, 'ember', 'ember', [{ kind: 'charge', amount: 2 }]),
    piece('anchor', 2, 'ember', 'ember', [{ kind: 'damage', amount: 10 }], true),
    piece('heal', 1, 'ember', 'ember', [{ kind: 'heal', amount: 10 }]),
    piece('weak', 1, 'ember', 'ember', [{ kind: 'weaken', amount: 10 }]),
  ].map((p) => [p.id, p]),
);

/**
 * Build a board from a layout per player, e.g. [['ee@0', 'ee#2@1', 'tt']]:
 * "def@slot" is placed at that local slot, a bare "def" goes on the bench.
 * A second copy of a piece is written "def#2". The uid is "<player>:<def>" or
 * "<player>:<def>#2".
 */
export function board(layout: string[][], defs: Defs = testDefs, sectionLength = 8): Board {
  const hands: PieceInstance[][] = [];
  const todo: { uid: string; start: number }[] = [];
  layout.forEach((entries, owner) => {
    hands.push(
      entries.map((entry) => {
        const [name, at] = entry.split('@');
        const uid = `${owner}:${name}`;
        if (at !== undefined) todo.push({ uid, start: Number(at) });
        return { uid, def: name.split('#')[0], owner };
      }),
    );
  });
  let b = emptyBoard(sectionLength, hands);
  for (const t of todo) {
    const r = movePiece(b, defs, t.uid, t.start);
    if (!r.ok) throw new Error(`Bad test layout: ${r.reason}`);
    b = r.value;
  }
  return b;
}

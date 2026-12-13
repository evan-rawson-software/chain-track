import { describe, expect, it } from 'vitest';
import { benchPiece, findProblem, growBoard, handleOf, legalSpots, linksOf, locate, makeBoard, occupancy, pathOf, placePiece, rowsGainedBy, shapeOf } from '../src/rules';
import { board, testDefs as defs, testRules as rules } from './helpers';

const at = (b: ReturnType<typeof board>, x: number, y: number) => occupancy(b, defs)[y * b.width + x];

describe('shapes', () => {
  it('turns a piece a quarter turn clockwise, cells and connector squares together', () => {
    // ell is  S X   with a socket square on its first cell and a tab square on its last.
    //           T
    const turned = shapeOf(defs.ell, 1);
    expect(turned.cells).toEqual([{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]);
    expect(turned.ports).toEqual([
      { x: 1, y: 0, type: 'ember', kind: 'socket' },
      { x: 0, y: 1, type: 'ember', kind: 'tab' },
    ]);
    expect(turned.handle).toEqual({ x: 1, y: 0 });
  });

  it('keeps the cell count and comes back after four turns', () => {
    for (const rot of [0, 1, 2, 3] as const) expect(shapeOf(defs.ell, rot).cells).toHaveLength(3);
    // Half way round, the bar's socket square is at its east end and its tab square at the west.
    expect(shapeOf(defs.bar, 2).ports.map((p) => [p.kind, p.x, p.y])).toEqual([['socket', 2, 0], ['tab', 0, 0]]);
  });
});

describe('placing pieces', () => {
  it('places a piece from the bench by its handle', () => {
    const r = placePiece(board(1, ['ell']), defs, 'ell', 2, 1, 0);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(at(r.value, 2, 1)).toBe('ell');
      expect(at(r.value, 3, 1)).toBe('ell');
      expect(at(r.value, 3, 2)).toBe('ell');
      expect(r.value.benches[0]).toEqual([]);
      expect(handleOf(r.value, defs, 'ell')).toEqual({ x: 2, y: 1 });
    }
  });

  it('places a turned piece with its handle on the chosen cell', () => {
    const r = placePiece(board(1, ['ell']), defs, 'ell', 4, 0, 1);
    expect(r.ok && [at(r.value, 4, 0), at(r.value, 4, 1), at(r.value, 3, 1)]).toEqual(['ell', 'ell', 'ell']);
  });

  it('refuses a piece that would hang off the board', () => {
    const b = board(1, ['bar']);
    expect(placePiece(b, defs, 'bar', 10, 0, 0).ok).toBe(false);
    expect(placePiece(b, defs, 'bar', 9, 0, 0).ok).toBe(true);
    expect(placePiece(b, defs, 'bar', 0, 3, 1).ok).toBe(false);
  });

  it('refuses a piece that overlaps another', () => {
    const r = placePiece(board(1, ['bar@2,1', 'ee']), defs, 'ee', 3, 1, 0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/overlaps/);
  });

  it('never changes the board it was given', () => {
    const b = board(1, ['ee@0,1', 'tt']);
    const before = JSON.stringify(b);
    placePiece(b, defs, 'ee', 4, 2, 1);
    placePiece(b, defs, 'tt', 5, 0, 0);
    benchPiece(b, defs, 'ee');
    expect(JSON.stringify(b)).toBe(before);
  });

  it('benches a piece', () => {
    const r = benchPiece(board(1, ['ee@0,1']), defs, 'ee');
    expect(r.ok && r.value.benches[0]).toEqual(['ee']);
    expect(r.ok && locate(r.value, 'ee')).toBeNull();
  });
});

describe('tabs and sockets as whole squares (the owner\'s decision, 2026-12-13)', () => {
  const links = (b: ReturnType<typeof board>) => linksOf(b, defs).map((l) => `${l.from}>${l.to}`).sort();

  it('links a tab square to a socket square of the same colour beside it, one way', () => {
    // et's blue tab square at 1,1 is beside tt's blue socket square at 2,1.
    const b = board(1, ['et@0,1', 'tt@2,1']);
    expect(findProblem(b, defs)).toBeNull();
    expect(links(b)).toEqual(['et>tt']);
    expect(linksOf(b, defs)[0]).toEqual({ from: 'et', to: 'tt', x: 1, y: 1, side: 'E' });
  });

  it('links side to side in any direction: above, below, either side', () => {
    // ee's tab square at 1,1; an ee below it, turned so its socket square is at 1,2.
    expect(links(board(1, ['ee@0,1', 'ee#2@1,2']))).toEqual(['ee>ee#2']);
    // And one above it, at 1,0.
    expect(links(board(1, ['ee@0,1', 'ee#2@1,0']))).toEqual(['ee>ee#2']);
    // Corner to corner is not beside: no link.
    expect(links(board(1, ['ee@0,1', 'ee#2@2,2']))).toEqual([]);
  });

  it('feeds every socket square beside a tab square: the spark splits to all of them', () => {
    // ee's tab square at 1,1 has sockets beside it at 2,1, 1,0 and 1,2.
    const b = board(1, ['ee@0,1', 'ee#2@2,1', 'end@1,0', 'end#2@1,2']);
    expect(links(b)).toEqual(['ee>ee#2', 'ee>end', 'ee>end#2']);
    expect(pathOf(b, defs).map((v) => v.uid)).toEqual(['ee', 'end', 'ee#2', 'end#2']);
  });

  it('never refuses a piece for its connectors: a tab beside another colour, a tab or a plain square feeds nothing', () => {
    // ee's red tab square beside tt's blue socket square.
    const r = placePiece(board(1, ['ee@0,1', 'tt']), defs, 'tt', 2, 1, 0);
    expect(r.ok).toBe(true);
    if (r.ok) expect(links(r.value)).toEqual([]);
    // A tab square beside another tab square.
    const tabs = placePiece(board(1, ['ee@0,1', 'tabs']), defs, 'tabs', 2, 1, 0);
    expect(tabs.ok && links(tabs.value)).toEqual([]);
    // A tab square beside a plain square: bar's middle cell, at 2,1.
    expect(links(board(1, ['ee@0,1', 'bar@2,0:1']))).toEqual([]);
  });

  it('lets a tab square lie against the edge of the board', () => {
    const r = placePiece(board(1, ['ee']), defs, 'ee', 10, 1, 0);
    expect(r.ok).toBe(true);
    if (r.ok) expect(linksOf(r.value, defs)).toEqual([]);
    expect(placePiece(board(1, ['ee']), defs, 'ee', 11, 1, 2).ok).toBe(true);
  });

  it('never links a piece to itself', () => {
    // A tab square beside its own socket square.
    expect(links(board(1, ['ee@0,1']))).toEqual([]);
  });

  it('lets two socket squares lie side by side, with no link', () => {
    expect(links(board(1, ['end@2,1', 'end#2@3,1']))).toEqual([]);
  });

  it('links after a turn brings a tab square beside a socket square', () => {
    // bend's tab square is below its socket square. Three turns put it east of the socket square: bend at 0,1 has its
    // tab square at 1,1, beside ee's socket square at 2,1.
    expect(links(board(1, ['ee@2,1', 'bend@0,1:3']))).toEqual(['bend>ee']);
  });

  it('links pieces of different players on the shared board', () => {
    const b = board(2, ['ee@0,2', '2.ee#2@2,2']);
    expect(b.pieces['ee#2'].owner).toBe(1);
    expect(linksOf(b, defs)).toHaveLength(1);
  });

  it('lists the cells where a piece may go: anywhere it fits and overlaps nothing', () => {
    const spots = legalSpots(board(1, ['ee@3,1', 'tt']), defs, 'tt', 0);
    const has = (x: number, y: number) => spots.some((s) => s.x === x && s.y === y);
    expect(has(3, 1)).toBe(false); // taken
    expect(has(2, 1)).toBe(false); // would overlap
    expect(has(5, 1)).toBe(true); // beside ee's tab square, of another colour: no link, and allowed
    expect(has(10, 2)).toBe(true); // its tab square against the edge of the board
    expect(has(11, 2)).toBe(false); // off the board
    expect(spots).toHaveLength(11 * 4 - 3);
  });
});

describe('the board for a party', () => {
  const hands = (n: number) => Array.from({ length: n }, () => []);
  it('grows by two rows per player and has a bench each', () => {
    expect([1, 2, 3, 4].map((n) => makeBoard(rules, hands(n)).height)).toEqual([4, 6, 8, 10]);
    expect(makeBoard(rules, hands(3)).benches).toHaveLength(3);
  });

  it('has one spark source for one or two players and two for more', () => {
    expect(makeBoard(rules, hands(1)).sources).toEqual([{ x: 0, y: 1, side: 'W' }]);
    expect(makeBoard(rules, hands(2)).sources).toEqual([{ x: 0, y: 2, side: 'W' }]);
    expect(makeBoard(rules, hands(4)).sources.map((s) => s.y)).toEqual([2, 7]);
  });
  it('can have rows gained in a run: added at the bottom, with the spark entering where it did', () => {
    for (const n of [1, 2, 3, 4]) {
      const plain = makeBoard(rules, hands(n));
      for (const gained of [1, 2]) {
        const tall = makeBoard(rules, hands(n), gained);
        expect([tall.width, tall.height, tall.sources]).toEqual([plain.width, plain.height + gained, plain.sources]);
        expect(rowsGainedBy(tall, rules, n)).toBe(gained);
      }
    }
  });

  it('grows by rows at the bottom, leaving every piece and entry where it was', () => {
    let b = makeBoard(rules, [[{ uid: 'a', def: 'ee', owner: 0 }, { uid: 'b', def: 'ee', owner: 0 }]]);
    const put = placePiece(b, defs, 'a', 0, 1, 0);
    if (!put.ok) throw new Error(put.reason);
    b = put.value;
    const grown = growBoard(b, 1);
    expect([grown.height, grown.sources, grown.placed, grown.benches]).toEqual([b.height + 1, b.sources, b.placed, b.benches]);
    expect(pathOf(grown, defs)).toEqual(pathOf(b, defs));
    expect(pathOf(grown, defs)).toHaveLength(1);
    expect(b.height).toBe(4);
    // The new row takes pieces like any other, and a piece there can link up.
    expect(placePiece(grown, defs, 'b', 3, 4, 0).ok).toBe(true);
    expect(placePiece(b, defs, 'b', 3, 4, 0).ok).toBe(false);
    expect(growBoard(b, 0)).toBe(b);
  });
});

import { describe, expect, it } from 'vitest';
import { benchPiece, findProblem, growBoard, handleOf, legalSpots, linksOf, locate, makeBoard, occupancy, pathOf, placePiece, rowsGainedBy, shapeOf } from '../src/rules';
import { board, testDefs as defs, testRules as rules } from './helpers';

const at = (b: ReturnType<typeof board>, x: number, y: number) => occupancy(b, defs)[y * b.width + x];

describe('shapes', () => {
  it('turns a piece a quarter turn clockwise, cells and connectors together', () => {
    // ell is  X X   with connectors west of the first cell and south of the last.
    //           X
    const turned = shapeOf(defs.ell, 1);
    expect(turned.cells).toEqual([{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]);
    expect(turned.ports).toEqual([
      { x: 1, y: 0, side: 'N', type: 'ember', kind: 'socket' },
      { x: 0, y: 1, side: 'W', type: 'ember', kind: 'tab' },
    ]);
    expect(turned.handle).toEqual({ x: 1, y: 0 });
  });

  it('keeps the cell count and comes back after four turns', () => {
    for (const rot of [0, 1, 2, 3] as const) expect(shapeOf(defs.ell, rot).cells).toHaveLength(3);
    expect(shapeOf(defs.bar, 2).ports.map((p) => p.side).sort()).toEqual(['E', 'W']);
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
    expect(placePiece(b, defs, 'bar', 7, 0, 0).ok).toBe(false);
    expect(placePiece(b, defs, 'bar', 5, 0, 0).ok).toBe(true);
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

describe('tabs and sockets', () => {
  const links = (b: ReturnType<typeof board>) => linksOf(b, defs).map((l) => `${l.from}>${l.to}`).sort();

  it('links two pieces where a tab sits in a socket of the same shape', () => {
    const b = board(1, ['et@0,1', 'tt@1,1']);
    expect(findProblem(b, defs)).toBeNull();
    expect(links(b)).toEqual(['et>tt', 'tt>et']);
  });

  it('refuses a tab against a socket of another shape', () => {
    const r = placePiece(board(1, ['ee@0,1', 'tt']), defs, 'tt', 1, 1, 0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("ee's red tab does not fit tt's blue socket.");
    // The same refusal when the socket is the piece being placed second.
    const second = placePiece(board(1, ['tt@1,1', 'ee']), defs, 'ee', 0, 1, 0);
    expect(second.ok).toBe(false);
    // Players read the connector by its colour, never by its id.
    if (!second.ok) expect(second.reason).toBe("ee's red tab does not fit tt's blue socket.");
  });

  it('refuses a tab against another tab', () => {
    const r = placePiece(board(1, ['ee@2,1', 'tabs']), defs, 'tabs', 3, 1, 0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/A tab needs a socket/);
  });

  it('lets a tab face a flat side of another piece: the spark goes no further that way (the owner\'s rule, 2026-12-12)', () => {
    // "end" has a socket on the west and is flat everywhere else, so come at it from the east.
    const r = placePiece(board(1, ['end@2,1', 'tabs']), defs, 'tabs', 3, 1, 0);
    expect(r.ok).toBe(true);
    if (r.ok) expect(linksOf(r.value, defs).filter((l) => l.from === 'tabs')).toEqual([]);
  });

  it('lets a tab face the edge of the board', () => {
    const r = placePiece(board(1, ['ee']), defs, 'ee', 7, 1, 0);
    expect(r.ok).toBe(true);
    if (r.ok) expect(linksOf(r.value, defs)).toEqual([]);
    // Turned half way round, the tab points inwards and the socket faces the wall, which is fine too.
    expect(placePiece(board(1, ['ee']), defs, 'ee', 7, 1, 2).ok).toBe(true);
  });

  it('lets a flat side be put down in front of a tab that faced an empty cell', () => {
    // ee's tab faces the empty cell east of it; then "end" is put in that cell with its flat side to the tab.
    const first = board(1, ['ee@3,1', 'end']);
    expect(findProblem(first, defs)).toBeNull();
    // "end" turned half way round has its socket on the east and is flat on the west, where ee's tab is.
    const r = placePiece(first, defs, 'end', 4, 1, 2);
    expect(r.ok).toBe(true);
    if (r.ok) expect(links(r.value)).toEqual([]);
  });

  it('lets a tab point at an empty cell', () => {
    expect(findProblem(board(1, ['ee@3,1']), defs)).toBeNull();
  });

  it('lets a socket face a flat edge or another socket, with no link', () => {
    // ee#2's socket faces the flat east side of "end".
    expect(links(board(1, ['end@2,1', 'ee#2@3,1']))).toEqual([]);
    // Two sockets face each other: "end", and "end" turned half way round.
    expect(links(board(1, ['end@3,1', 'end#2@2,1:2']))).toEqual([]);
    // Plain edges touching, one piece above the other.
    expect(links(board(1, ['ee@2,1', 'tt@2,0']))).toEqual([]);
  });

  it('links after a turn brings a tab into a socket', () => {
    // bend has a west socket and a south tab. Three turns put the tab on the east.
    expect(links(board(1, ['ee@1,1', 'bend@0,1:3']))).toEqual(['bend>ee', 'ee>bend']);
  });

  it('links pieces of different players on the shared board', () => {
    const b = board(2, ['ee@0,2', '2.ee#2@1,2']);
    expect(b.pieces['ee#2'].owner).toBe(1);
    expect(linksOf(b, defs)).toHaveLength(2);
  });

  it('lists the cells where a piece may go', () => {
    const spots = legalSpots(board(1, ['ee@3,1', 'tt']), defs, 'tt', 0);
    const has = (x: number, y: number) => spots.some((s) => s.x === x && s.y === y);
    expect(has(3, 1)).toBe(false); // taken
    expect(has(2, 1)).toBe(false); // its tide tab would meet an ember socket
    expect(has(4, 1)).toBe(false); // an ember tab would meet its tide socket
    expect(has(7, 2)).toBe(true); // its tab faces the edge of the board, which is allowed (2026-12-12)
    expect(has(3, 0)).toBe(true); // plain edges touch
    expect(spots).toHaveLength(8 * 4 - 3);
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

import { describe, expect, it } from 'vitest';
import { baseOf, changeFoe, defOf, findProblem, foePool, makeBoard, makeFoe, onBoard, pathOf, playRound, portCounts, startFight } from '../src/rules';
import type { Board } from '../src/rules';
import { board, testDefs as defs, testEnemy, testRules } from './helpers';

const enemy = testEnemy(1000, 3);
const pool = foePool(enemy);
const reached = (b: Board) => new Set(pathOf(b, defs).map((v) => v.uid)).size;
const own = (b: Board) => b.placed.filter((p) => defOf(b, defs, p.uid).enemy === enemy.id).length;
/** The pieces on a board, where they stand and their connectors, whatever their copies are called. */
const layout = (b: Board) => JSON.stringify(onBoard(b, defs).map((p) => JSON.stringify([baseOf(p.def.id), p.cells, p.ports])).sort());
const seeds = Array.from({ length: 25 }, (_, i) => (i + 1) * 101);

describe("the enemy's opening board", () => {
  it('is the same size as the party\'s, with the spark entering at the same places', () => {
    for (const players of [1, 2, 3, 4]) {
      const foe = makeFoe(enemy, defs, testRules, players, 7);
      const theirs = board(players, []);
      expect([foe.width, foe.height, foe.sources]).toEqual([theirs.width, theirs.height, theirs.sources]);
    }
  });

  it('is the size of the party\'s board after rows are gained in a run, with the entries where they were', () => {
    for (const players of [1, 2, 3, 4]) {
      for (const gained of [0, 1, 2]) {
        const foe = makeFoe(enemy, defs, testRules, players, 7, [], undefined, gained);
        const theirs = makeBoard(testRules, Array.from({ length: players }, () => []), gained);
        expect([foe.width, foe.height, foe.sources]).toEqual([theirs.width, theirs.height, theirs.sources]);
      }
    }
  });

  it('can be laid out and keeps changing at every height a run reaches', () => {
    const rules = { ...testRules, foe: { ...testRules.foe, changesPerRound: 1, movePercent: 35 } };
    for (const gained of [1, 2]) {
      for (const players of [1, 4]) {
        for (const seed of seeds.slice(0, 6)) {
          let foe = makeFoe(enemy, defs, rules, players, seed, [], undefined, gained);
          expect(foe.placed.length).toBe(enemy.pieces + rules.foe.piecesPerExtraPlayer * (players - 1));
          expect(findProblem(foe, defs)).toBeNull();
          expect(reached(foe)).toBe(foe.placed.length);
          for (let round = 1; round <= 6; round++) {
            const next = changeFoe(foe, defs, pool, rules, players, seed, round);
            expect(next.changed.length).toBeGreaterThan(0);
            expect(next.board.height).toBe(foe.height);
            expect(findProblem(next.board, defs)).toBeNull();
            foe = next.board;
          }
        }
      }
    }
  });

  it('holds the number of pieces the enemy starts with, and more for a bigger party', () => {
    expect([1, 2, 4].map((n) => makeFoe(enemy, defs, testRules, n, 7).placed.length)).toEqual([3, 5, 9]);
  });

  it('is a legal arrangement with every piece on the spark\'s path', () => {
    for (const seed of seeds) {
      for (const players of [1, 3]) {
        const foe = makeFoe(enemy, defs, testRules, players, seed);
        expect(findProblem(foe, defs)).toBeNull();
        expect(reached(foe)).toBe(foe.placed.length);
      }
    }
  });

  it('always has one of the pieces only that enemy has, and never two of the same one', () => {
    for (const seed of seeds) expect(own(makeFoe(enemy, defs, testRules, 2, seed))).toBe(1);
  });

  it('is built only from the enemy\'s set, of copies kept on the board with the counts of the pieces they copy', () => {
    for (const seed of seeds) {
      const foe = makeFoe(enemy, defs, testRules, 2, seed);
      for (const p of foe.placed) {
        const copy = defOf(foe, defs, p.uid);
        expect(pool).toContain(baseOf(copy.id));
        expect(copy.base).toBe(baseOf(copy.id));
        expect(foe.defs![copy.id]).toBe(copy);
        expect(portCounts(copy)).toEqual(portCounts(defs[baseOf(copy.id)]));
      }
      // Nothing is kept for a piece that is not on the board.
      expect(Object.keys(foe.defs!).sort()).toEqual(foe.placed.map((p) => foe.pieces[p.uid].def).sort());
    }
  });

  it('rolls its copies to fit: the test pieces are written all ember, and its board mixes shapes', () => {
    const types = new Set(seeds.flatMap((seed) => onBoard(makeFoe(enemy, defs, testRules, 2, seed), defs).flatMap((p) => p.ports.map((port) => port.type))));
    expect([...types].sort()).toEqual(['ember', 'gale', 'tide']);
  });

  it('can include a piece made for the fight', () => {
    const extra = { ...defs.bar, id: 'made', rare: true };
    const all = { ...defs, made: extra };
    const has = seeds.filter((seed) => {
      const foe = makeFoe(enemy, all, testRules, 2, seed, ['made']);
      // A rare piece goes down as it is, not as a copy.
      return foe.placed.some((p) => foe.pieces[p.uid].def === 'made');
    });
    expect(has.length).toBeGreaterThan(seeds.length / 2);
  });

  it('is the same for the same seed and differs between seeds', () => {
    expect(makeFoe(enemy, defs, testRules, 2, 5)).toEqual(makeFoe(enemy, defs, testRules, 2, 5));
    expect(new Set(seeds.map((seed) => layout(makeFoe(enemy, defs, testRules, 2, seed)))).size).toBeGreaterThan(10);
  });
});

describe('the enemy changes its board each round', () => {
  const adding = { ...testRules, foe: { piecesPerExtraPlayer: 2, strengthPerExtraPlayerPercent: 0, changesPerRound: 1, movePercent: 0 } };
  const moving = { ...testRules, foe: { piecesPerExtraPlayer: 2, strengthPerExtraPlayerPercent: 0, changesPerRound: 1, movePercent: 100 } };

  it('adds a piece, which the spark reaches', () => {
    let added = 0;
    for (const seed of seeds) {
      const foe = makeFoe(enemy, defs, adding, 2, seed);
      const next = changeFoe(foe, defs, pool, adding, 2, seed, 1);
      // A board with nowhere left to grow moves a piece or rebuilds an end instead.
      if (next.board.placed.length === foe.placed.length + 1) added += 1;
      else expect(layout(next.board)).not.toBe(layout(foe));
      expect(next.changed.length).toBeGreaterThan(0);
      expect(next.board.placed.some((p) => p.uid === next.changed[0])).toBe(true);
      expect(findProblem(next.board, defs)).toBeNull();
      expect(reached(next.board)).toBe(next.board.placed.length);
    }
    expect(added).toBeGreaterThan(seeds.length - 5);
  });

  it('or moves a piece that nothing hangs from, leaving the rest where it was', () => {
    for (const seed of seeds) {
      const foe = makeFoe(enemy, defs, moving, 2, seed);
      const next = changeFoe(foe, defs, pool, moving, 2, seed, 1);
      expect(next.changed).toHaveLength(1);
      expect(layout(next.board)).not.toBe(layout(foe));
      expect(findProblem(next.board, defs)).toBeNull();
      expect(reached(next.board)).toBe(next.board.placed.length);
      expect(own(next.board)).toBeGreaterThanOrEqual(1);
    }
  });

  it('keeps changing for a long fight, and keeps one of its own pieces', () => {
    const rules = { ...testRules, foe: { piecesPerExtraPlayer: 2, strengthPerExtraPlayerPercent: 0, changesPerRound: 1, movePercent: 35 } };
    for (const seed of seeds.slice(0, 8)) {
      let foe = makeFoe(enemy, defs, rules, 1, seed);
      for (let round = 1; round <= 12; round++) {
        const next = changeFoe(foe, defs, pool, rules, 1, seed, round);
        expect(next.changed.length).toBeGreaterThan(0);
        expect(layout(next.board)).not.toBe(layout(foe));
        expect(findProblem(next.board, defs)).toBeNull();
        expect(own(next.board)).toBeGreaterThanOrEqual(1);
        // No piece is left on the enemy's board that is not placed on it, and no copy that no piece is.
        expect(Object.keys(next.board.pieces).sort()).toEqual(next.board.placed.map((p) => p.uid).sort());
        expect(Object.keys(next.board.defs!).sort()).toEqual(next.board.placed.map((p) => next.board.pieces[p.uid].def).sort());
        // A moved piece keeps its connectors.
        for (const p of next.board.placed) {
          const before = foe.pieces[p.uid];
          if (before && before.def === next.board.pieces[p.uid].def) expect(defOf(next.board, defs, p.uid)).toEqual(defOf(foe, defs, p.uid));
        }
        foe = next.board;
      }
    }
  });

  it('makes more changes against a bigger party', () => {
    const foe = makeFoe(enemy, defs, adding, 3, 9);
    expect(changeFoe(foe, defs, pool, adding, 3, 9, 1).changed).toHaveLength(2);
    expect(changeFoe(makeFoe(enemy, defs, adding, 2, 9), defs, pool, adding, 2, 9, 1).changed).toHaveLength(1);
  });

  it('is the same for the same seed and round, and differs between rounds', () => {
    const foe = makeFoe(enemy, defs, adding, 2, 5);
    expect(changeFoe(foe, defs, pool, adding, 2, 5, 3)).toEqual(changeFoe(foe, defs, pool, adding, 2, 5, 3));
    expect(new Set([1, 2, 3, 4, 5, 6].map((round) => layout(changeFoe(foe, defs, pool, adding, 2, 5, round).board))).size).toBeGreaterThan(1);
  });
});

describe('a fight against an enemy board', () => {
  const adding = { ...testRules, foe: { piecesPerExtraPlayer: 2, strengthPerExtraPlayerPercent: 0, changesPerRound: 1, movePercent: 0 } };

  it('lays out the enemy\'s board from the seed when it is not given one', () => {
    const f = startFight(board(1, []), enemy, adding, defs, { seed: 11 });
    expect(f.foe).toEqual(makeFoe(enemy, defs, adding, 1, 11));
    expect(f.foeChanged).toEqual([]);
  });

  it('lays it out the size of the party\'s board, rows gained and all', () => {
    const tall = makeBoard(adding, [[]], 2);
    const f = startFight(tall, enemy, adding, defs, { seed: 11 });
    expect([f.foe.height, f.foe.sources]).toEqual([tall.height, tall.sources]);
    expect(f.foe).toEqual(makeFoe(enemy, defs, adding, 1, 11, [], undefined, 2));
  });

  it('uses the board the party was shown when it is given one', () => {
    const shown = makeFoe(enemy, defs, adding, 1, 3);
    expect(startFight(board(1, []), enemy, adding, defs, { seed: 99, foe: shown }).foe).toEqual(shown);
  });

  it('shows the changed board, and what changed, before the next round', () => {
    // A tough party board, so the fight goes on: all block.
    const f = startFight(board(1, ['blk@0,1', 'blk#2@1,1', 'blk#3@2,1']), enemy, adding, defs, { seed: 11, foePercent: 10 });
    const next = playRound(f, defs, adding).fight;
    expect(next.round).toBe(2);
    expect(next.foe.placed.length).toBe(f.foe.placed.length + 1);
    expect(next.foeChanged).toHaveLength(1);
    expect(next.foe).toEqual(changeFoe(f.foe, defs, f.foePool, adding, 1, 11, 1).board);
  });

  it('leaves the board alone once the fight is over', () => {
    const f = startFight(board(1, ['ee@0,1']), testEnemy(1), adding, defs, { seed: 11 });
    const done = playRound(f, defs, adding).fight;
    expect(done.result).toBe('won');
    expect(done.foe).toEqual(f.foe);
  });
});

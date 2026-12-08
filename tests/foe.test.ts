import { describe, expect, it } from 'vitest';
import { changeFoe, findProblem, foePool, makeFoe, pathOf, playRound, startFight } from '../src/rules';
import type { Board } from '../src/rules';
import { board, testDefs as defs, testEnemy, testRules } from './helpers';

const enemy = testEnemy(1000, 3);
const pool = foePool(enemy);
const reached = (b: Board) => new Set(pathOf(b, defs).map((v) => v.uid)).size;
const own = (b: Board) => b.placed.filter((p) => defs[b.pieces[p.uid].def].enemy === enemy.id).length;
const layout = (b: Board) => JSON.stringify(b.placed.map((p) => [b.pieces[p.uid].def, p.x, p.y, p.rot]).sort());
const seeds = Array.from({ length: 25 }, (_, i) => (i + 1) * 101);

describe("the enemy's opening board", () => {
  it('is the same size as the party\'s, with the spark entering at the same places', () => {
    for (const players of [1, 2, 3, 4]) {
      const foe = makeFoe(enemy, defs, testRules, players, 7);
      const theirs = board(players, []);
      expect([foe.width, foe.height, foe.sources]).toEqual([theirs.width, theirs.height, theirs.sources]);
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

  it('is built only from the enemy\'s set', () => {
    for (const seed of seeds) {
      const foe = makeFoe(enemy, defs, testRules, 2, seed);
      for (const p of foe.placed) expect(pool).toContain(foe.pieces[p.uid].def);
    }
  });

  it('can include a piece made for the fight', () => {
    const extra = { ...defs.bar, id: 'made', rare: true };
    const all = { ...defs, made: extra };
    const has = seeds.filter((seed) => {
      const foe = makeFoe(enemy, all, testRules, 2, seed, ['made']);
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
        // No piece is left on the enemy's board that is not placed on it.
        expect(Object.keys(next.board.pieces).sort()).toEqual(next.board.placed.map((p) => p.uid).sort());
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

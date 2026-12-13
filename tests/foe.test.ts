import { describe, expect, it } from 'vitest';
import { baseOf, changeFoe, defOf, findProblem, flagged, foePool, isSimple, makeBoard, makeFoe, onBoard, pathOf, playRound, portCounts, simplePool, startFight } from '../src/rules';
import type { Board, Effect, SimpleRule } from '../src/rules';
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
  const adding = { ...testRules, foe: { ...testRules.foe, changesPerRound: 1, movePercent: 0 } };
  const moving = { ...testRules, foe: { ...testRules.foe, changesPerRound: 1, movePercent: 100 } };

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
    const rules = { ...testRules, foe: { ...testRules.foe, changesPerRound: 1, movePercent: 35 } };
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
  const adding = { ...testRules, foe: { ...testRules.foe, changesPerRound: 1, movePercent: 0 } };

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
    // It adds a piece, or, where every tab on its board faces an edge or a flat side (allowed since 2026-12-12), rebuilds the end of a branch.
    expect(next.foe.placed.length).toBeGreaterThanOrEqual(f.foe.placed.length);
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

describe("the enemy's board early in a run", () => {
  const simple: SimpleRule = { kinds: ['damage', 'block'], flagged: false };
  // Its set has plain pieces and pieces with every kind of trick.
  const tricky = { ...testEnemy(1000, 3), pool: [...enemy.pool, 'thorn', 'pierce', 'jamc', 'cutr', 'anchor', 'wnd', 'fin', 'near', 'grow', 'weak', 'stag'] };
  const all = foePool(tricky);
  const plain = (b: Board) => b.placed.every((p) => isSimple(defOf(b, defs, p.uid), simple) && !defOf(b, defs, p.uid).enemy);
  const changing = { ...testRules, foe: { ...testRules.foe, changesPerRound: 1, movePercent: 35 } };

  it('says a piece is simple when every effect is plain damage or block, with several hits or not', () => {
    for (const id of ['ee', 'blk', 'bar', 'ell']) expect([id, isSimple(defs[id], simple)]).toEqual([id, true]);
    // Every other kind of effect is not.
    for (const id of ['heal', 'weak', 'thorn', 'amp', 'jamc', 'cutr', 'strip', 'stag', 'clr', 'wild', 'bash', 'ward', 'expo', 'burn', 'steal', 'echo', 'own']) {
      expect([id, isSimple(defs[id], simple)]).toEqual([id, false]);
    }
    // Nor is damage or block with a flag that changes how it works, or an anchored piece.
    for (const id of ['pierce', 'leech', 'grow', 'near', 'wnd', 'wblk', 'fin', 'anchor']) expect([id, isSimple(defs[id], simple)]).toEqual([id, false]);
  });

  it('goes by the data: the kinds allowed, and whether flagged effects count', () => {
    expect(isSimple(defs.blk, { kinds: ['damage'], flagged: false })).toBe(false);
    expect(isSimple(defs.thorn, { kinds: ['damage', 'thorns'], flagged: false })).toBe(true);
    for (const id of ['pierce', 'grow', 'wnd', 'fin', 'anchor']) expect([id, isSimple(defs[id], { ...simple, flagged: true })]).toEqual([id, true]);
    // Several hits and a flag set to nothing are not flags.
    expect(flagged({ kind: 'damage', amount: 2, hits: 3 })).toBe(false);
    expect(flagged({ kind: 'damage', amount: 2, pierce: false } as Effect)).toBe(false);
  });

  it('is built from the simple pieces of its set and none of its own', () => {
    expect(simplePool(all, defs, simple).sort()).toEqual(['bar', 'bend', 'blk', 'ee', 'end', 'fork']);
    expect(simplePool(all, defs)).toEqual(all);
    for (const players of [1, 2, 4]) {
      for (const seed of seeds) {
        const foe = makeFoe(tricky, defs, testRules, players, seed, [], undefined, 0, simple);
        expect(foe.placed.length).toBe(tricky.pieces + testRules.foe.piecesPerExtraPlayer * (players - 1));
        expect(plain(foe)).toBe(true);
        expect(own(foe)).toBe(0);
        expect(findProblem(foe, defs)).toBeNull();
        expect(reached(foe)).toBe(foe.placed.length);
      }
    }
  });

  it('adds, moves and rebuilds only with simple pieces, and never puts one of its own back', () => {
    for (const players of [1, 3]) {
      for (const seed of seeds.slice(0, 10)) {
        let foe = makeFoe(tricky, defs, changing, players, seed, [], undefined, 0, simple);
        for (let round = 1; round <= 12; round++) {
          const next = changeFoe(foe, defs, all, changing, players, seed, round, undefined, simple);
          expect(next.changed.length).toBeGreaterThan(0);
          expect(plain(next.board)).toBe(true);
          expect(findProblem(next.board, defs)).toBeNull();
          foe = next.board;
        }
      }
    }
  });

  it('leaves off a piece made for the fight that is not simple, and may use one that is', () => {
    const jams = { ...defs.bar, id: 'madejam', rare: true, effects: [{ kind: 'jam', line: 'columns' }] as Effect[] };
    const hits = { ...defs.bar, id: 'madehit', rare: true };
    const more = { ...defs, madejam: jams, madehit: hits };
    const on = (foe: Board, id: string) => foe.placed.some((p) => foe.pieces[p.uid].def === id);
    for (const seed of seeds) expect(on(makeFoe(tricky, more, testRules, 2, seed, ['madejam'], undefined, 0, simple), 'madejam')).toBe(false);
    expect(seeds.filter((seed) => on(makeFoe(tricky, more, testRules, 2, seed, ['madehit'], undefined, 0, simple), 'madehit')).length).toBeGreaterThan(seeds.length / 2);
    // Without the rule the jamming piece goes down as before.
    expect(seeds.filter((seed) => on(makeFoe(tricky, more, testRules, 2, seed, ['madejam']), 'madejam')).length).toBeGreaterThan(seeds.length / 2);
  });

  it('keeps the rule for the whole fight: the fight remembers it and changes the board by it', () => {
    const f = startFight(board(1, ['blk@0,1', 'blk#2@1,1', 'blk#3@2,1']), tricky, changing, defs, { seed: 11, foePercent: 10, simple });
    expect(f.foeSimple).toEqual(simple);
    expect(plain(f.foe)).toBe(true);
    let fight = f;
    for (let round = 1; round <= 4 && fight.result === 'ongoing'; round++) {
      fight = playRound(fight, defs, changing).fight;
      expect(plain(fight.foe)).toBe(true);
    }
    // Without it, one of its own is on the board as before.
    expect(own(startFight(board(1, []), tricky, changing, defs, { seed: 11 }).foe)).toBe(1);
  });
});

describe('one of each piece', () => {
  // The most of the same ordinary piece is data: two in the other tests, one here.
  const once = { ...testRules, foe: { ...testRules.foe, copies: 1, changesPerRound: 1, movePercent: 35 } };
  const twice = { ...once, foe: { ...once.foe, copies: 2 } };
  const doubled = (b: Board) => {
    const ids = b.placed.map((p) => baseOf(b.pieces[p.uid].def));
    return ids.length - new Set(ids).size;
  };

  it('lays out and changes a board with no two of the same piece while its set allows', () => {
    // Seven ordinary pieces and its own: one player's three pieces, and a few changes, never need a second.
    let total = 0;
    for (const seed of seeds) {
      let foe = makeFoe(enemy, defs, once, 1, seed);
      expect(doubled(foe)).toBe(0);
      for (let round = 1; round <= 3; round++) {
        foe = changeFoe(foe, defs, pool, once, 1, seed, round).board;
        expect(doubled(foe)).toBe(0);
      }
      total += doubled(makeFoe(enemy, defs, twice, 2, seed));
    }
    // With two allowed, by the data, a second copy is put down at times.
    expect(total).toBeGreaterThan(0);
  });

  it('still fills a board, and keeps changing it, when its set is too small for one of each', () => {
    const thin = { ...enemy, pool: ['ee', 'bar'] };
    for (const seed of seeds.slice(0, 8)) {
      let foe = makeFoe(thin, defs, once, 2, seed);
      expect(foe.placed.length).toBe(5);
      expect(doubled(foe)).toBeGreaterThan(0);
      expect(findProblem(foe, defs)).toBeNull();
      for (let round = 1; round <= 4; round++) {
        const next = changeFoe(foe, defs, foePool(thin), once, 2, seed, round);
        expect(next.changed.length).toBeGreaterThan(0);
        foe = next.board;
      }
      // Still never two of its own.
      expect(own(foe)).toBe(1);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { baseOf, defOf, findProblem, flagged, foePool, isSimple, makeBoard, makeFoe, onBoard, pathOf, playFight, portCounts, simplePool, startFight } from '../src/rules';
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

  it('can be laid out at every height a run reaches', () => {
    for (const gained of [1, 2]) {
      for (const players of [1, 4]) {
        for (const seed of seeds.slice(0, 6)) {
          const foe = makeFoe(enemy, defs, testRules, players, seed, [], undefined, gained);
          expect(foe.placed.length).toBe(enemy.pieces + testRules.foe.piecesPerExtraPlayer * (players - 1));
          expect(findProblem(foe, defs)).toBeNull();
          expect(reached(foe)).toBe(foe.placed.length);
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

describe('a fight against an enemy board', () => {
  const adding = testRules;

  it('lays out the enemy\'s board from the seed when it is not given one', () => {
    const f = startFight(board(1, []), enemy, adding, defs, { seed: 11 });
    expect(f.foe).toEqual(makeFoe(enemy, defs, adding, 1, 11));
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

  it('never changes the board during a fight (the owner\'s decision, 2026-12-12)', () => {
    // A tough party board, so the fight goes on a while: all block.
    const f = startFight(board(1, ['blk@0,1', 'blk#2@1,1', 'blk#3@2,1']), enemy, adding, defs, { seed: 11, foePercent: 10 });
    const r = playFight(f, defs, adding, 60);
    expect(r.fight.sparks!.foe).toBeGreaterThan(5);
    expect(r.fight.foe).toEqual(f.foe);
    expect(r.fight.board).toEqual(f.board);
    const done = playFight(startFight(board(1, ['ee@0,1']), testEnemy(1), adding, defs, { seed: 11 }), defs, adding).fight;
    expect(done.result).toBe('won');
  });
});

describe("the enemy's board early in a run", () => {
  const simple: SimpleRule = { kinds: ['damage', 'block'], flagged: false };
  // Its set has plain pieces and pieces with every kind of trick.
  const tricky = { ...testEnemy(1000, 3), pool: [...enemy.pool, 'thorn', 'pierce', 'jamc', 'cutr', 'anchor', 'wnd', 'fin', 'near', 'grow', 'weak', 'stag'] };
  const all = foePool(tricky);
  const plain = (b: Board) => b.placed.every((p) => isSimple(defOf(b, defs, p.uid), simple) && !defOf(b, defs, p.uid).enemy);
  const changing = testRules;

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

  it('lays out the fight\'s board by the rule, and the fight remembers it', () => {
    const f = startFight(board(1, ['blk@0,1', 'blk#2@1,1', 'blk#3@2,1']), tricky, changing, defs, { seed: 11, foePercent: 10, simple });
    expect(f.foeSimple).toEqual(simple);
    expect(plain(f.foe)).toBe(true);
    // Without it, one of its own is on the board as before.
    expect(own(startFight(board(1, []), tricky, changing, defs, { seed: 11 }).foe)).toBe(1);
  });
});

describe('one of each piece', () => {
  // The most of the same ordinary piece is data: two in the other tests, one here.
  const once = { ...testRules, foe: { ...testRules.foe, copies: 1 } };
  const twice = { ...once, foe: { ...once.foe, copies: 2 } };
  const doubled = (b: Board) => {
    const ids = b.placed.map((p) => baseOf(b.pieces[p.uid].def));
    return ids.length - new Set(ids).size;
  };

  it('lays out a board with no two of the same piece while its set allows', () => {
    // Seven ordinary pieces and its own: one player's three pieces never need a second.
    let total = 0;
    for (const seed of seeds) {
      expect(doubled(makeFoe(enemy, defs, once, 1, seed))).toBe(0);
      total += doubled(makeFoe(enemy, defs, twice, 2, seed));
    }
    // With two allowed, by the data, a second copy is put down at times.
    expect(total).toBeGreaterThan(0);
  });

  it('still fills a board when its set is too small for one of each', () => {
    const thin = { ...enemy, pool: ['ee', 'bar'] };
    for (const seed of seeds.slice(0, 8)) {
      const foe = makeFoe(thin, defs, once, 2, seed);
      expect(foe.placed.length).toBe(5);
      expect(doubled(foe)).toBeGreaterThan(0);
      expect(findProblem(foe, defs)).toBeNull();
      // Never two of its own.
      expect(own(foe)).toBe(1);
    }
  });
});

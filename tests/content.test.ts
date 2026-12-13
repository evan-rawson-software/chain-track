import { describe, expect, it } from 'vitest';
import { baseOf, canStart, dealAll, dealHands, defOf, findProblem, foePool, generateRare, hangings, legalSpots, makeBoard, makeFoe, makeRng, pathOf, placePiece, portCounts, rareStrength, resolveChain } from '../src/rules';
import { beatsOf, enemiesFor, isSimple, readsPath, rowsGainedOn, SPEED_PERCENT, speedPercent } from '../src/rules';
import { content, contentProblems, earlyBoardProblems, payoffProblems, floorProblems, healingProblems, defs, enemyList, heals, lookalikeProblems, mainEffect, pieceList, pieceProblems, pieceStrength, rules, runProblems, shapeComplexity, uniqueList } from '../src/rules/content';
import type { ClassDef, EnemyDef, PieceDef } from '../src/rules';
import { testDefs, testEnemy } from './helpers';

/** Two cells, one above the other: a socket square, and a tab square below it. */
const hook: PieceDef = {
  ...defs.firebrand,
  id: 'hook',
  cells: [[0, 0], [0, 1]],
  ports: [{ x: 0, y: 0, type: 'ember', kind: 'socket' }, { x: 0, y: 1, type: 'gale', kind: 'tab' }],
};

describe('content', () => {
  // A quick sweep of the enemies' boards: tests/content.full.test.ts runs the full one.
  it('has no problems', () => {
    expect(contentProblems('quick')).toEqual([]);
  }, 20000);

  it('gives every piece a way to place its sockets and tabs that can start a board, so every copy can', () => {
    const square = (x: number, y: number, kind: 'tab' | 'socket') => ({ x, y, type: 'ember' as const, kind });
    const broken = { ...defs.firebrand, id: 'broken', ports: [square(1, 0, 'tab')] };
    expect(pieceProblems(broken).join(' ')).toContain('needs a socket');
    // Each connector takes a whole square (2026-12-13): a socket and a tab on one cell is refused.
    const crowded = { ...broken, ports: [square(0, 0, 'socket'), square(0, 0, 'tab')] };
    expect(pieceProblems(crowded).join(' ')).toContain('two connectors on one cell');
    // A one-cell piece is a socket only (the owner's answer of 2026-12-13).
    expect(pieceProblems({ ...defs.cinderfall, id: 'onetab', ports: [square(0, 0, 'tab')] }).join(' ')).toContain('a one-cell piece is a socket only');
    expect(pieceProblems(defs.cinderfall)).toEqual([]);
    // A connector on a cell the piece does not cover.
    expect(pieceProblems({ ...broken, ports: [square(0, 0, 'socket'), square(2, 0, 'tab')] }).join(' ')).toContain('does not cover');
    expect(canStart(hook, rules)).toBe(true);
    expect(pieceProblems(hook)).toEqual([]);
  });

  it('fails when an enemy has too few simple pieces for the first few fights, or the early fights are not set out', () => {
    const brute = enemyList.find((e) => e.id === 'brute')!;
    const plain = (id: string) => content.defs[id].effects.every((e) => (e.kind === 'damage' || e.kind === 'block') && Object.keys(e).every((k) => ['kind', 'amount', 'hits'].includes(k))) && !content.defs[id].anchor;
    // Only one simple piece in its set: it cannot lay out a board of several pieces with it.
    // One that passes the spark on: a one-cell piece is a socket only (2026-12-13), and could not be the whole board.
    const thin = { ...brute, pool: [...brute.pool.filter((id) => !plain(id)), brute.pool.find((id) => plain(id) && content.defs[id].ports.some((p) => p.kind === 'tab'))!] };
    // The early check on its own (`earlyBoardProblems`, which `runProblems` runs for every enemy), so the whole sweep is not run again.
    const problems = (run: Partial<typeof content.run>, e: EnemyDef = thin) => earlyBoardProblems({ ...content, enemies: [e], run: { ...content.run, ...run } }, e).join(' ');
    // Even without the big plain hit, one simple piece lays out its board (a second copy goes down when nothing else
    // fits), and the board never changes in a fight (2026-12-12), so it need not be able to keep changing it.
    const noBigHit = { earlyFights: { ...content.run.earlyFights, bigHit: undefined } };
    expect(problems(noBigHit)).toBe('');
    expect(problems({}, brute)).toBe('');
    expect(problems({ earlyFights: { ...content.run.earlyFights, fights: 0 } })).not.toContain('simple pieces');
    const none = { ...brute, pool: brute.pool.filter((id) => !plain(id)) };
    expect(problems({}, none)).toContain(`brute: its set has no simple pieces for the run's first ${content.run.earlyFights.fights} fights.`);
    // How the early fights are set out is checked with no enemies, which is quick.
    const setOut = (run: Partial<typeof content.run>) => runProblems({ ...content, enemies: [], run: { ...content.run, ...run } }, 'quick').join(' ');
    expect(setOut({ earlyFights: { fights: 3, simple: { kinds: ['damage', 'nonsense' as 'block'], flagged: false } } })).toContain('all known kinds');
    expect(setOut({ earlyFights: { fights: -1, simple: content.run.earlyFights.simple } })).toContain('a number of fights');
  });

  it('asks for simple pieces only of an enemy that can be met in the first few fights', () => {
    const brute = enemyList.find((e) => e.id === 'brute')!;
    const none = { ...brute, pool: brute.pool.filter((id) => !isSimple(content.defs[id], content.run.earlyFights.simple)) };
    const problems = (e: EnemyDef, run: Partial<typeof content.run> = {}) => earlyBoardProblems({ ...content, enemies: [e], run: { ...content.run, ...run } }, e).join(' ');
    expect(problems({ ...none, floors: [1, 2] })).toContain('brute: its set has no simple pieces');
    // Reaching floor 2 means winning floor 1's first stop, which is always a fight, and its boss: two fights.
    expect(content.run.map.fixed['1']).toEqual(['fight']);
    expect(problems({ ...none, floors: [2, 3] })).not.toContain('simple pieces');
    expect(problems({ ...none, floors: [2] }, { earlyFights: { ...content.run.earlyFights, fights: 3 } })).toContain('brute: its set has no simple pieces');
    expect(problems({ ...none, floors: [2] }, { map: { ...content.run.map, fixed: {} } })).toContain('brute: its set has no simple pieces');
  });

  it('needs the run to say whether it avoids repeats, and the enemy a most number of the same piece', () => {
    // No enemies, so the check is quick; only these two lines are looked for.
    const problems = (run: object, foe: object = {}) =>
      runProblems({ ...content, enemies: [], rules: { ...rules, foe: { ...rules.foe, ...foe } }, run: { ...content.run, ...run } }, 'quick').join(' ');
    // The owner's choice: offers draw as before, and an enemy's board holds one of each piece.
    expect(content.run.fewerRepeats).toBe(false);
    expect(rules.foe.copies).toBe(1);
    expect(problems({})).not.toContain('fewerRepeats');
    expect(problems({ fewerRepeats: undefined })).toContain('fewerRepeats');
    expect(problems({}, { copies: 0 })).toContain('the same ordinary piece');
    expect(problems({})).not.toContain('the same ordinary piece');
  });

  it('refuses two written pieces that differ only in their amounts, whatever their class', () => {
    const d = testDefs;
    // Same cells, sockets, tabs and effects: where the connectors are written and the amounts do not count.
    expect(lookalikeProblems([d.ee, d.et, { ...d.bend, id: 'bend9', effects: [{ kind: 'damage', amount: 9 }] }])).toEqual([
      'ee and et are lookalikes: the same cells, sockets, tabs and effects apart from the amounts. Keep one.',
      'ee and bend9 are lookalikes: the same cells, sockets, tabs and effects apart from the amounts. Keep one.',
    ]);
    expect(lookalikeProblems([d.ward, d.ward2])).toHaveLength(1);
    // A different effect, a flag, hits, a line, anchoring, cells, or a second tab or socket each tell pieces apart.
    for (const other of [d.blk, d.pierce, d.grow, d.ell, d.anchor, d.bar, d.fork, d.twin, d.end]) expect(lookalikeProblems([d.ee, other]), other.id).toEqual([]);
    expect(lookalikeProblems([d.ee, { ...d.ee, id: 'ee3', effects: [{ kind: 'damage', amount: 3, hits: 3 }] }])).toEqual([]);
    expect(lookalikeProblems([d.jamc, d.jamr])).toEqual([]);
    // Rare pieces and an enemy's own are left out.
    expect(lookalikeProblems([d.ee, { ...d.et, rare: true }, { ...d.et, id: 'mine', enemy: 'dummy' }])).toEqual([]);
    expect(lookalikeProblems(pieceList)).toEqual([]);
  });

  it('keeps "~" out of written ids, since it marks a copy', () => {
    expect(pieceProblems({ ...defs.cinderfall, id: 'cinder~fall' }).join(' ')).toContain('marks a copy');
    expect([...pieceList, ...uniqueList].every((p) => baseOf(p.id) === p.id)).toBe(true);
  });
});

describe('the main effect of a piece', () => {
  const made = (effects: PieceDef['effects']): PieceDef => ({ ...defs.cinderfall, effects });

  it('is the one that makes up most of its strength, and the first written of two that count the same', () => {
    expect(mainEffect(made([{ kind: 'damage', amount: 9 }, { kind: 'block', amount: 5 }]))).toBe('damage');
    expect(mainEffect(made([{ kind: 'damage', amount: 5 }, { kind: 'block', amount: 9 }]))).toBe('block');
    expect(mainEffect(made([{ kind: 'block', amount: 16 }, { kind: 'damage', amount: 16 }]))).toBe('block');
    // A ward counts for 25 and stopping columns firing for 30, so each outweighs the small amount beside it.
    expect(mainEffect(made([{ kind: 'ward', amount: 1 }, { kind: 'block', amount: 3 }]))).toBe('ward');
    expect(mainEffect(made([{ kind: 'jam', line: 'columns' }, { kind: 'damage', amount: 5 }]))).toBe('jam');
    // What a piece costs its own side never counts as what it mainly does.
    expect(mainEffect(made([{ kind: 'backlash', amount: 6 }, { kind: 'damage', amount: 20 }]))).toBe('damage');
  });

  it('is damage or block for the plain pieces players start with', () => {
    expect([mainEffect(defs.cinderfall), mainEffect(defs.stillwater), mainEffect(defs.breakwater), mainEffect(defs.inferno)]).toEqual(['damage', 'block', 'block', 'damage']);
  });
});

describe('healing', () => {
  it('is on no piece a player can be given: not a written piece, a rare one, or one won from an enemy', () => {
    const bosses = enemyList.filter((e) => e.tier === 'boss').map((e) => e.id);
    for (const p of [...pieceList, ...uniqueList.filter((u) => !bosses.includes(u.enemy!))]) expect([p.id, heals(p)]).toEqual([p.id, false]);
    for (let seed = 1; seed <= 300; seed++) expect(heals(generateRare(makeRng(seed), `r${seed}`, rules))).toBe(false);
    // A boss may still heal itself: its own pieces that heal are never offered after beating it.
    expect(uniqueList.filter(heals).map((p) => p.enemy)).toEqual(['warden']);
  });

  it('is refused by the content check on a piece in a class\'s set, a generic piece or an ordinary enemy\'s own, and allowed on a boss\'s own', () => {
    const classPiece = defs[content.classes[0].pool[0]];
    const healing = (p: PieceDef, enemy?: string): PieceDef => ({ ...p, enemy, effects: [...p.effects, { kind: 'heal', amount: 10 }] });
    expect(healingProblems(content.pieces, enemyList)).toEqual([]);
    expect(healingProblems([...content.pieces.filter((p) => p.id !== classPiece.id), healing(classPiece)], enemyList)).toEqual([`${classPiece.id}: a piece that players can be given must not heal.`]);
    expect(healingProblems([healing(defs.cinderfall)], enemyList)).toEqual(['cinderfall: a piece that players can be given must not heal.']);
    expect(healingProblems([{ ...healing(defs.cinderfall), effects: [{ kind: 'damage', amount: 10, leech: true }] }], enemyList)).toHaveLength(1);
    expect(healingProblems([healing(defs.cinderfall, 'brute')], enemyList)).toHaveLength(1);
    expect(healingProblems([healing(defs.cinderfall, 'colossus')], enemyList)).toEqual([]);
  });
});

describe('the floors', () => {
  const problems = (run: Partial<typeof content.run>) => floorProblems({ ...content, run: { ...content.run, ...run } }).join(' ');

  it('are three, each ending in its own boss: Rust Colossus, then Mirror Warden, then The Unraveller', () => {
    expect(content.run.floors.map((f) => f.boss)).toEqual(['colossus', 'warden', 'unraveller']);
    for (const f of content.run.floors) expect(enemyList.find((e) => e.id === f.boss)!.tier).toBe('boss');
    expect(content.run.map.stops).toBe(6);
  });

  it('grow the board by one row a boss, up to two', () => {
    expect([1, 2, 3].map((floor) => rowsGainedOn(content, floor))).toEqual([0, 1, 2]);
    expect(content.run.afterBoss).toMatchObject({ rows: 1, mostRows: 2 });
  });

  it('start fatigue by tier, at a beat, as the data says, and refuse values that would not end a fight', () => {
    const f = content.run.fatigue;
    expect(Object.keys(f.fromBeat).sort()).toEqual(['boss', 'elite', 'normal']);
    expect(problems({ fatigue: { ...f, fromBeat: { normal: 0, elite: 0, boss: 0 } } })).toBe('');
    expect(problems({ fatigue: { ...f, fromBeat: { normal: 6, elite: 8 } as typeof f.fromBeat } })).toMatch(/beat it starts at/);
    expect(problems({ fatigue: { ...f, fromBeat: { ...f.fromBeat, normal: -1 } } })).toMatch(/beat it starts at/);
    expect(problems({ fatigue: { ...f, fromBeat: { ...f.fromBeat, boss: 2.5 } } })).toMatch(/beat it starts at/);
    expect(problems({ fatigue: { ...f, fromBeat: { ...f.fromBeat, nobody: 3 } as typeof f.fromBeat } })).toMatch(/beat it starts at/);
    expect(problems({ fatigue: { ...f, percent: 0 } })).toMatch(/percent of full health/);
    expect(problems({ fatigue: { ...f, percent: 101 } })).toMatch(/percent of full health/);
    expect(problems({ fatigue: { ...f, percentPerTick: -5 } })).toMatch(/percent of full health/);
    expect(problems({ fatigue: { ...f, everyBeats: 0 } })).toMatch(/beats apart/);
    expect(problems({ fatigue: undefined as unknown as typeof f })).toMatch(/beat it starts at/);
  });

  it('are checked: a boss for every floor, known enemies, and sound numbers for what a boss brings', () => {
    expect(problems({})).toBe('');
    expect(problems({ floors: [] })).toMatch(/at least one floor/);
    expect(problems({ floors: [{ boss: 'lockjaw' }] })).toMatch(/Floor 1 needs a boss/);
    expect(problems({ floors: [{ boss: 'nobody' }] })).toMatch(/Floor 1 needs a boss/);
    expect(problems({ floors: [{ boss: 'warden', alsoHard: ['nobody'] }] })).toMatch(/unknown enemy, nobody/);
    expect(problems({ afterBoss: { rows: -1, mostRows: 2, healPercent: 100 } })).toMatch(/rows gained/);
    expect(problems({ afterBoss: { rows: 1, mostRows: 2, healPercent: 150 } })).toMatch(/percent of health/);
    expect(problems({ rewards: { ...content.run.rewards, sizeWeights: [{ floor: 0, stop: 1, weights: { '1': 1 } }] } })).toMatch(/floor and stop/);
    expect(problems({ rewards: { ...content.run.rewards, skipCoins: -1 } })).toMatch(/Skipping a reward/);
    expect(problems({ rewards: { ...content.run.rewards, skipCoins: 2.5 } })).toMatch(/Skipping a reward/);
    expect(problems({ rewards: { ...content.run.rewards, skipCoins: 0 } })).toBe('');
    // An event's offer of pieces must cost at least what skipping it pays, or skipping would make coins.
    expect(problems({ rewards: { ...content.run.rewards, skipCoins: 15 } })).toBe('');
    expect(problems({ rewards: { ...content.run.rewards, skipCoins: 16 } })).toMatch(/spark-shrine: "Give coin" offers pieces for 15 coins, less than skipping pays/);
    expect(problems({ map: { ...content.run.map, fixed: { '9': ['shop'] } } })).toMatch(/sets stop 9/);
    expect(problems({ map: { ...content.run.map, laterFloors: { fixed: { '1': ['boss'] }, minStop: {} } } })).toMatch(/later floors sets stop 1/);
  });

  it('keep an enemy that names its floors to those, and refuse floors a run does not have, or a floor with no ordinary or no hard enemy', () => {
    const bosses = enemyList.filter((e) => e.tier === 'boss');
    const weak = testEnemy(100, 2, 'weak', 'normal');
    const late = { ...testEnemy(100, 2, 'late', 'normal'), floors: [2, 3] };
    const hard = testEnemy(100, 2, 'hard', 'elite');
    const fixed = { ...content, enemies: [...bosses, weak, late, hard] };
    expect([1, 2, 3].map((f) => enemiesFor(fixed, f, 'normal').map((e) => e.id))).toEqual([['weak'], ['weak', 'late'], ['weak', 'late']]);
    const check = (...enemies: EnemyDef[]) => floorProblems({ ...content, enemies: [...bosses, ...enemies] }).join(' ');
    expect(check(weak, late, hard)).toBe('');
    expect(check(late, hard)).toBe('Floor 1 has no ordinary enemy.');
    // Floors 2 and 3 let Rust Colossus in as a hard fight; floor 1 has only the hard enemies.
    expect(check(weak, { ...hard, floors: [2, 3] })).toBe('Floor 1 has no hard enemy.');
    expect(check(weak, hard, { ...late, floors: [4] })).toBe('late: it names floor 4, and a run has 3.');
    expect(check(weak, hard, { ...late, floors: [0] })).toBe('late: it names floor 0, and a run has 3.');
    expect(check(weak, hard, { ...late, floors: [] })).toBe('late: it names no floor to be met on.');
    expect(check(weak, hard, ...bosses.map((b) => (b.id === 'warden' ? { ...b, floors: [2] } : b)))).toMatch(/warden: a boss is met on the floors the run gives it/);
  });

  it('meet the new enemies on their own floors, and the first ones on every floor', () => {
    const ids = (floor: number, tier: 'normal' | 'elite') => enemiesFor(content, floor, tier).map((e) => e.id);
    expect([1, 2, 3].map((f) => ids(f, 'normal'))).toEqual([
      ['brute', 'toad', 'thornling', 'shearwing'],
      ['brute', 'toad', 'thornling', 'shearwing', 'hookbill', 'weevil'],
      ['brute', 'toad', 'thornling', 'shearwing', 'moth', 'gorehorn'],
    ]);
    expect([1, 2, 3].map((f) => ids(f, 'elite'))).toEqual([['lockjaw'], ['lockjaw', 'twinscale', 'colossus'], ['lockjaw', 'mantis', 'colossus']]);
  });
});

describe('the classes', () => {
  const [first, second] = content.classes;
  /** The problems found when the first class is changed. */
  const withFirst = (change: Partial<ClassDef>) => runProblems({ ...content, classes: [{ ...first, ...change }, ...content.classes.slice(1)] }, 'quick');

  it('each have pieces of their own that no other class has, and the rest are generic', () => {
    const owned = content.classes.flatMap((c) => c.pool);
    expect(new Set(owned).size).toBe(owned.length);
    expect(pieceList.some((p) => !owned.includes(p.id))).toBe(true);
    expect(withFirst({ pool: [...first.pool, second.pool[0]] }).join(' ')).toContain(`${second.pool[0]} is in the sets of both`);
    expect(withFirst({ pool: [] }).join(' ')).toContain('no pieces of its own');
  });

  it('have no starting pieces: a run starts in a shop', () => {
    for (const cls of content.classes) expect(Object.keys(cls).sort(), cls.id).toEqual(['blurb', 'connectors', 'id', 'name', 'pool', 'signature']);
    expect(runProblems(content, 'quick').join(' ')).not.toMatch(/start/);
  });

  // Three full content checks. Each lays out and changes every enemy's board many times, unless a check before it in
  // this file already has for the same enemies, pieces and rules (`boardProblems` keeps the answer), so it may take a while.
  it('can each find an attack, a block piece and a piece with two tabs among their own pieces and the generic ones', () => {
    const without = (drop: (p: PieceDef) => boolean) => runProblems({ ...content, pieces: content.pieces.filter((p) => !drop(p)) }, 'quick').join(' ');
    const tabs = (p: PieceDef) => p.ports.filter((port) => port.kind === 'tab').length;
    expect(without((p) => mainEffect(p) === 'block')).toContain(`${first.id}: neither its own pieces nor the generic ones include a block piece.`);
    expect(without((p) => mainEffect(p) === 'damage' || mainEffect(p) === 'bash')).toContain(`${first.id}: neither its own pieces nor the generic ones include an attack.`);
    expect(without((p) => tabs(p) >= 2)).toContain(`${first.id}: neither its own pieces nor the generic ones include a piece with two tabs.`);
  }, 20000);
});

describe('signature pieces and path-reading pieces (2026-12-12)', () => {
  it('give each class a signature piece of its own', () => {
    for (const cls of content.classes) expect(cls.pool, cls.id).toContain(cls.signature);
    const [first] = content.classes;
    const broken = runProblems({ ...content, classes: [{ ...first, signature: 'spark' }, ...content.classes.slice(1)] }, 'quick');
    expect(broken.join(' ')).toContain(`${first.id}: its signature piece, spark, is not one of its own pieces.`);
  }, 20000);

  it('refuse a payoff with no set-up for it in its class\'s pool or the generic pieces', () => {
    expect(payoffProblems(content)).toEqual([]);
    // A Stoker's payoff that counts burn, with every burn and Ignite piece gone from the content.
    const burns = (p: PieceDef) => p.effects.some((e) => e.kind === 'burn' || e.kind === 'ignite');
    const counts = content.pieces.filter((p) => p.effects.some((e) => (e.kind === 'damage' || e.kind === 'block') && e.per?.count === 'burn'));
    expect(counts.length).toBeGreaterThan(0);
    const without = { ...content, pieces: content.pieces.filter((p) => !burns(p)) };
    expect(payoffProblems(without).join(' ')).toContain(`${counts[0].id}: it counts burn`);
    // A generic payoff looks only in the generic pieces: one that counts steals has no set-up there.
    const thief: PieceDef = { ...defs.spark, id: 'thief', effects: [{ kind: 'damage', amount: 10, per: { count: 'steal', amount: 5 } }] };
    expect(payoffProblems({ ...content, pieces: [...content.pieces, thief] }).join(' ')).toContain('thief: it counts steal');
  });

  it('are about thirty, with set-ups and payoffs in every class, and none heals', () => {
    const reading = pieceList.filter(readsPath);
    expect(reading.length).toBeGreaterThanOrEqual(25);
    for (const cls of content.classes) expect(cls.pool.filter((id) => readsPath(defs[id])).length, cls.id).toBeGreaterThanOrEqual(5);
    expect(reading.filter(heals)).toEqual([]);
  });
});

describe('the enemies', () => {
  it('each have at least one piece that only they have, and each carries a trick: more than plain damage or block', () => {
    for (const e of enemyList) {
      expect(e.unique.length).toBeGreaterThan(0);
      for (const p of e.unique) expect([p.id, isSimple(p, content.run.earlyFights.simple)]).toEqual([p.id, false]);
      for (const p of e.unique) expect(defs[p.id].enemy).toBe(e.id);
    }
    // No two enemies share one.
    expect(new Set(uniqueList.map((p) => p.id)).size).toBe(uniqueList.length);
  });

  it('keep their own pieces out of what is dealt, sold and found', () => {
    for (const p of uniqueList) expect(pieceList.some((q) => q.id === p.id)).toBe(false);
    expect(pieceList.every((p) => !p.enemy)).toBe(true);
  });

  it('build a legal board from their own set for any party, with one of their own pieces on it and every piece on the spark\'s path', () => {
    for (const e of enemyList) {
      for (const players of [1, 2, 3, 4]) {
        const foe = makeFoe(e, defs, rules, players, 4242 + players);
        expect(findProblem(foe, defs)).toBeNull();
        expect([foe.width, foe.height]).toEqual([rules.boardWidth, rules.rowsBase + rules.rowsPerPlayer * players]);
        expect(foe.placed.length).toBe(e.pieces + rules.foe.piecesPerExtraPlayer * (players - 1));
        expect(new Set(pathOf(foe, defs).map((v) => v.uid)).size).toBe(foe.placed.length);
        expect(foe.placed.some((p) => defOf(foe, defs, p.uid).enemy === e.id)).toBe(true);
        for (const p of foe.placed) {
          // Each is a copy of a piece in its set, kept on the board, with the counts of the piece it copies.
          const copy = defOf(foe, defs, p.uid);
          expect(foePool(e)).toContain(baseOf(copy.id));
          expect(foe.defs?.[copy.id]).toBe(copy);
          expect(portCounts(copy)).toEqual(portCounts(defs[baseOf(copy.id)]));
        }
      }
    }
  });

  it('roll their pieces to fit: two boards from different seeds hold copies that differ', () => {
    // A tab of any shape has somewhere to go, since each piece added takes the shape of the tab it hangs from.
    // (Until connectors were rolled, a test held that each set had two pieces taking each shape of tab.)
    const e = enemyList[0];
    const shapes = (seed: number) => {
      const foe = makeFoe(e, defs, rules, 1, seed);
      return foe.placed.map((p) => JSON.stringify(defOf(foe, defs, p.uid).ports)).sort().join();
    };
    expect(new Set([1, 2, 3, 4, 5].map(shapes)).size).toBeGreaterThan(1);
  });
});

describe('big pieces hit harder (the owner\'s answer of 2026-12-13: "price speed in")', () => {
  const shape = (cells: [number, number][]): PieceDef => ({ id: 'x', name: 'x', cells, ports: [], effects: [{ kind: 'damage', amount: 100 }] });
  it('counts the beats a shape can hold the spark up: the longest way through its cells', () => {
    expect([[[0, 0]], [[0, 0], [1, 0]], [[0, 0], [1, 0], [2, 0]], [[0, 0], [1, 0], [1, 1]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [2, 0], [3, 0]], [[0, 0], [1, 0], [2, 0], [1, 1]]].map((c) => beatsOf({ cells: c as [number, number][] }))).toEqual([1, 2, 3, 3, 3, 4, 3]);
  });

  it('prices every beat beyond the first against a piece\'s amounts, not its counts and percents', () => {
    expect(speedPercent({ cells: [[0, 0]] })).toBe(100);
    expect(speedPercent({ cells: [[0, 0], [1, 0], [2, 0], [3, 0]] })).toBe(100 + 3 * SPEED_PERCENT);
    const bar = shape([[0, 0], [1, 0], [2, 0], [3, 0]]);
    expect(pieceStrength(bar)).toBe(Math.floor((100 * 100) / (100 + 3 * SPEED_PERCENT)));
    // A stagger has no number to make bigger: it is worth what it was, however big its piece.
    expect(pieceStrength({ ...bar, effects: [{ kind: 'stagger' }] })).toBe(pieceStrength({ ...shape([[0, 0]]), effects: [{ kind: 'stagger' }] }));
  });

  it('gives the written big pieces bigger numbers for their strength, by their beats', () => {
    // Plain damage pieces with no flag: damage a point of strength is the speed percent.
    const plain = pieceList.filter((p) => !readsPath(p) && !p.anchor && p.effects.length === 1 && p.effects[0].kind === 'damage' && Object.keys(p.effects[0]).every((k) => k === 'kind' || k === 'amount'));
    expect(plain.some((p) => beatsOf(p) >= 3)).toBe(true);
    for (const p of plain) expect((p.effects[0] as { amount: number }).amount / pieceStrength(p), p.id).toBeCloseTo(speedPercent(p) / 100, 1);
  });
});

describe('strength follows the connectors', () => {
  // For plain pieces only (the owner's answer of 2026-12-12): set-ups and payoffs that read the path are priced by
  // what they do alone, and the run simulator checks them together.
  const plain = pieceList.filter((p) => !readsPath(p));
  const tabs = (p: (typeof pieceList)[number]) => p.ports.filter((port) => port.kind === 'tab').length;
  const sockets = (p: (typeof pieceList)[number]) => p.ports.length - tabs(p);
  const pairs = plain.flatMap((a) => plain.filter((b) => b.cells.length === a.cells.length && b !== a).map((b) => [a, b] as const));
  const check = (rule: (a: (typeof pieceList)[number], b: (typeof pieceList)[number]) => boolean) => {
    const broken = pairs.filter(([a, b]) => rule(a, b) && pieceStrength(a) <= pieceStrength(b)).map(([a, b]) => `${a.id} (${pieceStrength(a)}) should beat ${b.id} (${pieceStrength(b)})`);
    expect(broken).toEqual([]);
  };

  // Each rule compares pieces of the same size.
  it('makes a piece with no output stronger than any piece with one', () => {
    check((a, b) => tabs(a) === 0 && tabs(b) > 0);
  });

  it('makes a piece with more inputs stronger, outputs being equal', () => {
    check((a, b) => tabs(a) === tabs(b) && sockets(a) > sockets(b));
  });

  it('makes a piece with more outputs weaker, inputs being equal', () => {
    check((a, b) => sockets(a) === sockets(b) && tabs(a) >= 1 && tabs(b) > tabs(a));
  });

  it('makes a piece with a more complex shape stronger, connectors being equal', () => {
    expect(['cinderfall', 'firebrand', 'tidalwall', 'monsoon', 'inferno', 'cyclone', 'crossroads', 'zigzag'].map((id) => shapeComplexity(defs[id]))).toEqual([4, 4, 4, 4, 6, 6, 8, 8]);
    check((a, b) => tabs(a) === tabs(b) && sockets(a) === sockets(b) && shapeComplexity(a) > shapeComplexity(b));
  });

  it('makes the no-output piece with two inputs the strongest of all', () => {
    const top = [...plain].sort((a, b) => pieceStrength(b) - pieceStrength(a))[0];
    expect(tabs(top)).toBe(0);
    expect(sockets(top)).toBeGreaterThanOrEqual(2);
  });
});

describe('loops in the real pieces', () => {
  it('lets a hook turn the spark back into each powerful piece with two sockets, shape for shape', () => {
    // A hook stands in for the written hooks, which were merged into pieces of their own size: a socket square at one
    // end and a tab square at the other, coloured to take the big piece's tab and feed its other socket. Every way of
    // putting the big piece at the entry and the hook on the board is tried, hooks of two to five cells.
    const shapes: [number, number][][] = [[[0, 0], [1, 0]], [[0, 0], [1, 0], [1, 1]], [[0, 0], [1, 0], [2, 0]], [[0, 0], [1, 0], [1, 1], [1, 2]], [[0, 0], [0, 1], [1, 1], [2, 1], [2, 0]], [[0, 0], [1, 0], [2, 0], [2, -1], [2, -2]]];
    for (const big of ['monsoon', 'meteor', 'cyclone', 'forge', 'whirlpool']) {
      const tab = defs[big].ports.find((p) => p.kind === 'tab')!;
      const socket = defs[big].ports.filter((p) => p.kind === 'socket').at(-1)!;
      const loops = shapes.some((cells) => {
        const last = cells.at(-1)!;
        const made: PieceDef = { ...hook, cells, ports: [{ x: 0, y: 0, type: tab.type, kind: 'socket' }, { x: last[0], y: last[1], type: socket.type, kind: 'tab' }] };
        const withHook = { ...defs, hook: made };
        const start = makeBoard(rules, [[{ uid: 'big', def: big, owner: 0 }, { uid: 'hook', def: 'hook', owner: 0 }]]);
        return hangings(defs[big], { ...start.sources[0], type: null }).some((h) => {
          const put = placePiece(start, withHook, 'big', h.x, h.y, h.rot);
          if (!put.ok) return false;
          for (let y = 0; y < start.height; y++) {
            for (let x = 0; x < start.width; x++) {
              for (const rot of [0, 1, 2, 3] as const) {
                const r = placePiece(put.value, withHook, 'hook', x, y, rot);
                if (r.ok && resolveChain(r.value, withHook, rules).map((s) => s.uid).join() === 'big,hook,big') return true;
              }
            }
          }
          return false;
        });
      });
      expect(loops, big).toBe(true);
    }
  });
});

describe('the deal', () => {
  it('gives each player the counts in the rules, with no repeats in one hand', () => {
    const hands = dealHands(pieceList, rules, 4, 123);
    expect(hands).toHaveLength(4);
    for (const hand of hands) {
      const ordinary = hand.filter((p) => !defs[p.def].rare);
      expect(ordinary).toHaveLength(7);
      expect(new Set(hand.map((p) => p.def)).size).toBe(hand.length);
      const ofSize = (n: number) => ordinary.filter((p) => defs[p.def].cells.length === n).length;
      expect([1, 2, 3, 4].map(ofSize)).toEqual([3, 2, 1, 1]);
      expect(hand).toHaveLength(7);
    }
  });

  it('is the same for the same seed and differs between seeds', () => {
    const a = JSON.stringify(dealHands(pieceList, rules, 2, 7));
    expect(JSON.stringify(dealHands(pieceList, rules, 2, 7))).toBe(a);
    expect(JSON.stringify(dealHands(pieceList, rules, 2, 8))).not.toBe(a);
  });

  it('has pieces with more than one tab, and powerful pieces with more than one socket', () => {
    const count = (kind: string, n: number) => pieceList.filter((p) => p.ports.filter((port) => port.kind === kind).length >= n);
    expect(count('tab', 2).length).toBeGreaterThan(0);
    const twoSockets = count('socket', 2);
    expect(twoSockets.length).toBeGreaterThan(0);
    // Powerful means big: no two-socket piece is smaller than three cells.
    for (const p of twoSockets) expect(p.cells.length).toBeGreaterThanOrEqual(3);
    // Some pieces have no tab at all and end a branch.
    expect(pieceList.filter((p) => p.ports.every((port) => port.kind === 'socket')).length).toBeGreaterThanOrEqual(5);
    // A good share of the pool splits or merges the spark.
    const either = pieceList.filter((p) => count('tab', 2).includes(p) || twoSockets.includes(p));
    expect(either.length * 3).toBeGreaterThanOrEqual(pieceList.length);
  });

  it('makes a legal empty board with room for every piece', () => {
    const b = makeBoard(rules, dealHands(pieceList, rules, 2, 99));
    expect(findProblem(b, defs)).toBeNull();
    for (const uid of Object.keys(b.pieces)) expect(legalSpots(b, defs, uid, 0).length).toBeGreaterThan(0);
  });
});

describe('rare pieces', () => {
  const many = Array.from({ length: 300 }, (_, i) => generateRare(makeRng(i + 1), `rare-${i}`, rules));

  it('are sound pieces: one continuous shape of 5 to 8 cells with a west socket on the handle', () => {
    expect(many.flatMap(pieceProblems)).toEqual([]);
    for (const p of many) {
      expect(p.rare).toBe(true);
      expect(p.cells.length).toBeGreaterThanOrEqual(5);
      expect(p.cells.length).toBeLessThanOrEqual(8);
    }
  });

  it('come in many shapes, some with several sockets, several tabs or no tab', () => {
    expect(new Set(many.map((p) => JSON.stringify(p.cells))).size).toBeGreaterThan(100);
    const tabs = (p: (typeof many)[number]) => p.ports.filter((port) => port.kind === 'tab').length;
    expect(many.some((p) => p.ports.length - tabs(p) > 1)).toBe(true);
    expect(many.some((p) => tabs(p) > 1)).toBe(true);
    expect(many.some((p) => tabs(p) === 0)).toBe(true);
  });

  it('can always take the spark at the entry, even on the one-player board', () => {
    for (const p of many) {
      const b = makeBoard(rules, [[{ uid: 'r', def: p.id, owner: 0 }]]);
      const source = b.sources[0];
      const r = placePiece(b, { [p.id]: p }, 'r', source.x, source.y, 0);
      // The only thing that may stop it is one of its own tabs pointing off the board.
      if (!r.ok) expect(r.reason).toMatch(/edge of the board/);
      else expect(resolveChain(r.value, { [p.id]: p }, rules)).toHaveLength(1);
    }
    const fits = many.filter((p) => placePiece(makeBoard(rules, [[{ uid: 'r', def: p.id, owner: 0 }]]), { [p.id]: p }, 'r', 0, Math.floor((rules.rowsBase + rules.rowsPerPlayer - 1) / 2), 0).ok).length;
    // Most fit there outright; the rest have a tab that needs more room above or below.
    expect(fits * 10).toBeGreaterThan(many.length * 6);
  });

  it('are the same for the same seed', () => {
    expect(generateRare(makeRng(42), 'x', rules)).toEqual(generateRare(makeRng(42), 'x', rules));
  });

  it('are stronger the more complex the shape, the more sockets and the fewer tabs', () => {
    expect(rareStrength(6, 10, 1, 1, rules)).toBeGreaterThan(rareStrength(6, 6, 1, 1, rules));
    expect(rareStrength(6, 6, 2, 1, rules)).toBeGreaterThan(rareStrength(6, 6, 1, 1, rules));
    expect(rareStrength(6, 6, 1, 0, rules)).toBeGreaterThan(rareStrength(6, 6, 1, 1, rules));
    expect(rareStrength(6, 6, 1, 1, rules)).toBeGreaterThan(rareStrength(6, 6, 1, 2, rules));
    expect(rareStrength(8, 6, 1, 1, rules)).toBeGreaterThan(rareStrength(5, 6, 1, 1, rules));
    // 6 cells at 30 each is 180. Four corners beyond a plain block add 32%, one extra socket 40%, no tab 75%: 247% in all.
    expect(rareStrength(6, 8, 2, 0, rules)).toBe(Math.floor((180 * 247) / 100));
  });

  it('never makes a rare piece stronger than the cap', () => {
    expect(rareStrength(8, 16, 3, 0, rules)).toBe(rules.rare.cap);
    for (const p of many) expect(pieceStrength(p)).toBeLessThanOrEqual(rules.rare.cap);
  });

  it('give each piece the strength its shape and connectors earn', () => {
    for (const p of many) {
      const tabs = p.ports.filter((port) => port.kind === 'tab').length;
      const earned = rareStrength(p.cells.length, shapeComplexity(p), p.ports.length - tabs, tabs, rules);
      // Splitting the strength between two effects or several hits can round a little away.
      expect(earned - pieceStrength(p)).toBeGreaterThanOrEqual(0);
      expect(earned - pieceStrength(p)).toBeLessThan(30);
    }
  });

  it('are dealt to some players and not others, and fit on the board', () => {
    const deals = Array.from({ length: 40 }, (_, seed) => dealAll(pieceList, rules, 2, seed + 1));
    const counts = deals.flatMap((d) => d.hands.map((hand) => hand.filter((p) => d.generated[p.def].rare).length));
    expect(counts.some((n) => n === 1)).toBe(true);
    expect(counts.some((n) => n === 0)).toBe(true);
    for (const d of deals) {
      const all = { ...defs, ...d.generated };
      const b = makeBoard(rules, d.hands);
      for (const uid of Object.keys(b.pieces)) expect([0, 1, 2, 3].some((rot) => legalSpots(b, all, uid, rot as 0 | 1 | 2 | 3).length > 0)).toBe(true);
    }
  });
});

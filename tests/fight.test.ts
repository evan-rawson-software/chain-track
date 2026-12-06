import { describe, expect, it } from 'vitest';
import { adjust, chainTotals, chargeBonus, intentFor, playRound, resolveChain, scaled, startFight } from '../src/rules';
import type { EnemyDef, Intent, ResolvedIntent } from '../src/rules';
import { board, testDefs as defs, testRules as rules } from './helpers';

type B = ReturnType<typeof board>;
const calm: ResolvedIntent = { name: 'Wait', attack: 0, guard: 0, jammed: [], jamColumns: [], jamRows: [], cuts: [], thorns: 0, exposed: false };
const enemy = (intents: Intent[], healthPerPlayer = 1000, ramp = 0): EnemyDef => ({ id: 'dummy', name: 'Dummy', blurb: '', healthPerPlayer, ramp, intents });
const run = (b: B, intent = calm) => resolveChain(b, defs, rules, intent);
const order = (b: B, intent = calm) => run(b, intent).map((s) => s.uid);
const charges = (b: B, intent = calm) => run(b, intent).map((s) => s.charge);
const jamCells = (b: B, cells: [number, number][]): ResolvedIntent => ({ ...calm, jammed: cells.map(([x, y]) => y * b.width + x) });
// One player: the spark enters from the west at 0,1.
const ROW = ['ee@0,1', 'ee#2@1,1', 'ee#3@2,1', 'ee#4@3,1'];

describe('the spark', () => {
  it('fires the piece at the source when a connector faces it', () => {
    expect(order(board(1, ['ee@0,1']))).toEqual(['ee']);
  });

  it('does not enter a piece with no socket facing the source', () => {
    // "ne" has its socket on top.
    expect(order(board(1, ['ne@0,1']))).toEqual([]);
  });

  it('travels along links, and the path is the firing order', () => {
    expect(order(board(1, ROW))).toEqual(['ee', 'ee#2', 'ee#3', 'ee#4']);
  });

  it('never reaches a piece that is not connected', () => {
    // A gap at 2,1 strands ee#3; ee#4 sits apart on another row.
    expect(order(board(1, ['ee@0,1', 'ee#2@1,1', 'ee#3@3,1', 'ee#4@5,3']))).toEqual(['ee', 'ee#2']);
  });

  it('turns corners through a bent piece', () => {
    // West in, south out, into a piece whose socket is on top.
    expect(order(board(1, ['bend@0,1', 'ne@0,2']))).toEqual(['bend', 'ne']);
  });

  it('splits at a piece with several connectors, one whole branch before the next', () => {
    // fork lists its north tab before its south one.
    const b = board(1, ['fork@0,1', 'ne@0,2', 'ee@1,2', 'se@0,0']);
    expect(order(b)).toEqual(['fork', 'se', 'ne', 'ee']);
  });

  it('fires a piece with one socket once', () => {
    const steps = run(board(1, ['fork@0,1', 'se@0,0', 'ne@0,2']));
    expect(new Set(steps.map((s) => s.uid)).size).toBe(steps.length);
  });
});

describe('loops', () => {
  // twin takes the spark from the west, sends it east, and three corner pieces
  // bring it round into twin's second socket from below.
  const LOOP = ['twin@0,1', 'bend@1,1', 'bend#2@1,2:1', 'bend#3@0,2:2'];

  it('fires a two-socket piece again when the spark comes back round to its other socket', () => {
    expect(order(board(1, LOOP))).toEqual(['twin', 'bend', 'bend#2', 'bend#3', 'twin']);
  });

  it('gives the second firing the Charge built up round the loop', () => {
    const steps = run(board(1, LOOP));
    expect(steps.map((s) => s.charge)).toEqual([0, 1, 2, 3, 4]);
    expect([steps[0].results[0].value, steps[4].results[0].value]).toEqual([10, 18]);
  });

  it('stops there: every socket takes the spark once a round', () => {
    const steps = run(board(1, LOOP));
    expect(steps).toHaveLength(5);
    expect(steps.filter((s) => s.uid === 'bend')).toHaveLength(1);
  });

  it('fires a two-socket piece twice when two branches of a split each reach a socket', () => {
    // fork sends the spark up and down; both branches turn east into the tall piece.
    const steps = run(board(1, ['fork@0,1', 'se@0,0', 'ne@0,2', 'merge@1,0']));
    expect(steps.map((s) => [s.uid, s.charge])).toEqual([['fork', 0], ['se', 1], ['merge', 2], ['ne', 1], ['merge', 2]]);
  });

  it('fires a two-socket piece once when only one socket is fed', () => {
    expect(order(board(1, ['twin@0,1', 'ee@1,1']))).toEqual(['twin', 'ee']);
  });

  it('does not fire a jammed piece on either pass', () => {
    const b = board(1, LOOP);
    const steps = run(b, jamCells(b, [[0, 1]]));
    expect(steps.filter((s) => s.uid === 'twin').map((s) => s.fired)).toEqual([false, false]);
  });

  it('counts both firings in a round', () => {
    const e = enemy([{ name: 'Wait' }], 1000);
    const f = playRound(startFight(board(1, LOOP), e, rules), defs, e, rules).fight;
    // twin 10, corners 12, 14, 16, twin again 18.
    expect(f.enemy.health).toBe(1000 - 70);
  });
});

describe('Charge', () => {
  it('adds 20% per point, rounded down', () => {
    expect([scaled(10, 0, rules), scaled(10, 3, rules), scaled(4, 1, rules), scaled(4, 2, rules)]).toEqual([10, 16, 4, 5]);
  });

  it('is worth less for each extra point once the rules say so', () => {
    const stepped = { ...rules, chargeSteps: [{ upTo: 4, percent: 20 }, { upTo: 8, percent: 10 }, { upTo: null, percent: 3 }] };
    expect([0, 1, 4, 5, 8, 9, 20].map((c) => chargeBonus(c, stepped))).toEqual([0, 20, 80, 90, 120, 123, 156]);
    expect(scaled(10, 8, stepped)).toBe(22);
    // It never goes down as Charge goes up.
    for (let c = 1; c < 40; c++) expect(chargeBonus(c, stepped)).toBeGreaterThan(chargeBonus(c - 1, stepped));
  });

  it('grows by one for each piece along the path', () => {
    expect(charges(board(1, ROW))).toEqual([0, 1, 2, 3]);
    expect(chainTotals(run(board(1, ROW)), calm).damage).toBe(10 + 12 + 14 + 16);
  });

  it('counts pieces, not cells', () => {
    expect(charges(board(1, ['bar@0,1', 'ee@2,1']))).toEqual([0, 1]);
  });

  it('is passed to every branch of a split', () => {
    const steps = run(board(1, ['ee@0,1', 'fork@1,1', 'se@1,0', 'ne@1,2']));
    expect(steps.map((s) => [s.uid, s.charge])).toEqual([['ee', 0], ['fork', 1], ['se', 2], ['ne', 2]]);
  });

  it('gets extra from an amplifier', () => {
    const steps = run(board(1, ['amp@0,1', 'ee@1,1']));
    expect(steps[1].charge).toBe(3);
    expect(steps[1].results[0].value).toBe(16);
  });

  it('applies to each hit of a piece that hits several times', () => {
    const steps = run(board(1, ['ee@0,1', 'ell@1,1']));
    expect(steps[1].results[0]).toEqual({ kind: 'damage', value: 6, hits: 3 });
  });

  it('carries from one player\'s piece into another\'s', () => {
    expect(charges(board(2, ['ee@0,2', '2.ee#2@1,2', 'ee#3@2,2']))).toEqual([0, 1, 2]);
  });
});

describe('intents', () => {
  it('scales attack and guard with the number of players', () => {
    const e = enemy([{ name: 'Hit', attack: 5, guard: 3 }]);
    expect(intentFor(e, 1, board(1, [])).attack).toBe(5);
    expect(intentFor(e, 1, board(2, []))).toMatchObject({ attack: 10, guard: 6 });
  });

  it('gives the enemy extra health for each player beyond the first', () => {
    const e = enemy([{ name: 'Wait' }], 100);
    const grown = { ...rules, enemyHealthPerExtraPlayerPercent: 15 };
    expect([1, 2, 4].map((n) => startFight(board(n, []), e, grown).enemy.maxHealth)).toEqual([100, 230, 580]);
    expect(startFight(board(4, []), e, rules).enemy.maxHealth).toBe(400);
  });

  it('repeats the list and ramps attacks each time round', () => {
    const e = enemy([{ name: 'A', attack: 5 }, { name: 'B', guard: 4 }], 1000, 2);
    const b = board(1, []);
    expect(intentFor(e, 2, b).name).toBe('B');
    expect(intentFor(e, 3, b)).toMatchObject({ name: 'A', attack: 7 });
    expect(intentFor(e, 4, b).attack).toBe(0);
  });

  it('jams whole columns and named rows', () => {
    const b = board(1, []); // 8 by 4
    const cols = intentFor(enemy([{ name: 'J', jam: { columns: [3] } }]), 1, b);
    expect(cols.jammed).toEqual([3, 11, 19, 27]);
    const rows = intentFor(enemy([{ name: 'J', jam: { rows: ['middle'] } }]), 1, b);
    expect(rows.jamRows).toEqual([1, 2]);
    expect(rows.jammed).toHaveLength(16);
    expect(intentFor(enemy([{ name: 'J', jam: { rows: ['top', 'bottom'] } }]), 1, board(2, [])).jamRows).toEqual([0, 5]);
  });

  it('places cuts between columns and through the middle', () => {
    const it2 = intentFor(enemy([{ name: 'C', sever: { afterColumns: [2, 7], afterRows: ['middle'] } }]), 1, board(2, []));
    // A cut after the last column would be off the board.
    expect(it2.cuts).toEqual([{ axis: 'v', after: 2 }, { axis: 'h', after: 2 }]);
  });
});

describe('jams', () => {
  it('stops a jammed piece from firing but lets the spark through with no Charge', () => {
    const b = board(1, ROW);
    const steps = run(b, jamCells(b, [[1, 1]]));
    expect(steps.map((s) => s.fired)).toEqual([true, false, true, true]);
    expect(steps.map((s) => s.charge)).toEqual([0, 0, 0, 1]);
    expect(steps[2].broke).toBe('jam');
  });

  it('stops a large piece when any one of its cells is jammed', () => {
    const b = board(1, ['ell@0,1']);
    expect(run(b, jamCells(b, [[1, 2]]))[0].fired).toBe(false);
  });

  it('does not stop an anchored piece', () => {
    const b = board(1, ['ee@0,1', 'anchor@1,1', 'ee#2@2,1']);
    const steps = run(b, jamCells(b, [[1, 1]]));
    expect(steps.map((s) => [s.fired, s.charge])).toEqual([[true, 0], [true, 1], [true, 2]]);
  });
});

describe('cuts', () => {
  it('resets Charge for a link that crosses the line', () => {
    const steps = run(board(1, ROW), { ...calm, cuts: [{ axis: 'v', after: 1 }] });
    expect(steps.map((s) => s.charge)).toEqual([0, 1, 0, 1]);
    expect(steps[2].broke).toBe('cut');
  });

  it('does nothing to a single piece lying across it', () => {
    expect(charges(board(1, ['ee@0,1', 'bar@1,1', 'ee#2@3,1']), { ...calm, cuts: [{ axis: 'v', after: 1 }] })).toEqual([0, 1, 2]);
  });

  it('cuts links going down as well as across', () => {
    const b = board(1, ['bend@0,1', 'ne@0,2']);
    expect(charges(b, { ...calm, cuts: [{ axis: 'h', after: 1 }] })).toEqual([0, 0]);
    expect(charges(b, { ...calm, cuts: [{ axis: 'v', after: 0 }] })).toEqual([0, 1]);
  });
});

describe('a round', () => {
  const fight = (entries: string[], e: EnemyDef, players = 1) => startFight(board(players, entries), e, rules);

  it('lets block absorb the attack, and clears it afterwards', () => {
    const e = enemy([{ name: 'Hit', attack: 15 }]);
    const one = playRound(fight(['blk@0,1'], e), defs, e, rules);
    expect(one.fight.party.health).toBe(25);
    expect(playRound(one.fight, defs, e, rules).fight.party.health).toBe(20);
  });

  it('hurts the enemy and moves to the next round', () => {
    const e = enemy([{ name: 'Wait' }], 100);
    const r = playRound(fight(['ee@0,1', 'ee#2@1,1'], e), defs, e, rules);
    expect(r.fight).toMatchObject({ round: 2, result: 'ongoing' });
    expect(r.fight.enemy.health).toBe(78);
  });

  it('does nothing with pieces the spark cannot reach', () => {
    const e = enemy([{ name: 'Wait' }], 100);
    expect(playRound(fight(['ee@3,3'], e), defs, e, rules).fight.enemy.health).toBe(100);
  });

  it('makes a guard absorb the next chain only', () => {
    const e = enemy([{ name: 'Guard', guard: 15 }, { name: 'Wait' }, { name: 'Wait' }], 100);
    let f = fight(['ee@0,1'], e);
    f = playRound(f, defs, e, rules).fight;
    expect(f.enemy).toMatchObject({ health: 90, block: 15 });
    f = playRound(f, defs, e, rules).fight;
    expect(f.enemy).toMatchObject({ health: 90, block: 0 });
    expect(playRound(f, defs, e, rules).fight.enemy.health).toBe(80);
  });

  it('doubles damage against an exposed enemy', () => {
    const e = enemy([{ name: 'Open', exposed: true }], 100);
    expect(playRound(fight(['ee@0,1'], e), defs, e, rules).fight.enemy.health).toBe(80);
  });

  it('charges thorns for every hit, and block built earlier absorbs them', () => {
    const e = enemy([{ name: 'Thorns', thorns: 2 }]);
    expect(playRound(fight(['ell@0,1'], e), defs, e, rules).fight.party.health).toBe(24);
    expect(playRound(fight(['blk@0,1', 'ell@1,1'], e), defs, e, rules).fight.party.health).toBe(30);
  });

  it('lowers the attack with weaken, never below 0', () => {
    const e = enemy([{ name: 'Hit', attack: 6 }]);
    const r = playRound(fight(['weak@0,1'], e), defs, e, rules);
    expect(r.fight.party.health).toBe(30);
    expect(r.events.find((ev) => ev.type === 'enemy')).toMatchObject({ attack: 0, damage: 0 });
  });

  it('heals, but not above full health', () => {
    const e = enemy([{ name: 'Hit', attack: 8 }, { name: 'Wait' }]);
    let f = playRound(fight(['heal@0,1'], e), defs, e, rules).fight;
    expect(f.party.health).toBe(22);
    f = playRound(f, defs, e, rules).fight;
    expect(f.party.health).toBe(30);
  });

  it('is won the moment the enemy falls, before it can act', () => {
    const e = enemy([{ name: 'Hit', attack: 999 }], 15);
    const r = playRound(fight(['ee@0,1', 'ee#2@1,1', 'ee#3@2,1'], e), defs, e, rules);
    expect(r.fight.result).toBe('won');
    expect(r.fight.party.health).toBe(30);
    expect(r.events.filter((ev) => ev.type === 'piece')).toHaveLength(2);
    expect(r.events.at(-1)).toEqual({ type: 'result', result: 'won' });
  });

  it('is lost when party health reaches 0', () => {
    const e = enemy([{ name: 'Hit', attack: 30 }]);
    expect(playRound(fight([], e), defs, e, rules).fight).toMatchObject({ result: 'lost', party: { health: 0 } });
  });

  it('gives the same result every time for the same inputs', () => {
    const e = enemy([{ name: 'Hit', attack: 7, jam: { columns: [1] } }], 60);
    const play = () => {
      let f = fight(['ee@0,2', 'fork@1,2', '2.se@1,1', 'ne@1,3'], e, 2);
      const log = [];
      while (f.result === 'ongoing' && f.round < 50) {
        const r = playRound(f, defs, e, rules);
        log.push(r.events);
        f = r.fight;
      }
      return JSON.stringify(log);
    };
    expect(play()).toBe(play());
  });
});

describe('adjustments', () => {
  const e = enemy([{ name: 'Wait' }]);

  it('costs the owner one adjustment and leaves the other player alone', () => {
    const f = startFight(board(2, ['ee@0,2', '2.ee#2@4,4']), e, rules);
    const r = adjust(f, defs, { kind: 'place', uid: 'ee#2', x: 1, y: 2, rot: 0 });
    expect(r.ok && r.value.movesLeft).toEqual([2, 1]);
  });

  it('counts a move with a turn as one adjustment', () => {
    const f = startFight(board(1, ['bend@0,1']), e, rules);
    const r = adjust(f, defs, { kind: 'place', uid: 'bend', x: 4, y: 2, rot: 2 });
    expect(r.ok && r.value.movesLeft).toEqual([1]);
  });

  it('refuses once the player has none left', () => {
    let f = startFight(board(1, ['ee@0,1']), e, rules);
    for (const x of [1, 2]) {
      const r = adjust(f, defs, { kind: 'place', uid: 'ee', x, y: 1, rot: 0 });
      if (!r.ok) throw new Error(r.reason);
      f = r.value;
    }
    expect(adjust(f, defs, { kind: 'place', uid: 'ee', x: 3, y: 1, rot: 0 }).ok).toBe(false);
  });

  it('does not charge for a move that is refused, or for no move at all', () => {
    const f = startFight(board(1, ['ee@0,1', 'tt']), e, rules);
    expect(adjust(f, defs, { kind: 'place', uid: 'tt', x: 1, y: 1, rot: 0 }).ok).toBe(false);
    expect(adjust(f, defs, { kind: 'place', uid: 'ee', x: 0, y: 1, rot: 0 }).ok).toBe(false);
    expect(f.movesLeft).toEqual([2]);
  });

  it('gives everyone their adjustments back each round', () => {
    const f = startFight(board(1, ['ee@0,1']), e, rules);
    const r = adjust(f, defs, { kind: 'bench', uid: 'ee' });
    if (!r.ok) throw new Error(r.reason);
    expect(playRound(r.value, defs, e, rules).fight.movesLeft).toEqual([2]);
  });
});

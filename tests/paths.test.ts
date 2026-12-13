// Path-reading pieces (proposed, 2026-12-12): set-ups that mark the pieces after them on their branch, payoffs that
// read what fired before them in this spark of their side, and the record of the spark that they read.
import { describe, expect, it } from 'vitest';
import { effectsAt, playFight, resolveChain, startFight } from '../src/rules';
import { effectStrength, readsPath } from '../src/rules';
import type { Effect, Fight, FightEvent } from '../src/rules';
import { board, testDefs as defs, firstSparks, testEnemy, testRules as rules } from './helpers';
/** Each side's first spark: what a round was before 2026-12-12. */
const playRound = (f: Fight, _defs = defs, _rules = rules) => firstSparks(f);

type B = ReturnType<typeof board>;
const run = (b: B) => resolveChain(b, defs, rules);
/** What each piece came to on its own, by uid: "kind value" for each result. */
const results = (b: B) => run(b).map((s) => `${s.uid}: ${s.results.map((r) => `${r.kind} ${r.value}${r.primed ? ' primed' : ''}${r.ignited ? ' ignited' : ''}${r.alone ? ' alone' : ''}${r.barb ? ` barb ${r.barb}` : ''}`).join(', ')}`);
function fight(party: string[], foe: string[], health = 1000): Fight {
  return startFight(board(1, party), testEnemy(health), rules, defs, { foe: board(1, foe) });
}
type PieceEvent = Extract<FightEvent, { type: 'piece' }>;
const pieceEvents = (events: FightEvent[]) => events.filter((ev): ev is PieceEvent => ev.type === 'piece');

describe('Ignite', () => {
  it('makes every attack after it on its branch add burn, raised by its Charge, and nothing before it or on another branch', () => {
    expect(results(board(1, ['ee@0,1', 'ign@1,1', 'ee#2@2,1', 'blk@3,1', 'ee#3@4,1']))).toEqual([
      'ee: damage 10',
      'ign: ignite 6',
      'ee#2: damage 14, burn 6 ignited',
      'blk: block 16',
      'ee#3: damage 18, burn 6 ignited',
    ]);
    // fork splits the spark: the Ignite on the upper branch reaches the attack after it there, not the one below.
    expect(results(board(1, ['fork@0,1', 'se@0,0', 'ign@1,0', 'ee@2,0', 'ne@0,2', 'ee#2@1,2']))).toEqual([
      'fork: damage 10',
      'se: damage 12',
      'ign: ignite 7',
      'ee: damage 16, burn 7 ignited',
      'ne: damage 12',
      'ee#2: damage 14',
    ]);
  });

  it('works on the enemy\'s board: the party burns as its spark starts again once the enemy\'s ignited attack has fired', () => {
    // The enemy's ign fires at beat 0 and its ee at beat 1 (12 damage, and burn 5 on the party: ign has no Charge).
    // The party's spark starts again at beat 4 and takes the 5 (it has no block to stop it).
    const r = playFight(fight(['ee#5@0,1', 'ee#6@1,1', 'ee#7@2,1'], ['ign@0,1', 'ee@1,1']), defs, rules, 5);
    const ticks = r.events.filter((ev): ev is Extract<FightEvent, { type: 'spark' }> => ev.type === 'spark' && ev.side === 'party').map((ev) => ev.burnTaken);
    expect(ticks).toEqual([0, 5]);
  });
});

describe('Prime', () => {
  it('doubles the first attack after it on its branch, and only that one', () => {
    expect(results(board(1, ['prm@0,1', 'blk@1,1', 'ee@2,1', 'ee#2@3,1']))).toEqual(['prm: prime 0', 'blk: block 12', 'ee: damage 28 primed', 'ee#2: damage 16']);
  });

  it('is used by the first attack to fire after it, whichever branch it is on', () => {
    const steps = run(board(1, ['prm@0,1', 'fork@1,1', 'se@1,0', 'ee@2,0', 'ne@1,2', 'ee#2@2,2']));
    expect(steps.filter((s) => s.results.some((r) => r.primed)).map((s) => s.uid)).toEqual(['fork']);
  });

  it('works on the enemy\'s board', () => {
    // The enemy's ee fires at beat 1 with Charge 1: 12, doubled to 24.
    expect(playRound(fight([], ['prm@0,1', 'ee@1,1']), defs, rules).fight.party.health).toBe(30 - 24);
  });
});

describe('Barb', () => {
  it('makes each block piece after it on its branch also deal that share of its block as a hit', () => {
    expect(results(board(1, ['barbp@0,1', 'blk@1,1']))).toEqual(['barbp: barb 50', 'blk: block 12 barb 50']);
    // 12 block, and 6 of it as damage.
    const r = playRound(fight(['barbp@0,1', 'blk@1,1'], []), defs, rules);
    expect(r.fight.enemy.health).toBe(1000 - 6);
    expect(pieceEvents(r.events).find((ev) => ev.step.uid === 'blk')!.dealt).toBe(6);
  });

  it('works on the enemy\'s board', () => {
    expect(playRound(fight([], ['barbp@0,1', 'blk@1,1']), defs, rules).fight.party.health).toBe(30 - 6);
  });

  it('is a percent: Charge does not raise it, and an enemy\'s strength does not scale it', () => {
    expect(run(board(1, ['ee@0,1', 'ee#2@1,1', 'barbp@2,1'])).at(-1)!.results[0].value).toBe(50);
    expect(effectsAt(defs.barbp.effects, 10)).toEqual(defs.barbp.effects);
  });
});

describe('payoffs that count what fired before them in this spark', () => {
  it('count burn: pieces that added burn, an ignited attack included', () => {
    // perburn: 10 + 5 for the one burn piece before it, at Charge 1.
    expect(results(board(1, ['burn@0,1', 'perburn@1,1']))[1]).toBe('perburn: damage 18');
    // ee is ignited, so it counts; perburn is ignited too, but only what fired before it counts: 10 + 5 at Charge 2 = 21.
    expect(results(board(1, ['ign@0,1', 'ee@1,1', 'perburn@2,1']))[2]).toBe('perburn: damage 21, burn 5 ignited');
  });

  it('count block pieces, attacks, steals and pieces that hurt their own side', () => {
    expect(results(board(1, ['blk@0,1', 'blk#2@1,1', 'perblk@2,1']))[2]).toBe('perblk: damage 28');
    expect(results(board(1, ['ee@0,1', 'peratk@1,1']))[1]).toBe('peratk: block 18');
    expect(results(board(1, ['steal@0,1', 'persteal@1,1']))[1]).toBe('persteal: damage 18');
    expect(results(board(1, ['wild@0,1', 'perback@1,1']))[1]).toBe('perback: damage 18');
    // Nothing before it: as written.
    expect(results(board(1, ['perblk@0,1']))).toEqual(['perblk: damage 10']);
  });

  it('count the hits the side has landed, so a hit a ward stops does not count', () => {
    // On its own every hit lands: two before it, 10 + 10 at Charge 2 = 28.
    expect(results(board(1, ['ee@0,1', 'ee#2@1,1', 'perhit@2,1']))[2]).toBe('perhit: damage 28');
    // The enemy's ward fires at beat 0, after the party's first piece: it stops the second hit, so perhit counts 1: 15 at Charge 2 = 21.
    const r = playRound(fight(['ee@0,1', 'ee#2@1,1', 'perhit@2,1'], ['ward@0,1']), defs, rules);
    expect(pieceEvents(r.events).find((ev) => ev.step.uid === 'perhit')!.step.results[0].value).toBe(21);
  });

  it('count pieces that have fired twice: a loop back into this piece, or an echo', () => {
    // pertwin takes the spark again through its second socket: the second time it counts itself. 15 at Charge 4 = 27.
    const loop = run(board(1, ['pertwin@0,1', 'bend@1,1', 'bend#2@1,2:1', 'bend#3@0,2:2']));
    expect(loop.filter((s) => s.uid === 'pertwin').map((s) => s.results[0].value)).toEqual([10, 27]);
    // An echo makes ee fire twice, which counts for the payoff after it: 15 at Charge 2 = 21.
    const r = playRound(fight(['echo@0,1', 'ee@1,1', 'pertwice@2,1'], []), defs, rules);
    expect(pieceEvents(r.events).find((ev) => ev.step.uid === 'pertwice')!.step.results[0].value).toBe(21);
  });

  it('count block pieces touching it (walls)', () => {
    // tt above perwall and blk before it both block: 10 + 10 at Charge 1 = 24.
    expect(results(board(1, ['blk@0,1', 'perwall@1,1', 'tt@1,0']))[1]).toBe('perwall: damage 24');
  });

  it('work on the enemy\'s board, scaled with its strength', () => {
    // The enemy's perblk at 50%: (10 + 5) at Charge 1 = 18, then 50% = 9.
    const f = startFight(board(1, []), testEnemy(1000), rules, defs, { foe: board(1, ['blk@0,1', 'perblk@1,1']), foePercent: 50 });
    expect(playRound(f, defs, rules).fight.party.health).toBe(30 - 9);
    expect(effectsAt(defs.perblk.effects, 50)).toEqual([{ kind: 'damage', amount: 5, per: { count: 'block', amount: 2 } }]);
  });
});

describe('Alone', () => {
  it('doubles damage while no other piece stands in its columns', () => {
    expect(results(board(1, ['ee@0,1', 'alone@1,1']))[1]).toBe('alone: damage 24 alone');
    expect(results(board(1, ['ee@0,1', 'alone@1,1', 'tt@1,3']))[1]).toBe('alone: damage 12');
  });

  it('works on the enemy\'s board', () => {
    expect(playRound(fight([], ['alone@0,1']), defs, rules).fight.party.health).toBe(30 - 20);
  });
});

describe('the record of a spark', () => {
  it('lists each side\'s firings in order, with what each landed, its branch, its hits and whether the spark looped back into it', () => {
    const LOOP = ['twin@0,1', 'bend@1,1', 'bend#2@1,2:1', 'bend#3@0,2:2'];
    const f = startFight(board(1, LOOP), testEnemy(1000), rules, defs, { foe: board(1, ['fork@0,1', 'se@0,0', 'blk@1,0', 'ne@0,2', 'ee@1,2']), party: { health: 500, maxHealth: 500 } });
    const c = playFight(f, defs, rules, 5);
    expect(c.record.party[0].map((f) => `${f.uid} ${f.branch} ${f.hits} ${f.loop}`)).toEqual(['twin 0 1 false', 'bend 0 1 false', 'bend#2 0 1 false', 'bend#3 0 1 false', 'twin 0 1 true']);
    // The enemy's split starts two branches: each is named by its first stop on the path. They fire in time order.
    expect(c.record.foe[0].map((f) => `${f.uid} ${f.branch} ${f.kinds.join('+')} ${f.main}`)).toEqual(['fork 0 damage damage', 'se 1 damage damage', 'ne 3 damage damage', 'blk 1 block block', 'ee 3 damage damage']);
  });

  it('is made afresh each time the side\'s spark starts again', () => {
    const r = playFight(fight(['ee@0,1'], []), defs, rules, 12);
    expect(r.record.party.map((spark) => spark.length)).toEqual([1, 1, 1]);
    expect(r.record.party.map((spark) => spark[0].time)).toEqual([0, 4, 8]);
  });
});

describe('the strength of path-reading pieces', () => {
  it('is what they do alone: a set-up is worth a little, a payoff counts as if it counted once', () => {
    expect(effectStrength({ kind: 'ignite', amount: 10 })).toBe(20);
    expect(effectStrength({ kind: 'prime' })).toBe(40);
    expect(effectStrength({ kind: 'damage', amount: 10, per: { count: 'hit', amount: 5 } })).toBe(15);
    expect(effectStrength({ kind: 'damage', amount: 12, alone: true })).toBe(18);
  });

  it('marks which pieces read the path, so the strength tests for plain pieces leave them out', () => {
    const plain: Effect[] = [{ kind: 'damage', amount: 10, finish: true }];
    expect(readsPath({ ...defs.ee, effects: plain })).toBe(false);
    for (const id of ['ign', 'prm', 'barbp', 'perburn', 'peratk', 'alone']) expect(readsPath(defs[id]), id).toBe(true);
  });
});

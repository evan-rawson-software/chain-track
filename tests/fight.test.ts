import { describe, expect, it } from 'vitest';
import { adjust, atStrength, chargeBonus, clash, effectsAt, fatigueOn, fatigueShare, playRound, resolveChain, scaled, startFight, touchingOf } from '../src/rules';
import type { Effect, Fight, FightEvent, Marks } from '../src/rules';
import { board, testDefs as defs, testEnemy, testRules as rules } from './helpers';

type B = ReturnType<typeof board>;
const calm: Marks = { jamColumns: [], jamRows: [], cutColumns: [], cutRows: [] };
const run = (b: B, marks = calm) => resolveChain(b, defs, rules, marks);
const order = (b: B, marks = calm) => run(b, marks).map((s) => s.uid);
const charges = (b: B, marks = calm) => run(b, marks).map((s) => s.charge);
// One player: the spark enters from the west at 0,1.
const ROW = ['ee@0,1', 'ee#2@1,1', 'ee#3@2,1', 'ee#4@3,1'];

/** A fight between two boards written out in full. The enemy's board does not change unless the rules say so. */
function fight(party: string[], foe: string[], health = 1000, players = 1, foePercent = 100): Fight {
  return startFight(board(players, party), testEnemy(health), rules, defs, { foe: board(players, foe), foePercent });
}
const play = (f: Fight) => playRound(f, defs, rules);
type PieceEvent = Extract<FightEvent, { type: 'piece' }>;
const pieces = (events: FightEvent[]) => events.filter((ev): ev is PieceEvent => ev.type === 'piece');
const fired = (events: FightEvent[], side: 'party' | 'foe') => pieces(events).filter((ev) => ev.side === side).map((ev) => ev.step.fired);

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
    const steps = run(board(1, LOOP), { ...calm, jamRows: [1] });
    expect(steps.filter((s) => s.uid === 'twin').map((s) => s.fired)).toEqual([false, false]);
  });

  it('counts both firings in a round', () => {
    // twin 10, corners 12, 14, 16, twin again 18.
    expect(play(fight(LOOP, [])).fight.enemy.health).toBe(1000 - 70);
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
    expect(run(board(1, ROW)).map((s) => s.results[0].value)).toEqual([10, 12, 14, 16]);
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


describe('jams', () => {
  it('stops a jammed piece from firing but lets the spark through with no Charge', () => {
    const steps = run(board(1, ROW), { ...calm, jamColumns: [1] });
    expect(steps.map((s) => s.fired)).toEqual([true, false, true, true]);
    expect(steps.map((s) => s.charge)).toEqual([0, 0, 0, 1]);
    expect(steps[2].broke).toBe('jam');
  });

  it('stops a large piece when any one of its cells is jammed', () => {
    expect(run(board(1, ['ell@0,1']), { ...calm, jamRows: [2] })[0].fired).toBe(false);
  });

  it('does not stop an anchored piece', () => {
    const steps = run(board(1, ['ee@0,1', 'anchor@1,1', 'ee#2@2,1']), { ...calm, jamColumns: [1] });
    expect(steps.map((s) => [s.fired, s.charge])).toEqual([[true, 0], [true, 1], [true, 2]]);
  });
});

describe('cuts', () => {
  it('gives a piece in a cut column the spark with no Charge, and the count starts again from it', () => {
    const steps = run(board(1, ROW), { ...calm, cutColumns: [2] });
    expect(steps.map((s) => s.charge)).toEqual([0, 1, 0, 1]);
    expect(steps.map((s) => s.fired)).toEqual([true, true, true, true]);
    expect(steps[2].broke).toBe('cut');
  });

  it('counts a piece with any of its cells in the column', () => {
    // The bar lies in columns 1 and 2.
    expect(charges(board(1, ['ee@0,1', 'bar@1,1', 'ee#2@3,1']), { ...calm, cutColumns: [2] })).toEqual([0, 0, 1]);
  });

  it('cuts rows the same way, and a column with no piece in it changes nothing', () => {
    const b = board(1, ['bend@0,1', 'ne@0,2']);
    expect(charges(b, { ...calm, cutRows: [2] })).toEqual([0, 0]);
    expect(charges(b, { ...calm, cutColumns: [1] })).toEqual([0, 1]);
  });

  it('has nothing to take from the first piece on the path', () => {
    const steps = run(board(1, ROW), { ...calm, cutColumns: [0] });
    expect(steps.map((s) => s.charge)).toEqual([0, 1, 2, 3]);
    expect(steps[0].broke).toBeUndefined();
  });
});

describe('two boards', () => {
  it('gives the enemy extra health for each player beyond the first', () => {
    const grown = { ...rules, enemyHealthPerExtraPlayerPercent: 15 };
    const health = (n: number, r = grown) => startFight(board(n, []), testEnemy(100), r, defs, { foe: board(n, []) }).enemy.maxHealth;
    expect([1, 2, 4].map((n) => health(n))).toEqual([100, 230, 580]);
    expect(health(4, rules)).toBe(400);
  });

  it('makes a piece do the same on either board: damage goes to the other side', () => {
    const r = play(fight(['ee@0,1'], ['ee@0,1', 'ee#2@1,1']));
    expect(r.fight.enemy.health).toBe(990);
    // The enemy's pieces build Charge along its own path: 10, then 12.
    expect(r.fight.party.health).toBe(30 - 22);
  });

  it('fires each piece when its spark reaches it: both sparks set off together and take a beat to cross each cell', () => {
    // The party's bar is two cells, so the piece behind it is reached at 2. The enemy's one-cell pieces are reached at 0, 1 and 2.
    const r = play(fight(['bar@0,1', 'ee@2,1'], ['ee@0,1', 'ee#2@1,1', 'ee#3@2,1']));
    expect(pieces(r.events).map((ev) => `${ev.side} ${ev.step.uid} at ${ev.time}, takes ${ev.takes}`)).toEqual([
      'party bar at 0, takes 2',
      'foe ee at 0, takes 1',
      'foe ee#2 at 1, takes 1',
      'party ee at 2, takes 1',
      'foe ee#3 at 2, takes 1',
    ]);
  });

  it('fires the party\'s piece first when both sides are reached at the same moment', () => {
    const r = play(fight(ROW.slice(0, 2), ['ee@0,1', 'ee#2@1,1', 'ee#3@2,1']));
    expect(pieces(r.events).map((ev) => `${ev.side} ${ev.step.uid}`)).toEqual(['party ee', 'foe ee', 'party ee#2', 'foe ee#2', 'foe ee#3']);
  });

  it('holds back what follows a long piece, so block behind a bar is late for a hit that block behind one cell stops', () => {
    // The enemy hits for 12 at beat 1.
    expect(play(fight(['ee@0,1', 'blk@1,1'], ['blk@0,1', 'ee@1,1'])).fight.party.health).toBe(30);
    expect(play(fight(['bar@0,1', 'blk@2,1'], ['blk@0,1', 'ee@1,1'])).fight.party.health).toBe(30 - 12);
  });

  it('sends the spark down every branch of a split at once, each piece keeping the Charge of its own branch', () => {
    // On the path the upper branch comes first: fork, se, ee, then ne, ee#2. In time the two branches keep step.
    const r = play(fight(['fork@0,1', 'se@0,0', 'ee@1,0', 'ne@0,2', 'ee#2@1,2'], []));
    expect(pieces(r.events).map((ev) => `${ev.step.uid} at ${ev.time}, Charge ${ev.step.charge}`)).toEqual([
      'fork at 0, Charge 0',
      'se at 1, Charge 1',
      'ne at 1, Charge 1',
      'ee at 2, Charge 2',
      'ee#2 at 2, Charge 2',
    ]);
  });

  it('lands every effect as its piece fires, so block only stops the hits that come after it', () => {
    // The enemy hits for 10 on the first beat. Block that fires second comes too late for it.
    expect(play(fight(['ee@0,1', 'blk@1,1'], ['ee@0,1'])).fight.party.health).toBe(20);
    expect(play(fight(['blk@0,1', 'ee@1,1'], ['ee@0,1'])).fight.party.health).toBe(30);
  });

  it('clears block at the end of the round', () => {
    const one = play(fight(['blk@0,1'], ['end@0,1']));
    expect(one.fight.party.health).toBe(30);
    // Nothing of that block is left for a round in which the party does not block.
    expect(play({ ...one.fight, board: board(1, ['ee@0,1']) }).fight.party.health).toBe(20);
  });

  it('lets the enemy block too: its block stops the hits that come after it', () => {
    // The party's first hit lands before the enemy's block; the second, for 12, loses 10 to it.
    expect(play(fight(['ee@0,1', 'ee#2@1,1'], ['blk@0,1'])).fight.enemy.health).toBe(1000 - 10 - 2);
  });

  it('makes the enemy\'s pieces as strong as the fight says, rounding down, but never nothing', () => {
    expect(play(fight([], ['ee@0,1'], 1000, 1, 45)).fight.party.health).toBe(30 - 4);
    // Charge comes first, then the enemy's strength: 12 at 45% is 5.
    expect(play(fight([], ['ee@0,1', 'ee#2@1,1'], 1000, 1, 45)).fight.party.health).toBe(30 - 4 - 5);
    expect(play(fight([], ['ee@0,1'], 1000, 1, 1)).fight.party.health).toBe(29);
  });

  it('does nothing with pieces the spark cannot reach', () => {
    const r = play(fight(['ee@3,3'], ['ee@4,0']));
    expect([r.fight.enemy.health, r.fight.party.health]).toEqual([1000, 30]);
  });

  it('heals, but not above full health', () => {
    // The party heals 10 before the enemy has hit, which is wasted; next round it is worth having.
    let f = play(fight(['heal@0,1'], ['ee@0,1'])).fight;
    expect(f.party.health).toBe(20);
    f = play(f).fight;
    expect(f.party.health).toBe(20);
    expect(play(fight([], ['heal@0,1'], 1000)).fight.enemy.health).toBe(1000);
  });

  it('is won the moment the enemy falls, before its next piece fires', () => {
    const r = play(fight(ROW, ['end@0,1', 'ee#9@3,3'], 15));
    expect(r.fight.result).toBe('won');
    // ee hits for 10, the enemy answers for 10, then ee#2 finishes it.
    expect(r.fight.party.health).toBe(20);
    expect(pieces(r.events)).toHaveLength(3);
    expect(r.events.at(-1)).toEqual({ type: 'result', result: 'won' });
  });

  it('is lost when party health reaches 0', () => {
    const r = play(fight(ROW, ['ee@0,1'], 1000, 1, 300));
    expect(r.fight).toMatchObject({ result: 'lost', party: { health: 0 } });
    // The party's first piece had fired; its second never does.
    expect(pieces(r.events)).toHaveLength(2);
  });

  it('gives the same result every time for the same inputs', () => {
    const go = () => {
      let f = fight(['ee@0,2', 'fork@1,2', '2.se@1,1', 'ne@1,3'], ['jamc@0,2', 'ee@1,2'], 60, 2);
      const log = [];
      while (f.result === 'ongoing' && f.round < 50) {
        const r = play(f);
        log.push(r.events);
        f = r.fight;
      }
      return JSON.stringify(log);
    };
    expect(go()).toBe(go());
  });

  it('can be worked out without moving the fight on', () => {
    const f = fight(ROW, ['ee@0,1']);
    const c = clash(f, defs, rules);
    expect([c.enemyHealth, c.partyHealth, c.result]).toEqual([1000 - 52, 20, 'ongoing']);
    expect(f.round).toBe(1);
  });
});

describe('thorns and weaken', () => {
  it('charges thorns for every hit landed after they go up, and block absorbs them', () => {
    // The enemy raises thorns on the first beat, after the party's first piece has hit.
    expect(play(fight(['ee@0,1', 'ell@1,1'], ['thorn@0,1'])).fight.party.health).toBe(30 - 6);
    expect(play(fight(['blk@0,1', 'ell@1,1'], ['thorn@0,1'])).fight.party.health).toBe(30);
  });

  it('lets the party raise thorns against the enemy in the same way', () => {
    const r = play(fight(['thorn@0,1'], ['ell@0,1']));
    expect(r.fight.enemy.health).toBe(1000 - 6);
    expect(r.fight.party.health).toBe(15);
  });

  it('takes a percent off every hit the other side lands after a weaken, up to the cap', () => {
    // 50% off a hit of 10.
    expect(play(fight(['weak@0,1'], ['ee@0,1'])).fight.party.health).toBe(25);
    // A second weaken, with Charge, would take it past 100%: the cap is 75%, so a hit of 12 does 3.
    expect(play(fight(['weak@0,1', 'weak#2@1,1'], ['blk@0,1', 'ee@1,1'])).fight.party.health).toBe(27);
  });

  it('lets the enemy weaken the party\'s hits', () => {
    // The party's first hit lands before the enemy's weaken; the second, for 12, does 6.
    expect(play(fight(['ee@0,1', 'ee#2@1,1'], ['weak@0,1'])).fight.enemy.health).toBe(1000 - 10 - 6);
  });
});

describe('a piece that jams or cuts the other board', () => {
  it('jams, on the other board, the rows it stands in, from the moment it fires', () => {
    // The enemy's jam fires second, so the party's first two pieces have already fired.
    const r = play(fight(ROW, ['ee@0,1', 'jamr@1,1']));
    expect(fired(r.events, 'party')).toEqual([true, true, false, false]);
    expect(pieces(r.events)[3].partyMarks).toEqual({ ...calm, jamRows: [1] });
  });

  it('jams the columns it stands in', () => {
    // It fires on the fourth beat and stands in column 3. The party's piece at 3,1 has fired by then; the one below has not.
    const r = play(fight(['ee@0,1', 'ee#2@1,1', 'ee#3@2,1', 'bend@3,1', 'ne@3,2'], ['blk@0,1', 'blk#2@1,1', 'blk#3@2,1', 'jamc@3,1']));
    expect(fired(r.events, 'party')).toEqual([true, true, true, true, false]);
  });

  it('jams every column a wide piece stands in', () => {
    const r = play(fight([], ['jamwide@0,1']));
    expect(pieces(r.events)[0].step.results[0]).toEqual({ kind: 'jam', value: 0, hits: 1, line: 'columns', at: [0, 1] });
    expect(pieces(r.events)[0].partyMarks.jamColumns).toEqual([0, 1]);
  });

  it('works the same for the party: its jam stops the enemy\'s pieces that have yet to fire', () => {
    // The party fires first on each beat, so a jam on its first beat stops the enemy's first piece too.
    const r = play(fight(['jamr@0,1'], ['ee@0,1', 'ee#2@1,1']));
    expect(fired(r.events, 'foe')).toEqual([false, false]);
    expect(r.fight.party.health).toBe(30);
    expect(pieces(r.events)[0].foeMarks.jamRows).toEqual([1]);
  });

  it('leaves the jam behind when the round ends', () => {
    const one = play(fight(ROW, ['jamr@0,1']));
    expect(fired(one.events, 'party')).toEqual([true, false, false, false]);
    expect(fired(play({ ...one.fight, foe: board(1, []) }).events, 'party')).toEqual([true, true, true, true]);
  });

  it('cuts the columns it stands in on the other board: pieces there that have yet to fire lose their Charge', () => {
    // The party's second piece stands below its first, in column 0, where the enemy's first piece cuts.
    const r = play(fight(['bend@0,1', 'ne@0,2'], ['cutc@0,1']));
    expect(pieces(r.events).filter((ev) => ev.side === 'party').map((ev) => ev.step.charge)).toEqual([0, 0]);
    expect(pieces(r.events).at(-1)!.partyMarks).toEqual({ ...calm, cutColumns: [0] });
    // A row of pieces leaves column 0 after its first piece, so the same cut costs it nothing.
    expect(pieces(play(fight(ROW, ['cutc@0,1'])).events).filter((ev) => ev.side === 'party').map((ev) => ev.step.charge)).toEqual([0, 1, 2, 3]);
  });

  it('cuts the rows it stands in when it cuts rows', () => {
    // Every piece of the party's is in row 1, so each one after the cut takes the spark with no Charge.
    const r = play(fight(ROW, ['cutr@0,1']));
    expect(pieces(r.events).filter((ev) => ev.side === 'party').map((ev) => ev.step.charge)).toEqual([0, 0, 0, 0]);
    expect(pieces(r.events).at(-1)!.partyMarks).toEqual({ ...calm, cutRows: [1] });
  });

  it('drops a line the other board does not have', () => {
    // The party's board here is two rows taller than the enemy's, and its jam stands in row 4.
    const longRow = [...ROW, 'ee#5@4,1'];
    const f = startFight(board(2, ['bend@0,2', 'ne@0,3', 'bend#2@1,3', 'jamr@1,4:1']), testEnemy(), rules, defs, { foe: board(1, longRow) });
    const r = play(f);
    expect(fired(r.events, 'foe')).toEqual([true, true, true, true, true]);
    expect(pieces(r.events).at(-1)!.foeMarks).toEqual(calm);
  });
});

describe('other things a piece can do', () => {
  it('ignores block with damage that pierces', () => {
    // The enemy blocks 10 on the first beat. An ordinary hit of 12 then does 2; one that pierces does all 12.
    expect(play(fight(['blk@0,1', 'ee@1,1'], ['blk@0,1'])).fight.enemy.health).toBe(1000 - 2);
    const r = play(fight(['blk@0,1', 'pierce@1,1'], ['blk@0,1']));
    expect(r.fight.enemy.health).toBe(1000 - 12);
    // The block is still there afterwards.
    expect(pieces(r.events).at(-1)!.enemyBlock).toBe(10);
  });

  it('heals its own side by the damage that gets through when it leeches', () => {
    // The enemy hits for 10, then the leech hits for 12 and heals 12, to full at most.
    let f = play(fight(['blk@5,3', 'ee@0,1', 'leech@1,1'], ['ee@0,1'])).fight;
    expect([f.enemy.health, f.party.health]).toEqual([1000 - 22, 30]);
    f = { ...fight(['ee@0,1', 'leech@1,1'], ['ee@0,1', 'ee#2@1,1']), party: { health: 12, maxHealth: 30 } };
    // 12 health, hit for 10, heals 12, hit for 12.
    expect(play(f).fight.party.health).toBe(12 - 10 + 12 - 12);
    // Damage that block stops heals nothing: the enemy blocks 10 of a leeching hit of 12, so 2 is healed.
    const blocked = { ...fight(['ee@0,1', 'leech@1,1'], ['blk@0,1']), party: { health: 12, maxHealth: 30 } };
    expect(play(blocked).fight.party.health).toBe(12 + 2);
  });

  it('takes block off the other side', () => {
    // The enemy blocks 10; a strip of 8, at Charge 1, takes 9 of it; the next hit of 14 does 13.
    expect(play(fight(['blk@0,1', 'strip@1,1', 'ee@2,1'], ['blk@0,1'])).fight.enemy.health).toBe(1000 - 13);
    expect(play(fight(['strip@0,1'], [])).fight.enemy.health).toBe(1000);
  });

  it('staggers the other side\'s next piece: it does not fire and passes on no Charge', () => {
    // The party fires first on each beat, so a stagger on its second beat stops the enemy's second piece.
    const r = play(fight(['blk@0,1', 'stag@1,1'], ['ee@0,1', 'ee#2@1,1', 'ee#3@2,1']));
    expect(fired(r.events, 'foe')).toEqual([true, false, true]);
    const second = pieces(r.events).filter((ev) => ev.side === 'foe')[1];
    expect(second.step.skipped).toBe('stagger');
    // The third piece fires with no Charge: 10, not 14.
    expect(r.fight.party.health).toBe(30 - 10);
  });

  it('staggers the party\'s next piece when the enemy does it', () => {
    const r = play(fight(ROW, ['stag@0,1']));
    expect(fired(r.events, 'party')).toEqual([true, false, true, true]);
  });

  it('does not stagger an anchored piece, and the stagger is spent on it', () => {
    const r = play(fight(['ee@0,1', 'anchor@1,1', 'ee#2@2,1'], ['stag@0,1']));
    expect(fired(r.events, 'party')).toEqual([true, true, true]);
  });

  it('clears its own board of jams and cuts for the pieces still to fire', () => {
    // The enemy jams row 1 on its first beat. The party's third piece clears it, and the fourth fires.
    const r = play(fight(['ee@0,1', 'ee#2@1,1', 'anchor@2,1', 'ee#3@3,1'], ['jamr@0,1']));
    expect(fired(r.events, 'party')).toEqual([true, false, true, false]);
    const c = play(fight(['ee@0,1', 'bend@1,1', 'clr@1,2:1', 'ne@1,3'], ['jamr@0,1', 'end@1,1']));
    // The corner piece is jammed in row 1; the clearing piece below it is not in a jammed row, and wipes the jam.
    expect(fired(c.events, 'party')).toEqual([true, false, true, true]);
    expect(pieces(c.events).at(-1)!.partyMarks).toEqual(calm);
  });

  it('costs its own side with backlash, which block stops and Charge does not raise', () => {
    expect(play(fight(['wild@0,1'], [])).fight).toMatchObject({ party: { health: 25 }, enemy: { health: 980 } });
    expect(play(fight(['blk@0,1', 'wild@1,1'], [])).fight.party.health).toBe(30);
    // With Charge 2 the hit is 28 and the backlash is still 5.
    expect(play(fight(['ee@0,1', 'ee#2@1,1', 'wild@2,1'], [])).fight).toMatchObject({ party: { health: 25 }, enemy: { health: 1000 - 22 - 28 } });
  });

  it('bashes for the block its side has at that moment', () => {
    // 10 block, then a bash of 100% of it at Charge 1: all of the 10, since Charge does not raise a bash.
    const r = play(fight(['blk@0,1', 'bash@1,1'], []));
    expect(r.fight.enemy.health).toBe(1000 - 10);
    expect(pieces(r.events)[1].step.results[0]).toMatchObject({ kind: 'bash', value: 10 });
    // The block is not spent.
    expect(pieces(r.events)[1].partyBlock).toBe(10);
    // Block the enemy has already knocked off does not count, and no block means no hit.
    expect(play(fight(['blk@0,1', 'bash@1,1'], ['ee@0,1'])).fight.enemy.health).toBe(1000);
    expect(play(fight(['bash@0,1'], ['thorn@0,1'])).fight.party.health).toBe(30);
  });

  it('does not raise a bash with Charge (the owner\'s rule)', () => {
    // At Charge 0 a bash is its percent as written.
    expect(run(board(1, ['bash@0,1']))[0].results[0]).toMatchObject({ kind: 'bash', value: 100 });
    // The same 10 block bashed at Charge 1, 2 and 4 deals 10 each time.
    const at = (party: string[]) => play(fight(party, []));
    expect(pieces(at(['blk@0,1', 'bash@1,1']).events)[1].step).toMatchObject({ charge: 1, results: [{ kind: 'bash', value: 10 }] });
    expect(pieces(at(['blk@0,1', 'ee@1,1', 'bash@2,1']).events)[2].step).toMatchObject({ charge: 2, results: [{ kind: 'bash', value: 10 }] });
    const amped = at(['blk@0,1', 'amp@1,1', 'bash@2,1']);
    expect(pieces(amped.events)[2].step).toMatchObject({ charge: 4, results: [{ kind: 'bash', value: 10 }] });
    expect(amped.fight.enemy.health).toBe(1000 - 10);
  });

  it('raises the block of a piece that gains block and bashes, but not its bash', () => {
    // 10 block at Charge 0, then 10 block raised to 12 at Charge 1, then a bash of all 22.
    const r = play(fight(['blk@0,1', 'blkbash@1,1'], []));
    expect(pieces(r.events)[1].step.results).toMatchObject([{ kind: 'block', value: 12 }, { kind: 'bash', value: 22 }]);
    expect(r.fight.enemy.health).toBe(1000 - 22);
    // On the enemy's board the same, and at 50% strength its block is halved and its bash is still all of it: 5 + 6.
    expect(play(fight([], ['blk@0,1', 'blkbash@1,1'])).fight.party.health).toBe(30 - 22);
    expect(play(fight([], ['blk@0,1', 'blkbash@1,1'], 1000, 1, 50)).fight.party.health).toBe(30 - 11);
  });

  it('grows by its amount for each round the fight has lasted', () => {
    let f = fight(['grow@0,1'], []);
    const dealt: number[] = [];
    for (let i = 0; i < 3; i++) {
      const before = f.enemy.health;
      f = play(f).fight;
      dealt.push(before - f.enemy.health);
    }
    expect(dealt).toEqual([10, 13, 16]);
    expect(resolveChain(f.board, defs, rules, calm, 100, 4)[0].results[0].value).toBe(19);
  });

  it('is stronger for each other piece that touches it, linked or not', () => {
    const value = (entries: string[]) => run(board(1, entries)).find((s) => s.uid === 'near')!.results[0].value;
    expect(value(['near@0,1'])).toBe(10);
    // One neighbour it is linked to, then one it merely sits beside, then one that only touches at a corner.
    expect(value(['near@0,1', 'ee@1,1'])).toBe(14);
    expect(value(['near@0,1', 'ee@1,1', 'tt@0,2'])).toBe(18);
    expect(value(['near@0,1', 'ee@1,1', 'tt@1,2'])).toBe(14);
    // A big piece touching it along two cells counts once.
    expect(touchingOf(board(1, ['end@1,1', 'ell@1,0']), defs).get('end')).toBe(1);
  });

  it('scales an enemy\'s new effects with its strength, but not its percents', () => {
    // At 50%: a pierce of 10 does 5, a backlash of 5 costs it 2, and a bash is still all of its block.
    expect(play(fight(['blk@0,1'], ['blk@0,1', 'pierce@1,1'], 1000, 1, 50)).fight.party.health).toBe(30 - 6);
    expect(play(fight([], ['wild@0,1'], 1000, 1, 50)).fight).toMatchObject({ party: { health: 20 }, enemy: { health: 998 } });
    expect(play(fight([], ['blk@0,1', 'bash@1,1'], 1000, 1, 50)).fight.party.health).toBe(30 - 5);
  });
});

describe('an enemy piece\'s effects at its strength', () => {
  const amountOf = (e: Effect) => ('amount' in e ? e.amount : 0);

  it('gives the amounts a piece really has at Charge 0, in round 1, with no neighbours, for every kind of effect', () => {
    let checked = 0;
    // Every piece the spark can enter from the west, on its own at the source.
    // A countdown piece waits in round 1, so it is left out (tests/threats.test.ts has it), and so is a piece that is
    // doubled for standing alone in its columns, which it does here (tests/paths.test.ts has it).
    for (const def of Object.values(defs).filter((d) => !d.fuse && !d.effects.some((e) => e.kind === 'damage' && e.alone) && d.ports.some((p) => p.x === 0 && p.y === 0 && p.side === 'W' && p.kind === 'socket'))) {
      for (const percent of [100, 75, 50, 33, 12, 1]) {
        const steps = resolveChain(board(1, [`${def.id}@0,1`]), defs, rules, calm, percent, 1);
        const effects = effectsAt(def.effects, percent);
        expect(steps[0].results.map((r) => [r.value, r.hits])).toEqual(effects.map((e) => [amountOf(e), e.kind === 'damage' ? (e.hits ?? 1) : 1]));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  it('scales damage, block, backlash and the rest, never below 1, but not counts, percents or Charge', () => {
    const at12 = (id: string) => effectsAt(defs[id].effects, 12);
    expect(at12('pierce')).toEqual([{ kind: 'damage', amount: 1, pierce: true }]);
    expect(at12('wild')).toEqual([{ kind: 'damage', amount: 2 }, { kind: 'backlash', amount: 1 }]);
    expect(at12('ell')).toEqual([{ kind: 'damage', amount: 1, hits: 3 }]);
    expect(['weak', 'expo', 'bash', 'ward2', 'amp', 'jamc', 'echo'].map((id) => at12(id))).toEqual(['weak', 'expo', 'bash', 'ward2', 'amp', 'jamc', 'echo'].map((id) => defs[id].effects));
    expect(atStrength(10, 50)).toBe(5);
    expect(atStrength(3, 10)).toBe(1);
  });

  it('scales what a piece gains by round or neighbours, rounded down, and leaves the written piece alone', () => {
    expect(effectsAt(defs.grow.effects, 50)).toEqual([{ kind: 'damage', amount: 5, grow: 1 }]);
    expect(effectsAt(defs.near.effects, 50)).toEqual([{ kind: 'block', amount: 5, near: 2 }]);
    expect(effectsAt(defs.grow.effects, 12)).toEqual([{ kind: 'damage', amount: 1, grow: 0 }]);
    expect(defs.grow.effects).toEqual([{ kind: 'damage', amount: 10, grow: 3 }]);
    // At full strength nothing changes.
    expect(effectsAt(defs.near.effects, 100)).toEqual(defs.near.effects);
  });
});

describe('wards, expose, burn, stealing block and echoes', () => {
  const hurt = (f: Fight, health: number): Fight => ({ ...f, party: { health, maxHealth: f.party.maxHealth } });
  const foeHurt = (f: Fight, health: number): Fight => ({ ...f, enemy: { health, maxHealth: f.enemy.maxHealth } });

  it('wards off the next hit on its side, whatever its size, and the ward is then used up', () => {
    // The enemy's first hit, for 10, does nothing; its second, for 12, lands.
    const r = play(fight(['ward@0,1'], ['ee@0,1', 'ee#2@1,1']));
    expect(r.fight.party.health).toBe(30 - 12);
    expect(pieces(r.events).filter((ev) => ev.side === 'foe').map((ev) => ev.warded)).toEqual([1, 0]);
  });

  it('counts hits, so Charge does not make a ward bigger and a piece that hits several times uses up several', () => {
    // A ward of 1 at Charge 2 is still one hit: the enemy's 14 is stopped and its 16 lands.
    expect(play(fight(['ee@0,1', 'ee#2@1,1', 'ward@2,1'], ['blk@0,1', 'blk#2@1,1', 'ee@2,1', 'ee#2@3,1'])).fight.party.health).toBe(30 - 16);
    // A ward of 2 stops two of three hits of 5.
    expect(play(fight(['ward2@0,1'], ['ell@0,1'])).fight.party.health).toBe(30 - 5);
  });

  it('stops a hit that ignores block, and a warded hit sets off no thorns', () => {
    const f = play(fight(['thorn@0,1', 'ward@1,1'], ['blk@0,1', 'pierce@1,1'])).fight;
    expect([f.party.health, f.enemy.health]).toEqual([30, 1000]);
  });

  it('wards the enemy too: the party fires first, so its first hit lands before the ward is up', () => {
    expect(play(fight(['ee@0,1', 'ee#2@1,1'], ['ward@0,1'])).fight.enemy.health).toBe(1000 - 10);
  });

  it('exposes the other side: every hit on it does that percent more for the rest of the round', () => {
    // 50% more on a hit of 12.
    expect(play(fight(['expo@0,1', 'ee@1,1'], [])).fight.enemy.health).toBe(1000 - 18);
    // The hit before it is not changed. Expose grows with Charge: 60% at Charge 1, on a hit of 14.
    expect(play(fight(['ee@0,1', 'expo@1,1', 'ee#2@2,1'], [])).fight.enemy.health).toBe(1000 - 10 - 22);
    // It works on the party as well.
    expect(play(fight([], ['expo@0,1', 'ee@1,1'])).fight.party.health).toBe(30 - 18);
  });

  it('adds expose up to the cap in the rules, and sets it against weaken on the same hit', () => {
    // 50, 60 and 70 would be 180%: capped at 100%, so a hit of 16 does 32.
    expect(play(fight(['expo@0,1', 'expo#2@1,1', 'expo#3@2,1', 'ee@3,1'], [])).fight.enemy.health).toBe(1000 - 32);
    // A hit of 12, weakened by half and then half as much again: 9.
    expect(play(fight(['expo@0,1', 'ee@1,1'], ['weak@0,1'])).fight.enemy.health).toBe(1000 - 9);
  });

  it('burns the other side: it takes that much each time one of its pieces fires', () => {
    const r = play(fight(['burn@0,1'], ['ee@0,1', 'ee#2@1,1', 'ee#3@2,1']));
    expect(r.fight.enemy.health).toBe(1000 - 6);
    expect(pieces(r.events).filter((ev) => ev.side === 'foe').map((ev) => ev.burnTaken)).toEqual([2, 2, 2]);
    // The party burns the same way.
    expect(play(fight(['ee@0,1', 'ee#2@1,1'], ['burn@0,1'])).fight.party.health).toBe(30 - 2);
  });

  it('lets block stop burn, but only block raised before the piece fires', () => {
    // The enemy's block piece burns before its own block is up; its second piece burns into that block.
    const r = play(fight(['burn@0,1'], ['blk@0,1', 'ee@1,1']));
    expect(r.fight.enemy.health).toBe(1000 - 2);
    expect(pieces(r.events)[2].enemyBlock).toBe(10 - 2);
  });

  it('does not burn a piece that does not fire', () => {
    // The enemy's second piece is staggered, so only its first and third burn.
    expect(play(fight(['burn@0,1', 'stag@1,1'], ['ee@0,1', 'ee#2@1,1', 'ee#3@2,1'])).fight.enemy.health).toBe(1000 - 4);
  });

  it('ends the fight when burn takes the last health, before that piece does anything', () => {
    const r = play(fight(['burn@0,1'], ['ee@0,1'], 2));
    expect([r.fight.result, r.fight.party.health]).toEqual(['won', 30]);
  });

  it('steals block: what the other side has, up to the amount, moves to the piece\'s side', () => {
    // The enemy blocks 10. A steal of 8 at Charge 1 takes 9, which then stops 9 of the enemy's 12.
    const r = play(fight(['ee@0,1', 'steal@1,1'], ['blk@0,1', 'ee@1,1']));
    const stole = pieces(r.events)[2];
    expect(stole.step.results[0].value).toBe(9);
    expect([stole.enemyBlock, stole.partyBlock]).toEqual([1, 9]);
    expect(r.fight.party.health).toBe(30 - 3);
    // It takes no more than there is: 10 of a possible 11.
    const most = pieces(play(fight(['blk@0,1', 'blk#2@1,1', 'steal@2,1'], ['blk@0,1'])).events)[3];
    expect([most.step.results[0].value, most.enemyBlock, most.partyBlock]).toEqual([10, 0, 10 + 12 + 10]);
    // With nothing to take it does nothing.
    expect(pieces(play(fight(['steal@0,1'], [])).events)[0].step.results[0].value).toBe(0);
  });

  it('echoes: the side\'s next piece does everything twice, and the one after that does not', () => {
    // 12 twice, then 14 once.
    const r = play(fight(['echo@0,1', 'ee@1,1', 'ee#2@2,1'], []));
    expect(r.fight.enemy.health).toBe(1000 - 24 - 14);
    expect(pieces(r.events).map((ev) => ev.step.twice ?? false)).toEqual([false, true, false]);
    // The enemy's echo is the same.
    expect(play(fight([], ['echo@0,1', 'ee@1,1'])).fight.party.health).toBe(30 - 24);
  });

  it('keeps an echo for the next piece that fires, and an echoed echo doubles the next two', () => {
    // The party's second piece is staggered, so the third, now with no Charge, is the one doubled.
    expect(play(fight(['echo@0,1', 'ee@1,1', 'ee#2@2,1'], ['stag@0,1'])).fight.enemy.health).toBe(1000 - 20);
    // Echo, echo twice, then 14 twice, 16 twice and 18 once.
    expect(play(fight(['echo@0,1', 'echo#2@1,1', 'ee@2,1', 'ee#2@3,1', 'ee#3@4,1'], [])).fight.enemy.health).toBe(1000 - 28 - 32 - 18);
  });

  it('doubles a wounded piece while its own side is at or below half health', () => {
    expect(play(hurt(fight(['wnd@0,1'], []), 16)).fight.enemy.health).toBe(1000 - 10);
    const r = play(hurt(fight(['wnd@0,1'], []), 15));
    expect(r.fight.enemy.health).toBe(1000 - 20);
    expect(pieces(r.events)[0].step.results[0]).toMatchObject({ value: 20, doubled: true });
    // Block doubles the same way: 20 block stops the enemy's 10.
    expect(play(hurt(fight(['wblk@0,1'], ['ee@0,1']), 15)).fight.party.health).toBe(15);
    expect(play(hurt(fight(['wblk@0,1'], ['ee@0,1', 'ee#2@1,1']), 16)).fight.party.health).toBe(16 - 12);
  });

  it('judges half health when the piece fires, so a hit earlier in the round can set it off', () => {
    // 25 health: the enemy's first hit takes 10, and 15 of 30 is half, so the party's second piece does 12 twice over.
    expect(play(hurt(fight(['ee@0,1', 'wnd@1,1'], ['ee@0,1']), 25)).fight.enemy.health).toBe(1000 - 10 - 24);
    // An enemy at half health is doubled too.
    expect(play(foeHurt(fight([], ['wnd@0,1']), 500)).fight.party.health).toBe(30 - 20);
  });

  it('doubles a finishing piece while the other side is at or below half health', () => {
    expect(play(foeHurt(fight(['fin@0,1'], []), 501)).fight.enemy.health).toBe(501 - 10);
    expect(play(foeHurt(fight(['fin@0,1'], []), 500)).fight.enemy.health).toBe(500 - 20);
    // 60 of 100: the first hit takes it to 50, which is half, so the second does 12 twice over.
    expect(play(foeHurt(fight(['ee@0,1', 'fin@1,1'], [], 100), 60)).fight.enemy.health).toBe(60 - 10 - 24);
  });
});

describe('adjustments', () => {
  const start = (players: number, entries: string[]) => startFight(board(players, entries), testEnemy(), rules, defs, { foe: board(players, []) });

  it('costs the owner one adjustment and leaves the other player alone', () => {
    const f = start(2, ['ee@0,2', '2.ee#2@4,4']);
    const r = adjust(f, defs, { kind: 'place', uid: 'ee#2', x: 1, y: 2, rot: 0 });
    expect(r.ok && r.value.movesLeft).toEqual([2, 1]);
  });

  it('counts a move with a turn as one adjustment', () => {
    const f = start(1, ['bend@0,1']);
    const r = adjust(f, defs, { kind: 'place', uid: 'bend', x: 4, y: 2, rot: 2 });
    expect(r.ok && r.value.movesLeft).toEqual([1]);
  });

  it('refuses once the player has none left', () => {
    let f = start(1, ['ee@0,1']);
    for (const x of [1, 2]) {
      const r = adjust(f, defs, { kind: 'place', uid: 'ee', x, y: 1, rot: 0 });
      if (!r.ok) throw new Error(r.reason);
      f = r.value;
    }
    expect(adjust(f, defs, { kind: 'place', uid: 'ee', x: 3, y: 1, rot: 0 }).ok).toBe(false);
  });

  it('does not charge for a move that is refused, or for no move at all', () => {
    const f = start(1, ['ee@0,1', 'tt']);
    expect(adjust(f, defs, { kind: 'place', uid: 'tt', x: 1, y: 1, rot: 0 }).ok).toBe(false);
    expect(adjust(f, defs, { kind: 'place', uid: 'ee', x: 0, y: 1, rot: 0 }).ok).toBe(false);
    expect(f.movesLeft).toEqual([2]);
  });

  it('gives everyone their adjustments back each round', () => {
    const f = start(1, ['ee@0,1']);
    const r = adjust(f, defs, { kind: 'bench', uid: 'ee' });
    if (!r.ok) throw new Error(r.reason);
    expect(playRound(r.value, defs, rules).fight.movesLeft).toEqual([2]);
  });
});

describe('fatigue', () => {
  const FATIGUE = { from: 3, percent: 5, percentPerRound: 5 };
  /** A fight with fatigue from round `from`, between boards that are written out. */
  const tired = (party: string[], foe: string[], from = 3, health = 1000): Fight => ({ ...fight(party, foe, health), fatigue: { ...FATIGUE, from } });
  type FatigueEvent = Extract<FightEvent, { type: 'fatigue' }>;
  const fatigue = (events: FightEvent[]) => events.filter((ev): ev is FatigueEvent => ev.type === 'fatigue');
  /** Play rounds until the fight is at this round. */
  const upTo = (f: Fight, round: number): Fight => {
    while (f.round < round) f = play(f).fight;
    return f;
  };

  it('does nothing before its round, nor in a fight without it', () => {
    let f = tired(['blk@0,1'], ['blk@0,1']);
    for (let round = 1; round < 3; round++) {
      expect(fatigueOn(f)).toBe(false);
      const r = play(f);
      expect(fatigue(r.events)).toEqual([]);
      expect([r.fight.party.health, r.fight.enemy.health]).toEqual([30, 1000]);
      f = r.fight;
    }
    expect(fatigueOn(f)).toBe(true);
    const none = upTo(fight(['blk@0,1'], ['blk@0,1']), 12);
    expect([none.party.health, none.enemy.health]).toEqual([30, 1000]);
    expect(fatigueShare(undefined, 12)).toBe(0);
    expect(fatigueShare({ ...FATIGUE, from: 0 }, 12)).toBe(0);
  });

  it('takes the same share of full health from each side, rounded down and at least 1, and more each round', () => {
    let f = upTo(tired(['blk@0,1'], ['blk@0,1']), 3);
    const taken: [number, number][] = [];
    for (let round = 3; round <= 5; round++) {
      const r = play(f);
      taken.push([f.enemy.health - r.fight.enemy.health, f.party.health - r.fight.party.health]);
      f = r.fight;
    }
    // 5%, 10%, 15% of 1000 and of 30: 1.5, 3 and 4.5 round down to 1, 3 and 4.
    expect(taken).toEqual([[50, 1], [100, 3], [150, 4]]);
    expect([3, 4, 5, 6].map((round) => fatigueShare(FATIGUE, round))).toEqual([5, 10, 15, 20]);
    // A side whose share would round down to 0 still loses 1.
    const small = upTo({ ...tired(['blk@0,1'], ['blk@0,1']), party: { health: 10, maxHealth: 10 } }, 3);
    expect(play(small).fight.party.health).toBe(9);
  });

  it('is not a hit: block and wards do not stop it, it sets off no thorns, and it is not scaled by the enemy\'s strength', () => {
    const both = ['blk@0,1', 'ward2@1,1', 'thorn@2,1'];
    const f = upTo({ ...tired(both, both), foePercent: 20 }, 3);
    const r = play(f);
    expect([r.fight.party.health, r.fight.enemy.health]).toEqual([30 - 1, 1000 - 50]);
    expect(fatigue(r.events).map((ev) => [ev.side, ev.amount])).toEqual([['foe', 50], ['party', 1]]);
  });

  it('lands at the end of the round, after both sparks have run, the enemy first', () => {
    const f = upTo(tired(['bar@0,1', 'blk@2,1'], ['blk@0,1']), 3);
    const { events } = play(f);
    // The party's spark crosses two cells of "bar" and one of "blk": it is done at beat 3.
    expect(events.slice(-2).map((ev) => ev.type)).toEqual(['fatigue', 'fatigue']);
    expect(fatigue(events).map((ev) => [ev.side, ev.time])).toEqual([['foe', 3], ['party', 3]]);
    // It comes off what the pieces left.
    const last = pieces(events)[pieces(events).length - 1];
    expect(fatigue(events)[1]).toMatchObject({ enemyHealth: last.enemyHealth - 50, partyHealth: last.partyHealth - 1 });
  });

  it('only lands while the fight is still going', () => {
    // The party's piece ends the fight in fatigue's round: no fatigue follows.
    const f = upTo(tired(['blk@0,1'], ['blk@0,1'], 3, 5), 3);
    const r = play({ ...f, board: board(1, ['ee@0,1']) });
    expect(r.fight.result).toBe('won');
    expect(fatigue(r.events)).toEqual([]);
  });

  it('gives the fight to the party when both sides would fall to it in the same round', () => {
    const f = upTo(tired(['blk@0,1'], ['blk@0,1']), 3);
    const r = play({ ...f, party: { health: 1, maxHealth: 30 }, enemy: { health: 40, maxHealth: 1000 } });
    expect(r.fight.result).toBe('won');
    expect(r.fight.party.health).toBe(1);
    expect(fatigue(r.events).map((ev) => ev.side)).toEqual(['foe']);
    expect(r.events[r.events.length - 1]).toEqual({ type: 'result', result: 'won' });
  });

  it('ends a fight between boards that cannot hurt each other within six rounds of starting', () => {
    let f = tired(['blk@0,1'], ['blk@0,1'], 6);
    while (f.result === 'ongoing' && f.round < 50) f = play(f).fight;
    // 5 + 10 + 15 + 20 + 25 + 30 = 105%: both reach 0 in round 11, and the enemy, taking its share first, falls first.
    expect(f.result).toBe('won');
    expect(f.round).toBe(11);
    // Against a stronger party the enemy wins it in the same way, at the latest in the same round.
    let g: Fight = { ...tired(['blk@0,1'], ['blk@0,1'], 6), party: { health: 20, maxHealth: 30 } };
    while (g.result === 'ongoing' && g.round < 50) g = play(g).fight;
    expect(g.result).toBe('lost');
    expect(g.round).toBeLessThanOrEqual(11);
  });
});

import { describe, expect, it } from 'vitest';
import { atStrength, chargeBonus, effectsAt, fatigueOn, fatigueShare, playFight, resolveChain, scaled, sparkLength, startFight, touchingOf } from '../src/rules';
import type { Effect, Fight, FightEvent, Marks } from '../src/rules';
import { board, testDefs as defs, firstSparks, testEnemy, testRules as rules } from './helpers';

type B = ReturnType<typeof board>;
const calm: Marks = { jamColumns: [], jamRows: [], cutColumns: [], cutRows: [] };
const run = (b: B, marks = calm) => resolveChain(b, defs, rules, marks);
const order = (b: B, marks = calm) => run(b, marks).map((s) => s.uid);
const charges = (b: B, marks = calm) => run(b, marks).map((s) => s.charge);
// One player: the spark enters from the west at 0,1.
const ROW = ['ee@0,1', 'ee#2@2,1', 'ee#3@4,1', 'ee#4@6,1'];

/** A fight between two boards written out in full. Nothing on either board changes in a fight. */
function fight(party: string[], foe: string[], health = 1000, players = 1, foePercent = 100): Fight {
  return startFight(board(players, party), testEnemy(health), rules, defs, { foe: board(players, foe), foePercent });
}
/** Each side's first spark (with the small boards here, each fires once): what a round was before 2026-12-12. */
const play = (f: Fight) => firstSparks(f);
/** The whole fight, or up to beat `until`. */
const all = (f: Fight, until = Infinity) => playFight(f, defs, rules, until);
type PieceEvent = Extract<FightEvent, { type: 'piece' }>;
const pieces = (events: FightEvent[]) => events.filter((ev): ev is PieceEvent => ev.type === 'piece');
const fired = (events: FightEvent[], side: 'party' | 'foe') => pieces(events).filter((ev) => ev.side === side).map((ev) => ev.step.fired);

describe('the spark', () => {
  it('fires the piece whose socket square lies on the entry cell', () => {
    expect(order(board(1, ['ee@0,1']))).toEqual(['ee']);
  });

  it('does not enter a piece with no socket square on the entry cell', () => {
    // Turned half way round, ee's tab square is on the entry cell and its socket square east of it.
    expect(order(board(1, ['ee@1,1:2']))).toEqual([]);
    // bar's plain middle cell on the entry cell.
    expect(order(board(1, ['bar@0,0:1']))).toEqual([]);
  });

  it('travels along links, and the path is the firing order', () => {
    expect(order(board(1, ROW))).toEqual(['ee', 'ee#2', 'ee#3', 'ee#4']);
  });

  it('never reaches a piece that is not connected', () => {
    // A gap at 4,1 strands ee#3; ee#4 sits apart on another row.
    expect(order(board(1, ['ee@0,1', 'ee#2@2,1', 'ee#3@5,1', 'ee#4@8,3']))).toEqual(['ee', 'ee#2']);
  });

  it('turns corners: a tab square feeds a socket square below it', () => {
    // bend: in at the top, its tab square below, beside ee's socket square at 0,3.
    expect(order(board(1, ['bend@0,1', 'ee@0,3']))).toEqual(['bend', 'ee']);
  });

  it('splits at a piece with several tab squares, one whole branch before the next', () => {
    // fork lists its top tab square before its bottom one.
    const b = board(1, ['fork@0,1', 'ee#2@1,2', 'ee@3,2', 'ee#3@1,0']);
    expect(order(b)).toEqual(['fork', 'ee#3', 'ee#2', 'ee']);
  });

  it('splits at a tab square beside several socket squares, looking N, E, S then W', () => {
    // ee's tab square at 1,1 feeds end above it, ee#2 east of it and end#2 below it.
    expect(order(board(1, ['ee@0,1', 'end#2@1,2', 'ee#2@2,1', 'end@1,0']))).toEqual(['ee', 'end', 'ee#2', 'end#2']);
  });

  it('fires a piece with one socket once', () => {
    const steps = run(board(1, ['fork@0,1', 'ee@1,0', 'ee#2@1,2']));
    expect(new Set(steps.map((s) => s.uid)).size).toBe(steps.length);
  });
});


describe('loops', () => {
  // twin takes the spark at its top socket square and sends it east, and the hook brings it round into twin's
  // second socket square, below the first.
  const LOOP = ['twin@0,1', 'hook@2,1'];

  it('fires a two-socket piece again when the spark comes back round to its other socket', () => {
    expect(order(board(1, LOOP))).toEqual(['twin', 'hook', 'twin']);
  });

  it('gives the second firing the Charge built up round the loop', () => {
    const steps = run(board(1, LOOP));
    expect(steps.map((s) => s.charge)).toEqual([0, 1, 2]);
    expect([steps[0].results[0].value, steps[2].results[0].value]).toEqual([10, 14]);
  });

  it('stops there: every socket takes the spark once a spark', () => {
    const steps = run(board(1, LOOP));
    expect(steps).toHaveLength(3);
    expect(steps.filter((s) => s.uid === 'hook')).toHaveLength(1);
  });

  it('fires a two-socket piece twice when two branches of a split each reach a socket', () => {
    // fork sends the spark up and down; both branches go east into the tall piece.
    const steps = run(board(1, ['fork@0,1', 'ee#2@1,0', 'ee#3@1,2', 'merge@3,0']));
    expect(steps.map((s) => [s.uid, s.charge])).toEqual([['fork', 0], ['ee#2', 1], ['merge', 2], ['ee#3', 1], ['merge', 2]]);
  });

  it('fires a two-socket piece once when only one socket is fed', () => {
    expect(order(board(1, ['twin@0,1', 'ee@2,1']))).toEqual(['twin', 'ee']);
  });

  it('does not fire a jammed piece on either pass', () => {
    const steps = run(board(1, LOOP), { ...calm, jamRows: [1] });
    expect(steps.filter((s) => s.uid === 'twin').map((s) => s.fired)).toEqual([false, false]);
  });

  it('counts both firings in a spark', () => {
    // twin 10, hook 12, twin again 14.
    expect(play(fight(LOOP, [])).fight.enemy.health).toBe(1000 - 36);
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
    expect(charges(board(1, ['bar@0,1', 'ee@3,1']))).toEqual([0, 1]);
  });

  it('is passed to every branch of a split', () => {
    const steps = run(board(1, ['ee@0,1', 'fork@2,1', 'ee#2@3,0', 'ee#3@3,2']));
    expect(steps.map((s) => [s.uid, s.charge])).toEqual([['ee', 0], ['fork', 1], ['ee#2', 2], ['ee#3', 2]]);
  });

  it('gets extra from an amplifier', () => {
    const steps = run(board(1, ['amp@0,1', 'ee@2,1']));
    expect(steps[1].charge).toBe(3);
    expect(steps[1].results[0].value).toBe(16);
  });

  it('applies to each hit of a piece that hits several times', () => {
    const steps = run(board(1, ['ee@0,1', 'ell@2,1']));
    expect(steps[1].results[0]).toEqual({ kind: 'damage', value: 6, hits: 3 });
  });

  it('carries from one player\'s piece into another\'s', () => {
    expect(charges(board(2, ['ee@0,2', '2.ee#2@2,2', 'ee#3@4,2']))).toEqual([0, 1, 2]);
  });
});


describe('jams', () => {
  it('stops a jammed piece from firing but lets the spark through with no Charge', () => {
    const steps = run(board(1, ROW), { ...calm, jamColumns: [2] });
    expect(steps.map((s) => s.fired)).toEqual([true, false, true, true]);
    expect(steps.map((s) => s.charge)).toEqual([0, 0, 0, 1]);
    expect(steps[2].broke).toBe('jam');
  });

  it('stops a large piece when any one of its cells is jammed', () => {
    expect(run(board(1, ['ell@0,1']), { ...calm, jamRows: [2] })[0].fired).toBe(false);
  });

  it('does not stop an anchored piece', () => {
    const steps = run(board(1, ['ee@0,1', 'anchor@2,1', 'ee#2@4,1']), { ...calm, jamColumns: [2] });
    expect(steps.map((s) => [s.fired, s.charge])).toEqual([[true, 0], [true, 1], [true, 2]]);
  });
});

describe('cuts', () => {
  it('gives a piece in a cut column the spark with no Charge, and the count starts again from it', () => {
    const steps = run(board(1, ROW), { ...calm, cutColumns: [4] });
    expect(steps.map((s) => s.charge)).toEqual([0, 1, 0, 1]);
    expect(steps.map((s) => s.fired)).toEqual([true, true, true, true]);
    expect(steps[2].broke).toBe('cut');
  });

  it('counts a piece with any of its cells in the column', () => {
    // The bar lies in columns 2, 3 and 4.
    expect(charges(board(1, ['ee@0,1', 'bar@2,1', 'ee#2@5,1']), { ...calm, cutColumns: [4] })).toEqual([0, 0, 1]);
  });

  it('cuts rows the same way, and a column with no piece in it changes nothing', () => {
    const b = board(1, ['bend@0,1', 'ee@0,3']);
    expect(charges(b, { ...calm, cutRows: [3] })).toEqual([0, 0]);
    expect(charges(b, { ...calm, cutColumns: [5] })).toEqual([0, 1]);
  });

  it('has nothing to take from the first piece on the path', () => {
    const steps = run(board(1, ROW), { ...calm, cutColumns: [0] });
    expect(steps.map((s) => s.charge)).toEqual([0, 1, 2, 3]);
    expect(steps[0].broke).toBeUndefined();
  });
});

describe('two boards', () => {
  it('gives the enemy extra health for each player beyond the first', () => {
    const less = { ...rules, enemyHealthExtraPlayerPercent: 40 };
    const health = (n: number, r = less) => startFight(board(n, []), testEnemy(100), r, defs, { foe: board(n, []) }).enemy.maxHealth;
    expect([1, 2, 4].map((n) => health(n))).toEqual([100, 140, 220]);
    expect(health(4, rules)).toBe(400);
  });

  it('makes a piece do the same on either board: damage goes to the other side', () => {
    const r = play(fight(['ee@0,1'], ['ee@0,1', 'ee#2@2,1']));
    expect(r.fight.enemy.health).toBe(990);
    // The enemy's pieces build Charge along its own path: 10, then 12.
    expect(r.fight.party.health).toBe(30 - 22);
  });

  it('fires each piece when its spark reaches it: both sparks set off together and take a beat to cross each cell', () => {
    // The party's bar is three cells, so the piece behind it is reached at 3. The enemy's two-cell pieces are reached at 0, 2 and 4.
    const r = play(fight(['bar@0,1', 'ee@3,1'], ['ee@0,1', 'ee#2@2,1', 'ee#3@4,1']));
    expect(pieces(r.events).map((ev) => `${ev.side} ${ev.step.uid} at ${ev.time}, takes ${ev.takes}`)).toEqual([
      'party bar at 0, takes 3',
      'foe ee at 0, takes 2',
      'foe ee#2 at 2, takes 2',
      'party ee at 3, takes 2',
      'foe ee#3 at 4, takes 2',
    ]);
  });

  it('fires the party\'s piece first when both sides are reached at the same moment', () => {
    const r = play(fight(ROW.slice(0, 2), ['ee@0,1', 'ee#2@2,1', 'ee#3@4,1']));
    expect(pieces(r.events).map((ev) => `${ev.side} ${ev.step.uid}`)).toEqual(['party ee', 'foe ee', 'party ee#2', 'foe ee#2', 'foe ee#3']);
  });

  it('holds back what follows a long piece, so block behind a bar is late for a hit that block behind a two-cell piece stops', () => {
    // The enemy hits for 12 at beat 2.
    expect(play(fight(['ee@0,1', 'blk@2,1'], ['blk@0,1', 'ee@2,1'])).fight.party.health).toBe(30);
    expect(play(fight(['bar@0,1', 'blk@3,1'], ['blk@0,1', 'ee@2,1'])).fight.party.health).toBe(30 - 12);
  });

  it('sends the spark down every branch of a split at once, each piece keeping the Charge of its own branch', () => {
    // On the path the upper branch comes first: fork, ee#3, ee, then ee#4, ee#2. In time the two branches keep step.
    const r = play(fight(['fork@0,1', 'ee#3@1,0', 'ee@3,0', 'ee#4@1,2', 'ee#2@3,2'], []));
    expect(pieces(r.events).map((ev) => `${ev.step.uid} at ${ev.time}, Charge ${ev.step.charge}`)).toEqual([
      'fork at 0, Charge 0',
      'ee#3 at 2, Charge 1',
      'ee#4 at 2, Charge 1',
      'ee at 4, Charge 2',
      'ee#2 at 4, Charge 2',
    ]);
  });

  it('lands every effect as its piece fires, so block only stops the hits that come after it', () => {
    // The enemy hits for 10 on the first beat. Block that fires second comes too late for it.
    expect(play(fight(['ee@0,1', 'blk@2,1'], ['ee@0,1'])).fight.party.health).toBe(20);
    expect(play(fight(['blk@0,1', 'ee@2,1'], ['ee@0,1'])).fight.party.health).toBe(30);
  });

  it('keeps block for the whole fight: it is used up only by hits (the owner\'s rule, 2026-12-12)', () => {
    // The party blocks 10 each spark (every 8 beats); the enemy's end piece hits 10 each spark, on the same beat, after it.
    const r = all(fight(['blk@0,1'], ['end@0,1']), 20);
    expect(r.fight.party.health).toBe(30);
    // Block piles up when nothing takes it: 10 a spark for three sparks.
    expect(pieces(all(fight(['blk@0,1'], []), 20).events).at(-1)!.partyBlock).toBe(30);
  });

  it('lets the enemy block too: its block stops the hits that come after it', () => {
    // The party's first hit lands before the enemy's block; the second, for 12, loses 10 to it.
    expect(play(fight(['ee@0,1', 'ee#2@2,1'], ['blk@0,1'])).fight.enemy.health).toBe(1000 - 10 - 2);
  });

  it('makes the enemy\'s pieces as strong as the fight says, rounding down, but never nothing', () => {
    expect(play(fight([], ['ee@0,1'], 1000, 1, 45)).fight.party.health).toBe(30 - 4);
    // Charge comes first, then the enemy's strength: 12 at 45% is 5.
    expect(play(fight([], ['ee@0,1', 'ee#2@2,1'], 1000, 1, 45)).fight.party.health).toBe(30 - 4 - 5);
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
    const go = () => JSON.stringify(all(fight(['ee@0,2', 'fork@2,2', '2.ee#2@3,1', 'ee#3@3,3'], ['jamc@0,2', 'ee@2,2'], 60, 2)));
    expect(go()).toBe(go());
  });

  it('is played without changing the fight it is given', () => {
    const f = fight(ROW, ['ee@0,1']);
    const before = JSON.stringify(f);
    const r = play(f);
    expect([r.fight.enemy.health, r.fight.party.health, r.fight.result]).toEqual([1000 - 52, 20, 'ongoing']);
    expect(JSON.stringify(f)).toBe(before);
  });
});

describe('thorns and weaken', () => {
  it('charges thorns for every hit landed after they go up, and block absorbs them', () => {
    // The enemy raises thorns on the first beat, after the party's first piece has hit.
    expect(play(fight(['ee@0,1', 'ell@2,1'], ['thorn@0,1'])).fight.party.health).toBe(30 - 6);
    expect(play(fight(['blk@0,1', 'ell@2,1'], ['thorn@0,1'])).fight.party.health).toBe(30);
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
    expect(play(fight(['weak@0,1', 'weak#2@2,1'], ['blk@0,1', 'ee@2,1'])).fight.party.health).toBe(27);
  });

  it('lets the enemy weaken the party\'s hits', () => {
    // The party's first hit lands before the enemy's weaken; the second, for 12, does 6.
    expect(play(fight(['ee@0,1', 'ee#2@2,1'], ['weak@0,1'])).fight.enemy.health).toBe(1000 - 10 - 6);
  });
});

describe('a piece that jams or cuts the other board', () => {
  it('jams, on the other board, the rows it stands in, from the moment it fires', () => {
    // The enemy's jam fires second, so the party's first two pieces have already fired.
    const r = play(fight(ROW, ['ee@0,1', 'jamr@2,1']));
    expect(fired(r.events, 'party')).toEqual([true, true, false, false]);
    expect(pieces(r.events)[3].partyMarks).toEqual({ ...calm, jamRows: [1] });
  });

  it('jams the columns it stands in', () => {
    // It fires at beat 6 and stands in columns 6 and 7. The party's piece at 6,1 has fired by then; the one below has not.
    const r = play(fight(['ee@0,1', 'ee#2@2,1', 'ee#3@4,1', 'bend@6,1', 'ee#4@6,3'], ['blk@0,1', 'blk#2@2,1', 'blk#3@4,1', 'jamc@6,1']));
    expect(fired(r.events, 'party')).toEqual([true, true, true, true, false]);
  });

  it('jams every column a wide piece stands in', () => {
    const r = play(fight([], ['jamwide@0,1']));
    expect(pieces(r.events)[0].step.results[0]).toEqual({ kind: 'jam', value: 0, hits: 1, line: 'columns', at: [0, 1, 2] });
    expect(pieces(r.events)[0].partyMarks.jamColumns).toEqual([0, 1, 2]);
  });

  it('works the same for the party: its jam stops the enemy\'s pieces that have yet to fire', () => {
    // The party fires first on each beat, so a jam on its first beat stops the enemy's first piece too.
    const r = play(fight(['jamr@0,1'], ['ee@0,1', 'ee#2@2,1']));
    expect(fired(r.events, 'foe')).toEqual([false, false]);
    expect(r.fight.party.health).toBe(30);
    expect(pieces(r.events)[0].foeMarks.jamRows).toEqual([1]);
  });

  it('lifts the jam when the jammed side\'s spark starts again (proposed, 2026-12-12)', () => {
    // The enemy's jam fires at the start of each of its sparks, at beat 0 and again at beat 8.
    // The party's second spark, from beat 8, is clear of the first jam until the enemy's second jam lands after its first piece.
    const r = all(fight(ROW, ['jamr@0,1']), 16);
    expect(fired(r.events, 'party')).toEqual([true, false, false, false, true, false, false, false]);
    // A jam that lands once, from a side that never fires again, is gone once the party's spark has started again.
    const once = all({ ...fight(ROW, ['jamr@0,1']), foe: board(1, ['jamr@0,1']) }, 8);
    expect(fired(once.events, 'party')).toEqual([true, false, false, false]);
    const marks = r.events.filter((ev): ev is Extract<FightEvent, { type: 'spark' }> => ev.type === 'spark' && ev.side === 'party' && ev.spark === 2);
    expect(marks[0].partyMarks).toEqual(calm);
  });

  it('cuts the columns it stands in on the other board: pieces there that have yet to fire lose their Charge', () => {
    // The party's second piece stands below its first, in columns 0 and 1, where the enemy's first piece cuts.
    const r = play(fight(['bend@0,1', 'ee@0,3'], ['cutc@0,1']));
    expect(pieces(r.events).filter((ev) => ev.side === 'party').map((ev) => ev.step.charge)).toEqual([0, 0]);
    expect(pieces(r.events).at(-1)!.partyMarks).toEqual({ ...calm, cutColumns: [0, 1] });
    // A row of pieces leaves columns 0 and 1 after its first piece, so the same cut costs it nothing.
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
    const longRow = [...ROW, 'ee#5@8,1'];
    const f = startFight(board(2, ['bend@0,2', 'ee@0,4', 'jamr@2,4']), testEnemy(), rules, defs, { foe: board(1, longRow) });
    const r = play(f);
    expect(fired(r.events, 'foe')).toEqual([true, true, true, true, true]);
    expect(pieces(r.events).at(-1)!.foeMarks).toEqual(calm);
  });
});

describe('other things a piece can do', () => {
  it('ignores block with damage that pierces', () => {
    // The enemy blocks 10 on the first beat. An ordinary hit of 12 then does 2; one that pierces does all 12.
    expect(play(fight(['blk@0,1', 'ee@2,1'], ['blk@0,1'])).fight.enemy.health).toBe(1000 - 2);
    const r = play(fight(['blk@0,1', 'pierce@2,1'], ['blk@0,1']));
    expect(r.fight.enemy.health).toBe(1000 - 12);
    // The block is still there afterwards.
    expect(pieces(r.events).at(-1)!.enemyBlock).toBe(10);
  });

  it('heals its own side by the damage that gets through when it leeches', () => {
    // The enemy hits for 10, then the leech hits for 12 and heals 12, to full at most.
    let f = play(fight(['blk@8,3', 'ee@0,1', 'leech@2,1'], ['ee@0,1'])).fight;
    expect([f.enemy.health, f.party.health]).toEqual([1000 - 22, 30]);
    f = { ...fight(['ee@0,1', 'leech@2,1'], ['ee@0,1', 'ee#2@2,1']), party: { health: 12, maxHealth: 30 } };
    // 12 health, hit for 10, heals 12, hit for 12.
    expect(play(f).fight.party.health).toBe(12 - 10 + 12 - 12);
    // Damage that block stops heals nothing: the enemy blocks 10 of a leeching hit of 12, so 2 is healed.
    const blocked = { ...fight(['ee@0,1', 'leech@2,1'], ['blk@0,1']), party: { health: 12, maxHealth: 30 } };
    expect(play(blocked).fight.party.health).toBe(12 + 2);
  });

  it('takes block off the other side', () => {
    // The enemy blocks 10; a strip of 8, at Charge 1, takes 9 of it; the next hit of 14 does 13.
    expect(play(fight(['blk@0,1', 'strip@2,1', 'ee@4,1'], ['blk@0,1'])).fight.enemy.health).toBe(1000 - 13);
    expect(play(fight(['strip@0,1'], [])).fight.enemy.health).toBe(1000);
  });

  it('staggers the other side\'s next piece: it does not fire and passes on no Charge', () => {
    // The party fires first on each beat, so a stagger on its second beat stops the enemy's second piece.
    const r = play(fight(['blk@0,1', 'stag@2,1'], ['ee@0,1', 'ee#2@2,1', 'ee#3@4,1']));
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
    const r = play(fight(['ee@0,1', 'anchor@2,1', 'ee#2@4,1'], ['stag@0,1']));
    expect(fired(r.events, 'party')).toEqual([true, true, true]);
  });

  it('clears its own board of jams and cuts for the pieces still to fire', () => {
    // The enemy jams row 1 on its first beat. The party's third piece clears it, and the fourth fires.
    const r = play(fight(['ee@0,1', 'ee#2@2,1', 'anchor@4,1', 'ee#3@6,1'], ['jamr@0,1']));
    expect(fired(r.events, 'party')).toEqual([true, false, true, false]);
    const c = play(fight(['ee@0,1', 'bend@2,1', 'clr@3,2:1', 'ee#2@4,3'], ['jamr@0,1', 'end@2,1']));
    // The corner piece is jammed in row 1; the clearing piece below it is not in a jammed row, and wipes the jam.
    expect(fired(c.events, 'party')).toEqual([true, false, true, true]);
    expect(pieces(c.events).at(-1)!.partyMarks).toEqual(calm);
  });

  it('costs its own side with backlash, which block stops and Charge does not raise', () => {
    expect(play(fight(['wild@0,1'], [])).fight).toMatchObject({ party: { health: 25 }, enemy: { health: 980 } });
    expect(play(fight(['blk@0,1', 'wild@2,1'], [])).fight.party.health).toBe(30);
    // With Charge 2 the hit is 28 and the backlash is still 5.
    expect(play(fight(['ee@0,1', 'ee#2@2,1', 'wild@4,1'], [])).fight).toMatchObject({ party: { health: 25 }, enemy: { health: 1000 - 22 - 28 } });
  });

  it('bashes for the block its side has at that moment', () => {
    // 10 block, then a bash of 100% of it at Charge 1: all of the 10, since Charge does not raise a bash.
    const r = play(fight(['blk@0,1', 'bash@2,1'], []));
    expect(r.fight.enemy.health).toBe(1000 - 10);
    expect(pieces(r.events)[1].step.results[0]).toMatchObject({ kind: 'bash', value: 10 });
    // The block is not spent.
    expect(pieces(r.events)[1].partyBlock).toBe(10);
    // Block the enemy has already knocked off does not count, and no block means no hit.
    expect(play(fight(['blk@0,1', 'bash@2,1'], ['ee@0,1'])).fight.enemy.health).toBe(1000);
    expect(play(fight(['bash@0,1'], ['thorn@0,1'])).fight.party.health).toBe(30);
  });

  it('does not raise a bash with Charge (the owner\'s rule)', () => {
    // At Charge 0 a bash is its percent as written.
    expect(run(board(1, ['bash@0,1']))[0].results[0]).toMatchObject({ kind: 'bash', value: 100 });
    // The same 10 block bashed at Charge 1, 2 and 4 deals 10 each time.
    const at = (party: string[]) => play(fight(party, []));
    expect(pieces(at(['blk@0,1', 'bash@2,1']).events)[1].step).toMatchObject({ charge: 1, results: [{ kind: 'bash', value: 10 }] });
    expect(pieces(at(['blk@0,1', 'ee@2,1', 'bash@4,1']).events)[2].step).toMatchObject({ charge: 2, results: [{ kind: 'bash', value: 10 }] });
    const amped = at(['blk@0,1', 'amp@2,1', 'bash@4,1']);
    expect(pieces(amped.events)[2].step).toMatchObject({ charge: 4, results: [{ kind: 'bash', value: 10 }] });
    expect(amped.fight.enemy.health).toBe(1000 - 10);
  });

  it('raises the block of a piece that gains block and bashes, but not its bash', () => {
    // 10 block at Charge 0, then 10 block raised to 12 at Charge 1, then a bash of all 22.
    const r = play(fight(['blk@0,1', 'blkbash@2,1'], []));
    expect(pieces(r.events)[1].step.results).toMatchObject([{ kind: 'block', value: 12 }, { kind: 'bash', value: 22 }]);
    expect(r.fight.enemy.health).toBe(1000 - 22);
    // On the enemy's board the same, and at 50% strength its block is halved and its bash is still all of it: 5 + 6.
    expect(play(fight([], ['blk@0,1', 'blkbash@2,1'])).fight.party.health).toBe(30 - 22);
    expect(play(fight([], ['blk@0,1', 'blkbash@2,1'], 1000, 1, 50)).fight.party.health).toBe(30 - 11);
  });

  it('grows by its amount for each spark of its side before this one', () => {
    // A spark of 8 beats, so it fires at 0, 8 and 16.
    const r = all(fight(['grow@0,1'], []), 24);
    expect(pieces(r.events).map((ev) => ev.step.results[0].value)).toEqual([10, 13, 16]);
    expect(resolveChain(board(1, ['grow@0,1']), defs, rules, calm, 100, 4)[0].results[0].value).toBe(19);
  });

  it('is stronger for each other piece that touches it, linked or not', () => {
    const value = (entries: string[]) => run(board(1, entries)).find((s) => s.uid === 'near')!.results[0].value;
    expect(value(['near@0,1'])).toBe(10);
    // One neighbour it is linked to, then one it merely sits beside, then one that only touches at a corner.
    expect(value(['near@0,1', 'ee@2,1'])).toBe(14);
    expect(value(['near@0,1', 'ee@2,1', 'tt@0,2'])).toBe(18);
    expect(value(['near@0,1', 'ee@2,1', 'tt@2,2'])).toBe(14);
    // A big piece touching it along two cells counts once.
    expect(touchingOf(board(1, ['end@1,1', 'ell@1,0']), defs).get('end')).toBe(1);
  });

  it('scales an enemy\'s new effects with its strength, but not its percents', () => {
    // At 50%: a pierce of 10 does 5, a backlash of 5 costs it 2, and a bash is still all of its block.
    expect(play(fight(['blk@0,1'], ['blk@0,1', 'pierce@2,1'], 1000, 1, 50)).fight.party.health).toBe(30 - 6);
    expect(play(fight([], ['wild@0,1'], 1000, 1, 50)).fight).toMatchObject({ party: { health: 20 }, enemy: { health: 998 } });
    expect(play(fight([], ['blk@0,1', 'bash@2,1'], 1000, 1, 50)).fight.party.health).toBe(30 - 5);
  });
});

describe('an enemy piece\'s effects at its strength', () => {
  const amountOf = (e: Effect) => ('amount' in e ? e.amount : 0);

  it('gives the amounts a piece really has at Charge 0, in its first spark, with no neighbours, for every kind of effect', () => {
    let checked = 0;
    // Every piece whose handle is a socket square, on its own at the source.
    // A countdown piece waits in its first spark, so it is left out (tests/threats.test.ts has it), and so is a piece that is
    // doubled for standing alone in its columns, which it does here (tests/paths.test.ts has it).
    for (const def of Object.values(defs).filter((d) => !d.fuse && !d.effects.some((e) => e.kind === 'damage' && e.alone) && d.cells.every(([x]) => x >= 0) && d.ports.some((p) => p.x === 0 && p.y === 0 && p.kind === 'socket'))) {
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

  it('scales what a piece gains by spark or neighbours, rounded down, and leaves the written piece alone', () => {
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
    const r = play(fight(['ward@0,1'], ['ee@0,1', 'ee#2@2,1']));
    expect(r.fight.party.health).toBe(30 - 12);
    expect(pieces(r.events).filter((ev) => ev.side === 'foe').map((ev) => ev.warded)).toEqual([1, 0]);
  });

  it('counts hits, so Charge does not make a ward bigger and a piece that hits several times uses up several', () => {
    // A ward of 1 at Charge 2 is still one hit: the enemy's 14 is stopped and its 16 lands.
    expect(play(fight(['ee@0,1', 'ee#2@2,1', 'ward@4,1'], ['blk@0,1', 'blk#2@2,1', 'ee@4,1', 'ee#2@6,1'])).fight.party.health).toBe(30 - 16);
    // A ward of 2 stops two of three hits of 5.
    expect(play(fight(['ward2@0,1'], ['ell@0,1'])).fight.party.health).toBe(30 - 5);
  });

  it('stops a hit that ignores block, and a warded hit sets off no thorns', () => {
    const f = play(fight(['thorn@0,1', 'ward@2,1'], ['blk@0,1', 'pierce@2,1'])).fight;
    expect([f.party.health, f.enemy.health]).toEqual([30, 1000]);
  });

  it('wards the enemy too: the party fires first, so its first hit lands before the ward is up', () => {
    expect(play(fight(['ee@0,1', 'ee#2@2,1'], ['ward@0,1'])).fight.enemy.health).toBe(1000 - 10);
  });

  it('exposes the other side: every hit on it does that percent more until its spark starts again', () => {
    // 50% more on a hit of 12.
    expect(play(fight(['expo@0,1', 'ee@2,1'], [])).fight.enemy.health).toBe(1000 - 18);
    // The hit before it is not changed. Expose grows with Charge: 60% at Charge 1, on a hit of 14.
    expect(play(fight(['ee@0,1', 'expo@2,1', 'ee#2@4,1'], [])).fight.enemy.health).toBe(1000 - 10 - 22);
    // It works on the party as well.
    expect(play(fight([], ['expo@0,1', 'ee@2,1'])).fight.party.health).toBe(30 - 18);
  });

  it('adds expose up to the cap in the rules, and sets it against weaken on the same hit', () => {
    // 50, 60 and 70 would be 180%: capped at 100%, so a hit of 16 does 32.
    expect(play(fight(['expo@0,1', 'expo#2@2,1', 'expo#3@4,1', 'ee@6,1'], [])).fight.enemy.health).toBe(1000 - 32);
    // A hit of 12, weakened by half and then half as much again: 9.
    expect(play(fight(['expo@0,1', 'ee@2,1'], ['weak@0,1'])).fight.enemy.health).toBe(1000 - 9);
  });

  it('burns the other side: stacks that tick each time its spark starts again, then halve (the owner\'s rule, 2026-12-12)', () => {
    // The party's burn of 2 lands at beats 0, 8 and 16. The enemy (an empty board: a spark of 8 beats) ticks as its
    // spark starts again at 8 (2, then 1 left, and 2 more: 3), at 16 (3, then 1, and 2 more: 3) and at 24 (3).
    const r = all(fight(['burn@0,1'], []), 25);
    const ticks = r.events.filter((ev): ev is Extract<FightEvent, { type: 'spark' }> => ev.type === 'spark' && ev.side === 'foe').map((ev) => ev.burnTaken);
    expect(ticks).toEqual([0, 2, 3, 3]);
    expect(r.fight.enemy.health).toBe(1000 - 8);
    // The party burns the same way, and burn does not tick on the side's first spark.
    const back = all(fight([], ['burn@0,1']), 9);
    expect(back.fight.party.health).toBe(30 - 2);
  });

  it('is stopped by block, which it uses up, as any hit (the owner\'s answer of 2026-12-13)', () => {
    // The enemy blocks 10 a spark; its burn of 2 ticks into that block as its spark starts again at beat 8.
    const r = all(fight(['burn@0,1'], ['blk@0,1']), 9);
    expect(r.fight.enemy.health).toBe(1000);
    const tick = r.events.find((ev): ev is Extract<FightEvent, { type: 'spark' }> => ev.type === 'spark' && ev.side === 'foe' && ev.spark === 2)!;
    expect([tick.burn, tick.burnTaken, tick.enemyBlock]).toEqual([2, 0, 8]);
  });

  it('is not a hit: no ward stops it and it sets off no thorns', () => {
    const r = all(fight(['burn@0,1'], ['ward2@0,1', 'thorn@2,1']), 9);
    expect([r.fight.enemy.health, r.fight.party.health]).toEqual([1000 - 2, 30]);
  });

  it('ends the fight when burn takes the last health, as that side\'s spark starts again', () => {
    const r = all(fight(['burn@0,1'], ['ee@0,1'], 2));
    expect([r.fight.result, r.fight.party.health, r.fight.beats]).toEqual(['won', 20, 8]);
  });

  it('steals block: what the other side has, up to the amount, moves to the piece\'s side', () => {
    // The enemy blocks 10. A steal of 8 at Charge 1 takes 9, which then stops 9 of the enemy's 12.
    const r = play(fight(['ee@0,1', 'steal@2,1'], ['blk@0,1', 'ee@2,1']));
    const stole = pieces(r.events)[2];
    expect(stole.step.results[0].value).toBe(9);
    expect([stole.enemyBlock, stole.partyBlock]).toEqual([1, 9]);
    expect(r.fight.party.health).toBe(30 - 3);
    // It takes no more than there is: 10 of a possible 11.
    const most = pieces(play(fight(['blk@0,1', 'blk#2@2,1', 'steal@4,1'], ['blk@0,1'])).events)[3];
    expect([most.step.results[0].value, most.enemyBlock, most.partyBlock]).toEqual([10, 0, 10 + 12 + 10]);
    // With nothing to take it does nothing.
    expect(pieces(play(fight(['steal@0,1'], [])).events)[0].step.results[0].value).toBe(0);
  });

  it('echoes: the side\'s next piece does everything twice, and the one after that does not', () => {
    // 12 twice, then 14 once.
    const r = play(fight(['echo@0,1', 'ee@2,1', 'ee#2@4,1'], []));
    expect(r.fight.enemy.health).toBe(1000 - 24 - 14);
    expect(pieces(r.events).map((ev) => ev.step.twice ?? false)).toEqual([false, true, false]);
    // The enemy's echo is the same.
    expect(play(fight([], ['echo@0,1', 'ee@2,1'])).fight.party.health).toBe(30 - 24);
  });

  it('keeps an echo for the next piece that fires, and an echoed echo doubles the next two', () => {
    // The party's second piece is staggered, so the third, now with no Charge, is the one doubled.
    expect(play(fight(['echo@0,1', 'ee@2,1', 'ee#2@4,1'], ['stag@0,1'])).fight.enemy.health).toBe(1000 - 20);
    // Echo, echo twice, then 14 twice, 16 twice and 18 once.
    expect(play(fight(['echo@0,1', 'echo#2@2,1', 'ee@4,1', 'ee#2@6,1', 'ee#3@8,1'], [])).fight.enemy.health).toBe(1000 - 28 - 32 - 18);
  });

  it('doubles a wounded piece while its own side is at or below half health', () => {
    expect(play(hurt(fight(['wnd@0,1'], []), 16)).fight.enemy.health).toBe(1000 - 10);
    const r = play(hurt(fight(['wnd@0,1'], []), 15));
    expect(r.fight.enemy.health).toBe(1000 - 20);
    expect(pieces(r.events)[0].step.results[0]).toMatchObject({ value: 20, doubled: true });
    // Block doubles the same way: 20 block stops the enemy's 10.
    expect(play(hurt(fight(['wblk@0,1'], ['ee@0,1']), 15)).fight.party.health).toBe(15);
    expect(play(hurt(fight(['wblk@0,1'], ['ee@0,1', 'ee#2@2,1']), 16)).fight.party.health).toBe(16 - 12);
  });

  it('judges half health when the piece fires, so a hit earlier in the round can set it off', () => {
    // 25 health: the enemy's first hit takes 10, and 15 of 30 is half, so the party's second piece does 12 twice over.
    expect(play(hurt(fight(['ee@0,1', 'wnd@2,1'], ['ee@0,1']), 25)).fight.enemy.health).toBe(1000 - 10 - 24);
    // An enemy at half health is doubled too.
    expect(play(foeHurt(fight([], ['wnd@0,1']), 500)).fight.party.health).toBe(30 - 20);
  });

  it('doubles a finishing piece while the other side is at or below half health', () => {
    expect(play(foeHurt(fight(['fin@0,1'], []), 501)).fight.enemy.health).toBe(501 - 10);
    expect(play(foeHurt(fight(['fin@0,1'], []), 500)).fight.enemy.health).toBe(500 - 20);
    // 60 of 100: the first hit takes it to 50, which is half, so the second does 12 twice over.
    expect(play(foeHurt(fight(['ee@0,1', 'fin@2,1'], [], 100), 60)).fight.enemy.health).toBe(60 - 10 - 24);
  });
});

describe('fatigue', () => {
  // From beat 8, every 4 beats: 5%, 10%, 15% and so on.
  const FATIGUE = { from: 8, every: 4, percent: 5, percentPerTick: 5 };
  /** A fight with fatigue from beat `from`, between boards that are written out. */
  const tired = (party: string[], foe: string[], from = 8, health = 1000): Fight => ({ ...fight(party, foe, health), fatigue: { ...FATIGUE, from } });
  type FatigueEvent = Extract<FightEvent, { type: 'fatigue' }>;
  const fatigue = (events: FightEvent[]) => events.filter((ev): ev is FatigueEvent => ev.type === 'fatigue');

  it('does nothing before its beat, nor in a fight without it', () => {
    const r = all(tired(['blk@0,1'], ['blk@0,1']), 8);
    expect(fatigue(r.events)).toEqual([]);
    expect(fatigueOn(r.fight)).toBe(false);
    expect([r.fight.party.health, r.fight.enemy.health]).toEqual([30, 1000]);
    expect(fatigueOn(all(tired(['blk@0,1'], ['blk@0,1']), 9).fight)).toBe(true);
    const none = all(fight(['blk@0,1'], ['blk@0,1']), 100).fight;
    expect([none.party.health, none.enemy.health]).toEqual([30, 1000]);
    expect(fatigueShare(undefined, 3)).toBe(0);
    expect(fatigueShare({ ...FATIGUE, from: 0 }, 3)).toBe(0);
  });

  it('takes the same share of full health from each side, rounded down and at least 1, and more each time', () => {
    const r = all(tired(['blk@0,1'], ['blk@0,1']), 17);
    // 5%, 10%, 15% of 1000 and of 30: 1.5, 3 and 4.5 round down to 1, 3 and 4. At beats 8, 12 and 16.
    expect(fatigue(r.events).map((ev) => [ev.side, ev.amount, ev.time])).toEqual([
      ['foe', 50, 8], ['party', 1, 8],
      ['foe', 100, 12], ['party', 3, 12],
      ['foe', 150, 16], ['party', 4, 16],
    ]);
    expect([0, 1, 2, 3].map((tick) => fatigueShare(FATIGUE, tick))).toEqual([5, 10, 15, 20]);
    // A side whose share would round down to 0 still loses 1.
    const small = { ...tired(['blk@0,1'], ['blk@0,1']), party: { health: 10, maxHealth: 10 } };
    expect(all(small, 9).fight.party.health).toBe(9);
  });

  it('is not a hit: block and wards do not stop it, it sets off no thorns, and it is not scaled by the enemy\'s strength', () => {
    const both = ['blk@0,1', 'ward2@2,1', 'thorn@4,1'];
    const r = all({ ...tired(both, both), foePercent: 20 }, 9);
    expect([r.fight.party.health, r.fight.enemy.health]).toEqual([30 - 1, 1000 - 50]);
    expect(fatigue(r.events).map((ev) => [ev.side, ev.amount])).toEqual([['foe', 50], ['party', 1]]);
  });

  it('lands after the sparks that start and the pieces that fire at its beat, the enemy first', () => {
    const { events } = all(tired(['blk@0,1'], ['blk@0,1']), 9);
    // At beat 8 both sparks start again and both blocks fire, then fatigue lands.
    expect(events.filter((ev) => ev.type !== 'result' && ev.time === 8).map((ev) => `${ev.type} ${'side' in ev ? ev.side : ''}`)).toEqual([
      'spark party', 'spark foe', 'piece party', 'piece foe', 'fatigue foe', 'fatigue party',
    ]);
  });

  it('only lands while the fight is still going', () => {
    // The party's piece ends the fight at beat 8, fatigue's beat: no fatigue follows.
    const r = all(tired(['ee@0,1'], [], 8, 15));
    expect(r.fight.result).toBe('won');
    expect(r.fight.beats).toBe(8);
    expect(fatigue(r.events)).toEqual([]);
  });

  it('gives the fight to the party when both sides would fall to it at once', () => {
    const r = all({ ...tired(['blk@0,1'], ['blk@0,1']), party: { health: 1, maxHealth: 30 }, enemy: { health: 40, maxHealth: 1000 } });
    expect(r.fight.result).toBe('won');
    expect(r.fight.party.health).toBe(1);
    expect(fatigue(r.events).map((ev) => ev.side)).toEqual(['foe']);
    expect(r.events[r.events.length - 1]).toEqual({ type: 'result', result: 'won' });
  });

  it('ends a fight between boards that cannot hurt each other', () => {
    // 5 + 10 + 15 + 20 + 25 + 30 = 105%: both reach 0 at the sixth time, and the enemy, taking its share first, falls first.
    const f = all(tired(['blk@0,1'], ['blk@0,1'])).fight;
    expect([f.result, f.beats]).toEqual(['won', 8 + 5 * 4]);
    // Against a weaker party the enemy wins it in the same way, no later.
    const g = all({ ...tired(['blk@0,1'], ['blk@0,1']), party: { health: 20, maxHealth: 30 } }).fight;
    expect(g.result).toBe('lost');
    expect(g.beats).toBeLessThanOrEqual(8 + 5 * 4);
  });

  it('without fatigue, a stalled fight is lost by the party at the rules\' last beat', () => {
    const f = all(fight(['blk@0,1'], ['blk@0,1'])).fight;
    expect([f.result, f.beats]).toEqual(['lost', rules.fight.mostBeats]);
  });
});

describe('separate spark timers (the owner\'s decision, 2026-12-12)', () => {
  it('starts each side\'s spark again as soon as its last has finished, so a shorter path fires more often', () => {
    // The party's spark crosses three bars and a piece of two cells (11 beats); the enemy's, one piece (the least, 8 beats).
    const r = all(fight(['bar@0,1', 'bar#2@3,1', 'bar#3@6,1', 'ee@9,1'], ['blk@0,1']), 40);
    const starts = (side: 'party' | 'foe') => r.events.filter((ev): ev is Extract<FightEvent, { type: 'spark' }> => ev.type === 'spark' && ev.side === side).map((ev) => ev.time);
    expect(starts('party')).toEqual([0, 11, 22, 33]);
    expect(starts('foe')).toEqual([0, 8, 16, 24, 32]);
    expect(r.fight.sparks).toEqual({ party: 4, foe: 5 });
    expect([sparkLength(r.fight.board, defs, rules), sparkLength(r.fight.foe, defs, rules)]).toEqual([11, 8]);
  });

  it('counts each spark\'s pieces from its own start, with Charge built afresh', () => {
    const r = all(fight(ROW, []), 16);
    expect(pieces(r.events).map((ev) => [ev.spark, ev.time, ev.step.charge])).toEqual([
      [1, 0, 0], [1, 2, 1], [1, 4, 2], [1, 6, 3],
      [2, 8, 0], [2, 10, 1], [2, 12, 2], [2, 14, 3],
    ]);
  });

  it('keeps what lands on a side through that side\'s next whole spark when the rules say two (the owner\'s answer of 2026-12-13)', () => {
    const two = { ...rules, fight: { ...rules.fight, lasts: { landed: 2, own: 2 } } };
    // The enemy's jam lands on row 1 at beat 0, after the party's first piece; with two it holds through the party's second spark too.
    const once = playFight(fight(ROW, ['jamr@0,1']), defs, rules, 16);
    const twice = playFight({ ...fight(ROW, ['jamr@0,1']), foe: board(1, ['jamr@0,1']) }, defs, two, 16);
    expect(fired(once.events, 'party')).toEqual([true, false, false, false, true, false, false, false]);
    expect(fired(twice.events, 'party')).toEqual([true, false, false, false, false, false, false, false]);
    // A ward the party raises at beat 3 of its first spark still stands as its second starts at beat 8, when the enemy's
    // hit lands; with one it has gone by then, and the party's next ward comes only at beat 11.
    const warded = (r: typeof rules) => pieces(playFight(fight(['bar@0,1', 'ward@3,1'], ['blk@0,1', 'blk#2@2,1', 'blk#3@4,1', 'blk#4@6,1', 'end@8,1']), defs, r, 9).events).filter((ev) => ev.side === 'foe' && ev.step.uid === 'end').map((ev) => ev.warded);
    expect([warded(rules), warded(two)]).toEqual([[0], [1]]);
  });

  it('gives a side with nothing on its path a spark of the least length', () => {
    expect(sparkLength(board(1, []), defs, rules)).toBe(rules.fight.leastBeats);
  });
});

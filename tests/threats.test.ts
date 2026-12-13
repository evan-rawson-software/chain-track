// Threats (2026-12-12): aimed effects (smash and sever, with jams and cuts), countdown pieces, the enemy aiming its
// threats at the party's board, and the big plain hit of a run's first fights. Both boards are written out in each test.

import { describe, expect, it } from 'vitest';
import { aimScore, defOf, effectsAt, isThreat, makeFoe, onBoard, playFight, sparkLength, startFight, threatsOf } from '../src/rules';
import type { EnemyDef, Fight, FightEvent, Rules } from '../src/rules';
import { board, testDefs as defs, firstSparks, testEnemy, testRules as rules } from './helpers';

type PieceEvent = Extract<FightEvent, { type: 'piece' }>;
const pieces = (events: FightEvent[]) => events.filter((ev): ev is PieceEvent => ev.type === 'piece');

/** A fight between two boards written out in full, for one player unless said. */
function fight(party: string[], foe: string[], options: { threatPercent?: number; foePercent?: number; players?: number } = {}): Fight {
  const players = options.players ?? 1;
  return startFight(board(players, party), testEnemy(1000), rules, defs, {
    foe: board(players, foe),
    foePercent: options.foePercent ?? 100,
    threatPercent: options.threatPercent,
    // Health enough that no test fight ends before the sparks it looks at.
    party: { health: 1000, maxHealth: 1000 },
  });
}
/** Each side's first spark: what a round was before 2026-12-12. */
const play = (f: Fight) => firstSparks(f);
/** The event of a piece, and the party's health lost as it fired. */
function eventOf(f: Fight, side: 'party' | 'foe', uid: string): { ev: PieceEvent; lost: number } {
  const { events } = play(f);
  let health = f.party.health;
  for (const ev of pieces(events)) {
    const lost = health - ev.partyHealth;
    health = ev.partyHealth;
    if (ev.side === side && ev.step.uid === uid) return { ev, lost };
  }
  throw new Error(`No event for ${side} ${uid}`);
}
const smashOf = (ev: PieceEvent) => ev.step.results.find((r) => r.kind === 'smash')!;

describe('a smash', () => {
  it('hits for its amount, and block softens it as it does any hit (the owner\'s answer of 2026-12-12)', () => {
    // The party's block of 10 comes up first (beat 0), in other columns; the smash of 50 lands at beat 6 in columns 6 and 7.
    const f = fight(['blk@0,1', 'ee@2,1'], ['blk@0,1', 'blk#2@2,1', 'blk#3@4,1', 'smashc@6,1']);
    const { ev, lost } = eventOf(f, 'foe', 'smashc');
    expect(smashOf(ev).guard).toBeUndefined();
    expect(smashOf(ev).pierce).toBeUndefined();
    expect([lost, ev.partyBlock]).toEqual([40, 0]);
    // With no block, the whole of it.
    expect(eventOf(fight(['ee@0,1'], ['blk@0,1', 'blk#2@2,1', 'smashc@4,1']), 'foe', 'smashc').lost).toBe(50);
  });

  it('is stopped entirely by a block piece of the opponent in its lines that has already fired', () => {
    const f = fight(['blk@0,1'], ['blk@0,1', 'smashr@2,1']);
    const { ev, lost } = eventOf(f, 'foe', 'smashr');
    expect(smashOf(ev).guard).toBe('blk');
    expect(lost).toBe(0);
  });

  it('is stopped by a guard that fires at the same beat, since the party fires first', () => {
    const f = fight(['blk@0,1'], ['smashc@0,1']);
    expect(smashOf(eventOf(f, 'foe', 'smashc').ev).guard).toBe('blk');
  });

  it('is not stopped by a guard in another line, or by one that fires after it', () => {
    // A block piece in columns 2 and 3 (beat 2) does not guard columns 4 and 5.
    const other = fight(['ee@0,1', 'blk@2,1'], ['blk@0,1', 'blk#2@2,1', 'smashc@4,1']);
    const { ev: unguarded, lost: softened } = eventOf(other, 'foe', 'smashc');
    expect(smashOf(unguarded).guard).toBeUndefined();
    // Its block (10, with Charge 1: 12) still softens the smash.
    expect(softened).toBe(38);
    // A block piece in the same row that fires at beat 4, after the smash at beat 0.
    const late = fight(['ee@0,1', 'ee#2@2,1', 'blk@4,1'], ['smashr@0,1']);
    const { ev, lost } = eventOf(late, 'foe', 'smashr');
    expect(smashOf(ev).guard).toBeUndefined();
    expect(lost).toBe(50);
  });

  it('is stopped by a ward, as any hit is', () => {
    // The ward stands in columns 0 and 1, not the smash's 2 and 3: it wards off the hit, it does not guard it.
    const { ev, lost } = eventOf(fight(['ward@0,1'], ['blk@0,1', 'smashc@2,1']), 'foe', 'smashc');
    expect(smashOf(ev).guard).toBeUndefined();
    expect([ev.warded, lost]).toEqual([1, 0]);
  });

  it('is a ward piece in its lines that has fired: a guard too', () => {
    expect(smashOf(eventOf(fight(['ward@0,1'], ['smashr@0,1']), 'foe', 'smashr').ev).guard).toBe('ward');
  });

  it('meets thorns, weaken and expose as any hit does', () => {
    expect(eventOf(fight(['thorn@0,1'], ['blk@0,1', 'smashc@2,1']), 'foe', 'smashc').ev.thornsTaken).toBe(2);
    expect(eventOf(fight(['weak@0,1'], ['blk@0,1', 'smashc@2,1']), 'foe', 'smashc').lost).toBe(25);
    expect(eventOf(fight(['ee@0,1'], ['expo@0,1', 'smashc@2,1']), 'foe', 'smashc').lost).toBe(75);
  });

  it('works from the party\'s board against the enemy\'s, and is guarded there the same way', () => {
    const open = fight(['smashc@0,1'], ['blk@0,1']);
    // The party's smash fires first at beat 0: no guard of the enemy's has fired yet.
    expect(play(open).fight.enemy.health).toBe(1000 - 50);
    const guarded = fight(['ee@0,1', 'smashr@2,1'], ['blk@0,1']);
    expect(smashOf(eventOf(guarded, 'party', 'smashr').ev).guard).toBe('blk');
  });

  it('is not raised by Charge', () => {
    const f = fight(['ee@0,1', 'ee#2@2,1', 'smashr@4,1'], []);
    const { ev } = eventOf(f, 'party', 'smashr');
    expect([ev.step.charge, smashOf(ev).value]).toEqual([2, 50]);
  });

  it('is at the threat percent on the enemy\'s board, while the rest of it is at its strength percent', () => {
    const f = fight([], ['ee@0,1', 'smashc@2,1'], { foePercent: 10, threatPercent: 200 });
    const { events } = play(f);
    const foe = pieces(events).filter((ev) => ev.side === 'foe');
    expect(foe.map((ev) => ev.step.results[0].value)).toEqual([1, 100]);
    // What its tooltip says is what it does.
    expect(effectsAt(defs.smashc.effects, 10, 200)).toEqual([{ kind: 'smash', amount: 100, line: 'columns' }]);
  });
});

describe('a sever', () => {
  // The owner's answer of 2026-12-12, "Sever only slows it": the pieces after it still fire, with no Charge.
  it("lands on the opponent's first piece still to be reached in its lines: that piece fires as usual, every piece below it fires with no Charge", () => {
    // The sever lands at beat 0, after the party's first piece (the party fires first); the next piece in row 2 takes it.
    const { events } = play(fight(['ee@0,1', 'ee#2@2,1', 'ee#3@4,1', 'ee#4@6,1'], ['sevr@0,1']));
    const party = pieces(events).filter((ev) => ev.side === 'party');
    expect(party.map((ev) => [ev.step.uid, ev.step.fired, ev.step.severed ?? false, ev.step.charge, ev.step.broke ?? null])).toEqual([
      ['ee', true, false, 0, null],
      ['ee#2', true, true, 1, null],
      ['ee#3', true, false, 0, 'sever'],
      ['ee#4', true, false, 0, 'sever'],
    ]);
  });

  it('drains the rest of the branch wherever its pieces stand, where a cut drains only the pieces in its lines', () => {
    // A bend at column 2 turns the spark down out of row 1: the pieces after it are in other rows, and still lose their Charge.
    const party = ['ee@0,1', 'bend@2,1', 'ee#3@3,2', 'ee#2@5,2'];
    const severed = pieces(play(fight(party, ['sevr@0,1'])).events).filter((ev) => ev.side === 'party');
    expect(severed.map((ev) => [ev.step.uid, ev.step.charge])).toEqual([
      ['ee', 0],
      ['bend', 1],
      ['ee#3', 0],
      ['ee#2', 0],
    ]);
    // A cut in row 1 takes the Charge of the bend only, and the pieces after it build it again.
    const cut = pieces(play(fight(party, ['cutr@0,1'])).events).filter((ev) => ev.side === 'party');
    expect(cut.map((ev) => [ev.step.uid, ev.step.charge])).toEqual([
      ['ee', 0],
      ['bend', 0],
      ['ee#3', 1],
      ['ee#2', 2],
    ]);
  });

  it('does not drain a visit through a second socket fed by another branch', () => {
    // fork splits up and down; both branches lead into merge. The sever in columns 0 and 1 lands on the upper branch at ee#2.
    const { events } = play(fight(['fork@0,1', 'ee#2@1,0', 'ee#3@1,2', 'merge@3,0'], ['sevc@0,1']));
    const party = pieces(events).filter((ev) => ev.side === 'party');
    expect(party.map((ev) => [ev.step.uid, ev.step.severed ?? false, ev.step.charge])).toEqual([
      ['fork', false, 0],
      ['ee#2', true, 1],
      ['ee#3', false, 1],
      ['merge', false, 0],
      ['merge', false, 2],
    ]);
  });

  it('is used up by the first piece it lands on', () => {
    const { events } = play(fight(['ee@0,1', 'fork@2,1', 'ee#2@3,0', 'ee#3@3,2'], ['blk@0,1', 'sevc@2,1']));
    expect(pieces(events).filter((ev) => ev.side === 'party' && ev.step.severed).map((ev) => ev.step.uid)).toEqual(['ee#2']);
  });
});

describe('a countdown piece', () => {
  /** The pieces of one side, spark by spark, over the first `beats` of a fight. */
  const sparks = (f: Fight, side: 'party' | 'foe', beats: number): PieceEvent[][] => {
    const out: PieceEvent[][] = [];
    for (const ev of pieces(playFight(f, defs, rules, beats).events)) if (ev.side === side) (out[ev.spark - 1] ??= []).push(ev);
    return out;
  };

  it('waits its sparks of its own side, passing its Charge on, then fires in full and starts again', () => {
    const out = sparks(fight([], ['fuse2@0,1', 'ee@2,1']), 'foe', 32);
    expect(out.map((r) => [r[0].step.fired, r[0].step.skipped ?? null])).toEqual([
      [false, 'fuse'],
      [false, 'fuse'],
      [true, null],
      [false, 'fuse'],
    ]);
    // While it waits, the piece after it still has its Charge.
    expect(out[0][1].step.charge).toBe(1);
    expect(out[2][0].step.results[0].value).toBe(10);
  });

  it('stays ready when it is jammed in the spark it would fire, and fires the next time it is reached', () => {
    // The party's spark takes 16 beats; its jam lands on row 1 at beats 0 and 16, and lasts until the enemy's spark starts again.
    const party = ['jamr@0,1', 'bar@2,1', 'bar#2@5,1', 'bend@7,2', 'bar#3@6,3:2', 'bar#4@3,3:2'];
    expect(sparkLength(board(1, party), defs, rules)).toBe(16);
    const out = sparks(fight(party, ['fuse2@0,1']), 'foe', 32);
    expect(out.map((r) => r[0].step.skipped ?? 'fired')).toEqual(['jam', 'fuse', 'jam', 'fired']);
  });

  it('works on the party\'s board too', () => {
    expect(sparks(fight(['fuse2@0,1'], []), 'party', 24).map((r) => r[0].step.fired)).toEqual([false, false, true]);
  });

  it('plays the same after a trip through JSON, as a saved or sent run does', () => {
    const f = fight(['ee@0,1'], ['fuse2@0,1', 'ee@2,1']);
    const copy = JSON.parse(JSON.stringify(f)) as Fight;
    expect(playFight(copy, defs, rules, 40)).toEqual(playFight(f, defs, rules, 40));
  });
});

describe('the threats shown before a fight', () => {
  it('are the enemy\'s aimed effects, with the lines they aim at on the party\'s board', () => {
    const f = fight([], ['jamwide@0,1', 'smashr@3,1']);
    expect(threatsOf(f, defs)).toEqual([
      { uid: 'jamwide', kind: 'jam', line: 'columns', at: [0, 1, 2] },
      { uid: 'smashr', kind: 'smash', line: 'rows', at: [1] },
    ]);
  });

  it('are clipped to the party\'s board', () => {
    const f = fight([], ['ee@0,1', 'jamwide@2,1']);
    const narrow = { ...f, board: { ...f.board, width: 3 } };
    expect(threatsOf(narrow, defs)[0].at).toEqual([2]);
  });

  it('say how many sparks a countdown threat waits', () => {
    const f = fight([], [`smashc@0,1`]);
    const fused = { ...f, foe: { ...f.foe, defs: { ...f.foe.defs, smashc: { ...defs.smashc, fuse: 2 } } } };
    expect(threatsOf(fused, { ...defs, smashc: { ...defs.smashc, fuse: 2 } })[0].fuse).toBe(2);
  });
});

describe('the enemy aims', () => {
  const threatRules: Rules = { ...rules, foe: { ...rules.foe, threats: { normal: 1, elite: 2, boss: 2 }, aim: true } };
  const enemy: EnemyDef = { ...testEnemy(1000, 2, 'threat'), unique: [defs.ownsmash], pool: ['ee', 'blk', 'fork', 'bar', 'end'] };
  // The party's pieces are mostly on the bottom row: four cells there, two above.
  const party = board(1, ['bend@0,1', 'ee@0,3', 'ee#2@2,3']);
  const seeds = Array.from({ length: 12 }, (_, i) => (i + 1) * 37);

  it('lays out its opening board with the threats it keeps, aimed', () => {
    for (const seed of seeds.slice(0, 6)) {
      const foe = makeFoe(enemy, defs, threatRules, 1, seed, [], undefined, 0, undefined, { threats: 1, aimAt: party });
      expect(onBoard(foe, defs).filter((p) => isThreat(p.def))).toHaveLength(1);
      expect(foe.placed).toHaveLength(enemy.pieces);
    }
  });

  it('weighs a smash by the guards in its lines first, then by the party\'s cells', () => {
    const foe = board(1, ['ee@0,1', 'smashr@2,1']);
    // Row 1 holds a block piece of the party's, two cells of it: a guard, so the smash would rather not aim there.
    expect(aimScore(foe, 'smashr', defs, board(1, ['blk@0,1', 'ee@2,1']))).toBe(4 - 200);
    expect(aimScore(foe, 'smashr', defs, board(1, ['ee@0,1', 'ee#2@2,1']))).toBe(4);
  });

  it('keeps no threats in a fight with none to keep: a run\'s first fights, or rules with none', () => {
    expect(startFight(party, enemy, threatRules, defs, { foe: board(1, []) }).foeThreats).toBe(1);
    expect(startFight(party, enemy, threatRules, defs, { foe: board(1, []), simple: { kinds: ['damage', 'block'], flagged: false } }).foeThreats).toBeUndefined();
    expect(startFight(party, enemy, rules, defs, { foe: board(1, []) }).foeThreats).toBeUndefined();
  });
});

describe('the big plain hit of the first fights', () => {
  const simple = { kinds: ['damage', 'block'] as ('damage' | 'block')[], flagged: false };

  it('goes on the enemy\'s board in those fights, with no threat', () => {
    const enemy = testEnemy(1000, 3);
    for (const seed of [3, 30, 300]) {
      const foe = makeFoe(enemy, defs, rules, 1, seed, ['big'], undefined, 0, simple);
      expect(foe.placed.some((p) => defOf(foe, defs, p.uid).heavy)).toBe(true);
      expect(onBoard(foe, defs).some((p) => isThreat(p.def))).toBe(false);
    }
  });

  it('is at the threat percent, and Charge does not raise it', () => {
    const { events } = play(fight([], ['ee@0,1', 'big@2,1'], { foePercent: 10, threatPercent: 300 }));
    expect(pieces(events).filter((ev) => ev.side === 'foe').map((ev) => [ev.step.charge, ev.step.results[0].value])).toEqual([
      [0, 1],
      [1, 30],
    ]);
    expect(effectsAt(defs.big.effects, 10, 300, true)).toEqual([{ kind: 'damage', amount: 30 }]);
  });

  it('is answered by block', () => {
    const { lost } = eventOf(fight(['blk@0,1'], ['blk@0,1', 'big@2,1'], { threatPercent: 300 }), 'foe', 'big');
    expect(lost).toBe(30 - 10);
  });
});

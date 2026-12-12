// Threats (2026-12-12): aimed effects (smash and sever, with jams and cuts), countdown pieces, the enemy aiming its
// threats at the party's board, and the big plain hit of a run's first fights. Both boards are written out in each test.

import { describe, expect, it } from 'vitest';
import { aimScore, changeFoe, defOf, effectsAt, foePool, isThreat, makeFoe, onBoard, placePiece, playRound, startFight, threatsOf } from '../src/rules';
import type { EnemyDef, Fight, FightEvent, Rules } from '../src/rules';
import { board, testDefs as defs, testEnemy, testRules as rules } from './helpers';

type PieceEvent = Extract<FightEvent, { type: 'piece' }>;
const pieces = (events: FightEvent[]) => events.filter((ev): ev is PieceEvent => ev.type === 'piece');

/** A fight between two boards written out in full, for one player unless said. */
function fight(party: string[], foe: string[], options: { threatPercent?: number; foePercent?: number; players?: number } = {}): Fight {
  const players = options.players ?? 1;
  return startFight(board(players, party), testEnemy(1000), rules, defs, {
    foe: board(players, foe),
    foePercent: options.foePercent ?? 100,
    threatPercent: options.threatPercent,
    // Health enough that no test fight ends before the rounds it looks at.
    party: { health: 1000, maxHealth: 1000 },
  });
}
const play = (f: Fight) => playRound(f, defs, rules);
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
    // The party's block of 10 comes up first (beat 0), in another column; the smash of 50 lands at beat 3 in column 4.
    const f = fight(['blk@0,1', 'ee@1,1'], ['blk@0,1', 'blk#2@1,1', 'blk#3@2,1', 'smashc@3,1']);
    const { ev, lost } = eventOf(f, 'foe', 'smashc');
    expect(smashOf(ev).guard).toBeUndefined();
    expect(smashOf(ev).pierce).toBeUndefined();
    expect([lost, ev.partyBlock]).toEqual([40, 0]);
    // With no block, the whole of it.
    expect(eventOf(fight(['ee@0,1'], ['blk@0,1', 'blk#2@1,1', 'smashc@2,1']), 'foe', 'smashc').lost).toBe(50);
  });

  it('is stopped entirely by a block piece of the opponent in its lines that has already fired', () => {
    const f = fight(['blk@0,1'], ['blk@0,1', 'smashr@1,1']);
    const { ev, lost } = eventOf(f, 'foe', 'smashr');
    expect(smashOf(ev).guard).toBe('blk');
    expect(lost).toBe(0);
  });

  it('is stopped by a guard that fires at the same beat, since the party fires first', () => {
    const f = fight(['blk@0,1'], ['smashc@0,1']);
    expect(smashOf(eventOf(f, 'foe', 'smashc').ev).guard).toBe('blk');
  });

  it('is not stopped by a guard in another line, or by one that fires after it', () => {
    // A block piece in column 2 (beat 1) does not guard column 3.
    const other = fight(['ee@0,1', 'blk@1,1'], ['blk@0,1', 'blk#2@1,1', 'smashc@2,1']);
    const { ev: unguarded, lost: softened } = eventOf(other, 'foe', 'smashc');
    expect(smashOf(unguarded).guard).toBeUndefined();
    // Its block (10, with Charge 1: 12) still softens the smash.
    expect(softened).toBe(38);
    // A block piece in the same row that fires at beat 2, after the smash at beat 0.
    const late = fight(['ee@0,1', 'ee#2@1,1', 'blk@2,1'], ['smashr@0,1']);
    const { ev, lost } = eventOf(late, 'foe', 'smashr');
    expect(smashOf(ev).guard).toBeUndefined();
    expect(lost).toBe(50);
  });

  it('is stopped by a ward, as any hit is', () => {
    // The ward stands in column 1, not the smash's column 2: it wards off the hit, it does not guard it.
    const { ev, lost } = eventOf(fight(['ward@0,1'], ['blk@0,1', 'smashc@1,1']), 'foe', 'smashc');
    expect(smashOf(ev).guard).toBeUndefined();
    expect([ev.warded, lost]).toEqual([1, 0]);
  });

  it('is a ward piece in its lines that has fired: a guard too', () => {
    expect(smashOf(eventOf(fight(['ward@0,1'], ['smashr@0,1']), 'foe', 'smashr').ev).guard).toBe('ward');
  });

  it('meets thorns, weaken and expose as any hit does', () => {
    expect(eventOf(fight(['thorn@0,1'], ['blk@0,1', 'smashc@1,1']), 'foe', 'smashc').ev.thornsTaken).toBe(2);
    expect(eventOf(fight(['weak@0,1'], ['blk@0,1', 'smashc@1,1']), 'foe', 'smashc').lost).toBe(25);
    expect(eventOf(fight(['ee@0,1'], ['expo@0,1', 'smashc@1,1']), 'foe', 'smashc').lost).toBe(75);
  });

  it('works from the party\'s board against the enemy\'s, and is guarded there the same way', () => {
    const open = fight(['smashc@0,1'], ['blk@0,1']);
    // The party's smash fires first at beat 0: no guard of the enemy's has fired yet.
    expect(play(open).fight.enemy.health).toBe(1000 - 50);
    const guarded = fight(['ee@0,1', 'smashr@1,1'], ['blk@0,1']);
    expect(smashOf(eventOf(guarded, 'party', 'smashr').ev).guard).toBe('blk');
  });

  it('is not raised by Charge', () => {
    const f = fight(['ee@0,1', 'ee#2@1,1', 'smashr@2,1'], []);
    const { ev } = eventOf(f, 'party', 'smashr');
    expect([ev.step.charge, smashOf(ev).value]).toEqual([2, 50]);
  });

  it('is at the threat percent on the enemy\'s board, while the rest of it is at its strength percent', () => {
    const f = fight([], ['ee@0,1', 'smashc@1,1'], { foePercent: 10, threatPercent: 200 });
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
    const { events } = play(fight(['ee@0,1', 'ee#2@1,1', 'ee#3@2,1', 'ee#4@3,1'], ['sevr@0,1']));
    const party = pieces(events).filter((ev) => ev.side === 'party');
    expect(party.map((ev) => [ev.step.uid, ev.step.fired, ev.step.severed ?? false, ev.step.charge, ev.step.broke ?? null])).toEqual([
      ['ee', true, false, 0, null],
      ['ee#2', true, true, 1, null],
      ['ee#3', true, false, 0, 'sever'],
      ['ee#4', true, false, 0, 'sever'],
    ]);
  });

  it('drains the rest of the branch wherever its pieces stand, where a cut drains only the pieces in its lines', () => {
    // A bend at column 2 turns the spark down out of row 2: the pieces after it are in other rows, and still lose their Charge.
    const severed = pieces(play(fight(['ee@0,1', 'bend@1,1', 'ne@1,2', 'ee#2@2,2'], ['sevr@0,1'])).events).filter((ev) => ev.side === 'party');
    expect(severed.map((ev) => [ev.step.uid, ev.step.charge])).toEqual([
      ['ee', 0],
      ['bend', 1],
      ['ne', 0],
      ['ee#2', 0],
    ]);
    // A cut in row 2 takes the Charge of the bend only, and the pieces after it build it again.
    const cut = pieces(play(fight(['ee@0,1', 'bend@1,1', 'ne@1,2', 'ee#2@2,2'], ['cutr@0,1'])).events).filter((ev) => ev.side === 'party');
    expect(cut.map((ev) => [ev.step.uid, ev.step.charge])).toEqual([
      ['ee', 0],
      ['bend', 0],
      ['ne', 1],
      ['ee#2', 2],
    ]);
  });

  it('does not drain a visit through a second socket fed by another branch', () => {
    // fork splits up and down; both branches lead into merge. The sever in column 1 lands on the upper branch at se.
    const { events } = play(fight(['fork@0,1', 'se@0,0', 'ne@0,2', 'merge@1,0'], ['sevc@0,1']));
    const party = pieces(events).filter((ev) => ev.side === 'party');
    expect(party.map((ev) => [ev.step.uid, ev.step.severed ?? false, ev.step.charge])).toEqual([
      ['fork', false, 0],
      ['se', true, 1],
      ['ne', false, 1],
      ['merge', false, 0],
      ['merge', false, 2],
    ]);
  });

  it('is used up by the first piece it lands on', () => {
    const { events } = play(fight(['ee@0,1', 'fork@1,1', 'se@1,0', 'ne@1,2'], ['blk@0,1', 'sevc@1,1']));
    expect(pieces(events).filter((ev) => ev.side === 'party' && ev.step.severed).map((ev) => ev.step.uid)).toEqual(['se']);
  });
});

describe('a countdown piece', () => {
  const rounds = (f: Fight, n: number) => {
    const out: PieceEvent[][] = [];
    for (let i = 0; i < n; i++) {
      const r = play(f);
      out.push(pieces(r.events).filter((ev) => ev.side === 'foe'));
      f = r.fight;
    }
    return { out, fight: f };
  };

  it('waits its rounds, passing its Charge on, then fires in full and starts again', () => {
    const { out } = rounds(fight([], ['fuse2@0,1', 'ee@1,1']), 4);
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

  it('is carried in the fight: rounds left, by piece', () => {
    const f = fight([], ['fuse2@0,1']);
    expect(threatsOf(f, defs)).toEqual([]);
    const after = rounds(f, 1).fight;
    expect(after.carry?.fuses.foe).toEqual({ fuse2: 1 });
  });

  it('stays ready when it is jammed in the round it would fire, and fires the next round it is reached', () => {
    const ready: Fight = { ...fight(['jamr@0,1'], ['fuse2@0,1']), carry: { fuses: { party: {}, foe: { fuse2: 0 } } } };
    const jammed = play(ready);
    expect(pieces(jammed.events).find((ev) => ev.side === 'foe')!.step.skipped).toBe('jam');
    expect(jammed.fight.carry!.fuses.foe.fuse2).toBe(0);
    // Without the jam, it fires and starts again.
    const clear = play({ ...jammed.fight, board: board(1, ['ee@0,1']) });
    expect(pieces(clear.events).find((ev) => ev.side === 'foe')!.step.fired).toBe(true);
    expect(clear.fight.carry!.fuses.foe.fuse2).toBe(2);
  });

  it('keeps its count when it is moved', () => {
    const f = rounds(fight([], ['fuse2@0,1', 'ee@1,1']), 1).fight;
    // Move it to another place on its board, as the enemy moves a piece: its uid stays.
    const lifted = { ...f.foe, placed: f.foe.placed.filter((p) => p.uid !== 'ee') };
    const moved = placePiece({ ...lifted, benches: [['ee']] }, defs, 'ee', 1, 1, 0);
    expect(moved.ok).toBe(true);
    const next = play({ ...f, foe: moved.ok ? moved.value : f.foe });
    expect(next.fight.carry!.fuses.foe.fuse2).toBe(0);
  });

  it('works on the party\'s board too', () => {
    let f = fight(['fuse2@0,1'], []);
    const fired: boolean[] = [];
    for (let i = 0; i < 3; i++) {
      const r = play(f);
      fired.push(pieces(r.events).find((ev) => ev.side === 'party')!.step.fired);
      f = r.fight;
    }
    expect(fired).toEqual([false, false, true]);
  });

  it('plays the same after a trip through JSON, as a saved or sent run does', () => {
    const f = rounds(fight(['ee@0,1'], ['fuse2@0,1', 'ee@1,1']), 2).fight;
    const copy = JSON.parse(JSON.stringify(f)) as Fight;
    expect(play(copy)).toEqual(play(f));
  });
});

describe('the threats shown before a round', () => {
  it('are the enemy\'s aimed effects, with the lines they aim at on the party\'s board', () => {
    const f = fight([], ['jamwide@0,1', 'smashr@2,1']);
    expect(threatsOf(f, defs)).toEqual([
      { uid: 'jamwide', kind: 'jam', line: 'columns', at: [0, 1] },
      { uid: 'smashr', kind: 'smash', line: 'rows', at: [1] },
    ]);
  });

  it('are clipped to the party\'s board', () => {
    const f = fight([], ['ee@0,1', 'jamwide@1,1']);
    const narrow = { ...f, board: { ...f.board, width: 2 } };
    expect(threatsOf(narrow, defs)[0].at).toEqual([1]);
  });

  it('say how many rounds a countdown threat has left', () => {
    const f = fight([], [`smashc@0,1`]);
    const fused = { ...f, foe: { ...f.foe, defs: { ...f.foe.defs, smashc: { ...defs.smashc, fuse: 2 } } } };
    expect(threatsOf(fused, { ...defs, smashc: { ...defs.smashc, fuse: 2 } })[0].fuse).toBe(2);
  });
});

describe('the enemy aims', () => {
  const threatRules: Rules = { ...rules, foe: { ...rules.foe, changesPerRound: 1, movePercent: 50, threats: { normal: 1, elite: 2, boss: 2 }, aim: true } };
  const enemy: EnemyDef = { ...testEnemy(1000, 2, 'threat'), unique: [defs.ownsmash], pool: ['ee', 'blk', 'fork', 'bar', 'end'] };
  // The party's pieces are on row 3: three cells there, one on row 2.
  const party = board(1, ['bend@0,1', 'ne@0,2', 'ee@1,2', 'ee#2@2,2']);
  const seeds = Array.from({ length: 12 }, (_, i) => (i + 1) * 37);
  const threatRow = (b: ReturnType<typeof board>) => onBoard(b, defs).find((p) => isThreat(p.def))?.cells[0].y;

  it('adds one of its own threats when it has fewer than it keeps', () => {
    const foe = board(1, ['fork@0,1']);
    const changed = changeFoe(foe, defs, foePool(enemy), threatRules, 1, 7, 1, undefined, undefined, { threats: 1, aimAt: party });
    expect(changed.changed).toHaveLength(1);
    const added = changed.changed[0];
    expect(isThreat(defOf(changed.board, defs, added))).toBe(true);
  });

  it('puts a threat where its lines hold the most of the party\'s pieces', () => {
    // fork's tabs open on row 1 and row 3: the party has nothing on row 1 and three cells on row 3.
    for (const seed of seeds) {
      const changed = changeFoe(board(1, ['fork@0,1']), defs, foePool(enemy), threatRules, 1, seed, 1, undefined, undefined, { threats: 1, aimAt: party });
      expect(threatRow(changed.board)).toBe(2);
    }
    // Not aimed, it goes either way.
    const rows = seeds.map((seed) => threatRow(changeFoe(board(1, ['fork@0,1']), defs, foePool(enemy), threatRules, 1, seed, 1, undefined, undefined, { threats: 1 }).board));
    expect(new Set(rows)).toEqual(new Set([0, 2]));
  });

  it('moves a threat it already has, rather than adding another', () => {
    const start = changeFoe(board(1, ['fork@0,1']), defs, foePool(enemy), threatRules, 1, 5, 1, undefined, undefined, { threats: 1, aimAt: party }).board;
    const uid = start.placed.find((p) => isThreat(defOf(start, defs, p.uid)))!.uid;
    const next = changeFoe(start, defs, foePool(enemy), threatRules, 1, 5, 2, undefined, undefined, { threats: 1, aimAt: party });
    expect(next.changed).toEqual([uid]);
    expect(onBoard(next.board, defs).filter((p) => isThreat(p.def))).toHaveLength(1);
    // A moved threat never goes back where it was: here the only other place is row 1.
    expect(threatRow(next.board)).toBe(0);
  });

  it('gives the same board for the same seed', () => {
    const a = changeFoe(board(1, ['fork@0,1']), defs, foePool(enemy), threatRules, 1, 99, 3, undefined, undefined, { threats: 1, aimAt: party });
    const b = changeFoe(board(1, ['fork@0,1']), defs, foePool(enemy), threatRules, 1, 99, 3, undefined, undefined, { threats: 1, aimAt: party });
    expect(a).toEqual(b);
  });

  it('lays out its opening board with the threats it keeps, aimed', () => {
    for (const seed of seeds.slice(0, 6)) {
      const foe = makeFoe(enemy, defs, threatRules, 1, seed, [], undefined, 0, undefined, { threats: 1, aimAt: party });
      expect(onBoard(foe, defs).filter((p) => isThreat(p.def))).toHaveLength(1);
      expect(foe.placed).toHaveLength(enemy.pieces);
    }
  });

  it('weighs a smash by the guards in its lines first, then by the party\'s cells', () => {
    const foe = board(1, ['ee@0,1', 'smashr@1,1']);
    // Row 2 holds a block piece of the party's: a guard, so the smash would rather not aim there.
    expect(aimScore(foe, 'smashr', defs, board(1, ['blk@0,1', 'ee@1,1']))).toBe(2 - 100);
    expect(aimScore(foe, 'smashr', defs, board(1, ['ee@0,1', 'ee#2@1,1']))).toBe(2);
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
    const { events } = play(fight([], ['ee@0,1', 'big@1,1'], { foePercent: 10, threatPercent: 300 }));
    expect(pieces(events).filter((ev) => ev.side === 'foe').map((ev) => [ev.step.charge, ev.step.results[0].value])).toEqual([
      [0, 1],
      [1, 30],
    ]);
    expect(effectsAt(defs.big.effects, 10, 300, true)).toEqual([{ kind: 'damage', amount: 30 }]);
  });

  it('is answered by block', () => {
    const { lost } = eventOf(fight(['blk@0,1'], ['blk@0,1', 'big@1,1'], { threatPercent: 300 }), 'foe', 'big');
    expect(lost).toBe(30 - 10);
  });
});

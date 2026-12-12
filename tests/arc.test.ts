// The fight arc and shorter floors (2026-12-12, P05): Lasting block, burn and thorns that carry into the next round,
// and the six stops of a floor. Both boards are written out in each fight test.

import { describe, expect, it } from 'vitest';
import { carriedOf, clash, createRun, encounterEnemy, encounterStrength, generateMap, makeRng, playRound, startFight, threatStrength } from '../src/rules';
import type { Fight, FightEvent, Run, Tier } from '../src/rules';
import { content, floorProblems } from '../src/rules/content';
import { board, testDefs as defs, testEnemy, testRules as rules } from './helpers';

type PieceEvent = Extract<FightEvent, { type: 'piece' }>;
const pieces = (events: FightEvent[]) => events.filter((ev): ev is PieceEvent => ev.type === 'piece');

/** A fight between two boards written out in full, for one player, with health enough that it does not end. */
function fight(party: string[], foe: string[]): Fight {
  return startFight(board(1, party), testEnemy(1000), rules, defs, { foe: board(1, foe), foePercent: 100, party: { health: 1000, maxHealth: 1000 } });
}
const play = (f: Fight) => playRound(f, defs, rules);
/** Play a round, then take the party's pieces off (or put others down) for the next. */
const next = (f: Fight, party: string[] = [], foe?: string[]): Fight => {
  const played = play(f).fight;
  return { ...played, board: board(1, party), ...(foe ? { foe: board(1, foe) } : {}) };
};

describe('Lasting block', () => {
  it('carries half of what is left of it into the next round, and what was carried halves again each round after', () => {
    let f = fight(['lblk@0,1'], []);
    const carried: number[] = [];
    for (let i = 0; i < 5; i++) {
      f = next(f);
      carried.push(carriedOf(f, 'party').block);
    }
    // 20 left at the end of round 1: 10 carried, then 5, 2, 1 and none.
    expect(carried).toEqual([10, 5, 2, 1, 0]);
    expect(f.carry?.lasting).toBeUndefined();
  });

  it('starts the next round on the side it was raised on, and stops hits as any block does', () => {
    const f = next(fight(['lblk@0,1'], []), [], ['ee@0,1']);
    const [hit] = pieces(play(f).events);
    // The enemy's 10 damage meets the 10 block carried over.
    expect([hit.partyBlock, hit.partyHealth]).toEqual([0, 1000]);
  });

  it('carries only what is left of it once hits have taken their share', () => {
    // 20 block, then the enemy's hit of 10 at the same beat (the party fires first): 10 left, 5 carried.
    expect(carriedOf(play(fight(['lblk@0,1'], ['ee@0,1'])).fight, 'party').block).toBe(5);
  });

  it('carries none of the block that is not Lasting', () => {
    // 10 plain block, then 24 Lasting block (Charge 1): of the 34 left, the 24 counts, and half of it carries.
    expect(carriedOf(play(fight(['blk@0,1', 'lblk@1,1'], [])).fight, 'party').block).toBe(12);
    expect(play(fight(['blk@0,1'], [])).fight.carry?.lasting).toBeUndefined();
  });
});

describe('Lasting burn', () => {
  it('keeps burning the other side the next round, at half, and wears off', () => {
    // The burn of 8 lands at beat 0, before the enemy's two pieces fire.
    let f = fight(['lburn@0,1'], ['ee@0,1', 'ee#2@1,1']);
    const taken: number[][] = [];
    for (let i = 0; i < 4; i++) {
      const r = play(f);
      taken.push(pieces(r.events).filter((ev) => ev.side === 'foe').map((ev) => ev.burnTaken));
      f = { ...r.fight, board: board(1, []) };
    }
    expect(taken).toEqual([[8, 8], [4, 4], [2, 2], [1, 1]]);
  });

  it('works from the enemy\'s board against the party too', () => {
    const f = next(fight(['ee@0,1'], ['lburn@0,1']), ['ee@0,1'], []);
    expect(carriedOf(f, 'party').burn).toBe(4);
    expect(pieces(play(f).events)[0].burnTaken).toBe(4);
  });
});

describe('Lasting thorns', () => {
  it('hurt the other side for its hits the next round, at half', () => {
    const f = next(fight(['lthorn@0,1'], ['ee@0,1']), [], ['ee@0,1']);
    expect(carriedOf(f, 'party').thorns).toBe(4);
    expect(pieces(play(f).events)[0].thornsTaken).toBe(4);
  });
});

describe('what a fight carries', () => {
  it('plays the same after a trip through JSON, as a saved or sent run does', () => {
    const f = play(fight(['lblk@0,1', 'lburn@1,1', 'lthorn@2,1'], ['ee@0,1', 'ee#2@1,1'])).fight;
    // The party's 20 block is all spent by the enemy's two hits; its thorns of 11 (Charge 2) and the enemy's burn of 9 (Charge 1) carry at half.
    expect(f.carry?.lasting).toEqual({ party: { block: 0, burn: 0, thorns: 5 }, foe: { block: 0, burn: 4, thorns: 0 } });
    const copy = JSON.parse(JSON.stringify(f)) as Fight;
    expect(play(copy)).toEqual(play(f));
  });

  it('is nothing more than before in a fight with no Lasting effects, which plays exactly as before', () => {
    let f = fight(['blk@0,1', 'burn@1,1', 'thorn@2,1', 'ee@3,1'], ['ee@0,1', 'blk@1,1', 'ee#2@2,1']);
    for (let i = 0; i < 3; i++) {
      const r = play(f);
      // The round is what it would be with nothing carried at all.
      expect(r.events).toEqual(clash({ ...f, carry: undefined }, defs, rules).events);
      expect(r.fight.carry).toEqual({ fuses: { party: {}, foe: {} } });
      f = r.fight;
    }
  });
});

describe('a floor of six stops (the owner\'s answer of 2026-12-12)', () => {
  const maps = [1, 2, 3].flatMap((floor) => Array.from({ length: 60 }, (_, seed) => ({ floor, map: generateMap(content.run.map, makeRng(seed), floor) })));

  it('has six stops, then the boss', () => {
    expect(content.run.map.stops).toBe(6);
    for (const { map } of maps) {
      expect(map.stops.length).toBe(7);
      expect(map.stops[6].map((n) => n.kind)).toEqual(['boss']);
    }
  });

  it('always offers a rest or a shop at the stop before the boss, and starts floor 1 with fights', () => {
    for (const { floor, map } of maps) {
      expect(map.stops[5].every((n) => n.kind === 'rest' || n.kind === 'shop')).toBe(true);
      expect(map.stops[5].some((n) => n.kind === 'rest') && map.stops[5].some((n) => n.kind === 'shop')).toBe(true);
      if (floor === 1) {
        expect(map.stops[0].every((n) => n.kind === 'fight')).toBe(true);
        for (const stop of map.stops.slice(0, 2)) expect(stop.some((n) => n.kind === 'elite' || n.kind === 'rest')).toBe(false);
      }
    }
    expect(floorProblems(content)).toEqual([]);
  });

  it('meets each boss at the stop after the last, at its tier\'s own numbers', () => {
    // The boss tier has no per-stop step (P05): its numbers are the boss's, whatever the number of stops.
    const at = (floor: number, tier: Tier, stop: number): Run => {
      const run = createRun(content, 1, 7, 'free', ['stoker']);
      return { ...run, phase: 'arrange', floor, path: Array.from({ length: stop }, () => 0), encounter: { enemyId: content.run.floors[floor - 1].boss, tier, foe: run.board, seed: 1, rare: null } };
    };
    for (const floor of [1, 2, 3]) {
      const t = content.run.tiers.boss;
      const run = at(floor, 'boss', content.run.map.stops + 1);
      const boss = content.enemies.find((e) => e.id === content.run.floors[floor - 1].boss)!;
      expect(encounterEnemy(run, content)!.healthPerPlayer).toBe(Math.floor((boss.healthPerPlayer * (t.healthPercent + t.healthPercentPerFloor * (floor - 1))) / 100));
      expect(encounterStrength(run, content)).toBe(t.strengthPercent + t.strengthPercentPerFloor * (floor - 1));
      expect(threatStrength(run, content)).toBe(t.threatPercent! + (t.threatPercentPerFloor ?? 0) * (floor - 1));
    }
    // An ordinary fight at the last stop with fights (stop 5) is as strong as its tier's steps make it.
    const t = content.run.tiers.normal;
    expect(encounterStrength(at(1, 'normal', 5), content)).toBe(t.strengthPercent + 4 * t.strengthPercentPerStop);
  });
});

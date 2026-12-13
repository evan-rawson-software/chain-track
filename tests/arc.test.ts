// The fight arc and shorter floors (2026-12-12, P05): the six stops of a floor. (The Lasting effects of P05 were
// retired by the spark timers of 2026-12-12: block lasts the whole fight and burn halves; tests/fight.test.ts has them.)

import { describe, expect, it } from 'vitest';
import { createRun, encounterEnemy, encounterStrength, generateMap, makeRng, threatStrength } from '../src/rules';
import type { Run, Tier } from '../src/rules';
import { content, floorProblems } from '../src/rules/content';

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
    // Then the mode's percents (the free mode's are tuned since 2026-12-13, so they are not 100).
    const mode = content.run.modes.free;
    const of = (percent: number, by: number) => Math.floor((percent * by) / 100);
    for (const floor of [1, 2, 3]) {
      const t = content.run.tiers.boss;
      const run = at(floor, 'boss', content.run.map.stops + 1);
      const boss = content.enemies.find((e) => e.id === content.run.floors[floor - 1].boss)!;
      expect(encounterEnemy(run, content)!.healthPerPlayer).toBe(Math.floor((boss.healthPerPlayer * of(t.healthPercent + t.healthPercentPerFloor * (floor - 1), mode.healthPercent)) / 100));
      expect(encounterStrength(run, content)).toBe(of(t.strengthPercent + t.strengthPercentPerFloor * (floor - 1), mode.strengthPercent));
      expect(threatStrength(run, content)).toBe(of(t.threatPercent! + (t.threatPercentPerFloor ?? 0) * (floor - 1), mode.strengthPercent));
    }
    // An ordinary fight at the last stop with fights (stop 5) is as strong as its tier's steps make it.
    const t = content.run.tiers.normal;
    expect(encounterStrength(at(1, 'normal', 5), content)).toBe(of(t.strengthPercent + 4 * t.strengthPercentPerStop, mode.strengthPercent));
  });
});

import { describe, expect, it } from 'vitest';
import type { Mode } from '../src/rules';
import { content } from '../src/rules/content';
import { playChecked } from './runcheck';

// The full set only: whole runs with the real content for three and four players, both modes, every class in
// every seat over the set, every rule checked after every action (tests/runcheck.ts). See tests/runs.full.test.ts.
const classIds = content.classes.map((c) => c.id);
const cases: { seed: number; players: number; mode: Mode; classes: string[] }[] = [
  [3, 'free'], [3, 'fixed'], [3, 'fixed'], [4, 'free'], [4, 'fixed'], [4, 'fixed'],
].map(([players, mode], i) => ({
  seed: 5600 + i * 7,
  players: players as number,
  mode: mode as Mode,
  classes: Array.from({ length: players as number }, (_, seat) => classIds[(i + seat) % classIds.length]),
}));

describe('whole runs with the real content, three and four players', () => {
  for (const { seed, players, mode, classes } of cases) {
    it(`seed ${seed}: ${players} players, ${mode}, ${classes.join(', ')}: plays to the end with every rule holding after every action`, async () => {
      const { result } = playChecked(content, { players, mode, classes }, seed);
      expect(result.ended, `seed ${seed} stopped on floor ${result.floor}, stop ${result.stop}, in ${result.run.phase}`).toBe(true);
      expect(['won', 'lost']).toContain(result.run.phase);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }, 60000);
  }

  it('put every class in every seat', () => {
    for (let seat = 0; seat < 3; seat++) expect(new Set(cases.map((c) => c.classes[seat]))).toEqual(new Set(classIds));
  });
});

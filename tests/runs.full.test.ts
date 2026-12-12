import { describe, expect, it } from 'vitest';
import type { Mode } from '../src/rules';
import { content } from '../src/rules/content';
import { playChecked } from './runcheck';

// The full set only (npm run test:full): whole runs with the real content, from the starting shop to a win or a
// loss, every rule checked after every action (tests/runcheck.ts). This file plays one and two players: every class
// alone in both modes, and two-player parties. tests/runs-party.full.test.ts plays three and four (slower, since
// the automated party weighs more adjustments), in a file of its own so the two can run side by side.
// A failure names the seed, the action and the rule, and the seed plays the same run again.
const classIds = content.classes.map((c) => c.id);
const modes: Mode[] = ['free', 'fixed'];
const cases = [
  ...modes.flatMap((mode, m) => classIds.map((cls, i) => ({ seed: 5000 + m * 100 + i * 7, players: 1, mode, classes: [cls] }))),
  ...modes.flatMap((mode, m) => [0, 1, 2].map((i) => ({ seed: 5300 + m * 100 + i * 7, players: 2, mode, classes: [classIds[(i + m) % 4], classIds[(i + m + 1 + i) % 4]] }))),
];

describe('whole runs with the real content, one and two players', () => {
  for (const { seed, players, mode, classes } of cases) {
    it(`seed ${seed}: ${players} player(s), ${mode}, ${classes.join(', ')}: plays to the end with every rule holding after every action`, async () => {
      const { result } = playChecked(content, { players, mode, classes }, seed);
      expect(result.ended, `seed ${seed} stopped on floor ${result.floor}, stop ${result.stop}, in ${result.run.phase}`).toBe(true);
      expect(['won', 'lost']).toContain(result.run.phase);
      // Let the test runner hear from this worker between runs.
      await new Promise((resolve) => setTimeout(resolve, 0));
    }, 60000);
  }

  it('cover every class alone in both modes', () => {
    for (const mode of modes) expect(new Set(cases.filter((c) => c.players === 1 && c.mode === mode).flatMap((c) => c.classes))).toEqual(new Set(classIds));
  });
});

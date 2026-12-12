import { describe, expect, it } from 'vitest';
import { content } from '../src/rules/content';
import { playChecked } from './runcheck';

// The fast set's whole-run check: one seed with the real content, through floor 1 only, every rule checked after
// every action. tests/runs.full.test.ts plays about 20 runs to the end.
describe('a run with the real content', () => {
  it('plays through floor 1 with every rule holding after every action, and replays the same from its actions', () => {
    const { result } = playChecked(content, { players: 2, mode: 'free', classes: ['stoker', 'keeper'], lastFloor: 1 }, 4242);
    // Floor 1 left behind, or the run over on it.
    expect(result.run.floor > 1 || result.ended).toBe(true);
    expect(result.fights.length).toBeGreaterThan(0);
  }, 30000);
});

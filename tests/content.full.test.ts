import { describe, expect, it } from 'vitest';
import { contentProblems } from '../src/rules/content';

// The full set only (npm run test:full): the content check with the full sweep of the enemies' boards, as the game
// itself asks for it. The fast set runs the quick sweep (tests/content.test.ts).
describe('content, checked in full', () => {
  it('has no problems, with every enemy laying out and changing its board for 10 seeds on the smallest board and 5 at the others', () => {
    expect(contentProblems('full')).toEqual([]);
  }, 60000);
});

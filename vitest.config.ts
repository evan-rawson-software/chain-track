import { defineConfig } from 'vitest/config';

// Two test sets (the owner's decision, 2026-12-12). `fast` runs after every change (npm test); `full` adds the
// slow ones, whole runs with the real content and the full content sweep, and runs with it before every push
// and in the deploy check (npm run test:full). A test file ending in .full.test.ts belongs to the full set.
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'fast', include: ['tests/*.test.ts'], exclude: ['tests/*.full.test.ts'] } },
      { test: { name: 'full', include: ['tests/*.full.test.ts'] } },
    ],
  },
});

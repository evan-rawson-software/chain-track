// Before the walk: clear the last walk's screenshots and make the plan with the rules (plan.ts), into out/plan.json.

import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { FullConfig } from '@playwright/test';

export default function setup(config: FullConfig): void {
  const here = dirname(config.configFile!);
  mkdirSync(join(here, 'out'), { recursive: true });
  // The last walk's screenshots go, so what is there is all from this one.
  for (const name of readdirSync(join(here, 'out'))) if (name.endsWith('.png')) rmSync(join(here, 'out', name));
  execFileSync('npx', ['vite-node', join(here, 'plan.ts'), join(here, 'out', 'plan.json')], { cwd: join(here, '..', '..'), stdio: 'inherit' });
}

// The browser walk (walk.e2e.ts) against the built game, served by `vite preview`.
//
// - E2E_PORT: the port to serve on (default 4182). The server must start fresh on it: an
//   existing server there is an error, not reused, so the walk never checks someone else's build.
// - E2E_CHANNEL: a browser installed on the machine to use instead of Playwright's own Chromium,
//   e.g. E2E_CHANNEL=chrome where Chrome is installed and Playwright's browsers are not.
//   Without it, Playwright's Chromium is used (in CI: `npx playwright install --with-deps chromium`).
// - E2E_NO_BUILD=1: serve dist/ as it is, when it was just built (as in CI, after `npm run build`).
// - E2E_BROWSER=webkit: walk in Playwright's WebKit (`npx playwright install webkit`), as Safari on an iPhone would.

import { defineConfig } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 4182);
const browserName = process.env.E2E_BROWSER === 'webkit' ? 'webkit' : 'chromium';
const channel = browserName === 'chromium' ? process.env.E2E_CHANNEL || undefined : undefined;
const build = process.env.E2E_NO_BUILD === '1' ? '' : 'npx vite build --logLevel warn && ';

export default defineConfig({
  testDir: '.',
  testMatch: '*.e2e.ts',
  globalSetup: './setup.ts',
  outputDir: 'out/results',
  // The machine is small and the walk is mostly waiting for fights to play: one browser at a time.
  workers: Number(process.env.E2E_WORKERS ?? 1),
  fullyParallel: true,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${port}/`,
    browserName,
    channel,
    launchOptions: { args: channel ? ['--no-sandbox'] : [] },
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 844 } } },
    { name: 'wide', use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: `${build}npx vite preview --host 127.0.0.1 --port ${port} --strictPort`,
    cwd: '../..',
    url: `http://127.0.0.1:${port}/`,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});

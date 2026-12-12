import { defineConfig, devices } from '@playwright/test';
import { API_URL, E2E, WEB_URL } from './env.ts';

const isCI = Boolean(process.env.CI);
/** `npm run screenshots -w e2e` regenerates the README screenshots instead of running the tests. */
const screenshots = Boolean(process.env.SCREENSHOTS);
const browserChannel = isCI ? undefined : 'msedge';

/**
 * End-to-end tests: a real browser, the production web build, the real API
 * and a real PostgreSQL database (reset at the start of every run).
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : 3,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: WEB_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Video needs an ffmpeg download; CI installs it, locally traces + screenshots are enough.
    video: isCI ? 'retain-on-failure' : 'off',
  },
  projects: screenshots
    ? [{ name: 'screenshots', testDir: './screenshots', use: { channel: browserChannel } }]
    : [
        {
          name: 'desktop',
          testIgnore: /mobile\.spec\.ts/,
          // Locally, use the Edge that ships with Windows (no browser download); CI installs Chromium.
          use: { ...devices['Desktop Chrome'], channel: browserChannel },
        },
        {
          name: 'mobile',
          testMatch: /mobile\.spec\.ts/,
          use: { ...devices['Pixel 7'], channel: browserChannel },
        },
      ],
  webServer: [
    {
      command: 'node scripts/start-api.ts',
      url: `${API_URL}/health`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `npm run build -w apps/web && npm run preview -w apps/web -- --port ${E2E.webPort} --strictPort`,
      cwd: '..',
      url: WEB_URL,
      env: { API_PROXY_TARGET: API_URL },
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});

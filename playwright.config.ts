import { defineConfig, devices } from '@playwright/test';

const PAGE = 'http://127.0.0.1:5402/tierce/';
const software = Boolean(process.env.CI);

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  timeout: software ? 120_000 : 45_000,
  expect: { timeout: software ? 30_000 : 10_000 },
  forbidOnly: software,
  retries: software ? 1 : 0,
  workers: 2,
  fullyParallel: true,
  reporter: software ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: PAGE,
    trace: 'retain-on-failure',
    // A server has no graphics card. WebGL is imitated there, and the page itself is put together
    // on the processor, as an ordinary browser does without a card.
    launchOptions: {
      args: software
        ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-compositing']
        : ['--enable-gpu', '--ignore-gpu-blocklist'],
    },
  },
  projects: [
    {
      name: 'desktop',
      testIgnore: /phone/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'phone',
      testMatch: /(phone|page)\.spec/,
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 },
    },
  ],
  webServer: {
    // The built site, under the same path as on GitHub Pages.
    command: 'npx vite preview --host 127.0.0.1 --port 5402 --strictPort',
    url: PAGE,
    reuseExistingServer: false,
  },
});

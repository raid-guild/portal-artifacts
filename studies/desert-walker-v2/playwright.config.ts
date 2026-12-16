import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  outputDir: 'test-results/artifacts',
  snapshotPathTemplate: '{testDir}/baselines/{arg}{ext}',
  updateSnapshots: 'none',
  workers: 1,
  timeout: 120_000,
  expect: {
    timeout: 12_000,
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.012,
      threshold: 0.18,
    },
  },
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
  ],
  use: {
    browserName: 'chromium',
    actionTimeout: 18_000,
    baseURL: 'http://127.0.0.1:4373',
    colorScheme: 'dark',
    reducedMotion: 'reduce',
    deviceScaleFactor: 1,
    viewport: { width: 1100, height: 750 },
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
        || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined),
      args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
    },
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'npm run dev -- --port 4373 --strictPort',
      url: 'http://127.0.0.1:4373',
    },
    {
      command: 'python3 -m http.server --bind 127.0.0.1 --directory ../../public/desert-walker 4374',
      url: 'http://127.0.0.1:4374',
    },
  ],
});

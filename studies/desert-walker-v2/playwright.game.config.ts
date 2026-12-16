import { defineConfig } from '@playwright/test';
import base from './playwright.config';

export default defineConfig({
  ...base, testDir: './game-tests', outputDir: 'test-results/game',
  reporter: [['list']], webServer: undefined,
  timeout: 210_000,
  use: { ...base.use, viewport: { width: 1152, height: 820 }, acceptDownloads: true },
});

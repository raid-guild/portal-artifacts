const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { chromium } = require('playwright');

require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText, filename);
const { LEVEL_ORDER } = require('../src/game/levels.ts');
const { EMPTY_SAVE } = require('../src/game/save.ts');
const saveKey = 'dune-relay-campaign-v5';
const url = new URL(process.env.DUNE_TEST_URL ?? 'http://127.0.0.1:3411/');
url.searchParams.delete('playtest');
const observatoryPrefix = LEVEL_ORDER.slice(0, 120);
assert.equal(observatoryPrefix.at(-1), 'openTheFallsRoute');
const waterfallAvailable = LEVEL_ORDER[120] === 'stillLip';

const readyThroughRaida = {
  ...EMPTY_SAVE,
  oasisTransition: 'ready',
  gatehouseReady: true, farmlandReady: true, townReady: true, castleReady: true,
  riverReady: true, collectionReady: true, balloonReady: true, raidaReady: true,
  demoEnding: 'done', farmlandEnding: 'done', townEnding: 'done', castleEnding: 'done',
  riverEnding: 'done', collectionEnding: 'done', balloonEnding: 'done', raidaEnding: 'done',
  companions: ['keeper', 'wayfinder', 'gatewright', 'fieldkeeper', 'towncrier', 'artificer'],
  activeCompanion: 'wayfinder', coins: 1400,
};

async function visibleFilm(page, stem, fallback) {
  const video = page.locator('.film-screen video');
  await page.waitForFunction(stem => document.querySelector('.film-screen video')?.getAttribute('src')?.includes(stem), stem);
  assert.equal(await video.getAttribute('playsinline'), '');
  await page.locator('.film-screen .film-caption').waitFor();
  assert((await page.locator('.film-screen .film-backdrop').getAttribute('src')).endsWith(fallback));
}

async function withSave(browser, save, run) {
  const context = await browser.newContext({ viewport: { width: 1180, height: 660 }, reducedMotion: 'reduce' });
  try {
    await context.addInitScript(({ key, initial }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(initial));
    }, { key: saveKey, initial: save });
    await context.route('**/cinematics/**', route => route.abort());
    const page = await context.newPage();
    await page.goto(url.href, { waitUntil: 'domcontentloaded' });
    await run(page);
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE ?? '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    await withSave(browser, {
      ...readyThroughRaida, completed: LEVEL_ORDER.slice(0, 100), region: 'raida',
      transition: { from: 'raida', to: 'skyPoint', stage: 'atlas' },
    }, async page => {
      await page.getByRole('button', { name: /Enter the cloud domain/ }).click();
      await page.getByRole('button', { name: /Travel to Sky Point Castle/ }).click();
      await visibleFilm(page, 'sky-point-arrival', 'sky-point-castle.webp');
      assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).transition.stage, saveKey), 'arrival');
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: /Enter Sky Point Castle/ }).click();
      await visibleFilm(page, 'sky-point-arrival', 'sky-point-castle.webp');
      await page.getByRole('button', { name: /Skip scene/ }).click();
      await page.getByRole('heading', { name: 'Sky Point Castle' }).waitFor();
      const result = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
      assert.equal(result.transition, null);
      assert.equal(result.skyPointReady, true);
      assert.equal(result.region, 'skyPoint');
      assert.equal(result.activeCompanion, 'wayfinder');
      assert.equal(result.coins, 1400);
    });
    await withSave(browser, {
      ...readyThroughRaida, completed: observatoryPrefix, region: 'observatory',
      skyPointReady: true, observatoryReady: true, skyPointEnding: 'done', observatoryEnding: 'film',
    }, async page => {
      await page.getByRole('button', { name: /Enter Mountain Observatory/ }).click();
      await visibleFilm(page, 'observatory-waterfall-descent', 'mountain-observatory.webp');
      await page.getByRole('button', { name: /Skip scene/ }).click();
      await page.getByRole('heading', { name: 'The Falls route is open' }).waitFor();
      await page.getByRole('button', { name: /See the descent|Travel to Waterfall Station/ }).click();
      if (waterfallAvailable) {
        const access = page.getByRole('dialog', { name: 'Dune Pass' });
        await access.getByRole('button', { name: 'Back to the kingdom map' }).click();
        await page.locator('.atlas-route').getByRole('button', { name: /waterfall station/i }).waitFor();
      } else {
        await page.getByLabel('WATERFALL STATION · The descent · Coming soon').waitFor();
        assert.equal(await page.getByRole('button', { name: /waterfall station/i }).count(), 0);
      }
      const result = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
      assert.equal(result.observatoryEnding, 'done');
      assert.equal(result.region, 'observatory');
      assert.equal(result.coins, 1400);
    });
    console.log('Relay campaign story recovery, missing media, existing companion, and Waterfall handoff passed.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

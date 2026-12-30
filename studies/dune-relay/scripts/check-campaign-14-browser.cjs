const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {chapterIds, oldIds, LEVELS, verify} = require('./check-campaign-14.cjs');
const {
  url, companion, initialCoins, inventory, deadline, mockAccount, button, atlas, board,
  enter, until, mapReady, tapStop, arrive, launch, solve, finale, reviewLesson, reset,
} = require('./check-campaign-12-browser.cjs');

const lessons = new Map([['twinBolts', 'andGate'], ['eitherWatch', 'orGate'], ['balanceLock', 'xorGate']]);
const previewViewport = {width: 800, height: 450};

async function checkAtlas(page) {
  await button(page, 'Kingdom Map').click();
  const destination = atlas(page).getByRole('button', {name: /Gates of Moloch/i});
  await destination.waitFor();
  await page.locator('.atlas-future').getByText(/Cross the Lava Pool approach and climb to Mount Moloch/i).waitFor();
  await page.locator('.atlas-path [data-route="gates-mount-moloch"]').waitFor({state: 'attached'});
  await atlas(page).getByRole('button', {name:/Mount Moloch/i}).waitFor();
  for (const name of [/Waterfall Station/i, /Gates of Moloch/i]) {
    const stop = atlas(page).getByRole('button', {name});
    assert(await stop.isVisible());
    assert.equal(await stop.evaluate(element => {
      const {width, height, x, y} = element.getBoundingClientRect();
      return width > 0 && height > 0 && x >= 0 && y >= 0 && x + width <= innerWidth + 1 && y + height <= innerHeight + 1;
    }), true, String(name) + ' is within the landscape viewport');
  }
}

async function campaign(browser, routes) {
  const context = await browser.newContext({viewport: {width: 1180, height: 660}, reducedMotion: 'reduce', serviceWorkers: 'block'});
  try {
    const account = await mockAccount(context, routes, {oldIds, chapterIds, region: 'observatory', legacy: true});
    const page = await context.newPage();
    page.setDefaultTimeout(deadline);
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));

    const deepLink = new URL(url);
    deepLink.search = '?playtest=1&chapter=14&companion=keeper';
    await page.goto(deepLink.href, {waitUntil: 'domcontentloaded'});
    await button(page, /Enter Mountain Observatory/).waitFor();
    assert.equal(await button(page, 'Chapter Select').count(), 0, 'production ignores playtest deep link');
    await enter(page);
    await arrive(page, account, 'waterfall', /Waterfall Station/i, {reload: true});

    let coins = initialCoins;
    for (const [index, levelId] of chapterIds.entries()) {
      if (index === 19) {
        await page.setViewportSize(previewViewport);
        await page.waitForFunction(() => {
          const canvas = document.querySelector('.frame[data-mode="map"] canvas');
          const box = canvas?.getBoundingClientRect();
          return box && Math.abs(box.width / box.height - canvas.width / canvas.height) < 0.02;
        });
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      }
      const route = routes.get(levelId).get(companion);
      await launch(page, levelId, lessons.get(levelId));
      const chapter = 13 + Math.floor(index / 10);
      const number = index % 10 + 1;
      await page.getByLabel(`Chapter ${chapter}, level ${number}`).waitFor();
      assert.equal(account.snapshot().campaign.coins, coins);
      await solve(page, levelId, route, 'campaign');
      await until(() => account.finishes.length > index || account.errors.length, levelId + ' finish missing');
      assert.deepEqual(account.errors, []);
      assert.deepEqual(account.finishes, chapterIds.slice(0, index + 1));
      const profile = account.snapshot();
      coins += route.reward;
      assert.equal(profile.campaign.coins, coins);
      assert.deepEqual(profile.campaign.completed, [...oldIds, ...chapterIds.slice(0, index + 1)]);
      assert.deepEqual(profile.inventory, inventory);
      assert.equal(profile.campaign.activeCompanion, companion);
      await page.locator('.result-card button.primary').click();
      console.log(`${index + 121}/140 ${levelId}: ${coins} coins`);
      if (index === 9) {
        await finale(page, account, true, 'waterfall-gates-route');
        await arrive(page, account, 'gatesOfMoloch', /Gates of Moloch/i);
      }
      if (index === 19) await finale(page, account, false, 'gates-lava-pool-passage');
    }

    await until(() => account.snapshot().campaign.gatesOfMolochEnding === 'done', 'Gates finale acknowledgement missing');
    const finished = account.snapshot();
    const writes = [...account.writes];
    for (const lesson of lessons.values()) await reviewLesson(page, lesson);
    await checkAtlas(page);
    await atlas(page).getByRole('button', {name: /Waterfall Station/i}).click();
    await tapStop(page, 'stillLip');
    await solve(page, 'stillLip', routes.get('stillLip').get(companion), 'replay');
    await button(page, 'Return to chapter').click();
    await mapReady(page);
    await button(page, 'Continue journey').click();
    await mapReady(page);
    assert.deepEqual(account.snapshot(), finished);
    assert.deepEqual(account.writes, writes, 'lesson library, atlas visits and replay do not write to the account');
    assert.equal(account.attempts.size, 20);
    await reset(page, account, finished);
    assert.deepEqual(account.errors, []);
    assert.deepEqual(pageErrors, []);
  } finally {
    await context.close();
  }
}

async function chapterSelect(browser, previewUrl) {
  const context = await browser.newContext({viewport: previewViewport, isMobile: true, hasTouch: true,
    reducedMotion: 'reduce', serviceWorkers: 'block'});
  try {
    const {SAVE_KEY} = require('../src/game/save.ts');
    const {CAMPAIGN_MAP_SCENES} = require('../src/game/chapters.ts');
    const {CHAPTER_PLAYTEST_KEY, GUEST_CAMPAIGN_KEY, PLAYTEST_KEY, campaignArchiveKey} = require('../src/game/playtest.ts');
    const ordinaryKeys = [SAVE_KEY, GUEST_CAMPAIGN_KEY, PLAYTEST_KEY, campaignArchiveKey('fixture-account')];
    const sentinel = Object.fromEntries(ordinaryKeys.map(key => [key, JSON.stringify({untouched: key})]));
    await context.addInitScript(values => {
      for (const [key, value] of Object.entries(values)) {
        if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
      }
    }, sentinel);
    const page = await context.newPage();
    page.setDefaultTimeout(deadline);
    const network = [], errors = [];
    page.on('request', req => {if (req.url().includes('/leaderboard-api/dune-relay/')) network.push(req.url());});
    page.on('pageerror', error => errors.push(error.message));
    previewUrl.search = '?playtest=1&chapter=11&companion=artificer';
    await page.goto(previewUrl.href, {waitUntil: 'domcontentloaded'});
    const firstLevels = ['wingedSignal', 'silentHoist', 'stillLip', 'twinBolts'];
    for (const [index, levelId] of firstLevels.entries()) {
      const chapter = 11 + index;
      assert.equal(new URL(page.url()).searchParams.get('chapter'), String(chapter));
      const guide = page.locator('.frame[data-overlay="relayGuide"]');
      await guide.getByRole('button', {name: /Explore the map/}).click();
      await mapReady(page);
      const {x, y} = CAMPAIGN_MAP_SCENES[LEVELS[levelId].chapter].guide.position;
      const guideCanvas = await page.locator('.game-canvas canvas').boundingBox();
      assert(guideCanvas);
      const scale = guideCanvas.width / 960;
      await page.touchscreen.tap(guideCanvas.x + x * scale, guideCanvas.y + guideCanvas.height + (y - 42 - 540) * scale);
      await guide.getByRole('button', {name: /Begin the chapter/}).waitFor();
      await launch(page, levelId, {wingedSignal: 'scarab', silentHoist: 'circuit', twinBolts: 'andGate'}[levelId]);
      await page.getByLabel(`Chapter ${chapter}, level 1`).waitFor();
      const opening = await board(page).boundingBox();
      assert(opening.width > 0 && opening.height > 0);
      const entry = await page.waitForFunction(({key, levelId}) => {
        const entry = JSON.parse(localStorage.getItem(key) ?? '{}').attempts?.at(-1);
        return entry?.levelId === levelId && entry;
      }, {key: CHAPTER_PLAYTEST_KEY, levelId}).then(handle => handle.jsonValue());
      assert.equal(entry.playMode, 'sandbox');
      assert.equal(entry.companionId, companion);
      assert.equal(entry.boosterCost, 0);
      if (index === firstLevels.length - 1) break;
      await page.goto(previewUrl.href, {waitUntil: 'domcontentloaded'});
      await button(page, /Explore the map/).click();
      await mapReady(page);
      await button(page, 'Chapter Select').click();
      const picker = page.getByRole('dialog', {name: 'Chapter Select'});
      await picker.waitFor();
      const chooseChapter = picker.getByRole('combobox', {name: /^Chapter/});
      assert.equal(await chooseChapter.locator('option').count(), 15);
      await chooseChapter.selectOption(String(chapter + 1));
      assert.equal(await picker.getByRole('combobox', {name: /^Replay level/}).locator('option').count(), 10);
      await Promise.all([page.waitForNavigation({waitUntil: 'domcontentloaded'}),
        picker.getByRole('link', {name: /Start chapter/}).click()]);
      previewUrl = new URL(page.url());
    }
    const stored = await page.evaluate(keys => Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)])), ordinaryKeys);
    assert.deepEqual(stored, sentinel);
    const entries = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).attempts, CHAPTER_PLAYTEST_KEY);
    assert.deepEqual(entries.map(entry => entry.levelId), firstLevels);
    assert.deepEqual(network, []);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function main() {
  const selectorUrl = process.env.DUNE_PLAYTEST_TEST_URL && new URL(process.env.DUNE_PLAYTEST_TEST_URL);
  if (selectorUrl) assert(['127.0.0.1','localhost','[::1]'].includes(selectorUrl.hostname), 'Use a loopback playtest preview.');
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args: ['--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']});
  try {
    if (process.env.DUNE_SELECTOR_ONLY !== '1') await campaign(browser, await verify());
    if (selectorUrl) await chapterSelect(browser, selectorUrl);
    else if (process.env.DUNE_SELECTOR_ONLY === '1') assert.fail('Set DUNE_PLAYTEST_TEST_URL for the selector preview.');
    else console.log('Playtest selector browser check needs DUNE_PLAYTEST_TEST_URL.');
  } finally {
    await browser.close();
  }
}

main().catch(error => {console.error(error); process.exitCode = 1;});

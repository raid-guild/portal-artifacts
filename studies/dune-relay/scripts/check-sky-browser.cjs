const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const routes = require('./fixtures/sky-winning-routes.json');
const levelIds = require('../../../services/leaderboards/src/dune-content.json').levels.slice(0, 100).map(level => level.id);

const url = process.env.DUNE_TEST_URL || 'http://127.0.0.1:3101/dune-relay/?playtest=1';
const path = '/tmp/dune-sky-browser';

async function point(page, x, y) {
  const box = await page.locator('canvas').boundingBox();
  assert(box, 'game canvas should be visible');
  const scale = box.width / 960;
  const top = 540 - box.height / scale;
  await page.mouse.click(box.x + x * scale, box.y + (y - top) * scale);
}

async function boardMove(page, from, to) {
  const before = Number(await page.locator('canvas').getAttribute('data-completed-turn'));
  await point(page, 330 + from.col * 50 + 25, 45 + from.row * 50 + 25);
  await point(page, 330 + to.col * 50 + 25, 45 + to.row * 50 + 25);
  await page.waitForFunction(previous => Number(document.querySelector('canvas')?.dataset.completedTurn) > previous, before, { timeout: 60000 });
}

async function previewChapter(page, chapter, mobile) {
  const balloon = chapter === 'balloon';
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: balloon ? /Preview Collection → Balloon Landing story/ : /Preview Balloon → Queen Raida story/ }).click();
  await page.getByText(balloon ? 'The reservoirs lifted the airship.' : 'The twin towers finally agree,').waitFor();
  await page.screenshot({ path: `${path}-${chapter}-${mobile ? 'mobile' : 'desktop'}-handoff.png` });
  await page.getByRole('button', { name: /Open the kingdom map/ }).click();
  await page.getByRole('button', { name: balloon ? /Visit the twin towers/ : /Enter the cloud domain/ }).click();
  await page.locator('.awning-wipe').waitFor({ state: 'detached', timeout: 30000 });
  await page.locator('canvas').waitFor({ timeout: 30000 });
  await page.screenshot({ path: `${path}-${chapter}-${mobile ? 'mobile' : 'desktop'}-story.png` });
  await point(page, 892, 365);
  await page.getByRole('heading', { name: balloon ? 'Signals in conflict' : 'One shared signal' }).waitFor({ timeout: 30000 });
  await page.screenshot({ path: `${path}-${chapter}-${mobile ? 'mobile' : 'desktop'}-guide.png` });
  await page.getByRole('button', { name: balloon ? /Check the first signal/ : /Enter the cloud domain/ }).click();
  await page.locator('.booster-shop').waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: /^Start level/ }).click();
  const lesson = page.getByRole('button', { name: 'Skip lesson', exact: true });
  await lesson.waitFor({ timeout: 30000 });
  await page.screenshot({ path: `${path}-${chapter}-${mobile ? 'mobile' : 'desktop'}-tutorial.png` });
  await lesson.click();
  await page.locator('canvas[data-play-ready="true"]').waitFor({ timeout: 60000 });
  assert.equal((await page.locator('.level-pill').innerText()).trim(), balloon ? '9.1' : '10.1');
  await page.screenshot({ path: `${path}-${chapter}-${mobile ? 'mobile' : 'desktop'}-board.png` });
  if (!balloon) {
    for (const move of routes.find(route => route.levelId === 'sharedSignal' && route.companionId === 'artificer').moves.slice(0, 3)) await boardMove(page, move.from, move.to);
    assert.equal(await page.locator('canvas').getAttribute('data-symbol-cycle'), '3', 'three moves should toggle the shared signal');
    await page.screenshot({ path: `${path}-${chapter}-${mobile ? 'mobile' : 'desktop'}-toggle.png` });
  }
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: balloon ? 'Preview Balloon Landing ending' : 'Preview Queen Raida ending' }).click();
  await page.getByRole('button', { name: /Skip scene/ }).waitFor({ timeout: 30000 });
  await page.screenshot({ path: `${path}-${chapter}-${mobile ? 'mobile' : 'desktop'}-film.png` });
  if (!balloon && !mobile) await page.getByRole('heading', { name: 'THE CLOUD ROUTE HOLDS' }).waitFor({ timeout: 25000 });
  else if (balloon && !mobile) await page.evaluate(() => {
    const video = document.querySelector('.film-screen video');
    document.querySelector('.film-skip').click();
    video.dispatchEvent(new Event('ended'));
  });
  else await page.getByRole('button', { name: /Skip scene/ }).click();
  await page.getByRole('heading', { name: balloon ? 'THE LANDING SIGNAL IS STEADY' : 'THE CLOUD ROUTE HOLDS' }).waitFor();
  await page.screenshot({ path: `${path}-${chapter}-${mobile ? 'mobile' : 'desktop'}-ending.png` });
  await page.getByRole('button', { name: balloon ? 'Stay at the towers' : 'Stay with Raida' }).click();
  if (!mobile) {
    await page.locator('canvas').waitFor();
    await page.screenshot({ path: `${path}-${chapter}-desktop-completed-stops.png` });
    const coins = await page.locator('.coin-pill').getAttribute('aria-label');
    await point(page, balloon ? 395 : 265, balloon ? 405 : 450);
    await page.getByRole('button', { name: /Watch cutscene/ }).waitFor({ timeout: 30000 });
    await page.getByRole('button', { name: /Watch cutscene/ }).click();
    await page.getByRole('button', { name: /Skip scene/ }).waitFor({ timeout: 30000 });
    await page.getByRole('button', { name: /Skip scene/ }).click();
    await page.getByRole('dialog', { name: 'Settings' }).waitFor({ timeout: 30000 });
    await page.getByRole('button', { name: 'Close settings' }).click();
    assert.equal(await page.locator('.coin-pill').getAttribute('aria-label'), coins, 'film replay must not award coins');
  }
  await page.getByRole('button', { name: 'Kingdom Map' }).click();
  if (balloon) {
    await page.getByText(/QUEEN RAIDA/).waitFor();
  } else {
    const skyPoint = page.locator('.atlas-route').getByRole('button', {name: /Sky Point Castle.*Follow the skyway/i});
    await skyPoint.waitFor();
    assert.equal(await skyPoint.isEnabled(), true);
    assert.equal(await page.locator('.atlas-future').innerText(), 'Follow the skyway to Sky Point Castle.');
  }
  await page.screenshot({ path: `${path}-${chapter}-${mobile ? 'mobile' : 'desktop'}-kingdom.png` });
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    for (const mobile of process.env.DUNE_SKY_DESKTOP_ONLY ? [false] : [false, true]) {
      for (const chapter of ['balloon', 'raida'].filter(chapter => !process.env.DUNE_SKY_CHAPTER || process.env.DUNE_SKY_CHAPTER === chapter)) {
        const context = await browser.newContext({ viewport: mobile ? { width: 667, height: 375 } : { width: 1180, height: 660 }, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce' });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.getByRole('button', { name: /Enter the oasis/ }).click();
        await previewChapter(page, chapter, mobile);
        assert.deepEqual(errors, [], `${chapter} ${mobile ? 'mobile' : 'desktop'} should have no browser errors`);
        await context.close();
        console.log(`${chapter} ${mobile ? 'mobile' : 'desktop'} passed`);
      }
    }
    const context = await browser.newContext({ viewport: { width: 1180, height: 660 }, reducedMotion: 'reduce' });
    const pendingFilm = { version: 5, completed: levelIds, coins: 1400, region: 'raida', companions: ['keeper', 'wayfinder', 'gatewright', 'fieldkeeper', 'towncrier', 'artificer'], activeCompanion: 'artificer', oasisTransition: 'ready', transition: null, gatehouseReady: true, farmlandReady: true, townReady: true, castleReady: true, riverReady: true, collectionReady: true, balloonReady: true, raidaReady: true, demoEnding: 'done', farmlandEnding: 'done', townEnding: 'done', castleEnding: 'done', riverEnding: 'done', collectionEnding: 'done', balloonEnding: 'done', raidaEnding: 'film' };
    await context.addInitScript(save => localStorage.setItem('dune-relay-campaign-v5', JSON.stringify(save)), pendingFilm);
    const page = await context.newPage();
    await page.goto(url.replace('?playtest=1', ''), { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Enter the cloud domain/ }).click();
    await page.getByRole('button', { name: /Skip scene/ }).waitFor({ timeout: 30000 });
    await page.screenshot({ path: `${path}-raida-reloaded-film.png` });
    await page.getByRole('button', { name: /Skip scene/ }).click();
    await page.getByRole('heading', { name: 'THE CLOUD ROUTE HOLDS' }).waitFor();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('dune-relay-campaign-v5')).raidaEnding), 'thanks');
    await context.close();
    console.log('Pending finale reload passed');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

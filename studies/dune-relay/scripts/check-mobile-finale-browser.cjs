const assert = require('node:assert/strict');
const {setTimeout: delay} = require('node:timers/promises');
const {chromium} = require('playwright');
const {verify} = require('./check-campaign-12.cjs');
const {LEVEL_ORDER} = require('../src/game/levels.ts');
const {url, companion, initialCoins, mockAccount, button, atlas, enter, until, tapStop, launch, solve} =
  require('./check-campaign-12-browser.cjs');

const firstChapter = LEVEL_ORDER.slice(100, 110);
const chapters = [
  ['raida', 'skyPoint', /Sky Point Castle/i],
  ['skyPoint', 'observatory', /Mountain Observatory/i],
  ['observatory', 'waterfall', /Waterfall Station/i],
  ['waterfall', 'gatesOfMoloch', /Gates of Moloch/i],
];
const diagnostics = (page, event) => page.evaluate(name => {
  return JSON.parse(localStorage.getItem('dune-relay-diagnostics-v1') ?? '[]')
    .filter(entry => entry.event === name).map(entry => entry.details);
}, event);

async function open(browser, routes, fixture, test, options = {}) {
  const context = await browser.newContext({
    viewport: options.viewport ?? {width: 844, height: 390}, isMobile: true, hasTouch: true,
    reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  try {
    await context.addInitScript(({rejectFirst}) => {
      window.audioProbe = {oscillators: 0, contexts: []};
      const Native = window.AudioContext;
      window.AudioContext = class extends Native {
        constructor() {
          super();
          this.probe = {context: this, count: 0};
          window.audioProbe.contexts.push(this.probe);
        }
        createOscillator() {
          const node = super.createOscillator();
          const start = node.start.bind(node);
          node.start = (...args) => { window.audioProbe.oscillators++; return start(...args); };
          return node;
        }
        createGain() {
          const gain = super.createGain();
          if (++this.probe.count === 3) {
            const meter = this.createAnalyser();
            gain.connect(meter);
            this.probe.music = {gain, meter};
          }
          return gain;
        }
      };
      if (rejectFirst) {
        let rejected = false;
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function() {
          if (!rejected && this.src.includes('sky-point-mountain-signal')) {
            rejected = true;
            return Promise.reject(new DOMException('Fixture autoplay rejection','NotAllowedError'));
          }
          return play.call(this);
        };
      }
    }, options);
    const account = await mockAccount(context, routes, fixture);
    if (options.route) await options.route(context);
    const page = await context.newPage();
    page.setDefaultTimeout(25_000);
    const errors = [];
    const arrivalRequests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
      if (/\/cinematics\/[^/]*arrival\.mp4/.test(request.url())) arrivalRequests.push(request.url());
    });
    await page.goto(url.href, {waitUntil:'domcontentloaded'});
    await page.locator('.cloud-pill[aria-label^="Campaign routing test"]').waitFor();
    await enter(page);
    try {
      await test(page, account);
    } catch (error) {
      console.error('Fixture API:', account.errors, account.writes, 'Page errors:', errors);
      console.error('Scene:', await page.locator('.frame').getAttribute('data-overlay'),
        'Canvas:', await page.locator('canvas').evaluateAll(elements => elements.map(element => ({phase:element.dataset.introPhase,ready:element.dataset.playReady,rect:element.getBoundingClientRect().toJSON()}))),
        'Diagnostics:', await page.evaluate(() => JSON.parse(localStorage.getItem('dune-relay-diagnostics-v1') ?? '[]').slice(-14)));
      throw error;
    }
    assert.deepEqual(arrivalRequests, [], 'No generated arrival was requested');
    assert.deepEqual(account.errors, []);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function audio(page, volume) {
  await page.waitForFunction(volume => {
    if (window.audioProbe.oscillators === 0) return false;
    return window.audioProbe.contexts.some(({context, music}) => {
      if (!music || context.state !== 'running' || Math.abs(music.gain.gain.value - volume) > .008) return false;
      const wave = new Float32Array(music.meter.fftSize);
      music.meter.getFloatTimeDomainData(wave);
      return wave.some(sample => Math.abs(sample) > .0001);
    });
  }, volume);
}

async function guide(page, account, region, expectedStages) {
  await button(page,/Begin the chapter/).waitFor();
  await until(() => account.snapshot().campaign[region+'Ready'], 'Arrival ready was not persisted');
  assert.equal(account.snapshot().campaign.region, region);
  assert.equal(account.snapshot().campaign.activeCompanion, companion);
  assert.equal(account.snapshot().campaign.transition, null);
  assert.deepEqual([...account.checkpoints.values()].filter(save => save.transition?.to === region).map(save => save.transition.stage), expectedStages);
}

async function autoplayAndStay(browser, routes, rejectFirst = false) {
  await open(browser, routes, {oldIds:LEVEL_ORDER.slice(0,110),chapterIds:[],region:'skyPoint',
    campaign:{skyPointEnding:'film'}}, async (page, account) => {
    const video = page.locator('video[src$="/sky-point-mountain-signal.mp4"]');
    await video.waitFor();
    if (rejectFirst) await button(page,/Play scene/).click();
    await page.waitForFunction(() => document.querySelector('video')?.currentTime > .15);
    assert.equal((await diagnostics(page,'film-play-failed')).length, rejectFirst ? 1 : 0);
    assert.equal(await button(page,/Play scene/).count(),0);
    await button(page,/Skip scene/).click();
    await button(page,'Stay here').click();
    await until(() => account.snapshot().campaign.skyPointEnding === 'done','Stay here did not acknowledge the finale');
    assert.equal(account.snapshot().campaign.transition,null);
    assert.equal(account.snapshot().campaign.region,'skyPoint');
    assert.equal(account.snapshot().campaign.observatoryReady,false);
    assert.equal(account.snapshot().campaign.coins,initialCoins);
  }, {rejectFirst});
  console.log(rejectFirst ? 'On mobile reload, explicit Play starts video after rejected autoplay.' : 'On mobile reload the muted, inline film autoplays. Skip and Stay here preserve the route and wallet.');
}

async function olderFinale(browser, routes) {
  await open(browser, routes, {oldIds:LEVEL_ORDER.slice(0,100),chapterIds:[],region:'raida',
    campaign:{raidaEnding:'film'}}, async (page, account) => {
    await page.locator('video[src$="/raida-skyway-opens.mp4"]').waitFor();
    await button(page,/Skip scene/).click();
    await button(page,/Stay with Raida/).click();
    await until(() => account.snapshot().campaign.raidaEnding === 'done','Raida ending was not acknowledged');
    assert.equal(account.snapshot().campaign.transition,null);
    assert.equal(account.snapshot().campaign.coins,initialCoins);
  });
  console.log('The Chapter 10 finale still uses its original film and Stay dialogue.');
}

async function signOutDuringTravel(browser, routes) {
  let holdAccess = false;
  let authorizationPending = false;
  let release = false;
  await open(browser, routes, {oldIds:LEVEL_ORDER.slice(0,100),chapterIds:[],region:'raida'},
    async (page, account) => {
      await button(page,'Kingdom Map').click();
      holdAccess = true;
      await atlas(page).getByRole('button',{name:/Sky Point Castle/i}).click();
      await until(() => authorizationPending,'Travel authorization did not reach the fixture');
      await page.locator('.atlas-close').click();
      await button(page,'Settings').click();
      await button(page,'Sign out of Portal').click();
      await page.locator('.frame[data-overlay="start"]').waitFor();
      const response = page.waitForResponse(response => response.url().includes('/entitlements'));
      release = true;
      await response;
      assert.equal(await page.locator('.frame').getAttribute('data-overlay'),'start');
      assert.deepEqual(account.writes,[]);
      assert.equal(account.snapshot().campaign.transition,null);
      assert.equal(account.snapshot().campaign.skyPointReady,false);
    }, {route: async context => {
      await context.route('**/entitlements*',async route => {
        if (holdAccess) {
          authorizationPending = true;
          for (let i = 0; !release && i < 250; i++) await delay(25);
        }
        await route.fallback();
      });
      await context.route('**/logout',route => route.fulfill({json:{ok:true}}));
    }});
  console.log('Signing out during travel authorization cannot publish the obsolete handoff.');
}

async function replayFinale(browser, routes) {
  await open(browser, routes, {oldIds:LEVEL_ORDER.slice(0,110),chapterIds:[],region:'skyPoint'},
    async (page, account) => {
      const before = account.snapshot();
      await tapStop(page,'restoreTheRelay');
      await button(page,'Watch cutscene').click();
      await page.locator('video[src$="/sky-point-mountain-signal.mp4"]').waitFor();
      await button(page,/Skip scene/).click();
      await page.locator('.frame[data-overlay="none"][data-mode="map"]').waitFor();
      assert.equal(await page.locator('.frame[data-overlay="relayThanks"]').count(),0);
      assert.deepEqual(account.snapshot(),before);
      assert.deepEqual(account.writes,[]);
    }, {viewport:{width:960,height:540}});
  console.log('Replaying the released Chapter 11 finale returns to its map without campaign writes.');
}

async function onwardFinales(browser, routes) {
  const cases = [
    ['observatory','waterfall',120,'observatory-waterfall-descent',/Travel to Waterfall Station/],
    ['waterfall','gatesOfMoloch',130,'waterfall-gates-route',/Follow the road to the gates/],
  ];
  for (const [from, region, count, stem, onward] of cases) {
    await open(browser, routes, {oldIds:LEVEL_ORDER.slice(0,count),chapterIds:[],region:from,
      campaign:{[from+'Ending']:'film'}}, async (page, account) => {
      await page.locator(`video[src$="/${stem}.mp4"]`).waitFor();
      await button(page,/Skip scene/).click();
      await button(page,onward).click();
      await button(page,/Open the kingdom map/).click();
      await page.locator('.atlas-action').click();
      await guide(page,account,region,['handoff','atlas','arrival']);
      assert.equal(account.snapshot().campaign.completed.length,count);
      assert.equal(account.snapshot().campaign.coins,initialCoins);
    });
  }
  console.log('The supplied Chapter 12 and 13 closing films lead through one atlas to the next live map.');
}

async function main() {
  const routes = await verify();
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args:['--no-sandbox','--disable-dev-shm-usage','--disable-webgl','--autoplay-policy=user-gesture-required']});
  try {
    if (process.argv.includes("--autoplay-only")) {
      await autoplayAndStay(browser, routes);
      await autoplayAndStay(browser, routes, true);
      await olderFinale(browser, routes);
      return;
    }
    if (process.argv.includes("--onward-only")) {
      await onwardFinales(browser, routes);
      return;
    }
    if (process.argv.includes("--replay-only")) {
      await replayFinale(browser, routes);
      return;
    }
    if (process.argv.includes("--account-only")) {
      await signOutDuringTravel(browser, routes);
      return;
    }
    if (!process.argv.includes("--checkpoints-only")) {
      await autoplayAndStay(browser, routes);
      await open(browser, routes, {oldIds:LEVEL_ORDER.slice(0,100),chapterIds:firstChapter,region:'raida'}, async (page, account) => {
        await audio(page, .12);
        await button(page,'Kingdom Map').click();
        await atlas(page).getByRole('button',{name:chapters[0][2]}).click();
        await button(page,/Travel to Sky Point Castle/).click();
        await guide(page,account,'skyPoint',['handoff','atlas','arrival']);
        await page.evaluate(async () => {
          if (document.fullscreenElement) await document.exitFullscreen();
        });
        await page.setViewportSize({width:390,height:844});
        const guideRect = await button(page,/Begin the chapter/).boundingBox();
        assert(guideRect && guideRect.x >= 0 && guideRect.x + guideRect.width <= 390 && guideRect.y + guideRect.height <= 844, 'The guide action stays within the portrait viewport');
        await page.setViewportSize({width:844,height:390});
        assert.equal(account.snapshot().campaign.completed.length,100);
        await launch(page,'wingedSignal','scarab');
        await page.getByLabel('Chapter 11, level 1').waitFor();
        await audio(page, .12);
      });
      console.log('Returning 100-win campaign: one atlas, live guide, Scarab tutorial, actual audio output.');

      let pendingThanks = false;
      let releaseThanks = false;
      await open(browser, routes, {oldIds:LEVEL_ORDER.slice(0,109),chapterIds:['restoreTheRelay','silentHoist'],region:'skyPoint',
        campaign:{skyPointEnding:'locked'}}, async (page, account) => {
        await launch(page,'restoreTheRelay',null);
        await solve(page,'restoreTheRelay',routes.get('restoreTheRelay').get(companion),'campaign');
        await page.locator('.result-card button.primary').click();
        const video = page.locator('video[src$="/sky-point-mountain-signal.mp4"]');
        await video.waitFor();
        assert.deepEqual(await video.evaluate(element => [element.muted, element.defaultMuted, element.playsInline]), [true,true,true]);
        await audio(page,.042);
        await button(page,/Play scene/).click();
        await page.waitForFunction(() => JSON.parse(localStorage.getItem('dune-relay-diagnostics-v1') ?? '[]')
          .some(entry => entry.event === 'film-frame-presented'));
        await page.evaluate(() => {
          window.fixtureHidden = true;
          Object.defineProperty(document, 'hidden', {configurable: true, get: () => window.fixtureHidden});
          document.dispatchEvent(new Event('visibilitychange'));
        });
        assert.equal(await video.evaluate(element => element.paused), true);
        const hiddenTime = await video.evaluate(element => element.currentTime);
        await delay(250);
        assert.equal(await video.evaluate(element => element.currentTime), hiddenTime);
        await page.evaluate(() => {
          window.fixtureHidden = false;
          document.dispatchEvent(new Event('visibilitychange'));
          delete document.hidden;
        });
        await audio(page,.042);
        await button(page,/Follow the mountain signal/).waitFor();
        const ended = await diagnostics(page,'film-ended');
        assert.equal(ended.length,1);
        assert.match(ended[0].source,/sky-point-mountain-signal\.mp4$/);
        assert(Math.abs(ended[0].mediaTime - 10.04) <= .08, `Native finale ended at ${ended[0].mediaTime}s`);
        console.log('Native 11.10 media ended at', ended[0].mediaTime, 'seconds.');
        assert.equal((await diagnostics(page,'film-skipped')).length,0);
        await until(() => pendingThanks, 'The film acknowledgement did not queue');
        const onward = button(page,/Follow the mountain signal/);
        await onward.click();
        assert.equal(await button(page,/Checking travel access/).isDisabled(), true);
        assert.equal(await page.getByRole('dialog',{name:'Kingdom Map'}).count(), 0);
        assert.equal(await button(page,'Stay here').isDisabled(), true);
        releaseThanks = true;
        await button(page,/Open the kingdom map/).dblclick();
        await page.locator('.atlas-action').click();
        await guide(page,account,'observatory',['handoff','atlas','arrival']);
        assert.equal(account.finishes.length,1);
        assert.equal(account.snapshot().campaign.completed.length,110);
        await audio(page,.12);
        await launch(page,'silentHoist','circuit');
        await page.getByLabel('Chapter 12, level 1').waitFor();
      }, {rejectFirst: true, route: context => context.route('**/campaign/checkpoint', async route => {
        const campaign = route.request().postDataJSON().campaign;
        if (campaign?.skyPointEnding === 'thanks') {
          pendingThanks = true;
          for (let i = 0; !releaseThanks && i < 150; i++) await delay(25);
        }
        await route.fallback();
      })});
      console.log('Actual 11.10 win: rejected autoplay, real first frame and natural ended, ducked score, one handoff and 12.1.');

      await open(browser, routes, {oldIds:LEVEL_ORDER.slice(0,110),chapterIds:[],region:'skyPoint',
        campaign:{skyPointEnding:'film'}}, async (page, account) => {
        const video = page.locator('video[src$="/sky-point-mountain-signal.mp4"]');
        await video.waitFor();
        await page.waitForFunction(() => document.querySelector('video')?.currentTime > .15);
        assert.equal((await diagnostics(page,'film-play-failed')).length,0);
        await audio(page,.042);
        await button(page,/Follow the mountain signal/).waitFor();
        const ended = await diagnostics(page,'film-ended');
        assert.equal(ended.length,1);
        assert(Math.abs(ended[0].mediaTime - 10.04) <= .08);
        assert.equal((await diagnostics(page,'film-skipped')).length,0);
        await button(page,/Follow the mountain signal/).click();
        await button(page,/Open the kingdom map/).click();
        await page.getByRole('dialog',{name:'Kingdom Map'}).waitFor();
        await page.locator('.atlas-action').click();
        await guide(page,account,'observatory',['handoff','atlas','arrival']);
        await audio(page,.12);
        await button(page,'Explore the map').click();
        await button(page,'Settings').click();
        const soundtrack = page.getByLabel('Soundtrack');
        assert.equal(await soundtrack.inputValue(),'auto');
        assert.equal(await soundtrack.locator('option[value="observatory"]').isDisabled(),false);
        assert.equal(account.snapshot().campaign.coins,initialCoins);
        assert.deepEqual(account.finishes,[]);
        console.log('Returning mobile finale autoplayed and ended natively at', ended[0].mediaTime,
          'seconds, through one atlas into the Chapter 12 map with live automatic music.');
      });
    }

    for (const [from, region, name] of chapters) {
      const oldIds = LEVEL_ORDER.slice(0, (chapters.findIndex(chapter => chapter[0] === from) + 10) * 10);
      for (const stage of ['handoff', 'atlas', 'arrival']) {
        await open(browser, routes, {oldIds,chapterIds:[],region:from,campaign:{transition:{from,to:region,stage}}},
          async (page, account) => {
            if (stage === 'handoff') await button(page,/Open the kingdom map/).click();
            if (stage !== 'arrival') await page.locator('.atlas-action').click();
            await guide(page,account,region,stage === 'handoff' ? ['atlas','arrival'] : stage === 'atlas' ? ['arrival'] : []);
            assert.equal(account.snapshot().campaign.coins,initialCoins);
            await page.reload({waitUntil:'domcontentloaded'});
            await enter(page);
            await page.getByRole('heading',{name}).waitFor();
          });
      }
    }
    console.log('All four handoff, atlas, arrival, and ready recovery paths preserve coins and companion.');

    await open(browser, routes, {oldIds:LEVEL_ORDER.slice(0,140),chapterIds:[],region:'gatesOfMoloch',
      campaign:{gatesOfMolochEnding:'film'}}, async (page, account) => {
      const play = button(page,/Play scene/);
      await play.waitFor();
      assert.equal(account.snapshot().campaign.gatesOfMolochEnding,'film');
      await play.tap();
      await play.waitFor();
      assert.equal(account.snapshot().campaign.gatesOfMolochEnding,'film');
      assert((await diagnostics(page,'film-media-error')).some(entry => entry.film === 'gatesOfMoloch'));
      await button(page,/Skip scene/).tap();
      await button(page,/Follow the passage to Mount Moloch/).click();
      await button(page,/Open the kingdom map/).click();
      await page.getByRole('region',{name:'Route status'}).filter({hasText:/Cross the Lava Pool approach/i}).waitFor();
      await atlas(page).getByRole('button',{name:/Mount Moloch/i}).waitFor();
      assert.equal(await atlas(page).getByRole('button',{name:/Lava Pool/i}).count(),0);
      await until(() => account.snapshot().campaign.gatesOfMolochEnding === 'done','Lava route acknowledgement missing');
      assert.equal(account.snapshot().campaign.coins,initialCoins);
    }, {route: context => context.route('**/gates-lava-pool-passage.mp4',route => route.abort())});
    console.log('Failed media stays on the film until explicit Skip. Lava Pool is a waypoint and Mount Moloch is the next destination.');
  } finally {
    await browser.close();
  }
}

main().catch(error => {console.error(error);process.exitCode=1;});

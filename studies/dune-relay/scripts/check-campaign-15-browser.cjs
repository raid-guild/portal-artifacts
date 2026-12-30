const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {ids, oldIds, buildBrowserRoutes} = require('./check-campaign-15.cjs');
const {url, companion, initialCoins, inventory, deadline, mockAccount, button, atlas, board,
  enter, until, arrive, launch, solve, tapStop, archive} = require('./check-campaign-12-browser.cjs');

async function campaign(browser, routes) {
  const context = await browser.newContext({viewport:{width:1180,height:660},reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const account = await mockAccount(context, routes, {oldIds, chapterIds:ids, region:'gatesOfMoloch'});
    const before = account.snapshot();
    assert.equal(before.campaign.mountMolochReady, false);
    assert.equal(before.campaign.gatesOfMolochEnding, 'done');
    const page = await context.newPage();
    page.setDefaultTimeout(deadline);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const deepLink = new URL(url);
    deepLink.search = '?playtest=1&chapter=15';
    await page.goto(deepLink.href, {waitUntil:'domcontentloaded'});
    await enter(page);
    assert.equal(await button(page,'Chapter Select').count(), 0);
    await arrive(page, account, 'mountMoloch', /Mount Moloch/i, {reload:true});


    let coins = initialCoins;
    for (const [index,id] of ids.entries()) {
      const route = routes.get(id).get(companion);
      try { await launch(page,id,{frozenDescent:'markOfMoloch',eyeOfMountain:'markDeduction'}[id]); }
      catch (error) {
        console.error('Board launch', id, errors, account.errors, await page.locator('.frame').getAttribute('data-overlay'),
          (await page.locator('body').innerText()).slice(0,2000));
        if (process.env.DUNE_MOUNT_SCREENSHOTS) await page.screenshot({path:process.env.DUNE_MOUNT_SCREENSHOTS+'/failed-launch.png'});
        throw error;
      }
      await page.getByLabel(`Chapter 15, level ${index+1}`).waitFor();
      if (index === 0) {
        await board(page).waitFor();
        await button(page,'Settings').click();
        const soundtrack = page.getByRole('combobox',{name:'Soundtrack'});
        assert.equal(await soundtrack.inputValue(),'auto');
        const mountTrack = soundtrack.locator('option[value="mountMoloch"]');
        assert.equal(await mountTrack.innerText(),'The Mountain Answers');
        assert.equal(await mountTrack.isEnabled(),true);
        await button(page,'Close settings').click();
      }
      await solve(page,id,route,'campaign');
      const record=await archive(page,id,'won','campaign');
      assert.equal(record.rulesVersion,'moloch-3',id);
      for (const [index,stats] of route.mark.entries()) {
        for(const [key,count] of Object.entries(stats)) assert.equal(record.moves[index][key],count,id+' '+key);
      }
      for (const key of ['marksSpawned','marksMatched','marksPowerCleared','markPointsLost']) {
        const reported=route.mark.filter(move=>Object.hasOwn(move,key));
        if(reported.length) assert.equal(record.totals[key],reported.reduce((sum,move)=>sum+move[key],0),id+' '+key);
      }
      await until(() => account.finishes.length > index || account.errors.length, `${id} finish missing`);
      assert.deepEqual(account.errors,[]);
      assert.deepEqual(account.finishes,ids.slice(0,index+1));
      coins += route.reward;
      const profile = account.snapshot();
      assert.deepEqual(profile.campaign.completed,[...oldIds,...ids.slice(0,index+1)]);
      assert.equal(profile.campaign.coins,coins);
      assert.deepEqual(profile.inventory,inventory);
      assert.equal(profile.campaign.activeCompanion,companion);
      await page.locator('.result-card button.primary').click();
      console.log(`${index+141}/150 ${id}, ${coins} coins`);
    }
    const ending = page.locator('.film-screen');
    await ending.locator('.film-caption').waitFor();
    await page.waitForFunction(() => document.querySelector('.film-screen video')?.currentTime > 0.25);
    assert.deepEqual(account.snapshot().campaign.completed,[...oldIds,...ids]);
    await page.reload({waitUntil:'domcontentloaded'});
    await enter(page);
    const seen = await page.evaluate(() => JSON.parse(localStorage.getItem("dune-relay-tutorials-v1:account:42012:run:1") ?? "{}").seen);
    assert(seen?.includes("markOfMoloch") && seen?.includes("markDeduction"), "both real account lessons survive reload");
    console.log("Both Mark intro lessons persisted in the normal campaign after reload.");
    await ending.getByRole('button',{name:/^(Skip scene|Continue)/}).click();
    const thanks = page.locator('.frame[data-overlay="relayThanks"]');
    await thanks.waitFor();
    await thanks.getByText('Queen Raida',{exact:true}).waitFor();
    await thanks.getByText('The Restorer',{exact:true}).waitFor();
    await button(page,'Continue to credits →').click();
    await page.getByRole('dialog',{name:'Dune Relay credits'}).waitFor();
    await until(() => account.snapshot().campaign.mountMolochEnding === 'thanks','Ending checkpoint did not sync before reload');
    await page.reload({waitUntil:'domcontentloaded'});
    await enter(page);
    await button(page,'Continue to credits →').click();
    await button(page,/View restored kingdom/).click();
    await until(() => account.snapshot().campaign.mountMolochEnding === 'done','Missing chapter ending acknowledgement');
    const finished = account.snapshot();
    assert.equal(finished.campaign.coins,coins);
    assert.equal(account.attempts.size,10);
    assert.equal(account.finishes.filter(id => id === 'molochsHeart').length,1);
    await atlas(page).getByRole('button',{name:/Mount Moloch/i}).waitFor();
    const routeStatus = page.getByRole('region',{name:'Route status'});
    await routeStatus.filter({hasText:/water has returned/i}).waitFor();
    assert.deepEqual(account.snapshot(),finished);
    const afterEndingWrites = [...account.writes];
    await button(page,'Return to the path').click();
    await tapStop(page,'molochsHeart');
    await button(page,'Watch cutscene').click();
    await ending.getByRole('button',{name:/^Skip scene/}).click();
    await button(page,'Continue to credits →').click();
    await button(page,/View restored kingdom/).click();
    await routeStatus.filter({hasText:/water has returned/i}).waitFor({timeout:20_000});
    assert.deepEqual(account.snapshot(),finished);
    assert.deepEqual(account.writes,afterEndingWrites);
    assert.deepEqual(account.errors,[]);
    assert.deepEqual(errors,[]);
  } finally {await context.close();}
}

async function selector(browser, preview, route) {
  const context = await browser.newContext({viewport:{width:800,height:450},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(deadline);
    const {SAVE_KEY} = require('../src/game/save.ts');
    const {CHAPTER_PLAYTEST_KEY,GUEST_CAMPAIGN_KEY,PLAYTEST_KEY,campaignArchiveKey} = require('../src/game/playtest.ts');
    const sentinels = [SAVE_KEY,GUEST_CAMPAIGN_KEY,PLAYTEST_KEY,campaignArchiveKey('fixture-account')];
    await context.addInitScript(keys => {for (const key of keys) localStorage.setItem(key,'{}');},sentinels);
    const requests = [], errors = [];
    page.on('request', req => {if (req.url().includes('/leaderboard-api/dune-relay/')) requests.push(req.url());});
    page.on('pageerror', err => errors.push(err.message));
    preview.search = `?playtest=1&chapter=15&companion=${companion}`;
    await page.goto(preview.href,{waitUntil:'domcontentloaded'});
    await button(page,/Explore the map/).click();
    await button(page,'Chapter Select').click();
    const picker = page.getByRole('dialog',{name:'Chapter Select'});
    const chapter = picker.getByRole('combobox',{name:/^Chapter/});
    assert.deepEqual(await chapter.locator('option').evaluateAll(options => options.map(option => option.value)),
      Array.from({length:15},(_,index) => String(index+1)));
    await chapter.selectOption('15');
    const level = picker.getByRole('combobox',{name:/^Replay level/});
    assert.deepEqual(await level.locator('option').evaluateAll(options => options.map(option => option.value)),ids);
    await level.selectOption('molochsHeart');
    await picker.getByRole('button',{name:/^Replay level/}).click();
    const shop = page.locator('.booster-shop');
    const start = shop.getByRole('button',{name:/^Start level/});
    const briefing = page.locator('.frame[data-overlay="replayBriefing"] .dialog-card button.primary');
    await briefing.or(start).first().waitFor();
    if (await briefing.isVisible()) await briefing.click();
    await start.click();
    const contextual = page.locator('.tutorial-card[data-tutorial="markCurse"]');
    await contextual.or(board(page)).first().waitFor();
    if (await contextual.isVisible()) await contextual.getByRole('button',{name:'Skip lesson'}).click();
    await board(page).waitFor();
    await page.locator('canvas[data-mount-stage="shell"][data-mount-chamber-exposed="0"]').waitFor();
    const captured = new Set();
    const capture = async phase => {
      if (!process.env.DUNE_MOUNT_SCREENSHOTS || captured.has(phase)) return;
      captured.add(phase);
      await page.screenshot({path:process.env.DUNE_MOUNT_SCREENSHOTS+'/heart-'+phase+'-800x450.png'});
    };
    await capture('shell');
    const tap = async (cell, doubleTap = false) => {
      const box = await board(page).boundingBox();
      assert(box);
      const scale = box.height / 540;
      const x = box.x + box.width / 2 + (355 + cell.col * 50 - 480) * scale;
      const y = box.y + (70 + cell.row * 50) * scale;
      await page.touchscreen.tap(x,y);
      if (doubleTap) {
        await page.waitForTimeout(90);
        await page.touchscreen.tap(x,y);
      }
    };
    for (const [index,{from,to}] of route.moves.entries()) {
      if (from.row === to.row && from.col === to.col) await tap(from,true);
      else {await tap(from,false);await tap(to,false);}
      const remaining = route.settledMoves[index];
      await page.locator(`.frame[data-moves="${remaining}"]`).waitFor();
      const stage = route.phases.get(remaining);
      if (stage?.kind === 'heart') {
        const exposed = stage.phase === 'restore' ? 9 : 0;
        await page.locator(`canvas[data-mount-stage="${stage.phase}"][data-mount-chamber-exposed="${exposed}"]`).waitFor();
        await capture(stage.phase);
      }
    }
    const skip = button(page,/Skip reveal/), result = page.locator('.result-card');
    await skip.or(result).first().waitFor();
    if (await skip.isVisible()) await skip.click();
    await result.waitFor();
    assert.deepEqual(await page.evaluate(keys => keys.map(key => localStorage.getItem(key)),sentinels),sentinels.map(() => '{}'));
    const attempt = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).attempts.at(-1),CHAPTER_PLAYTEST_KEY);
    assert.equal(attempt.levelId,'molochsHeart');
    assert.equal(attempt.outcome,'won');
    assert.deepEqual(requests,[]);
    assert.deepEqual(errors,[]);
    console.log('Chapter Select lists 15 chapters and the Heart replay rendered all three stages.');
  } finally {await context.close();}
}

async function mobileCredits(browser, routes) {
  const context = await browser.newContext({viewport:{width:667,height:375},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const {playtestLevelSave} = require('../src/game/playtestChapters.ts');
    const account = await mockAccount(context,routes,{
      oldIds:[...oldIds,...ids], chapterIds:[], region:'mountMoloch',
      campaign:{...playtestLevelSave('frozenDescent',companion,initialCoins),
        completed:[...oldIds,...ids],mountMolochEnding:'thanks'},
    });
    const page = await context.newPage();
    await page.goto(url.href);
    await enter(page);
    await button(page,'Continue to credits →').click();
    const credits = page.getByRole('dialog',{name:'Dune Relay credits'});
    const skip = credits.getByRole('button',{name:/View restored kingdom/});
    await skip.waitFor();
    const rect = await skip.boundingBox();
    const area = await credits.boundingBox();
    assert(rect.height >= 44 && rect.y >= area.y && rect.y + rect.height <= area.y + area.height + 1);
    assert.equal(await credits.getByText('Thank you to our playtesters',{exact:true}).count(),1);
    await skip.tap();
    await atlas(page).waitFor();
    await until(() => account.snapshot().campaign.mountMolochEnding === 'done','Mobile credits did not acknowledge');
    assert.equal(account.snapshot().campaign.coins,initialCoins);
    assert.deepEqual(account.errors,[]);
    console.log('Mobile restored thanks, static credits fit, and View restored kingdom returns to the atlas.');
    const writes = [...account.writes];
    await button(page,'Return to the path').click();
    await tapStop(page,'molochsHeart');
    await button(page,'Watch cutscene').click();
    await page.locator('.film-screen').getByRole('button',{name:/^Skip scene/}).click();
    await button(page,'Continue to credits →').click();
    await credits.getByRole('button',{name:/View restored kingdom/}).click();
    await atlas(page).waitFor();
    assert.deepEqual(account.writes,writes);
    console.log('Mobile ending replay opens the film and credits, then returns without writing progress.');
  } finally { await context.close(); }
}

async function main() {
  const routes = buildBrowserRoutes(companion);
  const preview = process.env.DUNE_PLAYTEST_TEST_URL && new URL(process.env.DUNE_PLAYTEST_TEST_URL);
  if (preview) assert(['127.0.0.1','localhost','[::1]'].includes(preview.hostname),'Use a loopback playtest preview');
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,
    args:['--no-sandbox','--disable-dev-shm-usage','--disable-webgl','--autoplay-policy=no-user-gesture-required']});
  try {
    if (process.env.DUNE_ENDING_ONLY === '1') { await mobileCredits(browser,routes); return; }
    if (process.env.DUNE_SELECTOR_ONLY !== '1') { await mobileCredits(browser,routes); await campaign(browser,routes); }
    if (preview) await selector(browser,preview,routes.get('molochsHeart').get(companion));
    else if (process.env.DUNE_SELECTOR_ONLY === '1') assert.fail('DUNE_PLAYTEST_TEST_URL is required');
    else console.log('Set DUNE_PLAYTEST_TEST_URL to run Chapter Select and the phase renderer check.');
  } finally {await browser.close();}
}
main().catch(error => {console.error(error);process.exitCode=1;});

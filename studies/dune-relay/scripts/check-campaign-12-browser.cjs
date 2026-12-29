const assert = require('node:assert/strict');
const {setTimeout:delay} = require('node:timers/promises');
const {chromium} = require('playwright');
const {chapterIds,contentVersion,LEVELS,MAP_DESTINATIONS,oldIds,playback,verify} = require('./check-campaign-12.cjs');
const {companionSnapshot} = require('../src/game/companionAbilities.ts');
const {campaignArchiveKey} = require('../src/game/playtest.ts');

const id = '42012';
const companion = 'artificer';
const initialCoins = 1400;
const inventory = {jet:1,flywheel:2,prism:1,tileBomb:2,freeSwap:3};
const time = '2026-11-21T00:00:00.000Z';
const archiveKey = campaignArchiveKey(id);
const deadline = 45_000;
const url = new URL(process.env.DUNE_TEST_URL || 'http://127.0.0.1:3102/dune-relay/');
assert(['127.0.0.1','localhost','[::1]'].includes(url.hostname) && !url.searchParams.has('playtest'),'Use a loopback campaign preview.');

async function mockAccount(context,routes,fixture={oldIds,chapterIds,region:'raida'}) {
  const rules = await import('../../../services/leaderboards/src/dune-rules.js');
  const {chapterRewards,REWARD_CATALOG_VERSION} = await import('../../../services/leaderboards/src/dune-rewards.js');
  const previous = ['gatehouse','farmland','town','castle','river','collection','balloon','raida'];
  const later = ['skyPoint','observatory','waterfall','gatesOfMoloch'];
  previous.push(...later.slice(0,later.indexOf(fixture.region)+1));
  const original = {revision:100,campaignGeneration:1,imported:true,inventory,
    rewardClaims:{fieldToolkitV1:time},
    campaign:{...rules.emptyCampaign(),completed:fixture.oldIds,coins:initialCoins,region:fixture.region,activeCompanion:companion,
      oasisTransition:'ready',demoEnding:'done',
      companions:['keeper','wayfinder','gatewright','fieldkeeper','towncrier','artificer'],
      ...Object.fromEntries(previous.map(region => [region+'Ready',true])),
      ...Object.fromEntries(previous.slice(1).map(region => [region+'Ending','done'])), ...fixture.campaign}};
  if (fixture.legacy) {
    for (const region of ['waterfall','gatesOfMoloch']) {
      delete original.campaign[region+'Ready'];
      delete original.campaign[region+'Ending'];
    }
  }
  let profile = rules.normalizeProfile(original);
  assert.deepEqual(profile.campaign.completed,fixture.oldIds);
  const journey = fixture.campaign?.transition;
  assert.equal(profile.campaign.region,journey?.stage === 'arrival' ? journey.to : fixture.region);
  assert.equal(profile.campaign.activeCompanion,companion);
  assert.equal(profile.campaign.coins,initialCoins);
  if (fixture.legacy) {
    assert.equal(profile.campaign.observatoryEnding,'done');
    assert.equal(profile.campaign.waterfallReady,false);
    assert.equal(profile.campaign.gatesOfMolochReady,false);
  }
  const gifts = ['chapter:oasis','chapter:raida'].map(key => {
    const gift = chapterRewards.find(item => item.key === key);
    assert(gift);
    return gift;
  });
  const claims = new Map(gifts.map(({key,payload},index) => [key,{key,payload,version:REWARD_CATALOG_VERSION,
    claimedAt:'2026-11-19T00:00:00.000Z',presentedAt:index === 0 ? '2026-11-20T00:00:00.000Z' : null}]));
  const attempts = new Map();
  const checkpoints = new Map();
  const finishes = [];
  const resets = [];
  const errors = [];
  const writes = [];
  await context.route(target => target.origin !== url.origin,route => route.abort());
  await context.route('**/leaderboard-api/dune-relay/**',async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.split('/leaderboard-api/dune-relay')[1];
    const reply = (json,status=200) => route.fulfill({json,status});
    try {
      if (path === '/session') return reply({accountId:id,displayName:'Campaign routing test',contentVersion});
      if (path === '/ready') return reply({ready:true,missing:[]});
      if (path === '/entitlements') return reply({accountId:id,farmland:{eligible:true,unlocked:true,unlockedAt:time},
        campaignPass:{state:'active',unlocked:true,unlockedAt:time,checkedAt:time,storeUrl:null}});
      if (path === '/campaign' && request.method() === 'GET') return reply({accountId:id,hasCampaign:true,profile});
      if (path === '/rewards/visit') return reply({},404);
      if (path === '/rewards' && request.method() === 'GET') return reply({
        catalogVersion:REWARD_CATALOG_VERSION,serverDay:'2026-11-21',nextResetAt:'2026-11-22T00:00:00.000Z',
        unpresented:[...claims.values()].filter(award => !award.presentedAt),
        rewards:gifts.map(({key,title,payload}) => {
          const award = claims.get(key);
          return {key,title,payload,award,status:award.presentedAt ? 'claimed-presented' : 'claimed-unpresented'};
        }),
      });
      assert.equal(request.method(),'POST');
      assert.equal(request.headers()['x-dune-account-id'],id);
      const body = request.postDataJSON();
      writes.push(path);
      if (path === '/rewards/claim') {
        const award = claims.get(body.rewardKey);
        assert(rules.validUuid(body.requestId));
        assert(award,'Only duplicate historical claims are expected');
        return reply({award,profile});
      }
      assert.equal(body.campaignGeneration,profile.campaignGeneration);
      if (path === '/campaign/reset') {
        assert(rules.validUuid(body.requestId));
        assert.equal(body.expectedRevision,profile.revision);
        assert.equal(resets.length,0);
        resets.push(body);
        for (const award of claims.values()) award.presentedAt ??= time;
        profile = {...profile,revision:profile.revision+1,campaignGeneration:profile.campaignGeneration+1,
          campaign:rules.emptyCampaign(),inventory:Object.fromEntries(rules.inventoryKinds.map(kind => [kind,0]))};
        return reply({profile,campaignGeneration:profile.campaignGeneration});
      }
      if (path === '/campaign/checkpoint') {
        if (!checkpoints.has(body.requestId)) {
          assert.equal(body.expectedRevision,profile.revision);
          profile = rules.applyCheckpoint(profile,body.campaign);
          checkpoints.set(body.requestId,structuredClone(profile.campaign));
        }
        return reply({profile});
      }
      if (path === '/attempts') {
        assert.equal(body.levelId,fixture.chapterIds[finishes.length]);
        assert.equal(body.contentVersion,contentVersion);
        assert.equal(body.companionId,companion);
        assert.deepEqual(body.boosters,[]);
        rules.requireCurrentLevel(profile.campaign,rules.levels.get(body.levelId));
        const attempt = attempts.get(body.attemptId) ?? {levelId:body.levelId,status:'prepared'};
        assert.equal(attempt.levelId,body.levelId);
        attempts.set(body.attemptId,attempt);
        return reply({profile,attemptId:body.attemptId,status:attempt.status,contentVersion,companionSnapshot:companionSnapshot(companion),
          boosterFunding:rules.boosterFunding(body.boosters,profile.inventory)});
      }
      const operation = path.match(/^\/attempts\/([^/]+)\/(activate|finish)$/);
      assert(operation,`Unexpected account request ${path}`);
      const attempt = attempts.get(operation[1]);
      assert(attempt);
      if (operation[2] === 'activate') {
        if (attempt.status === 'prepared') {
          assert.equal(body.expectedRevision,profile.revision);
          rules.requireCurrentLevel(profile.campaign,rules.levels.get(attempt.levelId));
          attempt.status = 'active';
        }
        return reply({profile,status:attempt.status,companionSnapshot:companionSnapshot(companion)});
      }
      assert.equal(body.contentVersion,contentVersion);
      assert.equal(body.levelId,attempt.levelId);
      const expected = routes.get(attempt.levelId).get(companion);
      assert.equal(body.remainingMoves,expected.remaining);
      if (attempt.status === 'finished') return reply({profile,reward:expected.reward,alreadyFinished:true});
      assert.equal(attempt.status,'active');
      rules.requireCurrentLevel(profile.campaign,rules.levels.get(attempt.levelId));
      const reward = rules.rewardFor(body.remainingMoves);
      assert.equal(reward,expected.reward);
      profile = {...profile,revision:profile.revision+1,campaign:rules.deriveCampaign(
        [...profile.campaign.completed,attempt.levelId],profile.campaign.coins+reward,profile.campaign)};
      attempt.status = 'finished';
      finishes.push(attempt.levelId);
      return reply({profile,reward});
    } catch (error) {
      errors.push(`${path}: ${error.message}`);
      return reply({message:error.message},error.status || 500);
    }
  });
  return {snapshot:() => structuredClone(profile),attempts,checkpoints,finishes,resets,errors,writes};
}

const button = (page,name) => page.getByRole('button',{name});
const atlas = page => page.locator('.atlas-route');
const board = page => page.locator('.frame[data-mode="puzzle"] canvas[data-play-ready="true"]');
const wipe = page => page.locator('.awning-wipe').waitFor({state:'detached'});
const enter = page => page.locator('.intro-card button.primary').click();

async function until(predicate,message) {
  const end = Date.now()+deadline;
  while (Date.now() < end) {
    if (predicate()) return;
    await delay(50);
  }
  assert.fail(message);
}

async function mapReady(page) {
  await page.locator('.frame[data-mode="map"] .game-canvas canvas').waitFor();
  await wipe(page);
}

async function clickCanvas(page,x,y,doubleClick = false,puzzle = false) {
  const box = await page.locator('.game-canvas canvas').boundingBox();
  assert(box);
  const scale = puzzle ? box.height/540 : box.width/960;
  const px = puzzle ? box.x+box.width/2+(x-480)*scale : box.x+x*scale;
  const py = puzzle ? box.y+y*scale : box.y+box.height+(y-540)*scale;
  if (doubleClick) await page.mouse.dblclick(px,py,{delay:80});
  else await page.mouse.click(px,py);
}

async function tapStop(page,levelId) {
  await mapReady(page);
  const {x,y} = MAP_DESTINATIONS[levelId].hit;
  await clickCanvas(page,x,y);
}

async function arrive(page,account,region,name,{reload = false} = {}) {
  const handoff = page.locator('.frame[data-overlay="handoff"] .dialog-card button.primary');
  const destination = atlas(page).getByRole('button',{name});
  await wipe(page);
  await handoff.or(destination).or(button(page,'Kingdom Map')).first().waitFor();
  if (!(await handoff.isVisible())) {
    if (!(await destination.isVisible())) await button(page,'Kingdom Map').click();
    await destination.click();
  }
  const opensAtlas = /Open the kingdom map/.test(await handoff.innerText());
  await handoff.click();
  if (opensAtlas) await page.locator('.atlas-action').click();
  await button(page,/Begin the chapter/).waitFor();
  assert.equal(await page.locator('.film-screen video').count(),0,'Arrival opens the live destination map');
  if (reload) {
    await until(() => account.snapshot().campaign[region+'Ready'],'Ready checkpoint missing before reload');
    await page.reload({waitUntil:'domcontentloaded'});
    await enter(page);
    await button(page,/Begin the chapter/).waitFor();
    assert.equal(await page.locator('.film-screen video').count(),0);
  }
  await until(() => {
    const journey = account.snapshot().campaign;
    return journey.region === region && journey.transition === null && journey[region+'Ready'];
  },'Arrival checkpoint missing');
  const saved = [...account.checkpoints.values()].filter(save => save.transition?.to === region);
  assert.deepEqual(saved.map(save => save.transition.stage),['handoff','atlas','arrival']);
  assert.equal(account.snapshot().campaign.transition,null);
}

async function launch(page,levelId,tutorial) {
  const guide = button(page,/Begin the chapter/);
  if (!(await guide.isVisible())) await tapStop(page,levelId);
  const shop = page.locator('.booster-shop');
  const briefing = page.locator('.frame[data-overlay="briefing"] .dialog-card button.primary');
  await shop.or(guide).or(briefing).first().waitFor();
  if (await guide.isVisible()) await guide.click();
  else if (!(await shop.isVisible())) await briefing.click();
  await shop.waitFor();
  assert.match(await shop.locator('.shop-total').innerText(),/Total: 0 coins/);
  await shop.getByRole('button',{name:/^Start level/}).click();
  if (tutorial) {
    const lesson = page.locator(`.tutorial-card[data-tutorial="${tutorial}"]`);
    await lesson.waitFor();
    assert.equal(await board(page).count(),0);
    if (tutorial === 'scarab') await lesson.getByRole('button',{name:'Skip lesson'}).click();
    else {
      for (let step = 0; step < 3; step++) {
        if (tutorial.endsWith('Gate')) {
          const open = step >= (tutorial === 'orGate' ? 1 : 2);
          const lit = step === 0 ? 0 : tutorial === 'andGate' ? step : tutorial === 'xorGate' && step === 1 ? 2 : 1;
          assert.equal(await lesson.locator(`[data-open="${open}"]`).count(),1);
          assert.equal(await lesson.locator('[data-pulse][data-lit="true"]').count(),lit * 2);
        }
        await lesson.getByRole('button',{name:/^Next/}).click();
      }
      if (tutorial.endsWith('Gate')) await lesson.locator('[data-logic-delivered]').waitFor();
      await lesson.getByRole('button',{name:/^Continue/}).click();
    }
  }
  await board(page).waitFor();
  assert.equal(await page.locator('.tutorial-card').count(),0);
}

async function archive(page,levelId,outcome,mode) {
  const handle = await page.waitForFunction(({archiveKey,levelId,outcome,mode}) => {
    const last = JSON.parse(localStorage.getItem(archiveKey) || '{}').attempts?.at(-1);
    return last?.levelId === levelId && last.outcome === outcome && last.playMode === mode && last;
  },{archiveKey,levelId,outcome,mode});
  return handle.jsonValue();
}

async function solve(page,levelId,route,mode) {
  await board(page).waitFor();
  await wipe(page);
  const opening = await archive(page,levelId,'playing',mode);
  assert.equal(opening.companionId,companion);
  assert.equal(opening.boosterCost,0);
  assert.deepEqual(opening.startingBoosters,[]);
  assert.deepEqual(opening.initialBoard,route.initial.board);
  for (const [index,{from,to}] of route.moves.entries()) {
    const tap = ({row,col},doubleClick) => clickCanvas(page,355+col*50,70+row*50,doubleClick,true);
    if (from.row === to.row && from.col === to.col) await tap(from,true);
    else {
      await tap(from);
      await tap(to);
    }
    await page.locator(`.frame[data-moves="${route.settledMoves[index]}"]`).waitFor();
  }
  const skip = button(page,/Skip reveal/);
  const result = page.locator('.result-card');
  await skip.or(result).first().waitFor();
  if (await skip.isVisible()) await skip.click();
  await result.waitFor();
  const won = await archive(page,levelId,'won',mode);
  assert.deepEqual(won.moves.map(({from,to}) => ({from,to})),route.moves);
  assert.equal(won.movesRemaining,route.remaining);
  assert.equal(won.totals.companionGrants,route.grants);
  assert(won.moves.every(move => ['swap','directPower'].includes(move.action)));
  for (const counts of [won.totals.powersCreated,won.totals.powersActivated,won.totals.combinations]) {
    assert(Object.values(counts).every(Number.isSafeInteger));
  }
  if (mode === 'campaign') assert.equal((await result.locator('.coin-reveal').innerText()).trim(),`+${route.reward} coins`);
  else assert.match(await result.innerText(),/REPLAY · NO REWARDS/);
}

async function finale(page,account,skip,filmId) {
  const video = page.locator('.film-screen video');
  await video.waitFor();
  if (filmId) await page.locator(`.film-screen video[src*="/${filmId}.mp4"]`).waitFor();
  if (skip) {
    const completed = account.snapshot().campaign.completed;
    await page.reload({waitUntil:'domcontentloaded'});
    await enter(page);
    await video.waitFor();
    await wipe(page);
    assert.deepEqual(account.snapshot().campaign.completed,completed);
    await button(page,/Skip scene/).click();
  } else {
    await wipe(page);
    await video.evaluate(element => {
      const ended = () => {document.documentElement.dataset.campaignFilmEnded = 'true';};
      if (element.ended) ended();
      else element.addEventListener('ended',ended,{once:true});
    });
    await page.locator('html[data-campaign-film-ended="true"]').waitFor({state:'attached',timeout:90_000});
  }
  await page.locator('.frame[data-overlay="relayThanks"]').waitFor();
  await button(page,'Stay here').click();
  await mapReady(page);
}

async function reviewLesson(page,tutorial) {
  await button(page,'Settings').click();
  await button(page,/^How to play/).click();
  await page.locator(`[data-tutorial-item="${tutorial}"]`).click();
  const lesson = page.locator(`.tutorial-card[data-tutorial="${tutorial}"]`);
  await lesson.getByRole('button',{name:'Watch again'}).click();
  await lesson.locator('xpath=self::*[@data-stage="0"]').waitFor();
  await page.keyboard.press('Escape');
  await button(page,'Back to Settings').click();
  await button(page,'Close settings').click();
}

function rewardApi(page,suffix='',data=null) {
  return page.evaluate(async ({id,suffix,data}) => {
    const response = await fetch('/leaderboard-api/dune-relay/rewards'+suffix,{
      method:data ? 'POST' : 'GET',
      headers:{'X-Dune-Account-ID':id,...(data ? {'Content-Type':'application/json'} : {})},
      ...(data ? {body:JSON.stringify({...data,requestId:crypto.randomUUID()})} : {}),
    });
    if (!response.ok) throw new Error(`Reward fixture returned ${response.status}`);
    return response.json();
  },{id,suffix,data});
}

async function reset(page,account,before) {
  const gifts = await rewardApi(page);
  assert.deepEqual(gifts.rewards.map(gift => gift.status),['claimed-presented','claimed-unpresented']);
  assert.deepEqual(gifts.unpresented.map(award => award.key),['chapter:raida']);
  await button(page,'Settings').click();
  await page.getByRole('button',{name:'Start over',exact:true}).click();
  const dialog = page.getByRole('dialog',{name:'Start over permanently?'});
  await dialog.waitFor();
  assert.deepEqual(account.snapshot(),before);
  assert.equal(account.resets.length,0);
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),
    dialog.getByRole('button',{name:'Erase progress and start over'}).click()]);
  await page.locator('.intro-card').getByRole('button',{name:/Enter the oasis/i}).waitFor();
  const fresh = account.snapshot();
  assert.equal(account.resets.length,1);
  assert.equal(fresh.revision,before.revision+1);
  assert.equal(fresh.campaignGeneration,before.campaignGeneration+1);
  assert.deepEqual(fresh.campaign.completed,[]);
  assert.equal(fresh.campaign.coins,0);
  assert.equal(fresh.campaign.region,'oasis');
  assert.equal(fresh.campaign.activeCompanion,null);
  assert.equal(fresh.campaign.transition,null);
  assert.equal(fresh.campaign.skyPointReady,false);
  assert.equal(fresh.campaign.observatoryReady,false);
  if ('waterfallReady' in fresh.campaign) {
    assert.equal(fresh.campaign.waterfallReady,false);
    assert.equal(fresh.campaign.gatesOfMolochReady,false);
    assert.equal(fresh.campaign.waterfallEnding,'locked');
    assert.equal(fresh.campaign.gatesOfMolochEnding,'locked');
  }
  assert.deepEqual(fresh.inventory,Object.fromEntries(Object.keys(inventory).map(kind => [kind,0])));
  assert.deepEqual(fresh.rewardClaims,before.rewardClaims);
  const handle = await page.waitForFunction(({id,generation}) => {
    const value = JSON.parse(localStorage.getItem(`dune-relay-cloud-${id}-v1`) || 'null');
    return value?.profile.campaignGeneration === generation && value;
  },{id,generation:fresh.campaignGeneration});
  const stored = await handle.jsonValue();
  assert.deepEqual(stored.profile,fresh);
  assert.deepEqual(stored.localSave.completed,[]);
  assert.equal(stored.localSave.coins,0);
  assert.deepEqual(stored.pending,[]);
  assert.equal(await page.evaluate(id => localStorage.getItem(`dune-relay-reset-${id}-v1`),id),null);

  // This part asserts the mock reward API contract after the UI reset.
  const retained = await rewardApi(page);
  assert.deepEqual(retained.unpresented,[]);
  for (const [index,gift] of gifts.rewards.entries()) {
    const expected = {...gift.award,presentedAt:gift.award.presentedAt ?? time};
    assert.equal(retained.rewards[index].status,'claimed-presented');
    assert.deepEqual(retained.rewards[index].award,expected);
    const repeated = await rewardApi(page,'/claim',{rewardKey:gift.key});
    assert.deepEqual(repeated.award,expected);
    assert.deepEqual(repeated.profile,fresh);
  }
  assert.deepEqual(account.snapshot(),fresh);
}

async function main() {
  const routes = await verify();
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,
    args:['--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']});
  try {
    const context = await browser.newContext({viewport:{width:1180,height:660},reducedMotion:'reduce',serviceWorkers:'block'});
    const account = await mockAccount(context,routes);
    const page = await context.newPage();
    page.setDefaultTimeout(deadline);
    const pageErrors = [];
    page.on('pageerror',error => pageErrors.push(error.message));
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await enter(page);
    await arrive(page,account,'skyPoint',/Sky Point Castle/i);
    let coins = initialCoins;
    for (const [index,levelId] of chapterIds.entries()) {
      const route = routes.get(levelId).get(companion);
      await launch(page,levelId,index === 0 ? 'scarab' : index === 10 ? 'circuit' : null);
      assert.equal(account.snapshot().campaign.coins,coins);
      await solve(page,levelId,route,'campaign');
      await until(() => account.finishes.length > index || account.errors.length,`${levelId} finish missing`);
      assert.deepEqual(account.errors,[]);
      assert.deepEqual(account.finishes,chapterIds.slice(0,index+1));
      coins += route.reward;
      assert.equal(account.snapshot().campaign.coins,coins);
      assert.deepEqual(account.snapshot().inventory,inventory);
      assert.equal(account.snapshot().campaign.activeCompanion,companion);
      await page.locator('.result-card button.primary').click();
      console.log(`${index+101}/120 ${levelId}: ${coins} coins`);
      if (index === 9) {
        await finale(page,account,true);
        await arrive(page,account,'observatory',/Mountain Observatory/i);
      }
      if (index === 19) await finale(page,account,false);
    }
    await until(() => account.snapshot().campaign.observatoryEnding === 'done','Finale acknowledgement missing');
    const finished = account.snapshot();
    assert.deepEqual(finished.campaign.completed,[...oldIds,...chapterIds]);
    await reviewLesson(page,'scarab');
    await reviewLesson(page,'circuit');
    await button(page,'Kingdom Map').click();
    await page.locator('.atlas-future').getByText(/Waterfall/i).waitFor();
    await atlas(page).getByRole('button',{name:/Queen Raida/i}).click();
    await tapStop(page,'sharedSignal');
    const earlier = require('./fixtures/sky-winning-routes.json').find(route => route.levelId === 'sharedSignal' && route.companionId === companion);
    await solve(page,'sharedSignal',playback(LEVELS.sharedSignal,earlier),'replay');
    await button(page,'Return to chapter').click();
    await mapReady(page);
    await button(page,'Continue journey').click();
    await mapReady(page);
    assert.deepEqual(account.snapshot(),finished);
    assert.equal(account.attempts.size,20);
    await reset(page,account,finished);
    assert.deepEqual(account.errors,[]);
    assert.deepEqual(pageErrors,[]);
    await context.close();
  } finally {
    await browser.close();
  }
}

module.exports = {
  url, companion, initialCoins, inventory, deadline, mockAccount, button, atlas, board, enter,
  until, mapReady, tapStop, arrive, launch, archive, solve, finale, reviewLesson, reset,
};
if (require.main === module) main().catch(error => {console.error(error);process.exitCode=1;});

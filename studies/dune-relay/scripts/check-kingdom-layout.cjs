const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { levels, contentVersion } = require('../../../services/leaderboards/src/dune-content.json');

const url = new URL(process.env.DUNE_TEST_URL || 'http://127.0.0.1:3186/dune-relay/');
const shots = process.env.DUNE_ATLAS_SCREENSHOTS;
const points = {
  oasis: [420,575], caravan: [650,625], gatehouse: [1195,768], farmland: [1453,699],
  town: [1260,570], castle: [1030,470], river: [750,290], collection: [330,450],
  balloon: [555,280], raida: [365,105], skyPoint: [695,112], observatory: [1200,235],
  waterfall: [1255,330], gatesOfMoloch: [1590,125], lavaPool: [1695,235],
};
const viewports = [
  [1917,1067,false], [1920,1080,false], [1440,900,false], [1180,660,false], [1100,650,false],
  [400,300,false,true], [844,300,false,true],
  [844,390,true], [667,375,true], [844,300,true], [390,844,true], [375,667,true],
];
const intersects = (a,b) => Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
const button = (page,name) => page.getByRole('button',{name});
const htmlMap = page => page.locator('.atlas-map');

async function account(context, count) {
  const rules = await import('../../../services/leaderboards/src/dune-rules.js');
  const stamp = '2026-12-01T00:00:00.000Z';
  const chapters = Object.keys(points).slice(2, -1);
  const completed = levels.slice(0,count).map(level => level.id);
  const region = count === 140 ? 'gatesOfMoloch' : 'castle';
  const checkpointWrites = [];
  let profile = rules.normalizeProfile({
    revision: 9, campaignGeneration: 2, imported: true, rewardClaims: {fieldToolkitV1:stamp},
    inventory: {jet:1,flywheel:1,prism:1,tileBomb:1,freeSwap:1},
    campaign: {...rules.emptyCampaign(), completed, region, coins: 1473, activeCompanion:'artificer',
      oasisTransition: 'ready', demoEnding: 'done',
      companions: ['keeper','wayfinder','gatewright','fieldkeeper','towncrier','artificer'],
      ...Object.fromEntries(chapters.map(chapter => [chapter+'Ready', count === 140 || ['gatehouse','farmland','town','castle'].includes(chapter)])),
      ...Object.fromEntries(chapters.slice(1).map(chapter => [chapter+'Ending', count === 140 || ['farmland','town'].includes(chapter) ? 'done' : 'locked'])),
      ...(count === 60 ? {castleEnding:'done',transition:{from:'castle',to:'river',stage:'atlas'}} : {})},
  });
  assert.equal(profile.campaign.region, region);
  await context.route('**/leaderboard-api/dune-relay/**', async route => {
    const request = route.request(), endpoint = new URL(request.url()).pathname.split('/dune-relay')[1];
    const send = (json,status=200) => route.fulfill({json,status});
    if (endpoint === '/session') return send({accountId:'4242', displayName:'Atlas fixture', contentVersion});
    if (endpoint === '/ready') return send({ready:true,missing:[]});
    if (endpoint === '/campaign') return send({accountId:'4242',hasCampaign:true,profile});
    if (endpoint === '/entitlements') return send({accountId:'4242',farmland:{eligible:true,unlocked:true},
      campaignPass:{state:'active',unlocked:true,checkedAt:stamp}});
    if (endpoint === '/rewards') return send({catalogVersion:1,serverDay:'2026-12-29',
      nextResetAt:'2026-12-30T00:00:00.000Z',rewards:[],unpresented:[]});
    if (endpoint === '/rewards/visit') return send({},404);
    if (endpoint === '/campaign/checkpoint') {
      checkpointWrites.push(request.postDataJSON());
      profile = rules.applyCheckpoint(profile, request.postDataJSON().campaign);
      return send({profile});
    }
    return send({message:'Unexpected atlas request'},500);
  });
  return { checkpointWrites };
}

async function openAtlas(page) {
  await page.goto(url.href, {waitUntil:'domcontentloaded'});
  await page.locator('.intro-card button.primary').click();
  await page.locator('.awning-wipe').waitFor({state:'detached'});
  if (!(await htmlMap(page).isVisible())) await button(page,'Kingdom Map').click();
  await htmlMap(page).waitFor();
  await page.evaluate(() => document.fonts.ready);
}

async function capture(page, filename) {
  if (!shots) return;
  fs.mkdirSync(shots,{recursive:true});
  await page.screenshot({path:path.join(shots,filename),style:'nextjs-portal { display: none; }'});
}

async function assertGeometry(page, width, height, scrolls) {
  const geometry = await htmlMap(page).evaluate(map => {
    const bounds = element => {
      const {left,right,top,bottom,width,height} = element.getBoundingClientRect();
      return {left,right,top,bottom,width,height};
    };
    const plane = map.querySelector('.atlas-plane');
    const labels = Array.from(map.querySelectorAll('[data-atlas-region], .atlas-preview-label'), element => ({
      region:element.dataset.atlasRegion || element.dataset.preview,
      ...bounds(element),
      fits:element.scrollWidth <= element.clientWidth + 1 && element.scrollHeight <= element.clientHeight + 1,
    }));
    return {plane:bounds(plane), map:bounds(map), labels,
      header:bounds(document.querySelector('.atlas-header')), footer:bounds(document.querySelector('.atlas-footer')),
      markers:map.querySelectorAll('.atlas-anchor,.atlas-preview-anchor').length,
      mapWidth:map.clientWidth, scrollWidth:map.scrollWidth, scrollLeft:map.scrollLeft, outerWidth:document.documentElement.scrollWidth};
  });
  const {plane,map,labels,markers,header,footer,mapWidth,scrollWidth,scrollLeft,outerWidth} = geometry;
  assert.equal(labels.length,15);
  assert.equal(markers,15);
  assert.equal(outerWidth,width,'page never scrolls horizontally');
  assert(header.top >= -1 && footer.bottom <= height + 1 && header.bottom <= map.top + 1 && footer.top >= map.bottom - 1,
    'header and footer fit outside the map');
  for (const label of labels) {
    const [x,y] = points[label.region];
    const px = plane.left + plane.width*x/1774, py = plane.top + plane.height*y/887;
    const distance = Math.hypot(Math.max(0,label.left-px,px-label.right),Math.max(0,label.top-py,py-label.bottom));
    assert(distance <= 9, `${label.region} caption lies ${distance}px from its path anchor`);
    assert(label.left >= plane.left && label.right <= plane.right && label.top >= plane.top && label.bottom <= plane.bottom, label.region+' fits the map plane');
    assert(label.fits && label.width <= 216 && label.height >= 43, label.region+' fits inside its intrinsic tap target');
    for (const other of labels) if (other !== label) assert(!intersects(label,other), `${label.region} overlaps ${other.region}`);
  }
  const gates = labels.find(label => label.region === 'gatesOfMoloch');
  assert(gates.left >= map.left - 1 && gates.right <= map.right + 1 && gates.top >= map.top - 1 && gates.bottom <= map.bottom + 1,
    'current destination starts fully visible');
  if (scrolls) assert(scrollWidth > mapWidth && scrollLeft > 0,'scrolling map opens at the current route with both ends reachable');
  else assert(scrollWidth <= mapWidth + 1,'desktop plane fits without horizontal scrolling');
  assert.equal(await button(page,/Lava Pool/i).count(),0,'the teaser has no action');
  assert.equal(await page.locator('.atlas-path [data-route="gates-lava-pool"]').count(),1);
}

async function panFromButton(page, context) {
  const box = await page.locator('.atlas-gates').boundingBox();
  const scrollBefore = await htmlMap(page).evaluate(element => element.scrollLeft);
  const finger = await context.newCDPSession(page);
  const start={x:Math.round(box.x+box.width/2), y:Math.round(box.y+box.height/2)};
  await finger.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
  for(let delta=24;delta<=144;delta+=24) await finger.send('Input.dispatchTouchEvent',{
    type:'touchMove',touchPoints:[{x:start.x+delta,y:start.y}],});
  await finger.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert(await htmlMap(page).isVisible(),'panning from a waypoint never activates it');
  await page.waitForFunction(before => document.querySelector('.atlas-map')?.scrollLeft < before - 8, scrollBefore);
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || '/usr/bin/chromium',
    args:['--no-sandbox','--disable-dev-shm-usage']});
  try {
    for (const [width,height,touch,compact = false] of viewports) {
      const context = await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,
        reducedMotion:'reduce',serviceWorkers:'block'});
      try {
        const fixture = await account(context,140);
        const page = await context.newPage();
        await openAtlas(page);
        try { await assertGeometry(page,width,height,touch || compact); }
        catch (error) { await capture(page,`kingdom-${width}x${height}-failed.png`); throw error; }
        await capture(page,`kingdom-${width}x${height}${compact ? "-mouse" : ""}.png`);
        if (compact) {
          const map = htmlMap(page);
          const initial = await map.evaluate(element => element.scrollLeft);
          await map.focus();
          await page.keyboard.press('ArrowLeft');
          await page.waitForFunction(before => document.querySelector('.atlas-map').scrollLeft < before, initial);
          const afterKey = await map.evaluate(element => element.scrollLeft);
          await map.hover();
          await page.mouse.wheel(-90,0);
          await page.waitForFunction(before => document.querySelector('.atlas-map').scrollLeft < before, afterKey);
          for (const destination of await map.locator('[data-atlas-region]').all()) {
            await destination.scrollIntoViewIfNeeded();
            const bounds = await destination.boundingBox(), area = await map.boundingBox();
            assert(bounds.x >= area.x - 1 && bounds.y >= area.y - 1 &&
              bounds.x + bounds.width <= area.x + area.width + 1 && bounds.y + bounds.height <= area.y + area.height + 1,
            'each destination can be fully revealed inside the compact desktop map');
          }
          await map.evaluate(element => { element.scrollLeft = 0; element.scrollTop = 0; });
          assert.equal(await map.evaluate(element => element.scrollLeft + element.scrollTop),0);
        }
        if (touch) {
          await panFromButton(page,context);
          const map = htmlMap(page);
          await map.evaluate(element => { element.scrollLeft=0; element.scrollTop=0; });
          assert.equal(await map.evaluate(element => element.scrollLeft),0);
          if (height > width) await capture(page,`kingdom-${width}x${height}-west.png`);
          await map.evaluate(element => { element.scrollLeft=element.scrollWidth; element.scrollTop=element.scrollHeight; });
          assert(await map.evaluate(element => element.scrollLeft+element.clientWidth >= element.scrollWidth-1));
          assert(await map.evaluate(element => element.scrollTop+element.clientHeight >= element.scrollHeight-1));
          const teaser = page.locator('.atlas-preview-label[data-preview="lavaPool"]');
          await teaser.scrollIntoViewIfNeeded();
          const previewBox = await teaser.boundingBox();
          await page.touchscreen.tap(previewBox.x + previewBox.width / 2, previewBox.y + previewBox.height / 2);
          assert(await map.isVisible(),'tapping the Lava Pool teaser leaves the atlas open');
          const frame = page.locator('.frame');
          await button(page,'Return to the path').tap();
          await map.waitFor({state:'detached'});
          if (height > width) {
            const box = await frame.boundingBox();
            assert(box.height < height / 2,'return restores the letterboxed game frame');
          }
          await button(page,'Kingdom Map').tap();
          await map.waitFor();
        }
        const destination = page.locator(width === 390 ? '.atlas-gates' : touch ? '.atlas-waterfall' : '.atlas-stamp');
        if (touch) await destination.tap(); else await destination.click();
        await htmlMap(page).waitFor({state:'detached'});
        await page.locator('.awning-wipe').waitFor({state:'detached'});
        assert.deepEqual(fixture.checkpointWrites,[],'visiting an opened waypoint leaves campaign and rewards unchanged');
        console.log(`Kingdom Map ${width}×${height} ${touch?'touch':'desktop'} passed`);
      } finally { await context.close(); }
    }
    const early = await browser.newContext({viewport:{width:667,height:375},isMobile:true,hasTouch:true,
      reducedMotion:'reduce',serviceWorkers:'block'});
    try {
      await account(early,50);
      const page = await early.newPage();
      await openAtlas(page);
      for (const region of ['oasis','caravan','gatehouse','farmland','town','castle'])
        assert.equal(await page.locator(`[data-atlas-region="${region}"]`).count(),1);
      for (const region of ['river','waterfall','gatesOfMoloch','lavaPool'])
        assert.equal(await page.locator(`[data-atlas-region="${region}"],[data-preview="${region}"]`).count(),0);
      await capture(page,'kingdom-early-667x375.png');
      console.log('Early route gates preserve the six existing destinations and hide future stops.');
    } finally { await early.close(); }
    const handoff = await browser.newContext({viewport:{width:375,height:667},isMobile:true,hasTouch:true,
      reducedMotion:'reduce',serviceWorkers:'block'});
    try {
      await account(handoff,60);
      const page = await handoff.newPage();
      await openAtlas(page);
      const next = page.locator('.atlas-river');
      const nextBox = await next.boundingBox(), mapBox = await htmlMap(page).boundingBox();
      assert(nextBox.x >= mapBox.x - 1 && nextBox.x + nextBox.width <= mapBox.x + mapBox.width + 1,
        'the next chapter starts visible on a portrait handoff');
      const title = await page.locator('.atlas-heading').boundingBox();
      const travel = button(page,/Board the river boat/);
      const action = await travel.boundingBox();
      assert(title.y + title.height < action.y && action.y + action.height <= 667,
        'the handoff title and travel action fit in separate viewport rows');
      await capture(page,'kingdom-river-handoff-375x667.png');
      await travel.tap();
      await htmlMap(page).waitFor({state:'detached'});
      console.log('Portrait handoff starts at the next visible stop and the River travel button works.');
    } finally { await handoff.close(); }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});

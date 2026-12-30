// Copy fixtures/mount-stage-canvas.tsx.txt to src/app/mount-stage-check/page.tsx
// in an isolated checkout; launch a preview with NEXT_PUBLIC_DUNE_PLAYTEST=1.
const assert = require('node:assert/strict');
const {mkdirSync} = require('node:fs');
const {join} = require('node:path');
const {chromium} = require('playwright');
const url = process.env.DUNE_MOUNT_STAGE_URL || 'http://127.0.0.1:3197/mount-stage-check/';
const screenshots = process.env.DUNE_MOUNT_STAGE_SCREENSHOTS;
const checks = {
  'lockdown-first': ['0','1','100','110'],
  'lockdown-final': ['2','3','111','111'],
  'heart-shell': ['shell','circuits','0000','1111'],
  'heart-restore': ['circuits','restore','1111','1111'],
};
async function fixture(browser, viewport, reducedMotion, scenario) {
  const mobile = viewport.width < 1000;
  const context = await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,reducedMotion,serviceWorkers:'block'});
  try {
    const page = await context.newPage();
    const errors = [];
    const imageRequests = new Set();
    page.on('response', response => {
      if (response.ok()) imageRequests.add(new URL(response.url()).pathname);
    });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url+'?playtest=1&scenario='+scenario,{timeout:180000,waitUntil:'domcontentloaded'});
    const canvas = page.locator('canvas[data-play-ready="true"]');
    const state = page.getByTestId('fixture-state');
    await canvas.waitFor({timeout:60000});
    assert.equal(await state.getAttribute('data-failure'),'');
    const capture = async phase => {
      if (!screenshots) return;
      mkdirSync(screenshots,{recursive:true});
      await page.screenshot({path:join(screenshots,`${scenario}-${phase}-${viewport.width}x${viewport.height}.png`),style:'nextjs-portal{display:none}'});
    };
    if (scenario === 'lava') {
      assert.equal(await canvas.getAttribute('data-current-route-count'),'5');
      assert.equal(await canvas.getAttribute('data-current-cells'),'45');
      assert.equal(await canvas.getAttribute('data-current-frozen-routes'),'rise1,rise3');
      await capture('initial');
      assert.deepEqual(errors,[]);
      return;
    }
    const [before,after,initialEnabled,finalEnabled] = checks[scenario];
    assert.equal(await canvas.getAttribute('data-mount-stage'),before);
    assert.equal(await canvas.getAttribute('data-mount-enabled'),initialEnabled);
    const initialPhases = (await canvas.getAttribute('data-relay-phase')).split(',');
    initialEnabled.split('').forEach((enabled,index)=> assert.equal(initialPhases[index]==='dormant',enabled==='0'));
    if (scenario.startsWith('heart')) {
      assert.equal(await canvas.getAttribute('data-mount-chamber-exposed'),'0');
      assert([...imageRequests].some(path => path.endsWith('/mount-moloch-heart.webp')));
      assert(![...imageRequests].some(path => path.endsWith('/mount-moloch.webp')));
    } else {
      assert([...imageRequests].some(path => path.endsWith('/mount-moloch.webp')));
    }
    await capture('before');
    const command = await state.getAttribute('data-action');
    assert.match(command,/^[1-9]{4}$/);
    const hit = async n => {
      const box = await canvas.boundingBox(); const zoom = box.height / 540;
      const x = box.x + box.width / 2 + (355+(n%10-1)*50-480)*zoom;
      const y = box.y + (70+(Math.floor(n/10)-1)*50)*zoom;
      if (mobile) await page.touchscreen.tap(x,y); else await page.mouse.click(x,y);
    };
    await hit(Number(command.slice(0,2))); await hit(Number(command.slice(2)));
    await state.and(page.locator('[data-resolved="true"]')).waitFor({state:'attached'});
    assert.equal(await canvas.getAttribute('data-mount-stage'),before,'stage still old at resolvedTurn, ahead of animations');
    if (scenario.startsWith('heart')) assert.equal(await canvas.getAttribute('data-mount-chamber-exposed'),'0','chamber unexposed during earlier steps');
    await canvas.and(page.locator('[data-completed-turn="1"]')).waitFor({timeout:60000});
    assert.equal(await canvas.getAttribute('data-mount-stage'),after);
    assert.equal(await canvas.getAttribute('data-mount-enabled'),finalEnabled);
    const finalPhases = (await canvas.getAttribute('data-relay-phase')).split(',');
    finalEnabled.split('').forEach((enabled,index)=> assert.equal(finalPhases[index]==='dormant',enabled==='0'));
    assert.equal(await canvas.getAttribute('data-relay-open'),await state.getAttribute('data-expected-open'),'physical gates agree with settled engine snapshot');
    if (scenario.startsWith('heart')) {
      assert.equal(await canvas.getAttribute('data-mount-chamber-exposed'),after==='restore'?'9':'0');
      if (after === 'restore') assert(finalPhases.every(phase => phase === 'retired'));
    }
    if (scenario === 'lockdown-first') assert.equal(finalPhases[0],'retired');
    if (scenario === 'lockdown-final') assert.notEqual(finalPhases[2],'retired');
    assert.equal(await state.getAttribute('data-goals'),await state.getAttribute('data-expected-goals'),'rendered turn did not change engine goal totals');
    assert.equal(await state.getAttribute('data-failure'),'');
    assert.deepEqual(errors,[]);
    await capture('after');
    console.log(scenario,viewport.width,viewport.height,reducedMotion,'passed',before,'→',after);
  } finally {await context.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-webgl']});
  try{
    for(const [viewport,reducedMotion,scenarios] of [
      [{width:1917,height:1067},'no-preference',['heart-shell','lockdown-first','lava']],
      [{width:667,height:375},'reduce',['heart-restore','lockdown-first','lava']],
      [{width:844,height:390},'no-preference',['heart-restore','lockdown-final','lava']],
      [{width:390,height:844},'reduce',['heart-restore']],
    ]) for(const scenario of scenarios) await fixture(browser,viewport,reducedMotion,scenario);
    console.log('Mount stage canvas presentation passed at all four sizes');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

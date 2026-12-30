const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { ids, oldIds, buildBrowserRoutes } = require('./check-campaign-15.cjs');
const { url, companion, initialCoins, mockAccount, enter, launch, solve, button, tapStop, atlas, until } =
  require('./check-campaign-12-browser.cjs');
const { playtestLevelSave } = require('../src/game/playtestChapters.ts');

const complete = [...oldIds,...ids];
const heart = ids.at(-1);
const screenshots = process.env.DUNE_MOUNT_SCREENSHOTS;
const creditsFor = page => page.getByRole('dialog',{name:'Dune Relay credits'});
const filmFor = page => page.locator('.film-screen');
const viewKingdom = page => creditsFor(page).getByRole('button',{name:/View restored kingdom/});
const skipCredits = page => creditsFor(page).getByRole('button',{name:/Skip credits/});

async function fixture(browser,routes,{viewport,reducedMotion='reduce',ending='thanks',touch=false,prior=complete}) {
  const context = await browser.newContext({viewport,reducedMotion,hasTouch:touch,isMobile:touch,serviceWorkers:'block'});
  const campaign = {...playtestLevelSave(heart,companion,initialCoins),completed:prior,mountMolochEnding:ending};
  const account = await mockAccount(context,routes,{
    oldIds:prior,chapterIds:prior.length===149?[heart]:[],region:'mountMoloch',campaign,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(40000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  return {context,page,account,errors};
}

async function begin(page) {
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await enter(page);
}

async function take(page, name) {
  if (screenshots) await page.screenshot({path:`${screenshots}/${name}.png`});
}

async function verifyCreditsLayout(browser,routes,viewport,animated) {
  const touch=viewport.width<900;
  const f=await fixture(browser,routes,{viewport,touch,reducedMotion:animated?'no-preference':'reduce'});
  const {page,account}=f;
  try {
    await begin(page);
    await button(page,'Continue to credits →').click();
    const credits=creditsFor(page);
    await credits.waitFor();
    const art=credits.locator('img');
    await page.waitForFunction(()=>document.querySelector('.moloch-credits img')?.naturalWidth===1672);
    assert.match(await art.getAttribute('src'),/moloch-castle-celebration\.webp$/);
    const control=animated?skipCredits(page):viewKingdom(page);
    const rect=await control.boundingBox();
    assert(rect&&rect.height>=44 && rect.width>=44 &&
      rect.x>=-1&&rect.y>=-1&&rect.x+rect.width<=viewport.width+1&&rect.y+rect.height<=viewport.height+1, JSON.stringify(rect));
    const fits=await credits.evaluate(node=>node.scrollHeight<=node.clientHeight+2&&node.scrollWidth<=node.clientWidth+2);
    assert(fits);
    const canvas=credits.locator('canvas');
    if(animated){
      await canvas.waitFor();
      await page.waitForFunction(() => {
        const c=document.querySelector('.moloch-credits canvas');
        return c?.width && c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((n,i)=>i%4===3 && n>0);
      });
      await take(page,`credits-fireworks-${viewport.width}x${viewport.height}`);
      if(viewport.height<=300){
        await page.evaluate(()=>{
          Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
          document.dispatchEvent(new Event('visibilitychange'));
        });
        const frozen=await credits.getAttribute('data-credits-stage');
        await page.waitForTimeout(1200);
        assert.equal(await credits.getAttribute('data-credits-stage'),frozen);
        await page.evaluate(()=>{
          Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});
          document.dispatchEvent(new Event('visibilitychange'));
        });
        await viewKingdom(page).waitFor({timeout:24000});
        await page.waitForTimeout(750);
        assert.equal(await credits.count(),1,'final frame waits for the player');
        assert.equal(await credits.getAttribute('data-credits-stage'),'4');
        assert.equal(await canvas.evaluate(c=>{
          const bytes=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          return bytes.some((n,i)=>i%4===3&&n>0);
        }),false);
      }else{
        await skipCredits(page).click();
        await atlas(page).waitFor();
        await until(()=>account.snapshot().campaign.mountMolochEnding==='done','skip credits checkpoint');
        assert.equal(await canvas.count(),0);
        assert.deepEqual(f.errors,[]);
        console.log(`Credits ${viewport.width}×${viewport.height}: animated fireworks and Skip.`);
        return;
      }
    }else assert.equal(await canvas.count(),0,'reduced motion has a static finale');
    assert(await credits.getByText('new epoch coming soon',{exact:true}).isVisible());
    assert(await credits.getByText('Thank you to our playtesters',{exact:true}).isVisible());
    assert(await credits.getByText('Thank you for restoring the kingdom',{exact:true}).isVisible());
    await take(page,`credits-${viewport.width}x${viewport.height}`);
    await viewKingdom(page).click();
    await atlas(page).waitFor();
    await until(()=>account.snapshot().campaign.mountMolochEnding==='done','view kingdom checkpoint');
    assert.equal(account.snapshot().campaign.coins,initialCoins);
    assert.deepEqual(f.errors,[]);
    console.log(`Credits ${viewport.width}×${viewport.height}: art, copy, 44px action, and ${animated?'hidden/resume and stable final hold':'reduced motion'}.`);
  }finally{await f.context.close();}
}

async function ending(browser,routes) {
  const f=await fixture(browser,routes,{viewport:{width:1180,height:660},ending:'locked',prior:complete.slice(0,-1)});
  const {page,account}=f;
  try{
    await f.context.addInitScript(()=>{
      const key='dune-relay-tutorials-v1:account:42012:run:1';
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({version:1,seen:['markOfMoloch','markDeduction','markCurse']}));
    });
    await begin(page);
    await launch(page,heart);
    const route=routes.get(heart).get(companion);
    await solve(page,heart,route,'campaign');
    await page.locator('.result-card button.primary').click();
    const film=filmFor(page);
    const video=film.locator('video');
    await page.waitForFunction(()=>document.querySelector('.film-screen video')?.currentTime > .25);
    const attributes=await video.evaluate(v=>({w:v.videoWidth,h:v.videoHeight,time:v.duration,inline:v.playsInline,preload:v.preload,muted:v.muted}));
    assert.deepEqual([attributes.w,attributes.h,attributes.inline,attributes.preload,attributes.muted],[1152,576,true,'metadata',true]);
    assert(Math.abs(attributes.time-349/24)<0.04);
    await take(page,'fortress-native');
    await until(()=>account.snapshot().campaign.mountMolochEnding==='film','film persisted before reload');
    await page.reload({waitUntil:'domcontentloaded'});
    await enter(page);
    await page.waitForFunction(()=>document.querySelector('.film-screen video')?.currentTime > 8.25);
    await take(page,'restored-atlas-native');
    await button(page,'Continue to credits →').waitFor({timeout:20000});
    const thanks=page.locator('.frame[data-overlay="relayThanks"]');
    assert(await thanks.getByText('Queen Raida',{exact:true}).isVisible());
    assert(await thanks.getByText('The Restorer',{exact:true}).isVisible());
    await until(()=>account.snapshot().campaign.mountMolochEnding==='thanks','natural playback acknowledgement');
    await button(page,'Continue to credits →').click();
    await viewKingdom(page).waitFor();
    await page.reload({waitUntil:'domcontentloaded'});
    await enter(page);
    await button(page,'Continue to credits →').click();
    await viewKingdom(page).click();
    await atlas(page).waitFor();
    await until(()=>account.snapshot().campaign.mountMolochEnding==='done','credits checkpoint');
    assert.deepEqual(account.snapshot().campaign.completed,complete);
    assert.equal(account.snapshot().campaign.coins,initialCoins+route.reward);
    assert.deepEqual(account.finishes,[heart]);
    const writes=[...account.writes];
    await button(page,'Return to the path').click();
    await tapStop(page,heart);
    await button(page,'Watch cutscene').click();
    await film.getByRole('button',{name:/Skip scene/}).click();
    await button(page,'Continue to credits →').click();
    await viewKingdom(page).click();
    await atlas(page).waitFor();
    assert.deepEqual(account.writes,writes);
    assert.deepEqual(f.errors,[]);
    console.log('Real 15.10 clear, native fortress and atlas playback, film/credits reload, natural ending, dialogue, one reward, Skip and read-only replay passed.');
  }finally{await f.context.close();}
}

async function missingFilm(browser,routes) {
  const f=await fixture(browser,routes,{viewport:{width:844,height:300},ending:'film',touch:true});
  const {page,account}=f;
  try{
    await f.context.route('**/cinematics/moloch-water-returns.mp4',route=>route.fulfill({status:404,body:''}));
    await begin(page);
    const film=filmFor(page);
    const still=film.locator('img[src$="/moloch-water-returns-poster.webp"]');
    await still.waitFor();
    assert(await still.evaluate(img=>img.complete&&img.naturalWidth>0));
    assert.equal(await film.getByRole('button',{name:/Play scene/}).count(),0);
    await film.getByRole('button',{name:/^Continue/}).click();
    await button(page,'Continue to credits →').click();
    await viewKingdom(page).click();
    await atlas(page).waitFor();
    await until(()=>account.snapshot().campaign.mountMolochEnding==='done','poster fallback acknowledgement');
    assert.deepEqual(account.finishes,[]);
    assert.equal(account.snapshot().campaign.coins,initialCoins);
    assert.deepEqual(f.errors,[]);
    console.log('An actual 404 uses the matching poster and continues to dialogue and restored kingdom.');
  }finally{await f.context.close();}
}

async function packagedPlayback(browser,routes) {
  const f=await fixture(browser,routes,{viewport:{width:844,height:390},ending:'film',touch:true});
  const {page}=f;
  try{
    await f.context.addInitScript(()=>{
      const audit=window.finaleAudio={frequencies:[],targets:[]};
      const frequencies=new WeakSet();
      const create=AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator=function(){
        const oscillator=create.call(this);frequencies.add(oscillator.frequency);return oscillator;
      };
      const set=AudioParam.prototype.setValueAtTime;
      AudioParam.prototype.setValueAtTime=function(value,...args){
        if(frequencies.has(this)&&[117,165].includes(value))audit.frequencies.push(value);
        return set.call(this,value,...args);
      };
      const target=AudioParam.prototype.setTargetAtTime;
      AudioParam.prototype.setTargetAtTime=function(value,time,decay){
        if(decay===.12)audit.targets.push(value);
        return target.call(this,value,time,decay);
      };
    });
    await begin(page);
    const film=filmFor(page);
    await page.waitForFunction(()=>document.querySelector('.film-screen video')?.currentTime > .4);
    const skip=film.getByRole('button',{name:/Skip scene/});
    assert((await skip.boundingBox()).height>=44);
    await skip.click();
    await button(page,'Continue to credits →').click();
    await viewKingdom(page).waitFor();
    const start=await page.evaluate(()=>finaleAudio.frequencies.length);
    await page.waitForTimeout(2000);
    const audio=await page.evaluate(start=>({
      beats:finaleAudio.frequencies.slice(start),targets:finaleAudio.targets.slice(-3),
    }),start);
    assert(audio.beats.includes(165),'existing score keeps playing during credits');
    assert(!audio.beats.includes(117),'combat heartbeat stays out of credits');
    assert(audio.targets.some(g=>Math.abs(g-.042)<.001),'main score has the original cinematic gain');
    await viewKingdom(page).click();
    await atlas(page).waitFor();
    console.log('Root build plays the actual H.264 finale and keeps the original quiet score through credits.');
  }finally{await f.context.close();}
}

(async()=>{
  const routes=buildBrowserRoutes(companion);
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--disable-webgl']});
  try {
    if(process.env.DUNE_FINALE_MEDIA_ONLY==='1'){await packagedPlayback(browser,routes);return;}
    if(process.env.DUNE_FINALE_UI_ONLY!=='1') await ending(browser,routes);
    if(process.env.DUNE_FINALE_PLAYBACK_ONLY!=='1'){
      await missingFilm(browser,routes);
      for(const [width,height,animated] of [[375,667,false],[390,844,false],[667,375,true],[844,300,true],[1440,900,false]]){
        await verifyCreditsLayout(browser,routes,{width,height},animated);
      }
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

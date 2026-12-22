import { boardPilotSeat } from './embark';
import { expect, test, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { walker17Log } from '../src/field-evidence';
import type { Slot } from '../src/saves';
const url = pathToFileURL(resolve('dist-game/Walker-Game.html')).href + '?export';
const storage = 'the-long-crossing.journeys.v1';

async function start(page: Page, measure=false) {
  await page.goto(url + (measure ? '&measure' : ''));
  await page.click('#new-journey');
  await page.fill('#journey-name', 'Dry channel');
  await page.click('#start-journey');
  await boardPilotSeat(page);
  await expect(page.locator('#walker')).toHaveAttribute('data-ready','true',{timeout:60000});
}
async function saved(page: Page): Promise<Slot> {
  return page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).find((slot: Slot) => !slot.checkpointFor),storage);
}
async function clock(page: Page) {
  await page.evaluate(() => {
    const pending = new Map<number, FrameRequestCallback>();
    let next = 0;
    let now = performance.now();
    Object.defineProperty(performance, 'now', { value: () => now });
    window.requestAnimationFrame = callback => {
      pending.set(++next, callback);
      return next;
    };
    window.cancelAnimationFrame = id => { pending.delete(id); };
    window.addEventListener('land-advance', event => {
      now += (event as CustomEvent<number>).detail * 1000;
      const callbacks = [...pending.values()];
      pending.clear();
      callbacks.forEach(callback => callback(now));
    });
  });
  return async (seconds: number, iterations = 1) => page.evaluate(([dt, count]) => {
    const renderer = window.walkerGait!.renderer;
    const render = renderer.render;
    try {
      // Intermediate frames only advance movement and collision.
      for (let i = 0; i < count; i++) {
        renderer.render = i < count - 1 ? () => {} : render;
        window.dispatchEvent(new CustomEvent('land-advance', { detail: dt }));
      }
    } finally {
      renderer.render = render;
    }
  }, [seconds, iterations]);
}

async function pointAt(page: Page,name:string) {
  return page.evaluate(name=>{
    const camera=window.walkerGait!.camera;
    const mesh=window.walkerModel!.parent!.getObjectByName(name)!;
    const ndc=mesh.getWorldPosition(camera.position.clone()).project(camera);
    const rect=document.querySelector('#walker')!.getBoundingClientRect();
    return {x:rect.left+(ndc.x+1)*rect.width/2,y:rect.top+(1-ndc.y)*rect.height/2,z:ndc.z};
  },name);
}
test('physical clipboard, field notes, save compatibility and portrait layout',async({page},info)=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:1152,height:730});
  await start(page);
  const canvas=page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-discovery','signal');
  await page.mouse.move(670,460);
  await page.mouse.down();
  await page.mouse.move(790,380);
  await page.mouse.up();
  const chart=await pointAt(page,'Paper survey chart');
  await page.mouse.click(chart.x,chart.y);
  const clipboard=page.locator('#clipboard');
  await expect(clipboard).toBeVisible();
  await page.screenshot({path:info.outputPath('clipboard.jpg'),quality:95});
  await expect(page.locator('#open-recovered-page')).toBeHidden();
  const note='A dry channel. <north> & west.';
  await page.locator('#field-notes').fill(note);
  await page.keyboard.press('Escape');
  await expect(clipboard).toBeHidden();
  await page.keyboard.press('j');
  await expect(page.locator('#field-notes')).toHaveValue(note);
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:info.outputPath('portrait.jpg'),quality:92});
  expect(await page.locator('#instrument').evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThan(3);
  await page.keyboard.press('Escape');
  await page.click('#game-menu');
  await page.click('#save-journey');
  const current=await saved(page);
  expect(current.journey.fieldLog?.notes).toBe(note);
  await page.reload();
  await page.click('#continue-journey');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  await page.click('#inspect');
  await page.getByRole('button',{name:'Survey clipboard'}).click();
  await expect(page.locator('#field-notes')).toHaveValue(note);
  expect(errors).toEqual([]);
});

test('the discovery needs an on-foot visit and persists across reload',async({page},info)=>{
  test.setTimeout(400000);
  await page.setViewportSize({width:1040,height:690});
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await loadTrial(page,'17-Approach',true);
  const canvas=page.locator('#walker');
  const advance=await clock(page);
  const click=(id:string)=>page.locator('#'+id).evaluate((b:HTMLButtonElement)=>b.click());
  const capture=async(name:string)=>{
    if (['approach','landing','pilot'].includes(name)) {
      const metrics=JSON.parse((await canvas.getAttribute('data-frame-metrics'))!);
      console.log(name,JSON.stringify(metrics));
    }
    await page.screenshot({path:info.outputPath(name+'.jpg'),quality:95,timeout:40000});
  };
  await advance(.1);
  await capture('approach');
  await expect(canvas).toHaveAttribute('data-drive','parked');
  await expect(canvas).toHaveAttribute('data-discovery','seen');
  await page.keyboard.press('j');
  const markerBearing=await canvas.getAttribute('data-gyro-target');
  await expect(page.locator('#clipboard-bearing')).toContainText('BRG '+markerBearing+'°');
  await expect(page.locator('#track-waypoint option:checked')).toHaveText(/Walker 17/);
  await capture('sighted');
  await page.keyboard.press('Escape');
  const walkToPilot = async (advance: Awaited<ReturnType<typeof clock>>, captureLanding = false) => {
    await click('stand');
    await advance(.4);
    await page.keyboard.down('w');
    await advance(.22,11);
    await page.keyboard.up('w');
    await advance(.1);
    await click('hatch-toggle');
    await advance(5);
    await expect(canvas).toHaveAttribute('data-hatch','open');
    await click('descend');
    await advance(4);
    await expect(canvas).toHaveAttribute('data-camera','outside');
    // Turn away from the staircase, then walk up to the exposed cabin.
    await page.mouse.move(900,320);
    await page.mouse.down();
    await page.mouse.move(115,260);
    await page.mouse.up();
    await page.mouse.move(550,260);
    await page.mouse.down();
    await page.mouse.move(441,283);
    await page.mouse.up();
    if (captureLanding) await capture('landing');
    await page.mouse.down();
    await page.mouse.move(550,260);
    await page.mouse.up();
    await page.keyboard.down('w');
    await advance(.15,16);
    await page.keyboard.up('w');
    await advance(.1);
    await page.mouse.move(580,320);
    await page.mouse.down();
    await page.mouse.move(457,306);
    await page.mouse.up();
  };
  await walkToPilot(advance, true);
  await capture('pilot');
  const target=await pointAt(page,'Wreck log target');
  console.log('On foot',target,await canvas.getAttribute('data-deck-x'),await canvas.getAttribute('data-deck-z'));
  await expect(canvas).toHaveAttribute('data-discovery','seen');
  await page.mouse.click(target.x,target.y);
  await expect(canvas).toHaveAttribute('data-discovery','recovered');
  await expect(canvas).toHaveAttribute('data-goggles','missing');
  await expect(page.locator('#recovered-page')).toBeVisible();
  await expect(page.locator('#recovered-page .field-report-entry p')).toHaveText([...walker17Log]);
  await capture('page');
  await page.keyboard.press('Escape');
  // Keep pushing toward the cab beyond the point where the hull should stop us.
  await page.keyboard.down('w');
  await advance(.16,16);
  await page.keyboard.up('w');
  await advance(.1);
  const localZ=Number(await canvas.getAttribute('data-deck-z'));
  console.log('Cab collision, deck Z',localZ);
  expect(localZ).toBeGreaterThan(-9.5);
  expect(localZ).toBeLessThan(-8.5);
  await capture('hull-stop');
  await page.keyboard.press('j');
  await expect(page.locator('#open-recovered-page')).toBeVisible();
  await capture('record');
  await page.keyboard.press('Escape');
  await click('game-menu');
  await click('save-journey');
  const record=await saved(page);
  expect(record.journey.fieldLog?.recovered).toBe(true);
  await page.reload();
  await page.click('#continue-journey');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  await expect(canvas).toHaveAttribute('data-discovery','recovered');
  await page.keyboard.press('j');
  await page.click('#open-recovered-page');
  await expect(page.locator('#recovered-page')).toBeVisible();
  await expect(canvas).toHaveAttribute('data-goggles','missing');
  await page.keyboard.press('Escape');

  // Returning after reading only the journal leaves the goggles on the pilot.
  const restoredClock = await clock(page);
  await walkToPilot(restoredClock);
  const goggles = await pointAt(page, 'Wreck goggles target');
  const modelVisible = () => page.evaluate(() =>
    window.walkerModel!.parent!.getObjectByName('Pilot survey goggles')!.visible);
  expect(await modelVisible()).toBe(true);
  await expect(page.locator('#recover-equipment')).toBeVisible();
  await page.mouse.move(goggles.x, goggles.y);
  await expect(page.locator('#object-tag')).toHaveText('Pick up survey goggles');
  await capture('goggles-hover');
  await page.mouse.click(goggles.x, goggles.y);
  await expect(canvas).toHaveAttribute('data-goggles', 'broken');
  await expect(page.locator('.equipment-recovery')).toContainText('Out of calibration');
  await expect(page.locator('.equipment-recovery')).toContainText('calibrate them with Resonance');
  expect(await modelVisible()).toBe(false);
  await expect(page.locator('#recover-equipment')).toBeHidden();
  await capture('goggles-recovered');
  await page.setViewportSize({width:390,height:844});
  await expect(page.getByRole('button', {name:'Pack equipment'})).toBeInViewport();
  await capture('goggles-mobile');
  await page.getByRole('button', {name:'Pack equipment'}).click();
  await expect(page.locator('.equipment-recovery')).toBeHidden();
  await click('game-menu');
  await click('save-journey');
  expect((await saved(page)).journey.fieldLog?.condition?.goggles).toBe('broken');
  await page.reload();
  await page.click('#continue-journey');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  await expect(canvas).toHaveAttribute('data-goggles','broken');
  expect(await modelVisible()).toBe(false);
  expect(errors).toEqual([]);
});

test('old journeys, malformed logs and vehicle clearance',async()=>{
  const {parseSave}=await import('../src/saves');
  const {avoidWreck,WRECK,canWalkPastWreck,contactKnown,targetFor}=await import('../src/discovery');
  const old={version:1,id:'before',name:'Before',savedAt:0,journey:{
    pose:{x:0,z:0,yaw:0},distance:0,throttle:.29,arrived:false,stable:false,
    cabinLights:true,hour:15.5,flow:false,storm:0,headlights:0,battery:1,
    radio:{live:false,tune:1,volume:50},route:[{x:0,z:0}],prints:[]}};
  const upgraded = parseSave(JSON.stringify(old));
  expect(upgraded).toEqual({...old,journey:{...old.journey,basinVersion:2}});
  expect(parseSave(JSON.stringify(upgraded))).toEqual(upgraded);
  for (const fieldLog of [{seen:false,recovered:false,notes:'',flowersShown:'no'},{seen:true,recovered:false,notes:'',approachShown:'no'},{seen:false,recovered:false,notes:'',waypoint:'bogus'},{seen:false,recovered:true,notes:''},{seen:true,recovered:false,notes:'a'.repeat(1001)}]){
    expect(()=>parseSave(JSON.stringify({...old,journey:{...old.journey,fieldLog}}))).toThrow();
  }
  for(const waypoint of ['off','contact','oasis']) {
    const fieldLog={seen:false,recovered:false,notes:'',waypoint};
    expect(parseSave(JSON.stringify({...old,journey:{...old.journey,fieldLog}})).journey.fieldLog).toEqual(fieldLog);
  }
  const preRelay = {seen:false,recovered:false,notes:'',relayReceived:false,waypoint:'oasis'} as const;
  expect(contactKnown(preRelay)).toBe(false);
  expect(contactKnown({...preRelay, seen:true})).toBe(true);
  expect(contactKnown({...preRelay, waypoint:undefined})).toBe(true);
  expect(contactKnown({...preRelay, waypoint:'contact'})).toBe(true);
  expect(targetFor({...preRelay, waypoint:undefined})?.name).toBe('Possible contact');
  const start={x:0,z:0};
  const {walkOutside}=await import('../src/outside');
  for(const direction of [1,-1]) {
    let pos={x:2.8,z:direction*6};
    for(let i=0;i<100;i++) pos=walkOutside(pos.x,pos.z,-direction,0,0,.05,[],undefined,
      (x,z)=>canWalkPastWreck(WRECK.x+x,WRECK.z+z));
    expect(direction*pos.z).toBeGreaterThanOrEqual(1.75);
    expect(direction*pos.z).toBeLessThan(1.86);
  }
  expect(avoidWreck(start,{x:-100,z:0})).toEqual({x:-100,z:0});
  const stopped=avoidWreck({x:0,z:WRECK.z},{x:WRECK.x-60,z:WRECK.z});
  expect(stopped.x).toBeCloseTo(WRECK.x+9.5,3);
  expect(avoidWreck(stopped,{x:0,z:0})).toEqual(start);
  for(const [x,z] of [[0,0],[-3.55,0],[3.55,0],[0,1.27],[0,-1.27],[4.47,0],[0,1.64]]) {
    expect(canWalkPastWreck(WRECK.x+x,WRECK.z+z)).toBe(false);
  }
  for(const [x,z] of [[0,3.8],[3.7,2.1],[5,0],[-5,0]]) {
    expect(canWalkPastWreck(WRECK.x+x,WRECK.z+z)).toBe(true);
  }
});

test('the wall pushbutton explains the lock and works open and shut',async({page},info)=>{
  await page.setViewportSize({width:970,height:730});
  await start(page);
  const canvas=page.locator('#walker');
  const advance=await clock(page);
  const click=(id:string)=>page.locator('#'+id).evaluate((b:HTMLButtonElement)=>b.click());
  await click('stand');
  await advance(.4);
  await page.keyboard.down('w');
  await advance(.22,11);
  await page.keyboard.up('w');
  await advance(.1);
  await page.mouse.move(630,350);
  await page.mouse.down();
  await page.mouse.move(237,305);
  await page.mouse.up();
  async function press() {
    const p=await pointAt(page,'Side hatch pushbutton');
    const area=page.viewportSize()!;
    expect(p.x).toBeGreaterThan(0);
    expect(p.x).toBeLessThan(area.width);
    expect(p.y).toBeGreaterThan(0);
    expect(p.y).toBeLessThan(area.height);
    await page.mouse.click(p.x,p.y);
  }
  await page.screenshot({path:info.outputPath('wall.jpg'),quality:94});
  await press();
  await expect(canvas).toHaveAttribute('data-hatch','closed');
  await expect(page.getByText(/Stabilize to unlock the hatch/i).filter({visible:true}).first()).toBeVisible();
  await click('stabilize');
  await press();
  await advance(4);
  await expect(canvas).toHaveAttribute('data-hatch','open');
  await page.mouse.move(7,30);
  await page.screenshot({path:info.outputPath('open.jpg'),quality:94});
  await press();
  await advance(4);
  await expect(canvas).toHaveAttribute('data-hatch','closed');
  await page.setViewportSize({width:390,height:844});
  await advance(.3);
  // On portrait turn toward the wall control before pressing it.
  await page.mouse.move(245,400);
  await page.mouse.down();
  await page.mouse.move(133,400);
  await page.mouse.up();
  await page.screenshot({path:info.outputPath('hatch-phone.jpg'),quality:94});
  await press();
  await advance(4);
  await expect(canvas).toHaveAttribute('data-hatch','open');
  await page.screenshot({path:info.outputPath('hatch-phone-open.jpg'),quality:93});
  await press();
  await advance(4);
  await expect(canvas).toHaveAttribute('data-hatch','closed');
});

test('field trial imports at the wreck with the page still to find',async({page})=>{
  await page.goto(url);
  await page.click('#saved-journeys');
  await page.locator('#import-journey').setInputFiles(resolve('game-tests/fixtures/Walker-17-Approach.json'));
  await page.click('[data-save-action=load]');
  const canvas=page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  await expect(canvas).toHaveAttribute('data-stable','true');
  await expect(canvas).toHaveAttribute('data-discovery','seen');
  await page.keyboard.press('j');
  await expect(page.locator('#clipboard')).toBeVisible();
  await expect(page.locator('#open-recovered-page')).toBeHidden();
});

test('gyro follows both turns across north and restores the saved heading',async({page},info)=>{
  await start(page);
  const canvas=page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-gyro-bearing','000');
  const openGyro=async()=>{
    const p=await pointAt(page,'Gyrocompass face');
    await page.mouse.click(p.x,p.y);
    await expect(page.locator('#gyro-heading')).toBeVisible();
  };
  await page.screenshot({path:info.outputPath('gyro-day.jpg'),quality:95});
  await openGyro();
  await expect(page.locator('#gyro-heading')).toHaveText('Heading 000°');
  await page.keyboard.press('Escape');
  await expect(page.locator('#gyro-heading')).toBeHidden();
  const advance=await clock(page);
  const turn=async(key:string,duration:number)=>{
    await page.keyboard.down(key);
    await advance(duration);
    await page.keyboard.up(key);
    await advance(3);
    const yaw=Number(await canvas.getAttribute('data-heading'));
    const bearing=(Math.round(-yaw)%360+360)%360;
    await expect(canvas).toHaveAttribute('data-gyro-bearing',String(bearing).padStart(3,'0'));
    return bearing;
  };
  await page.keyboard.press('w');
  await advance(4);
  expect(await turn('a',6)).toBeGreaterThan(270);
  const right=await turn('d',15);
  expect(right).toBeGreaterThan(0);
  expect(right).toBeLessThan(90);
  await page.keyboard.press('s');
  await advance(8);
  const heading=await canvas.getAttribute('data-gyro-bearing');
  await page.keyboard.press('j');
  await advance(1);
  await expect(page.locator('#clipboard .chart-details')).toContainText('Heading '+heading+'°');
  await page.keyboard.press('Escape');
  await page.locator('#game-menu').evaluate((b:HTMLButtonElement)=>b.click());
  await page.locator('#save-journey').evaluate((b:HTMLButtonElement)=>b.click());
  await page.reload();
  await page.click('#continue-journey');
  await expect(canvas).toHaveAttribute('data-gyro-bearing',heading!,{timeout:60000});
  await openGyro();
  await expect(page.locator('#gyro-heading')).toHaveText('Heading '+heading+'°');
  await checkMarker(page);
  await page.screenshot({path:info.outputPath('gyro.jpg'),quality:95});
});

test('gyro points east at night',async({page},info)=>{
  await page.goto(url);
  const slot=JSON.parse(await readFile('game-tests/fixtures/Walker-17-Approach.json','utf8'));
  slot.journey.hour=23;
  slot.journey.pose.yaw=-Math.PI/2;
  await page.evaluate(({storage,slot})=>localStorage.setItem(storage,JSON.stringify([slot])),{storage,slot});
  await page.reload();
  await page.click('#continue-journey');
  await expect(page.locator('#walker')).toHaveAttribute('data-gyro-bearing','090',{timeout:60000});
  await page.screenshot({path:info.outputPath('gyro-night.jpg'),quality:95});
  const p=await pointAt(page,'Gyrocompass face');
  await page.mouse.click(p.x,p.y);
  await expect(page.locator('#gyro-heading')).toHaveText('Heading 090°');
  await expect(page.locator('#walker')).toHaveAttribute('data-gyro-target','070');
  await checkMarker(page);
  await page.screenshot({path:info.outputPath('gyro-east.jpg'),quality:95});
});

// Locate the turquoise ink on the actual instrument, including across north.
async function checkMarker(page:Page) {
  const result=await page.locator('.gyro-card').evaluate((dial:HTMLCanvasElement)=>{
    const {gyroTarget,gyroBearing}=document.querySelector<HTMLCanvasElement>('#walker')!.dataset;
    const angle=(Number(gyroTarget)-Number(gyroBearing))*Math.PI/180;
    const pixels=dial.getContext('2d')!.getImageData(0,0,128,128).data;
    let count=0, x=0, y=0;
    for(let i=0;i<pixels.length;i+=4) {
      if(pixels[i+1]-pixels[i]>30 && pixels[i+2]-pixels[i]>15 && pixels[i+3]>150) {
        count++;
        x+=(i/4)%128+.5;
        y+=Math.floor(i/512)+.5;
      }
    }
    return {count,error:count?Math.hypot(x/count-64-54*Math.sin(angle),y/count-64+54*Math.cos(angle)):null};
  });
  expect(result.count).toBeGreaterThan(3);
  expect(result.error).toBeLessThan(4);
}

test('tracked waypoint updates at rest, switches off and persists per journey',async({page},info)=>{
  await start(page);
  const canvas=page.locator('#walker');
  const selector=page.locator('#track-waypoint');
  await expect(canvas).toHaveAttribute('data-gyro-target','001');
  await page.keyboard.press('j');
  await expect(selector).toHaveValue('oasis');
  await expect(selector.locator('option[value=contact]')).toHaveCount(0);
  await selector.selectOption('off');
  await expect(canvas).toHaveAttribute('data-gyro-target','off');
  await page.keyboard.press('Escape');
  await page.keyboard.press('j');
  await expect(selector).toHaveValue('off');
  await selector.selectOption('oasis');
  await expect(canvas).toHaveAttribute('data-gyro-target','001');
  await page.screenshot({path:info.outputPath('tracking.jpg'),quality:95,timeout:60000});
  await page.keyboard.press('Escape');
  await page.click('#game-menu');
  await page.click('#save-journey');
  expect((await saved(page)).journey.fieldLog?.waypoint).toBe('oasis');
  await page.reload();
  await page.click('#continue-journey');
  await expect(canvas).toHaveAttribute('data-gyro-target','001',{timeout:60000});
  const p=await pointAt(page,'Gyrocompass face');
  await page.mouse.click(p.x,p.y);
  await expect(page.locator('#gyro-target')).toContainText(/Sirocco.*001°/);
  await checkMarker(page);
  await page.screenshot({path:info.outputPath('aligned.jpg'),quality:95});
});


async function loadTrial(page:Page,name:string,measure=false,full=false) {
  await page.goto(url+(measure?'&measure':''));
  const slot:Slot=JSON.parse(await readFile('game-tests/fixtures/Walker-'+name+'.json','utf8'));
  if(full) slot.journey.throttle=1;
  await page.evaluate(({storage,slot})=>localStorage.setItem(storage,JSON.stringify([slot])),{storage,slot});
  await page.reload();
  await page.click('#continue-journey');
  await expect(page.locator('#walker')).toHaveAttribute('data-ready','true',{timeout:60000});
}

test('the muted warning reveals an optional contact without changing the selected route', async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem('walker:game-settings:v1', JSON.stringify({ sound: false, volume: .5 }));
  });
  await start(page);
  const canvas = page.locator('#walker');
  const select = page.locator('#track-waypoint');
  const contact = select.locator('option[value=contact]');
  const advance = await clock(page);
  await page.keyboard.press('j');
  await expect(contact).toHaveCount(0);
  await expect(select).toHaveValue('oasis');
  await page.keyboard.press('Escape');

  const heading = await canvas.getAttribute('data-heading');
  const oasisBearing = await canvas.getAttribute('data-gyro-target');
  await page.keyboard.press('w');
  await advance(1, 14);
  await expect(canvas).toHaveAttribute('data-relay', 'received');
  await expect(canvas).toHaveAttribute('data-sound', 'off');
  await expect(canvas).toHaveAttribute('data-heading', heading!);
  await expect(canvas).toHaveAttribute('data-gyro-target', oasisBearing!);

  await page.keyboard.press('j');
  await expect(contact).toHaveText('Possible contact');
  await expect(select).toHaveValue('oasis');
  await select.selectOption('contact');
  await expect(canvas).not.toHaveAttribute('data-gyro-target', oasisBearing!);
  await page.keyboard.press('Escape');
  await page.click('#game-menu');
  await page.click('#save-journey');
  const log = (await saved(page)).journey.fieldLog;
  expect(log?.relayReceived).toBe(true);
  expect(log?.waypoint).toBe('contact');

  await page.reload();
  await page.click('#continue-journey');
  await expect(canvas).toHaveAttribute('data-ready', 'true', {timeout:60000});
  await page.keyboard.press('j');
  await expect(contact).toHaveText('Possible contact');
  await expect(select).toHaveValue('contact');
});

test('the ordinary crossing passes behind the ridge without forcing an encounter',async({page})=>{
  await start(page);
  const advance=await clock(page);
  const canvas=page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-gyro-target','001');
  await page.keyboard.press('w');
  await advance(650);
  expect(Number(await canvas.getAttribute('data-world-x'))).toBeLessThan(-195);
  await expect(canvas).toHaveAttribute('data-drive','walking');
  await expect(canvas).toHaveAttribute('data-discovery','signal');
  expect(await page.evaluate(()=>window.walkerModel!.parent!.getObjectByName('Buried survey walker')!.visible)).toBe(false);
});

test('first approach parks at full throttle, shows the wreck once and resumes',async({page},info)=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await loadTrial(page,'17-Beyond-the-Ridge',true,true);
  const canvas=page.locator('#walker');
  const advance=await clock(page);
  const click=(id:string)=>page.locator('#'+id).evaluate((b:HTMLButtonElement)=>b.click());
  const capture=async(name:string)=>{
    const metrics=JSON.parse((await canvas.getAttribute('data-frame-metrics'))!);
    console.log(name,JSON.stringify(metrics));
    await page.screenshot({path:info.outputPath(name+'.jpg'),quality:95});
  };
  await expect(canvas).toHaveAttribute('data-discovery','signal');
  const droneState=()=>page.evaluate(()=>{
    const drone=window.walkerDrone!;
    return {location:drone.craft.position.toArray(),phase:drone.snapshot.phase,charge:drone.snapshot.battery};
  });
  const docked=await droneState();
  await page.keyboard.press('w');
  await advance(7);
  await expect(page.locator('#orders-message')).toContainText('Move closer and stay aboard.');
  await expect(page.locator('#rear-objectives')).toHaveAttribute('data-alert', '');
  await expect(page.locator('#wreck-sighting')).toHaveCount(0);
  await capture('sighting');
  await page.keyboard.press('j');
  await expect(page.locator('#clipboard-record')).toContainText('launch the survey drone');
  await page.keyboard.press('Escape');
  await advance(47);
  await advance(.1);
  await expect(canvas).toHaveAttribute('data-drive','parked');
  await expect(canvas).toHaveAttribute('data-wreck-scene','playing');
  await expect(canvas).toHaveAttribute('data-arrived','false');
  const wreckGap=()=>canvas.evaluate(c=>Math.hypot(128+Number(c.getAttribute('data-world-x'))/1.5,
    60+Number(c.getAttribute('data-world-z'))/1.5));
  const gap=await wreckGap();
  expect(gap).toBeGreaterThan(15);
  expect(gap).toBeLessThanOrEqual(16.5);
  await expect(page.locator('#wreck-scene')).toHaveAttribute('data-shot','launch');
  await capture('dock');
  for (const key of ['i','j','t']) {
    await page.keyboard.press(key);
    await expect(page.locator('#instrument')).toBeHidden();
  }
  await page.keyboard.press('w');
  await expect(canvas).toHaveAttribute('data-drive','parked');
  await click('game-menu');
  await advance(10);
  await expect(canvas).toHaveAttribute('data-wreck-scene','playing');
  await click('resume-journey');
  for(const [name,dt] of [['lift',2.8],['chase',2.1],['bank',2.3],['wide',1.25],
      ['plate',2.5],['pilot-close',2.95],['hold',3.5]] as const) {
    await advance(dt);
    await expect(canvas).toHaveAttribute('data-wreck-scene','playing');
    await capture(name);
    const shot=name==='lift'?'launch':name==='chase'||name==='bank'?'chase':
      name==='wide'||name==='plate'?'flyby':'pilot';
    await expect(page.locator('#wreck-scene')).toHaveAttribute('data-shot',shot);
    if(name==='lift') expect((await droneState()).location[1]-docked.location[1]).toBeGreaterThan(.3);
  }
  await advance(1.2);
  const restored=await droneState();
  expect(restored.phase).toBe('docked');
  expect(restored.location).toEqual(docked.location);
  expect(restored.charge).toBeCloseTo(docked.charge,3);
  await expect(canvas).toHaveAttribute('data-wreck-scene','complete');
  await expect(canvas).toHaveAttribute('data-camera','cockpit');
  await capture('returned');
  await expect(page.locator('#orders-message')).not.toContainText('Move closer and stay aboard.');
  await page.keyboard.press('j');
  await expect(page.locator('#clipboard-record')).toContainText('exposed cab');
  await page.keyboard.press('Escape');
  await click('game-menu');
  await click('save-journey');
  expect((await saved(page)).journey.fieldLog?.approachShown).toBe(true);
  await page.reload();
  await page.click('#continue-journey');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  const again=await clock(page);
  await page.keyboard.press('w');
  for(let i=0;i<16;i++) {
    await again(.25, 20);
    await expect(canvas).not.toHaveAttribute('data-wreck-scene','playing');
    await expect(canvas).toHaveAttribute('data-drive','walking');
    expect(await wreckGap()).toBeGreaterThanOrEqual(9.49);
  }
  expect(await wreckGap()).toBeGreaterThan(13);
  expect(Number(await canvas.getAttribute('data-world-x'))/1.5).toBeLessThan(-128);
});

test('course hold parks for the wreck and skip restores the deck',async({page},info)=>{
  await page.setViewportSize({width:390,height:844});
  await loadTrial(page,'17-Beyond-the-Ridge');
  const canvas=page.locator('#walker');
  const advance=await clock(page);
  await page.keyboard.press('w');
  await advance(2);
  await page.locator('#stand').evaluate((b:HTMLButtonElement)=>b.click());
  await advance(1);
  const view=await canvas.getAttribute('data-camera');
  expect(view).not.toBe('cockpit');
  await advance(60);
  await advance(.1);
  await expect(canvas).toHaveAttribute('data-drive','parked');
  await expect(canvas).toHaveAttribute('data-wreck-scene','playing');
  await page.screenshot({path:info.outputPath('reduced.jpg'),quality:92});
  await page.locator('#skip-wreck-scene').evaluate((b:HTMLButtonElement)=>b.click());
  await advance(.1);
  await expect(canvas).toHaveAttribute('data-wreck-scene','complete');
  await expect(canvas).toHaveAttribute('data-camera',view!);
});

test('blood blossoms in the lee are explorable on foot',async({page},info)=>{
  await page.setViewportSize({width:1040,height:690});
  await loadTrial(page,'In-the-Lee',true);
  const canvas=page.locator('#walker');
  const advance=await clock(page);
  const click=(id:string)=>page.locator('#'+id).evaluate((b:HTMLButtonElement)=>b.click());
  const capture=async(name:string)=>{
    const metrics=JSON.parse((await canvas.getAttribute('data-frame-metrics'))!);
    console.log(name,JSON.stringify(metrics));
    await page.screenshot({path:info.outputPath(name+'.jpg'),quality:96});
  };
  await click('stand');
  await advance(.4);
  await page.keyboard.down('w');
  await advance(.22,11);
  await page.keyboard.up('w');
  await advance(.1);
  await click('hatch-toggle');
  await advance(5);
  await click('descend');
  await advance(4);
  await expect(canvas).toHaveAttribute('data-camera','outside');
  await page.mouse.move(900,320);
  await page.mouse.down();
  await page.mouse.move(115,231);
  await page.mouse.up();
  await advance(.1);
  await capture('flowers');
  const patch=await page.evaluate(()=>{
    const scene=window.walkerModel!.parent!;
    const bed=scene.getObjectByName('Blood blossoms')!;
    const sand=scene.getObjectByName('Salt and wind-sculpted dunes') as unknown as {material:{blossomPigment?:{name:string}}};
    return {visible:bed.visible, pigment:sand.material.blossomPigment?.name};
  });
  expect(patch.visible).toBe(true);
  expect(patch.pigment).toContain('pigment');
  const image=PNG.sync.read(await page.screenshot());
  let scarlet=0;
  for(let i=0;i<image.data.length;i+=4) {
    const r=image.data[i],g=image.data[i+1],b=image.data[i+2];
    if(r>106 && r>g*2.5 && r>b*1.8) scarlet++;
  }
  expect(scarlet/(image.width*image.height)).toBeGreaterThan(.12);
  await page.keyboard.down('w');
  await advance(.15,13);
  await page.keyboard.up('w');
  await advance(.1);
  await page.mouse.move(450,400);
  await page.mouse.down();
  await page.mouse.move(482,325);
  await page.mouse.up();
  await advance(.1);
  await capture('petals');
  await page.keyboard.down('w');
  await advance(.15,14);
  await page.keyboard.up('w');
  await advance(.1);
  expect(Number(await canvas.getAttribute('data-deck-z'))).toBeLessThan(-10);
  await expect(canvas).not.toHaveAttribute('data-wreck-scene','playing');
  await capture('stain');
});


test('a glancing pass shows blossoms without interrupting drive',async({page},info)=>{
  await page.goto(url+'&measure');
  const slot:Slot=JSON.parse(await readFile('game-tests/fixtures/Walker-In-the-Lee.json','utf8'));
  Object.assign(slot.journey,{pose:{x:-221,z:-94,yaw:0},stable:false,throttle:1});
  await page.evaluate(({storage,slot})=>localStorage.setItem(storage,JSON.stringify([slot])),{storage,slot});
  await page.reload();
  await page.click('#continue-journey');
  const canvas=page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  const advance=await clock(page);
  await page.keyboard.press('w');
  await advance(3);
  console.log('cockpit',await canvas.getAttribute('data-frame-metrics'));
  await page.screenshot({path:info.outputPath('ridge.jpg'),quality:94});
  await advance(17);
  await expect(page.locator('#orders-message')).toContainText('Blood blossoms sighted.');
  await expect(page.locator('#flower-survey-hint')).toHaveCount(0);
  await page.screenshot({path:info.outputPath('lee.jpg'),quality:95});
  await advance(49);
  await expect(canvas).toHaveAttribute('data-drive','walking');
  expect(Number(await canvas.getAttribute('data-world-x'))).toBeLessThan(-369);
});


test('escape during drone launch restores the roof and pilot controls',async({page},info)=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.setViewportSize({width:390,height:844});
  await loadTrial(page,'17-Beyond-the-Ridge');
  const canvas=page.locator('#walker');
  const position=()=>page.evaluate(()=>window.walkerDrone!.craft.position.toArray());
  const dock=await position();
  const advance=await clock(page);
  await page.keyboard.press('w');
  await advance(60);
  await advance(3);
  await expect(canvas).toHaveAttribute('data-wreck-scene','playing');
  await page.screenshot({path:info.outputPath('portrait-lift.jpg'),quality:94});
  await page.keyboard.press('Escape');
  await advance(.1);
  await expect(canvas).toHaveAttribute('data-wreck-scene','complete');
  expect(await position()).toEqual(dock);
  await expect(page.locator('#resume-journey')).toBeHidden();
  await page.keyboard.press('j');
  await expect(page.locator('#clipboard')).toBeVisible();
});

for (const flowers of [true,false]) {
  test('rear drone survey at '+(flowers?'the flowers':'Walker 17'),async({page},info)=>{
    test.setTimeout(300_000);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await loadTrial(page,flowers?'In-the-Lee':'17-Approach',true);
    const canvas=page.locator('#walker');
    const state=await canvas.getAttribute('data-discovery');
    const advance=await clock(page);
    const click=(id:string)=>page.locator('#'+id).evaluate((b:HTMLButtonElement)=>b.click());
    const capture=async(name:string)=>{
      console.log(name,await canvas.getAttribute('data-frame-metrics'));
      await page.screenshot({path:info.outputPath(name+'.jpg'),quality:94,timeout:60000});
    };
    await click('stand');
    await advance(.25);
    await page.keyboard.down('w');
    await advance(.22,23);
    await page.keyboard.up('w');
    await advance(.1);
    await expect(page.locator('#rear-monitor')).toHaveCSS('clip-path', 'inset(50%)');
    await click('rear-monitor');
    await advance(.5);
    await click('drone-tab');
    const survey=page.locator('#drone-survey');
    await expect(survey).toBeVisible();
    await expect(survey).toBeEnabled();
    await expect(survey).toContainText(flowers?/blossom/i:/17/);
    if(flowers) {
      await capture('monitor');
      await page.setViewportSize({width:390,height:844});
      await advance(.2);
      await expect(survey).toBeInViewport({ratio:.96});
      await capture('phone-panel');
      await page.setViewportSize({width:1152,height:820});
      await advance(.2);
    }
    await click('drone-survey');
    await advance(2.75);
    await expect(canvas).toHaveAttribute('data-wreck-scene','playing');
    if(flowers) {
      await capture('flower-lift');
      await advance(3.8);
      await capture('flower-bank');
      await advance(1.7);
      await capture('meadow');
      await advance(2.8);
      await capture('sweep');
      await advance(4);
      await capture('bloom-hold');
      await expect(page.locator('#wreck-scene')).toHaveAttribute('data-shot','flowers');
      await advance(4);
    } else {
      await page.keyboard.press('Escape');
      await advance(.1);
    }
    await expect(canvas).toHaveAttribute('data-wreck-scene','complete');
    await expect(canvas).toHaveAttribute('data-camera','monitor');
    await expect(canvas).toHaveAttribute('data-discovery',state!);
    await expect(survey).toBeVisible();
    await expect(page.locator('#drone-panel')).toBeVisible();
    await click('drone-survey');
    await advance(1);
    await expect(canvas).toHaveAttribute('data-wreck-scene','playing');
    await click('skip-wreck-scene');
    await advance(.2);
    await expect(canvas).toHaveAttribute('data-wreck-scene','complete');
  });
}

test('new journey radio starts at half and a saved zero stays off',async({page},info)=>{
  await start(page);
  const receiver=async()=>{
    await page.click('#inspect');
    await page.getByRole('button',{name:'Radio',exact:true}).click();
    return page.getByRole('slider',{name:'Volume',exact:true});
  };
  expect((await saved(page)).journey.radio.volume).toBe(50);
  const volume=await receiver();
  await expect(volume).toHaveValue('50');
  await page.screenshot({path:info.outputPath('receiver.jpg'),quality:93});
  await volume.press('Home');
  await expect(volume).toHaveValue('0');
  await page.keyboard.press('Escape');
  await page.click('#game-menu');
  await page.click('#save-journey');
  expect((await saved(page)).journey.radio.volume).toBe(0);
  await page.reload();
  await page.click('#continue-journey');
  await expect(page.locator('#walker')).toHaveAttribute('data-ready','true',{timeout:60000});
  await expect(await receiver()).toHaveValue('0');
});

test('chart and physical paper follow right and left turns with north to the right',async({page},info)=>{
  await start(page);
  const canvas=page.locator('#walker');
  const advance=await clock(page);
  await page.evaluate(()=>{
    const proto=CanvasRenderingContext2D.prototype;
    const rotate=proto.rotate;
    proto.rotate=function(angle){
      if(this.canvas.classList.contains('cab-chart')){
        this.canvas.dataset.pointer=String(angle);
        this.canvas.dataset.arrowY=String(this.getTransform().f);
      }
      rotate.call(this,angle);
    };
  });
  await page.keyboard.press('w');
  await advance(3);
  for (const [turn,duration,side] of [['d',10,1],['a',21,-1]] as const){
    await page.keyboard.down(turn);
    await advance(duration);
    await page.keyboard.up(turn);
    await advance(110);
    await page.keyboard.press('j');
    const chart=page.locator('#clipboard canvas.cab-chart');
    const angle=Number(await chart.getAttribute('data-pointer'));
    const y=Number(await chart.getAttribute('data-arrow-y'));
    const worldZ=Number(await canvas.getAttribute('data-world-z'));
    expect(angle*side).toBeGreaterThan(.25);
    expect(angle*180/Math.PI).toBeCloseTo(-Number(await canvas.getAttribute('data-heading')),2);
    // The 701-unit departure chart is now width-limited by the distant oasis.
    const pixelsPerUnit = Math.min(440 / 701, 144 / 194);
    expect(y).toBeCloseTo(137-worldZ/1.5*pixelsPerUnit,2);
    if(side===1) expect(y).toBeGreaterThan(141);
    const samePaper=await page.evaluate(()=>{
      const paper=window.walkerModel!.getObjectByName('Paper survey chart') as unknown as {material:{map:{image:HTMLCanvasElement}}};
      return paper.material.map.image===document.querySelector('#clipboard .cab-chart');
    });
    expect(samePaper).toBe(true);
    await page.screenshot({path:info.outputPath('turn-'+turn+'.jpg'),quality:96});
    await page.keyboard.press('Escape');
  }
});

test('cockpit and deck damp engine, servo and footfall levels under course hold',async({page})=>{
  await page.addInitScript(()=>{
    const record=(kind:string,level:number)=>{
      const view=document.querySelector<HTMLCanvasElement>('#walker')?.dataset.camera;
      if(!view)return;
      const key=view+kind;
      const data=document.documentElement.dataset;
      data[key]=[...new Set([...(data[key]||'').split(','),level.toFixed(3)])].join(',');
    };
    const target=AudioParam.prototype.setTargetAtTime;
    AudioParam.prototype.setTargetAtTime=function(value,time,constant){
      if(constant===.14) record('Engine',value);
      if(constant===.08) record('Hydraulics',value);
      return target.call(this,value,time,constant);
    };
    const connect=AudioNode.prototype.connect;
    AudioNode.prototype.connect=new Proxy(connect,{apply(fn,node,args){
      if(node instanceof GainNode && args[0] instanceof StereoPannerNode) record('Leg',node.gain.value);
      return Reflect.apply(fn,node,args);
    }});
  });
  await start(page);
  const canvas=page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-audio-state','running',{timeout:30000});
  const advance=await clock(page);
  await advance(.15,2);
  await expect(page.locator("html")).toHaveAttribute("data-cockpit-engine", /\d/);
  const idle=await page.evaluate(()=>document.documentElement.dataset.cockpitEngine);
  expect(idle?.split(',').map(Number)).toContain(Number(((1.14 + .11 * .025) * .68).toFixed(3)));
  await page.keyboard.press('w');
  await advance(.18,32);
  await page.locator('#stand').evaluate((b:HTMLButtonElement)=>b.click());
  await advance(.18,32);
  const levels=await page.evaluate(()=>({...document.documentElement.dataset}));
  for(const [view,factor] of [['cockpit',.68],['deck',.85]] as const){
    const values=(kind:string)=>(levels[view+kind]??'').split(',').filter(Boolean).map(Number);
    const legs=values('Leg');
    const engine=values('Engine').filter(value=>value>.7);
    const hydraulic=values('Hydraulics').filter(value=>value>0 && value<.06);
    console.log(view,{legs,engine:Math.max(...engine),hydraulic:Math.max(...hydraulic)});
    expect(legs).toContain(Number((.94*factor).toFixed(3)));
    expect(legs).toContain(Number((.61*factor).toFixed(3)));
    expect(Math.max(...engine)).toBeGreaterThan(1.14*factor);
    expect(Math.max(...engine)).toBeLessThan(1.36*factor);
    expect(Math.max(...hydraulic)).toBeGreaterThan(.01);
  }
});

test('personal waypoints reject malformed records and round-trip within save limits',async()=>{
  const {parseSave}=await import('../src/saves');
  const slot=JSON.parse(await readFile('game-tests/fixtures/Walker-In-the-Lee.json','utf8'));
  const field=slot.journey.fieldLog;
  const pin={id:1,x:-245,z:-93,name:'Blood blossoms',notes:'Red sand'};
  field.waypoint='pin:1';
  for(const pins of [[],[pin,pin],[{...pin,z:1e9}],[{...pin,id:2}],[{...pin,name:'a'.repeat(33)}],[{...pin,notes:'x'.repeat(301)}]]){
    field.pins=pins;
    expect(()=>parseSave(JSON.stringify(slot))).toThrow();
  }
  field.pins=Array.from({length:12},(_,i)=>({...pin,id:i+1,notes:'花'.repeat(300)}));
  slot.journey.route=Array.from({length:1200},(_,i)=>({x:i*Math.PI,z:-i*Math.E}));
  expect(parseSave(JSON.stringify(slot)).journey.fieldLog).toEqual({
    ...field,
    // Recovered journals in legacy journeys also restore the uncalibrated goggles.
    condition: { faults: [], wear: 0, exposure: 0, stormRisk: 0, lastStrike: -1, goggles: 'broken' },
  });
});

test('personal waypoints at the flowers keep separate notes on foot and aboard',async({page},info)=>{
  await loadTrial(page,'In-the-Lee');
  const canvas=page.locator('#walker');
  const select=page.locator('#track-waypoint');
  const name=page.locator('#waypoint-name');
  const notes=page.locator('#waypoint-notes');
  await page.keyboard.press('j');
  await page.fill('#field-notes','Long crossing');
  await page.click('#mark-waypoint');
  await expect(select).toHaveValue('pin:1');
  await expect(name).toHaveValue(/Blood blossoms/i);
  await notes.fill('Red dust under every petal.');
  await page.screenshot({path:info.outputPath('blossom-mark.jpg'),quality:96});
  await page.keyboard.press('Escape');
  const advance=await clock(page);
  const click=(id:string)=>page.locator('#'+id).evaluate((b:HTMLButtonElement)=>b.click());
  await click('stand');
  await advance(.4);
  await page.keyboard.down('w');
  await advance(.22,11);
  await page.keyboard.up('w');
  await advance(.1);
  await click('hatch-toggle');
  await advance(5);
  await click('descend');
  await advance(4);
  await expect(canvas).toHaveAttribute('data-camera','outside');
  await page.keyboard.press('j');
  await click('mark-waypoint');
  await expect(select).toHaveValue('pin:2');
  await name.evaluate((el:HTMLInputElement)=>{el.value='Lower bank';el.dispatchEvent(new Event('input'));});
  await notes.evaluate((el:HTMLTextAreaElement)=>{el.value='Boot prints';el.dispatchEvent(new Event('input'));});
  await page.keyboard.press('Escape');
  await click('game-menu');
  await click('save-journey');
  const log=(await saved(page)).journey.fieldLog!;
  expect(log.notes).toBe('Long crossing');
  expect(log.waypoint).toBe('pin:2');
  const [first,second]=log.pins!;
  expect(first).toMatchObject({x:-245,z:-93,notes:'Red dust under every petal.'});
  expect(second).toMatchObject({name:'Lower bank',notes:'Boot prints'});
  expect(Math.hypot(second.x-first.x,second.z-first.z)).toBeGreaterThan(2);
  await page.reload();
  await page.click('#saved-journeys');
  const download=page.waitForEvent('download');
  await page.click('[data-save-action=export]');
  const copy=await readFile(await (await download).path());
  expect(JSON.parse(copy.toString()).journey.fieldLog).toEqual(log);
  await page.locator('#import-journey').setInputFiles({name:'meadow.json',mimeType:'application/json',buffer:copy});
  await expect(page.locator('[data-slot-id]')).toHaveCount(2);
  await page.reload();
  await page.click('#continue-journey');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  const {bearingTo}=await import('../src/discovery');
  await expect(canvas).toHaveAttribute('data-gyro-target',String(bearingTo(first,second)).padStart(3,'0'));
  await page.keyboard.press('j');
  await expect(notes).toHaveValue('Boot prints');
  await select.selectOption('pin:1');
  await expect(notes).toHaveValue('Red dust under every petal.');
  await page.setViewportSize({width:390,height:844});
  await expect(name).toBeVisible();
  expect(await page.locator('#clipboard').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({path:info.outputPath('mark-portrait.jpg'),quality:94});
  await page.click('#delete-waypoint');
  await page.click('#confirm-delete-waypoint');
  await expect(select.locator('option[value="pin:1"]')).toHaveCount(0);
  await select.selectOption('oasis');
  await expect(page.locator('#field-notes')).toHaveValue('Long crossing');
  await select.selectOption('pin:2');
  await expect(notes).toHaveValue('Boot prints');
});

for(const key of ['a','d','legacy']) {
  test('Walker 17 departure keeps moving · '+key,async({page})=>{
    const slot:Slot=JSON.parse(await readFile('game-tests/fixtures/Walker-17-Beyond-the-Ridge.json','utf8'));
    const legacy=key==='legacy';
    Object.assign(slot.journey,{pose:{x:-128+(legacy?9.5:16),z:-60,yaw:0},throttle:1,
      fieldLog:{seen:true,recovered:false,notes:'',approachShown:true}});
    await page.goto(url);
    await page.evaluate(({storage,slot})=>localStorage.setItem(storage,JSON.stringify([slot])),{storage,slot});
    await page.reload();
    await page.click('#continue-journey');
    const canvas=page.locator('#walker');
    await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
    const advance=await clock(page);
    await page.keyboard.press('w');
    if(!legacy)await page.keyboard.down(key);
    await advance(.2,90);
    if(!legacy) {
      await page.keyboard.up(key);
      expect(Number(await canvas.getAttribute('data-heading'))*(key==='a'?1:-1)).toBeGreaterThan(65);
    }
    await advance(.25,140);
    await expect(canvas).toHaveAttribute('data-drive','walking');
    await expect(canvas).not.toHaveAttribute('data-wreck-scene','playing');
    const x=Number(await canvas.getAttribute('data-world-x'))/1.5;
    const z=Number(await canvas.getAttribute('data-world-z'))/1.5;
    expect(Math.hypot(x+128,z+60)).toBeGreaterThan(16);
  });
}

for(const site of ['flowers','oasis']) {
  test('first automatic flyby · '+site,async({page},info)=>{
    await page.emulateMedia({reducedMotion:'no-preference'});
    if(site==='flowers')await page.setViewportSize({width:390,height:844});
    await loadTrial(page,site==='flowers'?'First-Bloom':'Sirocco',true);
    const canvas=page.locator('#walker');
    const advance=await clock(page);
    await page.keyboard.press('w');
    await advance(75);
    await advance(.1);
    await expect(canvas).toHaveAttribute('data-drive','parked');
    await expect(canvas).toHaveAttribute('data-wreck-scene','playing');
    await expect(page.locator('#wreck-scene')).toHaveAttribute('data-site',site);
    for(const [shot,dt] of [['launch',2],['pass',7],['reveal',7]] as const) {
      await advance(dt);
      console.log(site,shot,await canvas.getAttribute('data-frame-metrics'));
      await page.screenshot({path:info.outputPath(site+'-'+shot+'.jpg'),quality:93});
    }
    await page.keyboard.press('Escape');
    await advance(.1);
    await expect(canvas).toHaveAttribute('data-wreck-scene','complete');
    await expect(canvas).toHaveAttribute('data-camera','cockpit');
    await page.locator('#game-menu').evaluate((b:HTMLButtonElement)=>b.click());
    await page.locator('#save-journey').evaluate((b:HTMLButtonElement)=>b.click());
    const journey=(await saved(page)).journey;
    if(site==='flowers')expect(journey.fieldLog?.flowersShown).toBe(true);
    else expect(journey.arrived).toBe(true);
    await page.reload();
    await page.click('#continue-journey');
    await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
    const again=await clock(page);
    if (site === 'oasis') {
      await expect(canvas).toHaveAttribute('data-arrived','true');
      await expect(canvas).toHaveAttribute('data-drive','parked');
    }
    await page.keyboard.press('w');
    await again(45);
    await expect(canvas).not.toHaveAttribute('data-wreck-scene','playing');
    // A deliberate Walk command leaves the berth without repeating the flyby.
    await expect(canvas).toHaveAttribute('data-drive','walking');
  });
}

test('another hollow can be discovered first and remains quiet after a previous survey',async({page},info)=>{
  const slot:Slot=JSON.parse(await readFile('game-tests/fixtures/Walker-First-Bloom.json','utf8'));
  for(const shown of [false,true]) {
    slot.journey.pose={x:-326,z:121,yaw:0};
    slot.journey.fieldLog!.flowersShown=shown;
    await page.goto(url+'&measure');
    await page.evaluate(({storage,slot})=>localStorage.setItem(storage,JSON.stringify([slot])),{storage,slot});
    await page.reload();
    await page.click('#continue-journey');
    const canvas=page.locator('#walker');
    await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
    const advance=await clock(page);
    await page.keyboard.press('w');
    await advance(64);
    await advance(.1);
    if(shown) {
      await expect(canvas).toHaveAttribute('data-drive','walking');
      await expect(canvas).not.toHaveAttribute('data-wreck-scene','playing');
    } else {
      await expect(canvas).toHaveAttribute('data-drive','parked');
      await expect(page.locator('#wreck-scene')).toHaveAttribute('data-site','flowers');
      console.log('other-hollow',await canvas.getAttribute('data-frame-metrics'));
      await page.screenshot({path:info.outputPath('other-hollow.jpg'),quality:95});
      await advance(6);
      await expect(canvas).toHaveAttribute('data-wreck-scene','complete');
    }
  }
});

import { boardPilotSeat } from './embark';
import { expect, test } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import type { Slot } from '../src/saves';

const url = pathToFileURL(resolve('dist-game/Walker-Game.html')).href;
const key = 'the-long-crossing.journeys.v1';
const slot: Slot = { version:1, id:'abc', savedAt:1710000000000, name:'Salt Road',
  journey:{pose:{x:-100,z:8,yaw:-.23},distance:101,throttle:.74,arrived:false,stable:false,
    cabinLights:true,hour:23,flow:false,storm:0,headlights:.5,battery:.56,
    radio:{live:false,tune:2,volume:45},route:[{x:0,z:0},{x:-100,z:8}],prints:[]} };

test('portable slots preserve existing journeys and reject malformed imports', async ({page})=>{
  await page.goto(url);
  await expect(page.locator('#continue-journey')).toBeHidden();
  await expect(page.locator('#game-title')).toHaveAttribute('data-light','day');
  await page.click('#saved-journeys');
  const upload = (data:string)=>page.locator('#import-journey').setInputFiles({
    name:'road.json', mimeType:'application/json',buffer:Buffer.from(data)});
  await upload(JSON.stringify(slot));
  const rows=page.locator('[data-slot-id]');
  await expect(rows).toHaveCount(1);
  const download = page.waitForEvent('download');
  await page.click('[data-save-action=export]');
  const copy=await readFile(await (await download).path(),'utf8');
  expect(JSON.parse(copy)).toEqual({...slot,journey:{...slot.journey,basinVersion:2}});
  await upload(copy);
  await expect(rows).toHaveCount(2);
  await upload('{"version":2}');
  await expect(page.locator('#game-dialog')).toContainText('not a supported');
  await expect(rows).toHaveCount(2);
  await rows.last().locator('[data-save-action=delete]').click();
  await page.click('#confirm-delete-journey');
  await expect(rows).toHaveCount(1);
  await page.click('[data-save-action=rename]');
  await page.fill('#journey-name','Night Watch');
  await page.click('#start-journey');
  await expect(rows).toContainText('Night Watch');
  await page.reload();
  await expect(page.locator('#game-title')).toHaveAttribute('data-light','night');
  await expect(page.locator('#game-title')).toContainText('Night Watch');
});

test('a moving crossing pauses, saves and resumes parked in a developer-set storm',async ({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:850,height:650});
  await page.goto(url + '?dev=1');
  await page.click('#new-journey');
  await page.fill('#journey-name','Long test');
  await page.click('#start-journey');
  await boardPilotSeat(page);
  const canvas=page.locator('#walker');
  const ready=()=>expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  await ready();
  await expect(page.locator('#game-title')).toBeHidden();
  await expect(canvas).toHaveAttribute('data-camera','cockpit');
  await page.keyboard.press('t');
  await page.click('[data-time="23"]');
  await page.locator('#storm').focus();
  await page.keyboard.press('End');
  await page.keyboard.press('Escape');
  await page.locator('#throttle').evaluate((el:HTMLInputElement)=>{
    el.value='78';el.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await page.keyboard.press('w');
  const travel=async()=>Number(await canvas.getAttribute('data-travel'));
  await expect.poll(travel,{timeout:50000}).toBeGreaterThan(.4);
  await page.keyboard.press('Escape');
  await expect(page.locator('#resume-journey')).toBeVisible();
  const paused=await travel();
  await page.waitForTimeout(600);
  expect(await travel()).toBe(paused);
  await page.click('#resume-journey');
  await expect.poll(travel,{timeout:30000}).toBeGreaterThan(paused);
  await page.click('#game-menu');
  await page.click('#save-journey');
  const read=async ():Promise<Slot>=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!)[0],key);
  const before=await read();
  expect(before.journey.distance).toBeGreaterThan(paused);
  expect(before.journey.throttle).toBeCloseTo(.78);
  await page.click('#return-to-title');
  await expect(page.locator('#game-title')).toHaveAttribute('data-light','night');
  await expect(page.locator('#game-title')).toHaveAttribute('data-weather','sandstorm');
  await page.reload();
  await page.click('#continue-journey');
  await ready();
  await expect(canvas).toHaveAttribute('data-drive','parked');
  await expect(canvas).toHaveAttribute('data-storm','1');
  await expect(canvas).toHaveAttribute('data-hour','23.000');
  await page.click('#game-menu');
  const after=await read();
  expect(after.id).toBe(before.id);
  expect(after.journey.distance).toBeCloseTo(before.journey.distance,3);
  expect(after.journey.pose).toEqual(before.journey.pose);
  expect(after.journey.throttle).toBeCloseTo(.78);
  expect(after.journey.prints).toEqual(before.journey.prints);
  expect(after.journey.route).toEqual(before.journey.route);
  expect(errors).toEqual([]);
});

test('unavailable storage shows recovery instructions and a full list preserves every slot',async ({page})=>{
  await page.goto(url);
  await page.evaluate(({key,slot})=>localStorage.setItem(key,JSON.stringify(
    Array.from({length:12},(_,i)=>({...slot,id:String(i)})))),{key,slot});
  await page.reload();
  await page.click('#new-journey');
  await page.click('#start-journey');
  await expect(page.locator('#game-dialog')).toContainText('save list is full');
  await page.keyboard.press('Escape');
  await page.click('#saved-journeys');
  await expect(page.locator('[data-slot-id]')).toHaveCount(12);
  await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{
    get(){throw new DOMException('Blocked','SecurityError');}
  }));
  await page.reload();
  await page.click('#new-journey');
  await expect(page.locator('#game-dialog')).toContainText('Export a save');
});

test('Inspect and the physical lever control drive, throttle and stabilizer interlocks',async ({page},info)=>{
  test.setTimeout(240_000);
  await page.setViewportSize({width:1024,height:768});
  await page.goto(url+'?export');
  await page.click('#new-journey');
  await page.click('#start-journey');
  await boardPilotSeat(page);
  const canvas=page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  const control=page.locator('#pilot-drive');
  const handle=()=>page.evaluate(()=>{
    const gait=window.walkerGait!;
    const lever=window.walkerModel!.getObjectByName('Throttle lever')!;
    const world=lever.localToWorld(lever.position.clone().set(-.07,.255,-.053));
    const screen=world.project(gait.camera),rect=gait.renderer.domElement.getBoundingClientRect();
    return {x:rect.left+(screen.x+1)*rect.width/2,y:rect.top+(1-screen.y)*rect.height/2};
  });
  await expect(page.locator('#stand')).toBeInViewport();
  const walk=page.locator('#walk-toggle');
  const driveAngle=()=>page.evaluate(()=>window.walkerModel!.getObjectByName('Drive toggle lever')!.rotation.z);
  await expect(walk).toBeHidden();
  await expect(page.locator('#stand')).toBeInViewport();
  await page.screenshot({path:info.outputPath('seat.jpg'),quality:90});
  const knob=await handle();
  await page.mouse.click(knob.x,knob.y);
  await expect(control).toHaveText('Walk');
  await page.keyboard.press('Escape');
  await page.mouse.move(knob.x,knob.y);
  await page.mouse.down();
  await page.mouse.move(knob.x,knob.y-53,{steps:2});
  await page.mouse.up();
  await expect(page.locator('#instrument')).toBeHidden();
  expect(Number(await page.inputValue('#throttle'))).toBeGreaterThan(35);
  await page.click('#inspect');
  await expect(page.locator('#pilot-throttle')).toHaveValue(await page.inputValue('#throttle'));
  await page.locator('#pilot-throttle').focus();
  await page.keyboard.press('End');
  await expect(page.locator('#throttle')).toHaveValue('100');
  await page.screenshot({path:info.outputPath('station.jpg'),quality:90});
  await control.click();
  await expect(canvas).toHaveAttribute('data-drive','walking');
  await expect(control).toHaveText('Park');
  await expect(page.locator('#instrument').getByRole('button',{name:'Stabilize',exact:true})).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(walk).toBeHidden();
  expect(await driveAngle()).toBeGreaterThan(0);
  await expect(walk).toHaveText('Park');
  await page.click('#stand');
  await expect(canvas).toHaveAttribute('data-autopilot','on');
  await page.click('#sit');
  await expect(canvas).toHaveAttribute('data-camera','cockpit');
  await page.click('#inspect');
  await control.click();
  await expect(canvas).toHaveAttribute('data-drive','parked',{timeout:45000});
  await expect(control).toHaveText('Walk');
  await page.keyboard.press('Escape');
  await page.keyboard.press('h');
  await page.click('#inspect');
  await page.locator('#instrument').getByRole('button',{name:'Stabilize',exact:true}).click();
  await page.click('#inspect');
  await expect(control).toBeDisabled();
  await expect(page.locator('#instrument')).toContainText(/release stabilizers to walk/i);
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:info.outputPath('station-phone.jpg'),quality:90});
  await expect(control).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(page.locator('#instrument')).toBeHidden();
  await page.click('#stand');
  await page.click('#sit');
  await page.keyboard.press('h');
  await expect(walk).toBeHidden();
  expect(await driveAngle()).toBeLessThan(0);
  await expect(walk).toBeDisabled();
  await page.screenshot({path:info.outputPath('seat-phone.jpg'),quality:90});
  await page.click('#stand');
  await expect(page.locator('#sit')).toBeInViewport();
  await page.screenshot({path:info.outputPath('reseat-phone.jpg'),quality:90});
  await page.click('#sit');
  await expect(canvas).toHaveAttribute('data-camera','cockpit');
});

test('physical Walk / Park switch starts, parks and respects the stabilizers',async({page},info)=>{
  await page.setViewportSize({width:1024,height:768});
  await page.goto(url+'?export');
  await page.click('#new-journey');
  await page.click('#start-journey');
  await boardPilotSeat(page);
  const canvas=page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  async function tap(){
    const [x,y]=await page.evaluate(()=>{
      const camera=window.walkerGait!.camera;
      const target=window.walkerModel!.getObjectByName('Drive switch target')!;
      const p=target.getWorldPosition(camera.position.clone()).project(camera);
      const r=document.querySelector('#walker')!.getBoundingClientRect();
      return [r.left+r.width*(1+p.x)/2,r.top+r.height*(1-p.y)/2];
    });
    expect(x).toBeGreaterThan(10);
    expect(y).toBeLessThan(760);
    await page.mouse.click(x,y);
  }
  const angle=()=>page.evaluate(()=>window.walkerModel!.getObjectByName('Drive toggle lever')!.rotation.z);
  await expect(page.locator('#walk-toggle')).toBeHidden();
  await page.screenshot({path:info.outputPath('parked.jpg'),quality:94});
  await tap();
  await expect(canvas).toHaveAttribute('data-drive','walking');
  expect(await angle()).toBeGreaterThan(0);
  await page.mouse.move(550,210);
  await page.screenshot({path:info.outputPath('walking.jpg'),quality:94});
  await tap();
  await expect(canvas).toHaveAttribute('data-drive','parked',{timeout:50000});
  expect(await angle()).toBeLessThan(0);
  await page.click('#inspect');
  await page.locator('#instrument').getByRole('button',{name:'Stabilize',exact:true}).click();
  await expect(canvas).toHaveAttribute('data-stable','true');
  await tap();
  await expect(canvas).toHaveAttribute('data-drive','parked');
  expect(await angle()).toBeLessThan(0);
});

test('first visit enables sound at half volume and later visits respect saved preferences',async({page})=>{
  await page.goto(url);
  await page.click('#game-settings');
  await expect(page.locator('#game-sound')).toBeChecked();
  await expect(page.locator('#game-volume')).toHaveValue('50');
  await page.locator('#game-sound').uncheck();
  await page.locator('#game-volume').press('End');
  await page.reload();
  await page.click('#game-settings');
  await expect(page.locator('#game-sound')).not.toBeChecked();
  await expect(page.locator('#game-volume')).toHaveValue('100');
});

test('top rim steers both ways without panning and holds bearing on release',async({page},info)=>{
  await page.setViewportSize({width:980,height:712});
  await page.goto(url+'?export');
  await page.click('#new-journey');
  await page.click('#start-journey');
  await boardPilotSeat(page);
  const canvas=page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  const value=async(name:string)=>Number(await canvas.getAttribute('data-'+name));
  const rim=()=>page.evaluate(()=>{
    const cam=window.walkerGait!.camera;
    const wheel=window.walkerModel!.getObjectByName('Steering wheel')!;
    const p=wheel.parent!.localToWorld(wheel.position.clone().add(cam.position.clone().set(0,.133,0))).project(cam);
    const r=document.querySelector('#walker')!.getBoundingClientRect();
    return {x:r.left+r.width*(1+p.x)/2,y:r.top+r.height*(1-p.y)/2};
  });
  await page.keyboard.press('w');
  await expect(canvas).toHaveAttribute('data-drive','walking');
  for(const direction of [1,-1]){
    const start=await rim();
    const heading=await value('heading');
    await page.mouse.move(start.x,start.y);
    await expect(page.locator('#object-tag')).toContainText(/steer/i);
    await page.mouse.down();
    await page.mouse.move(start.x-direction*96,start.y+8,{steps:3});
    await expect.poll(async()=>direction*await value('steer'),{timeout:30000}).toBeGreaterThan(.2);
    await expect.poll(async()=>direction*((await value('heading'))-heading),{timeout:30000}).toBeGreaterThan(.1);
    const during=await rim();
    expect(Math.hypot(during.x-start.x,during.y-start.y)).toBeLessThan(30);
    if(direction===1) await page.screenshot({path:info.outputPath('steering.jpg'),quality:92});
    await page.mouse.up();
    await expect.poll(()=>value('steer')).toBeCloseTo(0,3);
    const bearing=await value('heading'),travel=await value('travel');
    await expect.poll(()=>value('travel'),{timeout:30000}).toBeGreaterThan(travel+.22);
    expect(await value('heading')).toBeCloseTo(bearing,3);
  }
  const base=await rim();
  await page.mouse.move(480,150);
  await page.mouse.down();
  await page.mouse.move(575,160,{steps:2});
  await page.mouse.up();
  expect(Math.abs((await rim()).x-base.x)).toBeGreaterThan(40);
  expect(await value('steer')).toBeCloseTo(0,3);
});

test('touch steering releases on cancellation at phone width',async({page,context})=>{
  await page.setViewportSize({width:390,height:844});
  const client=await context.newCDPSession(page);
  await client.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  await page.goto(url+'?export');
  await page.click('#new-journey');
  await page.click('#start-journey');
  await boardPilotSeat(page);
  const canvas=page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  await page.keyboard.press('w');
  const pt=await page.evaluate(()=>{
    const cam=window.walkerGait!.camera;
    const w=window.walkerModel!.getObjectByName('Steering wheel')!;
    const p=w.parent!.localToWorld(w.position.clone().add(cam.position.clone().set(0,.133,0))).project(cam);
    const r=document.querySelector('#walker')!.getBoundingClientRect();
    return {x:r.left+r.width*(1+p.x)/2,y:r.top+r.height*(1-p.y)/2};
  });
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]});
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...pt,x:pt.x+65}]});
  const steer=async()=>Number(await canvas.getAttribute('data-steer'));
  await expect.poll(steer,{timeout:30000}).toBeLessThan(-.1);
  await client.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  await expect.poll(steer,{timeout:30000}).toBeCloseTo(0,3);
});

test('blocked stabilizer explains the hatch lock and releases after closure',async({page},info)=>{
  await page.setViewportSize({width:1080,height:590});
  await page.goto(url+'?export');
  await page.click('#new-journey');
  await page.click('#start-journey');
  await boardPilotSeat(page);
  const canvas=page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  const press=async()=>{
    const [x,y]=await page.evaluate(()=>{
      const camera=window.walkerGait!.camera;
      const target=window.walkerModel!.getObjectByName('Stabilize switch target')!;
      const p=target.getWorldPosition(camera.position.clone()).project(camera);
      const r=document.querySelector('#walker')!.getBoundingClientRect();
      return [r.left+r.width*(1+p.x)/2,r.top+r.height*(1-p.y)/2];
    });
    expect(x).toBeGreaterThan(0);
    await page.mouse.click(x,y);
  };
  await press();
  await expect(canvas).toHaveAttribute('data-stable','true');
  const hatch=()=>page.locator('#hatch-toggle').evaluate((button:HTMLButtonElement)=>button.click());
  await hatch();
  await expect(canvas).toHaveAttribute('data-hatch','open',{timeout:30000});
  await press();
  await expect(page.locator('#switch-warning')).toHaveText('Close the side hatch to release stabilizers');
  await expect(canvas).toHaveAttribute('data-stable','true');
  await expect(page.locator('#switch-warning')).toBeInViewport();
  await hatch();
  await expect(canvas).toHaveAttribute('data-hatch','closed',{timeout:30000});
  await expect(page.locator('#switch-warning')).toBeEmpty();
  await press();
  await expect(canvas).toHaveAttribute('data-stable','false');
});

test('raised pilot seat returns to the same sightline when the headrest is clicked', async ({page})=>{
  await page.goto(url+'?export');
  await page.click('#new-journey');
  await page.click('#start-journey');
  await boardPilotSeat(page);
  const canvas=page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  const view=()=>page.evaluate(()=>{
    const camera=window.walkerGait!.camera;
    const eye=window.walkerModel!.worldToLocal(camera.position.clone());
    return {height:eye.y,orientation:camera.quaternion.toArray()};
  });
  const before=await view();
  expect(before.height).toBeCloseTo(3.953,3);
  await page.click('#stand');
  await expect(canvas).toHaveAttribute('data-camera','deck');
  // Aim at the raised headrest, clear of the previous seat's hit area.
  const point=await page.evaluate(()=>{
    const camera=window.walkerGait!.camera;
    camera.lookAt(window.walkerModel!.localToWorld(camera.position.clone().set(-2.55,3.71,.413)));
    camera.updateMatrixWorld();
    const r=document.querySelector('#walker')!.getBoundingClientRect();
    return {x:r.left+r.width/2,y:r.top+r.height/2};
  });
  await page.mouse.click(point.x,point.y);
  await expect(canvas).toHaveAttribute('data-camera','cockpit');
  expect(await view()).toEqual(before);
});

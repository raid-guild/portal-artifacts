import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { parseSave } from '../src/saves';
import { forwardGap } from '../src/cruise';

const url = pathToFileURL(resolve('dist-game/Walker-Game.html')).href + '?export';
const storage = 'the-long-crossing.journeys.v1';
const fixture = async () => parseSave(await readFile('game-tests/fixtures/Walker-17-Beyond-the-Ridge.json','utf8'));

test('survey records validate independent finds, lead and remaining drive time',async()=>{
  const slot = await fixture();
  const log = { seen:true, recovered:true, notes:'paper', samples:['glass','flower'], waypoint:'ridge',
    journeySeconds:181.4, cruiseSeconds:42.3 };
  const read = (fields:object) => parseSave(JSON.stringify({...slot,journey:{...slot.journey,fieldLog:{...log,...fields}}}));
  expect(read({}).journey.fieldLog).toEqual({
    ...log,
    // Recovered journals in legacy journeys also restore the uncalibrated goggles.
    condition: { faults: [], wear: 0, exposure: 0, stormRisk: 0, lastStrike: -1, goggles: 'broken' },
  });
  for(const bad of [{samples:['glass','glass']},{samples:['unknown']},{cruiseSeconds:61},{journeySeconds:-1},{recovered:false}]) {
    expect(()=>read(bad)).toThrow();
  }
  const from={x:0,z:0,yaw:0};
  expect(forwardGap(from,{x:-15,z:0},5)).toBe(10);
  expect(forwardGap(from,{x:15,z:0},5)).toBe(Infinity);
  expect(forwardGap(from,{x:-15,z:10},5)).toBe(Infinity);
});

test('accelerated approach returns to ordinary speed and parks for Walker 17',async({page},info)=>{
  const slot=await fixture();
  slot.journey.pose={x:-75,z:-60,yaw:0};
  slot.journey.throttle=1;
  slot.journey.fieldLog={seen:false,recovered:false,notes:'',cruiseSeconds:60};
  await page.goto(url);
  await page.evaluate(({storage,slot})=>localStorage.setItem(storage,JSON.stringify([slot])),{storage,slot});
  await page.reload();
  await page.click('#continue-journey');
  const canvas=page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  await expect(canvas).toHaveAttribute('data-cruise','ready');
  await page.evaluate(()=>{
    let now=performance.now(), seq=0;
    const frames=new Map<number,FrameRequestCallback>();
    Object.defineProperty(performance,'now',{value:()=>now});
    window.requestAnimationFrame=cb=>{frames.set(++seq,cb);return seq};
    window.cancelAnimationFrame=id=>{frames.delete(id)};
    window.addEventListener('go-advance',e=>{
      now+=(e as CustomEvent<number>).detail * 1000;
      const batch=[...frames.values()]; frames.clear();
      batch.forEach(cb=>cb(now));
    });
  });
  const advance=(delta:number)=>page.evaluate(dt=>{window.dispatchEvent(new CustomEvent('go-advance',{detail:dt}))},delta);
  await page.keyboard.press('w');
  await advance(10);
  await expect(canvas).toHaveAttribute('data-cruise','active');
  const x=async()=>Number(await canvas.getAttribute('data-world-x'))/1.5;
  expect(await x()).toBeLessThan(-91);
  await page.screenshot({path:info.outputPath('crossing-cruise.jpg'),quality:93});
  await advance(9);
  await expect(canvas).toHaveAttribute('data-cruise','idle');
  await expect(canvas).toHaveAttribute('data-drive','walking');
  expect(await x()).toBeGreaterThan(-111.5);
  await advance(55);
  await advance(.1);
  await expect(canvas).toHaveAttribute('data-wreck-scene','playing');
  await expect(canvas).toHaveAttribute('data-drive','parked');
  expect(await x()).toBeGreaterThan(-113);
  await page.keyboard.press('Escape');
  await expect(canvas).toHaveAttribute('data-wreck-scene','complete');
});

test('glass to bloom checkpoint imports with a physical find and reachable lead',async({page})=>{
  await page.goto(url);
  await page.click('#saved-journeys');
  await page.locator('#import-journey').setInputFiles(resolve('game-tests/fixtures/Walker-75-Field-Trial.json'));
  await page.click('[data-save-action=load]');
  const canvas=page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  await expect(canvas).toHaveAttribute('data-discovery','recovered');
  await page.keyboard.press('j');
  await expect(page.locator('#track-waypoint')).toHaveValue('ridge');
  await expect(page.locator('#open-recovered-page')).toBeVisible();
  const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!)[0],storage);
  expect(saved.journey.fieldLog.samples).toEqual(['glass']);
});

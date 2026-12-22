import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parseSave } from '../src/saves';
import { load } from './field-trial';

const fixture = (name:string) => parseSave(readFileSync('game-tests/fixtures/Walker-84-'+name+'.json','utf8'));

test('night watch from the far side at cruise speed, reduced motion on a phone', async ({page}, info)=>{
  await page.setViewportSize({width:390,height:844});
  const slot=fixture('Watchtower');
  slot.journey.pose={x:-1230,z:-267,yaw:Math.PI/2};
  slot.journey.hour=21;
  slot.journey.throttle=.7;
  slot.journey.fieldLog!.cruiseSeconds=60;
  const {canvas,tick,errors}=await load(page,'night',slot);
  await page.keyboard.press('w');
  await tick(.4,5);
  await expect(canvas).toHaveAttribute('data-cruise','active');
  for (let i=0;i<30 && !(await page.locator('#wreck-scene').isVisible());i++) await tick(1,3);
  await tick(.1,4);
  await expect(canvas).toHaveAttribute('data-drive','parked');
  const scene=page.locator('#wreck-scene');
  await expect(scene).toHaveAttribute('data-site','watchtower');
  await expect(scene).toBeVisible();
  await page.screenshot({path:info.outputPath('tower-night.jpg'),quality:93});
  await tick(6);
  await expect(scene).toBeHidden();
  expect(errors).toEqual([]);
});

test('storm holds the greenhouse survey until the sky clears',async ({page},info)=>{
  const slot=fixture('Greenhouse');
  slot.journey.fieldLog!.journeySeconds=453;
  // This test moves the journey clock to the first front.
  delete slot.journey.fieldLog!.chapter!.paperTimes;
  slot.journey.fieldLog!.condition!.lastStrike=0;
  slot.journey.pose.z=-240;
  slot.journey.throttle=1;
  const {canvas,tick,errors}=await load(page,'sand',slot);
  await expect(canvas).toHaveAttribute('data-storm-stage','peak');
  await page.keyboard.press('w');
  await tick(.5,18);
  await expect(canvas).toHaveAttribute('data-drive','parked');
  const scene=page.locator('#wreck-scene');
  await expect(scene).toBeHidden();
  await expect(page.locator('#orders-message')).toContainText('Wait for the sand to clear');
  await page.screenshot({path:info.outputPath('storm-hold.jpg'),quality:90});
  await tick(90);
  await page.setViewportSize({width:1024,height:768});
  // Resize is asynchronous. Let the parked renderer update the weather before stepping the survey frame.
  await expect(canvas).toHaveAttribute('data-storm-stage', 'clear');
  await tick(.1,3);
  await expect(scene).toHaveAttribute('data-site','greenhouse');
  await expect(scene).toBeVisible();
  expect(errors).toEqual([]);
});

test('an imported old greenhouse approach keeps the plume warning silent', async ({page})=>{
  const slot = fixture('Greenhouse');
  delete slot.journey.fieldLog!.relayReceived;
  await page.addInitScript(() => {
    localStorage.setItem('walker:game-settings:v1', JSON.stringify({sound:true, volume:.5}));
    window.Audio = new Proxy(window.Audio, {
      construct(target, args: ConstructorParameters<typeof Audio>) {
        if (args[0]) document.documentElement.dataset.relayStarted = 'yes';
        return new target(...args);
      },
    });
  });
  const { canvas, tick, errors } = await load(page, 'old-greenhouse', slot);
  await expect(canvas).toHaveAttribute('data-relay','received');
  await page.keyboard.press('w');
  await tick(1,8);
  await expect(canvas).toHaveAttribute('data-drive','walking');
  expect(await page.locator('html').getAttribute('data-relay-started')).toBeNull();
  expect(errors).toEqual([]);
});

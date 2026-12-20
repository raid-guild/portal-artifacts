import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parseSave } from '../src/saves';
import { availableSites } from '../src/discovery';
import { load } from './field-trial';

for (const [name, id, sample] of [
  ['Greenhouse','greenhouse','root'], ['Relay','relay','wheel'], ['Watchtower','watchtower',null],
] as const) {
  test('perimeter survey and recovery · '+id, async ({page},info) => {
    await page.emulateMedia({reducedMotion:'no-preference'});
    const fixture = '84-'+name;
    const slot = parseSave(readFileSync('game-tests/fixtures/Walker-'+fixture+'.json','utf8'));
    expect(slot.journey.fieldLog?.waypoint).toBe(id);
    const {click,canvas,tick,errors} = await load(page, fixture);
    const shot = (label:string)=>page.screenshot({path:info.outputPath(id+'-'+label+'.jpg'),quality:92});
    await shot('approach');
    await page.keyboard.press('w');
    await tick(54);
    await tick(.15,3);
    await expect(canvas).toHaveAttribute('data-drive','parked');
    const scene = page.locator('#wreck-scene');
    await expect(scene).toHaveAttribute('data-site',id);
    await tick(9);
    await shot('pass');
    await tick(id==='watchtower'?5:6);
    await expect(scene).toHaveAttribute('data-shot',id);
    await shot('reveal');
    if (id==='watchtower') {
      await tick(2.1);
      await expect(scene).toHaveAttribute('data-shot','padlock');
      await shot('lock');
    }
    await page.keyboard.press('Escape');
    await tick(.25);
    await expect(canvas).toHaveAttribute('data-camera','cockpit');
    const metrics=JSON.parse((await canvas.getAttribute('data-frame-metrics'))!);
    console.log(id,metrics);
    expect(metrics.drawCalls).toBeLessThanOrEqual(400);
    expect(metrics.triangles).toBeLessThanOrEqual(690000);
    expect(metrics.estimatedSceneTextureBytes).toBeLessThanOrEqual(34000000);
    const walk=async(key:string,n:number)=>{
      await page.keyboard.down(key);
      await tick(.2,n+1);
      await page.keyboard.up(key);
      await tick(.1);
      console.log(key,await canvas.getAttribute('data-deck-x'),await canvas.getAttribute('data-deck-z'));
    };
    await click('stabilize');
    await click('stand');
    await tick(.45);
    await walk('w',12);
    await click('hatch-toggle');
    await tick(5);
    await click('descend');
    await tick(4);
    await expect(canvas).toHaveAttribute('data-camera','outside');
    await walk('d',19);
    await walk('w',8);
    await walk('d',id==='relay'?3:20);
    await page.mouse.move(170,440); await page.mouse.down();
    await page.mouse.move(id==='relay'?540:698,370); await page.mouse.up(); await tick(.15);
    await shot('ground');
    await expect(page.locator('#field-paper')).toBeVisible({timeout:2500});
    await page.click('#field-paper');
    await shot('paper');
    await page.click('#file-field-paper');
    if(sample) {
      await page.click('#inspect-sample',{timeout:3000});
      await shot('sample');
      await page.click('#take-sample');
    }
    await tick(.2);
    await page.keyboard.press('j');
    await shot('chart');
    await page.keyboard.press('Escape');
    await click('game-menu');
    await click('save-journey');
    const saved=parseSave(await page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.getItem('the-long-crossing.journeys.v1')!)[0])));
    const log=saved.journey.fieldLog!;
    expect(log.chapter?.papers).toContain(id);
    expect(log.chapter?.surveyed).toContain(id);
    if (id==='relay') {
      expect(availableSites(log)).toContain('watchtower');
      expect(log.roamerSurveyed).toBeFalsy();
    }
    if(sample) expect(log.samples).toContain(sample);
    expect(errors).toEqual([]);
  });
}

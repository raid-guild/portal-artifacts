import { test, expect } from '@playwright/test';
import { load } from './field-trial';
import { sites } from '../src/chapter';
import { parseSave } from '../src/saves';
import { readFileSync } from 'node:fs';
import { pace } from '../src/gait';
import { WRECK } from '../src/discovery';
import { surveyKind } from '../src/expedition';

test('the default drive keeps long legs separate and every approach save is portable', () => {
  for (const name of ['Six','Hollow','Archive','Landfall','Wells','Regrowth','Uncharted']) {
    const slot = parseSave(readFileSync('game-tests/fixtures/Walker-7-' + name + '.json','utf8'));
    expect(slot.journey.basinVersion).toBe(2);
    expect(parseSave(JSON.stringify(slot))).toEqual(slot);
  }
  const legs = [
    [{x:0,z:0},sites.oasis,40,50],
    [WRECK,sites.pump,25,35],
    [sites.pump,sites.hollow,12,18],
  ] as const;
  for (const [from,to,min,max] of legs) {
    const minutes = (Math.hypot(from.x-to.x,from.z-to.z) - to.radius) / pace / 60;
    console.log(to.name,minutes.toFixed(1));
    expect(minutes).toBeGreaterThanOrEqual(min);
    expect(minutes).toBeLessThanOrEqual(max);
  }
  expect(surveyKind('hollow')).toBe('hollow');
});

for (const [name,site] of [['Six','pump'],['Hollow','hollow'],['Uncharted','archive'],['Landfall','oasis']] as const) {
  test('chapter flyby and portable record · '+site, async ({page}, info) => {
    await page.emulateMedia({ reducedMotion:'no-preference' });
    if (site === 'archive') await page.setViewportSize({width:390,height:844});
    const {click,canvas,tick,errors} = await load(page,'7-'+name);
    const scene=page.locator('#wreck-scene');
    await page.keyboard.press('w');
    await tick(54);
    await tick(.15,3);
    await expect(canvas).toHaveAttribute('data-drive','parked');
    await expect(scene).toHaveAttribute('data-site',site);
    if(site==="pump"){ await tick(2); await page.screenshot({path:info.outputPath("pump-launch.jpg"),quality:93}); await tick(3); await page.screenshot({path:info.outputPath("pump-chase.jpg"),quality:93}); }
    await tick(site==="pump" ? 4 : 9);
    await page.screenshot({path:info.outputPath(site+'-pass.jpg'), quality:93});
    await tick(7);
    await expect(scene).toHaveAttribute('data-shot',site);
    await page.screenshot({path:info.outputPath(site+'-reveal.jpg'),quality:94});
    console.log(site, await canvas.getAttribute('data-frame-metrics'));
    if (site === 'pump') {
      await click('survey-shutter');
      await expect(page.locator('#survey-photo-status')).toContainText('Photo saved');
    }
    await page.keyboard.press('Escape');
    await tick(.2);
    await expect(canvas).toHaveAttribute('data-camera','cockpit');
    await click('game-menu');
    await click('save-journey');
    const slot = parseSave(await page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.getItem('the-long-crossing.journeys.v1')!).find((entry: { checkpointFor?: string }) => !entry.checkpointFor))));
    expect(slot.journey.fieldLog?.chapter?.surveyed).toContain(site);
    expect(slot.journey.fieldLog?.chapter?.pending).toBeUndefined();
    expect(slot.journey.arrived).toBe(site==='oasis');
    expect(errors).toEqual([]);
  });
}

for (const [name,from,to,minimum] of [['Six',WRECK,'pump',25],['Hollow',sites.pump,'hollow',12]] as const) {
  test('hold the chart bearing from open ground to '+to,async({page})=>{
    const target=sites[to];
    const yaw=Math.atan2(target.z-from.z,from.x-target.x);
    const slot=parseSave(readFileSync('game-tests/fixtures/Walker-7-'+name+'.json','utf8'));
    slot.journey.pose={x:from.x-23*Math.cos(yaw),z:from.z+23*Math.sin(yaw),yaw};
    slot.journey.route=[{x:0,z:0},{x:slot.journey.pose.x,z:slot.journey.pose.z}];
    const {canvas,tick,errors}=await load(page,'7-'+name,slot);
    await page.keyboard.press('w');
    await tick(60,minimum-1);
    await expect(canvas).toHaveAttribute('data-drive','walking');
    await tick(60,9);
    await tick(.2,3);
    await expect(canvas).toHaveAttribute('data-drive','parked');
    const log=await page.evaluate(()=>document.getElementById('wreck-survey-waiting')?.textContent);
    if (log && await page.locator('#wreck-survey-waiting').isVisible()) expect(log).toContain(target.name);
    else await expect(page.locator('#wreck-scene')).toHaveAttribute('data-site',to);
    expect(errors).toEqual([]);
  });
}

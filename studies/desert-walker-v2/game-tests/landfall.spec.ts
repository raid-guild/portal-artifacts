import { boardPilotSeat } from './embark';
import { test, expect } from '@playwright/test';
import { clock, load } from './field-trial';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { parseSave } from '../src/saves';

test('direct contract drive reaches Sirocco in the default throttle window', async ({page},info) => {
  await page.goto(pathToFileURL(resolve('dist-game/Walker-Game.html')).href+'?measure&export');
  await page.click('#new-journey');
  await page.fill('#journey-name','The straight crossing');
  await page.click('#start-journey');
  await boardPilotSeat(page);
  const walker=page.locator('#walker');
  await expect(walker).toHaveAttribute('data-ready','true',{timeout:60000});
  const tick=await clock(page);
  await page.screenshot({path:info.outputPath('departure.jpg'), quality:94});
  await page.keyboard.press('w');
  // A small number of large frames exercises the swept approach code.
  await tick(300,8);
  await expect(walker).toHaveAttribute('data-drive','walking');
  await expect(walker).not.toHaveAttribute('data-arrived','true');
  await tick(60,10);
  await tick(.2,2);
  await expect(walker).toHaveAttribute('data-drive','parked');
  await expect(walker).toHaveAttribute('data-arrived','true');
  console.log('landfall X',await walker.getAttribute('data-world-x'));
});

for (const [name,site,sample] of [['Six','pump','mineral'],['Uncharted','archive','foil'],['Landfall','oasis','water'],['Hollow','hollow','worm'],['Wells','ridge','flower']] as const) {
  test('walk to the workbench, file the paper and collect · '+site, async ({page},info) => {
    const {click,canvas,tick,errors}=await load(page,'7-'+name);
    const walk=async(key:string,n:number)=>{
      await page.keyboard.down(key);
      await tick(.2,n+1);
      await page.keyboard.up(key);
      await tick(.1);
      console.log(key,await canvas.getAttribute('data-deck-x'),await canvas.getAttribute('data-deck-z'));
    };
    if(site!=='ridge') await page.keyboard.press('w');
    await tick(54);
    await tick(.15,3);
    if(site!=='ridge') await page.keyboard.press('Escape');
    await tick(.25);
    await click('stabilize');
    await click('stand');
    await tick(.45);
    await walk('w',12);
    await click('hatch-toggle');
    await tick(5);
    await click('descend');
    await tick(4);
    await expect(canvas).toHaveAttribute('data-camera','outside');
    if(site==='hollow'||site==='ridge') {
      await walk('d',23);
      const z=Number(await canvas.getAttribute('data-deck-z'));
      await walk('w',Math.round(((site==='hollow'?1.5:3.7)-z)/.4));
    } else if(site==='oasis') {
      await walk('d',22);
      await walk('s',4);
    } else {
      // Pass outside the return pipe before turning toward the pump bench.
      await walk('d',site==='pump'?32:37);
      await walk('w',site==='pump'?28:19);
      await walk('d',site==='pump'?15:12);
    }
    if(site!=='oasis'){
      await page.mouse.move(170,440); await page.mouse.down();
      await page.mouse.move(site==='pump'?954:900,site==='pump'?389:335); await page.mouse.up(); await tick(.15);
    }
    await page.screenshot({path:info.outputPath(site+'-ground.jpg'), quality:93});
    await expect(page.locator('#field-paper')).toBeVisible({timeout:2500});
    await page.click('#field-paper');
    const filePaper = page.locator('#file-field-paper');
    if (site === 'ridge') {
      await expect(filePaper).toHaveAccessibleName('File on clipboard');
      await expect(filePaper).toHaveCSS('color', 'rgb(255, 240, 212)');
      await page.screenshot({path:info.outputPath('ridge-paper.jpg'), quality:94});
    }
    await filePaper.click();
    if (site === 'oasis') {
      await expect(page.getByRole('status').filter({ hasText: 'Sirocco intake log filed. Survey complete.' })).toBeVisible();
      await page.screenshot({ path: info.outputPath('oasis-survey-complete.jpg'), quality: 94 });
    }
    if (site === 'ridge') {
      await page.click('#field-paper');
      await expect(filePaper).toHaveAccessibleName('Filed on the clipboard');
      await expect(filePaper).toBeDisabled();
      await expect(filePaper).toHaveCSS('color', 'rgb(54, 41, 28)');
      await expect(filePaper).toHaveCSS('opacity', '1');
      await page.screenshot({path:info.outputPath('ridge-paper-filed.jpg'), quality:94});
      await page.keyboard.press('Escape');
    }
    if(site==='pump') {
      await page.click('#field-tool');
      await page.click('#take-field-harvester');
      await expect(page.locator('#field-tool')).toBeHidden();
      // The mineral is left of the workbench after turning to face it.
      if (!await page.locator('#inspect-sample').isVisible()) {
        await walk('a',5);
        await walk('w',3);
      }
    }
    if(site==='hollow') {
      await walk('a',11);
      const z=Number(await canvas.getAttribute('data-deck-z'));
      if(Math.abs(z)>.5) await walk(z>0?'w':'s',Math.round(Math.abs(z)/.4));
      await expect(canvas).toHaveAttribute('data-on-worms','true');
    }
    if(site!=='ridge') {
    await page.click('#inspect-sample',{timeout:4000});
    await page.screenshot({path:info.outputPath(site+'-jar.jpg'),quality:94});
    await expect(page.locator('#take-sample')).toHaveAccessibleName('Take specimen');
    await page.click('#take-sample');
    }
    await tick(.2);
    await page.keyboard.press('j');
    await page.screenshot({path:info.outputPath(site+'-chart.jpg'),quality:94});
    if(site==='oasis'){
      await page.click('#survey-contract');
      await expect(page.locator('#instrument')).toContainText('Field report ready');
      await expect(page.locator('#instrument')).not.toContainText(/pending/i);
      await page.screenshot({path:info.outputPath('verified-intake.jpg'),quality:94});
    }
    await page.keyboard.press('Escape');
    await click('game-menu');
    await click('save-journey');
    const log=parseSave(await page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.getItem('the-long-crossing.journeys.v1')!).find((entry: { checkpointFor?: string }) => !entry.checkpointFor)))).journey.fieldLog!;
    expect(log.chapter?.papers).toContain(site);
    expect(log.samples).toContain(sample);
    if(site==='pump') expect(log.chapter?.harvester).toBe(true);
    expect(errors).toEqual([]);
  });
}

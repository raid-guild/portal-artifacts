import {expect,test} from '@playwright/test';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';

test('playtest history and official credits work offline', async ({page},info)=>{
  const errors:string[]=[];
  page.on('pageerror', e=>errors.push(e.message));
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(resolve('dist-game/Walker-Game.html')).href);
  await page.evaluate(()=>document.fonts.ready);
  for (const [width,height] of [[1280,800],[390,844],[844,390]]){
    await page.setViewportSize({width,height});
    const notes=page.locator('#game-notes');
    await expect(notes).toBeInViewport({ratio:1});
    await expect(page.locator('#game-credits')).toBeInViewport({ratio:1});
    const support = page.locator('#game-title .support-pass');
    await expect(support).toBeInViewport({ratio:1});
    await expect(support).toHaveAttribute('href', 'https://store.raidguild.org/products/the-long-crossing-support-pass');
    await expect(support).toHaveAttribute('target', '_blank');
    await notes.click();
    const dialog=page.locator('#game-dialog');
    await expect(dialog.locator('details').filter({hasText:'separate vats'})).toContainText('separate vats');
    await expect(dialog.locator('details').filter({hasText:'separate vats'})).toContainText('480 planted footfalls');
    await expect(dialog.locator('article h3')).toHaveText('An afternoon at Sirocco');
    await expect(dialog.locator('article')).toContainText('fishing rod');
    const radio = dialog.locator('details').filter({hasText:'Beyond radio range'});
    await expect(radio).toContainText('airplane mode');
    await expect(dialog.locator('details').filter({hasText:'9.3.5 · Resonance'})).toContainText('12 charges');
    await expect(dialog.locator('details').filter({hasText:'Before the silence'})).toContainText('Pump House Six');
    await expect(dialog.locator('details').filter({hasText:'First crossing'})).toContainText('On touch, hold Inspect');
    await expect(dialog.locator('details').filter({hasText:'First crossing'})).toContainText('look sensitivity');
    const quiet = dialog.locator('details').filter({hasText:'The Quiet Between'});
    await expect(quiet).toContainText('open Photos');
    await expect(quiet).toContainText('pale arches');
    const archive = dialog.locator('details').filter({hasText:'The Crossing Remembered'});
    await expect(archive).toContainText('Journey Archive');
    await expect(archive).toContainText('send the survey report first');
    const graft = dialog.locator('details').filter({hasText:'9.1 · Project Graft'});
    await expect(graft).toContainText('Before Graft');
    await expect(graft).toContainText('Witness');
    await expect(dialog.locator('details').filter({hasText:'9.0 · The Gardener'})).toContainText('Replay the cinematic', {ignoreCase:true});
    await expect(dialog.locator('summary').filter({ hasText: '8.9 · Contract fulfilled' })).toBeVisible();
    await expect(dialog.locator('article')).toHaveAttribute('data-version',await notes.locator('span').innerText());
    await page.screenshot({path:info.outputPath('notes-'+width+'.jpg'),quality:94});
    await dialog.locator('summary').first().click();
    await expect(dialog.locator('details[open] p').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(notes).toBeFocused();
    await page.click('#game-credits');
    const beer = dialog.getByRole('link', {name:'Buy the dev a beer'});
    await expect(beer).toHaveAttribute('href', (await support.getAttribute('href'))!);
    await expect(beer).toHaveAttribute('target', '_blank');
    await expect(dialog).toContainText('Pay what you want');
    const companion = dialog.locator('.credits-companion');
    await expect(companion.getByRole('heading')).toHaveText('Elsewhere on AdaCol2');
    const afternoon = companion.getByRole('link', {name:'The Long Afternoon'});
    await expect(afternoon).toHaveAttribute('href', 'https://artifacts.raidguild.org/the-long-afternoon/');
    await expect(afternoon).toHaveAttribute('target', '_blank');
    await expect(afternoon).toHaveAttribute('rel', 'noopener noreferrer');
    await afternoon.scrollIntoViewIfNeeded();
    await expect(afternoon).toBeInViewport({ratio:1});
    const credit=dialog.locator('.guild-credit');
    await expect(credit).toHaveText('Built by RaidGuild');
    expect(await credit.evaluate(el=>getComputedStyle(el,'::before').maskImage)).toContain('data:image/svg+xml');
    await page.screenshot({path:info.outputPath('credits-'+width+'.jpg'),quality:94});
    await page.click('#game-back');
    await expect(dialog).toBeHidden();
  }
  expect(errors).toEqual([]);
});

test('title counts earned endings independently across saved journeys', async ({ page }) => {
  const url = pathToFileURL(resolve('dist-game/Walker-Game.html')).href;
  const merged = JSON.parse(readFileSync('game-tests/fixtures/Walker-91-Graft.json', 'utf8'));
  const grove = JSON.parse(readFileSync('game-tests/fixtures/Walker-90-Gardener.json', 'utf8'));
  const contract = JSON.parse(readFileSync('game-tests/fixtures/Walker-89-Report.json', 'utf8'));
  contract.journey.fieldLog.contractFulfilled = true;
  await page.context().setOffline(true);
  await page.goto(url);
  const stamp = page.locator('#title-ending-stamp');
  for (const [slots, label] of [
    [[contract], 'Contract fulfilled · 1 of 3 endings discovered'],
    [[grove], 'The Gardener · 1 of 3 endings discovered'],
    [[contract, grove], 'Contract fulfilled · The Gardener · 2 of 3 endings discovered'],
    [[merged], 'Contract fulfilled · The Gardener · Project Graft · 3 of 3 endings discovered'],
  ] as const) {
    await page.evaluate(saved => localStorage.setItem('the-long-crossing.journeys.v1', JSON.stringify(saved)), slots);
    await page.reload();
    await expect(stamp).toHaveText(label);
    await expect(stamp).toBeVisible();
  }
});

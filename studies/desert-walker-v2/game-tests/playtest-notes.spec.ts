import {expect,test} from '@playwright/test';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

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
    await notes.click();
    const dialog=page.locator('#game-dialog');
    await expect(dialog.locator('details').filter({hasText:'separate vats'})).toContainText('separate vats');
    await expect(dialog.locator('details').filter({hasText:'separate vats'})).toContainText('480 planted footfalls');
    await expect(dialog.locator('article h3')).toHaveText('Contract fulfilled');
    await expect(dialog.locator('article')).toHaveAttribute('data-version',await notes.locator('span').innerText());
    await page.screenshot({path:info.outputPath('notes-'+width+'.jpg'),quality:94});
    await dialog.locator('summary').first().click();
    await expect(dialog.locator('details[open] p').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(notes).toBeFocused();
    await page.click('#game-credits');
    const credit=dialog.locator('.guild-credit');
    await expect(credit).toHaveText('Built by RaidGuild');
    expect(await credit.evaluate(el=>getComputedStyle(el,'::before').maskImage)).toContain('data:image/svg+xml');
    await page.screenshot({path:info.outputPath('credits-'+width+'.jpg'),quality:94});
    await page.click('#game-back');
    await expect(dialog).toBeHidden();
  }
  expect(errors).toEqual([]);
});

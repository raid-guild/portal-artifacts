import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { load } from './field-trial';
import { sites } from '../src/chapter';

// Use WALKER_LIGHTING=all to compare the same bearings throughout the day.
const all = process.env.WALKER_LIGHTING === 'all';
for (const hour of all ? [12, 18.5, 23] : [12]) {
  for (const id of ['ridge', 'pump', 'hollow', 'archive'] as const) {
    if (!all && id !== 'ridge' && id !== 'archive') continue;
    test('survey sightline · '+id+' · '+hour, async ({ page }, info) => {
      const file = id === 'archive' ? 'Archive' : 'Ridge';
      const save = JSON.parse(readFileSync('game-tests/fixtures/Walker-8-'+file+'.json','utf8'));
      const journey = save.journey;
      journey.flow = false;
      journey.hour = hour;
      journey.pose = { x: sites[id].x + 110, z: sites[id].z, yaw: 0 };
      journey.route[1] = { x: journey.pose.x, z: journey.pose.z };
      const { canvas, tick, click, errors } = await load(page, 'sightline', save);
      const capture = (view:string) => page.screenshot({ path: info.outputPath(id+'-'+hour+'-'+view+'.jpg'), quality: 92 });
      await expect(canvas).toHaveAttribute('data-camera', 'cockpit');
      await capture('seat');
      await page.keyboard.press('p');
      await tick(1);
      await expect(canvas).toHaveAttribute('data-periscope','active');
      await capture('scope');
      await page.keyboard.press('p');
      await tick(1);
      await click('goggles-drone');
      await tick(7);
      await page.locator('[data-drone-view="periscope"]').evaluate((b:HTMLButtonElement)=>b.click());
      await tick(7);
      await expect(canvas).toHaveAttribute('data-drone-phase','survey');
      await expect(canvas).toHaveAttribute('data-drone-expanded','true');
      await capture('air');
      await page.keyboard.press('Escape');
      await tick(1);
      await expect(canvas).toHaveAttribute('data-camera','cockpit');
      expect(errors).toEqual([]);
    });
  }
}

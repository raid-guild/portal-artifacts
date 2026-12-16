import { test, expect } from '@playwright/test';

test('Dune crossing holds course on deck and returns steering to the seated pilot', async ({page}, info) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({width: 790, height: 650});
  await page.goto('/?pilot&dunes');
  const canvas = page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:40_000});
  const value = async (name: string) => Number(await canvas.getAttribute('data-' + name));
  const poll = (name: string) => expect.poll(() => value(name), {timeout:35_000});
  await page.locator('#throttle').evaluate((el: HTMLInputElement) => {
    el.value = '78';
    el.dispatchEvent(new Event('input', {bubbles:true}));
  });
  await page.keyboard.press('w');
  await page.keyboard.down('a');
  await poll('heading').toBeGreaterThan(2);
  await page.locator('#stand').click();
  await page.keyboard.up('a');
  await expect(canvas).toHaveAttribute('data-camera','deck');
  await expect(canvas).toHaveAttribute('data-autopilot','on');
  const heading = await value('heading');
  const distance = await value('travel');
  const throttle = await value('throttle');
  expect(throttle).toBeCloseTo(.78);
  await expect(page.locator('#turn-right')).toBeHidden();
  await expect(page.locator('#hatch-toggle')).toBeDisabled();
  await page.keyboard.down('w');
  try { await poll('deck-x').toBeGreaterThan(-1.34); }
  finally { await page.keyboard.up('w'); }
  await page.getByRole('button',{name:'Look out port',exact:true}).click();
  await expect(canvas).toHaveAttribute('data-camera','porthole');
  const atWindow = await value('travel');
  await poll('travel').toBeGreaterThan(atWindow + .3);
  await info.attach('Under way through port glass',{body:await page.screenshot(),contentType:'image/png'});
  await page.keyboard.press('Escape');
  await page.keyboard.down('s');
  try { await poll('deck-x').toBeLessThan(-1.95); }
  finally { await page.keyboard.up('s'); }
  await expect(canvas).toHaveAttribute('data-drive','walking');
  expect(await value('travel')).toBeGreaterThan(distance);
  expect(await value('heading')).toBeCloseTo(heading,3);
  expect(await value('throttle')).toBe(throttle);
  await page.locator('#sit').click();
  await expect(canvas).toHaveAttribute('data-camera','cockpit');
  await expect(canvas).toHaveAttribute('data-autopilot','off');
  await page.keyboard.down('d');
  await poll('heading').toBeLessThan(heading - 1);
  await page.keyboard.up('d');
  await page.locator('#stand').click();
  await page.locator('#walk-toggle').click();
  await expect(canvas).toHaveAttribute('data-drive','parked',{timeout:30_000});
  await expect(canvas).toHaveAttribute('data-camera','deck');
  await page.locator('#sit').click();
  await expect(page.locator('#stabilize')).toBeEnabled();
  expect(errors).toEqual([]);
});

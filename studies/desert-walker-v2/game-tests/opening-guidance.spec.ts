import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { load } from './field-trial';
import type { FieldLog } from '../src/discovery';
import type { Slot } from '../src/saves';

const save = (name: string) => JSON.parse(readFileSync('game-tests/fixtures/Walker-' + name + '.json', 'utf8')) as Slot;

async function openOrders(page: Page, field: Awaited<ReturnType<typeof load>>) {
  const { canvas, click, tick } = field;
  await click('stand');
  await tick(.4);
  await page.keyboard.down('w');
  try {
    await tick(.22, 25);
  } finally {
    await page.keyboard.up('w');
  }
  await click('rear-monitor');
  await tick(.4);
  await expect(canvas).toHaveAttribute('data-camera', 'monitor');
  await click('rear-objectives');
  await tick(.12);
  await expect(canvas).toHaveAttribute('data-monitor-feed', 'objectives');
  return page.locator('#rear-objectives');
}

test('a resumed Walker 17 survey gives directions to the exposed cab', async ({ page }, info) => {
  const slot = save('17-Approach');
  const fieldLog: FieldLog = {
    seen: true, approachShown: true, recovered: false, notes: '', relayReceived: true, waypoint: 'contact',
  };
  slot.journey.fieldLog = fieldLog;
  const field = await load(page, '17-Approach', slot);
  await page.keyboard.press('j');
  const record = page.locator('#clipboard-record');
  await expect(record).toContainText('Survey complete');
  await expect(record).toContainText('Park and stabilize');
  await expect(record).toContainText('look for blue glass');
  await expect(record).toContainText('survey goggles on the pilot');
  await page.screenshot({ path: info.outputPath('wreck-clipboard.jpg'), quality: 94 });
  await page.keyboard.press('Escape');
  const orders = await openOrders(page, field);
  await expect(orders).toHaveAccessibleDescription(/Walker 17 survey complete.*Stabilize and take the stairs.*Find the log in the exposed cab/);
  await expect(orders).not.toHaveAccessibleDescription(/Ignore plume/);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('wreck-orders.jpg'), quality: 94 });
  expect(field.errors).toEqual([]);
});

test('a direct Sirocco arrival keeps the report available without Walker 17 discoveries', async ({ page }) => {
  const slot = save('89-Report');
  expect(slot.journey.fieldLog?.recovered).toBe(false);
  const field = await load(page, '89-Report', slot);
  await page.keyboard.press('j');
  await page.click('#survey-contract');
  const contract = page.locator('#contract-page');
  await expect(contract).toContainText('Sirocco intake verified');
  await expect(contract).toContainText('You can continue exploring afterward');
  await expect(contract).not.toContainText('X19 operating notes');
  await page.keyboard.press('Escape');
  const orders = await openOrders(page, field);
  await expect(orders).toHaveAccessibleDescription(/Intake verified. Report ready./);
  await expect(page.locator('#rear-transmit-report')).toHaveText('Send report');
  expect(field.errors).toEqual([]);
});

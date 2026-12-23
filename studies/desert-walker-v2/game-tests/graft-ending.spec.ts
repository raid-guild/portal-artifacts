import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { sites } from '../src/chapter';
import { canInstallGraft } from '../src/research';
import { parseSave, type Slot } from '../src/saves';
import { load, strikeHarvest } from './field-trial';

const fixture = (name: string) =>
  parseSave(readFileSync('game-tests/fixtures/Walker-91-' + name + '.json', 'utf8'));
const encode = (slot: Slot) => JSON.stringify(slot);
const storageKey = 'the-long-crossing.journeys.v1';

const slots = async (page: Page) => page.evaluate(key => {
  const data: unknown[] = JSON.parse(localStorage.getItem(key)!);
  return data.map(item => JSON.stringify(item));
}, storageKey).then(entries => entries.map(parseSave));

test('Graft saves enforce the Gardener and lab evidence and bound the wake history', () => {
  const choice = fixture('Choice');
  const merged = fixture('Graft');
  expect(canInstallGraft(choice.journey.fieldLog!)).toBe(true);
  expect(canInstallGraft(merged.journey.fieldLog!)).toBe(false);
  expect(merged.journey.fieldLog!.grafted).toBe(true);

  for (const missing of ['labShutdown', 'graftSeen'] as const) {
    const invalid = structuredClone(merged);
    delete invalid.journey.fieldLog![missing];
    expect(() => parseSave(encode(invalid))).toThrow(/Lab 7 evidence/);
  }
  const stillAgricultural = structuredClone(merged);
  stillAgricultural.journey.fieldLog!.chapter!.culture!.armed = true;
  expect(() => parseSave(encode(stillAgricultural))).toThrow(/Graft record/);

  merged.journey.fieldLog!.graftTrail = [{ x: -459, z: -32 }];
  expect(parseSave(encode(merged)).journey.fieldLog!.graftTrail).toEqual(merged.journey.fieldLog!.graftTrail);
  merged.journey.fieldLog!.graftTrail = Array.from({ length: 513 }, () => ({ x: -460, z: -31 }));
  expect(() => parseSave(encode(merged))).toThrow();
});

test('Graft commits after explicit consent, keeps a pre-merge save and earns the third stamp', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('walker:game-settings:v1', JSON.stringify({ sound: false, quality: 'low' }));
  });
  const slot = fixture('Choice');
  const { x, z } = sites.lab;
  slot.journey.pose = { x, z: z + 26, yaw: -Math.PI / 2 };
  const { canvas, click, tick, errors } = await load(page, '91-Choice', slot);
  const initial = (await slots(page))[0];
  await click('stand');
  await tick(.4, 2);
  await page.keyboard.down('w');
  await tick(.22, 11);
  await page.keyboard.up('w');
  await tick(.1);
  await click('inspect');
  await page.getByRole('button', { name: 'Culture bench', exact: true }).evaluate((button: HTMLButtonElement) => button.click());
  await tick(.48);
  await expect(canvas).toHaveAttribute('data-camera', 'culture');

  async function warning() {
    await click('inspect');
    await page.getByRole('button', { name: 'Begin Project Graft', exact: true }).evaluate((button: HTMLButtonElement) => button.click());
    await expect(page.locator('#graft-warning')).toContainText('fuse permanently');
  }
  await warning();
  await click('graft-cancel');
  expect(await slots(page)).toHaveLength(1);

  async function simulateFullStorage() {
    await page.evaluate(key => {
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name, value) {
        if (name === key) throw new DOMException('Full', 'QuotaExceededError');
        setItem.call(this, name, value);
      };
      Reflect.set(window, 'restoreGraftStorage', () => { Storage.prototype.setItem = setItem; });
    }, storageKey);
  }
  const enableStorage = () => page.evaluate(() => Reflect.get(window, 'restoreGraftStorage')());

  await warning();
  await simulateFullStorage();
  await click('graft-confirm');
  await expect(page.locator('#graft-warning [role=alert]')).toContainText('Could not save Before Graft');
  expect(await slots(page)).toHaveLength(1);
  await enableStorage();
  await click('graft-confirm');

  const unit = page.locator('#resonance-unit');
  await expect(unit).toHaveAttribute('data-target', 'graft');
  await page.keyboard.press('Escape');
  await expect(unit).toHaveCount(0);
  let all = await slots(page);
  expect(all).toHaveLength(2);
  expect(all.every(slot => !slot.journey.fieldLog!.grafted)).toBe(true);

  async function completeCircuit() {
    await strikeHarvest(page, tick);
    await expect(unit).toHaveAttribute('data-state', 'charged');
    await tick(.45, 2);
  }

  await warning();
  await click('graft-confirm');
  await simulateFullStorage();
  await completeCircuit();
  await expect(canvas).not.toHaveAttribute('data-retrieval', 'film');
  await expect(page.locator('#culture-note')).toContainText('Could not save the merge');
  expect((await slots(page)).every(slot => !slot.journey.fieldLog!.grafted)).toBe(true);
  await enableStorage();

  await warning();
  await click('graft-confirm');
  await completeCircuit();
  await expect(canvas).toHaveAttribute('data-ending', 'graft');
  await expect(canvas).toHaveAttribute('data-retrieval', 'film');

  all = await slots(page);
  expect(all).toHaveLength(2);
  const merged = all.find(slot => slot.id === initial.id)!;
  const backup = all.find(slot => slot.id !== initial.id)!;
  expect(merged.journey.fieldLog!.grafted).toBe(true);
  expect(merged.journey.fieldLog!.contractFulfilled).toBe(true);
  expect(merged.journey.fieldLog!.chapter!.culture!.gardenerFrom).toBe(initial.journey.fieldLog!.chapter!.culture!.gardenerFrom);
  expect(merged.journey.fieldLog!.chapter!.culture!.trail).toEqual(initial.journey.fieldLog!.chapter!.culture!.trail);
  expect(merged.journey.fieldLog!.chapter!.culture!.armed).toBeUndefined();
  expect(backup).toMatchObject({ checkpointKind: 'graft', checkpointFor: initial.id });
  expect(backup.name).toContain('Before Graft');
  expect(backup.journey.fieldLog!.grafted).toBeUndefined();
  expect(backup.journey.fieldLog!.chapter!.culture!.armed).toBe(true);

  const filmPose = () => page.evaluate(() => Reflect.get(window, 'walkerGraft').measure().filmPose);
  await tick(5);
  const staged = await filmPose();
  expect(staged.z).toBeGreaterThan(slot.journey.pose.z);
  expect(staged.yaw).toBeCloseTo(Math.PI / 2);
  await tick(9.7);
  expect((await filmPose()).z).toBeGreaterThan(staged.z + 1);
  await expect(page.locator('#retrieval-captions')).toHaveText('Quarantine the planet.');
  await page.keyboard.press('Escape');
  await expect(page.locator('#ending-credits')).toHaveAttribute('data-ending', 'graft');
  await click('ending-skip-credits');
  await expect(page.locator('#ending-completion-title')).toHaveText('Project Graft');
  await expect(page.locator('#ending-completion-progress')).toHaveText('3 of 3 endings discovered');
  await click('ending-continue');
  await tick(.4, 2);
  await expect(page.locator('#ending-credits')).toHaveCount(0);
  await expect(canvas).not.toHaveAttribute('data-retrieval', 'film');
  expect((await slots(page)).find(slot => slot.id === initial.id)?.journey.pose).toEqual(merged.journey.pose);
  const restored = await page.evaluate(() => Reflect.get(window, 'walkerGraft').measure().pose);
  expect(restored).toEqual(merged.journey.pose);
  expect(errors).toEqual([]);
});

import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { plantContact } from '../src/culture';
import { gardenerNextStep, gardenerReady, graftReady, hasGraftEvidence, recordIntakeComparison, reportReady } from '../src/research';
import { parseSave } from '../src/saves';
import { load } from './field-trial';

const fixture = (name: string) => parseSave(readFileSync('game-tests/fixtures/Walker-' + name + '.json', 'utf8'));
const reimport = (save: ReturnType<typeof fixture>) => parseSave(JSON.stringify(save));

test('the intake report stands on its own', () => {
  const log = fixture('7-Landfall').journey.fieldLog!;
  expect(reportReady(log)).toBe(false);
  log.chapter!.papers.push('oasis');
  expect(reportReady(log)).toBe(true);
  expect(gardenerReady(log)).toBe(false);
  expect(hasGraftEvidence(log)).toBe(false);
  expect(recordIntakeComparison(log)).toBe(false);
  expect(gardenerNextStep(log)).toMatch(/jar from the shore intake/);
});

test('former trials and armed propagation are distinct from a paid planting step', () => {
  const save = fixture('8-Green-Trail');
  const log = save.journey.fieldLog!;
  log.chapter!.papers.push('lab', 'greenhouse', 'oasis');
  log.labShutdown = true;
  log.graftSeen = true;
  expect(hasGraftEvidence(log)).toBe(true);
  expect(graftReady(log)).toBe(false);
  expect(recordIntakeComparison(log)).toBe(false);
  log.samples!.push('water');
  expect(recordIntakeComparison(log)).toBe(true);
  expect(recordIntakeComparison(log)).toBe(false);
  const culture = log.chapter!.culture!;
  culture.trial = true;
  culture.trail = [{ worldX: -51, worldZ: 20, yaw: 0, at: 14 }];
  expect(gardenerReady(reimport(save).journey.fieldLog!)).toBe(false);
  expect(gardenerReady(log)).toBe(false);
  expect(gardenerNextStep(log)).toMatch(/load from each vat/);
  expect(plantContact(log, { worldX: -50, worldZ: 20, yaw: 0, at: 15 })).toBe(true);
  const restored = reimport(save).journey.fieldLog!;
  expect(restored.chapter!.culture!.intakeCompared).toBe(true);
  expect(gardenerReady(restored)).toBe(true);
  expect(graftReady(restored)).toBe(true);
  delete restored.graftSeen;
  expect(graftReady(restored)).toBe(false);
  expect(gardenerReady(restored)).toBe(true);
});

test('portable comparison records require all bench evidence', () => {
  const save = fixture('8-Green-Trail');
  const log = save.journey.fieldLog!;
  log.samples!.push('water');
  log.chapter!.papers.push('oasis');
  expect(recordIntakeComparison(log)).toBe(true);
  expect(reimport(save).journey.fieldLog!.chapter!.culture!.intakeCompared).toBe(true);
  const invalid = structuredClone(save);
  invalid.journey.fieldLog!.chapter!.papers.pop();
  expect(() => reimport(invalid)).toThrow(/intake comparison/i);
  log.samples!.pop();
  expect(() => reimport(save)).toThrow(/intake comparison/i);
});

test('the physical Sirocco vial records the comparison at the cabin bench', async ({ page }, info) => {
  await page.context().setOffline(true);
  const { canvas, click, tick, errors } = await load(page, '88-Research');
  await click('stand');
  await tick(.4, 2);
  await page.keyboard.down('w');
  await tick(.22, 11);
  await page.keyboard.up('w');
  await tick(.1);
  await click('inspect');
  await page.getByRole('button', { name: 'Culture bench', exact: true }).click();
  await tick(.48);
  await expect(canvas).toHaveAttribute('data-camera', 'culture');
  const target = await page.evaluate(() => {
    const camera = window.walkerGait!.camera;
    const vial = window.walkerModel!.getObjectByName('Culture intake vial')!;
    const position = vial.getWorldPosition(camera.position.clone()).project(camera);
    const rect = document.querySelector('#walker')!.getBoundingClientRect();
    return { x: rect.left + (1 + position.x) * rect.width / 2, y: rect.top + (1 - position.y) * rect.height / 2 };
  });
  await page.mouse.click(target.x, target.y);
  await tick(.2);
  await expect(page.locator('#culture-note')).toContainText('Water follows the roots. Filed.');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('the-long-crossing.journeys.v1')!)[0]);
  const log = reimport(saved).journey.fieldLog!;
  expect(log.chapter!.culture!.intakeCompared).toBe(true);
  expect(gardenerReady(log)).toBe(true);
  await page.screenshot({timeout:60000, path: info.outputPath('intake-comparison.jpg'), quality: 92 });
  expect(errors).toEqual([]);
});

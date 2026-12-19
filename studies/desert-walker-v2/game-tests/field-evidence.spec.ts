import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { sites } from '../src/chapter';
import { fieldEvidence } from '../src/field-evidence';
import { parseSave } from '../src/saves';
import { load } from './field-trial';

test('the five papers share a batch and preserve the survey leads', () => {
  for (const id of Object.keys(fieldEvidence) as (keyof typeof fieldEvidence)[]) {
    expect(sites[id].note).toBe(fieldEvidence[id]);
    expect(fieldEvidence[id]).toContain('C6-41');
  }
  for (const id of ['pump', 'oasis'] as const) {
    expect(fieldEvidence[id]).toMatch(/04:13[\s\S]+04:17/);
  }
  expect(sites.pump.lead).toBe('hollow');
  expect(sites.hollow.lead).toBe('archive');
});

test('archive-first discoveries read in the order they were filed', async ({ page }, info) => {
  const slot = parseSave(readFileSync('game-tests/fixtures/Walker-7-Uncharted.json', 'utf-8'));
  const papers = ['archive', 'hollow', 'pump', 'ridge'] as const;
  slot.journey.fieldLog!.chapter = { visited: [...papers], surveyed: [], papers: [...papers] };
  const { errors } = await load(page, 'archive-first', slot);
  await page.keyboard.press('j');
  await page.locator('#field-papers').click();
  const filed = page.locator('#filed-papers');
  await expect(filed.locator('.field-paper-record h4')).toHaveText(papers.map(id => sites[id].name));
  const texts = await filed.locator('.field-paper-record .field-report-copy').allTextContents();
  expect(texts).toEqual(papers.map(id => fieldEvidence[id]));
  await expect(filed.getByText('Annex transfer order', { exact: false })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('archive-first-papers.jpg'), quality: 94 });
  await filed.getByRole('button', { name: 'Track Black Hollow' }).click();
  await expect(page.locator('#track-waypoint')).toHaveValue('hollow');
  expect(errors).toEqual([]);
});

import { test, expect } from '@playwright/test';
import { load } from './field-trial';
import { strikeResonance } from './resonance-strikes';

test('five-circuit playtest journey switches rhythms and clears partial charges', async ({page}) => {
  const {tick,errors} = await load(page,'935-Circuits');
  await page.keyboard.press('r');
  const panel = page.locator('#resonance-unit');
  await expect(panel).toBeVisible();
  const menu = page.locator('#resonance-target');
  const choices = await menu.locator('option:enabled').evaluateAll(options => options.map(o => (o as HTMLOptionElement).value));
  expect(choices.sort()).toEqual(['cruise','harvest','health','propagation','scope']);
  for (const [task, variation] of Object.entries({scope:'repair',health:'healing',harvest:'harvest',propagation:'propagation',cruise:'cruise'})) {
    await menu.selectOption(task,{force:true});
    await expect(panel).toHaveAttribute('data-variation',variation);
    await expect(panel).toHaveAttribute('data-charge','0');
    await page.locator('#resonance-strike').focus();
    await strikeResonance(page,tick);
    await expect(panel).toHaveAttribute('data-charge','2');
  }
  expect(errors).toEqual([]);
});

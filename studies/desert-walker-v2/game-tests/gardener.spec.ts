import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gardenerReady } from '../src/research';
import { parseSave } from '../src/saves';
import { load, strikeHarvest } from './field-trial';

const fixture = (name: string) =>
  parseSave(readFileSync('game-tests/fixtures/Walker-' + name + '.json', 'utf8'));

const saved = async (page: Page) => parseSave(await page.evaluate(() =>
  JSON.stringify(JSON.parse(localStorage.getItem('the-long-crossing.journeys.v1')!)[0])));

test('the retrofit marker uses the lifetime planting index and requires the research', () => {
  const old = fixture('88-Research');
  expect(old.journey.fieldLog?.chapter?.culture?.gardenerFrom).toBeUndefined();
  const ready = fixture('90-Fit');
  expect(gardenerReady(ready.journey.fieldLog!)).toBe(true);
  expect(ready.journey.fieldLog?.chapter?.culture?.gardenerFrom).toBeUndefined();

  const grove = fixture('90-Gardener');
  const culture = grove.journey.fieldLog!.chapter!.culture!;
  const start = culture.gardenerFrom!;
  expect(start).toBe(24);
  expect(culture.trail!.length).toBeGreaterThan(start);
  for (const value of [-1, 1.5, culture.trail!.length + 1]) {
    const invalid = structuredClone(grove);
    invalid.journey.fieldLog!.chapter!.culture!.gardenerFrom = value;
    expect(() => parseSave(JSON.stringify(invalid))).toThrow();
  }
  for (const key of ['intakeCompared', 'papers'] as const) {
    const invalid = structuredClone(grove);
    const chapter = invalid.journey.fieldLog!.chapter!;
    if (key === 'intakeCompared') delete chapter.culture!.intakeCompared;
    else chapter.papers = chapter.papers.filter(id => id !== 'greenhouse');
    expect(() => parseSave(JSON.stringify(invalid))).toThrow();
  }
  expect(parseSave(JSON.stringify(grove)).journey.fieldLog!.chapter!.culture).toEqual(culture);
});

for (const { name, contractFulfilled } of [
  { name: '90-Fit', contractFulfilled: false },
  { name: '90-Second', contractFulfilled: true },
]) {
  test('fits the Gardener, keeps the save on continue and replays the ending · ' + name, async ({ page }, info) => {
    test.setTimeout(210_000);
    await page.context().setOffline(true);
    await page.addInitScript(() =>
      localStorage.setItem('walker:game-settings:v1', JSON.stringify({ sound: false, quality: 'low' })));
    const { canvas, click, tick, errors } = await load(page, name);
    const initial = await saved(page);
    expect(Boolean(initial.journey.fieldLog?.contractFulfilled)).toBe(contractFulfilled);
    const progress = (contractFulfilled ? '2' : '1') + ' of 3 endings discovered';
    const titleStamp = (contractFulfilled ? 'Contract fulfilled · ' : '') + 'The Gardener · ' + progress;
    const before = initial.journey.fieldLog!.chapter!.culture!;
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

    async function openRetrofit() {
      await click('inspect');
      await page.getByRole('button', { name: 'Fit Gardener', exact: true }).evaluate((button: HTMLButtonElement) => button.click());
      await expect(page.locator('#resonance-unit')).toHaveAttribute('data-target', 'gardener');
    }

    await openRetrofit();
    await page.keyboard.press('Escape');
    expect((await saved(page)).journey.fieldLog!.chapter!.culture!.gardenerFrom).toBeUndefined();
    async function finishResonance() {
      await openRetrofit();
      await strikeHarvest(page, tick);
      await expect(page.locator('#resonance-unit')).toHaveAttribute('data-state', 'charged');
      await tick(.45, 2);
    }

    await page.evaluate(() => {
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'the-long-crossing.journeys.v1') throw new DOMException('Full', 'QuotaExceededError');
        setItem.call(this, key, value);
      };
      Reflect.set(window, 'restoreGardenerStorage', () => { Storage.prototype.setItem = setItem; });
    });
    await finishResonance();
    await expect(canvas).not.toHaveAttribute('data-retrieval', 'film');
    await expect(page.locator('#culture-note')).toContainText('Could not save the retrofit');
    expect((await saved(page)).journey.fieldLog!.chapter!.culture!.gardenerFrom).toBeUndefined();
    expect(await page.evaluate(() => !!window.walkerModel!.getObjectByName('Gardener cultivation rig')?.visible)).toBe(false);
    await page.evaluate(() => Reflect.get(window, 'restoreGardenerStorage')());

    await finishResonance();
    await expect(canvas).toHaveAttribute('data-retrieval', 'film');
    await expect(canvas).toHaveAttribute('data-ending', 'gardener');
    await expect.poll(async () => (await saved(page)).journey.fieldLog!.chapter!.culture!.gardenerFrom)
      .toBe(before.trail!.length + (before.discardedSteps ?? 0));
    const after = (await saved(page)).journey.fieldLog!.chapter!.culture!;
    expect(after.trail).toEqual(before.trail);
    expect(after.remaining).toBe(before.remaining);
    expect(after.pairsUsed).toBe(before.pairsUsed);
    expect(Boolean((await saved(page)).journey.fieldLog?.contractFulfilled)).toBe(contractFulfilled);

    await page.keyboard.press('Escape');
    await expect(canvas).toHaveAttribute('data-retrieval', 'credits');
    const credits = page.locator('#ending-credits');
    await expect(credits).toHaveAttribute('data-ending', 'gardener');
    await click('ending-skip-credits');
    await expect(page.locator('#ending-completion-title')).toHaveText('The Gardener');
    await expect(page.locator('#ending-completion-progress')).toHaveText(progress);
    await page.screenshot({ path: info.outputPath('gardener-stamp.jpg'), quality: 90, timeout: 60_000 });
    await click('ending-continue');
    await tick(.4, 2);
    await expect(credits).toHaveCount(0);
    await expect(canvas).toHaveAttribute('data-camera', 'culture');
    expect(await canvas.evaluate(el => el.closest('main')!.inert)).toBe(false);
    const continued = await saved(page);
    expect(continued.id).toBe(initial.id);
    expect(continued.journey.pose).toEqual(initial.journey.pose);
    expect(continued.journey.fieldLog!.chapter!.culture).toEqual(after);

    await click('inspect');
    await page.getByRole('button', { name: 'Replay Gardener ending', exact: true })
      .evaluate((button: HTMLButtonElement) => button.click());
    await expect(canvas).toHaveAttribute('data-retrieval', 'film');
    await click('skip-retrieval-film');
    await click('ending-skip-credits');
    await expect(page.locator('#ending-completion-progress')).toHaveText(progress);
    await click('ending-return-title');
    await expect(page.locator('#title-ending-stamp')).toHaveText(titleStamp);
    expect(errors).toEqual([]);
  });
}

for (const quality of ['high', 'low'] as const) {
  test('the established forest grows along the saved curve in ' + quality + ' quality', async ({ page }, info) => {
    const shaderErrors: string[] = [];
    page.on('console', message => {
      if (message.type() === 'error' && /shader error|VALIDATE_STATUS|WebGLProgram/i.test(message.text())) shaderErrors.push(message.text());
    });
    await page.context().setOffline(true);
    await page.addInitScript(preset =>
      localStorage.setItem('walker:game-settings:v1', JSON.stringify({ sound: false, quality: preset })), quality);
    if (quality === 'low') await page.setViewportSize({ width: 390, height: 844 });
    const { canvas, tick, click, errors } = await load(page, '90-Gardener');
    await expect(canvas).toHaveAttribute('data-quality-preset', quality);
    await expect(canvas).not.toHaveAttribute('data-retrieval', 'film');
    expect(await page.evaluate(() => !!window.walkerModel!.getObjectByName('Gardener cultivation rig'))).toBe(true);
    await click('goggles-drone');
    await tick(.2);
    await tick(.2, 30);
    await expect(canvas).toHaveAttribute('data-drone-phase', 'survey');
    await expect(canvas).toHaveAttribute('data-drone-expanded', 'true');
    await page.getByRole('button', { name: 'Controls', exact: true }).evaluate((button: HTMLButtonElement) => button.click());
    await page.locator('[data-drone-view="trail"]').evaluate((button: HTMLButtonElement) => button.click());
    await tick(.2, 25);
    await expect(canvas).toHaveAttribute('data-drone-preset', 'trail');
    await page.getByRole('button', { name: 'Hide controls', exact: true }).evaluate((button: HTMLButtonElement) => button.click());
    await tick(.2);
    expect(await page.evaluate(() => {
      let scene = window.walkerModel!;
      while (scene.parent) scene = scene.parent;
      const forest = scene.getObjectByName('Gardener forest');
      let visible = 0;
      forest?.traverseVisible(object => {
        if ((object as { isMesh?: boolean; count?: number }).isMesh &&
          (object as { count?: number }).count !== 0) visible++;
      });
      return visible;
    })).toBeGreaterThan(0);
    const metrics = await canvas.getAttribute('data-frame-metrics');
    expect(metrics).toBeTruthy();
    // The matched unmodified Trail shot uses 475 draws and 486,569 triangles.
    const { drawCalls, triangles } = JSON.parse(metrics!);
    expect(drawCalls).toBeLessThanOrEqual(quality === 'high' ? 535 : 515);
    expect(triangles).toBeLessThanOrEqual(quality === 'high' ? 795_000 : 575_000);
    console.log('Gardener ' + quality, metrics);
    mkdirSync('/tmp/forest90', { recursive: true });
    const screenshot = await page.screenshot({ type: 'jpeg', quality: 93, timeout: 60_000 });
    await info.attach('Forest ' + quality, { body: screenshot, contentType: 'image/jpeg' });
    writeFileSync('/tmp/forest90/forest-' + quality + '.jpg', screenshot);
    expect(shaderErrors).toEqual([]);
    expect(errors).toEqual([]);
  });
}

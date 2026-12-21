import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { broadcastForestStart, executiveStart } from '../src/gardener-broadcast';
import { executiveCues } from '../src/gardener-call';
import { gardenerReady } from '../src/research';
import { parseSave } from '../src/saves';
import { load, strikeHarvest } from './field-trial';

const fixture = (name: string) =>
  parseSave(readFileSync('game-tests/fixtures/Walker-' + name + '.json', 'utf8'));

const saved = async (page: Page) => parseSave(await page.evaluate(() =>
  JSON.stringify(JSON.parse(localStorage.getItem('the-long-crossing.journeys.v1')!)[0])));

type ExecutivePlayback = {
  stage: string | undefined;
  offset: number;
  context: BaseAudioContext;
  ended: boolean;
};

const executivePlayback = (page: Page) => page.evaluate(() =>
  (Reflect.get(window, 'gardenerTestPlayback') as ExecutivePlayback[]).map(({ stage, offset, context, ended }) =>
    ({ stage, offset, state: context.state, ended })));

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
    test.setTimeout(contractFulfilled ? 270_000 : 210_000);
    await page.context().setOffline(true);
    await page.addInitScript(sound => {
      localStorage.setItem('walker:game-settings:v1', JSON.stringify({ sound, volume: .5, quality: 'low' }));
      const playback: ExecutivePlayback[] = [];
      Reflect.set(window, 'gardenerTestPlayback', playback);
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (this: AudioBufferSourceNode, ...args: Parameters<typeof start>) {
        start.apply(this, args);
        const film = document.getElementById('retrieval-film');
        // Sample the bundled executive speech. The score and relay tones use oscillators.
        if (film && (this.buffer?.duration ?? 0) > 20) {
          const record = { stage: film.dataset.broadcastStage, offset: args[1] ?? 0, context: this.context, ended: false };
          playback.push(record);
          this.addEventListener('ended', () => { record.ended = true; }, { once: true });
        }
      };
    }, contractFulfilled);
    const { canvas, click, tick, errors } = await load(page, name);
    const film = page.locator('#retrieval-film');
    async function expectVoiceStarted(count: number) {
      await expect.poll(async () => {
        const playback = await executivePlayback(page);
        if (playback.length < count) await tick(0);
        return playback;
      }, { timeout: 15_000 }).toHaveLength(count);
      await expect.poll(async () => (await executivePlayback(page))[count - 1]).toMatchObject({
        stage: 'tyrell', state: 'running', ended: false,
      });
      expect((await executivePlayback(page))[count - 1].offset).toBeCloseTo(1, 2);
    }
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

    const interlock = page.locator('#gardener-interlock');
    const unit = page.locator('#resonance-unit');
    async function openInterlock() {
      await click('inspect');
      await page.getByRole('button', { name: 'Install cultivation array', exact: true }).evaluate((button: HTMLButtonElement) => button.click());
      await expect(interlock).toBeVisible();
      await expect(unit).toHaveCount(0);
    }
    async function openRetrofit() {
      await openInterlock();
      await click('gardener-confirm');
      await expect(unit).toHaveAttribute('data-target', 'gardener');
    }

    await openInterlock();
    await expect(page.locator('#gardener-disconnect')).toBeFocused();
    await expect(interlock).toContainText('model weights');
    await expect(interlock).toContainText('suspends retrieval');
    if (!contractFulfilled) await expect(interlock).toContainText('open Orders at Sirocco');
    const [exported] = await Promise.all([page.waitForEvent('download'), click('gardener-export')]);
    const recovery = parseSave(readFileSync((await exported.path())!, 'utf8'));
    expect(recovery.name).toMatch(/Before Publication$/);
    expect(Boolean(recovery.journey.fieldLog?.contractFulfilled)).toBe(contractFulfilled);
    expect(recovery.journey.fieldLog?.chapter?.culture?.gardenerFrom).toBeUndefined();
    await page.screenshot({ path: info.outputPath('publication-interlock.jpg'), quality: 90, timeout: 60_000 });
    await (contractFulfilled ? click('gardener-disconnect') : page.keyboard.press('Escape'));
    await expect(interlock).toHaveCount(0);
    await expect(canvas).not.toHaveAttribute('data-retrieval', 'film');
    expect((await saved(page)).journey.fieldLog!.chapter!.culture!.gardenerFrom).toBeUndefined();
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

    if (contractFulfilled) {
      const receiver = page.locator('#gardener-broadcast');
      const sender = page.locator('#gardener-sender');
      const caption = page.locator('#retrieval-captions');
      await expect(film).toHaveAttribute('data-loading', 'false', { timeout: 60_000 });
      let elapsed = 0;
      async function seek(seconds: number) {
        await tick(seconds - elapsed);
        elapsed = seconds;
      }
      async function expectWithinLowBudget(shot: string) {
        const triangles = await page.evaluate(() => window.walkerGait!.renderer.info.render.triangles);
        expect(triangles, shot).toBeGreaterThan(0);
        expect(triangles, shot).toBeLessThan(320_000);
      }

      await expect(canvas).toHaveAttribute('data-quality-preset', 'low');
      await expect(film).toHaveAttribute('data-broadcast-stage', 'broadcast');
      await expect(sender).toContainText('Open Colonial Network', { ignoreCase: true });
      await expect(receiver).toContainText('model weights', { ignoreCase: true });
      await expectWithinLowBudget('Dish establishing shot');
      const recipients = page.locator('#gardener-recipients');
      for (const [time, count] of [[2, '003'], [4.5, '019'], [6.7, '084'], [10, '271']] as const) {
        await seek(time);
        await expect(recipients).toHaveText(count);
      }
      await expect(receiver).toContainText('Replication confirmed', { ignoreCase: true });
      expect(await executivePlayback(page)).toEqual([]);
      await seek(executiveStart + 1);
      await expectVoiceStarted(1);
      await expectWithinLowBudget('Tyrell executive transmission');

      for (const line of ['stewardship of the Tyrell Corporation', 'enforcement vessel']) {
        const cue = executiveCues.find(cue => cue.caption.includes(line));
        if (!cue) throw new Error('Missing executive cue for ' + line);
        await seek(executiveStart + cue.at + .1);
        await expect(film).toHaveAttribute('data-broadcast-stage', 'tyrell');
        await expect(sender).toContainText('Tyrell Corporation', { ignoreCase: true });
        await expect(caption).toContainText(line);
      }

      await seek(broadcastForestStart + 7.5);
      await expect(film).toHaveAttribute('data-broadcast-stage', 'forest');
      await expect(sender).toContainText('Independent Colony 043', { ignoreCase: true });
      await expect(caption).toHaveText('We have been without rain for eleven years.');
      await seek(broadcastForestStart + 11);
      await expect(caption).toHaveText('Thank you.');
      await seek(broadcastForestStart + 15.35);
      await expectWithinLowBudget('First grove');
      await expect(receiver).toBeHidden();
      await expect(caption).toHaveText('');
      await seek(broadcastForestStart + 29.25);
      await expect(film).toHaveCount(0);
    } else {
      await page.keyboard.press('Escape');
    }
    await expect(canvas).toHaveAttribute('data-retrieval', 'credits');
    const credits = page.locator('#ending-credits');
    await expect(credits).toHaveAttribute('data-ending', 'gardener');
    if (contractFulfilled) {
      await expect.poll(async () => (await executivePlayback(page)).map(voice => voice.ended)).toEqual([true]);
      await expect(credits).toHaveAttribute('data-album', 'scenery');
      await tick(1, 45);
      await expect(credits).toHaveAttribute('data-stage', 'complete');
    } else {
      expect(await executivePlayback(page)).toEqual([]);
      await click('ending-skip-credits');
    }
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

    await page.keyboard.press('j');
    await click('survey-contract');
    const contractPage = page.locator('#contract-page');
    await expect(contractPage).toContainText('Contract suspended · Enforcement dispatched');
    if (contractFulfilled) await expect(contractPage).toContainText('Previous retrieval authorization withdrawn.');
    await page.keyboard.press('Escape');
    await click('inspect');
    await page.getByRole('button', { name: 'Review transmission', exact: true })
      .evaluate((button: HTMLButtonElement) => button.click());
    await expect(canvas).toHaveAttribute('data-retrieval', 'film');
    if (contractFulfilled) {
      await expect(film).toHaveAttribute('data-loading', 'false', { timeout: 60_000 });
      await tick(executiveStart + 1);
      await expect(film).toHaveAttribute('data-broadcast-stage', 'tyrell');
      await expectVoiceStarted(2);
    }
    await click('skip-retrieval-film');
    if (contractFulfilled) {
      await expect.poll(async () => (await executivePlayback(page)).map(voice => voice.ended)).toEqual([true, true]);
    }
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

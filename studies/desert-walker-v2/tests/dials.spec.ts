import { expect, test, type Locator, type Page } from '@playwright/test';

const volumeKnob = 'Radio volume knob';
const stationSelector = 'Radio station selector';
const tuningKnob = 'Radio tuning knob';
const tuningNeedle = 'Radio tuning needle';
const clockFace = 'Clock face';
const clockHand = 'Clock hand';
const clockCrown = 'Clock crown';

async function project(page: Page, name: string) {
  return page.evaluate((name) => {
    const camera = window.walkerGait!.camera;
    const object = window.walkerModel!.getObjectByName(name);
    if (!object) throw new Error('Missing cockpit object ' + name);
    const point = object.getWorldPosition(camera.position.clone()).project(camera);
    if (Math.abs(point.x) >= 1 || Math.abs(point.y) >= 1 || Math.abs(point.z) >= 1) {
      throw new Error(name + ' is outside the cockpit view at ' + point.toArray().join(', '));
    }
    const bounds = document.querySelector('#walker')!.getBoundingClientRect();
    return {
      x: bounds.left + bounds.width * (1 + point.x) / 2,
      y: bounds.top + bounds.height * (1 - point.y) / 2,
    };
  }, name);
}

function rotation(page: Page, name: string) {
  return page.evaluate(name => window.walkerModel!.getObjectByName(name)!.quaternion.toArray(), name);
}

function cameraRotation(page: Page) {
  return page.evaluate(() => window.walkerGait!.camera.quaternion.toArray());
}

function needlePosition(page: Page) {
  return page.evaluate(name => window.walkerModel!.getObjectByName(name)!.position.toArray(), tuningNeedle);
}

async function setRange(range: Locator, value: string) {
  await range.evaluate((el: HTMLInputElement, value) => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

async function observeReceiverAudio(page: Page) {
  await page.addInitScript(() => {
    const destinations = new WeakMap<AudioNode, AudioNode>();
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (this: AudioNode, destination: AudioNode | AudioParam, ...ports: number[]) {
      if (destination instanceof AudioNode) destinations.set(this, destination);
      return Reflect.apply(connect, this, [destination, ...ports]);
    };

    let receiver: BaseAudioContext | undefined;
    let staticGain: AudioParam | undefined;
    let staticTarget = 0;
    let clicks = 0;
    let lastClickAt = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const filter = destinations.get(this);
      const gain = filter && destinations.get(filter);
      // The receiver's two-second noise loop feeds a band-pass filter, then a gain.
      if (this.loop && this.buffer?.duration === 2 && filter instanceof BiquadFilterNode &&
          filter.type === 'bandpass' && gain instanceof GainNode) {
        receiver = this.context;
        staticGain = gain.gain;
      } else if (this.context === receiver && !this.loop && this.buffer) {
        clicks++;
        lastClickAt = this.context.currentTime;
      }
      return start.apply(this, args);
    };
    const setTargetAtTime = AudioParam.prototype.setTargetAtTime;
    AudioParam.prototype.setTargetAtTime = function (target, time, constant) {
      if (this === staticGain) staticTarget = target;
      return setTargetAtTime.call(this, target, time, constant);
    };
    Reflect.set(window, 'readReceiverAudio', () => ({
      running: receiver?.state === 'running',
      staticTarget,
      clicks,
      secondsAfterClick: (receiver?.currentTime ?? 0) - lastClickAt,
    }));
  });
  return () => page.evaluate(() => (
    Reflect.get(window, 'readReceiverAudio') as () => {
      running: boolean;
      staticTarget: number;
      clicks: number;
      secondsAfterClick: number;
    }
  )());
}

test('Cockpit radio dials and clock drag independently of the camera and match their panels', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const receiverAudio = await observeReceiverAudio(page);
  await page.setViewportSize({ width: 980, height: 712 });
  await page.goto('/?pilot&dunes&measure&export');
  const canvas = page.locator('#walker');
  const panel = page.locator('#instrument');
  await expect(canvas).toHaveAttribute('data-ready', 'true', { timeout: 40_000 });
  await page.mouse.move(485, 280);
  await page.mouse.down();
  await page.mouse.move(586, 226);
  await page.mouse.up();
  const initialCamera = await cameraRotation(page);

  async function tap(name: string) {
    const { x, y } = await project(page, name);
    await page.mouse.click(x, y);
  }

  async function drag(name: string, dx: number, dy: number) {
    const { x, y } = await project(page, name);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 3 });
    await page.mouse.up();
    await expect(panel).toBeHidden();
    expect(await cameraRotation(page)).toEqual(initialCamera);
  }

  const initialVolume = await rotation(page, volumeKnob);
  await drag(volumeKnob, 0, -78);
  const raisedVolume = await rotation(page, volumeKnob);
  expect(raisedVolume).not.toEqual(initialVolume);
  await expect(canvas).toHaveAttribute('data-sound', 'off');
  await expect(canvas).toHaveAttribute('data-radio', 'off');
  expect(await receiverAudio()).toMatchObject({ clicks: 0, staticTarget: 0 });

  const initialStation = await rotation(page, stationSelector);
  const initialNeedle = await needlePosition(page);
  await drag(stationSelector, 70, 0);
  expect(await rotation(page, stationSelector)).not.toEqual(initialStation);
  expect(await needlePosition(page)).not.toEqual(initialNeedle);

  await tap(volumeKnob);
  await expect(panel.locator('h2')).toHaveText('Radio');
  const frequency = panel.getByRole('slider', { name: 'Tuning' });
  const volume = panel.getByRole('slider', { name: 'Volume' });
  await expect(frequency).toHaveValue('2');
  expect(Number(await volume.inputValue())).toBeGreaterThan(0);
  await panel.getByRole('button', { name: 'Enable audio' }).click();
  await expect(canvas).toHaveAttribute('data-radio', 'ch2');
  await expect.poll(async () => (await receiverAudio()).running).toBe(true);
  expect(await receiverAudio()).toMatchObject({ clicks: 0, staticTarget: 0 });

  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  const target = await project(page, tuningKnob);
  await page.mouse.move(target.x, target.y);
  await page.mouse.down();
  await page.mouse.move(target.x - 35, target.y);
  const midDragAudio = await receiverAudio();
  expect(midDragAudio.clicks).toBeGreaterThan(0);
  expect(midDragAudio.staticTarget).toBeGreaterThan(0);
  await page.mouse.up();
  expect((await receiverAudio()).clicks).toBe(midDragAudio.clicks);
  await expect(panel).toBeHidden();

  await tap(tuningKnob);
  await expect(panel.locator('h2')).toHaveText('Radio');
  // Allow the preceding detent to decay before exercising the panel control.
  await expect.poll(async () => (await receiverAudio()).secondsAfterClick).toBeGreaterThan(.08);
  const beforePanelVolume = (await receiverAudio()).clicks;
  await setRange(volume, '28');
  expect(await rotation(page, volumeKnob)).not.toEqual(raisedVolume);
  expect((await receiverAudio()).clicks).toBeGreaterThan(beforePanelVolume);
  const previousTuning = await rotation(page, tuningKnob);
  await panel.getByRole('button', { name: 'CH 01' }).click();
  await expect(canvas).toHaveAttribute('data-radio', 'ch1');
  expect(await rotation(page, tuningKnob)).not.toEqual(previousTuning);
  await expect.poll(async () => (await receiverAudio()).staticTarget).toBe(0);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();

  await drag(tuningKnob, 35, 0);
  await expect(canvas).toHaveAttribute('data-radio', 'static');
  await tap(tuningKnob);
  expect(Number(await frequency.inputValue())).toBeGreaterThan(1.2);
  expect(Number(await frequency.inputValue())).toBeLessThan(1.8);
  await panel.getByRole('button', { name: 'Mute audio' }).click();
  const mutedClicks = (await receiverAudio()).clicks;
  await setRange(frequency, '2.5');
  await expect(canvas).toHaveAttribute('data-radio', 'off');
  expect(await receiverAudio()).toMatchObject({ clicks: mutedClicks, staticTarget: 0 });
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();

  // A cancelled grab must release the dial, so later pointer movement adjusts neither it nor the camera.
  const cancelledTarget = await project(page, volumeKnob);
  await canvas.evaluate(el => {
    el.addEventListener('pointerdown', (event) => {
      el.addEventListener('cancel-dial-test', () => {
        el.dispatchEvent(new PointerEvent('pointercancel', { pointerId: (event as PointerEvent).pointerId, bubbles: true }));
      }, { once: true });
    }, { once: true });
  });
  await page.mouse.move(cancelledTarget.x, cancelledTarget.y);
  await page.mouse.down();
  await page.mouse.move(cancelledTarget.x, cancelledTarget.y - 10);
  const beforeCancel = await rotation(page, volumeKnob);
  await canvas.dispatchEvent('cancel-dial-test');
  await page.mouse.move(cancelledTarget.x, cancelledTarget.y - 90);
  await page.mouse.up();
  expect(await rotation(page, volumeKnob)).toEqual(beforeCancel);
  expect(await cameraRotation(page)).toEqual(initialCamera);
  await expect(panel).toBeHidden();

  await tap(clockFace);
  await expect(panel.locator('h2')).toHaveText('Clock & weather');
  const previousHand = await rotation(page, clockHand);
  await panel.getByRole('button', { name: 'Night' }).click();
  await expect(canvas).toHaveAttribute('data-hour', '23.000');
  expect(await rotation(page, clockHand)).not.toEqual(previousHand);
  const nightCrown = await rotation(page, clockCrown);
  await panel.getByRole('button', { name: 'Run clock' }).click();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();

  await drag(clockCrown, 25, 0);
  const hour = Number(await canvas.getAttribute('data-hour'));
  expect(hour).toBeGreaterThan(0);
  expect(hour).toBeLessThan(3);
  expect(await rotation(page, clockCrown)).not.toEqual(nightCrown);
  await tap(clockFace);
  await expect(panel.getByRole('button', { name: 'Run clock' })).toBeVisible();
  const hours = panel.getByRole('slider', { name: 'Local time' });
  expect(Math.abs(Number(await hours.inputValue()) - hour * 60)).toBeLessThan(1.1);
  expect(errors).toEqual([]);
});

test('Touch adjusts the radio volume knob without panning at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?pilot&dunes&measure&export');
  await expect(page.locator('#walker')).toHaveAttribute('data-ready', 'true', { timeout: 40_000 });

  const touch = await page.context().newCDPSession(page);
  async function swipe(x: number, y: number, dx: number, dy: number) {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ x: x + dx, y: y + dy }],
    });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  try {
    const forward = await cameraRotation(page);
    await swipe(85, 286, 185, -42);
    const console = await cameraRotation(page);
    expect(console).not.toEqual(forward);
    const { x, y } = await project(page, volumeKnob);
    const initialVolume = await rotation(page, volumeKnob);
    await swipe(x, y, 0, -75);
    expect(await rotation(page, volumeKnob)).not.toEqual(initialVolume);
    expect(await cameraRotation(page)).toEqual(console);
    await expect(page.locator('#instrument')).toBeHidden();
  } finally {
    await touch.detach();
  }
});

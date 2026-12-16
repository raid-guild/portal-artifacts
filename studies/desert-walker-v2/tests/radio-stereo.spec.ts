import { expect, test, type Page } from '@playwright/test';

async function openRadio(page: Page, suffix = '') {
  await page.addInitScript(() => {
    const panners: StereoPannerNode[] = [];
    const watched = new Map<HTMLMediaElement, { context: AudioContext; count: number }>();
    const inputs = new WeakMap<StereoPannerNode, GainNode>();
    const meters = new WeakMap<BaseAudioContext, { analyser: AnalyserNode; samples: Float32Array<ArrayBuffer> }[]>();
    const targets = new WeakMap<AudioParam, number>();
    const filters = new WeakMap<GainNode, BiquadFilterNode>();
    const playCalls = new WeakMap<HTMLMediaElement, number>();
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      playCalls.set(this, (playCalls.get(this) ?? 0) + 1);
      return play.call(this);
    };
    Reflect.set(window, 'finishRadioSpot', () => {
      const spot = [...watched.keys()].find(media => media.dataset.radioRole === 'spot')!;
      spot.currentTime = spot.duration - .1;
    });
    const createPanner = AudioContext.prototype.createStereoPanner;
    AudioContext.prototype.createStereoPanner = function () {
      const panner = createPanner.call(this);
      panners.push(panner);
      return panner;
    };
    const createMediaSource = AudioContext.prototype.createMediaElementSource;
    AudioContext.prototype.createMediaElementSource = function (media) {
      if (media.dataset.radioRole) {
        watched.set(media, { context: this, count: (watched.get(media)?.count ?? 0) + 1 });
      }
      return createMediaSource.call(this, media);
    };
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (this: AudioNode, destination: AudioNode | AudioParam, ...ports: number[]) {
      if (this instanceof BiquadFilterNode && destination instanceof GainNode) filters.set(destination, this);
      if (this instanceof GainNode && destination instanceof StereoPannerNode) inputs.set(destination, this);
      if (this instanceof StereoPannerNode && destination instanceof GainNode && !meters.has(this.context)) {
        const context = this.context;
        const splitter = context.createChannelSplitter(2);
        Reflect.apply(connect, destination, [splitter]);
        meters.set(context, [0, 1].map(channel => {
          const analyser = context.createAnalyser();
          analyser.fftSize = 1024;
          Reflect.apply(connect, splitter, [analyser, channel, 0]);
          return { analyser, samples: new Float32Array(analyser.fftSize) };
        }));
      }
      return Reflect.apply(connect, this, [destination, ...ports]);
    };
    const setTargetAtTime = AudioParam.prototype.setTargetAtTime;
    AudioParam.prototype.setTargetAtTime = function (target, time, constant) {
      targets.set(this, target);
      return setTargetAtTime.call(this, target, time, constant);
    };
    Reflect.set(window, 'stereoReceiver', () => {
      const context = watched.values().next().value?.context;
      return {
        sources: [...watched].map(([media, source]) => ({
          role: media.dataset.radioRole,
          paused: media.paused,
          seconds: media.currentTime,
          count: source.count,
          plays: playCalls.get(media) ?? 0,
        })),
        speakers: panners.filter(panner => panner.context === context).map(panner => {
          const input = inputs.get(panner);
          const gain = input?.gain;
          const filter = input && filters.get(input);
          return {
            pan: targets.get(panner.pan) ?? panner.pan.value,
            gain: gain ? targets.get(gain) ?? gain.value : 0,
            lowpass: filter?.type === 'lowpass' ? filter.frequency.value : null,
          };
        }),
        rms: ((context && meters.get(context)) ?? []).map(({ analyser, samples }) => {
          analyser.getFloatTimeDomainData(samples);
          return Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
        }),
      };
    });
  });

  const mix = () => page.evaluate(() => Reflect.get(window, 'stereoReceiver')() as {
    sources: { role: string; paused: boolean; seconds: number; count: number; plays: number }[];
    speakers: { pan: number; gain: number; lowpass: number | null }[];
    rms: number[];
  });
  await page.goto('/?pilot&dunes' + suffix);
  const canvas = page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready', 'true', { timeout: 40_000 });
  await page.locator('#inspect').click();
  const panel = page.locator('#instrument');
  await panel.getByRole('button', { name: 'Radio', exact: true }).click();
  await panel.getByRole('button', { name: 'Enable audio' }).click();
  await panel.getByRole('slider', { name: 'Volume' }).focus();
  await page.keyboard.press('End');
  await expect.poll(async () => (await mix()).sources.some(source =>
    source.role === 'station' && !source.paused && source.seconds > .2)).toBe(true);
  await expect.poll(async () => {
    const [left = 0, right = 0] = (await mix()).rms;
    return Math.min(left, right);
  }).toBeGreaterThan(.001);
  await expect.poll(async () => (await mix()).speakers.length).toBe(3);
  return { canvas, panel, mix };
}

test('Radio stereo follows the walking listener between the cockpit and aft speaker', async ({ page }) => {
  test.setTimeout(180_000);
  const { canvas, mix } = await openRadio(page);
  const [seatedCockpit, seatedAft] = (await mix()).speakers;
  expect(seatedCockpit.gain).toBeGreaterThan(seatedAft.gain);

  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Stand up' }).click();
  await expect(canvas).toHaveAttribute('data-camera', 'deck');
  await page.keyboard.down('w');
  try {
    await expect.poll(async () => Number(await canvas.getAttribute('data-deck-x')), {
      timeout: 60_000,
    }).toBeGreaterThan(1.6);
  } finally {
    await page.keyboard.up('w');
  }

  const [aftCockpit, aftSpeaker] = (await mix()).speakers;
  expect(aftCockpit.gain).toBeLessThan(seatedCockpit.gain);
  expect(aftSpeaker.gain).toBeGreaterThan(aftCockpit.gain);
  expect(aftSpeaker.gain).toBeLessThan(seatedCockpit.gain);
  expect(aftSpeaker.pan).toBeGreaterThan(.1);
  await expect.poll(async () => {
    const [left = 0, right = 0] = (await mix()).rms;
    return right > .001 && right > left * 1.12;
  }).toBe(true);

  // The deck turns 0.004 radians per drag pixel.
  const bounds = (await canvas.boundingBox())!;
  const x = bounds.x + 90;
  const y = bounds.y + bounds.height * .3;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 785, y);
  await page.mouse.up();
  await expect.poll(async () => (await mix()).speakers[1].pan).toBeLessThan(-.1);
  await expect.poll(async () => {
    const [left = 0, right = 0] = (await mix()).rms;
    return left > .001 && left > right * 1.12;
  }).toBe(true);

  await page.getByRole('button', { name: 'Sound on', exact: true }).click();
  await expect.poll(async () => (await mix()).sources.every(source => source.paused)).toBe(true);
  await expect.poll(async () => {
    const [left = 1, right = 1] = (await mix()).rms;
    return Math.max(left, right);
  }).toBeLessThan(.00001);
  expect((await mix()).sources.every(source => source.count === 1)).toBe(true);
});

test('Radio sound follows the open hatch outside and returns to the cabin without restarting', async ({ page }) => {
  test.setTimeout(110_000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const { canvas, panel, mix } = await openRadio(page, '&export');

  // Let the first scheduled break start, then finish the clip to measure uninterrupted music.
  await expect(panel.locator('.cab-receiver-station')).toHaveText('RaidGuild · On air', { timeout: 25_000 });
  await page.evaluate(() => Reflect.get(window, 'finishRadioSpot')());
  await expect(panel.locator('.cab-receiver-station')).toHaveText('Walker Radio');
  const station = async () => (await mix()).sources.find(source => source.role === 'station')!;
  await expect.poll(async () => (await station()).paused).toBe(false);
  const start = await station();
  const [front, rear, hatch] = (await mix()).speakers;
  expect(hatch.gain).toBeLessThan(.004);
  expect(hatch.lowpass).toBeCloseTo(1200);

  // Drive the walking and stair animation clock without accelerating the radio.
  await page.evaluate(() => {
    const frames = new Map<number, FrameRequestCallback>();
    let next = 0;
    let now = performance.now();
    Object.defineProperty(performance, 'now', { value: () => now });
    window.requestAnimationFrame = callback => {
      frames.set(++next, callback);
      return next;
    };
    window.cancelAnimationFrame = id => { frames.delete(id); };
    Reflect.set(window, 'advanceRadioWalk', (seconds: number) => {
      now += seconds * 1000;
      const callbacks = [...frames.values()];
      frames.clear();
      callbacks.forEach(callback => callback(now));
    });
  });
  const advance = (seconds: number, count = 1) => page.evaluate(([dt, count]) => {
    const advanceFrame: (seconds: number) => void = Reflect.get(window, 'advanceRadioWalk');
    const renderer = window.walkerGait!.renderer;
    const render = renderer.render;
    try {
      renderer.render = () => {};
      for (let step = 0; step < count; step++) advanceFrame(dt);
    } finally {
      renderer.render = render;
    }
  }, [seconds, count]);
  const move = async (key: string, count: number) => {
    await canvas.focus();
    await page.keyboard.down(key);
    try {
      await advance(.22, count);
    } finally {
      await page.keyboard.up(key);
    }
  };

  await page.keyboard.press('Escape');
  await page.locator('#stabilize').evaluate(button => (button as HTMLButtonElement).click());
  await page.locator('#stand').evaluate(button => (button as HTMLButtonElement).click());
  await advance(.4);
  await move('w', 11);
  await page.locator('#hatch-toggle').evaluate(button => (button as HTMLButtonElement).click());
  await advance(1.2);
  await expect(canvas).toHaveAttribute('data-hatch', 'open');
  await page.locator('#descend').evaluate(button => (button as HTMLButtonElement).click());
  await expect(canvas).toHaveAttribute('data-camera', 'stairs');
  await advance(2.4);
  await expect(canvas).toHaveAttribute('data-camera', 'stairs');
  const [descendingFront, descendingRear, descendingHatch] = (await mix()).speakers;
  expect(descendingHatch.gain).toBeGreaterThan(.01);
  expect(descendingFront.gain + descendingRear.gain).toBeLessThan(front.gain + rear.gain);
  expect((await station()).paused).toBe(false);

  await advance(1.6);
  await expect(canvas).toHaveAttribute('data-camera', 'outside');
  const [outsideFront, outsideRear, landing] = (await mix()).speakers;
  expect(outsideFront.gain + outsideRear.gain).toBeLessThan(.01);
  expect(landing.gain).toBeGreaterThan(.02);
  expect(landing.gain).toBeLessThan((front.gain + rear.gain) * .27);
  await expect.poll(async () => Math.max(...(await mix()).rms)).toBeGreaterThan(.0001);

  const bounds = (await canvas.boundingBox())!;
  const x = bounds.x + bounds.width * .5;
  const y = bounds.y + bounds.height * .3;
  const turn = async (pixels: number) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + pixels, y);
    await page.mouse.up();
  };
  await page.locator('#find-stairs').evaluate(button => (button as HTMLButtonElement).click());
  await advance(.3);
  await turn(210);
  const oneSide = (await mix()).speakers[2].pan;
  await turn(-420);
  const otherSide = (await mix()).speakers[2].pan;
  expect(Math.abs(oneSide)).toBeGreaterThan(.25);
  expect(Math.abs(otherSide)).toBeGreaterThan(.25);
  expect(oneSide * otherSide).toBeLessThan(0);

  await page.locator('#find-stairs').evaluate(button => (button as HTMLButtonElement).click());
  await advance(.3);
  const nearGain = (await mix()).speakers[2].gain;
  await move('s', 13);
  expect((await mix()).speakers[2].gain).toBeLessThan(nearGain * .75);
  expect((await station()).paused).toBe(false);
  await move('w', 13);
  await expect(page.locator('#board')).toBeVisible();
  await page.locator('#board').evaluate(button => (button as HTMLButtonElement).click());
  await advance(4);
  await expect(canvas).toHaveAttribute('data-camera', 'deck');
  const [returnedFront, returnedRear, returnedHatch] = (await mix()).speakers;
  expect(returnedFront.gain + returnedRear.gain).toBeGreaterThan(landing.gain * 2);
  expect(returnedHatch.gain).toBeLessThan(.004);
  const end = await station();
  expect(end.paused).toBe(false);
  expect(end.plays).toBe(start.plays);
  expect(end.seconds).toBeGreaterThan(start.seconds);
});

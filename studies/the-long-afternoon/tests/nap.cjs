const { chromium } = require('playwright')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
const assert = require('node:assert/strict')
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    const url = pathToFileURL(
      path.resolve(__dirname, '../../../public/the-long-afternoon/index.html'),
    ).href
    const errors = []
    async function load(page) {
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(url)
      if (page.viewportSize().width < 400) await page.click('#initialSound')
      await page.click('#begin')
      await page.waitForFunction(() => ready)
    }
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    await load(p)
    const key = (k) => p.keyboard.press(k)
    const line = () =>
      p.evaluate(() => [
        rig.remaining,
        rig.mode,
        rig.aim,
        rig.cast,
        onWater(rig.remaining),
      ])
    const awake = () =>
      p.waitForFunction(
        () =>
          nap.age < 0 &&
          nap.waking === null &&
          nap.wrist === 0 &&
          nap.nod === 0,
      )
    // Changing the time of day must not swallow the shortcut. Some
    // embedded browsers send the character without a physical code.
    assert.equal(await p.locator('#doze').count(), 0)
    await p.click('#lighting')
    await key('Shift+n')
    assert(await p.evaluate(() => hours.hidden && nap.age >= 0))
    await key('n')
    await awake()
    await p.evaluate(() =>
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'n' })),
    )
    assert(await p.evaluate(() => nap.age >= 0 && nap.waking === null))
    await key('n')
    await awake()
    await key('r')
    await p.waitForFunction(
      () =>
        rig.mode === 'water' &&
        rig.remaining < 1 &&
        sound.ctx?.state === 'running',
    )
    const saved = await line()
    const sample = await p.evaluate(() => {
      const cues = []
      const play = sound.play.bind(sound)
      sound.play = (b, ...args) => {
        if ([1.45, 2.64].includes(b.duration)) {
          const data = b.getChannelData(0)
          if (
            !data.every(Number.isFinite) ||
            !data.some((x) => Math.abs(x) > 0.002)
          )
            throw Error('Invalid nap sound')
          cues.push(b.duration)
        }
        return play(b, ...args)
      }
      stir()
      const tip = tipAt(elapsed, 0)
      advanceNap(napDelay - 0.1)
      if (nap.nod || nap.age >= 0) throw Error('Too early')
      const samples = []
      for (const t of [4.3, 6.5, 14, 26, 28.6, 86]) {
        advanceNap(t - nap.age)
        paint()
        const [x, y] = castPose().grip,
          grip = rodShape(elapsed, 0)[0]
        if (Math.hypot(grip[0] - x, grip[1] - y) > 0.01)
          throw Error('Lost grip')
        samples.push([
          nap.nod,
          nap.wrist,
          nap.breath,
          tipAt(elapsed, 0).y - tip.y,
        ])
      }
      sound.play = play
      return { samples, cues }
    })
    assert.deepEqual(sample.cues, [1.45, 2.64])
    const [nod, catchSelf, wrist, sleep, breath] = sample.samples
    assert(
      nod[0] > catchSelf[0] &&
        wrist[1] >= 1 &&
        wrist[0] < 0.2 &&
        sleep[0] === 1 &&
        sleep[3] > 40 &&
        breath[2] > sleep[2],
    )
    assert.deepEqual(await line(), saved)
    await key('p')
    const frozen = await p.evaluate(() => nap.age)
    await p.waitForTimeout(200)
    assert.equal(await p.evaluate(() => nap.age), frozen)
    await key('p')
    await p.click('#lighting')
    await p.getByRole('button', { name: 'Night', exact: true }).click()
    await p.waitForFunction(() => light[2] === 1)
    assert(await p.evaluate(() => nap.nod === 1 && !nap.waking))
    await p.mouse.click(1095, 530)
    await awake()
    assert.deepEqual(await line(), saved)
    await key('n')
    assert(await p.evaluate(() => nap.age >= 0 && nap.waking === null))
    await p.evaluate(() => advanceNap(12))
    await key('r')
    await awake()
    assert(await p.evaluate((v) => rig.remaining < v, saved[0]))
    await p.evaluate(() => {
      for (let i = 0; i < 24 && rig.mode !== 'held'; i++) {
        if (rig.mode === 'water') reel()
        updateFishing(0.42)
      }
    })
    await p.waitForFunction(() => readyToCast())
    await key('n')
    await p.evaluate(() => advanceNap(32))
    await p.keyboard.down('c')
    await p.waitForFunction(() => rig.mode === 'draw' && nap.age < 0)
    await p.evaluate(() => advanceNap(120))
    assert(await p.evaluate(() => nap.age === -napDelay))
    await p.keyboard.up('c')
    await p.waitForFunction(() => rig.mode === 'water' && rig.remaining === 1)
    await key('n')
    await p.evaluate(() => advanceNap(32))
    await key('w')
    await p.waitForFunction(() => trip.time > 1)
    assert(
      await p.evaluate(() => {
        advanceNap(100)
        return nap.age === -napDelay && !nap.wrist
      }),
    )
    await key('n')
    assert(await p.evaluate(() => away() && nap.age < 0))
    await p.close()
    const mobile = await browser.newPage({
      hasTouch: true,
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    })
    await load(mobile)
    assert(
      await mobile.evaluate(() => {
        advanceNap(napDelay + 4.3)
        if (nap.nod > 0) return false
        advanceNap(28)
        paint()
        return nap.nod === 1 && nap.breath <= 0.28 && !sound.ctx
      }),
    )
    await mobile.touchscreen.tap(170, 415)
    await mobile.waitForFunction(
      () => nap.age < 0 && !nap.nod && drops.length > 0,
    )
    await mobile.evaluate(() => advanceNap(napDelay + 1))
    assert(await mobile.evaluate(() => nap.age >= 0 && nap.waking === null))
    await mobile.touchscreen.tap(305, 680)
    await mobile.waitForFunction(() => nap.age < 0)
    assert.deepEqual(errors, [])
    console.log(
      'Nap timing, breath, audio, partial line, pause, lighting, wake, reel, casting, dune, touch and reduced motion passed.',
    )
  } finally {
    await browser.close()
  }
})()

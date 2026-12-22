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
      await page.click('#begin')
      await page.waitForFunction(() => ready)
    }
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    const local = (hour, min = 0) => new Date(2026, 11, 20, hour, min)
    await p.clock.setFixedTime(local(18, 30))
    await load(p)
    assert.deepEqual(await p.evaluate(() => light), [0, 1, 0])
    await p.clock.setFixedTime(local(23))
    await p.waitForFunction(() => light[2] === 1)
    assert.deepEqual(
      await p.evaluate(() => [0, 24, 6.25, 12, 18.5, 19.25].map(sunClock)),
      [
        [0, 0, 1],
        [0, 0, 1],
        [1, 0, 0],
        [0, 0, 0],
        [0, 1, 0],
        [0, 0.5, 0.5],
      ],
    )
    await p.click('#lighting')
    await p.getByRole('button', { name: 'Dawn', exact: true }).click()
    await p.waitForFunction(() => light[0] > 0 && light[0] < 1 && light[2] > 0)
    await p.waitForFunction(() => !change && light[0] === 1)
    await p.keyboard.press('t')
    await p.waitForFunction(() => !change && light.every((v) => !v))
    await p.keyboard.press('p')
    await p.keyboard.press('t')
    assert.deepEqual(await p.evaluate(() => light), [0, 1, 0])
    await p.keyboard.press('p')
    await p.waitForFunction(() => sound.ctx.state === 'running')
    const results = await p.evaluate(() => {
      // Sample the composite in each view, including the WebGL water pass.
      const target = document.createElement('canvas')
      target.width = 80
      target.height = 45
      const ctx = target.getContext('2d', { willReadFrequently: true })
      const gl = pool.getContext('webgl2')
      if (!water || !gl) throw Error('Expected WebGL')
      const start = rig.remaining
      const frames = []
      const calls = []
      const play = sound.play.bind(sound)
      sound.play = (buffer, ...args) => {
        if (buffer.duration === 2.4) {
          const data = buffer.getChannelData(0)
          if (
            !data.every(Number.isFinite) ||
            !data.some((v) => Math.abs(v) > 0.1)
          )
            throw Error('Invalid call')
          calls.push(lightingMode)
        }
        return play(buffer, ...args)
      }
      for (const high of [false, true]) {
        const colors = []
        for (const mode of [1, 2, 3, 4]) {
          lightingMode = mode
          paint()
          sound.nextCall = -1
          sound.tick(elapsed)
          ctx.drawImage(pool, 0, 0, 80, 45)
          ctx.drawImage(surface, 0, 0, 80, 45)
          const bytes = ctx.getImageData(0, 0, 80, 45).data
          colors.push(
            Math.round(
              bytes.reduce((s, v, i) => s + (i % 4 === 3 ? 0 : v), 0) /
                (80 * 45 * 3),
            ),
          )
          if (gl.getError()) throw Error('Invalid texture')
        }
        frames.push(colors)
        walk()
        for (const dt of [3.15, 2.7, 3.15]) {
          advanceTrip(dt)
          paint()
        }
        if (
          trip.moving ||
          (trip.time === 0) !== high ||
          rig.remaining !== start
        )
          throw Error('Journey or line changed')
      }
      return { frames, calls }
    })
    assert.deepEqual(results.calls, [1, 3, 4, 1, 3, 4])
    for (const [dawn, day, dusk, night] of results.frames)
      assert(
        day > dawn && dawn > dusk && dusk > night && night > 15,
        JSON.stringify(results),
      )
    await p.keyboard.press('t')
    await p.waitForFunction(() => !change && !lightingMode && light[2] === 1)
    await p.close()
    const phone = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      reducedMotion: 'reduce',
    })
    await phone.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type.startsWith('webgl') ? null : get.call(this, type, ...args)
      }
    })
    await load(phone)
    await phone.tap('#lighting')
    await phone.getByRole('button', { name: 'Night', exact: true }).tap()
    await phone.waitForFunction(() => !water && !change && light[2] === 1)
    await phone.tap('#walk')
    await phone.waitForFunction(() => trip.time === endWalk)
    await phone.setViewportSize({ width: 800, height: 360 })
    await phone.tap('#lighting')
    await phone.getByRole('button', { name: 'Dawn', exact: true }).tap()
    await phone.waitForFunction(() => light[0] === 1 && !change && hours.hidden)
    assert.deepEqual(errors, [])
    console.log('Lighting passed', results)
  } finally {
    await browser.close()
  }
})()

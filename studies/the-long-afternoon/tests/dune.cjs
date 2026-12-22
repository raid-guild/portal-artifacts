// Check the live round trip in the offline build and the short transition on touch.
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
    await load(p)
    await p.evaluate(() => {
      window.events = []
      for (const method of ['vent', 'upwelling', 'sand']) {
        const play = sound[method].bind(sound)
        sound[method] = (x, ...rest) => {
          events.push([method, trip.direction, trip.time, x, ...rest])
          return play(x, ...rest)
        }
      }
    })
    // All of the visible rectangle must fit inside its original painting.
    async function checkLenses() {
      const checks = await p.evaluate(() => {
        const saved = { ...trip }
        trip.moving = true
        const samples = []
        for (const direction of [-1, 1]) {
          trip.direction = direction
          for (let i = 0; i <= 90; i++) {
            trip.time = i / 10
            for (const high of [false, true]) {
              const { x, y, zoom } = camera(high)
              if (!(
                x >= 0 &&
                y >= 0 &&
                x + visibleWidth / zoom <= W + 0.01 &&
                y + viewHeight() / zoom <= H + 0.01
              ))
                throw Error(
                  'Lens outside canvas ' +
                    JSON.stringify({
                      x,
                      y,
                      zoom,
                      width: visibleWidth,
                      height: viewHeight(),
                      high,
                      i,
                      direction,
                    }),
                )
              if (i === 45 && !high) {
                const point =
                  direction > 0
                    ? trip.focus || { x: 650, y: 485 }
                    : { x: 225, y: 437 }
                samples.push([
                  zoom,
                  ((point.x - x) * zoom) / visibleWidth,
                  ((point.y - y) * zoom) / viewHeight(),
                ])
              }
            }
          }
        }
        Object.assign(trip, saved)
        return samples
      })
      for (const [zoom, x, y] of checks) {
        assert.ok(zoom > 1.6 && x > 0.1 && x < 0.9 && y > 0.1 && y < 0.9)
      }
    }
    await checkLenses()
    const key = (k) => p.keyboard.press(k)
    await key('r')
    await p.waitForFunction(() => rig.mode === 'water' && rig.remaining < 1)
    const saved = await p.evaluate(() => [
      personScale,
      rig.remaining,
      rig.aim,
      rig.mode,
      onWater(rig.remaining),
    ])
    const first = await p.evaluate(() => fish[0].x)
    await p.click('#walk')
    await p.waitForFunction(() => trip.time > 1)
    await key('w')
    await key('p')
    const frozen = await p.evaluate(() => paused && trip.moving && trip.time)
    assert.ok(frozen)
    await p.waitForTimeout(300)
    assert.equal(await p.evaluate(() => trip.time), frozen)
    await key('p')
    await p.waitForFunction(() => trip.time > 3.5)
    assert.ok(
      await p.evaluate(
        () =>
          trip.school.length >= 4 &&
          trip.school.every((f) => fish.includes(f)) &&
          camera(false).zoom > 2,
      ),
    )
    await p.waitForFunction(() => trip.time === endWalk && !trip.moving)
    assert.notEqual(await p.evaluate(() => fish[0].x), first)
    assert.equal(
      await p.evaluate(() => pool.getContext('webgl2').getError()),
      0,
    )
    assert.ok(
      await p.evaluate(
        () => !!water && byId('tackle').hidden && !walkButton.disabled,
      ),
    )
    await p.waitForFunction(
      () => !drops.length || elapsed - drops.at(-1).start > 0.25,
    )
    await p.mouse.click(640, 360)
    assert.ok(
      await p.evaluate(() =>
        drops.some((d) => {
          const pos = acrossPool(d.x, d.y)
          return Math.abs(pos.x - W / 2) < 1 && Math.abs(pos.y - H / 2) < 1
        }),
      ),
    )
    for (const k of ['r', 'ArrowLeft', 'c']) await key(k)
    await p.setViewportSize({ width: 390, height: 844 })
    await p.waitForFunction(() => visibleWidth < 450)
    await checkLenses()
    await key('w')
    await p.waitForFunction(() => trip.time < 5.25 && trip.moving)
    assert.ok(
      await p.evaluate(
        () => bubbles.some((b) => b.close) && camera(false).zoom > 2,
      ),
    )
    await p.waitForFunction(() => trip.time < 4)
    assert.ok(
      await p.evaluate(
        () => springCloseup() > 0.9 && drops.some((d) => d.x < 289),
      ),
    )
    await p.setViewportSize({ width: 1280, height: 720 })
    await p.waitForFunction(() => !away())
    assert.deepEqual(
      await p.evaluate(() => [
        personScale,
        rig.remaining,
        rig.aim,
        rig.mode,
        onWater(rig.remaining),
      ]),
      saved,
    )
    assert.ok(
      await p.evaluate(
        () =>
          !byId('tackle').hidden && !reelButton.disabled && castButton.disabled,
      ),
    )
    const notes = await p.evaluate(() => events)
    assert.deepEqual(
      notes.filter(([type]) => type === 'upwelling').map((e) => e[1]),
      [-1],
    )
    assert.ok(
      notes.filter(
        ([type, d, t]) => type === 'vent' && d === -1 && t < 5.5 && t > 2.7,
      ).length >= 8,
    )
    for (const d of [1, -1])
      assert.ok(
        notes.some(
          ([type, dir, t, x, rod]) => type === 'sand' && dir === d && !rod,
        ),
      )
    await p.close()

    const mobile = await browser.newPage({
      hasTouch: true,
      reducedMotion: 'reduce',
      viewport: { width: 390, height: 844 },
    })
    await mobile.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : original.call(this, type, ...args)
      }
    })
    await load(mobile)
    await mobile.evaluate(() => {
      for (let i = 0; i < 25 && rig.mode !== 'held'; i++) {
        reel()
        updateFishing(1)
      }
    })
    await mobile.waitForFunction(() => readyToCast())
    await mobile.keyboard.down('c')
    await mobile.keyboard.press('w')
    assert.ok(await mobile.evaluate(() => rig.mode === 'draw' && !away()))
    await mobile.keyboard.press('Escape')
    await mobile.keyboard.up('c')
    await mobile.tap('#walk')
    await mobile.waitForFunction(() => !water && trip.time === endWalk, null, {
      timeout: 3500,
    })
    await mobile.keyboard.press('c')
    assert.ok(
      await mobile.evaluate(() => rig.mode === 'held' && !readyToCast()),
    )
    await mobile.tap('#walk')
    await mobile.waitForFunction(() => readyToCast(), null, { timeout: 3500 })
    assert.ok(await mobile.evaluate(() => !bubbles.some((b) => b.close)))
    await mobile.emulateMedia({ reducedMotion: 'no-preference' })
    await mobile.evaluate(() => {
      for (let i = 0; i < 2; i++) {
        walk()
        while (trip.moving) {
          advanceTrip(0.12)
          if (
            Math.abs(trip.time - crossing) < 0.65 ||
            Math.abs(trip.time - 4.5) < 0.1
          )
            paint()
        }
      }
      paint()
    })
    assert.deepEqual(errors, [])
    console.log(
      'Dune round trip, school tracking, spring close-up, audio cues, pause, ripples, saved line, portrait, touch, reduced motion and Canvas fallback passed.',
    )
  } finally {
    await browser.close()
  }
})()

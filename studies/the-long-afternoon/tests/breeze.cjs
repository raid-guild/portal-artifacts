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
    const p = await browser.newPage({
      hasTouch: true,
      viewport: { width: 1280, height: 720 },
    })
    await load(p)
    // Fix only the weather and the frame step. Exercise real input and
    // compare the visible float with the line and the ripple movement.
    await p.evaluate(() => {
      cancelAnimationFrame(handle)
      handle = 0
      window.setWind = (strength) => {
        fronts.splice(0, fronts.length, {
          ...airSpell('steady', elapsed - 10),
          peak: Math.abs(strength),
          dir: Math.sign(strength),
          points: [1, 1],
          end: elapsed + 1200,
        })
      }
      window.stepPool = (seconds, fps = 30) => {
        const dt = 1 / fps
        for (let k = 0; k < seconds * fps; k++) {
          elapsed += dt
          advanceSurface(elapsed, dt)
          if (!away()) updateFishing(dt)
          advanceFloat(dt, dt)
        }
        paint()
        const f = floatPosition(elapsed, 0, 0, 0)
        return [f.x, rippleTravel, rig.remaining]
      }
      rig.cast = { aim: 0, power: 0.64 }
      measureSlack()
      rig.offset = 0
      setWind(0.4)
    })
    const step = (s) => p.evaluate((s) => stepPool(s), s)
    const [start, run] = await step(0)
    const [windy, waves] = await step(10)
    assert(windy > start + 15 && windy < start + 25 && waves > run)
    await p.evaluate(() => setWind(0.04))
    assert.deepEqual(await step(24), [windy, waves, 1])
    const tip = () => p.evaluate(() => tipAt(0, 0).x)
    const initialTip = await tip()
    await p.keyboard.press('ArrowLeft')
    assert.deepEqual(await step(0.1), [windy, waves, 1])
    assert((await tip()) < initialTip)
    assert.equal(await p.evaluate(() => rig.tug), 0)
    const [tug] = await step(0.35)
    const [left] = await step(2)
    assert(
      left < tug &&
        tug < windy &&
        left > windy - 2 &&
        windy - left < initialTip - (await tip()),
    )
    assert.deepEqual(await step(2), [left, waves, 1])
    const leftTip = await tip()
    await p.tap('#right')
    assert.deepEqual(await step(0.1), [left, waves, 1])
    assert((await tip()) > leftTip)
    const [right] = await step(2)
    const response = (right - left) / ((await tip()) - leftTip)
    assert(
      right > left + 2 && right < left + 4 && response > 0.6 && response < 0.75,
    )
    assert(await p.evaluate(() => !rig.tugs.length && !rig.tug))
    await p.evaluate(() => {
      setWind(-0.4)
      trip.time = endWalk
      refreshWalk()
    })
    const [above, back] = await step(10)
    assert(above < right - 15 && back < waves)
    await p.evaluate(() => {
      trip.time = 0
      refreshWalk()
      setWind(0)
    })
    assert.deepEqual(await step(0), [above, back, 1])
    // Starting a retrieve clears any motion still traveling down the line.
    await p.keyboard.press('ArrowRight')
    await step(0.1)
    assert(await p.evaluate(() => rig.tugs.length > 0))
    await p.keyboard.press('r')
    assert(await p.evaluate(() => !rig.tugs.length))
    assert.equal(await p.evaluate(() => rig.wake.at(-1).p.x), above)
    const [, , wound] = await step(0.5)
    assert(wound > 0 && wound < 1)
    assert(
      await p.evaluate(() => {
        for (let i = 0; i < 24 && rig.mode !== 'held'; i++) {
          reel()
          stepPool(0.5)
        }
        return readyToCast() && !rig.offset && !rig.tug
      }),
    )
    for (const [width, height] of [
      [390, 844],
      [1280, 720],
      [1920, 820],
    ]) {
      await p.setViewportSize({ width, height })
      await p.evaluate(() => {
        resize()
        for (let a = -10; a <= 10; a++)
          for (let power = 0; power <= 10; power++) {
            rig.cast = { aim: a / 10, power: power / 10 }
            measureSlack()
            for (const offset of driftLimits) {
              rig.offset = offset
              for (let turn = 1; turn <= 20; turn++) {
                const { x, y } = floatingPoint(turn / 20)
                const r = acrossPool(x, y)
                if (
                  !waterTest.isPointInPath(shoreline, x, y) ||
                  !waterTest.isPointInPath(lagoon, r.x, r.y)
                )
                  throw Error(
                    'Dry float at ' +
                      [innerWidth, a, power, offset, turn, x, y],
                  )
              }
            }
          }
      })
    }
    assert.deepEqual(errors, [])
    console.log(
      'Directional drift, quiet water, key and touch nudges, ridge, retrieve and both shoreline limits passed.',
    )
  } finally {
    await browser.close()
  }
})()

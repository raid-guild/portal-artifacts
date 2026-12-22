// Run with the built, offline page. Pointer, touch and key tests use real
// browser events. Manual frame steps below exercise the whole casting fan.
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
    const p = await browser.newPage({
      viewport: { width: 1280, height: 720 },
      hasTouch: true,
    })
    p.setDefaultTimeout(5000)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(url)
    await p.click('#begin')
    await p.waitForFunction(() => ready)
    const mode = (m) => p.waitForFunction((m) => rig.mode === m, m)
    await p.evaluate(() => {
      window.notes = []
      for (const key of ['pickup', 'cast', 'plop', 'windIn']) {
        const action = sound[key].bind(sound)
        sound[key] = (...params) => {
          notes.push(key)
          return action(...params)
        }
      }
    })

    async function retrieve(touch = false) {
      for (let i = 0; i < 22; i++) {
        const state = await p.evaluate(() => rig.mode)
        if (state === 'held') break
        assert.equal(state, 'water')
        if (touch) await p.tap('#reel')
        else await p.keyboard.press('r')
        await p.waitForFunction(
          () => rig.mode === 'held' || rig.mode === 'water',
        )
      }
      assert(
        await p.evaluate(
          () => readyToCast() && !castButton.disabled && reelButton.disabled,
        ),
      )
    }
    assert(
      await p.evaluate(
        () => castButton.disabled && !beginDraw() && rig.mode === 'water',
      ),
    )
    await p.keyboard.press('c')
    await p.mouse.move(500, 350)
    await p.mouse.down()
    await p.waitForTimeout(230)
    await p.mouse.up()
    assert(
      await p.evaluate(
        () => rig.mode === 'water' && rig.remaining === 1 && notes.length === 0,
      ),
    )
    await retrieve()
    await p.evaluate(() => {
      notes.length = 0
    })
    await p.keyboard.press('ArrowLeft')
    await p.keyboard.down('c')
    await p.waitForFunction(() => rig.power > 0.6)
    assert(
      await p.evaluate(() => castPose().lean > 0 && castPose().grip[0] > 1130),
    )
    await p.keyboard.up('c')
    await mode('flight')
    assert(
      await p.evaluate(() => castPose().lean < 0 && castPose().grip[0] < 1080),
    )
    await p.keyboard.press('p')
    const frozen = await p.evaluate(() => rig.time)
    await p.waitForTimeout(150)
    assert.equal(await p.evaluate(() => rig.time), frozen)
    await p.keyboard.press('p')
    await mode('water')
    const first = await p.evaluate(() => ({
      shot: rig.cast,
      notes,
      wet: drops.some((d) => d.x === onWater(1).x),
      enabled: sound.enabled,
    }))
    assert(
      first.shot.power > 0.58 &&
        first.shot.aim < 0 &&
        first.wet &&
        first.enabled,
    )
    assert.deepEqual(first.notes, ['pickup', 'cast', 'plop'])
    assert(await p.evaluate(() => castButton.disabled && !beginDraw()))
    const previousTurns = await p.evaluate(() => rig.crank)
    await p.click('#reel')
    await p.keyboard.press('r')
    await mode('water')
    const line = await p.evaluate(() => rig.remaining)
    assert(line > 0 && line < 1)
    assert(
      await p.evaluate(
        (previousTurns) =>
          Math.abs(rig.crank - previousTurns - 2 * tau) < 0.001 &&
          notes.filter((x) => x === 'windIn').length === 2,
        previousTurns,
      ),
    )
    await p.keyboard.press('c')
    assert(await p.evaluate(() => castButton.disabled && !beginDraw()))
    assert.equal(await p.evaluate(() => rig.remaining), line)
    await retrieve()
    await p.keyboard.down('c')
    await mode('draw')
    await p.keyboard.press('Escape')
    await p.keyboard.up('c')
    await mode('held')
    assert(await p.evaluate(() => rig.remaining === 0 && !castButton.disabled))
    await p.keyboard.press('m')
    await p.mouse.move(660, 350)
    await p.mouse.down()
    await p.mouse.move(790, 380, { steps: 5 })
    await mode('draw')
    await p.waitForTimeout(250)
    await p.mouse.up()
    await mode('water')
    assert(
      await p.evaluate(
        () => !sound.enabled && rig.cast.aim > 0 && rig.cast.power < 0.59,
      ),
    )
    await p.setViewportSize({ width: 390, height: 844 })
    await retrieve(true)
    const rect = await p.locator('#cast').boundingBox()
    assert(rect.y > 730 && rect.x > 0 && rect.x + rect.width < 390)
    const cdp = await p.context().newCDPSession(p)
    const touch = (type, points) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
    await touch('touchStart', [{ x: rect.x + 50, y: rect.y + 22 }])
    await mode('draw')
    await touch('touchMove', [{ x: 25, y: rect.y - 48 }])
    await p.waitForTimeout(280)
    await touch('touchEnd', [])
    await mode('water')
    assert(
      await p.evaluate(
        () =>
          rig.cast.aim < 0 && notes.filter((x) => x === 'plop').length === 3,
      ),
    )
    // The same thumb position now reels one turn. It cannot cast again.
    assert.deepEqual(await p.locator('#reel').boundingBox(), rect)
    const turns = await p.evaluate(() => rig.crank)
    await touch('touchStart', [{ x: rect.x + 50, y: rect.y + 22 }])
    await p.waitForTimeout(260)
    await touch('touchEnd', [])
    await p.waitForFunction(() => rig.remaining < 1 && !tackleBusy())
    assert(
      await p.evaluate(
        (before) =>
          Math.abs(rig.crank - before - tau) < 0.001 &&
          notes.filter((x) => x === 'plop').length === 3,
        turns,
      ),
    )
    await retrieve(true)
    await p.keyboard.press('c')
    await mode('flight')
    await mode('water')
    await p.evaluate(() => {
      cancelAnimationFrame(handle)
      handle = 0
    })
    for (const [width, height] of [
      [390, 844],
      [320, 595],
      [834, 1194],
      [844, 390],
      [1280, 720],
      [1920, 820],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForFunction(
        () =>
          Math.abs(
            (surface.getBoundingClientRect().width * visibleWidth) / W -
              innerWidth,
          ) < 1,
      )
      await p.evaluate(() => {
        for (const aim of [-1, -0.5, 0, 0.5, 1]) {
          rig.aim = aim
          for (const power of [0, 0.5, 1]) {
            for (let i = 0; i < 24 && rig.mode !== 'held'; i++) {
              reel()
              if (beginDraw()) throw Error('Cast during retrieve')
              updateFishing(crankTime + 0.001)
              if (rig.mode === 'lift') {
                if (beginDraw() || !castButton.disabled)
                  throw Error('Cast before the lift finished')
                updateFishing(0.4)
              }
            }
            if (!beginDraw()) throw Error('Fully retrieved cast failed')
            rig.power = power
            rig.released = true
            for (let i = 0; i < 150 && rig.mode !== 'water'; i++) {
              updateFishing(1 / 60)
              const p = floatPosition(elapsed, 0, 0, 0)
              const grip = rodShape(elapsed, 0)[0],
                body = castPose()
              if (
                Math.hypot(grip[0] - body.grip[0], grip[1] - body.grip[1]) >
                0.01
              )
                throw Error('Grip moved off hand')
              if (!(
                p.x >= viewLeft &&
                p.x <= viewLeft + visibleWidth &&
                p.y >= viewTop &&
                p.y < 710
              ))
                throw Error(
                  JSON.stringify({
                    aim,
                    power,
                    width: innerWidth,
                    p,
                    mode: rig.mode,
                    viewLeft,
                    viewTop,
                  }),
                )
            }
            const pt = onWater(1)
            if (
              rig.mode !== 'water' ||
              !art.isPointInPath(
                shoreline,
                (pt.x * surface.width) / W,
                (pt.y * surface.height) / H,
              )
            )
              throw Error('Missed pool ' + JSON.stringify({ aim, power, pt }))
          }
        }
      })
    }
    assert.deepEqual(errors, [])
    console.log(
      'Casting, pause, cancellation, reel, touch, mute, audio events and 90 trajectories passed.',
    )
  } finally {
    await browser.close()
  }
})()

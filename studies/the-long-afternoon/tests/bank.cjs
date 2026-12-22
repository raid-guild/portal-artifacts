// node tests/bank.cjs with Playwright available. No external server required.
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
    const file = pathToFileURL(
      path.resolve(__dirname, '../../../public/the-long-afternoon/index.html'),
    ).href
    const p = await browser.newPage({ viewport: { width: 1440, height: 810 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(8000)
    await p.goto(file)
    await p.click('#begin')
    await p.waitForFunction(() => ready)
    assert.equal(await p.evaluate(() => typeof water), 'function')
    assert(await p.evaluate(() => Math.abs(breeze(0)) > 0.45))
    assert.equal(await p.locator('#view').count(), 0)
    const framing = () =>
      p.evaluate(() => [personScale, originX, originY, castX, castY])
    const wide = await framing()
    assert.equal(wide[0], 0.47)
    for (const key of ['1', '2', '3']) {
      await p.keyboard.press(key)
      assert.deepEqual(await framing(), wide)
    }
    const target = await p.evaluate(() => {
      const f = fish[0]
      const r = surface.getBoundingClientRect()
      return [r.left + (f.x * r.width) / W, r.top + (f.y * r.height) / H]
    })
    await p.mouse.click(...target)
    assert(
      await p.evaluate(
        () => fish[0].fleeUntil > elapsed && fish.at(-1).fleeUntil === 0,
      ),
    )
    await p.waitForFunction(
      () => sound.ctx?.state === 'running' && drops.length === 1,
    )
    await p.evaluate(() => {
      const a = sound.ctx.createAnalyser()
      sound.bus.connect(a)
      window.probe = a
    })
    await p.waitForTimeout(900)
    const peak = await p.evaluate(() => {
      let b = new Float32Array(probe.fftSize)
      probe.getFloatTimeDomainData(b)
      return Math.max(...b)
    })
    assert(peak > 0.0005 && peak < 1)
    await p.keyboard.press('p')
    await p.waitForFunction(() => paused && sound.ctx.state === 'suspended')
    const time = await p.evaluate(() => elapsed)
    await p.waitForTimeout(160)
    assert.equal(await p.evaluate(() => elapsed), time)
    await p.keyboard.press('p')
    await p.waitForFunction(() => elapsed > 0 && sound.ctx.state === 'running')
    await p.keyboard.press('m')
    await p.waitForFunction(
      () => !sound.enabled && sound.ctx.state === 'suspended',
    )
    await p.keyboard.press('f')
    await p.waitForFunction(() => !!document.fullscreenElement)
    await p.keyboard.press('f')
    await p.waitForFunction(() => !document.fullscreenElement)
    await p.evaluate(() => {
      nextJump = elapsed
    })
    await p.waitForFunction(() => breach?.airborne)
    await p.evaluate(() => {
      window.jumper = breach.f
    })
    await p.waitForFunction(() => breach?.landed)
    assert(
      await p.evaluate(
        () =>
          fish.includes(jumper) &&
          breach.f === jumper &&
          jumper.targetDepth > 0.9 &&
          drops.some((d) => d.x === breach.x && d.y === breach.y) &&
          drops.some((d) => d.x === breach.endX && d.y === breach.endY) &&
          pool.getContext('webgl2').getError() === 0,
      ),
    )

    for (const [width, height] of [
      [390, 844],
      [820, 1024],
      [1366, 768],
      [1920, 820],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForFunction(
        (w) =>
          Math.abs(
            visibleWidth / w - 1672 / surface.getBoundingClientRect().width,
          ) < 0.01,
        width,
      )
      assert(
        await p.evaluate(() => {
          const lamp = originX + 1590 * personScale
          const grounded = [
            [755, 782],
            [1000, 805],
          ].every(([x, y]) => {
            const pointX = originX + x * personScale,
              pointY = originY + y * personScale
            return (
              pointX > viewLeft &&
              !art.isPointInPath(
                shoreline,
                (pointX * surface.width) / W,
                (pointY * surface.height) / H,
              )
            )
          })
          const tipY = originY + rodShape(elapsed, 0)[3][1] * personScale
          return (
            personScale <= 0.47 &&
            castX > viewLeft &&
            lamp < viewLeft + visibleWidth &&
            grounded &&
            castY > tipY + 8 &&
            castY < 700
          )
        }),
        'Wide at ' + width,
      )
    }
    await p.setViewportSize({ width: 800, height: 450 })
    await p.evaluate(() => {
      quality = 0.5
      resize()
      pause()
    })
    // Step through the weather, air pockets and jump scheduler at 10 Hz.
    const state = await p.evaluate(() => {
      let jumps = 0,
        pops = 0,
        calm = 0,
        strongest = 0,
        maxLull = 0,
        events = []
      let splashes = 0,
        rises = 0,
        minDepth = 1,
        maxDepth = 0
      const silent = { vent: () => pops++, splash: () => splashes++ }
      giant = { start: elapsed, dir: 1, y: 480, span: 18 }
      visit = { start: elapsed, leave: elapsed + 10 }
      const ctx = art
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, 0, 0, 0)
      ctx.clip()
      for (let i = 0; i < 6000; i++) {
        elapsed += 0.1
        advanceWeather(elapsed)
        advanceAmbience(elapsed, 0.1)
        const speed = Math.abs(breeze(elapsed))
        strongest = Math.max(strongest, speed)
        calm = speed < 0.085 ? calm + 0.1 : 0
        maxLull = Math.max(maxLull, calm)
        if (elapsed > nextVent) events.push(elapsed)
        spring(elapsed, silent)
        const previous = breach
        const x = fish[0].x,
          y = fish[0].y
        advanceFish(elapsed, silent)
        if (!previous && breach) jumps++
        if (drops.some((d) => d.strength === 0.38 && d.start === elapsed))
          rises++
        if (Math.hypot(fish[0].x - x, fish[0].y - y) > 17)
          throw Error('fish teleported')
        for (const f of fish) {
          if (!(
            f.x > 50 &&
            f.x < 1350 &&
            f.y > 300 &&
            f.y < 705 &&
            f.depth >= 0 &&
            f.depth <= 1 &&
            f.tail.length <= 16
          ))
            throw Error(
              'fish outside pool or trail bounds ' + JSON.stringify(f),
            )
          minDepth = Math.min(minDepth, f.depth)
          maxDepth = Math.max(maxDepth, f.depth)
        }
        if (i === 89 || i === 181) {
          paintFish(elapsed, speed)
          surfaceLife(elapsed)
          dragonfly(elapsed, 0)
          if (i === 181 && (giant || visit))
            throw Error('rare visitors did not leave')
        }
      }
      ctx.restore()
      return {
        jumps,
        splashes,
        rises,
        minDepth,
        maxDepth,
        pops,
        maxLull,
        strongest,
        events,
        drops: drops.length,
        layers: sound.layers.map((l) => l.type),
      }
    })
    assert(state.maxLull > 27)
    assert(state.jumps >= 5 && state.drops <= 4)
    assert(
      state.splashes >= 2 * state.jumps - 2 &&
        state.splashes <= 2 * state.jumps,
    )
    assert(state.rises >= 5 && state.minDepth < 0.1 && state.maxDepth > 0.8)
    assert(state.pops >= 8 && state.events.length >= 4)
    assert(state.events.every((t, i) => !i || t - state.events[i - 1] >= 47.99))
    assert.deepEqual(state.layers, ['wind', 'wind', 'leaf', 'leaf'])
    const late = await p.evaluate(() => {
      firstListen(elapsed)
      const start = elapsed
      advanceWeather(start + 6)
      const peak = Math.abs(breeze(start + 6))
      advanceWeather(start + 21)
      return [peak, Math.abs(breeze(start + 21))]
    })
    assert(late[0] > 0.42 && late[1] < 0.07)
    const fallback = await browser.newPage({ reducedMotion: 'reduce' })
    fallback.on('pageerror', (e) => errors.push(e.message))
    await fallback.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : get.call(this, type, ...args)
      }
    })
    await fallback.goto(file)
    await fallback.click('#begin')
    await fallback.waitForFunction(() => ready && elapsed > 0.06)
    assert(await fallback.evaluate(() => !water && still.matches))
    assert.deepEqual(errors, [])
    console.log(
      'Desktop, portrait, sound, scatter, pause, breach, wildlife, fullscreen, 10 simulated minutes and Canvas fallback passed.',
      { peak, state },
    )
  } finally {
    await browser.close()
  }
})()

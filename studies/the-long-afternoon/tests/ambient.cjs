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
    for (const phone of [false, true]) {
      const page = await browser.newPage({
        viewport: phone
          ? { width: 390, height: 844 }
          : { width: 1280, height: 720 },
        reducedMotion: phone ? 'reduce' : 'no-preference',
      })
      page.on('pageerror', (e) => errors.push(e.message))
      if (phone)
        await page.addInitScript(() => {
          const get = HTMLCanvasElement.prototype.getContext
          HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
            return kind === 'webgl2' ? null : get.call(this, kind, ...args)
          }
        })
      await page.goto(url)
      await page.click('#begin')
      await page.waitForFunction(() => ready)
      await page.evaluate((phone) => {
        cancelAnimationFrame(handle)
        handle = 0
        if (!!water === phone) throw Error('Wrong renderer')
        const original = Math.random
        const dt = 1 / 30
        lightingMode = 2
        visit = detail = null
        // A value of 0.5 would start a visit on return if ten minutes
        // on the dune counted toward a single bank frame.
        Math.random = () => 0.5
        paint()
        trip.time = endWalk
        for (let i = 0; i < 6000; i++) {
          elapsed += 0.1
          advanceWeather(elapsed)
          advanceAmbience(elapsed, 0.1)
        }
        paint()
        trip.time = 0
        elapsed += dt
        advanceAmbience(elapsed, dt)
        paint()
        if (visit) throw Error('Dune time created a visit')
        Math.random = () => 0.000001
        advanceAmbience(elapsed, 0)
        dragonfly(elapsed, 0)
        if (visit) throw Error('Repaint started a visit')
        advanceAmbience(elapsed, dt)
        if (!visit) throw Error('Missing visit on the bank')
        Math.random = () => 0.5
        elapsed = visit.leave + 3
        advanceAmbience(elapsed, dt)
        if (visit) throw Error('Visit never ended')
        Math.random = original
        // Force only the relevant chance rolls. No wind and daylight
        // must preclude all three events even with favorable rolls.
        const schedule = (...rolls) => {
          detail = null
          Math.random = () => rolls.shift() ?? 0.5
          advanceAmbience(elapsed, dt)
          Math.random = original
          return detail?.kind
        }
        fronts.splice(0, fronts.length, arrival(elapsed, true))
        const front = fronts[0]
        front.peak = 0
        if (schedule(0.5, 0, 0)) throw Error('Unexpected daytime detail')
        lightingMode = 4
        paint()
        trip.time = endWalk
        if (schedule(0.5, 0)) throw Error('Star on the dune')
        if (schedule(0) !== 'flies') throw Error('Missing fireflies')
        const first = detail.insects[0]
        const signal = elapsed + first.pulses[0].span * 0.32
        // Inspect the transparent overlay alone so a change in the water
        // or foreground cannot satisfy a rendering assertion.
        function visible(t, high) {
          const original = art
          const c = document.createElement('canvas')
          c.width = W
          c.height = H
          art = c.getContext('2d')
          try {
            drawAmbience(t, high)
            const data = art.getImageData(0, 0, W, H).data
            for (let i = 3; i < data.length; i += 4)
              if (data[i] > 24) return true
            return false
          } finally {
            art = original
          }
        }
        if (!visible(signal, true) || !visible(signal, false))
          throw Error('Invisible fireflies')
        trip.time = 0
        if (schedule(0.5, 0.5, 0) !== 'star')
          throw Error('Missing shooting star')
        const peak = (detail.start + detail.end) / 2
        if (!visible(peak, false) || visible(peak, true))
          throw Error('Star outside sky')
        lightingMode = 2
        paint()
        advanceAmbience(elapsed, dt)
        if (detail || quietUntil <= elapsed)
          throw Error('Missing rest after night')
        front.peak = 0.44
        if (schedule(0.5, 0)) throw Error('Details too close together')
        quietUntil = 0
        for (const dir of [-1, 1]) {
          front.dir = dir
          if (schedule(0.5, 0) !== 'leaf') throw Error('Breeze missing leaf')
          const a = detail,
            x = a.x
          for (let t = elapsed; t < a.land + 1; t += dt) driftLeaf(a, t, dt)
          if (!a.contact || (a.contact.x - x) * dir <= 0)
            throw Error('Leaf missed wind')
          const p = acrossPool(a.x, a.y)
          if (
            !waterTest.isPointInPath(shoreline, a.x, a.y) ||
            !waterTest.isPointInPath(lagoon, p.x, p.y)
          )
            throw Error('Leaf left the pool')
          if (!visible(a.land + 1, false) || !visible(a.land + 1, true))
            throw Error('Missing floating leaf')
          if (visible(a.end, true)) throw Error('Leaf did not fade')
        }
      }, phone)
      await page.close()
    }
    assert.deepEqual(errors, [])
    console.log(
      'Dune return, dragonfly, rest, day/night, wind, leaf landing, fireflies and meteor passed in WebGL and reduced-motion Canvas',
    )
  } finally {
    await browser.close()
  }
})()

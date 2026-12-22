const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const path = require('node:path')
const { readFileSync } = require('node:fs')
const { pathToFileURL } = require('node:url')
const { gzipSync } = require('node:zlib')
const { createServer } = require('node:http')
;(async () => {
  const file = path.resolve(
    __dirname,
    '../../../public/the-long-afternoon/index.html',
  )
  const html = readFileSync(file, 'utf8')
  const bank = html.indexOf('<script>prepareBank(')
  const ridge = html.indexOf('<script>prepareRidge(')
  assert(bank > 0 && ridge > bank)
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  // Stop after each stage so the slow connection checks don't rely on timing.
  let stream
  const server = createServer((req, res) => {
    if (req.url !== '/') {
      res.writeHead(204).end()
      return
    }
    stream = res
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.write(html.slice(0, bank))
  })
  const errors = []
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
    })
    page.setDefaultTimeout(6000)
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('http://127.0.0.1:' + server.address().port + '/', {
      waitUntil: 'commit',
    })
    await page.waitForSelector('#vista.painted')
    await page.getByRole('heading', { name: 'The Long Afternoon' }).waitFor()
    assert(
      await page.evaluate(
        () =>
          !ready &&
          !bankReady &&
          !sound.ctx &&
          elapsed === 0 &&
          document.querySelector('main').inert,
      ),
    )
    await page.keyboard.press('Enter')
    await page.waitForFunction(
      () => requested && sound.ctx?.state === 'running',
    )
    assert(await page.isDisabled('#begin'))
    stream.write(html.slice(bank, ridge))
    await page.waitForFunction(() => ready && elapsed > 0)
    assert(
      await page.evaluate(
        () =>
          !ridgeReady &&
          walkButton.disabled &&
          rig.remaining === 1 &&
          rig.mode === 'water' &&
          sound.enabled,
      ),
    )
    await page.keyboard.press('w')
    assert(await page.evaluate(() => !away()))
    await page.keyboard.press('r')
    await page.waitForFunction(() => rig.remaining < 1 && rig.mode === 'water')
    stream.end(html.slice(ridge))
    await page.waitForFunction(
      () => ridgeReady && !walkButton.disabled && !byId('arrival'),
    )
    assert(
      await page.evaluate(() => {
        // Measure the painted silhouette on a blank strip of the horizon.
        // A stationary, fading vehicle would fail both size and travel checks.
        const ctx = document.createElement('canvas').getContext('2d')
        ctx.canvas.width = W
        ctx.canvas.height = 180
        const bounds = (route, t) => {
          ctx.setTransform(1, 0, 0, 1, 0, 120 - route.y)
          ctx.clearRect(0, route.y - 120, W, 180)
          distantWalker(ctx, t, route)
          const rgba = ctx.getImageData(0, 0, W, 180).data
          let left = W,
            right = -1
          for (let i = 3; i < rgba.length; i += 4) {
            if (rgba[i] < 20) continue
            const x = (i >> 2) % W
            left = Math.min(x, left)
            right = Math.max(x, right)
          }
          return { left, width: Math.max(0, right - left + 1) }
        }
        return [titleRoute, bankRoute].every((route) => {
          const start = bounds(route, 0)
          const mid = bounds(route, route.duration * 0.5)
          const dot = bounds(route, route.duration * 0.91)
          return (
            start.width <= (route === titleRoute ? 60 : 48) &&
            start.width > mid.width &&
            mid.width > dot.width &&
            dot.width > 0 &&
            dot.width <= 7 &&
            start.left < mid.left &&
            mid.left < dot.left &&
            bounds(route, route.duration).width === 0
          )
        })
      }),
    )
    await page.close()
    const small = await browser.newPage({
      hasTouch: true,
      reducedMotion: 'reduce',
      viewport: { width: 390, height: 844 },
    })
    small.on('pageerror', (e) => errors.push(e.message))
    await small.goto(pathToFileURL(file).href)
    await small.waitForFunction(() => bankReady && ridgeReady)
    for (const [width, height] of [
      [320, 640],
      [390, 844],
      [844, 390],
      [820, 1024],
      [1440, 900],
    ]) {
      await small.setViewportSize({ width, height })
      assert(
        await small.evaluate(() =>
          ['#begin', '#initialSound', 'h1'].every((selector) => {
            const r = document.querySelector(selector).getBoundingClientRect()
            return (
              r.left >= 0 &&
              r.top >= 0 &&
              r.right <= innerWidth &&
              r.bottom <= innerHeight &&
              r.height > 0
            )
          }),
        ),
      )
    }
    await small.setViewportSize({ width: 390, height: 844 })
    await small.tap('#initialSound')
    await small.tap('#begin')
    await small.waitForFunction(() => ready && !byId('arrival'))
    await small.tap('#reel')
    await small.waitForFunction(() => rig.remaining < 1)
    assert(await small.evaluate(() => !sound.ctx && !sound.enabled))
    await small.tap('#listen')
    await small.waitForFunction(() => sound.ctx?.state === 'running')
    assert.deepEqual(errors, [])
    console.log(
      'Title, staged loading, early entry, Walker, mute, touch and reduced motion passed. Gzip bytes',
      gzipSync(html).length,
    )
  } finally {
    await browser.close()
    server.close()
  }
})()

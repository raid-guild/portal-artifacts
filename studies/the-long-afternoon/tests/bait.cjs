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
    await p.waitForFunction(() => sound.ctx?.state === 'running')
    const stats = await p.evaluate(() => {
      cancelAnimationFrame(handle)
      handle = 0
      nextRise = nextJump = Infinity
      const near = fish.find((f) => f.kind === copper)
      const results = []
      const original = sound.nibble.bind(sound)
      sound.nibble = (x) => {
        const bob = bobAt(elapsed)
        const food = wormPoint(bob)
        const f = bait.visitor.f
        const nose = fishSize(f) * 0.49
        const distance = Math.hypot(
          food.x - f.x - nose * cos(f.heading),
          food.y - f.y - 12 * f.depth - nose * sin(f.heading) * foreshortening,
        )
        if (distance > 3.2 || f.depth > 0.32) throw Error('False contact')
        results.push({ x, distance, high: away() })
        original(x)
      }
      const dt = 1 / 30
      function steps(n) {
        for (let i = 0; i < n; i++) {
          elapsed += dt
          if (!away()) updateFishing(dt)
          else rig.time += dt
          advanceSurface(elapsed, dt)
          advanceFloat(dt, dt)
          advanceFish(elapsed, sound)
        }
      }
      function invite(taste) {
        const point = wormPoint(bobAt(elapsed))
        Object.assign(near, {
          x: point.x - 120,
          y: point.y - 8,
          depth: 0.3,
          heading: 0,
          turn: 0,
          speed: 24,
          fleeUntil: 0,
          rise: null,
        })
        considerBait(elapsed, point)
        if (!bait.visitor) throw Error('No visitor')
        Object.assign(bait.visitor, { f: near, willTaste: taste })
      }
      function checkVisit(taste, high) {
        trip.time = high ? endWalk : 0
        const count = results.length
        invite(taste)
        let close = false
        for (let i = 0; i < 600 && bait.visitor; i++) {
          steps(1)
          if (bait.visitor?.close != null) close = true
        }
        if (!close || bait.visitor || results.length !== count + Number(taste))
          throw Error('Unexpected visit')
        steps(3)
        paint()
        if (
          taste &&
          (dip(elapsed) < 0.5 || !drops.some((d) => d.strength === 0.32))
        )
          throw Error('Missing dimple')
        steps(48)
        if (
          dip(elapsed) !== 0 ||
          rig.remaining !== 1 ||
          rig.mode !== 'water' ||
          rig.cast ||
          fish.length !== 15 ||
          readyToCast()
        )
          throw Error('Changed line or fish')
        if (bait.visitor) throw Error('Immediate repeat')
      }
      checkVisit(false, false)
      checkVisit(true, false)
      checkVisit(true, true)
      trip.time = 0
      invite(true)
      scatter(near.x, near.y, elapsed)
      steps(1)
      if (bait.visitor) throw Error('Ignored disturbance')
      invite(true)
      reel()
      if (bait.visitor || rig.mode !== 'reel')
        throw Error('Reel did not interrupt')
      steps(7)
      if (bait.angle >= -0.12) throw Error('Bait did not lag the retrieve')
      steps(12)
      if (rig.remaining >= 1 || rig.mode !== 'water') throw Error('Reel failed')
      while (rig.mode === 'water') {
        reel()
        steps(24)
      }
      if (!readyToCast() || !bobAt(elapsed).air)
        throw Error('Held bait missing')
      beginDraw()
      steps(25)
      releaseCast()
      steps(14)
      if (!bobAt(elapsed).air || bait.visitor)
        throw Error('Unexpected bait in flight')
      paint()
      steps(50)
      if (bobAt(elapsed).air || !Number.isFinite(bait.angle) || bait.visitor)
        throw Error('Bad landing')
      return results
    })
    assert.deepEqual(
      stats.map((x) => x.high),
      [false, true],
    )
    assert.deepEqual(errors, [])
    console.log(
      'Inspection, contact, release, both views, scatter, retrieve, leader lag and recast passed',
      stats,
    )
  } finally {
    await browser.close()
  }
})()

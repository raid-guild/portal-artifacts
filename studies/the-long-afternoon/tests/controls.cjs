// Run against the built artifact, with real pointer, key and touch events.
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
    const makePage = async (width, height, touch = false) => {
      const page = await browser.newPage({
        viewport: { width, height },
        isMobile: touch,
        hasTouch: touch,
        reducedMotion: 'reduce',
      })
      page.on('pageerror', (e) => errors.push(e.message))
      page.setDefaultTimeout(7500)
      await page.goto(url)
      return page
    }
    const p = await makePage(1280, 720)
    const enter = async () => {
      await p.waitForFunction(() => bankReady)
      await p.keyboard.press('Enter')
      await p.waitForFunction(() => ready && !invitation.isConnected)
    }
    const retrieve = async () => {
      for (
        let i = 0;
        i < 20 && (await p.evaluate(() => rig.mode === 'water'));
        i++
      ) {
        await p.keyboard.press('r')
        await p.waitForFunction(() => !tackleBusy())
      }
      assert(await p.evaluate(() => readyToCast()))
    }
    await enter()
    assert(
      await p.evaluate(
        () =>
          hint.classList.contains('show') &&
          !reelButton.hidden &&
          castButton.hidden,
      ),
    )
    assert.equal(await p.locator('#doze, #pause').count(), 0)
    for (const id of ['reel', 'cast', 'walk']) {
      const control = p.locator('#' + id)
      assert.equal((await control.textContent()).trim(), '')
      assert(await control.getAttribute('aria-label'))
      assert(await control.getAttribute('title'))
    }
    const position = await p.locator('#reel').boundingBox()
    await p.keyboard.press('Escape')
    assert(await p.evaluate(() => !hint.classList.contains('show')))
    await p.keyboard.press('Space')
    assert(await p.evaluate(() => !paused))
    await p.keyboard.press('p')
    assert(await p.evaluate(() => paused && !byId('pausedStatus').hidden))
    await p.keyboard.press('Space')
    assert(await p.evaluate(() => paused))
    await p.keyboard.press('p')
    assert(await p.evaluate(() => !paused && byId('pausedStatus').hidden))
    await p.keyboard.press('?')
    await p.waitForFunction(() => guide.open)
    const shortcuts = await p.locator('#shortcuts kbd').allTextContents()
    assert(
      shortcuts.includes('N') &&
        shortcuts.includes('P') &&
        !shortcuts.includes('Space'),
    )
    for (const key of ['w', 'r', 'n', 't', 'p']) await p.keyboard.press(key)
    assert(
      await p.evaluate(
        () =>
          guide.open &&
          !paused &&
          !away() &&
          rig.remaining === 1 &&
          nap.age < 0 &&
          lightingMode === 0,
      ),
    )
    await p.mouse.click(80, 70)
    await p.waitForFunction(() => !guide.open)
    await p.keyboard.press('r')
    await p.waitForFunction(() => rig.remaining < 1 && !tackleBusy())
    assert(
      await p.evaluate(
        () =>
          Math.abs(Number(lineOut.style.strokeDashoffset) + rig.remaining - 1) <
          0.001,
      ),
    )
    await retrieve()
    assert.deepEqual(await p.locator('#cast').boundingBox(), position)
    assert(
      await p.evaluate(
        () =>
          hint.classList.contains('show') &&
          hint.textContent.includes('Release'),
      ),
    )
    await p.keyboard.down('c')
    await p.waitForFunction(
      () =>
        rig.power > 0.15 &&
        castButton.getAttribute('aria-label') === 'Release to cast' &&
        castButton.title.includes('Release'),
    )
    await p.keyboard.press('h')
    await p.keyboard.up('c')
    await p.waitForFunction(() => guide.open && readyToCast())
    await p.keyboard.press('Escape')
    assert(await p.evaluate(() => !guide.open && !rig.cast))
    await p.keyboard.press('t')
    await p.focus('#vol')
    await p.keyboard.press('End')
    await p.reload()
    await enter()
    assert(
      await p.evaluate(
        () =>
          vol.valueAsNumber === 100 &&
          sound.volume === 1 &&
          lightingMode === 1 &&
          lighting.dataset.mode === '1' &&
          !hint.classList.contains('show'),
      ),
    )
    await retrieve()
    assert(await p.evaluate(() => !hint.classList.contains('show')))
    await p.waitForFunction(
      () => getComputedStyle(document.querySelector('nav')).opacity === '0',
    )
    assert(
      await p.evaluate(
        () => getComputedStyle(byId('tackle')).pointerEvents === 'none',
      ),
    )
    await p.mouse.move(650, 645)
    await p.waitForFunction(
      () => getComputedStyle(document.querySelector('nav')).opacity === '1',
    )
    await p.close()

    const phone = await makePage(320, 640, true)
    await phone.addInitScript(() =>
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Denied', 'SecurityError')
        },
      }),
    )
    await phone.reload()
    await phone.tap('#begin')
    await phone.waitForFunction(() => ready)
    await phone.tap('#help')
    await phone.waitForFunction(() => guide.open)
    for (const [width, height] of [
      [320, 640],
      [390, 844],
      [844, 390],
      [667, 375],
    ]) {
      await phone.setViewportSize({ width, height })
      await phone.waitForFunction(
        ([w, h]) => innerWidth === w && innerHeight === h,
        [width, height],
      )
      assert(
        await phone.evaluate(
          () =>
            byId('closeGuide').getBoundingClientRect().right <=
              visualViewport.width &&
            guide.scrollWidth <= guide.clientWidth &&
            guide.scrollHeight <= guide.clientHeight &&
            [...guide.querySelectorAll('use')].every(
              (el) => el.getBBox().width > 0,
            ),
        ),
        'Guide fit at ' + width,
      )
    }
    await phone.tap('#closeGuide')
    await phone.tap('#lighting')
    await phone.tap('#hours button:nth-child(3)')
    await phone.waitForFunction(() => lightingMode === 2 && hours.hidden)
    await phone.tap('#help')
    await phone.tap('#closeGuide')
    await phone.waitForFunction(
      () => getComputedStyle(document.querySelector('nav')).opacity === '0',
    )
    await phone.touchscreen.tap(90, 70)
    await phone.tap('#reel')
    await phone.waitForFunction(() => rig.remaining < 1)
    assert.deepEqual(errors, [])
    console.log(
      'Hints, reel progress, shortcuts, help, cancellation, preferences, idle fade, touch sizes and blocked storage passed.',
    )
  } finally {
    await browser.close()
  }
})()

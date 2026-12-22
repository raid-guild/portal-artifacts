const pool = byId('pool'),
  listen = byId('listen'),
  vol = byId('vol'),
  full = byId('full')
const sound = new OasisSound()
let water,
  elapsed = 0,
  last = 0,
  paused = false,
  ready = false,
  handle = 0,
  hideTimer
let viewLeft = 0,
  viewTop = 0,
  visibleWidth = W,
  quality = 1
function panAt(x) {
  const high = trip.time >= crossing
  const lens = camera(high)
  const xInView = ((high ? acrossPool(x, 0).x : x) - lens.x) * lens.zoom
  return 2 * clamp(xInView / visibleWidth) - 1
}
function resize() {
  const w = innerWidth,
    h = innerHeight,
    scale = Math.max(w / W, h / H)
  const width = scale * W,
    height = scale * H
  visibleWidth = w / scale
  const left = Math.min(
    W - visibleWidth,
    Math.max(0, 1040 - visibleWidth * 0.5),
  )
  viewLeft = left
  const top = Math.max(0, Math.min(H - h / scale, (H - h / scale) * 0.54))
  viewTop = top
  compose(top, h / scale)
  measureSlack()
  for (const el of [surface, pool]) {
    const s =
      Math.min(1.25, scale * devicePixelRatio) * (el === pool ? quality : 1)
    el.width = Math.round(W * s)
    el.height = Math.round(H * s)
    Object.assign(el.style, {
      width: width + 'px',
      height: height + 'px',
      left: -left * scale + 'px',
      top: -top * scale + 'px',
    })
  }
  art.setTransform(surface.width / W, 0, 0, surface.height / H, 0, 0)
  art.lineCap = 'round'
  art.lineJoin = 'round'
  if (ready) paint()
}
let wavePhase = 0
function paint() {
  updateLight()
  const t = elapsed,
    g = breeze(t - 1.2, 0.78),
    drift = breeze(t - 0.45, 0.34),
    wave = Math.abs(drift)
  art.clearRect(0, 0, W, H)
  advanceFish(t, sound)
  paintFish(t, wave)
  if (trip.time > 0) {
    paintJourney(t, g, drift, wave)
    return
  }
  if (water) water(t, wavePhase)
  else fallbackScene(false)
  heavens()
  art.save()
  art.clip(shoreline)
  if (!water) art.drawImage(underwater, 0, fishTop)
  reflections(t, false)
  windRipples(t)
  glitter(t, wave)
  surfaceLife(t)
  fishingMarks()
  art.restore()
  spring(t, sound)
  mist(t, false)
  paintForeground(() => {
    passingWalker(t)
    sky(t, g)
    leaves(t)
    drawBank(t, g, drift, wave)
    dragonfly(t, g)
  })
  drawAmbience(t, false)
  campLight(t, false, 0)
  floatGlint(t, g, drift, wave, false)
}
let count = 0,
  check = 0,
  lastSound = -1
function frame(now) {
  handle = 0
  if (document.hidden || paused || !ready) return
  const interval = 1000 / (still.matches ? 24 : tackleBusy() ? 60 : 30)
  if (now - last >= interval - 0.8) {
    const dt = last ? Math.min((now - last) / 1000, 0.16) : 0
    last = now
    const step = dt * (still.matches ? 0.34 : 1)
    elapsed += step
    if (!away() && !still.matches) sound.walker(elapsed, step)
    advanceNap(dt)
    advanceTrip(dt)
    if (!away()) updateFishing(dt)
    else rig.time += dt
    advanceSurface(elapsed, step)
    advanceFloat(dt, step)
    advanceAmbience(elapsed, step)
    paint()
    if (elapsed - lastSound > 0.12) {
      sound.tick(elapsed)
      lastSound = elapsed
    }
    if (!check) check = now
    if (++count === 72) {
      if (!still.matches && quality > 0.55 && now - check > 4400) {
        quality *= 0.74
        resize()
      }
      count = 0
      check = now
    }
  }
  handle = requestAnimationFrame(frame)
}
function idle() {
  document.querySelector('main').classList.remove('arriving')
  document.body.classList.remove('quiet')
  clearTimeout(hideTimer)
  if (!paused)
    hideTimer = setTimeout(
      () => {
        if (
          !paused &&
          !press &&
          !guide.open &&
          !heldKeys.size &&
          rig.mode !== 'draw' &&
          hours.hidden &&
          !document.querySelector('nav :focus-visible')
        )
          document.body.classList.add('quiet')
      },
      hint.classList.contains('show') ? 5300 : 2800,
    )
}
function sync() {
  cancelAnimationFrame(handle)
  last = check = count = 0
  if (paused || document.hidden) {
    clearGestures()
    sound.ctx?.suspend()
  } else {
    if (sound.enabled) sound.ctx?.resume()
    if (ready) handle = requestAnimationFrame(frame)
  }
}
function pause() {
  clearHint()
  paused = !paused
  byId('pausedStatus').hidden = !paused
  sync()
  updateTackle()
  idle()
}
async function toggle(opening = false) {
  try {
    if (!sound.ctx) firstListen(elapsed)
    await sound.set(!sound.enabled)
    if (paused && sound.enabled) pause()
    sound.tick(elapsed)
    vol.hidden = !sound.enabled
    listen.setAttribute('aria-pressed', sound.enabled)
    listen.title = (sound.enabled ? 'Mute' : 'Turn sound on') + ' (M)'
    if (!opening) idle()
  } catch (e) {
    listen.title = 'Audio unavailable'
    console.warn(e)
  }
}
function screenMode() {
  if (document.fullscreenElement) document.exitFullscreen()
  else
    document.documentElement.requestFullscreen().catch(() => {
      full.hidden = true
    })
}
function poolPoint(e) {
  if (trip.moving) return
  if (away()) return ridgePoint(e)
  const rect = surface.getBoundingClientRect()
  const x = ((e.clientX - rect.left) * W) / rect.width,
    y = ((e.clientY - rect.top) * H) / rect.height
  if (
    (x > originX + 725 * personScale && y > originY + 672 * personScale) ||
    (x > originX + 1000 * personScale && y > originY + 540 * personScale) ||
    (x > originX + 1240 * personScale && y > originY + 410 * personScale)
  )
    return
  if (
    !art.isPointInPath(
      shoreline,
      (x * surface.width) / W,
      (y * surface.height) / H,
    )
  )
    return
  return { x, y }
}
function touchPool(e) {
  const point = poolPoint(e)
  if (!point) return
  const { x, y } = point
  if (elapsed - drops.at(-1)?.start < 0.22) return
  addDrop(x, y, elapsed)
  scatter(x, y, elapsed)
  sound.drop(x)
}
function controls() {
  guidanceControls()
  lightControls()
  walkButton.onclick = walk
  fishingControls()
  updateTackle()
  document.addEventListener('visibilitychange', sync)
  document.addEventListener('fullscreenchange', () =>
    full.setAttribute('aria-pressed', !!document.fullscreenElement),
  )
  full.hidden = !document.fullscreenEnabled
  full.onclick = screenMode
  listen.onclick = () => toggle()
  vol.oninput = () => {
    volumeLevel()
    idle()
  }
  for (const type of ['pointermove', 'pointerdown', 'focusin'])
    document.addEventListener(type, idle)
  vol.addEventListener('change', () => {
    remember('volume', vol.valueAsNumber)
    if (!vol.matches(':focus-visible')) vol.blur()
  })
  document.addEventListener('click', (e) => {
    if (e.detail && e.target.closest('button'))
      e.target.closest('button').blur()
  })
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
    if (e.defaultPrevented) {
      idle()
      return
    }
    if (
      !e.isComposing &&
      (e.code === 'KeyP' || e.key === 'p' || e.key === 'P')
    ) {
      e.preventDefault()
      pause()
      return
    }
    if (
      !e.isComposing &&
      (e.code === 'KeyN' || e.key === 'n' || e.key === 'N')
    ) {
      e.preventDefault()
      toggleNap()
      return
    }
    if (e.code === 'KeyW') walk()
    if (e.code === 'KeyM') toggle()
    if (e.code === 'KeyF' && !full.hidden) screenMode()
    idle()
  })
  document.addEventListener('keyup', () => {
    if (!invitation.isConnected && !guide.open) idle()
  })
  window.addEventListener('resize', resize)
}
function graphics() {
  try {
    water = createWater(pool, plate)
  } catch (e) {
    water = null
    console.warn(e)
  }
}
function startScene() {
  resize()
  graphics()
  pool.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    water = null
    paint()
  })
  pool.addEventListener('webglcontextrestored', () => {
    graphics()
    paint()
  })
  ready = true
  controls()
  paint()
  sync()
}

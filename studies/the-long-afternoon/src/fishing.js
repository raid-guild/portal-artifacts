// Fishing uses active seconds. The reduced-motion weather clock can run more
// slowly without changing a press duration or desynchronizing the reel.
const mix = (a, b, u) => a + (b - a) * u
const between = (a, b, u) => ({ x: mix(a.x, b.x, u), y: mix(a.y, b.y, u) })
const rig = {
  time: 0,
  mode: 'water',
  start: 0,
  aim: 0,
  heading: 0,
  preview: 0,
  cast: null,
  remaining: 1,
  queued: 0,
  crank: 0,
  power: 0,
  landed: -10,
  lastPull: -10,
  wake: [],
  offset: 0,
  tugs: [],
  tug: 0,
  strain: 0,
  load: 0,
  kick: 0,
  roll: 0,
}
const castButton = byId('cast'),
  reelButton = byId('reel')
const crankTime = 0.34
function flightDuration(power) {
  return 0.57 + 0.48 * power
}
const heldKeys = new Set()
let press = null
function phase(mode) {
  rig.mode = mode
  rig.start = rig.time
}
function duration() {
  return rig.time - rig.start
}
function tackleBusy() {
  return rig.mode !== 'water' && rig.mode !== 'held'
}
function charge(seconds) {
  return Math.sin((clamp(seconds / 1.55) * PI) / 2)
}
// The fan and the line paid out survive reframing, including portrait crops.
function shorePoint() {
  return {
    x: originX + personScale * (1097 - 456 * rodReach()),
    y: Math.min(660, originY + personScale * 597),
  }
}
function destination(aim, power) {
  const near = shorePoint()
  const left = Math.max(245, viewLeft + visibleWidth * 0.068)
  const right = Math.min(
    1160,
    viewLeft + visibleWidth * 0.92,
    originX + personScale * 1020,
  )
  const far = { x: mix(left, right, (aim + 1) / 2), y: 357 + 74 * aim ** 2 }
  const target = between(near, far, 0.26 + 0.74 * power)
  target.y = Math.max(target.y, viewTop + 42)
  return target
}
function onWater(fraction) {
  const far = rig.cast
    ? destination(rig.cast.aim, rig.cast.power)
    : { x: castX, y: castY }
  return between(shorePoint(), far, fraction)
}
// Store the displacement at full line length. Winding in draws the
// displaced float back along the line, right to the original lift point.
function floatScale() {
  return Math.min(1, visibleWidth / 800)
}
function floatingPoint(fraction) {
  const p = onWater(fraction)
  p.x += rig.offset * floatScale() * fraction
  return p
}
// Use both painted shorelines in their own coordinates. Determine the
// available slack once per cast or resize, never from a moving camera.
const waterTest = document.createElement('canvas').getContext('2d')
let driftLimits
function measureSlack() {
  const start = onWater(1)
  function limit(sign) {
    const wet = (distance) => {
      const x = start.x + sign * distance * floatScale()
      const p = acrossPool(x, start.y)
      return (
        x > viewLeft + 12 &&
        x < viewLeft + visibleWidth - 12 &&
        waterTest.isPointInPath(shoreline, x, start.y) &&
        waterTest.isPointInPath(lagoon, p.x, p.y)
      )
    }
    for (let d = 4; d <= 116; d += 4)
      if (!wet(d)) return sign * Math.max(0, d - 12)
    return sign * 108
  }
  driftLimits = [limit(-1), limit(1)]
  rig.offset = Math.max(driftLimits[0], Math.min(driftLimits[1], rig.offset))
}
// Only the sideways motion caused by steering should pull on the line.
// Sample the same rod pose on either side of the heading change so that
// wind flex, casting, naps and camera changes cannot turn into a tug.
function steerRod(dt) {
  const heading = mix(rig.heading, rig.aim, 1 - exp(-dt * 11))
  const follow =
    rig.mode === 'water' && Math.abs(heading - rig.heading) > 0.00001
  const before = follow ? tipAt(0, 0).x : 0
  rig.heading = heading
  if (!follow) return
  const movement = tipAt(0, 0).x - before
  rig.tugs.push({
    start: rig.time + 0.1 + 0.06 * rig.remaining,
    distance: (0.68 * movement) / floatScale(),
  })
}
function clearTugs() {
  rig.tugs.length = 0
  rig.tug = 0
}
function advanceFloat(dt, step) {
  if (rig.mode !== 'water') return
  const p = floatingPoint(rig.remaining)
  const wind = surfaceWind(elapsed, p.x)
  const [left, right] = driftLimits
  // Wind spends the slack gradually. Reserve a little movement for the
  // player's hand even at the end of a long breeze.
  const room = wind < 0 ? rig.offset - left : right - rig.offset
  const slack = smooth((room - 20) / 70)
  const push = step * 5.2 * wind * slack * smooth((rig.time - rig.landed) / 0.7)
  // After the slack is taken up, each small tip movement reaches the
  // float over a soft arc. Subtract the previous sample for frame-rate
  // independent travel, including when the player reverses direction.
  let pull = 0
  const duration = 0.42
  for (const { start, distance } of rig.tugs) {
    const age = rig.time - start
    pull += distance * (smooth(age / duration) - smooth((age - dt) / duration))
  }
  while (rig.tugs.length && rig.time >= rig.tugs[0].start + duration)
    rig.tugs.shift()
  const drifted = Math.max(left, Math.min(right, rig.offset + push))
  rig.offset = Math.max(left, Math.min(right, drifted + pull))
  // The wake and lean follow the float's actual speed, never the input.
  rig.tug = dt
    ? Math.tanh((rig.offset - drifted) / (dt * 16)) * rig.remaining
    : 0
}
function gripX() {
  return originX + castPose().grip[0] * personScale
}
function readyToCast() {
  return !away() && !paused && rig.mode === 'held' && rig.remaining === 0
}
function updateTackle() {
  refreshAction()
  walkButton.disabled = !ridgeReady || paused || trip.moving || tackleBusy()
  // Keep pointer capture on a live draw, including a drag outside the button.
  const drawing = rig.mode === 'draw' && !rig.released
  const canCast = readyToCast() || drawing
  const canWind =
    !away() && !paused && (rig.mode === 'water' || rig.mode === 'reel')
  if (castButton.disabled === canCast) castButton.disabled = !canCast
  if (reelButton.disabled === canWind) reelButton.disabled = !canWind
}
function beginDraw() {
  if (!readyToCast()) return false
  clearHint()
  if (startWithSound && !sound.ctx) toggle()
  rig.released = false
  rig.power = 0
  rig.queued = 0
  rig.wake.length = 0
  if (visit) visit.leave = Math.min(visit.leave, elapsed)
  phase('draw')
  sound.pickup(gripX())
  return true
}
function releaseCast() {
  if (rig.mode === 'draw' && !rig.released) {
    rig.power = charge(duration())
    rig.released = true
    idle()
  }
}
function cancelDraw() {
  if (rig.mode !== 'draw' || rig.released) return
  rig.recover = rig.load
  phase('recover')
}
function reel() {
  if (away()) return
  if (paused || (rig.mode !== 'water' && rig.mode !== 'reel')) return
  if (startWithSound && !sound.ctx) toggle()
  if (rig.mode === 'reel') {
    rig.queued = Math.min(4, rig.queued + 1)
    return
  }
  const p = floatingPoint(rig.remaining)
  clearTugs()
  leaveBait(elapsed)
  bait.biteAt = -Infinity
  const near = shorePoint()
  const distance = Math.hypot(p.x - near.x, (p.y - near.y) * 1.85)
  // A crank winds a length of line, independent of how hard we cast.
  const step = Math.max(38, Math.min(76, visibleWidth * 0.082))
  rig.before = rig.remaining
  rig.after = distance < step * 1.15 ? 0 : rig.before * (1 - step / distance)
  rig.crankStart = rig.crank
  rig.lastPull = rig.time + crankTime
  phase('reel')
  sound.windIn(gripX(), rig.after === 0, p.x, rig.remaining)
  addDrop(p.x, p.y, elapsed, 0.29)
  rig.wake.push({ p, end: floatingPoint(rig.after), start: rig.time })
}
const releaseTime = 0.28
const drawTime = 0.59
function swingAt(age) {
  rig.load = rig.peak * (1 - smooth((age - 0.045) / 0.28))
  rig.kick = rig.peak * sin(PI * clamp((age - 0.035) / 0.43))
}
function updateFishing(dt) {
  rig.time += dt
  const age = duration()
  const steer =
    Number(heldKeys.has('ArrowRight') || heldKeys.has('KeyD')) -
    Number(heldKeys.has('ArrowLeft') || heldKeys.has('KeyA'))
  if (steer) aimPole(rig.aim + steer * dt * 1.3)
  steerRod(dt)
  rig.strain = rig.kick = rig.roll = 0
  const mode = rig.mode
  if (mode === 'draw') {
    if (!rig.released) rig.power = charge(age)
    rig.load = smooth(age / drawTime) * (0.55 + 0.45 * rig.power)
    if (rig.released && age >= drawTime) {
      rig.shot = { aim: rig.aim, power: rig.power }
      rig.peak = rig.load
      phase('swing')
      sound.cast(gripX(), destination(rig.shot.aim, rig.power).x, rig.power)
    }
  } else if (mode === 'recover') {
    rig.load = rig.recover * (1 - smooth(age / 0.56))
    if (age >= 0.56) phase('held')
  } else if (mode === 'swing') {
    // The butt leads the flexible tip. The line is still trailing at release.
    swingAt(Math.min(age, releaseTime))
    if (age >= releaseTime) {
      rig.preview = 0
      rig.cast = rig.shot
      rig.offset = 0
      clearTugs()
      measureSlack()
      rig.remaining = 1
      rig.flightTime = flightDuration(rig.power)
      const release = liftedFloat(elapsed, breeze(elapsed - 1.2, 0.78), 1)
      rig.launch = {
        x: (release.x - originX) / personScale,
        y: (release.y - originY) / personScale,
      }
      phase('flight')
    }
  } else if (mode === 'flight') {
    swingAt(age + releaseTime)
    rig.roll = -(0.09 + 0.12 * rig.power) * sin(16 * age) * exp(-4.9 * age)
    if (age >= rig.flightTime) {
      phase('water')
      rig.landed = rig.time
      rig.lastPull = rig.time
      const p = onWater(1)
      addDrop(p.x, p.y, elapsed, 0.68 + 0.31 * rig.power)
      scatter(p.x, p.y, elapsed)
      sound.plop(p.x, rig.power)
    }
  } else if (mode === 'reel') {
    const u = clamp(age / crankTime)
    const pull = smooth((u - 0.09) / 0.86)
    rig.crank = rig.crankStart + tau * smooth(u)
    rig.remaining = mix(rig.before, rig.after, pull)
    rig.strain = sin(PI * u) ** 1.3
    rig.roll = 0.074 * sin(tau * u) * sin(PI * u)
    if (u === 1) {
      if (!rig.remaining) {
        rig.queued = 0
        rig.offset = 0
        phase('lift')
        const p = shorePoint()
        addDrop(p.x, p.y, elapsed, 0.42)
        sound.drop(p.x)
      } else {
        phase('water')
        if (rig.queued) {
          rig.queued--
          reel()
        }
      }
    }
  } else if (mode === 'lift' && age >= 0.39) phase('held')
  while (rig.wake.length && rig.time - rig.wake[0].start > 1.08)
    rig.wake.shift()
  const drawing = rig.mode === 'draw' && !rig.released
  if (drawing || mode === 'draw' || mode === 'recover')
    castButton.style.setProperty('--power', drawing ? rig.power : 0)
  updateTackle()
}

function rodReach() {
  return clamp(visibleWidth / 1030) * 0.28 + 0.72
}
function rodAngle() {
  return (
    -0.13 * parking() -
    0.307 * nap.wrist +
    0.59 * rig.load -
    0.335 * rig.kick +
    rig.roll +
    0.045 * rig.strain +
    0.105 * rig.heading * (1 - nap.wrist)
  )
}
// Rotate the three spans separately. Preserve the grip and the arc length
// through the backcast, the loading bend, and the tip's damped return.
function rodShape(t, g) {
  const lift = Math.min(174, (1 - personScale) * 235)
  const flex =
    (0.5 + Math.abs(g)) * sin(1.57 * t) + g * 3 + 0.42 * sin(2.25 * t)
  const reach = rodReach()
  const spans = [
    [-98, -164],
    [98 - 290 * reach, -77 + flex - 0.83 * lift],
    [-188 * reach, 23 - 0.17 * lift],
  ]
  const grip = parkedGrip(),
    points = [grip]
  const angle = rodAngle()
  const bend =
    0.36 * rig.load + 0.77 * rig.kick + rig.roll * 0.52 - 0.15 * rig.strain
  for (let i = 0; i < 3; i++) {
    const a = angle + (bend * i) / 2
    const [x, y] = spans[i],
      [px, py] = points[i]
    points.push([px + x * cos(a) - y * sin(a), py + x * sin(a) + y * cos(a)])
  }
  // Foreshorten a high backswing in a shallow viewport.
  const clearance = grip[1] - (viewTop + 39 - originY) / personScale
  const factor = Math.min(1, clearance / (grip[1] - points[3][1]))
  for (const p of points) p[1] = grip[1] + (p[1] - grip[1]) * factor
  return points
}
function tipAt(t, g) {
  const [x, y] = rodShape(t, g)[3]
  return { x: originX + x * personScale, y: originY + y * personScale }
}
function liftedFloat(t, g, lift) {
  const tip = tipAt(t, g)
  const pendulum = 0.17 * sin(3.23 * t) + 0.13 * g
  // The float swings around the tip before it flies free. Let it lead the
  // rod upwards at the end of the stroke, with less throw for a short cast.
  const sweep = rig.mode === 'swing' ? clamp(duration() / releaseTime) : 0
  const angle =
    pendulum * (1 - sweep) +
    0.03 * rig.load +
    (0.74 + 0.26 * rig.power) * 2.39 * sweep ** 1.58
  const leader = 19 + 78 * personScale
  const high = {
    x: tip.x + leader * sin(angle),
    y: Math.max(viewTop + 27, tip.y + leader * cos(angle)),
  }
  if (lift === 1) return high
  const low = onWater(rig.remaining)
  const p = between(low, high, lift)
  p.y -= sin(PI * lift) * 36 * personScale
  return p
}
function floatPosition(t, g, drift, wave) {
  const age = duration()
  if (rig.mode === 'flight') {
    const u = clamp(age / rig.flightTime)
    const start = {
      x: originX + rig.launch.x * personScale,
      y: originY + rig.launch.y * personScale,
    }
    const end = onWater(1)
    const p = between(start, end, u)
    const height = Math.min(
      (58 + rig.power * 100) * (still.matches ? 0.62 : 1),
      (Math.sqrt(Math.max(0, start.y - viewTop - 28)) +
        Math.sqrt(Math.max(0, end.y - viewTop - 28))) **
        2 /
        4,
    )
    p.y -= 4 * u * (1 - u) * height
    p.x += sin(PI * u) * (drift * 11 - 32 * personScale)
    return {
      ...p,
      air: true,
      tilt: Math.atan2(
        end.x - start.x,
        4 * height * (2 * u - 1) + end.y - start.y,
      ),
    }
  }
  if (rig.mode !== 'water' && rig.mode !== 'reel') {
    let lift = 1
    if (rig.mode === 'lift') lift = smooth(age / 0.39)
    return {
      ...liftedFloat(t, g, lift),
      air: true,
      tilt: -0.25 * rig.load - rig.kick - 0.15 * sin(3.23 * t),
    }
  }
  const p = floatingPoint(rig.remaining)
  const since = rig.time - rig.landed
  const bob = sin(22 * since) * exp(-4.4 * since)
  const settled = smooth(since / 0.55)
  const current = surfaceWind(t, p.x)
  const nibble = dip(t)
  const tug = rig.tug
  p.y +=
    settled *
      (sin(t * 2.26) * 1.32 + sin(t * 0.73) * 2.4) *
      (0.13 + Math.abs(current)) *
      personScale +
    6 * bob +
    6.8 * nibble +
    1.2 * rig.strain +
    0.65 * Math.abs(tug)
  for (const d of drops) {
    const age = t - d.start
    const delta = Math.hypot(p.x - d.x, 4 * (p.y - d.y)) - 36 * age ** 0.79
    p.y +=
      2.8 *
      d.strength *
      sin(delta * 0.46) *
      exp(-Math.abs(delta) * 0.083) *
      (1 - age / 3.4)
  }
  const direction = clamp((shorePoint().x - p.x + 42) / 84) * 2 - 1
  return {
    ...p,
    air: false,
    tilt:
      0.42 * bob +
      0.43 * bait.side * nibble +
      direction * 0.53 * rig.strain +
      0.16 * current +
      0.19 * tug,
  }
}
function fishingMarks() {
  if (
    (rig.time < rig.preview || rig.mode === 'draw') &&
    (!tackleBusy() || rig.mode === 'draw')
  ) {
    const p = destination(rig.aim, rig.mode === 'draw' ? rig.power : 0.68)
    art.save()
    art.globalAlpha =
      rig.mode === 'draw' ? 0.85 : clamp((rig.preview - rig.time) * 2) * 0.62
    art.lineWidth = 1.7
    art.strokeStyle = '#fff0b9'
    art.beginPath()
    art.ellipse(p.x, p.y, 21, 6, 0, 0, tau)
    art.stroke()
    oval(p.x, p.y, 4, 1.8, '#ffe093')
    art.restore()
  }
  if (rig.mode === 'flight') {
    const u = clamp(duration() / rig.flightTime)
    const at = onWater(1)
    if (u > 0.57) {
      art.save()
      art.globalAlpha = smooth((u - 0.57) / 0.43)
      oval(
        at.x + (1 - u) * (originX + rig.launch.x * personScale - at.x),
        at.y + (1 - u) * 119,
        8,
        2.1,
        '#10384397',
      )
      art.restore()
    }
  }
  for (const { p, start, end: target } of rig.wake) {
    const age = rig.time - start
    const end = between(p, target, smooth((age / crankTime - 0.09) / 0.86))
    // Short, broken crests peel away from the two sides of the float.
    const angle = Math.atan2((target.y - p.y) * 2.7, target.x - p.x)
    art.save()
    art.translate(end.x, end.y)
    art.scale(1, 0.42)
    art.rotate(angle)
    const spread = age * 23
    const length = Math.min(46, Math.hypot(p.x - end.x, (p.y - end.y) * 2.7))
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const u = i / 3
        const v = u + 0.23
        const width = (f) => side * (3 + spread * (0.36 + f) + 8 * f * f)
        art.globalAlpha =
          smooth(age / 0.09) * (0.76 - u * 0.55) * (1 - age / 1.08) ** 1.65
        line(
          -length * u,
          width(u) + 2,
          -length * v,
          width(v) + 2,
          '#134a61',
          2.8,
        )
        line(-length * u, width(u), -length * v, width(v), '#fff6cd', 2.3)
      }
    }
    art.restore()
  }
  if (rig.cast && rig.time - rig.landed < 1.42) {
    const impact = destination(rig.cast.aim, rig.cast.power)
    spray(
      impact.x,
      impact.y,
      rig.time - rig.landed,
      0.55 + 0.24 * rig.cast.power,
      48,
    )
  }
}

function aimPole(value) {
  if (away()) return
  if (paused) return
  if (tackleBusy() && rig.mode !== 'draw') return
  stir()
  rig.aim = 2 * clamp((value + 1) / 2) - 1
  if (readyToCast()) rig.preview = rig.time + 1.25
}
function steerPointer(e) {
  if (press.button) {
    const dx = e.clientX - press.x
    const available = dx < 0 ? press.x : innerWidth - press.x
    const distance = Math.max(28, Math.min(260, available - 24))
    aimPole(mix(press.aim, dx < 0 ? -1 : 1, clamp(Math.abs(dx) / distance)))
  } else {
    const x = viewLeft + (e.clientX / innerWidth) * visibleWidth
    const a = destination(-1, 1),
      b = destination(1, 1)
    aimPole((2 * (x - a.x)) / (b.x - a.x) - 1)
  }
}
function readyGesture() {
  if (!press || press.drawing || !press.eligible) return
  press.drawing = beginDraw()
  if (press.drawing) steerPointer(press)
}
function startGesture(e) {
  if (paused || press || e.button !== 0 || !e.isPrimary) return
  stir()
  const button = e.currentTarget === castButton
  if (!button && !poolPoint(e)) return
  if (startWithSound && !sound.ctx) toggle()
  e.currentTarget.setPointerCapture(e.pointerId)
  press = {
    id: e.pointerId,
    x: e.clientX,
    clientX: e.clientX,
    aim: rig.aim,
    button,
    eligible: readyToCast(),
    drawing: false,
  }
  if (button) readyGesture()
  else if (press.eligible) press.timer = setTimeout(readyGesture, 180)
}
function endGesture(e) {
  if (press?.id !== e.pointerId) return
  clearTimeout(press.timer)
  if (press.drawing) releaseCast()
  else if (!press.button && !paused) touchPool(e)
  press = null
  idle()
}
function clearGestures() {
  heldKeys.clear()
  if (press) clearTimeout(press.timer)
  press = null
  cancelDraw()
}
function fishingControls() {
  for (const el of [surface, castButton]) {
    el.onpointerdown = startGesture
    el.onpointerup = endGesture
    el.onpointermove = (e) => {
      if (press?.id !== e.pointerId) return
      press.clientX = e.clientX
      if (!press.drawing && Math.abs(e.clientX - press.x) > 9) readyGesture()
      if (press.drawing) steerPointer(e)
    }
    el.onlostpointercapture = el.onpointercancel = (e) => {
      if (press?.id === e.pointerId) clearGestures()
    }
    el.oncontextmenu = (e) => e.preventDefault()
  }
  castButton.onclick = (e) => {
    // Keyboard and accessibility tools may send a click without any pointer.
    if (e.detail === 0 && !e.pointerType && beginDraw()) releaseCast()
  }
  reelButton.onclick = reel
  byId('left').onclick = () => aimPole(rig.aim - 0.2)
  byId('right').onclick = () => aimPole(rig.aim + 0.2)
  document.addEventListener('keydown', (e) => {
    if (
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      paused ||
      e.defaultPrevented ||
      !hours.hidden ||
      (e.target === vol && e.code.startsWith('Arrow'))
    )
      return
    if (e.code === 'Escape') {
      stir()
      clearGestures()
      return
    }
    const key =
      e.target === castButton && ['Enter', 'Space'].includes(e.code)
        ? 'KeyC'
        : e.code
    if (
      !['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'KeyC', 'KeyR'].includes(key)
    )
      return
    e.preventDefault()
    stir()
    if (e.repeat) return
    if (key === 'KeyC') {
      if (!away() && rig.mode === 'water') fishingHint(false, true)
      if (!press && beginDraw()) heldKeys.add(key)
    } else if (key === 'KeyR') reel()
    else {
      heldKeys.add(key)
      aimPole(rig.aim + (['ArrowLeft', 'KeyA'].includes(key) ? -0.075 : 0.075))
    }
  })
  document.addEventListener('keyup', (e) => {
    const key =
      ['Enter', 'Space'].includes(e.code) && heldKeys.has('KeyC')
        ? 'KeyC'
        : e.code
    if (heldKeys.delete(key) && key === 'KeyC') releaseCast()
  })
  window.addEventListener('blur', clearGestures)
}

// The same pool coordinates drive both cameras, including surface impacts,
// the line and the fish texture. These bounds follow the painted reed beds.
const ridge = byId('ridge'),
  lookout = byId('lookout'),
  walkButton = byId('walk')
const lagoon = new Path2D(
  'M80 390 Q111 333 176 324 L257 300 315 270 420 231 503 191 685 124 745 98 879 65 992 84 1092 109 1226 163 1366 204 1493 255 1582 333 1567 384 1501 405 1394 450 1350 546 1412 500 1446 531 1403 629 1243 701 1168 750 1072 818 986 834 902 778 788 737 623 713 520 659 390 656 236 608 158 541 129 461Z',
)
const projection = [1.04, 1.68, 55, -417]
function acrossPool(x, y) {
  return {
    x: projection[0] * x + projection[2],
    y: projection[1] * y + projection[3],
  }
}
// Time increases from the bank to the overlook, and decreases on return.
const endWalk = 9,
  crossing = 5.85
const trip = { time: 0, moving: false, direction: 1, school: [], focus: null }
function away() {
  return trip.moving || trip.time > 0
}
function parking() {
  return smooth((trip.time - 0.08) / 0.93)
}
function altitude() {
  return smooth((trip.time - 1.5) / 6.8)
}
function springCloseup() {
  if (!trip.moving || trip.direction > 0 || still.matches) return 0
  return smooth((trip.time - 1.65) / 2.25) * smooth((6.45 - trip.time) / 1.15)
}
// Choose a visible school once. The lens follows its centre of mass rather
// than steering the fish, with a short lag to smooth out turns.
function schoolCentre(group) {
  let x = 0,
    y = 0
  for (const f of group) {
    x += f.x
    y += f.y
  }
  return { x: x / group.length, y: y / group.length }
}
function followSchool() {
  const groups = [copper, silver].map((kind) =>
    fish.filter((f) => f.kind === kind),
  )
  function score(group) {
    const p = schoolCentre(group)
    return (
      Math.abs(p.x - 670) +
      0.5 * Math.abs(p.y - 480) +
      group.reduce((n, f) => n + (265 * f.depth) / group.length, 0)
    )
  }
  trip.school = groups.sort((a, b) => score(a) - score(b))[0]
  trip.focus = schoolCentre(trip.school)
  for (const f of trip.school) {
    if (f.fleeUntil > elapsed || f === breach?.f) continue
    f.targetDepth = Math.min(f.targetDepth, rand(0.06, 0.22))
    f.diveAt = Math.max(f.diveAt, elapsed + 5.5)
  }
}
const restGrip = [990, 655]
function parkedGrip() {
  const [x, y] = castPose().grip
  return [mix(x, restGrip[0], parking()), mix(y, restGrip[1], parking())]
}
function walk() {
  if (!ridgeReady || paused || trip.moving || tackleBusy() || press) return
  clearHint()
  clearGestures()
  if (startWithSound && !sound.ctx) toggle()
  trip.direction = trip.time === 0 ? 1 : -1
  trip.moving = true
  if (trip.direction > 0 && !still.matches) followSchool()
  rig.preview = 0
  if (visit) visit.leave = Math.min(visit.leave, elapsed)
  refreshWalk()
  idle()
}
function refreshWalk() {
  const above = trip.time === endWalk
  byId('tackle').hidden = away()
  walkButton.setAttribute('aria-pressed', String(above))
  const text = trip.moving
    ? trip.direction > 0
      ? 'Climbing…'
      : 'Returning…'
    : above
      ? 'Return to the bank'
      : 'Walk up the dune'
  walkButton.setAttribute('aria-label', text)
  walkButton.title = text + ' (W)'
  updateTackle()
}
function advanceTrip(dt) {
  if (!trip.moving) return
  const before = trip.time
  trip.time = Math.max(
    0,
    Math.min(endWalk, before + dt * trip.direction * (still.matches ? 10 : 1)),
  )
  const crossed = (t) =>
    trip.direction > 0
      ? before < t && trip.time >= t
      : before > t && trip.time <= t
  if (!still.matches) {
    if (crossed(0.96)) sound.sand(gripX(), true)
    if (trip.direction > 0 && trip.focus) {
      const p = schoolCentre(trip.school)
      if (crossed(2.4) && !breach && elapsed > lastFlyby + 38) {
        approach(elapsed, p)
        if (breach) lastFlyby = elapsed
      }
      const jumpWeight = breach
        ? 0.65 *
          smooth(1 - Math.abs(breach.f.x - p.x) / 245) *
          (breach.landed ? 1 - smooth((elapsed - breach.landing) / 0.8) : 1)
        : 0
      const target = jumpWeight ? between(p, breach.f, jumpWeight) : p
      trip.focus = between(trip.focus, target, 1 - exp(-dt * 2.25))
    }
    if (trip.direction < 0 && crossed(5.94)) wakeSpring(elapsed)
    // The traveler walks offscreen. Leave the sound of the spring clear.
    for (const t of [2.68, 3.28, 3.97, 4.6, 5.32, 6.02, 6.62]) {
      if (crossed(t))
        sound.sand(viewLeft + visibleWidth * mix(0.87, 0.14, t / endWalk))
    }
  }
  if (trip.time === 0 || trip.time === endWalk) {
    trip.moving = false
    refreshWalk()
    idle()
  }
}
function ridgePoint(e) {
  const bounds = surface.getBoundingClientRect()
  const x =
    ((e.clientX - bounds.left) * W) / bounds.width - viewLeft + ridgeLeft()
  const y =
    ((e.clientY - bounds.top) * H) / bounds.height - viewTop + ridgeTop()
  if (
    !art.isPointInPath(
      lagoon,
      (x * surface.width) / W,
      (y * surface.height) / H,
    )
  )
    return
  return {
    x: (x - projection[2]) / projection[0],
    y: (y - projection[3]) / projection[1],
  }
}
function viewHeight() {
  return (visibleWidth * innerHeight) / innerWidth
}
function ridgeLeft() {
  return Math.min(W - visibleWidth, Math.max(0, 700 - visibleWidth * 0.62))
}
function ridgeTop() {
  return Math.max(0, H - viewHeight() - 35)
}
function lookoutX() {
  return Math.max(297, ridgeLeft() + visibleWidth * 0.2)
}
function lookoutY() {
  return 779 + Math.max(0, lookoutX() - 297) * 0.25
}
// Frame a patch of live water, keeping the window inside the painting.
// Interpolate the visible span, so a tall phone crosses the pool while
// the view is wide and slows down as it draws close to the spring.
function camera(high) {
  const home = {
    x: high ? ridgeLeft() : viewLeft,
    y: high ? ridgeTop() : viewTop,
    zoom: 1,
  }
  if (still.matches || !trip.moving) return home
  const out = trip.direction > 0
  const progress = high
    ? smooth((endWalk - trip.time) / 3.45)
    : smooth((trip.time - 0.48) / 3.7)
  const width = visibleWidth,
    h = viewHeight()
  const portrait = clamp((950 - width) / 550)
  const focus = trip.focus || { x: 650, y: 485 }
  const schoolX = Math.min(1100, Math.max(278, focus.x))
  const schoolY = Math.min(600, Math.max(381, focus.y)) - 10
  const target = out
    ? high
      ? acrossPool(schoolX, schoolY)
      : { x: schoolX, y: schoolY }
    : high
      ? { x: 420, y: 240 }
      : { x: 231 + 14 * (trip.time - 4), y: 402 + 7 * (5 - trip.time) }
  const close = high
    ? mix(2.18, 1.62, portrait)
    : out
      ? mix(3.02, 1.91, portrait)
      : mix(3.48, 2.32, portrait)
  const zoom = close ** progress
  const pan = mix(progress, 1 - (1 - progress) ** 1.85, portrait)
  const cx = mix(home.x + width / 2, target.x, pan)
  const cy = mix(home.y + h / 2, target.y, progress)
  return {
    zoom,
    x: Math.max(0, Math.min(W - width / zoom, cx - width / (2 * zoom))),
    y: Math.max(0, Math.min(H - h / zoom, cy - h / (2 * zoom))),
  }
}
function enterCamera(c) {
  art.translate(viewLeft, viewTop)
  art.scale(c.zoom, c.zoom)
  art.translate(-c.x, -c.y)
}
function poolFrame(high, t, g, wave, lens) {
  if (water) {
    water(t, wavePhase, high, lens)
    art.drawImage(pool, lens.x, lens.y, W / lens.zoom, H / lens.zoom)
  } else fallbackScene(high)
  if (!high) heavens()
  art.save()
  art.clip(high ? lagoon : shoreline)
  reflections(t, high)
  if (high)
    art.transform(
      projection[0],
      0,
      0,
      projection[1],
      projection[2],
      projection[3],
    )
  if (!water) art.drawImage(underwater, 0, fishTop)
  windRipples(t)
  glitter(t, wave)
  surfaceLife(t)
  if (!high) fishingMarks()
  art.restore()
  if (high) {
    art.save()
    art.translate(138, -314)
    art.scale(1, 1.47)
    spring(t, sound)
    art.restore()
  } else {
    spring(t, sound)
  }
  mist(t, high)
}
function distantGear(t, g, drift, wave) {
  const base = { x: 1332, y: 733 },
    s = 0.29
  const { x, y, air, tilt } = floatPosition(t, g, drift, wave)
  const tip = rodShape(t, g)[3]
  const bob = air
    ? { x: base.x + (tip[0] - 990) * s, y: base.y + (tip[1] - 655) * s + 23 }
    : acrossPool(x, y)
  art.save()
  art.translate(base.x, base.y)
  art.scale(s, s)
  art.translate(-990, -655)
  rock()
  rodRest()
  equipment(t, g, 990 + (bob.x - base.x) / s, 655 + (bob.y - base.y - 2) / s)
  belongings()
  art.restore()
  art.save()
  art.translate(bob.x, bob.y)
  art.scale(0.66, 0.66)
  floatAt(0, 0, t, wave, air, tilt)
  art.restore()
}
function paintJourney(t, g, drift, wave) {
  // Keep the two perspectives alive together only as the trunk passes.
  const offset = trip.time - crossing
  const seam = viewLeft + visibleWidth * (0.5 + offset * 0.96)
  const reduced = still.matches
  for (const high of [false, true]) {
    const show = reduced ? trip.time >= endWalk / 2 : seam > viewLeft
    if (high ? !show : reduced ? show : seam >= viewLeft + visibleWidth)
      continue
    art.save()
    if (!reduced) {
      art.beginPath()
      art.rect(high ? 0 : seam, 0, high ? seam : W - seam, H)
      art.clip()
    }
    const lens = camera(high)
    enterCamera(lens)
    poolFrame(high, t, g, wave, lens)
    const push = smooth((lens.zoom - 1.28) / 1.2)
    paintForeground(() => {
      if (high) {
        distantGear(t, g, drift, wave)
        watch(t, g)
      } else {
        passingWalker(t)
        sky(t, g)
        leaves(t)
        drawBank(t, g, drift, wave, push)
      }
    })
    drawAmbience(t, high)
    campLight(t, high, push)
    floatGlint(t, g, drift, wave, high)
    art.restore()
  }
  if (reduced) {
    art.save()
    art.globalAlpha = 1 - clamp(Math.abs(trip.time - endWalk / 2) / 3.8)
    art.fillStyle = '#18363e'
    art.fillRect(0, 0, W, H)
    art.restore()
  } else if (Math.abs(offset) < 2.3) {
    art.save()
    art.globalAlpha = smooth((2.3 - Math.abs(offset)) / 0.6)
    paintForeground(() => nearPalm(seam, viewHeight(), t))
    art.restore()
  }
}

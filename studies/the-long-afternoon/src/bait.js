// A short leader trails the float. Store its angle, not an independent
// world position, so even a fast cast or resize cannot detach the hook.
const bait = {
  angle: 0,
  spin: 0,
  previous: null,
  lag: 0,
  visitor: null,
  nextLook: 18,
  biteAt: -Infinity,
  side: 0,
}
function bobAt(t) {
  const drift = breeze(t - 0.45, 0.34)
  return floatPosition(t, breeze(t - 1.2, 0.78), drift, Math.abs(drift))
}
function dip(t) {
  const age = t - bait.biteAt
  if (age < 0 || age > 1.15 || rig.mode !== 'water') return 0
  return sin(age * 15) * exp(-age * 4.25)
}
function advanceLeader(t, dt) {
  const bob = bobAt(t)
  const last = bait.previous
  bait.previous = bob
  const speed = last ? (bob.x - last.x) / dt : 0
  // A bob or splash takes a moment to reach the hanging worm.
  const vertical = last ? last.y - bob.y : 0
  bait.lag =
    Math.max(-8, Math.min(3, bait.lag + vertical)) *
    exp(-dt * (bob.air ? 11 : 6))
  const current = bob.air ? 0 : surfaceWind(t, bob.x)
  const idle =
    (0.15 * sin(1.55 * t) + 0.08 * sin(0.83 * t + 0.6)) *
    (still.matches ? 0.4 : 1)
  const target =
    idle +
    current * 0.32 -
    Math.tanh(speed / (bob.air ? 175 : 62)) * (bob.air ? 1.32 : 1.04)
  // Short substeps preserve damping when a frame takes longer than usual.
  const count = Math.ceil(dt * 90)
  const h = dt / count
  for (let i = 0; i < count; i++) {
    bait.spin +=
      ((target - bait.angle) * 74 - bait.spin * (bob.air ? 7.2 : 11)) * h
    bait.angle = Math.max(-1.52, Math.min(1.52, bait.angle + bait.spin * h))
  }
}
function leaderLength(bob) {
  if (bob.air) return 29 + bait.lag
  // In the shallows the worm floats higher, clear of both painted banks.
  const clear = (n) => {
    const x = bob.x + n * sin(bait.angle),
      y = bob.y + n * cos(bait.angle) + 8
    const p = acrossPool(x, y)
    return (
      waterTest.isPointInPath(shoreline, x, y) &&
      waterTest.isPointInPath(lagoon, p.x, p.y)
    )
  }
  let n = 26 + bait.lag
  while (n > 7 && !clear(n)) n -= 1
  return n
}
function wormPoint(bob) {
  const length = leaderLength(bob) + 3
  return {
    x: bob.x + length * sin(bait.angle),
    y: bob.y + length * cos(bait.angle),
  }
}
function drawBait(ctx, t, bob) {
  const length = leaderLength(bob)
  ctx.save()
  ctx.translate(bob.x, bob.y)
  ctx.rotate(-bait.angle)
  ctx.lineCap = ctx.lineJoin = 'round'
  const wet = !bob.air
  if (wet) ctx.globalAlpha *= 0.46
  function trace(path, color, width) {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke(path)
  }
  const thread = new Path2D()
  thread.moveTo(0, 0)
  thread.quadraticCurveTo(
    1.7 * sin(t * 1.74) + bait.spin * 0.58,
    length * 0.57,
    0,
    length,
  )
  trace(thread, '#113942a6', 1.85)
  trace(thread, wet ? '#c2f4dba6' : '#fff0c5d9', 0.93)
  ctx.translate(0, length)
  // Let the pool show through the deeper hook and soften the warm reds.
  if (wet) ctx.globalAlpha *= 0.72
  const hook = new Path2D('M0 -1V4C0 9 6 8 5.2 2L4 3.6')
  trace(hook, '#192f40', 2)
  trace(hook, wet ? '#98c5bf' : '#e0e4c4', 0.86)
  // The tail curls separately and trails a change of course.
  const tail = sin(t * 2.65 + 0.63 * sin(t)) * (still.matches ? 0.45 : 1)
  const worm = new Path2D()
  worm.moveTo(2, 0.4)
  worm.bezierCurveTo(-3, -2.8, -4, 3.4, 0, 3.7)
  worm.bezierCurveTo(3, 5, -3, 6, -4 + tail * 2 - bait.spin * 0.35, 8.2 + tail)
  trace(worm, wet ? '#34465a' : '#672f3c', 3.45)
  trace(worm, wet ? '#c17e76' : '#f57a59', 2.28)
  if (!wet) trace(new Path2D('M1.5 0 Q-1 -1.1 -1.8 .85'), '#ffcb8a', 1)
  ctx.restore()
}

// Only one passing fish can break away at a time. An inspection is a
// temporary steering goal, never a new fish or a change of fishing mode.
function considerBait(t, point) {
  let best = Infinity,
    chosen = null
  for (const f of fish) {
    if (f === breach?.f || f.rise || f.fleeUntil > t || f.depth > 0.85) continue
    const dx = point.x - f.x,
      dy = (point.y - f.y) / foreshortening
    const d = Math.hypot(dx, dy)
    if (d < 0.55 * f.length + 22 || d > 360) continue
    const towards = (dx * cos(f.heading) + dy * sin(f.heading)) / d
    const score = d + 110 * (1 - towards) + rand(0, 72)
    if (score < best) {
      best = score
      chosen = f
    }
  }
  if (!chosen) return
  bait.visitor = {
    f: chosen,
    until: t + 19,
    stop: rand(13, 24),
    linger: rand(1.1, 2.6),
    close: null,
    willTaste: Math.random() < 0.23,
  }
}
function leaveBait(t) {
  const v = bait.visitor
  if (!v) return
  bait.visitor = null
  bait.nextLook = t + rand(28, 52)
  const f = v.f
  if (t < f.fleeUntil) return
  f.targetDepth = rand(0.5, 0.86)
  f.diveAt = t + rand(3, 7)
  // A quiet look ends with a glide. A touch or disturbance gets a tail flick.
  if (v.close !== null && !v.willTaste && rig.mode === 'water') return
  f.escape =
    Math.atan2((500 - f.y) / foreshortening, 730 - f.x) + rand(-0.85, 0.85)
  f.fleeUntil = t + 0.48
}
function inspectBait(t, dt, sound) {
  const v = bait.visitor
  if (rig.mode !== 'water' || rig.time - rig.lastPull < 6) {
    if (v) leaveBait(t)
    return
  }
  if (!v && (t < bait.nextLook || Math.random() >= 1 - exp(-dt / 105))) return
  const bob = bobAt(t),
    point = wormPoint(bob)
  if (!v) {
    considerBait(t, point)
    return
  }
  const f = v.f
  if (t > v.until || t < f.fleeUntil || Math.abs(rig.tug) > 0.77)
    return leaveBait(t)
  const dx = point.x - f.x,
    dy = (point.y - f.y - 12 * f.depth) / foreshortening
  const nose = fishSize(f) * 0.49
  const gap = Math.hypot(dx, dy) - nose
  const distance = Math.hypot(
    dx - nose * cos(f.heading),
    dy - nose * sin(f.heading),
  )
  if (v.close === null && distance < v.stop + 5) v.close = t
  const decide = v.close !== null && t > v.close + v.linger
  if (decide && !v.willTaste) return leaveBait(t)
  if (decide && distance < 3.2 && f.depth < 0.32) {
    bait.biteAt = t
    bait.side = cos(f.heading) > 0 ? -1 : 1
    bait.spin += bait.side * 3.4
    addDrop(bob.x, bob.y, t, 0.32)
    sound.nibble?.(bob.x)
    return leaveBait(t)
  }
  // Brake a nose-length away, then either turn aside or ease in to taste.
  const stop = decide ? 0 : v.stop
  v.heading = Math.atan2(dy, dx)
  v.speed = Math.min(
    f.kind.speed * 1.25,
    Math.max(0.5, (gap - stop) * (decide ? 2.6 : 1.55)),
  )
  f.targetDepth = 0.19
  f.diveAt = t + 2
}

// Steer in pool space. The short axis is foreshortened only when projecting
// positions and bodies. Depth runs from 0 at the surface to 1 in the dark.
const foreshortening = 0.46
const fishTop = 240
const underwater = document.createElement('canvas')
underwater.width = 1400
underwater.height = 520
const ink = underwater.getContext('2d')
ink.translate(0, -fishTop)
ink.lineJoin = ink.lineCap = 'round'

const silver = {
  length: 26,
  speed: 39,
  girth: 0.095,
  fin: '#97e1ce',
  side: '#c1e5c5',
}
const copper = {
  length: 48,
  speed: 28,
  girth: 0.14,
  fin: '#ed7f42',
  side: '#f8be6a',
}
const striped = {
  length: 76,
  speed: 21,
  girth: 0.16,
  fin: '#368889',
  side: '#76b5a1',
}
const fish = []
function school(kind, count, x, y, heading, depth) {
  const group = { target: null, home: kind === striped ? x : 730 }
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / 2)
    fish.push({
      kind,
      group,
      x: x - row * 32 * cos(heading) + (i % 2) * 13 + rand(-8, 8),
      y: y + ((i % 2) - 0.5) * 20 + row * 4 + rand(-6, 6),
      heading: heading + rand(-0.24, 0.24),
      turn: 0,
      length: kind.length * rand(0.84, 1.16),
      speed: kind.speed * rand(0.65, 1.1),
      tempo: rand(0.82, 1.18),
      phase: rand(0, tau),
      depth: clamp(depth + rand(-0.08, 0.08)),
      targetDepth: depth,
      diveAt: rand(2, 9),
      effort: 0.5,
      strokeUntil: rand(0.25, 1.1),
      restUntil: rand(1.2, 2.5),
      fleeUntil: 0,
      tail: [],
      trailAt: 0,
    })
  }
}
school(silver, 8, 520, 476, 0.32, 0.28)
school(copper, 4, 846, 553, PI - 0.4, 0.38)
school(striped, 1, 421, 594, -0.55, 0.18)
school(striped, 1, 1030, 448, PI + 0.19, 0.5)
school(striped, 1, 757, 412, 0.52, 0.86)

let fishTime = 0,
  breach = null,
  nextJump = rand(28, 68),
  nextRise = rand(8, 21)
let giant = null
function scatter(x, y, t, source = null) {
  for (const f of fish) {
    if (f === source || f === breach?.f) continue
    const dx = f.x - x,
      dy = (f.y - y) / foreshortening
    const distance = Math.hypot(dx, dy)
    if (distance > 146) continue
    f.escape = Math.atan2(dy, dx) + rand(-0.42, 0.42)
    f.fleeUntil = t + rand(0.7, 1.35) * (1 - distance / 235)
    f.targetDepth = rand(0.72, 1)
    f.diveAt = t + rand(2.2, 4.6)
    f.rise = null
  }
}

function course(f, t) {
  let goal = f.group.target
  if (
    !goal ||
    t > goal.until ||
    Math.hypot(goal.x - f.x, (goal.y - f.y) / foreshortening) < 65
  ) {
    const a = rand(0, tau),
      r = rand(0.62, 1.03)
    goal = f.group.target = {
      x: f.group.home + (f.kind === striped ? 220 : 478) * r * cos(a),
      y: 503 + 141 * r * sin(a),
      until: t + rand(12, 26),
    }
  }
  const angle =
    Math.atan2((goal.y - f.y) / foreshortening, goal.x - f.x) +
    0.27 * sin(0.76 * t + f.tempo * 17)
  let x = cos(angle),
    y = sin(angle)
  for (const other of fish) {
    if (other === f || (other === breach?.f && breach.airborne)) continue
    const dx = other.x - f.x,
      dy = (other.y - f.y) / foreshortening
    const d = Math.max(0.1, Math.hypot(dx, dy))
    const spacing = (f.length + other.length) * 0.57
    let weight = -3.4 * clamp(1 - d / spacing)
    if (other.group === f.group) {
      weight += 0.22 * clamp((d - 1.4 * spacing) / 115)
      if (d < 96) {
        x += 0.105 * cos(other.heading)
        y += 0.105 * sin(other.heading)
      }
    }
    x += (weight * dx) / d
    y += (weight * dy) / d
  }
  if (t < f.fleeUntil) {
    x = cos(f.escape)
    y = sin(f.escape)
  }
  // Begin turning well before reaching the reeds, even on a burst of speed.
  const nx = (f.x - 730) / 510,
    ny = (f.y - 503) / 153
  const bank = 4 * smooth((Math.hypot(nx, ny) - 0.78) / 0.21)
  return Math.atan2(y - bank * ny, x - bank * nx)
}

function swim(f, t, dt) {
  const jumping = breach?.f === f && !breach.landed
  const fleeing = f.fleeUntil > t
  if (t > f.restUntil) {
    f.strokeUntil = t + rand(0.47, 1.2)
    f.restUntil = f.strokeUntil + rand(0.55, 2.6)
  }
  if (t > f.diveAt) {
    f.targetDepth = rand(0.04, 1)
    f.diveAt = t + rand(4, 13)
  }
  const inspection = bait.visitor?.f === f ? bait.visitor : null
  const aim = inspection?.heading ?? (jumping ? breach.heading : course(f, t))
  const diff = Math.atan2(sin(aim - f.heading), cos(aim - f.heading))
  const turnRate = fleeing ? 5 : jumping ? 3 : 1.1 + 22 / f.length
  const turn = Math.sign(diff) * Math.min(turnRate, Math.abs(diff) * 3.6)
  f.turn += (turn - f.turn) * (1 - exp(-dt * 6))
  f.heading += dt * f.turn
  const push = inspection
    ? inspection.speed > 10
    : jumping || fleeing || t < f.strokeUntil
  f.effort += ((push ? 1 : 0.1) - f.effort) * (1 - exp(-dt * 5))
  const cruise = f.kind.speed * f.tempo
  const speed =
    inspection?.speed ??
    (jumping ? 108 : fleeing ? cruise * 3.4 : cruise * (0.39 + 0.98 * f.effort))
  f.speed +=
    (speed - f.speed) *
    (1 - exp(-dt * (jumping || fleeing || inspection ? 5 : 1.6)))
  f.phase += dt * (2.2 + f.effort * (4 + 133 / f.length) + f.speed * 0.046)
  f.x += dt * f.speed * cos(f.heading)
  f.y += dt * f.speed * sin(f.heading) * foreshortening
  const rising = jumping || f.rise
  const diving = breach?.f === f && breach.landed && t - breach.landing < 0.95
  let rate = 0.48
  if (rising) rate = 1.8
  if (fleeing || diving) rate = 2.1
  if (jumping) rate = 5
  f.depth += ((rising ? 0 : f.targetDepth) - f.depth) * (1 - exp(-dt * rate))

  // A brief dimple follows the snout. The fish then rolls away from the light.
  if (f.rise && t >= f.rise) {
    addDrop(
      f.x + 0.37 * f.length * cos(f.heading),
      f.y + 0.37 * f.length * sin(f.heading) * foreshortening,
      t,
      0.38,
    )
    f.targetDepth = rand(0.46, 0.85)
    f.diveAt = t + rand(4, 9)
    f.rise = null
  }
  if (t >= f.trailAt && f.depth < 0.18 && f.speed > 14) {
    f.tail.push({
      x: f.x,
      y: f.y,
      angle: f.heading,
      t,
      strength: clamp(1 - f.depth / 0.18) * clamp(f.speed / 33),
    })
    f.trailAt = t + 0.065
  }
}

let lastFlyby = -Infinity
function approach(t, focus) {
  // Reserve room for both the underwater run-up and the arc. Prefer a fish
  // already headed across the visible part of the pool.
  const above = altitude() > 0.5
  const left = above ? (ridgeLeft() - projection[2]) / projection[0] : viewLeft
  const width = above ? visibleWidth / projection[0] : visibleWidth
  const options = []
  for (const f of fish) {
    if (
      f === bait.visitor?.f ||
      (!focus && f.kind === silver) ||
      f.fleeUntil > t ||
      f.rise
    )
      continue
    const dir = cos(f.heading) > 0 ? 1 : -1
    const heading = (dir > 0 ? 0 : PI) + dir * 0.32 * sin(f.heading)
    const end = f.x + dir * 145
    if (
      Math.min(f.x, end) < (focus ? 274 : Math.max(left + 24, 274)) ||
      Math.max(f.x, end) > (focus ? 1170 : Math.min(left + width - 24, 1170)) ||
      Math.abs(f.y - 500) > 105
    )
      continue
    const dist = focus ? Math.hypot(f.x + 65 * dir - focus.x, f.y - focus.y) : 0
    if (dist > 135) continue
    options.push({
      f,
      heading,
      score:
        Math.abs(cos(f.heading)) - 0.48 * f.depth + rand(0, 0.65) - dist / 82,
    })
  }
  if (!options.length) {
    if (!focus) nextJump = t + rand(3, 7)
    return
  }
  const { f, heading } = options.sort((a, b) => b.score - a.score)[0]
  breach = {
    f,
    heading,
    launch: t + 0.86,
    duration: rand(0.57, 0.74),
    height: rand(29, 52),
    landed: false,
    airborne: false,
  }
  nextJump = t + rand(52, 122)
}

function leap(t, sound) {
  const b = breach,
    f = b.f
  if (!b.airborne) {
    b.airborne = true
    b.x = f.x
    b.y = f.y
    b.vx = cos(f.heading) * f.speed
    b.vy = sin(f.heading) * f.speed * foreshortening
    b.size = Math.min(1.14, 0.42 + f.length / 110)
    addDrop(f.x, f.y, b.launch, 0.61)
    sound.splash(f.x, 0.39 * b.size)
    f.depth = 0
  }
  const age = Math.min(t - b.launch, b.duration)
  f.x = b.x + b.vx * age
  f.y = b.y + b.vy * age
  if (age < b.duration) return
  b.airborne = false
  b.landed = true
  b.landing = b.launch + b.duration
  b.endX = f.x
  b.endY = f.y
  addDrop(f.x, f.y, b.landing, 1)
  sound.splash(f.x, b.size)
  scatter(f.x, f.y, t, f)
  f.targetDepth = 0.96
  f.diveAt = t + rand(3.4, 6)
  f.phase += 9
  f.turn = 0
}

function advanceFish(t, sound) {
  const dt = t - fishTime
  if (dt <= 0) return
  fishTime = t
  while (drops.length && t - drops[0].start > 3.4) drops.shift()
  if (breach?.landed && t - breach.landing > 3.5) breach = null
  advanceLeader(t, dt)
  inspectBait(t, dt, sound)
  if (t >= nextJump && !breach) approach(t)
  if (t > nextRise) {
    const candidates = fish.filter(
      (f) =>
        f !== bait.visitor?.f &&
        f !== breach?.f &&
        f.depth < 0.55 &&
        t > f.fleeUntil,
    )
    if (candidates.length)
      candidates[Math.floor(Math.random() * candidates.length)].rise = t + 1.7
    nextRise = t + rand(17, 48)
  }
  for (const f of fish) {
    while (f.tail.length && t - f.tail[0].t > 0.98) f.tail.shift()
    if (f === breach?.f && !breach.landed && t >= breach.launch) leap(t, sound)
    else swim(f, t, dt)
  }
  // One deep resident. A time-scaled probability leaves even long visits
  // without a guaranteed sighting. Only the shallow portion is rendered.
  if (!giant && Math.random() < 1 - exp(-dt / 1050)) {
    giant = {
      start: t,
      dir: Math.random() < 0.5 ? 1 : -1,
      y: rand(440, 530),
      span: rand(15, 22),
    }
  }
  if (giant && t - giant.start > giant.span) giant = null
}

// Draw from the snout toward the fork. Each station along the spine lags
// the one before it. Turns bend the tail outside the curve of the head.
function drawBody(ctx, f, phase, light, shadow = false) {
  const h = f.kind.girth,
    bend = Math.max(-0.22, Math.min(0.22, -f.turn * 0.082))
  const stroke = 0.06 + 0.14 * f.effort
  const spine = (s) => s * s * (stroke * sin(phase - 4.7 * s) + bend)
  const a = spine(0.31),
    b = spine(0.59),
    c = spine(0.77),
    d = spine(1)
  const paint = (path, color) => {
    ctx.fillStyle = color
    ctx.fill(path)
  }
  const body = new Path2D()
  body.moveTo(0.49, 0)
  body.bezierCurveTo(0.47, -h * 0.71, 0.29, a - h, 0.14, a - h)
  body.bezierCurveTo(-0.06, b - h, -0.16, c - 0.04, -0.28, c - 0.031)
  body.quadraticCurveTo(-0.39, c - 0.014, -0.55, d - 0.165)
  body.quadraticCurveTo(-0.55, d - 0.074, -0.473, d)
  body.quadraticCurveTo(-0.51, d + 0.092, -0.57, d + 0.144)
  body.quadraticCurveTo(-0.42, d + 0.045, -0.28, c + 0.026)
  body.bezierCurveTo(-0.14, c + 0.055, 0.02, a + h * 1.22, 0.18, a + h)
  body.quadraticCurveTo(0.45, h * 0.82, 0.49, 0)
  body.closePath()
  const fins = new Path2D()
  fins.moveTo(0.18, a - h * 0.55)
  fins.quadraticCurveTo(0.013, a - h * 1.81, -0.102, b - h * 1.56)
  fins.lineTo(-0.064, b - 0.045)
  fins.moveTo(0.05, a + 0.059)
  fins.lineTo(0.013, b + h * (1.66 + 0.19 * sin(phase)))
  fins.quadraticCurveTo(0.17, a + h * 1.43, 0.22, a + 0.044)
  if (shadow) {
    body.addPath(fins)
    paint(body, '#003346')
    return
  }
  paint(fins, '#074053')
  paint(body, '#063849')
  if (light < 0.018) return
  ctx.save()
  ctx.globalAlpha *= light
  paint(fins, f.kind.fin)
  ctx.clip(body)
  const flank = new Path2D()
  flank.moveTo(0.46, 0.006)
  flank.quadraticCurveTo(0.29, a + h * 1.87, -0.25, c + 0.015)
  flank.quadraticCurveTo(0.12, a + 0.034, 0.46, 0.006)
  paint(flank, f.kind.side)
  if (f.kind === striped) {
    for (let i = 0; i < 3; i++) {
      const x = 0.12 - i * 0.094,
        y = spine(0.37 + 0.094 * i)
      const band = new Path2D()
      band.moveTo(x, y - h * 0.63)
      band.lineTo(x - 0.051, y - h * 0.7)
      band.lineTo(x + 0.008, y + 0.054)
      paint(band, '#428481')
    }
  }
  const glint = new Path2D()
  glint.moveTo(0.42, -0.023)
  glint.quadraticCurveTo(0.29, a - h * 1.17, 0.01, a - h * 0.71)
  glint.quadraticCurveTo(0.23, a - h * 0.78, 0.42, -0.023)
  paint(glint, '#ffeab0')
  if (f.kind !== silver) {
    ctx.beginPath()
    ctx.moveTo(0.29, -0.052)
    ctx.quadraticCurveTo(0.205, 0.008, 0.277, 0.084)
    ctx.strokeStyle = '#123749'
    ctx.lineWidth = 0.014
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0.23, 0.024)
    ctx.quadraticCurveTo(0.189, 0.096, 0.079, 0.09)
    ctx.lineTo(0.163, 0.027)
    ctx.fillStyle = f.kind.fin
    ctx.fill()
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(0.366, -0.012, 0.026, 0, tau)
    ctx.fillStyle = '#ffca76'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(0.372, -0.013, 0.016, 0, tau)
    ctx.fillStyle = '#112337'
    ctx.fill()
  }
  ctx.restore()
}
function submerged(f, x, y, length, opacity, light, shadow = false) {
  ink.save()
  ink.globalAlpha = clamp(opacity)
  ink.translate(x, y)
  ink.scale(length, length * foreshortening)
  ink.rotate(f.heading)
  drawBody(ink, f, f.phase, light, shadow)
  ink.restore()
}

function fishSize(f) {
  return f.length * (1 + (f.y - 510) * 0.0012) * (1 - 0.12 * f.depth)
}
function paintFish(t, wave) {
  ink.clearRect(0, fishTop, underwater.width, underwater.height)
  if (giant) {
    const { dir, start, span, y } = giant
    const u = clamp((t - start) / span)
    ink.save()
    ink.filter = 'blur(3px)'
    submerged(
      {
        kind: striped,
        phase: 1.64 * t,
        turn: 0.5 * sin(t * 0.74),
        effort: 0.32,
        heading: (dir < 0 ? PI : 0) + 0.16 * cos(u * PI),
      },
      763 + dir * (u - 0.5) * 650,
      y + dir * 18 * sin(u * PI),
      295,
      0.25 * sin(PI * u) ** 3.4,
      0,
      true,
    )
    ink.restore()
  }
  for (const f of [...fish].sort((a, b) => b.depth - a.depth)) {
    if (f === breach?.f && breach.airborne) continue
    const clear = smooth((0.9 - f.depth) / 0.86)
    if (clear < 0.005) continue
    const size = fishSize(f)
    const y = f.y + f.depth * 12
    const shallow = smooth((y - 465) / 147)
    const gap = 7 + 10 * (1 - f.depth)
    const entry =
      breach?.f === f && breach.landed ? smooth((t - breach.landing) / 0.19) : 1
    const visibility =
      clear * (1 - 0.22 * wave) * entry * (1 + 0.36 * altitude())
    const flash = 0.6 + 0.4 * Math.abs(sin(f.heading + f.turn * 0.34))
    if (shallow > 0.08)
      submerged(
        f,
        f.x + gap * 0.62,
        y + gap,
        size * 0.98,
        0.137 * shallow * visibility,
        0,
        true,
      )
    submerged(
      f,
      f.x,
      y,
      size,
      visibility * (f.kind === silver ? 0.69 : 0.59),
      flash * clear,
      false,
    )
  }
  const bob = bobAt(t)
  if (!bob.air) drawBait(ink, t, bob)
}

function wake(f, t) {
  if (f.tail.length < 2) return
  for (const side of [-1, 1]) {
    for (let i = 1; i < f.tail.length; i++) {
      const a = f.tail[i - 1],
        b = f.tail[i]
      if (b.t - a.t > 0.13) continue
      const age = t - a.t
      const width = age * 20 + f.length * 0.075
      const nextWidth = width - (b.t - a.t) * 20
      const opacity = a.strength * (1 - age) ** 1.4
      art.globalAlpha = opacity * 0.54
      line(
        a.x - side * width * sin(a.angle),
        a.y + side * width * cos(a.angle) * foreshortening,
        b.x - side * nextWidth * sin(b.angle),
        b.y + side * nextWidth * cos(b.angle) * foreshortening,
        side < 0 ? '#ffefbb' : '#bbf3e5',
        1.28,
      )
    }
  }
  art.globalAlpha = 1
}

// Smaller beads fan out of the high splash. Each traces its own arc
// and stamps a short ring when it comes back to the surface.
function spray(x, y, age, size, offset) {
  if (age < 0 || age > 1.42) return
  for (let i = 0; i < 18 * size; i++) {
    const [a, b, c] = particles[i + offset]
    const duration = (0.28 + 0.45 * c) * Math.sqrt(size)
    const u = age / duration
    const dx = (a - 0.5) * 77 * size,
      dy = (b - 0.5) * 16 * size
    if (u < 1) {
      const height = duration * duration * 63
      oval(
        x + dx * u,
        y + dy * u - height * 4 * u * (1 - u),
        (0.8 + 0.95 * b) * size,
        (1.1 + 1.85 * b) * size,
        '#fff5d7e0',
        Math.atan2(dx, 4 * height * (1 - 2 * u)),
      )
    } else if (i % 4 === 0)
      rings(x + dx, y + dy, age - duration, 13, 0.62, 0.46)
  }
  if (age < 0.32) {
    const spread = age * 63 * size
    art.globalAlpha = 1 - age / 0.32
    oval(x, y, spread + 3, 2.6 * size, '#fff4ca')
    oval(x, y + 1, spread * 0.77, 1.8 * size, '#4dbacc')
    art.globalAlpha = 1
  }
}
function surfaceLife(t) {
  for (const { x, y, start, strength } of drops)
    rings(x, y, t - start, 36, 3.4, strength, 0.25)
  for (const f of fish) wake(f, t)
  if (!breach || t < breach.launch) return
  const {
    x,
    y,
    launch,
    landing,
    duration,
    height,
    size,
    f,
    vx,
    vy,
    endX,
    endY,
  } = breach
  spray(x, y, t - launch, 0.59 * size, 25)
  if (breach.airborne) {
    const u = clamp((t - launch) / duration),
      z = height * 4 * u * (1 - u)
    // Keep the belly facing down on both leftward and rightward jumps.
    const angle = Math.atan2(
      vy + (4 * height * (2 * u - 1)) / duration,
      Math.abs(vx),
    )
    const length = f.length * (1 + (f.y - 510) * 0.0012)
    oval(f.x, f.y, length * 0.4, 3.1, '#06445875')
    oval(f.x, f.y + 1, length * 0.26, 1.2, '#9ddace64')
    art.save()
    art.beginPath()
    art.rect(f.x - length, f.y - 180, length * 2, 181)
    art.clip()
    art.translate(f.x, f.y - z)
    art.scale(Math.sign(vx), 1)
    art.rotate(angle)
    art.scale(length, length * 0.83)
    drawBody(art, f, f.phase + u * 9, 1)
    art.restore()
  } else {
    const age = t - landing
    spray(endX, endY, age, size, 0)
    if (age < 1.8) {
      for (let i = 0; i < 10; i++) {
        const [a, b, c] = particles[i + 50]
        const u = age / (0.67 + c)
        if (u >= 1) continue
        art.globalAlpha = 0.61 * sin(u * PI)
        oval(
          endX + (a - 0.5) * 26 + u * vx * 0.15,
          endY + (b - 0.5) * 8 + sin(PI * u) * 6,
          1.8 - u,
          1.3 - u,
          '#a9f4ef',
        )
      }
      art.globalAlpha = 1
    }
  }
}

// Sample once per simulation step. Painting a second camera, resizing and
// returning to the bank must never add time to a dragonfly's arrival odds.
let detail = null,
  quietUntil = 0
function advanceAmbience(t, dt) {
  if (dt <= 0) return
  if (visit && t >= visit.leave + 2.4) visit = null
  if (!visit && !away() && !tackleBusy() && Math.random() < 1 - exp(-dt / 510))
    visit = { start: t, leave: t + rand(7, 18) }

  if (detail) {
    if (t >= detail.end || (detail.kind !== 'leaf' && !light[2])) {
      detail = null
      quietUntil = t + rand(30, 75)
    } else if (detail.kind === 'leaf') {
      driftLeaf(detail, t, dt)
    }
    return
  }
  if (visit || trip.moving || t < quietUntil) return
  const wind = breeze(t)
  if (Math.abs(wind) > 0.14 && Math.random() < 1 - exp(-dt / 150)) {
    detail = looseLeaf(t, wind)
  } else if (light[2] > 0.68) {
    if (Math.random() < 1 - exp(-dt / 285)) detail = fireflies(t)
    else if (!away() && viewTop < 60 && Math.random() < 1 - exp(-dt / 960))
      detail = shootingStar(t)
  }
}
function drawAmbience(t, high) {
  if (!detail) return
  art.save()
  if (detail.kind === 'leaf') drawLeaf(detail, t, high)
  else if (detail.kind === 'flies') drawFireflies(detail, t, high)
  else if (!high) drawStar(detail, t)
  art.restore()
}

function looseLeaf(t, wind) {
  const rightward = wind > 0
  const land = t + rand(4.1, 6.2)
  return {
    kind: 'leaf',
    start: t,
    land,
    end: land + rand(12, 21),
    x: rightward ? rand(368, 439) : rand(1275, 1320),
    y: rightward ? rand(415, 476) : rand(466, 514),
    vx: wind * 124,
    direction: Math.sign(wind),
    phase: rand(0, tau),
    contact: null,
  }
}
function driftLeaf(a, t, dt) {
  const wet = t >= a.land
  if (wet && !a.contact) {
    a.contact = { x: a.x, y: a.y }
    a.vx *= 0.13
  }
  const speed = wet ? 9 * surfaceWind(t, a.x) : 122 * breeze(t, a.x / W)
  a.vx += (speed - a.vx) * (1 - exp(-dt * (wet ? 2.7 : 0.9)))
  a.x += a.vx * dt
}
const leaflet = new Path2D(
  'M-12 1 Q-6 -5 2 -3 L0 -2 L6 -2 Q11 -1 15 3 Q9 1 4 2 L1 1 L2 2 Q-6 4 -12 1Z',
)
function drawLeaf(a, t, high) {
  const age = t - a.start,
    wet = t - a.land,
    air = 1 - clamp(age / (a.land - a.start))
  const phase = a.phase + age * 3.35
  const flutter = smooth(air * 4)
  const sweep = sin(phase) * flutter
  const p = high ? acrossPool(a.x, a.y) : a
  // The two cameras share the landing point. From above, the fall
  // projects onto a much shorter path from the edge of the canopy.
  const height = (high ? 148 : a.y - (a.direction > 0 ? 128 : 263)) * air
  const x = p.x + 19 * sweep + 2 * sin(age) * (1 - flutter)
  const y = p.y - height - 8 * sin(phase * 2) * flutter + sin(age * 2)
  if (a.contact) {
    const c = high ? acrossPool(a.contact.x, a.contact.y) : a.contact
    rings(c.x, c.y, wet, 14, 2.3, 0.33, high ? 0.42 : 0.21)
  }
  art.globalAlpha =
    smooth(age / 0.55) *
    smooth((a.end - t) / 4.6) *
    (0.91 - 0.14 * light[1] - 0.6 * light[2] - 0.22 * smooth(wet / 3))
  if (air < 0.12) {
    art.save()
    art.globalAlpha *= smooth(1 - air / 0.12)
    oval(x, p.y + 3, 10, 1.6, '#06385066', 0.06)
    art.restore()
  }
  art.translate(x, y)
  art.rotate(0.17 * sin(age * 0.72) + 0.8 * sweep)
  art.scale(a.direction * 0.89, 0.65 + flutter * 0.48 * cos(phase))
  fill(leaflet, '#c58039')
  stroke(leaflet, '#73432c', 0.95)
  stroke(new Path2D('M-15 2 Q-4 -2 10 1'), '#ffce76', 1.13)
}

// Matching clumps of reeds in the two paintings. Individual insects give
// two or three soft signals as they meander, then fall dark independently.
const reedBeds = [
  [
    [436, 305],
    [458, 202],
  ],
  [
    [573, 286],
    [590, 142],
  ],
  [
    [975, 278],
    [978, 92],
  ],
  [
    [1520, 306],
    [1506, 240],
  ],
]
function fireflies(t) {
  const beds = reedBeds.filter(([bank, ridge]) => {
    const x = away() ? ridge[0] - ridgeLeft() : bank[0] - viewLeft
    return x > 38 && x < visibleWidth - 38
  })
  const bed = beds[Math.floor(Math.random() * beds.length)] || reedBeds[2]
  const insects = Array.from({ length: Math.floor(rand(2, 5)) }, (_, i) => {
    const pulses = []
    let at = i * rand(0.85, 1.9)
    while (at < 12) {
      pulses.push({ at, span: rand(1.3, 2.45) })
      at += rand(4.2, 7.6)
    }
    return {
      x: rand(-40, 40),
      y: rand(6, 32),
      phase: rand(0, tau),
      pulses,
    }
  })
  return { kind: 'flies', bed, insects, start: t, end: t + 14.5 }
}
function drawFireflies(a, t, high) {
  const [cx, cy] = a.bed[Number(high)]
  const age = t - a.start
  for (const f of a.insects) {
    for (const { at, span } of f.pulses) {
      const u = (age - at) / span
      if (u <= 0 || u >= 1) continue
      const x = cx + f.x + 9 * sin(f.phase + age * 0.76) + 3 * cos(age * 1.8)
      const y = cy - f.y + 7 * cos(f.phase + age * 0.9) + 2 * sin(age * 2.4)
      const glow = light[2] * smooth(u / 0.32) * smooth((1 - u) / 0.68)
      art.globalAlpha = glow * 0.84
      halo(x, y, 10, 10, '#ff9b266e')
      oval(x, y, 1.53, 1.37, '#ffe6a1')
      art.globalAlpha = glow * 0.27
      oval(x + 1.3 * sin(t * 4), cy + 5, 3.4, 0.76, '#ffbf60')
    }
  }
}

function shootingStar(t) {
  // Two openings between the mesa, moon and palms. On the right keep
  // the low end of the trail to the left of the survey balloon.
  const right = viewLeft > 670 || Math.random() < 0.38
  const dir = right || Math.random() < 0.5 ? -1 : 1
  return {
    kind: 'star',
    start: t,
    end: t + rand(0.76, 1.13),
    x: (right ? 1009 : 787) + rand(-7, 7),
    y: viewTop + rand(9, 21),
    dx: dir * rand(92, 112),
    dy: rand(31, 46),
  }
}
function drawStar(a, t) {
  const u = clamp((t - a.start) / (a.end - a.start))
  const x = a.x + a.dx * (u - 0.5),
    y = a.y + a.dy * u
  const tail = Math.min(u, 0.45) * (1 - smooth((u - 0.63) / 0.37))
  const tx = x - tail * a.dx,
    ty = y - tail * a.dy
  art.globalAlpha = light[2] * 0.82 * smooth(u / 0.22) * smooth((1 - u) / 0.48)
  const streak = art.createLinearGradient(tx, ty, x, y)
  streak.addColorStop(0, '#a7dfff00')
  streak.addColorStop(1, '#ffecc6')
  line(tx, ty, x, y, streak, 1.28)
  halo(x, y, 5, 5, '#cae8ff70')
  oval(x, y, 1.25, 1.18, '#fff7d7')
}

const W = 1672,
  H = 941,
  tau = 2 * Math.PI
const { sin, cos, exp, PI } = Math
const clamp = (n) => Math.min(1, Math.max(0, n))
const rand = (min, max) => min + Math.random() * (max - min)
const byId = (id) => document.getElementById(id)
const actor = byId('cel'),
  aerostat = byId('aerostat'),
  plate = byId('bank'),
  surface = byId('life')
let art = surface.getContext('2d')
const still = matchMedia('(prefers-reduced-motion: reduce)')
function stroke(path, color, w = 1) {
  art.lineWidth = w
  art.strokeStyle = color
  art.stroke(path)
}
function fill(path, color) {
  art.fillStyle = color
  art.fill(path)
}
function oval(x, y, w, h, color, rotation = 0) {
  art.beginPath()
  art.ellipse(x, y, w, h, rotation, 0, tau)
  art.fillStyle = color
  art.fill()
}
function line(x1, y1, x2, y2, color, width = 1) {
  art.beginPath()
  art.moveTo(x1, y1)
  art.lineTo(x2, y2)
  art.strokeStyle = color
  art.lineWidth = width
  art.stroke()
}
function piece(path, rect, x = 0, y = 0, r = 0) {
  art.save()
  art.translate(x, y)
  art.rotate(r)
  art.translate(-x, -y)
  art.clip(path)
  const [sx, sy, w, h] = rect
  if (path === balloon) art.drawImage(aerostat, ...rect)
  else art.drawImage(actor, sx - 1298, sy - 700, w, h, ...rect)
  art.restore()
}
const balloon = new Path2D(
  'M1014 118Q1009 100 1034 98Q1059 99 1051 119L1036 142L1038 150L1029 150L1030 142Z',
)
function sky(t, g) {
  const drift = sin(0.17 * t) * 7 + g * 6
  const rise = 2.6 * sin(0.52 * t) + 1.4 * cos(t * 0.27)
  art.save()
  art.translate(drift, rise)
  const cord = new Path2D()
  cord.moveTo(1034, 149)
  cord.quadraticCurveTo(1021 + g * 12, 176, 962 - drift, 197 - rise)
  cord.moveTo(1034, 149)
  cord.quadraticCurveTo(1037 + g * 5, 171, 1035 - drift, 199 - rise)
  stroke(cord, '#57465588', 0.8)
  piece(balloon, [1008, 94, 52, 62], 1033, 144, 0.039 * sin(t * 0.61))
  art.restore()
}
function equipment(t, g, x, y) {
  const [grip, lower, upper, tip] = rodShape(t, g)
  // A travelling loop pays out after the forward stroke. The leader
  // straightens under tension and settles with a small amount of slack.
  const wire = new Path2D()
  wire.moveTo(...tip)
  const u = rig.mode === 'flight' ? clamp(duration() / rig.flightTime) : 0
  const loop = sin(PI * u)
  const airborne = rig.mode !== 'water' && rig.mode !== 'reel'
  const slack =
    (1 - 0.94 * rig.strain) *
    mix(
      7,
      Math.min(56, Math.hypot(x - tip[0], y - tip[1]) * 0.061),
      airborne ? 0 : smooth((rig.time - rig.landed) / 0.58),
    )
  const drift = (g * 12 + 4) * (1 - rig.strain)
  const bow = loop * (82 + 111 * rig.power)
  const after = rig.time - rig.landed
  const recoil = after < 1.1 ? 52 * exp(-4.2 * after) * sin(15 * after) : 0
  wire.bezierCurveTo(
    mix(tip[0], x, 0.31) + drift + loop * 38,
    mix(tip[1], y, 0.31) + slack - bow * (1.3 - u) - recoil,
    mix(tip[0], x, 0.71) + drift - loop * 35,
    mix(tip[1], y, 0.71) + slack + bow * (0.6 - u * 1.7) + recoil,
    x,
    y,
  )
  stroke(wire, '#16364577', 2.2 / personScale)
  stroke(wire, '#fff1bfdb', 0.94 / personScale)
  const rod = new Path2D()
  rod.moveTo(...grip)
  rod.bezierCurveTo(...lower, ...upper, ...tip)
  stroke(rod, '#432837', 5)
  stroke(rod, '#b36a33', 3)
  art.save()
  art.translate(0, -1)
  stroke(rod, '#ffe396', 1.45)
  art.restore()
  for (let i = 1; i < 14; i++) {
    const u = i / 14,
      v = 1 - u
    const point = (j) =>
      grip[j] * v ** 3 +
      3 * lower[j] * v * v * u +
      3 * upper[j] * v * u * u +
      tip[j] * u ** 3
    const x = point(0),
      y = point(1)
    line(x - 2, y + 2, x + 1, y - 2, '#412434', 3)
    line(x - 1, y + 3, x + 2, y - 1, '#ffc063', 1)
  }
  art.save()
  art.translate(...grip)
  art.rotate(rodAngle())
  art.translate(-1097, -551)
  line(1097, 551, 1061, 491, '#512f30', 9)
  line(1097, 551, 1061, 491, '#bf7541', 6)
  for (let j = 0; j < 5; j++)
    line(1061 + j * 3, 498 + j * 5, 1068 + j * 3, 493 + j * 5, '#ffda87', 1.6)
  line(1079, 520, 1068, 527, '#492934', 4)
  oval(1065, 530, 10, 12, '#34293a', -0.42)
  oval(1065, 529, 8.5, 10, '#efb851', -0.42)
  oval(1064, 530, 6, 7, '#71402c')
  oval(1063, 529, 3.5, 4, '#c18244')
  art.translate(1063, 529)
  art.rotate(rig.crank)
  art.translate(-1063, -529)
  line(1063, 529, 1055, 534, '#ffdc8d', 2)
  oval(1054, 534, 2, 2.5, '#34293a')
  art.restore()
}

function rings(x, y, age, speed, max, alpha, h = 0.204) {
  if (age <= 0 || age >= max) return
  const radius = speed * age ** 0.79
  const k = sin(PI * (age / max) ** 0.67) * alpha
  art.save()
  art.translate(x, y)
  for (let i = 0; i < 3; i++) {
    const r = radius - i * (3 + age * 2.7)
    if (r < 1) break
    art.globalAlpha = k * (1 - i * 0.26)
    art.lineWidth = 1.4 - i * 0.25
    art.beginPath()
    art.ellipse(0, 1, r, r * h, 0, 0, tau)
    art.strokeStyle = '#06435991'
    art.stroke()
    art.beginPath()
    art.ellipse(0, 0, r, r * h, 0, 0.12, 3.1)
    art.moveTo(r * cos(3.34), r * h * sin(3.34))
    art.ellipse(0, 0, r, r * h, 0, 3.34, 6.23)
    art.strokeStyle = i === 1 ? '#85dcdc' : '#fff1c7'
    art.stroke()
  }
  art.restore()
}
function floatAt(x, y, t, wave, air, tilt) {
  if (air) drawBait(art, t, { x, y, air })
  if (!air) {
    for (let i = 0; i < 2; i++)
      rings(
        x,
        y,
        (t + 2.3 * i) % 4.6,
        14 + wave * 6,
        4.6,
        (0.13 + wave * 0.46) * smooth((rig.time - rig.lastPull) / 1.5),
        0.18,
      )
    if (Math.abs(rig.tug) > 0.1) {
      const pull = rig.tug
      for (const side of [-1, 1]) {
        line(
          x - 4 * Math.sign(pull),
          y + side,
          x - 4 * Math.sign(pull) - 16 * pull,
          y + side * (1 + 3 * Math.abs(pull)),
          '#cffce875',
          1.1,
        )
      }
    }
    oval(x, y + 2, 11, 1.8, '#10384890')
    oval(x, y + 5, 4, 1.2, '#ffa24caa')
  }
  art.save()
  // Keep the waterline above the painted float as it dips.
  const sink = air ? 0 : 8.5 * Math.max(0, dip(t))
  if (sink) {
    art.beginPath()
    art.rect(x - 15, y - 20, 30, 22 - sink)
    art.clip()
  }
  art.translate(x, y)
  art.rotate(tilt + (0.025 + wave * 0.15) * sin(2.26 * t))
  line(0, -4, 0, -12, '#493549', 1.8)
  line(0, -8, 0, -12, '#ffe8a8', 1.4)
  oval(0, -2, 6.5, 5, '#683337')
  oval(0, -3, 6, 4.5, '#fa5729')
  oval(-1, -5, 5, 2.4, '#ffe2a1')
  oval(-3, -5, 1.5, 1.4, '#fff')
  art.restore()
  if (!air) oval(x, y + 1.7 - sink, 9, 0.65, '#eafac7')
}
const blades = Array.from({ length: 75 }, (_, i) => {
  const [x, y, height] = [
    [445, 310, 98],
    [40, 397, 108],
    [978, 280, 50],
    [580, 289, 38],
    [1532, 309, 70],
  ][i % 5]
  return {
    x: x + rand(-37, 37),
    y: y - rand(0, 8),
    h: rand(0.42, 0.89) * height,
    lean: rand(-0.57, 0.55),
    phase: rand(0, 6),
    color: ['#b7ab45', '#6b812c', '#dbb950', '#526437', '#a1a43f'][(i % 7) % 5],
  }
})
function leaves(t) {
  for (const v of blades) {
    let wind = breeze(t, v.x / W),
      x = v.x,
      y = v.y,
      h = v.h
    const dx =
      h *
      (v.lean +
        0.19 * wind +
        (0.004 + Math.abs(wind) * 0.065) * sin(v.phase + 3 * t))
    const p = new Path2D()
    p.moveTo(x - 1, y)
    p.quadraticCurveTo(x - 1, y - h * 0.76, x + dx, y - h)
    p.quadraticCurveTo(x + 2, y - h * 0.74, x + 1.1, y)
    fill(p, v.color)
    stroke(p, '#543a255a', 0.55)
  }
  // Slender fronds in front of the upper canopy, with a flexible tip.
  for (const [x, y, dir, len] of [
    [1290, -28, -1, 179],
    [1470, -54, -1, 398],
    [355, -32, 1, 145],
    [452, -42, 1, 135],
  ]) {
    for (let i = 0; i < 9; i++) {
      const k = i / 9,
        bx = x + dir * k * len * 0.19
      const l = len * (0.78 + 0.18 * sin(i * 8.2) - k * 0.18)
      const wave = breeze(t - 1.06, x / W)
      const f =
        (1.4 + Math.abs(wave) * 16) * sin(1.53 * t + i * 0.37 + x) + 27 * wave
      const tx = bx + dir * l * (0.14 + 0.75 * k) + f,
        ty = y + l * (1 - k * 0.38)
      const p = new Path2D()
      p.moveTo(bx, y)
      p.quadraticCurveTo(tx - dir * f * 0.48, y + l * 0.43, tx, ty)
      p.quadraticCurveTo(tx - 15 - dir * f * 0.48, y + l * 0.46, bx - 16, y)
      fill(p, ['#1c454c', '#1b3948', '#274c49', '#435839'][i % 4])
      stroke(p, '#243149b0', 0.8)
    }
  }
}
const particles = Array.from({ length: 90 }, () => [
  Math.random(),
  Math.random(),
  Math.random(),
])
// A capillary trickle over the dark stone lip, separate from the submerged vent.
let nextSeep = rand(2, 8),
  seep = null
let nextVent = rand(22, 70)
const bubbles = []
// The return passes over the same vent as the occasional quiet releases.
// Two breaths of air separate on the way up and break at different times.
function wakeSpring(t) {
  const x = rand(211, 230)
  sound.upwelling(x)
  for (const delay of [0, 0.14, 0.29, 0.44, 0.79, 1.04, 1.17, 1.39]) {
    const large = delay === 0.29 || delay === 1.04
    const size = large ? rand(5.7, 7) : rand(2.1, 4.3)
    bubbles.push({
      x: x + rand(-14, 14) + 18 * delay,
      y: rand(425, 448),
      size,
      release: t + delay + rand(0, 0.07),
      travel: 1.22 - size * 0.066 + rand(-0.08, 0.08),
      heard: false,
      close: true,
    })
  }
  nextVent = Math.max(nextVent, t + rand(42, 80))
}
function risingBubble(b, u) {
  const r = b.size * (0.38 + 0.62 * u)
  const x = b.x + (sin(9 * u + b.x) * 4 + sin(17 * u) * 1.2) * (1 - u)
  const y = b.y + (1 - u) * (41 + 2 * b.size)
  const spread = 1 + 0.055 * sin(17 * u + b.x)
  art.save()
  art.globalAlpha = smooth(u * 2.2) * 0.93
  for (let j = 0; j < 3; j++) {
    const side = sin(b.x + 3.7 * j)
    const satellite = r * (0.115 + 0.06 * j)
    const bx = x + side * (r + 3 + j * 2),
      by = y + (1 - u) * (8 + j * 6) + 3
    oval(bx, by, satellite, satellite, '#065575a8')
    oval(
      bx,
      by - satellite * 0.32,
      satellite * 0.6,
      satellite * 0.46,
      '#cafae7da',
    )
  }
  art.translate(x, y)
  art.scale(r * spread, (r * (0.92 - 0.14 * smooth((u - 0.9) * 10))) / spread)
  const glint = art.createRadialGradient(-0.2, -0.22, 0.08, 0, 0, 1)
  glint.addColorStop(0, '#99f7ee24')
  glint.addColorStop(0.55, '#36b8bb66')
  glint.addColorStop(0.87, '#015874c4')
  glint.addColorStop(1, '#96e8dcd0')
  oval(0, 0, 1, 1, glint)
  oval(-0.38, -0.55, 0.35, 0.15, '#fff5cb', -0.54)
  oval(0.14, -0.67, 0.09, 0.09, '#ffffeb')
  art.lineWidth = 0.13
  art.beginPath()
  art.arc(0, 0, 0.76, 0.46, 1.85)
  art.strokeStyle = '#baffed'
  art.stroke()
  art.restore()
}
function surfaceBubble(b, age) {
  if (age < 0.34) {
    const u = age / 0.34
    art.save()
    art.globalAlpha = 1 - smooth(u)
    oval(b.x, b.y, b.size * (0.8 + u), b.size * 0.29, '#baf6e8')
    for (let i = 0; i < 3; i++) {
      const x = b.x + (i - 1) * b.size * u * 2.1
      const y = b.y - 4 * u * (1 - u) * b.size * (i === 1 ? 1.82 : 0.85)
      oval(x, y, b.size * 0.15, b.size * 0.23, '#fffbda')
    }
    art.restore()
  }
  rings(b.x, b.y, age, 28 + b.size, 2.6, b.size * 0.082, 0.25)
}

function spring(t, sound) {
  const wet = new Path2D('M283 323 Q284 329 293 331 T312 340')
  stroke(wet, '#38616193', 2)
  if (t >= nextSeep) {
    seep = { start: t, travel: rand(1.4, 3.2), strength: rand(0.25, 0.66) }
    nextSeep = t + rand(5, 21)
  }
  if (seep) {
    const u = (t - seep.start) / seep.travel
    if (u < 1) {
      const x = 283 + 29 * u * u,
        y = 323 + 17 * u
      oval(
        x,
        y,
        1 + 2 * u,
        0.68,
        'rgba(255,247,199,' + seep.strength * sin(PI * u) + ')',
      )
    } else {
      rings(312, 344, t - seep.start - seep.travel, 10, 2.6, 0.24, 0.13)
      if (u > 1 + 2.6 / seep.travel) seep = null
    }
  }
  // One small air pocket, several differently sized bubbles. Pop audio and
  // surface rings share the same timestamp and world position.
  if (t >= nextVent) {
    nextVent = t + rand(48, 147)
    let release = t
    const count = Math.floor(rand(2, 6))
    for (let i = 0; i < count; i++) {
      const size = rand(1.75, 4.2)
      bubbles.push({
        x: rand(207, 239),
        y: rand(432, 443),
        size,
        release,
        travel: 1.64 - size * 0.19,
        heard: false,
      })
      release += rand(0.17, 0.68)
    }
  }
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i],
      age = t - b.release,
      surfaceAge = age - b.travel
    if (age < 0) continue
    if (surfaceAge > 3.1) {
      bubbles.splice(i, 1)
      continue
    }
    if (surfaceAge < 0) {
      if (b.close) {
        risingBubble(b, age / b.travel)
        continue
      }
      const u = age / b.travel,
        r = b.size * (0.45 + 0.55 * u)
      const x = b.x + sin(8 * u + b.size) * 2 * (1 - u),
        y = b.y + (1 - u) * 25
      art.save()
      art.globalAlpha = smooth(u) * 0.86
      oval(x, y, r, r * 0.86, '#00486293')
      oval(x, y - 0.5, r * 0.83, r * 0.6, '#95e7d69a')
      oval(x - r * 0.3, y - r * 0.47, r * 0.43, r * 0.21, '#fff5cc')
      art.restore()
    } else {
      if (!b.heard) {
        b.heard = true
        if (surfaceAge < 0.17) {
          sound.vent(b.x, b.size)
          if (b.close && b.size >= 5) addDrop(b.x, b.y, t, 0.45)
        }
      }
      if (b.close) surfaceBubble(b, surfaceAge)
      else rings(b.x, b.y, surfaceAge, 10 + b.size * 2, 3.1, 0.41, 0.22)
    }
  }
}
const drops = []
function addDrop(x, y, start, strength = 0.83) {
  drops.push({ x, y, start, strength })
  if (drops.length > 4) drops.shift()
}
// Short broken strokes ride the same moving water in either projection,
// including the Canvas-only renderer. Two smaller crests follow each one.
const windStrokes = Array.from({ length: 116 }, (_, i) => ({
  x: rand(0, W),
  y: rand(300, 685),
  size: rand(7, 24),
  phase: i * 2.39996,
  speed: rand(0.62, 1.18),
}))
function windRipples(t) {
  const shade = 1 - 0.36 * light[1] - 0.6 * light[2]
  art.save()
  for (const s of windStrokes) {
    const depth = (s.y - 300) / 385
    const x =
      (((s.x + rippleTravel * s.speed * (0.54 + 0.45 * depth)) % W) + W) % W
    const wind = surfaceWind(t, x)
    if (!wind) continue
    const pulse = 0.5 + 0.5 * sin(t * s.speed + s.phase)
    if (pulse < 0.16) continue
    const w = s.size * (0.75 + depth * 0.58) * pulse
    const y = s.y + 1.4 * sin(s.phase + t * 0.75)
    const a = Math.min(1, Math.abs(wind) * 2) * pulse * pulse * shade
    art.globalAlpha = 0.18 * a
    oval(x, y + 1.2, w, 0.93, '#045078')
    art.globalAlpha = 0.42 * a
    oval(x, y, w, 0.76, '#d6fff4')
    art.globalAlpha = 0.27 * a
    oval(x - w * 0.81, y + 3.2, w * 0.45, 0.64, '#ffeeb2')
    oval(x + w * 0.88, y - 3.6, w * 0.38, 0.62, '#d6fff4')
  }
  art.restore()
}
function glitter(t, g) {
  for (let i = 0; i < 72; i++) {
    const [a, b, c] = particles[i]
    const k = Math.max(0, sin(t * (1.27 + a) + i * 7.1)) ** 9
    if (k < 0.03) continue
    const x = 275 + b * 850 + 12 * sin(0.5 * t + i),
      y = 320 + 305 * a
    art.globalAlpha = k * (0.11 + 0.5 * g) * (0.7 + c * 0.53)
    oval(x, y, k * (4 + 7 * c + g * 3), 0.78, '#ffefb9')
    if (i % 6 === 0) oval(x, y, 0.75, 3 * k, '#fffdde')
  }
  art.globalAlpha = 1
}

// The visitor follows the moving tip. Timing lives in advanceAmbience.
let visit = null
function dragonfly(t, g) {
  if (!visit) return
  const [tx, ty] = rodShape(t, g)[3]
  const age = t - visit.start
  const approach = 1 - smooth(age / 2.9),
    depart = smooth((t - visit.leave) / 2.4)
  const flight = clamp((approach + depart) * 13)
  const x =
    originX +
    tx * personScale -
    approach * 242 +
    depart * 151 +
    flight * 14 * sin(age * 5)
  const y =
    originY +
    ty * personScale -
    3 -
    approach * 69 -
    depart * 189 +
    flight * 9 * cos(age * 7.6)
  const beat = flight * (0.47 + 0.52 * sin(48 * t)) + 0.06 * sin(3 * t)
  art.save()
  art.globalAlpha = smooth(age / 0.8) * smooth((visit.leave + 2.4 - t) / 0.8)
  art.translate(x, y)
  art.rotate(-0.13 + flight * 0.16 * cos(age * 6))
  const scale = 0.68 + 0.36 * personScale
  art.scale(scale, scale)
  for (const side of [-1, 1]) {
    const r = side * (0.68 + beat)
    for (const offset of [-0.28, 0.28]) {
      const a = r + offset
      oval(-7 * cos(a), -7 * sin(a), 8, 1.6, '#e6ffedaf', a)
      line(0, 0, -13 * cos(a), -13 * sin(a), '#366a797d', 0.73)
    }
  }
  line(-16, 0, 2, 0, '#23394a', 2.4)
  line(-14, -0.7, 1, -0.7, '#ff7740', 1.5)
  oval(2, 0, 3, 2.1, '#122f43')
  oval(3, -0.7, 1.25, 1.1, '#8bfada')
  art.restore()
}

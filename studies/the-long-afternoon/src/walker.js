// A small ink study of the survey Walker. The barrel faces left with the
// glass nose in profile and the rear drive visible as it heads away.
const hull = new Path2D(
  'M-39 -73 Q-59 -72 -61 -52 Q-63 -32 -43 -30 L30 -30 C59 -28 59 -75 31 -74Z',
)
const canopy = new Path2D(
  'M-39 -71 Q-57 -68 -59 -51 L-58 -43 L-41 -42 Q-45 -57 -39 -71Z',
)
const drive = new Path2D(
  'M37 -65 L56 -62 Q66 -53 56 -41 L37 -38 Q49 -51 37 -65Z',
)
const mast = new Path2D(
  'M-28 -74V-82 M-33 -93L-21 -76 Q-36 -79 -33 -93Z M17 -78V-98 M32 -72V-86L37 -91 M-9 -77V-92',
)
const hose = new Path2D(
  'M-15 -32 Q-5 -8 0 -32 Q6 -14 12 -32 M39 -39 Q48 -11 53 -42',
)
const pad = new Path2D('M-8 -3L5 -3L9 0H-9Z')
const hatch = new Path2D('M-27 -61H-12V-37H-27ZM0 -63H13V-43H0Z')
const strideTime = 3.6
const stride = 43
function surveyWalker(ctx, t, night) {
  const ink = '#422c33',
    steel = '#715044',
    gold = '#fba755'
  const step = t / strideTime
  const bob = Math.cos(4 * tau * step) * 1.2
  const sway = Math.sin(tau * step)
  ctx.save()
  ctx.lineJoin = ctx.lineCap = 'round'
  function shape(p, tint, weight = 1.7) {
    ctx.fillStyle = tint
    ctx.fill(p)
    ctx.strokeStyle = ink
    ctx.lineWidth = weight
    ctx.stroke(p)
  }
  function dash(x1, y1, x2, y2, tint, w = 1.4) {
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.lineWidth = w
    ctx.strokeStyle = tint
    ctx.stroke()
  }
  function disk(cx, cy, rx, ry, tint) {
    ctx.beginPath()
    ctx.ellipse(cx, cy, rx, ry, 0, 0, tau)
    ctx.fillStyle = tint
    ctx.fill()
  }
  disk(-9, -1, 72, 5, '#753a4138')
  // Rear, front, then the opposite pair. Each foot holds its ground
  // through stance, with a short lifted swing and a folding piston.
  function strut(i) {
    const end = i % 2 ? -1 : 1,
      near = i >= 2
    const phase = (step + 1 - i / 4) % 1
    const reach = clamp(phase / 0.19)
    const lift = sin(Math.PI * reach) ** 2
    const dx = stride * (phase + 0.405 - smooth(reach))
    const floor = near ? 1 : -6
    const footX = end * 38 + (near ? 8 : -8) + dx
    const footY = floor - 10 * lift
    const hipX = end * 26 + (near ? 6 : -7)
    const hipY = -35 + bob + end * sway
    const kneeX = 0.5 * (hipX + footX) + end * (6 + lift * 7)
    const kneeY = 0.5 * (hipY + footY) - 1
    dash(hipX, hipY, kneeX, kneeY, ink, 7)
    dash(kneeX, kneeY, footX, footY - 1, ink, 5)
    dash(hipX, hipY, kneeX, kneeY, near ? '#c86c32' : steel, 3.3)
    dash(kneeX, kneeY, footX, footY - 2, near ? '#e4b579' : steel, 1.6)
    if (near) {
      dash(hipX - 3, hipY - 1, kneeX - 3, kneeY, ink, 1.2)
      dash(kneeX + 2, kneeY, footX + 3, footY - 3, steel, 1.7)
      dash(kneeX - 1, kneeY, footX - 2, footY - 3, '#ffe0ac', 0.65)
    }
    disk(hipX, hipY, 5.4, 5.2, ink)
    disk(hipX - 1, hipY - 1, 2.7, 2.6, near ? '#db9958' : steel)
    disk(kneeX, kneeY, 4, 3.5, ink)
    disk(kneeX, kneeY - 1, 2, 1.6, near ? gold : steel)
    ctx.save()
    ctx.translate(footX, footY)
    ctx.rotate(lift * 0.22)
    shape(pad, steel)
    ctx.restore()
  }
  strut(0)
  strut(1)
  ctx.save()
  ctx.translate(0, -52 + bob)
  ctx.rotate(sway * 0.022)
  ctx.translate(0, 52)
  ctx.strokeStyle = ink
  ctx.lineWidth = 2.2
  ctx.stroke(hose)
  const enamel = ctx.createLinearGradient(0, -74, 0, -30)
  for (const [at, color] of [
    [0, gold],
    [0.31, '#e68236'],
    [0.62, '#c45b24'],
    [1, '#6d3030'],
  ])
    enamel.addColorStop(at, color)
  shape(hull, enamel, 2.5)
  disk(31, -52, 19, 21, '#853528')
  disk(31, -52, 15, 18, '#472e32')
  shape(drive, '#ab4828')
  disk(37, -52, 7.2, 13.2, '#572c29')
  disk(38, -52, 6, 12, '#804232')
  for (const k of [0, 4, 10]) {
    dash(40 + k, -63 + k * 0.25, 42 + k, -59, '#f5a14e', 1)
    dash(43 + k, -58, 43 + k, -46, '#5d2d28', 1.3)
    dash(43 + k, -46, 40 + k, -41, '#693329', 1)
  }
  disk(55, -52, 5, 10, ink)
  for (const j of [-1, 0, 1]) dash(52, -52 + 4 * j, 58, -52 + 4 * j, steel)
  for (const j of [-32, -5, 20]) {
    const seam = new Path2D()
    seam.moveTo(j, -73)
    seam.quadraticCurveTo(j - 8, -52, j, -31)
    ctx.strokeStyle = '#743529'
    ctx.lineWidth = 1.7
    ctx.stroke(seam)
    dash(j + 1, -71, j - 1, -61, '#ffc278', 1)
  }
  shape(hatch, '#823d231f', 0.72)
  ctx.save()
  ctx.clip(hull)
  for (let i = 0; i < 185; i++) {
    const x = -41 + 74 * ((i * 0.618) % 1)
    const y = -50 + 24 * sin(i * 19.13 + sin(i))
    disk(
      x,
      y,
      0.2 + ((i * 0.21) % 1),
      0.29 + (i % 4) * 0.17,
      i % 3 ? '#51263455' : '#ffe5aa70',
    )
  }
  ctx.restore()
  for (const j of [-34, -7, 18]) {
    for (let row = 0; row < 7; row++)
      disk(j - 1.7 * sin(row * 0.46), -68 + row * 5.5, 0.61, 0.72, '#ffd285')
  }
  dash(-24, -70, 13, -71, '#ffc274', 1.2)
  dash(-21, -32, 17, -32, ink, 1.3)
  dash(8, -45, 16, -36, '#ffd590', 1.45)
  dash(8, -36, 16, -45, '#ffd590', 1.45)
  shape(canopy, '#39515a')
  dash(-55, -60, -51, -65, '#ffca87', 1.8)
  dash(-58, -50, -45, -50, '#1f323c', 3.6)
  dash(-58, -50, -42, -50, '#dd8547', 1.3)
  dash(-49, -67, -51, -43, gold, 1.7)
  dash(-60, -55, -43, -55, '#ed8746', 1.8)
  dash(-60, -41, -49, -41, ink, 3)
  disk(-59, -42, night ? 3 : 1.4, night ? 2.5 : 1.3, '#fff5bc')
  for (const k of [-20, 6]) {
    dash(k - 4, -53, k + 4, -53, ink, 6)
    dash(k - 3, -55, k + 3, -55, '#f5b069')
  }
  dash(-28, -75, 26, -75, ink, 4)
  dash(-11, -78, -11, -84, ink, 13)
  dash(-15, -83, -7, -83, '#e08236', 3)
  dash(0, -79, 10, -79, steel, 7)
  shape(mast, ink, 1.45)
  dash(-31, -88, -27, -81, '#ac7766', 1.2)
  dash(-9, -86, -8, -86, '#ffdd93', 1)
  dash(1, -80, 9, -80, '#ec8746', 2)
  dash(34, -84, 34, -75, steel, 2)
  dash(21, -74, 28, -74, gold, 1.2)
  disk(17, -98, 1.6, 1.6, '#ffc054')
  ctx.restore()
  strut(2)
  strut(3)
  ctx.restore()
}

// Feet follow the distant strip of sand in each painting. Integrating
// the projected stride keeps stance feet planted as the Walker recedes.
const titleRoute = { x: 830, y: 549, rise: 16, scale: 0.42, duration: 85 }
const bankRoute = { x: 886, y: 214, rise: 22, scale: 0.32, duration: 32 }
function walkerPosition(t, route) {
  const remaining = clamp(1 - t / route.duration)
  const progress = 1 - remaining * remaining
  const travel = ((stride / strideTime) * route.scale * route.duration) / 2
  return {
    x: route.x + travel * progress,
    y: route.y - route.rise * progress,
    scale: route.scale * remaining,
  }
}

// Reduce the ink as one silhouette so the individual lines don't flicker
// or build up into a dark blob when the vehicle is only a few pixels wide.
const walkerInk = document.createElement('canvas')
walkerInk.width = 160
walkerInk.height = 120
const pen = walkerInk.getContext('2d')
pen.translate(80, 108)
function distantWalker(ctx, t, route, night = 0) {
  if (t >= route.duration) return
  const { x, y, scale } = walkerPosition(t, route)
  pen.clearRect(-80, -108, 160, 120)
  surveyWalker(pen, t, night)
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(-scale, scale)
  ctx.globalAlpha *= 0.78
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(walkerInk, -80, -108)
  ctx.restore()
}

function passingWalker(t) {
  distantWalker(art, t, bankRoute, light[2])
}

// Art coordinates in the resting cel. The shoulder carries the upper arm,
// the elbow carries the forearm and the rod pivots inside the painted fist.
const hipJoint = [1190, 629],
  shoulderJoint = [1142, 386],
  elbowJoint = [1002, 535]
const handJoint = [(1097 - 704) / 0.47, (551 - 409) / 0.47]
function pivot(point, from, to, angle) {
  const x = point[0] - from[0],
    y = point[1] - from[1]
  return [
    to[0] + x * cos(angle) - y * sin(angle),
    to[1] + x * sin(angle) + y * cos(angle),
  ]
}
function castPose() {
  const drive = rig.mode === 'swing' || rig.mode === 'flight'
  const time = duration() + (rig.mode === 'flight' ? releaseTime : 0)
  // The shoulder starts the throw. The elbow passes the ribs next, then
  // the wrist rolls over. Let the body complete the stroke after release.
  const motion = still.matches ? 0.58 : 1
  const load = rig.load
  const press = drive
    ? rig.peak * smooth(time / 0.27) * (1 - smooth((time - 0.34) / 0.5))
    : 0
  const extend = drive
    ? rig.peak *
      smooth((time - 0.054) / 0.28) *
      (1 - smooth((time - 0.37) / 0.46))
    : 0
  const lean =
    motion * (0.109 * load - 0.18 * press) -
    0.31 * parking() +
    0.157 * nap.recline -
    0.022 * nap.breath
  const arm =
    motion * (-0.098 * load + 0.39 * extend) +
    0.075 * nap.wrist -
    0.02 * nap.breath
  const wrist = rodAngle() - 0.63 * parking() - 0.184 * nap.wrist
  const shoulder = pivot(shoulderJoint, hipJoint, hipJoint, lean)
  const elbow = pivot(elbowJoint, shoulderJoint, shoulder, arm)
  const hand = pivot(handJoint, elbowJoint, elbow, wrist)
  if (parking()) {
    const [px, py] = restGrip
    elbow[0] += parking() * ((px - 704) / 0.47 - hand[0])
    elbow[1] += parking() * ((py - 409) / 0.47 - hand[1])
  }
  return {
    lean,
    wrist,
    elbow,
    grip: [704 + 0.47 * hand[0], 409 + 0.47 * hand[1]],
  }
}

const pose = byId('resting')
const neckline = new Path2D(
  'M1140 0H1485V285L1395 287 1340 292 1328 304Q1280 293 1230 296H1140Z',
)
// Trace the lower edge of the bucket hat. It slips the last few degrees
// over his face after his chin has come to rest.
const brim = new Path2D(
  'M1140 0H1485V240L1456 228Q1410 253 1318 211Q1265 182 1228 144L1206 165H1140Z',
)
const face = new Path2D(neckline)
face.addPath(brim)
// The near shoulder and the top of the strap sit in front of the jaw.
const shoulderEdge = new Path2D(
  'M1080 372Q1135 305 1182 305L1210 298 1231 296Q1277 296 1319 312L1328 365 1160 420Z',
)
const collar = new Path2D(
  'M1241 295L1251 227 1324 203 1345 292 1356 315Q1327 315 1241 295Z',
)
// The knee, boots and rock are planted. Split the mantle along the painted
// diagonal fold so its bottom hem stays on the sand.
const grounded = new Path2D(
  'M0 0H730V310H787L827 380 840 395 902 461Q920 521 976 575L1002 588 1035 587 1086 554 1229 548 1410 480 1490 429H1774V887H0Z',
)
const chest = new Path2D(
  'M1025 315V430Q1070 486 1123 504L1061 551 1038 586 1146 675 1278 626 1476 577 1482 438 1540 411V0H1025Z',
)
const mantle = new Path2D(
  'M1068 729Q1105 691 1170 648Q1325 556 1394 450L1418 404Q1475 425 1527 468 1529 749 1057 885Z',
)
const knee = new Path2D(
  'M807 361Q846 378 902 444Q949 498 981 557L1020 585 1032 598 992 603 912 518 870 432Z',
)
chest.addPath(neckline)
const cuff = new Path2D(
  'M1037 421Q1060 464 1080 482L1129 508Q1180 472 1185 392L1168 336 1117 325Z',
)
const forearm = new Path2D(
  'M794 222H970V427L1001 477Q991 494 1007 537L1007 573Q992 579 981 572Q942 530 924 487L901 427 887 406 852 390 833 365 794 322Z',
)
function celPart(path, rule = 'nonzero', dy = 0) {
  art.save()
  art.clip(path, rule)
  art.drawImage(pose, 0, dy)
  art.restore()
}
function jointFrame(from, to, a) {
  art.translate(...to)
  art.rotate(a)
  art.translate(-from[0], -from[1])
}
function upperArm({ elbow, lean, wrist }) {
  const [x, y] = elbow
  const near = pivot([1053, 437], hipJoint, hipJoint, lean)
  const far = pivot([1124, 498], hipJoint, hipJoint, lean)
  const sleeve = pivot([1110, 410], hipJoint, hipJoint, lean)
  const inside = pivot([994, 477], elbowJoint, elbow, wrist)
  const arm = new Path2D()
  arm.moveTo(...near)
  arm.lineTo(...sleeve)
  arm.lineTo(...far)
  arm.quadraticCurveTo(
    mix(x, far[0], 0.58),
    mix(y + 48, far[1], 0.58),
    x + 19,
    y + 40,
  )
  arm.quadraticCurveTo(x - 4, y + 55, x - 28, y + 29)
  arm.quadraticCurveTo(x - 36, y - 5, ...inside)
  arm.lineTo(...near)
  fill(arm, '#f4933e')
  stroke(arm, '#492937', 5)
  const shade = new Path2D()
  shade.moveTo(...far)
  shade.lineTo(x + 17, y + 39)
  shade.quadraticCurveTo(x - 4, y + 53, x - 23, y + 28)
  shade.quadraticCurveTo(x + 2, y + 44, x + 46, y + 3)
  shade.lineTo(...sleeve)
  art.save()
  art.clip(arm)
  fill(shade, '#c95a2d88')
  art.restore()
  line(...inside, near[0], near[1], '#ffcb65', 4)
}
function traveler(t, g, x, y) {
  const body = castPose()
  art.save()
  art.translate(704, 409)
  art.scale(0.47, 0.47)
  oval(929, 813, 845, 42, '#4025393a', 0.028)
  oval(156, 791, 91, 14, '#36223578', -0.04)
  oval(628, 843, 146, 14, '#3421356b', -0.044)
  oval(1424, 830, 284, 22, '#3421356b', -0.044)
  celPart(grounded)
  fill(knee, '#3a3c48')
  stroke(
    new Path2D('M814 364Q848 377 904 444Q948 487 981 557L1017 584'),
    '#32263a',
    5,
  )
  fill(
    new Path2D('M845 390Q944 470 970 569L948 535Q913 454 845 390Z'),
    '#262641',
  )
  fill(new Path2D('M1039 585L1135 512 1291 577 1132 673Z'), '#292436')
  fill(
    new Path2D('M1350 420L1435 401Q1464 418 1482 475L1470 540 1311 582Z'),
    '#9c3027',
  )
  art.save()
  jointFrame(hipJoint, hipJoint, body.lean)
  celPart(chest, 'evenodd')
  art.save()
  const breath = sin(1.37 * t + 0.3 * sin(0.73 * t))
  const glance = 0.055 * exp(-((sin(0.123 * t - 1) * 12) ** 2))
  const sleepy = clamp(Math.max(nap.recline, nap.nod))
  const turn = (glance + 0.009 * breath) * (1 - sleepy) - body.lean * 0.37
  if (sleepy) {
    // The collar stays with the chest as the head pivots above it.
    fill(collar, '#cc622d')
    stroke(new Path2D('M1317 211Q1337 249 1345 292L1356 315'), '#622f33', 4)
    fill(
      new Path2D(
        'M1262 222L1323 206Q1344 279 1345 291L1309 272 1321 297Q1260 270 1262 222Z',
      ),
      '#9c4027',
    )
  }
  art.translate(1285, 302 + 1.5 * breath * (1 - sleepy))
  art.rotate(turn)
  art.translate(-14 * nap.nod, -65 + 15 * nap.nod - 9 * nap.breath)
  art.rotate(-0.88 * nap.nod + 0.025 * nap.breath)
  art.translate(-1285, -237)
  // Tuck the lower edge of the turning neck into the fixed collar.
  art.beginPath()
  art.rect(1130, 0, 360, 310 - 51 * smooth(nap.nod / 0.74))
  art.moveTo(1260, 236)
  art.lineTo(1490, 236)
  art.lineTo(1490, 295)
  art.lineTo(1346, 295)
  art.quadraticCurveTo(1299, 284, 1260, 236)
  art.clip()
  const slip = smooth((nap.nod - 0.68) / 0.32)
  if (slip) {
    oval(1320, 164, 104, 78, '#342135', 0.5)
    celPart(face, 'evenodd', 6)
    art.translate(1334, 169 + 10 * slip)
    art.rotate(-0.185 * slip)
    art.translate(-1334, -169)
    celPart(brim, 'nonzero', 6)
  } else celPart(neckline, 'nonzero', 6)
  art.restore()
  if (sleepy) celPart(shoulderEdge)
  art.restore()
  celPart(mantle)
  upperArm(body)
  art.save()
  jointFrame(hipJoint, hipJoint, body.lean)
  celPart(cuff)
  art.restore()
  art.restore()

  rodRest()
  equipment(t, g, x, y)
  art.save()
  art.translate(704, 409)
  art.scale(0.47, 0.47)

  jointFrame(elbowJoint, body.elbow, body.wrist)
  celPart(forearm)
  art.restore()
}

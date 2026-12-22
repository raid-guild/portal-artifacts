// The wide bank composition keeps the angler and gear together on the sand.
let personScale = 0.47,
  originX = 0,
  originY = 0,
  castX = 0,
  castY = 0
function compose(top, height) {
  const compact = clamp((1110 - visibleWidth) / 500)
  // Keep the bag on the sand and a margin around the lantern in portrait.
  personScale = Math.min(0.47, visibleWidth / 1380, height / 516)
  const hip = Math.min(1360, viewLeft + visibleWidth * 0.96 - 427 * personScale)
  const ground = Math.min(807, top + height - 99 * personScale)
  originX = hip - 1155 * personScale
  originY = ground - 793 * personScale
  castX = Math.max(920, viewLeft + visibleWidth * 0.198)
  castY = 619 + compact * (678 - 619) * 0.92
}
const bag = new Path2D(
  'M1304 839L1315 779Q1324 729 1341 727L1376 726Q1403 698 1448 735L1486 744Q1494 748 1493 788L1496 841Q1479 871 1439 866L1321 852Z',
)
const lamp = new Path2D(
  'M1506 845Q1499 799 1509 779L1529 754Q1511 724 1537 721Q1569 721 1548 755L1570 778Q1583 807 1569 845L1572 859Q1538 870 1508 858Z',
)
const strap = new Path2D(
  'M1322 757C1314 809 1255 839 1280 860Q1312 886 1445 859',
)
function belongings() {
  oval(1435, 858, 151, 14, '#35193762', 0.055)
  stroke(strap, '#2e2034', 9)
  stroke(strap, '#82503a', 6)
  piece(bag, [1298, 700, 207, 180])
  piece(lamp, [1499, 715, 85, 160])
}
function drawBank(t, g, drift, wave, push = 0) {
  const { x, y, air, tilt } = floatPosition(t, g, drift, wave)
  // Near objects leave the frame faster than the water. Keep the line
  // endpoint on the float unless it is hanging directly from the tip.
  const dx = push * personScale * 545,
    dy = push * personScale * 245
  const scale = Math.max(0.76, personScale)
  art.save()
  art.translate(originX + dx, originY + dy)
  art.scale(personScale, personScale)
  traveler(
    t,
    g,
    (x - originX - (air ? 0 : dx) + 5 * scale * sin(tilt)) / personScale,
    (y - originY - (air ? 0 : dy) - 5 * scale * cos(tilt)) / personScale,
  )
  art.translate(1340, 876)
  art.scale(0.88, 0.88)
  art.translate(-1300, -860)
  belongings()
  art.restore()
  art.save()
  art.translate(x + (air ? dx : 0), y + (air ? dy : 0))
  art.scale(scale, scale)
  floatAt(0, 0, t, wave, air, tilt)
  art.restore()
}

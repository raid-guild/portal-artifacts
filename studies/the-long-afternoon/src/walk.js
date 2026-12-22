// Stationary gear on the opposite shore and foreground art at the crest.
const stoneEdge = new Path2D(
  'M1490 430H1774V881H1280V839L1347 785 1386 716 1467 631 1484 555Z',
)
function rock() {
  art.save()
  art.translate(704, 409)
  art.scale(0.47, 0.47)
  oval(1418, 833, 319, 24, '#3b193d63')
  const outline = new Path2D(
    'M1110 801L1158 662Q1193 556 1262 513L1495 458 1596 500 1633 738 1426 816 1248 843Z',
  )
  fill(outline, '#a36660')
  stroke(outline, '#45283a', 6)
  fill(new Path2D('M1175 627L1268 511 1491 458 1549 489 1363 564Z'), '#efa356')
  fill(
    new Path2D('M1120 799L1199 626 1417 562 1512 697 1375 792 1245 834Z'),
    '#764461',
  )
  fill(new Path2D('M1195 618L1270 508 1410 497 1349 537Z'), '#ffc06b')
  fill(new Path2D('M1139 777L1242 719 1362 591 1290 736Z'), '#935069')
  celPart(stoneEdge)
  art.restore()
}
function rodRest() {
  const a = parking()
  if (!a) return
  art.save()
  art.globalAlpha = a
  oval(967, 759, 41, 6, '#4d203950')
  for (const [x, y] of [
    [940, 624],
    [969, 631],
  ]) {
    line(964, 758, x, y, '#4c2b30', 8)
    line(962, 753, x - 1, y, '#d99042', 3)
  }
  for (let j = 0; j < 4; j++)
    line(950, 669 + j * 4, 968, 666 + j * 4, '#693330', 3)
  art.restore()
}
// Trace the outer ink edge to leave the background clean around the scarf.
const outline = new Path2D(
  'M439 64 Q495 1 578 6 Q612 6 638 60 Q690 70 641 121 L652 158 621 194 598 219 591 242 571 241 570 261 616 264 679 298 697 321 704 378 715 409 694 428 712 543 676 666 674 834 684 970 663 1143 669 1181 637 1260 628 1396 690 1443 691 1478 532 1492 531 1453 551 1413 544 1250 519 1217 531 1164 509 902 488 1056 437 1215 398 1260 381 1397 394 1488 266 1482 266 1454 297 1411 323 1260 296 1212 323 1110 349 1016 371 870 277 951 235 1020 184 927 278 780 306 735 367 684 322 529 345 425 323 408 367 309 487 262 484 240 450 223 442 194 412 165 440 99Z',
)
const hatPart = new Path2D('M390 0H690V245L561 260 491 258 437 243 390 189Z')
const clothes = new Path2D('M0 0H1024V1536H0Z')
clothes.addPath(hatPart)
function lookoutScale() {
  return Math.min(0.196, (viewHeight() * 0.51) / 1492)
}
function watch(t, g) {
  const x = lookoutX(),
    y = lookoutY()
  const scale = lookoutScale()
  art.save()
  art.translate(x, y)
  art.scale(scale, scale)
  art.translate(-485, -1490)
  oval(490, 1480, 273, 33, '#652f3d55')
  art.save()
  art.translate(0, 1490)
  art.transform(0.94, 0, -0.66, -0.54, 0, 0)
  art.translate(0, -1490)
  fill(outline, '#60295172')
  art.restore()
  art.save()
  art.clip(outline)
  art.clip(clothes, 'evenodd')
  art.drawImage(lookout, 0, 0)
  art.restore()
  jointFrame(
    [521, 254],
    [521, 254 + 3 * sin(1.42 * t)],
    0.017 * sin(0.59 * t) + g * 0.012,
  )
  art.clip(outline)
  art.clip(hatPart)
  art.drawImage(lookout, 0, 0)
  art.restore()
}
// A palm between the bank and the crest provides a moving occlusion for
// the change of camera. The two live scenes meet inside its trunk.
function nearPalm(seam, h, t) {
  const s = Math.max(0.66, visibleWidth / W)
  art.save()
  art.translate(seam, viewTop)
  art.scale(s, h / H)
  function frond(x, y, dir, angle, length) {
    art.save()
    art.translate(x, y)
    art.scale(dir, 1)
    art.rotate(angle)
    for (let i = 0; i < 18; i++) {
      const u = i / 18
      const ax = length * u,
        ay = 220 * u * u
      const l =
        (95 + 310 * sin((u + 0.08) * 2.73)) *
        (0.95 + 0.13 * sin(19.3 * i + angle))
      const leaf = new Path2D()
      leaf.moveTo(ax, ay)
      leaf.quadraticCurveTo(ax + 131, ay + 139, ax + 139 + u * 103, ay + l)
      leaf.quadraticCurveTo(ax + 142, ay + 107, ax + 48, ay + 10)
      fill(leaf, ['#164043', '#16373b', '#244941', '#0e3239'][i % 4])
      art.save()
      art.clip(leaf)
      const gloss = new Path2D()
      gloss.moveTo(ax + 24, ay)
      gloss.quadraticCurveTo(ax + 157, ay + 139, ax + 139 + u * 103, ay + l)
      gloss.lineTo(ax, ay + l)
      gloss.lineTo(ax, ay)
      fill(gloss, i % 3 ? '#41613897' : '#87833593')
      art.restore()
      if (i % 3 === 0) stroke(leaf, '#bca14877', 3)
    }
    const rib = new Path2D()
    rib.moveTo(0, 0)
    rib.quadraticCurveTo(length * 0.5, 0, length, 220)
    stroke(rib, '#635e33', 14)
    stroke(rib, '#d2a450', 4)
    art.restore()
  }
  frond(0, -90, 1, -0.21, 840)
  frond(-55, -115, -1, 0.09, 1034)
  const trunk = new Path2D('M-91 -64Q-180 531-218 1000L136 984Q88 463 147 -64Z')
  fill(trunk, '#482939')
  art.save()
  art.clip(trunk)
  for (let i = -2; i < 12; i++) {
    const y = i * 102
    const facet = new Path2D()
    facet.moveTo(-227, y)
    facet.lineTo(-113, y + 77)
    facet.lineTo(12, y + 57)
    facet.lineTo(165, y - 16)
    facet.lineTo(174, y + 72)
    facet.lineTo(-35, y + 140)
    facet.lineTo(-238, y + 130)
    fill(facet, i % 2 ? '#55323d' : '#623639')
    stroke(facet, '#301f32', 7)
    for (let j = 0; j < 31; j++) {
      const [a, b, c] = particles[(j + i * 23 + 90) % 90]
      const x = -240 + 410 * a,
        v = y + 105 - 58 * Math.abs(x / 181) + 55 * c
      line(
        x,
        v,
        x + 5 + b * 29,
        v + 4 - 9 * b,
        b > 0.45 ? '#ae624238' : '#2a203c47',
        2 + 8 * c,
      )
    }
    line(73, y + 33, 146, y - 6, '#a4593b', 11)
  }
  art.restore()
  frond(-111, -135, 1, 0.63 + 0.04 * sin(t), 1045)
  frond(-32, -83, -1, 0.83, 982)
  art.restore()
}

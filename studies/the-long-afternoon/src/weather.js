// Each passing front has an irregular envelope and travels from one side
// of the pool to the other. Retain the previous front until it clears the bank.
function smooth(x) {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
function airSpell(kind, start) {
  const [min, max, weak, strong] = {
    still: [18, 56, 0.008, 0.053],
    light: [16, 38, 0.2, 0.34],
    passing: [12, 28, 0.34, 0.54],
    steady: [32, 62, 0.28, 0.45],
  }[kind]
  const duration = rand(min, max),
    peak = rand(weak, strong)
  const points = Array.from(
    { length: Math.ceil(duration / rand(2.1, 6)) + 1 },
    () => rand(0.52, 1),
  )
  return {
    kind,
    start,
    end: start + duration,
    peak,
    points,
    dir: Math.random() < 0.5 ? -1 : 1,
    travel: rand(1.7, 3.5),
    rise: Math.min(duration * 0.36, rand(3, 11)),
    fall: Math.min(duration * 0.45, rand(5, 19)),
  }
}
// Enter during a breeze, then give the water a long, quiet interval to settle.
function arrival(t, alreadyBlowing) {
  const start = alreadyBlowing ? t - 7 : t
  const opening = {
    ...airSpell('passing', start),
    opening: true,
    start,
    end: t + rand(12, 15),
    peak: rand(0.61, 0.68),
    travel: 1.85,
    rise: alreadyBlowing ? 3 : 1.9,
    fall: rand(7, 9),
    points: [0.85, 0.96, 0.88, 1, 0.84, 0.76, 0.7],
  }
  return opening
}
const fronts = [arrival(0, true)]
function firstListen(t) {
  if (t < 4) return
  // A late audio unlock should still reveal the transition. Never retrigger
  // the cue on unmute or when the player switches views.
  const front = arrival(t, false)
  front.dir = fronts.at(-1).dir
  const previous = fronts.at(-1)
  previous.fadeAt = t
  fronts.splice(0, fronts.length, previous, front)
}
// Limit continuous wind even in the breezier parts of the afternoon.
let restBy = rand(45, 100)
let climateEnd = 0,
  calmChance = 0
function advanceWeather(t) {
  while (t >= fronts.at(-1).end) {
    const start = fronts.at(-1).end
    if (start >= climateEnd) {
      climateEnd = start + rand(600, 1200)
      calmChance = rand(0.25, 0.46)
    }
    const previous = fronts.at(-1)
    const quiet =
      previous.opening ||
      start >= restBy ||
      (previous.kind !== 'still' && Math.random() < calmChance)
    const choice = Math.random()
    const kind = quiet
      ? 'still'
      : choice < 0.4
        ? 'light'
        : choice < 0.85
          ? 'passing'
          : 'steady'
    const next = airSpell(kind, start)
    // Leave room for a long first lull, then vary how many breezes
    // pass through together. Each one picks its own direction.
    if (previous.opening) next.end = start + rand(30, 42)
    if (quiet) restBy = next.end + rand(42, 86)
    fronts.push(next)
    if (fronts.length > 2) fronts.shift()
  }
}
// x runs left to right. The sign doubles as the direction of drift.
function breeze(t, x = 0.5) {
  let total = 0
  for (const f of fronts) {
    const age = t - f.start - f.travel * (f.dir > 0 ? x : 1 - x),
      duration = f.end - f.start
    if (age <= 0 || age >= duration) continue
    const u = (age / duration) * (f.points.length - 1),
      i = Math.floor(u)
    const amp = f.points[i] + (f.points[i + 1] - f.points[i]) * smooth(u - i)
    total +=
      f.dir *
      f.peak *
      (f.fadeAt === undefined
        ? 1
        : 1 - smooth((age + f.start - f.fadeAt) / 2)) *
      amp *
      smooth(age / f.rise) *
      smooth((duration - age) / f.fall)
  }
  return total
}

// A trace of air can move the palms without putting a current on the pool.
// The signed distance stops when the surface goes quiet, even on reversal.
function surfaceWind(t, x) {
  const w = breeze(t - 0.45, x / W)
  return w * smooth((Math.abs(w) - 0.065) / 0.09)
}
let rippleTravel = 0
function advanceSurface(t, step) {
  advanceWeather(t)
  const wind = surfaceWind(t, W / 2)
  rippleTravel += step * 78 * wind
  wavePhase += step * (0.115 + 0.87 * Math.abs(wind))
}

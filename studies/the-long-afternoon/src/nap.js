// The nap runs on visible, unpaused seconds. The fish, float and weather
// keep their own clocks. Never change the amount of line or the cast.
const napDelay = 75
const settleTime = 26
const nap = {
  age: -napDelay,
  waking: null,
  wrist: 0,
  recline: 0,
  nod: 0,
  breath: 0,
}
function canNap() {
  return !away() && !tackleBusy() && !press && !heldKeys.size
}
function stir() {
  if (nap.age < 0) nap.age = -napDelay
  else if (nap.waking === null) {
    const { wrist, nod, recline, breath } = nap
    sound.endSettle()
    nap.rest = { wrist, nod, recline, breath }
    nap.waking = 0
  }
}
function toggleNap() {
  if (paused || nap.waking !== null || !canNap()) return
  clearHint()
  closeHours()
  if (nap.age >= 0) stir()
  else {
    if (startWithSound && !sound.ctx) toggle()
    nap.age = 0
  }
  idle()
}
function advanceNap(dt) {
  const available = canNap()
  if (!available) stir()
  if (nap.waking !== null) {
    // Wake from the exact interrupted pose. The hand can be needed for
    // a cast before the shoulders have finished coming off the rock.
    nap.waking += dt * (tackleBusy() || away() ? 3 : 1)
    const up = nap.waking
    nap.wrist = nap.rest.wrist * (1 - smooth(up / 0.83))
    nap.nod = nap.rest.nod * (1 - smooth(up / 0.72))
    nap.recline = nap.rest.recline * (1 - smooth((up - 0.08) / 0.94))
    nap.breath = nap.rest.breath * (1 - smooth(up / 0.38))
    if (up >= 1.02) {
      nap.rest = null
      nap.age = -napDelay
      nap.waking = null
    }
    return
  }
  if (!available || ((!hours.hidden || guide.open) && nap.age < 0)) return
  const before = nap.age
  nap.age += dt
  const t = nap.age
  if (t < 0) return
  const ease = (start, length) => smooth((t - start) / length)
  const motion = still.matches ? 0 : 1
  // A short nod, one effort to stay awake, and the long release.
  const catchSelf = motion * (ease(0, 4.3) - ease(4.36, 2.1))
  const shift = motion * (ease(6.5, 2.6) - ease(9.2, 2.8))
  nap.wrist =
    ease(7.2, 6.6) + 0.036 * motion * (ease(12.8, 1.04) - ease(13.96, 1.6))
  nap.recline = ease(10.7, 6.9) - 0.18 * shift
  nap.nod =
    0.34 * catchSelf +
    0.16 * ease(5.6, 6.8) +
    0.84 * ease(14.5, 9.6) +
    0.06 * motion * (ease(22, 2.32) - ease(24.4, 1.6))
  // A longer first breath out. Later breaths rise a little faster than
  // they fall, with small variations in their timing and depth.
  const sleeping = Math.max(0, t - settleTime)
  const phase =
    sleeping * 1.04 + 0.2 * sin(0.43 * sleeping) + 0.18 * sin(0.117 * sleeping)
  const rise = (0.5 - 0.5 * cos(phase + 0.23 * (1 - cos(phase)))) ** 1.45
  nap.breath =
    (still.matches ? 0.28 : 1) *
    (ease(12.5, 3.92) - ease(16.52, 6.48) + rise * (0.9 + 0.1 * sin(t * 0.35)))
  if (before < 10.9 && t >= 10.9) sound.settle(gripX(), false)
  if (before < 16.76 && t >= 16.76) sound.settle(gripX(), true)
}

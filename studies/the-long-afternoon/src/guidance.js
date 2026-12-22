// The Portal sandbox can deny access to storage. In that case the same
// choices still apply for the lifetime of the page.
const settingsKey = 'the-long-afternoon.v1'
const preferences = (() => {
  try {
    const p = JSON.parse(localStorage.getItem(settingsKey))
    if (p && typeof p === 'object' && !Array.isArray(p)) return p
  } catch {}
  return {}
})()
function remember(name, value) {
  if (preferences[name] === value) return
  preferences[name] = value
  try {
    localStorage.setItem(settingsKey, JSON.stringify(preferences))
  } catch {}
}
function volumeLevel() {
  sound.volume = vol.valueAsNumber / 100
  vol.style.setProperty('--level', vol.value + '%')
  sound.level()
}
function restorePreferences() {
  if (
    Number.isInteger(preferences.volume) &&
    preferences.volume >= 0 &&
    preferences.volume <= 100
  )
    vol.value = String(preferences.volume)
  volumeLevel()
  if (Number.isInteger(preferences.light) && periods[preferences.light])
    lightingMode = preferences.light
}

const guide = byId('guide'),
  hint = byId('hint')
let hintTimer
function clearHint() {
  clearTimeout(hintTimer)
  hint.classList.remove('show')
}
function fishingHint(casting, requested = false) {
  const name = casting ? 'castTip' : 'reelTip'
  if (
    (!requested && preferences[name]) ||
    paused ||
    away() ||
    guide.open ||
    !hours.hidden ||
    nap.age >= 0
  )
    return
  clearHint()
  hint.textContent = casting
    ? 'Hold for power. Release to cast.'
    : requested
      ? 'Reel all the way in before casting.'
      : 'Reel all the way in to cast.'
  hint.classList.add('show')
  remember(name, true)
  hintTimer = setTimeout(clearHint, 5000)
  idle()
}
function welcome() {
  if (!rig.cast && rig.mode === 'water' && rig.remaining === 1)
    fishingHint(false)
}

// One fixed spot under the thumb, regardless of which action is available.
// Keep the active button mounted through its gesture, including cancellation.
const crankIcon = byId('crank'),
  lineOut = byId('lineOut')
const arrows = [byId('left'), byId('right')]
let previousMode
function refreshAction() {
  if (
    rig.mode === 'reel' ||
    previousMode === 'reel' ||
    (rig.mode === 'water' && previousMode !== 'water')
  ) {
    crankIcon.style.transform = 'rotate(' + rig.crank + 'rad)'
    lineOut.style.strokeDashoffset = String(1 - rig.remaining)
  }
  const locked = paused || (tackleBusy() && rig.mode !== 'draw')
  for (const b of arrows) if (b.disabled !== locked) b.disabled = locked
  if (previousMode === rig.mode) return
  previousMode = rig.mode
  const cast = ['held', 'draw', 'recover', 'swing', 'flight'].includes(rig.mode)
  castButton.hidden = !cast
  reelButton.hidden = cast
  if (rig.mode === 'held') fishingHint(true)
  if (rig.mode === 'draw' || rig.mode === 'reel') clearHint()
  const label =
    rig.mode === 'draw'
      ? 'Release to cast'
      : rig.mode === 'flight' || rig.mode === 'swing'
        ? 'Casting…'
        : 'Hold to cast'
  castButton.setAttribute('aria-label', label)
  castButton.title =
    rig.mode === 'held'
      ? 'Hold to build power, drag to aim, release to cast (C)'
      : label
  for (const [i, b] of arrows.entries()) {
    const name = (cast ? 'Aim ' : 'Nudge ') + (i ? 'right' : 'left')
    b.title = name + (i ? ' (→)' : ' (←)')
    b.setAttribute('aria-label', name)
  }
}
function showGuide() {
  if (guide.open) {
    guide.close()
    return
  }
  clearGestures()
  clearHint()
  closeHours()
  byId('fullShortcut').hidden = full.hidden
  guide.showModal()
  guide.scrollTop = 0
}
function guidanceControls() {
  byId('help').onclick = (e) => {
    // Only restore keyboard focus after closing a keyboard-opened guide.
    if (e.detail) e.currentTarget.blur()
    showGuide()
  }
  byId('closeGuide').onclick = () => guide.close()
  guide.onclose = idle
  guide.onclick = (e) => {
    if (e.target !== guide) return
    const r = guide.getBoundingClientRect()
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      guide.close()
  }
  document.addEventListener(
    'keydown',
    (e) => {
      if (guide.open) e.stopPropagation()
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing)
        return
      if (e.key === '?' || e.code === 'KeyH') {
        e.preventDefault()
        e.stopPropagation()
        showGuide()
      } else if (
        !guide.open &&
        e.code === 'Escape' &&
        hint.classList.contains('show')
      ) {
        clearHint()
        e.preventDefault()
        e.stopPropagation()
        idle()
      }
    },
    true,
  )
}

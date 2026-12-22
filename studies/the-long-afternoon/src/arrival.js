const invitation = byId('arrival')
const begin = byId('begin')
const initialSound = byId('initialSound')
let startWithSound = true,
  requested = false,
  bankReady = false,
  ridgeReady = false
let cardFrame = 0
const cardStars = Array.from({ length: 58 }, (_, i) => ({
  x: 900 + 420 * sin(i * 177.1),
  y: 690 + 48 * (1 + cos(i * 3.45)),
  phase: i * 3.77,
}))
function showVista(url) {
  const cover = byId('springArt')
  cover.src = url
  const ctx = byId('convoy').getContext('2d')
  let age = 0,
    lastFrame = 0
  function illustrate(now) {
    if (!invitation.isConnected) return
    if (!lastFrame || now - lastFrame >= 40) {
      if (lastFrame) age += Math.min(0.12, (now - lastFrame) / 1000)
      lastFrame = now
      ctx.clearRect(0, 0, W, H)
      distantWalker(ctx, age, titleRoute)
      for (const { x, y, phase } of cardStars) {
        const shimmer =
          Math.max(0, sin(phase + age * (0.95 + 0.21 * cos(phase)))) ** 5
        if (x < 658 || shimmer < 0.08) continue
        ctx.globalAlpha = 0.68 * shimmer
        ctx.fillStyle = '#fff7b7'
        ctx.fillRect(x + 6 * sin(phase + age * 0.72), y, 12 * shimmer + 3, 1.7)
      }
      ctx.globalAlpha = 1
    }
    if (!still.matches) cardFrame = requestAnimationFrame(illustrate)
  }
  cover
    .decode()
    .then(() => {
      if (ready) return
      byId('vista').classList.add('painted')
      illustrate(performance.now())
    })
    .catch(() => {
      /* The gradient also works without the cover. */
    })
}
function prepareBank(bankUrl, poseUrl, gearUrl, balloonUrl) {
  plate.src = bankUrl
  pose.src = poseUrl
  actor.src = gearUrl
  aerostat.src = balloonUrl
  Promise.all([plate, pose, actor, aerostat].map((asset) => asset.decode()))
    .then(() => {
      bankReady = true
      enterBank()
    })
    .catch(loadFailure)
}
function prepareRidge(ridgeUrl, lookoutUrl) {
  ridge.src = ridgeUrl
  lookout.src = lookoutUrl
  Promise.all([ridge.decode(), lookout.decode()])
    .then(() => {
      ridgeReady = true
      if (ready) updateTackle()
    })
    .catch(() => {
      walkButton.title = 'Dune unavailable'
    })
}
function loadFailure() {
  begin.removeAttribute('aria-busy')
  begin.textContent = 'Retry'
  begin.disabled = false
  begin.onclick = () => location.reload()
}
function enterBank() {
  if (!requested || !bankReady || ready) return
  const scene = document.querySelector('main')
  scene.inert = false
  invitation.inert = true
  document.removeEventListener('keydown', titleKeys)
  startScene()
  invitation.classList.add('leaving')
  // Hold the interface back for the first glimpse. A gesture reveals
  // everything at once, including during the dissolve.
  const finish = () => {
    cancelAnimationFrame(cardFrame)
    byId('convoy').width = 1
    byId('springArt').removeAttribute('src')
    invitation.remove()
    welcome()
    if (scene.classList.contains('arriving')) idle()
  }
  if (still.matches) finish()
  else setTimeout(finish, 1900)
}
function chooseBank() {
  if (requested) return
  requested = true
  initialSound.disabled = true
  begin.disabled = true
  if (!bankReady) {
    begin.textContent = 'Settling in…'
    begin.setAttribute('aria-busy', 'true')
  }
  restorePreferences()
  if (startWithSound) toggle(true)
  enterBank()
}
function titleKeys(e) {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
  if (e.code === 'KeyM') initialSound.click()
  if ((e.code === 'Space' || e.key === 'Enter') && e.target !== initialSound) {
    e.preventDefault()
    begin.click()
  }
}
initialSound.onclick = () => {
  startWithSound = !startWithSound
  initialSound.setAttribute('aria-pressed', startWithSound)
}
begin.onclick = chooseBank
document.addEventListener('keydown', titleKeys)

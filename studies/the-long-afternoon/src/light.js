// Local civil time, with no location request. All renderers and audio use
// the same three weights. The part left over is the original afternoon.
const lighting = byId('lighting'),
  hours = byId('hours')
const periods = ['Local time', 'Dawn', 'Day', 'Dusk', 'Night']
const looks = [
  [1, 0, 0],
  [0, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]
const keys = [
  [0, 4],
  [4.75, 4],
  [6.25, 1],
  [8, 2],
  [16.75, 2],
  [18.5, 3],
  [20, 4],
  [24, 4],
]
let lightingMode = 0,
  light = [0, 0, 0],
  change = null
function sunClock(hour) {
  hour = ((hour % 24) + 24) % 24
  const i = keys.findIndex(([end]) => end > hour)
  const [a, from] = keys[i - 1],
    [b, to] = keys[i]
  const f = smooth((hour - a) / (b - a))
  return looks[from - 1].map((v, j) => mix(v, looks[to - 1][j], f))
}
function currentLight() {
  if (lightingMode) return looks[lightingMode - 1]
  const d = new Date()
  return sunClock(d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600)
}
function updateLight() {
  const target = currentLight()
  if (!change) {
    light = target
    return
  }
  const u = smooth((performance.now() - change.start) / 1550)
  light = target.map((v, j) => mix(change.from[j], v, u))
  if (u === 1) change = null
}
function closeHours() {
  hours.hidden = true
  lighting.setAttribute('aria-expanded', 'false')
}
function setLighting(index) {
  change =
    paused || still.matches ? null : { from: light, start: performance.now() }
  lightingMode = index
  remember('light', index)
  sound.nextCall = elapsed + rand(2.2, 4.7)
  closeHours()
  syncLighting(index)
  if (ready) {
    idle()
    if (paused) paint()
  }
}
function syncLighting(index) {
  lighting.querySelector('span').textContent = periods[index]
  lighting.setAttribute('aria-label', 'Lighting, ' + periods[index])
  lighting.dataset.mode = index
  for (const [i, b] of [...hours.children].entries())
    b.setAttribute('aria-pressed', i === index)
}
function lightControls() {
  light = currentLight()
  for (const [i, period] of periods.entries()) {
    const button = document.createElement('button')
    button.textContent = period
    button.setAttribute('aria-pressed', i === 0)
    button.onclick = (e) => {
      setLighting(i)
      if (!e.detail) lighting.focus()
    }
    hours.append(button)
  }
  syncLighting(lightingMode)
  lighting.onclick = (e) => {
    clearHint()
    if (!hours.hidden) {
      closeHours()
      return
    }
    hours.hidden = false
    lighting.setAttribute('aria-expanded', 'true')
    if (!e.detail) hours.children[lightingMode].focus()
  }
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#clock')) closeHours()
  })
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
    if (e.code === 'KeyT') setLighting((lightingMode + 1) % periods.length)
    if (hours.hidden) return
    if (e.code === 'Escape') {
      closeHours()
      lighting.focus()
    }
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      e.preventDefault()
      const index = Math.max(
        0,
        [...hours.children].indexOf(document.activeElement),
      )
      hours.children[
        (index + (e.code === 'ArrowDown' ? 1 : -1) + periods.length) %
          periods.length
      ].focus()
    }
  })
}

// Cache the static part of each light pass. Sample the same painted details
// in all four states, preserving the fine shoreline during long dissolves.
const lightPlates = [[], []]
const skyMask = document.createElement('canvas')
skyMask.width = W
skyMask.height = 218
const disc = document.createElement('canvas')
disc.width = disc.height = 224
function lightX(i) {
  if (i === 1) return viewLeft > 520 ? 940 : 567
  return i === 0 ? 922 : 903
}
function heavens() {
  for (const [i, weight] of light.entries()) {
    const strength = smooth((weight - 0.5) * 2)
    if (!strength) continue
    const x = lightX(i)
    const y =
      i === 2
        ? Math.min(139, Math.max(visibleWidth < 650 ? 103 : 84, viewTop + 33))
        : i === 1
          ? 174
          : 193
    const d = disc.getContext('2d')
    d.clearRect(0, 0, 224, 224)
    const bloom = d.createRadialGradient(112, 112, 6, 112, 112, 110)
    bloom.addColorStop(0, i === 2 ? '#fff4bedd' : '#ffcc68bd')
    bloom.addColorStop(0.38, i === 2 ? '#90bef045' : '#ffb26466')
    bloom.addColorStop(1, '#a2c1ff00')
    d.fillStyle = bloom
    d.fillRect(0, 0, 224, 224)
    d.beginPath()
    d.arc(112, 112, i === 2 ? 21 : 36, 0, tau)
    d.fillStyle = ['#fff9cd', '#ffdc73', '#fff7d7'][i]
    d.fill()
    if (i === 2) {
      for (const [dx, dy, r] of [
        [-5, -6, 7],
        [-11, 3, 4],
        [7, 8, 5],
        [12, 1, 3],
        [-1, 9, 2],
      ]) {
        d.fillStyle = '#d6976e29'
        d.beginPath()
        d.arc(112 + dx, 112 + dy, r, 0, tau)
        d.fill()
      }
    }
    d.globalCompositeOperation = 'destination-in'
    d.drawImage(skyMask, 112 - x, 112 - y)
    d.globalCompositeOperation = 'source-over'
    art.save()
    art.globalAlpha = strength
    art.drawImage(disc, x - 112, y - 112)
    art.restore()
  }
}
function litScene(high, phase) {
  const cache = lightPlates[Number(high)]
  if (cache[phase]) return cache[phase]
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const c = canvas.getContext('2d', { willReadFrequently: true })
  c.fillStyle = 'white'
  c.filter = 'blur(5px)'
  c.fill(high ? lagoon : shoreline)
  c.filter = 'none'
  const matte = c.getImageData(0, 0, W, H).data
  c.drawImage(high ? ridge : plate, 0, 0)
  const frame = c.getImageData(0, 0, W, H),
    rgba = frame.data
  const dawn = phase === 0,
    dusk = phase === 1,
    night = phase === 2
  // Illuminate the sky behind the existing mesa and palm silhouettes.
  const sunX = dawn ? 922 : dusk ? 567 : 903,
    sunY = dawn ? 193 : dusk ? 174 : 84
  const mask = !high ? c.createImageData(W, 218) : null
  const vault = c.createLinearGradient(0, 0, 0, 204)
  const bands = dawn
    ? ['#717bce', '#d6ade1', '#ffded0']
    : dusk
      ? ['#362c64', '#ce4662', '#ff9140']
      : ['#030c2b', '#092461', '#233e7b']
  c.fillStyle = vault
  let sky
  if (!high) {
    bands.forEach((color, i) =>
      vault.addColorStop(i === 1 ? 0.63 : i / 2, color),
    )
    c.fillStyle = vault
    c.fillRect(0, 0, W, 218)
    function haze(x, y, r, inner, outer) {
      const grad = c.createRadialGradient(x, y, 0, x, y, r)
      grad.addColorStop(0, inner)
      grad.addColorStop(1, outer)
      c.fillStyle = grad
      c.fillRect(x - r, y - r, r * 2, r * 2)
    }
    if (night) {
      let seed = 1457
      const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
      for (let n = 0; n < 865; n++) {
        const x = 200 + random() * 1400,
          y = random() * 206,
          r = 0.55 + random() ** 5 * 1.13
        c.fillStyle = random() > 0.5 ? '#fff6de' : '#b0dbff'
        c.globalAlpha = (0.53 + random() * 0.47) * (1 - (0.48 * y) / 206)
        c.beginPath()
        c.arc(x, y, r, 0, tau)
        c.fill()
        if (r > 1.61) {
          c.fillRect(x - 0.4, y - 3, 0.8, 6)
          c.fillRect(x - 2.5, y - 0.4, 5, 0.8)
          haze(x, y, 8, '#adcfff60', '#91bbff00')
        }
      }
      c.globalAlpha = 1
    } else haze(sunX, sunY, 310, dawn ? '#fff2bbdb' : '#ffad45cc', '#ff784600')
    sky = c.getImageData(0, 0, W, 218).data
  }
  for (let y = 0; y < H; y++) {
    const depth = high ? Math.min(1, y / 650) : clamp((y - 290) / 400)
    const horizon = high ? 0 : clamp(1 - Math.abs(y - 217) / 177)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      const r = rgba[i],
        g = rgba[i + 1],
        b = rgba[i + 2]
      const l = 0.28 * r + 0.57 * g + 0.15 * b
      const bright = clamp((l - 99) / 116)
      const sun = clamp(
        1 - Math.abs(x - (high ? sunX * 1.04 + 55 : sunX)) / 670,
      )
      const warm = clamp((r - b + 5) / 86)
      const sand = warm * bright
      // Rim light on the illuminated side of leaves, rocks and distant spires.
      const j = i - 4 * (W + (dawn ? -1 : 1))
      const edge =
        y > 0 && x > 0 && x < W - 1 ? clamp((l - rgba[j + 1] - 13) / 92) : 0
      const rim = edge * (0.18 + bright * 0.82)
      let R, G, B
      if (dawn) {
        R = 27 + 0.53 * r + 0.1 * b + sun * horizon * 33 + rim * 37
        G = 34 + 0.55 * g + 0.07 * b + sun * horizon * 16 + rim * 21
        B = 67 + 0.41 * b + 0.25 * r + rim * 26
      } else if (dusk) {
        const glow = horizon * (0.4 + sun * 0.6)
        R = 7 + 0.36 * r + 0.09 * b + 47 * sand + glow * 42 + rim * 144
        G = 9 + 0.29 * g + 0.055 * b + 17 * sand + glow * 6 + rim * 74
        B = 28 + 0.36 * b + 0.098 * r + rim * 4
      } else {
        R = 2 + 0.089 * r + 0.044 * b + 19 * sand + rim * 37
        G = 6 + 0.159 * g + 0.065 * b + 23 * sand + rim * 52
        B = 21 + 0.302 * b + 0.136 * l + 42 * sand + rim * 70
      }
      const wet = Math.max(
        matte[i + 3] / 255,
        y > 300 && g > r + 32 && b > r + 28 ? clamp((g - r - 27) / 60) : 0,
      )
      if (wet > 0) {
        const skyglow = (1 - depth) ** 2
        const teal = clamp((g - r + 15) / 80)
        const glass = clamp((l - 75) / 115)
        const w = wet * (0.55 + 0.45 * teal)
        if (dawn) {
          R = mix(R, 25 + r * 0.61 + b * 0.09 + skyglow * 77, w)
          G = mix(G, 32 + g * 0.68 + skyglow * 23, w)
          B = mix(B, 64 + b * 0.56 + skyglow * 23, w)
        } else if (dusk) {
          R = mix(R, 4 + r * 0.44 + skyglow * (38 + 54 * sun), w)
          G = mix(G, 6 + g * 0.436 + skyglow * 6, w)
          B = mix(B, 16 + b * 0.42 + skyglow * 15, w)
        } else {
          R = mix(R, 2 + r * 0.19 + glass * 3, w)
          G = mix(G, 2 + g * 0.245 + glass * 24, w)
          B = mix(B, 20 + b * 0.285 + glass * 24, w)
        }
      }
      // Leave the sunlit horizon bright while the bank is still in shade.
      if (dawn) {
        const exposure = 0.81 + 0.18 * horizon
        R *= exposure
        G *= exposure
        B *= exposure + 0.035
      }
      if (!high && y < 218) {
        const skyWeight = smooth((b - r - 94) / 39) * smooth((b - 162) / 64)
        mask.data[i + 3] = 255 * skyWeight
        const texture = (g - 0.27 * y - 125) * (night ? 0.05 : 0.18)
        R = mix(R, sky[i] + texture, skyWeight)
        G = mix(G, sky[i + 1] + texture, skyWeight)
        B = mix(B, sky[i + 2] + texture, skyWeight)
      }
      rgba[i] = R
      rgba[i + 1] = G
      rgba[i + 2] = B
    }
  }
  if (mask) skyMask.getContext('2d').putImageData(mask, 0, 0)
  c.putImageData(frame, 0, 0)
  cache[phase] = canvas
  return canvas
}

function fallbackScene(high) {
  art.save()
  art.drawImage(high ? ridge : plate, 0, 0, W, H)
  let coverage = Math.max(0, 1 - light[0] - light[1] - light[2])
  for (let i = 0; i < light.length; i++) {
    if (!light[i]) continue
    coverage += light[i]
    art.globalAlpha = clamp(light[i] / coverage)
    art.drawImage(litScene(high, i), 0, 0)
  }
  art.restore()
}
function halo(x, y, w, h, colour) {
  art.save()
  art.translate(x, y)
  art.scale(w, h)
  const glow = art.createRadialGradient(0, 0, 0, 0, 0, 1)
  glow.addColorStop(0, colour)
  glow.addColorStop(1, colour.slice(0, 7) + '00')
  art.fillStyle = glow
  art.fillRect(-1, -1, 2, 2)
  art.restore()
}
// Broken paths of light across the surface. Each facet swells and recedes
// with a different phase rather than blinking between random positions.
const facets = Array.from({ length: 210 }, (_, i) => [
  (i + 0.5) / 210,
  sin(151 * i) * cos(13 * i),
  0.5 + 0.5 * sin(i * 67.7),
  (i * 3.14) / 2.3,
])
function reflections(t, high) {
  if (light[2]) {
    art.save()
    for (let i = 0; i < 135; i++) {
      const [u, n, k, a] = facets[i]
      const x = 810 + 640 * sin(i * 223.55) + 3 * cos(t * 0.78 + a)
      const y =
        (high ? 102 : 310) + u * (high ? 513 : 234) + 2 * sin(t * 1.1 + i)
      const w = (0.5 + 0.5 * sin(a + t * (0.48 + k))) ** 3
      art.globalAlpha = light[2] * 0.63 * w
      oval(x, y, 1.1 + 1.9 * k, high ? 0.97 : 0.64, '#b1eeff')
      if (k > 0.81) oval(x + 1.5, y + 3, 1, 0.63, '#fff2d3')
    }
    art.restore()
  }
  const top = high ? 77 : 279,
    depth = high ? 713 : 403
  for (const [i, strength] of light.entries()) {
    if (!strength) continue
    const x0 = lightX(i)
    const x = high
      ? Math.min(ridgeLeft() + visibleWidth * 0.78, acrossPool(x0, 0).x)
      : x0
    const tint = ['#ffd6cd', '#ff7431', '#aad4ff'][i]
    art.save()
    art.globalAlpha = strength * (i === 0 ? 0.31 : i === 1 ? 0.59 : 0.2)
    halo(x, top + 45, high ? 362 : 280, depth * 0.87, tint + 'ce')
    for (const [f, n, k, a] of facets) {
      const y = top + depth * f ** 1.34
      const phase = t * (1.15 + 0.68 * k) + a
      const flare = 0.5 + 0.5 * sin(phase + 2 * sin(f * 22 + t * 0.62))
      const alpha =
        (0.12 + 0.85 * flare) * (1 - f * 0.8) * (1 - 0.67 * Math.abs(n))
      const dx = n * (41 + f * 163) * (high ? 1.35 : 1) + 7 * sin(t + f * 50)
      const size = (2 + 14 * k) * (1 + f * 0.73) * (0.25 + 0.92 * flare)
      art.globalAlpha = clamp(
        alpha * strength * (i === 0 ? 0.87 : i === 1 ? 1.49 : 1.26),
      )
      oval(
        x + dx,
        y + sin(phase) * 1.3,
        size,
        (high ? 1.65 : 1.06) * (0.36 + 0.78 * flare),
        k > 0.76 ? (i === 1 ? '#ffcd62' : '#fff3da') : tint,
        0.037 * sin(a),
      )
    }
    art.restore()
  }
}
function mist(t, high) {
  if (!light[0]) return
  art.save()
  const y = high ? 215 : 295
  for (let i = 0; i < 15; i++) {
    const x = 200 + i * 94 + 64 * sin(0.054 * t + i * 6.1)
    const height =
      y + (high ? Math.abs(860 - x) * 0.38 : Math.abs(830 - x) * 0.06)
    art.globalAlpha =
      light[0] * (0.1 + 0.08 * sin(0.14 * t + i * 3.2)) * (high ? 0.73 : 1)
    halo(
      x,
      height + 13 * sin(i * 11 + 0.1 * t),
      260 + 42 * cos(i),
      29 + 10 * sin(i),
      '#ffedffef',
    )
  }
  art.restore()
}

// Render the moving cels together, so the hat, pole and articulated casting
// arm are in the same light, with a thin illuminated edge facing the sky.
const figures = document.createElement('canvas')
const layer = figures.getContext('2d')
function paintForeground(draw) {
  const [dawn, dusk, night] = light
  if (!dawn && !dusk && !night) {
    draw()
    return
  }
  const main = art
  if (figures.width !== surface.width || figures.height !== surface.height) {
    figures.width = surface.width
    figures.height = surface.height
    layer.lineCap = layer.lineJoin = 'round'
  }
  layer.resetTransform()
  layer.clearRect(0, 0, figures.width, figures.height)
  layer.save()
  layer.setTransform(main.getTransform())
  art = layer
  try {
    draw()
  } finally {
    art = main
    layer.restore()
  }
  layer.save()
  layer.globalCompositeOperation = 'source-atop'
  for (const [strength, tint] of [
    [dawn * 0.29, '#827cbd'],
    [dusk * 0.47, '#37183d'],
    [night * 0.59, '#020c2b'],
  ]) {
    if (strength) {
      layer.globalAlpha = strength
      layer.fillStyle = tint
      layer.fillRect(0, 0, figures.width, figures.height)
    }
  }
  layer.restore()
  art.save()
  art.resetTransform()
  art.drawImage(figures, 0, 0)
  // Keep the sky-facing sliver of the silhouette. This also follows the
  // rod as it flexes, and the moving shoulder and brim during a cast.
  layer.save()
  layer.globalCompositeOperation = 'source-in'
  const rgb = [
    255 - 62 * night,
    180 + 36 * night + 26 * dawn,
    77 + 178 * night + 116 * dawn,
  ].join(',')
  const rim = layer.createLinearGradient(0, 0, 0, figures.height)
  for (const [stop, a] of [
    [0, 0.18],
    [0.35, 0.23],
    [0.53, 0.85],
    [1, 0.82],
  ])
    rim.addColorStop(stop, 'rgba(' + rgb + ',' + a + ')')
  layer.fillStyle = rim
  layer.fillRect(0, 0, figures.width, figures.height)
  layer.globalCompositeOperation = 'destination-out'
  const pixel = figures.width / W
  layer.drawImage(figures, (1 - 2 * dawn) * pixel, 1.45 * pixel)
  layer.restore()
  art.beginPath()
  art.rect(2, 3, figures.width - 4, figures.height - 3)
  art.clip()
  art.globalAlpha *= dusk * 0.8 + night * 0.78 + dawn * 0.49
  art.drawImage(figures, 0, 0)
  art.restore()
}
function campLight(t, high, push) {
  const power = light[1] * 0.86 + light[2]
  if (!power) return
  art.save()
  if (high) {
    art.translate(1332, 733)
    art.scale(0.29, 0.29)
    art.translate(-990, -655)
  } else {
    art.translate(originX, originY)
    art.scale(personScale, personScale)
    art.translate(1340 + push * 545, 876 + push * 245)
    art.scale(0.88, 0.88)
    art.translate(-1300, -860)
  }
  const flicker =
    0.94 + 0.036 * sin(5.3 * t) + 0.025 * sin(7.8 * t + cos(t * 2.1))
  art.globalAlpha = power * flicker
  art.globalCompositeOperation = 'screen'
  halo(1510, 857, 341, 75, '#ff801ac4')
  halo(1513, 809, 258, 186, '#ff5c0b82')
  halo(1536, 811, 80, 85, '#ff7411cc')
  art.translate(1537, 812)
  oval(0, 1, 23, 24, '#ff9d258f')
  oval(0, 4, 8, 15 * flicker, '#ffda58')
  oval(0, 7, 5, 10, '#fff9be')
  art.globalCompositeOperation = 'source-over'
  stroke(
    new Path2D('M-22 -23Q-15 0 -21 25 M21 -23Q15 0 21 25 M-28 5 Q0 14 29 5'),
    '#832f1282',
    2.5,
  )
  art.restore()
}

function floatGlint(t, g, drift, wave, high) {
  const weight = light[1] * 0.58 + light[2]
  if (weight <= 0 || (rig.mode !== 'water' && rig.mode !== 'reel')) return
  const f = floatPosition(t, g, drift, wave)
  const p = high ? acrossPool(f.x, f.y) : f
  art.save()
  art.globalAlpha = weight * (1 - clamp(dip(t) * 1.5))
  art.translate(p.x, p.y)
  art.scale(
    high ? 0.66 : Math.max(0.76, personScale),
    high ? 0.66 : Math.max(0.76, personScale),
  )
  halo(0, -3, 17, 15, '#ff7c3596')
  oval(0, -3, 5, 3, '#fb6428')
  oval(-0.5, -5, 4, 1.5, '#fff6c0')
  oval(0, 4 + wave, 3, 1, '#ff9962b3')
  art.restore()
}

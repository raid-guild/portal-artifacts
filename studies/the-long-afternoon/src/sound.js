// All beds are synthesized locally. The separate lengths, modulation and
// one-shot droplets keep the spring independent of the gusts and fish.
class OasisSound {
  enabled = false
  volume = 0.64
  layers = []
  nextLap = rand(4, 11)
  nextCall = rand(3, 8)
  make(seconds, write) {
    const rate = 24000,
      b = this.ctx.createBuffer(1, Math.round(seconds * rate), rate)
    write(b.getChannelData(0), rate)
    return b
  }
  // A collapsing pocket of air with a rising resonant frequency.
  bubble(out, rate, start, f, d, amp) {
    const offset = Math.floor(start * rate),
      length = Math.ceil(d * 6 * rate)
    for (let j = 0; j < length; j++) {
      const x = j / rate,
        phase = tau * f * x * (1 + (0.044 * x) / d)
      out[(offset + j) % out.length] +=
        amp * (1 - exp(-1900 * x)) * exp(-x / d) * sin(phase)
    }
  }
  play(b, pan, level, loop = false) {
    const c = this.ctx,
      source = c.createBufferSource(),
      p = c.createStereoPanner(),
      gain = c.createGain()
    source.buffer = b
    source.loop = loop
    p.pan.value = pan
    gain.gain.value = level
    source.connect(gain).connect(p).connect(this.bus)
    source.start()
    return { gain: gain.gain, panParam: p.pan, rate: source.playbackRate }
  }
  noise(lo, hi) {
    const a = 1 - exp((-tau * lo) / 24000),
      b = 1 - exp((-tau * hi) / 24000)
    let x = 0,
      y = 0,
      z = 0
    return () => {
      x += b * (rand(-1, 1) - x)
      y += b * (x - y)
      z += a * (y - z)
      return y - z
    }
  }
  init() {
    const ctx = (this.ctx = new AudioContext())
    this.bus = ctx.createGain()
    this.bus.gain.value = 0
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -13
    limiter.ratio.value = 5
    limiter.knee.value = 6
    this.bus.connect(limiter).connect(ctx.destination)
    for (const [type, pan, lo, hi, duration] of [
      ['wind', -0.67, 68, 388, 21.37],
      ['wind', 0.66, 80, 465, 25.67],
      ['leaf', 0.81, 790, 3940, 17.91],
      ['leaf', -0.63, 630, 2990, 23.36],
    ]) {
      const b = this.make(duration, (out, r) => {
        const noise = this.noise(lo, hi)
        for (let i = 0; i < out.length; i++)
          out[i] = noise() * (type === 'leaf' ? 0.22 : 0.86)
        if (type === 'leaf') {
          for (let j = 0; j < 430; j++) {
            const start = Math.floor(rand(0, out.length)),
              len = Math.floor(rand(410, 4200))
            const gain = rand(0.03, 0.72)
            for (let i = 0; i < len; i++)
              out[(start + i) % out.length] +=
                noise() * gain * sin((PI * i) / len) ** 2
          }
        }
        for (let i = 0; i < 480; i++) {
          out[i] *= i / 480
          out[out.length - i - 1] *= i / 480
        }
      })
      this.layers.push({ ...this.play(b, pan, 0, true), pan, type })
    }
  }
  async set(enabled) {
    if (enabled && !this.ctx) this.init()
    this.enabled = enabled
    if (!this.ctx) return
    clearTimeout(this.suspendTimer)
    if (enabled) await this.ctx.resume()
    else
      this.suspendTimer = setTimeout(() => {
        if (!this.enabled) this.ctx.suspend()
      }, 230)
    this.level()
  }
  level() {
    if (!this.ctx) return
    const c = this.ctx,
      g = this.bus.gain
    g.cancelScheduledValues(c.currentTime)
    g.setTargetAtTime(
      this.enabled ? this.volume ** 1.45 * 1.7 : 0,
      c.currentTime,
      this.enabled ? 0.31 : 0.025,
    )
  }
  tick(t) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const [dawn, dusk, night] = light
    const quiet = 1 - 0.32 * dawn - 0.19 * dusk - 0.49 * night
    if (t > this.nextCall) {
      const birds = dawn > dusk + night
      const strength = birds ? dawn : 0.54 * dusk + night
      if (strength > 0.22 && !trip.moving) this.shoreCall(birds, strength)
      this.nextCall = t + (birds ? rand(11, 44) : rand(8, 27))
    }
    for (const { gain, rate, type, pan } of this.layers) {
      const wind = Math.abs(
        breeze(t - (type === 'leaf' ? 1.06 : 0.15), 0.5 + pan * 0.5),
      )
      const v =
        type === 'wind' ? 0.017 + 0.175 * wind : 0.0007 + 0.043 * wind ** 1.31
      const height = altitude()
      gain.setTargetAtTime(
        (type === 'wind'
          ? v * (1 + 0.24 * height) + 0.014 * height
          : v * (1 - 0.4 * height)) *
          (1 - 0.51 * springCloseup()) *
          quiet,
        now,
        0.46,
      )
      rate.setTargetAtTime(0.86 + 0.25 * wind - 0.09 * night, now, 0.8)
    }
    if (t > this.nextLap) {
      const pan = rand(-0.44, 0.45)
      const wind = Math.abs(breeze(t - 0.8, 0.5 + pan * 0.5))
      this.nextLap = t + rand(5, 13) / (1 + wind * 2)
      if (wind < 0.07 || Math.random() > 0.36 + wind) return
      // A low wash that swells once and drains into the sand. No running
      // water loop or steady stream of high-frequency bubbles.
      const length = rand(1.5, 3.8)
      const b = this.make(length, (out, r) => {
        const wash = this.noise(145, rand(710, 1060))
        for (let i = 0; i < out.length; i++) {
          const u = i / out.length
          out[i] = wash() * sin(PI * u) ** 2 * (1.2 - u) * 0.12
        }
        for (let j = 0; j < 24; j++)
          this.bubble(
            out,
            r,
            rand(0.26, 0.76) * length,
            rand(220, 630),
            0.024,
            rand(0.002, 0.014),
          )
      })
      this.play(b, pan, 0.09 + 0.53 * wind)
    }
  }
  // Small phrases at the water's edge. Short glides at first light, soft
  // groups of stridulations after sunset, with irregular rests between.
  shoreCall(birds, strength) {
    const base = birds ? rand(1730, 2260) : rand(3200, 3950)
    const buffer = this.make(2.4, (out, rate) => {
      function note(start, duration, pitch, sweep, level) {
        let angle = 0
        for (let i = 0; i < duration * rate; i++) {
          const u = i / (duration * rate)
          const f =
            pitch *
            (1 + sweep * u + (birds ? 0.046 : 0.008) * sin(PI * u * 2.6))
          angle += (tau * f) / rate
          const env = sin(PI * u) ** (birds ? 1.8 : 1.25)
          out[Math.floor(start * rate) + i] +=
            level * env * (sin(angle) + 0.08 * sin(2 * angle))
        }
      }
      if (birds) {
        note(0, 0.21, base, 0.31, 0.7)
        note(0.22, 0.13, base * 1.26, -0.27, 0.5)
        if (Math.random() < 0.7) note(0.57, 0.28, base * 1.09, -0.12, 0.33)
      } else {
        const gap = rand(0.38, 0.59)
        const count = Math.floor(rand(2, 5))
        for (let j = 0; j < count; j++)
          for (let i = 0; i < 4; i++)
            note(
              gap * j + 0.044 * i,
              0.035,
              base * (1 + 0.01 * j),
              0.034,
              rand(0.27, 0.53) * sin((PI * (i + 1)) / 5),
            )
      }
    })
    const side = Math.random() < 0.5 ? 1 : -1
    this.play(
      buffer,
      side * rand(0.28, 0.75),
      strength * (birds ? 0.011 : 0.0075) * (1 - 0.48 * altitude()),
    )
  }
  upwelling(x) {
    if (!this.enabled || this.ctx?.state !== 'running') return
    const b = this.make(2.18, (out, r) => {
      const wash = this.noise(135, 745)
      for (let j = 0; j < out.length; j++) {
        const t = j / r
        out[j] =
          wash() *
          (0.016 + 0.009 * sin(8 * t)) *
          sin((PI * j) / out.length) ** 2
      }
      // Air shifting underneath the rocks, softer than the pops above it.
      for (let i = 0; i < 22; i++) {
        const t = rand(0.08, 1.88)
        this.bubble(
          out,
          r,
          t,
          rand(133, 375),
          rand(0.023, 0.057),
          0.011 * sin((PI * t) / 2.1) ** 2,
        )
      }
    })
    this.play(b, panAt(x) * 0.42, 0.84)
  }
  vent(x, size) {
    if (!this.enabled || this.ctx?.state !== 'running') return
    const f = rand(755, 892) / Math.min(4.65, size)
    const b = this.make(0.31, (out, r) => {
      this.bubble(out, r, 0.003, f, 0.035, 0.048)
      this.bubble(out, r, 0.012, f * 1.56, 0.019, 0.021)
      this.bubble(out, r, 0.047, f * 0.77, 0.029, 0.012)
    })
    this.play(
      b,
      panAt(x),
      (1 - 0.66 * altitude()) *
        (0.31 + 0.057 * size) *
        mix(x < viewLeft ? 0.32 : 1, 2.1, springCloseup()),
    )
  }
  nibble(x) {
    if (!this.enabled || this.ctx?.state !== 'running') return
    const b = this.make(0.32, (out, rate) => {
      this.bubble(out, rate, 0.025, rand(365, 445), 0.019, 0.038)
      this.bubble(out, rate, 0.146, rand(610, 715), 0.012, 0.018)
    })
    this.play(b, panAt(x), 0.68 * (1 - 0.5 * altitude()))
  }
  drop(x) {
    if (!this.enabled || !this.ctx) return
    const b = this.make(0.31, (out, r) => {
      this.bubble(out, r, 0.001, rand(413, 531), 0.019, 0.083)
      this.bubble(out, r, 0.036, rand(690, 928), 0.009, 0.032)
    })
    this.play(b, panAt(x), 0.85)
  }
  // Short resonances from the pawl, spool and wooden grip. A shared
  // impulse shape keeps the bail and crank in the same acoustic space.
  click(out, r, time, pitch, level) {
    const offset = Math.floor(time * r)
    for (let i = 0; i < 0.064 * r && i + offset < out.length; i++) {
      const x = i / r,
        a = tau * pitch * x
      out[offset + i] +=
        level *
        (1 - exp(-x * 6200)) *
        ((0.48 * sin(a) + 0.31 * sin(2.72 * a)) * exp(-x * 245) +
          0.32 * sin(0.51 * a) * exp(-x * 89) +
          rand(-0.5, 0.5) * exp(-x * 580))
    }
  }
  // Two isolated cues. Fabric folds against sandstone, then the long
  // release of air. Breathing after that is entirely visual.
  settle(x, exhale) {
    if (!this.enabled || this.ctx?.state !== 'running') return
    const b = this.make(exhale ? 2.64 : 1.45, (out, rate) => {
      const soft = this.noise(90, exhale ? 620 : 910)
      const high = this.noise(exhale ? 580 : 1350, exhale ? 1320 : 3900)
      for (let i = 0; i < out.length; i++) {
        const t = i / rate
        const u = i / out.length
        if (exhale) {
          const flow = sin(PI * u ** 0.67) ** 2 * (1 + 0.056 * sin(17 * t))
          out[i] = flow * (0.07 * soft() + 0.019 * high() * (1 - u))
        } else {
          const brush =
            sin(PI * clamp(t / 0.76)) ** 2 +
            0.63 * sin(PI * clamp((t - 0.62) / 0.83)) ** 2
          out[i] =
            brush *
            (0.027 * high() + 0.054 * soft()) *
            (0.82 + 0.18 * cos(79 * t))
        }
      }
    })
    this.settling = this.play(b, panAt(x) * 0.74, exhale ? 0.36 : 0.4).gain
  }
  endSettle() {
    this.settling?.setTargetAtTime(0, this.ctx.currentTime, 0.07)
    this.settling = null
  }
  // A low padded step and a little piston chatter disappear into the
  // opening wind. Contacts use the same quarter-stride as the drawing.
  walker(t, dt) {
    if (t > 11 || !this.enabled || this.ctx?.state !== 'running') return
    const beat = strideTime / 4
    const impact = t - 0.19 * strideTime
    if (Math.floor(impact / beat) === Math.floor((impact - dt) / beat)) return
    const rumble = this.noise(54, 250)
    const pitch = rand(72, 83)
    const b = this.make(0.84, (out, rate) => {
      for (let i = 0; i < out.length; i++) {
        const age = i / rate
        const tap = Math.max(0, age - 0.127)
        const thud = sin(tau * (pitch * age + 1.55 * (1 - exp(-26 * age))))
        const rattle = sin(tau * 230 * tap) * exp(-27 * tap)
        out[i] =
          smooth(age / 0.018) *
          ((0.28 * thud + 1.4 * rumble()) * exp(-7 * age) + 0.062 * rattle)
      }
    })
    this.play(b, panAt(walkerPosition(t, bankRoute).x), 0.017 * exp(-0.29 * t))
  }
  sand(x, plant = false) {
    if (!this.enabled || !this.ctx) return
    const b = this.make(0.39, (out, r) => {
      const body = this.noise(60, 375),
        grain = this.noise(530, 3370)
      // A muted heel impact, then sand shifting as the weight rolls forward.
      const scuff = rand(0.14, 0.23)
      const pressure = this.noise(125, 970)
      const tail = rand(0.17, 0.26)
      for (let i = 0; i < out.length; i++) {
        const t = i / r
        const hit = body()
        out[i] =
          hit * (plant ? 0.25 : 0.34) * sin(PI * clamp(t / 0.128)) ** 2 +
          grain() *
            0.042 *
            sin(PI * clamp(t / scuff)) ** 2 *
            (0.6 + 0.4 * cos(61 * t))
        if (!plant) {
          const roll = sin(PI * clamp((t - 0.056) / tail)) ** 2
          out[i] +=
            hit * 0.18 * (1 - exp(-t * 220)) * exp(-t * 23) +
            roll * (0.073 * pressure() + 0.021 * grain())
        }
      }
      if (plant) {
        this.click(out, r, 0.02, 492, 0.13)
        this.click(out, r, 0.089, 859, 0.066)
      }
    })
    this.play(
      b,
      2 * clamp((x - viewLeft) / visibleWidth) - 1,
      plant ? 0.64 : rand(0.18, 0.26) * (1 - 0.94 * springCloseup()),
    )
  }
  pickup(x) {
    if (!this.enabled) return
    const b = this.make(drawTime, (out, r) => {
      this.click(out, r, 0.004, rand(736, 785), 0.13)
      this.click(out, r, 0.043, 1480, 0.058)
      const hiss = this.noise(640, 2900)
      for (let i = 0; i < out.length; i++) {
        const u = i / out.length
        out[i] += hiss() * 0.045 * sin(PI * u) ** 2
      }
    })
    this.play(b, panAt(x), 0.54)
  }
  cast(x, end, power) {
    if (!this.enabled) return
    const span = releaseTime + flightDuration(power)
    const b = this.make(span, (out, r) => {
      const rush = this.noise(140, 1370)
      const line = this.noise(960, 4870)
      let phase = 0
      for (let i = 0; i < out.length; i++) {
        const t = i / r,
          u = clamp((t - releaseTime) / (span - releaseTime))
        const snap = exp(-(((t - (releaseTime - 0.025)) / 0.11) ** 2))
        const trail = sin(PI * Math.sqrt(u)) ** 1.7
        phase += (tau * (1060 - 612 * u + 37 * sin(38 * t))) / r
        out[i] =
          snap * (rush() * 0.25 + line() * 0.044) +
          trail *
            (line() * 0.042 + sin(phase) * 0.0028) *
            (1 + 0.22 * sin(phase * 0.044))
      }
      this.click(out, r, releaseTime + 0.012, rand(1030, 1110), 0.065)
    })
    const s = this.play(b, panAt(x), 0.55 + 0.27 * power)
    s.panParam.setValueAtTime(panAt(x), this.ctx.currentTime)
    s.panParam.linearRampToValueAtTime(panAt(end), this.ctx.currentTime + span)
  }
  plop(x, power) {
    if (!this.enabled) return
    const pitch = rand(315, 352) - power * 76
    const b = this.make(0.65, (out, r) => {
      const water = this.noise(370, 3070)
      for (let i = 0; i < out.length; i++)
        out[i] = water() * 0.102 * (1 - exp(-i / 83)) * exp((-i * 21) / r)
      this.bubble(out, r, 0.011, pitch, 0.037, 0.113)
      this.bubble(out, r, 0.055, pitch * 1.56, 0.02, 0.046)
      for (let i = 0; i < 13; i++)
        this.bubble(
          out,
          r,
          rand(0.076, 0.33),
          rand(610, 1660),
          0.012,
          rand(0.005, 0.016),
        )
    })
    this.play(b, panAt(x), 0.58 + 0.16 * power)
  }
  windIn(x, last, floatX, remaining) {
    if (!this.enabled) return
    const pitch = rand(0.935, 1.05) + 0.075 * (1 - remaining)
    const b = this.make(0.44, (out, r) => {
      const rub = this.noise(390, 2140)
      for (let i = 0; i < out.length; i++) {
        const u = clamp(i / (crankTime * r))
        out[i] = rub() * 0.065 * sin(PI * u) ** 1.45
      }
      // Tooth spacing follows the handle's acceleration and braking.
      for (let i = 0; i < 7; i++) {
        const t = (crankTime * Math.acos(1 - (2 * (i + 0.25)) / 7)) / PI
        this.click(out, r, t, pitch * (i % 2 ? 1384 : 968), rand(0.046, 0.079))
      }
      this.click(out, r, 0.304, last ? 550 : 648, last ? 0.13 : 0.076)
    })
    this.play(b, panAt(x), 0.58)
    // Small beads pulled across the surface sound at the float, separated
    // from the dry ratchet beside the angler.
    const beads = this.make(0.47, (out, r) => {
      for (let i = 0; i < 5; i++)
        this.bubble(
          out,
          r,
          rand(0.09, 0.34),
          rand(560, 1170),
          0.014,
          rand(0.008, 0.018),
        )
    })
    this.play(beads, panAt(floatX), 0.48)
  }
  splash(x, size) {
    if (!this.enabled || !this.ctx) return
    const tone = rand(0.93, 1.07) / Math.sqrt(size)
    const b = this.make(0.94, (out, r) => {
      const noise = this.noise(250, 2630)
      for (let i = 0; i < out.length; i++)
        out[i] = noise() * 0.18 * (1 - exp(-i / 152)) * exp((-i * 10) / r)
      this.bubble(out, r, 0.021, tone * rand(164, 203), 0.035, 0.12)
      this.bubble(out, r, 0.053, 395 * tone, 0.019, 0.056)
      for (let i = 0; i < 78 * size; i++)
        this.bubble(
          out,
          r,
          0.55 * Math.random() ** 2,
          rand(440, 2070),
          0.012,
          rand(0.003, 0.021),
        )
    })
    this.play(b, panAt(x), size * 0.55)
  }
}

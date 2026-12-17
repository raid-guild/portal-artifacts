const TAU = Math.PI * 2;
const AMBER = '#ffc272';
const ORANGE = '#ff793f';
const CYAN = '#77f6ef';
const WHITE = '#fff4d6';
const WARM = [255, 153, 67];
const COOL = [36, 249, 245];
const rgba = (color, alpha) => `rgba(${color.join(',')},${alpha})`;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Generate an eight-sided face on each side of the cage, leaving a bevel at the corners.
const faceOutline = [
  [-.82, -1], [.82, -1], [1, -.82], [1, .82],
  [.82, 1], [-.82, 1], [-1, .82], [-1, -.82],
];
const faces = [
  (u, v) => [u, v, 1], (u, v) => [u, v, -1],
  (u, v) => [1, u, v], (u, v) => [-1, u, v],
  (u, v) => [v, 1, u], (u, v) => [v, -1, u],
].map(place => ({
  outline: faceOutline.map(([u, v]) => place(u, v)),
  inner: faceOutline.map(([u, v]) => place(.88 * u, .88 * v)),
  grid: [-.6, -.4, -.2, 0, .2, .4, .6].flatMap(u => [
    [place(u, -.87), place(u, .87)],
    [place(-.87, u), place(.87, u)],
  ]),
  braces: faceOutline.map(([u, v]) => [place(u, v), place(u * .88, v * .88)]),
  center: place(0, 0),
  emblem: [[0, -.15], [.15, 0], [0, .15], [-.15, 0]].map(([u, v]) => place(u, v)),
}));

const octahedron = [[0, -.78, 0], [.56, 0, 0], [0, 0, .56], [-.56, 0, 0], [0, 0, -.56], [0, .78, 0]];
const facets = Array.from({ length: 4 }, (_, i) => {
  const edge = i + 1;
  const next = (i + 1) % 4 + 1;
  return [[0, edge, next], [5, next, edge]];
}).flat();

function line(ctx, ax, ay, bx, by) {
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();
}

function absolutePath(ctx, points, closed = false) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  if (closed) ctx.closePath();
}

function arc(ctx, radius, first = 0, last = TAU) {
  ctx.beginPath();
  ctx.arc(0, 0, radius, first, last);
  ctx.stroke();
}

function radialTick(ctx, angle, inner, outer) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  line(ctx, dx * inner, dy * inner, dx * outer, dy * outer);
}

function glow(ctx, x, y, radius, color, amount) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, rgba(color, amount));
  gradient.addColorStop(.24, rgba(color, amount * .62));
  gradient.addColorStop(.57, rgba(color, amount * .16));
  gradient.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function projector(yaw, pitch, roll, scale) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  return ([x, y, z]) => {
    const across = cy * x + sy * z;
    const rotatedDepth = cy * z - sy * x;
    const up = cp * y - sp * rotatedDepth;
    const depth = sp * y + cp * rotatedDepth;
    const zoom = scale * 5.7 / (5.7 - depth);
    return [(cr * across - sr * up) * zoom, (sr * across + cr * up) * zoom, depth];
  };
}

function brightPath(ctx, points, color, intensity, closed = true) {
  absolutePath(ctx, points, closed);
  ctx.strokeStyle = color;
  ctx.globalAlpha = intensity * .16;
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.globalAlpha = intensity * .32;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.globalAlpha = intensity;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.globalAlpha = intensity * .68;
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = .46;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export function createResonanceArt(canvas) {
  const ctx = canvas.getContext('2d');
  const backdrop = document.createElement('canvas');
  const background = backdrop.getContext('2d', { alpha: false });
  const grain = document.createElement('canvas');
  grain.width = grain.height = 128;
  const texture = grain.getContext('2d');
  const image = texture.createImageData(grain.width, grain.height);
  const random = randomGenerator(7162);
  for (let i = 0; i < image.data.length; i += 4) {
    const value = random() > .53 ? 255 : 0;
    image.data[i] = value;
    image.data[i + 1] = value * .80;
    image.data[i + 2] = value * .57;
    image.data[i + 3] = Math.floor(random() * 21);
  }
  texture.putImageData(image, 0, 0);

  const stars = Array.from({ length: 130 }, () => ({
    x: random(), y: random(), scale: random(), flicker: random() * TAU,
  }));
  const particles = Array.from({ length: 80 }, () => ({}));
  let count = 0;
  let width = 0, height = 0, scale = 1;
  let centerX = 0, centerY = 0, radius = 1;
  let pulseKind = 'idle', pulseAge = 99, pulseChain = 0;
  let paused = false;

  function resize(nextWidth, nextHeight, dpr = 1) {
    width = Math.max(1, nextWidth);
    height = Math.max(1, nextHeight);
    scale = clamp(dpr || 1, 1, 2);
    paused = false;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // The scenery is softly lit by design. Keep its cached surface at CSS resolution.
    backdrop.width = Math.round(width);
    backdrop.height = Math.round(height);
    const portrait = width < height;
    centerX = width * .5;
    const compact = portrait && width <= 700 && height < 760;
    centerY = height * (compact ? .517 : portrait ? .485 : .49);
    radius = Math.min(width * (portrait ? .45 : .32),
      height * (compact ? .224 : portrait ? .29 : height < 540 ? .32 : .335));
    background.fillStyle = '#100d0a';
    background.fillRect(0, 0, width, height);
    glow(background, centerX, centerY, radius * 2.15, [112, 51, 18], .45);
    glow(background, centerX, centerY - radius * .16, radius * 1.22, [151, 68, 23], .17);
    glow(background, width * .11, height * .72, width * .31, [96, 50, 23], .15);
    glow(background, width * .97, height * .32, width * .35, [85, 42, 14], .14);

    background.fillStyle = background.createPattern(grain, 'repeat');
    background.fillRect(0, 0, width, height);
    background.fillStyle = 'rgba(0,0,0,.18)';
    for (let y = .5; y < height; y += 4) background.fillRect(0, y, width, 1);

    // Broad, low-contrast Cartesian graticule behind the circular instrument.
    const grid = Math.max(23, radius * .117);
    background.strokeStyle = '#bd793017';
    background.lineWidth = .65;
    for (let x = centerX % grid; x < width; x += grid) line(background, x, 0, x, height);
    for (let y = centerY % grid; y < height; y += grid) line(background, 0, y, width, y);
    background.fillStyle = '#c18d4626';
    for (let x = centerX % (grid * 2); x < width; x += grid * 2) {
      for (let y = centerY % (grid * 2); y < height; y += grid * 2) {
        background.fillRect(x - 1.25, y - .4, 2.5, .8);
        background.fillRect(x - .4, y - 1.25, .8, 2.5);
      }
    }

    background.save();
    background.translate(centerX, centerY);
    const ringWidths = [[1.13, .08], [1.087, .16], [1.035, .21], [1, .42], [.92, .24], [.875, .12], [.74, .16], [.57, .11], [.32, .15]];
    background.lineWidth = .7;
    for (const [distance, alpha] of ringWidths) {
      background.strokeStyle = rgba(WARM, alpha);
      arc(background, radius * distance);
    }
    background.strokeStyle = '#eeb16447';
    background.lineWidth = 1;
    for (let i = 0; i < 144; i++) {
      const angle = i / 144 * TAU;
      const major = i % 12 === 0;
      background.strokeStyle = rgba(WARM, major ? .63 : i % 4 === 0 ? .32 : .17);
      radialTick(background, angle, radius * (major ? .946 : i % 4 === 0 ? .961 : .975), radius * .993);
      if (major) {
        background.strokeStyle = '#f9a84b54';
        radialTick(background, angle, radius * 1.047, radius * 1.065);
      }
    }
    background.strokeStyle = '#ffaa4a3e';
    background.setLineDash([1, 5]);
    arc(background, radius * .895);
    arc(background, radius * 1.073);
    line(background, -radius * 1.18, 0, radius * 1.18, 0);
    line(background, 0, -radius * 1.18, 0, radius * 1.18);
    background.setLineDash([]);
    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 2;
      background.strokeStyle = '#ef9a4694';
      arc(background, radius * 1.111, angle - .13, angle + .13);
      background.fillStyle = '#e8b08178';
      background.fillRect(Math.cos(angle) * radius * 1.145 - 2, Math.sin(angle) * radius * 1.145 - 2, 4, 4);
    }
    for (const sign of [-1, 1]) {
      const begin = sign * radius * 1.16;
      const end = sign * Math.max(radius * 1.18, width * .46);
      background.strokeStyle = '#c48d4a46';
      line(background, begin, 0, end, 0);
      for (let x = radius * 1.18; x < width * .463; x += grid * .5) {
        line(background, sign * x, -2.5, sign * x, 2.5);
      }
    }
    background.restore();

    const edge = background.createRadialGradient(centerX, centerY, radius * .72,
      centerX, centerY, Math.hypot(centerX, centerY));
    edge.addColorStop(0, 'rgba(0,0,0,0)');
    edge.addColorStop(.62, 'rgba(0,0,0,.25)');
    edge.addColorStop(1, 'rgba(0,0,0,.67)');
    background.fillStyle = edge;
    background.fillRect(0, 0, width, height);
  }

  function pulse(kind, chain = 0) {
    pulseKind = kind;
    pulseChain = chain;
    pulseAge = 0;
    const discharge = kind === 'discharge';
    count = discharge ? 78 : kind === 'perfect' ? 45 : kind === 'good' ? 26 : kind === 'miss' ? 14 : 10;
    for (let i = 0; i < count; i++) {
      const particle = particles[i];
      const angle = (i / count) * TAU + random() * .35;
      particle.x = Math.cos(angle);
      particle.y = Math.sin(angle);
      particle.start = (.15 + random() * .47) * (discharge ? 1.28 : 1);
      particle.speed = .20 + random() * 1.65;
      particle.size = 1 + random() * (discharge ? 6 : 3.2);
      particle.delay = random() * .064;
      particle.life = .25 + random() * (discharge ? .74 : .42);
      particle.color = kind === 'miss' ? ORANGE : [CYAN, AMBER, WHITE, ORANGE][i % 4];
    }
  }

  function trace(time, chain, charge, reduced) {
    const amplitude = radius * (.057 + Math.min(chain,16) * .0016 + charge * .086);
    const span = Math.max(radius * 1.81, width * .5);
    const ramp = ctx.createLinearGradient(-span, 0, span, 0);
    ramp.addColorStop(0, '#ed8f3a05');
    ramp.addColorStop(.23, '#e68d4176');
    ramp.addColorStop(.38, '#f0ac5d6a');
    ramp.addColorStop(.5, '#bd71321f');
    ramp.addColorStop(.63, '#f0ac5d6a');
    ramp.addColorStop(.78, '#e68d4176');
    ramp.addColorStop(1, '#ed8f3a05');
    ctx.strokeStyle = ramp;
    const offset = reduced ? 0 : time * 2.15;
    for (let j = 0; j < 3; j++) {
      ctx.globalAlpha = j === 0 ? .77 : .39;
      ctx.lineWidth = j === 0 ? 1 : .7;
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const x = span * (i / 90 - 1);
        const u = x / radius;
        const envelope = (.4 + .6 * Math.abs(Math.sin(u * 2.7))) * clamp(Math.abs(u) * .64, .13, 1);
        const base = Math.sin(u * 12.6 - offset + .56 * j)
          + .41 * Math.cos(u * 22 + offset * 1.82 + j)
          + .16 * Math.sin(u * 52.1 + 2.8 * offset);
        const y = base * envelope * amplitude * (1 - j * .24) + (j - 1) * radius * .063;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function timingDial(phase, period, perfectWindow, goodWindow, active) {
    const top = -Math.PI * .5;
    const perfect = TAU * perfectWindow / period;
    const good = TAU * goodWindow / period;
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#5ad1c98a';
    arc(ctx, radius * .918, top - good, top + good);
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#79e6d2a1';
    arc(ctx, radius * .943, top - good, top + good);
    ctx.strokeStyle = '#6edbd09f';
    radialTick(ctx, top - good, radius * .904, radius * .959);
    radialTick(ctx, top + good, radius * .904, radius * .959);
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#4be4d336';
    arc(ctx, radius * .918, top - perfect, top + perfect);
    ctx.lineWidth = 3.3;
    ctx.strokeStyle = CYAN;
    arc(ctx, radius * .918, top - perfect, top + perfect);
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = '#e1fff5';
    arc(ctx, radius * .918, top - perfect, top + perfect);
    ctx.fillStyle = '#b9fff1';
    absolutePath(ctx, [[-3.6, -radius * .888], [3.6, -radius * .888], [0, -radius * .858]], true);
    ctx.fill();

    const angle = top + (phase - .5) * TAU;
    const isAligned = Math.abs(phase - .5) * period <= perfectWindow;
    const color = isAligned ? CYAN : AMBER;
    const heat = isAligned ? COOL : WARM;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    const trail = .75;
    for (let i = 6; i >= 0; i--) {
      ctx.strokeStyle = rgba(heat, (i + 1) * (active ? .062 : .039));
      ctx.lineWidth = 3;
      const start = angle - trail + trail * i / 7;
      arc(ctx, radius, start, start + trail / 7 + .003);
    }
    glow(ctx, x, y, radius * .18, heat, isAligned ? .39 : .26);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.3;
    radialTick(ctx, angle, radius * .894, radius * 1.044);
    ctx.fillStyle = color;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    absolutePath(ctx, [[-11, 0], [0, -6.3], [11, 0], [0, 6.3]], true);
    ctx.fill();
    ctx.fillStyle = WHITE;
    ctx.fillRect(-2, -1.5, 4, 3);
    ctx.restore();
  }

  function brackets(armed, strike) {
    const half = radius * .48;
    const span = radius * .14;
    const corners = [-1, 1].flatMap(x => [-1, 1].map(y => [x, y]));
    for (const [x, y] of corners) {
      const path = [[x * half, y * (half - span)], [x * half, y * half], [x * (half - span), y * half]];
      absolutePath(ctx, path);
      ctx.strokeStyle = armed ? '#7affeb46' : '#a7d6bd17';
      ctx.lineWidth = 7 + 2 * strike;
      ctx.stroke();
      ctx.strokeStyle = armed ? '#aafff6' : '#568780a4';
      ctx.lineWidth = armed ? 1.4 : 1;
      ctx.stroke();
      ctx.fillStyle = armed ? '#eafff6' : '#72aaa7';
      ctx.fillRect(x * (half + 4) - 1.3, y * (half + 4) - 1.3, 2.6, 2.6);
    }
  }

  function cage(phase, cycle, time, charge, strike, size, hot, reduced) {
    const offset = phase - .5;
    const snap = reduced ? 0 : strike * .74;
    const yaw = (cycle + offset * (1 - snap)) * Math.PI * .5;
    const pitch = Math.sin(offset * TAU) * .48 * (1 - snap);
    const roll = Math.sin(offset * TAU) * .20 * (1 - snap);
    const project = projector(yaw, pitch, roll, radius * .386 * size);
    const planes = faces.map(face => ({
      face,
      depth: project(face.center)[2],
      outline: face.outline.map(project),
    })).sort((a, b) => a.depth - b.depth);

    function drawFace({ face, depth, outline }) {
      const front = depth > -.02;
      const highlight = clamp(.24 + .73 * (depth + 1) / 2, 0, 1);
      absolutePath(ctx, outline, true);
      ctx.fillStyle = front ? '#c5763312' : '#401e1278';
      ctx.fill();
      ctx.strokeStyle = rgba(WARM, front ? .23 * highlight : .12);
      ctx.lineWidth = .7;
      ctx.beginPath();
      for (const [a, b] of face.grid) {
        const p = project(a);
        const q = project(b);
        ctx.moveTo(p[0], p[1]);
        ctx.lineTo(q[0], q[1]);
      }
      for (const [a, b] of face.braces) {
        const p = project(a);
        const q = project(b);
        ctx.moveTo(p[0], p[1]);
        ctx.lineTo(q[0], q[1]);
      }
      ctx.stroke();
      absolutePath(ctx, face.inner.map(project), true);
      ctx.strokeStyle = rgba(WARM, front ? .44 * highlight : .13);
      ctx.stroke();
      brightPath(ctx, outline, hot ? ORANGE : AMBER, front ? highlight : highlight * .54);
      if (!front) return;
      ctx.fillStyle = rgba(WARM, .61 * highlight);
      absolutePath(ctx, face.emblem.map(project), true);
      ctx.strokeStyle = rgba(WARM, .43 * highlight);
      ctx.stroke();
      for (let i = 0; i < outline.length; i += 2) {
        const [x, y] = outline[i];
        ctx.fillStyle = '#f29453';
        ctx.globalAlpha = highlight * .59;
        ctx.fillRect(x - 2.4, y - 2.4, 4.8, 4.8);
        ctx.fillStyle = WHITE;
        ctx.fillRect(x - .8, y - .8, 1.6, 1.6);
      }
      ctx.globalAlpha = 1;
    }

    planes.filter(plane => plane.depth <= .015).forEach(drawFace);

    // A second cage occupies true depth, with connectors to the outer corners.
    for (const face of faces) {
      const inner = face.outline.map(point => project(point.map(value => value * .64)));
      absolutePath(ctx, inner, true);
      ctx.strokeStyle = '#ff994b76';
      ctx.lineWidth = .85;
      ctx.stroke();
      ctx.strokeStyle = '#e68b3d43';
      for (let i = 0; i < inner.length; i += 2) {
        const outer = project(face.outline[i]);
        line(ctx, inner[i][0], inner[i][1], outer[0], outer[1]);
      }
    }

    const coreGain = .93 + charge * .33 + strike * .35;
    const core = projector(-yaw * .77 + .72, pitch * -.62 + .17, -.26,
      radius * .33 * size * (1 + .04 * Math.sin(time * 3)));
    const vertices = octahedron.map(core);
    const surfaces = facets.map(face => ({
      vertices: face.map(index => vertices[index]),
      depth: face.reduce((sum, index) => sum + vertices[index][2], 0) / 3,
    })).sort((a, b) => a.depth - b.depth);
    ctx.globalCompositeOperation = 'screen';
    glow(ctx, 0, 0, radius * .37 * size, COOL, coreGain * .43);
    glow(ctx, 0, 0, radius * .14 * size, COOL, coreGain * .53);
    for (const surface of surfaces) {
      const strength = clamp(.34 + surface.depth * .83, .11, .86);
      absolutePath(ctx, surface.vertices, true);
      ctx.fillStyle = rgba(COOL, strength * coreGain * .49);
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = rgba(COOL, strength * .18);
      ctx.stroke();
      ctx.lineWidth = 1.05;
      ctx.strokeStyle = rgba([174, 255, 246], strength * coreGain);
      ctx.stroke();
    }

    const coreRadius = Math.max(3, radius * .025 * size);
    const flare = radius * (.24 + strike * .18) * size;
    glow(ctx, 0, 0, coreRadius * 5, COOL, coreGain * .56);
    const streak = ctx.createLinearGradient(-flare, 0, flare, 0);
    streak.addColorStop(0, '#52f5e800');
    streak.addColorStop(.5, '#b9fff4cf');
    streak.addColorStop(1, '#52f5e800');
    ctx.strokeStyle = streak;
    ctx.lineWidth = .9;
    line(ctx, -flare, 0, flare, 0);
    ctx.fillStyle = '#ddfff6';
    absolutePath(ctx, [[0, -coreRadius * 2.05], [coreRadius, 0], [0, coreRadius * 2.05], [-coreRadius, 0]], true);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    planes.filter(plane => plane.depth > .015).forEach(drawFace);
  }

  function bursts(reduced, discharge) {
    if (pulseAge > 1) return;
    const miss = pulseKind === 'miss';
    const start = pulseKind === 'start';
    const heat = miss ? WARM : COOL;
    const age = Math.max(0, pulseAge - (discharge ? .16 : 0));
    const intensity = Math.max(0, 1 - age / (discharge ? .7 : .43));
    ctx.globalCompositeOperation = 'screen';
    glow(ctx, 0, 0, radius * (miss ? .8 : 1.3), heat,
      intensity * (reduced ? .071 : discharge ? .27 : start ? .08 : .17));
    if (!reduced) {
      // A short diagonal phosphor cut follows the crystal's impact.
      const cutLife = discharge ? .34 : .21;
      if (!miss && !start && age < cutLife && (!discharge || pulseAge >= .16)) {
        const t = age / cutLife;
        const reach = radius * (discharge ? 2.35 : 1.65);
        ctx.save();
        ctx.rotate(pulseChain % 2 ? -.24 : .20);
        const sweep = ctx.createLinearGradient(-reach,0,reach,0);
        sweep.addColorStop(0,'#ff672000');
        sweep.addColorStop(.26,'#ff832e');
        sweep.addColorStop(.5,'#ffffff');
        sweep.addColorStop(.74,'#53fff7');
        sweep.addColorStop(1,'#00cce300');
        ctx.fillStyle=sweep;
        for(let i=-2;i<=2;i++) {
          const y=i*radius*(.015+t*.095);
          const h=(i===0 ? .07 : .014)*radius*(1-t)*(discharge ? 1.8 : 1);
          ctx.globalAlpha=(1-t)**2*(i===0 ? .93 : .54);
          ctx.fillRect(-reach,y-h/2,reach*2,h);
        }
        ctx.restore();
      }
      ctx.lineWidth = discharge ? 1.9 : 1.15;
      for (let i = 0; i < (discharge ? 4 : 2); i++) {
        const progress = Math.max(0, age - i * .072);
        const distance = radius * (.31 + progress * (discharge ? 2.15 : 1.27) + i * .024);
        ctx.strokeStyle = rgba(i % 2 ? WARM : heat, Math.pow(intensity, 1.3) * (i === 0 ? .68 : .37));
        ctx.beginPath();
        const sides = i % 2 ? 4 : 8;
        for (let j = 0; j <= sides; j++) {
          const angle = j * TAU / sides - Math.PI * .25 + progress * (i % 2 ? 1.2 : -.48);
          const x = distance * Math.cos(angle);
          const y = distance * Math.sin(angle);
          if (j === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      for (let i = 0; i < count; i++) {
        const particle = particles[i];
        const life = age - particle.delay;
        if (life < 0 || life >= particle.life) continue;
        const fade = 1 - life / particle.life;
        const distance = radius * (particle.start + particle.speed * life);
        const px = particle.x * distance;
        const py = particle.y * distance;
        const streak = particle.size * (2 + 4 * fade);
        ctx.globalAlpha = fade * (i % 3 === 0 ? .83 : .63);
        ctx.strokeStyle = particle.color;
        ctx.fillStyle = particle.color;
        ctx.lineWidth = i % 3 === 0 ? 1.45 : .65;
        if (i % 7 === 0) {
          absolutePath(ctx, [[px, py], [px + particle.size * fade, py - particle.size], [px - particle.size, py]], true);
          ctx.fill();
        } else {
          line(ctx, px, py, px + particle.x * streak, py + particle.y * streak);
        }
      }
      if (discharge && pulseAge > .17 && pulseAge < .40) {
        const cut = 1 - (pulseAge - .17) / .23;
        for (let i = 0; i < 4; i++) {
          const y = radius * (-.63 + i * .41);
          const x = radius * (1.35 + (i % 2) * .64);
          ctx.globalAlpha = cut * .37;
          ctx.strokeStyle = i % 2 ? ORANGE : CYAN;
          ctx.lineWidth = 1.25;
          line(ctx, -x, y + 12, x, y - 12);
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function draw({
    time = 0, dt = 1 / 60, phase = 0, period = 1.45, cycle = 0,
    chain = 0, charge = 0, running = false, paused: stop = false, reduced = false,
    perfectWindow = .058, goodWindow = .15, focus = false,
  } = {}) {
    if (!width || !height) return;
    if (!stop) pulseAge += clamp(dt, 0, .08);
    if (stop && paused) return;
    paused = stop;
    ctx.clearRect(0, 0, width, height);
    if (focus) ctx.drawImage(backdrop, 0, 0, width, height);
    for (const star of stars) {
      const intensity = reduced ? .33 : .23 + .77 * (.5 + .5 * Math.sin(time * 1.17 + star.flicker)) ** 5;
      ctx.fillStyle = rgba(star.scale > .82 ? COOL : WARM, intensity * (.15 + .48 * star.scale));
      const x = (star.x * width + (reduced ? 0 : Math.sin(time * .33 + star.flicker) * 5)) % width;
      const y = star.y * height;
      const size = star.scale > .86 ? 1.7 : .9;
      ctx.fillRect(x, y, size, size);
    }

    ctx.save();
    ctx.translate(centerX, centerY);
    trace(time, chain, charge, reduced);
    timingDial(phase, period, perfectWindow, goodWindow, running && !stop);
    const hit = pulseKind === 'perfect' || pulseKind === 'good';
    const discharge = pulseKind === 'discharge';
    const strike = hit || discharge ? Math.exp(-pulseAge * 8) : 0;
    const aligned = Math.abs(phase - .5) * period < goodWindow;
    const hot = discharge && pulseAge < .72 || pulseKind === 'perfect' && pulseAge < .28;
    const jiggle = reduced ? 0 : strike * Math.min(8, 3 + pulseChain * .46);
    ctx.save();
    ctx.translate(Math.sin(pulseAge * 71) * jiggle, Math.cos(pulseAge * 82) * jiggle);
    let size = 1;
    if (discharge && pulseAge < .82) {
      if (pulseAge < .16) size = 1 - .64 * (pulseAge / .16) ** 2;
      else size = .36 + .64 * Math.min(1, (pulseAge - .16) / .50);
    }
    if (reduced) size = 1;
    cage(phase, cycle, time, charge, strike, size, hot && !reduced, reduced);
    ctx.restore();
    brackets(aligned || hit && pulseAge < .22, strike);
    bursts(reduced, discharge);
    ctx.restore();
  }

  return { resize, draw, pulse };
}

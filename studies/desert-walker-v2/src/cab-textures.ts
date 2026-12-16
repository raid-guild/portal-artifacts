import * as THREE from 'three';

export type Region = readonly [number, number, number, number];

export const surfaces = {
  enamel: [0, 0, 256, 256],
  bare: [256, 0, 256, 256],
  leather: [0, 256, 256, 256],
  canvas: [256, 256, 256, 256],
} as const satisfies Record<string, Region>;

export const markings = {
  tachometer: [4, 4, 120, 120],
  oil: [132, 4, 120, 120],
  fuel: [260, 4, 120, 120],
  pressure: [388, 4, 120, 120],
  map: [4, 132, 220, 120],
  radio: [236, 135, 272, 50],
  plate: [236, 198, 272, 54],
} as const satisfies Record<string, Region>;

export function cabRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function createAtlas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { context, texture };
}

function renderWear(ctx: CanvasRenderingContext2D, region: Region, base: string, tones: string[], seed: number) {
  const [x, y, w, h] = region;
  const random = cabRandom(seed);
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 220; i++) {
    const px = random() * w;
    const py = random() * h;
    const angle = random() * Math.PI;
    const size = 2 + random() ** 2 * 32;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    ctx.globalAlpha = 0.16 + random() * 0.28;
    ctx.fillStyle = tones[i % tones.length];
    ctx.beginPath();
    ctx.moveTo(-size * .7, -size * .34);
    ctx.lineTo(size * .28, -size * .42);
    ctx.lineTo(size * .82, -size * .07);
    ctx.lineTo(size * .38, size * .12);
    ctx.lineTo(size * .18, size * .44);
    ctx.lineTo(-size * .41, size * .2);
    ctx.fill();
    ctx.restore();
  }
  for (let i = 0; i < 2500; i++) {
    const px = random() * w;
    const py = random() * h;
    const length = .3 + 5 * random() ** 3;
    ctx.globalAlpha = .14 + random() * .29;
    ctx.fillStyle = tones[i % tones.length];
    ctx.fillRect(px, py, length, .5 + random() * 1.2);
  }
  ctx.globalAlpha = .48;
  ctx.strokeStyle = tones[1];
  ctx.lineWidth = .7;
  for (let i = 0; i < 85; i++) {
    const px = random() * w;
    const py = random() * h;
    const size = 3 + random() ** 2 * 25;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + size * .72, py - size * .2);
    ctx.lineTo(px + size, py - size * .39);
    ctx.stroke();
  }
  ctx.restore();
}

function renderDial(
  ctx: CanvasRenderingContext2D, region: Region, label: string, scale: number[], face: string,
) {
  const [x, y, size] = region;
  const radius = size / 2;
  ctx.save();
  ctx.translate(x + radius, y + radius);
  ctx.fillStyle = face;
  ctx.fillRect(-radius, -radius, size, size);
  ctx.beginPath();
  ctx.arc(0, 0, radius * .91, 0, Math.PI * 2);
  ctx.strokeStyle = '#403224';
  ctx.lineWidth = 2;
  ctx.stroke();

  const divisions = (scale.length - 1) * 5;
  const from = Math.PI * .76;
  const length = Math.PI * 1.48;
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#26302d';
  ctx.strokeStyle = '#26302d';
  for (let i = 0; i <= divisions; i++) {
    const a = from + (i / divisions) * length;
    const major = i % 5 === 0;
    const inside = radius * (major ? .72 : .82);
    ctx.lineWidth = major ? 1.85 : 1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inside, Math.sin(a) * inside);
    ctx.lineTo(Math.cos(a) * radius * .89, Math.sin(a) * radius * .89);
    ctx.stroke();
    if (major) {
      ctx.fillText(String(scale[i / 5]), Math.cos(a) * radius * .59, Math.sin(a) * radius * .59);
    }
  }
  ctx.font = 'bold 9px monospace';
  ctx.fillText(label, 0, radius * .64);
  ctx.fillStyle = '#a34a32';
  ctx.beginPath();
  ctx.arc(0, radius * .23, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function renderMap(ctx: CanvasRenderingContext2D) {
  const [x, y, w, h] = markings.map;
  const random = cabRandom(76133);
  ctx.fillStyle = '#ccae79';
  ctx.fillRect(x, y, w, h);
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#a28b63' : '#ebcd94';
    ctx.globalAlpha = .4;
    ctx.fillRect(random() * w, random() * h, 2 + random() * 8, .65 + random() * .5);
  }
  ctx.globalAlpha = .62;
  ctx.lineWidth = .7;
  ctx.strokeStyle = '#826c57';
  for (const [cx, cy, count] of [[39, 40, 16], [139, 90, 18], [203, 17, 14]]) {
    for (let ring = 2; ring < count; ring++) {
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const a = i / 80 * Math.PI * 2;
        const rad = ring * 4.4 + Math.sin(a * 3 + ring * .14) * 8 + Math.cos(a * 5 - ring * .07) * 4;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad * .65;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }
  ctx.globalAlpha = .9;
  ctx.strokeStyle = '#9b533a';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(6, 98);
  ctx.lineTo(49, 83);
  ctx.lineTo(110, 38);
  ctx.lineTo(173, 52);
  ctx.lineTo(204, 23);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#684c33';
  ctx.strokeRect(5, 5, w - 10, h - 10);
  ctx.fillStyle = '#5e4937';
  ctx.font = '8px monospace';
  ctx.fillText('SECTOR 07', 13, 16);
  ctx.fillText('SALT BASIN', 146, 109);
  ctx.restore();
}

export function makeCabAtlases(voyage = false) {
  const skin = createAtlas(512, 512);
  renderWear(skin.context, surfaces.enamel, '#a9572f', ['#612f22', '#4a3e36', '#ed9f61', '#cc7741'], 90);
  renderWear(skin.context, surfaces.bare, '#64554c', ['#3d3028', '#8a7767', '#ba9d84', '#483e3a'], 23);
  renderWear(skin.context, surfaces.leather, '#49342d', ['#34241f', '#886450', '#5c4235', '#271c19'], 180);
  renderWear(skin.context, surfaces.canvas, '#ac8d62', ['#866d4e', '#d1b88a', '#c3a471', '#705831'], 24);
  const labels = createAtlas(512, 256);
  renderDial(labels.context, markings.tachometer, '×100 RPM', [0, 5, 10, 15, 20, 25, 30, 35], '#d7bb8e');
  renderDial(labels.context, markings.oil, 'OIL / PSI', [0, 20, 40, 60, 80], '#cdb68c');
  renderDial(labels.context, markings.fuel, 'FUEL', [0, 1, 2, 3], '#c8c1a4');
  renderDial(labels.context, markings.pressure, 'AIR / BAR', [0, 2, 4, 6, 8], '#cab499');
  renderMap(labels.context);
  const ctx = labels.context;
  const [rx, ry, rw, rh] = markings.radio;
  ctx.fillStyle = '#b37733';
  ctx.fillRect(rx, ry, rw, rh);
  ctx.fillStyle = '#eeb260';
  ctx.fillRect(rx + 3, ry + 5, rw - 6, rh - 10);
  ctx.strokeStyle = '#5e3621';
  ctx.lineWidth = 1.5;
  ctx.font = '12px monospace';
  ctx.fillStyle = '#583320';
  for (let i = 0; i <= 28; i++) {
    const xx = rx + 12 + 8.8 * i;
    const y = ry + 33;
    ctx.beginPath();
    ctx.moveTo(xx, y);
    ctx.lineTo(xx, y - (i % 4 === 0 ? 13 : 6));
    ctx.stroke();
    if (i % 4 === 0) ctx.fillText(String(58 + i), xx - 7, ry + 17);
  }
  ctx.fillStyle = '#793322';
  if (!voyage) ctx.fillRect(rx + 114, ry + 7, 2, rh - 12);

  const [px, py, pw, ph] = markings.plate;
  ctx.fillStyle = '#6a6253';
  ctx.fillRect(px, py, pw, ph);
  ctx.fillStyle = '#ddd0ad';
  ctx.font = 'bold 24px monospace';
  ctx.fillText('FIELD RELAY  07', px + 26, py + 29);
  ctx.font = '11px monospace';
  ctx.fillText('VOL / CH / TUNE', px + 30, py + 44);
  return { skin: skin.texture, labels: labels.texture };
}

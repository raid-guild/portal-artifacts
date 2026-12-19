import {
  BoxGeometry, CanvasTexture, CylinderGeometry, Group, MathUtils, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Object3D, PerspectiveCamera, PlaneGeometry,
  SRGBColorSpace, Vector3, type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Options = {
  model: Object3D;
  canvas: HTMLCanvasElement;
  groundHeight(x: number, z: number): number;
  render(): void;
  sound(open: boolean): void;
  reduced(): boolean;
  markSighting(x: number, z: number): boolean;
  sightingBlocked(distance: number | null): string;
};

const homePitch = -.11;
const stowHeight = 4.066;
const mastFoot = 4.64;
const mastTop = 6.15;
const mastX = -3.16;
const mastZ = .295;
const turn = Math.PI * 2;

function makeInstrument(model: Object3D) {
  const fixed = new Group();
  fixed.name = 'Periscope mounting bracket';
  const slide = new Group();
  slide.name = 'Periscope eyepiece';
  const prism = new Group();
  prism.name = 'Periscope objective';
  const brass = new MeshStandardMaterial({ color: '#9b7449', metalness: .66, roughness: .58 });
  const dark = new MeshStandardMaterial({ color: '#29241b', metalness: .28, roughness: .85 });
  const orange = new MeshStandardMaterial({ color: '#a95430', metalness: .36, roughness: .71 });
  const hardware = new Map<Group, Map<MeshStandardMaterial, BufferGeometry[]>>();

  function piece(geometry: BufferGeometry, target: Group, material: MeshStandardMaterial,
    x: number, y: number, z: number, rotate = 0) {
    if (rotate) geometry.applyMatrix4(new Matrix4().makeRotationZ(rotate));
    geometry.translate(x, y, z);
    const cluster = hardware.get(target) ?? new Map();
    const parts = cluster.get(material) ?? [];
    parts.push(geometry);
    cluster.set(material, parts);
    hardware.set(target, cluster);
  }

  function collar(target: Group, material: MeshStandardMaterial, radius: number, height: number,
    x: number, y: number, z: number, sideways = false) {
    piece(new CylinderGeometry(radius, radius, height, 16), target, material, x, y, z,
      sideways ? Math.PI * .5 : 0);
  }

  function plate(target: Group, material: MeshStandardMaterial, size: [number, number, number],
    x: number, y: number, z: number) {
    piece(new BoxGeometry(...size), target, material, x, y, z);
  }

  // Two steel rails bolt to the canopy frame and carry the optical column.
  for (const offset of [-.105, .105]) {
    plate(fixed, dark, [.52, .043, .034], mastX + .23, mastFoot, mastZ + offset);
    for (const x of [mastX + .04, mastX + .43]) {
      collar(fixed, brass, .023, .025, x, mastFoot - .025, mastZ + offset);
    }
  }
  collar(fixed, orange, .125, .095, mastX, mastFoot, mastZ);
  collar(fixed, brass, .082, .56, mastX, mastFoot - .17, mastZ);
  collar(fixed, dark, .095, .055, mastX, mastFoot - .285, mastZ);
  collar(fixed, brass, .105, .07, mastX, mastFoot + .1, mastZ);
  // The telescoping mast stays seated in its collar as the lens rises.
  const mast = new Mesh(new CylinderGeometry(.057, .057, 1, 16), brass);
  mast.name = 'Periscope telescoping mast';
  collar(fixed, dark, .095, .24, mastX, 4.81, mastZ);
  collar(fixed, brass, .107, .045, mastX, 4.935, mastZ);
  collar(prism, orange, .116, .207, 0, -.09, 0);
  collar(prism, brass, .126, .035, 0, .015, 0);
  collar(prism, dark, .086, .088, -.104, -.075, 0, true);
  collar(prism, new MeshStandardMaterial({
    color: '#527f75', emissive: '#132321', metalness: .31, roughness: .34,
  }), .058, .01, -.15, -.075, 0, true);

  collar(slide, brass, .057, .62, 0, .405, 0);
  collar(slide, dark, .065, .105, 0, .134, 0);
  collar(slide, orange, .071, .065, .028, .096, 0, true);
  for (let i = 0; i < 5; i++) {
    collar(slide, dark, .068 - i * .002, .016, .063 + i * .015, .096, 0, true);
  }
  collar(slide, brass, .045, .007, .134, .096, 0, true);
  collar(slide, dark, .038, .009, .139, .096, 0, true);
  plate(slide, orange, [.022, .042, .112], .055, 0, 0);
  for (const z of [-.048, .048]) {
    collar(slide, brass, .0045, .006, .068, 0, z, true);
    plate(slide, dark, [.015, .034, .012], .056, -.025, z);
  }
  const pullBar = new CylinderGeometry(.007, .007, .111, 12);
  pullBar.rotateX(Math.PI * .5);
  piece(pullBar, slide, brass, .060, -.040, 0);
  for (const z of [-.055, .055]) {
    collar(slide, dark, .009, .014, .060, -.040, z, true);
  }

  for (const [target, cluster] of hardware) {
    for (const [material, parts] of cluster) {
      const geometry = mergeGeometries(parts);
      for (const part of parts) part.dispose();
      if (geometry) target.add(new Mesh(geometry, material));
    }
  }

  const textureCanvas = document.createElement('canvas');
  textureCanvas.width = 128;
  textureCanvas.height = 48;
  const ink = textureCanvas.getContext('2d')!;
  ink.fillStyle = '#7f442a';
  ink.fillRect(0, 0, 128, 48);
  // Fine deterministic scuffs come through the enamel and border.
  let seed = 81;
  const grain = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 720; i++) {
    const x = grain() * 128, y = grain() * 48;
    ink.fillStyle = i % 3 ? '#26171126' : '#e8b27731';
    ink.fillRect(x, y, 1 + grain() * 4, 1);
  }
  ink.lineWidth = 2;
  ink.strokeStyle = '#d2a373';
  ink.strokeRect(3, 3, 122, 42);
  ink.fillStyle = '#ffe0a5';
  ink.textAlign = 'center';
  ink.font = 'bold 25px monospace';
  ink.fillText('SCOPE', 64, 33);
  const texture = new CanvasTexture(textureCanvas);
  texture.colorSpace = SRGBColorSpace;
  const label = new Mesh(new PlaneGeometry(.085, .033), new MeshBasicMaterial({ map: texture }));
  label.position.set(.067, 0, 0);
  label.rotation.y = Math.PI * .5;
  slide.add(label);
  const grip = new Object3D();
  grip.name = 'Periscope grip';
  grip.position.copy(label.position);
  const bar = new Object3D();
  bar.position.set(.060, -.040, 0);
  slide.add(grip, bar);
  model.add(fixed, slide, prism, mast);
  return { slide, prism, grip, bar, mast };
}

export function createPeriscope({ model, canvas, groundHeight, render, sound, reduced, markSighting, sightingBlocked }: Options) {
  const { slide, prism, grip, bar, mast } = makeInstrument(model);
  const camera = new PerspectiveCamera(51, 1, .04, 650);
  const position = new Vector3();
  const direction = new Vector3();
  const target = new Vector3();
  const screen = new Vector3();

  const panel = document.createElement('div');
  panel.id = 'pilot-periscope';
  panel.hidden = true;
  panel.innerHTML = `
    <div class="scope-reticle" aria-hidden="true"><i></i><i></i></div>
    <div class="scope-readings">
      <span>Bearing <output id="scope-bearing"></output></span>
      <span>Ground <output id="scope-range"></output></span>
      <output id="scope-zoom" aria-label="Magnification"></output>
    </div>
    <div class="scope-compass" aria-hidden="true"><div></div></div>
    <div class="scope-controls" role="group" aria-label="Pilot periscope">
      <button type="button" id="scope-zoom-out" aria-label="Zoom out">−</button>
      <button type="button" id="scope-zoom-in" aria-label="Zoom in">+</button>
      <button type="button" id="scope-reset">Forward</button>
      <button type="button" id="scope-mark" aria-describedby="scope-mark-status" disabled>Mark sighting</button>
      <button type="button" id="scope-stow">Stow</button>
      <span id="scope-mark-status" role="status"></span>
    </div>`;
  canvas.parentElement!.append(panel);
  const bearingReadout = panel.querySelector<HTMLOutputElement>('#scope-bearing')!;
  const rangeReadout = panel.querySelector<HTMLOutputElement>('#scope-range')!;
  const zoomReadout = panel.querySelector<HTMLOutputElement>('#scope-zoom')!;
  const compass = panel.querySelector<HTMLDivElement>('.scope-compass > div')!;
  const compassMarks = Array.from({ length: 13 }, () => {
    const mark = document.createElement('span');
    compass.append(mark);
    return mark;
  });
  let lastCompassTick = -1;
  let lastCompassBearing = -1;
  const zoomOut = panel.querySelector<HTMLButtonElement>('#scope-zoom-out')!;
  const zoomIn = panel.querySelector<HTMLButtonElement>('#scope-zoom-in')!;
  const mark = panel.querySelector<HTMLButtonElement>('#scope-mark')!;
  const markStatus = panel.querySelector<HTMLSpanElement>('#scope-mark-status')!;

  let open = false;
  let deployed = 0;
  let motionFrom = 0;
  let motionStart = 0;
  let moving = false;
  let lastRange = -Infinity;
  let groundDistance: number | null = null;
  let azimuth = 0;
  let pitch = homePitch;
  let magnification = 1;
  let frame = 0;
  let portraitLift = 0;

  function placeInstrument() {
    slide.position.set(mastX, stowHeight + portraitLift * (1 - deployed) - .33 * deployed, mastZ);
    const headHeight = mastTop - .57 * (1 - deployed);
    prism.position.set(mastX, headHeight, mastZ);
    prism.rotation.y = -azimuth;
    mast.position.set(mastX, (4.83 + headHeight) * .5, mastZ);
    mast.scale.y = headHeight - 4.83;
  }

  function setState() {
    const viewing = open && !moving;
    panel.hidden = !viewing;
    canvas.dataset.periscope = open ? (viewing ? 'active' : 'deploying') : (moving ? 'stowing' : 'stowed');
  }

  function animate(now: number) {
    const progress = Math.min(1, (now - motionStart) / 440);
    deployed = MathUtils.lerp(motionFrom, open ? 1 : 0, MathUtils.smoothstep(progress, 0, 1));
    placeInstrument();
    if (progress >= 1) {
      moving = false;
      setState();
      if (!open) sound(false);
    } else {
      frame = requestAnimationFrame(animate);
    }
    render();
  }

  function deploy(raise: boolean) {
    if (raise === open) return;
    open = raise;
    cancelAnimationFrame(frame);
    motionFrom = deployed;
    motionStart = performance.now();
    lastRange = -Infinity;
    moving = !reduced();
    if (raise) sound(true);
    if (moving) frame = requestAnimationFrame(animate);
    else {
      deployed = open ? 1 : 0;
      placeInstrument();
      if (!open) sound(false);
    }
    setState();
    render();
  }

  function zoom(delta: number) {
    if (!open) return;
    magnification = MathUtils.clamp(magnification * Math.exp(delta), 1, 4);
    render();
  }

  function controls(id: string, action: () => void) {
    panel.querySelector<HTMLButtonElement>(id)!.addEventListener('click', () => {
      action();
      canvas.focus({ preventScroll: true });
    });
  }
  controls('#scope-stow', () => deploy(false));
  controls('#scope-reset', () => {
    azimuth = 0;
    pitch = homePitch;
    lastRange = -Infinity;
    render();
  });
  controls('#scope-zoom-in', () => zoom(Math.log(1.5)));
  controls('#scope-zoom-out', () => zoom(-Math.log(1.5)));

  function distanceToGround() {
    if (direction.y >= 0) return null;
    function clearance(distance: number) {
      const x = position.x + distance * direction.x;
      const z = position.z + distance * direction.z;
      return position.y + distance * direction.y - groundHeight(x, z);
    }
    if (clearance(0) <= 0) return null;
    let near = 0;
    for (let far = .5; far < 450; far = far * 1.07 + .6) {
      if (clearance(far) > 0) {
        near = far;
        continue;
      }
      for (let i = 0; i < 7; i++) {
        const middle = (near + far) * .5;
        if (clearance(middle) > 0) near = middle;
        else far = middle;
      }
      return far;
    }
    return null;
  }

  function setMarkStatus(reason: string) {
    if (mark.disabled !== !!reason) mark.disabled = !!reason;
    if (markStatus.textContent !== reason) markStatus.textContent = reason;
  }

  mark.onclick = () => {
    if (!open || moving) return;
    const distance = distanceToGround();
    const blocked = sightingBlocked(distance);
    if (blocked || distance === null) {
      setMarkStatus(blocked);
      return;
    }
    const point = target.copy(position).addScaledVector(direction, distance);
    if (markSighting(point.x, point.z)) deploy(false);
  };

  placeInstrument();
  setState();

  return {
    camera,
    get active() { return open; },
    get viewing() { return open && !moving; },
    toggle() { deploy(!open); },
    stow() { deploy(false); },
    hit(event: PointerEvent, cabin: PerspectiveCamera) {
      if (open) return false;
      grip.getWorldPosition(screen).project(cabin);
      const box = canvas.getBoundingClientRect();
      if (screen.z < -1 || screen.z > 1 || Math.abs(screen.x) > 1 || Math.abs(screen.y) > 1) return false;
      const x = box.left + (screen.x + 1) * box.width * .5;
      const top = box.top + (1 - screen.y) * box.height * .5;
      bar.getWorldPosition(screen).project(cabin);
      const bottom = box.top + (1 - screen.y) * box.height * .5;
      const margin = Math.max(16, box.height * .023);
      return Math.abs(event.clientX - x) <= Math.max(22, box.width * .061)
        && event.clientY >= top - margin && event.clientY <= bottom + margin;
    },
    pan(horizontal: number, vertical: number) {
      if (!open) return;
      azimuth = MathUtils.euclideanModulo(azimuth - horizontal, turn);
      pitch = MathUtils.clamp(pitch - vertical, -.79, .5);
      lastRange = -Infinity;
      render();
    },
    zoom,
    update(now: number, aspect: number, walkerYaw: number) {
      // The wider vertical field of view on a narrow screen exposes more of the
      // stowed eyepiece. Retract it farther while preserving the lowered position.
      const lift = .066 * (1 - MathUtils.smoothstep(aspect, .56, .8));
      if (lift !== portraitLift) {
        portraitLift = lift;
        placeInstrument();
      }
      if (!open || moving) return;
      prism.rotation.y = -azimuth;
      // World up steadies the horizon while the hull leans on a slope.
      model.localToWorld(position.set(mastX, mastTop - .075, mastZ));
      direction.set(-Math.cos(azimuth) * Math.cos(pitch), Math.sin(pitch), -Math.sin(azimuth) * Math.cos(pitch));
      position.x -= .174 * Math.cos(azimuth);
      position.z -= .174 * Math.sin(azimuth);
      camera.position.copy(position);
      camera.aspect = aspect;
      camera.fov = aspect < 1 ? Math.min(86, 51 / aspect) : 51;
      camera.zoom = magnification;
      camera.lookAt(target.copy(position).add(direction));
      camera.updateProjectionMatrix();
      const compassBearing = MathUtils.euclideanModulo(MathUtils.radToDeg(azimuth - walkerYaw), 360);
      const bearing = Math.round(compassBearing) % 360;
      const tick = Math.round(compassBearing / 10);
      if (tick !== lastCompassTick) {
        for (const [index, mark] of compassMarks.entries()) {
          const degrees = MathUtils.euclideanModulo((tick + index - 6) * 10, 360);
          mark.textContent = degrees % 30 === 0 ? String(degrees).padStart(3, '0') : '';
        }
        lastCompassTick = tick;
      }
      if (Math.abs(compassBearing - lastCompassBearing) >= .05) {
        compass.style.setProperty('--scope-turn', String((tick * 10 - compassBearing) / 10));
        lastCompassBearing = compassBearing;
      }
      const digits = String(bearing).padStart(3, '0');
      if (canvas.dataset.scopeBearing !== digits) {
        bearingReadout.value = digits + '°';
        canvas.dataset.scopeBearing = digits;
      }
      const zoomText = magnification.toFixed(1);
      if (canvas.dataset.scopeZoom !== zoomText) {
        zoomReadout.value = zoomText + '×';
        canvas.dataset.scopeZoom = zoomText;
        zoomIn.disabled = magnification >= 4;
        zoomOut.disabled = magnification <= 1;
      }
      if (now - lastRange >= 120) {
        groundDistance = distanceToGround();
        const range = groundDistance === null ? null : Math.round(groundDistance * 1.5);
        rangeReadout.value = range === null ? '—' : range + ' m';
        canvas.dataset.scopeRange = range === null ? 'none' : String(range);
        lastRange = now;
      }
      setMarkStatus(sightingBlocked(groundDistance));
    },
  };
}

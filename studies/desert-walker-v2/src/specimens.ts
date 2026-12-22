import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Action, Voyage } from './voyage';

import { chapterSampleSites, type SampleId as Sample } from './chapter';

type ChapterSampleSite = keyof typeof chapterSampleSites;
export type SampleSite = 'wreck' | 'flowers' | 'worms' | ChapterSampleSite;
const siteSample: Record<SampleSite, Sample> = {
  wreck: 'glass', flowers: 'flower', worms: 'worm', ...chapterSampleSites,
};
const chapterSources = Object.keys(chapterSampleSites) as ChapterSampleSite[];
const chapterSamples = Object.values(chapterSampleSites);

const fieldSamples = {
  glass: {
    name: 'Windshield glass',
    siteName: 'Walker 17',
    description: 'Blue glass from the exposed cab. The fractured edge splits the light.',
  },
  flower: {
    name: 'Blood blossom',
    siteName: 'White ridge',
    description: 'A blossom from the hollow. Red pigment is already seeping from the petals.',
  },
  worm: {
    name: 'Black dune worm',
    siteName: 'Black sand',
    description: 'A live worm from the black sand. Seal it quickly and return to the Walker if the exposure gets to you.',
  },
  mineral: {
    name: 'Mineral rosette',
    siteName: 'Pump House Six',
    description: 'A green crust curled into blades around the old pipe coupling.',
  },
  foil: {
    name: 'Survey foil',
    siteName: 'Survey archive',
    description: 'Reflective fragments from the mast. They turn when the Walker shifts.',
  },
  water: {
    name: 'Sirocco water',
    siteName: 'Sirocco Oasis',
    description: 'A little lake water from the intake. Tiny points appear as the cabin darkens.',
  },
  root: {
    name: 'Rooted cutting',
    siteName: 'Greenhouse',
    description: 'A green cutting from the test garden. Its fine roots are still holding a plug of sand.',
  },
  wheel: {
    name: 'Timing wheel',
    siteName: 'Service relay',
    description: 'A spare brass wheel from the route station. A shallow notch marks the service stop.',
  },
} satisfies Record<Sample, { name: string; siteName: string; description: string }>;

const slots: readonly Sample[] = [
  'flower', 'glass', 'worm', 'mineral',
  'foil', 'water', 'root', 'wheel',
];
const mount = new THREE.Vector3(-1.10, 3.338, 1.085);
const width = .82;
const height = .484;
const depth = .16;
const jarScale = .60;
function slotPosition(slot: number) {
  // The face looks down -Z, so the model's +X is the pilot's left.
  return { x: (1.5 - slot % 4) * .179, shelf: slot < 4 ? -.009 : -.205 };
}

function metalwork(parent: THREE.Object3D, name: string) {
  type Shape = THREE.BufferGeometry;
  const parts: Shape[] = [];
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .79, metalness: .32 });

  function piece(geometry: Shape, x: number, y: number, z: number, color: string) {
    geometry.translate(x, y, z);
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    // The hammered frame has exposed highlights at the edges of its fittings.
    const pos = flat.getAttribute('position');
    const tint = new THREE.Color(color);
    const vertexColors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const wear = .80 + .20 * Math.sin(pos.getX(i) * 319 + pos.getY(i) * 247 + pos.getZ(i) * 149) ** 2;
      vertexColors.set([tint.r * wear, tint.g * wear, tint.b * wear], i * 3);
    }
    flat.setAttribute('color', new THREE.BufferAttribute(vertexColors, 3));
    parts.push(flat);
  }

  function box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, bevel = .004) {
    piece(new RoundedBoxGeometry(w, h, d, 1, bevel), x, y, z, color);
  }

  function finish() {
    const frame = new THREE.Mesh(mergeGeometries(parts)!, metal);
    for (const geometry of parts) geometry.dispose();
    frame.name = name;
    frame.receiveShadow = true;
    parent.add(frame);
  }

  return { box, piece, finish };
}

function stamp(parent: THREE.Object3D) {
  const surface = document.createElement('canvas');
  surface.width = 512;
  surface.height = 72;
  const pen = surface.getContext('2d')!;
  pen.fillStyle = '#716047';
  pen.fillRect(0, 0, 512, 72);
  const plate = pen.createLinearGradient(0, 0, 0, 72);
  plate.addColorStop(0, '#b3915b');
  plate.addColorStop(.46, '#d5ae73');
  plate.addColorStop(1, '#847052');
  pen.fillStyle = plate;
  pen.fillRect(3, 3, 506, 66);
  for (let i = 0; i < 280; i++) {
    const x = (i * 131) % 512;
    const y = (i * 137) % 72;
    pen.fillStyle = i % 3 ? '#4e3c294a' : '#fdf1ce56';
    pen.fillRect(x, y, i % 8 + 1, 1);
  }
  pen.font = 'bold 32px Georgia, serif';
  pen.fillStyle = '#35271d';
  pen.textAlign = 'center';
  pen.fillText('FIELD SPECIMENS', 256, 47);
  const texture = new THREE.CanvasTexture(surface);
  texture.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(.366, .048),
    new THREE.MeshStandardMaterial({ map: texture, roughness: .86 }));
  face.position.set(0, .212, -.103);
  face.rotateY(Math.PI);
  parent.add(face);
}

function makeCabinet(model: THREE.Object3D) {
  const cabinet = new THREE.Group();
  cabinet.name = 'Field specimen cabinet';
  cabinet.position.copy(mount);
  model.add(cabinet);
  const frame = metalwork(cabinet, 'Specimen case · oxidized brass and lacquered steel');
  frame.box(0, 0, .064, width, height, .042, '#573b2b');
  frame.box(0, -.019, .053, .755, .403, .024, '#242727');
  const warm = '#b5895c';
  for (const y of [-.226, .226]) {
    frame.box(0, y, -.006, width, .032, depth, warm, .007);
    frame.box(0, y, -.095, width, .021, .016, '#d0a374');
  }
  for (const x of [-.387, .387]) {
    frame.box(x, 0, 0, .044, height - .059, depth, warm);
    frame.box(x, -.010, -.095, .022, height - .079, .021, '#d5a87d');
    for (const y of [-.184, .168]) {
      frame.piece(new THREE.CylinderGeometry(.010, .010, .006, 7).rotateX(Math.PI / 2),
        x, y, -.108, '#655247');
      frame.box(x, y, -.113, .010, .0025, .004, '#a37752', .001);
    }
  }
  for (const y of [-.219, -.023, .180]) {
    frame.box(0, y, -.007, .754, .016, .159, '#57443b');
    frame.box(0, y, -.095, .755, .012, .017, '#9a744c');
  }
  frame.box(0, -.020, -.098, .012, .389, .014, '#936f44');
  frame.box(.366, -.014, -.112, .038, .042, .020, '#bc8e5d');
  frame.box(.366, -.016, -.125, .018, .008, .007, '#37271f');
  for (const x of [-.411, .411]) {
    frame.box(x, -.155, .070, .028, .080, .064, '#754f37');
    frame.box(x, .151, .070, .028, .080, .064, '#754f37');
  }
  for (let slot = 0; slot < slots.length; slot++) {
    const { x, shelf } = slotPosition(slot);
    frame.piece(new THREE.CylinderGeometry(.058, .061, .009, 16),
      x, shelf - .007, -.026, '#605249');
    frame.piece(new THREE.TorusGeometry(.047, .006, 5, 16).rotateX(Math.PI / 2),
      x, shelf + .002, -.026, warm);
    for (const d of [-1, 1]) {
      frame.box(x + d * .050, shelf + .006, -.023, .017, .022, .057, '#85664d');
      frame.piece(new THREE.CylinderGeometry(.006, .006, .006, 6),
        x + d * .055, shelf + .018, -.037, '#b0a18c');
    }
  }
  frame.finish();
  stamp(cabinet);

  const pane = new THREE.Mesh(new THREE.PlaneGeometry(.750, .397),
    new THREE.MeshBasicMaterial({ color: '#a5bdb4', transparent: true, opacity: .085, depthWrite: false }));
  pane.name = 'Specimen cabinet face';
  pane.position.set(0, -.017, -.101);
  pane.rotateY(Math.PI);
  pane.renderOrder = 4;
  cabinet.add(pane);
  const glints = new THREE.MeshBasicMaterial({ color: '#edd9ab', transparent: true, opacity: .13, depthWrite: false });
  const light = new THREE.MeshBasicMaterial({ color: '#f2bb79' });
  for (const x of [-.326, .332]) {
    const sheen = new THREE.Mesh(new THREE.PlaneGeometry(.009, .381), glints);
    sheen.position.set(x, -.017, -.102);
    sheen.rotateY(Math.PI);
    sheen.renderOrder = 5;
    cabinet.add(sheen);
  }
  const lampGeometry = new THREE.BoxGeometry(.713, .007, .011);
  for (const y of [-.037, .166]) {
    const lamp = new THREE.Mesh(lampGeometry, light);
    lamp.position.set(0, y, -.063);
    cabinet.add(lamp);
  }

  const lids = new THREE.MeshStandardMaterial({ color: '#b79660', roughness: .55, metalness: .48 });
  const lid = new THREE.CylinderGeometry(.078, .078, .024, 20).translate(0, .222, 0);
  const rim = new THREE.TorusGeometry(.071, .006, 5, 24).rotateX(Math.PI / 2).translate(0, .235, 0);
  const lidGeometry = mergeGeometries([lid, rim])!;
  lid.dispose();
  rim.dispose();
  const glass = new THREE.MeshStandardMaterial({
    color: '#b5d4d5', transparent: true, opacity: .21, depthWrite: false,
    roughness: .22, metalness: .17, side: THREE.DoubleSide,
  });
  const thickGlass = glass.clone();
  thickGlass.opacity = .40;

  function makeJar(sample: Sample) {
    const { x, shelf } = slotPosition(slots.indexOf(sample));
    const jar = new THREE.Group();
    jar.name = fieldSamples[sample].name + ' specimen jar';
    jar.position.set(x, shelf + .005, -.026);
    jar.scale.setScalar(jarScale);
    jar.visible = false;
    cabinet.add(jar);

    function cylinder(radius: number, height: number, material: THREE.Material, y: number, open = false) {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 20, 1, open), material);
      mesh.position.y = y;
      jar.add(mesh);
      return mesh;
    }

    cylinder(.074, .217, glass, .11, true).renderOrder = 3;
    cylinder(.077, .017, thickGlass, .012).renderOrder = 3;
    jar.add(new THREE.Mesh(lidGeometry, lids));

    // Interior cut glass and preserving liquid stay visible through the cabinet pane.
    const fluid = new THREE.MeshBasicMaterial({
      color: sample === 'flower' ? '#901e27' : '#4d8d91', transparent: true,
      opacity: sample === 'flower' ? .45 : .22, depthWrite: false,
    });
    const liquid = cylinder(.068, .144, fluid, .090);
    liquid.renderOrder = 1;
    if (sample === 'glass') {
      const edge = new THREE.Shape().moveTo(-.049, .034).lineTo(-.025, .150)
        .lineTo(.036, .191).lineTo(.048, .110).lineTo(.016, .041).closePath();
      const shard = new THREE.Mesh(new THREE.ExtrudeGeometry(edge, {
        depth: .008, bevelEnabled: true, bevelSize: .003, bevelThickness: .002, bevelSegments: 1, steps: 1,
      }), [
        new THREE.MeshStandardMaterial({ color: '#407b9d', roughness: .19, metalness: .4, emissive: '#142b39' }),
        new THREE.MeshStandardMaterial({ color: '#a5daeb', roughness: .22, metalness: .35 }),
      ]);
      shard.rotation.y = -.37;
      jar.add(shard);
      const crack = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-.029, .061, -.004),
        new THREE.Vector3(.01, .111, -.004),
        new THREE.Vector3(-.004, .148, -.004),
        new THREE.Vector3(.028, .179, -.004),
      ]);
      const trace = new THREE.Line(crack, new THREE.LineBasicMaterial({ color: '#abdae7' }));
      trace.rotation.y = shard.rotation.y;
      jar.add(trace);
      return { jar };
    }
    if (sample === 'worm') {
      const coil = new THREE.CatmullRomCurve3(Array.from({ length: 18 }, (_, index) => {
        const t = index / 17;
        const angle = t * Math.PI * 3.7;
        const radius = .043 - t * .011;
        return new THREE.Vector3(Math.sin(angle) * radius, .030 + t * t * .141, Math.cos(angle) * radius);
      }));
      const worm = new THREE.Mesh(new THREE.TubeGeometry(coil, 30, .009, 7, false),
        new THREE.MeshStandardMaterial({ color: '#141918', roughness: .38, metalness: .07 }));
      jar.add(worm);
      return { jar, worm };
    }
    if (sample === 'mineral' || sample === 'foil' || sample === 'water') {
      const material = sample === 'water'
        ? new THREE.MeshBasicMaterial({ color: '#b8e9aa', transparent: true })
        : new THREE.MeshStandardMaterial({
          color: sample === 'mineral' ? '#568765' : '#d8c9a4',
          roughness: sample === 'foil' ? .19 : .57,
          metalness: sample === 'foil' ? .72 : .18,
          side: THREE.DoubleSide,
        });
      const geometry = sample === 'mineral' ? new THREE.OctahedronGeometry(1)
        : sample === 'foil' ? new THREE.PlaneGeometry(1, 1) : new THREE.SphereGeometry(1, 6, 5);
      const pieces: THREE.Mesh[] = [];
      const count = sample === 'water' ? 6 : 5;
      for (let index = 0; index < count; index++) {
        const angle = index * 2.39996;
        const item = new THREE.Mesh(geometry, material);
        item.position.set(Math.cos(angle) * .036, .05 + index * .021, Math.sin(angle) * .036);
        if (sample === 'mineral') item.scale.set(.017, .055, .010);
        else if (sample === 'foil') item.scale.set(.028, .018, .020);
        else item.scale.setScalar(.004);
        item.rotation.set(angle * .4, angle, angle * .2);
        pieces.push(item);
        jar.add(item);
      }
      if (sample === 'water') {
        fluid.color.set('#5d8a85');
        fluid.opacity = .35;
      }
      return { jar, pieces };
    }
    if (sample === 'root') {
      const sand = new THREE.MeshStandardMaterial({ color: '#91714b', roughness: .92 });
      const plant = new THREE.MeshStandardMaterial({ color: '#89a65b', roughness: .86 });
      cylinder(.036, .043, sand, .045);
      cylinder(.003, .139, plant, .117).rotation.z = .13;
      const leaf = new THREE.SphereGeometry(1, 7, 4).scale(.030, .004, .013);
      for (let index = 0; index < 3; index++) {
        const mesh = new THREE.Mesh(leaf, plant);
        const side = index & 1 ? 1 : -1;
        mesh.position.set(side * .022, .11 + index * .033, -.004);
        mesh.rotation.z = side * .36;
        jar.add(mesh);
      }
      fluid.opacity = .06;
      return { jar };
    }
    if (sample === 'wheel') {
      const brass = new THREE.MeshStandardMaterial({ color: '#bb8b4c', roughness: .48, metalness: .55 });
      const wheel = new THREE.Group();
      wheel.position.y = .109;
      wheel.rotation.y = -.24;
      wheel.add(new THREE.Mesh(new THREE.TorusGeometry(.046, .008, 6, 20), brass));
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .017, 10).rotateX(Math.PI / 2), brass);
      wheel.add(hub);
      const spoke = new THREE.BoxGeometry(.084, .007, .009);
      for (let index = 0; index < 3; index++) {
        const mesh = new THREE.Mesh(spoke, brass);
        mesh.rotation.z = index * Math.PI / 3;
        wheel.add(mesh);
      }
      jar.add(wheel);
      fluid.opacity = 0;
      return { jar };
    }
    const geometry = new THREE.CircleGeometry(.049, 18);
    const edge = geometry.getAttribute('position');
    for (let i = 1; i < edge.count; i++) {
      const tide = .76 + .22 * Math.sin(i * 2.58) ** 2;
      edge.setXY(i, edge.getX(i) * tide, edge.getY(i) * tide);
    }
    const stain = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      color: '#70262c', roughness: 1, transparent: true, opacity: .48, depthWrite: false,
    }));
    stain.name = 'Blossom stain beneath the jar';
    stain.rotation.x = -Math.PI / 2;
    stain.position.set(x + .007, shelf + .002, -.037);
    stain.scale.set(1.34, .91, 1);
    stain.visible = false;
    cabinet.add(stain);
    const stem = new THREE.MeshStandardMaterial({ color: '#5e7449', roughness: .8, emissive: '#10160c' });
    const leaf = cylinder(.005, .125, stem, .091);
    leaf.rotation.z = .16;
    const petals = new THREE.MeshStandardMaterial({ color: '#cc302a', roughness: .64, emissive: '#3e0806' });
    const petal = new THREE.SphereGeometry(1, 8, 5).scale(.023, .007, .015);
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * .4;
      const segment = new THREE.Mesh(petal, petals);
      segment.position.set(-.011 + Math.cos(angle) * .019, .166, Math.sin(angle) * .019);
      segment.rotation.y = -angle;
      segment.rotation.z = .19;
      jar.add(segment);
    }
    const heart = new THREE.Mesh(new THREE.SphereGeometry(.012, 8, 6),
      new THREE.MeshStandardMaterial({ color: '#632119', roughness: .8, emissive: '#5b1913' }));
    heart.position.set(-.011, .17, 0);
    jar.add(heart);
    const seep = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-.001, .164, -.019),
      new THREE.Vector3(-.012, .129, -.019),
      new THREE.Vector3(.005, .075, -.004),
      new THREE.Vector3(-.016, .024, .010),
    ]);
    const pigment = new THREE.Mesh(new THREE.TubeGeometry(seep, 11, .004, 5, false),
      new THREE.MeshBasicMaterial({ color: '#b82635', transparent: true, opacity: .74, depthWrite: false }));
    pigment.renderOrder = 2;
    jar.add(pigment);
    return { jar, pigment, stain };
  }
  const chapter = chapterSamples.map(makeJar);
  return { pane, glass: makeJar('glass').jar, flower: makeJar('flower'), worm: makeJar('worm'), chapter };
}

function node<K extends keyof HTMLElementTagNameMap>(kind: K, className?: string, title?: string) {
  const el = document.createElement(kind);
  if (className) el.className = className;
  if (title) el.textContent = title;
  return el;
}

function jarPlate(sample: Sample | undefined, filled: boolean) {
  const figure = node('figure', 'sample-plate');
  if (sample && filled) figure.dataset.sample = sample;
  figure.dataset.filled = String(filled);
  const stage = node('div', 'sample-stage');
  stage.setAttribute('aria-hidden', 'true');
  const stand = node('div', 'sample-clamp');
  if (filled) {
    const jar = node('div', 'sample-jar');
    const contents = node('i', 'sample-material');
    jar.append(contents);
    stage.append(jar);
  }
  stage.append(stand);
  const label = node('figcaption', 'sample-card');
  if (sample && filled) {
    const { name, siteName } = fieldSamples[sample];
    label.append(node('strong', undefined, name), node('small', undefined, siteName));
  } else {
    label.append(node('strong', undefined, 'Empty clamp'));
  }
  figure.append(stage, label);
  return figure;
}

function button(id: string, label: string) {
  const control = node('button', undefined, label);
  control.type = 'button';
  control.id = id;
  control.hidden = true;
  return control;
}

export function createSpecimens(ctx: Voyage, near: () => SampleSite | undefined, tap?: () => void) {
  const cabinet = makeCabinet(ctx.model);
  const position = new THREE.Vector3();
  const outside = button('inspect-sample', 'Inspect specimen');
  const drone = button('drone-sample', 'Inspect specimen');
  const feedback = node('output', 'sample-feedback');
  feedback.id = 'sample-feedback';
  feedback.setAttribute('role', 'status');
  document.querySelector('.drone-command')!.append(drone);
  ctx.canvas.parentElement!.append(outside, feedback);
  let feedbackTimeout: number | undefined;
  let nextTap = 0;
  let blossomOpened: number | undefined;
  const anchors = chapterSources.map(id => ctx.scene.getObjectByName('Field sample ' + id));

  function collected(sample: Sample) {
    return ctx.fieldLog?.samples?.includes(sample) ?? false;
  }

  function nearby() {
    const { camera } = ctx.canvas.dataset;
    if (ctx.drive !== 'parked' || ctx.canvas.inert || (camera !== 'outside' && camera !== 'monitor')) return;
    const site = near();
    if (!site) return;
    if (camera !== 'outside' && site !== 'wreck' && site !== 'flowers') return;
    const sample = siteSample[site];
    if (!collected(sample)) return sample;
  }

  function canInspectCase() {
    if (ctx.canvas.dataset.camera !== 'deck') return false;
    position.copy(ctx.camera.position);
    ctx.model.worldToLocal(position);
    return position.distanceToSquared(mount) <= 2.0;
  }

  function update() {
    cabinet.glass.visible = collected('glass');
    cabinet.flower.jar.visible = collected('flower');
    if (cabinet.flower.jar.visible && cabinet.flower.pigment) {
      blossomOpened ??= ctx.time;
      const stain = cabinet.flower.stain;
      if (stain) {
        stain.visible = true;
        stain.material.opacity = ctx.reduced ? .48 : .25 + .23 * THREE.MathUtils.smoothstep(ctx.time - blossomOpened, 0, 22);
      }
      cabinet.flower.pigment.rotation.y = ctx.reduced ? 0
        : .25 * Math.sin(ctx.time * .7) + .20 * Math.sin(ctx.phase * Math.PI * 2);
    }
    const { jar, worm } = cabinet.worm;
    jar.visible = collected('worm');
    if (jar.visible && worm && !ctx.reduced) {
      worm.rotation.y = Math.sin(ctx.time * 1.5) * .8;
      worm.scale.y = 1 + Math.sin(ctx.time * 2.1) * .12;
    }
    if (jar.visible && tap && ctx.sound && ctx.time >= nextTap && canInspectCase()) {
      tap();
      nextTap = ctx.time + 11 + Math.sin(ctx.time * .54) * 4;
    }
    for (let index = 0; index < cabinet.chapter.length; index++) {
      const { jar: extraJar, pieces } = cabinet.chapter[index];
      const kind = chapterSamples[index];
      extraJar.visible = collected(kind);
      const anchor = anchors[index];
      if (anchor && anchor.visible === extraJar.visible) anchor.visible = !extraJar.visible;
      if (!extraJar.visible || !pieces) continue;
      if (kind === 'foil') {
        for (let i = 0; i < pieces.length; i++) {
          pieces[i].rotation.y = i * 2.39996 + (ctx.reduced ? 0 : Math.sin(ctx.time * .9 + i) * .7 + ctx.phase * .41);
        }
      }
      if (kind === 'water') {
        const daylight = Math.max(0, Math.sin((ctx.hour - 6) * Math.PI / 12));
        (pieces[0].material as THREE.MeshBasicMaterial).opacity = .14 + (1 - daylight) * .8;
      }
    }
    const available = nearby();
    const onFoot = !!available && ctx.canvas.dataset.camera === 'outside';
    const onMonitor = !!available && ctx.canvas.dataset.camera === 'monitor';
    if (outside.hidden === onFoot) outside.hidden = !onFoot;
    if (drone.hidden === onMonitor) drone.hidden = !onMonitor;
  }

  function inspectSample() {
    const sample = nearby();
    if (!sample) return;
    const { name, description } = fieldSamples[sample];
    const view = node('div', 'sample-inspection');
    view.append(jarPlate(sample, true));
    const field = node('div', 'sample-observation');
    const take = button('take-sample', 'Take specimen');
    take.hidden = false;
    take.onclick = () => {
      const log = ctx.fieldLog;
      if (!log || nearby() !== sample) return;
      (log.samples ??= []).push(sample);
      feedback.textContent = name + ' secured in the specimen cabinet.';
      feedback.classList.add('sample-feedback-visible');
      if (feedbackTimeout !== undefined) window.clearTimeout(feedbackTimeout);
      feedbackTimeout = window.setTimeout(() => feedback.classList.remove('sample-feedback-visible'), 3600);
      update();
      ctx.close();
    };
    field.append(node('p', undefined, description), take);
    view.append(field);
    ctx.panel(name, view);
  }

  function inspectCase() {
    if (!canInspectCase()) return;
    const view = node('div', 'sample-cabinet-inspection');
    view.id = 'specimen-case';
    for (const sample of slots) view.append(jarPlate(sample, collected(sample)));
    ctx.panel('Specimen cabinet', view);
  }

  const caseAction: Action = { label: 'Inspect specimen cabinet', run: inspectCase };
  const sampleAction: Action = { label: 'Inspect specimen', run: inspectSample };
  outside.onclick = drone.onclick = inspectSample;

  return {
    update,
    hit(ray: THREE.Raycaster): Action | undefined {
      if (canInspectCase() && ray.intersectObject(cabinet.pane, false).length) return caseAction;
      const site = near();
      if (site) {
        const anchor = anchors[chapterSources.findIndex(id => id === site)];
        if (anchor?.visible && nearby() && ray.intersectObject(anchor, true).length) return sampleAction;
      }
    },
    actions(): Action[] {
      if (canInspectCase()) return [caseAction];
      return nearby() ? [sampleAction] : [];
    },
  };
}

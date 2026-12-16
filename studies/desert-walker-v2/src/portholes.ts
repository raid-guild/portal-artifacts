import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hatchBounds } from './hatch';

export const portholes = [
  { x: -1.02, y: 3.74, width: .45 },
  { x: .5, y: 3.53, width: .65 },
  { x: 1.84, y: 3.70, width: .28 },
] as const;

export const portholeHeight = .20;

type Window = typeof portholes[number];
type Vertex = { index: number; x: number; y: number; z: number };
type Edge = (vertex: Vertex) => number;

const frameDepth = 1.048;
const outerDepth = (window: Window) => window.x > 1.6 ? 1.283 : 1.313;

type Opening = { minX: number; maxX: number; minY: number; maxY: number; maxZ?: number };

const openings: Opening[] = [
  ...portholes.map(({ x, y, width }) => ({
    minX: x - width / 2, maxX: x + width / 2,
    minY: y - portholeHeight / 2, maxY: y + portholeHeight / 2,
  })),
  hatchBounds,
];

function edgesOf({ minX, maxX, minY, maxY, maxZ }: Opening): Edge[] {
  const edges: Edge[] = [
    (vertex) => vertex.x - minX,
    (vertex) => maxX - vertex.x,
    (vertex) => vertex.y - minY,
    (vertex) => maxY - vertex.y,
  ];
  if (maxZ !== undefined) edges.push((vertex) => maxZ - vertex.z);
  return edges;
}

const openingEdges = openings.map(edgesOf);

function overlaps([a, b, c]: Vertex[], { minX, maxX, minY, maxY, maxZ }: Opening) {
  return Math.max(a.x, b.x, c.x) > minX &&
    Math.min(a.x, b.x, c.x) < maxX &&
    Math.max(a.y, b.y, c.y) > minY &&
    Math.min(a.y, b.y, c.y) < maxY &&
    (maxZ === undefined || Math.min(a.z, b.z, c.z) < maxZ);
}

/**
 * Subtract the porthole columns and the starboard-only hatch from the shell.
 * Each plane emits its exterior portion, leaving the opening empty.
 * New cut-edge vertices keep the source UVs, color and normal interpolants.
 */
function cutOpenings(mesh: THREE.Mesh, worldToModel: THREE.Matrix4) {
  const source = mesh.geometry;
  const meshToModel = worldToModel.clone().multiply(mesh.matrixWorld);
  source.computeBoundingBox();
  const bounds = source.boundingBox!.clone().applyMatrix4(meshToModel);
  if (!openings.some(({ minX, maxX, minY, maxY, maxZ }) =>
    bounds.max.x > minX && bounds.min.x < maxX &&
    bounds.max.y > minY && bounds.min.y < maxY &&
    (maxZ === undefined || bounds.min.z < maxZ)
  )) return;

  const position = source.getAttribute('position');
  const originals: Vertex[] = [];
  const vector = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    vector.fromBufferAttribute(position, i).applyMatrix4(meshToModel);
    originals.push({ index: i, x: vector.x, y: vector.y, z: vector.z });
  }
  const attributes = Object.entries(source.attributes).map(([name, attribute]) => {
    const values: number[] = [];
    for (let i = 0; i < attribute.count; i++) {
      for (let c = 0; c < attribute.itemSize; c++) values.push(attribute.getComponent(i, c));
    }
    return { name, attribute, values };
  });
  const indices: number[] = [];
  let nextIndex = position.count;

  function interpolate(a: Vertex, b: Vertex, t: number): Vertex {
    if (t < 1e-8) return a;
    if (t > 1 - 1e-8) return b;
    for (const { attribute, values } of attributes) {
      for (let c = 0; c < attribute.itemSize; c++) {
        values.push(THREE.MathUtils.lerp(values[a.index * attribute.itemSize + c], values[b.index * attribute.itemSize + c], t));
      }
    }
    return {
      index: nextIndex++,
      x: THREE.MathUtils.lerp(a.x, b.x, t),
      y: THREE.MathUtils.lerp(a.y, b.y, t),
      z: THREE.MathUtils.lerp(a.z, b.z, t),
    };
  }

  function subtract(polygon: Vertex[], edges: Edge[]) {
    const preserved: Vertex[][] = [];
    for (const edge of edges) {
      const inside: Vertex[] = [];
      const outside: Vertex[] = [];
      for (let i = 0; i < polygon.length; i++) {
        const a = polygon[i];
        const b = polygon[(i + 1) % polygon.length];
        const da = edge(a);
        const db = edge(b);
        (da >= 0 ? inside : outside).push(a);
        if ((da >= 0) !== (db >= 0)) {
          const cut = interpolate(a, b, da / (da - db));
          inside.push(cut);
          outside.push(cut);
        }
      }
      if (outside.length >= 3) preserved.push(outside);
      if (inside.length < 3) break;
      polygon = inside;
    }
    return preserved;
  }

  const vertexIndex = (index: number) => source.index ? source.index.getX(index) : index;
  for (let i = 0; i < (source.index?.count ?? position.count); i += 3) {
    const triangle = [originals[vertexIndex(i)], originals[vertexIndex(i + 1)], originals[vertexIndex(i + 2)]];
    let pieces = [triangle];
    openings.forEach((opening, index) => {
      if (overlaps(triangle, opening)) pieces = pieces.flatMap((piece) => subtract(piece, openingEdges[index]));
    });
    for (const piece of pieces) {
      for (let j = 1; j < piece.length - 1; j++) {
        const a = piece[0].index;
        const b = piece[j].index;
        const c = piece[j + 1].index;
        if (a !== b && b !== c && c !== a) indices.push(a, b, c);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  for (const { name, attribute, values } of attributes) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, attribute.itemSize));
  }
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  mesh.geometry = geometry;
  source.dispose();
}

function addFrames(model: THREE.Object3D) {
  const frameParts: THREE.BufferGeometry[] = [];
  const glassParts: THREE.BufferGeometry[] = [];
  function tint(geometry: THREE.BufferGeometry, color: number, grain = 0) {
    const colors = new Float32Array(geometry.getAttribute('position').count * 3);
    const shade = new THREE.Color(color);
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      const trace = Math.sin(position.getX(i) * 72 + position.getY(i) * 131 + position.getZ(i) * 169);
      const tone = 1 + grain * trace;
      colors[i * 3] = shade.r * tone;
      colors[i * 3 + 1] = shade.g * tone;
      colors[i * 3 + 2] = shade.b * tone;
    }
    geometry.deleteAttribute('uv');
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    frameParts.push(geometry);
  }

  function box(x: number, y: number, z: number, width: number, height: number, depth: number, color: number) {
    tint(new THREE.BoxGeometry(width, height, depth).translate(x, y, z), color);
  }

  for (const side of [-1, 1]) {
    for (const window of portholes) {
      const { x, y, width } = window;
      const outer = outerDepth(window);
      const tunnel = outer - frameDepth;
      const midZ = side * (outer + frameDepth) / 2;
      const outerRim = width + .09;
      const height = portholeHeight;
      // Bring the sleeve a few millimetres inboard of the cut surfaces so
      // the edges of the thin outer skin and inner liner do not show through.
      const inset = .007;
      for (const edge of [-1, 1]) {
        const jambX = x + edge * (width / 2 - inset + .011);
        const sillY = y + edge * (height / 2 - inset + .011);
        tint(new THREE.BoxGeometry(.022, height + .017, tunnel, 1, 6, 12)
          .translate(jambX, y, midZ), 0x716052, .15);
        tint(new THREE.BoxGeometry(width + .018, .022, tunnel, 12, 1, 8)
          .translate(x, sillY, midZ), edge < 0 ? 0x9d8164 : 0x766653, .12);

        // The narrow angle trims sit just proud of the dark recesses.
        for (const depth of [frameDepth + .042, outer - .061]) {
          box(jambX - edge * .010, y, side * depth, .007, height - .012, .013, 0x514b41);
          box(x, sillY - edge * .010, side * depth, width - .015, .007, .013, 0x514b41);
        }
        box(jambX - edge * .012, y, side * (outer - .068), .004, height - .012, .003, 0xa79780);
        box(x, sillY - edge * .012, side * (outer - .068), width - .015, .004, .003, 0xa79780);
        for (const depth of [frameDepth + .066, outer - .086]) {
          const bolt = new THREE.CylinderGeometry(.006, .008, .007, 6);
          bolt.rotateZ(Math.PI / 2).translate(jambX - edge * .012, y - .051, side * depth);
          tint(bolt, 0xa99b82);
        }
      }
      // Scrapes and dark grit in the lower sill run with the reveal.
      for (let i = 0; i < 18; i++) {
        const px = x + (((i * 11) % 19) / 19 - .5) * (width - .04);
        const depth = frameDepth + .061 + ((i * 9) % 17) / 17 * (tunnel - .15);
        const length = .008 + (i % 5) * .005;
        box(px, y - height / 2 + inset + .001, side * depth, .0015 + (i % 4) * .001, .0015, length, i % 4 === 0 ? 0xd0ac81 : 0x675443);
      }
      // Two visible rims, with a gasket set into the exterior glass bed.
      for (const [depth, pad, tint] of [[frameDepth, .042, 0x9f7453], [outer + .012, .025, 0xa58d67], [outer - .019, .011, 0x2e2823]]) {
        for (const edge of [-1, 1]) {
          box(x + edge * (width + pad) / 2, y, side * depth, pad, height + 2 * pad, .032, tint);
          box(x, y + edge * (height + pad) / 2, side * depth, width, pad, .032, tint);
        }
      }

      for (const dx of [-outerRim / 2 + .016, outerRim / 2 - .016]) {
        for (const dy of [-height / 2 - .018, height / 2 + .018]) {
          const head = new THREE.CylinderGeometry(.009, .011, .009, 6);
          head.rotateX(Math.PI / 2).translate(x + dx, y + dy, side * (frameDepth - .02));
          tint(head, 0x685646);
        }
      }
      const glass = new THREE.PlaneGeometry(width + .006, height + .006);
      if (side < 0) glass.rotateY(Math.PI);
      glass.translate(x, y, side * (outer - .035));
      glassParts.push(glass);
    }
  }

  const frameGeometry = mergeGeometries(frameParts);
  const glassGeometry = mergeGeometries(glassParts);
  [...frameParts, ...glassParts].forEach((part) => part.dispose());
  if (!frameGeometry || !glassGeometry) throw new Error('Could not build the Walker observation windows.');

  const frame = new THREE.Mesh(frameGeometry, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .85, metalness: .12,
  }));
  frame.name = 'Porthole reveals, gaskets and steel rims';
  frame.receiveShadow = true;
  const glass = new THREE.Mesh(glassGeometry, new THREE.MeshStandardMaterial({
    color: '#c6a680',
    roughness: .46,
    side: THREE.DoubleSide,
    transparent: true,
    // Each pane is a single plane and has no interior faces to sort.
    forceSinglePass: true,
    opacity: .115,
    depthWrite: false,
  }));
  glass.name = 'Porthole glass';
  model.add(frame, glass);
}

export function openPortholes(model: THREE.Object3D) {
  model.updateWorldMatrix(true, true);
  const inverseModel = model.matrixWorld.clone().invert();
  const opaqueInsert = model.getObjectByName('hull_service_fittings__Inspection_Window_Opaque');
  opaqueInsert?.removeFromParent();

  model.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    if (/^hull_(and_armor|service_fittings)__/.test(object.name) || object.name === 'Walker exterior · service details') {
      cutOpenings(object, inverseModel);
    }
  });
  addFrames(model);
}

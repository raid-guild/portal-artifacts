import * as THREE from 'three';
import { fault, type Fault } from './condition';
import type { Action, Voyage } from './voyage';

type BayFault = Extract<Fault, 'scope' | 'drone' | 'throttle'>;

/** The physical hotspots use the exposed hardware and the same repair tasks as the cockpit selector. */
export function createMaintenance(ctx: Voyage, openRepair: (target: BayFault) => void) {
  const copper = new THREE.MeshStandardMaterial({ color: '#ab6e40', metalness: .54, roughness: .43 });
  const scorched = new THREE.MeshStandardMaterial({ color: '#201915', roughness: .83 });
  const oxidized = new THREE.MeshStandardMaterial({ color: '#654438', metalness: .39, roughness: .66 });
  const wireJacket = new THREE.MeshStandardMaterial({ color: '#67291f', roughness: .66 });
  const glow = new THREE.MeshBasicMaterial({ color: '#ff833f' });
  const sparkMaterial = new THREE.LineBasicMaterial({
    color: '#ffbf71', transparent: true, opacity: .87, depthWrite: false, toneMapped: false,
  });

  function box(group: THREE.Group, size: number[], at: number[], material: THREE.Material, turn = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material);
    mesh.position.fromArray(at);
    mesh.rotation.y = turn;
    group.add(mesh);
    return mesh;
  }

  function cable(group: THREE.Group, points: number[][], radius: number, material: THREE.Material) {
    const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3().fromArray(point)));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 7, radius, 6), material));
  }

  function ember(group: THREE.Group, position: [number, number, number], dimensions: [number, number], upright = false) {
    const [x, y, z] = position;
    const [width, length] = dimensions;
    const bezel = box(group, [.063, .019, length + .021], position, oxidized);
    const lens = box(group, [width, .003, length], [x, y + .011, z], glow);
    if (upright) {
      for (const item of [bezel, lens]) item.rotation.z = Math.PI / 2;
      lens.position.set(x - .011, y, z);
    }
    return lens;
  }

  function sparks(group: THREE.Group, x: number, y: number, z: number, sideways = false) {
    const end = .038;
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, 0, -.012, end * .44, .007,
      -.012, end * .44, .007, -.006, end, .021,
      .007, end * .13, .008, .013, end * .61, .018,
      -.019, end * .16, -.011, -.023, end * .49, -.017,
    ], 3));
    const lines = new THREE.LineSegments(geometry, sparkMaterial);
    lines.position.set(x, y, z);
    if (sideways) lines.rotation.z = -Math.PI / 2;
    lines.visible = false;
    group.add(lines);
    return lines;
  }

  function burntChip(group: THREE.Group) {
    box(group, [.168, .011, .127], [0, -.009, 0], scorched, -.07);
    box(group, [.140, .019, .090], [0, 0, 0], scorched);
    const split = box(group, [.016, .006, .071], [.025, .013, 0], copper, -.73);
    split.rotation.z = .08;
    box(group, [.048, .006, .022], [-.047, .015, -.030], oxidized, -.18);
    const lamp = ember(group, [.098, .005, .049], [.038, .025]);
    return { lamp, arcs: sparks(group, .013, .017, .008) };
  }

  function frayedCircuit(group: THREE.Group) {
    cable(group, [[-.100,-.010,.041],[-.049,.004,.041],[-.025,.017,.016],[-.018,.023,-.004]], .010, wireJacket);
    cable(group, [[.105,-.016,-.036],[.060,.003,-.042],[.041,.018,-.021],[.027,.025,-.005]], .010, wireJacket);
    cable(group, [[-.022,.022,.007],[-.013,.028,-.012],[-.003,.033,-.021]], .003, copper);
    cable(group, [[.032,.021,-.012],[.012,.029,-.005],[.008,.022,.007]], .0028, copper);
    box(group, [.102,.010,.072], [0,-.027,.006], scorched, -.18);
    const lamp = ember(group, [.096, .024, .055], [.043, .029]);
    return { lamp, arcs: sparks(group, .002, .029, -.005) };
  }

  function spentGovernor(group: THREE.Group) {
    box(group, [.053, .100, .122], [0,0,0], oxidized);
    box(group, [.013, .074, .107], [-.028,.004,0], scorched);
    box(group, [.028, .012, .113], [-.007,-.047,0], copper);
    box(group, [.014, .009, .062], [-.037,.017,0], oxidized);
    const lamp = ember(group, [-.040, .035, 0], [.032, .035], true);
    return { lamp, arcs: sparks(group, -.039, -.020, .026, true) };
  }

  const installations = [
    { id: 'scope', bay: 'Circuit board bay', cover: 'Forward floor grate', state: 'frontGrate',
      name: 'Periscope circuit fault', label: 'Repair periscope · Forward grate',
      location: [-.021,-.076,0], pick: [.16,.060,.11], fittings: burntChip },
    { id: 'drone', bay: 'Wiring bay', cover: 'Aft floor grate', state: 'aftGrate',
      name: 'Drone wiring fault', label: 'Repair survey drone · Aft grate',
      location: [0,-.055,0], pick: [.15,.061,.13], fittings: frayedCircuit },
    { id: 'throttle', bay: 'Aft engine inspection bay', cover: null, state: null,
      name: 'Throttle governor fault', label: 'Repair throttle · Engine bay',
      location: [-.101, .062, .174], pick: [.13,.09,.12], fittings: spentGovernor },
  ] as const;

  const ray = new THREE.Ray();
  const inverse = new THREE.Matrix4();
  const localPoint = new THREE.Vector3();
  const worldPoint = new THREE.Vector3();
  const cameraPoint = new THREE.Vector3();
  const fitted = installations.flatMap(spec => {
    const bay = ctx.model.getObjectByName(spec.bay);
    const cover = spec.cover ? ctx.model.getObjectByName(spec.cover) : undefined;
    if (!bay) return [];
    const group = new THREE.Group();
    group.name = spec.name;
    group.position.fromArray(spec.location);
    group.visible = false;
    bay.add(group);
    const { lamp, arcs } = spec.fittings(group);
    const half = new THREE.Vector3().fromArray(spec.pick);
    const bounds = new THREE.Box3(half.clone().negate(), half);
    const exposed = () => spec.state
      ? ctx.canvas.dataset[spec.state] === 'open' && !!cover && Math.abs(cover.position.x - bay.position.x) > .33
      : bay.visible;
    const action: Action = {
      label: spec.label,
      run: () => {
        if (reachable()) openRepair(spec.id);
      },
    };
    function reachable() {
      const view = ctx.canvas.dataset.camera;
      if (!group.visible || ctx.canvas.inert || ctx.drive === 'parking' ||
          ctx.canvas.dataset.droneRemote === 'true') return false;
      if (view !== (spec.cover ? 'deck' : 'service')) return false;
      group.getWorldPosition(worldPoint);
      ctx.camera.getWorldPosition(cameraPoint);
      return worldPoint.distanceToSquared(cameraPoint) < 4;
    }
    return [{ id: spec.id, group, lamp, arcs, bounds, exposed, action, reachable }];
  });

  return {
    update() {
      const visible: BayFault[] = [];
      for (const [index, bay] of fitted.entries()) {
        bay.group.visible = fault(ctx.fieldLog, bay.id) && bay.exposed();
        if (!bay.group.visible) continue;
        visible.push(bay.id);
        const phase = (ctx.time + index * .49) % 1.79;
        bay.arcs.visible = !ctx.reduced && (phase < .050 || (phase > .134 && phase < .172));
        bay.lamp.scale.setScalar(ctx.reduced ? 1 : .93 + .10 * Math.sin(12 * phase));
      }
      const list = visible.join(' ');
      if (ctx.canvas.dataset.maintenanceFaults !== list) ctx.canvas.dataset.maintenanceFaults = list;
    },
    actions() {
      return fitted.filter(bay => bay.reachable()).map(bay => bay.action);
    },
    hit(raycaster: THREE.Raycaster) {
      let nearest = Infinity;
      let hit: Action | undefined;
      for (const bay of fitted) {
        if (!bay.reachable()) continue;
        inverse.copy(bay.group.matrixWorld).invert();
        ray.copy(raycaster.ray).applyMatrix4(inverse);
        if (!ray.intersectBox(bay.bounds, localPoint)) continue;
        localPoint.applyMatrix4(bay.group.matrixWorld);
        const distance = raycaster.ray.origin.distanceToSquared(localPoint);
        if (distance < nearest) {
          nearest = distance;
          hit = bay.action;
        }
      }
      return hit;
    },
  };
}

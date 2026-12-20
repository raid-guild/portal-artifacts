import {
  BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group,
  IcosahedronGeometry, MathUtils, Mesh, MeshStandardMaterial, Object3D, Vector3,
} from 'three';

const perchTop = new Vector3(.55, .61, -6.65);
const approach = new Vector3(6.5, 3.6, -6.8);
const braking = new Vector3(2.95, 1.58, -6.9);
const russet = new Color('#ac8069');

export function makeLandingBird(scene: Object3D) {
  const set = new Group();
  set.name = 'Ivory bird landing in the first grove';
  scene.add(set);

  const wood = new MeshStandardMaterial({ color: '#968166', roughness: 1, flatShading: true });
  const softwood = new MeshStandardMaterial({ color: '#b3a388', roughness: 1, flatShading: true });
  function branch(start: Vector3, end: Vector3, base: number, tip: number, color = wood) {
    const stem = new Mesh(new CylinderGeometry(tip, base, start.distanceTo(end), 8), color);
    stem.position.copy(start).lerp(end, .5);
    stem.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), end.clone().sub(start).normalize());
    stem.castShadow = true;
    set.add(stem);
  }
  const fork = new Vector3(-.65, .29, -6.27);
  branch(new Vector3(-1.30, -.14, -6.05), fork, .21, .143);
  branch(fork, new Vector3(.98, .62, -6.80), .148, .069);
  branch(fork, new Vector3(-.21, .82, -6.30), .079, .015, softwood);
  branch(new Vector3(.41, .49, -6.56), new Vector3(.71, .30, -7.04), .051, .012);
  branch(new Vector3(-.29, .35, -6.36), new Vector3(-.11, .06, -5.96), .063, .014);

  const bird = new Group();
  set.add(bird);
  const pale = new MeshStandardMaterial({ color: '#fff3cf', roughness: .84, flatShading: true });
  const cream = new MeshStandardMaterial({ color: '#e5c99d', roughness: .86, flatShading: true });
  const dark = new MeshStandardMaterial({ color: '#302622', roughness: .46 });
  const ochre = new MeshStandardMaterial({ color: '#be864a', roughness: .78 });
  const volume = new IcosahedronGeometry(1, 1);
  function form(color: MeshStandardMaterial, position: [number, number, number], scale: [number, number, number]) {
    const piece = new Mesh(volume, color);
    piece.position.set(...position);
    piece.scale.set(...scale);
    piece.castShadow = true;
    bird.add(piece);
    return piece;
  }
  form(cream, [0, .04, -.02], [.128, .134, .236]);
  form(pale, [0, .114, -.043], [.114, .087, .223]);
  const head = form(pale, [0, .169, .177], [.087, .094, .111]);
  const bill = form(ochre, [0, .134, .288], [.042, .033, .084]);
  bill.rotation.x = -.13;
  for (const side of [-1, 1]) {
    form(dark, [side * .072, .191, .218], [.023, .021, .024]);
    form(pale, [side * .088, .199, .231], [.008, .008, .009]);
  }

  const featherMaterial = new MeshStandardMaterial({
    vertexColors: true, roughness: .92, side: DoubleSide, flatShading: true,
  });
  const featherLight = new Color('#f6edd5');
  const featherShade = new Color('#c9b39c');
  const featherTip = new Color('#a18169');
  type Point = readonly [number, number, number];
  function feathers(parent: Object3D, triangles: readonly (readonly [Point, Point, Point, Color])[]) {
    const shape = new BufferGeometry();
    const xyz: number[] = [];
    const color: number[] = [];
    for (const [a, b, c, tint] of triangles) {
      xyz.push(...a, ...b, ...c);
      color.push(tint.r, tint.g, tint.b, tint.r, tint.g, tint.b, tint.r, tint.g, tint.b);
    }
    shape.setAttribute('position', new Float32BufferAttribute(xyz, 3));
    shape.setAttribute('color', new Float32BufferAttribute(color, 3));
    shape.computeVertexNormals();
    const mesh = new Mesh(shape, featherMaterial);
    mesh.castShadow = true;
    parent.add(mesh);
  }
  feathers(bird, [
    [[-.09, .06, -.16], [0, .065, -.16], [-.141, -.022, -.52], featherShade],
    [[0, .065, -.16], [.09, .06, -.16], [.141, -.022, -.52], featherLight],
    [[0, .065, -.16], [.141, -.022, -.52], [0, .016, -.45], featherShade],
    [[0, .065, -.16], [0, .016, -.45], [-.141, -.022, -.52], featherLight],
  ]);
  const wings = [-1, 1].map(side => {
    const wing = new Group();
    wing.position.set(side * .087, .08, .08);
    wing.scale.x = side;
    bird.add(wing);
    const root = [0, 0, .08] as const;
    const elbow = [.35, .047, .15] as const;
    const wrist = [.62, .032, .033] as const;
    const tip = [1.02, -.045, -.195] as const;
    const vane = [.43, -.033, -.09] as const;
    const brake = [.18, -.035, -.29] as const;
    feathers(wing, [
      [root, elbow, vane, featherLight], [root, vane, brake, featherShade],
      [elbow, wrist, vane, featherLight], [wrist, tip, vane, featherShade],
      [tip, [.83, -.051, -.24], vane, featherTip],
      [[.83, -.051, -.24], [.73, -.04, -.254], vane, featherLight],
      [[.73, -.04, -.254], [.62, -.032, -.263], vane, featherShade],
      [[.62, -.032, -.263], [.49, -.03, -.276], vane, featherTip],
      [[.49, -.03, -.276], brake, vane, featherLight],
    ]);
    return wing;
  });
  const legs = new Group();
  const legInk = new MeshStandardMaterial({ color: russet, roughness: .83 });
  bird.add(legs);
  const legGeo = new CylinderGeometry(.012, .014, .25, 5);
  const talonGeo = new CylinderGeometry(.008, .012, .078, 5).rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const leg = new Mesh(legGeo, legInk);
    leg.position.set(side * .065, -.166, .014);
    leg.rotation.x = -.20;
    legs.add(leg);
    for (const toe of [-1, 1]) {
      const claw = new Mesh(talonGeo, legInk);
      claw.position.set(side * .065 + toe * .016, -.283, .08);
      claw.rotation.y = toe * .29;
      legs.add(claw);
    }
  }
  const position = new Vector3();
  const touch = perchTop.clone().add(new Vector3(0, .308, 0));
  return {
    update(time: number) {
      set.visible = time >= 10.7;
      bird.visible = time >= 12;
      if (!set.visible) return;
      const progress = MathUtils.smoothstep(time, 12, 15.37);
      const landed = MathUtils.smoothstep(time, 15.22, 15.68);
      const wingfold = MathUtils.smoothstep(time, 15.18, 15.70);
      const perched = MathUtils.smoothstep(time, 15.56, 16.5);
      const flap = Math.sin((time - 12) * Math.PI * 4.9) * (.68 + progress * .39);
      position.copy(approach).multiplyScalar((1 - progress) ** 2)
        .addScaledVector(braking, 2 * progress * (1 - progress))
        .addScaledVector(touch, progress ** 2);
      position.y += .079 * Math.sin(time * 8) * (1 - landed);
      position.y -= .034 * Math.sin(landed * Math.PI);
      bird.position.copy(position);
      bird.rotation.y = -2.10 + .18 * progress + .39 * landed;
      bird.rotation.x = .18 * (1 - progress) - .32 * progress * (1 - landed);
      for (let i = 0; i < wings.length; i++) {
        const side = i * 2 - 1;
        wings[i].rotation.z = side * MathUtils.lerp(flap, -.57, wingfold);
        wings[i].rotation.y = side * MathUtils.lerp(-.14, 1.40, wingfold);
        wings[i].scale.x = side * MathUtils.lerp(1, .35, wingfold);
      }
      legs.scale.y = .2 + .8 * MathUtils.smoothstep(progress, .5, .90);
      legs.rotation.x = -.68 * (1 - landed);
      head.position.y = .169 + .025 * perched * Math.sin(time * 3.4);
    },
    position,
    perch: perchTop,
  };
}

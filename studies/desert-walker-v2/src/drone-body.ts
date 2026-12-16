import * as THREE from 'three';
import { DetailBatch } from './exterior';

const shell = 0xab612d;
const oxide = 0x69422d;
const dark = 0x332b26;
const steel = 0x776b59;
const bronze = 0xaa8659;
const salt = 0xd1b98b;
const up = new THREE.Vector3(0, 1, 0);
const forward = new THREE.Vector3(-1, 0, 0);
const horizontal = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

export function addDroneBody(model: THREE.Object3D) {
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .81, metalness: .24 });
  // The existing rounded roof boss contains the connector. Its shoulder carries the new saddle.
  const dock = new THREE.Vector3(-1.16, 5.945, 0);
  const charger = new THREE.Group();
  charger.name = 'Drone charging dock';
  charger.position.copy(dock);
  model.add(charger);
  const cradle = new DetailBatch(metal);
  cradle.cylinder(new THREE.Vector3(0, -.21, 0), up, .434, .33, dark, 16);
  cradle.cylinder(new THREE.Vector3(0, -.056, 0), up, .457, .043, oxide, 16);
  cradle.cylinder(new THREE.Vector3(0, -.026, 0), up, .429, .037, steel, 16);
  cradle.cylinder(new THREE.Vector3(0, -.008, 0), up, .292, .024, dark, 12);
  for (const z of [-.22, .22]) {
    cradle.box([0, -.003, z], [.54, .033, .061], oxide);
    cradle.box([0, .024, z], [.42, .023, .027], bronze);
    for (const x of [-.28, .28]) {
      cradle.box([x, .016, z], [.11, .082, .083], steel);
      cradle.cylinder(new THREE.Vector3(x, .071, z), up, .026, .027, bronze, 6);
    }
  }
  cradle.tube([[.306, -.101, .31], [.373, -.212, .424], [.488, -.709, .446],
    [.63, -.94, .43], [.78, -.96, .43]], .022, dark, 12);
  cradle.mount(charger, 'Riveted charging collar and brass guide rails').castShadow = true;

  const craft = new THREE.Group();
  craft.name = 'Survey drone';
  craft.position.copy(dock);
  model.add(craft);
  const hull = new DetailBatch(metal);
  hull.box([0, .125, 0], [.656, .118, .378], dark);
  hull.box([.043, .191, 0], [.548, .080, .338], shell);
  hull.cylinder(new THREE.Vector3(.144, .235, 0), up, .08, .036, bronze, 8);
  hull.box([-.19, .235, 0], [.13, .008, .18], oxide);
  for (let i = -1; i <= 1; i++) hull.box([-.19, .241, i * .047], [.077, .007, .017], steel);
  hull.cylinder(new THREE.Vector3(-.333, .131, 0), forward, .095, .065, steel, 12);
  hull.cylinder(new THREE.Vector3(-.368, .131, 0), forward, .071, .027, dark, 12);
  hull.cylinder(new THREE.Vector3(-.386, .131, 0), forward, .051, .014, 0x41605c, 12);
  hull.cylinder(new THREE.Vector3(-.394, .138, .011), forward, .025, .005, 0x688078, 8);

  const fan = new DetailBatch(metal);
  fan.cylinder(new THREE.Vector3(), up, .038, .047, bronze, 8);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Quaternion().setFromAxisAngle(up, i * Math.PI / 2 + .31);
    const at = new THREE.Vector3(.078, 0, 0).applyQuaternion(blade);
    fan.box([at.x, 0, at.z], [.116, .013, .041], steel, blade);
  }
  const rotor = fan.mount(craft, 'Ducted lift rotor');
  const rotors: THREE.Mesh[] = [];
  for (const x of [-.239, .239]) for (const z of [-.337, .337]) {
    hull.box([x, .117, z * .67], [.092, .069, .237], oxide);
    hull.add(new THREE.TorusGeometry(.157, .022, 6, 20), dark, new THREE.Vector3(x, .103, z), horizontal);
    hull.add(new THREE.TorusGeometry(.16, .017, 6, 20), shell, new THREE.Vector3(x, .151, z), horizontal);
    hull.cylinder(new THREE.Vector3(x, .171, z + Math.sign(z) * .158), up, .024, .016, x < 0 ? salt : oxide, 8);
    hull.cylinder(new THREE.Vector3(x, .073, z * .55), up, .026, .098, dark, 8);
    const prop = rotors.length ? rotor.clone() : rotor;
    prop.position.set(x, .126, z);
    craft.add(prop);
    rotors.push(prop);
  }

  // Pale split chevrons stay recognizable against the dark hull during a fly-by.
  for (const sign of [-1, 1]) for (const x of [.115, .217]) {
    const angle = new THREE.Quaternion().setFromAxisAngle(up, sign * .62);
    hull.box([x, .235, sign * .091], [.096, .008, .022], salt, angle);
  }
  for (const x of [-.247, .273]) for (const z of [-.142, .142]) {
    hull.cylinder(new THREE.Vector3(x, .235, z), up, .015, .021, bronze, 6);
  }
  hull.mount(craft, 'Weathered survey drone shell and four fan ducts').castShadow = true;

  return {
    craft,
    dock,
    spin(seconds: number, power: number) {
      rotors.forEach((prop, index) => {
        prop.rotation.y = power > 0 ? seconds * (26 + 34 * power) * (index % 2 ? 1 : -1) : index * .51;
      });
    },
  };
}

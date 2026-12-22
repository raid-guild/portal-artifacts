import {
  BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial,
  Quaternion, SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { oasisX, oasisZ, shoreProps } from './shore';
import { heightAt } from './terrain';

export const fishingRodName = 'Sirocco fishing rod';

export function addFishingRod(coast: Group) {
  // The outer palm just past the intake has dry ground on both sides.
  const palm = shoreProps.find(prop => prop.kind === 'palm' && Math.abs(prop.angle - .039) < .001);
  if (!palm) return;

  const buttX = palm.x + .85;
  const buttZ = palm.z - .32;
  const butt = new Vector3(buttX, heightAt(oasisX + buttX, oasisZ + buttZ) + .035, buttZ);
  const tip = new Vector3(palm.x + .13, heightAt(oasisX + palm.x, oasisZ + palm.z) + 1.99, palm.z - .15);
  const rod = new Group();
  rod.name = fishingRodName;
  rod.position.copy(butt).lerp(tip, .32);
  coast.add(rod);

  const at = (fraction: number) => butt.clone().lerp(tip, fraction).sub(rod.position);
  const along = tip.clone().sub(butt).normalize();
  const outside = new Vector3(0, 0, -1);
  const axle = new Vector3().crossVectors(outside, along).normalize();
  const up = new Vector3(0, 1, 0);
  const forward = new Vector3(0, 0, 1);
  const parts: BufferGeometry[] = [];
  const graphite = '#322b24';
  const brass = '#b99a67';
  const binding = '#455b4c';

  function add(shape: BufferGeometry, color: string) {
    const vertices = shape.getAttribute('position').count;
    const paint = new Color(color);
    const tint = new Float32BufferAttribute(new Float32Array(vertices * 3), 3);
    for (let i = 0; i < vertices; i++) tint.setXYZ(i, paint.r, paint.g, paint.b);
    shape.setAttribute('color', tint);
    parts.push(shape);
  }

  function sleeve(from: Vector3, to: Vector3, bottom: number, top: number, paint: string, sides = 8) {
    const axis = to.clone().sub(from);
    const turn = new Quaternion().setFromUnitVectors(up, axis.clone().normalize());
    const center = from.clone().lerp(to, .5);
    const shape = new CylinderGeometry(top, bottom, axis.length(), sides);
    add(shape.applyQuaternion(turn).translate(center.x, center.y, center.z), paint);
  }

  function ring(center: Vector3, axis: Vector3, radius: number, thickness: number, paint: string) {
    const loop = new TorusGeometry(radius, thickness, 5, 10);
    const turn = new Quaternion().setFromUnitVectors(forward, axis);
    add(loop.applyQuaternion(turn).translate(center.x, center.y, center.z), paint);
  }

  sleeve(at(0), at(.19), .042, .034, '#997656');
  sleeve(at(.18), at(.34), .029, .026, '#524238');
  sleeve(at(.32), at(.67), .022, .015, '#b48048');
  sleeve(at(.67), at(1), .015, .006, '#c2945a');
  sleeve(at(0), at(.025), .043, .043, graphite);
  for (const position of [.04, .07, .11, .15, .19, .29, .33]) {
    sleeve(at(position), at(position + .014), .040, .039, position < .18 ? '#715439' : brass);
  }
  for (const position of [.43, .66, .84, .98]) {
    const size = .026 - position * .011;
    sleeve(at(position - .014), at(position + .014), size, size, binding);
  }

  // The line threads through brass guides and hangs from the top eye.
  const eyes = [.48, .66, .84, .995].map((fraction, i) => {
    const center = at(fraction).addScaledVector(outside, .067 - i * .011);
    sleeve(at(fraction), center, .008, .006, brass);
    ring(center, along, .023 - i * .003, .004, graphite);
    return center;
  });

  const reel = at(.27).addScaledVector(outside, .117);
  const hub = (side: number) => reel.clone().addScaledVector(axle, side);
  sleeve(at(.27), reel, .022, .028, graphite);
  sleeve(hub(-.056), hub(.063), .070, .070, graphite, 12);
  sleeve(hub(-.045), hub(.050), .086, .086, '#7a8b7b', 12);
  for (const side of [-.051, .053]) {
    sleeve(hub(side), hub(side + .014), .10, .099, graphite, 12);
    ring(hub(side + .014), axle, .081, .008, brass);
  }
  sleeve(hub(.06), hub(.09), .027, .024, brass);
  const handle = hub(.087).addScaledVector(along, -.13).addScaledVector(outside, -.045);
  sleeve(hub(.087), handle, .016, .013, '#928473');
  sleeve(handle, handle.clone().addScaledVector(axle, .065), .029, .029, '#79573d');
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3;
    const screw = hub(.067).addScaledVector(along, .062 * Math.cos(angle))
      .addScaledVector(outside, .062 * Math.sin(angle));
    sleeve(screw, screw.clone().addScaledVector(axle, .006), .009, .009, brass, 6);
  }

  // Hang the float in the opening between the two trunks as seen from the intake.
  const float = eyes[3].clone().add(new Vector3(.37, -.53, .01));
  const slack = eyes[3].clone().lerp(float, .52).addScaledVector(outside, .04);
  const line = [reel.clone().addScaledVector(outside, .080), ...eyes, slack, float];
  for (let i = 1; i < line.length; i++) sleeve(line[i - 1], line[i], .004, .004, '#c4ae7c', 5);
  add(new SphereGeometry(1, 8, 8, 0, Math.PI * 2, 0, Math.PI / 2)
    .scale(.039, .08, .039).translate(float.x, float.y, float.z), '#b73e29');
  add(new SphereGeometry(1, 8, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)
    .scale(.039, .08, .039).translate(float.x, float.y, float.z), '#e9cc8b');

  const mesh = new Mesh(mergeGeometries(parts)!, new MeshStandardMaterial({
    vertexColors: true, roughness: .78, metalness: .16,
  }));
  mesh.name = 'Weathered rod, brass reel and painted float';
  rod.add(mesh);
  for (const shape of parts) shape.dispose();

  // A pick sleeve gives the same forgiving target on a phone as a bulky prop.
  // Its material never draws, but Three can still raycast against the mesh.
  const pick = new Mesh(new CylinderGeometry(.19, .25, butt.distanceTo(tip), 8), new MeshStandardMaterial({ visible: false }));
  pick.position.copy(at(.5));
  pick.quaternion.setFromUnitVectors(up, along);
  rod.add(pick);
}

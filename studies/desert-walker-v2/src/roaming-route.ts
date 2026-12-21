// Basin coordinates. The route crosses several survey bearings and has no map pin.
const waypoints = [
  [-410, -65], [-650, -130], [-835, -90],
  [-1015, -175], [-1150, -135], [-1260, -165], [-1360, -310],
] as const;
const cruise = 1.35;
const stopSeconds = 18;
const ramp = 4;
export const trackLifetime = 48;

type Point = { x: number; z: number };
export type RoamingPose = Point & { yaw: number; course: number; distance: number; speed: number; stopped: boolean; pass: number };

function curve(p0: number, p1: number, p2: number, p3: number, t: number) {
  return p1 + .5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3
    + t * (3 * p1 - p0 - 3 * p2 + p3)));
}

// Sample the spline by distance so speed and footprint spacing stay consistent through bends.
const route: (Point & { distance: number })[] = [{ x: waypoints[0][0], z: waypoints[0][1], distance: 0 }];
for (let i = 0; i < waypoints.length - 1; i++) {
  const a = waypoints[Math.max(0, i - 1)], b = waypoints[i];
  const c = waypoints[i + 1], d = waypoints[Math.min(waypoints.length - 1, i + 2)];
  for (let j = 1; j <= 96; j++) {
    const t = j / 96;
    const x = curve(a[0], b[0], c[0], d[0], t), z = curve(a[1], b[1], c[1], d[1], t);
    const previous = route[route.length - 1];
    route.push({ x, z, distance: previous.distance + Math.hypot(x - previous.x, z - previous.z) });
  }
}
const length = route[route.length - 1].distance;
const travelSeconds = length / cruise + ramp;
const legSeconds = stopSeconds + travelSeconds;
export const roamingPeriod = legSeconds * 2;

function smooth(t: number) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}

export function roamingPose(journeySeconds: number, seed = 0): RoamingPose {
  const offset = ((Math.imul(seed, 0x9e3779b1) >>> 0) / 0x100000000) * roamingPeriod;
  const sinceDeparture = journeySeconds + offset;
  const cycle = ((sinceDeparture % roamingPeriod) + roamingPeriod) % roamingPeriod;
  const outbound = cycle < legSeconds;
  const local = cycle % legSeconds;
  const moving = Math.max(0, local - stopSeconds);
  const remaining = travelSeconds - moving;
  const speed = cruise * Math.min(1, moving / ramp, remaining / ramp);
  const distance = moving < ramp ? cruise * moving ** 2 / (2 * ramp)
    : remaining < ramp ? length - cruise * remaining ** 2 / (2 * ramp)
    : cruise * (moving - ramp / 2);
  const position = outbound ? distance : length - distance;

  let low = 0, high = route.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (route[middle].distance < position) low = middle;
    else high = middle;
  }
  const a = route[low], b = route[high];
  const t = (position - a.distance) / (b.distance - a.distance);
  const steer = Math.atan2(b.z - a.z, a.x - b.x);
  const turn = Math.PI * (1 - smooth((local - 5) / 9));
  return {
    x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t,
    course: steer,
    yaw: steer + (outbound ? turn : Math.PI + turn),
    distance: (outbound ? 0 : length) + distance,
    speed, stopped: local <= stopSeconds,
    pass: Math.floor(sinceDeparture / roamingPeriod) * 2 + (outbound ? 0 : 1),
  };
}

export function roamingTrackFade(age: number) {
  return 1 - smooth((age - 7) / (trackLifetime - 7));
}

export function bypassSide(pose: RoamingPose, point: Point) {
  return Math.sin(pose.course) * (point.x - pose.x) + Math.cos(pose.course) * (point.z - pose.z) > 0 ? -1 : 1;
}

export function bypassWalker(pose: RoamingPose, obstacle: Point, side: number, clearance: number) {
  const dx = obstacle.x - pose.x, dz = obstacle.z - pose.z;
  // Enter and leave the detour gently, leaving enough room for the boarding stairs.
  if (dx * dx + dz * dz > (clearance + 22) ** 2 + (clearance + 12) ** 2) return pose;
  const sine = Math.sin(pose.course), cosine = Math.cos(pose.course);
  const across = (dx * sine + dz * cosine) * side;
  const along = dx * cosine - dz * sine;
  const shift = Math.max(0, across + clearance + 2)
    * (1 - smooth((Math.abs(along) - clearance) / 22))
    * (1 - smooth((across - clearance) / 12));
  return { ...pose, x: pose.x + sine * side * shift, z: pose.z + cosine * side * shift };
}

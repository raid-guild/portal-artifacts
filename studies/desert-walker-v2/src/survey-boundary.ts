// Give the entire expedition room to explore, including the sites past Sirocco.
const endX = -1460;
const endZ = -375;
const lengthSquared = endX ** 2 + endZ ** 2;
export const perimeterWarning = 480;
const stormPeak = 504;
const turnaround = 516;
const resetAt = 470;
const alignedAngle = 8 * Math.PI / 180;
const inwardAngle = 86 * Math.PI / 180;

type Position = { x: number; z: number };
type Pose = Position & { yaw: number };

export function boundaryAt({ x, z }: Position) {
  const along = Math.max(0, Math.min(1, (x * endX + z * endZ) / lengthSquared));
  const dx = endX * along - x;
  const dz = endZ * along - z;
  const distance = Math.hypot(dx, dz);
  const yaw = Math.atan2(dz, -dx);
  const bearing = (Math.round(-yaw * 180 / Math.PI) + 360) % 360;
  const blend = Math.max(0, Math.min(1, (distance - perimeterWarning) / (stormPeak - perimeterWarning)));
  return { distance, yaw, bearing, storm: blend ** 2 * (3 - 2 * blend) };
}

export function createSurveyBoundary(canvas: HTMLCanvasElement) {
  let warned = false;
  let turn = 0;
  let turnaroundComplete = false;
  let distance = 0;

  function update(pose: Pose, drive: 'parked' | 'walking' | 'parking') {
    const edge = boundaryAt(pose);
    distance = edge.distance;
    if (distance < resetAt) {
      warned = turnaroundComplete = false;
      turn = 0;
      delete canvas.dataset.perimeter;
      delete canvas.dataset.returnBearing;
      return;
    }
    if (distance < perimeterWarning && !warned && !turnaroundComplete) return;

    const error = edge.yaw - pose.yaw;
    const angle = Math.atan2(Math.sin(error), Math.cos(error));
    const inward = Math.abs(angle) <= inwardAngle;
    if (drive === 'walking') {
      turnaroundComplete = false;
      // Keep the same direction through ±180°, including a straight outward approach.
      if (distance >= turnaround && !turn && !inward) turn = angle < 0 ? -1 : 1;
      if (turn && Math.abs(angle) <= alignedAngle) {
        turn = 0;
        turnaroundComplete = true;
      }
    }
    const phase = turn || (turnaroundComplete && drive === 'parking') ? 'turning'
      : turnaroundComplete || (drive === 'parked' && inward && distance >= stormPeak) ? 'parked'
      : inward ? 'returning' : 'warning';
    if (canvas.dataset.perimeter !== phase) canvas.dataset.perimeter = phase;
    const bearing = String(edge.bearing);
    if (canvas.dataset.returnBearing !== bearing) canvas.dataset.returnBearing = bearing;
    if (drive === 'walking' && distance >= perimeterWarning && !warned && !inward) {
      warned = true;
      canvas.dispatchEvent(new Event('perimeter-warning'));
    }
  }

  return {
    update,
    get turn() { return turn; },
    get readyToPark() { return turnaroundComplete; },
    get distance() { return distance; },
  };
}

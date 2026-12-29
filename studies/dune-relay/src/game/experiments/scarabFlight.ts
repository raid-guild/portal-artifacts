type Point = { x: number; y: number };
type FlightBounds = { left: number; right: number; top: number; bottom: number };

const tau = 2 * Math.PI;
const loopEnd = 0.38;
const approachStart = 0.83;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function scarabFlight(origin: Point, target: Point, bounds: FlightBounds, preferredSide: 1 | -1) {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const distance = Math.hypot(dx, dy);
  const forwardX = distance ? dx / distance : 0;
  const forwardY = distance ? dy / distance : -1;
  const lateralX = -forwardY;
  const lateralY = forwardX;
  const aim = Math.atan2(forwardY, forwardX) + Math.PI / 2;
  const loopRadius = Math.min(27, distance * 0.34);
  const loopDrift = Math.min(44, distance * 0.18);
  const zigAmplitude = Math.min(33, distance * 0.38);
  const approachDistance = distance * 0.84;

  const roomOnSide = (side: number) => {
    const x = lateralX * side;
    const y = lateralY * side;
    return Math.min(
      x > 0 ? (bounds.right - origin.x) / x : x < 0 ? (bounds.left - origin.x) / x : Infinity,
      y > 0 ? (bounds.bottom - origin.y) / y : y < 0 ? (bounds.top - origin.y) / y : Infinity,
    );
  };
  const preferredRoom = roomOnSide(preferredSide);
  const side = preferredRoom < 2 * loopRadius && roomOnSide(-preferredSide) > preferredRoom ? -preferredSide : preferredSide;

  function position(t: number): Point {
    if (t <= 0) return origin;
    if (t >= 1) return target;
    let forward: number;
    let lateral = 0;
    if (t < loopEnd) {
      // A compact turn with enough backward movement to read as a loop.
      const phase = t / loopEnd;
      forward = loopDrift * phase + loopRadius * Math.sin(tau * phase);
      lateral = side * loopRadius * (1 - Math.cos(tau * phase));
    } else if (t < approachStart) {
      const phase = (t - loopEnd) / (approachStart - loopEnd);
      forward = loopDrift + (approachDistance - loopDrift) * phase;
      lateral = side * zigAmplitude * Math.sin(3 * Math.PI * phase) * Math.sin(Math.PI * phase);
    } else {
      const phase = (t - approachStart) / (1 - approachStart);
      forward = approachDistance + (distance - approachDistance) * phase * (2 - phase);
    }
    return {
      x: clamp(origin.x + forwardX * forward + lateralX * lateral, bounds.left, bounds.right),
      y: clamp(origin.y + forwardY * forward + lateralY * lateral, bounds.top, bounds.bottom),
    };
  }

  function frame(t: number) {
    const previous = position(t - 0.01);
    const next = position(t + 0.01);
    const heading = next.x === previous.x && next.y === previous.y
      ? aim : Math.atan2(next.y - previous.y, next.x - previous.x) + Math.PI / 2;
    const wingbeat = Math.sin(8 * tau * t) * Math.sin(Math.PI * t);
    return { ...position(t), rotation: t >= approachStart ? aim : heading, scaleX: 1 + 0.24 * wingbeat, scaleY: 1 - 0.10 * wingbeat };
  }

  return { duration: 390 + Math.min(120, distance * 0.24), frame };
}

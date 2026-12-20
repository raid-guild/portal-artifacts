import { bearingTo } from './discovery';

type BasinPoint = { x: number; z: number };

export function waypointReading(
  pose: BasinPoint, point: BasinPoint, approximate = false, isPin = false,
) {
  const range = Math.hypot(point.x - pose.x, point.z - pose.z) * 1.5;
  const meters = approximate ? Math.round(range / 10) * 10 : Math.round(range);
  const bearing = String(bearingTo(pose, point)).padStart(3, '0');
  return isPin && meters === 0 ? 'At this waypoint' : `BRG ${bearing}° · ${approximate ? '~' : ''}${meters} m`;
}

type Point = { x: number; y: number };
type Rect = Point & { width: number; height: number };

export type ChartLabel = Point & {
  text: string;
  color: string;
  font?: string;
  radiusX: number;
  radiusY: number;
  selected?: boolean;
};

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.width && a.x + a.width > b.x &&
    a.y < b.y + b.height && a.y + a.height > b.y;
}

function crosses(rect: Rect, a: Point, b: Point) {
  const low = Math.max(rect.x, Math.min(a.x, b.x));
  const high = Math.min(rect.x + rect.width, Math.max(a.x, b.x));
  if (low > high || Math.min(a.y, b.y) > rect.y + rect.height || Math.max(a.y, b.y) < rect.y) return false;
  if (a.x === b.x) return true;
  // Clip the segment to the label's horizontal span, then check the vertical span.
  const gradient = (b.y - a.y) / (b.x - a.x);
  const y1 = a.y + (low - a.x) * gradient;
  const y2 = a.y + (high - a.x) * gradient;
  return Math.min(y1, y2) <= rect.y + rect.height && Math.max(y1, y2) >= rect.y;
}

function around(x: number, y: number, radiusX: number, radiusY = radiusX): Rect {
  return { x: x - radiusX, y: y - radiusY, width: radiusX * 2, height: radiusY * 2 };
}

export function drawChartLabels(
  ink: CanvasRenderingContext2D, labels: ChartLabel[], pilot: Point, pins: Point[],
  route: Point[], guide?: Point,
) {
  const occupied = [around(pilot.x, pilot.y, 13),
    ...pins.map(({x, y}) => around(x, y - 7, 9, 14)),
    ...labels.map(({x, y, radiusX, radiusY}) => around(x, y, radiusX + 1, radiusY + 1))];
  const ordered = [...labels.filter(label => label.selected), ...labels.filter(label => !label.selected)];
  ink.save();
  ink.textAlign = 'left';
  ink.textBaseline = 'alphabetic';
  ink.lineJoin = 'round';
  const compact = window.innerWidth <= 540;
  for (const label of ordered) {
    if (label.selected) {
      ink.beginPath();
      ink.arc(label.x, label.y, Math.max(label.radiusX, label.radiusY) + 4, 0, 2 * Math.PI);
      ink.strokeStyle = '#973d29';
      ink.lineWidth = 1.5;
      ink.stroke();
    }
    ink.font = compact ? 'bold 11px monospace' : label.font ?? 'bold 9px monospace';
    const measured = ink.measureText(label.text);
    const width = Math.ceil(measured.width) + 4;
    const ascent = Math.ceil(measured.actualBoundingBoxAscent);
    const height = ascent + Math.ceil(measured.actualBoundingBoxDescent) + 4;
    const fits = (candidate: Rect) =>
      candidate.x >= 21 && candidate.y >= 59 && candidate.x + width <= 491 &&
      candidate.y + height <= 216 && !occupied.some(rect => overlaps(candidate, rect));
    const onRoute = (candidate: Rect) =>
      (guide && crosses(candidate, pilot, guide)) ||
      route.some((end, index) => index > 0 && crosses(candidate, route[index - 1], end));
    let choice: Rect | undefined;
    let fallback: Rect | undefined;
    for (const gap of [4, 12, 24, 40, 60]) {
      const right = label.x + label.radiusX + gap;
      const left = label.x - label.radiusX - width - gap;
      const above = label.y - label.radiusY - height - gap;
      const below = label.y + label.radiusY + gap;
      const middle = label.y - height / 2;
      const center = label.x - width / 2;
      for (const [x, y] of [[right, above], [left, above], [center, above], [right, middle],
        [left, middle], [right, below], [left, below], [center, below]]) {
        const candidate = { x, y, width, height };
        if (!fits(candidate)) continue;
        fallback ??= candidate;
        if (!onRoute(candidate)) {
          choice = candidate;
          break;
        }
      }
      if (choice) break;
    }
    // In a cluster, preserve marker and text clearance even if a route crosses the label.
    choice ??= fallback;
    if (!choice) continue;
    occupied.push(choice);
    const x = choice.x + 2;
    const y = choice.y + 2 + ascent;
    const edgeX = Math.max(choice.x, Math.min(label.x, choice.x + width));
    const edgeY = Math.max(choice.y, Math.min(label.y, choice.y + height));
    if (Math.hypot(edgeX - label.x, edgeY - label.y) > Math.max(label.radiusX, label.radiusY) + 12) {
      // A fine leader preserves the association when a cluster pushes a label away.
      ink.lineWidth = .6;
      ink.strokeStyle = '#836744a0';
      ink.beginPath();
      ink.moveTo(edgeX, edgeY);
      ink.lineTo(label.x, label.y);
      ink.stroke();
    }
    ink.lineWidth = 2;
    ink.strokeStyle = '#ead5a7';
    ink.strokeText(label.text, x, y);
    ink.fillStyle = label.color;
    ink.fillText(label.text, x, y);
  }
  ink.restore();
}

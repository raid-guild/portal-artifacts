import type * as Phaser from "phaser";
import type { Cell, RelayState } from "../core";

export type Point = { x: number; y: number };
type Phase = "closed" | "pulse" | "retracting" | "open";
export type Tween = (target: object, config: Omit<Phaser.Types.Tweens.TweenBuilderConfig, "targets" | "onComplete">) => Promise<void>;

export const dormant = 0xaaa18d;
export const energized = 0xffdf93;
export const shadow = 0x222c32;

function drawEndpoint(art: Phaser.GameObjects.Graphics, { x, y }: Point, kind: "switch" | "gate", open: boolean) {
  const color = open ? energized : dormant;
  art.fillStyle(open ? energized : shadow).lineStyle(1.5, color);
  if (kind === "switch") {
    art.fillCircle(x, y, 10).strokeCircle(x, y, 10);
  } else {
    art.fillRoundedRect(x - 9, y - 9, 18, 18, 3).strokeRoundedRect(x - 9, y - 9, 18, 18, 3);
  }
  if (open) art.lineStyle(1.7, shadow).lineBetween(x - 4, y, x - 1, y + 3).lineBetween(x - 1, y + 3, x + 4, y - 3);
}

export function isClosedRelayGate(relays: RelayState[] | undefined, cell: Cell): boolean {
  return Boolean(relays?.some(relay => !relay.open && relay.gate.row === cell.row && relay.gate.col === cell.col));
}

export function relayCable(relay: RelayState, center: (cell: Cell) => Point): Point[] {
  const source = center(relay.switch);
  const gate = center(relay.gate);
  return [
    { x: source.x + 14, y: source.y + 14 },
    { x: source.x + 14, y: source.y + 25 },
    { x: gate.x + 25, y: source.y + 25 },
    { x: gate.x + 25, y: gate.y + 14 },
    { x: gate.x + 14, y: gate.y + 14 },
  ];
}

type Crossing = { segment: number; point: Point; upper: boolean };
export type CableLayout = { wire: Point[]; crossings: Crossing[] };
export const crossingClearance = 10;

export function relayCableLayout(relays: RelayState[], center: (cell: Cell) => Point): CableLayout[] {
  return layoutRelayWires(relays.map(relay => relayCable(relay, center)));
}

export function layoutRelayWires(wires: Point[][]): CableLayout[] {
  const cables = wires.map(wire => ({ wire, crossings: [] as Crossing[] }));
  const between = (value: number, a: number, b: number) => Math.min(a, b) < value && value < Math.max(a, b);
  for (const horizontal of cables) {
    horizontal.wire.slice(1).forEach((right, segment) => {
      const left = horizontal.wire[segment];
      if (left.y !== right.y) return;
      for (const vertical of cables) {
        if (horizontal === vertical) continue;
        vertical.wire.slice(1).forEach((bottom, lowerSegment) => {
          const top = vertical.wire[lowerSegment];
          if (top.x !== bottom.x || !between(top.x, left.x, right.x) || !between(left.y, top.y, bottom.y)) return;
          const point = { x: top.x, y: left.y };
          horizontal.crossings.push({ segment, point, upper: true });
          vertical.crossings.push({ segment: lowerSegment, point, upper: false });
        });
      }
    });
  }
  return cables;
}

export function createRelayTerrain(
  scene: Phaser.Scene,
  boardRoot: Phaser.GameObjects.Container,
  relay: RelayState,
  center: (cell: Cell) => Point,
  setPhase: (phase: Phase) => void,
  layout: CableLayout,
) {
  const { x, y } = center(relay.gate);
  const { wire, crossings } = layout;
  const source = wire[0], socket = wire[wire.length - 1];
  const cable = scene.add.graphics();
  const mount = scene.add.graphics();
  const shutter = scene.add.graphics().setPosition(x, y - 19);
  const badges = scene.add.graphics().setDepth(8);
  const signal = scene.add.graphics().setDepth(9);
  boardRoot.add([cable, mount, shutter]);

  let length = 0;
  const segments = wire.slice(1).flatMap((to, index) => {
    const from = wire[index];
    const size = Math.hypot(to.x - from.x, to.y - from.y);
    if (!size) return [];
    const start = length;
    length += size;
    const gaps = crossings.filter(crossing => crossing.segment === index && !crossing.upper).map(({ point }) => {
      const distance = start + Math.hypot(point.x - from.x, point.y - from.y);
      return { from: Math.max(start, distance - crossingClearance), to: Math.min(length, distance + crossingClearance) };
    }).sort((a, b) => a.from - b.from);
    return [{ from, to, size, start, gaps }];
  });
  function pointAt(distance: number): Point {
    const segment = segments.find(part => distance <= part.start + part.size);
    if (!segment) return socket;
    const t = (distance - segment.start) / segment.size;
    return { x: segment.from.x + (segment.to.x - segment.from.x) * t, y: segment.from.y + (segment.to.y - segment.from.y) * t };
  }

  function trace(art: Phaser.GameObjects.Graphics, width: number, color: number, alpha: number) {
    art.lineStyle(width, color, alpha);
    const line = (from: number, to: number) => {
      if (from >= to) return;
      const a = pointAt(from), b = pointAt(to);
      art.lineBetween(a.x, a.y, b.x, b.y);
    };
    for (const { size, start, gaps } of segments) {
      let cursor = start;
      for (const cut of gaps) {
        line(cursor, cut.from);
        cursor = Math.max(cursor, cut.to);
      }
      line(cursor, start + size);
    }
  }

  function paint(open: boolean) {
    const color = open ? energized : dormant;
    cable.clear();
    trace(cable, open ? 5 : 4, shadow, 0.95);
    if (open) trace(cable, 5, color, 0.24);
    trace(cable, open ? 2.5 : 1.7, color, open ? 1 : 0.78);
    mount.clear().lineStyle(2, color, 0.85).lineBetween(x - 22, y - 22, x - 22, y + 22);
    mount.lineBetween(x + 22, y - 22, x + 22, y + 22);
    mount.lineStyle(3, color).lineBetween(x - 22, y - 22, x + 22, y - 22);
    badges.clear();
    drawEndpoint(badges, source, "switch", open);
    drawEndpoint(badges, socket, "gate", open);
    shutter.setVisible(!open);
  }

  shutter.fillStyle(shadow).fillRoundedRect(-20, 0, 40, 38, 4);
  shutter.fillStyle(0x46575d).fillRoundedRect(-18, 2, 36, 34, 3);
  for (const offset of [7, 15, 23, 31]) {
    shutter.lineStyle(2, dormant, 0.72).lineBetween(-16, offset, 16, offset);
  }

  paint(relay.open);
  setPhase(relay.open ? "open" : "closed");

  return {
    async open(reducedMotion: boolean, wait: (ms: number) => Promise<void>, tween: Tween, isAlive: () => boolean) {
      setPhase("pulse");
      signal.lineStyle(2, energized, 0.85).strokeCircle(source.x, source.y, 13);
      if (reducedMotion) {
        trace(signal, 2, energized, 0.76);
        await wait(105);
      } else {
        const pulse = { distance: 0 };
        await tween(pulse, { distance: length + 18, duration: 250, ease: "Linear", onUpdate: () => {
          signal.clear();
          trace(signal, 2, energized, 0.44);
          for (const offset of [0, 9, 18]) {
            const distance = pulse.distance - offset;
            if (distance < 0 || distance > length || segments.some(segment =>
              segment.gaps.some(gap => distance > gap.from - 3 && distance < gap.to + 3))) continue;
            const point = pointAt(distance);
            signal.fillStyle(energized, 0.76).fillCircle(point.x, point.y, 4 - offset / 8);
            signal.fillStyle(0xfff9ed).fillCircle(point.x, point.y, 1.5);
          }
        } });
      }
      if (!isAlive()) return;
      signal.clear().lineStyle(2, energized).strokeRoundedRect(x - 23, y - 23, 46, 46, 6);
      if (!reducedMotion) {
        for (const [dx, dy] of [[-15, -12], [13, -12], [-14, 13], [16, 10]]) {
          signal.lineBetween(socket.x + dx / 2, socket.y + dy / 2, socket.x + dx, socket.y + dy);
        }
      }
      setPhase("retracting");
      if (reducedMotion) {
        paint(true);
        await wait(85);
      } else {
        await tween(shutter, { scaleY: 0.05, duration: 170, ease: "Cubic.easeInOut" });
      }
      if (!isAlive()) return;
      signal.clear();
      paint(true);
      setPhase("open");
    },
  };
}

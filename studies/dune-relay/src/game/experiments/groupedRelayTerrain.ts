import type * as Phaser from "phaser";
import type { Cell, RelayState } from "../core";
import { crossingClearance, dormant, energized, layoutRelayWires, relayCable, shadow, type CableLayout, type Point, type Tween } from "./relayTerrain";

type Center = (cell: Cell) => Point;
const offsets = [0, -4, 4, -8, 8];
const portRows = (count: number) => count === 3 ? [-12, 0, 12] : [-8, 8];

function overlap(a: Point, b: Point, c: Point, d: Point): number {
  const horizontal = a.y === b.y && c.y === d.y;
  const vertical = a.x === b.x && c.x === d.x;
  if (!horizontal && !vertical) return 0;
  const axis = horizontal ? "x" : "y";
  const across = horizontal ? "y" : "x";
  if (Math.abs(a[across] - c[across]) > 3) return 0;
  return Math.max(0, Math.min(Math.max(a[axis], b[axis]), Math.max(c[axis], d[axis]))
    - Math.max(Math.min(a[axis], b[axis]), Math.min(c[axis], d[axis])));
}

function routeBranch(source: Point, port: Point, prior: Point[][]): Point[] {
  let best: Point[] = [];
  let bestCost = Infinity;
  for (const side of [1, -1]) {
    for (const dy of offsets) for (const dx of offsets) {
      const y = source.y + side * 25 + dy;
      const x = port.x + 4 + dx;
      if (x <= port.x) continue;
      const wire = [
        { x: source.x + 14, y: source.y + side * 14 },
        { x: source.x + 14, y },
        { x, y },
        { x, y: port.y },
        port,
      ];
      let cost = Math.abs(dy) + Math.abs(dx);
      for (let i = 1; i < wire.length; i++) {
        const a = wire[i - 1], b = wire[i];
        cost += (Math.abs(b.x - a.x) + Math.abs(b.y - a.y)) / 50;
        for (const other of prior) for (let j = 1; j < other.length; j++) {
          cost += overlap(a, b, other[j - 1], other[j]) * 4;
        }
      }
      if (cost < bestCost) {
        best = wire;
        bestCost = cost;
      }
    }
  }
  return best;
}

export function groupedRelayCableLayout(relays: RelayState[], center: Center): CableLayout[][] {
  const wires: Point[][] = [];
  const counts = relays.map(relay => {
    if (!relay.mode) {
      wires.push(relayCable(relay, center));
      return 1;
    }
    const inputs = relay.inputs ?? [relay.switch];
    const gate = center(relay.gate);
    const rows = portRows(inputs.length);
    inputs.forEach((input, index) => {
      const port = { x: gate.x + 21, y: gate.y + (rows[index] ?? 0) };
      wires.push(routeBranch(center(input), port, wires));
    });
    return inputs.length;
  });
  const all = layoutRelayWires(wires);
  let start = 0;
  return counts.map(count => {
    const group = all.slice(start, start + count);
    start += count;
    return group;
  });
}

function strokeCable(art: Phaser.GameObjects.Graphics, cable: CableLayout, width: number, color: number, alpha: number) {
  art.lineStyle(width, color, alpha);
  for (let index = 0; index < cable.wire.length - 1; index++) {
    const a = cable.wire[index], b = cable.wire[index + 1];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (!length) continue;
    const line = (from: number, to: number) => {
      if (to <= from) return;
      const dx = (b.x - a.x) / length, dy = (b.y - a.y) / length;
      art.lineBetween(a.x + dx * from, a.y + dy * from, a.x + dx * to, a.y + dy * to);
    };
    const cuts = cable.crossings.filter(crossing => crossing.segment === index && !crossing.upper)
      .map(({ point }) => Math.hypot(point.x - a.x, point.y - a.y)).sort((left, right) => left - right);
    let cursor = 0;
    for (const cut of cuts) {
      line(cursor, Math.max(0, cut - crossingClearance));
      cursor = Math.max(cursor, Math.min(length, cut + crossingClearance));
    }
    line(cursor, length);
  }
}

export function createGroupedRelayTerrain(
  scene: Phaser.Scene, board: Phaser.GameObjects.Container, initial: RelayState, center: Center,
  setPhase: (phase: string) => void, cables: CableLayout[], enabledInitially = true,
) {
  const { x, y } = center(initial.gate);
  const art = scene.add.graphics();
  const hardware = scene.add.graphics().setDepth(8);
  board.add(art);
  const inputPositions = cables.map(cable => cable.wire[0]);
  const ports = cables.map(cable => cable.wire[cable.wire.length - 1]);
  const mechanism = initial.mode;
  const positions = ports.map((_, index) => ({ travel: Number(initial.lit?.[index] ?? initial.open) }));
  const shutter = { travel: Number(initial.open) };
  let snapshot = initial;
  let enabled = enabledInitially;
  let retired = initial.open && !initial.reversible;

  function paint(changing: ReadonlySet<number> = new Set()) {
    art.clear();
    hardware.clear();
    if (retired) return;
    cables.forEach((cable, index) => {
      const lit = snapshot.lit?.[index] ?? snapshot.open;
      const color = enabled && (lit || changing.has(index)) ? energized : dormant;
      strokeCable(art, cable, lit ? 5 : 4, shadow, .95);
      strokeCable(art, cable, lit ? 2.5 : 1.7, color, lit ? 1 : .82);
      const source = inputPositions[index];
      hardware.fillStyle(shadow).fillCircle(source.x, source.y, 8);
      hardware.lineStyle(1.5, color).strokeCircle(source.x, source.y, 8);
      if (mechanism === "xor") {
        const tilt = 4 - positions[index].travel * 8;
        hardware.lineStyle(3, color).lineBetween(source.x - 5, source.y + tilt, source.x + 5, source.y - tilt);
        hardware.fillStyle(color).fillCircle(source.x, source.y, 1.5);
      } else {
        hardware.fillStyle(color).fillCircle(source.x, source.y, 4 - positions[index].travel * 1.5);
      }
    });

    const released = shutter.travel === 1;
    const height = 38 * (1 - shutter.travel);
    if (height > 0) {
      hardware.fillStyle(shadow).fillRoundedRect(x - 20, y - 19, 40, height, 3);
      hardware.fillStyle(0x46575d).fillRect(x - 17, y - 17, 34, Math.max(0, height - 4));
    }
    const holding = released && (!snapshot.reversible || snapshot.requestedOpen);
    hardware.lineStyle(2, holding ? energized : dormant).strokeRoundedRect(x - 21, y - 21, 42, 42, 4);
    if (snapshot.reversible) {
      // The return spring lives on the lintel, away from pieces in the aperture.
      const span = snapshot.pendingClose ? 16 : 24;
      const coil = snapshot.pendingClose ? 3 : 2;
      const start = x - span / 2;
      hardware.lineStyle(1.5, snapshot.pendingClose ? energized : dormant)
        .lineBetween(x - 17, y - 20, start, y - 20);
      for (let turn = 0; turn < 8; turn++) {
        const first = turn === 0 ? 0 : turn % 2 ? coil : -coil;
        const last = turn === 7 ? 0 : turn % 2 ? -coil : coil;
        hardware.lineBetween(start + turn * span / 8, y - 20 + first,
          start + (turn + 1) * span / 8, y - 20 + last);
      }
      hardware.lineBetween(start + span, y - 20, x + 17, y - 20);
    }
    ports.forEach((port, index) => {
      const color = enabled && snapshot.lit?.[index] ? energized : dormant;
      hardware.fillStyle(shadow).fillCircle(port.x, port.y, 4);
      hardware.lineStyle(1.5, color).strokeCircle(port.x, port.y, 3);
    });
    if (mechanism === "and") {
      ports.forEach((port, index) => {
        const travel = positions[index].travel;
        const boltX = x - 15 + travel * 28;
        hardware.fillStyle(shadow).fillRoundedRect(released ? x + 10 : x - 17, port.y - 4, released ? 8 : 35, 8, 2);
        hardware.fillStyle(dormant).fillRoundedRect(boltX, port.y - 2.5, Math.min(25, x + 19 - boltX), 5, 2);
        hardware.lineStyle(1.5, energized, .7).lineBetween(boltX + 2, port.y - 1, x + 17, port.y - 1);
      });
    } else if (mechanism === "or") {
      // The branches meet at one riveted junction, with one latch extending from it.
      const joinX = x + 11;
      const first = ports[0], last = ports[ports.length - 1];
      hardware.lineStyle(2, dormant).lineBetween(joinX, first.y, joinX, last.y);
      for (const port of ports) hardware.lineBetween(joinX, port.y, port.x - 3, port.y);
      hardware.fillStyle(dormant).fillCircle(joinX, y, 3);
      const reach = 23 * (1 - shutter.travel);
      hardware.lineStyle(5, released ? energized : dormant).lineBetween(joinX - reach, y, joinX, y);
    } else {
      // Each reversible rocker drives one end of the same release linkage.
      ports.forEach((port, index) => {
        const tilt = 4 - positions[index].travel * 8;
        const pivot = released ? x + 13 : x + 3;
        hardware.lineStyle(3, snapshot.lit?.[index] ? energized : dormant)
          .lineBetween(pivot - 5, port.y + tilt, pivot + 5, port.y - tilt)
          .lineBetween(pivot + 5, port.y - tilt, port.x - 3, port.y);
        hardware.fillStyle(shadow).fillCircle(pivot, port.y, 2);
      });
    }
  }

  const restingPhase = () => retired ? "retired" : !enabled ? "dormant" : snapshot.pendingClose ? "pending" : snapshot.open ? "open" : "closed";
  const applyEnabled = () => {
    art.setAlpha(enabled ? 1 : .44);
    hardware.setAlpha(enabled ? 1 : .48);
  };
  paint();
  if (!enabled) applyEnabled();
  setPhase(restingPhase());
  return {
    setEnabled(next: boolean) {
      if (retired || enabled === next) return;
      enabled = next;
      applyEnabled();
      paint();
      setPhase(restingPhase());
    },
    async update(next: RelayState, changed: number[], reducedMotion: boolean, tween: Tween, isAlive: () => boolean) {
      if (retired || !isAlive()) return;
      if (next.open && !next.reversible) {
        if (!reducedMotion) {
          setPhase("dissolving");
          const fade = { progress: 0 };
          const glow = scene.add.graphics().setDepth(9);
          await tween(fade, { progress: 1, duration: 300, ease: "Linear", onUpdate: () => {
            const alpha = 1 - fade.progress;
            art.setAlpha(alpha);
            hardware.setAlpha(alpha);
            glow.clear();
            for (const [dx, dy, size] of [[-21, -11, 2.2], [14, -18, 1.6], [-8, 16, 1.4], [20, 12, 2]]) {
              glow.fillStyle(0xffad62, alpha)
                .fillCircle(x + dx * (1 + fade.progress / 2), y + dy - fade.progress * 13, size * alpha);
            }
          } });
          if (!isAlive()) return;
          glow.destroy();
        }
        snapshot = next;
        retired = true;
        paint();
        setPhase(restingPhase());
        return;
      }
      const moved = snapshot.open !== next.open;
      const changing = new Set(changed);
      const value = (index: number) => Number(next.lit?.[index] ?? next.open);
      if (!reducedMotion && changed.length) {
        setPhase("pulse");
        paint(changing);
        await Promise.all(changed.map(index => tween(positions[index], {
          travel: value(index), duration: 190, ease: "Sine.easeInOut", onUpdate: () => paint(changing),
        })));
        if (!isAlive()) return;
      }
      changed.forEach(index => { positions[index].travel = value(index); });
      snapshot = next;
      if (moved && !reducedMotion) {
        setPhase(next.open ? "retracting" : "closing");
        await tween(shutter, { travel: Number(next.open), duration: 160, ease: "Cubic.easeInOut", onUpdate: () => paint() });
        if (!isAlive()) return;
      }
      shutter.travel = Number(next.open);
      paint();
      setPhase(restingPhase());
    },
  };
}

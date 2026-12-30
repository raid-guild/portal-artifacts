import type { Cell } from "./core";
import type { LevelDefinition } from "./levels";

export const MOUNT_MOLOCH_LEVEL_ORDER = [
  "frozenDescent", "eyeOfMountain", "buriedGarden", "lavaRising", "twinCrucibles",
  "brokenStair", "lastEmber", "greatSwitchboard", "lockdown", "molochsHeart",
] as const;

export type MountLevelId = typeof MOUNT_MOLOCH_LEVEL_ORDER[number];
export type MountBoardSpec = Omit<LevelDefinition,
  "id" | "chapter" | "destination" | "symbols" | "squareMatches" | "lesson" | "victoryEyebrow"
>;

export type MountLevel<Id extends MountLevelId> = LevelDefinition & {
  id: Id;
  chapter: "mountMoloch";
  destination: Id;
};

export function mountCell(position: number): Cell {
  const row = Math.floor(position / 10);
  const col = position % 10;
  if (!Number.isInteger(position) || row < 1 || row > 9 || col < 1 || col > 9) {
    throw new RangeError(`Invalid Mount Moloch cell: ${position}`);
  }
  return { row: row - 1, col: col - 1 };
}

export function mountLevel<Id extends MountLevelId>(id: Id, spec: MountBoardSpec): MountLevel<Id> {
  return {
    ...spec,
    ...(spec.condensation ? { strictThaw: true as const } : {}),
    id,
    chapter: "mountMoloch",
    destination: id,
    symbols: ["water", "gear", "leaf", "pennant", "key"],
    squareMatches: true,
    lesson: "practice",
    victoryEyebrow: "MOUNT MOLOCH",
  };
}

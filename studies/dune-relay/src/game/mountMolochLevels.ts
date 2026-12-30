import { MOUNT_ICE_BOARDS } from "./mountIceBoards";
import { MOUNT_CURRENT_BOARDS } from "./mountCurrentBoards";
import { MOUNT_CARGO_BOARDS } from "./mountCargoBoards";
import { MOUNT_HEART_BOARD } from "./mountHeartBoard";
import type { MountLevel, MountLevelId } from "./mountMolochBoard";

export { MOUNT_MOLOCH_LEVEL_ORDER, mountCell, mountLevel } from "./mountMolochBoard";
export type { MountBoardSpec, MountLevel, MountLevelId } from "./mountMolochBoard";

export const MOUNT_MOLOCH_15_2_LEVELS = {
  ...MOUNT_ICE_BOARDS,
  ...MOUNT_CURRENT_BOARDS,
  ...MOUNT_CARGO_BOARDS,
  ...MOUNT_HEART_BOARD,
} satisfies { [Id in MountLevelId]: MountLevel<Id> };

const curseCaps: Partial<Record<MountLevelId, number>> = {
  frozenDescent: 3,
  twinCrucibles: 4,
  lastEmber: 4,
  molochsHeart: 4,
};

export const MOUNT_MOLOCH_LEVELS = Object.fromEntries(
  Object.entries(MOUNT_MOLOCH_15_2_LEVELS).map(([id, level]) => {
    const profile = level.molochMark;
    if (!profile) throw new Error(`Missing Mark profile for ${id}`);
    return [id, {
      ...level,
      molochMark: { ...profile, freezeOnPower: true, maxSpawned: curseCaps[level.id] ?? profile.maxSpawned },
    }];
  }),
) as { [Id in MountLevelId]: MountLevel<Id> };

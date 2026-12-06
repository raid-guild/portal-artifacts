import { LEVEL_ORDER, LEVELS } from "./levels";
import type { Region, Save } from "./save";

export type KingdomPreview = { id: string; title: string; subtitle: string; predecessor: Region; anchor: { x: number; y: number }; label: { x: number; y: number } };

export const KINGDOM_PREVIEWS: KingdomPreview[] = [
  { id: "balloon", title: "BALLOON LANDING ZONE", subtitle: "Twin towers · Coming soon", predecessor: "collection", anchor: { x: 555, y: 280 }, label: { x: 520, y: 45 } },
  { id: "raida", title: "QUEEN RAIDA'S DOMAIN", subtitle: "Cloud castles · Coming soon", predecessor: "balloon", anchor: { x: 398, y: 91 }, label: { x: 300, y: 35 } },
  { id: "skyPoint", title: "SKY POINT CASTLE", subtitle: "More levels coming soon", predecessor: "raida", anchor: { x: 695, y: 112 }, label: { x: 735, y: 58 } },
];

// Adding authored levels for a chapter publishes it. A teaser is never a playable destination.
export const RELEASED_CHAPTERS = new Set<string>(LEVEL_ORDER.map(id => LEVELS[id].chapter ?? "oasis"));

export function pendingKingdomPreview(save: Pick<Save, "completed">, released = RELEASED_CHAPTERS): KingdomPreview | null {
  for (const preview of KINGDOM_PREVIEWS) {
    if (released.has(preview.id)) continue;
    const predecessorLevels = LEVEL_ORDER.filter(id => (LEVELS[id].chapter ?? "oasis") === preview.predecessor);
    if (predecessorLevels.length && predecessorLevels.every(id => save.completed.includes(id))) return preview;
  }
  return null;
}

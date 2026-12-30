import type { CompanionLine } from "./companionDialogue";

export const MOUNT_MOLOCH_STORY = {
  intro: "Climb from the Lava Pool with the Warden to find the source of the kingdom’s missing water.",
  guide: "The Lava Pool warms the lower shafts, but ice has sealed the upper channels. Queen Raida will signal when the towns are ready, and the Restorer will hold the spillways open. Come with me. We’ll work our way up to the Heart.",
  handoff: "The passage through the Lava Pool is open. I can take you across the foothills. The old channels climb from there to Mount Moloch’s summit.",
  finaleAction: "See the water return",
  finaleTitle: "The water returns",
  finale: "The Heart is turning again. The water is on its way down.",
  finaleCaption: "The horned fortress falls and the Heart releases its water. The spillways carry it past the mountain and through the farms, towns, and Oasis.",
  onward: "View the restored kingdom",
  closingVoices: [
    { name: "Queen Raida", text: "The signal has reached every station. The towns are opening their cisterns." },
    { name: "The Restorer", text: "The spillways are holding. We can send the water and the recovered seed pods back down to the farms." },
  ],
} as const;

export const MOUNT_MOLOCH_WARDEN_LINES: readonly CompanionLine[] = [
  { id: "moloch-warden-shafts", kind: "observation", text: "The lower shafts still draw heat from the Lava Pool. Up here, the water has frozen around the old locks." },
  { id: "moloch-warden-rafts", kind: "observation", text: "The seed pods have kept through the freeze. Keep their route clear and we can send them down when the water returns." },
  { id: "moloch-warden-signal", kind: "observation", text: "Raida is keeping the stations in contact. The Restorer will open the downstream spillways as soon as we reach the Heart." },
];

export const MOUNT_MOLOCH_RESTORED_LINE: CompanionLine = {
  id: "moloch-warden-water-returned",
  kind: "observation",
  text: "I can see the signals from here, all the way to the Oasis. We’ll keep the summit channels open.",
};

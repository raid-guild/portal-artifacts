import { LOGIC_TUTORIALS } from "./logicLesson";
import type { LevelId } from "./levels";
import type { CompanionId } from "./save";
import { CIRCUIT_LESSON } from "./circuitLesson";
import { SCARAB_PREVIEW_TUTORIAL } from "./experiments/scarabTutorial";

export const TUTORIALS = [
  { id: "jet", level: "pumpHouse", title: "Pressure Jet", speaker: "keeper", summary: "Match four in a line. Double tap the Jet to fire across its arrow.", stages: ["Swap to line up four water canteens.", "Four in a row make a horizontal Jet at the swap.", "Double tap the Jet to fire it.", "The beam clears its whole row."] },
  { id: "flywheel", level: "primePump", title: "Flywheel", speaker: "keeper", summary: "Match an L or T. Fire the gear to clear a 3×3 patch.", stages: ["Swap to complete an L of five canteens.", "The L makes a Flywheel at the swap.", "Double tap the Flywheel to spin it.", "Its 3×3 patch clears."] },
  { id: "prism", level: "prismTower", title: "Prism", speaker: "keeper", summary: "Match five, then swap the Prism with a symbol to clear that symbol everywhere.", stages: ["Swap to line up five reeds.", "A Prism appears at the swap.", "Swap it with a water canteen.", "Rainbow beams clear water, leaving other symbols."] },
  { id: "combo", level: "oasisRelay", title: "Jet + Jet", speaker: "keeper", summary: "Combine two Jets to fire both a row and a column.", stages: ["Two horizontal Jets sit side by side.", "Swap the Jets together.", "Both directions fire, even from two horizontal Jets.", "The cross clears its row and column."] },
  { id: "salt", level: "saltSealedIntake", title: "Salt Crust", speaker: "wayfinder", summary: "Match beside salt to crack it. Jets and Flywheels need a direct hit; Prism clears can crack adjacent salt.", stages: ["Salt blocks this square.", "Match next to the crust.", "The adjacent match cracks it.", "Jets and Flywheels must hit salt directly. Prism-cleared tiles can crack neighboring salt."] },
  { id: "layeredSalt", level: "saltboundHinges", title: "Layered Salt", speaker: "gatewright", summary: "Strong crust takes two hits. Only the final break counts toward the goal.", stages: ["This crust has two layers.", "A neighboring match removes one layer.", "The cracked crust needs one more hit.", "Match beside it again.", "The second hit breaks it and counts toward the goal."] },
  { id: "crate", level: "marketArrival", title: "Delivery Crates", speaker: "towncrier", summary: "Clear beneath a crate. It falls, then delivers at any bottom edge of the board.", stages: ["Cargo begins above the market.", "Match beneath the crate to open a gap.", "The crate falls through the gap.", "At a bottom edge it disappears and counts as a delivery."] },
  { id: "current", level: "riverBend", title: "River Current", speaker: "skiff", summary: "Swap normally in the water. After an accepted turn, the marked current carries tiles one step along its arrows.", stages: ["Swap and match tiles in the water as usual.", "The clear, fall, and refill settle first.", "The current carries its tiles one space along the arrows.", "If the shift makes a match, those tiles clear too."] },
  { id: "wrapCurrent", level: "broadwaterTurn", title: "Bank to Bank", speaker: "skiff", summary: "Matching edge arrows connect a river across the board edge. A tile leaving one bank returns at the other.", stages: ["Follow the arrows toward the board edge.", "Your match clears and the board settles first.", "Tiles move right; the last tile slips out of the marked outlet.", "It returns through the arrow on the opposite bank."] },
  { id: "frozenCurrent", level: "clearingTheBend", title: "Frozen Channel", speaker: "skiff", summary: "Salt stops only its own route. Other currents still flow. Break the last block on that route to free it this turn.", stages: ["Salt holds the left channel still; the right one flows.", "Match beside the salt while the other route keeps moving.", "The last salt block breaks, freeing the left route.", "Both routes now move one step after the clear."] },
  { id: "condensation", level: "firstDew", title: "Wet Collectors", speaker: "artificer", summary: "Match through wet mesh to coat more collectors. Powers carry water off wet nets, and Jets pick it up as they cross wet nets.", stages: ["Silver film marks a wet collector. Dotted edges show dry collectors.", "Swap to make a match through the wet collector.", "Every marked collector in that match takes the water; the wet ground stays in place.", "Swap a power off a wet net to carry water into its effect. A Jet also wets squares past any wet net it crosses.", "Fill every marked collector to bring the reservoirs online."] },
  { id: "signalDrift", level: "signalDrift", title: "Signal Drift", speaker: "artificer", summary: "The marked symbols change after every third move. Clear a marked symbol to settle that signal.", stages: ["These reeds carry a faint doubled outline and a small countdown.", "Make a move. Their countdown drops by one.", "At zero, marked reeds flicker into water and the countdown restarts.", "You can swap and match either form. Clear a marked symbol to settle its signal."] },
  { id: "sharedSignal", level: "sharedSignal", title: "Shared Signal", speaker: "raida", summary: "Every reed follows one shared three-move rhythm. Water that began as water remains water.", stages: ["The same countdown appears on every reed in the shared signal.", "After three moves, those reeds show as water, including new reeds falling in.", "Three more moves restore their reed form.", "Match the symbol you see. Water that began as water does not change."] },
  { id: "seedpod", level: "seedStore", title: "Seedpod", speaker: "fieldkeeper", summary: "Seedpods cannot be swapped. Match beside one to crack it; it falls with the board and opens on a second hit.", stages: ["This pod cannot be swapped.", "Match below and beside it to crack the shell.", "The cracked pod falls into the gap.", "Match beside it again.", "The second hit opens the pod."] },
  { ...SCARAB_PREVIEW_TUTORIAL, level: "wingedSignal" },
  { ...CIRCUIT_LESSON, level: "silentHoist" },
  ...LOGIC_TUTORIALS,
  {
    id: "markOfMoloch", level: "frozenDescent", title: "Mark of Moloch", speaker: "warden",
    summary: "Match Marks like any other symbol. A power hit turns a Mark into cursed ice and can cost collected points.",
    stages: [
      "These horned skulls are the Mark of Moloch. Swap one into line to match it.",
      "Even four Marks in a row are safe. The match makes a Jet.",
      "Check a power’s path before firing. A power hit leaves cursed ice, even in a chain explosion.",
      "There’s no ordinary symbol quota on this board, so there are no points to lose. Match beside cursed ice or hit it once to break it.",
    ],
  },
  {
    id: "markDeduction", level: "eyeOfMountain", title: "Keep Your Points", speaker: "warden",
    summary: "An activated power that hits a Mark can take back collected symbol points. Each hit Mark leaves cursed ice. A single action can cost at most two points.",
    stages: [
      "This example already has collected water points. Two Marks sit in the Jet’s path.",
      "Check the highlighted targets before firing. The Jet will hit both Marks.",
      "Both Marks become cursed ice. Two previously collected water points are lost.",
      "Those two points now count toward water still needed. Match more water to earn them back.",
    ],
  },
  {
    id: "markCurse", level: "frozenDescent", title: "Cursed Ice", speaker: "warden",
    summary: "Power-cleared Marks now leave one-hit ice. Ordinary matches still clear Marks safely.",
    stages: [
      "Two Marks sit in the Jet’s path. Match the Marks directly to remove them safely.",
      "Fire the Jet. Every Mark it hits turns into cursed ice, even when there are no points to lose.",
      "Break each block with a neighboring match or another power. Cursed ice does not count toward the ice goal.",
    ],
  },
] as const satisfies readonly { id: string; level: LevelId; title: string; speaker: CompanionId | "skiff" | "raida" | "restorer" | "warden"; summary: string; stages: readonly string[] }[];
export type TutorialId = (typeof TUTORIALS)[number]["id"];
export type Tutorial = (typeof TUTORIALS)[number];
export const TUTORIAL_BY_LEVEL = Object.fromEntries(TUTORIALS.filter(t => t.id !== "markCurse").map(t => [t.level,t])) as Partial<Record<LevelId,Tutorial>>;
export function tutorialAvailable(t: Tutorial, completed: readonly LevelId[], accessible: LevelId | null, farmlandUnlocked: boolean, sandbox = false, seen: ReadonlySet<TutorialId> = new Set()): boolean {
  if (sandbox) return true;
  if (t.level === "seedStore" && !farmlandUnlocked) return false;
  if (t.level === "marketArrival" && accessible !== "marketArrival" && !completed.includes("marketArrival") && !seen.has(t.id)) return false;
  return completed.includes(t.level) || accessible === t.level || seen.has(t.id);
}

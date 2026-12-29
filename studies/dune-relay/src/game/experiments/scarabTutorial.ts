export const SCARAB_PREVIEW_TUTORIAL = {
  id: "scarab",
  title: "Sky Scarab",
  speaker: "raida",
  summary: "A 2 × 2 match makes a Scarab. Activate it to hit two distant tiles.",
  stages: [
    "Swap the water canteen into the highlighted square.",
    "Four identical symbols fill a 2 × 2 square.",
    "A Scarab stays where the canteen landed. The other three clear.",
    "Double-tap the Scarab, or swap it with a neighboring tile.",
    "The Scarab strikes two different targets. These are examples. Targets vary during play.",
  ],
} as const;

export type ScarabLessonCell = "W" | "L" | "G" | "B" | ".";
type ScarabLessonFrame = {
  board: ScarabLessonCell[][];
  hot: number[];
  beam: null;
  arrow?: [number, number];
  tap?: number;
  strikes?: readonly number[];
};

export const SCARAB_DEMO_SEED = 30;
const square = [6, 7, 11, 12];
const source = 13;
const landing = 12;
const targets = [0, 24] as const;

export function scarabLessonFrame(step: number): ScarabLessonFrame {
  const board: ScarabLessonCell[][] = [
    ["W", "L", "G", "L", "G"],
    ["L", "W", "W", "L", "L"],
    ["G", "W", "G", "W", "G"],
    ["L", "G", "L", "G", "L"],
    ["G", "L", "G", "L", "G"],
  ];
  const place = (index: number, tile: ScarabLessonCell) => { board[Math.floor(index / 5)][index % 5] = tile; };
  if (step === 0) return { board, hot: [...square, source], beam: null, arrow: [source, landing] };
  place(landing, "W");
  place(source, "G");
  if (step === 1) return { board, hot: square, beam: null };
  for (const index of square) place(index, index === landing ? "B" : ".");
  if (step === 2) return { board, hot: [landing], beam: null };
  if (step === 3) return { board, hot: [landing], beam: null, tap: landing };
  // Seed 30 hits these exact cells in the engine on the same pre-fall board.
  return { board, hot: [...targets], beam: null, strikes: targets };
}

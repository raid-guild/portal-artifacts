export const CIRCUIT_LESSON = {
  id: "circuit",
  title: "Switches and Gates",
  speaker: "restorer",
  summary: "Match over a round switch or hit it directly with a power. Its gate opens for the rest of the level.",
  stages: [
    "The brass cable runs from the round switch to the square gate.",
    "Swap to make a match through the switch.",
    "The switch lights up and the linked gate opens immediately.",
    "With the way clear, the crate drops through the gate and delivers at the bottom edge.",
  ],
} as const;

export type CircuitLessonCell = "W" | "L" | "G" | "C" | ".";
export const CIRCUIT_DEMO = {
  switchIndex: 6,
  gateIndex: 24,
  crateIndex: 19,
  swap: [1, 6],
  match: [5, 6, 7],
} as const;

export function circuitLessonFrame(step: number): {
  board: CircuitLessonCell[][];
  hot: number[];
  beam: null;
  arrow?: [number, number];
  open: boolean;
  activating: boolean;
  delivering: boolean;
} {
  const board: CircuitLessonCell[][] = [
    ["G", "W", "L", "L", "W"],
    ["W", "G", "W", "L", "G"],
    ["G", "L", "G", "W", "L"],
    ["L", "G", "L", "G", "C"],
    ["G", "L", "W", "L", "."],
  ];
  const { switchIndex, gateIndex, swap, match } = CIRCUIT_DEMO;
  if (step === 0) return { board, hot: [switchIndex, gateIndex], beam: null, open: false, activating: false, delivering: false };
  if (step === 1) return { board, hot: [swap[0], ...match], beam: null, arrow: [...swap], open: false, activating: false, delivering: false };

  board[0][1] = "G";
  board[1].splice(0, 3, ".", ".", ".");
  const delivering = step >= 3;
  if (delivering) {
    board[1].splice(0, 3, ...board[0].slice(0, 3));
    board[0].splice(0, 3, ".", ".", ".");
    board[3][4] = ".";
  }
  return { board, hot: [], beam: null, open: true, activating: !delivering, delivering };
}

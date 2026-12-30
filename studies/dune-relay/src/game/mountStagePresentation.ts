import type { Board, Cell, MountStageState, RelayState, TurnStep } from "./core";

export function mountStageHeading(stage: MountStageState, relays?: RelayState[]): string {
  if(stage.kind === "lockdown") return stage.activeBank === stage.bankOrder.length
    ? "BANKS CLEARED"
    : `BANK ${stage.activeBank + 1} OF ${stage.bankOrder.length}`;
  if(stage.phase === "shell") return "HEART · ICE SHELL";
  if(stage.phase === "restore") return "HEART · RESTORE";
  const open = stage.shutterIndexes.filter(index => relays?.[index]?.open).length;
  return `HEART · ${open} / ${stage.shutterIndexes.length} OPEN`;
}

export function mountStageInstruction(stage: MountStageState): string {
  if(stage.kind === "lockdown") return stage.activeBank === stage.bankOrder.length
    ? "Banks cleared. Keep the last gate open to deliver the cargo."
    : "Open the live bank. Dim switches unlock in order.";
  if(stage.phase === "shell") return "Break the ice shell. The shutters are dormant until the shell is gone.";
  if(stage.phase === "circuits") return "Open every shutter to expose the sealed heart.";
  return "Spread water from the inlets through the exposed heart.";
}

export function directMarkWarnings(board: Board, origin: Cell, steps: readonly TurnStep[]): Cell[] {
  // The selected power's first clear is predictable. Do not preview rerolls or chained shots.
  const clear = steps.find(step => step.kind === "clear");
  if (!clear) return [];
  const atOrigin = (cell: Cell) => cell.row === origin.row && cell.col === origin.col;
  const jets = clear.jets.filter(jet => atOrigin(jet.cell));
  const targets = new Set(clear.effects?.filter(effect => atOrigin(effect.cell)).flatMap(effect =>
    effect.targets.map(cell => `${cell.row},${cell.col}`)));
  return clear.cells.filter(({ row, col }) => board[row][col]?.kind === "mark" &&
    (targets.has(`${row},${col}`) || jets.some(jet => jet.direction === "row" ? row === origin.row : col === origin.col)));
}

export function markLossSummary(steps: readonly TurnStep[]): string | undefined {
  const totals = { water: 0, leaf: 0, key: 0, pennant: 0 };
  const labels = { water: "water", leaf: "reed", key: "key", pennant: "pennant" };
  const goals = ["water", "leaf", "key", "pennant"] as const;
  let frozen = 0;
  for (const { markLosses, curseIceCreated } of steps) {
    frozen += curseIceCreated?.length ?? 0;
    if (!markLosses) continue;
    for (const goal of goals) totals[goal] += markLosses[goal] ?? 0;
  }
  const losses = goals.filter(goal => totals[goal] > 0).map(goal =>
    `−${totals[goal]} ${labels[goal]}${goal !== "water" && totals[goal] > 1 ? "s" : ""}`);
  const effects = [...losses, ...(frozen ? [`${frozen} cursed ice`] : [])];
  return effects.length ? `Mark of Moloch: ${effects.join(", ")}` : undefined;
}

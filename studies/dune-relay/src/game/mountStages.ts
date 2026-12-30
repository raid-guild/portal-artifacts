import type { BoardMask, Cell, CrustGrid, RelayState } from "./core";

export type MountStageDefinition =
  | { kind: "lockdown"; bankOrder: number[] }
  | { kind: "heart"; chamber: Cell[]; shell: Cell[]; shutterIndexes: number[] };

export type MountStageState =
  | (Extract<MountStageDefinition, { kind: "lockdown" }> & { activeBank: number })
  | (Extract<MountStageDefinition, { kind: "heart" }> & { phase: "shell" | "circuits" | "restore" });

const coordinate = ({ row, col }: Cell) => `${row},${col}`;

export function mountStageFromDefinition(
  definition: MountStageDefinition | undefined, mask: BoardMask, crust: CrustGrid, relays?: RelayState[],
): MountStageState | undefined {
  if (!definition) return undefined;
  const indexes = definition.kind === "lockdown" ? definition.bankOrder : definition.shutterIndexes;
  if (!indexes.length || new Set(indexes).size !== indexes.length || indexes.some(index => !Number.isInteger(index) || !relays?.[index])) {
    throw new Error("Mount stage needs distinct valid relay indexes");
  }
  if (definition.kind === "lockdown") {
    if (indexes.slice(0, -1).some(index => relays![index].reversible) ||
        (relays![indexes.at(-1)!].reversible && relays![indexes.at(-1)!].mode !== "xor")) {
      throw new Error("Only the final Lockdown XOR bank can be reversible");
    }
    return { kind: "lockdown", bankOrder: [...indexes], activeBank: 0 };
  }
  const { chamber, shell, shutterIndexes } = definition;
  const cells = [...chamber, ...shell];
  if (!chamber.length || !shell.length || new Set(cells.map(coordinate)).size !== cells.length ||
      cells.some(({row, col}) => !Number.isInteger(row) || !Number.isInteger(col) || !mask[row]?.[col]) ||
      chamber.some(({row, col}) => crust[row][col] !== 0) || shell.some(({row, col}) => crust[row][col] === 0)) {
    throw new Error("Invalid Heart chamber or shell");
  }
  const sealed = new Set(chamber.map(coordinate));
  if (relays?.some(relay => [relay.gate, ...(relay.inputs ?? [relay.switch])].some(cell => sealed.has(coordinate(cell))))) {
    throw new Error("Heart relays must sit outside the sealed chamber");
  }
  return { kind: "heart", phase: "shell", chamber: chamber.map(cell => ({ ...cell })),
    shell: shell.map(cell => ({ ...cell })), shutterIndexes: [...shutterIndexes] };
}

export function mountChamberMask(mask: BoardMask, stage?: MountStageState, authored = false): BoardMask {
  if (stage?.kind !== "heart" || stage.phase === "restore") return mask;
  const effective = mask.map(row => [...row]);
  for (const {row, col} of stage.chamber) effective[row][col] = authored;
  return effective;
}

export function mountRelayEnabled(stage: MountStageState | undefined, index: number): boolean {
  if (stage?.kind === "heart") return stage.phase !== "shell";
  if (stage?.kind !== "lockdown") return true;
  return stage.bankOrder.indexOf(index) <= stage.activeBank;
}

export function mountCondensationEnabled(stage?: MountStageState): boolean {
  return stage?.kind !== "heart" || stage.phase === "restore";
}

export function advanceMountStage(stage: MountStageState | undefined, crust: CrustGrid, relays?: RelayState[]): MountStageState | undefined {
  if (stage?.kind === "lockdown" && relays?.[stage.bankOrder[stage.activeBank]]?.open) {
    return { ...stage, activeBank: stage.activeBank + 1 };
  }
  if (stage?.kind === "heart") {
    if (stage.phase === "shell" && stage.shell.every(({row, col}) => crust[row][col] === 0)) {
      return { ...stage, phase: "circuits" };
    }
    if (stage.phase === "circuits" && stage.shutterIndexes.every(index => relays?.[index]?.open)) {
      return { ...stage, phase: "restore" };
    }
  }
  return undefined;
}

export function mountStageComplete(stage?: MountStageState): boolean {
  return !stage || (stage.kind === "heart" ? stage.phase === "restore" : stage.activeBank === stage.bankOrder.length);
}

"use client";

// Copy this test fixture to src/app/reversible-relay-check/page.tsx in a disposable
// checkout. It uses the live Phaser canvas and engine without campaign or saves.
import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { createPuzzle, resolveAction, type Cell } from "@/game/core";
import { LEVELS } from "@/game/levels";

const GameCanvas = dynamic(() => import("@/game/GameCanvas"), { ssr: false });
const cell = (n: number): Cell => ({ row: Math.floor(n / 10) - 1, col: n % 10 - 1 });
const gate = cell(65);
const tile = (puzzle: ReturnType<typeof createPuzzle>, point: Cell) => puzzle.board[point.row][point.col];
const makeLevel = (scenario: string) => ({
  ...LEVELS.silentHoist,
  seed: scenario === "symbol" ? 14501 : 14605,
  moves: 15,
  opening: undefined,
  boardLayout: Array(9).fill("#########"),
  keeperTarget: Number.MAX_SAFE_INTEGER,
  crates: [cell(52)],
  relays: undefined,
  ...(scenario === "delivery" ? { goals: { crate: 1, water: 100, leaf: 0 } } : {}),
  relayGroups: [
    { mode: "or" as const, inputs: [cell(34), cell(36)], gate: scenario === "delivery" ? cell(95) : gate, reversible: true as const },
    ...(scenario === "symbol" ? [{ mode: "and" as const, inputs: [cell(12), cell(19)], gate: cell(87) }] : []),
  ],
});

function Fixture() {
  const [scenario] = useState(() => new URLSearchParams(location.search).get("scenario") ?? "symbol");
  const [fixture] = useState(() => {
    const level = makeLevel(scenario);
    let puzzle = createPuzzle(level);
    if (scenario === "cargo" || scenario === "delivery") {
      puzzle = resolveAction(puzzle, { kind: "tileBomb", target: cell(34) }).state;
      const cargo = puzzle.board.flat().findIndex(tile => tile?.kind === "crate");
      const row = Math.floor(cargo / 9), col = cargo % 9;
      const target = level.relayGroups[0].gate;
      [puzzle.board[row][col], puzzle.board[target.row][target.col]] =
        [puzzle.board[target.row][target.col], puzzle.board[row][col]];
    }
    return { level, puzzle };
  });
  const [snapshot, setSnapshot] = useState(fixture.puzzle);
  const [tool, setTool] = useState(true);
  const [failure, setFailure] = useState("");
  const [closeStep, setCloseStep] = useState("");
  const skipReveal = useRef<(() => void) | null>(null);
  const current = tile(snapshot, fixture.level.relayGroups[0].gate);
  return <main className="viewport">
    <div className="frame" data-mode="puzzle">
      <GameCanvas mode="puzzle" region="gatesOfMoloch" activeCompanion={null} boardCompanion={null}
        mapPosition={null} repaired={false} caravanComplete={false} gatehouseComplete={false} gateOpening={false}
        nextLevel={null} replayDestinations={[]} replayMode={false} keeperMet={false} companionIntroduced={false}
        level={fixture.level} puzzle={fixture.puzzle} startingBoosters={[]} audio={null}
        reducedMotion={matchMedia("(prefers-reduced-motion: reduce)").matches} transitioning={false}
        interactionBlocked={false} toolMode={tool ? "tileBomb" : null} authorizeTool={async () => true}
        onReady={() => true} onFailure={setFailure} onEvent={event => {
          if (event.type === "turn") setSnapshot(event.puzzle);
          if (event.type === "resolvedTurn") setCloseStep(event.turn.steps.find(step => step.relaysClosed?.includes(0))?.kind ?? "");
        }} skipReveal={skipReveal} />
      <button style={{ position: "absolute", right: 6, top: 6 }} onClick={() => setTool(false)}>Use power</button>
      <output hidden data-testid="fixture-state" data-failure={failure} data-close-step={closeStep} data-occupant={current?.id ?? ""}
        data-kind={current?.kind ?? ""} data-special={current?.jet ?? current?.power ?? ""}
        data-cargo-below={tile(snapshot, cell(75))?.kind ?? ""} />
    </div>
  </main>;
}
export default dynamic(async () => Fixture, { ssr: false });

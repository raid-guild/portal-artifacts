import { createMarkState, loseMarkPoint, markRoll, type MarkLosses, type MolochMarkState } from "./molochMark";
export type { MarkGoal, MarkLosses, MolochMarkProfile, MolochMarkState } from "./molochMark";

export type SymbolKind = "water" | "gear" | "leaf" | "pennant" | "key" | "mark";
export type Direction = "row" | "column";
type LegacyPower = "flywheel" | "prism";
export type Power = LegacyPower | "scarab";
type PowerCounts = Record<"jet" | LegacyPower, number> & Partial<Record<"scarab", number>>;
export type Tile = { id: number; kind: SymbolKind | "seedpod" | "crate"; jet?: Direction; power?: Power; hp?: number; glitchAlternate?: SymbolKind; glitchCountdown?: number; cycleBaseKind?: SymbolKind };
export type SymbolCycle = { source: SymbolKind; alternate: SymbolKind; period: number; remaining: number; alternateActive: boolean };
export type Board = (Tile | null)[][];
export type BoardMask = boolean[][];
export type CrustGrid = number[][];
export function boardMask(shape?: "clippedCorners" | "twinChambers" | "steppedBasin"): BoardMask {
  return Array.from({ length: BOARD_SIZE }, (_, row) => Array.from({ length: BOARD_SIZE }, (_, col) => {
    if (shape === "clippedCorners") return !((row === 0 || row === BOARD_SIZE - 1) && (col === 0 || col === BOARD_SIZE - 1));
    if (shape === "twinChambers") return col <= 2 || col >= 6 || (row >= 3 && row <= 5);
    if (shape === "steppedBasin") {
      const width = row < 2 ? 5 : row < 4 ? 7 : 9;
      return col >= (BOARD_SIZE - width) / 2 && col < (BOARD_SIZE + width) / 2;
    }
    return true;
  }));
}
export function playable(mask: BoardMask, cell: Cell): boolean { return inside(cell) && mask[cell.row][cell.col]; }
export type Cell = { row: number; col: number };
export type RelayLink = { switch: Cell; gate: Cell };
export type RelayMode = "and" | "or" | "xor";
export type RelayGroup = { mode: RelayMode; inputs: Cell[]; gate: Cell; reversible?: true };
export type RelayState = RelayLink & { open: boolean; mode?: RelayMode; inputs?: Cell[]; lit?: boolean[]; reversible?: true; requestedOpen?: boolean; pendingClose?: boolean };
export type RelayChange = { index: number; changedInputs: number[] };
export type PuzzleAction = { kind: "swap" | "freeSwap"; from: Cell; to: Cell } | { kind: "tileBomb"; target: Cell };
export type CurrentEdge = "left" | "right" | "top" | "bottom";
export type CurrentRoute = { id: string; cells: Cell[]; closure: "loop" } | { id: string; cells: Cell[]; closure: "edgeWrap"; entry: CurrentEdge; exit: CurrentEdge };
export type CurrentMotion = { routeId: string; tileId: number; from: Cell; to: Cell; wrap?: { entry: CurrentEdge; exit: CurrentEdge } };
export type Goals = { water: number; leaf: number; pennant?: number; key?: number; crust?: number; seedpod?: number; crate?: number; condensation?: number; glitch?: number };
export type GoalKind = keyof Goals;
import type { LevelDefinition, PlayableLevelDefinition } from "./levels";
import { advanceMountStage, mountChamberMask, mountCondensationEnabled, mountRelayEnabled, mountStageComplete, mountStageFromDefinition,
  type MountStageDefinition, type MountStageState } from "./mountStages";
export type { MountStageDefinition, MountStageState } from "./mountStages";
export type Puzzle = {
  molochMark?: MolochMarkState;
  curseIce?: BoardMask;
  strictThaw?: true;
  board: Board;
  // Effective authored cells, excluding a sealed Heart chamber. Gates are resolved separately.
  mask: BoardMask;
  mountStage?: MountStageState;
  crust: CrustGrid;
  moves: number;
  goals: Goals;
  keeperCharge: number;
  symbols: SymbolKind[];
  chargeSymbol: SymbolKind;
  grantedPower: "jets" | "flywheels" | "prism";
  grantCount: number;
  grantedJetDirection?: Direction;
  keeperTarget: number;
  keeperFired: boolean;
  seed: number;
  nextId: number;
  status: "playing" | "won" | "lost";
  unlocked: LegacyPower[];
  squareMatches?: true;
  pairedScarabs?: true;
  relays?: RelayState[];
  opening?: [Cell, Cell];
  current?: Cell[];
  currents?: CurrentRoute[];
  condensation?: { collectors: BoardMask; wet: BoardMask };
  symbolCycle?: SymbolCycle;
};
export type Turn = {
  state: Puzzle;
  valid: boolean;
  cleared: Cell[];
  jetsCreated: Cell[];
  powersCreated: { cell: Cell; power: "jet" | Power }[];
  keeperJets: Cell[];
  shuffled: boolean;
  steps: TurnStep[];
  stats: TurnStats;
};
export type TurnStats = {
  marksSpawned?: number;
  marksMatched?: number;
  marksPowerCleared?: number;
  markLosses?: MarkLosses;
  markPointsLost?: number; symbolsCleared: Partial<Record<SymbolKind, number>>; powersCreated: PowerCounts; powersActivated: PowerCounts; combinations: Record<string, number>; companionGrants: number; saltHits: number; saltBlocksBroken: number; seedpodHits: number; seedpodsOpened: number; cratesDelivered: number; reshuffles: number; tilesCleared: number };
function emptyTurnStats(): TurnStats { return { symbolsCleared: {}, powersCreated: { jet: 0, flywheel: 0, prism: 0 }, powersActivated: { jet: 0, flywheel: 0, prism: 0 }, combinations: {}, companionGrants: 0, saltHits: 0, saltBlocksBroken: 0, seedpodHits: 0, seedpodsOpened: 0, cratesDelivered: 0, reshuffles: 0, tilesCleared: 0 }; }
export type TurnStep = {
  markLosses?: MarkLosses;
  markPointsLost?: number;
  kind: "swap" | "bomb" | "convert" | "clear" | "fall" | "deliver" | "refill" | "keeper" | "shuffle" | "current" | "glitch" | "symbolCycle" | "stageChange";
  mountStage?: MountStageState;
  mountStageChange?: { from: MountStageState; to: MountStageState };
  mask?: BoardMask;
  board: Board;
  crust: CrustGrid;
  wet?: BoardMask;
  relays?: RelayState[];
  relaysOpened?: number[];
  relaysClosed?: number[];
  relayChanges?: RelayChange[];
  spread?: Cell[];
  cells: Cell[];
  currentMotions?: CurrentMotion[];
  currentRouteIds?: string[];
  glitchTransformed?: Cell[];
  symbolCycle?: SymbolCycle;
  transformedCells?: Cell[];
  collections?: { cell: Cell; kind: GoalKind }[];
  deliveries?: { cell: Cell; id: number }[];
  crustHits?: Cell[];
  curseIce?: BoardMask;
  curseIceCreated?: Cell[];
  podHits?: Cell[];
  podEvents?: { after: number; hits: { cell: Cell; hp: number; id: number }[] }[];
  crustEvents?: { after: number; hits: { cell: Cell; hp: number }[] }[];
  jets: { cell: Cell; direction: Direction }[];
  effects?: { cell: Cell; power: Power; targets: Cell[]; selected?: SymbolKind; converted?: boolean; convertedTo?: "jet" | "flywheel" | "scarab"; carried?: Direction | "flywheel"; paired?: { cell: Cell; target?: Cell } }[];
  sequence?: { kind: "jet" | "effect"; index: number }[];
  goals: Goals;
  keeperCharge: number;
};

const kinds: SymbolKind[] = ["water", "gear", "leaf"];
export const BOARD_SIZE = 9;
export const START_MOVES = 24;
export const TARGETS: Goals = { water: 18, leaf: 18 };
export const KEEPER_TARGET = 9;

function random(seed: number): [number, number] {
  const next = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return [next, next / 4294967296];
}

function key(cell: Cell): string { return `${cell.row},${cell.col}`; }
function sameCell(a: Cell, b: Cell): boolean { return a.row === b.row && a.col === b.col; }
function copyRelay(relay: RelayState): RelayState {
  return {
    switch: { ...relay.switch }, gate: { ...relay.gate }, open: relay.open,
    ...(relay.reversible ? { reversible: true, requestedOpen: relay.requestedOpen, pendingClose: relay.pendingClose } : {}),
    ...(relay.mode ? { mode: relay.mode, inputs: relay.inputs!.map(input => ({ ...input })), lit: [...relay.lit!] } : {}),
  };
}

function heldGateCells(relays?: RelayState[]): ReadonlySet<string> | undefined {
  const held = relays?.filter(relay => relay.pendingClose);
  return held?.length ? new Set(held.map(relay => key(relay.gate))) : undefined;
}

// Only physical changes affect occupancy. A false signal keeps an occupied gate
// passable until that occupant clears or falls, and a true signal cancels the hold.
function syncReversibleRelays(board: Board, relays?: RelayState[], curseIce?: BoardMask): { opened: number[]; closed: number[] } {
  const opened: number[] = [], closed: number[] = [];
  relays?.forEach((relay, index) => {
    if (!relay.reversible) return;
    const wasOpen = relay.open;
    relay.pendingClose = !relay.requestedOpen && wasOpen && (!!at(board, relay.gate) || !!curseIce?.[relay.gate.row][relay.gate.col]);
    relay.open = !!relay.requestedOpen || relay.pendingClose;
    if (relay.open && !wasOpen) opened.push(index);
    if (!relay.open && wasOpen) closed.push(index);
  });
  return { opened, closed };
}

// Occupancy uses a temporary mask. Cargo exits still use the authored mask.
export function occupancyMask(mask: BoardMask, relays?: RelayState[]): BoardMask {
  const closed = relays?.filter(relay => !relay.open);
  if (!closed?.length) return mask;
  const result = copyMask(mask);
  for (const { gate } of closed) result[gate.row][gate.col] = false;
  return result;
}

function inside(cell: Cell): boolean { return cell.row >= 0 && cell.row < BOARD_SIZE && cell.col >= 0 && cell.col < BOARD_SIZE; }
function orthogonal(cell: Cell): Cell[] { return [{ row: cell.row - 1, col: cell.col }, { row: cell.row + 1, col: cell.col }, { row: cell.row, col: cell.col - 1 }, { row: cell.row, col: cell.col + 1 }].filter(inside); }
function at(board: Board, cell: Cell): Tile | null { return board[cell.row][cell.col]; }
export function isPod(tile: Tile | null | undefined): boolean { return tile?.kind === "seedpod"; }
export function isCrate(tile: Tile | null | undefined): boolean { return tile?.kind === "crate"; }
export function isSpecial(tile: Tile | null | undefined): boolean { return Boolean(tile?.jet || tile?.power); }
function isSymbol(tile: Tile | null | undefined): tile is Tile & { kind: SymbolKind } { return Boolean(tile && ["water", "gear", "leaf", "pennant", "key", "mark"].includes(tile.kind) && !isSpecial(tile)); }
function copy(board: Board): Board { return board.map(row => row.map(tile => tile && { ...tile })); }
function copyCrust(crust: CrustGrid): CrustGrid { return crust.map(row => [...row]); }
function copyMask(mask: BoardMask): BoardMask { return mask.map(row => [...row]); }
function emptyCrust(): CrustGrid { return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(0)); }
function cycleTile(id: number, kind: SymbolKind, cycle?: SymbolCycle): Tile {
  return cycle && kind === cycle.source
    ? { id, kind: cycle.alternateActive ? cycle.alternate : kind, cycleBaseKind: kind }
    : { id, kind };
}

type MatchGroup = { kind: Direction | "square"; cells: Cell[] };

function squareAt(board: Board, row: number, col: number): Cell[] | undefined {
  if (row < 0 || col < 0 || row >= BOARD_SIZE - 1 || col >= BOARD_SIZE - 1) return;
  const tile = board[row][col];
  if (!isSymbol(tile)) return;
  const cells = [{ row, col }, { row, col: col + 1 }, { row: row + 1, col }, { row: row + 1, col: col + 1 }];
  if (cells.every(cell => isSymbol(at(board, cell)) && at(board, cell)?.kind === tile.kind)) return cells;
}

function matches(board: Board, squareMatches = false): MatchGroup[] {
  const groups: MatchGroup[] = [];
  for (let row = 0; row < BOARD_SIZE; row++) {
    for (let col = 0; col < BOARD_SIZE; col++) {
      const tile = board[row][col];
      if (!isSymbol(tile)) continue;
      if (col === 0 || isSpecial(board[row][col - 1]) || board[row][col - 1]?.kind !== tile.kind) {
        let end = col + 1;
        while (end < BOARD_SIZE && isSymbol(board[row][end]) && board[row][end]?.kind === tile.kind) end++;
        if (end - col >= 3) groups.push({ kind: "row", cells: Array.from({ length: end - col }, (_, offset) => ({ row, col: col + offset })) });
      }
      if (row === 0 || isSpecial(board[row - 1][col]) || board[row - 1][col]?.kind !== tile.kind) {
        let end = row + 1;
        while (end < BOARD_SIZE && isSymbol(board[end][col]) && board[end][col]?.kind === tile.kind) end++;
        if (end - row >= 3) groups.push({ kind: "column", cells: Array.from({ length: end - row }, (_, offset) => ({ row: row + offset, col })) });
      }
    }
  }
  if (squareMatches) for (let row = 0; row < BOARD_SIZE - 1; row++) for (let col = 0; col < BOARD_SIZE - 1; col++) {
    const cells = squareAt(board, row, col);
    if (cells) groups.push({ kind: "square", cells });
  }
  return groups;
}

/** All match cells changed by the authored opening, including overlapping squares. */
export function authoredOpeningFootprint(puzzle: Pick<Puzzle, "board" | "opening" | "squareMatches">): Cell[] {
  if (!puzzle.opening) return [];
  const [from, to] = puzzle.opening;
  const board = copy(puzzle.board);
  [board[from.row][from.col], board[to.row][to.col]] = [board[to.row][to.col], board[from.row][from.col]];
  const footprint = new Map([from, to].map(cell => [key(cell), cell]));
  const groups = matches(board, puzzle.squareMatches);
  let count = 0;
  while (count !== footprint.size) {
    count = footprint.size;
    for (const group of groups) {
      if (group.cells.some(cell => footprint.has(key(cell)))) {
        for (const cell of group.cells) footprint.set(key(cell), cell);
      }
    }
  }
  return [...footprint.values()];
}

function hasLegalMove(board: Board, squareMatches = false): boolean {
  for (let row = 0; row < BOARD_SIZE; row++) {
    for (let col = 0; col < BOARD_SIZE; col++) {
      const here = board[row][col];
      if (!here || isPod(here) || isCrate(here)) continue;
      if (isSpecial(here)) return true;
      for (const neighbor of [{ row: row + 1, col }, { row, col: col + 1 }]) {
        if (!inside(neighbor) || !at(board, neighbor) || isPod(at(board, neighbor)) || isCrate(at(board, neighbor)) || here.kind === at(board, neighbor)?.kind) continue;
        [board[row][col], board[neighbor.row][neighbor.col]] = [board[neighbor.row][neighbor.col], board[row][col]];
        const legal = matches(board, squareMatches).length > 0;
        [board[row][col], board[neighbor.row][neighbor.col]] = [board[neighbor.row][neighbor.col], board[row][col]];
        if (legal) return true;
      }
    }
  }
  return false;
}

export function legalMove(board: Board, squareMatches = false): [Cell, Cell] | null {
  for (let row = 0; row < BOARD_SIZE; row++) {
    for (let col = 0; col < BOARD_SIZE; col++) {
      const from = { row, col };
      if (!at(board, from) || isPod(at(board, from)) || isCrate(at(board, from))) continue;
      for (const to of [{ row, col: col + 1 }, { row: row + 1, col }]) {
        if (!inside(to) || !at(board, to) || isPod(at(board, to)) || isCrate(at(board, to))) continue;
        if (isSpecial(at(board, from)) || isSpecial(at(board, to))) return [from, to];
        if (at(board, from)?.kind === at(board, to)?.kind) continue;
        [board[row][col], board[to.row][to.col]] = [board[to.row][to.col], board[row][col]];
        const legal = matches(board, squareMatches).length > 0;
        [board[row][col], board[to.row][to.col]] = [board[to.row][to.col], board[row][col]];
        if (legal) return [from, to];
      }
    }
  }
  return null;
}

function makesMatch(board: Board, cell: Cell, squareMatches: boolean): boolean {
  const kind = at(board, cell)?.kind;
  if (!kind || !isSymbol(at(board, cell))) return false;
  for (const [dr, dc] of [[1, 0], [0, 1]]) {
    let count = 1;
    for (const sign of [-1, 1]) {
      let neighbor = { row: cell.row + dr * sign, col: cell.col + dc * sign };
      while (inside(neighbor) && isSymbol(at(board, neighbor)) && at(board, neighbor)?.kind === kind) {
        count++;
        neighbor = { row: neighbor.row + dr * sign, col: neighbor.col + dc * sign };
      }
    }
    if (count >= 3) return true;
  }
  return squareMatches && (squareAt(board, cell.row, cell.col) !== undefined
    || squareAt(board, cell.row - 1, cell.col) !== undefined
    || squareAt(board, cell.row, cell.col - 1) !== undefined
    || squareAt(board, cell.row - 1, cell.col - 1) !== undefined);
}

function fill(board: Board, mask: BoardMask, seed: number, nextId: number, requireMove: boolean, symbols: SymbolKind[] = kinds, crust: CrustGrid = emptyCrust(), cycle?: SymbolCycle, squareMatches = false, preserve?: ReadonlySet<string>): { seed: number; nextId: number; shuffled: boolean } {
  const holes: Cell[] = [];
  for (let row = 0; row < BOARD_SIZE; row++) for (let col = 0; col < BOARD_SIZE; col++) if (mask[row][col] && !crust[row][col] && !board[row][col]) holes.push({ row, col });
  const shuffled = symbols.slice();
  // A nearly empty finale board can make exhaustive backtracking take minutes.
  // Bound the search, then use a deterministic, match-free rescue layout.
  let visits = 0;
  const maxVisits = 5000;
  function visit(index: number, value: number): number | null {
    if (++visits > maxVisits) return null;
    if (index === holes.length) return !requireMove || hasLegalMove(board, squareMatches) ? value : null;
    const cell = holes[index];
    let current = value;
    const order = shuffled.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const [next, roll] = random(current);
      current = next;
      const j = Math.floor(roll * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    for (const kind of order) {
      board[cell.row][cell.col] = cycleTile(nextId + index, kind, cycle);
      if (!makesMatch(board, cell, squareMatches)) {
        const result = visit(index + 1, current);
        if (result !== null) return result;
      }
    }
    board[cell.row][cell.col] = null;
    return null;
  }
  const result = visit(0, seed);
  if (result !== null) return { seed: result, nextId: nextId + holes.length, shuffled: false };
  // A three-color diagonal pattern has no equal adjacent tiles. Keep Jet tiles
  // (and every tile ID) in place so their special behavior survives a rescue.
  for (let row = 0; row < BOARD_SIZE; row++) for (let col = 0; col < BOARD_SIZE; col++) {
    const tile = board[row][col];
    if (!mask[row][col] || crust[row][col] || isSpecial(tile) || isPod(tile) || isCrate(tile) || tile?.glitchCountdown || preserve?.has(key({ row, col }))) continue;
    board[row][col] = cycleTile(tile?.id ?? nextId++, symbols[(row + col) % symbols.length], cycle);
  }
  if (requireMove && !hasLegalMove(board, squareMatches)) {
    const rescue = board.flat().find(tile => tile && isSymbol(tile) && !tile.glitchCountdown);
    if (rescue) { rescue.jet = "row"; delete rescue.cycleBaseKind; }
  }
  return { seed: random(seed)[0], nextId, shuffled: true };
}

function settle(board: Board, mask: BoardMask, crust: CrustGrid = emptyCrust(), heldGates?: ReadonlySet<string>): void {
  for (let col = 0; col < BOARD_SIZE; col++) {
    let bottom = BOARD_SIZE - 1;
    while (bottom >= 0) {
      if (!mask[bottom][col] || crust[bottom][col]) { board[bottom][col] = null; bottom--; continue; }
      let top = bottom;
      // Include a held gate in the lower segment so its occupant can fall.
      while (top > 0 && mask[top - 1][col] && !crust[top - 1][col] && !heldGates?.has(key({ row: top, col }))) top--;
      const tiles: Tile[] = [];
      for (let row = bottom; row >= top; row--) if (board[row][col]) tiles.push(board[row][col]!);
      for (let row = bottom, index = 0; row >= top; row--) board[row][col] = tiles[index++] ?? null;
      bottom = top - 1;
    }
  }
}

function newBoard(seed: number, nextId: number, mask: BoardMask, symbols: SymbolKind[] = kinds, crust: CrustGrid = emptyCrust(), carry?: Board, cycle?: SymbolCycle, squareMatches = false, preserve?: ReadonlySet<string>): { board: Board; seed: number; nextId: number } {
  const board: Board = Array.from({ length: BOARD_SIZE }, (_, row) => Array.from({ length: BOARD_SIZE }, (_, col) => carry?.[row][col] && (isPod(carry[row][col]) || isCrate(carry[row][col]) || isSpecial(carry[row][col]) || carry[row][col]?.glitchCountdown || preserve?.has(key({ row, col }))) ? { ...carry[row][col]! } : null));
  const result = fill(board, mask, seed, nextId, true, symbols, crust, cycle, squareMatches, preserve);
  return { board, ...result };
}

function lessonMove(board: Board, lesson: LevelDefinition["lesson"], crust: CrustGrid = emptyCrust(), squareMatches = false): [Cell, Cell] | undefined {
  for (let row = 0; row < BOARD_SIZE; row++) for (let col = 0; col < BOARD_SIZE; col++) {
    const from = { row, col };
    for (const to of [{ row, col: col + 1 }, { row: row + 1, col }]) {
      if (!inside(to) || !at(board, from) || !at(board, to) || isSpecial(at(board, from)) || isSpecial(at(board, to)) || isPod(at(board, from)) || isPod(at(board, to)) || isCrate(at(board, from)) || isCrate(at(board, to)) || at(board, from)?.kind === at(board, to)?.kind) continue;
      [board[from.row][from.col], board[to.row][to.col]] = [board[to.row][to.col], board[from.row][from.col]];
      const groups = matches(board, squareMatches);
      const components = matchComponents(groups);
      const hasFive = components.some(component => component.some(group => group.kind !== "square" && group.cells.length >= 5));
      const hasCross = components.some(component => crossIntersection(component));
      const hasFour = components.some(component => component.some(group => group.kind !== "square" && group.cells.length === 4));
      const hasPennant = groups.some(group => group.cells.some(cell => board[cell.row][cell.col]?.kind === "pennant"));
      const hasKey = groups.some(group => group.cells.some(cell => board[cell.row][cell.col]?.kind === "key"));
      const breaksCrust = groups.some(group => group.cells.some(cell => orthogonal(cell).some(neighbor => crust[neighbor.row][neighbor.col] > 0)));
      const hitsPod = groups.some(group => group.cells.some(cell => orthogonal(cell).some(neighbor => isPod(at(board, neighbor)))));
      [board[from.row][from.col], board[to.row][to.col]] = [board[to.row][to.col], board[from.row][from.col]];
      if (lesson === "seedpod" && hitsPod || lesson === "crust" && breaksCrust || lesson === "pennant" && hasPennant || lesson === "key" && hasKey || lesson === "prism" && hasFive || lesson === "flywheel" && hasCross && !hasFive || lesson === "jet" && hasFour && !hasCross && !hasFive) return [from, to];
    }
  }
  return undefined;
}

/** The route is terrain: occupants (including powers) move, the route does not. */
export function advanceCurrent(board: Board, path: readonly Cell[]): Board {
  const next = copy(board);
  path.forEach((destination, index) => {
    const source = path[(index + path.length - 1) % path.length];
    next[destination.row][destination.col] = board[source.row][source.col] && { ...board[source.row][source.col]! };
  });
  return next;
}

function validatedCurrent(path: readonly Cell[] | undefined, mask: BoardMask): Cell[] | undefined {
  if (!path) return undefined;
  if (path.length < 4 || new Set(path.map(key)).size !== path.length || path.some(cell => !playable(mask, cell)) ||
      path.some((cell, index) => Math.abs(cell.row - path[(index + 1) % path.length].row) + Math.abs(cell.col - path[(index + 1) % path.length].col) !== 1))
    throw new Error("Current must be a distinct, playable orthogonal closed loop");
  return path.map(cell => ({ ...cell }));
}

function validatedCurrents(routes: readonly CurrentRoute[] | undefined, mask: BoardMask): CurrentRoute[] | undefined {
  if (!routes) return undefined;
  if (routes.length < 1 || routes.length > 5) throw new Error("Current must have one to five routes");
  const ids = new Set<string>(), used = new Set<string>();
  const onEdge = (cell: Cell, edge: CurrentEdge) => edge === "left" ? cell.col === 0 : edge === "right" ? cell.col === BOARD_SIZE - 1 : edge === "top" ? cell.row === 0 : cell.row === BOARD_SIZE - 1;
  return routes.map(route => {
    if (!route.id || ids.has(route.id) || route.cells.length < 4) throw new Error("Current route IDs must be unique and routes need four cells");
    ids.add(route.id);
    for (let i = 0; i < route.cells.length; i++) {
      const cell = route.cells[i];
      if (!playable(mask, cell) || used.has(key(cell))) throw new Error("Current routes must use distinct playable cells");
      used.add(key(cell));
      if (i && Math.abs(cell.row - route.cells[i-1].row) + Math.abs(cell.col - route.cells[i-1].col) !== 1) throw new Error("Current route must be orthogonal");
    }
    const first = route.cells[0], last = route.cells[route.cells.length - 1];
    if (route.closure === "loop") {
      if (Math.abs(first.row-last.row)+Math.abs(first.col-last.col)!==1) throw new Error("Current loop must close orthogonally");
    } else if (route.closure === "edgeWrap") {
      const edges: CurrentEdge[] = ["left","right","top","bottom"];
      if (!edges.includes(route.entry) || !edges.includes(route.exit)) throw new Error("Current edge wrap must name valid outer edges");
      const opposite = ({left:"right",right:"left",top:"bottom",bottom:"top"} as const)[route.entry];
      if (route.exit!==opposite || !onEdge(first,route.entry) || !onEdge(last,route.exit) || (route.entry==="left" || route.entry==="right" ? first.row!==last.row : first.col!==last.col)) throw new Error("Current edge wrap must pair opposite outer edges");
    } else {
      throw new Error("Current closure must be a loop or edge wrap");
    }
    return route.closure === "loop" ? { id: route.id, closure: "loop" as const, cells: route.cells.map(cell => ({...cell})) } : { id:route.id, closure:"edgeWrap" as const, entry:route.entry, exit:route.exit, cells:route.cells.map(cell=>({...cell})) };
  });
}

function hasMarkSwap(board: Board, squareMatches: boolean): boolean {
  for (let row = 0; row < BOARD_SIZE; row++) for (let col = 0; col < BOARD_SIZE; col++) {
    const mark = board[row][col];
    if (mark?.kind !== "mark" || isSpecial(mark)) continue;
    for (const target of orthogonal({ row, col })) {
      const neighbor = at(board, target);
      if (!isSymbol(neighbor) || neighbor.kind === "mark") continue;
      board[row][col] = neighbor;
      board[target.row][target.col] = mark;
      const matched = makesMatch(board, target, squareMatches);
      board[row][col] = mark;
      board[target.row][target.col] = neighbor;
      if (matched) return true;
    }
  }
  return false;
}

function placeMarks(mark: MolochMarkState, board: Board, crust: CrustGrid, mask: BoardMask, stage: MountStageState | undefined,
  squareMatches: boolean, firstNewId: number, reserved?: ReadonlySet<string>): number {
  const { profile } = mark;
  const starting = firstNewId === 0;
  mark.accessible = mask.reduce((total, row, r) => total + row.filter((open, c) => {
    const tile = board[r][c];
    return open && !crust[r][c] && !isPod(tile) && !isCrate(tile);
  }).length, 0);
  if (mark.accessible < (profile.startAfterAccessible ?? 0)) return 0;
  if (profile.stopWhenRestored && stage?.kind === "heart" && stage.phase === "restore") return 0;
  const ordinaryMarks = () => board.flatMap((row, r) => row.flatMap((tile, c) =>
    tile?.kind === "mark" && !isSpecial(tile) ? [{ row: r, col: c }] : []));
  let concurrent = ordinaryMarks().length;
  let spawned = 0;
  const candidates: Cell[] = [];
  for (let row = 0; row < BOARD_SIZE; row++) for (let col = 0; col < BOARD_SIZE; col++) {
    const cell = { row, col };
    const tile = at(board, cell);
    if (!playable(mask, cell) || !isSymbol(tile) || tile.kind === "mark" || tile.id < firstNewId
      || tile.glitchCountdown || crust[row][col] || reserved?.has(key(cell))
      || (profile.exteriorOnly && stage?.kind === "heart" && stage.chamber.some(pos => sameCell(pos, cell)))) continue;
    candidates.push(cell);
  }
  if (starting) for (let index = candidates.length - 1; index > 0; index--) {
    const other = Math.floor(markRoll(mark) * (index + 1));
    [candidates[index], candidates[other]] = [candidates[other], candidates[index]];
  }
  for (const cell of candidates) {
    if (concurrent >= profile.maxConcurrent || mark.spawned >= profile.maxSpawned || (starting && spawned >= profile.starting)) break;
    if (at(board, cell)?.kind === "mark" || (!starting && markRoll(mark) >= 1 / profile.refillDenominator)) continue;
    const tryPosition = (position: Cell, seekMatch: boolean) => {
      const original = at(board, position)!;
      if (original.kind === "mark") return false;
      board[position.row][position.col] = { id: original.id, kind: "mark" };
      const usable = !makesMatch(board, position, squareMatches) && (seekMatch
        ? hasMarkSwap(board, squareMatches)
        : hasLegalMove(board, squareMatches));
      if (!usable) board[position.row][position.col] = original;
      return usable;
    };
    const [first] = concurrent === 1 ? ordinaryMarks() : [];
    const placed = concurrent === 2 && candidates.some(position => tryPosition(position, true))
      || first && candidates.some(position => Math.abs(position.row - first.row) + Math.abs(position.col - first.col) === 1
        && tryPosition(position, false))
      || tryPosition(cell, false);
    if (!placed) continue;
    spawned++;
    concurrent++;
    mark.spawned++;
  }
  return spawned;
}

export function createPuzzle(seedOrLevel: number | (PlayableLevelDefinition & { stage?: MountStageDefinition }) = Date.now() >>> 0): Puzzle {
  const level = typeof seedOrLevel === "number" ? undefined : seedOrLevel;
  const seed = level?.seed ?? seedOrLevel as number;
  if (level?.boardLayout && level.boardShape) throw new Error("Choose a board layout or shape, not both");
  if (level?.boardLayout && (level.boardLayout.length !== BOARD_SIZE || level.boardLayout.some(row=>row.length!==BOARD_SIZE || /[^#.]/.test(row)))) throw new Error("Board layout must be nine rows of # and .");
  let mask = level?.boardLayout ? level.boardLayout.map(row=>[...row].map(cell=>cell==="#")) : boardMask(level?.boardShape);
  const current = validatedCurrent(level?.current, mask);
  if (current && level?.currents) throw new Error("Choose legacy current or named currents");
  const currents = validatedCurrents(level?.currents ?? (current ? [{id:"main",cells:current,closure:"loop"}] : undefined), mask);
  const condensation = level?.condensation;
  if (condensation && level?.goals.condensation !== condensation.collectors.length - condensation.wet.length) throw new Error("Invalid condensation terrain or goal");
  const collectors = mask.map(row => row.map(() => false));
  const wet = mask.map(row => row.map(() => false));
  for (const cell of condensation?.collectors ?? []) {
    if (!playable(mask, cell) || collectors[cell.row][cell.col]) throw new Error("Invalid condensation collector");
    collectors[cell.row][cell.col] = true;
  }
  for (const cell of condensation?.wet ?? []) {
    if (!inside(cell) || !collectors[cell.row][cell.col] || wet[cell.row][cell.col]) throw new Error("Invalid initial condensation");
    wet[cell.row][cell.col] = true;
  }
  const crust = emptyCrust();
  for (const cell of level?.crust ?? []) {
    if (!playable(mask, cell) || crust[cell.row][cell.col] || !Number.isInteger(cell.hp ?? 1) || (cell.hp ?? 1) < 1 || (cell.hp ?? 1) > 5) throw new Error(`Invalid salt crust at ${cell.row},${cell.col}`);
    crust[cell.row][cell.col] = cell.hp ?? 1;
  }
  if (condensation && condensation.wet.some(cell => crust[cell.row][cell.col] > 0)) throw new Error("A wet collector cannot start under salt");
  if (level?.goals.crust !== undefined && level.goals.crust !== (level.crust?.length ?? 0)) throw new Error(`Salt goal differs from placed blocks in ${level.id}`);
  if (level?.symbolCycle && (level.glitches || level.symbolCycle.source === level.symbolCycle.alternate || !Number.isInteger(level.symbolCycle.period) || level.symbolCycle.period < 1)) throw new Error("Invalid symbol cycle");
  const symbolCycle: SymbolCycle | undefined = level?.symbolCycle && { ...level.symbolCycle, remaining: level.symbolCycle.period, alternateActive: false };
  const symbols = (level?.symbols ?? kinds).filter(kind => kind !== "mark");
  const squareMatches = level?.squareMatches;
  const authoredRelays = (level?.relays ?? []).map(link => copyRelay({ switch: link.switch, gate: link.gate, open: false }));
  for (const group of level?.relayGroups ?? []) {
    if (!["and", "or", "xor"].includes(group.mode) || !Array.isArray(group.inputs) || group.inputs.length < 2) {
      throw new Error("Relay group needs a valid mode and at least two inputs");
    }
    if (group.reversible && group.mode === "and") throw new Error("Only OR and XOR relay groups can be reversible");
    authoredRelays.push(copyRelay({
      mode: group.mode, inputs: group.inputs, gate: group.gate, switch: group.inputs[0],
      lit: group.inputs.map(() => false), open: false,
      ...(group.reversible ? { reversible: true, requestedOpen: false, pendingClose: false } : {}),
    }));
  }
  const relays = authoredRelays.length ? authoredRelays : undefined;
  if (relays) {
    const reserved = new Set<string>();
    const occupied = [...(level?.seedpods ?? []), ...(level?.crates ?? []), ...(level?.condensation?.wet ?? [])];
    if (level?.lesson === "combo") occupied.push({ row: 3, col: 3 }, { row: 3, col: 4 });
    for (const link of relays) {
      for (const cell of [...(link.inputs ?? [link.switch]), link.gate]) {
        if (!Number.isInteger(cell.row) || !Number.isInteger(cell.col) || !playable(mask, cell)
          || crust[cell.row][cell.col] || reserved.has(key(cell))) {
          throw new Error("Relay needs distinct playable switch and gate cells without overlapping blockers");
        }
        reserved.add(key(cell));
      }
      if (occupied.some(cell => sameCell(cell, link.gate))) throw new Error("Relay gate overlaps an authored occupant");
    }
  }
  const mountStage = mountStageFromDefinition(level?.stage, mask, crust, relays);
  mask = mountChamberMask(mask, mountStage);
  if (condensation?.wet.some(cell => !playable(mask, cell))) throw new Error("A sealed Heart collector cannot start wet");
  const occupancy = occupancyMask(mask, relays);
  let fresh = newBoard(seed || 1, 1, occupancy, symbols, crust, undefined, symbolCycle, squareMatches);
  const placePods = (fresh: { board: Board; seed: number; nextId: number }) => {
    for (const cell of level?.seedpods ?? []) {
      if (!playable(mask, cell) || crust[cell.row][cell.col] || isPod(fresh.board[cell.row][cell.col]) || !Number.isInteger(cell.hp ?? 2) || (cell.hp ?? 2) < 1 || (cell.hp ?? 2) > 5) throw new Error(`Invalid seedpod at ${cell.row},${cell.col}`);
      fresh.board[cell.row][cell.col] = { id: fresh.nextId++, kind: "seedpod", hp: cell.hp ?? 2 };
    }
    return fresh;
  };
  if (level?.goals.seedpod !== undefined && level.goals.seedpod !== (level.seedpods?.length ?? 0)) throw new Error(`Seedpod goal differs from placed pods in ${level.id}`);
  if (level?.seedpods?.length) fresh = placePods(fresh);
  if (level?.goals.crate !== undefined && level.goals.crate !== (level.crates?.length ?? 0)) throw new Error(`Crate goal differs from placed cargo in ${level.id}`);
  const placeCrates = (fresh: { board: Board; seed: number; nextId: number }) => {
    const occupied = new Set<string>();
    for (const cell of level?.crates ?? []) {
      if (!playable(mask, cell) || crust[cell.row][cell.col] || isPod(fresh.board[cell.row][cell.col]) || occupied.has(key(cell)) || !playable(mask, { row: cell.row + 1, col: cell.col })) throw new Error(`Invalid crate at ${cell.row},${cell.col}`);
      occupied.add(key(cell)); fresh.board[cell.row][cell.col] = { id: fresh.nextId++, kind: "crate" };
    }
    return fresh;
  };
  if (level?.crates?.length) fresh = placeCrates(fresh);
  let opening: [Cell, Cell] | undefined = level?.condensation || level?.lesson === "current" || squareMatches || relays ? level?.opening : undefined;
  if (level?.lesson === "combo") {
    fresh.board[3][3] = { ...fresh.board[3][3]!, jet: "row" };
    fresh.board[3][4] = { ...fresh.board[3][4]!, power: "flywheel" };
    opening = [{ row: 3, col: 3 }, { row: 3, col: 4 }];
  } else if (!opening && level && level.lesson !== "practice" && level.lesson !== "crate" && level.lesson !== "current" && level.lesson !== "wrapCurrent" && level.lesson !== "frozenCurrent" && level.lesson !== "condensation") {
    opening = lessonMove(fresh.board, level.lesson, crust, squareMatches);
    for (let attempt = 1; !opening && attempt < 50; attempt++) {
      fresh = newBoard((seed + attempt * 7919) >>> 0, 1, occupancy, symbols, crust, undefined, symbolCycle, squareMatches);
      if (level.seedpods?.length) fresh = placePods(fresh);
      if (level.crates?.length) fresh = placeCrates(fresh);
      opening = lessonMove(fresh.board, level.lesson, crust, squareMatches);
    }
  }
  if ((level?.seedpods?.length || level?.crates?.length) && !hasLegalMove(fresh.board, squareMatches)) fresh = newBoard(fresh.seed, fresh.nextId, occupancy, symbols, crust, fresh.board, symbolCycle, squareMatches);
  if (level?.glitches || level?.glitchCount) {
    if (level.goals.glitch !== (level.glitches?.length ?? level.glitchCount) || !level.goals.glitch) throw new Error("Glitch goal must match marked tiles");
    const authored = level.glitches ?? (() => {
      const candidates: Cell[] = [];
      for (let row = 0; row < BOARD_SIZE; row++) for (let col = 0; col < BOARD_SIZE; col++) {
        const tile = fresh.board[row][col];
        if (mask[row][col] && !crust[row][col] && (tile?.kind === "water" || tile?.kind === "leaf")) candidates.push({ row, col });
      }
      if (candidates.length < level.glitchCount!) throw new Error("Not enough symbols for marked glitches");
      let cursor = seed;
      for (let i = candidates.length - 1; i > 0; i--) {
        const [next, roll] = random(cursor); cursor = next;
        const j = Math.floor(roll * (i + 1));
        [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
      }
      return candidates.slice(0, level.glitchCount);
    })();
    const placed = new Set<string>();
    for (const cell of authored) {
      const tile = playable(mask, cell) ? fresh.board[cell.row][cell.col] : null;
      if (placed.has(key(cell)) || !tile || (tile.kind !== "water" && tile.kind !== "leaf") || isSpecial(tile) || crust[cell.row][cell.col]) throw new Error(`Invalid glitch tile at ${cell.row},${cell.col}`);
      placed.add(key(cell));
      tile.glitchAlternate = tile.kind === "water" ? "leaf" : "water";
      tile.glitchCountdown = 3;
    }
  } else if (level?.goals.glitch) throw new Error("Glitch goal requires marked tiles");
  const molochMark = level?.molochMark && createMarkState(level.molochMark, seed, level.goals);
  if (molochMark) {
    const reserved = new Set(authoredOpeningFootprint({ board: fresh.board, opening, squareMatches }).map(key));
    placeMarks(molochMark, fresh.board, crust, mask, mountStage, !!squareMatches, 0, reserved);
  }
  return { ...fresh, mask, crust, ...(molochMark ? { molochMark } : {}), ...(level?.strictThaw ? { strictThaw: true as const } : {}), ...(mountStage ? { mountStage } : {}), ...(relays ? { relays } : {}), ...(squareMatches ? { squareMatches, ...(!level?.legacyScarabPair ? { pairedScarabs: true as const } : {}) } : {}), ...(current ? { current } : {}), ...(currents ? { currents } : {}), ...(condensation ? { condensation: { collectors, wet } } : {}), ...(symbolCycle ? { symbolCycle } : {}), symbols: [...symbols], chargeSymbol: level?.chargeSymbol ?? "leaf", grantedPower: level?.grantedPower ?? "jets", grantCount: level?.grantCount ?? 2, moves: level?.moves ?? START_MOVES,
    goals: level ? { ...level.goals } : { ...TARGETS },
    keeperCharge: 0, keeperTarget: level?.keeperTarget ?? KEEPER_TARGET, keeperFired: false, grantedJetDirection: level?.grantedJetDirection, status: "playing",
    unlocked: level?.lesson === "jet" ? [] : level?.lesson === "flywheel" ? ["flywheel"] : ["flywheel", "prism"], opening };
}

function jetCells(cell: Cell, direction: Direction, mask: BoardMask): Cell[] {
  return Array.from({ length: BOARD_SIZE }, (_, n) => direction === "row" ? { row: cell.row, col: n } : { row: n, col: cell.col }).filter(hit => playable(mask, hit));
}

/** The victory refill deliberately permits matches; ordinary turns still use fill(). */
export function resolveFinaleRefill(previous: Puzzle, clearedBoard: Board): { board: Board; steps: TurnStep[] } {
  const board = copy(clearedBoard);
  const relays = previous.relays?.map(copyRelay);
  let occupancy = occupancyMask(previous.mask, relays);
  const steps: TurnStep[] = [];
  let seed = previous.seed;
  let nextId = previous.nextId;
  const record = (kind: TurnStep["kind"], cells: Cell[] = [], jets: TurnStep["jets"] = []) => {
    const { closed } = syncReversibleRelays(board, relays, previous.curseIce);
    if (closed.length) occupancy = occupancyMask(previous.mask, relays);
    steps.push({ kind, ...(closed.length ? { relaysClosed: closed } : {}), board: copy(board), crust: copyCrust(previous.crust), ...(relays ? { relays: relays.map(copyRelay) } : {}), cells: cells.map(cell => ({ ...cell })), ...(previous.symbolCycle ? { symbolCycle: { ...previous.symbolCycle } } : {}),
      jets: jets.map(jet => ({ cell: { ...jet.cell }, direction: jet.direction })),
      goals: { ...previous.goals }, keeperCharge: previous.keeperCharge });
  };
  const randomRefill = () => {
    for (let row = 0; row < BOARD_SIZE; row++) for (let col = 0; col < BOARD_SIZE; col++) {
      if (!occupancy[row][col] || previous.crust[row][col] || board[row][col]) continue;
      const [next, roll] = random(seed);
      seed = next;
      board[row][col] = cycleTile(nextId++, previous.symbols[Math.floor(roll * previous.symbols.length)], previous.symbolCycle);
    }
    record("refill");
  };
  const clearMatches = (groups: MatchGroup[]) => {
    const removal = new Map<string, Cell>();
    for (const group of groups) for (const cell of group.cells) removal.set(key(cell), cell);
    const queue = [...removal.values()];
    const fired = new Set<string>();
    const jets: TurnStep["jets"] = [];
    while (queue.length) {
      const cell = queue.pop()!;
      const tile = at(board, cell);
      if (!tile?.jet || fired.has(key(cell))) continue;
      fired.add(key(cell));
      jets.push({ cell, direction: tile.jet });
      for (const hit of jetCells(cell, tile.jet, previous.mask)) if (at(board, hit)?.power !== "prism" && !isPod(at(board,hit)) && !isCrate(at(board,hit)) && !removal.has(key(hit))) {
        removal.set(key(hit), hit);
        queue.push(hit);
      }
    }
    for (const cell of removal.values()) if (at(board, cell)?.power !== "prism" && !isPod(at(board,cell)) && !isCrate(at(board,cell))) board[cell.row][cell.col] = null;
    record("clear", [...removal.values()], jets);
    settle(board, occupancy, previous.crust, heldGateCells(relays));
    record("fall");
  };

  const { closed } = syncReversibleRelays(board, relays, previous.curseIce);
  if (closed.length) occupancy = occupancyMask(previous.mask, relays);
  settle(board, occupancy, previous.crust, heldGateCells(relays));
  record("fall");
  if (closed.length) steps[0].relaysClosed = [...closed, ...(steps[0].relaysClosed ?? [])];
  randomRefill();
  // Keep the spectacle finite even if a lucky refill repeatedly makes matches.
  for (let round = 0; round < 5; round++) {
    const groups = matches(board, previous.squareMatches);
    if (!groups.length) return { board, steps };
    clearMatches(groups);
    if (round < 4) randomRefill();
  }
  // Drain matches without adding new random symbols, then make a match-free final fill.
  let groups = matches(board, previous.squareMatches);
  while (groups.length) {
    clearMatches(groups);
    groups = matches(board, previous.squareMatches);
  }
  const result = fill(board, occupancy, seed, nextId, false, previous.symbols, previous.crust, previous.symbolCycle, previous.squareMatches, heldGateCells(relays));
  record(result.shuffled ? "shuffle" : "refill");
  return { board, steps };
}

function area(cell: Cell, radius: number, mask: BoardMask): Cell[] {
  const result: Cell[] = [];
  for (let row = cell.row - radius; row <= cell.row + radius; row++)
    for (let col = cell.col - radius; col <= cell.col + radius; col++)
      if (playable(mask, { row, col })) result.push({ row, col });
  return result;
}

function selectedKind(board: Board, symbols: SymbolKind[]): SymbolKind {
  const count = new Map<SymbolKind, number>(symbols.map(kind => [kind, 0]));
  for (const row of board) for (const tile of row) if (isSymbol(tile)) count.set(tile.kind, count.get(tile.kind)! + 1);
  return symbols.reduce((best, kind) => count.get(kind)! > count.get(best)! ? kind : best, symbols[0]);
}

function matchComponents(groups: MatchGroup[]): MatchGroup[][] {
  const components: MatchGroup[][] = [];
  const unseen = new Set(groups.map((_, i) => i));
  while (unseen.size) {
    const first = unseen.values().next().value as number;
    unseen.delete(first);
    const component = [groups[first]];
    const seen = new Set(groups[first].cells.map(key));
    let changed = true;
    while (changed) {
      changed = false;
      for (const i of [...unseen]) if (groups[i].cells.some(cell => seen.has(key(cell)))) {
        unseen.delete(i); component.push(groups[i]);
        groups[i].cells.forEach(cell => seen.add(key(cell)));
        changed = true;
      }
    }
    components.push(component);
  }
  return components;
}

function crossIntersection(component: MatchGroup[]): Cell | undefined {
  const rows = new Set(component.filter(group => group.kind === "row").flatMap(group => group.cells.map(key)));
  const columns = new Set(component.filter(group => group.kind === "column").flatMap(group => group.cells.map(key)));
  // Use the existing cell order, even where several crosses share a component.
  return component.flatMap(group => group.cells).find(cell => rows.has(key(cell)) && columns.has(key(cell)));
}

function scarabTargetEligible(state: Puzzle, cell: Cell, mask = state.mask): boolean {
  const tile = at(state.board, cell);
  return playable(mask, cell) && !isCrate(tile) && tile?.power !== "prism"
    && Boolean(tile || state.crust[cell.row][cell.col]);
}

function scarabTargets(state: Puzzle, origin: Cell, unavailable: (cell: Cell) => boolean, jet?: Direction, limit = 2): Cell[] {
  const { board, crust, goals, mask } = state;
  type Target = { cell: Cell; weight: number };
  const remote: Target[] = [];
  const nearby: Target[] = [];
  for (let row = 0; row < BOARD_SIZE; row++) for (let col = 0; col < BOARD_SIZE; col++) {
    const cell = { row, col }, tile = at(board, cell);
    if (!scarabTargetEligible(state, cell) || sameCell(cell, origin) || unavailable(cell)) continue;
    let cargoSupport = false;
    if (goals.crate) for (let above = row - 1; above >= 0 && mask[above][col]; above--) {
      if (isCrate(board[above][col])) { cargoSupport = true; break; }
    }
    const directGoal = Boolean((isSymbol(tile) && tile.kind !== "mark" && ((goals[tile.kind as GoalKind] ?? 0) > 0 || (tile.glitchCountdown && goals.glitch)))
      || (isPod(tile) && goals.seedpod) || (crust[row][col] && !state.curseIce?.[row][col] && goals.crust));
    const weight = tile?.kind === "mark" ? 0 : (directGoal ? 2 : 0) + (cargoSupport ? 3 : 0);
    const distance = Math.abs(row - origin.row) + Math.abs(col - origin.col);
    (distance > 1 ? remote : nearby).push({ cell, weight });
  }
  const pick = (candidates: Target[], weighted: boolean): Cell => {
    if (weighted && !candidates.some(candidate => candidate.weight)) weighted = false;
    const total = candidates.reduce((sum, candidate) => sum + (weighted ? candidate.weight : 1), 0);
    const [next, roll] = random(state.seed);
    state.seed = next;
    let cursor = roll * total;
    const index = candidates.findIndex(candidate => (cursor -= weighted ? candidate.weight : 1) < 0);
    return candidates.splice(index, 1)[0].cell;
  };
  if (!remote.length && !nearby.length) return [];
  // A lone remote target can take the random hit when a nearby target helps a goal.
  const usefulNearbyFallback = remote.length === 1 && remote[0].weight === 0 && nearby.some(target => target.weight > 0);
  const firstPool = remote.length && !usefulNearbyFallback ? remote : nearby;
  const first = pick(firstPool, true);
  const secondPool = remote.length ? remote : nearby;
  if (limit === 1 || !secondPool.length) return [first];
  const differentLanes = jet && secondPool.filter(({ cell }) => jet === "row" ? cell.row !== first.row : cell.col !== first.col);
  const hits = [first, pick(differentLanes && differentLanes.length ? differentLanes : secondPool, false)];
  const thirdPool = remote.length ? remote : nearby;
  if (limit === 3 && thirdPool.length) hits.push(pick(thirdPool, false));
  return hits;
}

export function playTurn(previous: Puzzle, from: Cell, to: Cell): Turn { return resolveAction(previous, { kind: "swap", from, to }); }

export function resolveAction(previous: Puzzle, action: PuzzleAction): Turn {
  const invalid: Turn = { state: previous, valid: false, cleared: [], jetsCreated: [], powersCreated: [], keeperJets: [], shuffled: false, steps: [], stats: emptyTurnStats() };
  if (previous.status !== "playing" || previous.moves <= 0) return invalid;
  const bomb = action.kind === "tileBomb";
  const from = bomb ? action.target : action.from, to = bomb ? action.target : action.to;
  let occupancy = occupancyMask(previous.mask, previous.relays);
  if (!playable(occupancy, from) || !playable(occupancy, to)) return invalid;
  if (bomb) {
    const target = at(previous.board, from);
    if (!previous.crust[from.row][from.col] && !isPod(target) && (!target || isSpecial(target) || isCrate(target))) return invalid;
    if (isSpecial(target) || isCrate(target)) return invalid;
  } else if (!at(previous.board, from) || !at(previous.board, to) || isPod(at(previous.board, from)) || isPod(at(previous.board, to)) || isCrate(at(previous.board, from)) || isCrate(at(previous.board, to)) || action.kind==='freeSwap' && (previous.crust[from.row][from.col] > 0 || previous.crust[to.row][to.col] > 0)) return invalid;
  const distance = Math.abs(from.row - to.row) + Math.abs(from.col - to.col);
  const direct = !bomb && distance === 0 && isSpecial(at(previous.board, from));
  if (!bomb && distance !== 1 && !direct) return invalid;
  if (action.kind === "freeSwap" && isSymbol(at(previous.board, from)) && isSymbol(at(previous.board, to)) && !isSpecial(at(previous.board, from)) && !isSpecial(at(previous.board, to)) && at(previous.board, from)?.kind === at(previous.board, to)?.kind) return invalid;
  // Water belongs to the net, but a power picked up from that net carries
  // water for this activation even after the swap lands it on dry ground.
  const condensationEnabled = mountCondensationEnabled(previous.mountStage);
  const carriedWetPowers = new Set<number>();
  if (condensationEnabled && !bomb && !direct && previous.condensation) for (const cell of [from, to]) {
    const tile = at(previous.board, cell);
    if (tile && isSpecial(tile) && previous.condensation.wet[cell.row][cell.col]) carriedWetPowers.add(tile.id);
  }
  const board = copy(previous.board);
  if (!direct && !bomb) [board[from.row][from.col], board[to.row][to.col]] = [board[to.row][to.col], board[from.row][from.col]];
  // Match resolution may turn either swapped tile into a power. Combo and
  // Prism selection must refer to the tiles the player actually swapped.
  const swappedFrom = { ...at(board, from) } as Tile;
  const swappedTo = { ...at(board, to) } as Tile;
  const scarabSwap = swappedFrom.power === "scarab" || swappedTo.power === "scarab";
  const swappedTwoPowers = !direct && !bomb && isSpecial(swappedFrom) && isSpecial(swappedTo)
    && (!scarabSwap || previous.squareMatches);
  const initial = matches(board, previous.squareMatches);
  const activated = (bomb ? [] : direct ? [from] : [from, to]).filter(cell => isSpecial(at(board, cell)));
  // Prisms only fire when the player selected them. A beam or later cascade
  // can pass over an idle Prism without consuming it.
  const selectedPrisms = new Set(activated.map(cell => at(board, cell)).filter(tile => tile?.power === "prism").map(tile => tile!.id));
  if (!bomb && action.kind !== "freeSwap" && !initial.length && !activated.length) return invalid;
  const state: Puzzle = { ...previous, ...(previous.molochMark ? { molochMark: { ...previous.molochMark } } : {}), board, crust: copyCrust(previous.crust), ...(previous.curseIce ? { curseIce: copyMask(previous.curseIce) } : {}), ...(previous.relays ? { relays: previous.relays.map(copyRelay) } : {}), ...(previous.condensation ? { condensation: { collectors: copyMask(previous.condensation.collectors), wet: copyMask(previous.condensation.wet) } } : {}), ...(previous.symbolCycle ? { symbolCycle: { ...previous.symbolCycle } } : {}), moves: previous.moves - (action.kind === "swap" ? 1 : 0), goals: { ...previous.goals } };
  const exitMask = mountChamberMask(state.mask, state.mountStage, true);
  const cleared = new Map<string, Cell>();
  const jetsCreated: Cell[] = [];
  const powersCreated: Turn["powersCreated"] = [];
  const keeperJets: Cell[] = [];
  const steps: TurnStep[] = [];
  const stats = emptyTurnStats();
  // A Prism combo transforms normal tiles before detonating them. Retain their
  // original symbol for goal and Keeper credit while the tiles are special.
  const convertedOriginals = new Map<number, SymbolKind>();
  const matchedMarks = new Set<number>();
  const clearedMarks = new Set<number>();
  const lostProgress: MarkLosses = {};
  if (state.molochMark) Object.assign(stats, { marksSpawned: 0, marksMatched: 0, marksPowerCleared: 0, markPointsLost: 0, markLosses: lostProgress });
  const stabilizeGlitch = (tile: Tile | null, cell: Cell, collections: NonNullable<TurnStep["collections"]>) => {
    if (!tile?.glitchCountdown) return;
    delete tile.glitchCountdown;
    delete tile.glitchAlternate;
    if ((state.goals.glitch ?? 0) > 0) { state.goals.glitch!--; collections.push({ cell, kind: "glitch" }); }
  };
  const record = (kind: TurnStep["kind"], cells: Cell[] = [], jets: TurnStep["jets"] = [], effects: NonNullable<TurnStep["effects"]> = [], sequence: NonNullable<TurnStep["sequence"]> = [], crustHits: Cell[] = [], crustEvents: NonNullable<TurnStep["crustEvents"]> = [], podHits: Cell[] = [], podEvents: NonNullable<TurnStep["podEvents"]> = [], collections: NonNullable<TurnStep["collections"]> = [], spread: Cell[] = []) => {
    steps.push({ kind, board: copy(board), crust: copyCrust(state.crust), ...(state.curseIce ? { curseIce: copyMask(state.curseIce) } : {}), ...(state.mountStage ? { mountStage: state.mountStage, mask: copyMask(state.mask) } : {}), ...(state.relays ? { relays: state.relays.map(copyRelay) } : {}), cells: cells.map(cell => ({ ...cell })), ...(state.symbolCycle ? { symbolCycle: { ...state.symbolCycle } } : {}), crustHits: crustHits.map(cell => ({ ...cell })), crustEvents, podHits: podHits.map(cell => ({ ...cell })), podEvents, jets: jets.map(jet => ({ cell: { ...jet.cell }, direction: jet.direction })), effects, sequence,
      collections: collections.map(credit => ({ cell: { ...credit.cell }, kind: credit.kind })), ...(state.condensation ? { wet: copyMask(state.condensation.wet), spread: spread.map(cell => ({ ...cell })) } : {}), goals: { ...state.goals }, keeperCharge: state.keeperCharge });
  };
  const settleAndRecord = (kind: "fall" | "deliver", cells: Cell[] = [], credits: NonNullable<TurnStep["collections"]> = []) => {
    if (kind === "fall") settle(board, occupancy, state.crust, heldGateCells(state.relays));
    const { closed } = syncReversibleRelays(board, state.relays, state.curseIce);
    if (closed.length) occupancy = occupancyMask(state.mask, state.relays);
    record(kind, cells, [], [], [], [], [], [], [], credits);
    if (closed.length) steps[steps.length - 1].relaysClosed = closed;
  };
  if (bomb) record("bomb", [from]);
  else if (!direct) record("swap", [from, to]);
  const createdThisTurn = new Set<number>();
  const countedPowerActivations = new Set<number>();
  let iterations = 0;
  const resolveGroups = (initialGroups: MatchGroup[], initialForced: Cell[]) => {
  let groups = initialGroups;
  let forced = initialForced;
  while ((groups.length || forced.length) && iterations++ < 50) {
    // All spread decisions in this clear wave use the terrain as it stood
    // before any match or power in the wave fired.
    const wetBefore = condensationEnabled && state.condensation ? copyMask(state.condensation.wet) : undefined;
    const crustBefore = state.condensation ? copyCrust(state.crust) : undefined;
    const relaysHit = new Set<number>();
    const groupHits = new Map<number, Set<number>>();
    const hitRelay = (cell: Cell) => {
      state.relays?.forEach((relay, index) => {
        if (!mountRelayEnabled(state.mountStage, index) || (relay.open && !relay.reversible)) return;
        if (!relay.inputs) {
          if (sameCell(cell, relay.switch)) relaysHit.add(index);
          return;
        }
        const input = relay.inputs.findIndex(endpoint => sameCell(cell, endpoint));
        if (input < 0) return;
        const hits = groupHits.get(index) ?? new Set<number>();
        hits.add(input);
        groupHits.set(index, hits);
      });
    };
    const wasWet = (cell: Cell) => Boolean(wetBefore?.[cell.row]?.[cell.col]);
    const removal = new Map<string, Cell>();
    const collections: NonNullable<TurnStep["collections"]> = [];
    for (const group of groups) for (const cell of group.cells) {
      removal.set(key(cell), cell);
      const tile = at(board, cell);
      if (state.molochMark && tile?.kind === "mark" && !matchedMarks.has(tile.id)) {
        matchedMarks.add(tile.id);
        stats.marksMatched!++;
      }
    }
    for (const cell of forced) removal.set(key(cell), cell);
    if (groups.length) for (const component of matchComponents(groups)) {
      const cells = [...new Map(component.flatMap(group => group.cells).map(cell => [key(cell), cell])).values()];
      const lines = component.filter(group => group.kind !== "square");
      const five = lines.find(group => group.cells.length >= 5);
      const intersection = crossIntersection(component);
      const four = lines.find(group => group.cells.length >= 4);
      const square = component.find(group => group.kind === "square");
      if (!five && !intersection && !four && !square) continue;
      const firstWave = iterations === 1;
      const line = lines.reduce<MatchGroup | undefined>((longest, group) => !longest || group.cells.length > longest.cells.length ? group : longest, undefined);
      const center = line?.cells[Math.floor((line.cells.length - 1) / 2)] ?? square?.cells[0];
      const power = five && state.unlocked.includes("prism") ? "prism"
        : intersection && state.unlocked.includes("flywheel") ? "flywheel"
        : four ? "jet" : square ? "scarab" : undefined;
      if (!power) continue;
      const anchors = power === "scarab" ? component.filter(group => group.kind === "square").flatMap(group => group.cells) : cells;
      const origin = [firstWave ? to : undefined, firstWave ? from : undefined, intersection, center, ...anchors].find(cell => cell && anchors.some(member => key(member) === key(cell)) && isSymbol(at(board, cell)))!;
      const tile = at(board, origin)!;
      if (power === "jet" && four?.kind !== "square") tile.jet = four?.kind;
      else if (power !== "jet") tile.power = power;
      stabilizeGlitch(tile, origin, collections);
      delete tile.cycleBaseKind;
      createdThisTurn.add(tile.id);
      powersCreated.push({ cell: origin, power });
      stats.powersCreated[power] = (stats.powersCreated[power] ?? 0) + 1;
      if (tile.jet) jetsCreated.push(origin);
    }
    // A freshly created power is visible in this step but cannot detonate this turn.
    const protectedCells = new Set<string>();
    for (let row = 0; row < BOARD_SIZE; row++) for (let col = 0; col < BOARD_SIZE; col++) {
      const tile = board[row][col];
      if (tile && createdThisTurn.has(tile.id)) protectedCells.add(key({ row, col }));
    }
    const fired = new Set<number>();
    const jets: TurnStep["jets"] = [];
    const effects: NonNullable<TurnStep["effects"]> = [];
    const sequence: NonNullable<TurnStep["sequence"]> = [];
    type DamageEvent = { kind: "match" | "power" | "prism"; clears: Map<string, Cell>; adjacency: Map<string, Cell>; direct: Map<string, Cell>; wetTargets: Map<string, Cell>; eligibleWetTargets: Map<string, Cell>; wetOrigin: boolean; after: number; firstImpact?: Map<string, number> };
    const events: DamageEvent[] = [];
    // Only the powers explicitly created by this Prism combo inherit its water.
    const wetPrismCopies = new Set<number>();
    const poweredMarks = new Set<number>();
    const newEvent = (kind: DamageEvent["kind"]): DamageEvent => { const event = { kind, clears: new Map<string, Cell>(), adjacency: new Map<string, Cell>(), direct: new Map<string, Cell>(), wetTargets: new Map<string, Cell>(), eligibleWetTargets: new Map<string, Cell>(), wetOrigin: false, after: -1 }; events.push(event); return event; };
    const claimed = new Set<string>();
    const claim = (cell: Cell, event: DamageEvent) => {
      const tile = at(board, cell);
      if (!isSymbol(tile) || protectedCells.has(key(cell)) || claimed.has(key(cell))) return;
      claimed.add(key(cell)); event.clears.set(key(cell), cell);
    };
    if (bomb && iterations === 1) {
      hitRelay(from);
      const event = newEvent("power");
      event.direct.set(key(from), from);
      if (!state.crust[from.row][from.col] && !isPod(at(board, from))) claim(from, event);
    }
    for (const component of matchComponents(groups)) {
      const event = newEvent("match");
      event.wetOrigin = component.some(group => group.cells.some(wasWet));
      for (const cell of component.flatMap(group => group.cells)) {
        hitRelay(cell);
        event.adjacency.set(key(cell), cell);
        claim(cell, event);
      }
    }
    const fireJet = (cell: Cell, direction: Direction) => { jets.push({ cell, direction }); sequence.push({ kind: "jet", index: jets.length - 1 }); };
    const fireEffect = (effect: NonNullable<TurnStep["effects"]>[number]) => { effects.push(effect); sequence.push({ kind: "effect", index: effects.length - 1 }); };
    const queue: Cell[] = [...removal.values()];
    const addHits = (hits: Cell[], event: DamageEvent, impact?: number) => {
      for (const hit of hits) {
        if (state.relays && !playable(occupancy, hit)) continue;
        hitRelay(hit);
        const hitKey = key(hit);
        const occupant = at(board, hit);
        event.wetTargets.set(hitKey, hit);
        if ((state.crust[hit.row][hit.col] > 0 || isPod(occupant)) && !event.direct.has(hitKey)) {
          event.direct.set(hitKey, hit);
          if (impact !== undefined) (event.firstImpact ??= new Map()).set(hitKey, impact);
        }
        if (isPod(occupant) || isCrate(occupant)) continue;
        if (occupant?.power === "prism" && !selectedPrisms.has(occupant.id)) continue;
        if (!removal.has(hitKey)) removal.set(hitKey, hit);
        claim(hit, event);
        if (occupant?.kind === "mark") poweredMarks.add(occupant.id);
        queue.push(hit);
      }
    };
    const wetJetRay = (origin: Cell, direction: Direction, event: DamageEvent) => {
      // Each side of the beam picks up water independently. A wet net behind
      // the origin cannot coat squares on the opposite side or earlier hits.
      const axis = direction === "row" ? origin.col : origin.row;
      if (event.wetOrigin) event.eligibleWetTargets.set(key(origin), origin);
      for (const step of [-1, 1]) {
        let wet = event.wetOrigin || wasWet(origin);
        for (let n = axis + step; n >= 0 && n < BOARD_SIZE; n += step) {
          const cell = direction === "row" ? { row: origin.row, col: n } : { row: n, col: origin.col };
          if (!playable(occupancy, cell)) continue;
          if (wasWet(cell)) wet = true;
          if (wet) event.eligibleWetTargets.set(key(cell), cell);
        }
      }
    };
    if (iterations === 1 && swappedTwoPowers) {
      const left = at(board, from)!; const right = at(board, to)!;
      const comboName = [left.power ?? "jet", right.power ?? "jet"].sort().join("+");
      stats.combinations[comboName] = (stats.combinations[comboName] ?? 0) + 1;
      for (const tile of [left, right]) {
        const power = tile.power ?? "jet";
        stats.powersActivated[power] = (stats.powersActivated[power] ?? 0) + 1;
      }
      countedPowerActivations.add(left.id); countedPowerActivations.add(right.id);
      hitRelay(from);
      hitRelay(to);
      fired.add(left.id); fired.add(right.id);
      const event = newEvent("power");
      event.wetOrigin = wasWet(from) || wasWet(to) || carriedWetPowers.has(left.id) || carriedWetPowers.has(right.id);
      if (event.wetOrigin) { event.wetTargets.set(key(from), from); event.wetTargets.set(key(to), to); }
      if (!((left.power === "prism") !== (right.power === "prism"))) {
        event.clears.set(key(from), from); event.clears.set(key(to), to);
      }
      if (left.power === "prism" && right.power === "prism") {
        event.kind = "prism";
        addHits(Array.from({ length: BOARD_SIZE * BOARD_SIZE }, (_, n) => ({ row: Math.floor(n / BOARD_SIZE), col: n % BOARD_SIZE })).filter(cell => playable(state.mask, cell)), event);
        fireEffect({ cell: to, power: "prism", targets: [...removal.values()] });
      } else if (left.power === "prism" || right.power === "prism") {
        const partner = left.power === "prism" ? right : left;
        if (event.wetOrigin) wetPrismCopies.add(partner.id);
        const beforeMatch = left.power === "prism" ? swappedTo : swappedFrom;
        const target = beforeMatch.kind as SymbolKind;
        const convertedTo = partner.jet ? "jet" : partner.power === "scarab" ? "scarab" : "flywheel";
        const hits = board.flatMap((row, r) => row.flatMap((tile, c) => isSymbol(tile) && tile.kind === target ? [{ row: r, col: c }] : []));
        for (const hit of hits) event.wetTargets.set(key(hit), hit);
        for (const cell of hits) {
          const tile = at(board, cell)!;
          stabilizeGlitch(tile, cell, collections);
          delete tile.cycleBaseKind;
          if (event.wetOrigin) wetPrismCopies.add(tile.id);
          convertedOriginals.set(tile.id, tile.kind as SymbolKind);
          if (partner.jet) tile.jet = partner.jet;
          else tile.power = convertedTo === "scarab" ? "scarab" : "flywheel";
        }
        // This snapshot lets the rainbow rays visibly turn symbols into powers
        // before any of the copied powers fire in the following clear step.
        record("convert", hits, [], [{ cell: left.power === "prism" ? from : to, power: "prism", targets: hits, selected: target,
          convertedTo }], [], [], [], [], [], collections);
        collections.length = 0;
        // Conversion is not a power hit. The copied powers each make their own event.
        for (const hit of hits) { if (!removal.has(key(hit))) removal.set(key(hit), hit); queue.push(hit); }
        fired.delete(partner.id); // The original partner joins the same chain.
      } else if (scarabSwap) {
        const origin = left.power === "scarab" ? from : to;
        const partner = left.power === "scarab" ? right : left;
        const unavailable = (cell: Cell) => removal.has(key(cell)) || protectedCells.has(key(cell));
        if (partner.power === "scarab" && state.pairedScarabs) {
          const reserved = new Set([key(from), key(to)]);
          const blocked = (cell: Cell) => reserved.has(key(cell)) || unavailable(cell) || !playable(occupancy, cell);
          const available = board.flatMap((row, r) => row.map((_, c) => ({ row: r, col: c })))
            .filter(cell => !blocked(cell) && scarabTargetEligible(state, cell)).length;
          const pickHalf = (cell: Cell, count: number) => {
            const targets = count ? scarabTargets(state, cell, blocked, undefined, Math.min(count, 3)) : [];
            for (const target of targets) reserved.add(key(target));
            return targets;
          };
          const first = pickHalf(from, Math.ceil(available / 2));
          const second = pickHalf(to, Math.floor(available / 2));
          for (const [index, target] of first.entries()) {
            const other = second[index];
            fireEffect({ cell: from, power: "scarab", targets: [target], paired: { cell: to, target: other } });
            addHits(other ? [target, other] : [target], event, sequence.length - 1);
          }
        } else if (partner.power === "scarab") {
          const landings = scarabTargets(state, origin, unavailable, partner.jet);
          const reserved = new Set(landings.map(key));
          const otherLandings = scarabTargets(state, to, cell => unavailable(cell) || reserved.has(key(cell)));
          fireEffect({ cell: origin, power: "scarab", targets: landings });
          fireEffect({ cell: to, power: "scarab", targets: otherLandings });
          addHits([...landings, ...otherLandings], event);
        } else for (const landing of scarabTargets(state, origin, unavailable, partner.jet)) {
          const carried = partner.jet ?? "flywheel";
          fireEffect({ cell: origin, power: "scarab", targets: [landing], carried });
          if (partner.jet) {
            fireJet(landing, partner.jet);
            wetJetRay(landing, partner.jet, event);
            addHits(jetCells(landing, partner.jet, state.mask), event, sequence.length - 1);
          } else {
            const hits = area(landing, 1, state.mask);
            fireEffect({ cell: landing, power: "flywheel", targets: hits });
            addHits(hits, event, sequence.length - 1);
          }
        }
        // One damage event deduplicates overlapping landings. Each obstacle reveals at its first impact.
      } else if (left.power === "flywheel" && right.power === "flywheel") {
        const hits = area(to, 2, state.mask); fireEffect({ cell: to, power: "flywheel", targets: hits }); addHits(hits, event);
      } else if (left.power === "flywheel" || right.power === "flywheel") {
        const beams: { cell: Cell; direction: Direction }[] = [];
        const hits = [-1, 0, 1].flatMap(offset => {
          const row = Math.max(0, Math.min(BOARD_SIZE - 1, to.row + offset));
          const col = Math.max(0, Math.min(BOARD_SIZE - 1, to.col + offset));
          beams.push({ cell: { row, col: to.col }, direction: "row" }, { cell: { row: to.row, col }, direction: "column" });
          return [...jetCells({ row, col: to.col }, "row", state.mask), ...jetCells({ row: to.row, col }, "column", state.mask)];
        });
        fireEffect({ cell: to, power: "flywheel", targets: hits });
        beams.forEach(beam => { fireJet(beam.cell, beam.direction); wetJetRay(beam.cell, beam.direction, event); }); addHits(hits, event);
      } else {
        for (const direction of ["row", "column"] as const) { fireJet(to, direction); wetJetRay(to, direction, event); addHits(jetCells(to, direction, state.mask), event); }
      }
      event.after = sequence.length - 1;
    }
    let head = 0;
    while (head < queue.length) {
      const cell = queue[head++]; const tile = at(board, cell);
      if (!tile || !isSpecial(tile) || fired.has(tile.id) || protectedCells.has(key(cell)) || tile.power === "prism" && !selectedPrisms.has(tile.id)) continue;
      fired.add(tile.id);
      hitRelay(cell);
      if (!countedPowerActivations.has(tile.id)) {
        const power = tile.power ?? "jet";
        stats.powersActivated[power] = (stats.powersActivated[power] ?? 0) + 1;
        countedPowerActivations.add(tile.id);
      }
      const event = newEvent(tile.power === "prism" ? "prism" : "power");
      event.wetOrigin = wasWet(cell) || carriedWetPowers.has(tile.id) || wetPrismCopies.has(tile.id);
      event.clears.set(key(cell), cell);
      if (convertedOriginals.get(tile.id) === "mark") poweredMarks.add(tile.id);
      if (event.wetOrigin) event.wetTargets.set(key(cell), cell);
      if (tile.jet) { fireJet(cell, tile.jet); wetJetRay(cell, tile.jet, event); addHits(jetCells(cell, tile.jet, previous.mask), event); }
      if (tile.power === "flywheel") { const hits = area(cell, 1, state.mask); fireEffect({ cell, power: "flywheel", targets: hits, converted: convertedOriginals.has(tile.id) }); addHits(hits, event); }
      if (tile.power === "scarab") {
        const hits = scarabTargets(state, cell, target => protectedCells.has(key(target)) || removal.has(key(target)));
        fireEffect({ cell, power: "scarab", targets: hits,
          ...(convertedOriginals.has(tile.id) ? { converted: true } : {}) });
        addHits(hits, event);
      }
      if (tile.power === "prism") {
        const target = !direct && iterations === 1 && activated.some(member => key(member) === key(cell))
          ? key(cell) === key(from) && isSymbol(swappedTo) ? swappedTo.kind
            : key(cell) === key(to) && isSymbol(swappedFrom) ? swappedFrom.kind : undefined
          : undefined;
        const selected = target ?? selectedKind(board, state.symbols);
        const hits = board.flatMap((row, r) => row.flatMap((piece, c) => isSymbol(piece) && piece.kind === selected ? [{ row: r, col: c }] : []));
        fireEffect({ cell, power: "prism", targets: hits, selected }); addHits(hits, event);
      }
      event.after = sequence.length - 1;
    }
    const crustHits = new Map<string, Cell>();
    const podHits = new Map<string, Cell>();
    const podEvents: NonNullable<TurnStep["podEvents"]> = [];
    const openedPods: Cell[] = [];
    const crustEvents: NonNullable<TurnStep["crustEvents"]> = [];
    const spread: Cell[] = [];
    const freedByWetEvent = new Map<(typeof events)[number], Cell[]>();
    const collectObstacleHit = <Hit extends { cell: Cell }>(byImpact: Map<number, Hit[]>, event: DamageEvent, hit: Hit) => {
      const after = event.firstImpact?.get(key(hit.cell)) ?? event.after;
      const hits = byImpact.get(after);
      if (hits) hits.push(hit);
      else byImpact.set(after, [hit]);
    };
    for (const event of events) {
      const candidates = new Map(event.direct);
      if (event.kind === "match" || event.kind === "prism") for (const cell of (event.kind === "match" ? event.adjacency : event.clears).values()) {
        // A Prism's cleared normal symbols crack neighboring salt just like a
        // match. Its own origin and any converted powers do not radiate hits.
        if (event.kind === "prism" && !isSymbol(at(board, cell))) continue;
        for (const neighbor of orthogonal(cell)) if (state.crust[neighbor.row][neighbor.col] > 0) candidates.set(key(neighbor), neighbor);
      }
      const saltByImpact = new Map<number, NonNullable<TurnStep["crustEvents"]>[number]["hits"]>();
      for (const cell of candidates.values()) if (state.crust[cell.row][cell.col] > 0) {
        state.crust[cell.row][cell.col]--;
        const cursed = state.curseIce?.[cell.row][cell.col];
        if (!cursed) stats.saltHits++;
        crustHits.set(key(cell), cell);
        collectObstacleHit(saltByImpact, event, { cell: { ...cell }, hp: state.crust[cell.row][cell.col] });
        if (state.crust[cell.row][cell.col] === 0) {
          if (cursed) {
            state.curseIce![cell.row][cell.col] = false;
            continue;
          }
          stats.saltBlocksBroken++;
          if (event.wetOrigin || event.eligibleWetTargets.has(key(cell))) freedByWetEvent.set(event, [...(state.strictThaw ? [] : freedByWetEvent.get(event) ?? []), cell]);
          if ((state.goals.crust ?? 0) > 0) { state.goals.crust!--; collections.push({ cell, kind: "crust" }); }
        }
      }
      for (const [after, hits] of saltByImpact) crustEvents.push({ after, hits });
      const podCandidates = new Map(event.direct);
      if (event.kind === "match" || event.kind === "prism") for (const cell of (event.kind === "match" ? event.adjacency : event.clears).values()) {
        if (event.kind === "prism" && !isSymbol(at(board, cell))) continue;
        for (const neighbor of orthogonal(cell)) if (isPod(at(board, neighbor))) podCandidates.set(key(neighbor), neighbor);
      }
      const podsByImpact = new Map<number, NonNullable<TurnStep["podEvents"]>[number]["hits"]>();
      for (const cell of podCandidates.values()) {
        const tile = at(board, cell);
        if (!isPod(tile)) continue;
        tile!.hp = Math.max(0, (tile!.hp ?? 2) - 1);
        stats.seedpodHits++; podHits.set(key(cell), cell);
        collectObstacleHit(podsByImpact, event, { cell: { ...cell }, hp: tile!.hp, id: tile!.id });
        if (tile!.hp === 0) {
          stats.seedpodsOpened++;
          if ((state.goals.seedpod ?? 0) > 0) { state.goals.seedpod!--; collections.push({ cell, kind: "seedpod" }); }
          board[cell.row][cell.col] = null; openedPods.push(cell);
        }
      }
      for (const [after, hits] of podsByImpact) podEvents.push({ after, hits });
    }
    // Resolve salt first. A power that strikes salt cracks it, but cannot wet
    // the net underneath in the same clear wave, even if another power also hits.
    // Origins and beam pickup use the pre-wave snapshot, so newly wet cells cannot
    // propagate again until a later cascade wave.
    if (condensationEnabled && state.condensation) for (const event of events) {
      const targets = event.kind === "match" ? event.adjacency : event.wetTargets.size ? event.wetTargets : event.clears;
      const eligible = event.wetOrigin ? targets.values() : event.eligibleWetTargets.values();
      for (const cell of [...eligible, ...(freedByWetEvent.get(event) ?? [])]) if (state.condensation.collectors[cell.row][cell.col] && !state.condensation.wet[cell.row][cell.col] && state.crust[cell.row][cell.col] === 0 && ((!state.strictThaw && event.kind === "match") || crustBefore?.[cell.row]?.[cell.col] === 0)) {
        state.condensation.wet[cell.row][cell.col] = true;
        spread.push(cell);
        if ((state.goals.condensation ?? 0) > 0) { state.goals.condensation!--; collections.push({ cell, kind: "condensation" }); }
      }
    }
    const removed: Cell[] = [];
    const markLossBefore = stats.markPointsLost ?? 0;
    let penaltyCandidates = 0;
    const curseIceCreated: Cell[] = [];
    for (const cell of removal.values()) {
      if (protectedCells.has(key(cell))) continue;
      const tile = at(board, cell);
      if (!tile) continue;
      if (bomb && iterations === 1 && key(cell) === key(from) && (previous.crust[from.row][from.col] > 0 || isPod(tile))) continue;
      if (tile.power === "prism" && !selectedPrisms.has(tile.id)) continue;
      if (isCrate(tile) || isPod(tile)) continue;
      stabilizeGlitch(tile, cell, collections);
      const collected = convertedOriginals.get(tile.id) ?? (isSymbol(tile) ? tile.kind : undefined);
      stats.tilesCleared++;
      if (state.molochMark && collected === "mark" && poweredMarks.has(tile.id)
        && !matchedMarks.has(tile.id) && !clearedMarks.has(tile.id)) {
        clearedMarks.add(tile.id);
        stats.marksPowerCleared!++;
        penaltyCandidates++;
        if (state.molochMark.profile.freezeOnPower) curseIceCreated.push({ ...cell });
      }
      if (collected) stats.symbolsCleared[collected] = (stats.symbolsCleared[collected] ?? 0) + 1;
      if (collected && collected in state.goals) {
        const goal = collected as GoalKind;
        if ((state.goals[goal] ?? 0) > 0) { state.goals[goal]!--; collections.push({ cell, kind: goal }); }
      }
      if (collected === state.chargeSymbol) state.keeperCharge++;
      convertedOriginals.delete(tile.id);
      board[cell.row][cell.col] = null; cleared.set(key(cell), cell); removed.push(cell);
    }
    const markLosses: MarkLosses = {};
    while (penaltyCandidates-- > 0 && (stats.markPointsLost ?? 0) < 2) {
      const goal = loseMarkPoint(state.goals, state.molochMark!.targets, previous.goals, lostProgress);
      if (goal) {
        stats.markPointsLost!++;
        markLosses[goal] = (markLosses[goal] ?? 0) + 1;
      }
    }
    // Apply after all impacts and wetting in this wave. A later wave can
    // break this ice, and an already wet collector stays wet below it.
    if (curseIceCreated.length) {
      const curseIce = state.curseIce ??= state.mask.map(row => row.map(() => false));
      for (const { row, col } of curseIceCreated) {
        curseIce[row][col] = true;
        state.crust[row][col] = 1;
      }
    }
    const relaysOpened: number[] = [];
    const relayChanges: RelayChange[] = [];
    state.relays?.forEach((relay, index) => {
      if (relaysHit.has(index)) {
        relay.open = true;
        relaysOpened.push(index);
        return;
      }
      const hits = groupHits.get(index);
      if (!hits || !relay.lit) return;
      const before = relay.lit;
      const after = before.map((lit, input) => hits.has(input) ? relay.mode === "xor" || relay.reversible ? !lit : true : lit);
      const changedInputs = after.flatMap((lit, input) => lit !== before[input] ? [input] : []);
      const litCount = after.filter(Boolean).length;
      relay.lit = after;
      const signal = relay.mode === "and" ? litCount === after.length : relay.mode === "or" ? litCount > 0 : litCount === 1;
      if (relay.reversible) relay.requestedOpen = signal;
      else if (signal) { relay.open = true; relaysOpened.push(index); }
      if (changedInputs.length) relayChanges.push({ index, changedInputs });
    });
    const { opened, closed } = syncReversibleRelays(board, state.relays, state.curseIce);
    relaysOpened.push(...opened);
    if (relaysOpened.length || closed.length) occupancy = occupancyMask(state.mask, state.relays);
    record("clear", [...removed, ...openedPods], jets, effects, sequence, [...crustHits.values()], crustEvents, [...podHits.values()], podEvents, collections, spread);
    if (curseIceCreated.length) steps[steps.length - 1].curseIceCreated = curseIceCreated;
    const markLoss = (stats.markPointsLost ?? 0) - markLossBefore;
    if (markLoss) Object.assign(steps[steps.length - 1], { markPointsLost: markLoss, markLosses });
    if (relaysOpened.length) steps[steps.length - 1].relaysOpened = relaysOpened;
    if (closed.length) steps[steps.length - 1].relaysClosed = closed;
    if (relayChanges.length) steps[steps.length - 1].relayChanges = relayChanges;
    settleAndRecord("fall");
    deliverAtExits();
    groups = matches(board, state.squareMatches); forced = [];
  }
  };
  // Cargo exits at every bottom edge of the authored board mask. Salt is
  // support, not an exit: a crate resting on it waits until it is broken.
  function deliverAtExits() {
    for (let deliveryRound = 0; deliveryRound < BOARD_SIZE; deliveryRound++) {
      const deliveries: { cell: Cell; id: number }[] = [];
      const credits: NonNullable<TurnStep["collections"]> = [];
      for (let row = 0; row < BOARD_SIZE; row++) for (let col = 0; col < BOARD_SIZE; col++) {
        const cell = { row, col }, cargo = board[row][col];
        if (!isCrate(cargo) || playable(exitMask, { row: row + 1, col })) continue;
        deliveries.push({ cell, id: cargo!.id }); board[row][col] = null;
        stats.cratesDelivered++;
        if ((state.goals.crate ?? 0) > 0) { state.goals.crate!--; credits.push({ cell, kind: "crate" }); }
      }
      if (!deliveries.length) break;
      settleAndRecord("deliver", deliveries.map(item => item.cell), credits);
      steps[steps.length - 1].deliveries = deliveries;
      settleAndRecord("fall");
    }
  }
  const refillBoard = () => {
    const result = fill(board, occupancy, state.seed, state.nextId, false, state.symbols, state.crust, state.symbolCycle, state.squareMatches, heldGateCells(state.relays));
    if (state.molochMark && !result.shuffled) {
      stats.marksSpawned! += placeMarks(state.molochMark, board, state.crust, occupancy, state.mountStage, !!state.squareMatches, state.nextId);
    }
    return result;
  };
  resolveGroups(initial, bomb ? [from] : activated);
  let refill = refillBoard();
  state.seed = refill.seed; state.nextId = refill.nextId;
  record(refill.shuffled ? "shuffle" : "refill");
  let refillShuffled = refill.shuffled;
  const routes = state.currents ?? (state.current ? [{id:"main",closure:"loop" as const,cells:state.current}] : []);
  const activeRoutes = routes.filter(route => !route.cells.some(cell => !playable(occupancy, cell) || state.crust[cell.row][cell.col] > 0));
  if (action.kind === "swap" && activeRoutes.length) {
    const before = copy(board), motions: CurrentMotion[] = [];
    for (const route of activeRoutes) route.cells.forEach((from,index) => {
      const to = route.cells[(index+1)%route.cells.length], tile = before[from.row][from.col];
      board[to.row][to.col] = tile && {...tile};
      if (tile) motions.push({routeId:route.id,tileId:tile.id,from:{...from},to:{...to},...(index===route.cells.length-1 && route.closure==="edgeWrap" ? {wrap:{entry:route.entry,exit:route.exit}} : {})});
    });
    record("current", activeRoutes.flatMap(route=>route.cells));
    steps[steps.length-1].currentMotions = motions;
    steps[steps.length-1].currentRouteIds = activeRoutes.map(route=>route.id);
    const currentGroups = matches(board, state.squareMatches);
    if (currentGroups.length) {
      resolveGroups(currentGroups, []);
      refill = refillBoard();
      state.seed = refill.seed; state.nextId = refill.nextId;
      record(refill.shuffled ? "shuffle" : "refill");
      refillShuffled ||= refill.shuffled;
    } else {
      // A carried crate can reach a bottom exit without making a match.
      const beforeDelivery = steps.length;
      deliverAtExits();
      const deliveryGroups = matches(board, state.squareMatches);
      if (deliveryGroups.length) resolveGroups(deliveryGroups, []);
      if (deliveryGroups.length || (state.squareMatches && steps.length > beforeDelivery)) {
        refill = refillBoard();
        state.seed = refill.seed; state.nextId = refill.nextId;
        record(refill.shuffled ? "shuffle" : "refill");
        refillShuffled ||= refill.shuffled;
      }
    }
  }
  if (action.kind === "swap" && previous.goals.glitch !== undefined) {
    const transformed: Cell[] = [];
    for (let row = 0; row < BOARD_SIZE; row++) for (let col = 0; col < BOARD_SIZE; col++) {
      const tile = board[row][col];
      if (!tile?.glitchCountdown || !tile.glitchAlternate || isSpecial(tile)) continue;
      if (tile.glitchCountdown > 1) { tile.glitchCountdown--; continue; }
      const oldKind = tile.kind as SymbolKind;
      tile.kind = tile.glitchAlternate;
      tile.glitchAlternate = oldKind;
      tile.glitchCountdown = 3;
      transformed.push({ row, col });
    }
    record("glitch", transformed);
    steps[steps.length - 1].glitchTransformed = transformed;
    const glitchGroups = matches(board, state.squareMatches);
    if (glitchGroups.length) {
      resolveGroups(glitchGroups, []);
      refill = refillBoard();
      state.seed = refill.seed; state.nextId = refill.nextId;
      record(refill.shuffled ? "shuffle" : "refill");
      refillShuffled ||= refill.shuffled;
    }
  }
  if (action.kind === "swap" && state.symbolCycle) {
    const cycle = state.symbolCycle;
    cycle.remaining--;
    const transformed: Cell[] = [];
    if (cycle.remaining === 0) {
      cycle.remaining = cycle.period;
      cycle.alternateActive = !cycle.alternateActive;
      for (let row = 0; row < BOARD_SIZE; row++) for (let col = 0; col < BOARD_SIZE; col++) {
        const tile = board[row][col];
        if (!tile || tile.cycleBaseKind !== cycle.source || isSpecial(tile)) continue;
        tile.kind = cycle.alternateActive ? cycle.alternate : cycle.source;
        transformed.push({ row, col });
      }
    }
    record("symbolCycle", transformed);
    steps[steps.length - 1].transformedCells = transformed;
    if (transformed.length) {
      const cycleGroups = matches(board, state.squareMatches);
      if (cycleGroups.length) {
        resolveGroups(cycleGroups, []);
        refill = refillBoard();
        state.seed = refill.seed; state.nextId = refill.nextId;
        record(refill.shuffled ? "shuffle" : "refill");
        refillShuffled ||= refill.shuffled;
      }
    }
  }
  if (state.keeperCharge >= state.keeperTarget) {
    const positions: Cell[] = [];
    for (let row = 0; row < BOARD_SIZE; row++) for (let col = 0; col < BOARD_SIZE; col++) if (isSymbol(board[row][col]) && board[row][col]?.kind !== "mark" && !board[row][col]?.glitchCountdown) positions.push({ row, col });
    if (positions.length >= state.grantCount) {
      for (let index = 0; index < state.grantCount; index++) {
        const [next, roll] = random(state.seed); state.seed = next;
        const cell = positions.splice(Math.floor(roll * positions.length), 1)[0];
        delete board[cell.row][cell.col]!.cycleBaseKind;
        if (state.grantedPower === "flywheels") board[cell.row][cell.col]!.power = "flywheel";
        else if (state.grantedPower === "prism") board[cell.row][cell.col]!.power = "prism";
        else board[cell.row][cell.col]!.jet = state.grantedJetDirection ?? (index === 0 ? "row" : "column");
        keeperJets.push(cell);
      }
      state.keeperFired = true; state.keeperCharge = 0; stats.companionGrants++; record("keeper", keeperJets);
    }
  }
  const authoredCrust = state.mountStage?.kind === "heart" && state.curseIce
    ? state.crust.map((row, r) => row.map((hp, c) => state.curseIce![r][c] ? 0 : hp))
    : state.crust;
  const nextStage = advanceMountStage(state.mountStage, authoredCrust, state.relays);
  if (nextStage) {
    const from = state.mountStage!;
    state.mountStage = nextStage;
    const revealed = nextStage.kind === "heart" && nextStage.phase === "restore" ? nextStage.chamber : [];
    if (revealed.length) {
      state.mask = copyMask(state.mask);
      for (const cell of revealed) state.mask[cell.row][cell.col] = true;
      occupancy = occupancyMask(state.mask, state.relays);
      // Continue the existing RNG stream and leave every pre-existing tile in place.
      // A newly seeded tile must not create a free collection wave.
      for (const cell of revealed) {
        const [seed, roll] = random(state.seed);
        state.seed = seed;
        const offset = Math.floor(roll * state.symbols.length);
        const id = state.nextId++;
        for (let i = 0; i < state.symbols.length; i++) {
          const kind = state.symbols[(offset + i) % state.symbols.length];
          board[cell.row][cell.col] = cycleTile(id, kind, state.symbolCycle);
          if (!makesMatch(board, cell, !!state.squareMatches)) break;
          if (i === state.symbols.length - 1) {
            board[cell.row][cell.col] = { id, kind, jet: "row" };
          }
        }
      }
    }
    if (state.moves > 0 && !hasLegalMove(board, state.squareMatches)) {
      const rescue = board.flat().find(tile => isSymbol(tile) && !tile.glitchCountdown);
      if (rescue) { rescue.jet = "row"; delete rescue.cycleBaseKind; }
    }
    record("stageChange", revealed);
    steps[steps.length - 1].mountStageChange = { from, to: nextStage };
  }
  state.status = mountStageComplete(state.mountStage) && Object.values(state.goals).every(value => value === 0)
    ? "won" : state.moves === 0 ? "lost" : "playing";
  let shuffled = refillShuffled;
  if (state.status === "playing" && !hasLegalMove(board, state.squareMatches)) {
    const fresh = newBoard(state.seed, state.nextId, occupancy, state.symbols, state.crust, board, state.symbolCycle, state.squareMatches, heldGateCells(state.relays));
    state.board = fresh.board; state.seed = fresh.seed; state.nextId = fresh.nextId; shuffled = true;
    stats.reshuffles++;
    steps.push({ kind: "shuffle", board: copy(state.board), crust: copyCrust(state.crust), ...(state.mountStage ? { mountStage: state.mountStage, mask: copyMask(state.mask) } : {}), ...(state.relays ? { relays: state.relays.map(copyRelay) } : {}), ...(state.symbolCycle ? { symbolCycle: { ...state.symbolCycle } } : {}), cells: [], jets: [], goals: { ...state.goals }, keeperCharge: state.keeperCharge });
  }
  if (refillShuffled) stats.reshuffles++;
  return { state, valid: true, cleared: [...cleared.values()], jetsCreated, powersCreated, keeperJets, shuffled, steps, stats };
}

export function coinReward(moves: number): number { return 20 + Math.max(0, moves) * 3; }

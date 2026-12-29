const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, filename);

const { createPuzzle, playTurn, resolveAction } = require('../src/game/core.ts');
const { crateExitCells } = require('../src/game/crateExits.ts');
const { LEVEL_ORDER } = require('../src/game/levels.ts');
const { CROSSED_RELAY_LEVEL, RELAY_LEVEL, SIX_RELAY_LEVEL } = require('../src/game/experiments/relay.ts');

const cell = (row, col) => ({ row: row - 1, col: col - 1 });
const tileAt = (state, { row, col }) => state.board[row][col];
const { switch: switchCell, gate } = RELAY_LEVEL.relays[0];
const cargoStart = cell(6, 7);
const crateExit = cell(9, 7);
const opens = turn => turn.steps.filter(step => step.relaysOpened);
const roundTrip = value => JSON.parse(JSON.stringify(value));

assert(!LEVEL_ORDER.includes(RELAY_LEVEL.id));
const start = createPuzzle(RELAY_LEVEL);
assert.deepEqual(start.relays, [{ ...RELAY_LEVEL.relays[0], open: false }]);
assert.notStrictEqual(start.relays[0].gate, RELAY_LEVEL.relays[0].gate);
assert(start.mask.flat().every(Boolean));
assert.equal(tileAt(start, gate), null);
assert(tileAt(start, cell(8, 7)));
assert(tileAt(start, crateExit));
assert(!crateExitCells(start.mask).some(exit => exit.row === cargoStart.row && exit.col === cargoStart.col));
assert.throws(() => createPuzzle({ ...RELAY_LEVEL, relays: [{ switch: switchCell, gate: switchCell }] }), /Relay needs/);
assert.throws(() => createPuzzle({ ...RELAY_LEVEL, crates: [gate] }), /Relay gate overlaps/);

const route = [
  [cell(2, 3), cell(3, 3)],
  [cell(8, 8), cell(9, 8)],
  [cell(9, 5), cell(9, 6)],
];
const cargoId = tileAt(start, cargoStart).id;
let puzzle = start;
for (const [index, pair] of route.entries()) {
  const turn = playTurn(puzzle, ...pair);
  assert(turn.valid);
  assert.equal(turn.state.moves, puzzle.moves - 1);
  assert.deepEqual(roundTrip(turn), roundTrip(playTurn(roundTrip(puzzle), ...pair)), 'serialized relay replays with the same RNG and snapshots');
  assert.equal(opens(turn).length, index === 0 ? 1 : 0);
  assert(turn.state.relays[0].open);
  assert.equal(turn.stats.cratesDelivered, index === route.length - 1 ? 1 : 0);
  if (index === 0) {
    const [swap, clear, fall] = turn.steps;
    assert.equal(swap.relays[0].open, false);
    assert.equal(clear.relays[0].open, true);
    assert(clear.cells.some(hit => hit.row === switchCell.row && hit.col === switchCell.col));
    assert.equal(tileAt(clear, cargoStart).id, cargoId);
    assert.equal(tileAt(fall, gate).id, cargoId);
    assert.notStrictEqual(clear.relays, fall.relays);
    assert.notStrictEqual(clear.relays[0].gate, turn.state.relays[0].gate);
    assert.equal(start.relays[0].open, false);
    assert.equal(tileAt(start, gate), null);
  }
  if (index === route.length - 1) {
    const delivery = turn.steps.find(step => step.kind === 'deliver');
    assert.deepEqual(delivery.deliveries, [{ cell: crateExit, id: cargoId }]);
    assert.equal(delivery.goals.crate, 0);
  }
  puzzle = turn.state;
}
assert.equal(puzzle.status, 'won');
assert.equal(puzzle.moves, start.moves - 3);

function fixture(level = RELAY_LEVEL) {
  const state = createPuzzle(level);
  // A settled pattern with no matches or legal swaps by itself.
  for (let row = 0; row < 9; row++) for (let col = 0; col < 9; col++) {
    const tile = state.board[row][col];
    if (tile && tile.kind !== 'crate') tile.kind = state.symbols[(row + col * 2) % state.symbols.length];
  }
  return state;
}

const square = fixture();
tileAt(square, cell(2, 3)).kind = 'gear';
tileAt(square, switchCell).kind = 'water';
for (const member of [cell(3, 4), cell(4, 3), cell(4, 4)]) tileAt(square, member).kind = 'gear';
const retained = playTurn(square, cell(2, 3), switchCell);
assert.deepEqual(retained.powersCreated, [{ cell: switchCell, power: 'scarab' }]);
assert.equal(opens(retained).length, 1);
assert.equal(tileAt(opens(retained)[0], switchCell).power, 'scarab');
assert(!opens(retained)[0].cells.some(hit => hit.row === switchCell.row && hit.col === switchCell.col));

assert.equal(playTurn(start, gate, cell(7, 8)).valid, false);
assert.equal(resolveAction(start, { kind: 'freeSwap', from: cell(7, 8), to: gate }).valid, false);
assert.equal(resolveAction(start, { kind: 'tileBomb', target: gate }).valid, false);

const adjacent = fixture();
tileAt(adjacent, cell(3, 2)).jet = 'column';
const adjacentHit = playTurn(adjacent, cell(3, 2), cell(3, 2));
assert(adjacentHit.valid);
assert.equal(opens(adjacentHit).length, 0);
assert.equal(adjacentHit.state.relays[0].open, false);
assert(adjacentHit.steps.every(step => tileAt(step, gate) === null));
assert.equal(tileAt(adjacentHit.state, cargoStart).id, cargoId);
assert.equal(adjacentHit.stats.cratesDelivered, 0);

const support = fixture();
tileAt(support, cell(1, 7)).jet = 'column';
const swept = playTurn(support, cell(1, 7), cell(1, 7));
assert.equal(tileAt(swept.steps.find(step => step.kind === 'fall'), crateExit), null);
assert.equal(tileAt(swept.state, cargoStart).id, cargoId);
assert.equal(swept.stats.cratesDelivered, 0);
assert(swept.steps.every(step => tileAt(step, gate) === null));

const movement = fixture();
const freeSwap = resolveAction(movement, { kind: 'freeSwap', from: switchCell, to: cell(3, 2) });
assert(freeSwap.valid);
assert.notEqual(tileAt(freeSwap.state, switchCell).id, tileAt(movement, switchCell).id);
assert.equal(freeSwap.state.moves, movement.moves);
assert.equal(freeSwap.state.relays[0].open, false);
assert(freeSwap.shuffled, 'dead board triggers rescue after the switch tile moves');
assert.equal(tileAt(freeSwap.state, gate), null);

const overlap = fixture();
tileAt(overlap, cell(3, 2)).jet = 'row';
tileAt(overlap, switchCell).jet = 'column';
const doubleHit = playTurn(overlap, cell(3, 2), switchCell);
assert.equal(opens(doubleHit).length, 1);
assert.equal(doubleHit.stats.combinations['jet+jet'], 1);
assert.deepEqual(opens(doubleHit)[0].jets, [
  { cell: switchCell, direction: 'row' }, { cell: switchCell, direction: 'column' },
]);
assert.equal(doubleHit.state.relays[0].open, true);
assert.equal(doubleHit.stats.cratesDelivered, 0);

const bomb = resolveAction(fixture(), { kind: 'tileBomb', target: switchCell });
assert.equal(opens(bomb).length, 1);
assert.equal(bomb.steps[0].relays[0].open, false);
assert.equal(bomb.state.moves, start.moves);

const prism = fixture();
tileAt(prism, cell(3, 1)).power = 'prism';
tileAt(prism, cell(3, 2)).jet = 'column';
tileAt(prism, switchCell).kind = tileAt(prism, cell(3, 2)).kind;
const conversion = playTurn(prism, cell(3, 1), cell(3, 2));
const convert = conversion.steps.find(step => step.kind === 'convert');
assert.equal(tileAt(convert, switchCell).jet, 'column');
assert.equal(convert.relays[0].open, false, 'Prism conversion alone leaves the gate closed');
assert.equal(opens(conversion).length, 1, 'the copied Jet then strikes the switch');
assert.equal(opens(conversion)[0].kind, 'clear');

const scarab = fixture();
const scarabOrigin = cell(1, 1);
tileAt(scarab, scarabOrigin).power = 'scarab';
scarab.goals.water = 1;
scarab.seed = 1;
for (const tile of scarab.board.flat()) if (tile?.kind === 'water') tile.kind = 'leaf';
tileAt(scarab, switchCell).kind = 'water';
const flight = playTurn(scarab, scarabOrigin, scarabOrigin);
assert.deepEqual(flight.steps.find(step => step.effects?.length).effects[0].targets[0], switchCell);
assert.equal(opens(flight).length, 1);
assert(flight.state.board.flat().some(tile => tile?.id === cargoId));

const current = {
  id: 'gate-row',
  closure: 'edgeWrap',
  entry: 'left',
  exit: 'right',
  cells: Array.from({ length: 9 }, (_, col) => cell(7, col + 1)),
};
const frozen = playTurn({ ...adjacent, currents: [current] }, cell(3, 2), cell(3, 2));
assert(!frozen.steps.some(step => step.kind === 'current'));
assert.equal(tileAt(frozen.state, gate), null);
const phased = playTurn({
  ...start,
  currents: [current],
  symbolCycle: { source: 'leaf', alternate: 'water', period: 3, remaining: 1, alternateActive: false },
  keeperCharge: 1,
  keeperTarget: 1,
}, ...route[0]);
const steps = phased.steps.map(step => step.kind);
assert.equal(phased.state.moves, start.moves - 1);
assert(steps.indexOf('clear') < steps.indexOf('fall'));
assert(steps.indexOf('fall') < steps.indexOf('current'));
assert(steps.indexOf('current') < steps.indexOf('symbolCycle'));
assert(steps.indexOf('symbolCycle') < steps.indexOf('keeper'));
assert.equal(opens(phased).length, 1);
assert.equal(phased.steps.find(step => step.kind === 'current').relays[0].open, true);
assert(!LEVEL_ORDER.includes(CROSSED_RELAY_LEVEL.id));
const crossed = createPuzzle(CROSSED_RELAY_LEVEL);
const closed = [false, false, false];
const openStates = state => state.relays.map(relay => relay.open);
assert.deepEqual(openStates(crossed), closed);
assert(crossed.mask.flat().every(Boolean));
assert(crossed.relays.every(relay => tileAt(crossed, relay.gate) === null));
assert(crossed.relays.every(relay => tileAt(crossed, cell(8, relay.gate.col + 1))));
assert.throws(() => createPuzzle({
  ...CROSSED_RELAY_LEVEL,
  relays: [CROSSED_RELAY_LEVEL.relays[0], { ...CROSSED_RELAY_LEVEL.relays[1], gate: CROSSED_RELAY_LEVEL.relays[0].gate }],
}), /Relay needs distinct/);
assert.throws(() => createPuzzle({
  ...CROSSED_RELAY_LEVEL,
  relays: [CROSSED_RELAY_LEVEL.relays[0], { ...CROSSED_RELAY_LEVEL.relays[1], switch: CROSSED_RELAY_LEVEL.relays[0].gate }],
}), /Relay needs distinct/);

const independent = resolveAction(fixture(CROSSED_RELAY_LEVEL), { kind: 'tileBomb', target: crossed.relays[0].switch });
assert.deepEqual(opens(independent).flatMap(step => step.relaysOpened), [0]);
assert.deepEqual(openStates(independent.state), [true, false, false]);
assert.deepEqual(openStates(independent.steps[0]), closed);
assert.equal(independent.state.moves, crossed.moves);
assert(independent.state.relays.slice(1).every(relay => tileAt(independent.state, relay.gate) === null));
assert.equal(independent.stats.cratesDelivered, 0);

const simultaneous = fixture(CROSSED_RELAY_LEVEL);
tileAt(simultaneous, cell(2, 7)).jet = 'row';
tileAt(simultaneous, cell(2, 8)).jet = 'column';
const doubleSwitch = playTurn(simultaneous, cell(2, 7), cell(2, 8));
assert.equal(opens(doubleSwitch).length, 1, 'two direct hits open in the same wave');
assert.deepEqual(opens(doubleSwitch)[0].relaysOpened, [0, 1]);
assert.deepEqual(openStates(doubleSwitch.state), [true, true, false]);
assert.equal(doubleSwitch.state.moves, simultaneous.moves - 1);
assert.equal(tileAt(doubleSwitch.state, crossed.relays[2].gate), null);

const crossedRoute = [
  [cell(8, 6), cell(9, 6)],
  [cell(4, 1), cell(4, 2)],
  [cell(8, 5), cell(9, 5)],
  [cell(9, 3), cell(9, 4)],
  [cell(8, 4), cell(9, 4)],
];
const openedOn = [[1, 0], [2], [], [], []];
const cratesLeft = [2, 2, 2, 1, 0];
let attempt = crossed;
for (const [index, pair] of crossedRoute.entries()) {
  for (const endpoint of pair) assert(!tileAt(attempt, endpoint).power && !tileAt(attempt, endpoint).jet);
  const turn = playTurn(attempt, ...pair);
  assert(turn.valid);
  assert.equal(turn.state.moves, attempt.moves - 1);
  assert.deepEqual(opens(turn).flatMap(step => step.relaysOpened), openedOn[index]);
  assert.equal(turn.state.goals.crate, cratesLeft[index]);
  assert.deepEqual(roundTrip(turn), roundTrip(playTurn(roundTrip(attempt), ...pair)));
  assert(attempt.relays.every((relay, relayIndex) => !relay.open || turn.state.relays[relayIndex].open));
  attempt = turn.state;
}
assert.equal(attempt.status, 'won');
assert.deepEqual(openStates(crossed), closed, 'earlier board still has all three closed');
assert.deepEqual(createPuzzle(CROSSED_RELAY_LEVEL), crossed, 'retry creates a fresh copy of the authored layout');
const six = createPuzzle(SIX_RELAY_LEVEL);
assert(!LEVEL_ORDER.includes(SIX_RELAY_LEVEL.id));
assert.equal(six.relays.length, 6);
assert.equal(six.goals.crate, 6);
assert.equal(six.symbols.length, 5);
assert(six.mask.flat().every(Boolean), 'the six-circuit board uses the full 9×9 mask');
const originalCargo = new Set();
for (const [index, relay] of six.relays.entries()) {
  const { gate, switch: switchCell } = relay;
  const cargo = tileAt(six, { row: gate.row - 1, col: gate.col });
  assert.equal(cargo.kind, 'crate');
  originalCargo.add(cargo.id);
  assert.equal(tileAt(six, gate), null);
  assert(tileAt(six, { row: gate.row + 1, col: gate.col }));
  const isolatedHit = resolveAction(fixture(SIX_RELAY_LEVEL), { kind: 'tileBomb', target: switchCell });
  assert(isolatedHit.valid);
  assert.deepEqual(opens(isolatedHit).flatMap(step => step.relaysOpened), [index]);
  assert.deepEqual(openStates(isolatedHit.state), six.relays.map((_, sibling) => index === sibling));
}
assert.equal(originalCargo.size, 6);

const sixRoute = [
  [cell(1, 7), cell(2, 7)],
  [cell(5, 5), cell(5, 6)],
  [cell(5, 6), cell(6, 6)],
  [cell(9, 8), cell(9, 9)],
  [cell(8, 6), cell(9, 6)],
  [cell(7, 6), cell(8, 6)],
  [cell(7, 3), cell(8, 3)],
];
const sixOpens = [[3], [4, 5], [1], [], [0, 2], [], []];
const sixCargo = [6, 6, 6, 4, 2, 1, 0];
const delivered = new Set();
assert.deepEqual(six.opening, sixRoute[0]);
attempt = six;
for (const [index, pair] of sixRoute.entries()) {
  const turn = playTurn(attempt, ...pair);
  assert(turn.valid, `six-circuit move ${index + 1}`);
  assert.equal(turn.state.moves, attempt.moves - 1);
  assert.deepEqual(opens(turn).flatMap(step => step.relaysOpened), sixOpens[index]);
  assert.equal(turn.state.goals.crate, sixCargo[index]);
  assert.deepEqual(roundTrip(turn), roundTrip(playTurn(roundTrip(attempt), ...pair)));
  for (const step of turn.steps) for (const drop of step.deliveries ?? []) {
    assert.equal(drop.cell.row, 8, 'each crate reaches the actual bottom edge');
    assert(!delivered.has(drop.id), 'cargo is counted once');
    delivered.add(drop.id);
  }
  attempt = turn.state;
}
assert.equal(attempt.status, 'won');
assert.equal(attempt.moves, 11);
assert(attempt.relays.every(relay => relay.open));
assert.deepEqual(delivered, originalCargo);
assert(six.relays.every(relay => !relay.open));
assert.deepEqual(createPuzzle(SIX_RELAY_LEVEL), six, 'retry resets all six switches and cargo');
console.log('Relay engine checks passed: three-, five-, and seven-move deliveries, independent and simultaneous release, snapshots, and retry.');

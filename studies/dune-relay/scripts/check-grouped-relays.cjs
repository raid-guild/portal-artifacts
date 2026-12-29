const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const ts = require('typescript');

require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);

const { createPuzzle, playTurn, resolveAction, occupancyMask } = require('../src/game/core.ts');
const { BOOSTERS, prepareStartingBoosters } = require('../src/game/boosters.ts');
const { LEVELS } = require('../src/game/levels.ts');
const { planFinale } = require('../src/game/finale.ts');

const cell = n => ({row: Math.floor(n / 10) - 1, col: n % 10 - 1});
const at = (board, {row, col}) => board[row][col];
const bomb = (state, n) => resolveAction(state, {kind: 'tileBomb', target: cell(n)});
const swap = (state, n, m) => playTurn(state, cell(n), cell(m));
const steps = turn => turn.steps.filter(step => step.relayChanges || step.relaysOpened);
const clone = object => JSON.parse(JSON.stringify(object));
const legacy = LEVELS.silentHoist;
const layout = Array(9).fill('#########');
const level = (mode, inputIds = [34, 36]) => ({
  ...legacy, id: 'grouped-engine-fixture', seed: 14605, moves: 15, opening: undefined,
  boardLayout: layout, keeperTarget: Number.MAX_SAFE_INTEGER,
  crates: [cell(55)], relays: undefined,
  relayGroups: [{mode, inputs: inputIds.map(cell), gate: cell(65)}],
});
const expectWave = (turn, lit, open, changedInputs) => {
  assert(turn.valid);
  const [wave] = steps(turn);
  assert.equal(wave.kind, 'clear');
  assert.deepEqual(wave.relays[0].lit, lit);
  assert.equal(wave.relays[0].open, open);
  assert.deepEqual(wave.relayChanges, [{index: 0, changedInputs}]);
  assert.deepEqual(wave.relaysOpened, open ? [0] : undefined);
  const firstFall = turn.steps.slice(turn.steps.indexOf(wave) + 1).find(step => step.kind === 'fall');
  assert.deepEqual(firstFall.relays[0], wave.relays[0]);
  return wave;
};

for (const mode of ['and', 'or', 'xor']) {
  const original = createPuzzle(level(mode));
  assert.deepEqual(original.relays[0].lit, [false, false]);
  assert.deepEqual(original.relays[0].switch, cell(34));
  assert.equal(at(occupancyMask(original.mask, original.relays), cell(65)), false);
  for (const [hit, lit, changed] of [[34, [true, false], [0]], [36, [false, true], [1]]]) {
    expectWave(bomb(original, hit), lit, mode !== 'and', changed);
  }
  assert.deepEqual(original.relays[0].lit, [false, false]);
  assert.deepEqual(createPuzzle(level(mode)), original);

  const withJet = clone(original);
  at(withJet.board, cell(33)).jet = 'row';
  const both = swap(withJet, 33, 33);
  const first = expectWave(both, [true, true], mode !== 'xor', [0, 1]);
  assert.equal(at(first.board, cell(65)), null, 'gate releases before gravity');
  if (mode === 'xor') {
    assert.deepEqual(steps(both).length, 1);
    const closed = clone(both.state);
    assert.equal(at(closed.board, cell(65)), null);
    assert.equal(closed.goals.crate, 1);
    assert.equal(closed.board.flat().filter(tile => tile?.kind === 'crate').length, 1);
    for (const [hit, lit, changed] of [[34, [false, true], [0]], [36, [true, false], [1]]]) {
      const recovered = bomb(clone(closed), hit);
      assert.deepEqual(recovered, bomb(closed, hit));
      const recovery = expectWave(recovered, lit, true, changed);
      assert.deepEqual(steps(bomb(recovered.state, hit)), []);
      assert.notEqual(recovery.relays[0].lit, recovered.state.relays[0].lit);
      assert.deepEqual(first.relays[0].lit, [true, true], 'previous snapshot is immutable');
    }
    at(closed.board, cell(33)).jet = 'row';
    expectWave(swap(closed, 33, 33), [false, false], false, [0, 1]);
    const plan = planFinale({...closed, status: 'won'});
    assert.equal(at(plan.board, cell(65)), null);
    assert(plan.refill.steps.every(step => step.relays[0].lit.every(Boolean) && !step.relays[0].open && !step.relayChanges));
  }
  if (mode === 'and') {
    const partial = bomb(original, 34).state;
    assert.deepEqual(steps(bomb(partial, 34)), []);
    expectWave(bomb(partial, 36), [true, true], true, [1]);
  }
  for (let mask = 0; mask < 8; mask++) {
    const selected = BOOSTERS.filter((_, index) => mask & (1 << index)).map(item => item.kind);
    const { placements, puzzle } = prepareStartingBoosters(original, selected);
    assert.equal(placements.length, selected.length);
    for (const { cell: position } of placements) {
      assert(![34, 36, 55, 65].some(n => at(original.board, cell(n)) === at(original.board, position)));
    }
    assert.deepEqual(puzzle.relays, original.relays);
  }
}

const duplicated = createPuzzle(level('xor', [34, 56]));
at(duplicated.board, cell(33)).power = 'flywheel';
at(duplicated.board, cell(34)).jet = 'row';
const overlap = swap(duplicated, 33, 34);
assert.equal(overlap.stats.combinations['flywheel+jet'], 1);
expectWave(overlap, [true, false], true, [0]);

const scarab = createPuzzle(level('or'));
at(scarab.board, cell(11)).power = 'scarab';
at(scarab.board, cell(12)).jet = 'row';
const sample = swap(scarab, 11, 12);
const landings = sample.steps.flatMap(step => step.effects ?? []).filter(effect => effect.power === 'scarab').flatMap(effect => effect.targets);
assert.equal(landings.length, 2);
const [switchCell, other] = landings;
scarab.relays[0].switch = switchCell;
scarab.relays[0].inputs = [switchCell, other];
const carried = swap(scarab, 11, 12);
assert.equal(carried.stats.combinations['jet+scarab'], 1);
expectWave(carried, [true, true], true, [0, 1]);

const current = createPuzzle({
  ...level('and'),
  currents: [{id: 'below-switches', cells: Array.from({length: 9}, (_, col) => ({row: 7, col})),
    closure: 'edgeWrap', entry: 'left', exit: 'right'}],
});
at(current.board, cell(44)).jet = 'row';
const unrelated = swap(current, 44, 44);
assert(unrelated.steps.some(step => step.kind === 'current'));
assert(unrelated.steps.filter(step => step.kind !== 'clear').every(step => !step.relayChanges));
assert.deepEqual(steps(bomb(createPuzzle(level('and')), 35)), [], 'adjacent bomb is not an input strike');

const last = createPuzzle({...level('or'), moves: 1, crates: [], goals: {water: 0, leaf: 0}});
at(last.board, cell(33)).jet = 'row';
const finalTurn = swap(last, 33, 33);
expectWave(finalTurn, [true, true], true, [0, 1]);
assert.equal(finalTurn.state.moves, 0);
assert.equal(finalTurn.state.status, 'won');

for (const invalid of [
  {mode: 'bad', inputs: [cell(34), cell(36)], gate: cell(65)},
  {mode: 'and', inputs: [cell(34)], gate: cell(65)},
  {mode: 'and', inputs: [cell(34), cell(34)], gate: cell(65)},
  {mode: 'and', inputs: [cell(34), cell(65)], gate: cell(65)},
  {mode: 'and', inputs: [cell(34), cell(99)], gate: cell(55)},
  {mode: 'and', inputs: [cell(34), {row: -1, col: 3}], gate: cell(65)},
]) assert.throws(() => createPuzzle({...level('and'), relayGroups: [invalid]}), /Relay/);
assert.throws(() => createPuzzle({...level('and'), relays: [{switch: cell(34), gate: cell(75)}]}), /distinct/);
assert.throws(() => createPuzzle({...level('and'), crust: [cell(34)]}), /blockers/);

const old = createPuzzle(legacy);
assert.deepEqual(Object.keys(old.relays[0]), ['switch', 'gate', 'open']);
const oldTurn = playTurn(old, ...old.opening);
assert.deepEqual(steps(oldTurn).map(step => step.relaysOpened), [[0]]);
assert(oldTurn.steps.every(step => !Object.hasOwn(step, 'relayChanges')));

if (LEVELS.balanceLock) {
  const start = createPuzzle(LEVELS.balanceLock);
  const jam = swap(start, 25, 35);
  expectWave(jam, [true, true], false, [0, 1]);
  const recovered = swap(clone(jam.state), 26, 27);
  const [wave] = steps(recovered);
  assert.equal(wave.relays[0].lit.filter(Boolean).length, 1);
  assert.deepEqual(wave.relaysOpened, [0]);
  assert(steps(swap(start, 26, 36)).some(step => step.relaysOpened?.includes(0)));
  console.log('Verified authored Balance Lock 11 recovery and single-input alternative.');
}
console.log('Grouped relay wave, tools, duplicate strikes, Scarab combo, boosters, finale, validation and legacy checks passed.');

const reversibleLevel = (mode, overrides = {}) => ({
  ...level(mode), crates: [cell(52)], ...overrides,
  relayGroups: [{ ...level(mode).relayGroups[0], reversible: true }],
});
const withRelay = (state, relay) => ({ ...clone(state), relays: [clone(relay)] });
const relayFrame = (turn, kind) => turn.steps.find(step => step.kind === kind && step.relayChanges);
const expectPhysical = (frame, open, pendingClose, requestedOpen) => {
  assert(frame);
  const relay = frame.relays[0];
  assert.equal(relay.reversible, true);
  assert.deepEqual({ open: relay.open, pendingClose: relay.pendingClose, requestedOpen: relay.requestedOpen },
    { open, pendingClose, requestedOpen });
};
const openedFixture = (mode, occupant) => {
  const state = clone(bomb(createPuzzle(reversibleLevel(mode)), 34).state);
  const gate = cell(65);
  const previous = at(state.board, gate);
  state.board[gate.row][gate.col] = { id: previous.id, kind: 'leaf', ...occupant };
  return state;
};

for (const mode of ['or', 'xor']) {
  const original = createPuzzle(reversibleLevel(mode));
  const opened = bomb(original, 34);
  expectPhysical(opened.steps[0], false, false, false);
  const openedClear = relayFrame(opened, 'clear');
  expectPhysical(openedClear, true, false, true);
  assert.deepEqual(openedClear.relaysOpened, [0]);
  const held = bomb(opened.state, 34);
  expectPhysical(relayFrame(held, 'clear'), true, true, false);
  assert.deepEqual(relayFrame(held, 'clear').relayChanges, [{index: 0, changedInputs: [0]}]);
  assert.equal(at(held.state.board, cell(65)).id, at(opened.state.board, cell(65)).id);
  assert.equal(at(occupancyMask(held.state.mask, held.state.relays), cell(65)), true);

  const heldFrame = relayFrame(held, 'clear');
  const heldState = withRelay(held.state, heldFrame.relays[0]);
  const restored = bomb(heldState, 34);
  expectPhysical(relayFrame(restored, 'clear'), true, false, true);
  assert(!restored.steps.some(step => step.relaysOpened || step.relaysClosed));

  const clearFixture = clone(heldState);
  clearFixture.board[cell(65).row][cell(65).col] = { id: at(heldState.board, cell(65)).id, kind: "leaf" };
  const cleared = bomb(clearFixture, 65);
  const closed = cleared.steps.find(step => step.relaysClosed);
  expectPhysical(closed, false, false, false);
  assert.equal(closed.kind, 'clear');
  assert.deepEqual(closed.relaysClosed, [0]);
  assert(cleared.steps.slice(cleared.steps.indexOf(closed)).every(step => at(step.board, cell(65)) === null));
  const reopened = bomb(cleared.state, 34);
  assert.deepEqual(relayFrame(reopened, 'clear').relaysOpened, [0]);

  const simultaneous = clone(original);
  at(simultaneous.board, cell(33)).jet = 'row';
  const both = relayFrame(swap(simultaneous, 33, 33), 'clear');
  assert.deepEqual(both.relays[0].lit, [true, true]);
  assert.deepEqual(both.relayChanges, [{ index: 0, changedInputs: [0, 1] }]);
  expectPhysical(both, mode === 'or', false, mode === 'or');

  const powerSetup = openedFixture(mode, { jet: 'row' });
  const power = at(powerSetup.board, cell(65));
  const powerClosing = bomb(powerSetup, 34);
  const powerHeld = withRelay(powerClosing.state, relayFrame(powerClosing, "clear").relays[0]);
  assert.equal(at(powerHeld.board, cell(65)).id, power.id);
  const activation = swap(powerHeld, 65, 65);
  assert(activation.valid);
  assert.equal(activation.stats.powersActivated.jet, 1);
  const lastMove = swap({ ...powerHeld, moves: 1 }, 65, 65);
  assert.equal(lastMove.state.status, "lost");
  assert.deepEqual(lastMove.steps.find(step => step.relaysClosed)?.relaysClosed, [0]);
  assert.deepEqual(activation.steps.find(step => step.relaysClosed)?.relaysClosed, [0]);

  const cargoSetup = clone(opened.state);
  const cargoPosition = cargoSetup.board.flatMap((row, rowIndex) => row.map((tile, col) =>
    ({ tile, row: rowIndex, col }))).find(({ tile }) => tile?.kind === 'crate');
  assert(cargoPosition);
  cargoSetup.board[cargoPosition.row][cargoPosition.col] = { ...at(cargoSetup.board, cell(65)) };
  cargoSetup.board[cell(65).row][cell(65).col] = cargoPosition.tile;
  const cargoClosing = bomb(cargoSetup, 34);
  const cargoHeld = withRelay(cargoClosing.state, relayFrame(cargoClosing, "clear").relays[0]);
  assert.equal(at(cargoHeld.board, cell(65))?.id, cargoPosition.tile.id);
  assert.equal(swap(cargoHeld, 65, 66).valid, false);
  const falling = bomb(cargoHeld, 75);
  const afterFall = falling.steps.find(step => step.relaysClosed);
  assert.equal(afterFall?.kind, 'fall');
  assert.deepEqual(afterFall.relaysClosed, [0]);
  assert.equal(at(afterFall.board, cell(75))?.id, cargoPosition.tile.id);
  assert.equal(falling.stats.cratesDelivered, 0);
  assert(falling.steps.slice(falling.steps.indexOf(afterFall)).every(step => at(step.board, cell(65)) === null));
}

const cascadeSetup = createPuzzle(reversibleLevel('or', {crates: [cell(55)]}));
const cascadeOpen = bomb(cascadeSetup, 34).state;
const cascade = bomb(cascadeOpen, 34);
assert.deepEqual(cascade.steps.filter(step => step.relayChanges).map(step => step.relays[0].lit),
  [[false, false], [true, false]], 'the same input can flip again on a separate cascade wave');

const reversibleOverlap = createPuzzle(reversibleLevel('xor'));
at(reversibleOverlap.board, cell(33)).power = 'flywheel';
at(reversibleOverlap.board, cell(34)).jet = 'row';
const duplicateWave = relayFrame(swap(reversibleOverlap, 33, 34), 'clear');
assert.deepEqual(duplicateWave.relayChanges[0].changedInputs, [0, 1]);
assert.deepEqual(duplicateWave.relays[0].lit, [true, true]);
assert.throws(() => createPuzzle(reversibleLevel('and')), /Only OR and XOR/);
console.log('Reversible OR/XOR passed physical reopen, simultaneous toggles, held cargo, symbol and power, falling closure, and refill protection.');

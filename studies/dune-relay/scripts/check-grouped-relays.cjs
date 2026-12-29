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

const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true},
  }).outputText, filename);

const {BOOSTERS, prepareStartingBoosters} = require('../src/game/boosters.ts');
const {COMPANION_ABILITIES, castleLevelForCompanion, companionSnapshot} = require('../src/game/companionAbilities.ts');
const {createPuzzle, playTurn, legalMove} = require('../src/game/core.ts');
const {MOUNT_ICE_BOARDS} = require('../src/game/mountIceBoards.ts');
const {mountCell} = require('../src/game/mountMolochBoard.ts');
const fixtures = require('./fixtures/mount-ice-winning-routes.json');

function initial(level, companion) {
  return createPuzzle(companion === 'none' ? {...level, keeperTarget: Number.MAX_SAFE_INTEGER}
    : castleLevelForCompanion(level, companionSnapshot(companion)));
}

function play(state, command) {
  assert.match(command, /^[1-9]{4}$/);
  return playTurn(state, mountCell(Number(command.slice(0, 2))), mountCell(Number(command.slice(2))));
}

const powers = new Set();
function checkRoute({id, companion, mode, moves, remaining}) {
  const level = MOUNT_ICE_BOARDS[id];
  const label = `${id}/${companion}/${mode}`;
  let state = initial(level, companion);
  for (const [index, command] of moves.split(' ').entries()) {
    assert.equal(state.status, 'playing', label);
    const prior = JSON.stringify(state);
    const result = play(state, command);
    assert(result.valid && !result.shuffled, `${label} turn ${index + 1}: ${command}`);
    assert.equal(result.state.moves, state.moves - 1, label);
    assert.equal(JSON.stringify(result), JSON.stringify(play(JSON.parse(prior), command)), label);
    assert.equal(JSON.stringify(state), prior, label);
    if (mode === 'noScarab') assert.equal(result.stats.powersActivated.scarab ?? 0, 0, label);
    if (companion === 'none') assert.equal(result.stats.companionGrants, 0, label);
    for (const [power, count] of Object.entries(result.stats.powersActivated)) if (count > 0) powers.add(power);
    let previousWet = state.condensation.wet;
    for (const step of result.steps) {
      for (const {row, col} of step.spread ?? []) {
        assert.equal(previousWet[row][col], false, label);
        assert.equal(step.wet[row][col], true, label);
        assert.equal(step.crust[row][col], 0, label);
        assert(state.condensation.collectors[row][col], label);
      }
      if (step.wet) previousWet = step.wet;
    }
    const wet = result.state.condensation.wet.flat();
    const dry = result.state.condensation.collectors.flat().filter((yes, i) => yes && !wet[i]).length;
    assert.equal(result.state.goals.condensation, dry, label);
    assert.equal(result.state.goals.crust, result.state.crust.flat().filter(Boolean).length, label);
    state = result.state;
  }
  assert.equal(state.status, 'won', label);
  assert.equal(state.moves, remaining, label);
  assert(Object.values(state.goals).every(goal => goal === 0), label);
}

const shapes = {
  frozenDescent: {seed:15117, moves:36, crust:54, open:27, pods:0, dry:12},
  buriedGarden: {seed:15332, moves:32, crust:18, open:63, pods:6, dry:15},
  lastEmber: {seed:15824, moves:38, crust:69, open:12, pods:0, dry:17},
};
for (const [id, shape] of Object.entries(shapes)) {
  const level = MOUNT_ICE_BOARDS[id], state = initial(level, 'none');
  assert.equal(level.seed, shape.seed);
  assert.equal(level.moves, shape.moves);
  assert.equal(state.goals.crust, shape.crust);
  assert.equal(state.goals.condensation, shape.dry);
  assert.equal(state.board.flat().filter(Boolean).length, shape.open);
  assert.equal(state.board.flat().filter(tile => tile?.kind === 'seedpod').length, shape.pods);
  assert(legalMove(state.board, state.squareMatches));
  const primary = fixtures.filter(route => route.id === id && route.mode === 'standard');
  assert.deepEqual(new Set(primary.map(route => route.companion)), new Set(['none', ...Object.keys(COMPANION_ABILITIES)]));
  assert.equal(primary.length, 7);
  assert(fixtures.some(route => route.id === id && route.mode === 'noScarab'));
}

const ember = initial(MOUNT_ICE_BOARDS.lastEmber, 'none');
const opening = [];
for (let row = 1; row <= 9; row++) for (let col = 1; col <= 9; col++) {
  const from = 10 * row + col;
  for (const to of [col < 9 && from + 1, row < 9 && from + 10].filter(Boolean)) {
    if (play(ember, `${from}${to}`).valid) opening.push(`${from}${to}`);
  }
}
assert.deepEqual(opening, ['7172', '7282', '9394']);
const jet = play(ember, '7282');
assert(jet.powersCreated.some(power => power.power === 'jet'));
assert.equal(jet.stats.saltHits, 5);
assert.equal(play(ember, '9394').stats.saltHits, 0);
assert(fixtures.some(route => route.id === 'lastEmber' && route.mode === 'recover' && route.moves.startsWith('9394 ')));

for (let mask = 0; mask < 1 << BOOSTERS.length; mask++) {
  const loadout = BOOSTERS.filter((_, i) => mask & (1 << i)).map(item => item.kind);
  const {placements} = prepareStartingBoosters(ember, loadout);
  assert.deepEqual(placements.map(placement => placement.kind), loadout);
  assert.equal(new Set(placements.map(placement => placement.tileId)).size, loadout.length);
  assert(placements.every(({cell, tileId}) => ember.board[cell.row][cell.col]?.id === tileId));
}
for (const fixture of fixtures) checkRoute(fixture);
assert.deepEqual([...powers].sort(), ['flywheel', 'jet', 'prism', 'scarab']);
console.log(`Mount Moloch ice checks passed: ${fixtures.length} no-purchase routes, exact openings, split ice and collector goals, four power activations, and all starter loadouts.`);

const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true},
  }).outputText, filename);

const {createPuzzle, playTurn, legalMove} = require('../src/game/core.ts');
const {BOOSTERS, prepareStartingBoosters} = require('../src/game/boosters.ts');
const {COMPANION_ABILITIES, castleLevelForCompanion, companionSnapshot} = require('../src/game/companionAbilities.ts');
const {MOUNT_HEART_BOARD: {molochsHeart: level}} = require('../src/game/mountHeartBoard.ts');
const {mountCell} = require('../src/game/mountMolochBoard.ts');
const routes = require('./fixtures/mount-heart-winning-routes.json');
const at = (grid, {row, col}) => grid[row][col];
const encode = ({row, col}) => 10 * (row + 1) + col + 1;
const initial = companion => createPuzzle(companion === 'none'
  ? {...level, keeperTarget: Number.MAX_SAFE_INTEGER}
  : castleLevelForCompanion(level, companionSnapshot(companion)));
function play(state, command) {
  assert.match(command, /^[1-9]{4}$/);
  return playTurn(state, mountCell(Number(command.slice(0, 2))), mountCell(Number(command.slice(2))));
}

const start = initial('none');
assert.equal(level.seed, 16001);
assert.equal(level.moves, 42);
assert.deepEqual(start.goals, {water: 0, leaf: 0, crust: 12, condensation: 13});
assert.deepEqual(level.stage.chamber.map(encode), [44,45,46,54,55,56,64,65,66]);
assert.deepEqual(level.stage.shell.map(encode), [33,34,36,37,43,47,63,67,73,74,76,77]);
assert.deepEqual(level.condensation.wet.map(encode), [25,52,58,85]);
assert.equal(level.condensation.collectors.length, 17);
assert.deepEqual(level.relayGroups.map(group => [group.mode, ...group.inputs.map(encode), encode(group.gate)]),
  [['and',24,26,35], ['or',42,62,53], ['xor',48,68,57], ['and',84,86,75]]);
assert(!level.relayGroups.some(group => group.reversible));
for (const cell of level.stage.shell) assert.equal(at(start.crust, cell), [33,37,73,77].includes(encode(cell)) ? 3 : 2);
for (const group of level.relayGroups) for (const cell of [...group.inputs, group.gate]) assert.equal(at(start.crust, cell), 0);
const wet = new Set(level.condensation.collectors.map(encode));
const visited = new Set([25]);
for (const position of visited) {
  for (const neighbor of [position-10,position+10,position-1,position+1]) if (wet.has(neighbor)) visited.add(neighbor);
}
assert.deepEqual(visited, wet);
assert(legalMove(start.board, start.squareMatches));
for (let mask = 0; mask < 1 << BOOSTERS.length; mask++) {
  const selected = BOOSTERS.filter((_, index) => mask & (1 << index)).map(booster => booster.kind);
  const {placements} = prepareStartingBoosters(start, selected);
  assert.deepEqual(placements.map(p => p.kind), selected);
  assert(placements.every(({cell}) => at(start.board, cell)));
}

const primary = routes.filter(route => route.mode === 'standard');
assert.equal(primary.length, 7);
assert.deepEqual(new Set(primary.map(route => route.companion)),new Set(['none',...Object.keys(COMPANION_ABILITIES)]));
assert(routes.some(route => route.mode === 'recover' && route.moves.startsWith('6979 ')));
assert(routes.some(route => route.mode === 'noScarab'));
assert.equal(play(start, '6979').stats.saltHits, 0);

for (const route of routes) {
  let state = initial(route.companion);
  const checkpoints = [];
  for (const [i, command] of route.moves.split(' ').entries()) {
    const label = `${route.mode}/${route.companion} turn ${i+1}: ${command}`;
    assert.equal(state.status, 'playing', label);
    const previous = JSON.stringify(state);
    const result = play(state, command);
    assert(result.valid && !result.shuffled, label);
    assert.equal(result.state.moves, state.moves - 1, label);
    assert.equal(JSON.stringify(result), JSON.stringify(play(JSON.parse(previous), command)), label);
    assert.equal(JSON.stringify(state), previous, label);
    if (route.companion === 'none') assert.equal(result.stats.companionGrants, 0, label);
    if (route.mode === 'noScarab') assert.equal(result.stats.powersActivated.scarab ?? 0, 0, label);
    const transitions = result.steps.flatMap(step => step.mountStageChange ? [step.mountStageChange] : []);
    assert(transitions.length <= 1, label);
    for (const [stepIndex, step] of result.steps.entries()) {
      const phase = step.mountStage.phase;
      if (phase !== 'restore') for (const cell of level.stage.chamber) {
        assert.equal(at(step.mask, cell), false, label);
        assert.equal(at(step.board, cell), null, label);
      }
      if (phase === 'shell') assert(step.relays.every(relay => !relay.open && relay.lit.every(lit => !lit)), label);
      if (state.mountStage.phase !== 'restore') {
        assert.equal(step.goals.condensation, 13, label);
        assert.equal(step.spread?.length ?? 0, 0, label);
      }
      if (step.mountStageChange) {
        assert.equal(step.kind, 'stageChange', label);
        const prior = result.steps[stepIndex - 1];
        for (let row = 0; row < 9; row++) for (let col = 0; col < 9; col++) {
          const tile = prior.board[row][col];
          if (tile) {
            const after = step.board[row][col];
            assert.equal(after?.id, tile.id, label);
            if (tile.power || tile.jet) assert.deepEqual(after, tile, label);
          }
        }
        if (phase === 'circuits') {
          assert.equal(step.goals.crust, 0, label);
          assert(step.relays.every(relay => !relay.open), label);
        } else {
          assert(step.relays.every(relay => relay.open), label);
          assert(level.stage.chamber.every(cell => at(step.mask, cell) && at(step.board, cell)), label);
        }
        checkpoints.push([step.mountStageChange.from.phase, phase]);
      }
    }
    state = result.state;
  }
  assert.deepEqual(checkpoints, [['shell','circuits'],['circuits','restore']]);
  assert.equal(state.status, 'won');
  assert.equal(state.moves, route.remaining);
  assert(Object.values(state.goals).every(goal => goal === 0));
}
console.log(`Moloch's Heart passed ${routes.length} exact routes, stage isolation, tile and power preservation, sealed chamber, no free spread, and all booster placements.`);

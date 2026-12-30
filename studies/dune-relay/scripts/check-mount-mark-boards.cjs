const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText, filename);

const { LEVELS, LEVEL_ORDER } = require('../src/game/levels.ts');
const { createPuzzle, playTurn } = require('../src/game/core.ts');
const { COMPANION_ABILITIES, castleLevelForCompanion, companionSnapshot } = require('../src/game/companionAbilities.ts');
const { MOUNT_MOLOCH_LEVEL_ORDER, mountCell } = require('../src/game/mountMolochBoard.ts');
const newRoutes = require('./fixtures/mount-curse-winning-routes.json');
const oldRoutes = require('./fixtures/mount-mark-winning-routes.json');
const {preparedAttemptLevel}=require('../src/game/cloud.ts');

const companions = ['none', ...Object.keys(COMPANION_ABILITIES)];
const authoredCollectors = {
  frozenDescent: { wet: [33, 37], dry: [43, 44, 45, 46, 47, 55, 65], ice: 54, moves: 36 },
  brokenStair: { wet: [42, 45, 48, 52, 55, 58], dry: [32, 35, 38, 62, 65, 68, 43, 44, 56, 57], ice: 18, moves: 34 },
  lastEmber: { wet: [72, 74], dry: [62, 63, 64, 54, 44, 34, 24, 14], ice: 69, moves: 38 },
};
const cells = values => values.map(mountCell);
const coordinates = (mask) => mask.flatMap((row, r) => row.flatMap((exists, c) => exists ? [10 * (r + 1) + c + 1] : []));

for (const id of LEVEL_ORDER.slice(0, -MOUNT_MOLOCH_LEVEL_ORDER.length)) {
  assert.equal(LEVELS[id].molochMark, undefined, id);
  assert.equal(LEVELS[id].strictThaw, undefined, id);
}
const scenarios = [
  ...MOUNT_MOLOCH_LEVEL_ORDER.map(id => ({ id, routeSet: id })),
  { id: 'lastEmber', routeSet: 'lastEmberRecovery' },
];
for (const version of ['chapter-15-2', 'chapter-15-3']) for (const { id, routeSet } of scenarios) {
  const level = preparedAttemptLevel(id,version);
  const routes = version === 'chapter-15-2' ? oldRoutes : newRoutes;
  const { molochMark: profile } = level;
  assert(profile, id);
  assert.equal(level.strictThaw, level.condensation ? true : undefined, id);

  for (const companion of companions) {
    const label = `${version}/${routeSet}/${companion}`;
    const spec = companion === 'none' ? { ...level, keeperTarget: Number.MAX_SAFE_INTEGER }
      : castleLevelForCompanion(level, companionSnapshot(companion));
    let state = createPuzzle(spec);
    assert.equal(state.molochMark.spawned, profile.starting, label);
    if (authoredCollectors[id]) {
      const { wet, dry, ice, moves } = authoredCollectors[id];
      assert.deepEqual(coordinates(state.condensation.wet), wet.toSorted((a, b) => a - b), label);
      assert.deepEqual(coordinates(state.condensation.collectors), [...wet, ...dry].sort((a, b) => a - b), label);
      assert.equal(state.goals.condensation, dry.length, label);
      assert.equal(state.goals.crust, ice, label);
      assert.equal(state.moves, moves, label);
    }
    if (id === 'brokenStair') {
      assert.deepEqual(level.crates, cells([12, 15, 18]), label);
      assert.deepEqual(state.crust[2], Array(9).fill(1), label);
      assert.deepEqual(state.crust[5], Array(9).fill(2), label);
      assert.equal(state.goals.key, 26, label);
    }

    const route = routes[routeSet]?.[companion];
    assert(route, label);
    if (routeSet === 'lastEmberRecovery') assert(route.moves.startsWith('9394 '), label);
    for (const [index, command] of route.moves.split(' ').entries()) {
      const move = `${label} turn ${index + 1}`;
      assert.match(command, /^[1-9]{4}$/, move);
      assert.equal(state.status, 'playing', move);
      const from = mountCell(Number(command.slice(0, 2)));
      const to = mountCell(Number(command.slice(2)));
      const turn = playTurn(state, from, to);
      assert(turn.valid && !turn.shuffled, move);
      assert.equal(turn.state.moves, state.moves - 1, move);
      assert(turn.state.molochMark.spawned <= profile.maxSpawned, move);
      if (profile.startAfterAccessible && turn.stats.marksSpawned > 0) {
        assert(turn.state.molochMark.accessible >= profile.startAfterAccessible, move);
      }
      if (companion === 'none') assert.equal(turn.stats.companionGrants, 0, move);
      for (const step of turn.steps) {
        assert(step.board.flat().filter(tile => tile?.kind === 'mark').length <= profile.maxConcurrent, move);
        for (const { cell } of step.deliveries ?? []) assert.equal(cell.row, 8, move);
      }
      state = turn.state;
    }
    assert.equal(state.status, 'won', label);
    assert.equal(state.moves, route.remaining, label);
    assert(Object.values(state.goals).every(value => value === 0), label);
  }
}
console.log('All 70 Mount Moloch board routes and seven Last Ember recovery routes per version won without purchases or reshuffles.');

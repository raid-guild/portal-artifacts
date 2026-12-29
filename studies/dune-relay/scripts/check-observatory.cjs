const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText, filename);

const { createPuzzle, playTurn } = require('../src/game/core.ts');
const { castleLevelForCompanion, companionSnapshot } = require('../src/game/companionAbilities.ts');
const { relayCableLayout } = require('../src/game/experiments/relayTerrain.ts');
const { CHAPTER_12_OPENING_LEVELS } = require('../src/game/experiments/relay.ts');
const { OBSERVATORY_LEVEL_ORDER, OBSERVATORY_LEVELS } = require('../src/game/observatoryLevels.ts');
const routes = require('./fixtures/observatory-winning-routes.json');

const companions = {
  U: null, K: 'keeper', W: 'wayfinder', G: 'gatewright',
  F: 'fieldkeeper', C: 'towncrier', A: 'artificer',
};
const expectedMoves = [
  [2, 2, 2, 2, 2, 2, 2], [5, 5, 5, 5, 5, 5, 5], [10, 10, 10, 10, 10, 10, 10],
  [8, 8, 8, 8, 8, 8, 8], [15, 13, 13, 8, 13, 13, 8], [11, 11, 11, 7, 11, 11, 7],
  [11, 10, 8, 10, 8, 9, 10], [16, 17, 13, 7, 14, 17, 7],
  [15, 15, 16, 11, 15, 12, 10], [11, 12, 12, 11, 16, 11, 11],
];
const crossings = [0, 1, 2, 0, 3, 0, 2, 2, 1, 3];
const position = code => ({ row: Number(code[0]) - 1, col: Number(code[1]) - 1 });
const at = (board, {row, col}) => board[row][col];
const serialized = value => JSON.stringify(value);
const center = ({row, col}) => ({ x: col * 50 + 25, y: row * 50 + 25 });

assert.deepEqual(Object.keys(OBSERVATORY_LEVELS), OBSERVATORY_LEVEL_ORDER);
assert.deepEqual(Object.keys(routes), OBSERVATORY_LEVEL_ORDER);
for (const [index, preview] of CHAPTER_12_OPENING_LEVELS.entries()) {
  const campaign = OBSERVATORY_LEVELS[OBSERVATORY_LEVEL_ORDER[index]];
  for (const field of ['seed', 'moves', 'boardLayout', 'opening', 'crates', 'relays', 'goals', 'symbols', 'briefing', 'victoryMessage']) {
    assert.deepEqual(campaign[field], preview[field], `${campaign.id} matches approved opening ${field}`);
  }
}

function run(level, commands, label) {
  const initial = createPuzzle(level);
  const cargo = new Set(level.crates.map(cell => at(initial.board, cell).id));
  const delivered = new Set();
  let state = initial;
  let scarabs = 0;
  let grants = 0;
  for (const [index, command] of commands.entries()) {
    const where = `${label} move ${index + 1} (${command})`;
    assert.match(command, /^[1-9]{4}$/);
    const from = position(command.slice(0, 2)), to = position(command.slice(2));
    const turn = playTurn(state, from, to);
    assert(turn.valid, where);
    assert(!turn.shuffled, where);
    assert.equal(turn.state.moves, initial.moves - index - 1, where);
    assert.equal(serialized(turn), serialized(playTurn(JSON.parse(serialized(state)), from, to)), where);
    for (const step of turn.steps) {
      for (const relay of step.relays) {
        if (!relay.open) assert.equal(at(step.board, relay.gate), null, where);
      }
      for (const {id, cell} of step.deliveries ?? []) {
        assert(cargo.has(id) && !delivered.has(id), where);
        assert.equal(cell.row, 8, where);
        delivered.add(id);
      }
    }
    grants += turn.stats.companionGrants;
    scarabs += turn.stats.powersActivated.scarab ?? 0;
    state = turn.state;
  }
  assert.equal(state.status, 'won', label);
  assert(Object.values(state.goals).every(goal => goal === 0), label);
  assert(state.relays.every(relay => relay.open), label);
  assert.deepEqual(delivered, cargo, label);
  assert.deepEqual(createPuzzle(level), initial, label);
  return { scarabs, grants };
}

let replays = 0;
for (const [index, id] of OBSERVATORY_LEVEL_ORDER.entries()) {
  const board = OBSERVATORY_LEVELS[id], cases = routes[id];
  assert.equal(board.destination, id);
  assert.equal(board.chapter, 'observatory');
  assert.equal(board.keeperTarget, undefined, 'campaign data must keep companion selection available');
  const drawLayout = relayCableLayout(createPuzzle(board).relays, center);
  assert.equal(drawLayout.flatMap(cable => cable.crossings.filter(crossing => !crossing.upper)).length, crossings[index], id);
  for (const current of board.currents ?? []) {
    assert(!current.cells.some(cell => board.relays.some(({ switch: lamp, gate }) =>
      [lamp, gate].some(endpoint => endpoint.row === cell.row && endpoint.col === cell.col))), id);
  }
  const withoutScarab = [];
  for (const [modeIndex, [code, companion]] of Object.entries(companions).entries()) {
    const matching = Object.keys(cases).filter(key => !['prefix', 'noScarab'].includes(key) && (key === 'ALL' || key.includes(code)));
    assert.equal(matching.length, 1, `${id} ${code} route`);
    const commands = [cases.prefix, cases[matching[0]]].filter(Boolean).join(' ').split(' ');
    assert.equal(commands.length, expectedMoves[index][modeIndex], `${id} ${code} move count`);
    const level = companion ? castleLevelForCompanion(board, companionSnapshot(companion))
      : { ...board, keeperTarget: Number.MAX_SAFE_INTEGER };
    const { scarabs, grants } = run(level, commands, `${id} ${code}`);
    if (!companion) assert.equal(grants, 0, id);
    if (!scarabs) withoutScarab.push(code);
    replays++;
  }
  if (cases.noScarab) {
    const alternate = run({ ...board, keeperTarget: Number.MAX_SAFE_INTEGER }, cases.noScarab.split(' '), `${id} no-Scarab alternate`);
    assert.deepEqual(alternate, { scarabs: 0, grants: 0 }, id);
    withoutScarab.push('extra no-grant route');
  }
  assert(withoutScarab.length, `${id} has a verified win without a Scarab activation`);
  console.log(`${id}: seven supplied wins; no Scarab activation in ${withoutScarab.join(', ')}`);
}
assert.equal(replays, 70);
console.log('Observatory checks passed: all 70 routes, authored cargo, closed gates, crossings, goal completion, and deterministic retry/replay.');

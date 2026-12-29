const assert = require('node:assert/strict');
const {companions, withCompanion} = require('./author-waterfall-routes.cjs');
const {contentVersion, preparedAttemptLevel} = require('../src/game/cloud.ts');
const {LEVEL_ORDER, LEVELS, MAP_DESTINATIONS, nextLevel} = require('../src/game/levels.ts');
const {WATERFALL_LEVEL_ORDER} = require('../src/game/waterfallLevels.ts');
const {GATES_OF_MOLOCH_LEVEL_ORDER} = require('../src/game/gatesOfMolochLevels.ts');
const {coinReward, createPuzzle, playTurn} = require('../src/game/core.ts');
const {relayCableLayout} = require('../src/game/experiments/relayTerrain.ts');
const waterfall = require('./fixtures/waterfall-winning-routes.json');
const gates = require('./fixtures/gates-winning-routes.json');
const historical = require('../../../services/leaderboards/src/dune-legacy-moves.json');

const oldIds = LEVEL_ORDER.slice(0, 120);
const chapterIds = [...WATERFALL_LEVEL_ORDER, ...GATES_OF_MOLOCH_LEVEL_ORDER];
const modes = new Map([...companions.map((id, index) => [id, 'KWGFCA'[index]]), [null, 'U']]);
const cell = ([row, col]) => ({row: Number(row) - 1, col: Number(col) - 1});
const at = (board, {row, col}) => board[row][col];
const coord = ({row, col}) => row * 9 + col;
const decode = commands => commands.split(' ').map(command => {
  assert.match(command, /^[1-9]{4}$/);
  return {from: cell(command.slice(0, 2)), to: cell(command.slice(2))};
});
const xorFixtures = {
  balanceLock: ['2535', '2627', '2636'],
  doubleWatch: ['2333', '2333', '5262'],
  oldOrders: ['4636', '3435', '3536'],
  openTheLavaRoute: ['2535', '2627', '2434'],
};
const center = ({row, col}) => ({x: 355 + col * 50, y: 70 + row * 50});

function playback(level, companion, commands, {noScarab = false} = {}) {
  const authored = withCompanion(level, companion);
  const initial = createPuzzle(authored);
  const cargo = new Set(level.crates.map(position => at(initial.board, position).id));
  assert.equal(cargo.size, level.goals.crate, level.id);
  const delivered = new Set();
  let state = initial, grants = 0;
  const moves = decode(commands);
  const settledMoves = [];
  for (const [index, {from, to}] of moves.entries()) {
    const label = `${level.id}/${companion ?? 'no grants'} move ${index + 1}`;
    assert.equal(state.status, 'playing', label);
    const serialized = JSON.stringify(state);
    const turn = playTurn(state, from, to);
    assert(turn.valid && !turn.shuffled, label);
    assert.equal(turn.state.moves, initial.moves - index - 1, label);
    assert.equal(JSON.stringify(turn), JSON.stringify(playTurn(JSON.parse(serialized), from, to)), label);
    assert.equal(JSON.stringify(state), serialized, label + ' immutable input');
    let previous = state.relays;
    for (const step of turn.steps) {
      assert.equal(step.relays.length, previous.length, label);
      const opened = [], changes = [];
      for (const [relayIndex, relay] of step.relays.entries()) {
        const before = previous[relayIndex];
        if (!relay.open) assert.equal(at(step.board, relay.gate), null, label);
        if (before.open) assert.deepEqual(relay, before, label + ' permanently released');
        if (!before.open && relay.open) opened.push(relayIndex);
        if (relay.lit) {
          const changedInputs = relay.lit.flatMap((lit, i) => lit === before.lit[i] ? [] : [i]);
          if (changedInputs.length) changes.push({index: relayIndex, changedInputs});
          const count = relay.lit.filter(Boolean).length;
          const released = relay.mode === 'and' ? count === relay.lit.length : relay.mode === 'or' ? count > 0 : count === 1;
          assert.equal(relay.open, released, label + ' truth table');
        }
      }
      assert.deepEqual(step.relaysOpened ?? [], opened, label);
      assert.deepEqual(step.relayChanges ?? [], changes, label);
      if (opened.length || changes.length) assert.equal(step.kind, 'clear', label);
      for (const {id, cell: position} of step.deliveries ?? []) {
        assert(cargo.has(id) && !delivered.has(id), label);
        assert.equal(position.row, 8, label);
        delivered.add(id);
      }
      previous = step.relays;
    }
    assert.deepEqual(turn.state.relays, previous, label);
    if (noScarab) assert.equal(turn.stats.powersActivated.scarab ?? 0, 0, label);
    grants += turn.stats.companionGrants;
    state = turn.state;
    settledMoves.push(state.moves);
  }
  assert.equal(state.status, 'won', level.id);
  assert(Object.values(state.goals).every(goal => goal === 0), level.id);
  assert(state.relays.every(relay => relay.open), level.id);
  assert.deepEqual(delivered, cargo, level.id);
  assert.deepEqual(createPuzzle(authored), initial, level.id + ' fresh retry');
  if (!companion) assert.equal(grants, 0, level.id);
  return {initial, moves, settledMoves, remaining: state.moves, grants, reward: coinReward(state.moves)};
}

function verifyLogic() {
  const apply = (state, command) => {
    const [{from, to}] = decode(command);
    const turn = playTurn(state, from, to);
    assert(turn.valid, command);
    return turn;
  };
  for (const [first, second, lit] of [['3233', '2737', [true, false]], ['2737', '3233', [false, true]]]) {
    const initial = createPuzzle(withCompanion(LEVELS.twinBolts, null));
    const partial = apply(initial, first).state;
    assert.deepEqual(partial.relays[0].lit, lit);
    assert.equal(partial.relays[0].open, false);
    assert.equal(apply(JSON.parse(JSON.stringify(partial)), second).state.relays[0].open, true);
    playback(LEVELS.twinBolts, null, `${first} ${second} 7273 7374 9495`);
  }
  for (const input of ['3222', '2838']) {
    const turn = apply(createPuzzle(withCompanion(LEVELS.eitherWatch, null)), input);
    assert.equal(turn.state.relays[0].open, true);
  }
  playback(LEVELS.eitherWatch, null, '2838 8494 5758 6667 6676 4243 6373 4757 1617 4243');
  const finale = createPuzzle(withCompanion(LEVELS.openTheLavaRoute, null));
  const index = finale.relays.findIndex(relay => relay.mode === 'xor');
  const cascade = apply(finale, '3545');
  const xorWaves = cascade.steps.filter(step => step.relayChanges?.some(change => change.index === index));
  assert.deepEqual(xorWaves.map(step => ({
    lit: step.relays[index].lit,
    open: step.relays[index].open,
    released: step.relaysOpened?.includes(index) ?? false,
  })), [
    {lit: [true, true], open: false, released: false},
    {lit: [false, true], open: true, released: true},
  ]);
  assert.equal(cascade.state.moves, finale.moves - 1);

  for (const [id, [both, recover, direct]] of Object.entries(xorFixtures)) {
    for (const companion of modes.keys()) {
      const initial = createPuzzle(withCompanion(LEVELS[id], companion));
      const index = initial.relays.findIndex(relay => relay.mode === 'xor');
      const jam = apply(initial, both);
      assert.deepEqual(jam.state.relays[index].lit, [true, true], id);
      assert.equal(jam.state.relays[index].open, false, id);
      assert(jam.steps.some(step => step.relayChanges?.some(change =>
        change.index === index && change.changedInputs.length === 2)), id);
      const restored = apply(JSON.parse(JSON.stringify(jam.state)), recover);
      assert.equal(restored.state.relays[index].open, true, id);
      assert.equal(restored.state.relays[index].lit.filter(Boolean).length, 1, id);
      assert.equal(apply(initial, direct).state.relays[index].open, true, id);
      assert.deepEqual(initial.relays[index].lit, [false, false], id);
    }
  }
}

function verifyLayout(level) {
  const initial = createPuzzle(level);
  assert.equal(initial.squareMatches, true);
  assert.deepEqual(initial.symbols, ['water', 'gear', 'leaf', 'pennant', 'key']);
  const cells = initial.mask.flatMap((row, r) => row.flatMap((on, c) => on ? [{row:r, col:c}] : []));
  const connected = new Set([coord(cells[0])]);
  const pending = [cells[0]];
  for (const {row, col} of pending) {
    for (const next of [{row:row-1,col}, {row:row+1,col}, {row,col:col-1}, {row,col:col+1}]) {
      if (initial.mask[next.row]?.[next.col] && !connected.has(coord(next))) {
        connected.add(coord(next));
        pending.push(next);
      }
    }
  }
  assert.equal(connected.size, cells.length, level.id + ' connected mask');
  const endpoints = new Set(initial.relays.flatMap(relay => [relay.gate, ...(relay.inputs ?? [relay.switch])]).map(coord));
  for (const current of level.currents ?? []) {
    assert.equal(current.closure, 'edgeWrap', level.id);
    assert(current.cells.every(position => !endpoints.has(coord(position)) && at(initial.mask, position)), level.id);
    if (level.chapter === 'waterfall') {
      assert.equal(current.entry, 'top', level.id);
      assert.equal(current.exit, 'bottom', level.id);
      assert(current.cells.every(({col}) => level.crates.every(crate => crate.col !== col)), level.id);
      assert(current.cells.every(({row}, i) => i === 0 || row >= current.cells[i - 1].row), level.id);
    }
  }
  for (const {row, col} of level.crates) {
    assert(initial.mask.slice(row).every(line => line[col]), level.id);
    assert(initial.relays.some(relay => relay.gate.col === col && relay.gate.row > row), level.id);
  }
  return initial;
}

async function verify() {
  const rules = await import('../../../services/leaderboards/src/dune-rules.js');
  assert.equal(contentVersion, 'chapter-14-1');
  assert.equal(rules.content.contentVersion, contentVersion);
  assert.equal(LEVEL_ORDER.length, 140);
  assert.equal(new Set(LEVEL_ORDER).size, 140);
  assert.deepEqual(LEVEL_ORDER.slice(120), chapterIds);
  assert.deepEqual(Object.keys(historical['chapter-12-1']), oldIds);
  assert.deepEqual(Object.keys(waterfall), WATERFALL_LEVEL_ORDER);
  assert.deepEqual(Object.keys(gates), GATES_OF_MOLOCH_LEVEL_ORDER);
  assert.equal(nextLevel(oldIds), 'stillLip');
  assert.equal(nextLevel(LEVEL_ORDER.slice(0, 130)), 'twinBolts');
  assert.equal(nextLevel(LEVEL_ORDER), null);
  const routes = new Map(), masks = new Set();
  const crossings = [0,0,0,0,1,0,0,0,0,0];
  for (const [index, id] of chapterIds.entries()) {
    const level = LEVELS[id];
    assert.equal(level.chapter, index < 10 ? 'waterfall' : 'gatesOfMoloch');
    assert.equal(level.destination, id);
    assert(MAP_DESTINATIONS[id]?.hit, id);
    const serverLevel = rules.levels.get(id);
    assert.equal(rules.accessTierForLevel(serverLevel), 'campaign-pass');
    assert.equal(rules.moveCapForVersion(serverLevel, contentVersion), level.moves);
    assert.equal(preparedAttemptLevel(id, contentVersion).moves, level.moves);
    for (const version of ['chapter-10-1', 'chapter-10-2', 'chapter-12-1']) {
      assert.equal(rules.moveCapForVersion(serverLevel, version), null, id);
      assert.throws(() => preparedAttemptLevel(id, version), /unsupported content version/);
    }
    const initial = verifyLayout(level);
    masks.add(JSON.stringify(initial.mask));
    const route = new Map();
    if (index < 10) {
      const cases = waterfall[id];
      const cables = relayCableLayout(initial.relays, center);
      assert.equal(cables.flatMap(cable => cable.crossings.filter(crossing => !crossing.upper)).length, crossings[index], id);
      for (const companion of companions) {
        route.set(companion, playback(level, companion, cases.standard[companion]));
        playback(level, companion, cases.noScarab[companion], {noScarab: true});
      }
      route.set(null, playback(level, null, cases.noGrants, {noScarab: true}));
    } else {
      const {prefix, ...cases} = gates[id];
      for (const [companion, code] of modes) {
        const keys = Object.keys(cases).filter(key => key.includes(code));
        assert.equal(keys.length, 1, id + ' route ' + code);
        route.set(companion, playback(level, companion, prefix + ' ' + cases[keys[0]]));
      }
    }
    routes.set(id, route);
    console.log(`${id}: ${index < 10 ? 13 : 7} no-purchase fixtures passed`);
  }
  assert.equal(masks.size, 20, 'new boards have distinct masks');
  verifyLogic();
  console.log('Campaign 14 checks passed: 200 primary routes, version caps, masks, currents, cargo, and grouped relay recovery.');
  return routes;
}

module.exports = {chapterIds, contentVersion, LEVELS, MAP_DESTINATIONS, oldIds, playback, verify};
if (require.main === module) verify().catch(error => {console.error(error); process.exitCode = 1;});

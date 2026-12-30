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
  openTheLavaRoute: ['2535', '2627', '2434'],
};
const center = ({row, col}) => ({x: 355 + col * 50, y: 70 + row * 50});

function playback(level, companion, commands, {noScarab = false, requireHeldCrate = false} = {}) {
  const authored = withCompanion(level, companion);
  const initial = createPuzzle(authored);
  const cargo = new Set(level.crates.map(position => at(initial.board, position).id));
  assert.equal(cargo.size, level.goals.crate, level.id);
  const delivered = new Set();
  const finaleCurrents = level.id === "restoreTheCascade" ? new Set() : null;
  let state = initial, grants = 0;
  const moves = decode(commands);
  const settledMoves = [];
  let reversibleClosed = false, reversibleRecovered = false, heldCrate = false;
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
      if (finaleCurrents && step.kind === 'current') {
        for (const id of step.currentRouteIds ?? []) {
          const current = initial.currents.find(route => route.id === id);
          assert(current.cells.every(({row,col}) => step.crust[row][col] === 0), label + ' ice blocks motion');
          finaleCurrents.add(id);
        }
      }
      assert.equal(step.relays.length, previous.length, label);
      const opened = [], closed = [], changes = [];
      for (const [relayIndex, relay] of step.relays.entries()) {
        const before = previous[relayIndex];
        if (!relay.open) assert.equal(at(step.board, relay.gate), null, label);
        if (before.open && !relay.reversible) assert.deepEqual(relay, before, label + ' permanently released');
        if (!before.open && relay.open) {
          opened.push(relayIndex);
          if (relay.reversible && reversibleClosed) reversibleRecovered = true;
        }
        if (before.open && !relay.open) {
          closed.push(relayIndex);
          assert(relay.reversible, label);
          reversibleClosed = true;
        }
        if (relay.lit) {
          const changedInputs = relay.lit.flatMap((lit, i) => lit === before.lit[i] ? [] : [i]);
          if (changedInputs.length) changes.push({index: relayIndex, changedInputs});
          const count = relay.lit.filter(Boolean).length;
          const released = relay.mode === 'and' ? count === relay.lit.length : relay.mode === 'or' ? count > 0 : count === 1;
          if (relay.reversible) {
            const occupant = at(step.board, relay.gate);
            assert.equal(relay.requestedOpen, released, label + ' signal truth table');
            assert.equal(relay.pendingClose, !released && before.open && Boolean(occupant), label);
            assert.equal(relay.open, released || relay.pendingClose, label);
            if (relay.pendingClose && occupant?.kind === 'crate') heldCrate = true;
          } else assert.equal(relay.open, released, label + ' truth table');
        }
      }
      assert.deepEqual(step.relaysOpened ?? [], opened, label);
      assert.deepEqual(step.relaysClosed ?? [], closed, label);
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
  if (finaleCurrents) assert.deepEqual([...finaleCurrents].sort(), ['drop0','drop1','drop2','drop3','drop4'],
    'all five finale streams moved before the win');
  assert(Object.values(state.goals).every(goal => goal === 0), level.id);
  assert(state.relays.every(relay => relay.reversible || relay.open), level.id);
  assert.deepEqual(delivered, cargo, level.id);
  if (level.id === 'doubleWatch' || level.id === 'oldOrders') {
    assert.equal(reversibleRecovered, true, level.id + ' physical close and recovery');
  }
  if (requireHeldCrate || (level.id === 'oldOrders' && companion === 'wayfinder')) {
    assert(heldCrate, level.id + ' closure deferred for cargo');
  }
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
  const reversible = initial.relays.filter(relay => relay.reversible);
  const expected = {doubleWatch: ['or', '77'], oldOrders: ['xor', '76']}[level.id];
  assert.deepEqual(reversible.map(({mode, gate}) => [mode, `${gate.row + 1}${gate.col + 1}`]), expected ? [expected] : []);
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
  if (level.id === 'restoreTheCascade') {
    assert.equal(level.moves,24);
    assert.deepEqual(initial.goals,{water:40,leaf:0,crate:3,crust:5});
    assert.deepEqual(initial.currents.map(route => route.cells.map(({row,col}) => [row,col+1])),
      [3,4,5,6,7].map(col => Array.from({length:9},(_,row) => [row,col])));
    assert.deepEqual(initial.currents.filter(route => route.cells.some(({row,col}) => initial.crust[row][col]))
      .map(route => route.id), ['drop1','drop3']);
    assert.equal(initial.currents.reduce((cells, route) => cells + route.cells.length, 0),45);
    // Six distinct valid routes fit the mask; only the route count should reject them.
    const six = [2,3,4,5,6,7].map(col => ({
      id: 'column'+col, closure:'edgeWrap', entry:'top', exit:'bottom',
      cells:Array.from({length:9},(_,row) => ({row,col:col-1})),
    }));
    assert.throws(() => createPuzzle({...level,currents:six}), /one to five routes/);
  }
  return initial;
}

function verifyFinaleFlow(level, commands) {
  let state = createPuzzle(withCompanion(level, 'artificer'));
  const stages = new Set();
  for (const {from, to} of decode(commands)) {
    const turn = playTurn(state, from, to);
    for (const step of turn.steps.filter(step => step.kind === 'current')) {
      stages.add(step.cells.length);
      assert.equal(step.currentMotions.length, step.cells.length, 'every thawed cell moves once');
      for (const routeId of step.currentRouteIds) {
        const motions = step.currentMotions.filter(motion => motion.routeId === routeId);
        assert.equal(motions.length, 9, 'each active column moves independently');
        for (const {from: start, to: end, wrap} of motions) {
          assert.equal(end.col, start.col);
          assert.equal(end.row, (start.row + 1) % 9);
          assert.deepEqual(wrap, start.row === 8 ? {entry:'top',exit:'bottom'} : undefined);
        }
      }
    }
    state = turn.state;
  }
  assert.deepEqual([...stages], [27,36,45], 'the two iced lanes thaw independently');
}

async function verify() {
  const rules = await import('../../../services/leaderboards/src/dune-rules.js');
  assert.equal(contentVersion, 'chapter-15-3');
  assert.equal(rules.content.contentVersion, contentVersion);
  assert.equal(LEVEL_ORDER.length, 150);
  assert.equal(new Set(LEVEL_ORDER).size, 150);
  assert.deepEqual(
    rules.content.levels,
    LEVEL_ORDER.map(id => ({id, moves: LEVELS[id].moves, chapter: LEVELS[id].chapter ?? 'oasis'})),
    'published catalog matches all 150 authored levels in order',
  );
  assert.deepEqual(LEVEL_ORDER.slice(120, 140), chapterIds);
  assert.deepEqual(Object.keys(historical['chapter-12-1']), oldIds);
  assert.deepEqual(Object.keys(waterfall), WATERFALL_LEVEL_ORDER);
  assert.deepEqual(Object.keys(gates), GATES_OF_MOLOCH_LEVEL_ORDER);
  assert.equal(nextLevel(oldIds), 'stillLip');
  assert.equal(nextLevel(LEVEL_ORDER.slice(0, 130)), 'twinBolts');
  assert.equal(nextLevel(LEVEL_ORDER.slice(0, 140)), 'frozenDescent');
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
  verifyFinaleFlow(LEVELS.restoreTheCascade, waterfall.restoreTheCascade.standard.artificer);
  playback(LEVELS.doubleWatch, null,
    '5262 3646 6566 8384 6373 7373 4757 3536 6465 5657 3848 4858 4748 3536 5556 5666 4656 7888',
    {requireHeldCrate: true});
  verifyLogic();
  console.log('Campaign 14 checks passed: 200 primary routes, version caps, masks, currents, cargo, and grouped relay recovery.');
  return routes;
}

module.exports = {chapterIds, contentVersion, LEVELS, MAP_DESTINATIONS, oldIds, playback, verify};
if (require.main === module) verify().catch(error => {console.error(error); process.exitCode = 1;});

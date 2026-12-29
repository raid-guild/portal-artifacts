const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, filename);

const { createPuzzle, playTurn } = require('../src/game/core.ts');
const { LEVEL_ORDER } = require('../src/game/levels.ts');
const { CHAPTER_12_OPENING_LEVELS, RELAY_LEVEL } = require('../src/game/experiments/relay.ts');

const [silent, twin, gantry] = CHAPTER_12_OPENING_LEVELS;
const coordinate = (cell) => ({ row: Number(cell[0]) - 1, col: Number(cell[1]) - 1 });
const tileAt = (board, cell) => board[cell.row][cell.col];
const jsonCopy = value => JSON.parse(JSON.stringify(value));

function authoredState(level) {
  const state = createPuzzle(level);
  assert(!LEVEL_ORDER.includes(level.id), 'opening boards remain private playtests');
  assert.equal(state.moves, level.moves);
  assert.deepEqual(state.goals, { water: 0, leaf: 0, crate: level.crates.length });
  assert.deepEqual(state.symbols, RELAY_LEVEL.symbols);
  assert.equal(state.squareMatches, true);
  assert.equal(state.keeperTarget, Number.MAX_SAFE_INTEGER);
  assert.deepEqual(state.mask, level.boardLayout.map(row => [...row].map(cell => cell === '#')));
  assert.deepEqual(state.relays, level.relays.map(relay => ({ ...relay, open: false })));
  assert(state.relays.every(({ gate }) => tileAt(state.board, gate) === null));
  return state;
}

function replay(level, route, expectedOpenings, { win = true, scarabMoves = [], inspect } = {}) {
  const initial = authoredState(level);
  const cargo = new Set(level.crates.map(cell => {
    const tile = tileAt(initial.board, cell);
    assert.equal(tile.kind, 'crate');
    return tile.id;
  }));
  assert.equal(cargo.size, level.crates.length);
  const commands = route.split(' ');
  const openings = [];
  const delivered = new Set();
  const firedScarabs = [];
  let state = initial;
  for (const [index, command] of commands.entries()) {
    const from = coordinate(command.slice(0, 2)), to = coordinate(command.slice(2));
    const turn = playTurn(state, from, to);
    const move = index + 1;
    assert(turn.valid, `${level.title} move ${move}: ${command}`);
    assert.equal(turn.state.moves, initial.moves - move);
    assert.equal(turn.shuffled, false);
    assert.equal(turn.stats.companionGrants, 0);
    assert.deepEqual(jsonCopy(turn), jsonCopy(playTurn(jsonCopy(state), from, to)), 'JSON round trip preserves the turn');
    if (turn.stats.powersActivated.scarab > 0) firedScarabs.push(move);
    for (const step of turn.steps) {
      for (const link of step.relaysOpened ?? []) openings.push([move, link]);
      for (const delivery of step.deliveries ?? []) {
        assert.equal(delivery.cell.row, 8, 'every crate reaches the bottom edge');
        assert(cargo.has(delivery.id), 'delivery belongs to an authored cargo tile');
        assert(!delivered.has(delivery.id), 'a crate delivers exactly once');
        delivered.add(delivery.id);
      }
    }
    inspect?.(move, turn, initial);
    state = turn.state;
  }
  assert.deepEqual(openings, expectedOpenings, 'switches open the linked gates in the expected order');
  assert.deepEqual(firedScarabs, scarabMoves);
  if (win) {
    assert.equal(state.status, 'won');
    assert.deepEqual(delivered, cargo);
    assert.equal(state.goals.crate, 0);
    assert(state.relays.every(relay => relay.open));
  } else {
    assert.equal(state.status, 'playing');
  }
  assert.deepEqual(createPuzzle(level), initial, 'retry restores the authored board and RNG');
  return initial;
}

assert.deepEqual(silent.opening, [coordinate('33'), coordinate('43')]);
assert.equal(twin.opening, undefined);
assert.equal(gantry.opening, undefined);

replay(silent, '3343 6566 7787 6373 9596', [[1, 0]], {
  inspect(move, turn) {
    if (move === 1) assert.equal(turn.state.goals.crate, 1, 'opening the hoist does not immediately deliver the crate');
  },
});
replay(twin, '1222 4748 8191 3545 8586 9596 4344 8595', [[1, 0], [2, 1]]);
replay(twin, '4748 1222 8191 8586 9596 8595', [[1, 1], [2, 0]]);

function inspectStack(move, turn, initial) {
  const upper = coordinate('58'), lower = coordinate('68');
  const ids = [upper, lower].map(cell => tileAt(initial.board, cell).id);
  assert.notEqual(ids[0], ids[1], 'stacked cargo retains two distinct identities');
  for (const step of turn.steps) {
    if (!step.relays[2].open) {
      assert.deepEqual([upper, lower].map(cell => tileAt(step.board, cell).id), ids, 'closed lower gate supports the stack');
    }
  }
  if (move === 6) {
    assert.deepEqual(turn.steps.flatMap(step => step.deliveries ?? []).map(delivery => delivery.id),
      [ids[1], ids[0]], 'the lower crate delivers before the upper crate');
  }
}

replay(gantry, '3132 5152 7475 3747 8898 8797 5859 3646 7383 4252 6474 9192',
  [[1, 0], [3, 2], [4, 1]], { inspect: inspectStack });
replay(gantry, '3132 5152 7475 3747 8595 4546 7677 7383 3343 2333',
  [[1, 0], [3, 2], [4, 1]], { inspect: inspectStack, scarabMoves: [6, 10] });
replay(gantry, '1213 5363 5253', [[2, 2], [3, 1]], {
  win: false,
  scarabMoves: [3],
  inspect(move, turn) {
    if (move === 3) {
      const targets = turn.steps.flatMap(step => step.effects ?? []).filter(effect => effect.power === 'scarab')
        .flatMap(effect => effect.targets);
      assert.deepEqual(targets, [coordinate('85'), turn.state.relays[1].switch], 'a direct Scarab hit triggers the remote switch');
    }
  },
});
console.log('Chapter 12 opening checks passed: five winning routes, both twin opening orders, stacked cargo, deterministic retry/replay, and Scarab switch targeting.');

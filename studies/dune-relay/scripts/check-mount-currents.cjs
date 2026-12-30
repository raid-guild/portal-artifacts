const assert = require('node:assert/strict');
const { companions, withCompanion } = require('./author-waterfall-routes.cjs');
const { createPuzzle, legalMove, playTurn } = require('../src/game/core.ts');
const { mountCell } = require('../src/game/mountMolochBoard.ts');
const { MOUNT_CURRENT_BOARDS } = require('../src/game/mountCurrentBoards.ts');
const witnesses = require('./fixtures/mount-current-winning-routes.json');

const code = cell => (cell.row + 1) * 10 + cell.col + 1;
const tileAt = (board, cell) => board[cell.row][cell.col];
const frozenRoutes = puzzle => puzzle.currents.filter(route =>
  route.cells.some(cell => tileAt(puzzle.crust, cell) > 0)).map(route => route.id);

const eye = createPuzzle(MOUNT_CURRENT_BOARDS.eyeOfMountain);
assert.deepEqual(frozenRoutes(eye), ['eyeLoop']);
assert.equal(eye.currents[0].cells.length, 24);
assert.deepEqual(eye.currents[0].cells.slice(0, 7).map(code), [22,23,24,25,26,27,28]);
for (const cell of eye.currents[0].cells) assert(cell.row === 1 || cell.row === 7 || cell.col === 1 || cell.col === 7);

const lava = createPuzzle(MOUNT_CURRENT_BOARDS.lavaRising);
assert.deepEqual(frozenRoutes(lava), ['rise1', 'rise3']);
assert.equal(lava.currents.length, 5);
for (const [index, route] of lava.currents.entries()) {
  assert.equal(route.closure, 'edgeWrap');
  assert.equal(route.entry, 'bottom');
  assert.equal(route.exit, 'top');
  assert.deepEqual(route.cells.map(code), Array.from({length: 9}, (_, row) => (9 - row) * 10 + index + 3));
}
assert.equal(lava.board[0][1].kind, 'crate');
assert.equal(lava.board[0][7].kind, 'crate');

const twins = createPuzzle(MOUNT_CURRENT_BOARDS.twinCrucibles);
assert.deepEqual(frozenRoutes(twins), ['westCrucible', 'eastCrucible']);
assert.deepEqual(twins.currents.map(route => route.cells.length), [18, 18]);
assert.deepEqual(twins.currents.map(route => route.cells.slice(0, 2).map(code)), [[21, 22], [26, 36]]);
assert(twins.currents.every(route => route.cells.every(cell => cell.col !== 4)));

function replay(level, companion, commands, banScarab) {
  assert.match(commands, /^[1-9]{4}( [1-9]{4})*$/);
  let puzzle = createPuzzle(withCompanion(level, companion));
  assert(legalMove(puzzle.board, true), level.id + ' legal opening');
  const active = new Set(), delivered = new Set(), wet = new Set();
  let grants = 0, scarabs = 0, moves = 0, wraps = 0;
  const cargoIds = (level.crates ?? []).map(cell => tileAt(puzzle.board, cell).id);
  for (const command of commands.split(' ')) {
    const from = mountCell(Number(command.slice(0, 2))), to = mountCell(Number(command.slice(2)));
    const label = `${level.id}/${companion ?? 'no grants'} #${moves + 1}: ${command}`;
    assert.equal(puzzle.status, 'playing', label);
    const before = JSON.stringify(puzzle);
    const turn = playTurn(puzzle, from, to);
    assert(turn.valid && !turn.shuffled, label + ' legal, no reshuffle');
    assert.equal(turn.state.moves, puzzle.moves - 1, label);
    assert.equal(JSON.stringify(puzzle), before, label + ' immutable input');
    assert.equal(JSON.stringify(turn), JSON.stringify(playTurn(JSON.parse(before), from, to)), label + ' serialized replay');
    grants += turn.stats.companionGrants;
    scarabs += turn.stats.powersActivated.scarab ?? 0;
    let board = puzzle.board;
    for (const step of turn.steps) {
      if (step.kind === 'current') {
        for (const id of step.currentRouteIds) {
          const route = puzzle.currents.find(candidate => candidate.id === id);
          assert(route.cells.every(cell => tileAt(step.crust, cell) === 0), label + ' only thawed routes move');
          for (const [index, source] of route.cells.entries()) {
            const destination = route.cells[(index + 1) % route.cells.length];
            assert.deepEqual(tileAt(step.board, destination), tileAt(board, source), label + ' rotate full, unique tile');
            if (index === route.cells.length - 1 && route.closure === 'edgeWrap') {
              assert(step.currentMotions.some(motion => motion.routeId === id
                && motion.tileId === tileAt(board, source).id
                && motion.wrap?.entry === 'bottom' && motion.wrap?.exit === 'top'), label + ' correct uphill wrap');
              wraps++;
            }
          }
          active.add(id);
        }
        const tileIds = step.board.flat().filter(Boolean).map(tile => tile.id);
        assert.equal(new Set(tileIds).size, tileIds.length, label + ' no cloned tiles');
      }
      for (const delivery of step.deliveries ?? []) {
        assert(cargoIds.includes(delivery.id) && !delivered.has(delivery.id), label + ' authored crate delivered once');
        assert.equal(delivery.cell.row, 8, label + ' cargo reaches outer shaft bottom');
        delivered.add(delivery.id);
      }
      for (const collection of step.collections ?? []) {
        if (collection.kind !== 'condensation') continue;
        const coordinate = code(collection.cell);
        assert(!wet.has(coordinate), label + ' collector credited once');
        assert(tileAt(step.wet, collection.cell), label + ' collector visibly wet');
        wet.add(coordinate);
      }
      board = step.board;
    }
    moves++;
    puzzle = turn.state;
  }
  assert.equal(puzzle.status, 'won', level.id);
  assert(Object.values(puzzle.goals).every(value => value === 0));
  assert.deepEqual([...active].sort(), level.currents.map(route => route.id).sort(), level.id + ' all thawed currents saw real motion');
  if (level.id === "lavaRising") assert(wraps >= 5);
  assert.equal(delivered.size, level.goals.crate ?? 0);
  assert.equal(wet.size, level.goals.condensation ?? 0);
  if (!companion) assert.equal(grants, 0);
  if (banScarab) assert.equal(scarabs, 0);
  return moves;
}

for (const [id, level] of Object.entries(MOUNT_CURRENT_BOARDS)) {
  const fixture = witnesses[id];
  const standard = companions.map(companion => replay(level, companion, fixture.standard[companion], false));
  const noScarab = companions.map(companion => replay(level, companion, fixture.noScarab[companion], true));
  const noGrants = replay(level, null, fixture.noGrants, true);
  console.log(`${id} (${level.moves} moves): standard [${standard}], no Scarab [${noScarab}], no grants or Scarab ${noGrants}`);
}
console.log('Passed 39 deterministic no-purchase paths, terrain release/motion, cargo and collector credit.');

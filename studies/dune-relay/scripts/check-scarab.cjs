const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, filename);
const { createPuzzle, legalMove, playTurn, resolveAction } = require('../src/game/core.ts');
const { LEVEL_ORDER } = require('../src/game/levels.ts');
const { SCARAB_BOARDS, SCARAB_LEVEL } = require('../src/game/experiments/scarab.ts');
const { scarabFlight } = require('../src/game/experiments/scarabFlight.ts');
const route = require('./fixtures/scarab-winning-route.json');
const openingRoutes = require('./fixtures/scarab-opening-routes.json');

const cell = ([row, col]) => ({ row, col });
const allEffects = turn => turn.steps.flatMap(step => step.effects ?? []);
const scarabEffects = turn => allEffects(turn).filter(effect => effect.power === 'scarab');
const currentSteps = turn => turn.steps.filter(step => step.kind === 'current');
function hasSquare(board) {
  for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
    const tile = board[row][col];
    if (!tile || tile.jet || tile.power || tile.kind === 'crate' || tile.kind === 'seedpod') continue;
    if ([[row, col + 1], [row + 1, col], [row + 1, col + 1]].every(([r, c]) => {
      const neighbor = board[r][c];
      return neighbor && !neighbor.jet && !neighbor.power && neighbor.kind === tile.kind;
    })) return true;
  }
  return false;
}

const flightBounds = { left: 12, right: 438, top: 12, bottom: 438 };
const takeoff = { x: 35, y: 200 };
const landing = { x: 410, y: 200 };
const flight = scarabFlight(takeoff, landing, flightBounds, 1);
assert.equal(flight.frame(0).x, takeoff.x);
assert.equal(flight.frame(0).y, takeoff.y);
assert.equal(flight.frame(1).x, landing.x);
assert.equal(flight.frame(1).y, landing.y);
assert.equal(flight.frame(1).rotation, Math.PI / 2);
assert(flight.duration <= 510);
assert(flight.frame(0.285).x < flight.frame(0.095).x, 'the loop doubles back before moving onward');
assert(flight.frame(0.19).y > takeoff.y + 35, 'the loop visibly departs the direct path');
assert(flight.frame(0.38 + 0.45 / 6).y > takeoff.y);
assert(flight.frame(0.38 + 0.45 / 2).y < takeoff.y);
assert(flight.frame(0.38 + 0.45 * 5 / 6).y > takeoff.y, 'flight zig-zags to both sides');
assert.equal(flight.frame(0.94).y, landing.y, 'the final approach holds a clear aim');
assert(new Set(Array.from({length: 21}, (_, index) => flight.frame(index / 20).scaleX)).size > 10, 'the wings visibly beat');
const cornerFlight = scarabFlight({ x: 25, y: 25 }, { x: 420, y: 25 }, flightBounds, -1);
assert(cornerFlight.frame(0.19).y > 60, 'the first loop bends away from a nearby edge');
for (const motion of [flight, cornerFlight, scarabFlight({ x: 25, y: 25 }, { x: 25, y: 75 }, flightBounds, 1)]) {
  for (let sample = 0; sample <= 100; sample++) {
    const frame = motion.frame(sample / 100);
    assert(frame.x >= flightBounds.left && frame.x <= flightBounds.right);
    assert(frame.y >= flightBounds.top && frame.y <= flightBounds.bottom);
    assert(Number.isFinite(frame.rotation));
  }
}

assert(!LEVEL_ORDER.includes(SCARAB_LEVEL.id));
let puzzle = createPuzzle(SCARAB_LEVEL);
assert.equal(puzzle.board[4][5].id, 42);
assert(!hasSquare(puzzle.board));
const crateId = puzzle.board[5][6].id;
for (const [index, pair] of route.entries()) {
  const turn = playTurn(puzzle, ...pair.map(cell));
  assert(turn.valid, `witness move ${index + 1}`);
  assert.equal(turn.state.moves, puzzle.moves - 1);
  assert.equal(currentSteps(turn).length, 1);
  assert(!hasSquare(turn.state.board), 'ends on a settled board');
  if (turn.state.status === 'playing') assert(legalMove(turn.state.board, true), 'remains playable');
  if (index === 0) {
    assert.deepEqual(turn.powersCreated, [{ cell: cell([4, 4]), power: 'scarab' }]);
    assert.equal(turn.stats.symbolsCleared.water, 3);
    assert.equal(turn.stats.powersActivated.scarab ?? 0, 0);
    assert.deepEqual(turn.state.board[4][5], { id: 42, kind: 'water', power: 'scarab' });
    assert.deepEqual(currentSteps(turn)[0].currentMotions.find(motion => motion.tileId === 42), {
      routeId: 'east', tileId: 42, from: cell([4, 4]), to: cell([4, 5]),
    });
    assert(currentSteps(turn)[0].currentMotions.some(motion => motion.wrap?.entry === 'left' && motion.wrap?.exit === 'right'));
  }
  if (index === 1) {
    assert.deepEqual(turn, playTurn(puzzle, ...pair.map(cell)), 'same input gives the same turn and RNG state');
    assert.deepEqual(scarabEffects(turn), [{ cell: cell([4, 5]), power: 'scarab', targets: [cell([8, 1]), cell([0, 8])] }]);
    assert.equal(turn.stats.powersActivated.scarab, 1);
    assert.equal(turn.stats.symbolsCleared.water, 1);
    assert.equal(turn.state.goals.water, 22);
    const swapFire = playTurn(puzzle, cell([4, 5]), cell([4, 4]));
    assert.equal(scarabEffects(swapFire).length, 1);
    assert.equal(currentSteps(swapFire).length, 1);
    const freeSwap = resolveAction(puzzle, { kind: 'freeSwap', from: cell([4, 5]), to: cell([4, 4]) });
    assert.equal(freeSwap.state.moves, puzzle.moves);
    assert.equal(currentSteps(freeSwap).length, 0);
  }
  if (index < route.length - 1) assert(turn.state.board.flat().some(tile => tile?.id === crateId), 'cargo survives powers');
  if (index === route.length - 1) {
    assert(turn.steps.some(step => step.deliveries?.some(delivery => delivery.id === crateId)));
    assert.equal(turn.stats.cratesDelivered, 1);
    const finalMove = playTurn({ ...puzzle, moves: 1 }, ...pair.map(cell));
    assert.equal(finalMove.state.moves, 0);
    assert.equal(finalMove.state.status, 'won');
    assert.equal(currentSteps(finalMove).length, 1);
    const loss = playTurn({ ...puzzle, moves: 1, goals: { ...puzzle.goals, water: 100 } }, ...pair.map(cell));
    assert.equal(loss.state.status, 'lost');
    assert.equal(currentSteps(loss).length, 1);
  }
  puzzle = turn.state;
}
assert.equal(puzzle.status, 'won');
assert.equal(puzzle.moves, 15);
assert.deepEqual(puzzle.goals, { water: 0, leaf: 0, crate: 0 });

function fixture(entries, { goals = { water: 60, leaf: 0 }, salt = [] } = {}) {
  const board = Array.from({ length: 9 }, () => Array(9).fill(null));
  const mask = board.map(row => row.map(() => false));
  const crust = board.map(row => row.map(() => 0));
  for (const [row, col, kind, extra] of entries) {
    board[row][col] = { id: row * 9 + col + 1, kind, ...extra };
    mask[row][col] = true;
  }
  for (const [row, col] of salt) {
    crust[row][col] = 2;
    mask[row][col] = true;
  }
  return { ...createPuzzle(SCARAB_LEVEL), board, mask, crust, goals, currents: undefined };
}

const squareOnly = fixture([[0, 1, 'water'], [1, 1, 'gear'], [1, 2, 'water'], [2, 1, 'water'], [2, 2, 'water']]);
const squareMove = [cell([0, 1]), cell([1, 1])];
assert.notDeepEqual(legalMove(squareOnly.board), squareMove);
assert.deepEqual(legalMove(squareOnly.board, true), squareMove);
const legacyTurn = playTurn({ ...squareOnly, squareMatches: undefined }, ...squareMove);
assert.equal(legacyTurn.valid, false);
assert.deepEqual(legacyTurn.stats.powersCreated, { jet: 0, flywheel: 0, prism: 0 });
assert.equal(playTurn(squareOnly, ...squareMove).powersCreated[0]?.power, 'scarab');

const baseSquare = [[1, 2, 'water'], [2, 2, 'gear'], [2, 3, 'water'], [3, 2, 'water'], [3, 3, 'water']];
const four = [[2, 4, 'water'], [2, 5, 'water']];
for (const [extra, expected] of [
  [[[2, 4, 'water']], 'scarab'], // Square plus a three-in-a-row
  [[...four], 'jet'],
  [[...four, [4, 3, 'water']], 'flywheel'],
  [[...four, [4, 3, 'water'], [2, 6, 'water']], 'prism'],
  [[[3, 4, 'water'], [2, 4, 'water']], 'scarab'], // Connected squares and parallel lines
]) {
  const state = fixture([...baseSquare, ...extra]);
  const turn = playTurn(state, cell([1, 2]), cell([2, 2]));
  assert.deepEqual(turn.powersCreated.slice(0, 1), [{ cell: cell([2, 2]), power: expected }]);
  assert.equal(turn.powersCreated.length, 1, 'one power for the connected component');
}

const currentMatch = fixture([
  [0, 0, 'leaf'], [0, 1, 'leaf'], [0, 2, 'gear'], [0, 3, 'leaf'],
  [4, 0, 'pennant'], [4, 1, 'gear'], [4, 2, 'water'], [4, 3, 'water'], [4, 4, 'key'],
  [4, 5, 'pennant'], [4, 6, 'gear'], [4, 7, 'leaf'], [4, 8, 'key'],
  [5, 3, 'water'], [5, 4, 'water'],
]);
currentMatch.currents = SCARAB_LEVEL.currents;
const currentTurn = playTurn(currentMatch, cell([0, 3]), cell([0, 2]));
assert.equal(currentSteps(currentTurn).length, 1);
const currentIndex = currentTurn.steps.findIndex(step => step.kind === 'current');
assert(currentTurn.steps.slice(currentIndex + 1).some(step => step.board[4][3]?.power === 'scarab'));
assert.equal(currentTurn.stats.powersCreated.scarab, 1, 'the post-current scan resolves squares');
assert(!hasSquare(currentTurn.state.board));

const damage = fixture([
  [0, 0, 'gear', { power: 'scarab' }],
  [1, 1, 'water', { power: 'prism' }],
  [2, 2, 'seedpod', { hp: 2 }],
  [4, 4, 'crate'],
  [5, 4, 'pennant'],
  [6, 3, 'water'], [6, 4, 'water'], [7, 3, 'water'], [7, 4, 'water'],
], { goals: { water: 10, leaf: 0, crate: 1, seedpod: 1, crust: 1 }, salt: [[3, 3]] });
const mixed = playTurn(damage, cell([0, 0]), cell([0, 0]));
const mixedClear = mixed.steps.find(step => step.kind === 'clear');
const targets = scarabEffects(mixed)[0].targets;
assert.equal(new Set(targets.map(target => JSON.stringify(target))).size, 2);
assert(targets.every(({ row, col }) => ['2,2', '3,3', '5,4'].includes(`${row},${col}`)));
assert(mixedClear.board[6][3]?.power === 'scarab', 'fresh Scarab survives an activation in its wave');
assert(mixed.state.board.flat().some(tile => tile?.power === 'prism'));
assert.equal(mixed.stats.saltHits, targets.some(({ row, col }) => row === 3 && col === 3) ? 1 : 0);
assert.equal(mixed.stats.seedpodHits, targets.some(({ row, col }) => row === 2 && col === 2) ? 1 : 0);
const origin = [0, 0, 'gear', { power: 'scarab' }];
const activateAtOrigin = entries => {
  const puzzle = { ...fixture([origin, ...entries]), seed: 1 };
  return scarabEffects(playTurn(puzzle, cell([0, 0]), cell([0, 0])))[0].targets;
};
assert.deepEqual(activateAtOrigin([
  [0, 1, 'water'], [8, 7, 'water'], [8, 8, 'water'],
]), [cell([8, 7]), cell([8, 8])], 'two remote targets take priority over an adjacent goal tile');
assert.deepEqual(activateAtOrigin([
  [0, 1, 'water'], [8, 7, 'gear'],
]), [cell([0, 1]), cell([8, 7])], 'one remote target leaves room for a useful adjacent fallback');
assert.deepEqual(activateAtOrigin([
  [0, 1, 'gear'], [1, 0, 'water'],
]), [cell([1, 0]), cell([0, 1])], 'two adjacent targets keep the useful hit first when no remote targets remain');

const sparse = fixture([[0, 0, 'gear', { power: 'scarab' }], [1, 2, 'water', { power: 'prism' }], [2, 2, 'water']]);
assert.deepEqual(scarabEffects(playTurn(sparse, cell([0, 0]), cell([0, 0])))[0].targets, [cell([2, 2])]);
const empty = fixture([[0, 0, 'gear', { power: 'scarab' }], [1, 2, 'water', { power: 'prism' }]]);
assert.deepEqual(scarabEffects(playTurn(empty, cell([0, 0]), cell([0, 0])))[0].targets, []);

const comboLeft = cell([0, 0]);
const comboRight = cell([0, 1]);
const runCombo = (entries, options = {}, seed = 1) => {
  const state = { ...fixture([origin, ...entries], options), seed };
  const turn = playTurn(state, comboLeft, comboRight);
  assert.deepEqual(turn, playTurn(state, comboLeft, comboRight), 'combo hits and RNG are deterministic');
  return turn;
};
const comboClear = turn => turn.steps.find(step => step.kind === 'clear');
for (const direction of ['row', 'column']) {
  const onSameLane = direction === 'row' ? [3, 7] : [7, 4];
  const localWitness = direction === 'row' ? [0, 5] : [4, 0];
  const turn = runCombo([
    [0, 1, 'gear', { jet: direction }], [...localWitness, 'leaf'],
    [3, 4, 'water'], [...onSameLane, 'water'], [7, 5, 'water'],
    [3, 5, 'crate'], [4, 5, 'gear'],
  ], {}, 5);
  const clear = comboClear(turn);
  const destinations = [cell([3, 4]), cell([7, 5])];
  assert.deepEqual(turn.stats.combinations, { 'jet+scarab': 1 });
  assert.equal(turn.stats.powersActivated.jet, 1, 'the two transported beams share a single partner activation');
  assert.deepEqual(scarabEffects(turn).slice(0, 2), destinations.map(destination => ({
    cell: comboRight, power: 'scarab', targets: [destination], carried: direction,
  })));
  assert.deepEqual(clear.jets, destinations.map(destination => ({ cell: destination, direction })));
  assert.deepEqual(clear.sequence.map(({ kind }) => kind), ['effect', 'jet', 'effect', 'jet']);
  assert.equal(clear.board[localWitness[0]][localWitness[1]].kind, 'leaf', 'the original Jet cell launches no beam');
  assert.equal(clear.board[3][5].kind, 'crate', 'a transported beam cannot destroy cargo');
}

function timedObstacleHits(events) {
  return events.flatMap(({ after, hits }) => hits.map(({ cell, hp }) => [after, cell.row, cell.col, hp]));
}
const splitJet = comboClear(runCombo([
  [0, 1, 'gear', { jet: 'row' }], [3, 3, 'water'], [7, 5, 'water'],
  [3, 4, 'seedpod', { hp: 2 }], [7, 4, 'seedpod', { hp: 2 }],
], { salt: [[3, 6], [7, 6]] }));
assert.deepEqual(splitJet.jets.map(beam => beam.cell.row), [3, 7]);
assert.deepEqual(timedObstacleHits(splitJet.crustEvents), [[1, 3, 6, 1], [3, 7, 6, 1]]);
assert.deepEqual(timedObstacleHits(splitJet.podEvents), [[1, 3, 4, 1], [3, 7, 4, 1]]);

const overlappingJet = comboClear(runCombo([
  [0, 1, 'gear', { jet: 'row' }], [3, 3, 'water'], [3, 7, 'water'],
  [3, 4, 'seedpod', { hp: 2 }],
], { salt: [[3, 6]] }));
assert.deepEqual(overlappingJet.jets.map(beam => beam.cell.row), [3, 3]);
assert.deepEqual(timedObstacleHits(overlappingJet.crustEvents), [[1, 3, 6, 1]], 'overlapping beams reveal one salt hit with the first beam');
assert.deepEqual(timedObstacleHits(overlappingJet.podEvents), [[1, 3, 4, 1]], 'overlapping beams reveal one pod hit with the first beam');

// A short route on the served playtest board creates and uses a column Jet.
let jetWitness = createPuzzle(SCARAB_LEVEL);
let witnessTurn;
for (const pair of [[[4, 5], [4, 4]], [[7, 5], [8, 5]], [[3, 5], [3, 6]], [[4, 6], [4, 7]]]) {
  witnessTurn = playTurn(jetWitness, ...pair.map(cell));
  assert(witnessTurn.valid);
  jetWitness = witnessTurn.state;
}
assert.deepEqual(witnessTurn.stats.combinations, { 'jet+scarab': 1 });
assert.deepEqual(witnessTurn.steps.flatMap(step => step.jets), [
  { cell: cell([7, 6]), direction: 'column' }, { cell: cell([1, 4]), direction: 'column' },
]);

const carriedWheel = runCombo([
  [0, 1, 'gear', { power: 'flywheel' }], [0, 2, 'leaf'],
  [5, 4, 'water'], [5, 6, 'water'], [4, 5, 'seedpod', { hp: 2 }], [6, 5, 'gear'],
], { salt: [[5, 5]] }, 5);
const wheelClear = comboClear(carriedWheel);
assert.deepEqual(carriedWheel.stats.combinations, { 'flywheel+scarab': 1 });
assert.equal(carriedWheel.stats.powersActivated.flywheel, 1);
assert.deepEqual(wheelClear.effects.map(({ cell, power }) => ({ cell, power })), [
  { cell: comboRight, power: 'scarab' }, { cell: cell([5, 4]), power: 'flywheel' },
  { cell: comboRight, power: 'scarab' }, { cell: cell([5, 6]), power: 'flywheel' },
]);
for (const blast of wheelClear.effects.filter(effect => effect.power === 'flywheel')) {
  assert(blast.targets.every(target => Math.abs(target.row - blast.cell.row) <= 1 && Math.abs(target.col - blast.cell.col) <= 1));
  assert(blast.targets.some(target => target.row === 5 && target.col === 5), 'the remote blast areas overlap on the salt');
}
assert.equal(wheelClear.board[0][2].kind, 'leaf', 'the transported Flywheel does not also explode locally');
assert.equal(carriedWheel.stats.saltHits, 1);
assert.equal(carriedWheel.stats.seedpodHits, 1);
assert.equal(wheelClear.board[4][5].hp, 1);
assert.equal(wheelClear.crust[5][5], 1);
assert.equal(carriedWheel.stats.symbolsCleared.water, 2);
assert.equal(carriedWheel.stats.symbolsCleared.gear, 1, 'the gear in both blast areas is credited once');

const timedWheel = comboClear(runCombo([
  [0, 1, 'gear', { power: 'flywheel' }], [5, 4, 'water'], [5, 6, 'water'],
  [4, 3, 'seedpod', { hp: 2 }], [4, 5, 'seedpod', { hp: 2 }], [4, 7, 'seedpod', { hp: 2 }],
], { salt: [[6, 3], [5, 5], [6, 7]] }, 4));
assert.deepEqual(timedWheel.effects.filter(effect => effect.power === 'flywheel').map(effect => effect.cell), [cell([5, 4]), cell([5, 6])]);
assert.deepEqual(timedObstacleHits(timedWheel.crustEvents), [[1, 5, 5, 1], [1, 6, 3, 1], [3, 6, 7, 1]], 'first-only and shared salt reveal at the first blast, second-only salt at the second');
assert.deepEqual(timedObstacleHits(timedWheel.podEvents), [[1, 4, 3, 1], [1, 4, 5, 1], [3, 4, 7, 1]], 'first-only and shared pods reveal at the first blast, second-only pods at the second');

const otherScarab = [0, 1, 'water', { power: 'scarab' }];
const landings = [[2, 2], [3, 4], [6, 6], [8, 8], [8, 6], [6, 2], [2, 7]];
for (let available = 0; available <= landings.length; available++) {
  const samples = landings.slice(0, available);
  const state = fixture([origin, otherScarab, [4, 0, 'water', {power:'prism'}], [4, 8, 'crate'],
    ...samples.map(position => [...position, 'water'])]);
  for (const [from, to] of [[comboLeft, comboRight], [comboRight, comboLeft]]) {
    const action = playTurn(state, from, to);
    const effects = scarabEffects(action);
    const hits = effects.flatMap(effect => [...effect.targets, ...(effect.paired.target ? [effect.paired.target] : [])]);
    assert.deepEqual(action, playTurn(state, from, to), 'pair and refill repeat exactly');
    assert.deepEqual(action.stats.combinations, { 'scarab+scarab': 1 });
    assert.equal(action.stats.powersActivated.scarab, 2);
    assert.equal(hits.length, Math.min(available, 6));
    assert.equal(new Set(hits.map(hit => JSON.stringify(hit))).size, hits.length);
    assert.equal(effects.length, Math.min(3, Math.ceil(available / 2)));
    for (const effect of effects) {
      assert.deepEqual(effect.cell, from);
      assert.deepEqual(effect.paired.cell, to);
      assert.equal(effect.targets.length, 1);
    }
    assert.equal(effects.filter(effect => effect.paired.target).length, Math.min(3, Math.floor(available / 2)));
    assert(hits.every(hit => samples.some(([row,col]) => hit.row === row && hit.col === col)));
  }
}
const legacyPair = fixture([origin, otherScarab, ...landings.map(position => [...position,'water'])]);
delete legacyPair.pairedScarabs;
const legacyEffects = scarabEffects(playTurn(legacyPair, comboLeft, comboRight));
assert.equal(legacyEffects.flatMap(effect => effect.targets).length, 4);
assert(legacyEffects.every(effect => effect.paired === undefined));

const pairedObstacles = fixture([origin, otherScarab, [2, 2, 'seedpod', {hp:2}]], {salt:[[6,6]]});
const pairedImpact = comboClear(playTurn(pairedObstacles, comboLeft, comboRight));
assert.deepEqual(timedObstacleHits(pairedImpact.podEvents), [[0, 2, 2, 1]]);
assert.deepEqual(timedObstacleHits(pairedImpact.crustEvents), [[0, 6, 6, 1]]);

const prismBoard = fixture([
  [0, 0, 'water', { power: 'scarab' }], [0, 1, 'key', { power: 'prism' }],
  [2, 2, 'water', { cycleBaseKind: 'leaf' }], [3, 7, 'water'],
  [4, 0, 'leaf'], [7, 2, 'leaf', { power: 'prism' }], [8, 8, 'gear'],
]);
const prismTurn = playTurn(prismBoard, comboLeft, comboRight);
const convert = prismTurn.steps.find(step => step.kind === 'convert');
assert.deepEqual(prismTurn.stats.combinations, { 'prism+scarab': 1 });
assert.equal(convert.effects[0].convertedTo, 'scarab');
assert.equal(convert.effects[0].selected, 'water');
assert.deepEqual(convert.effects[0].targets, [cell([2, 2]), cell([3, 7])]);
assert.equal(convert.board[2][2].power, 'scarab');
assert.equal(convert.board[2][2].cycleBaseKind, undefined);
assert.equal(convert.board[4][0].power, undefined);
assert.equal(prismTurn.stats.powersActivated.prism, 1);
assert.equal(prismTurn.stats.powersActivated.scarab, 3);
assert.equal(prismTurn.stats.symbolsCleared.water, 2, 'converted originals receive one color credit each');
assert(prismTurn.state.board.flat().some(tile => tile?.id === prismBoard.board[7][2].id), 'idle Prism survives the chain');
assert.equal(scarabEffects(prismTurn).filter(effect => effect.converted).length, 2);
assert.deepEqual(playTurn(prismBoard, comboRight, comboLeft).stats.combinations, { 'prism+scarab': 1 });

const denseEntries = [
  [0, 0, 'water', { power: 'scarab' }], [0, 1, 'key', { power: 'prism' }],
];
for (let index = 2; index < 81; index++) {
  const row = Math.floor(index / 9), col = index % 9;
  denseEntries.push([row, col, (row + col) % 2 === 0 ? 'water' : 'gear']);
}
const denseBoard = fixture(denseEntries, { goals: { water: 81, leaf: 0 } });
const denseTurn = playTurn(denseBoard, comboLeft, comboRight);
const copyCount = denseTurn.steps.find(step => step.kind === 'convert').effects[0].targets.length;
assert.equal(copyCount, 40);
assert.equal(denseTurn.stats.powersActivated.scarab, copyCount + 1, 'a dense wave activates each copy and the original once');
assert.equal(denseTurn.stats.symbolsCleared.water, copyCount, 'dense conversion credits each original water once');
assert(denseTurn.stats.tilesCleared <= 81, 'a dense conversion cannot clear the same tile twice');

for (let seed = 1; seed <= 80; seed++) {
  const state = createPuzzle({ ...SCARAB_LEVEL, seed });
  assert(!hasSquare(state.board), `opening seed ${seed} is stable`);
  assert(legalMove(state.board, true), `opening seed ${seed} is playable`);
}
assert.deepEqual(SCARAB_BOARDS.map(board => board.number), ['11.1', '11.2', '11.3']);
assert.equal(SCARAB_BOARDS[0].level, SCARAB_LEVEL, 'Winged Signal uses the original level object');
for (const { level } of SCARAB_BOARDS) {
  assert(!LEVEL_ORDER.includes(level.id), 'playtest boards have no campaign registration');
  assert.deepEqual(level.symbols, ['water', 'gear', 'leaf', 'pennant', 'key']);
  assert.equal(level.keeperTarget, Number.MAX_SAFE_INTEGER);
  const start = createPuzzle(level);
  assert(!hasSquare(start.board), 'initial board has no preformed squares');
  assert(legalMove(start.board, true), 'initial board has a legal move');
  assert.deepEqual(start.opening, level.opening);
  assert(playTurn(start, ...start.opening).valid, 'board-specific idle hint is legal');
}
const twinStart = createPuzzle(SCARAB_BOARDS[1].level);
assert.deepEqual(twinStart.mask.map(row => row.map(open => open ? '#' : '.').join('')), [
  '..#####..', '.#######.', '#########', '#########', '#########', '#########', '.#######.', '.#######.', '.#######.',
]);
assert.equal(twinStart.currents[0].closure, 'loop');
assert.deepEqual(twinStart.currents[0].cells.map(({ row, col }) => `${row}${col}`).join(' '), '22 23 24 25 26 36 46 45 44 43 42 32');
const arrayStart = createPuzzle(SCARAB_BOARDS[2].level);
assert.deepEqual(arrayStart.mask.map(row => row.map(open => open ? '#' : '.').join('')), [
  '##.###.##', '#########', '#########', '.#######.', '#########', '#########', '#########', '.#######.', '..#####..',
]);
assert.deepEqual(arrayStart.crust.flatMap((row, r) => row.flatMap((hp, c) => hp ? [[r, c, hp]] : [])), [[2, 1, 1], [2, 7, 1], [6, 1, 1], [6, 7, 1]]);
assert.equal(arrayStart.currents[0].closure, 'edgeWrap');
assert.equal(arrayStart.currents[0].entry, 'right');
assert.equal(arrayStart.currents[0].exit, 'left');
assert.deepEqual(arrayStart.currents[0].cells, Array.from({ length: 9 }, (_, index) => cell([4, 8 - index])));

for (const { board, scenario, remainingMoves, swaps } of openingRoutes) {
  const { level } = SCARAB_BOARDS.find(entry => entry.number === board);
  let state = createPuzzle(level);
  const leftId = state.board[3][2]?.id;
  const rightId = state.board[3][6]?.id;
  const cargoIds = new Set(state.board.flat().filter(tile => tile?.kind === 'crate').map(tile => tile.id));
  let combinations = 0;
  let delivered = 0;
  let saltBroken = 0;
  for (const [index, swap] of swaps.split(' ').entries()) {
    const turn = playTurn(state, ...swap.split('-').map(pair => cell([...pair].map(Number))));
    assert(turn.valid, `${board} ${scenario} move ${index + 1}`);
    assert.equal(turn.state.moves, state.moves - 1);
    assert.equal(currentSteps(turn).length, 1);
    assert.equal(turn.stats.companionGrants, 0);
    assert(!hasSquare(turn.state.board), 'each move finishes on a settled board');
    for (const step of turn.steps) {
      for (const delivery of step.deliveries ?? []) assert(cargoIds.delete(delivery.id), 'each crate exits once');
      const survivingIds = step.board.flat().filter(tile => tile?.kind === 'crate').map(tile => tile.id);
      assert.deepEqual(survivingIds.sort(), [...cargoIds].sort(), 'crate IDs survive until a delivery step');
    }
    combinations += Object.values(turn.stats.combinations).reduce((sum, count) => sum + count, 0);
    delivered += turn.stats.cratesDelivered;
    saltBroken += turn.stats.saltBlocksBroken;
    if (index === 0 && scenario === 'left cargo') {
      assert.deepEqual(turn.powersCreated[0], { cell: cell([6, 3]), power: 'scarab' });
      assert.equal(turn.state.board[5][2]?.id, leftId);
    }
    if (index === 0 && scenario === 'right cargo') assert.equal(turn.state.board[6][6]?.id, rightId);
    if (scenario === 'Jet carry') {
      if (index === 0) assert.equal(turn.state.board[1][3]?.power, 'scarab');
      if (index === 1) assert.equal(turn.state.board[2][3]?.jet, 'row');
      if (index === 2) {
        assert.equal(turn.stats.combinations['jet+scarab'], 1);
        const beams = turn.steps.flatMap(step => step.jets);
        assert.equal(beams.length, 2);
        assert(beams.every(beam => beam.direction === 'row'));
        assert.notEqual(beams[0].cell.row, beams[1].cell.row);
        assert.equal(turn.state.goals.crust, 1);
      }
    }
    state = turn.state;
  }
  if (scenario === 'no combinations') assert.equal(combinations, 0);
  assert.equal(state.status, 'won');
  assert.equal(state.moves, remainingMoves);
  assert(Object.values(state.goals).every(count => count === 0));
  assert.equal(cargoIds.size, 0);
  assert.equal(delivered, level.goals.crate ?? 0);
  assert.equal(saltBroken, level.goals.crust ?? 0);
  console.log(`${board} ${scenario} won with ${remainingMoves} moves left.`);
}

const gatePath = require.resolve('../src/game/playtestMode.ts');
const flag = process.env.NEXT_PUBLIC_DUNE_PLAYTEST;
try {
  for (const enabled of ['0', '1']) {
    process.env.NEXT_PUBLIC_DUNE_PLAYTEST = enabled;
    delete require.cache[gatePath];
    const { isPlaytestMode } = require(gatePath);
    assert.equal(isPlaytestMode('?playtest=1'), enabled === '1');
    for (const query of ['', '?playtest=0', '?playtest=true']) assert.equal(isPlaytestMode(query), false);
  }
} finally {
  if (flag === undefined) delete process.env.NEXT_PUBLIC_DUNE_PLAYTEST;
  else process.env.NEXT_PUBLIC_DUNE_PLAYTEST = flag;
  delete require.cache[gatePath];
}

console.log('Scarab checks passed: 9-move witness, last move, overlaps, square-only legal swap, weighted hits, four Scarab combos, cargo, and stable seeded openings.');

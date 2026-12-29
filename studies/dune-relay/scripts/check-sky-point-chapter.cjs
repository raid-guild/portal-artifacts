const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');

Module._extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
}).outputText, filename);

const { BOARD_SIZE, createPuzzle, isSpecial, legalMove, playTurn, playable } = require('../src/game/core.ts');
const { LEVEL_ORDER, LEVELS, MAP_DESTINATIONS } = require('../src/game/levels.ts');
const { SKY_POINT_LEVEL_IDS, SKY_POINT_STORY, SKY_POINT_FINALE_STORY } = require('../src/game/skyPointLevels.ts');
const { SCARAB_BOARDS } = require('../src/game/experiments/scarab.ts');
const { COMPANION_ABILITIES, castleLevelForCompanion, companionSnapshot } = require('../src/game/companionAbilities.ts');
const standard = require('./fixtures/sky-point-winning-routes.json');
const withoutScarabActivations = require('./fixtures/sky-point-zero-scarab-routes.json');

const companionIds = ['keeper', 'wayfinder', 'gatewright', 'fieldkeeper', 'towncrier', 'artificer'];
assert.deepEqual(Object.keys(COMPANION_ABILITIES), companionIds);
assert.deepEqual(LEVEL_ORDER.slice(100, 110), SKY_POINT_LEVEL_IDS);
assert.equal(SKY_POINT_LEVEL_IDS.length, 10);
assert.equal(SKY_POINT_FINALE_STORY.levelId, 'restoreTheRelay');
assert.deepEqual(SKY_POINT_FINALE_STORY.dialogue.map(line => line.speaker), ['raida', 'party']);

const signatures = [
  [1124, 24, { water: 26, leaf: 0, crate: 1 }],
  [11020, 24, { water: 30, leaf: 0, crate: 2 }],
  [11118, 25, { water: 36, leaf: 0, crust: 4 }],
  [11408, 24, { water: 36, leaf: 0, crate: 3 }],
  [11577, 21, { water: 30, leaf: 0, seedpod: 4 }],
  [11635, 22, { water: 26, leaf: 0, pennant: 18 }],
  [11701, 21, { water: 34, leaf: 0, crust: 6 }],
  [11848, 22, { water: 32, leaf: 0, key: 22, seedpod: 3 }],
  [11935, 24, { water: 0, leaf: 0, key: 26, crate: 3, crust: 5 }],
  [111006, 24, { water: 40, leaf: 0, crate: 4, crust: 6 }],
];

const shapeKey = mask => mask.map(row => row.map(open => open ? '#' : '.').join('')).join('/');
const cellKey = ({ row, col }) => row * BOARD_SIZE + col;
const coordinates = token => ({ row: Math.floor(token / 10), col: token % 10 });
const allCells = Array.from({ length: BOARD_SIZE ** 2 }, (_, index) => ({
  row: Math.floor(index / BOARD_SIZE), col: index % BOARD_SIZE,
}));
const neighbors = ({ row, col }) => [
  { row: row - 1, col }, { row: row + 1, col }, { row, col: col - 1 }, { row, col: col + 1 },
];

function assertConnected(mask, id) {
  const available = allCells.filter(cell => playable(mask, cell));
  const queue = [available[0]];
  const visited = new Set([cellKey(queue[0])]);
  for (let index = 0; index < queue.length; index++) for (const neighbor of neighbors(queue[index])) {
    if (!playable(mask, neighbor) || visited.has(cellKey(neighbor))) continue;
    visited.add(cellKey(neighbor));
    queue.push(neighbor);
  }
  assert.equal(visited.size, available.length, `${id}: connected board mask`);
}

function hasInitialMatch(board) {
  const at = ({ row, col }) => board[row]?.[col];
  return allCells.some(cell => {
    const tile = at(cell);
    if (!tile || isSpecial(tile) || tile.kind === 'crate' || tile.kind === 'seedpod') return false;
    const { row, col } = cell;
    const matches = cells => cells.every(position => at(position)?.kind === tile.kind && !isSpecial(at(position)));
    return matches([{ row, col: col + 1 }, { row, col: col + 2 }]) ||
      matches([{ row: row + 1, col }, { row: row + 2, col }]) ||
      matches([{ row, col: col + 1 }, { row: row + 1, col }, { row: row + 1, col: col + 1 }]);
  });
}

const knownShapes = new Set();
for (const [index, id] of SKY_POINT_LEVEL_IDS.entries()) {
  const level = LEVELS[id];
  assert(level, `${id} is registered`);
  assert.equal(level.chapter, 'skyPoint');
  assert.equal(level.destination, id);
  assert(MAP_DESTINATIONS[id]);
  assert.equal(level.lesson, 'practice');
  assert.equal(level.squareMatches, true);
  assert.deepEqual(level.symbols, ['water', 'gear', 'leaf', 'pennant', 'key']);
  assert.deepEqual([level.seed, level.moves, level.goals], signatures[index]);
  assert.equal(level.briefing, SKY_POINT_STORY[id].briefing);
  assert.equal(level.victoryMessage, SKY_POINT_STORY[id].victory);
  for (const inactive of ['relays', 'glitches', 'glitchCount', 'symbolCycle', 'condensation']) {
    assert.equal(level[inactive], undefined, `${id}: ${inactive} stays out of Chapter 11`);
  }
  assert.notEqual(level.keeperTarget, Number.MAX_SAFE_INTEGER, 'campaign grants are enabled');

  const puzzle = createPuzzle(level);
  assert(!knownShapes.has(shapeKey(puzzle.mask)), `${id}: distinct mask`);
  knownShapes.add(shapeKey(puzzle.mask));
  assertConnected(puzzle.mask, id);
  assert(!hasInitialMatch(puzzle.board), `${id}: no line or square preforms`);
  assert(legalMove(puzzle.board, true), `${id}: legal opening exists`);
  if (puzzle.opening) assert(playTurn(puzzle, ...puzzle.opening).valid, `${id}: authored hint is legal`);
  assert.equal(puzzle.crust.flat().filter(hp => hp > 0).length, puzzle.goals.crust ?? 0);
  assert.equal(puzzle.board.flat().filter(tile => tile?.kind === 'crate').length, puzzle.goals.crate ?? 0);
  assert.equal(puzzle.board.flat().filter(tile => tile?.kind === 'seedpod').length, puzzle.goals.seedpod ?? 0);

  if (index < 3) {
    const preview = SCARAB_BOARDS[index].level;
    for (const key of ['seed', 'moves', 'goals', 'boardLayout', 'opening', 'currents', 'crates', 'crust', 'seedpods']) {
      assert.deepEqual(level[key], preview[key], `${id}: approved preview ${key}`);
    }
    const previewStart = createPuzzle(preview);
    for (const field of ['board', 'mask', 'crust', 'seed', 'nextId']) {
      assert.deepEqual(puzzle[field], previewStart[field], `${id}: exact preview opening ${field}`);
    }
  } else if (puzzle.goals.crate) {
    for (const cell of allCells.filter(cell => playable(puzzle.mask, cell))) {
      for (let row = cell.row + 1; row < BOARD_SIZE; row++) {
        assert(playable(puzzle.mask, { row, col: cell.col }), `${id}: continuous playable cargo columns`);
      }
    }
  }
}

const expectedSpare = [
  [15, 18, 17, 16, 16, 17], [14, 16, 16, 14, 14, 16], [12, 12, 14, 11, 12, 14],
  [14, 13, 15, 13, 11, 15], [11, 14, 14, 12, 12, 14], [15, 15, 15, 14, 14, 15],
  [11, 11, 12, 11, 12, 12], [13, 14, 16, 13, 14, 16], [12, 13, 15, 14, 14, 15],
  [7, 11, 11, 5, 12, 11],
];
const pairKey = (levelId, companionId) => `${levelId}/${companionId}`;
const expectedPairs = SKY_POINT_LEVEL_IDS.flatMap(id => companionIds.map(companionId => pairKey(id, companionId))).sort();

const frozenRoutes = new Set();
const releasedRoutes = new Set();
const blocked = (route, crust) => route.cells.some(({ row, col }) => crust[row][col] > 0);

function replay(witness, forbidScarabActivation) {
  const { levelId, companionId, moves, movesRemaining } = witness;
  const level = LEVELS[levelId];
  const snapshot = companionSnapshot(companionId);
  const label = pairKey(levelId, companionId);
  let puzzle = createPuzzle(castleLevelForCompanion(level, snapshot));
  assert(!puzzle.board.flat().some(isSpecial), `${label}: no injected or starting powers`);
  for (const field of ['chargeSymbol', 'keeperTarget', 'grantedPower', 'grantCount', 'grantedJetDirection']) {
    assert.equal(puzzle[field], snapshot[field], `${label}: selected companion ${field}`);
  }
  const cargo = new Set(puzzle.board.flat().filter(tile => tile?.kind === 'crate').map(tile => tile.id));
  const previouslyFrozen = new Set(puzzle.currents.filter(route => blocked(route, puzzle.crust)).map(route => route.id));
  for (const { from, to } of moves) {
    const turn = playTurn(puzzle, from, to);
    assert(turn.valid, `${label}: every fixture move is legal`);
    assert.equal(turn.state.moves, puzzle.moves - 1, `${label}: one move per action`);
    if (forbidScarabActivation) assert.equal(turn.stats.powersActivated.scarab ?? 0, 0, `${label}: alternate never fires a Scarab`);
    const refill = turn.steps.find(step => step.kind === 'refill' || step.kind === 'shuffle');
    assert(refill, `${label}: refill precedes current evaluation`);
    const current = turn.steps.filter(step => step.kind === 'current');
    const active = puzzle.currents.filter(route => !blocked(route, refill.crust));
    assert.equal(current.length, Number(active.length > 0), `${label}: a paid move advances the active routes once`);
    assert.deepEqual(current[0]?.currentRouteIds ?? [], active.map(route => route.id), `${label}: salt controls route motion`);
    for (const route of puzzle.currents) {
      if (blocked(route, refill.crust)) {
        previouslyFrozen.add(route.id);
        frozenRoutes.add(pairKey(levelId, route.id));
      } else if (previouslyFrozen.has(route.id)) {
        releasedRoutes.add(pairKey(levelId, route.id));
      }
    }
    for (const step of turn.steps) {
      for (const delivery of step.deliveries ?? []) {
        assert(cargo.delete(delivery.id), `${label}: cargo credits a unique exit`);
        assert(!playable(puzzle.mask, { row: delivery.cell.row + 1, col: delivery.cell.col }), 'cargo leaves only at a board exit');
      }
      const intact = step.board.flat().filter(tile => tile?.kind === 'crate').map(tile => tile.id);
      assert.deepEqual(intact.sort(), [...cargo].sort(), `${label}: cargo survives powers until it exits`);
    }
    puzzle = turn.state;
  }
  assert.equal(puzzle.status, 'won', `${label}: inspected route wins`);
  assert(Object.values(puzzle.goals).every(value => value === 0), `${label}: all goals complete`);
  assert.equal(puzzle.moves, movesRemaining);
  assert.equal(moves.length, level.moves - movesRemaining);
  if (forbidScarabActivation) assert(movesRemaining >= 3, `${label}: alternate meets the verified spare-move floor`);
}

for (const [witnesses, forbidScarabActivation] of [[standard, false], [withoutScarabActivations, true]]) {
  assert.deepEqual(witnesses.map(({ levelId, companionId }) => pairKey(levelId, companionId)).sort(), expectedPairs);
  for (const route of witnesses) replay(route, forbidScarabActivation);
}
for (const [index, id] of SKY_POINT_LEVEL_IDS.entries()) {
  assert.deepEqual(companionIds.map(companion => standard.find(route => route.levelId === id && route.companionId === companion).movesRemaining), expectedSpare[index]);
}
for (const key of ['brassLocks/E2', 'brassLocks/E6', 'restoreTheRelay/L2177']) {
  assert(frozenRoutes.has(key), `${key} visibly stays frozen`);
  assert(releasedRoutes.has(key), `${key} later releases and advances`);
}

for (const [id, combo, prefix] of [
  ['brassArray', 'jet+scarab', '12-13 23-33 13-23'],
  ['twinBeacons', 'flywheel+scarab', '41-42 45-46 45-55'],
  ['sunCourt', 'scarab+scarab', '24-34 63-73 44-54'],
  ['prismGallery', 'prism+scarab', '47-48 56-66 76-77'],
]) {
  let puzzle = createPuzzle(castleLevelForCompanion(LEVELS[id], companionSnapshot('keeper')));
  assert(!puzzle.board.flat().some(isSpecial), 'natural combos are produced by play');
  let finalTurn;
  for (const token of prefix.split(' ')) {
    finalTurn = playTurn(puzzle, ...token.split('-').map(Number).map(coordinates));
    assert(finalTurn.valid);
    puzzle = finalTurn.state;
  }
  assert.equal(finalTurn.stats.combinations[combo], 1, `${id}: natural ${combo}`);
  if (combo === 'scarab+scarab') {
    const waves = finalTurn.steps.flatMap(step => (step.effects ?? []).filter(effect => effect.paired));
    assert.equal(waves.length, 3);
    assert.equal(new Set(waves.flatMap(effect => [effect.targets[0],effect.paired.target]).map(cellKey)).size, 6);
  }
  if (combo === 'jet+scarab') {
    const beams = finalTurn.steps.flatMap(step => step.jets);
    assert.equal(beams.length, 2);
    assert(beams.every(beam => beam.direction === 'row'));
    assert.notEqual(beams[0].cell.row, beams[1].cell.row);
  }
}

const finale = createPuzzle(LEVELS.restoreTheRelay);
assert.deepEqual(finale.opening, [coordinates(24), coordinates(25)]);
const openFinale = playTurn(finale, ...finale.opening);
assert.equal(openFinale.state.board[3][3]?.power, 'scarab');
assert.equal(openFinale.state.board[3][4]?.power, 'scarab');
console.log('Chapter 11: 10 connected boards, 60 no-purchase wins, 60 alternate wins without Scarab activations, four natural combos, safe cargo, and three frozen routes released.');

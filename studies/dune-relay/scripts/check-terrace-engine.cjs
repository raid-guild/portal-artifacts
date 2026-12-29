const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const ts = require('typescript');

require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);

const { authoredOpeningFootprint, createPuzzle, playTurn } = require('../src/game/core.ts');
const { BOOSTERS, prepareStartingBoosters } = require('../src/game/boosters.ts');
const { planFinale } = require('../src/game/finale.ts');
const { LEVELS, LEVEL_ORDER, MAP_DESTINATIONS } = require('../src/game/levels.ts');
const { CAMPAIGN_MAP_SCENES } = require('../src/game/chapters.ts');
const { SCARAB_BOARDS } = require('../src/game/experiments/scarab.ts');
const { CHAPTER_12_OPENING_LEVELS } = require('../src/game/experiments/relay.ts');

const at = (board, { row, col }) => board[row][col];
const key = ({ row, col }) => `${row},${col}`;
const positionKey = ({ x, y }) => `${x},${y}`;
const campaign = LEVEL_ORDER.map(id => LEVELS[id]).filter(level => ['skyPoint', 'observatory'].includes(level.chapter));

if (campaign.length) {
  for (const [chapter, scene] of Object.entries(CAMPAIGN_MAP_SCENES)) {
    const stops = campaign.filter(level => level.chapter === chapter);
    assert.deepEqual(stops.map(level => level.id), scene.levelIds, chapter);
    const { left, right, top, bottom } = scene.walkBounds;
    assert.equal(stops.length, 10, chapter);
    assert.equal(new Set(stops.map(level => level.destination)).size, stops.length, chapter);
    for (const property of ['marker', 'walk']) {
      const points = stops.map(level => MAP_DESTINATIONS[level.destination][property]);
      assert.equal(new Set(points.map(positionKey)).size, stops.length, `${chapter} ${property}`);
      for (const { x, y } of points) {
        assert(x >= 0 && x <= 960 && y >= 0 && y <= 540, `${chapter} ${property}`);
        assert(x >= left && x <= right && y >= top && y <= bottom, `${chapter} ${property} is on the terrace`);
      }
    }
  }
}
const previews = [...SCARAB_BOARDS.map(({ level }) => level), ...CHAPTER_12_OPENING_LEVELS];
const boards = [...campaign, ...previews];
for (const level of boards) {
  const original = createPuzzle(level);
  const footprint = new Set(authoredOpeningFootprint(original).map(key));
  const originalTurn = original.opening && playTurn(original, ...original.opening);
  const originalFirstClear = originalTurn?.steps.find(step => step.kind === 'clear');
  if (original.opening) assert(originalTurn.valid && originalFirstClear, level.id);

  for (let mask = 0; mask < 2 ** BOOSTERS.length; mask++) {
    const selection = BOOSTERS.filter((_, i) => mask & (1 << i)).map(item => item.kind);
    const { puzzle, placements } = prepareStartingBoosters(original, selection);
    const context = `${level.id} [${selection.join(', ')}]`;
    assert.equal(placements.length, selection.length, context);
    assert.equal(new Set(placements.map(placement => placement.tileId)).size, selection.length, context);
    assert.equal(puzzle.seed, original.seed, context);
    for (const { tileId, cell } of placements) {
      assert.equal(at(original.board, cell).id, tileId, context);
      assert(!['crate', 'seedpod'].includes(at(original.board, cell).kind), context);
      assert(!footprint.has(key(cell)), context);
      assert(!original.relays?.some(relay => key(relay.gate) === key(cell) || key(relay.switch) === key(cell)), context);
    }
    if (!puzzle.opening) continue;
    const turn = playTurn(puzzle, ...puzzle.opening);
    assert(turn.valid, context);
    const clear = turn.steps.find(step => step.kind === 'clear');
    assert.deepEqual(clear.cells, originalFirstClear.cells, context);
    assert.deepEqual(clear.relaysOpened, originalFirstClear.relaysOpened, context);
    for (const cell of authoredOpeningFootprint(original)) {
      if (at(originalFirstClear.board, cell)?.power === 'scarab') {
        assert.equal(at(clear.board, cell)?.power, 'scarab', context);
      }
    }
  }
}

const relayBoard = CHAPTER_12_OPENING_LEVELS[0];
const finalePuzzle = createPuzzle(relayBoard);
const row = finalePuzzle.board.find(row => row.filter(tile => tile && !['crate', 'seedpod'].includes(tile.kind)).length >= 2);
const [idle, jet] = row.filter(tile => tile && !['crate', 'seedpod'].includes(tile.kind));
idle.power = 'scarab';
jet.jet = 'row';
const plan = planFinale(finalePuzzle);
assert.deepEqual(plan, planFinale(JSON.parse(JSON.stringify(finalePuzzle))));
assert.equal(plan.waves.flatMap(wave => wave.effects).filter(effect => effect.power === 'scarab').length, 0);
assert(plan.waves.flatMap(wave => wave.removed.map(cell => at(wave.before, cell).id)).filter(id => id === idle.id).length <= 1);
assert.deepEqual(plan.refill.steps.at(-1).board, plan.board);
for (const relay of finalePuzzle.relays) assert.equal(at(plan.board, relay.gate), null);

console.log(`Checked all eight booster subsets on ${campaign.length} campaign and ${previews.length} preview boards, protected authored openings, and deterministic finale settlement.`);

const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true},
  }).outputText, filename);

const {LEVEL_ORDER, LEVELS, MAP_DESTINATIONS, nextLevel} = require('../src/game/levels.ts');
const {CHAPTERS, CAMPAIGN_MAP_SCENES} = require('../src/game/chapters.ts');
const {createPuzzle, playTurn, coinReward} = require('../src/game/core.ts');
const {castleLevelForCompanion, companionSnapshot} = require('../src/game/companionAbilities.ts');
const {mountCell} = require('../src/game/mountMolochBoard.ts');
const markRoutes = require('./fixtures/mount-curse-winning-routes.json');

const ids = ['frozenDescent','eyeOfMountain','buriedGarden','lavaRising','twinCrucibles','brokenStair',
  'lastEmber','greatSwitchboard','lockdown','molochsHeart'];
const oldIds = LEVEL_ORDER.slice(0, 140);
function legacyDigest() {
  return createHash('sha256').update(JSON.stringify(oldIds.map(id =>
    [id, LEVELS[id], MAP_DESTINATIONS[id], createPuzzle(LEVELS[id])]))).digest('hex');
}

function buildBrowserRoutes(companion) {
  const routes = new Map();
  for (const id of ids) {
    const commands = markRoutes[id]?.[companion]?.moves;
    assert(commands, `${id}/${companion}`);
    const initial = createPuzzle(castleLevelForCompanion(LEVELS[id], companionSnapshot(companion)));
    let state = initial, grants = 0;
    const settledMoves = [], phases = new Map(), mark = [];
    const moves = commands.split(' ').map(command => {
      assert.match(command, /^[1-9]{4}$/);
      return {from: mountCell(Number(command.slice(0,2))), to: mountCell(Number(command.slice(2)))};
    });
    for (const {from, to} of moves) {
      const turn = playTurn(state, from, to);
      assert(turn.valid && !turn.shuffled, id);
      state = turn.state;
      settledMoves.push(state.moves);
      grants += turn.stats.companionGrants;
      mark.push(Object.fromEntries(['marksSpawned','marksMatched','marksPowerCleared','markPointsLost']
        .filter(key=>turn.stats[key]!==undefined).map(key=>[key,turn.stats[key]])));
      const stage = turn.steps.find(step => step.mountStageChange)?.mountStageChange.to;
      if (stage) phases.set(state.moves, stage);
    }
    assert.equal(state.status, 'won', id);
    assert.equal(state.moves,markRoutes[id][companion].remaining,id);
    routes.set(id, new Map([[companion, {initial, moves, settledMoves, remaining: state.moves,
      grants, phases, mark, reward: coinReward(state.moves)}]]));
  }
  return routes;
}

function verify() {
  assert.equal(LEVEL_ORDER.length, 150);
  assert.equal(new Set(LEVEL_ORDER).size, 150);
  assert.deepEqual(LEVEL_ORDER.slice(140), ids);
  assert.equal(legacyDigest(), 'aeca1f1f0e3179c78f1754d916e790c46c03c5fdda85ace96865df5a9f8360f6', 'Chapter 14.4 catalog, map stops and opening puzzles remain byte-equivalent');
  assert.equal(nextLevel(oldIds), 'frozenDescent');
  assert.equal(nextLevel(LEVEL_ORDER), null);
  assert.equal(CHAPTERS.mountMoloch.endpoint, 'molochsHeart');
  assert.deepEqual(CAMPAIGN_MAP_SCENES.mountMoloch.levelIds, ids);
  for (const id of ids) {
    const level = LEVELS[id];
    assert.equal(level.chapter, 'mountMoloch');
    assert.equal(level.destination, id);
    assert(MAP_DESTINATIONS[id]?.hit, id);
    assert.equal(createPuzzle(level).squareMatches, true, id);
  }
  for (const script of ['check-mount-mark-boards','check-mount-stages']) {
    execFileSync(process.execPath, [path.join(__dirname, script + '.cjs')], {stdio: 'inherit'});
  }
  console.log('Chapter 15 catalog, 77 authored no-purchase routes and stages passed.');
}

module.exports = {ids, oldIds, LEVELS, buildBrowserRoutes, verify};
if (require.main === module) verify();

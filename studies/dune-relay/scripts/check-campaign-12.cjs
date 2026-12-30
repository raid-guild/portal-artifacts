const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021,esModuleInterop:true},
  }).outputText,filename);
const {LEVEL_ORDER,LEVELS,MAP_DESTINATIONS} = require('../src/game/levels.ts');
const {SKY_POINT_LEVEL_IDS} = require('../src/game/skyPointLevels.ts');
const {OBSERVATORY_LEVEL_ORDER} = require('../src/game/observatoryLevels.ts');
const {castleLevelForCompanion,companionSnapshot} = require('../src/game/companionAbilities.ts');
const {coinReward,createPuzzle,playTurn} = require('../src/game/core.ts');
const {contentVersion,preparedAttemptLevel} = require('../src/game/cloud.ts');
const sky = require('./fixtures/sky-point-winning-routes.json');
const observatory = require('./fixtures/observatory-winning-routes.json');
const server = require('../../../services/leaderboards/src/dune-content.json');
const historical = require('../../../services/leaderboards/src/dune-legacy-moves.json');
const oldIds = LEVEL_ORDER.slice(0,100);
const legacyVersion = 'chapter-12-1';
const legacyOrder = LEVEL_ORDER.slice(0,120);
const chapterIds = [...SKY_POINT_LEVEL_IDS,...OBSERVATORY_LEVEL_ORDER];
const companions = {U:null,K:'keeper',W:'wayfinder',G:'gatewright',F:'fieldkeeper',C:'towncrier',A:'artificer'};
const cell = ([row,col]) => ({row:Number(row)-1,col:Number(col)-1});

function observatoryRoute(id,code) {
  const {prefix,noScarab,...cases} = observatory[id];
  const keys = Object.keys(cases).filter(key => key === 'ALL' || key.includes(code));
  assert.equal(keys.length,1,`${id}/${code} has one authored route`);
  const moves = [prefix,cases[keys[0]]].filter(Boolean).join(' ').split(' ').map(command => {
    assert.match(command,/^[1-9]{4}$/);
    return {from:cell(command.slice(0,2)),to:cell(command.slice(2))};
  });
  return {levelId:id,companionId:companions[code],moves};
}

function playback(level,route) {
  const companion = route.companionId ? companionSnapshot(route.companionId) : null;
  const initial = createPuzzle(companion ? castleLevelForCompanion(level,companion) : {...level,keeperTarget:Number.MAX_SAFE_INTEGER});
  let state = initial;
  let grants = 0;
  const settledMoves = [];
  for (const [index,{from,to}] of route.moves.entries()) {
    assert.equal(state.status,'playing',`${level.id} terminated before move ${index+1}`);
    const turn = playTurn(state,from,to);
    assert(turn.valid,`${level.id}/${route.companionId}: invalid move ${index+1}`);
    assert.equal(turn.state.moves,state.moves-1);
    grants += turn.stats.companionGrants;
    state = turn.state;
    settledMoves.push(state.moves);
  }
  assert.equal(state.status,'won',`${level.id}/${route.companionId} no-purchase win`);
  if (route.movesRemaining !== undefined) assert.equal(state.moves,route.movesRemaining);
  assert(Object.values(state.goals).every(value => value === 0));
  return {...route,initial,settledMoves,remaining:state.moves,grants,reward:coinReward(state.moves)};
}

async function verify() {
  const rules = await import('../../../services/leaderboards/src/dune-rules.js');
  assert.equal(legacyOrder.length,120);
  assert.equal(new Set(legacyOrder).size,120);
  assert.equal(SKY_POINT_LEVEL_IDS.length,10);
  assert.equal(OBSERVATORY_LEVEL_ORDER.length,10);
  assert.deepEqual(legacyOrder.slice(100),chapterIds);
  assert.deepEqual(Object.keys(observatory),OBSERVATORY_LEVEL_ORDER);
  assert.deepEqual([oldIds.at(-1),chapterIds[0],chapterIds[9],chapterIds[10],chapterIds[19]],
    ['openTheSkyway','wingedSignal','restoreTheRelay','silentHoist','openTheFallsRoute']);
  assert([legacyVersion,'chapter-14-1','chapter-14-2','chapter-14-4','chapter-15-1','chapter-15-2','chapter-15-3'].includes(contentVersion));
  if (contentVersion === legacyVersion) assert.equal(LEVEL_ORDER.length,120);
  else assert.deepEqual(Object.keys(historical[legacyVersion]),legacyOrder);
  for (const id of legacyOrder) {
    const historicalCap = historical[legacyVersion]?.[id] ?? LEVELS[id].moves;
    assert.equal(preparedAttemptLevel(id,legacyVersion).moves,historicalCap,id);
    assert.equal(rules.moveCapForVersion(rules.levels.get(id),legacyVersion),historicalCap,id);
  }
  for (const id of LEVEL_ORDER.slice(120)) {
    assert.equal(rules.moveCapForVersion(rules.levels.get(id),legacyVersion),null,id);
    assert.throws(() => preparedAttemptLevel(id,legacyVersion),/unsupported content version/);
  }
  assert.equal(server.contentVersion,contentVersion);
  assert.deepEqual(server.levels,LEVEL_ORDER.map(id => ({id,moves:LEVELS[id].moves,chapter:LEVELS[id].chapter ?? 'oasis'})));
  for (const version of ['chapter-10-1','chapter-10-2']) {
    assert.deepEqual(Object.keys(historical[version]).sort(),[...oldIds].sort());
    for (const id of oldIds) assert.equal(preparedAttemptLevel(id,version).moves,historical[version][id]);
    for (const id of chapterIds) {
      assert.equal(rules.moveCapForVersion(rules.levels.get(id),version),null);
      assert.throws(() => preparedAttemptLevel(id,version),/unsupported content version/);
    }
  }
  const routes = new Map();
  for (const [index,id] of chapterIds.entries()) {
    const level = LEVELS[id];
    assert.equal(level.chapter,index < 10 ? 'skyPoint' : 'observatory');
    assert.equal(level.destination,id);
    assert(MAP_DESTINATIONS[id]?.hit);
    assert.equal(rules.accessTierForLevel(rules.levels.get(id)),'campaign-pass');
    assert.equal(rules.moveCapForVersion(rules.levels.get(id),contentVersion),level.moves);
    const witnesses = index < 10 ? sky.filter(route => route.levelId === id) : Object.keys(companions).map(code => observatoryRoute(id,code));
    assert.equal(witnesses.length,index < 10 ? 6 : 7);
    assert.equal(new Set(witnesses.map(route => route.companionId)).size,witnesses.length);
    routes.set(id,new Map(witnesses.map(route => [route.companionId,playback(level,route)])));
  }
  console.log('Verified the 120-level prefix, historical caps, and 130 authored no-purchase routes.');
  return routes;
}
module.exports = {chapterIds,contentVersion,LEVELS,MAP_DESTINATIONS,oldIds,playback,verify};
if (require.main === module) verify().catch(error => {console.error(error);process.exitCode=1;});

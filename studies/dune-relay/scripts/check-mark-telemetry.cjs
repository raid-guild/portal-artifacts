const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename,'utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true},
  }).outputText, filename);
const {createPuzzle,legalMove,playTurn} = require('../src/game/core.ts');
const {LEVELS} = require('../src/game/levels.ts');
const {preparedAttemptLevel} = require('../src/game/cloud.ts');
const {startAttempt,appendTurn,finishAttempt,addAttempt,emptyArchive,readArchive,archiveJson,archiveCsv} = require('../src/game/playtest.ts');

const keys = ['marksSpawned','marksMatched','marksPowerCleared','markPointsLost'];
const historic = LEVELS.pumpHouse;
const marked = {...historic,lesson:'practice',goals:{water:99,leaf:99},
  molochMark:{starting:1,refillDenominator:1,maxConcurrent:3,maxSpawned:6}};
const state = createPuzzle(marked);
const move = legalMove(state.board,state.squareMatches);
const actual = playTurn(state,...move);
assert(actual.valid && keys.every(key=>Number.isInteger(actual.stats[key])));
const attempt = startAttempt(marked,state);
const first = appendTurn(attempt,actual,...move);
const counters = {marksSpawned:2,marksMatched:3,marksPowerCleared:4,markPointsLost:1};
const next = appendTurn(first,{...actual,stats:{...actual.stats,...counters}},...move);
assert.deepEqual(Object.fromEntries(keys.map(key=>[key,next.moves[1][key]])),counters);
for (const key of keys) {
  assert.equal(first.moves[0][key],actual.stats[key]);
  assert.equal(next.totals[key],actual.stats[key]+counters[key]);
  assert.equal(attempt.totals[key],undefined);
}
const archive = addAttempt(emptyArchive(),finishAttempt(next,'abandoned','fixture'));
const serialized = archiveJson(archive);
assert.equal(JSON.stringify(readArchive({getItem:()=>serialized})),JSON.stringify(archive));
const older = JSON.parse(serialized);
for (const key of keys) delete older.attempts[0].totals[key];
assert.deepEqual(readArchive({getItem:()=>JSON.stringify(older)}),archive);
const [head,row] = archiveCsv(archive).trim().split('\r\n');
assert.deepEqual(head.split(',').slice(-4),keys);
assert.deepEqual(row.split(',').slice(-4),keys.map(key=>JSON.stringify(String(next.totals[key]))));
const oldPuzzle = createPuzzle(historic);
const oldMove = oldPuzzle.opening;
const old = appendTurn(startAttempt(historic,oldPuzzle),playTurn(oldPuzzle,...oldMove),...oldMove);
for (const key of keys) {
  assert(!Object.hasOwn(old.totals,key));
  assert(!Object.hasOwn(old.moves[0],key));
}
console.log('Mark telemetry passed: engine counters, per-turn values, total recovery, JSON, CSV, and historical absence.');

const chapter15v2 = preparedAttemptLevel('frozenDescent','chapter-15-2');
const oldAttempt = level => startAttempt(level,createPuzzle(level),undefined,[],0,'campaign',null,'chapter-15-2');
assert.equal(startAttempt(LEVELS.frozenDescent,createPuzzle(LEVELS.frozenDescent)).rulesVersion,'moloch-3');
const chapter15v1 = preparedAttemptLevel('frozenDescent','chapter-15-1');
const markedAttempt = oldAttempt(chapter15v2);
const strictOnly = {...chapter15v2,molochMark:undefined};
const markOnly = {...chapter15v2,strictThaw:undefined};
assert.equal(markedAttempt.rulesVersion,'moloch-2');
assert.equal(oldAttempt(strictOnly).rulesVersion,'moloch-2');
assert.equal(oldAttempt(markOnly).rulesVersion,'moloch-2');
assert.equal(old.rulesVersion,'gatehouse-3');
const saved = startAttempt(chapter15v1,createPuzzle(chapter15v1),undefined,[],0,'campaign',null,'chapter-15-1');
assert.equal(saved.rulesVersion,'gatehouse-3');
const mixed = {schemaVersion:1,droppedAttempts:0,attempts:[finishAttempt(markedAttempt,'abandoned','fixture'),saved,finishAttempt(old,'abandoned','fixture')]};
const restored = readArchive({getItem:()=>archiveJson(mixed)});
assert.equal(restored.attempts[1].outcome,'abandoned');
assert.equal(restored.attempts[1].terminationReason,'interrupted');
const versions = ['moloch-2','gatehouse-3','gatehouse-3'];
assert.deepEqual(JSON.parse(archiveJson(restored)).attempts.map(entry=>entry.rulesVersion),versions);
assert.deepEqual(archiveCsv(restored).trim().split('\r\n').slice(1).map(line=>line.split(',')[6]),versions.map(JSON.stringify));
console.log('Attempt rules labels passed: Mark, strict thaw, historical 15.1 reconstruction and closure, unaffected chapters, CSV and JSON.');

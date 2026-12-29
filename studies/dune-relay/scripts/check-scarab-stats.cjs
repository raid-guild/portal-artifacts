const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021},
  }).outputText, filename);
const {createPuzzle, playTurn} = require('../src/game/core.ts');
const {SCARAB_LEVEL} = require('../src/game/experiments/scarab.ts');
const {addAttempt, appendTurn, archiveCsv, archiveJson, emptyArchive, readArchive, startAttempt, writeArchive} = require('../src/game/playtest.ts');
const route = require('./fixtures/scarab-winning-route.json');
const cell = ([row, col]) => ({row, col});
const base = createPuzzle(SCARAB_LEVEL);
const [from, to] = route[0].map(cell);
const [fire] = route[1].map(cell);
const creation = playTurn(base, from, to);
const activation = playTurn(creation.state, fire, fire);
assert.equal(creation.stats.powersCreated.scarab, 1);
assert.equal(activation.stats.powersActivated.scarab, 1);
const opening = startAttempt(SCARAB_LEVEL, base);
let record = appendTurn(opening, creation, from, to);
record = appendTurn(record, activation, fire, fire);
assert.equal(opening.totals.powersCreated.scarab, 0);
assert.equal(record.totals.powersCreated.scarab, 1);
assert.equal(record.totals.powersActivated.scarab, 1);
const comboBoard = {...base, board: base.board.map(row => row.map(tile => tile && {...tile}))};
comboBoard.board[from.row][from.col].power = 'scarab';
comboBoard.board[to.row][to.col].jet = 'row';
record = appendTurn(record, playTurn(comboBoard, from, to), from, to);
assert.equal(record.totals.powersCreated.scarab, 1);
assert.equal(record.totals.powersActivated.scarab, 2);
assert.equal(record.totals.powersActivated.jet, 1);
assert.equal(record.totals.combinations['jet+scarab'], 1);
const legacy = {...structuredClone(opening), id: opening.id + '-legacy', outcome:'won'};
delete legacy.totals.powersCreated.scarab;
delete legacy.totals.powersActivated.scarab;
const affected = {...structuredClone(record), id: record.id + '-affected'};
affected.totals.powersCreated.scarab = NaN;
affected.totals.powersActivated.scarab = NaN;
const staged = [legacy, record, affected].reduce(addAttempt, emptyArchive());
const memory = new Map();
const storage = {getItem: key => memory.get(key), setItem: (key,value) => memory.set(key,value)};
writeArchive(staged, storage);
const restored = readArchive(storage);
assert.equal(restored.schemaVersion, 1);
assert.equal(restored.attempts[0].totals.powersCreated.scarab, 0);
assert.equal(restored.attempts[0].totals.powersActivated.scarab, 0);
for (const attempt of restored.attempts.slice(1)) {
  assert.equal(attempt.outcome, 'abandoned');
  assert.equal(attempt.terminationReason, 'interrupted');
  assert.deepEqual(attempt.totals, record.totals);
  assert.deepEqual(attempt.moves, record.moves);
}
assert.deepEqual(JSON.parse(archiveJson(restored)), restored);
assert.match(archiveCsv(restored), /""scarab"":2/);
assert.match(archiveCsv(restored), /""jet\+scarab"":1/);

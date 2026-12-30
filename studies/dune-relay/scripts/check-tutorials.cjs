const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
Module._extensions['.ts'] = (module, filename) => {
  const output=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}});
  module._compile(output.outputText,filename);
};
const { TUTORIALS, TUTORIAL_BY_LEVEL, tutorialAvailable } = require('../src/game/tutorials.ts');
const { tutorialScopeKey, readSeen, markSeen } = require('../src/game/tutorialProgress.ts');
const { LEVEL_ORDER } = require('../src/game/levels.ts');
const { createPuzzle, playTurn, resolveAction } = require('../src/game/core.ts');
const { LOGIC_DEMO, LOGIC_TUTORIALS, logicLessonFrame } = require('../src/game/logicLesson.ts');
const { CIRCUIT_DEMO, circuitLessonFrame } = require('../src/game/circuitLesson.ts');
const { SCARAB_PREVIEW_TUTORIAL, SCARAB_DEMO_SEED, scarabLessonFrame } = require('../src/game/experiments/scarabTutorial.ts');
assert.deepEqual(TUTORIALS.map(t=>t.level),['pumpHouse','primePump','prismTower','oasisRelay','saltSealedIntake','saltboundHinges','marketArrival','riverBend','broadwaterTurn','clearingTheBend','firstDew','signalDrift','sharedSignal','seedStore','wingedSignal','silentHoist','twinBolts','eitherWatch','balanceLock','frozenDescent','eyeOfMountain','frozenDescent']);
assert.equal(new Set(TUTORIALS.map(t=>t.id)).size,22);
for(const t of TUTORIALS){
  if(t.id === 'markCurse') assert.equal(TUTORIAL_BY_LEVEL[t.level].id,'markOfMoloch');
  else assert.equal(TUTORIAL_BY_LEVEL[t.level],t);
  assert.ok(LEVEL_ORDER.includes(t.level));
  assert.ok(t.stages.length >= (t.id==='markCurse'?3:4));
}
const memory=new Map();
const store={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
const guest={kind:'guest'}, accountA={kind:'account',accountId:'alpha'}, accountB={kind:'account',accountId:'beta'}, sandbox={kind:'sandbox'};
markSeen(guest,'jet',store);markSeen(accountA,'prism',store);markSeen(sandbox,'seedpod',store);
assert.deepEqual([...readSeen(guest,store)],['jet']);assert.deepEqual([...readSeen(accountA,store)],['prism']);
assert.deepEqual([...readSeen(accountB,store)],[]);assert.deepEqual([...readSeen(sandbox,store)],['seedpod']);
assert.notEqual(tutorialScopeKey(accountA),tutorialScopeKey(accountB));
store.setItem(tutorialScopeKey(accountB),JSON.stringify({version:1,seen:['jet','bogus','prism',4]}));
assert.deepEqual([...readSeen(accountB,store)],['jet','prism']);
store.setItem(tutorialScopeKey(accountB),'{bad');assert.deepEqual([...readSeen(accountB,store)],['jet','prism']);
const blocked={getItem(){throw new Error('denied')},setItem(){throw new Error('denied')}};
markSeen({kind:'account',accountId:'offline'},'flywheel',blocked);
assert.deepEqual([...readSeen({kind:'account',accountId:'offline'},blocked)],['flywheel']);
const stale={getItem(){return JSON.stringify({version:1,seen:['jet']})},setItem(){throw new Error('quota')}};
markSeen({kind:'account',accountId:'quota'},'prism',stale);
assert.deepEqual([...readSeen({kind:'account',accountId:'quota'},stale)],['jet','prism'],'quota fallback survives a subsequent read');
const seed=TUTORIALS.find(t=>t.id==='seedpod'), jet=TUTORIALS.find(t=>t.id==='jet');
assert.equal(tutorialAvailable(seed,[],null,false,false,new Set(['seedpod'])),false,'local preference never unlocks Farmland');
assert.equal(tutorialAvailable(seed,['seedStore'],null,true),true);
assert.equal(tutorialAvailable(seed,[],null,false,true),true,'sandbox library may preview all');
assert.equal(tutorialAvailable(jet,[],null,false),false);
assert.equal(tutorialAvailable(jet,[],'pumpHouse',false),true);
assert.equal(tutorialAvailable(jet,['pumpHouse'],null,false),true);
assert.equal(tutorialAvailable(jet,[],null,false,false,new Set(['jet'])),true);
assert.equal(SCARAB_PREVIEW_TUTORIAL.stages.length, 5);
assert.equal(TUTORIAL_BY_LEVEL.wingedSignal.stages, SCARAB_PREVIEW_TUTORIAL.stages);
assert.equal(Object.hasOwn(SCARAB_PREVIEW_TUTORIAL, 'level'), false);
assert.equal(TUTORIAL_BY_LEVEL.silentHoist.id, 'circuit');
assert.equal(tutorialAvailable(TUTORIAL_BY_LEVEL.silentHoist, [], null, true), false);
assert.equal(tutorialAvailable(TUTORIAL_BY_LEVEL.silentHoist, [], 'silentHoist', true), true);
markSeen(guest, 'scarab', store);
markSeen(guest, 'circuit', store);
assert.deepEqual([...readSeen(guest, store)], ['jet', 'scarab', 'circuit']);
assert.equal(scarabLessonFrame(3).tap, 12);
const firstFrame = scarabLessonFrame(0);
const completedSquare = scarabLessonFrame(1);
assert.deepEqual(firstFrame.arrow, [13, 12]);
assert.deepEqual(completedSquare.hot.map(index => completedSquare.board.flat()[index]), ['W', 'W', 'W', 'W']);
const kinds = { G: 'gear', L: 'leaf', W: 'water' };
const cell = index => ({ row: Math.floor(index / 5), col: index % 5 });
const demo = {
  ...createPuzzle(312),
  board: Array.from({ length: 9 }, (_, row) => Array.from({ length: 9 }, (_, col) => {
    const kind = kinds[firstFrame.board[row]?.[col]];
    return kind ? { id: row * 9 + col + 1, kind } : null;
  })),
  mask: Array.from({ length: 9 }, (_, row) => Array.from({ length: 9 }, (_, col) => row < 5 && col < 5)),
  nextId: 100,
  goals: { water: 35, leaf: 0 },
  squareMatches: true,
  keeperTarget: Number.MAX_SAFE_INTEGER,
};
const make = playTurn(demo, ...firstFrame.arrow.map(cell));
assert.deepEqual(make.powersCreated, [{ cell: cell(12), power: 'scarab' }]);
const made = make.steps.find(step => step.kind === 'clear');
assert.deepEqual(made.cells.slice().sort((a,b) => a.row - b.row || a.col - b.col), [6, 7, 11].map(cell));
assert.equal(made.board[2][2].id, demo.board[2][3].id);
const normalTiles = { gear: 'G', leaf: 'L', water: 'W' };
const engineBoard = made.board.slice(0, 5).map(row => row.slice(0, 5).map(tile =>
  !tile ? '.' : tile.power === 'scarab' ? 'B' : normalTiles[tile.kind]));
assert.deepEqual(scarabLessonFrame(2).board, engineBoard, 'the illustrated board matches the engine’s three clears');
const fire = playTurn({ ...demo, board: made.board, seed: SCARAB_DEMO_SEED }, cell(12), cell(12));
const targets = scarabLessonFrame(4).strikes.map(cell);
assert.deepEqual(fire.steps.flatMap(step => step.effects ?? []), [{ cell: cell(12), power: 'scarab', targets }]);
const affected = fire.steps.find(step => step.kind === 'clear');
for (const { row, col } of targets) assert.equal(affected.board[row][col], null);
const circuit = circuitLessonFrame(0);
const switchCell = cell(CIRCUIT_DEMO.switchIndex);
const gate = cell(CIRCUIT_DEMO.gateIndex);
const cargo = cell(CIRCUIT_DEMO.crateIndex);
const circuitTiles = { ...kinds, C: 'crate' };
const circuitPuzzle = {
  ...demo,
  board: demo.board.map((row, y) => row.map((_, x) => {
    const kind = circuitTiles[circuit.board[y]?.[x]];
    return kind ? { id: y * 9 + x + 1, kind } : null;
  })),
  relays: [{ switch: switchCell, gate, open: false }],
  squareMatches: false,
  goals: { water: 35, leaf: 0, crate: 1 },
};
const cargoTile = circuitPuzzle.board[cargo.row][cargo.col];
const turn = playTurn(circuitPuzzle, ...CIRCUIT_DEMO.swap.map(cell));
const [swap, clear, fall, deliver] = turn.steps;
assert(circuitLessonFrame(2).open && circuitLessonFrame(3).open);
assert.deepEqual([swap.kind, clear.kind, fall.kind, deliver.kind], ['swap', 'clear', 'fall', 'deliver']);
assert.equal(swap.relays[0].open, false);
assert.deepEqual(clear.cells, CIRCUIT_DEMO.match.map(cell));
assert.deepEqual(clear.relaysOpened, [0]);
assert.equal(clear.relays[0].open, true);
assert.equal(clear.board[cargo.row][cargo.col].id, cargoTile.id);
assert.equal(fall.board[gate.row][gate.col].id, cargoTile.id);
assert.deepEqual(deliver.deliveries, [{ cell: gate, id: cargoTile.id }]);
assert.equal(deliver.goals.crate, 0);
assert(turn.steps.slice(1).every(step => step.relays[0].open));
const adjacentHit = {
  ...circuitPuzzle,
  board: circuitPuzzle.board.map(row => row.map(tile => tile && { ...tile })),
};
adjacentHit.board[0][0].jet = 'row';
const missed = playTurn(adjacentHit, cell(0), cell(0));
assert(missed.steps.some(step => step.kind === 'clear'));
assert(missed.steps.every(step => !step.relays[0].open), 'adjacent hits leave the gate shut');
adjacentHit.board[1][0].jet = 'row';
const direct = playTurn(adjacentHit, cell(5), cell(5));
assert.deepEqual(direct.steps.find(step => step.kind === 'clear').relaysOpened, [0]);

for (const [lesson, mode] of LOGIC_TUTORIALS.map((lesson, index) => [lesson, ['and','or','xor'][index]])) {
  const { inputs, gate, crate } = LOGIC_DEMO;
  const level = {
    id: 'logic-lesson-fixture', seed: 14605, moves: 15, lesson: 'practice',
    goals: { water: 99, leaf: 0, crate: 1 }, keeperTarget: Number.MAX_SAFE_INTEGER,
    boardLayout: [...Array(5).fill('#####....'), ...Array(4).fill('.........')],
    crates: [cell(crate)], relayGroups: [{ mode, inputs: inputs.map(cell), gate: cell(gate) }],
  };
  let state = createPuzzle(level);
  assert.deepEqual(state.relays[0].lit, logicLessonFrame(lesson.id, 0).lit);
  const hit = index => resolveAction(state, { kind: 'tileBomb', target: cell(index) });
  const compare = (turn, stage) => {
    const expected = logicLessonFrame(lesson.id, stage);
    const wave = turn.steps.find(step => step.relayChanges);
    assert(wave, `${lesson.id} stage ${stage} has an engine relay wave`);
    assert.deepEqual(wave.relays[0].lit, expected.lit);
    assert.equal(wave.relays[0].open, expected.open);
    assert.deepEqual(wave.relaysOpened, expected.open ? [0] : undefined);
    state = turn.state;
    if (expected.open) assert(turn.steps.some(step => step.deliveries?.length === 1), 'released gate lets the crate deliver');
    if (expected.open) assert(turn.steps.slice(turn.steps.indexOf(wave)).every(step => step.relays[0].open));
  };
  if (mode === 'xor') {
    state.board[1][0].jet = 'row';
    compare(playTurn(state, cell(5), cell(5)), 1);
  } else compare(hit(inputs[0]), 1);
  if (mode === 'and') compare(hit(inputs[1]), 2);
  if (mode === 'xor') compare(hit(inputs[0]), 2);
  if (mode === 'or') {
    state = createPuzzle(level);
    assert(hit(inputs[1]).steps.some(step => step.relaysOpened?.includes(0)), 'either OR input opens the gate');
  }
  if (mode === 'or') state = hit(inputs[1]).state;
  assert.equal(hit(inputs[0]).state.relays[0].open, true, 'released gates stay open on later hits');
  assert.equal(logicLessonFrame(lesson.id, 3).delivering, true);
  assert.equal(tutorialAvailable(TUTORIAL_BY_LEVEL[lesson.level], [], null, true), false);
  assert.equal(tutorialAvailable(TUTORIAL_BY_LEVEL[lesson.level], [], lesson.level, true), true);
}


assert.equal(TUTORIAL_BY_LEVEL.frozenDescent.id, 'markOfMoloch');
assert.equal(TUTORIAL_BY_LEVEL.eyeOfMountain.id, 'markDeduction');
const markScope = {kind:'account',accountId:'mark-lesson-test',campaignGeneration:3};
const previousGeneration = {...markScope,campaignGeneration:2};
markSeen(previousGeneration, 'jet', store);
markSeen(markScope, 'markOfMoloch', store);
assert.deepEqual([...readSeen(markScope, store)], ['markOfMoloch']);
assert.deepEqual([...readSeen(previousGeneration, store)], ['jet']);
assert.equal(tutorialAvailable(TUTORIAL_BY_LEVEL.eyeOfMountain, [], null, true, false, readSeen(markScope, store)), false);
assert.equal(tutorialAvailable(TUTORIAL_BY_LEVEL.eyeOfMountain, [], 'eyeOfMountain', true), true);
markSeen(markScope, 'markDeduction', store);
assert.deepEqual([...readSeen(markScope, store)], ['markOfMoloch','markDeduction']);

const { createMarkState } = require('../src/game/molochMark.ts');
const markProfile = { starting:0, refillDenominator:1, maxConcurrent:0, maxSpawned:0 };
const markRows = [
  ['gear','leaf','water','gear','leaf'],
  ['leaf','gear','leaf','water','gear'],
  ['mark','mark','gear','mark','water'],
  ['gear','water','mark','gear','leaf'],
  ['leaf','gear','water','leaf','gear'],
];
const markExample = (rows, water, target) => {
  const fixture = {
    ...demo,
    board: demo.board.map((row, y) => row.map((_, x) => {
      const kind = rows[y]?.[x];
      return kind ? { id:y*9+x+1, kind } : null;
    })),
    squareMatches: false,
    goals: { water, leaf:0, crate:1 },
  };
  return { ...fixture, molochMark: createMarkState(markProfile, fixture.seed, {water:target,leaf:0}) };
};
const matchedMarks = playTurn(markExample(markRows,3,7), cell(17), cell(12));
assert(matchedMarks.valid);
assert.deepEqual(matchedMarks.powersCreated, [{cell:cell(12), power:'jet'}]);
assert.equal(matchedMarks.stats.marksMatched,4);
assert.equal(matchedMarks.stats.markPointsLost,0);
const fireAtMarks = (marks, water, target) => {
  const rows = markRows.map(row => [...row]);
  rows[3][2] = 'leaf';
  rows[2] = [marks === 3 ? 'mark' : 'water','mark','gear','mark','leaf'];
  const fixture = markExample(rows, water, target);
  fixture.board[2][2].jet = 'row';
  return playTurn(fixture, cell(12), cell(12));
};
const twoMarks = fireAtMarks(2,3,7);
assert.equal(twoMarks.stats.marksPowerCleared,2);
assert.equal(twoMarks.stats.markPointsLost,2);
assert.deepEqual(twoMarks.stats.markLosses,{water:2});
assert.deepEqual(twoMarks.steps.find(step => step.markPointsLost).markLosses,{water:2});
const threeMarks = fireAtMarks(3,3,7);
assert.equal(threeMarks.stats.marksPowerCleared,3);
assert.equal(threeMarks.stats.markPointsLost,2);
const noQuota = fireAtMarks(2,0,0);
assert.equal(noQuota.stats.marksPowerCleared,2);
assert.equal(noQuota.stats.markPointsLost,0);
console.log('Twenty-one campaign lessons verified, including Scarab and legacy and grouped relay and Mark examples.');

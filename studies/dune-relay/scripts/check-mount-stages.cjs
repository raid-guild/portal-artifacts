const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const ts = require('typescript');
require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);

const {createPuzzle, playTurn, resolveAction, occupancyMask} = require('../src/game/core.ts');
const {prepareStartingBoosters} = require('../src/game/boosters.ts');
const point = n => ({row: Math.floor(n / 10) - 1, col: n % 10 - 1});
const points = ns => ns.map(point);
const at = (grid, n) => { const {row,col} = point(n); return grid[row][col]; };
const put = (grid, n, value) => { const {row,col} = point(n); grid[row][col] = value; };
const json = value => JSON.parse(JSON.stringify(value));
const bomb = n => ({kind: 'tileBomb', target: point(n)});
const swap = (a, b = a) => ({kind: 'swap', from: point(a), to: point(b)});
const gear = {kind: 'gear'};
const base = {seed: 15010, moves: 60, lesson: 'practice', squareMatches: true,
  goals: {water: 0, leaf: 0}, keeperTarget: Number.MAX_SAFE_INTEGER};
const advance = turn => turn.steps.filter(step => step.kind === 'stageChange');
const checkAction = (state, action) => {
  const snapshot = json(state);
  const turn = resolveAction(state, action);
  assert.equal(JSON.stringify(turn), JSON.stringify(resolveAction(json(state), json(action))));
  assert.deepEqual(json(state), snapshot, 'resolution must leave the prepared state intact');
  assert(advance(turn).length <= 1);
  return turn;
};

const lockdownLevel = {...base, relays: [
  {switch: point(22), gate: point(82)}, {switch: point(24), gate: point(84)},
  {switch: point(26), gate: point(86)},
], stage: {kind: 'lockdown', bankOrder: [0,1,2]}};
let lockdown = createPuzzle(lockdownLevel);
assert.equal(lockdown.mountStage.activeBank, 0);
const earlyBomb = checkAction(lockdown, bomb(24));
assert(earlyBomb.valid);
assert.equal(earlyBomb.state.moves, lockdown.moves);
assert.equal(earlyBomb.state.status, 'playing', 'zero goals alone cannot finish a staged puzzle');
assert.equal(earlyBomb.state.relays[1].open, false);
assert.deepEqual(advance(earlyBomb), []);

for (const spell of [{jet:'row'},{power:'flywheel'},{power:'prism'},{power:'scarab'}]) {
  const state = json(lockdown);
  put(state.board, 23, {...at(state.board, 23), ...gear, ...spell});
  const cast = checkAction(state, swap(23));
  assert(cast.valid);
  assert(cast.steps.every(step => !step.relays[1].open && !step.relays[2].open), 'future inputs ignore each power and cascade');
}
put(lockdown.board, 23, {...at(lockdown.board, 23), ...gear, jet:'row'});
const first = checkAction(lockdown, swap(23));
assert.deepEqual(first.state.relays.map(relay => relay.open), [true,false,false], 'one beam hits all banks, only the active bank releases');
assert.equal(first.state.mountStage.activeBank, 1);
assert.equal(advance(first).length, 1);
assert.equal(first.steps.at(-1).mountStageChange.from.activeBank, 0);
assert.equal(first.steps.at(-1).mountStageChange.to.activeBank, 1);
assert.deepEqual(first.steps.at(-1).board, first.state.board);
lockdown = checkAction(first.state, bomb(24)).state;
assert.equal(lockdown.mountStage.activeBank, 2);
lockdown.moves = 1;
put(lockdown.board, 25, {...at(lockdown.board,25), ...gear, jet:'row'});
const last = checkAction(lockdown, swap(25));
assert.equal(last.state.moves, 0);
assert.equal(last.state.status, 'won', 'stage completion precedes last-move status');
assert.equal(last.state.mountStage.activeBank, 3);

const finalXor = {mode: 'xor', inputs: points([26,28]), gate: point(86), reversible: true};
const reversibleLockdown = createPuzzle({...lockdownLevel, goals:{water:999,leaf:0},
  relays:lockdownLevel.relays.slice(0,2), relayGroups:[finalXor]});
assert.throws(() => createPuzzle({...lockdownLevel, relays:lockdownLevel.relays.slice(0,2),
  relayGroups:[finalXor], stage:{kind:'lockdown',bankOrder:[2,0,1]}}), /final Lockdown XOR/);
const advanceBank = (state, n) => {
  const fixture = json(state);
  put(fixture.board,n,{id:at(fixture.board,n).id,kind:'gear'});
  return checkAction(fixture,bomb(n)).state;
};
let finalBank = advanceBank(advanceBank(reversibleLockdown,22),24);
assert.equal(finalBank.mountStage.activeBank,2);
finalBank = advanceBank(finalBank,26);
assert.equal(finalBank.mountStage.activeBank,3);
assert.equal(finalBank.relays[2].open,true);
finalBank = advanceBank(finalBank,28);
assert.equal(finalBank.mountStage.activeBank,3);
assert.equal(finalBank.relays[2].requestedOpen,false);
assert.equal(finalBank.relays[2].pendingClose,true);
put(finalBank.board,86,{id:at(finalBank.board,86).id,kind:'leaf'});
finalBank = advanceBank(finalBank,86);
assert.equal(finalBank.relays[2].open,false);
finalBank = advanceBank(finalBank,26);
assert.equal(finalBank.relays[2].open,true);
assert.equal(finalBank.mountStage.activeBank,3);

const isolatedCells = [22,24,82,84];
const isolatedLayout = Array.from({length:9}, (_, r) => Array.from({length:9}, (_, c) =>
  isolatedCells.includes((r+1)*10+c+1) ? '#' : '.').join(''));
const isolated = createPuzzle({...base, boardLayout:isolatedLayout,
  relays:lockdownLevel.relays.slice(0,2), stage:{kind:'lockdown',bankOrder:[0,1]}});
for (const n of [22,24]) {
  const tile = at(isolated.board,n);
  put(isolated.board,n,{id:tile.id,kind:'leaf'});
}
const recovery = checkAction(isolated,bomb(22));
const recoveryStep = advance(recovery)[0];
const beforeRecovery = recovery.steps.at(-2);
assert.equal(recovery.state.mountStage.activeBank,1);
assert.equal(recovery.state.status,'playing');
assert.equal(recovery.stats.reshuffles,0);
assert(at(recoveryStep.board,22).jet, 'a dead board gets an actionable rescue on the existing tile');
assert.equal(at(recoveryStep.board,22).id,at(beforeRecovery.board,22).id);
assert.equal(at(recoveryStep.board,24).id,at(beforeRecovery.board,24).id);

const chamber = [44,45,46,54,55,56,64,65,66];
const shutters = [35,53,57,75];
const shell = [33,34,36,37,43,47,63,67,73,74,76,77];
const wet = [25,52,58,85];
const heartLevel = {...base, goals: {...base.goals, crust:12, condensation:13},
  relays: [15,51,59,95].map((n,i)=>({switch:point(n),gate:point(shutters[i])})),
  crust: points(shell), condensation:{collectors:points([...wet,...shutters,...chamber]),wet:points(wet)},
  stage:{kind:'heart',chamber:points(chamber),shell:points(shell),shutterIndexes:[0,1,2,3]}};
const heart = createPuzzle(heartLevel);
assert.equal(heart.mountStage.phase, 'shell');
assert(chamber.every(n => !at(heart.mask,n) && !at(occupancyMask(heart.mask,heart.relays),n) && !at(heart.board,n)));
const boosters = prepareStartingBoosters(heart, ['jet','flywheel','prism']);
assert.equal(boosters.placements.length, 3);
assert(chamber.every(n => !at(boosters.puzzle.board,n)));
assert.equal(checkAction(heart,bomb(55)).valid, false);
assert.equal(checkAction(heart,{kind:'freeSwap',from:point(55),to:point(56)}).valid, false);
for (const spell of [{jet:'column'},{power:'flywheel'},{power:'prism'},{power:'scarab'}]) {
  const state = json(heart);
  const position = spell.power === 'flywheel' ? 42 : 25;
  put(state.board, position, {...at(state.board,position), ...gear, ...spell});
  const cast = checkAction(state,swap(position));
  assert(cast.valid);
  for (const step of cast.steps) {
    assert(step.relays.every(relay => !relay.open));
    assert(chamber.every(n => !at(step.board,n)));
    assert.equal(step.goals.condensation, 13);
    assert.deepEqual(step.wet, heart.condensation.wet);
    assert(!step.effects?.flatMap(effect=>effect.targets).some(target =>
      points(chamber).some(cell=>cell.row===target.row && cell.col===target.col)));
  }
}

let state = heart;
for (const salt of shell) {
  if (at(state.crust,salt)) state = checkAction(state,bomb(salt)).state;
}
assert.equal(state.mountStage.phase, 'circuits');
assert.equal(state.goals.crust, 0);
assert.equal(state.goals.condensation, 13);
assert(chamber.every(n=>!at(state.board,n)));
assert(state.relays.every(relay=>!relay.open), 'the shell action cannot also arm a shutter');
for (const input of [15,51,59]) {
  state = checkAction(state,bomb(input)).state;
  assert.equal(state.mountStage.phase, 'circuits');
  assert.equal(state.goals.condensation, 13);
}
put(state.board,95,{...at(state.board,95), ...gear, jet:'column'});
const beforeRestore = json(state);
const restore = checkAction(state,swap(95));
assert.equal(restore.state.mountStage.phase,'restore');
assert.equal(restore.state.moves,beforeRestore.moves-1);
assert.equal(restore.state.goals.condensation,13,'the shutter-opening wave cannot wet the chamber');
assert.deepEqual(restore.state.condensation.wet,heart.condensation.wet);
const [opened] = advance(restore);
assert.equal(opened.mountStageChange.from.phase,'circuits');
assert.deepEqual(opened.cells,points(chamber));
const priorFrame = restore.steps[restore.steps.indexOf(opened)-1];
assert.equal(restore.steps.at(-1),opened);
assert.deepEqual(opened.goals,priorFrame.goals);
assert.deepEqual(opened.wet,priorFrame.wet);
assert.equal(opened.keeperCharge,priorFrame.keeperCharge);
assert.deepEqual(opened.collections,[]);
assert(chamber.every(n=>at(opened.mask,n)&&at(opened.board,n)));
const previousIds = new Set(priorFrame.board.flat().filter(Boolean).map(tile=>tile.id));
for (const tile of opened.board.flat().filter(Boolean)) previousIds.delete(tile.id);
assert.equal(previousIds.size,0);
assert.equal(new Set(opened.board.flat().filter(Boolean).map(tile=>tile.id)).size,81);
assert.notEqual(restore.state.seed,beforeRestore.seed);
const wetPath = json(restore.state);
put(wetPath.board,25,{...at(wetPath.board,25), ...gear, jet:'column'});
const water = checkAction(wetPath,swap(25));
assert(water.state.goals.condensation < 13);
for (const n of [35,45,55,65,75]) assert.equal(at(water.state.condensation.wet,n),true);
const forcedLoss = checkAction({...beforeRestore,moves:1},swap(95));
assert.equal(forcedLoss.state.mountStage.phase,'restore');
assert.equal(forcedLoss.state.moves,0);
assert.equal(forcedLoss.state.status,'lost','revealing the chamber on the last move does not collect it or grant a turn');
assert.equal(playTurn(heart,point(55),point(56)).valid,false);
assert.throws(()=>createPuzzle({...lockdownLevel,stage:{kind:'lockdown',bankOrder:[0,0]}}),/distinct valid relay/);
console.log('Mount stages passed: prepared action replay, Lockdown ordering, powers, Heart chamber, four shutters, safe reveal, real wet path, and last-move outcomes.');

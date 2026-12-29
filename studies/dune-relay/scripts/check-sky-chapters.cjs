const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const ts = require('typescript');
const Module = require('node:module');
Module._extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, filename);
const { LEVEL_ORDER, LEVELS, MAP_DESTINATIONS } = require('../src/game/levels.ts');
const { createPuzzle, playTurn, resolveAction, resolveFinaleRefill, isSpecial } = require('../src/game/core.ts');
const { prepareStartingBoosters } = require('../src/game/boosters.ts');
const { castleLevelForCompanion, companionSnapshot } = require('../src/game/companionAbilities.ts');
const { contentVersion, previousContentVersion, preparedAttemptLevel, recoverableToolJournalVersion } = require('../src/game/cloud.ts');
const { startAttempt } = require('../src/game/playtest.ts');
const serverContent = require('../../../services/leaderboards/src/dune-content.json');
const historicalCaps = require('../../../services/leaderboards/src/dune-legacy-moves.json');
const oldCaps = historicalCaps[previousContentVersion];
const tunedCaps = historicalCaps['chapter-10-2'];
const witnesses = require('./fixtures/sky-winning-routes.json');
const balloon = ['signalDrift','mooringLines','towerSignals','landingChecks','crossedOrders','saltedRelays','pairedTowers','signalGarden','clearTheAir','openTheCloudRoute'];
const raida = ['sharedSignal','cloudCourtyard','echoGalleries','signalWindows','cloudDeliveries','pairedInstructions','highCourtyard','sharedManifest','resolveTheEcho','openTheSkyway'];
const cell = (row,col) => ({row,col});
assert.deepEqual(LEVEL_ORDER.slice(80,100), [...balloon,...raida]);
assert.equal(crypto.createHash('sha256').update(JSON.stringify(LEVEL_ORDER.slice(0,80).map(id=>LEVELS[id]))).digest('hex'), '070804634e0f00a8c131efbeecc3d779b08ea1a8c318f9046bc9d8a8f79d9dfc', 'existing 80 level definitions stay unchanged');
assert.equal(contentVersion,'chapter-14-4');
assert.equal(serverContent.contentVersion,contentVersion);
assert.equal(Object.keys(oldCaps).length,100);
assert.equal(Object.keys(tunedCaps).length,100);
const oldLevels = LEVEL_ORDER.slice(0,100).map(id=>preparedAttemptLevel(id,previousContentVersion));
assert.equal(crypto.createHash('sha256').update(JSON.stringify(oldLevels)).digest('hex'), '18f3fa32df6c052202550b1b42e8641f4188f44ba5b2a7958ca1831413f243b6', 'all 100 original definitions recovered');
const budgets = {
  cloudDeliveries: { moves:28, goals:{ water:46, leaf:30, crate:3 } },
  highCourtyard: { moves:29, goals:{ water:60, leaf:30 } },
  resolveTheEcho: { moves:32, goals:{ water:62, leaf:24 } },
};
for (const [index, old] of oldLevels.entries()) {
  const current = LEVELS[old.id];
  assert.deepEqual(current,{...old,...budgets[old.id]},`${old.id} changes only the approved budgets`);
  assert.deepEqual(serverContent.levels[index],{ id:old.id, moves:current.moves, chapter:current.chapter ?? 'oasis' });
  assert.equal(oldCaps[old.id],old.moves);
  assert.equal(tunedCaps[old.id],current.moves);
  assert.deepEqual(preparedAttemptLevel(old.id,'chapter-10-2'),current);
  if (!budgets[old.id]) continue;
  for (const id of ['keeper','wayfinder','gatewright','fieldkeeper','towncrier','artificer']) {
    const companion=companionSnapshot(id);
    const oldBoard=createPuzzle(castleLevelForCompanion(old,companion));
    const newBoard=createPuzzle(castleLevelForCompanion(current,companion));
    assert.deepEqual(newBoard,{...oldBoard,moves:current.moves,goals:current.goals},`${old.id}/${id} keeps its original opening`);
  }
}
assert(recoverableToolJournalVersion(previousContentVersion,'resolveTheEcho'));
assert(!recoverableToolJournalVersion('unknown','resolveTheEcho'));
assert.throws(()=>preparedAttemptLevel('resolveTheEcho','unknown'),/unsupported content version/);
assert.throws(()=>preparedAttemptLevel('resolveTheEcho','chapter-8-2'),/unsupported content version/);
const oldEcho = preparedAttemptLevel('resolveTheEcho',previousContentVersion);
const recoveredRecord = startAttempt(oldEcho,createPuzzle(oldEcho),undefined,[],0,'campaign',null,previousContentVersion);
assert.equal(recoveredRecord.contentVersion,previousContentVersion);
assert.equal(recoveredRecord.initialMoves,29);
assert.equal(recoveredRecord.initialGoals.leaf,32);
assert.equal(startAttempt(LEVELS.resolveTheEcho,createPuzzle(LEVELS.resolveTheEcho)).contentVersion,contentVersion);
assert.equal(witnesses.length,120,'six no-purchase companion routes for each new level');
assert.equal(new Set(witnesses.map(route=>`${route.levelId}/${route.companionId}`)).size,120);
const masks = new Set();
for (const [index,id] of [...balloon,...raida].entries()) {
  const level=LEVELS[id], puzzle=createPuzzle(level), witness=witnesses.find(route=>route.levelId===id);
  assert(witness,`${id} has a winning route`);
  assert.equal(level.chapter,index<10?'balloon':'raida');
  assert.ok(MAP_DESTINATIONS[id],`${id} has a map destination`);
  assert.equal(level.destination,id,`${id} has its own destination`);
  const mask=puzzle.mask.map(row=>row.map(Boolean=>Boolean?'#':'.').join('')).join('/');
  assert(!masks.has(mask),`${id} has a distinct board shape`); masks.add(mask);
  assert.deepEqual(level.symbols,['water','gear','leaf','pennant','key'],'symbol pool stays familiar');
  if(index<10) {
    assert.equal(puzzle.board.flat().filter(tile=>tile?.glitchCountdown).length,level.goals.glitch);
    assert.equal(puzzle.symbolCycle,undefined);
  } else {
    assert.equal(puzzle.board.flat().filter(tile=>tile?.glitchCountdown).length,0);
    assert.deepEqual(puzzle.symbolCycle,{source:'leaf',alternate:'water',period:3,remaining:3,alternateActive:false});
    assert(puzzle.board.flat().some(tile=>tile?.cycleBaseKind==='leaf'));
  }
  let state=createPuzzle(castleLevelForCompanion(level,companionSnapshot(witness.companionId)));
  for(const move of witness.moves) {
    const turn=playTurn(state,move.from,move.to);
    assert(turn.valid,`${id} route contains only valid paid moves`);
    state=turn.state;
    if(state.status==='won') break;
  }
  assert.equal(state.status,'won',`${id} route wins without purchased powers`);
  assert.equal(state.moves,witness.movesRemaining,`${id} route has stable remaining moves`);
  assert(Object.values(state.goals).every(value=>value===0));
  assert.equal(witness.moves.length,level.moves-state.moves);
}
for(const witness of witnesses.filter(route=>route.companionId!=='keeper')){
  let state=createPuzzle(castleLevelForCompanion(LEVELS[witness.levelId],companionSnapshot(witness.companionId)));
  for(const move of witness.moves){const turn=playTurn(state,move.from,move.to);assert(turn.valid,`${witness.levelId}/${witness.companionId} valid move`);state=turn.state;if(state.status==='won')break;}
  assert.equal(state.status,'won',`${witness.levelId}/${witness.companionId} no-purchase win`);
  assert.equal(state.moves,witness.movesRemaining);
}
const firstValid=(state)=>{
  for(let row=0;row<9;row++)for(let col=0;col<9;col++)for(const to of [cell(row,col+1),cell(row+1,col),...(isSpecial(state.board[row][col])?[cell(row,col)]:[])]){
    if(to.row>=9||to.col>=9)continue;
    const turn=playTurn(state,cell(row,col),to);
    if(turn.valid)return turn;
  }
  throw new Error('No valid move');
};
let phase=createPuzzle(LEVELS.sharedSignal);
const originalWater=new Set(phase.board.flat().filter(tile=>tile?.kind==='water'&&!tile.cycleBaseKind).map(tile=>tile.id));
for(let turnNumber=1;turnNumber<=6;turnNumber++){
  const before=phase;
  const turn=firstValid(phase);
  phase=turn.state;
  const step=turn.steps.find(step=>step.kind==='symbolCycle');
  assert(step,`paid turn ${turnNumber} records cycle phase`);
  assert.deepEqual(step.symbolCycle,phase.symbolCycle,`turn ${turnNumber} snapshots phase`);
  assert.equal(phase.symbolCycle.remaining,3-(turnNumber%3)||3);
  assert.equal(phase.symbolCycle.alternateActive,turnNumber>=3&&turnNumber<6);
  assert.equal(step.transformedCells.length>0,turnNumber%3===0,'transformation occurs on every third paid move');
  assert.deepEqual(step.goals,turn.steps[turn.steps.indexOf(step)-1].goals,'transformation alone grants no collection credit');
  for(const tile of phase.board.flat())if(tile?.cycleBaseKind==='leaf')assert.equal(tile.kind,phase.symbolCycle.alternateActive?'water':'leaf','surviving base reeds follow current phase');
  for(const tile of phase.board.flat())if(tile&&originalWater.has(tile.id)&&!isSpecial(tile))assert.equal(tile.kind,'water','original water never becomes reed');
  assert.equal(before.symbolCycle.remaining,3-((turnNumber-1)%3),'input state remains immutable');
}
const invalid=playTurn(phase,cell(0,0),cell(5,5));
assert(!invalid.valid);assert.equal(invalid.state,phase);
const bombTarget=(()=>{for(let row=0;row<9;row++)for(let col=0;col<9;col++)if(phase.mask[row][col]&&phase.board[row][col]&&!isSpecial(phase.board[row][col]))return cell(row,col)})();
const bomb=resolveAction(phase,{kind:'tileBomb',target:bombTarget});
assert(bomb.valid);assert.deepEqual(bomb.state.symbolCycle,phase.symbolCycle);assert(!bomb.steps.some(step=>step.kind==='symbolCycle'));
const free=(()=>{for(let row=0;row<9;row++)for(let col=0;col<9;col++)for(const to of [cell(row,col+1),cell(row+1,col)]){if(to.row>=9||to.col>=9)continue;const turn=resolveAction(phase,{kind:'freeSwap',from:cell(row,col),to});if(turn.valid)return turn}})();
assert(free?.valid);assert.deepEqual(free.state.symbolCycle,phase.symbolCycle);assert(!free.steps.some(step=>step.kind==='symbolCycle'));
const markedStart=createPuzzle(LEVELS.openTheCloudRoute);
const markedBoost=prepareStartingBoosters(markedStart,['jet','flywheel','prism']);
assert.equal(markedBoost.puzzle.goals.glitch,20);
assert.equal(markedBoost.puzzle.board.flat().filter(tile=>tile?.glitchCountdown).length,20,'starting powers do not consume cleanup marks');
assert(markedBoost.placements.every(placement=>!markedBoost.puzzle.board[placement.cell.row][placement.cell.col].glitchCountdown),'starting powers avoid marked tiles');
assert.equal(markedStart.board.flat().filter(tile=>tile?.glitchCountdown).length,20,'booster placement leaves source immutable');
const active=createPuzzle(LEVELS.sharedSignal);active.symbolCycle.remaining=2;active.symbolCycle.alternateActive=true;
for(const tile of active.board.flat())if(tile?.cycleBaseKind==='leaf')tile.kind='water';
const activeBombTarget=(()=>{for(let row=0;row<9;row++)for(let col=0;col<9;col++)if(active.board[row][col]?.kind==='water'&&!isSpecial(active.board[row][col]))return cell(row,col)})();
const activeBomb=resolveAction(active,{kind:'tileBomb',target:activeBombTarget});
assert(activeBomb.valid);assert(activeBomb.state.board.flat().some(tile=>tile?.id>=active.nextId&&tile.cycleBaseKind==='leaf'&&tile.kind==='water'),'refills enter the visible active phase');
const boosterActive=createPuzzle(LEVELS.sharedSignal);boosterActive.symbolCycle.remaining=2;boosterActive.symbolCycle.alternateActive=true;
for(const tile of boosterActive.board.flat())if(tile){tile.kind='water';tile.cycleBaseKind='leaf';}
const boostedCycle=prepareStartingBoosters(boosterActive,['jet','flywheel','prism']);
assert(boostedCycle.placements.every(placement=>{const tile=boostedCycle.puzzle.board[placement.cell.row][placement.cell.col];return tile.kind==='water'&&!tile.cycleBaseKind&&isSpecial(tile)}),'starting powers freeze visible phase color');
assert(boostedCycle.placements.every(placement=>boosterActive.board[placement.cell.row][placement.cell.col].cycleBaseKind==='leaf'),'starting boosters leave source immutable');
assert.notEqual(boostedCycle.puzzle.symbolCycle,boosterActive.symbolCycle,'booster copy owns its cycle snapshot');
const finale=resolveFinaleRefill(active,active.board.map(row=>row.map(()=>null)));
assert(finale.board.flat().some(tile=>tile?.cycleBaseKind==='leaf'&&tile.kind==='water'),'finale refill uses current phase');
const synthetic=()=>{const state=createPuzzle(LEVELS.sharedSignal);state.board=Array.from({length:9},(_,row)=>Array.from({length:9},(_,col)=>({id:row*9+col+1,kind:state.symbols[(row*2+col)%state.symbols.length]})));state.goals={water:100,leaf:100};return state};
const creation=synthetic();
for(const col of [3,4,5])creation.board[4][col]={id:creation.board[4][col].id,kind:'leaf',cycleBaseKind:'leaf'};
creation.board[4][6]={id:43,kind:'gear'};creation.board[3][6]={id:34,kind:'leaf',cycleBaseKind:'leaf'};
const created=playTurn(creation,cell(3,6),cell(4,6));
assert(created.valid);assert(created.powersCreated.some(power=>power.power==='jet'));
const made=created.state.board.flat().find(tile=>tile?.id===34);
assert(made?.jet);assert.equal(made.cycleBaseKind,undefined,'special creation freezes visible color');assert.equal(creation.board[3][6].cycleBaseKind,'leaf');
const prism=synthetic();prism.symbolCycle={source:'leaf',alternate:'water',period:3,remaining:2,alternateActive:true};
prism.board[4][3]={id:200,kind:'gear',power:'prism'};prism.board[4][4]={id:201,kind:'water'};prism.board[0][2]={id:202,kind:'water',cycleBaseKind:'leaf'};
const fired=playTurn(prism,cell(4,3),cell(4,4));
assert(fired.valid);assert(fired.steps.some(step=>step.effects?.some(effect=>effect.power==='prism'&&effect.selected==='water'&&effect.targets.some(target=>target.row===0&&target.col===2))),'Prism targets visible color');
assert(fired.stats.symbolsCleared.water>0);assert.equal(prism.board[0][2].cycleBaseKind,'leaf');
assert(!fired.state.board.flat().some(tile=>tile?.id===202),'Prism clears the cycling tile under its visible color');
assert(fired.steps.some(step=>step.collections?.some(credit=>credit.kind==='water'&&credit.cell.row===0&&credit.cell.col===2)),'visible color receives water goal credit');
const last=createPuzzle(LEVELS.sharedSignal);last.moves=1;last.goals={water:100,leaf:100};last.symbolCycle.remaining=1;const lastTurn=firstValid(last);
assert(lastTurn.steps.some(step=>step.kind==='symbolCycle'&&step.symbolCycle.alternateActive),'final paid move resolves phase before status');
assert.equal(lastTurn.state.moves,0);assert.equal(lastTurn.state.status,'lost');
const finalFlip=()=>{
  const state=createPuzzle(LEVELS.sharedSignal);
  state.mask=Array.from({length:9},()=>Array(9).fill(true));
  state.board=Array.from({length:9},(_,row)=>Array.from({length:9},(_,col)=>({id:row*9+col+1,kind:state.symbols[(row*2+col)%state.symbols.length]})));
  state.board[0][0]={id:1,kind:'leaf',cycleBaseKind:'leaf'};
  state.board[0][1]={id:2,kind:'water'};
  state.board[0][2]={id:3,kind:'leaf',cycleBaseKind:'leaf'};
  state.board[8][8]={id:81,kind:'gear',jet:'column'};
  state.symbolCycle.remaining=1;state.moves=1;state.goals={water:100,leaf:0};
  return state;
};
const trial=playTurn(finalFlip(),cell(8,8),cell(8,8));
assert(trial.valid);
const phaseIndex=trial.steps.findIndex(step=>step.kind==='symbolCycle');
assert(phaseIndex>=0 && trial.steps.slice(phaseIndex+1).some(step=>step.kind==='clear'&&step.collections?.some(credit=>credit.kind==='water')),'phase-created match clears after last paid move');
const finalWin=finalFlip();finalWin.goals.water=100-trial.state.goals.water;
assert.equal(playTurn(finalWin,cell(8,8),cell(8,8)).state.status,'won','final phase cascade can win before loss');
console.log('Sky chapter checks passed: 120 winning routes, distinct masks, legacy catalog, cycle timing and visible credit.');

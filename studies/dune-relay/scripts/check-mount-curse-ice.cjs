const assert = require('node:assert/strict');
const { withCompanion } = require('./author-mount-cargo-routes.cjs');
const { mountCell } = require('../src/game/mountMolochBoard.ts');
const { createPuzzle, playTurn, resolveAction } = require('../src/game/core.ts');
const { preparedAttemptLevel, contentVersion } = require('../src/game/cloud.ts');
const { LEVELS } = require('../src/game/levels.ts');
const old = require('./fixtures/mount-mark-winning-routes.json');

const examples = [
  ['frozenDescent','keeper',19,'6575',[55]],
  ['eyeOfMountain','none',10,'5262',[66]],
  ['lastEmber','none',11,'4656',[45,57]],
  ['molochsHeart','none',21,'7273',[82]],
];
const coords = command => [mountCell(+command.slice(0,2)), mountCell(+command.slice(2))];
const code = ({row,col}) => (row+1)*10+col+1;
for (const [id, companion, action, command, targets] of examples) {
  const original=preparedAttemptLevel(id,'chapter-15-2');
  assert.equal(original.molochMark.freezeOnPower,undefined);
  assert.equal(preparedAttemptLevel(id,contentVersion), LEVELS[id]);
  const authored=withCompanion(original,companion==='none'?null:companion);
  let prior=createPuzzle(authored);
  const route=old[id][companion].moves.split(' ');
  assert.equal(route[action-1],command);
  for (const move of route.slice(0,action-1)) {
    const turn=playTurn(prior,...coords(move));
    assert(turn.valid,id);
    prior=turn.state;
  }
  const legacy=playTurn(prior,...coords(command));
  assert(legacy.valid,id);
  assert(legacy.steps.every(step=>step.curseIceCreated===undefined),id);
  const enabled={...prior,molochMark:{...prior.molochMark,profile:{...prior.molochMark.profile,freezeOnPower:true}}};
  const actual=playTurn(enabled,...coords(command));
  assert(actual.valid,id);
  const creation=actual.steps.find(step=>step.curseIceCreated?.length);
  assert(creation,id);
  assert.deepEqual(creation.curseIceCreated.map(code).sort(),targets,id);
  for (const {row,col} of creation.curseIceCreated) {
    assert.equal(creation.board[row][col],null,id);
    assert.equal(creation.crust[row][col],1,id);
    assert.equal(creation.curseIce[row][col],true,id);
  }
  assert.equal(creation.markPointsLost,legacy.steps.find(step=>step.markPointsLost)?.markPointsLost,id);
  assert.equal(prior.curseIce,undefined,id);
  assert.equal(JSON.stringify(playTurn(JSON.parse(JSON.stringify(enabled)),...coords(command))),JSON.stringify(actual),id+' reload');
  const remaining = targets.map(mountCell).find(({row,col}) => actual.state.curseIce?.[row][col]);
  if (remaining) {
    const hit = resolveAction(actual.state,{kind:'tileBomb',target:remaining});
    assert(hit.valid,id);
    assert.equal(hit.state.curseIce[remaining.row][remaining.col],false,id);
    const clear=hit.steps.find(step=>step.kind==='clear');
    assert(!clear.collections.some(({kind,cell})=>kind==='crust' && code(cell)===code(remaining)),id);
    assert(!clear.spread?.some(cell=>code(cell)===code(remaining)),id);
    assert.equal(clear.markPointsLost,undefined,id);
  }
  console.log(id,command,targets,'legacy and cursed wave verified');
}

// Force a plain three-Mark match without a power on the moved tiles.
const base=preparedAttemptLevel('frozenDescent','chapter-15-2');
const clean = {
  ...base, crust:[], condensation:undefined, moves:1, keeperTarget:Number.MAX_SAFE_INTEGER,
  goals:{water:1}, molochMark:{starting:0,refillDenominator:100,maxConcurrent:4,maxSpawned:4,freezeOnPower:true},
};
const safe=createPuzzle(clean);
for (const [rank, kind] of [[11,'mark'],[12,'mark'],[13,'gear'],[23,'mark']]) {
  const {row,col}=mountCell(rank);
  safe.board[row][col]={id:safe.board[row][col].id,kind};
}
const plain=playTurn(safe,...coords('1323'));
assert(plain.valid);
const firstClear=plain.steps.find(step=>step.kind==='clear');
assert(firstClear.cells.some(cell=>code(cell)===11));
assert(plain.stats.marksMatched>=3);
assert.equal(firstClear.curseIceCreated,undefined);
assert.equal(plain.stats.markPointsLost,0);
console.log('Ordinary Mark matches are safe.');

const final=createPuzzle(clean);
for (const [rank, kind, jet] of [[11,'water','row'],[12,'mark'],[13,'water']]) {
  const {row,col}=mountCell(rank);
  final.board[row][col]={id:final.board[row][col].id,kind,...(jet?{jet}:{})};
}
const won=playTurn(final,...coords('1111'));
assert.equal(won.state.moves,0);
assert.equal(won.state.status,'won');
assert.equal(won.state.curseIce[0][1],true);
assert.equal(won.stats.markPointsLost,0);
console.log('Final-move victory allows nonobjective cursed ice.');

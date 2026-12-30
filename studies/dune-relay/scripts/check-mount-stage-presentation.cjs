const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename,'utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  }).outputText,filename);
const {createGroupedRelayTerrain,groupedRelayCableLayout} = require('../src/game/experiments/groupedRelayTerrain.ts');
const {directMarkWarnings,markLossSummary,mountStageHeading,mountStageInstruction} = require('../src/game/mountStagePresentation.ts');
const {mountRelayEnabled} = require('../src/game/mountStages.ts');
const {energized} = require('../src/game/experiments/relayTerrain.ts');
const cell = (row,col) => ({row,col});
const center = ({row,col}) => ({x:col*50+25,y:row*50+25});
function fixture(initial, enabled) {
  const layers=[],phases=[];
  const [cables]=groupedRelayCableLayout([initial],center);
  const terrain=createGroupedRelayTerrain({add:{graphics(){
    const layer={alpha:1,operations:[],clear(){this.operations=[];return this;},
      setAlpha(alpha){this.alpha=alpha;return this;},destroy(){this.destroyed=true;}};
    for(const method of ['setDepth','lineStyle','lineBetween','fillStyle','fillCircle','strokeCircle','fillRoundedRect','strokeRoundedRect','fillRect']) layer[method]=function(...args){this.operations.push([method,...args]);return this;};
    layers.push(layer);return layer;
  }}},{add(){}},initial,center,phase=>phases.push(phase),cables,enabled);
  return {terrain,layers,phases};
}
const relay={mode:'xor',gate:cell(7,7),switch:cell(3,5),inputs:[cell(3,5),cell(5,3)],
  lit:[false,false],open:false,reversible:true,requestedOpen:false};
const failTween=()=>assert.fail('Reduced motion must not tween');
const alive=()=>true;
(async()=>{
  const view=fixture(relay,false);
  assert.equal(view.phases.at(-1),'dormant');
  assert(view.layers.every(layer=>layer.alpha<.5));
  view.terrain.setEnabled(true);
  assert.equal(view.phases.at(-1),'closed');
  assert(view.layers.every(layer=>layer.alpha===1));
  await view.terrain.update({...relay,lit:[true,false],open:true,requestedOpen:true},[0],true,failTween,alive);
  assert.equal(view.phases.at(-1),'open');
  assert(view.layers[0].operations.some(([method,,color])=>method==='lineStyle'&&color===energized));
  await view.terrain.update({...relay,lit:[true,true],open:true,requestedOpen:false,pendingClose:true},[1],true,failTween,alive);
  assert.equal(view.phases.at(-1),'pending');
  await view.terrain.update({...relay,lit:[true,true],open:false},[],true,failTween,alive);
  assert.equal(view.phases.at(-1),'closed');
  const permanent={...relay,reversible:false};
  const released={...permanent,lit:[true,false],open:true};
  const recovered=fixture(released,true);
  assert.equal(recovered.phases.at(-1),'retired');
  assert(recovered.layers.every(layer=>!layer.operations.some(([method])=>method==='lineBetween')));
  const reduced=fixture(permanent,true);
  await reduced.terrain.update(released,[0],true,failTween,alive);
  assert.deepEqual(reduced.phases,['closed','retired']);
  assert(reduced.layers.every(layer=>layer.operations.length===0));
  const animated=fixture(permanent,true);
  let calls=0;
  const tween=async (target,config)=>{
    calls++;
    assert.equal(config.duration,300);
    assert.equal(animated.phases.at(-1),'dissolving');
    target.progress=.5;
    config.onUpdate();
    assert(animated.layers.slice(0,2).every(layer=>layer.alpha===.5));
    assert(animated.layers[2].operations.some(([method])=>method==='fillCircle'));
  };
  await animated.terrain.update(released,[0],false,tween,alive);
  await animated.terrain.update(released,[0],false,tween,alive);
  assert.equal(calls,1);
  assert.deepEqual(animated.phases,['closed','dissolving','retired']);
  assert(animated.layers.slice(0,2).every(layer=>layer.operations.length===0));
  assert(animated.layers[2].destroyed);
  const bank={kind:'lockdown',bankOrder:[0,2,1],activeBank:0};
  assert.deepEqual([0,1,2].map(i=>mountRelayEnabled(bank,i)),[true,false,false]);
  assert.equal(mountStageHeading(bank),'BANK 1 OF 3');
  assert.match(mountStageInstruction(bank),/Dim switches/);
  const next={...bank,activeBank:1};
  assert.deepEqual([0,1,2].map(i=>mountRelayEnabled(next,i)),[true,false,true]);
  const complete={...bank,activeBank:3};
  assert.equal(mountStageHeading(complete),'BANKS CLEARED');
  assert.deepEqual([0,1,2].map(i=>mountRelayEnabled(complete,i)),[true,true,true]);
  const heart={kind:'heart',phase:'shell',shutterIndexes:[0,1],chamber:[cell(4,4)],shell:[cell(3,4)]};
  assert.equal(mountStageHeading(heart),'HEART · ICE SHELL');
  assert.match(mountStageInstruction(heart),/ice shell/);
  assert.equal(mountStageHeading({...heart,phase:'circuits'},[{...relay,open:true},relay]),'HEART · 1 / 2 OPEN');
  assert.match(mountStageInstruction({...heart,phase:'circuits'}),/shutter/);
  assert.equal(mountStageHeading({...heart,phase:'restore'}),'HEART · RESTORE');
  assert.match(mountStageInstruction({...heart,phase:'restore'}),/Spread water/);
  const marks = [[{kind:'gear'},{kind:'mark'}],[{kind:'mark'},{kind:'mark'}]];
  const selectedJet = {kind:'clear',cells:[cell(0,1),cell(1,0)],jets:[
    {cell:cell(0,0),direction:'row'},{cell:cell(1,1),direction:'row'},
  ]};
  const cascade = {kind:'clear',cells:[cell(1,1)],jets:[{cell:cell(0,0),direction:'column'}],markPointsLost:1,markLosses:{leaf:1}};
  assert.deepEqual(directMarkWarnings(marks,cell(0,0),[selectedJet,cascade]),[cell(0,1)]);
  assert.deepEqual(directMarkWarnings(marks,cell(0,0),[{kind:'swap'}]),[]);
  assert.equal(markLossSummary([selectedJet]),undefined);
  assert.equal(markLossSummary([selectedJet,cascade]),'Mark of Moloch: −1 reed');
  assert.equal(markLossSummary([{...selectedJet,markPointsLost:1,markLosses:{key:1}},cascade]),'Mark of Moloch: −1 reed, −1 key');
  assert.equal(markLossSummary([cascade,cascade]),'Mark of Moloch: −2 reeds');
  console.log('Mount stage presentation checks passed: dormant, live, latched, reversible held/closed, stage instruction and gate goals.');
})().catch(error=>{console.error(error);process.exitCode=1;});

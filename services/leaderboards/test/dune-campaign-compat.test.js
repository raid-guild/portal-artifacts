import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  accessTierForLevel, applyCheckpoint, content, deriveCampaign, emptyCampaign, guestImport, levels,
  moveCapForVersion, normalizeProfile, OBSERVATORY_LEVEL_COUNT, RAIDA_LEVEL_COUNT,
  GATES_OF_MOLOCH_LEVEL_COUNT, MOUNT_MOLOCH_LEVEL_COUNT, requireCurrentLevel, SKY_POINT_LEVEL_COUNT, validPrefix, WATERFALL_LEVEL_COUNT,
} from '../src/dune-rules.js';

const prefix = count => content.levels.slice(0,count).map(level=>level.id);
const party = {
  ...emptyCampaign(), region:'raida', oasisTransition:'ready', gatehouseReady:true, farmlandReady:true,
  townReady:true, castleReady:true, riverReady:true, collectionReady:true, balloonReady:true, raidaReady:true,
  demoEnding:'done', farmlandEnding:'done', townEnding:'done', castleEnding:'done', riverEnding:'done',
  collectionEnding:'done', balloonEnding:'done', raidaEnding:'done', activeCompanion:'wayfinder',
};
const profileAt = (count,changes={}) => ({revision:1,campaign:deriveCampaign(prefix(count),800,{...party,...changes})});
const step = (profile,changes) => applyCheckpoint(profile,{...profile.campaign,...changes});
const trip = (from,to,stage) => ({from,to,stage});

test('the ordered manifests and the historical cohorts remain disjoint from new content',()=>{
  assert.deepEqual([RAIDA_LEVEL_COUNT,SKY_POINT_LEVEL_COUNT,OBSERVATORY_LEVEL_COUNT],[100,110,120]);
  assert.deepEqual(content.levels.slice(100,120).map(({id,moves,chapter})=>[id,moves,chapter]),[
    ['wingedSignal',24,'skyPoint'],['twinDispatches',24,'skyPoint'],['brassArray',25,'skyPoint'],
    ['freightTerrace',24,'skyPoint'],['twinBeacons',21,'skyPoint'],['sunCourt',22,'skyPoint'],
    ['brassLocks',21,'skyPoint'],['prismGallery',22,'skyPoint'],['evidenceLift',24,'skyPoint'],
    ['restoreTheRelay',24,'skyPoint'],['silentHoist',10,'observatory'],['twinReceivers',14,'observatory'],
    ['upperGantry',18,'observatory'],['saltWorks',20,'observatory'],['seedVault',22,'observatory'],
    ['mirrorPool',17,'observatory'],['eastGallery',22,'observatory'],['meridian',25,'observatory'],
    ['nightWatch',24,'observatory'],['openTheFallsRoute',27,'observatory'],
  ]);
  const previousCaps = { twinBeacons:23, brassLocks:23, prismGallery:24, restoreTheRelay:26 };
  const permanentGateCaps = { doubleWatch:21, oldOrders:24 };
  for (const level of levels.values()) {
    const paired = permanentGateCaps[level.id] ?? level.moves;
    const previous = previousCaps[level.id] ?? paired;
    assert.equal(moveCapForVersion(level,content.contentVersion),level.moves);
    assert.equal(moveCapForVersion(level,'chapter-14-1'),level.index<140?previous:null);
    assert.equal(moveCapForVersion(level,'chapter-14-2'),level.index<140?paired:null);
    assert.equal(moveCapForVersion(level,'chapter-14-3'),level.index<140?paired:null);
    assert.equal(moveCapForVersion(level,'chapter-14-4'),level.index<140?level.moves:null);
    assert.equal(moveCapForVersion(level,'chapter-14-5'),null);
    assert.equal(moveCapForVersion(level,'chapter-12-1'),level.index<120?previous:null);
    if (level.index >= 100) {
      assert.equal(moveCapForVersion(level,'chapter-10-1'),null);
      assert.equal(moveCapForVersion(level,'chapter-10-2'),null);
      assert.equal(accessTierForLevel(level),'campaign-pass');
    } else {
      assert.equal(moveCapForVersion(level,'chapter-10-1'),level.id==='resolveTheEcho'?29:level.moves);
      assert.equal(moveCapForVersion(level,'chapter-10-2'),level.moves);
    }
  }
  assert.throws(()=>validPrefix([...prefix(100),'twinDispatches']),{status:400});
});

test('v5 migration preserves explicit Raida checkpoints and account state',()=>{
  const inventory={tileBomb:2,freeSwap:3,jet:4,flywheel:5,prism:6};
  const rewardClaims={fieldToolkitV1:'2026-11-01T00:00:00.000Z'};
  const dailyVisit={day:'2026-12-08',cycleDay:2,version:2,payload:{coins:100,item:null,quantity:0}};
  for (const ending of ['film','thanks','done']) {
    const legacy={...party,raidaEnding:ending,completed:prefix(100),coins:475};
    for (const key of ['skyPointReady','observatoryReady','skyPointEnding','observatoryEnding']) delete legacy[key];
    const saved=normalizeProfile({revision:14,campaignGeneration:3,campaign:legacy,inventory,rewardClaims,dailyVisit,imported:true});
    assert.deepEqual({...saved,campaign:undefined},{revision:14,campaignGeneration:3,campaign:undefined,inventory,rewardClaims,dailyVisit,imported:true});
    assert.equal(saved.campaign.raidaEnding,ending);
    assert.equal(saved.campaign.region,'raida');
    assert.equal(saved.campaign.coins,475);
    assert.equal(saved.campaign.transition,null);
    assert.equal(saved.campaign.skyPointReady,false);
    assert.equal(saved.campaign.observatoryReady,false);
    assert.equal(saved.campaign.skyPointEnding,'locked');
    assert.equal(saved.campaign.observatoryEnding,'locked');
  }
  const pending=profileAt(110,{region:'skyPoint',skyPointReady:true,skyPointEnding:'done',observatoryReady:false,transition:trip('skyPoint','observatory','atlas')}).campaign;
  assert.deepEqual(normalizeProfile({campaign:pending}).campaign,pending);
  const prior=profileAt(90,{region:'balloon',balloonEnding:'done',raidaReady:false,transition:trip('balloon','raida','arrival')}).campaign;
  assert.deepEqual(normalizeProfile({campaign:prior}).campaign,prior);
});

test('each sky journey preserves the arrival checkpoint and allows readiness only after it',()=>{
  for (const [count,from,to,ready,ending,opening] of [
    [100,'raida','skyPoint','skyPointReady','raidaEnding','wingedSignal'],
    [110,'skyPoint','observatory','observatoryReady','skyPointEnding','silentHoist'],
  ]) {
    let profile=profileAt(count,{region:from,skyPointReady:count===110,[ending]:'thanks'});
    const level=levels.get(opening);
    assert.throws(()=>requireCurrentLevel(profile.campaign,level),{status:409});
    assert.throws(()=>step(profile,{[ready]:true,region:to}),{status:400});
    assert.throws(()=>step(profile,{transition:trip(from,to,'atlas'),[ending]:'done'}),{status:400});
    assert.throws(()=>step(profile,{transition:trip(from,to,'handoff')}),{status:400});
    profile=step(profile,{transition:trip(from,to,'handoff'),[ending]:'done'});
    assert.throws(()=>step(profile,{transition:trip(from,to,'arrival'),region:to}),{status:400});
    profile=step(profile,{transition:trip(from,to,'atlas')});
    profile=step(profile,{transition:trip(from,to,'arrival'),region:to});
    assert.deepEqual(normalizeProfile(profile).campaign.transition,trip(from,to,'arrival'));
    assert.equal(profile.campaign[ready],false);
    const olderClient={...profile.campaign,transition:null,region:from};
    delete olderClient[ready];delete olderClient[to==='skyPoint'?'skyPointEnding':'observatoryEnding'];
    assert.deepEqual(applyCheckpoint(profile,olderClient).campaign,profile.campaign);
    assert.throws(()=>step(profile,{[ready]:true,transition:trip(from,to,'arrival')}),{status:400});
    assert.throws(()=>step(profile,{transition:null}),{status:400});
    profile=step(profile,{transition:null,[ready]:true,region:to});
    assert.doesNotThrow(()=>requireCurrentLevel(profile.campaign,level));
    assert.equal(profile.campaign.activeCompanion,'wayfinder');
    assert.throws(()=>step(profile,{[ready]:false}),{status:400});
    assert.throws(()=>step(profile,{activeCompanion:'restorer'}),{status:400});
    assert.throws(()=>step(profile,{transition:trip(from,to,'arrival')}),{status:400});
  }
});

test('new finales advance once, preserve old fields, and reject forged guest progress',()=>{
  for (const [count,region,ending] of [[110,'skyPoint','skyPointEnding'],[120,'observatory','observatoryEnding']]) {
    let profile=profileAt(count,{region,skyPointReady:true,observatoryReady:count===120,skyPointEnding:count===120?'done':'locked'});
    assert.equal(profile.campaign[ending],'film');
    assert.throws(()=>step(profile,{[ending]:'done'}),{status:400});
    profile=step(profile,{[ending]:'thanks'});
    assert.equal(normalizeProfile(profile).campaign[ending],'thanks');
    assert.throws(()=>step(profile,{[ending]:'film'}),{status:400});
    profile=step(profile,{[ending]:'done'});
    assert.throws(()=>step(profile,{[ending]:'thanks'}),{status:400});
    assert.equal(profile.campaign[ending],'done');
  }
  const guest={...emptyCampaign(),completed:prefix(30),coins:0};
  for (const changes of [{skyPointReady:true},{observatoryReady:true},{region:'skyPoint'},{region:'observatory'},
    {skyPointEnding:'done'},{observatoryEnding:'film'},{transition:trip('raida','skyPoint','arrival')},
    {transition:trip('skyPoint','observatory','handoff')},{companions:['raida']},{companions:['restorer']}]) {
    assert.throws(()=>guestImport({...guest,...changes}),{status:400});
  }
  assert.throws(()=>step(profileAt(100),{skyPointEnding:'film'}),{status:400});
  assert.throws(()=>step(profileAt(110,{skyPointReady:true}),{transition:trip('skyPoint','raida','handoff')}),{status:400});
  const raida=profileAt(100,{raidaEnding:'film'});
  assert.throws(()=>step(raida,{raidaEnding:'done'}),{status:400});
  const older={...raida.campaign,raidaEnding:'done'};
  delete older.skyPointReady;delete older.skyPointEnding;
  assert.equal(applyCheckpoint(raida,older).campaign.raidaEnding,'done');
});

test('Chapters 13 and 14 append only the ordered approved level budgets',()=>{
  assert.deepEqual([OBSERVATORY_LEVEL_COUNT,WATERFALL_LEVEL_COUNT,GATES_OF_MOLOCH_LEVEL_COUNT],[120,130,140]);
  assert.deepEqual(content.levels.slice(120,140).map(({id,moves,chapter})=>[id,moves,chapter]),[
    ['stillLip',22,'waterfall'],['splitChute',23,'waterfall'],['whiteCrust',21,'waterfall'],
    ['siltBaskets',24,'waterfall'],['crossedSluices',22,'waterfall'],['rainbowPool',20,'waterfall'],
    ['saltCurtain',23,'waterfall'],['counterweightRun',23,'waterfall'],['lowerRace',24,'waterfall'],
    ['restoreTheCascade',24,'waterfall'],['twinBolts',12,'gatesOfMoloch'],['basaltSteps',16,'gatesOfMoloch'],
    ['eitherWatch',14,'gatesOfMoloch'],['splitGuard',19,'gatesOfMoloch'],['thirdBolt',21,'gatesOfMoloch'],
    ['balanceLock',16,'gatesOfMoloch'],['doubleWatch',21,'gatesOfMoloch'],['watchCurrent',22,'gatesOfMoloch'],
    ['oldOrders',24,'gatesOfMoloch'],['openTheLavaRoute',27,'gatesOfMoloch'],
  ]);
  assert.throws(()=>validPrefix([...prefix(120),'splitChute']),{status:400});
  assert.throws(()=>validPrefix([...prefix(130),'basaltSteps']),{status:400});
});

test('v5 Gates of Moloch endings survive the expansion and grant no automatic Mount Moloch access',()=>{
  assert.equal(MOUNT_MOLOCH_LEVEL_COUNT,150);
  for (const ending of ['film','thanks','done']) {
    const campaign={...profileAt(140,{region:'gatesOfMoloch',gatesOfMolochReady:true,gatesOfMolochEnding:ending}).campaign};
    delete campaign.mountMolochReady;
    delete campaign.mountMolochEnding;
    const legacy={revision:14,campaignGeneration:3,campaign,inventory:{jet:2}};
    const restored=normalizeProfile(legacy);
    assert.deepEqual(restored.campaign,{...campaign,mountMolochReady:false,mountMolochEnding:'locked'});
    assert.equal(restored.campaignGeneration,3);
    assert.equal(restored.inventory.jet,2);
    assert.throws(()=>requireCurrentLevel(restored.campaign,levels.get('frozenDescent')),{status:409});
    const handoff={transition:trip('gatesOfMoloch','mountMoloch','handoff')};
    if (ending==='film') assert.throws(()=>step(restored,handoff),{status:400});
    else assert.equal(step(restored,{...handoff,gatesOfMolochEnding:'done'}).campaign.gatesOfMolochEnding,'done');
  }
  const terminal=profileAt(150,{region:'mountMoloch',mountMolochReady:true,mountMolochEnding:'done'});
  assert.throws(()=>step(terminal,{transition:trip('mountMoloch','gatesOfMoloch','handoff')}),{status:400});
});

test('legacy Observatory endings resume exactly, and the new journeys and finales require every checkpoint',()=>{
  const flags=['waterfallReady','gatesOfMolochReady','waterfallEnding','gatesOfMolochEnding'];
  for (const ending of ['film','thanks','done']) {
    const legacy={...profileAt(120,{region:'observatory',skyPointReady:true,observatoryReady:true,observatoryEnding:ending}).campaign};
    for (const key of flags) delete legacy[key];
    const profile=normalizeProfile({revision:8,campaignGeneration:3,campaign:legacy,inventory:{jet:2},rewardClaims:{fieldToolkitV1:'2026-12-01T00:00:00Z'}});
    assert.equal(profile.campaign.observatoryEnding,ending);
    assert.equal(profile.campaign.waterfallReady,false);
    assert.equal(profile.campaign.region,'observatory');
    assert.equal(profile.campaign.coins,800);
    assert.equal(profile.inventory.jet,2);
    assert.equal(profile.campaignGeneration,3);
    assert.equal(profile.campaign.transition,null);
    assert.throws(()=>requireCurrentLevel(profile.campaign,levels.get('stillLip')),{status:409});
    if (ending==='done') assert.equal(step(profile,{transition:trip('observatory','waterfall','handoff')}).campaign.observatoryEnding,'done');
  }

  for (const [count,from,to,opening] of [[120,'observatory','waterfall','stillLip'],[130,'waterfall','gatesOfMoloch','twinBolts'],[140,'gatesOfMoloch','mountMoloch','frozenDescent']]) {
    const ready=to+'Ready', ending=to+'Ending';
    let profile=profileAt(count,{region:from,skyPointReady:true,observatoryReady:true,waterfallReady:count>=130,gatesOfMolochReady:count===140,[from+'Ending']:'done'});
    assert.throws(()=>step(profile,{region:to,[ready]:true}),{status:400});
    assert.throws(()=>step(profile,{transition:trip(from,to,'atlas')}),{status:400});
    profile=step(profile,{transition:trip(from,to,'handoff')});
    assert.throws(()=>step(profile,{transition:trip(from,to,'arrival'),region:to}),{status:400});
    profile=step(profile,{transition:trip(from,to,'atlas')});
    profile=step(profile,{transition:trip(from,to,'arrival'),region:to});
    const older={...profile.campaign,transition:null,region:from};
    delete older[ready];delete older[ending];
    assert.deepEqual(applyCheckpoint(profile,older).campaign,profile.campaign);
    assert.deepEqual(normalizeProfile(profile).campaign.transition,trip(from,to,'arrival'));
    assert.throws(()=>requireCurrentLevel(profile.campaign,levels.get(opening)),{status:409});
    profile=step(profile,{transition:null,region:to,[ready]:true});
    assert.throws(()=>step(profile,{[ready]:false}),{status:400});
    assert.doesNotThrow(()=>requireCurrentLevel(profile.campaign,levels.get(opening)));
    profile={...profile,campaign:deriveCampaign(prefix(count+10),profile.campaign.coins,profile.campaign)};
    assert.equal(profile.campaign[ending],'film');
    assert.throws(()=>step(profile,{[ending]:'done'}),{status:400});
    profile=step(profile,{[ending]:'thanks'});
    assert.equal(step(profile,{[ending]:'thanks'}).campaign[ending],'thanks');
    profile=step(profile,{[ending]:'done'});
    assert.throws(()=>step(profile,{[ending]:'thanks'}),{status:400});
    for (const change of [{region:to},{[ready]:true},{[ending]:'done'},{transition:trip(from,to,'arrival')}]) {
      assert.throws(()=>guestImport({...emptyCampaign(),...change}),{status:400});
    }
  }
});

test('Chapter 15-1 remains recoverable with all original authored move caps',()=>{
  const original=[36,28,32,30,32,34,38,34,36,42];
  for (const level of levels.values()) {
    const expected=level.index<140?level.moves:original[level.index-140];
    assert.equal(moveCapForVersion(level,'chapter-15-1'),expected,level.id);
  }
});

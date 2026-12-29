import { test } from 'node:test';
import assert from 'node:assert/strict';
import { content, levels, emptyCampaign, normalizeProfile, deriveCampaign, applyCheckpoint, requireCurrentLevel, moveCapForVersion, accessTierForLevel, COLLECTION_LEVEL_COUNT, BALLOON_LEVEL_COUNT, RAIDA_LEVEL_COUNT, guestImport } from '../src/dune-rules.js';
import { chapterRewards, rewardForClaim } from '../src/dune-rewards.js';

const prefix = count => content.levels.slice(0,count).map(level=>level.id);
const base = { ...emptyCampaign(), oasisTransition:'ready', gatehouseReady:true, farmlandReady:true, townReady:true, castleReady:true, riverReady:true, collectionReady:true, demoEnding:'done', farmlandEnding:'done', townEnding:'done', castleEnding:'done', riverEnding:'done', activeCompanion:'artificer' };
const step = (profile,changes) => applyCheckpoint(profile,{...profile.campaign,...changes});

test('chapters 9 and 10 have stable 100-level catalog and historical caps',()=>{
  assert.equal(content.contentVersion,'chapter-14-2');
  assert.equal(content.levels.length,140);
  assert.equal(new Set(content.levels.map(level=>level.id)).size,140);
  assert.deepEqual([COLLECTION_LEVEL_COUNT,BALLOON_LEVEL_COUNT,RAIDA_LEVEL_COUNT],[80,90,100]);
  assert.deepEqual(content.levels.slice(80,90).map(({id,moves,chapter})=>[id,moves,chapter]),[
    ['signalDrift',26,'balloon'],['mooringLines',26,'balloon'],['towerSignals',25,'balloon'],['landingChecks',26,'balloon'],['crossedOrders',27,'balloon'],['saltedRelays',27,'balloon'],['pairedTowers',27,'balloon'],['signalGarden',26,'balloon'],['clearTheAir',28,'balloon'],['openTheCloudRoute',28,'balloon'],
  ]);
  assert.deepEqual(content.levels.slice(90,100).map(({id,moves,chapter})=>[id,moves,chapter]),[
    ['sharedSignal',28,'raida'],['cloudCourtyard',28,'raida'],['echoGalleries',28,'raida'],['signalWindows',29,'raida'],['cloudDeliveries',28,'raida'],['pairedInstructions',29,'raida'],['highCourtyard',29,'raida'],['sharedManifest',30,'raida'],['resolveTheEcho',32,'raida'],['openTheSkyway',30,'raida'],
  ]);
  for(const level of content.levels.slice(0,80))assert.equal(moveCapForVersion(level,'chapter-8-2'),level.moves,level.id);
  for(const level of content.levels.slice(80)){
    assert.equal(moveCapForVersion(level,'chapter-8-2'),null);
    assert.equal(accessTierForLevel(levels.get(level.id)),'campaign-pass');
  }
  for (const level of content.levels.slice(0,100)) {
    assert.equal(moveCapForVersion(level,'chapter-10-1'),level.id==='resolveTheEcho'?29:level.moves);
    assert.equal(moveCapForVersion(level,'chapter-10-2'),level.moves);
  }
  for (const version of ['unknown','__proto__',undefined]) {
    assert.equal(moveCapForVersion(levels.get('resolveTheEcho'),version),null);
  }
});

test('old completed Chapter 8 account opens Chapter 9 without replay or lost state',()=>{
  const old={...base,completed:prefix(80),coins:1470,region:'collection',collectionEnding:'done'};
  delete old.balloonReady;delete old.balloonEnding;delete old.raidaReady;delete old.raidaEnding;
  const profile=normalizeProfile({revision:17,campaignGeneration:3,campaign:old,inventory:{tileBomb:2,freeSwap:3,jet:4,flywheel:5,prism:6},rewardClaims:{fieldToolkitV1:'2026-11-01T00:00:00.000Z'}});
  assert.equal(profile.campaign.balloonReady,true);
  assert.equal(profile.campaign.activeCompanion,'artificer');
  assert.equal(profile.campaign.coins,1470);
  assert.equal(profile.campaignGeneration,3);
  assert.equal(profile.inventory.prism,6);
  assert.equal(profile.rewardClaims.fieldToolkitV1,'2026-11-01T00:00:00.000Z');
  assert.doesNotThrow(()=>requireCurrentLevel(profile.campaign,levels.get('signalDrift')));
});

test('explicit pending handoffs stay pending at 8.10 and 9.10, while absent flags migrate',()=>{
  const fresh80=deriveCampaign(prefix(80),250,{...base,region:'collection',collectionEnding:'done',balloonReady:false});
  assert.equal(fresh80.balloonReady,false);
  assert.throws(()=>requireCurrentLevel(fresh80,levels.get('signalDrift')),{status:409});
  const legacy80={...fresh80};delete legacy80.balloonReady;
  assert.equal(deriveCampaign(prefix(80),250,legacy80).balloonReady,true);
  const fresh90=deriveCampaign(prefix(90),250,{...base,region:'balloon',balloonReady:true,balloonEnding:'done',raidaReady:false});
  assert.equal(fresh90.raidaReady,false);
  assert.throws(()=>requireCurrentLevel(fresh90,levels.get('sharedSignal')),{status:409});
  const legacy90={...fresh90};delete legacy90.raidaReady;
  assert.equal(deriveCampaign(prefix(90),250,legacy90).raidaReady,true);
});

test('new arrivals require sequential checkpoints and preserve active companion',()=>{
  let profile={revision:1,campaign:deriveCampaign(prefix(80),900,{...base,region:'collection',collectionEnding:'done',balloonReady:false})};
  assert.throws(()=>requireCurrentLevel(profile.campaign,levels.get('signalDrift')),{status:409});
  assert.throws(()=>step(profile,{balloonReady:true}),{status:400});
  profile=step(profile,{transition:{from:'collection',to:'balloon',stage:'handoff'}});
  assert.throws(()=>step(profile,{transition:{from:'collection',to:'balloon',stage:'arrival'}}),{status:400});
  profile=step(profile,{transition:{from:'collection',to:'balloon',stage:'atlas'}});
  profile=step(profile,{transition:{from:'collection',to:'balloon',stage:'arrival'},region:'balloon'});
  profile=step(profile,{transition:null,balloonReady:true,region:'balloon'});
  assert.equal(profile.campaign.activeCompanion,'artificer');
  assert.doesNotThrow(()=>requireCurrentLevel(profile.campaign,levels.get('signalDrift')));
  profile={...profile,campaign:deriveCampaign(prefix(90),900,{...profile.campaign,balloonEnding:'done',raidaReady:false})};
  assert.throws(()=>requireCurrentLevel(profile.campaign,levels.get('sharedSignal')),{status:409});
  profile=step(profile,{transition:{from:'balloon',to:'raida',stage:'handoff'}});
  profile=step(profile,{transition:{from:'balloon',to:'raida',stage:'atlas'}});
  profile=step(profile,{transition:{from:'balloon',to:'raida',stage:'arrival'},region:'raida'});
  profile=step(profile,{transition:null,raidaReady:true,region:'raida'});
  assert.equal(profile.campaign.activeCompanion,'artificer');
  assert.doesNotThrow(()=>requireCurrentLevel(profile.campaign,levels.get('sharedSignal')));
});

test('new finales are monotonic and rewards require completion',()=>{
  for(const [count,key,chapter] of [[90,'balloonEnding','balloon'],[100,'raidaEnding','raida']]){
    let profile={revision:1,campaign:deriveCampaign(prefix(count),500,{...base,balloonReady:true,raidaReady:count===100,region:chapter})};
    assert.equal(profile.campaign[key],'film');
    assert.throws(()=>step(profile,{[key]:'locked'}),{status:400});
    profile=step(profile,{[key]:'thanks'});
    assert.equal(deriveCampaign(prefix(count),500,profile.campaign)[key],'thanks','reload does not replay an acknowledged film');
    profile=step(profile,{[key]:'done'});
    assert.equal(profile.campaign[key],'done');
    assert.throws(()=>step(profile,{[key]:'thanks'}),{status:400});
    const reward=chapterRewards.find(entry=>entry.chapter===chapter);
    assert.equal(rewardForClaim(reward.key,profile.campaign).finalLevel,reward.finalLevel);
    assert.throws(()=>rewardForClaim(reward.key,deriveCampaign(prefix(count-1),500,profile.campaign)),{status:409});
  }
});

test('guest import rejects new chapter access forgery',()=>{
  const guest={...emptyCampaign(),completed:prefix(30),coins:0,oasisTransition:'ready',gatehouseReady:true,demoEnding:'done'};
  for(const change of [{balloonReady:true},{raidaReady:true},{region:'balloon'},{region:'raida'},{balloonEnding:'thanks'},{raidaEnding:'done'},{transition:{from:'collection',to:'balloon',stage:'handoff'}}])assert.throws(()=>guestImport({...guest,...change}),{status:400});
});

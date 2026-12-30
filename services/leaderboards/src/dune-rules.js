import { readFileSync } from 'node:fs';
import { normalizeDailyVisit } from './dune-reward-shared.js';

export const GAME = 'dune-relay';
export const content = JSON.parse(readFileSync(new URL('./dune-content.json', import.meta.url), 'utf8'));
export const companionAbilities = JSON.parse(readFileSync(new URL('./dune-companions.json', import.meta.url), 'utf8'));
// Frozen authoring snapshots keep older client-reported finishes within the
// budget they saw. A submitted content version selects a cap; it does not
// prove when an offline attempt was played or make this casual save anti-cheat.
const legacyMoves = JSON.parse(readFileSync(new URL('./dune-legacy-moves.json', import.meta.url), 'utf8'));
export const levels = new Map(content.levels.map((level, index) => [level.id, { ...level, index }]));
export function moveCapForVersion(level, version) {
  if (version === content.contentVersion) return level.moves;
  if (typeof version !== 'string' || !Object.hasOwn(legacyMoves, version)) return null;
  return legacyMoves[version][level.id] ?? null;
}
export function maximumKnownMoveCap(level) {
  return Math.max(level.moves, ...Object.values(legacyMoves).map(snapshot => snapshot[level.id] ?? 0));
}
export const boosterPrices = Object.freeze({ jet: 300, flywheel: 300, prism: 500 });
export const toolPrices = Object.freeze({ tileBomb: 600, freeSwap: 600 });
export const inventoryKinds = Object.freeze(['tileBomb','freeSwap','jet','flywheel','prism']);
export const emptyInventory = () => ({ tileBomb:0, freeSwap:0, jet:0, flywheel:0, prism:0 });
export function normalizeInventory(value) {
  const inventory=emptyInventory();
  for (const kind of inventoryKinds) if (Number.isSafeInteger(value?.[kind]) && value[kind]>=0 && value[kind]<=1000000) inventory[kind]=value[kind];
  return inventory;
}
export function boosterFunding(selected,inventory) {
  const owned=[],purchased=[];
  for (const kind of validBoosters(selected)) (inventory[kind]>0 ? owned : purchased).push(kind);
  return {owned,purchased,coinCost:purchased.reduce((sum,kind)=>sum+boosterPrices[kind],0)};
}
export const emptyCampaign = () => ({ version: 5, completed: [], coins: 0, region: 'oasis', companions: [], oasisTransition: 'locked', transition: null, gatehouseReady: false, farmlandReady: false, townReady: false, castleReady: false, riverReady: false, collectionReady: false, balloonReady: false, raidaReady: false, skyPointReady: false, observatoryReady: false, waterfallReady: false, gatesOfMolochReady: false, mountMolochReady: false, activeCompanion: null, demoEnding: 'locked', farmlandEnding: 'locked', townEnding: 'locked', castleEnding: 'locked', riverEnding: 'locked', collectionEnding: 'locked', balloonEnding: 'locked', raidaEnding: 'locked', skyPointEnding: 'locked', observatoryEnding: 'locked', waterfallEnding:'locked', gatesOfMolochEnding:'locked', mountMolochEnding:'locked' });
export const emptyProfile = () => ({ revision: 0, campaignGeneration:0, campaign: emptyCampaign(), imported: false, inventory:emptyInventory(), rewardClaims:{},dailyVisit:null });
export const rewardFor = moves => 20 + 3 * moves;
// This boundary stays at the Gatehouse finale when later chapters add levels.
export const DEMO_LEVEL_COUNT = content.levels.findIndex(level=>level.id==='openTheCrossing') + 1;
export const FARMLAND_LEVEL_COUNT = content.levels.findIndex(level=>level.id==='openTheHarvestRoad') + 1;
export const TOWN_LEVEL_COUNT = content.levels.findIndex(level=>level.id==='openTheMarket') + 1;
export const CASTLE_LEVEL_COUNT = content.levels.findIndex(level=>level.id==='openTheUpstreamRoute') + 1;
export const RIVER_LEVEL_COUNT = content.levels.findIndex(level=>level.id==='openTheCollectionRoute') + 1;
export const COLLECTION_LEVEL_COUNT = content.levels.findIndex(level=>level.id==='openTheSkyRoute') + 1;
export const BALLOON_LEVEL_COUNT = content.levels.findIndex(level=>level.id==='openTheCloudRoute') + 1;
export const RAIDA_LEVEL_COUNT = content.levels.findIndex(level=>level.id==='openTheSkyway') + 1;
export const SKY_POINT_LEVEL_COUNT = content.levels.findIndex(level=>level.id==='restoreTheRelay') + 1;
export const OBSERVATORY_LEVEL_COUNT = content.levels.findIndex(level=>level.id==='openTheFallsRoute') + 1;
export const WATERFALL_LEVEL_COUNT = content.levels.findIndex(level=>level.id==='restoreTheCascade') + 1;
export const GATES_OF_MOLOCH_LEVEL_COUNT = content.levels.findIndex(level=>level.id==='openTheLavaRoute') + 1;
export const MOUNT_MOLOCH_LEVEL_COUNT = content.levels.findIndex(level=>level.id==='molochsHeart') + 1;
export const PASS_LEVEL_START = FARMLAND_LEVEL_COUNT;
const skyJourneys = [
  { from:'raida', to:'skyPoint', ready:'skyPointReady', ending:'raidaEnding', destinationEnding:'skyPointEnding', label:'Sky Point Castle' },
  { from:'skyPoint', to:'observatory', ready:'observatoryReady', ending:'skyPointEnding', destinationEnding:'observatoryEnding', label:'Mountain Observatory' },
  { from:'observatory', to:'waterfall', ready:'waterfallReady', ending:'observatoryEnding', destinationEnding:'waterfallEnding', label:'Waterfall' },
  { from:'waterfall', to:'gatesOfMoloch', ready:'gatesOfMolochReady', ending:'waterfallEnding', destinationEnding:'gatesOfMolochEnding', label:'Gates of Moloch' },
  { from:'gatesOfMoloch', to:'mountMoloch', ready:'mountMolochReady', ending:'gatesOfMolochEnding', destinationEnding:'mountMolochEnding', label:'Mount Moloch' },
];
const skyTravelOrder = ['handoff','atlas','arrival'];
const skyEndingOrder = ['locked','film','thanks','done'];
const skyEnding = (done,stage) => !done ? 'locked' : stage==='thanks' || stage==='done' ? stage : 'film';
// Authoring metadata, not a browser-supplied unlock flag, decides the access tier.
export function accessTierForLevel(level) {
  if (!level || !Number.isInteger(level.index) || level.index < 0) throw fail(400,'Unknown level.');
  if (level.index < DEMO_LEVEL_COUNT) return 'demo';
  if (level.index < PASS_LEVEL_START) return 'farmland';
  return 'campaign-pass';
}
export function accessTierForCampaign(campaign) {
  if (skyJourneys.some(({ready,destinationEnding})=>campaign?.[ready] || campaign?.[destinationEnding] && campaign[destinationEnding] !== 'locked')) return 'campaign-pass';
  if (Array.isArray(campaign?.completed) && campaign.completed.length > PASS_LEVEL_START || campaign?.balloonReady || campaign?.raidaReady || campaign?.balloonEnding && campaign.balloonEnding !== 'locked' || campaign?.raidaEnding && campaign.raidaEnding !== 'locked') return 'campaign-pass';
  if (campaign?.region === 'town' || campaign?.region === 'castle' || campaign?.transition?.to === 'town' || campaign?.transition?.to === 'castle' || campaign?.townReady || campaign?.castleReady || campaign?.townEnding && campaign.townEnding !== 'locked' || campaign?.castleEnding && campaign.castleEnding !== 'locked') return 'campaign-pass';
  if (campaign?.region && !['oasis','caravan','gatehouse','farmland'].includes(campaign.region) || campaign?.transition?.to && !['caravan','gatehouse','farmland'].includes(campaign.transition.to)) return 'campaign-pass';
  if (campaign?.region === 'farmland' || campaign?.transition?.to === 'farmland' || campaign?.farmlandReady) return 'farmland';
  return 'demo';
}
export const farmlandEligible = campaign => DEMO_LEVEL_COUNT > 0 && Array.isArray(campaign?.completed) && campaign.completed.length >= DEMO_LEVEL_COUNT && campaign.completed.slice(0,DEMO_LEVEL_COUNT).every((id,index)=>id===content.levels[index].id);
export function fail(status, message) { return Object.assign(new Error(message), { status }); }
export function validUuid(value) { return typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value); }
export function validBoosters(value) {
  if (!Array.isArray(value) || value.length > 3 || value.some(item => !Object.hasOwn(boosterPrices, item)) || new Set(value).size !== value.length) throw fail(400, 'Invalid starting boosters.');
  return [...value].sort();
}
export function validLevel(value) {
  const level = levels.get(value);
  if (!level) throw fail(400, 'Unknown level.');
  return level;
}
export function requireCurrentLevel(campaign, level) {
  if (level.index !== campaign.completed.length) throw fail(409, 'This level is not the current campaign level.');
  if (level.index === 10 && campaign.oasisTransition !== 'ready') throw fail(409, 'Finish the Oasis transition before entering Caravan.');
  if (level.index === 20 && !campaign.gatehouseReady) throw fail(409, 'Finish the Caravan transition before entering Gatehouse.');
  if (level.index >= DEMO_LEVEL_COUNT && level.index < PASS_LEVEL_START && !campaign.farmlandReady) throw fail(409, 'Finish the Farmland transition before entering Farmland.');
  if (level.index >= PASS_LEVEL_START && level.index < TOWN_LEVEL_COUNT && !campaign.townReady) throw fail(409, 'Finish the Town arrival before entering the next chapter.');
  if (level.index >= TOWN_LEVEL_COUNT && level.index < CASTLE_LEVEL_COUNT && (!campaign.castleReady || !campaign.activeCompanion)) throw fail(409, 'Arrive at Castle Island and choose an active raid member first.');
  if (level.index >= CASTLE_LEVEL_COUNT && level.index < RIVER_LEVEL_COUNT && (!campaign.riverReady || !campaign.activeCompanion)) throw fail(409, 'Arrive at the River and choose an active raid member first.');
  if (level.index >= RIVER_LEVEL_COUNT && level.index < COLLECTION_LEVEL_COUNT && (!campaign.collectionReady || !campaign.activeCompanion)) throw fail(409, 'Arrive at the Collection Station and choose an active raid member first.');
  if (level.index >= COLLECTION_LEVEL_COUNT && level.index < BALLOON_LEVEL_COUNT && (!campaign.balloonReady || !campaign.activeCompanion)) throw fail(409, 'Arrive at the Balloon Landing Zone and choose an active raid member first.');
  if (level.index >= BALLOON_LEVEL_COUNT && level.index < RAIDA_LEVEL_COUNT && (!campaign.raidaReady || !campaign.activeCompanion)) throw fail(409, 'Arrive at Queen Raida’s Domain and choose an active raid member first.');
  const journey = skyJourneys.find(({to})=>to===level.chapter);
  if (journey && (!campaign[journey.ready] || !campaign.activeCompanion)) throw fail(409, `Arrive at ${journey.label} and choose an active raid member first.`);
}
export function validPrefix(value) {
  if (!Array.isArray(value) || value.length > content.levels.length || value.some((id, index) => id !== content.levels[index].id)) throw fail(400, 'Invalid completed levels.');
  return [...value];
}
export function deriveCampaign(completed, coins, requested = {}) {
  validPrefix(completed);
  if (!Number.isSafeInteger(coins) || coins < 0 || coins > 1000000) throw fail(400, 'Invalid coin balance.');
  const count = completed.length;
  const oasisDone = count >= 10, caravanDone = count >= 20, gatehouseDone = count >= 30, farmlandDone = FARMLAND_LEVEL_COUNT > 0 && count >= FARMLAND_LEVEL_COUNT, townDone = TOWN_LEVEL_COUNT > 0 && count >= TOWN_LEVEL_COUNT, castleDone = CASTLE_LEVEL_COUNT > 0 && count >= CASTLE_LEVEL_COUNT, riverDone = RIVER_LEVEL_COUNT > 0 && count >= RIVER_LEVEL_COUNT, collectionDone = COLLECTION_LEVEL_COUNT > 0 && count >= COLLECTION_LEVEL_COUNT, balloonDone = BALLOON_LEVEL_COUNT > 0 && count >= BALLOON_LEVEL_COUNT, raidaDone = RAIDA_LEVEL_COUNT > 0 && count >= RAIDA_LEVEL_COUNT;
  const oasisStages = ['locked','film','keeper','atlas','arrival','ready'];
  const endingStages = ['locked','gate','film','thanks','done'];
  const oasisTransition = oasisDone && oasisStages.includes(requested.oasisTransition) && requested.oasisTransition !== 'locked' ? requested.oasisTransition : oasisDone ? 'film' : 'locked';
  const gatehouseReady = Boolean(caravanDone && (requested.gatehouseReady || count > 20));
  const farmlandReady = Boolean(gatehouseDone && (requested.farmlandReady || count > DEMO_LEVEL_COUNT));
  const townReady = Boolean(farmlandDone && (requested.townReady || count > PASS_LEVEL_START));
  const castleReady = Boolean(townDone && (requested.castleReady || count > TOWN_LEVEL_COUNT));
  // Before River shipped, a finished Castle save had no riverReady field.
  // Preserve that account's access without skipping the arrival on new saves.
  const riverReady = Boolean(castleDone && (requested.riverReady || count > CASTLE_LEVEL_COUNT || !Object.hasOwn(requested, 'riverReady') && requested.castleEnding === 'done'));
  const collectionReady = Boolean(riverDone && (requested.collectionReady || count > RIVER_LEVEL_COUNT));
  // Chapter 8 was once the end of the game. Let those completed accounts
  // enter Chapter 9 without replaying its finale, but retain explicit new handoffs.
  const balloonReady = Boolean(collectionDone && (Object.hasOwn(requested,'balloonReady') ? requested.balloonReady : count > COLLECTION_LEVEL_COUNT || requested.collectionEnding === 'done'));
  const raidaReady = Boolean(balloonDone && (Object.hasOwn(requested,'raidaReady') ? requested.raidaReady : count > BALLOON_LEVEL_COUNT || requested.balloonEnding === 'done'));
  const skyPointDone = count >= SKY_POINT_LEVEL_COUNT, observatoryDone = count >= OBSERVATORY_LEVEL_COUNT;
  const waterfallDone = count >= WATERFALL_LEVEL_COUNT, gatesOfMolochDone = count >= GATES_OF_MOLOCH_LEVEL_COUNT;
  // A legacy 100-win save resumes its actual Raida ending. Acknowledging that
  // ending never grants travel or reinstates the film.
  const skyPointReady = raidaDone && (Object.hasOwn(requested,'skyPointReady') ? requested.skyPointReady === true : count > RAIDA_LEVEL_COUNT);
  const observatoryReady = skyPointDone && (Object.hasOwn(requested,'observatoryReady') ? requested.observatoryReady === true : count > SKY_POINT_LEVEL_COUNT);
  const waterfallReady = observatoryDone && (Object.hasOwn(requested,'waterfallReady') ? requested.waterfallReady === true : count > OBSERVATORY_LEVEL_COUNT);
  const gatesOfMolochReady = waterfallDone && (Object.hasOwn(requested,'gatesOfMolochReady') ? requested.gatesOfMolochReady === true : count > WATERFALL_LEVEL_COUNT);
  const mountMolochReady = gatesOfMolochDone && (Object.hasOwn(requested,'mountMolochReady') ? requested.mountMolochReady === true : count > GATES_OF_MOLOCH_LEVEL_COUNT);
  const raidaEnding = skyEnding(raidaDone,requested.raidaEnding);
  const skyPointEnding = skyEnding(skyPointDone,requested.skyPointEnding);
  const observatoryEnding = skyEnding(observatoryDone,requested.observatoryEnding);
  const waterfallEnding = skyEnding(waterfallDone,requested.waterfallEnding);
  const gatesOfMolochEnding = skyEnding(gatesOfMolochDone,requested.gatesOfMolochEnding);
  const mountMolochEnding = skyEnding(MOUNT_MOLOCH_LEVEL_COUNT > 0 && count >= MOUNT_MOLOCH_LEVEL_COUNT,requested.mountMolochEnding);
  const journeyReadiness = { skyPointReady, observatoryReady, waterfallReady, gatesOfMolochReady, mountMolochReady };
  const journeyEndings = { raidaEnding, skyPointEnding, observatoryEnding, waterfallEnding, gatesOfMolochEnding, mountMolochEnding };
  let transition = null;
  if (oasisDone && oasisTransition !== 'ready') {
    transition = { from: 'oasis', to: 'caravan', stage: oasisTransition === 'keeper' ? 'handoff' : oasisTransition === 'atlas' ? 'atlas' : oasisTransition === 'arrival' ? 'arrival' : 'film' };
  } else if (caravanDone && !gatehouseReady) {
    const stage = ['film','handoff','atlas','arrival'].includes(requested.transition?.stage) ? requested.transition.stage : 'film';
    transition = { from: 'caravan', to: 'gatehouse', stage };
  } else if (gatehouseDone && !farmlandReady && requested.transition?.from === 'gatehouse' && requested.transition?.to === 'farmland') {
    const stage = ['handoff','atlas','arrival'].includes(requested.transition.stage) ? requested.transition.stage : 'handoff';
    transition = { from: 'gatehouse', to: 'farmland', stage };
  } else if (farmlandDone && !townReady && requested.transition?.from === 'farmland' && requested.transition?.to === 'town' && requested.farmlandEnding === 'done') {
    const stage = ['handoff','atlas','arrival'].includes(requested.transition.stage) ? requested.transition.stage : 'handoff';
    transition = { from: 'farmland', to: 'town', stage };
  } else if (townDone && !castleReady && requested.transition?.from === 'town' && requested.transition?.to === 'castle' && requested.townEnding === 'done') {
    const stage = ['handoff','atlas','arrival'].includes(requested.transition.stage) ? requested.transition.stage : 'handoff';
    transition = { from: 'town', to: 'castle', stage };
  } else if (castleDone && !riverReady && requested.transition?.from === 'castle' && requested.transition?.to === 'river' && requested.castleEnding === 'done') {
    const stage = ['handoff','atlas','arrival'].includes(requested.transition.stage) ? requested.transition.stage : 'handoff';
    transition = { from: 'castle', to: 'river', stage };
  } else if (riverDone && !collectionReady && requested.transition?.from === 'river' && requested.transition?.to === 'collection' && requested.riverEnding === 'done') {
    const stage = ['handoff','atlas','arrival'].includes(requested.transition.stage) ? requested.transition.stage : 'handoff';
    transition = { from: 'river', to: 'collection', stage };
  } else if (collectionDone && !balloonReady && requested.transition?.from === 'collection' && requested.transition?.to === 'balloon' && requested.collectionEnding === 'done') {
    const stage = ['handoff','atlas','arrival'].includes(requested.transition.stage) ? requested.transition.stage : 'handoff';
    transition = { from: 'collection', to: 'balloon', stage };
  } else if (balloonDone && !raidaReady && requested.transition?.from === 'balloon' && requested.transition?.to === 'raida' && requested.balloonEnding === 'done') {
    const stage = ['handoff','atlas','arrival'].includes(requested.transition.stage) ? requested.transition.stage : 'handoff';
    transition = { from: 'balloon', to: 'raida', stage };
  }
  if (!transition) {
    const trip = requested.transition;
    const journey = skyJourneys.find(({from,to})=>trip?.from===from && trip.to===to);
    if (journey && skyTravelOrder.includes(trip.stage) &&
        journeyEndings[journey.ending]==='done' && !journeyReadiness[journey.ready]) {
      transition = { from:journey.from, to:journey.to, stage:trip.stage };
    }
  }
  const demoEnding = gatehouseDone && endingStages.includes(requested.demoEnding) && requested.demoEnding !== 'locked' ? requested.demoEnding : gatehouseDone ? 'gate' : 'locked';
  const farmlandStages = ['locked','film','thanks','done'];
  const farmlandEnding = farmlandDone && farmlandStages.includes(requested.farmlandEnding) && requested.farmlandEnding !== 'locked' ? requested.farmlandEnding : farmlandDone ? 'film' : 'locked';
  const townStages = ['locked','film','thanks','done'];
  const townEnding = townDone && townStages.includes(requested.townEnding) && requested.townEnding !== 'locked' ? requested.townEnding : townDone ? 'film' : 'locked';
  const castleEnding = castleDone && townStages.includes(requested.castleEnding) && requested.castleEnding !== 'locked' ? requested.castleEnding : castleDone ? 'film' : 'locked';
  const riverEnding = riverDone && townStages.includes(requested.riverEnding) && requested.riverEnding !== 'locked' ? requested.riverEnding : riverDone ? 'film' : 'locked';
  const collectionStages = ['locked','celebration','thanks','done'];
  const collectionEnding = collectionDone && collectionStages.includes(requested.collectionEnding) && requested.collectionEnding !== 'locked' ? requested.collectionEnding : collectionDone ? 'celebration' : 'locked';
  const balloonEnding = balloonDone && townStages.includes(requested.balloonEnding) && requested.balloonEnding !== 'locked' ? requested.balloonEnding : balloonDone ? 'film' : 'locked';
  const companions = [ ...(oasisStages.indexOf(oasisTransition) >= 3 ? ['keeper'] : []), ...(oasisTransition === 'ready' ? ['wayfinder'] : []), ...(gatehouseReady ? ['gatewright'] : []), ...(farmlandReady ? ['fieldkeeper'] : []), ...(townReady ? ['towncrier'] : []), ...(collectionReady ? ['artificer'] : []) ];
  const activeCompanion = castleReady && companions.includes(requested.activeCompanion) ? requested.activeCompanion : null;
  const requestedSkyRegion = skyJourneys.find(({to,ready})=>to===requested.region && journeyReadiness[ready]);
  const region = transition?.stage === 'arrival' ? transition.to
    : demoEnding !== 'locked' && demoEnding !== 'done' && transition?.to !== 'farmland' && transition?.to !== 'town' && transition?.to !== 'castle' ? 'gatehouse'
    : farmlandEnding === 'film' || farmlandEnding === 'thanks' && transition?.to !== 'town' ? 'farmland'
    : requestedSkyRegion ? requestedSkyRegion.to
    : requested.region === 'raida' && raidaReady ? 'raida'
    : requested.region === 'balloon' && balloonReady ? 'balloon'
    : requested.region === 'collection' && collectionReady ? 'collection'
    : requested.region === 'river' && riverReady ? 'river'
    : requested.region === 'castle' && castleReady ? 'castle'
    : requested.region === 'town' && townReady ? 'town'
    : requested.region === 'farmland' && farmlandReady ? 'farmland'
    : requested.region === 'gatehouse' && gatehouseReady ? 'gatehouse'
    : requested.region === 'oasis' ? 'oasis'
    : oasisTransition === 'ready' ? 'caravan' : 'oasis';
  return { version: 5, completed, coins, region,
    companions, oasisTransition, transition, gatehouseReady, farmlandReady, townReady, castleReady, riverReady, collectionReady, balloonReady, raidaReady, ...journeyReadiness, activeCompanion, demoEnding, farmlandEnding, townEnding, castleEnding, riverEnding, collectionEnding, balloonEnding, ...journeyEndings };
}
export function normalizeProfile(value) {
  if (!value || typeof value !== 'object') return emptyProfile();
  const completed = validPrefix(value.campaign?.completed ?? []);
  return { revision: Number.isSafeInteger(value.revision) && value.revision >= 0 ? value.revision : 0,
    campaignGeneration:Number.isSafeInteger(value.campaignGeneration) && value.campaignGeneration>=0 ? value.campaignGeneration : 0,
    campaign: deriveCampaign(completed, Number.isSafeInteger(value.campaign?.coins) ? value.campaign.coins : 0, value.campaign), imported: value.imported === true,
    inventory:normalizeInventory(value.inventory),rewardClaims:typeof value.rewardClaims?.fieldToolkitV1==='string' && Number.isFinite(Date.parse(value.rewardClaims.fieldToolkitV1)) ? {fieldToolkitV1:value.rewardClaims.fieldToolkitV1} : {},dailyVisit:normalizeDailyVisit(value.dailyVisit) };
}
export function guestImport(value) {
  if (!value || value.version !== 5) throw fail(400, 'Invalid guest save.');
  const completed = validPrefix(value.completed);
  if (completed.length > DEMO_LEVEL_COUNT || value.farmlandReady || value.townReady || value.castleReady || value.riverReady || value.collectionReady || value.balloonReady || value.raidaReady || value.activeCompanion || Array.isArray(value.companions) && value.companions.includes('artificer') || ['farmland','town','castle','river','collection','balloon','raida'].includes(value.region) || ['farmland','town','castle','river','collection','balloon','raida'].includes(value.transition?.to) || value.riverEnding && value.riverEnding !== 'locked' || value.collectionEnding && value.collectionEnding !== 'locked' || value.balloonEnding && value.balloonEnding !== 'locked' || value.raidaEnding && value.raidaEnding !== 'locked') throw fail(400, 'Paid chapter progress cannot be imported from a guest save.');
  for (const {to,ready,destinationEnding} of skyJourneys) {
    if (value[ready] || value[destinationEnding] && value[destinationEnding] !== 'locked' ||
        value.region === to || value.transition?.from === to || value.transition?.to === to) {
      throw fail(400, 'Paid chapter progress cannot be imported from a guest save.');
    }
  }
  if (Array.isArray(value.companions) && value.companions.some(id=>!Object.hasOwn(companionAbilities,id))) throw fail(400, 'Invalid guest companion.');
  // Guest saves do not record the version of each win. Accept a bounded balance
  // earned under any known authored budget without changing the saved coins.
  const maximum = completed.reduce((sum, id) => sum + rewardFor(maximumKnownMoveCap(levels.get(id))), 0);
  if (!Number.isSafeInteger(value.coins) || value.coins < 0 || value.coins > maximum) throw fail(400, 'Guest coin balance is outside the campaign range.');
  return deriveCampaign(completed, value.coins, value);
}
function validateSkyCheckpoints(before,requested,after) {
  const requestedTrip = requested.transition;
  if (requestedTrip && (skyJourneys.some(({from,to})=>requestedTrip.from===from || requestedTrip.from===to || requestedTrip.to===to)) &&
      !skyJourneys.some(({from,to})=>requestedTrip.from===from && requestedTrip.to===to)) {
    throw fail(400, 'Invalid sky handoff destination.');
  }
  for (const {from,to,ready,ending,label} of skyJourneys) {
    const priorTrip = before.transition?.from === from && before.transition?.to === to ? before.transition : null;
    const nextTrip = after.transition?.from === from && after.transition?.to === to ? after.transition : null;
    if (requestedTrip?.to === to &&
        (requestedTrip.from !== from || !skyTravelOrder.includes(requestedTrip.stage) || nextTrip?.stage !== requestedTrip.stage)) {
      throw fail(400, `Invalid ${label} handoff.`);
    }
    if (Object.hasOwn(requested,ready) &&
        (typeof requested[ready] !== 'boolean' || requested[ready] !== after[ready] || before[ready] && !requested[ready])) {
      throw fail(400, `Invalid ${label} arrival.`);
    }
    if (after[ready] && !before[ready] && (priorTrip?.stage !== 'arrival' || after.transition !== null || after.region !== to)) {
      throw fail(400, `Finish the ${label} arrival first.`);
    }
    if (requested.region === to && after.region !== to && !before[ready]) throw fail(400, `Finish the ${label} arrival first.`);
    if (nextTrip && !priorTrip &&
        (nextTrip.stage !== 'handoff' || !(before[ending] === 'done' || before[ending] === 'thanks' && after[ending] === 'done'))) {
      throw fail(400, `Begin the ${label} handoff after the previous ending.`);
    }
    if (priorTrip) {
      const prior = skyTravelOrder.indexOf(priorTrip.stage);
      const next = nextTrip ? skyTravelOrder.indexOf(nextTrip.stage) : after[ready] ? skyTravelOrder.length : -1;
      if (next < prior || next > prior + 1) throw fail(400, `Invalid ${label} travel checkpoint.`);
    }
  }
  for (const {destinationEnding:key} of skyJourneys) {
    const prior = skyEndingOrder.indexOf(before[key] ?? 'locked');
    const next = skyEndingOrder.indexOf(after[key]);
    if (next < prior || next > prior + 1 || Object.hasOwn(requested,key) && requested[key] !== after[key]) {
      throw fail(400, 'Invalid sky ending checkpoint.');
    }
  }
}

export function applyCheckpoint(profile, requested) {
  const before = profile.campaign;
  if (!requested || !Array.isArray(requested.completed) || JSON.stringify(requested.completed) !== JSON.stringify(before.completed) || requested.coins !== before.coins) throw fail(409, 'Campaign changed. Reload your save.');
  if (Object.hasOwn(requested,'activeCompanion') && requested.activeCompanion !== before.activeCompanion && (!before.castleReady || !before.companions.includes(requested.activeCompanion))) throw fail(400, 'Choose an unlocked raid member at Castle Island.');
  if (Object.hasOwn(requested,'castleReady') && requested.castleReady && !before.castleReady && before.transition?.from !== 'town') throw fail(400, 'Castle arrival is incomplete.');
  if (Object.hasOwn(requested,'riverReady') && requested.riverReady && !before.riverReady && before.transition?.from !== 'castle') throw fail(400, 'River arrival is incomplete.');
  if (Object.hasOwn(requested,'collectionReady') && requested.collectionReady && !before.collectionReady && before.transition?.from !== 'river') throw fail(400, 'Collection Station arrival is incomplete.');
  if (before.collectionReady && requested.collectionReady === false) throw fail(400, 'Collection Station arrival cannot be undone.');
  if (Object.hasOwn(requested,'balloonReady') && requested.balloonReady && !before.balloonReady && before.transition?.from !== 'collection') throw fail(400, 'Balloon Landing Zone arrival is incomplete.');
  if (before.balloonReady && requested.balloonReady === false) throw fail(400, 'Balloon Landing Zone arrival cannot be undone.');
  if (Object.hasOwn(requested,'raidaReady') && requested.raidaReady && !before.raidaReady && before.transition?.from !== 'balloon') throw fail(400, 'Queen Raida arrival is incomplete.');
  if (before.raidaReady && requested.raidaReady === false) throw fail(400, 'Queen Raida arrival cannot be undone.');
  if (requested.transition?.from === 'town' && requested.transition?.to === 'castle' && before.transition?.from !== 'town' && before.townEnding !== 'done' && !(before.townEnding === 'thanks' && requested.townEnding === 'done' && requested.transition.stage === 'handoff')) throw fail(400, 'Finish Town before travelling to Castle Island.');
  if (requested.transition?.from === 'castle' && requested.transition?.to === 'river' && before.transition?.from !== 'castle' && before.castleEnding !== 'done' && !(before.castleEnding === 'thanks' && requested.castleEnding === 'done' && requested.transition.stage === 'handoff')) throw fail(400, 'Finish Castle before travelling to the River.');
  if (requested.transition?.from === 'river' && requested.transition?.to === 'collection' && before.transition?.from !== 'river' && before.riverEnding !== 'done' && !(before.riverEnding === 'thanks' && requested.riverEnding === 'done' && requested.transition.stage === 'handoff')) throw fail(400, 'Finish River before travelling to the Collection Station.');
  if (requested.transition?.from === 'collection' && requested.transition?.to === 'balloon' && before.transition?.from !== 'collection' && before.collectionEnding !== 'done' && !(before.collectionEnding === 'thanks' && requested.collectionEnding === 'done' && requested.transition.stage === 'handoff')) throw fail(400, 'Finish Collection before travelling to the Balloon Landing Zone.');
  if (requested.transition?.from === 'balloon' && requested.transition?.to === 'raida' && before.transition?.from !== 'balloon' && before.balloonEnding !== 'done' && !(before.balloonEnding === 'thanks' && requested.balloonEnding === 'done' && requested.transition.stage === 'handoff')) throw fail(400, 'Finish Balloon Landing Zone before travelling to Queen Raida.');
  if (before.farmlandEnding && before.farmlandEnding !== 'locked' && requested.farmlandEnding === 'locked') throw fail(400, 'Invalid Farmland ending checkpoint.');
  if (before.townEnding && before.townEnding !== 'locked' && requested.townEnding === 'locked') throw fail(400, 'Invalid Town ending checkpoint.');
  if (before.castleEnding && before.castleEnding !== 'locked' && requested.castleEnding === 'locked') throw fail(400, 'Invalid Castle ending checkpoint.');
  if (before.riverEnding && before.riverEnding !== 'locked' && requested.riverEnding === 'locked') throw fail(400, 'Invalid River ending checkpoint.');
  if (before.collectionEnding && before.collectionEnding !== 'locked' && requested.collectionEnding === 'locked') throw fail(400, 'Invalid Collection Station ending checkpoint.');
  if (before.balloonEnding && before.balloonEnding !== 'locked' && requested.balloonEnding === 'locked') throw fail(400, 'Invalid Balloon Landing Zone ending checkpoint.');
  if (before.raidaEnding && before.raidaEnding !== 'locked' && requested.raidaEnding === 'locked') throw fail(400, 'Invalid Queen Raida ending checkpoint.');
  // An older client can still send a legal River checkpoint after Chapter 8
  // ships. Missing new fields must never roll back a saved collection arrival.
  const olderCollectionCheckpoint = !Object.hasOwn(requested,'collectionReady') && !Object.hasOwn(requested,'collectionEnding');
  const preservedCollectionTransition = olderCollectionCheckpoint && before.transition?.from === 'river' && requested.transition === null;
  const olderBalloonCheckpoint = !Object.hasOwn(requested,'balloonReady') && !Object.hasOwn(requested,'balloonEnding');
  const olderRaidaCheckpoint = !Object.hasOwn(requested,'raidaReady') && !Object.hasOwn(requested,'raidaEnding');
  const olderSkyJourney = skyJourneys.find(({from,to,ready,destinationEnding})=>
    !Object.hasOwn(requested,ready) && !Object.hasOwn(requested,destinationEnding) &&
    (before.transition?.from === from && before.transition?.to === to ||
      before.region === to && before[ready] && requested.region === from));
  const preserveSkyTransition = olderSkyJourney && requested.transition === null &&
    before.transition?.to === olderSkyJourney.to;
  const preserveSkyRegion = olderSkyJourney && requested.region === olderSkyJourney.from && before.region === olderSkyJourney.to;
  const preservedNewTransition = (olderBalloonCheckpoint && before.transition?.from === 'collection' || olderRaidaCheckpoint && before.transition?.from === 'balloon') && requested.transition === null;
  const after = deriveCampaign(before.completed, before.coins, { ...before, ...requested, farmlandEnding: requested.farmlandEnding ?? before.farmlandEnding, townEnding: requested.townEnding ?? before.townEnding, castleEnding: requested.castleEnding ?? before.castleEnding, riverEnding: requested.riverEnding ?? before.riverEnding, collectionEnding: requested.collectionEnding ?? before.collectionEnding, balloonEnding: requested.balloonEnding ?? before.balloonEnding, raidaEnding: requested.raidaEnding ?? before.raidaEnding, townReady: requested.townReady ?? before.townReady, castleReady: requested.castleReady ?? before.castleReady, riverReady: requested.riverReady ?? before.riverReady, collectionReady: requested.collectionReady ?? before.collectionReady, balloonReady: requested.balloonReady ?? before.balloonReady, raidaReady: requested.raidaReady ?? before.raidaReady, activeCompanion: requested.activeCompanion === undefined ? before.activeCompanion : requested.activeCompanion, transition: preservedCollectionTransition || preservedNewTransition || preserveSkyTransition || requested.transition === undefined ? before.transition : requested.transition, region: preserveSkyRegion || olderCollectionCheckpoint && before.collectionReady && requested.region === 'river' || olderBalloonCheckpoint && before.balloonReady && requested.region === 'collection' || olderRaidaCheckpoint && before.raidaReady && requested.region === 'balloon' ? before.region : requested.region ?? before.region });
  const oasisStages = ['locked','film','keeper','atlas','arrival','ready'];
  const priorOasis = oasisStages.indexOf(before.oasisTransition), nextOasis = oasisStages.indexOf(after.oasisTransition);
  if (nextOasis < priorOasis || nextOasis > priorOasis + 1) throw fail(400, 'Invalid Oasis checkpoint.');
  const order = ['film','handoff','atlas','arrival'];
  if (before.transition?.from === 'caravan') {
    const prior = order.indexOf(before.transition.stage);
    const next = after.transition?.from === 'caravan' ? order.indexOf(after.transition.stage) : after.gatehouseReady ? 4 : -1;
    if (next < prior || next > prior + 1) throw fail(400, 'Invalid Gatehouse checkpoint.');
  }
  if (after.transition?.from === 'gatehouse' && before.transition?.from !== 'gatehouse' && before.demoEnding !== 'done') throw fail(400, 'Finish the demo before entering Farmland.');
  if (before.transition?.from === 'gatehouse') {
    const farmlandOrder = ['handoff','atlas','arrival'];
    const prior = farmlandOrder.indexOf(before.transition.stage);
    const next = after.transition?.from === 'gatehouse' ? farmlandOrder.indexOf(after.transition.stage) : after.farmlandReady ? 3 : -1;
    if (next < prior || next > prior + 1) throw fail(400, 'Invalid Farmland checkpoint.');
  }
  if (after.transition?.from === 'farmland' && before.transition?.from !== 'farmland' && before.farmlandEnding !== 'done') throw fail(400, 'Finish Farmland before entering Town.');
  if (after.transition?.from === 'farmland' && before.transition?.from !== 'farmland' && after.transition.stage !== 'handoff') throw fail(400, 'Begin the Town handoff before travelling.');
  if (before.transition?.from === 'farmland') {
    const townOrder = ['handoff','atlas','arrival'];
    const prior = townOrder.indexOf(before.transition.stage);
    const next = after.transition?.from === 'farmland' ? townOrder.indexOf(after.transition.stage) : after.townReady ? 3 : -1;
    if (next < prior || next > prior + 1) throw fail(400, 'Invalid Town checkpoint.');
  }
  if (after.transition?.from === 'town' && before.transition?.from !== 'town' && before.townEnding !== 'done' && !(before.townEnding === 'thanks' && after.townEnding === 'done' && after.transition.stage === 'handoff')) throw fail(400, 'Finish Town before travelling to Castle Island.');
  if (after.transition?.from === 'town' && before.transition?.from !== 'town' && after.transition.stage !== 'handoff') throw fail(400, 'Begin the Castle handoff before travelling.');
  if (before.transition?.from === 'town') {
    const castleOrder = ['handoff','atlas','arrival'];
    const prior = castleOrder.indexOf(before.transition.stage);
    const next = after.transition?.from === 'town' ? castleOrder.indexOf(after.transition.stage) : after.castleReady ? 3 : -1;
    if (next < prior || next > prior + 1) throw fail(400, 'Invalid Castle checkpoint.');
  }
  if (after.transition?.from === 'castle' && before.transition?.from !== 'castle' && before.castleEnding !== 'done' && !(before.castleEnding === 'thanks' && after.castleEnding === 'done' && after.transition.stage === 'handoff')) throw fail(400, 'Finish Castle before travelling to the River.');
  if (after.transition?.from === 'castle' && before.transition?.from !== 'castle' && after.transition.stage !== 'handoff') throw fail(400, 'Begin the River handoff before travelling.');
  if (before.transition?.from === 'castle') {
    const riverOrder = ['handoff','atlas','arrival'];
    const prior = riverOrder.indexOf(before.transition.stage);
    const next = after.transition?.from === 'castle' ? riverOrder.indexOf(after.transition.stage) : after.riverReady ? 3 : -1;
    if (next < prior || next > prior + 1) throw fail(400, 'Invalid River checkpoint.');
  }
  if (after.transition?.from === 'river' && before.transition?.from !== 'river' && before.riverEnding !== 'done' && !(before.riverEnding === 'thanks' && after.riverEnding === 'done' && after.transition.stage === 'handoff')) throw fail(400, 'Finish River before travelling to the Collection Station.');
  if (after.transition?.from === 'river' && before.transition?.from !== 'river' && after.transition.stage !== 'handoff') throw fail(400, 'Begin the Collection Station handoff before travelling.');
  if (before.transition?.from === 'river') {
    const collectionOrder = ['handoff','atlas','arrival'];
    const prior = collectionOrder.indexOf(before.transition.stage);
    const next = after.transition?.from === 'river' ? collectionOrder.indexOf(after.transition.stage) : after.collectionReady ? 3 : -1;
    if (next < prior || next > prior + 1) throw fail(400, 'Invalid Collection Station checkpoint.');
  }
  for (const [from,to,ready,label] of [['collection','balloon','balloonReady','Balloon Landing Zone'],['balloon','raida','raidaReady','Queen Raida']]) {
    if (after.transition?.from === from && before.transition?.from !== from && after.transition.stage !== 'handoff') throw fail(400, `Begin the ${label} handoff before travelling.`);
    if (before.transition?.from === from) {
      const travelOrder = ['handoff','atlas','arrival'];
      const prior = travelOrder.indexOf(before.transition.stage);
      const next = after.transition?.from === from ? travelOrder.indexOf(after.transition.stage) : after[ready] ? 3 : -1;
      if (next < prior || next > prior + 1) throw fail(400, `Invalid ${label} checkpoint.`);
    }
  }
  const ending = ['locked','gate','film','thanks','done'];
  const priorEnd = ending.indexOf(before.demoEnding), nextEnd = ending.indexOf(after.demoEnding);
  if (nextEnd < priorEnd || nextEnd > priorEnd + 1) throw fail(400, 'Invalid ending checkpoint.');
  const farmlandEnding = ['locked','film','thanks','done'];
  const priorFarmland = farmlandEnding.indexOf(before.farmlandEnding ?? 'locked'), nextFarmland = farmlandEnding.indexOf(after.farmlandEnding);
  if (nextFarmland < priorFarmland || nextFarmland > priorFarmland + 1) throw fail(400, 'Invalid Farmland ending checkpoint.');
  const townEnding = ['locked','film','thanks','done'];
  const priorTown = townEnding.indexOf(before.townEnding ?? 'locked'), nextTown = townEnding.indexOf(after.townEnding);
  if (nextTown < priorTown || nextTown > priorTown + 1 && !(before.townEnding === 'film' && after.townEnding === 'done')) throw fail(400, 'Invalid Town ending checkpoint.');
  const priorCastle = townEnding.indexOf(before.castleEnding ?? 'locked'), nextCastle = townEnding.indexOf(after.castleEnding);
  if (nextCastle < priorCastle || nextCastle > priorCastle + 1 && !(before.castleEnding === 'film' && after.castleEnding === 'done')) throw fail(400, 'Invalid Castle ending checkpoint.');
  const riverStages = ['locked','film','thanks','done'];
  const priorRiver = riverStages.indexOf(before.riverEnding ?? 'locked'), nextRiver = riverStages.indexOf(after.riverEnding);
  if (nextRiver < priorRiver || nextRiver > priorRiver + 1) throw fail(400, 'Invalid River ending checkpoint.');
  const collectionStages = ['locked','celebration','thanks','done'];
  const priorCollection = collectionStages.indexOf(before.collectionEnding ?? 'locked'), nextCollection = collectionStages.indexOf(after.collectionEnding);
  if (nextCollection < priorCollection || nextCollection > priorCollection + 1) throw fail(400, 'Invalid Collection Station ending checkpoint.');
  for (const [key,label] of [['balloonEnding','Balloon Landing Zone'],['raidaEnding','Queen Raida']]) {
    const stages = ['locked','film','thanks','done'];
    const prior = stages.indexOf(before[key] ?? 'locked'), next = stages.indexOf(after[key]);
    const olderRaidaEnding = key === 'raidaEnding' && !Object.hasOwn(requested,'skyPointReady') && !Object.hasOwn(requested,'skyPointEnding');
    const legacyFilmSkip = (key === 'balloonEnding' || olderRaidaEnding) && before[key] === 'film' && after[key] === 'done';
    if (next < prior || next > prior + 1 && !legacyFilmSkip) throw fail(400, `Invalid ${label} ending checkpoint.`);
  }
  if (after.gatehouseReady && !before.gatehouseReady && before.transition?.stage !== 'arrival') throw fail(400, 'Gatehouse arrival is incomplete.');
  if (after.farmlandReady && !before.farmlandReady && before.transition?.from !== 'gatehouse' || after.farmlandReady && !before.farmlandReady && before.transition?.stage !== 'arrival') throw fail(400, 'Farmland arrival is incomplete.');
  if (after.townReady && !before.townReady && (before.transition?.from !== 'farmland' || before.transition?.stage !== 'arrival')) throw fail(400, 'Town arrival is incomplete.');
  if (after.castleReady && !before.castleReady && (before.transition?.from !== 'town' || before.transition?.stage !== 'arrival')) throw fail(400, 'Castle arrival is incomplete.');
  if (after.riverReady && !before.riverReady && (before.transition?.from !== 'castle' || before.transition?.stage !== 'arrival')) throw fail(400, 'River arrival is incomplete.');
  if (after.collectionReady && !before.collectionReady && (before.transition?.from !== 'river' || before.transition?.stage !== 'arrival')) throw fail(400, 'Collection Station arrival is incomplete.');
  if (after.balloonReady && !before.balloonReady && (before.transition?.from !== 'collection' || before.transition?.stage !== 'arrival')) throw fail(400, 'Balloon Landing Zone arrival is incomplete.');
  if (after.raidaReady && !before.raidaReady && (before.transition?.from !== 'balloon' || before.transition?.stage !== 'arrival')) throw fail(400, 'Queen Raida arrival is incomplete.');
  validateSkyCheckpoints(before,requested,after);
  return { ...profile, revision: profile.revision + 1, campaign: after };
}

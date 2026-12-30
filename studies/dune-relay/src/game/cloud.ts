import { MOUNT_MOLOCH_15_2_LEVELS } from "./mountMolochLevels";
import { legacyChapter15Boards } from './legacyChapter15Boards';
import { normalizeSave, type CompanionId, type Save } from './save';
import type { BoosterKind } from './boosters';
import { LEVELS, LEVEL_ORDER, type LevelDefinition, type LevelId } from './levels';
import { legacyChapter14Boards } from './legacyChapter14Boards';
import { legacyWaterfallFinale } from './legacyWaterfallFinale';
import type { CompanionSnapshot } from './companionAbilities';
import type { Puzzle, PuzzleAction } from './core';
import type { Inventory } from './inventory';

const BASE = '/leaderboard-api/dune-relay';
export const PORTAL_LOGIN_URL = '/leaderboard-api/dune-relay/login';
export type CloudProfile = { revision: number; campaignGeneration?:number; campaign: Save; imported: boolean; inventory: Inventory; rewardClaims: {fieldToolkitV1?:string}; dailyVisit?:DailyVisit|null };
export type CloudSession = { accountId: string; displayName: string; contentVersion: string };
export type FarmlandEntitlement = { accountId: string; farmland: { unlocked: boolean; eligible: boolean; unlockedAt: string | null } };
export type CampaignPass = { state: 'active' | 'locked' | 'unavailable'; unlocked: boolean; unlockedAt: string | null; checkedAt: string | null; storeUrl: string | null };
export type AccountEntitlements = FarmlandEntitlement & { campaignPass: CampaignPass };
export type CloudOperation =
  | { kind: 'finish'; attemptId: string; levelId: LevelId; remainingMoves: number; contentVersion: string; campaignGeneration?:number }
  | { kind: 'checkpoint'; requestId: string; campaign: Save; campaignGeneration?:number };
export type ToolJournal = { accountId:string; attemptId:string; levelId:LevelId; requestId:string; expectedRevision:number; campaignGeneration?:number; toolSequence:number; kind:'tileBomb'|'freeSwap'; action:PuzzleAction; stateFingerprint:string; movesRemaining:number; contentVersion:string; before:Puzzle; after:Puzzle; phase:'pending'|'confirmed'|'applied' };
export type PendingToolPurchase = {requestId:string;kind:'tileBomb'|'freeSwap';accountId:string;attemptId:string;expectedRevision:number;campaignGeneration?:number};
export type RewardPayload = {coins:number;item:keyof Inventory|null;quantity:number;items?:{item:keyof Inventory;quantity:number}[]};
export type DailyVisit = {day:string;cycleDay:number;version:number;payload:RewardPayload};
export type RewardAward = {key:string;version:number;payload:RewardPayload;claimedAt:string;presentedAt:string|null};
export type RewardOffer = {key:string;title:string;payload:RewardPayload;cycleDay?:number;status:'available'|'locked'|'claimed-unpresented'|'claimed-presented';award?:RewardAward};
export type Rewards = {catalogVersion:number;serverDay:string;nextResetAt:string;dailyVisit?:DailyVisit;visitReserved?:boolean;rewards:RewardOffer[];unpresented:RewardAward[]};
export type ResetJournal = {accountId:string;requestId:string;expectedRevision:number;campaignGeneration:number;intent?:'reset'|'cancel'|'deferred'};
export type RewardJournal = {accountId:string;requestId:string;rewardKey:string;phase:'pending'|'confirmed'};
export type CloudCache = { profile: CloudProfile; localSave: Save; pending: CloudOperation[]; purchase?: { attemptId: string; levelId: LevelId; boosters: BoosterKind[]; cost?:number; companionSnapshot?: CompanionSnapshot | null; contentVersion?: string }; toolJournal?:ToolJournal; purchaseTool?:PendingToolPurchase; rewardJournal?:RewardJournal; resetJournal?:ResetJournal };
const safeAccount = (id: string) => /^\d+$/.test(id) ? id : null;
const cacheKey = (id: string) => `dune-relay-cloud-${id}-v1`;
const resetKey = (id:string)=>`dune-relay-reset-${id}-v1`;
export function readResetJournal(id:string):ResetJournal|null {
  if(!safeAccount(id))return null;
  try{const value=JSON.parse(localStorage.getItem(resetKey(id))??'null');return value?.accountId===id && /^[0-9a-f-]{36}$/i.test(value.requestId) && Number.isSafeInteger(value.expectedRevision) && Number.isSafeInteger(value.campaignGeneration) && (value.intent===undefined||['reset','cancel','deferred'].includes(value.intent)) ? value : null;}catch{return null;}
}
export function writeResetJournal(journal:ResetJournal):boolean {
  if(!safeAccount(journal.accountId))return false;
  try{localStorage.setItem(resetKey(journal.accountId),JSON.stringify(journal));return true;}catch{return false;}
}
export function clearResetJournal(id:string):void {if(!safeAccount(id))return;try{localStorage.removeItem(resetKey(id));}catch{}}
const lastAccountKey = 'dune-relay-last-portal-account-v1';
export function rememberedAccount(): string | null {
  try { return safeAccount(localStorage.getItem(lastAccountKey) ?? ''); } catch { return null; }
}
export function rememberAccount(id: string | null): void {
  try { if (id && safeAccount(id)) localStorage.setItem(lastAccountKey,id); else localStorage.removeItem(lastAccountKey); } catch { /* Storage may be unavailable. */ }
}
const json = async (path: string, init?: RequestInit, accountId?: string) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(`${BASE}${path}`, { credentials:'same-origin', cache:'no-store', ...init, signal:controller.signal, headers:{ ...(init?.body ? { 'Content-Type':'application/json' } : {}), ...(accountId ? { 'X-Dune-Account-ID':accountId } : {}), ...(init?.headers ?? {}) } });
    const body = await response.json().catch(error => { if(controller.signal.aborted)throw error; return {}; });
    if (!response.ok) throw Object.assign(new Error(typeof body.message === 'string' ? body.message : `Cloud request failed (${response.status})`), { status:response.status,code:body.code });
    return body;
  } finally { clearTimeout(timer); }
};
const post = (path: string, body: unknown, accountId: string) => {
  if(!['/campaign/reset','/campaign/reset/cancel','/logout','/rewards/visit'].includes(path) && readResetJournal(accountId))return Promise.reject(new Error('Finish or cancel the pending Start over request before playing.'));
  return json(path, { method:'POST',body:JSON.stringify(body) },accountId);
};
export const session = (): Promise<CloudSession> => json('/session');
export const resetReady = async ():Promise<boolean> => {const value=await json('/ready');return value?.ready===true && Array.isArray(value?.missing) && value.missing.length===0;};
export const campaign = (accountId: string): Promise<{accountId:string;hasCampaign:boolean;canImportGuest?:boolean;profile:CloudProfile|null}> => json('/campaign',undefined,accountId);
const rewardKinds=['jet','flywheel','prism','tileBomb','freeSwap'];
export function rewardPayloadItems(payload:RewardPayload):{item:keyof Inventory;quantity:number}[]{
  const source=Array.isArray(payload.items)?payload.items:payload.item&&payload.quantity>0?[{item:payload.item,quantity:payload.quantity}]:[];
  const counts=new Map<keyof Inventory,number>();
  for(const entry of source)counts.set(entry.item,(counts.get(entry.item)??0)+entry.quantity);
  return [...counts].map(([item,quantity])=>({item,quantity}));
}
const validRewardPayload=(payload:RewardPayload|undefined)=>Boolean(payload && Number.isSafeInteger(payload.coins) && payload.coins>=0 && Number.isSafeInteger(payload.quantity) && payload.quantity>=0 && (payload.item===null || rewardKinds.includes(String(payload.item))) && (payload.items===undefined || Array.isArray(payload.items) && payload.items.length<=5 && payload.items.every(entry=>rewardKinds.includes(String(entry?.item)) && Number.isSafeInteger(entry.quantity) && entry.quantity>=1 && entry.quantity<=1_000_000)));
const validDailyVisit=(visit:DailyVisit|undefined)=>Boolean(visit && /^\d{4}-\d{2}-\d{2}$/.test(visit.day) && Number.isInteger(visit.cycleDay) && visit.cycleDay>=1 && visit.cycleDay<=5 && Number.isSafeInteger(visit.version) && validRewardPayload(visit.payload));
export const visitRewards=async(accountId:string):Promise<{catalogVersion:number;serverDay:string;nextResetAt:string;dailyVisit:DailyVisit}|null>=>{
  try{
    const value=await post('/rewards/visit',{},accountId);
    if(!Number.isSafeInteger(value?.catalogVersion)||typeof value.serverDay!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value.serverDay)||typeof value.nextResetAt!=='string'||!Number.isFinite(Date.parse(value.nextResetAt))||!validDailyVisit(value.dailyVisit))return null;
    return value;
  }catch(error){if(Number((error as {status?:number}).status)===404)return null;throw error;}
};
export const rewards = async (accountId:string):Promise<Rewards> => {
  const value=await json('/rewards',undefined,accountId) as Partial<Rewards>;
  const validAward=(award:RewardAward|undefined)=>Boolean(award && typeof award.key==='string' && Number.isSafeInteger(award.version) && validRewardPayload(award.payload) && typeof award.claimedAt==='string' && (award.presentedAt===null || typeof award.presentedAt==='string'));
  if(!Number.isSafeInteger(value.catalogVersion)||typeof value.serverDay!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value.serverDay)||typeof value.nextResetAt!=='string'||!Number.isFinite(Date.parse(value.nextResetAt))||value.dailyVisit!==undefined&&!validDailyVisit(value.dailyVisit)||!Array.isArray(value.rewards)||!Array.isArray(value.unpresented)||!value.rewards.every(item=>item && typeof item.key==='string' && typeof item.title==='string' && validRewardPayload(item.payload) && (item.cycleDay===undefined||Number.isInteger(item.cycleDay)&&item.cycleDay>=1&&item.cycleDay<=5) && ['available','locked','claimed-unpresented','claimed-presented'].includes(item.status) && (!item.award||validAward(item.award)))||!value.unpresented.every(validAward))throw new Error('Portal gifts are temporarily unavailable.');
  return value as Rewards;
};
export const claimReward = (requestId:string,rewardKey:string,accountId:string):Promise<{award:RewardAward;profile:CloudProfile}> => post('/rewards/claim',{requestId,rewardKey},accountId);
export const presentReward = (rewardKey:string,accountId:string):Promise<{award:RewardAward}> => post('/rewards/presented',{rewardKey},accountId);
function checkedEntitlement(value: unknown, accountId: string): FarmlandEntitlement {
  const result=value as Partial<FarmlandEntitlement>;
  const grant=result.farmland;
  if (result?.accountId!==accountId || typeof grant?.unlocked!=='boolean' || typeof grant?.eligible!=='boolean' || (grant.unlocked ? typeof grant.unlockedAt!=='string' || !Number.isFinite(Date.parse(grant.unlockedAt)) : grant.unlockedAt!==null)) throw new Error('Farmland status could not be verified. Try again.');
  return result as FarmlandEntitlement;
}
export const entitlements = async (accountId: string, refresh = false): Promise<AccountEntitlements> => {
  const result=checkedEntitlement(await json(`/entitlements${refresh ? '?refresh=1' : ''}`,undefined,accountId),accountId) as AccountEntitlements;
  const pass=result.campaignPass;
  if (!pass || !['active','locked','unavailable'].includes(pass.state) || typeof pass.unlocked!=='boolean' || pass.unlocked !== (pass.state==='active') || pass.unlockedAt!==null && (typeof pass.unlockedAt!=='string' || !Number.isFinite(Date.parse(pass.unlockedAt))) || pass.checkedAt!==null && (typeof pass.checkedAt!=='string' || !Number.isFinite(Date.parse(pass.checkedAt))) || pass.storeUrl!==null && (typeof pass.storeUrl!=='string' || !/^https:\/\//.test(pass.storeUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(pass.storeUrl))) throw new Error('Dune Pass access could not be verified. Try again.');
  return result;
};
export const claimFarmland = async (requestId: string, accountId: string): Promise<FarmlandEntitlement> => checkedEntitlement(await post('/entitlements/farmland/claim',{requestId},accountId),accountId);
export const importGuest = (guestSave: Save, requestId: string, accountId: string,campaignGeneration=0): Promise<{profile:CloudProfile}> => post('/campaign/import',{requestId,guestSave,campaignGeneration},accountId);
export const prepareAttempt = (attemptId: string, levelId: LevelId, boosters: BoosterKind[], accountId: string, companionId?: CompanionId | null,campaignGeneration=0,version?:string): Promise<{profile:CloudProfile;companionSnapshot:CompanionSnapshot|null;contentVersion?:string;boosterFunding:{owned:BoosterKind[];purchased:BoosterKind[];coinCost:number}|null}> => post('/attempts',{attemptId,levelId,boosters,campaignGeneration,contentVersion:version ?? (isPostRaidaLevel(levelId) ? contentVersion : undefined),...(companionId ? { companionId } : {})},accountId);
export const activateAttempt = (attemptId: string, expectedRevision: number, accountId: string,campaignGeneration=0): Promise<{profile:CloudProfile;status:'active'|'finished'|'prepared';companionSnapshot:CompanionSnapshot|null}> => post(`/attempts/${attemptId}/activate`,{expectedRevision,campaignGeneration},accountId);
export const claimFieldToolkit = (requestId:string,accountId:string,campaignGeneration=0):Promise<{profile:CloudProfile;granted:boolean}> => post('/inventory/field-toolkit',{requestId,campaignGeneration},accountId);
export const purchaseTool = (requestId:string,kind:'tileBomb'|'freeSwap',expectedRevision:number,attemptId:string,accountId:string,campaignGeneration=0):Promise<{profile:CloudProfile;kind:string}> => post('/inventory/purchase',{requestId,kind,expectedRevision,attemptId,campaignGeneration},accountId);
export const consumeTool = (journal:ToolJournal):Promise<{profile:CloudProfile;toolSequence:number}> => post(`/attempts/${journal.attemptId}/tools`,{requestId:journal.requestId,kind:journal.kind,expectedRevision:journal.expectedRevision,toolSequence:journal.toolSequence,stateFingerprint:journal.stateFingerprint,movesRemaining:journal.movesRemaining,contentVersion:journal.contentVersion,campaignGeneration:journal.campaignGeneration??0},journal.accountId);
export const isDefiniteToolRejection = (error:unknown):boolean => [400,403,409].includes(Number((error as {status?:unknown})?.status));
export const finishAttempt = (op: Extract<CloudOperation,{kind:'finish'}>, accountId: string): Promise<{profile:CloudProfile;reward:number}> => post(`/attempts/${op.attemptId}/finish`,{levelId:op.levelId,remainingMoves:op.remainingMoves,contentVersion:op.contentVersion,campaignGeneration:op.campaignGeneration??0},accountId);
export const advanceCheckpoint = (op: Extract<CloudOperation,{kind:'checkpoint'}>, expectedRevision: number, accountId: string): Promise<{profile:CloudProfile}> => post('/campaign/checkpoint',{requestId:op.requestId,campaign:op.campaign,expectedRevision,campaignGeneration:op.campaignGeneration??0},accountId);
export const resetCampaign=(journal:ResetJournal):Promise<{profile:CloudProfile;campaignGeneration:number}>=>post('/campaign/reset',{requestId:journal.requestId,expectedRevision:journal.expectedRevision,campaignGeneration:journal.campaignGeneration},journal.accountId);
export const cancelReset=(journal:ResetJournal):Promise<{status:'cancelled'|'applied';profile:CloudProfile;campaignGeneration:number}>=>post('/campaign/reset/cancel',{requestId:journal.requestId,expectedRevision:journal.expectedRevision,campaignGeneration:journal.campaignGeneration},journal.accountId);
export const isResetConflict=(error:unknown)=>((error as {code?:string})?.code==='CAMPAIGN_RESET');
export const logout = (accountId: string): Promise<void> => post('/logout',{},accountId).then(()=>undefined);
export function readAccountCache(id: string): CloudCache | null {
  const key=safeAccount(id); if (!key) return null;
  try {
    const value=JSON.parse(localStorage.getItem(cacheKey(key))??'null') as CloudCache | null;
    if (value?.profile?.campaign?.version !== 5 || !Array.isArray(value.pending)) return null;
    // Keep queued request bodies verbatim so a retry still matches its server receipt.
    return { ...value, profile:{...value.profile,campaign:normalizeSave(value.profile.campaign)}, localSave:normalizeSave(value.localSave ?? value.profile.campaign) };
  } catch { return null; }
}
export function writeAccountCache(id: string,value:CloudCache): boolean {
  const key=safeAccount(id); if (!key) return false;
  try { localStorage.setItem(cacheKey(key),JSON.stringify(value)); return true; } catch { return false; }
}
export function newOperationId() { return crypto.randomUUID(); }
export function guestImportId(accountId: string): string {
  const key=`dune-relay-import-${accountId}-v1`;
  try {
    const existing=localStorage.getItem(key);
    if (existing && /^[0-9a-f-]{36}$/i.test(existing)) return existing;
    const created=newOperationId(); localStorage.setItem(key,created); return created;
  } catch { return newOperationId(); }
}
export function clearGuestImportId(accountId: string): void {
  try { localStorage.removeItem(`dune-relay-import-${accountId}-v1`); } catch { /* Storage may be unavailable. */ }
}
export const contentVersion = 'chapter-15-3';
export const chapter15MarkVersion = 'chapter-15-2';
export const chapter15OriginalVersion = 'chapter-15-1';
export const chapter14ReversibleVersion = 'chapter-14-4';
export const chapter14WaterfallVersion = 'chapter-14-3';
export const chapter14PairedVersion = 'chapter-14-2';
export const chapter14Version = 'chapter-14-1';
export const chapter12Version = 'chapter-12-1';
// Unversioned prepares were first written before Chapter 10 was tuned.
export const chapter10TunedVersion = 'chapter-10-2';
export const previousContentVersion = 'chapter-10-1';

// The three pre-expansion cohorts share the Chapter 12 budgets except for
// the original Raida rows below. Keep these independent of live authoring.
const chapter12Budgets: Readonly<Partial<Record<LevelId, readonly [number, Readonly<LevelDefinition["goals"]>]>>> = {
  pumpHouse: [24, { water: 36, leaf: 36 }],
  primePump: [25, { water: 40, leaf: 40 }],
  prismTower: [26, { water: 44, leaf: 44 }],
  oasisRelay: [27, { water: 48, leaf: 48 }],
  palmIntake: [22, { water: 48, leaf: 48 }],
  irrigationChannels: [23, { water: 56, leaf: 52 }],
  twinTanks: [25, { water: 56, leaf: 52 }],
  pressureManifold: [27, { water: 56, leaf: 52 }],
  aqueductRise: [27, { water: 71, leaf: 67 }],
  openWaterway: [27, { water: 98, leaf: 90 }],
  caravanPennants: [28, { water: 24, leaf: 0, pennant: 18 }],
  pennantLine: [25, { water: 36, leaf: 0, pennant: 30 }],
  walkersFoot: [26, { water: 42, leaf: 0, pennant: 33 }],
  caravanLaunch: [25, { water: 42, leaf: 0, pennant: 30 }],
  saltSealedIntake: [28, { water: 0, leaf: 0, pennant: 18, crust: 12 }],
  cisternFlush: [25, { water: 30, leaf: 0, pennant: 0, crust: 18 }],
  saltwindCrossing: [25, { water: 0, leaf: 0, pennant: 27, crust: 22 }],
  twinReservoirs: [29, { water: 36, leaf: 0, pennant: 0, crust: 24 }],
  beaconAscent: [29, { water: 0, leaf: 0, pennant: 30, crust: 28 }],
  lightTheRoute: [30, { water: 42, leaf: 0, pennant: 0, crust: 32 }],
  gatehouseApproach: [22, { water: 24, leaf: 0, key: 18 }],
  gatewrightWorkshop: [23, { water: 0, leaf: 0, key: 24, pennant: 24 }],
  signalBalcony: [27, { water: 30, leaf: 0, key: 27 }],
  bridgeControls: [30, { water: 36, leaf: 0, key: 30 }],
  saltboundHinges: [25, { water: 0, leaf: 0, key: 24, crust: 8 }],
  riverSluice: [26, { water: 36, leaf: 0, key: 0, crust: 12 }],
  counterweightRoom: [32, { water: 0, leaf: 0, key: 30, crust: 14 }],
  pairedWinches: [33, { water: 36, leaf: 0, key: 0, crust: 16 }],
  gatehouseCrown: [33, { water: 0, leaf: 0, key: 36, crust: 18 }],
  openTheCrossing: [34, { water: 48, leaf: 0, key: 0, crust: 20 }],
  seedStore: [24, { water: 24, leaf: 0, seedpod: 4, crust: 0 }],
  threshingYard: [26, { water: 0, leaf: 24, seedpod: 6, crust: 0 }],
  irrigationBeds: [29, { water: 30, leaf: 0, seedpod: 8, crust: 0 }],
  terraceChannels: [30, { water: 36, leaf: 0, seedpod: 8, crust: 0 }],
  saltedFurrows: [30, { water: 30, leaf: 0, seedpod: 8, crust: 4 }],
  pairedGranaries: [33, { water: 24, leaf: 0, seedpod: 8, crust: 4 }],
  sluiceGarden: [24, { water: 36, leaf: 0, seedpod: 10, crust: 8 }],
  harvestTerraces: [32, { water: 36, leaf: 0, seedpod: 12, crust: 8 }],
  convoyStores: [32, { water: 30, leaf: 0, seedpod: 12, crust: 8 }],
  openTheHarvestRoad: [34, { water: 48, leaf: 0, seedpod: 12, crust: 12 }],
  marketArrival: [22, { water: 0, leaf: 0, pennant: 0, crate: 1, crust: 0, seedpod: 0 }],
  courierSteps: [24, { water: 0, leaf: 0, pennant: 0, crate: 2, crust: 0, seedpod: 0 }],
  terraceDeliveries: [25, { water: 0, leaf: 0, pennant: 0, crate: 3, crust: 0, seedpod: 0 }],
  splitMarket: [26, { water: 0, leaf: 0, pennant: 0, crate: 4, crust: 0, seedpod: 0 }],
  saltedStorefronts: [27, { water: 0, leaf: 0, pennant: 0, crate: 4, crust: 6, seedpod: 0 }],
  awningLanes: [28, { water: 0, leaf: 0, pennant: 0, crate: 5, crust: 8, seedpod: 0 }],
  seedExchange: [28, { water: 0, leaf: 0, pennant: 0, crate: 5, crust: 0, seedpod: 4 }],
  neighborhoodRounds: [33, { water: 0, leaf: 0, pennant: 24, crate: 6, crust: 6, seedpod: 4 }],
  townLedger: [33, { water: 30, leaf: 0, pennant: 0, crate: 6, crust: 8, seedpod: 6 }],
  openTheMarket: [35, { water: 0, leaf: 0, pennant: 36, crate: 7, crust: 10, seedpod: 6 }],
  castleReceivingDock: [24, { water: 24, leaf: 0, pennant: 0, crate: 2, crust: 0, seedpod: 0, key: 0 }],
  provisionStores: [25, { water: 0, leaf: 24, pennant: 0, crate: 3, crust: 0, seedpod: 0, key: 0 }],
  saltboundStorehouse: [27, { water: 0, leaf: 0, pennant: 0, crate: 3, crust: 8, seedpod: 0, key: 0 }],
  castleSeedVault: [28, { water: 24, leaf: 0, pennant: 0, crate: 4, crust: 0, seedpod: 6, key: 0 }],
  dividedCourtyard: [29, { water: 0, leaf: 0, pennant: 0, crate: 5, crust: 8, seedpod: 0, key: 0 }],
  terraceDispatch: [29, { water: 0, leaf: 0, pennant: 24, crate: 5, crust: 0, seedpod: 6, key: 0 }],
  contradictoryOrders: [30, { water: 0, leaf: 0, pennant: 0, crate: 5, crust: 6, seedpod: 4, key: 0 }],
  reservoirLedger: [30, { water: 36, leaf: 0, pennant: 0, crate: 6, crust: 0, seedpod: 8, key: 0 }],
  reservoirControls: [31, { water: 0, leaf: 0, pennant: 0, crate: 6, crust: 12, seedpod: 0, key: 36 }],
  openTheUpstreamRoute: [32, { water: 36, leaf: 0, pennant: 0, crate: 7, crust: 10, seedpod: 8, key: 0 }],
  riverBend: [24, { water: 30, leaf: 30 }],
  reedwaterReach: [24, { water: 36, leaf: 30 }],
  broadwaterTurn: [25, { water: 42, leaf: 30 }],
  saltlockedEddy: [25, { water: 36, leaf: 24 }],
  clearingTheBend: [26, { water: 36, leaf: 20, crust: 3 }],
  driftingCargo: [24, { water: 42, leaf: 0, crate: 2 }],
  reedbankDeliveries: [24, { water: 42, leaf: 24, crate: 3 }],
  splitwaterCargo: [27, { water: 44, leaf: 0, crust: 4, crate: 4 }],
  saltwindMooring: [25, { water: 42, leaf: 18, crust: 5, crate: 4 }],
  openTheCollectionRoute: [28, { water: 44, leaf: 18, crust: 6, crate: 5 }],
  firstDew: [26, { water: 0, leaf: 0, condensation: 22 }],
  meshWalk: [22, { water: 0, leaf: 0, condensation: 26 }],
  pairedCollectors: [27, { water: 0, leaf: 0, condensation: 20 }],
  reservoirGlass: [24, { water: 0, leaf: 0, condensation: 32 }],
  saltedFittings: [28, { water: 0, leaf: 0, condensation: 26, crust: 4 }],
  supplyGantry: [28, { water: 0, leaf: 0, condensation: 30, crate: 3 }],
  condensingBanks: [29, { water: 0, leaf: 0, condensation: 35, crust: 6 }],
  collectionTwinTanks: [29, { water: 0, leaf: 0, condensation: 32, crust: 2, crate: 4 }],
  recirculationDeck: [26, { water: 0, leaf: 0, condensation: 30, crust: 3 }],
  openTheSkyRoute: [30, { water: 0, leaf: 0, condensation: 42, crust: 4, crate: 4 }],
  signalDrift: [26, { water: 0, leaf: 0, glitch: 8 }],
  mooringLines: [26, { water: 28, leaf: 0, glitch: 10 }],
  towerSignals: [25, { leaf: 24, water: 20, glitch: 12 }],
  landingChecks: [26, { leaf: 30, water: 0, glitch: 12 }],
  crossedOrders: [27, { water: 48, leaf: 0, glitch: 14 }],
  saltedRelays: [27, { crust: 2, water: 48, leaf: 0, glitch: 14 }],
  pairedTowers: [27, { leaf: 34, water: 0, glitch: 16 }],
  signalGarden: [26, { water: 38, leaf: 0, glitch: 18 }],
  clearTheAir: [28, { crust: 4, water: 40, leaf: 0, glitch: 18 }],
  openTheCloudRoute: [28, { water: 34, leaf: 0, glitch: 20 }],
  sharedSignal: [28, { water: 48, leaf: 24 }],
  cloudCourtyard: [28, { water: 60, leaf: 30 }],
  echoGalleries: [28, { water: 44, leaf: 22 }],
  signalWindows: [29, { water: 46, leaf: 24 }],
  cloudDeliveries: [28, { water: 46, leaf: 30, crate: 3 }],
  pairedInstructions: [29, { water: 50, leaf: 26 }],
  highCourtyard: [29, { water: 60, leaf: 30 }],
  sharedManifest: [30, { water: 50, leaf: 28, crate: 4 }],
  resolveTheEcho: [32, { water: 62, leaf: 24 }],
  openTheSkyway: [30, { water: 64, leaf: 40 }],
  wingedSignal: [24, { water: 26, leaf: 0, crate: 1 }],
  twinDispatches: [24, { water: 30, leaf: 0, crate: 2 }],
  brassArray: [25, { water: 36, leaf: 0, crust: 4 }],
  freightTerrace: [24, { water: 36, leaf: 0, crate: 3 }],
  twinBeacons: [23, { water: 30, leaf: 0, seedpod: 4 }],
  sunCourt: [22, { water: 26, leaf: 0, pennant: 18 }],
  brassLocks: [23, { water: 34, leaf: 0, crust: 6 }],
  prismGallery: [24, { water: 32, leaf: 0, key: 22, seedpod: 3 }],
  evidenceLift: [24, { water: 0, leaf: 0, key: 26, crate: 3, crust: 5 }],
  restoreTheRelay: [26, { water: 40, leaf: 0, crate: 4, crust: 6 }],
  silentHoist: [10, { water: 0, leaf: 0, crate: 1 }],
  twinReceivers: [14, { water: 0, leaf: 0, crate: 2 }],
  upperGantry: [18, { water: 0, leaf: 0, crate: 4 }],
  saltWorks: [20, { water: 0, leaf: 0, crate: 3, crust: 4 }],
  seedVault: [22, { water: 0, leaf: 0, crate: 3, seedpod: 2 }],
  mirrorPool: [17, { water: 18, leaf: 0, crate: 2 }],
  eastGallery: [22, { water: 0, leaf: 0, crate: 4, pennant: 16 }],
  meridian: [25, { water: 0, leaf: 0, crate: 5, crust: 4 }],
  nightWatch: [24, { water: 42, leaf: 0, crate: 5, crust: 3 }],
  openTheFallsRoute: [27, { water: 0, leaf: 0, crate: 6 }],
};

// Only the authored budgets changed. Rebuild a prepared opening from its
// original budget and companion without persisting an additional board.
const previousBudgets: Partial<Record<LevelId, { moves: number; leaf: number }>> = {
  cloudDeliveries: { moves: 28, leaf: 36 },
  highCourtyard: { moves: 29, leaf: 36 },
  resolveTheEcho: { moves: 29, leaf: 32 },
};
export const hasRetunedBudget = (id: LevelId): boolean => Object.prototype.hasOwnProperty.call(previousBudgets, id);

const isPostRaidaLevel = (id: LevelId): boolean => LEVEL_ORDER.indexOf(id) > LEVEL_ORDER.indexOf("openTheSkyway");
export const usesVersionedAttemptRecovery = (id: LevelId): boolean => hasRetunedBudget(id) || isPostRaidaLevel(id);

// Only these caps changed in chapter-14-2; all other definitions are identical.
const chapter14InitialCaps: Readonly<Partial<Record<LevelId, number>>> = {
  twinBeacons: 23, brassLocks: 23, prismGallery: 24, restoreTheRelay: 26,
};

export function preparedAttemptLevel(id: LevelId, version: string): LevelDefinition {
  if (!recoverableToolJournalVersion(version, id)) {
    throw new Error('The saved attempt uses an unsupported content version.');
  }
  if (version === contentVersion || version === chapter14ReversibleVersion) return LEVELS[id];
  if (version === chapter15MarkVersion) return (MOUNT_MOLOCH_15_2_LEVELS as Partial<Record<LevelId, LevelDefinition>>)[id] ?? LEVELS[id];
  if (version === chapter15OriginalVersion) {
    const snapshot = (legacyChapter15Boards as Partial<Record<LevelId, LevelDefinition>>)[id];
    return snapshot ?? LEVELS[id];
  }
  let level = LEVELS[id];
  if (id === 'doubleWatch' || id === 'oldOrders') {
    level = legacyChapter14Boards[id];
  } else if (id === 'restoreTheCascade') {
    level = version === chapter14WaterfallVersion ? legacyChapter14Boards.restoreTheCascade : legacyWaterfallFinale;
  }
  if (version === chapter14PairedVersion || version === chapter14WaterfallVersion) return level;
  const historical = level.squareMatches ? { ...level, legacyScarabPair: true as const } : level;
  if (version === chapter14Version) return { ...historical, moves: chapter14InitialCaps[id] ?? level.moves };
  if (version !== previousContentVersion && version !== chapter10TunedVersion && version !== chapter12Version) return historical;
  const snapshot = chapter12Budgets[id];
  if (!snapshot) throw new Error('The saved attempt uses an unsupported content version.');
  const [moves, goals] = snapshot;
  const original = version === previousContentVersion ? previousBudgets[id] : undefined;
  return { ...historical, moves: original?.moves ?? moves, goals: original ? { ...goals, leaf: original.leaf } : { ...goals } };
}

// A tool can be charged before a browser reloads into a new content version.
// Keep its original version and request ID while recovering that one attempt.
const journalLevelCounts: Readonly<Record<string,number>> = {
  [previousContentVersion]: 100,
  [chapter10TunedVersion]: 100,
  [chapter12Version]: 120,
  [chapter14Version]: 140,
  [chapter14PairedVersion]: 140,
  [chapter14WaterfallVersion]: 140,
  [chapter14ReversibleVersion]: 140,
  [chapter15OriginalVersion]: 150,
  [chapter15MarkVersion]: 150,
  'chapter-8-2': 80,
  'chapter-8-1': 80,
  'chapter-7-7': 70,
  'chapter-7-6': 70,
  'chapter-7-5': 70,
  'chapter-7-4': 70,
};
export function recoverableToolJournalVersion(version: string, id?: LevelId): boolean {
  const count = version === contentVersion ? LEVEL_ORDER.length : journalLevelCounts[version];
  if (typeof count !== "number") return false;
  if (id === undefined) return true;
  const index = LEVEL_ORDER.indexOf(id);
  return index >= 0 && index < count;
}

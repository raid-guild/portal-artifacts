const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const ts = require('typescript');

const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true };
Module._extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions }).outputText, filename);
const { readPlaytestLaunch } = (() => {
  process.env.NEXT_PUBLIC_DUNE_PLAYTEST = '1';
  return require('../src/game/playtestChapters.ts');
})();
const cloud = require('../src/game/cloud.ts');
const { legacyChapter14Boards } = require('../src/game/legacyChapter14Boards.ts');
const { LEVEL_ORDER, LEVELS } = require('../src/game/levels.ts');
const { createPuzzle } = require('../src/game/core.ts');
const { prepareStartingBoosters, boosterCost } = require('../src/game/boosters.ts');
const { castleLevelForCompanion, companionSnapshot, sameCompanionSnapshot } = require('../src/game/companionAbilities.ts');

const shell = ts.createSourceFile('GameShell.tsx', fs.readFileSync(path.join(__dirname, '../src/game/GameShell.tsx'), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const root = shell.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'GameShell');
const callerNames = ['launchLevelOnce', 'cancelShop', 'authorizeSceneReady'];
const callers = callerNames.map(name => {
  const declaration = root.body.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert(declaration, name);
  return declaration.getText(shell);
});
const callerJs = ts.transpileModule(callers.join('\n'), { compilerOptions }).outputText;

async function scenario({ restoredVersion, lostResponse, shopLevel = 'silentHoist', chapter = 12 }) {
  const campaign = { ...readPlaytestLaunch(`?playtest=1&chapter=${chapter}`).chapterSave, coins: 75 };
  const snapshot = companionSnapshot('fieldkeeper');
  const account = { accountId: 'fixture-account', pending: [], profile: { campaign, campaignGeneration: 2, revision: 9 } };
  const pendingAttempt = { current: null };
  const tokenCounter = { current: 0 };
  const calls = [];
  const cached = [];
  let activationCount = 0;
  let generatedIds = 0;
  let shopError = null;
  let transitioned = false;
  let mode = 'map';
  let attempt = 10;
  const expectedId = restoredVersion ? 'saved-no-booster-attempt' : 'new-attempt-1';
  const expectedVersion = restoredVersion ?? cloud.contentVersion;
  const expectedSnapshot = restoredVersion ? snapshot : companionSnapshot(campaign.activeCompanion);
  if (restoredVersion) {
    const level = castleLevelForCompanion(cloud.preparedAttemptLevel(shopLevel, restoredVersion), snapshot);
    pendingAttempt.current = {
      cloudAttemptId: expectedId, level: shopLevel, selected: [], cost: 0, status: 'failed',
      companionSnapshot: snapshot, contentVersion: restoredVersion,
      puzzle: createPuzzle(level), placements: [],
    };
  }
  const ref = { current: campaign };
  const context = {
    LEVELS, shopLevel, pendingAttempt, tokenCounter,
    saveRef: ref, cloudRef: { current: account }, playtest: false, verifyTownPass: async () => 'allowed',
    needsDunePass: () => true, usesSelectableCompanion: () => true,
    isNewDestination: value => ['observatory','waterfall','gatesOfMoloch'].includes(value),
    NEW_DESTINATIONS: { observatory: { ready: 'observatoryReady' }, waterfall: { ready: 'waterfallReady' }, gatesOfMoloch: { ready: 'gatesOfMolochReady' } },
    castleLevelForCompanion, createPuzzle, prepareStartingBoosters, boosterCost, companionSnapshot, sameCompanionSnapshot,
    shopReturn: null, launching: { current: false }, replayActive: false, activeLevel: shopLevel, authorizing: { current: false },
    get mode() { return mode; }, get attempt() { return attempt; },
    loadoutCost: () => 0,
    cacheCloud: () => { cached.push({ ...pendingAttempt.current }); return true; },
    setShopError: error => { shopError = error; },
    setOverlay() {}, setBoardInteractive() {}, setToolMode() {}, setRevealing() {}, setActiveLevel() {},
    setPuzzle() {}, setMode: next => { mode = next; }, setAttempt: update => { attempt = update(attempt); },
    setInventory() {}, normalizeInventory: stock => stock, setSave() {},
    abandonRecord() {}, activeRecord: { current: null },
    transitionTo: run => { run(); transitioned = mode === 'puzzle'; },
    cloudApi: {
      ...cloud,
      newOperationId: () => `new-attempt-${++generatedIds}`,
      async prepareAttempt(...args) {
        calls.push(args);
        assert.equal(cached.at(-1).cloudAttemptId, expectedId, 'pending attempt was cached before prepare');
        assert.equal(cached.at(-1).contentVersion, expectedVersion);
        if (lostResponse && calls.length === 1) throw new Error('response lost after server reserved the attempt');
        return { companionSnapshot: expectedSnapshot, boosterFunding: { coinCost: 0 } };
      },
      async activateAttempt(id) {
        assert.equal(id, expectedId);
        activationCount++;
        return { status: 'active', companionSnapshot: expectedSnapshot, profile: account.profile };
      },
    },
  };
  const methods = new Function('scope', `with (scope) { ${callerJs}; return { ${callerNames.join(',')} }; }`)(context);
  await methods.launchLevelOnce([]);
  if (lostResponse) {
    assert.match(shopError, /response lost/);
    assert.equal(transitioned, false);
    assert.equal(pendingAttempt.current.status, 'failed');
    methods.cancelShop();
    assert.equal(pendingAttempt.current.cloudAttemptId, expectedId);
    await methods.launchLevelOnce([]);
    assert.deepEqual(calls[0], calls[1]);
  }
  assert.equal(transitioned, true);
  assert.deepEqual(calls[0], [expectedId, shopLevel, [], account.accountId, expectedSnapshot.id, 2, expectedVersion]);
  assert.equal(generatedIds, restoredVersion ? 0 : 1);
  assert.equal(await methods.authorizeSceneReady(), true);
  assert.equal(await methods.authorizeSceneReady(), true);
  assert.equal(activationCount, 1);
  assert.equal(ref.current.coins, 75);
  if (shopLevel === 'restoreTheCascade' || shopLevel === 'doubleWatch' || shopLevel === 'oldOrders') {
    assert.deepEqual(pendingAttempt.current.puzzle, createPuzzle(castleLevelForCompanion(
      cloud.preparedAttemptLevel(shopLevel, expectedVersion), expectedSnapshot,
    )));
    assert.equal(pendingAttempt.current.puzzle.pairedScarabs, expectedVersion === cloud.chapter14Version ? undefined : true);
  }
  if (shopLevel === 'twinBeacons') {
    assert.equal(pendingAttempt.current.puzzle.moves, restoredVersion === cloud.chapter14Version ? 23 : 21);
    assert.equal(pendingAttempt.current.puzzle.pairedScarabs, restoredVersion === cloud.chapter14Version ? undefined : true);
  }
}

(async () => {
  await scenario({ restoredVersion: cloud.chapter12Version, lostResponse: false });
  await scenario({ restoredVersion: null, lostResponse: true });
  await scenario({ restoredVersion: cloud.chapter14Version, lostResponse: true, shopLevel: 'twinBeacons', chapter: 11 });
  await scenario({ restoredVersion: null, lostResponse: false, shopLevel: 'twinBeacons', chapter: 11 });
  const { legacyWaterfallFinale: oldFinale } = require('../src/game/legacyWaterfallFinale.ts');
  assert.equal(oldFinale.seed, 13103);
  assert.equal(oldFinale.currents.length, 2);
  assert.deepEqual(oldFinale.goals, { water:40, leaf:0, crate:3, crust:5 });
  assert.deepEqual(cloud.preparedAttemptLevel('restoreTheCascade', cloud.chapter14PairedVersion), oldFinale);
  assert.deepEqual(cloud.preparedAttemptLevel('restoreTheCascade', cloud.chapter14Version), { ...oldFinale, legacyScarabPair:true });
  assert.equal(cloud.preparedAttemptLevel('restoreTheCascade', cloud.contentVersion), LEVELS.restoreTheCascade);
  assert.equal(cloud.contentVersion, 'chapter-14-4');
  assert.equal(legacyChapter14Boards.restoreTheCascade.seed, 13191);
  assert.equal(legacyChapter14Boards.restoreTheCascade.currents.length, 5);
  const legacyMoves = require('../../../services/leaderboards/src/dune-legacy-moves.json');
  for (const version of [cloud.chapter14Version, cloud.chapter14PairedVersion, cloud.chapter14WaterfallVersion]) {
    assert.deepEqual(Object.keys(legacyMoves[version]), LEVEL_ORDER);
    for (const id of LEVEL_ORDER) {
      assert(cloud.recoverableToolJournalVersion(version, id), id);
      assert.equal(cloud.preparedAttemptLevel(id, version).moves, legacyMoves[version][id], id);
    }
    await scenario({ restoredVersion: version, lostResponse: true, shopLevel: 'restoreTheCascade', chapter: 13 });
    for (const id of ['doubleWatch', 'oldOrders']) {
      const snapshot = legacyChapter14Boards[id];
      assert.notEqual(snapshot, LEVELS[id]);
      assert.notEqual(snapshot.relayGroups, LEVELS[id].relayGroups);
      const expected = version === cloud.chapter14Version ? { ...snapshot, legacyScarabPair: true } : snapshot;
      assert.deepEqual(cloud.preparedAttemptLevel(id, version), expected);
      assert.equal(cloud.preparedAttemptLevel(id, cloud.contentVersion), LEVELS[id]);
      await scenario({ restoredVersion: version, lostResponse: true, shopLevel: id, chapter: 14 });
    }
  }
  assert.deepEqual(cloud.preparedAttemptLevel('restoreTheCascade', cloud.chapter14WaterfallVersion), legacyChapter14Boards.restoreTheCascade);
  assert.notEqual(legacyChapter14Boards.restoreTheCascade.currents, LEVELS.restoreTheCascade.currents);
  assert.equal(legacyChapter14Boards.doubleWatch.seed, 14706);
  assert.equal(legacyChapter14Boards.oldOrders.seed, 14908);
  for (const version of [cloud.chapter12Version, 'chapter-14-5']) {
    assert.equal(cloud.recoverableToolJournalVersion(version, 'oldOrders'), false);
    assert.throws(() => cloud.preparedAttemptLevel('oldOrders', version), /unsupported content version/);
  }
  await scenario({ restoredVersion: cloud.chapter14PairedVersion, lostResponse: true, shopLevel: 'twinBeacons', chapter: 11 });
  await scenario({ restoredVersion: null, lostResponse: false, shopLevel: 'restoreTheCascade', chapter: 13 });
  console.log('GameShell caller recovery passed for Chapter 12 and all three legacy Chapter 14 cohorts, including frozen boards, paired Scarabs, move caps, retained IDs, and single activation.');
})().catch(error => { console.error(error); process.exitCode = 1; });

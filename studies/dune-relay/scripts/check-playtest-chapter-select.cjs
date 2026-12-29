const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');

Module._extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
}).outputText, filename);

function playtestForBuild(enabled) {
  process.env.NEXT_PUBLIC_DUNE_PLAYTEST = enabled ? '1' : '0';
  delete require.cache[require.resolve('../src/game/playtestMode.ts')];
  delete require.cache[require.resolve('../src/game/playtestChapters.ts')];
  return require('../src/game/playtestChapters.ts');
}

const skyPoint = '?playtest=1&chapter=11';
const observatory = '?playtest=1&chapter=12';
const waterfall = '?playtest=1&chapter=13';
const gates = '?playtest=1&chapter=14';
const production = playtestForBuild(false).readPlaytestLaunch;
for (let number = 1; number <= 14; number++) assert.equal(production(`?playtest=1&chapter=${number}`), null);
assert.equal(production('?playtest=1'), null);

const { readPlaytestLaunch: launch, PLAYTEST_CHAPTERS, PLAYTEST_CHAPTER_INTROS, playtestLevelSave } = playtestForBuild(true);
const { LEVEL_ORDER, LEVELS, nextLevel } = require('../src/game/levels.ts');
const { GUEST_CAMPAIGN_KEY, PLAYTEST_KEY, CHAPTER_PLAYTEST_KEY, campaignArchiveKey, emptyArchive, readArchive, writeArchive, addAttempt, startAttempt, finishAttempt } = require('../src/game/playtest.ts');
const { createPuzzle } = require('../src/game/core.ts');
const { TUTORIAL_BY_LEVEL } = require('../src/game/tutorials.ts');
assert.equal(TUTORIAL_BY_LEVEL.stillLip, undefined);
assert.equal(TUTORIAL_BY_LEVEL.twinBolts?.id, 'andGate');
assert.equal(TUTORIAL_BY_LEVEL.eitherWatch?.id, 'orGate');
assert.equal(TUTORIAL_BY_LEVEL.balanceLock?.id, 'xorGate');
const { pendingKingdomPreview } = require('../src/game/kingdomPreview.ts');
const { CHAPTER_ARRIVALS, CHAPTER_FINALES } = require('../src/game/chapterFinales.ts');
const { SAVE_KEY, advanceChapterTransition, advanceSkyEnding, beginSkyJourney, completeLevel, normalizeSave, readSave, writeSave } = require('../src/game/save.ts');

assert.equal(launch('?chapter=11'), null);
assert.equal(launch('?playtest=0&chapter=12'), null);
assert.deepEqual(launch('?playtest=1&chapter=15'), { archiveKey: PLAYTEST_KEY, chapterSave: null });
const ordinary = launch('?playtest=1');
assert.deepEqual(ordinary, { archiveKey: PLAYTEST_KEY, chapterSave: null });
const { CHAPTERS } = require('../src/game/chapters.ts');
const starts = [
  ['oasis', 'pumpHouse'], ['caravan', 'caravanPennants'], ['gatehouse', 'gatehouseApproach'],
  ['farmland', 'seedStore'], ['town', 'marketArrival'], ['castle', 'castleReceivingDock'],
  ['river', 'riverBend'], ['collection', 'firstDew'], ['balloon', 'signalDrift'],
  ['raida', 'sharedSignal'], ['skyPoint', 'wingedSignal'], ['observatory', 'silentHoist'],
  ['waterfall', 'stillLip'], ['gatesOfMoloch', 'twinBolts'],
];
const readyFlags = [
  'gatehouseReady', 'farmlandReady', 'townReady', 'castleReady', 'riverReady', 'collectionReady',
  'balloonReady', 'raidaReady', 'skyPointReady', 'observatoryReady', 'waterfallReady', 'gatesOfMolochReady',
];
const endings = [
  'demoEnding', 'farmlandEnding', 'townEnding', 'castleEnding', 'riverEnding', 'collectionEnding',
  'balloonEnding', 'raidaEnding', 'skyPointEnding', 'observatoryEnding', 'waterfallEnding', 'gatesOfMolochEnding',
];
assert.equal(PLAYTEST_CHAPTERS.length, starts.length);
const introOverlays = ['start', 'wayfinder', 'gatewright', 'fieldkeeper', 'towncrier', 'quartermaster', 'skiff',
  'artificer', 'balloonGuide', 'raidaGuide', 'relayGuide', 'relayGuide', 'relayGuide', 'relayGuide'];
assert.deepEqual(PLAYTEST_CHAPTERS.map(chapter => PLAYTEST_CHAPTER_INTROS[chapter.region]), introOverlays);
assert.deepEqual(PLAYTEST_CHAPTERS.flatMap(chapter => chapter.levels), LEVEL_ORDER);
for (const [index, [region, firstLevel]] of starts.entries()) {
  const number = index + 1;
  const offset = index * 10;
  const chapter = PLAYTEST_CHAPTERS[index];
  assert.equal(chapter.number, number);
  assert.equal(chapter.region, region);
  assert.equal(chapter.title, CHAPTERS[region].title);
  assert.equal(chapter.firstLevel, firstLevel);
  assert.equal(chapter.levels.length, 10);
  assert.equal(chapter.levels.at(-1), CHAPTERS[region].endpoint);
  const direct = launch(`?playtest=1&chapter=${number}&companion=artificer`);
  const save = direct.chapterSave;
  assert.equal(direct.archiveKey, CHAPTER_PLAYTEST_KEY);
  assert.equal(save.region, region);
  assert.equal(save.transition, null);
  assert.equal(save.coins, 0);
  assert.equal(save.oasisTransition, number === 1 ? 'locked' : 'ready');
  assert.equal(save.activeCompanion, number >= 8 ? 'artificer' : number >= 6 ? 'keeper' : null);
  assert.deepEqual(save.completed, LEVEL_ORDER.slice(0, offset));
  assert.deepEqual(normalizeSave(save), save);
  assert.equal(nextLevel(save.completed), firstLevel);
  assert.equal(launch(`?chapter=${number}`), null);
  for (const [flagIndex, flag] of readyFlags.entries()) assert.equal(save[flag], number >= flagIndex + 3, flag);
  for (const [endingIndex, ending] of endings.entries()) assert.equal(save[ending], number >= endingIndex + 4 ? 'done' : 'locked', ending);
  for (const [levelIndex, level] of chapter.levels.entries()) {
    const replay = playtestLevelSave(level, 'gatewright', 83);
    assert.equal(replay.region, region);
    assert.equal(replay.transition, null);
    assert.equal(replay.coins, 83);
    assert.deepEqual(replay.completed, LEVEL_ORDER.slice(0, offset + levelIndex));
    assert.equal(nextLevel(replay.completed), level);
  }
}
assert.deepEqual(launch('?playtest=1&chapter=1').chapterSave.companions, []);
assert.equal(launch('?playtest=1&chapter=6&companion=__proto__').chapterSave.activeCompanion, 'keeper');
assert.equal(launch('?playtest=1&chapter=6&companion=fieldkeeper').chapterSave.activeCompanion, 'fieldkeeper');

const chapter11 = launch(skyPoint);
const chapter12 = launch(observatory + '&companion=wayfinder');
const chapter13 = launch(waterfall);
const chapter14 = launch(gates + '&companion=artificer');
for (const [chapter, region, first, prefix, companion] of [
  [chapter11, 'skyPoint', 'wingedSignal', 100, 'keeper'],
  [chapter12, 'observatory', 'silentHoist', 110, 'wayfinder'],
  [chapter13, 'waterfall', 'stillLip', 120, 'keeper'],
  [chapter14, 'gatesOfMoloch', 'twinBolts', 130, 'artificer'],
]) {
  assert.equal(chapter.archiveKey, CHAPTER_PLAYTEST_KEY);
  assert.equal(chapter.chapterSave.region, region);
  assert.deepEqual(chapter.chapterSave.completed, LEVEL_ORDER.slice(0, prefix));
  assert.equal(nextLevel(chapter.chapterSave.completed), first);
  assert.equal(chapter.chapterSave.activeCompanion, companion);
  assert.equal(chapter.chapterSave.coins, 0);
}
assert.equal(chapter11.chapterSave.observatoryReady, false);
assert.equal(chapter12.chapterSave.waterfallReady, false);
assert.equal(chapter13.chapterSave.observatoryEnding, 'done');
assert.equal(chapter13.chapterSave.waterfallReady, true);
assert.equal(chapter13.chapterSave.gatesOfMolochReady, false);
assert.equal(chapter14.chapterSave.waterfallEnding, 'done');
assert.equal(chapter14.chapterSave.gatesOfMolochReady, true);

for (const [region, arrival, finale] of [
  ['waterfall', 'waterfall-arrival', 'waterfall-gates-route'],
  ['gatesOfMoloch', 'gates-of-moloch-arrival', 'gates-lava-pool-passage'],
]) {
  assert.equal(CHAPTER_ARRIVALS[region].source, `/cinematics/${arrival}.mp4`);
  assert.equal(CHAPTER_ARRIVALS[region].poster, `/cinematics/${arrival}-poster.webp`);
  assert.equal(CHAPTER_FINALES[region].source, `/cinematics/${finale}.mp4`);
  assert.equal(CHAPTER_FINALES[region].poster, `/cinematics/${finale}-poster.webp`);
}

const acknowledged120 = normalizeSave({ ...chapter13.chapterSave, region: 'observatory', waterfallReady: false });
assert.equal(acknowledged120.completed.length, 120);
assert.equal(pendingKingdomPreview(acknowledged120), null);
let story = acknowledged120;
for (const [region, first, ending, endpoint, count] of [
  ['waterfall', 'stillLip', 'waterfallEnding', 'restoreTheCascade', 130],
  ['gatesOfMoloch', 'twinBolts', 'gatesOfMolochEnding', 'openTheLavaRoute', 140],
]) {
  story = beginSkyJourney(story, region);
  assert.equal(story.transition.stage, 'handoff');
  story = advanceChapterTransition(story, 'handoff', 'atlas');
  story = advanceChapterTransition(story, 'atlas', 'arrival');
  assert.equal(story.transition.to, region);
  let checkpoint;
  assert(writeSave(story, { setItem: (_, value) => { checkpoint = value; } }));
  story = readSave({ getItem: key => key === SAVE_KEY ? checkpoint : null });
  assert.equal(story.transition.stage, 'arrival');
  assert.equal(advanceChapterTransition(story, 'atlas', 'arrival'), story);
  story = advanceChapterTransition(story, 'arrival', 'ready');
  assert.equal(story.transition, null);
  assert.equal(story.region, region);
  assert.equal(story.activeCompanion, 'keeper');
  assert.equal(nextLevel(story.completed), first);
  for (const level of LEVEL_ORDER.slice(count - 10, count)) story = completeLevel(story, level, 4);
  assert.equal(story.completed.length, count);
  assert.equal(story[ending], 'film');
  assert.equal(completeLevel(story, endpoint, 999), story);
  assert.equal(pendingKingdomPreview(story), null);
  story = advanceSkyEnding(story, ending, 'film', 'thanks');
  assert.equal(pendingKingdomPreview(story), null);
  story = advanceSkyEnding(story, ending, 'thanks', 'done');
}
assert.equal(pendingKingdomPreview(story).id, 'lavaPool');
assert.equal(nextLevel(story.completed), null);
assert.equal(story.coins, 80);

const saved = new Map([
  [SAVE_KEY, 'untouched guest save'],
  [GUEST_CAMPAIGN_KEY, 'untouched guest stats'],
  [campaignArchiveKey('fixture-account'), 'untouched account stats'],
]);
const storage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
function storeAbandoned(key, levelId) {
  const level = LEVELS[levelId];
  const attempt = startAttempt(level, createPuzzle(level));
  const finished = finishAttempt(attempt, 'abandoned', 'chapter-select');
  writeArchive(addAttempt(readArchive(storage, key), finished), storage, key);
  return finished.id;
}
const replayId = storeAbandoned(ordinary.archiveKey, 'pumpHouse');
const ordinaryBefore = saved.get(PLAYTEST_KEY);
assert.deepEqual(readArchive(storage, chapter11.archiveKey), emptyArchive());
const chapter11Id = storeAbandoned(chapter11.archiveKey, 'wingedSignal');
assert.deepEqual(readArchive(storage, chapter12.archiveKey).attempts.map(record => record.id), [chapter11Id]);
const chapter12Id = storeAbandoned(chapter12.archiveKey, 'silentHoist');
const chapter13Id = storeAbandoned(chapter13.archiveKey, 'stillLip');
const chapter14Id = storeAbandoned(chapter14.archiveKey, 'twinBolts');
assert.deepEqual(readArchive(storage, launch(skyPoint).archiveKey).attempts.map(record => record.id), [chapter11Id, chapter12Id, chapter13Id, chapter14Id]);
assert.deepEqual(readArchive(storage, PLAYTEST_KEY).attempts.map(record => record.id), [replayId]);
assert.equal(saved.get(PLAYTEST_KEY), ordinaryBefore);
assert.equal(saved.get(SAVE_KEY), 'untouched guest save');
assert.equal(saved.get(GUEST_CAMPAIGN_KEY), 'untouched guest stats');
assert.equal(saved.get(campaignArchiveKey('fixture-account')), 'untouched account stats');
console.log('Chapter select checks passed: production and query gates, exact starting prefixes, and isolated chapter stats, durable 12–14 arrivals, ending acknowledgement, and the Lava Pool teaser.');

const shell = ts.createSourceFile('GameShell.tsx', fs.readFileSync(require.resolve('../src/game/GameShell.tsx'), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const component = shell.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'GameShell');
assert(component);
assert(component.getText(shell).includes('setOverlay(PLAYTEST_CHAPTER_INTROS[chapterSave.region])'));
const methods = ['loadStatsArchive', 'storeRecord', 'abandonRecord', 'persistTestWallet', 'persist', 'beginChapterReplaySession', 'replayLevel', 'launchPlaytestFinaleReplay'];
const callers = methods.map(name => {
  const fn = component.body.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert(fn, name);
  return fn.getText(shell);
}).join('\n');
const callerJs = ts.transpileModule(callers, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
const runShell = new Function('scope', `with (scope) { ${callerJs}; return { replayLevel, launchPlaytestFinaleReplay }; }`);
const { PLAYTEST_WALLET_KEY, writePlaytestWallet } = require('../src/game/playtest.ts');
const { isChapterFinalLevel } = require('../src/game/chapterReplay.ts');

for (const action of ['level', 'finale-level', 'film']) {
  const nextId = action === 'level' ? 'silentHoist' : 'openTheFallsRoute';
  const ordinaryAttempt = startAttempt(LEVELS.pumpHouse, createPuzzle(LEVELS.pumpHouse));
  const priorChapterAttempt = finishAttempt(startAttempt(LEVELS.stillLip, createPuzzle(LEVELS.stillLip)), 'lost', 'fixture');
  const testWallet = JSON.stringify({ version: 1, coins: 91 });
  const initial = new Map([
    [SAVE_KEY, 'unchanged guest save'],
    [GUEST_CAMPAIGN_KEY, 'unchanged guest archive'],
    [PLAYTEST_WALLET_KEY, testWallet],
  ]);
  const memory = { getItem: key => initial.get(key) ?? null, setItem: (key, value) => initial.set(key, value) };
  writeArchive(addAttempt(emptyArchive(), ordinaryAttempt), memory, PLAYTEST_KEY);
  writeArchive(addAttempt(emptyArchive(), priorChapterAttempt), memory, CHAPTER_PLAYTEST_KEY);
  const originalSave = playtestLevelSave('silentHoist', 'wayfinder', 91);
  let inventory = { tileBomb: 8 };
  let launched = null;
  let film = null;
  let soundUnlocks = 0;
  const scope = {
    sound: { current: { unlock() { soundUnlocks++; } } },
    playtest: true, CHAPTER_PLAYTEST_KEY, PLAYTEST_STARTING_INVENTORY: { tileBomb: 2, freeSwap: 2, jet: 1, flywheel: 1, prism: 1 },
    chapterPlaytest: { current: false }, directChapterIntro: { current: null }, chapterTutorials: { current: new Set(['stale']) }, chapterToolLessons: { current: new Set(['stale']) },
    archiveKey: { current: PLAYTEST_KEY }, archive: { current: addAttempt(emptyArchive(), ordinaryAttempt) },
    activeRecord: { current: ordinaryAttempt }, activeSince: { current: null }, recordPause() {},
    readArchive: (_, key) => readArchive(memory, key), writeArchive: (value, _, key) => writeArchive(value, memory, key),
    writePlaytestWallet: value => writePlaytestWallet(value, memory), finishAttempt, addAttempt,
    saveRef: { current: originalSave }, setSave() {}, cloudRef: { current: null }, cloudGeneration: { current: 0 },
    transitioning: { current: false }, launching: { current: false }, pendingAttempt: { current: null }, replaySession: { current: null },
    setReplayActive() {}, setVisitedRegion() {}, setMode() {}, setPuzzle() {}, setKeeperMet() {}, setSettings() {}, setAttempt() {}, setOverlay() {},
    setInventory: next => { inventory = next; }, playtestLevelSave,
    startLevel: id => { assert.equal(scope.archiveKey.current, CHAPTER_PLAYTEST_KEY); launched = id; },
    LEVELS, CHAPTER_FINALES, isChapterFinalLevel, replaySelection: nextId, chapterFinaleOrigin: { current: {} },
    replayToken: { current: 0 }, finaleReplayFinishing: { current: false }, finaleReplayRef: { current: null },
    transitionTo: fn => fn(), setFinaleReplay: session => { film = session; },
  };
  const api = runShell(scope);
  if (action === 'film') api.launchPlaytestFinaleReplay();
  else api.replayLevel(nextId, true);

  assert.equal(scope.chapterPlaytest.current, true);
  assert.equal(scope.archiveKey.current, CHAPTER_PLAYTEST_KEY);
  const oldRecords = readArchive(memory, PLAYTEST_KEY).attempts;
  assert.equal(oldRecords.length, 1);
  assert.equal(oldRecords[0].id, ordinaryAttempt.id);
  assert.equal(oldRecords[0].terminationReason, 'chapter-select-replay');
  assert.deepEqual(readArchive(memory, CHAPTER_PLAYTEST_KEY).attempts.map(record => record.id), [priorChapterAttempt.id]);
  assert.equal(initial.get(PLAYTEST_WALLET_KEY), testWallet);
  assert.equal(initial.get(SAVE_KEY), 'unchanged guest save');
  assert.equal(initial.get(GUEST_CAMPAIGN_KEY), 'unchanged guest archive');
  assert.deepEqual(inventory, scope.PLAYTEST_STARTING_INVENTORY);
  assert.equal(scope.saveRef.current.coins, 0);
  assert.equal(scope.saveRef.current.activeCompanion, 'wayfinder');
  if (action === 'film') {
    assert.equal(launched, null);
    assert.equal(film.region, 'observatory');
    assert.equal(soundUnlocks, 1);
    assert.deepEqual(scope.saveRef.current.completed, originalSave.completed);
  } else {
    assert.equal(film, null);
    assert.equal(launched, nextId);
    assert.equal(nextLevel(scope.saveRef.current.completed), nextId);
  }
}
console.log('Direct starts use their original introductions. Ordinary-to-chapter level, finale level and film actions isolated before launch.');

const onEventSource = component.body.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'onEvent');
assert(onEventSource);
const onEventJs = ts.transpileModule(onEventSource.getText(shell), { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
const mapEventFor = new Function('scope', `with (scope) { ${onEventJs}; return onEvent; }`);
function buttonHandler(label) {
  const matches = [];
  function walk(node) {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText(shell) === 'button'
      && node.children.some(child => ts.isJsxText(child) && child.getText(shell).trim() === label)) {
      const attribute = node.openingElement.attributes.properties.find(prop => prop.name?.getText(shell) === 'onClick');
      matches.push(attribute?.initializer.expression.getText(shell));
    }
    ts.forEachChild(node, walk);
  }
  walk(component);
  assert.equal(matches.length, 1, label);
  return new Function('scope', `with (scope) { return (${matches[0]}); }`);
}
const exploreMap = buttonHandler('Explore the map');
const beginChapter = buttonHandler('Begin the chapter →');
const eventCases = [
  [7, 'skiff', 'skiff'], [9, 'artificer', 'balloonGuide'], [10, 'raida', 'raidaGuide'],
  [11, 'raida', 'relayGuide'], [12, 'restorer', 'relayGuide'],
  [13, 'restorer', 'relayGuide'], [14, 'warden', 'relayGuide'],
];
const destinations = Object.fromEntries(PLAYTEST_CHAPTERS.slice(10).map(chapter => [chapter.region, { first: chapter.firstLevel }]));
for (const [number, event, guide] of eventCases) {
  const { chapterSave: save } = launch(`?playtest=1&chapter=${number}`);
  const region = save.region;
  let overlay = PLAYTEST_CHAPTER_INTROS[region];
  let launchedLevel = null;
  const context = {
    LEVELS, nextLevel, NEW_DESTINATIONS: destinations, isNewDestination: candidate => Object.hasOwn(destinations, candidate),
    directChapterIntro: { current: region }, displayRegion: region, relayRegion: region,
    transitioning: { current: false }, saveRef: { current: save }, mapPositions: { current: {} }, sound: { current: null },
    companionVisits: { current: { [region]: 0 } }, lastCompanionLine: { current: {} },
    selectCompanionLine: () => ({ id: 'follow-up' }), setCompanionLine() {},
    setOverlay: next => { overlay = next; },
    startLevel: next => { launchedLevel = next; },
  };
  const onMapEvent = mapEventFor(context);
  if (number >= 11) exploreMap(context)();
  else overlay = null; // Return to the map before winning the first board.
  assert.equal(overlay, null);
  onMapEvent({ type: event });
  assert.equal(overlay, guide, `Chapter ${number}: guide can reopen before the first win`);
  if (number >= 11) {
    beginChapter(context)();
    assert.equal(launchedLevel, PLAYTEST_CHAPTERS[number - 1].firstLevel);
  }
  context.saveRef.current = completeLevel(save, nextLevel(save.completed), 0);
  onMapEvent({ type: event });
  assert.equal(overlay, 'companionChat', `Chapter ${number}: won first board, guide moves on`);
}
console.log('Map guide regression passed: earlier hidden stops and all four Explore → guide → first-board paths.');

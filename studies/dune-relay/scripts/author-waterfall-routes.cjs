const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require('typescript');
require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, esModuleInterop: true },
  }).outputText, filename);

const { createPuzzle, isSpecial, playTurn } = require('../src/game/core.ts');
const { castleLevelForCompanion, companionSnapshot } = require('../src/game/companionAbilities.ts');
const { WATERFALL_LEVEL_ORDER, WATERFALL_LEVELS } = require('../src/game/waterfallLevels.ts');

const companions = ['keeper', 'wayfinder', 'gatewright', 'fieldkeeper', 'towncrier', 'artificer'];
const alternateFirstTurn = {
  splitChute: ['keeper', 'towncrier'],
  saltCurtain: ['gatewright', 'artificer'],
  counterweightRun: ['artificer'],
  lowerRace: ['gatewright', 'artificer'],
};
const code = ({row, col}) => 11 + row * 10 + col;
const depth = state => state.board.reduce((sum, row, index) =>
  sum + index * row.filter(tile => tile?.kind === 'crate').length, 0);

function withCompanion(level, companion) {
  return companion ? castleLevelForCompanion(level, companionSnapshot(companion))
    : { ...level, keeperTarget: Number.MAX_SAFE_INTEGER };
}

function score(previous, turn) {
  const next = turn.state;
  const weights = { crate: 180, crust: 60, seedpod: 90 };
  const progress = Object.keys(previous.goals).reduce((sum, goal) =>
    sum + (previous.goals[goal] - next.goals[goal]) * (weights[goal] || 10), 0);
  return progress + 100 * next.relays.filter(relay => relay.open).length
    + 15 * (depth(next) - depth(previous)) + 20 * turn.stats.seedpodHits
    + 10 * turn.stats.saltHits + 12 * turn.powersCreated.length + 10 * turn.keeperJets.length
    + turn.stats.tilesCleared;
}

function witness(level, companion, banScarab = false, offset = 0) {
  let state = createPuzzle(withCompanion(level, companion));
  const commands = [];
  while (state.status === 'playing') {
    const options = [];
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 9; col++) {
        const from = {row, col};
        const tile = state.board[row][col];
        if (!tile || ['crate', 'seedpod'].includes(tile.kind)) continue;
        const destinations = [{row, col: col + 1}, {row: row + 1, col}, ...(isSpecial(tile) ? [from] : [])];
        for (const to of destinations) {
          if (!state.board[to.row]?.[to.col]) continue;
          const turn = playTurn(state, from, to);
          if (!turn.valid || turn.shuffled || (banScarab && turn.stats.powersActivated.scarab)) continue;
          options.push({turn, command: code(from) * 100 + code(to), score: score(state, turn)});
        }
      }
    }
    options.sort((a, b) => b.score - a.score);
    const selected = options[commands.length ? 0 : offset];
    if (!selected) return null;
    commands.push(selected.command);
    state = selected.turn.state;
  }
  return state.status === 'won' ? commands.join(' ') : null;
}

module.exports = { companions, withCompanion, witness };

if (require.main === module) {
  const fixtures = {};
  for (const id of WATERFALL_LEVEL_ORDER) {
    const level = WATERFALL_LEVELS[id];
    const standard = {}, noScarab = {};
    for (const companion of companions) {
      standard[companion] = witness(level, companion);
      const offset = Number(alternateFirstTurn[id]?.includes(companion) ?? false);
      noScarab[companion] = witness(level, companion, true, offset);
      assert(standard[companion] && noScarab[companion], `${id}/${companion}`);
    }
    const noGrants = witness(level, null, true, id === 'restoreTheCascade' ? 1 : 0);
    assert(noGrants, `${id}/no grants`);
    fixtures[id] = {standard, noScarab, noGrants};
  }
  console.log(JSON.stringify(fixtures, null, 2));
}

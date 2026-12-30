const fs = require('node:fs');
const ts = require('typescript');
require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, esModuleInterop: true },
  }).outputText, filename);
const { createPuzzle, isSpecial, playTurn } = require('../src/game/core.ts');
const { castleLevelForCompanion, companionSnapshot } = require('../src/game/companionAbilities.ts');
const { MOUNT_CARGO_BOARDS } = require('../src/game/mountCargoBoards.ts');
const companions = ['keeper', 'wayfinder', 'gatewright', 'fieldkeeper', 'towncrier', 'artificer'];
const withCompanion = (level, companion) => companion
  ? castleLevelForCompanion(level, companionSnapshot(companion))
  : { ...level, keeperTarget: Number.MAX_SAFE_INTEGER };
const code = ({row, col}) => (row + 1) * 10 + col + 1;
const depth = state => state.board.reduce((sum, row, index) =>
  sum + index * row.filter(tile => tile?.kind === 'crate').length, 0);
function score(state, turn, noScarab) {
  const next = turn.state;
  const goalWeight = { crate: 210, crust: 65 };
  const progress = Object.keys(state.goals).reduce((sum, key) =>
    sum + (state.goals[key] - next.goals[key]) * (goalWeight[key] ?? 10), 0);
  const relayScore = ({ relays = [] }) => relays.reduce((sum, relay) =>
    sum + (relay.open ? 104 : 0) + 45 * relay.lit.filter(Boolean).length, 0);
  const bankScore = (next.mountStage?.activeBank ?? 0) - (state.mountStage?.activeBank ?? 0);
  return progress + relayScore(next) - relayScore(state) + 320 * bankScore
    + 15 * (depth(next) - depth(state)) + 10 * turn.stats.saltHits
    + 13 * turn.powersCreated.filter(({power}) => !noScarab || power !== "scarab").length
    + 10 * turn.keeperJets.length + turn.stats.tilesCleared;
}
function options(state, noScarab) {
  const result = [];
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      const from = {row, col}, tile = state.board[row][col];
      if (!tile || ['crate', 'seedpod'].includes(tile.kind)) continue;
      for (const to of [{row, col: col + 1}, {row: row + 1, col}, ...(isSpecial(tile) ? [from] : [])]) {
        if (!state.board[to.row]?.[to.col]) continue;
        const turn = playTurn(state, from, to);
        if (!turn.valid || turn.shuffled || (noScarab && turn.stats.powersActivated.scarab)) continue;
        result.push({turn, command: code(from) * 100 + code(to), value: score(state, turn, noScarab)});
      }
    }
  }
  return result.sort((a, b) => b.value - a.value);
}
function witness(level, companion, noScarab = false, firstChoice = 0, variation = 0) {
  let state = createPuzzle(withCompanion(level, companion));
  const commands = [];
  while (state.status === 'playing') {
    const ranked = options(state, noScarab);
    const perturb = variation && commands.length >= 2 && (commands.length + variation) % (3 + variation % 4) === 0;
    const choose = commands.length ? (perturb ? 1 + (variation % 2) : 0) : firstChoice;
    const chosen = ranked[choose] ?? (commands.length ? ranked[0] : undefined);
    if (!chosen) return null;
    commands.push(chosen.command);
    state = chosen.turn.state;
  }
  return state.status === 'won' ? commands.join(' ') : null;
}
if (require.main === module) {
  const fixtures = {};
  for (const [id, level] of Object.entries(MOUNT_CARGO_BOARDS)) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(id)) continue;
    console.error(`Authoring ${id}`);
    const standard = {}, noScarab = {};
    const find = (companion, ban) => {
      for (let trial = 0; trial < 32; trial++) {
        const route = witness(level, companion, ban, trial % 4, Math.floor(trial / 4));
        if (route) return route;
      }
      return null;
    };
    for (const companion of companions) {
      standard[companion] = find(companion, false);
      noScarab[companion] = find(companion, true);
      console.error(companion, standard[companion]?.split(" ").length ?? null, noScarab[companion]?.split(" ").length ?? null);
    }
    fixtures[id] = { standard, noScarab, noGrants: find(null, true) };
  }
  console.log(JSON.stringify(fixtures, null, 2));
}
module.exports = { companions, withCompanion, witness, options };

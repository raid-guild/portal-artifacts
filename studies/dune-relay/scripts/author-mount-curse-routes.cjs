const fs = require('node:fs');
const { options, withCompanion } = require('./author-mount-cargo-routes.cjs');
const { LEVELS } = require('../src/game/levels.ts');
const { createPuzzle, playTurn } = require('../src/game/core.ts');
const path = require('node:path');
const { mountCell } = require('../src/game/mountMolochBoard.ts');
const source = require('./fixtures/mount-mark-winning-routes.json');
const destination = path.join(__dirname,'fixtures/mount-curse-winning-routes.json');
const results = fs.existsSync(destination) ? JSON.parse(fs.readFileSync(destination)) : {};
const execute = (state, command) => playTurn(state,mountCell(+command.slice(0,2)),mountCell(+command.slice(2)));
function witness(level, companion, old, preserveFirst) {
  const initial = createPuzzle(withCompanion(level, companion === 'none' ? null : companion));
  const prefixes = [[initial, []]];
  let state = initial;
  for (const command of old.moves.split(' ')) {
    const turn = execute(state,command);
    if (!turn.valid || turn.shuffled || state.status !== 'playing') break;
    prefixes.push([turn.state,[...prefixes.at(-1)[1],command]]);
    state = turn.state;
  }
  if (state.status === 'won') return {moves:prefixes.at(-1)[1].join(' '),remaining:state.moves};
  for (let attempt=0; attempt<96; attempt++) {
    const index = Math.max(preserveFirst ? 1 : 0, (attempt % 4 === 3 ? 0 : Math.max(0, prefixes.length - 1 - (attempt % 4) * 4 - Math.floor(attempt / 16))));
    if (!prefixes[index]) return null;
    const [start,prefix] = prefixes[index];
    state = start;
    const route = [...prefix];
    while(state.status === 'playing') {
      const ranked=options(state,false);
      if (!ranked.length) break;
      const perturb=attempt>0 && (route.length + attempt) % (2 + attempt % 5) === 0;
      const choice=ranked[perturb ? 1 + (attempt % 3) : 0] ?? ranked[0];
      route.push(String(choice.command)); state=choice.turn.state;
    }
    if (state.status === 'won') return {moves:route.join(' '),remaining:state.moves};
  }
  return null;
}
for (const [name, routes] of Object.entries(source)) {
  if (process.argv.length>2 && !process.argv.slice(2).includes(name)) continue;
  const level=LEVELS[name === 'lastEmberRecovery' ? 'lastEmber' : name];
  results[name] ??= {};
  for (const [companion, route] of Object.entries(routes)) {
    if (results[name][companion]) continue;
    const found=witness(level,companion,route,name === 'lastEmberRecovery');
    results[name][companion]=found;
    fs.writeFileSync(destination,JSON.stringify(results,null,2)+'\n');
    console.log(name,companion,found?.remaining ?? 'MISSING');
  }
}

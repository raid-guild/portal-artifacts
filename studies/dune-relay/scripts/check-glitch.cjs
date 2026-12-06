const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
Module._extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
const { createPuzzle, playTurn, resolveAction } = require('../src/game/core.ts');
const { GLITCH_LEVEL } = require('../src/game/experiments/glitch.ts');
const route = require('./fixtures/glitch-winning-route.json');
const cell = (row, col) => ({ row, col });
const marked = puzzle => puzzle.board.flat().filter(tile => tile?.glitchCountdown);
const allSwaps = puzzle => {
  const turns = [];
  for (let row = 0; row < 9; row++) for (let col = 0; col < 9; col++) for (const [dr, dc] of [[0, 1], [1, 0]]) {
    const to = cell(row + dr, col + dc);
    if (to.row >= 9 || to.col >= 9) continue;
    const turn = playTurn(puzzle, cell(row, col), to);
    if (turn.valid) turns.push({ turn, from: cell(row, col), to });
  }
  return turns;
};
const untouched = createPuzzle(GLITCH_LEVEL);
assert.equal(untouched.goals.glitch, 8);
assert.equal(marked(untouched).length, 8);
assert(marked(untouched).every(tile => (tile.kind === 'water' || tile.kind === 'leaf') && tile.glitchCountdown === 3 && tile.glitchAlternate !== tile.kind));
const before = JSON.stringify(untouched);
const invalid = playTurn(untouched, cell(0, 0), cell(3, 3));
assert.equal(invalid.valid, false);
assert.equal(invalid.state, untouched);
assert.equal(JSON.stringify(untouched), before);
let puzzle = untouched;
for (const countdown of [2, 1, 3]) {
  const choice = allSwaps(puzzle).find(({ turn }) => turn.state.goals.glitch === 8);
  assert(choice, 'a non-clearing paid swap should be possible');
  const previous = puzzle;
  const previousSnapshot = JSON.stringify(previous);
  const originalKinds = new Map(marked(previous).map(tile => [tile.id, tile.kind]));
  puzzle = choice.turn.state;
  assert.equal(JSON.stringify(previous), previousSnapshot, 'previous state is immutable');
  assert.equal(marked(puzzle).length, 8);
  assert(marked(puzzle).every(tile => tile.glitchCountdown === countdown));
  assert.equal(choice.turn.steps.filter(step => step.kind === 'glitch').length, 1, 'only one tick per cascade');
  if (countdown === 3) {
    assert.equal(choice.turn.steps.find(step => step.kind === 'glitch').glitchTransformed.length, 8);
    assert(marked(puzzle).every(tile => tile.kind !== originalKinds.get(tile.id)));
  } else assert.equal(choice.turn.steps.find(step => step.kind === 'glitch').glitchTransformed.length, 0);
}
const free = resolveAction(untouched, { kind: 'freeSwap', from: cell(0, 0), to: cell(0, 1) });
assert(free.valid);
assert.equal(free.state.moves, untouched.moves);
assert.equal(free.steps.some(step => step.kind === 'glitch'), false);
const originalId = untouched.board[0][0].id;
if (free.state.board.flat().some(tile => tile?.id === originalId)) assert.equal(free.state.board.flat().find(tile => tile?.id === originalId).glitchCountdown, 3, 'marker follows tile identity');
const bomb = resolveAction(untouched, { kind: 'tileBomb', target: cell(0, 0) });
assert(bomb.valid);
assert.equal(bomb.state.moves, untouched.moves);
assert.equal(bomb.state.goals.glitch, 7);
assert.equal(bomb.steps.some(step => step.kind === 'glitch'), false);
assert(bomb.steps.some(step => step.collections?.some(credit => credit.kind === 'glitch')));
const base = () => {
  const state = createPuzzle(GLITCH_LEVEL);
  state.board = Array.from({ length: 9 }, (_, row) => Array.from({ length: 9 }, (_, col) => ({ id: row * 9 + col + 1, kind: state.symbols[(row * 2 + col) % state.symbols.length] })));
  state.goals.glitch = 1;
  return state;
};
const creation = base();
for (const col of [3, 4, 5]) creation.board[4][col].kind = 'water';
creation.board[4][6].kind = 'gear'; creation.board[4][7].kind = 'gear';
creation.board[3][6].kind = 'water'; creation.board[3][6].glitchAlternate = 'leaf'; creation.board[3][6].glitchCountdown = 3;
const made = playTurn(creation, cell(3, 6), cell(4, 6));
assert(made.valid);
assert.equal(made.state.goals.glitch, 0, 'power creation stabilizes its protected origin');
assert(made.steps.some(step => step.kind === 'clear' && step.collections?.some(credit => credit.kind === 'glitch')));
assert(made.state.board.flat().every(tile => !tile?.glitchCountdown));
assert.equal(creation.board[3][6].glitchCountdown, 3, 'power creation leaves input immutable');
const conversion = base();
conversion.board[4][3] = { id: 200, kind: 'water', power: 'prism' };
conversion.board[4][4] = { id: 201, kind: 'leaf', jet: 'row' };
conversion.board[0][2] = { id: 202, kind: 'leaf', glitchAlternate: 'water', glitchCountdown: 3 };
const converted = playTurn(conversion, cell(4, 3), cell(4, 4));
assert(converted.valid);
assert.equal(converted.state.goals.glitch, 0, 'Prism conversion stabilizes marked tile');
assert(converted.steps.some(step => step.kind === 'convert' && step.collections?.some(credit => credit.kind === 'glitch')));
assert.equal(conversion.board[0][2].glitchCountdown, 3);
assert.throws(() => createPuzzle({ ...GLITCH_LEVEL, glitches: [cell(0, 0)] }), /Glitch goal/);
assert.throws(() => createPuzzle({ ...GLITCH_LEVEL, glitches: [...GLITCH_LEVEL.glitches.slice(0, 7), cell(1, 2)] }), /Invalid glitch tile/);
let campaign = createPuzzle(GLITCH_LEVEL), toggles = 0;
for (const [from, to] of route) {
  const turn = playTurn(campaign, from, to);
  assert(turn.valid, 'authored route contains only legal moves');
  toggles += turn.steps.filter(step => step.kind === 'glitch' && step.glitchTransformed?.length).length;
  campaign = turn.state;
}
assert.equal(campaign.status, 'won');
assert.equal(campaign.goals.glitch, 0);
assert(toggles >= 2, 'the route experiences repeat toggles');
console.log('Glitch core checks passed.');

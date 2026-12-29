const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, filename);

const { createRelayTerrain, isClosedRelayGate, relayCableLayout } = require('../src/game/experiments/relayTerrain.ts');
const { createPuzzle, playTurn } = require('../src/game/core.ts');
const { CHAPTER_12_OPENING_LEVELS, CROSSED_RELAY_LEVEL, RELAY_LEVEL, SIX_RELAY_LEVEL } = require('../src/game/experiments/relay.ts');

const gateModule = require.resolve('../src/game/playtestMode.ts');
for (const buildFlag of ['0', '1']) {
  process.env.NEXT_PUBLIC_DUNE_PLAYTEST = buildFlag;
  delete require.cache[gateModule];
  const { isPlaytestMode } = require(gateModule);
  assert.equal(isPlaytestMode(''), false);
  assert.equal(isPlaytestMode('?playtest=0'), false);
  assert.equal(isPlaytestMode('?playtest=1'), buildFlag === '1');
}

function mockGraphics() {
  const operations = [];
  const graphics = { operations };
  for (const method of ['fillStyle', 'fillCircle', 'lineStyle', 'strokeCircle', 'fillTriangle',
    'setPosition', 'setDepth', 'lineBetween', 'clear', 'setVisible', 'fillRoundedRect',
    'setAlpha', 'strokeRoundedRect', 'fillRect', 'strokeRect', 'strokeTriangle']) {
    graphics[method] = (...args) => {
      operations.push([method, ...args]);
      return graphics;
    };
  }
  return graphics;
}

const center = ({ row, col }) => ({ x: col * 50 + 25, y: row * 50 + 25 });

const currentPaint = ({ operations }) => operations.slice(operations.findLastIndex(([method]) => method === 'clear'));

function setup(relay, layout = relayCableLayout([relay], center)[0]) {
  const layers = [];
  const phases = [];
  const terrain = createRelayTerrain({
    add: { graphics() {
      const layer = mockGraphics();
      layers.push(layer);
      return layer;
    } },
  }, { add(children) {
    assert.deepEqual(children, layers.slice(0, 3), 'cable, mount and shutter share the board layer');
  } }, relay, center, phase => phases.push(phase), layout);
  return { terrain, layers, phases };
}

async function main() {
  const puzzle = createPuzzle(RELAY_LEVEL);
  const turn = playTurn(puzzle, ...RELAY_LEVEL.opening);
  const opening = turn.steps.find(step => step.relaysOpened);
  const fall = turn.steps[turn.steps.indexOf(opening) + 1];
  assert.equal(fall.kind, 'fall');
  assert(isClosedRelayGate(puzzle.relays, puzzle.relays[0].gate));
  assert(!isClosedRelayGate(puzzle.relays, puzzle.relays[0].switch));
  assert(!isClosedRelayGate(opening.relays, opening.relays[0].gate));

  for (const short of [false, true]) {
    const { terrain, layers, phases } = setup(puzzle.relays[0]);
    const [, , shutter, badges, highlight] = layers;
    assert.deepEqual(phases, ['closed']);
    assert.deepEqual(shutter.operations.at(-1), ['setVisible', true]);
    assert.equal(badges.operations.filter(([method]) => method === 'strokeCircle').length, 1);
    assert.equal(badges.operations.filter(([method]) => method === 'strokeRoundedRect').length, 1);

    const waits = [], tweens = [];
    const pending = [];
    const playing = terrain.open(short,
      duration => new Promise(resolve => { waits.push(duration); pending.push(resolve); }),
      (target, config) => new Promise(resolve => { tweens.push([target, config]); pending.push(resolve); }),
      () => true);
    assert.deepEqual(phases, ['closed', 'pulse']);
    assert.deepEqual(shutter.operations.at(-1), ['setVisible', true]);
    if (!short) {
      const [progress, config] = tweens[0];
      progress.distance = 33;
      config.onUpdate();
      assert(highlight.operations.some(([method]) => method === 'fillCircle'), 'moving pulse paints sparks along the wire');
    }
    pending.shift()();
    await Promise.resolve();
    assert.deepEqual(phases, ['closed', 'pulse', 'retracting']);
    if (short) {
      assert.deepEqual(waits, [105, 85]);
      assert.equal(tweens.length, 0);
      assert.deepEqual(shutter.operations.at(-1), ['setVisible', false]);
    } else {
      assert.deepEqual(waits, []);
      assert.equal(typeof tweens[0][1].onUpdate, "function");
      assert.equal(tweens[1][0], shutter);
      assert.equal(tweens[1][1].scaleY, 0.05);
    }
    pending.shift()();
    await playing;
    assert.deepEqual(phases, ['closed', 'pulse', 'retracting', 'open']);
    assert.deepEqual(shutter.operations.at(-1), ['setVisible', false]);
    assert.deepEqual(highlight.operations.at(-1), ['clear']);
    const visibleBadges = currentPaint(badges);
    assert.equal(visibleBadges.filter(([method, color]) => method === 'fillStyle' && color === 0xffdf93).length, 2,
      'both endpoints stay filled after opening');
    assert(visibleBadges.some(([method, width, color]) => method === 'lineStyle' && width === 1.7 && color === 0x222c32),
      'open endpoints retain checkmarks');
  }

  const reopened = setup(opening.relays[0]);
  assert.deepEqual(reopened.phases, ['open']);
  assert.deepEqual(reopened.layers[2].operations.at(-1), ['setVisible', false]);

  const interrupted = setup(puzzle.relays[0]);
  const settled = () => Promise.resolve();
  await interrupted.terrain.open(true, settled, settled, () => false);
  assert.deepEqual(interrupted.phases, ['closed', 'pulse'], 'a disposed scene cannot announce a gate release');

  const links = createPuzzle(CROSSED_RELAY_LEVEL).relays;
  const layouts = relayCableLayout(links, center);
  assert.deepEqual(layouts.map(layout => layout.crossings.map(crossing => crossing.upper)), [[false], [true, false], [true]]);
  const freshViews = links.map((relay, index) => setup(relay, layouts[index]));

  function strokes(layer) {
    const operations = layer.operations;
    const start = operations.findLastIndex(([method]) => method === 'clear') + 1;
    let width = 0;
    const result = [];
    for (const [method, left, top, right, bottom] of operations.slice(start)) {
      if (method === 'lineStyle') width = left;
      if (method === 'lineBetween') result.push({ width, left, top, right, bottom });
    }
    return result;
  }

  function verifyCrossings(cables = layouts, views = freshViews) {
    for (const [lower, cable] of cables.entries()) for (const { point: { x, y }, upper: overpass } of cable.crossings) {
      if (overpass) continue;
      const upper = cables.map((other, index) => ({ index, crossing: other.crossings.some(
        crossing => crossing.upper && crossing.point.x === x && crossing.point.y === y,
      ) })).filter(match => match.crossing);
      assert.equal(upper.length, 1, 'exactly one wire crosses over each gap');
      const lowerStrokes = strokes(views[lower].layers[0]).filter(line => line.left === x && line.right === x);
      const upperStrokes = strokes(views[upper[0].index].layers[0]).filter(line => line.top === y && line.bottom === y
        && Math.min(line.left, line.right) < x && Math.max(line.left, line.right) > x);
      assert(upperStrokes.some(line => line.width <= 2.5), 'the upper wire crosses uninterrupted');
      assert(lowerStrokes.some(line => line.top < y) && lowerStrokes.some(line => line.top > y));
      const upperRadius = Math.max(...upperStrokes.map(line => line.width)) / 2;
      for (const line of lowerStrokes) {
        const top = Math.min(line.top, line.bottom), bottom = Math.max(line.top, line.bottom);
        assert(top > y || bottom < y, 'all lower traces, including the dark underlay, leave a gap');
        const clearance = Math.min(Math.abs(top - y), Math.abs(bottom - y)) - upperRadius - line.width / 2;
        assert(clearance * (40 / 50) >= 4, 'at 40px per tile, stroke edges leave at least 4px of clearance');
      }
    }
  }
  verifyCrossings();
  function verifySolidStyle(circuit, open) {
    const cable = freshViews[circuit].layers[0];
    const start = cable.operations.findLastIndex(([method]) => method === 'clear') + 1;
    const operations = cable.operations.slice(start);
    const cableStyle = operations.filter(([method]) => method === 'lineStyle').map(([, ...args]) => args);
    assert.deepEqual(cableStyle, open
      ? [[5, 0x222c32, 0.95], [5, 0xffdf93, 0.24], [2.5, 0xffdf93, 1]]
      : [[4, 0x222c32, 0.95], [1.7, 0xaaa18d, 0.78]]);
    const { wire, crossings } = layouts[circuit];
    const continuousSegments = wire.length - 1 + crossings.filter(crossing => !crossing.upper).length;
    assert.equal(strokes(cable).length, cableStyle.length * continuousSegments,
      'only the underpasses interrupt the solid strokes');
  }
  freshViews.forEach((_, index) => verifySolidStyle(index, false));

  const promises = freshViews.slice(0, 2).map(view => view.terrain.open(true, settled, settled, () => true));
  assert.deepEqual(freshViews.map(view => view.phases.at(-1)), ['pulse', 'pulse', 'closed']);
  await Promise.all(promises);
  assert.deepEqual(freshViews.map(view => view.phases.at(-1)), ['open', 'open', 'closed']);
  verifyCrossings();
  freshViews.slice(0, 2).forEach(view => {
    assert(view.layers[0].operations.some(([name, width, , alpha]) => name === 'lineStyle' && width === 5 && alpha === 0.24),
      'opened cables retain the energized line after highlights clear');
    assert.deepEqual(view.layers[2].operations.at(-1), ['setVisible', false]);
  });
  await freshViews[2].terrain.open(true, settled, settled, () => true);
  verifyCrossings();
  freshViews.forEach((_, index) => verifySolidStyle(index, true));
  const retry = createPuzzle(CROSSED_RELAY_LEVEL).relays.map((relay, index) => setup(relay, layouts[index]));
  assert.deepEqual(retry.map(view => view.phases[0]), ['closed', 'closed', 'closed']);
  const six = createPuzzle(SIX_RELAY_LEVEL).relays;
  const sixCables = relayCableLayout(six, center);
  const sixViews = six.map((relay, index) => setup(relay, sixCables[index]));
  const lowerCrossings = sixCables.flatMap(cable => cable.crossings.filter(crossing => !crossing.upper));
  const crossingPoints = lowerCrossings.map(({ point }) => point);
  assert.deepEqual(crossingPoints, [{ x: 50, y: 150 }, { x: 100, y: 200 }, { x: 400, y: 150 }, { x: 400, y: 200 }]);
  const sockets = sixCables.flatMap(cable => [cable.wire[0], cable.wire.at(-1)]);
  for (const [index, point] of crossingPoints.entries()) {
    assert(crossingPoints.slice(index + 1).every(other => Math.hypot(point.x - other.x, point.y - other.y) * (40 / 50) >= 40));
    assert(sockets.every(socket => (Math.hypot(point.x - socket.x, point.y - socket.y) - 11) * (40 / 50) >= 3));
  }
  verifyCrossings(sixCables, sixViews);
  for (const [index, view] of sixViews.entries()) {
    const wire = sixCables[index].wire;
    const source = wire[0], socket = wire.at(-1);
    assert.deepEqual(currentPaint(view.layers[3]), [
      ['clear'],
      ['fillStyle', 0x222c32], ['lineStyle', 1.5, 0xaaa18d],
      ['fillCircle', source.x, source.y, 10], ['strokeCircle', source.x, source.y, 10],
      ['fillStyle', 0x222c32], ['lineStyle', 1.5, 0xaaa18d],
      ['fillRoundedRect', socket.x - 9, socket.y - 9, 18, 18, 3],
      ['strokeRoundedRect', socket.x - 9, socket.y - 9, 18, 18, 3],
    ], 'all six dormant switches and all six dormant gates use the same respective shape and style');
  }
  const activate = index => sixViews[index].terrain.open(true, settled, settled, () => true);
  await Promise.all([activate(1), activate(3), activate(5)]);
  assert.deepEqual(sixViews.map(view => view.phases.at(-1)), ['closed', 'open', 'closed', 'open', 'closed', 'open']);
  verifyCrossings(sixCables, sixViews);
  await Promise.all([activate(0), activate(2), activate(4)]);
  assert(sixViews.every(view => view.phases.at(-1) === 'open'));
  verifyCrossings(sixCables, sixViews);
  for (const [index, board] of CHAPTER_12_OPENING_LEVELS.entries()) {
    const { relays } = createPuzzle(board);
    const openingCables = relayCableLayout(relays, center);
    const views = relays.map((relay, link) => setup(relay, openingCables[link]));
    assert.equal(openingCables.flatMap(cable => cable.crossings.filter(crossing => !crossing.upper)).length, index);
    verifyCrossings(openingCables, views);
    await Promise.all(views.map(view => view.terrain.open(true, settled, settled, () => true)));
    assert(views.every(view => view.phases.at(-1) === 'open'));
    verifyCrossings(openingCables, views);
  }
  console.log('Relay presentation checks passed: gating, 40px overpasses on Six circuits and 0/1/2 crossings on the Chapter 12 opening boards, uniform switch and gate endpoints, persistent activation, reduced motion, parallel release and retry.');
}

main().catch(error => { console.error(error); process.exitCode = 1; });

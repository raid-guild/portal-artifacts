const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require('node:module')._extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, filename);

const { createGroupedRelayTerrain, groupedRelayCableLayout } = require('../src/game/experiments/groupedRelayTerrain.ts');
const { GATES_OF_MOLOCH_LEVELS } = require('../src/game/gatesOfMolochLevels.ts');
const { createPuzzle } = require('../src/game/core.ts');
const { dormant, energized } = require('../src/game/experiments/relayTerrain.ts');
const center = ({ row, col }) => ({ x: col * 50 + 25, y: row * 50 + 25 });

function relay(mode, gate, inputs, lit = inputs.map(() => false), open = false) {
  return { mode, gate, inputs, switch: inputs[0], lit, open };
}

function paintFixture(initial) {
  const layers = [];
  const phase = [];
  const [layout] = groupedRelayCableLayout([initial], center);
  const terrain = createGroupedRelayTerrain({ add: { graphics() {
    const layer = { operations: [], clear() { layer.operations.length = 0; return layer; } };
    for (const method of ['setDepth', 'lineStyle', 'lineBetween', 'fillStyle', 'fillCircle', 'strokeCircle',
      'fillRoundedRect', 'strokeRoundedRect', 'fillRect']) {
      layer[method] = (...values) => { layer.operations.push([method, ...values]); return layer; };
    }
    layers.push(layer);
    return layer;
  } } }, { add(art) { assert.equal(art, layers[0]); } }, initial, center, state => phase.push(state), layout);

  const hardware = layers[1];
  assert.equal(hardware.operations.filter(([method]) => method === 'strokeRoundedRect').length, 1);
  const shutterPresent = () => hardware.operations.some(([method]) => method === 'fillRect');
  return { terrain, layers, phase, hardware, shutterPresent };
}

async function main() {
  const gate = { row: 3, col: 5 };
  const inputs = [{ row: 1, col: 2 }, { row: 5, col: 0 }];
  const third = { row: 0, col: 6 };
  const failTween = () => assert.fail('Reduced motion should paint synchronously');
  const alive = () => true;
  for (const terminals of [inputs, [...inputs, third]]) {
    const and = relay('and', gate, terminals);
    const view = paintFixture(and);
    const before = view.hardware.operations.filter(([method, , , , height]) => method === 'fillRoundedRect' && height === 5);
    const partial = view.terrain.update({ ...and, lit: terminals.map((_, i) => i === 0) }, [0], true, failTween, alive);
    const after = view.hardware.operations.filter(([method, , , , height]) => method === 'fillRoundedRect' && height === 5);
    assert.equal(before.length, terminals.length);
    assert(after[0][1] > before[0][1], 'the energized input retracts its own bolt');
    assert.deepEqual(after.slice(1), before.slice(1));
    assert(view.shutterPresent());
    assert.deepEqual(view.phase, ['closed', 'closed']);
    await partial;
  }

  const either = relay('or', gate, inputs);
  const merged = paintFixture(either);
  const { x, y } = center(gate);
  assert(merged.hardware.operations.some(op => JSON.stringify(op) === JSON.stringify(['lineBetween', x + 11, y - 8, x + 11, y + 8])));
  await merged.terrain.update({ ...either, lit: [false, true], open: true }, [1], true, failTween, alive);
  assert(!merged.shutterPresent());
  assert.deepEqual(merged.phase, ['closed', 'open']);

  const xor = relay('xor', gate, inputs);
  const paired = paintFixture(xor);
  const pending = [];
  const tween = (target, config) => new Promise(resolve => pending.push(() => {
    target.travel = config.travel;
    config.onUpdate();
    resolve();
  }));
  const both = { ...xor, lit: [true, true] };
  const simultaneous = paired.terrain.update(both, [0, 1], false, tween, alive);
  assert.deepEqual(paired.phase, ['closed', 'pulse']);
  assert.equal(pending.length, 2);
  pending.splice(0).forEach(finish => finish());
  await simultaneous;
  assert(paired.shutterPresent());
  assert.equal(paired.phase.at(-1), 'closed');
  assert.equal(paired.layers[0].operations.filter(([method, , color]) => method === 'lineStyle' && color === energized).length, 2);
  const released = { ...xor, lit: [false, true], open: true };
  const release = paired.terrain.update(released, [0], false, tween, alive);
  assert.equal(paired.phase.at(-1), 'pulse');
  pending.shift()();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(paired.phase.at(-1), 'retracting');
  pending.shift()();
  await release;
  assert.equal(paired.phase.at(-1), 'open');
  assert(!paired.shutterPresent());
  assert.equal(paired.layers[0].operations.filter(([method, , color]) => method === 'lineStyle' && color === dormant).length, 1);
  const count = paired.phase.length;
  await paired.terrain.update(both, [0], true, failTween, alive);
  assert.equal(paired.phase.length, count, 'the released state stays frozen');
  assert.deepEqual(xor.lit, [false, false]);
  assert.deepEqual(both.lit, [true, true]);

  const mixed = [
    relay('and', { row: 5, col: 5 }, [{ row: 1, col: 0 }, { row: 0, col: 2 }, { row: 4, col: 2 }]),
    relay('or', { row: 0, col: 3 }, [{ row: 2, col: 0 }, { row: 2, col: 6 }]),
    relay('xor', { row: 6, col: 1 }, [{ row: 1, col: 7 }, { row: 5, col: 7 }]),
  ];
  const layout = groupedRelayCableLayout(mixed, center);
  assert.deepEqual(layout.map(group => group.length), [3, 2, 2]);
  const crossingKeys = group => group.flatMap(cable => cable.crossings.map(cross => `${cross.point.x},${cross.point.y}`));
  assert(layout.some((group, index) => crossingKeys(group).some(key => layout.some((other, otherIndex) =>
    index !== otherIndex && crossingKeys(other).includes(key)))), 'unrelated groups participate in the same crossing layout');
  const crossings = layout.flat(2).flatMap(cable => cable.crossings);
  assert.equal(crossings.filter(crossing => crossing.upper).length, crossings.filter(crossing => !crossing.upper).length);

  for (const level of Object.values(GATES_OF_MOLOCH_LEVELS)) {
    const groups = groupedRelayCableLayout(createPuzzle(level).relays, center);
    const branches = groups.flat();
    for (const [index, branch] of branches.entries()) {
      const segments = branch.wire.slice(1).map((end, i) => [branch.wire[i], end]);
      for (const other of branches.slice(index + 1)) {
        for (const [a, b] of segments) for (let i = 1; i < other.wire.length; i++) {
          const c = other.wire[i - 1], d = other.wire[i];
          for (const [along, across] of [['x', 'y'], ['y', 'x']]) {
            if (a[across] !== b[across] || c[across] !== d[across] || a[across] !== c[across]) continue;
            const end = Math.min(Math.max(a[along], b[along]), Math.max(c[along], d[along]));
            const start = Math.max(Math.min(a[along], b[along]), Math.min(c[along], d[along]));
            assert(end <= start, `${level.id} has overlapping unrelated cable segments`);
          }
        }
      }
    }
  }

  console.log('Grouped relay presentation checks passed, including separate paths on every authored Gates of Moloch board');
}

main().catch(error => { console.error(error); process.exitCode = 1; });

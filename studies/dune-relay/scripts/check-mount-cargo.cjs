const assert = require("node:assert/strict");
const { companions, withCompanion } = require("./author-mount-cargo-routes.cjs");
const { createPuzzle, playTurn } = require("../src/game/core.ts");
const { MOUNT_CARGO_BOARDS } = require("../src/game/mountCargoBoards.ts");
const { mountCell } = require("../src/game/mountMolochBoard.ts");
const witnesses = require("./fixtures/mount-cargo-winning-routes.json");

const expected = {
  brokenStair: { seed: 15661, moves: 34, cargo: [12, 15, 18], gates: [] },
  greatSwitchboard: { seed: 15881, moves: 34, cargo: [12, 14, 16, 18], gates: [72, 74, 76, 78] },
  lockdown: { seed: 15991, moves: 36, cargo: [22, 25, 28], gates: [72, 75, 78] },
};

function scan(id, level) {
  const { seed, moves, cargo, gates } = expected[id];
  assert.equal(level.seed, seed);
  assert.equal(level.moves, moves);
  assert.deepEqual(level.crates, cargo.map(mountCell));
  assert.deepEqual((level.relayGroups ?? []).map(relay => relay.gate), gates.map(mountCell));
  const initial = createPuzzle(level);
  assert(initial.mask.every(row => row.every(Boolean)), id + " must not introduce an upper cargo exit");
  if (id === "brokenStair") {
    assert.deepEqual(initial.crust[2], Array(9).fill(1));
    assert.deepEqual(initial.crust[5], Array(9).fill(2));
  }
  if (id === "lockdown") assert.deepEqual(initial.mountStage?.bankOrder, [0, 1, 2]);
}

function replay(level, route, companion, noScarab) {
  const label = level.id + "/" + (companion ?? "no-grants");
  assert(route, label + " missing witness");
  const spec = withCompanion(level, companion);
  let state = createPuzzle(spec), grants = 0, closes = 0, reopens = 0, heldCargo = 0;
  const cargo = new Set(level.crates.map(({row, col}) => state.board[row][col].id));
  const delivered = new Set(), opened = new Set(), closed = new Set(), banks = [];
  for (const [index, command] of route.split(" ").entries()) {
    const stepLabel = label + " move " + (index + 1);
    assert.match(command, /^[1-9]{4}$/, stepLabel);
    assert.equal(state.status, "playing", stepLabel);
    const from = mountCell(Number(command.slice(0, 2))), to = mountCell(Number(command.slice(2)));
    const serialized = JSON.stringify(state);
    const turn = playTurn(state, from, to);
    assert(turn.valid && !turn.shuffled, stepLabel);
    assert.equal(turn.state.moves, level.moves - index - 1, stepLabel);
    assert.equal(JSON.stringify(state), serialized, stepLabel + " immutable input");
    assert.equal(JSON.stringify(turn), JSON.stringify(playTurn(JSON.parse(serialized), from, to)), stepLabel + " deterministic replay");
    if (noScarab) assert.equal(turn.stats.powersActivated.scarab ?? 0, 0, stepLabel);
    grants += turn.stats.companionGrants;
    let previous = state.relays ?? [];
    let activeBank = state.mountStage?.activeBank;
    for (const step of turn.steps) {
      if (step.kind === "stageChange") {
        assert.equal(level.id, "lockdown");
        assert.equal(step.mountStageChange.from.activeBank, activeBank);
        activeBank++;
        assert.equal(step.mountStageChange.to.activeBank, activeBank);
        banks.push(activeBank);
      }
      for (const { id, cell } of step.deliveries ?? []) {
        assert.equal(cell.row, 8, stepLabel + " delivery exits only at the foot");
        assert(cargo.has(id) && !delivered.has(id), stepLabel + " unique known crate");
        const gateIndex = (level.relayGroups ?? []).findIndex(relay => relay.gate.col === cell.col);
        if (gateIndex >= 0) assert(opened.has(gateIndex), stepLabel + " cargo must pass a previously opened gate");
        delivered.add(id);
      }
      for (const [i, relay] of (step.relays ?? []).entries()) {
        if (!relay.open) assert.equal(step.board[relay.gate.row][relay.gate.col], null, stepLabel);
        if (relay.reversible && relay.pendingClose && step.board[relay.gate.row][relay.gate.col]?.kind === "crate") heldCargo++;
        if (previous[i]?.open && !relay.open) {
          assert(relay.reversible, stepLabel + " only a reversible gate may close");
          closes++;
          closed.add(i);
        }
        if (!previous[i]?.open && relay.open) {
          if (activeBank !== undefined) assert(i <= activeBank, stepLabel + " no early bank opening");
          if (closed.has(i)) reopens++;
          opened.add(i);
        }
        if (activeBank !== undefined && i > activeBank) {
          assert(relay.lit.every(value => !value), stepLabel + " future bank ignores hits");
        }
      }
      previous = step.relays ?? previous;
    }
    state = turn.state;
  }
  assert.equal(state.status, "won", label);
  assert(Object.values(state.goals).every(goal => goal === 0), label);
  assert.deepEqual(delivered, cargo, label);
  assert.equal(opened.size, level.relayGroups?.length ?? 0, label + " all cargo shafts actually open");
  if (level.id === "lockdown") assert.deepEqual(banks, [1, 2, 3], label + " banks staged in order");
  if (!companion) assert.equal(grants, 0, label);
  return { remaining: state.moves, grants, closes, reopens, heldCargo };
}

if (require.main === module) {
  for (const [id, level] of Object.entries(MOUNT_CARGO_BOARDS)) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(id)) continue;
    scan(id, level);
    const { standard, noScarab, noGrants, recovery } = witnesses[id];
    for (const companion of companions) {
      const result = replay(level, standard[companion], companion, false);
      if (companion === "gatewright") {
        if (id === "greatSwitchboard") assert(result.closes > 0, "Switchboard's spring-loaded gate closes");
        if (id === "lockdown") {
          assert(result.closes > 0 && result.reopens > 0 && result.heldCargo > 0,
            "Lockdown final XOR can hold cargo, then physically close and reopen");
        }
      }
      console.log(id, companion, result);
      console.log(id, companion, "no-Scarab", replay(level, noScarab[companion], companion, true));
    }
    console.log(id, "no-grants / no-Scarab", replay(level, noGrants, null, true));
    if (id === "lockdown") {
      assert(recovery && recovery.split(" ")[0] !== noGrants.split(" ")[0], "distinct recovery opening");
      console.log(id, "alternate no-grants / no-Scarab recovery", replay(level, recovery, null, true));
    }
  }
}
module.exports = { replay };

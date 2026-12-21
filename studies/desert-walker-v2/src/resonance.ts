import {
  BoxGeometry, CanvasTexture, CatmullRomCurve3, CylinderGeometry, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, TubeGeometry, Vector3,
  type BufferGeometry, type Raycaster,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Action, Voyage } from './voyage';
import { sites, type WellId } from './chapter';
import type { PointToMark } from './clipboard';
import { bedInReach, collectHarvest, harvestTarget, nearbyBed, ripe } from './harvest';
import { condition, fault, repair, type Fault } from './condition';
import { armPropagation, canCalibrate, canPropagate, isPropagationEnabled, propagationPauseReason, propagationStatus } from './culture';
import { canFitGardener, canInstallGraft } from './research';
import { createResonanceArt, type ResonanceCue } from './resonance-art.js';
import { createResonanceAudio } from './resonance-audio.js';

const maximumCharge = 6;
const initialPeriod = 1.45;
type Task = 'cruise' | 'harvest' | 'propagation' | Fault;
type BenchCircuit = 'culture' | 'propagation' | 'gardener' | 'graft';
type Circuit = Task | BenchCircuit;
const repairTargets = {
  throttle: { name: 'Throttle', success: 'Throttle restored' },
  scope: { name: 'Periscope', success: 'Periscope restored' },
  drone: { name: 'Survey drone', success: 'Drone restored' },
  health: { name: 'Pilot health', success: 'Pilot recovered' },
  goggles: { name: 'Survey goggles', success: 'Goggles calibrated' },
} satisfies Record<Fault, { name: string; success: string }>;
const systems = Object.keys(repairTargets) as Fault[];

function mountSocket(ctx: Voyage) {
  const bracket = new Group();
  bracket.name = 'Resonance drive unit';
  bracket.position.set(-3.48, 3.758, .445);
  ctx.model.add(bracket);

  const enamel = new MeshStandardMaterial({ color: '#36382a', roughness: .79, metalness: .36 });
  const brass = new MeshStandardMaterial({ color: '#ae804d', roughness: .51, metalness: .66 });
  const rubber = new MeshStandardMaterial({ color: '#201e17', roughness: .87 });
  const face = new Mesh(new BoxGeometry(.118, .073, .23), enamel);
  face.name = 'Resonance drive socket';
  bracket.add(face);

  const batches = new Map<MeshStandardMaterial, BufferGeometry[]>();
  function part(material: MeshStandardMaterial, geometry: BufferGeometry, x: number, y: number, z: number) {
    const list = batches.get(material) ?? [];
    list.push(geometry.translate(x, y, z));
    batches.set(material, list);
  }
  for (const z of [-.108, .108]) {
    part(brass, new BoxGeometry(.145, .012, .018), -.01, -.037, z);
    part(rubber, new BoxGeometry(.045, .067, .007), .023, 0, z);
    for (const y of [-.023, .023]) {
      part(brass, new CylinderGeometry(.004, .004, .005, 6).rotateZ(Math.PI / 2), .061, y, z * .87);
    }
  }
  part(brass, new CylinderGeometry(.019, .019, .011, 12).rotateZ(Math.PI / 2), .059, -.004, -.065);
  part(rubber, new CylinderGeometry(.012, .012, .012, 10).rotateZ(Math.PI / 2), .064, -.004, -.065);
  const cable = new CatmullRomCurve3([
    new Vector3(-.038, -.022, -.087), new Vector3(-.088, -.043, -.102),
    new Vector3(-.101, -.062, -.135), new Vector3(-.098, -.13, -.158),
  ]);
  part(rubber, new TubeGeometry(cable, 12, .009, 6, false), 0, 0, 0);
  for (const [material, parts] of batches) {
    const merged = mergeGeometries(parts);
    for (const geometry of parts) geometry.dispose();
    if (merged) bracket.add(new Mesh(merged, material));
  }

  const plate = document.createElement('canvas');
  plate.width = 256;
  plate.height = 96;
  const ink = plate.getContext('2d')!;
  ink.fillStyle = '#211f19';
  ink.fillRect(0, 0, 256, 96);
  ink.strokeStyle = '#96734d';
  ink.lineWidth = 3;
  ink.strokeRect(3, 3, 250, 90);
  ink.fillStyle = '#f7d097';
  ink.font = 'bold 29px monospace';
  ink.textAlign = 'center';
  ink.fillText('RESONANCE', 128, 43);
  ink.font = '17px monospace';
  ink.fillStyle = '#e0a85f';
  ink.fillText('DRIVE COUPLER', 128, 69);
  for (let i = 0; i < 90; i++) {
    const x = (i * 2731) % plate.width;
    const y = (i * i * 101) % plate.height;
    ink.fillStyle = i % 3 === 0 ? '#d2a76a55' : '#15141077';
    ink.fillRect(x, y, i % 5 + 1, 1);
  }
  const texture = new CanvasTexture(plate);
  texture.colorSpace = SRGBColorSpace;
  const label = new Mesh(new PlaneGeometry(.136, .052), new MeshBasicMaterial({ map: texture }));
  label.rotation.y = Math.PI / 2;
  label.position.set(.0605, .001, .017);
  bracket.add(label);
  return face;
}

export function createResonance(ctx: Voyage, earn: () => void, field: {
  blocked(): boolean;
  persist(): boolean;
  mark(point: PointToMark): boolean;
}) {
  const socket = mountSocket(ctx);
  const action: Action = { label: 'Resonance drive unit', run: () => open() };
  const dialog = document.querySelector<HTMLDialogElement>('#instrument')!;
  let session: { root: HTMLElement; remote: boolean; calibration: boolean; strike(): void; dispose(): void; sync(): void } | undefined;
  let toastTimer: number | undefined;
  const toast = document.createElement('output');
  toast.className = 'resonance-toast';
  toast.setAttribute('role', 'status');
  toast.hidden = true;
  ctx.canvas.parentElement!.append(toast);
  let focus = false;
  let assist = false;

  function available(remote = false, calibration = false) {
    const { camera, drive, wreckScene, periscope } = ctx.canvas.dataset;
    const covered = camera === 'cockpit' || remote && ['deck', 'monitor', 'service', 'bunk'].includes(camera ?? '') ||
      calibration && camera === 'culture';
    return covered && !field.blocked() && drive !== 'parking' && wreckScene !== 'playing' &&
      !['active', 'deploying', 'stowing'].includes(periscope ?? '');
  }

  function cruiseBlock() {
    if (ctx.canvas.dataset.arrived === 'true') return 'Clear the Sirocco berth';
    if (fault(ctx.fieldLog!, 'throttle')) return 'Throttle fault';
    if (ctx.storm >= .76) return 'Sandstorm';
    return '';
  }

  function reachableBed(id = nearbyBed(ctx.fieldLog, ctx.pose)) {
    if (ctx.drive !== 'parked' || !available(true)) return;
    return bedInReach(ctx.fieldLog, ctx.pose, id);
  }

  function canHarvest(id = reachableBed()) {
    if (id) return harvestTarget(ctx.fieldLog, ctx.pose, id);
  }

  function canUse(task: Circuit) {
    if (task === 'culture') return canCalibrate(ctx.fieldLog!);
    if (task === 'gardener') return canFitGardener(ctx.fieldLog!);
    if (task === 'graft') return ctx.drive === 'parked' && canInstallGraft(ctx.fieldLog!);
    if (task === 'propagation') return canPropagate(ctx.fieldLog!);
    if (task === 'harvest') return !!canHarvest();
    return task === 'cruise' ? !cruiseBlock() : fault(ctx.fieldLog!, task);
  }

  function report(message: string) {
    window.clearTimeout(toastTimer);
    toast.value = message;
    toast.hidden = false;
    toastTimer = window.setTimeout(() => { toast.hidden = true; }, 4000);
  }

  function stop() {
    const previous = session;
    if (!previous) return;
    session = undefined;
    previous.dispose();
    if (previous.root.isConnected && dialog.open) ctx.close();
  }

  function update() {
    if (!session) return;
    if (!session.root.isConnected || !dialog.open || !available(session.remote, session.calibration)) stop();
    else session.sync();
  }

  // This listener is installed before the inspection shell's dialog key handler.
  window.addEventListener('keydown', event => {
    const active = session;
    if (!active || !active.root.isConnected || !dialog.open || event.code !== 'Space' ||
        event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.matches('input, select, button:not(#resonance-strike)')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.repeat) active.strike();
  }, true);

  function open(target?: Task, remote = false, bench?: { task: BenchCircuit; onSuccess(): void }) {
    const calibration = !!bench;
    if (session || !available(remote, calibration) || !ctx.fieldLog || bench && !canUse(bench.task)) return;
    const log = ctx.fieldLog;
    const defaultTask = (): Task => canHarvest() ? 'harvest' : systems.find(canUse) ?? 'cruise';
    let task: Circuit = bench?.task ?? (target !== undefined && canUse(target) ? target : defaultTask());
    const root = document.createElement('section');
    root.id = 'resonance-unit';
    root.dataset.state = 'idle';
    root.dataset.charge = '0';
    root.dataset.phase = '0';
    root.dataset.focus = String(focus);
    root.innerHTML = `
      <canvas class="resonance-glass" aria-hidden="true"></canvas>
      <div class="resonance-status">
        <div class="resonance-meter">
          <label for="resonance-charge">Cruise charge</label>
          <meter id="resonance-charge" min="0" max="${maximumCharge}" value="0"></meter>
          <output id="resonance-charge-text">0 / ${maximumCharge}</output>
        </div>
        <div class="resonance-settings">
          <label><input type="checkbox" id="resonance-assist"> Assist</label>
          <button type="button" id="resonance-focus" aria-pressed="false">Focus</button>
        </div>
      </div>
      <div class="resonance-controls">
        <p class="resonance-verdict" role="status"></p>
        <label class="resonance-target" for="resonance-target">
          <span>Circuit</span>
          <select id="resonance-target"></select>
        </label>
        <p class="resonance-help">Strike when the sweep reaches the cyan mark.</p>
        <div class="resonance-actions">
          <button type="button" id="resonance-strike" aria-keyshortcuts="Space">Strike <kbd>Space</kbd></button>
          <button type="button" id="mark-harvest-well" hidden>Mark here</button>
        </div>
      </div>`;
    const glass = root.querySelector('canvas')!;
    const selector = root.querySelector<HTMLSelectElement>('#resonance-target')!;
    const meterLabel = root.querySelector<HTMLLabelElement>('label[for="resonance-charge"]')!;
    const trigger = root.querySelector<HTMLButtonElement>('#resonance-strike')!;
    const mark = root.querySelector<HTMLButtonElement>('#mark-harvest-well')!;
    const filter = root.querySelector<HTMLButtonElement>('#resonance-focus')!;
    const aid = root.querySelector<HTMLInputElement>('#resonance-assist')!;
    const meter = root.querySelector<HTMLMeterElement>('#resonance-charge')!;
    const amount = root.querySelector<HTMLOutputElement>('#resonance-charge-text')!;
    const hint = root.querySelector<HTMLParagraphElement>('.resonance-help')!;
    const verdict = root.querySelector<HTMLParagraphElement>('.resonance-verdict')!;
    aid.checked = assist;
    filter.setAttribute('aria-pressed', String(focus));
    const art = createResonanceArt(glass);
    const audio = createResonanceAudio();
    const signals = new AbortController();
    let frame = 0;
    let lastTime = performance.now();
    let time = 0;
    let visualTime = 0;
    let cycleStart = 0;
    let period = initialPeriod;
    let cycle = 0;
    let charge = 0;
    let chain = 0;
    let decided = false;
    let state: 'idle' | 'charging' | 'charged' = 'idle';
    let sweepBed: WellId | undefined;
    let completeAt = Infinity;
    let syncedSound: boolean | undefined;
    let syncedVolume: number | undefined;
    let width = 0;
    let height = 0;
    let pixelRatio = 0;

    function taskLabel() {
      root.dataset.target = task;
      meterLabel.textContent = task === 'culture' ? 'Calibration charge' : task === 'propagation' ? 'Propagation charge'
        : task === 'graft' ? 'Graft charge' : task === 'gardener' ? 'Gardener charge' : task === 'cruise' ? 'Cruise charge'
        : task === 'harvest' ? 'Harvester charge' : 'Repair charge';
      trigger.disabled = !canUse(task);
      const block = cruiseBlock();
      hint.textContent = trigger.disabled && task === 'propagation' ? propagationStatus(log)
        : trigger.disabled ? (block === 'Sandstorm' ? 'Wait for the storm to ease.'
        : block === 'Throttle fault' ? 'Repair the throttle to charge cruise.' : block)
        : 'Strike when the sweep reaches the cyan mark.';
    }

    let lastOptions = '';
    function syncOptions() {
      if (state === 'charged' || calibration) return;
      const goggles = condition(log).goggles;
      const block = cruiseBlock();
      const bed = nearbyBed(log, ctx.pose);
      const inReach = bed && reachableBed(bed);
      const ready = inReach && canHarvest(inReach);
      const harvestBlock = !log.chapter?.harvester ? 'Harvester not fitted'
        : ctx.drive !== 'parked' ? 'Park by the well'
        : !inReach ? 'Approach the well' : !ripe(log, inReach) ? 'Regrowing' : '';
      const propagationReady = canPropagate(log);
      const propagationBlock = propagationReady ? '' : isPropagationEnabled(log)
        ? propagationPauseReason(log) || 'On' : propagationStatus(log);
      const signature = [goggles, block, ctx.canvas.dataset.faults, bed, inReach, harvestBlock, propagationBlock].join('/');
      if (signature === lastOptions) return;
      lastOptions = signature;
      const faults = systems.filter(canUse);
      const previousTask = task;
      if (!canUse(task)) task = ready ? 'harvest' : faults[0] ?? 'cruise';
      const cruise = new Option(block ? 'Cruise charge · ' + block : 'Cruise charge', 'cruise');
      cruise.disabled = !!block;
      selector.replaceChildren(cruise);
      if (bed) {
        const crop = sites[bed].kind === 'flower' ? 'blossoms' : 'worms';
        const option = new Option('Harvest ' + crop + (harvestBlock ? ' · ' + harvestBlock : ''), 'harvest');
        option.disabled = !ready;
        selector.append(option);
      }
      const propagation = new Option(propagationBlock ? 'Propagation · ' + propagationBlock : 'Propagation', 'propagation');
      propagation.disabled = !propagationReady;
      selector.append(propagation);
      mark.hidden = !inReach;
      for (const system of systems) {
        const broken = faults.includes(system);
        const status = broken ? ' · Repair' : system === 'goggles' && goggles === 'missing' ? ' · Missing' : ' · Ready';
        const option = new Option(repairTargets[system].name + status, system);
        option.disabled = !broken;
        selector.append(option);
      }
      selector.value = task;
      if (task !== previousTask || task === 'harvest' && ready !== sweepBed ||
          (state === 'charging') !== canUse(task)) resetSweep();
      else taskLabel();
    }

    function syncAudio() {
      const sound = ctx.sound;
      const volume = ctx.gameVolume ?? .5;
      if (sound !== syncedSound) audio.setMuted(!sound);
      if (volume !== syncedVolume) audio.setVolume(volume);
      syncedSound = sound;
      syncedVolume = volume;
    }

    function resize() {
      const box = glass.getBoundingClientRect();
      const nextWidth = Math.round(box.width);
      const nextHeight = Math.round(box.height);
      const nextRatio = Math.min(1.5, devicePixelRatio || 1);
      if (!nextWidth || !nextHeight || (width === nextWidth && height === nextHeight && pixelRatio === nextRatio)) return;
      width = nextWidth;
      height = nextHeight;
      pixelRatio = nextRatio;
      art.resize(width, height, pixelRatio);
      paint(0);
    }

    function cue(kind: ResonanceCue) {
      art.pulse(kind, chain);
      audio.cue(kind, chain);
    }

    function signal(kind: 'perfect' | 'good' | 'miss', message: string) {
      decided = true;
      chain = kind === 'miss' ? 0 : chain + 1;
      charge = Math.max(0, Math.min(maximumCharge, charge + (kind === 'perfect' ? 2 : kind === 'good' ? 1 : -1)));
      root.dataset.charge = String(charge);
      meter.value = charge;
      amount.value = charge + ' / ' + maximumCharge;
      if (charge === maximumCharge) {
        state = 'charged';
        root.dataset.state = state;
        completeAt = time + (ctx.reduced ? .4 : .85);
        verdict.dataset.kind = 'discharge';
        verdict.textContent = task === 'culture' ? 'Culture calibrated' : task === 'propagation' ? 'Propagation calibrated'
          : task === 'graft' ? 'Pulse synchronized' : task === 'gardener' ? 'Gardener calibrated'
          : task === 'cruise' ? (canUse(task) ? '4× cruise charged' : 'Cruise unavailable')
            : task === 'harvest' ? 'Harvester charged' : repairTargets[task].success;
        trigger.disabled = true;
        selector.disabled = true;
        mark.disabled = true;
        hint.hidden = true;
        cue('discharge');
      } else {
        verdict.dataset.kind = kind;
        verdict.textContent = message;
        cue(kind);
      }
    }

    function goodWindow() {
      return assist ? .33 : .15;
    }

    function perfectWindow() {
      return assist ? .15 : .058;
    }

    function advance(now: number) {
      const dt = Math.max(0, (now - lastTime) / 1000);
      lastTime = now;
      if (document.hidden) return 0;
      visualTime += dt;
      time += dt;
      if (state !== 'charging') return dt;
      if (!decided && time - cycleStart > period / 2 + goodWindow()) signal('miss', 'Missed');
      if (time >= cycleStart + period) {
        cycleStart = Math.max(cycleStart + period, time - initialPeriod / 4);
        cycle++;
        period = assist ? initialPeriod : Math.max(1, initialPeriod - chain * .065);
        decided = false;
      }
      return dt;
    }

    function paint(dt: number) {
      const phase = state === 'idle' ? (.24 + time / initialPeriod) % 1
        : state === 'charged' ? .5 : Math.min(1, (time - cycleStart) / period);
      root.dataset.phase = phase.toFixed(5);
      const display = {
        time: visualTime, dt: Math.min(.06, dt), phase, period, cycle, chain, charge: charge / maximumCharge,
        running: state === 'charging', paused: document.hidden, reduced: ctx.reduced,
        perfectWindow: perfectWindow(), goodWindow: goodWindow(), focus,
      };
      art.draw(display);
      audio.update(display);
    }

    function draw(now: number) {
      if (!root.isConnected || !dialog.open) {
        stop();
        return;
      }
      const dt = advance(now);
      if (time >= completeAt) {
        if (bench) {
          const ready = log === ctx.fieldLog && available(remote, true) && canUse(task);
          stop();
          if (ready) bench.onSuccess();
          return;
        }
        if (task === 'propagation') {
          const armed = log === ctx.fieldLog && available(remote) && armPropagation(log);
          stop();
          if (armed) {
            const saveHint = field.persist() ? '' : ' Save unavailable. Export from Menu.';
            report('Propagation on. Planting begins on clear sand.' + saveHint);
          } else report(propagationStatus(log));
          return;
        }
        if (task === 'harvest') {
          const id = sweepBed;
          if (id && log === ctx.fieldLog && available(remote) && canHarvest() === id && collectHarvest(log, id)) {
            const kind = sites[id].kind;
            const vat = kind === 'flower' ? 'red' : 'black';
            const specimenHint = kind && !log.samples?.includes(kind)
              ? ' Walk to the stain and choose Inspect specimen to fill a jar.' : '';
            const saveHint = field.persist() ? '' : ' Save unavailable. Export from Menu.';
            report('Load transferred to the ' + vat + ' vat.' + specimenHint + saveHint);
          } else report('Harvest unavailable');
        } else if (canUse(task)) {
          if (task === 'cruise') earn();
          else if (task !== 'culture' && task !== 'gardener' && task !== 'graft') {
            repair(log, task);
            report(repairTargets[task].success);
          }
        } else if (task === 'cruise') {
          report('Cruise unavailable · ' + cruiseBlock());
        }
        stop();
        return;
      }
      paint(dt);
      frame = requestAnimationFrame(draw);
    }

    function resetSweep() {
      sweepBed = task === 'harvest' ? canHarvest() : undefined;
      state = canUse(task) ? 'charging' : 'idle';
      lastTime = performance.now();
      time = cycleStart = cycle = charge = chain = 0;
      period = initialPeriod;
      decided = false;
      root.dataset.state = state;
      root.dataset.charge = '0';
      meter.value = 0;
      amount.value = '0 / ' + maximumCharge;
      verdict.textContent = '';
      delete verdict.dataset.kind;
      taskLabel();
    }

    function strike() {
      if (state !== 'charging') return;
      if (ctx.sound) audio.unlock();
      advance(performance.now());
      if (decided) return;
      const offset = time - cycleStart - period / 2;
      const error = Math.abs(offset);
      if (error <= perfectWindow()) signal('perfect', 'Perfect lock');
      else if (error <= goodWindow()) signal('good', 'Lock');
      else signal('miss', offset < 0 ? 'Too early' : 'Too late');
    }

    selector.onchange = () => {
      if (calibration) return;
      task = selector.value as Task;
      resetSweep();
      if (!trigger.disabled) trigger.focus({ preventScroll: true });
    };
    trigger.onclick = strike;
    mark.onclick = () => {
      const id = reachableBed();
      if (!id) return;
      const { x, z, name } = sites[id];
      if (!field.mark({ x, z, name, wellId: id })) verdict.textContent = 'The clipboard has no space for another pin.';
    };
    glass.addEventListener('pointerdown', event => {
      if (event.isPrimary && event.button === 0 && state === 'charging') {
        event.preventDefault();
        strike();
      }
    });
    aid.onchange = () => { assist = aid.checked; };
    filter.onclick = () => {
      focus = !focus;
      root.dataset.focus = String(focus);
      filter.setAttribute('aria-pressed', String(focus));
      paint(0);
    };

    const resizing = new ResizeObserver(resize);
    const removal = new MutationObserver(update);
    const dispose = () => {
      cancelAnimationFrame(frame);
      signals.abort();
      resizing.disconnect();
      removal.disconnect();
      audio.dispose();
    };
    if (bench) {
      const name = bench.task === 'culture' ? 'Culture bench' : bench.task === 'gardener' ? 'Gardener retrofit' : bench.task === 'graft' ? 'Project Graft' : 'Propagation';
      selector.append(new Option(name, bench.task));
      selector.disabled = true;
    } else syncOptions();
    session = { root, remote, calibration, strike, dispose, sync() { syncAudio(); syncOptions(); } };
    ctx.panel('Resonance', root);
    resizing.observe(glass);
    removal.observe(dialog, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
    document.addEventListener('visibilitychange', () => {
      lastTime = performance.now();
      audio.setPaused(document.hidden);
    }, { signal: signals.signal });
    syncAudio();
    resetSweep();
    if (!trigger.disabled) {
      if (ctx.sound) audio.unlock();
      cue('start');
      trigger.focus({ preventScroll: true });
    }
    resize();
    frame = requestAnimationFrame(draw);
  }

  return {
    open, stop, update, available,
    openBench(task: BenchCircuit, onSuccess: () => void) { open(undefined, true, { task, onSuccess }); },
    actions: () => available() ? [action] : [],
    hit(ray: Raycaster) {
      if (!available()) return;
      socket.updateWorldMatrix(true, false);
      if (ray.intersectObject(socket, false).length) return action;
    },
  };
}

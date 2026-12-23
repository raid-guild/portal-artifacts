import { cabinAtmosphere } from './cabin-atmosphere';
import { createGoggles } from './goggles';
import { createSystemStatus } from './system-status';
import { createAdvisory } from './advisory';
import { createMaintenance } from './maintenance';
import { tickCondition, devControls, fault, faultIds, type Fault } from './condition';
import { createSpecimens, type SampleSite } from './specimens';
import { createFieldwork } from './fieldwork';
import { createCultureBench, type BenchPart } from './culture-bench';
import { canFitGardener, canInstallGraft, fitGardener, intakeComparisonAvailable, recordIntakeComparison } from './research';
import { observe, canCalibrate, completeCulture, canPropagate, armPropagation, isPropagationEnabled,
  propagationStatus, stopPropagation, type Culture } from './culture';
import { createResonance } from './resonance';
import * as THREE from 'three';
import { clockPanel, dialTime, type Action, type Voyage } from './voyage';
import { makeCab } from './instruments';
import type { Journey } from './saves';
import type { PointToMark } from './clipboard';
import { controlKey, textEntry } from './control-preferences';

type Deck = ReturnType<typeof import('./deck-controls').setupDeck>;
type Base = Pick<Voyage, 'model'|'camera'|'scene'|'canvas'|'render'|'fieldLog'|'waypointPosition'|'pilotScope'>;
type FieldSystems = {
  monitorHit?(event: PointerEvent): Action | undefined;
  near(): SampleSite | undefined;
  tapFieldwork?(): void;
  charge(): void;
  toggleDrone(): void;
  onWorms(): boolean;
  refreshEquipment(): void;
  cultureTime(): number;
  cultureBlocked(): boolean;
  revealCulture(): boolean;
  playGardener(): boolean;
  exportBeforePublication(): boolean;
  beforeGraft(): boolean;
  playGraft(): boolean;
  persistCulture(): boolean;
};
export function inspection(base:Base, deck:Deck, release:()=>void, systemHit:(e:PointerEvent)=>Action | undefined, field?: FieldSystems) {
  const { canvas, camera } = base;
  const get = (id:string) => document.getElementById(id)!;
  document.body.classList.add('voyage');
  get('voyage-nav').hidden = false;
  const dialog = get('instrument') as HTMLDialogElement;
  const body = get('instrument-body');
  const tag = get('object-tag');
  const time = document.querySelector('#chronos time')!;
  let refreshDriveControls: (() => void) | undefined;
  const close = () => {
    if (__GAME__) refreshDriveControls = undefined;
    dialog.close(); body.replaceChildren(); base.render();
    canvas.focus({preventScroll:true});
  };
  function panel(title:string, content:HTMLElement) {
    if (__GAME__) refreshDriveControls = undefined;
    release(); deck.stopInput(); hideTag();
    get('instrument-title').textContent = title;
    body.replaceChildren(content);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop=0;
    get('put-down').focus({preventScroll:true});
  }
  const ctx: Voyage = { ...base, panel, close, clock:()=>clockPanel(ctx), hour:15.5, flow:true,
    storm:0, headlights:0, dt:0, time:0, drive:'parked', throttle:.29, grade:0, phase:0,
    sound:false, reduced:false, pose:{x:0,z:0,yaw:0} };
  const cab = makeCab(ctx);
  const room = __GAME__ && field ? cabinAtmosphere(ctx) : undefined;
  const specimens = __GAME__ && field ? createSpecimens(ctx, field.near, field.tapFieldwork) : undefined;
  const resonance = __GAME__ && field ? createResonance(ctx, field.charge, {
    blocked: field.cultureBlocked,
    persist: field.persistCulture,
    mark: point => cab.markWaypoint?.(point) ?? false,
  }) : undefined;
  const bench = __GAME__ && field ? createCultureBench(ctx.model) : undefined;
  const emptyCulture: Culture = {};
  const cultureState = () => ctx.fieldLog?.chapter?.culture ?? emptyCulture;
  let observation: { kind: 'flower' | 'worm'; start: number } | undefined;
  let observationFrame: number | undefined;
  const saveWarning = 'Save unavailable · Export from Menu';
  let warning = '';
  let benchNote = '';
  const focusedAtBench = () => canvas.dataset.camera === 'culture';
  const atBench = () => canvas.dataset.camera === 'deck' &&
    Math.hypot(Number(canvas.dataset.deckX) + .2, Number(canvas.dataset.deckZ) - .49) < .85;
  const hint = bench ? document.createElement('output') : undefined;
  if (hint) {
    hint.id = 'culture-note';
    hint.setAttribute('role', 'status');
    canvas.parentElement!.append(hint);
  }

  function benchMessage(message: string) {
    if (focusedAtBench()) benchNote = message;
  }

  function focusBench() {
    if (!atBench() || field?.cultureBlocked()) return;
    warning = '';
    benchNote = '';
    deck.inspectCulture?.();
  }

  function dishAction(kind: 'flower' | 'worm'): Action {
    const name = kind === 'flower' ? 'blossom' : 'worm';
    const collected = ctx.fieldLog?.samples?.includes(kind);
    const recorded = !!cultureState()[kind];
    return {
      label: recorded ? 'Examine ' + name + ' trace'
        : collected ? 'Observe ' + name + ' dish' : 'Missing ' + name + ' specimen',
      run() {
        if (!focusedAtBench() || field?.cultureBlocked() || !ctx.fieldLog || !field) return;
        const learned = observe(ctx.fieldLog, kind);
        if (learned) {
          observation = ctx.reduced ? undefined : { kind, start: field.cultureTime() };
          field.tapFieldwork?.();
        }
        const message = recorded || collected
          ? kind === 'flower' ? 'Red pigment spreads in the sand.' : 'Black filament moves through sand.'
          : 'Collect a ' + name + ' specimen first.';
        const saved = !learned || field.persistCulture();
        benchMessage(saved ? message : saveWarning);
        base.render();
      },
    };
  }

  function switchAction(): Action {
    const culture = cultureState();
    const log = ctx.fieldLog;
    const ready = !!ctx.fieldLog && canCalibrate(ctx.fieldLog);
    const enabled = log && isPropagationEnabled(log);
    const missing = !culture.flower && !culture.worm ? 'both dishes' : culture.flower ? 'worm dish' : 'blossom dish';
    return {
      label: culture.shoot && log ? enabled ? 'Stop propagation' : canPropagate(log) ? 'Propagation' : propagationStatus(log)
        : ready ? 'Calibrate culture' : 'Observe ' + missing + ' first',
      run() {
        if (!focusedAtBench() || field?.cultureBlocked() || !log || !field) return;
        if (ctx.drive === 'parking') {
          benchMessage('Wait for the Walker to settle.');
          return;
        }
        if (cultureState().shoot) {
          benchNote = '';
          if (isPropagationEnabled(log)) {
            stopPropagation(log);
            warning = field.persistCulture() ? '' : saveWarning;
            base.render();
            return;
          }
          if (!canPropagate(log)) return;
          field.tapFieldwork?.();
          resonance?.openBench('propagation', () => {
            if (!armPropagation(log)) return;
            warning = field.persistCulture() ? '' : saveWarning;
            base.render();
          });
          return;
        }
        if (!canCalibrate(log)) {
          benchMessage('Observe ' + missing + ' first.');
          return;
        }
        observation = undefined;
        field.tapFieldwork?.();
        resonance?.openBench('culture', () => {
          if (!completeCulture(log)) return;
          benchNote = '';
          bench?.setNote('');
          const saved = field.revealCulture();
          warning = saved ? '' : saveWarning;
        });
      },
    };
  }

  const labAction: Action = { label: 'Culture bench', run: focusBench };

  function intakeAction(): Action {
    const log = ctx.fieldLog!;
    return {
      label: log.chapter?.culture?.intakeCompared ? 'Review Sirocco comparison' : 'Compare Sirocco water',
      run() {
        if (!focusedAtBench() || !field || field.cultureBlocked()) return;
        if (!intakeComparisonAvailable(log)) {
          benchMessage(!log.chapter?.papers.includes('oasis') ? 'File the intake log first.' : 'Grow a shoot first.');
        } else {
          const recorded = recordIntakeComparison(log);
          if (recorded) field.tapFieldwork?.();
          warning = recorded && !field.persistCulture() ? saveWarning : '';
          benchMessage('Water follows the roots. Filed.');
        }
        base.render();
      },
    };
  }

  function gardenerAction(): Action | undefined {
    const log = ctx.fieldLog;
    if (!log || !field || !resonance) return;
    const fitted = cultureState().gardenerFrom !== undefined;
    if (!fitted && !canFitGardener(log)) return;
    const ready = () => focusedAtBench() && !field.cultureBlocked() &&
      ctx.drive === 'parked' && canFitGardener(log);
    return {
      label: fitted ? 'Review transmission' : 'Install cultivation array',
      run() {
        if (!focusedAtBench() || field.cultureBlocked()) return;
        if (fitted) {
          field.playGardener();
          return;
        }
        if (ctx.drive !== 'parked') {
          benchMessage('Park before connecting the cultivation array.');
          base.render();
          return;
        }
        if (!ready()) return;
        const template = document.querySelector<HTMLTemplateElement>('#publication-template')!;
        const consent = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
        consent.querySelector('.bench-interlock-detail')!.textContent = log.contractFulfilled
          ? 'Survey filed. Export a copy to revisit this choice.'
          : 'To file first, disconnect and open Orders at Sirocco.';
        const disconnect = consent.querySelector<HTMLButtonElement>('#gardener-disconnect')!;
        disconnect.onclick = close;
        consent.querySelector<HTMLButtonElement>('#gardener-export')!.onclick = () => {
          if (!ready()) return;
          consent.querySelector('output')!.value = field.exportBeforePublication()
            ? 'Download requested. Restore via Saved Journeys.'
            : 'Could not export a copy. Use Export save from Menu.';
        };
        consent.querySelector<HTMLButtonElement>('#gardener-confirm')!.onclick = () => {
          if (!ready()) return;
          close();
          field.tapFieldwork?.();
          resonance.openBench('gardener', () => {
            const culture = log.chapter?.culture;
            if (!ready() || !culture || !fitGardener(log)) return;
            if (!field.persistCulture()) {
              delete culture.gardenerFrom;
              warning = 'Could not save the retrofit. Free browser storage and reconnect the array.';
              base.render();
              return;
            }
            warning = '';
            benchMessage(isPropagationEnabled(log)
              ? 'Cultivation system online · Plant on clear sand.' : 'Cultivation system online · Arm Propagation to plant.');
            base.render();
            field.playGardener();
          });
        };
        ctx.panel('Cultivation array', consent);
        disconnect.focus({ preventScroll: true });
      },
    };
  }

  function graftAction(): Action | undefined {
    const log = ctx.fieldLog;
    if (!log || !canInstallGraft(log)) return;
    return {
      label: 'Begin Project Graft',
      run() {
        if (!focusedAtBench() || !field || field.cultureBlocked() || !resonance || !canInstallGraft(log)) return;
        if (ctx.drive !== 'parked') {
          benchMessage('Park before opening the Graft circuit.');
          base.render();
          return;
        }
        const consent = document.createElement('section');
        consent.id = 'graft-warning';
        consent.className = 'bench-interlock';
        const signal = document.createElement('p');
        signal.className = 'bench-interlock-signal';
        signal.textContent = 'BENCH INTERLOCK · MANUAL RELEASE';
        const explanation = document.createElement('p');
        explanation.textContent = 'Further experimentation may have irreversible consequences. Pilot and Walker will fuse permanently when the circuit completes.';
        const backup = document.createElement('p');
        backup.className = 'bench-interlock-detail';
        backup.textContent = 'The bench will make a Before Graft recovery save before opening the circuit.';
        const controls = document.createElement('div');
        controls.className = 'game-dialog-actions';
        const cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.textContent = 'Back to bench';
        cancel.id = 'graft-cancel';
        cancel.onclick = close;
        const confirm = document.createElement('button');
        confirm.type = 'button';
        confirm.textContent = 'Open Graft circuit';
        confirm.id = 'graft-confirm';
        const problem = document.createElement('p');
        problem.setAttribute('role', 'alert');
        problem.hidden = true;
        confirm.onclick = () => {
          if (!focusedAtBench() || field.cultureBlocked() || ctx.drive !== 'parked' || !canInstallGraft(log)) return;
          if (!field.beforeGraft()) {
            problem.textContent = 'Could not save Before Graft. Export your journey, then free a save slot and try again.';
            problem.hidden = false;
            return;
          }
          benchMessage('Before Graft saved · Recovery copy ready');
          close();
          field.tapFieldwork?.();
          resonance.openBench('graft', () => {
            const culture = log.chapter?.culture;
            if (!culture || !canInstallGraft(log)) return;
            const armed = culture.armed;
            log.grafted = true;
            stopPropagation(log);
            if (!field.persistCulture()) {
              delete log.grafted;
              if (armed !== undefined) culture.armed = armed;
              warning = 'Could not save the merge. Your Before Graft save is available from the menu.';
              base.render();
              return;
            }
            warning = '';
            field.playGraft();
          });
        };
        controls.append(cancel, confirm);
        consent.append(signal, explanation, backup, problem, controls);
        ctx.panel('Project Graft', consent);
        cancel.focus({ preventScroll: true });
      },
    };
  }

  function cultureAction(part: BenchPart): Action | undefined {
    if (atBench()) return labAction;
    if (!focusedAtBench()) return;
    if (part === 'flower' || part === 'worm') return dishAction(part);
    if (__GAME__ && part === 'water') return intakeAction();
    if (__GAME__ && part === 'gardener') return gardenerAction();
    if (__GAME__ && part === 'graft') return graftAction();
    if (part === 'calibrate' || part === 'trial') return switchAction();
  }

  function renderBench(reveal?: number) {
    if (!bench || !field) return;
    const log = ctx.fieldLog;
    const culture = cultureState();
    const note = focusedAtBench() && reveal === undefined
      ? warning || (culture.shoot && log && ctx.drive !== 'parking'
        ? benchNote || (canFitGardener(log) ? 'Agricultural trial complete · Cultivation array ready.' : propagationStatus(log))
        : benchNote)
      : '';
    bench.setNote(note);
    if (hint && hint.value !== note) hint.value = note;
    const progress = observation ? (field.cultureTime() - observation.start) / 960 : undefined;
    if (progress !== undefined && progress >= 1) observation = undefined;
    bench.setState(culture, reveal,
      observation && { kind: observation.kind, progress: Math.max(0, progress!) }, log?.samples?.includes('water'),
      !!log && canFitGardener(log), !!log && canInstallGraft(log));
    if (observation && ctx.drive === 'parked' && observationFrame === undefined && !document.hidden) {
      observationFrame = requestAnimationFrame(() => {
        observationFrame = undefined;
        if (observation && !document.hidden) base.render();
      });
    }
  }

  const work = __GAME__ && field ? createFieldwork(ctx, {
    blocked: field.cultureBlocked,
    openBunkResonance: () => resonance?.open('health', true),
    tap: field.tapFieldwork,
    persist: field.persistCulture,
    duck(volume) {
      ctx.radioDuck = volume;
      cab.refreshReceiver();
    },
  }) : undefined;
  const openRepairs = () => resonance?.open(faultIds.find(id => fault(ctx.fieldLog, id)), canvas.dataset.camera !== 'cockpit');
  const systems = __GAME__ && resonance ? createSystemStatus(ctx, () => resonance.available(true), target => resonance.open(target, true)) : undefined;
  const goggles = __GAME__ && field ? createGoggles(ctx, {
    toggleDrone: field.toggleDrone,
    openResonance: (target) => resonance?.open(target, canvas.dataset.camera !== 'cockpit'),
    connectStatus: button => systems?.connect(button),
  }) : undefined;
  const advise = __GAME__ && field ? createAdvisory(ctx,openRepairs) : undefined;
  const maintenance = __GAME__ && field ? createMaintenance(ctx, target => resonance?.open(target, true)) : undefined;
  const clock:Action = {label:'Clock & weather',run:ctx.clock};
  function pilotControls() {
    const sourceDrive = get('walk-toggle') as HTMLButtonElement;
    const sourceThrottle = get('throttle') as HTMLInputElement;
    const sourceStatus = get('drive-state');
    const row = document.createElement('div');
    row.className = 'pilot-controls';
    row.innerHTML = `
      <label class="pilot-throttle">
        <span>Throttle</span>
        <output for="pilot-throttle" aria-hidden="true"></output>
        <input id="pilot-throttle" type="range" min="0" max="100">
      </label>
      <button type="button" id="pilot-drive" aria-describedby="pilot-drive-state"></button>
      <p id="pilot-drive-state" role="status"></p>`;
    const drive = row.querySelector('button')!;
    const throttle = row.querySelector('input')!;
    const percentage = row.querySelector('output')!;
    const status = row.querySelector('p')!;
    function refresh() {
      drive.disabled = sourceDrive.disabled;
      throttle.disabled = sourceThrottle.disabled;
      const label = sourceDrive.textContent;
      const note = __GAME__ && canvas.dataset.faults?.includes('throttle')
        ? 'Limited to 25% · Repair with Resonance' : sourceStatus.textContent || 'Parked';
      const value = sourceThrottle.value;
      if (drive.textContent !== label) drive.textContent = label;
      if (status.textContent !== note) status.textContent = note;
      if (throttle.value !== value) throttle.value = value;
      if (percentage.value !== value + '%') {
        percentage.value = value + '%';
        throttle.setAttribute('aria-valuetext', percentage.value);
      }
    }
    drive.onclick = () => sourceDrive.click();
    throttle.oninput = () => {
      sourceThrottle.value = throttle.value;
      sourceThrottle.dispatchEvent(new Event('input', {bubbles: true}));
    };
    return {row, refresh};
  }

  function showThrottle() {
    const {row, refresh} = pilotControls();
    panel('Throttle and drive', row);
    refreshDriveControls = refresh;
    refresh();
  }

  function availableActions() {
    const seated=canvas.dataset.camera==='cockpit';
    const actions = seated ? [...cab.actions()] : deck.isActive() ? [...deck.actions()] : [];
    if (__GAME__ && seated && base.pilotScope) actions.push(base.pilotScope());
    if (__GAME__ && seated && resonance) actions.push(...resonance.actions());
    if (__GAME__ && bench && atBench()) actions.unshift(labAction);
    if (__GAME__ && bench && focusedAtBench()) {
      actions.unshift(dishAction('flower'), dishAction('worm'), switchAction());
      if (ctx.fieldLog?.samples?.includes('water')) actions.unshift(intakeAction());
      const gardener = gardenerAction();
      if (gardener) actions.unshift(gardener);
      const graft = graftAction();
      if (graft) actions.unshift(graft);
    }
    if (__GAME__ && !seated && specimens) actions.push(...specimens.actions());
    if (__GAME__ && goggles) actions.push(...goggles.actions());
    if (__GAME__ && work) actions.push(...work.actions());
    if (__GAME__ && maintenance) actions.push(...maintenance.actions());
    if (deck.nearPilot()) actions.push(...cab.actions().filter(action =>
      action.label === 'Clock' || action.label === 'Radio' || (__GAME__ && action.label === 'Gyrocompass')));
    if (__GAME__ && !seated) actions.push(cab.actions()[3]);
    if(!actions.some(a=>/clock|time/i.test(a.label))) actions.push(clock);
    const buttons = document.querySelectorAll<HTMLButtonElement>('.view-controls button, #walk-toggle');
    const sourceActions: HTMLButtonElement[] = [];
    for (const b of buttons) {
      const name=b.textContent!.trim();
      if (__GAME__ && b.id === 'rear-monitor') continue;
      if (__GAME__ && b.id === 'leave-window' && actions.some(action => action.label === 'Step back')) continue;
      if (actions.some(a=>a.label.toLowerCase()===name.toLowerCase())) continue;
      if (!document.body.classList.contains('quiet') && (b.closest('.presets') || b.id==='walk-toggle')) continue;
      if (__GAME__ && seated) {
        if (b.id !== 'walk-toggle' && !b.closest('.presets')) sourceActions.push(b);
        continue;
      }
      if (b.disabled || b.closest('[hidden]')) continue;
      actions.push({label:name, run:()=>b.click()});
    }
    return { seated, actions, sourceActions };
  }

  function contextActions() {
    const { actions, sourceActions, seated } = availableActions();
    if (seated) actions.push({ label: 'Throttle and drive', run: showThrottle });
    for (const source of sourceActions) {
      if (!source.disabled && !source.closest('[hidden]')) actions.push({
        label: source.textContent!.trim(), run: () => source.click(),
      });
    }
    return actions;
  }

  function inspect() {
    const { seated, actions, sourceActions } = availableActions();
    const grid=document.createElement('div');
    grid.className='action-grid';
    for(const a of actions){
      const b=document.createElement('button');
      b.textContent=a.label;
      b.onclick=()=>{close();a.run();base.render()};
      grid.append(b);
    }
    const title = seated?'Pilot station':deck.isActive()?'Crew deck':'Walker systems';
    if (__GAME__ && seated) {
      const {row, refresh} = pilotControls();
      const station = document.createElement('div');
      station.className = 'pilot-station';
      const proxies = sourceActions.map(source => {
        const button = document.createElement('button');
        button.type = 'button';
        button.onclick = () => {
          if (source.disabled || source.closest('[hidden]')) return;
          close();
          source.click();
          base.render();
        };
        grid.append(button);
        return { source, button };
      });
      station.append(row, grid);
      panel(title, station);
      refreshDriveControls = () => {
        refresh();
        for (const { source, button } of proxies) {
          button.hidden = !!source.closest('[hidden]');
          button.disabled = source.disabled;
          const label = source.textContent!.trim();
          if (button.textContent !== label) button.textContent = label;
        }
      };
      refreshDriveControls();
    } else {
      panel(title, grid);
    }
  }
  get('inspect').onclick=inspect;
  get('chronos').onclick=ctx.clock;
  get('put-down').onclick=close;
  dialog.oncancel=e=>{e.preventDefault();close()};
  dialog.onclick=e=>{if(e.target===dialog)close()};
  const toggleStrip=()=>{
    const quiet=document.body.classList.toggle('quiet');
    get('hide-strip').textContent=quiet?'Show controls':'Hide controls';
    get('hide-strip').setAttribute('aria-pressed',String(quiet));
    if (__GAME__) base.render();
  };
  get('hide-strip').onclick=toggleStrip;
  window.addEventListener('keydown',e=>{
    if (__GAME__ && (canvas.inert || canvas.dataset.droneRemote === 'true')) return;
    if(dialog.open) {
      if(e.key==='Escape'){ e.preventDefault();close(); }
      e.stopImmediatePropagation();
      return;
    }
    if(e.ctrlKey||e.metaKey||e.altKey||e.repeat||(__GAME__ ? textEntry(e) : e.target instanceof HTMLInputElement))return;
    switch(__GAME__ ? controlKey(e) : e.key.toLowerCase()){
      case 'r':
        if (!__GAME__ || !resonance) return;
        const inBunk = canvas.dataset.camera === 'bunk';
        if (!resonance.available(inBunk)) return;
        resonance.open(undefined, inBunk);
        break;
      case 'i':inspect();break;
      case 'h':toggleStrip();break;
      case 't':ctx.clock();break;
      case 'j':if (!__GAME__) return; cab.actions()[3].run();break;
      default:return;
    }
    e.preventDefault();e.stopImmediatePropagation();
  },true);
  const ray = new THREE.Raycaster(), cursor = new THREE.Vector2();
  function hit(event:PointerEvent, includeMonitorTap = true) {
    if (__GAME__ && (canvas.dataset.droneRemote === 'true' || canvas.dataset.periscope === 'deploying' || canvas.dataset.periscope === 'active')) return;
    const r = canvas.getBoundingClientRect();
    cursor.set((event.clientX-r.left)/r.width*2-1,1-(event.clientY-r.top)/r.height*2);
    camera.updateMatrixWorld();ray.setFromCamera(cursor,camera);
    if (__GAME__ && canvas.dataset.camera === 'monitor') {
      const monitor = (includeMonitorTap ? field?.monitorHit?.(event) : undefined) ?? deck.hit(ray);
      if (monitor?.label === 'Step back' && canvas.dataset.rearPage) return;
      return monitor;
    }
    if (__GAME__ && bench && (atBench() || focusedAtBench())) {
      const part = bench.pick(ray);
      const action = part && cultureAction(part);
      if (action) return action;
      // The focused worktop has one exit prompt. Empty space stays inert.
      if (focusedAtBench()) return;
    }
    if (deck.isActive()) return maintenance?.hit(ray) ?? goggles?.hit(ray) ?? specimens?.hit(ray) ?? work?.hit(ray) ?? deck.hit(ray) ?? (deck.nearPilot() ? cab.hit(ray) : undefined);
    if(canvas.dataset.camera==='cockpit')return resonance?.hit(ray) ?? systemHit(event) ?? cab.hit(ray);
  }
  function hideTag(){
    tag.hidden=true;canvas.classList.remove('interactive','over-dial');
  }
  function hover(e:PointerEvent,drag:boolean){
    if(drag||e.pointerType==='touch'||dialog.open)return hideTag();
    const a=hit(e);
    if(!a)return hideTag();
    tag.textContent=a.startDrag ? a.label + ' · Drag' : a.label;
    tag.hidden=false;
    canvas.classList.add('interactive');
    canvas.classList.toggle('over-dial',!!a.startDrag);
    const r=canvas.getBoundingClientRect();
    tag.style.left=Math.max(5,Math.min(r.width-tag.offsetWidth-6,e.clientX-r.left+14))+'px';
    tag.style.top=Math.max(4,e.clientY-r.top-40)+'px';
  }
  canvas.addEventListener('pointerleave',hideTag);
  canvas.addEventListener('pointerdown',hideTag);
  let previous=performance.now();
  let shadowTime=-1;
  document.addEventListener('visibilitychange',()=>{previous=performance.now()});
  function update(drive:Voyage['drive'],pose:Voyage['pose'],reduced:boolean) {
    const now=performance.now();
    // Loading the scene can take seconds on a slow GPU. Start the saved clock at handover.
    const dt=__GAME__ && canvas.dataset.ready !== "true" ? 0 : Math.max(0,(now-previous)/1000);
    previous=now;
    ctx.dt=dt;ctx.time+=dt;
    if (__GAME__ && ctx.fieldLog && !document.hidden) {
      ctx.fieldLog.journeySeconds = (ctx.fieldLog.journeySeconds ?? 0) + dt;
    }
    ctx.drive=drive; ctx.throttle=Number(canvas.dataset.throttle);ctx.pose=pose;
    ctx.grade=Number(canvas.dataset.grade)||0;ctx.phase=Number(canvas.dataset.phase)||0;
    ctx.sound=canvas.dataset.sound==='on';ctx.reduced=reduced;
    if (__GAME__ && field) {
      if (!devControls()) ctx.flow = true;
      if (ctx.fieldLog?.grafted) {
        if (canvas.dataset.faults !== undefined || canvas.dataset.stormStage !== 'clear' || ctx.storm) {
          tickCondition(ctx, true);
          canvas.dataset.storm = '0';
          advise?.();
        }
        if (ctx.flow) ctx.hour = (ctx.hour + dt / 300) % 24;
        cab.recordRoute();
        return false;
      }
      const worms = field.onWorms();
      if (canvas.dataset.onWorms !== String(worms)) canvas.dataset.onWorms = String(worms);
      tickCondition(ctx, canvas.dataset.stable === 'true', worms);
      field.refreshEquipment();
    }
    if(ctx.flow) ctx.hour=(ctx.hour+dt/300)%24;
    const h=dialTime(ctx.hour);
    if(time.textContent!==h)time.textContent=h;
    canvas.dataset.hour=ctx.hour.toFixed(3);
    canvas.dataset.storm=String(ctx.storm);
    canvas.dataset.headlights=String(ctx.headlights);
    cab.update();deck.updateLife(ctx);
    if (__GAME__) room?.();
    if (__GAME__) { systems?.update(); maintenance?.update(); specimens?.update(); work?.update(); resonance?.update(); goggles?.update(); advise?.(canvas.dataset.maintenanceFaults ? maintenance?.actions()[0] : undefined); }
    const changed=Math.abs(ctx.hour-shadowTime)>.01;
    if(changed)shadowTime=ctx.hour;
    return changed;
  }
  const controls = { ctx, hit, hover, update };
  return {
    ...controls,
    ...(__GAME__ ? {
      showThrottle, contextActions, bench, renderBench,
      openClipboard: cab.openClipboard,
      markWaypoint: cab.markWaypoint,
      recoverGoggles() { return goggles?.recover() ?? false; },
      stopResonance() { resonance?.stop(); },
      openLabRecording() { work?.openLabRecording(); },
      repairAtMonitor(target: Fault) { resonance?.open(target, true); },
      refreshDrive() { refreshDriveControls?.(); },
      captureInstruments: cab.captureInstruments,
      restoreInstruments: cab.restoreInstruments,
      resetTimer() { previous = performance.now(); },
      setRadioDuck(value: number) {
        ctx.radioDuck = value;
        cab.refreshReceiver();
      },
      setVolume(value: number) {
        ctx.gameVolume = value;
        cab.refreshReceiver();
      },
      setSound(value: boolean) {
        ctx.sound = value;
        cab.refreshReceiver();
      },
    } : {}),
  } as typeof controls & {
    bench?: ReturnType<typeof createCultureBench>;
    renderBench(reveal?: number): void;
    stopResonance(): void;
    openLabRecording(): void;
    repairAtMonitor(target: Fault): void;
    showThrottle(): void;
    contextActions(): Action[];
    openClipboard?(): void;
    markWaypoint?(point: PointToMark): boolean;
    recoverGoggles(): boolean;
    refreshDrive(): void;
    captureInstruments(): Pick<Journey, 'radio' | 'route'>;
    restoreInstruments(save: Journey): void;
    resetTimer(): void;
    setRadioDuck(value: number): void;
    setVolume(value: number): void;
    setSound(value: boolean): void;
  };
}

import { createGoggles } from './goggles';
import { createSystemStatus } from './system-status';
import { createAdvisory } from './advisory';
import { createMaintenance } from './maintenance';
import { tickCondition, devControls, type Fault } from './condition';
import { createSpecimens, type SampleSite } from './specimens';
import { createFieldwork } from './fieldwork';
import type { WellId } from './chapter';
import { createResonance } from './resonance';
import { surveyGuidance } from './discovery';
import * as THREE from 'three';
import { clockPanel, dialTime, type Action, type Voyage } from './voyage';
import { makeCab } from './instruments';
import type { Journey } from './saves';

type Deck = ReturnType<typeof import('./deck-controls').setupDeck>;
type Base = Pick<Voyage, 'model'|'camera'|'scene'|'canvas'|'render'|'fieldLog'|'waypointPosition'|'pilotScope'>;
type FieldSystems = {
  monitorHit?(event: PointerEvent): Action | undefined;
  near(): SampleSite | undefined;
  harvestTarget?(): WellId | undefined;
  tapFieldwork?(): void;
  charge(): void;
  toggleDrone(): void;
  onWorms(): boolean;
  refreshEquipment(): void;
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
  const specimens = __GAME__ && field ? createSpecimens(ctx, field.near, field.tapFieldwork) : undefined;
  const resonance = __GAME__ && field ? createResonance(ctx, field.charge) : undefined;
  const work = __GAME__ && field ? createFieldwork(ctx, {
    harvestTarget: field.harvestTarget,
    markWaypoint: point => cab.markWaypoint?.(point) ?? false,
    openBunkResonance: () => resonance?.open('health', true),
    tap: field.tapFieldwork,
  }) : undefined;
  const openRepairs = () => resonance?.open(undefined, canvas.dataset.camera !== 'cockpit');
  const systems = __GAME__ && resonance ? createSystemStatus(ctx, () => resonance.available(true), target => resonance.open(target, true)) : undefined;
  const goggles = __GAME__ && field ? createGoggles(ctx, {
    toggleDrone: field.toggleDrone,
    openResonance: (target) => resonance?.open(target, canvas.dataset.camera !== 'cockpit'),
    connectStatus: button => systems?.connect(button),
  }) : undefined;
  const advise = __GAME__ && field ? createAdvisory(ctx,openRepairs) : undefined;
  const maintenance = __GAME__ && field ? createMaintenance(ctx, target => resonance?.open(target, true)) : undefined;
  const clock:Action = {label:'Clock & weather',run:ctx.clock};
  const sighting = __GAME__ ? document.createElement('button') : null;
  if (sighting) {
    const message = document.createElement('div');
    message.setAttribute('role', 'status');
    sighting.id = 'wreck-sighting';
    sighting.type = 'button';
    sighting.hidden = true;
    const title = document.createElement('strong');
    title.textContent = 'Wreck sighted · Clipboard updated';
    sighting.append(title, surveyGuidance);
    sighting.onclick = () => {
      sighting.hidden = true;
      cab.actions()[3].run();
    };
    message.append(sighting);
    canvas.parentElement!.append(message);
  }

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
    if (canvas.dataset.camera === 'monitor') {
      for (const id of ['rear-objectives', 'rear-status', 'drone-tab']) {
        const button = document.getElementById(id) as HTMLButtonElement | null;
        if (button && !button.disabled) actions.unshift({label: button.textContent!.trim(), run: () => button.click()});
      }
    }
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
  };
  get('hide-strip').onclick=toggleStrip;
  window.addEventListener('keydown',e=>{
    if (__GAME__ && canvas.dataset.droneRemote === 'true') return;
    if(dialog.open) {
      if(e.key==='Escape'){ e.preventDefault();close(); }
      e.stopImmediatePropagation();
      return;
    }
    if(e.ctrlKey||e.metaKey||e.altKey||e.repeat||e.target instanceof HTMLInputElement)return;
    switch(e.key.toLowerCase()){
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
    const dt=Math.max(0,(now-previous)/1000);
    previous=now;
    ctx.dt=dt;ctx.time+=dt;
    if (__GAME__ && ctx.fieldLog && !document.hidden) {
      ctx.fieldLog.journeySeconds = (ctx.fieldLog.journeySeconds ?? 0) + dt;
    }
    if (sighting && !sighting.hidden && ctx.fieldLog?.approachShown) sighting.hidden = true;
    ctx.drive=drive; ctx.throttle=Number(canvas.dataset.throttle);ctx.pose=pose;
    ctx.grade=Number(canvas.dataset.grade)||0;ctx.phase=Number(canvas.dataset.phase)||0;
    ctx.sound=canvas.dataset.sound==='on';ctx.reduced=reduced;
    if (__GAME__ && field) {
      if (!devControls()) ctx.flow = true;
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
    if (__GAME__) { systems?.update(); maintenance?.update(); specimens?.update(); work?.update(); resonance?.update(); goggles?.update(); advise?.(canvas.dataset.maintenanceFaults ? maintenance?.actions()[0] : undefined); }
    const changed=Math.abs(ctx.hour-shadowTime)>.01;
    if(changed)shadowTime=ctx.hour;
    return changed;
  }
  const controls = { ctx, hit, hover, update };
  return {
    ...controls,
    ...(__GAME__ ? {
      showThrottle, contextActions,
      recoverGoggles() { return goggles?.recover() ?? false; },
      stopResonance() { resonance?.stop(); },
      repairAtMonitor(target: Fault) { resonance?.open(target, true); },
      notifyWreck() {
        if (!sighting || ctx.fieldLog?.approachShown) return;
        sighting.hidden = false;
        window.setTimeout(() => { sighting.hidden = true; }, 12000);
      },
      refreshDrive() { refreshDriveControls?.(); },
      captureInstruments: cab.captureInstruments,
      restoreInstruments: cab.restoreInstruments,
      resetTimer() { previous = performance.now(); },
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
    stopResonance(): void;
    repairAtMonitor(target: Fault): void;
    showThrottle(): void;
    contextActions(): Action[];
    recoverGoggles(): boolean;
    notifyWreck(): void;
    refreshDrive(): void;
    captureInstruments(): Pick<Journey, 'radio' | 'route'>;
    restoreInstruments(save: Journey): void;
    resetTimer(): void;
    setVolume(value: number): void;
    setSound(value: boolean): void;
  };
}

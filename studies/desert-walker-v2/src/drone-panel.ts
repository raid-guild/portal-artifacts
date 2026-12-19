import type { DroneController, DronePreset } from './drone';
import { surveyName, type SurveySite } from './arrival';

type SurveyAccess = {
  nearby: () => SurveySite | undefined;
  blocked: () => string;
  start: (site: SurveySite, focus: HTMLElement) => void;
};

export function createDronePanel(
  drone: DroneController, canvas: HTMLCanvasElement, render: () => void, survey?: SurveyAccess,
) {
  const tab = document.querySelector<HTMLButtonElement>('#drone-tab')!;
  const panel = document.querySelector<HTMLElement>('#drone-panel')!;
  const launch = panel.querySelector<HTMLButtonElement>('#drone-launch')!;
  const recall = panel.querySelector<HTMLButtonElement>('#drone-recall')!;
  const expand = panel.querySelector<HTMLButtonElement>('#drone-expand')!;
  const controls = panel.querySelector<HTMLButtonElement>('#drone-controls-toggle')!;
  const status = panel.querySelector('#drone-status')!;
  const charge = panel.querySelector<HTMLMeterElement>('#drone-charge')!;
  const percent = panel.querySelector('#drone-charge-text')!;
  const heading = panel.querySelector('#drone-heading')!;
  const zoom = panel.querySelector('#drone-zoom')!;
  const presets = panel.querySelectorAll<HTMLButtonElement>('[data-drone-view]');
  const trim = panel.querySelectorAll<HTMLButtonElement>('[data-drone-pan], [data-drone-zoom]');
  const rear = document.querySelectorAll<HTMLButtonElement>('#rear-color, #rear-night');
  const exitRemote = __GAME__ ? document.createElement('button') : undefined;
  if (exitRemote) {
    exitRemote.type = 'button';
    exitRemote.id = 'close-drone-remote';
    exitRemote.textContent = 'Leave drone view';
    exitRemote.hidden = true;
    expand.after(exitRemote);
    exitRemote.onclick = () => leaveRemote();
  }
  const locked = () => __GAME__ ? canvas.dataset.droneLock ?? '' : '';
  const canRemote = () => __GAME__ &&
    (['deck', 'outside', 'cockpit', 'bunk'].includes(canvas.dataset.camera ?? '')) &&
    !['active', 'deploying'].includes(canvas.dataset.periscope ?? '');
  const surveyButton = __GAME__ && survey ? document.createElement('button') : undefined;
  const surveyHint = surveyButton ? document.createElement('span') : undefined;
  if (surveyButton && surveyHint) {
    surveyButton.type = 'button';
    surveyButton.id = 'drone-survey';
    surveyButton.hidden = true;
    surveyHint.id = 'drone-survey-hint';
    surveyHint.hidden = true;
    surveyButton.setAttribute('aria-describedby', surveyHint.id);
    launch.after(surveyButton);
    launch.parentElement!.after(surveyHint);
    surveyButton.onclick = () => {
      const site = survey?.nearby();
      const { phase, battery } = drone.snapshot;
      if (active && !locked() && site && canvas.dataset.drive === 'parked' && phase === 'docked' && battery >= .22) {
        survey?.start(site, surveyButton);
      }
    };
  }
  let active = false;
  let remote = false;
  let rearMode = rear[0];
  let lastState = '';

  function open(fromGoggles = false) {
    if (active || (fromGoggles ? !canRemote() : canvas.dataset.camera !== 'monitor')) return;
    active = true;
    remote = fromGoggles;
    lastState = '';
    panel.hidden = false;
    if (remote) {
      canvas.dataset.droneRemote = 'true';
      panel.dataset.remote = 'true';
      exitRemote!.hidden = false;
    } else {
      tab.setAttribute('aria-pressed', 'true');
      rearMode = Array.from(rear).find(button => button.getAttribute('aria-pressed') === 'true') ?? rearMode;
      for (const button of rear) button.setAttribute('aria-pressed', 'false');
    }
    render();
  }

  function close(keepFlying = false) {
    if (!active) return;
    active = false;
    panel.hidden = true;
    if (remote) {
      remote = false;
      delete canvas.dataset.droneRemote;
      delete panel.dataset.remote;
      exitRemote!.hidden = true;
    } else {
      tab.setAttribute('aria-pressed', 'false');
      for (const button of rear) button.setAttribute('aria-pressed', String(button === rearMode));
    }
    drone.setExpanded(false);
    if (!__GAME__ || !keepFlying) drone.recall();
    document.body.classList.remove('drone-expanded');
    showExpandedControls(false);
  }

  function showExpandedControls(visible: boolean) {
    panel.classList.toggle('drone-controls-visible', visible);
    controls.setAttribute('aria-expanded', String(visible));
    controls.textContent = visible ? 'Hide controls' : 'Controls';
  }

  function control(action: () => void) {
    action();
    render();
  }

  function leaveRemote() {
    control(close);
    document.querySelector<HTMLButtonElement>('#goggles-drone')?.focus({ preventScroll: true });
  }

  function toggleRemote() {
    if (remote) {
      leaveRemote();
      return;
    }
    const { battery, phase } = drone.snapshot;
    if (active || !canRemote() || locked() || battery < .22 || phase === 'returning') return;
    drone.launch();
    drone.setExpanded(true);
    open(true);
    exitRemote?.focus({ preventScroll: true });
  }

  tab.hidden = false;
  tab.onclick = () => active ? control(close) : open();
  for (const button of rear) button.addEventListener('click', () => {
    rearMode = button;
    if (active) control(close);
  });
  launch.onclick = () => { if (!locked()) control(() => drone.launch()); };
  recall.onclick = () => control(() => drone.recall());
  expand.onclick = () => { if (!remote) control(() => drone.setExpanded(!drone.expanded)); };
  controls.onclick = () => showExpandedControls(controls.getAttribute('aria-expanded') !== 'true');
  for (const button of presets) {
    button.onclick = () => {
      if (!locked()) control(() => drone.launch(button.dataset.droneView as DronePreset));
    };
  }
  for (const button of trim) {
    button.onclick = () => control(() => {
      if (button.dataset.dronePan) drone.pan(-Number(button.dataset.dronePan) * Math.PI / 12);
      else drone.zoom(Number(button.dataset.droneZoom) * .25);
    });
  }
  window.addEventListener('keydown', event => {
    if (document.querySelector('#context-wheel:not([hidden])')) return;
    if (event.key !== 'Escape' || !active || (!remote && canvas.dataset.camera !== 'monitor')) return;
    if (__GAME__ && document.querySelector('dialog[open]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (remote) leaveRemote();
    else if (drone.expanded) control(() => drone.setExpanded(false));
    else {
      control(close);
      tab.focus();
    }
  }, true);

  const labels = { docked: 'Docked', launching: 'Launching', survey: 'Surveying', returning: 'Returning' };
  return {
    open, close,
    ...(__GAME__ ? {
      prepareSurvey() {
        if (!active) {
          drone.recall();
          return;
        }
        const restoreFocus = panel.contains(document.activeElement);
        close();
        if (restoreFocus) canvas.focus({ preventScroll: true });
      },
    } : {}),
    get active() { return active; },
    toggleRemote,
    get remote() { return remote; },
    update() {
      const lock = locked();
      if (active && (remote ? !canRemote() || lock || drone.snapshot.phase === 'docked'
        : canvas.dataset.camera !== 'monitor')) close();
      const { phase, preset, battery, heading: degrees, zoom: scale, expanded, lowBattery } = drone.snapshot;
      const level = Math.round(battery * 100);
      const site = surveyButton && active && !remote ? survey?.nearby() : undefined;
      const surveyBlock = !site ? '' : lock || (canvas.dataset.drive !== 'parked' ? 'Park to start the survey.'
        : phase !== 'docked' ? 'Recall the drone to start the survey.'
          : battery < .22 ? 'Charge the drone to 22% to start the survey.' : survey?.blocked() || '');
      const state = [phase, preset, level, degrees, scale, expanded, lowBattery, lock].join('/')
        + (__GAME__ && site ? '/' + site + '/' + surveyBlock : '');
      if (lastState === state) return;
      lastState = state;
      canvas.dataset.dronePhase = phase;
      canvas.dataset.dronePreset = preset;
      canvas.dataset.droneBattery = String(level);
      canvas.dataset.droneHeading = String(degrees);
      canvas.dataset.droneExpanded = String(expanded);
      if (!active) return;
      if (surveyButton && surveyHint) {
        surveyButton.hidden = !site;
        surveyButton.disabled = !!surveyBlock;
        surveyButton.textContent = site === 'flowers' ? 'Survey blood blossoms' : site === 'worms' ? 'Survey worm bed'
          : !site || site === 'wreck' ? 'Survey Walker 17' : 'Survey ' + surveyName(site);
        surveyHint.hidden = !surveyBlock;
        surveyHint.textContent = surveyBlock;
      }
      document.body.classList.toggle('drone-expanded', expanded);
      controls.hidden = !expanded;
      if (!expanded && controls.getAttribute('aria-expanded') === 'true') showExpandedControls(false);
      const label = lock || (phase === 'docked' && level < 100
        ? 'Charging' : phase === 'returning' && lowBattery ? 'Low battery · Returning' : labels[phase]);
      if (status.textContent !== label) status.textContent = label;
      charge.value = level;
      percent.textContent = level + '%';
      heading.textContent = String(degrees).padStart(3, '0') + '°';
      zoom.textContent = Number(scale.toFixed(2)) + '×';
      launch.disabled = !!lock || phase !== 'docked' || battery < .22;
      recall.disabled = phase === 'docked' || phase === 'returning';
      expand.disabled = phase === 'docked';
      expand.textContent = expanded ? 'Return to monitor' : 'Full screen';
      for (const button of presets) {
        button.disabled = !!lock || phase === 'returning' || (phase === 'docked' && battery < .22);
        button.setAttribute('aria-pressed', String(button.dataset.droneView === preset));
      }
      for (const button of trim) button.disabled = phase !== 'survey';
    },
  };
}

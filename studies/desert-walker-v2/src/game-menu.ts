import { supportPass } from './support-pass';
import { afternoonLink } from './afternoon-link';
import { connectGamePwa } from './game-pwa';
import { listSaves, MAX_SAVE_BYTES, MAX_SAVE_NAME, MAX_SAVES, parseSave, removeSave, storageAvailable, writeSave,
  type Journey, type Slot } from './saves';
import { graphicsPresets, isGraphicsPreset, type GraphicsSettings } from './quality';
import './game-menu.css';
import { deleteAlbum } from './photos';
import { decorateTitle } from './expedition-report';
import { openJourneyArchive } from './journey-archive';
import { replayJourney } from './archive-replay';
import type { Ending } from './ending-credits';
import { oasisX, oasisZ, parkClearance, shorePoint } from './shore';
import { clickToLook, controls, keyLabel, lookSettings, resetControls, setClickToLook,
  setControlBinding, setLookSettings, type Control } from './control-preferences';

export type Session = {
  intro(): void;
  capture(): Journey;
  pause(value: boolean): void;
  sound(value: boolean): void;
  volume(value: number): void;
  graphics(settings: GraphicsSettings): void;
  replay(ending: Ending, snapshot: Slot, onExit: () => void): boolean;
};

type Settings = GraphicsSettings & { sound: boolean; volume: number };
type Page = 'pause' | 'new' | 'saves' | 'settings' | 'controls' | 'notes' | 'credits' | 'install' | 'archive' | 'rename' | 'delete';

const settingsKey = 'walker:game-settings:v1';
const startHour = 15.5;

function settingsFromStorage(): Settings {
  const settings: Settings = { sound: true, volume: .5, quality: 'auto', fps: false };
  try {
    const saved = JSON.parse(localStorage.getItem(settingsKey) ?? '{}') as Partial<Settings> | null;
    if (isGraphicsPreset(saved?.quality)) settings.quality = saved.quality;
    if (typeof saved?.fps === 'boolean') settings.fps = saved.fps;
    if (typeof saved?.sound === 'boolean') settings.sound = saved.sound;
    if (typeof saved?.volume === 'number' && Number.isFinite(saved.volume)) {
      settings.volume = Math.max(0, Math.min(1, saved.volume));
    }
  } catch { /* A missing preference or unavailable storage uses defaults. */ }
  return settings;
}

function text<K extends keyof HTMLElementTagNameMap>(tag: K, content: string, className = '') {
  const element = document.createElement(tag);
  element.textContent = content;
  if (className) element.className = className;
  return element;
}

function button(label: string, run: () => void, id = '') {
  const element = text('button', label);
  element.type = 'button';
  if (id) element.id = id;
  element.addEventListener('click', run);
  return element;
}

function clock(hour: number) {
  const minute = Math.floor((hour % 24) * 60);
  return String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0');
}

function weather(storm: number) {
  return storm >= .6 ? 'Sandstorm' : storm >= .23 ? 'Blowing sand' : 'Clear';
}

function slotId() {
  const random = crypto.getRandomValues(new Uint32Array(3));
  return Array.from(random, value => value.toString(36)).join('-');
}

function exportSlot(slot: Slot) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(slot, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'walker-' + (slot.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'journey') + '.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15_000);
}

function titleWind() {
  let audio: AudioContext | undefined;
  let level: GainNode | undefined;
  function initialize() {
    const context = new AudioContext();
    const wind = context.createBufferSource();
    const length = context.sampleRate * 5;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const samples = buffer.getChannelData(0);
    let noise = 0;
    for (let i = 0; i < length; i++) {
      noise += .026 * (Math.random() * 2 - 1 - noise);
      const phase = i / length * Math.PI * 2;
      const gust = .43 + .21 * Math.cos(phase) + .11 * Math.sin(2 * phase);
      const seam = Math.min(1, i / 120, (length - 1 - i) / 120);
      samples[i] = noise * gust * seam;
    }
    wind.buffer = buffer;
    wind.loop = true;
    level = context.createGain();
    level.gain.value = 0;
    wind.connect(level).connect(context.destination);
    wind.start();
    audio = context;
  }
  return {
    play(storm: number, volume: number) {
      try {
        if (!audio) initialize();
        if (audio?.state !== 'running') void audio?.resume().catch(() => {});
        if (audio && level) level.gain.setTargetAtTime(volume * (.12 + storm * .3), audio.currentTime, .15);
      } catch { /* The title stays usable in browsers without Web Audio. */ }
    },
    stop() {
      if (audio && level) level.gain.setTargetAtTime(0, audio.currentTime, .045);
    },
    dispose() {
      void audio?.close().catch(() => {});
      audio = undefined;
      level = undefined;
    },
  };
}

export type LandfallCheckpoint = (pose: Journey['pose']) => 'saved' | 'full' | 'unavailable';

export function bootGame(start: (
  restore: Journey | undefined, id: string, checkpoint?: LandfallCheckpoint, persist?: () => boolean,
  beforeGraft?: () => boolean, reportSlot?: () => Slot | undefined, exportBeforePublication?: () => boolean,
) => Promise<Session | undefined>) {
  const main = document.querySelector('main')!;
  const canvas = document.querySelector<HTMLCanvasElement>('#walker')!;
  const instrument = document.querySelector<HTMLDialogElement>('#instrument')!;
  const settings = settingsFromStorage();
  const wind = titleWind();
  let windReady = false;
  let storm = 0;
  let session: Session | undefined;
  let active: Slot | undefined;
  let starting = false;
  let paused = false;
  let page: Page | undefined;
  let lastFocus: HTMLElement | null = null;
  let discardOnExit = false;
  let replaying = false;
  let closeArchive: (() => void) | undefined;
  let saves = listSaves();
  let saveError = '';
  let pausedSound = false;
  let checkpointExport: Slot | undefined;
  new MutationObserver(() => {
    if (session && active) saveCurrent();
  }).observe(canvas, { attributes: true, attributeFilter: ['data-arrived'] });

  document.title = 'The Long Crossing';
  document.body.classList.add('game', 'quiet');
  main.hidden = true;
  main.inert = true;
  const stripToggle = document.querySelector<HTMLButtonElement>('#hide-strip')!;
  stripToggle.textContent = 'Show controls';
  stripToggle.setAttribute('aria-pressed', 'true');

  const title = document.createElement('section');
  title.id = 'game-title';
  title.setAttribute('aria-labelledby', 'game-title-heading');
  title.innerHTML = `
    <div class="game-title-art" aria-hidden="true">
      <div class="game-dust"></div>
    </div>
    <div class="game-title-copy">
      <h1 id="game-title-heading">The Long<br> Crossing</h1>
      <nav class="game-title-actions" aria-label="Main menu"></nav>
      <p class="game-save-detail" id="title-save-detail" hidden></p>
      <p id="game-title-status" role="status" hidden></p>
    </div>`;

  const titleActions = title.querySelector('nav')!;
  const titleDetail = title.querySelector<HTMLElement>('#title-save-detail')!;
  const titleStatus = title.querySelector<HTMLElement>('#game-title-status')!;
  const endingStamp = text('p', '', 'title-ending-stamp');
  endingStamp.id = 'title-ending-stamp';
  endingStamp.hidden = true;
  titleDetail.after(endingStamp);
  const continueButton = button('Continue Journey', () => saves[0] && void embark(saves[0]), 'continue-journey');
  continueButton.setAttribute('aria-describedby', 'title-save-detail');
  const newButton = button('New Journey', () => show('new'), 'new-journey');
  const notes = document.querySelector<HTMLTemplateElement>('#playtest-notes')!.content;
  const log = button('Playtest Notes', () => show('notes'), 'game-notes');
  log.append(text('span', notes.querySelector('article')!.dataset.version!, 'log-badge'));
  const creditsRow = document.createElement('div');
  creditsRow.className = 'title-credits-row';
  creditsRow.append(button('Credits', () => show('credits'), 'game-credits'), supportPass());
  titleActions.append(
    continueButton,
    newButton,
    button('Saved Journeys', () => show('saves'), 'saved-journeys'),
    button('Journey Archive', () => show('archive'), 'journey-archive'),
    button('Settings', () => show('settings'), 'game-settings'),
    log,
    creditsRow,
  );

  const menuButton = button('Menu', openPause, 'game-menu');
  menuButton.setAttribute('aria-keyshortcuts', 'Escape');
  menuButton.setAttribute('aria-haspopup', 'dialog');
  document.querySelector('#voyage-nav')!.append(menuButton);
  const dialog = document.createElement('dialog');
  dialog.id = 'game-dialog';
  dialog.setAttribute('aria-labelledby', 'game-dialog-title');
  dialog.className = 'game-dialog';
  const dialogHead = document.createElement('div');
  dialogHead.className = 'game-dialog-head';
  const heading = text('h2', '');
  heading.id = 'game-dialog-title';
  const back = button('Back', backFromPage, 'game-back');
  dialogHead.append(heading, back);
  const dialogBody = document.createElement('div');
  dialogBody.className = 'game-dialog-body';
  const dialogStatus = text('p', '', 'game-dialog-status');
  dialogStatus.setAttribute('role', 'status');
  dialogStatus.hidden = true;
  dialog.append(dialogHead, dialogBody, dialogStatus);
  document.body.append(title, dialog);

  const installActions = text('div', '', 'game-pwa');
  const installGame = button('Install Game', () => void pwa?.install(), 'game-install');
  const applyUpdate = button('Apply Update', () => pwa?.update(), 'game-update');
  const installStatus = text('p', '');
  installStatus.id = 'game-offline-status';
  installStatus.setAttribute('role', 'status');
  installActions.append(installGame, applyUpdate, installStatus);
  const pwa = connectGamePwa({
    isIdle: () => !starting && !session && !title.hidden && !dialog.open,
    showInstallHelp: () => show('install'),
    render({ canInstall, hasUpdate, status }) {
      installGame.hidden = !canInstall;
      applyUpdate.hidden = !hasUpdate;
      applyUpdate.disabled = status === 'Applying update…';
      installStatus.hidden = !status;
      if (installStatus.textContent !== status) installStatus.textContent = status;
      installActions.hidden = !canInstall && !hasUpdate && !status;
    },
  });
  if (pwa) endingStamp.after(installActions);

  function refreshTitle() {
    saves = listSaves();
    const latest = saves[0];
    decorateTitle(title, latest);
    const hour = latest?.journey.hour ?? startHour;
    storm = latest?.journey.storm ?? 0;
    const night = hour >= 19.5 || hour < 5.5;
    const dusk = !night && (hour < 7.5 || hour >= 17.5);
    title.dataset.light = night ? 'night' : dusk ? 'twilight' : 'day';
    title.dataset.weather = weather(storm).toLowerCase().replace(' ', '-');
    title.style.setProperty('--storm', String(storm));
    continueButton.hidden = !latest;
    titleDetail.hidden = !latest;
    const endings: string[] = [];
    if (saves.some(slot => slot.journey.fieldLog?.contractFulfilled)) endings.push('Contract fulfilled');
    if (saves.some(slot => slot.journey.fieldLog?.chapter?.culture?.gardenerFrom !== undefined)) endings.push('The Gardener');
    if (saves.some(slot => slot.journey.fieldLog?.grafted)) endings.push('Project Graft');
    endingStamp.hidden = !endings.length;
    endingStamp.textContent = [...endings, endings.length + ' of 3 endings discovered'].join(' · ');
    titleDetail.textContent = latest ? latest.name + ' · ' + clock(hour) + ' · ' + weather(storm) : '';
    titleActions.querySelectorAll('button').forEach(element => {
      element.toggleAttribute('data-primary', element === (latest ? continueButton : newButton));
    });
    updateTitleWind();
  }

  function updateTitleWind() {
    if (windReady && settings.sound && !document.hidden && !starting && !session) wind.play(storm, settings.volume);
    else wind.stop();
  }

  function syncSound(value: boolean) {
    settings.sound = value;
    if (paused) pausedSound = value;
    session?.sound(value);
    storeSettings();
  }

  function storeSettings() {
    try {
      localStorage.setItem(settingsKey, JSON.stringify(settings));
    } catch {
      notify('Preferences will last for this visit.');
    }
    updateTitleWind();
  }

  function notify(message: string) {
    const status = dialog.open ? dialogStatus : titleStatus;
    status.textContent = message;
    status.hidden = !message;
  }

  function captureSlot() {
    if (session && active && !replaying) return { ...active, journey: session.capture() };
    return active;
  }

  function exportBeforePublication() {
    try {
      const slot = captureSlot();
      if (!slot) return false;
      const label = ' · Before Publication';
      exportSlot({ ...slot, name: slot.name.slice(0, MAX_SAVE_NAME - label.length) + label, savedAt: Date.now() });
      return true;
    } catch {
      return false;
    }
  }

  function saveCurrent(report = false) {
    if (!session || !active || replaying) return false;
    try {
      const next: Slot = { ...active, savedAt: Date.now(), journey: session.capture() };
      writeSave(next);
      active = next;
      saveError = '';
      if (report) notify('Journey saved.');
      return true;
    } catch {
      saveError = 'Could not save on this device. Export a copy from the pause menu to keep your progress.';
      if (report) notify(saveError);
      return false;
    }
  }

  const saveBeforeLandfall: LandfallCheckpoint = pose => {
    if (!session || !active || replaying) return 'unavailable';
    const current = listSaves();
    if ((active.checkpointFor && !active.checkpointKind) ||
        current.some(slot => slot.checkpointFor === active?.id && !slot.checkpointKind)) return 'saved';
    const angle = Math.atan2(pose.z - oasisZ, pose.x - oasisX);
    const point = shorePoint(angle, parkClearance + 11);
    const journey = session.capture();
    journey.pose = { x: oasisX + point.x, z: oasisZ + point.z, yaw: Math.atan2(point.z, -point.x) };
    const { x, z } = journey.pose;
    journey.route.splice(Math.max(0, journey.route.length - 1), 1, { x, z });
    journey.arrived = false;
    journey.stable = false;
    if (journey.fieldLog) journey.fieldLog.cruiseSeconds = 0;
    const label = ' · Before Sirocco';
    let id = slotId();
    while (id === active.id || current.some(slot => slot.id === id)) id = slotId();
    const checkpoint: Slot = {
      version: 1, id, name: active.name.slice(0, MAX_SAVE_NAME - label.length) + label,
      savedAt: Math.max(0, Date.now() - 1), checkpointFor: active.id, journey,
    };
    if (current.length >= MAX_SAVES - Number(!current.some(slot => slot.id === active?.id))) {
      checkpointExport = checkpoint;
      return 'full';
    }
    try {
      writeSave(checkpoint);
      return 'saved';
    } catch {
      checkpointExport = checkpoint;
      return 'unavailable';
    }
  };

  function saveBeforeGraft() {
    if (!session || !active || replaying) return false;
    const journey = session.capture();
    if (!journey.fieldLog || journey.fieldLog.grafted) return false;
    const current = listSaves();
    const prior = current.find(slot => slot.checkpointFor === active?.id && slot.checkpointKind === 'graft');
    if (!prior && current.length >= MAX_SAVES - Number(!current.some(slot => slot.id === active?.id))) return false;
    let id = prior?.id ?? slotId();
    while (!prior && (id === active.id || current.some(slot => slot.id === id))) id = slotId();
    const label = ' · Before Graft';
    try {
      writeSave({
        version: 1, id, name: prior?.name ?? active.name.slice(0, MAX_SAVE_NAME - label.length) + label,
        savedAt: Math.max(0, (active.savedAt || Date.now()) - 1), checkpointFor: active.id,
        checkpointKind: 'graft', journey,
      });
      return true;
    } catch {
      return false;
    }
  }

  async function embark(slot?: Slot, newName = 'First crossing', ending?: Ending) {
    if (starting || session) return;
    const restore = ending && slot ? replayJourney(slot, ending) : slot?.journey;
    if (ending && !restore) {
      notify('That ending has not been discovered on this journey.');
      return;
    }
    replaying = !!ending;
    starting = true;
    wind.dispose();
    closeArchive?.();
    closeArchive = undefined;
    dialog.close();
    titleActions.inert = true;
    title.dataset.loading = 'true';
    notify(ending ? 'Opening the archived cinematic…' : slot ? 'Returning to your Walker…' : 'Preparing the Walker…');
    main.hidden = false;
    try {
      // Give the loading indicator a paint before setting up the WebGL scene.
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const id = slot?.id ?? slotId();
      const live = await start(
        restore, id, ending ? undefined : saveBeforeLandfall, () => saveCurrent(),
        ending ? undefined : saveBeforeGraft, captureSlot, ending ? undefined : exportBeforePublication,
      );
      if (!live) throw new Error('Walker did not initialize.');
      session = live;
      active = slot ?? { version: 1, id, name: newName, savedAt: Date.now(), journey: live.capture() };
      session.graphics(settings);
      session.volume(settings.volume);
      session.sound(settings.sound);
      document.getElementById('sound')?.addEventListener('click', () => {
        if (paused || replaying) return;
        settings.sound = canvas.dataset.sound === 'on';
        storeSettings();
      });
      main.inert = false;
      title.hidden = true;
      document.body.classList.add('game-playing');
      canvas.focus({ preventScroll: true });
      if (ending && slot) {
        if (!live.replay(ending, slot, () => returnToArchive(slot))) throw new Error('Cinematic unavailable.');
        return;
      }
      live.intro();
      saveCurrent();
      window.setInterval(() => { if (!paused && !document.hidden) saveCurrent(); }, 15_000);
    } catch (error) {
      console.error(error);
      main.hidden = true;
      title.hidden = false;
      titleActions.inert = false;
      const retry = ending && slot ? () => returnToArchive(slot) : () => location.reload();
      titleActions.replaceChildren(button(ending ? 'Return to Journey Archive' : 'Reload and try again', retry, 'retry-journey'));
      notify(ending ? 'The cinematic could not open.' : 'The Walker could not start.');
      document.querySelector<HTMLButtonElement>('#retry-journey')?.focus();
    } finally {
      delete title.dataset.loading;
      titleActions.inert = false;
      starting = false;
    }
  }

  function returnToArchive(slot: Slot) {
    history.replaceState(history.state, '', '#journey-archive=' + encodeURIComponent(slot.id));
    location.reload();
  }

  function openPause() {
    if (!session || replaying || paused || canvas.dataset.retrieval || document.getElementById('retrieval-confirm-dialog')?.matches('[open]')) return;
    if (instrument.open) document.getElementById('put-down')?.click();
    paused = true;
    pausedSound = canvas.dataset.sound === 'on';
    settings.sound = pausedSound;
    session.pause(true);
    main.inert = true;
    saveCurrent();
    show('pause');
    if (saveError) notify(saveError);
  }

  function resume() {
    if (!session || !paused) return;
    dialog.close();
    page = undefined;
    paused = false;
    main.inert = false;
    session.sound(pausedSound);
    session.pause(false);
    canvas.focus({ preventScroll: true });
  }

  let editingKey: ((event: KeyboardEvent) => boolean) | undefined;
  let controlsFromSettings = false;

  function backFromPage() {
    if (page === 'controls' && controlsFromSettings) {
      controlsFromSettings = false;
      show('settings');
      document.getElementById('settings-controls')?.focus();
      return;
    }
    if (page === 'rename' || page === 'delete') return show('saves');
    if (paused && page === 'pause') return resume();
    if (paused) return show('pause');
    closeArchive?.();
    closeArchive = undefined;
    dialog.close();
    page = undefined;
    lastFocus?.focus();
  }

  function show(next: Page, slot?: Slot, reopenEnding = false) {
    editingKey = undefined;
    closeArchive?.();
    closeArchive = undefined;
    page = next;
    dialog.dataset.page = next;
    if (!dialog.open) {
      lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
    }
    dialogBody.replaceChildren();
    dialogBody.scrollTop = 0;
    dialogStatus.hidden = true;
    switch (next) {
      case 'pause':
        heading.textContent = 'Journey paused';
        drawPause();
        break;
      case 'new':
        heading.textContent = 'New journey';
        drawName();
        break;
      case 'saves':
        heading.textContent = 'Saved journeys';
        drawSaves();
        break;
      case 'archive': {
        heading.textContent = 'Journey Archive';
        const current = paused ? captureSlot() : undefined;
        const slots = listSaves();
        if (current) {
          const index = slots.findIndex(saved => saved.id === current.id);
          if (index === -1) slots.unshift(current);
          else slots[index] = current;
        }
        closeArchive = openJourneyArchive(dialogBody, {
          slots, initial: slot ?? current, newId: slotId, changed: () => refreshTitle(),
          startOnEndings: reopenEnding,
          replay: paused ? undefined : (selected, ending) => void embark(selected, selected.name, ending),
        });
        break;
      }
      case 'settings':
        heading.textContent = 'Settings';
        drawSettings();
        break;
      case 'controls':
        heading.textContent = 'Controls';
        drawControls();
        break;
      case 'notes':
        heading.textContent = 'Playtest Notes';
        dialogBody.append(notes.cloneNode(true));
        break;
      case 'credits':
        heading.textContent = 'Credits';
        drawCredits();
        break;
      case 'install':
        heading.textContent = 'Install Game';
        dialogBody.append(
          text('p', 'In Safari, tap Share, then Add to Home Screen. Open the game using the new icon.', 'game-note'),
          text('p', 'To bring an existing journey and its photos along, export it from Journey Archive and import the bundle after installing.', 'game-note'),
        );
        break;
      case 'rename':
        heading.textContent = 'Rename journey';
        if (slot) drawName(slot);
        break;
      case 'delete':
        heading.textContent = 'Delete journey?';
        if (slot) drawDelete(slot);
        break;
    }
    dialogBody.querySelector<HTMLElement>('[data-initial-focus]')?.focus({ preventScroll: true });
    if (!dialog.contains(document.activeElement)) back.focus({ preventScroll: true });
  }

  function drawPause() {
    if (!active) return;
    const actions = document.createElement('div');
    actions.className = 'game-dialog-actions';
    const resumeButton = button('Resume Journey', resume, 'resume-journey');
    resumeButton.dataset.initialFocus = '';
    actions.append(
      resumeButton,
      button('Save Journey', () => saveCurrent(true), 'save-journey'),
      button('Export save', () => {
        if (session && active) exportSlot({ ...active, savedAt: Date.now(), journey: session.capture() });
      }, 'export-current-journey'),
      button('Journey Archive', () => show('archive'), 'pause-archive'),
      button('Settings', () => show('settings'), 'pause-settings'),
      button('Controls', () => show('controls'), 'game-controls'),
      button('Save & Return to Title', () => {
        if (saveCurrent(true)) location.reload();
        else {
          show('pause');
          notify(saveError);
        }
      }, 'return-to-title'),
    );
    if (checkpointExport) {
      actions.append(button('Export return checkpoint', () => {
        if (checkpointExport) exportSlot(checkpointExport);
      }, 'export-landfall-checkpoint'));
    }
    dialogBody.append(text('p', active.name + ' · ' + clock(session?.capture().hour ?? startHour), 'game-note'),
      actions, text('p', 'Saved journeys resume parked in the pilot seat. Live progress stays paused while this menu is open.', 'game-note'));
    if (checkpointExport) {
      dialogBody.append(text('p', canvas.dataset.returnCheckpoint === 'full'
        ? 'Save slots are full. Export the return checkpoint above.'
        : 'Export the return checkpoint to keep it.', 'game-note'));
    }
    if (active.journey.arrived) {
      dialogBody.append(text('p', 'Close the hatch, release the stabilizers and press Walk at the pilot station. The Walker turns toward open sand.', 'game-note'));
    }
    if (saveError) {
      dialogBody.append(button('Return without saving', () => {
        dialogBody.replaceChildren(
          text('p', 'Return to the title and discard progress since your last successful save?'),
          button('Keep playing', () => show('pause')),
          button('Discard and return', () => {
            discardOnExit = true;
            location.reload();
          }),
        );
      }));
    }
  }

  function drawName(slot?: Slot) {
    const form = document.createElement('form');
    form.className = 'game-name-form';
    const label = text('label', 'Journey name');
    label.htmlFor = 'journey-name';
    const input = document.createElement('input');
    input.id = 'journey-name';
    input.maxLength = MAX_SAVE_NAME;
    input.type = 'text';
    input.required = true;
    input.autocomplete = 'off';
    input.value = slot?.name ?? 'First crossing';
    input.dataset.initialFocus = '';
    input.addEventListener('focus', () => input.select());
    const submit = text('button', slot ? 'Rename' : 'Begin Journey');
    submit.id = 'start-journey';
    submit.type = 'submit';
    if (!slot) form.append(text('p', 'Basin survey contract · Update the chart. Verify surface water at Sirocco. Advise on the next settlement window.', 'game-note'));
    form.append(label, input, submit);
    form.addEventListener('submit', event => {
      event.preventDefault();
      const name = input.value.trim();
      if (!name) {
        notify('Enter a journey name.');
        input.focus();
        return;
      }
      if (slot) {
        try {
          writeSave({ ...slot, name });
          refreshTitle();
          show('saves');
        } catch { notify('Could not rename this journey.'); }
      } else if (listSaves().length >= MAX_SAVES) {
        notify('The save list is full. Export and delete a journey to make room.');
      } else {
        void embark(undefined, name);
      }
    });
    dialogBody.append(form);
    if (!slot) dialogBody.append(text('p', storageAvailable()
      ? 'Your crossing saves automatically on this device.'
      : 'Local storage is unavailable. Export a save from the pause menu before leaving.', 'game-note'));
  }

  function drawSaves() {
    const slots = listSaves();
    const list = document.createElement('ul');
    list.className = 'game-save-list';
    for (const slot of slots) {
      const row = document.createElement('li');
      row.dataset.slotId = slot.id;
      const rowActions = document.createElement('div');
      rowActions.className = 'game-row-actions';
      const actions: [string, string, () => void][] = [
        ['load', 'Load', () => void embark(slot)],
        ['archive', 'Archive', () => show('archive', slot)],
        ['rename', 'Rename', () => show('rename', slot)],
        ['export', 'Export', () => exportSlot(slot)],
        ['delete', 'Delete', () => show('delete', slot)],
      ];
      for (const [name, label, run] of actions) {
        const control = button(label, run);
        control.dataset.saveAction = name;
        control.setAttribute('aria-label', label + ' ' + slot.name);
        rowActions.append(control);
      }
      row.append(text('strong', slot.name),
        text('p', clock(slot.journey.hour) + ' · ' + weather(slot.journey.storm) + (slot.journey.arrived ? ' · Sirocco' : ''), 'game-note'),
        rowActions);
      list.append(row);
    }
    const file = document.createElement('input');
    file.id = 'import-journey';
    file.type = 'file';
    file.accept = 'application/json,.json';
    file.hidden = true;
    file.addEventListener('change', async () => {
      const selected = file.files?.[0];
      if (!selected) return;
      file.value = '';
      if (selected.size > MAX_SAVE_BYTES) {
        notify('This file is too large to be a Walker save.');
        return;
      }
      let imported: Slot;
      try {
        imported = parseSave(await selected.text());
      } catch {
        if (page === 'saves') notify('This file is not a supported Walker save.');
        return;
      }
      const current = listSaves();
      if (current.length >= MAX_SAVES) {
        if (page === 'saves') notify('The save list is full. Export and delete a journey to make room.');
        return;
      }
      try {
        if (current.some(saved => saved.id === imported.id)) imported.id = slotId();
        writeSave(imported);
        refreshTitle();
        if (page === 'saves') {
          show('saves');
          notify('Journey imported.');
        }
      } catch {
        if (page === 'saves') notify('Could not store this journey on this device.');
      }
    });
    dialogBody.append(slots.length ? list : text('p', 'No saved crossings yet.', 'game-note'),
      text('p', 'Journeys load parked in the pilot seat. Export a copy to move it to another browser.', 'game-note'),
      file, button('Import save', () => file.click(), 'open-import-journey'));
  }

  function drawDelete(slot: Slot) {
    dialogBody.append(text('p', 'Delete “' + slot.name + '” from this device? You can export a copy first.'),
      button('Export a copy', () => exportSlot(slot)),
      button('Delete journey', () => {
        try {
          removeSave(slot.id);
          void deleteAlbum(slot.id).catch(() => notify('Could not remove local photos.'));
          refreshTitle();
          show('saves');
          notify('Journey deleted.');
        } catch { notify('Could not delete this journey.'); }
      }, 'confirm-delete-journey'));
  }

  function drawSettings() {
    const fields = document.createElement('div');
    fields.className = 'game-settings-fields';
    const soundLabel = text('label', 'Sound');
    soundLabel.htmlFor = 'game-sound';
    const sound = document.createElement('input');
    sound.id = 'game-sound';
    sound.type = 'checkbox';
    sound.checked = paused ? pausedSound : settings.sound;
    sound.addEventListener('change', () => syncSound(sound.checked));
    const volumeLabel = text('label', 'Master volume');
    volumeLabel.htmlFor = 'game-volume';
    const volume = document.createElement('input');
    volume.id = 'game-volume';
    volume.type = 'range';
    volume.min = '0';
    volume.max = '100';
    volume.value = String(Math.round(settings.volume * 100));
    const volumeValue = text('output', volume.value + '%');
    volumeValue.id = 'game-volume-value';
    volumeValue.htmlFor = volume.id;
    volume.addEventListener('input', () => {
      settings.volume = volume.valueAsNumber / 100;
      volumeValue.value = volume.value + '%';
      session?.volume(settings.volume);
      storeSettings();
    });
    const adjust = document.createElement('div');
    adjust.className = 'game-volume-adjust';
    adjust.append(volume, volumeValue);
    const fullscreen = button(document.fullscreenElement ? 'Exit Fullscreen' : 'Enter Fullscreen', async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
        fullscreen.textContent = document.fullscreenElement ? 'Exit Fullscreen' : 'Enter Fullscreen';
      } catch { notify('Fullscreen is unavailable here.'); }
    }, 'game-fullscreen');
    fullscreen.disabled = !document.fullscreenEnabled;
    const qualityLabel = text('label', 'Graphics quality');
    qualityLabel.htmlFor = 'game-quality';
    const quality = document.createElement('select');
    quality.id = 'game-quality';
    for (const value of graphicsPresets) {
      quality.add(new Option(value[0].toUpperCase() + value.slice(1), value));
    }
    quality.value = settings.quality;
    quality.addEventListener('change', () => {
      if (!isGraphicsPreset(quality.value)) return;
      settings.quality = quality.value;
      session?.graphics(settings);
      storeSettings();
    });
    const fpsLabel = text('label', 'Show FPS');
    fpsLabel.htmlFor = 'game-fps';
    const fps = document.createElement('input');
    fps.id = 'game-fps';
    fps.type = 'checkbox';
    fps.checked = settings.fps;
    fps.addEventListener('change', () => {
      settings.fps = fps.checked;
      session?.graphics(settings);
      storeSettings();
    });
    fields.append(soundLabel, sound, volumeLabel, adjust, qualityLabel, quality, fpsLabel, fps);
    dialogBody.append(fields, fullscreen, button('Controls', () => {
      controlsFromSettings = true;
      show('controls');
    }, 'settings-controls'));
    if (session) {
      const strip = button(stripToggle.textContent ?? 'Show controls', () => {
        stripToggle.click();
        strip.textContent = stripToggle.textContent;
      }, 'game-toggle-strip');
      dialogBody.append(strip);
    }
  }

  function drawControls() {
    dialogBody.append(text('h3', 'View'));
    const fields = document.createElement('div');
    fields.className = 'game-settings-fields';

    const sensitivity = document.createElement('input');
    sensitivity.id = 'look-sensitivity';
    sensitivity.type = 'range';
    sensitivity.min = '50';
    sensitivity.max = '200';
    sensitivity.step = '5';
    const sensitivityLabel = text('label', 'Look sensitivity');
    sensitivityLabel.htmlFor = sensitivity.id;
    const sensitivityValue = text('output', '');
    sensitivityValue.htmlFor = sensitivity.id;
    const adjust = document.createElement('div');
    adjust.className = 'game-volume-adjust';
    adjust.append(sensitivity, sensitivityValue);

    const invert = document.createElement('input');
    invert.id = 'look-invert-y';
    invert.type = 'checkbox';
    const invertLabel = text('label', 'Invert vertical look');
    invertLabel.htmlFor = invert.id;

    const capture = document.createElement('input');
    capture.id = 'look-capture';
    capture.type = 'checkbox';
    const captureLabel = text('label', 'Click to look');
    captureLabel.htmlFor = capture.id;
    capture.addEventListener('change', () => setClickToLook(capture.checked));
    const applyLook = () => {
      setLookSettings({ sensitivity: sensitivity.valueAsNumber, invertY: invert.checked });
      sensitivityValue.value = sensitivity.value + '%';
    };
    invert.addEventListener('change', applyLook);
    sensitivity.addEventListener('input', applyLook);
    fields.append(sensitivityLabel, adjust, invertLabel, invert, captureLabel, capture);
    const captureHelp = text('p', 'Click empty space in the view to capture the mouse. Press Esc to release it.', 'game-note');
    captureHelp.id = 'look-capture-help';
    capture.setAttribute('aria-describedby', captureHelp.id);
    dialogBody.append(fields, captureHelp, text('h3', 'Keyboard'));
    const keyboard = document.createElement('div');
    keyboard.className = 'game-keyboard-bindings';
    const switches = new Map<Control, HTMLButtonElement>();
    const bindingStatus = text('p', 'Choose a binding to change it.', 'game-note game-binding-status');
    bindingStatus.id = 'game-binding-status';
    bindingStatus.setAttribute('role', 'status');
    let active: Control | undefined;
    function showBinding(action: Control) {
      const control = switches.get(action)!;
      const listening = active === action;
      control.textContent = listening ? 'Press a key' : keyLabel(action);
      control.setAttribute('aria-label', controls[action] + ', ' + (listening ? 'press a key' : keyLabel(action)));
      control.setAttribute('aria-pressed', String(listening));
    }
    function finishBinding(message = 'Choose a binding to change it.') {
      editingKey = undefined;
      const previous = active;
      active = undefined;
      if (previous) showBinding(previous);
      bindingStatus.textContent = message;
    }
    for (const action of Object.keys(controls) as Control[]) {
      const row = document.createElement('div');
      const control = button('', () => {
        if (active === action) {
          finishBinding('Binding unchanged.');
          return;
        }
        if (active) finishBinding();
        active = action;
        showBinding(action);
        bindingStatus.textContent = 'Press a letter or number. Esc cancels.';
        editingKey = event => {
          if (event.key === 'Tab') return false;
          event.preventDefault();
          if (event.key === 'Escape') {
            finishBinding('Binding unchanged.');
            return true;
          }
          if (event.repeat || event.isComposing) return true;
          if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) {
            bindingStatus.textContent = 'Use a letter or number by itself.';
            return true;
          }
          const error = setControlBinding(action, event.key.toLowerCase());
          if (error) bindingStatus.textContent = error;
          else {
            finishBinding(controls[action] + ' now uses ' + keyLabel(action) + '.');
            updateReference();
          }
          return true;
        };
      }, 'bind-' + action);
      control.setAttribute('aria-describedby', bindingStatus.id);
      control.addEventListener('blur', () => { if (active === action) finishBinding(); });
      row.append(text('span', controls[action]), control);
      keyboard.append(row);
      switches.set(action, control);
    }
    const reference = document.createElement('details');
    const summary = text('summary', 'Control reference');
    const reset = button('Reset controls', () => {
      resetControls();
      finishBinding('Default controls restored.');
      refreshPreferences();
    }, 'reset-controls');
    function refreshPreferences() {
      sensitivity.value = String(lookSettings().sensitivity);
      sensitivityValue.value = sensitivity.value + '%';
      invert.checked = lookSettings().invertY;
      capture.checked = clickToLook();
      switches.forEach((_, action) => showBinding(action));
      updateReference();
    }
    function updateReference() {
      reference.replaceChildren(summary, controlReference());
    }
    dialogBody.append(keyboard, bindingStatus, reset, reference);
    refreshPreferences();
  }

  function controlReference() {
    const definitions = document.createElement('dl');
    definitions.className = 'game-control-reference';
    for (const [control, description] of [
      ['Drive', `Use Walk / Park or press ${keyLabel('w')} or ${keyLabel('s')}. Drag the wheel or hold ${keyLabel('a')} or ${keyLabel('d')} to steer. ${keyLabel('q')} and ${keyLabel('e')} adjust the throttle.`],
      ['Periscope', `Pull the cockpit handle or press ${keyLabel('p')}. Drag or use the arrow keys to look. Scroll or use the zoom buttons. Mark sighting pins the ground under the reticle.`],
      ['Camera', 'Use the shutter on the drone or scope. Open Photos on the clipboard to caption or download a picture. Photos stay on this device and are separate from journey saves.'],
      ['Field papers', 'Check both sides of the pilot’s page. File a paper on foot, then open Filed papers on the clipboard to follow its bearings.'],
      ['Wells', 'Park near a bed and run Harvest in Resonance with the Pump House harvester. Collect jar specimens on foot. Regrowth takes 20 minutes of journey time.'],
      ['Samples', 'Look for samples on foot near the wreck and blossoms, or survey them from the rear drone console. The glass case is in the aisle.'],
      ['Resonance', `Use the drive unit or press ${keyLabel('r')} at the wheel. Charge up to cruise at 4× for one minute. Steering or parking cancels cruise.`],
      ['Repairs', 'Click a fault under the engine cover or either floor grate. You can also choose its circuit in Resonance or use a goggles shortcut. Recover aboard with Resonance or rest on the bunk for 35 seconds while parked. Ease below 90% to cool the drive. Full throttle still causes wear during 4× cruise.'],
      ['Goggles', `Recover and calibrate the goggles with Resonance, then press ${keyLabel('g')} to wear or stow them. Take photos on foot or call up the drone.`],
      ['Weather', 'Time passes naturally. When the wind rises, park and stabilize to avoid damage. Stay inside during sandstorms and keep clear of black worm beds.'],
      ['Look', 'Drag, swipe, or use the arrow keys. For nearby actions, right-click, press Shift+F10 or hold Inspect on a touch screen.'],
      ['Orders', 'Click the rear monitor. A lit ORDERS key signals an update. STATUS shows repairs. Use COLOR and NIGHT beside the zoom dial, then Step back to leave.'],
      ['Survey clipboard', `Click the paper chart or press ${keyLabel('j')} to check bearings, write notes and revisit discoveries.`],
      ['Explore', 'Stand up and use the movement bindings or hold the touch direction pad. Click the seat to sit.'],
      ['Interact', `Click switches and instruments, or use Inspect or ${keyLabel('i')} to find nearby actions.`],
      ['Menu', 'Use Menu or Escape. Escape closes an open instrument or inspection first.'],
      ['Control strip', `Press ${keyLabel('h')} or use Show controls in the options menu during a journey.`],
    ]) {
      definitions.append(text('dt', control), text('dd', description));
    }
    return definitions;
  }

  function drawCredits() {
    const support = text('p', '');
    support.append(supportPass('Buy the dev a beer'), ' · Pay what you want');
    const companion = text('section', '', 'credits-companion');
    companion.append(text('h3', 'Elsewhere on AdaCol2'), afternoonLink());
    dialogBody.append(text('p', 'Built by RaidGuild', 'guild-credit'),
      text('p', 'The Long Crossing is a Desert Walker game.'),
      text('p', 'The Walker, the Sirocco Oasis, and the survey voyage were developed for this project.'),
      text('p', 'Diesel recording by DAVESTALKER, CC0. Radio announcements by RaidGuild.'), companion, support);
  }

  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    backFromPage();
  });
  document.addEventListener('pointerdown', () => {
    windReady = true;
    updateTitleWind();
  }, { once: true, capture: true });
  window.addEventListener('keydown', event => {
    if (canvas.dataset.retrieval || document.getElementById('retrieval-confirm-dialog')?.matches('[open]')) return;
    if (!windReady) {
      windReady = true;
      updateTitleWind();
    }
    if (dialog.open) {
      if (editingKey?.(event)) {
        event.stopImmediatePropagation();
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        backFromPage();
      }
      event.stopImmediatePropagation();
      return;
    }
    if (document.pointerLockElement === canvas || document.querySelector('#context-wheel:not([hidden])')) return;
    if (event.key !== 'Escape' || !session || event.repeat || instrument.open || canvas.dataset.droneRemote === 'true' ||
        canvas.dataset.periscope === 'active' || canvas.dataset.periscope === 'deploying') return;
    const camera = canvas.dataset.camera;
    if (camera && ['bunk', 'hatch', 'porthole', 'monitor', 'outside', 'service', 'culture'].includes(camera)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    openPause();
  }, true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !paused) saveCurrent();
    updateTitleWind();
  });
  window.addEventListener('pagehide', () => {
    if (!discardOnExit) saveCurrent();
    wind.stop();
  });

  refreshTitle();
  const archiveHash = '#journey-archive=';
  if (location.hash.startsWith(archiveHash)) {
    const match = saves.find(slot => encodeURIComponent(slot.id) === location.hash.slice(archiveHash.length));
    history.replaceState(history.state, '', location.pathname + location.search);
    show('archive', match, true);
    lastFocus = document.getElementById('journey-archive');
  }
}

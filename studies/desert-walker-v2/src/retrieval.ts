import type { Object3D, Scene, WebGLRenderer } from 'three';
import { createRetrievalFilm, filmDuration } from './retrieval-film';
import { playEndingCredits, type Ending } from './ending-credits';
import { createGardenerFilm, gardenerBeats, gardenerDuration } from './gardener-film';
import { broadcastForestStart, createBroadcastReceiver, executiveStart } from './gardener-broadcast';
import { startGardenerScore } from './gardener-score';
import { startRetrievalScore } from './retrieval-score';
import { graftCues, graftDuration } from './graft-call';
import type { Slot } from './saves';
import { contractState, reportReady } from './research';
import { hasEnding } from './archive-replay';
import type { Voyage } from './voyage';
import './retrieval.css';

type Retrieval = {
  ctx: Voyage;
  renderer: WebGLRenderer;
  scene: Scene;
  model: Object3D;
  reduced: MediaQueryList;
  initialVolume: number;
  pause: (value: boolean) => void;
  persist: () => boolean;
  render: () => void;
  reportSlot?: () => Slot | undefined;
};

let skipFilm: (() => void) | undefined;

if (__GAME__) {
  window.addEventListener('keydown', event => {
    const stage = document.getElementById('walker')?.dataset.retrieval;
    if (!stage && !document.querySelector('#retrieval-confirm-dialog[open]')) return;
    // Preserve native button, Tab and dialog cancel behavior. Do not pass keys to the cabin.
    event.stopImmediatePropagation();
    if (stage === 'film' && event.key === 'Escape') {
      event.preventDefault();
      if (!event.repeat) skipFilm?.();
    }
  }, true);
}

function text(tag: 'h2' | 'p', words: string) {
  const element = document.createElement(tag);
  element.textContent = words;
  return element;
}

function button(id: string, label: string, act: () => void) {
  const element = document.createElement('button');
  element.type = 'button';
  element.id = id;
  element.textContent = label;
  element.onclick = act;
  return element;
}

export function playRetrieval(options: Retrieval) {
  const { ctx, persist, render } = options;
  const { canvas, fieldLog } = ctx;
  if (!fieldLog || !reportReady(fieldLog) || canvas.dataset.arrived !== 'true' ||
      canvas.dataset.drive !== 'parked' || canvas.dataset.retrieval || document.querySelector('dialog[open]')) return;
  const contract = contractState(fieldLog);
  if (contract !== 'active' && contract !== 'authorized') return;
  const replay = contract === 'authorized';
  const dialog = document.createElement('dialog');
  dialog.id = 'retrieval-confirm-dialog';
  dialog.className = 'game-dialog';
  const head = document.createElement('div');
  head.className = 'game-dialog-head';
  const title = text('h2', replay ? 'Review retrieval authorization' : 'Send survey report');
  title.id = 'retrieval-confirm-title';
  head.append(title);
  dialog.setAttribute('aria-labelledby', title.id);
  const body = document.createElement('div');
  body.className = 'game-dialog-body';
  const description = text('p', replay ? 'Review the authorization and the recorded retrieval sequence.'
    : 'Transmit the verified intake reading to Tyrell and request retrieval.');
  const detail = text('p', 'Your Walker remains assigned to you pending departure.');
  dialog.setAttribute('aria-describedby', 'retrieval-confirm-detail');
  detail.id = 'retrieval-confirm-detail';
  const report = text('p', '');
  report.setAttribute('role', 'alert');
  report.hidden = true;
  const actions = document.createElement('div');
  actions.className = 'game-dialog-actions';
  function confirm() {
    if (contractState(fieldLog!) !== contract) {
      dialog.close();
      return;
    }
    if (!replay) {
      fieldLog!.contractFulfilled = true;
      if (!persist()) {
        delete fieldLog!.contractFulfilled;
        report.textContent = 'The journey could not be saved. Make room in browser storage and try sending the report again.';
        report.hidden = false;
        return;
      }
    }
    dialog.close();
    startFilm(options, 'contract');
  }
  const cancel = button('cancel-retrieval', 'Back to Orders', () => dialog.close());
  actions.append(button('confirm-retrieval', replay ? 'Review authorization' : 'Transmit to Tyrell', confirm), cancel);
  body.append(description, detail, actions, report);
  dialog.append(head, body);
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (!canvas.dataset.retrieval) {
      canvas.focus({ preventScroll: true });
      render();
    }
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  cancel.focus({ preventScroll: true });
}

export function playGardener(options: Retrieval): boolean {
  const { canvas, fieldLog } = options.ctx;
  if (fieldLog?.chapter?.culture?.gardenerFrom === undefined ||
      canvas.dataset.retrieval || document.querySelector('dialog[open]')) return false;
  startFilm(options, 'gardener');
  return true;
}

type GraftFilm = { drawGraft(seconds: number, aspect: number): void };

export function playGraft(options: Retrieval & GraftFilm): boolean {
  const { canvas, fieldLog } = options.ctx;
  if (!fieldLog?.grafted || canvas.dataset.retrieval || document.querySelector('dialog[open]')) return false;
  startFilm(options, 'graft');
  return true;
}

export function replayEnding(options: Retrieval & Partial<GraftFilm>, ending: Ending, slot: Slot, onExit: () => void): boolean {
  if (!hasEnding(slot, ending) || options.ctx.canvas.dataset.retrieval ||
      document.querySelector('dialog[open]') || ending === 'graft' && !options.drawGraft) return false;
  startFilm({ ...options, reportSlot: () => slot }, ending, onExit);
  return true;
}

function startFilm(
  { ctx, renderer, scene, model, reduced, initialVolume, pause, persist, render, drawGraft, reportSlot }: Retrieval & Partial<GraftFilm>,
  ending: Ending,
  replayExit?: () => void,
) {
  const gardener = ending === 'gardener';
  const graft = ending === 'graft';
  const { canvas, fieldLog } = ctx;
  const main = canvas.closest('main')!;
  const wasInert = main.inert;
  const overlay = document.createElement('section');
  overlay.id = 'retrieval-film';
  overlay.setAttribute('role', 'region');
  overlay.dataset.ending = ending;
  overlay.setAttribute('aria-label', gardener ? 'The Gardener cinematic' : graft ? 'Project Graft cinematic' : 'Retrieval cinematic');
  const shotTitle = text('p', gardener || graft ? 'AdaCol2 · Salt basin' : 'AdaCol2 · Sirocco');
  shotTitle.id = 'retrieval-location';
  const caption = text('p', gardener ? 'Preparing the Gardener cinematic…' : '');
  caption.id = 'retrieval-captions';
  caption.setAttribute('aria-live', 'polite');
  const skip = button('skip-retrieval-film', 'Skip cinematic', roll);
  skip.setAttribute('aria-keyshortcuts', 'Escape');
  const broadcast = gardener ? createBroadcastReceiver() : undefined;
  if (broadcast) overlay.append(broadcast.receiver);
  overlay.append(shotTitle, caption, skip);

  canvas.dataset.retrieval = 'film';
  canvas.dataset.ending = ending;
  overlay.dataset.loading = String(gardener);
  main.inert = true;
  pause(true);
  let film: ReturnType<typeof createRetrievalFilm> | ReturnType<typeof createGardenerFilm> | undefined;
  const gardenScore = gardener ? startGardenerScore(initialVolume) : undefined;
  const score = gardenScore ?? startRetrievalScore(initialVolume, graft);
  const events = new AbortController();
  let start: number | undefined;
  let hiddenSince: number | undefined;
  let hiddenTime = 0;
  let frame: number | undefined;
  document.body.append(overlay);
  skipFilm = roll;
  skip.focus({ preventScroll: true });

  function roll() {
    if (skipFilm !== roll) return;
    skipFilm = undefined;
    events.abort();
    if (frame !== undefined) cancelAnimationFrame(frame);
    canvas.dataset.retrieval = 'credits';
    film?.dispose();
    overlay.remove();
    score.credits();
    const discoveries = new Set([
      ...(fieldLog?.chapter?.visited ?? []),
      ...(fieldLog?.chapter?.surveyed ?? []),
      ...(fieldLog?.chapter?.papers ?? []),
    ]).size + Number(!!fieldLog?.seen) + Number(!!fieldLog?.roamerSurveyed);
    const report = reportSlot?.();
    playEndingCredits(ctx, {
      distance: (report?.journey.distance ?? (Number(canvas.dataset.travel) || 0)) * 1.5,
      discoveries,
      specimens: fieldLog?.samples?.length ?? 0,
    }, replayExit ? leaveReplay : continueJourney, () => {
      if (replayExit) return leaveReplay();
      score.stop();
      persist();
      location.reload();
    }, ending, report, !!replayExit);
  }

  function leaveReplay() {
    score.stop();
    replayExit?.();
  }

  function continueJourney() {
    score.stop();
    delete canvas.dataset.retrieval;
    delete canvas.dataset.ending;
    main.inert = wasInert;
    pause(false);
    render();
    canvas.focus({ preventScroll: true });
  }

  function draw(now: number) {
    frame = undefined;
    if (document.hidden || start === undefined) return;
    const seconds = Math.max(0, now - start - hiddenTime) / 1000;
    if (seconds >= (graft ? graftDuration : gardener ? broadcastForestStart + gardenerDuration : filmDuration)) {
      roll();
      return;
    }
    let location = seconds >= 23.5 ? 'AdaCol2 · Low orbit'
      : seconds >= 17.2 ? 'AdaCol2 · Sirocco basin' : 'AdaCol2 · Sirocco';
    let line = seconds >= 1 && seconds < 6.5
      ? 'Tyrell Control · Survey received. Settlement window approved. Prepare for retrieval.' : '';
    if (graft) {
      location = seconds >= 4.1 && seconds < 16.5 ? 'Incoming · Tyrell Control' : 'AdaCol2 · Salt basin';
      line = '';
      for (const cue of graftCues) {
        if (cue.at > seconds) break;
        line = cue.caption;
      }
    }
    const forestTime = seconds - broadcastForestStart;
    if (broadcast) {
      const transmission = broadcast.frame(seconds);
      overlay.dataset.broadcastStage = transmission.stage;
      location = transmission.stage === 'forest' ? 'The Gardener' : 'AdaCol2 · Sirocco';
      line = transmission.caption;
      if (forestTime >= 0) {
        for (const beat of gardenerBeats) {
          if (beat.at > forestTime) break;
          location = beat.title;
          line = transmission.caption || beat.caption;
        }
      }
    }
    if (caption.textContent !== line) caption.textContent = line;
    if (shotTitle.textContent !== location) shotTitle.textContent = location;
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    try {
      if (drawGraft) {
        drawGraft(seconds, aspect);
      } else {
        gardenScore?.scene(seconds);
        film ??= createRetrievalFilm(renderer, scene, model);
        if ('dishFrame' in film) {
          if (forestTime < 0) film.dishFrame(seconds, aspect, reduced.matches, executiveStart, broadcastForestStart);
          else film.frame(forestTime, aspect, reduced.matches);
        } else film.frame(seconds, aspect, reduced.matches);
      }
    } catch (error) {
      unavailable(error);
      return;
    }
    frame = requestAnimationFrame(draw);
  }

  function unavailable(error: unknown) {
    if (skipFilm !== roll) return;
    console.warn(overlay.getAttribute('aria-label') + ' could not render.', error);
    roll();
  }

  function begin() {
    if (skipFilm !== roll) return;
    overlay.dataset.loading = 'false';
    start = performance.now();
    hiddenSince = document.hidden ? start : undefined;
    if (!document.hidden) draw(start);
  }

  document.addEventListener('visibilitychange', () => {
    if (start === undefined) return;
    if (document.hidden) {
      hiddenSince = performance.now();
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
    } else {
      if (hiddenSince !== undefined) hiddenTime += performance.now() - hiddenSince;
      hiddenSince = undefined;
      if (frame === undefined) frame = requestAnimationFrame(draw);
    }
  }, { signal: events.signal });
  if (gardener) {
    try {
      const planting = createGardenerFilm(renderer, canvas.dataset.qualityPreset === 'low' || renderer.getPixelRatio() < .85);
      film = planting;
      void planting.ready.then(begin, unavailable);
    } catch (error) {
      unavailable(error);
    }
  } else {
    begin();
  }
}

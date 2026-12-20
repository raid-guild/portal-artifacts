import type { Object3D, Scene, WebGLRenderer } from 'three';
import { createRetrievalFilm, filmDuration } from './retrieval-film';
import { playEndingCredits } from './ending-credits';
import { startRetrievalScore } from './retrieval-score';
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
  if (!fieldLog?.chapter?.papers.includes('oasis') || canvas.dataset.arrived !== 'true' ||
      canvas.dataset.drive !== 'parked' || canvas.dataset.retrieval || document.querySelector('dialog[open]')) return;
  const replay = fieldLog.contractFulfilled;
  const dialog = document.createElement('dialog');
  dialog.id = 'retrieval-confirm-dialog';
  dialog.className = 'game-dialog';
  const head = document.createElement('div');
  head.className = 'game-dialog-head';
  const title = text('h2', replay ? 'Replay retrieval' : 'Send survey report');
  title.id = 'retrieval-confirm-title';
  head.append(title);
  dialog.setAttribute('aria-labelledby', title.id);
  const body = document.createElement('div');
  body.className = 'game-dialog-body';
  const description = text('p', replay ? 'Review the retrieval sequence and your journey credits.'
    : 'Transmit the verified intake reading to Tyrell and request retrieval.');
  const detail = text('p', 'You can return to this journey after the credits.');
  dialog.setAttribute('aria-describedby', 'retrieval-confirm-detail');
  detail.id = 'retrieval-confirm-detail';
  const report = text('p', '');
  report.setAttribute('role', 'alert');
  report.hidden = true;
  const actions = document.createElement('div');
  actions.className = 'game-dialog-actions';
  function confirm() {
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
    startFilm(options);
  }
  const cancel = button('cancel-retrieval', 'Back to Orders', () => dialog.close());
  actions.append(button('confirm-retrieval', replay ? 'Replay retrieval' : 'Transmit to Tyrell', confirm), cancel);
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

function startFilm({ ctx, renderer, scene, model, reduced, initialVolume, pause, persist, render }: Retrieval) {
  const { canvas, fieldLog } = ctx;
  const main = canvas.closest('main')!;
  const wasInert = main.inert;
  const overlay = document.createElement('section');
  overlay.id = 'retrieval-film';
  overlay.setAttribute('role', 'region');
  overlay.setAttribute('aria-label', 'Retrieval cinematic');
  const shotTitle = text('p', 'AdaCol2 · Sirocco');
  shotTitle.id = 'retrieval-location';
  const caption = text('p', '');
  caption.id = 'retrieval-captions';
  caption.setAttribute('aria-live', 'polite');
  const skip = button('skip-retrieval-film', 'Skip cinematic', roll);
  skip.setAttribute('aria-keyshortcuts', 'Escape');
  overlay.append(shotTitle, caption, skip);

  canvas.dataset.retrieval = 'film';
  main.inert = true;
  pause(true);
  let film: ReturnType<typeof createRetrievalFilm> | undefined;
  const score = startRetrievalScore(initialVolume);
  const events = new AbortController();
  const start = performance.now();
  let hiddenSince = document.hidden ? start : undefined;
  let hiddenTime = 0;
  let frame: number | undefined;
  document.body.append(overlay);
  skipFilm = roll;
  skip.focus({ preventScroll: true });

  function roll() {
    if (!skipFilm) return;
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
    playEndingCredits(ctx, {
      distance: (Number(canvas.dataset.travel) || 0) * 1.5,
      discoveries,
      specimens: fieldLog?.samples?.length ?? 0,
    }, continueJourney, () => {
      score.stop();
      persist();
      location.reload();
    });
  }

  function continueJourney() {
    score.stop();
    delete canvas.dataset.retrieval;
    main.inert = wasInert;
    pause(false);
    render();
    canvas.focus({ preventScroll: true });
  }

  function draw(now: number) {
    frame = undefined;
    if (document.hidden) return;
    const seconds = Math.max(0, now - start - hiddenTime) / 1000;
    if (seconds >= filmDuration) {
      roll();
      return;
    }
    const line = seconds >= 1 && seconds < 6.5
      ? 'Tyrell Control · Survey received. Settlement window approved. Prepare for retrieval.' : '';
    if (caption.textContent !== line) caption.textContent = line;
    const location = seconds >= 23.5 ? 'AdaCol2 · Low orbit' : seconds >= 17.2 ? 'AdaCol2 · Sirocco basin' : 'AdaCol2 · Sirocco';
    if (shotTitle.textContent !== location) shotTitle.textContent = location;
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    try {
      film ??= createRetrievalFilm(renderer, scene, model);
      film.frame(seconds, aspect, reduced.matches);
    } catch (error) {
      console.warn('Retrieval cinematic could not render.', error);
      roll();
      return;
    }
    frame = requestAnimationFrame(draw);
  }

  document.addEventListener('visibilitychange', () => {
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
  if (!document.hidden) draw(start);
}

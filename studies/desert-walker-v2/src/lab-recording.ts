import portrait from './lab-signal.webp?url';
import source from './lab-call.mp3?url';
import { labRecordingSpeaker } from './lab-evidence';
import { labDuration, labLines } from './lab-lines';
import type { Voyage } from './voyage';
import './lab-recording.css';

function control(id: string, label: string, run: () => void) {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = id;
  button.textContent = label;
  button.onclick = run;
  return button;
}

export function playLabRecording(ctx: Voyage, duck?: (volume: number) => void) {
  const view = document.createElement('article');
  view.id = 'lab-video';
  view.className = 'lab-video';
  view.dataset.state = 'playing';
  view.dataset.drop = 'false';
  const screen = document.createElement('div');
  screen.className = 'lab-video-screen';
  const image = document.createElement('img');
  image.src = portrait;
  image.alt = 'A scientist with round goggles and a white streak in her hair leans into the camera. Laboratory tanks stand behind her.';
  const scan = document.createElement('div');
  scan.className = 'lab-video-scan';
  scan.setAttribute('aria-hidden', 'true');
  const badge = document.createElement('span');
  badge.className = 'lab-video-badge';
  badge.textContent = 'LAB 7 / ' + labRecordingSpeaker.toUpperCase();
  const timecode = document.createElement('span');
  timecode.className = 'lab-video-time';
  timecode.setAttribute('aria-hidden', 'true');
  screen.append(image, scan, badge, timecode);

  const caption = document.createElement('p');
  caption.id = 'lab-caption';
  caption.className = 'lab-caption';
  caption.setAttribute('aria-live', 'polite');
  const transcript = document.createElement('div');
  transcript.id = 'lab-transcript-body';
  transcript.className = 'lab-transcript';
  transcript.hidden = true;
  for (const { text } of labLines) {
    const line = document.createElement('p');
    line.textContent = text;
    transcript.append(line);
  }
  const controls = document.createElement('div');
  controls.className = 'lab-video-controls';
  const skip = control('lab-skip', 'Skip recording', () => finish());
  const replay = control('lab-replay', 'Replay recording', () => start());
  const transcriptKey = control('lab-transcript', 'Transcript', () => finish(true));
  transcriptKey.setAttribute('aria-controls', transcript.id);
  transcriptKey.setAttribute('aria-expanded', 'false');
  replay.hidden = true;
  controls.append(skip, replay, transcriptKey);
  view.append(screen, caption, controls, transcript);

  const audio = new Audio(source);
  audio.preload = 'auto';
  let previous = 0;
  let offset = 0;
  let frame: number | undefined;
  let audible = false;
  let previousRadioLevel: number | undefined;
  let line = -1;
  let second = -1;
  let playing = false;

  function setAudible(value: boolean) {
    if (value === audible) return;
    audible = value;
    if (audible) {
      audio.volume = Math.min(1, ctx.gameVolume ?? .5);
      audio.currentTime = offset;
      void audio.play().then(() => {
        if (!audible) return;
        // Starting audio from a cold cache can lag behind the picture.
        if (Math.abs(audio.currentTime - offset) > .2) audio.currentTime = offset;
        if (duck && previousRadioLevel === undefined && (ctx.radioDuck ?? 1) > .12) {
          previousRadioLevel = ctx.radioDuck ?? 1;
          duck(.12);
        }
      }).catch(() => { /* Captions continue if audio is unavailable. */ });
    } else {
      audio.pause();
      if (previousRadioLevel !== undefined && ctx.radioDuck === .12) duck?.(previousRadioLevel);
      previousRadioLevel = undefined;
    }
  }

  function paint() {
    let nextLine = -1;
    for (let i = 0; i < labLines.length && labLines[i].at <= offset; i++) nextLine = i;
    if (line !== nextLine) {
      line = nextLine;
      caption.textContent = line < 0 ? 'Recovering damaged recording…' : labLines[line].text;
    }
    const tick = Math.floor(offset);
    if (second !== tick) {
      second = tick;
      timecode.textContent = '00:' + String(second).padStart(2, '0');
    }
    // Missing frames around the last words have the soft roll of a failing tape.
    const drop = !ctx.reduced && ((offset > 7.15 && offset < 7.39) ||
      (offset > 15.4 && offset < 15.63) || offset > labDuration - 1.1);
    if (view.dataset.drop !== String(drop)) view.dataset.drop = String(drop);
  }

  function step(now: number) {
    frame = undefined;
    if (!view.isConnected) return dispose();
    if (audible && !audio.paused && !audio.seeking && audio.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      offset = Math.max(offset, audio.currentTime);
    } else {
      offset += Math.max(0, (now - previous) / 1000);
    }
    previous = now;
    if (offset >= labDuration) return finish();
    paint();
    frame = requestAnimationFrame(step);
  }

  function pause() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    setAudible(false);
  }

  function syncPlayback() {
    if (!playing || document.hidden || ctx.canvas.inert) return pause();
    if (frame === undefined) {
      previous = performance.now();
      frame = requestAnimationFrame(step);
    }
    setAudible(ctx.sound && (ctx.gameVolume ?? .5) > 0);
  }

  function finish(showTranscript = false) {
    const focusSkip = document.activeElement === skip;
    playing = false;
    pause();
    view.dataset.state = 'ended';
    view.dataset.drop = 'false';
    caption.textContent = showTranscript ? '' : 'End of recording.';
    caption.hidden = showTranscript;
    skip.hidden = true;
    replay.hidden = false;
    transcript.hidden = !showTranscript;
    transcriptKey.setAttribute('aria-expanded', String(showTranscript));
    if (showTranscript) {
      transcript.tabIndex = 0;
      transcript.focus({ preventScroll: true });
    } else if (focusSkip) replay.focus({ preventScroll: true });
  }

  function start() {
    const focusReplay = document.activeElement === replay;
    pause();
    offset = 0;
    line = -2;
    second = -1;
    view.dataset.state = 'playing';
    caption.hidden = false;
    transcript.hidden = true;
    transcriptKey.setAttribute('aria-expanded', 'false');
    skip.hidden = false;
    replay.hidden = true;
    if (focusReplay) skip.focus({ preventScroll: true });
    playing = true;
    paint();
    syncPlayback();
  }

  const observer = new MutationObserver(() => {
    if (!view.isConnected) dispose();
    else syncPlayback();
  });
  function dispose() {
    playing = false;
    pause();
    observer.disconnect();
    document.removeEventListener('visibilitychange', syncPlayback);
  }

  ctx.panel('Lab 7 · Last transmission', view);
  const host = view.parentElement;
  if (host) observer.observe(host, { childList: true });
  observer.observe(ctx.canvas, { attributes: true, attributeFilter: ['inert', 'data-sound'] });
  document.addEventListener('visibilitychange', syncPlayback);
  start();
}

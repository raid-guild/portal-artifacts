import roamerSource from './roamer-call.mp3?url';
import perimeterSource from './perimeter-call.mp3?url';

const signalLevel = .06;
const sources = { roamerCall: roamerSource, perimeterCall: perimeterSource };
type Dispatch = keyof typeof sources;

export function createRoamerCall(canvas: HTMLCanvasElement, setRadioLevel: (level: number) => void,
  clock: () => number, getContext: () => AudioContext | undefined) {
  let clip: {
    dispatch: Dispatch;
    context: AudioContext;
    request: AbortController;
    buffer?: AudioBuffer;
    voice?: { source: AudioBufferSourceNode; gain: GainNode; started: number };
    offset: number;
  } | undefined;
  let silentStart: number | undefined;
  let paused = false;
  let volume = 0;
  let radioLevel = 1;
  let targetLevel = 1;
  let frame: number | undefined;

  function setLevel(level: number) {
    radioLevel = level;
    canvas.dataset.radioDuck = String(level);
    setRadioLevel(level);
  }

  function fadeRadio(target: number, immediate = false) {
    if (target === targetLevel && !immediate) return;
    targetLevel = target;
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    const start = radioLevel;
    if (target === start || immediate) {
      if (target !== start) setLevel(target);
      return;
    }
    const began = performance.now();
    const duration = target < start ? 420 : 1000;
    function step(now: number) {
      const position = Math.max(0, Math.min(1, (now - began) / duration));
      const ease = position * position * (3 - 2 * position);
      setLevel(position === 1 ? target : start + (target - start) * ease);
      frame = position < 1 ? requestAnimationFrame(step) : undefined;
    }
    frame = requestAnimationFrame(step);
  }

  function stopVoice() {
    if (!clip?.voice) return;
    const { source, gain, started } = clip.voice;
    clip.voice = undefined;
    clip.offset += Math.max(0, clip.context.currentTime - started);
    source.stop();
    source.disconnect();
    gain.disconnect();
  }

  function finish(status: 'complete' | 'skipped' | 'unavailable' | 'muted') {
    if (!clip) return;
    const { dispatch } = clip;
    stopVoice();
    clip.request.abort();
    clip = undefined;
    canvas.dataset[dispatch] = status;
    fadeRadio(1, paused || document.hidden);
  }

  function refresh() {
    if (!clip) return;
    const { context, buffer, offset, dispatch } = clip;
    if (paused || document.hidden) {
      stopVoice();
      canvas.dataset[dispatch] = 'paused';
      fadeRadio(1, true);
      return;
    }
    if (!volume && dispatch === 'perimeterCall') {
      finish('muted');
      return;
    }
    if (context.state === 'closed') {
      finish('unavailable');
      return;
    }
    if (!buffer || context.state !== 'running') {
      canvas.dataset[dispatch] = 'loading';
      fadeRadio(1);
      return;
    }
    if (offset >= buffer.duration) {
      finish('complete');
      return;
    }
    if (!clip.voice) {
      const source = context.createBufferSource();
      const gain = context.createGain();
      gain.gain.value = volume;
      source.buffer = buffer;
      source.connect(gain).connect(context.destination);
      source.addEventListener('ended', () => {
        if (clip?.voice?.source === source) finish('complete');
      }, { once: true });
      source.start(0, offset);
      clip.voice = { source, gain, started: context.currentTime };
    }
    clip.voice.gain.gain.setTargetAtTime(volume, context.currentTime, .04);
    canvas.dataset[dispatch] = volume ? 'playing' : 'muted';
    fadeRadio(volume ? signalLevel : 1);
  }

  function begin(level: number, dispatch: Dispatch = 'roamerCall') {
    if (dispatch === 'perimeterCall') {
      if (clip?.dispatch === dispatch) return;
      // Give the safety warning priority over the roaming Walker's call.
      silentStart = undefined;
      finish('skipped');
    } else if (clip) return;
    if (!level) {
      if (dispatch === 'roamerCall') silentStart ??= clock();
      canvas.dataset[dispatch] = 'muted';
      return;
    }
    const context = getContext();
    if (!context) {
      canvas.dataset[dispatch] = 'unavailable';
      return;
    }
    // The roaming recording can be joined in progress after enabling sound.
    const offset = silentStart === undefined ? 0 : (clock() - silentStart) / 1000;
    silentStart = undefined;
    if (offset >= 18) return;
    volume = level;
    setLevel(1);
    const request = new AbortController();
    const { signal } = request;
    clip = { dispatch, context, request, offset };
    canvas.dataset[dispatch] = 'loading';
    context.addEventListener('statechange', refresh, { signal });
    document.addEventListener('visibilitychange', refresh, { signal });
    void (async () => {
      try {
        const response = await fetch(sources[dispatch], { signal });
        if (!response.ok) throw new Error('The radio dispatch could not be loaded.');
        const buffer = await context.decodeAudioData(await response.arrayBuffer());
        if (clip?.request !== request) return;
        clip.buffer = buffer;
        refresh();
      } catch {
        if (clip?.request === request) finish('unavailable');
      }
    })();
  }

  canvas.addEventListener('perimeter-warning', () =>
    begin(canvas.dataset.sound === 'on' ? volume : 0, 'perimeterCall'));

  return {
    begin,
    setVolume(level: number) {
      if (level && silentStart !== undefined) begin(level);
      volume = level;
      refresh();
    },
    pause(value: boolean) {
      paused = value;
      refresh();
    },
    skip() {
      silentStart = undefined;
      if (clip?.dispatch === 'roamerCall') finish('skipped');
    },
  };
}

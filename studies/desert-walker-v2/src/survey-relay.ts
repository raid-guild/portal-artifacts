import type { FieldLog } from './discovery';
import relaySource from './survey-relay.mp3?url';

const dieselStartMs = 4_500;

type RelayState = {
  time: number;
  walking: boolean;
  storm: number;
  sound: boolean;
  volume: number;
  paused: boolean;
};

export function createSurveyRelay(log: FieldLog, canvas: HTMLCanvasElement, context: () => AudioContext | undefined) {
  let audio: HTMLAudioElement | undefined;
  let walkStartedAt = Infinity;
  let audibleVolume = 0;
  let buffer: AudioBuffer | undefined;
  let playback: { source: AudioBufferSourceNode; gain: GainNode; startedAt: number } | undefined;
  let offset = 0;

  function playBuffered() {
    const ctx = context();
    if (!buffer || !audibleVolume || ctx?.state !== 'running') return;
    if (playback) {
      playback.gain.gain.value = audibleVolume;
      return;
    }
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = audibleVolume;
    source.connect(gain).connect(ctx.destination);
    playback = { source, gain, startedAt: ctx.currentTime };
    source.addEventListener('ended', () => {
      source.disconnect();
      gain.disconnect();
      if (playback?.source === source) {
        playback = undefined;
        buffer = undefined;
      }
    }, { once: true });
    source.start(0, offset);
  }

  function pause() {
    audibleVolume = 0;
    audio?.pause();
    if (playback) {
      const { source, startedAt } = playback;
      offset += source.context.currentTime - startedAt;
      playback = undefined;
      source.stop();
      if (buffer && offset >= buffer.duration) buffer = undefined;
    }
  }

  async function playFallback() {
    const ctx = context();
    if (!ctx) return;
    try {
      const response = await fetch(relaySource);
      if (!response.ok) return;
      buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      playBuffered();
    } catch {
      // The transcript remains available when decoding is unsupported.
    }
  }
  // Older approach saves predate the dispatch flag. The wreck log resolves the plume.
  if (log.relayReceived === undefined && log.recovered) log.relayReceived = true;
  if (log.relayReceived) canvas.dataset.relay = 'received';
  return {
    beginWalk(time: number) { walkStartedAt = time; },
    update({ time, walking, storm, sound, volume, paused }: RelayState) {
      const ready = !paused && !document.hidden;
      audibleVolume = ready && sound ? volume : 0;
      const received = ready && walking && time - walkStartedAt >= dieselStartMs && storm < .23 &&
        (log.journeySeconds ?? 0) >= 12 && !log.relayReceived;
      if (received) {
        log.relayReceived = true;
        canvas.dataset.relay = 'received';
        if (audibleVolume) {
          audio = new Audio(relaySource);
          audio.addEventListener('ended', () => { audio = undefined; }, { once: true });
        }
      }
      if (!audibleVolume) pause();
      else if (audio) {
        const clip = audio;
        clip.volume = audibleVolume;
        if (clip.paused) {
          void clip.play().catch(error => {
            // Pausing while audio buffers aborts play. Keep the clip for resume.
            if (audio !== clip || error?.name === 'AbortError') return;
            audio = undefined;
            if (error?.name === 'NotAllowedError') void playFallback();
          });
        }
      } else playBuffered();
      return received;
    },
    pause,
  };
}

import { fixedSites } from './chapter';

type Point = { x: number; z: number };
const { lab, watchtower, relay, oasis } = fixedSites;

function falloff(listener: Point, site: Point, range: number) {
  return Math.max(0, 1 - Math.hypot(listener.x - site.x, listener.z - site.z) / range);
}

export function localInterference(listener: Point, time: number, protectedSignal = false) {
  if (protectedSignal) return 0;
  const reach = Math.max(falloff(listener, lab, 158), falloff(listener, watchtower, 89) * .65,
    falloff(listener, relay, 104) * .78, falloff(listener, oasis, 120) * .5);
  if (reach <= 0) return 0;
  const age = (Math.floor(time * 5) / 5 + 8) % 19;
  // A damaged carrier keys briefly, with enough silence between bursts to hear the station.
  const flutter = Math.max(0, 1 - Math.abs(age - 9.5) / 2.8) * (.72 + .28 * Math.sin(age * 26) ** 2);
  return Math.round(reach * flutter * 14) / 24;
}

export function protectedSignal(ctx: { canvas: HTMLCanvasElement; radioDuck?: number; sceneRadioLevel?: number }) {
  const state = ctx.canvas.dataset;
  return !!(state.retrieval || state.landingShot || state.wreckScene === 'playing' ||
    state.cultureScene === 'playing' || state.cultureScene === 'still' ||
    (ctx.radioDuck ?? 1) < .94 || (ctx.sceneRadioLevel ?? 1) < .94);
}

/** A brief damaged carrier and unintelligible formants. No words or dialogue cues. */
export function createReceiverGhost(context: AudioContext, destination: AudioNode) {
  let buffer: AudioBuffer | undefined;
  let active: AudioBufferSourceNode | undefined;
  let nextAt = 0;
  const level = context.createGain();
  level.connect(destination);
  return (amount: number, volume: number) => {
    if (!volume) {
      if (active) {
        active.stop();
        active = undefined;
      }
      return;
    }
    const now = context.currentTime;
    if (amount < .16 || now < nextAt || context.state !== 'running') return;
    if (!buffer) {
      const rate = 8000;
      buffer = context.createBuffer(1, rate * 2, rate);
      const samples = buffer.getChannelData(0);
      let seed = 1747;
      for (let index = 0; index < samples.length; index++) {
        const t = index / rate;
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const noise = seed / 2147483648 - 1;
        const envelope = Math.min(1, t * 51, (2 - t) * 5) * Math.max(0, Math.sin(t * 15 + .8 * Math.sin(t * 8))) ** 2;
        const carrier = 102 + 12 * Math.sin(t * 9);
        const syllable = Math.sin(t * carrier * 6.283) * (
          .32 * Math.sin(t * (535 + 40 * Math.sin(t * 6)) * 6.283) +
          .13 * Math.sin(t * (1150 + 130 * Math.sin(t * 11)) * 6.283));
        samples[index] = envelope * (syllable + noise * .30);
      }
    }
    const source = context.createBufferSource();
    active = source;
    source.buffer = buffer;
    level.gain.value = Math.min(.14, volume * amount * .77);
    source.connect(level);
    source.onended = () => {
      source.disconnect();
      if (active === source) active = undefined;
    };
    source.start();
    nextAt = now + 16;
  };
}

// The Gardener score follows the edit with soft sustained strings and struck
// notes. The synth is original and needs no media fetch.
const cues = [
  { at: 0, chord: [43, 50, 57, 62], notes: [74, 69, 71], gain: .69 },
  { at: 4.9, chord: [45, 52, 59, 64], notes: [76, 71, 74], gain: .78 },
  { at: 10.7, chord: [43, 50, 57, 59, 67], notes: [74, 78, 81], gain: .88 },
  { at: 17.3, chord: [40, 47, 54, 59, 62], notes: [83, 78, 76], gain: .96 },
  { at: 24, chord: [43, 50, 55, 62, 69], notes: [74, 71, 67], gain: .76 },
] as const;

export function startGardenerScore(volume: number) {
  const silent = { scene(_seconds: number) {}, credits() {}, stop() {} };
  if (!(volume > 0) || !window.AudioContext) return silent;
  let ctx: AudioContext;
  try { ctx = new AudioContext(); } catch { return silent; }
  const master = ctx.createGain();
  master.gain.value = Math.min(1, volume);
  const compressor = ctx.createDynamicsCompressor();
  master.connect(compressor).connect(ctx.destination);

  const music = ctx.createGain();
  const echo = ctx.createDelay(.75);
  const feedback = ctx.createGain();
  echo.delayTime.value = .382;
  feedback.gain.value = .275;
  music.connect(master);
  music.connect(echo).connect(feedback).connect(echo);
  feedback.connect(master);

  let stopped = false;
  let rolling = false;
  let next = 0;
  let interval: number | undefined;
  const events = new AbortController();
  function syncVisibility() {
    if (stopped) return;
    void (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
  }
  document.addEventListener('visibilitychange', syncVisibility, { signal: events.signal });
  syncVisibility();

  function note(key: number, when: number, level: number, time: number, attack: number,
    wave: OscillatorType = 'sine', detune = 0) {
    const voice = ctx.createOscillator();
    const envelope = ctx.createGain();
    voice.type = wave;
    voice.frequency.value = 440 * 2 ** ((key - 69) / 12);
    voice.detune.value = detune;
    envelope.gain.setValueAtTime(0, when);
    envelope.gain.linearRampToValueAtTime(level, when + attack);
    envelope.gain.exponentialRampToValueAtTime(.00004, when + time);
    voice.connect(envelope).connect(music);
    voice.start(when);
    voice.stop(when + time + .02);
    voice.onended = () => {
      voice.disconnect();
      envelope.disconnect();
    };
  }

  type Cue = (typeof cues)[number];
  function phrase(cue: Cue, when: number, level: number) {
    cue.chord.forEach((key, i) => {
      note(key, when + .075 * i, level * cue.gain * (.111 - .016 * i), 10.7, 1.45);
      if (i > 0) note(key, when + .07 * i, level * .025, 8, 2.25, 'triangle', 4.5);
    });
    cue.notes.forEach((key, i) => {
      const start = when + .75 + i * 1.3;
      note(key, start, level * .06, 3.6, .026);
      note(key + 12, start + .015, level * .014, 1.25, .017, 'sine', -1.8);
    });
  }
  return {
    scene(seconds: number) {
      if (rolling || stopped) return;
      let cue: Cue | undefined;
      while (next < cues.length && seconds >= cues[next].at) cue = cues[next++];
      if (cue) phrase(cue, ctx.currentTime + .028, 1);
    },
    credits() {
      if (rolling || stopped) return;
      rolling = true;
      let bar = 0;
      const creditsChord = () => {
        if (document.hidden) return;
        const cue = bar++ % 2 ? cues[1] : cues[4];
        phrase(cue, ctx.currentTime + .045, .65);
      };
      creditsChord();
      interval = window.setInterval(creditsChord, 8100);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      events.abort();
      if (interval !== undefined) window.clearInterval(interval);
      master.gain.setTargetAtTime(0, ctx.currentTime, .045);
      window.setTimeout(() => { void ctx.close().catch(() => {}); }, 280);
    },
  };
}

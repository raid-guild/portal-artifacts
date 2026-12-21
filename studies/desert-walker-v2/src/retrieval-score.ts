import graftDispatch from './graft-call.mp3?url';
import dispatch from './retrieval-call.mp3?url';

// Original score for the crossing. Audio time stands still when the film is hidden.
export function startRetrievalScore(volume: number, graft = false) {
  const silent = { credits() {}, stop() {} };
  if (!volume || !window.AudioContext) return silent;
  let ctx: AudioContext;
  try { ctx = new AudioContext(); } catch { return silent; }
  const master = ctx.createGain();
  master.gain.value = Math.min(1, volume);
  master.connect(ctx.destination);
  const voice = ctx.createGain();
  voice.gain.value = 1.55;
  voice.connect(master);
  const music = ctx.createGain();
  music.connect(master);
  const echo = ctx.createDelay();
  echo.delayTime.value = .625;
  const tail = ctx.createGain();
  tail.gain.value = .31;
  music.connect(echo).connect(tail).connect(echo);
  tail.connect(master);
  const began = ctx.currentTime;
  let stopped = false, rolling = false;
  const controller = new AbortController();
  const { signal } = controller;
  function visibility() {
    if (stopped) return;
    void (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
  }
  document.addEventListener('visibilitychange', visibility, {signal});
  visibility();
  void fetch(graft ? graftDispatch : dispatch, {signal}).then(r => r.arrayBuffer()).then(bytes => ctx.decodeAudioData(bytes)).then(buffer => {
    const elapsed = ctx.currentTime - began;
    if (stopped || rolling || elapsed >= buffer.duration) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(voice);
    source.start(0, elapsed);
  }).catch(() => { /* The transmission is captioned even if the receiver is unavailable. */ });

  function note(key:number, when:number, attack:number, length:number, amplitude:number, detune = 0) {
    const source = ctx.createOscillator();
    source.frequency.value = 440 * Math.pow(2, (key - 69) / 12);
    source.detune.value = detune;
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0, when);
    envelope.gain.linearRampToValueAtTime(amplitude, when + attack);
    envelope.gain.exponentialRampToValueAtTime(.00004, when + length);
    source.connect(envelope).connect(music);
    source.start(when);
    source.stop(when + length + .03);
  }
  // A low open fifth behind the receiver. The bell answers it as the ship rises.
  const changes = graft
    ? [[33, 45, 48, 51, 55], [32, 44, 48, 51, 57], [29, 41, 44, 48, 53]]
    : [[38,45,53,64,69],[34,41,50,60,65],[29,41,48,57,64],[36,43,50,55,62]];
  let bar = 0, next = began + .06;
  function schedule() {
    if (stopped || document.hidden) return;
    const now = ctx.currentTime;
    if (next < now - .25) next = now + .03;
    while (next < now + .35) {
      const chord = changes[bar % changes.length];
      const level = graft ? (rolling ? .55 : .25) : rolling || bar > 0 ? 1 : .3;
      chord.forEach((pitch, i) => {
        note(pitch, next + .07 * i, 1.7, 11, level * (.128 - .019 * i));
        if (i > 0) note(pitch, next + .12 * i, 2.2, 9.5, level * .036, 6);
      });
      if (rolling || !graft && bar > 0) {
        const motif = bar % 2 ? [2,3,4] : [4,3,2];
        motif.forEach((index,i) => {
          const start = next + .25 + i * 1.25;
          note(chord[index]+12, start, .024, 4.5, .059);
          note(chord[index]+24, start, .012, 1.8, .014, 3);
        });
      }
      bar++;
      next += 5;
    }
  }
  schedule();
  const interval = window.setInterval(schedule, 220);
  return {
    credits() {
      if (rolling || stopped) return;
      rolling = true;
      voice.gain.setTargetAtTime(0, ctx.currentTime, .045);
      const chord = graft ? [45, 48, 51, 57] : [50, 57, 64, 69, 74];
      chord.forEach((key, i) => note(key, ctx.currentTime + .04 + i * .14, graft ? .45 : .07, 5, .064));
    },
    stop() {
      if (stopped) return;
      stopped = true;
      controller.abort();
      clearInterval(interval);
      master.gain.setTargetAtTime(0, ctx.currentTime, .045);
      window.setTimeout(() => { void ctx.close().catch(() => {}); }, 280);
    },
  };
}

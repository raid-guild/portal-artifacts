// Slow air pressure and intermittent electrical faults, without a musical cue.
function labAmbienceSampleBuffer(context: AudioContext) {
  const seconds = 24;
  const rate = 12_000;
  const buffer = context.createBuffer(1, rate * seconds, rate);
  const samples = buffer.getChannelData(0);
  const tau = 2 * Math.PI;
  let random = 87919;
  let lowAir = 0;
  let dryAir = 0;
  for (let i = 0; i < samples.length; i++) {
    const time = i / rate;
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    const noise = random / 2147483648 - 1;
    lowAir += (noise - lowAir) * .047;
    dryAir += (noise - dryAir) * .21;
    const turn = tau * time / seconds;
    const pressure = .6 + .19 * Math.sin(turn * 3) + .16 * Math.cos(turn * 5);
    const drone = .23 * Math.sin(tau * 41 * time + .41 * Math.sin(4 * turn))
      + .15 * Math.sin(tau * 53.125 * time) + .055 * Math.sin(tau * 97 * time);
    const flux = Math.sin(turn * 7 + .28 * Math.sin(turn * 9));
    const buzz = Math.max(0, (flux - .71) / .29) ** 2
      * (.091 * Math.sin(tau * 120 * time) + .043 * Math.sin(tau * 360 * time) + .093 * dryAir);
    const strain = Math.max(0, Math.cos(turn * 3 + 1.3) * Math.cos(turn * 2) - .36) ** 2
      * (.43 * Math.sin(3 * turn + tau * 84 * time + 2 * Math.sin(turn * 8)) + .14 * dryAir);
    const fade = Math.min(1, i / 760, (samples.length - i - 1) / 760);
    samples[i] = (pressure * drone + lowAir * .42 + buzz + strain) * fade;
  }
  return buffer;
}

export function createLabAudio(context: AudioContext, destination: AudioNode) {
  let level: GainNode | undefined;
  let previous = 0;
  return (amount: number) => {
    const next = Math.round(amount * 64) / 64;
    if (next === previous) return;
    previous = next;
    if (!level) {
      if (!next) return;
      // Loading takes place on the first audible approach to the lab.
      const source = context.createBufferSource();
      source.buffer = labAmbienceSampleBuffer(context);
      source.loop = true;
      level = context.createGain();
      level.gain.value = 0;
      source.connect(level).connect(destination);
      source.start();
    }
    const now = context.currentTime;
    level.gain.cancelScheduledValues(now);
    level.gain.setTargetAtTime(next, now, next > 0 ? .34 : .16);
  };
}

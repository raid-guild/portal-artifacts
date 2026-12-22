export function signalsOnPass(seed: number, pass: number) {
  return ((Math.imul(pass + 1, 0x9e3779b1) ^ Math.imul(seed, 0x85ebca6b)) >>> 0) % 3 === 0;
}

function dip(t: number) {
  return t > 0 && t < 1 ? Math.sin(Math.PI * t) ** 2 : 0;
}

export function createPassingSignal() {
  let signaledPass: number | undefined;
  let signaledSeed: number | undefined;
  let started = -Infinity;
  return (time: number, seed: number, pass: number, clearNight: boolean, oncoming: boolean) => {
    if (!clearNight) {
      started = -Infinity;
      return 1;
    }
    if (oncoming && (pass !== signaledPass || seed !== signaledSeed) && signalsOnPass(seed, pass)) {
      signaledPass = pass;
      signaledSeed = seed;
      started = time;
    }
    if (pass !== signaledPass || seed !== signaledSeed) return 1;
    const age = time - started;
    return 1 - .65 * (dip((age - .15) / 1.3) + dip((age - 2.05) / 1.5));
  };
}

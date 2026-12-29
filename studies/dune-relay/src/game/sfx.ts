// Small, deterministic Web Audio score shared by live playback and offline previews.
export type SoundCue = "ui" | "select" | "swap" | "current" | "invalid" | "clear" | "cascade" | "land" | "jet" | "flywheel" | "scarabFlutter" | "relayBuzz" | "prism" | "keeper" | "grantLand" | "createJet" | "createFlywheel" | "createPrism" | "coin" | "banner" | "win" | "lose" | "awning" | "awningOpen" | "salt" | "saltBreak" | "seedpod" | "seedpodOpen" | "crate" | "condensation" | "bomb" | "freeSwap" | "shuffle";

export type SfxPart = { kind: "tone" | "noise"; delay: number; duration: number; gain: number; start: number; end: number; wave?: OscillatorType; filter?: BiquadFilterType; q?: number };
export type SfxRecipe = { parts: SfxPart[]; priority: number; cooldown: number };
export type ScheduledSfxPart = { source: AudioScheduledSourceNode; nodes: AudioNode[] };
export type SfxRoom = { input: GainNode; setMix(mix: number, at?: number): void; dispose(): void };
export const SOUND_CUE_CATALOG: readonly { id: SoundCue; label: string; group: string }[] = [
  ["ui", "Menu tap", "Interface"], ["select", "Tile select", "Interface"], ["swap", "Tile swap", "Interface"], ["invalid", "Invalid move", "Interface"],
  ["clear", "Match clear", "Board"], ["cascade", "Cascade rise", "Board"], ["land", "Tile landing", "Board"], ["shuffle", "Board refill", "Board"],
  ["createJet", "Create Water Jet", "Power creation"], ["createFlywheel", "Create Flywheel", "Power creation"], ["createPrism", "Create Prism", "Power creation"],
  ["jet", "Water Jet blast", "Power effects"], ["flywheel", "Flywheel impact", "Power effects"], ["scarabFlutter", "Scarab wing flutter", "Power effects"], ["prism", "Prism sparkle", "Power effects"],
  ["keeper", "Companion grant", "Companion"], ["grantLand", "Grant landing", "Companion"], ["coin", "Coin", "Reward"], ["banner", "Goal banner", "Reward"], ["win", "Victory", "Reward"], ["lose", "Defeat", "Reward"],
  ["salt", "Salt crack", "Chapter mechanics"], ["saltBreak", "Salt break", "Chapter mechanics"], ["seedpod", "Seedpod crack", "Chapter mechanics"], ["seedpodOpen", "Seedpod open", "Chapter mechanics"], ["crate", "Delivery crate", "Chapter mechanics"], ["current", "River current", "Chapter mechanics"], ["condensation", "Condensation spread", "Chapter mechanics"], ["relayBuzz", "Relay circuit buzz", "Chapter mechanics"],
  ["bomb", "Tile Bomb", "Field tools"], ["freeSwap", "Free Swap", "Field tools"], ["awning", "Awning closes", "Transition"], ["awningOpen", "Awning opens", "Transition"],
].map(([id, label, group]) => ({ id: id as SoundCue, label, group }));

const tone = (start: number, end: number, duration: number, gain: number, wave: OscillatorType = "triangle", delay = 0): SfxPart => ({ kind: "tone", start, end, duration, gain, wave, delay });
const noise = (start: number, end: number, duration: number, gain: number, delay = 0, filter: BiquadFilterType = "bandpass", q = 0.65): SfxPart => ({ kind: "noise", start, end, duration, gain, delay, filter, q });
const chord = (notes: number[], duration: number, gain: number, spacing = 0.06): SfxPart[] => notes.map((n, i) => tone(n, n * 1.06, duration, gain, "sine", i * spacing));
const bounded = (value: number, min: number, max: number, fallback: number) => Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;

export function soundRecipe(cue: SoundCue, variation = 0): SfxRecipe {
  const v = Number.isNaN(variation) ? 0 : Math.max(0, Math.min(8, variation));
  const lift = v * 36;
  let parts: SfxPart[];
  let priority = 1;
  let cooldown = 0;
  switch (cue) {
    case "ui": parts = [tone(520, 780, .1, .065, "triangle")]; break;
    case "select": parts = [tone(560, 690, .07, .045), noise(1800, 1100, .035, .017)]; cooldown = .035; break;
    case "swap": parts = [noise(1600, 650, .13, .075), tone(330, 460, .12, .045), tone(670, 590, .1, .025, "sine", .035)]; break;
    case "freeSwap": parts = [noise(2100, 550, .22, .1), tone(430, 720, .18, .07), tone(850, 1200, .2, .038, "sine", .07)]; priority = 2; break;
    case "invalid": parts = [tone(230, 125, .18, .08, "sawtooth"), noise(900, 380, .08, .032)]; break;
    case "clear": parts = [noise(3000 + lift, 800, .14, .09), tone(410 + lift, 680 + lift, .16, .06), noise(650, 230, .095, .035)]; cooldown = .055; break;
    case "cascade": parts = [noise(2500 + lift, 950, .18, .085), tone(620 + v * 85, 950 + v * 115, .25, .065, "sawtooth"), ...chord([740 + lift, 1000 + lift], .24, .028, .08)]; priority = 2; cooldown = .08; break;
    case "land": parts = [tone(155, 80, .1, .05), noise(700, 180, .08, .046)]; cooldown = .09; break;
    case "shuffle": parts = [noise(1600, 240, .62, .13), tone(190, 75, .42, .045), ...chord([510, 680], .19, .03, .21)]; priority = 2; break;
    case "createJet": parts = [noise(650, 2800, .27, .09), tone(360, 760, .3, .065), tone(900, 1100, .18, .032, "sine", .14)]; priority = 2; break;
    case "createFlywheel": parts = [noise(1200, 450, .18, .075), tone(310, 520, .24, .08, "sawtooth"), noise(2700, 650, .12, .06, .18)]; priority = 2; break;
    case "createPrism": parts = [noise(2200, 6500, .3, .06), ...chord([659, 830, 1109, 1480], .27, .045, .065)]; priority = 2; break;
    case "jet": parts = [noise(500, 3900, .21, .15), noise(3800, 700, .44, .19, .09, "highpass"), tone(185, 600, .29, .065, "sawtooth"), tone(340, 115, .29, .055, "triangle", .15)]; priority = 3; cooldown = .09; break;
    case "flywheel": parts = [noise(1700, 100, .44, .24, 0, "lowpass"), tone(115, 47, .48, .18, "sine"), noise(3600, 400, .3, .09, .025), noise(2000, 650, .16, .095, .055), tone(510, 330, .25, .05, "sawtooth", .065)]; priority = 3; cooldown = .1; break;
    case "scarabFlutter":
      parts = [0, .036, .069, .105, .148, .187].map((delay, beat) =>
        noise(1500 + lift + beat * 78, 980 + lift, .048, .037 - beat * .0035, delay, "bandpass", 1.2));
      parts.push(tone(395 + lift, 268 + lift, .19, .020, "triangle", .012),
        tone(960 + lift, 1380 + lift, .046, .023, "sine", .025),
        tone(1140 + lift, 780 + lift, .062, .015, "sine", .143));
      priority = 2;
      cooldown = .30;
      break;
    case "relayBuzz":
      parts = [
        tone(104 + lift * .35, 182 + lift * .35, .19, .085, "sawtooth"),
        tone(211, 162, .12, .038, "square", .025),
        noise(2300, 950, .055, .065, .055, "bandpass", 1.3),
        noise(3150, 1550, .065, .06, .145, "bandpass", 1.5),
        tone(650, 360, .075, .043, "triangle", .178),
      ];
      priority = 2;
      cooldown = .32;
      break;
    case "prism": parts = [noise(2700, 6300, .47, .11, 0, "highpass"), ...chord([659, 831, 987, 1318, 1760], .3, .045, .07), tone(210, 780, .34, .055, "sine")]; priority = 3; cooldown = .12; break;
    case "keeper": parts = [noise(1000, 3000, .38, .08), tone(170, 420, .42, .1, "sawtooth"), ...chord([440, 554, 659, 880], .32, .068, .08)]; priority = 3; break;
    case "grantLand": parts = [noise(2800, 250, .23, .13), tone(350, 85, .22, .11), ...chord([659, 988], .2, .05, .04)]; priority = 3; cooldown = .07; break;
    case "coin": parts = [tone(950 + lift, 1390 + lift, .13, .053, "sine"), noise(3500, 1500, .05, .018)]; cooldown = .07; break;
    case "banner": parts = [noise(1100, 360, .2, .08), tone(300, 520, .2, .075), tone(640, 740, .15, .04, "sine", .11)]; priority = 2; break;
    case "win": parts = [noise(950, 4100, .45, .075), ...chord([523, 659, 784, 1046], .44, .065, .1)]; priority = 3; break;
    case "lose": parts = [noise(500, 180, .33, .08), tone(320, 145, .4, .085)]; priority = 2; break;
    case "salt": parts = [noise(3600, 800, .15, .12), tone(460, 220, .11, .05), noise(1600, 420, .075, .06, .06)]; priority = 2; cooldown = .065; break;
    case "saltBreak": parts = [noise(3800, 300, .3, .17), tone(280, 95, .23, .08), noise(2100, 500, .13, .07, .08)]; priority = 2; cooldown = .07; break;
    case "seedpod": parts = [noise(1500, 450, .14, .095), tone(260, 410, .17, .052)]; priority = 2; cooldown = .055; break;
    case "seedpodOpen": parts = [noise(1900, 400, .25, .13), tone(240, 520, .26, .08), noise(3200, 900, .13, .055, .11)]; priority = 2; cooldown = .07; break;
    case "crate": parts = [noise(700, 210, .17, .105), tone(180, 75, .2, .09), tone(670, 980, .17, .04, "sine", .12)]; priority = 2; cooldown = .07; break;
    case "current": parts = [noise(900, 2400, .27, .075), tone(260, 400, .4, .04, "sine"), tone(510, 690, .26, .025, "sine", .09)]; priority = 2; cooldown = .12; break;
    case "condensation": parts = [noise(2700, 5000, .38, .07, 0, "highpass"), ...chord([630, 790, 1010], .2, .036, .085)]; priority = 2; cooldown = .15; break;
    case "bomb": parts = [noise(1500, 120, .38, .22, 0, "lowpass"), tone(125, 48, .42, .16, "sine"), noise(3500, 400, .23, .1, .02)]; priority = 3; break;
    case "awning": parts = [noise(1900, 370, .38, .14), tone(170, 95, .32, .08), noise(900, 200, .12, .06, .25)]; priority = 2; break;
    case "awningOpen": parts = [noise(450, 2100, .37, .13), tone(155, 350, .3, .075), tone(620, 850, .15, .038, "sine", .26)]; priority = 2; break;
  }
  // The score is data from this point on. Guard the scheduler against malformed input.
  return { parts: parts.map(part => ({ ...part, delay: bounded(part.delay, 0, 1, 0), duration: bounded(part.duration, .015, 1.5, .1), gain: bounded(part.gain, .0001, .4, .01), start: bounded(part.start, 30, 12000, 440), end: bounded(part.end, 30, 12000, 440) })), priority, cooldown };
}

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseBuffer(context: BaseAudioContext): AudioBuffer {
  const cached = noiseBuffers.get(context);
  if (cached) return cached;
  const buffer = context.createBuffer(1, Math.max(1, Math.floor(context.sampleRate * 2)), context.sampleRate);
  const samples = buffer.getChannelData(0);
  let seed = 0x51f15e;
  for (let i = 0; i < samples.length; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; samples[i] = (seed / 0x80000000) - 1; }
  noiseBuffers.set(context, buffer);
  return buffer;
}

export function scheduleSfxRecipe(context: BaseAudioContext, destination: AudioNode, recipe: SfxRecipe, at: number, cueGain = 1): ScheduledSfxPart[] {
  const voices: ScheduledSfxPart[] = [];
  const gainScale = bounded(cueGain, 0, 1.5, 1);
  const startAt = Math.max(context.currentTime, Number.isFinite(at) ? at : context.currentTime);
  for (const part of recipe.parts.slice(0, 16)) {
    const start = startAt + bounded(part.delay, 0, 1, 0);
    const duration = bounded(part.duration, .015, 1.5, .1);
    const envelope = context.createGain();
    const peak = bounded(part.gain * gainScale, .0001, .4, .01);
    envelope.gain.setValueAtTime(.0001, start);
    envelope.gain.exponentialRampToValueAtTime(peak, start + Math.min(.018, duration / 4));
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    let source: AudioScheduledSourceNode;
    const nodes: AudioNode[] = [];
    if (part.kind === "noise") {
      const noiseSource = context.createBufferSource();
      noiseSource.buffer = noiseBuffer(context);
      const filter = context.createBiquadFilter();
      filter.type = part.filter ?? "bandpass";
      filter.frequency.setValueAtTime(bounded(part.start, 30, 12000, 440), start);
      filter.frequency.exponentialRampToValueAtTime(bounded(part.end, 30, 12000, 440), start + duration);
      filter.Q.value = bounded(part.q ?? .65, .1, 5, .65);
      noiseSource.connect(filter).connect(envelope);
      source = noiseSource;
      nodes.push(noiseSource, filter);
    } else {
      const oscillator = context.createOscillator();
      oscillator.type = part.wave ?? "triangle";
      oscillator.frequency.setValueAtTime(bounded(part.start, 30, 12000, 440), start);
      oscillator.frequency.exponentialRampToValueAtTime(bounded(part.end, 30, 12000, 440), start + duration);
      oscillator.connect(envelope);
      source = oscillator;
      nodes.push(oscillator);
    }
    envelope.connect(destination);
    nodes.push(envelope);
    voices.push({ source, nodes });
    source.start(start);
    source.stop(start + duration + .01);
  }
  return voices;
}

export function createSfxRoom(context: BaseAudioContext, destination: AudioNode): SfxRoom {
  const input = context.createGain();
  const dry = context.createGain();
  const first = context.createDelay(.2);
  const second = context.createDelay(.2);
  const wetA = context.createGain();
  const wetB = context.createGain();
  const dampA = context.createBiquadFilter();
  const dampB = context.createBiquadFilter();
  first.delayTime.value = .035;
  second.delayTime.value = .075;
  dry.gain.value = 1;
  wetA.gain.value = 0;
  wetB.gain.value = 0;
  dampA.type = dampB.type = "lowpass";
  dampA.frequency.value = 4200;
  dampB.frequency.value = 2600;
  input.connect(dry).connect(destination);
  input.connect(first).connect(dampA).connect(wetA).connect(destination);
  input.connect(second).connect(dampB).connect(wetB).connect(destination);
  return {
    input,
    setMix(mix, at = context.currentTime) {
      const amount = bounded(mix, 0, .35, .14);
      wetA.gain.setTargetAtTime(amount * .65, at, .012);
      wetB.gain.setTargetAtTime(amount * .3, at, .012);
    },
    dispose() { input.disconnect(); dry.disconnect(); first.disconnect(); second.disconnect(); dampA.disconnect(); dampB.disconnect(); wetA.disconnect(); wetB.disconnect(); },
  };
}

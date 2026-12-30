import type { Region } from "./save";
import type { SoundtrackId, TrackPreference } from "./soundtracks";
import { musicTempo, type MountMusicPhase, MUSIC_STEPS_PER_CYCLE, notesForMusicStep, percussionForMusicStep, scheduleMusicVoice, scheduleMusicPercussion, type MusicNote, type MusicPercussion, type MusicVoice } from "./music";
import { createSfxRoom, scheduleSfxRecipe, soundRecipe, type ScheduledSfxPart, type SfxRoom, type SoundCue } from "./sfx";
export type { SoundCue } from "./sfx";

export const GAME_SFX_MASTER_TRIM = 0.34;
export const GAME_SFX_DEFAULT_ROOM_MIX = 0.14;
const MOUNT_BOSS_GAIN = 3;

type Voice = { source: AudioScheduledSourceNode; nodes: AudioNode[] };
type SfxGroup = { voices: ScheduledSfxPart[]; active: Set<ScheduledSfxPart>; priority: number };
type MusicRun = { id: SoundtrackId; mountainBoss: boolean; targetGain: number; gain: GainNode; nextAt: number; step: number };

// One small Web Audio instrument for the whole game. Nothing starts until a gesture unlocks it.
export class GameAudio {
  private context?: AudioContext;
  private sfx?: GainNode;
  private sfxRoom?: SfxRoom;
  private ambience?: GainNode;
  private music?: GainNode;
  private bossMusic?: GainNode;
  private bossLimiter?: WaveShaperNode;
  private ambientSource?: AudioBufferSourceNode;
  private ambientFilter?: BiquadFilterNode;
  private riverGain?: GainNode;
  private riverLfo?: OscillatorNode;
  private riverLfoGain?: GainNode;
  private machinery?: OscillatorNode;
  private machineryGain?: GainNode;
  private currentRun?: MusicRun;
  private fadingRuns = new Set<MusicRun>();
  private musicVoices = new Set<Voice>();
  private sfxGroups = new Set<SfxGroup>();
  private scheduler?: ReturnType<typeof setInterval>;
  private fadeTimer?: ReturnType<typeof setTimeout>;
  private region: Region = "oasis";
  private track: TrackPreference = "auto";
  private cinematic = false;
  private cinematicScore = false;
  private passiveResume?: Promise<void>;
  private disposed = false;
  private noiseBuffer?: AudioBuffer;
  private voices = 0;
  private cueGain = 1;
  private roomMix = GAME_SFX_DEFAULT_ROOM_MIX;
  private last = new Map<SoundCue, number>();
  private hidden = false;
  muted = false;
  sfxVolume = 0.7;
  ambienceVolume = 0.22;
  musicVolume = 0.25;

  constructor() {
    if (typeof document !== "undefined") {
      this.hidden = document.hidden;
      document.addEventListener("visibilitychange", this.visibility);
      window.addEventListener("pagehide", this.background);
      window.addEventListener("pageshow", this.visibility);
      window.addEventListener("pointerup", this.gesture, true);
      window.addEventListener("keydown", this.gesture, true);
    }
  }

  private gesture = () => {
    if (this.context && this.context.state !== "running") void this.unlock();
  };

  private background = () => {
    if (this.disposed || this.hidden) return;
    this.hidden = true;
    this.stopTransientSounds();
    this.stopScheduler();
    this.stopAmbience();
    this.stopMusicVoices();
    const context = this.context;
    void context?.suspend().then(() => {
      // A quick return can resolve suspend after the foreground resume.
      if (!this.disposed && !this.hidden && this.context === context && context.state !== "running") {
        this.resumeContext(context, false);
      }
    }).catch(() => undefined);
  };

  private visibility = () => {
    if (this.disposed) return;
    if (document.hidden) { this.background(); return; }
    this.hidden = false;
    this.applyVolumes();
    if (this.context) this.resumeContext(this.context, false);
  };

  private resumeContext(context: AudioContext, gesture: boolean) {
    if (context.state === "closed" || this.hidden) return;
    if (context.state === "running") {
      this.refreshBackground(!this.scheduler);
      return Promise.resolve();
    }
    if (!gesture && this.passiveResume) return this.passiveResume;
    // A pending passive resume must not consume a subsequent trusted gesture.
    const resumed = context.resume().then(() => {
      if (!this.disposed && !this.hidden && this.context === context) this.refreshBackground(!this.scheduler);
    }).catch(() => undefined).finally(() => {
      if (this.passiveResume === resumed) this.passiveResume = undefined;
    });
    if (!gesture) this.passiveResume = resumed;
    return resumed;
  }

  unlock() {
    if (typeof window === "undefined" || this.disposed) return;
    try {
      if (!this.context) {
        const context = new AudioContext();
        const sfx = context.createGain();
        const ambience = context.createGain();
        const music = context.createGain();
        const bossMusic = context.createGain();
        const bossLimiter = context.createWaveShaper();
        const curve = new Float32Array(4097);
        for (let i = 0; i < curve.length; i++) {
          const sample = 2 * i / (curve.length - 1) - 1;
          const magnitude = Math.abs(sample);
          curve[i] = magnitude <= 0.36 ? sample : Math.sign(sample) * (0.36 + 0.14 * Math.tanh((magnitude - 0.36) / 0.14));
        }
        bossLimiter.curve = curve;
        bossLimiter.oversample = "2x";
        this.sfxRoom = createSfxRoom(context, context.destination);
        this.sfxRoom.setMix(this.roomMix);
        sfx.connect(this.sfxRoom.input);
        ambience.connect(context.destination);
        music.connect(context.destination);
        bossMusic.connect(bossLimiter).connect(context.destination);
        this.context = context;
        this.sfx = sfx;
        this.ambience = ambience;
        this.music = music;
        this.bossMusic = bossMusic;
        this.bossLimiter = bossLimiter;
        this.createNoiseBuffer();
      }
      this.applyVolumes();
      return this.resumeContext(this.context, true);
    } catch { /* Audio is optional when the browser blocks it. */ }
  }

  setLevels(muted: boolean, sfx: number, ambience: number, music = 0.25) {
    if (muted && !this.muted) this.stopTransientSounds();
    this.muted = muted;
    this.sfxVolume = Number.isFinite(sfx) ? Math.max(0, Math.min(1, sfx)) : 0.7;
    this.ambienceVolume = Number.isFinite(ambience) ? Math.max(0, Math.min(1, ambience)) : 0.22;
    this.musicVolume = Number.isFinite(music) ? Math.max(0, Math.min(1, music)) : 0.25;
    this.applyVolumes();
    this.refreshBackground();
  }

  private mountPhase: MountMusicPhase = "mountain";

  setScene(region: Region, track: TrackPreference, cinematic: boolean, cinematicScore = false, mountPhase: MountMusicPhase = "mountain") {
    if (cinematic && !this.cinematic) this.stopTransientSounds();
    this.mountPhase = mountPhase;
    this.region = region;
    this.track = track;
    this.cinematic = cinematic;
    this.cinematicScore = cinematic && cinematicScore;
    this.applyVolumes();
    this.refreshBackground();
  }

  private applyVolumes() {
    const time = this.context?.currentTime ?? 0;
    this.sfx?.gain.setTargetAtTime(this.muted || this.hidden || this.cinematic ? 0 : this.sfxVolume * GAME_SFX_MASTER_TRIM, time, 0.025);
    const silent = this.muted || this.cinematic || this.hidden;
    this.ambience?.gain.setTargetAtTime(silent ? 0 : this.ambienceVolume * 0.12, time, 0.12);
    const musicSilent = this.muted || this.hidden || (this.cinematic && !this.cinematicScore);
    const musicTrim = musicSilent ? 0 : 0.48 * (this.cinematicScore ? 0.35 : 1);
    this.music?.gain.setTargetAtTime(this.musicVolume * musicTrim, time, 0.12);
    // Keep the default loudness and give the upper slider range more travel.
    // Only the boss bus feeds the soft peak ceiling.
    const bossVolume = this.musicVolume <= 0.25
      ? this.musicVolume * 3.2
      : 0.8 + (this.musicVolume - 0.25) * 1.6;
    this.bossMusic?.gain.setTargetAtTime(bossVolume * musicTrim, time, 0.12);
  }

  private createNoiseBuffer() {
    const context = this.context!;
    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
  }

  private startAmbience() {
    if (this.ambientSource || !this.context || !this.ambience || !this.noiseBuffer) return;
    const context = this.context;
    const source = context.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = this.region === "gatehouse" ? "bandpass" : "lowpass";
    filter.frequency.value = this.region === "gatehouse" ? 620 : this.region === "caravan" ? 350 : 280;
    if (this.region === "gatehouse") {
      filter.Q.value = 0.45;
      const swell = context.createGain();
      swell.gain.value = 0.65;
      const lfo = context.createOscillator();
      const depth = context.createGain();
      lfo.frequency.value = 0.42;
      depth.gain.value = 0.2;
      lfo.connect(depth).connect(swell.gain);
      source.connect(filter).connect(swell).connect(this.ambience);
      lfo.start();
      this.riverGain = swell;
      this.riverLfo = lfo;
      this.riverLfoGain = depth;
    } else source.connect(filter).connect(this.ambience);
    source.start();
    this.ambientSource = source;
    this.ambientFilter = filter;
    if (this.region === "gatehouse") {
      const machine = context.createOscillator();
      const machineGain = context.createGain();
      machine.type = "sine";
      machine.frequency.value = 58;
      machineGain.gain.value = 0.055;
      machine.connect(machineGain).connect(this.ambience);
      machine.start();
      this.machinery = machine;
      this.machineryGain = machineGain;
    }
  }

  private stopAmbience() {
    try { this.ambientSource?.stop(); } catch {}
    try { this.machinery?.stop(); } catch {}
    try { this.riverLfo?.stop(); } catch {}
    this.ambientSource?.disconnect(); this.ambientFilter?.disconnect();
    this.riverGain?.disconnect(); this.riverLfo?.disconnect(); this.riverLfoGain?.disconnect();
    this.machinery?.disconnect(); this.machineryGain?.disconnect();
    this.ambientSource = undefined; this.ambientFilter = undefined;
    this.riverGain = undefined; this.riverLfo = undefined; this.riverLfoGain = undefined;
    this.machinery = undefined; this.machineryGain = undefined;
  }

  private refreshBackground(resuming = false) {
    const context = this.context;
    if (!context || this.disposed) return;
    const active = !this.hidden && !this.muted && context.state === "running";
    if (!active || this.cinematic || this.ambienceVolume === 0) this.stopAmbience();
    else if (this.ambientSource && this.ambientFilter) {
      // The region owns ambience even when the player chooses a different soundtrack.
      const target = this.region === "gatehouse" ? 620 : this.region === "caravan" ? 350 : 280;
      this.ambientFilter.frequency.setTargetAtTime(target, context.currentTime, 0.25);
      if (this.region === "gatehouse" && !this.machinery) { this.stopAmbience(); this.startAmbience(); }
      if (this.region !== "gatehouse" && this.machinery) { this.stopAmbience(); this.startAmbience(); }
    } else this.startAmbience();

    if (!active || (this.cinematic && !this.cinematicScore) || this.musicVolume === 0) {
      this.stopScheduler();
      this.stopMusicVoices();
      this.currentRun?.gain.gain.setTargetAtTime(0, context.currentTime, 0.08);
      return;
    }
    const id: SoundtrackId = this.track === "auto" ? this.region : this.track;
    const mountainBoss = id === "mountMoloch" && !this.cinematic;
    if (this.currentRun?.id !== id || this.currentRun.mountainBoss !== mountainBoss) this.switchMusic(id, mountainBoss);
    else {
      if (!this.scheduler) this.currentRun.gain.gain.setTargetAtTime(this.currentRun.targetGain, context.currentTime, 0.15);
      if (resuming) this.currentRun.nextAt = context.currentTime + 0.05;
    }
    this.startScheduler();
  }

  private switchMusic(id: SoundtrackId, mountainBoss: boolean) {
    const context = this.context;
    const destination = mountainBoss ? this.bossMusic : this.music;
    if (!context || !destination) return;
    const previous = this.currentRun;
    const at = context.currentTime;
    if (previous) {
      previous.gain.gain.cancelScheduledValues(at);
      previous.gain.gain.setValueAtTime(previous.gain.gain.value, at);
      previous.gain.gain.linearRampToValueAtTime(0, at + 0.75);
      this.fadingRuns.add(previous);
      if (this.fadeTimer) clearTimeout(this.fadeTimer);
      this.fadeTimer = setTimeout(() => {
        for (const run of this.fadingRuns) run.gain.disconnect();
        this.fadingRuns.clear();
        this.fadeTimer = undefined;
      }, 850);
    }
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, at);
    const targetGain = mountainBoss ? MOUNT_BOSS_GAIN : 1;
    gain.gain.linearRampToValueAtTime(targetGain, at + 0.75);
    gain.connect(destination);
    this.currentRun = { id, mountainBoss, targetGain, gain, nextAt: at + 0.06, step: 0 };
  }

  private startScheduler() {
    if (this.scheduler || !this.currentRun) return;
    this.scheduler = setInterval(() => this.scheduleMusic(), 90);
    this.scheduleMusic();
  }

  private stopScheduler() {
    if (this.scheduler) clearInterval(this.scheduler);
    this.scheduler = undefined;
  }

  private stopMusicVoices() {
    for (const voice of this.musicVoices) {
      try { voice.source.stop(); } catch {}
      for (const node of voice.nodes) node.disconnect();
    }
    this.musicVoices.clear();
  }

  private musicTone(run: MusicRun, note: MusicNote | MusicPercussion, at: number) {
    const context = this.context;
    if (!context || this.musicVoices.size >= 32) return;
    const voice: MusicVoice = "kind" in note ? scheduleMusicPercussion(context, run.gain, note, at) : scheduleMusicVoice(context, run.gain, note, at);
    this.musicVoices.add(voice);
    voice.source.onended = () => {
      this.musicVoices.delete(voice);
      for (const node of voice.nodes) node.disconnect();
    };
  }

  private scheduleMusic() {
    const context = this.context;
    const run = this.currentRun;
    if (!context || !run || context.state !== "running" || this.hidden || this.muted || (this.cinematic && !this.cinematicScore) || this.musicVolume === 0) return;
    const mountPhase = run.mountainBoss ? this.mountPhase : undefined;
    const eighth = 30 / musicTempo(run.id, mountPhase);
    // Scheduling at most one eighth ahead prevents background catch-up bursts.
    if (run.nextAt < context.currentTime - eighth) run.nextAt = context.currentTime + 0.04;
    let scheduled = 0;
    while (run.nextAt < context.currentTime + 0.2 && scheduled++ < 3) {
      const step = run.step % MUSIC_STEPS_PER_CYCLE;
      const at = Math.max(run.nextAt, context.currentTime + 0.005);
      for (const note of notesForMusicStep(run.id, step, mountPhase)) this.musicTone(run, note, at);
      for (const hit of percussionForMusicStep(run.id, step, mountPhase)) this.musicTone(run, hit, at);
      run.step++;
      run.nextAt += eighth;
    }
  }

  stopTransientSounds() {
    for (const group of this.sfxGroups) {
      for (const voice of group.active) {
        try { voice.source.stop(); } catch {}
        for (const node of voice.nodes) node.disconnect();
      }
      group.active.clear();
    }
    this.sfxGroups.clear();
    this.voices = 0;
    this.last.clear();
    // Disconnect the short room taps so a canceled cue cannot echo on resume.
    this.sfx?.disconnect();
    this.sfxRoom?.dispose();
    if (this.context && this.sfx && !this.disposed) {
      this.sfxRoom = createSfxRoom(this.context, this.context.destination);
      this.sfxRoom.setMix(this.roomMix);
      this.sfx.connect(this.sfxRoom.input);
    } else this.sfxRoom = undefined;
  }

  setSfxTuning(tuning: { roomMix?: number; cueGain?: number }) {
    if (tuning.roomMix !== undefined) this.roomMix = Number.isFinite(tuning.roomMix) ? Math.max(0, Math.min(.35, tuning.roomMix)) : GAME_SFX_DEFAULT_ROOM_MIX;
    if (tuning.cueGain !== undefined) this.cueGain = Number.isFinite(tuning.cueGain) ? Math.max(0, Math.min(1.5, tuning.cueGain)) : 1;
    this.sfxRoom?.setMix(this.roomMix);
  }

  play(cue: SoundCue, variation = 0) {
    const context = this.context;
    if (!context || !this.sfx || context.state !== "running" || this.hidden || this.muted || this.cinematic) return;
    const recipe = soundRecipe(cue, variation);
    const now = context.currentTime;
    if (now - (this.last.get(cue) ?? -Infinity) < recipe.cooldown) return;
    const needed = recipe.parts.length;
    if (needed > 24) return;
    if (this.voices + needed > 24) {
      const candidates = [...this.sfxGroups].filter(group => group.priority < recipe.priority).sort((a, b) => a.priority - b.priority);
      for (const group of candidates) {
        const active = [...group.active];
        this.sfxGroups.delete(group);
        group.active.clear();
        this.voices = Math.max(0, this.voices - active.length);
        for (const voice of active) { try { voice.source.stop(); } catch {} for (const node of voice.nodes) node.disconnect(); }
        if (this.voices + needed <= 24) break;
      }
    }
    if (this.voices + needed > 24) return;
    const scheduled = scheduleSfxRecipe(context, this.sfx, recipe, now, this.cueGain);
    const group: SfxGroup = { voices: scheduled, active: new Set(scheduled), priority: recipe.priority };
    this.sfxGroups.add(group);
    this.voices += group.voices.length;
    this.last.set(cue, now);
    for (const voice of group.voices) voice.source.onended = () => {
      if (!group.active.delete(voice)) return;
      for (const node of voice.nodes) node.disconnect();
      this.voices = Math.max(0, this.voices - 1);
      if (group.active.size === 0) this.sfxGroups.delete(group);
    };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.visibility);
      window.removeEventListener("pagehide", this.background);
      window.removeEventListener("pageshow", this.visibility);
      window.removeEventListener("pointerup", this.gesture, true);
      window.removeEventListener("keydown", this.gesture, true);
    }
    this.stopScheduler();
    if (this.fadeTimer) clearTimeout(this.fadeTimer);
    this.fadeTimer = undefined;
    this.stopTransientSounds();
    this.stopMusicVoices();
    this.stopAmbience();
    this.currentRun?.gain.disconnect();
    this.currentRun = undefined;
    for (const run of this.fadingRuns) run.gain.disconnect();
    this.fadingRuns.clear();
    this.sfx?.disconnect(); this.ambience?.disconnect(); this.music?.disconnect(); this.bossMusic?.disconnect(); this.bossLimiter?.disconnect();
    void this.context?.close().catch(() => undefined);
    this.context = undefined;
  }
}

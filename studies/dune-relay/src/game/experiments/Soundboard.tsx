"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { assetUrl } from "../assetUrl";
import { GameAudio, GAME_SFX_DEFAULT_ROOM_MIX } from "../audio";
import { isPlaytestMode } from "../playtestMode";
import { SOUND_CUE_CATALOG, type SoundCue } from "../sfx";
import { SOUNDTRACKS, type SoundtrackId } from "../soundtracks";
import styles from "./Soundboard.module.css";

type Sequence = { label: string; steps: { cue: SoundCue; after: number; variation?: number }[] };
const SEQUENCES: Sequence[] = [
  { label: "Water Jet · create → fire", steps: [{ cue: "createJet", after: 0 }, { cue: "jet", after: 470 }] },
  { label: "Flywheel · create → impact", steps: [{ cue: "createFlywheel", after: 0 }, { cue: "flywheel", after: 480 }] },
  { label: "Prism · create → clear", steps: [{ cue: "createPrism", after: 0 }, { cue: "prism", after: 540 }] },
  { label: "Companion · launch → land", steps: [{ cue: "keeper", after: 0 }, { cue: "grantLand", after: 610 }] },
  { label: "Salt · crack → break", steps: [{ cue: "salt", after: 0 }, { cue: "saltBreak", after: 360 }] },
  { label: "Awning · close → open", steps: [{ cue: "awning", after: 0 }, { cue: "awningOpen", after: 820 }] },
];
const DEFAULTS = { volume: 0.7, room: GAME_SFX_DEFAULT_ROOM_MIX, gain: 1, depth: 4 };

export default function Soundboard() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [issue, setIssue] = useState("");
  const [selected, setSelected] = useState<SoundCue>("clear");
  const [volume, setVolume] = useState(DEFAULTS.volume);
  const [room, setRoom] = useState(DEFAULTS.room);
  const [gain, setGain] = useState(DEFAULTS.gain);
  const [depth, setDepth] = useState(DEFAULTS.depth);
  const [withMusic, setWithMusic] = useState(false);
  const [track, setTrack] = useState<SoundtrackId>("oasis");
  const [playing, setPlaying] = useState("");
  const audio = useRef<GameAudio | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const back = `${assetUrl("/")}?playtest=1`;

  const stop = useCallback(() => {
    for (const timer of timers.current) clearTimeout(timer);
    timers.current.clear();
    audio.current?.stopTransientSounds();
    setPlaying("");
  }, []);

  useEffect(() => {
    if (!isPlaytestMode(window.location.search)) { setAllowed(false); return; }
    setAllowed(true);
    const sound = new GameAudio();
    sound.setLevels(false, DEFAULTS.volume, 0, 0);
    sound.setScene("oasis", "oasis", false);
    audio.current = sound;
    const hidden = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      for (const timer of timers.current) clearTimeout(timer);
      timers.current.clear();
      sound.stopTransientSounds();
      sound.dispose();
      audio.current = null;
    };
  }, [stop]);

  useEffect(() => {
    audio.current?.setLevels(false, volume, 0, withMusic ? 0.25 : 0);
    audio.current?.setSfxTuning({ roomMix: room, cueGain: gain });
    audio.current?.setScene("oasis", track, false);
  }, [volume, room, gain, withMusic, track]);

  const enable = async () => {
    if (!audio.current) return;
    try {
      await audio.current.unlock();
      setEnabled(true);
      setIssue("");
    } catch { setIssue("Audio could not start. Check this browser's sound settings and try again."); }
  };
  const play = (cue: SoundCue, variation = 0) => {
    if (!enabled || !audio.current) return;
    stop();
    setSelected(cue);
    setPlaying(SOUND_CUE_CATALOG.find(item => item.id === cue)?.label ?? cue);
    audio.current.play(cue, variation);
  };
  const sequence = (entry: Sequence | "cascade") => {
    if (!enabled || !audio.current) return;
    stop();
    const label = entry === "cascade" ? "Cascade run" : entry.label;
    const steps = entry === "cascade"
      ? Array.from({ length: depth }, (_, index) => ({ cue: "cascade" as SoundCue, after: index * 220, variation: Math.min(index, 8) }))
      : entry.steps;
    setPlaying(label);
    for (const step of steps) {
      const timer = setTimeout(() => {
        timers.current.delete(timer);
        audio.current?.play(step.cue, step.variation ?? 0);
      }, step.after);
      timers.current.add(timer);
    }
    const last = Math.max(0, ...steps.map(step => step.after));
    const timer = setTimeout(() => { timers.current.delete(timer); setPlaying(""); }, last + 1300);
    timers.current.add(timer);
  };
  const reset = () => {
    stop(); setVolume(DEFAULTS.volume); setRoom(DEFAULTS.room); setGain(DEFAULTS.gain);
    setDepth(DEFAULTS.depth); setWithMusic(false); setTrack("oasis"); setSelected("clear");
  };
  const groups = useMemo(() => Array.from(new Set(SOUND_CUE_CATALOG.map(item => item.group))), []);

  if (allowed === null) return <main className={styles.page}>Loading soundboard…</main>;
  if (!allowed) return <main className={styles.page}><div className={styles.denied}><h1>Soundboard unavailable</h1><p>This development tool is only available in the local playtest preview.</p><a href={back}>Back to Dune Relay</a></div></main>;
  return <main className={styles.page} data-testid="soundboard">
    <header className={styles.header}><div><span className={styles.kicker}>PLAYTEST · AUDIO LAB</span><h1>Soundboard</h1><p>Audition the actual in-game cues, combinations, and chapter music. Adjustments here are temporary.</p></div><a className={styles.back} href={back}>← Back to game</a></header>
    <div className={styles.layout}>
      <aside className={styles.controls} aria-label="Soundboard controls">
        {!enabled ? <button className={styles.start} onClick={() => void enable()}>Enable audio</button> : <p className={styles.ready}>Audio ready · {playing || "Select a sound"}</p>}
        {issue && <p role="alert" className={styles.issue}>{issue}</p>}
        <label>Audition volume <strong>{Math.round(volume * 100)}%</strong><input type="range" min="0" max="1" step="0.01" value={volume} onChange={event => setVolume(Number(event.target.value))} /></label>
        <label>Short room echo <strong>{Math.round(room * 100)}%</strong><input type="range" min="0" max="0.35" step="0.01" value={room} onChange={event => setRoom(Number(event.target.value))} /></label>
        <label>Cue gain <strong>{Math.round(gain * 100)}%</strong><input type="range" min="0" max="1.5" step="0.01" value={gain} onChange={event => setGain(Number(event.target.value))} /></label>
        <label>Cascade depth <strong>{depth}</strong><input type="range" min="2" max="8" step="1" value={depth} onChange={event => setDepth(Number(event.target.value))} /></label>
        <div className={styles.actions}><button onClick={() => play(selected)} disabled={!enabled}>Replay selected</button><button onClick={stop} disabled={!enabled}>Stop sounds</button><button onClick={reset}>Reset</button></div>
        <div className={styles.music}><label className={styles.check}><input type="checkbox" checked={withMusic} onChange={event => setWithMusic(event.target.checked)} disabled={!enabled} /> With music</label><label>Chapter soundtrack<select value={track} onChange={event => setTrack(event.target.value as SoundtrackId)} disabled={!enabled || !withMusic}>{SOUNDTRACKS.map(item => <option key={item.id} value={item.id}>{item.chapter} · {item.title}</option>)}</select></label><small>Music is off by default so you can judge the effect clearly.</small></div>
      </aside>
      <div className={styles.content}>
        <section className={styles.panel} aria-labelledby="sequence-heading"><h2 id="sequence-heading">In-game moments</h2><div className={styles.grid}>{SEQUENCES.map(entry => <button key={entry.label} disabled={!enabled} onClick={() => sequence(entry)}>{entry.label}<span>▶</span></button>)}<button disabled={!enabled} onClick={() => sequence("cascade")}>Cascade run · {depth} rises<span>▶</span></button></div></section>
        {groups.map(group => <section className={styles.panel} key={group} aria-labelledby={`group-${group.replaceAll(" ", "-")}`}><h2 id={`group-${group.replaceAll(" ", "-")}`}>{group}</h2><div className={styles.grid}>{SOUND_CUE_CATALOG.filter(item => item.group === group).map(item => <button className={selected === item.id ? styles.selected : ""} key={item.id} disabled={!enabled} onClick={() => play(item.id)} aria-pressed={selected === item.id}>{item.label}<span>▶</span></button>)}</div></section>)}
      </div>
    </div>
  </main>;
}

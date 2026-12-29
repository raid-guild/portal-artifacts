"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { assetUrl } from "../assetUrl";
import { GameAudio } from "../audio";
import { createPuzzle, type Puzzle } from "../core";
import type { GameEvent } from "../GameCanvas";
import { isPlaytestMode } from "../playtestMode";
import { CHAPTER_12_OPENING_LEVELS, CROSSED_RELAY_LEVEL, RELAY_LEVEL, SIX_RELAY_LEVEL } from "./relay";

const GameCanvas = dynamic(() => import("../GameCanvas"), { ssr: false });

export default function RelayPrototype() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [level, setLevel] = useState(RELAY_LEVEL);
  const [muted, setMuted] = useState(false);
  const [run, setRun] = useState(0);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [result, setResult] = useState<"won" | "lost" | null>(null);
  const [issue, setIssue] = useState<string | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const audio = useRef<GameAudio | null>(null);
  const volumeBeforeMute = useRef(0.7);
  const skipReveal = useRef<(() => void) | null>(null);
  const back = `${assetUrl("/")}?playtest=1`;

  useEffect(() => {
    if (!isPlaytestMode(window.location.search)) { setAllowed(false); return; }
    setAllowed(true);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setReducedMotion(motion.matches);
    updateMotion();
    motion.addEventListener("change", updateMotion);
    const sound = new GameAudio();
    sound.setScene("raida", "auto", false);
    audio.current = sound;
    return () => {
      motion.removeEventListener("change", updateMotion);
      sound.dispose();
      audio.current = null;
    };
  }, []);

  function start(board = level) {
    audio.current?.unlock();
    setLevel(board);
    setPuzzle(createPuzzle(board));
    setResult(null);
    setIssue(null);
    setRun(value => value + 1);
  }

  function chooseBoard() {
    setPuzzle(null);
    setResult(null);
    setIssue(null);
  }

  function toggleMute() {
    const sound = audio.current;
    if (!sound) return;
    if (!muted) volumeBeforeMute.current = sound.sfxVolume;
    sound.setLevels(sound.muted, muted ? volumeBeforeMute.current : 0, sound.ambienceVolume, sound.musicVolume);
    setMuted(!muted);
  }

  const relays = puzzle?.relays;
  const openingIndex = CHAPTER_12_OPENING_LEVELS.findIndex(board => board.id === level.id);
  const nextOpening = result === "won" && openingIndex >= 0 ? CHAPTER_12_OPENING_LEVELS[openingIndex + 1] : undefined;

  function onEvent(event: GameEvent) {
    if (event.type === "turn") setPuzzle(event.puzzle);
    if (event.type === "win") setResult("won");
    if (event.type === "lose") setResult("lost");
  }

  if (allowed === null) return <main className="loading">Loading Relay playtest…</main>;
  if (!allowed) return <main className="loading"><div>Relay is available only in the local playtest preview. <a href={back}>Back to Dune Relay</a></div></main>;

  return <main className="viewport">
    <div className="frame" data-mode="puzzle" data-experiment={level.id} data-result={result ?? "playing"}
      data-reduced-motion={reducedMotion} data-crates={puzzle?.goals.crate} data-moves={puzzle?.moves}
      data-relay-open={relays?.every(relay => relay.open)} data-relays-open={relays?.filter(relay => relay.open).length}>
      {puzzle && <GameCanvas key={run} prototype="relay" mode="puzzle" region="raida" activeCompanion={null}
        boardCompanion={null} mapPosition={null} repaired={false} caravanComplete={false} gatehouseComplete={false}
        gateOpening={false} nextLevel={null} replayDestinations={[]} replayMode={false} keeperMet={false} companionIntroduced={false}
        level={level} puzzle={puzzle} startingBoosters={[]} audio={audio.current} reducedMotion={reducedMotion}
        transitioning={false} interactionBlocked={result !== null || issue !== null} toolMode={null}
        authorizeTool={async () => false} onReady={() => true} onFailure={reason => setIssue(`The board could not load (${reason}).`)}
        onEvent={onEvent} skipReveal={skipReveal} />}
      <nav className="glitch-nav" aria-label="Relay playtest">
        <a href={back}>← Playtest home</a>
        {puzzle && <button onClick={chooseBoard}>Choose board</button>}
        {puzzle && <button onClick={() => start()}>Retry</button>}
        {puzzle && <button onClick={toggleMute} aria-pressed={muted}>Mute SFX</button>}
      </nav>
      {!puzzle && <div className="scrim"><div className="dialog-card glitch-intro" role="dialog" aria-label="Relay playtest">
        <h2>Relay</h2>
        <p>{CROSSED_RELAY_LEVEL.briefing}</p>
        <section aria-label="Chapter 12 opening">
          <h3>Chapter 12 opening</h3>
          <div className="briefing-actions">
            {CHAPTER_12_OPENING_LEVELS.map((board, index) =>
              <button key={board.id} className="primary" onClick={() => start(board)}>12.{index + 1} · {board.title}</button>)}
          </div>
        </section>
        <section aria-label="Relay experiments">
          <h3>Relay experiments</h3>
          <div className="briefing-actions">
            <button className="primary" onClick={() => start(RELAY_LEVEL)}>A · Single relay</button>
            <button className="primary" onClick={() => start(CROSSED_RELAY_LEVEL)}>B · Crossed circuits</button>
            <button className="primary" onClick={() => start(SIX_RELAY_LEVEL)}>C · Six circuits</button>
          </div>
        </section>
      </div></div>}
      {(result || issue) && <div className="scrim"><div className="dialog-card glitch-intro" role="dialog" aria-label="Relay result">
        <h2>{result === "won" ? level.victoryTitle : result === "lost" ? "Out of moves" : "Board interrupted"}</h2>
        <p>{issue ?? (result === "won" ? level.victoryMessage : "Cargo is still on the board.")}</p>
        <div className="briefing-actions">
          <a className="quiet" href={back}>Back to playtest</a>
          <button className="primary" onClick={chooseBoard}>Choose board</button>
          <button className="primary" onClick={() => start()}>Retry</button>
          {nextOpening && <button className="primary" onClick={() => start(nextOpening)}>Next · {nextOpening.title}</button>}
        </div>
      </div></div>}
    </div>
  </main>;
}

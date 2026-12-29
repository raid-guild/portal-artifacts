"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { assetUrl } from "../assetUrl";
import { GameAudio } from "../audio";
import { createPuzzle, type Puzzle } from "../core";
import type { GameEvent } from "../GameCanvas";
import type { PlayableLevelDefinition } from "../levels";
import { isPlaytestMode } from "../playtestMode";
import { TutorialDialog } from "../TutorialDialog";
import { SCARAB_BOARDS, SCARAB_EXPERIMENT } from "./scarab";
import { SCARAB_PREVIEW_TUTORIAL } from "./scarabTutorial";
import styles from "./ScarabPrototype.module.css";

const GameCanvas = dynamic(() => import("../GameCanvas"), { ssr: false });
const emptyCounts = { turns: 0, created: 0, activated: 0, hits: 0, currentAdvances: 0, combos: 0, cratesDelivered: 0, saltBroken: 0 };

function objectiveText({ goals, moves }: PlayableLevelDefinition) {
  const cargo = goals.crate ? ` and deliver ${goals.crate} ${goals.crate === 1 ? "crate" : "crates"}` : "";
  const salt = goals.crust ? ` and break ${goals.crust} salt blocks` : "";
  return `Collect ${goals.water} water${cargo}${salt} in ${moves} moves.`;
}

export default function ScarabPrototype() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [boardIndex, setBoardIndex] = useState(0);
  const [lesson, setLesson] = useState<"intro" | "replay" | null>(null);
  const [lessonSeen, setLessonSeen] = useState(false);
  const [run, setRun] = useState(0);
  const [result, setResult] = useState<"won" | "lost" | null>(null);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [issue, setIssue] = useState<string | null>(null);
  const [counts, setCounts] = useState(emptyCounts);
  const [attempts, setAttempts] = useState(() => SCARAB_BOARDS.map(() => 0));
  const [reducedMotion, setReducedMotion] = useState(false);
  const audio = useRef<GameAudio | null>(null);
  const pendingCounts = useRef(emptyCounts);
  const generation = useRef(0);
  const skipReveal = useRef<(() => void) | null>(null);
  const board = SCARAB_BOARDS[boardIndex];
  const nextBoard = SCARAB_BOARDS[boardIndex + 1];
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

  function resetRun() {
    setRun(++generation.current);
    audio.current?.stopTransientSounds();
    pendingCounts.current = emptyCounts;
    setCounts(emptyCounts);
    setResult(null);
    setIssue(null);
  }

  function restart() {
    resetRun();
    audio.current?.unlock();
    setPuzzle(createPuzzle(board.level));
    setAttempts(previous => previous.map((count, index) => count + Number(index === boardIndex)));
  }

  function startPlaytest() {
    if (board.number === "11.1" && !lessonSeen) {
      setLesson("intro");
      return;
    }
    restart();
  }

  function continueFromLesson() {
    setLessonSeen(true);
    setLesson(null);
    restart();
  }

  function chooseBoard(index = boardIndex) {
    resetRun();
    setBoardIndex(index);
    setPuzzle(null);
  }

  function onEvent(event: GameEvent) {
    if (run !== generation.current) return;
    if (event.type === "resolvedTurn") {
      const { turn } = event;
      const current = pendingCounts.current;
      pendingCounts.current = {
        turns: current.turns + 1,
        created: current.created + (turn.stats.powersCreated.scarab ?? 0),
        activated: current.activated + (turn.stats.powersActivated.scarab ?? 0),
        hits: current.hits + turn.steps.reduce((total, step) =>
          total + (step.effects ?? []).reduce((count, effect) => count + (effect.power === "scarab" ? effect.targets.length : 0), 0), 0),
        currentAdvances: current.currentAdvances + turn.steps.filter(step => step.kind === "current").length,
        combos: current.combos + Object.values(turn.stats.combinations).reduce((total, uses) => total + uses, 0),
        cratesDelivered: current.cratesDelivered + turn.stats.cratesDelivered,
        saltBroken: current.saltBroken + turn.stats.saltBlocksBroken,
      };
    }
    if (event.type === "turn") {
      setCounts(pendingCounts.current);
      setPuzzle(event.puzzle);
    }
    if (event.type === "win") setResult("won");
    if (event.type === "lose") setResult("lost");
  }

  if (allowed === null) return <main className="loading">Loading Scarab playtest…</main>;
  if (!allowed) return <main className="loading"><div>Scarab is available only in the local playtest preview. <a href={back}>Back to Dune Relay</a></div></main>;

  return <main className="viewport">
    <div className="frame" data-mode="puzzle" data-experiment={SCARAB_EXPERIMENT} data-result={result ?? "playing"}
      data-board={board.number} data-attempts={attempts[boardIndex]} data-turns={counts.turns} data-combos={counts.combos}
      data-created={counts.created} data-activated={counts.activated} data-hits={counts.hits} data-current-advances={counts.currentAdvances}
      data-crates-delivered={counts.cratesDelivered} data-salt-broken={counts.saltBroken} data-reduced-motion={reducedMotion}
      data-moves={puzzle?.moves} data-water={puzzle?.goals.water} data-crates={puzzle?.goals.crate} data-salt={puzzle?.goals.crust}>
      {puzzle && <GameCanvas key={run} prototype="scarab" prototypeHint={board.hint} mode="puzzle" region="raida" activeCompanion="keeper"
        boardCompanion="keeper" mapPosition={null} repaired={false} caravanComplete={false} gatehouseComplete={false}
        gateOpening={false} nextLevel={null} replayDestinations={[]} replayMode={false} keeperMet={true} companionIntroduced={true}
        level={board.level} puzzle={puzzle} startingBoosters={[]} audio={audio.current} reducedMotion={reducedMotion}
        transitioning={false} interactionBlocked={result !== null || issue !== null} toolMode={null}
        authorizeTool={async () => false} onReady={() => true} onFailure={reason => {
          if (run === generation.current) setIssue(`The board could not load (${reason}).`);
        }} onEvent={onEvent} skipReveal={skipReveal} />}
      <div inert={Boolean(lesson)}>
        <nav className="glitch-nav" aria-label="Scarab playtest">
          <a href={back}>← Playtest home</a>
          {puzzle && <><button onClick={restart}>Retry</button><button onClick={() => chooseBoard()}>Choose board</button></>}
          <button onClick={() => void document.documentElement.requestFullscreen?.().catch(() => undefined)}>Full screen</button>
        </nav>
        {!puzzle && <div className="scrim"><div className="dialog-card glitch-intro" role="dialog" aria-label="Scarab playtest">
          <span className="speaker">PLAYTEST · SKY POINT CASTLE</span>
          <h2>{board.name}</h2>
          <fieldset className={styles.boards}>
            <legend>Choose a board</legend>
            {SCARAB_BOARDS.map((choice, index) => <button key={choice.number} type="button" aria-pressed={index === boardIndex}
              onClick={() => chooseBoard(index)}>
              {choice.number} {choice.name}
            </button>)}
          </fieldset>
          <p>{board.briefing}</p>
          <p>{objectiveText(board.level)}</p>
          <div className="briefing-actions">
            <a className="quiet" href={back}>Back</a>
            <button className="quiet" onClick={() => setLesson("replay")}>Watch Scarab lesson</button>
            <button className="primary" onClick={startPlaytest}>Start playtest →</button>
          </div>
        </div></div>}
      </div>
      {lesson && <TutorialDialog tutorial={SCARAB_PREVIEW_TUTORIAL} mode={lesson} reducedMotion={reducedMotion}
        onSkip={continueFromLesson} onContinue={continueFromLesson} onBack={() => setLesson(null)} />}
      {(result || issue) && <div className="scrim"><div className="dialog-card glitch-intro" role="dialog" aria-label="Scarab result">
        <span className="speaker">{board.number} · {board.name}</span>
        <h2>{issue ? "Board interrupted" : result === "won" ? board.level.victoryTitle : "Out of moves"}</h2>
        {issue && <p>{issue}</p>}
        {result === "won" && !issue && <p>{board.victory}</p>}
        {!issue && <p>Moves used {counts.turns} · Scarabs built {counts.created} · Activated {counts.activated} · Remote hits {counts.hits} · Combos {counts.combos}</p>}
        <div className="briefing-actions">
          <button className="quiet" onClick={() => chooseBoard()}>Choose board</button>
          {result === "won" && nextBoard && !issue && <button className="primary" onClick={() => chooseBoard(boardIndex + 1)}>Next board →</button>}
          <button className={result === "won" && nextBoard && !issue ? "quiet" : "primary"} onClick={restart}>Retry →</button>
        </div>
      </div></div>}
    </div>
  </main>;
}

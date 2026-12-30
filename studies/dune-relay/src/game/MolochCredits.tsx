"use client";

import { useEffect, useRef, useState } from "react";
import { assetUrl } from "./assetUrl";

const duration = 14;
const sparksPerBurst = 16;
const bursts = [
  { time: 1.9, x: 0.21, y: 0.24, color: "#ffd887" },
  { time: 6.5, x: 0.80, y: 0.23, color: "#9bdaff" },
  { time: 10.65, x: 0.18, y: 0.19, color: "#ffd887" },
];

function drawFireworks(ctx: CanvasRenderingContext2D, width: number, height: number, time: number) {
  ctx.clearRect(0, 0, width, height);
  const size = Math.min(width, height);
  for (const [index, burst] of bursts.entries()) {
    const age = time - burst.time;
    if (age < -0.8 || age > 1.5) continue;
    const x = burst.x * width;
    const y = burst.y * height;
    ctx.fillStyle = ctx.strokeStyle = burst.color;
    if (age < 0) {
      const travel = 1 + age / 0.8;
      const altitude = y + (1 - travel) ** 2 * height * 0.5;
      ctx.globalAlpha = Math.min(0.8, travel + 0.2);
      ctx.fillRect(x, altitude, 2, 3);
      ctx.globalAlpha *= 0.55;
      ctx.fillRect(x, altitude + 5, 1, 10);
      continue;
    }
    ctx.lineWidth = 1.5;
    for (let i = 0; i < sparksPerBurst; i++) {
      const angle = (i / sparksPerBurst + index * 0.067) * Math.PI * 2;
      const speed = size * (0.065 + ((i * 7 + index) % 9) * 0.012);
      const spread = 1 - Math.exp(-2.1 * age);
      const px = x + Math.cos(angle) * speed * spread;
      const py = y + Math.sin(angle) * speed * spread + age * age * size * 0.024;
      ctx.globalAlpha = 0.77 * (1 - age / 1.5) ** 2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - Math.cos(angle) * speed * 0.12, py - Math.sin(angle) * speed * 0.12);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

export function MolochCredits({ reducedMotion, paused, onFinish }: {
  reducedMotion: boolean;
  paused: boolean;
  onFinish: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const elapsed = useRef(0);
  const [stage, setStage] = useState(0);
  const visibleStage = reducedMotion ? 4 : stage;

  useEffect(() => {
    if (!paused) action.current?.focus({ preventScroll: true });
  }, [paused]);

  useEffect(() => {
    if (reducedMotion) {
      elapsed.current = duration;
      setStage(4);
      return;
    }
    if (paused || elapsed.current >= duration) return;
    const surface = canvas.current;
    const ctx = surface?.getContext("2d");
    let frame: number | undefined;
    let previous: number | undefined;
    const tick = (now: number) => {
      frame = undefined;
      if (document.hidden) return;
      if (previous !== undefined) elapsed.current = Math.min(duration, elapsed.current + (now - previous) / 1000);
      previous = now;
      const time = elapsed.current;
      setStage(time >= duration ? 4 : time >= 9 ? 3 : time >= 5 ? 2 : time >= 2 ? 1 : 0);
      if (surface && ctx) {
        const width = surface.clientWidth;
        const height = surface.clientHeight;
        const density = Math.min(window.devicePixelRatio || 1, 2);
        const pxWidth = Math.round(width * density);
        const pxHeight = Math.round(height * density);
        if (surface.width !== pxWidth || surface.height !== pxHeight) {
          surface.width = pxWidth;
          surface.height = pxHeight;
        }
        ctx.setTransform(density, 0, 0, density, 0, 0);
        drawFireworks(ctx, width, height, time);
      }
      if (time < duration) frame = requestAnimationFrame(tick);
    };
    const visibility = () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      previous = undefined;
      if (!document.hidden && elapsed.current < duration) frame = requestAnimationFrame(tick);
    };
    document.addEventListener("visibilitychange", visibility);
    visibility();
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [paused, reducedMotion]);

  return (
    <section className="moloch-credits" role="dialog" aria-modal="true" aria-label="Dune Relay credits"
      data-credits-stage={visibleStage}>
      <img src={assetUrl("/cinematics/moloch-castle-celebration.webp")} alt="" />
      {!reducedMotion && <canvas ref={canvas} aria-hidden="true" />}
      <div className="moloch-credits-copy">
        <h2 data-visible={visibleStage >= 1}>Dune Relay</h2>
        <div data-visible={visibleStage >= 2}>
          <p>Thank you to our playtesters</p>
          <p>Thank you for restoring the kingdom</p>
        </div>
        <p className="moloch-credits-teaser" data-visible={visibleStage >= 3}>new epoch coming soon</p>
      </div>
      <button ref={action} className="primary moloch-credits-action" type="button" onClick={onFinish} disabled={paused}
        onKeyDown={event => { if (event.key === "Tab") event.preventDefault(); }}>
        {visibleStage === 4 ? "View restored kingdom" : "Skip credits"} <span aria-hidden="true">→</span>
      </button>
    </section>
  );
}

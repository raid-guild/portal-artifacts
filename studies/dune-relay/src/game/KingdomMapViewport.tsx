"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

export function KingdomMapViewport({ focusRegion, landscapeLocked, children }: {
  focusRegion: string;
  landscapeLocked: boolean;
  children: ReactNode;
}) {
  const map = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ x: number; y: number; dragged: boolean } | null>(null);

  useLayoutEffect(() => {
    const viewport = map.current;
    const target = viewport?.querySelector<HTMLElement>(`[data-atlas-region="${focusRegion}"]`);
    if (!viewport || !target) return;
    const centerOnTarget = () => {
      const area = viewport.getBoundingClientRect(), label = target.getBoundingClientRect();
      const centerX = viewport.scrollLeft + label.left - area.left + label.width / 2;
      const centerY = viewport.scrollTop + label.top - area.top + label.height / 2;
      viewport.scrollLeft = Math.max(0, centerX - viewport.clientWidth / 2);
      viewport.scrollTop = Math.max(0, centerY - viewport.clientHeight / 2);
    };
    centerOnTarget();
    const resize = new ResizeObserver(centerOnTarget);
    resize.observe(viewport);
    return () => resize.disconnect();
  }, [focusRegion]);

  useEffect(() => {
    if (!landscapeLocked) return;
    const orientation = screen.orientation as ScreenOrientation & { lock?: (value: string) => Promise<void> };
    if (!orientation?.lock) return;
    void orientation.lock("any").catch(() => undefined);
    return () => { void orientation.lock?.("landscape").catch(() => undefined); };
  }, [landscapeLocked]);

  return <div className="atlas-map" ref={map} tabIndex={0} role="region" aria-label="Scrollable kingdom map"
    onKeyDown={event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const horizontal = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
      const vertical = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
      if (!horizontal && !vertical) return;
      // Phaser captures the arrow keys globally while the game sits behind the atlas.
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.scrollBy(horizontal * 48, vertical * 48);
    }}
    onPointerDownCapture={event => {
      gesture.current = { x: event.clientX, y: event.clientY, dragged: false };
    }}
    onPointerMoveCapture={event => {
      const start = gesture.current;
      if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) start.dragged = true;
    }}
    onPointerCancelCapture={() => { if (gesture.current) gesture.current.dragged = true; }}
    onClickCapture={event => {
      if (event.detail && gesture.current?.dragged) {
        event.preventDefault();
        event.stopPropagation();
      }
      gesture.current = null;
    }}>
    <div className="atlas-plane">{children}</div>
  </div>;
}

import type { FieldLog } from './discovery';
import type { DrivePose } from './navigation';

export const chargeDuration = 60;
export const cruiseFactor = 4;

// Real seconds are consumed by the charge. Only the simulated drive and its
// journey clock receive the extra time. UI, photos and survey shots stay live.
export function createCruise(canvas: HTMLCanvasElement, log: FieldLog) {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'cruise-cancel';
  button.title = 'Cancel accelerated cruise';
  canvas.parentElement!.append(button);
  let walking = false;
  let lastText = '';
  function refresh() {
    const left = Math.ceil(log.cruiseSeconds ?? 0);
    const status = left ? (walking ? 'active' : 'ready') : 'idle';
    if (canvas.dataset.cruise !== status) canvas.dataset.cruise = status;
    const text = left ? (walking ? '4× cruise · ' + left + 's' : '4× ready') + '   ×' : '';
    if (text === lastText && button.hidden === !left) return;
    lastText = text;
    button.hidden = !left;
    button.textContent = text;
    button.setAttribute('aria-label', (walking ? 'Cruise active' : 'Cruise ready') + ', cancel');
  }
  function cancel() {
    if (log.cruiseSeconds) log.cruiseSeconds = 0;
    refresh();
  }
  button.onclick = () => { cancel(); canvas.focus({preventScroll:true}); };
  refresh();
  return {
    charge() { log.cruiseSeconds = chargeDuration; refresh(); },
    setMoving(value: boolean) { walking = value; if (!walking) cancel(); else refresh(); },
    cancel,
    advance(dt: number, gap: number, topSpeed: number, unsafe: boolean) {
      if (!walking || !log.cruiseSeconds) return dt;
      // Reserve a normal-speed approach even when a slow browser skips frames.
      const remaining = Math.max(0, gap - 5);
      const usable = Math.min(dt, log.cruiseSeconds, remaining / (topSpeed * cruiseFactor));
      if (unsafe || usable <= 0) { cancel(); return dt; }
      log.cruiseSeconds -= usable;
      if (usable < dt) cancel();
      else refresh();
      return dt + usable * (cruiseFactor - 1);
    }
  };
}

// Ignore a landmark behind the Walker or clearly outside its forward path.
export function forwardGap(pose: DrivePose, point: {x:number;z:number}, radius: number) {
  const dx = point.x - pose.x, dz = point.z - pose.z;
  const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw);
  if (-dx * c + dz * s <= 0 || Math.abs(dx * s + dz * c) > radius) return Infinity;
  return Math.hypot(dx,dz) - radius;
}

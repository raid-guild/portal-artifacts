import type { FieldLog } from './discovery';
import type { DrivePose } from './navigation';

export const chargeDuration = 60;
export const cruiseFactor = 4;
type CruiseBlock = '' | 'Sandstorm' | 'Throttle fault';
const approachBuffer = 5;

// Real seconds are consumed by the charge. Only the simulated drive and its
// journey clock receive the extra time. UI, photos and survey shots stay live.
export function createCruise(canvas: HTMLCanvasElement, log: FieldLog) {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'cruise-cancel';
  button.title = 'Cancel accelerated cruise';
  canvas.parentElement!.append(button);
  let walking = false;
  let clearing = false;
  let block: CruiseBlock = '';
  let lastText = '';
  let brakeNotice = 0;
  function refresh() {
    const left = Math.ceil(log.cruiseSeconds ?? 0);
    const reason = block || (clearing ? (canvas.dataset.perimeter ? 'Survey perimeter' : 'Clearing site') : '');
    const status = left ? (reason ? 'held' : walking ? 'active' : 'ready') : block ? 'blocked' : 'idle';
    if (canvas.dataset.cruise !== status) canvas.dataset.cruise = status;
    const text = left ? (reason ? '4× held · ' + reason : walking ? '4× cruise · ' + left + 's' : '4× ready') + '   ×'
      : block ? '4× off · ' + block : brakeNotice ? '1× · Approaching site' : '';
    if (text === lastText) return;
    lastText = text;
    button.hidden = !text;
    button.disabled = !left;
    button.title = left ? 'Cancel accelerated cruise' : text;
    button.textContent = text;
    button.setAttribute('aria-label', left
      ? (reason ? 'Cruise held · ' + reason : walking ? 'Cruise active' : 'Cruise ready') + ', cancel'
      : text);
  }
  function cancel() {
    if (log.cruiseSeconds) log.cruiseSeconds = 0;
    clearing = false;
    refresh();
  }
  function brake() {
    window.clearTimeout(brakeNotice);
    brakeNotice = window.setTimeout(() => { brakeNotice = 0; refresh(); }, 4200);
    cancel();
  }
  button.onclick = () => { cancel(); canvas.focus({preventScroll:true}); };
  button.hidden = true;
  refresh();
  return {
    charge() { log.cruiseSeconds = chargeDuration; refresh(); },
    setMoving(value: boolean) { walking = value; if (!walking) cancel(); else refresh(); },
    setBlock(reason: CruiseBlock) {
      if (reason === block) return;
      block = reason;
      if (block === 'Throttle fault') cancel();
      else refresh();
    },
    cancel,
    advance(dt: number, approachGap: number, clearanceGap: number, topSpeed: number, perimeterTurn: boolean) {
      if (!walking || !log.cruiseSeconds || block || dt <= 0) return dt;
      // Brake for a first approach. Traversing an already surveyed site takes
      // normal time and leaves the earned charge untouched until clear.
      if (perimeterTurn) { cancel(); return dt; }
      if (approachGap <= approachBuffer) { brake(); return dt; }
      const safeTime = Math.max(0, Math.min(approachGap, clearanceGap) - approachBuffer) / (topSpeed * cruiseFactor);
      const usable = Math.min(dt, log.cruiseSeconds, safeTime);
      log.cruiseSeconds -= usable;
      if (usable < dt && usable === safeTime && approachGap <= clearanceGap) brake();
      else {
        clearing = usable < dt && !!log.cruiseSeconds;
        refresh();
      }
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

import type * as THREE from 'three';
import type { FieldLog } from './discovery';
import { devControls, stormSheltered } from './condition';
export type Action = {
  label: string;
  run(): void;
  startDrag?(): (pixels: number, released: boolean) => void;
};
export type Module = {
  update(): void;
  hit(ray: THREE.Raycaster): Action | undefined;
  actions(): Action[];
};
export type Voyage = {
  pilotScope?(): Action;
  scene: THREE.Scene;
  model: THREE.Object3D;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  render(): void;
  panel(title: string, content: HTMLElement): void;
  close(): void;
  clock(): void;
  hour: number; flow: boolean; storm: number; headlights: number;
  manualStorm?: number;
  dt: number; time: number; throttle: number; grade: number; phase: number;
  drive: 'walking' | 'parking' | 'parked';
  sound: boolean; reduced: boolean;
  gameVolume?: number;
  sceneRadioLevel?: number;
  radioDuck?: number;
  fieldLog?: FieldLog;
  waypointPosition?(): { x: number; z: number; name?: string; wellId?: import("./chapter").WellId };
  pose: { x: number; z: number; yaw: number };
};

const pad = (n: number) => String(n).padStart(2, '0');
export function dialTime(hour: number) {
  const m = Math.floor(hour * 60 + 1e-6) % 1440;
  return pad(Math.floor(m / 60)) + ':' + pad(m % 60);
}

export function setClockHour(ctx: Voyage, hour: number) {
  if (__GAME__ && !devControls()) return;
  const wrapped = hour % 24;
  ctx.hour = wrapped < 0 ? wrapped + 24 : wrapped;
  ctx.flow = false;
}

export function clockPanel(ctx: Voyage) {
  const box = document.createElement('div');
  box.className = 'chronometer';
  const template = document.querySelector<HTMLTemplateElement>('#survey-clock')!;
  box.append(template.content.cloneNode(true));
  const manual = !__GAME__ || devControls();
  const svg = box.querySelector('svg')!;
  const ticks = box.querySelector('.graduations')!;
  for (let i=0;i<120;i++) {
    const angle=i*3;
    const label=i%10===0 ? `<text x="120" y="49" text-anchor="middle" transform="rotate(${-angle} 120 45)" font-family="monospace" font-weight="bold" font-size="12">${pad((i/5+12)%24)}</text>` : '';
    ticks.insertAdjacentHTML('beforeend', `<g transform="rotate(${angle} 120 120)" fill="#3c2b1d"><path d="M120 19v${i%5 ? 6 : 14}" stroke="#533d29" stroke-width="${i%5 ? .8 : 2}"/>${label}</g>`);
  }
  const hours = box.querySelector<HTMLInputElement>('#hours')!;
  const wind = box.querySelector<HTMLInputElement>('#storm')!;
  const lamps = box.querySelector<HTMLInputElement>('#beams')!;
  const flow = box.querySelector<HTMLButtonElement>('#flow')!;
  const refresh = () => {
    hours.value = String(Math.floor(ctx.hour * 60 + 1e-6) % 1440);
    hours.setAttribute('aria-valuetext', dialTime(ctx.hour));
    box.querySelector('#clock-reading')!.textContent = dialTime(ctx.hour);
    box.querySelector('#clock-hand')!.setAttribute('transform', 'rotate(' + (ctx.hour*15-180) + ' 120 120)');
    flow.textContent = ctx.flow ? 'Hold time' : 'Run clock';
    wind.value = String(Math.round(ctx.storm*100));
    lamps.value = String(Math.round(ctx.headlights*100));
    box.querySelector('#wind-reading')!.textContent = (ctx.storm>.76 ? 'Sandstorm' : ctx.storm>.38 ? 'Gusts' : ctx.storm>.04 ? 'Breeze' : 'Clear') + ' · ' + wind.value + '%';
    box.querySelector('#beam-reading')!.textContent = ctx.headlights ? lamps.value+'%' : 'Off';
  };
  const setHour = (hour:number) => {
    setClockHour(ctx, hour);
    refresh(); ctx.render();
  };
  const turn = (e:PointerEvent) => {
    const r=svg.getBoundingClientRect();
    setHour(Math.atan2(r.x+r.width/2-e.clientX,e.clientY-r.y-r.height/2)*12/Math.PI);
  };
  if (manual) {
    svg.onpointerdown=e=>{svg.setPointerCapture(e.pointerId);turn(e)};
    svg.onpointermove=e=>{if(svg.hasPointerCapture(e.pointerId))turn(e)};
    hours.oninput=()=>setHour(hours.valueAsNumber/60);
    for (const b of box.querySelectorAll<HTMLButtonElement>('[data-time]')) b.onclick=()=>setHour(Number(b.dataset.time));
    if (__GAME__ && stormSheltered(ctx.fieldLog)) wind.disabled = true;
    else wind.oninput=()=>{ctx.storm=wind.valueAsNumber/100;if (__GAME__) ctx.manualStorm=ctx.storm;ctx.render();refresh()};
    flow.onclick=()=>{ctx.flow=!ctx.flow;refresh();ctx.render()};
  } else {
    svg.style.cursor = 'default';
    svg.style.touchAction = 'auto';
    flow.parentElement!.remove();
    hours.remove();
    box.querySelector('.chron-presets')!.remove();
    wind.remove();
    const windLabel = box.querySelector<HTMLLabelElement>('label[for=storm]')!;
    const caption = document.createElement('span');
    caption.textContent = windLabel.textContent;
    windLabel.replaceWith(caption);
  }
  lamps.oninput=()=>{ctx.headlights=lamps.valueAsNumber/100;refresh();ctx.render()};
  refresh();
  ctx.panel('Clock & weather',box);
  const timer = window.setInterval(()=>{if(!box.isConnected)clearInterval(timer);else if(ctx.flow) refresh()},500);
}

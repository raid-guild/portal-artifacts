import * as THREE from 'three';
import type { Journey } from './saves';
import { clockMount, oilGauge, radioKnobs, radioKnobX, radioKnobY, radioMount } from './cockpit';
import { cabRandom } from './cab-textures';
import { createClipboard, markWreck, type PointToMark } from './clipboard';
import { drawChartLabels, waypointReading, type ChartLabel } from './chart-labels';
import { availableSites, bearingTo, contactKnown, contactName, targetFor, trackedPin } from './discovery';
import { sites } from './chapter';
import { approachGap, oasisX, oasisZ, shorePoint } from './shore';
import { createSpotSchedule } from './radio-spots';
import { makeRadioMix } from './radio-mix';
import { createReceiverGhost, localInterference, protectedSignal } from './quiet-radio';
import { defaultLivePreset, loadLivePresets, parseLivePreset, saveLivePresets } from './live-radio';
import { setClockHour, type Action, type Module, type Voyage } from './voyage';
import { devControls, radioStormInterference } from './condition';
import walkerRadio from '../../../public/desert-walker/assets/walker-radio.mp3?url';
import orbitalRad from '../../../public/desert-walker/assets/orbital-rad.mp3?url';
import dockingLights from '../../../public/desert-walker/assets/docking-lights.mp3?url';
import raidTake1 from './assets/raid-take1.mp3?url';
import raidPortal from './assets/raid-portal.mp3?url';
import raidCohort from './assets/raid-cohort.mp3?url';
import raidHire from './assets/raid-hire.mp3?url';
import './instruments.css';

const stations = [
  { name: 'Walker Radio', source: walkerRadio },
  { name: 'Orbital Rad', source: orbitalRad },
  { name: 'Docking Lights', source: dockingLights },
];
const radioSpots = [raidTake1, raidPortal, raidCohort, raidHire];
const clamp = THREE.MathUtils.clamp;
const turn = Math.PI * 2;
const stationThreshold = .45;
const presetThreshold = .9;

function element<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, className?: string, copy?: string) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (copy) node.textContent = copy;
  return node;
}

function control(name: string, min: number, max: number, step: number, value: number) {
  const label = element('label', 'cab-range');
  const title = element('span', undefined, name);
  const range = element('input');
  range.type = 'range';
  range.setAttribute('aria-label', name);
  range.min = String(min);
  range.max = String(max);
  range.step = String(step);
  range.value = String(value);
  const output = element('output');
  label.append(title, output, range);
  return { label, range, output };
}

type ReceiverControl = 'volume' | 'station' | 'tuning';

function detentBuffer(context: AudioContext, heavy: boolean) {
  const length = heavy ? .052 : .033;
  const buffer = context.createBuffer(1, Math.round(length * context.sampleRate), context.sampleRate);
  const samples = buffer.getChannelData(0);
  const random = cabRandom(heavy ? 2883 : 2867);
  const pitch = heavy ? 490 : 810;
  for (let i = 0; i < samples.length; i++) {
    const t = i / context.sampleRate;
    const impact = .32 * Math.sin(t * pitch * turn) + .16 * Math.sin(t * pitch * 2.71 * turn);
    const scrape = (random() * 2 - 1) * Math.exp(-t * 860);
    samples[i] = Math.min(1, t * 3000) * (impact + .55 * scrape) * Math.exp(-t * (heavy ? 155 : 240));
  }
  return buffer;
}

type Connection = 'idle' | 'connecting' | 'playing' | 'blocked' | 'unavailable';
type Station = { name: string; source: string };

function radioAudio(ctx: Voyage, onAir: (spotPlaying: boolean) => void,
  onConnection: (state: Connection) => void) {
  const spatialStation = new Audio();
  const plainStation = new Audio();
  for (const station of [spatialStation, plainStation]) {
    station.preload = 'none';
    station.dataset.radioRole = 'station';
  }
  let audio = spatialStation;
  let plainLive = false;
  const spot = new Audio();
  spot.preload = 'none';
  spot.dataset.radioRole = 'spot';
  const schedule = createSpotSchedule();
  let context: AudioContext | undefined;
  let mix: ReturnType<typeof makeRadioMix> | undefined;
  let distanceGain = 1;
  let staticGain: GainNode | undefined;
  let ghost: ReturnType<typeof createReceiverGhost> | undefined;
  let local = 0;
  let protect = false;
  let tick: AudioBuffer | undefined;
  let clack: AudioBuffer | undefined;
  let source: string | undefined;
  let requested = false;
  let startId = 0;
  let lastClick = -Infinity;
  let staticLevel = 0;
  let signalLossUntil = 0;
  let listeningChannel: number | undefined;
  let listeningPosition = 0;
  let programVolume = 0;
  let activeSpot: {
    frequency: number;
    channel: number;
    events: AbortController;
    timeout?: number;
    playing: boolean;
  } | undefined;
  let next = '';
  let live = false;
  let loadedLive = false;
  let failedLive = false;
  let playBlocked = false;
  let stationVolume = 0;
  let liveEvents: AbortController | undefined;
  let liveTimeout: number | undefined;
  let frequency = 1;

  function stopLiveWatch() {
    liveEvents?.abort();
    liveEvents = undefined;
    window.clearTimeout(liveTimeout);
    liveTimeout = undefined;
  }

  function pauseStation() {
    ++startId;
    if (requested) audio.pause();
    requested = false;
    stopLiveWatch();
    if (loadedLive) {
      loadedLive = false;
      source = undefined;
      audio.removeAttribute('src');
      audio.load();
    }
  }

  function playStation() {
    if (requested || (live && (failedLive || playBlocked))) return;
    audio = live && plainLive ? plainStation : spatialStation;
    audio.loop = !live;
    audio.volume = stationVolume * (audio === plainStation
      ? distanceGain * (__GAME__ ? ctx.gameVolume ?? 1 : 1) : 1);
    if (source !== next) {
      source = next;
      loadedLive = live;
      audio.src = source;
    }
    requested = true;
    const token = ++startId;
    let receivedLive = false;
    const fail = () => {
      if (token !== startId) return;
      if (live) {
        pauseStation();
        if (!plainLive && !receivedLive && navigator.onLine) {
          // If a preset loses cross-origin support, keep the live stream playable.
          plainLive = true;
          playStation();
          return;
        }
        failedLive = true;
        onConnection('unavailable');
      } else requested = false;
    };
    if (live) {
      liveEvents = new AbortController();
      const options = { signal: liveEvents.signal };
      const connect = () => {
        if (token !== startId) return;
        onConnection('connecting');
        liveTimeout ??= window.setTimeout(fail, 12000);
      };
      audio.addEventListener('playing', () => {
        if (token !== startId || audio.paused) return;
        receivedLive = true;
        window.clearTimeout(liveTimeout);
        liveTimeout = undefined;
        onConnection('playing');
      }, options);
      audio.addEventListener('waiting', () => {
        if (audio.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) connect();
      }, options);
      audio.addEventListener('error', () => { if (audio.error) fail(); }, options);
      audio.addEventListener('ended', () => { if (audio.ended) fail(); }, options);
      audio.addEventListener('pause', () => {
        if (token !== startId || !audio.paused || audio.ended) return;
        window.clearTimeout(liveTimeout);
        liveTimeout = undefined;
        onConnection('idle');
      }, options);
      connect();
    }
    void audio.play().catch((error: unknown) => {
      if (token !== startId) return;
      if (live && error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'AbortError')) {
        pauseStation();
        playBlocked = true;
        onConnection('blocked');
      } else fail();
    });
  }

  function stopSpot() {
    if (!activeSpot) return;
    activeSpot.events.abort();
    window.clearTimeout(activeSpot.timeout);
    activeSpot = undefined;
    spot.pause();
    spot.currentTime = 0;
    onAir(false);
  }

  function finishSpot(playback: NonNullable<typeof activeSpot>) {
    if (activeSpot !== playback) return;
    if (!playback.playing) schedule.failBreak();
    stopSpot();
    if (listeningChannel !== undefined) playStation();
  }

  function startSpot(index: number) {
    if (listeningChannel === undefined) return;
    const playback: NonNullable<typeof activeSpot> = {
      frequency, channel: listeningChannel, events: new AbortController(), playing: false,
    };
    activeSpot = playback;
    pauseStation();
    if (live) onConnection('idle');
    spot.src = radioSpots[index];
    spot.currentTime = 0;
    spot.volume = programVolume;
    const options = { signal: playback.events.signal };
    const finish = () => finishSpot(playback);
    spot.addEventListener('ended', () => { if (spot.ended) finish(); }, options);
    spot.addEventListener('error', () => { if (spot.error) finish(); }, options);
    playback.timeout = window.setTimeout(finish, 12000);
    void spot.play().then(() => {
      if (activeSpot !== playback) return;
      window.clearTimeout(playback.timeout);
      playback.playing = true;
      schedule.startBreak();
      onAir(true);
    }, finish);
  }

  function resetListeningPosition() {
    listeningPosition = audio.currentTime;
  }
  for (const station of [spatialStation, plainStation]) {
    station.addEventListener('playing', () => { if (station === audio) resetListeningPosition(); });
    station.addEventListener('seeked', () => { if (station === audio) resetListeningPosition(); });
    station.addEventListener('timeupdate', () => {
      if (station !== audio) return;
      const position = station.currentTime;
      const seconds = position - listeningPosition;
      listeningPosition = position;
      if (listeningChannel === undefined || activeSpot || station.paused || station.seeking) return;
      const index = schedule.listen(listeningChannel, seconds);
      if (index !== undefined) startSpot(index);
    });
  }

  function spatialUpdate() {
    if (!mix) return;
    const view = ctx.canvas.dataset.camera;
    const exposure = view === 'outside' ? 1 : view === 'stairs' ? Number(ctx.canvas.dataset.exposure) || 0 : 0;
    distanceGain = mix.update(exposure);
    if (audio === plainStation && requested) {
      audio.volume = stationVolume * distanceGain * (__GAME__ ? ctx.gameVolume ?? 1 : 1);
    }
  }

  function ready() {
    if (!context) {
      context = new AudioContext();
      mix = makeRadioMix(context, ctx.model, ctx.camera);
      if (__GAME__) ghost = createReceiverGhost(context, mix.program);
      context.createMediaElementSource(spatialStation).connect(mix.program);
      context.createMediaElementSource(spot).connect(mix.program);
      spatialUpdate();
      staticGain = context.createGain();
      staticGain.gain.value = 0;
      const band = context.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1900;
      band.Q.value = .72;
      band.connect(staticGain).connect(mix.program);
      const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const samples = noise.getChannelData(0);
      const random = cabRandom(3873);
      for (let i = 0; i < samples.length; i++) {
        const t = i / context.sampleRate;
        const flutter = .87 + .08 * Math.sin(t * 23 * turn) + .05 * Math.sin(t * 67 * turn);
        samples[i] = (random() * 2 - 1) * flutter;
      }
      const staticLoop = context.createBufferSource();
      staticLoop.buffer = noise;
      staticLoop.loop = true;
      staticLoop.connect(band);
      staticLoop.start();
      tick = detentBuffer(context, false);
      clack = detentBuffer(context, true);
    }
    if (context.state === 'suspended') void context.resume().catch(() => {});
  }
  function adjust(tuning: number, signal: number, station: Station, stationId: number,
    liveMode: boolean, volume: number, audible: boolean, gesture: boolean,
    click: ReceiverControl | undefined, squelch: boolean, interference: number, signalLost = false) {
    if (audible && (volume > 0 || click) &&
      (gesture || context?.state === 'suspended' || navigator.userActivation?.isActive)) {
      try { ready(); } catch { /* The receiver controls still work when Web Audio is unavailable. */ }
    }
    if (context && staticGain && mix) {
      const now = context.currentTime;
      mix.master.gain.value = audible ? (__GAME__ ? ctx.gameVolume ?? 1 : 1) : 0;
      const mistunedHiss = Math.pow(1 - signal, .85) * .30;
      if (__GAME__) ghost?.(local, !protect && audible && signal > .64 ? volume : 0);
      const hiss = audible ? volume * (__GAME__ ? Math.min(.48, mistunedHiss + interference * .47) : mistunedHiss) : 0;
      if (signalLost && audible && volume > 0 && !activeSpot) {
        signalLossUntil = now + .64;
        staticGain.gain.cancelScheduledValues(now);
        staticGain.gain.setTargetAtTime(volume * .68, now, .015);
        staticGain.gain.setTargetAtTime(hiss, now + .09, .12);
        staticLevel = hiss;
      } else if (((!audible || volume <= 0 || gesture) && now < signalLossUntil) ||
        (now >= signalLossUntil && (hiss !== staticLevel || squelch))) {
        signalLossUntil = 0;
        staticLevel = hiss;
        staticGain.gain.cancelScheduledValues(now);
        if (squelch) staticGain.gain.setTargetAtTime(volume * .33, now, .010);
        staticGain.gain.setTargetAtTime(hiss, now + (squelch ? .043 : 0), .034);
      }
      const buffer = click === 'station' ? clack : tick;
      if (audible && click && buffer && now - lastClick >= .052) {
        lastClick = now;
        const detent = context.createBufferSource();
        detent.buffer = buffer;
        detent.connect(mix.click);
        detent.start();
      }
    }
    if (next !== station.source || live !== liveMode) {
      pauseStation();
      next = station.source;
      live = liveMode;
      plainLive = live && ![0, 1, 2].some(slot => defaultLivePreset(slot).source === next);
      if (live && !plainLive) spatialStation.crossOrigin = 'anonymous';
      else spatialStation.removeAttribute('crossorigin');
      failedLive = false;
      playBlocked = false;
      onConnection('idle');
    }
    const channel = audible && volume > 0 && signal > stationThreshold ? stationId : undefined;
    if (channel !== listeningChannel) {
      if (channel === undefined) schedule.leaveStation();
      else schedule.tuneStation(channel);
      resetListeningPosition();
      listeningChannel = channel;
    }
    frequency = tuning;
    programVolume = volume * (__GAME__ ? .82 * (1 - interference * .55) : .82);
    stationVolume = programVolume * signal;
    if (activeSpot) {
      if (activeSpot.channel === channel && activeSpot.frequency === tuning) {
        spot.volume = programVolume;
        return;
      }
      if (!activeSpot.playing && activeSpot.channel === channel) schedule.leaveStation();
      stopSpot();
    }
    const receiving = signal > (live ? stationThreshold : .015);
    if (!audible || volume <= 0 || !receiving) {
      pauseStation();
      failedLive = false;
      playBlocked = false;
      onConnection('idle');
      return;
    }
    if (gesture) playBlocked = false;
    if (requested) audio.volume = stationVolume * (audio === plainStation
      ? distanceGain * (__GAME__ ? ctx.gameVolume ?? 1 : 1) : 1);
    else playStation();
  }

  function retry() {
    if (live && (failedLive || playBlocked)) {
      failedLive = false;
      playBlocked = false;
      playStation();
    }
  }

  return {
    adjust,
    ...(__GAME__ ? {
      contextSignal(amount: number, protectedAudio: boolean) { local = amount; protect = protectedAudio; },
      liveReceiving() { return live && requested && !audio.paused; },
    } : {}),
    retry,
    update() {
      // The last frame of a quick turn may be the only render while parked.
      if (!mix || !ctx.sound || document.hidden || (!requested && !activeSpot && !staticLevel)) return;
      spatialUpdate();
    },
  };
}

function drawDial(context: CanvasRenderingContext2D, x: number, label: string, clock: boolean) {
  context.save();
  context.translate(x, 64);
  context.fillStyle = '#dec393';
  context.fillRect(-64, -64, 128, 128);
  const rim = context.createRadialGradient(-16, -18, 28, 0, 0, 65);
  rim.addColorStop(0, '#f1dab0');
  rim.addColorStop(.83, '#dec393');
  rim.addColorStop(1, '#a68353');
  context.fillStyle = rim;
  context.fillRect(-64, -64, 128, 128);
  context.strokeStyle = '#695136';
  context.beginPath();
  context.arc(0, 0, 58, 0, turn);
  context.stroke();
  context.fillStyle = '#2b3028';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = 'bold 10px monospace';
  const divisions = clock ? 48 : 24;
  for (let i = 0; i <= divisions; i++) {
    const angle = clock ? turn * i / divisions - Math.PI / 2 : Math.PI * (.76 + 1.48 * i / divisions);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const main = i % 6 === 0;
    context.lineWidth = main ? 2 : .8;
    context.strokeStyle = !clock && i >= 19 ? '#9e4229' : '#5c4f36';
    context.beginPath();
    context.moveTo(cos * (main ? 47 : 51), sin * (main ? 47 : 51));
    context.lineTo(cos * 55, sin * 55);
    context.stroke();
    if (main && (!clock || i < divisions)) {
      context.fillText(clock ? String((i / 2 + 12) % 24).padStart(2, '0') : String(40 + 100 * i / divisions),
        cos * 37, sin * 37);
    }
  }
  context.font = 'bold 10px monospace';
  context.fillText(label, 0, 22);
  context.restore();
}

type Point = { x: number; z: number };

function headingDegrees(yaw: number) {
  return THREE.MathUtils.euclideanModulo(Math.round(-THREE.MathUtils.radToDeg(yaw)), 360);
}

function headingDigits(degrees: number) {
  return String(degrees).padStart(3, '0');
}

function createGyro(ctx: Voyage) {
  const view = element('div', 'gyro-view');
  const face = element('canvas', 'gyro-card');
  face.width = face.height = 128;
  face.setAttribute('aria-hidden', 'true');
  const text = element('p', undefined);
  text.id = 'gyro-heading';
  const target = element('p');
  target.id = 'gyro-target';
  view.append(face, text, target);
  const panelInk = face.getContext('2d')!;

  const card = element('canvas');
  card.width = card.height = 128;
  const ink = card.getContext('2d')!;
  ink.translate(64, 64);
  const paint = ink.createRadialGradient(0, 0, 24, 0, 0, 64);
  paint.addColorStop(0, '#f3debc');
  paint.addColorStop(.78, '#e7cea1');
  paint.addColorStop(1, '#a98051');
  ink.fillStyle = paint;
  ink.beginPath();
  ink.arc(0, 0, 64, 0, turn);
  ink.fill();
  ink.font = 'bold 13px Georgia';
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  ink.fillStyle = '#33281d';
  ink.strokeStyle = '#58422b';
  for (let i = 0; i < 72; i++) {
    const angle = i * turn / 72 - Math.PI / 2;
    const cardinal = i % 18 === 0;
    const major = i % 6 === 0;
    const inner = cardinal ? 55 : major ? 51 : 55;
    const x = Math.cos(angle), y = Math.sin(angle);
    ink.lineWidth = cardinal ? 2 : major ? 1.4 : .75;
    ink.beginPath();
    ink.moveTo(x * inner, y * inner);
    ink.lineTo(x * 58, y * 58);
    ink.stroke();
    if (cardinal) {
      ink.save();
      // Keep the rotating letters clear of the fixed window and index.
      ink.translate(x * 45.5, y * 45.5);
      ink.rotate(i * turn / 72);
      ink.fillText('NESW'[i / 18], 0, 0);
      ink.restore();
    }
  }

  let lastHeading = -1;
  let lastBearing = -1;
  let lastName = '';
  function refreshPanel(atlas: HTMLCanvasElement) {
    panelInk.drawImage(atlas, 128, 0, 128, 128, 0, 0, 128, 128);
    text.textContent = `Heading ${headingDigits(lastHeading)}°`;
    target.textContent = lastBearing < 0 ? 'Waypoint off' : `${lastName} · ${headingDigits(lastBearing)}°`;
  }
  return {
    view, refreshPanel,
    update(atlas: CanvasRenderingContext2D, texture: THREE.Texture) {
      const { pose, fieldLog, canvas } = ctx;
      const heading = headingDegrees(pose.yaw);
      const point = targetFor(fieldLog);
      const bearing = point ? bearingTo(pose, point) : -1;
      const name = point?.name ?? '';
      if (heading === lastHeading && bearing === lastBearing && name === lastName) return;
      lastHeading = heading;
      lastBearing = bearing;
      lastName = name;
      const digits = headingDigits(heading);
      atlas.clearRect(128, 0, 128, 128);
      atlas.save();
      atlas.translate(192, 64);
      atlas.save();
      atlas.rotate(-THREE.MathUtils.degToRad(heading));
      atlas.drawImage(card, -64, -64);
      atlas.restore();
      atlas.fillStyle = '#9e4229';
      atlas.beginPath();
      atlas.moveTo(-5, -63);
      atlas.lineTo(5, -63);
      atlas.lineTo(0, -57);
      atlas.closePath();
      atlas.fill();
      if (bearing >= 0) {
        atlas.save();
        atlas.rotate(THREE.MathUtils.degToRad(bearing - heading));
        atlas.fillStyle = '#59ddcb';
        atlas.strokeStyle = '#27413e';
        atlas.lineWidth = 1.2;
        atlas.beginPath();
        atlas.moveTo(0, -56);
        atlas.lineTo(5.5, -54);
        atlas.lineTo(0, -52);
        atlas.lineTo(-5.5, -54);
        atlas.closePath();
        atlas.fill();
        atlas.stroke();
        atlas.restore();
      }
      atlas.fillStyle = '#3b2d1e';
      atlas.font = 'bold 9px monospace';
      atlas.textAlign = 'center';
      atlas.fillText('GYRO', 0, -16);
      atlas.fillRect(-34, -11, 68, 25);
      atlas.fillStyle = '#fff0cc';
      atlas.font = 'bold 24px monospace';
      atlas.textBaseline = 'middle';
      atlas.fillText(digits + '°', 0, 3);
      atlas.restore();
      texture.needsUpdate = true;
      canvas.dataset.gyroBearing = digits;
      canvas.dataset.gyroTarget = bearing < 0 ? 'off' : headingDigits(bearing);
      if (view.isConnected) refreshPanel(atlas.canvas);
    },
  };
}

function createChart(ctx: Voyage) {
  const sheet = element('canvas', 'cab-chart');
  sheet.width = 512;
  sheet.height = 256;
  sheet.setAttribute('role', 'img');
  sheet.setAttribute('aria-label', 'Survey map showing the route, heading and tracked waypoint');
  const ink = sheet.getContext('2d')!;
  const paper = document.createElement('canvas');
  paper.width = sheet.width;
  paper.height = sheet.height;
  const fibers = paper.getContext('2d')!;
  const random = cabRandom(11093);
  const gradient = fibers.createLinearGradient(0, 0, 500, 240);
  gradient.addColorStop(0, '#e6cc98');
  gradient.addColorStop(.53, '#ead5a7');
  gradient.addColorStop(1, '#c7a371');
  fibers.fillStyle = gradient;
  fibers.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 2800; i++) {
    fibers.fillStyle = i & 1 ? '#74513625' : '#fff5d348';
    fibers.fillRect(random() * 512, random() * 256, 1 + random() * 6, .5);
  }
  const points: Point[] = [{ x: 0, z: 0 }];
  let interval = 1.5;
  let dirty = true;
  const texture = new THREE.CanvasTexture(sheet);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  const metrics = element('p', 'chart-details');
  const chart = element('div', 'chart-paper');
  chart.append(sheet, metrics);
  const clipboard = __GAME__ && ctx.fieldLog ? createClipboard(ctx, chart, () => draw(ctx.pose)) : null;
  // Reuse the chart coordinates for both the trail and label clearance.
  const projected: { x: number; y: number }[] = [];
  let drawnContact = 0;
  let drawnWaypoint = 'contact';

  function draw(pose: Point & { yaw: number }) {
    const pins = __GAME__ ? ctx.fieldLog?.pins ?? [] : [];
    const visibleSites = __GAME__ ? availableSites(ctx.fieldLog) : [];
    const extent = __GAME__ ? [...points, ...pins, ...visibleSites.map(id => sites[id])] : points;
    const minX = Math.min(oasisX - 26, ...extent.map(p => p.x), pose.x) - 10;
    const maxX = Math.max(30, ...extent.map(p => p.x), pose.x) + 10;
    const minZ = Math.min(-85, ...extent.map(p => p.z), pose.z) - 12;
    const maxZ = Math.max(85, ...extent.map(p => p.z), pose.z) + 12;
    const scale = Math.min(440 / (maxX - minX), 144 / (maxZ - minZ));
    const projectX = (x: number) => 256 + ((maxX + minX) / 2 - x) * scale;
    const middleZ = (maxZ + minZ) / 2;
    // With 000° facing right, clockwise bearings run down the survey chart.
    const projectY = (z: number) => 137 + (__GAME__ ? middleZ - z : z - middleZ) * scale;
    ink.drawImage(paper, 0, 0);
    ink.strokeStyle = '#826342';
    ink.lineWidth = 1.2;
    ink.strokeRect(11, 11, 490, 234);
    ink.lineWidth = .55;
    ink.strokeRect(15, 15, 482, 226);
    ink.fillStyle = '#413a2a';
    ink.textAlign = 'left';
    ink.font = 'bold 18px Georgia';
    ink.fillText('THE SIROCCO CROSSING', 29, 39);
    ink.font = '8px monospace';
    ink.fillText('SALT BASIN / SURVEY CHART', 30, 53);
    ink.strokeStyle = '#916c4b5c';
    ink.lineWidth = .6;
    const gridStep = __GAME__ ? 50 * Math.max(1, Math.ceil((maxX - minX) / 1000)) : 50;
    for (let x = Math.floor(minX / gridStep) * gridStep; x <= maxX; x += gridStep) {
      const px = projectX(x);
      if (px < 25 || px > 487) continue;
      ink.beginPath();
      ink.moveTo(px, 63);
      ink.lineTo(px, 215);
      ink.stroke();
    }
    const acrossStep = __GAME__ ? 25 * Math.max(1, Math.ceil((maxZ - minZ) / 500)) : 25;
    for (let z = Math.floor(minZ / acrossStep) * acrossStep; z <= maxZ; z += acrossStep) {
      const py = projectY(z);
      if (py < 65 || py > 214 || (!__GAME__ && Math.abs(z) > 75)) continue;
      ink.beginPath();
      ink.moveTo(25, py);
      ink.lineTo(487, py);
      ink.stroke();
    }
    if (!__GAME__) {
      ink.strokeStyle = '#a87a4668';
      const duneLines = [[-12, 8], [-34, 10], [-61, 19], [-110, 18], [-149, 16], [-194, 24], [-248, 23], [-305, 22], [-353, 25]];
      for (const [crease, width] of duneLines) {
        for (let band = 1; band <= 4; band++) {
          ink.beginPath();
          for (let i = 0; i <= 64; i++) {
            const angle = i / 64 * turn;
            const px = crease + Math.cos(angle) * width * band / 4 + 2 * Math.sin(angle * 4);
            const pz = 8 * Math.sin(crease / 42) + Math.sin(angle) * (12 + band * 9) + 5 * Math.sin(angle * 2);
            if (i === 0) ink.moveTo(projectX(px), projectY(pz));
            else ink.lineTo(projectX(px), projectY(pz));
          }
          ink.stroke();
        }
      }
    }
    const destX = projectX(oasisX);
    const destY = projectY(oasisZ);
    ink.fillStyle = '#406a61';
    ink.beginPath();
    for (let i = 0; i < 48; i++) {
      const point = shorePoint(i * turn / 48);
      const x = projectX(oasisX + point.x);
      const y = projectY(oasisZ + point.z);
      if (i === 0) ink.moveTo(x, y);
      else ink.lineTo(x, y);
    }
    ink.closePath();
    ink.fill();
    const pathX = projectX(pose.x);
    const pathY = projectY(pose.z);
    ink.strokeStyle = '#4a674f8c';
    ink.setLineDash([3, 3]);
    ink.beginPath();
    ink.moveTo(pathX, pathY);
    const currentTarget = __GAME__ ? targetFor(ctx.fieldLog) : undefined;
    if (__GAME__ ? currentTarget : true) {
      ink.lineTo(currentTarget ? projectX(currentTarget.x) : destX, currentTarget ? projectY(currentTarget.z) : destY);
      ink.stroke();
    }
    ink.setLineDash([]);
    ink.strokeStyle = '#994730';
    ink.lineWidth = 2;
    ink.lineJoin = 'round';
    ink.beginPath();
    ink.moveTo(projectX(0), projectY(0));
    if (__GAME__) {
      projected.length = points.length + 2;
      for (let i = 0; i < projected.length; i++) {
        const p = i === 0 ? undefined : points[i - 1] ?? pose;
        const pixel = projected[i] ??= { x: 0, y: 0 };
        pixel.x = projectX(p?.x ?? 0);
        pixel.y = projectY(p?.z ?? 0);
        ink.lineTo(pixel.x, pixel.y);
      }
    } else {
      for (const p of points) ink.lineTo(projectX(p.x), projectY(p.z));
      ink.lineTo(pathX, pathY);
    }
    ink.stroke();
    ink.fillStyle = '#554631';
    ink.beginPath();
    ink.arc(projectX(0), projectY(0), 3, 0, turn);
    ink.fill();
    if (!__GAME__) {
      ink.fillStyle = '#3d4434';
      ink.font = 'bold 11px Georgia';
      ink.textAlign = 'right';
      ink.fillText('Sirocco Oasis', destX + 4, destY - 32 * scale);
      ink.textAlign = 'left';
      ink.fillStyle = '#5d4d34';
      ink.font = '9px monospace';
      ink.fillText('DEPARTURE', projectX(0) - 6, projectY(0) + 17);
    }
    if (__GAME__ && pins.length) {
      const selected = trackedPin(ctx.fieldLog);
      ink.save();
      ink.font = 'bold 9px monospace';
      ink.textAlign = 'center';
      ink.textBaseline = 'middle';
      ink.lineWidth = 1.3;
      for (const pin of pins) {
        const x = projectX(pin.x);
        const y = projectY(pin.z);
        ink.strokeStyle = '#305a50';
        ink.beginPath();
        ink.moveTo(x, y);
        ink.lineTo(x, y - 6);
        ink.stroke();
        ink.beginPath();
        ink.arc(x, y - 12, 7, 0, turn);
        ink.fillStyle = pin === selected ? '#305a50' : '#eddbb2';
        ink.fill();
        ink.stroke();
        ink.fillStyle = pin === selected ? '#f7e7bf' : '#234439';
        ink.fillText(String(pin.id), x, y - 12);
      }
      ink.restore();
    }
    if (__GAME__ && ctx.fieldLog) {
      const { seen, recovered, waypoint = 'contact' } = ctx.fieldLog;
      const labels: ChartLabel[] = [
        { x: projectX(0), y: projectY(0), text: 'DEPARTURE', color: '#5d4d34', radiusX: 3, radiusY: 3 },
        { x: destX, y: destY, text: 'Sirocco Oasis', color: '#3d4434', font: 'bold 11px Georgia',
          radiusX: 30 * scale, radiusY: 30 * scale, selected: waypoint === 'oasis' },
      ];
      if (contactKnown(ctx.fieldLog)) {
        const marker = markWreck(ink, projectX, projectY, seen, recovered);
        const radius = seen ? 7 : 11;
        labels.push({ ...marker, text: contactName(seen), color: '#82432c', font: 'bold 10px Georgia',
          radiusX: radius, radiusY: radius, selected: waypoint === 'contact' });
      }
      for (const id of visibleSites) {
        if (id === 'oasis') continue;
        const site = sites[id];
        const x = projectX(site.x);
        const y = projectY(site.z);
        const color = site.kind === 'flower' ? '#962e29' : '#3e3b30';
        const selected = waypoint === id;
        const radius = selected ? 4 : 3;
        ink.fillStyle = color;
        ink.beginPath();
        ink.arc(x, y, radius, 0, Math.PI * 2);
        ink.fill();
        labels.push({ x, y, text: site.name.toUpperCase(), color, radiusX: radius, radiusY: radius, selected });
      }
      const project = (point: Point) => ({ x: projectX(point.x), y: projectY(point.z) });
      const pilot = { x: pathX, y: pathY };
      ink.font = '9px monospace';
      drawChartLabels(ink, labels, pilot, pins.map(project),
        projected, currentTarget && project(currentTarget));
      drawnContact = chartRevision();
      drawnWaypoint = waypoint;
      if (chart.isConnected) clipboard?.refresh();
    }
    // Draw the pilot last so a site or a handwritten pin cannot cover the heading.
    ink.save();
    ink.translate(pathX, pathY);
    ink.rotate(__GAME__ ? -pose.yaw : pose.yaw);
    ink.fillStyle = __GAME__ ? '#142e3d' : '#883e2f';
    ink.strokeStyle = '#eee1bf';
    ink.lineWidth = __GAME__ ? 2 : 1;
    if (__GAME__) ink.scale(1.35, 1.35);
    ink.beginPath();
    ink.moveTo(8, 0);
    ink.lineTo(-5, -4);
    ink.lineTo(-3, 0);
    ink.lineTo(-5, 4);
    ink.closePath();
    ink.fill();
    ink.stroke();
    ink.restore();
    const scaleBar = 50 / 1.5 * scale;
    ink.strokeStyle = '#54482f';
    ink.lineWidth = 1;
    ink.beginPath();
    ink.moveTo(30, 225);
    ink.lineTo(30 + scaleBar, 225);
    ink.moveTo(30, 222);
    ink.lineTo(30, 228);
    ink.moveTo(30 + scaleBar, 222);
    ink.lineTo(30 + scaleBar, 228);
    ink.stroke();
    ink.fillStyle = '#54482f';
    ink.fillText('50 m', 34 + scaleBar, 228);
    ink.textAlign = 'right';
    ink.fillText('000° →', 480, 229);
    const heading = headingDigits(headingDegrees(pose.yaw));
    if (__GAME__) {
      const state = ctx.fieldLog;
      const approximate = !state?.seen && (state?.waypoint ?? 'contact') === 'contact';
      const target = currentTarget
        ? currentTarget.name + ' · ' + waypointReading(pose, currentTarget, approximate, !!trackedPin(state))
        : 'Tracking off';
      metrics.textContent = `Heading ${heading}° · ${target}`;
    } else {
      const distance = Math.round(1.5 * Math.max(0, approachGap(pose.x, pose.z)));
      metrics.textContent = `Bearing ${heading}°   ·   Sirocco ${distance} m`;
    }
    texture.needsUpdate = true;
    dirty = false;
  }

  let lastDraw = -Infinity;
  let lastBearing = 0;
  let drawnPose: Point = points[0];
  function chartRevision() {
    const log = ctx.fieldLog;
    if (!log) return 0;
    // Reserve one digit group per count so adding a paper always redraws the chart.
    return Number(log.seen) + 2 * Number(log.recovered) + 4 * Number(!!log.chapter?.pumpLead)
      + 8 * (log.chapter?.visited.length ?? 0) + 128 * (log.chapter?.papers.length ?? 0)
      + 2048 * Number(contactKnown(log));
  }
  return {
    chart, sheet, texture, draw,
    ...(__GAME__ ? {
      openClipboard: clipboard?.open,
      markWaypoint: clipboard?.markWaypoint,
      captureRoute: () => points.map(point => ({ ...point })),
      restoreRoute(route: Point[], pose: Point & { yaw: number }) {
        points.splice(0, points.length, ...route.map(point => ({ ...point })));
        if (!points.length) points.push({ x: pose.x, z: pose.z });
        interval = 1.5;
        lastDraw = -Infinity;
        lastBearing = pose.yaw;
        drawnPose = { x: pose.x, z: pose.z };
        draw(pose);
      },
    } : {}),
    sample(pose: Point & { yaw: number }, now: number, recordOnly?: boolean) {
      const previous = points[points.length - 1];
      if (Math.hypot(previous.x - pose.x, previous.z - pose.z) >= interval) {
        points.push({ x: pose.x, z: pose.z });
        dirty = true;
        if (points.length > 1200) {
          points.splice(0, points.length, ...points.filter((_, i) => i % 2 === 0));
          interval *= 2;
        }
      }
      if (__GAME__ && recordOnly) return;
      const chartChanged = __GAME__ && (drawnContact !== chartRevision() || drawnWaypoint !== (ctx.fieldLog?.waypoint ?? 'contact'));
      const needsUpdate = dirty || chartChanged || Math.abs(pose.yaw - lastBearing) > .07
        || chart.isConnected && (Math.hypot(pose.x - drawnPose.x, pose.z - drawnPose.z) > .05
          || (__GAME__ && headingDegrees(pose.yaw) !== headingDegrees(lastBearing)));
      if (needsUpdate && now - lastDraw > .22) {
        lastDraw = now;
        lastBearing = pose.yaw;
        drawnPose = { x: pose.x, z: pose.z };
        draw(pose);
      }
    },
  };
}

type JourneyInstruments = Pick<Journey, 'radio' | 'route'>;
type Cab = Module & {
  captureInstruments(): JourneyInstruments;
  restoreInstruments(save: JourneyInstruments): void;
  recordRoute(): void;
  refreshReceiver(): void;
  openClipboard?(): void;
  markWaypoint?(point: PointToMark): boolean;
};

export function makeCab(ctx: Voyage) {
  const { model, canvas } = ctx;
  const group = new THREE.Group();
  group.name = 'Live cockpit instruments';
  model.add(group);
  const brass = new THREE.MeshStandardMaterial({ color: '#927753', roughness: .64, metalness: .32 });
  const black = new THREE.MeshStandardMaterial({ color: '#30291f', roughness: .79 });
  const needleMaterial = new THREE.MeshStandardMaterial({
    color: '#a03b25', emissive: '#9f341a', roughness: .57,
  });
  const clockHand = new THREE.MeshStandardMaterial({ color: '#382f28', emissive: '#503417', roughness: .61 });
  const tuningLight = new THREE.MeshBasicMaterial({ color: '#76341f' });
  const faceShape = new THREE.CircleGeometry(1, 28).rotateY(Math.PI / 2);

  function mesh(shape: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) {
    const part = new THREE.Mesh(shape, material);
    part.position.set(x, y, z);
    group.add(part);
    return part;
  }
  function rod(x: number, y: number, z: number, radius: number, depth: number, material: THREE.Material) {
    return mesh(new THREE.CylinderGeometry(radius, radius, depth, 16).rotateZ(Math.PI / 2), material, x, y, z);
  }
  function hand(x: number, y: number, z: number, length: number, width: number, material: THREE.Material) {
    const shape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([
      0, -width, -length * .16, 0, width, -length * .16, 0, 0, length,
    ], 3));
    shape.computeVertexNormals();
    return mesh(shape, material, x, y, z);
  }

  const dials = document.createElement('canvas');
  dials.width = 256;
  dials.height = 128;
  const dialInk = dials.getContext('2d')!;
  drawDial(dialInk, 64, '24 H', true);
  const gyro = __GAME__ ? createGyro(ctx) : null;
  if (!__GAME__) drawDial(dialInk, 192, 'OIL °C', false);
  const dialMap = new THREE.CanvasTexture(dials);
  dialMap.colorSpace = THREE.SRGBColorSpace;
  dialMap.generateMipmaps = false;
  dialMap.minFilter = THREE.LinearFilter;
  const dialMaterial = new THREE.MeshStandardMaterial({
    map: dialMap, emissiveMap: dialMap, emissive: '#dfb77b', roughness: .78,
  });
  const labels = (model.getObjectByName('Salvaged instrument and survey plate atlas') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | undefined)?.material;
  if (labels?.map) {
    labels.emissiveMap = labels.map;
    labels.emissive.set('#9c6b39');
  }
  function dial(x: number, y: number, z: number, radius: number, section: number, spindle = true) {
    rod(x - .025, y, z, radius * 1.07, .034, black);
    rod(x - .008, y, z, radius, .016, brass);
    const face = faceShape.clone();
    const uv = face.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + section) / 2);
    const faceMesh = mesh(face.scale(1, radius * .89, radius * .89), dialMaterial, x + .001, y, z);
    if (spindle) rod(x + .008, y, z, radius * .075, .015, brass);
    return faceMesh;
  }
  const { y: cy, z: cz, radius: cr } = clockMount;
  const clockFace = dial(-3.411, cy, cz, cr, 0);
  clockFace.name = 'Clock face';
  const clockPointer = hand(-3.403, cy, cz, cr * .68, .0033, clockHand);
  clockPointer.name = 'Clock hand';
  const crown = rod(-3.397, cy + cr + .006, cz, .017, .026, brass);
  crown.name = 'Clock crown';
  const crownIndex = mesh(new THREE.BoxGeometry(.003, .012, .003), black, .014, .007, 0);
  crown.add(crownIndex);
  const tempPosition = [-3.408, 3.568, .547] as const;
  const tempRadius = .064;
  const secondDial = dial(...tempPosition, tempRadius, 1, !__GAME__);
  if (__GAME__) secondDial.name = 'Gyrocompass face';

  const values = { rpm: 0, pressure: 0, air: .56, heat: 36, fuel: 1 };
  const needles = {
    rpm: hand(-3.391, 3.48, -.024, .111, .006, needleMaterial),
    pressure: hand(-3.391, oilGauge.y, oilGauge.z, oilGauge.r * .72, .0038, needleMaterial),
    fuel: hand(-3.391, 3.548, -.256, .050, .0032, needleMaterial),
    air: hand(-3.391, 3.347, -.254, .041, .0028, needleMaterial),
    heat: !__GAME__ ? hand(-3.396, tempPosition[1], tempPosition[2], .045, .0029, needleMaterial) : null,
  };

  const tuningNeedle = mesh(new THREE.BoxGeometry(.003, .041, .005), tuningLight, 0, 0, 0);
  tuningNeedle.name = 'Radio tuning needle';
  tuningNeedle.setRotationFromMatrix(radioMount);
  const [gainKnob, stationKnob, tuningKnob] = radioKnobs.map(({name}) => model.getObjectByName(name)!);
  const map = createChart(ctx);
  map.draw(ctx.pose);
  const paper = mesh(new THREE.PlaneGeometry(.505, .317).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), new THREE.MeshStandardMaterial({
    map: map.texture, roughness: .89, side: THREE.DoubleSide,
  }), -3.291, 3.233, -.495);
  paper.name = 'Paper survey chart';
  const board = __GAME__ ? new THREE.Group() : null;
  if (board) {
    board.name = 'Survey clipboard hardware';
    group.add(board);
    const backing = mesh(new THREE.BoxGeometry(.33, .009, .518), black, -3.291, 3.227, -.495);
    const clamp = mesh(new THREE.BoxGeometry(.048, .006, .16), brass, -3.425, 3.239, -.495);
    board.add(backing, clamp);
    for (const z of [-.55, -.44]) {
      const rivet = mesh(new THREE.CylinderGeometry(.008, .008, .004, 8), black, -3.431, 3.244, z);
      board.add(rivet);
    }
  }

  const console = element('div', 'cab-receiver');
  const receiverPlate = element('p', 'cab-receiver-plate', 'FIELD RELAY 07');
  const display = element('div', 'cab-receiver-display');
  const channelDisplay = element('span', 'cab-receiver-channel');
  const stationName = element('span', 'cab-receiver-station');
  stationName.setAttribute('role', 'status');
  const led = element('i', 'cab-receiver-led');
  led.setAttribute('aria-hidden', 'true');
  display.append(channelDisplay, stationName, led);
  const controls = element('div', 'cab-receiver-controls');
  const tuner = control('Tuning', 1, 3, .01, 1);
  const volume = control('Volume', 0, 100, 1, __GAME__ ? 50 : 0);
  const frequencies = element('div', 'cab-frequencies');
  for (const [i, station] of stations.entries()) {
    const preset = element('button', undefined, `CH 0${i + 1}`);
    preset.type = 'button';
    preset.title = station.name;
    preset.addEventListener('click', () => {
      tuner.range.value = String(i + 1);
      syncRadio(true, 'station');
      ctx.render();
    });
    frequencies.append(preset);
  }
  controls.append(tuner.label, volume.label);
  const soundControls = element('div', 'cab-receiver-sound');
  const soundState = element('span');
  const audioToggle = element('button');
  audioToggle.type = 'button';
  audioToggle.addEventListener('click', () => {
    document.querySelector<HTMLButtonElement>('#sound')?.click();
  });
  soundControls.append(soundState, audioToggle);
  const top = element('div', 'cab-receiver-top');
  const bands = element('div', 'cab-receiver-bands');
  bands.setAttribute('role', 'group');
  bands.setAttribute('aria-label', 'Radio source');
  const localButton = element('button', undefined, 'Local');
  const liveButton = element('button', undefined, 'Live');
  localButton.type = liveButton.type = 'button';
  bands.append(localButton, liveButton);
  top.append(receiverPlate, bands);

  const liveTools = element('div', 'cab-live-tools');
  const connection = element('div', 'cab-live-connection');
  const connectionText = element('span', 'cab-live-status');
  connectionText.setAttribute('role', 'status');
  const retryButton = element('button', undefined, 'Retry');
  retryButton.type = 'button';
  connection.append(connectionText, retryButton);
  const editor = element('details', 'cab-live-editor');
  const summary = element('summary', undefined, 'Edit live preset');
  const editorForm = element('form', 'cab-live-fields');
  const nameEdit = element('input');
  nameEdit.maxLength = 36;
  const urlEdit = element('input');
  urlEdit.type = 'url';
  urlEdit.placeholder = 'https://';
  urlEdit.maxLength = 2048;
  urlEdit.required = true;
  const nameField = element('label', undefined, 'Station name');
  const urlField = element('label', undefined, 'Stream URL');
  nameField.append(nameEdit);
  urlField.append(urlEdit);
  const editActions = element('div', 'cab-live-actions');
  const saveButton = element('button', undefined, 'Save preset');
  saveButton.type = 'submit';
  const restoreButton = element('button', undefined, 'Restore default');
  restoreButton.type = 'button';
  editActions.append(saveButton, restoreButton);
  const editStatus = element('span', 'cab-live-status');
  editStatus.setAttribute('role', 'status');
  editorForm.append(nameField, urlField, editActions, editStatus);
  editor.append(summary, editorForm);
  liveTools.append(connection, editor);
  console.append(top, display, frequencies, controls, soundControls, liveTools);

  const livePresets = loadLivePresets();
  const liveIds = [4, 5, 6];
  let nextStationId = 7;
  let liveMode = false;
  let fallbackSlot: number | undefined;
  let editingSlot = -1;
  let radioLabel = '';
  let spotOnAir = false;
  let connectionState: Connection = 'idle';

  function renderStationName() {
    const label = spotOnAir ? 'RaidGuild · On air' : radioLabel;
    if (stationName.textContent !== label) stationName.textContent = label;
    const fallback = __GAME__ && liveMode && fallbackSlot !== undefined;
    const status = spotOnAir ? '' : fallback
      ? (navigator.onLine ? 'Station unavailable · Local backup' : 'Offline · Local backup')
      : {
        idle: '', connecting: 'Connecting', playing: 'Live signal', blocked: 'Tap Retry to play',
        unavailable: 'Station unavailable',
      }[connectionState];
    if (connectionText.textContent !== status) connectionText.textContent = status;
    connection.hidden = !status;
    retryButton.hidden = spotOnAir || (fallback
      ? !navigator.onLine
      : connectionState !== 'unavailable' && connectionState !== 'blocked');
  }

  const receiver = radioAudio(ctx, playing => {
    spotOnAir = playing;
    renderStationName();
  }, state => {
    if (__GAME__ && state === 'unavailable' && liveMode && fallbackSlot === undefined) {
      syncRadio(false, undefined, false, true);
      return;
    }
    connectionState = state;
    renderStationName();
  });

  function updateEditor(slot: number) {
    editingSlot = slot;
    nameEdit.value = livePresets[slot].name;
    urlEdit.value = livePresets[slot].source;
    urlEdit.setCustomValidity('');
    editStatus.textContent = '';
  }

  function updatePreset(preset: Station) {
    if (livePresets[editingSlot].source !== preset.source) liveIds[editingSlot] = nextStationId++;
    livePresets[editingSlot] = preset;
    updateEditor(editingSlot);
    editStatus.textContent = saveLivePresets(livePresets) ? 'Preset saved' : 'Preset saved for this session';
    fallbackSlot = undefined;
    syncRadio(true);
    ctx.render();
  }

  editorForm.addEventListener('submit', event => {
    event.preventDefault();
    const preset = parseLivePreset(nameEdit.value, urlEdit.value);
    if (preset) updatePreset(preset);
    else {
      urlEdit.setCustomValidity('Enter a direct HTTPS stream URL without credentials.');
      urlEdit.reportValidity();
    }
  });
  urlEdit.addEventListener('input', () => urlEdit.setCustomValidity(''));
  restoreButton.addEventListener('click', () => updatePreset(defaultLivePreset(editingSlot)));
  retryButton.addEventListener('click', retryLive);
  localButton.addEventListener('click', () => setLiveMode(false));
  liveButton.addEventListener('click', () => setLiveMode(true));

  function setLiveMode(enabled: boolean, restoring = false) {
    if (restoring) fallbackSlot = undefined;
    if (liveMode === enabled) {
      if (enabled && !restoring) retryLive();
      return;
    }
    liveMode = enabled;
    fallbackSlot = undefined;
    liveTools.hidden = !enabled;
    editor.open = false;
    localButton.setAttribute('aria-pressed', String(!enabled));
    liveButton.setAttribute('aria-pressed', String(enabled));
    if (__GAME__ && restoring) return;
    syncRadio(true);
    ctx.render();
  }
  liveTools.hidden = true;
  localButton.setAttribute('aria-pressed', 'true');
  liveButton.setAttribute('aria-pressed', 'false');
  let radioState = '';
  let previousLevel = 0;
  let previousFrequency = 1;

  function retryLive() {
    if (__GAME__ && fallbackSlot !== undefined && navigator.onLine) {
      fallbackSlot = undefined;
      syncRadio(true);
      ctx.render();
    } else receiver.retry();
  }

  function syncRadio(gesture = false, control?: ReceiverControl, dragging = false, streamFailed = false) {
    const frequency = tuner.range.valueAsNumber;
    const station = Math.round(frequency);
    const signal = clamp(1 - Math.abs(frequency - station) / .30, 0, 1);
    const level = volume.range.valueAsNumber;
    const slot = station - 1;
    const hasStation = signal > stationThreshold;
    const losesSignal = __GAME__ && liveMode && hasStation && fallbackSlot === undefined &&
      (streamFailed || (!navigator.onLine && receiver.liveReceiving!()));
    if (__GAME__ && liveMode) {
      if (streamFailed || !navigator.onLine) fallbackSlot = slot;
      else if (fallbackSlot !== undefined && (fallbackSlot !== slot || control === 'station')) fallbackSlot = undefined;
    }
    const receivingLive = liveMode && fallbackSlot === undefined;
    const bank = receivingLive ? livePresets : stations;
    const selected = bank[slot];
    const stationId = liveMode ? liveIds[station - 1] : station;
    let interference = 0;
    let local = 0;
    let protect = false;
    if (__GAME__) {
      protect = protectedSignal(ctx);
      if (ctx.sound && level > 0 && !document.hidden) {
        local = localInterference(ctx.pose, ctx.time, protect);
        interference = Math.max(local, radioStormInterference(ctx.storm, ctx.time));
      }
    }
    const mixLevel = __GAME__ ? (ctx.sceneRadioLevel ?? 1) * (ctx.radioDuck ?? 1) : 1;
    const state = `${frequency}|${level}|${ctx.sound}|${document.hidden}|${stationId}|${receivingLive}` + (__GAME__ ? '|' + interference + '|' + mixLevel + '|' + local + '|' + protect : '');
    if (radioState === state && !gesture) return;
    radioState = state;
    const followingPlayer = !['threeQuarter', 'bow', 'leg', 'profile', 'trail'].includes(canvas.dataset.camera ?? '');
    const audible = ctx.sound && !document.hidden && followingPlayer;
    let click: ReceiverControl | undefined;
    if (control === 'volume' && (dragging
      ? Math.round(previousLevel / 5) !== Math.round(level / 5) : previousLevel !== level)) click = control;
    if (control === 'tuning' && (dragging
      ? Math.round(previousFrequency * 14) !== Math.round(frequency * 14) : previousFrequency !== frequency)) click = control;
    if (control === 'station' && previousFrequency !== frequency) click = control;
    const previousStation = Math.round(previousFrequency);
    const squelch = audible && level > 0 && click !== undefined && station !== previousStation &&
      Math.abs(previousFrequency - previousStation) < .12 && Math.abs(frequency - station) < .12;
    previousLevel = level;
    previousFrequency = frequency;
    if (__GAME__) canvas.dataset.radioInterference = String(audible ? interference : 0);
    canvas.dataset.radio = level && ctx.sound ? (hasStation ? `ch${station}` : 'static') : 'off';
    tuner.output.value = frequency.toFixed(2);
    volume.output.value = level ? `${level}%` : 'Off';
    channelDisplay.textContent = hasStation ? `CH 0${station}` : 'CH --';
    radioLabel = hasStation ? selected.name : 'Searching / static';
    console.dataset.power = String(level > 0 && ctx.sound);
    soundState.textContent = ctx.sound ? 'Walker audio enabled' : 'Walker audio muted';
    audioToggle.textContent = ctx.sound ? 'Mute audio' : 'Enable audio';
    led.style.setProperty('--signal', String(.15 + signal * .85));
    tuner.range.setAttribute('aria-valuetext', hasStation ? selected.name : 'Between stations');
    if (liveMode && editingSlot !== station - 1) updateEditor(station - 1);
    for (const [i, button] of Array.from(frequencies.children).entries()) {
      button.setAttribute('aria-pressed', String(i === station - 1 && signal >= presetThreshold));
      (button as HTMLButtonElement).title = bank[i].name;
    }
    const dialSweep = Math.PI * 1.5;
    gainKnob.rotation.x = (.5 - level / 100) * dialSweep;
    stationKnob.rotation.x = (2 - station) * dialSweep / 2;
    tuningKnob.rotation.x = (2 - frequency) * dialSweep / 2;
    tuningNeedle.position.set(.013, .073, .03 - (frequency - 1) * .09).applyMatrix4(radioMount);
    tuningLight.color.set(level && ctx.sound ? '#fa9f4d' : '#793e26');
    if (__GAME__) receiver.contextSignal!(local, protect);
    receiver.adjust(frequency, signal, selected, stationId,
      receivingLive, level / 100 * mixLevel, audible, gesture, click, squelch, interference, losesSignal);
    renderStationName();
  }
  for (const slider of [tuner.range, volume.range]) slider.addEventListener('input', () => {
    syncRadio(true, slider === volume.range ? 'volume' : 'tuning');
    ctx.render();
  });
  document.addEventListener('visibilitychange', () => { radioState = ''; syncRadio(); });
  if (__GAME__) {
    window.addEventListener('offline', () => { radioState = ''; syncRadio(); });
    window.addEventListener('online', renderStationName);
  }

  const actions: Action[] = [
    { label: 'Clock', run: () => ctx.clock() },
    { label: 'Headlights', run: () => { ctx.headlights = ctx.headlights > 0 ? 0 : 1; ctx.render(); } },
    { label: 'Radio', run: () => { syncRadio(true); ctx.panel('Radio', console); } },
    { label: __GAME__ ? 'Survey clipboard' : 'Survey map', run: () => {
      if (__GAME__ && map.openClipboard) map.openClipboard();
      else {
        map.draw(ctx.pose);
        ctx.panel('Survey map', map.chart);
        ctx.render();
      }
    } },
  ];
  const gyroAction: Action | undefined = gyro ? {
    label: 'Gyrocompass',
    run: () => {
      gyro.update(dialInk, dialMap);
      gyro.refreshPanel(dials);
      ctx.panel('Gyrocompass', gyro.view);
      ctx.render();
    },
  } : undefined;
  if (gyroAction) actions.push(gyroAction);

  const clockDrag: Action = __GAME__ && !devControls() ? actions[0] : {
    ...actions[0],
    startDrag() {
      const initial = ctx.hour;
      return (pixels) => {
        setClockHour(ctx, initial + pixels / 10);
        ctx.render();
      };
    },
  };
  function radioDrag(label: string, input: HTMLInputElement, control: ReceiverControl): Action {
    return {
      label,
      run: actions[2].run,
      startDrag() {
        const min = Number(input.min), max = Number(input.max);
        const quantize = control === 'station';
        const initial = quantize ? Math.round(input.valueAsNumber) : input.valueAsNumber;
        return (pixels) => {
          const value = clamp(initial + pixels / 140 * (max - min), min, max);
          input.value = String(quantize ? Math.round(value) : value);
          syncRadio(true, control, true);
          ctx.render();
        };
      },
    };
  }
  const radioDrags = [
    radioDrag('Radio volume knob', volume.range, 'volume'),
    radioDrag('Radio station selector', tuner.range, 'station'),
    radioDrag('Radio tuning knob', tuner.range, 'tuning'),
  ];

  const radioBox = new THREE.Box3(new THREE.Vector3(-.139, -.15, -.271), new THREE.Vector3(.04, .15, .202));
  const mapBox = new THREE.Box3(new THREE.Vector3(-3.461, 3.224, -.744), new THREE.Vector3(-3.121, 3.248, -.247));
  const clockPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 3.386);
  const gyroPlane = __GAME__ ? new THREE.Plane(new THREE.Vector3(1, 0, 0), -secondDial.position.x) : null;
  const knobPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), -radioKnobX);
  const radioInverse = radioMount.clone().invert();
  const radioRay = new THREE.Ray();
  const inverse = new THREE.Matrix4();
  const ray = new THREE.Ray();
  const point = new THREE.Vector3();
  let lastReadout = -Infinity;
  let lastView: string | undefined;
  function update() {
    const moving = ctx.drive !== 'parked';
    const dt = Math.max(0, ctx.dt);
    const uphill = Math.max(0, ctx.grade);
    const rpm = moving ? 570 + ctx.throttle * 2330 + uphill * 570 : 0;
    const pulse = moving && !ctx.reduced ? Math.sin(ctx.phase * 6 * Math.PI) : 0;
    values.rpm = THREE.MathUtils.damp(values.rpm, rpm + pulse * 28, 4.5, dt);
    values.pressure = THREE.MathUtils.damp(values.pressure, moving ? 31 + ctx.throttle * 34 + pulse * 1.9 : 0, 2.8, dt);
    values.air = THREE.MathUtils.damp(values.air, moving ? .70 + .10 * pulse : .49, 2.2, dt);
    values.heat = THREE.MathUtils.damp(values.heat, moving ? 68 + 49 * ctx.throttle + 15 * uphill : 36, moving ? .031 : .018, dt);
    if (moving) values.fuel = Math.max(.01, values.fuel - (.000014 + ctx.throttle * .000073) * dt);
    function setNeedle(needle: THREE.Mesh, value: number) {
      needle.rotation.x = Math.PI * (.24 - 1.48 * clamp(value, 0, 1));
    }
    setNeedle(needles.rpm, values.rpm / 3500);
    setNeedle(needles.pressure, values.pressure / 80);
    setNeedle(needles.fuel, values.fuel);
    setNeedle(needles.air, values.air);
    if (needles.heat) setNeedle(needles.heat, (values.heat - 40) / 100);
    if (__GAME__) gyro!.update(dialInk, dialMap);
    clockPointer.rotation.x = Math.PI / 2 - turn * ctx.hour / 24;
    crown.rotation.x = Math.PI - turn * ctx.hour / 24;
    const night = clamp(1 - Math.sin((ctx.hour - 6) / 24 * turn) * 2.4, 0, 1);
    dialMaterial.emissiveIntensity = .055 + night * .42;
    needleMaterial.emissiveIntensity = .07 + night * .22;
    clockHand.emissiveIntensity = night * .23;
    if (labels) labels.emissiveIntensity = .02 + night * .26;
    map.sample(ctx.pose, ctx.time);
    paper.visible = !map.chart.isConnected;
    if (__GAME__ && board) board.visible = paper.visible;
    if (ctx.time - lastReadout > .14 || lastView !== canvas.dataset.camera) {
      lastReadout = ctx.time;
      canvas.dataset.rpm = String(Math.round(values.rpm));
      canvas.dataset.oilPressure = values.pressure.toFixed(1);
      canvas.dataset.oilTemperature = values.heat.toFixed(1);
      canvas.dataset.fuel = values.fuel.toFixed(3);

    }
    if (lastView !== canvas.dataset.camera) radioState = '';
    lastView = canvas.dataset.camera;
    syncRadio();
    receiver.update();
  }

  return {
    update,
    ...(__GAME__ ? {
      captureInstruments(): JourneyInstruments {
        return {
          radio: { live: liveMode, tune: tuner.range.valueAsNumber, volume: volume.range.valueAsNumber },
          route: map.captureRoute!(),
        };
      },
      recordRoute() {
        map.sample(ctx.pose, ctx.time, true);
      },
      restoreInstruments(save: JourneyInstruments) {
        tuner.range.value = String(save.radio.tune);
        volume.range.value = String(save.radio.volume);
        setLiveMode(save.radio.live, true);
        radioState = '';
        syncRadio();
        map.restoreRoute!(save.route, ctx.pose);
      },
      refreshReceiver() {
        radioState = '';
        syncRadio();
      },
      openClipboard: map.openClipboard,
      markWaypoint: map.markWaypoint,
    } : {}),
    actions: () => actions,
    hit(pointerRay) {
      inverse.copy(model.matrixWorld).invert();
      ray.copy(pointerRay.ray).applyMatrix4(inverse);
      let nearest = Infinity;
      let hit: Action | undefined;
      function consider(action: Action) {
        const distance = point.distanceToSquared(ray.origin);
        if (distance >= nearest) return;
        nearest = distance;
        hit = action;
      }
      if (ray.intersectPlane(clockPlane, point) && (
        Math.hypot(point.y - cy, point.z - cz) <= cr + .007 ||
        Math.hypot(point.y - crown.position.y, point.z - cz) <= .023
      )) consider(clockDrag);
      if (__GAME__ && gyroAction && gyroPlane && ray.intersectPlane(gyroPlane, point) &&
        Math.hypot(point.y - tempPosition[1], point.z - tempPosition[2]) <= tempRadius + .007) {
        consider(gyroAction);
      }
      if (canvas.dataset.camera === 'cockpit') {
        if (ray.intersectBox(mapBox, point)) consider(actions[3]);
      }
      radioRay.copy(ray).applyMatrix4(radioInverse);
      if (radioRay.intersectBox(radioBox, point)) {
        let radioAction = actions[2];
        if (radioRay.intersectPlane(knobPlane, point)) {
          let centerDistance = Infinity;
          for (const [i, {z, radius}] of radioKnobs.entries()) {
            const distance = Math.hypot(point.y - radioKnobY, point.z - z);
            if (distance > radius + .009 || distance >= centerDistance) continue;
            centerDistance = distance;
            radioAction = radioDrags[i];
          }
        }
        radioRay.intersectBox(radioBox, point);
        point.applyMatrix4(radioMount);
        consider(radioAction);
      }
      return hit;
    },
  } as Cab;
}

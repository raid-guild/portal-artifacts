import { type Mesh, type MeshStandardMaterial, Box3, Matrix4, MathUtils, Quaternion, Ray, Vector3, type Object3D, type PerspectiveCamera, type Raycaster } from 'three';
import { seatLift } from './cockpit';
import { entry, standingHeight, walk } from './deck-nav';
import { caseStations, createDeckLife } from './deck-life';
import { hatchBounds, hatchPushbutton, hatchStabilizer, type addHatch } from './hatch';
import { portholes } from './portholes';
import { advanceOnPath, aimForStairs, canBoard, dustAt, outsideObstacles, stairLanding, stairPath, stairTop, walkOutside, type ShoreFrame } from './outside';
import type { Action, Voyage } from './voyage';
import { controlKey, heldControls, keyLabel, textEntry } from './control-preferences';

type FloorPlan = {
  floorHeight(x: number): number;
  obstacles: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
};

type DeckMode = 'seated' | 'walking' | 'porthole' | 'hatch' | 'monitor' | 'stairs' | 'outside' | 'bunk' | 'service' | 'culture';

const hatchEye = { x: __GAME__ ? -.44 : -.30, y: 3.68, z: .30 };

type AccessControls = {
  groundHeight?(x: number, z: number): number;
  nearbyShore?(): ShoreFrame | undefined;
  nearbyWreck?(): ShoreFrame | undefined;
  outsideClear?(x: number, z: number, fromX?: number, fromZ?: number): boolean;
  outsideHeight?(x: number, z: number): number;
  equipmentPickup?(x: number, z: number, ray?: Raycaster): Action | undefined;
  wreckDiscovery?(x: number, z: number, ray?: Raycaster): Action | undefined;
  hatch?: Pick<ReturnType<typeof addHatch>, 'groundEnd' | 'hitStairs'>;
  toggleHatch?(): void;
  showHatchLock?(message: string): void;
  showHatch(visible: boolean): void;
  refreshRear(): void;
  setRearNight(enabled: boolean): void;
  setRearZoom?(value: number): void;
  grateSound?(open: boolean, aft: boolean): void;
  gameTime?(now?: number): number;
  deferUntilResume?(frame: FrameRequestCallback): boolean;
};

export function setupDeck(
  model: Object3D,
  camera: PerspectiveCamera,
  canvas: HTMLCanvasElement,
  hint: HTMLParagraphElement,
  plan: FloorPlan,
  render: () => void,
  reseat: () => void,
  access: AccessControls,
) {
  const actions = document.querySelector<HTMLDivElement>('#deck-actions')!;
  const stand = document.querySelector<HTMLButtonElement>('#stand')!;
  const sit = document.querySelector<HTMLButtonElement>('#sit')!;
  const windows = document.querySelector<HTMLDivElement>('#window-actions')!;
  const station = document.querySelector<HTMLSpanElement>('#window-station')!;
  const leaveWindow = document.querySelector<HTMLButtonElement>('#leave-window')!;
  const rearMonitor = document.querySelector<HTMLButtonElement>('#rear-monitor')!;
  const rearModes = document.querySelector<HTMLDivElement>('#rear-modes')!;
  const rearColor = document.querySelector<HTMLButtonElement>('#rear-color')!;
  const rearNight = document.querySelector<HTMLButtonElement>('#rear-night')!;
  const droneTab = document.querySelector<HTMLButtonElement>('#drone-tab')!;
  const droneActive = () => droneTab.getAttribute('aria-pressed') === 'true';
  const descend = document.querySelector<HTMLButtonElement>('#descend')!;
  const board = document.querySelector<HTMLButtonElement>('#board')!;
  const findStairs = document.querySelector<HTMLButtonElement>('#find-stairs')!;
  const pad = document.querySelector<HTMLDivElement>('#deck-pad')!;
  const runToggle = __GAME__ ? pad.querySelector<HTMLButtonElement>('#run-toggle')! : null;
  const portButtons = [...windows.querySelectorAll<HTMLButtonElement>('[data-port]')];
  const direction = new Vector3();
  const eye = new Vector3();
  const cameraTarget = new Vector3();
  const sourcePosition = new Vector3();
  const stairEye = new Vector3();
  const sillWorld = new Vector3();
  const bottomWorld = new Vector3();
  const outward = new Vector3();
  const landed = { ...stairLanding };
  let obstacles = outsideObstacles();
  const hullRotation = new Quaternion();
  const identity = new Quaternion();
  const sourceDirection = new Vector3();
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const descending = MathUtils.degToRad(-7);
  const movement = new Set<string>();
  const heldMovement = __GAME__ ? heldControls(movement) : undefined;
  const touchMovement = new Map<number, string>();
  let shiftHeld = false;
  let touchRun = false;
  const walkingHint = () => matchMedia('(pointer: coarse)').matches
    ? 'Hold the arrows to walk · Drag the view to turn'
    : (__GAME__ ? keyLabel('w') + keyLabel('a') + keyLabel('s') + keyLabel('d') : 'WASD') + ' to walk · Drag or use arrow keys to turn';
  const names = ['Forward portholes', 'Midship portholes', 'Aft portholes'];
  const life = access.setRearZoom && createDeckLife(model, access.grateSound);
  const stabilizerCap = __GAME__ ? model.getObjectByName('Hatch stabilizer pushbutton') as Mesh | undefined : undefined;
  let stabilizerLamp = false;
  const grateLabels = ['forward floor grate', 'aft floor grate'];
  const grateStates = ['frontGrate', 'aftGrate'];
  if (life) for (const state of grateStates) canvas.dataset[state] = 'closed';
  let grateFrame: number | null = null;
  const localRay = new Ray();
  const rayFrame = new Matrix4();
  const intersection = new Vector3();
  const bounds = new Box3();
  const zoomStops = [1, 1.5, 2];
  let rearZoom = 0;

  const pickupButton = __GAME__ ? document.createElement('button') : null;
  if (pickupButton) {
    pickupButton.id = 'recover-equipment';
    pickupButton.type = 'button';
    pickupButton.hidden = true;
    actions.append(pickupButton);
  }
  const wreckButton = __GAME__ ? document.createElement('button') : null;
  if (wreckButton) {
    wreckButton.id = 'inspect-wreck';
    wreckButton.type = 'button';
    wreckButton.hidden = true;
    actions.append(wreckButton);
  }

  let mode: DeckMode = 'seated';
  let openingBrief = false;
  let x = entry.x;
  let z = entry.z;
  let eyeY = plan.floorHeight(x) + standingHeight;
  let yaw = Math.PI / 2;
  let pitch = descending;
  let lookingOut: { index: number; side: number } | null = null;
  let previousView = { yaw, pitch };
  let viewAnimation: { start: number; frame: number } | null = null;
  let previousTime: number | null = null;
  let frame: number | null = null;
  let stairsFrame: number | null = null;
  let levelCamera = 0;
  let exposure = 0;

  const canWalk = () => mode === 'walking' || mode === 'outside';
  const nearPilot = () => mode === 'walking' && x < -1.55;
  const isOutside = () => mode === 'outside' || mode === 'stairs';
  const canInspectHatch = () => mode === 'hatch' || (mode === 'walking' && Math.abs(x + .30) < .42);
  const stairsOpen = () => canvas.dataset.hatch === 'open';
  const inspecting = () => mode !== 'seated' && mode !== 'walking' && !isOutside();
  const shore = () => access.nearbyShore?.();
  const wreck = () => __GAME__ ? access.nearbyWreck?.() : undefined;
  const outsideClear = __GAME__ ? access.outsideClear : undefined;
  const canReachStairs = () => canBoard(x, z, landed, obstacles, shore(), wreck(), outsideClear);

  function updateLanding() {
    if (!access.hatch || !stairsOpen()) return;
    model.localToWorld(sillWorld.set(stairTop.x, hatchBounds.minY, -1.06));
    access.hatch.groundEnd(bottomWorld);
    outward.subVectors(bottomWorld, sillWorld).setY(0).normalize();
    landed.x = bottomWorld.x - model.position.x + outward.x * .44;
    landed.z = bottomWorld.z - model.position.z + outward.z * .44;
    const topX = sillWorld.x - model.position.x;
    const bottomX = bottomWorld.x - model.position.x;
    obstacles = outsideObstacles({
      minX: Math.min(topX, bottomX) - .38,
      maxX: Math.max(topX, bottomX) + .38,
      minZ: bottomWorld.z - model.position.z - .16,
      maxZ: sillWorld.z - model.position.z - .11,
    });
  }

  function nearestStation() {
    return portholes.findIndex((window) => Math.abs(x - window.x) < .55);
  }

  const nearbyWreck = (ray?: Raycaster) => mode === 'outside'
    ? access.wreckDiscovery?.(x, z, ray)
    : undefined;
  const nearbyEquipment = (ray?: Raycaster) => mode === 'outside'
    ? access.equipmentPickup?.(x, z, ray)
    : undefined;
  if (wreckButton) wreckButton.onclick = () => nearbyWreck()?.run();
  if (pickupButton) pickupButton.onclick = () => nearbyEquipment()?.run();

  function updateActions() {
    if (__GAME__ && wreckButton) {
      const discovery = nearbyWreck();
      wreckButton.hidden = !discovery;
      if (discovery && wreckButton.textContent !== discovery.label) wreckButton.textContent = discovery.label;
    }
    if (__GAME__ && pickupButton) {
      const pickup = nearbyEquipment();
      pickupButton.hidden = !pickup;
      if (pickup && pickupButton.textContent !== pickup.label) pickupButton.textContent = pickup.label;
    }
    stand.hidden = mode !== 'seated';
    sit.hidden = mode !== 'walking' || x > -1.90;
    pad.hidden = !canWalk();
    if (runToggle) runToggle.hidden = mode !== 'outside';
    leaveWindow.hidden = !inspecting();
    leaveWindow.textContent = __GAME__ && openingBrief ? 'Step back · Pilot seat ahead'
      : mode === 'bunk' ? 'Get up' : mode === 'service' ? 'Close engine cover' : 'Step back';
    rearMonitor.hidden = mode !== 'walking' || x < 1.32;
    rearModes.hidden = mode !== 'monitor';
    if (access.hatch && mode === 'walking') {
      const prompt = canInspectHatch() && stairsOpen()
        ? (__GAME__ ? 'Use the wall button to close the hatch · ' : 'Click a hatch latch to close · ') : '';
      const message = prompt + walkingHint();
      if (hint.textContent !== message) hint.textContent = message;
    }
    access.showHatch(canInspectHatch());
    descend.hidden = !canInspectHatch() || !stairsOpen();
    board.hidden = mode !== 'outside' || !stairsOpen() || !canReachStairs();
    findStairs.hidden = mode !== 'outside';
    const index = nearestStation();
    windows.hidden = mode !== 'walking' || index === -1;
    if (!windows.hidden && station.textContent !== names[index]) {
      station.textContent = names[index];
    }
  }

  function updateCamera(draw = true) {
    const portraitHatch = __GAME__ && mode === 'hatch' && camera.aspect < 1;
    if (mode === 'monitor') {
      camera.fov = Math.min(__GAME__ ? 103 : 83, Math.max(43, MathUtils.radToDeg(2 * Math.atan((__GAME__ ? .483 : .42) / camera.aspect))));
    } else if (__GAME__ && mode === 'hatch') {
      // Keep both wall controls and the full opening in a portrait frame.
      camera.fov = portraitHatch ? MathUtils.clamp(MathUtils.radToDeg(2 * Math.atan(.57 / camera.aspect)), 63, 115) : 63;
    } else if (__GAME__ && mode === 'culture') {
      camera.fov = MathUtils.clamp(MathUtils.radToDeg(2 * Math.atan((camera.aspect < 1 ? .70 : .59) / camera.aspect)), 57, 117);
    } else {
      camera.fov = mode === 'bunk' ? 82 : 63 + (camera.aspect < 1 ? 13 : 0);
    }
    camera.updateProjectionMatrix();
    if (lookingOut) {
      const window = portholes[lookingOut.index];
      eye.set(window.x, window.y + .015, lookingOut.side * .99);
      canvas.dataset.porthole = String(lookingOut.index + 1) + (lookingOut.side > 0 ? '-port' : '-starboard');
    } else {
      if (mode === 'monitor') eye.set(1.17, 3.79, .04);
      else if (mode === 'bunk') eye.set(1.665, 3.108, .635);
      else if (mode === 'service') eye.set(1.50, 3.32, .052);
      else if (__GAME__ && mode === 'culture') eye.set(-.20, 3.54, .25);
      else if (mode === 'hatch') eye.set(portraitHatch ? -.60 : hatchEye.x, hatchEye.y, hatchEye.z);
      else eye.set(x, eyeY, z);
      delete canvas.dataset.porthole;
    }
    direction.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    model.localToWorld(cameraTarget.copy(eye));
    if (access.groundHeight) {
      let upright = 0;
      if (mode === 'outside') {
        upright = 1;
        cameraTarget.x = model.position.x + x;
        cameraTarget.z = model.position.z + z;
        cameraTarget.y = (access.outsideHeight ?? access.groundHeight)(cameraTarget.x, cameraTarget.z) + standingHeight;
      } else if (mode === 'stairs') {
        upright = levelCamera;
        cameraTarget.copy(stairEye);
      }
      camera.up.set(0, 1, 0);
      if (upright < 1) {
        model.getWorldQuaternion(hullRotation).slerp(identity, upright);
        direction.applyQuaternion(hullRotation);
        camera.up.applyQuaternion(hullRotation);
      }
    }
    if (viewAnimation) {
      const time = MathUtils.clamp(((__GAME__ ? access.gameTime!() : performance.now()) - viewAnimation.start) / 280, 0, 1);
      const ease = time * time * (3 - 2 * time);
      cameraTarget.lerpVectors(sourcePosition, cameraTarget, ease);
      // Avoid a near-zero vector when turning almost 180 degrees from seated to aft.
      const fromYaw = Math.atan2(sourceDirection.x, sourceDirection.z);
      const targetYaw = access.groundHeight ? Math.atan2(direction.x, direction.z) : yaw;
      const targetPitch = access.groundHeight ? Math.asin(direction.y) : pitch;
      const difference = Math.atan2(Math.sin(targetYaw - fromYaw), Math.cos(targetYaw - fromYaw));
      const heading = fromYaw + difference * ease;
      const tilt = MathUtils.lerp(Math.asin(sourceDirection.y), targetPitch, ease);
      direction.set(Math.sin(heading) * Math.cos(tilt), Math.sin(tilt), Math.cos(heading) * Math.cos(tilt));
    }
    camera.position.copy(cameraTarget);
    camera.lookAt(direction.add(camera.position));
    canvas.dataset.deckX = x.toFixed(3);
    canvas.dataset.deckZ = z.toFixed(3);
    canvas.dataset.deckEye = eyeY.toFixed(3);
    canvas.dataset.dust = (mode === 'outside' ? dustAt(x, z, shore(), wreck()) : 0).toFixed(3);
    canvas.dataset.exposure = exposure.toFixed(3);
    if (draw) render();
  }

  function stopViewAnimation() {
    if (viewAnimation) cancelAnimationFrame(viewAnimation.frame);
    viewAnimation = null;
  }

  function transitionView() {
    stopViewAnimation();
    if (reduceMotion.matches) {
      updateCamera();
      return;
    }
    sourcePosition.copy(camera.position);
    camera.getWorldDirection(sourceDirection);
    function step(now: number) {
      if (!viewAnimation || (__GAME__ && access.deferUntilResume!(step))) return;
      const time = __GAME__ ? access.gameTime!(now) : now;
      if (time - viewAnimation.start >= 280) viewAnimation = null;
      updateCamera();
      if (viewAnimation) viewAnimation.frame = requestAnimationFrame(step);
    }
    viewAnimation = { start: __GAME__ ? access.gameTime!() : performance.now(), frame: requestAnimationFrame(step) };
    updateCamera();
  }

  function stopInput() {
    movement.clear();
    if (__GAME__) heldMovement!.clear();
    touchMovement.clear();
    shiftHeld = false;
    if (touchRun) {
      touchRun = false;
      runToggle!.setAttribute('aria-pressed', 'false');
    }
    if (frame !== null) cancelAnimationFrame(frame);
    frame = previousTime = null;
  }

  function inputHeld(key: string) {
    if (movement.has(key)) return true;
    for (const touch of touchMovement.values()) if (touch === key) return true;
    return false;
  }

  function updateOutsideHint() {
    const dust = dustAt(x, z, shore(), wreck());
    const meters = Math.round(1.5 * Math.hypot(x - landed.x, z - landed.z));
    const guidance = access.hatch && canReachStairs() ? 'Click the stairs to climb aboard'
      : meters <= 1 ? 'Stairs nearby' : 'Stairs ' + meters + ' m away';
    const message = dust > .93 ? 'Visibility limit · ' + guidance : dust > .08
      ? 'Wind picking up · ' + guidance : walkingHint() + ' · ' + guidance;
    if (hint.textContent !== message) hint.textContent = message;
  }

  function advance(now: number) {
    frame = null;
    const seconds = previousTime === null ? 0 : Math.min((now - previousTime) / 1000, .24);
    previousTime = now;
    const forward = Number(inputHeld('w')) - Number(inputHeld('s'));
    const strafe = Number(inputHeld('d')) - Number(inputHeld('a'));
    // Use short collision steps even when a frame takes longer to draw.
    const travelTime = __GAME__ && mode === 'outside' && (shiftHeld || touchRun) ? seconds * 1.7 : seconds;
    const substeps = Math.max(1, Math.ceil(travelTime / .07));
    for (let step = 0; step < substeps; step++) {
      ({ x, z } = mode === 'outside'
        ? walkOutside(x, z, forward, strafe, yaw, travelTime / substeps *
          (__GAME__ && canvas.dataset.faults?.includes('health') ? .72 : 1), obstacles, shore(),
          outsideClear, wreck())
        : walk(x, z, forward, strafe, yaw, seconds / substeps, plan.obstacles));
    }
    // Keep the standing pilot back from the protruding CRT and its controls.
    if (__GAME__ && mode === 'walking') x = Math.min(x, 1.4);
    const desiredEye = mode === 'outside' ? standingHeight : plan.floorHeight(x) + standingHeight;
    eyeY = MathUtils.lerp(eyeY, desiredEye, 1 - Math.exp(-seconds * 11));
    if (!movement.size && !touchMovement.size && Math.abs(eyeY - desiredEye) < .002) {
      eyeY = desiredEye;
      previousTime = null;
    } else {
      frame = requestAnimationFrame(advance);
    }
    if (mode === 'outside') updateOutsideHint();
    updateActions();
    updateCamera();
  }

  function queueMovement() {
    if (frame === null) frame = requestAnimationFrame(advance);
  }

  function startWalking() {
    mode = 'walking';
    lookingOut = null;
    x = entry.x;
    z = entry.z;
    eyeY = plan.floorHeight(x) + standingHeight;
    yaw = Math.PI / 2;
    pitch = descending;
    canvas.dataset.camera = 'deck';
    hint.textContent = walkingHint();
    updateActions();
    transitionView();
    canvas.focus({ preventScroll: true });
  }

  function lookOut(side: number, index = nearestStation()) {
    if (mode !== 'walking' || index === -1) return;
    stopInput();
    previousView = { yaw, pitch };
    lookingOut = { index, side };
    mode = 'porthole';
    yaw = side > 0 ? 0 : Math.PI;
    pitch = -.08;
    canvas.dataset.camera = 'porthole';
    hint.textContent = 'Drag or use arrow keys to look · Escape to step back';
    updateActions();
    transitionView();
    canvas.focus({ preventScroll: true });
  }

  function inspect(station: 'monitor' | 'hatch' | 'bunk' | 'service' | 'culture') {
    if (mode !== 'walking') return;
    stopInput();
    previousView = { yaw, pitch };
    mode = station;
    yaw = station === 'bunk' ? -1.78 : station === 'hatch' ? Math.PI : station === 'culture' ? 0 : Math.PI / 2;
    pitch = station === 'bunk' ? .29 : station === 'monitor' ? -.022 : station === 'service' ? -.38 : station === 'culture' ? -.56
      : access.hatch ? -.53 : -.28;
    canvas.dataset.camera = station;
    if (station === 'monitor') {
      hint.textContent = life
        ? (__GAME__ ? 'Lower left keys for Drone, Status and Orders · Escape to step back'
          : 'Turn the zoom knob · Lower left key for Drone · Green for Color, amber for Night')
        : 'Choose Color or Night · Escape to step back';
      access.refreshRear();
    } else if (station === 'bunk') {
      hint.textContent = 'Tap to get up · Escape to return to the aisle';
    } else if (station === 'culture') {
      hint.textContent = 'Two sand dishes and a calibration switch · Escape to step back';
    } else if (station === 'service') {
      life?.openService(true);
      hint.textContent = 'Tap to close the engine cover · Escape to return to the aisle';
    } else {
      hint.textContent = access.hatch
        ? (__GAME__ ? 'Click the steps to descend or use the wall button to close the hatch' : 'Click the steps to descend · Escape to step back')
        : 'Escape to step back';
    }
    updateActions();
    transitionView();
    canvas.focus({ preventScroll: true });
  }

  function stepBack() {
    if (!inspecting()) return;
    if (mode === 'service') life?.openService(false);
    if (__GAME__) openingBrief = false;
    stopInput();
    mode = 'walking';
    lookingOut = null;
    ({ yaw, pitch } = previousView);
    canvas.dataset.camera = 'deck';
    hint.textContent = walkingHint();
    updateActions();
    transitionView();
    canvas.focus({ preventScroll: true });
  }

  function cycleZoom() {
    rearZoom = (rearZoom + 1) % zoomStops.length;
    const value = zoomStops[rearZoom];
    canvas.dataset.rearZoom = String(value);
    access.setRearZoom?.(value);
    render();
  }

  function setRearMode(enabled: boolean) {
    rearColor.setAttribute('aria-pressed', String(!enabled));
    rearNight.setAttribute('aria-pressed', String(enabled));
    access.setRearNight(enabled);
    render();
  }

  type Target = { action: Action; point: readonly [number, number, number]; size: readonly [number, number, number] };

  const climb: Action = { label: 'Climb aboard', run: () => traverseStairs(true) };
  const descendStairs: Action = { label: 'Descend stairs', run: () => traverseStairs(false) };

  function hatchTargets(): Target[] {
    if (!access.toggleHatch) return [];
    const state = canvas.dataset.hatch;
    const nearby: Target[] = [];
    const atWall = __GAME__ && (mode === 'hatch' || (mode === 'walking' && Math.abs(x - hatchPushbutton[0]) < 1.05));
    if (atWall) {
      const stable = canvas.dataset.stable === 'true';
      const lock = canvas.dataset.drive !== 'parked' ? 'Park before using the stabilizers'
        : stable && state !== 'closed' ? 'Close the side hatch to release stabilizers' : '';
      nearby.push({
        action: {
          label: lock || (stable ? 'Release stabilizers' : 'Stabilize'),
          run: () => {
            if (lock) {
              hint.textContent = lock;
              access.showHatchLock?.(lock);
            } else {
              document.querySelector<HTMLButtonElement>('#stabilize')!.click();
            }
          },
        },
        point: [hatchStabilizer[0], hatchStabilizer[1] + .033, hatchStabilizer[2]],
        size: [.18, .211, .106],
      });
    }
    if (state === 'opening' || state === 'closing') return nearby;
    const open = state === 'open';
    const lock = open ? '' : canvas.dataset.drive !== 'parked' ? 'Park to unlock the hatch'
      : canvas.dataset.stable !== 'true' ? 'Stabilize to unlock the hatch' : '';
    const operation = {
      label: lock || (open ? 'Close side hatch' : 'Open side hatch'),
      run: lock ? () => {
        hint.textContent = lock;
        if (__GAME__) access.showHatchLock?.(lock);
      } : access.toggleHatch,
    };
    if (atWall) {
      nearby.push({
        action: operation,
        point: [hatchPushbutton[0], hatchPushbutton[1] + .033, hatchPushbutton[2]],
        size: [.18, .211, .106],
      });
    }
    if (!canInspectHatch()) return nearby;
    if (open) {
      nearby.push(
        { action: descendStairs, point: [-.30, 3.325, -1.24], size: [.56, 1.30, .10] },
        { action: operation, point: [-.659, 3.48, -1.145], size: [.11, .23, .16] },
        { action: operation, point: [.059, 3.48, -1.145], size: [.11, .23, .16] },
      );
    } else {
      nearby.push({ action: operation, point: [-.30, 3.335, -1.17], size: [.59, 1.34, .26] });
    }
    return nearby;
  }

  function targets(): Target[] {
    if (!life) return [];
    if (mode === 'monitor') {
      return [
        { action: { label: droneActive() ? 'Zoom drone camera' : 'Zoom rear camera', run: () => {
          if (droneActive()) document.querySelector<HTMLButtonElement>('[data-drone-zoom="1"]')?.click();
          else cycleZoom();
        } }, point: [2.00, 3.501, .232], size: [.10, .12, .13] },
        ...(!__GAME__ ? [
          { action: { label: 'Rear camera color', run: () => rearColor.click() }, point: [2.025, 3.504, .323], size: [.09, .093, .056] },
          { action: { label: 'Rear camera night vision', run: () => rearNight.click() }, point: [2.025, 3.504, .386], size: [.09, .093, .056] },
          { action: { label: 'Drone controls', run: () => droneTab.click() }, point: [2.038, 3.505, -.27], size: [.09, .083, .057] },
        ] satisfies Target[] : []),
        { action: droneActive()
          ? { label: 'Expand drone feed', run: () => document.querySelector<HTMLButtonElement>('#drone-expand')?.click() }
          : { label: 'Step back', run: stepBack }, point: [2.013, 3.77, .04], size: [.10, .402, .725] },
      ];
    }
    if (mode === 'hatch') return hatchTargets();
    if (mode !== 'walking') return [];
    const result = hatchTargets();
    if (nearPilot()) {
      const action = { label: 'Sit down', run: reseat };
      result.push(
        { action, point: [-2.55, 3.445 + seatLift, .413], size: [.113, .433, .34] },
        { action, point: [-2.73, 3.214 + seatLift, .412], size: [.35, .105, .338] },
      );
    }
    portholes.forEach((window, i) => {
      if (Math.abs(x - window.x) > 1.05) return;
      for (const side of [1, -1]) {
        result.push({
          action: { label: 'Look out ' + (side > 0 ? 'port' : 'starboard'), run: () => lookOut(side, i) },
          point: [window.x, window.y, side * 1.049],
          size: [window.width + .10, .26, .10],
        });
      }
    });
    caseStations.forEach(([cx, cz], i) => {
      if (Math.abs(x - cx) > 1.5) return;
      const box = life.cases[i];
      result.push({
        action: {
          label: (box.open ? 'Close ' : 'Open ') + box.group.name.toLowerCase(),
          run: () => { box.open = !box.open; render(); },
        },
        point: [cx, 2.82, cz],
        size: [.436, .35, .43],
      });
      // Test the raised lid separately so its empty volume cannot take a
      // click aimed at the next case along the aisle.
      if (box.open) result.push({ action: result[result.length - 1].action,
        point: [cx, 3.15, cz + box.side * .246], size: [.44, .42, .12] });
    });
    life.grates.forEach((grate, i) => {
      const coverX = grate.x + grate.slide;
      if (Math.min(Math.abs(x - grate.x), Math.abs(x - coverX)) > 1.55) return;
      const action = {
        label: (grate.open ? 'Close ' : 'Open ') + grateLabels[i],
        run: () => {
          grate.open = !grate.open;
          canvas.dataset[grateStates[i]] = grate.open ? 'open' : 'closed';
          if (grate.open) access.grateSound?.(true, grate.x > 0);
          render();
        },
      };
      const y = plan.floorHeight(grate.x);
      const size = [grate.length, .075, .55] as const;
      result.push({ action, point: [grate.x, y, .04], size });
      if (Math.abs(grate.slide) > .015) result.push({ action, point: [coverX, y, .04], size });
    });
    if (Math.abs(x - 1.18) < 1.16) {
      result.push({ action: { label: 'Lie down on bunk', run: () => inspect('bunk') },
        point: [1.18, 2.92, .625], size: [1.45, .21, .49] });
    }
    if (x >= 1.20) {
      result.push(
        { action: { label: 'Inspect rear monitor', run: () => inspect('monitor') },
          point: [2.065, 3.735, .04], size: [.24, .59, .905] },
        { action: { label: 'Open engine cover', run: () => inspect('service') },
          point: [2.39, 3.012, .052], size: [.125, .36, .668] },
      );
    }
    return result;
  }

  function exitAction(): Action {
    return { label: mode === 'bunk' ? 'Get up' : mode === 'service' ? 'Close engine cover' : 'Step back', run: stepBack };
  }

  function hit(ray: Raycaster) {
    if (!life) return;
    if (mode === 'bunk' || mode === 'service' || mode === 'porthole' || mode === 'culture') return exitAction();
    if (mode === 'outside') {
      if (stairsOpen() && canReachStairs() && access.hatch?.hitStairs(ray.ray, 5)) return climb;
      return __GAME__ ? nearbyEquipment(ray) ?? nearbyWreck(ray) : undefined;
    }
    model.updateWorldMatrix(true, false);
    localRay.copy(ray.ray).applyMatrix4(rayFrame.copy(model.matrixWorld).invert());
    let nearest = Infinity;
    let action: Action | undefined;
    for (const { point: [x, y, z], size: [w, h, d], action: next } of targets()) {
      bounds.min.set(x - w / 2, y - h / 2, z - d / 2);
      bounds.max.set(x + w / 2, y + h / 2, z + d / 2);
      if (!localRay.intersectBox(bounds, intersection)) continue;
      const distance = intersection.distanceToSquared(localRay.origin);
      if (distance >= nearest || distance > 6.25) continue;
      nearest = distance;
      action = next;
    }
    if (!action && canInspectHatch() && stairsOpen() && access.hatch?.hitStairs(ray.ray, 5)) return descendStairs;
    return action;
  }

  function traverseStairs(climbing: boolean) {
    if (!stairsOpen()) return;
    if (climbing ? mode !== 'outside' || !canReachStairs() : !canInspectHatch()) return;

    stopInput();
    stopViewAnimation();
    // Start at the visible eye when stepping away from the hatch inspection.
    const startPoint = mode === 'hatch'
      ? hatchEye
      : { x, y: eyeY, z };
    const groundHeight = access.groundHeight;
    let points = stairPath(startPoint, climbing);
    if (groundHeight) {
      updateLanding();
      const topEye = model.localToWorld(new Vector3(stairTop.x, stairTop.y, stairTop.z));
      const sillEye = model.localToWorld(new Vector3(stairTop.x, stairTop.y, -1.06));
      const landingEye = new Vector3(model.position.x + landed.x, 0, model.position.z + landed.z);
      landingEye.y = groundHeight(landingEye.x, landingEye.z) + standingHeight;
      const footEye = bottomWorld.clone();
      footEye.y = groundHeight(footEye.x, footEye.z) + standingHeight;
      const flight = [topEye, sillEye, footEye, landingEye];
      points = [camera.position.clone(), ...(climbing ? flight.reverse() : flight)];
    }
    const originalYaw = yaw;
    const towardStairs = groundHeight ? Math.atan2(outward.x, outward.z) + (climbing ? Math.PI : 0)
      : climbing ? 0 : Math.PI;
    const turn = Math.atan2(Math.sin(towardStairs - originalYaw), Math.cos(towardStairs - originalYaw));
    const originalPitch = pitch;
    const start = __GAME__ ? access.gameTime!() : performance.now();
    mode = 'stairs';
    canvas.dataset.camera = 'stairs';
    hint.textContent = climbing ? 'Climbing back aboard' : 'Descending to the salt';
    updateActions();
    canvas.focus({ preventScroll: true });

    function step(now: number) {
      if (__GAME__ && access.deferUntilResume!(step)) return;
      const time = __GAME__ ? access.gameTime!(now) : now;
      const fraction = reduceMotion.matches ? 1 : MathUtils.clamp((time - start) / 3850, 0, 1);
      const progress = MathUtils.smoothstep(fraction, 0, 1);
      const point = advanceOnPath(points, progress);
      if (groundHeight) {
        stairEye.set(point.x, Math.max(point.y, groundHeight(point.x, point.z) + standingHeight), point.z);
        const fromSill = (point.x - sillWorld.x) * outward.x + (point.z - sillWorld.z) * outward.z;
        levelCamera = MathUtils.smoothstep(fromSill, -.47, .57);
        exposure = MathUtils.smoothstep(fromSill, -.46, 1.02);
      } else {
        x = point.x;
        z = point.z;
        eyeY = point.y;
        exposure = MathUtils.smoothstep(-z, .60, 2.18);
      }
      yaw = originalYaw + turn * MathUtils.smoothstep(fraction, 0, .22);
      if (!climbing) yaw += Math.PI * MathUtils.smoothstep(fraction, .86, 1);
      const entryBlend = MathUtils.smoothstep(fraction, 0, .2);
      const exitBlend = MathUtils.smoothstep(fraction, .80, 1);
      pitch = (climbing ? .10 : groundHeight ? -.48 : -.26) * entryBlend * (1 - exitBlend);
      if (groundHeight) {
        if (climbing) {
          const faceHatch = Math.atan2(Math.sin(Math.PI - towardStairs), Math.cos(Math.PI - towardStairs));
          yaw += faceHatch * exitBlend;
        }
        pitch += originalPitch * (1 - entryBlend);
        pitch += (climbing ? -.29 : .15) * exitBlend;
      }
      if (fraction < 1) {
        updateCamera();
        stairsFrame = requestAnimationFrame(step);
        return;
      }

      stairsFrame = null;
      mode = climbing ? 'walking' : 'outside';
      exposure = climbing ? 0 : 1;
      if (groundHeight) {
        const destination = climbing ? stairTop : landed;
        ({ x, y: eyeY, z } = destination);
        yaw = climbing ? Math.PI : towardStairs + Math.PI;
      } else yaw = 0;
      canvas.dataset.camera = climbing ? 'deck' : 'outside';
      if (climbing) hint.textContent = walkingHint();
      else updateOutsideHint();
      updateActions();
      updateCamera();
    }
    step(__GAME__ ? performance.now() : start);
  }

  function faceStairs() {
    if (mode !== 'outside') return;
    stopInput();
    const target = canReachStairs() ? {
      x: access.hatch ? sillWorld.x - model.position.x : stairLanding.x,
      z: access.hatch ? sillWorld.z - model.position.z : -1.06,
    } : aimForStairs(x, z, landed, obstacles, shore(), wreck(), outsideClear);
    yaw = Math.atan2(target.x - x, target.z - z);
    pitch = .10;
    transitionView();
    canvas.focus({ preventScroll: true });
  }

  descend.addEventListener('click', () => traverseStairs(false));
  board.addEventListener('click', () => traverseStairs(true));
  findStairs.addEventListener('click', faceStairs);

  stand.addEventListener('click', startWalking);
  sit.addEventListener('click', reseat);
  leaveWindow.addEventListener('click', stepBack);
  rearMonitor.addEventListener('click', () => inspect('monitor'));
  for (const button of [rearColor, rearNight]) {
    button.addEventListener('click', () => setRearMode(button === rearNight));
  }
  for (const button of portButtons) button.addEventListener('click', () => lookOut(Number(button.dataset.port)));

  for (const controls of [pad, document.getElementById('steering')]) {
    controls?.addEventListener('contextmenu', event => event.preventDefault());
  }
  for (const button of pad.querySelectorAll<HTMLButtonElement>('[data-walk]')) {
    button.addEventListener('pointerdown', (event) => {
      if (!canWalk() || event.button !== 0) return;
      button.setPointerCapture(event.pointerId);
      canvas.focus({ preventScroll: true });
      touchMovement.set(event.pointerId, button.dataset.walk!);
      queueMovement();
      event.preventDefault();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, (event) => {
        touchMovement.delete((event as PointerEvent).pointerId);
      });
    }
  }

  if (runToggle) runToggle.onclick = () => {
    if (mode !== 'outside' || !canWalk()) return;
    touchRun = !touchRun;
    runToggle.setAttribute('aria-pressed', String(touchRun));
  };

  window.addEventListener('keydown', (event) => {
    if (__GAME__ && canvas.dataset.droneRemote === 'true') return;
    if ((__GAME__ ? textEntry(event) : event.target instanceof HTMLInputElement) || event.metaKey || event.altKey || event.ctrlKey) return;
    if (__GAME__ && event.key === 'Shift' && mode === 'outside' && canWalk()) shiftHeld = true;
    const key = __GAME__ ? controlKey(event) : event.key.toLowerCase();
    if (key === 'escape') {
      if (mode === 'outside') faceStairs();
      else stepBack();
    }
    if (!canWalk() || !['w', 'a', 's', 'd'].includes(key)) return;
    event.preventDefault();
    if (__GAME__) heldMovement!.press(event, key);
    else movement.add(key);
    queueMovement();
  });
  if (__GAME__) window.addEventListener('keyup', event => {
    if (event.key === 'Shift') shiftHeld = event.shiftKey;
    heldMovement!.release(event);
  });
  else window.addEventListener('keyup', (event) => movement.delete(event.key.toLowerCase()));
  window.addEventListener('blur', stopInput);
  if (__GAME__) document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopInput();
  });

  return {
    hit,
    ...(__GAME__ ? {
      refreshDiscovery: updateActions,
      inspectCulture: () => inspect('culture'),
      startAtMonitor() {
        openingBrief = true;
        mode = 'walking';
        x = 1.4;
        z = 0;
        eyeY = plan.floorHeight(x) + standingHeight;
        yaw = -Math.PI / 2;
        pitch = descending;
        inspect('monitor');
        stopViewAnimation();
        updateCamera();
      },
    } : {}),
    actions(): Action[] {
      if (!life) return [];
      if (mode === 'outside') {
        const actions = stairsOpen() && canReachStairs() ? [climb] : [];
        const pickup = __GAME__ ? nearbyEquipment() : undefined;
        if (pickup) actions.push(pickup);
        const discovery = __GAME__ ? nearbyWreck() : undefined;
        if (discovery) actions.push(discovery);
        return actions;
      }
      if (inspecting() && mode !== 'monitor' && mode !== 'hatch') return [exitAction()];
      const nearby = targets().sort((a, b) => Math.abs(a.point[0] - x) - Math.abs(b.point[0] - x));
      const actions = [...new Map(nearby.reverse().map(t => [t.action.label, t.action])).values()].reverse();
      if (mode === 'hatch') actions.push(exitAction());
      return actions;
    },
    updateLife(ctx: Voyage) {
      if (!life) return;
      life.update(ctx);
      if (__GAME__ && stabilizerCap) {
        const stable = canvas.dataset.stable === 'true';
        if (stable !== stabilizerLamp) {
          stabilizerLamp = stable;
          const material = stabilizerCap.material as MeshStandardMaterial;
          material.color.set(stable ? '#69ac84' : '#db9345');
          material.emissive.set(stable ? '#64ba84' : '#e28138');
          material.emissiveIntensity = stable ? .72 : .16;
        }
      }
      if (life.gratesMoving && ctx.drive === 'parked' && grateFrame === null) {
        grateFrame = requestAnimationFrame(() => {
          grateFrame = null;
          if (life.gratesMoving) render();
        });
      }
    },
    stopInput,
    isActive: () => mode !== 'seated',
    nearPilot,
    isOutside,
    syncHatch() {
      updateLanding();
      if (mode === 'hatch' && access.hatch && canvas.dataset.hatch === 'closing') stepBack();
      else updateActions();
    },
    inspectHatch: () => inspect('hatch'),
    reset(inCabin: boolean) {
      if (mode === 'service') life?.openService(false);
      stopInput();
      stopViewAnimation();
      if (stairsFrame !== null) cancelAnimationFrame(stairsFrame);
      stairsFrame = null;
      exposure = 0;
      mode = 'seated';
      lookingOut = null;
      delete canvas.dataset.deckX;
      delete canvas.dataset.deckZ;
      delete canvas.dataset.deckEye;
      delete canvas.dataset.porthole;
      delete canvas.dataset.dust;
      delete canvas.dataset.exposure;
      actions.hidden = !inCabin;
      updateActions();
    },
    resize: updateCamera,
    followHull: () => updateCamera(false),
    look(horizontal: number, vertical: number) {
      if (mode === 'monitor' || mode === 'hatch' || mode === 'stairs' || mode === 'service' || mode === 'culture') return;
      yaw = MathUtils.euclideanModulo(yaw + horizontal + Math.PI, 2 * Math.PI) - Math.PI;
      if (lookingOut) {
        const bearing = lookingOut.side > 0 ? 0 : Math.PI;
        if (lookingOut.side < 0 && yaw < 0) yaw += 2 * Math.PI;
        yaw = MathUtils.clamp(yaw, bearing - .4, bearing + .4);
      }
      pitch = lookingOut
        ? MathUtils.clamp(pitch - vertical, -.49, .34)
        : mode === 'bunk' ? MathUtils.clamp(pitch - vertical, -.13, 1.22)
          : MathUtils.clamp(pitch - vertical, life && mode === 'walking' ? -1.43 : -1.06, 1.06);
      updateCamera();
    },
  };
}

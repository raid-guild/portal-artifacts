import * as THREE from 'three';
import { repairLocations } from './system-status';
import type { Fault } from './condition';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const width = 320;
const height = 176;
const archiveRow = 146;
const archiveBottom = 170;
const firstStatusRow = 36;
const statusRowStep = 24;
const statusRowHeight = 20;
const pickup = new THREE.Vector3(4, 4.392, .18);
const housingReference = new THREE.Vector3(4.52, 4.69, .42);
function cameraHousing() {
  const pieces: THREE.BufferGeometry[] = [];
  function detail(geometry: THREE.BufferGeometry, color: string) {
    if (geometry.index) {
      const expanded = geometry.toNonIndexed();
      geometry.dispose();
      geometry = expanded;
    }
    const rgb = new Float32Array(geometry.getAttribute('position').count * 3);
    const tint = new THREE.Color(color);
    for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    pieces.push(geometry);
  }
  function fitting(x: number, radius: number, length: number, color: string) {
    detail(new THREE.CylinderGeometry(radius, radius, length, 12)
      .rotateZ(Math.PI / 2).translate(x, housingReference.y, housingReference.z), color);
  }
  detail(new RoundedBoxGeometry(.24, .057, .22, 1, .016)
    .translate(4.40, 4.545, housingReference.z), '#998163');
  detail(new RoundedBoxGeometry(.104, .165, .111, 1, .018)
    .translate(4.40, 4.606, housingReference.z), '#5d4d40');
  detail(new RoundedBoxGeometry(.194, .157, .208, 1, .028)
    .translate(4.41, housingReference.y, housingReference.z), '#6e5740');
  fitting(4.52, .081, .061, '#322e29');
  fitting(4.556, .062, .014, '#a38866');
  fitting(4.566, .045, .009, '#161714');
  detail(new THREE.SphereGeometry(.031, 12, 8).scale(.26, 1, 1)
    .translate(4.571, housingReference.y, housingReference.z), '#465c57');
  for (const z of [housingReference.z - .082, housingReference.z + .082]) {
    detail(new THREE.CylinderGeometry(.019, .017, .018, 6).translate(4.347, 4.579, z), '#6c6456');
  }
  const cable = new THREE.CatmullRomCurve3([
    new THREE.Vector3(4.314, 4.669, .443), new THREE.Vector3(4.251, 4.675, .477),
    new THREE.Vector3(4.215, 4.614, .513), new THREE.Vector3(4.184, 4.502, .535),
  ]);
  detail(new THREE.TubeGeometry(cable, 12, .014, 6), '#332a22');
  const geometry = mergeGeometries(pieces)!;
  geometry.translate(pickup.x - housingReference.x, pickup.y - housingReference.y, pickup.z - housingReference.z);
  for (const piece of pieces) piece.dispose();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .78, metalness: .16,
  }));
  mesh.name = 'Rear camera lens and engine-deck mount';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function addRearCamera(model: THREE.Object3D, scene: THREE.Scene, renderer: THREE.WebGLRenderer, far = 210) {
  const display = document.createElement('canvas');
  display.width = width;
  display.height = height;
  const context = display.getContext('2d')!;
  let hasSignal = false;
  let night = false;
  let feedLabel = '';
  let zoom = 1;
  const map = new THREE.CanvasTexture(display);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  const geometry = new THREE.PlaneGeometry(.657, .349).rotateY(-Math.PI / 2);
  // Composite the phosphor mask and labels on the GPU. The live picture
  // stays in the render target, even while turning or changing magnification.
  const target = new THREE.WebGLRenderTarget(width, height);
  const phosphorMode = { value: 1 };
  const screen = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { feed: { value: target.texture }, labels: { value: map }, green: phosphorMode },
    vertexShader: `
      varying vec2 screenUV;
      void main(){
        screenUV = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D feed, labels;
      uniform float green;
      varying vec2 screenUV;
      void main(){
        vec2 p = floor(screenUV * vec2(320.,176.));
        vec2 d = screenUV - .5;
        float scan = (mod(p.y,3.) < 1. ? .81 : .98) * (1. - dot(d,d)*.48);
        float grit = (fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453)-.5)*.058;
        vec3 rgb = sRGBTransferOETF(texture2D(feed,screenUV)).rgb;
        float luma = sqrt(dot(rgb,vec3(.2126,.7152,.0722))) * .87;
        vec3 tint = luma*vec3(.39,1.13,.55);
        vec3 col = mix(rgb,tint,green)*scan + grit + green*vec3(.031,.047,.039);
        vec4 overlay = texture2D(labels,screenUV);
        gl_FragColor = vec4(mix(clamp(col,0.,1.),sRGBTransferOETF(overlay).rgb,overlay.a),1.);
      }`,
    toneMapped: false,
  }));
  screen.name = 'Rear camera monitor display';
  screen.position.set(2.013, 3.77, .04);
  const housing = cameraHousing();
  model.add(screen, housing);
  const knobIndex = new THREE.Group();
  const selectors = __GAME__ ? ([
    ['Drone', -.263, .113, '#af9061'],
    ['Status', -.123, .113, '#af9061'],
    ['Orders', .017, .113, '#af9061'],
    ['Signal', .137, .089, '#af9061'],
    ['Color', .323, .070, '#b2c294'],
    ['Night', .399, .070, '#dfb07b'],
  ] as const).map(([label, z, keyWidth, finish]) => {
    const ink = document.createElement('canvas');
    ink.width = keyWidth > .1 ? 128 : 84;
    ink.height = 44;
    const face = ink.getContext('2d')!;
    face.fillStyle = finish;
    face.fillRect(0, 0, ink.width, 44);
    face.strokeStyle = '#ebc78a';
    face.strokeRect(3, 3, ink.width - 6, 38);
    face.fillStyle = '#221910';
    face.font = 'bold 25px monospace';
    face.textAlign = 'center';
    face.fillText(label.toUpperCase(), ink.width / 2, 31, ink.width - 11);
    const lettering = new THREE.CanvasTexture(ink);
    lettering.colorSpace = THREE.SRGBColorSpace;
    const key = new THREE.Mesh(new THREE.BoxGeometry(.016, .046, keyWidth),
      new THREE.MeshStandardMaterial({ color: '#7c6040', roughness: .8 }));
    key.name = label + ' selector key';
    key.position.set(2.025, 3.505, z);
    const cap = new THREE.Mesh(new THREE.PlaneGeometry(keyWidth - .002, .044).rotateY(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: lettering, color: label === 'Night' ? '#b8a999' : '#ffffff' }));
    cap.position.x = -.0082;
    key.add(cap);
    model.add(key);
    return { label, key, cap, keyWidth };
  }) : undefined;
  let objectiveRows: readonly string[] | undefined;
  let signalRows: readonly string[] | undefined;
  let labArchive = false;
  let reportAction: string | undefined;
  let landingBrief = false;
  let statusRows: readonly Fault[] | undefined;
  let statusSignature = '';
  if (far > 210) {
    const droneKey = new THREE.Mesh(new RoundedBoxGeometry(.013, .034, .034, 1, .005),
      new THREE.MeshStandardMaterial({ color: '#a77b45', roughness: .78, metalness: .26 }));
    droneKey.name = 'Drone selector key';
    droneKey.position.set(2.028, 3.505, -.27);
    if (!__GAME__) model.add(droneKey);
    knobIndex.name = 'Rear camera zoom dial index';
    knobIndex.position.set(1.991, 3.501, .232);
    const notch = new THREE.Mesh(new THREE.BoxGeometry(.006, .014, .004),
      new THREE.MeshBasicMaterial({ color: '#4a2c20' }));
    notch.position.y = .014;
    knobIndex.add(notch);
    model.add(knobIndex);
    knobIndex.rotation.x = -.68;
  }

  const camera = new THREE.PerspectiveCamera(61, width / height, .075, far);
  const cameraAim = new THREE.Vector3();
  const previousViewport = new THREE.Vector4();
  const previousScissor = new THREE.Vector4();

  function drawDisplay() {
    phosphorMode.value = !feedLabel && (night || !hasSignal) ? 1 : 0;
    context.clearRect(0, 0, width, height);
    if (__GAME__ && signalRows) {
      context.fillStyle = '#102720';
      context.fillRect(0, 0, width, height);
      context.textAlign = 'left';
      context.font = 'bold 14px monospace';
      context.fillStyle = '#efbe78';
      context.fillText('05 / RECEIVED SIGNAL', 12, 17);
      context.font = '13px monospace';
      context.fillStyle = '#dbebc6';
      for (const [index, line] of signalRows.entries()) context.fillText(line, 12, 34 + index * (labArchive ? 13 : 16), 296);
      if (labArchive) {
        context.fillStyle = '#294238';
        context.fillRect(9, archiveRow, 302, archiveBottom - archiveRow);
        context.fillStyle = '#efbe78';
        context.font = 'bold 12px monospace';
        context.fillText('LAB 7  /  LAST TRANSMISSION  ›', 15, 162, 290);
      }
      map.needsUpdate = true;
      return;
    }
    if (__GAME__ && objectiveRows) {
      context.fillStyle = '#102720';
      context.fillRect(0, 0, width, height);
      context.textAlign = 'left';
      if (landingBrief) {
        const positions = [22, 42, 68, 87, 113, 138, 157];
        for (const [i, line] of objectiveRows.entries()) {
          const highlight = i < 2 || i === 4;
          context.font = highlight ? 'bold 15px monospace' : '15px monospace';
          context.fillStyle = highlight ? '#efbe78' : '#dbebc6';
          context.fillText(line, 12, positions[i], 296);
        }
        map.needsUpdate = true;
        return;
      }
      context.font = 'bold 14px monospace';
      context.fillStyle = '#efbe78';
      context.fillText('04 / SURVEY ORDERS', 12, 20);
      if (!reportAction && objectiveRows[3]) context.fillText('CONTROL  /  RELAY', 12, 107);
      context.font = '15px monospace';
      context.fillStyle = '#dbebc6';
      const positions = [43, 62, 81, 130, 149];
      for (const [index, line] of objectiveRows.entries()) {
        if (reportAction && index >= 3) break;
        context.fillText(line, 12, positions[index], 296);
      }
      if (reportAction) {
        context.fillStyle = '#294238';
        context.fillRect(9, archiveRow - 20, 302, archiveBottom - archiveRow + 20);
        context.fillStyle = '#efbe78';
        context.font = 'bold 14px monospace';
        context.fillText(reportAction.toUpperCase() + '  ›', 15, 152, 290);
      }
      map.needsUpdate = true;
      return;
    }
    if (__GAME__ && statusRows) {
      context.fillStyle = '#11231d';
      context.fillRect(0, 0, width, height);
      context.fillStyle = '#c9e0b3';
      context.font = 'bold 15px monospace';
      context.fillText('03 / SYSTEM STATUS', 12, 23);
      if (statusRows.length === 0) {
        context.fillStyle = '#a6c497';
        context.fillText('ALL SYSTEMS NOMINAL', 12, 58);
      }
      for (const [index, id] of statusRows.entries()) {
        const row = firstStatusRow + index * statusRowStep;
        const { location, fault } = repairLocations[id];
        context.fillStyle = '#294238';
        context.fillRect(9, row, 302, statusRowHeight);
        context.fillStyle = '#edc288';
        context.font = 'bold 12px monospace';
        context.fillText(fault.toUpperCase(), 15, row + 14);
        context.fillStyle = '#c9e0b3';
        context.font = '11px monospace';
        context.textAlign = 'right';
        context.fillText(location.toUpperCase() + '  ›', 302, row + 14);
        context.textAlign = 'left';
      }
      map.needsUpdate = true;
      return;
    }
    const phosphor = night && !feedLabel ? '#bff8c5' : '#fff1ce';
    context.font = 'bold 11px monospace';
    context.fillStyle = 'rgba(19,17,15,.77)';
    context.fillRect(7, 7, 94, 17);
    context.fillStyle = phosphor;
    context.fillText(feedLabel ? '02 · SURVEY' : '01 · REAR', 12, 19);
    const mode = feedLabel || (hasSignal ? (night ? 'NIGHT' : 'COLOR') : 'STANDBY');
    const labelWidth = context.measureText(mode).width + 12;
    context.fillStyle = 'rgba(19,17,15,.77)';
    context.fillRect(width - labelWidth - 7, 7, labelWidth, 17);
    context.fillStyle = phosphor;
    context.fillText(mode, width - labelWidth - 1, 19);
    if (far > 210 && hasSignal && !feedLabel) {
      context.fillStyle = 'rgba(19,17,15,.70)';
      context.fillRect(width - 43, height - 22, 36, 15);
      context.fillStyle = phosphor;
      context.fillText(zoom + '×', width - 38, height - 11);
    }
    context.strokeStyle = phosphor;
    context.globalAlpha = .48;
    context.beginPath();
    context.moveTo(width / 2 - 6, height / 2);
    context.lineTo(width / 2 + 6, height / 2);
    context.moveTo(width / 2, height / 2 - 6);
    context.lineTo(width / 2, height / 2 + 6);
    context.stroke();
    context.globalAlpha = 1;
    map.needsUpdate = true;
  }

  // Project past the turbine lip so just the end of the plume enters the frame.
  function refresh(feed?: { camera: THREE.Camera; craft: THREE.Object3D; label: string }) {
    if (!feed) {
      camera.position.copy(model.localToWorld(cameraAim.set(pickup.x + .43, pickup.y, pickup.z)));
      camera.lookAt(model.localToWorld(cameraAim.set(pickup.x + 16, pickup.y - 2.85, pickup.z - .18)));
    }
    const previousTarget = renderer.getRenderTarget();
    renderer.getViewport(previousViewport);
    renderer.getScissor(previousScissor);
    const scissorTest = renderer.getScissorTest();
    const previousAutoShadow = renderer.shadowMap.autoUpdate;
    const previousPendingShadow = renderer.shadowMap.needsUpdate;
    const previousVisibility = screen.visible;
    const craftVisibility = feed?.craft.visible;
    try {
      screen.visible = false;
      if (feed) feed.craft.visible = false;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, feed?.camera ?? camera);
      const label = feed?.label ?? '';
      if (!hasSignal || feedLabel !== label) {
        feedLabel = label;
        hasSignal = true;
        drawDisplay();
      }
    } finally {
      renderer.setRenderTarget(previousTarget);
      renderer.setViewport(previousViewport);
      renderer.setScissor(previousScissor);
      renderer.setScissorTest(scissorTest);
      renderer.shadowMap.autoUpdate = previousAutoShadow;
      renderer.shadowMap.needsUpdate = previousPendingShadow;
      screen.visible = previousVisibility;
      if (feed) feed.craft.visible = craftVisibility!;
    }
  }

  drawDisplay();
  const projected = new THREE.Vector3();
  return {
    refresh,
    ...(__GAME__ ? {
      status(rows: readonly Fault[] | undefined, alerted: boolean, drone: boolean, time: number, reduced: boolean,
        orders?: readonly string[], brief = false, orderLight = 0, signal?: readonly string[], signalLight = 0, archived = false, report?: string) {
        const signature = signal ? 'signal/' + archived + '/' + signal.join('/') : orders ? orders.join('/') + (report ?? '') : rows ? rows.join('/') + '/' : '';
        if (statusSignature !== signature) {
          statusSignature = signature;
          statusRows = rows;
          objectiveRows = orders;
          signalRows = signal;
          labArchive = archived;
          reportAction = report;
          landingBrief = brief;
          drawDisplay();
        }
        selectors![0].cap.material.color.set(drone ? '#ffe6b6' : '#d0baa0');
        const ordersLamp = selectors![2].cap.material.color;
        if (orderLight) ordersLamp.set('#ffc788').multiplyScalar(orderLight);
        else ordersLamp.set(orders ? '#ffe6b6' : '#d0baa0');
        const signalLamp = selectors![3].cap.material.color;
        if (signalLight) signalLamp.set('#ffc788').multiplyScalar(signalLight);
        else signalLamp.set(signal ? '#ffe6b6' : '#d0baa0');
        const lamp = selectors![1].cap.material.color;
        if (alerted) lamp.set('#ffc788').multiplyScalar(reduced ? 1 : .82 + .18 * Math.cos(time * 3.7));
        else lamp.set(rows ? '#ffe6b6' : '#d0baa0');
      },
      selector(view: THREE.Camera, rect: DOMRect, event: PointerEvent) {
        view.updateMatrixWorld();
        const pad = event.pointerType === 'touch' ? 17 : 5;
        let label: NonNullable<typeof selectors>[number]['label'] | undefined;
        let distance = Infinity;
        let onKey = false;
        model.updateWorldMatrix(true, false);
        for (const { key, keyWidth, label: choice } of selectors!) {
          key.localToWorld(projected.set(-.0082, 0, 0)).project(view);
          if (Math.abs(projected.z) > 1) continue;
          const x = rect.left + (projected.x + 1) * rect.width / 2;
          const y = rect.top + (1 - projected.y) * rect.height / 2;
          key.localToWorld(projected.set(-.0082, .023, keyWidth / 2)).project(view);
          const halfWidth = Math.abs(rect.left + (projected.x + 1) * rect.width / 2 - x);
          const halfHeight = Math.abs(rect.top + (1 - projected.y) * rect.height / 2 - y);
          const dx = event.clientX - x;
          const dy = event.clientY - y;
          const squared = dx * dx + dy * dy;
          const inside = Math.abs(dx) <= halfWidth && Math.abs(dy) <= halfHeight;
          if (Math.abs(dx) > halfWidth + pad || Math.abs(dy) > halfHeight + pad ||
              (onKey && !inside) || (onKey === inside && squared >= distance)) continue;
          label = choice;
          distance = squared;
          onKey = inside;
        }
        return label;
      },
      labSignal(ray: THREE.Raycaster) {
        if (!signalRows || !labArchive) return false;
        const uv = ray.intersectObject(screen, false)[0]?.uv;
        if (!uv) return false;
        const x = uv.x * width;
        const y = (1 - uv.y) * height;
        return x >= 9 && x <= 311 && y >= archiveRow && y <= archiveBottom;
      },
      reportAction(ray: THREE.Raycaster) {
        if (!objectiveRows || !reportAction) return false;
        const uv = ray.intersectObject(screen, false)[0]?.uv;
        if (!uv) return false;
        const x = uv.x * width;
        const y = (1 - uv.y) * height;
        return x >= 9 && x <= 311 && y >= archiveRow - 20 && y <= archiveBottom;
      },
      statusFault(ray: THREE.Raycaster) {
        if (!statusRows) return;
        const uv = ray.intersectObject(screen, false)[0]?.uv;
        if (!uv || uv.x * width < 9 || uv.x * width > 311) return;
        const y = (1 - uv.y) * height - firstStatusRow;
        return y >= 0 && y % statusRowStep <= statusRowHeight ? statusRows[Math.floor(y / statusRowStep)] : undefined;
      },
    } : {}),
    inView(view: THREE.Camera) {
      view.updateMatrixWorld();
      screen.getWorldPosition(projected).project(view);
      return Math.abs(projected.x) < 1.15 && Math.abs(projected.y) < 1.15 && Math.abs(projected.z) <= 1;
    },
    setNight(enabled: boolean) {
      if (night === enabled) return;
      night = enabled;
      if (__GAME__) {
        selectors!.find(key => key.label === 'Color')!.cap.material.color.set(enabled ? '#afbaac' : '#ffffff');
        selectors!.find(key => key.label === 'Night')!.cap.material.color.set(enabled ? '#ffffff' : '#b8a999');
      }
      drawDisplay();
    },
    setZoom(value: number) {
      zoom = THREE.MathUtils.clamp(value, 1, 2);
      drawDisplay();
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
      knobIndex.rotation.x = (zoom - 1.5) * 1.36;
    },
  };
}

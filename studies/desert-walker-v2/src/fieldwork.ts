import * as THREE from 'three';
import { chapterFor, nearestWell, sites, type SiteId, type WellId } from './chapter';
import { condition, fault, repair } from './condition';
import { collectHarvest, harvestRemaining, ripe, vatTotals } from './harvest';
import type { Action, Module, Voyage } from './voyage';
import './fieldwork.css';

const paperSites = ['pump', 'hollow', 'archive', 'oasis', 'ridge'] as const;
const fieldReach = 4.5;
const restSeconds = 35;

type Access = {
  harvestTarget?(): WellId | undefined;
  markWaypoint(point: { x: number; z: number; name: string; wellId: WellId }): boolean;
  openBunkResonance(): void;
  tap?(): void;
};

function element<K extends keyof HTMLElementTagNameMap>(tag: K, caption?: string) {
  const node = document.createElement(tag);
  if (caption) node.textContent = caption;
  return node;
}

function button(id: string, label: string, run: () => void) {
  const node = element('button', label);
  node.type = 'button';
  node.id = id;
  node.onclick = run;
  return node;
}

function mountCabinHardware(model: THREE.Object3D) {
  const steel = new THREE.MeshStandardMaterial({ color: '#302b25', roughness: .68, metalness: .38 });
  const rim = new THREE.MeshStandardMaterial({ color: '#a78258', roughness: .48, metalness: .53 });
  const basin = new THREE.Group();
  basin.name = 'Harvester and collection vats';
  basin.position.set(1.73, 3.08, -.89);
  basin.visible = false;
  model.add(basin);

  function part(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) {
    const obj = new THREE.Mesh(geometry, material);
    obj.position.set(x, y, z);
    parent.add(obj);
    return obj;
  }
  part(basin, new THREE.BoxGeometry(.50, .046, .245), steel, 0, -.024, 0);
  const samples = (['flower', 'worm'] as const).map((material, index) => {
    const x = index === 0 ? -.128 : .128;
    const color = index === 0 ? '#9b2831' : '#201e23';
    const shell = new THREE.MeshStandardMaterial({ color: '#a4a49a', roughness: .28, transparent: true, opacity: .33, depthWrite: false });
    part(basin, new THREE.CylinderGeometry(.097, .097, .28, 14, 1, true), shell, x, .142, 0).renderOrder = 3;
    for (const y of [.007, .278]) {
      part(basin, new THREE.CylinderGeometry(.113, .113, .027, 14), rim, x, y, 0);
    }
    part(basin, new THREE.CylinderGeometry(.016, .016, .062, 9), steel, x, .315, 0);
    const fluid = part(basin, new THREE.CylinderGeometry(.088, .088, .22, 14), new THREE.MeshStandardMaterial({ color, roughness: .34 }), x, .104, 0);
    const ribbon = part(basin, new THREE.TorusGeometry(.068, .009, 5, 20, Math.PI * 1.5),
      new THREE.MeshBasicMaterial({ color: index === 0 ? '#dc7480' : '#92938c' }), x, .210, 0);
    ribbon.rotation.x = Math.PI / 2;

    // A mechanical totalizer faces the aisle.
    const plate = document.createElement('canvas');
    plate.width = 128;
    plate.height = 48;
    const ink = plate.getContext('2d')!;
    const texture = new THREE.CanvasTexture(plate);
    texture.colorSpace = THREE.SRGBColorSpace;
    part(basin, new THREE.PlaneGeometry(.169, .058), new THREE.MeshBasicMaterial({ map: texture }), x, .032, .104);
    let previous = -1;
    return (count: number, agitation: number, time: number) => {
      fluid.visible = count > 0;
      fluid.scale.y = .74 + agitation * .22;
      ribbon.visible = count > 0 && agitation > 0;
      ribbon.rotateZ(agitation * .013);
      ribbon.scale.setScalar(.90 + Math.sin(time * 7) * .11);
      if (count === previous) return;
      previous = count;
      ink.fillStyle = '#262119';
      ink.fillRect(0, 0, 128, 48);
      ink.fillStyle = '#e5bd87';
      const countText = String(count).padStart(3, '0');
      ink.font = `bold ${countText.length > 8 ? 12 : 23}px monospace`;
      ink.textAlign = 'center';
      ink.fillText(countText, 64, 24, 120);
      ink.font = '12px monospace';
      ink.fillText(material === 'flower' ? 'RED' : 'BLACK', 64, 41);
      texture.needsUpdate = true;
    };
  });

  const mount = new THREE.Group();
  mount.name = 'Resonance bunk dock';
  mount.position.set(1.57, 3.06, .41);
  model.add(mount);
  part(mount, new THREE.BoxGeometry(.213, .05, .147), steel, 0, 0, 0);
  const handset = part(mount, new THREE.BoxGeometry(.164, .038, .115),
    new THREE.MeshStandardMaterial({ color: '#735a3e', roughness: .64, metalness: .28 }), 0, .035, 0);
  handset.name = 'Resonance handset';
  part(mount, new THREE.BoxGeometry(.092, .002, .057),
    new THREE.MeshBasicMaterial({ color: '#365e58' }), -.014, .055, 0);
  for (const x of [.043, .068]) {
    part(mount, new THREE.CylinderGeometry(.008, .008, .004, 7), rim, x, .055, .02);
  }
  const carrier = model.getObjectByName('Survey drone');
  const scoop = new THREE.Group();
  scoop.name = 'Folding drone harvester';
  scoop.position.set(.34, .099, 0);
  scoop.visible = false;
  carrier?.add(scoop);
  part(scoop, new THREE.BoxGeometry(.112, .082, .230), steel, 0, .015, 0);
  part(scoop, new THREE.CylinderGeometry(.031, .031, .255, 8).rotateX(Math.PI / 2), rim, .056, .002, 0);
  for (const z of [-.073, .073]) {
    const edge = part(scoop, new THREE.BoxGeometry(.089, .025, .026), rim, .089, -.010, z);
    edge.rotation.z = -.29;
  }
  return { basin, mount, samples, scoop };
}

export function createFieldwork(ctx: Voyage, access: Access): Module {
  const { canvas, model, scene, camera } = ctx;
  const { basin, mount, samples, scoop } = mountCabinHardware(model);
  const world = new THREE.Vector3();
  const status = element('output');
  status.id = 'fieldwork-status';
  status.setAttribute('role', 'status');
  let statusAt = 0;
  let churned: 'flower' | 'worm' | undefined;
  let churnAt = -Infinity;
  let scoopAt = -Infinity;
  let restAt: number | undefined;
  let lastTickAt = -Infinity;
  let lastRest = -1;
  let lastPaper: SiteId | undefined;
  let refreshVats = false;
  let vatReadout: Record<'flower' | 'worm', HTMLElement> | undefined;
  let lastVatTotals: ReturnType<typeof vatTotals> | undefined;
  let lastStatus = '';

  const read = button('field-paper', 'Read field paper', () => { if (lastPaper) readPaper(lastPaper); });
  const tool = button('field-tool', 'Inspect harvester', inspectTool);
  const bunk = button('bunk-recovery', 'Recovery', recover);
  const flight = button('drone-harvest', 'Inspect well', inspectWell);
  const controls = element('div');
  controls.id = 'fieldwork-actions';
  controls.append(status, read, tool, bunk);
  canvas.parentElement!.append(controls);
  document.querySelector('.drone-command')!.append(flight);
  const papers = paperSites.map(id => ({ id, anchor: scene.getObjectByName('Field paper ' + id) }));
  const harvester = scene.getObjectByName('Field harvester');

  function message(value: string) {
    status.textContent = value;
    statusAt = ctx.time + 4;
  }

  function reach(anchor?: THREE.Object3D) {
    if (!anchor) return false;
    anchor.getWorldPosition(world);
    return camera.position.distanceToSquared(world) <= fieldReach ** 2;
  }

  function selectPaper() {
    if (canvas.dataset.camera !== 'outside' || canvas.dataset.droneRemote || ctx.drive !== 'parked') return;
    return papers.find(paper => reach(paper.anchor))?.id;
  }

  function toolInReach() {
    return canvas.dataset.camera === 'outside' && !canvas.dataset.droneRemote &&
      ctx.drive === 'parked' && !ctx.fieldLog?.chapter?.harvester && reach(harvester);
  }

  function readPaper(id: SiteId) {
    const log = ctx.fieldLog;
    if (!log || selectPaper() !== id) return;
    const site = sites[id];
    if (id === 'pump' || id === 'oasis') access.tap?.();
    const chapter = chapterFor(log);
    const page = element('article');
    page.className = 'field-note-sheet';
    page.append(element('small', site.name), element('p', site.note));
    const filed = chapter.papers.includes(id);
    const file = button('file-field-paper', filed ? 'Filed on the clipboard' : 'File on clipboard', () => {
      if (ctx.drive !== 'parked' || selectPaper() !== id || chapter.papers.includes(id)) return;
      chapter.papers.push(id);
      if (!chapter.visited.includes(id)) chapter.visited.push(id);
      (chapter.paperTimes ??= {})[id] = log.journeySeconds ?? 0;
      message(id === 'oasis' ? 'Sirocco intake log filed. Survey complete.' : site.lead ? 'Paper filed. New bearing on the clipboard.' : 'Paper filed on the clipboard.');
      ctx.close();
    });
    file.disabled = filed;
    page.append(file);
    ctx.panel(id === 'oasis' ? 'Sirocco intake log' : site.name + ' field paper', page);
  }

  function inspectTool() {
    if (!toolInReach()) return;
    const view = element('div');
    view.className = 'field-equipment';
    const take = button('take-field-harvester', 'Fit harvester to drone', () => {
      if (!toolInReach() || !ctx.fieldLog) return;
      chapterFor(ctx.fieldLog).harvester = true;
      if (harvester) harvester.visible = false;
      ctx.close();
      message('Harvester fitted. Both collection vats are mounted.');
    });
    view.append(element('p', 'A folding scoop, two return lines and the two collection vats. The coupling fits the survey drone.'), take);
    ctx.panel('Field harvester', view);
  }

  function target() {
    if (!ctx.fieldLog?.chapter?.harvester || ctx.drive !== 'parked' || canvas.inert ||
      (canvas.dataset.camera !== 'monitor' && !canvas.dataset.droneRemote)) return;
    return access.harvestTarget?.();
  }

  function nearLaunch() {
    if (!ctx.fieldLog?.chapter?.harvester || ctx.drive !== 'parked' || canvas.dataset.droneLock) return;
    if (canvas.dataset.camera !== 'monitor' && !canvas.dataset.droneRemote) return;
    const id = nearestWell(ctx.pose.x, ctx.pose.z);
    const well = sites[id];
    if (Math.hypot(ctx.pose.x - well.x, ctx.pose.z - well.z) <= well.radius + 4) return id;
  }

  function showVats() {
    const view = element('dl');
    view.className = 'field-vats';
    const flower = element('dd');
    const worm = element('dd');
    flower.id = 'vat-flower';
    worm.id = 'vat-worm';
    view.append(element('dt', 'Red vat'), flower, element('dt', 'Black vat'), worm);
    ctx.panel('Collection vats', view);
    vatReadout = { flower, worm };
    lastVatTotals = undefined;
    updateVatReadout(vatTotals(ctx.fieldLog));
  }

  function updateVatReadout(totals: ReturnType<typeof vatTotals>) {
    if (!vatReadout) return;
    for (const material of ['flower', 'worm'] as const) {
      const loads = totals[material];
      if (loads !== lastVatTotals?.[material]) {
        vatReadout[material].textContent = loads.toLocaleString() + (loads === 1 ? ' load available' : ' loads available');
      }
    }
    lastVatTotals = totals;
  }

  function inspectWell() {
    const id = target() ?? nearLaunch();
    const log = ctx.fieldLog;
    if (!id || !log) return;
    const well = sites[id];
    const view = element('div');
    view.className = 'field-equipment';
    const remain = harvestRemaining(log, id);
    const detail = element('p', remain > 0
      ? 'The stain remains. The organisms are regrowing.'
      : target() === id ? 'The harvester can take one load from this well.'
        : 'Launch the survey drone over the well to lower the harvester.');
    const mark = button('mark-harvest-well', 'Mark here', () => {
      if (access.markWaypoint({ x: well.x, z: well.z, name: well.name, wellId: id })) return;
      detail.textContent = 'The clipboard has no space for another pin.';
    });
    const harvest = button('collect-harvest', 'Harvest', () => {
      if (target() !== id || !collectHarvest(log, id)) return;
      churnAt = scoopAt = ctx.time;
      churned = well.kind;
      refreshVats = true;
      detail.textContent = well.kind === 'flower' ? 'Load transferred to the red vat.' : 'Load transferred to the black vat.';
      harvest.hidden = true;
      mark.focus({ preventScroll: true });
      message(detail.textContent);
      ctx.render();
    });
    harvest.hidden = remain > 0 || target() !== id;
    view.append(detail, harvest, mark);
    ctx.panel(well.name, view);
  }

  function inBunk() {
    return canvas.dataset.camera === 'bunk';
  }

  function canRest() {
    return inBunk() && ctx.drive === 'parked' && fault(ctx.fieldLog, 'health');
  }

  function recover() {
    if (!inBunk()) return;
    if (!canRest()) return access.openBunkResonance();
    const view = element('div');
    view.className = 'field-equipment';
    view.append(element('p', 'Clear the exposure with the handset, or stay on the bunk and let it pass.'),
      button('bunk-resonance', 'Use Resonance', access.openBunkResonance),
      button('bunk-rest', 'Rest on bunk', () => {
        if (!canRest()) return;
        restAt = ctx.time;
        lastRest = -1;
        ctx.close();
        message('Resting on bunk.');
      }));
    ctx.panel('Bunk recovery', view);
  }

  function update() {
    lastPaper = selectPaper();
    read.hidden = lastPaper === undefined;
    tool.hidden = !toolInReach();
    const log = ctx.fieldLog;
    const fitted = !!log?.chapter?.harvester;
    basin.visible = scoop.visible = fitted;
    if (fitted) {
      const sinceHarvest = ctx.time - scoopAt;
      scoop.rotation.z = !ctx.reduced && sinceHarvest < 2.8 ? -.62 * Math.sin(sinceHarvest * Math.PI / 2.8) : 0;
    }
    if (harvester && harvester.visible === fitted) harvester.visible = !fitted;
    const panel = flight.closest<HTMLElement>('#drone-panel')!;
    const id = fitted && !panel.hidden ? target() ?? nearLaunch() : undefined;
    flight.hidden = !id;
    if (id) {
      const label = ripe(log, id) ? target() === id ? 'Harvest well' : 'Inspect well' : 'Well regrowing';
      if (label !== lastStatus) {
        flight.textContent = label;
        lastStatus = label;
      }
    }
    if (fitted && (ctx.time - lastTickAt > .15 || refreshVats)) {
      lastTickAt = ctx.time;
      refreshVats = false;
      const totals = vatTotals(log);
      if (vatReadout?.flower.isConnected) updateVatReadout(totals);
      else vatReadout = undefined;
      const agitation = ctx.reduced ? 0 : Math.max(0, 1 - (ctx.time - churnAt) / 3);
      samples[0](totals.flower, churned === 'flower' ? agitation : 0, ctx.time);
      samples[1](totals.worm, churned === 'worm' ? agitation : 0, ctx.time);
    }
    bunk.hidden = !inBunk();
    bunk.disabled = ctx.drive === 'parking';
    const bunkLabel = canRest() ? 'Recovery' : 'Use Resonance';
    if (bunk.textContent !== bunkLabel) bunk.textContent = bunkLabel;
    if (restAt !== undefined && !canRest()) restAt = undefined;
    if (log && restAt !== undefined) {
      const remaining = Math.max(0, Math.ceil(restSeconds - (ctx.time - restAt)));
      if (remaining !== lastRest) {
        lastRest = remaining;
        if (remaining > 0) message('Resting · ' + remaining + ' s');
        else {
          repair(log, 'health');
          condition(log).exposure = 0;
          restAt = undefined;
          message('Exposure cleared.');
        }
      }
    }
    status.hidden = ctx.time >= statusAt;
  }

  const vatAction = { label: 'Inspect collection vats', run: showVats };
  const handset = { label: 'Use Resonance handset', run: access.openBunkResonance };
  function actions(): Action[] {
    const list: Action[] = [];
    const id = selectPaper();
    if (id) list.push({ label: 'Read field paper', run: () => readPaper(id) });
    if (toolInReach()) list.push({ label: 'Inspect harvester', run: inspectTool });
    if (canvas.dataset.camera === 'deck' && basin.visible && reach(basin)) list.push(vatAction);
    if (inBunk() && ctx.drive !== 'parking') list.push(handset);
    return list;
  }

  function hit(ray: THREE.Raycaster) {
    function pointsAt(object?: THREE.Object3D) {
      return object && ray.intersectObject(object, true).some(contact => contact.distance <= fieldReach);
    }
    if (canvas.dataset.camera === 'deck' && basin.visible && pointsAt(basin)) return vatAction;
    if (inBunk() && ctx.drive !== 'parking' && pointsAt(mount)) return handset;
    const id = selectPaper();
    if (id && pointsAt(papers.find(paper => paper.id === id)?.anchor)) return { label: 'Read field paper', run: () => readPaper(id) };
    if (toolInReach() && pointsAt(harvester)) return { label: 'Inspect harvester', run: inspectTool };
  }
  return { actions, hit, update };
}

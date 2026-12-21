import * as THREE from 'three';
import { sites } from './chapter';
import { cultureBatchSteps, isPropagationEnabled, maxCultureContacts, plantContact, type CultureContact } from './culture';
import { WRECK, type FieldLog } from './discovery';
import { heightAt } from './terrain';

type Print = Omit<CultureContact, 'at'>;
type TrailSurface = { sample(x: number, z: number): number; revision(): number };

function createBatch(parent: THREE.Object3D, material: THREE.MeshBasicMaterial, firstContact: number, discarded: number) {
  const ring = 20;
  const leaves = 122;
  const stride = ring * 3 + leaves * 6;
  const size = cultureBatchSteps * stride;
  const positions = new THREE.BufferAttribute(new Float32Array(size * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const colors = new THREE.BufferAttribute(new Float32Array(size * 3), 3);
  const base = new Float32Array(size);
  const height = new Float32Array(size);
  const timing = new Float32Array(size);
  const ground = ['#3a5c22', '#4d6f28', '#537024', '#607634'].map(c => new THREE.Color(c));
  const tips = ['#83a74a', '#9db851', '#b4c96a', '#668d34'].map(c => new THREE.Color(c));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', colors);
  geometry.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = firstContact ? 'Propagation · tread seedlings ' + (firstContact + 1) : 'First culture · tread seedlings';
  mesh.visible = false;
  parent.add(mesh);
  const bounds = new THREE.Box3();
  const point = new THREE.Vector3();
  geometry.boundingSphere = new THREE.Sphere();
  let built = 0;
  let settled = 0;
  let lastVisible = 0;

  function sow(print: CultureContact, slot: number) {
    let offset = slot * stride;
    const { worldX, worldZ, yaw } = print;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    let seed = Math.imul(discarded + firstContact + slot + 1, 5633);
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const edge = Array.from({length: ring}, () => .76 + .24 * rand());
    const xRadius = 1.38 + .26 * rand(), zRadius = .71 + .17 * rand();

    function vertex(x: number, z: number, rise: number, wait: number, tint: THREE.Color) {
      const px = worldX + x * c + z * s;
      const pz = worldZ - x * s + z * c;
      const y = heightAt(px, pz) + slot * .0007;
      positions.setXYZ(offset, px, y - .12, pz);
      colors.setXYZ(offset, tint.r, tint.g, tint.b);
      base[offset] = y;
      height[offset] = rise;
      timing[offset++] = wait;
      bounds.expandByPoint(point.set(px, y + rise, pz));
    }

    for (let j = 0; j < ring; j++) {
      vertex(0, 0, .051, .2, ground[j % 3]);
      for (let k = j; k <= j + 1; k++) {
        const a = k * Math.PI * 2 / ring;
        const r = edge[k % ring];
        vertex(Math.cos(a) * r * xRadius, Math.sin(a) * r * zRadius, .024, .7, ground[k % 4]);
      }
    }
    for (let j = 0; j < leaves; j++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * (.72 + edge[Math.floor(a * ring / (Math.PI * 2))] * .32);
      const x = Math.cos(a) * r * xRadius, z = Math.sin(a) * r * zRadius;
      const direction = rand() * Math.PI * 2;
      const dx = Math.cos(direction), dz = Math.sin(direction);
      const wait = r * .52 + rand() * .34;
      const h = .09 + rand() ** 1.7 * .26;
      const width = .035 + .041 * rand();
      const bend = .055 + .17 * rand();
      const dark = ground[j % 4], light = tips[j % 4];
      for (const side of [-1, 1]) {
        vertex(x, z, .025, wait, dark);
        vertex(x + dx * bend * .45 + side * dz * width,
          z + dz * bend * .45 - side * dx * width, h * .67, wait, light);
        vertex(x + dx * bend, z + dz * bend, h, wait, side > 0 ? light : tips[(j + 3) % 4]);
      }
    }
  }

  return {
    dispose() {
      parent.remove(mesh);
      geometry.dispose();
    },
    update(trail: CultureContact[], now: number, reduced: boolean) {
      const count = Math.min(cultureBatchSteps, trail.length - firstContact);
      if (settled >= count) return;
      if (built < count) {
        for (; built < count; built++) sow(trail[firstContact + built], built);
        colors.needsUpdate = true;
        bounds.getBoundingSphere(geometry.boundingSphere!);
        geometry.boundingSphere!.radius += .2;
      }
      let visible = lastVisible;
      const first = settled;
      for (let i = settled; i < built; i++) {
        const age = reduced ? 3.3 : now - trail[firstContact + i].at;
        if (age <= .9) break;
        const start = i * stride;
        for (let j = start; j < start + stride; j++) {
          const progress = THREE.MathUtils.smoothstep(age, .9 + timing[j], 2.35 + timing[j]);
          positions.setY(j, base[j] - .12 + (.12 + height[j]) * progress);
        }
        visible = i + 1;
        if (age >= 3.25 && i === settled) settled++;
      }
      if (visible > first) {
        positions.clearUpdateRanges();
        positions.addUpdateRange(first * stride * 3, (visible - first) * stride * 3);
        positions.needsUpdate = true;
        geometry.setDrawRange(0, visible * stride);
        mesh.visible = visible > 0;
        lastVisible = visible;
      }
    },
  };
}

// The distant trail uses one indexed mesh, with smaller tufts and a colored
// footprint at each contact. Its vertices follow the coarser visible dune mesh.
function createDistantTrail(parent: THREE.Object3D, material: THREE.MeshBasicMaterial, surface?: TrailSurface) {
  const ring = 8;
  const tufts = 4;
  const stride = 1 + ring + tufts * 3;
  const capacity = maxCultureContacts * stride;
  const positions = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const colors = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const indices = new THREE.BufferAttribute(new Uint16Array(maxCultureContacts * (ring + tufts) * 3), 1)
    .setUsage(THREE.DynamicDrawUsage);
  const lift = new Float32Array(capacity);
  const soil = new THREE.Color('#4a6927');
  const edge = new THREE.Color('#536f2a');
  const leaf = new THREE.Color('#759640');
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', colors);
  geometry.setIndex(indices);
  geometry.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Propagation · distant carpet';
  mesh.visible = false;
  parent.add(mesh);
  const bounds = new THREE.Box3();
  const point = new THREE.Vector3();
  geometry.boundingSphere = new THREE.Sphere();
  let built = 0;
  let grown = 0;
  let lastRevision = -1;

  function sow({ worldX, worldZ, yaw }: CultureContact, index: number) {
    let offset = index * stride;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const wiggle = Math.sin(worldX * 1.52 + worldZ * .88);
    function vertex(x: number, z: number, rise: number, tint: THREE.Color) {
      positions.setXYZ(offset, worldX + x * c + z * s, 0, worldZ - x * s + z * c);
      colors.setXYZ(offset, tint.r, tint.g, tint.b);
      lift[offset++] = rise;
    }
    vertex(0, 0, .075, soil);
    for (let j = 0; j < ring; j++) {
      const angle = j * Math.PI * 2 / ring;
      const r = .91 + .09 * Math.sin(j * 2.4 + wiggle);
      vertex(Math.cos(angle) * r * (1.53 + .12 * wiggle), Math.sin(angle) * r * .87, .045, edge);
    }
    for (let j = 0; j < tufts; j++) {
      const angle = (j + wiggle * .35) * Math.PI * 2 / tufts;
      const x = Math.cos(angle) * .78, z = Math.sin(angle) * .43;
      vertex(x - .25, z, .05, soil);
      vertex(x + .25, z, .05, edge);
      vertex(x + .09 * wiggle, z + .21, .16 + .04 * Math.sin(angle), leaf);
    }
  }

  function replaceIndices(detailed: ReadonlyMap<number, unknown>) {
    const data = indices.array;
    let offset = 0;
    for (let i = 0; i < grown; i++) {
      if (detailed.has(i - i % cultureBatchSteps)) continue;
      const base = i * stride;
      for (let j = 0; j < ring; j++) {
        data[offset++] = base;
        data[offset++] = base + 1 + j;
        data[offset++] = base + 1 + (j + 1) % ring;
      }
      for (let j = base + 1 + ring; j < base + stride; j += 3) {
        data[offset++] = j;
        data[offset++] = j + 1;
        data[offset++] = j + 2;
      }
    }
    indices.clearUpdateRanges();
    if (offset) {
      indices.addUpdateRange(0, offset);
      indices.needsUpdate = true;
    }
    geometry.setDrawRange(0, offset);
    mesh.visible = offset > 0;
  }

  return {
    dispose() {
      parent.remove(mesh);
      geometry.dispose();
    },
    update(trail: CultureContact[], now: number, reduced: boolean, detailed: ReadonlyMap<number, unknown>, selectionChanged: boolean) {
      const oldGrown = grown;
      while (grown < trail.length && (reduced || now - trail[grown].at > .9)) grown++;
      const oldBuilt = built;
      for (; built < grown; built++) sow(trail[built], built);
      if (oldBuilt < built) {
        colors.clearUpdateRanges();
        colors.addUpdateRange(oldBuilt * stride * 3, (built - oldBuilt) * stride * 3);
        colors.needsUpdate = true;
      }
      const revision = surface?.revision() ?? 0;
      if (revision !== lastRevision || built !== oldBuilt) {
        const first = revision === lastRevision ? oldBuilt * stride : 0;
        const end = built * stride;
        if (first === 0) bounds.makeEmpty();
        for (let j = first; j < end; j++) {
          const x = positions.getX(j), z = positions.getZ(j);
          const y = (surface?.sample(x, z) ?? heightAt(x, z)) + lift[j];
          positions.setY(j, y);
          bounds.expandByPoint(point.set(x, y, z));
        }
        positions.clearUpdateRanges();
        if (end > first) {
          positions.addUpdateRange(first * 3, (end - first) * 3);
          positions.needsUpdate = true;
          bounds.getBoundingSphere(geometry.boundingSphere!);
        }
        lastRevision = revision;
      }
      if (selectionChanged || oldGrown !== grown) replaceIndices(detailed);
    },
  };
}

export function createCultureTrail(parent: THREE.Object3D, log: FieldLog, surface?: TrailSurface) {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const batches = new Map<number, ReturnType<typeof createBatch>>();
  let lastX = Infinity;
  let lastZ = Infinity;
  let lastCount = 0;
  let lastDiscarded = 0;
  let previousCompact = false;
  let distant: ReturnType<typeof createDistantTrail> | undefined;

  return {
    stamp(print: Print) {
      if (!isPropagationEnabled(log)) return;
      const { worldX, worldZ, yaw } = print;
      const near = (p: { x: number; z: number }, radius: number) =>
        Math.hypot(worldX - p.x, worldZ - p.z) < radius;
      if (near(WRECK, 16) || Object.values(sites).some(p => near(p, p.radius + 2))) return;
      plantContact(log, { worldX, worldZ, yaw, at: log.journeySeconds ?? 0 });
    },
    update(x: number, z: number, reduced = false, night = 0, storm = 0, compact = false) {
      const trail = log.chapter?.culture?.trail;
      if (!trail?.length) return;
      const discarded = log.chapter?.culture?.discardedSteps ?? 0;
      const removed = discarded !== lastDiscarded || trail.length < lastCount;
      if (removed) {
        for (const batch of batches.values()) batch.dispose();
        batches.clear();
        distant?.dispose();
        distant = undefined;
      }
      let selectionChanged = removed;
      if (removed || compact !== previousCompact || trail.length !== lastCount || Math.hypot(x - lastX, z - lastZ) >= 6) {
        const near: { first: number; distance: number }[] = [];
        for (let first = 0; first < trail.length; first += cultureBatchSteps) {
          let distance = Infinity;
          const end = Math.min(first + cultureBatchSteps, trail.length);
          for (let i = first; i < end; i++) {
            const contact = trail[i];
            distance = Math.min(distance, Math.hypot(x - contact.worldX, z - contact.worldZ));
          }
          // Keep individual blades close to the floor's highest-resolution grid.
          if (distance <= (batches.has(first) ? 36 : 28)) near.push({ first, distance });
        }
        // Low-quality Graft renders nearby blades in one batch, with carpet filling every remaining contact.
        const wanted = near.sort((a, b) => a.distance - b.distance).slice(0, compact ? 1 : 6);
        for (const [first, batch] of batches) {
          if (wanted.some(section => section.first === first)) continue;
          batch.dispose();
          batches.delete(first);
          selectionChanged = true;
        }
        for (const { first } of wanted) {
          if (batches.has(first)) continue;
          batches.set(first, createBatch(parent, material, first, discarded));
          selectionChanged = true;
        }
        if (!distant && batches.size < Math.ceil(trail.length / cultureBatchSteps)) {
          distant = createDistantTrail(parent, material, surface);
          selectionChanged = true;
        }
        lastX = x;
        lastZ = z;
        lastCount = trail.length;
        lastDiscarded = discarded;
        previousCompact = compact;
      }
      const shade = 1 - storm * .31;
      material.color.setRGB((1 - night * .75) * shade, (1 - night * .59) * shade, (1 - night * .48) * shade);
      const now = log.journeySeconds ?? 0;
      for (const batch of batches.values()) batch.update(trail, now, reduced);
      distant?.update(trail, now, reduced, batches, selectionChanged);
    },
  };
}

import * as THREE from 'three';
import { sites } from './chapter';
import { cultureTrailSteps, plantContact, type CultureContact } from './culture';
import { WRECK, type FieldLog } from './discovery';
import { heightAt } from './terrain';

type Print = Omit<CultureContact, 'at'>;

function createBatch(parent: THREE.Object3D, material: THREE.MeshBasicMaterial, firstContact: number) {
  const ring = 20;
  const leaves = 122;
  const stride = ring * 3 + leaves * 6;
  const size = cultureTrailSteps * stride;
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
    let seed = Math.imul(firstContact + slot + 1, 5633);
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
      const count = Math.min(cultureTrailSteps, trail.length - firstContact);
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

export function createCultureTrail(parent: THREE.Object3D, log: FieldLog) {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const batches = new Map<number, ReturnType<typeof createBatch>>();
  let lastX = Infinity;
  let lastZ = Infinity;
  let lastCount = 0;

  return {
    stamp(print: Print) {
      const culture = log.chapter?.culture;
      if (!culture?.armed && !culture?.remaining) return;
      const { worldX, worldZ, yaw } = print;
      const near = (p: { x: number; z: number }, radius: number) =>
        Math.hypot(worldX - p.x, worldZ - p.z) < radius;
      if (near(WRECK, 16) || Object.values(sites).some(p => near(p, p.radius + 2))) return;
      plantContact(log, { worldX, worldZ, yaw, at: log.journeySeconds ?? 0 });
    },
    update(x: number, z: number, reduced = false, night = 0, storm = 0) {
      const trail = log.chapter?.culture?.trail;
      if (!trail?.length) return;
      if (trail.length !== lastCount || Math.hypot(x - lastX, z - lastZ) >= 6) {
        const near: { first: number; distance: number }[] = [];
        for (let first = 0; first < trail.length; first += cultureTrailSteps) {
          let distance = Infinity;
          const end = Math.min(first + cultureTrailSteps, trail.length);
          for (let i = first; i < end; i++) {
            const contact = trail[i];
            distance = Math.min(distance, Math.hypot(x - contact.worldX, z - contact.worldZ));
          }
          // Build only nearby sections and give the current ones room to stay resident.
          if (distance <= (batches.has(first) ? 130 : 118)) near.push({ first, distance });
        }
        const wanted = near.sort((a, b) => a.distance - b.distance).slice(0, 6);
        for (const [first, batch] of batches) {
          if (wanted.some(section => section.first === first)) continue;
          batch.dispose();
          batches.delete(first);
        }
        for (const { first } of wanted) {
          if (!batches.has(first)) batches.set(first, createBatch(parent, material, first));
        }
        lastX = x;
        lastZ = z;
        lastCount = trail.length;
      }
      const shade = 1 - storm * .31;
      material.color.setRGB((1 - night * .75) * shade, (1 - night * .59) * shade, (1 - night * .48) * shade);
      const now = log.journeySeconds ?? 0;
      for (const batch of batches.values()) batch.update(trail, now, reduced);
    },
  };
}

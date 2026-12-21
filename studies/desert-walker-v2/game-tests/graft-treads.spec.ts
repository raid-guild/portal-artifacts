import { expect, test } from '@playwright/test';
import { InstancedMesh, Matrix4, Scene } from 'three';
import { createGraftTreads } from '../src/graft-wake';

test('Graft treads shift with travel and upload only slots receiving new contacts', () => {
  const scene = new Scene();
  const treads = createGraftTreads(scene, true);
  const mesh = scene.getObjectByName('Shallow treads') as InstancedMesh;
  const buffer = mesh.instanceMatrix;
  const matrix = new Matrix4();
  const localX = (slot: number) => {
    mesh.getMatrixAt(slot, matrix);
    return matrix.elements[12];
  };

  treads.contact(4, 3, 20);
  treads.update(20);
  expect(mesh.count).toBe(1);
  expect(localX(0) + mesh.position.x).toBe(4);
  expect(buffer.updateRanges).toEqual([{ start: 0, count: 16 }]);

  buffer.clearUpdateRanges();
  const version = buffer.version;
  treads.update(22);
  treads.update(22);
  expect(buffer.version).toBe(version);
  expect(localX(0) + mesh.position.x).toBe(6);

  // Contacts can accrue while Heart view hides the exterior. Each slot
  // should upload once when the exterior returns, even after wraparound.
  for (let i = 1; i <= 120; i++) treads.contact(i, -3, 24);
  expect(buffer.version).toBe(version);
  treads.update(24);
  expect(mesh.count).toBe(60);
  expect(localX(0) + mesh.position.x).toBe(120);
  expect(buffer.version).toBe(version + 1);
  expect(buffer.updateRanges).toHaveLength(60);

  treads.reset();
  treads.update(0);
  expect(mesh.count).toBe(0);
  expect(buffer.updateRanges).toEqual([]);
  treads.contact(-4, 1, 0);
  treads.update(0);
  expect(localX(0)).toBe(-4);
  expect(buffer.updateRanges).toEqual([{ start: 0, count: 16 }]);
});

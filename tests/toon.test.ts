import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { paintModel, PALETTE_HEX, UNKNOWN_MATERIAL_HEX } from '../src/client/world/toon';

describe('toon.paintModel', () => {
  it('maps named Blender material slots to cartoon palette and applies overrides', () => {
    const root = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({ name: 'Body.001' });
    const trimMat = new THREE.MeshStandardMaterial({ name: 'Trim' });
    const typoMat = new THREE.MeshStandardMaterial({ name: 'NonExistentSlot' });

    const bodyMesh = new THREE.Mesh<THREE.BoxGeometry, THREE.Material>(new THREE.BoxGeometry(1, 1, 1), bodyMat);
    const trimMesh = new THREE.Mesh<THREE.BoxGeometry, THREE.Material>(new THREE.BoxGeometry(1, 1, 1), trimMat);
    const typoMesh = new THREE.Mesh<THREE.BoxGeometry, THREE.Material>(new THREE.BoxGeometry(1, 1, 1), typoMat);
    root.add(bodyMesh, trimMesh, typoMesh);

    paintModel(root, { Body: 0x6366f1 });

    expect(bodyMesh.material).toBeInstanceOf(THREE.MeshToonMaterial);
    expect((bodyMesh.material as THREE.MeshToonMaterial).color.getHex()).toBe(0x6366f1);
    expect((trimMesh.material as THREE.MeshToonMaterial).color.getHex()).toBe(PALETTE_HEX.Trim);
    expect((typoMesh.material as THREE.MeshToonMaterial).color.getHex()).toBe(UNKNOWN_MATERIAL_HEX);
  });
});

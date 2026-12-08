import * as THREE from 'three';
import type { PaletteMaterialName } from '../types/office';

let sharedGradientMap: THREE.DataTexture | null = null;

/**
 * 3-step luminance ramp with NearestFilter for crisp cartoon shading bands.
 */
export function getToonGradientMap(): THREE.DataTexture {
  if (sharedGradientMap) return sharedGradientMap;
  const pixels = new Uint8Array([
    98, 98, 98, 255,
    192, 192, 192, 255,
    255, 255, 255, 255,
  ]);
  sharedGradientMap = new THREE.DataTexture(pixels, 3, 1, THREE.RGBAFormat);
  sharedGradientMap.minFilter = THREE.NearestFilter;
  sharedGradientMap.magFilter = THREE.NearestFilter;
  sharedGradientMap.generateMipmaps = false;
  sharedGradientMap.needsUpdate = true;
  return sharedGradientMap;
}

export const PALETTE_HEX: Record<PaletteMaterialName, number> = {
  Body: 0x38bdf8,
  Trim: 0x1e293b,
  Chrome: 0xcbd5e1,
  DeskWood: 0xd4a373,
  DarkMetal: 0x334155,
  WallCream: 0xf1f5f9,
  WallAccent: 0xe2e8f0,
  FloorTile: 0xe5e7eb,
  RugTeal: 0x0f766e,
  LeafGreen: 0x22c55e,
  Terracotta: 0xea580c,
  FabricNavy: 0x1e3a8a,
  CushionCoral: 0xf97316,
  SkinWarm: 0xfdba74,
  ScreenFrame: 0x0f172a,
  Screen: 0x0b1120,
  Glow: 0x38bdf8,
  Whiteboard: 0xffffff,
};

/** Bright magenta diagnostic color when a .glb references an unknown material slot name */
export const UNKNOWN_MATERIAL_HEX = 0xff00ff;

const materialCache = new Map<string, THREE.MeshToonMaterial>();

export interface ToonMaterialOptions {
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
}

export function toon(
  color: THREE.ColorRepresentation,
  opts: ToonMaterialOptions = {},
): THREE.MeshToonMaterial {
  const c = new THREE.Color(color);
  const em = opts.emissive !== undefined ? new THREE.Color(opts.emissive).getHexString() : '';
  const key = `${c.getHexString()}|${em}|${opts.emissiveIntensity ?? 1}|${opts.opacity ?? 1}|${opts.side ?? THREE.FrontSide}`;
  const cached = materialCache.get(key);
  if (cached) return cached;

  const mat = toonUnique(c, opts);
  materialCache.set(key, mat);
  return mat;
}

export function toonUnique(
  color: THREE.ColorRepresentation,
  opts: ToonMaterialOptions = {},
): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonGradientMap(),
    side: opts.side ?? THREE.FrontSide,
  });
  if (opts.emissive !== undefined) {
    mat.emissive = new THREE.Color(opts.emissive);
    mat.emissiveIntensity = opts.emissiveIntensity ?? 0.6;
  }
  if (opts.transparent || (opts.opacity ?? 1) < 1) {
    mat.transparent = true;
    mat.opacity = opts.opacity ?? 1;
  }
  return mat;
}

export function palette(
  name: PaletteMaterialName,
  opts: ToonMaterialOptions = {},
): THREE.MeshToonMaterial {
  return toon(PALETTE_HEX[name], opts);
}

/**
 * Walks a loaded .glb scene graph and replaces standard materials by their Blender slot name
 * using our unified cartoon palette (plus optional per-instance color overrides).
 * Unknown material names turn bright magenta so script authors spot typos immediately.
 */
export function paintModel(
  root: THREE.Object3D,
  overrides: Partial<Record<PaletteMaterialName, number>> = {},
): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    const applySlot = (orig: THREE.Material): THREE.Material => {
      const rawName = (orig.name || '').split('.')[0] as PaletteMaterialName;
      const overrideHex = overrides[rawName];
      const baseHex = overrideHex ?? PALETTE_HEX[rawName];

      if (baseHex === undefined) {
        return toon(UNKNOWN_MATERIAL_HEX);
      }

      if (rawName === 'Glow') {
        const glowMat = toonUnique(baseHex, {
          emissive: baseHex,
          emissiveIntensity: 0.75,
        });
        glowMat.name = 'Glow';
        return glowMat;
      }

      if (rawName === 'Screen') {
        const screenMat = new THREE.MeshBasicMaterial({ color: baseHex });
        screenMat.name = 'Screen';
        return screenMat;
      }

      const painted = toon(baseHex);
      return painted;
    };

    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(applySlot);
    } else if (obj.material) {
      obj.material = applySlot(obj.material);
    }
  });
}

export function makeMesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  castShadow = true,
  receiveShadow = true,
): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  return m;
}

/**
 * Centered extruded rounded rectangle (width along X, height along Y, depth along Z).
 */
export function roundedBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius = 0.05,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -depth / 2;
  const r = Math.min(radius, width / 2, depth / 2);

  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + r);
  shape.lineTo(x + width, y + depth - r);
  shape.quadraticCurveTo(x + width, y + depth, x + width - r, y + depth);
  shape.lineTo(x + r, y + depth);
  shape.quadraticCurveTo(x, y + depth, x, y + depth - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 5,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -height / 2, 0);
  geo.computeVertexNormals();
  return geo;
}

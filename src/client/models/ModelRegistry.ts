import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { PaletteMaterialName } from '../types/office';
import { paintModel } from '../world/toon';

export interface LoadedModelInstance {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
  fromGlb: boolean;
}

/**
 * Loads compiled .glb assets produced by `blender/scripts/*.py` from `/models/`,
 * applies `paintModel()` from our unified toon palette, and falls back cleanly
 * to procedural Three.js primitives whenever a .glb has not been compiled yet.
 */
export class ModelRegistry {
  private readonly loader = new GLTFLoader();
  private readonly cache = new Map<string, Promise<GLTF | null>>();

  public async loadOrFallback(
    glbUrl: string | undefined,
    fallbackBuilder: () => THREE.Object3D,
    paletteOverrides: Partial<Record<PaletteMaterialName, number>> = {},
  ): Promise<LoadedModelInstance> {
    if (!glbUrl) {
      return {
        scene: fallbackBuilder(),
        animations: [],
        fromGlb: false,
      };
    }

    const gltf = await this.fetchCached(glbUrl);
    if (!gltf) {
      return {
        scene: fallbackBuilder(),
        animations: [],
        fromGlb: false,
      };
    }

    const cloned = SkeletonUtils.clone(gltf.scene);
    paintModel(cloned, paletteOverrides);

    return {
      scene: cloned,
      animations: gltf.animations ?? [],
      fromGlb: true,
    };
  }

  private fetchCached(url: string): Promise<GLTF | null> {
    const existing = this.cache.get(url);
    if (existing) return existing;

    const promise = (async (): Promise<GLTF | null> => {
      try {
        // Check with HEAD/GET content-type first so Vite SPA HTML fallbacks don't trigger GLTF parse noise
        const res = await fetch(url, { method: 'HEAD' });
        if (!res.ok) return null;
        const contentType = res.headers.get('content-type') ?? '';
        if (contentType.includes('text/html')) return null;

        return await this.loader.loadAsync(url);
      } catch {
        return null;
      }
    })();

    this.cache.set(url, promise);
    return promise;
  }
}

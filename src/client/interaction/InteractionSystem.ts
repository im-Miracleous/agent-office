import * as THREE from 'three';
import type { InputManager } from '../core/InputManager';
import type { PlayerController } from '../player/PlayerController';
import type { InteractableTarget } from '../types/office';

const BASE_INTERACT_RANGE = 3.5;

export class InteractionSystem {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly player: PlayerController;
  private readonly input: InputManager;
  private readonly raycaster = new THREE.Raycaster();
  private readonly centerNdc = new THREE.Vector2(0, 0);

  private targets: InteractableTarget[] = [];
  private meshToTarget = new Map<THREE.Object3D, InteractableTarget>();
  private focusedTarget: InteractableTarget | null = null;
  private readonly focusListeners = new Set<(target: InteractableTarget | null) => void>();

  constructor(
    camera: THREE.PerspectiveCamera,
    player: PlayerController,
    input: InputManager,
  ) {
    this.camera = camera;
    this.player = player;
    this.input = input;

    this.input.onAction('KeyE', () => {
      if (!this.input.isPointerLocked()) return;
      if (this.focusedTarget) {
        this.focusedTarget.onInteract();
      }
    });
  }

  public setTargets(targets: InteractableTarget[]): void {
    this.targets = targets;
    this.meshToTarget.clear();
    for (const t of targets) {
      t.meshRoot.traverse((child) => {
        this.meshToTarget.set(child, t);
      });
    }
  }

  public onFocusChange(cb: (target: InteractableTarget | null) => void): () => void {
    this.focusListeners.add(cb);
    return () => this.focusListeners.delete(cb);
  }

  public update(): void {
    if (!this.input.isPointerLocked() || this.input.isUiModalOpen()) {
      this.setFocused(null);
      return;
    }

    const maxDist = BASE_INTERACT_RANGE + this.player.getCurrentCameraBoomDistance();
    this.raycaster.setFromCamera(this.centerNdc, this.camera);
    this.raycaster.far = maxDist;

    const roots = this.targets.map((t) => t.meshRoot);
    const hits = this.raycaster.intersectObjects(roots, true);

    let nextTarget: InteractableTarget | null = null;
    for (const hit of hits) {
      // Ignore invisible floor highlight ring when picking
      if (
        hit.object instanceof THREE.Mesh &&
        hit.object.material instanceof THREE.Material &&
        hit.object.material.transparent &&
        hit.object.material.opacity === 0
      ) {
        continue;
      }
      const mapped = this.findOwnerTarget(hit.object);
      if (mapped) {
        nextTarget = mapped;
        break;
      }
    }

    this.setFocused(nextTarget);
  }

  private findOwnerTarget(obj: THREE.Object3D | null): InteractableTarget | null {
    let curr: THREE.Object3D | null = obj;
    while (curr) {
      const hit = this.meshToTarget.get(curr);
      if (hit) return hit;
      curr = curr.parent;
    }
    return null;
  }

  private setFocused(target: InteractableTarget | null): void {
    if (this.focusedTarget === target) return;
    if (this.focusedTarget?.onHoverChange) {
      this.focusedTarget.onHoverChange(false);
    }
    this.focusedTarget = target;
    if (this.focusedTarget?.onHoverChange) {
      this.focusedTarget.onHoverChange(true);
    }
    for (const cb of this.focusListeners) {
      cb(this.focusedTarget);
    }
  }
}

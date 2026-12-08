import type * as THREE from 'three';
import type { ModelRegistry } from '../models/ModelRegistry';
import type { CollisionSystem } from '../player/CollisionSystem';
import type { DeskStationConfig, InteractableTarget } from '../types/office';
import { AgentEntity } from './AgentEntity';

export class AgentManager {
  public readonly agents: AgentEntity[] = [];
  private readonly rosterListeners = new Set<() => void>();

  constructor(
    scene: THREE.Scene,
    stations: DeskStationConfig[],
    collisions: CollisionSystem,
    modelRegistry: ModelRegistry,
    onOpenDrawer: (agent: AgentEntity) => void,
  ) {
    for (const station of stations) {
      const entity = new AgentEntity(station, collisions, modelRegistry, onOpenDrawer);
      entity.onChange(() => {
        for (const cb of this.rosterListeners) cb();
      });
      this.agents.push(entity);
      scene.add(entity.root);
    }
  }

  public getInteractables(): InteractableTarget[] {
    return this.agents.map((a) => a.interactable);
  }

  public onRosterChange(cb: () => void): () => void {
    this.rosterListeners.add(cb);
    return () => this.rosterListeners.delete(cb);
  }

  public update(dt: number, elapsed: number, playerPos: THREE.Vector3): void {
    for (const agent of this.agents) {
      agent.update(dt, elapsed, playerPos);
    }
  }
}

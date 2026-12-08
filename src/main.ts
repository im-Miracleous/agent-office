import { AgentManager } from './client/agents/AgentManager';
import { Engine } from './client/core/Engine';
import { InputManager } from './client/core/InputManager';
import { InteractionSystem } from './client/interaction/InteractionSystem';
import { ModelRegistry } from './client/models/ModelRegistry';
import { CollisionSystem } from './client/player/CollisionSystem';
import { PlayerController } from './client/player/PlayerController';
import { AgentDrawer } from './client/ui/AgentDrawer';
import { HudOverlay } from './client/ui/HudOverlay';
import { OfficeBuilder } from './client/world/OfficeBuilder';
import { DEFAULT_OFFICE_LAYOUT } from './client/world/officeLayout';

function bootstrap(): void {
  const canvasContainer = document.getElementById('canvas-container');
  const uiRoot = document.getElementById('ui-root');
  if (!canvasContainer || !uiRoot) {
    throw new Error('Missing #canvas-container or #ui-root mount elements');
  }

  // 1. Core Three.js engine, input & collision solver
  const engine = new Engine(canvasContainer);
  const input = new InputManager(engine.renderer.domElement);
  const collisions = new CollisionSystem();
  const modelRegistry = new ModelRegistry();

  // 2. Build procedural 3D office map + register wall/furniture colliders
  OfficeBuilder.build(engine.scene, collisions, DEFAULT_OFFICE_LAYOUT);

  // 3. Player controller (PointerLock WASD + Jump + F5 1P/3P camera rig)
  const player = new PlayerController(
    engine.scene,
    engine.camera,
    input,
    collisions,
    DEFAULT_OFFICE_LAYOUT.playerSpawn,
    DEFAULT_OFFICE_LAYOUT.playerSpawnYaw ?? 0,
  );

  // 4. HUD & Slide-Over Agent Chat Drawer
  const hud = new HudOverlay(uiRoot, DEFAULT_OFFICE_LAYOUT.name, input);
  const drawer = new AgentDrawer(uiRoot, input, () => {
    hud.syncOverlayVisibility(input.isPointerLocked(), input.isUiModalOpen());
  });

  // 5. AI Agents & Workstations
  const agentManager = new AgentManager(
    engine.scene,
    DEFAULT_OFFICE_LAYOUT.desks,
    collisions,
    modelRegistry,
    (agent) => {
      hud.syncOverlayVisibility(false, true);
      drawer.open(agent);
    },
  );
  hud.updateRoster(agentManager.agents);
  agentManager.onRosterChange(() => {
    hud.updateRoster(agentManager.agents);
  });

  // 6. Center-screen Raycast Interaction ([E] to talk)
  const interaction = new InteractionSystem(engine.camera, player, input);
  interaction.setTargets(agentManager.getInteractables());
  interaction.onFocusChange((target) => {
    hud.updateInteractionFocus(target);
  });

  player.onPerspectiveChange((mode) => {
    hud.updateCameraBadge(mode);
  });

  // Allow clicking canvas directly when unlocked (and drawer closed) to enter PointerLock
  engine.renderer.domElement.addEventListener('click', () => {
    if (!input.isPointerLocked() && !input.isUiModalOpen()) {
      input.requestPointerLock();
    }
  });

  // 7. Main simulation & render loop
  engine.onUpdate((dt, elapsed) => {
    player.update(dt);
    agentManager.update(dt, elapsed, player.position);
    interaction.update();
  });

  engine.start();
}

bootstrap();

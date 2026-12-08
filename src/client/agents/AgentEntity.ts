import * as THREE from 'three';
import { bounceScale3D, swivelKickY } from '../core/AnimationTweens';
import type { ModelRegistry } from '../models/ModelRegistry';
import type { CollisionSystem } from '../player/CollisionSystem';
import type {
  AgentChatMessage,
  AgentProfile,
  AgentStatus,
  DeskStationConfig,
  InteractableTarget,
} from '../types/office';
import { FurnitureFactory, type DeskStationRig } from '../world/FurnitureFactory';
import { MonitorScreen } from '../world/MonitorScreen';
import { makeMesh, roundedBoxGeometry, toon, toonUnique } from '../world/toon';

const STATUS_HEX: Record<AgentStatus, number> = {
  idle: 0x94a3b8,
  thinking: 0xfacc15,
  working: 0x38bdf8,
  done: 0x34d399,
  error: 0xf87171,
};

export class AgentEntity {
  public readonly profile: AgentProfile;
  public readonly stationConfig: DeskStationConfig;
  public readonly root = new THREE.Group();
  public readonly monitor: MonitorScreen;

  private readonly deskRig: DeskStationRig;
  private readonly avatarAnchor = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly statusOrb: THREE.Mesh;
  private readonly statusOrbMat: THREE.MeshToonMaterial;
  private readonly nameplateSprite: THREE.Sprite;
  private readonly nameplateCanvas: HTMLCanvasElement;
  private readonly nameplateTex: THREE.CanvasTexture;

  private mixer: THREE.AnimationMixer | null = null;
  private status: AgentStatus;
  private currentTask: string;
  private readonly messages: AgentChatMessage[] = [];
  private readonly listeners = new Set<() => void>();
  private activeTimers: number[] = [];
  private animSeed = Math.random() * 10;

  constructor(
    station: DeskStationConfig,
    collisions: CollisionSystem,
    modelRegistry: ModelRegistry,
    onRequestOpenDrawer: (agent: AgentEntity) => void,
  ) {
    this.stationConfig = station;
    this.profile = station.agent;
    this.status = this.profile.initialStatus;
    this.currentTask = this.profile.currentTask;

    this.root.name = `Workstation_${station.id}`;
    this.root.position.set(station.x, 0, station.z);
    this.root.rotation.y = station.rotationY;

    // 1. Live desk monitor + desk furniture
    this.monitor = new MonitorScreen(
      this.profile.name,
      this.profile.modelProvider,
      this.status,
      this.currentTask,
    );
    this.deskRig = FurnitureFactory.createDeskStation(this.monitor, this.profile.shirtColor);
    this.root.add(this.deskRig.root);

    // Register desk + seated agent collision box in world space
    const swapXZ = Math.abs(Math.sin(station.rotationY)) > 0.7;
    const colW = swapXZ ? 1.45 : 1.62;
    const colD = swapXZ ? 1.62 : 1.45;
    const offsetZ = -0.18;
    const worldOffsetX = Math.sin(station.rotationY) * offsetZ;
    const worldOffsetZ = Math.cos(station.rotationY) * offsetZ;
    collisions.addBoxCentered(
      station.x + worldOffsetX,
      0.62,
      station.z + worldOffsetZ,
      colW,
      1.24,
      colD,
      { id: station.id, blocksCamera: false },
    );

    // 2. Seated avatar anchor on chair (z = -0.58 facing +Z toward monitor)
    this.avatarAnchor.position.set(0, 0, -0.58);
    this.avatarAnchor.add(this.buildProceduralSeatedAvatar());
    this.root.add(this.avatarAnchor);

    // Optional async upgrade if a compiled .glb exists in /public/models/
    void modelRegistry
      .loadOrFallback(
        this.profile.customModelUrl,
        () => new THREE.Group(),
        {
          Body: this.profile.shirtColor,
          Trim: this.profile.hairColor,
          Glow: STATUS_HEX[this.status],
        },
      )
      .then((loaded) => {
        if (loaded.fromGlb) {
          this.avatarAnchor.clear();
          this.avatarAnchor.add(loaded.scene);
          if (loaded.animations.length > 0) {
            this.mixer = new THREE.AnimationMixer(loaded.scene);
            this.mixer.clipAction(loaded.animations[0]).play();
          }
        }
      });

    // 3. Floating glowing status orb + crisp canvas nameplate above agent's head
    this.statusOrbMat = toonUnique(STATUS_HEX[this.status], {
      emissive: STATUS_HEX[this.status],
      emissiveIntensity: 0.85,
    });
    this.statusOrb = makeMesh(
      new THREE.SphereGeometry(0.065, 12, 12),
      this.statusOrbMat,
      0,
      1.74,
      -0.58,
      false,
      false,
    );
    this.root.add(this.statusOrb);

    this.nameplateCanvas = document.createElement('canvas');
    this.nameplateCanvas.width = 512;
    this.nameplateCanvas.height = 128;
    this.nameplateTex = new THREE.CanvasTexture(this.nameplateCanvas);
    this.nameplateTex.colorSpace = THREE.SRGBColorSpace;
    const spriteMat = new THREE.SpriteMaterial({
      map: this.nameplateTex,
      transparent: true,
      depthTest: true,
    });
    this.nameplateSprite = new THREE.Sprite(spriteMat);
    this.nameplateSprite.position.set(0, 2.02, -0.58);
    this.nameplateSprite.scale.set(1.48, 0.37, 1);
    this.root.add(this.nameplateSprite);
    this.redrawNameplate();

    // Seed welcome chat message
    this.messages.push({
      id: cryptoRandomId(),
      sender: 'system',
      text: `Connected to ${this.profile.name} (${this.profile.role} · ${this.profile.modelProvider})`,
      timestamp: formatTimeNow(),
    });
    this.messages.push({
      id: cryptoRandomId(),
      sender: 'agent',
      text: `Hey! Right now I'm focused on: "${this.currentTask}". Assign me a task or pick a quick prompt below!`,
      timestamp: formatTimeNow(),
    });

    // Attach userData reference for raycasting
    this.interactable = {
      id: this.profile.id,
      title: `Talk to ${this.profile.name}`,
      subtitle: `${this.profile.role} · ${this.profile.modelProvider}`,
      promptText: `Press E to collaborate`,
      meshRoot: this.root,
      getWorldFocusPoint: () => {
        const v = new THREE.Vector3(0, 1.25, -0.25);
        return this.root.localToWorld(v);
      },
      onHoverChange: (hovered) => {
        const ringMat = this.deskRig.deskHighlightRing.material as THREE.MeshBasicMaterial;
        ringMat.opacity = hovered ? 0.55 : 0;
        if (hovered) {
          bounceScale3D(this.statusOrb.scale, 1.35, 1);
        }
      },
      onInteract: () => {
        swivelKickY(this.deskRig.chairPivot.rotation, 0, 0.18);
        bounceScale3D(this.statusOrb.scale, 1.45, 1);
        onRequestOpenDrawer(this);
      },
    };
  }

  public readonly interactable: InteractableTarget;

  public getStatus(): AgentStatus {
    return this.status;
  }

  public getCurrentTask(): string {
    return this.currentTask;
  }

  public getMessages(): readonly AgentChatMessage[] {
    return this.messages;
  }

  public onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  public setStatus(next: AgentStatus): void {
    if (this.status === next) return;
    this.status = next;
    const hex = STATUS_HEX[next];
    this.statusOrbMat.color.setHex(hex);
    this.statusOrbMat.emissive.setHex(hex);
    bounceScale3D(this.statusOrb.scale, 1.42, 1);
    this.monitor.setStatus(next);
    this.redrawNameplate();
    this.notify();
  }

  public submitUserPrompt(promptText: string): void {
    const trimmed = promptText.trim();
    if (!trimmed) return;

    this.clearPendingTimers();

    this.messages.push({
      id: cryptoRandomId(),
      sender: 'user',
      text: trimmed,
      timestamp: formatTimeNow(),
    });
    this.currentTask = trimmed;
    this.monitor.pushLine(`$ task "${trimmed}"`);
    swivelKickY(this.deskRig.chairPivot.rotation, 0, -0.16);
    this.setStatus('thinking');
    this.notify();

    // Stage 1: Thinking -> Working
    const t1 = window.setTimeout(() => {
      this.setStatus('working');
      this.monitor.pushLine(`> [${this.profile.modelProvider}] analyzing context...`);
    }, 850);

    // Stage 2: Intermediate progress log on monitor
    const t2 = window.setTimeout(() => {
      this.monitor.pushLine(`> executing step 2/2 & verifying output...`);
    }, 1850);

    // Stage 3: Complete response
    const t3 = window.setTimeout(() => {
      const reply = buildSimulatedReply(this.profile, trimmed);
      this.messages.push({
        id: cryptoRandomId(),
        sender: 'agent',
        text: reply,
        timestamp: formatTimeNow(),
      });
      this.monitor.pushLine(`> DONE: response delivered.`);
      this.setStatus('done');
      this.notify();
    }, 2800);

    this.activeTimers.push(t1, t2, t3);
  }

  public update(dt: number, elapsed: number, playerWorldPos: THREE.Vector3): void {
    if (this.mixer) {
      this.mixer.update(dt);
    }

    const t = elapsed + this.animSeed;

    // Gentle hover bob on status orb
    this.statusOrb.position.y = 1.74 + Math.sin(t * 3.1) * 0.035;

    // Procedural seated posture & hand animations
    if (this.status === 'working') {
      // Rapid alternating keyboard typing
      this.leftArmPivot.rotation.x = -0.95 + Math.sin(t * 15) * 0.14;
      this.rightArmPivot.rotation.x = -0.95 + Math.cos(t * 15) * 0.14;
      this.headGroup.rotation.x = 0.12 + Math.sin(t * 3.5) * 0.04;
      this.headGroup.rotation.y = Math.sin(t * 1.8) * 0.12;
    } else if (this.status === 'thinking') {
      // Right hand raised thoughtfully, head tilted
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.65, dt * 8);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -1.45, dt * 8);
      this.headGroup.rotation.z = Math.sin(t * 2.4) * 0.1;
      this.headGroup.rotation.y = Math.sin(t * 1.5) * 0.22;
    } else {
      // Idle / Done: relaxed arms & look subtly toward player when close
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.55, dt * 6);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.55, dt * 6);
      this.headGroup.rotation.z = THREE.MathUtils.lerp(this.headGroup.rotation.z, 0, dt * 6);

      const localPlayer = this.root.worldToLocal(playerWorldPos.clone());
      const dist = localPlayer.length();
      if (dist < 4.2) {
        const dx = localPlayer.x;
        const dz = localPlayer.z - -0.58;
        const desiredYaw = THREE.MathUtils.clamp(Math.atan2(dx, dz), -0.75, 0.75);
        this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, desiredYaw, dt * 6);
        this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, -0.06, dt * 6);
      } else {
        this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, 0, dt * 4);
        this.headGroup.rotation.x = THREE.MathUtils.lerp(
          this.headGroup.rotation.x,
          Math.sin(t * 1.6) * 0.03,
          dt * 4,
        );
      }
    }
  }

  private buildProceduralSeatedAvatar(): THREE.Group {
    const g = new THREE.Group();
    const shirtMat = toon(this.profile.shirtColor);
    const hairMat = toon(this.profile.hairColor);
    const skinMat = toon(this.profile.skinColor ?? 0xfdba74);
    const pantsMat = toon(0x1e293b);
    const shoeMat = toon(0x0f172a);

    // Seated thighs extending forward (+Z) on chair seat (y = 0.48)
    const thighGeo = roundedBoxGeometry(0.15, 0.14, 0.34, 0.05);
    g.add(makeMesh(thighGeo, pantsMat, 0.11, 0.5, 0.12));
    g.add(makeMesh(thighGeo, pantsMat, -0.11, 0.5, 0.12));

    // Lower legs going down to floor at z = +0.24
    const calfGeo = new THREE.CapsuleGeometry(0.068, 0.26, 4, 8);
    g.add(makeMesh(calfGeo, pantsMat, 0.11, 0.28, 0.24));
    g.add(makeMesh(calfGeo, pantsMat, -0.11, 0.28, 0.24));
    g.add(makeMesh(roundedBoxGeometry(0.15, 0.08, 0.22, 0.03), shoeMat, 0.11, 0.07, 0.27));
    g.add(makeMesh(roundedBoxGeometry(0.15, 0.08, 0.22, 0.03), shoeMat, -0.11, 0.07, 0.27));

    // Torso (y = 0.54 .. 1.08)
    g.add(makeMesh(roundedBoxGeometry(0.42, 0.52, 0.24, 0.07), shirtMat, 0, 0.8, 0));

    // Arms reaching toward keyboard
    const armGeo = new THREE.CapsuleGeometry(0.062, 0.28, 4, 8);
    const handGeo = new THREE.SphereGeometry(0.065, 10, 10);

    this.leftArmPivot.position.set(0.27, 1.0, 0.02);
    this.leftArmPivot.rotation.x = -0.85;
    this.leftArmPivot.add(
      makeMesh(armGeo, shirtMat, 0, -0.16, 0),
      makeMesh(handGeo, skinMat, 0, -0.35, 0),
    );

    this.rightArmPivot.position.set(-0.27, 1.0, 0.02);
    this.rightArmPivot.rotation.x = -0.85;
    this.rightArmPivot.add(
      makeMesh(armGeo, shirtMat, 0, -0.16, 0),
      makeMesh(handGeo, skinMat, 0, -0.35, 0),
    );
    g.add(this.leftArmPivot, this.rightArmPivot);

    // Head (neck at y = 1.08)
    this.headGroup.position.set(0, 1.08, 0);
    const head = makeMesh(new THREE.SphereGeometry(0.2, 16, 14), skinMat, 0, 0.2, 0);
    const hair = makeMesh(
      new THREE.SphereGeometry(0.212, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
      hairMat,
      0,
      0.21,
      -0.015,
    );
    hair.rotation.x = -0.2;

    const eyeMat = toon(0x0f172a);
    const eyeGeo = new THREE.SphereGeometry(0.024, 8, 8);
    const leftEye = makeMesh(eyeGeo, eyeMat, 0.068, 0.21, 0.18, false, false);
    const rightEye = makeMesh(eyeGeo, eyeMat, -0.068, 0.21, 0.18, false, false);

    this.headGroup.add(head, hair, leftEye, rightEye);
    g.add(this.headGroup);

    return g;
  }

  private redrawNameplate(): void {
    const ctx = this.nameplateCanvas.getContext('2d')!;
    const w = this.nameplateCanvas.width;
    const h = this.nameplateCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Rounded dark pill
    ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
    ctx.beginPath();
    ctx.roundRect(12, 16, w - 24, h - 32, 46);
    ctx.fill();

    const statusCss = `#${STATUS_HEX[this.status].toString(16).padStart(6, '0')}`;
    ctx.strokeStyle = statusCss;
    ctx.lineWidth = 4;
    ctx.stroke();

    // Status dot
    ctx.fillStyle = statusCss;
    ctx.beginPath();
    ctx.arc(52, h / 2, 13, 0, Math.PI * 2);
    ctx.fill();

    // Name + provider
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(`${this.profile.name} · ${this.profile.modelProvider}`, 82, 59);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 20px monospace';
    ctx.fillText(`${this.profile.role.slice(0, 26)} [${this.status.toUpperCase()}]`, 82, 90);

    this.nameplateTex.needsUpdate = true;
  }

  private clearPendingTimers(): void {
    for (const id of this.activeTimers) {
      window.clearTimeout(id);
    }
    this.activeTimers = [];
  }

  private notify(): void {
    for (const cb of this.listeners) {
      cb();
    }
  }
}

function buildSimulatedReply(profile: AgentProfile, prompt: string): string {
  return `[${profile.modelProvider} Simulation] Completed analysis for "${prompt}". In Phase 2, this response streams live over WebSocket from your configured ${profile.modelProvider} provider while updating my desk terminal in real time.`;
}

function cryptoRandomId(): string {
  return Math.random().toString(36).slice(2, 10);
}

function formatTimeNow(): string {
  const d = new Date();
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

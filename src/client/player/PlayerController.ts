import * as THREE from 'three';
import { tweenCameraBoom } from '../core/AnimationTweens';
import type { InputManager } from '../core/InputManager';
import type { CameraPerspective } from '../types/office';
import type { CollisionSystem } from './CollisionSystem';
import { PlayerAvatar } from './PlayerAvatar';

const WALK_SPEED = 4.6;
const SPRINT_SPEED = 7.2;
const ACCEL_GROUND = 22;
const ACCEL_AIR = 7.5;
const FRICTION_GROUND = 14;
const JUMP_VELOCITY = 7.6;
const GRAVITY = -22;
const COYOTE_TIME_SEC = 0.11;

const PLAYER_RADIUS = 0.34;
const PLAYER_HEIGHT = 1.72;
const EYE_HEIGHT = 1.58;
const MOUSE_SENSITIVITY = 0.0021;
const MAX_PITCH = THREE.MathUtils.degToRad(84);
const THIRD_PERSON_MAX_DIST = 2.95;

export class PlayerController {
  public readonly position = new THREE.Vector3();
  public readonly velocity = new THREE.Vector3();
  public readonly avatar = new PlayerAvatar();

  private yaw = 0;
  private pitch = 0;
  private grounded = true;
  private coyoteTimer = 0;

  private perspective: CameraPerspective = 'first_person';
  private readonly boomState = { factor: 0 };
  private currentCameraDist = 0;

  private readonly camera: THREE.PerspectiveCamera;
  private readonly input: InputManager;
  private readonly collisions: CollisionSystem;
  private readonly perspectiveListeners = new Set<(mode: CameraPerspective) => void>();

  constructor(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    input: InputManager,
    collisions: CollisionSystem,
    spawn: [number, number, number],
    initialYaw = 0,
  ) {
    this.camera = camera;
    this.input = input;
    this.collisions = collisions;

    this.position.set(spawn[0], spawn[1], spawn[2]);
    this.yaw = initialYaw;
    this.camera.rotation.order = 'YXZ';

    scene.add(this.avatar.group);

    // Bind F5 camera toggle
    this.input.onAction('F5', () => {
      this.togglePerspective();
    });
  }

  public getPerspective(): CameraPerspective {
    return this.perspective;
  }

  public getCurrentCameraBoomDistance(): number {
    return this.currentCameraDist;
  }

  public onPerspectiveChange(cb: (mode: CameraPerspective) => void): () => void {
    this.perspectiveListeners.add(cb);
    return () => this.perspectiveListeners.delete(cb);
  }

  public togglePerspective(): void {
    this.perspective =
      this.perspective === 'first_person' ? 'third_person' : 'first_person';
    const targetFactor = this.perspective === 'third_person' ? 1 : 0;
    tweenCameraBoom(this.boomState, targetFactor);

    for (const cb of this.perspectiveListeners) {
      cb(this.perspective);
    }
  }

  public update(dt: number): void {
    // 1. Mouse look (only while pointer-locked)
    const look = this.input.consumeLookDelta();
    if (this.input.isPointerLocked()) {
      this.yaw -= look.dx * MOUSE_SENSITIVITY;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - look.dy * MOUSE_SENSITIVITY,
        -MAX_PITCH,
        MAX_PITCH,
      );
    }

    // 2. Camera-yaw-relative WASD input vector
    let moveForward = 0;
    let moveRight = 0;
    if (this.input.isPointerLocked()) {
      if (this.input.isKeyDown('KeyW') || this.input.isKeyDown('ArrowUp')) moveForward += 1;
      if (this.input.isKeyDown('KeyS') || this.input.isKeyDown('ArrowDown')) moveForward -= 1;
      if (this.input.isKeyDown('KeyD') || this.input.isKeyDown('ArrowRight')) moveRight += 1;
      if (this.input.isKeyDown('KeyA') || this.input.isKeyDown('ArrowLeft')) moveRight -= 1;
    }

    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let wishX = forwardX * moveForward + rightX * moveRight;
    let wishZ = forwardZ * moveForward + rightZ * moveRight;
    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 0.0001) {
      wishX /= wishLen;
      wishZ /= wishLen;
    }

    const sprinting =
      this.input.isKeyDown('ShiftLeft') || this.input.isKeyDown('ShiftRight');
    const maxSpeed = sprinting ? SPRINT_SPEED : WALK_SPEED;

    if (wishLen > 0) {
      const accel = this.grounded ? ACCEL_GROUND : ACCEL_AIR;
      const targetVx = wishX * maxSpeed;
      const targetVz = wishZ * maxSpeed;
      this.velocity.x = THREE.MathUtils.lerp(
        this.velocity.x,
        targetVx,
        Math.min(1, accel * dt),
      );
      this.velocity.z = THREE.MathUtils.lerp(
        this.velocity.z,
        targetVz,
        Math.min(1, accel * dt),
      );
    } else if (this.grounded) {
      const damping = Math.exp(-FRICTION_GROUND * dt);
      this.velocity.x *= damping;
      this.velocity.z *= damping;
      if (Math.hypot(this.velocity.x, this.velocity.z) < 0.02) {
        this.velocity.x = 0;
        this.velocity.z = 0;
      }
    }

    // 3. Coyote time & Space Jump
    if (this.grounded) {
      this.coyoteTimer = COYOTE_TIME_SEC;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (
      this.input.isPointerLocked() &&
      this.input.isKeyDown('Space') &&
      this.coyoteTimer > 0
    ) {
      this.velocity.y = JUMP_VELOCITY;
      this.grounded = false;
      this.coyoteTimer = 0;
    }

    // Gravity
    this.velocity.y += GRAVITY * dt;

    // 4. Collision resolution (smooth sliding along walls & desks)
    const solved = this.collisions.resolveMovement(
      this.position.x,
      this.position.y,
      this.position.z,
      this.velocity.x * dt,
      this.velocity.y * dt,
      this.velocity.z * dt,
      this.velocity.y,
      PLAYER_RADIUS,
      PLAYER_HEIGHT,
    );

    this.position.set(solved.x, solved.y, solved.z);
    this.velocity.y = solved.vy;
    this.grounded = solved.grounded;

    // 5. Update 3rd-person avatar transform & animation
    this.avatar.group.position.copy(this.position);
    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    this.avatar.group.visible = this.boomState.factor >= 0.12;
    this.avatar.update(
      dt,
      hSpeed,
      wishLen > 0 ? wishX : forwardX,
      wishLen > 0 ? wishZ : forwardZ,
      this.yaw,
      this.pitch,
      this.grounded,
    );

    // 6. Position camera (1st-person or wall-clipped 3rd-person boom)
    const bf = this.boomState.factor;
    const anchorX = this.position.x + rightX * (0.28 * bf);
    const anchorY = this.position.y + EYE_HEIGHT + 0.18 * bf;
    const anchorZ = this.position.z + rightZ * (0.28 * bf);

    if (bf <= 0.001) {
      this.currentCameraDist = 0;
      this.camera.position.set(anchorX, anchorY, anchorZ);
    } else {
      const cosPitch = Math.cos(this.pitch);
      const lookDirX = -Math.sin(this.yaw) * cosPitch;
      const lookDirY = Math.sin(this.pitch);
      const lookDirZ = -Math.cos(this.yaw) * cosPitch;

      const desiredDist = THIRD_PERSON_MAX_DIST * bf;
      const clippedDist = this.collisions.clipCameraDistance(
        anchorX,
        anchorY,
        anchorZ,
        -lookDirX,
        -lookDirY,
        -lookDirZ,
        desiredDist,
      );
      this.currentCameraDist = clippedDist;

      this.camera.position.set(
        anchorX - lookDirX * clippedDist,
        anchorY - lookDirY * clippedDist,
        anchorZ - lookDirZ * clippedDist,
      );
    }

    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}

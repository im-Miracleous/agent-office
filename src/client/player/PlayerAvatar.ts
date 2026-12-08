import * as THREE from 'three';
import { makeMesh, roundedBoxGeometry, toon } from '../world/toon';

/**
 * Procedural stylized cartoon player avatar (facing +Z in local space).
 * Visible when switching to Third-Person mode via F5, and replaceable with a custom .glb mesh.
 */
export class PlayerAvatar {
  public readonly group = new THREE.Group();

  private readonly bodyPivot = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly leftLegPivot = new THREE.Group();
  private readonly rightLegPivot = new THREE.Group();

  private walkPhase = 0;
  private currentFacingYaw = 0;

  constructor() {
    this.group.name = 'PlayerAvatar';
    this.buildProceduralRig();
    this.group.visible = false;
  }

  /**
   * Optional: attach a custom .glb model exported by blender/scripts/build_player.py
   * while preserving root transform & visibility.
   */
  public replaceVisualMesh(customRoot: THREE.Object3D): void {
    this.bodyPivot.clear();
    this.bodyPivot.add(customRoot);
  }

  public update(
    dt: number,
    horizontalSpeed: number,
    moveDirX: number,
    moveDirZ: number,
    lookYaw: number,
    lookPitch: number,
    grounded: boolean,
  ): void {
    // Desired facing direction: align with movement vector when walking, else camera forward
    let targetYaw = lookYaw + Math.PI;
    if (horizontalSpeed > 0.25) {
      targetYaw = Math.atan2(moveDirX, moveDirZ);
    }

    this.currentFacingYaw = dampAngle(this.currentFacingYaw, targetYaw, 12, dt);
    this.group.rotation.y = this.currentFacingYaw;

    // Subtle head look toward camera gaze
    const relativeHeadYaw = clampAngle(lookYaw + Math.PI - this.currentFacingYaw, -0.7, 0.7);
    this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, relativeHeadYaw, Math.min(1, dt * 12));
    this.headGroup.rotation.x = THREE.MathUtils.lerp(
      this.headGroup.rotation.x,
      THREE.MathUtils.clamp(-lookPitch * 0.55, -0.45, 0.45),
      Math.min(1, dt * 12),
    );

    if (!grounded) {
      // Jump pose
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.75, dt * 10);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.75, dt * 10);
      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, 0.35, dt * 10);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, -0.25, dt * 10);
      this.bodyPivot.position.y = 0;
      return;
    }

    if (horizontalSpeed > 0.2) {
      this.walkPhase += dt * (4.2 + horizontalSpeed * 1.35);
      const swing = Math.sin(this.walkPhase) * Math.min(0.65, horizontalSpeed * 0.12);
      this.leftLegPivot.rotation.x = swing;
      this.rightLegPivot.rotation.x = -swing;
      this.leftArmPivot.rotation.x = -swing * 0.85;
      this.rightArmPivot.rotation.x = swing * 0.85;
      this.bodyPivot.position.y = Math.abs(Math.cos(this.walkPhase)) * 0.035;
    } else {
      // Idle breathing
      this.walkPhase += dt * 2.2;
      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, 0, dt * 10);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, 0, dt * 10);
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, 0, dt * 10);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, 0, dt * 10);
      this.bodyPivot.position.y = Math.sin(this.walkPhase) * 0.012;
    }
  }

  private buildProceduralRig(): void {
    const jacketMat = toon(0x2563eb); // Player royal blue hoodie/jacket
    const accentMat = toon(0x38bdf8); // Sky badge / stripe
    const pantsMat = toon(0x1e293b);
    const shoeMat = toon(0x0f172a);
    const skinMat = toon(0xfdba74);
    const hairMat = toon(0x312e81);
    const eyeMat = toon(0x0f172a);

    this.group.add(this.bodyPivot);

    // Legs (pivots at hip y = 0.62)
    const legGeo = new THREE.CapsuleGeometry(0.085, 0.34, 4, 8);
    const shoeGeo = roundedBoxGeometry(0.18, 0.1, 0.26, 0.04);

    this.leftLegPivot.position.set(0.13, 0.62, 0);
    const leftLeg = makeMesh(legGeo, pantsMat, 0, -0.24, 0);
    const leftShoe = makeMesh(shoeGeo, shoeMat, 0, -0.52, 0.03);
    this.leftLegPivot.add(leftLeg, leftShoe);

    this.rightLegPivot.position.set(-0.13, 0.62, 0);
    const rightLeg = makeMesh(legGeo, pantsMat, 0, -0.24, 0);
    const rightShoe = makeMesh(shoeGeo, shoeMat, 0, -0.52, 0.03);
    this.rightLegPivot.add(rightLeg, rightShoe);

    this.bodyPivot.add(this.leftLegPivot, this.rightLegPivot);

    // Torso (y = 0.62 .. 1.22)
    const torso = makeMesh(roundedBoxGeometry(0.46, 0.56, 0.26, 0.08), jacketMat, 0, 0.9, 0);
    const badge = makeMesh(roundedBoxGeometry(0.12, 0.07, 0.03, 0.015), accentMat, -0.11, 1.02, 0.135);
    this.bodyPivot.add(torso, badge);

    // Arms (pivots at shoulder y = 1.12)
    const armGeo = new THREE.CapsuleGeometry(0.07, 0.32, 4, 8);
    const handGeo = new THREE.SphereGeometry(0.075, 10, 10);

    this.leftArmPivot.position.set(0.31, 1.12, 0);
    this.leftArmPivot.add(
      makeMesh(armGeo, jacketMat, 0, -0.2, 0),
      makeMesh(handGeo, skinMat, 0, -0.42, 0),
    );

    this.rightArmPivot.position.set(-0.31, 1.12, 0);
    this.rightArmPivot.add(
      makeMesh(armGeo, jacketMat, 0, -0.2, 0),
      makeMesh(handGeo, skinMat, 0, -0.42, 0),
    );

    this.bodyPivot.add(this.leftArmPivot, this.rightArmPivot);

    // Head (pivot at neck y = 1.22)
    this.headGroup.position.set(0, 1.22, 0);
    const head = makeMesh(new THREE.SphereGeometry(0.22, 16, 14), skinMat, 0, 0.22, 0);
    const hairCap = makeMesh(
      new THREE.SphereGeometry(0.232, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat,
      0,
      0.23,
      -0.01,
    );
    hairCap.rotation.x = -0.18;

    const eyeGeo = new THREE.SphereGeometry(0.026, 8, 8);
    const leftEye = makeMesh(eyeGeo, eyeMat, 0.075, 0.23, 0.195, false, false);
    const rightEye = makeMesh(eyeGeo, eyeMat, -0.075, 0.23, 0.195, false, false);

    // Headphones (gives our Office Director player character a distinct silhouette!)
    const bandGeo = new THREE.TorusGeometry(0.23, 0.022, 8, 18, Math.PI);
    const band = makeMesh(bandGeo, accentMat, 0, 0.24, 0);
    const cupGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.05, 12);
    cupGeo.rotateZ(Math.PI / 2);
    const leftCup = makeMesh(cupGeo, accentMat, 0.225, 0.22, 0);
    const rightCup = makeMesh(cupGeo, accentMat, -0.225, 0.22, 0);

    this.headGroup.add(head, hairCap, leftEye, rightEye, band, leftCup, rightCup);
    this.bodyPivot.add(this.headGroup);
  }
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + diff * (1 - Math.exp(-lambda * dt));
}

function clampAngle(angle: number, min: number, max: number): number {
  const wrapped = Math.atan2(Math.sin(angle), Math.cos(angle));
  return THREE.MathUtils.clamp(wrapped, min, max);
}

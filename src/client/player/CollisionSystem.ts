import type { AABB } from '../types/office';

export interface PlayerCollisionResult {
  x: number;
  y: number;
  z: number;
  vy: number;
  grounded: boolean;
  hitCeiling: boolean;
}

/**
 * Upright cylinder / AABB collision solver using 2-pass 2D Minimum Translation Vector (MTV)
 * resolution in XZ (for smooth wall and corner sliding) plus vertical Y landing/ceiling checks.
 */
export class CollisionSystem {
  private colliders: AABB[] = [];
  private floorY = 0;

  public setFloorY(y: number): void {
    this.floorY = y;
  }

  public addCollider(box: AABB): void {
    this.colliders.push(box);
  }

  public addBoxCentered(
    x: number,
    yCenter: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    opts: { id?: string; blocksCamera?: boolean } = {},
  ): void {
    this.colliders.push({
      id: opts.id,
      minX: x - width / 2,
      maxX: x + width / 2,
      minY: yCenter - height / 2,
      maxY: yCenter + height / 2,
      minZ: z - depth / 2,
      maxZ: z + depth / 2,
      blocksCamera: opts.blocksCamera ?? true,
    });
  }

  public getColliders(): readonly AABB[] {
    return this.colliders;
  }

  public clear(): void {
    this.colliders = [];
  }

  /**
   * Resolves desired player movement from `(px, py, pz)` by `(dx, dy, dz)`
   * where `py` is the bottom of the player's feet, `radius` is horizontal cylinder radius,
   * and `height` is full player height.
   */
  public resolveMovement(
    px: number,
    py: number,
    pz: number,
    dx: number,
    dy: number,
    dz: number,
    vy: number,
    radius: number,
    height: number,
  ): PlayerCollisionResult {
    let x = px;
    let y = py;
    let z = pz;
    let nextVy = vy;
    let grounded = false;
    let hitCeiling = false;

    const stepEpsilon = 0.08;

    // 1. Sub-stepped horizontal XZ resolution (prevents thin-wall tunneling & corner penetration)
    const horizDist = Math.hypot(dx, dz);
    const maxStep = Math.max(0.04, radius * 0.35);
    const subSteps = Math.max(1, Math.ceil(horizDist / maxStep));
    const stepDx = dx / subSteps;
    const stepDz = dz / subSteps;

    for (let s = 0; s < subSteps; s++) {
      x += stepDx;
      z += stepDz;
      for (let pass = 0; pass < 2; pass++) {
        for (const box of this.colliders) {
          if (y + height <= box.minY + 0.001 || y + stepEpsilon >= box.maxY) continue;
          const [pushX, pushZ] = this.circleBoxMTV(x, z, radius, box);
          x += pushX;
          z += pushZ;
        }
      }
    }

    // 2. Vertical Y resolution (floor, platform tops, and ceilings)
    const prevY = y;
    y += dy;

    if (y <= this.floorY) {
      y = this.floorY;
      if (nextVy < 0) nextVy = 0;
      grounded = true;
    }

    for (const box of this.colliders) {
      if (!this.circleOverlapsBoxXZ(x, z, radius * 0.92, box)) continue;

      if (dy <= 0 && prevY >= box.maxY - stepEpsilon && y <= box.maxY) {
        y = box.maxY;
        if (nextVy < 0) nextVy = 0;
        grounded = true;
      } else if (dy > 0 && prevY + height <= box.minY + stepEpsilon && y + height > box.minY) {
        y = box.minY - height;
        if (nextVy > 0) nextVy = 0;
        hitCeiling = true;
      }
    }

    return { x, y, z, vy: nextVy, grounded, hitCeiling };
  }

  /**
   * Casts a ray from `origin` along `(dirX, dirY, dirZ)` (e.g. player shoulder -> 3rd-person camera)
   * and returns a clamped distance `[minDist, desiredDist]` so the camera never clips behind walls.
   */
  public clipCameraDistance(
    originX: number,
    originY: number,
    originZ: number,
    dirX: number,
    dirY: number,
    dirZ: number,
    desiredDist: number,
    padding = 0.22,
  ): number {
    let closest = desiredDist;

    if (dirY < -0.0001) {
      const floorDist = (this.floorY + 0.25 - originY) / dirY;
      if (floorDist > 0 && floorDist < closest) {
        closest = floorDist;
      }
    }

    for (const box of this.colliders) {
      if (box.blocksCamera === false) continue;
      const hitT = this.rayIntersectAABB(
        originX,
        originY,
        originZ,
        dirX,
        dirY,
        dirZ,
        box,
        desiredDist,
      );
      if (hitT !== null && hitT - padding < closest) {
        closest = Math.max(0.45, hitT - padding);
      }
    }

    return closest;
  }

  private circleOverlapsBoxXZ(cx: number, cz: number, r: number, box: AABB): boolean {
    const closestX = Math.max(box.minX, Math.min(cx, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(cz, box.maxZ));
    const dx = cx - closestX;
    const dz = cz - closestZ;
    return dx * dx + dz * dz < r * r;
  }

  /**
   * Computes the shortest 2D push vector `[pushX, pushZ]` to separate circle `(cx, cz, r)` from `box`.
   */
  private circleBoxMTV(cx: number, cz: number, r: number, box: AABB): [number, number] {
    const closestX = Math.max(box.minX, Math.min(cx, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(cz, box.maxZ));
    const dx = cx - closestX;
    const dz = cz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq >= r * r) {
      return [0, 0];
    }

    // Center is outside AABB: push radially away from nearest point on AABB
    if (distSq > 1e-10) {
      const dist = Math.sqrt(distSq);
      const penetration = r - dist;
      return [(dx / dist) * penetration, (dz / dist) * penetration];
    }

    // Center is strictly inside AABB: push out through the nearest face
    const dLeft = cx - box.minX;
    const dRight = box.maxX - cx;
    const dBack = cz - box.minZ;
    const dFront = box.maxZ - cz;
    const minFace = Math.min(dLeft, dRight, dBack, dFront);

    if (minFace === dLeft) return [-(dLeft + r), 0];
    if (minFace === dRight) return [dRight + r, 0];
    if (minFace === dBack) return [0, -(dBack + r)];
    return [0, dFront + r];
  }

  private rayIntersectAABB(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    box: AABB,
    maxDist: number,
  ): number | null {
    let tmin = 0;
    let tmax = maxDist;

    const axes: Array<[number, number, number, number]> = [
      [ox, dx, box.minX, box.maxX],
      [oy, dy, box.minY, box.maxY],
      [oz, dz, box.minZ, box.maxZ],
    ];

    for (const [o, d, bMin, bMax] of axes) {
      if (Math.abs(d) < 1e-7) {
        if (o < bMin || o > bMax) return null;
      } else {
        let t1 = (bMin - o) / d;
        let t2 = (bMax - o) / d;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) return null;
      }
    }

    return tmin;
  }
}

import { describe, expect, it } from 'vitest';
import { CollisionSystem } from '../src/client/player/CollisionSystem';

describe('CollisionSystem', () => {
  it('lands player on the floor at y=0 and zeroes downward velocity', () => {
    const sys = new CollisionSystem();
    sys.setFloorY(0);

    const res = sys.resolveMovement(0, 0.05, 0, 0, -0.25, 0, -4.5, 0.34, 1.72);
    expect(res.y).toBe(0);
    expect(res.vy).toBe(0);
    expect(res.grounded).toBe(true);
  });

  it('prevents walking through a wall while sliding smoothly along the free axis', () => {
    const sys = new CollisionSystem();
    // North wall at z = -2, thickness 0.4 (minZ = -2.2, maxZ = -1.8), spanning X [-5, 5]
    sys.addBoxCentered(0, 1.5, -2, 10, 3, 0.4, { id: 'north-wall' });

    // Player near wall moving diagonally North-East (+X, -Z)
    const res = sys.resolveMovement(0, 0, -1.5, 0.4, 0, -0.5, 0, 0.34, 1.72);

    // X movement should succeed unimpeded (smooth wall slide!)
    expect(res.x).toBeCloseTo(0.4, 4);
    // Z should stop outside maxZ (-1.8) + radius (0.34) = -1.46
    expect(res.z).toBeCloseTo(-1.46, 3);
  });

  it('resolves two perpendicular walls meeting at a room corner without clipping', () => {
    const sys = new CollisionSystem();
    sys.addBoxCentered(0, 1.5, -2, 10, 3, 0.4, { id: 'north-wall' }); // maxZ = -1.8
    sys.addBoxCentered(-5, 1.5, 0, 0.4, 3, 10, { id: 'west-wall' }); // maxX = -4.8

    const res = sys.resolveMovement(-4.4, 0, -1.4, -0.5, 0, -0.5, 0, 0.34, 1.72);
    expect(res.x).toBeCloseTo(-4.46, 3);
    expect(res.z).toBeCloseTo(-1.46, 3);
  });

  it('allows landing on top of a low platform when falling from above', () => {
    const sys = new CollisionSystem();
    // Sofa/platform top at y = 0.8
    sys.addBoxCentered(0, 0.4, 0, 2, 0.8, 2, { id: 'platform' });

    const res = sys.resolveMovement(0, 0.85, 0, 0, -0.15, 0, -3.0, 0.34, 1.72);
    expect(res.y).toBeCloseTo(0.8, 4);
    expect(res.grounded).toBe(true);
    expect(res.vy).toBe(0);
  });

  it('clips third-person camera boom distance in front of blocking walls', () => {
    const sys = new CollisionSystem();
    // Wall behind player at z = 2.0 (minZ = 1.85, maxZ = 2.15)
    sys.addBoxCentered(0, 1.8, 2.0, 8, 3.6, 0.3, { id: 'back-wall', blocksCamera: true });
    // Low desk that should NOT block camera
    sys.addBoxCentered(0, 0.4, 1.0, 1.5, 0.8, 0.8, { id: 'desk', blocksCamera: false });

    const clipped = sys.clipCameraDistance(0, 1.6, 0, 0, 0, 1, 3.0, 0.2);
    // Ray hits minZ = 1.85 -> minus 0.2 padding = 1.65
    expect(clipped).toBeCloseTo(1.65, 3);
  });
});

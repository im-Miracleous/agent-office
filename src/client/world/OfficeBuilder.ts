import * as THREE from 'three';
import type { CollisionSystem } from '../player/CollisionSystem';
import type { OfficeLayoutConfig, WallSegmentConfig } from '../types/office';
import { FurnitureFactory } from './FurnitureFactory';
import { makeMesh, palette, toon } from './toon';

/**
 * Constructs the 3D office environment from an `OfficeLayoutConfig` and registers
 * matching static colliders in `CollisionSystem`.
 */
export class OfficeBuilder {
  public static build(
    scene: THREE.Scene,
    collisions: CollisionSystem,
    layout: OfficeLayoutConfig,
  ): THREE.Group {
    const worldGroup = new THREE.Group();
    worldGroup.name = 'OfficeWorld';

    collisions.setFloorY(0);

    // 1. Tiled cartoon floor
    const floorTex = createFloorGridTexture();
    floorTex.repeat.set(layout.floorWidth / 2, layout.floorDepth / 2);
    const floorMat = new THREE.MeshToonMaterial({
      map: floorTex,
    });
    const floorGeo = new THREE.PlaneGeometry(layout.floorWidth, layout.floorDepth);
    floorGeo.rotateX(-Math.PI / 2);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    worldGroup.add(floor);

    // Baseboard trim & outdoor ground plane visible through windows
    const grassGeo = new THREE.PlaneGeometry(110, 110);
    grassGeo.rotateX(-Math.PI / 2);
    const grass = makeMesh(grassGeo, toon(0x86efac), 0, -0.06, 0, false, true);
    worldGroup.add(grass);

    // Decorative stylized outdoor trees outside the windows
    const treePositions: Array<[number, number, number]> = [
      [-13, -12, 1.2],
      [-5, -14, 1.45],
      [6, -13, 1.15],
      [14, -11, 1.35],
      [-15, -2, 1.3],
      [15, 1, 1.25],
    ];
    for (const [tx, tz, scale] of treePositions) {
      const tree = createStylizedOutdoorTree(scale);
      tree.position.set(tx, 0, tz);
      worldGroup.add(tree);
    }

    // Open ceiling rafters (keeps natural sunlight shadows crisp while framing the room)
    const beamMat = palette('WallAccent');
    for (let z = -4.5; z <= 4.5; z += 4.5) {
      const beam = makeMesh(
        new THREE.BoxGeometry(layout.floorWidth - 0.4, 0.16, 0.22),
        beamMat,
        0,
        layout.wallHeight - 0.1,
        z,
        false,
        false,
      );
      worldGroup.add(beam);
    }

    // 2. Walls (solid or panoramic window walls) + colliders
    for (const wall of layout.walls) {
      worldGroup.add(this.buildWallSegment(wall));
      collisions.addBoxCentered(
        wall.x,
        wall.height / 2,
        wall.z,
        wall.width,
        wall.height,
        wall.depth,
        { id: wall.id, blocksCamera: wall.height > 1.5 },
      );
    }

    // 3. Office props & furniture + colliders
    for (const prop of layout.props) {
      let propObj: THREE.Group;
      let colSize: [number, number, number] | null = null;

      switch (prop.kind) {
        case 'plant':
          propObj = FurnitureFactory.createPottedPlant();
          colSize = [0.5, 1.1, 0.5];
          break;
        case 'whiteboard':
          propObj = FurnitureFactory.createWhiteboard(prop.label);
          colSize = [1.72, 1.8, 0.45];
          break;
        case 'coffee_station':
          propObj = FurnitureFactory.createCoffeeStation();
          colSize = [1.48, 1.3, 0.68];
          break;
        case 'bookshelf':
          propObj = FurnitureFactory.createBookshelf();
          colSize = [1.26, 1.85, 0.4];
          break;
        case 'sofa':
          propObj = FurnitureFactory.createLoungeSofa();
          colSize = [1.96, 0.85, 0.84];
          break;
        case 'rug':
          propObj = FurnitureFactory.createAreaRug();
          colSize = null; // Walkable
          break;
      }

      propObj.position.set(prop.x, 0, prop.z);
      propObj.rotation.y = prop.rotationY ?? 0;
      worldGroup.add(propObj);

      if (colSize) {
        const rot = prop.rotationY ?? 0;
        const swap = Math.abs(Math.sin(rot)) > 0.7;
        const w = swap ? colSize[2] : colSize[0];
        const d = swap ? colSize[0] : colSize[2];
        const h = colSize[1];
        collisions.addBoxCentered(prop.x, h / 2, prop.z, w, h, d, {
          id: prop.id,
          blocksCamera: h > 1.4,
        });
      }
    }

    scene.add(worldGroup);
    return worldGroup;
  }

  private static buildWallSegment(wall: WallSegmentConfig): THREE.Group {
    const g = new THREE.Group();
    g.position.set(wall.x, 0, wall.z);
    const wallMat = palette(wall.colorName ?? 'WallCream');
    const trimMat = palette('DarkMetal');

    if (!wall.hasWindow || wall.height < 2.4) {
      g.add(
        makeMesh(
          new THREE.BoxGeometry(wall.width, wall.height, wall.depth),
          wallMat,
          0,
          wall.height / 2,
          0,
        ),
      );
      // Top cap on low partition walls
      if (wall.height < 2.0) {
        g.add(
          makeMesh(
            new THREE.BoxGeometry(wall.width + 0.04, 0.05, wall.depth + 0.04),
            palette('DeskWood'),
            0,
            wall.height + 0.025,
            0,
          ),
        );
      }
      return g;
    }

    // Panoramic window wall: bottom sill (0..0.95m), top header (2.85..H), side pillars, glass pane
    const sillH = 0.95;
    const winTop = wall.height - 0.65;
    const winH = winTop - sillH;
    const alongX = wall.width >= wall.depth;
    const span = alongX ? wall.width : wall.depth;
    const thick = alongX ? wall.depth : wall.width;
    const pillarSpan = Math.min(1.6, span * 0.14);
    const openSpan = span - pillarSpan * 2;

    const makeBox = (s: number, h: number, t: number, offsetAlong: number, y: number, mat: THREE.Material) => {
      const geo = alongX ? new THREE.BoxGeometry(s, h, t) : new THREE.BoxGeometry(t, h, s);
      return makeMesh(geo, mat, alongX ? offsetAlong : 0, y, alongX ? 0 : offsetAlong);
    };

    // Bottom sill & top lintel
    g.add(makeBox(span, sillH, thick, 0, sillH / 2, wallMat));
    g.add(makeBox(span, wall.height - winTop, thick, 0, winTop + (wall.height - winTop) / 2, wallMat));

    // Left & right pillars
    const sideOffset = (openSpan + pillarSpan) / 2;
    g.add(makeBox(pillarSpan, winH, thick, -sideOffset, sillH + winH / 2, wallMat));
    g.add(makeBox(pillarSpan, winH, thick, sideOffset, sillH + winH / 2, wallMat));

    // Window frame & mullions
    g.add(makeBox(openSpan + 0.06, 0.06, thick + 0.04, 0, sillH, trimMat));
    g.add(makeBox(openSpan + 0.06, 0.06, thick + 0.04, 0, winTop, trimMat));
    g.add(makeBox(0.06, winH, thick + 0.02, -openSpan / 4, sillH + winH / 2, trimMat));
    g.add(makeBox(0.06, winH, thick + 0.02, openSpan / 4, sillH + winH / 2, trimMat));

    // Translucent daylight glass
    const glassMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.22,
    });
    const glass = makeBox(openSpan, winH, 0.03, 0, sillH + winH / 2, glassMat);
    glass.castShadow = false;
    glass.receiveShadow = false;
    g.add(glass);

    return g;
  }
}

function createFloorGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 256, 256);

  // Warm subtle checker tiles
  ctx.fillStyle = '#e8eef5';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);

  ctx.strokeStyle = '#dce4ee';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeRect(128, 128, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStylizedOutdoorTree(scale: number): THREE.Group {
  const g = new THREE.Group();
  const trunk = makeMesh(
    new THREE.CylinderGeometry(0.18 * scale, 0.26 * scale, 1.8 * scale, 8),
    toon(0x78350f),
    0,
    0.9 * scale,
    0,
    false,
    false,
  );
  const crownA = makeMesh(
    new THREE.SphereGeometry(1.1 * scale, 12, 10),
    toon(0x22c55e),
    0,
    2.3 * scale,
    0,
    false,
    false,
  );
  const crownB = makeMesh(
    new THREE.SphereGeometry(0.8 * scale, 10, 8),
    toon(0x4ade80),
    0.55 * scale,
    2.8 * scale,
    0.25 * scale,
    false,
    false,
  );
  g.add(trunk, crownA, crownB);
  return g;
}

import * as THREE from 'three';
import type { MonitorScreen } from './MonitorScreen';
import { makeMesh, palette, roundedBoxGeometry, toon } from './toon';

export interface DeskStationRig {
  root: THREE.Group;
  chairPivot: THREE.Group;
  screenMesh: THREE.Mesh;
  deskHighlightRing: THREE.Mesh;
}

/**
 * Builds stylized cartoon office furniture in code from primitives (boxes, cylinders, spheres).
 * Local orientation: desk faces +Z (agent sits at -Z side facing +Z; monitor is at +Z facing -Z toward agent,
 * and we also angle or dual-mount a status LED so visitors see activity from any angle).
 */
export class FurnitureFactory {
  public static createDeskStation(monitorScreen: MonitorScreen, accentColor: number): DeskStationRig {
    const root = new THREE.Group();

    const woodMat = palette('DeskWood');
    const metalMat = palette('DarkMetal');
    const chromeMat = palette('Chrome');
    const frameMat = palette('ScreenFrame');
    const accentMat = toon(accentColor);

    // Tabletop (1.56m wide x 0.80m deep, top at y = 0.75m)
    const topGeo = roundedBoxGeometry(1.56, 0.06, 0.8, 0.04);
    const tabletop = makeMesh(topGeo, woodMat, 0, 0.72, 0);
    root.add(tabletop);

    // 4 metal legs
    const legGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.7, 10);
    const legOffsets: Array<[number, number]> = [
      [-0.7, -0.32],
      [0.7, -0.32],
      [-0.7, 0.32],
      [0.7, 0.32],
    ];
    for (const [lx, lz] of legOffsets) {
      root.add(makeMesh(legGeo, metalMat, lx, 0.35, lz));
    }

    // Monitor stand + bezel placed at +0.20 Z, facing -Z (toward seated agent) AND visible across desk
    // Actually: let's seat the agent at z = -0.52 facing +Z, and put the monitor at z = +0.18 facing -Z,
    // OR seat the agent at z = -0.50 facing +Z and angle a secondary visitor display / make main monitor slightly elevated
    // Better yet: seat the agent behind the desk (z = -0.55 facing +Z) and face the monitor toward +Z?
    // Wait: in a real office, an agent sits behind their desk facing the monitor! If the agent sits at z = -0.55 facing +Z,
    // the monitor at z = +0.18 faces -Z (toward the agent). When the player walks in front of or beside the desk,
    // they can walk around the open desk to see both the agent's face AND the live monitor screen!
    const standBase = makeMesh(roundedBoxGeometry(0.24, 0.02, 0.18, 0.03), metalMat, 0, 0.76, 0.22);
    const standNeck = makeMesh(new THREE.CylinderGeometry(0.025, 0.03, 0.24, 10), chromeMat, 0, 0.88, 0.24);
    const bezel = makeMesh(roundedBoxGeometry(0.74, 0.46, 0.04, 0.03), frameMat, 0, 1.07, 0.21);

    // Back-of-monitor glowing accent logo bar so visitors see status color from the front too
    const backLed = makeMesh(
      roundedBoxGeometry(0.28, 0.045, 0.015, 0.01),
      toon(accentColor, { emissive: accentColor, emissiveIntensity: 0.7 }),
      0,
      1.07,
      0.235,
    );

    // UV-mapped 0..1 screen plane facing -Z (toward the agent)
    const screenGeo = new THREE.PlaneGeometry(0.68, 0.41);
    const screenMesh = new THREE.Mesh(screenGeo, monitorScreen.material);
    screenMesh.position.set(0, 1.07, 0.188);
    screenMesh.rotation.y = Math.PI;

    root.add(standBase, standNeck, bezel, backLed, screenMesh);

    // Keyboard & mousepad
    const pad = makeMesh(roundedBoxGeometry(0.58, 0.008, 0.26, 0.02), palette('Trim'), 0, 0.755, -0.06);
    const keyboard = makeMesh(roundedBoxGeometry(0.36, 0.018, 0.13, 0.015), chromeMat, -0.05, 0.764, -0.05);
    const mouse = makeMesh(roundedBoxGeometry(0.065, 0.022, 0.1, 0.025), chromeMat, 0.2, 0.764, -0.05);
    root.add(pad, keyboard, mouse);

    // Little coffee mug on desk corner
    const mugGroup = new THREE.Group();
    mugGroup.position.set(-0.54, 0.75, -0.08);
    const mugBody = makeMesh(new THREE.CylinderGeometry(0.045, 0.04, 0.095, 12), accentMat, 0, 0.048, 0);
    const coffeeTop = makeMesh(new THREE.CylinderGeometry(0.039, 0.039, 0.01, 12), toon(0x451a03), 0, 0.092, 0);
    mugGroup.add(mugBody, coffeeTop);
    root.add(mugGroup);

    // Small desk lamp on right corner
    const lampBase = makeMesh(new THREE.CylinderGeometry(0.07, 0.08, 0.025, 12), metalMat, 0.58, 0.762, 0.18);
    const lampStem = makeMesh(new THREE.CylinderGeometry(0.014, 0.014, 0.32, 8), chromeMat, 0.58, 0.92, 0.18);
    const lampShade = makeMesh(new THREE.ConeGeometry(0.09, 0.12, 12), accentMat, 0.53, 1.07, 0.14);
    lampShade.rotation.z = 0.35;
    root.add(lampBase, lampStem, lampShade);

    // Ergonomic swivel office chair at z = -0.58 facing +Z
    const chairPivot = new THREE.Group();
    chairPivot.position.set(0, 0, -0.58);

    const starBase = makeMesh(new THREE.CylinderGeometry(0.26, 0.28, 0.04, 10), metalMat, 0, 0.05, 0);
    const piston = makeMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 10), chromeMat, 0, 0.24, 0);
    const seat = makeMesh(roundedBoxGeometry(0.48, 0.07, 0.46, 0.06), palette('Trim'), 0, 0.43, 0);
    const backrest = makeMesh(roundedBoxGeometry(0.44, 0.5, 0.07, 0.06), accentMat, 0, 0.72, -0.2);
    chairPivot.add(starBase, piston, seat, backrest);
    root.add(chairPivot);

    // Subtle floor highlight ring shown when player aims at this workstation
    const ringGeo = new THREE.RingGeometry(0.95, 1.05, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: accentColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    });
    const deskHighlightRing = new THREE.Mesh(ringGeo, ringMat);
    deskHighlightRing.position.set(0, 0.015, -0.18);
    root.add(deskHighlightRing);

    return { root, chairPivot, screenMesh, deskHighlightRing };
  }

  public static createPottedPlant(): THREE.Group {
    const g = new THREE.Group();
    const potMat = palette('Terracotta');
    const soilMat = toon(0x451a03);
    const leafMat = palette('LeafGreen');
    const leafDark = toon(0x16a34a);

    g.add(makeMesh(new THREE.CylinderGeometry(0.24, 0.18, 0.42, 14), potMat, 0, 0.21, 0));
    g.add(makeMesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 14), soilMat, 0, 0.41, 0));
    g.add(makeMesh(new THREE.CylinderGeometry(0.03, 0.04, 0.5, 8), soilMat, 0, 0.62, 0));

    const puffs: Array<[number, number, number, number, THREE.Material]> = [
      [0, 0.92, 0, 0.28, leafMat],
      [0.16, 0.78, 0.1, 0.2, leafDark],
      [-0.16, 0.82, -0.08, 0.21, leafDark],
      [0.06, 1.12, -0.06, 0.19, leafMat],
    ];
    for (const [px, py, pz, r, mat] of puffs) {
      g.add(makeMesh(new THREE.SphereGeometry(r, 12, 10), mat, px, py, pz));
    }
    return g;
  }

  public static createWhiteboard(title = 'AI Agent Sprint Board'): THREE.Group {
    const g = new THREE.Group();
    const metal = palette('DarkMetal');

    // Rolling stand legs
    g.add(makeMesh(new THREE.CylinderGeometry(0.025, 0.025, 1.75, 8), metal, -0.82, 0.875, 0));
    g.add(makeMesh(new THREE.CylinderGeometry(0.025, 0.025, 1.75, 8), metal, 0.82, 0.875, 0));
    g.add(makeMesh(roundedBoxGeometry(0.1, 0.04, 0.5, 0.02), metal, -0.82, 0.03, 0));
    g.add(makeMesh(roundedBoxGeometry(0.1, 0.04, 0.5, 0.02), metal, 0.82, 0.03, 0));

    // Board frame
    g.add(makeMesh(roundedBoxGeometry(1.7, 1.05, 0.05, 0.03), metal, 0, 1.35, 0));

    // Canvas diagram on board
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 320;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 512, 320);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(title, 24, 42);

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(24, 56);
    ctx.lineTo(488, 56);
    ctx.stroke();

    // Sticky notes
    const notes = [
      { x: 28, y: 78, color: '#fef08a', label: 'TODO', item: 'NavMesh Walk' },
      { x: 184, y: 78, color: '#bae6fd', label: 'ACTIVE', item: '3D Office Core' },
      { x: 340, y: 78, color: '#bbf7d0', label: 'DONE', item: 'Docker Setup' },
      { x: 184, y: 192, color: '#fed7aa', label: 'ACTIVE', item: 'WS Agent Stream' },
    ];
    for (const n of notes) {
      ctx.fillStyle = n.color;
      ctx.fillRect(n.x, n.y, 136, 92);
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 13px monospace';
      ctx.fillText(n.label, n.x + 10, n.y + 24);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(n.item, n.x + 10, n.y + 54);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const surfaceMat = new THREE.MeshBasicMaterial({ map: tex });
    const frontPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.58, 0.94), surfaceMat);
    frontPlane.position.set(0, 1.35, 0.028);
    g.add(frontPlane);

    return g;
  }

  public static createCoffeeStation(): THREE.Group {
    const g = new THREE.Group();
    const cabinet = makeMesh(roundedBoxGeometry(1.4, 0.86, 0.62, 0.04), palette('DarkMetal'), 0, 0.43, 0);
    const counter = makeMesh(roundedBoxGeometry(1.46, 0.06, 0.66, 0.03), palette('DeskWood'), 0, 0.88, 0);
    const machine = makeMesh(roundedBoxGeometry(0.42, 0.44, 0.34, 0.04), palette('Trim'), -0.32, 1.12, -0.05);
    const machineAccent = makeMesh(roundedBoxGeometry(0.36, 0.08, 0.04, 0.01), palette('Chrome'), -0.32, 1.24, 0.12);
    const powerLed = makeMesh(
      new THREE.SphereGeometry(0.022, 8, 8),
      toon(0x22c55e, { emissive: 0x22c55e, emissiveIntensity: 0.9 }),
      -0.19,
      1.24,
      0.145,
    );

    // Stacked cups
    const cupMat = palette('Whiteboard');
    g.add(
      cabinet,
      counter,
      machine,
      machineAccent,
      powerLed,
      makeMesh(new THREE.CylinderGeometry(0.045, 0.035, 0.11, 10), cupMat, 0.25, 0.96, 0),
      makeMesh(new THREE.CylinderGeometry(0.045, 0.035, 0.11, 10), cupMat, 0.37, 0.96, 0.05),
    );
    return g;
  }

  public static createBookshelf(): THREE.Group {
    const g = new THREE.Group();
    const wood = palette('DeskWood');
    // Frame
    g.add(makeMesh(roundedBoxGeometry(1.24, 1.85, 0.36, 0.03), wood, 0, 0.925, 0));
    // Inner dark backing recess visual via shelves + colorful books
    const bookColors = [0x38bdf8, 0xf97316, 0x22c55e, 0xa855f7, 0xeab308, 0xef4444];
    const shelfHeights = [0.42, 0.88, 1.34];
    shelfHeights.forEach((sy, sIdx) => {
      for (let i = 0; i < 6; i++) {
        const bw = 0.07 + ((i + sIdx) % 3) * 0.015;
        const bh = 0.24 + ((i * 2 + sIdx) % 3) * 0.04;
        const bx = -0.42 + i * 0.16;
        const color = bookColors[(i + sIdx * 2) % bookColors.length];
        g.add(makeMesh(roundedBoxGeometry(bw, bh, 0.22, 0.01), toon(color), bx, sy + bh / 2, 0.08));
      }
    });
    return g;
  }

  public static createLoungeSofa(): THREE.Group {
    const g = new THREE.Group();
    const navy = palette('FabricNavy');
    const coral = palette('CushionCoral');

    g.add(makeMesh(roundedBoxGeometry(1.95, 0.32, 0.82, 0.08), navy, 0, 0.22, 0));
    g.add(makeMesh(roundedBoxGeometry(1.95, 0.52, 0.2, 0.08), navy, 0, 0.56, -0.31));
    g.add(makeMesh(roundedBoxGeometry(0.18, 0.42, 0.82, 0.07), navy, -0.89, 0.46, 0));
    g.add(makeMesh(roundedBoxGeometry(0.18, 0.42, 0.82, 0.07), navy, 0.89, 0.46, 0));

    // Throw pillows
    const p1 = makeMesh(roundedBoxGeometry(0.3, 0.28, 0.12, 0.05), coral, -0.62, 0.5, -0.16);
    p1.rotation.z = 0.15;
    const p2 = makeMesh(roundedBoxGeometry(0.3, 0.28, 0.12, 0.05), coral, 0.62, 0.5, -0.16);
    p2.rotation.z = -0.15;
    g.add(p1, p2);
    return g;
  }

  public static createAreaRug(): THREE.Group {
    const g = new THREE.Group();
    const rug = makeMesh(
      roundedBoxGeometry(3.4, 0.016, 2.4, 0.18),
      palette('RugTeal'),
      0,
      0.008,
      0,
      false,
      true,
    );
    g.add(rug);
    return g;
  }
}

import * as THREE from 'three';

export type UpdateCallback = (dt: number, elapsed: number) => void;

export class Engine {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;

  private readonly clock = new THREE.Clock();
  private readonly updaters = new Set<UpdateCallback>();
  private running = false;

  constructor(container: HTMLElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdbeafe);
    this.scene.fog = new THREE.FogExp2(0xdbeafe, 0.014);

    this.camera = new THREE.PerspectiveCamera(
      68,
      window.innerWidth / window.innerHeight,
      0.1,
      160,
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    container.appendChild(this.renderer.domElement);

    this.setupLighting();
    window.addEventListener('resize', this.handleResize);
  }

  public onUpdate(cb: UpdateCallback): () => void {
    this.updaters.add(cb);
    return () => this.updaters.delete(cb);
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.clock.start();
    this.renderer.setAnimationLoop(this.tick);
  }

  public stop(): void {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  private setupLighting(): void {
    // Soft sky/floor bounce fill so cartoon shadows stay readable and warm
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0xcbd5e1, 1.15);
    hemi.position.set(0, 12, 0);
    this.scene.add(hemi);

    // Main directional sunlight through windows
    const sun = new THREE.DirectionalLight(0xfff7ed, 1.65);
    sun.position.set(12, 18, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 55;
    const extent = 18;
    sun.shadow.camera.left = -extent;
    sun.shadow.camera.right = extent;
    sun.shadow.camera.top = extent;
    sun.shadow.camera.bottom = -extent;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);

    // Warm interior ceiling bounce lights
    const ceilingWarmA = new THREE.PointLight(0xfef3c7, 8, 16, 1.5);
    ceilingWarmA.position.set(-4.5, 3.2, -2);
    this.scene.add(ceilingWarmA);

    const ceilingWarmB = new THREE.PointLight(0xfef3c7, 8, 16, 1.5);
    ceilingWarmB.position.set(4.5, 3.2, 2);
    this.scene.add(ceilingWarmB);
  }

  private readonly tick = (): void => {
    // Clamp delta to 50ms max so tab switches never tunnel through walls
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    for (const cb of this.updaters) {
      cb(dt, elapsed);
    }

    this.renderer.render(this.scene, this.camera);
  };

  private readonly handleResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };
}

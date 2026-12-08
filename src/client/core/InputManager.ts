export interface LookDelta {
  dx: number;
  dy: number;
}

export class InputManager {
  private readonly targetElement: HTMLElement;
  private readonly keysDown = new Set<string>();
  private pointerLocked = false;
  private uiModalOpen = false;
  private lookDx = 0;
  private lookDy = 0;

  private readonly pointerLockListeners = new Set<(locked: boolean) => void>();
  private readonly actionListeners = new Map<string, Set<() => void>>();

  constructor(targetElement: HTMLElement) {
    this.targetElement = targetElement;
    this.bindEvents();
  }

  public isKeyDown(code: string): boolean {
    if (this.uiModalOpen) return false;
    return this.keysDown.has(code);
  }

  public isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  public isUiModalOpen(): boolean {
    return this.uiModalOpen;
  }

  public setUiModalOpen(open: boolean): void {
    this.uiModalOpen = open;
    if (open) {
      this.keysDown.clear();
      this.unlockPointer();
    }
  }

  public requestPointerLock(): void {
    if (this.uiModalOpen) return;
    if (document.pointerLockElement !== this.targetElement) {
      const maybePromise = this.targetElement.requestPointerLock() as unknown;
      if (maybePromise && typeof (maybePromise as Promise<void>).catch === 'function') {
        (maybePromise as Promise<void>).catch(() => {
          // Browser may reject if rapidly toggled after Esc; safe to ignore
        });
      }
    }
  }

  public unlockPointer(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  public consumeLookDelta(): LookDelta {
    const delta = { dx: this.lookDx, dy: this.lookDy };
    this.lookDx = 0;
    this.lookDy = 0;
    return delta;
  }

  public onPointerLockChange(cb: (locked: boolean) => void): () => void {
    this.pointerLockListeners.add(cb);
    return () => this.pointerLockListeners.delete(cb);
  }

  public onAction(code: string, cb: () => void): () => void {
    let set = this.actionListeners.get(code);
    if (!set) {
      set = new Set();
      this.actionListeners.set(code, set);
    }
    set.add(cb);
    return () => set?.delete(cb);
  }

  private isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      // Intercept bare F5 so it toggles 1st/3rd-person view without reloading the page
      if (e.code === 'F5' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        if (!e.repeat && !this.uiModalOpen) {
          this.emitAction('F5');
        }
        return;
      }

      if (e.code === 'Escape' && this.uiModalOpen) {
        e.preventDefault();
        this.emitAction('EscapeModal');
        return;
      }

      if (this.isTypingTarget(e.target)) return;

      if (e.code === 'Space' && this.pointerLocked) {
        e.preventDefault();
      }

      if (!e.repeat) {
        this.keysDown.add(e.code);
        if (!this.uiModalOpen) {
          this.emitAction(e.code);
        }
      }
    });

    window.addEventListener('keyup', (e: KeyboardEvent) => {
      this.keysDown.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keysDown.clear();
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.targetElement;
      if (!this.pointerLocked) {
        this.keysDown.clear();
        this.lookDx = 0;
        this.lookDy = 0;
      }
      for (const cb of this.pointerLockListeners) {
        cb(this.pointerLocked);
      }
    });

    document.addEventListener('mousemove', (e: MouseEvent) => {
      if (!this.pointerLocked || this.uiModalOpen) return;
      // Guard against occasional Chromium pointer-lock spike (>400px jump in 1 frame)
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.lookDx += e.movementX;
      this.lookDy += e.movementY;
    });
  }

  private emitAction(code: string): void {
    const set = this.actionListeners.get(code);
    if (!set) return;
    for (const cb of set) {
      cb();
    }
  }
}

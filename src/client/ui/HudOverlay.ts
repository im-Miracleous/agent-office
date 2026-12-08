import type { AgentEntity } from '../agents/AgentEntity';
import { animateInteractPrompt, popHudBadge } from '../core/AnimationTweens';
import type { InputManager } from '../core/InputManager';
import type { CameraPerspective, InteractableTarget } from '../types/office';

export class HudOverlay {
  private readonly cameraBadgeEl: HTMLElement;
  private readonly rosterEl: HTMLElement;
  private readonly crosshairEl: HTMLElement;
  private readonly promptEl: HTMLElement;
  private readonly promptTitleEl: HTMLElement;
  private readonly promptSubtitleEl: HTMLElement;
  private readonly startBackdropEl: HTMLElement;
  private readonly startBtnEl: HTMLButtonElement;

  constructor(
    uiRoot: HTMLElement,
    officeName: string,
    input: InputManager,
  ) {
    uiRoot.innerHTML = `
      <div class="hud-topbar">
        <div class="hud-brand-group">
          <div class="hud-pill">
            <span class="hud-brand-dot"></span>
            <span>${escapeHtml(officeName)}</span>
          </div>
          <div class="hud-pill hud-camera-badge" id="hud-camera-badge">
            <span>F5 · First-Person</span>
          </div>
        </div>
        <div class="hud-roster" id="hud-roster"></div>
      </div>

      <div class="hud-crosshair" id="hud-crosshair">
        <div class="hud-crosshair-ring"></div>
      </div>

      <div class="hud-interact-prompt" id="hud-interact-prompt">
        <span class="key-cap">E</span>
        <div class="interact-text">
          <span class="interact-title" id="hud-interact-title">Talk to Agent</span>
          <span class="interact-subtitle" id="hud-interact-subtitle">Role</span>
        </div>
      </div>

      <div class="hud-controls-bar">
        <span class="control-hint"><span class="key-cap">WASD</span> Move</span>
        <span class="control-hint"><span class="key-cap">Shift</span> Sprint</span>
        <span class="control-hint"><span class="key-cap">Space</span> Jump</span>
        <span class="control-hint"><span class="key-cap">F5</span> 1P / 3P View</span>
        <span class="control-hint"><span class="key-cap">E</span> Interact</span>
        <span class="control-hint"><span class="key-cap">Esc</span> Unlock</span>
      </div>

      <div class="hud-start-backdrop" id="hud-start-backdrop">
        <div class="hud-start-card">
          <span class="hud-start-badge">Three.js · Anime.js · AI Agents</span>
          <h1>${escapeHtml(officeName)}</h1>
          <p>Walk around your 3D virtual AI studio, toggle camera perspective with <strong>F5</strong>, and collaborate directly with desk agents.</p>
          <div class="hud-start-grid">
            <div class="hud-start-item"><span class="key-cap">WASD</span><span>Walk &amp; Strafe</span></div>
            <div class="hud-start-item"><span class="key-cap">Space</span><span>Jump &amp; Gravity</span></div>
            <div class="hud-start-item"><span class="key-cap">F5</span><span>1st / 3rd Person</span></div>
            <div class="hud-start-item"><span class="key-cap">E</span><span>Talk to AI Agent</span></div>
          </div>
          <button class="btn-primary" id="hud-enter-btn">Click to Enter Office</button>
        </div>
      </div>
    `;

    this.cameraBadgeEl = uiRoot.querySelector('#hud-camera-badge')!;
    this.rosterEl = uiRoot.querySelector('#hud-roster')!;
    this.crosshairEl = uiRoot.querySelector('#hud-crosshair')!;
    this.promptEl = uiRoot.querySelector('#hud-interact-prompt')!;
    this.promptTitleEl = uiRoot.querySelector('#hud-interact-title')!;
    this.promptSubtitleEl = uiRoot.querySelector('#hud-interact-subtitle')!;
    this.startBackdropEl = uiRoot.querySelector('#hud-start-backdrop')!;
    this.startBtnEl = uiRoot.querySelector('#hud-enter-btn')!;

    this.startBtnEl.addEventListener('click', () => {
      input.requestPointerLock();
    });

    input.onPointerLockChange((locked) => {
      this.syncOverlayVisibility(locked, input.isUiModalOpen());
    });
  }

  public syncOverlayVisibility(pointerLocked: boolean, modalOpen: boolean): void {
    const showStart = !pointerLocked && !modalOpen;
    this.startBackdropEl.classList.toggle('hidden', !showStart);
    this.crosshairEl.classList.toggle('visible', pointerLocked && !modalOpen);
    if (pointerLocked) {
      this.startBtnEl.textContent = 'Click to Resume Office';
    }
  }

  public updateCameraBadge(mode: CameraPerspective): void {
    this.cameraBadgeEl.innerHTML =
      mode === 'first_person'
        ? '<span>F5 · First-Person</span>'
        : '<span>F5 · Third-Person</span>';
    popHudBadge(this.cameraBadgeEl);
  }

  public updateRoster(agents: readonly AgentEntity[]): void {
    this.rosterEl.innerHTML = agents
      .map((a) => {
        const st = a.getStatus();
        return `
          <div class="roster-chip">
            <span class="status-dot ${st}"></span>
            <span>${escapeHtml(a.profile.name)}</span>
          </div>
        `;
      })
      .join('');
  }

  public updateInteractionFocus(target: InteractableTarget | null): void {
    if (target) {
      this.crosshairEl.classList.add('active');
      this.promptTitleEl.textContent = target.title;
      this.promptSubtitleEl.textContent = target.subtitle;
      animateInteractPrompt(this.promptEl, true);
    } else {
      this.crosshairEl.classList.remove('active');
      animateInteractPrompt(this.promptEl, false);
    }
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

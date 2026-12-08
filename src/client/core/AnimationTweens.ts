import { animate, spring, utils } from 'animejs';
import type * as THREE from 'three';

/**
 * Smoothly eases the F5 First-Person (0) <-> Third-Person (1) camera boom factor.
 */
export function tweenCameraBoom(
  boomState: { factor: number },
  targetFactor: number,
): void {
  utils.remove(boomState);
  animate(boomState, {
    factor: targetFactor,
    duration: 380,
    ease: 'outQuint',
  });
}

/**
 * Spring-bounces a Three.js Object3D scale vector (e.g. agent status orb or hovered desk badge).
 */
export function bounceScale3D(scale: THREE.Vector3, peak = 1.32, base = 1): void {
  utils.remove(scale);
  scale.set(peak, peak, peak);
  animate(scale, {
    x: base,
    y: base,
    z: base,
    ease: spring({ stiffness: 280, damping: 14, mass: 1 }),
  });
}

/**
 * Playful swivel kick around Y for chairs or interactive props when triggered.
 */
export function swivelKickY(
  rotation: THREE.Euler,
  restYaw: number,
  kickRadians = 0.2,
): void {
  utils.remove(rotation);
  animate(rotation, {
    y: [restYaw + kickRadians, restYaw],
    ease: spring({ stiffness: 220, damping: 13, mass: 1 }),
  });
}

/**
 * Slides the Agent Chat/Task Drawer into view.
 */
export function animateDrawerOpen(drawerEl: HTMLElement): void {
  utils.remove(drawerEl);
  drawerEl.classList.add('open');
  animate(drawerEl, {
    translateX: [420, 0],
    opacity: [0, 1],
    duration: 320,
    ease: 'outQuart',
  });
}

/**
 * Slides the Agent Chat/Task Drawer out of view and invokes `onDone`.
 */
export function animateDrawerClose(drawerEl: HTMLElement, onDone: () => void): void {
  utils.remove(drawerEl);
  animate(drawerEl, {
    translateX: 420,
    opacity: 0,
    duration: 220,
    ease: 'inCubic',
    onComplete: () => {
      drawerEl.classList.remove('open');
      onDone();
    },
  });
}

/**
 * Animates the `[E] Interact` center prompt in or out.
 */
export function animateInteractPrompt(promptEl: HTMLElement, show: boolean): void {
  utils.remove(promptEl);
  if (show) {
    animate(promptEl, {
      opacity: 1,
      translateY: [8, 0],
      scale: [0.94, 1],
      duration: 180,
      ease: 'outBack(1.6)',
    });
  } else {
    animate(promptEl, {
      opacity: 0,
      translateY: 6,
      scale: 0.96,
      duration: 130,
      ease: 'inQuad',
    });
  }
}

/**
 * Pops a HUD pill (e.g. when pressing F5 to toggle camera mode).
 */
export function popHudBadge(el: HTMLElement): void {
  utils.remove(el);
  animate(el, {
    scale: [1.14, 1],
    duration: 280,
    ease: 'outBack(2)',
  });
}

// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { InputManager } from '../src/client/core/InputManager';

describe('InputManager', () => {
  it('intercepts bare F5 with preventDefault() and emits F5 action without reloading', () => {
    const canvas = document.createElement('canvas');
    const input = new InputManager(canvas);

    const onF5 = vi.fn();
    input.onAction('F5', onF5);

    const ev = new KeyboardEvent('keydown', {
      code: 'F5',
      cancelable: true,
    });
    window.dispatchEvent(ev);

    expect(ev.defaultPrevented).toBe(true);
    expect(onF5).toHaveBeenCalledTimes(1);
  });

  it('does not intercept Ctrl+F5 hard reload and suppresses WASD while modal is open', () => {
    const canvas = document.createElement('canvas');
    const input = new InputManager(canvas);

    const ctrlF5 = new KeyboardEvent('keydown', {
      code: 'F5',
      ctrlKey: true,
      cancelable: true,
    });
    window.dispatchEvent(ctrlF5);
    expect(ctrlF5.defaultPrevented).toBe(false);

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    expect(input.isKeyDown('KeyW')).toBe(true);

    input.setUiModalOpen(true);
    expect(input.isKeyDown('KeyW')).toBe(false);
  });
});

// Keyboard and pointer input. Held keys become the kart controls (throttle, brake,
// steering, drift); Space queues a one-shot item press; the pointer is reported in logical
// field coordinates for the title and results buttons. A window blur clears every held key
// so an alt-tab never leaves the beetles pinned.

import { FIELD } from './config.js';

const KEY_UP = new Set(['ArrowUp', 'KeyW']);
const KEY_DOWN = new Set(['ArrowDown', 'KeyS']);
const KEY_LEFT = new Set(['ArrowLeft', 'KeyA']);
const KEY_RIGHT = new Set(['ArrowRight', 'KeyD']);
const KEY_DRIFT = new Set(['ShiftLeft', 'ShiftRight', 'KeyX']);
const PREVENT = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
]);

export function createInput(canvas) {
  const held = new Set();
  let useQueued = false;
  let useEdge = false;
  let click = null;
  const pointer = { x: 0, y: 0, inside: false };

  function toField(event) {
    const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: FIELD.width, height: FIELD.height };
    const w = Math.max(1, rect.width || FIELD.width);
    const h = Math.max(1, rect.height || FIELD.height);
    return {
      x: ((event.clientX || 0) - (rect.left || 0)) / w * FIELD.width,
      y: ((event.clientY || 0) - (rect.top || 0)) / h * FIELD.height,
    };
  }

  window.addEventListener('keydown', (e) => {
    held.add(e.code);
    if (e.code === 'Space' && !e.repeat) useQueued = true;
    if (PREVENT.has(e.code) && e.preventDefault) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    held.delete(e.code);
  });
  window.addEventListener('blur', () => {
    held.clear();
    useQueued = false;
  });
  if (canvas.addEventListener) {
    canvas.addEventListener('pointermove', (e) => {
      const f = toField(e);
      pointer.x = f.x;
      pointer.y = f.y;
      pointer.inside = true;
    });
    canvas.addEventListener('pointerdown', (e) => {
      const f = toField(e);
      pointer.x = f.x;
      pointer.y = f.y;
      pointer.inside = true;
      click = f;
    });
  }

  return {
    /** The kart controls snapshot for this frame. */
    controls() {
      return {
        throttle: held.has('ArrowUp') || held.has('KeyW') ? 1 : 0,
        brake: held.has('ArrowDown') || held.has('KeyS') ? 1 : 0,
        steer: (held.has('ArrowRight') || held.has('KeyD') ? 1 : 0)
          - (held.has('ArrowLeft') || held.has('KeyA') ? 1 : 0),
        drift: held.has('ShiftLeft') || held.has('ShiftRight') || held.has('KeyX'),
      };
    },
    /** True once per Space press (edge, consumed by the caller). */
    takeUse() {
      const out = useQueued || useEdge;
      useQueued = false;
      useEdge = false;
      return out;
    },
    /** The latest click in field coordinates, consumed by the caller. */
    takeClick() {
      const out = click;
      click = null;
      return out;
    },
    pointer,
    clear() {
      held.clear();
      useQueued = false;
    },
    /** Test hook: pretend a key went down/up (used by the headless boot probe). */
    _testKey(code, down) {
      if (down) {
        held.add(code);
        if (code === 'Space') useQueued = true;
      } else {
        held.delete(code);
      }
    },
  };
}

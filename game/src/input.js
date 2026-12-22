// Keyboard and pointer input. Held keys become the kart controls (throttle, brake, steering,
// drift); one-shot presses queue as bit flags and are taken once per frame, so a press between
// two frames is neither lost nor counted twice. The pointer is reported in logical field
// coordinates for the title and results buttons.
import { FIELD } from './config.js';

export const A_CONFIRM = 1;
export const A_ITEM = 2;
export const A_MUTE = 4;
export const A_RESTART = 8;
export const A_LEFT = 16;
export const A_RIGHT = 32;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const DRIFT = new Set(['ShiftLeft', 'ShiftRight']);

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false, drift: false, space: false };
  let actions = 0;
  let click = false;
  const pointer = { x: 0, y: 0, down: false };
  const controls = { throttle: 0, brake: 0, steer: 0, drift: false };

  function toField(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / Math.max(1, rect.width) * FIELD.width,
      y: (event.clientY - rect.top) / Math.max(1, rect.height) * FIELD.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (LEFT.has(event.code)) { held.left = true; if (!event.repeat) actions |= A_LEFT; }
    else if (RIGHT.has(event.code)) { held.right = true; if (!event.repeat) actions |= A_RIGHT; }
    else if (DRIFT.has(event.code)) held.drift = true;
    else if (event.code === 'Space') {
      held.space = true;
      if (!event.repeat) actions |= A_ITEM | A_CONFIRM;
    } else if (event.code === 'Enter') {
      if (!event.repeat) actions |= A_CONFIRM;
    } else if (event.code === 'KeyM') {
      if (!event.repeat) actions |= A_MUTE;
    } else if (event.code === 'KeyR') {
      if (!event.repeat) actions |= A_RESTART | A_CONFIRM;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
    else if (DRIFT.has(event.code)) held.drift = false;
    else if (event.code === 'Space') held.space = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.up = false;
    held.down = false;
    held.left = false;
    held.right = false;
    held.drift = false;
    held.space = false;
    pointer.down = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = toField(event);
    pointer.x = p.x;
    pointer.y = p.y;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toField(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.down = true;
    click = true;
  });
  window.addEventListener('pointerup', () => {
    pointer.down = false;
  });

  return {
    /** The live kart controls, rebuilt into one reused object every frame. */
    controls() {
      controls.throttle = held.up ? 1 : 0;
      controls.brake = held.down ? 1 : 0;
      controls.steer = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      controls.drift = held.drift || held.space;
      return controls;
    },
    /** The one-shot key presses since the last call, as A_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Whether a click happened since the last call (the pointer's field position is live). */
    takePointerClick() {
      const taken = click;
      click = false;
      return taken;
    },
    pointer,
  };
}

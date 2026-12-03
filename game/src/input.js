// Input for APEX DRIFT: keyboard driving plus mouse clicks on the menus.
//
// Keyboard: arrows / WASD to drive, R restart, Esc pause, Enter to race,
// 1/2/3 pick a track, Tab cycles the car on the title screen. Mouse: click
// the track cards, car cards and buttons. The module only records state;
// main.js decides what each key means on each screen.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';
export const ACTION_TITLE = 'title';
export const ACTION_TRACK_1 = 'track1';
export const ACTION_TRACK_2 = 'track2';
export const ACTION_TRACK_3 = 'track3';
export const ACTION_CAR_NEXT = 'carNext';

/** Create the input state. `canvas` gets the listeners. */
export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // edge-triggered: consumed once by main.js
  let mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };

  const KEY_ACTIONS = {
    Enter: ACTION_CONFIRM,
    Escape: ACTION_PAUSE,
    KeyR: ACTION_RESTART,
    KeyT: ACTION_TITLE,
    Digit1: ACTION_TRACK_1,
    Digit2: ACTION_TRACK_2,
    Digit3: ACTION_TRACK_3,
    Tab: ACTION_CAR_NEXT,
  };

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) {
      const action = KEY_ACTIONS[event.code];
      if (action) pressed.add(action);
    }
    keys.add(event.code);
  }
  function onKeyUp(event) {
    keys.delete(event.code);
  }
  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) * (canvas.width / Math.max(1, rect.width));
    mouse.y = (event.clientY - rect.top) * (canvas.height / Math.max(1, rect.height));
  }
  function onClick(event) {
    onMouseMove(event);
    mouse.clicked = true;
    mouse.clickX = mouse.x;
    mouse.clickY = mouse.y;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('click', onClick);

  /** Driving controls for this frame: throttle, brake, steer (-1..1). */
  function driveControls() {
    const up = keys.has('ArrowUp') || keys.has('KeyW');
    const down = keys.has('ArrowDown') || keys.has('KeyS');
    const left = keys.has('ArrowLeft') || keys.has('KeyA');
    const right = keys.has('ArrowRight') || keys.has('KeyD');
    return {
      throttle: up ? 1 : 0,
      brake: down ? 1 : 0,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
    };
  }

  /** Take and clear one edge-triggered action, if it was pressed. */
  function takeAction(action) {
    if (pressed.has(action)) {
      pressed.delete(action);
      return true;
    }
    return false;
  }

  /** Take and clear a mouse click, returning its canvas coordinates. */
  function takeClick() {
    if (!mouse.clicked) return null;
    mouse.clicked = false;
    return { x: mouse.clickX, y: mouse.clickY };
  }

  /** True while the given key is held (for autopilot-free testing hooks). */
  function isDown(code) {
    return keys.has(code);
  }

  return { driveControls, takeAction, takeClick, isDown };
}

/** Hit-test: is a point inside a rectangle? */
export function insideRect(px, py, rect) {
  return !!rect && px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

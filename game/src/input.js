// Emberfall Isle — keyboard and mouse: one place that turns keys and clicks into an input.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

export function createInput(canvas) {
  const keys = new Set();
  // Tap keys (attack, eat) latch on keydown and are consumed on the next read, so a quick
  // tap between frames is never lost.
  const taps = new Set();
  const actions = { value: 0 };
  let mouse = { x: 0, y: 0, clicked: false };
  let buildSelect = 'campfire';

  const keyMap = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    KeyE: 'gather',
    Space: 'attack',
    KeyQ: 'eat',
    Digit1: 'build1', Digit2: 'build2', Digit3: 'build3',
    Enter: 'confirm', Escape: 'pause', KeyP: 'pause',
  };

  window.addEventListener('keydown', (event) => {
    const name = keyMap[event.code];
    if (!name) return;
    if (name === 'confirm') actions.value |= ACTION_CONFIRM;
    else if (name === 'pause') actions.value |= ACTION_PAUSE;
    else if (name === 'build1') buildSelect = 'campfire';
    else if (name === 'build2') buildSelect = 'wall';
    else if (name === 'build3') buildSelect = 'shelter';
    else if (name === 'attack' || name === 'eat') taps.add(name);
    else keys.add(name);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(keyMap[event.code]);
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) mouse.clicked = true;
  });
  window.addEventListener('blur', () => keys.clear());

  return {
    direction() {
      const mx = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
      const my = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
      return { mx, my };
    },
    gather() { return keys.has('gather'); },
    attack() { if (!taps.has('attack')) return false; taps.delete('attack'); return true; },
    eat() { if (!taps.has('eat')) return false; taps.delete('eat'); return true; },
    buildSelect() { return buildSelect; },
    mouse() { return mouse; },
    takeMouseClick() {
      const clicked = mouse.clicked;
      mouse.clicked = false;
      return clicked;
    },
    takeActions() {
      const value = actions.value;
      actions.value = 0;
      return value;
    },
  };
}

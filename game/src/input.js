// Ember Ridge Rush — input.js
// Keyboard + mouse state. The game polls this object each frame; nothing
// here knows about screens or race rules, it only reports what is held,
// what was just pressed, and where the mouse clicked.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // keys pressed since the last frame's consume
  const input = {
    // Held-state helpers the physics and menus read every frame.
    get up() { return keys.has('ArrowUp') || keys.has('KeyW'); },
    get down() { return keys.has('ArrowDown') || keys.has('KeyS'); },
    get left() { return keys.has('ArrowLeft') || keys.has('KeyA'); },
    get right() { return keys.has('ArrowRight') || keys.has('KeyD'); },
    get handbrake() { return keys.has('Space'); },
    get enter() { return keys.has('Enter'); },
    mouse: { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 },
    // True once for the frame after the key goes down.
    wasPressed(code) { return pressed.has(code); },
    // Called at the end of each frame: edge triggers live for one frame.
    endFrame() { pressed.clear(); input.mouse.clicked = false; },
    attach() {
      window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
          e.preventDefault();
        }
        if (!e.repeat) pressed.add(e.code);
        keys.add(e.code);
      });
      window.addEventListener('keyup', (e) => keys.delete(e.code));
      window.addEventListener('blur', () => keys.clear());
      canvas.addEventListener('pointerdown', (e) => {
        const rect = canvas.getBoundingClientRect();
        const sx = canvas.width / rect.width;
        const sy = canvas.height / rect.height;
        input.mouse.x = (e.clientX - rect.left) * sx;
        input.mouse.y = (e.clientY - rect.top) * sy;
        input.mouse.clickX = input.mouse.x;
        input.mouse.clickY = input.mouse.y;
        input.mouse.clicked = true;
      });
    },
  };
  return input;
}

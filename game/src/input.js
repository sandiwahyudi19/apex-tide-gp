// Apex Tide GP — input.js
// Keyboard, mouse and touch in one place. The game reads a plain object
// each frame ({ up, down, left, right, handbrake, nitro }) and asks about
// single presses (Enter, R, P, M, arrows on menus) through edge-triggered
// flags the game clears after reading.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set(); // keys pressed since the last read
    this.touch = { left: false, right: false, up: false, down: false, nitro: false };
    this.mouse = { x: 0, y: 0, clicked: false };
    this.isTouch = false;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.key.toLowerCase());
      this.keys.add(e.key.toLowerCase());
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    });
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
      this.mouse.clicked = true;
    });
    canvas.addEventListener('touchstart', (e) => {
      this.isTouch = true;
      e.preventDefault();
      this.updateTouch(e);
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      this.updateTouch(e);
    }, { passive: false });
    canvas.addEventListener('touchend', (e) => {
      e.preventDefault();
      this.updateTouch(e);
      if (e.touches.length === 0) {
        this.touch = { left: false, right: false, up: false, down: false, nitro: false };
      }
    }, { passive: false });
  }

  // Touch zones are drawn by render.js: left/right steer on the left half,
  // gas / brake / nitro on the right half.
  updateTouch(e) {
    const r = this.canvas.getBoundingClientRect();
    const t = { left: false, right: false, up: false, down: false, nitro: false };
    for (const touch of e.touches) {
      const x = (touch.clientX - r.left) * (this.canvas.width / r.width);
      const y = (touch.clientY - r.top) * (this.canvas.height / r.height);
      if (y > 560) {
        if (x < 240) t.left = true;
        else if (x < 430) t.right = true;
        else if (x > 1040) t.nitro = true;
        else if (x > 850) t.up = true;
        else if (x > 660) t.down = true;
      }
    }
    this.touch = t;
  }

  down(key) {
    return this.keys.has(key);
  }

  // True once per physical press; the game consumes it.
  wasPressed(key) {
    return this.pressed.has(key.toLowerCase());
  }

  consumePressed() {
    this.pressed.clear();
  }

  consumeClick() {
    const c = this.mouse.clicked;
    this.mouse.clicked = false;
    return c;
  }

  // The driving state for this frame.
  drive() {
    return {
      up: this.down('arrowup') || this.down('w') || this.touch.up,
      down: this.down('arrowdown') || this.down('s') || this.touch.down,
      left: this.down('arrowleft') || this.down('a') || this.touch.left,
      right: this.down('arrowright') || this.down('d') || this.touch.right,
      handbrake: this.down(' ') || this.down('shift'),
      nitro: this.down('n') || this.touch.nitro,
    };
  }
}

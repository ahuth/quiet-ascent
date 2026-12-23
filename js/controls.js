// Unified Input Manager: Gamepad API + Keyboard & Mouse (Pointer Lock + Drag fallback)
(function () {
  window.QuietAscent = window.QuietAscent || {};

  class InputManager {
    constructor(canvas) {
      this.canvas = canvas;
      this.keys = {};
      this.prevKeys = {};

      // Mouse look accumulators
      this.mouseDeltaX = 0;
      this.mouseDeltaY = 0;
      this.isPointerLocked = false;
      this.isDragging = false;
      this.lastMouseX = 0;
      this.lastMouseY = 0;
      this.mouseGrappleQueued = false;

      // Gamepad state
      this.gamepadConnected = false;
      this.gamepadIndex = null;
      this.prevGpButtons = [];
      this.lastInputMode = 'keyboard'; // 'keyboard' | 'gamepad'

      // Per-frame unified state
      this.moveX = 0;
      this.moveZ = 0;
      this.lookX = 0;
      this.lookY = 0;
      this.jumpHeld = false;
      this.jumpPressed = false;
      this.interactPressed = false;
      this.grapplePressed = false;
      this.grappleHeld = false;
      this.respawnPressed = false;
      this.cancelPressed = false;
      this.helpPressed = false;
      this.mutePressed = false;

      this.onGamepadChange = null;

      this._bindEvents();
    }

    _bindEvents() {
      window.addEventListener('keydown', (e) => {
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
          e.preventDefault();
        }
        this.keys[e.code] = true;
        this.lastInputMode = 'keyboard';
      });

      window.addEventListener('keyup', (e) => {
        this.keys[e.code] = false;
      });

      window.addEventListener('blur', () => {
        this.keys = {};
        this.isDragging = false;
      });

      // Pointer lock for smooth 3D camera
      document.addEventListener('pointerlockchange', () => {
        this.isPointerLocked = document.pointerLockElement === this.canvas;
      });

      this.canvas.addEventListener('mousedown', (e) => {
        this.lastInputMode = 'keyboard';
        if (e.button === 2) {
          this.mouseGrappleQueued = true;
          return;
        }
        if (e.button === 0) {
          if (this.isPointerLocked) {
            this.mouseGrappleQueued = true;
          } else {
            this.isDragging = true;
            this.lastMouseX = e.clientX;
            this.lastMouseY = e.clientY;
            // Request pointer lock on click when playing
            if (this.allowPointerLock && this.canvas.requestPointerLock) {
              try {
                this.canvas.requestPointerLock();
              } catch (_) {
                // fallback to drag
              }
            }
          }
        }
      });

      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      window.addEventListener('mouseup', () => {
        this.isDragging = false;
      });

      window.addEventListener('mousemove', (e) => {
        if (this.isPointerLocked) {
          this.mouseDeltaX += e.movementX || 0;
          this.mouseDeltaY += e.movementY || 0;
        } else if (this.isDragging) {
          const dx = e.clientX - this.lastMouseX;
          const dy = e.clientY - this.lastMouseY;
          this.lastMouseX = e.clientX;
          this.lastMouseY = e.clientY;
          this.mouseDeltaX += dx * 1.3;
          this.mouseDeltaY += dy * 1.3;
        }
      });

      window.addEventListener('gamepadconnected', (e) => {
        this.gamepadConnected = true;
        this.gamepadIndex = e.gamepad.index;
        this.lastInputMode = 'gamepad';
        if (this.onGamepadChange) this.onGamepadChange(true, e.gamepad.id);
      });

      window.addEventListener('gamepaddisconnected', (e) => {
        if (this.gamepadIndex === e.gamepad.index) {
          this.gamepadConnected = false;
          this.gamepadIndex = null;
          if (this.onGamepadChange) this.onGamepadChange(false, '');
        }
      });
    }

    _keyJustPressed(code) {
      return !!this.keys[code] && !this.prevKeys[code];
    }

    _applyDeadzone(x, y, dz = 0.15) {
      const mag = Math.hypot(x, y);
      if (mag < dz) return { x: 0, y: 0 };
      const scaled = Math.min(1, (mag - dz) / (1 - dz));
      // Gentle quadratic curve for precise walking & full speed running
      const curved = scaled * (0.4 + 0.6 * scaled);
      return { x: (x / mag) * curved, y: (y / mag) * curved };
    }

    poll(dt) {
      // 1. Keyboard movement
      let kbX = 0;
      let kbZ = 0;
      if (this.keys['KeyA']) kbX -= 1;
      if (this.keys['KeyD']) kbX += 1;
      if (this.keys['KeyW']) kbZ -= 1;
      if (this.keys['KeyS']) kbZ += 1;
      const kbLen = Math.hypot(kbX, kbZ);
      if (kbLen > 1) {
        kbX /= kbLen;
        kbZ /= kbLen;
      }

      // Keyboard camera look (Arrow keys)
      let lookX = this.mouseDeltaX * 0.0028;
      let lookY = this.mouseDeltaY * 0.0024;
      this.mouseDeltaX = 0;
      this.mouseDeltaY = 0;

      const arrowSpeed = 2.1 * dt;
      if (this.keys['ArrowLeft']) lookX -= arrowSpeed;
      if (this.keys['ArrowRight']) lookX += arrowSpeed;
      if (this.keys['ArrowUp']) lookY -= arrowSpeed * 0.75;
      if (this.keys['ArrowDown']) lookY += arrowSpeed * 0.75;

      let jumpHeld = !!this.keys['Space'];
      let jumpPressed = this._keyJustPressed('Space');
      let interactPressed = this._keyJustPressed('KeyE') || this._keyJustPressed('KeyF');
      // Unified Use button (E / F) also triggers Grapple when targeting a ring, plus Click / Q / Shift
      let grappleHeld =
        !!this.keys['KeyE'] ||
        !!this.keys['KeyF'] ||
        !!this.keys['KeyQ'] ||
        !!this.keys['ShiftLeft'] ||
        !!this.keys['ShiftRight'];
      let grapplePressed =
        interactPressed ||
        this._keyJustPressed('KeyQ') ||
        this._keyJustPressed('ShiftLeft') ||
        this._keyJustPressed('ShiftRight') ||
        this.mouseGrappleQueued;
      this.mouseGrappleQueued = false;

      let respawnPressed = this._keyJustPressed('KeyR');
      let cancelPressed = this._keyJustPressed('Escape');
      let helpPressed = this._keyJustPressed('KeyH');
      let mutePressed = this._keyJustPressed('KeyM');

      // 2. Gamepad API polling
      let gpMoveX = 0;
      let gpMoveZ = 0;
      const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
      let gp = this.gamepadIndex !== null ? gamepads[this.gamepadIndex] : null;
      if (!gp) {
        for (let i = 0; i < gamepads.length; i++) {
          if (gamepads[i] && gamepads[i].connected) {
            gp = gamepads[i];
            this.gamepadIndex = gp.index;
            if (!this.gamepadConnected) {
              this.gamepadConnected = true;
              if (this.onGamepadChange) this.onGamepadChange(true, gp.id);
            }
            break;
          }
        }
      }

      if (gp && gp.connected) {
        const ls = this._applyDeadzone(gp.axes[0] || 0, gp.axes[1] || 0, 0.15);
        const rs = this._applyDeadzone(gp.axes[2] || 0, gp.axes[3] || 0, 0.14);

        gpMoveX = ls.x;
        gpMoveZ = ls.y;

        if (Math.abs(ls.x) > 0.05 || Math.abs(ls.y) > 0.05 || Math.abs(rs.x) > 0.05 || Math.abs(rs.y) > 0.05) {
          this.lastInputMode = 'gamepad';
        }

        const gpLookSpeed = 2.65 * dt;
        lookX += rs.x * gpLookSpeed;
        lookY += rs.y * gpLookSpeed * 0.82;

        const btn = (idx) => !!(gp.buttons[idx] && (gp.buttons[idx].pressed || gp.buttons[idx].value > 0.35));
        const btnJust = (idx) => btn(idx) && !this.prevGpButtons[idx];

        if (gp.buttons.some((b) => b && b.pressed)) {
          this.lastInputMode = 'gamepad';
        }

        // A / Cross (0) = Jump
        if (btn(0)) jumpHeld = true;
        if (btnJust(0)) jumpPressed = true;

        // X / Square (2) or Y / Triangle (3) = Interact
        if (btnJust(2) || btnJust(3)) interactPressed = true;

        // RB (5), RT (7), LB (4), LT (6), B (1) = Grapple
        if (btn(5) || btn(7) || btn(4) || btn(6) || btn(1)) grappleHeld = true;
        if (btnJust(5) || btnJust(7) || btnJust(4) || btnJust(6) || btnJust(1)) grapplePressed = true;

        // Select / Back (8) = Respawn at last camp
        if (btnJust(8)) respawnPressed = true;

        // B (1) or Start (9) = Cancel / Close modal
        if (btnJust(1) || btnJust(9)) cancelPressed = true;

        this.prevGpButtons = gp.buttons.map((b) => !!(b && (b.pressed || b.value > 0.35)));
      }

      // Combine movement (prefer whichever stick/keys has larger input)
      if (Math.hypot(gpMoveX, gpMoveZ) > Math.hypot(kbX, kbZ)) {
        this.moveX = gpMoveX;
        this.moveZ = gpMoveZ;
      } else {
        this.moveX = kbX;
        this.moveZ = kbZ;
      }

      this.lookX = lookX;
      this.lookY = lookY;
      this.jumpHeld = jumpHeld;
      this.jumpPressed = jumpPressed;
      this.interactPressed = interactPressed;
      this.grappleHeld = grappleHeld;
      this.grapplePressed = grapplePressed;
      this.respawnPressed = respawnPressed;
      this.cancelPressed = cancelPressed;
      this.helpPressed = helpPressed;
      this.mutePressed = mutePressed;

      // Save key state for next frame's edge detection
      this.prevKeys = Object.assign({}, this.keys);
    }
  }

  window.QuietAscent.InputManager = InputManager;
})();

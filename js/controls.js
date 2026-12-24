// Unified Input Manager: Keyboard & Mouse (Pointer Lock + Drag fallback) + Gamepad API
// Phase 1 Moveset: Move, Look, Jump, Crouch (+ Jump while running = Long Jump), Interact, Return to Camp
(function () {
  window.QuietAscent = window.QuietAscent || {};

  class InputManager {
    constructor(canvas) {
      this.canvas = canvas;
      this.keys = {};
      this.prevKeys = {};

      // Mouse look state
      this.mouseDeltaX = 0;
      this.mouseDeltaY = 0;
      this.isPointerLocked = false;
      this.isDragging = false;
      this.lastMouseX = 0;
      this.lastMouseY = 0;
      this.allowPointerLock = false;

      // Gamepad state
      this.gamepadConnected = false;
      this.gamepadIndex = null;
      this.gamepadType = 'generic'; // 'playstation' | 'generic'
      this.prevGpButtons = [];
      this.lastInputMode = 'keyboard'; // 'keyboard' | 'gamepad'

      // Unified per-frame outputs
      this.moveX = 0;
      this.moveZ = 0;
      this.lookX = 0;
      this.lookY = 0;
      this.hasLookInput = false;

      this.jumpHeld = false;
      this.jumpPressed = false;
      this.crouchHeld = false;
      this.crouchPressed = false;
      this.interactPressed = false;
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

      document.addEventListener('pointerlockchange', () => {
        this.isPointerLocked = document.pointerLockElement === this.canvas;
      });

      this.canvas.addEventListener('mousedown', (e) => {
        this.lastInputMode = 'keyboard';
        if (e.button === 0 && !this.isPointerLocked) {
          this.isDragging = true;
          this.lastMouseX = e.clientX;
          this.lastMouseY = e.clientY;
          if (this.allowPointerLock && this.canvas.requestPointerLock) {
            try {
              this.canvas.requestPointerLock();
            } catch (_) {
              // drag fallback handles it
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
          this.mouseDeltaX += dx * 1.25;
          this.mouseDeltaY += dy * 1.25;
        }
      });

      window.addEventListener('gamepadconnected', (e) => {
        this.gamepadConnected = true;
        this.gamepadIndex = e.gamepad.index;
        this.gamepadType = /dualsense|dualshock|playstation|054c|sony/i.test(e.gamepad.id || '') ? 'playstation' : 'generic';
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
      const curved = scaled * (0.42 + 0.58 * scaled);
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

      // Mouse & Arrow look
      let lookX = this.mouseDeltaX * 0.0027;
      let lookY = this.mouseDeltaY * 0.0023;
      this.mouseDeltaX = 0;
      this.mouseDeltaY = 0;

      const arrowSpeed = 2.15 * dt;
      if (this.keys['ArrowLeft']) lookX -= arrowSpeed;
      if (this.keys['ArrowRight']) lookX += arrowSpeed;
      if (this.keys['ArrowUp']) lookY -= arrowSpeed * 0.78;
      if (this.keys['ArrowDown']) lookY += arrowSpeed * 0.78;

      let jumpHeld = !!this.keys['Space'];
      let jumpPressed = this._keyJustPressed('Space');

      // Crouch: C, Left/Right Ctrl, or Left/Right Shift (super comfortable for Shift+Space or Ctrl+Space Long Jump!)
      let crouchHeld =
        !!this.keys['KeyC'] ||
        !!this.keys['ControlLeft'] ||
        !!this.keys['ControlRight'] ||
        !!this.keys['ShiftLeft'] ||
        !!this.keys['ShiftRight'];
      let crouchPressed =
        this._keyJustPressed('KeyC') ||
        this._keyJustPressed('ControlLeft') ||
        this._keyJustPressed('ControlRight') ||
        this._keyJustPressed('ShiftLeft') ||
        this._keyJustPressed('ShiftRight');

      let interactPressed = this._keyJustPressed('KeyE') || this._keyJustPressed('KeyF');
      let respawnPressed = this._keyJustPressed('KeyR');
      let cancelPressed = this._keyJustPressed('Escape');
      let helpPressed = this._keyJustPressed('KeyH');
      let mutePressed = this._keyJustPressed('KeyM');

      // 2. Gamepad polling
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
              this.gamepadType = /dualsense|dualshock|playstation|054c|sony/i.test(gp.id || '') ? 'playstation' : 'generic';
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

        const gpLookSpeed = 2.6 * dt;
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

        // B / Circle (1), LT (6), LB (4) = Crouch (LT/LB+A or B+A makes Long Jump effortless!)
        if (btn(1) || btn(6) || btn(4)) crouchHeld = true;
        if (btnJust(1) || btnJust(6) || btnJust(4)) crouchPressed = true;

        // X / Square (2) or Y / Triangle (3) = Interact
        if (btnJust(2) || btnJust(3)) interactPressed = true;

        // Select / Back (8) = Respawn at last camp
        if (btnJust(8)) respawnPressed = true;

        // B (1) or Start (9) = Cancel modal / exit vista
        if (btnJust(1) || btnJust(9)) cancelPressed = true;

        this.prevGpButtons.length = gp.buttons.length;
        for (let i = 0; i < gp.buttons.length; i++) {
          const b = gp.buttons[i];
          this.prevGpButtons[i] = !!(b && (b.pressed || b.value > 0.35));
        }
      }

      if (Math.hypot(gpMoveX, gpMoveZ) > Math.hypot(kbX, kbZ)) {
        this.moveX = gpMoveX;
        this.moveZ = gpMoveZ;
      } else {
        this.moveX = kbX;
        this.moveZ = kbZ;
      }

      this.lookX = lookX;
      this.lookY = lookY;
      this.hasLookInput = Math.abs(lookX) > 0.0004 || Math.abs(lookY) > 0.0004;
      this.jumpHeld = jumpHeld;
      this.jumpPressed = jumpPressed;
      this.crouchHeld = crouchHeld;
      this.crouchPressed = crouchPressed;
      this.interactPressed = interactPressed;
      this.respawnPressed = respawnPressed;
      this.cancelPressed = cancelPressed;
      this.helpPressed = helpPressed;
      this.mutePressed = mutePressed;

      for (const k in this.prevKeys) {
        this.prevKeys[k] = false;
      }
      for (const k in this.keys) {
        this.prevKeys[k] = this.keys[k];
      }
    }
  }

  window.QuietAscent.InputManager = InputManager;
})();

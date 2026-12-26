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
      this.lastInputMode = 'keyboard'; // 'keyboard' | 'gamepad' | 'touch'

      // Touch state (Left: hold = forward, swipe up = jump, swipe down = slide, down->up = long jump; Right: swipe + hold = camera turn)
      this.touchMoveTouch = null;
      this.touchRightTouch = null;
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
      this.touchLookDeltaX = 0;
      this.touchLookDeltaY = 0;
      this.touchJumpHeld = false;
      this.touchJumpJustPressed = false;
      this.touchJumpHoldTimer = 0;
      this.touchCrouchHeld = false;
      this.touchCrouchJustPressed = false;
      this._touchCrouchReleaseNext = false;
      this._touchInteractQueued = false;

      this._stickBaseEl = document.getElementById('touch-stick-base');
      this._stickKnobEl = document.getElementById('touch-stick-knob');
      this._rippleEl = document.getElementById('touch-ripple');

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

      // Virtual controller state (used only when playtest mode is enabled)
      this.virtualMode = false;
      this.virtualState = this._emptyVirtualState();
      this._prevVirtual = {
        jump: false,
        crouch: false,
        interact: false,
        respawn: false,
        cancel: false,
        help: false,
        mute: false,
      };

      this._bindEvents();
    }

    _emptyVirtualState() {
      return {
        moveX: 0,
        moveZ: 0,
        lookX: 0,
        lookY: 0,
        lookDeltaX: 0,
        lookDeltaY: 0,
        jump: false,
        crouch: false,
        interact: false,
        respawn: false,
        cancel: false,
        help: false,
        mute: false,
      };
    }

    setVirtualMode(enabled) {
      this.virtualMode = !!enabled;
      this.resetVirtualInput();
      if (this.virtualMode) {
        this.allowPointerLock = false;
        this.lastInputMode = 'keyboard';
      }
    }

    resetVirtualInput() {
      this.virtualState = this._emptyVirtualState();
      for (const k in this._prevVirtual) {
        this._prevVirtual[k] = false;
      }
    }

    setVirtualInput(input = {}) {
      const s = this.virtualState;
      const clamp1 = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
      const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
      s.moveX = clamp1(input.moveX);
      s.moveZ = clamp1(input.moveZ);
      s.lookX = clamp1(input.lookX);
      s.lookY = clamp1(input.lookY);
      s.lookDeltaX = finite(input.lookDeltaX);
      s.lookDeltaY = finite(input.lookDeltaY);
      s.jump = !!input.jump;
      s.crouch = !!input.crouch;
      s.interact = !!input.interact;
      s.respawn = !!input.respawn;
      s.cancel = !!input.cancel;
      s.help = !!input.help;
      s.mute = !!input.mute;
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
        this._resetTouchState();
      });

      this._bindTouchEvents();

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

    triggerInteract() {
      this._touchInteractQueued = true;
    }

    _resetTouchState() {
      this.touchMoveTouch = null;
      this.touchRightTouch = null;
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
      this.touchLookDeltaX = 0;
      this.touchLookDeltaY = 0;
      this.touchJumpHeld = false;
      this.touchJumpJustPressed = false;
      this.touchJumpHoldTimer = 0;
      this.touchCrouchHeld = false;
      this.touchCrouchJustPressed = false;
      this._touchCrouchReleaseNext = false;
      if (this._stickBaseEl) this._stickBaseEl.classList.remove('active');
    }

    _showTouchRipple(x, y, isCrouch = false) {
      if (!this._rippleEl) return;
      this._rippleEl.style.left = `${x}px`;
      this._rippleEl.style.top = `${y}px`;
      this._rippleEl.classList.toggle('crouch', isCrouch);
      this._rippleEl.classList.remove('animate');
      void this._rippleEl.offsetWidth;
      this._rippleEl.classList.add('animate');
      if (navigator.vibrate) {
        try {
          navigator.vibrate(isCrouch ? 12 : 8);
        } catch (_) {
          // ignore
        }
      }
    }

    _updateStickVisual(anchorX, anchorY, dx, dy) {
      if (!this._stickBaseEl || !this._stickKnobEl) return;
      this._stickBaseEl.style.left = `${anchorX}px`;
      this._stickBaseEl.style.top = `${anchorY}px`;
      this._stickBaseEl.classList.add('active');
      this._stickKnobEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    }

    _bindTouchEvents() {
      const STICK_VIS_RADIUS = 54;
      const SWIPE_THRESHOLD = 28;

      this.canvas.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          this.lastInputMode = 'touch';
          const halfW = window.innerWidth * 0.5;

          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.clientX < halfW && !this.touchMoveTouch) {
              // Left side: hold to move forward relative to camera; swipe up/down for actions
              this.touchMoveTouch = {
                id: t.identifier,
                anchorY: t.clientY,
                curY: t.clientY,
                minY: t.clientY,
                maxY: t.clientY,
                state: 'run', // 'run' | 'crouch' | 'jump'
              };
              this.touchMoveX = 0;
              this.touchMoveZ = -1;
            } else if (t.clientX >= halfW && !this.touchRightTouch) {
              // Right side: camera only (swipe + hold to keep turning; farther = faster)
              this.touchRightTouch = {
                id: t.identifier,
                anchorX: t.clientX,
                anchorY: t.clientY,
                curX: t.clientX,
                curY: t.clientY,
                lastX: t.clientX,
                lastY: t.clientY,
              };
              this._updateStickVisual(t.clientX, t.clientY, 0, 0);
            }
          }
        },
        { passive: false }
      );

      this.canvas.addEventListener(
        'touchmove',
        (e) => {
          e.preventDefault();
          this.lastInputMode = 'touch';

          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];

            if (this.touchMoveTouch && t.identifier === this.touchMoveTouch.id) {
              const mt = this.touchMoveTouch;
              mt.curY = t.clientY;
              // Always move forward relative to camera while left thumb is held
              this.touchMoveX = 0;
              this.touchMoveZ = -1;

              if (mt.state === 'run') {
                if (mt.curY - mt.anchorY > SWIPE_THRESHOLD) {
                  // Swipe Down -> Slide / Crouch / Dive
                  mt.state = 'crouch';
                  mt.maxY = mt.curY;
                  this.touchCrouchHeld = true;
                  this.touchCrouchJustPressed = true;
                  this._touchCrouchReleaseNext = false;
                  this._showTouchRipple(t.clientX, t.clientY, true);
                } else if (mt.anchorY - mt.curY > SWIPE_THRESHOLD) {
                  // Swipe Up -> Jump (hold after swipe up for higher jump)
                  mt.state = 'jump';
                  mt.minY = mt.curY;
                  this.touchJumpJustPressed = true;
                  this.touchJumpHeld = true;
                  this.touchJumpHoldTimer = 0.22;
                  this._showTouchRipple(t.clientX, t.clientY, false);
                }
              } else if (mt.state === 'crouch') {
                this.touchCrouchHeld = true;
                if (mt.curY > mt.maxY) mt.maxY = mt.curY;
                // Swipe Down -> Up in one stroke = Long Jump!
                if (mt.maxY - mt.curY > 26) {
                  mt.state = 'jump';
                  mt.minY = mt.curY;
                  this.touchJumpJustPressed = true;
                  this.touchJumpHeld = true;
                  this.touchJumpHoldTimer = 0.24;
                  // Keep crouchHeld true for this frame so Ada triggers Long Jump, then release next frame
                  this._touchCrouchReleaseNext = true;
                  this._showTouchRipple(t.clientX, t.clientY, false);
                }
              } else if (mt.state === 'jump') {
                if (mt.curY < mt.minY) mt.minY = mt.curY;
                // Pulling thumb back down resets to run so you can chain another jump or slide without lifting
                if (mt.curY - mt.minY > 30) {
                  mt.state = 'run';
                  mt.anchorY = mt.curY;
                  this.touchJumpHeld = false;
                }
              }
            } else if (this.touchRightTouch && t.identifier === this.touchRightTouch.id) {
              const rt = this.touchRightTouch;
              const dx = t.clientX - rt.lastX;
              const dy = t.clientY - rt.lastY;
              rt.lastX = t.clientX;
              rt.lastY = t.clientY;
              rt.curX = t.clientX;
              rt.curY = t.clientY;

              // Immediate subtle drag feedback so short swipes feel snappy
              this.touchLookDeltaX += dx * 0.85;
              this.touchLookDeltaY += dy * 0.65;

              const offX = rt.curX - rt.anchorX;
              const offY = rt.curY - rt.anchorY;
              const clampedDist = Math.min(Math.hypot(offX, offY), STICK_VIS_RADIUS);
              const angle = Math.atan2(offY, offX);
              this._updateStickVisual(
                rt.anchorX,
                rt.anchorY,
                Math.cos(angle) * clampedDist,
                Math.sin(angle) * clampedDist
              );
            }
          }
        },
        { passive: false }
      );

      const endTouch = (e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];

          if (this.touchMoveTouch && t.identifier === this.touchMoveTouch.id) {
            this.touchMoveTouch = null;
            this.touchMoveX = 0;
            this.touchMoveZ = 0;
            this.touchJumpHeld = false;
            this.touchCrouchHeld = false;
            this._touchCrouchReleaseNext = false;
          } else if (this.touchRightTouch && t.identifier === this.touchRightTouch.id) {
            this.touchRightTouch = null;
            if (this._stickBaseEl) this._stickBaseEl.classList.remove('active');
          }
        }
      };

      this.canvas.addEventListener('touchend', endTouch, { passive: true });
      this.canvas.addEventListener('touchcancel', endTouch, { passive: true });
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
      if (this.virtualMode) {
        const s = this.virtualState;
        const p = this._prevVirtual;

        let mx = s.moveX;
        let mz = s.moveZ;
        const mLen = Math.hypot(mx, mz);
        if (mLen > 1) {
          mx /= mLen;
          mz /= mLen;
        }
        this.moveX = mx;
        this.moveZ = mz;

        const lookSpeed = 2.6 * dt;
        const lx = s.lookX * lookSpeed + s.lookDeltaX;
        const ly = s.lookY * lookSpeed * 0.82 + s.lookDeltaY;
        s.lookDeltaX = 0;
        s.lookDeltaY = 0;
        this.lookX = lx;
        this.lookY = ly;
        this.hasLookInput = Math.abs(lx) > 0.0004 || Math.abs(ly) > 0.0004;

        this.jumpHeld = s.jump;
        this.jumpPressed = s.jump && !p.jump;
        this.crouchHeld = s.crouch;
        this.crouchPressed = s.crouch && !p.crouch;
        this.interactPressed = s.interact && !p.interact;
        this.respawnPressed = s.respawn && !p.respawn;
        this.cancelPressed = s.cancel && !p.cancel;
        this.helpPressed = s.help && !p.help;
        this.mutePressed = s.mute && !p.mute;

        p.jump = s.jump;
        p.crouch = s.crouch;
        p.interact = s.interact;
        p.respawn = s.respawn;
        p.cancel = s.cancel;
        p.help = s.help;
        p.mute = s.mute;
        return;
      }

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

      // Mouse, Touch & Arrow look
      let lookX = (this.mouseDeltaX + this.touchLookDeltaX) * 0.0027;
      let lookY = (this.mouseDeltaY + this.touchLookDeltaY) * 0.0023;
      this.mouseDeltaX = 0;
      this.mouseDeltaY = 0;
      this.touchLookDeltaX = 0;
      this.touchLookDeltaY = 0;

      // Continuous right-side swipe-and-hold camera rotation (longer swipe = faster turn)
      if (this.touchRightTouch) {
        const offX = this.touchRightTouch.curX - this.touchRightTouch.anchorX;
        const offY = this.touchRightTouch.curY - this.touchRightTouch.anchorY;

        const magX = Math.max(0, Math.abs(offX) - 10) / 75;
        if (magX > 0) {
          const clampedX = Math.min(2.2, magX);
          lookX += Math.sign(offX) * Math.pow(clampedX, 1.35) * 2.9 * dt;
        }

        const magY = Math.max(0, Math.abs(offY) - 18) / 85;
        if (magY > 0) {
          const clampedY = Math.min(1.6, magY);
          lookY += Math.sign(offY) * Math.pow(clampedY, 1.35) * 1.55 * dt;
        }
      }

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

      if (this.touchJumpHoldTimer > 0) {
        this.touchJumpHoldTimer = Math.max(0, this.touchJumpHoldTimer - dt);
      }

      const touchJumpHeldNow = this.touchJumpHeld || this.touchJumpHoldTimer > 0;
      if (touchJumpHeldNow) jumpHeld = true;
      if (this.touchJumpJustPressed) jumpPressed = true;
      if (this.touchCrouchHeld) crouchHeld = true;
      if (this.touchCrouchJustPressed) crouchPressed = true;
      if (this._touchInteractQueued) interactPressed = true;

      this.touchJumpJustPressed = false;
      this.touchCrouchJustPressed = false;
      this._touchInteractQueued = false;
      if (this._touchCrouchReleaseNext) {
        this.touchCrouchHeld = false;
        this._touchCrouchReleaseNext = false;
      }

      const gpMag = Math.hypot(gpMoveX, gpMoveZ);
      const kbMag = Math.hypot(kbX, kbZ);
      const touchMag = Math.hypot(this.touchMoveX, this.touchMoveZ);
      if (touchMag >= gpMag && touchMag >= kbMag && touchMag > 0) {
        this.moveX = this.touchMoveX;
        this.moveZ = this.touchMoveZ;
      } else if (gpMag > kbMag) {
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

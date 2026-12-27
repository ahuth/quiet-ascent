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

      // Touch state (Left: hold = forward, slow/standing drag down = back up, swipe up = jump, flick down = slide/dive, down->up = long jump; Right: accelerated swipe look)
      this.touchMoveTouch = null;
      this.touchRightTouch = null;
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
      this.touchLookDeltaX = 0;
      this.touchLookDeltaY = 0;
      this.touchJumpHeld = false;
      this.touchJumpJustPressed = false;
      this.touchLongJumpJustPressed = false;
      this.touchJumpHoldTimer = 0;
      this.touchCrouchHeld = false;
      this.touchCrouchJustPressed = false;
      this._touchCrouchReleaseNext = false;
      this._touchInteractQueued = false;
      this.playerHorizSpeed = 0;
      this.playerInWater = false;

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
      this.longJumpPressed = false;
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

    setPlayerContext(horizSpeed, inWater) {
      this.playerHorizSpeed = horizSpeed || 0;
      this.playerInWater = !!inWater;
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
      this.touchLongJumpJustPressed = false;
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
      const SWIPE_UP_THRESHOLD = 26;
      const SWIPE_DOWN_THRESHOLD = 26;
      const BACK_THRESHOLD = 22;
      const LONG_JUMP_UP_THRESHOLD = 24;
      const HOLD_INTENT_DELAY_MS = 75;
      const FLICK_MIN_VEL = 0.2; // px/ms (200 px/s)
      const FLICK_MAX_MS = 190;
      const SLIDE_MIN_SPEED = 3.8;

      this._touchHoldIntentDelayMs = HOLD_INTENT_DELAY_MS;

      this.canvas.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          this.lastInputMode = 'touch';
          const halfW = window.innerWidth * 0.5;
          const now = performance.now();

          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.clientX < halfW && !this.touchMoveTouch) {
              // Left side: brief intent window so dragging down from rest backs up cleanly without lunging forward,
              // and flicking up from rest jumps in place cleanly.
              this.touchMoveTouch = {
                id: t.identifier,
                startY: t.clientY,
                anchorY: t.clientY,
                curY: t.clientY,
                lastMoveY: t.clientY,
                maxY: t.clientY,
                minY: t.clientY,
                startTime: now,
                lastMoveTime: now,
                strokeStartY: t.clientY,
                strokeStartTime: now,
                stateTime: now,
                jumpCooldownUntil: 0,
                hadForward: false,
                state: 'pending', // 'pending' | 'run' | 'back' | 'slide' | 'after_jump'
              };
              this.touchMoveX = 0;
              this.touchMoveZ = 0;
            } else if (t.clientX >= halfW && !this.touchRightTouch) {
              // Right side: direct swipe look with progressive distance acceleration (no continuous hold spin)
              this.touchRightTouch = {
                id: t.identifier,
                lastX: t.clientX,
                lastY: t.clientY,
                totalDist: 0,
              };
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
          const now = performance.now();

          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];

            if (this.touchMoveTouch && t.identifier === this.touchMoveTouch.id) {
              const mt = this.touchMoveTouch;
              const prevY = mt.curY;
              const prevMoveTime = mt.lastMoveTime;
              const stepDy = t.clientY - prevY;
              mt.curY = t.clientY;
              mt.lastMoveY = prevY;
              mt.lastMoveTime = now;

              if (mt.state === 'pending') {
                if (mt.anchorY - mt.curY >= SWIPE_UP_THRESHOLD) {
                  // Standing swipe up -> Jump in place
                  mt.state = 'after_jump';
                  mt.minY = mt.curY;
                  mt.stateTime = now;
                  mt.hadForward = false;
                  mt.jumpCooldownUntil = now + 260;
                  this.touchMoveX = 0;
                  this.touchMoveZ = 0;
                  this.touchJumpJustPressed = true;
                  this.touchJumpHoldTimer = 0.22;
                  this._showTouchRipple(t.clientX, t.clientY, false);
                } else if (mt.curY - mt.anchorY >= BACK_THRESHOLD) {
                  // Drag down from rest -> Dive in water, or Back Up on land
                  if (this.playerInWater) {
                    mt.state = 'slide';
                    mt.maxY = mt.curY;
                    mt.stateTime = now;
                    this.touchMoveX = 0;
                    this.touchMoveZ = -1;
                    this.touchCrouchHeld = true;
                    this.touchCrouchJustPressed = true;
                    this._touchCrouchReleaseNext = false;
                    this._showTouchRipple(t.clientX, t.clientY, true);
                  } else {
                    mt.state = 'back';
                    mt.maxY = mt.curY;
                    mt.stateTime = now;
                    this.touchMoveX = 0;
                    this.touchMoveZ = 1;
                    this.touchCrouchHeld = false;
                  }
                } else if (now - mt.startTime >= HOLD_INTENT_DELAY_MS) {
                  mt.state = 'run';
                  mt.anchorY = mt.curY;
                  mt.strokeStartY = mt.curY;
                  mt.strokeStartTime = now;
                  this.touchMoveX = 0;
                  this.touchMoveZ = -1;
                }
              } else if (mt.state === 'run') {
                this.touchMoveX = 0;
                this.touchMoveZ = -1;

                // Track stroke start cleanly when starting a fresh vertical motion from neutral
                if (now - prevMoveTime > 120) {
                  mt.strokeStartY = prevY;
                  mt.strokeStartTime = now;
                  if (Math.abs(prevY - mt.anchorY) < 10) {
                    mt.anchorY = prevY;
                  }
                } else if (Math.abs(mt.curY - mt.anchorY) < 8) {
                  mt.strokeStartY = mt.curY;
                  mt.strokeStartTime = now;
                } else if ((stepDy > 0 && prevY < mt.strokeStartY) || (stepDy < 0 && prevY > mt.strokeStartY)) {
                  mt.strokeStartY = prevY;
                  mt.strokeStartTime = now;
                }

                if (mt.anchorY - mt.curY >= SWIPE_UP_THRESHOLD && now >= mt.jumpCooldownUntil) {
                  // Swipe up while running -> Jump (keeps running forward while held)
                  mt.state = 'after_jump';
                  mt.minY = mt.curY;
                  mt.stateTime = now;
                  mt.hadForward = true;
                  mt.jumpCooldownUntil = now + 280;
                  this.touchJumpJustPressed = true;
                  this.touchJumpHoldTimer = 0.22;
                  this._showTouchRipple(t.clientX, t.clientY, false);
                } else if (mt.curY - mt.anchorY >= SWIPE_DOWN_THRESHOLD) {
                  const dtMs = Math.max(1, now - mt.strokeStartTime);
                  const downDist = mt.curY - mt.strokeStartY;
                  const singleStepFast = stepDy >= 14;
                  const isQuickFlick = singleStepFast || downDist / dtMs >= FLICK_MIN_VEL || dtMs <= FLICK_MAX_MS;

                  if (this.playerInWater || (this.playerHorizSpeed >= SLIDE_MIN_SPEED && isQuickFlick)) {
                    // Quick flick down while running -> Slide (or Dive in water)
                    mt.state = 'slide';
                    mt.maxY = mt.curY;
                    mt.stateTime = now;
                    this.touchCrouchHeld = true;
                    this.touchCrouchJustPressed = true;
                    this._touchCrouchReleaseNext = false;
                    this._showTouchRipple(t.clientX, t.clientY, true);
                  } else {
                    // Slow drag down (or low speed) -> Back Up
                    mt.state = 'back';
                    mt.maxY = mt.curY;
                    mt.stateTime = now;
                    this.touchMoveX = 0;
                    this.touchMoveZ = 1;
                    this.touchCrouchHeld = false;
                  }
                }
              } else if (mt.state === 'slide') {
                this.touchMoveX = 0;
                this.touchMoveZ = -1;
                this.touchCrouchHeld = true;
                if (mt.curY > mt.maxY) mt.maxY = mt.curY;

                if (mt.maxY - mt.curY >= LONG_JUMP_UP_THRESHOLD) {
                  if (this.playerInWater) {
                    // Swipe up while diving -> Surface and keep swimming forward
                    mt.state = 'run';
                    mt.anchorY = mt.curY;
                    mt.strokeStartY = mt.curY;
                    mt.strokeStartTime = now;
                    this.touchCrouchHeld = false;
                  } else {
                    // Quick Down -> Up while running -> Long Jump!
                    mt.state = 'after_jump';
                    mt.minY = mt.curY;
                    mt.stateTime = now;
                    mt.hadForward = true;
                    mt.jumpCooldownUntil = now + 320;
                    this.touchLongJumpJustPressed = true;
                    this.touchJumpJustPressed = true;
                    this.touchJumpHoldTimer = 0.24;
                    this.touchCrouchHeld = true;
                    this._touchCrouchReleaseNext = true;
                    this._showTouchRipple(t.clientX, t.clientY, false);
                  }
                }
              } else if (mt.state === 'back') {
                this.touchMoveX = 0;
                this.touchMoveZ = 1;
                this.touchCrouchHeld = false;
                if (mt.curY > mt.maxY) mt.maxY = mt.curY;

                // Dragging back up past the anchor returns smoothly to moving forward
                if (mt.curY <= mt.anchorY + 6) {
                  mt.state = 'run';
                  mt.anchorY = mt.curY;
                  mt.strokeStartY = mt.curY;
                  mt.strokeStartTime = now;
                  this.touchMoveZ = -1;
                }
              } else if (mt.state === 'after_jump') {
                this.touchMoveX = 0;
                if (mt.curY < mt.minY) mt.minY = mt.curY;

                if (!mt.hadForward && now - mt.stateTime >= 110) {
                  mt.hadForward = true;
                }
                this.touchMoveZ = mt.hadForward ? -1 : 0;

                // Re-anchor back to 'run' once follow-through finishes or thumb starts moving back down
                if (now >= mt.jumpCooldownUntil || mt.curY - mt.minY >= 12) {
                  mt.state = 'run';
                  mt.hadForward = true;
                  this.touchMoveZ = -1;
                  mt.anchorY = mt.curY - mt.minY >= 12 ? mt.minY : mt.curY;
                  mt.strokeStartY = mt.anchorY;
                  mt.strokeStartTime = now;
                }
              }
            } else if (this.touchRightTouch && t.identifier === this.touchRightTouch.id) {
              const rt = this.touchRightTouch;
              const dx = t.clientX - rt.lastX;
              const dy = t.clientY - rt.lastY;
              rt.lastX = t.clientX;
              rt.lastY = t.clientY;
              rt.totalDist += Math.hypot(dx, dy);

              // Longer swipe -> progressively stronger rotation (precision on short swipes, full 180+ on long swipes)
              const distGain = 1.15 + Math.min(2.85, (rt.totalDist / 70) * 1.35);
              const pitchGain = 0.95 + (distGain - 1.15) * 0.45;
              this.touchLookDeltaX += dx * distGain;
              this.touchLookDeltaY += dy * pitchGain;
            }
          }
        },
        { passive: false }
      );

      const endTouch = (e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];

          if (this.touchMoveTouch && t.identifier === this.touchMoveTouch.id) {
            // Releasing the left thumb stops cleanly — NEVER triggers a jump
            this.touchMoveTouch = null;
            this.touchMoveX = 0;
            this.touchMoveZ = 0;
            this.touchJumpHeld = false;
            this.touchCrouchHeld = false;
            this._touchCrouchReleaseNext = false;
          } else if (this.touchRightTouch && t.identifier === this.touchRightTouch.id) {
            this.touchRightTouch = null;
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

      // Promote stationary left-touch hold from 'pending' -> 'run', and re-anchor 'after_jump' cleanly
      if (this.touchMoveTouch) {
        const mt = this.touchMoveTouch;
        const now = performance.now();
        if (mt.state === 'pending' && now - mt.startTime >= (this._touchHoldIntentDelayMs || 75)) {
          mt.state = 'run';
          mt.anchorY = mt.curY;
          mt.strokeStartY = mt.curY;
          mt.strokeStartTime = now;
          this.touchMoveX = 0;
          this.touchMoveZ = -1;
        } else if (mt.state === 'after_jump') {
          if (!mt.hadForward && now - mt.stateTime >= 110) {
            mt.hadForward = true;
            this.touchMoveZ = -1;
          }
          if (now >= mt.jumpCooldownUntil) {
            mt.state = 'run';
            mt.hadForward = true;
            mt.anchorY = mt.curY;
            mt.strokeStartY = mt.curY;
            mt.strokeStartTime = now;
            this.touchMoveZ = -1;
          }
        }
      }

      if (this.touchJumpHoldTimer > 0) {
        this.touchJumpHoldTimer = Math.max(0, this.touchJumpHoldTimer - dt);
      }

      const touchJumpHeldNow = this.touchJumpHeld || this.touchJumpHoldTimer > 0;
      if (touchJumpHeldNow) jumpHeld = true;
      if (this.touchJumpJustPressed) jumpPressed = true;
      const longJumpPressed = this.touchLongJumpJustPressed;
      if (this.touchCrouchHeld) crouchHeld = true;
      if (this.touchCrouchJustPressed) crouchPressed = true;
      if (this._touchInteractQueued) interactPressed = true;

      this.touchJumpJustPressed = false;
      this.touchLongJumpJustPressed = false;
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
      this.longJumpPressed = longJumpPressed;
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

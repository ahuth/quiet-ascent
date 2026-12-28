// Unified Input Manager: Keyboard & Mouse (Pointer Lock + Drag fallback) + Gamepad API
// Phase 1 Moveset: Move, Look, Jump, Crouch (+ Jump while running = Long Jump), Interact, Return to Camp
(function () {
  window.QuietAscent = window.QuietAscent || {};

  class InputManager {
    constructor(canvas) {
      this.canvas = canvas;
      this.hookButton = document.getElementById('hook-touch');
      this.hookButton.addEventListener('pointerdown', e => {
        this.hookButton.setPointerCapture(e.pointerId);
        this.touchHook = true;
      });
      this.hookButton.addEventListener('lostpointercapture', () => { this.touchHook = false; });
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

      // Touch state (Left: swipe up & hold = forward, swipe down = back, push up while running = jump,
      // big swipe down past baseline or return-to-baseline + swipe down = slide/dive, down->up = long jump; Right: accelerated swipe look)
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
      s.hook = !!input.hook;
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
        if (e.target?.id === 'map-sheet' && (e.code.startsWith('Arrow') || e.code === 'Space')) return;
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
      const MOVE_UP_THRESHOLD = 16;
      const MOVE_DOWN_THRESHOLD = 18;
      const NEUTRAL_BAND = 12;
      const JUMP_UP_THRESHOLD = 26;
      const SLIDE_PAST_BASELINE = 22;
      const LONG_JUMP_UP_THRESHOLD = 24;
      const FORWARD_SETTLE_MS = 140;
      const FORWARD_IDLE_SETTLE_MS = 85;
      const RETURN_TO_SLIDE_WINDOW_MS = 450;

      this._touchForwardSettleMs = FORWARD_SETTLE_MS;
      this._touchForwardIdleSettleMs = FORWARD_IDLE_SETTLE_MS;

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
              // Left side: baseline-relative movement (swipe up & hold = forward, swipe down = back)
              this.touchMoveTouch = {
                id: t.identifier,
                baselineY: t.clientY,
                runAnchorY: t.clientY,
                curY: t.clientY,
                maxY: t.clientY,
                minY: t.clientY,
                lastMoveTime: now,
                forwardStartTime: 0,
                forwardSettled: false,
                returnedFromForwardAt: 0,
                jumpCooldownUntil: 0,
                state: 'neutral', // 'neutral' | 'forward' | 'back' | 'slide' | 'after_jump'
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
              const prevMoveTime = mt.lastMoveTime;
              mt.curY = t.clientY;
              mt.lastMoveTime = now;

              if (mt.state === 'neutral') {
                this.touchMoveX = 0;
                this.touchMoveZ = 0;
                this.touchCrouchHeld = false;

                if (mt.baselineY - mt.curY >= MOVE_UP_THRESHOLD) {
                  // Swipe up & hold -> Move forward
                  mt.state = 'forward';
                  mt.runAnchorY = mt.curY;
                  mt.forwardStartTime = now;
                  mt.forwardSettled = false;
                  mt.returnedFromForwardAt = 0;
                  this.touchMoveZ = -1;
                } else if (mt.curY - mt.baselineY >= MOVE_DOWN_THRESHOLD) {
                  const recentlyRunning =
                    (mt.returnedFromForwardAt > 0 && now - mt.returnedFromForwardAt <= RETURN_TO_SLIDE_WINDOW_MS) ||
                    this.playerHorizSpeed >= 3.2;

                  if (this.playerInWater || recentlyRunning) {
                    // Returned to baseline & swiped down (or in water) -> Slide / Crouch / Dive
                    mt.state = 'slide';
                    mt.maxY = mt.curY;
                    this.touchMoveZ = -1;
                    this.touchCrouchHeld = true;
                    this.touchCrouchJustPressed = true;
                    this._touchCrouchReleaseNext = false;
                    this._showTouchRipple(t.clientX, t.clientY, true);
                  } else {
                    // Swipe down from standstill -> Move back
                    mt.state = 'back';
                    mt.maxY = mt.curY;
                    this.touchMoveZ = 1;
                    this.touchCrouchHeld = false;
                  }
                }
              } else if (mt.state === 'forward') {
                this.touchMoveX = 0;
                this.touchMoveZ = -1;
                this.touchCrouchHeld = false;

                // Settle runAnchorY after the initial swipe-up into the comfortable forward-hold spot
                if (!mt.forwardSettled) {
                  if (now - prevMoveTime >= FORWARD_IDLE_SETTLE_MS || now - mt.forwardStartTime >= FORWARD_SETTLE_MS) {
                    mt.forwardSettled = true;
                  } else if (mt.curY < mt.runAnchorY) {
                    mt.runAnchorY = mt.curY;
                  }
                }

                // 1. Bigger move down past baseline -> Slide / Dive!
                if (mt.curY - mt.baselineY >= SLIDE_PAST_BASELINE) {
                  mt.state = 'slide';
                  mt.maxY = mt.curY;
                  this.touchMoveZ = -1;
                  this.touchCrouchHeld = true;
                  this.touchCrouchJustPressed = true;
                  this._touchCrouchReleaseNext = false;
                  this._showTouchRipple(t.clientX, t.clientY, true);
                } else if (mt.curY >= mt.baselineY - NEUTRAL_BAND) {
                  // 2. Moving back to baseline -> stop cleanly (NO slide or crouch!)
                  mt.state = 'neutral';
                  mt.returnedFromForwardAt = now;
                  mt.forwardSettled = false;
                  this.touchMoveZ = 0;
                  this.touchCrouchHeld = false;
                } else {
                  // Still holding above baseline: relax runAnchorY downward if thumb drifts slightly down
                  if (mt.curY > mt.runAnchorY) {
                    mt.runAnchorY = mt.curY;
                    mt.forwardSettled = true;
                  }

                  // 3. While moving forward, moving further up -> Jump!
                  if (mt.forwardSettled && mt.runAnchorY - mt.curY >= JUMP_UP_THRESHOLD && now >= mt.jumpCooldownUntil) {
                    mt.state = 'after_jump';
                    mt.minY = mt.curY;
                    mt.jumpCooldownUntil = now + 280;
                    this.touchJumpJustPressed = true;
                    this.touchJumpHoldTimer = 0.22;
                    this._showTouchRipple(t.clientX, t.clientY, false);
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
                    mt.state = mt.curY <= mt.baselineY - MOVE_UP_THRESHOLD ? 'forward' : 'neutral';
                    mt.runAnchorY = mt.curY;
                    mt.forwardSettled = true;
                    this.touchCrouchHeld = false;
                    this.touchMoveZ = mt.state === 'forward' ? -1 : 0;
                  } else {
                    // Quick Down -> Up while running -> Long Jump!
                    mt.state = 'after_jump';
                    mt.minY = mt.curY;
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

                if (mt.baselineY - mt.curY >= MOVE_UP_THRESHOLD) {
                  // Pushed past baseline into forward
                  mt.state = 'forward';
                  mt.runAnchorY = mt.curY;
                  mt.forwardStartTime = now;
                  mt.forwardSettled = false;
                  this.touchMoveZ = -1;
                } else if (mt.curY <= mt.baselineY + NEUTRAL_BAND) {
                  // Returned to baseline -> stop cleanly
                  mt.state = 'neutral';
                  mt.returnedFromForwardAt = 0;
                  this.touchMoveZ = 0;
                }
              } else if (mt.state === 'after_jump') {
                this.touchMoveX = 0;
                this.touchMoveZ = -1;
                if (mt.curY < mt.minY) mt.minY = mt.curY;

                // Moving back to baseline or past it after a jump
                if (mt.curY - mt.baselineY >= SLIDE_PAST_BASELINE) {
                  mt.state = 'slide';
                  mt.maxY = mt.curY;
                  this.touchCrouchHeld = true;
                  this.touchCrouchJustPressed = true;
                  this._touchCrouchReleaseNext = false;
                  this._showTouchRipple(t.clientX, t.clientY, true);
                } else if (mt.curY >= mt.baselineY - NEUTRAL_BAND) {
                  mt.state = 'neutral';
                  mt.returnedFromForwardAt = now;
                  this.touchMoveZ = 0;
                } else if (now >= mt.jumpCooldownUntil || mt.curY - mt.minY >= 12) {
                  mt.state = 'forward';
                  mt.runAnchorY = mt.curY;
                  mt.forwardSettled = true;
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

        this.hookHeld = s.hook;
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

      this.hookHeld = this.touchHook || !!this.keys.KeyQ;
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
      this.mapStep = Number(this._keyJustPressed('BracketRight')) - Number(this._keyJustPressed('BracketLeft'));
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
        if (btnJust(14) || btnJust(15)) this.mapStep = btnJust(15) ? 1 : -1;
        if (btn(7)) this.hookHeld = true;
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

      // Settle stationary forward hold & re-anchor 'after_jump' cleanly even when no touchmove fires
      if (this.touchMoveTouch) {
        const mt = this.touchMoveTouch;
        const now = performance.now();
        if (mt.state === 'forward' && !mt.forwardSettled) {
          if (
            now - mt.lastMoveTime >= (this._touchForwardIdleSettleMs || 85) ||
            now - mt.forwardStartTime >= (this._touchForwardSettleMs || 140)
          ) {
            mt.forwardSettled = true;
            mt.runAnchorY = mt.curY;
          }
        } else if (mt.state === 'after_jump' && now >= mt.jumpCooldownUntil) {
          mt.state = 'forward';
          mt.runAnchorY = mt.curY;
          mt.forwardSettled = true;
          this.touchMoveZ = -1;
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

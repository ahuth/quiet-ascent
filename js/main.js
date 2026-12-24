// Quiet Ascent — Main Game Loop, 3D Platforming Physics, Grapple Swing & Camera
(function () {
  const QA = window.QuietAscent;

  class QuietAscentGame {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.outputEncoding = THREE.sRGBEncoding;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.06;

      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.15, 500);

      // Core modules
      this.sound = new QA.SoundManager();
      this.input = new QA.InputManager(this.canvas);
      this.ui = new QA.UIManager();
      this.world = new QA.MountainWorld(this.scene);
      this.level = new QA.MountainLevel(this.scene, this.world);
      this.ada = new QA.AdaCharacter(this.scene);

      // Game state
      this.started = false;
      this.elapsedTime = 0;
      this.lastFrameTime = performance.now();
      this.respawning = false;

      // Player physics state
      this.currentCamp = this.level.campsites[0];
      this.highestCampId = 0;
      this.playerPos = this.currentCamp.spawnPos.clone();
      this.playerVel = new THREE.Vector3();
      this.playerYaw = Math.PI; // Facing straight down the wooded canyon toward the mountain!
      this.grounded = true;
      this.groundPlatform = null;
      this.groundSurface = 'stone';
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.stepTimer = 0;

      // Equipment & Grapple state
      this.hasGrapple = false;
      this.activeGrapple = null; // { anchor, timer, duration, startPos, targetExitVel }
      this.grappleCooldown = 0;
      this.targetedAnchor = null;

      // Grapple 3D Rope visual
      const ropeGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(0, 1, 0),
      ]);
      const ropeMat = new THREE.LineBasicMaterial({ color: 0xf4e3be, linewidth: 2 });
      this.grappleLine = new THREE.Line(ropeGeo, ropeMat);
      this.grappleLine.visible = false;
      this.grappleLine.frustumCulled = false;
      this.scene.add(this.grappleLine);

      // Dust puff pool for footsteps & landings
      this.dustPuffs = [];
      this._initDustPool();

      // Orbit Camera state
      this.camYaw = 0.0; // Orbit azimuth around Ada
      this.camPitch = 0.28; // Elevation angle (positive = looking slightly down from behind)
      this.camDist = 7.4;
      this.currentCamDist = 7.4;
      this.camLookTarget = this.playerPos.clone().add(new THREE.Vector3(0, 1.1, 0));
      this.camRaycaster = new THREE.Raycaster();
      this.cameraOccluders = [...this.level.cameraOccluders];
      if (this.world.mountainMesh) this.cameraOccluders.push(this.world.mountainMesh);

      // Place Ada at Base Camp
      this.ada.group.position.copy(this.playerPos);
      this.ada.group.rotation.y = this.playerYaw;

      this._bindUIEvents();
      window.addEventListener('resize', () => this._onResize());

      // Start render loop immediately (so live 3D mountain renders behind title screen!)
      this._loop();
    }

    _initDustPool() {
      const geo = new THREE.DodecahedronGeometry(0.14, 0);
      for (let i = 0; i < 16; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: 0xe8dfd0,
          transparent: true,
          opacity: 0,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.visible = false;
        this.scene.add(mesh);
        this.dustPuffs.push({ mesh, life: 0, maxLife: 0.45, vel: new THREE.Vector3() });
      }
    }

    _spawnDust(pos, count = 2) {
      let spawned = 0;
      for (const p of this.dustPuffs) {
        if (p.life <= 0) {
          p.life = p.maxLife;
          p.mesh.visible = true;
          p.mesh.position.set(
            pos.x + (Math.random() - 0.5) * 0.35,
            pos.y + 0.08,
            pos.z + (Math.random() - 0.5) * 0.35
          );
          p.vel.set((Math.random() - 0.5) * 1.2, 0.7 + Math.random() * 0.7, (Math.random() - 0.5) * 1.2);
          p.mesh.scale.setScalar(0.7 + Math.random() * 0.5);
          spawned++;
          if (spawned >= count) break;
        }
      }
    }

    _updateDust(dt) {
      for (const p of this.dustPuffs) {
        if (p.life > 0) {
          p.life -= dt;
          if (p.life <= 0) {
            p.mesh.visible = false;
          } else {
            p.mesh.position.addScaledVector(p.vel, dt);
            const t = p.life / p.maxLife;
            p.mesh.material.opacity = t * 0.45;
            p.mesh.scale.setScalar(1.3 - t * 0.5);
          }
        }
      }
    }

    _bindUIEvents() {
      this.ui.startBtn.addEventListener('click', () => this._startGame());
      this.ui.noteCloseBtn.addEventListener('click', () => this.ui.closeNote());
      this.ui.helpCloseBtn.addEventListener('click', () => this.ui.closeHelp());

      this.ui.btnMute.addEventListener('click', () => {
        this.sound.init();
        const muted = this.sound.toggleMute();
        this.ui.setMuted(muted);
      });

      this.ui.btnHelp.addEventListener('click', () => {
        if (this.ui.helpOpen) this.ui.closeHelp();
        else this.ui.openHelp();
      });

      this.input.onGamepadChange = (connected) => {
        this.ui.setGamepadConnected(connected);
      };
    }

    _startGame() {
      if (this.started) return;
      this.started = true;
      this.sound.init();
      this.sound.playCampSave();
      this.ui.hideTitleShowHud();
      this.input.allowPointerLock = true;
      this.camYaw = 0.0; // Look from behind Ada down the forested canyon toward the mountain
      this.camPitch = 0.16;
      this.ui.showToast('Base Camp · Head down the forest canyon toward the mountain!', 4400);
    }

    _onResize() {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    // Check if (x, z) is horizontally over a platform (with forgiving player foot radius)
    _isOverPlatform(plat, x, z, pad = 0.34) {
      if (plat.type === 'cylinder') {
        const dx = x - plat.position.x;
        const dz = z - plat.position.z;
        const r = plat.radius + pad;
        return dx * dx + dz * dz <= r * r;
      } else if (plat.type === 'box') {
        const dx = x - plat.position.x;
        const dz = z - plat.position.z;
        const cos = Math.cos(plat.rotationY);
        const sin = Math.sin(plat.rotationY);
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        return Math.abs(lx) <= plat.halfW + pad && Math.abs(lz) <= plat.halfD + pad;
      }
      return false;
    }

    // Find highest walkable surface directly below (x, y, z) for drop shadow & landing
    _findSurfaceBelow(x, y, z) {
      let bestY = null;
      let bestPlat = null;

      // Valley floor is always solid ground beneath everything!
      const valleyY = this.world.getValleyHeight(x, z);
      if (valleyY <= y + 0.45) {
        bestY = valleyY;
      }

      for (const plat of this.level.platforms) {
        if (plat.topY <= y + 0.55 && this._isOverPlatform(plat, x, z, 0.36)) {
          if (bestY === null || plat.topY > bestY) {
            bestY = plat.topY;
            bestPlat = plat;
          }
        }
      }
      return { y: bestY, platform: bestPlat };
    }

    // Find best grapple anchor in range and roughly in view
    _findBestGrappleAnchor() {
      if (!this.hasGrapple || this.activeGrapple || this.grappleCooldown > 0) return null;

      const camDir = new THREE.Vector3();
      this.camera.getWorldDirection(camDir);

      let best = null;
      let bestScore = -Infinity;
      const maxRange = 16.5;

      for (const anchor of this.level.grappleAnchors) {
        const toAnchor = anchor.position.clone().sub(this.playerPos);
        const dist = toAnchor.length();
        if (dist > maxRange || dist < 1.8) continue;

        const dir = toAnchor.clone().normalize();
        const camDot = dir.dot(camDir);
        if (camDot < 0.25) continue; // Must be roughly in front of camera

        const score = camDot * 2.2 - dist * 0.08;
        if (score > bestScore) {
          bestScore = score;
          best = anchor;
        }
      }
      return best;
    }

    _startGrapple(anchor) {
      this.activeGrapple = {
        anchor: anchor,
        timer: 0,
        duration: 0.62,
        startPos: this.playerPos.clone(),
        // Compute a generous arc target just past the anchor along the player->anchor horizontal direction
        dirHoriz: new THREE.Vector3(
          anchor.position.x - this.playerPos.x,
          0,
          anchor.position.z - this.playerPos.z
        ).normalize(),
      };
      this.grounded = false;
      this.groundPlatform = null;
      this.coyoteTimer = 0;
      this.ada.triggerSquash(1.22);
      this.sound.playGrappleFire();
    }

    _updateGrapple(dt) {
      const g = this.activeGrapple;
      g.timer += dt;

      // Smooth swing/zip arc underneath & up past the brass ring!
      const anchor = g.anchor.position;
      const toAnchor = anchor.clone().sub(this.playerPos);
      const dist = toAnchor.length();

      // Pull toward a sweet spot slightly below and forward of the ring
      const swingTarget = anchor
        .clone()
        .addScaledVector(g.dirHoriz, 2.8)
        .add(new THREE.Vector3(0, -1.6, 0));

      const toTarget = swingTarget.clone().sub(this.playerPos);
      const desiredSpeed = 16.5;
      const desiredVel = toTarget.normalize().multiplyScalar(desiredSpeed);
      this.playerVel.lerp(desiredVel, Math.min(1, dt * 11));

      this.playerPos.addScaledVector(this.playerVel, dt);

      // Face along swing direction
      if (g.dirHoriz.lengthSq() > 0.01) {
        this.playerYaw = Math.atan2(g.dirHoriz.x, g.dirHoriz.z);
      }

      // Allow early release with Jump for extra upward boost, or auto-release cleanly at apex!
      const reachedPeak = g.timer >= g.duration || (g.timer > 0.26 && dist < 2.9);
      if (this.input.jumpPressed || reachedPeak) {
        this.activeGrapple = null;
        this.grappleCooldown = 0.28;
        // Crisp joyful upward + forward launch at the end of the swing so Ada lands cleanly on the far ledge
        this.playerVel.x = g.dirHoriz.x * 7.8;
        this.playerVel.z = g.dirHoriz.z * 7.8;
        this.playerVel.y = this.input.jumpPressed ? 10.6 : 8.6;
        this.ada.triggerSquash(1.18);
        if (this.input.jumpPressed) this.sound.playJump();
      }
    }

    _triggerRespawn() {
      if (this.respawning) return;
      this.respawning = true;
      this.activeGrapple = null;
      this.sound.playRespawn();
      this.ui.setFade(true);

      setTimeout(() => {
        this.playerPos.copy(this.currentCamp.spawnPos);
        this.playerVel.set(0, 0, 0);
        this.grounded = true;
        this.groundPlatform = null;
        this.ada.group.position.copy(this.playerPos);
        this.ui.setFade(false);
        this.respawning = false;
      }, 340);
    }

    _checkCampsitesAndInteractables() {
      // 1. Auto-save on stepping into any campsite
      for (const camp of this.level.campsites) {
        const dx = this.playerPos.x - camp.pos.x;
        const dz = this.playerPos.z - camp.pos.z;
        const dy = Math.abs(this.playerPos.y - camp.pos.y);
        if (dx * dx + dz * dz <= camp.triggerRadius * camp.triggerRadius && dy < 2.6) {
          if (this.currentCamp.id !== camp.id) {
            this.currentCamp = camp;
            if (camp.id > this.highestCampId) {
              this.highestCampId = camp.id;
            }
            if (!camp.visited) {
              camp.visited = true;
              this.sound.playCampSave();
              this.ui.showToast(`${camp.name} reached — Progress saved`);
            } else {
              this.ui.showToast(`Resting at ${camp.name}`, 2000);
            }
          }
        }
      }

      // 2. Nearest interactable (note or equipment pickup)
      let nearest = null;
      let nearestDist = Infinity;
      for (const item of this.level.interactables) {
        if (item.collected) continue;
        const d = this.playerPos.distanceTo(item.position);
        if (d < item.radius && d < nearestDist) {
          nearestDist = d;
          nearest = item;
        }
      }

      if (nearest) {
        this.ui.showPrompt(nearest.promptText, this.input.lastInputMode);
        if (this.input.interactPressed) {
          if (nearest.type === 'note') {
            this.sound.playNoteOpen();
            this.ui.openNote(nearest);
          } else if (nearest.type === 'equipment') {
            nearest.collected = true;
            if (nearest.mesh) nearest.mesh.visible = false;
            if (nearest.equipId === 'grapple') {
              this.hasGrapple = true;
              this.ada.setHasGrapple(true);
              this.sound.playPickup();
              this.ui.showToast('Equipped Brass Grapple Hook! Aim at brass rings & press E / RB', 5200);
            }
          }
        }
      } else {
        this.ui.hidePrompt();
      }
    }

    _updatePlayer(dt) {
      if (this.respawning) return;

      if (this.grappleCooldown > 0) this.grappleCooldown -= dt;

      // Inherit moving platform delta when standing on one
      if (this.grounded && this.groundPlatform && this.groundPlatform.isMoving) {
        this.playerPos.add(this.groundPlatform.delta);
      }

      // Active grapple swing overrides standard walking/gravity
      if (this.activeGrapple) {
        this._updateGrapple(dt);
      } else {
        // Check if player is right next to a note/equipment pickup so E prioritizes interacting
        let nearInteractable = false;
        for (const item of this.level.interactables) {
          if (!item.collected && this.playerPos.distanceTo(item.position) < item.radius) {
            nearInteractable = true;
            break;
          }
        }

        // Check if player fires grapple at targeted anchor
        this.targetedAnchor = nearInteractable ? null : this._findBestGrappleAnchor();
        if (this.targetedAnchor && this.input.grapplePressed) {
          this._startGrapple(this.targetedAnchor);
        }

        // Camera-relative movement (Left stick / WASD)
        const camForward = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
        const camRight = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));

        const inputDir = new THREE.Vector3();
        inputDir.addScaledVector(camRight, this.input.moveX);
        inputDir.addScaledVector(camForward, -this.input.moveZ);

        const inputMag = Math.min(1, inputDir.length());
        if (inputMag > 0.01) {
          inputDir.normalize();
          // Smoothly rotate Ada toward movement direction
          const targetYaw = Math.atan2(inputDir.x, inputDir.z);
          let diff = targetYaw - this.playerYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.playerYaw += diff * Math.min(1, dt * 13);
        }

        const maxSpeed = 7.4;
        const accel = this.grounded ? 38 : 17;
        const targetVx = inputDir.x * maxSpeed * inputMag;
        const targetVz = inputDir.z * maxSpeed * inputMag;

        this.playerVel.x += (targetVx - this.playerVel.x) * Math.min(1, dt * (accel / 4));
        this.playerVel.z += (targetVz - this.playerVel.z) * Math.min(1, dt * (accel / 4));

        // Coyote time & jump buffer for crisp, forgiving 3D platformer feel
        if (this.grounded) {
          this.coyoteTimer = 0.14;
        } else {
          this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
        }

        if (this.input.jumpPressed) {
          this.jumpBufferTimer = 0.14;
        } else {
          this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
        }

        // Execute jump
        if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
          this.playerVel.y = 11.7;
          this.grounded = false;
          this.groundPlatform = null;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          this.ada.triggerSquash(1.24);
          this.sound.playJump();
          this._spawnDust(this.playerPos, 3);
        }

        // Variable jump height (short tap = gentle hop)
        if (!this.input.jumpHeld && this.playerVel.y > 4.2) {
          this.playerVel.y *= Math.pow(0.45, dt * 10);
        }

        // Gravity
        this.playerVel.y -= 24.5 * dt;
        if (this.playerVel.y < -28) this.playerVel.y = -28;

        // Integrate horizontal + vertical movement
        const prevY = this.playerPos.y;
        this.playerPos.x += this.playerVel.x * dt;
        this.playerPos.z += this.playerVel.z * dt;
        this.playerPos.y += this.playerVel.y * dt;

        // Soft cylindrical push-out from central mountain core so Ada never clips inside the mountain
        const coreR = this.world.getMountainRadius(Math.max(0, this.playerPos.y)) * 0.88 + 0.55;
        const horizDist = Math.hypot(this.playerPos.x, this.playerPos.z);
        if (horizDist < coreR && horizDist > 0.01 && this.playerPos.y > 0.5) {
          const push = coreR / horizDist;
          this.playerPos.x *= push;
          this.playerPos.z *= push;
        }

        // Solid horizontal collision against cave walls, arch pillars & side rocks
        this._resolveWallCollisions();

        // Keep Ada inside the valley & canyon bounds
        const maxWorldR = 145;
        if (horizDist > maxWorldR) {
          const clamp = maxWorldR / horizDist;
          this.playerPos.x *= clamp;
          this.playerPos.z *= clamp;
        }

        // Vertical Landing / Ground Check
        const wasGrounded = this.grounded;
        this.grounded = false;
        this.groundPlatform = null;

        // Check all platforms (static & moving)
        let landedY = null;
        let landedPlat = null;
        for (const plat of this.level.platforms) {
          if (!this._isOverPlatform(plat, this.playerPos.x, this.playerPos.z, 0.34)) continue;
          const top = plat.topY;
          // Land if descending onto top, or staying snapped to platform top while walking
          const snapTol = wasGrounded ? 0.52 : 0.25;
          if (this.playerVel.y <= 0.8 && prevY >= top - snapTol && this.playerPos.y <= top + 0.14) {
            if (landedY === null || top > landedY) {
              landedY = top;
              landedPlat = plat;
            }
          }
        }

        // Check valley meadow floor
        const valleyY = this.world.getValleyHeight(this.playerPos.x, this.playerPos.z);
        if (this.playerPos.y <= valleyY + 0.05 && (landedY === null || valleyY > landedY)) {
          landedY = valleyY;
          landedPlat = null;
          this.groundSurface = 'grass';
        }

        if (landedY !== null) {
          const impact = -this.playerVel.y;
          this.playerPos.y = landedY;
          this.playerVel.y = 0;
          this.grounded = true;
          this.groundPlatform = landedPlat;
          if (landedPlat) this.groundSurface = landedPlat.surface;

          if (!wasGrounded && impact > 3.5) {
            this.ada.triggerSquash(Math.max(0.74, 1 - impact * 0.018));
            this.sound.playLand(impact);
            this._spawnDust(this.playerPos, 4);
          }
        }

        // Footstep sound & dust puffs while running
        const hSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
        if (this.grounded && hSpeed > 1.4) {
          this.stepTimer -= dt * (0.7 + hSpeed * 0.22);
          if (this.stepTimer <= 0) {
            this.stepTimer = 0.58;
            this.sound.playStep(this.groundSurface);
            this._spawnDust(this.playerPos, 1);
          }
        } else {
          this.stepTimer = 0.12;
        }
      }

      // Gentle auto-respawn if Ada falls significantly below her current campsite while climbing high up
      if (this.currentCamp.id >= 1 && this.playerPos.y < this.currentCamp.pos.y - 13.5 && !this.grounded) {
        this._triggerRespawn();
        return;
      }

      // Quick return to last campsite (R / Select)
      if (this.input.respawnPressed) {
        this._triggerRespawn();
        return;
      }

      // Sync Ada 3D model, animations, drop shadow & grapple rope
      this.ada.group.position.copy(this.playerPos);
      this.ada.group.rotation.y = this.playerYaw;
      const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
      this.ada.updateAnimation(dt, horizSpeed, this.playerVel.y, this.grounded, !!this.activeGrapple);

      const below = this._findSurfaceBelow(this.playerPos.x, this.playerPos.y, this.playerPos.z);
      this.ada.updateDropShadow(this.playerPos.x, below.y, this.playerPos.z, this.playerPos.y);

      if (this.activeGrapple) {
        const handPos = this.ada.getHandWorldPosition(new THREE.Vector3());
        const positions = this.grappleLine.geometry.attributes.position;
        positions.setXYZ(0, handPos.x, handPos.y, handPos.z);
        positions.setXYZ(
          1,
          this.activeGrapple.anchor.position.x,
          this.activeGrapple.anchor.position.y,
          this.activeGrapple.anchor.position.z
        );
        positions.needsUpdate = true;
        this.grappleLine.visible = true;
      } else {
        this.grappleLine.visible = false;
      }

      this._checkCampsitesAndInteractables();
    }

    _resolveWallCollisions() {
      const pR = 0.36;
      const pyMin = this.playerPos.y + 0.1;
      const pyMax = this.playerPos.y + 1.2;

      for (const w of this.level.wallColliders) {
        if (pyMax < w.minY || pyMin > w.maxY) continue;

        if (w.type === 'cylinder') {
          const dx = this.playerPos.x - w.cx;
          const dz = this.playerPos.z - w.cz;
          const dist = Math.hypot(dx, dz);
          const minDist = w.radius + pR;
          if (dist < minDist && dist > 0.0001) {
            const push = (minDist - dist) / dist;
            this.playerPos.x += dx * push;
            this.playerPos.z += dz * push;
          }
        } else if (w.type === 'box') {
          const dx = this.playerPos.x - w.cx;
          const dz = this.playerPos.z - w.cz;
          const cos = Math.cos(w.rotY);
          const sin = Math.sin(w.rotY);
          // Transform into box local space
          let lx = dx * cos - dz * sin;
          let lz = dx * sin + dz * cos;

          const clampedX = THREE.MathUtils.clamp(lx, -w.halfW, w.halfW);
          const clampedZ = THREE.MathUtils.clamp(lz, -w.halfD, w.halfD);
          const ox = lx - clampedX;
          const oz = lz - clampedZ;
          const distSq = ox * ox + oz * oz;

          if (distSq < pR * pR) {
            if (distSq > 0.00001) {
              const dist = Math.sqrt(distSq);
              const push = pR - dist;
              lx += (ox / dist) * push;
              lz += (oz / dist) * push;
            } else {
              // Inside box: push out along nearest axis
              const penX = w.halfW - Math.abs(lx) + pR;
              const penZ = w.halfD - Math.abs(lz) + pR;
              if (penX < penZ) lx += lx >= 0 ? penX : -penX;
              else lz += lz >= 0 ? penZ : -penZ;
            }
            // Transform back to world space
            this.playerPos.x = w.cx + lx * cos + lz * sin;
            this.playerPos.z = w.cz - lx * sin + lz * cos;
          }
        }
      }
    }

    _updateCamera(dt) {
      if (!this.started) {
        // Scenic live view orbiting the forested canyon & rising mountain on the Title Screen
        const angle = this.elapsedTime * 0.11 + 1.3;
        this.camera.position.set(Math.cos(angle) * 68, 34 + Math.sin(this.elapsedTime * 0.25) * 4, Math.sin(angle) * 68 + 20);
        this.camera.lookAt(0, 22, 16);
        return;
      }

      // Free 3D orbit camera from Right Stick / Mouse / Arrow Keys
      this.camYaw -= this.input.lookX;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + this.input.lookY, -0.95, 1.15);

      const desiredTarget = this.playerPos.clone().add(new THREE.Vector3(0, 1.15, 0));
      this.camLookTarget.lerp(desiredTarget, Math.min(1, dt * 14));

      // Compute desired camera direction vector from Ada's head outward
      const dir = new THREE.Vector3(
        Math.sin(this.camYaw) * Math.cos(this.camPitch),
        Math.sin(this.camPitch),
        Math.cos(this.camYaw) * Math.cos(this.camPitch)
      ).normalize();

      // Raycast from Ada toward the desired camera position so the camera smoothly zooms in
      // inside caves or near cliff walls and never clips behind rock!
      let targetDist = this.camDist;
      this.camRaycaster.set(this.camLookTarget, dir);
      this.camRaycaster.near = 0.2;
      this.camRaycaster.far = this.camDist;
      const hits = this.camRaycaster.intersectObjects(this.cameraOccluders, false);
      if (hits.length > 0) {
        targetDist = Math.max(2.3, hits[0].distance - 0.5);
      }

      // Pull in quickly when entering a cave/near wall; ease back out gently in open air
      const zoomSpeed = targetDist < this.currentCamDist ? 18 : 6.5;
      this.currentCamDist += (targetDist - this.currentCamDist) * Math.min(1, dt * zoomSpeed);

      const camPos = this.camLookTarget.clone().addScaledVector(dir, this.currentCamDist);

      // Keep camera cleanly above the valley floor
      const minCamY = this.world.getValleyHeight(camPos.x, camPos.z) + 0.7;
      if (camPos.y < minCamY) camPos.y = minCamY;

      this.camera.position.copy(camPos);
      this.camera.lookAt(this.camLookTarget);
    }

    _updateGrappleReticleUI() {
      if (!this.started || this.ui.noteOpen || this.ui.helpOpen || !this.targetedAnchor || this.activeGrapple) {
        this.ui.updateGrappleReticle(null, this.input.lastInputMode);
        return;
      }
      const p = this.targetedAnchor.position.clone().project(this.camera);
      if (p.z > 1) {
        this.ui.updateGrappleReticle(null, this.input.lastInputMode);
        return;
      }
      const x = (p.x * 0.5 + 0.5) * window.innerWidth;
      const y = (-p.y * 0.5 + 0.5) * window.innerHeight;
      this.ui.updateGrappleReticle({ x, y }, this.input.lastInputMode);
    }

    _loop() {
      requestAnimationFrame(() => this._loop());

      const now = performance.now();
      const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
      this.lastFrameTime = now;
      this.elapsedTime += dt;

      this.input.poll(dt);

      // Global shortcuts (Mute / Help)
      if (this.input.mutePressed && this.started) {
        const muted = this.sound.toggleMute();
        this.ui.setMuted(muted);
      }
      if (this.input.helpPressed && this.started && !this.ui.noteOpen) {
        if (this.ui.helpOpen) this.ui.closeHelp();
        else this.ui.openHelp();
      }

      // Allow starting game with Gamepad A / Keyboard Space or Enter on title screen
      if (!this.started) {
        if (this.input.jumpPressed || this.input.interactPressed || this.input.keys['Enter']) {
          this._startGame();
        }
      } else if (this.ui.noteOpen) {
        if (this.input.interactPressed || this.input.cancelPressed || this.input.jumpPressed) {
          this.ui.closeNote();
        }
      } else if (this.ui.helpOpen) {
        if (this.input.cancelPressed || this.input.jumpPressed) {
          this.ui.closeHelp();
        }
      } else {
        this._updatePlayer(dt);
      }

      this.level.update(dt, this.elapsedTime);
      this.world.update(dt, this.elapsedTime, this.playerPos, this.sound);
      this._updateDust(dt);
      this._updateCamera(dt);

      if (this.started) {
        const altNorm = THREE.MathUtils.clamp(this.playerPos.y / 76, 0, 1);
        this.sound.updateAmbience(altNorm, this.elapsedTime);
        this.ui.updateHud(this.playerPos.y, this.currentCamp.name, this.hasGrapple);
        this._updateGrappleReticleUI();
      }

      this.renderer.render(this.scene, this.camera);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.game = new QuietAscentGame();
  });
})();

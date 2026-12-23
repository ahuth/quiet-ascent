// Player Character: Ada — child-like mountaineer with dark curly hair, backpack, scarf & walking stick
(function () {
  window.QuietAscent = window.QuietAscent || {};

  class AdaCharacter {
    constructor(scene) {
      this.group = new THREE.Group();
      this.bodyPivot = new THREE.Group();
      this.group.add(this.bodyPivot);

      this.animTime = 0;
      this.squash = 1;
      this.targetSquash = 1;
      this.hasGrappleVisual = false;

      this._buildModel();
      this._buildDropShadow(scene);
      scene.add(this.group);
    }

    _buildModel() {
      const matSkin = new THREE.MeshStandardMaterial({ color: 0xf1c7a5, roughness: 0.72 });
      const matHair = new THREE.MeshStandardMaterial({ color: 0x241711, roughness: 0.92 });
      const matJacket = new THREE.MeshStandardMaterial({ color: 0x3b7d79, roughness: 0.78 });
      const matScarf = new THREE.MeshStandardMaterial({ color: 0xe8994a, roughness: 0.8 });
      const matPants = new THREE.MeshStandardMaterial({ color: 0x2e3540, roughness: 0.85 });
      const matBoots = new THREE.MeshStandardMaterial({ color: 0x5c3a24, roughness: 0.82 });
      const matPack = new THREE.MeshStandardMaterial({ color: 0xb8593c, roughness: 0.82 });
      const matRoll = new THREE.MeshStandardMaterial({ color: 0xe6dac4, roughness: 0.85 });
      const matWood = new THREE.MeshStandardMaterial({ color: 0x6f4a2d, roughness: 0.85 });
      const matBrass = new THREE.MeshStandardMaterial({
        color: 0xe2b659,
        roughness: 0.32,
        metalness: 0.7,
      });
      const matEye = new THREE.MeshStandardMaterial({ color: 0x1a1412, roughness: 0.2 });
      const matCheek = new THREE.MeshStandardMaterial({ color: 0xe49484, roughness: 0.9 });

      // Legs (child-like nimble proportions, total height ~1.28)
      this.leftLeg = new THREE.Group();
      this.leftLeg.position.set(-0.11, 0.36, 0);
      const lThigh = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.28, 8), matPants);
      lThigh.position.y = -0.14;
      lThigh.castShadow = true;
      const lBoot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.17), matBoots);
      lBoot.position.set(0, -0.31, 0.03);
      lBoot.castShadow = true;
      this.leftLeg.add(lThigh, lBoot);

      this.rightLeg = new THREE.Group();
      this.rightLeg.position.set(0.11, 0.36, 0);
      const rThigh = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.28, 8), matPants);
      rThigh.position.y = -0.14;
      rThigh.castShadow = true;
      const rBoot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.17), matBoots);
      rBoot.position.set(0, -0.31, 0.03);
      rBoot.castShadow = true;
      this.rightLeg.add(rThigh, rBoot);

      this.bodyPivot.add(this.leftLeg, this.rightLeg);

      // Torso (cozy alpine jacket, slightly A-line)
      this.torso = new THREE.Group();
      this.torso.position.y = 0.56;
      const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.42, 10), matJacket);
      coat.castShadow = true;
      coat.receiveShadow = true;
      this.torso.add(coat);

      // Scarf collar + fluttering tail
      const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.048, 8, 14), matScarf);
      scarfRing.rotation.x = Math.PI / 2;
      scarfRing.position.y = 0.2;
      scarfRing.castShadow = true;
      this.torso.add(scarfRing);

      this.scarfTail = new THREE.Group();
      this.scarfTail.position.set(0.07, 0.18, -0.13);
      const tailMesh = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.035), matScarf);
      tailMesh.position.set(0, -0.11, -0.02);
      tailMesh.rotation.x = 0.25;
      tailMesh.castShadow = true;
      this.scarfTail.add(tailMesh);
      this.torso.add(this.scarfTail);

      // Hiking Backpack
      const packGroup = new THREE.Group();
      packGroup.position.set(0, 0.02, -0.2);
      const packMain = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.16), matPack);
      packMain.castShadow = true;
      packGroup.add(packMain);

      const packPocket = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.05), matPack);
      packPocket.position.set(0, -0.06, -0.09);
      packGroup.add(packPocket);

      // Rolled sleeping pad on top of pack
      const sleepRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.28, 10), matRoll);
      sleepRoll.rotation.z = Math.PI / 2;
      sleepRoll.position.set(0, 0.18, 0);
      sleepRoll.castShadow = true;
      packGroup.add(sleepRoll);

      // Tiny brass charm/lantern on pack
      const charm = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.065, 8), matBrass);
      charm.position.set(-0.11, -0.13, -0.06);
      packGroup.add(charm);

      // Grapple hook gear (hidden until unlocked at Campsite 2)
      this.grappleGear = new THREE.Group();
      this.grappleGear.position.set(0.14, 0.06, -0.06);
      const ropeCoil = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 6, 12), matRoll);
      ropeCoil.rotation.y = Math.PI / 2;
      const hookStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6), matBrass);
      hookStem.position.y = -0.07;
      const hookClaw = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.01, 6, 10, Math.PI), matBrass);
      hookClaw.position.y = -0.12;
      hookClaw.rotation.z = Math.PI;
      this.grappleGear.add(ropeCoil, hookStem, hookClaw);
      this.grappleGear.visible = false;
      packGroup.add(this.grappleGear);

      this.torso.add(packGroup);

      // Arms
      this.leftArm = new THREE.Group();
      this.leftArm.position.set(-0.2, 0.15, 0);
      const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.27, 8), matJacket);
      lSleeve.position.y = -0.13;
      lSleeve.castShadow = true;
      const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), matSkin);
      lHand.position.y = -0.27;
      this.leftArm.add(lSleeve, lHand);
      this.torso.add(this.leftArm);

      this.rightArm = new THREE.Group();
      this.rightArm.position.set(0.2, 0.15, 0);
      const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.27, 8), matJacket);
      rSleeve.position.y = -0.13;
      rSleeve.castShadow = true;
      const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), matSkin);
      rHand.position.y = -0.27;
      this.rightArm.add(rSleeve, rHand);

      // Walking stick in right hand!
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.92, 7), matWood);
      stick.position.set(0.03, -0.22, 0.14);
      stick.rotation.x = 0.28;
      stick.castShadow = true;
      const stickWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 7), matScarf);
      stickWrap.position.set(0.03, -0.24, 0.13);
      stickWrap.rotation.x = 0.28;
      this.rightArm.add(stick, stickWrap);

      this.torso.add(this.rightArm);

      // Head (slightly larger child-like ratio, warm expressive look)
      this.headGroup = new THREE.Group();
      this.headGroup.position.y = 0.39;

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), matSkin);
      head.castShadow = true;
      this.headGroup.add(head);

      // Eyes & rosy cheeks (facing +Z local forward)
      const lEye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), matEye);
      lEye.position.set(-0.072, 0.02, 0.19);
      const rEye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), matEye);
      rEye.position.set(0.072, 0.02, 0.19);
      const lCheek = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), matCheek);
      lCheek.scale.set(1.2, 0.7, 0.5);
      lCheek.position.set(-0.11, -0.035, 0.175);
      const rCheek = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), matCheek);
      rCheek.scale.set(1.2, 0.7, 0.5);
      rCheek.position.set(0.11, -0.035, 0.175);
      this.headGroup.add(lEye, rEye, lCheek, rCheek);

      // Dark, very wavy hair — soft flowing waves framing Ada's head and neck
      this.hairGroup = new THREE.Group();
      const matHairWave = new THREE.MeshStandardMaterial({ color: 0x261812, roughness: 0.88 });

      // Smooth crown cap so the top of her head feels sleek and natural
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.222, 16, 12), matHairWave);
      crown.position.set(0, 0.045, -0.025);
      crown.scale.set(1.02, 0.96, 1.05);
      crown.castShadow = true;
      this.hairGroup.add(crown);

      // Soft parted bangs sweeping gently across her forehead
      const bangL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), matHairWave);
      bangL.position.set(-0.08, 0.14, 0.12);
      bangL.scale.set(1.25, 0.55, 0.78);
      bangL.rotation.z = 0.28;
      const bangR = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), matHairWave);
      bangR.position.set(0.09, 0.145, 0.115);
      bangR.scale.set(1.15, 0.52, 0.75);
      bangR.rotation.z = -0.32;
      this.hairGroup.add(bangL, bangR);

      // Flowing wavy locks cascading down the sides and back (tapered sinuous strands)
      const waveLockSpecs = [
        // Side locks framing face
        { x: -0.19, y: -0.01, z: 0.03, rx: 0.12, rz: 0.22, s: 1.0, len: 0.34 },
        { x: 0.19, y: -0.01, z: 0.03, rx: 0.12, rz: -0.22, s: 1.0, len: 0.34 },
        { x: -0.20, y: -0.03, z: -0.07, rx: 0.22, rz: 0.16, s: 1.05, len: 0.38 },
        { x: 0.20, y: -0.03, z: -0.07, rx: 0.22, rz: -0.16, s: 1.05, len: 0.38 },
        // Full wavy cascade down the back
        { x: -0.13, y: -0.03, z: -0.17, rx: 0.30, rz: 0.08, s: 1.12, len: 0.42 },
        { x: 0.13, y: -0.03, z: -0.17, rx: 0.30, rz: -0.08, s: 1.12, len: 0.42 },
        { x: -0.05, y: -0.04, z: -0.20, rx: 0.34, rz: 0.03, s: 1.16, len: 0.44 },
        { x: 0.05, y: -0.04, z: -0.20, rx: 0.34, rz: -0.03, s: 1.16, len: 0.44 },
      ];

      this.hairLocks = [];
      for (let i = 0; i < waveLockSpecs.length; i++) {
        const w = waveLockSpecs[i];
        const lockGroup = new THREE.Group();
        lockGroup.position.set(w.x, w.y + 0.06, w.z);
        lockGroup.rotation.set(w.rx, 0, w.rz);

        // Build each lock from 3 gently offset S-curve wave segments
        for (let seg = 0; seg < 3; seg++) {
          const t = seg / 2;
          const segMesh = new THREE.Mesh(new THREE.SphereGeometry(0.065 * w.s * (1 - t * 0.18), 10, 8), matHairWave);
          const waveOffset = Math.sin(seg * 2.1 + i * 0.9) * 0.028;
          segMesh.position.set(waveOffset, -seg * (w.len * 0.36), -Math.cos(seg * 1.8) * 0.018);
          segMesh.scale.set(0.88, 1.55, 0.82);
          segMesh.castShadow = true;
          lockGroup.add(segMesh);
        }

        this.hairGroup.add(lockGroup);
        this.hairLocks.push({ group: lockGroup, baseRx: w.rx, phase: i * 0.8 });
      }

      this.headGroup.add(this.hairGroup);
      this.torso.add(this.headGroup);
      this.bodyPivot.add(this.torso);
    }

    _buildDropShadow(scene) {
      // Soft dark shadow disc projected directly below Ada for crisp 3D platforming depth perception
      const geo = new THREE.CircleGeometry(0.42, 20);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: 0x0b1016,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      this.dropShadow = new THREE.Mesh(geo, mat);
      this.dropShadow.position.y = 0.03;
      scene.add(this.dropShadow);
    }

    setHasGrapple(has) {
      this.hasGrappleVisual = has;
      if (this.grappleGear) {
        this.grappleGear.visible = has;
      }
    }

    triggerSquash(amount) {
      this.squash = amount;
    }

    getHandWorldPosition(outVec) {
      this.group.updateMatrixWorld(true);
      outVec.set(0.2, 0.72, 0.15);
      return this.group.localToWorld(outVec);
    }

    updateAnimation(dt, horizSpeed, vy, grounded, isGrappling) {
      // Smooth squash & stretch back to 1
      this.squash += (1 - this.squash) * Math.min(1, dt * 14);
      const invSqrt = 1 / Math.sqrt(Math.max(0.5, this.squash));
      this.bodyPivot.scale.set(invSqrt, this.squash, invSqrt);

      const speedNorm = Math.min(1, horizSpeed / 6.5);

      if (isGrappling) {
        // Exhilarating grapple swing pose!
        this.animTime += dt * 6;
        this.leftLeg.rotation.x = 0.45;
        this.rightLeg.rotation.x = -0.25;
        this.leftArm.rotation.x = -2.1;
        this.rightArm.rotation.x = -2.4;
        this.torso.rotation.x = 0.22;
        this.torso.position.y = 0.56;
        this.scarfTail.rotation.x = 0.9 + Math.sin(this.animTime * 2) * 0.2;
      } else if (!grounded) {
        // Airborne jump / fall pose
        this.animTime += dt * 4;
        const tuck = vy > 0 ? 0.55 : -0.25;
        this.leftLeg.rotation.x = tuck;
        this.rightLeg.rotation.x = -tuck * 0.7;
        this.leftArm.rotation.x = vy > 0 ? -1.1 : -0.6;
        this.rightArm.rotation.x = vy > 0 ? -0.9 : -0.4;
        this.torso.rotation.x = 0.12;
        this.torso.position.y = 0.56;
        this.scarfTail.rotation.x = 0.75 + Math.sin(this.animTime * 2.5) * 0.15;
        this.hairGroup.position.y = THREE.MathUtils.clamp(-vy * 0.004, -0.025, 0.035);
      } else if (speedNorm > 0.06) {
        // Running / walking cycle
        this.animTime += dt * (7.5 + speedNorm * 6.5);
        const swing = Math.sin(this.animTime) * 0.72 * speedNorm;
        this.leftLeg.rotation.x = swing;
        this.rightLeg.rotation.x = -swing;
        this.leftArm.rotation.x = -swing * 0.85;
        this.rightArm.rotation.x = swing * 0.65 - 0.15;
        this.torso.position.y = 0.56 + Math.abs(Math.cos(this.animTime)) * 0.045 * speedNorm;
        this.torso.rotation.x = 0.14 * speedNorm;
        this.scarfTail.rotation.x = 0.35 + speedNorm * 0.55 + Math.sin(this.animTime * 1.5) * 0.14;
        this.hairGroup.position.y = Math.abs(Math.sin(this.animTime)) * 0.022 * speedNorm;
      } else {
        // Cozy idle breathing
        this.animTime += dt * 2.2;
        this.leftLeg.rotation.x *= 0.82;
        this.rightLeg.rotation.x *= 0.82;
        this.leftArm.rotation.x *= 0.82;
        this.rightArm.rotation.x += (-0.12 - this.rightArm.rotation.x) * Math.min(1, dt * 8);
        this.torso.position.y = 0.56 + Math.sin(this.animTime) * 0.012;
        this.torso.rotation.x *= 0.85;
        this.scarfTail.rotation.x = 0.18 + Math.sin(this.animTime * 1.3) * 0.08;
        this.hairGroup.position.y = Math.sin(this.animTime) * 0.006;
      }

      // Subtle flowing sway on Ada's wavy hair locks
      if (this.hairLocks) {
        const swayAmp = grounded ? 0.06 + speedNorm * 0.16 : 0.24;
        const lift = !grounded ? THREE.MathUtils.clamp(-vy * 0.02, -0.12, 0.28) : speedNorm * 0.14;
        for (const lock of this.hairLocks) {
          lock.group.rotation.x =
            lock.baseRx + lift + Math.sin(this.animTime * 1.4 + lock.phase) * swayAmp;
        }
      }
    }

    updateDropShadow(x, y, z, playerY) {
      if (y === null || y === undefined) {
        this.dropShadow.visible = false;
        return;
      }
      const dist = Math.max(0, playerY - y);
      if (dist > 22) {
        this.dropShadow.visible = false;
        return;
      }
      this.dropShadow.visible = true;
      this.dropShadow.position.set(x, y + 0.035, z);
      const scale = Math.max(0.45, 1 - dist * 0.045);
      this.dropShadow.scale.set(scale, 1, scale);
      this.dropShadow.material.opacity = Math.max(0.1, 0.45 - dist * 0.022);
    }
  }

  window.QuietAscent.AdaCharacter = AdaCharacter;
})();

// Continuous Mountain Level: Base Camp -> Campsite 1 -> Campsite 2 -> Campsite 3
// Includes static ledges, bridges, moving platforms (horizontal & vertical),
// campsites (tents, campfires, cairns, notes), equipment pickup, and grapple anchors.
(function () {
  window.QuietAscent = window.QuietAscent || {};

  class MountainLevel {
    constructor(scene, world) {
      this.scene = scene;
      this.world = world;

      this.platforms = [];
      this.movingPlatforms = [];
      this.campsites = [];
      this.interactables = [];
      this.grappleAnchors = [];
      this.fireParticles = [];
      this.campLights = [];
      this.pennants = [];

      this._initMaterials();
      this._buildLevel();
    }

    _initMaterials() {
      this.matMossTop = new THREE.MeshStandardMaterial({ color: 0x6b8f55, roughness: 0.9, flatShading: true });
      this.matRock = new THREE.MeshStandardMaterial({ color: 0x7d766d, roughness: 0.88, flatShading: true });
      this.matGranite = new THREE.MeshStandardMaterial({ color: 0x78808a, roughness: 0.85, flatShading: true });
      this.matAlpineStone = new THREE.MeshStandardMaterial({ color: 0x9099a6, roughness: 0.82, flatShading: true });
      this.matWood = new THREE.MeshStandardMaterial({ color: 0x8f623d, roughness: 0.85 });
      this.matDarkWood = new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.88 });
      this.matIron = new THREE.MeshStandardMaterial({ color: 0x414852, roughness: 0.55, metalness: 0.5 });
      this.matBrass = new THREE.MeshStandardMaterial({
        color: 0xf0be54,
        roughness: 0.28,
        metalness: 0.72,
        emissive: 0x4d3108,
        emissiveIntensity: 0.35,
      });
      this.matTentWarm = new THREE.MeshStandardMaterial({ color: 0xd9753b, roughness: 0.82, side: THREE.DoubleSide });
      this.matTentTeal = new THREE.MeshStandardMaterial({ color: 0x3b7b78, roughness: 0.82, side: THREE.DoubleSide });
      this.matTentCream = new THREE.MeshStandardMaterial({ color: 0xe8dec8, roughness: 0.85, side: THREE.DoubleSide });
      this.matPaper = new THREE.MeshStandardMaterial({
        color: 0xfcf4e3,
        emissive: 0xffe2a8,
        emissiveIntensity: 0.45,
        roughness: 0.7,
      });
    }

    // Helper: Convert spiral polar coords (angle in radians, altitude y, extra radial offset) to world XYZ
    _spiralPos(angle, y, rExtra = 2.8) {
      const r = this.world.getMountainRadius(y) + rExtra;
      return new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
    }

    // Add a round rocky / mossy / granite ledge
    _addRoundPlatform(pos, radius, height, style = 'moss', surface = 'stone') {
      const group = new THREE.Group();
      group.position.copy(pos);

      const baseMat =
        style === 'alpine' ? this.matAlpineStone : style === 'granite' ? this.matGranite : this.matRock;

      // Tapered rocky underside so ledges look anchored and natural
      const rockMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius * 0.76, height, 9),
        baseMat
      );
      rockMesh.position.y = -height / 2;
      rockMesh.castShadow = true;
      rockMesh.receiveShadow = true;
      group.add(rockMesh);

      if (style === 'moss') {
        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(radius * 1.03, radius * 0.98, 0.24, 9),
          this.matMossTop
        );
        cap.position.y = -0.1;
        cap.receiveShadow = true;
        group.add(cap);
      } else if (style === 'alpine') {
        // Subtle snow rim on high granite
        const snowCap = new THREE.Mesh(
          new THREE.CylinderGeometry(radius * 1.01, radius * 0.98, 0.16, 9),
          new THREE.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.85, flatShading: true })
        );
        snowCap.position.y = -0.07;
        snowCap.receiveShadow = true;
        group.add(snowCap);
      }

      this.scene.add(group);

      const plat = {
        type: 'cylinder',
        mesh: group,
        position: pos.clone(),
        prevPosition: pos.clone(),
        delta: new THREE.Vector3(),
        radius: radius,
        topY: pos.y,
        height: height,
        surface: surface,
        isMoving: false,
      };
      this.platforms.push(plat);
      return plat;
    }

    // Add a wooden bridge / rectangular timber platform (aligned to rotationY)
    _addBoxPlatform(pos, width, height, depth, rotationY = 0, surface = 'wood') {
      const group = new THREE.Group();
      group.position.copy(pos);
      group.rotation.y = rotationY;

      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, depth),
        surface === 'wood' ? this.matWood : this.matGranite
      );
      deck.position.y = -height / 2;
      deck.castShadow = true;
      deck.receiveShadow = true;
      group.add(deck);

      if (surface === 'wood') {
        // Side trim beams for visual craft
        const railL = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.12, 0.14), this.matDarkWood);
        railL.position.set(0, 0.04, depth / 2 - 0.08);
        const railR = railL.clone();
        railR.position.z = -depth / 2 + 0.08;
        group.add(railL, railR);
      }

      this.scene.add(group);

      const plat = {
        type: 'box',
        mesh: group,
        position: pos.clone(),
        prevPosition: pos.clone(),
        delta: new THREE.Vector3(),
        halfW: width / 2,
        halfD: depth / 2,
        rotationY: rotationY,
        topY: pos.y,
        height: height,
        surface: surface,
        isMoving: false,
      };
      this.platforms.push(plat);
      return plat;
    }

    // Add a moving timber platform gliding smoothly between startPos and endPos with visible iron guide rail
    _addMovingPlatform(startPos, endPos, width, depth, speed, phase = 0) {
      const mid = startPos.clone().add(endPos).multiplyScalar(0.5);
      const dir = endPos.clone().sub(startPos);
      const length = dir.length();
      const rotY = Math.atan2(dir.x, dir.z);

      // Visible iron guide cable/rail so players can immediately read the platform's path!
      const railGeo = new THREE.CylinderGeometry(0.06, 0.06, length + 0.8, 6);
      const rail = new THREE.Mesh(railGeo, this.matIron);
      rail.position.copy(mid);
      rail.position.y -= 0.42;
      rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      this.scene.add(rail);

      // End bumper posts
      for (const ep of [startPos, endPos]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.9, 6), this.matIron);
        post.position.set(ep.x, ep.y - 0.55, ep.z);
        this.scene.add(post);
      }

      const plat = this._addBoxPlatform(startPos.clone(), width, 0.45, depth, rotY, 'wood');
      plat.isMoving = true;
      plat.startPos = startPos.clone();
      plat.endPos = endPos.clone();
      plat.speed = speed;
      plat.phase = phase;

      // Brass corner rivets so moving platforms stand out clearly
      const cornerMat = this.matBrass;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 6), cornerMat);
          bolt.position.set(sx * (width / 2 - 0.18), 0.05, sz * (depth / 2 - 0.18));
          plat.mesh.add(bolt);
        }
      }

      this.movingPlatforms.push(plat);
      return plat;
    }

    // Add a Grapple Hook Anchor Ring hanging from a timber/iron jib
    _addGrappleAnchor(anchorPos, mountainCenterDir) {
      const group = new THREE.Group();
      group.position.copy(anchorPos);

      // Support beam reaching back toward the mountain core
      const inward = new THREE.Vector3(-anchorPos.x, 0, -anchorPos.z).normalize();
      const beamLen = 5.5;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, beamLen), this.matDarkWood);
      beam.position.copy(inward.clone().multiplyScalar(beamLen / 2));
      beam.position.y += 0.95;
      beam.lookAt(anchorPos.clone().add(new THREE.Vector3(0, 0.95, 0)));
      beam.castShadow = true;
      group.add(beam);

      // Hanging chain/rod
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 6), this.matIron);
      rod.position.y = 0.48;
      group.add(rod);

      // Gleaming brass grapple ring
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.11, 10, 20), this.matBrass);
      ring.castShadow = true;
      group.add(ring);

      // Subtle glowing core halo so it's unmistakable from afar
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xffe4a0, transparent: true, opacity: 0.75 })
      );
      group.add(halo);

      this.scene.add(group);

      const anchor = {
        position: anchorPos.clone(),
        mesh: group,
        ring: ring,
        halo: halo,
      };
      this.grappleAnchors.push(anchor);
      return anchor;
    }

    // Small decorative stone cairn along the trail
    _addCairn(pos) {
      const group = new THREE.Group();
      group.position.copy(pos);
      const sizes = [0.28, 0.21, 0.15, 0.1];
      let y = 0.1;
      for (const s of sizes) {
        const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), this.matGranite);
        stone.scale.set(1.2, 0.65, 1.1);
        stone.position.y = y;
        stone.rotation.y = s * 12;
        stone.castShadow = true;
        group.add(stone);
        y += s * 0.95;
      }
      this.scene.add(group);
    }

    // Build a full campsite with tent, campfire, embers, note, optional equipment & cairn
    _addCampsite(config) {
      const { id, name, elevationLabel, pos, radius, style, tentMat, note, equipment, facingAngle } = config;

      // Ground platform for the campsite
      this._addRoundPlatform(pos, radius, style === 'base' ? 1.5 : 3.2, style === 'base' ? 'moss' : style, 'stone');

      const campGroup = new THREE.Group();
      campGroup.position.copy(pos);
      campGroup.rotation.y = facingAngle || 0;

      // 1. Cozy A-Frame Tent
      const tentGroup = new THREE.Group();
      tentGroup.position.set(-1.55, 0, -1.1);
      tentGroup.rotation.y = 0.55;
      const tentGeo = new THREE.CylinderGeometry(0.05, 1.35, 1.65, 4);
      tentGeo.rotateY(Math.PI / 4);
      const tentMesh = new THREE.Mesh(tentGeo, tentMat || this.matTentWarm);
      tentMesh.position.y = 0.82;
      tentMesh.scale.set(1.0, 0.95, 1.25);
      tentMesh.castShadow = true;
      tentMesh.receiveShadow = true;
      tentGroup.add(tentMesh);

      // Tent entrance flap dark interior
      const door = new THREE.Mesh(
        new THREE.ConeGeometry(0.42, 0.95, 3),
        new THREE.MeshStandardMaterial({ color: 0x241d1a, roughness: 0.95 })
      );
      door.position.set(0, 0.45, 0.82);
      tentGroup.add(door);
      campGroup.add(tentGroup);

      // 2. Campfire ring + logs + glowing flame + warm point light
      const firePosLocal = new THREE.Vector3(0.45, 0, 0.45);
      const fireGroup = new THREE.Group();
      fireGroup.position.copy(firePosLocal);

      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), this.matGranite);
        rock.position.set(Math.cos(a) * 0.52, 0.08, Math.sin(a) * 0.52);
        fireGroup.add(rock);
      }

      const log1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.72, 6), this.matDarkWood);
      log1.rotation.z = Math.PI / 2;
      log1.rotation.y = 0.5;
      log1.position.y = 0.1;
      const log2 = log1.clone();
      log2.rotation.y = -0.6;
      fireGroup.add(log1, log2);

      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.58, 6),
        new THREE.MeshBasicMaterial({ color: 0xffa63d })
      );
      flame.position.y = 0.34;
      fireGroup.add(flame);

      const innerFlame = new THREE.Mesh(
        new THREE.ConeGeometry(0.12, 0.36, 5),
        new THREE.MeshBasicMaterial({ color: 0xfff0a6 })
      );
      innerFlame.position.y = 0.28;
      fireGroup.add(innerFlame);

      const fireLight = new THREE.PointLight(0xff9b42, 1.35, 13, 1.6);
      fireLight.position.set(0, 0.9, 0);
      fireGroup.add(fireLight);
      this.campLights.push({ light: fireLight, flame, innerFlame, baseIntensity: 1.35, phase: id * 1.7 });

      campGroup.add(fireGroup);

      // Rising ember/smoke particles for visibility from far below & above!
      const fireWorldPos = firePosLocal.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), facingAngle || 0).add(pos);
      for (let i = 0; i < 6; i++) {
        const ember = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.12, 0),
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? 0xffe2b5 : 0xffb35c,
            transparent: true,
            opacity: 0.6,
          })
        );
        this.scene.add(ember);
        this.fireParticles.push({
          mesh: ember,
          origin: fireWorldPos.clone(),
          offset: i / 6,
          speed: 0.22 + (i % 3) * 0.05,
        });
      }

      // 3. Climber's Note perched on a small wooden crate / stump
      const noteLocal = new THREE.Vector3(1.65, 0, -0.45);
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.55, 7), this.matDarkWood);
      stump.position.set(noteLocal.x, 0.27, noteLocal.z);
      stump.castShadow = true;
      campGroup.add(stump);

      const noteMesh = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.48), this.matPaper);
      noteMesh.position.set(noteLocal.x, 0.58, noteLocal.z);
      noteMesh.rotation.y = -0.35;
      campGroup.add(noteMesh);

      const noteWorldPos = noteLocal.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), facingAngle || 0).add(pos);
      this.interactables.push({
        type: 'note',
        id: `note-${id}`,
        campId: id,
        campTag: name.toUpperCase(),
        elevationLabel,
        title: note.title,
        body: note.body,
        signature: note.signature,
        position: noteWorldPos,
        mesh: noteMesh,
        promptText: 'Read Climber\'s Note',
        radius: 2.7,
        collected: false,
      });

      // 4. Optional Equipment Pickup (Grapple Hook at Campsite 2!)
      if (equipment) {
        const eqLocal = new THREE.Vector3(1.4, 0, 1.35);
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.56, 0.7), this.matWood);
        crate.position.set(eqLocal.x, 0.28, eqLocal.z);
        crate.castShadow = true;
        campGroup.add(crate);

        const eqGroup = new THREE.Group();
        eqGroup.position.set(eqLocal.x, 0.85, eqLocal.z);

        const rope = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 8, 16), this.matTentCream);
        rope.rotation.x = Math.PI / 2;
        const hookBar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.42, 8), this.matBrass);
        hookBar.position.y = 0.05;
        const claw1 = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 12, Math.PI), this.matBrass);
        claw1.position.y = 0.22;
        const claw2 = claw1.clone();
        claw2.rotation.y = Math.PI / 2;
        eqGroup.add(rope, hookBar, claw1, claw2);
        campGroup.add(eqGroup);

        const eqWorldPos = eqLocal.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), facingAngle || 0).add(pos);
        this.interactables.push({
          type: 'equipment',
          equipId: equipment.id,
          id: `equip-${equipment.id}`,
          title: equipment.title,
          body: equipment.body,
          position: eqWorldPos,
          mesh: eqGroup,
          promptText: `Take ${equipment.title}`,
          radius: 2.8,
          collected: false,
        });
      }

      // 5. Stone Cairn landmark
      const cairnWorld = new THREE.Vector3(-0.3, 0, -2.3)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), facingAngle || 0)
        .add(pos);
      this._addCairn(cairnWorld);

      // 6. Special Campsite details
      if (id === 0) {
        // Trailhead wooden signpost at Base Camp
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.9, 6), this.matDarkWood);
        post.position.set(2.4, 0.95, -1.5);
        post.castShadow = true;
        const sign = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.36, 0.08), this.matWood);
        sign.position.set(2.4, 1.65, -1.5);
        sign.rotation.y = -0.45;
        campGroup.add(post, sign);
      }

      if (id === 3) {
        // Cloudline Overlook fluttering summit pennants & wooden bench!
        const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.55), this.matWood);
        benchSeat.position.set(0.2, 0.5, -2.5);
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.45), this.matDarkWood);
        legL.position.set(-0.65, 0.25, -2.5);
        const legR = legL.clone();
        legR.position.x = 1.05;
        campGroup.add(benchSeat, legL, legR);

        // Prayer flag / alpine pennant line
        const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.6, 6), this.matDarkWood);
        p1.position.set(-2.6, 1.3, 0.8);
        const p2 = p1.clone();
        p2.position.set(2.6, 1.3, -1.2);
        campGroup.add(p1, p2);

        const colors = [0xd95b43, 0xe8b954, 0x4f918c, 0xf2ece1, 0x5c7fa3];
        for (let i = 0; i < 7; i++) {
          const t = (i + 1) / 8;
          const fx = THREE.MathUtils.lerp(-2.6, 2.6, t);
          const fz = THREE.MathUtils.lerp(0.8, -1.2, t);
          const sag = Math.sin(t * Math.PI) * 0.45;
          const flag = new THREE.Mesh(
            new THREE.PlaneGeometry(0.34, 0.42),
            new THREE.MeshStandardMaterial({
              color: colors[i % colors.length],
              side: THREE.DoubleSide,
              roughness: 0.7,
            })
          );
          flag.position.set(fx, 2.3 - sag, fz);
          campGroup.add(flag);
          this.pennants.push({ mesh: flag, phase: i * 0.7 });
        }
      }

      this.scene.add(campGroup);

      // Spawn point slightly in front of the campfire so Ada stands safely on the camp
      const spawnWorld = new THREE.Vector3(0.2, 0.1, 1.9)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), facingAngle || 0)
        .add(pos);

      this.campsites.push({
        id,
        name,
        pos: pos.clone(),
        spawnPos: spawnWorld,
        triggerRadius: radius + 1.1,
        visited: id === 0,
      });
    }

    _buildLevel() {
      // ============================================================
      // BASE CAMP (Elevation 0m) — Lush valley meadow clearing
      // ============================================================
      const basePos = new THREE.Vector3(0, 0.1, 28.0);
      this._addCampsite({
        id: 0,
        name: 'Base Camp',
        elevationLabel: '0m',
        pos: basePos,
        radius: 5.4,
        style: 'base',
        tentMat: this.matTentTeal,
        facingAngle: 0,
        note: {
          title: 'Trailhead Note',
          body:
            'If you found this little clearing, the old trail is still holding together.\n\n' +
            'I packed light and started up at dawn. The mountain is quieter than I expected — just wind in the pines and stone underfoot. I\'ll leave notes at each camp as I go.\n\n' +
            'Follow the mossy ledges to the right. Take your time, and don\'t forget to look back once you\'re up there.',
          signature: '— Mara',
        },
      });

      // ============================================================
      // SECTION 1: BASE CAMP -> CAMPSITE 1 ("The Foothill Steps")
      // Gentle tutorial: wide mossy ledges -> wooden bridge -> tiered rock pillars
      // ============================================================
      const s1Steps = [
        { a: 1.35, y: 1.0, r: 2.6, extra: 3.6, style: 'moss' },
        { a: 1.14, y: 2.2, r: 2.4, extra: 3.3, style: 'moss' },
        { a: 0.92, y: 3.5, r: 2.3, extra: 3.2, style: 'moss' },
        { a: 0.70, y: 4.9, r: 2.2, extra: 3.1, style: 'moss' },
      ];
      for (const s of s1Steps) {
        this._addRoundPlatform(this._spiralPos(s.a, s.y, s.extra), s.r, 2.2, s.style, 'stone');
      }

      // Wooden footbridge spanning a gentle gap (aligned tangentially to the mountain spiral)
      const bridgePos = this._spiralPos(0.46, 6.2, 3.1);
      this._addBoxPlatform(bridgePos, 2.0, 0.36, 5.4, -0.46, 'wood');

      // Second half of Section 1: livelier jumps with real gaps & smaller rock perches
      const s1Upper = [
        { a: 0.21, y: 7.6, r: 2.1, extra: 3.1, style: 'moss' },
        { a: -0.02, y: 9.3, r: 1.8, extra: 3.3, style: 'granite' },
        { a: -0.24, y: 11.0, r: 1.75, extra: 3.0, style: 'granite' },
        { a: -0.45, y: 12.6, r: 1.9, extra: 3.2, style: 'moss' },
      ];
      for (const s of s1Upper) {
        this._addRoundPlatform(this._spiralPos(s.a, s.y, s.extra), s.r, 2.4, s.style, 'stone');
      }

      // ============================================================
      // CAMPSITE 1 (Elevation 14m) — "Pine Ledge Camp"
      // ============================================================
      const camp1Pos = this._spiralPos(-0.74, 14.0, 3.8);
      this._addCampsite({
        id: 1,
        name: 'Campsite 1 · Pine Ledge',
        elevationLabel: '14m',
        pos: camp1Pos,
        radius: 4.5,
        style: 'moss',
        tentMat: this.matTentWarm,
        facingAngle: 2.2,
        note: {
          title: 'Above the Meadow',
          body:
            'Look down — you can still see the base camp tent like a little lantern in the trees.\n\n' +
            'Ahead of here, the trail builders strung iron cables and timber lifts across the rock faces. Some of them still glide along the windward wall on their old counterweights.\n\n' +
            'Wait for the deck, step on, and let it carry you.',
          signature: '— Mara',
        },
      });

      // ============================================================
      // SECTION 2: CAMPSITE 1 -> CAMPSITE 2 ("The Windward Lifts")
      // Starts easier than end of Sec 1, introduces horizontal & vertical moving platforms
      // ============================================================
      // Safe entry terrace right next to Campsite 1
      this._addRoundPlatform(this._spiralPos(-1.02, 14.6, 3.4), 2.5, 2.5, 'granite', 'stone');

      // Moving Platform #1: Gentle horizontal glider
      const m1Start = this._spiralPos(-1.18, 15.1, 3.4);
      const m1End = this._spiralPos(-1.46, 15.6, 3.4);
      this._addMovingPlatform(m1Start, m1End, 3.2, 3.0, 0.72, 0);

      // Broad landing rock after first moving platform
      this._addRoundPlatform(this._spiralPos(-1.66, 16.3, 3.3), 2.6, 2.8, 'granite', 'stone');
      this._addCairn(this._spiralPos(-1.66, 16.3, 2.0));

      // Step up to Vertical Elevator Lift
      this._addRoundPlatform(this._spiralPos(-1.87, 17.6, 3.3), 2.3, 2.6, 'granite', 'stone');

      // Moving Platform #2: Smooth Vertical Elevator Lift (y = 17.9 -> 23.0)
      const m2Start = this._spiralPos(-2.05, 17.9, 3.6);
      const m2End = this._spiralPos(-2.05, 23.0, 3.6);
      this._addMovingPlatform(m2Start, m2End, 3.2, 3.2, 0.82, 0.5);

      // Mid-section resting terrace
      this._addRoundPlatform(this._spiralPos(-2.25, 23.5, 3.3), 2.6, 2.6, 'granite', 'stone');

      // Moving Platform #3: Horizontal glider across rocky cleft
      const m3Start = this._spiralPos(-2.41, 24.1, 3.5);
      const m3End = this._spiralPos(-2.68, 24.9, 3.5);
      this._addMovingPlatform(m3Start, m3End, 2.8, 2.8, 1.0, 1.2);

      // Small stone spire perch
      this._addRoundPlatform(this._spiralPos(-2.85, 25.9, 3.3), 2.1, 2.8, 'granite', 'stone');

      // Moving Platform #4: Diagonal ascending lift up to Campsite 2!
      const m4Start = this._spiralPos(-3.01, 26.5, 3.7);
      const m4End = this._spiralPos(-3.24, 30.8, 3.7);
      this._addMovingPlatform(m4Start, m4End, 3.0, 3.0, 0.88, 2.1);

      // ============================================================
      // CAMPSITE 2 (Elevation 32m) — "Timberline Camp" (Note + Grapple Hook!)
      // ============================================================
      const camp2Pos = this._spiralPos(-3.48, 32.0, 4.1);
      this._addCampsite({
        id: 2,
        name: 'Campsite 2 · Timberline',
        elevationLabel: '32m',
        pos: camp2Pos,
        radius: 4.8,
        style: 'granite',
        tentMat: this.matTentCream,
        facingAngle: 0.7,
        note: {
          title: 'The Collapsed Bridge',
          body:
            'The air up here smells like cold stone and cedar. The trees don\'t climb much higher than this.\n\n' +
            'Just past camp, the old footbridge over the Skyward Chasm gave out years ago — only the brass rigging rings are still bolted into the cliffs. I found an extra grappling hook in my pack and left it on the crate for you.\n\n' +
            'Look toward a brass ring until it lights up, then fire the grapple to swing across!',
          signature: '— Mara',
        },
        equipment: {
          id: 'grapple',
          title: 'Brass Grapple Hook',
          body: 'Press Shift / Right-Click (or RB / RT / B on Gamepad) when a brass grapple ring is highlighted to swing across wide chasms!',
        },
      });

      // ============================================================
      // SECTION 3: CAMPSITE 2 -> CAMPSITE 3 ("The Skyward Chasm")
      // Grapple intro -> Chained grapple -> Moving platform + Grapple combo finale!
      // ============================================================
      // Safe grapple launch ledge
      this._addRoundPlatform(this._spiralPos(-3.78, 32.5, 3.5), 2.7, 2.8, 'granite', 'stone');

      // Grapple Anchor #1 (wide dramatic chasm — ~12u span)
      this._addGrappleAnchor(this._spiralPos(-4.10, 38.2, 4.1));

      // Wide forgiving landing terrace after Grapple #1
      this._addRoundPlatform(this._spiralPos(-4.42, 34.4, 3.5), 3.3, 3.0, 'alpine', 'stone');
      this._addCairn(this._spiralPos(-4.42, 34.4, 2.1));

      // Grapple Anchor #2 -> high stone spire
      this._addGrappleAnchor(this._spiralPos(-4.74, 40.8, 4.1));
      this._addRoundPlatform(this._spiralPos(-5.04, 37.4, 3.5), 2.8, 3.0, 'alpine', 'stone');

      // Grapple Anchor #3 -> upper shelf
      this._addGrappleAnchor(this._spiralPos(-5.36, 43.8, 4.1));
      this._addRoundPlatform(this._spiralPos(-5.66, 40.6, 3.5), 3.0, 3.0, 'alpine', 'stone');

      // COMBO FINALE: Moving Platform #5 carries Ada out into range of Grapple Anchor #4!
      const m5Start = this._spiralPos(-5.88, 41.4, 3.8);
      const m5End = this._spiralPos(-6.22, 42.4, 4.0);
      this._addMovingPlatform(m5Start, m5End, 3.1, 3.1, 0.85, 0.3);

      // Grapple Anchor #4 hovering above the moving platform's far reach!
      this._addGrappleAnchor(this._spiralPos(-6.54, 48.6, 4.2));

      // Dramatic high granite balcony after the combo swing
      this._addRoundPlatform(this._spiralPos(-6.86, 45.6, 3.6), 3.1, 3.0, 'alpine', 'stone');

      // Moving Platform #6: Final vertical lift up toward Cloudline Overlook
      const m6Start = this._spiralPos(-7.10, 46.2, 3.8);
      const m6End = this._spiralPos(-7.10, 51.6, 3.8);
      this._addMovingPlatform(m6Start, m6End, 3.0, 3.0, 0.92, 1.5);

      // Final crisp alpine stepping stone before Campsite 3
      this._addRoundPlatform(this._spiralPos(-7.35, 52.8, 3.7), 2.3, 2.6, 'alpine', 'stone');

      // ============================================================
      // CAMPSITE 3 (Elevation 54m) — "Cloudline Overlook" (Demo Finale!)
      // Positioned right above the sunny front face — look down to see Base Camp & valley!
      // ============================================================
      const camp3Pos = this._spiralPos(-7.68, 54.0, 4.4);
      this._addCampsite({
        id: 3,
        name: 'Campsite 3 · Cloudline Overlook',
        elevationLabel: '54m',
        pos: camp3Pos,
        radius: 5.3,
        style: 'alpine',
        tentMat: this.matTentWarm,
        facingAngle: 2.3,
        note: {
          title: 'Above the Clouds',
          body:
            'You made it across the chasm! Sit by the fire a moment and catch your breath.\n\n' +
            'If you walk to the edge and look down, you can trace the whole way back to Base Camp and the pond in the valley. And if you tilt your head up... the real summit is still waiting up there in the snow.\n\n' +
            'That\'s as far as this demo trail goes for now — thank you for climbing with Ada!',
          signature: '— Mara (End of Demo)',
        },
      });
    }

    update(dt, time) {
      // Update moving platforms smoothly with sinusoidal easing
      for (const p of this.movingPlatforms) {
        p.prevPosition.copy(p.position);
        const t = 0.5 - 0.5 * Math.cos(time * p.speed + p.phase);
        p.position.lerpVectors(p.startPos, p.endPos, t);
        p.delta.subVectors(p.position, p.prevPosition);
        p.topY = p.position.y;
        p.mesh.position.copy(p.position);
      }

      // Animate campfire flames & warm flicker
      for (const c of this.campLights) {
        const flicker = Math.sin(time * 9.5 + c.phase) * 0.14 + Math.cos(time * 15.2 + c.phase) * 0.08;
        c.light.intensity = c.baseIntensity + flicker * 1.4;
        c.flame.scale.set(1 + flicker * 0.35, 1 + flicker * 0.65, 1 + flicker * 0.35);
        c.innerFlame.scale.set(1 - flicker * 0.25, 1 + flicker * 0.5, 1 - flicker * 0.25);
      }

      // Rising campfire smoke/embers
      for (const fp of this.fireParticles) {
        const cycle = (time * fp.speed + fp.offset) % 1;
        fp.mesh.position.set(
          fp.origin.x + Math.sin(time * 1.4 + fp.offset * 10) * (0.25 + cycle * 0.5),
          fp.origin.y + 0.5 + cycle * 4.8,
          fp.origin.z + Math.cos(time * 1.1 + fp.offset * 10) * (0.2 + cycle * 0.4)
        );
        const s = 0.6 + cycle * 1.4;
        fp.mesh.scale.setScalar(s);
        fp.mesh.material.opacity = Math.sin(cycle * Math.PI) * 0.55;
      }

      // Gentle float/glow on uncollected equipment & notes
      for (const item of this.interactables) {
        if (item.collected) continue;
        if (item.type === 'equipment' && item.mesh) {
          item.mesh.rotation.y = time * 1.4;
          item.mesh.position.y = 0.85 + Math.sin(time * 2.8) * 0.1;
        }
      }

      // Spin grapple rings gently so they catch the sunlight
      for (const a of this.grappleAnchors) {
        a.ring.rotation.y = time * 0.9;
        const pulse = 0.88 + Math.sin(time * 3.4) * 0.16;
        a.halo.scale.setScalar(pulse);
      }

      // Flutter Cloudline Overlook pennants
      for (const pen of this.pennants) {
        pen.mesh.rotation.x = Math.sin(time * 4.2 + pen.phase) * 0.28;
      }
    }
  }

  window.QuietAscent.MountainLevel = MountainLevel;
})();

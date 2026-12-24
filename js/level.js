// Continuous Mountain Level: Base Camp -> Campsite 1 -> Campsite 2 -> Campsite 3
// Features foothill approach, switchbacks, a lantern-lit mountain cave, natural rock arches,
// moving timber lifts, grapple chasms, perched alpine birds, and notes from Arlo.
(function () {
  window.QuietAscent = window.QuietAscent || {};

  class MountainLevel {
    constructor(scene, world) {
      this.scene = scene;
      this.world = world;

      this.platforms = [];
      this.movingPlatforms = [];
      this.wallColliders = [];
      this.cameraOccluders = [];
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
      this.matMossTop = new THREE.MeshStandardMaterial({ color: 0x2c4d2c, roughness: 0.92, flatShading: true });
      this.matRock = new THREE.MeshStandardMaterial({ color: 0x6b655d, roughness: 0.9, flatShading: true });
      this.matCaveRock = new THREE.MeshStandardMaterial({ color: 0x4f4b46, roughness: 0.94, flatShading: true });
      this.matGranite = new THREE.MeshStandardMaterial({ color: 0x676f78, roughness: 0.86, flatShading: true });
      this.matAlpineStone = new THREE.MeshStandardMaterial({ color: 0x828c99, roughness: 0.84, flatShading: true });
      this.matWood = new THREE.MeshStandardMaterial({ color: 0x8d603b, roughness: 0.85 });
      this.matDarkWood = new THREE.MeshStandardMaterial({ color: 0x593a22, roughness: 0.88 });
      this.matIron = new THREE.MeshStandardMaterial({ color: 0x3e454f, roughness: 0.55, metalness: 0.5 });
      this.matBrass = new THREE.MeshStandardMaterial({
        color: 0xf0be54,
        roughness: 0.28,
        metalness: 0.72,
        emissive: 0x4d3108,
        emissiveIntensity: 0.38,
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

    _spiralPos(angle, y, rExtra = 3.2) {
      const r = this.world.getMountainRadius(y) + rExtra;
      return new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
    }

    _addRoundPlatform(pos, radius, height, style = 'moss', surface = 'stone') {
      const group = new THREE.Group();
      group.position.copy(pos);

      const baseMat =
        style === 'alpine'
          ? this.matAlpineStone
          : style === 'granite'
          ? this.matGranite
          : style === 'cave'
          ? this.matCaveRock
          : this.matRock;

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

    _addBoxPlatform(pos, width, height, depth, rotationY = 0, surface = 'wood') {
      const group = new THREE.Group();
      group.position.copy(pos);
      group.rotation.y = rotationY;

      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, depth),
        surface === 'wood' ? this.matWood : surface === 'cave' ? this.matCaveRock : this.matGranite
      );
      deck.position.y = -height / 2;
      deck.castShadow = true;
      deck.receiveShadow = true;
      group.add(deck);

      if (surface === 'wood') {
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

    // Build a decorative wooden bridge spanning cleanly from pA to pB
    _addBridgeBetween(pA, pB, width = 2.2) {
      const mid = pA.clone().add(pB).multiplyScalar(0.5);
      const dir = pB.clone().sub(pA);
      const len = Math.hypot(dir.x, dir.z);
      const rotY = Math.atan2(dir.x, dir.z);
      return this._addBoxPlatform(mid, width, 0.36, len, rotY, 'wood');
    }

    _addMovingPlatform(startPos, endPos, width, depth, speed, phase = 0) {
      const mid = startPos.clone().add(endPos).multiplyScalar(0.5);
      const dir = endPos.clone().sub(startPos);
      const length = dir.length();
      const rotY = Math.atan2(dir.x, dir.z);

      const railGeo = new THREE.CylinderGeometry(0.06, 0.06, length + 0.8, 6);
      const rail = new THREE.Mesh(railGeo, this.matIron);
      rail.position.copy(mid);
      rail.position.y -= 0.42;
      rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      this.scene.add(rail);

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

      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 6), this.matBrass);
          bolt.position.set(sx * (width / 2 - 0.18), 0.05, sz * (depth / 2 - 0.18));
          plat.mesh.add(bolt);
        }
      }

      this.movingPlatforms.push(plat);
      return plat;
    }

    // Natural stone cave / cavern tunnel enclosing a path segment with warm wall-mounted lanterns
    // Registers solid wall colliders (so Ada can't pass through walls) and camera occluders
    _addCaveTunnel(startPos, endPos, height = 7.2, halfWidth = 4.6) {
      const dir = endPos.clone().sub(startPos);
      const len = Math.hypot(dir.x, dir.z);
      const rotY = Math.atan2(dir.x, dir.z);
      const mid = startPos.clone().add(endPos).multiplyScalar(0.5);

      const group = new THREE.Group();
      group.position.copy(mid);
      group.rotation.y = rotY;

      // Sculpted rocky tunnel ribs along the length — spacious enough for smooth 3D camera movement
      const ribCount = Math.max(4, Math.round(len / 3.0));
      for (let i = 0; i <= ribCount; i++) {
        const z = -len / 2 + (i / ribCount) * len;
        const yOff = ((i / ribCount) - 0.5) * dir.y;

        // Left & right rocky cavern walls
        for (const side of [-1, 1]) {
          const wall = new THREE.Mesh(
            new THREE.DodecahedronGeometry(1.9, 0),
            this.matCaveRock
          );
          wall.scale.set(0.95, height * 0.48, 1.45);
          wall.position.set(side * (halfWidth + 0.9), yOff + height * 0.44, z);
          wall.rotation.set(i * 0.4, side * 0.5, i * 0.3);
          wall.castShadow = true;
          wall.receiveShadow = true;
          group.add(wall);
          this.cameraOccluders.push(wall);
        }

        // High vaulted cavern ceiling arch
        const roof = new THREE.Mesh(
          new THREE.DodecahedronGeometry(halfWidth * 0.9, 0),
          this.matCaveRock
        );
        roof.scale.set(1.55, 0.48, 1.05);
        roof.position.set(0, yOff + height + 0.4, z);
        roof.rotation.set(i * 0.3, i * 0.7, 0);
        roof.castShadow = true;
        roof.receiveShadow = true;
        group.add(roof);
        this.cameraOccluders.push(roof);
      }

      // Register oriented-box wall colliders for the left & right cave walls so Ada slides cleanly along them
      const minY = Math.min(startPos.y, endPos.y) - 1.5;
      const maxY = Math.max(startPos.y, endPos.y) + height;
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      for (const side of [-1, 1]) {
        const localX = side * (halfWidth + 0.55);
        const worldX = mid.x + localX * cosR;
        const worldZ = mid.z - localX * sinR;
        this.wallColliders.push({
          type: 'box',
          cx: worldX,
          cz: worldZ,
          halfW: 1.15,
          halfD: len / 2 + 1.0,
          rotY: rotY,
          minY: minY,
          maxY: maxY,
        });
      }

      // Warm wall-mounted sconce lanterns anchored directly into the cave rock wall
      for (const frac of [0.25, 0.75]) {
        const z = (frac - 0.5) * len;
        const yOff = (frac - 0.5) * dir.y;
        const wallX = halfWidth - 0.35;

        const sconceGroup = new THREE.Group();
        sconceGroup.position.set(wallX, yOff + 3.0, z);

        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 0.08), this.matIron);
        bracket.position.set(0.22, 0.16, 0);
        sconceGroup.add(bracket);

        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.12, 6), this.matIron);
        cap.position.set(-0.16, 0.08, 0);
        sconceGroup.add(cap);

        const lantern = new THREE.Mesh(
          new THREE.CylinderGeometry(0.13, 0.11, 0.28, 6),
          new THREE.MeshBasicMaterial({ color: 0xffd27d })
        );
        lantern.position.set(-0.16, -0.1, 0);
        sconceGroup.add(lantern);

        const light = new THREE.PointLight(0xffb55a, 1.3, 18, 1.4);
        light.position.set(-0.35, -0.1, 0);
        sconceGroup.add(light);

        group.add(sconceGroup);
      }

      this.scene.add(group);
    }

    // Dramatic natural stone arch framing a grapple swing or ridge
    _addRockArch(centerPos, rotY, span = 7.5, height = 7.5) {
      const group = new THREE.Group();
      group.position.copy(centerPos);
      group.rotation.y = rotY;

      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      for (const side of [-1, 1]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.5, height, 7), this.matGranite);
        pillar.position.set(side * (span / 2), height / 2 - 2.0, 0);
        pillar.rotation.z = side * 0.14;
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        group.add(pillar);
        this.cameraOccluders.push(pillar);

        // Register solid pillar collider so Ada cannot walk through the arch legs
        const lx = side * (span / 2);
        this.wallColliders.push({
          type: 'cylinder',
          cx: centerPos.x + lx * cosR,
          cz: centerPos.z - lx * sinR,
          radius: 1.25,
          minY: centerPos.y - 2.0,
          maxY: centerPos.y + height - 1.5,
        });
      }

      const topSpan = new THREE.Mesh(new THREE.DodecahedronGeometry(span * 0.42, 0), this.matGranite);
      topSpan.scale.set(1.55, 0.42, 0.58);
      topSpan.position.set(0, height - 1.5, 0);
      topSpan.castShadow = true;
      group.add(topSpan);
      this.cameraOccluders.push(topSpan);

      this.scene.add(group);
    }

    _addGrappleAnchor(anchorPos) {
      const group = new THREE.Group();
      group.position.copy(anchorPos);

      const inward = new THREE.Vector3(-anchorPos.x, 0, -anchorPos.z).normalize();
      const beamLen = 5.5;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, beamLen), this.matDarkWood);
      beam.position.copy(inward.clone().multiplyScalar(beamLen / 2));
      beam.position.y += 0.95;
      beam.lookAt(anchorPos.clone().add(new THREE.Vector3(0, 0.95, 0)));
      beam.castShadow = true;
      group.add(beam);

      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 6), this.matIron);
      rod.position.y = 0.48;
      group.add(rod);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.11, 10, 20), this.matBrass);
      ring.castShadow = true;
      group.add(ring);

      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xffe4a0, transparent: true, opacity: 0.78 })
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

    _addCairn(pos, withBird = false) {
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

      if (withBird && this.world && this.world.spawnBird) {
        this.world.spawnBird(new THREE.Vector3(pos.x, pos.y + y + 0.02, pos.z));
      }
    }

    _addCampsite(config) {
      const { id, name, elevationLabel, pos, radius, style, tentMat, note, equipment, facingAngle } = config;

      this._addRoundPlatform(pos, radius, style === 'base' ? 1.6 : 3.4, style === 'base' ? 'moss' : style, 'stone');

      const campGroup = new THREE.Group();
      campGroup.position.copy(pos);
      campGroup.rotation.y = facingAngle || 0;

      // Cozy A-Frame Tent
      const tentGroup = new THREE.Group();
      tentGroup.position.set(-1.6, 0, -1.1);
      tentGroup.rotation.y = 0.55;
      const tentGeo = new THREE.CylinderGeometry(0.05, 1.35, 1.65, 4);
      tentGeo.rotateY(Math.PI / 4);
      const tentMesh = new THREE.Mesh(tentGeo, tentMat || this.matTentWarm);
      tentMesh.position.y = 0.82;
      tentMesh.scale.set(1.0, 0.95, 1.25);
      tentMesh.castShadow = true;
      tentMesh.receiveShadow = true;
      tentGroup.add(tentMesh);

      const door = new THREE.Mesh(
        new THREE.ConeGeometry(0.42, 0.95, 3),
        new THREE.MeshStandardMaterial({ color: 0x241d1a, roughness: 0.95 })
      );
      door.position.set(0, 0.45, 0.82);
      tentGroup.add(door);
      campGroup.add(tentGroup);

      // Campfire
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

      const fireLight = new THREE.PointLight(0xff9b42, 1.35, 14, 1.6);
      fireLight.position.set(0, 0.9, 0);
      fireGroup.add(fireLight);
      this.campLights.push({ light: fireLight, flame, innerFlame, baseIntensity: 1.35, phase: id * 1.7 });

      campGroup.add(fireGroup);

      const fireWorldPos = firePosLocal
        .clone()
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), facingAngle || 0)
        .add(pos);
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

      // Arlo's Note on stump
      const noteLocal = new THREE.Vector3(1.65, 0, -0.45);
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.55, 7), this.matDarkWood);
      stump.position.set(noteLocal.x, 0.27, noteLocal.z);
      stump.castShadow = true;
      campGroup.add(stump);

      const noteMesh = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.48), this.matPaper);
      noteMesh.position.set(noteLocal.x, 0.58, noteLocal.z);
      noteMesh.rotation.y = -0.35;
      campGroup.add(noteMesh);

      const noteWorldPos = noteLocal
        .clone()
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), facingAngle || 0)
        .add(pos);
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
        promptText: 'Read note',
        radius: 2.8,
        collected: false,
      });

      // Optional Equipment Pickup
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

        const eqWorldPos = eqLocal
          .clone()
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), facingAngle || 0)
          .add(pos);
        this.interactables.push({
          type: 'equipment',
          equipId: equipment.id,
          id: `equip-${equipment.id}`,
          title: equipment.title,
          body: equipment.body,
          position: eqWorldPos,
          mesh: eqGroup,
          promptText: `Take ${equipment.title}`,
          radius: 2.9,
          collected: false,
        });
      }

      // Cairn (with a perched songbird at camps 0, 1, 2, 3!)
      const cairnWorld = new THREE.Vector3(-0.3, 0, -2.3)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), facingAngle || 0)
        .add(pos);
      this._addCairn(cairnWorld, true);

      if (id === 0) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.9, 6), this.matDarkWood);
        post.position.set(2.4, 0.95, -1.5);
        post.castShadow = true;
        const sign = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.36, 0.08), this.matWood);
        sign.position.set(2.4, 1.65, -1.5);
        sign.rotation.y = -0.45;
        campGroup.add(post, sign);
      }

      if (id === 3) {
        const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.55), this.matWood);
        benchSeat.position.set(0.2, 0.5, -2.5);
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.45), this.matDarkWood);
        legL.position.set(-0.65, 0.25, -2.5);
        const legR = legL.clone();
        legR.position.x = 1.05;
        campGroup.add(benchSeat, legL, legR);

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
            new THREE.MeshStandardMaterial({ color: colors[i % colors.length], side: THREE.DoubleSide, roughness: 0.7 })
          );
          flag.position.set(fx, 2.3 - sag, fz);
          campGroup.add(flag);
          this.pennants.push({ mesh: flag, phase: i * 0.7 });
        }
      }

      this.scene.add(campGroup);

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
      // BASE CAMP (0m) — Tucked deep inside the forested canyon hollow,
      // looking straight down the wooded gorge toward the mountain ahead!
      // ============================================================
      const basePos = new THREE.Vector3(0, 0.15, 92);
      this._addCampsite({
        id: 0,
        name: 'Base Camp · Pine Hollow',
        elevationLabel: '0m',
        pos: basePos,
        radius: 5.2,
        style: 'base',
        tentMat: this.matTentTeal,
        facingAngle: 0,
        note: {
          title: 'Trailhead Note',
          body:
            'If you found this little camp tucked in the pines, the old canyon trail is still passable.\n\n' +
            'The mountain is still a good trek ahead through this wooded gorge. Follow the mossy stones across the brook and pass through the lantern tunnel cut into the canyon wall.\n\n' +
            'I\'ll leave notes at each camp as I head toward the peak.',
          signature: '— Arlo',
        },
      });

      // ============================================================
      // SECTION 1: BASE CAMP (z=92, 0m) -> CAMPSITE 1 (z=48, 7m)
      // Moving TOWARD the mountain through the enclosed forest canyon!
      // ============================================================
      const s1Approach = [
        { p: new THREE.Vector3(0.4, 0.45, 85.8), r: 2.6, style: 'moss' },
        { p: new THREE.Vector3(-2.6, 0.85, 81.2), r: 2.5, style: 'moss' },
        { p: new THREE.Vector3(1.2, 1.35, 76.8), r: 2.4, style: 'moss' },
      ];
      for (const s of s1Approach) {
        this._addRoundPlatform(s.p, s.r, 2.2, s.style, 'stone');
      }
      this.world.spawnBird(new THREE.Vector3(-2.6, 0.87, 81.2));

      // Wooden footbridge crossing over the canyon brook
      this._addBridgeBetween(new THREE.Vector3(1.5, 1.5, 74.8), new THREE.Vector3(3.4, 2.0, 69.0), 2.1);

      // Gentle canyon switchback along the mossy rock wall before the cave
      this._addRoundPlatform(new THREE.Vector3(3.8, 2.2, 67.2), 2.5, 2.6, 'moss', 'stone');
      this._addRoundPlatform(new THREE.Vector3(7.4, 3.1, 63.4), 2.3, 2.8, 'granite', 'stone');
      this._addCairn(new THREE.Vector3(8.2, 3.1, 64.0), true);
      this._addRoundPlatform(new THREE.Vector3(3.6, 4.0, 60.2), 2.3, 2.8, 'moss', 'stone');

      // Spacious Lantern-Lit Canyon Cave cutting straight toward the mountain!
      const caveStart = new THREE.Vector3(0.4, 4.6, 58.6);
      const caveMid1 = new THREE.Vector3(0.0, 5.2, 54.0);
      const caveMid2 = new THREE.Vector3(-0.2, 5.9, 49.4);
      const caveExit = new THREE.Vector3(0.0, 6.4, 44.8);

      this._addRoundPlatform(caveStart, 2.7, 3.0, 'cave', 'stone');
      this._addRoundPlatform(caveMid1, 2.4, 3.0, 'cave', 'stone');
      this._addRoundPlatform(caveMid2, 2.4, 3.0, 'cave', 'stone');
      this._addRoundPlatform(caveExit, 2.7, 3.0, 'moss', 'stone');
      this._addCaveTunnel(caveStart, caveExit, 7.6, 4.8);

      // ============================================================
      // CAMPSITE 1 (z=38, 7m) — "Canyon Clearing"
      // Still framed by the forest canyon, with the mountain towering closer ahead!
      // ============================================================
      const camp1Pos = new THREE.Vector3(0.0, 7.0, 38.4);
      this._addCampsite({
        id: 1,
        name: 'Campsite 1 · Canyon Clearing',
        elevationLabel: '7m',
        pos: camp1Pos,
        radius: 4.8,
        style: 'moss',
        tentMat: this.matTentWarm,
        facingAngle: 0.25,
        note: {
          title: 'Through the Gorge',
          body:
            'Look straight ahead — the canyon finally starts opening toward the foot of the mountain.\n\n' +
            'The trail builders strung moving timber lifts across the deep gorge ahead. Ride the gliders across the ravine, take the cliffside lift, and pass under the stone gate.\n\n' +
            'Once we reach the base of the peak, the real climb begins.',
          signature: '— Arlo',
        },
      });

      // ============================================================
      // SECTION 2: CAMPSITE 1 (z=38, 7m) -> CAMPSITE 2 (z=26, 18m)
      // Crossing the forested ravine toward the mountain's foot!
      // ============================================================
      // Entry ledge leaving Campsite 1
      this._addRoundPlatform(new THREE.Vector3(4.8, 7.5, 34.4), 2.5, 2.8, 'granite', 'stone');

      // Moving Platform #1: Horizontal timber glider heading toward the mountain
      this._addMovingPlatform(
        new THREE.Vector3(6.8, 8.0, 31.2),
        new THREE.Vector3(11.6, 8.6, 26.8),
        3.2,
        3.0,
        0.74,
        0
      );

      // Forested boulder terrace with perched bird
      this._addRoundPlatform(new THREE.Vector3(14.8, 9.2, 24.4), 2.7, 3.0, 'moss', 'stone');
      this._addCairn(new THREE.Vector3(15.8, 9.2, 25.0), true);

      // Switchback heading west across the ravine toward the mountain gate
      this._addBridgeBetween(new THREE.Vector3(12.6, 9.5, 24.4), new THREE.Vector3(6.8, 10.2, 26.2), 2.1);
      this._addRoundPlatform(new THREE.Vector3(4.6, 10.4, 26.6), 2.4, 2.8, 'granite', 'stone');

      // Moving Platform #2: Vertical Lift up the canyon bluff (y = 10.7 -> 15.2)
      this._addMovingPlatform(
        new THREE.Vector3(0.4, 10.7, 27.6),
        new THREE.Vector3(0.4, 15.2, 27.6),
        3.2,
        3.2,
        0.84,
        0.5
      );

      // Upper canyon terrace framed by a natural Stone Arch looking right at the mountain!
      const gateArchPos = new THREE.Vector3(-4.0, 15.7, 27.2);
      this._addRoundPlatform(gateArchPos, 2.8, 3.0, 'granite', 'stone');
      this._addRockArch(gateArchPos, 0.25, 6.8, 6.8);

      // Moving Platform #3: Glider across the final ravine gap to the foot of the mountain
      this._addMovingPlatform(
        new THREE.Vector3(-8.4, 16.2, 26.4),
        new THREE.Vector3(-15.0, 17.2, 24.0),
        3.0,
        3.0,
        0.88,
        1.2
      );

      // ============================================================
      // CAMPSITE 2 (18m) — "Mountain Gate" (Arlo's Note + Brass Grapple Hook!)
      // The canyon opens completely onto the sunlit mountain face!
      // ============================================================
      const camp2Pos = new THREE.Vector3(-20.4, 18.0, 21.6);
      this._addCampsite({
        id: 2,
        name: 'Campsite 2 · Mountain Gate',
        elevationLabel: '18m',
        pos: camp2Pos,
        radius: 5.0,
        style: 'granite',
        tentMat: this.matTentCream,
        facingAngle: 0.75,
        note: {
          title: 'The Ascent Begins',
          body:
            'We made it out of the forest canyon — look up at the mountain rising straight above us now!\n\n' +
            'From here the trail finally climbs the open cliffs. The old bridges over the chasms are long gone, so I left my extra Brass Grapple Hook on the crate for you.\n\n' +
            'Look at any brass ring until it lights up, then press E (or RB on a controller) to swing across!',
          signature: '— Arlo',
        },
        equipment: {
          id: 'grapple',
          title: 'Brass Grapple Hook',
          body: 'Press E / Click (or RB / RT / B on Gamepad) when a brass grapple ring is highlighted to swing across wide chasms!',
        },
      });

      // ============================================================
      // SECTION 3: CAMPSITE 2 (18m) -> CAMPSITE 3 (44m)
      // NOW the world opens up and you climb UP the mountain face!
      // ============================================================
      // Launch ledge on the open mountainside
      this._addRoundPlatform(new THREE.Vector3(-24.8, 18.8, 16.4), 2.8, 3.0, 'granite', 'stone');

      // Grapple #1: First exhilarating swing along the sunny western cliff!
      this._addGrappleAnchor(new THREE.Vector3(-27.2, 24.6, 9.6));
      this._addRoundPlatform(new THREE.Vector3(-27.4, 21.0, 2.6), 3.4, 3.2, 'granite', 'stone');
      this._addCairn(new THREE.Vector3(-26.0, 21.0, 2.6), true);

      // Grapple #2: Swing straight through a dramatic Great Stone Arch!
      const arch3Pos = new THREE.Vector3(-26.2, 23.6, -4.4);
      this._addRockArch(arch3Pos, 0.15, 7.6, 8.2);
      this._addGrappleAnchor(new THREE.Vector3(-26.2, 27.6, -4.4));
      this._addRoundPlatform(new THREE.Vector3(-23.2, 24.2, -11.0), 3.0, 3.2, 'granite', 'stone');

      // Moving Platform #4: Ascending cliffside glider carrying you into range of Grapple #3
      this._addMovingPlatform(
        new THREE.Vector3(-19.8, 25.0, -14.8),
        new THREE.Vector3(-13.8, 26.6, -19.8),
        3.2,
        3.2,
        0.84,
        0.3
      );

      // Grapple #3: Mid-ride combo swing onto a high granite balcony
      this._addGrappleAnchor(new THREE.Vector3(-7.4, 32.8, -23.0));
      this._addRoundPlatform(new THREE.Vector3(-0.6, 29.8, -23.8), 3.2, 3.2, 'alpine', 'stone');
      this.world.spawnBird(new THREE.Vector3(0.4, 29.82, -23.2));

      // Moving Platform #5: High-altitude Vertical Elevator Lift (y = 30.2 -> 35.8)
      this._addMovingPlatform(
        new THREE.Vector3(4.2, 30.2, -23.2),
        new THREE.Vector3(4.2, 35.8, -23.2),
        3.1,
        3.1,
        0.9,
        1.0
      );

      // High alpine ridge shelf
      this._addRoundPlatform(new THREE.Vector3(9.0, 36.4, -21.8), 2.8, 3.0, 'alpine', 'stone');

      // Moving Platform #6 -> Grapple #4 -> Final alpine terrace!
      this._addMovingPlatform(
        new THREE.Vector3(13.2, 37.0, -19.4),
        new THREE.Vector3(18.6, 38.2, -14.2),
        3.1,
        3.1,
        0.86,
        1.7
      );

      // Grapple #4: Soaring swing around the eastern cliff onto the sunlit front shoulder
      this._addGrappleAnchor(new THREE.Vector3(21.6, 44.2, -7.8));
      this._addRoundPlatform(new THREE.Vector3(22.2, 41.0, -0.8), 3.0, 3.2, 'alpine', 'stone');

      // Grapple #5: Final dramatic swing onto the overlook facing back down the entire canyon!
      this._addGrappleAnchor(new THREE.Vector3(20.4, 46.8, 6.2));
      this._addRoundPlatform(new THREE.Vector3(16.4, 43.2, 12.2), 2.7, 3.0, 'alpine', 'stone');

      // ============================================================
      // CAMPSITE 3 (Elevation 44m) — "First Ascent Overlook" (Demo Finale!)
      // Look down to trace the whole wooded canyon back to Base Camp,
      // and look up to see the massive snowy mountain soaring into the clouds!
      // ============================================================
      const camp3Pos = new THREE.Vector3(12.6, 44.0, 19.6);
      this._addCampsite({
        id: 3,
        name: 'Campsite 3 · First Ascent Overlook',
        elevationLabel: '44m',
        pos: camp3Pos,
        radius: 5.5,
        style: 'alpine',
        tentMat: this.matTentWarm,
        facingAngle: 2.9,
        note: {
          title: 'The World Opens Up',
          body:
            'Catch your breath by the fire and look out over the ridge.\n\n' +
            'Down below you can see the whole wooded canyon we hiked through from Pine Hollow, and straight up above us the real summit climbs into the snow and clouds.\n\n' +
            'That\'s as far as this demo goes for now — thanks for climbing with Ada!',
          signature: '— Arlo (End of Demo)',
        },
      });
    }

    update(dt, time) {
      for (const p of this.movingPlatforms) {
        p.prevPosition.copy(p.position);
        const t = 0.5 - 0.5 * Math.cos(time * p.speed + p.phase);
        p.position.lerpVectors(p.startPos, p.endPos, t);
        p.delta.subVectors(p.position, p.prevPosition);
        p.topY = p.position.y;
        p.mesh.position.copy(p.position);
      }

      for (const c of this.campLights) {
        const flicker = Math.sin(time * 9.5 + c.phase) * 0.14 + Math.cos(time * 15.2 + c.phase) * 0.08;
        c.light.intensity = c.baseIntensity + flicker * 1.4;
        c.flame.scale.set(1 + flicker * 0.35, 1 + flicker * 0.65, 1 + flicker * 0.35);
        c.innerFlame.scale.set(1 - flicker * 0.25, 1 + flicker * 0.5, 1 - flicker * 0.25);
      }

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

      for (const item of this.interactables) {
        if (item.collected) continue;
        if (item.type === 'equipment' && item.mesh) {
          item.mesh.rotation.y = time * 1.4;
          item.mesh.position.y = 0.85 + Math.sin(time * 2.8) * 0.1;
        }
      }

      for (const a of this.grappleAnchors) {
        a.ring.rotation.y = time * 0.9;
        const pulse = 0.88 + Math.sin(time * 3.4) * 0.16;
        a.halo.scale.setScalar(pulse);
      }

      for (const pen of this.pennants) {
        pen.mesh.rotation.x = Math.sin(time * 4.2 + pen.phase) * 0.28;
      }
    }
  }

  window.QuietAscent.MountainLevel = MountainLevel;
})();

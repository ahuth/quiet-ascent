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
      this.matMossTop = new THREE.MeshStandardMaterial({ color: 0x4f7540, roughness: 0.9, flatShading: true });
      this.matRock = new THREE.MeshStandardMaterial({ color: 0x787066, roughness: 0.88, flatShading: true });
      this.matCaveRock = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.94, flatShading: true });
      this.matGranite = new THREE.MeshStandardMaterial({ color: 0x737b85, roughness: 0.85, flatShading: true });
      this.matAlpineStone = new THREE.MeshStandardMaterial({ color: 0x8d97a4, roughness: 0.82, flatShading: true });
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
        promptText: "Read Arlo's Note",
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
      // BASE CAMP (Elevation 0m) — Set out in the scenic foothills,
      // looking across the meadow toward the mountain ahead!
      // ============================================================
      const basePos = new THREE.Vector3(-22, 0.15, 44);
      this._addCampsite({
        id: 0,
        name: 'Base Camp',
        elevationLabel: '0m',
        pos: basePos,
        radius: 5.2,
        style: 'base',
        tentMat: this.matTentTeal,
        facingAngle: 0.72,
        note: {
          title: 'Trailhead Note',
          body:
            'If you found this little clearing in the foothills, the old trail is still holding together.\n\n' +
            'I packed light and started toward the mountain at dawn. Follow the mossy stepping stones out of camp, cross the ridge switchbacks, and head right through the lantern cave.\n\n' +
            'I\'ll leave notes at each camp as I go. Take your time — the birds are friendly if you walk slow.',
          signature: '— Arlo',
        },
      });

      // ============================================================
      // SECTION 1: BASE CAMP (0m) -> CAMPSITE 1 (18m) — ~2x LONGER!
      // Part A: Straight Foothill Approach -> Part B: Switchback Bluff -> Part C: Mountain Cave
      // ============================================================
      // Part A: Straight/gently curving meadow stepping stones from foothills to mountain base
      const approach = [
        { p: new THREE.Vector3(-16.5, 0.55, 39.5), r: 2.6, style: 'moss' },
        { p: new THREE.Vector3(-12.2, 1.15, 35.8), r: 2.5, style: 'moss' },
        { p: new THREE.Vector3(-7.6, 2.0, 32.5), r: 2.4, style: 'moss' },
        { p: new THREE.Vector3(-2.6, 3.0, 29.8), r: 2.4, style: 'moss' },
        { p: new THREE.Vector3(2.8, 4.1, 28.4), r: 2.3, style: 'moss' },
      ];
      for (const s of approach) {
        this._addRoundPlatform(s.p, s.r, 2.4, s.style, 'stone');
      }
      this.world.spawnBird(new THREE.Vector3(-7.6, 2.02, 32.5));

      // Wooden footbridge crossing over the alpine brook toward the first bluff!
      this._addBridgeBetween(new THREE.Vector3(4.6, 4.4, 28.1), new THREE.Vector3(10.8, 5.1, 27.0), 2.1);

      // Part B: Switchback Bluff! Goes east-southeast, then switches back up-west onto a higher terrace
      const s1SwitchOut = [
        { p: new THREE.Vector3(12.6, 5.4, 26.5), r: 2.4, style: 'moss' },
        { p: new THREE.Vector3(17.8, 6.7, 25.2), r: 2.2, style: 'granite' },
        { p: new THREE.Vector3(22.4, 8.1, 22.8), r: 2.5, style: 'moss' }, // Switchback turn landing!
      ];
      for (const s of s1SwitchOut) {
        this._addRoundPlatform(s.p, s.r, 3.0, s.style, 'stone');
      }
      this._addCairn(new THREE.Vector3(23.2, 8.1, 23.6), true);

      // Switchback turn: climbs back northwest along a higher shelf above the previous steps!
      const s1SwitchBack = [
        { p: new THREE.Vector3(19.6, 9.5, 18.2), r: 2.1, style: 'granite' },
        { p: new THREE.Vector3(22.8, 10.9, 13.8), r: 2.0, style: 'granite' },
        { p: new THREE.Vector3(24.6, 12.2, 8.8), r: 2.4, style: 'moss' }, // Cave mouth approach!
      ];
      for (const s of s1SwitchBack) {
        this._addRoundPlatform(s.p, s.r, 3.0, s.style, 'stone');
      }

      // Part C: Natural Lantern-Lit Mountain Cave! (Straight rocky passage curving gently into the hillside)
      const caveStart = new THREE.Vector3(25.2, 12.8, 5.6);
      const caveMid1 = new THREE.Vector3(25.6, 14.0, 0.2);
      const caveMid2 = new THREE.Vector3(25.2, 15.3, -5.0);
      const caveExit = new THREE.Vector3(24.0, 16.6, -10.2);

      this._addRoundPlatform(caveStart, 2.6, 2.8, 'cave', 'stone');
      this._addRoundPlatform(caveMid1, 2.3, 2.8, 'cave', 'stone');
      this._addRoundPlatform(caveMid2, 2.2, 2.8, 'cave', 'stone');
      this._addRoundPlatform(caveExit, 2.6, 2.8, 'moss', 'stone');
      this._addCaveTunnel(caveStart, caveExit, 7.4, 4.6);

      // ============================================================
      // CAMPSITE 1 (Elevation 18m) — "Pine Ledge Camp"
      // ============================================================
      const camp1Pos = new THREE.Vector3(21.2, 18.0, -15.6);
      this._addCampsite({
        id: 1,
        name: 'Campsite 1 · Pine Ledge',
        elevationLabel: '18m',
        pos: camp1Pos,
        radius: 4.8,
        style: 'moss',
        tentMat: this.matTentWarm,
        facingAngle: 2.4,
        note: {
          title: 'Out of the Cave',
          body:
            'Didn\'t that cave feel cozy with the old trail lanterns still glowing?\n\n' +
            'From here the trail climbs the windward cliffside. The old builders rigged moving timber lifts along iron guide rails — some slide sideways across gorges, others carry you straight up the rock face.\n\n' +
            'Watch the switchback halfway up. Take a breather on the granite shelves whenever you like.',
          signature: '— Arlo',
        },
      });

      // ============================================================
      // SECTION 2: CAMPSITE 1 (18m) -> CAMPSITE 2 (42m) — ~2x LONGER!
      // Gentle moving platform intro -> Straight ridge -> Vertical lift ->
      // Switchback cliffside walkway -> Double gliders -> Rock Arch Overhang -> Ascent to Camp 2
      // ============================================================
      // Safe entry terrace
      this._addRoundPlatform(new THREE.Vector3(16.6, 18.6, -19.8), 2.6, 2.8, 'granite', 'stone');

      // Moving Platform #1: Gentle horizontal glider
      this._addMovingPlatform(
        new THREE.Vector3(13.2, 19.1, -21.8),
        new THREE.Vector3(6.6, 19.6, -24.4),
        3.2,
        3.0,
        0.72,
        0
      );

      // Broad landing terrace with cairn & bird
      this._addRoundPlatform(new THREE.Vector3(2.2, 20.3, -25.6), 2.7, 3.0, 'granite', 'stone');
      this._addCairn(new THREE.Vector3(2.2, 20.3, -24.3), true);

      // Straight stepping stones leading to first Vertical Elevator Lift
      this._addRoundPlatform(new THREE.Vector3(-3.0, 21.4, -25.4), 2.2, 2.8, 'granite', 'stone');
      this._addRoundPlatform(new THREE.Vector3(-8.0, 22.5, -24.4), 2.2, 2.8, 'granite', 'stone');

      // Moving Platform #2: Vertical Elevator Lift (y = 22.8 -> 28.4)
      this._addMovingPlatform(
        new THREE.Vector3(-12.2, 22.8, -22.6),
        new THREE.Vector3(-12.2, 28.4, -22.6),
        3.2,
        3.2,
        0.82,
        0.4
      );

      // Switchback Landing at top of vertical lift — reverses direction back east along a higher cliff!
      this._addRoundPlatform(new THREE.Vector3(-12.6, 29.0, -19.2), 2.7, 2.8, 'granite', 'stone');
      this._addBridgeBetween(new THREE.Vector3(-10.4, 29.4, -19.8), new THREE.Vector3(-2.8, 30.2, -21.8), 2.1);
      this._addRoundPlatform(new THREE.Vector3(-0.6, 30.5, -22.2), 2.5, 2.8, 'granite', 'stone');

      // Moving Platform #3: High switchback glider carrying you back westward above the lower lift!
      this._addMovingPlatform(
        new THREE.Vector3(-3.4, 31.1, -24.4),
        new THREE.Vector3(-10.8, 31.8, -23.2),
        2.9,
        2.9,
        0.92,
        1.1
      );

      // Rocky perch framed by a natural Stone Arch!
      const s2ArchPos = new THREE.Vector3(-14.6, 32.5, -19.4);
      this._addRoundPlatform(s2ArchPos, 2.6, 3.0, 'granite', 'stone');
      this._addRockArch(s2ArchPos, 0.85, 6.2, 6.2);

      // Moving Platform #4: Horizontal glider sweeping around the northwest cliff
      this._addMovingPlatform(
        new THREE.Vector3(-17.8, 33.1, -16.4),
        new THREE.Vector3(-21.4, 34.0, -10.2),
        2.9,
        2.9,
        0.96,
        2.0
      );

      // Mid-upper stone spire
      this._addRoundPlatform(new THREE.Vector3(-23.0, 34.9, -6.2), 2.3, 3.0, 'granite', 'stone');
      this._addRoundPlatform(new THREE.Vector3(-23.6, 36.2, -1.2), 2.2, 3.0, 'granite', 'stone');

      // Moving Platform #5: Final diagonal ascending lift up to Campsite 2!
      this._addMovingPlatform(
        new THREE.Vector3(-23.4, 36.8, 3.0),
        new THREE.Vector3(-21.2, 41.0, 8.8),
        3.1,
        3.1,
        0.88,
        0.8
      );

      // ============================================================
      // CAMPSITE 2 (Elevation 42m) — "Timberline Camp" (Arlo's Note + Grapple Hook!)
      // ============================================================
      const camp2Pos = new THREE.Vector3(-18.2, 42.0, 14.2);
      this._addCampsite({
        id: 2,
        name: 'Campsite 2 · Timberline',
        elevationLabel: '42m',
        pos: camp2Pos,
        radius: 4.9,
        style: 'granite',
        tentMat: this.matTentCream,
        facingAngle: 0.4,
        note: {
          title: 'The Collapsed Bridges',
          body:
            'Look back down — you can see the foothill clearing where you started and the whole valley pond sparkling below!\n\n' +
            'The wooden bridges across the Skyward Chasm ahead fell apart years ago, leaving only the brass rigging rings bolted into the cliffs and arches. I left my spare Brass Grapple Hook on the crate for you.\n\n' +
            'Look at any brass ring until it lights up, then press E (or RB on a controller) to swing right across!',
          signature: '— Arlo',
        },
        equipment: {
          id: 'grapple',
          title: 'Brass Grapple Hook',
          body: 'Press E / Click (or RB / RT / B on Gamepad) when a brass grapple ring is highlighted to swing across wide chasms!',
        },
      });

      // ============================================================
      // SECTION 3: CAMPSITE 2 (42m) -> CAMPSITE 3 (72m) — ~2x LONGER!
      // Intro Grapple -> Great Stone Arch Grapple -> Chained Ridge Swings ->
      // Moving Platform + Grapple Combo -> Vertical Lift -> Double-Swing Finale!
      // ============================================================
      // Safe grapple launch terrace
      this._addRoundPlatform(new THREE.Vector3(-13.2, 42.5, 17.8), 2.8, 3.0, 'granite', 'stone');

      // Grapple #1 (gentle wide intro swing)
      this._addGrappleAnchor(new THREE.Vector3(-6.8, 48.2, 20.6));

      // Wide forgiving landing terrace
      this._addRoundPlatform(new THREE.Vector3(-0.4, 44.4, 21.8), 3.4, 3.2, 'alpine', 'stone');
      this._addCairn(new THREE.Vector3(-0.4, 44.4, 20.2), true);

      // Grapple #2: Swing straight through a dramatic Natural Stone Arch!
      const arch3Pos = new THREE.Vector3(6.2, 46.8, 20.8);
      this._addRockArch(arch3Pos, 1.35, 7.6, 8.2);
      this._addGrappleAnchor(new THREE.Vector3(6.2, 50.8, 20.8));

      // High stone pinnacle past the arch
      this._addRoundPlatform(new THREE.Vector3(12.2, 47.4, 18.2), 2.9, 3.2, 'alpine', 'stone');

      // Grapple #3: Sweep upward around the sunny eastern face
      this._addGrappleAnchor(new THREE.Vector3(16.8, 53.6, 13.4));
      this._addRoundPlatform(new THREE.Vector3(19.6, 50.4, 7.4), 3.1, 3.2, 'alpine', 'stone');

      // Switchback breathers + COMBO #1: Moving Platform #6 -> Mid-air Grapple #4!
      this._addRoundPlatform(new THREE.Vector3(20.6, 51.6, 2.2), 2.4, 3.0, 'alpine', 'stone');
      this._addMovingPlatform(
        new THREE.Vector3(20.4, 52.3, -2.0),
        new THREE.Vector3(18.2, 53.4, -8.8),
        3.2,
        3.2,
        0.85,
        0.2
      );

      // Grapple #4 hovering beyond Moving Platform #6's reach
      this._addGrappleAnchor(new THREE.Vector3(14.0, 59.6, -13.6));
      this._addRoundPlatform(new THREE.Vector3(8.6, 56.4, -17.0), 3.2, 3.2, 'alpine', 'stone');
      this.world.spawnBird(new THREE.Vector3(9.4, 56.42, -16.4));

      // Moving Platform #7: High-altitude Vertical Elevator Lift (y = 56.8 -> 62.4)
      this._addMovingPlatform(
        new THREE.Vector3(3.8, 56.8, -18.0),
        new THREE.Vector3(3.8, 62.4, -18.0),
        3.1,
        3.1,
        0.9,
        1.0
      );

      // High alpine ridge shelf
      this._addRoundPlatform(new THREE.Vector3(-0.8, 63.0, -18.6), 2.8, 3.0, 'alpine', 'stone');

      // COMBO #2: Moving Platform #8 -> Grapple #5 -> Mid-chasm Spire -> Grapple #6 to Cloudline!
      this._addMovingPlatform(
        new THREE.Vector3(-5.2, 63.6, -16.8),
        new THREE.Vector3(-11.6, 64.6, -13.0),
        3.0,
        3.0,
        0.88,
        1.8
      );

      // Grapple #5
      this._addGrappleAnchor(new THREE.Vector3(-15.8, 70.6, -7.2));
      this._addRoundPlatform(new THREE.Vector3(-18.2, 67.6, -0.6), 2.9, 3.2, 'alpine', 'stone');

      // Grapple #6: Soaring final swing onto the sunny front face above Base Camp!
      this._addGrappleAnchor(new THREE.Vector3(-16.6, 74.2, 6.2));
      this._addRoundPlatform(new THREE.Vector3(-13.2, 70.8, 12.2), 2.6, 3.0, 'alpine', 'stone');

      // ============================================================
      // CAMPSITE 3 (Elevation 72m) — "Cloudline Overlook" (Demo Finale!)
      // High above the front face — look straight down to see Base Camp & the foothills!
      // ============================================================
      const camp3Pos = new THREE.Vector3(-7.4, 72.0, 17.8);
      this._addCampsite({
        id: 3,
        name: 'Campsite 3 · Cloudline Overlook',
        elevationLabel: '72m',
        pos: camp3Pos,
        radius: 5.5,
        style: 'alpine',
        tentMat: this.matTentWarm,
        facingAngle: 2.7,
        note: {
          title: 'Above the Clouds',
          body:
            'You made it all the way across the Skyward Chasm! Sit by the fire and catch your breath.\n\n' +
            'Walk to the edge and look down — you can trace your whole journey from the foothill meadow and the lantern cave all the way up here. And if you look straight up, the snowy summit is still waiting above the clouds.\n\n' +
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

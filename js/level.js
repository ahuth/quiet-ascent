// Phase 1 Level Design:
// Base Camp (Pinehead Trailhead) -> Level 1 (Forest Grotto) -> Camp 1 (Mosslight Hollow)
// -> Level 2 (High Ravine: Crouch Arch + Long Jumps + Sunburst Cleft) -> Camp 2 (Cloudbreak Overlook / The Reveal)
(function () {
  window.QuietAscent = window.QuietAscent || {};

  class Phase1Level {
    constructor(scene, world) {
      this.scene = scene;
      this.world = world;

      this.platforms = [];
      this.wallColliders = []; // Horizontal + low-ceiling colliders (supports crouching underneath!)
      this.cameraOccluders = [];
      this.campsites = [];
      this.interactables = [];
      this.fireParticles = [];
      this.noteSparkles = [];
      this.lightPools = [];
      this.chimneySmoke = [];
      this.campLights = [];
      this.pennants = [];

      this._initMaterials();
      this._buildBaseCamp();
      this._buildLevel1Grotto();
      this._buildCamp1Mosslight();
      this._buildLevel2Ravine();
      this._buildCamp2CedarCrest();
      this._buildLevel3HighCrags();
      this._buildSunburstCleft();
      this._buildCamp3CloudbreakOverlook();
    }

    _initMaterials() {
      // Rich, bold, crisp stylized palette with strong contrast between walkable surfaces & props
      this.matGrassTop = new THREE.MeshStandardMaterial({ color: 0x42ad36, roughness: 0.84, flatShading: true });
      this.matGrassLip = new THREE.MeshStandardMaterial({ color: 0x338f2d, roughness: 0.85, flatShading: true });
      this.matGrassTuft = new THREE.MeshStandardMaterial({ color: 0x4ec43e, roughness: 0.82, side: THREE.DoubleSide });
      this.matCliffRock = new THREE.MeshStandardMaterial({ color: 0x4f5966, roughness: 0.9, flatShading: true });
      this.matDarkRock = new THREE.MeshStandardMaterial({ color: 0x3b4450, roughness: 0.92, flatShading: true });
      this.matCarvedStone = new THREE.MeshStandardMaterial({ color: 0x798491, roughness: 0.82, flatShading: true });
      this.matWarmStone = new THREE.MeshStandardMaterial({ color: 0xbda98c, roughness: 0.84, flatShading: true });
      this.matWood = new THREE.MeshStandardMaterial({ color: 0x854f2a, roughness: 0.82 });
      this.matDarkWood = new THREE.MeshStandardMaterial({ color: 0x4e2d17, roughness: 0.86 });
      this.matRoof = new THREE.MeshStandardMaterial({ color: 0xc24332, roughness: 0.82, flatShading: true });
      this.matRoofSlate = new THREE.MeshStandardMaterial({ color: 0x324d63, roughness: 0.84, flatShading: true });
      this.matIron = new THREE.MeshStandardMaterial({ color: 0x2c343d, roughness: 0.52, metalness: 0.5 });
      this.matCoralCue = new THREE.MeshStandardMaterial({
        color: 0xed4763,
        roughness: 0.68,
        emissive: 0x691424,
        emissiveIntensity: 0.25,
      });
      this.matAmberGlow = new THREE.MeshBasicMaterial({ color: 0xffd56b });
      this.matTentWarm = new THREE.MeshStandardMaterial({ color: 0xd95a2b, roughness: 0.78, side: THREE.DoubleSide });
      this.matTentTeal = new THREE.MeshStandardMaterial({ color: 0x227570, roughness: 0.78, side: THREE.DoubleSide });
      this.matCream = new THREE.MeshStandardMaterial({ color: 0xebe0c7, roughness: 0.84, side: THREE.DoubleSide });
      this.matPaper = new THREE.MeshStandardMaterial({
        color: 0xfff5de,
        emissive: 0xffd480,
        emissiveIntensity: 0.35,
        roughness: 0.72,
      });

      // Procedural soft warm golden light-pool texture projected onto the ground under key lanterns
      this.lightPoolTex = this._createLightPoolTexture();
    }

    _createLightPoolTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
      grad.addColorStop(0.0, 'rgba(255, 240, 175, 0.78)');
      grad.addColorStop(0.36, 'rgba(255, 212, 112, 0.48)');
      grad.addColorStop(0.7, 'rgba(255, 182, 74, 0.16)');
      grad.addColorStop(1.0, 'rgba(255, 165, 60, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
      const tex = new THREE.CanvasTexture(canvas);
      tex.encoding = THREE.sRGBEncoding;
      return tex;
    }

    // Projects a soft glowing warm pool onto the ground + gentle volumetric light cone from a lantern
    _addProjectedLanternLight(parentGroup, lanternX, lanternY, lanternZ, radius = 2.4) {
      // Soft glowing pool on the ground surface (y = 0.045 in parent local space)
      const poolGeo = new THREE.CircleGeometry(radius, 28);
      poolGeo.rotateX(-Math.PI / 2);
      const poolMat = new THREE.MeshBasicMaterial({
        map: this.lightPoolTex,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const poolMesh = new THREE.Mesh(poolGeo, poolMat);
      poolMesh.position.set(lanternX, 0.045, lanternZ);
      parentGroup.add(poolMesh);

      // Subtle volumetric downward shaft of warm lantern light
      const beamH = Math.max(0.5, lanternY - 0.05);
      const beamGeo = new THREE.CylinderGeometry(0.14, radius * 0.62, beamH, 16, 1, true);
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xffe291,
        transparent: true,
        opacity: 0.12,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const beamMesh = new THREE.Mesh(beamGeo, beamMat);
      beamMesh.position.set(lanternX, 0.05 + beamH / 2, lanternZ);
      parentGroup.add(beamMesh);

      this.lightPools.push({
        poolMat,
        beamMat,
        basePoolOpacity: 0.85,
        baseBeamOpacity: 0.12,
        phase: this.lightPools.length * 1.6,
      });
    }

    // =========================================================================
    // CLEAN PLATFORM BUILDERS (Uncluttered tops, crisp overhanging turf rims!)
    // =========================================================================

    _addRimGrassTufts(group, radius, count = 7) {
      // Sparse stylized pointed blades ONLY around the perimeter edge (Refs 2-4) — center stays calm & clean!
      const bladeGeo = new THREE.ConeGeometry(0.06, 0.34, 4);
      bladeGeo.translate(0, 0.16, 0);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + 0.35;
        const r = radius * 0.88;
        for (let b = 0; b < 2; b++) {
          const blade = new THREE.Mesh(bladeGeo, this.matGrassTuft);
          blade.position.set(
            Math.cos(a + b * 0.08) * r,
            0.0,
            Math.sin(a + b * 0.08) * r
          );
          blade.rotation.z = (b === 0 ? 0.18 : -0.18);
          blade.rotation.y = a;
          group.add(blade);
        }
      }
    }

    _addGrassPlatform(pos, radius, height = 5.5, options = {}) {
      const group = new THREE.Group();
      group.position.copy(pos);

      // Tapered faceted rock shaft underneath (starts cleanly at bottom of grass cap -0.36 to prevent any overlap)
      const shaftH = Math.max(0.2, height - 0.36);
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.94, radius * 0.62, shaftH, 8),
        this.matCliffRock
      );
      shaft.position.y = -shaftH / 2 - 0.36;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      group.add(shaft);

      // Clean, thick overhanging grass turf cap!
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 1.02, radius * 0.97, 0.36, 8),
        this.matGrassTop
      );
      cap.position.y = -0.18;
      cap.castShadow = true;
      cap.receiveShadow = true;
      group.add(cap);
      this.cameraOccluders.push(shaft, cap);

      // Subtle rim grass tufts ONLY along perimeter
      if (options.tufts !== false) {
        this._addRimGrassTufts(group, radius, Math.min(9, Math.max(4, Math.round(radius * 2))));
      }

      // Optional warm coral-pink blossom accent tucked on a specified edge angle to pull the eye
      if (options.blossomAngle !== undefined) {
        const bx = Math.cos(options.blossomAngle) * (radius * 0.78);
        const bz = Math.sin(options.blossomAngle) * (radius * 0.78);
        const bush = this._createBlossomAccent(options.blossomScale || 0.85);
        bush.position.set(bx, 0, bz);
        group.add(bush);
      }

      this.scene.add(group);

      const plat = {
        type: 'cylinder',
        mesh: group,
        position: pos.clone(),
        radius: radius,
        topY: pos.y,
        height: height,
        surface: 'grass',
      };
      this.platforms.push(plat);
      return plat;
    }

    _addBoxPlatform(pos, width, height, depth, rotationY = 0, style = 'wood', options = {}) {
      const group = new THREE.Group();
      group.position.copy(pos);
      group.rotation.y = rotationY;

      if (style === 'grass') {
        const rockH = Math.max(0.2, height - 0.36);
        const rock = new THREE.Mesh(
          new THREE.BoxGeometry(width * 0.94, rockH, depth * 0.94),
          this.matCliffRock
        );
        rock.position.y = -rockH / 2 - 0.36;
        rock.castShadow = true;
        rock.receiveShadow = true;
        group.add(rock);

        const cap = new THREE.Mesh(
          new THREE.BoxGeometry(width, 0.36, depth),
          this.matGrassTop
        );
        cap.position.y = -0.18;
        cap.castShadow = true;
        cap.receiveShadow = true;
        group.add(cap);
        this.cameraOccluders.push(rock, cap);
      } else if (style === 'wood') {
        // Clean planked wooden bridge / timber deck
        const deck = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), this.matWood);
        deck.position.y = -height / 2;
        deck.castShadow = true;
        deck.receiveShadow = true;
        group.add(deck);
        this.cameraOccluders.push(deck);

        // Side curbs (subtle leading lines pointing along the deck!)
        const railL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, depth + 0.06), this.matDarkWood);
        railL.position.set(-width / 2 + 0.08, 0.05, 0);
        const railR = railL.clone();
        railR.position.x = width / 2 - 0.08;
        group.add(railL, railR);

        // Subtle plank grooves
        const plankCount = Math.max(3, Math.floor(depth / 0.85));
        for (let i = 1; i < plankCount; i++) {
          const z = -depth / 2 + (i / plankCount) * depth;
          const seam = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, 0.02, 0.05), this.matDarkWood);
          seam.position.set(0, 0.005, z);
          group.add(seam);
        }
      } else if (style === 'stone') {
        // Crisp beveled carved stone step: body starts cleanly BELOW the 0.16m top trim cap (zero Z-fighting!)
        const bodyH = Math.max(0.12, height - 0.16);
        const slab = new THREE.Mesh(new THREE.BoxGeometry(width, bodyH, depth), this.matCarvedStone);
        slab.position.y = -bodyH / 2 - 0.16;
        slab.castShadow = true;
        slab.receiveShadow = true;
        group.add(slab);

        const trim = new THREE.Mesh(new THREE.BoxGeometry(width * 1.03, 0.16, depth * 1.03), this.matWarmStone);
        trim.position.y = -0.08;
        trim.castShadow = true;
        trim.receiveShadow = true;
        group.add(trim);
        this.cameraOccluders.push(slab, trim);
      } else {
        // Natural cavern / overlook stone
        const slab = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), this.matDarkRock);
        slab.position.y = -height / 2;
        slab.castShadow = true;
        slab.receiveShadow = true;
        group.add(slab);
        this.cameraOccluders.push(slab);
      }

      // Optional warm coral takeoff threshold bar at the far edge (-Z local) to telegraph Long Jumps!
      if (options.longJumpCue) {
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(width * 0.72, 0.06, 0.36),
          this.matCoralCue
        );
        bar.position.set(0, 0.02, -depth / 2 + 0.42);
        group.add(bar);

        // Tiny flanking coral blossom tufts on the takeoff corners
        for (const sx of [-1, 1]) {
          const fl = this._createBlossomAccent(0.65);
          fl.position.set(sx * (width / 2 - 0.25), 0, -depth / 2 + 0.35);
          group.add(fl);
        }
      }

      this.scene.add(group);

      const plat = {
        type: 'box',
        mesh: group,
        position: pos.clone(),
        halfW: width / 2,
        halfD: depth / 2,
        rotationY: rotationY,
        topY: pos.y,
        height: height,
        surface: style === 'wood' ? 'wood' : style === 'grass' ? 'grass' : 'stone',
      };
      this.platforms.push(plat);
      return plat;
    }

    // Ground wooden bridges, boardwalks & cliff catwalks with believable timber architecture:
    // vertical trestle pilings, X-bracing, end rock-wall braces, and/or cantilevered cliff brackets!
    _addTimberSupports(plat, opts = {}) {
      const { dropHeight = 6, cliffBracketSide = 0, cliffReach = 6.5, endStruts = false } = opts;
      const g = new THREE.Group();
      g.position.copy(plat.position);
      g.rotation.y = plat.rotationY;

      const w = plat.halfW * 2;
      const d = plat.halfD * 2;
      const deckBottom = -plat.height;

      // 1. Sturdy timber trestle piers & horizontal cross-ties running cleanly into the ground/water
      if (dropHeight > 0) {
        const zOffsets = d > 5.0 ? [-plat.halfD + 0.65, 0, plat.halfD - 0.65] : [-plat.halfD + 0.6, plat.halfD - 0.6];
        for (const zOff of zOffsets) {
          for (const sx of [-1, 1]) {
            const post = new THREE.Mesh(
              new THREE.CylinderGeometry(0.14, 0.19, dropHeight, 6),
              this.matDarkWood
            );
            post.position.set(sx * (plat.halfW - 0.28), deckBottom - dropHeight / 2, zOff);
            post.castShadow = true;
            post.receiveShadow = true;
            g.add(post);
          }

          // Cross-beams tying each pair of pilings together every ~3.8m vertically
          const tieCount = Math.max(1, Math.floor(dropHeight / 3.8));
          for (let t = 0; t < tieCount; t++) {
            const ty = deckBottom - 1.2 - t * 3.8;
            if (ty < deckBottom - dropHeight + 0.6) break;
            const tie = new THREE.Mesh(new THREE.BoxGeometry(w - 0.25, 0.16, 0.16), this.matDarkWood);
            tie.position.set(0, ty, zOff);
            tie.castShadow = true;
            g.add(tie);

            // Diagonal X-brace on top bay for classic handcrafted alpine trestle silhouette
            if (t === 0 && dropHeight >= 3.2) {
              const braceLen = Math.hypot(w - 0.5, 2.2);
              const braceAngle = Math.atan2(2.2, w - 0.5);
              for (const dir of [-1, 1]) {
                const brace = new THREE.Mesh(new THREE.BoxGeometry(braceLen, 0.11, 0.11), this.matWood);
                brace.position.set(0, deckBottom - 1.25, zOff);
                brace.rotation.z = dir * braceAngle;
                g.add(brace);
              }
            }
          }
        }

        // Longitudinal stringer beams running underneath the deck along both edges
        for (const sx of [-1, 1]) {
          const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, d - 0.2), this.matDarkWood);
          stringer.position.set(sx * (plat.halfW - 0.28), deckBottom - 0.12, 0);
          g.add(stringer);
        }
      }

      // 2. Cantilevered cliff-wall timber corbels & angled knee-braces anchored straight into an adjacent cliff!
      // cliffBracketSide: -1 = West (-X local), +1 = East (+X local)
      if (cliffBracketSide !== 0) {
        const zPositions = [-plat.halfD + 0.9, 0, plat.halfD - 0.9];
        for (const zOff of zPositions) {
          // Horizontal corbel beam extending from under the far deck rim deep into the cliff face
          const beamLen = w + cliffReach;
          const beam = new THREE.Mesh(new THREE.BoxGeometry(beamLen, 0.28, 0.26), this.matDarkWood);
          beam.position.set(cliffBracketSide * (cliffReach / 2), deckBottom - 0.14, zOff);
          beam.castShadow = true;
          g.add(beam);

          // Heavy angled diagonal knee-brace transferring the load down into the rock wall!
          const kneeSpanX = w * 0.85 + cliffReach * 0.82;
          const kneeDropY = 3.8;
          const kneeLen = Math.hypot(kneeSpanX, kneeDropY);
          const kneeAngle = Math.atan2(kneeDropY, kneeSpanX);
          const knee = new THREE.Mesh(new THREE.BoxGeometry(kneeLen, 0.22, 0.22), this.matDarkWood);
          knee.position.set(
            cliffBracketSide * (cliffReach * 0.35),
            deckBottom - kneeDropY * 0.52,
            zOff
          );
          knee.rotation.z = cliffBracketSide * kneeAngle;
          knee.castShadow = true;
          g.add(knee);

          // Chunky stone anchor corbel socket at the cliff wall
          const socket = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.3, 0.75), this.matCliffRock);
          socket.position.set(cliffBracketSide * (plat.halfW + cliffReach * 0.45), deckBottom - 0.6, zOff);
          g.add(socket);
        }
      }

      // 3. Diagonal end-abutment truss struts anchoring bridge ends cleanly into flanking rock cliffs
      if (endStruts) {
        for (const sz of [-1, 1]) {
          for (const sx of [-1, 1]) {
            const strut = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 3.6), this.matDarkWood);
            strut.position.set(sx * (plat.halfW - 0.35), deckBottom - 1.25, sz * (plat.halfD - 0.15));
            strut.rotation.x = sz * 0.68;
            strut.castShadow = true;
            g.add(strut);
          }
        }
      }

      this.scene.add(g);
    }

    // =========================================================================
    // ENVIRONMENTAL PATHFINDING PROPS (Color pops, signs, cairns, lanterns!)
    // =========================================================================

    _createBlossomAccent(scale = 1) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), this.world.matFoliageA);
      base.scale.set(1.2, 0.65, 1.1);
      base.position.y = 0.16;
      g.add(base);

      const p1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), this.world.matBlossom);
      p1.position.set(0.08, 0.38, 0.06);
      const p2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.19, 0), this.world.matBlossomSoft);
      p2.position.set(-0.18, 0.3, -0.06);
      g.add(p1, p2);
      g.scale.setScalar(scale);
      return g;
    }

    // Wooden directional arrow signpost (Ref 5!)
    _addSignpost(pos, pointYaw) {
      const g = new THREE.Group();
      g.position.copy(pos);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 1.65, 6), this.matDarkWood);
      post.position.y = 0.82;
      post.castShadow = true;
      g.add(post);

      const arrow = new THREE.Group();
      arrow.position.y = 1.38;
      arrow.rotation.y = pointYaw;

      const board = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.86), this.matWood);
      board.position.z = 0.14;
      board.castShadow = true;
      arrow.add(board);

      // Pointed arrowhead tip at +Z local
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.32, 4), this.matCoralCue);
      tip.rotation.x = Math.PI / 2;
      tip.rotation.z = Math.PI / 4;
      tip.position.z = 0.68;
      arrow.add(tip);

      g.add(arrow);
      this.scene.add(g);
      this.wallColliders.push({
        type: 'cylinder',
        cx: pos.x,
        cz: pos.z,
        radius: 0.22,
        minY: pos.y,
        maxY: pos.y + 1.75,
      });
    }

    // Stacked trail cairn with a vivid coral ribbon tied around it
    _addCairn(pos, withBird = false) {
      const group = new THREE.Group();
      group.position.copy(pos);
      const sizes = [0.29, 0.22, 0.16, 0.11];
      let y = 0.1;
      for (const s of sizes) {
        const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), this.matCarvedStone);
        stone.scale.set(1.22, 0.64, 1.12);
        stone.position.y = y;
        stone.rotation.y = s * 11;
        stone.castShadow = true;
        group.add(stone);
        y += s * 0.94;
      }

      // Coral trail ribbon tied around the cairn's waist
      const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.032, 6, 12), this.matCoralCue);
      ribbon.rotation.x = Math.PI / 2;
      ribbon.position.y = 0.34;
      group.add(ribbon);

      this.scene.add(group);
      this.wallColliders.push({
        type: 'cylinder',
        cx: pos.x,
        cz: pos.z,
        radius: 0.36,
        minY: pos.y,
        maxY: pos.y + 0.95,
      });
      if (withBird && this.world && this.world.spawnBird) {
        this.world.spawnBird(new THREE.Vector3(pos.x, pos.y + y + 0.02, pos.z));
      }
    }

    // Cozy Campfire + A-Frame Tent + Field Note builder
    _addCampsiteFurnishings(cfg) {
      const { id, name, elevationLabel, pos, tentOffset, tentRot, tentMat, fireOffset, noteOffset, note, spawnPos, triggerRadius } = cfg;

      const campGroup = new THREE.Group();
      campGroup.position.copy(pos);

      // Optional A-Frame Tent (Base Camp has real buildings instead!)
      if (tentOffset) {
        const tentGroup = new THREE.Group();
        tentGroup.position.copy(tentOffset);
        tentGroup.rotation.y = tentRot || 0;

        const tentGeo = new THREE.CylinderGeometry(0.06, 1.45, 1.75, 4);
        tentGeo.rotateY(Math.PI / 4);
        const tentMesh = new THREE.Mesh(tentGeo, tentMat || this.matTentWarm);
        tentMesh.position.y = 0.87;
        tentMesh.scale.set(1.0, 0.95, 1.25);
        tentMesh.castShadow = true;
        tentMesh.receiveShadow = true;
        tentGroup.add(tentMesh);

        const door = new THREE.Mesh(
          new THREE.ConeGeometry(0.45, 1.0, 3),
          new THREE.MeshStandardMaterial({ color: 0x241d1a, roughness: 0.95 })
        );
        door.position.set(0, 0.48, 0.92);
        tentGroup.add(door);
        campGroup.add(tentGroup);

        // Register small cylindrical collider so Ada walks around the tent
        this.wallColliders.push({
          type: 'cylinder',
          cx: pos.x + tentOffset.x,
          cz: pos.z + tentOffset.z,
          radius: 1.2,
          minY: pos.y,
          maxY: pos.y + 2.0,
        });
      }

      // Crackling Campfire
      const fireGroup = new THREE.Group();
      fireGroup.position.copy(fireOffset);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), this.matCliffRock);
        rock.position.set(Math.cos(a) * 0.54, 0.08, Math.sin(a) * 0.54);
        fireGroup.add(rock);
      }
      const log1 = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.76, 6), this.matDarkWood);
      log1.rotation.z = Math.PI / 2;
      log1.rotation.y = 0.52;
      log1.position.y = 0.1;
      const log2 = log1.clone();
      log2.rotation.y = -0.6;
      fireGroup.add(log1, log2);

      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 0.62, 6),
        new THREE.MeshBasicMaterial({ color: 0xffa63d })
      );
      flame.position.y = 0.36;
      fireGroup.add(flame);

      const innerFlame = new THREE.Mesh(
        new THREE.ConeGeometry(0.13, 0.38, 5),
        new THREE.MeshBasicMaterial({ color: 0xfff2ad })
      );
      innerFlame.position.y = 0.3;
      fireGroup.add(innerFlame);

      const fireLight = new THREE.PointLight(0xffa04a, 1.25, 14, 1.5);
      fireLight.position.set(0, 0.95, 0);
      fireGroup.add(fireLight);
      this.campLights.push({ light: fireLight, flame, innerFlame, baseIntensity: 1.25, phase: id * 1.9 });
      campGroup.add(fireGroup);

      // Solid collider for campfire ring so Ada walks cleanly around the flames
      this.wallColliders.push({
        type: 'cylinder',
        cx: pos.x + fireOffset.x,
        cz: pos.z + fireOffset.z,
        radius: 0.62,
        minY: pos.y,
        maxY: pos.y + 0.85,
      });

      // Rising campfire embers
      const fireWorld = pos.clone().add(fireOffset);
      for (let i = 0; i < 6; i++) {
        const ember = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.11, 0),
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? 0xffe4b8 : 0xffb35c,
            transparent: true,
            opacity: 0.6,
          })
        );
        this.scene.add(ember);
        this.fireParticles.push({
          mesh: ember,
          origin: fireWorld.clone(),
          offset: i / 6,
          speed: 0.24 + (i % 3) * 0.05,
        });
      }

      // Arlo's Field Letter — designed as a clear environmental focal point!
      // Tall timber camp-post with fluttering coral cloth ribbon, warm overhanging lantern pooling gold light,
      // tilted cream parchment with a bold coral wax seal, and subtle rising motes until read.
      if (note && noteOffset) {
        const noteStand = new THREE.Group();
        noteStand.position.set(noteOffset.x, 0, noteOffset.z);

        // Aim the tilted letter cleanly toward the center/entry of the campsite
        const faceAngle = Math.atan2(-noteOffset.x, -noteOffset.z);
        noteStand.rotation.y = faceAngle;

        // Flat wooden stump base
        const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.62, 8), this.matDarkWood);
        stump.position.y = 0.31;
        stump.castShadow = true;
        stump.receiveShadow = true;
        noteStand.add(stump);

        // Small angled wooden reading rest on the stump
        const rest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.66), this.matWood);
        rest.position.set(0, 0.68, -0.02);
        rest.rotation.x = 0.44;
        rest.castShadow = true;
        noteStand.add(rest);

        // Cream parchment letter tilted toward the viewer + bold coral wax seal!
        const letterGroup = new THREE.Group();
        letterGroup.position.set(0, 0.72, 0.0);
        letterGroup.rotation.x = 0.44;

        const paper = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.035, 0.58), this.matPaper);
        paper.castShadow = true;
        letterGroup.add(paper);

        // Folded envelope flap lines & bright coral-red wax seal right in the center
        const waxSeal = new THREE.Mesh(
          new THREE.CylinderGeometry(0.085, 0.09, 0.025, 10),
          this.matCoralCue
        );
        waxSeal.position.set(0, 0.024, 0.02);
        letterGroup.add(waxSeal);

        // Subtle coral ribbon band across the letter
        const ribbonBand = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.015, 0.055), this.matCoralCue);
        ribbonBand.position.set(0, 0.016, 0.02);
        letterGroup.add(ribbonBand);

        noteStand.add(letterGroup);

        // Timber lantern post rising right behind the stump so you spot it from across camp!
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 2.05, 6), this.matDarkWood);
        post.position.set(0, 1.02, -0.44);
        post.castShadow = true;
        noteStand.add(post);

        // Angled hanger arm reaching forward over the letter
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.62), this.matDarkWood);
        arm.position.set(0, 1.92, -0.18);
        arm.castShadow = true;
        noteStand.add(arm);

        // Warm brass lantern hanging directly over the parchment, casting a golden pool of light onto the ground
        const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.12, 6), this.matIron);
        lanternCap.position.set(0, 1.78, 0.06);
        const lanternGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.24, 6), this.matAmberGlow);
        lanternGlow.position.set(0, 1.62, 0.06);
        const lanternLight = new THREE.PointLight(0xffcf6e, 1.45, 8.5, 1.4);
        lanternLight.position.set(0, 1.45, 0.08);
        noteStand.add(lanternCap, lanternGlow, lanternLight);

        // Projected glowing ground pool + gentle volumetric light shaft right under the letter lantern!
        this._addProjectedLanternLight(noteStand, 0, 1.56, 0.06, 2.35);

        // Fluttering vivid coral trail-ribbon tied to the top of the post (movement + color draws the eye!)
        const streamerGeo = new THREE.PlaneGeometry(0.75, 0.22);
        streamerGeo.translate(0.375, 0, 0);
        const streamer = new THREE.Mesh(
          streamerGeo,
          new THREE.MeshStandardMaterial({
            color: 0xf24764,
            emissive: 0x5c1120,
            emissiveIntensity: 0.35,
            side: THREE.DoubleSide,
            roughness: 0.65,
          })
        );
        streamer.position.set(0, 1.88, -0.44);
        streamer.rotation.y = 0.4;
        noteStand.add(streamer);
        this.pennants.push({ mesh: streamer, phase: id * 1.3 + 0.5 });

        campGroup.add(noteStand);

        this.wallColliders.push({
          type: 'cylinder',
          cx: pos.x + noteOffset.x,
          cz: pos.z + noteOffset.z,
          radius: 0.48,
          minY: pos.y,
          maxY: pos.y + 2.1,
        });

        const interactable = {
          type: 'note',
          id: `note-${id}`,
          campTag: name.toUpperCase(),
          elevationLabel: elevationLabel || '',
          title: note.title,
          body: note.body,
          signature: note.signature,
          position: pos.clone().add(noteOffset),
          mesh: letterGroup,
          baseY: 0.72,
          read: false,
          promptText: 'Read Letter',
          radius: 3.0,
        };
        this.interactables.push(interactable);

        // Subtle sunlit golden motes drifting lazily upward over unread letters
        const noteWorld = pos.clone().add(noteOffset);
        for (let s = 0; s < 4; s++) {
          const mote = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.055, 0),
            new THREE.MeshBasicMaterial({
              color: 0xffe99e,
              transparent: true,
              opacity: 0.75,
            })
          );
          this.scene.add(mote);
          this.noteSparkles.push({
            mesh: mote,
            origin: noteWorld.clone(),
            offset: s / 4,
            interactable,
          });
        }
      }

      this.scene.add(campGroup);

      this.campsites.push({
        id,
        name,
        pos: pos.clone(),
        spawnPos: spawnPos.clone(),
        triggerRadius: triggerRadius || 5.8,
        visited: id === 0,
      });
    }

    // Fluttering colorful pennant rope between two posts
    _addPennantLine(pA, pB, postHeight = 2.9) {
      const postA = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, postHeight, 6), this.matDarkWood);
      postA.position.set(pA.x, pA.y + postHeight / 2, pA.z);
      postA.castShadow = true;
      const postB = postA.clone();
      postB.position.set(pB.x, pB.y + postHeight / 2, pB.z);
      this.scene.add(postA, postB);

      const colors = [0xef6c7e, 0xf5b95b, 0x4ca69a, 0xfff3de, 0x5c8fc4];
      const count = 7;
      for (let i = 0; i < count; i++) {
        const t = (i + 1) / (count + 1);
        const fx = THREE.MathUtils.lerp(pA.x, pB.x, t);
        const fz = THREE.MathUtils.lerp(pA.z, pB.z, t);
        const fy = THREE.MathUtils.lerp(pA.y, pB.y, t) + postHeight - 0.25 - Math.sin(t * Math.PI) * 0.55;
        const flag = new THREE.Mesh(
          new THREE.ConeGeometry(0.18, 0.42, 3),
          new THREE.MeshStandardMaterial({ color: colors[i % colors.length], side: THREE.DoubleSide, roughness: 0.72 })
        );
        flag.rotation.x = Math.PI;
        flag.position.set(fx, fy, fz);
        this.scene.add(flag);
        this.pennants.push({ mesh: flag, phase: i * 0.75 });
      }
    }

    // =========================================================================
    // 0. BASE CAMP — PINEHEAD TRAILHEAD (Buildings + Trail Map + Archway!)
    // =========================================================================
    _buildBaseCamp() {
      const basePos = new THREE.Vector3(0, 0, 58);

      // --- Building 1: Pinehead Ranger Lodge / Cabin at (-8.2, 0, 61.5) ---
      const cabin = new THREE.Group();
      cabin.position.set(-8.2, 0, 61.5);
      cabin.rotation.y = 0.48;

      // Stone foundation
      const found = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.6, 4.4), this.matCliffRock);
      found.position.y = 0.3;
      found.castShadow = true;
      found.receiveShadow = true;
      cabin.add(found);

      // Timber walls
      const walls = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.7, 4.0), this.matWood);
      walls.position.y = 1.95;
      walls.castShadow = true;
      walls.receiveShadow = true;
      cabin.add(walls);

      // Pitched warm terracotta roof
      const roofGeo = new THREE.ConeGeometry(4.15, 2.2, 4);
      roofGeo.rotateY(Math.PI / 4);
      const roof = new THREE.Mesh(roofGeo, this.matRoof);
      roof.scale.set(1.06, 1.0, 0.88);
      roof.position.y = 4.35;
      roof.castShadow = true;
      cabin.add(roof);

      // Stone chimney + animated smoke
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.78, 2.6, 0.78), this.matDarkRock);
      chimney.position.set(-1.5, 4.4, -0.7);
      chimney.castShadow = true;
      cabin.add(chimney);

      // Cozy front door + glowing warm windows
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.85, 0.14), this.matDarkWood);
      door.position.set(0, 1.5, 2.02);
      cabin.add(door);

      for (const wx of [-1.45, 1.45]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.14), this.matDarkWood);
        frame.position.set(wx, 2.05, 2.01);
        const glass = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.66, 0.16), this.matAmberGlow);
        glass.position.set(wx, 2.05, 2.02);
        cabin.add(frame, glass);
      }

      // Porch step + barrels & wooden crate (Ref 6!)
      const porch = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.35, 1.1), this.matDarkWood);
      porch.position.set(0, 0.18, 2.55);
      porch.receiveShadow = true;
      cabin.add(porch);

      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.85, 10), this.matDarkWood);
      barrel.position.set(2.1, 0.43, 2.35);
      barrel.castShadow = true;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.08, 10), this.matIron);
      band.position.set(2.1, 0.62, 2.35);
      cabin.add(barrel, band);

      this.scene.add(cabin);

      // Chimney smoke puffs rising above the cabin (visible from Camp 1 & Level 2 looking down!)
      const chimneyWorld = new THREE.Vector3(-1.5, 5.8, -0.7)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.48)
        .add(cabin.position);
      for (let i = 0; i < 6; i++) {
        const puff = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.32, 0),
          new THREE.MeshBasicMaterial({ color: 0xf7f5ef, transparent: true, opacity: 0.45 })
        );
        this.scene.add(puff);
        this.chimneySmoke.push({ mesh: puff, origin: chimneyWorld.clone(), offset: i / 6 });
      }

      this.wallColliders.push({
        type: 'box',
        cx: -8.2,
        cz: 61.5,
        halfW: 2.9,
        halfD: 2.4,
        rotY: 0.48,
        minY: -1,
        maxY: 6.5,
      });

      // --- Building 2: Climber's Gear Shed at (8.0, 0, 60.5) ---
      const shed = new THREE.Group();
      shed.position.set(8.0, 0, 60.5);
      shed.rotation.y = -0.52;

      const shedBody = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.2, 3.0), this.matWood);
      shedBody.position.y = 1.1;
      shedBody.castShadow = true;
      shedBody.receiveShadow = true;
      shed.add(shedBody);

      const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.28, 3.6), this.matRoofSlate);
      shedRoof.position.set(0, 2.45, 0);
      shedRoof.rotation.x = 0.16;
      shedRoof.castShadow = true;
      shed.add(shedRoof);

      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.72, 0.85), this.matDarkWood);
      crate.position.set(-1.6, 0.36, 1.9);
      crate.rotation.y = 0.25;
      crate.castShadow = true;
      shed.add(crate);

      const shedWindow = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 0.14), this.matAmberGlow);
      shedWindow.position.set(0.6, 1.45, 1.5);
      shed.add(shedWindow);

      this.scene.add(shed);
      this.wallColliders.push({
        type: 'box',
        cx: 8.0,
        cz: 60.5,
        halfW: 2.15,
        halfD: 1.75,
        rotY: -0.52,
        minY: -1,
        maxY: 4.0,
      });

      // --- Interactive Trail Map Kiosk at (-3.2, 0, 53.0) ---
      const mapPos = new THREE.Vector3(-3.2, 0, 53.0);
      const kiosk = new THREE.Group();
      kiosk.position.copy(mapPos);
      kiosk.rotation.y = 0.38;

      for (const sx of [-0.95, 0.95]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.4, 6), this.matDarkWood);
        post.position.set(sx, 1.2, 0);
        post.castShadow = true;
        kiosk.add(post);
      }
      const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(1.95, 1.25, 0.14), this.matDarkWood);
      boardFrame.position.set(0, 1.48, 0);
      boardFrame.castShadow = true;
      kiosk.add(boardFrame);

      const mapPanel = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.02, 0.16), this.matPaper);
      mapPanel.position.set(0, 1.48, 0.01);
      kiosk.add(mapPanel);

      // Tiny coral trail line painted onto the 3D board so it reads as a real map up close!
      const mapTrail = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.18), this.matCoralCue);
      mapTrail.position.set(-0.08, 1.46, 0.02);
      mapTrail.rotation.z = 0.35;
      kiosk.add(mapTrail);

      const kioskRoof = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.16, 0.95), this.matRoof);
      kioskRoof.position.set(0, 2.38, 0);
      kioskRoof.rotation.x = 0.15;
      kioskRoof.castShadow = true;
      kiosk.add(kioskRoof);

      // Overhanging brass lantern in front of the Trail Map + projected golden light pool on the grass!
      const mapArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.56), this.matDarkWood);
      mapArm.position.set(0, 2.26, 0.44);
      const mapLanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.12, 6), this.matIron);
      mapLanternCap.position.set(0, 2.15, 0.66);
      const mapLanternGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.26, 6), this.matAmberGlow);
      mapLanternGlow.position.set(0, 1.98, 0.66);
      const mapLanternLight = new THREE.PointLight(0xffcf6e, 1.5, 9.5, 1.4);
      mapLanternLight.position.set(0, 1.85, 0.72);
      kiosk.add(mapArm, mapLanternCap, mapLanternGlow, mapLanternLight);

      this._addProjectedLanternLight(kiosk, 0, 1.92, 0.66, 2.85);

      // Fluttering coral trail streamer on the Trail Map post so it draws the eye immediately from Base Camp spawn
      const mapRibbonGeo = new THREE.PlaneGeometry(0.72, 0.22);
      mapRibbonGeo.translate(0.36, 0, 0);
      const mapRibbon = new THREE.Mesh(
        mapRibbonGeo,
        new THREE.MeshStandardMaterial({
          color: 0xf24764,
          emissive: 0x5c1120,
          emissiveIntensity: 0.32,
          side: THREE.DoubleSide,
          roughness: 0.65,
        })
      );
      mapRibbon.position.set(0.96, 2.22, 0);
      kiosk.add(mapRibbon);
      this.pennants.push({ mesh: mapRibbon, phase: 0.3 });

      this.scene.add(kiosk);
      this.wallColliders.push({
        type: 'box',
        cx: mapPos.x,
        cz: mapPos.z,
        halfW: 1.05,
        halfD: 0.32,
        rotY: 0.38,
        minY: -1,
        maxY: 2.6,
      });
      this.interactables.push({
        type: 'map',
        id: 'trail-map',
        position: mapPos.clone(),
        mesh: mapPanel,
        promptText: 'Inspect Trail Map',
        radius: 3.1,
      });

      // --- Timber Trailhead Archway at (0, 0, 48.2) framing the Forest Grotto entrance! ---
      const archGroup = new THREE.Group();
      archGroup.position.set(0, 0, 48.2);
      for (const sx of [-2.7, 2.7]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 4.3, 7), this.matDarkWood);
        pillar.position.set(sx, 2.15, 0);
        pillar.castShadow = true;
        archGroup.add(pillar);
        this.wallColliders.push({
          type: 'cylinder',
          cx: sx,
          cz: 48.2,
          radius: 0.32,
          minY: -1,
          maxY: 4.5,
        });
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.38, 0.42), this.matDarkWood);
      beam.position.set(0, 4.2, 0);
      beam.castShadow = true;
      archGroup.add(beam);

      const headerSign = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.52, 0.14), this.matWood);
      headerSign.position.set(0, 3.85, 0.22);
      archGroup.add(headerSign);

      // Warm hanging lantern on right pillar guiding the eye right through the arch!
      const archLantern = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.32, 6), this.matAmberGlow);
      archLantern.position.set(2.3, 3.25, 0);
      archGroup.add(archLantern);
      const archLight = new THREE.PointLight(0xffcb78, 0.9, 10, 1.5);
      archLight.position.set(2.3, 3.2, 0);
      archGroup.add(archLight);

      this.scene.add(archGroup);
      this._addPennantLine(new THREE.Vector3(-2.6, 1.2, 48.2), new THREE.Vector3(2.6, 1.2, 48.2), 2.7);

      // Cozy oversized foreground flowers & rustic fencing around Base Camp's edges (Ref 6!)
      const flowerSpots = [
        [-4.8, 51.2, 0xef6c84],
        [4.9, 51.0, 0xf28c5c],
        [5.6, 58.0, 0xef6c84],
        [-5.8, 56.5, 0xf2b84b],
      ];
      for (const [fx, fz, col] of flowerSpots) {
        const fl = this.world.createFlowerCluster(col, 1.15);
        fl.position.set(fx, 0, fz);
        this.scene.add(fl);
      }

      // Cozy Base Campfire (no Arlo letter at Base Camp — Arlo's notes begin at Camp 1!)
      this._addCampsiteFurnishings({
        id: 0,
        name: 'Pinehead Base Camp',
        elevationLabel: 'Trailhead',
        pos: basePos,
        tentOffset: null,
        fireOffset: new THREE.Vector3(2.5, 0, -2.5),
        noteOffset: null,
        spawnPos: new THREE.Vector3(0, 0.08, 60.5),
        triggerRadius: 7.5,
        note: null,
      });
    }

    // =========================================================================
    // 1. LEVEL 1 — THE FOREST GROTTO (Basic Jumping, Elevation & Ledge Clamber)
    // =========================================================================
    _buildLevel1Grotto() {
      // Clean entry boardwalk from the Archway to the brook edge (grounded on timber pilings!)
      const entryBoardwalk = this._addBoxPlatform(new THREE.Vector3(0, 0.08, 44.2), 4.6, 0.55, 7.6, 0, 'wood');
      this._addTimberSupports(entryBoardwalk, { dropHeight: 3.4 });
      this._addSignpost(new THREE.Vector3(2.0, 0.08, 41.2), Math.PI); // Pointing -Z straight across the brook!

      // Three clean, crisp stepping-stone grass islands over the turquoise brook (gentle hop progression!)
      this._addGrassPlatform(new THREE.Vector3(0.0, 0.35, 37.0), 2.5, 4.2, { blossomAngle: 0.7 });
      this._addGrassPlatform(new THREE.Vector3(-3.2, 0.85, 31.6), 2.4, 4.6, { blossomAngle: -2.2 });
      this.world.spawnBird(new THREE.Vector3(-4.1, 0.88, 32.3));

      this._addGrassPlatform(new THREE.Vector3(1.4, 1.35, 26.6), 2.4, 5.0, { blossomAngle: -0.6 });

      // Crisp wooden footbridge crossing the brook on sturdy trestle piers rooted in the stream bed
      const brookBridge = this._addBoxPlatform(new THREE.Vector3(3.8, 1.65, 21.0), 2.5, 0.42, 6.8, -0.38, 'wood');
      this._addTimberSupports(brookBridge, { dropHeight: 4.8, endStruts: true });

      // Mossy Terrace A — clear directional turn pointing West-Up onto the Carved Stone Steps!
      this._addGrassPlatform(new THREE.Vector3(6.2, 2.0, 15.4), 3.3, 6.2, { blossomAngle: 0.5, blossomScale: 1.0 });
      this._addCairn(new THREE.Vector3(7.4, 2.0, 13.8), true);
      this._addSignpost(new THREE.Vector3(5.1, 2.0, 13.4), -Math.PI * 0.58); // Pointing West-North cleanly clear of Slab 1!

      // Three crisp Carved Stone Stair Monoliths rooted deep into the grotto floor!
      this._addBoxPlatform(new THREE.Vector3(2.0, 3.1, 13.8), 3.2, 5.8, 2.8, 0.14, 'stone');
      this._addBoxPlatform(new THREE.Vector3(-2.4, 4.4, 13.0), 3.2, 7.2, 2.8, 0.1, 'stone');
      this._addBoxPlatform(new THREE.Vector3(-7.2, 5.8, 12.6), 3.2, 8.6, 3.0, 0.08, 'stone');

      // Coral blossom landmark tucked on the edge of Slab 3 drawing the eye to the Waterfall Alcove
      const slabBlossom = this._createBlossomAccent(0.9);
      slabBlossom.position.set(-8.4, 5.8, 11.4);
      this.scene.add(slabBlossom);

      // Waterfall Alcove Ledge — sparkling mist & wide view back over Base Camp!
      this._addGrassPlatform(new THREE.Vector3(-11.2, 7.2, 8.0), 3.2, 9.6, { blossomAngle: 2.3, blossomScale: 1.05 });
      this._addSignpost(new THREE.Vector3(-12.6, 7.2, 6.0), Math.PI); // Pointing North toward the Rock Arch!

      // Grotto Rock Arch Ledge (with sculpted mossy stone arch & warm lantern!)
      const archLedgePos = new THREE.Vector3(-10.6, 8.6, 1.4);
      this._addGrassPlatform(archLedgePos, 2.6, 11.2);
      this._addMossyRockArch(archLedgePos, 0.18, 5.4, 5.4);

      // Final clean stone pillar stepping right up into Campsite 1
      this._addGrassPlatform(new THREE.Vector3(-6.8, 9.6, -2.5), 2.3, 12.4, { blossomAngle: -0.9 });
    }

    _addMossyRockArch(centerPos, rotY, span = 5.4, height = 5.4) {
      const g = new THREE.Group();
      g.position.copy(centerPos);
      g.rotation.y = rotY;

      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);

      for (const side of [-1, 1]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.96, height, 7), this.matCliffRock);
        pillar.position.set(side * (span / 2), height / 2 - 0.6, 0);
        pillar.rotation.z = side * 0.12;
        pillar.castShadow = true;
        g.add(pillar);

        const lx = side * (span / 2);
        this.wallColliders.push({
          type: 'cylinder',
          cx: centerPos.x + lx * cosR,
          cz: centerPos.z - lx * sinR,
          radius: 0.85,
          minY: centerPos.y - 1.0,
          maxY: centerPos.y + height,
        });
      }

      const capStone = new THREE.Mesh(new THREE.DodecahedronGeometry(span * 0.36, 0), this.matCliffRock);
      capStone.scale.set(1.65, 0.45, 0.65);
      capStone.position.set(0, height - 0.3, 0);
      capStone.castShadow = true;
      g.add(capStone);

      // Lush moss crown + hanging warm lantern under the arch!
      const mossCap = new THREE.Mesh(new THREE.DodecahedronGeometry(span * 0.34, 0), this.matGrassTop);
      mossCap.scale.set(1.6, 0.24, 0.6);
      mossCap.position.set(0, height + 0.15, 0);
      g.add(mossCap);

      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.3, 6), this.matAmberGlow);
      lantern.position.set(0, height - 1.25, 0);
      g.add(lantern);

      this.scene.add(g);
    }

    // =========================================================================
    // CAMPSITE 1 — MOSSLIGHT HOLLOW (Mid-Grotto Rest overlooking Level 1!)
    // =========================================================================
    _buildCamp1Mosslight() {
      const camp1Pos = new THREE.Vector3(-1.5, 10.5, -5.5);
      this._addGrassPlatform(camp1Pos, 5.4, 14.5, { tufts: true });

      // Coral blossom landmark tree on the Eastern rim of Camp 1
      const blossomTree = this.world.createBroadleafTree(0.85, true);
      blossomTree.position.set(2.4, 10.5, -4.4);
      this.scene.add(blossomTree);
      this.wallColliders.push({
        type: 'cylinder',
        cx: 2.4,
        cz: -4.4,
        radius: 0.55,
        minY: 10.5,
        maxY: 14.5,
      });

      this._addCairn(new THREE.Vector3(-5.0, 10.5, -6.5), true);
      this._addSignpost(new THREE.Vector3(-3.8, 10.5, -9.6), Math.PI + 0.16); // Pointing North into Level 2!

      this._addCampsiteFurnishings({
        id: 1,
        name: 'Camp 1: Mosslight Hollow',
        elevationLabel: 'Mid-Grotto',
        pos: camp1Pos,
        tentOffset: new THREE.Vector3(1.6, 0, -2.2),
        tentRot: -0.65,
        tentMat: this.matTentWarm,
        fireOffset: new THREE.Vector3(-0.6, 0, -0.4),
        noteOffset: new THREE.Vector3(-2.3, 0, -1.6),
        spawnPos: new THREE.Vector3(-2.2, 10.58, -3.4),
        triggerRadius: 6.0,
        note: {
          title: 'A Note Under the Lantern',
          body:
            'Made it up to Mosslight Hollow before dusk. If you look back over the ledge, you can still make out the chimney smoke rising from Pinehead Lodge down in the trees.\n\n' +
            'The ravine trail past here gets steeper. A fallen cedar blocks the path just beyond the wooden bridge. I had to hit a low slide to slip under it, then leap straight out of the slide to clear the wider gaps.\n\n' +
            'Leaving this under the lantern in case anyone else comes up this way.',
          signature: '- Arlo',
        },
      });
    }

    // =========================================================================
    // 2. LEVEL 2 — THE HIGH RAVINE (Easy Reset -> Crouch -> Long Jumps -> Cleft)
    // =========================================================================
    _buildLevel2Ravine() {
      // 1. Gentle Reset Entry Bridge leaving Camp 1 (anchored with end cliff trusses + ravine trestle piers!)
      const l2EntryBridge = this._addBoxPlatform(new THREE.Vector3(-3.0, 10.65, -12.6), 2.8, 0.44, 5.6, 0.14, 'wood');
      this._addTimberSupports(l2EntryBridge, { dropHeight: 15.6, endStruts: true });

      // 2. The Fallen Cedar Terrace (Teaches CROUCH cleanly, then launches into Long Jump #1!)
      const cedarPlatPos = new THREE.Vector3(-4.2, 10.9, -19.8);
      this._addBoxPlatform(cedarPlatPos, 4.6, 15.0, 8.2, 0, 'grass', { longJumpCue: true });

      // Massive mossy Fallen Cedar Trunk spanning across z = -19.6 with 1.02m vertical clearance!
      // Standing Ada (1.32m) stops cleanly; crouched Ada (0.68m) slides right under!
      const trunkY = 10.9 + 1.02 + 0.55; // bottom of cylinder at 10.9 + 1.02 = 11.92!
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 6.2, 9), this.world.matBark);
      trunk.rotation.z = Math.PI / 2;
      trunk.position.set(-4.2, trunkY, -19.6);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      this.scene.add(trunk);

      // Moss cap & bright coral mushrooms on top of the fallen cedar trunk (Ref 5 charm!)
      const trunkMoss = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.18, 0.65), this.matGrassTop);
      trunkMoss.position.set(-4.2, trunkY + 0.54, -19.6);
      this.scene.add(trunkMoss);

      for (const sx of [-1, 1]) {
        const abutment = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), this.matCliffRock);
        abutment.position.set(-4.2 + sx * 2.55, 10.9 + 0.85, -19.6);
        abutment.castShadow = true;
        this.scene.add(abutment);
        // Side abutment solid wall colliders (so you must duck under the center, not walk around!)
        this.wallColliders.push({
          type: 'cylinder',
          cx: -4.2 + sx * 2.55,
          cz: -19.6,
          radius: 0.9,
          minY: 10.5,
          maxY: 14.0,
        });
      }

      // Low-clearance overhead collider for the Fallen Cedar Trunk (minY = 11.92)
      this.wallColliders.push({
        type: 'box',
        cx: -4.2,
        cz: -19.6,
        halfW: 2.8,
        halfD: 0.58,
        rotY: 0,
        minY: 10.9 + 1.02, // 1.02m clearance: crouched Ada (0.68m) passes cleanly, standing Ada (1.32m) blocked!
        maxY: 10.9 + 2.5,
      });

      // 3. Long Jump #1 Landing Terrace (edge-to-edge gap = 4.7m, dy = +0.2m — forgiving intro!)
      this._addGrassPlatform(new THREE.Vector3(-4.4, 11.1, -31.8), 3.2, 16.0, { blossomAngle: 2.7 });
      this._addSignpost(new THREE.Vector3(-6.4, 11.1, -33.2), -Math.PI * 0.62); // Pointing West-South up the switchback!

      // 4. Ravine Switchback Climb (verticality — lets you look down at Camp 1 & Base Camp!)
      this._addGrassPlatform(new THREE.Vector3(-10.4, 12.6, -34.2), 2.4, 17.5);
      this._addGrassPlatform(new THREE.Vector3(-13.2, 14.2, -29.0), 2.2, 19.0, { blossomAngle: 0.4 });
      // Handcrafted alpine cliffside catwalk anchored into the West Grotto Cliff + tall braced timber stilts!
      const cliffWalk = this._addBoxPlatform(new THREE.Vector3(-11.8, 15.8, -22.2), 2.6, 0.44, 6.2, -0.22, 'wood');
      this._addTimberSupports(cliffWalk, { dropHeight: 20.5, cliffBracketSide: -1, cliffReach: 7.5, endStruts: true });

      // Blossom Turn Ledge — vivid pink blossom tree framing the dramatic turn back North!
      const turnLedgePos = new THREE.Vector3(-9.2, 17.3, -16.8);
      this._addGrassPlatform(turnLedgePos, 2.6, 22.0, { blossomAngle: 1.4, blossomScale: 1.0 });
      this._addCairn(new THREE.Vector3(-10.6, 17.3, -15.6), true);

      // 5. Signature Long Jump #2 Takeoff Runway (Sunlit Chasm Leap!)
      this._addBoxPlatform(new THREE.Vector3(-6.8, 18.6, -22.2), 3.4, 24.5, 5.8, -0.28, 'grass', { longJumpCue: true });
      this._addPennantLine(new THREE.Vector3(-8.4, 18.6, -24.4), new THREE.Vector3(-4.8, 18.6, -25.4), 2.6);

      // Far Cliff Landing Terrace across the 6.0m chasm (slight -0.4m drop makes Long Jump feel HUGE!)
      this._addGrassPlatform(new THREE.Vector3(-1.8, 18.2, -33.6), 3.5, 22.5, { blossomAngle: -0.7, blossomScale: 1.0 });
      this._addSignpost(new THREE.Vector3(-0.2, 18.2, -35.8), Math.PI * 0.72); // Pointing East-North toward Camp 2!

      // Clean stepping spire climbing up into Camp 2 · Cedar Crest
      this._addGrassPlatform(new THREE.Vector3(1.8, 19.7, -36.6), 2.3, 24.5);
    }

    // =========================================================================
    // CAMPSITE 2 — CEDAR CREST (Rest before the hardest tutorial climb: High Crags!)
    // =========================================================================
    _buildCamp2CedarCrest() {
      const camp2Pos = new THREE.Vector3(6.2, 21.0, -39.0);
      this._addGrassPlatform(camp2Pos, 4.9, 26.0, { tufts: true });

      const blossomTree = this.world.createBroadleafTree(0.82, true);
      blossomTree.position.set(9.4, 21.0, -40.8);
      this.scene.add(blossomTree);
      this.wallColliders.push({
        type: 'cylinder',
        cx: 9.4,
        cz: -40.8,
        radius: 0.5,
        minY: 21.0,
        maxY: 25.0,
      });

      this._addCairn(new THREE.Vector3(3.2, 21.0, -41.4), true);
      this._addSignpost(new THREE.Vector3(8.5, 21.0, -35.6), 0.16); // Pointing South along the High Crags!

      this._addCampsiteFurnishings({
        id: 2,
        name: 'Camp 2: Cedar Crest',
        elevationLabel: 'Upper Ravine',
        pos: camp2Pos,
        tentOffset: new THREE.Vector3(1.8, 0, -2.1),
        tentRot: -0.42,
        tentMat: this.matCream,
        fireOffset: new THREE.Vector3(-0.5, 0, -0.4),
        noteOffset: new THREE.Vector3(-2.1, 0, -1.6),
        spawnPos: new THREE.Vector3(5.6, 21.08, -36.8),
        triggerRadius: 5.8,
        note: {
          title: 'Cedar Crest',
          body:
            'Stopped here to catch my breath before tackling the High Crags. The spires loop back out over the grotto on narrower ledges and high timber walks.\n\n' +
            'Just past the bridge there is a low mossy stone arch. Ducking into a slide carries enough speed to make the leap on the far side.\n\n' +
            'Beyond the cliff skywalk, there is a narrow lantern tunnel cut straight through the east ridge. Heading there next.',
          signature: '- Arlo',
        },
      });
    }

    // =========================================================================
    // 3. LEVEL 3 — THE HIGH CRAGS (Hardest Phase 1 Tutorial: Combines All Moves!)
    // =========================================================================
    _buildLevel3HighCrags() {
      // 1. Reset Entry Bridge heading South off Camp 2
      const l3Bridge = this._addBoxPlatform(new THREE.Vector3(7.4, 21.2, -31.8), 2.4, 0.44, 5.2, -0.16, 'wood');
      this._addTimberSupports(l3Bridge, { dropHeight: 25.8, endStruts: true });

      // 2. Crag Overhang Terrace: Crouch under low stone arch -> immediate coral-marked Long Jump #3 South!
      const overhangPos = new THREE.Vector3(8.4, 21.6, -24.0);
      this._addBoxPlatform(overhangPos, 4.2, 26.5, 7.8, Math.PI, 'grass', { longJumpCue: true });

      // Low Carved Stone Overhang Arch at z = -24.0 (1.02m clearance: must crouch underneath!)
      const lintelY = 21.6 + 1.02 + 0.55;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.1, 1.35), this.matCliffRock);
      lintel.position.set(8.4, lintelY, -24.0);
      lintel.castShadow = true;
      lintel.receiveShadow = true;
      this.scene.add(lintel);
      this.cameraOccluders.push(lintel);

      const lintelMoss = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.24, 1.25), this.matGrassTop);
      lintelMoss.position.set(8.4, lintelY + 0.62, -24.0);
      this.scene.add(lintelMoss);

      for (const sx of [-1, 1]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.3, 1.5), this.matDarkRock);
        pier.position.set(8.4 + sx * 2.45, 21.6 + 1.15, -24.0);
        pier.castShadow = true;
        this.scene.add(pier);
        this.wallColliders.push({
          type: 'box',
          cx: 8.4 + sx * 2.45,
          cz: -24.0,
          halfW: 0.55,
          halfD: 0.85,
          rotY: 0,
          minY: 21.0,
          maxY: 24.8,
        });
      }
      // Low-clearance overhead collider (standing Ada 1.32m blocked; crouched Ada 0.68m slides cleanly under!)
      this.wallColliders.push({
        type: 'box',
        cx: 8.4,
        cz: -24.0,
        halfW: 2.6,
        halfD: 0.72,
        rotY: 0,
        minY: 21.6 + 1.02,
        maxY: 21.6 + 2.6,
      });

      // 3. Long Jump #3 Landing Spire (gap = 5.4m, tighter r = 2.5 target!)
      this._addGrassPlatform(new THREE.Vector3(8.2, 21.4, -12.2), 2.5, 26.0, { blossomAngle: 0.65 });
      this._addSignpost(new THREE.Vector3(7.0, 21.4, -10.8), 0.48); // Pointing South-East cleanly toward Spire A!

      // 4. Precision Stepping Spires (cleanly West of the East Ridge with plenty of breathing room!)
      this._addGrassPlatform(new THREE.Vector3(10.8, 23.2, -7.2), 2.0, 27.5, { blossomAngle: 0.9 });
      this._addGrassPlatform(new THREE.Vector3(9.4, 25.0, -1.6), 1.9, 29.0, { blossomAngle: 2.1 });

      // Turnaround Spire C — breathtaking view back down to Pinehead Base Camp & Mosslight Hollow!
      this._addGrassPlatform(new THREE.Vector3(6.2, 26.6, 1.8), 2.0, 30.5, { blossomAngle: -2.4 });
      this._addSignpost(new THREE.Vector3(7.1, 26.6, 2.7), Math.PI + 0.25); // Pointing North along the high catwalk!

      // 5. High Narrow Timber Balance Catwalk heading North (1.9m wide, grounded on tall braced trestle piers!)
      const highCatwalk = this._addBoxPlatform(new THREE.Vector3(4.4, 28.1, -6.2), 1.9, 0.44, 6.4, 0.2, 'wood');
      this._addTimberSupports(highCatwalk, { dropHeight: 32.5, endStruts: true });

      // 6. Signature Phase 1 Finale: Long Jump #4 Runway -> High Spire across 6.1m chasm!
      this._addBoxPlatform(new THREE.Vector3(3.2, 29.5, -14.0), 2.8, 34.0, 5.4, 0.04, 'grass', { longJumpCue: true });
      this._addPennantLine(new THREE.Vector3(1.8, 29.5, -16.4), new THREE.Vector3(4.6, 29.5, -16.6), 2.6);

      // Far High Spire Landing across the chasm (gap = 6.10m, dy = -0.3m, r = 2.6)
      this._addGrassPlatform(new THREE.Vector3(2.8, 29.2, -25.4), 2.6, 34.0, { blossomAngle: -0.9, blossomScale: 1.0 });

      // 7. Final Precision Spires + High Timber Ravine Bridge climbing to the North Cliff Skywalk
      this._addGrassPlatform(new THREE.Vector3(3.4, 30.8, -31.8), 1.9, 35.5);
      // Braced high timber bridge spanning cleanly from Spire E to Spire F above Level 2 (no blocking column!)
      const highBridge = this._addBoxPlatform(new THREE.Vector3(1.5, 31.5, -37.0), 2.0, 0.44, 6.2, 0.35, 'wood');
      this._addTimberSupports(highBridge, { dropHeight: 0, endStruts: true });
      this._addGrassPlatform(new THREE.Vector3(-0.4, 32.1, -42.2), 2.1, 36.8, { blossomAngle: 1.4 });

      // 8. Cantilevered North Cliff Skywalk soaring high above Camp 2 straight into the Sunburst Cleft!
      // Anchored solidly into the North Grotto Cliff wall right behind it (cliffBracketSide: -1 after rotY=-PI/2 points North -Z!)
      const skywalk = this._addBoxPlatform(new THREE.Vector3(6.6, 33.2, -44.0), 2.4, 0.44, 10.6, -Math.PI / 2, 'wood');
      this._addTimberSupports(skywalk, { dropHeight: 0, cliffBracketSide: -1, cliffReach: 8.5, endStruts: true });
    }

    // =========================================================================
    // 4. THE SUNBURST CLEFT (Handcrafted Timber-Braced Mountain Tunnel -> THE REVEAL!)
    // =========================================================================
    _buildSunburstCleft() {
      const y = 33.5;
      // Natural cavern bedrock starts slightly below y so earthSkin & flagstones sit cleanly on top with zero overlap
      const cleftFloor = this._addBoxPlatform(new THREE.Vector3(24.0, y, -44.0), 22.0, 38.0, 4.8, 0, 'cavern');
      cleftFloor.mesh.position.y = y - 0.06;

      const cleftGroup = new THREE.Group();

      const matEarthFloor = new THREE.MeshStandardMaterial({ color: 0x45433d, roughness: 0.96, flatShading: true });
      const matFlagstoneA = new THREE.MeshStandardMaterial({ color: 0x696760, roughness: 0.9, flatShading: true });
      const matFlagstoneB = new THREE.MeshStandardMaterial({ color: 0x7a756b, roughness: 0.88, flatShading: true });
      const matMossEdge = new THREE.MeshStandardMaterial({ color: 0x2d6e33, roughness: 0.92, flatShading: true });

      // Lower bedrock apron sits 0.08m BELOW floor top so zero Z-fighting ever occurs!
      const baseBedrock = new THREE.Mesh(new THREE.BoxGeometry(22.4, 37.8, 9.2), this.matDarkRock);
      baseBedrock.position.set(24.0, y - 18.98, -44.0);
      baseBedrock.receiveShadow = true;
      cleftGroup.add(baseBedrock);

      // Subtle natural dirt/gravel top skin slightly above bedrock (y + 0.015)
      const earthSkin = new THREE.Mesh(new THREE.BoxGeometry(21.9, 0.03, 5.2), matEarthFloor);
      earthSkin.position.set(24.0, y + 0.005, -44.0);
      earthSkin.receiveShadow = true;
      cleftGroup.add(earthSkin);

      // Hand-laid weathered stepping flagstones cleanly above earthSkin (y + 0.035)
      for (let i = 0; i < 15; i++) {
        const fx = 13.8 + i * 1.44;
        const fz = -44.0 + Math.sin(i * 1.7) * 0.45;
        const fw = 0.95 + (i % 3) * 0.14;
        const fd = 1.55 + ((i + 1) % 3) * 0.25;
        const slab = new THREE.Mesh(
          new THREE.CylinderGeometry(fw * 0.62, fw * 0.66, 0.05, 6),
          i % 2 === 0 ? matFlagstoneA : matFlagstoneB
        );
        slab.scale.set(1.0, 1.0, fd / fw);
        slab.position.set(fx, y + 0.025, fz);
        slab.rotation.y = (i % 4) * 0.25 - 0.35;
        slab.receiveShadow = true;
        cleftGroup.add(slab);
      }

      // Continuous SOLID faceted rock walls rooted below the floor up into the vaulted ceiling
      for (const side of [-1, 1]) {
        const solidBackWall = new THREE.Mesh(new THREE.BoxGeometry(19.6, 10.5, 2.2), this.matDarkRock);
        solidBackWall.position.set(24.0, y + 3.0, -44.0 + side * 3.75);
        solidBackWall.castShadow = true;
        solidBackWall.receiveShadow = true;
        cleftGroup.add(solidBackWall);
        this.cameraOccluders.push(solidBackWall);

        for (let i = 0; i <= 8; i++) {
          const rx = 14.8 + (i / 8) * 18.2;
          const cragH = 8.4 + (i % 3) * 0.7;
          const crag = new THREE.Mesh(
            new THREE.CylinderGeometry(1.15, 1.65, cragH, 6),
            i % 2 === 0 ? this.matCliffRock : this.matDarkRock
          );
          crag.scale.set(1.25, 1.0, 0.78);
          crag.position.set(rx, y - 0.6 + cragH * 0.46, -44.0 + side * 3.08);
          crag.rotation.y = i * 0.6 + side * 0.3;
          crag.castShadow = true;
          crag.receiveShadow = true;
          cleftGroup.add(crag);
          this.cameraOccluders.push(crag);

          if (i % 2 === 0) {
            const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), matMossEdge);
            pebble.scale.set(1.3, 0.55, 0.9);
            pebble.position.set(rx + 0.4, y + 0.12, -44.0 + side * 2.28);
            cleftGroup.add(pebble);
          }
        }
      }

      // Continuous solid rock ceiling slab + sculpted vaulted rock ribs overhead
      const solidCeiling = new THREE.Mesh(new THREE.BoxGeometry(19.2, 2.4, 8.6), this.matDarkRock);
      solidCeiling.position.set(24.0, y + 7.1, -44.0);
      solidCeiling.castShadow = true;
      solidCeiling.receiveShadow = true;
      cleftGroup.add(solidCeiling);
      this.cameraOccluders.push(solidCeiling);

      for (let i = 0; i <= 6; i++) {
        const rx = 15.2 + (i / 6) * 17.4;
        const archRib = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6, 0), this.matCliffRock);
        archRib.scale.set(1.1, 0.48, 1.45);
        archRib.position.set(rx, y + 6.15, -44.0);
        archRib.rotation.y = i * 0.5;
        cleftGroup.add(archRib);
        this.cameraOccluders.push(archRib);
      }

      // 4 Handcrafted Dark-Timber Tunnel Shoring Frames with hanging warm lanterns
      const frameXs = [15.4, 20.8, 26.2, 31.6];
      for (let f = 0; f < frameXs.length; f++) {
        const fx = frameXs[f];
        const frame = new THREE.Group();
        frame.position.set(fx, y, -44.0);

        for (const side of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 5.6, 0.32), this.matDarkWood);
          post.position.set(0, 2.8, side * 2.28);
          post.castShadow = true;
          frame.add(post);

          const brace = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.35, 0.22), this.matDarkWood);
          brace.position.set(0, 4.95, side * 1.72);
          brace.rotation.x = side * 0.78;
          frame.add(brace);
        }

        const header = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 5.1), this.matDarkWood);
        header.position.set(0, 5.55, 0);
        header.castShadow = true;
        frame.add(header);

        if (f === 1 || f === 2) {
          const side = f === 1 ? -1 : 1;
          const hook = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.42), this.matIron);
          hook.position.set(0, 3.65, side * 2.02);
          const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.28, 6), this.matAmberGlow);
          lantern.position.set(0, 3.44, side * 1.84);
          const light = new THREE.PointLight(0xffb554, 1.35, 14, 1.5);
          light.position.set(0, 3.4, side * 1.45);
          frame.add(hook, lantern, light);
        }

        cleftGroup.add(frame);
      }

      // Draping bright emerald vines framing the sunlit Eastern exit mouth
      for (const vz of [-46.1, -45.2, -42.8, -41.9]) {
        const vLen = 1.6 + Math.abs(vz + 44.0) * 0.45;
        const vine = new THREE.Mesh(new THREE.BoxGeometry(0.28, vLen, 0.35), this.world.matVine);
        vine.position.set(33.5, y + 6.1 - vLen / 2, vz);
        cleftGroup.add(vine);
      }

      this.scene.add(cleftGroup);

      // Solid North & South cleft wall colliders
      for (const side of [-1, 1]) {
        this.wallColliders.push({
          type: 'box',
          cx: 23.8,
          cz: -44.0 + side * 2.95,
          halfW: 9.6,
          halfD: 0.78,
          rotY: 0,
          minY: y - 1.5,
          maxY: y + 8.0,
        });
      }
      return cleftFloor;
    }

    // =========================================================================
    // 5. CAMPSITE 3 — CLOUDBREAK OVERLOOK (AUTOMATIC CINEMATIC MOUNTAIN REVEAL!)
    // =========================================================================
    _buildCamp3CloudbreakOverlook() {
      const y = 33.7;
      const overlookCenter = new THREE.Vector3(43.8, y, -44.0);

      // Main cantilevered grass-and-stone headland (zero coplanar faces with support pillar below!)
      this._addBoxPlatform(overlookCenter, 18.0, 4.2, 14.4, 0, 'grass');

      // Raised carved-stone front outlook balcony (y + 0.12 -> crisp 12cm architectural curb, ZERO Z-fighting!)
      this._addBoxPlatform(new THREE.Vector3(53.4, y + 0.12, -44.0), 4.0, 44.0, 7.6, 0, 'stone');

      // Rustic Wooden Lookout Railing & Bench right at the front cliff rim!
      const railGroup = new THREE.Group();
      railGroup.position.set(55.0, y + 0.12, -44.0);
      for (const rz of [-2.8, -1.0, 1.0, 2.8]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 1.15, 6), this.matDarkWood);
        post.position.set(0, 0.57, rz);
        post.castShadow = true;
        railGroup.add(post);
      }
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 6.0), this.matWood);
      topRail.position.set(0, 1.08, 0);
      topRail.castShadow = true;
      const midRail = topRail.clone();
      midRail.position.y = 0.62;
      railGroup.add(topRail, midRail);

      // Cozy vista wooden bench just behind the rail
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 2.1), this.matWood);
      seat.position.set(-1.35, 0.48, 0);
      seat.castShadow = true;
      const legA = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.14), this.matDarkWood);
      legA.position.set(-1.35, 0.24, -0.82);
      const legB = legA.clone();
      legB.position.z = 0.82;
      railGroup.add(seat, legA, legB);
      this.scene.add(railGroup);

      this.wallColliders.push({
        type: 'box',
        cx: 55.0,
        cz: -44.0,
        halfW: 0.16,
        halfD: 3.05,
        rotY: 0,
        minY: y,
        maxY: y + 1.4,
      });
      this.wallColliders.push({
        type: 'box',
        cx: 53.65,
        cz: -44.0,
        halfW: 0.34,
        halfD: 1.1,
        rotY: 0,
        minY: y,
        maxY: y + 0.72,
      });

      // Teaser Phase 2 Trailhead Broken Arch at the South-East shoulder pointing toward the stepping islands
      const p2PostA = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 3.6, 6), this.matCarvedStone);
      p2PostA.position.set(50.8, y + 1.8, -37.6);
      const p2PostB = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.5, 6), this.matCarvedStone);
      p2PostB.position.set(53.4, y + 1.25, -39.4);
      this.scene.add(p2PostA, p2PostB);
      this.wallColliders.push(
        { type: 'cylinder', cx: 50.8, cz: -37.6, radius: 0.52, minY: y, maxY: y + 3.8 },
        { type: 'cylinder', cx: 53.4, cz: -39.4, radius: 0.48, minY: y, maxY: y + 2.8 }
      );

      // Festive fluttering alpine pennants framing Cloudbreak Overlook
      this._addPennantLine(new THREE.Vector3(38.0, y, -37.8), new THREE.Vector3(48.5, y, -38.2), 3.1);
      this._addPennantLine(new THREE.Vector3(38.0, y, -50.2), new THREE.Vector3(48.5, y, -49.8), 3.1);

      // Vibrant pink blossom tree tucked in the North-West corner of Overlook
      const ovBlossom = this.world.createBroadleafTree(0.95, true);
      ovBlossom.position.set(38.2, y, -49.2);
      this.scene.add(ovBlossom);
      this.wallColliders.push({
        type: 'cylinder',
        cx: 38.2,
        cz: -49.2,
        radius: 0.55,
        minY: y,
        maxY: y + 4.3,
      });

      this._addCairn(new THREE.Vector3(48.0, y, -48.6), true);

      // Cloudbreak Overlook Campfire, Teal Tent & Reveal Field Note #3
      this._addCampsiteFurnishings({
        id: 3,
        name: 'Camp 3: Cloudbreak Overlook',
        elevationLabel: 'The Reveal',
        pos: new THREE.Vector3(43.0, y, -44.0),
        tentOffset: new THREE.Vector3(-2.6, 0, -3.4),
        tentRot: 0.45,
        tentMat: this.matTentTeal,
        fireOffset: new THREE.Vector3(0.5, 0, -1.5),
        noteOffset: new THREE.Vector3(2.8, 0, -2.6),
        spawnPos: new THREE.Vector3(39.0, y + 0.1, -44.0),
        triggerRadius: 8.5,
        note: {
          title: 'Beyond the Cleft',
          body:
            'Now I see why the trail map back at Pinehead stopped at the cleft.\n\n' +
            'Everything through the grotto and the crags was just the approach. Out past the railing is Mount Quiet itself, with switchback ledges, old cliff bridges, and tiny campfires burning all the way up into the snow.\n\n' +
            'Resting here for the night. Tomorrow I cross the clouds.',
          signature: '- Arlo',
        },
      });
    }

    update(dt, time) {
      // Flicker campfires gently
      for (const cl of this.campLights) {
        const flicker = Math.sin(time * 9.5 + cl.phase) * 0.14 + Math.sin(time * 16 + cl.phase * 2) * 0.08;
        cl.light.intensity = cl.baseIntensity + flicker;
        cl.flame.scale.set(1 + flicker * 0.25, 1 + flicker * 0.45, 1 + flicker * 0.25);
        cl.innerFlame.scale.set(1 - flicker * 0.15, 1 + flicker * 0.35, 1 - flicker * 0.15);
      }

      // Rising campfire embers
      for (const fp of this.fireParticles) {
        const t = (time * fp.speed + fp.offset) % 1;
        fp.mesh.position.set(
          fp.origin.x + Math.sin(time * 2.2 + fp.offset * 10) * 0.25,
          fp.origin.y + 0.3 + t * 2.4,
          fp.origin.z + Math.cos(time * 1.9 + fp.offset * 10) * 0.25
        );
        fp.mesh.scale.setScalar(Math.max(0.12, (1 - t) * 0.9));
        fp.mesh.material.opacity = (1 - t) * 0.58;
      }

      // Rising Ranger Lodge chimney smoke
      for (const sm of this.chimneySmoke) {
        const t = (time * 0.22 + sm.offset) % 1;
        sm.mesh.position.set(
          sm.origin.x + Math.sin(time * 1.1 + sm.offset * 6) * 0.35 + t * 1.2,
          sm.origin.y + t * 6.5,
          sm.origin.z + Math.cos(time * 0.9 + sm.offset * 6) * 0.3
        );
        sm.mesh.scale.setScalar(0.65 + t * 1.85);
        sm.mesh.material.opacity = (1 - t) * 0.4;
      }

      // Gently breathing letters & subtle unread golden motes
      for (const item of this.interactables) {
        if (item.type === 'note' && item.mesh) {
          const base = item.baseY !== undefined ? item.baseY : 0.72;
          item.mesh.position.y = base + Math.sin(time * 2.4) * (item.read ? 0.004 : 0.016);
        }
      }

      for (const sp of this.noteSparkles) {
        if (sp.interactable && sp.interactable.read) {
          sp.mesh.visible = false;
          continue;
        }
        sp.mesh.visible = true;
        const t = (time * 0.34 + sp.offset) % 1;
        const ang = time * 1.4 + sp.offset * Math.PI * 2;
        sp.mesh.position.set(
          sp.origin.x + Math.cos(ang) * 0.28,
          sp.origin.y + 0.78 + t * 0.95,
          sp.origin.z + Math.sin(ang) * 0.28
        );
        sp.mesh.scale.setScalar(Math.sin(t * Math.PI) * 1.1 + 0.2);
        sp.mesh.material.opacity = Math.sin(t * Math.PI) * 0.8;
      }

      // Breeze-fluttered pennants
      for (const p of this.pennants) {
        p.mesh.rotation.z = Math.sin(time * 4.2 + p.phase) * 0.22;
      }

      // Gentle warm lantern breath on projected ground light pools & beams
      for (const lp of this.lightPools) {
        const pulse = 1 + Math.sin(time * 4.8 + lp.phase) * 0.08;
        lp.poolMat.opacity = lp.basePoolOpacity * pulse;
        lp.beamMat.opacity = lp.baseBeamOpacity * pulse;
      }
    }
  }

  window.QuietAscent.Phase1Level = Phase1Level;
})();

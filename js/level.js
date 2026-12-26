// Section 1 Level Design: Base Camp + Tutorial -> Woodland Camp (with Mountain Reveal)
// Trail-led foothill ascent through enclosed woods:
//   0. Pinehead Base Camp (cabin, gear shed, campfire, trail map, welcome note, trailhead arch)
//   1. Enclosed Woodland Walk ("space to breathe" — Move & Look)
//   2. Woodland Creek Crossing (mossy stepping stones & cedar stump — first Jumps, reversible)
//   3. Quiet Mossy Woods & Optional Side Overlook Nook (curiosity + breathing room)
//   4. Hillside Stone Steps, Fern Gully Log Crossing & Timber Trail Stairs (gentle vertical platforming)
//   5. Woodland Camp (first woodland campsite, field note, lookout rail & Mountain Reveal, trail onward to Woodland 1)
(function () {
  window.QuietAscent = window.QuietAscent || {};

  class Phase1Level {
    constructor(scene, world, textures) {
      this.scene = scene;
      this.world = world;
      this.textures = textures;

      this.platforms = [];
      this.placedProps = [];
      this.wallColliders = [];
      this.cameraOccluders = [];
      this.campsites = [];
      this.interactables = [];
      this.fireParticles = [];
      this.noteSparkles = [];
      this.lightPools = [];
      this.chimneySmoke = [];
      this.campFlames = [];
      this.pennants = [];

      // Virtual PointLights + 3-light active GPU pool
      this.virtualLights = [];
      this.activeLightPool = [];
      for (let i = 0; i < 3; i++) {
        const pl = new THREE.PointLight(0xffb85c, 0, 12, 1.5);
        this.scene.add(pl);
        this.activeLightPool.push(pl);
      }

      this._grassBlades = [];
      this._plankSeamMatrices = [];
      this._staticRoots = [];

      this._sharedEmberGeo = new THREE.DodecahedronGeometry(0.11, 0);
      this._sharedSmokeGeo = new THREE.DodecahedronGeometry(0.32, 0);
      this._sharedMoteGeo = new THREE.OctahedronGeometry(0.055, 0);
      this._sharedPennantGeo = new THREE.ConeGeometry(0.18, 0.42, 3);
      this._sharedPennantMats = [0xef6c7e, 0xf5b95b, 0x4ca69a, 0xfff3de, 0x5c8fc4].map(
        (c) =>
          new THREE.MeshToonMaterial({
            color: c,
            side: THREE.DoubleSide,
            gradientMap: this.textures ? this.textures.toonRampSoft : null,
          })
      );

      this._initMaterials();
      this._buildBeat1BaseCamp();
      this._buildBeat2EnclosedWoodland();
      this._buildBeat3RockyCreek();
      this._buildBeat4WoodlandInterior();
      this._buildBeat5RockyAscent();
      this._buildBeat6MountainReveal();
      this._flushLevelInstances();
      this._freezeStaticRoots();
    }

    _freezeStaticRoots() {
      for (const root of this._staticRoots) {
        root.updateMatrixWorld(true);
        root.traverse((obj) => {
          obj.matrixAutoUpdate = false;
        });
      }
    }

    _registerVirtualLight(worldPos, colorHex, baseIntensity, distance, decay = 1.5, flickerPhase = null) {
      this.virtualLights.push({
        pos: worldPos.clone(),
        color: new THREE.Color(colorHex),
        baseIntensity,
        distance,
        decay,
        flickerPhase,
      });
    }

    _flushLevelInstances() {
      if (this._grassBlades.length > 0) {
        const woodPlats = this.platforms.filter((p) => p.surface === 'wood' && p.type === 'box');
        const filtered = this._grassBlades.filter((b) => {
          for (let i = 0; i < woodPlats.length; i++) {
            const p = woodPlats[i];
            if (Math.abs(b.y - p.topY) > 0.75) continue;
            const dx = b.x - p.position.x;
            const dz = b.z - p.position.z;
            const cosR = Math.cos(p.rotationY || 0);
            const sinR = Math.sin(p.rotationY || 0);
            const lx = dx * cosR - dz * sinR;
            const lz = dx * sinR + dz * cosR;
            if (Math.abs(lx) <= p.halfW + 0.35 && Math.abs(lz) <= p.halfD + 0.35) {
              return false;
            }
          }
          return true;
        });
        if (filtered.length > 0) {
          const bladeGeo = new THREE.ConeGeometry(0.06, 0.34, 4);
          bladeGeo.translate(0, 0.16, 0);
          const inst = new THREE.InstancedMesh(bladeGeo, this.matGrassTuft, filtered.length);
          for (let i = 0; i < filtered.length; i++) inst.setMatrixAt(i, filtered[i].matrix);
          inst.instanceMatrix.needsUpdate = true;
          inst.matrixAutoUpdate = false;
          inst.updateMatrix();
          this.scene.add(inst);
        }
      }
      if (this._plankSeamMatrices.length > 0) {
        const seamGeo = new THREE.BoxGeometry(1, 0.02, 0.05);
        const inst = new THREE.InstancedMesh(seamGeo, this.matDarkWood, this._plankSeamMatrices.length);
        for (let i = 0; i < this._plankSeamMatrices.length; i++) inst.setMatrixAt(i, this._plankSeamMatrices[i]);
        inst.instanceMatrix.needsUpdate = true;
        inst.matrixAutoUpdate = false;
        inst.updateMatrix();
        this.scene.add(inst);
      }
    }

    _initMaterials() {
      const ramp = this.textures ? this.textures.toonRamp : null;
      const rampSoft = this.textures ? this.textures.toonRampSoft : null;

      this.matGrassTop = new THREE.MeshToonMaterial({ color: 0x47b538, gradientMap: rampSoft });
      this.matGrassLip = new THREE.MeshToonMaterial({ color: 0x36962f, gradientMap: rampSoft });
      this.matGrassTuft = new THREE.MeshToonMaterial({ color: 0x56cc45, gradientMap: rampSoft, side: THREE.DoubleSide });
      this.matCliffRock = new THREE.MeshToonMaterial({ color: 0x5c6b7c, gradientMap: ramp });
      this.matDarkRock = new THREE.MeshToonMaterial({ color: 0x445160, gradientMap: ramp });
      this.matCarvedStone = new THREE.MeshToonMaterial({ color: 0x8694a3, gradientMap: ramp });
      this.matWarmStone = new THREE.MeshToonMaterial({ color: 0xc9b597, gradientMap: ramp });
      this.matWood = new THREE.MeshToonMaterial({ color: 0x945c32, gradientMap: ramp });
      this.matDarkWood = new THREE.MeshToonMaterial({ color: 0x59341b, gradientMap: ramp });
      this.matRoof = new THREE.MeshToonMaterial({ color: 0xd14c38, gradientMap: ramp });
      this.matRoofSlate = new THREE.MeshToonMaterial({ color: 0x3a5b75, gradientMap: ramp });
      this.matIron = new THREE.MeshStandardMaterial({
        color: 0x323b45,
        roughness: 0.32,
        metalness: 0.78,
        envMapIntensity: 1.25,
      });
      this.matCoralCue = new THREE.MeshToonMaterial({
        color: 0xf24e6b,
        emissive: 0x691424,
        emissiveIntensity: 0.24,
        gradientMap: rampSoft,
      });
      this.matAmberGlow = new THREE.MeshBasicMaterial({ color: 0xffdc78 });
      this.matTentWarm = new THREE.MeshToonMaterial({ color: 0xe06232, gradientMap: rampSoft, side: THREE.DoubleSide });
      this.matTentTeal = new THREE.MeshToonMaterial({ color: 0x26857e, gradientMap: rampSoft, side: THREE.DoubleSide });
      this.matCream = new THREE.MeshToonMaterial({ color: 0xf0e5ce, gradientMap: rampSoft, side: THREE.DoubleSide });
      this.matPaper = new THREE.MeshToonMaterial({
        color: 0xfff6e0,
        emissive: 0xffd480,
        emissiveIntensity: 0.34,
        gradientMap: rampSoft,
      });

      this.lightPoolTex = this._createLightPoolTexture();
      this.trailMapTex = this._createTrailMapTexture();
    }

    _createTrailMapTexture() {
      const w = 1280;
      const h = 680;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');

      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#e5d2ae');
      grad.addColorStop(1, '#cfb689');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const tex = new THREE.CanvasTexture(canvas);
      tex.encoding = THREE.sRGBEncoding;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      if (this.textures && this.textures.renderer && this.textures.renderer.capabilities) {
        tex.anisotropy = Math.min(8, this.textures.renderer.capabilities.getMaxAnisotropy());
      }

      const svgEl = typeof document !== 'undefined' && document.querySelector('#map-modal .trail-map-svg');
      if (svgEl && typeof XMLSerializer !== 'undefined') {
        const clone = svgEl.cloneNode(true);
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        clone.setAttribute('width', String(w));
        clone.setAttribute('height', String(h));
        clone.setAttribute(
          'style',
          'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;'
        );

        const parchmentStops = clone.querySelectorAll('#parchmentGrad stop');
        if (parchmentStops.length >= 2) {
          parchmentStops[0].setAttribute('stop-color', '#e6d3b0');
          parchmentStops[1].setAttribute('stop-color', '#cfb78c');
        }
        clone.querySelectorAll('path').forEach((p) => {
          const sw = parseFloat(p.getAttribute('stroke-width'));
          if (!Number.isNaN(sw) && sw > 0) {
            p.setAttribute('stroke-width', String(Math.min(12, Math.max(2.6, sw * 1.9))));
          }
          const op = parseFloat(p.getAttribute('opacity'));
          if (!Number.isNaN(op) && op < 0.85) {
            p.setAttribute('opacity', String(Math.min(0.92, op + 0.25)));
          }
        });

        const svgMarkup = new XMLSerializer().serializeToString(clone);
        const img = new Image();
        img.onload = () => {
          ctx.clearRect(0, 0, w, h);
          ctx.save();
          if ('filter' in ctx) {
            ctx.filter = 'contrast(1.2) saturate(1.25) brightness(0.96)';
          }
          ctx.drawImage(img, 0, 0, w, h);
          ctx.restore();
          ctx.strokeStyle = 'rgba(62, 46, 32, 0.35)';
          ctx.lineWidth = 10;
          ctx.strokeRect(5, 5, w - 10, h - 10);
          tex.needsUpdate = true;
        };
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgMarkup);
      }

      return tex;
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

    _addProjectedLanternLight(parentGroup, lanternX, lanternY, lanternZ, radius = 2.4, beamOpacity = 0.1) {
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

      const beamH = Math.max(0.5, lanternY - 0.05);
      const beamGeo = new THREE.CylinderGeometry(0.14, radius * 0.62, beamH, 16, 1, true);
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xffe291,
        transparent: true,
        opacity: beamOpacity,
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
        baseBeamOpacity: beamOpacity,
        phase: this.lightPools.length * 1.6,
      });
    }

    // =========================================================================
    // GROUNDED PLATFORM & TRAIL STRUCTURE BUILDERS
    // =========================================================================

    _addRimGrassTufts(worldPos, radius, count = 7) {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      const p = new THREE.Vector3();
      const s = new THREE.Vector3(1, 1, 1);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + 0.35;
        const r = radius * 0.88;
        for (let b = 0; b < 2; b++) {
          p.set(
            worldPos.x + Math.cos(a + b * 0.08) * r,
            worldPos.y,
            worldPos.z + Math.sin(a + b * 0.08) * r
          );
          e.set(0, a, b === 0 ? 0.18 : -0.18);
          q.setFromEuler(e);
          m.compose(p, q, s);
          this._grassBlades.push({ x: p.x, y: p.y, z: p.z, matrix: m.clone() });
        }
      }
    }

    _addCedarStump(pos, radius, height = 'auto') {
      const resolvedHeight =
        height === 'auto'
          ? window.QuietAscent.Placement.computeBedrockDepth(this.world, pos.x, pos.z, pos.y, { minDepth: 2.2 })
          : height;
      const group = new THREE.Group();
      group.position.copy(pos);
      const bark = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.12, resolvedHeight, 16), this.world.matBark);
      bark.position.y = -resolvedHeight / 2;
      bark.castShadow = bark.receiveShadow = true;
      group.add(bark);
      this.cameraOccluders.push(bark);

      const face = new THREE.RingGeometry(0, radius * 0.91, 24, 12).toNonIndexed();
      const vertices = face.attributes.position;
      const colors = [];
      for (let i = 0; i < vertices.count; i += 3) {
        const ring = Math.floor(i / (24 * 6));
        const color = new THREE.Color([2, 5, 9].includes(ring) ? 0xb16a37 : 0xf1b867);
        for (let j = i; j < i + 3; j++) {
          const x = vertices.getX(j), y = vertices.getY(j);
          vertices.setX(j, x + 0.12 * (1 - Math.hypot(x, y) / radius));
          colors.push(color.r, color.g, color.b);
        }
      }
      face.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      const cut = new THREE.Mesh(face, new THREE.MeshToonMaterial({ vertexColors: true }));
      cut.rotation.x = -Math.PI / 2;
      cut.position.y = 0.012;
      cut.receiveShadow = true;
      group.add(cut);
      this.scene.add(group);
      this._staticRoots.push(group);

      const plat = {
        type: 'cylinder',
        mesh: group,
        position: pos.clone(),
        radius,
        topY: pos.y,
        height: resolvedHeight,
        surface: 'wood',
        support: { kind: 'bedrock', bottomY: pos.y - resolvedHeight },
      };
      this.platforms.push(plat);
      return plat;
    }

    _addLogCrossing(pos, width, length, angle) {
      const group = new THREE.Group();
      group.position.copy(pos);
      group.rotation.y = angle;
      const r = width / 4;
      const bark = new THREE.CylinderGeometry(r, r, length, 10, 1, false, -Math.PI / 2, Math.PI);
      const heartwood = new THREE.BoxGeometry(2 * r - 0.06, 0.065, length);
      for (const side of [-1, 1]) {
        const log = new THREE.Mesh(bark, this.world.matBark);
        log.rotation.x = Math.PI / 2;
        log.position.set(side * r, -0.06, 0);
        const cut = new THREE.Mesh(heartwood, this.matWood);
        cut.position.set(side * (r - 0.03), -0.0325, 0);
        log.castShadow = cut.receiveShadow = true;
        group.add(log, cut);
        this.cameraOccluders.push(log, cut);
      }
      this.scene.add(group);
      this._staticRoots.push(group);
      const plat = {
        type: 'box',
        mesh: group,
        position: pos.clone(),
        halfW: width / 2,
        halfD: length / 2,
        rotationY: angle,
        topY: pos.y,
        height: r + 0.06,
        surface: 'wood',
        support: { kind: 'span', bottomY: pos.y - (r + 0.06) },
      };
      this.platforms.push(plat);
      // Self-grounding by construction: every log crossing automatically anchors pilings to the bed below!
      this._addTimberSupports(plat, { dropHeight: 'auto' });
      return plat;
    }

    _addGrassPlatform(pos, radius, height = 'auto', options = {}) {
      const resolvedHeight =
        height === 'auto'
          ? window.QuietAscent.Placement.computeBedrockDepth(this.world, pos.x, pos.z, pos.y, { minDepth: 2.2 })
          : height;
      const group = new THREE.Group();
      group.position.copy(pos);

      const shaftH = Math.max(0.2, resolvedHeight - 0.36);
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.94, radius * 1.06, shaftH, 10),
        this.matCliffRock
      );
      shaft.position.y = -shaftH / 2 - 0.36;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      group.add(shaft);

      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 1.02, radius * 0.97, 0.36, 14),
        this.matGrassTop
      );
      cap.position.y = -0.18;
      cap.castShadow = true;
      cap.receiveShadow = true;
      group.add(cap);
      this.cameraOccluders.push(shaft, cap);

      if (options.tufts !== false) {
        this._addRimGrassTufts(pos, radius, Math.min(9, Math.max(4, Math.round(radius * 2))));
      }

      if (options.blossomAngle !== undefined) {
        const bx = Math.cos(options.blossomAngle) * (radius * 0.78);
        const bz = Math.sin(options.blossomAngle) * (radius * 0.78);
        const bush = this._createBlossomAccent(options.blossomScale || 0.85);
        bush.position.set(bx, 0, bz);
        group.add(bush);
      }

      this.scene.add(group);
      this._staticRoots.push(group);

      const plat = {
        type: 'cylinder',
        mesh: group,
        position: pos.clone(),
        radius,
        topY: pos.y,
        height: resolvedHeight,
        surface: 'grass',
        support: { kind: options.support || 'bedrock', bottomY: pos.y - resolvedHeight },
      };
      this.platforms.push(plat);
      return plat;
    }

    _addBoxPlatform(pos, width, height, depth, rotationY = 0, style = 'wood', options = {}) {
      const resolvedHeight =
        height === 'auto'
          ? window.QuietAscent.Placement.computeBedrockDepth(this.world, pos.x, pos.z, pos.y, { minDepth: 2.0 })
          : height;
      const group = new THREE.Group();
      group.position.copy(pos);
      group.rotation.y = rotationY;

      if (style === 'grass') {
        const rockH = Math.max(0.2, resolvedHeight - 0.36);
        const rock = new THREE.Mesh(
          new THREE.BoxGeometry(width * 0.985, rockH, depth * 0.985),
          this.matCliffRock
        );
        rock.position.y = -rockH / 2 - 0.36;
        rock.castShadow = true;
        rock.receiveShadow = true;
        group.add(rock);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(width, 0.36, depth), this.matGrassTop);
        cap.position.y = -0.18;
        cap.castShadow = true;
        cap.receiveShadow = true;
        group.add(cap);
        this.cameraOccluders.push(rock, cap);
      } else if (style === 'wood') {
        const deck = new THREE.Mesh(new THREE.BoxGeometry(width, resolvedHeight, depth), this.matWood);
        deck.position.y = -resolvedHeight / 2;
        deck.castShadow = true;
        deck.receiveShadow = true;
        group.add(deck);
        this.cameraOccluders.push(deck);

        const railL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, depth + 0.06), this.matDarkWood);
        railL.position.set(-width / 2 + 0.08, 0.05, 0);
        const railR = railL.clone();
        railR.position.x = width / 2 - 0.08;
        group.add(railL, railR);

        const plankCount = Math.max(3, Math.floor(depth / 0.85));
        const cosR = Math.cos(rotationY);
        const sinR = Math.sin(rotationY);
        const mSeam = new THREE.Matrix4();
        const qSeam = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotationY);
        const pSeam = new THREE.Vector3();
        const sSeam = new THREE.Vector3(width - 0.2, 1, 1);
        for (let i = 1; i < plankCount; i++) {
          const lz = -depth / 2 + (i / plankCount) * depth;
          pSeam.set(pos.x + lz * sinR, pos.y + 0.005, pos.z + lz * cosR);
          mSeam.compose(pSeam, qSeam, sSeam);
          this._plankSeamMatrices.push(mSeam.clone());
        }
      } else if (style === 'stone') {
        const bodyH = Math.max(0.12, resolvedHeight - 0.16);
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
      }

      this.scene.add(group);
      this._staticRoots.push(group);

      const plat = {
        type: 'box',
        mesh: group,
        position: pos.clone(),
        halfW: width / 2,
        halfD: depth / 2,
        rotationY,
        topY: pos.y,
        height: resolvedHeight,
        surface: style === 'wood' ? 'wood' : style === 'grass' ? 'grass' : 'stone',
        support: {
          kind: options.support || (style === 'wood' ? 'unanchored' : 'bedrock'),
          bottomY: pos.y - resolvedHeight,
        },
      };
      this.platforms.push(plat);
      // Self-grounding by construction: wooden walkways & bridges automatically anchor pilings to the ground!
      if (style === 'wood' && !options.noAutoSupports) {
        this._addTimberSupports(plat, { dropHeight: 'auto' });
      }
      return plat;
    }

    _addTimberSupports(plat, opts = {}) {
      const dropHeight =
        opts.dropHeight === 'auto'
          ? window.QuietAscent.Placement.computeBedrockDepth(
              this.world,
              plat.position.x,
              plat.position.z,
              plat.topY - plat.height,
              { minDepth: 1.8, footprintRadius: Math.max(plat.halfW, plat.halfD) }
            )
          : opts.dropHeight !== undefined
            ? opts.dropHeight
            : 3.0;
      const g = new THREE.Group();
      g.position.copy(plat.position);
      g.rotation.y = plat.rotationY;

      const w = plat.halfW * 2;
      const d = plat.halfD * 2;
      const deckBottom = -plat.height;

      const zOffsets = d > 5.0 ? [-plat.halfD + 0.65, 0, plat.halfD - 0.65] : [-plat.halfD + 0.6, plat.halfD - 0.6];
      for (const zOff of zOffsets) {
        for (const sx of [-1, 1]) {
          const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.18, dropHeight, 6),
            this.matDarkWood
          );
          post.position.set(sx * (plat.halfW - 0.28), deckBottom - dropHeight / 2, zOff);
          post.castShadow = true;
          post.receiveShadow = true;
          g.add(post);
        }
        const tie = new THREE.Mesh(new THREE.BoxGeometry(w - 0.25, 0.15, 0.15), this.matDarkWood);
        tie.position.set(0, deckBottom - Math.min(1.1, dropHeight * 0.45), zOff);
        g.add(tie);
      }

      for (const sx of [-1, 1]) {
        const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, d - 0.2), this.matDarkWood);
        stringer.position.set(sx * (plat.halfW - 0.28), deckBottom - 0.11, 0);
        g.add(stringer);
      }

      this.scene.add(g);
      this._staticRoots.push(g);
      plat.support = {
        kind: 'trestle',
        bottomY: plat.topY - plat.height - dropHeight,
      };
    }

    // =========================================================================
    // ENVIRONMENTAL PATHFINDING & CAMPSITE PROPS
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

    _addSignpost(pos, pointYaw, platform = null) {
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

      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.32, 4), this.matCoralCue);
      tip.rotation.x = Math.PI / 2;
      tip.rotation.z = Math.PI / 4;
      tip.position.z = 0.68;
      arrow.add(tip);

      g.add(arrow);
      this.scene.add(g);
      this._staticRoots.push(g);
      this.wallColliders.push({
        type: 'cylinder',
        cx: pos.x,
        cz: pos.z,
        radius: 0.22,
        minY: pos.y,
        maxY: pos.y + 1.75,
      });
      this.placedProps.push({ type: 'signpost', pos: pos.clone(), platform, grounded: true });
    }

    _placeSignpostOn(platform, spec, targetOrYaw) {
      const P = window.QuietAscent.Placement;
      const pos = P.pointOnPlatform(platform, spec);
      const yaw = typeof targetOrYaw === 'number' ? targetOrYaw : P.yawTowards(pos, targetOrYaw);
      this._addSignpost(pos, yaw, platform);
    }

    _placeSignpostAtTerrain(x, z, targetOrYaw) {
      const P = window.QuietAscent.Placement;
      const hit = P.groundPoint(this.world, this.platforms, x, z, { minAboveWater: 0.05, label: 'signpost' });
      const yaw = typeof targetOrYaw === 'number' ? targetOrYaw : P.yawTowards(hit.pos, targetOrYaw);
      this._addSignpost(hit.pos, yaw, hit.platform);
    }

    _addCairn(pos, withBird = false, platform = null) {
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

      const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.032, 6, 12), this.matCoralCue);
      ribbon.rotation.x = Math.PI / 2;
      ribbon.position.y = 0.34;
      group.add(ribbon);

      this.scene.add(group);
      this._staticRoots.push(group);
      this.wallColliders.push({
        type: 'cylinder',
        cx: pos.x,
        cz: pos.z,
        radius: 0.36,
        minY: pos.y,
        maxY: pos.y + 0.95,
      });
      this.placedProps.push({ type: 'cairn', pos: pos.clone(), platform, grounded: true });
      if (withBird && this.world && this.world.spawnBird) {
        this.world.spawnBird(new THREE.Vector3(pos.x, pos.y + y + 0.02, pos.z));
      }
    }

    _placeCairnOn(platform, spec, withBird = false) {
      const pos = window.QuietAscent.Placement.pointOnPlatform(platform, spec);
      this._addCairn(pos, withBird, platform);
    }

    _placeCairnAtTerrain(x, z, withBird = false) {
      const P = window.QuietAscent.Placement;
      const hit = P.groundPoint(this.world, this.platforms, x, z, { minAboveWater: 0.05, label: 'cairn' });
      this._addCairn(hit.pos, withBird, hit.platform);
    }

    _addBench(pos, rotY = 0) {
      const g = new THREE.Group();
      g.position.copy(pos);
      g.rotation.y = rotY;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 2.0), this.matWood);
      seat.position.y = 0.48;
      seat.castShadow = true;
      const legA = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.14), this.matDarkWood);
      legA.position.set(0, 0.24, -0.78);
      const legB = legA.clone();
      legB.position.z = 0.78;
      g.add(seat, legA, legB);
      this.scene.add(g);
      this._staticRoots.push(g);
      this.wallColliders.push({
        type: 'box',
        cx: pos.x,
        cz: pos.z,
        halfW: 0.32,
        halfD: 1.05,
        rotY,
        minY: pos.y,
        maxY: pos.y + 0.7,
      });
    }

    _addCampsiteFurnishings(cfg) {
      const { id, name, elevationLabel, pos, tentOffset, tentRot, tentMat, fireOffset, noteOffset, note, spawnPos, triggerRadius } = cfg;

      const campGroup = new THREE.Group();
      campGroup.position.copy(pos);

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
          new THREE.MeshToonMaterial({ color: 0x241d1a, gradientMap: this.textures ? this.textures.toonRamp : null })
        );
        door.position.set(0, 0.48, 0.92);
        tentGroup.add(door);
        campGroup.add(tentGroup);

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
        new THREE.ConeGeometry(0.24, 0.62, 8),
        new THREE.MeshBasicMaterial({ color: 0xffa63d })
      );
      flame.position.y = 0.36;
      fireGroup.add(flame);

      const innerFlame = new THREE.Mesh(
        new THREE.ConeGeometry(0.13, 0.38, 7),
        new THREE.MeshBasicMaterial({ color: 0xfff2ad })
      );
      innerFlame.position.y = 0.3;
      fireGroup.add(innerFlame);

      const emberBed = new THREE.Mesh(
        new THREE.CircleGeometry(0.46, 14),
        new THREE.MeshBasicMaterial({ color: 0xff621f })
      );
      emberBed.rotation.x = -Math.PI / 2;
      emberBed.position.y = 0.03;
      fireGroup.add(emberBed);

      const fireGlowGeo = new THREE.CircleGeometry(2.3, 24);
      fireGlowGeo.rotateX(-Math.PI / 2);
      const fireGlow = new THREE.Mesh(
        fireGlowGeo,
        new THREE.MeshBasicMaterial({
          map: this.lightPoolTex,
          color: 0xffb259,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      fireGlow.position.y = 0.04;
      fireGroup.add(fireGlow);

      const fireWorldPos = pos.clone().add(fireOffset).add(new THREE.Vector3(0, 0.95, 0));
      this._registerVirtualLight(fireWorldPos, 0xffa04a, 1.25, 14, 1.5, id * 1.9);
      this.campFlames.push({ flame, innerFlame, phase: id * 1.9 });
      campGroup.add(fireGroup);

      this.wallColliders.push({
        type: 'cylinder',
        cx: pos.x + fireOffset.x,
        cz: pos.z + fireOffset.z,
        radius: 0.62,
        minY: pos.y,
        maxY: pos.y + 0.85,
      });

      const fireWorld = pos.clone().add(fireOffset);
      for (let i = 0; i < 6; i++) {
        const ember = new THREE.Mesh(
          this._sharedEmberGeo,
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

      if (note && noteOffset) {
        const noteStand = new THREE.Group();
        noteStand.position.set(noteOffset.x, 0, noteOffset.z);
        noteStand.rotation.y = Math.atan2(-noteOffset.x, -noteOffset.z);

        const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.62, 8), this.matDarkWood);
        stump.position.y = 0.31;
        stump.castShadow = true;
        stump.receiveShadow = true;
        noteStand.add(stump);

        const rest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.66), this.matWood);
        rest.position.set(0, 0.68, -0.02);
        rest.rotation.x = 0.44;
        rest.castShadow = true;
        noteStand.add(rest);

        const letterGroup = new THREE.Group();
        letterGroup.position.set(0, 0.72, 0.0);
        letterGroup.rotation.x = 0.44;

        const paper = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.035, 0.58), this.matPaper);
        paper.castShadow = true;
        letterGroup.add(paper);

        const waxSeal = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.09, 0.025, 10), this.matCoralCue);
        waxSeal.position.set(0, 0.024, 0.02);
        letterGroup.add(waxSeal);

        const ribbonBand = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.015, 0.055), this.matCoralCue);
        ribbonBand.position.set(0, 0.016, 0.02);
        letterGroup.add(ribbonBand);

        noteStand.add(letterGroup);

        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 2.05, 6), this.matDarkWood);
        post.position.set(0, 1.02, -0.44);
        post.castShadow = true;
        noteStand.add(post);

        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.62), this.matDarkWood);
        arm.position.set(0, 1.92, -0.18);
        arm.castShadow = true;
        noteStand.add(arm);

        const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.12, 6), this.matIron);
        lanternCap.position.set(0, 1.78, 0.06);
        const lanternGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.24, 6), this.matAmberGlow);
        lanternGlow.position.set(0, 1.62, 0.06);
        noteStand.add(lanternCap, lanternGlow);

        const lanternWorldPos = pos.clone().add(noteOffset).add(new THREE.Vector3(0, 1.45, 0));
        this._registerVirtualLight(lanternWorldPos, 0xffcf6e, 1.45, 8.5, 1.4, null);
        this._addProjectedLanternLight(noteStand, 0, 1.56, 0.06, 2.35);

        const streamerGeo = new THREE.PlaneGeometry(0.75, 0.22);
        streamerGeo.translate(0.375, 0, 0);
        const streamer = new THREE.Mesh(
          streamerGeo,
          new THREE.MeshToonMaterial({
            color: 0xf24764,
            emissive: 0x5c1120,
            emissiveIntensity: 0.35,
            side: THREE.DoubleSide,
            gradientMap: this.textures ? this.textures.toonRampSoft : null,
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
          promptText: 'Read Note',
          radius: 3.1,
        };
        this.interactables.push(interactable);

        const noteWorld = pos.clone().add(noteOffset);
        for (let s = 0; s < 4; s++) {
          const mote = new THREE.Mesh(
            this._sharedMoteGeo,
            new THREE.MeshBasicMaterial({ color: 0xffe99e, transparent: true, opacity: 0.75 })
          );
          this.scene.add(mote);
          this.noteSparkles.push({ mesh: mote, origin: noteWorld.clone(), offset: s / 4, interactable });
        }
      }

      this.scene.add(campGroup);

      this.campsites.push({
        id,
        name,
        pos: pos.clone(),
        spawnPos: spawnPos.clone(),
        triggerRadius: triggerRadius || 6.5,
        visited: id === 0,
      });
    }

    _addPennantLine(pA, pB, postHeight = 2.9) {
      const postA = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, postHeight, 6), this.matDarkWood);
      postA.position.set(pA.x, pA.y + postHeight / 2, pA.z);
      postA.castShadow = true;
      const postB = postA.clone();
      postB.position.set(pB.x, pB.y + postHeight / 2, pB.z);
      this.scene.add(postA, postB);
      this._staticRoots.push(postA, postB);

      const count = 7;
      for (let i = 0; i < count; i++) {
        const t = (i + 1) / (count + 1);
        const fx = THREE.MathUtils.lerp(pA.x, pB.x, t);
        const fz = THREE.MathUtils.lerp(pA.z, pB.z, t);
        const fy = THREE.MathUtils.lerp(pA.y, pB.y, t) + postHeight - 0.25 - Math.sin(t * Math.PI) * 0.55;
        const flag = new THREE.Mesh(
          this._sharedPennantGeo,
          this._sharedPennantMats[i % this._sharedPennantMats.length]
        );
        flag.rotation.x = Math.PI;
        flag.position.set(fx, fy, fz);
        this.scene.add(flag);
        this.pennants.push({ mesh: flag, phase: i * 0.75 });
      }
    }

    // Standalone readable Field Note stand (for optional discoveries off the main trail!)
    _addStandaloneNote(pos, rotY, noteData) {
      const stand = new THREE.Group();
      stand.position.copy(pos);
      stand.rotation.y = rotY;

      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.6, 8), this.matDarkWood);
      stump.position.y = 0.3;
      stump.castShadow = true;
      stump.receiveShadow = true;
      stand.add(stump);

      const rest = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.06, 0.62), this.matWood);
      rest.position.set(0, 0.66, -0.02);
      rest.rotation.x = 0.42;
      rest.castShadow = true;
      stand.add(rest);

      const letterGroup = new THREE.Group();
      letterGroup.position.set(0, 0.7, 0);
      letterGroup.rotation.x = 0.42;
      const paper = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 0.56), this.matPaper);
      paper.castShadow = true;
      letterGroup.add(paper);
      const waxSeal = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.085, 0.024, 10), this.matCoralCue);
      waxSeal.position.set(0, 0.024, 0.02);
      letterGroup.add(waxSeal);
      stand.add(letterGroup);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.95, 6), this.matDarkWood);
      post.position.set(0, 0.98, -0.42);
      post.castShadow = true;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.58), this.matDarkWood);
      arm.position.set(0, 1.84, -0.16);
      const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.11, 6), this.matIron);
      lanternCap.position.set(0, 1.7, 0.06);
      const lanternGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.22, 6), this.matAmberGlow);
      lanternGlow.position.set(0, 1.55, 0.06);
      stand.add(post, arm, lanternCap, lanternGlow);

      this._registerVirtualLight(pos.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xffcf6e, 1.35, 8.5, 1.4, null);
      this._addProjectedLanternLight(stand, 0, 1.5, 0.06, 2.2);

      this.scene.add(stand);
      this.wallColliders.push({
        type: 'cylinder',
        cx: pos.x,
        cz: pos.z,
        radius: 0.46,
        minY: pos.y,
        maxY: pos.y + 2.0,
      });

      const interactable = {
        type: 'note',
        id: noteData.id || `note-extra-${this.interactables.length}`,
        title: noteData.title,
        body: noteData.body,
        signature: noteData.signature || '',
        position: pos.clone(),
        mesh: letterGroup,
        baseY: 0.7,
        read: false,
        promptText: 'Read Note',
        radius: 3.1,
      };
      this.interactables.push(interactable);

      for (let s = 0; s < 4; s++) {
        const mote = new THREE.Mesh(
          this._sharedMoteGeo,
          new THREE.MeshBasicMaterial({ color: 0xffe99e, transparent: true, opacity: 0.75 })
        );
        this.scene.add(mote);
        this.noteSparkles.push({ mesh: mote, origin: pos.clone(), offset: s / 4, interactable });
      }
    }

    // Natural flat-topped river stepping-stone boulder (low profile, nestled into shallow creek bed — zero columns!)
    _addRiverBoulder(pos, radius, options = {}) {
      const resolvedHeight = window.QuietAscent.Placement.computeBedrockDepth(this.world, pos.x, pos.z, pos.y, { minDepth: 1.2 });
      const group = new THREE.Group();
      group.position.copy(pos);

      // Irregular faceted river rock body starting cleanly BELOW the 0.14m top cap (zero Z-fighting!)
      const bodyH = Math.max(0.2, resolvedHeight - 0.14);
      const rockGeo = new THREE.CylinderGeometry(radius * 0.96, radius * 1.18, bodyH, 9, 2);
      const rPos = rockGeo.attributes.position;
      for (let i = 0; i < rPos.count; i++) {
        const vx = rPos.getX(i);
        const vy = rPos.getY(i);
        const vz = rPos.getZ(i);
        const ang = Math.atan2(vz, vx);
        const wobble = 1 + Math.sin(ang * 3 + pos.x) * 0.1 + Math.cos(ang * 5 + pos.z) * 0.06;
        rPos.setXYZ(i, vx * wobble, vy, vz * wobble);
      }
      rockGeo.computeVertexNormals();
      const body = new THREE.Mesh(rockGeo, this.matCarvedStone);
      body.position.y = -bodyH / 2 - 0.14;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);
      this.cameraOccluders.push(body);

      // Flat weathered top cap sitting cleanly from y = -0.14 to y = 0.0
      const top = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.9, radius * 0.96, 0.14, 9), this.matWarmStone);
      top.position.y = -0.07;
      top.castShadow = true;
      top.receiveShadow = true;
      group.add(top);
      this.cameraOccluders.push(top);

      if (options.blossomAngle !== undefined) {
        const bx = Math.cos(options.blossomAngle) * (radius * 0.72);
        const bz = Math.sin(options.blossomAngle) * (radius * 0.72);
        const bush = this._createBlossomAccent(0.7);
        bush.position.set(bx, 0, bz);
        group.add(bush);
      }

      this.scene.add(group);
      this._staticRoots.push(group);

      const plat = {
        type: 'cylinder',
        mesh: group,
        position: pos.clone(),
        radius,
        topY: pos.y,
        height: resolvedHeight,
        surface: 'stone',
        support: { kind: 'bedrock', bottomY: pos.y - resolvedHeight },
      };
      this.platforms.push(plat);
      return plat;
    }

    // Weathered trail-retaining timber curb / stone lip marking a natural trail washout edge
    _addWashoutEdgeMarkers(x, z, yaw) {
      const y = this.world.getGrottoGroundHeight(x, z);
      if (y === null) return;
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = yaw;
      // Low weathered timber beam embedded flush in the dirt at the washout lip
      const beam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.24, 0.28), this.matDarkWood);
      beam.position.y = 0.04;
      beam.castShadow = true;
      beam.receiveShadow = true;
      g.add(beam);
      // Flanking mossy curb stones
      for (const sx of [-1.75, 1.75]) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), this.matCliffRock);
        rock.scale.set(1.2, 0.75, 1.1);
        rock.position.set(sx, 0.14, 0);
        rock.castShadow = true;
        g.add(rock);
      }
      this.scene.add(g);
      this._staticRoots.push(g);
    }

    // =========================================================================
    // BEAT 1: BASE CAMP (30-45 sec) — Orientation, Trail Map, First Note, Basic Movement
    // =========================================================================
    _buildBeat1BaseCamp() {
      const basePos = new THREE.Vector3(-8, 0, 88);

      // Ranger Lodge / Cabin at (-16.6, 0, 92.0)
      const cabin = new THREE.Group();
      cabin.position.set(-16.6, 0, 92.0);
      cabin.rotation.y = 0.48;

      const found = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.6, 4.4), this.matCliffRock);
      found.position.y = 0.3;
      found.castShadow = true;
      found.receiveShadow = true;
      cabin.add(found);

      const walls = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.7, 4.0), this.matWood);
      walls.position.y = 1.95;
      walls.castShadow = true;
      walls.receiveShadow = true;
      cabin.add(walls);

      for (const cx of [-2.58, 2.58]) {
        for (const cz of [-1.98, 1.98]) {
          const cornerPost = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.75, 0.22), this.matDarkWood);
          cornerPost.position.set(cx, 1.95, cz);
          cornerPost.castShadow = true;
          cabin.add(cornerPost);
        }
      }

      if (this.textures && this.textures.softShadowTex) {
        const cabAo = new THREE.Mesh(
          new THREE.PlaneGeometry(7.8, 6.4),
          new THREE.MeshBasicMaterial({
            map: this.textures.softShadowTex,
            transparent: true,
            opacity: 0.42,
            depthWrite: false,
          })
        );
        cabAo.rotation.x = -Math.PI / 2;
        cabAo.position.y = 0.03;
        cabin.add(cabAo);
      }

      const roofGeo = new THREE.ConeGeometry(4.25, 2.25, 4);
      roofGeo.rotateY(Math.PI / 4);
      const roof = new THREE.Mesh(roofGeo, this.matRoof);
      roof.scale.set(1.06, 1.0, 0.88);
      roof.position.y = 4.35;
      roof.castShadow = true;
      cabin.add(roof);

      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.78, 2.6, 0.78), this.matCarvedStone);
      chimney.position.set(-1.5, 4.4, -0.7);
      chimney.castShadow = true;
      const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.14, 0.96), this.matDarkRock);
      chimneyCap.position.set(-1.5, 5.74, -0.7);
      cabin.add(chimney, chimneyCap);

      const door = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.85, 0.14), this.matDarkWood);
      door.position.set(0, 1.5, 2.02);
      cabin.add(door);

      for (const wx of [-1.45, 1.45]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.88, 0.14), this.matDarkWood);
        frame.position.set(wx, 2.05, 2.01);
        const glass = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.16), this.matAmberGlow);
        glass.position.set(wx, 2.05, 2.02);
        const muntinV = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.72, 0.18), this.matDarkWood);
        muntinV.position.set(wx, 2.05, 2.025);
        const muntinH = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.055, 0.18), this.matDarkWood);
        muntinH.position.set(wx, 2.05, 2.025);
        cabin.add(frame, glass, muntinV, muntinH);
      }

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
      this._staticRoots.push(cabin);

      const chimneyWorld = new THREE.Vector3(-1.5, 5.8, -0.7)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.48)
        .add(cabin.position);
      for (let i = 0; i < 6; i++) {
        const puff = new THREE.Mesh(
          this._sharedSmokeGeo,
          new THREE.MeshBasicMaterial({ color: 0xf7f5ef, transparent: true, opacity: 0.45 })
        );
        this.scene.add(puff);
        this.chimneySmoke.push({ mesh: puff, origin: chimneyWorld.clone(), offset: i / 6 });
      }

      this.wallColliders.push({
        type: 'box',
        cx: -16.6,
        cz: 92.0,
        halfW: 2.9,
        halfD: 2.4,
        rotY: 0.48,
        minY: -1,
        maxY: 6.5,
      });

      // Gear Shed at (0.4, 0, 91.2)
      const shed = new THREE.Group();
      shed.position.set(0.4, 0, 91.2);
      shed.rotation.y = -0.52;

      const shedBody = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.2, 3.0), this.matWood);
      shedBody.position.y = 1.1;
      shedBody.castShadow = true;
      shedBody.receiveShadow = true;
      shed.add(shedBody);

      if (this.textures && this.textures.softShadowTex) {
        const shedAo = new THREE.Mesh(
          new THREE.PlaneGeometry(5.6, 4.8),
          new THREE.MeshBasicMaterial({
            map: this.textures.softShadowTex,
            transparent: true,
            opacity: 0.4,
            depthWrite: false,
          })
        );
        shedAo.rotation.x = -Math.PI / 2;
        shedAo.position.y = 0.03;
        shed.add(shedAo);
      }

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
      this._staticRoots.push(shed);
      this.wallColliders.push({
        type: 'box',
        cx: 0.4,
        cz: 91.2,
        halfW: 2.15,
        halfD: 1.75,
        rotY: -0.52,
        minY: -1,
        maxY: 4.0,
      });

      // Interactive Trail Map Kiosk at (-11.8, 0, 82.0)
      const mapPos = new THREE.Vector3(-11.8, 0, 82.0);
      const kiosk = new THREE.Group();
      kiosk.position.copy(mapPos);
      kiosk.rotation.y = 0.38;

      for (const sx of [-0.95, 0.95]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.4, 6), this.matDarkWood);
        post.position.set(sx, 1.2, 0);
        post.castShadow = true;
        kiosk.add(post);
      }
      const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(1.98, 1.16, 0.14), this.matDarkWood);
      boardFrame.position.set(0, 1.48, 0);
      boardFrame.castShadow = true;
      kiosk.add(boardFrame);

      const mapFrontMat = new THREE.MeshBasicMaterial({ color: 0xe6dccb, map: this.trailMapTex });
      const mapPanel = new THREE.Mesh(
        new THREE.BoxGeometry(1.76, 0.935, 0.03),
        [this.matPaper, this.matPaper, this.matPaper, this.matPaper, mapFrontMat, this.matPaper]
      );
      mapPanel.position.set(0, 1.48, 0.09);
      kiosk.add(mapPanel);

      const kioskRoof = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.16, 0.95), this.matRoof);
      kioskRoof.position.set(0, 2.38, 0);
      kioskRoof.rotation.x = 0.15;
      kioskRoof.castShadow = true;
      kiosk.add(kioskRoof);

      const mapArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.56), this.matDarkWood);
      mapArm.position.set(0, 2.26, 0.44);
      const mapLanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.12, 6), this.matIron);
      mapLanternCap.position.set(0, 2.15, 0.66);
      const mapLanternGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.26, 6), this.matAmberGlow);
      mapLanternGlow.position.set(0, 1.98, 0.66);
      kiosk.add(mapArm, mapLanternCap, mapLanternGlow);

      const mapLightWorld = new THREE.Vector3(0, 1.85, 0.72)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.38)
        .add(mapPos);
      this._registerVirtualLight(mapLightWorld, 0xffcf6e, 1.5, 9.5, 1.4, null);
      this._addProjectedLanternLight(kiosk, 0, 1.92, 0.66, 2.85, 0.03);

      const mapRibbonGeo = new THREE.PlaneGeometry(0.72, 0.22);
      mapRibbonGeo.translate(0.36, 0, 0);
      const mapRibbon = new THREE.Mesh(
        mapRibbonGeo,
        new THREE.MeshToonMaterial({
          color: 0xf24764,
          emissive: 0x5c1120,
          emissiveIntensity: 0.32,
          side: THREE.DoubleSide,
          gradientMap: this.textures ? this.textures.toonRampSoft : null,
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
        radius: 3.2,
      });

      // Timber Trailhead Archway at (-8, 0, 75.5) framing the winding woodland trail ahead
      const archGroup = new THREE.Group();
      archGroup.position.set(-8, 0, 75.5);
      for (const sx of [-2.7, 2.7]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 4.3, 7), this.matDarkWood);
        pillar.position.set(sx, 2.15, 0);
        pillar.castShadow = true;
        archGroup.add(pillar);
        this.wallColliders.push({
          type: 'cylinder',
          cx: -8 + sx,
          cz: 75.5,
          radius: 0.32,
          minY: -1,
          maxY: 4.5,
        });
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.38, 0.42), this.matDarkWood);
      beam.position.set(0, 4.2, 0);
      beam.castShadow = true;
      archGroup.add(beam);

      const archLantern = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.32, 6), this.matAmberGlow);
      archLantern.position.set(2.3, 3.25, 0);
      archGroup.add(archLantern);
      this._registerVirtualLight(new THREE.Vector3(-5.7, 3.2, 75.5), 0xffcb78, 0.95, 10, 1.5, null);

      this.scene.add(archGroup);
      this._staticRoots.push(archGroup);
      this._addPennantLine(new THREE.Vector3(-10.6, 1.2, 75.5), new THREE.Vector3(-5.4, 1.2, 75.5), 2.7);

      // Wildflowers framing Base Camp
      const flowerSpots = [
        [-12.8, 79.2, 0xef6c84],
        [-3.1, 78.8, 0xf28c5c],
        [-2.2, 87.5, 0xef6c84],
        [-14.0, 86.0, 0xf2b84b],
      ];
      for (const [fx, fz, col] of flowerSpots) {
        const fl = this.world.createFlowerCluster(col, 1.15);
        fl.position.set(fx, 0, fz);
        this.scene.add(fl);
      }

      // Campfire + Welcome Field Note introducing the world
      this._addCampsiteFurnishings({
        id: 0,
        name: 'Pinehead Base Camp',
        elevationLabel: 'Foothills',
        pos: basePos,
        tentOffset: null,
        fireOffset: new THREE.Vector3(2.8, 0, -2.2),
        noteOffset: new THREE.Vector3(3.6, 0, -6.0),
        spawnPos: new THREE.Vector3(-8, 0.08, 92.0),
        triggerRadius: 9.0,
        note: {
          title: 'Trailhead Register',
          body:
            'The foothills trail to Woodland Camp winds through the trees, across the rocky creek, and up the northern switchbacks. Follow the dirt footpath, wooden signposts, and coral-ribbon cairns.\n\nYou will not catch sight of the mountain down here in the woods. Take your time, enjoy the walk, and wait for the clearing at the top of the ridge.',
          signature: '- Pinehead Warden',
        },
      });
    }

    // Self-grounding flower cluster helper: takes ONLY (x, z), refuses steep hills, seats cleanly into ground!
    _placeFlowerAt(x, z, colorHex = 0xef6c84, scale = 1.05) {
      const pose = window.QuietAscent.Placement.groundPose(this.world, this.platforms, x, z, {
        footprintRadius: 0.45,
        maxSlope: 0.55,
        minAboveWater: 0.1,
        embed: 0.05,
      });
      if (!pose) return;
      const fl = this.world.createFlowerCluster(colorHex, scale);
      fl.position.copy(pose.pos);
      this.scene.add(fl);
    }

    // Natural tumbled landslide rockfall pile (embedded deep into the slope to visibly block a damaged trail!)
    _addLandslideBlockage(x, z) {
      const baseY = this.world.getGrottoGroundHeight(x, z);
      if (baseY === null) return;
      const g = new THREE.Group();
      g.position.set(x, baseY, z);
      const rocks = [
        [0, 0.7, 0, 2.2, 1.4, 1.9],
        [-1.8, 0.4, 0.6, 1.5, 1.0, 1.4],
        [1.7, 0.5, -0.5, 1.6, 1.1, 1.5],
        [0.4, 1.5, -0.3, 1.2, 0.9, 1.1],
      ];
      for (const [rx, ry, rz, sx, sy, sz] of rocks) {
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), this.matCliffRock);
        m.scale.set(sx, sy, sz);
        m.position.set(rx, ry, rz);
        m.rotation.set(rx, ry, rz);
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
        this.cameraOccluders.push(m);
      }
      this.scene.add(g);
      this._staticRoots.push(g);
      this.wallColliders.push({
        type: 'cylinder',
        cx: x,
        cz: z,
        radius: 2.5,
        minY: baseY - 1.0,
        maxY: baseY + 3.0,
      });
    }

    // =========================================================================
    // STAGE 2, 3 & 4: GENTLE SLOPES -> SMALL GAP IN WOODEN WALKWAY -> UNEVENTFUL WOODS
    // =========================================================================
    _buildBeat2EnclosedWoodland() {
      // Stage 1-2: Flat woodland trail -> Winding trail with gentle slopes (Movement, camera, navigation)
      this._placeCairnAtTerrain(-11.5, 68.0, true);
      this._placeSignpostAtTerrain(-19.5, 51.0, new THREE.Vector3(-13.0, 2.45, 36.5));
      this._placeCairnAtTerrain(-13.5, 34.5, true);
      this._placeSignpostAtTerrain(-3.0, 34.2, new THREE.Vector3(5.0, 1.6, 21.5));

      // Stage 3 (1:15-1:45): Small gap (~2.4m) in a wooden walkway over a shallow mossy dip (Basic jumping!)
      // Both walkway halves auto-ground their timber pilings to the mossy bed below!
      this._addBoxPlatform(new THREE.Vector3(4.4, 1.6, 25.0), 3.2, 0.42, 4.8, -0.22, 'wood');
      this._addBoxPlatform(new THREE.Vector3(5.8, 1.6, 17.8), 3.2, 0.42, 4.8, -0.22, 'wood');

      // Stage 4 (1:45-2:15): Uneventful woodland trail reinforcing movement & leading gently down to the creek
      this._placeSignpostAtTerrain(11.8, 5.0, new THREE.Vector3(2.0, 0.25, -10.5));
      this._placeCairnAtTerrain(9.2, -4.5, true);

      this._placeFlowerAt(-15.5, 60.5, 0xf2b84b, 1.05);
      this._placeFlowerAt(-16.0, 40.0, 0xef6c84, 1.05);
      this._placeFlowerAt(8.5, 9.5, 0xf28c5c, 1.05);
      this._placeFlowerAt(5.5, -6.5, 0xf2b84b, 1.05);
    }

    // =========================================================================
    // STAGE 5 (2:15-2:45): SHALLOW CREEK WITH STEPPING STONES (Consecutive jumps)
    // =========================================================================
    _buildBeat3RockyCreek() {
      this._placeSignpostAtTerrain(6.8, -5.8, new THREE.Vector3(-0.8, 0.3, -15.2));

      // Consecutive low, flat river stepping stones (zero Z-fighting, auto-grounded to riverbed!)
      this._addRiverBoulder(new THREE.Vector3(-0.8, 0.3, -15.2), 2.05, { blossomAngle: 0.7 });
      this._addRiverBoulder(new THREE.Vector3(-4.2, 0.5, -20.0), 2.0, { blossomAngle: 2.3 });

      // Natural mid-creek mossy gravel bar (-7, -25, 0.45)
      this._placeCairnAtTerrain(-8.4, -24.5, true);
      this._placeSignpostAtTerrain(-5.6, -26.4, new THREE.Vector3(-6.4, 0.65, -33.5));

      // Auto-grounded fallen cedar log + final consecutive stones onto the north bank!
      this._addLogCrossing(new THREE.Vector3(-6.6, 0.62, -32.2), 2.1, 7.2, 0.08);
      this._addRiverBoulder(new THREE.Vector3(-8.4, 0.85, -38.8), 2.0, { blossomAngle: -0.6 });
      this._placeCairnAtTerrain(-12.5, -45.5, false);
    }

    // =========================================================================
    // STAGE 6 (2:45-3:30): WINDING TRAIL AROUND ROCK FORMATIONS (Spatial awareness + optional discovery)
    // =========================================================================
    _buildBeat4WoodlandInterior() {
      this._placeSignpostAtTerrain(-17.8, -53.5, new THREE.Vector3(-14.5, 3.2, -61.0));
      this._placeCairnAtTerrain(-5.5, -68.2, true);
      this._placeSignpostAtTerrain(13.0, -76.5, new THREE.Vector3(2.0, 5.8, -83.0));
      this._placeCairnAtTerrain(-9.5, -88.2, false);
      this._placeSignpostAtTerrain(-16.2, -95.2, new THREE.Vector3(-5.5, 8.1, -100.5));

      this._placeFlowerAt(-15.5, -57.5, 0xf2b84b, 1.1);
      this._placeFlowerAt(8.5, -72.0, 0xef6c84, 1.1);
      this._placeFlowerAt(-12.5, -90.5, 0xf28c5c, 1.1);

      // SMALL OPTIONAL DISCOVERY tucked behind Rock Formation 3 at (-24.5, -84.5)
      const discPose = window.QuietAscent.Placement.groundPose(this.world, this.platforms, -24.5, -84.5, {
        footprintRadius: 1.5,
        maxSlope: 0.45,
        embed: 0.0,
      });
      if (discPose) {
        const discY = discPose.y;
        const discBlossom = this.world.createBroadleafTree(0.88, true);
        discBlossom.position.set(-27.2, discY - 0.2, -86.0);
        this.scene.add(discBlossom);
        this.wallColliders.push({
          type: 'cylinder',
          cx: -27.2,
          cz: -86.0,
          radius: 0.5,
          minY: discY - 0.5,
          maxY: discY + 4.0,
        });

        this._addBench(new THREE.Vector3(-24.8, discY, -82.6), 0.72);
        this._placeCairnAtTerrain(-22.2, -82.4, true);
        this._addStandaloneNote(new THREE.Vector3(-24.0, discY, -86.2), 0.35, {
          id: 'note-discovery-surveyor',
          title: 'Surveyor’s Margin Note',
          body:
            'Built this quiet bench behind the mossy boulders while charting the foothills. Ahead, a recent landslide buried the old upper trail, so we flagged a rocky detour up the switchbacks.\n\nTake your time on the broken boardwalk and rock notches—every drop lands safely on the slope below.',
          signature: '- M. Vance, Foothills Survey',
        });

        this._placeFlowerAt(-25.8, -83.8, 0xef6c84, 1.2);
        this._placeFlowerAt(-22.6, -85.8, 0xf2b84b, 1.15);
      }
    }

    // =========================================================================
    // STAGE 7 (3:30-4:30): DAMAGED TRAIL REQUIRING A ROCKY DETOUR (Moderate platforming)
    // =========================================================================
    _buildBeat5RockyAscent() {
      // Visible rockfall landslide blocking the old straight path + detour signpost!
      this._addLandslideBlockage(2.5, -108.5);
      this._placeSignpostAtTerrain(2.8, -103.5, new THREE.Vector3(10.5, 10.6, -112.5));

      // Rocky Detour Washout #1 at (8.2, -109.2) (~3.2m jump, safe shallow gully below)
      this._addWashoutEdgeMarkers(6.6, -107.2, -0.76);
      this._addWashoutEdgeMarkers(9.8, -111.2, -0.76);

      // Switchback turn West -> Rocky Notch #2 at (1.5, -121.5) (~3.4m jump)
      this._placeCairnAtTerrain(11.6, -114.2, true);
      this._placeSignpostAtTerrain(8.2, -118.2, new THREE.Vector3(1.5, 12.5, -121.5));
      this._addWashoutEdgeMarkers(3.6, -120.6, 1.15);
      this._addWashoutEdgeMarkers(-0.6, -122.4, 1.15);

      // Mid-Detour Breather Bench at (-13.5, -128.5)
      this._placeCairnAtTerrain(-15.8, -127.8, true);
      this._placeSignpostAtTerrain(-14.2, -134.5, new THREE.Vector3(-1.0, 16.8, -145.8));

      // Broken Hillside Timber Boardwalk (auto-grounded pilings, one collapsed bay ~3.5m jump!)
      this._addBoxPlatform(new THREE.Vector3(-5.6, 16.55, -143.3), 3.0, 0.45, 5.8, -1.04, 'wood');
      this._addBoxPlatform(new THREE.Vector3(3.4, 17.45, -148.0), 3.0, 0.45, 5.8, -1.04, 'wood');

      // Final Rocky Cleft at (16.2, -151.6) (~3.8m jump rejoining the intact crest trail!)
      this._addWashoutEdgeMarkers(13.6, -151.3, 1.44);
      this._addWashoutEdgeMarkers(18.8, -151.9, 1.44);
      this._placeCairnAtTerrain(23.5, -150.2, false);
    }

    // =========================================================================
    // STAGE 8 (4:30-5:00): TRAIL EMERGING FROM ENCLOSED WOODLAND (Mountain reveal)
    // =========================================================================
    _buildBeat6MountainReveal() {
      const y = 19.0;
      const campCenter = new THREE.Vector3(45.5, y, -152.0);

      // Stone overlook terrace right at the Eastern cliff rim (x = 55.6, sheer drop past x = 58.2!)
      this._addBoxPlatform(new THREE.Vector3(55.4, y + 0.1, -152.0), 4.2, 'auto', 9.4, 0, 'stone');

      // Rustic Wooden Lookout Railing & Bench facing East-Northeast toward the revealed Mountain!
      const railGroup = new THREE.Group();
      railGroup.position.set(57.2, y + 0.1, -152.0);
      for (const rz of [-3.6, -1.2, 1.2, 3.6]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 1.15, 6), this.matDarkWood);
        post.position.set(0, 0.57, rz);
        post.castShadow = true;
        railGroup.add(post);
      }
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 7.6), this.matWood);
      topRail.position.set(0, 1.08, 0);
      topRail.castShadow = true;
      const midRail = topRail.clone();
      midRail.position.y = 0.62;
      railGroup.add(topRail, midRail);
      this.scene.add(railGroup);
      this._staticRoots.push(railGroup);

      this.wallColliders.push({
        type: 'box',
        cx: 57.2,
        cz: -152.0,
        halfW: 0.16,
        halfD: 3.85,
        rotY: 0,
        minY: y,
        maxY: y + 1.4,
      });

      // Natural rocky outcrop boulders flanking BOTH ends of the lookout railing (seals the rim organically!)
      for (const sz of [-5.8, 5.8]) {
        const outcrop = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6, 0), this.matCliffRock);
        outcrop.scale.set(1.2, 1.1, 1.25);
        outcrop.position.set(56.4, y + 1.4, -152.0 + sz);
        outcrop.castShadow = true;
        outcrop.receiveShadow = true;
        this.scene.add(outcrop);
        this.cameraOccluders.push(outcrop);
        this.wallColliders.push({
          type: 'cylinder',
          cx: 56.4,
          cz: -152.0 + sz,
          radius: 2.7,
          minY: y - 1.0,
          maxY: y + 4.5,
        });
      }

      this._addBench(new THREE.Vector3(55.0, y + 0.1, -152.0), 0);

      const blossomTree = this.world.createBroadleafTree(0.95, true);
      blossomTree.position.set(38.0, y - 0.1, -157.5);
      this.scene.add(blossomTree);
      this.wallColliders.push({
        type: 'cylinder',
        cx: 38.0,
        cz: -157.5,
        radius: 0.55,
        minY: y - 0.5,
        maxY: y + 4.4,
      });

      this._addPennantLine(new THREE.Vector3(38.5, y, -146.0), new THREE.Vector3(49.5, y, -146.0), 3.0);

      this._placeCairnAtTerrain(51.2, -157.2, true);
      this._placeSignpostAtTerrain(50.8, -145.5, new THREE.Vector3(64, y, -140));

      const campFlowers = [
        [40.5, -147.5, 0xef6c84],
        [52.0, -148.2, 0xf2b84b],
        [49.0, -157.5, 0xf28c5c],
      ];
      for (const [fx, fz, col] of campFlowers) {
        const fl = this.world.createFlowerCluster(col, 1.1);
        fl.position.set(fx, y - 0.04, fz);
        this.scene.add(fl);
      }

      this._addCampsiteFurnishings({
        id: 1,
        name: 'Woodland Camp',
        elevationLabel: 'First Ridge',
        pos: campCenter,
        tentOffset: new THREE.Vector3(-4.0, 0, -4.4),
        tentRot: 0.45,
        tentMat: this.matTentWarm,
        fireOffset: new THREE.Vector3(-0.5, 0, -1.0),
        noteOffset: new THREE.Vector3(3.4, 0, -3.2),
        spawnPos: new THREE.Vector3(39.0, y + 0.08, -152.0),
        triggerRadius: 11.5,
        note: {
          title: 'First Sight of the Peak',
          body:
            'There it is. All morning through the foothills you could barely see past the pines, and then the ridge opens and the whole mountain stands right across the valley.\n\nFrom here the trail dips deeper into the woods toward the lower bridge and the canyon beyond. Rest by the fire as long as you like—the mountain is not going anywhere.',
          signature: '- Arlo',
        },
      });
    }

    update(dt, time, playerPos) {
      for (const cf of this.campFlames) {
        const flicker = Math.sin(time * 9.5 + cf.phase) * 0.14 + Math.sin(time * 16 + cf.phase * 2) * 0.08;
        cf.flame.scale.set(1 + flicker * 0.25, 1 + flicker * 0.45, 1 + flicker * 0.25);
        cf.innerFlame.scale.set(1 - flicker * 0.15, 1 + flicker * 0.35, 1 - flicker * 0.15);
      }

      if (playerPos && this.virtualLights.length > 0) {
        const best = [null, null, null];
        const bestD2 = [Infinity, Infinity, Infinity];
        for (let i = 0; i < this.virtualLights.length; i++) {
          const vl = this.virtualLights[i];
          const dx = vl.pos.x - playerPos.x;
          const dy = vl.pos.y - playerPos.y;
          const dz = vl.pos.z - playerPos.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < bestD2[2]) {
            if (d2 < bestD2[0]) {
              bestD2[2] = bestD2[1]; best[2] = best[1];
              bestD2[1] = bestD2[0]; best[1] = best[0];
              bestD2[0] = d2; best[0] = vl;
            } else if (d2 < bestD2[1]) {
              bestD2[2] = bestD2[1]; best[2] = best[1];
              bestD2[1] = d2; best[1] = vl;
            } else {
              bestD2[2] = d2; best[2] = vl;
            }
          }
        }
        for (let i = 0; i < this.activeLightPool.length; i++) {
          const pl = this.activeLightPool[i];
          const vl = best[i];
          if (vl && bestD2[i] < 1600) {
            pl.position.copy(vl.pos);
            pl.color.copy(vl.color);
            pl.distance = vl.distance;
            pl.decay = vl.decay;
            const flk =
              vl.flickerPhase !== null
                ? Math.sin(time * 9.5 + vl.flickerPhase) * 0.14 + Math.sin(time * 16 + vl.flickerPhase * 2) * 0.08
                : 0;
            const dist = Math.sqrt(bestD2[i]);
            const fade = dist > 30 ? Math.max(0, 1 - (dist - 30) / 10) : 1;
            pl.intensity = (vl.baseIntensity + flk) * fade;
          } else {
            pl.intensity = 0;
          }
        }
      }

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

      for (const p of this.pennants) {
        p.mesh.rotation.z = Math.sin(time * 4.2 + p.phase) * 0.22;
      }

      for (const lp of this.lightPools) {
        const pulse = 1 + Math.sin(time * 4.8 + lp.phase) * 0.08;
        lp.poolMat.opacity = lp.basePoolOpacity * pulse;
        lp.beamMat.opacity = lp.baseBeamOpacity * pulse;
      }
    }
  }

  window.QuietAscent.Phase1Level = Phase1Level;
})();

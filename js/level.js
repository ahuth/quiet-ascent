// Phase 1 Level Design:
// Base Camp (Pinehead Trailhead) -> Level 1 (Forest Grotto) -> Camp 1 (Mosslight Hollow)
// -> Level 2 (High Ravine: Crouch Arch + Long Jumps + Sunburst Cleft) -> Camp 2 (Cloudbreak Overlook / The Reveal)
(function () {
  window.QuietAscent = window.QuietAscent || {};

  class Phase1Level {
    constructor(scene, world, textures) {
      this.scene = scene;
      this.world = world;
      this.textures = textures;

      this.platforms = [];
      this.placedProps = []; // Grounded props tracked for invariant validation
      this.wallColliders = []; // Horizontal + low-ceiling colliders (supports crouching underneath!)
      this.cameraOccluders = [];
      this.campsites = [];
      this.interactables = [];
      this.fireParticles = [];
      this.noteSparkles = [];
      this.lightPools = [];
      this.chimneySmoke = [];
      this.campFlames = [];
      this.pennants = [];

      // Virtual PointLights + 3-light active GPU pool (cuts per-pixel PBR light loop from 12 -> 3 = 4x faster shading!)
      this.virtualLights = [];
      this.activeLightPool = [];
      for (let i = 0; i < 3; i++) {
        const pl = new THREE.PointLight(0xffb85c, 0, 12, 1.5);
        this.scene.add(pl);
        this.activeLightPool.push(pl);
      }

      // Batched static rim grass tufts & wooden plank seams -> 2 InstancedMeshes instead of ~470 draw calls!
      this._grassBlades = [];
      this._plankSeamMatrices = [];
      this._staticRoots = [];

      // Shared particle & pennant geometries/materials to minimize GPU buffer + shader switches
      this._sharedEmberGeo = new THREE.DodecahedronGeometry(0.11, 0);
      this._sharedSmokeGeo = new THREE.DodecahedronGeometry(0.32, 0);
      this._sharedMoteGeo = new THREE.OctahedronGeometry(0.055, 0);
      this._sharedPennantGeo = new THREE.ConeGeometry(0.18, 0.42, 3);
      this._sharedPennantMats = [0xef6c7e, 0xf5b95b, 0x4ca69a, 0xfff3de, 0x5c8fc4].map(
        (c) => new THREE.MeshToonMaterial({ color: c, side: THREE.DoubleSide, gradientMap: this.textures ? this.textures.toonRampSoft : null })
      );

      this._initMaterials();
      this._buildBaseCamp();
      this._buildLevel1Grotto();
      this._buildCamp1Mosslight();
      this._buildLevel2Ravine();
      this._buildCamp2CedarCrest();
      this._buildLevel3HighCrags();
      this._buildSunburstCleft();
      this._buildCamp3CloudbreakOverlook();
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
          for (let i = 0; i < filtered.length; i++) {
            inst.setMatrixAt(i, filtered[i].matrix);
          }
          inst.instanceMatrix.needsUpdate = true;
          inst.matrixAutoUpdate = false;
          inst.updateMatrix();
          this.scene.add(inst);
        }
      }
      if (this._plankSeamMatrices.length > 0) {
        const seamGeo = new THREE.BoxGeometry(1, 0.02, 0.05);
        const inst = new THREE.InstancedMesh(seamGeo, this.matDarkWood, this._plankSeamMatrices.length);
        for (let i = 0; i < this._plankSeamMatrices.length; i++) {
          inst.setMatrixAt(i, this._plankSeamMatrices[i]);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.matrixAutoUpdate = false;
        inst.updateMatrix();
        this.scene.add(inst);
      }
    }

    _initMaterials() {
      const ramp = this.textures ? this.textures.toonRamp : null;
      const rampSoft = this.textures ? this.textures.toonRampSoft : null;

      // Crisp untextured Wind Waker HD palette: clean stepped light bands, zero blurry textures!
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
      // Metallic wrought iron keeps crisp sky IBL sheen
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

      // Procedural soft warm golden light-pool texture projected onto the ground under key lanterns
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

      // Warm parchment fallback while SVG rasterizes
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

        // Make the 3D board version richer & bolder so it reads clearly from walking distance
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
          if (p.getAttribute('stroke') === '#c8b796') {
            p.setAttribute('stroke', '#9e8964');
          }
          if (p.getAttribute('fill') === '#9ba9b5') {
            p.setAttribute('fill', '#667787');
          }
        });
        clone.querySelectorAll('circle').forEach((c) => {
          const r = parseFloat(c.getAttribute('r'));
          if (!Number.isNaN(r) && r > 0 && r < 14) {
            c.setAttribute('r', String(r * 1.35));
          }
        });
        clone.querySelectorAll('text').forEach((t) => {
          t.setAttribute('font-weight', '700');
          const fill = t.getAttribute('fill');
          if (fill === '#6e5e4f' || fill === '#6d6456' || fill === '#7d6d59' || fill === '#6f7c88') {
            t.setAttribute('fill', '#3f342a');
          }
        });

        const svgMarkup = new XMLSerializer().serializeToString(clone);
        const img = new Image();
        img.onload = () => {
          ctx.clearRect(0, 0, w, h);
          ctx.save();
          if ('filter' in ctx) {
            ctx.filter = 'contrast(1.22) saturate(1.28) brightness(0.95)';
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

    // Projects a soft glowing warm pool onto the ground + gentle volumetric light cone from a lantern
    _addProjectedLanternLight(parentGroup, lanternX, lanternY, lanternZ, radius = 2.4, beamOpacity = 0.12) {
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
    // CLEAN PLATFORM BUILDERS (Uncluttered tops, crisp overhanging turf rims!)
    // =========================================================================

    _addRimGrassTufts(worldPos, radius, count = 7) {
      // Queue sparse perimeter grass blades into a single InstancedMesh (cuts ~350 draw calls -> 1!)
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

    // Keep the rounded landing nose, but carry the turf back into the
    // canyon wall. The second collider makes the whole shelf walkable.
    _addShelf(pos, radius, wallX, depth, blossomAngle) {
      const reach = Math.abs(wallX - pos.x);
      const group = new THREE.Group();
      group.position.copy(pos);
      group.rotation.y = wallX < pos.x ? 0 : Math.PI;
      const outline = new THREE.Shape();
      outline.moveTo(-reach, -radius);
      outline.lineTo(0, -radius);
      outline.absarc(0, 0, radius, -Math.PI / 2, Math.PI / 2, false);
      outline.lineTo(-reach, radius);
      outline.closePath();
      const layer = (top, thickness, material, stone) => {
        const geo = new THREE.ExtrudeGeometry(outline, {
          depth: thickness, bevelEnabled: false, curveSegments: 6,
        });
        geo.rotateX(-Math.PI / 2);
        geo.translate(0, top - thickness, 0);
        if (stone) {
          // Taper the rock underside smoothly back into the cliff wall so shelves read as solid rock buttresses from below.
          const v = geo.attributes.position;
          for (let i = 0; i < v.count; i++) {
            const t = THREE.MathUtils.clamp((top - v.getY(i)) / thickness, 0, 1);
            const x = v.getX(i);
            const pullBack = Math.pow(t, 1.35) * 0.88;
            v.setX(i, THREE.MathUtils.lerp(x, -reach, pullBack));
            v.setZ(i, v.getZ(i) * (0.97 - t * 0.28));
          }
          geo.computeVertexNormals();
        }
        const mesh = new THREE.Mesh(geo, material);
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh);
        this.cameraOccluders.push(mesh);
      };
      layer(0, 0.32, this.matGrassTop, false);
      layer(-0.32, depth - 0.32, this.matCliffRock, true);
      if (blossomAngle !== undefined) {
        const accent = this._createBlossomAccent(0.85);
        const side = Math.sign(pos.x - wallX);
        accent.position.set(side * Math.cos(blossomAngle) * radius * 0.78, 0,
          side * Math.sin(blossomAngle) * radius * 0.78);
        group.add(accent);
      }
      this._addRimGrassTufts(pos, radius, 6);
      this.scene.add(group);
      this._staticRoots.push(group);
      const base = {
        mesh: group,
        topY: pos.y,
        height: depth,
        surface: 'grass',
        support: { kind: 'shelf', wallX, bottomY: pos.y - depth },
      };
      const nose = { ...base, type: 'cylinder', position: pos.clone(), radius };
      this.platforms.push(
        nose,
        { ...base, type: 'box', position: new THREE.Vector3((pos.x + wallX) / 2, pos.y, pos.z),
          halfW: reach / 2, halfD: radius, rotationY: 0 }
      );
      return nose;
    }

    _addCedarStump(pos, radius, height) {
      const group = new THREE.Group();
      group.position.copy(pos);
      const bark = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.12, height, 16), this.world.matBark);
      bark.position.y = -height / 2;
      bark.castShadow = bark.receiveShadow = true;
      group.add(bark);
      this.cameraOccluders.push(bark);
      // A single cut face with uneven growth rings and a dark bark rim.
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
        height,
        surface: 'wood',
        support: { kind: 'bedrock', bottomY: pos.y - height },
      };
      this.platforms.push(plat);
      return plat;
    }

    // Two hewn half-trunks share a flat walking surface and rest on the banks.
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
      return plat;
    }

    // Braced timber towers for the high crossing. Keep the bay open below
    // the waterline and batch all the joinery into a single draw per tower.
    _addTrestle(pos, width, length, angle, takeoff = false) {
      const deck = this._addBoxPlatform(pos, width, 0.48, length, angle, 'wood', { longJumpCue: takeoff });
      const beams = [];
      const axis = new THREE.Vector3(0, 1, 0);
      const beam = (a, b, size) => {
        const delta = b.clone().sub(a);
        const scale = new THREE.Vector3(size, delta.length(), size);
        const rotation = new THREE.Quaternion().setFromUnitVectors(axis, delta.normalize());
        beams.push(new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), rotation, scale));
      };
      const top = -deck.height;
      const bottom = -pos.y - 5;
      const bays = Math.ceil((pos.y - deck.height) / 4);
      const corners = [];
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const foot = new THREE.Vector3(sx * (width / 2 - 0.45), bottom, sz * (length / 2 - 0.9));
        corners.push(foot);
        beam(foot, foot.clone().setY(top), 0.34);
        const base = foot.clone().applyAxisAngle(axis, angle).add(pos);
        this.wallColliders.push({ type: 'cylinder', cx: base.x, cz: base.z, radius: 0.2,
          minY: base.y, maxY: pos.y + top });
      }
      for (let i = 0; i < 4; i++) {
        const a = corners[i], b = corners[(i + 1) % 4];
        for (let j = 0; j < bays; j++) {
          const low = -pos.y + (pos.y + top) * j / bays;
          const high = -pos.y + (pos.y + top) * (j + 1) / bays;
          beam(a.clone().setY(high - 0.12), b.clone().setY(high - 0.12), 0.25);
          beam(a.clone().setY(j % 2 ? high : low), b.clone().setY(j % 2 ? low : high), 0.16);
        }
      }
      const frame = new THREE.InstancedMesh(new THREE.BoxGeometry(), this.matDarkWood, beams.length);
      beams.forEach((matrix, i) => frame.setMatrixAt(i, matrix));
      frame.castShadow = frame.receiveShadow = true;
      deck.mesh.add(frame);
      deck.support = { kind: 'trestle', bottomY: pos.y + bottom };
      return deck;
    }

    _addGrassPlatform(pos, radius, height = 'auto', options = {}) {
      const resolvedHeight =
        height === 'auto'
          ? window.QuietAscent.Placement.computeBedrockDepth(this.world, pos.x, pos.z, pos.y, { minDepth: 2.5 })
          : height;
      const group = new THREE.Group();
      group.position.copy(pos);

      // Broad outcrops and camps flare into bedrock. Keep narrow isolated
      // pinnacles only where the approach needs clearance on every side.
      const shaftH = Math.max(0.2, resolvedHeight - 0.36);
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.94, radius * (radius >= 3.5 ? 1.04 : 0.84), shaftH, 10),
        this.matCliffRock
      );
      shaft.position.y = -shaftH / 2 - 0.36;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      group.add(shaft);

      // Clean, thick overhanging grass turf cap!
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 1.02, radius * 0.97, 0.36, 14),
        this.matGrassTop
      );
      cap.position.y = -0.18;
      cap.castShadow = true;
      cap.receiveShadow = true;
      group.add(cap);
      this.cameraOccluders.push(shaft, cap);

      // Subtle rim grass tufts ONLY along perimeter (batched into 1 InstancedMesh!)
      if (options.tufts !== false) {
        this._addRimGrassTufts(pos, radius, Math.min(9, Math.max(4, Math.round(radius * 2))));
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
      this._staticRoots.push(group);

      const plat = {
        type: 'cylinder',
        mesh: group,
        position: pos.clone(),
        radius: radius,
        topY: pos.y,
        height: resolvedHeight,
        surface: 'grass',
        support: {
          kind: options.floating ? 'floating' : options.support || 'bedrock',
          bottomY: pos.y - resolvedHeight,
        },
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
          new THREE.BoxGeometry(width * 0.985, rockH, depth * 0.985),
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

        // Subtle plank grooves batched into 1 InstancedMesh (cuts ~120 draw calls -> 1!)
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
      this._staticRoots.push(group);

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
        support: {
          kind: options.floating ? 'floating' : options.support || (style === 'wood' ? 'unanchored' : 'bedrock'),
          bottomY: pos.y - height,
        },
      };
      this.platforms.push(plat);
      return plat;
    }

    // Ground wooden bridges, boardwalks & cliff catwalks with believable timber architecture:
    // vertical trestle pilings, X-bracing, end rock-wall braces, and/or cantilevered cliff brackets!
    _addTimberSupports(plat, opts = {}) {
      const { cliffBracketSide = 0, cliffReach = 6.5, endStruts = false } = opts;
      const dropHeight =
        opts.dropHeight === 'auto'
          ? window.QuietAscent.Placement.computeBedrockDepth(
              this.world,
              plat.position.x,
              plat.position.z,
              plat.topY - plat.height,
              { minDepth: 1.5 }
            )
          : opts.dropHeight !== undefined
            ? opts.dropHeight
            : 6;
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
            cliffBracketSide * (cliffReach * 0.32),
            deckBottom - kneeDropY * 0.5,
            zOff
          );
          knee.rotation.z = -cliffBracketSide * kneeAngle;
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
      this._staticRoots.push(g);
      plat.support = {
        kind: dropHeight > 0 ? 'trestle' : cliffBracketSide !== 0 ? 'cantilever' : endStruts ? 'span' : 'unanchored',
        bottomY: dropHeight > 0 ? plat.topY - plat.height - dropHeight : plat.topY - plat.height,
        cliffBracketSide,
        endStruts,
      };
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

      // Pointed arrowhead tip at +Z local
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

    // Anchor a signpost in local platform coordinates and optionally auto-aim it at a target platform/point.
    _placeSignpostOn(platform, spec, targetOrYaw) {
      const P = window.QuietAscent.Placement;
      const pos = P.pointOnPlatform(platform, spec);
      const yaw = typeof targetOrYaw === 'number' ? targetOrYaw : P.yawTowards(pos, targetOrYaw);
      this._addSignpost(pos, yaw, platform);
    }

    // Stacked trail cairn with a vivid coral ribbon tied around it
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

      // Coral trail ribbon tied around the cairn's waist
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

    // Anchor a trail cairn in local platform coordinates.
    _placeCairnOn(platform, spec, withBird = false) {
      const pos = window.QuietAscent.Placement.pointOnPlatform(platform, spec);
      this._addCairn(pos, withBird, platform);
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
          new THREE.MeshToonMaterial({ color: 0x241d1a, gradientMap: this.textures ? this.textures.toonRamp : null })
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

      // Warm glowing coal bed + subtle radial firelight spill on the earth around the stone ring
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

      // Solid collider for campfire ring so Ada walks cleanly around the flames
      this.wallColliders.push({
        type: 'cylinder',
        cx: pos.x + fireOffset.x,
        cz: pos.z + fireOffset.z,
        radius: 0.62,
        minY: pos.y,
        maxY: pos.y + 0.85,
      });

      // Rising campfire embers (shared geometry!)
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
        noteStand.add(lanternCap, lanternGlow);

        const lanternWorldPos = pos.clone().add(noteOffset).add(new THREE.Vector3(0, 1.45, 0));
        this._registerVirtualLight(lanternWorldPos, 0xffcf6e, 1.45, 8.5, 1.4, null);

        // Projected glowing ground pool + gentle volumetric light shaft right under the letter lantern!
        this._addProjectedLanternLight(noteStand, 0, 1.56, 0.06, 2.35);

        // Fluttering vivid coral trail-ribbon tied to the top of the post (movement + color draws the eye!)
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
          promptText: 'Read Letter',
          radius: 3.0,
        };
        this.interactables.push(interactable);

        // Subtle sunlit golden motes drifting lazily upward over unread letters (shared geometry!)
        const noteWorld = pos.clone().add(noteOffset);
        for (let s = 0; s < 4; s++) {
          const mote = new THREE.Mesh(
            this._sharedMoteGeo,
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

    // =========================================================================
    // 0. BASE CAMP — PINEHEAD TRAILHEAD (Buildings + Trail Map + Archway!)
    // =========================================================================
    _buildBaseCamp() {
      const basePos = new THREE.Vector3(0, 0, 94);

      // --- Building 1: Pinehead Ranger Lodge / Cabin at (-8.6, 0, 98.0) ---
      const cabin = new THREE.Group();
      cabin.position.set(-8.6, 0, 98.0);
      cabin.rotation.y = 0.48;

      // Stone foundation
      const found = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.6, 4.4), this.matCliffRock);
      found.position.y = 0.3;
      found.castShadow = true;
      found.receiveShadow = true;
      cabin.add(found);

      // Timber walls + corner structural posts & eaves trim for grounded chalet architecture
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

      // Soft ambient occlusion ground contact shadow rooting the cabin into the meadow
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

      // Pitched warm terracotta shingle roof
      const roofGeo = new THREE.ConeGeometry(4.25, 2.25, 4);
      roofGeo.rotateY(Math.PI / 4);
      const roof = new THREE.Mesh(roofGeo, this.matRoof);
      roof.scale.set(1.06, 1.0, 0.88);
      roof.position.y = 4.35;
      roof.castShadow = true;
      cabin.add(roof);

      // Stone chimney with overhanging cap + animated smoke
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.78, 2.6, 0.78), this.matCarvedStone);
      chimney.position.set(-1.5, 4.4, -0.7);
      chimney.castShadow = true;
      const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.14, 0.96), this.matDarkRock);
      chimneyCap.position.set(-1.5, 5.74, -0.7);
      cabin.add(chimney, chimneyCap);

      // Cozy front door + paned glowing warm windows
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
      this._staticRoots.push(cabin);

      // Chimney smoke puffs rising above the cabin (shared geometry!)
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
        cx: -8.6,
        cz: 98.0,
        halfW: 2.9,
        halfD: 2.4,
        rotY: 0.48,
        minY: -1,
        maxY: 6.5,
      });

      // --- Building 2: Climber's Gear Shed at (8.4, 0, 97.0) ---
      const shed = new THREE.Group();
      shed.position.set(8.4, 0, 97.0);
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
        cx: 8.4,
        cz: 97.0,
        halfW: 2.15,
        halfD: 1.75,
        rotY: -0.52,
        minY: -1,
        maxY: 4.0,
      });

      // --- Interactive Trail Map Kiosk at (-3.6, 0, 88.0) ---
      const mapPos = new THREE.Vector3(-3.6, 0, 88.0);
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

      const mapFrontMat = new THREE.MeshBasicMaterial({
        color: 0xe6dccb,
        map: this.trailMapTex,
      });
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

      // Overhanging brass lantern in front of the Trail Map + projected golden light pool on the grass!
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

      // Fluttering coral trail streamer on the Trail Map post so it draws the eye immediately from Base Camp spawn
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
        radius: 3.1,
      });

      // --- Timber Trailhead Archway at (0, 0, 81.5) framing the long curving forest walk into the Grotto! ---
      const archGroup = new THREE.Group();
      archGroup.position.set(0, 0, 81.5);
      for (const sx of [-2.7, 2.7]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 4.3, 7), this.matDarkWood);
        pillar.position.set(sx, 2.15, 0);
        pillar.castShadow = true;
        archGroup.add(pillar);
        this.wallColliders.push({
          type: 'cylinder',
          cx: sx,
          cz: 81.5,
          radius: 0.32,
          minY: -1,
          maxY: 4.5,
        });
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.38, 0.42), this.matDarkWood);
      beam.position.set(0, 4.2, 0);
      beam.castShadow = true;
      archGroup.add(beam);

      // Warm hanging lantern on right pillar guiding the eye right through the arch!
      const archLantern = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.32, 6), this.matAmberGlow);
      archLantern.position.set(2.3, 3.25, 0);
      archGroup.add(archLantern);
      this._registerVirtualLight(new THREE.Vector3(2.3, 3.2, 81.5), 0xffcb78, 0.95, 10, 1.5, null);

      this.scene.add(archGroup);
      this._staticRoots.push(archGroup);
      this._addPennantLine(new THREE.Vector3(-2.6, 1.2, 81.5), new THREE.Vector3(2.6, 1.2, 81.5), 2.7);

      // Cozy oversized foreground flowers around Base Camp's edges
      const flowerSpots = [
        [-4.8, 85.2, 0xef6c84],
        [4.9, 84.8, 0xf28c5c],
        [5.8, 93.5, 0xef6c84],
        [-6.0, 92.0, 0xf2b84b],
      ];
      for (const [fx, fz, col] of flowerSpots) {
        const fl = this.world.createFlowerCluster(col, 1.15);
        fl.position.set(fx, 0, fz);
        this.scene.add(fl);
      }

      // Cozy Base Campfire (no Arlo letter at Base Camp)
      this._addCampsiteFurnishings({
        id: 0,
        name: 'Pinehead Base Camp',
        elevationLabel: 'Trailhead',
        pos: basePos,
        tentOffset: null,
        fireOffset: new THREE.Vector3(2.6, 0, -2.5),
        noteOffset: null,
        spawnPos: new THREE.Vector3(0, 0.08, 97.5),
        triggerRadius: 8.8,
        note: null,
      });
    }

    // =========================================================================
    // 1. LEVEL 1: THE FOREST GROTTO (~40m winding forest stroll -> Brook -> Meadow Walk -> Steps -> Waterfall Promenade!)
    // =========================================================================
    _buildLevel1Grotto() {
      // Long, peaceful curving forest trail (~40m / ~5.5s walk!) winding from the Archway down to the turquoise brook
      const walkA = this._addBoxPlatform(new THREE.Vector3(0, 0.08, 75.5), 4.4, 0.55, 12.2, 0, 'wood');
      this._addTimberSupports(walkA, { dropHeight: 2.0 });

      const walkB = this._addBoxPlatform(new THREE.Vector3(-2.5, 0.22, 63.8), 4.4, 0.55, 12.4, -0.4, 'wood');
      this._addTimberSupports(walkB, { dropHeight: 2.2 });

      // Mid-trail Forest Glade Clearing with a blossom landmark & perched bird
      const gladePlat = this._addGrassPlatform(new THREE.Vector3(-5.2, 0.2, 55.6), 4.6, 3.6, { blossomAngle: 2.2, blossomScale: 1.05 });
      const walkC = this._addBoxPlatform(new THREE.Vector3(-2.4, 0.24, 47.4), 4.4, 0.55, 13.4, 0.36, 'wood');
      this._addTimberSupports(walkC, { dropHeight: 3.6 });
      this._placeCairnOn(gladePlat, { angle: Math.PI + 0.24, rFrac: 0.54 }, true);
      this._placeSignpostOn(gladePlat, { angle: -0.9, rFrac: 0.77 }, walkC);

      // Two mossy banks and the stump of a cut cedar
      const firstBank = this._addGrassPlatform(new THREE.Vector3(0.0, 0.42, 37.0), 2.5, 4.4, { blossomAngle: 0.7 });
      this._placeSignpostOn(walkC, { u: 0.8, v: -0.9 }, firstBank);
      this._addCedarStump(new THREE.Vector3(-3.2, 0.9, 31.6), 2.4, 4.8);
      this.world.spawnBird(new THREE.Vector3(-4.1, 0.93, 32.3));

      this._addGrassPlatform(new THREE.Vector3(1.4, 1.4, 26.6), 2.4, 5.2, { blossomAngle: -0.6 });

      this._addLogCrossing(new THREE.Vector3(3.8, 1.7, 20.6), 2.5, 8.5, -0.38);

      // Scenic 20m Mossy Meadow Trail stretching along the east bank before the Carved Stone Steps!
      this._addGrassPlatform(new THREE.Vector3(7.2, 2.0, 14.4), 4.6, 6.4, { blossomAngle: 0.5, blossomScale: 1.0 });
      const meadowTrail = this._addBoxPlatform(new THREE.Vector3(9.0, 2.15, 7.8), 4.0, 6.6, 8.8, 0.22, 'grass');
      const stairApproach = this._addGrassPlatform(new THREE.Vector3(6.8, 2.3, 1.8), 4.2, 6.8, { blossomAngle: -0.6 });

      // Three crisp Carved Stone Stair Monoliths climbing West along z = 1.6
      const stair1 = this._addBoxPlatform(new THREE.Vector3(1.4, 3.4, 1.6), 3.2, 6.2, 2.8, 0.08, 'stone');
      this._placeCairnOn(stairApproach, { angle: -0.67, rFrac: 0.61 }, true);
      this._placeSignpostOn(stairApproach, { angle: -2.47, rFrac: 0.61 }, stair1);
      this._addBoxPlatform(new THREE.Vector3(-3.0, 4.7, 1.4), 3.2, 7.6, 2.8, 0.06, 'stone');
      this._addBoxPlatform(new THREE.Vector3(-7.6, 6.1, 1.2), 3.2, 9.0, 3.0, 0.05, 'stone');

      const slabBlossom = this._createBlossomAccent(0.9);
      slabBlossom.position.set(-8.8, 6.1, 0.0);
      this.scene.add(slabBlossom);

      // Scenic 18m Waterfall Overlook & Timber Promenade right beside the cascading Waterfall!
      this._addGrassPlatform(new THREE.Vector3(-12.2, 7.5, -2.8), 4.4, 10.2, { blossomAngle: 2.3, blossomScale: 1.05 });
      const wfPromenade = this._addBoxPlatform(new THREE.Vector3(-13.2, 7.65, -10.0), 3.2, 0.44, 9.4, -0.14, 'wood');
      this._addTimberSupports(wfPromenade, { dropHeight: 0, cliffBracketSide: -1, cliffReach: 11.0 });

      // Grotto cliff shelf turning East toward Campsite 1
      const archLedgePos = new THREE.Vector3(-11.2, 8.9, -17.0);
      const turnShelf = this._addShelf(archLedgePos, 3.0, -26, 6, -0.6);
      this._placeSignpostOn(wfPromenade, { u: -0.9, v: -0.74 }, turnShelf);

      // Final clean stone pillar stepping up into Campsite 1
      this._addGrassPlatform(new THREE.Vector3(-6.8, 9.8, -20.0), 2.5, 13.0, { blossomAngle: -0.9 });
      return meadowTrail;
    }

    // =========================================================================
    // CAMPSITE 1: MOSSLIGHT HOLLOW
    // =========================================================================
    _buildCamp1Mosslight() {
      const camp1Pos = new THREE.Vector3(-1.0, 10.7, -21.5);
      const camp1Plat = this._addGrassPlatform(camp1Pos, 6.2, 15.0, { tufts: true });

      const blossomTree = this.world.createBroadleafTree(0.85, true);
      blossomTree.position.set(3.2, 10.7, -20.2);
      this.scene.add(blossomTree);
      this.wallColliders.push({
        type: 'cylinder',
        cx: 3.2,
        cz: -20.2,
        radius: 0.55,
        minY: 10.7,
        maxY: 14.7,
      });

      this._placeCairnOn(camp1Plat, { angle: -2.86, rFrac: 0.64 }, true);
      this._placeSignpostOn(camp1Plat, { angle: -2.04, rFrac: 0.85 }, new THREE.Vector3(-2.8, 10.85, -32.2));

      this._addCampsiteFurnishings({
        id: 1,
        name: 'Camp 1: Mosslight Hollow',
        elevationLabel: 'Mid-Grotto',
        pos: camp1Pos,
        tentOffset: new THREE.Vector3(2.0, 0, -2.4),
        tentRot: -0.65,
        tentMat: this.matTentWarm,
        fireOffset: new THREE.Vector3(-0.6, 0, -0.4),
        noteOffset: new THREE.Vector3(-2.5, 0, -1.8),
        spawnPos: new THREE.Vector3(-2.0, 10.78, -19.2),
        triggerRadius: 6.4,
        note: {
          title: 'A Note Under the Lantern',
          body:
            'The old survey bridges still hold, and if you crouch to dive in the deep bends of the stream you can spot blue stones glowing on the riverbed. Past this camp a fallen cedar blocks the path, so press {SLIDE_BTN} while running to slide under it. At the coral-marked gaps, jump straight out of a slide or running crouch to clear the drop.',
          signature: '- Arlo',
        },
      });
    }

    // =========================================================================
    // 2. LEVEL 2: THE HIGH RAVINE (Long Ravine Bridge -> Fallen Cedar Trail -> Switchbacks & Cliffside Catwalk)
    // =========================================================================
    _buildLevel2Ravine() {
      // 1. Long 12.6m Scenic Ravine Crossing Bridge out of Camp 1
      const l2EntryBridge = this._addBoxPlatform(new THREE.Vector3(-1.3, 10.85, -32.2), 2.8, 0.44, 12.6, 0.05, 'wood');
      this._addTimberSupports(l2EntryBridge, { dropHeight: 16.0, endStruts: true });

      // 2. Long 14.4m Fallen Cedar Trail Terrace (ample runway past the fallen trunk to chain or line up Long Jump #1!)
      const cedarPlatPos = new THREE.Vector3(-1.6, 11.05, -44.8);
      this._addBoxPlatform(cedarPlatPos, 3.8, 16.0, 14.4, 0, 'grass', { longJumpCue: true });

      // Massive mossy Fallen Cedar Trunk spanning across z = -41.6 with 1.02m slide clearance (leaving ~10.4m runway past it!)
      const trunkZ = -41.6;
      const trunkY = 11.05 + 1.02 + 0.55;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 4.4, 9), this.world.matBark);
      trunk.rotation.z = Math.PI / 2;
      trunk.position.set(-1.6, trunkY, trunkZ);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      this.scene.add(trunk);

      const trunkMoss = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.18, 0.65), this.matGrassTop);
      trunkMoss.position.set(-1.6, trunkY + 0.54, trunkZ);
      this.scene.add(trunkMoss);

      for (const sx of [-1, 1]) {
        const abutment = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8, 0), this.matCliffRock);
        abutment.position.set(-1.6 + sx * 1.75, 11.05 + 0.75, trunkZ);
        abutment.castShadow = true;
        this.scene.add(abutment);
        this.wallColliders.push({
          type: 'cylinder',
          cx: -1.6 + sx * 1.75,
          cz: trunkZ,
          radius: 0.75,
          minY: 10.6,
          maxY: 14.2,
        });
      }

      this.wallColliders.push({
        type: 'box',
        cx: -1.6,
        cz: trunkZ,
        halfW: 2.0,
        halfD: 0.58,
        rotY: 0,
        minY: 11.05 + 1.02,
        maxY: 11.05 + 2.6,
      });

      // 3. Long Jump #1 Landing Terrace (edge-to-edge gap = 4.8m, dy = +0.2m, 100% unobstructed sightline!)
      const lj1Landing = this._addGrassPlatform(new THREE.Vector3(-1.8, 11.25, -60.0), 3.2, 16.5, { blossomAngle: 2.7 });

      // 4. Ravine Switchback Climb + Long 12.8m Alpine Cliffside Catwalk!
      const swShelf1 = this._addShelf(new THREE.Vector3(-9.0, 12.75, -60.5), 2.6, -26, 7);
      this._placeSignpostOn(lj1Landing, { angle: -2.61, rFrac: 0.73 }, swShelf1);
      this._addShelf(new THREE.Vector3(-14.6, 14.35, -54.8), 2.4, -26, 6, 0.4);
      const cliffWalk = this._addBoxPlatform(new THREE.Vector3(-13.2, 15.95, -45.2), 2.8, 0.44, 12.8, -0.18, 'wood');
      this._addTimberSupports(cliffWalk, { dropHeight: 0, cliffBracketSide: -1, cliffReach: 11.0 });

      // Wide Blossom Turn Clearing overlooking Camp 1
      const turnLedgePos = new THREE.Vector3(-10.2, 17.45, -36.0);
      const turnClearing = this._addShelf(turnLedgePos, 3.4, -26, 8, 1.4);
      this._placeCairnOn(turnClearing, { angle: 2.47, rFrac: 0.75 }, true);

      // 5. Signature Long Jump #2 Takeoff Runway (clean solid grass terrace nestled between cliffWalk and Cedar Arch!)
      const lj2Runway = this._addBoxPlatform(new THREE.Vector3(-7.2, 18.75, -45.6), 2.8, 24.5, 9.2, -0.58, 'grass', { longJumpCue: true });
      const lj2PostL = window.QuietAscent.Placement.pointOnPlatform(lj2Runway, { u: -0.92, v: -0.92 });
      const lj2PostR = window.QuietAscent.Placement.pointOnPlatform(lj2Runway, { u: 0.92, v: -0.92 });
      this._addPennantLine(lj2PostL, lj2PostR, 2.6);

      // Far Cliff Landing Terrace across the chasm (cleanly East of Long Jump #1 for an unobstructed sightline!)
      const lj2Landing = this._addGrassPlatform(new THREE.Vector3(3.4, 18.35, -54.8), 3.4, 23.0, { blossomAngle: -0.7, blossomScale: 1.0 });

      // Clean stepping spire climbing up into Camp 2
      const camp2Step = this._addGrassPlatform(new THREE.Vector3(5.6, 19.8, -58.8), 2.4, 25.0);
      this._placeSignpostOn(lj2Landing, { angle: -1.89, rFrac: 0.67 }, camp2Step);
    }

    // =========================================================================
    // CAMPSITE 2: CEDAR CREST
    // =========================================================================
    _buildCamp2CedarCrest() {
      const camp2Pos = new THREE.Vector3(7.6, 21.1, -61.2);
      const camp2Plat = this._addGrassPlatform(camp2Pos, 5.6, 26.5, { tufts: true });

      const blossomTree = this.world.createBroadleafTree(0.84, true);
      blossomTree.position.set(11.2, 21.1, -63.0);
      this.scene.add(blossomTree);
      this.wallColliders.push({
        type: 'cylinder',
        cx: 11.2,
        cz: -63.0,
        radius: 0.52,
        minY: 21.1,
        maxY: 25.2,
      });

      this._placeCairnOn(camp2Plat, { angle: -2.53, rFrac: 0.74 }, true);
      this._placeSignpostOn(camp2Plat, { angle: 1.03, rFrac: 0.83 }, new THREE.Vector3(8.8, 21.3, -51.4));

      this._addCampsiteFurnishings({
        id: 2,
        name: 'Camp 2: Cedar Crest',
        elevationLabel: 'Upper Ravine',
        pos: camp2Pos,
        tentOffset: new THREE.Vector3(2.0, 0, -2.2),
        tentRot: -0.42,
        tentMat: this.matCream,
        fireOffset: new THREE.Vector3(-0.6, 0, -0.4),
        noteOffset: new THREE.Vector3(-2.4, 0, -1.7),
        spawnPos: new THREE.Vector3(6.8, 21.18, -58.4),
        triggerRadius: 6.4,
        note: {
          title: 'Before the Crags',
          body:
            'You still cannot see the mountain from here, yet the wind already smells like snow. Ahead, slide clean under the low stone arch and spring straight off the far lip to keep your momentum, and keep pushing forward on short jumps to scramble over the rock rim. A timber tunnel cuts through the east ridge just past the high skywalk.',
          signature: '- Arlo',
        },
      });
    }

    // =========================================================================
    // 3. LEVEL 3: THE HIGH CRAGS (Long Entry Bridge -> Overhang Trail -> Spires -> 12m High Catwalk -> 13.8m Skywalk)
    // =========================================================================
    _buildLevel3HighCrags() {
      // 1. Long 11.5m Scenic Entry Bridge heading South off Camp 2
      const l3Bridge = this._addBoxPlatform(new THREE.Vector3(8.8, 21.3, -51.4), 2.5, 0.44, 11.5, -0.12, 'wood');
      this._addTimberSupports(l3Bridge, { dropHeight: 26.2, endStruts: true });

      // 2. Long 12.6m Crag Overhang Terrace: generous run-up -> slide under stone arch -> Long Jump #3 South!
      const overhangPos = new THREE.Vector3(9.8, 21.7, -39.4);
      this._addBoxPlatform(overhangPos, 4.4, 27.0, 12.6, Math.PI, 'grass', { longJumpCue: true });

      // Low Carved Stone Overhang Arch at z = -39.4 (1.02m clearance)
      const lintelY = 21.7 + 1.02 + 0.55;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.1, 1.35), this.matCliffRock);
      lintel.position.set(9.8, lintelY, -39.4);
      lintel.castShadow = true;
      lintel.receiveShadow = true;
      this.scene.add(lintel);
      this.cameraOccluders.push(lintel);

      const lintelMoss = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.24, 1.25), this.matGrassTop);
      lintelMoss.position.set(9.8, lintelY + 0.62, -39.4);
      this.scene.add(lintelMoss);

      for (const sx of [-1, 1]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.3, 1.5), this.matDarkRock);
        pier.position.set(9.8 + sx * 2.55, 21.7 + 1.15, -39.4);
        pier.castShadow = true;
        this.scene.add(pier);
        this.wallColliders.push({
          type: 'box',
          cx: 9.8 + sx * 2.55,
          cz: -39.4,
          halfW: 0.55,
          halfD: 0.85,
          rotY: 0,
          minY: 21.1,
          maxY: 24.9,
        });
      }
      this.wallColliders.push({
        type: 'box',
        cx: 9.8,
        cz: -39.4,
        halfW: 2.7,
        halfD: 0.72,
        rotY: 0,
        minY: 21.7 + 1.02,
        maxY: 21.7 + 2.6,
      });

      // 3. Long Jump #3 Landing Shelf (gap = 5.3m, dy = -0.2m)
      const lj3Landing = this._addShelf(new THREE.Vector3(9.6, 21.5, -25.1), 2.7, 26, 8, 0.65);

      // 4. Narrow shelves on the eastern headwall
      const eastShelf1 = this._addShelf(new THREE.Vector3(12.6, 23.3, -19.8), 2.1, 26, 6, 0.9);
      this._placeSignpostOn(lj3Landing, { angle: 2.29, rFrac: 0.74 }, eastShelf1);
      this._addShelf(new THREE.Vector3(11.2, 25.1, -13.8), 2.0, 26, 7, 2.1);

      // Wider Turnaround Sky Clearing overlooking the Grotto & Waterfall
      const skyClearing = this._addShelf(new THREE.Vector3(7.6, 26.7, -9.8), 2.8, 26, 9, -2.4);

      // 5. Long 12.0m High Narrow Timber Balance Catwalk heading North!
      const highCatwalk = this._addBoxPlatform(new THREE.Vector3(5.2, 28.2, -19.8), 2.0, 0.44, 12.0, 0.22, 'wood');
      this._placeSignpostOn(skyClearing, { angle: 0.86, rFrac: 0.66 }, highCatwalk);
      this._addTimberSupports(highCatwalk, { dropHeight: 33.0, endStruts: true });

      // 6. Signature Phase 1 Finale: Long Jump #4 Runway (6.8m runway -> 6.1m chasm leap!)
      this._addTrestle(new THREE.Vector3(3.4, 29.6, -30.0), 2.9, 6.8, 0.04, true);
      this._addPennantLine(new THREE.Vector3(1.9, 29.6, -33.0), new THREE.Vector3(4.9, 29.6, -33.2), 2.6);

      // Matching timber landing on the far side of the broken crossing
      this._addTrestle(new THREE.Vector3(3.0, 29.3, -42.2), 4.6, 5.4, 0);

      // 7. Final Precision Spires + Long High Timber Ravine Bridge
      this._addTrestle(new THREE.Vector3(3.6, 30.9, -49.2), 3.6, 4.0, 0);
      const highBridge = this._addBoxPlatform(new THREE.Vector3(1.4, 31.6, -55.8), 2.1, 0.44, 8.4, 0.35, 'wood');
      this._addTimberSupports(highBridge, { dropHeight: 0, endStruts: true });
      this._addGrassPlatform(new THREE.Vector3(-0.8, 32.2, -62.2), 2.2, 37.2, { blossomAngle: 1.4 });

      // 8. Long 13.8m Cantilevered North Cliff Skywalk soaring high above Camp 2 into the Sunburst Cleft!
      const skywalk = this._addBoxPlatform(new THREE.Vector3(7.4, 33.3, -64.0), 2.5, 0.44, 13.8, -Math.PI / 2, 'wood');
      this._addTimberSupports(skywalk, { dropHeight: 0, cliffBracketSide: -1, cliffReach: 9.0 });
    }

    // =========================================================================
    // 4. THE SUNBURST CLEFT (30m contemplative lantern tunnel walk -> THE REVEAL!)
    // =========================================================================
    _buildSunburstCleft() {
      const y = 33.5;
      // Extended 30m bedrock passage (x = 15.0 to 45.0, z = -64.0)
      const cleftFloor = this._addBoxPlatform(new THREE.Vector3(30.0, y, -64.0), 30.0, 38.0, 4.8, 0, 'cavern');
      cleftFloor.mesh.position.y = y - 0.06;

      const cleftGroup = new THREE.Group();

      const ramp = this.textures ? this.textures.toonRamp : null;
      const rampSoft = this.textures ? this.textures.toonRampSoft : null;
      const matEarthFloor = new THREE.MeshToonMaterial({ color: 0x4c4a43, gradientMap: rampSoft });
      const matFlagstoneA = new THREE.MeshToonMaterial({ color: 0x73726b, gradientMap: ramp });
      const matFlagstoneB = new THREE.MeshToonMaterial({ color: 0x878277, gradientMap: ramp });
      const matMossEdge = new THREE.MeshToonMaterial({ color: 0x357d3a, gradientMap: rampSoft });

      const baseBedrock = new THREE.Mesh(new THREE.BoxGeometry(30.4, 37.8, 9.2), this.matDarkRock);
      baseBedrock.position.set(30.0, y - 18.98, -64.0);
      baseBedrock.receiveShadow = true;
      cleftGroup.add(baseBedrock);

      const earthSkin = new THREE.Mesh(new THREE.BoxGeometry(29.9, 0.03, 5.2), matEarthFloor);
      earthSkin.position.set(30.0, y + 0.005, -64.0);
      earthSkin.receiveShadow = true;
      cleftGroup.add(earthSkin);

      for (let i = 0; i < 21; i++) {
        const fx = 15.8 + i * 1.42;
        const fz = -64.0 + Math.sin(i * 1.7) * 0.45;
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

      for (const side of [-1, 1]) {
        const solidBackWall = new THREE.Mesh(new THREE.BoxGeometry(27.6, 10.5, 2.2), this.matDarkRock);
        solidBackWall.position.set(30.0, y + 3.0, -64.0 + side * 3.75);
        solidBackWall.castShadow = true;
        solidBackWall.receiveShadow = true;
        cleftGroup.add(solidBackWall);
        this.cameraOccluders.push(solidBackWall);

        // Interior rock core sealing the tunnel walls deep into the flanking ridge cliffs
        const cliffSeal = new THREE.Mesh(new THREE.BoxGeometry(23.0, 10.5, 5.5), this.matDarkRock);
        cliffSeal.position.set(30.0, y + 3.0, -64.0 + side * 5.6);
        cliffSeal.castShadow = true;
        cliffSeal.receiveShadow = true;
        cleftGroup.add(cliffSeal);
        this.cameraOccluders.push(cliffSeal);

        for (let i = 0; i <= 11; i++) {
          const rx = 16.6 + (i / 11) * 26.2;
          const cragH = 8.4 + (i % 3) * 0.7;
          const crag = new THREE.Mesh(
            new THREE.CylinderGeometry(1.15, 1.65, cragH, 6),
            i % 2 === 0 ? this.matCliffRock : this.matDarkRock
          );
          crag.scale.set(1.25, 1.0, 0.78);
          crag.position.set(rx, y - 0.6 + cragH * 0.46, -64.0 + side * 3.08);
          crag.rotation.y = i * 0.6 + side * 0.3;
          crag.castShadow = true;
          crag.receiveShadow = true;
          cleftGroup.add(crag);
          this.cameraOccluders.push(crag);

          if (i % 2 === 0) {
            const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), matMossEdge);
            pebble.scale.set(1.3, 0.55, 0.9);
            pebble.position.set(rx + 0.4, y + 0.12, -64.0 + side * 2.28);
            cleftGroup.add(pebble);
          }
        }
      }

      const solidCeiling = new THREE.Mesh(new THREE.BoxGeometry(27.2, 2.4, 8.6), this.matDarkRock);
      solidCeiling.position.set(30.0, y + 7.1, -64.0);
      solidCeiling.castShadow = true;
      solidCeiling.receiveShadow = true;
      cleftGroup.add(solidCeiling);
      this.cameraOccluders.push(solidCeiling);

      for (let i = 0; i <= 9; i++) {
        const rx = 17.0 + (i / 9) * 25.4;
        const archRib = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6, 0), this.matCliffRock);
        archRib.scale.set(1.1, 0.48, 1.45);
        archRib.position.set(rx, y + 6.15, -64.0);
        archRib.rotation.y = i * 0.5;
        cleftGroup.add(archRib);
        this.cameraOccluders.push(archRib);
      }

      const frameXs = [17.2, 22.4, 27.6, 32.8, 38.0, 42.6];
      for (let f = 0; f < frameXs.length; f++) {
        const fx = frameXs[f];
        const frame = new THREE.Group();
        frame.position.set(fx, y, -64.0);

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

        if (f === 1 || f === 3 || f === 4) {
          const side = f === 3 ? 1 : -1;
          const hook = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.42), this.matIron);
          hook.position.set(0, 3.65, side * 2.02);
          const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.28, 6), this.matAmberGlow);
          lantern.position.set(0, 3.44, side * 1.84);
          frame.add(hook, lantern);
          this._registerVirtualLight(new THREE.Vector3(fx, y + 3.4, -64.0 + side * 1.45), 0xffb554, 1.35, 14, 1.5, null);
        }

        cleftGroup.add(frame);
      }

      for (const vz of [-66.1, -65.2, -62.8, -61.9]) {
        const vLen = 1.6 + Math.abs(vz + 64.0) * 0.45;
        const vine = new THREE.Mesh(new THREE.BoxGeometry(0.28, vLen, 0.35), this.world.matVine);
        vine.position.set(43.6, y + 6.1 - vLen / 2, vz);
        cleftGroup.add(vine);
      }

      this.scene.add(cleftGroup);
      this._staticRoots.push(cleftGroup);

      for (const side of [-1, 1]) {
        this.wallColliders.push({
          type: 'box',
          cx: 29.8,
          cz: -64.0 + side * 2.95,
          halfW: 13.6,
          halfD: 0.78,
          rotY: 0,
          minY: y - 1.5,
          maxY: y + 8.0,
        });
      }
      return cleftFloor;
    }

    // =========================================================================
    // 5. CAMPSITE 3: CLOUDBREAK OVERLOOK (Spacious 28m panoramic headland!)
    // =========================================================================
    _buildCamp3CloudbreakOverlook() {
      const y = 33.7;
      const overlookCenter = new THREE.Vector3(58.8, y, -64.0);

      // Generous 28m x 17m headland for an unhurried walk out toward the lookout rail (rests on overlookPillar)
      const overlookPlat = this._addBoxPlatform(overlookCenter, 28.0, 4.2, 17.0, 0, 'grass', { support: 'pillar' });

      // Raised carved-stone front outlook balcony (y + 0.12, zero Z-fighting)
      this._addBoxPlatform(new THREE.Vector3(73.4, y + 0.12, -64.0), 4.2, 44.0, 8.6, 0, 'stone');

      // Rustic Wooden Lookout Railing & Bench right at the front cliff rim
      const railGroup = new THREE.Group();
      railGroup.position.set(75.1, y + 0.12, -64.0);
      for (const rz of [-3.2, -1.1, 1.1, 3.2]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 1.15, 6), this.matDarkWood);
        post.position.set(0, 0.57, rz);
        post.castShadow = true;
        railGroup.add(post);
      }
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 6.8), this.matWood);
      topRail.position.set(0, 1.08, 0);
      topRail.castShadow = true;
      const midRail = topRail.clone();
      midRail.position.y = 0.62;
      railGroup.add(topRail, midRail);

      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 2.2), this.matWood);
      seat.position.set(-1.35, 0.48, 0);
      seat.castShadow = true;
      const legA = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.14), this.matDarkWood);
      legA.position.set(-1.35, 0.24, -0.86);
      const legB = legA.clone();
      legB.position.z = 0.86;
      railGroup.add(seat, legA, legB);
      this.scene.add(railGroup);
      this._staticRoots.push(railGroup);

      this.wallColliders.push({
        type: 'box',
        cx: 75.1,
        cz: -64.0,
        halfW: 0.16,
        halfD: 3.45,
        rotY: 0,
        minY: y,
        maxY: y + 1.4,
      });
      this.wallColliders.push({
        type: 'box',
        cx: 73.75,
        cz: -64.0,
        halfW: 0.34,
        halfD: 1.15,
        rotY: 0,
        minY: y,
        maxY: y + 0.72,
      });

      const p2PostA = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 3.6, 6), this.matCarvedStone);
      p2PostA.position.set(70.4, y + 1.8, -56.6);
      const p2PostB = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.5, 6), this.matCarvedStone);
      p2PostB.position.set(73.0, y + 1.25, -58.4);
      this.scene.add(p2PostA, p2PostB);
      this.wallColliders.push(
        { type: 'cylinder', cx: 70.4, cz: -56.6, radius: 0.52, minY: y, maxY: y + 3.8 },
        { type: 'cylinder', cx: 73.0, cz: -58.4, radius: 0.48, minY: y, maxY: y + 2.8 }
      );

      this._addPennantLine(new THREE.Vector3(50.0, y, -56.4), new THREE.Vector3(66.5, y, -56.8), 3.1);
      this._addPennantLine(new THREE.Vector3(50.0, y, -71.6), new THREE.Vector3(66.5, y, -71.2), 3.1);

      const ovBlossom = this.world.createBroadleafTree(0.95, true);
      ovBlossom.position.set(49.5, y, -70.4);
      this.scene.add(ovBlossom);
      this.wallColliders.push({
        type: 'cylinder',
        cx: 49.5,
        cz: -70.4,
        radius: 0.55,
        minY: y,
        maxY: y + 4.3,
      });

      this._placeCairnOn(overlookPlat, { u: 0.48, v: -0.65 }, true);

      this._addCampsiteFurnishings({
        id: 3,
        name: 'Camp 3: Cloudbreak Overlook',
        elevationLabel: 'The Reveal',
        pos: new THREE.Vector3(58.0, y, -64.0),
        tentOffset: new THREE.Vector3(-4.2, 0, -4.0),
        tentRot: 0.45,
        tentMat: this.matTentTeal,
        fireOffset: new THREE.Vector3(0.5, 0, -1.6),
        noteOffset: new THREE.Vector3(4.2, 0, -3.2),
        spawnPos: new THREE.Vector3(50.5, y + 0.1, -64.0),
        triggerRadius: 12.5,
        note: {
          title: 'Beyond the Cleft',
          body:
            'Now I see why the trail map back at Pinehead stopped at the tunnel. Out across the cloud sea rises Mount Quiet, stitched with old switchback ledges and small signal fires still burning all the way up into the snow. I do not know who keeps those upper fires lit, but tomorrow I cross the clouds.',
          signature: '- Arlo',
        },
      });
    }

    update(dt, time, playerPos) {
      // Flicker campfires gently
      for (const cf of this.campFlames) {
        const flicker = Math.sin(time * 9.5 + cf.phase) * 0.14 + Math.sin(time * 16 + cf.phase * 2) * 0.08;
        cf.flame.scale.set(1 + flicker * 0.25, 1 + flicker * 0.45, 1 + flicker * 0.25);
        cf.innerFlame.scale.set(1 - flicker * 0.15, 1 + flicker * 0.35, 1 - flicker * 0.15);
      }

      // Dynamically bind the 3 closest virtual lights to the 3 active GPU PointLights (4x faster PBR fragment shading!)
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
            // Smooth fade-out beyond 32m so pool handoffs are completely imperceptible
            const dist = Math.sqrt(bestD2[i]);
            const fade = dist > 30 ? Math.max(0, 1 - (dist - 30) / 10) : 1;
            pl.intensity = (vl.baseIntensity + flk) * fade;
          } else {
            pl.intensity = 0;
          }
        }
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

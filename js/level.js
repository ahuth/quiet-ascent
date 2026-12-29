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

  // Fit the 640 × 340 SVG inside the sign below its header.
  const mapFrame = { x: 22, y: 107, width: 1236, height: 553 };
  const mapScale = Math.min(mapFrame.width / 640, mapFrame.height / 340);

  class Phase1Level {
    constructor(scene, world, textures) {
      this.scene = scene;
      this.world = world;
      this.textures = textures;
      this.builder = world.builder || new window.QuietAscent.WorldBuilder(scene, world);

      // Single source of truth owned by WorldBuilder (meshes, footprints & colliders stay 100% in sync)
      this.platforms = this.builder.platforms;
      this.placedProps = this.builder.placedProps;
      this.wallColliders = this.builder.wallColliders;
      this.cameraOccluders = this.builder.cameraOccluders;
      this.campsites = [];
      this.interactables = [];
      this.fireParticles = [];
      this.noteSparkles = [];
      this.lightPools = [];
      this.chimneySmoke = [];
      this.campFlames = [];
      this.pennants = [];
      this.waterfallMaterials = [];
      this.waterfallMist = [];
      this.waterfallRipples = [];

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
      this._staticRoots = this.builder.staticRoots;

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
      // PASS 3: Structures, Platforms, Spans & Props (all mounted through WorldBuilder)
      this.trailMap = new window.QuietAscent.TrailMap(world.graph);
      this._buildBeat1BaseCamp();
      this._buildBeat2EnclosedWoodland();
      this._buildBeat3RockyCreek();
      this._buildBeat4WoodlandInterior();
      this._buildBeat5RockyAscent();
      this._buildBeat6MountainReveal();
      this._buildWoodlandOne();
      window.QuietAscent.WoodlandTwo.build(this);
      window.QuietAscent.Canyons.build(this);
      this._flushLevelInstances();
      this.builder.freezeStaticRoots();

      // PASS 4: Finalize woodland foliage against the complete SpatialRegistry!
      if (this.world && this.world.finalizeFoliage) {
        this.world.finalizeFoliage();
      }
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
            if (window.QuietAscent.Placement.pointInsidePlatform(p, b.x, b.z, -0.35)) return false;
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
      this.matSlate = new THREE.MeshToonMaterial({ color: 0x939d98, gradientMap: ramp });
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
    }

    _createTrailMapTexture(markerTransform) {
      const w = 1280;
      const h = 680;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');

      const drawSignChrome = () => {
        // Weatherproof off-white enamel backing
        ctx.fillStyle = '#f3f1ea';
        ctx.fillRect(0, 0, w, h);

        // Dark forest header band (NPS / USFS style)
        const headerH = 88;
        const hGrad = ctx.createLinearGradient(0, 0, 0, headerH);
        hGrad.addColorStop(0, '#1f2c24');
        hGrad.addColorStop(1, '#16201a');
        ctx.fillStyle = hGrad;
        ctx.fillRect(0, 0, w, headerH);

        // Sage-green accent bar
        ctx.fillStyle = '#689359';
        ctx.fillRect(0, headerH, w, 7);

        // Pinehead Forest Service shield emblem
        if (typeof ctx.translate === 'function' && typeof ctx.beginPath === 'function') {
          ctx.save();
          ctx.translate(34, 18);
          ctx.beginPath();
          ctx.moveTo(22, 0);
          ctx.lineTo(42, 6);
          ctx.lineTo(40, 28);
          ctx.quadraticCurveTo(38, 42, 22, 48);
          ctx.quadraticCurveTo(6, 42, 4, 28);
          ctx.lineTo(2, 6);
          ctx.closePath();
          ctx.fillStyle = '#2d613d';
          ctx.fill();
          ctx.strokeStyle = '#d8e4cf';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          // Pine tree silhouette inside shield
          ctx.fillStyle = '#eef4e8';
          ctx.beginPath();
          ctx.moveTo(22, 9);
          ctx.lineTo(31, 22);
          ctx.lineTo(26, 22);
          ctx.lineTo(33, 33);
          ctx.lineTo(25, 33);
          ctx.lineTo(25, 41);
          ctx.lineTo(19, 41);
          ctx.lineTo(19, 33);
          ctx.lineTo(11, 33);
          ctx.lineTo(18, 22);
          ctx.lineTo(13, 22);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // Header typography
        if (typeof ctx.fillText === 'function') {
          ctx.fillStyle = '#b4ccb0';
          ctx.font = '700 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
          ctx.fillText('PINEHEAD NATIONAL FOREST  •  FOOTHILLS RECREATION AREA', 92, 34);
          ctx.fillStyle = '#ffffff';
          ctx.font = '700 32px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
          ctx.fillText('Pinehead Mountain Trail', 92, 69);
        }

        // Right-side section tag
        ctx.fillStyle = 'rgba(114, 158, 102, 0.28)';
        ctx.fillRect(w - 280, 26, 246, 36);
        ctx.strokeStyle = 'rgba(155, 198, 142, 0.55)';
        ctx.lineWidth = 2;
        ctx.strokeRect(w - 280, 26, 246, 36);
        if (typeof ctx.fillText === 'function') {
          ctx.fillStyle = '#eef5ec';
          ctx.font = '700 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('FOREST TRAIL MAP', w - 157, 49);
          ctx.textAlign = 'left';
        }
      };

      const drawSignFrameAndBolts = () => {
        // Outer anodized trim border
        ctx.strokeStyle = '#242e28';
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, w - 10, h - 10);

        // 4 corner mounting bolts
        if (typeof ctx.beginPath === 'function' && typeof ctx.arc === 'function') {
          const bolts = [
            [18, 18],
            [w - 18, 18],
            [18, h - 18],
            [w - 18, h - 18],
          ];
          for (const [bx, by] of bolts) {
            ctx.beginPath();
            ctx.arc(bx, by, 7, 0, Math.PI * 2);
            ctx.fillStyle = '#9aa39d';
            ctx.fill();
            ctx.strokeStyle = '#3f4842';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
        }
      };

      drawSignChrome();
      drawSignFrameAndBolts();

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
        // Bake the same camp marker into the physical sign and the interactive map.
        const hereEl = clone.querySelector('#map-you-are-here');
        hereEl.setAttribute('transform', markerTransform);
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        clone.setAttribute('width', mapFrame.width);
        clone.setAttribute('height', mapFrame.height);
        clone.setAttribute(
          'style',
          'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;'
        );

        const svgMarkup = new XMLSerializer().serializeToString(clone);
        const img = new Image();
        img.onload = () => {
          ctx.clearRect(0, 0, w, h);
          drawSignChrome();

          // Draw crisp topographic map framed inside the sign body
          const { x: mapX, y: mapY, width: mapW, height: mapH } = mapFrame;
          ctx.save();
          if ('filter' in ctx) {
            ctx.filter = 'contrast(1.06) saturate(1.1)';
          }
          ctx.drawImage(img, mapX, mapY, mapW, mapH);
          ctx.restore();

          ctx.strokeStyle = '#26312a';
          ctx.lineWidth = 3;
          ctx.strokeRect(mapX, mapY, mapW, mapH);

          drawSignFrameAndBolts();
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
      return this.builder.mountExtruded(
        (resolvedHeight) => {
          const group = new THREE.Group();
          const bark = new THREE.Mesh(
            new THREE.CylinderGeometry(radius, radius * 1.12, resolvedHeight, 16),
            this.world.matBark
          );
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
          return group;
        },
        {
          type: 'cylinder',
          x: pos.x,
          z: pos.z,
          topY: pos.y,
          radius,
          minDepth: height === 'auto' ? 2.2 : height,
          surface: 'wood',
        }
      );
    }

    _addLogCrossing(pos, width, length, angle) {
      const r = width / 4;
      return this.builder.mountSpan(
        () => {
          const group = new THREE.Group();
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
          return group;
        },
        {
          x: pos.x,
          z: pos.z,
          topY: pos.y,
          width,
          depth: length,
          deckHeight: r + 0.06,
          rotY: angle,
          surface: 'wood',
        },
        (plat) => this._addTimberSupports(plat, { dropHeight: 'auto' })
      );
    }

    _addGrassPlatform(pos, radius, height = 'auto', options = {}) {
      return this.builder.mountExtruded(
        (resolvedHeight) => {
          const group = new THREE.Group();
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
          return group;
        },
        {
          type: 'cylinder',
          x: pos.x,
          z: pos.z,
          topY: pos.y,
          radius,
          minDepth: height === 'auto' ? 2.2 : height,
          surface: 'grass',
        }
      );
    }

    _addBoardwalk(points, heights = 9.25, width = 2.8) {
      const angles = points.slice(1).map(([x, z], i) =>
        Math.atan2(points[i][0] - x, points[i][1] - z));
      let previous;
      for (let i = 0; i < angles.length; i++) {
        const [x, z] = points[i], [ex, ez] = points[i + 1];
        const depth = Math.hypot(ex - x, ez - z);
        const y = Array.isArray(heights) ? heights[i] : heights;
        // Local +Z points back to the start. Both spans meet on the turn bisector.
        const start = previous ? -previous.cut.end : 0;
        const end = i + 1 < angles.length ? Math.tan((angles[i] - angles[i + 1]) / 2) : 0;
        const trim = width / 2 * (Math.abs(start) + Math.abs(end));
        if (!Number.isFinite(y) || depth - trim < 1.7) {
          throw new Error(`Boardwalk at (${x}, ${z}) needs more room for its turns and supports`);
        }
        const center = new THREE.Vector3((x + ex) / 2, y, (z + ez) / 2);
        const span = this._addBoxPlatform(center, width, 0.32, depth, angles[i], 'wood',
          { cut: { start, end } });
        if (previous) previous.nextSpan = span;
        previous = span;
      }
    }

    // Cut every longitudinal timber in deck coordinates, including off-centre rails.
    _boardTimber(width, height, depth, offset, cut) {
      const geo = new THREE.BoxGeometry(width, height, depth);
      if (cut) {
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const z = pos.getZ(i);
          pos.setZ(i, z + (offset + pos.getX(i)) * (z > 0 ? cut.start : cut.end));
        }
        geo.computeVertexNormals();
      }
      return geo;
    }

    _addBoxPlatform(pos, width, height, depth, rotationY = 0, style = 'wood', options = {}) {
      if (style === 'wood') {
        const cut = options.cut || { start: 0, end: 0 };
        const deckH = height === 'auto' ? 0.42 : height;
        return this.builder.mountSpan(
          () => {
            const group = new THREE.Group();
            const deck = new THREE.Mesh(this._boardTimber(width, deckH, depth, 0, cut), this.matWood);
            deck.position.y = -deckH / 2;
            deck.castShadow = true;
            deck.receiveShadow = true;
            group.add(deck);
            this.cameraOccluders.push(deck);

            for (const side of [-1, 1]) {
              const offset = side * (width / 2 - 0.08);
              const rail = new THREE.Mesh(this._boardTimber(0.14, 0.14, depth, offset, cut), this.matDarkWood);
              rail.position.set(offset, 0.05, 0);
              group.add(rail);
            }

            // Leave the two angled end planks intact.
            const lo = -depth / 2 + Math.abs(cut.end) * width / 2;
            const hi = depth / 2 - Math.abs(cut.start) * width / 2;
            const plankCount = Math.max(3, Math.floor((hi - lo) / 0.85));
            const cosR = Math.cos(rotationY);
            const sinR = Math.sin(rotationY);
            const mSeam = new THREE.Matrix4();
            const qSeam = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotationY);
            const pSeam = new THREE.Vector3();
            const sSeam = new THREE.Vector3(width - 0.2, 1, 1);
            for (let i = 1; i < plankCount; i++) {
              const lz = lo + (i / plankCount) * (hi - lo);
              pSeam.set(pos.x + lz * sinR, pos.y + 0.005, pos.z + lz * cosR);
              mSeam.compose(pSeam, qSeam, sSeam);
              this._plankSeamMatrices.push(mSeam.clone());
            }
            return group;
          },
          {
            x: pos.x,
            z: pos.z,
            topY: pos.y,
            width,
            depth,
            deckHeight: deckH,
            cut,
            rotY: rotationY,
            surface: 'wood',
          },
          options.noAutoSupports ? null : (plat) => this._addTimberSupports(plat, { dropHeight: 'auto' })
        );
      }

      // Stone & Grass box platforms ALWAYS extrude to bedrock via mountExtruded!
      return this.builder.mountExtruded(
        (resolvedHeight) => {
          const group = new THREE.Group();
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
          } else {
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
          return group;
        },
        {
          type: 'box',
          x: pos.x,
          z: pos.z,
          topY: pos.y,
          halfW: width / 2,
          halfD: depth / 2,
          rotY: rotationY,
          minDepth: height === 'auto' ? 2.0 : height,
          surface: style === 'grass' ? 'grass' : 'stone',
        }
      );
    }

    _addTimberSupports(plat, opts = {}) {
      const g = new THREE.Group();
      g.position.copy(plat.position);
      g.rotation.y = plat.rotationY;

      const w = plat.halfW * 2;
      const d = plat.halfD * 2;
      const deckBottom = -plat.height;
      const deckWorldBottom = plat.topY - plat.height;
      const cosR = Math.cos(plat.rotationY || 0);
      const sinR = Math.sin(plat.rotationY || 0);

      const fallbackDrop = opts.dropHeight !== undefined && opts.dropHeight !== 'auto' ? opts.dropHeight : null;
      let deepestBottomY = deckWorldBottom - 0.6;

      const trimStart = plat.cut ? Math.abs(plat.cut.start) * plat.halfW : 0;
      const trimEnd = plat.cut ? Math.abs(plat.cut.end) * plat.halfW : 0;
      const inset = d > 5 ? 0.65 : 0.6;
      const bays = d > 5 ? Math.max(2, Math.ceil((d - trimStart - trimEnd - 2 * inset) / 4)) : 1;
      const zOffsets = Array.from({ length: bays + 1 }, (_, i) => THREE.MathUtils.lerp(-plat.halfD + trimEnd + inset, plat.halfD - trimStart - inset, i / bays));
      for (const zOff of zOffsets) {
        const clearances = [];
        for (const sx of [-1, 1]) {
          const lx = sx * (plat.halfW - 0.28);
          const wx = plat.position.x + lx * cosR + zOff * sinR;
          const wz = plat.position.z - lx * sinR + zOff * cosR;
          const gy = this.world.getGrottoGroundHeight(wx, wz);
          const clearance = fallbackDrop !== null ? fallbackDrop : gy !== null ? deckWorldBottom - gy : 2.2;
          clearances.push(clearance);

          // Skip posts where the uphill slope already meets the underside of the deck (prevents awkward buried stubs!)
          if (clearance > 0.08) {
            const postH = Math.max(0.55, clearance + 0.75);
            const post = new THREE.Mesh(
              new THREE.CylinderGeometry(0.14, 0.18, postH, 6),
              this.matDarkWood
            );
            post.position.set(lx, deckBottom - postH / 2, zOff);
            post.castShadow = true;
            post.receiveShadow = true;
            g.add(post);
            deepestBottomY = Math.min(deepestBottomY, deckWorldBottom - postH);
          }
        }

        // Only place a horizontal cross-tie when BOTH pilings stand clearly above ground (never slices into a hillside!)
        if (clearances[0] > 1.25 && clearances[1] > 1.25) {
          const minClear = Math.min(clearances[0], clearances[1]);
          const tie = new THREE.Mesh(new THREE.BoxGeometry(w - 0.25, 0.15, 0.15), this.matDarkWood);
          tie.position.set(0, deckBottom - Math.min(1.05, minClear * 0.45), zOff);
          g.add(tie);
        }
      }

      for (const sx of [-1, 1]) {
        const beam = this._boardTimber(0.16, 0.18, plat.cut ? d : d - 0.3, sx * (plat.halfW - 0.3), plat.cut);
        const stringer = new THREE.Mesh(beam, this.matDarkWood);
        stringer.position.set(sx * (plat.halfW - 0.3), deckBottom - 0.09, 0);
        g.add(stringer);
      }

      this.scene.add(g);
      this._staticRoots.push(g);
      plat.support = {
        kind: 'trestle',
        bottomY: deepestBottomY,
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
      this.builder.mountGround(g, {
        x: pos.x,
        z: pos.z,
        embed: 0.0,
        layer: 'prop',
        propType: 'signpost',
        trackProp: true,
        solid: true,
        height: 1.75,
        footprint: { type: 'circle', radius: 0.22 },
      });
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

      const mounted = this.builder.mountGround(group, {
        x: pos.x,
        z: pos.z,
        embed: 0.0,
        minAboveWater: 0.05,
        layer: 'prop',
        propType: 'cairn',
        trackProp: true,
        solid: true,
        height: 0.95,
        footprint: { type: 'circle', radius: 0.36 },
      });
      if (mounted && withBird && this.world && this.world.spawnBird) {
        this.world.spawnBird(new THREE.Vector3(mounted.pos.x, mounted.pos.y + y + 0.02, mounted.pos.z));
      }
    }

    _placeCairnOn(platform, spec, withBird = false) {
      const pos = window.QuietAscent.Placement.pointOnPlatform(platform, spec);
      this._addCairn(pos, withBird, platform);
    }

    _placeCairnAtTerrain(x, z, withBird = false) {
      this._addCairn({ x, z }, withBird, null);
    }

    _addBench(pos, rotY = 0) {
      const g = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 2.0), this.matWood);
      seat.position.y = 0.48;
      seat.castShadow = true;
      const legA = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.14), this.matDarkWood);
      legA.position.set(0, 0.24, -0.78);
      const legB = legA.clone();
      legB.position.z = 0.78;
      g.add(seat, legA, legB);

      this.builder.mountGround(g, {
        x: pos.x,
        z: pos.z,
        rotY,
        embed: 0.02,
        layer: 'prop',
        solid: true,
        height: 0.7,
        footprint: { type: 'box', halfW: 0.32, halfD: 1.05 },
      });
    }

    _addCampsiteFurnishings(cfg) {
      const { id, name, elevationLabel, pos, tentOffset, tentRot, tentMat, fireOffset, spawnPos, triggerRadius } = cfg;

      const campGroup = new THREE.Group();
      campGroup.position.copy(pos);

      if (tentOffset) {
        const tentGroup = new THREE.Group();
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

        this.builder.mountGround(tentGroup, {
          id: `camp-${id}-tent`,
          x: pos.x + tentOffset.x,
          z: pos.z + tentOffset.z,
          rotY: tentRot || 0,
          embed: 0.04,
          layer: 'structure',
          solid: true,
          height: 2.0,
          footprint: { type: 'circle', radius: 1.2 },
          conflictPolicy: 'warn',
        });
      }

      // Crackling Campfire (individually grounded via WorldBuilder!)
      const fireGroup = new THREE.Group();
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

      const mountedFire = this.builder.mountGround(fireGroup, {
        id: `camp-${id}-fire`,
        x: pos.x + fireOffset.x,
        z: pos.z + fireOffset.z,
        embed: 0.02,
        freeze: false,
        layer: 'structure',
        solid: true,
        height: 0.85,
        footprint: { type: 'circle', radius: 0.62 },
        conflictPolicy: 'warn',
      });
      const fireWorld = mountedFire ? mountedFire.pos : pos.clone().add(fireOffset);
      const fireWorldPos = fireWorld.clone().add(new THREE.Vector3(0, 0.95, 0));
      this._registerVirtualLight(fireWorldPos, 0xffa04a, 1.25, 14, 1.5, id * 1.9);
      this.campFlames.push({ flame, innerFlame, phase: id * 1.9 });

      for (let i = 0; i < 6; i++) {
        const ember = new THREE.Mesh(
          this._sharedEmberGeo,
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? 0xffe4b8 : 0xffb35c,
            transparent: true,
            opacity: 0.6,
          })
        );
        this.builder.mountAir(ember);
        this.fireParticles.push({
          mesh: ember,
          origin: fireWorld.clone(),
          offset: i / 6,
          speed: 0.24 + (i % 3) * 0.05,
        });
      }

      this.scene.add(campGroup);

      this.campsites.push({
        id,
        name,
        pos: pos.clone(),
        spawnPos: spawnPos.clone(),
        lookTarget: cfg.lookTarget,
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

      for (const p of [pA, pB]) {
        this.builder.registry.register({
          id: `pennant-post-${this.builder.registry.entries.length}`,
          layer: 'prop',
          type: 'circle',
          cx: p.x,
          cz: p.z,
          radius: 0.14,
          minY: p.y,
          maxY: p.y + postHeight,
          solid: true,
        });
      }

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

    // Reusable 3D Trail Map Kiosk — displays the map + optional visibly pinned climber's note!
    // The shared SVG owns the location of every camp.
    _addTrailMapBoard(cfg) {
      const { id, pos, rotY = 0, locationTag, elevTag, note = null, notePin = null } = cfg;
      const markerTransform = this.trailMap.pages[0].markers.get(id);
      const kiosk = new THREE.Group();
      kiosk.position.copy(pos);
      kiosk.rotation.y = rotY;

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

      const mapFrontMat = new THREE.MeshBasicMaterial({ color: 0xf4f5f0, map: this._createTrailMapTexture(markerTransform) });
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
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
        .add(pos);
      this._registerVirtualLight(mapLightWorld, 0xffcf6e, 1.45, 9.5, 1.4, null);
      this._addProjectedLanternLight(kiosk, 0, 1.92, 0.66, 2.75, 0.03);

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
      this.pennants.push({ mesh: mapRibbon, phase: this.pennants.length * 0.9 + 0.3 });

      // Visibly pinned climber's note stuck to a unique spot on the front of the 3D map board!
      let pinnedNoteGroup = null;
      if (note) {
        // Note centers and dimensions use SVG units, with Y increasing down.
        const units = 1.76 / 1280;
        const px = mapFrame.x + mapFrame.width / 2 + (notePin.x - 320) * mapScale;
        const py = mapFrame.y + mapFrame.height / 2 + (notePin.y - 170) * mapScale;
        pinnedNoteGroup = new THREE.Group();
        pinnedNoteGroup.name = 'pinned-note';
        pinnedNoteGroup.position.set((px - 640) * units, 1.48 + (340 - py) * units, 0.118);
        pinnedNoteGroup.rotation.z = -notePin.rot;
        const scale = units * mapScale;
        const paper = new THREE.Mesh(new THREE.BoxGeometry(110 * scale, 132 * scale, 0.014), this.matPaper);
        paper.castShadow = true;
        pinnedNoteGroup.add(paper);

        for (let l = 0; l < 3; l++) {
          const line = new THREE.Mesh(new THREE.BoxGeometry((l === 2 ? 52 : 76) * scale, 0.018, 0.004), this.matDarkWood);
          line.position.set(-0.01, (20 - l * 22) * scale, 0.009);
          pinnedNoteGroup.add(line);
        }

        const pin = new THREE.Mesh(new THREE.CylinderGeometry(7 * scale, 8 * scale, 0.024, 10), this.matCoralCue);
        pin.rotation.x = Math.PI / 2;
        pin.position.set(0, 49.5 * scale, 0.014);
        pinnedNoteGroup.add(pin);

        kiosk.add(pinnedNoteGroup);
      }

      // Mount kiosk via WorldBuilder (auto-grounded + auto-foundation + unified collider!)
      const mountedKiosk = this.builder.mountGround(kiosk, {
        id: id || `trail-map-${this.interactables.length}`,
        x: pos.x,
        z: pos.z,
        rotY,
        embed: 0.02,
        freeze: false,
        layer: 'structure',
        solid: true,
        height: 2.6,
        footprint: { type: 'box', halfW: 1.05, halfD: 0.32 },
        conflictPolicy: 'warn',
      });
      const kioskWorldPos = mountedKiosk ? mountedKiosk.pos : pos.clone();

      const interactable = {
        type: 'map',
        id: id || `trail-map-${this.interactables.length}`,
        locationTag: locationTag || 'FOOTHILLS TRAIL MAP',
        elevTag: elevTag || 'SECTION 1',
        trailMap: this.trailMap,
        markerTransform,
        note: note || null,
        notePin,
        read: false,
        position: kioskWorldPos.clone(),
        mesh: mapPanel,
        promptText: note ? 'Inspect Trail Map & Note' : 'Inspect Trail Map',
        radius: 3.3,
      };
      this.interactables.push(interactable);

      if (note && pinnedNoteGroup) {
        const pinWorld = pinnedNoteGroup.position
          .clone()
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
          .add(kioskWorldPos);
        for (let s = 0; s < 3; s++) {
          const mote = new THREE.Mesh(
            this._sharedMoteGeo,
            new THREE.MeshBasicMaterial({ color: 0xffe99e, transparent: true, opacity: 0.72 })
          );
          this.scene.add(mote);
          this.noteSparkles.push({ mesh: mote, origin: pinWorld.clone(), offset: s / 3, interactable });
        }
      }

      return interactable;
    }

    // Natural flat-topped river stepping-stone boulder (always extruded to riverbed via mountExtruded!)
    _addRiverBoulder(pos, radius, options = {}) {
      const baseRadius = radius * 1.18;
      const ripple = 0.1, fracture = 0.06;
      const rock = this.builder.mountExtruded(
        (resolvedHeight) => {
          const group = new THREE.Group();
          const lip = options.limestone ? 0 : options.slate ? 0.32 : 0.14;
          const bodyH = Math.max(0.2, resolvedHeight - lip);
          const rockGeo = new THREE.CylinderGeometry(radius * 0.96, baseRadius, bodyH, 9, 2);
          const rPos = rockGeo.attributes.position;
          for (let i = 0; i < rPos.count; i++) {
            const vx = rPos.getX(i);
            const vy = rPos.getY(i);
            const vz = rPos.getZ(i);
            const ang = Math.atan2(vz, vx);
            const wobble = 1 + Math.sin(ang * 3 + pos.x) * ripple + Math.cos(ang * 5 + pos.z) * fracture;
            const bedding = options.limestone
              ? 1 + 0.13 * Math.cos(ang * 2 + pos.z) * (0.5 - vy / bodyH)
              : 1;
            rPos.setXYZ(i, vx * wobble * bedding, vy, vz * wobble * bedding);
          }
          rockGeo.computeVertexNormals();
          const body = new THREE.Mesh(rockGeo, options.limestone ? this.matSlate : this.matCarvedStone);
          body.position.y = -bodyH / 2 - lip;
          body.castShadow = true;
          body.receiveShadow = true;
          group.add(body);
          this.cameraOccluders.push(body);

          // Cave outcrops expose the raw fractured surface without a trim course.
          if (options.limestone) return group;
          const top = options.slate
            ? new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.06, lip, 7), this.matSlate)
            : new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.9, radius * 0.96, lip, 9), this.matWarmStone);
          if (options.slate) top.rotation.y = pos.x * 0.31;
          top.position.y = -lip / 2;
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
          return group;
        },
        {
          type: 'cylinder',
          x: pos.x,
          z: pos.z,
          topY: pos.y,
          radius,
          minDepth: 1.2,
          surface: 'stone',
        }
      );
      // Reserve the flared stone base, which is wider than its walkable cap.
      rock.clearanceRadius = baseRadius * (1 + ripple + fracture) * (options.limestone ? 1.13 : 1);
      return rock;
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

      // Mount Cabin via WorldBuilder: auto-grounded + conforming stone foundation skirt + unified collider!
      const mountedCabin = this.builder.mountGround(cabin, {
        id: 'base-camp-cabin',
        x: -16.6,
        z: 92.0,
        rotY: 0.48,
        layer: 'structure',
        solid: true,
        height: 6.5,
        footprint: { type: 'box', halfW: 2.9, halfD: 2.4 },
        foundation: { material: this.matCliffRock, extraDepth: 0.5 },
        conflictPolicy: 'warn',
      });

      const chimneyWorld = new THREE.Vector3(-1.5, 5.8, -0.7)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.48)
        .add(mountedCabin ? mountedCabin.pos : cabin.position);
      for (let i = 0; i < 6; i++) {
        const puff = new THREE.Mesh(
          this._sharedSmokeGeo,
          new THREE.MeshBasicMaterial({ color: 0xf7f5ef, transparent: true, opacity: 0.45 })
        );
        this.builder.mountAir(puff);
        this.chimneySmoke.push({ mesh: puff, origin: chimneyWorld.clone(), offset: i / 6 });
      }

      // Gear Shed at (0.4, 91.2) — auto-grounded + conforming foundation skirt + unified collider!
      const shed = new THREE.Group();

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

      this.builder.mountGround(shed, {
        id: 'base-camp-shed',
        x: 0.4,
        z: 91.2,
        rotY: -0.52,
        layer: 'structure',
        solid: true,
        height: 4.0,
        footprint: { type: 'box', halfW: 2.15, halfD: 1.75 },
        foundation: { material: this.matCliffRock, extraDepth: 0.45 },
        conflictPolicy: 'warn',
      });

      // Interactive Trail Map Board at (-11.8, 0, 82.0) with pinned Trailhead Register note (bottom-right)
      this._addTrailMapBoard({
        id: 'trail-map-base',
        pos: new THREE.Vector3(-11.8, 0, 82.0),
        rotY: 0.38,
        locationTag: 'PINEHEAD BASE CAMP — FOOTHILLS TRAILHEAD',
        elevTag: 'TRAILHEAD',
        notePin: { x: 569, y: 166, rot: 0.1 },
        note: {
          title: 'Trailhead Register',
          body:
            'The foothills trail to Woodland Camp winds through the trees, across the shallow creek, up the wooded valley, and over the northern river crossing. Follow the dirt footpath and coral-ribbon cairns.\n\nYou will not catch sight of the mountain down here in the woods. Take your time, enjoy the walk, and wait for the clearing at the top of the ridge.',
          signature: '- Pinehead Warden',
        },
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

      // Wildflowers framing Base Camp (auto-grounded via WorldBuilder!)
      const flowerSpots = [
        [-12.8, 79.2, 0xef6c84],
        [-3.1, 78.8, 0xf28c5c],
        [-2.2, 87.5, 0xef6c84],
        [-14.0, 86.0, 0xf2b84b],
      ];
      for (const [fx, fz, col] of flowerSpots) {
        this._placeFlowerAt(fx, fz, col, 1.15);
      }

      // Base Campfire (note is now pinned directly to the Trail Map board!)
      this._addCampsiteFurnishings({
        id: 0,
        name: 'Pinehead Base Camp',
        elevationLabel: 'Foothills',
        pos: basePos,
        tentOffset: null,
        fireOffset: new THREE.Vector3(2.8, 0, -2.2),
        spawnPos: new THREE.Vector3(-8, 0.08, 92.0),
        triggerRadius: 9.0,
      });
    }

    // Self-grounding flower cluster helper: takes ONLY (x, z), refuses steep hills & conflicts, seats into ground!
    _placeFlowerAt(x, z, colorHex = 0xef6c84, scale = 1.05) {
      const fl = this.world.createFlowerCluster(colorHex, scale);
      this.builder.mountGround(fl, {
        x,
        z,
        embed: 0.05,
        maxSlope: 0.55,
        minAboveWater: 0.1,
        layer: 'foliage',
        solid: false,
        freeze: false,
        register: false,
        conflictLayers: ['structure', 'platform'],
        conflictPolicy: 'skip',
        footprint: { type: 'circle', radius: 0.45 },
      });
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
      // Trail-relative cairns & flowers via WorldBuilder.placeOnEdge!
      this.builder.placeOnEdge('stage1_trailhead', { t: 0.62, lateral: 0.95 }, (p) => this._placeCairnAtTerrain(p.x, p.z, true));
      this.builder.placeOnEdge('stage2_slopes', { t: 0.52, lateral: -0.95 }, (p) => this._placeCairnAtTerrain(p.x, p.z, true));

      // Stage 3 (1:15-1:45): Small gap (~2.4m) in a wooden walkway over a shallow mossy dip (Basic jumping!)
      // Both walkway halves auto-ground their timber pilings to the mossy bed below!
      this._addBoxPlatform(new THREE.Vector3(4.4, 1.6, 25.0), 3.2, 0.42, 4.8, -0.22, 'wood');
      this._addBoxPlatform(new THREE.Vector3(5.8, 1.6, 17.8), 3.2, 0.42, 4.8, -0.22, 'wood');

      // Stage 4 (1:45-2:15): Uneventful woodland trail reinforcing movement & leading gently down to the creek
      this.builder.placeOnEdge('stage4_woods', { t: 0.62, lateral: 0.95 }, (p) => this._placeCairnAtTerrain(p.x, p.z, true));

      this.builder.placeOnEdge('stage1_trailhead', { t: 0.85, lateral: -0.95 }, (p) => this._placeFlowerAt(p.x, p.z, 0xf2b84b, 1.05));
      this.builder.placeOnEdge('stage2_slopes', { t: 0.36, lateral: -0.95 }, (p) => this._placeFlowerAt(p.x, p.z, 0xef6c84, 1.05));
      this.builder.placeOnEdge('stage4_woods', { t: 0.25, lateral: -0.95 }, (p) => this._placeFlowerAt(p.x, p.z, 0xf28c5c, 1.05));
      this.builder.placeOnEdge('stage4_woods', { t: 0.78, lateral: -0.95 }, (p) => this._placeFlowerAt(p.x, p.z, 0xf2b84b, 1.05));
    }

    // =========================================================================
    // STAGE 5 (2:15-2:45): PERPENDICULAR CROSSING ACROSS SHALLOW CREEK (Consecutive jumps)
    // =========================================================================
    _buildBeat3RockyCreek() {
      // Clean perpendicular crossing straight ACROSS the shallow creek (2 flat river stepping stones!)
      this._addRiverBoulder(new THREE.Vector3(1.0, 0.35, -15.4), 2.1, { blossomAngle: 0.7 });
      this._addRiverBoulder(new THREE.Vector3(-0.6, 0.58, -20.8), 2.1, { blossomAngle: 2.3 });
      this._placeCairnAtTerrain(-4.8, -28.0, true);
    }

    // =========================================================================
    // STAGE 6 (2:45-3:30): WINDING WOODLAND TRAIL (Spatial awareness + quiet bench nook)
    // =========================================================================
    _buildBeat4WoodlandInterior() {
      this._placeCairnAtTerrain(-5.5, -65.2, true);
      this._placeCairnAtTerrain(-9.5, -88.2, false);

      this._placeFlowerAt(-15.5, -52.5, 0xf2b84b, 1.1);
      this._placeFlowerAt(8.5, -71.0, 0xef6c84, 1.1);
      this._placeFlowerAt(-12.5, -90.5, 0xf28c5c, 1.1);

      // Quiet optional discovery nook placed relative to the 'discovery_nook' LevelGraph node!
      this.builder.placeInNode('discovery_nook', { angle: -2.6, rFrac: 0.75 }, (p) => {
        const discBlossom = this.world.createBroadleafTree(0.88, true);
        this.builder.mountGround(discBlossom, {
          id: 'discovery-blossom-tree',
          x: p.x,
          z: p.z,
          embed: 0.2,
          layer: 'structure',
          solid: true,
          height: 4.0,
          footprint: { type: 'circle', radius: 0.5 },
          conflictPolicy: 'warn',
        });
      });

      this.builder.placeInNode('discovery_nook', { angle: 1.8, rFrac: 0.28 }, (p) => {
        this._addBench(p, 0.72);
        this.interactables.push({
          id: 'discovery-nook-bench', type: 'bench', position: new THREE.Vector3(p.x, p.y, p.z),
          seatPos: new THREE.Vector3(p.x, p.y, p.z).add(new THREE.Vector3(0.09, 0, -0.08)),
          seatYaw: Math.PI / 2 + 0.72,
          lookTarget: new THREE.Vector3(p.x, p.y, p.z).add(new THREE.Vector3(5, 1, -4.4)),
          camDist: 4.2, camFov: 58, camPitch: -0.12,
          radius: 2.4, promptText: 'Sit on Bench',
        });
      });
      this.builder.placeInNode('discovery_nook', { angle: 0.7, rFrac: 0.65 }, (p) => {
        this._placeCairnAtTerrain(p.x, p.z, true);
      });
      this.builder.placeInNode('discovery_nook', { angle: 2.9, rFrac: 0.3 }, (p) => {
        this._placeFlowerAt(p.x, p.z, 0xef6c84, 1.2);
      });
      this.builder.placeInNode('discovery_nook', { angle: -0.6, rFrac: 0.5 }, (p) => {
        this._placeFlowerAt(p.x, p.z, 0xf2b84b, 1.15);
      });
    }

    // =========================================================================
    // STAGE 7 (3:30-4:30): LENGTHWISE UPPER RIVER CROSSING & BROKEN BOARDWALK (Moderate platforming climax!)
    // =========================================================================
    _buildBeat5RockyAscent() {
      // Lengthwise upstream river hops (wider gaps, uneven heights, auto-grounded stones & fallen cedar log!)
      this._addRiverBoulder(new THREE.Vector3(3.4, 11.35, -111.8), 2.0, { blossomAngle: 0.6 });
      this._addRiverBoulder(new THREE.Vector3(0.4, 11.65, -117.2), 1.95, { blossomAngle: 2.4 });
      this._addLogCrossing(new THREE.Vector3(-1.8, 12.0, -124.2), 2.0, 7.6, 0.34);
      this._addRiverBoulder(new THREE.Vector3(-5.8, 12.45, -131.0), 1.95, { blossomAngle: -0.7 });
      this._addRiverBoulder(new THREE.Vector3(-7.0, 13.05, -136.6), 2.0, { blossomAngle: 2.2 });

      // North river exit -> Broken Hillside Timber Boardwalk (one crisp final leap onto the upper trail!)
      this._addBoxPlatform(new THREE.Vector3(-3.8, 14.3, -143.6), 3.0, 0.45, 5.6, -1.04, 'wood');
      this._addBoxPlatform(new THREE.Vector3(4.6, 15.9, -148.0), 3.0, 0.45, 5.6, -1.04, 'wood');

      this._placeCairnAtTerrain(14.5, -149.8, true);
    }

    // =========================================================================
    // STAGE 8 (4:30-5:00): TRAIL EMERGING FROM ENCLOSED WOODLAND (Mountain reveal)
    // =========================================================================
    _buildBeat6MountainReveal() {
      const y = 19.0;
      const campCenter = new THREE.Vector3(45.5, y, -152.0);

      // Stone overlook terrace right at the Eastern cliff rim (always extruded to bedrock!)
      const terrace = this._addBoxPlatform(new THREE.Vector3(55.4, y + 0.1, -152.0), 4.2, 'auto', 9.4, 0, 'stone');

      // Rustic Wooden Lookout Railing & Bench attached directly to the Overlook Terrace platform!
      const railGroup = new THREE.Group();
      for (const rz of [-4.4, -2.2, 0, 2.2, 4.4]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 1.15, 6), this.matDarkWood);
        post.position.set(0, 0.57, rz);
        post.castShadow = true;
        railGroup.add(post);
      }
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 9.1), this.matWood);
      topRail.position.set(0, 1.08, 0);
      topRail.castShadow = true;
      const midRail = topRail.clone();
      midRail.position.y = 0.62;
      railGroup.add(topRail, midRail);

      this.builder.mountOnPlatform(railGroup, terrace, {
        id: 'woodland-overlook-railing',
        localX: 1.8,
        localZ: 0,
        layer: 'structure',
        solid: true,
        height: 1.4,
        footprint: { type: 'box', halfW: 0.16, halfD: 4.65 },
      });

      this._addBench(new THREE.Vector3(55.0, y + 0.1, -152.0), 0);
      this.interactables.push({
        id: 'woodland-overlook-bench',
        type: 'bench',
        position: new THREE.Vector3(55.0, y + 0.1, -152.0),
        seatPos: new THREE.Vector3(55.12, y + 0.1, -152.0),
        seatYaw: Math.PI / 2,
        lookTarget: this.world.woodlandMountain.summit.clone().setY(86),
        camDist: 7.4,
        camFov: 72,
        camPitch: -0.44,
        boomPitch: 0.36,
        radius: 2.4,
        promptText: 'Sit on Bench',
      });

      const blossomTree = this.world.createBroadleafTree(0.95, true);
      this.builder.mountGround(blossomTree, {
        id: 'woodland-blossom-tree',
        x: 38.0,
        z: -157.5,
        embed: 0.1,
        layer: 'structure',
        solid: true,
        height: 4.4,
        footprint: { type: 'circle', radius: 0.55 },
        conflictPolicy: 'warn',
      });

      this._addPennantLine(new THREE.Vector3(38.5, y, -146.0), new THREE.Vector3(49.5, y, -146.0), 3.0);

      this._placeCairnAtTerrain(51.2, -157.2, true);

      const campFlowers = [
        [40.5, -147.5, 0xef6c84],
        [52.0, -148.2, 0xf2b84b],
        [49.0, -157.5, 0xf28c5c],
      ];
      for (const [fx, fz, col] of campFlowers) {
        this._placeFlowerAt(fx, fz, col, 1.1);
      }

      // Woodland Camp Trail Map Board with Arlo's note pinned to the top-right corner!
      this._addTrailMapBoard({
        id: 'trail-map-woodland',
        pos: new THREE.Vector3(48.8, y, -155.4),
        rotY: -0.55,
        locationTag: 'WOODLAND CAMP — FIRST RIDGE OVERLOOK',
        elevTag: 'FIRST RIDGE',
        notePin: { x: 569, y: 166, rot: 0.14 },
        note: {
          title: 'First Sight of the Peak',
          body:
            'There it is. All morning through the foothills you could barely see past the pines, and then the ridge opens and the whole mountain stands right across the valley.\n\nTake the path between the tent and the map board. Past the first missing planks, the boardwalk bends right. I like to take the rocks on the left. Around the bluff the boards disappear, and for a stretch all you can hear is the wind in the alders. Look for coral ribbons on the shelves above the clearing. Rest by the fire as long as you like—the mountain is not going anywhere.',
          signature: '- Arlo',
        },
      });

      this._addCampsiteFurnishings({
        id: 1,
        name: 'Woodland Camp',
        elevationLabel: 'First Ridge',
        pos: campCenter,
        tentOffset: new THREE.Vector3(-4.0, 0, -4.4),
        tentRot: 0.45,
        tentMat: this.matTentWarm,
        fireOffset: new THREE.Vector3(-0.5, 0, -1.0),
        spawnPos: new THREE.Vector3(39.0, y + 0.08, -152.0),
        triggerRadius: 11.5,
      });
    }

    _buildSlatePassage() {
      const sections = this.world.cave;
      const vertices = [], indices = [], colors = [];
      const stone = new THREE.Color(0x494452), seam = new THREE.Color(0x7a716a);
      const toothMat = new THREE.MeshToonMaterial({
        color: 0x3b3740, gradientMap: this.textures?.toonRamp,
      });
      // Vary the span, roof pitch and craggy inner walls along the cavern.
      // The outside returns below the floor, enclosing the rock at both mouths.
      const innerCount = 13;
      const count = 20;
      for (const [row, [cx, z, , w, roof]] of sections.entries()) {
        const tilt = Math.sin(row * 2.4);
        const isMouth = row === 0 || row === sections.length - 1;
        const profile = [
          [-w - 0.5, 3], [-w - 0.15, 8.6], [-w - 0.45, 11.8], [-w - 0.1, roof - 4.2],
          [-0.72 * w, roof - 1.7 + tilt], [-0.32 * w, roof - 0.35 + tilt * 0.5],
          [tilt * 0.7, roof + 0.35], [0.35 * w, roof - 0.4 - tilt * 0.5],
          [0.70 * w, roof - 1.6 - tilt], [w + 0.1, roof - 3.8],
          [w + 0.45, 11.6], [w + 0.15, 8.6], [w + 0.5, 3],
          [w + 8, 3], [w + 6, roof + 1], [w + 3, roof + 4],
          [-2, roof + 6], [-w - 2, roof + 4], [-w - 6, roof], [-w - 8, 3],
        ];
        for (let i = 0; i < count; i++) {
          let [x, y] = profile[i];
          const rough = Math.sin(i * 7 + row * 4.3);
          const outer = i >= innerCount;
          let dz = 0;
          if (outer) {
            x += rough * 1.5;
            y += rough * 2;
            dz = rough * 1.9;
          } else if (!isMouth) {
            // Outward-only wall relief and upward roof relief preserve clear passage.
            if (i <= 3) x -= Math.abs(rough) * 0.75;
            else if (i >= 9) x += Math.abs(rough) * 0.75;
            else y += Math.abs(rough) * 0.65;
            if (i > 0 && i < innerCount - 1) y += rough * 0.35;
            dz = rough * 0.35;
          }
          vertices.push(cx + x, y, z + dz);
          const tint = stone.clone().lerp(seam, 0.45 + rough * 0.32);
          if (!outer && !isMouth) tint.multiplyScalar(0.55);
          colors.push(tint.r, tint.g, tint.b);
          if (!row) continue;
          const a = (row - 1) * count + i, b = (row - 1) * count + (i + 1) % count;
          indices.push(a, b, a + count, b, b + count, a + count);
        }
        if (!row) continue;
        const [px, pz, , pw] = sections[row - 1];
        for (const side of [-1, 1]) {
          const x0 = px + side * pw, x1 = cx + side * w;
          const yaw = Math.atan2(x0 - x1, pz - z);
          // Keep the inner face of each collider on the corresponding wall.
          this.builder.registry.register({
            id: `cave-${row}-${side}`, layer: 'structure', type: 'box',
            cx: (x0 + x1) / 2 + side * Math.cos(yaw),
            cz: (pz + z) / 2 - side * Math.sin(yaw), rotY: yaw,
            halfW: 1, halfD: Math.hypot(x1 - x0, z - pz) / 2 + 0.12,
            minY: 3, maxY: roof, solid: true,
          });
          // Dark cave stalactites descend from the shoulders, clear of the jump arcs.
          if (row < sections.length - 1) {
            for (let j = 0; j < 3; j++) {
              const length = 1.6 + 1.4 * Math.abs(Math.cos(row * 1.7 + j * 4));
              const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.42 + 0.16 * j, length, 5), toothMat);
              tooth.rotation.z = Math.PI + 0.12 * tilt;
              tooth.position.set(cx + side * (w * 0.64 + j * 0.34), roof - 0.5 - side * tilt - length / 2, z + (j - 1) * 0.55);
              this.scene.add(tooth);
            }
          }
        }
      }
      // Close both cave mouths cleanly between inner and outer rings.
      const endCaps = [
        [0, 19, 1, 19], [1, 19, 2, 18], [2, 18, 3, 18], [3, 18, 4, 17],
        [4, 17, 5, 17], [5, 17, 6, 16], [6, 16, 7, 15], [7, 15, 8, 15],
        [8, 15, 9, 14], [9, 14, 10, 14], [10, 14, 11, 13], [11, 13, 12, 13],
      ];
      for (const end of [0, (sections.length - 1) * count]) {
        for (const [i0, o0, i1, o1] of endCaps) {
          indices.push(end + i0, end + o0, end + i1);
          if (o0 !== o1) indices.push(end + o0, end + o1, end + i1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const shell = new THREE.Mesh(geo, new THREE.MeshToonMaterial({
        vertexColors: true, side: THREE.DoubleSide, gradientMap: this.textures?.toonRamp,
      }));
      shell.receiveShadow = shell.castShadow = true;
      this.scene.add(shell);
      this.cameraOccluders.push(shell);

      // Full-width cave rock shelves keyed seamlessly into both cavern walls,
      // matching the cave stone palette so they read as natural fractured strata.
      const shelfMat = new THREE.MeshToonMaterial({
        vertexColors: true, gradientMap: this.textures?.toonRamp,
      });
      const shelves = [
        [-9, -341.1, 10.1, 1.05], [-13, -344.5, 11.5, 1.15],
        [-17, -348.5, 12.9, 1.25], [-17, -353.0, 11.5, 1.20],
        [-13, -357.0, 9.8, 1.20], [-10, -361.2, 11.4, 1.25],
        [-11, -365.4, 10.7, 1.15], [-8, -368.9, 9.9, 1.05],
      ];
      for (const [row, [rx, z, topY, halfD]] of shelves.entries()) {
        const w = sections[row][3];
        const halfW = w + 2.4;
        const width = halfW * 2;
        const depth = halfD * 2;
        const cx = rx + this.world.caveOffset;
        this.builder.mountExtruded(height => {
          const group = new THREE.Group();
          const boxGeo = new THREE.BoxGeometry(width, height, depth, 10, 4, 3);
          const pos = boxGeo.attributes.position;
          const vColors = new Float32Array(pos.count * 3);
          for (let j = 0; j < pos.count; j++) {
            const vx = pos.getX(j);
            const vy = pos.getY(j);
            let vz = pos.getZ(j);
            const topFrac = THREE.MathUtils.clamp((vy + height / 2) / Math.max(0.01, height), 0, 1);
            const isTop = vy > height / 2 - 0.05;
            if (Math.abs(vz) > halfD * 0.45) {
              const signZ = Math.sign(vz);
              const wave = 0.24 * Math.sin(vx * 0.65 + row * 2.1) + 0.14 * Math.cos(vx * 1.35 - row * 1.3);
              const strata = (1 - topFrac) * (0.42 + 0.16 * Math.sin(vy * 1.9 + vx * 0.4 + row));
              vz += (isTop ? wave * 0.5 : wave) + signZ * strata;
            }
            pos.setXYZ(j, vx, vy, vz);
            const rough = Math.sin(vx * 0.8 + vy * 1.4 + row * 3.1);
            const tint = stone.clone().lerp(seam, 0.42 + rough * 0.26);
            tint.multiplyScalar(isTop ? 0.66 : 0.46 + 0.14 * topFrac);
            vColors[j * 3] = tint.r;
            vColors[j * 3 + 1] = tint.g;
            vColors[j * 3 + 2] = tint.b;
          }
          boxGeo.setAttribute('color', new THREE.Float32BufferAttribute(vColors, 3));
          boxGeo.computeVertexNormals();
          const rock = new THREE.Mesh(boxGeo, shelfMat);
          rock.position.y = -height / 2;
          rock.castShadow = rock.receiveShadow = true;
          group.add(rock);
          this.cameraOccluders.push(rock);
          return group;
        }, {
          type: 'box', x: cx, z, topY, halfW, halfD, minDepth: 2.0, surface: 'stone',
        });
      }
    }

    _buildBrokenStairs() {
      const run = 0.5, rise = 0.25, width = 3.6;
      const pitch = Math.atan2(rise, run);
      const upperStart = 32;
      const timber = (w, h, d, x, y, z, mat = this.matDarkWood, parent = this.scene) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        mesh.position.set(x, y, z);
        mesh.castShadow = mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
      };

      // Both remnants follow the same line. Treads 14–31 fell with the stringers.
      for (const [first, last] of [[0, 13], [upperStart, 55]]) {
        const mid = (first + last) / 2;
        const span = (last - first) * Math.hypot(run, rise);
        for (let i = first; i <= last; i++) {
          this.builder.mountSpan(() => {
            const group = new THREE.Group();
            const plank = timber(width, 0.16, run - 0.016, 0, -0.08, 0, this.matWood, group);
            this.cameraOccluders.push(plank);
            return group;
          }, {
            x: 6, z: -390 - i * run, topY: 9.8 + i * rise,
            width, depth: run, deckHeight: 0.16, surface: 'wood',
          });
        }
        for (const side of [-1, 1]) {
          const x = 6 + side * 1.52;
          const y = 9.8 + mid * rise, z = -390 - mid * run;
          timber(0.23, 0.34, span + 0.65, x, y - 0.27, z).rotation.x = pitch;
          // Keep a bearing post below the open end even where the railing has snapped.
          if (side > 0) {
            const end = first || last;
            const pz = -390 - end * run;
            const ground = this.world.getGrottoGroundHeight(x, pz);
            const top = 9.55 + end * rise;
            timber(0.23, top - ground, 0.23, x, (ground + top) / 2, pz);
            this.builder.registry.register({ layer: 'structure', type: 'box', cx: x, cz: pz,
              halfW: 0.115, halfD: 0.115, minY: ground, maxY: top, solid: true });
          }
          // Leave the last few treads open on the rock side for the transfer.
          const a = first && side > 0 ? 43 : first;
          const b = last - (!first && side > 0 ? 4 : 0);
          for (const i of [a, Math.floor((a + b) / 2), b]) {
            const pz = -390 - i * run, top = 10.85 + i * rise;
            const base = this.world.getGrottoGroundHeight(x, pz) - 0.2;
            timber(0.16, top - base, 0.16, x, (top + base) / 2, pz);
          }
          const center = (a + b) / 2;
          timber(0.18, 0.14, (b - a) * Math.hypot(run, rise) + 0.25,
            x, 10.85 + center * rise, -390 - center * run, this.matWood).rotation.x = pitch;
          this.builder.registry.register({ layer: 'structure', type: 'box',
            cx: x, cz: -390 - center * run, halfW: 0.1, halfD: (b - a) * run / 2 + 0.12,
            minY: 9.5 + a * rise, maxY: 11 + b * rise, solid: true });
          // Splintered stubs projecting into the missing flight.
          if (side > 0) continue;
          const broken = first ? a : b;
          const direction = first ? 1 : -1;
          timber(0.13, 0.13, 1.05, x, 10.65 + broken * rise,
            -390 - broken * run + direction * 0.48).rotation.x = direction * 0.48;
        }
      }

      // Top timber landing that turns 90° right onto the trail toward Slate Camp
      // instead of dumping the player straight toward the trees.
      const landZ = -418.95, landY = 23.8, landW = 3.6, landD = 2.4;
      const landRailY = landY + 1.05;
      this.builder.mountSpan(() => {
        const group = new THREE.Group();
        for (const side of [-1, 1]) {
          timber(0.23, 0.26, landD - 0.1, side * 1.52, -0.22, 0, this.matDarkWood, group);
        }
        const plankCount = 5;
        const pDepth = landD / plankCount;
        for (let p = 0; p < plankCount; p++) {
          const pz = -landD / 2 + (p + 0.5) * pDepth;
          const plank = timber(landW, 0.16, pDepth - 0.02, 0, -0.08, pz, this.matWood, group);
          this.cameraOccluders.push(plank);
        }
        return group;
      }, {
        x: 6, z: landZ, topY: landY, width: landW, depth: landD, deckHeight: 0.16, surface: 'wood',
      });
      // Corner posts + wrap-around west & north railings guiding the exit right (+X)
      const westX = 6 - 1.52, eastX = 6 + 1.52, northZ = landZ - landD / 2 + 0.16;
      for (const [px, pz, topY] of [
        [westX, northZ, landRailY],
        [eastX, northZ, landRailY],
      ]) {
        const base = (this.world.getGrottoGroundHeight(px, pz) || landY - 0.3) - 0.25;
        timber(0.16, topY - base, 0.16, px, (topY + base) / 2, pz);
      }
      // West rail connecting tread 55 post (z = -417.5) to NW corner post (z = northZ)
      const westRailLen = Math.abs(northZ - -417.5);
      timber(0.18, 0.14, westRailLen + 0.16, westX, landRailY, (-417.5 + northZ) / 2, this.matWood);
      this.builder.registry.register({ layer: 'structure', type: 'box',
        cx: westX, cz: (-417.5 + northZ) / 2, halfW: 0.1, halfD: westRailLen / 2 + 0.1,
        minY: landY, maxY: landRailY + 0.15, solid: true });
      // North rail closing off the far edge toward the tree
      const northRailLen = eastX - westX;
      timber(northRailLen + 0.16, 0.14, 0.18, 6, landRailY, northZ, this.matWood);
      this.builder.registry.register({ layer: 'structure', type: 'box',
        cx: 6, cz: northZ, halfW: northRailLen / 2 + 0.1, halfD: 0.1,
        minY: landY, maxY: landRailY + 0.15, solid: true });
      // Two wide east steps leading cleanly down onto the footpath toward Slate Camp
      for (const [idx, stepY] of [[0, 23.66], [1, 23.52]]) {
        const sx = 6 + landW / 2 + 0.275 + idx * 0.55;
        this.builder.mountSpan(() => {
          const group = new THREE.Group();
          const plank = timber(0.55, 0.16, 2.0, 0, -0.08, 0, this.matWood, group);
          this.cameraOccluders.push(plank);
          return group;
        }, {
          x: sx, z: landZ, topY: stepY,
          width: 0.55, depth: 2.0, deckHeight: 0.16, surface: 'wood',
        });
      }

      // A cross-braced timber bent exposes the snapped end against the cliff.
      // Keep the east edge open beyond the bent for the transfer from the ledges.
      const noseZ = -390 - upperStart * run, noseY = 9.8 + upperStart * rise;
      const footY = this.world.getGrottoGroundHeight(6, noseZ);
      timber(3.5, 0.28, 0.3, 6, noseY - 0.54, noseZ);
      timber(3.3, 0.19, 0.2, 6, footY + 0.8, noseZ);
      const braceRise = noseY - 0.6 - (footY + 0.8);
      for (const side of [-1, 1]) {
        const brace = timber(0.18, Math.hypot(3.04, braceRise), 0.14,
          6, footY + 0.8 + braceRise / 2, noseZ + side * 0.17);
        brace.rotation.z = side * Math.atan2(3.04, braceRise);
      }
      this.builder.registry.register({ layer: 'structure', type: 'box',
        cx: 6, cz: noseZ, halfW: 1.7, halfD: 0.24,
        minY: footY, maxY: noseY - 0.35, solid: true });
      timber(0.16, 1.15, 0.16, 7.52, noseY + 0.45, noseZ);
      timber(0.16, 0.16, 1.6, 7.52, noseY + 1.38, noseZ - 0.68, this.matWood).rotation.x = pitch;
      this.builder.registry.register({ layer: 'structure', type: 'box', cx: 7.52,
        cz: noseZ - 0.68, halfW: 0.1, halfD: 0.8, minY: noseY, maxY: noseY + 1.8, solid: true });

      // A fallen panel still holds several treads. The rest have pulled loose.
      const wreck = new THREE.Group();
      const wreckY = this.world.getGrottoGroundHeight(5.6, -400);
      for (const side of [-1, 1]) timber(0.23, 0.3, 3.6, side * 1.52, -0.31, 0, this.matDarkWood, wreck);
      for (const i of [-3, -2, 0, 1, 2]) {
        timber(width, 0.16, 0.48, 0, -0.08, i * run, this.matWood, wreck).rotation.y = i * 0.012;
      }
      this.builder.mountSpan(() => wreck, {
        x: 5.6, z: -400, rotY: -0.38, width, depth: 3.6,
        topY: wreckY + 0.34, deckHeight: 0.46, surface: 'wood',
      });
      for (const [x, z, len, angle] of [[3, -398, 2.3, 0.7], [7, -402.6, 3.5, -0.2],
        [4, -402.4, 2.1, -0.65], [8.2, -399, 3, 1.1], [5, -397.6, 1.8, 0.12]]) {
        const y = this.world.getGrottoGroundHeight(x, z);
        timber(len, 0.16, 0.46, x, y + 0.08, z, this.matWood).rotation.y = angle;
      }
      timber(0.17, 0.16, 4.8, 5, wreckY + 0.42, -400).rotation.y = 0.76;

      // Wide, shallow treads keyed into the same rock buttress.
      const beds = [
        [11.8, -396.7, 14.75, 6.4], [12.8, -399, 16.5, 7.4],
        [12, -401.3, 18.25, 7.1], [12.8, -403.6, 19.75, 7.8],
        [11.8, -405.9, 20.95, 6.8],
      ];
      for (const [i, [x, z, y, w]] of beds.entries()) {
        const depth = 2.3;
        const ledge = this.builder.mountExtruded(height => {
          const group = new THREE.Group();
          const layer = (top, thickness, material) => {
            const geo = new THREE.BoxGeometry(w, thickness, depth, 5, 1, 1);
            const pos = geo.attributes.position;
            for (let j = 0; j < pos.count; j++) {
              const vx = pos.getX(j), vy = pos.getY(j), vz = pos.getZ(j);
              // Fractured edges and a recessed underside leave a distinct lip.
              const bevel = vy < 0 ? 0.17 : 0;
              pos.setXYZ(j, vx + 0.16 * Math.sin(i + vz) - (vx / w) * 2 * bevel,
                vy, vz + (vz > 0 ? 0.1 * Math.sin(vx + i) - bevel : -0.32));
            }
            geo.computeVertexNormals();
            const rock = new THREE.Mesh(geo, material);
            rock.position.y = -top - thickness / 2;
            rock.castShadow = rock.receiveShadow = true;
            group.add(rock);
            this.cameraOccluders.push(rock);
          };
          layer(0, 0.34, this.matSlate);
          layer(0.34, height - 0.34, this.matCliffRock);
          return group;
        }, { type: 'box', x, z, topY: y, halfW: w / 2, halfD: depth / 2,
          minDepth: 2, surface: 'stone' });
        if (i === 0 || i === 4) this._placeCairnOn(ledge, { u: 0.78, v: 0 });
      }
      this._placeCairnAtTerrain(12, -409, true);
      this._placeCairnAtTerrain(15, -425, true);
    }

    _buildWoodlandOne() {
      const V = THREE.Vector3;
      this._placeCairnAtTerrain(46.6, -162, true);
      this._placeCairnAtTerrain(26, -179, false);
      this._placeCairnAtTerrain(18.3, -195, false);

      // Each polyline is continuous. Only a new run can introduce a break.
      this._addBoardwalk([[20, -190], [20, -192], [20, -194], [20, -196], [20, -198], [20, -207]],
        [10.25, 10, 9.75, 9.5, 9.25]);
      this._addBoardwalk([[20, -209.4], [20, -220], [26, -226]]);
      this._addBoardwalk([[28.3, -228.3], [36, -236], [46, -236], [46, -241]]);
      this._addBoardwalk([[46, -244], [46, -250], [36, -250], [18, -268], [13, -270]]);

      // Two scrambles linked by a quiet walk around the far side of the ridge.
      const spur = [
        [15.5, -218, 10.1, 2.1], [11, -221, 11.4, 2.5], [6, -222, 12.8, 2.8],
        [1, -224, 14.2, 2.9], [-4, -226, 15.5, 3.1], [-9, -228, 16, 3.3],
        [-14, -231, 16.4, 3.2],
        [-12, -252, 16.3, 3.2], [-7, -254, 17.3, 3], [-2, -255, 16.5, 2.8],
        // Curve back toward the clearing so the last jump faces the onward trail.
        [3, -256, 15, 2.8], [8, -256.5, 13.6, 2.7], [12.5, -259, 12, 2.5], [12, -264, 10.9, 2.1],
      ];
      for (const [i, [x, z, y, r]] of spur.entries()) {
        const rock = this._addRiverBoulder(new V(x, y, z), r, { slate: true });
        if ([0, 6, 7, 13].includes(i)) {
          this._placeCairnOn(rock, { angle: i === 13 ? 0 : i === 0 ? Math.PI / 2 : Math.PI, rFrac: 0.72 });
        }
      }
      this._placeCairnAtTerrain(-27, -242, true);

      this._placeCairnAtTerrain(17, -266, true);
      this._addBench(new V(6, 9, -278), 0.69);
      this.interactables.push({
        id: 'alder-fen-bench',
        type: 'bench',
        position: new V(6, 9, -278),
        seatPos: new V(6.09, 9, -278.08),
        seatYaw: Math.PI / 2 + 0.69,
        lookTarget: new V(17.2, 14.2, -285.6),
        camDist: 7.4,
        camFov: 64,
        camPitch: -0.34,
        radius: 2.4,
        promptText: 'Sit on Bench',
      });
      this._buildAlderFenCascade();
      for (const [x, z] of [[1, -276], [2, -275], [8, -279], [12, -278], [7, -265], [5, -266]]) {
        this._placeFlowerAt(x, z, 0xffdc88, 1.35);
      }
      this._placeCairnAtTerrain(-4, -292, true);
      this._placeCairnAtTerrain(12, -309, false);
      // Second fork: three short breaks across the reed beds, or dry rock under cover.
      this._placeCairnAtTerrain(4, -326, true);

      this._buildSlatePassage();
      this._addBoardwalk([[6, -327], [17, -338], [17, -344.5]]);
      this._addBoardwalk([[17, -347.5], [17, -351], [24, -351]]);
      this._addBoardwalk([[27, -351], [35, -351], [40, -356], [40, -365], [25, -365], [19, -371]]);
      this._addBoardwalk([[17, -373], [6, -384]]);
      this._placeCairnAtTerrain(4, -385, true);
      this._buildBrokenStairs();
      this._addTrailMapBoard({
        id: 'trail-map-slate', pos: new V(24, 27, -433), rotY: -0.85,
        locationTag: 'SLATE CAMP — ABOVE ALDER FEN', elevTag: 'SLATE RIDGE',
        notePin: { x: 569, y: 166, rot: -0.12 },
        note: {
          title: 'Above the Alders',
          body: 'I came up here with wet socks and a pocket full of alder cones. I hung the socks by the fire. The cones opened in the warmth.\n\nThere are tiny winged seeds all through my bedroll now.',
          signature: '- Arlo',
        },
      });
      this._addCampsiteFurnishings({
        id: 2, name: 'Slate Camp', elevationLabel: 'Above Alder Fen',
        pos: new V(19, 27, -433), spawnPos: new V(22, 27.08, -430), triggerRadius: 7,
        tentOffset: new V(-4, 0, -3), tentRot: 0.75, tentMat: this.matTentTeal,
        fireOffset: new V(0, 0, -1),
      });
    }

    update(dt, time, playerPos) {
      for (const foam of this.rapids) {
        foam.position.x -= dt * 5;
        if (foam.position.x < -30) foam.position.x += 137.5;
        foam.visible = this.world.getWaterLevel(foam.position.x,foam.position.z) !== null;
      }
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

      for (const mat of this.waterfallMaterials) {
        if (mat.uniforms && mat.uniforms.uTime) mat.uniforms.uTime.value = time;
      }

      for (const m of this.waterfallMist) {
        const t = (time * m.speed + m.offset) % 1;
        m.mesh.position.set(
          m.origin.x + Math.sin(time * 1.4 + m.offset * 8) * 0.45 + m.driftX * t,
          m.origin.y + t * m.rise,
          m.origin.z + Math.cos(time * 1.2 + m.offset * 8) * 0.45 + m.driftZ * t
        );
        m.mesh.scale.setScalar(m.baseScale * (0.55 + t * 1.35));
        m.mesh.material.opacity = Math.sin(t * Math.PI) * 0.34;
      }

      for (const rp of this.waterfallRipples) {
        const t = (time * 0.55 + rp.offset) % 1;
        rp.mesh.scale.setScalar(0.35 + t * 1.85);
        rp.mesh.material.opacity = (1 - t) * 0.52;
      }
    }

    _buildAlderFenCascade() {
      const V = THREE.Vector3;
      const ramp = this.textures ? this.textures.toonRamp : null;
      const wetSlateMat = new THREE.MeshToonMaterial({ color: 0x3b4858, gradientMap: ramp });
      const mossyRockMat = new THREE.MeshToonMaterial({ color: 0x52645a, gradientMap: ramp });

      // Animated Wind Waker HD cel-shaded flowing water shader (used for creek ribbons & falls)
      const fogColor = this.scene.fog ? this.scene.fog.color : new THREE.Color(0xc8dce8);
      const fogDensity = this.scene.fog ? this.scene.fog.density : 0.0022;
      const makeWaterMat = (speed, isFall) => {
        const mat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: {
            uTime: { value: 0 },
            uSpeed: { value: speed },
            uIsFall: { value: isFall ? 1.0 : 0.0 },
            uDeepColor: { value: new THREE.Color(0x1f7f8c) },
            uBrightColor: { value: new THREE.Color(0x63c9d4) },
            uFoamColor: { value: new THREE.Color(0xf4fbff) },
            uFogColor: { value: fogColor },
            uFogDensity: { value: fogDensity },
          },
          vertexShader: `
            varying vec2 vUv;
            varying float vFogDepth;
            void main() {
              vUv = uv;
              vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
              vFogDepth = -mvPos.z;
              gl_Position = projectionMatrix * mvPos;
            }
          `,
          fragmentShader: `
            uniform float uTime;
            uniform float uSpeed;
            uniform float uIsFall;
            uniform vec3 uDeepColor;
            uniform vec3 uBrightColor;
            uniform vec3 uFoamColor;
            uniform vec3 uFogColor;
            uniform float uFogDensity;
            varying vec2 vUv;
            varying float vFogDepth;
            void main() {
              float t = uTime * uSpeed;
              float flowV = vUv.y * (uIsFall > 0.5 ? 2.6 : 4.5) - t;
              float streak1 = sin(vUv.x * 16.0 + sin(flowV * 2.2) * 0.7) * 0.5 + 0.5;
              float streak2 = sin(vUv.x * 28.0 - flowV * 3.1) * 0.5 + 0.5;
              float band = smoothstep(0.32, 0.68, streak1 * 0.65 + streak2 * 0.35);
              vec3 col = mix(uDeepColor, uBrightColor, band);

              float foamStreak = smoothstep(0.74, 0.92, streak1 * streak2 + sin(flowV * 4.5 + vUv.x * 9.0) * 0.18);
              float edgeFoam = (1.0 - smoothstep(0.0, 0.18, vUv.x)) + (1.0 - smoothstep(0.0, 0.18, 1.0 - vUv.x));
              float crestFoam = uIsFall > 0.5
                ? (1.0 - smoothstep(0.0, 0.14, vUv.y)) * 0.85 + (1.0 - smoothstep(0.0, 0.18, 1.0 - vUv.y)) * 0.95
                : 0.0;
              float foam = clamp(foamStreak * 0.75 + edgeFoam * 0.45 + crestFoam, 0.0, 1.0);
              col = mix(col, uFoamColor, foam);

              float edgeAlpha = smoothstep(0.0, 0.12, vUv.x) * smoothstep(0.0, 0.12, 1.0 - vUv.x);
              float alpha = clamp((0.76 + foam * 0.22) * edgeAlpha, 0.0, 0.95);
              float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
              col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
              gl_FragColor = vec4(col, alpha);
              #include <tonemapping_fragment>
              #include <encodings_fragment>
            }
          `,
        });
        this.waterfallMaterials.push(mat);
        return mat;
      };

      const fallMat = makeWaterMat(2.4, true);
      const creekMat = makeWaterMat(1.15, false);

      // Helper: build a smooth water ribbon along 3D waypoints with half-widths
      const buildRibbon = (pts, mat) => {
        const positions = [];
        const uvs = [];
        const indices = [];
        let dist = 0;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          const prev = pts[Math.max(0, i - 1)];
          const next = pts[Math.min(pts.length - 1, i + 1)];
          if (i > 0) dist += Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z);
          let tx = next.x - prev.x;
          let tz = next.z - prev.z;
          const len = Math.hypot(tx, tz) || 1;
          tx /= len;
          tz /= len;
          // Perpendicular horizontal side vector
          const sx = -tz;
          const sz = tx;
          const w = p.w;
          const v = dist * 0.22;
          positions.push(
            p.x - sx * w, p.y, p.z - sz * w,
            p.x, p.y + (p.crown || 0), p.z,
            p.x + sx * w, p.y, p.z + sz * w
          );
          uvs.push(0, v, 0.5, v, 1, v);
          if (i < pts.length - 1) {
            const r0 = i * 3;
            const r1 = (i + 1) * 3;
            indices.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
            indices.push(r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, mat);
        this.scene.add(mesh);
        return mesh;
      };

      const segsX = 6;
      // Helper: parabolic waterfall sheet between top lip and landing pool
      const buildFallSheet = (top, bot, topW, botW, archOut) => {
        const segsY = 12;
        const positions = [];
        const uvs = [];
        const indices = [];
        let dx = bot.x - top.x;
        let dz = bot.z - top.z;
        const hLen = Math.hypot(dx, dz) || 1;
        dx /= hLen;
        dz /= hLen;
        const sx = -dz;
        const sz = dx;

        for (let iy = 0; iy <= segsY; iy++) {
          const v = iy / segsY;
          // Parabolic trajectory: water shoots gently forward then accelerates downward
          const hFrac = Math.pow(v, 0.72);
          const yFrac = v * v * 0.72 + v * 0.28;
          const cx = THREE.MathUtils.lerp(top.x, bot.x, hFrac) + dx * Math.sin(v * Math.PI) * archOut;
          const cz = THREE.MathUtils.lerp(top.z, bot.z, hFrac) + dz * Math.sin(v * Math.PI) * archOut;
          const cy = THREE.MathUtils.lerp(top.y, bot.y, yFrac);
          const halfW = THREE.MathUtils.lerp(topW, botW, v);

          for (let ix = 0; ix <= segsX; ix++) {
            const u = ix / segsX;
            const side = (u - 0.5) * 2;
            const bulge = (1 - side * side) * 0.16;
            positions.push(
              cx + sx * side * halfW + dx * bulge,
              cy,
              cz + sz * side * halfW + dz * bulge
            );
            uvs.push(u, v);
          }
        }
        const stride = segsX + 1;
        for (let iy = 0; iy < segsY; iy++) {
          for (let ix = 0; ix < segsX; ix++) {
            const a = iy * stride + ix;
            const b = (iy + 1) * stride + ix;
            const c = a + 1;
            const d = b + 1;
            indices.push(a, b, c, c, b, d);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, fallMat);
        this.scene.add(mesh);
        return mesh;
      };

      const rocks = [];
      // Helper: place sculpted dark wet-slate / mossy rock outcrops (scenic hillside backdrop)
      const addRock = (x, y, z, rx, ry, rz, mat = wetSlateMat, rotY = 0) => {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), mat);
        rock.position.set(x, y, z);
        rock.scale.set(rx, ry, rz);
        rock.rotation.set(0.15 * Math.sin(x), rotY, 0.12 * Math.cos(z));
        rock.castShadow = true;
        rock.receiveShadow = true;
        rocks.push(rock);
      };

      // 1. Upper mountain spring & rocky creek winding down the ridge into the upper cascade lip
      const upperCreekCoords = [
        [27.0, -291.6, 0.55],
        [25.2, -291.2, 0.72],
        [23.4, -290.5, 0.85],
        [21.6, -289.7, 0.95],
        [19.8, -288.9, 1.05],
      ];
      const upperPts = upperCreekCoords.map(([x, z, w]) => {
        const gy = this.world.getGrottoGroundHeight(x, z);
        return { x, y: (gy !== null ? gy : 21) + 0.18, z, w, crown: 0.05 };
      });
      buildRibbon(upperPts, creekMat);

      // Rocky creek banks & spring headwall boulders high on the slope
      const springY = this.world.getGrottoGroundHeight(27.6, -291.8) || 31;
      addRock(28.0, springY + 0.6, -292.0, 2.2, 1.6, 1.9, mossyRockMat, 0.5);
      addRock(26.6, springY - 0.2, -293.0, 1.7, 1.3, 1.4, wetSlateMat, 1.1);
      addRock(24.4, (this.world.getGrottoGroundHeight(24.4, -289.4) || 26) + 0.2, -289.4, 1.3, 0.9, 1.1, mossyRockMat, 0.3);
      addRock(22.4, (this.world.getGrottoGroundHeight(22.4, -291.6) || 24) + 0.3, -291.6, 1.5, 1.1, 1.3, wetSlateMat, 0.8);
      addRock(20.8, (this.world.getGrottoGroundHeight(20.8, -287.6) || 20) + 0.2, -287.6, 1.3, 1.0, 1.2, mossyRockMat, 1.4);

      // 2. Sculpted dark slate cliff cleft & mid-ledge framing the two-tier cascade
      // Upper fall lip + flanking buttresses
      const upperLip = new V(19.6, upperPts[upperPts.length - 1].y - 0.1, -288.7);
      const midPool = new V(17.2, 14.9, -285.8);
      const mainLip = new V(16.7, 14.85, -285.3);
      const pool = this.world.plungePool;
      const [px,pz] = pool.points[1];
      const poolY = this.world.getWaterLevel(px,pz);
      const plungePos = new V(px, poolY ?? this.world.getGrottoGroundHeight(px,pz), pz);

      // Dark wet rock backdrop behind upper & lower falls so the water pours down carved slate
      addRock(18.9, 17.2, -287.8, 2.3, 3.2, 1.8, wetSlateMat, 0.69);
      addRock(16.0, 11.8, -284.4, 2.9, 3.4, 2.1, wetSlateMat, 0.69);
      // Flanking rocky cleft walls on left (NW) & right (SE) of the cascade
      addRock(17.1, 17.6, -289.2, 1.8, 2.8, 1.6, mossyRockMat, 0.4);
      addRock(20.6, 17.0, -286.6, 1.9, 2.6, 1.7, mossyRockMat, 1.1);
      addRock(14.2, 12.2, -286.0, 2.1, 3.1, 1.8, wetSlateMat, 0.2);
      addRock(17.8, 11.6, -282.6, 2.2, 2.7, 1.8, mossyRockMat, 0.9);
      // Mid-tier rocky shelf & catch basin lip
      addRock(17.2, 14.3, -285.8, 2.0, 0.95, 1.7, wetSlateMat, 0.69);

      // Upper & lower animated waterfall curtains
      const upper = buildFallSheet(upperLip, midPool, 0.95, 1.25, 0.45);
      const lower = buildFallSheet(mainLip, plungePos, 1.15, 1.65, 0.55);
      // Join the actual edge rows, including the curved front of each lip.
      const ledge = new THREE.BufferGeometry();
      const a = upper.geometry.attributes.position, b = lower.geometry.attributes.position;
      const row = segsX+1;
      const strip = [], uv = [], faces = [];
      for (let i=0;i<row;i++) {
        const j = a.count-row+i;
        strip.push(a.getX(j),a.getY(j),a.getZ(j),b.getX(i),b.getY(i),b.getZ(i));
        uv.push(i/(row-1),0,i/(row-1),1);
        const k = 2*i;
        if (i+1<row) faces.push(k,k+1,k+2,k+2,k+1,k+3);
      }
      ledge.setAttribute('position',new THREE.Float32BufferAttribute(strip,3));
      ledge.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      ledge.setIndex(faces);
      const shelf = new THREE.Mesh(ledge,creekMat);
      this.scene.add(shelf);
      const sheets = [upper,shelf,lower];

      // Mossy river boulders & pebbles framing the plunge pool rim
      const rimRocks = [
        [11.3, 9.25, -282.1, 0.95, 0.55, 0.85, mossyRockMat],
        [11.8, 9.15, -280.0, 0.72, 0.42, 0.65, wetSlateMat],
        [13.0, 9.12, -278.9, 0.65, 0.36, 0.58, mossyRockMat],
        [14.9, 9.18, -283.6, 1.05, 0.62, 0.88, wetSlateMat],
        [16.2, 9.22, -282.2, 0.85, 0.48, 0.78, mossyRockMat],
        [12.4, 9.35, -283.5, 1.15, 0.75, 0.95, wetSlateMat],
      ];
      for (const [rx, ry, rz, sx, sy, sz, mat] of rimRocks) {
        addRock(rx, ry, rz, sx, sy, sz, mat, rx * 0.7);
      }

      // The water shader only animates colour. Support planes enclosing all
      // sheet vertices therefore enclose every triangle for the entire fall.
      const dx = plungePos.x-upperLip.x, dz = plungePos.z-upperLip.z;
      const run = Math.hypot(dx,dz);
      const planes = [
        new V(dx/run, run/(upperLip.y-plungePos.y), dz/run).normalize(),
        new V(-dz/run,0,dx/run), new V(dz/run,0,-dx/run),
        new V(0,1,0), new V(0,-1,0), new V(-dx/run,0,-dz/run),
      ].map(normal => {
        let limit = Infinity;
        for (const sheet of sheets) {
          const p = sheet.geometry.attributes.position;
          for (let i=0;i<p.count;i++) {
            limit = Math.min(limit,normal.x*p.getX(i)+normal.y*p.getY(i)+normal.z*p.getZ(i));
          }
        }
        return {normal, limit:limit-.06};
      });
      for (const rock of rocks) {
        // Choose one outside half-space for the whole solid. Projecting
        // individual vertices onto different faces could bridge the channel.
        const gap = plane => plane.limit-plane.normal.dot(rock.position);
        const plane = planes.reduce((a,b) => gap(a)>gap(b) ? a : b);
        const n = plane.normal;
        if (gap(plane)<.15) rock.position.addScaledVector(n,gap(plane)-.15);
        rock.updateMatrixWorld(true);
        const local = (x,y,z) => n.dot(rock.localToWorld(new V(x,y,z)).sub(rock.position));
        const axis = new V(local(1,0,0),local(0,1,0),local(0,0,1));
        const p = rock.geometry.attributes.position;
        for (let i=0;i<p.count;i++) {
          const v = new V(p.getX(i),p.getY(i),p.getZ(i));
          const excess = Math.max(0,axis.dot(v)-gap(plane));
          v.addScaledVector(axis,-excess/axis.dot(axis));
          p.setXYZ(i,v.x,v.y,v.z);
        }
        rock.geometry.computeVertexNormals();
        this.scene.add(rock);
      }

      // The terrain builder supplies the pool and its shoreline.
      if (poolY === null) return;

      // Animated white foam splash rings pulsing outward where the waterfall hits the plunge pool
      const rippleGeo = new THREE.RingGeometry(0.45, 0.72, 20);
      for (let i = 0; i < 3; i++) {
        const rMat = new THREE.MeshBasicMaterial({
          color: 0xf4fbff,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(rippleGeo, rMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(plungePos.x, plungePos.y + 0.04, plungePos.z);
        this.scene.add(ring);
        this.waterfallRipples.push({ mesh: ring, offset: i / 3 });
      }

      // 4. Drifting translucent waterfall mist puffs at the mid-ledge and main plunge pool
      const mistGeo = new THREE.DodecahedronGeometry(0.42, 1);
      for (let i = 0; i < 8; i++) {
        const isMid = i < 3;
        const origin = isMid
          ? new V(midPool.x - 0.3, midPool.y + 0.15, midPool.z + 0.3)
          : new V(plungePos.x - 0.35 + (i % 3 - 1) * 0.5, plungePos.y + 0.25, plungePos.z + 0.35);
        const mMat = new THREE.MeshBasicMaterial({
          color: 0xeef8ff,
          transparent: true,
          opacity: 0.25,
          depthWrite: false,
        });
        const puff = new THREE.Mesh(mistGeo, mMat);
        puff.position.copy(origin);
        this.scene.add(puff);
        this.waterfallMist.push({
          mesh: puff,
          origin,
          offset: i / 8,
          speed: isMid ? 0.42 : 0.32 + (i % 3) * 0.05,
          rise: isMid ? 1.5 : 2.2,
          driftX: -0.75,
          driftZ: 0.62,
          baseScale: isMid ? 0.75 : 1.05,
        });
      }
    }
  }

  window.QuietAscent.Phase1Level = Phase1Level;
})();

(function () {
  window.QuietAscent = window.QuietAscent || {};

  const mapFrame = { x: 22, y: 107, width: 1236, height: 553 };
  const mapScale = Math.min(mapFrame.width / 640, mapFrame.height / 340);

  class Phase1Level {
    [key: string]: any;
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
      this.world.landscape.build(this);
      Object.assign(this.world, { ledgeWays: this.ledgeWays, splitRock: this.splitRock });
      this._flushLevelInstances();
      this.builder.freezeStaticRoots();

      // PASS 4: Finalize woodland foliage against the complete SpatialRegistry!
      if (this.world && this.world.finalizeFoliage) {
        this.world.finalizeFoliage(this);
      }
      this.world.solids.settle(this.world, this);
      this.world.drawn.gather(this.builder.masses);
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
      this.matTentWarm = new THREE.MeshStandardMaterial({ color: 0xc45627, roughness: 1, side: THREE.DoubleSide });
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
        const clone = svgEl.cloneNode(true) as SVGElement;
        // Bake the same camp marker into the physical sign and the interactive map.
        const hereEl = clone.querySelector('#map-you-are-here');
        hereEl.setAttribute('transform', markerTransform);
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        clone.setAttribute('width', String(mapFrame.width));
        clone.setAttribute('height', String(mapFrame.height));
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

    // A split cedar lodged in the streambed. Its broad sawn face is the
    // walking surface and the tapered bark disappears into the water.
    _addLogCrossing(pos,width,length,angle) {
      const radius=width/2;
      return this.builder.mountSpan(()=>{
        const group=new THREE.Group();
        const bark=new THREE.CylinderGeometry(radius*.94,radius*1.07,length,13,1,false,-Math.PI/2,Math.PI);
        const trunk=new THREE.Mesh(bark,this.world.matBark);
        trunk.rotation.x=Math.PI/2;
        trunk.scale.z=1.7;
        const face=new THREE.Mesh(new THREE.BoxGeometry(width*.94,.07,length),this.world.timber || this.matWood);
        face.position.y=-.035;
        group.add(trunk,face);
        for(const side of [-1,1]) {
          const end=new THREE.Mesh(new THREE.CylinderGeometry(radius*.82,radius*.82,.035,12,1,false,
            -Math.PI/2,Math.PI),this.matWood);
          end.rotation.x=Math.PI/2;
          end.position.z=side*length/2;
          end.scale.z=1.55;
          const snag=new THREE.Mesh(new THREE.CylinderGeometry(.09,.23,1.1,7),this.world.matBark);
          snag.position.set(side*radius,-.34,side*.28*length);
          snag.rotation.z=-side*1.12;
          group.add(end,snag);
        }
        for(const part of group.children) part.castShadow=part.receiveShadow=true;
        this.cameraOccluders.push(trunk,face);
        return group;
      },{x:pos.x,z:pos.z,topY:pos.y,width,depth:length,deckHeight:radius*1.7,rotY:angle,surface:'wood'});
    }

    _addGrassPlatform(pos, radius, height = 'auto', options: any = {}) {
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
        if (previous && span) previous.nextSpan = span;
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

    _addBoxPlatform(pos, width, height, depth, rotationY = 0, style = 'wood', options: any = {}) {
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

    _addTimberSupports(plat, opts: any = {}) {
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

    _addTrailFork(x,z,left,right,yaw=0) {
      const group = new THREE.Group();
      const post = new THREE.Mesh(new THREE.BoxGeometry(.12,2.12,.12),this.matDarkWood);
      post.position.y = 1.02;
      post.castShadow = true;
      group.add(post);

      const iron = new THREE.MeshStandardMaterial({color:0x53443a,roughness:.68,metalness:.42});
      for (const [direction,name,height] of [[-1,left,1.84],[1,right,left ? 1.5 : 1.8]]) {
        if (!name) continue;
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 184;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = direction<0 ? '#865235' : '#77452e';
        ctx.fillRect(0,0,1024,184);
        // Follow the grain around a knot near the square end of each plank.
        const knot = direction<0 ? 885 : 123;
        for (let row=0;row<184;row+=2) {
          const phase = row*13.73+direction;
          ctx.fillStyle = Math.sin(phase)>0 ? '#ffdc9428' : '#31170d40';
          for (let u=0;u<1024;u+=4) {
            const bend = Math.exp(-(((u-knot)/68)**2 + ((row-44)/28)**2));
            const v = row+2*Math.sin(u*.016+row*.09)+.9*Math.sin(phase+u*.07)+(row-44)*bend;
            ctx.fillRect(u,v,4,1.5);
          }
        }
        ctx.textAlign='center';
        ctx.textBaseline='middle';
        ctx.font='bold 105px "Arial Narrow", sans-serif';
        for (const [offset,color] of [[-3,'#382013'],[1,'#fff0c9']] as [number, string][]) {
          ctx.fillStyle=color;
          ctx.fillText(name.toUpperCase(),512-direction*74,96+offset,750);
          // A small chevron follows the cut end.
          for(let i=0;i<38;i++) {
            const u=512+direction*(443-i);
            ctx.fillRect(u,82-i+offset,2,19);
            ctx.fillRect(u,82+i+offset,2,19);
          }
        }
        const map=new THREE.CanvasTexture(canvas);
        map.encoding=THREE.sRGBEncoding;
        map.anisotropy=4;
        const wood=new THREE.MeshStandardMaterial({map,roughness:.95,emissiveMap:map,
          emissive:0xffffff,emissiveIntensity:.42,side:THREE.DoubleSide});

        // Cut the arrow through the full thickness, with matching grain on the edges.
        const outline=[[-.775,-.135],[.60,-.135],[.775,0],[.60,.135],[-.775,.135]];
        const positions=[],uv=[];
        function vertex(i,depth) {
          const [u,v]=outline[i];
          positions.push(direction*u,v,depth);
          // The back is bare wood, cut from above the lettering.
          uv.push(.5+direction*u/1.55,depth>0 ? .5+v/.27 : .9+v/1.5);
        }
        for (const depth of [.035,-.035]) {
          for(const i of [0,1,2,0,2,3,0,3,4]) vertex(i,depth);
        }
        for(let i=0;i<5;i++) {
          const j=(i+1)%5;
          vertex(i,.035); vertex(j,.035); vertex(j,-.035);
          vertex(i,.035); vertex(j,-.035); vertex(i,-.035);
        }
        const geometry=new THREE.BufferGeometry();
        geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
        geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
        geometry.computeVertexNormals();
        const board=new THREE.Mesh(geometry,wood);
        board.position.set(direction*.23,height,.06+.035-.006); // Let into the post a little, never flush with it
        board.castShadow=board.receiveShadow=true;
        group.add(board);
        for(const dy of [-.104,.104]) {
          const bolt=new THREE.Mesh(new THREE.CylinderGeometry(.014,.018,.014,6),iron);
          bolt.rotation.x=Math.PI/2;
          bolt.position.set(0,height+dy,.136);
          group.add(bolt);
        }
      }
      this.builder.mountGround(group,{
        id:'trail-fork',x,z,rotY:yaw,embed:.05,layer:'prop',propType:'signpost',
        trackProp:true,solid:true,height:2.08,footprint:{type:'circle',radius:.09},
      });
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

    _canvasTent(fly, camp) {
      const group = new THREE.Group();
      const V = THREE.Vector3;
      const cloth = color => new THREE.MeshStandardMaterial({color, roughness: 1, side: THREE.DoubleSide});
      const binding = cloth(0x493632), lining = cloth(0x211e24), cord = cloth(0xd3b57d);
      const panel = (material, cols, rows, sample) => {
        const xyz = [], indices = [];
        for (let j=0; j<=rows; j++) for (let i=0; i<=cols; i++) {
          const p = sample(i/cols,j/rows);
          xyz.push(p.x,p.y,p.z);
          if (i && j) {
            const d = j*(cols+1)+i, a = d-cols-2;
            indices.push(a,a+1,d, a,d,d-1);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo,material);
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh);
      };
      const pole = (a,b,r,material) => {
        const delta = b.clone().sub(a);
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r,r,delta.length(),6),material);
        mesh.quaternion.setFromUnitVectors(new V(0,1,0),delta.normalize());
        mesh.position.lerpVectors(a,b,.5);
        group.add(mesh);
      };

      // t runs from the low foot of the tent to the taller entrance.
      // Each side hangs from the same ridgeline and pulls out at the pegs.
      const roof = (side,u,t) => {
        const sag = Math.sin(Math.PI*t), bow = Math.sin(Math.PI*u);
        const crease = .036*bow*Math.sin(17*t+side*6*u+camp)*(.4+.6*u);
        const shoulder = (.13-.08*sag)*bow+crease;
        const ridge = 1.23+.43*t-(camp?.17:.12)*sag;
        return new V(
          (.14*t-.08)*(1-u)+side*(u*(.87+.17*t-.13*sag)+shoulder),
          ridge*(1-u)+.12*bow+.08*u*sag+crease,
          -1.22+2.44*t+.13*u*(2*t-1)+side*.07*u
        );
      };
      for (const side of [-1,1]) {
        panel(fly,16,24,(u,v)=>roof(side,u,v));
        panel(binding,2,24,(u,v)=>{
          const p=roof(side,.91+.09*u,v);
          p.x+=side*.008;
          return p;
        });
        for (const t of [0,1]) {
          const end=roof(side,1,t);
          const peg=end.clone().add(new V(side*.27,.08,t?.17:-.17));
          pole(roof(side,.86,t),peg,.012,cord);
          pole(peg.clone().add(new V(0,-.1,0)),peg,.024,binding);
        }
        // Recessed inner tent, with a flap gathered to one side of the opening.
        panel(fly,6,16,(u,v)=>roof(side,v,0).lerp(roof(-side,v,0),u*.5));
        panel(fly,8,16,(u,v)=>{
          const edge=roof(side,v,1);
          const gather = Math.sin(Math.PI*v);
          const opening = side<0 ? .58*v+.32*gather : .36*v+.04*gather;
          const fold=new V(.06+side*opening,edge.y,1.22+.13*v-.13*gather);
          if (!v) return edge;
          edge.lerp(fold,u);
          edge.z+=.045*Math.sin(u*11)*Math.sin(Math.PI*v);
          return edge;
        });
      }
      // A folded groundsheet and a bedroll break up the deep entrance shadow.
      const mat = new THREE.Mesh(new THREE.BoxGeometry(1.32,.075,.52),cloth(0x56443a));
      mat.position.set(0,.086,1.04);
      group.add(mat);
      pole(new V(-.55,.21,1.08),new V(-.08,.21,1.04),.12,cloth(0x537469));
      panel(lining,12,16,(u,v)=>roof(-1,v,.89).lerp(roof(1,v,.89),u));
      panel(binding,24,2,(t,u)=>roof(u>.5?1:-1,.021*Math.abs(u*2-1),t).add(new V(0,.009,0)));
      for(const t of [0,1]){
        const top=roof(1,0,t);
        pole(new V(top.x-.04,0,top.z),top.clone().add(new V(0,.085,0)),.029,binding);
      }
      return group;
    }

    _addCampsiteFurnishings(cfg) {
      const { id, name, elevationLabel, pos, tentOffset, tentRot, tentMat, fireOffset, spawnPos, triggerRadius } = cfg;

      const campGroup = new THREE.Group();
      campGroup.position.copy(pos);

      if (tentOffset) {
        const tentGroup = this._canvasTent(tentMat || this.matTentWarm,id);
        this.builder.mountGround(tentGroup, {
          id: `camp-${id}-tent`,
          x: pos.x + tentOffset.x,
          z: pos.z + tentOffset.z,
          rotY: tentRot ?? (id ? 1.88 : 1.31),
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

    // One fractured mass. Keep the landing at the physics datum, then break
    // the shoulders into sloping faces that run down into the local bed.
    _addOutcrop(pos, radius) {
      const outerRadius = radius * 1.5;
      const rock = this.builder.mountExtruded(
        (depth) => {
          const vertices = [], clearance = [];
          const phase = pos.x * 2.31 + pos.z * .81;
          const count = 7 + Math.floor(4*Math.abs(Math.sin(phase)));
          const ring = [], skirt = [], foot = [];
          const point = (x,y,z) => ({x,y,z});
          const peak = point(0,0,0);
          for (let i=0;i<count;i++) {
            const angle = phase+i*2*Math.PI/count;
            const dx = radius*Math.cos(angle), dz = radius*Math.sin(angle);
            const split = Math.sin(3*angle+phase);
            // Long and short axes follow each fracture, independent of the current.
            const axis = Math.cos(2*angle-phase);
            const edge = .965+.145*axis+.075*split+.04*Math.cos(4*angle);
            const spread = 1.29+.18*Math.cos(5*angle-phase);
            ring.push(point(dx*edge,0,dz*edge));
            const shoulder=Math.max(edge+.035,1.08+.15*Math.sin(2*angle+phase));
            skirt.push(point(dx*shoulder,-Math.min(depth*.55,radius*(.29+.21*split)),dz*shoulder));
            foot.push(point(dx*spread,-depth,dz*spread));
          }
          const face = (...points) => {
            for (const {x,y,z} of points) {
              vertices.push(x,y,z);
              clearance.push(pos.y+y-this.world.graph.stage(pos.x+x,pos.z+z),0);
            }
          };
          for (let i=0;i<count;i++) {
            const j=(i+1)%count;
            face(peak,ring[j],ring[i]);
            for (const [high,low] of [[ring,skirt],[skirt,foot]]) {
              face(high[i],high[j],low[i]);
              face(low[i],high[j],low[j]);
            }
          }
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
          geometry.setAttribute('uv',new THREE.Float32BufferAttribute(clearance,2));
          geometry.computeVertexNormals();
          const mesh = new THREE.Mesh(geometry,this.world.riverStoneMaterial || this.world.stoneMaterial);
          mesh.castShadow = mesh.receiveShadow = true;
          this.cameraOccluders.push(mesh);
          const group = new THREE.Group();
          group.add(mesh);
          return group;
        },
        {
          type: 'cylinder',
          x: pos.x,
          z: pos.z,
          topY: pos.y,
          radius,
          outerRadius,
          minDepth: 1.2,
          surface: 'stone',
        }
      );
      // Reserve the flared stone base, which is wider than its walkable cap.
      if (!rock) return null;
      rock.clearanceRadius = outerRadius;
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
    // =========================================================================
    // REUSABLE STRUCTURE RENDERERS (invoked by Landforms from landscape data)
    // =========================================================================
    _addCabin({ id, x, z, rotY }) {
      const cabin = new THREE.Group();
      cabin.position.set(x, 0, z);
      cabin.rotation.y = rotY;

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

      const mountedCabin = this.builder.mountGround(cabin, {
        id,
        x,
        z,
        rotY,
        layer: 'structure',
        solid: true,
        height: 6.5,
        footprint: { type: 'box', halfW: 2.9, halfD: 2.4 },
        foundation: { material: this.matCliffRock, extraDepth: 0.5 },
        conflictPolicy: 'warn',
      });

      const chimneyWorld = new THREE.Vector3(-1.5, 5.8, -0.7)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
        .add(mountedCabin ? mountedCabin.pos : cabin.position);
      for (let i = 0; i < 6; i++) {
        const puff = new THREE.Mesh(
          this._sharedSmokeGeo,
          new THREE.MeshBasicMaterial({ color: 0xf7f5ef, transparent: true, opacity: 0.45 })
        );
        this.builder.mountAir(puff);
        this.chimneySmoke.push({ mesh: puff, origin: chimneyWorld.clone(), offset: i / 6 });
      }
    }

    _addGearShed({ id, x, z, rotY }) {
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
        id,
        x,
        z,
        rotY,
        layer: 'structure',
        solid: true,
        height: 4.0,
        footprint: { type: 'box', halfW: 2.15, halfD: 1.75 },
        foundation: { material: this.matCliffRock, extraDepth: 0.45 },
        conflictPolicy: 'warn',
      });
    }

    _addTrailheadArchway({ x, y, z }) {
      const archGroup = new THREE.Group();
      archGroup.position.set(x, y, z);
      for (const sx of [-2.7, 2.7]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 4.3, 7), this.matDarkWood);
        pillar.position.set(sx, 2.15, 0);
        pillar.castShadow = true;
        archGroup.add(pillar);
        this.wallColliders.push({
          type: 'cylinder',
          cx: x + sx,
          cz: z,
          radius: 0.32,
          minY: y - 1,
          maxY: y + 4.5,
        });
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.38, 0.42), this.matDarkWood);
      beam.position.set(0, 4.2, 0);
      beam.castShadow = true;
      archGroup.add(beam);

      const archLantern = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.32, 6), this.matAmberGlow);
      archLantern.position.set(2.3, 3.25, 0);
      archGroup.add(archLantern);
      this._registerVirtualLight(new THREE.Vector3(x + 2.3, y + 3.2, z), 0xffcb78, 0.95, 10, 1.5, null);

      this.scene.add(archGroup);
      this._staticRoots.push(archGroup);
    }

    _addOverlookRailing(terrace, { id, localX, localZ }) {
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
        id,
        localX,
        localZ,
        layer: 'structure',
        solid: true,
        height: 1.4,
        footprint: { type: 'box', halfW: 0.16, halfD: 4.65 },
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
        const t = (time * (sm.plume ? .045 : .22) + sm.offset) % 1;
        if (sm.plume) {
          // A tall campfire column that leans on the evening wind.
          sm.mesh.position.set(sm.origin.x + 8 * t * t + 1.8 * Math.sin(time * .5 + sm.offset * 23) * t,
            sm.origin.y + 34 * t ** 1.4, sm.origin.z + 2.4 * t * t + 1.2 * Math.cos(time * .4 + sm.offset * 31) * t);
          sm.mesh.scale.setScalar((.8 + t * 9) * (1 + .35 * Math.sin(sm.offset * 57)));
          sm.mesh.material.opacity = Math.min(1, t * 9) * (1 - t) * .74;
          continue;
        }
        sm.mesh.position.set(
          sm.origin.x + Math.sin(time * 1.1 + sm.offset * 6) * 0.35 + t * 1.2,
          sm.origin.y + t * 10.5,
          sm.origin.z + Math.cos(time * 0.9 + sm.offset * 6) * 0.3
        );
        sm.mesh.scale.setScalar(1.25 + t * 3.6);
        sm.mesh.material.opacity = (1 - t) * 0.62;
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

      // Thin the waterfall curtain when the follow camera looks through it into the secret cave.
      const behindFalls = playerPos && this.world.graph.insideCave(playerPos);
      for (const mat of this.waterfallMaterials) {
        if (mat.uniforms && mat.uniforms.uVeil) {
          mat.uniforms.uVeil.value += ((behindFalls ? .18 : 1) - mat.uniforms.uVeil.value) * Math.min(1, dt * 8);
        }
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
  }

  window.QuietAscent.Phase1Level = Phase1Level;
})();

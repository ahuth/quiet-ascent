(function () {
  window.QuietAscent = window.QuietAscent || {};

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  class MountainWorld {
    constructor(scene, textures) {
      this.scene = scene;
      this.textures = textures;
      this.rand = mulberry32(20261226);

      this.clouds = [];
      this.birds = [];
      this.flowers = [];
      this.motes = [];
      this.sunbeams = [];
      this.waterfallStrips = [];
      this.waterfallMist = [];
      this.mountainFlags = [];
      this.mountainCampSmoke = [];
      this.cameraOccluders = [];
      this.wallColliders = [];
      this.placedFoliage = [];

      // Shared geometries for batched instanced rendering
      this.unitDodeca = new THREE.IcosahedronGeometry(1, 2);
      this.unitDodecaLow = new THREE.IcosahedronGeometry(1, 1);
      this.unitCloudGeo = new THREE.IcosahedronGeometry(1, 2);
      this.unitCyl6 = new THREE.CylinderGeometry(0.86, 1.05, 1, 10);
      this.unitCone7 = new THREE.ConeGeometry(1, 1, 11);
      this.unitBox = new THREE.BoxGeometry(1, 1, 1);
      this.unitShadowDecal = new THREE.PlaneGeometry(1, 1);
      this.unitShadowDecal.rotateX(-Math.PI / 2);

      // Batched static instance transforms
      this._pineTrunkMatrices = [];
      this._pineFoliageMatricesA = [];
      this._pineFoliageMatricesB = [];
      this._broadleafTrunkMatrices = [];
      this._broadleafCanopyCastA = [];
      this._broadleafCanopyA = [];
      this._broadleafCanopyB = [];
      this._broadleafCanopyC = [];
      this._treeShadowMatrices = [];
      this._boulderMatrices = [];
      this._bushMatrices = [];

      // Scratch objects for zero-GC updates
      this._tmpFogTarget = new THREE.Color();
      this._tmpAway = new THREE.Vector3();
      this._tmpMat4 = new THREE.Matrix4();
      this._tmpPos = new THREE.Vector3();
      this._tmpQuat = new THREE.Quaternion();
      this._tmpScale = new THREE.Vector3(1, 1, 1);

      // Atmosphere colors
      this.grottoFogColor = new THREE.Color(0xaacada);
      this.revealFogColor = new THREE.Color(0xbcd8ed);
      this.underwaterFogColor = new THREE.Color(0x0d5870);
      this.currentFogColor = this.grottoFogColor.clone();
      this.landscape = new window.QuietAscent.Landforms(window.QuietAscent.landscape);
      this.waterLevel = 0;
      this.graph = new window.QuietAscent.Basin(this.landscape.plan);
      this.builder = new window.QuietAscent.WorldBuilder(scene, this);
      this.underwaterPlants = [];
      this._initSharedMaterials();
      this._buildSkyAndLighting();
      this._buildFoothillTerrainAndCreek();
      this._buildWoodlandSunbeams();
      this._buildFloatingMotes();

      // The summit stays in the same place as Ada circles the basin.
      this._vistaBounds = new THREE.Box3(new THREE.Vector3(-500, -45, -1040), new THREE.Vector3(510, 270, 500));
      this._viewProjection = new THREE.Matrix4();
      this._viewFrustum = new THREE.Frustum();
      this.revealVistaGroup = new THREE.Group();
      this.revealVistaGroup.visible = false;
      this.scene.add(this.revealVistaGroup);

      this._buildAlpineClouds();
      const {x,z,radius,shoulder} = this.landscape.plan.mountain;
      this.mountain = this._buildRevealMountain(x,z,radius,Array.from({length:5},()=>this.rand()*Math.PI),shoulder);
      this._buildDistantRanges();
      this._paintHorizon();
    }

    // PASS 4: Called after Phase1Level finishes Pass 3 (structures/platforms) so foliage
    // checks against the complete SpatialRegistry and never clips into cabins, bridges, or props!
    finalizeFoliage() {
      if (this._foliageFinalized) return;
      this._foliageFinalized = true;
      this._buildWoodlandFoliage();
      this._flushStaticInstances();
    }

    _initSharedMaterials() {
      const ramp = this.textures ? this.textures.toonRamp : null;
      const rampSoft = this.textures ? this.textures.toonRampSoft : null;

      this.matCliffRock = new THREE.MeshToonMaterial({
        color: 0xffffff,
        vertexColors: true,
        gradientMap: ramp,
      });
      this.matCliffDark = new THREE.MeshToonMaterial({
        color: 0xe6edf5,
        vertexColors: true,
        gradientMap: ramp,
      });
      this.matCliffSolid = new THREE.MeshToonMaterial({
        color: 0x627387,
        gradientMap: ramp,
      });
      this.matGrassCap = new THREE.MeshToonMaterial({
        color: 0x47b538,
        gradientMap: rampSoft,
      });
      this.matVine = new THREE.MeshToonMaterial({
        color: 0x2a8f38,
        gradientMap: rampSoft,
      });
      this.matBark = new THREE.MeshToonMaterial({
        color: 0x664026,
        gradientMap: ramp,
      });
      this.matFoliageA = new THREE.MeshToonMaterial({ color: 0x2b8a34, gradientMap: rampSoft });
      this.matFoliageB = new THREE.MeshToonMaterial({ color: 0x3ea83b, gradientMap: rampSoft });
      this.matFoliageC = new THREE.MeshToonMaterial({ color: 0x206e2e, gradientMap: rampSoft });
      this.matPineA = new THREE.MeshToonMaterial({ color: 0x1c5936, gradientMap: rampSoft });
      this.matPineB = new THREE.MeshToonMaterial({ color: 0x257042, gradientMap: rampSoft });
      this.matBlossom = new THREE.MeshToonMaterial({ color: 0xf05278, gradientMap: rampSoft });
      this.matBlossomSoft = new THREE.MeshToonMaterial({ color: 0xfb86a1, gradientMap: rampSoft });
    }

    _buildSkyAndLighting() {
      this.valleyDensity = 0.0042;
      this.overlookDensity = 0.0030;
      this.scene.fog = new THREE.FogExp2(this.grottoFogColor.getHex(), this.valleyDensity);

      const skyGeo = new THREE.SphereGeometry(580, 36, 24);
      const skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          topColor: { value: new THREE.Color(0x1653a8) },
          midColor: { value: new THREE.Color(0x4ea3e3) },
          horizonColor: { value: new THREE.Color(0xf7dec0) },
          bottomColor: { value: new THREE.Color(0x95bdd9) },
          sunDir: { value: new THREE.Vector3(270, 200, -170).normalize() },
        },
        vertexShader: `
          #include <common>
          varying vec3 vWorldPos;
          void main() {
            vWorldPos = position;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          #include <common>
          uniform vec3 topColor;
          uniform vec3 midColor;
          uniform vec3 horizonColor;
          uniform vec3 bottomColor;
          uniform vec3 sunDir;
          varying vec3 vWorldPos;
          void main() {
            vec3 dir = normalize(vWorldPos);
            float h = dir.y;
            vec3 col;
            if (h >= 0.0) {
              float t1 = smoothstep(0.0, 0.22, h);
              float t2 = smoothstep(0.18, 0.78, h);
              col = mix(horizonColor, midColor, t1);
              col = mix(col, topColor, t2);

              float wisp = sin(dir.x * 7.5 + dir.z * 3.8) * cos(dir.z * 9.0 - dir.x * 4.5);
              float wisp2 = sin(dir.x * 14.0 - dir.z * 11.0);
              float cirrus = smoothstep(0.32, 0.85, wisp * 0.65 + wisp2 * 0.35) * smoothstep(0.06, 0.26, h) * smoothstep(0.75, 0.28, h);
              col = mix(col, vec3(0.98, 0.96, 0.93), cirrus * 0.16);
            } else {
              col = mix(horizonColor, bottomColor, smoothstep(0.0, -0.28, h));
            }

            float sunDot = max(0.0, dot(dir, sunDir));
            col += vec3(1.0, 0.92, 0.72) * (pow(sunDot, 10.0) * 0.24 + pow(sunDot, 96.0) * 0.55);

            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
          }
        `,
      });
      const skyMesh = new THREE.Mesh(skyGeo, skyMat);
      skyMesh.renderOrder = -1000;
      skyMesh.frustumCulled = false;
      this.scene.add(skyMesh);
      this.skyMesh = skyMesh;

      const sunMesh = new THREE.Mesh(
        new THREE.SphereGeometry(16, 20, 20),
        new THREE.MeshBasicMaterial({ color: 0xfff4cc, fog: false, depthTest: false, depthWrite: false })
      );
      sunMesh.renderOrder = -999;
      sunMesh.frustumCulled = false;
      sunMesh.position.copy(skyMat.uniforms.sunDir.value).multiplyScalar(410);
      this.scene.add(sunMesh);
      this.sunDisc = sunMesh;
      this.skyUniforms = skyMat.uniforms;

      const hemi = new THREE.HemisphereLight(0xb2deff, 0x3a6b48, 0.94);
      this.scene.add(hemi);
      this.skyLight = hemi;

      this.sunLight = new THREE.DirectionalLight(0xfff1cc, 1.38);
      this.sunLight.target.position.set(0, 10, 0);
      this.sunLight.position.set(106, 168, 16);
      this.sunLight.castShadow = true;
      const shadow = this.sunLight.shadow;
      shadow.mapSize.set(2048, 1024);
      Object.assign(shadow.camera, {
        left: -205, right: 205, bottom: -115, top: 115, near: 4, far: 410,
      });
      shadow.camera.updateProjectionMatrix();
      this.sunLight.shadow.bias = -0.0003;
      this.sunLight.shadow.normalBias = 0.035;
      this.scene.add(this.sunLight);
      this.scene.add(this.sunLight.target);

      const rim = new THREE.DirectionalLight(0x7cc0f5, 0.52);
      rim.position.set(-70, 52, 45);
      this.scene.add(rim);
      this.rimLight = rim;
    }

    // Delegate spine, height, and water queries directly to the Carve-First LevelGraph
    _sampleTrailSpine(x, z) {
      return this.graph.sampleSpine(x, z);
    }

    distanceToTrail(x, z) {
      return this.graph.sampleSpine(x, z).dist;
    }

    getGrottoGroundHeight(x, z) {
      return this.graph.getGroundHeight(x, z);
    }

    getHazardWaterLevel(x, z, groundY) {
      return this.graph.getWaterLevel(x, z, groundY, true);
    }

    getWaterLevel(x, z, precomputedGroundY) {
      return this.graph.getWaterLevel(x, z, precomputedGroundY);
    }

    // Continuous terrain gradient (dh/dx, dh/dz) for smooth slope-based cliff collision
    getTerrainGradient(x, z, eps = 0.65) {
      const hL = this.getGrottoGroundHeight(x - eps, z);
      const hR = this.getGrottoGroundHeight(x + eps, z);
      const hD = this.getGrottoGroundHeight(x, z - eps);
      const hU = this.getGrottoGroundHeight(x, z + eps);
      if (hL === null || hR === null || hD === null || hU === null) return null;
      const gx = (hR - hL) / (2 * eps);
      const gz = (hU - hD) / (2 * eps);
      return { gx, gz, slope: Math.hypot(gx, gz) };
    }

    _buildFoothillTerrainAndCreek() {
      // Automatically derive terrain mesh dimensions from the LevelGraph bounds!
      const b = this.graph.computeTerrainBounds(26);
      const w = b.maxX - b.minX;
      const d = b.maxZ - b.minZ;
      const cx = (b.minX + b.maxX) * 0.5;
      const cz = (b.minZ + b.maxZ) * 0.5;
      const wSegs = Math.max(80, Math.min(370, Math.round(w / 0.65)));
      const dSegs = Math.max(160, Math.min(940, Math.round(d / 0.65)));

      const geo = new THREE.PlaneGeometry(w, d, wSegs, dSegs);
      geo.rotateX(-Math.PI / 2);
      geo.translate(cx, 0, cz);

      const pos = geo.attributes.position;
      const vertCount = pos.count;
      const colors = new Float32Array(vertCount * 3);
      const vertDist = new Float32Array(vertCount);
      const vertWidth = new Float32Array(vertCount);
      const vertKind = new Array(vertCount);
      const vertSdf = new Float32Array(vertCount);
      const vertInWater = new Uint8Array(vertCount);

      const cLushGrass = new THREE.Color(0x619549);
      const cSunMeadow = new THREE.Color(0x9bb95a);
      const cShadeMoss = new THREE.Color(0x296546);
      const cWarmPath = new THREE.Color(0x95633e);
      const cRockyPath = new THREE.Color(0x8c7d6b);
      const cCreekSand = new THREE.Color(0x736953);
      const cCragRock = new THREE.Color(0x526375);
      const cCliffHigh = new THREE.Color(0x6d7f91);

      // Pass A: set vertex heights first and cache spine/water metadata for Pass B & evening meadow
      for (let i = 0; i < vertCount; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const y = this.getGrottoGroundHeight(x, z);
        const safeY = y === null ? -2.0 : y;
        pos.setY(i, safeY);

        let s = this.graph._lastSpine;
        let sdf = this.graph._lastSdf;
        if (!s) {
          s = this.graph.sampleSpine(x, z);
          sdf = this.graph.signedDistanceToPlayable(x, z, s);
        }
        vertDist[i] = s.dist;
        vertWidth[i] = s.width;
        vertKind[i] = s.kind;
        vertSdf[i] = sdf;
      }
      const waterSurface = this.graph.buildWaterSurface(geo, wSegs+1, vertInWater);

      // Pass B: color by trail surface, waterbed, and steep continuous cliff rock faces!
      const colsPerRow = wSegs + 1;
      const inv2Dx = 1 / (2 * (w / wSegs));
      const inv2Dz = 1 / (2 * (d / dSegs));
      const col = new THREE.Color();
      const rockCol = new THREE.Color();
      const grassCol = new THREE.Color();

      for (let i = 0; i < vertCount; i++) {
        const x = pos.getX(i);
        const safeY = pos.getY(i);
        const z = pos.getZ(i);

        const colIdx = i % colsPerRow;
        const rowIdx = (i - colIdx) / colsPerRow;
        const yL = colIdx > 0 ? pos.getY(i - 1) : safeY;
        const yR = colIdx < wSegs ? pos.getY(i + 1) : safeY;
        const yU = rowIdx > 0 ? pos.getY(i - colsPerRow) : safeY;
        const yD = rowIdx < dSegs ? pos.getY(i + colsPerRow) : safeY;
        const sx = (yR - yL) * inv2Dx;
        const sz = (yD - yU) * inv2Dz;
        const slope = Math.sqrt(sx * sx + sz * sz);

        const patch = 0.5 + 0.5 * Math.sin(x * 0.13 + 0.6) * Math.cos(z * 0.11 - 0.3);
        const sDist = vertDist[i];
        const sWidth = vertWidth[i];
        const sKind = vertKind[i];
        const inWater = vertInWater[i] === 1 || this.getWaterLevel(x,z,safeY)!==null;
        if (inWater) vertInWater[i]=1;

        if (inWater) {
          col.lerpColors(cCreekSand, cCragRock, 0.45);
        } else if (slope > 0.78) {
          // Continuous rocky cliff face wherever negative-space valley walls rise steeply!
          const rockT = THREE.MathUtils.smoothstep(slope, 0.78, 1.35);
          rockCol.lerpColors(cCragRock, cCliffHigh, THREE.MathUtils.clamp((safeY - 10) / 45, 0, 1));
          grassCol.lerpColors(cShadeMoss, cLushGrass, patch);
          col.lerpColors(grassCol, rockCol, rockT);
        } else if (sDist < sWidth * 0.85 && sKind !== 'cave' && sKind !== 'marsh' && sKind !== 'creek' && sKind !== 'upperRiver') {
          const pathCol = sKind === 'rocky' ? cRockyPath : cWarmPath;
          const edgeBlend = THREE.MathUtils.smoothstep(sDist, sWidth * 0.42, sWidth * 0.85);
          col.lerpColors(pathCol, sKind === 'rocky' ? cCragRock : cSunMeadow, edgeBlend);
        } else if (z > 42 || safeY > 17.5) {
          col.lerpColors(cLushGrass, cSunMeadow, patch);
        } else {
          col.lerpColors(cShadeMoss, cLushGrass, patch);
        }

        const granite=THREE.MathUtils.smoothstep(x,30,43) *
          (1-THREE.MathUtils.smoothstep(Math.abs(z),36,47));
        if (granite>0) {
          rockCol.lerpColors(cCragRock,cCliffHigh,.5+.36*Math.sin(x*.64-z*.37));
          col.lerp(rockCol,granite*(.68+.28*patch));
        }
        const c3 = i * 3;
        colors[c3] = col.r;
        colors[c3 + 1] = col.g;
        colors[c3 + 2] = col.b;
      }

      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const floorMat = new THREE.MeshToonMaterial({
        vertexColors: true,
        gradientMap: this.textures ? this.textures.toonRampSoft : null,
      });
      const floor = new THREE.Mesh(geo, floorMat);
      floor.userData = { vertDist, vertSdf, vertInWater };
      floor.receiveShadow = true;
      floor.matrixAutoUpdate = false;
      floor.updateMatrix();
      this.scene.add(floor);
      this.meadow = floor;
      this.builder.setTerrain(geo, wSegs+1);

      // Auto-Extruded Watertight Perimeter Cliff Skirts along all 4 terrain rims.
      // Shares exact rim coordinates with the terrain mesh and orients every triangle outward by construction.
      this._buildTerrainPerimeterSkirts(pos, wSegs, dSegs);

      // Crisp procedural vector water shader for the shallow Rocky Creek (z in [-29, 21])
      this.waterShaderMat = new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uDeepColor: { value: new THREE.Color(0x1388ad) },
          uShallowColor: { value: new THREE.Color(0x2ec2d4) },
          uFoamColor: { value: new THREE.Color(0xe6fcff) },
          uFogColor: { value: this.grottoFogColor.clone() },
          uFogDensity: { value: this.valleyDensity },
        },
        vertexShader: `
          #include <common>
          varying vec3 vWorldPos;
          varying float vFogDepth;
          varying float vMarsh;
          attribute float marsh;
          void main() {
            vMarsh = marsh;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vec4 mv = viewMatrix * wp;
            vFogDepth = -mv.z;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          #include <common>
          uniform float uTime;
          uniform vec3 uDeepColor;
          uniform vec3 uShallowColor;
          uniform vec3 uFoamColor;
          uniform vec3 uFogColor;
          uniform float uFogDensity;
          varying vec3 vWorldPos;
          varying float vFogDepth;
          varying float vMarsh;

          void main() {
            vec2 p = vWorldPos.xz * 0.5;
            bool fen = vMarsh > 0.5;
            float t = uTime * (fen ? 0.24 : 0.92);

            float w1 = sin(p.x * 2.0 - t * 1.3 + sin(p.y * 1.5 - t * 0.8) * 1.1);
            float w2 = sin(p.y * 2.2 - cos(p.x * 1.6 - t * 0.9) * 1.15 + t * 0.85);
            float w3 = cos((p.x + p.y) * 1.7 - t * 0.8);

            float band = smoothstep(-0.35, 0.45, w1 * 0.5 + w3 * 0.5);
            vec3 col = fen ? mix(vec3(0.025, 0.12, 0.12), vec3(0.09, 0.29, 0.22), band)
                           : mix(uDeepColor, uShallowColor, band);

            float ridge = abs(w1 + w2);
            float foamLine = smoothstep(0.2, 0.09, ridge) * smoothstep(0.15, 0.65, w3 + 0.35);
            float glint = smoothstep(0.92, 0.985, sin(p.x * 3.8 - t * 1.6) * cos(p.y * 4.1 + t * 1.2));

            col = mix(col, uFoamColor, foamLine * (fen ? 0.07 : 0.52) + glint * 0.42);
            float alpha = clamp(0.76 + foamLine * 0.18 + glint * 0.12, 0.0, 0.92);

            float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
            col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

            gl_FragColor = vec4(col, alpha);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
          }
        `,
      });

      this.scene.add(new THREE.Mesh(waterSurface, this.waterShaderMat));

      // Smooth pebbles at the lake outlet
      const ramp = this.textures ? this.textures.toonRamp : null;
      const pebbleMat = new THREE.MeshToonMaterial({ color: 0x5c7480, gradientMap: ramp });
      for (let i = 0; i < 24; i++) {
        const px = -22 + this.rand() * 42;
        const pz = 2 + this.rand() * 13;
        const py = this.getGrottoGroundHeight(px, pz);
        if (py === null || py > this.waterLevel - 0.1) continue;
        const r = 0.28 + this.rand() * 0.38;
        const rock = new THREE.Mesh(this.unitDodecaLow, pebbleMat);
        rock.scale.set(r * 1.35, r * 0.45, r * 1.1);
        rock.position.set(px, py + 0.08, pz);
        rock.rotation.y = this.rand() * Math.PI;
        rock.matrixAutoUpdate = false;
        rock.updateMatrix();
        this.scene.add(rock);
      }
    }

    // Auto-Extruded Watertight Perimeter Cliff Skirts along all 4 terrain rims.
    // Shares exact rim vertices with the terrain mesh and orients every triangle outward by construction
    // so inverted/backface-culled cliff walls and open paper-thin terrain edges are impossible.
    _buildTerrainPerimeterSkirts(terrainPos, wSegs, dSegs) {
      const colsPerRow = wSegs + 1;
      const cTop = new THREE.Color(0x63768a);
      const cMid = new THREE.Color(0x4b5c6f);
      const cBot = new THREE.Color(0x344354);
      const bottomY = -46;

      // Guarantee outward-facing winding by checking geometric normal against (outX, 0, outZ).
      const pushOrientedTri = (indices, positions, a, b, c, outX, outZ) => {
        const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
        const bx = positions[b * 3], by = positions[b * 3 + 1], bz = positions[b * 3 + 2];
        const cx = positions[c * 3], cy = positions[c * 3 + 1], cz = positions[c * 3 + 2];
        const abx = bx - ax, aby = by - ay, abz = bz - az;
        const acx = cx - ax, acy = cy - ay, acz = cz - az;
        const nx = aby * acz - abz * acy;
        const nz = abx * acy - aby * acx;
        if (nx * outX + nz * outZ >= 0) {
          indices.push(a, b, c);
        } else {
          indices.push(a, c, b);
        }
      };

      const buildRim = (side, rimIndices, outX, outZ, startCorner, endCorner) => {
        const positions = [];
        const colors = [];
        const indices = [];
        const last = rimIndices.length - 1;

        for (let i = 0; i <= last; i++) {
          const idx = rimIndices[i];
          const x = terrainPos.getX(idx);
          const y = terrainPos.getY(idx);
          const z = terrainPos.getZ(idx);
          const isCorner = i === 0 || i === last;
          const dirX = i === 0 ? startCorner[0] : i === last ? endCorner[0] : outX;
          const dirZ = i === 0 ? startCorner[1] : i === last ? endCorner[1] : outZ;
          const along = outX !== 0 ? z : x;
          const cragMid = isCorner ? 0 : Math.sin(along * 0.22) * 0.9 + Math.cos(along * 0.45) * 0.45;
          const midY = y * 0.4 + bottomY * 0.6;

          // 3 vertices per rim sample: exact top rim, mid crag, deep valley base
          positions.push(x, y + 0.02, z);
          colors.push(cTop.r, cTop.g, cTop.b);

          positions.push(x + dirX * (1.8 + cragMid), midY, z + dirZ * (1.8 + cragMid));
          colors.push(cMid.r, cMid.g, cMid.b);

          positions.push(x + dirX * (4.8 + cragMid * 1.4), bottomY, z + dirZ * (4.8 + cragMid * 1.4));
          colors.push(cBot.r, cBot.g, cBot.b);

          if (i > 0) {
            const prev = (i - 1) * 3;
            const cur = i * 3;
            pushOrientedTri(indices, positions, prev, cur, cur + 1, outX, outZ);
            pushOrientedTri(indices, positions, prev, cur + 1, prev + 1, outX, outZ);
            pushOrientedTri(indices, positions, prev + 1, cur + 1, cur + 2, outX, outZ);
            pushOrientedTri(indices, positions, prev + 1, cur + 2, prev + 2, outX, outZ);
          }
        }

        const skirtGeo = new THREE.BufferGeometry();
        skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        skirtGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        skirtGeo.setIndex(indices);
        skirtGeo.computeVertexNormals();

        const skirt = new THREE.Mesh(skirtGeo, this.matCliffRock);
        skirt.receiveShadow = true;
        skirt.matrixAutoUpdate = false;
        skirt.updateMatrix();
        this.scene.add(skirt);
        this.cameraOccluders.push(skirt);

        return { side, outward: { x: outX, z: outZ }, mesh: skirt };
      };

      const eastRim = [];
      const westRim = [];
      for (let r = 0; r <= dSegs; r++) {
        eastRim.push(r * colsPerRow + wSegs);
        westRim.push(r * colsPerRow);
      }
      const northRim = [];
      const southRim = [];
      for (let c = 0; c <= wSegs; c++) {
        northRim.push(c);
        southRim.push(dSegs * colsPerRow + c);
      }

      this.terrainSkirts = [
        buildRim('east', eastRim, 1, 0, [1, -1], [1, 1]),
        buildRim('west', westRim, -1, 0, [-1, -1], [-1, 1]),
        buildRim('north', northRim, 0, -1, [-1, -1], [1, -1]),
        buildRim('south', southRim, 0, 1, [-1, 1], [1, 1]),
      ];
    }

    // Each fir carries fans of drooping needles around a single leader.
    // Broadleaf crowns are built from overlapping sprays, with sky holes.
    _forestGeometry(kind) {
      const vertices=[],colors=[];
      const random=mulberry32(572);
      const tri=(a,b,c,t)=>{
        vertices.push(...a,...b,...c);
        for(const light of [t,t*.87,t*1.14]) colors.push(light,light,light);
      };
      if(kind==='fir') {
        for(let i=0;i<68;i++) {
          const h=i/68, a=i*2.4, r=(1-h)**.72*(.67+random()*.46);
          const point=(angle,d,y)=>[Math.cos(angle)*d,y,Math.sin(angle)*d];
          const root=point(a,0,h+.16);
          const tip=point(a,r,h-.09*random());
          for(const side of [-1,1]) {
            const edge=point(a+side*.49,r*.68,h-.055);
            tri(root,tip,edge,.55+h*.55+random()*.26);
            tri(edge,tip,point(a+side*.23,r*1.07,h-.1),.7+h*.42);
          }
        }
      } else {
        for(let i=0;i<110;i++) {
          const a=i*2.4, y=random()*2-1, r=Math.sqrt(1-y*y)*(.65+random()*.37);
          const x=Math.cos(a)*r,z=Math.sin(a)*r,d=.18+random()*.29;
          const tip=[x+d,y+.09,z],base=[x-d,y-.12,z];
          tri(base,tip,[x,y+.17,z+d],.87+y*.3);
          tri(tip,base,[x,y-.15,z-d],.8+y*.3);
          tri(base,[x,y+d,z],[x+.25,y-.18,z+.14],.9+y*.27);
        }
      }
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
      geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
      geo.computeVertexNormals();
      return geo;
    }

    _queuePineInstance(x,y,z,scale,rotY,rand=this.rand) {
      const q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),rotY);
      const matrix=(h,w,d)=>new THREE.Matrix4().compose(new THREE.Vector3(x,y+h*scale,z),q,
        new THREE.Vector3(w*scale,d*scale,w*scale));
      this._pineTrunkMatrices.push(matrix(3.35,.16,6.7));
      const batch=rand()>.5?this._pineFoliageMatricesA:this._pineFoliageMatricesB;
      batch.push(matrix(1.9+rand(),1.55,5.2));
    }

    // Three receding belts of densely wooded ridgeline, in a single draw.
    _paintHorizon() {
      const positions=[],colors=[],rand=mulberry32(3514);
      for(let layer=0;layer<3;layer++) {
        const radius=155+layer*61;
        const point=(i,dy)=>{
          const a=i*Math.PI/1024;
          const h=23+layer*19+11*Math.sin(4*a+layer*3)+6*Math.sin(11*a+layer)+3*Math.sin(23*a);
          return [radius*Math.cos(a),h+dy,radius*Math.sin(a)];
        };
        const color=new THREE.Color([0x365b60,0x60618a,0x9686a6][layer]);
        for(let i=0;i<2048;i++) {
          const a=point(i,0),b=point(i+1,0),c=point(i,-110),d=point(i+1,-110);
          positions.push(...a,...b,...c,...b,...d,...c,...point(i-1,0),...point(i,2+rand()*7),...point(i+1,0));
          for(let j=0;j<9;j++) colors.push(color.r,color.g,color.b);
        }
      }
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
      this.scene.add(new THREE.Mesh(geo,new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true})));
    }

    _queueBroadleafInstance(x, y, z, scale = 1, rotY = 0) {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      const pos = new THREE.Vector3();
      const scl = new THREE.Vector3();

      pos.set(x, y + 2.5 * scale, z);
      scl.set(.23 * scale, 5 * scale, .23 * scale);
      m.compose(pos, q, scl);
      this._broadleafTrunkMatrices.push(m.clone());

      pos.set(x, y + 0.19, z);
      scl.set(2.8 * scale, 1, 2.8 * scale);
      m.compose(pos, new THREE.Quaternion(), scl);
      this._treeShadowMatrices.push(m.clone());

      const puffs = [
        [0, 3.55, 0, 1.55, 1.05],
        [-0.95, 3.05, 0.45, 1.12, 0.82],
        [0.95, 3.1, -0.35, 1.18, 0.84],
        [0.15, 3.05, -0.92, 1.05, 0.78],
        [-0.25, 3.15, 0.92, 1.02, 0.76],
        [0.1, 4.3, 0.05, 1.02, 0.78],
      ];
      for (let i = 0; i < puffs.length; i++) {
        const [px, py, pz, r, sy] = puffs[i];
        const wx = x + (px * cosR + pz * sinR) * scale;
        const wz = z + (-px * sinR + pz * cosR) * scale;
        pos.set(wx, y + (py+2.05) * scale, wz);
        scl.set(r * 1.08 * scale, r * sy * scale, r * 1.05 * scale);
        m.compose(pos, q, scl);
        if (i === 0) this._broadleafCanopyCastA.push(m.clone());
        else if (i % 3 === 0) this._broadleafCanopyA.push(m.clone());
        else if (i % 3 === 1) this._broadleafCanopyB.push(m.clone());
        else this._broadleafCanopyC.push(m.clone());
      }
    }

    _flushStaticInstances() {
      const makeInst = (geo, mat, matrices, castShadow = false) => {
        if (!matrices.length) return;
        const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
        for (let i = 0; i < matrices.length; i++) inst.setMatrixAt(i, matrices[i]);
        inst.instanceMatrix.needsUpdate = true;
        inst.castShadow = castShadow;
        inst.receiveShadow = true;
        inst.matrixAutoUpdate = false;
        inst.updateMatrix();
        this.scene.add(inst);
      };

      const fir=this._forestGeometry('fir'), leaves=this._forestGeometry('leaves');
      for(const mat of [this.matPineA,this.matPineB,this.matFoliageA,this.matFoliageB,this.matFoliageC]) {
        mat.vertexColors=true;
        mat.side=THREE.DoubleSide;
      }
      makeInst(this.unitCyl6, this.matBark, this._pineTrunkMatrices, true);
      makeInst(fir, this.matPineA, this._pineFoliageMatricesA, true);
      makeInst(fir, this.matPineB, this._pineFoliageMatricesB, true);
      const bark=new THREE.MeshToonMaterial({color:0xd5ceb0});
      bark.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 barkPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n barkPos=position;');
        shader.fragmentShader='varying vec3 barkPos;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float band=barkPos.y*29.0+.12*sin(4.*barkPos.x+2.*barkPos.z);
          float knot=sin(floor(band)*67.+barkPos.x*2.+barkPos.z*3.);
          float scar=smoothstep(.67,.95,knot)*(1.-smoothstep(.02,.14,abs(fract(band)-.5)));
          diffuseColor.rgb*=mix(vec3(.85,.9,.87),vec3(.17,.2,.21),scar);
        `);
      };
      makeInst(this.unitCyl6,bark,this._broadleafTrunkMatrices,true);
      makeInst(leaves, this.matFoliageA, this._broadleafCanopyCastA, true);
      makeInst(leaves, this.matFoliageA, this._broadleafCanopyA, false);
      makeInst(leaves, this.matFoliageB, this._broadleafCanopyB, false);
      makeInst(leaves, this.matFoliageC, this._broadleafCanopyC, false);
      const ramp = this.textures ? this.textures.toonRamp : null;
      const rampSoft = this.textures ? this.textures.toonRampSoft : null;
      makeInst(
        this.unitDodecaLow,
        new THREE.MeshToonMaterial({ color: 0x627080, gradientMap: ramp }),
        this._boulderMatrices,
        true
      );
      makeInst(
        leaves,
        new THREE.MeshToonMaterial({color:0x52783c,vertexColors:true,side:THREE.DoubleSide}),
        this._bushMatrices,
        false
      );
      if (this.textures && this._treeShadowMatrices.length > 0) {
        const shMat = new THREE.MeshBasicMaterial({
          map: this.textures.softShadowTex,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        });
        const shInst = new THREE.InstancedMesh(this.unitShadowDecal, shMat, this._treeShadowMatrices.length);
        for (let i = 0; i < this._treeShadowMatrices.length; i++) shInst.setMatrixAt(i, this._treeShadowMatrices[i]);
        shInst.instanceMatrix.needsUpdate = true;
        shInst.matrixAutoUpdate = false;
        shInst.updateMatrix();
        this.scene.add(shInst);
      }
    }

    createBroadleafTree(scale = 1, blossom = false) {
      const group = new THREE.Group();
      const trunk = new THREE.Mesh(this.unitCyl6, this.matBark);
      trunk.scale.set(0.3, 2.8, 0.3);
      trunk.position.y = 1.4;
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      group.add(trunk);

      const canopyMats = blossom
        ? [this.matBlossom, this.matBlossomSoft]
        : [this.matFoliageA, this.matFoliageB, this.matFoliageC];

      const puffs = [
        [0, 3.55, 0, 1.55, 1.05],
        [-0.95, 3.05, 0.45, 1.12, 0.82],
        [0.95, 3.1, -0.35, 1.18, 0.84],
        [0.15, 3.05, -0.92, 1.05, 0.78],
        [-0.25, 3.15, 0.92, 1.02, 0.76],
        [0.1, 4.3, 0.05, 1.02, 0.78],
      ];
      for (let i = 0; i < puffs.length; i++) {
        const [px, py, pz, r, sy] = puffs[i];
        const puff = new THREE.Mesh(this.unitDodeca, canopyMats[i % canopyMats.length]);
        puff.position.set(px, py, pz);
        puff.scale.set(r * 1.08, r * sy, r * 1.05);
        puff.castShadow = i === 0;
        puff.receiveShadow = true;
        group.add(puff);
      }

      group.scale.setScalar(scale);
      return group;
    }

    createFlowerCluster(colorHex = 0xef6c84, scale = 1) {
      const group = new THREE.Group();
      const rampSoft = this.textures ? this.textures.toonRampSoft : null;
      const matPetal = new THREE.MeshToonMaterial({ color: colorHex, gradientMap: rampSoft });
      const matCenter = new THREE.MeshToonMaterial({ color: 0xfad255, gradientMap: rampSoft });
      const matStem = new THREE.MeshToonMaterial({ color: 0x3e9445, gradientMap: rampSoft });

      for (let i = 0; i < 3; i++) {
        const fg = new THREE.Group();
        const h = 0.35 + i * 0.14;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, h, 5), matStem);
        stem.position.y = h / 2;
        fg.add(stem);

        const head = new THREE.Group();
        head.position.y = h;
        head.rotation.x = 0.22;
        head.add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), matCenter));
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          const petal = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 5), matPetal);
          petal.scale.set(1.1, 0.35, 0.8);
          petal.position.set(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12);
          head.add(petal);
        }
        fg.add(head);
        fg.position.set((i - 1) * 0.28, 0, i % 2 === 0 ? 0.14 : -0.14);
        const baseRotZ = (i - 1) * 0.14;
        fg.rotation.z = baseRotZ;
        group.add(fg);

        this.flowers.push({
          cluster: group,
          pivot: fg,
          baseRotZ,
          rotX: 0,
          rotZ: baseRotZ,
          velX: 0,
          velZ: 0,
          // Unique random deflection bias per stem so stems part in varied directions!
          randBiasX: (this.rand() - 0.5) * 0.9,
          randBiasZ: (this.rand() - 0.5) * 0.9,
          phase: this.rand() * Math.PI * 2,
        });
      }
      group.scale.setScalar(scale);
      return group;
    }

    _buildWoodlandFoliage() {
      const sample = rand => [rand()*174-87,rand()*198-96];
      const clear = (x,z) => Math.hypot(x,z-84)<9 || Math.hypot(x,z+68)<9 ||
        this.graph.shore(x,z)<2 || Math.abs(x)<4 ||
        (Math.abs(x+42)<6 && z<-12 && z>-46) ||
        (x>38 && x<54 && z<40 && z>-44);
      for (const type of ['broadleafTree','pineTree']) {
        const pine = type === 'pineTree';
        const trees = window.QuietAscent.Placement.scatterInHabitat(this,type,sample,pine?630:235,this.rand,{
          minSpacing:pine?3.7:5.2, maxAttempts:14000,
          exclude:(x,z) => clear(x,z) || this.distanceToTrail(x,z)<2.5 ||
            this.builder.isBlockedForFoliage(x,z,2.3) ||
            (Math.sin(x*.17+z*.09)+Math.cos(.23*z)>.95 && this.graph.signedDistanceToPlayable(x,z)<-8),
        });
        for (const tree of trees) {
          const {x,y,z} = tree;
          const scale = tree.scale = pine ? 1.16+this.rand()*1.6 : 1.1+this.rand()*.62;
          this.placedFoliage.push(tree);
          const queue = pine ? this._queuePineInstance : this._queueBroadleafInstance;
          queue.call(this,x,y-.36,z,scale,this.rand()*6.28);
          this.builder.registry.register({layer:'foliage',type:'circle',cx:x,cz:z,
            radius:(pine ? .21 : .39)*scale,minY:y-1,maxY:y+3*scale,solid:true});
          this._treeShadowMatrices.push(new THREE.Matrix4().makeScale(scale*3,1,scale*3).setPosition(x,y+.03,z));
        }
      }
      // Low salal along forest margins, with gaps where the ground is worn.
      for (let i=0;i<3900;i++) {
        const [x,z] = sample(this.rand);
        if (clear(x,z) || this.distanceToTrail(x,z)<1.65 || this.graph.shore(x,z)<1 ||
            this.builder.isBlockedForFoliage(x,z,.65) || this.getTerrainGradient(x,z).slope>.76) continue;
        const r = .25+this.rand()*.68;
        this._bushMatrices.push(new THREE.Matrix4().makeScale(r,r*.65,r*.88)
          .setPosition(x,this.getGrottoGroundHeight(x,z),z));
      }
    }

    _buildWoodlandSunbeams() {
      if (!this.textures || !this.textures.sunbeamTex) return;
      const beamSpecs = [
        {x:-42,y:31,z:-8,w:9,h:28,rotZ:-.36,rotY:.2,op:.17},
        {x:32,y:20,z:12,w:12,h:32,rotZ:-.38,rotY:.2,op:.13},
        {x:-39,y:15,z:45,w:8,h:34,rotZ:-.4,rotY:.3,op:.14},
      ];
      for (let i = 0; i < beamSpecs.length; i++) {
        const b = beamSpecs[i];
        const mat = new THREE.MeshBasicMaterial({
          map: this.textures.sunbeamTex,
          color: 0xfff0c4,
          transparent: true,
          opacity: b.op,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const geo = new THREE.PlaneGeometry(b.w, b.h);
        const group = new THREE.Group();
        group.position.set(b.x, b.y, b.z);
        group.rotation.y = b.rotY;
        group.rotation.z = b.rotZ;
        const p1 = new THREE.Mesh(geo, mat);
        const p2 = new THREE.Mesh(geo, mat);
        p2.rotation.y = Math.PI / 2;
        group.add(p1, p2);
        group.updateMatrixWorld(true);
        group.traverse((o) => { o.matrixAutoUpdate = false; });
        this.scene.add(group);
        this.sunbeams.push({ mat, baseOp: b.op, phase: i * 1.4 });
      }
    }

    _buildFloatingMotes() {
      const count = 72;
      const geo = new THREE.OctahedronGeometry(0.08, 0);
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfff3c4,
        transparent: true,
        opacity: 0.72,
      });
      this.moteInst = new THREE.InstancedMesh(geo, mat, count);
      this.moteInst.frustumCulled = false;
      this.moteInst.matrixAutoUpdate = false;
      this.moteInst.updateMatrix();
      this.scene.add(this.moteInst);

      for (let i = 0; i < count; i++) {
        const origin = new THREE.Vector3(
          -47 + this.rand() * 94,
          2.0 + this.rand() * 24,
          -46 + this.rand() * 96
        );
        this._tmpMat4.makeTranslation(origin.x, origin.y, origin.z);
        this.moteInst.setMatrixAt(i, this._tmpMat4);
        this.motes.push({ origin, phase: this.rand() * Math.PI * 2, speed: 0.4 + this.rand() * 0.6 });
      }
      this.moteInst.instanceMatrix.needsUpdate = true;
    }

    _buildAlpineClouds() {
      const rampSoft = this.textures ? this.textures.toonRampSoft : null;
      const cloudMatBright = new THREE.MeshToonMaterial({
        color: 0xffffff,
        emissive: 0x8cbce0,
        emissiveIntensity: 0.36,
        gradientMap: rampSoft,
      });
      const cloudMatSoft = new THREE.MeshToonMaterial({
        color: 0xf0f7fd,
        emissive: 0x7eaed4,
        emissiveIntensity: 0.38,
        gradientMap: rampSoft,
      });

      this._cloudPuffsBright = [];
      this._cloudPuffsSoft = [];

      for (let i = 0; i < 22; i++) {
        const puffs = 3 + Math.floor(this.rand() * 2);
        const target = i % 2 === 0 ? this._cloudPuffsBright : this._cloudPuffsSoft;
        const cx = 120 + this.rand() * 210;
        const cz = -305 + this.rand() * 210;
        const cy = 72 + this.rand() * 115;
        const speed = 0.8 + this.rand() * 1.1;
        const phase = this.rand() * Math.PI * 2;
        for (let p = 0; p < puffs; p++) {
          const r = 5.0 + this.rand() * 6.5;
          target.push({
            x: cx + (p - puffs / 2) * 7.8,
            y: cy + (this.rand() - 0.5) * 2.4,
            baseZ: cz + (this.rand() - 0.5) * 5.0,
            sx: r * 1.55,
            sy: r * 0.5,
            sz: r * 1.05,
            speed,
            phase,
          });
        }
      }

      for (let i = 0; i < 16; i++) {
        const puffs = 3;
        const cx = 105 + this.rand() * 120;
        const cz = -265 + this.rand() * 160;
        const cy = 0 + this.rand() * 8;
        const speed = 0.5 + this.rand() * 0.8;
        const phase = this.rand() * Math.PI * 2;
        for (let p = 0; p < puffs; p++) {
          const r = 4.0 + this.rand() * 4.5;
          this._cloudPuffsSoft.push({
            x: cx + (p - 1) * 9.0,
            y: cy + (this.rand() - 0.5) * 1.6,
            baseZ: cz + (this.rand() - 0.5) * 6.0,
            sx: r * 1.8,
            sy: r * 0.28,
            sz: r * 1.2,
            speed,
            phase,
          });
        }
      }

      const makeCloudInst = (list, mat) => {
        const inst = new THREE.InstancedMesh(this.unitDodecaLow, mat, list.length);
        inst.frustumCulled = false;
        inst.matrixAutoUpdate = false;
        inst.updateMatrix();
        for (let i = 0; i < list.length; i++) {
          const c = list[i];
          this._tmpPos.set(c.x, c.y, c.baseZ);
          this._tmpScale.set(c.sx, c.sy, c.sz);
          this._tmpMat4.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
          inst.setMatrixAt(i, this._tmpMat4);
        }
        inst.instanceMatrix.needsUpdate = true;
        this.revealVistaGroup.add(inst);
        return inst;
      };

      this._cloudInstBright = makeCloudInst(this._cloudPuffsBright, cloudMatBright);
      this._cloudInstSoft = makeCloudInst(this._cloudPuffsSoft, cloudMatSoft);
    }

    _buildRevealMountain(mx, mz, baseR, rotations, shoulder) {
      const mGroup = new THREE.Group();
      mGroup.position.set(mx, -16, mz);

      const height = 228;
      const geo = new THREE.CylinderGeometry(1.6, baseR, height, 56, 52, false);
      geo.translate(0, height / 2, 0);

      const pos = geo.attributes.position;
      const colors = [];

      const cFootGreen = new THREE.Color(0x318c34);
      const cPineBelt = new THREE.Color(0x1f5534);
      const cAlpineMeadow = new THREE.Color(0x5b8a42);
      const cWarmGranite = new THREE.Color(0x6e6961);
      const cSlateWall = new THREE.Color(0x4a5b6e);
      const cGlacierBlue = new THREE.Color(0x95c1e3);
      const cSummitSnow = new THREE.Color(0xf7fbff);

      const getMountainR = (yLocal, ang) => {
        const t = THREE.MathUtils.clamp(yLocal / height, 0, 1);
        const profile = Math.pow(1 - t, 1.06);
        const ridge =
          Math.sin(ang * 4 + 0.6) * 11.0 * (1 - t * 0.68) +
          Math.cos(ang * 7 - yLocal * 0.03) * 5.4 * (1 - t * 0.6) +
          Math.sin(ang * 11 + yLocal * 0.05) * 2.5 * (1 - t * 0.5);
        return Math.max(1.4, baseR * profile + ridge);
      };

      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i);
        const y = pos.getY(i);
        let z = pos.getZ(i);
        const r = Math.hypot(x, z);
        const ang = Math.atan2(z, x);

        if (r > 0.01) {
          const targetR = getMountainR(y, ang);
          const s = targetR / r;
          x *= s;
          z *= s;
          pos.setXYZ(i, x, y, z);
        }

        const worldY = y - 16;
        const snowLineNoise = Math.sin(ang * 5 + y * 0.08) * 11 + Math.cos(ang * 3) * 7;
        const alt = worldY + snowLineNoise;

        const col = new THREE.Color();
        if (alt < 28) {
          col.lerpColors(cFootGreen, cPineBelt, THREE.MathUtils.clamp((alt - 4) / 24, 0, 1));
        } else if (alt < 58) {
          col.lerpColors(cPineBelt, cAlpineMeadow, THREE.MathUtils.clamp((alt - 28) / 30, 0, 1));
        } else if (alt < 86) {
          col.lerpColors(cAlpineMeadow, cWarmGranite, THREE.MathUtils.clamp((alt - 58) / 28, 0, 1));
        } else if (alt < 122) {
          col.lerpColors(cWarmGranite, cSlateWall, THREE.MathUtils.clamp((alt - 86) / 36, 0, 1));
        } else if (alt < 150) {
          col.lerpColors(cSlateWall, cGlacierBlue, THREE.MathUtils.clamp((alt - 122) / 28, 0, 1));
        } else {
          col.lerpColors(cGlacierBlue, cSummitSnow, THREE.MathUtils.clamp((alt - 150) / 22, 0, 1));
        }
        colors.push(col.r, col.g, col.b);
      }

      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const rampSoft = this.textures ? this.textures.toonRampSoft : null;
      const mountainMesh = new THREE.Mesh(
        geo,
        new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: rampSoft })
      );
      mountainMesh.receiveShadow = true;
      mGroup.add(mountainMesh);

      const subPeaks = [
        { x: -24, y: -18, z: -68, r: 48, h: 138, snow: true },
        { x: 18, y: -18, z: 72, r: 52, h: 148, snow: true },
        { x: -64, y: -16, z: 34, r: 42, h: 76, snow: false },
        { x: -68, y: -16, z: -28, r: 38, h: 68, snow: false },
        shoulder,
      ];
      const cSubRock = new THREE.Color(0x5a6e82);
      const cSubFoothill = new THREE.Color(0x31663c);
      const cSubSnow = new THREE.Color(0xf5faff);
      const subPeakMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: rampSoft });

      for (const [index, sp] of subPeaks.entries()) {
        const spGeo = new THREE.ConeGeometry(sp.r, sp.h, 24, 18);
        const spPos = spGeo.attributes.position;
        const spCols = [];
        for (let i = 0; i < spPos.count; i++) {
          let vx = spPos.getX(i);
          const vy = spPos.getY(i);
          let vz = spPos.getZ(i);
          const hFrac = (vy + sp.h / 2) / sp.h;
          const rHoriz = Math.hypot(vx, vz);
          if (rHoriz > 0.1 && hFrac < 0.98) {
            const ang = Math.atan2(vz, vx);
            const ridge = 1 + Math.sin(ang * 5 + sp.x) * 0.14 * (1 - hFrac * 0.5);
            vx *= ridge;
            vz *= ridge;
            spPos.setXYZ(i, vx, vy, vz);
          }
          const col = new THREE.Color();
          if (sp.snow) {
            const snowNoise = Math.sin(vx * 0.14 + vz * 0.12) * 0.07;
            if (hFrac + snowNoise > 0.62) col.copy(cSubSnow);
            else if (hFrac + snowNoise > 0.48) col.lerpColors(cSubRock, cSubSnow, (hFrac + snowNoise - 0.48) / 0.14);
            else col.lerpColors(cSubFoothill, cSubRock, THREE.MathUtils.clamp(hFrac / 0.35, 0, 1));
          } else {
            col.lerpColors(cSubFoothill, cSubRock, THREE.MathUtils.clamp(hFrac / 0.78, 0, 1));
          }
          spCols.push(col.r, col.g, col.b);
        }
        spGeo.setAttribute('color', new THREE.Float32BufferAttribute(spCols, 3));
        spGeo.computeVertexNormals();
        const mesh = new THREE.Mesh(spGeo, subPeakMat);
        mesh.position.set(sp.x, sp.y + sp.h * 0.45, sp.z);
        mesh.rotation.y = rotations[index];
        mGroup.add(mesh);
      }

      const matBeaconFire = new THREE.MeshBasicMaterial({ color: 0xffb347 });
      const matFlagCoral = new THREE.MeshBasicMaterial({ color: 0xf25c6e, side: THREE.DoubleSide });
      const campBeacons = [
        { y: 84, ang: Math.PI + 0.18 },
        { y: 146, ang: Math.PI - 0.14 },
      ];
      for (const cb of campBeacons) {
        const yLocal = cb.y + 16;
        const r = getMountainR(yLocal, cb.ang) + 2.5;
        const lp = new THREE.Vector3(Math.cos(cb.ang) * r, yLocal, Math.sin(cb.ang) * r);
        const fire = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), matBeaconFire);
        fire.position.copy(lp).add(new THREE.Vector3(0, 1.4, 0));
        mGroup.add(fire);

        for (let s = 0; s < 3; s++) {
          const puff = new THREE.Mesh(
            new THREE.DodecahedronGeometry(1.0, 0),
            new THREE.MeshBasicMaterial({ color: 0xfff8ed, transparent: true, opacity: 0.42 })
          );
          mGroup.add(puff);
          this.mountainCampSmoke.push({
            mesh: puff,
            origin: lp.clone().add(new THREE.Vector3(0, 2.5, 0)),
            offset: s / 3,
          });
        }
      }

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 12.0, 6), this.matBark);
      pole.position.set(0, height + 4.0, 0);
      mGroup.add(pole);
      const flagGeo = new THREE.PlaneGeometry(7.8, 3.4);
      flagGeo.translate(3.9, 0, 0);
      const flag = new THREE.Mesh(flagGeo, matFlagCoral);
      flag.position.set(0, height + 8.4, 0);
      mGroup.add(flag);
      this.mountainFlags.push({ mesh: flag, phase: 0 });

      this.revealVistaGroup.add(mGroup);
      return { group: mGroup, summit: new THREE.Vector3(mx, mGroup.position.y + height, mz) };
    }

    _buildDistantRanges() {
      const positions = [], colors = [], indices = [];
      const vertex = (x, y, z, color) => {
        positions.push(x, y, z);
        colors.push(color.r, color.g, color.b);
        return positions.length / 3 - 1;
      };
      const random = mulberry32(427);
      const { sin, cos, exp } = Math;
      const bell = (t) => exp(-t * t);
      const meadow = new THREE.Color(0x448049);
      const forest = new THREE.Color(0x16473b);
      const slate = new THREE.Color(0x415d78);
      const mist = new THREE.Color(0x8296bd);
      const water = new THREE.Color(0x40b5ce);
      const rows = [];

      const bounds = this.graph.computeTerrainBounds();
      // Keep the river beyond the reserved cells as the trail expands east.
      const riverX = bounds.maxX + 65;
      for (let j = -72; j <= 39; j++) {
        const z = j * (8 + Math.abs(j) * 0.1);
        const river = riverX + 16 * sin(z / 27) + 7 * sin(z / 12);
        const width = 6 + 1.2 * cos(z / 13) + 22 * bell((z + 65) / 38);
        const row = [];
        rows.push(row);
        for (let i = -33; i <= 33; i++) {
          const side = Math.sign(i);
          const k = Math.abs(i);
          const bank = river + side * width;
          const t = Math.max(0, k - 1) / 32;
          const x = k ? THREE.MathUtils.lerp(bank, side * 480, t * (0.54 + 0.46 * t)) : river;
          const r = Math.hypot(x, z + 75);
          const noise = sin(x / 26 + cos(z / 23)) + cos(z / 19 + x / 31);
          const relief = noise * 7 + random() * 5;
          const ridge = r + noise * 13;
          const hills = (22 + relief) * Math.min(1, (k - 1) / 3);
          const peaks =
            (48 + relief) * bell((ridge - 235) / 46) +
            (94 + relief * 2) * bell((ridge - 345) / 40) +
            (140 + relief * 2.5) * bell((ridge - 455) / 47);
          const foot = 26 * bell((x - 240) / 72) * bell((z + 200) / 75);
          const ceiling = -6 + 200 * THREE.MathUtils.smoothstep(r, 125, 240);
          // Beyond the bird ledge the valley rolls up into successive ridges.
          const uplands = THREE.MathUtils.smoothstep(-z, 410, 540);
          const ranges = 38 + relief + 48 * bell((x - 284 + noise * 22) / 38)
            + 98 * bell((x - 426 + noise * 27) / 52);
          const lowlands = Math.min(ceiling, -28 + Math.max(k >= 2 ? 6 : 0, hills) + peaks + foot);
          // Keep the near bank below the sightline to the water.
          const bankHeight = x < river ? Math.min(lowlands, -27 + (river - x) * .18) : lowlands;
          const y = THREE.MathUtils.lerp(bankHeight, ranges, uplands);
          const tint = meadow
            .clone()
            .lerp(forest, 0.56 + noise * 0.2)
            .lerp(slate, THREE.MathUtils.smoothstep(y, 4, 48))
            .lerp(mist, THREE.MathUtils.smoothstep(r, 205, 475) * 0.72)
            .multiplyScalar(0.84 + random() * 0.28);
          row.push(vertex(x, k <= 1 && Math.abs(z + 65) < 200 ? -28 : y, z, tint));
        }
      }

      // Reserve the entire generated terrain, including future trail extensions.
      // Lower whole overlapping cells before planting trees. Shared vertices keep
      // the basin continuous, even where a coarse cell straddles the boundary.
      const ground = this.meadow.geometry.attributes.position;
      let floor = Infinity;
      for (let i = 0; i < ground.count; i++) floor = Math.min(floor, ground.getY(i));
      const cells = [];
      const treeMargin = 3; // maximum crown radius is 6.6 * 0.32
      for (let j = 1; j < rows.length; j++) {
        for (let i = 1; i < rows[j].length; i++) {
          const a = rows[j - 1][i - 1], b = rows[j - 1][i];
          const c = rows[j][i - 1], d = rows[j][i];
          // Rows run west to east, with monotonically increasing z.
          const covered =
            Math.min(positions[a * 3], positions[c * 3]) <= bounds.maxX + treeMargin &&
            Math.max(positions[b * 3], positions[d * 3]) >= bounds.minX - treeMargin &&
            positions[a * 3 + 2] <= bounds.maxZ + treeMargin &&
            positions[c * 3 + 2] >= bounds.minZ - treeMargin;
          if (covered) {
            for (const v of [a, b, c, d]) {
              positions[v * 3 + 1] = Math.min(positions[v * 3 + 1], floor - 12);
            }
          }
          cells.push({ a, b, c, d, i, covered });
        }
      }

      for (const { a, b, c, d, i, covered } of cells) {
        indices.push(a, c, b, b, c, d);
        if (covered) continue;
        const x = positions[a * 3], z = positions[a * 3 + 2];
        if (i >= 32 && i <= 35 && Math.abs(z + 65) < 235) {
          const start = positions.length / 3;
          for (const v of [a, b, c, d]) {
            vertex(positions[v * 3], -26, positions[v * 3 + 2], water);
          }
          indices.push(start, start + 2, start + 1, start + 1, start + 2, start + 3);
        }
        const highForest = z < -490 && x > bounds.maxX && x < 330;
        if (!highForest && (positions[a * 3 + 1] > 28 || Math.hypot(x, z + 65) > 265)) continue;
        if (random() < 0.46) continue;
        for (let n = 0; n < 4; n++) {
          const u = random(), v = random() * (1 - u);
          const sample = (axis) =>
            positions[a * 3 + axis] * (1 - u - v) + positions[b * 3 + axis] * u + positions[c * 3 + axis] * v;
          const tx = sample(0), ty = sample(1), tz = sample(2);
          if (ty < -25) continue;
          const h = 2.4 + random() * 4.2;
          const p = vertex(tx, ty + h, tz, forest);
          for (let m = 0; m < 3; m++) {
            const angle = (m * Math.PI * 2) / 3;
            vertex(tx + h * 0.32 * cos(angle), ty - 1, tz + h * 0.32 * sin(angle), forest);
          }
          indices.push(p, p + 2, p + 1, p, p + 3, p + 2, p, p + 1, p + 3);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      const basin = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
      this.distantBasin = basin;
      this.scene.add(basin);
    }

    spawnBird(perchPos) {
      const group = new THREE.Group();
      group.position.copy(perchPos);

      const bodyColors = [0x4c8ec4, 0xe86c7a, 0xeba942, 0x4ca696];
      const bodyCol = bodyColors[this.birds.length % bodyColors.length];
      const rampSoft = this.textures ? this.textures.toonRampSoft : null;
      const matBody = new THREE.MeshToonMaterial({ color: bodyCol, gradientMap: rampSoft });
      const matBelly = new THREE.MeshToonMaterial({ color: 0xfaf4e8, gradientMap: rampSoft });
      const matBeak = new THREE.MeshToonMaterial({ color: 0xf5b23e, gradientMap: rampSoft });

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 7), matBody);
      body.scale.set(0.88, 0.85, 1.3);
      body.position.y = 0.13;
      body.castShadow = false;

      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.1, 7, 6), matBelly);
      belly.position.set(0, 0.11, 0.04);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 7), matBody);
      head.position.set(0, 0.23, 0.1);

      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.09, 5), matBeak);
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.22, 0.21);

      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.16), matBody);
      tail.position.set(0, 0.15, -0.18);
      tail.rotation.x = 0.35;

      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.13), matBody);
      wingL.position.set(-0.12, 0.16, 0);
      const wingR = wingL.clone();
      wingR.position.x = 0.12;

      group.add(body, belly, head, beak, tail, wingL, wingR);
      group.rotation.y = this.rand() * Math.PI * 2;
      this.scene.add(group);

      this.birds.push({
        group,
        wingL,
        wingR,
        perchPos: perchPos.clone(),
        state: 'perched',
        vel: new THREE.Vector3(),
        flyTimer: 0,
        chirpTimer: 1.8 + this.rand() * 5.0,
        hopPhase: this.rand() * Math.PI * 2,
      });
    }

    ridgeExposure(pos) {
      return THREE.MathUtils.smoothstep(pos.y,6,20);
    }

    update(dt, time, playerPos, sound, cameraUnderwater = false, camera = null) {
      const revealBlend = playerPos ? this.ridgeExposure(playerPos) : 0;
      if (cameraUnderwater) {
        this.currentFogColor.lerp(this.underwaterFogColor, Math.min(1, dt * 10));
        this.scene.fog.color.copy(this.currentFogColor);
        this.scene.fog.density += (0.045 - this.scene.fog.density) * Math.min(1, dt * 10);
      } else {
        this._tmpFogTarget.copy(this.grottoFogColor).lerp(this.revealFogColor, revealBlend);
        this.currentFogColor.lerp(this._tmpFogTarget, Math.min(1, dt * 8));
        this.scene.fog.color.copy(this.currentFogColor);
        const targetDensity = THREE.MathUtils.lerp(this.valleyDensity,this.overlookDensity,revealBlend);
        this.scene.fog.density += (targetDensity - this.scene.fog.density) * Math.min(1, dt * 8);
      }

      if (this.waterShaderMat) {
        this.waterShaderMat.uniforms.uTime.value = time;
        this.waterShaderMat.uniforms.uFogColor.value.copy(this.currentFogColor);
        this.waterShaderMat.uniforms.uFogDensity.value = this.scene.fog.density;
      }

      if (camera) {
        if (this.skyMesh) this.skyMesh.position.copy(camera.position);
        if (this.sunDisc && this.skyUniforms) {
          this.sunDisc.position.copy(camera.position).addScaledVector(this.skyUniforms.sunDir.value, 410);
        }
        camera.updateMatrixWorld();
        this._viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        this._viewFrustum.setFromProjectionMatrix(this._viewProjection);
      }
      const showVista = !camera || this._viewFrustum.intersectsBox(this._vistaBounds);
      this.revealVistaGroup.visible = showVista;

      for (const sb of this.sunbeams) {
        sb.mat.opacity = sb.baseOp * (0.88 + 0.12 * Math.sin(time * 0.65 + sb.phase));
      }

      if (this.moteInst) {
        for (let i = 0; i < this.motes.length; i++) {
          const m = this.motes[i];
          this._tmpMat4.makeTranslation(
            m.origin.x + Math.cos(time * m.speed * 0.7 + m.phase) * 0.5,
            m.origin.y + Math.sin(time * m.speed + m.phase) * 0.7,
            m.origin.z
          );
          this.moteInst.setMatrixAt(i, this._tmpMat4);
        }
        this.moteInst.instanceMatrix.needsUpdate = true;
      }

      if (showVista) {
        const updateCloudInst = (inst, list) => {
          if (!inst) return;
          for (let i = 0; i < list.length; i++) {
            const c = list[i];
            this._tmpPos.set(c.x, c.y, c.baseZ + Math.sin(time * 0.05 * c.speed + c.phase) * 14);
            this._tmpScale.set(c.sx, c.sy, c.sz);
            this._tmpMat4.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
            inst.setMatrixAt(i, this._tmpMat4);
          }
          inst.instanceMatrix.needsUpdate = true;
        };
        updateCloudInst(this._cloudInstBright, this._cloudPuffsBright);
        updateCloudInst(this._cloudInstSoft, this._cloudPuffsSoft);

        for (const f of this.mountainFlags) {
          f.mesh.rotation.y = Math.sin(time * 3.1 + f.phase) * 0.26;
        }

        for (const s of this.mountainCampSmoke) {
          const t = (time * 0.14 + s.offset) % 1;
          s.mesh.position.set(
            s.origin.x + Math.sin(time + s.offset * 5) * 0.8,
            s.origin.y + t * 14,
            s.origin.z + t * 3.0
          );
          s.mesh.scale.setScalar(0.8 + t * 1.6);
          s.mesh.material.opacity = (1 - t) * 0.42;
        }
      }

      // Springy interactive wildflowers: part out of Ada's way with random scatter and bounce back!
      if (this.flowers.length > 0 && dt > 0) {
        const clampedDt = Math.min(dt, 0.05);
        const stiffness = 78;
        const damping = 7.2;
        for (let i = 0; i < this.flowers.length; i++) {
          const f = this.flowers[i];
          const sc = f.cluster.scale.x;
          const wx = f.cluster.position.x + f.pivot.position.x * sc;
          const wy = f.cluster.position.y;
          const wz = f.cluster.position.z + f.pivot.position.z * sc;

          // Subtle ambient breeze sway
          let targetX = Math.sin(time * 1.6 + f.phase) * 0.04;
          let targetZ = f.baseRotZ + Math.cos(time * 1.4 + f.phase) * 0.04;

          if (playerPos) {
            const dx = wx - playerPos.x;
            const dy = Math.abs(wy - playerPos.y);
            const dz = wz - playerPos.z;
            const dSq = dx * dx + dz * dz;
            if (dy < 1.5 && dSq < 1.15 * 1.15) {
              const dist = Math.sqrt(dSq) || 0.001;
              const push = Math.pow(1 - dist / 1.15, 0.85);
              // Combine push-away vector with each stem's random scatter bias
              let dirX = dx / dist + f.randBiasX;
              let dirZ = dz / dist + f.randBiasZ;
              const dLen = Math.hypot(dirX, dirZ) || 1;
              dirX /= dLen;
              dirZ /= dLen;
              const bend = push * 1.05;
              // Rotate around +X tilts toward +Z; rotate around -Z tilts toward +X
              targetX += dirZ * bend;
              targetZ -= dirX * bend;
            }
          }

          // Damped harmonic spring for lively bounce-back!
          f.velX += ((targetX - f.rotX) * stiffness - f.velX * damping) * clampedDt;
          f.velZ += ((targetZ - f.rotZ) * stiffness - f.velZ * damping) * clampedDt;
          f.rotX += f.velX * clampedDt;
          f.rotZ += f.velZ * clampedDt;
          f.pivot.rotation.x = f.rotX;
          f.pivot.rotation.z = f.rotZ;
        }
      }

      for (const b of this.birds) {
        if (b.state === 'perched') {
          const bob = Math.max(0, Math.sin(time * 3.2 + b.hopPhase)) * 0.04;
          b.group.position.y = b.perchPos.y + bob;
          b.wingL.rotation.z = 0.25;
          b.wingR.rotation.z = -0.25;

          if (playerPos) {
            const dist = b.group.position.distanceTo(playerPos);
            b.chirpTimer -= dt;
            if (b.chirpTimer <= 0 && dist < 24) {
              if (sound) sound.playBirdChirp(Math.max(0.02, 0.068 * (1 - dist / 26)));
              b.chirpTimer = 4.5 + Math.random() * 6.5;
              b.group.rotation.y += (Math.random() - 0.5) * 1.1;
            }
            if (dist < 4.0) {
              b.state = 'flying';
              b.flyTimer = 0;
              this._tmpAway.copy(b.group.position).sub(playerPos);
              this._tmpAway.y = 0;
              if (this._tmpAway.lengthSq() < 0.01) this._tmpAway.set(1, 0, 0);
              this._tmpAway.normalize();
              b.vel.set(this._tmpAway.x * 7.2 + (Math.random() - 0.5) * 2.2, 4.8, this._tmpAway.z * 7.2 + (Math.random() - 0.5) * 2.2);
              b.group.rotation.y = Math.atan2(b.vel.x, b.vel.z);
              if (sound) sound.playBirdFlutter();
            }
          }
        } else if (b.state === 'flying') {
          b.flyTimer += dt;
          const bankAngle = 0.45 * dt;
          const vx = b.vel.x * Math.cos(bankAngle) - b.vel.z * Math.sin(bankAngle);
          const vz = b.vel.x * Math.sin(bankAngle) + b.vel.z * Math.cos(bankAngle);
          b.vel.x = vx;
          b.vel.z = vz;
          b.vel.y = Math.min(6.4, b.vel.y + 0.6 * dt);
          b.group.position.addScaledVector(b.vel, dt);
          b.group.rotation.y = Math.atan2(b.vel.x, b.vel.z);
          const flap = Math.sin(b.flyTimer * 26) * 0.9;
          b.wingL.rotation.z = flap;
          b.wingR.rotation.z = -flap;

          if (b.flyTimer > 5.0) {
            b.state = 'gone';
            b.group.visible = false;
          }
        } else if (b.state === 'gone' && playerPos) {
          if (playerPos.distanceTo(b.perchPos) > 24) {
            b.state = 'perched';
            b.group.position.copy(b.perchPos);
            b.group.visible = true;
            b.chirpTimer = 3.0 + Math.random() * 4.0;
          }
        }
      }
    }
  }

  window.QuietAscent.MountainWorld = MountainWorld;
})();

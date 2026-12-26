// World Environment for Quiet Ascent — Section 1 (True Trail-Carved Foothills):
// Continuous winding dirt-and-rock trail sculpted directly into the terrain (up & down hills, S-bends, natural washouts & creek)
// 1. Base camp -> 2. Enclosed woodland -> 3. Rocky creek -> 4. Woodland interior -> 5. Rocky ascent -> 6. Mountain reveal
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
      this.waterLevel = -0.35;
      this.upperWaterLevel = 10.6;
      this.waterShaderMat = null;
      this.waterfallShaderMat = null;
      this.underwaterPlants = [];

      // =======================================================================
      // 8-STAGE WINDING TRAIL SPINE: [x, z, y, halfWidth, surfaceKind]
      // 1. Base camp & flat woods -> 2. Gentle slopes -> 3. Walkway gap -> 4. Uneventful woods
      // 5. Shallow creek -> 6. Rock formations -> 7. Damaged trail & rocky detour -> 8. Mountain reveal
      // =======================================================================
      this._trailSpine = [
        // Stage 1 (0:00-0:45): Base camp & flat woodland trail (Movement & camera)
        [-8.0, 92.0, 0.0, 4.5, 'dirt'],
        [-8.0, 76.0, 0.0, 3.2, 'dirt'],
        [-13.5, 65.5, 0.0, 3.1, 'dirt'],
        [-18.0, 55.0, 0.0, 3.1, 'dirt'],
        // Stage 2 (0:45-1:15): Winding trail with gentle slopes (Navigation)
        [-18.5, 45.0, 1.35, 3.0, 'dirt'],
        [-13.0, 36.5, 2.45, 3.0, 'dirt'], // Gentle knoll crest
        [-4.5, 32.5, 1.9, 3.0, 'dirt'],   // Gentle downhill East
        [3.5, 28.5, 1.55, 3.0, 'dirt'],
        // Stage 3 (1:15-1:45): Small gap in a wooden walkway (Basic jumping)
        [5.0, 21.5, 1.55, 3.0, 'walkwayDip'],
        [6.5, 14.5, 1.55, 3.0, 'dirt'],
        // Stage 4 (1:45-2:15): Uneventful woodland trail (Reinforce movement)
        [10.5, 5.5, 1.25, 3.1, 'dirt'],
        [8.0, -3.5, 0.75, 3.1, 'dirt'],
        [2.0, -10.5, 0.35, 3.1, 'dirt'],  // Trail arrives at south bank of perpendicular lower creek!
        // Stage 5 (2:15-2:45): Perpendicular crossing straight ACROSS shallow creek (Consecutive jumps)
        [0.0, -18.5, -1.1, 4.8, 'creek'],
        [-2.0, -27.5, 0.9, 3.2, 'dirt'],  // Exits straight onto north bank!
        // Stage 6 (2:45-3:30): Winding trail around rock formations (Spatial awareness)
        [-10.5, -35.5, 2.0, 3.1, 'dirt'],
        [-15.5, -45.5, 3.1, 3.1, 'dirt'],
        [-14.0, -56.5, 4.0, 3.1, 'dirt'],  // Loops around Rock Formation 1 (-6.5, -56.5)
        [-4.5, -63.0, 4.9, 3.1, 'dirt'],
        [7.0, -66.5, 5.7, 3.1, 'dirt'],    // Loops around Rock Formation 2 (1.5, -60)
        [11.5, -75.5, 6.5, 3.1, 'dirt'],
        [2.0, -82.5, 7.2, 3.1, 'dirt'],    // Loops around Rock Formation 3 (-5.5, -76.5)
        [-10.5, -86.5, 8.0, 3.1, 'dirt'],  // Mossy Dell (Optional quiet bench discovery branches West!)
        [-15.5, -94.0, 9.2, 3.1, 'dirt'],  // Loops around Rock Formation 4 (-4, -92.5)
        [-5.5, -100.5, 10.6, 3.1, 'dirt'], // Climbs smoothly up to the Upper River bank!
        // Stage 7 (3:30-4:30): Lengthwise Upper River Crossing (Moderate platforming climax!)
        [2.5, -106.5, 11.2, 3.2, 'dirt'],  // South entry bank of Upper River (water at y = 10.6!)
        [3.5, -115.0, 9.6, 5.2, 'upperRiver'],
        [-2.0, -124.5, 9.6, 5.4, 'upperRiver'],
        [-7.5, -134.5, 9.6, 5.4, 'upperRiver'],
        [-4.0, -143.5, 13.8, 3.2, 'rocky'], // Exits upper river onto Broken Hillside Boardwalk!
        [4.5, -148.0, 15.6, 3.0, 'rocky'],
        [13.5, -151.0, 17.2, 3.0, 'dirt'],
        [22.0, -152.0, 18.2, 3.1, 'dirt'],
        // Stage 8 (4:30-5:00): Trail emerging from enclosed woodland (Mountain reveal)
        [30.0, -152.0, 18.75, 3.4, 'dirt'],
        [37.5, -152.0, 19.0, 4.5, 'dirt'],
        [46.0, -152.0, 19.0, 8.0, 'dirt'],
        [54.5, -152.0, 19.0, 5.5, 'dirt'],
      ];

      // Optional Discovery side spur tucked behind Rock Formation 3 (-10.5, -86.5) -> (-24.5, -84.5)
      this._discoverySpur = [
        [-10.5, -86.5, 8.0, 2.4],
        [-18.5, -85.5, 8.3, 2.4],
        [-24.5, -84.5, 8.5, 4.0],
      ];

      // Only natural wetland/boardwalk dips (removed awkward muddy depressions!)
      this._trailCuts = [
        // Stage 3: Low mossy wetland dip under the Wooden Walkway (~1.2m shallow dip)
        { x: 5.0, z: 21.5, rx: 4.0, rz: 5.2, depth: 1.25 },
        // Stage 7: Shallow rocky gully under the Broken Hillside Boardwalk gap
        { x: 0.2, z: -145.8, rx: 2.6, rz: 2.6, depth: 1.8 },
      ];

      this._initSharedMaterials();
      this._buildSkyAndLighting();
      this._buildFoothillTerrainAndCreek();
      this._buildEnclosingWoodedRidges();
      this._buildWoodlandFoliage();
      this._buildWoodlandSunbeams();
      this._buildFloatingMotes();

      // The Mountain Reveal Vista (hidden behind the extended East Screening Ridge until Beat 6!)
      this._vistaBounds = new THREE.Box3(new THREE.Vector3(60, -45, -390), new THREE.Vector3(430, 270, 40));
      this._viewProjection = new THREE.Matrix4();
      this._viewFrustum = new THREE.Frustum();
      this.revealVistaGroup = new THREE.Group();
      this.revealVistaGroup.visible = false;
      this.scene.add(this.revealVistaGroup);

      this._buildAlpineClouds();
      this._buildRevealMountain();
      this._buildDistantRanges();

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
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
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
      skyMesh.matrixAutoUpdate = false;
      skyMesh.updateMatrix();
      this.scene.add(skyMesh);

      const sunMesh = new THREE.Mesh(
        new THREE.SphereGeometry(16, 20, 20),
        new THREE.MeshBasicMaterial({ color: 0xfff4cc, fog: false })
      );
      sunMesh.position.set(270, 200, -170);
      sunMesh.matrixAutoUpdate = false;
      sunMesh.updateMatrix();
      this.scene.add(sunMesh);
      this.sunDisc = sunMesh;
      this.skyUniforms = skyMat.uniforms;

      const hemi = new THREE.HemisphereLight(0xb2deff, 0x3a6b48, 0.94);
      this.scene.add(hemi);
      this.skyLight = hemi;

      this.sunLight = new THREE.DirectionalLight(0xfff1cc, 1.38);
      this.sunLight.target.position.set(10, 12, -32);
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

    // Smoothly-blended closest-point & elevation sampler along the winding trail spine (zero bend seams!)
    _sampleTrailSpine(x, z) {
      let bestDist = Infinity;
      let bestY = 0;
      let bestW = 3.0;
      let bestKind = 'dirt';

      let wSum = 0;
      let ySum = 0;
      let widthSum = 0;

      const consider = (ax, az, ay, aw, bx, bz, by, bw, kindA, kindB) => {
        const vx = bx - ax;
        const vz = bz - az;
        const lenSq = vx * vx + vz * vz;
        const t = THREE.MathUtils.clamp(((x - ax) * vx + (z - az) * vz) / lenSq, 0, 1);
        const px = ax + vx * t;
        const pz = az + vz * t;
        const d = Math.hypot(x - px, z - pz);
        const sy = ay + (by - ay) * t;
        const sw = aw + (bw - aw) * t;
        if (d < bestDist) {
          bestDist = d;
          bestY = sy;
          bestW = sw;
          bestKind = t < 0.5 ? kindA : kindB;
        }
        // Smooth inverse-power weight blends elevation cleanly across inside bends!
        const w = 1 / Math.pow(d + 1.2, 6);
        wSum += w;
        ySum += sy * w;
        widthSum += sw * w;
      };

      const spine = this._trailSpine;
      for (let i = 0; i < spine.length - 1; i++) {
        const a = spine[i];
        const b = spine[i + 1];
        consider(a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3], a[4], b[4]);
      }

      const spur = this._discoverySpur;
      for (let i = 0; i < spur.length - 1; i++) {
        const a = spur[i];
        const b = spur[i + 1];
        consider(a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3], 'dirt', 'dirt');
      }

      return {
        dist: bestDist,
        y: wSum > 0 ? ySum / wSum : bestY,
        width: wSum > 0 ? widthSum / wSum : bestW,
        kind: bestKind,
      };
    }

    distanceToTrail(x, z) {
      return this._sampleTrailSpine(x, z).dist;
    }

    // Distance to the Stage 5 perpendicular lower creek (flows East-West across z ≈ -18.5!)
    _distanceToCreek(x, z) {
      const pts = [
        [-26, -21],
        [-10, -19.5],
        [0, -18.5],
        [10, -17.5],
        [24, -16],
      ];
      let minD = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i];
        const [bx, bz] = pts[i + 1];
        const vx = bx - ax;
        const vz = bz - az;
        const lenSq = vx * vx + vz * vz;
        const t = THREE.MathUtils.clamp(((x - ax) * vx + (z - az) * vz) / lenSq, 0, 1);
        const d = Math.hypot(x - (ax + vx * t), z - (az + vz * t));
        if (d < minD) minD = d;
      }
      return minD;
    }

    // Distance to the Stage 7 Upper Mountain River (trail travels LENGTHWISE along it, z in [-140, -108])
    _distanceToUpperRiver(x, z) {
      const pts = [
        [14, -109],
        [4, -114],
        [-2, -124.5],
        [-7.5, -134.5],
        [-18, -142],
      ];
      let minD = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i];
        const [bx, bz] = pts[i + 1];
        const vx = bx - ax;
        const vz = bz - az;
        const lenSq = vx * vx + vz * vz;
        const t = THREE.MathUtils.clamp(((x - ax) * vx + (z - az) * vz) / lenSq, 0, 1);
        const d = Math.hypot(x - (ax + vx * t), z - (az + vz * t));
        if (d < minD) minD = d;
      }
      return minD;
    }

    // Continuous walkable foothill terrain: x in [-42, 58.2], z in [-176, 116]
    // Past x > 58.2 (east of Woodland Camp overlook rail) is a true sheer cliff drop-off (returns null -> abyss)!
    getGrottoGroundHeight(x, z) {
      if (x < -42 || x > 58.2 || z < -176 || z > 116) return null;

      // 1. Base Camp flat meadow clearing around (-8, 88)
      const baseDist = Math.hypot((x + 8) * 0.9, (z - 88) * 0.9);
      if (baseDist < 12.8) return 0.0;

      // 2. Woodland Camp ridge clearing around (46, -152) at y = 19.0
      const camp2Dx = (x - 46) / 12.6;
      const camp2Dz = (z + 152) / 10.2;
      const camp2Dist = Math.hypot(camp2Dx, camp2Dz);
      if (camp2Dist < 0.88) return 19.0;

      // 3. Sample the continuous winding trail spine!
      const s = this._sampleTrailSpine(x, z);
      let y = s.y;

      // Natural wooded embankments rise smoothly on BOTH sides of the trail to create organic enclosed corridors!
      if (s.dist > s.width) {
        const off = s.dist - s.width;
        const bankRise = Math.pow(Math.min(off, 16), 1.28) * 0.55;
        const hillNoise = (Math.sin(x * 0.14 + 0.5) * Math.cos(z * 0.13 - 0.3) + 0.4) * 1.4 * THREE.MathUtils.smoothstep(off, 0, 6);
        y += bankRise + hillNoise;
      }

      // 4a. Carve the Stage 5 perpendicular lower creek (flows E-W across z ≈ -18.5)
      if (z > -28 && z < -10 && x > -26 && x < 24) {
        const creekD = this._distanceToCreek(x, z);
        if (creekD < 8.0) {
          const creekBlend = 1 - THREE.MathUtils.smoothstep(creekD, 3.4, 7.8);
          const bedY = -1.2 + Math.sin(x * 0.35 + z * 0.3) * 0.12;
          y = THREE.MathUtils.lerp(y, bedY, creekBlend);
        }
      }

      // 4b. Carve the Stage 7 Upper Mountain River gorge (lengthwise along z in [-142, -106], water at y = 10.6!)
      if (z > -143 && z < -106 && x > -22 && x < 18) {
        const upD = this._distanceToUpperRiver(x, z);
        if (upD < 9.5) {
          const upBlend = 1 - THREE.MathUtils.smoothstep(upD, 4.2, 9.2);
          const bedY = 9.45 + Math.sin(x * 0.32 + z * 0.28) * 0.14;
          y = THREE.MathUtils.lerp(y, bedY, upBlend);
        }
      }

      // 5. Carve natural trail dips & rocky detour cuts
      for (let i = 0; i < this._trailCuts.length; i++) {
        const cut = this._trailCuts[i];
        const cd = Math.hypot((x - cut.x) / cut.rx, (z - cut.z) / cut.rz);
        if (cd < 1.8) {
          const cutT = 1 - THREE.MathUtils.smoothstep(cd, 0.55, 1.75);
          y -= cutT * cut.depth;
        }
      }

      // 6. Blend smoothly into Base Camp & Woodland Camp plateaus
      const baseFade = THREE.MathUtils.smoothstep(baseDist, 12.8, 20.0);
      y = THREE.MathUtils.lerp(0.0, y, baseFade);

      if (camp2Dist < 1.32) {
        const camp2Fade = THREE.MathUtils.smoothstep(camp2Dist, 0.88, 1.32);
        y = THREE.MathUtils.lerp(19.0, y, camp2Fade);
      }

      // 7. Steep natural valley walls rising around the outer perimeter (pure geography — no invisible walls!)
      const westLimit = z > -92 && z < -76 ? 29.0 : 24.5;
      const westWall = Math.max(0, -x - westLimit) * 1.45;
      const southWall = z > 100 ? (z - 100) * 1.4 : 0;
      const northWall = z < -162 ? (-162 - z) * 1.45 : 0;
      const eastWall =
        z > -138 && x > 14.5
          ? THREE.MathUtils.smoothstep(x, 14.5, 28.0) * THREE.MathUtils.smoothstep(z, -138, -124) * 18.0
          : 0;

      return y + westWall + southWall + northWall + eastWall;
    }

    getWaterLevel(x, z) {
      // Lower perpendicular creek (Stage 5)
      if (x >= -26 && x <= 24 && z >= -28 && z <= -10) {
        const groundY = this.getGrottoGroundHeight(x, z);
        if (groundY !== null && groundY < this.waterLevel - 0.06) return this.waterLevel;
      }
      // Upper lengthwise mountain river (Stage 7)
      if (x >= -22 && x <= 18 && z >= -143 && z <= -106) {
        const groundY = this.getGrottoGroundHeight(x, z);
        if (groundY !== null && groundY < this.upperWaterLevel - 0.06) return this.upperWaterLevel;
      }
      return null;
    }

    _buildFoothillTerrainAndCreek() {
      // High-resolution sculpted foothill terrain: x in [-42, 58.2] (w=100.2), z in [-176, 116] (d=292)
      const w = 100.2;
      const d = 292;
      const geo = new THREE.PlaneGeometry(w, d, 112, 260);
      geo.rotateX(-Math.PI / 2);
      geo.translate(8.1, 0, -30);

      const pos = geo.attributes.position;
      const colors = [];

      const cLushGrass = new THREE.Color(0x3a9e30);
      const cSunMeadow = new THREE.Color(0x52b83e);
      const cShadeMoss = new THREE.Color(0x2a7a32);
      const cWarmPath = new THREE.Color(0xb88b54);
      const cRockyPath = new THREE.Color(0x8c7d6b);
      const cCreekSand = new THREE.Color(0x736953);
      const cCragRock = new THREE.Color(0x566575);

      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const y = this.getGrottoGroundHeight(x, z);
        const safeY = y === null ? -2.0 : y;
        pos.setY(i, safeY);

        const col = new THREE.Color();
        const patch = 0.5 + 0.5 * Math.sin(x * 0.13 + 0.6) * Math.cos(z * 0.11 - 0.3);
        const s = this._sampleTrailSpine(x, z);
        const inLowerCreek = z > -28 && z < -10 && this._distanceToCreek(x, z) < 6.4 && safeY < 0.25;
        const inUpperRiver = z > -143 && z < -106 && this._distanceToUpperRiver(x, z) < 7.2 && safeY < 11.2;
        if (inLowerCreek || inUpperRiver) {
          col.lerpColors(cCreekSand, cCragRock, 0.45);
        } else if (s.dist < s.width * 0.85 && s.kind !== 'creek' && s.kind !== 'upperRiver') {
          const pathCol = s.kind === 'rocky' ? cRockyPath : cWarmPath;
          const edgeBlend = THREE.MathUtils.smoothstep(s.dist, s.width * 0.42, s.width * 0.85);
          col.lerpColors(pathCol, s.kind === 'rocky' ? cCragRock : cSunMeadow, edgeBlend);
        } else if (z < -100 && z > -152 && x < 24) {
          col.lerpColors(cShadeMoss, cCragRock, 0.48 + patch * 0.35);
        } else if (z > 42 || safeY > 17.5) {
          col.lerpColors(cLushGrass, cSunMeadow, patch);
        } else {
          col.lerpColors(cShadeMoss, cLushGrass, patch);
        }

        colors.push(col.r, col.g, col.b);
      }

      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const floorMat = new THREE.MeshToonMaterial({
        vertexColors: true,
        gradientMap: this.textures ? this.textures.toonRampSoft : null,
      });
      const floor = new THREE.Mesh(geo, floorMat);
      floor.receiveShadow = true;
      floor.matrixAutoUpdate = false;
      floor.updateMatrix();
      this.scene.add(floor);
      this.meadow = floor;

      // Sheer cliff support skirt beneath Woodland Camp's Eastern overlook edge (x = 58.2, z = -152)
      // Seals the eastern rim cleanly down into the valley so there is zero floating edge or geometry gap!
      const overlookCliff = new THREE.Mesh(
        new THREE.CylinderGeometry(13.5, 16.5, 58, 12),
        this.matCliffSolid
      );
      overlookCliff.scale.set(1.0, 1, 0.88);
      overlookCliff.position.set(47.2, -10.2, -152.0);
      overlookCliff.receiveShadow = true;
      overlookCliff.matrixAutoUpdate = false;
      overlookCliff.updateMatrix();
      this.scene.add(overlookCliff);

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
          void main() {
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

          void main() {
            vec2 p = vWorldPos.xz * 0.5;
            float t = uTime * 0.92;

            float w1 = sin(p.x * 2.0 - t * 1.3 + sin(p.y * 1.5 - t * 0.8) * 1.1);
            float w2 = sin(p.y * 2.2 - cos(p.x * 1.6 - t * 0.9) * 1.15 + t * 0.85);
            float w3 = cos((p.x + p.y) * 1.7 - t * 0.8);

            float band = smoothstep(-0.35, 0.45, w1 * 0.5 + w3 * 0.5);
            vec3 col = mix(uDeepColor, uShallowColor, band);

            float ridge = abs(w1 + w2);
            float foamLine = smoothstep(0.2, 0.09, ridge) * smoothstep(0.15, 0.65, w3 + 0.35);
            float glint = smoothstep(0.92, 0.985, sin(p.x * 3.8 - t * 1.6) * cos(p.y * 4.1 + t * 1.2));

            col = mix(col, uFoamColor, foamLine * 0.52 + glint * 0.42);
            float alpha = clamp(0.76 + foamLine * 0.18 + glint * 0.12, 0.0, 0.92);

            float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
            col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

            gl_FragColor = vec4(col, alpha);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
          }
        `,
      });

      // Stage 5 lower perpendicular creek water plane
      const creekWater = new THREE.Mesh(new THREE.PlaneGeometry(50, 18), this.waterShaderMat);
      creekWater.rotation.x = -Math.PI / 2;
      creekWater.position.set(-1, this.waterLevel, -18.5);
      creekWater.matrixAutoUpdate = false;
      creekWater.updateMatrix();
      this.scene.add(creekWater);

      // Stage 7 Upper Mountain River water plane (lengthwise river gorge at y = 10.6!)
      const upperWater = new THREE.Mesh(new THREE.PlaneGeometry(38, 38), this.waterShaderMat);
      upperWater.rotation.x = -Math.PI / 2;
      upperWater.position.set(-2, this.upperWaterLevel, -124.5);
      upperWater.matrixAutoUpdate = false;
      upperWater.updateMatrix();
      this.scene.add(upperWater);

      // Smooth river pebbles on both creek beds
      const ramp = this.textures ? this.textures.toonRamp : null;
      const pebbleMat = new THREE.MeshToonMaterial({ color: 0x5c7480, gradientMap: ramp });
      for (let i = 0; i < 24; i++) {
        const px = -22 + this.rand() * 42;
        const pz = -25 + this.rand() * 13;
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
      for (let i = 0; i < 28; i++) {
        const px = -16 + this.rand() * 28;
        const pz = -139 + this.rand() * 30;
        const py = this.getGrottoGroundHeight(px, pz);
        if (py === null || py > this.upperWaterLevel - 0.1) continue;
        const r = 0.28 + this.rand() * 0.4;
        const rock = new THREE.Mesh(this.unitDodecaLow, pebbleMat);
        rock.scale.set(r * 1.35, r * 0.45, r * 1.1);
        rock.position.set(px, py + 0.08, pz);
        rock.rotation.y = this.rand() * Math.PI;
        rock.matrixAutoUpdate = false;
        rock.updateMatrix();
        this.scene.add(rock);
      }
    }

    _addWoodedRidge(x, baseY, z, topY, radiusX, radiusZ, rotY = 0, addCollider = true) {
      const h = topY - baseY;
      const group = new THREE.Group();
      group.position.set(x, baseY, z);
      group.rotation.y = rotY;

      const mat = this.rand() > 0.45 ? this.matCliffRock : this.matCliffDark;
      const rockGeo = new THREE.CylinderGeometry(0.9, 1.18, h, 10, 6);
      const rPos = rockGeo.attributes.position;
      const rCols = [];
      const seedOff = x * 0.17 + z * 0.23;

      const cBase = new THREE.Color(0x45586e);
      const cMid = new THREE.Color(0x63768a);
      const cCrown = new THREE.Color(0x7d8f9e);
      const tmpCol = new THREE.Color();

      for (let i = 0; i < rPos.count; i++) {
        const vx = rPos.getX(i);
        const vy = rPos.getY(i);
        const vz = rPos.getZ(i);
        const hFrac = THREE.MathUtils.clamp((vy + h / 2) / h, 0, 1);
        const ang = Math.atan2(vz, vx);
        const crag = Math.sin(ang * 5 + vy * 0.08 + seedOff) * 0.06 + Math.cos(ang * 3 - vy * 0.06) * 0.04;
        const disp = 1 + crag;
        rPos.setXYZ(i, vx * disp, vy, vz * disp);

        if (hFrac < 0.55) tmpCol.lerpColors(cBase, cMid, hFrac / 0.55);
        else tmpCol.lerpColors(cMid, cCrown, (hFrac - 0.55) / 0.45);
        rCols.push(tmpCol.r, tmpCol.g, tmpCol.b);
      }
      rockGeo.setAttribute('color', new THREE.Float32BufferAttribute(rCols, 3));
      rockGeo.computeVertexNormals();
      const rock = new THREE.Mesh(rockGeo, mat);
      rock.scale.set(radiusX, 1, radiusZ);
      rock.position.y = h / 2;
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
      this.cameraOccluders.push(rock);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.94, 1.5, 10), this.matGrassCap);
      cap.scale.set(radiusX * 1.05, 1, radiusZ * 1.05);
      cap.position.y = h + 0.35;
      cap.receiveShadow = true;
      group.add(cap);

      const treeCount = topY > 40 ? 4 : 2;
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      for (let t = 0; t < treeCount; t++) {
        const lx = (this.rand() - 0.5) * radiusX * 0.68;
        const lz = (this.rand() - 0.5) * radiusZ * 0.68;
        const wx = x + lx * cosR + lz * sinR;
        const wz = z - lx * sinR + lz * cosR;
        const wy = baseY + h + 0.55;
        this._queuePineInstance(wx, wy, wz, 1.5 + this.rand() * 1.0, this.rand() * Math.PI * 2);
      }

      group.updateMatrixWorld(true);
      group.traverse((obj) => {
        obj.matrixAutoUpdate = false;
      });
      this.scene.add(group);

      if (addCollider) {
        this.wallColliders.push({
          type: 'box',
          cx: x,
          cz: z,
          halfW: radiusX * 0.96,
          halfD: radiusZ * 0.96,
          rotY: rotY,
          minY: baseY,
          maxY: topY + 2.0,
        });
      }
      return group;
    }

    _buildEnclosingWoodedRidges() {
      // Continuous, overlapping sculpted rocky hillsides sealing ALL edges of the playable valley!
      // 1. EAST SCREENING RIDGE (x = 28..40, z = 104 .. -134) — hides the mountain until Woodland Camp!
      const eastRidgeSpecs = [
        [28, -6, 104, 54, 11.5, 14, 0],
        [28, -6, 86, 58, 11.5, 14, 0],
        [28, -6, 68, 60, 11.5, 14, 0],
        [28, -6, 50, 62, 11.5, 14, 0],
        [28, -6, 32, 64, 11.5, 14, 0],
        [28, -6, 14, 66, 11.5, 14, 0],
        [28, -6, -4, 68, 11.5, 14, 0],
        [28, -6, -22, 68, 11.5, 14, 0],
        [28, -6, -40, 70, 11.5, 14, 0],
        [28, -6, -58, 70, 11.5, 14, 0],
        [28, -6, -76, 72, 11.5, 14, 0],
        [28, -6, -94, 72, 11.5, 14, 0],
        [28, -6, -112, 74, 11.5, 14, 0],
        [29, -6, -132, 70, 12.0, 11, 0],
        // South flank of Woodland Camp (seals the right/south rim of camp so you can't wander off!)
        [45, -6, -134, 34, 12.0, 8.5, 0],
        [56, -6, -136, 30, 7.5, 7.5, 0],
        // Outer East shoulder backing
        [40, -8, 62, 58, 12.0, 22, 0],
        [40, -8, 16, 62, 12.0, 22, 0],
        [40, -8, -32, 64, 12.0, 22, 0],
        [40, -8, -80, 68, 12.0, 22, 0],
        [40, -8, -118, 66, 11.0, 16, 0],
      ];
      for (const [x, by, z, ty, rx, rz, rot] of eastRidgeSpecs) {
        this._addWoodedRidge(x, by, z, ty, rx, rz, rot, true);
      }

      // 2. WEST FOOTHILL RIDGE (continuous overlapping cliffs along x = -35..-38)
      const westRidgeSpecs = [
        [-35, -6, 102, 32, 11.0, 14, 0],
        [-35, -6, 84, 34, 11.0, 14, 0],
        [-35, -6, 66, 36, 11.0, 14, 0],
        [-35, -6, 48, 36, 11.0, 14, 0],
        [-35, -6, 30, 38, 11.0, 14, 0],
        [-35, -6, 12, 40, 11.0, 14, 0],
        [-35, -6, -6, 42, 11.0, 14, 0],
        [-35, -6, -24, 44, 11.0, 14, 0],
        [-35, -6, -42, 46, 11.0, 14, 0],
        [-37, -6, -64, 48, 10.0, 14, 0],
        [-38, -6, -82, 50, 10.0, 14, 0],
        [-35, -6, -100, 52, 11.0, 14, 0],
        [-35, -6, -118, 54, 11.0, 14, 0],
        [-34, -6, -136, 56, 11.0, 14, 0],
        [-30, -6, -154, 58, 12.0, 14, 0],
      ];
      for (const [x, by, z, ty, rx, rz, rot] of westRidgeSpecs) {
        this._addWoodedRidge(x, by, z, ty, rx, rz, rot, true);
      }

      // 3. NORTH FOOTHILL RIM sealing the north side of Rocky Ascent & Woodland Camp (z = -170..-174)
      const northSpecs = [
        [-18, -6, -170, 56, 14, 10, 0],
        [0, -6, -172, 58, 14, 10, 0],
        [18, -6, -172, 54, 14, 10, 0],
        [36, -6, -170, 44, 13, 9, 0],
        [52, -6, -168, 34, 10, 8, 0], // Seals north-east corner of Woodland Camp!
      ];
      for (const [x, by, z, ty, rx, rz, rot] of northSpecs) {
        this._addWoodedRidge(x, by, z, ty, rx, rz, rot, true);
      }

      // 4. SOUTH HOLLOW RIM sealing behind Base Camp (z = 110..114)
      const southSpecs = [
        [-24, -6, 110, 28, 13, 10, 0],
        [-8, -6, 113, 26, 15, 10, 0],
        [8, -6, 110, 32, 13, 10, 0],
      ];
      for (const [x, by, z, ty, rx, rz, rot] of southSpecs) {
        this._addWoodedRidge(x, by, z, ty, rx, rz, rot, true);
      }
    }

    _queuePineInstance(x, y, z, scale = 1, rotY = 0) {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
      const pos = new THREE.Vector3();
      const scl = new THREE.Vector3();

      pos.set(x, y + 0.9 * scale, z);
      scl.set(0.2 * scale, 1.8 * scale, 0.2 * scale);
      m.compose(pos, q, scl);
      this._pineTrunkMatrices.push(m.clone());

      const targetArr = this.rand() > 0.5 ? this._pineFoliageMatricesA : this._pineFoliageMatricesB;
      const tiers = [
        { y: 2.2, r: 1.38, h: 2.0 },
        { y: 3.45, r: 1.06, h: 1.8 },
        { y: 4.55, r: 0.72, h: 1.5 },
        { y: 5.45, r: 0.4, h: 1.15 },
      ];
      for (const t of tiers) {
        pos.set(x, y + t.y * scale, z);
        scl.set(t.r * scale, t.h * scale, t.r * scale);
        m.compose(pos, q, scl);
        targetArr.push(m.clone());
      }
    }

    _queueBroadleafInstance(x, y, z, scale = 1, rotY = 0) {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      const pos = new THREE.Vector3();
      const scl = new THREE.Vector3();

      pos.set(x, y + 1.4 * scale, z);
      scl.set(0.3 * scale, 2.8 * scale, 0.3 * scale);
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
        pos.set(wx, y + py * scale, wz);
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

      makeInst(this.unitCyl6, this.matBark, this._pineTrunkMatrices, false);
      makeInst(this.unitCone7, this.matPineA, this._pineFoliageMatricesA, false);
      makeInst(this.unitCone7, this.matPineB, this._pineFoliageMatricesB, false);
      makeInst(this.unitCyl6, this.matBark, this._broadleafTrunkMatrices, true);
      makeInst(this.unitDodeca, this.matFoliageA, this._broadleafCanopyCastA, true);
      makeInst(this.unitDodeca, this.matFoliageA, this._broadleafCanopyA, false);
      makeInst(this.unitDodeca, this.matFoliageB, this._broadleafCanopyB, false);
      makeInst(this.unitDodeca, this.matFoliageC, this._broadleafCanopyC, false);
      const ramp = this.textures ? this.textures.toonRamp : null;
      const rampSoft = this.textures ? this.textures.toonRampSoft : null;
      makeInst(
        this.unitDodecaLow,
        new THREE.MeshToonMaterial({ color: 0x627080, gradientMap: ramp }),
        this._boulderMatrices,
        true
      );
      makeInst(
        this.unitDodecaLow,
        new THREE.MeshToonMaterial({ color: 0x2e8c38, gradientMap: rampSoft }),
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
      const P = window.QuietAscent.Placement;

      // Grounded habitat-checked broadleaf trees flanking Base Camp and every trail bend!
      const sampleTrees = (rand) => {
        const x = -28 + rand() * 82;
        const z = -162 + rand() * 266;
        return [x, z];
      };
      const excludeTrailAndClearings = (x, z) => {
        if (Math.hypot(x + 8, z - 88) < 13.5) return true; // Base Camp
        if (Math.hypot((x - 46) / 13.5, (z + 152) / 10.5) < 1.02) return true; // Woodland Camp
        if (Math.hypot(x + 25.5, z + 77.5) < 5.0) return true; // Optional Discovery
        if (this.distanceToTrail(x, z) < 4.5) return true; // Keep main trail & bends clear
        return false;
      };

      // Helper: lowest terrain height within footprint radius so nothing ever floats on triangle creases!
      const minFootprintY = (cx, cz, rad, fallback) => {
        let m = fallback;
        const pts = [[rad, 0], [-rad, 0], [0, rad], [0, -rad]];
        for (let i = 0; i < pts.length; i++) {
          const hy = this.getGrottoGroundHeight(cx + pts[i][0], cz + pts[i][1]);
          if (hy !== null && hy < m) m = hy;
        }
        return m;
      };

      const treeSpots = P.scatterInHabitat(this, 'broadleafTree', sampleTrees, 46, this.rand, {
        exclude: excludeTrailAndClearings,
        minSpacing: 6.2,
      });
      for (const spot of treeSpots) {
        const sc = 1.15 + this.rand() * 0.3;
        const baseY = minFootprintY(spot.x, spot.z, 0.7 * sc, spot.y);
        this.placedFoliage.push({ type: 'broadleafTree', x: spot.x, y: spot.y, z: spot.z, scale: sc });
        this._queueBroadleafInstance(spot.x, baseY - 0.45, spot.z, sc, this.rand() * Math.PI * 2);
        this.wallColliders.push({
          type: 'cylinder',
          cx: spot.x,
          cz: spot.z,
          radius: 0.42 * sc,
          minY: baseY - 1.0,
          maxY: baseY + 4.5 * sc,
        });
      }

      // Framing pines along the upper slopes & Woodland Camp entry portal
      const pineSpots = [
        [-24, 64, 1.6], [4, 62, 1.7], [-5, 52, 1.65], [14, 34, 1.75],
        [15, 16, 1.8], [-20, 8, 1.7], [14, -18, 1.8], [-24, -40, 1.75],
        [16, -66, 1.75], [-24, -92, 1.75], [15, -96, 1.8], [-23, -120, 1.8],
        [17, -126, 1.8], [32, -144, 1.65], [32, -160, 1.65],
      ];
      for (const [px, pz, sc] of pineSpots) {
        const py = this.getGrottoGroundHeight(px, pz);
        if (py === null || py < this.waterLevel + 0.2) continue;
        if (P.estimateTerrainSlope(this, px, pz) > 0.45) continue;
        const baseY = minFootprintY(px, pz, 0.8 * sc, py);
        this._queuePineInstance(px, baseY - 0.55, pz, sc, this.rand() * Math.PI * 2);
        this.wallColliders.push({
          type: 'cylinder',
          cx: px,
          cz: pz,
          radius: 0.36 * sc,
          minY: baseY - 1.0,
          maxY: baseY + 5.0 * sc,
        });
      }

      // Bushes & mossy boulders tucked right along the flatter trail edges & clearings (never on steep hills!)
      const mInst = new THREE.Matrix4();
      const qInst = new THREE.Quaternion();
      const eInst = new THREE.Euler();
      const pInst = new THREE.Vector3();
      const sInst = new THREE.Vector3();

      const bushSpots = P.scatterInHabitat(this, 'bush', sampleTrees, 48, this.rand, {
        exclude: (x, z) => excludeTrailAndClearings(x, z) || this.distanceToTrail(x, z) < 3.6 || this.distanceToTrail(x, z) > 12.0,
      });
      for (const spot of bushSpots) {
        const r = 0.65 + this.rand() * 0.9;
        const baseY = minFootprintY(spot.x, spot.z, r * 0.85, spot.y);
        pInst.set(spot.x, baseY + r * 0.12, spot.z);
        eInst.set(this.rand(), this.rand() * 3, this.rand());
        qInst.setFromEuler(eInst);
        sInst.set(r * 1.2, r * 0.72, r * 1.05);
        mInst.compose(pInst, qInst, sInst);
        this._bushMatrices.push(mInst.clone());
        this.placedFoliage.push({ type: 'bush', x: spot.x, y: spot.y, z: spot.z, scale: r });
      }

      const boulderSpots = P.scatterInHabitat(this, 'boulder', sampleTrees, 44, this.rand, {
        exclude: (x, z) => {
          if (Math.hypot(x + 8, z - 88) < 13.0) return true;
          if (Math.hypot((x - 46) / 13.5, (z + 152) / 10.5) < 1.02) return true;
          if (Math.hypot(x + 25.5, z + 77.5) < 4.5) return true;
          const d = this.distanceToTrail(x, z);
          if (d < 3.4 || d > 11.5) return true;
          return false;
        },
      });
      for (const spot of boulderSpots) {
        const r = 0.7 + this.rand() * 1.0;
        const baseY = minFootprintY(spot.x, spot.z, r * 0.95, spot.y);
        // Seat boulders firmly into the lowest footprint point so they NEVER hover on hills or creases!
        pInst.set(spot.x, baseY + r * 0.04, spot.z);
        eInst.set(this.rand(), this.rand() * 3, this.rand());
        qInst.setFromEuler(eInst);
        sInst.set(r * 1.25, r * 0.78, r * 1.1);
        mInst.compose(pInst, qInst, sInst);
        this._boulderMatrices.push(mInst.clone());
        this.placedFoliage.push({ type: 'boulder', x: spot.x, y: spot.y, z: spot.z, scale: r });
        this.wallColliders.push({
          type: 'cylinder',
          cx: spot.x,
          cz: spot.z,
          radius: r * 1.0,
          minY: baseY - 0.6,
          maxY: baseY + r * 1.0,
        });
      }

      // Cattails / reeds along the Stage 5 perpendicular creek edges
      const reedMat = new THREE.MeshToonMaterial({ color: 0x489440, gradientMap: this.textures ? this.textures.toonRampSoft : null });
      const tipMat = new THREE.MeshToonMaterial({ color: 0x704128, gradientMap: this.textures ? this.textures.toonRamp : null });
      const stemGeo = new THREE.CylinderGeometry(0.03, 0.04, 1.35, 5);
      const tipGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.32, 6);
      const reedCoords = [
        [6.5, -15.5], [-6.5, -16.5], [4.5, -21.5], [-8.5, -22.0],
      ];
      for (const [rx, rz] of reedCoords) {
        const res = P.checkHabitat(this, 'reed', rx, rz);
        if (!res.ok) continue;
        this.placedFoliage.push({ type: 'reed', x: rx, y: res.y, z: rz, scale: 1 });
        for (let k = 0; k < 4; k++) {
          const stem = new THREE.Mesh(stemGeo, reedMat);
          stem.position.set(rx + (this.rand() - 0.5) * 0.85, res.y + 0.52, rz + (this.rand() - 0.5) * 0.85);
          stem.rotation.z = (this.rand() - 0.5) * 0.24;
          const tip = new THREE.Mesh(tipGeo, tipMat);
          tip.position.y = 0.5;
          tip.matrixAutoUpdate = false;
          tip.updateMatrix();
          stem.add(tip);
          stem.matrixAutoUpdate = false;
          stem.updateMatrix();
          this.scene.add(stem);
        }
      }
    }

    _buildWoodlandSunbeams() {
      if (!this.textures || !this.textures.sunbeamTex) return;
      const beamSpecs = [
        { x: -8.5, y: 14, z: 78, w: 9.0, h: 32, rotZ: -0.4, rotY: 0.25, op: 0.12 },
        { x: -18.0, y: 16, z: 54, w: 10.0, h: 34, rotZ: -0.42, rotY: 0.18, op: 0.13 },
        { x: -7.5, y: 14, z: -3, w: 11.0, h: 34, rotZ: -0.38, rotY: 0.3, op: 0.14 },
        { x: 5.0, y: 18, z: -64, w: 10.0, h: 32, rotZ: -0.4, rotY: 0.22, op: 0.12 },
        { x: -25.0, y: 19, z: -77, w: 9.0, h: 30, rotZ: -0.36, rotY: 0.15, op: 0.15 },
        { x: -14.0, y: 27, z: -127, w: 10.5, h: 32, rotZ: -0.4, rotY: 0.2, op: 0.13 },
        { x: 38.0, y: 34, z: -152, w: 11.0, h: 28, rotZ: -0.35, rotY: 0.1, op: 0.15 },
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
          -22 + this.rand() * 74,
          2.0 + this.rand() * 24,
          -158 + this.rand() * 252
        );
        this._tmpMat4.makeTranslation(origin.x, origin.y, origin.z);
        this.moteInst.setMatrixAt(i, this._tmpMat4);
        this.motes.push({ origin, phase: this.rand() * Math.PI * 2, speed: 0.4 + this.rand() * 0.6 });
      }
      this.moteInst.instanceMatrix.needsUpdate = true;
    }

    // =========================================================================
    // BEAT 6: THE MOUNTAIN REVEAL VISTA (East-Northeast of Woodland Camp at z = -152!)
    // =========================================================================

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

    _buildRevealMountain() {
      const mx = 248;
      const mz = -200;
      const mGroup = new THREE.Group();
      mGroup.position.set(mx, -16, mz);

      const height = 228;
      const baseR = 98;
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
        { x: -102, y: -16, z: 18, r: 34, h: 46, snow: false },
      ];
      const cSubRock = new THREE.Color(0x5a6e82);
      const cSubFoothill = new THREE.Color(0x31663c);
      const cSubSnow = new THREE.Color(0xf5faff);
      const subPeakMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: rampSoft });

      for (const sp of subPeaks) {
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
        mesh.rotation.y = this.rand() * Math.PI;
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
      this.mountainGroup = mGroup;
      this.mountainSummitWorldPos = new THREE.Vector3(mx, 206, mz);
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

      for (let j = -48; j <= 39; j++) {
        const z = j * (8 + Math.abs(j) * 0.1);
        const river = 128 + 16 * sin(z / 27) + 7 * sin(z / 12);
        const width = 3 + 1.2 * cos(z / 13) + 22 * bell((z + 65) / 38);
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
          const inPlayable = x > -46 && x < 64 && z > -182 && z < 120;
          const ceiling = inPlayable ? -14 : -6 + 200 * THREE.MathUtils.smoothstep(r, 125, 240);
          const y = Math.min(ceiling, -28 + Math.max(k >= 2 ? 6 : 0, hills) + peaks + foot);
          const tint = meadow
            .clone()
            .lerp(forest, 0.56 + noise * 0.2)
            .lerp(slate, THREE.MathUtils.smoothstep(y, 4, 48))
            .lerp(mist, THREE.MathUtils.smoothstep(r, 205, 475) * 0.72)
            .multiplyScalar(0.84 + random() * 0.28);
          row.push(vertex(x, k <= 1 && Math.abs(z + 65) < 200 ? -28 : y, z, tint));
        }
      }

      for (let j = 1; j < rows.length; j++) {
        for (let i = 1; i < rows[j].length; i++) {
          const a = rows[j - 1][i - 1], b = rows[j - 1][i];
          const c = rows[j][i - 1], d = rows[j][i];
          indices.push(a, c, b, b, c, d);
          const x = positions[a * 3], z = positions[a * 3 + 2];
          if (i >= 32 && i <= 35 && Math.abs(z + 65) < 235) {
            const start = positions.length / 3;
            for (const v of [a, b, c, d]) {
              vertex(positions[v * 3], -26, positions[v * 3 + 2], water);
            }
            indices.push(start, start + 2, start + 1, start + 1, start + 2, start + 3);
          }
          if (positions[a * 3 + 1] > 28 || Math.hypot(x, z + 65) > 265 || random() < 0.46) continue;
          for (let n = 0; n < 4; n++) {
            const u = random(), v = random() * (1 - u);
            const sample = (axis) =>
              positions[a * 3 + axis] * (1 - u - v) + positions[b * 3 + axis] * u + positions[c * 3 + axis] * v;
            const tx = sample(0), ty = sample(1), tz = sample(2);
            if (ty < -25 || (tx < 64 && tx > -48 && tz > -184 && tz < 122)) continue;
            const h = 2.4 + random() * 4.2;
            const p = vertex(tx, ty + h, tz, forest);
            for (let m = 0; m < 3; m++) {
              const angle = (m * Math.PI * 2) / 3;
              vertex(tx + h * 0.32 * cos(angle), ty - 1, tz + h * 0.32 * sin(angle), forest);
            }
            indices.push(p, p + 2, p + 1, p, p + 3, p + 2, p, p + 1, p + 3);
          }
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      const basin = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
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

    update(dt, time, playerPos, sound, cameraUnderwater = false, camera = null) {
      const revealBlend = playerPos ? THREE.MathUtils.smoothstep(playerPos.x, 26, 44) : 0;
      if (cameraUnderwater) {
        this.currentFogColor.lerp(this.underwaterFogColor, Math.min(1, dt * 10));
        this.scene.fog.color.copy(this.currentFogColor);
        this.scene.fog.density += (0.045 - this.scene.fog.density) * Math.min(1, dt * 10);
      } else {
        this._tmpFogTarget.copy(this.grottoFogColor).lerp(this.revealFogColor, revealBlend);
        this.currentFogColor.lerp(this._tmpFogTarget, Math.min(1, dt * 8));
        this.scene.fog.color.copy(this.currentFogColor);
        const targetDensity = THREE.MathUtils.lerp(this.valleyDensity, this.overlookDensity, revealBlend);
        this.scene.fog.density += (targetDensity - this.scene.fog.density) * Math.min(1, dt * 8);
      }

      if (this.waterShaderMat) {
        this.waterShaderMat.uniforms.uTime.value = time;
        this.waterShaderMat.uniforms.uFogColor.value.copy(this.currentFogColor);
        this.waterShaderMat.uniforms.uFogDensity.value = this.scene.fog.density;
      }

      if (camera) {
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

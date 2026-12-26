// World Environment for Quiet Ascent — Section 1: Extended Foothills & Enclosed Woods -> Woodland Camp & Mountain Reveal
// 1. Sheltered foothill hollow (Base Camp) & multi-turn enclosed sunlit woods with a sparkling woodland creek
// 2. Natural forested East Screening Ridge hiding the mountain through all foothill turns until Woodland Camp
// 3. The Mountain Reveal Vista: Rolling wooded valleys & foothills rising to the colossal mountain beyond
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
      this.waterLevel = -0.78;
      this.waterShaderMat = null;
      this.waterfallShaderMat = null;
      this.underwaterPlants = [];

      // Multi-turn foothill footpath centerline (for painted dirt path & off-trail foliage clearance)
      // Segments marked with null break the painted dirt where stepping stones / bridges span gaps
      this._trailSegments = [
        // 1. Base Camp -> Trailhead Woods -> South Creek Bank
        [[-10.0, 92.0], [-10.0, 82.0], [-10.0, 75.5], [-11.5, 65.0], [-11.2, 54.0], [-8.8, 45.5]],
        // 2. North Creek Bank -> Sunlit Mossy Woods -> Stone Steps Approach
        [[-9.2, 24.0], [-11.5, 15.5], [-10.8, 6.5], [-8.0, -2.5]],
        // 3. Whispering Pine Switchback (Eastward turn past Fern Gully -> North-West toward Timber Footbridge)
        [[-1.0, -38.5], [6.5, -42.5], [11.5, -47.0], [7.5, -52.0]],
        // 4. Mossy Dell (West of Timber Footbridge -> West Rim Terraces Approach)
        [[-3.0, -61.0], [-9.5, -66.5], [-13.5, -71.0]],
        // 5. High Pine Glade -> Ridge Shoulder -> Timber Walkways -> Woodland Camp
        [[-10.0, -101.0], [-2.5, -110.0], [5.0, -115.5], [11.5, -118.0]],
        [[35.5, -118.0], [46.0, -118.0], [54.5, -118.0]],
      ];

      this._initSharedMaterials();
      this._buildSkyAndLighting();
      this._buildFoothillTerrainAndCreek();
      this._buildEnclosingWoodedRidges();
      this._buildWoodlandFoliage();
      this._buildWoodlandSunbeams();
      this._buildFloatingMotes();

      // The Mountain Reveal Vista (hidden behind the extended East Screening Ridge until Woodland Camp!)
      this._vistaBounds = new THREE.Box3(new THREE.Vector3(60, -45, -340), new THREE.Vector3(420, 260, 60));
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
      this.valleyDensity = 0.0044;
      this.overlookDensity = 0.0032;
      this.scene.fog = new THREE.FogExp2(this.grottoFogColor.getHex(), this.valleyDensity);

      const skyGeo = new THREE.SphereGeometry(560, 36, 24);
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
      this.sunLight.target.position.set(12, 12, -16);
      this.sunLight.position.set(108, 168, 32);
      this.sunLight.castShadow = true;
      const shadow = this.sunLight.shadow;
      shadow.mapSize.set(2048, 1024);
      Object.assign(shadow.camera, {
        left: -175, right: 175, bottom: -105, top: 105, near: 4, far: 380,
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

    // Distance from (x, z) to the meandering woodland creek centerline (around z ≈ 36)
    _distanceToCreek(x, z) {
      const pts = [
        [-38, 41],
        [-22, 38],
        [-11, 36.5],
        [-4, 34.5],
        [8, 32],
        [24, 30],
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

    // Distance from (x, z) to the painted dirt footpath segments
    distanceToTrail(x, z) {
      let minD = Infinity;
      for (let s = 0; s < this._trailSegments.length; s++) {
        const pts = this._trailSegments[s];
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
      }
      return minD;
    }

    // Continuous walkable foothill terrain height (valid across x in [-42, 66], z in [-142, 118])
    getGrottoGroundHeight(x, z) {
      if (x < -42 || x > 66 || z < -142 || z > 118) return null;

      // 1. Base Camp flat meadow clearing around (-10, 88)
      const baseDist = Math.hypot((x + 10) * 0.9, (z - 88) * 0.9);
      if (baseDist < 13.5) return 0.0;

      // 2. Woodland Camp ridge plateau around (46, -118) -> flat grassy clearing at y = 23.4
      const camp2Dx = (x - 46) / 12.8;
      const camp2Dz = (z + 118) / 10.2;
      const camp2Dist = Math.hypot(camp2Dx, camp2Dz);
      if (camp2Dist < 0.86) return 23.4;

      // 3. Natural foothill slope rising steadily across all 6 turns from Base Camp (y=0) to Woodland Camp (y=23.4)
      let y = 0.0;

      if (z >= 44) {
        const undul = Math.sin(x * 0.1 + 0.4) * Math.cos(z * 0.09) * 0.28;
        const campBlend = THREE.MathUtils.smoothstep(baseDist, 13.5, 22.0);
        y = undul * campBlend;
      } else {
        // Stretch 1-2: North of creek (z = 28 -> -4): gentle walk 0 -> 3.7
        const rise1 = THREE.MathUtils.smoothstep(-z, -28, 4) * 3.7;
        // Stretch 3: Hillside stone steps bank (z = -4 -> -24): 3.7 -> 6.4 (steps sit 0.8-1.7m proud)
        const rise2 = THREE.MathUtils.smoothstep(-z, 4, 24) * 2.7;
        // Stretch 4: Whispering Pine switchback (z = -26 -> -50): 6.4 -> 10.6
        const rise3 = THREE.MathUtils.smoothstep(-z, 26, 50) * 4.2;
        // Stretch 5: Footbridge & Mossy Dell (z = -50 -> -72): 10.6 -> 12.2
        const rise4 = THREE.MathUtils.smoothstep(-z, 50, 72) * 1.6;
        // Stretch 6: West Rim Terraces bank (z = -72 -> -100): 12.2 -> 15.8 (terraces climb 13.1..17.8 proud)
        const rise5 = THREE.MathUtils.smoothstep(-z, 72, 100) * 3.6;
        // Stretch 7: High Pine Glade -> Ridge Shoulder (z = -100 -> -118): 15.8 -> 18.2
        const rise6 = THREE.MathUtils.smoothstep(-z, 100, 118) * 2.4;
        // Final East climb beneath the timber walkways toward Woodland Camp (x = -2 -> 34, z < -104): +3.0
        const eastClimb = THREE.MathUtils.smoothstep(x, -2, 34) * THREE.MathUtils.smoothstep(-z, 104, 116) * 3.0;
        const gentleRoll = Math.sin(x * 0.1 + 0.5) * Math.cos(z * 0.09) * 0.28;

        y = rise1 + rise2 + rise3 + rise4 + rise5 + rise6 + eastClimb + gentleRoll;
      }

      // Shallow fern gully dip around z = -31.5 (spanned by the fallen-log crossing)
      if (z > -37 && z < -26 && x > -16 && x < 8) {
        const gullyT = 1 - THREE.MathUtils.smoothstep(Math.abs(z + 31.5), 1.2, 5.2);
        y -= gullyT * 2.1;
      }

      // Shallow rocky ravine dip around (x = 2, z = -56.5) spanned by the Timber Footbridge
      if (z > -63 && z < -50 && x > -6 && x < 10) {
        const ravD = Math.hypot((x - 2.0) * 0.75, (z + 56.5) * 1.15);
        const ravT = 1 - THREE.MathUtils.smoothstep(ravD, 1.5, 6.2);
        y -= ravT * 2.4;
      }

      // High Pine Glade flat breathing bench around (-10, -101) at y = 17.8
      const gladeDist = Math.hypot((x + 10.0) * 0.9, (z + 101.5) * 0.95);
      if (gladeDist < 5.6) {
        const gladeFade = THREE.MathUtils.smoothstep(gladeDist, 3.6, 5.6);
        y = THREE.MathUtils.lerp(17.8, y, gladeFade);
      }

      // Woodland creek channel carved around z ≈ 36
      const creekDist = this._distanceToCreek(x, z);
      if (creekDist < 9.5) {
        const creekCarve = (1 - THREE.MathUtils.smoothstep(creekDist, 2.2, 8.8)) * 2.15;
        y -= creekCarve;
      }

      // Blend smoothly into Base Camp meadow
      const baseFade = THREE.MathUtils.smoothstep(baseDist, 13.5, 22.0);
      y = THREE.MathUtils.lerp(0.0, y, baseFade);

      // Blend smoothly into Woodland Camp ridge plateau
      if (camp2Dist < 1.25) {
        const camp2Fade = THREE.MathUtils.smoothstep(camp2Dist, 0.86, 1.25);
        y = THREE.MathUtils.lerp(23.4, y, camp2Fade);
      }

      // Gentle perimeter bowl rise on West, South, and North edges
      const westRise = Math.max(0, -x - 22.0) * 0.72;
      const southRise = z > 101 ? (z - 101) * 0.7 : 0;
      const northRise = z < -129 ? (-129 - z) * 0.65 : 0;
      // Drop off gently East of Woodland Camp overlook (x > 58.5) into the wooded valley ahead
      const eastDrop = x > 58.5 ? (x - 58.5) * 1.6 : 0;

      // Natural wooded hillside rise on the East side of the enclosed foothills (x > 13, z > -104)
      const eastHill =
        z > -106 && x > 13.0
          ? THREE.MathUtils.smoothstep(x, 13.0, 28.0) * THREE.MathUtils.smoothstep(z, -106, -92) * 14.0
          : 0;

      return y + westRise + southRise + northRise + eastHill - eastDrop;
    }

    getWaterLevel(x, z) {
      if (x < -36 || x > 24 || z < 24 || z > 48) return null;
      const groundY = this.getGrottoGroundHeight(x, z);
      if (groundY === null || groundY >= this.waterLevel - 0.08) return null;
      return this.waterLevel;
    }

    _buildFoothillTerrainAndCreek() {
      // Sculpted foothill terrain covering x in [-42, 66] (w=108), z in [-142, 118] (d=260)
      const w = 108;
      const d = 260;
      const geo = new THREE.PlaneGeometry(w, d, 96, 196);
      geo.rotateX(-Math.PI / 2);
      geo.translate(12, 0, -12);

      const pos = geo.attributes.position;
      const colors = [];

      const cLushGrass = new THREE.Color(0x3a9e30);
      const cSunMeadow = new THREE.Color(0x52b83e);
      const cShadeMoss = new THREE.Color(0x2a7a32);
      const cWarmPath = new THREE.Color(0xb88b54);
      const cCreekSand = new THREE.Color(0x736953);
      const cHillSlate = new THREE.Color(0x4c5c6b);

      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const y = this.getGrottoGroundHeight(x, z);
        const safeY = y === null ? -2.0 : y;
        pos.setY(i, safeY);

        const col = new THREE.Color();
        const patch = 0.5 + 0.5 * Math.sin(x * 0.13 + 0.6) * Math.cos(z * 0.11 - 0.3);

        const trailD = this.distanceToTrail(x, z);
        const creekD = this._distanceToCreek(x, z);

        if (creekD < 5.2 && safeY < -0.45) {
          col.lerpColors(cCreekSand, cShadeMoss, THREE.MathUtils.smoothstep(safeY, -1.6, -0.4));
        } else if (trailD < 2.6 && safeY >= -0.3) {
          col.lerpColors(cWarmPath, cSunMeadow, THREE.MathUtils.smoothstep(trailD, 1.15, 2.6));
        } else if (x > 58.5) {
          col.lerpColors(cLushGrass, cHillSlate, THREE.MathUtils.smoothstep(x, 58.5, 65.5));
        } else if (z > 42 || safeY > 17.2) {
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

      // Crisp procedural vector water shader for the sparkling woodland creek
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
            vec2 p = vWorldPos.xz * 0.48;
            float t = uTime * 0.85;

            float w1 = sin(p.x * 2.0 - t * 1.4 + sin(p.y * 1.5 + t * 0.6) * 1.1);
            float w2 = sin(p.y * 2.2 - cos(p.x * 1.6 - t * 0.9) * 1.15 - t * 0.7);
            float w3 = cos((p.x + p.y) * 1.7 - t * 0.8);

            float band = smoothstep(-0.35, 0.45, w1 * 0.5 + w3 * 0.5);
            vec3 col = mix(uDeepColor, uShallowColor, band);

            float ridge = abs(w1 + w2);
            float foamLine = smoothstep(0.2, 0.09, ridge) * smoothstep(0.15, 0.65, w3 + 0.35);
            float glint = smoothstep(0.92, 0.985, sin(p.x * 3.8 - t * 1.6) * cos(p.y * 4.1 - t * 1.2));

            col = mix(col, uFoamColor, foamLine * 0.52 + glint * 0.42);
            float alpha = clamp(0.74 + foamLine * 0.18 + glint * 0.12, 0.0, 0.92);

            float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
            col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

            gl_FragColor = vec4(col, alpha);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
          }
        `,
      });

      const creekWater = new THREE.Mesh(new THREE.PlaneGeometry(60, 24), this.waterShaderMat);
      creekWater.rotation.x = -Math.PI / 2;
      creekWater.position.set(-8, this.waterLevel, 36);
      creekWater.matrixAutoUpdate = false;
      creekWater.updateMatrix();
      this.scene.add(creekWater);

      const ramp = this.textures ? this.textures.toonRamp : null;
      const pebbleMat = new THREE.MeshToonMaterial({ color: 0x5c7480, gradientMap: ramp });
      for (let i = 0; i < 28; i++) {
        const px = -26 + this.rand() * 44;
        const pz = 29 + this.rand() * 14;
        const py = this.getGrottoGroundHeight(px, pz);
        if (py === null || py > this.waterLevel - 0.15) continue;
        const r = 0.28 + this.rand() * 0.38;
        const rock = new THREE.Mesh(this.unitDodecaLow, pebbleMat);
        rock.scale.set(r * 1.35, r * 0.48, r * 1.1);
        rock.position.set(px, py + 0.1, pz);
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
        const lx = (this.rand() - 0.5) * radiusX * 1.05;
        const lz = (this.rand() - 0.5) * radiusZ * 1.05;
        const wx = x + lx * cosR + lz * sinR;
        const wz = z - lx * sinR + lz * cosR;
        const wy = baseY + h + 0.7;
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
          halfW: radiusX * 0.92,
          halfD: radiusZ * 0.92,
          rotY: rotY,
          minY: baseY,
          maxY: topY + 1.0,
        });
      }
      return group;
    }

    _buildEnclosingWoodedRidges() {
      // 1. EXTENDED FORESTED EAST SCREENING RIDGE (x = 26..38, z = 104 .. -98)
      // Completely hides the mountain through all 5 enclosed foothill turns until Woodland Camp (z = -118)!
      const eastRidgeSpecs = [
        [27, -4, 104, 54, 11.0, 14, 0],
        [27, -4, 86, 58, 11.0, 14, 0],
        [27, -4, 68, 60, 11.0, 14, 0],
        [27, -4, 50, 62, 11.0, 14, 0],
        [27, -4, 32, 64, 11.0, 14, 0],
        [27, -4, 14, 66, 11.0, 14, 0],
        [27, -4, -4, 68, 11.0, 14, 0],
        [27, -4, -22, 68, 11.0, 14, 0],
        [27, -4, -40, 70, 11.0, 14, 0],
        [27, -4, -58, 70, 11.0, 14, 0],
        [27, -4, -76, 70, 11.0, 14, 0],
        [27, -4, -95, 66, 11.0, 13, 0], // Northern shoulder — stops cleanly south of z = -118 trail!
        // Outer East shoulder backing
        [38, -6, 62, 58, 12.0, 22, 0],
        [38, -6, 20, 62, 12.0, 22, 0],
        [38, -6, -24, 64, 12.0, 22, 0],
        [38, -6, -68, 64, 12.0, 22, 0],
      ];
      for (const [x, by, z, ty, rx, rz, rot] of eastRidgeSpecs) {
        this._addWoodedRidge(x, by, z, ty, rx, rz, rot, true);
      }

      // 2. WEST FOOTHILL RIDGE framing Base Camp & all western turns
      const westRidgeSpecs = [
        [-34, -4, 102, 32, 10.5, 14, 0],
        [-34, -4, 84, 34, 10.5, 14, 0],
        [-34, -4, 66, 36, 10.5, 14, 0],
        [-34, -4, 48, 36, 10.5, 14, 0],
        [-34, -4, 30, 38, 10.5, 14, 0],
        [-34, -4, 12, 40, 10.5, 14, 0],
        [-34, -4, -6, 42, 10.5, 14, 0],
        [-34, -4, -24, 44, 10.5, 14, 0],
        [-34, -4, -42, 46, 10.5, 14, 0],
        [-34, -4, -60, 48, 10.5, 14, 0],
        [-34, -4, -78, 50, 10.5, 14, 0],
        [-32, -4, -96, 52, 10.5, 14, 0],
        [-28, -4, -114, 52, 11.0, 14, 0],
      ];
      for (const [x, by, z, ty, rx, rz, rot] of westRidgeSpecs) {
        this._addWoodedRidge(x, by, z, ty, rx, rz, rot, true);
      }

      // 3. NORTH FOOTHILL RIM behind the final ridge curve (z = -136..-140)
      const northSpecs = [
        [-16, -4, -136, 52, 13, 10, 0],
        [2, -4, -138, 54, 13, 10, 0],
        [20, -4, -138, 52, 13, 10, 0],
        [38, -4, -138, 46, 11, 9, 0],
      ];
      for (const [x, by, z, ty, rx, rz, rot] of northSpecs) {
        this._addWoodedRidge(x, by, z, ty, rx, rz, rot, true);
      }

      // 4. SOUTH HOLLOW RIM behind Base Camp (z = 112..118)
      const southSpecs = [
        [-24, -4, 112, 28, 12, 10, 0],
        [-8, -4, 115, 26, 14, 10, 0],
        [8, -4, 112, 32, 12, 10, 0],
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
        fg.rotation.z = (i - 1) * 0.14;
        group.add(fg);
      }
      group.scale.setScalar(scale);
      return group;
    }

    _buildWoodlandFoliage() {
      const P = window.QuietAscent.Placement;

      const treeSpots = [
        // Ringing Pinehead Base Camp (-10, 88)
        [-22.5, 95, 1.35], [-23.0, 86, 1.3], [-21.0, 77, 1.25],
        [2.5, 96, 1.3], [3.0, 87, 1.25], [2.2, 78, 1.3],
        [-18.0, 102, 1.4], [-9.5, 103, 1.45], [-1.0, 101, 1.35],
        // Turn 1: Enclosed woods (z = 72 .. 46)
        [-19.5, 68, 1.35], [-2.5, 69, 1.3],
        [-20.5, 58, 1.4], [-3.0, 59, 1.35],
        [-19.0, 49, 1.3], [-1.5, 50, 1.3],
        // Turn 2: Creek & Mossy Woods (z = 26 .. -6)
        [-18.5, 26, 1.35], [-1.0, 25, 1.3],
        [-20.0, 16, 1.3], [-2.8, 15, 1.35],
        [-21.5, 5, 1.35], [-1.5, 5, 1.3],
        [-17.5, -4, 1.3], [2.0, -3, 1.35],
        // Hillside Steps & Fern Gully (z = -16 .. -36)
        [-16.5, -16, 1.35], [4.0, -17, 1.3],
        [-15.5, -28, 1.35], [6.5, -28, 1.3],
        // Turn 3: Whispering Pine Switchback (z = -38 .. -54)
        [-13.5, -41, 1.4], [-6.5, -48, 1.35],
        [5.0, -35, 1.3], [14.5, -39, 1.35],
        [15.5, -52, 1.35], [-14.0, -56, 1.35],
        // Turn 4: Mossy Dell (z = -60 .. -74)
        [11.5, -66, 1.35], [1.5, -72, 1.35],
        [-20.0, -72, 1.35], [-4.5, -78, 1.3],
        // Turn 5: West Rim Terraces & High Pine Glade (z = -80 .. -108)
        [-21.5, -84, 1.35], [-3.0, -86, 1.35],
        [-21.0, -96, 1.4], [0.5, -98, 1.35],
        [-18.5, -108, 1.35], [-10.0, -116, 1.35],
        // Turn 6: Ridge Shoulder & Woodland Camp Portal (z = -110 .. -128)
        [6.0, -125, 1.35], [19.0, -126, 1.3],
        [33.5, -110.5, 1.35], [33.5, -125.5, 1.35],
        [43.0, -127.5, 1.25], [52.0, -126.5, 1.2],
      ];

      const placedTrees = [];
      for (const [tx, tz, sc] of treeSpots) {
        const res = P.checkHabitat(this, 'broadleafTree', tx, tz, { placed: placedTrees });
        if (!res.ok) continue;
        placedTrees.push({ x: tx, z: tz });
        this.placedFoliage.push({ type: 'broadleafTree', x: tx, y: res.y, z: tz, scale: sc });
        this._queueBroadleafInstance(tx, res.y - 0.15, tz, sc, this.rand() * Math.PI * 2);
        this.wallColliders.push({
          type: 'cylinder',
          cx: tx,
          cz: tz,
          radius: 0.42 * sc,
          minY: res.y - 1.0,
          maxY: res.y + 4.5 * sc,
        });
      }

      // Tall alpine pines lining the foothills & framing the turns
      const pineSpots = [
        [-24, 62, 1.6], [8, 62, 1.7], [8, 45, 1.75], [-23, 42, 1.65],
        [8, 18, 1.8], [-24, 10, 1.65], [9, -10, 1.85], [-21, -35, 1.75],
        [15, -34, 1.7], [15, -58, 1.75], [-19, -52, 1.7], [8, -76, 1.8],
        [12, -92, 1.85], [-20, -102, 1.75], [14, -106, 1.8], [26, -107, 1.7],
        [28, -127, 1.65],
      ];
      for (const [px, pz, sc] of pineSpots) {
        const py = this.getGrottoGroundHeight(px, pz);
        if (py === null) continue;
        this._queuePineInstance(px, py - 0.2, pz, sc, this.rand() * Math.PI * 2);
        this.wallColliders.push({
          type: 'cylinder',
          cx: px,
          cz: pz,
          radius: 0.36 * sc,
          minY: py - 1.0,
          maxY: py + 5.0 * sc,
        });
      }

      // Bushes & mossy boulders scattered off-trail via habitat rules
      const mInst = new THREE.Matrix4();
      const qInst = new THREE.Quaternion();
      const eInst = new THREE.Euler();
      const pInst = new THREE.Vector3();
      const sInst = new THREE.Vector3();

      const sampleWoods = (rand) => {
        const x = -24 + rand() * 78;
        const z = -128 + rand() * 232;
        return [x, z];
      };
      const excludePlayable = (x, z) => {
        if (Math.hypot(x + 10, z - 88) < 13.5) return true; // Base Camp
        if (Math.hypot((x - 46) / 14, (z + 118) / 10) < 1.05) return true; // Woodland Camp
        if (Math.hypot(x + 10, z + 101) < 7.0) return true; // High Pine Glade
        if (this.distanceToTrail(x, z) < 4.2) return true;
        if (z > 24 && z < 46 && x > -14 && x < 2) return true; // Creek stepping stones
        if (z > -24 && z < -2 && x > -12 && x < 0) return true; // Stone steps
        if (z > -62 && z < -51 && x > -5 && x < 9) return true; // Timber footbridge
        if (z > -98 && z < -70 && x > -18 && x < -6) return true; // West Rim terraces
        if (z > -123 && z < -113 && x > 10 && x < 38) return true; // Upper timber walkways
        if (Math.hypot(x + 17.5, z - 10) < 5.5) return true; // Lower side nook
        if (Math.hypot(x + 19.5, z + 64) < 5.5) return true; // Mossy Dell side nook
        return false;
      };

      const bushSpots = P.scatterInHabitat(this, 'bush', sampleWoods, 36, this.rand, {
        exclude: excludePlayable,
      });
      for (const spot of bushSpots) {
        const r = 0.65 + this.rand() * 0.95;
        pInst.set(spot.x, spot.y + r * 0.32, spot.z);
        eInst.set(this.rand(), this.rand() * 3, this.rand());
        qInst.setFromEuler(eInst);
        sInst.set(r * 1.2, r * 0.72, r * 1.05);
        mInst.compose(pInst, qInst, sInst);
        this._bushMatrices.push(mInst.clone());
        this.placedFoliage.push({ type: 'bush', x: spot.x, y: spot.y, z: spot.z, scale: r });
      }

      const boulderSpots = P.scatterInHabitat(this, 'boulder', sampleWoods, 36, this.rand, {
        exclude: excludePlayable,
      });
      for (const spot of boulderSpots) {
        const r = 0.65 + this.rand() * 1.05;
        pInst.set(spot.x, spot.y + r * 0.32, spot.z);
        eInst.set(this.rand(), this.rand() * 3, this.rand());
        qInst.setFromEuler(eInst);
        sInst.set(r * 1.2, r * 0.72, r * 1.05);
        mInst.compose(pInst, qInst, sInst);
        this._boulderMatrices.push(mInst.clone());
        this.placedFoliage.push({ type: 'boulder', x: spot.x, y: spot.y, z: spot.z, scale: r });
        this.wallColliders.push({
          type: 'cylinder',
          cx: spot.x,
          cz: spot.z,
          radius: r * 1.0,
          minY: spot.y - 0.5,
          maxY: spot.y + r * 1.05,
        });
      }

      // Cattails / reeds along the woodland creek banks
      const reedMat = new THREE.MeshToonMaterial({ color: 0x489440, gradientMap: this.textures ? this.textures.toonRampSoft : null });
      const tipMat = new THREE.MeshToonMaterial({ color: 0x704128, gradientMap: this.textures ? this.textures.toonRamp : null });
      const stemGeo = new THREE.CylinderGeometry(0.03, 0.04, 1.35, 5);
      const tipGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.32, 6);
      const reedCoords = [
        [-14.5, 39.5], [-13.5, 32.5], [-1.5, 38.5], [-1.0, 30.5], [3.5, 35.5], [-16.5, 35.0],
      ];
      for (const [rx, rz] of reedCoords) {
        const res = P.checkHabitat(this, 'reed', rx, rz);
        if (!res.ok) continue;
        this.placedFoliage.push({ type: 'reed', x: rx, y: res.y, z: rz, scale: 1 });
        for (let k = 0; k < 4; k++) {
          const stem = new THREE.Mesh(stemGeo, reedMat);
          stem.position.set(rx + (this.rand() - 0.5) * 0.85, res.y + 0.58, rz + (this.rand() - 0.5) * 0.85);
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
        { x: -10.5, y: 14, z: 78, w: 9.0, h: 32, rotZ: -0.4, rotY: 0.25, op: 0.12 },
        { x: -10.5, y: 15, z: 54, w: 10.0, h: 34, rotZ: -0.42, rotY: 0.18, op: 0.13 },
        { x: -7.5, y: 14, z: 35, w: 10.5, h: 32, rotZ: -0.38, rotY: 0.32, op: 0.14 },
        { x: -10.5, y: 16, z: 10, w: 10.0, h: 34, rotZ: -0.42, rotY: 0.15, op: 0.12 },
        { x: 6.0, y: 22, z: -45, w: 10.0, h: 32, rotZ: -0.4, rotY: 0.22, op: 0.12 },
        { x: -9.5, y: 24, z: -67, w: 10.5, h: 32, rotZ: -0.4, rotY: 0.18, op: 0.13 },
        { x: -10.0, y: 28, z: -101, w: 11.0, h: 32, rotZ: -0.38, rotY: 0.2, op: 0.14 },
        { x: 38.0, y: 34, z: -118, w: 11.0, h: 28, rotZ: -0.35, rotY: 0.1, op: 0.15 },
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
      const count = 64;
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
          -20 + this.rand() * 72,
          2.0 + this.rand() * 24,
          -124 + this.rand() * 218
        );
        this._tmpMat4.makeTranslation(origin.x, origin.y, origin.z);
        this.moteInst.setMatrixAt(i, this._tmpMat4);
        this.motes.push({ origin, phase: this.rand() * Math.PI * 2, speed: 0.4 + this.rand() * 0.6 });
      }
      this.moteInst.instanceMatrix.needsUpdate = true;
    }

    // =========================================================================
    // THE MOUNTAIN REVEAL VISTA (East-Northeast of Woodland Camp at z = -118!)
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
        const cz = -265 + this.rand() * 210;
        const cy = 70 + this.rand() * 115;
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
        const cz = -225 + this.rand() * 160;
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
      const mx = 245;
      const mz = -162;
      const mGroup = new THREE.Group();
      mGroup.position.set(mx, -18, mz);

      const height = 225;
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

        const worldY = y - 18;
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
        } else if (alt < 148) {
          col.lerpColors(cSlateWall, cGlacierBlue, THREE.MathUtils.clamp((alt - 122) / 26, 0, 1));
        } else {
          col.lerpColors(cGlacierBlue, cSummitSnow, THREE.MathUtils.clamp((alt - 148) / 22, 0, 1));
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
        { x: -24, y: -18, z: -68, r: 48, h: 136, snow: true },
        { x: 18, y: -18, z: 72, r: 52, h: 146, snow: true },
        { x: -64, y: -16, z: 34, r: 42, h: 74, snow: false },
        { x: -68, y: -16, z: -28, r: 38, h: 66, snow: false },
        { x: -102, y: -16, z: 18, r: 34, h: 44, snow: false },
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
        { y: 82, ang: Math.PI + 0.18 },
        { y: 144, ang: Math.PI - 0.14 },
      ];
      for (const cb of campBeacons) {
        const yLocal = cb.y + 18;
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
      this.mountainSummitWorldPos = new THREE.Vector3(mx, 202, mz);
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

      for (let j = -44; j <= 39; j++) {
        const z = j * (8 + Math.abs(j) * 0.1);
        const river = 128 + 16 * sin(z / 27) + 7 * sin(z / 12);
        const width = 3 + 1.2 * cos(z / 13) + 22 * bell((z + 40) / 36);
        const row = [];
        rows.push(row);
        for (let i = -33; i <= 33; i++) {
          const side = Math.sign(i);
          const k = Math.abs(i);
          const bank = river + side * width;
          const t = Math.max(0, k - 1) / 32;
          const x = k ? THREE.MathUtils.lerp(bank, side * 470, t * (0.54 + 0.46 * t)) : river;
          const r = Math.hypot(x, z + 60);
          const noise = sin(x / 26 + cos(z / 23)) + cos(z / 19 + x / 31);
          const relief = noise * 7 + random() * 5;
          const ridge = r + noise * 13;
          const hills = (22 + relief) * Math.min(1, (k - 1) / 3);
          const peaks =
            (48 + relief) * bell((ridge - 220) / 46) +
            (94 + relief * 2) * bell((ridge - 330) / 40) +
            (140 + relief * 2.5) * bell((ridge - 440) / 47);
          const foot = 26 * bell((x - 235) / 72) * bell((z + 162) / 75);
          const inPlayable = x > -46 && x < 70 && z > -148 && z < 122;
          const ceiling = inPlayable ? -12 : -6 + 200 * THREE.MathUtils.smoothstep(r, 115, 225);
          const y = Math.min(ceiling, -28 + Math.max(k >= 2 ? 6 : 0, hills) + peaks + foot);
          const tint = meadow
            .clone()
            .lerp(forest, 0.56 + noise * 0.2)
            .lerp(slate, THREE.MathUtils.smoothstep(y, 4, 48))
            .lerp(mist, THREE.MathUtils.smoothstep(r, 195, 465) * 0.72)
            .multiplyScalar(0.84 + random() * 0.28);
          row.push(vertex(x, k <= 1 && Math.abs(z + 40) < 185 ? -28 : y, z, tint));
        }
      }

      for (let j = 1; j < rows.length; j++) {
        for (let i = 1; i < rows[j].length; i++) {
          const a = rows[j - 1][i - 1], b = rows[j - 1][i];
          const c = rows[j][i - 1], d = rows[j][i];
          indices.push(a, c, b, b, c, d);
          const x = positions[a * 3], z = positions[a * 3 + 2];
          if (i >= 32 && i <= 35 && Math.abs(z + 40) < 220) {
            const start = positions.length / 3;
            for (const v of [a, b, c, d]) {
              vertex(positions[v * 3], -26, positions[v * 3 + 2], water);
            }
            indices.push(start, start + 2, start + 1, start + 1, start + 2, start + 3);
          }
          if (positions[a * 3 + 1] > 28 || Math.hypot(x, z + 40) > 250 || random() < 0.44) continue;
          for (let n = 0; n < 4; n++) {
            const u = random(), v = random() * (1 - u);
            const sample = (axis) =>
              positions[a * 3 + axis] * (1 - u - v) + positions[b * 3 + axis] * u + positions[c * 3 + axis] * v;
            const tx = sample(0), ty = sample(1), tz = sample(2);
            if (ty < -25 || (tx < 70 && tx > -48 && tz > -150 && tz < 124)) continue;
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

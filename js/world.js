// World Environment for Quiet Ascent (Phase 1):
// 1. Contained, lush stylized Forest Grotto (vibrant grass caps, faceted slate cliffs, hanging vines, brook, waterfall)
// 2. Massive East Screening Ridge hiding the mountain until the Sunburst Cleft
// 3. The Mountain Reveal Vista: Sea of sculpted clouds + colossal Mount Quiet with a natural zig-zagging ascent route!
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
      this.rand = mulberry32(20261223);

      this.clouds = [];
      this.birds = [];
      this.motes = [];
      this.sunbeams = [];
      this.waterfallStrips = [];
      this.waterfallMist = [];
      this.mountainFlags = [];
      this.mountainCampSmoke = [];
      this.cameraOccluders = [];
      this.wallColliders = []; // Solid cliff, tree-trunk & boulder colliders so Ada never passes through world geometry!

      // Shared higher-fidelity unit geometries (smooth sculpted forms with instanced rendering!)
      this.unitDodeca = new THREE.IcosahedronGeometry(1, 2);
      this.unitDodecaLow = new THREE.IcosahedronGeometry(1, 1);
      this.unitCloudGeo = new THREE.IcosahedronGeometry(1, 2);
      this.unitCyl6 = new THREE.CylinderGeometry(0.86, 1.05, 1, 10);
      this.unitCone7 = new THREE.ConeGeometry(1, 1, 11);
      this.unitBox = new THREE.BoxGeometry(1, 1, 1);
      this.unitShadowDecal = new THREE.PlaneGeometry(1, 1);
      this.unitShadowDecal.rotateX(-Math.PI / 2);

      // Batched static instance transforms (rendered as InstancedMeshes at end of constructor -> ~700 fewer draw calls!)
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

      // Scratch objects for zero-GC per-frame updates
      this._tmpFogTarget = new THREE.Color();
      this._tmpAway = new THREE.Vector3();
      this._tmpMat4 = new THREE.Matrix4();
      this._tmpPos = new THREE.Vector3();
      this._tmpQuat = new THREE.Quaternion();
      this._tmpScale = new THREE.Vector3(1, 1, 1);

      // Atmosphere colors for smooth Grotto -> Reveal transition (plus underwater dive tint!)
      this.grottoFogColor = new THREE.Color(0xaacada);
      this.revealFogColor = new THREE.Color(0xbcd8ed);
      this.underwaterFogColor = new THREE.Color(0x0d5870);
      this.currentFogColor = this.grottoFogColor.clone();
      this.waterLevel = -1.22;
      this.waterShaderMat = null;
      this.waterfallShaderMat = null;
      this.underwaterPlants = [];

      this._initSharedMaterials();
      this._buildSkyAndLighting();
      this._buildGrottoFloorAndBrook();
      this._buildGrottoEnclosingCliffs();
      this._buildGrottoWaterfall();
      this._buildGrottoPerimeterFoliage();
      this._buildValleyRail();
      this._buildGrottoSunbeams();
      this._buildFloatingMotes();

      // The Reveal Vista (hidden behind East Screening Ridge until Cloudbreak Overlook!)
      // Include the moving cloud banks, summit flags and foothill spires.
      this._vistaBounds = new THREE.Box3(new THREE.Vector3(48, -45, -240), new THREE.Vector3(390, 255, 140));
      this._viewProjection = new THREE.Matrix4();
      this._viewFrustum = new THREE.Frustum();
      this.revealVistaGroup = new THREE.Group();
      this.revealVistaGroup.visible = false;
      this.scene.add(this.revealVistaGroup);

      this._buildCloudSea();
      this._buildRevealMountain();
      this._buildDistantRanges();
      // Preserve the level decoration sequence after retiring six random peak rotations.
      for (let i = 0; i < 6; i++) this.rand();

      // Flush all collected static instanced geometry (pines, trees, boulders, bushes, soft tree shadows) into compact draw calls!
      this._flushStaticInstances();
    }

    _initSharedMaterials() {
      const ramp = this.textures ? this.textures.toonRamp : null;
      const rampSoft = this.textures ? this.textures.toonRampSoft : null;

      // Crisp untextured Wind Waker HD palette: clean stepped light bands, zero blurry repeating textures!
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
      // Non-vertex-colored cliff rock for approach islands & overlook support skirt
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
      this.scene.fog = new THREE.FogExp2(this.grottoFogColor.getHex(), 0.0046);

      // Rich alpine sky dome with Mie solar halo + soft high-altitude cirrus cloud wisps!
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

              // Subtle wispy high-altitude cirrus cloud bands
              float wisp = sin(dir.x * 7.5 + dir.z * 3.8) * cos(dir.z * 9.0 - dir.x * 4.5);
              float wisp2 = sin(dir.x * 14.0 - dir.z * 11.0);
              float cirrus = smoothstep(0.32, 0.85, wisp * 0.65 + wisp2 * 0.35) * smoothstep(0.06, 0.26, h) * smoothstep(0.75, 0.28, h);
              col = mix(col, vec3(0.98, 0.96, 0.93), cirrus * 0.16);
            } else {
              col = mix(horizonColor, bottomColor, smoothstep(0.0, -0.28, h));
            }

            // Warm Mie solar scattering halo around the morning sun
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

      // Warm alpine sun high to the East-Northeast
      const sunMesh = new THREE.Mesh(
        new THREE.SphereGeometry(16, 20, 20),
        new THREE.MeshBasicMaterial({ color: 0xfff4cc, fog: false })
      );
      sunMesh.position.set(270, 200, -170);
      sunMesh.matrixAutoUpdate = false;
      sunMesh.updateMatrix();
      this.scene.add(sunMesh);

      // Luminous Wind Waker sky + mossy meadow bounce (keeps every shadow crisp, colorful & readable!)
      const hemi = new THREE.HemisphereLight(0xb2deff, 0x3a6b48, 0.94);
      this.scene.add(hemi);

      this.sunLight = new THREE.DirectionalLight(0xfff1cc, 1.38);
      // Bake one world-locked shadow map on the first render. The long
      // light-space axis follows the grotto, with room for the eastern ledge.
      // Keep the original gameplay sun direction (48, 78, 24).
      this.sunLight.target.position.set(10, 16, 15);
      this.sunLight.position.set(106, 172, 63);
      this.sunLight.castShadow = true;
      const shadow = this.sunLight.shadow;
      shadow.mapSize.set(2048, 1024);
      Object.assign(shadow.camera, {
        left: -136, right: 136, bottom: -84, top: 84, near: 4, far: 320,
      });
      shadow.camera.updateProjectionMatrix();
      this.sunLight.shadow.bias = -0.0003;
      this.sunLight.shadow.normalBias = 0.035;
      this.scene.add(this.sunLight);
      this.scene.add(this.sunLight.target);

      // Cool sky bounce rim fill from the West so shadowed cliff faces show crisp blue-slate tones
      const rim = new THREE.DirectionalLight(0x7cc0f5, 0.52);
      rim.position.set(-70, 52, 45);
      this.scene.add(rim);
    }

    // Walkable Grotto floor height (valid inside the expanded Forest Grotto basin x < 26)
    // Beyond x > 28 is the open Cloud Chasm (returns null so Ada can fall off Cloudbreak Overlook!)
    getGrottoGroundHeight(x, z) {
      if (x > 26.5 || x < -36 || z < -80 || z > 122) return null;

      // Base Camp clean meadow plateau around (0, 94) + scenic forest approach down to z = 48
      const baseDist = Math.hypot((x - 0) * 0.88, (z - 94) * 0.92);
      if (baseDist < 14.5) return 0.0;

      // Gentle forest shelf between Base Camp (z = 94) and the brook bank (z = 44)
      if (z >= 46 && z <= 82 && Math.abs(x) < 15.5) {
        const shelfSlope = THREE.MathUtils.smoothstep(z, 46, 56);
        const gentleRoll = Math.sin(x * 0.1) * Math.cos(z * 0.08) * 0.35;
        const hollow = 1.8 * Math.exp(-Math.pow((z - 62) / 7, 2))
          * (1 - THREE.MathUtils.smoothstep(Math.abs(x), 10, 15.5));
        return THREE.MathUtils.lerp(-0.45, 0.0, shelfSlope) - hollow
          + gentleRoll * (1 - THREE.MathUtils.smoothstep(z, 76, 84));
      }

      // Gentle transition from Base Camp meadow down into the sunken grotto brook basin
      const campBlend = THREE.MathUtils.smoothstep(baseDist, 14.5, 24.0);

      // Brook bed winds from Waterfall (-19, -4) -> (0, 31) -> (12, 46), deepened for genuine underwater diving!
      const brookDist = this._distanceToBrook(x, z);
      const brookCarve = (1 - THREE.MathUtils.smoothstep(brookDist, 2.0, 9.5)) * -3.3;

      // North Ravine basin drops smoothly to a deep swimmable pool under Level 2 & 3 (z < -12)
      const ravineDrop = z < -10 ? THREE.MathUtils.smoothstep(-z, 10, 28) * -3.6 : 0;

      // Round over the western lip beyond the playable boundary. The
      // outermost row sinks into the basin instead of ending in midair.
      const shoulder = THREE.MathUtils.smoothstep(z, 9, 26) * (1 - THREE.MathUtils.smoothstep(z, 99, 111));
      const lip = 20.8 + 1.1 * Math.sin(z * 0.22);
      const drop = THREE.MathUtils.smoothstep(-x, lip, 36);

      const edgeRise =
        Math.max(0, Math.abs(x) - 18.0) * 0.65 * (x < 0 ? 1 - shoulder : 1) +
        (z > 106 ? (z - 106) * 0.75 : 0);

      const gentleUndulation =
        Math.sin(x * 0.11) * Math.cos(z * 0.09) * 0.4;

      const raw = (brookCarve + ravineDrop + edgeRise + gentleUndulation) * campBlend;
      return THREE.MathUtils.lerp(raw, -39, shoulder * drop);
    }

    // Returns the water surface Y if (x, z) is over the Grotto waterway, otherwise null
    getWaterLevel(x, z) {
      if (x < -27 || x > 22 || z < -76 || z > 48) return null;
      const groundY = this.getGrottoGroundHeight(x, z);
      if (groundY === null || groundY >= this.waterLevel - 0.12) return null;
      return this.waterLevel;
    }

    _distanceToBrook(x, z) {
      // Piecewise centerline from Waterfall (-19, -4) -> (-9, 12) -> (-1, 28) -> (4, 39) -> (14, 48)
      const pts = [
        [-19, -4],
        [-9, 12],
        [-1, 28],
        [4, 39],
        [14, 48],
      ];
      let minD = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i];
        const [bx, bz] = pts[i + 1];
        const vx = bx - ax;
        const vz = bz - az;
        const lenSq = vx * vx + vz * vz;
        const t = THREE.MathUtils.clamp(((x - ax) * vx + (z - az) * vz) / lenSq, 0, 1);
        const px = ax + vx * t;
        const pz = az + vz * t;
        const d = Math.hypot(x - px, z - pz);
        if (d < minD) minD = d;
      }
      return minD;
    }

    _buildGrottoFloorAndBrook() {
      // Sculpted Grotto floor mesh covering x in [-36, 26], z in [-80, 122]
      const w = 62;
      const d = 202;
      const geo = new THREE.PlaneGeometry(w, d, 62, 130);
      geo.rotateX(-Math.PI / 2);
      geo.translate(-5, 0, 21);

      const pos = geo.attributes.position;
      const colors = [];

      const cLushGrass = new THREE.Color(0x399c2f);
      const cSunMeadow = new THREE.Color(0x4eb53c);
      const cShadeMoss = new THREE.Color(0x287831);
      const cWarmPath = new THREE.Color(0xb88b54);
      const cBrookSand = new THREE.Color(0x6e644f);
      const cRavineSlate = new THREE.Color(0x3a4654);

      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const y = this.getGrottoGroundHeight(x, z);
        const safeY = y === null ? -4.0 : y;
        pos.setY(i, safeY);

        const col = new THREE.Color();
        const patch = 0.5 + 0.5 * Math.sin(x * 0.14 + 0.7) * Math.cos(z * 0.12 - 0.4);

        // Subtle warm cobblestone/earth dirt trail inside Base Camp leading through the Archway
        const onCampPath =
          z > 78 &&
          z < 102 &&
          Math.abs(x - Math.sin((z - 82) * 0.14) * 1.1) < 2.2;

        if (safeY < -1.35) {
          col.lerpColors(cBrookSand, cRavineSlate, THREE.MathUtils.clamp((-safeY - 1.35) / 3.0, 0, 1));
        } else if (onCampPath) {
          const distFromCenter = Math.abs(x - Math.sin((z - 82) * 0.14) * 1.1);
          col.lerpColors(cWarmPath, cSunMeadow, THREE.MathUtils.smoothstep(distFromCenter, 0.9, 2.2));
        } else if (z > 48) {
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

      // Crisp Wind Waker-inspired procedural vector water shader (infinitely sharp swirling foam arcs & sunlit sparkles!)
      this.waterShaderMat = new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uDeepColor: { value: new THREE.Color(0x0f82a8) },
          uShallowColor: { value: new THREE.Color(0x28bdd1) },
          uFoamColor: { value: new THREE.Color(0xe6fcff) },
          uFogColor: { value: this.grottoFogColor.clone() },
          uFogDensity: { value: 0.0046 },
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
            if (vWorldPos.x < -20.0 && vWorldPos.z > 12.0) discard;
            vec2 p = vWorldPos.xz * 0.42;
            float t = uTime * 0.72;

            // Interlocking crisp procedural wave-caustic lattice (Wind Waker style, razor-sharp at any zoom!)
            float w1 = sin(p.x * 1.9 + sin(p.y * 1.4 + t * 0.85) * 1.3 + t);
            float w2 = sin(p.y * 2.1 - cos(p.x * 1.5 - t * 0.75) * 1.25 - t * 0.8);
            float w3 = cos((p.x + p.y) * 1.6 + t * 0.65);

            // Broad gentle depth-color undulation
            float band = smoothstep(-0.35, 0.45, w1 * 0.5 + w3 * 0.5);
            vec3 col = mix(uDeepColor, uShallowColor, band);

            // Crisp bright stylized foam rings / wave crests
            float ridge = abs(w1 + w2);
            float foamLine = smoothstep(0.19, 0.09, ridge) * smoothstep(0.15, 0.65, w3 + 0.35);

            // Delicate sunlit water glints
            float glint = smoothstep(0.92, 0.985, sin(p.x * 3.8 + t * 1.6) * cos(p.y * 4.1 - t * 1.3));

            col = mix(col, uFoamColor, foamLine * 0.52 + glint * 0.42);
            float alpha = clamp(0.76 + foamLine * 0.18 + glint * 0.12, 0.0, 0.94);

            // Match scene exponential fog smoothly
            float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
            col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

            gl_FragColor = vec4(col, alpha);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
          }
        `,
      });
      const waterway = new THREE.Mesh(new THREE.PlaneGeometry(54, 126), this.waterShaderMat);
      waterway.rotation.x = -Math.PI / 2;
      waterway.position.set(-2, this.waterLevel, -14);
      waterway.matrixAutoUpdate = false;
      waterway.updateMatrix();
      this.scene.add(waterway);

      // Underwater riverbed charm: smooth sunken pebbles, swaying kelp & glowing river crystals (shared geometries!)
      const ramp = this.textures ? this.textures.toonRamp : null;
      const rampSoft = this.textures ? this.textures.toonRampSoft : null;
      const pebbleMat = new THREE.MeshToonMaterial({ color: 0x54707d, gradientMap: ramp });
      const kelpMat = new THREE.MeshToonMaterial({ color: 0x209473, gradientMap: rampSoft, side: THREE.DoubleSide });
      const glowStoneMat = new THREE.MeshToonMaterial({
        color: 0x58e8dc,
        emissive: 0x1b8280,
        emissiveIntensity: 0.48,
        gradientMap: ramp,
      });
      const crystalGeo = new THREE.OctahedronGeometry(1, 0);
      const kelpGeo = new THREE.ConeGeometry(0.11, 1, 4);
      kelpGeo.translate(0, 0.5, 0);

      for (let i = 0; i < 44; i++) {
        const px = -15 + this.rand() * 28;
        const pz = -64 + this.rand() * 104;
        const py = this.getGrottoGroundHeight(px, pz);
        if (py === null || py > this.waterLevel - 0.85) continue;

        if (i % 4 === 0) {
          // Subtle glowing turquoise river crystal tucked on the riverbed
          const sc = 0.28 + this.rand() * 0.2;
          const crystal = new THREE.Mesh(crystalGeo, glowStoneMat);
          crystal.scale.set(sc * 0.8, sc * 1.4, sc * 0.8);
          crystal.position.set(px, py + 0.2, pz);
          crystal.rotation.set(this.rand() * 0.4, this.rand() * 3, this.rand() * 0.4);
          crystal.matrixAutoUpdate = false;
          crystal.updateMatrix();
          this.scene.add(crystal);
        } else if (i % 2 === 0) {
          // Swaying underwater aquatic reed/kelp tuft
          const h = 0.75 + this.rand() * 0.7;
          const kelp = new THREE.Mesh(kelpGeo, kelpMat);
          kelp.scale.set(1, h, 1);
          kelp.position.set(px, py, pz);
          this.scene.add(kelp);
          this.underwaterPlants.push({ mesh: kelp, phase: this.rand() * Math.PI * 2 });
        } else {
          const r = 0.35 + this.rand() * 0.4;
          const rock = new THREE.Mesh(this.unitDodecaLow, pebbleMat);
          rock.scale.set(r * 1.3, r * 0.55, r * 1.1);
          rock.position.set(px, py + 0.14, pz);
          rock.rotation.y = this.rand() * Math.PI;
          rock.matrixAutoUpdate = false;
          rock.updateMatrix();
          this.scene.add(rock);
        }
      }
    }

    // Helper: Crisp faceted low-poly cliff with intentional vertical color gradient & subtle rock strata bands!
    _addSculptedCliff(x, baseY, z, topY, radiusX, radiusZ, rotY = 0, addVines = true) {
      const h = topY - baseY;
      const group = new THREE.Group();
      group.position.set(x, baseY, z);
      group.rotation.y = rotY;

      const mat = this.rand() > 0.45 ? this.matCliffRock : this.matCliffDark;
      const rockGeo = new THREE.CylinderGeometry(0.92, 1.15, h, 10, 7);
      const rPos = rockGeo.attributes.position;
      const rCols = [];
      const seedOff = x * 0.17 + z * 0.23;

      // Crisp vertical color gradient (cool slate-blue base -> weathered mid-stone -> sunlit limestone crown!)
      const cBase = new THREE.Color(0x45586e);
      const cMid = new THREE.Color(0x63768a);
      const cCrown = new THREE.Color(0x8393a3);
      const cStrata = new THREE.Color(0x526478);
      const tmpCol = new THREE.Color();

      for (let i = 0; i < rPos.count; i++) {
        const vx = rPos.getX(i);
        const vy = rPos.getY(i);
        const vz = rPos.getZ(i);
        const hFrac = THREE.MathUtils.clamp((vy + h / 2) / h, 0, 1);
        const ang = Math.atan2(vz, vx);
        const strata = Math.sin(vy * 0.36 + seedOff) * 0.04;
        const crag = Math.sin(ang * 5 + vy * 0.09 + seedOff) * 0.055 + Math.cos(ang * 3 - vy * 0.07) * 0.04;
        const disp = 1 + strata + crag;
        rPos.setXYZ(i, vx * disp, vy, vz * disp);

        if (hFrac < 0.55) {
          tmpCol.lerpColors(cBase, cMid, hFrac / 0.55);
        } else {
          tmpCol.lerpColors(cMid, cCrown, (hFrac - 0.55) / 0.45);
        }
        // Subtle crisp geological strata color band every ~9m
        const band = Math.sin(vy * 0.65 + seedOff) > 0.55 ? 0.22 : 0.0;
        if (band > 0) tmpCol.lerp(cStrata, band);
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

      // Thick crisp overhanging green grass cap on top of cliff
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.99, 0.94, 1.35, 10), this.matGrassCap);
      cap.scale.set(radiusX * 1.04, 1, radiusZ * 1.04);
      cap.position.y = h + 0.35;
      cap.receiveShadow = true;
      group.add(cap);

      // Draping stylized cliff vines (Astro Bot Ref 1!)
      if (addVines && h > 12) {
        const vineCount = 2 + Math.floor(this.rand() * 2);
        for (let v = 0; v < vineCount; v++) {
          const ang = this.rand() * Math.PI * 2;
          const vLen = 4.5 + this.rand() * 7.5;
          const vine = new THREE.Mesh(
            new THREE.BoxGeometry(0.65, vLen, 0.35),
            this.matVine
          );
          vine.position.set(
            Math.cos(ang) * radiusX * 1.03,
            h - vLen * 0.46,
            Math.sin(ang) * radiusZ * 1.03
          );
          vine.rotation.y = -ang;
          group.add(vine);
        }
      }

      // Crown high cliff tops with batched instanced pines (reduces ~300 draw calls to 3!)
      if (topY > 24) {
        const treeCount = 1 + Math.floor(this.rand() * 2);
        const cosR = Math.cos(rotY);
        const sinR = Math.sin(rotY);
        for (let t = 0; t < treeCount; t++) {
          const lx = (this.rand() - 0.5) * radiusX * 0.9;
          const lz = (this.rand() - 0.5) * radiusZ * 0.9;
          const wx = x + lx * cosR + lz * sinR;
          const wz = z - lx * sinR + lz * cosR;
          const wy = baseY + h + 0.8;
          this._queuePineInstance(wx, wy, wz, 1.25 + this.rand() * 0.85, this.rand() * Math.PI * 2);
        }
      }

      group.updateMatrixWorld(true);
      group.traverse((obj) => {
        obj.matrixAutoUpdate = false;
      });
      this.scene.add(group);
      // Register solid cliff collider so Ada cannot clip into grotto cliff faces
      this.wallColliders.push({
        type: 'box',
        cx: x,
        cz: z,
        halfW: radiusX * 0.94,
        halfD: radiusZ * 0.94,
        rotY: rotY,
        minY: baseY,
        maxY: topY + 1.0,
      });
      return group;
    }

    _buildGrottoEnclosingCliffs() {
      // 1. MASSIVE EAST SCREENING RIDGE (x = +22..+32, z = -58..+78)
      // Rises 54–66m tall + pines to COMPLETELY hide Mount Quiet from Base Camp, Level 1, Camp 1 & Level 2!
      // Carefully leaves a clean sculpted portal ONLY at z = -44, y = 25..31.5 for the Sunburst Cleft!
      const eastRidgeSpecs = [
        // East Screening Ridge (rotY = 0 keeps inner West face cleanly at x >= 19.5 across the whole expanded Grotto!)
        [29, -4, 106, 52, 9.0, 13, 0],
        [29, -4, 90, 56, 9.0, 13, 0],
        [29, -4, 74, 60, 9.0, 13, 0],
        [29, -4, 58, 64, 9.0, 13, 0],
        [29, -4, 42, 66, 9.0, 13, 0],
        [29, -4, 26, 68, 9.0, 13, 0],
        [29, -4, 10, 70, 9.0, 13, 0],
        [29, -4, -6, 72, 9.0, 13, 0],
        [29, -4, -22, 72, 9.0, 13, 0],
        [29, -4, -38, 72, 9.0, 12, 0],
        // Framing pillars flanking the elevated Sunburst Cleft (z = -64) — exact non-rotated bounds keep z = -67..-61 100% clear!
        [30, -4, -52.8, 74, 10.5, 5.6, 0],
        [30, -4, -75.2, 74, 10.5, 5.8, 0],
        [31, -30, -90, 79, 12, 15, 0],
        // Massive solid stone bridge / ridge ABOVE the elevated Sunburst Cleft (y = 40.4 -> 74)
        [30, 40.4, -64.0, 74, 12.0, 12.0, 0],
        // Secondary outer East buttresses keeping the South-East skyline completely sealed
        [38, -8, 42, 58, 9.5, 16, 0],
        [38, -8, 10, 62, 9.5, 16, 0],
        [38, -8, -22, 64, 9.5, 16, 0],
      ];

      for (const spec of eastRidgeSpecs) {
        const [x, by, z, ty, rx, rz, forcedRot] = spec;
        const rot = forcedRot !== undefined ? forcedRot : this.rand() * Math.PI;
        const nearCleft = z < -48 && z > -80;
        this._addSculptedCliff(x, by, z, ty, rx, rz, rot, by < 0 && !nearCleft);
      }

      // Leave the western shoulder open from camp to the brook. The
      // waterfall headwall closes the view again before the first climb.
      const westSpecs = [
        [-30, -38, 109, 6, 9, 10],
        [-31, -38, 19, 4, 9, 9],
        [-29, -12, 8, 18, 9, 10],
        [-30.6, -4, -5, 42, 8.2, 10.5], // Recessed Waterfall cliff alcove so the cascade sits cleanly proud of the rock!
        [-29, -4, -20, 29, 9.0, 13],
        [-30, -4, -36, 14, 9.0, 13],
        [-30, -4, -52, 9, 9.0, 13],
        [-29, -4, -66, 17, 9.0, 12],
      ];
      for (const [x, by, z, ty, rx, rz] of westSpecs) {
        this._addSculptedCliff(x, by, z, ty, rx, rz, 0, true);
      }

      // 3. NORTH GROTTO RIM WALL (z = -77..-82, enclosing the top of Level 2 & 3)
      const northSpecs = [
        [-15, -6, -78, 23, 12, 9],
        [0, -6, -79, 15, 12, 9],
        [15, -6, -78, 42, 11, 9],
      ];
      for (const [x, by, z, ty, rx, rz] of northSpecs) {
        this._addSculptedCliff(x, by, z, ty, rx, rz, this.rand() * Math.PI, true);
      }

      // 4. SOUTH HOLLOW RIM behind Base Camp (z = 115..120)
      const southSpecs = [
        [-15, -4, 116, 8, 12, 9],
        [0, -4, 119, 11, 13, 9],
        [15, -4, 116, 21, 12, 9],
      ];
      for (const [x, by, z, ty, rx, rz] of southSpecs) {
        this._addSculptedCliff(x, by, z, ty, rx, rz, this.rand() * Math.PI, false);
      }

      // 5. Sheer Cliff Support Skirt directly beneath Cloudbreak Overlook (x = 45..74, z = -64)
      // Top sits cleanly at y = 32.2 (1.5m BELOW the 33.7m Overlook grass deck) so there is ZERO Z-fighting!
      const overlookPillar = new THREE.Mesh(
        new THREE.CylinderGeometry(14.0, 13.2, 72, 10),
        this.matCliffSolid
      );
      overlookPillar.scale.set(1.1, 1, 0.78);
      overlookPillar.position.set(58.8, -3.8, -64.0);
      overlookPillar.castShadow = false;
      overlookPillar.receiveShadow = true;
      overlookPillar.matrixAutoUpdate = false;
      overlookPillar.updateMatrix();
      this.scene.add(overlookPillar);
    }

    _buildGrottoWaterfall() {
      // Sculpted mossy rock spillway ledge emerging from the recessed West cliff at y = 25.8, z = -4.5
      const wfGroup = new THREE.Group();
      wfGroup.position.set(0, 0, -4.5);

      const spoutRock = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 6.8), this.matCliffSolid);
      spoutRock.position.set(-20.9, 24.7, 0);
      spoutRock.matrixAutoUpdate = false;
      spoutRock.updateMatrix();
      wfGroup.add(spoutRock);

      // Flanking mossy boulders framing the spillway mouth so the water looks genuinely carved into the cliff
      for (const sz of [-2.85, 2.85]) {
        const cheek = new THREE.Mesh(this.unitDodecaLow, this.matCliffSolid);
        cheek.scale.set(2.4, 2.0, 1.8);
        cheek.position.set(-19.8, 25.6, sz);
        cheek.matrixAutoUpdate = false;
        cheek.updateMatrix();
        wfGroup.add(cheek);

        const moss = new THREE.Mesh(this.unitDodecaLow, this.matGrassCap);
        moss.scale.set(2.2, 0.7, 1.7);
        moss.position.set(-19.8, 26.8, sz);
        moss.matrixAutoUpdate = false;
        moss.updateMatrix();
        wfGroup.add(moss);
      }

      // Curved 3D parabolic plunging waterfall ribbon (arches cleanly forward from x = -18.9 at top to x = -17.5 at pool — ZERO cliff clipping!)
      const segW = 14;
      const segH = 26;
      const wfGeo = new THREE.PlaneGeometry(5.0, 27.6, segW, segH);
      const pos = wfGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i); // width across z (-2.5 .. +2.5)
        const v = pos.getY(i); // height (-13.8 .. +13.8)
        const fallT = (13.8 - v) / 27.6; // 0 at top lip -> 1 at plunge pool
        // Slight outward gravity curve + gentle convex bow so the sheet has real 3D volume
        const archOut = Math.sqrt(Math.max(0, fallT)) * 1.45;
        const bow = (1 - (u / 2.5) * (u / 2.5)) * 0.28;
        const flare = 1 + fallT * 0.14;
        pos.setXYZ(i, u * flare, v, archOut + bow);
      }
      wfGeo.computeVertexNormals();

      // Crisp Wind Waker procedural vector waterfall shader matching the turquoise brook below!
      this.waterfallShaderMat = new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uTopColor: { value: new THREE.Color(0x52d4e8) },
          uDeepColor: { value: new THREE.Color(0x169cc2) },
          uFoamColor: { value: new THREE.Color(0xeefdff) },
          uFogColor: { value: this.grottoFogColor.clone() },
          uFogDensity: { value: 0.0046 },
        },
        vertexShader: `
          #include <common>
          varying vec2 vUv;
          varying float vFogDepth;
          void main() {
            vUv = uv;
            vec4 mv = viewMatrix * modelMatrix * vec4(position, 1.0);
            vFogDepth = -mv.z;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          #include <common>
          uniform float uTime;
          uniform vec3 uTopColor;
          uniform vec3 uDeepColor;
          uniform vec3 uFoamColor;
          uniform vec3 uFogColor;
          uniform float uFogDensity;
          varying vec2 vUv;
          varying float vFogDepth;

          void main() {
            // vUv.y = 1.0 at top lip, 0.0 at plunge pool
            float t = uTime * 2.3;
            float x = vUv.x;
            float y = vUv.y;

            // Flowing vertical turquoise water bands
            float streamA = sin(x * 22.0 + sin(y * 8.0 + t * 0.8) * 0.8);
            float streamB = sin(x * 38.0 - 1.2) * cos(y * 16.0 + t * 2.1);
            vec3 col = mix(uDeepColor, uTopColor, smoothstep(-0.4, 0.5, streamA * 0.6 + y * 0.4));

            // Crisp rushing white foam ribbons plunging downward
            float streak1 = smoothstep(0.55, 0.72, sin(x * 19.0 + 0.5) * sin(y * 11.0 + t * 1.9));
            float streak2 = smoothstep(0.62, 0.78, sin(x * 31.0 - 0.7) * cos(y * 15.0 + t * 2.5));
            float edgeFoam = smoothstep(0.36, 0.49, abs(x - 0.5));
            float lipFoam = smoothstep(0.88, 0.99, y + sin(x * 26.0 + t) * 0.025);
            float plungeFoam = smoothstep(0.14, 0.0, y + sin(x * 20.0 - t * 1.6) * 0.03);

            float foam = clamp(streak1 * 0.65 + streak2 * 0.55 + edgeFoam * 0.5 + lipFoam * 0.9 + plungeFoam * 0.95, 0.0, 1.0);
            col = mix(col, uFoamColor, foam);

            // Soft feathered side edges so the cascade never looks like a hard cutout rectangle
            float sideMask = smoothstep(0.0, 0.08, x) * smoothstep(1.0, 0.92, x);
            float alpha = clamp((0.8 + foam * 0.18) * sideMask, 0.0, 0.96);

            float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
            col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

            gl_FragColor = vec4(col, alpha);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
          }
        `,
      });

      const waterMain = new THREE.Mesh(wfGeo, this.waterfallShaderMat);
      waterMain.position.set(-18.9, 12.1, 0);
      waterMain.rotation.y = Math.PI / 2;
      waterMain.matrixAutoUpdate = false;
      waterMain.updateMatrix();
      wfGroup.add(waterMain);
      this.scene.add(wfGroup);

      // Churning sunlit mist puffs right at the plunge pool base (x = -17.4)
      const mistMat = new THREE.MeshBasicMaterial({
        color: 0xf4feff,
        transparent: true,
        opacity: 0.68,
      });
      for (let i = 0; i < 8; i++) {
        const puff = new THREE.Mesh(this.unitCloudGeo, mistMat);
        const r = 1.0 + this.rand() * 0.65;
        puff.scale.setScalar(r);
        const basePos = new THREE.Vector3(-17.4 + (this.rand() - 0.5) * 1.5, -0.75, -4.5 + (this.rand() - 0.5) * 4.8);
        puff.position.copy(basePos);
        this.scene.add(puff);
        this.waterfallMist.push({ mesh: puff, basePos, baseScale: r, phase: i * 1.1 });
      }
    }

    // Queue a static pine tree into InstancedMesh transform arrays (0 draw calls per tree!)
    _queuePineInstance(x, y, z, scale = 1, rotY = 0) {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
      const pos = new THREE.Vector3();
      const scl = new THREE.Vector3();

      // Trunk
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

      // Queue a static green broadleaf tree into InstancedMesh transform arrays (cuts ~180 draw calls -> 5!)
    _queueBroadleafInstance(x, y, z, scale = 1, rotY = 0) {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      const pos = new THREE.Vector3();
      const scl = new THREE.Vector3();

      // Trunk
      pos.set(x, y + 1.4 * scale, z);
      scl.set(0.3 * scale, 2.8 * scale, 0.3 * scale);
      m.compose(pos, q, scl);
      this._broadleafTrunkMatrices.push(m.clone());

      // Soft ground contact shadow decal rooting the tree trunk cleanly into the turf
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
        if (i === 0) {
          this._broadleafCanopyCastA.push(m.clone());
        } else if (i % 3 === 0) {
          this._broadleafCanopyA.push(m.clone());
        } else if (i % 3 === 1) {
          this._broadleafCanopyB.push(m.clone());
        } else {
          this._broadleafCanopyC.push(m.clone());
        }
      }
    }

    _flushStaticInstances() {
      const makeInst = (geo, mat, matrices, castShadow = false) => {
        if (!matrices.length) return;
        const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
        for (let i = 0; i < matrices.length; i++) {
          inst.setMatrixAt(i, matrices[i]);
        }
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
        for (let i = 0; i < this._treeShadowMatrices.length; i++) {
          shInst.setMatrixAt(i, this._treeShadowMatrices[i]);
        }
        shInst.instanceMatrix.needsUpdate = true;
        shInst.matrixAutoUpdate = false;
        shInst.updateMatrix();
        this.scene.add(shInst);
      }
    }

    // Stylized Broadleaf Tree using shared unit geometries (Ref 6 style)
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
        const m = canopyMats[i % canopyMats.length];
        const puff = new THREE.Mesh(this.unitDodeca, m);
        puff.position.set(px, py, pz);
        puff.scale.set(r * 1.08, r * sy, r * 1.05);
        puff.castShadow = i === 0; // Main canopy casts clean shadow; sub-puffs skip redundant shadow pass!
        puff.receiveShadow = true;
        group.add(puff);
      }

      group.scale.setScalar(scale);
      return group;
    }

    // Stylized Multi-Tiered Alpine Pine
    createPineTree(scale = 1) {
      const group = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.25, 1.8, 6), this.matBark);
      trunk.position.y = 0.9;
      trunk.castShadow = true;
      group.add(trunk);

      const mat = this.rand() > 0.5 ? this.matPineA : this.matPineB;
      const tiers = [
        { y: 2.2, r: 1.38, h: 2.0 },
        { y: 3.45, r: 1.06, h: 1.8 },
        { y: 4.55, r: 0.72, h: 1.5 },
        { y: 5.45, r: 0.4, h: 1.15 },
      ];
      for (const t of tiers) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 7), mat);
        cone.position.y = t.y;
        cone.castShadow = true;
        cone.receiveShadow = true;
        group.add(cone);
      }
      group.scale.setScalar(scale);
      return group;
    }

    // Oversized stylized wildflower cluster (Ref 6!)
    createFlowerCluster(colorHex = 0xef6c84, scale = 1) {
      const group = new THREE.Group();
      const rampSoft = this.textures ? this.textures.toonRampSoft : null;
      const matPetal = new THREE.MeshToonMaterial({ color: colorHex, gradientMap: rampSoft });
      const matCenter = new THREE.MeshToonMaterial({ color: 0xfad255, gradientMap: rampSoft });
      const matStem = new THREE.MeshToonMaterial({ color: 0x3e9445, gradientMap: rampSoft });

      const count = 3;
      for (let i = 0; i < count; i++) {
        const fg = new THREE.Group();
        const h = 0.35 + i * 0.14;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, h, 5), matStem);
        stem.position.y = h / 2;
        fg.add(stem);

        const head = new THREE.Group();
        head.position.y = h;
        head.rotation.x = 0.22;
        const center = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), matCenter);
        head.add(center);
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          const petal = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 5), matPetal);
          petal.scale.set(1.1, 0.35, 0.8);
          petal.position.set(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12);
          head.add(petal);
        }
        fg.add(head);
        fg.position.set((i - 1) * 0.28, 0, (i % 2 === 0 ? 0.14 : -0.14));
        fg.rotation.z = (i - 1) * 0.14;
        group.add(fg);
      }
      group.scale.setScalar(scale);
      return group;
    }

    // Mark the existing travel limit with a low split rail. Follow the
    // meadow slope so the open edge reads clearly from either direction.
    _buildValleyRail() {
      const count = 21;
      const rail = new THREE.InstancedMesh(new THREE.BoxGeometry(), this.matBark, count * 2 + 1);
      const piece = new THREE.Object3D();
      const x = -19.6;
      let lastY;
      for (let i = 0; i <= count; i++) {
        const z = 20 + i * 4;
        const y = this.getGrottoGroundHeight(x, z);
        piece.position.set(x, y + 0.38, z);
        piece.rotation.x = 0;
        piece.scale.set(0.19, 1.26, 0.19);
        piece.updateMatrix();
        rail.setMatrixAt(i * 2, piece.matrix);
        if (i > 0) {
          piece.position.set(x, (lastY + y) / 2 + 0.74, z - 2);
          piece.rotation.x = Math.atan2(lastY - y, 4);
          piece.scale.set(0.14, 0.16, Math.hypot(y - lastY, 4));
          piece.updateMatrix();
          rail.setMatrixAt(i * 2 - 1, piece.matrix);
        }
        lastY = y;
      }
      rail.castShadow = rail.receiveShadow = true;
      this.scene.add(rail);
    }

    _buildGrottoPerimeterFoliage() {
      // 1. Lush Broadleaf Trees ringing Base Camp & the Grotto walls (high surrounding density, clean center!)
      const treeRingSpots = [
        // Surrounding Base Camp meadow perimeter (z = 94)
        [-15.5, 102, 1.35], [-16.2, 94, 1.25], [-18.0, 89, 0.9],
        [15.5, 102, 1.3], [16.2, 93, 1.2], [14.8, 84, 1.2],
        [-9.2, 109, 1.4], [0.5, 111, 1.45], [9.8, 108, 1.35],
        // Lush forest canopy framing the long 40m winding trail from Base Camp to the Brook!
        [9.5, 75, 1.25],
        [-17.6, 70, 0.95], [7.8, 65, 1.3],
        [6.8, 56, 1.25],
        [-16.4, 42, 1.15], [10.2, 46, 1.3],
        // Grotto brook flanks
        [-14.8, 34, 1.35], [-15.5, 22, 1.25],
        [15.2, 34, 1.3], [16.2, 22, 1.35], [16.5, 8, 1.3],
        [16.2, -10, 1.35], [16.2, -28, 1.4],
        // Ravine floor trees rising beneath Level 2
        [-18.8, -32, 1.35], [15.5, -48, 1.4],
      ];

      for (const [tx, tz, sc] of treeRingSpots) {
        const y = this.getGrottoGroundHeight(tx, tz);
        if (y === null || y < -3.2) continue;
        this._queueBroadleafInstance(tx, y - 0.15, tz, sc, this.rand() * Math.PI * 2);
        // Solid trunk collider
        this.wallColliders.push({
          type: 'cylinder',
          cx: tx,
          cz: tz,
          radius: 0.42 * sc,
          minY: y - 1.0,
          maxY: y + 4.5 * sc,
        });
      }

      // 2. Perimeter Boulders & Ferns batched into InstancedMeshes (cuts ~48 draw calls to 2!)
      const mInst = new THREE.Matrix4();
      const qInst = new THREE.Quaternion();
      const eInst = new THREE.Euler();
      const pInst = new THREE.Vector3();
      const sInst = new THREE.Vector3();

      for (let i = 0; i < 48; i++) {
        const z = -62 + this.rand() * 168;
        const side = this.rand() > 0.5 ? 1 : -1;
        const x = side * (13.0 + this.rand() * 6.5);
        if (Math.hypot(x, z - 94) < 13.0) continue; // Keep Base Camp clean
        const y = this.getGrottoGroundHeight(x, z);
        if (y === null || y < -2.4) continue;

        const r = 0.65 + this.rand() * 1.1;
        if (x < -12 && z > 46 && z < 66) continue;
        const isBush = i % 3 === 0;
        pInst.set(x, y + r * 0.32, z);
        eInst.set(this.rand(), this.rand() * 3, this.rand());
        qInst.setFromEuler(eInst);
        sInst.set(r * 1.2, r * 0.72, r * 1.05);
        mInst.compose(pInst, qInst, sInst);

        if (isBush) {
          this._bushMatrices.push(mInst.clone());
        } else {
          this._boulderMatrices.push(mInst.clone());
          this.wallColliders.push({
            type: 'cylinder',
            cx: x,
            cz: z,
            radius: r * 1.05,
            minY: y - 0.5,
            maxY: y + r * 1.1,
          });
        }
      }

      // Cattails / reeds along the brook banks (shared geometries & frozen matrices!)
      const reedMat = new THREE.MeshToonMaterial({ color: 0x489440, gradientMap: this.textures ? this.textures.toonRampSoft : null });
      const tipMat = new THREE.MeshToonMaterial({ color: 0x704128, gradientMap: this.textures ? this.textures.toonRamp : null });
      const stemGeo = new THREE.CylinderGeometry(0.03, 0.04, 1.4, 5);
      const tipGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.34, 6);
      const reedCoords = [
        [-6.5, 36], [5.8, 34], [-7.2, 26], [7.8, 25], [-10.8, 17], [-13.5, 11],
      ];
      for (const [rx, rz] of reedCoords) {
        const ry = this.getGrottoGroundHeight(rx, rz);
        if (ry === null) continue;
        for (let k = 0; k < 4; k++) {
          const stem = new THREE.Mesh(stemGeo, reedMat);
          stem.position.set(rx + (this.rand() - 0.5) * 0.9, ry + 0.6, rz + (this.rand() - 0.5) * 0.9);
          stem.rotation.z = (this.rand() - 0.5) * 0.25;
          const tip = new THREE.Mesh(tipGeo, tipMat);
          tip.position.y = 0.52;
          tip.matrixAutoUpdate = false;
          tip.updateMatrix();
          stem.add(tip);
          stem.matrixAutoUpdate = false;
          stem.updateMatrix();
          this.scene.add(stem);
        }
      }
    }

    _buildGrottoSunbeams() {
      if (!this.textures || !this.textures.sunbeamTex) return;
      // Subtle diagonal morning sunbeams slanting from the East cliff rim into the Grotto & out of the Cleft!
      const beamSpecs = [
        { x: -1.5, y: 15, z: 86, w: 9.5, h: 36, rotZ: -0.44, rotY: 0.25, op: 0.13 }, // Base Camp trailhead
        { x: -3.0, y: 17, z: 33, w: 11.0, h: 42, rotZ: -0.42, rotY: 0.18, op: 0.14 }, // Turquoise brook & stones
        { x: -13.5, y: 18, z: -4, w: 10.5, h: 40, rotZ: -0.38, rotY: 0.32, op: 0.15 }, // Grotto waterfall
        { x: -1.5, y: 24, z: -22, w: 11.5, h: 38, rotZ: -0.42, rotY: 0.12, op: 0.13 }, // Camp 1 Mosslight
        { x: 44.5, y: 39, z: -64, w: 7.5, h: 18, rotZ: 0.55, rotY: Math.PI / 2, op: 0.2 }, // Sunburst Cleft exit glow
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
      // Soft golden sunlit pollen motes batched into 1 InstancedMesh (45 -> 1 draw call!)
      const count = 45;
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
          (this.rand() - 0.5) * 32,
          1.5 + this.rand() * 24,
          -42 + this.rand() * 105
        );
        this._tmpMat4.makeTranslation(origin.x, origin.y, origin.z);
        this.moteInst.setMatrixAt(i, this._tmpMat4);
        this.motes.push({ origin, phase: this.rand() * Math.PI * 2, speed: 0.4 + this.rand() * 0.6 });
      }
      this.moteInst.instanceMatrix.needsUpdate = true;
    }

    // =========================================================================
    // THE REVEAL VISTA (East of x = +32) — Cloud Sea + Colossal Mount Quiet!
    // =========================================================================

    _buildCloudSea() {
      // Crisp sunlit Wind Waker HD sculpted clouds batched into 2 InstancedMeshes (~250 -> 2 draw calls!)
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

      // Lower billowing sea of sculpted clouds
      for (let i = 0; i < 48; i++) {
        const puffs = 3 + Math.floor(this.rand() * 3);
        const target = i % 2 === 0 ? this._cloudPuffsBright : this._cloudPuffsSoft;
        const cx = 154 + this.rand() * 190;
        const cz = -190 + this.rand() * 280;
        const cy = -16 + this.rand() * 11;
        const speed = 0.6 + this.rand() * 1.1;
        const phase = this.rand() * Math.PI * 2;
        for (let p = 0; p < puffs; p++) {
          const r = 2.5 + this.rand() * 4.5;
          target.push({
            x: cx + (p - puffs / 2) * 8.5,
            y: cy + (this.rand() - 0.5) * 3.2,
            baseZ: cz + (this.rand() - 0.5) * 7.0,
            sx: r * 1.65,
            sy: r * 0.34,
            sz: r * 1.15,
            speed,
            phase,
          });
        }
      }

      // High sculpted alpine clouds
      for (let i = 0; i < 16; i++) {
        const puffs = 3 + Math.floor(this.rand() * 2);
        const cx = 95 + this.rand() * 220;
        const cz = -170 + this.rand() * 230;
        const cy = 85 + this.rand() * 105;
        const speed = 1.0 + this.rand() * 1.2;
        const phase = this.rand() * Math.PI * 2;
        for (let p = 0; p < puffs; p++) {
          const r = 5.5 + this.rand() * 6.5;
          this._cloudPuffsBright.push({
            x: cx + (p - puffs / 2) * 7.2,
            y: cy + (this.rand() - 0.5) * 2.2,
            baseZ: cz + (this.rand() - 0.5) * 4.5,
            sx: r * 1.5,
            sy: r * 0.54,
            sz: r * 1.0,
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

    // Colossal Mount Quiet at (x = 225, z = -66) rising to y = 212m,
    // featuring a clearly readable, NATURAL ZIG-ZAGGING ascent route (NOT a simple spiral!)
    _buildRevealMountain() {
      const mx = 225;
      const mz = -66;
      const mGroup = new THREE.Group();
      mGroup.position.set(mx, -22, mz);

      // 1. Main Mountain Massif (high-resolution sculpted alpine peak with stratified rock bump & natural snowline!)
      const height = 232;
      const baseR = 92;
      const geo = new THREE.CylinderGeometry(1.4, baseR, height, 56, 52, false);
      geo.translate(0, height / 2, 0);

      const pos = geo.attributes.position;
      const colors = [];

      const cFootGreen = new THREE.Color(0x318c34);
      const cPineBelt = new THREE.Color(0x1f5534);
      const cWarmGranite = new THREE.Color(0x6e6961);
      const cSlateWall = new THREE.Color(0x4a5b6e);
      const cGlacierBlue = new THREE.Color(0x95c1e3);
      const cSummitSnow = new THREE.Color(0xf7fbff);

      const getMountainR = (yLocal, ang) => {
        const t = THREE.MathUtils.clamp(yLocal / height, 0, 1);
        const profile = Math.pow(1 - t, 1.08);
        const ridge =
          Math.sin(ang * 4 + 0.6) * 10.5 * (1 - t * 0.7) +
          Math.cos(ang * 7 - yLocal * 0.03) * 5.2 * (1 - t * 0.6) +
          Math.sin(ang * 11 + yLocal * 0.05) * 2.4 * (1 - t * 0.5) +
          Math.cos(ang * 17 - yLocal * 0.08) * 1.1 * (1 - t * 0.4);
        return Math.max(1.2, baseR * profile + ridge);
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

        const worldY = y - 22;
        const snowLineNoise = Math.sin(ang * 5 + y * 0.08) * 11 + Math.cos(ang * 3) * 7 + Math.sin(ang * 11) * 3.5;
        const alt = worldY + snowLineNoise;

        const col = new THREE.Color();
        if (alt < 26) {
          col.lerpColors(cFootGreen, cPineBelt, THREE.MathUtils.clamp((alt - 4) / 22, 0, 1));
        } else if (alt < 74) {
          col.lerpColors(cPineBelt, cWarmGranite, THREE.MathUtils.clamp((alt - 26) / 48, 0, 1));
        } else if (alt < 118) {
          col.lerpColors(cWarmGranite, cSlateWall, THREE.MathUtils.clamp((alt - 74) / 44, 0, 1));
        } else if (alt < 142) {
          col.lerpColors(cSlateWall, cGlacierBlue, THREE.MathUtils.clamp((alt - 118) / 24, 0, 1));
        } else {
          col.lerpColors(cGlacierBlue, cSummitSnow, THREE.MathUtils.clamp((alt - 142) / 22, 0, 1));
        }
        colors.push(col.r, col.g, col.b);
      }

      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const rampSoft = this.textures ? this.textures.toonRampSoft : null;
      const mountainMesh = new THREE.Mesh(
        geo,
        new THREE.MeshToonMaterial({
          vertexColors: true,
          gradientMap: rampSoft,
        })
      );
      mountainMesh.receiveShadow = true;
      mGroup.add(mountainMesh);

      // 2. Crisp Sculpted Flanking Alpine Sub-Peaks (24x18 segments + ridge displacement + Wind Waker cel-soft shading!)
      const subPeaks = [
        { x: -18, y: -18, z: -64, r: 44, h: 135, snow: true },
        { x: 14, y: -18, z: 68, r: 48, h: 148, snow: true },
        { x: -46, y: -16, z: 42, r: 34, h: 86, snow: false },
        { x: -52, y: -16, z: -36, r: 30, h: 74, snow: false },
      ];
      const cSubRock = new THREE.Color(0x5a6e82);
      const cSubFoothill = new THREE.Color(0x3a6147);
      const cSubSnow = new THREE.Color(0xf5faff);

      const subPeakMat = new THREE.MeshToonMaterial({
        vertexColors: true,
        gradientMap: rampSoft,
      });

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
            const ridge = 1 + Math.sin(ang * 5 + sp.x) * 0.14 * (1 - hFrac * 0.5) + Math.cos(ang * 9 + vy * 0.06) * 0.06;
            vx *= ridge;
            vz *= ridge;
            spPos.setXYZ(i, vx, vy, vz);
          }

          const col = new THREE.Color();
          if (sp.snow) {
            const snowNoise = Math.sin(vx * 0.14 + vz * 0.12) * 0.07;
            if (hFrac + snowNoise > 0.62) {
              col.copy(cSubSnow);
            } else if (hFrac + snowNoise > 0.48) {
              col.lerpColors(cSubRock, cSubSnow, (hFrac + snowNoise - 0.48) / 0.14);
            } else {
              col.lerpColors(cSubFoothill, cSubRock, THREE.MathUtils.clamp(hFrac / 0.35, 0, 1));
            }
          } else {
            col.lerpColors(cSubFoothill, cSubRock, THREE.MathUtils.clamp(hFrac / 0.75, 0, 1));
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

      // 3. Sea-Stack Foothill Spires rising straight out of the Cloud Sea toward Mount Quiet's base
      const approachIslands = [
        { x: 86, y: 29.5, z: -62, r: 4.5, h: 52 },
        { x: 102, y: 27.5, z: -54, r: 5.5, h: 54 },
        { x: 120, y: 28.5, z: -59, r: 7.2, h: 58 },
        { x: 138, y: 31.0, z: -68, r: 9.5, h: 62 },
      ];
      for (const isl of approachIslands) {
        const ig = new THREE.Group();
        ig.position.set(isl.x, isl.y, isl.z);
        const rock = new THREE.Mesh(new THREE.CylinderGeometry(isl.r, isl.r * 0.42, isl.h, 8), this.matCliffSolid);
        rock.position.y = -isl.h / 2;
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(isl.r * 1.05, isl.r * 0.98, 0.9, 7), this.matGrassCap);
        cap.position.y = -0.35;
        ig.add(rock, cap);
        // Tiny pink blossom landmark on each approach island so the eye follows Phase 2's entry!
        const marker = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 0), this.matBlossom);
        marker.position.set(0, 1.0, 0);
        ig.add(marker);
        ig.updateMatrixWorld(true);
        ig.traverse((o) => { o.matrixAutoUpdate = false; });
        this.revealVistaGroup.add(ig);
      }

      // 4. THE VISIBLE NATURAL ZIG-ZAGGING ASCENT ROUTE etched across the West face of Mount Quiet!
      // Carefully follows the mountain's surface at each (y, angle) switching organically back and forth!
      // Angles near Math.PI face directly West toward Cloudbreak Overlook!
      const routeWaypoints = [
        // Phase 2 Foothills -> First Cliff Switchback (moving North-Up)
        { y: 28, ang: Math.PI - 0.12, camp: false },
        { y: 38, ang: Math.PI + 0.28, camp: true, label: 'Camp A' },
        // Switchback South-Up across sunlit granite terraces
        { y: 52, ang: Math.PI + 0.04, camp: false },
        { y: 64, ang: Math.PI - 0.34, camp: false },
        { y: 76, ang: Math.PI - 0.46, camp: true, label: 'Camp B' },
        // Dramatic wooden bridge traverse back North-Up!
        { y: 92, ang: Math.PI - 0.06, camp: false, bridge: true },
        { y: 106, ang: Math.PI + 0.38, camp: false },
        { y: 120, ang: Math.PI + 0.44, camp: true, label: 'Camp C' },
        // Phase 3 Upper Alpine Snow Switchbacks (hardest near summit!)
        { y: 138, ang: Math.PI + 0.08, camp: false },
        { y: 154, ang: Math.PI - 0.32, camp: false },
        { y: 168, ang: Math.PI - 0.16, camp: true, label: 'High Camp' },
        { y: 186, ang: Math.PI + 0.22, camp: false },
        { y: 202, ang: Math.PI - 0.04, camp: false },
        { y: 211, ang: Math.PI, camp: false, summit: true },
      ];

      const matPathLedge = new THREE.MeshToonMaterial({ color: 0xebdcc0, gradientMap: this.textures ? this.textures.toonRamp : null });
      const matBridgeWood = new THREE.MeshToonMaterial({ color: 0xab6e3f, gradientMap: this.textures ? this.textures.toonRamp : null });
      const matBeaconFire = new THREE.MeshBasicMaterial({ color: 0xffb347 });
      const matFlagCoral = new THREE.MeshBasicMaterial({ color: 0xf25c6e, side: THREE.DoubleSide });
      const matTrailLine = new THREE.MeshBasicMaterial({ color: 0xf28766, transparent: true, opacity: 0.82 });

      const worldPts = routeWaypoints.map((wp) => {
        const yLocal = wp.y + 22;
        const r = wp.summit ? 0 : getMountainR(yLocal, wp.ang) + 2.6;
        return {
          ...wp,
          localPos: new THREE.Vector3(Math.cos(wp.ang) * r, yLocal, Math.sin(wp.ang) * r),
        };
      });

      // Build crisp stepping ledges, wooden bridges & subtle warm path connectors as 3 InstancedMeshes (65 -> 3 draw calls!)
      const ledgeGeo = new THREE.CylinderGeometry(2.6, 1.8, 1.3, 6);
      const trailSegGeo = new THREE.CylinderGeometry(0.45, 0.45, 1.0, 5);
      const stoneLedgeMats = [];
      const bridgeLedgeMats = [];
      const trailSegMats = [];
      const tmpMat = new THREE.Matrix4();
      const tmpQuat = new THREE.Quaternion();
      const tmpScale = new THREE.Vector3(1, 1, 1);
      const upVec = new THREE.Vector3(0, 1, 0);

      for (let i = 0; i < worldPts.length - 1; i++) {
        const a = worldPts[i].localPos;
        const b = worldPts[i + 1].localPos;
        const steps = 4;
        for (let s = 0; s < steps; s++) {
          const t = s / steps;
          const p = a.clone().lerp(b, t);
          const ang = Math.atan2(p.z, p.x);
          const surfR = getMountainR(p.y, ang) + 2.2;
          if (p.y < height - 10) {
            p.x = Math.cos(ang) * surfR;
            p.z = Math.sin(ang) * surfR;
          }
          tmpQuat.identity();
          tmpScale.set(1, 1, 1);
          tmpMat.compose(p, tmpQuat, tmpScale);
          if (worldPts[i].bridge) bridgeLedgeMats.push(tmpMat.clone());
          else stoneLedgeMats.push(tmpMat.clone());
        }

        const dir = b.clone().sub(a);
        const len = dir.length();
        const mid = a.clone().add(b).multiplyScalar(0.5);
        tmpQuat.setFromUnitVectors(upVec, dir.normalize());
        tmpScale.set(1, len, 1);
        tmpMat.compose(mid, tmpQuat, tmpScale);
        trailSegMats.push(tmpMat.clone());
      }

      const addMountainInst = (geo, mat, list) => {
        if (!list.length) return;
        const inst = new THREE.InstancedMesh(geo, mat, list.length);
        for (let i = 0; i < list.length; i++) inst.setMatrixAt(i, list[i]);
        inst.instanceMatrix.needsUpdate = true;
        inst.matrixAutoUpdate = false;
        inst.updateMatrix();
        mGroup.add(inst);
      };
      addMountainInst(ledgeGeo, matPathLedge, stoneLedgeMats);
      addMountainInst(ledgeGeo, matBridgeWood, bridgeLedgeMats);
      addMountainInst(trailSegGeo, matTrailLine, trailSegMats);

      // Build glowing distant Campsite Beacons + fluttering banners + rising smoke wisps on the mountain!
      for (const wp of worldPts) {
        if (wp.camp) {
          const shelf = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 3.2, 2.2, 7), matPathLedge);
          shelf.position.copy(wp.localPos);
          mGroup.add(shelf);

          // Tiny glowing campfire beacon visible across the chasm
          const fire = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), matBeaconFire);
          fire.position.copy(wp.localPos).add(new THREE.Vector3(0, 1.9, 0));
          mGroup.add(fire);

          // Tall alpine expedition pennant flag
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 7.5, 5), this.matBark);
          pole.position.copy(wp.localPos).add(new THREE.Vector3(-1.4, 4.5, 0));
          mGroup.add(pole);

          const flagGeo = new THREE.PlaneGeometry(4.4, 2.1);
          flagGeo.translate(2.2, 0, 0);
          const flag = new THREE.Mesh(flagGeo, matFlagCoral);
          flag.position.copy(wp.localPos).add(new THREE.Vector3(-1.4, 7.2, 0));
          mGroup.add(flag);
          this.mountainFlags.push({ mesh: flag, phase: wp.y * 0.1 });

          // Soft rising white smoke puffs
          for (let s = 0; s < 3; s++) {
            const puff = new THREE.Mesh(
              new THREE.DodecahedronGeometry(1.1, 0),
              new THREE.MeshBasicMaterial({ color: 0xfff8ed, transparent: true, opacity: 0.45 })
            );
            mGroup.add(puff);
            this.mountainCampSmoke.push({
              mesh: puff,
              origin: wp.localPos.clone().add(new THREE.Vector3(0, 2.8, 0)),
              offset: s / 3,
            });
          }
        }

        if (wp.summit) {
          // Grand Summit Flag fluttering at the very peak of Mount Quiet!
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 13.0, 6), this.matBark);
          pole.position.set(0, height + 4.5, 0);
          mGroup.add(pole);

          const flagGeo = new THREE.PlaneGeometry(8.5, 3.8);
          flagGeo.translate(4.25, 0, 0);
          const flag = new THREE.Mesh(flagGeo, matFlagCoral);
          flag.position.set(0, height + 9.2, 0);
          mGroup.add(flag);
          this.mountainFlags.push({ mesh: flag, phase: 0 });
        }
      }

      this.revealVistaGroup.add(mGroup);
      this.mountainGroup = mGroup;
      this.mountainSummitWorldPos = new THREE.Vector3(mx, 185, mz);
    }

    _buildDistantRanges() {
      // A single static basin shared by all zones. Rows follow the river so
      // both banks share vertices with the hills even through tight bends.
      const positions = [], colors = [], indices = [];
      const vertex = (x, y, z, color) => {
        positions.push(x, y, z);
        colors.push(color.r, color.g, color.b);
        return positions.length / 3 - 1;
      };
      const random = mulberry32(427);
      const { sin, cos, exp } = Math;
      const bell = t => exp(-t * t);
      const meadow = new THREE.Color(0x448049);
      const forest = new THREE.Color(0x103e39);
      const slate = new THREE.Color(0x415d78);
      const mist = new THREE.Color(0x8296bd);
      const water = new THREE.Color(0x40b5ce);
      // A second watershed below Pinehead. The same contour defines the
      // lake bed, its enclosing foothills and the treeline at the shore.
      const shore = (x, z) => Math.hypot((x + 89 + 13 * sin(z / 21)) / 43, (z - 44) / 85);
      const lakeY = -18;
      const rows = [];
      for (let j = -39; j <= 39; j++) {
        const z = j * (8 + Math.abs(j) * 0.1);
        const river = 111 + 16 * sin(z / 27) + 7 * sin(z / 12);
        const width = 3 + 1.2 * cos(z / 13) + 26 * bell((z - 48) / 32);
        const row = [];
        rows.push(row);
        for (let i = -33; i <= 33; i++) {
          const side = Math.sign(i);
          const k = Math.abs(i);
          const bank = river + side * width;
          const t = Math.max(0, k - 1) / 32;
          const x = k ? THREE.MathUtils.lerp(bank, side * 470, t * (0.54 + 0.46 * t)) : river;
          const r = Math.hypot(x, z + 30);
          const noise = sin(x / 26 + cos(z / 23)) + cos(z / 19 + x / 31);
          const relief = noise * 7 + random() * 5;
          const ridge = r + noise * 13;
          const hills = (20 + relief) * Math.min(1, (k - 1) / 3);
          const peaks = (50 + relief) * bell((ridge - 208) / 46)
            + (96 + relief * 2) * bell((ridge - 318) / 40)
            + (144 + relief * 2.5) * bell((ridge - 429) / 47);
          const foot = 28 * bell((x - 218) / 69) * bell((z + 66) / 75);
          // Keep the valley below the grotto floor and the chasm fall zone.
          const ceiling = -14 + 200 * THREE.MathUtils.smoothstep(r, 88, 195);
          let y = Math.min(ceiling, -34 + Math.max(k >= 2 ? 4 : 0, hills) + peaks + foot);
          const distance = shore(x, z);
          if (distance < 1.7) {
            const slope = THREE.MathUtils.smoothstep(distance, 0.62, 1.32);
            const bankY = lakeY - 10 + slope * (25 + relief * 0.6);
            y = THREE.MathUtils.lerp(bankY, y, THREE.MathUtils.smoothstep(distance, 1.33, 1.7));
          }
          const tint = meadow.clone().lerp(forest, 0.52 + noise * 0.2)
            .lerp(slate, THREE.MathUtils.smoothstep(y, -12, 42))
            .lerp(mist, THREE.MathUtils.smoothstep(r, 185, 455) * 0.72)
            .multiplyScalar(0.83 + random() * 0.3);
          row.push(vertex(x, k <= 1 && Math.abs(z) < 165 ? -34 : y, z, tint));
        }
      }
      for (let j = 1; j < rows.length; j++) {
        for (let i = 1; i < rows[j].length; i++) {
          const a = rows[j - 1][i - 1], b = rows[j - 1][i];
          const c = rows[j][i - 1], d = rows[j][i];
          indices.push(a, c, b, b, c, d);
          const x = positions[a * 3], z = positions[a * 3 + 2];
          // A level water surface cuts through the valley floor.
          const lake = [a, b, c, d].some(v => shore(positions[v * 3], positions[v * 3 + 2]) < 1.1);
          if (lake || (i >= 32 && i <= 35 && Math.abs(z) < 212)) {
            const start = positions.length / 3;
            for (const v of [a, b, c, d]) {
              vertex(positions[v * 3], lake ? lakeY : -32, positions[v * 3 + 2], water);
            }
            indices.push(start, start + 2, start + 1, start + 1, start + 2, start + 3);
          }
          // Cluster tiny triangular firs on the actual terrain triangles.
          if (positions[a * 3 + 1] > 24 || Math.hypot(x, z) > 230 || random() < 0.42) continue;
          for (let n = 0; n < 4; n++) {
            const u = random(), v = random() * (1 - u);
            const sample = axis => positions[a * 3 + axis] * (1 - u - v)
              + positions[b * 3 + axis] * u + positions[c * 3 + axis] * v;
            const tx = sample(0), ty = sample(1), tz = sample(2);
            if ((lake && ty < lakeY + 0.5) || ty < -31 || (tx < 33 && tx > -40 && tz > -90 && tz < 130)) continue;
            const h = 2 + random() * 4;
            const p = vertex(tx, ty + h, tz, forest);
            for (let m = 0; m < 3; m++) {
              const angle = m * Math.PI * 2 / 3;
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

    // Wildlife: Perched stylized alpine songbird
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
      // A flying bird must not leave a permanent silhouette in the static map.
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
      // Smooth atmosphere transition (zero per-frame Color allocation!)
      const revealBlend = playerPos ? THREE.MathUtils.smoothstep(playerPos.x, 30, 47) : 0;
      if (cameraUnderwater) {
        this.currentFogColor.lerp(this.underwaterFogColor, Math.min(1, dt * 10));
        this.scene.fog.color.copy(this.currentFogColor);
        this.scene.fog.density += (0.045 - this.scene.fog.density) * Math.min(1, dt * 10);
      } else {
        this._tmpFogTarget.copy(this.grottoFogColor).lerp(this.revealFogColor, revealBlend);
        this.currentFogColor.lerp(this._tmpFogTarget, Math.min(1, dt * 8));
        this.scene.fog.color.copy(this.currentFogColor);
        const targetDensity = THREE.MathUtils.lerp(0.0046, 0.00365, revealBlend);
        this.scene.fog.density += (targetDensity - this.scene.fog.density) * Math.min(1, dt * 8);
      }

      // Update crisp Wind Waker procedural vector water & waterfall shaders
      if (this.waterShaderMat) {
        this.waterShaderMat.uniforms.uTime.value = time;
        this.waterShaderMat.uniforms.uFogColor.value.copy(this.currentFogColor);
        this.waterShaderMat.uniforms.uFogDensity.value = this.scene.fog.density;
      }
      if (this.waterfallShaderMat) {
        this.waterfallShaderMat.uniforms.uTime.value = time;
        this.waterfallShaderMat.uniforms.uFogColor.value.copy(this.currentFogColor);
        this.waterfallShaderMat.uniforms.uFogDensity.value = this.scene.fog.density;
      }

      // Only skip the entire vista when it cannot contribute a pixel.
      // A player-position threshold can switch it on during a camera pan.
      if (camera) {
        camera.updateMatrixWorld();
        this._viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        this._viewFrustum.setFromProjectionMatrix(this._viewProjection);
      }
      const showVista = !camera || this._viewFrustum.intersectsBox(this._vistaBounds);
      this.revealVistaGroup.visible = showVista;

      // Skip Grotto ambient animations once Ada is out on Cloudbreak Overlook
      const inGrotto = !playerPos || playerPos.x < 46;

      if (inGrotto) {
        // Subtle atmospheric breath on Grotto morning sunbeams
        for (const sb of this.sunbeams) {
          sb.mat.opacity = sb.baseOp * (0.88 + 0.12 * Math.sin(time * 0.65 + sb.phase));
        }

        // Gentle sway on underwater aquatic plants
        for (const kp of this.underwaterPlants) {
          kp.mesh.rotation.z = Math.sin(time * 1.9 + kp.phase) * 0.22;
          kp.mesh.rotation.x = Math.cos(time * 1.4 + kp.phase) * 0.14;
        }

        // Waterfall cascade & mist animation
        for (const st of this.waterfallStrips) {
          st.mesh.position.y -= st.speed * dt;
          if (st.mesh.position.y < -12) st.mesh.position.y = 12;
        }
        for (const m of this.waterfallMist) {
          const pulse = 0.5 + 0.5 * Math.sin(time * 2.4 + m.phase);
          m.mesh.position.y = m.basePos.y + pulse * 0.65;
          m.mesh.scale.setScalar((m.baseScale || 1) * (0.85 + pulse * 0.35));
        }

        // Drifting sunlit motes (1 InstancedMesh)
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
      }

      if (showVista) {
        // Gentle cloud drift (2 InstancedMeshes instead of ~250 draw calls!)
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

        // Fluttering mountain flags
        for (const f of this.mountainFlags) {
          f.mesh.rotation.y = Math.sin(time * 3.1 + f.phase) * 0.26;
        }

        // Distant campsite smoke wisps rising gently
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

      // Songbirds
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

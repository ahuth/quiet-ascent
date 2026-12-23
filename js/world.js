// World Environment: Golden-hour sky dome, rich valley terrain, rolling foothills,
// central mountain spire, rock formations, trees, stream & perched alpine birds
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
    constructor(scene) {
      this.scene = scene;
      this.rand = mulberry32(20261223);
      this.clouds = [];
      this.birds = [];
      this.summitFlag = null;

      this._buildSkyAndLighting();
      this._buildValleyTerrain();
      this._buildCentralMountain();
      this._buildNeighboringHills();
      this._buildDistantRanges();
      this._buildTreesRocksAndDetails();
      this._buildClouds();
    }

    _buildSkyAndLighting() {
      this.scene.fog = new THREE.FogExp2(0xd8ccb8, 0.0032);

      const skyGeo = new THREE.SphereGeometry(420, 24, 16);
      const skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          topColor: { value: new THREE.Color(0x3665a1) },
          midColor: { value: new THREE.Color(0x88b0cd) },
          horizonColor: { value: new THREE.Color(0xf2d1a6) },
          bottomColor: { value: new THREE.Color(0xc2b29c) },
        },
        vertexShader: `
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 topColor;
          uniform vec3 midColor;
          uniform vec3 horizonColor;
          uniform vec3 bottomColor;
          varying vec3 vWorldPos;
          void main() {
            float h = normalize(vWorldPos).y;
            vec3 col;
            if (h >= 0.0) {
              float t1 = smoothstep(0.0, 0.24, h);
              float t2 = smoothstep(0.22, 0.78, h);
              col = mix(horizonColor, midColor, t1);
              col = mix(col, topColor, t2);
            } else {
              col = mix(horizonColor, bottomColor, smoothstep(0.0, -0.25, h));
            }
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      this.scene.add(new THREE.Mesh(skyGeo, skyMat));

      const sunMesh = new THREE.Mesh(
        new THREE.SphereGeometry(15, 16, 16),
        new THREE.MeshBasicMaterial({ color: 0xfff3d4, fog: false })
      );
      sunMesh.position.set(170, 155, -190);
      this.scene.add(sunMesh);

      const hemi = new THREE.HemisphereLight(0xd2e6ff, 0x566048, 0.74);
      this.scene.add(hemi);

      this.sunLight = new THREE.DirectionalLight(0xfff0d4, 1.08);
      this.sunLight.position.set(65, 95, -55);
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.width = 2048;
      this.sunLight.shadow.mapSize.height = 2048;
      this.sunLight.shadow.camera.near = 10;
      this.sunLight.shadow.camera.far = 280;
      const d = 72;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      this.scene.add(this.sunLight);
      this.scene.add(this.sunLight.target);

      const rim = new THREE.DirectionalLight(0x9bc2e6, 0.3);
      rim.position.set(-75, 45, 65);
      this.scene.add(rim);
    }

    // Sculpted alpine valley floor with flat trailhead clearing, rolling hills & stream/pond basin
    getValleyHeight(x, z) {
      const dist = Math.hypot(x, z);

      // Keep Base Camp meadow clearing (around x=-22, z=44) and the approach trail gently level
      const baseDist = Math.hypot(x + 22, z - 44);
      const baseFlatten = THREE.MathUtils.smoothstep(baseDist, 8, 22);

      const approachDist = Math.hypot(x + 12, z - 36);
      const approachFlatten = THREE.MathUtils.smoothstep(approachDist, 6, 18);
      const trailFlatten = Math.min(baseFlatten, approachFlatten);

      // Rolling alpine foothills & ridges
      const hills =
        Math.sin(x * 0.04 + 0.4) * Math.cos(z * 0.038 - 0.3) * 3.8 +
        Math.sin(x * 0.095 - z * 0.075) * 1.35 +
        Math.cos(x * 0.17 + z * 0.14) * 0.45;

      // Alpine pond basin to the east-south of the trailhead
      const pondDist = Math.hypot(x - 18, z - 46);
      const pondDip = pondDist < 19 ? -2.6 * Math.cos((pondDist / 19) * (Math.PI / 2)) : 0;

      // Neighboring western knoll & eastern rise
      const westHillDist = Math.hypot(x + 56, z - 34);
      const westHill = westHillDist < 34 ? 9.5 * Math.pow(Math.cos((westHillDist / 34) * (Math.PI / 2)), 1.6) : 0;

      const eastHillDist = Math.hypot(x - 52, z - 24);
      const eastHill = eastHillDist < 30 ? 7.8 * Math.pow(Math.cos((eastHillDist / 30) * (Math.PI / 2)), 1.6) : 0;

      // Outer basin rim climbs naturally into surrounding mountains
      const rimRise = dist > 78 ? Math.pow((dist - 78) * 0.17, 1.48) : 0;

      return (hills + pondDip) * trailFlatten + westHill + eastHill + rimRise - 0.12;
    }

    _buildValleyTerrain() {
      const size = 320;
      const segs = 96;
      const geo = new THREE.PlaneGeometry(size, size, segs, segs);
      geo.rotateX(-Math.PI / 2);

      const pos = geo.attributes.position;
      const colors = [];

      // Richer, deeper painterly alpine palette (avoiding pale green)
      const cPineFloor = new THREE.Color(0x3a5637);
      const cMeadow = new THREE.Color(0x4c6e3f);
      const cWarmGrass = new THREE.Color(0x637a43);
      const cDirtTrail = new THREE.Color(0x8a7456);
      const cRockSlope = new THREE.Color(0x6e6a63);
      const cShore = new THREE.Color(0x938268);

      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const y = this.getValleyHeight(x, z);
        pos.setY(i, y);

        // Distance to dirt approach path from Base Camp (-22, 44) to foothill rocks (-10, 32)
        const px = x + 22;
        const pz = z - 44;
        const tProj = THREE.MathUtils.clamp((px * 12 + pz * -12) / 288, 0, 1);
        const nearTrail = Math.hypot(px - 12 * tProj, pz + 12 * tProj);

        const col = new THREE.Color();
        const patch = 0.5 + 0.5 * Math.sin(x * 0.08 + 1.2) * Math.cos(z * 0.09 - 0.5);

        if (y < -0.55) {
          col.copy(cShore);
        } else if (nearTrail < 3.4) {
          col.lerpColors(cDirtTrail, cWarmGrass, THREE.MathUtils.smoothstep(nearTrail, 1.4, 3.4));
        } else if (y > 6.5) {
          col.lerpColors(cPineFloor, cRockSlope, THREE.MathUtils.clamp((y - 6.5) / 7.5, 0, 1));
        } else {
          col.lerpColors(cPineFloor, cMeadow, patch);
          if (patch > 0.65) {
            col.lerp(cWarmGrass, (patch - 0.65) * 1.4);
          }
        }
        colors.push(col.r, col.g, col.b);
      }

      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.94,
        flatShading: true,
      });
      const ground = new THREE.Mesh(geo, mat);
      ground.receiveShadow = true;
      this.scene.add(ground);

      // Turquoise alpine pond
      const pondGeo = new THREE.CircleGeometry(17.5, 32);
      pondGeo.rotateX(-Math.PI / 2);
      const pondMat = new THREE.MeshStandardMaterial({
        color: 0x3b7b8f,
        roughness: 0.2,
        metalness: 0.16,
        transparent: true,
        opacity: 0.9,
      });
      const pond = new THREE.Mesh(pondGeo, pondMat);
      pond.position.set(18, -0.82, 46);
      pond.receiveShadow = true;
      this.scene.add(pond);

      // Winding alpine brook feeding the pond from the mountainside
      const streamMat = new THREE.MeshStandardMaterial({
        color: 0x4b8ea3,
        roughness: 0.22,
        transparent: true,
        opacity: 0.85,
      });
      const streamPoints = [
        [2, 26], [5, 30], [9, 34], [12, 38], [15, 42],
      ];
      for (let i = 0; i < streamPoints.length - 1; i++) {
        const [x1, z1] = streamPoints[i];
        const [x2, z2] = streamPoints[i + 1];
        const mx = (x1 + x2) * 0.5;
        const mz = (z1 + z2) * 0.5;
        const len = Math.hypot(x2 - x1, z2 - z1) + 0.6;
        const ang = Math.atan2(x2 - x1, z2 - z1);
        const seg = new THREE.Mesh(new THREE.PlaneGeometry(2.2, len), streamMat);
        seg.rotation.x = -Math.PI / 2;
        seg.rotation.z = -ang;
        seg.position.set(mx, this.getValleyHeight(mx, mz) + 0.06, mz);
        this.scene.add(seg);
      }
    }

    // Central mountain core radius at elevation y (taller now to support 72m+ Campsite 3 & summit!)
    getMountainRadius(y) {
      if (y <= 0) return 24.0;
      if (y >= 158) return 0.6;
      const t = y / 158;
      return 24.0 * Math.pow(1 - t, 0.84) + 0.6;
    }

    _buildCentralMountain() {
      const height = 160;
      const radialSegs = 30;
      const heightSegs = 42;
      const geo = new THREE.CylinderGeometry(0.6, 24.5, height, radialSegs, heightSegs, false);
      geo.translate(0, height / 2 - 2, 0);

      const pos = geo.attributes.position;
      const colors = [];

      const cMoss = new THREE.Color(0x47663d);
      const cWarmRock = new THREE.Color(0x786f64);
      const cGranite = new THREE.Color(0x6b717a);
      const cHighSlate = new THREE.Color(0x58606c);
      const cSnow = new THREE.Color(0xf2f5f8);

      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i);
        const y = pos.getY(i);
        let z = pos.getZ(i);

        const angle = Math.atan2(z, x);
        const currentR = Math.hypot(x, z);
        if (currentR > 0.01) {
          const baseR = this.getMountainRadius(Math.max(0, y));
          const ridge =
            Math.sin(angle * 5 + y * 0.08) * 1.1 +
            Math.cos(angle * 9 - y * 0.13) * 0.52 +
            Math.sin(y * 0.2) * 0.42;
          const targetR = Math.max(0.45, baseR * 0.85 + ridge * (1 - Math.min(1, y / 158)));
          const scale = targetR / currentR;
          x *= scale;
          z *= scale;
          pos.setXYZ(i, x, y, z);
        }

        const noise = Math.sin(angle * 7 + y * 0.22) * 3.8;
        const alt = y + noise;
        const col = new THREE.Color();
        if (alt < 12) {
          col.lerpColors(cMoss, cWarmRock, THREE.MathUtils.clamp((alt - 1) / 11, 0, 1));
        } else if (alt < 46) {
          col.lerpColors(cWarmRock, cGranite, THREE.MathUtils.clamp((alt - 12) / 34, 0, 1));
        } else if (alt < 84) {
          col.lerpColors(cGranite, cHighSlate, THREE.MathUtils.clamp((alt - 46) / 38, 0, 1));
        } else if (alt < 102) {
          col.lerpColors(cHighSlate, cSnow, THREE.MathUtils.clamp((alt - 84) / 18, 0, 1));
        } else {
          col.copy(cSnow);
        }
        colors.push(col.r, col.g, col.b);
      }

      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.9,
        flatShading: true,
      });

      this.mountainMesh = new THREE.Mesh(geo, mat);
      this.mountainMesh.castShadow = true;
      this.mountainMesh.receiveShadow = true;
      this.scene.add(this.mountainMesh);

      this._buildUpperMountainTeasers();
    }

    _buildUpperMountainTeasers() {
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x7b828c, roughness: 0.88, flatShading: true });
      const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.85, flatShading: true });

      for (let i = 0; i < 14; i++) {
        const y = 82 + i * 5.0;
        const angle = 2.0 + i * 0.58;
        const r = this.getMountainRadius(y) * 0.92 + 1.3;
        const ledge = new THREE.Mesh(
          new THREE.CylinderGeometry(1.9 - i * 0.06, 1.3 - i * 0.05, 0.75, 7),
          y > 95 ? snowMat : rockMat
        );
        ledge.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
        ledge.castShadow = true;
        ledge.receiveShadow = true;
        this.scene.add(ledge);
      }

      const beaconPole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 5.0, 6),
        new THREE.MeshStandardMaterial({ color: 0x553b26, roughness: 0.9 })
      );
      beaconPole.position.set(0, 160, 0);
      this.scene.add(beaconPole);

      const flagGeo = new THREE.PlaneGeometry(3.0, 1.5, 4, 1);
      flagGeo.translate(1.5, 0, 0);
      this.summitFlag = new THREE.Mesh(
        flagGeo,
        new THREE.MeshStandardMaterial({ color: 0xd94b3d, side: THREE.DoubleSide, roughness: 0.6 })
      );
      this.summitFlag.position.set(0, 161.8, 0);
      this.scene.add(this.summitFlag);
    }

    _buildNeighboringHills() {
      // Sculpted rocky crags & secondary foothills framing the valley
      const cragMat = new THREE.MeshStandardMaterial({ color: 0x6c6861, roughness: 0.9, flatShading: true });
      const crags = [
        { x: -46, z: 12, r: 12, h: 18 },
        { x: 48, z: -18, r: 14, h: 24 },
        { x: -38, z: -48, r: 16, h: 28 },
        { x: 34, z: 62, r: 11, h: 13 },
      ];
      for (const c of crags) {
        const y = this.getValleyHeight(c.x, c.z);
        const mesh = new THREE.Mesh(new THREE.ConeGeometry(c.r, c.h, 7), cragMat);
        mesh.position.set(c.x, y + c.h * 0.42 - 1.5, c.z);
        mesh.rotation.y = this.rand() * Math.PI;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.scene.add(mesh);
      }
    }

    _buildDistantRanges() {
      const peakCount = 26;
      for (let i = 0; i < peakCount; i++) {
        const angle = (i / peakCount) * Math.PI * 2 + (this.rand() - 0.5) * 0.18;
        const dist = 160 + this.rand() * 85;
        const height = 50 + this.rand() * 88;
        const radius = 28 + this.rand() * 32;

        const geo = new THREE.ConeGeometry(radius, height, 6 + Math.floor(this.rand() * 3));
        const snowCap = height > 88;
        const mat = new THREE.MeshStandardMaterial({
          color: snowCap ? 0x7b8ea3 : 0x627484,
          roughness: 0.95,
          flatShading: true,
        });
        const peak = new THREE.Mesh(geo, mat);
        peak.position.set(Math.cos(angle) * dist, height * 0.42 - 4, Math.sin(angle) * dist);
        peak.rotation.y = this.rand() * Math.PI;
        this.scene.add(peak);
      }
    }

    _createPineTree(scale = 1, tall = false) {
      const group = new THREE.Group();
      const trunkH = tall ? 2.0 : 1.3;
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.22, trunkH, 6),
        new THREE.MeshStandardMaterial({ color: 0x523724, roughness: 0.92 })
      );
      trunk.position.y = trunkH / 2;
      trunk.castShadow = true;
      group.add(trunk);

      const palette = [0x294b36, 0x32583d, 0x244231, 0x3b613f];
      const mat = new THREE.MeshStandardMaterial({
        color: palette[Math.floor(this.rand() * palette.length)],
        roughness: 0.9,
        flatShading: true,
      });

      const tiers = tall
        ? [
            { y: 2.2, r: 1.05, h: 1.9 },
            { y: 3.4, r: 0.85, h: 1.7 },
            { y: 4.5, r: 0.62, h: 1.5 },
            { y: 5.4, r: 0.4, h: 1.2 },
          ]
        : [
            { y: 1.7, r: 1.25, h: 1.7 },
            { y: 2.75, r: 0.95, h: 1.5 },
            { y: 3.65, r: 0.62, h: 1.25 },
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

    _createBoulderCluster(scale = 1) {
      const group = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: 0x736e66, roughness: 0.9, flatShading: true });
      const mossMat = new THREE.MeshStandardMaterial({ color: 0x4c6e3f, roughness: 0.92, flatShading: true });

      const count = 2 + Math.floor(this.rand() * 3);
      for (let i = 0; i < count; i++) {
        const r = (0.45 + this.rand() * 0.75) * scale;
        const b = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), i === 0 ? mat : this.rand() > 0.4 ? mat : mossMat);
        b.scale.set(1.1 + this.rand() * 0.4, 0.65 + this.rand() * 0.4, 0.9 + this.rand() * 0.4);
        b.position.set((this.rand() - 0.5) * 1.4 * scale, r * 0.4, (this.rand() - 0.5) * 1.4 * scale);
        b.rotation.set(this.rand() * 2, this.rand() * 3, this.rand() * 2);
        b.castShadow = true;
        b.receiveShadow = true;
        group.add(b);
      }
      return group;
    }

    _buildTreesRocksAndDetails() {
      // 1. Lush forest & meadow trees across the valley and foothills
      for (let i = 0; i < 145; i++) {
        const angle = this.rand() * Math.PI * 2;
        const dist = 28 + this.rand() * 82;
        const x = Math.cos(angle) * dist;
        const z = Math.sin(angle) * dist;

        // Keep Base Camp clearing, approach path, and pond clear
        if (Math.hypot(x + 22, z - 44) < 9.5) continue;
        if (Math.hypot(x + 12, z - 36) < 7.5) continue;
        if (Math.hypot(x - 18, z - 46) < 18.5) continue;

        const y = this.getValleyHeight(x, z);
        if (y < -0.55) continue;

        const tree = this._createPineTree(0.75 + this.rand() * 1.05, this.rand() > 0.45);
        tree.position.set(x, y - 0.12, z);
        tree.rotation.y = this.rand() * Math.PI * 2;
        this.scene.add(tree);
      }

      // 2. Sculpted rock formations & boulder outcrops in the valley
      for (let i = 0; i < 42; i++) {
        const angle = this.rand() * Math.PI * 2;
        const dist = 26 + this.rand() * 68;
        const x = Math.cos(angle) * dist;
        const z = Math.sin(angle) * dist;
        if (Math.hypot(x + 22, z - 44) < 8) continue;
        if (Math.hypot(x - 18, z - 46) < 16) continue;
        const y = this.getValleyHeight(x, z);
        if (y < -0.7) continue;

        const cluster = this._createBoulderCluster(0.75 + this.rand() * 1.35);
        cluster.position.set(x, y - 0.1, z);
        this.scene.add(cluster);

        // Occasionally perch a little alpine bird on a scenic valley boulder!
        if (i < 6 && dist < 58) {
          this.spawnBird(new THREE.Vector3(x, y + 0.95, z));
        }
      }

      // 3. Low mossy shrubs & wildflower patches near Base Camp and meadows
      const shrubMat = new THREE.MeshStandardMaterial({ color: 0x3e6238, roughness: 0.92, flatShading: true });
      for (let i = 0; i < 38; i++) {
        const x = -22 + (this.rand() - 0.5) * 48;
        const z = 40 + (this.rand() - 0.5) * 38;
        if (Math.hypot(x + 22, z - 44) < 6.5) continue;
        if (Math.hypot(x - 18, z - 46) < 17) continue;
        const y = this.getValleyHeight(x, z);
        if (y < -0.5) continue;
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45 + this.rand() * 0.35, 0), shrubMat);
        bush.scale.set(1.2, 0.72, 1.1);
        bush.position.set(x, y + 0.2, z);
        bush.castShadow = true;
        this.scene.add(bush);
      }

      const flowerColors = [0xf7d060, 0xfff5e4, 0xd884a4, 0x8bb8e8, 0xe89054];
      const stemGeo = new THREE.SphereGeometry(0.13, 5, 5);
      for (let i = 0; i < 65; i++) {
        const x = -18 + (this.rand() - 0.5) * 34;
        const z = 42 + (this.rand() - 0.5) * 26;
        const y = this.getValleyHeight(x, z);
        if (y < -0.4) continue;
        const f = new THREE.Mesh(
          stemGeo,
          new THREE.MeshStandardMaterial({
            color: flowerColors[Math.floor(this.rand() * flowerColors.length)],
            roughness: 0.8,
          })
        );
        f.position.set(x, y + 0.1, z);
        this.scene.add(f);
      }
    }

    // Wildlife: Spawn a perched alpine songbird that chirps and flies away when Ada approaches
    spawnBird(perchPos) {
      const group = new THREE.Group();
      group.position.copy(perchPos);

      const bodyColors = [0x4c7ea8, 0xc86448, 0xd8a846, 0x5c8578];
      const bodyCol = bodyColors[this.birds.length % bodyColors.length];
      const matBody = new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.75 });
      const matBelly = new THREE.MeshStandardMaterial({ color: 0xf4ece0, roughness: 0.8 });
      const matBeak = new THREE.MeshStandardMaterial({ color: 0xe8a838, roughness: 0.5 });

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 7), matBody);
      body.scale.set(0.88, 0.85, 1.3);
      body.position.y = 0.13;
      body.castShadow = true;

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
        state: 'perched', // 'perched' | 'flying' | 'gone'
        vel: new THREE.Vector3(),
        flyTimer: 0,
        chirpTimer: 1.5 + this.rand() * 5.0,
        hopPhase: this.rand() * Math.PI * 2,
      });
    }

    _buildClouds() {
      const cloudMat = new THREE.MeshStandardMaterial({
        color: 0xfffaf2,
        roughness: 0.95,
        transparent: true,
        opacity: 0.86,
        flatShading: true,
      });

      for (let i = 0; i < 18; i++) {
        const group = new THREE.Group();
        const puffs = 3 + Math.floor(this.rand() * 3);
        for (let p = 0; p < puffs; p++) {
          const r = 3.4 + this.rand() * 3.8;
          const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), cloudMat);
          mesh.position.set((p - puffs / 2) * 3.8, (this.rand() - 0.5) * 1.6, (this.rand() - 0.5) * 2.5);
          mesh.scale.set(1.25, 0.58, 0.9);
          group.add(mesh);
        }
        const orbitAngle = this.rand() * Math.PI * 2;
        const orbitRadius = 56 + this.rand() * 82;
        const y = 58 + this.rand() * 78;
        group.position.set(Math.cos(orbitAngle) * orbitRadius, y, Math.sin(orbitAngle) * orbitRadius);
        this.scene.add(group);
        this.clouds.push({
          mesh: group,
          angle: orbitAngle,
          radius: orbitRadius,
          speed: 0.008 + this.rand() * 0.012,
        });
      }
    }

    update(dt, time, playerPos, sound) {
      for (const c of this.clouds) {
        c.angle += c.speed * dt;
        c.mesh.position.x = Math.cos(c.angle) * c.radius;
        c.mesh.position.z = Math.sin(c.angle) * c.radius;
      }

      if (this.summitFlag) {
        this.summitFlag.rotation.y = Math.sin(time * 2.6) * 0.25;
      }

      // Update perched & startled alpine birds
      for (const b of this.birds) {
        if (b.state === 'perched') {
          // Gentle head/body bob and occasional tiny hop
          const bob = Math.max(0, Math.sin(time * 3.2 + b.hopPhase)) * 0.04;
          b.group.position.y = b.perchPos.y + bob;
          b.wingL.rotation.z = 0.25;
          b.wingR.rotation.z = -0.25;

          if (playerPos) {
            const dist = b.group.position.distanceTo(playerPos);
            // Soft ambient chirp when Ada is reasonably close
            b.chirpTimer -= dt;
            if (b.chirpTimer <= 0 && dist < 24) {
              if (sound) sound.playBirdChirp(Math.max(0.02, 0.075 * (1 - dist / 26)));
              b.chirpTimer = 4.5 + Math.random() * 6.5;
              b.group.rotation.y += (Math.random() - 0.5) * 1.2;
            }

            // Startle and fly away when Ada approaches closely!
            if (dist < 4.3) {
              b.state = 'flying';
              b.flyTimer = 0;
              const away = b.group.position.clone().sub(playerPos);
              away.y = 0;
              if (away.lengthSq() < 0.01) away.set(1, 0, 0);
              away.normalize();
              b.vel.set(away.x * 7.5 + (Math.random() - 0.5) * 2.5, 4.6, away.z * 7.5 + (Math.random() - 0.5) * 2.5);
              b.group.rotation.y = Math.atan2(b.vel.x, b.vel.z);
              if (sound) sound.playBirdFlutter();
            }
          }
        } else if (b.state === 'flying') {
          b.flyTimer += dt;
          // Graceful banking curve upward into the sky
          const bankAngle = 0.45 * dt;
          const vx = b.vel.x * Math.cos(bankAngle) - b.vel.z * Math.sin(bankAngle);
          const vz = b.vel.x * Math.sin(bankAngle) + b.vel.z * Math.cos(bankAngle);
          b.vel.x = vx;
          b.vel.z = vz;
          b.vel.y = Math.min(6.2, b.vel.y + 0.6 * dt);

          b.group.position.addScaledVector(b.vel, dt);
          b.group.rotation.y = Math.atan2(b.vel.x, b.vel.z);

          // Rapid joyful wing flapping
          const flap = Math.sin(b.flyTimer * 26) * 0.9;
          b.wingL.rotation.z = flap;
          b.wingR.rotation.z = -flap;

          if (b.flyTimer > 5.5) {
            b.state = 'gone';
            b.group.visible = false;
          }
        } else if (b.state === 'gone' && playerPos) {
          // Quietly return to perch once Ada has moved far away
          if (playerPos.distanceTo(b.perchPos) > 26) {
            b.state = 'perched';
            b.group.position.copy(b.perchPos);
            b.group.visible = true;
            b.chirpTimer = 3.0 + Math.random() * 4.0;
          }
        }
      }

      if (playerPos && this.sunLight) {
        this.sunLight.position.set(playerPos.x + 55, playerPos.y + 75, playerPos.z - 45);
        this.sunLight.target.position.copy(playerPos);
        this.sunLight.target.updateMatrixWorld();
      }
    }
  }

  window.QuietAscent.MountainWorld = MountainWorld;
})();

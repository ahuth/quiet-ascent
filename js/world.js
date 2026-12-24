// World Environment: Golden-hour sky, deep-green forested canyon enclosing the approach,
// dense pines, boulders, shrubs, stream, mountain spire & perched alpine birds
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
      this.rand = mulberry32(20261224);
      this.clouds = [];
      this.birds = [];
      this.summitFlag = null;

      this._buildSkyAndLighting();
      this._buildValleyAndCanyonTerrain();
      this._buildCentralMountain();
      this._buildCanyonCliffs();
      this._buildDistantRanges();
      this._buildDenseForestAndRocks();
      this._buildClouds();
    }

    _buildSkyAndLighting() {
      // Lighter fog density so dark forest greens stay rich and deep instead of washing out
      this.scene.fog = new THREE.FogExp2(0xc4bfb2, 0.0021);

      const skyGeo = new THREE.SphereGeometry(460, 24, 16);
      const skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          topColor: { value: new THREE.Color(0x2e5b94) },
          midColor: { value: new THREE.Color(0x7ca6c7) },
          horizonColor: { value: new THREE.Color(0xeecaa0) },
          bottomColor: { value: new THREE.Color(0x9e9586) },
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
        new THREE.MeshBasicMaterial({ color: 0xfff1cf, fog: false })
      );
      sunMesh.position.set(170, 155, -190);
      this.scene.add(sunMesh);

      const hemi = new THREE.HemisphereLight(0xc2dbf5, 0x2c3b28, 0.65);
      this.scene.add(hemi);

      this.sunLight = new THREE.DirectionalLight(0xffecc9, 1.02);
      this.sunLight.position.set(65, 95, -55);
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.width = 2048;
      this.sunLight.shadow.mapSize.height = 2048;
      this.sunLight.shadow.camera.near = 10;
      this.sunLight.shadow.camera.far = 300;
      const d = 75;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      this.scene.add(this.sunLight);
      this.scene.add(this.sunLight.target);

      const rim = new THREE.DirectionalLight(0x88b2d8, 0.26);
      rim.position.set(-75, 45, 65);
      this.scene.add(rim);
    }

    // Terrain height: forested canyon corridor from Base Camp (0, 92) toward the mountain (0, 0),
    // with rising canyon walls on both sides (|x| > 13) until it opens up near z < 28!
    getValleyHeight(x, z) {
      // Base Camp clearing at (0, 92)
      const baseDist = Math.hypot(x, z - 92);
      const baseFlatten = THREE.MathUtils.smoothstep(baseDist, 6, 16);

      // Canyon walls flanking the approach corridor (z from 30 to 112)
      let canyonRise = 0;
      if (z > 24 && z < 118) {
        const zEnv =
          THREE.MathUtils.smoothstep(z, 24, 42) *
          (1 - THREE.MathUtils.smoothstep(z, 98, 118));
        // Canyon widens slightly as you approach the mountain
        const corridorHalfW = 12.5 + (1 - THREE.MathUtils.smoothstep(z, 34, 88)) * 5.5;
        const sideExcess = Math.max(0, Math.abs(x) - corridorHalfW);
        canyonRise = Math.min(22, Math.pow(sideExcess * 0.42, 1.42) * 3.8) * zEnv;
      }

      // Forested back ridge behind Base Camp (z > 100) so you feel enclosed in a hidden hollow
      const backRidge = z > 100 ? Math.min(18, Math.pow((z - 100) * 0.4, 1.45) * 2.5) : 0;

      // Gentle forest hills & stream depression along the canyon floor
      const streamCenter = Math.sin(z * 0.08) * 3.5;
      const streamDip =
        z > 28 && z < 96 && Math.abs(x - streamCenter) < 4.5
          ? -1.1 * Math.cos(((x - streamCenter) / 4.5) * (Math.PI / 2)) * baseFlatten
          : 0;

      const rolling =
        (Math.sin(x * 0.045 + 0.5) * Math.cos(z * 0.04 - 0.3) * 2.6 +
          Math.sin(x * 0.11 - z * 0.09) * 0.9) *
        baseFlatten;

      // Outer basin rim
      const dist = Math.hypot(x, z - 20);
      const rimRise = dist > 105 ? Math.pow((dist - 105) * 0.16, 1.45) : 0;

      return rolling + canyonRise + backRidge + streamDip + rimRise - 0.12;
    }

    _buildValleyAndCanyonTerrain() {
      const size = 340;
      const segs = 110;
      const geo = new THREE.PlaneGeometry(size, size, segs, segs);
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, 0, 28); // Center terrain so it covers z = -142 to +198

      const pos = geo.attributes.position;
      const colors = [];

      // Deep, rich evergreen & forest-floor palette (zero pale green!)
      const cDeepForest = new THREE.Color(0x1f3923);
      const cDarkMoss = new THREE.Color(0x28472a);
      const cPineNeedle = new THREE.Color(0x344a2a);
      const cEarthTrail = new THREE.Color(0x5f4d39);
      const cCanyonRock = new THREE.Color(0x59554f);
      const cStreamBed = new THREE.Color(0x4b4338);

      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const y = this.getValleyHeight(x, z);
        pos.setY(i, y);

        const patch = 0.5 + 0.5 * Math.sin(x * 0.09 + 1.1) * Math.cos(z * 0.085 - 0.6);
        const col = new THREE.Color();

        if (y < -0.55) {
          col.copy(cStreamBed);
        } else if (y > 4.2) {
          // Canyon walls transition from dark mossy pines to craggy canyon rock
          col.lerpColors(cDeepForest, cCanyonRock, THREE.MathUtils.clamp((y - 4.2) / 9.0, 0, 1));
        } else if (z > 30 && z < 96 && Math.abs(x) < 3.0) {
          // Subtle earthy forest trail down the middle of the canyon
          col.lerpColors(cEarthTrail, cDarkMoss, THREE.MathUtils.smoothstep(Math.abs(x), 0.9, 3.0));
        } else {
          col.lerpColors(cDeepForest, cDarkMoss, patch);
          if (patch > 0.62) {
            col.lerp(cPineNeedle, (patch - 0.62) * 1.1);
          }
        }
        colors.push(col.r, col.g, col.b);
      }

      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.95,
        flatShading: true,
      });
      const ground = new THREE.Mesh(geo, mat);
      ground.receiveShadow = true;
      this.scene.add(ground);

      // Winding canyon stream running along the floor from the mountain base down past Base Camp
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x2c6478,
        roughness: 0.22,
        metalness: 0.14,
        transparent: true,
        opacity: 0.88,
      });
      for (let z = 30; z < 92; z += 4) {
        const x1 = Math.sin(z * 0.08) * 3.5;
        const x2 = Math.sin((z + 4) * 0.08) * 3.5;
        const mx = (x1 + x2) * 0.5;
        const mz = z + 2;
        const len = Math.hypot(x2 - x1, 4) + 0.6;
        const ang = Math.atan2(x2 - x1, 4);
        const seg = new THREE.Mesh(new THREE.PlaneGeometry(2.6, len), waterMat);
        seg.rotation.x = -Math.PI / 2;
        seg.rotation.z = -ang;
        seg.position.set(mx, -0.58, mz);
        this.scene.add(seg);
      }
    }

    // Central mountain core at (0, 0) rising majestically at the end of the canyon!
    getMountainRadius(y) {
      if (y <= 0) return 24.5;
      if (y >= 158) return 0.6;
      const t = y / 158;
      return 24.5 * Math.pow(1 - t, 0.84) + 0.6;
    }

    _buildCentralMountain() {
      const height = 160;
      const radialSegs = 30;
      const heightSegs = 42;
      const geo = new THREE.CylinderGeometry(0.6, 25.0, height, radialSegs, heightSegs, false);
      geo.translate(0, height / 2 - 2, 0);

      const pos = geo.attributes.position;
      const colors = [];

      const cMoss = new THREE.Color(0x28472a);
      const cWarmRock = new THREE.Color(0x696259);
      const cGranite = new THREE.Color(0x5f6670);
      const cHighSlate = new THREE.Color(0x4f5763);
      const cSnow = new THREE.Color(0xedf2f7);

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
        } else if (alt < 42) {
          col.lerpColors(cWarmRock, cGranite, THREE.MathUtils.clamp((alt - 12) / 30, 0, 1));
        } else if (alt < 72) {
          col.lerpColors(cGranite, cHighSlate, THREE.MathUtils.clamp((alt - 42) / 30, 0, 1));
        } else if (alt < 90) {
          col.lerpColors(cHighSlate, cSnow, THREE.MathUtils.clamp((alt - 72) / 18, 0, 1));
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
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x707882, roughness: 0.88, flatShading: true });
      const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f5f9, roughness: 0.85, flatShading: true });

      for (let i = 0; i < 16; i++) {
        const y = 56 + i * 5.8;
        const angle = 1.6 + i * 0.56;
        const r = this.getMountainRadius(y) * 0.92 + 1.3;
        const ledge = new THREE.Mesh(
          new THREE.CylinderGeometry(1.9 - i * 0.05, 1.3 - i * 0.04, 0.75, 7),
          y > 82 ? snowMat : rockMat
        );
        ledge.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
        ledge.castShadow = true;
        ledge.receiveShadow = true;
        this.scene.add(ledge);
      }

      const beaconPole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 5.0, 6),
        new THREE.MeshStandardMaterial({ color: 0x4f3522, roughness: 0.9 })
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

    // Tall rocky canyon cliffs & crags enclosing both sides of the forest approach!
    _buildCanyonCliffs() {
      const cliffMat = new THREE.MeshStandardMaterial({ color: 0x5d5952, roughness: 0.92, flatShading: true });
      const darkRockMat = new THREE.MeshStandardMaterial({ color: 0x4d4a45, roughness: 0.94, flatShading: true });

      for (let z = 34; z <= 104; z += 10) {
        for (const side of [-1, 1]) {
          // Dramatic jagged cliff outcrops rising up along the canyon walls
          const x = side * (19 + this.rand() * 8);
          const h = 14 + this.rand() * 14;
          const r = 6 + this.rand() * 4.5;
          const y = this.getValleyHeight(x, z);
          const crag = new THREE.Mesh(
            new THREE.ConeGeometry(r, h, 6 + Math.floor(this.rand() * 2)),
            this.rand() > 0.45 ? cliffMat : darkRockMat
          );
          crag.position.set(x, y + h * 0.34 - 2.0, z + (this.rand() - 0.5) * 4);
          crag.rotation.y = this.rand() * Math.PI;
          crag.castShadow = true;
          crag.receiveShadow = true;
          this.scene.add(crag);
        }
      }
    }

    _buildDistantRanges() {
      const peakCount = 26;
      for (let i = 0; i < peakCount; i++) {
        const angle = (i / peakCount) * Math.PI * 2 + (this.rand() - 0.5) * 0.18;
        const dist = 175 + this.rand() * 85;
        const height = 55 + this.rand() * 90;
        const radius = 30 + this.rand() * 34;

        const geo = new THREE.ConeGeometry(radius, height, 6 + Math.floor(this.rand() * 3));
        const snowCap = height > 92;
        const mat = new THREE.MeshStandardMaterial({
          color: snowCap ? 0x6f8399 : 0x556778,
          roughness: 0.95,
          flatShading: true,
        });
        const peak = new THREE.Mesh(geo, mat);
        peak.position.set(Math.cos(angle) * dist, height * 0.42 - 4, Math.sin(angle) * dist + 25);
        peak.rotation.y = this.rand() * Math.PI;
        this.scene.add(peak);
      }
    }

    _createPineTree(scale = 1, tall = false) {
      const group = new THREE.Group();
      const trunkH = tall ? 2.2 : 1.4;
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.24, trunkH, 6),
        new THREE.MeshStandardMaterial({ color: 0x452d1d, roughness: 0.94 })
      );
      trunk.position.y = trunkH / 2;
      trunk.castShadow = true;
      group.add(trunk);

      // Deep, rich evergreen pine colors
      const palette = [0x1a3824, 0x204228, 0x16301f, 0x274c2c];
      const mat = new THREE.MeshStandardMaterial({
        color: palette[Math.floor(this.rand() * palette.length)],
        roughness: 0.92,
        flatShading: true,
      });

      const tiers = tall
        ? [
            { y: 2.4, r: 1.15, h: 2.1 },
            { y: 3.7, r: 0.92, h: 1.85 },
            { y: 4.9, r: 0.68, h: 1.6 },
            { y: 5.9, r: 0.42, h: 1.3 },
          ]
        : [
            { y: 1.8, r: 1.32, h: 1.8 },
            { y: 2.9, r: 1.0, h: 1.6 },
            { y: 3.85, r: 0.66, h: 1.3 },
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
      const mat = new THREE.MeshStandardMaterial({ color: 0x615d56, roughness: 0.92, flatShading: true });
      const mossMat = new THREE.MeshStandardMaterial({ color: 0x2a4a2b, roughness: 0.94, flatShading: true });

      const count = 2 + Math.floor(this.rand() * 3);
      for (let i = 0; i < count; i++) {
        const r = (0.45 + this.rand() * 0.78) * scale;
        const b = new THREE.Mesh(
          new THREE.DodecahedronGeometry(r, 0),
          i === 0 ? mat : this.rand() > 0.45 ? mat : mossMat
        );
        b.scale.set(1.15 + this.rand() * 0.4, 0.65 + this.rand() * 0.4, 0.9 + this.rand() * 0.4);
        b.position.set((this.rand() - 0.5) * 1.45 * scale, r * 0.4, (this.rand() - 0.5) * 1.45 * scale);
        b.rotation.set(this.rand() * 2, this.rand() * 3, this.rand() * 2);
        b.castShadow = true;
        b.receiveShadow = true;
        group.add(b);
      }
      return group;
    }

    _buildDenseForestAndRocks() {
      // 1. Dense evergreen pine forest lining the entire canyon corridor & cliff rims!
      for (let i = 0; i < 230; i++) {
        let x, z;
        if (i < 155) {
          // Dense canyon forest framing the approach (z = 26 to 112)
          z = 26 + this.rand() * 86;
          const side = this.rand() > 0.5 ? 1 : -1;
          x = side * (6.2 + this.rand() * 32);
        } else {
          // Outer forest encircling the mountain base
          const angle = this.rand() * Math.PI * 2;
          const dist = 29 + this.rand() * 72;
          x = Math.cos(angle) * dist;
          z = Math.sin(angle) * dist;
        }

        // Keep Base Camp clearing & main platform trail corridor clear
        if (Math.hypot(x, z - 92) < 7.2) continue;
        if (z > 24 && z < 96 && Math.abs(x) < 5.8) continue;

        const y = this.getValleyHeight(x, z);
        if (y < -0.5) continue;

        const tree = this._createPineTree(0.85 + this.rand() * 1.15, this.rand() > 0.4);
        tree.position.set(x, y - 0.18, z);
        tree.rotation.y = this.rand() * Math.PI * 2;
        this.scene.add(tree);
      }

      // 2. Dense mossy boulder clusters & rock formations along the canyon floor & walls
      for (let i = 0; i < 72; i++) {
        let x, z;
        if (i < 48) {
          z = 28 + this.rand() * 74;
          const side = this.rand() > 0.5 ? 1 : -1;
          x = side * (5.4 + this.rand() * 16);
        } else {
          const angle = this.rand() * Math.PI * 2;
          const dist = 28 + this.rand() * 58;
          x = Math.cos(angle) * dist;
          z = Math.sin(angle) * dist;
        }
        if (Math.hypot(x, z - 92) < 6.4) continue;

        const y = this.getValleyHeight(x, z);
        if (y < -0.6) continue;

        const cluster = this._createBoulderCluster(0.75 + this.rand() * 1.45);
        cluster.position.set(x, y - 0.1, z);
        this.scene.add(cluster);

        if (i < 6) {
          this.spawnBird(new THREE.Vector3(x, y + 1.05, z));
        }
      }

      // 3. Dense dark forest undergrowth: ferns, shrubs & fallen mossy logs
      const shrubPalette = [0x1d3b22, 0x264a28, 0x2f532c];
      for (let i = 0; i < 85; i++) {
        const z = 30 + this.rand() * 70;
        const side = this.rand() > 0.5 ? 1 : -1;
        const x = side * (4.8 + this.rand() * 15);
        if (Math.hypot(x, z - 92) < 5.8) continue;
        const y = this.getValleyHeight(x, z);
        if (y < -0.5) continue;

        const bush = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.48 + this.rand() * 0.42, 0),
          new THREE.MeshStandardMaterial({
            color: shrubPalette[Math.floor(this.rand() * shrubPalette.length)],
            roughness: 0.94,
            flatShading: true,
          })
        );
        bush.scale.set(1.25, 0.72, 1.15);
        bush.position.set(x, y + 0.2, z);
        bush.castShadow = true;
        this.scene.add(bush);
      }

      // Fallen mossy logs along the forest floor
      const logMat = new THREE.MeshStandardMaterial({ color: 0x4c3423, roughness: 0.95 });
      for (let i = 0; i < 12; i++) {
        const z = 34 + i * 5.2;
        const side = i % 2 === 0 ? -1 : 1;
        const x = side * (6.8 + this.rand() * 5.5);
        const y = this.getValleyHeight(x, z);
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 3.2, 6), logMat);
        log.rotation.z = Math.PI / 2;
        log.rotation.y = this.rand() * Math.PI;
        log.position.set(x, y + 0.18, z);
        log.castShadow = true;
        this.scene.add(log);
      }

      // Wildflower accents tucked into the dark moss
      const flowerColors = [0xf2c85b, 0xfff3de, 0xd47d9e, 0x82b0e0];
      const stemGeo = new THREE.SphereGeometry(0.13, 5, 5);
      for (let i = 0; i < 75; i++) {
        const z = 38 + this.rand() * 60;
        const x = (this.rand() - 0.5) * 20;
        const y = this.getValleyHeight(x, z);
        if (y < -0.4 || y > 3.5) continue;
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

    // Wildlife: Perched alpine songbird that chirps and flies away when Ada approaches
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
        state: 'perched',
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
              if (sound) sound.playBirdChirp(Math.max(0.02, 0.075 * (1 - dist / 26)));
              b.chirpTimer = 4.5 + Math.random() * 6.5;
              b.group.rotation.y += (Math.random() - 0.5) * 1.2;
            }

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
          const bankAngle = 0.45 * dt;
          const vx = b.vel.x * Math.cos(bankAngle) - b.vel.z * Math.sin(bankAngle);
          const vz = b.vel.x * Math.sin(bankAngle) + b.vel.z * Math.cos(bankAngle);
          b.vel.x = vx;
          b.vel.z = vz;
          b.vel.y = Math.min(6.2, b.vel.y + 0.6 * dt);

          b.group.position.addScaledVector(b.vel, dt);
          b.group.rotation.y = Math.atan2(b.vel.x, b.vel.z);

          const flap = Math.sin(b.flyTimer * 26) * 0.9;
          b.wingL.rotation.z = flap;
          b.wingR.rotation.z = -flap;

          if (b.flyTimer > 5.5) {
            b.state = 'gone';
            b.group.visible = false;
          }
        } else if (b.state === 'gone' && playerPos) {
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

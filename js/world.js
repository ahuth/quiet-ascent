// World Environment: Golden-hour sky dome, valley terrain, central mountain core, upper peak, trees & clouds
(function () {
  window.QuietAscent = window.QuietAscent || {};

  // Deterministic pseudo-random helper so the mountain always looks handcrafted & consistent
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
      this.summitFlag = null;

      this._buildSkyAndLighting();
      this._buildValleyTerrain();
      this._buildCentralMountain();
      this._buildDistantRanges();
      this._buildTreesAndDetails();
      this._buildClouds();
    }

    _buildSkyAndLighting() {
      // Warm atmospheric fog
      this.scene.fog = new THREE.FogExp2(0xd9cdb8, 0.0036);

      // Sky gradient dome
      const skyGeo = new THREE.SphereGeometry(380, 24, 16);
      const skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          topColor: { value: new THREE.Color(0x3b6ca8) },
          midColor: { value: new THREE.Color(0x8db3cf) },
          horizonColor: { value: new THREE.Color(0xf3d4ad) },
          bottomColor: { value: new THREE.Color(0xc8b9a3) },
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
      const sky = new THREE.Mesh(skyGeo, skyMat);
      this.scene.add(sky);

      // Warm sun disc in the sky
      const sunMesh = new THREE.Mesh(
        new THREE.SphereGeometry(14, 16, 16),
        new THREE.MeshBasicMaterial({ color: 0xfff2d2, fog: false })
      );
      sunMesh.position.set(160, 145, -180);
      this.scene.add(sunMesh);

      // Hemisphere ambient bounce
      const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x6b705c, 0.72);
      this.scene.add(hemi);

      // Golden-hour directional sun with shadow map
      this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.05);
      this.sunLight.position.set(65, 95, -55);
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.width = 2048;
      this.sunLight.shadow.mapSize.height = 2048;
      this.sunLight.shadow.camera.near = 10;
      this.sunLight.shadow.camera.far = 260;
      const d = 65;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      this.scene.add(this.sunLight);
      this.scene.add(this.sunLight.target);

      // Subtle cool rim light from opposite side for depth
      const rim = new THREE.DirectionalLight(0x9fc5e8, 0.28);
      rim.position.set(-70, 40, 60);
      this.scene.add(rim);
    }

    // Height function for the surrounding valley floor (flat clearing around Base Camp)
    getValleyHeight(x, z) {
      const dist = Math.hypot(x, z);
      // Keep Base Camp meadow (around x=0, z=28) gently flat around y = -0.1
      const baseDist = Math.hypot(x - 0, z - 28);
      const baseFlatten = THREE.MathUtils.smoothstep(baseDist, 10, 26);

      // Gentle rolling valley hills further out
      const waves =
        Math.sin(x * 0.045) * Math.cos(z * 0.045) * 2.4 +
        Math.sin(x * 0.11 + z * 0.08) * 0.8;

      // Slight alpine pond basin to the southwest
      const pondDist = Math.hypot(x + 28, z - 44);
      const pondDip = pondDist < 18 ? -2.2 * Math.cos((pondDist / 18) * (Math.PI / 2)) : 0;

      // Outer rim rises into foothills
      const rimRise = dist > 70 ? Math.pow((dist - 70) * 0.16, 1.45) : 0;

      return (waves + pondDip) * baseFlatten + rimRise - 0.15;
    }

    _buildValleyTerrain() {
      const size = 280;
      const segs = 72;
      const geo = new THREE.PlaneGeometry(size, size, segs, segs);
      geo.rotateX(-Math.PI / 2);

      const pos = geo.attributes.position;
      const colors = [];
      const cGrass = new THREE.Color(0x638552);
      const cMeadow = new THREE.Color(0x7d9960);
      const cDirt = new THREE.Color(0x9a886b);
      const cHill = new THREE.Color(0x55734b);

      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const y = this.getValleyHeight(x, z);
        pos.setY(i, y);

        const col = new THREE.Color();
        if (y < -0.7) {
          col.copy(cDirt);
        } else if (y > 4.5) {
          col.copy(cHill);
        } else {
          const t = 0.5 + 0.5 * Math.sin(x * 0.12) * Math.cos(z * 0.12);
          col.lerpColors(cGrass, cMeadow, t);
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

      // Alpine pond surface in the valley below
      const pondGeo = new THREE.CircleGeometry(16, 28);
      pondGeo.rotateX(-Math.PI / 2);
      const pondMat = new THREE.MeshStandardMaterial({
        color: 0x4f8fa3,
        roughness: 0.22,
        metalness: 0.15,
        transparent: true,
        opacity: 0.88,
      });
      const pond = new THREE.Mesh(pondGeo, pondMat);
      pond.position.set(-28, -0.75, 44);
      pond.receiveShadow = true;
      this.scene.add(pond);
    }

    // Radius of the central mountain core at a given elevation y
    getMountainRadius(y) {
      if (y <= 0) return 22.5;
      if (y >= 132) return 0.5;
      const t = y / 132;
      // Wide grounded base tapering smoothly into a majestic alpine peak
      return 22.5 * Math.pow(1 - t, 0.86) + 0.5;
    }

    _buildCentralMountain() {
      // Sculpted faceted mountain spire rising from y = -2 to y = 132
      // Platforms spiral around the outer flanks of this mountain core!
      const height = 134;
      const radialSegs = 28;
      const heightSegs = 36;
      const geo = new THREE.CylinderGeometry(0.6, 23, height, radialSegs, heightSegs, false);
      geo.translate(0, height / 2 - 2, 0);

      const pos = geo.attributes.position;
      const colors = [];

      const cMoss = new THREE.Color(0x5b7a4e);
      const cWarmRock = new THREE.Color(0x7c7469);
      const cGranite = new THREE.Color(0x6e737b);
      const cHighSlate = new THREE.Color(0x5b626d);
      const cSnow = new THREE.Color(0xf2f4f7);

      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i);
        const y = pos.getY(i);
        let z = pos.getZ(i);

        const angle = Math.atan2(z, x);
        const currentR = Math.hypot(x, z);
        if (currentR > 0.01) {
          const baseR = this.getMountainRadius(Math.max(0, y));
          // Organic rocky crags and ridges (kept slightly inside platform ring so it never blocks paths)
          const ridge =
            Math.sin(angle * 5 + y * 0.09) * 1.15 +
            Math.cos(angle * 9 - y * 0.14) * 0.55 +
            Math.sin(y * 0.22) * 0.45;
          const targetR = Math.max(0.4, baseR * 0.86 + ridge * (1 - Math.min(1, y / 132)));
          const scale = targetR / currentR;
          x *= scale;
          z *= scale;
          pos.setXYZ(i, x, y, z);
        }

        // Biome color by altitude + slight rocky variation
        const noise = Math.sin(angle * 7 + y * 0.25) * 3.5;
        const alt = y + noise;
        const col = new THREE.Color();
        if (alt < 10) {
          col.lerpColors(cMoss, cWarmRock, THREE.MathUtils.clamp((alt - 1) / 9, 0, 1));
        } else if (alt < 36) {
          col.lerpColors(cWarmRock, cGranite, THREE.MathUtils.clamp((alt - 10) / 26, 0, 1));
        } else if (alt < 66) {
          col.lerpColors(cGranite, cHighSlate, THREE.MathUtils.clamp((alt - 36) / 30, 0, 1));
        } else if (alt < 82) {
          col.lerpColors(cHighSlate, cSnow, THREE.MathUtils.clamp((alt - 66) / 16, 0, 1));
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

      // Visual teaser higher up the mountain (beyond Campsite 3) — distant ledges & summit flag!
      this._buildUpperMountainTeasers();
    }

    _buildUpperMountainTeasers() {
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x7d848d, roughness: 0.88, flatShading: true });
      const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.85, flatShading: true });

      // Hint of future ledges spiraling up above Campsite 3 (y = 64 to y = 115)
      for (let i = 0; i < 12; i++) {
        const y = 64 + i * 4.5;
        const angle = 2.6 + i * 0.62;
        const r = this.getMountainRadius(y) * 0.92 + 1.2;
        const ledge = new THREE.Mesh(
          new THREE.CylinderGeometry(1.8 - i * 0.06, 1.3 - i * 0.05, 0.7, 7),
          y > 76 ? snowMat : rockMat
        );
        ledge.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
        ledge.castShadow = true;
        ledge.receiveShadow = true;
        this.scene.add(ledge);
      }

      // Tiny glowing Campsite 4 beacon way up in the snow so you can dream of climbing further
      const beaconPole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 4.5, 6),
        new THREE.MeshStandardMaterial({ color: 0x553b26, roughness: 0.9 })
      );
      beaconPole.position.set(0, 134, 0);
      this.scene.add(beaconPole);

      const flagGeo = new THREE.PlaneGeometry(2.8, 1.4, 4, 1);
      flagGeo.translate(1.4, 0, 0);
      this.summitFlag = new THREE.Mesh(
        flagGeo,
        new THREE.MeshStandardMaterial({
          color: 0xd94b3d,
          side: THREE.DoubleSide,
          roughness: 0.6,
        })
      );
      this.summitFlag.position.set(0, 135.6, 0);
      this.scene.add(this.summitFlag);
    }

    _buildDistantRanges() {
      // Ring of majestic silhouette peaks encircling the valley
      const peakCount = 22;
      for (let i = 0; i < peakCount; i++) {
        const angle = (i / peakCount) * Math.PI * 2 + (this.rand() - 0.5) * 0.18;
        const dist = 145 + this.rand() * 75;
        const height = 45 + this.rand() * 75;
        const radius = 26 + this.rand() * 28;

        const geo = new THREE.ConeGeometry(radius, height, 6 + Math.floor(this.rand() * 3));
        const snowCap = height > 80;
        const mat = new THREE.MeshStandardMaterial({
          color: snowCap ? 0x7b8ea3 : 0x6a7c8c,
          roughness: 0.95,
          flatShading: true,
        });
        const peak = new THREE.Mesh(geo, mat);
        peak.position.set(Math.cos(angle) * dist, height * 0.42 - 4, Math.sin(angle) * dist);
        peak.rotation.y = this.rand() * Math.PI;
        this.scene.add(peak);
      }
    }

    _createPineTree(scale = 1) {
      const group = new THREE.Group();
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.22, 1.4, 6),
        new THREE.MeshStandardMaterial({ color: 0x593d29, roughness: 0.92 })
      );
      trunk.position.y = 0.7;
      trunk.castShadow = true;
      group.add(trunk);

      const foliageColor = this.rand() > 0.5 ? 0x355c43 : 0x2d503c;
      const mat = new THREE.MeshStandardMaterial({
        color: foliageColor,
        roughness: 0.9,
        flatShading: true,
      });

      const tiers = [
        { y: 1.8, r: 1.15, h: 1.7 },
        { y: 2.8, r: 0.9, h: 1.5 },
        { y: 3.7, r: 0.62, h: 1.2 },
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

    _buildTreesAndDetails() {
      // Scatter pine trees across the valley meadow (keeping Base Camp clearing open)
      for (let i = 0; i < 85; i++) {
        const angle = this.rand() * Math.PI * 2;
        const dist = 27 + this.rand() * 68;
        const x = Math.cos(angle) * dist;
        const z = Math.sin(angle) * dist;

        // Avoid Base Camp clearing and pond
        if (Math.hypot(x, z - 28) < 11) continue;
        if (Math.hypot(x + 28, z - 44) < 17) continue;

        const y = this.getValleyHeight(x, z);
        if (y < -0.5) continue;

        const tree = this._createPineTree(0.8 + this.rand() * 0.95);
        tree.position.set(x, y - 0.1, z);
        tree.rotation.y = this.rand() * Math.PI * 2;
        this.scene.add(tree);
      }

      // Scatter cheerful wildflower tufts near Base Camp
      const flowerColors = [0xf7d060, 0xfff5e4, 0xd884a4, 0x8bb8e8];
      const stemGeo = new THREE.SphereGeometry(0.14, 5, 5);
      for (let i = 0; i < 45; i++) {
        const angle = this.rand() * Math.PI * 2;
        const dist = 4 + this.rand() * 14;
        const x = Math.cos(angle) * dist;
        const z = 28 + Math.sin(angle) * dist;
        const y = this.getValleyHeight(x, z);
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

    _buildClouds() {
      const cloudMat = new THREE.MeshStandardMaterial({
        color: 0xfffaf2,
        roughness: 0.95,
        transparent: true,
        opacity: 0.86,
        flatShading: true,
      });

      for (let i = 0; i < 16; i++) {
        const group = new THREE.Group();
        const puffs = 3 + Math.floor(this.rand() * 3);
        for (let p = 0; p < puffs; p++) {
          const r = 3.2 + this.rand() * 3.8;
          const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), cloudMat);
          mesh.position.set((p - puffs / 2) * 3.8, (this.rand() - 0.5) * 1.6, (this.rand() - 0.5) * 2.5);
          mesh.scale.set(1.25, 0.58, 0.9);
          group.add(mesh);
        }
        const orbitAngle = this.rand() * Math.PI * 2;
        const orbitRadius = 52 + this.rand() * 75;
        const y = 48 + this.rand() * 68;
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

    update(dt, time, playerPos) {
      // Drift clouds slowly around the mountain
      for (const c of this.clouds) {
        c.angle += c.speed * dt;
        c.mesh.position.x = Math.cos(c.angle) * c.radius;
        c.mesh.position.z = Math.sin(c.angle) * c.radius;
      }

      // Gently wave the distant summit flag
      if (this.summitFlag) {
        this.summitFlag.rotation.y = Math.sin(time * 2.6) * 0.25;
      }

      // Keep directional shadow frustum centered near Ada so shadows stay crisp at every altitude!
      if (playerPos && this.sunLight) {
        this.sunLight.position.set(playerPos.x + 55, playerPos.y + 75, playerPos.z - 45);
        this.sunLight.target.position.copy(playerPos);
        this.sunLight.target.updateMatrixWorld();
      }
    }
  }

  window.QuietAscent.MountainWorld = MountainWorld;
})();

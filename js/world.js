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
      // PASS 1: CARVE-FIRST LEVEL GRAPH
      // Nodes (clearings/camps/vistas) + Named Edges (trails) + Waterways + Cuts.
      // Rock walls & enclosing valley cliffs are generated automatically from
      // the NEGATIVE SPACE outside this graph — so new sections never clip walls!
      // =======================================================================
      this.graph = new window.QuietAscent.LevelGraph();
      this.builder = new window.QuietAscent.WorldBuilder(scene, this);
      this._foliageFinalized = false;

      // Nodes (flat clearings & vista overlooks)
      this.graph.addNode({
        id: 'base_camp',
        x: -8.0,
        z: 88.0,
        y: 0.0,
        radius: 14.0,
        flatRadius: 12.8,
        blendRadius: 20.0,
        excludeFoliageRadius: 13.5,
        kind: 'campsite',
      });
      this.graph.addNode({
        id: 'discovery_nook',
        x: -24.5,
        z: -84.5,
        y: 8.5,
        radius: 4.5,
        flatRadius: 4.0,
        blendRadius: 7.0,
        excludeFoliageRadius: 5.0,
        kind: 'discovery',
      });
      this.graph.addNode({
        id: 'woodland_camp',
        x: 46.0,
        z: -152.0,
        y: 19.0,
        radiusX: 12.6,
        radiusZ: 10.2,
        flatFrac: 0.88,
        blendFrac: 1.32,
        kind: 'campsite',
      });

      this.graph.addVista({
        benchId: 'woodland-overlook-bench', lipX: 58.2, lipY: 19, z: -152, halfWidth: 12,
        north: 2, south: 1.55, floor: -23,
      });

      // Named Trail Edges (8-stage continuous foothill ascent)
      this.graph.addEdge({
        id: 'stage1_trailhead',
        waypoints: [
          [-8.0, 92.0, 0.0, 4.5, 'dirt'],
          [-8.0, 76.0, 0.0, 3.2, 'dirt'],
          [-13.5, 65.5, 0.0, 3.1, 'dirt'],
          [-18.0, 55.0, 0.0, 3.1, 'dirt'],
        ],
      });
      this.graph.addEdge({
        id: 'stage2_slopes',
        waypoints: [
          [-18.0, 55.0, 0.0, 3.1, 'dirt'],
          [-18.5, 45.0, 1.35, 3.0, 'dirt'],
          [-13.0, 36.5, 2.45, 3.0, 'dirt'],
          [-4.5, 32.5, 1.9, 3.0, 'dirt'],
          [3.5, 28.5, 1.55, 3.0, 'dirt'],
        ],
      });
      this.graph.addEdge({
        id: 'stage3_walkway',
        waypoints: [
          [3.5, 28.5, 1.55, 3.0, 'dirt'],
          [5.0, 21.5, 1.55, 3.0, 'walkwayDip'],
          [6.5, 14.5, 1.55, 3.0, 'dirt'],
        ],
      });
      this.graph.addEdge({
        id: 'stage4_woods',
        waypoints: [
          [6.5, 14.5, 1.55, 3.0, 'dirt'],
          [10.5, 5.5, 1.25, 3.1, 'dirt'],
          [8.0, -3.5, 0.75, 3.1, 'dirt'],
          [2.0, -10.5, 0.35, 3.1, 'dirt'],
        ],
      });
      this.graph.addEdge({
        id: 'stage5_creek',
        waypoints: [
          [2.0, -10.5, 0.35, 3.1, 'dirt'],
          [0.0, -18.5, -1.1, 4.8, 'creek'],
          [-2.0, -27.5, 0.9, 3.2, 'dirt'],
        ],
      });
      this.graph.addEdge({
        id: 'stage6_rock_bends',
        waypoints: [
          [-2.0, -27.5, 0.9, 3.2, 'dirt'],
          [-10.5, -35.5, 2.0, 3.1, 'dirt'],
          [-15.5, -45.5, 3.1, 3.1, 'dirt'],
          [-14.0, -56.5, 4.0, 3.1, 'dirt'],
          [-4.5, -63.0, 4.9, 3.1, 'dirt'],
          [7.0, -66.5, 5.7, 3.1, 'dirt'],
          [11.5, -75.5, 6.5, 3.1, 'dirt'],
          [2.0, -82.5, 7.2, 3.1, 'dirt'],
          [-10.5, -86.5, 8.0, 3.1, 'dirt'],
          [-15.5, -94.0, 9.2, 3.1, 'dirt'],
          [-5.5, -100.5, 10.6, 3.1, 'dirt'],
          [2.5, -106.5, 11.2, 3.2, 'dirt'],
        ],
      });
      this.graph.addEdge({
        id: 'stage7_upper_river',
        waypoints: [
          [2.5, -106.5, 11.2, 3.2, 'dirt'],
          [3.5, -115.0, 9.6, 5.2, 'upperRiver'],
          [-2.0, -124.5, 9.6, 5.4, 'upperRiver'],
          [-7.5, -134.5, 9.6, 5.4, 'upperRiver'],
          [-4.0, -143.5, 13.8, 3.2, 'rocky'],
          [4.5, -148.0, 15.6, 3.0, 'rocky'],
          [13.5, -151.0, 17.2, 3.0, 'dirt'],
          [22.0, -152.0, 18.2, 3.1, 'dirt'],
        ],
      });
      this.graph.addEdge({
        id: 'stage8_reveal_approach',
        waypoints: [
          [22.0, -152.0, 18.2, 3.1, 'dirt'],
          [30.0, -152.0, 18.75, 3.4, 'dirt'],
          [37.5, -152.0, 19.0, 4.5, 'dirt'],
          [46.0, -152.0, 19.0, 8.0, 'dirt'],
          [54.5, -152.0, 19.0, 5.5, 'dirt'],
        ],
      });
      this.graph.addEdge({
        id: 'discovery_spur',
        waypoints: [
          [-10.5, -86.5, 8.0, 2.4, 'dirt'],
          [-18.5, -85.5, 8.3, 2.4, 'dirt'],
          [-24.5, -84.5, 8.5, 4.0, 'dirt'],
        ],
      });

      // Keep the original scatter domain stable as the trail grows north.
      this.foothillBounds = this.graph.computeTerrainBounds();
      this.graph.addEdge({
        id: 'woodland_descent',
        waypoints: [
          [45, -152, 19], [45, -163, 19], [39, -173, 16],
          [27, -180, 13], [20, -190, 10], [20, -198, 9],
        ],
      });
      this.graph.addEdge({
        id: 'fen_walk', kind: 'marsh', halfWidth: 7,
        waypoints: [[20, -198, 9], [20, -220, 9], [36, -236, 9], [46, -236, 9],
          [46, -250, 9], [36, -250, 9], [21, -265, 9], [6, -272, 9]],
      });
      this.graph.addEdge({
        id: 'alder_spur', kind: 'marsh', halfWidth: 5,
        waypoints: [[20, -217, 9], [6, -222, 10], [-8, -227, 13],
          [-17, -233, 15], [-27, -233, 16], [-29, -241, 17], [-27, -250, 16], [-15, -251, 15],
          [-4, -255, 14], [8, -256.5, 11], [12.5, -259, 10], [12, -264, 9], [9, -268, 9]],
      });
      this.graph.addNode({ id: 'sun_pool', x: 6, z: -272, y: 9, radius: 11 });
      this.graph.addEdge({
        id: 'alder_bank',
        waypoints: [[6, -272, 9], [-3, -283, 9], [-6, -292, 10],
          [2, -301, 11.4], [13, -307, 10.8], [15, -316, 9.8], [6, -327, 9]],
      });
      // Each cross-section fixes the chamber centre, floor, clear half-width
      // and vault height. The shell and the carved rock use the same survey.
      this.caveOffset = -20;
      this.cave = [
        [-9, -340, 9.0, 3.9, 16], [-13, -344, 9.3, 5.3, 18.8],
        [-17, -348, 9.9, 5.8, 21], [-17, -353, 9.6, 4.4, 19.5],
        [-13, -357, 8.3, 4.7, 16.8], [-10, -361, 8.9, 5.6, 19.3],
        [-11, -366, 9.0, 4.8, 17.9], [-8, -370, 9.0, 3.7, 15.8],
      ].map(([x, ...section]) => [x + this.caveOffset, ...section]);
      this.graph.addEdge({
        id: 'limestone_hollow', kind: 'cave',
        waypoints: [[6, -327, 9], [-6, -328, 10], [-16, -334, 11], [-25, -337, 9],
          ...this.cave.map(row => row.slice(0, 4)), [-25, -373, 9], [-16, -379, 10.5],
          [-4, -383, 9], [6, -384, 9]],
      });
      this.graph.addEdge({
        id: 'reed_walk', kind: 'marsh', halfWidth: 6,
        waypoints: [[6, -327, 9], [17, -338, 9], [17, -351, 9], [35, -351, 9],
          [40, -356, 9], [40, -365, 9], [25, -365, 9], [6, -384, 9]],
      });
      this.reedPool = this.graph.addWaterway({
        id: 'reed_pool', points: [[17, -340], [17, -351], [35, -351], [40, -356], [40, -365], [25, -365], [14, -375]],
        waterLevel: 8.45, marsh: true, wadeDepth: 0.45, innerWidth: 7, outerWidth: 10,
        bedHeight: (x, z) => 8.36 + 0.37 * Math.sin(x * 0.6 + z * 0.24)
          + 0.23 * Math.cos(z * 0.78) - 0.6 * Math.exp(-(((z + 346) / 3) ** 2)),
        bounds: { minX: 3, maxX: 51, minZ: -386, maxZ: -329 },
      });
      this.graph.addEdge({
        id: 'slate_rise', kind: 'rocky',
        waypoints: [[6, -384, 9], [6, -397, 10.5], [6, -406, 21],
          [6, -415, 23], [16, -424, 25], [19, -433, 27]],
      });
      // The washout exposes one continuous rock face across the stair line.
      // A wide bench at its foot gives a safe return from a missed jump.
      this.graph.addEdge({
        id: 'slate_bench', kind: 'rocky', halfWidth: 6,
        waypoints: [[6, -399, 10], [15, -399, 10]],
      });
      this.graph.addEdge({
        id: 'slate_rim', kind: 'rocky', halfWidth: 4,
        waypoints: [[15, -407, 21], [6, -407, 21]],
      });
      // The wooded divide tapers away at the split and the reunion.
      const fenRidge = (x, z) => {
        const crest = 9 + 2 * Math.sin(z * 0.23);
        return (21 + 2 * Math.sin(z * 0.43)) *
          THREE.MathUtils.smoothstep(z, -255, -246) * THREE.MathUtils.smoothstep(-z, 222, 231) *
          (1 - THREE.MathUtils.smoothstep(Math.abs(x - crest), 2, 10));
      };
      this.graph.heightProfile = (x, z, y) => {
        if (z < -222 && z > -255) {
          const bluff = THREE.MathUtils.smoothstep(z, -249, -247) * THREE.MathUtils.smoothstep(-z, 235, 237)
            * (1 - THREE.MathUtils.smoothstep(Math.abs(x + 15), 7.8, 10.8));
          return y + fenRidge(x, z) + (17 + 2 * Math.cos(x * 0.51 + z * 0.28)) * bluff;
        }
        if (x > -19 && x < -4 && z < -335 && z > -377) {
          const spine = THREE.MathUtils.smoothstep(z, -377, -372) * THREE.MathUtils.smoothstep(-z, 335, 340);
          return y + 20 * spine * (1 - THREE.MathUtils.smoothstep(Math.abs(x + 12), 2, 7));
        }
        if (x < this.caveOffset + 1 && z < -336 && z > -374) {
          x -= this.caveOffset;
          const fade = THREE.MathUtils.smoothstep(-z, 336, 343) * THREE.MathUtils.smoothstep(z, -374, -367);
          const rubble = 0.28 * Math.sin(x * 0.94 + z * 0.57) + 0.18 * Math.cos(z * 1.56);
          return y + fade * THREE.MathUtils.smoothstep(-x, 0, 4) * rubble;
        }
        // Leave the broken flight visible against the face. A projecting
        // buttress backs the narrow shelves right up to the upper landing.
        const buttress = THREE.MathUtils.smoothstep(x, 8, 10) * (1 - THREE.MathUtils.smoothstep(x, 15, 18));
        const cliff = 10 + 9.6 * THREE.MathUtils.smoothstep(-z, 407, 411);
        const strata = 10 + 9.6 * THREE.MathUtils.smoothstep(-z, 393, 407);
        const face = THREE.MathUtils.lerp(cliff, strata, buttress)
          + 3.75 * THREE.MathUtils.smoothstep(-z, 411, 418.6);
        const weight = THREE.MathUtils.smoothstep(-z, 389, 397) *
          (1 - THREE.MathUtils.smoothstep(-z, 418, 423));
        return THREE.MathUtils.lerp(y, face, weight);
      };
      this.graph.addNode({ id: 'slate_camp', kind: 'campsite', x: 19, z: -433, y: 27, radius: 10 });
      window.QuietAscent.WoodlandTwo.terrain(this.graph);
      window.QuietAscent.Canyons.terrain(this.graph);
      // One broad basin shared by both routes. Small changes in peat height
      // expose islands of sedge between pools, even directly under the boards.
      this.fen = this.graph.addWaterway({
        id: 'alder_fen', points: [[20, -215], [30, -234], [36, -243], [30, -250]],
        waterLevel: 8.45, marsh: true, wadeDepth: 0.45, innerWidth: 16, outerWidth: 20,
        bedHeight: (x, z) => {
          const peat = 8.53 + 0.32 * Math.sin(x * 0.51 + z * 0.23)
            + 0.25 * Math.cos(z * 0.69 - x * 0.11) + 0.14 * Math.sin(x * 1.1 - z * 0.65);
          const pool = (cx, cz, w, d) => Math.exp(-(((x - cx) / w) ** 2 + ((z - cz) / d) ** 2));
          const channel = pool(21, -208, 10, 3) + pool(34, -242, 9, 4) + pool(28, -227, 4, 6);
          return Math.min(8.88, peat - channel) + fenRidge(x, z);
        },
        bounds: { minX: -1, maxX: 53, minZ: -270, maxZ: -194 },
      });

      // A shallow bowl with a raised stone lip below the cascade.
      this.plungePool = this.graph.addWaterway({
        id: 'plunge_pool', points: [[13.6,-281.3],[14.1,-281.9]],
        waterLevel: 8.98, wadeDepth: .45, innerWidth: 3.4, outerWidth: 4.5,
        bedHeight: (x,z) => 8.55 + .8 * THREE.MathUtils.smoothstep(Math.hypot(x-13.6,z+281.3),1.8,3.2),
        bounds: {minX:8,maxX:20,minZ:-288,maxZ:-276},
      });

      // Waterways carved directly into the graph terrain
      this.graph.addWaterway({
        id: 'lower_creek',
        points: [[-26, -21], [-10, -19.5], [0, -18.5], [10, -17.5], [24, -16]],
        waterLevel: this.waterLevel,
        bedY: -1.2,
        innerWidth: 3.4,
        outerWidth: 7.8,
        bounds: { minX: -26, maxX: 24, minZ: -28, maxZ: -10 },
      });
      this.graph.addWaterway({
        id: 'upper_river',
        points: [[14, -109], [4, -114], [-2, -124.5], [-7.5, -134.5], [-18, -142]],
        waterLevel: this.upperWaterLevel,
        bedY: 9.45,
        innerWidth: 4.2,
        outerWidth: 9.2,
        bounds: { minX: -22, maxX: 18, minZ: -143, maxZ: -106 },
      });

      // Local dips under bridges/boardwalks
      this.graph.addCut({ x: 5.0, z: 21.5, rx: 4.0, rz: 5.2, depth: 1.25 });
      this.graph.addCut({ x: 0.2, z: -145.8, rx: 2.6, rz: 2.6, depth: 1.8 });

      // PASS 2: SKY, CONTINUOUS HEIGHTFIELD + CLIFFS + AUTO-SKIRT + WATER + VISTA
      this._initSharedMaterials();
      this._buildSkyAndLighting();
      this._buildFoothillTerrainAndCreek();
      this._buildWoodlandSunbeams();
      this._buildFloatingMotes();

      // The Mountain Reveal Vista (hidden behind the continuous East Screening Ridge until Woodland Camp!)
      this._vistaBounds = new THREE.Box3(new THREE.Vector3(60, -45, -1040), new THREE.Vector3(510, 270, 40));
      this._viewProjection = new THREE.Matrix4();
      this._viewFrustum = new THREE.Frustum();
      this.revealVistaGroup = new THREE.Group();
      this.revealVistaGroup.visible = false;
      this.scene.add(this.revealVistaGroup);

      this._buildAlpineClouds();
      // Two views of the same landmark. Share the rotations so the second
      // view doesn't advance the procedural scenery sequence.
      const rotations = Array.from({length: 5}, () => this.rand() * Math.PI);
      this.woodlandMountain = this._buildRevealMountain(248, -200, 98, rotations,
        { x: -102, y: -16, z: 18, r: 34, h: 46, snow: false });
      this.canyonMountain = this._buildRevealMountain(305, -822, 160, rotations,
        { x: -58, y: -16, z: -92, r: 68, h: 147, snow: false });
      this._selectMountainView(0);
      this._buildDistantRanges();
    }

    // PASS 4: Called after Phase1Level finishes Pass 3 (structures/platforms) so foliage
    // checks against the complete SpatialRegistry and never clips into cabins, bridges, or props!
    finalizeFoliage() {
      if (this._foliageFinalized) return;
      this._foliageFinalized = true;
      this._buildWoodlandFoliage();
      this._buildAlderFen();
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
      const wSegs = Math.max(80, Math.min(260, Math.round(w / 0.95)));
      const dSegs = Math.max(160, Math.min(940, Math.round(d / 1.1)));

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

      const cLushGrass = new THREE.Color(0x3a9e30);
      const cSunMeadow = new THREE.Color(0x52b83e);
      const cShadeMoss = new THREE.Color(0x2a7a32);
      const cWarmPath = new THREE.Color(0xb88b54);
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
        const inWater = vertInWater[i] === 1;

        if (sKind === 'cave' && z < -337 && z > -373) {
          col.lerpColors(cCragRock, cCreekSand, patch * 0.65).multiplyScalar(0.6);
        } else if (inWater) {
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
        } else if (z < -170 && Math.hypot(x - 6, z + 272) > 10) {
          col.lerpColors(cShadeMoss, cCreekSand, 0.2 + patch * 0.48);
        } else if (z < -100 && z > -152 && x < 24) {
          col.lerpColors(cShadeMoss, cCragRock, 0.48 + patch * 0.35);
        } else if (z > 42 || safeY > 17.5) {
          col.lerpColors(cLushGrass, cSunMeadow, patch);
        } else {
          col.lerpColors(cShadeMoss, cLushGrass, patch);
        }

        if (z < -650) {
          col.lerp(cRockyPath, .58 * THREE.MathUtils.smoothstep(-z,650,703));
        }
        if (z < -710) {
          window.QuietAscent.Canyons.tint(col, x, safeY, z, slope, sDist / sWidth);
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

    _queuePineInstance(x, y, z, scale = 1, rotY = 0, rand = this.rand) {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
      const pos = new THREE.Vector3();
      const scl = new THREE.Vector3();

      pos.set(x, y + 0.9 * scale, z);
      scl.set(0.2 * scale, 1.8 * scale, 0.2 * scale);
      m.compose(pos, q, scl);
      this._pineTrunkMatrices.push(m.clone());

      const targetArr = rand() > 0.5 ? this._pineFoliageMatricesA : this._pineFoliageMatricesB;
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

    _buildAlderFen() {
      const P = window.QuietAscent.Placement;
      const rand = mulberry32(4815);
      const trees = [];
      // Stagger the crowns on both banks, leaving the pool of sunlight open.
      for (const id of ['woodland_descent', 'fen_walk', 'alder_spur', 'alder_bank', 'reed_walk', 'slate_rise', 'limestone_hollow', 'cedar_rise', 'crew_path', 'far_bank', 'high_wood']) {
        const length = this.graph.getEdge(id).totalLen;
        for (let d = 0; d < length; d += 0.8) {
          const a = this.graph.sampleEdge(id, d / length);
          const offset = id === 'fen_walk' ? 5 + rand() * 8 : a.halfWidth + 0.6 + rand() * 3;
          const side = rand() < 0.5 ? -offset : offset;
          const x = a.x + side * a.rightX;
          const z = a.z + side * a.rightZ;
          if (id === 'crew_path' && (Math.hypot(x-49,z+484)<6 || this.distanceToTrail(x,z)<3.8)) continue;
          if (z < -671 || Math.abs(z+530) < 12 || (z < -644 && rand() < .55)) continue;
          if (id === 'limestone_hollow' && z < -336 && z > -374) continue;
          // Leave the broken stairs and the exposed rock visible from the approach.
          if (x > -3 && x < 19 && z < -387 && z > -422) continue;

          if (z > -166 || this.graph.isInsideClearing(x, z, 2) || this.distanceToTrail(x, z) < 4 ||
              this.builder.isBlockedForFoliage(x, z, 2.6) ||
              trees.some(t => Math.hypot(t.x - x, t.z - z) < 5.2)) continue;
          const { ok, y } = P.checkHabitat(this, 'alder', x, z);
          if (!ok) continue;
          const scale = 3.4 + rand() * 1.5;
          trees.push({ x, z });
          this.placedFoliage.push({ type: 'alder', x, y, z, scale });
          this._queueBroadleafInstance(x, y - 0.65, z, scale, rand() * Math.PI * 2);
          this.builder.registry.register({
            id: `alder-${trees.length}`, layer: 'foliage', type: 'circle', cx: x, cz: z,
            radius: 0.31 * scale, minY: y - 1, maxY: y + 2.8 * scale, solid: true,
          });
        }
      }

      // Clumps of rushes in the shallows and pads floating farther out.
      const stems = [], heads = [], pads = [], sedges = [];
      const stamp = (batch, x, y, z, w, h, depth) => {
        batch.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
          new THREE.Quaternion(), new THREE.Vector3(w, h, depth)));
      };
      const water = this.fen.waterLevel;
      for (let i = 0; i < 1950; i++) {
        const a = this.graph.sampleEdge(i < 1250 ? 'fen_walk' : 'reed_walk', rand());
        const offset = (rand() < 0.5 ? -1 : 1) * (2 + rand() * 13);
        const x = a.x + offset * a.rightX, z = a.z + offset * a.rightZ;
        if (this.builder.isBlockedForFoliage(x, z, 0.65)) continue;
        const y = this.getGrottoGroundHeight(x, z);
        if (y > water + 0.55) continue;
        if (y > water - 0.13) {
          for (let j = 0; j < 8; j++) {
            const px = x + rand() - 0.5, pz = z + rand() - 0.5;
            const h = 0.24 + rand() * 0.55;
            const base = this.getGrottoGroundHeight(px, pz);
            const lean = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rand() - 0.5);
            sedges.push(new THREE.Matrix4().compose(new THREE.Vector3(px, base + h * 0.32, pz),
              lean, new THREE.Vector3(0.08, h, 0.08)));
          }
        } else if (water - y > 0.65) {
          const r = 0.16 + rand() * 0.28;
          stamp(pads, x, water + 0.025, z, r, 0.035, r * 0.8);
        } else if (P.checkHabitat(this, 'reed', x, z).ok) {
          this.placedFoliage.push({ type: 'reed', x, y, z, scale: 1 });
          for (let j = 0; j < 7; j++) {
            const px = x + rand() - 0.5, pz = z + rand() - 0.5;
            const top = water + 0.35 + rand() * 0.85;
            const base = this.getGrottoGroundHeight(px, pz) - 0.15;
            stamp(stems, px, (top + base) / 2, pz, 0.035, top - base, 0.035);
            if (j % 3 === 0) stamp(heads, px, top, pz, 0.065, 0.29, 0.065);
          }
        }
      }
      this._fenBatches = [[sedges, 0x829647, this.unitCone7], [stems, 0x84973c], [heads, 0x783e24], [pads, 0x589548]];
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

      for (const [batch, color, geometry = this.unitCyl6] of this._fenBatches) {
        makeInst(geometry, new THREE.MeshToonMaterial({ color }), batch);
      }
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
      const b = this.foothillBounds;

      // Grounded habitat-checked broadleaf trees flanking Base Camp and every trail bend!
      // Exclusion is derived directly from LevelGraph clearings + WorldBuilder SpatialRegistry!
      const sampleTrees = (rand) => {
        const x = b.minX + 22 + rand() * (b.maxX - b.minX - 28);
        const z = b.minZ + 18 + rand() * (b.maxZ - b.minZ - 34);
        return [x, z];
      };
      const excludeTrailAndClearings = (x, z) => {
        if (z < -671 || Math.abs(z+530)<19 || (z < -440 && this.distanceToTrail(x,z)<5)) return true;
        if (this.graph.isInsideClearing(x, z) || this.graph.isInVistaArc(x, z)) return true;
        if (this.distanceToTrail(x, z) < 4.5) return true;
        if (this.builder && this.builder.isBlockedForFoliage(x, z, 2.2)) return true;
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
        maxAttempts: 1600,
      });
      for (const spot of treeSpots) {
        const sc = 1.15 + this.rand() * 0.3;
        const baseY = minFootprintY(spot.x, spot.z, 0.7 * sc, spot.y);
        this.placedFoliage.push({ type: 'broadleafTree', x: spot.x, y: spot.y, z: spot.z, scale: sc });
        this._queueBroadleafInstance(spot.x, baseY - 0.45, spot.z, sc, this.rand() * Math.PI * 2);
        this.builder.registry.register({
          id: `tree-${this.placedFoliage.length}`,
          layer: 'foliage',
          type: 'circle',
          cx: spot.x,
          cz: spot.z,
          radius: 0.42 * sc,
          minY: baseY - 1.0,
          maxY: baseY + 4.5 * sc,
          solid: true,
        });
      }

      // Framing pines along the upper slopes & enclosing valley ridge crests (habitat-checked so none grow on sheer cliffs!)
      const samplePines = (rand) => [
        b.minX + 6 + rand() * (b.maxX - b.minX - 10),
        b.minZ + 6 + rand() * (b.maxZ - b.minZ - 12),
      ];
      const pineSpots = P.scatterInHabitat(this, 'pineTree', samplePines, 75, this.rand, {
        exclude: (px, pz) => {
          const sdf = this.graph.signedDistanceToPlayable(px, pz);
          if (sdf < 8.5 || this.graph.isInVistaArc(px, pz)) return true;
          if (this.builder && this.builder.isBlockedForFoliage(px, pz, 1.8)) return true;
          return false;
        },
        maxAttempts: 4500,
      });
      for (const spot of pineSpots) {
        const sc = 1.65 + this.rand() * 0.95;
        const baseY = minFootprintY(spot.x, spot.z, 0.8 * sc, spot.y);
        this.placedFoliage.push({ type: 'pineTree', x: spot.x, y: spot.y, z: spot.z, scale: sc });
        this._queuePineInstance(spot.x, baseY - 0.8, spot.z, sc, this.rand() * Math.PI * 2);
        this.builder.registry.register({
          id: `pine-${this.placedFoliage.length}`,
          layer: 'foliage',
          type: 'circle',
          cx: spot.x,
          cz: spot.z,
          radius: 0.35 * sc,
          minY: baseY - 1.0,
          maxY: baseY + 5.5 * sc,
          solid: true,
        });
      }

      // Distant groves share the pine batches but never enter gameplay or
      // consume the trail's random sequence. Keep every crown below the lip.
      const grove = mulberry32(731);
      const bounds = this.graph.computeTerrainBounds();
      for (const vista of this.graph.vistas) {
        for (let i = 0; i < 650; i++) {
          const x = THREE.MathUtils.lerp(vista.lipX + 10, bounds.maxX - 3, grove());
          const z = vista.z + (grove() * 2 - 1) * (x - vista.lipX) * 1.8;
          if (this.graph.vistaWeight(vista, x, z) < 1) continue;
          if (Math.sin(x * .23) + Math.cos(z * .18 + x * .08) < -.3) continue;
          const y = this.getGrottoGroundHeight(x, z);
          if (y === null || y > vista.floor + 8 || y > vista.lipY - 15) continue;
          if (this.getTerrainGradient(x, z)?.slope > .85) continue;
          this._queuePineInstance(x, y - .6, z, .7 + grove() * .95, grove() * Math.PI * 2, grove);
        }
      }

      // Bushes & mossy boulders tucked right along the flatter trail edges & clearings
      const mInst = new THREE.Matrix4();
      const qInst = new THREE.Quaternion();
      const eInst = new THREE.Euler();
      const pInst = new THREE.Vector3();
      const sInst = new THREE.Vector3();

      const bushSpots = P.scatterInHabitat(this, 'bush', sampleTrees, 48, this.rand, {
        exclude: (x, z) => {
          if (this.graph.isInsideClearing(x, z) || this.graph.isInVistaArc(x, z)) return true;
          const d = this.distanceToTrail(x, z);
          if (d < 4.5 || d > 12.0) return true;
          if (this.builder && this.builder.isBlockedForFoliage(x, z, 2.2)) return true;
          return false;
        },
        maxAttempts: 1800,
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
        this.builder.registry.register({
          id: `bush-${this.placedFoliage.length}`,
          layer: 'foliage',
          type: 'circle',
          cx: spot.x,
          cz: spot.z,
          radius: r * 1.0,
          minY: baseY - 0.6,
          maxY: baseY + r * 1.0,
          solid: true,
        });
      }

      const boulderSpots = P.scatterInHabitat(this, 'boulder', sampleTrees, 44, this.rand, {
        exclude: (x, z) => {
          if (this.graph.isInsideClearing(x, z) || this.graph.isInVistaArc(x, z)) return true;
          const d = this.distanceToTrail(x, z);
          if (d < 3.4 || d > 11.5) return true;
          if (this.builder && this.builder.isBlockedForFoliage(x, z, 1.8)) return true;
          return false;
        },
        maxAttempts: 1800,
      });
      for (const spot of boulderSpots) {
        const r = 0.7 + this.rand() * 1.0;
        const baseY = minFootprintY(spot.x, spot.z, r * 0.95, spot.y);
        pInst.set(spot.x, baseY + r * 0.04, spot.z);
        eInst.set(this.rand(), this.rand() * 3, this.rand());
        qInst.setFromEuler(eInst);
        sInst.set(r * 1.25, r * 0.78, r * 1.1);
        mInst.compose(pInst, qInst, sInst);
        this._boulderMatrices.push(mInst.clone());
        this.placedFoliage.push({ type: 'boulder', x: spot.x, y: spot.y, z: spot.z, scale: r });
        this.builder.registry.register({
          id: `boulder-${this.placedFoliage.length}`,
          layer: 'foliage',
          type: 'circle',
          cx: spot.x,
          cz: spot.z,
          radius: r * 1.0,
          minY: baseY - 0.6,
          maxY: baseY + r * 1.0,
          solid: true,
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
        { x: 11, y: 50, z: -514, w: 9, h: 30, rotZ: -0.34, rotY: 0.15, op: 0.19 },
        { x: 27, y: 62, z: -584, w: 12, h: 31, rotZ: -0.28, rotY: 0.25, op: 0.13 },
        { x: 6, y: 22, z: -272, w: 14, h: 32, rotZ: -0.35, rotY: 0.2, op: 0.18 },
        { x: 23, y: 21, z: -215, w: 5, h: 30, rotZ: -0.35, rotY: 0.2, op: 0.1 },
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

    _selectMountainView(z) {
      // Change backdrop inside the enclosed bend of the limestone cave.
      // Position alone handles backtracking and loading a later campsite.
      const woodland = z > this.cave[Math.floor(this.cave.length / 2)][1];
      this.woodlandMountain.group.visible = woodland;
      this.canyonMountain.group.visible = !woodland;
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

    // Move the baked shadow volume once per crossing, preserving sun direction.
    updateShadowRegion(z, renderer) {
      const previous = this.shadowRegion || 0;
      const region = z < (previous >= 5 ? -865 : -881) ? 5
        : z < (previous >= 4 ? -734 : -750) ? 4
        : z < (previous >= 3 ? -585 : -601) ? 3
        : z < (previous >= 2 ? -400 : -416) ? 2
        : z < (previous >= 1 ? -148 : -164) ? 1 : 0;
      if (region === previous) return;
      this.shadowRegion = region;
      const centers = [[10,12,-32],[10,12,-282],[39,40,-505],[30,60,-658],[69,56,-812],[74,60,-947]];
      const shift = new THREE.Vector3(...centers[region]).sub(this.sunLight.target.position);
      this.sunLight.position.add(shift);
      this.sunLight.target.position.add(shift);
      renderer.shadowMap.needsUpdate = true;
    }

    ridgeExposure(pos) {
      return THREE.MathUtils.smoothstep(pos.z, -184, -160);
    }

    update(dt, time, playerPos, sound, cameraUnderwater = false, camera = null) {
      const highWoods = playerPos ? THREE.MathUtils.smoothstep(-playerPos.z,440,480) : 0;
      const revealBlend = highWoods || (playerPos ? THREE.MathUtils.smoothstep(playerPos.x, 26, 44) * this.ridgeExposure(playerPos) : 0);
      if (cameraUnderwater) {
        this.currentFogColor.lerp(this.underwaterFogColor, Math.min(1, dt * 10));
        this.scene.fog.color.copy(this.currentFogColor);
        this.scene.fog.density += (0.045 - this.scene.fog.density) * Math.min(1, dt * 10);
      } else {
        this._tmpFogTarget.copy(this.grottoFogColor).lerp(this.revealFogColor, revealBlend);
        this.currentFogColor.lerp(this._tmpFogTarget, Math.min(1, dt * 8));
        this.scene.fog.color.copy(this.currentFogColor);
        const exposure = playerPos ? THREE.MathUtils.smoothstep(-playerPos.z, 750, 930) *
          THREE.MathUtils.smoothstep(playerPos.y, 50, 65) : 0;
        const targetDensity = THREE.MathUtils.lerp(this.valleyDensity,
          highWoods ? .00165 - .00085 * exposure : this.overlookDensity, revealBlend);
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
      if (playerPos) this._selectMountainView(playerPos.z);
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

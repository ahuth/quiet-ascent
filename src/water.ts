// Simulated-feel water system: baked obstacle-aware flow/foam field, instanced splashes/mist,
// and local GPU wave-equation ripples. Built to fit Quiet Ascent's painterly cel-shaded style
// at 120fps (with graceful 60fps fallback).
function createWaterModule(QA: Window['QuietAscent']) {
  const MU = THREE.MathUtils;

  const FLOW_SIZE = 1024;
  const MAX_SPEED = 7.0;

  // Neutral 1x1 fallback textures so shaders always bind valid samplers before buildFlowMap() runs.
  function makeNeutralTex(r: number, g: number, b: number, a: number) {
    const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;
    return t;
  }

  const uniforms: {
    waterFlow: THREE.IUniform<THREE.Texture>;
    waterWave: THREE.IUniform<THREE.Texture>;
    waterWaveOrigin: THREE.IUniform<THREE.Vector4>;
    waterWaveActive: THREE.IUniform<number>;
  } = {
    waterFlow: { value: makeNeutralTex(128, 128, 0, 0) },
    waterWave: { value: makeNeutralTex(128, 128, 128, 255) },
    waterWaveOrigin: { value: new THREE.Vector4(0, 0, 64, 0) },
    waterWaveActive: { value: 0 },
  };

  interface WaterObstacle {
    x: number;
    z: number;
    r: number;
    minY: number;
    maxY: number;
  }

  interface CascadeDrop {
    id: string;
    top: THREE.Vector3;
    bot: THREE.Vector3;
    dirX: number;
    dirZ: number;
    width: number;
    drop: number;
  }

  interface TurbulenceSpot {
    x: number;
    y: number;
    z: number;
    dirX: number;
    dirZ: number;
    strength: number;
  }

  interface WaterWorldRef {
    graph: {
      courses: { id: string; wade: boolean; line: { points: number[][]; arc: number[]; length: number; minX: number; maxX: number; minZ: number; maxZ: number; nearest(x: number, z: number): { d: number; s: number; side: number; v(i: number): number } | null; at(s: number): { x: number; y: number; z: number; tx: number; tz: number; w: number } } }[];
      pools: { x: number; z: number; level: number; rx: number; rz: number; yaw: number; depth: number; wade: boolean }[];
      lakes: { level: number; minX: number; maxX: number; minZ: number; maxZ: number; shore(x: number, z: number): number }[];
      plan: { falls: { x: number; z: number; pool: number; radius: number; lip: number; shelf?: number; out: [number, number] } };
      getGroundHeight(x: number, z: number): number | null;
      getWaterLevel(x: number, z: number, groundY?: number | null): number | null;
    };
  }

  interface WaterLevelRef {
    wallColliders: { cx: number; cz: number; minY?: number; maxY: number; radius?: number; halfW?: number; halfD?: number; rotY?: number }[];
    pier?: { y?: number; inside?(px: number, pz: number, pad?: number): number };
  }

  const state = {
    flowData: null as Uint8Array | null,
    flowTex: null as THREE.DataTexture | null,
    drops: [] as CascadeDrop[],
    turbulenceSpots: [] as TurbulenceSpot[],
    obstacles: [] as WaterObstacle[],
    quality: 1.0,
    effectMeshes: [] as THREE.Object3D[],
  };

  // Sample the baked flowmap on CPU (used by audio/boat/splash queries).
  function sampleFlowCPU(x: number, z: number): { vx: number; vz: number; foam: number; solid: number } {
    const data = state.flowData;
    if (!data) return { vx: 0, vz: 0, foam: 0, solid: 0 };
    const { CENTER, SPAN } = QA.paint;
    const u = (x - CENTER[0]) / SPAN + 0.5;
    const v = (z - CENTER[1]) / SPAN + 0.5;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return { vx: 0, vz: 0, foam: 0, solid: 0 };
    const ix = Math.min(FLOW_SIZE - 1, Math.max(0, (u * FLOW_SIZE) | 0));
    const iz = Math.min(FLOW_SIZE - 1, Math.max(0, (v * FLOW_SIZE) | 0));
    const off = (iz * FLOW_SIZE + ix) * 4;
    return {
      vx: ((data[off] / 255) * 2 - 1) * MAX_SPEED,
      vz: ((data[off + 1] / 255) * 2 - 1) * MAX_SPEED,
      foam: data[off + 2] / 255,
      solid: data[off + 3] / 255,
    };
  }

  // Bake a 1024x1024 RGBA world-space water field mapped identically to paint.ts mapUv(p.xz):
  //   R, G = deflected flow velocity (vx, vz) encoded in [0..1]
  //   B    = obstacle wake / boulder pillow / rapid turbulence foam [0..1]
  //   A    = static solid obstacle / shoreline boundary mask [0..1] (also used by GPU wave sim)
  function buildFlowMap(world: WaterWorldRef, level: WaterLevelRef) {
    const { graph } = world;
    const { CENTER, SPAN } = QA.paint;
    const halfSpan = SPAN * 0.5;
    const x0 = CENTER[0] - halfSpan;
    const z0 = CENTER[1] - halfSpan;
    const texel = SPAN / FLOW_SIZE;

    const data = new Uint8Array(FLOW_SIZE * FLOW_SIZE * 4);
    // Initialize neutral velocity (128, 128), zero foam (0), dry/solid (255) by default;
    // open water pixels will overwrite A to 0 (or partial near obstacles/shores).
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 128;
      data[i + 1] = 128;
      data[i + 2] = 0;
      data[i + 3] = 255;
    }

    // 1. Detect steep drops along water courses (creek falls, ravine beck falls, outlet cascades).
    const drops: CascadeDrop[] = [];
    for (const course of graph.courses) {
      const P = course.line.points;
      let inDrop = false;
      let startIdx = 0;
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i], b = P[i + 1];
        const run = Math.hypot(b[0] - a[0], b[1] - a[1]) || 0.01;
        const slope = (a[2] - b[2]) / run;
        if (slope > 0.32) {
          if (!inDrop) { inDrop = true; startIdx = i; }
        } else if (inDrop) {
          const topP = P[startIdx], botP = P[i];
          const dy = topP[2] - botP[2];
          if (dy >= 0.9) {
            const dx = botP[0] - topP[0], dz = botP[1] - topP[1];
            const dLen = Math.hypot(dx, dz) || 1;
            drops.push({
              id: course.id,
              top: new THREE.Vector3(topP[0], topP[2], topP[1]),
              bot: new THREE.Vector3(botP[0], botP[2], botP[1]),
              dirX: dx / dLen,
              dirZ: dz / dLen,
              width: (topP[3] + botP[3]) * 0.5,
              drop: dy,
            });
          }
          inDrop = false;
        }
      }
      if (inDrop) {
        const topP = P[startIdx], botP = P[P.length - 1];
        const dy = topP[2] - botP[2];
        if (dy >= 0.9) {
          const dx = botP[0] - topP[0], dz = botP[1] - topP[1];
          const dLen = Math.hypot(dx, dz) || 1;
          drops.push({
            id: course.id,
            top: new THREE.Vector3(topP[0], topP[2], topP[1]),
            bot: new THREE.Vector3(botP[0], botP[2], botP[1]),
            dirX: dx / dLen,
            dirZ: dz / dLen,
            width: (topP[3] + botP[3]) * 0.5,
            drop: dy,
          });
        }
      }
    }
    state.drops = drops;

    // 2. Collect static obstacles near any water body into a coarse spatial hash (16m cells) for fast queries.
    const obstacles: WaterObstacle[] = [];
    const obsGrid = new Map<number, WaterObstacle[]>();
    const cellKey = (cx: number, cz: number) => cx * 4096 + cz;

    const waterBoxes: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
    for (const c of graph.courses) {
      waterBoxes.push({ minX: c.line.minX - 10, maxX: c.line.maxX + 10, minZ: c.line.minZ - 10, maxZ: c.line.maxZ + 10 });
    }
    for (const p of graph.pools) {
      const r = Math.max(p.rx, p.rz) + 8;
      waterBoxes.push({ minX: p.x - r, maxX: p.x + r, minZ: p.z - r, maxZ: p.z + r });
    }
    for (const l of graph.lakes) {
      waterBoxes.push({ minX: l.minX - 12, maxX: l.maxX + 12, minZ: l.minZ - 12, maxZ: l.maxZ + 12 });
    }
    const nearAnyWater = (x: number, z: number, r: number) => {
      for (let i = 0; i < waterBoxes.length; i++) {
        const b = waterBoxes[i];
        if (x + r >= b.minX && x - r <= b.maxX && z + r >= b.minZ && z - r <= b.maxZ) return true;
      }
      return false;
    };

    for (const w of level.wallColliders) {
      const r = w.radius ?? Math.hypot(w.halfW ?? 0, w.halfD ?? 0);
      if (r < 0.15 || r > 14) continue;
      if (!nearAnyWater(w.cx, w.cz, r + 3)) continue;
      const obs: WaterObstacle = { x: w.cx, z: w.cz, r, minY: w.minY ?? -99, maxY: w.maxY };
      obstacles.push(obs);
      const pad = r + 5;
      const cx0 = Math.floor((w.cx - pad) / 16), cx1 = Math.floor((w.cx + pad) / 16);
      const cz0 = Math.floor((w.cz - pad) / 16), cz1 = Math.floor((w.cz + pad) / 16);
      for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) {
        const k = cellKey(cx, cz);
        let list = obsGrid.get(k);
        if (!list) obsGrid.set(k, list = []);
        list.push(obs);
      }
    }
    state.obstacles = obstacles;

    const toIx = (x: number) => Math.max(0, Math.min(FLOW_SIZE - 1, Math.floor((x - x0) / texel)));
    const toIz = (z: number) => Math.max(0, Math.min(FLOW_SIZE - 1, Math.floor((z - z0) / texel)));
    const encodeVel = (v: number) => Math.max(0, Math.min(255, Math.round((MU.clamp(v / MAX_SPEED, -1, 1) * 0.5 + 0.5) * 255)));

    // Helper: apply 2D potential-flow deflection + wake foam around nearby solid obstacles.
    const applyObstacles = (x: number, z: number, waterY: number, baseVx: number, baseVz: number, baseFoam: number) => {
      const speed = Math.hypot(baseVx, baseVz);
      let vx = baseVx, vz = baseVz;
      let foam = baseFoam;
      let solid = 0;

      const list = obsGrid.get(cellKey(Math.floor(x / 16), Math.floor(z / 16)));
      if (list) {
        const fx = speed > 0.05 ? baseVx / speed : 0;
        const fz = speed > 0.05 ? baseVz / speed : 0;
        for (let i = 0; i < list.length; i++) {
          const o = list[i];
          if (o.maxY < waterY - 0.15 || o.minY > waterY + 1.2) continue;
          const dx = x - o.x, dz = z - o.z;
          const d2 = dx * dx + dz * dz;
          const reach = o.r + 4.2;
          if (d2 > reach * reach) continue;
          const d = Math.sqrt(d2) || 0.001;
          const nx = dx / d, nz = dz / d;

          // Solid mask for wave reflection
          const sMask = 1 - MU.smoothstep(d, o.r - 0.25, o.r + 0.45);
          if (sMask > solid) solid = sMask;

          if (speed > 0.15) {
            // 2D cylinder potential-flow dipole deflection:
            // u_deflected = u - (R/r)^2 * (2*(u·n)*n - u)
            const effR = o.r + 0.35;
            const ratio = Math.min(1.0, effR / Math.max(d, effR * 0.65));
            const r2 = ratio * ratio;
            const uDotN = baseVx * nx + baseVz * nz;
            vx -= r2 * (2 * uDotN * nx - baseVx) * 0.88;
            vz -= r2 * (2 * uDotN * nz - baseVz) * 0.88;

            // Along-flow projection: negative = upstream face, positive = downstream wake
            const along = dx * fx + dz * fz;
            const across = Math.abs(-dx * fz + dz * fx);
            const speedNorm = MU.clamp(speed / 3.2, 0.25, 1.35);

            // Upstream whitewater pillow where water hits the front of a boulder/log
            if (along < 0.4 && d < o.r + 1.7) {
              const front = MU.clamp(-along / (o.r + 0.8), 0, 1);
              const prox = 1 - MU.smoothstep(d, o.r * 0.75, o.r + 1.65);
              foam = Math.max(foam, prox * (0.45 + 0.55 * front) * speedNorm);
            }

            // Downstream trailing V-wake foam behind obstacles
            if (along > -0.2 && along < o.r + 5.2) {
              const wakeHalf = o.r * 0.78 + along * 0.24;
              const edgeBand = 1 - MU.smoothstep(Math.abs(across - wakeHalf * 0.82), 0.15, 0.95);
              const centerFill = (1 - MU.smoothstep(across, 0, wakeHalf)) * 0.45;
              const fadeDown = 1 - MU.smoothstep(along, o.r * 0.5, o.r + 5.0);
              foam = Math.max(foam, Math.max(edgeBand, centerFill) * fadeDown * 0.75 * speedNorm);
            }
          }
        }
      }
      return { vx, vz, foam: MU.clamp(foam, 0, 1), solid: MU.clamp(solid, 0, 1) };
    };

    // 3. Rasterize running water courses (creek, veil, beck, outlet).
    for (const course of graph.courses) {
      const { line } = course;
      const P = line.points;
      const pad = 8;
      const ix0 = toIx(line.minX - pad), ix1 = toIx(line.maxX + pad);
      const iz0 = toIz(line.minZ - pad), iz1 = toIz(line.maxZ + pad);

      for (let iz = iz0; iz <= iz1; iz++) {
        const z = z0 + (iz + 0.5) * texel;
        for (let ix = ix0; ix <= ix1; ix++) {
          const x = x0 + (ix + 0.5) * texel;
          const hit = line.nearest(x, z);
          if (!hit) continue;
          const halfW = hit.v(3);
          if (hit.d > halfW + 2.2) continue;
          const waterY = hit.v(2);
          const groundY = graph.getGroundHeight(x, z);
          if (groundY !== null && groundY > waterY + 0.35) continue;

          const p = line.at(hit.s);
          // Local steepness from neighboring polyline points
          const pNext = line.at(Math.min(line.length, hit.s + 2));
          const pPrev = line.at(Math.max(0, hit.s - 2));
          const run = Math.hypot(pNext.x - pPrev.x, pNext.z - pPrev.z) || 1;
          const steep = MU.clamp((pPrev.y - pNext.y) / run * 1.5, 0, 1);
          // Slightly faster in channel center than at banks
          const bankFactor = 1 - 0.32 * MU.smoothstep(hit.d, halfW * 0.45, halfW + 0.5);
          const speed = (1.5 + 4.5 * steep) * bankFactor;

          const depth = groundY !== null ? Math.max(0, waterY - groundY) : 1.0;
          const shoreFoam = (1 - MU.smoothstep(depth, 0.02, 0.28)) * 0.45;
          const rapidFoam = steep * 0.72;
          const res = applyObstacles(x, z, waterY, p.tx * speed, p.tz * speed, Math.max(shoreFoam, rapidFoam));

          const shoreSolid = groundY !== null ? 1 - MU.smoothstep(depth, 0.0, 0.16) : 0;
          const off = (iz * FLOW_SIZE + ix) * 4;
          data[off] = encodeVel(res.vx);
          data[off + 1] = encodeVel(res.vz);
          data[off + 2] = Math.max(data[off + 2], Math.round(res.foam * 255));
          data[off + 3] = Math.min(data[off + 3], Math.round(Math.max(res.solid, shoreSolid) * 255));
        }
      }
    }

    // 4. Rasterize pools (alpine tarn & waterfall plunge pool).
    const falls = graph.plan.falls;
    const creekHead = graph.courses.find(c => c.id === 'creek')?.line.at(0);
    for (let pi = 0; pi < graph.pools.length; pi++) {
      const pool = graph.pools[pi];
      const isTarn = pi === 0;
      const isPlunge = pi === 1;
      const rMax = Math.max(pool.rx, pool.rz) * 1.25 + 3;
      const ix0 = toIx(pool.x - rMax), ix1 = toIx(pool.x + rMax);
      const iz0 = toIz(pool.z - rMax), iz1 = toIz(pool.z + rMax);
      const cp = Math.cos(pool.yaw), sp = Math.sin(pool.yaw);

      for (let iz = iz0; iz <= iz1; iz++) {
        const z = z0 + (iz + 0.5) * texel;
        for (let ix = ix0; ix <= ix1; ix++) {
          const x = x0 + (ix + 0.5) * texel;
          const dx = x - pool.x, dz = z - pool.z;
          const u = (dx * cp - dz * sp) / pool.rx;
          const v = (dx * sp + dz * cp) / pool.rz;
          const rad = Math.hypot(u, v);
          if (rad > 1.22) continue;

          const groundY = graph.getGroundHeight(x, z);
          const depth = groundY !== null ? Math.max(0, pool.level - groundY) : 0.8;
          if (depth <= 0.0) continue;

          let vx = 0, vz = 0, baseFoam = 0;
          if (isTarn && creekHead) {
            // Gentle draw toward the creek outlet
            const toX = creekHead.x - x, toZ = creekHead.z - z;
            const dOut = Math.hypot(toX, toZ) || 1;
            const pull = (1 - MU.smoothstep(dOut, 3, 18)) * 1.4;
            vx = (toX / dOut) * pull;
            vz = (toZ / dOut) * pull;
          } else if (isPlunge) {
            // Radial outward surge from waterfall plunge point with a focused whitewater core
            const dPlunge = Math.hypot(dx, dz) || 1;
            const surge = (1 - MU.smoothstep(dPlunge, 1.2, pool.rx * 1.05)) * 2.2;
            vx = (dx / dPlunge) * surge + falls.out[0] * 0.55;
            vz = (dz / dPlunge) * surge + falls.out[1] * 0.55;
            baseFoam = (1 - MU.smoothstep(dPlunge, 0.7, 2.8)) * 0.72;
          }

          const res = applyObstacles(x, z, pool.level, vx, vz, baseFoam);
          const shoreSolid = 1 - MU.smoothstep(depth, 0.0, 0.14);
          const off = (iz * FLOW_SIZE + ix) * 4;
          // Preserve stronger existing stream velocity where creek/veil leaves the pool
          const curSpeed = Math.hypot((data[off] / 255) * 2 - 1, (data[off + 1] / 255) * 2 - 1);
          if (curSpeed < 0.08 || isPlunge) {
            data[off] = encodeVel(res.vx);
            data[off + 1] = encodeVel(res.vz);
          }
          data[off + 2] = Math.max(data[off + 2], Math.round(res.foam * 255));
          data[off + 3] = Math.min(data[off + 3], Math.round(Math.max(res.solid, shoreSolid) * 255));
        }
      }
    }

    // 5. Rasterize lakes (solid shoreline, island, dock pilings mask for wave reflection + gentle inlet flow).
    for (const lake of graph.lakes) {
      const ix0 = toIx(lake.minX - 6), ix1 = toIx(lake.maxX + 6);
      const iz0 = toIz(lake.minZ - 6), iz1 = toIz(lake.maxZ + 6);
      for (let iz = iz0; iz <= iz1; iz++) {
        const z = z0 + (iz + 0.5) * texel;
        for (let ix = ix0; ix <= ix1; ix++) {
          const x = x0 + (ix + 0.5) * texel;
          const shoreD = lake.shore(x, z);
          if (shoreD > 3.0) continue;
          const groundY = graph.getGroundHeight(x, z);
          const depth = groundY !== null ? Math.max(0, lake.level - groundY) : 2.0;
          const shoreSolid = depth <= 0.03 ? 1.0 : 1 - MU.smoothstep(depth, 0.03, 0.25);
          // Check pier pilings / boulders near the lake
          const res = applyObstacles(x, z, lake.level, 0, 0, 0);
          const pierMask = level.pier?.inside && level.pier.inside(x, z, -0.1) > 0 ? 0.35 : 0;
          const solid = Math.max(shoreSolid, res.solid, pierMask);

          const off = (iz * FLOW_SIZE + ix) * 4;
          // Keep inlet stream velocity if already written, otherwise calm
          if (data[off + 3] === 255) {
            data[off] = 128;
            data[off + 1] = 128;
          }
          data[off + 3] = Math.min(data[off + 3], Math.round(solid * 255));
        }
      }
    }

    // 6. Collect high-turbulence boulder impact spots along fast water for Phase 2 splash emitters.
    const spots: TurbulenceSpot[] = [];
    for (const o of obstacles) {
      if (o.r < 0.45 || o.r > 3.5) continue;
      const hitCourse = graph.courses.find(c => {
        const n = c.line.nearest(o.x, o.z);
        return n && n.d < n.v(3) + 0.5 && o.maxY > n.v(2) + 0.05 && o.minY < n.v(2) + 0.2;
      });
      if (!hitCourse) continue;
      const n = hitCourse.line.nearest(o.x, o.z)!;
      const p = hitCourse.line.at(n.s);
      const pNext = hitCourse.line.at(Math.min(hitCourse.line.length, n.s + 2));
      const pPrev = hitCourse.line.at(Math.max(0, n.s - 2));
      const run = Math.hypot(pNext.x - pPrev.x, pNext.z - pPrev.z) || 1;
      const steep = MU.clamp((pPrev.y - pNext.y) / run * 1.5, 0, 1);
      const speed = 1.5 + 4.5 * steep;
      if (speed < 1.9 && o.r < 0.9) continue;
      // Place splash spot on the upstream face of the boulder
      spots.push({
        x: o.x - p.tx * (o.r * 0.85),
        y: p.y + 0.06,
        z: o.z - p.tz * (o.r * 0.85),
        dirX: -p.tx,
        dirZ: -p.tz,
        strength: MU.clamp((speed / 4.0) * (0.65 + o.r * 0.3), 0.35, 1.3),
      });
    }
    state.turbulenceSpots = spots;

    const tex = new THREE.DataTexture(data, FLOW_SIZE, FLOW_SIZE, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;

    state.flowData = data;
    state.flowTex = tex;
    uniforms.waterFlow.value = tex;
    return tex;
  }

  // ------------------------------------------------------- INSTANCED SPLASHES & MIST
  const MAX_DROPS = 360;
  const MAX_MIST = 160;
  const _dummy = new THREE.Object3D();
  const _veilUniform = { value: 1.0 };

  interface ContinuousEmitter {
    x: number;
    y: number;
    z: number;
    dirX: number;
    dirZ: number;
    spread: number;
    rate: number;
    mistRate: number;
    speed: number;
    scale: number;
    farRange: number;
    accumDrop: number;
    accumMist: number;
    isGrotto?: boolean;
  }

  class SplashSystem {
    dropMesh: THREE.InstancedMesh;
    mistMesh: THREE.InstancedMesh;
    // SOA buffers for droplets
    dPx = new Float32Array(MAX_DROPS);
    dPy = new Float32Array(MAX_DROPS);
    dPz = new Float32Array(MAX_DROPS);
    dVx = new Float32Array(MAX_DROPS);
    dVy = new Float32Array(MAX_DROPS);
    dVz = new Float32Array(MAX_DROPS);
    dAge = new Float32Array(MAX_DROPS);
    dLife = new Float32Array(MAX_DROPS);
    dScale = new Float32Array(MAX_DROPS);
    dActive = new Uint8Array(MAX_DROPS);
    dCursor = 0;

    // SOA buffers for mist puffs
    mPx = new Float32Array(MAX_MIST);
    mPy = new Float32Array(MAX_MIST);
    mPz = new Float32Array(MAX_MIST);
    mVx = new Float32Array(MAX_MIST);
    mVy = new Float32Array(MAX_MIST);
    mVz = new Float32Array(MAX_MIST);
    mAge = new Float32Array(MAX_MIST);
    mLife = new Float32Array(MAX_MIST);
    mScale = new Float32Array(MAX_MIST);
    mGrotto = new Uint8Array(MAX_MIST);
    mActive = new Uint8Array(MAX_MIST);
    mCursor = 0;

    emitters: ContinuousEmitter[] = [];
    rngState = 1337;

    constructor(scene: THREE.Scene) {
      const { paint } = QA;

      // Crisp painterly droplets / foam beads
      const dropGeo = new THREE.IcosahedronGeometry(0.13, 0);
      const dropMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { ...paint.uniforms },
        vertexShader: `
          varying vec3 vWorldPos;
          varying float vShade;
          void main() {
            vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vShade = normalize(normal).y * 0.5 + 0.5;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          varying vec3 vWorldPos;
          varying float vShade;
          ${paint.common}
          void main() {
            vec3 p = vWorldPos;
            float beam = sunlight(p, vec3(0., 1., 0.), 2.0);
            vec3 base = mix(vec3(.74, .88, .94), vec3(.98, .99, .97), edge(vShade, .45, .18));
            vec3 c = base * mix(vec3(.76, .84, .95), vec3(1.04, 1.02, .98), beam);
            gl_FragColor = vec4(air(c, p), 0.88);
          }
        `,
      });
      this.dropMesh = new THREE.InstancedMesh(dropGeo, dropMat, MAX_DROPS);
      this.dropMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.dropMesh.frustumCulled = false;
      this.dropMesh.userData.noShadow = true;
      this.dropMesh.renderOrder = 4;
      this.dropMesh.count = 0;
      scene.add(this.dropMesh);

      // Soft painterly mist / waterfall boil puffs (thins via uVeil inside the grotto)
      const mistGeo = new THREE.DodecahedronGeometry(0.55, 1);
      const mistAlpha = new THREE.InstancedBufferAttribute(new Float32Array(MAX_MIST), 1);
      mistAlpha.setUsage(THREE.DynamicDrawUsage);
      mistGeo.setAttribute('aAlpha', mistAlpha);
      const mistMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { ...paint.uniforms, uVeil: _veilUniform },
        vertexShader: `
          attribute float aAlpha;
          varying vec3 vWorldPos;
          varying float vAlpha;
          varying float vUp;
          void main() {
            vAlpha = aAlpha;
            vUp = normalize(normal).y * 0.5 + 0.5;
            vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uVeil;
          varying vec3 vWorldPos;
          varying float vAlpha;
          varying float vUp;
          ${paint.common}
          void main() {
            if (vAlpha <= 0.005) discard;
            vec3 p = vWorldPos;
            vec4 area = texture2D(region, mapUv(p.xz));
            float beam = sunlight(p, vec3(0., 1., 0.), 2.5);
            vec3 c = mix(vec3(.78, .88, .94), vec3(.98, .99, .97), .35 + .65 * vUp);
            c *= mix(vec3(.74, .82, .94), vec3(1.03, 1.01, .97), beam);
            c = lamp(c, p, area.r);
            gl_FragColor = vec4(air(c, p), vAlpha);
          }
        `,
      });
      this.mistMesh = new THREE.InstancedMesh(mistGeo, mistMat, MAX_MIST);
      this.mistMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.mistMesh.frustumCulled = false;
      this.mistMesh.userData.noShadow = true;
      this.mistMesh.renderOrder = 4;
      this.mistMesh.count = 0;
      scene.add(this.mistMesh);
      state.effectMeshes.push(this.dropMesh, this.mistMesh);
    }

    rand() {
      let a = (this.rngState = (this.rngState + 0x6d2b79f5) | 0);
      a = Math.imul(a ^ (a >>> 15), 1 | a);
      a = (a + Math.imul(a ^ (a >>> 7), 61 | a)) ^ a;
      return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
    }

    addEmitter(e: Omit<ContinuousEmitter, 'accumDrop' | 'accumMist'>) {
      this.emitters.push({ ...e, accumDrop: this.rand(), accumMist: this.rand() });
    }

    spawnDrop(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, scale: number) {
      const i = this.dCursor;
      this.dCursor = (this.dCursor + 1) % MAX_DROPS;
      this.dPx[i] = x; this.dPy[i] = y; this.dPz[i] = z;
      this.dVx[i] = vx; this.dVy[i] = vy; this.dVz[i] = vz;
      this.dAge[i] = 0; this.dLife[i] = life; this.dScale[i] = scale;
      this.dActive[i] = 1;
    }

    spawnMist(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, scale: number, isGrotto = false) {
      const i = this.mCursor;
      this.mCursor = (this.mCursor + 1) % MAX_MIST;
      this.mPx[i] = x; this.mPy[i] = y; this.mPz[i] = z;
      this.mVx[i] = vx; this.mVy[i] = vy; this.mVz[i] = vz;
      this.mAge[i] = 0; this.mLife[i] = life; this.mScale[i] = scale;
      this.mGrotto[i] = isGrotto ? 1 : 0;
      this.mActive[i] = 1;
    }

    burst(x: number, y: number, z: number, strength = 1, kind: 'plunge' | 'wade' | 'oar' | 'fish' = 'wade') {
      const q = state.quality;
      const count = Math.max(2, Math.round((kind === 'plunge' ? 22 : kind === 'oar' ? 7 : kind === 'fish' ? 8 : 9) * strength * q));
      const upBase = kind === 'plunge' ? 4.8 : kind === 'fish' ? 3.2 : kind === 'oar' ? 2.1 : 2.5;
      const spreadBase = kind === 'plunge' ? 3.4 : kind === 'fish' ? 1.4 : kind === 'oar' ? 2.2 : 2.0;
      for (let i = 0; i < count; i++) {
        const a = this.rand() * Math.PI * 2;
        const spd = (0.35 + this.rand() * 0.75) * spreadBase * Math.sqrt(strength);
        const vy = (0.55 + this.rand() * 0.65) * upBase * Math.sqrt(strength);
        this.spawnDrop(
          x + Math.cos(a) * 0.2,
          y + 0.05,
          z + Math.sin(a) * 0.2,
          Math.cos(a) * spd,
          vy,
          Math.sin(a) * spd,
          0.35 + this.rand() * 0.35,
          (kind === 'plunge' ? 1.1 : 0.75) * (0.7 + this.rand() * 0.6)
        );
      }
      if (kind === 'plunge' || (kind === 'oar' && strength > 0.5)) {
        const mCount = kind === 'plunge' ? 4 : 1;
        for (let i = 0; i < mCount; i++) {
          const a = this.rand() * Math.PI * 2;
          this.spawnMist(
            x + Math.cos(a) * 0.35,
            y + 0.15,
            z + Math.sin(a) * 0.35,
            Math.cos(a) * 0.7,
            0.9 + this.rand() * 0.6,
            Math.sin(a) * 0.7,
            0.7 + this.rand() * 0.45,
            (kind === 'plunge' ? 0.95 : 0.45) * strength
          );
        }
      }
    }

    update(dt: number, cameraPos: THREE.Vector3, behindFalls: boolean) {
      if (dt <= 0) return;
      _veilUniform.value += ((behindFalls ? 0.18 : 1.0) - _veilUniform.value) * Math.min(1, dt * 8);
      const q = state.quality;

      // 1. Step continuous emitters (distance culled to camera)
      for (let i = 0; i < this.emitters.length; i++) {
        const e = this.emitters[i];
        const dx = e.x - cameraPos.x, dz = e.z - cameraPos.z;
        const d2 = dx * dx + dz * dz;
        const maxR = e.farRange;
        if (d2 > maxR * maxR) continue;
        const distFade = 1 - MU.smoothstep(Math.sqrt(d2), maxR * 0.55, maxR);
        const effQ = q * distFade;

        if (e.rate > 0) {
          e.accumDrop += dt * e.rate * effQ;
          const n = Math.min(6, e.accumDrop | 0);
          e.accumDrop -= n;
          for (let k = 0; k < n; k++) {
            const a = this.rand() * Math.PI * 2;
            const r = this.rand() * e.spread;
            const outSpd = (0.4 + this.rand() * 0.85) * e.speed;
            this.spawnDrop(
              e.x + Math.cos(a) * r,
              e.y + this.rand() * 0.2,
              e.z + Math.sin(a) * r,
              e.dirX * outSpd + (this.rand() - 0.5) * e.speed * 0.9,
              (0.65 + this.rand() * 0.75) * e.speed,
              e.dirZ * outSpd + (this.rand() - 0.5) * e.speed * 0.9,
              0.38 + this.rand() * 0.36,
              e.scale * (0.65 + this.rand() * 0.7)
            );
          }
        }
        if (e.mistRate > 0) {
          e.accumMist += dt * e.mistRate * effQ;
          const m = Math.min(3, e.accumMist | 0);
          e.accumMist -= m;
          for (let k = 0; k < m; k++) {
            const a = this.rand() * Math.PI * 2;
            const r = this.rand() * e.spread * 0.9;
            this.spawnMist(
              e.x + Math.cos(a) * r,
              e.y + 0.15 + this.rand() * 0.25,
              e.z + Math.sin(a) * r,
              e.dirX * (0.7 + this.rand() * 0.6) + (this.rand() - 0.5) * 0.5,
              0.85 + this.rand() * 0.9,
              e.dirZ * (0.7 + this.rand() * 0.6) + (this.rand() - 0.5) * 0.5,
              1.15 + this.rand() * 0.9,
              e.scale * (0.8 + this.rand() * 0.7),
              !!e.isGrotto
            );
          }
        }
      }

      // 2. Integrate active droplets
      let dropCount = 0;
      const g = -12.5;
      for (let i = 0; i < MAX_DROPS; i++) {
        if (!this.dActive[i]) continue;
        const age = (this.dAge[i] += dt);
        const life = this.dLife[i];
        if (age >= life) { this.dActive[i] = 0; continue; }
        this.dVy[i] += g * dt;
        const px = (this.dPx[i] += this.dVx[i] * dt);
        const py = (this.dPy[i] += this.dVy[i] * dt);
        const pz = (this.dPz[i] += this.dVz[i] * dt);
        const t = age / life;
        const env = Math.sin(t * Math.PI);
        const s = this.dScale[i] * (0.4 + 0.85 * env);
        _dummy.position.set(px, py, pz);
        _dummy.rotation.set(age * 4.5, i * 1.1, age * 3.1);
        _dummy.scale.set(s, s * (1 + Math.min(1.1, Math.abs(this.dVy[i]) * 0.14)), s);
        _dummy.updateMatrix();
        this.dropMesh.setMatrixAt(dropCount++, _dummy.matrix);
      }
      this.dropMesh.count = dropCount;
      this.dropMesh.instanceMatrix.needsUpdate = true;

      // 3. Integrate active mist puffs
      let mistCount = 0;
      const alphaAttr = this.mistMesh.geometry.getAttribute('aAlpha') as THREE.InstancedBufferAttribute;
      const alphaArr = alphaAttr.array as Float32Array;
      const grottoVeil = _veilUniform.value;
      for (let i = 0; i < MAX_MIST; i++) {
        if (!this.mActive[i]) continue;
        const age = (this.mAge[i] += dt);
        const life = this.mLife[i];
        if (age >= life) { this.mActive[i] = 0; continue; }
        const drag = Math.exp(-1.1 * dt);
        this.mVx[i] *= drag;
        this.mVz[i] *= drag;
        const px = (this.mPx[i] += this.mVx[i] * dt);
        const py = (this.mPy[i] += this.mVy[i] * dt);
        const pz = (this.mPz[i] += this.mVz[i] * dt);
        const t = age / life;
        const s = this.mScale[i] * (0.55 + t * 1.55);
        _dummy.position.set(px, py, pz);
        _dummy.rotation.set(i * 0.7 + age * 0.4, i * 1.3 + age * 0.5, 0);
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        this.mistMesh.setMatrixAt(mistCount, _dummy.matrix);
        const baseA = Math.sin(t * Math.PI) * 0.34;
        alphaArr[mistCount] = this.mGrotto[i] ? baseA * grottoVeil : baseA;
        mistCount++;
      }
      this.mistMesh.count = mistCount;
      this.mistMesh.instanceMatrix.needsUpdate = true;
      alphaAttr.needsUpdate = true;
    }
  }

  let splashSys: SplashSystem | null = null;

  // Build arched falling water curtains for steep creek/ravine/outlet drops (>= 1.6m vertical drop).
  function buildDropCurtains(scene: THREE.Scene, drops: CascadeDrop[]) {
    const bigDrops = drops.filter(d => d.drop >= 1.6);
    if (!bigDrops.length) return;
    const { paint } = QA;
    const curtainMat = paint(`
      float t = time * 2.5;
      float flowV = st.y * 2.8 - t;
      vec2 flowA = vec2(st.x * 5.5, flowV * 1.15);
      float n1 = noise(flowA + vec2(0., noise(flowA * .7) * 1.1));
      float n2 = noise(vec2(st.x * 11., flowV * 2.0) + n1 * .8);
      c = mix(vec3(.09, .38, .45), vec3(.24, .62, .66), edge(n1 * .6 + n2 * .4, .48, .12));
      float edgeFoam = (1. - smoothstep(0., .22, st.x)) + (1. - smoothstep(0., .22, 1. - st.x));
      float crestFoam = (1. - smoothstep(0., .22, st.y)) * .9 + (1. - smoothstep(0., .26, 1. - st.y)) * 1.05;
      float streakFoam = edge(n1 * n2 + .18 * sin(flowV * 5. + st.x * 9.), .50, .10);
      float foam = clamp(streakFoam * .75 + edgeFoam * .5 + crestFoam * (.75 + .3 * n2), 0., 1.);
      n = normalize(bed);
      if (dot(n, cameraPosition - p) < 0.) n = -n;
      float beam = sunlight(p, n, 2.0);
      c *= mix(vec3(.64, .74, .90), vec3(1.06, 1.03, .97), beam);
      c = mix(c, mix(vec3(.76, .86, .94), vec3(.98, .99, .96), beam), edge(foam, .46, .12));
      float edgeAlpha = smoothstep(0., .12, st.x) * smoothstep(0., .12, 1. - st.x);
      float alpha = clamp((.78 + foam * .20) * edgeAlpha, 0., .96);
    `, {
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertex: `
        float mid = sin(uv.y * 3.14159);
        float billow = sin(uv.y * 8. - time * 7.2 + uv.x * 4.5) * .08;
        p += normalize(bed + vec3(0., 1e-4, 0.)) * billow * mid;
      `,
      uniforms: { ...paint.uniforms },
      finish: `
        c = lamp(c, p, area.r);
        gl_FragColor = vec4(air(c, p), alpha);
      `,
    });

    const segsX = 6, segsY = 10;
    for (const d of bigDrops) {
      const positions: number[] = [], uvs: number[] = [], colors: number[] = [], indices: number[] = [];
      const sx = -d.dirZ, sz = d.dirX;
      const topW = d.width * 0.85, botW = d.width * 1.1;
      const arch = Math.min(0.85, 0.25 + d.drop * 0.08);
      for (let iy = 0; iy <= segsY; iy++) {
        const v = iy / segsY;
        const hFrac = Math.pow(v, 0.72);
        const yFrac = v * v * 0.70 + v * 0.30;
        const cx = MU.lerp(d.top.x, d.bot.x, hFrac) + d.dirX * Math.sin(v * Math.PI) * arch;
        const cz = MU.lerp(d.top.z, d.bot.z, hFrac) + d.dirZ * Math.sin(v * Math.PI) * arch;
        const cy = MU.lerp(d.top.y + 0.08, d.bot.y - 0.15, yFrac);
        const halfW = MU.lerp(topW, botW, v);
        for (let ix = 0; ix <= segsX; ix++) {
          const u = ix / segsX;
          const side = (u - 0.5) * 2;
          const bulge = (1 - side * side) * 0.12;
          positions.push(cx + sx * side * halfW + d.dirX * bulge, cy, cz + sz * side * halfW + d.dirZ * bulge);
          uvs.push(u, v);
          colors.push(1, 1, 1);
        }
      }
      const stride = segsX + 1;
      for (let iy = 0; iy < segsY; iy++) for (let ix = 0; ix < segsX; ix++) {
        const a = iy * stride + ix, b = (iy + 1) * stride + ix;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, curtainMat);
      mesh.userData.noShadow = true;
      mesh.renderOrder = 2;
      scene.add(mesh);
      state.effectMeshes.push(mesh);
    }
  }

  function initEffects(scene: THREE.Scene, world: WaterWorldRef) {
    splashSys = new SplashSystem(scene);
    buildDropCurtains(scene, state.drops);

    // 1. Redrock grotto waterfall: mid-shelf crash + plunge pool boil & mist
    const f = world.graph.plan.falls;
    const ox = f.out[0], oz = f.out[1];
    if (f.shelf !== undefined) {
      splashSys.addEmitter({
        x: f.x - ox * 3.0, y: f.shelf + 0.15, z: f.z - oz * 3.0,
        dirX: ox, dirZ: oz, spread: 2.2,
        rate: 22, mistRate: 4.5, speed: 2.9, scale: 1.05, farRange: 260, isGrotto: true,
      });
    }
    splashSys.addEmitter({
      x: f.x + ox * 0.2, y: f.pool + 0.15, z: f.z + oz * 0.2,
      dirX: ox, dirZ: oz, spread: 3.1,
      rate: 36, mistRate: 7.5, speed: 3.4, scale: 1.25, farRange: 260, isGrotto: true,
    });

    // 2. Creek stepped falls, Woodland 2 ravine beck falls, and outlet cascades
    for (const d of state.drops) {
      const intensity = MU.clamp(d.drop / 4.5, 0.45, 1.4);
      splashSys.addEmitter({
        x: d.bot.x, y: d.bot.y + 0.1, z: d.bot.z,
        dirX: d.dirX, dirZ: d.dirZ, spread: Math.max(0.8, d.width * 0.7),
        rate: 16 * intensity, mistRate: d.drop >= 1.6 ? 3.8 * intensity : 1.2 * intensity,
        speed: 2.0 + intensity * 1.1, scale: 0.7 + intensity * 0.45, farRange: 110,
      });
    }

    // 3. Upstream faces of high-turbulence boulders in fast water
    for (const sp of state.turbulenceSpots) {
      splashSys.addEmitter({
        x: sp.x, y: sp.y, z: sp.z,
        dirX: sp.dirX, dirZ: sp.dirZ, spread: 0.45,
        rate: 4.5 * sp.strength, mistRate: 0,
        speed: 1.5 + sp.strength * 0.9, scale: 0.55 + sp.strength * 0.25, farRange: 60,
      });
    }
  }

  function splash(x: number, y: number, z: number, strength = 1, kind: 'plunge' | 'wade' | 'oar' | 'fish' = 'wade') {
    splashSys?.burst(x, y, z, strength, kind);
  }

  function update(dt: number, cameraPos: THREE.Vector3, behindFalls = false) {
    splashSys?.update(dt, cameraPos, behindFalls);
  }

  // ------------------------------------------------------- LOCAL GPU WAVE-EQUATION SIM
  const WAVE_SIZE = 256;
  const WAVE_SPAN = 64.0;
  const WAVE_TEXEL = WAVE_SPAN / WAVE_SIZE;
  const MAX_IMPULSES = 16;

  class WaveSim {
    supported = false;
    rtA!: THREE.WebGLRenderTarget;
    rtB!: THREE.WebGLRenderTarget;
    scene!: THREE.Scene;
    camera!: THREE.OrthographicCamera;
    mat!: THREE.ShaderMaterial;
    quad!: THREE.Mesh;
    originX = 0;
    originZ = 0;
    initialized = false;
    accum = 0;
    impulses: THREE.Vector4[] = Array.from({ length: MAX_IMPULSES }, () => new THREE.Vector4(0, 0, 0, 0));
    impulseCount = 0;
    worldRef: WaterWorldRef | null = null;
    plungeClock = 0;

    init(renderer: THREE.WebGLRenderer, world: WaterWorldRef) {
      this.worldRef = world;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const isWebGL2 = renderer.capabilities.isWebGL2;
      const hasHalfFloat = isWebGL2 && !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
      if (!hasHalfFloat) {
        this.supported = false;
        uniforms.waterWaveActive.value = 0;
        return;
      }
      this.supported = true;
      const opts = {
        type: THREE.HalfFloatType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        stencilBuffer: false,
      };
      this.rtA = new THREE.WebGLRenderTarget(WAVE_SIZE, WAVE_SIZE, opts);
      this.rtB = new THREE.WebGLRenderTarget(WAVE_SIZE, WAVE_SIZE, opts);
      this.scene = new THREE.Scene();
      this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

      const { CENTER, SPAN } = QA.paint;
      const f = (v: number) => Number(v).toFixed(4);
      this.mat = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          uPrev: { value: this.rtA.texture },
          uFlow: uniforms.waterFlow,
          uOrigin: { value: new THREE.Vector4(0, 0, WAVE_SPAN, 1 / WAVE_SIZE) },
          uShift: { value: new THREE.Vector2(0, 0) },
          uImpulses: { value: this.impulses },
          uImpulseCount: { value: 0 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = vec4(position.xy, 0.0, 1.0);
          }
        `,
        fragmentShader: `
          precision highp float;
          uniform sampler2D uPrev;
          uniform sampler2D uFlow;
          uniform vec4 uOrigin;
          uniform vec2 uShift;
          uniform vec4 uImpulses[${MAX_IMPULSES}];
          uniform int uImpulseCount;
          varying vec2 vUv;

          vec2 mapUv(vec2 a) { return (a - vec2(${CENTER.map(f)})) / ${f(SPAN)} + 0.5; }

          void main() {
            vec2 px = vec2(uOrigin.w);
            vec2 prevUv = vUv + uShift;
            vec2 worldXZ = uOrigin.xy + (vUv - 0.5) * uOrigin.z;

            // Out-of-bounds after a window shift starts calm
            if (prevUv.x < 0.0 || prevUv.x > 1.0 || prevUv.y < 0.0 || prevUv.y > 1.0) {
              gl_FragColor = vec4(0.0);
              return;
            }

            float solid = texture2D(uFlow, mapUv(worldXZ)).a;
            if (solid > 0.72) {
              gl_FragColor = vec4(0.0);
              return;
            }

            vec2 cur = texture2D(uPrev, prevUv).rg;
            float h = cur.r;
            float hPrev = cur.g;

            // Sample 4 neighbors; where a neighbor is solid rock/shore/dock, reflect (Neumann boundary: use own h)
            vec2 wL = worldXZ + vec2(-uOrigin.z * px.x, 0.0);
            vec2 wR = worldXZ + vec2( uOrigin.z * px.x, 0.0);
            vec2 wD = worldXZ + vec2(0.0, -uOrigin.z * px.y);
            vec2 wU = worldXZ + vec2(0.0,  uOrigin.z * px.y);

            float hL = texture2D(uFlow, mapUv(wL)).a > 0.72 ? h : texture2D(uPrev, prevUv - vec2(px.x, 0.0)).r;
            float hR = texture2D(uFlow, mapUv(wR)).a > 0.72 ? h : texture2D(uPrev, prevUv + vec2(px.x, 0.0)).r;
            float hD = texture2D(uFlow, mapUv(wD)).a > 0.72 ? h : texture2D(uPrev, prevUv - vec2(0.0, px.y)).r;
            float hU = texture2D(uFlow, mapUv(wU)).a > 0.72 ? h : texture2D(uPrev, prevUv + vec2(0.0, px.y)).r;

            // Damped 2D wave equation tuned for realistic ~1.6 m/s ripple speed at 30Hz & 0.25m/texel
            // (slower than rowboat speed so moving forward forms a crisp, trailing V-wake).
            float lap = (hL + hR + hD + hU) * 0.25 - h;
            float damp = mix(0.990, 0.92, smoothstep(0.35, 0.72, solid));
            float hNext = (2.0 * h - hPrev + 0.20 * lap) * damp;

            // Stamp dynamic impulses (boat hull wake, oars, Ada, fish, waterfall plunge)
            for (int i = 0; i < ${MAX_IMPULSES}; i++) {
              if (i >= uImpulseCount) break;
              vec4 imp = uImpulses[i];
              vec2 d = worldXZ - imp.xy;
              float r2 = dot(d, d) / max(0.04, imp.z * imp.z);
              if (r2 < 4.0) {
                hNext += imp.w * exp(-r2 * 1.8);
              }
            }

            // Absorbing sponge border so waves vanish cleanly at the 64m simulation window edge
            vec2 edgeDist = min(vUv, 1.0 - vUv);
            float sponge = smoothstep(0.0, 0.075, min(edgeDist.x, edgeDist.y));
            hNext = clamp(hNext * sponge, -1.5, 1.5);

            // Store true physical surface slope (dh/dx, dh/dz = (hR - hL) / (2 * 0.25m)) in BA
            float gx = (hR - hL) * 2.0;
            float gz = (hU - hD) * 2.0;
            gl_FragColor = vec4(hNext, h, gx, gz);
          }
        `,
      });
      this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
      this.scene.add(this.quad);

      const prevTarget = renderer.getRenderTarget();
      renderer.setRenderTarget(this.rtA); renderer.clear();
      renderer.setRenderTarget(this.rtB); renderer.clear();
      renderer.setRenderTarget(prevTarget);
      uniforms.waterWave.value = this.rtA.texture;
    }

    addImpulse(x: number, z: number, radius: number, strength: number) {
      if (!this.supported || this.impulseCount >= MAX_IMPULSES) return;
      this.impulses[this.impulseCount++].set(x, z, radius, strength);
    }

    nearStillWater(x: number, z: number): boolean {
      const w = this.worldRef;
      if (!w) return false;
      for (const l of w.graph.lakes) {
        if (l.shore(x, z) < 70) return true;
      }
      for (const p of w.graph.pools) {
        const dx = x - p.x, dz = z - p.z;
        const r = Math.max(p.rx, p.rz) + 55;
        if (dx * dx + dz * dz < r * r) return true;
      }
      return false;
    }

    step(renderer: THREE.WebGLRenderer, dt: number, focusX: number, focusZ: number, boat?: { x: number; z: number; yaw: number; speed: number } | null) {
      if (!this.supported) return;
      if (!this.nearStillWater(focusX, focusZ)) {
        uniforms.waterWaveActive.value = 0;
        this.impulseCount = 0;
        return;
      }
      uniforms.waterWaveActive.value = 1;

      // Fixed 30Hz wave simulation cadence: natural ~1.6 m/s ripple speed, identical physics at 60Hz & 120Hz,
      // and only executes 1 out of every 4 frames on 120Hz displays.
      this.accum += Math.min(dt, 0.05);
      const STEP = 1 / 30;
      if (this.accum < STEP) return;
      this.accum = Math.min(this.accum - STEP, STEP);

      // Snap simulation window to exact texel increments to prevent sub-texel blur when scrolling.
      const snapX = Math.round(focusX / WAVE_TEXEL) * WAVE_TEXEL;
      const snapZ = Math.round(focusZ / WAVE_TEXEL) * WAVE_TEXEL;
      let shiftU = 0, shiftV = 0;
      if (this.initialized) {
        shiftU = (snapX - this.originX) / WAVE_SPAN;
        shiftV = (snapZ - this.originZ) / WAVE_SPAN;
      }
      this.originX = snapX;
      this.originZ = snapZ;
      this.initialized = true;

      // Crisp trailing V-wake when moving (calm when idle)
      if (boat && Math.abs(boat.speed) > 0.16) {
        const s = Math.sin(boat.yaw), c = Math.cos(boat.yaw);
        const dir = boat.speed >= 0 ? 1 : -1;
        const mag = MU.clamp(Math.abs(boat.speed) * 0.11, 0.05, 0.30);
        // Bow cut wave
        this.addImpulse(boat.x + s * 1.95 * dir, boat.z + c * 1.95 * dir, 0.45, mag);
        // Twin stern-quarter V-wake crests & center stern trough
        this.addImpulse(boat.x + c * 0.68 - s * 1.85 * dir, boat.z - s * 0.68 - c * 1.85 * dir, 0.48, mag * 0.9);
        this.addImpulse(boat.x - c * 0.68 - s * 1.85 * dir, boat.z + s * 0.68 - c * 1.85 * dir, 0.48, mag * 0.9);
        this.addImpulse(boat.x - s * 2.15 * dir, boat.z - c * 2.15 * dir, 0.55, -mag * 0.95);
      }

      // Continuous waterfall plunge pool waves when player is near Redrock falls
      if (this.worldRef) {
        const f = this.worldRef.graph.plan.falls;
        const dx = focusX - f.x, dz = focusZ - f.z;
        if (dx * dx + dz * dz < 65 * 65) {
          this.plungeClock += STEP;
          const jitterX = Math.sin(this.plungeClock * 7.3) * 1.4;
          const jitterZ = Math.cos(this.plungeClock * 6.1) * 1.4;
          this.addImpulse(f.x + jitterX, f.z + jitterZ, 1.5, 0.16 * Math.sin(this.plungeClock * 11.0));
        }
      }

      this.mat.uniforms.uPrev.value = this.rtA.texture;
      this.mat.uniforms.uOrigin.value.set(snapX, snapZ, WAVE_SPAN, 1 / WAVE_SIZE);
      this.mat.uniforms.uShift.value.set(shiftU, shiftV);
      this.mat.uniforms.uImpulseCount.value = this.impulseCount;

      const prevTarget = renderer.getRenderTarget();
      const prevAutoClear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setRenderTarget(this.rtB);
      renderer.render(this.scene, this.camera);
      renderer.setRenderTarget(prevTarget);
      renderer.autoClear = prevAutoClear;

      // Swap ping-pong buffers
      const tmp = this.rtA;
      this.rtA = this.rtB;
      this.rtB = tmp;

      uniforms.waterWave.value = this.rtA.texture;
      uniforms.waterWaveOrigin.value.set(snapX, snapZ, WAVE_SPAN, 1 / WAVE_SIZE);
      this.impulseCount = 0;
    }
  }

  const waveSim = new WaveSim();

  function initWaveSim(renderer: THREE.WebGLRenderer, world: WaterWorldRef) {
    waveSim.init(renderer, world);
  }

  function impulse(x: number, z: number, radius = 0.9, strength = 0.22) {
    waveSim.addImpulse(x, z, radius, strength);
  }

  function stepWaves(renderer: THREE.WebGLRenderer, dt: number, focusX: number, focusZ: number, boat?: { x: number; z: number; yaw: number; speed: number } | null) {
    waveSim.step(renderer, dt, focusX, focusZ, boat);
  }

  function sampleAmbience(x: number, z: number, falls: { x: number; z: number }) {
    let cascade = 1.6 * (1 - MU.smoothstep(Math.hypot(x - falls.x, z - falls.z), 8, 60));
    for (let i = 0; i < state.drops.length; i++) {
      const d = state.drops[i];
      const range = 14 + d.drop * 5;
      const prox = (1 - MU.smoothstep(Math.hypot(x - d.bot.x, z - d.bot.z), 3, range)) * MU.clamp(d.drop / 4.2, 0.35, 1.15);
      if (prox > cascade) cascade = prox;
    }
    const flow = sampleFlowCPU(x, z);
    const rapids = MU.clamp(flow.foam * 0.85 + Math.hypot(flow.vx, flow.vz) / MAX_SPEED * 0.45, 0, 1);
    return { cascade, rapids };
  }

  return {
    uniforms,
    state,
    buildFlowMap,
    initEffects,
    initWaveSim,
    splash,
    impulse,
    update,
    stepWaves,
    sampleFlowCPU,
    sampleAmbience,
    MAX_SPEED,
  };
}
window.QuietAscent.Water = createWaterModule(window.QuietAscent);

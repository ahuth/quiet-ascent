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
            // Radial outward surge from waterfall plunge point
            const dPlunge = Math.hypot(dx, dz) || 1;
            const surge = (1 - MU.smoothstep(dPlunge, 1.5, pool.rx * 1.1)) * 2.4;
            vx = (dx / dPlunge) * surge + falls.out[0] * 0.6;
            vz = (dz / dPlunge) * surge + falls.out[1] * 0.6;
            baseFoam = (1 - MU.smoothstep(dPlunge, 1.2, 4.8)) * 0.85;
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

  return {
    uniforms,
    state,
    buildFlowMap,
    sampleFlowCPU,
    MAX_SPEED,
  };
}
window.QuietAscent.Water = createWaterModule(window.QuietAscent);

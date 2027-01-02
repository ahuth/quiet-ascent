// Quiet Ascent — Spatial Placement, Surface Projection & Invariant Helpers
// Keeps props anchored to platforms/terrain and enforces placement rules at build time.
function createPlacement() {

  interface Ground {
    getGrottoGroundHeight(x: number, z: number): number | null;
    getWaterLevel?(x: number, z: number, y: number): number | null;
    waterLevel?: number;
  }
  interface PlacementOptions {
    inset?: number; maxY?: number; strict?: boolean; label?: string; minAboveWater?: number;
    yOffset?: number; footprintRadius?: number; maxSlope?: number; embed?: number;
    allowPlatforms?: boolean; maxFootprintDrop?: number; minDepth?: number; fallbackBottom?: number;
  }
  interface HabitatOptions {
    minSpacing?: number; strict?: boolean; placed?: XZ[]; allowOverride?: boolean;
    exclude?: (x: number, z: number, y: number) => boolean;
    _grid?: Map<number, XZ[]> | null; maxAttempts?: number;
  }
  interface HabitatRule {
    minSpacing?: number; minAboveWater: number; maxAboveWater?: number; maxSlope?: number;
  }

  // End planes of a boardwalk in span-local coordinates. Square ends have zero slope.
  function minDeckZ(p: RectDeck, x: number) { return -p.halfD + (p.cut ? x * p.cut.end : 0); }
  function maxDeckZ(p: RectDeck, x: number) { return p.halfD + (p.cut ? x * p.cut.start : 0); }

  function pointInsidePlatform(platform: Platform, x: number, z: number, inset = 0) {
    if (!platform || !platform.position) return false;
    const dx = x - platform.position.x;
    const dz = z - platform.position.z;
    if (platform.type === 'cylinder') {
      const r = Math.max(0, platform.radius - inset);
      return dx * dx + dz * dz <= r * r + 1e-6;
    }
    if (platform.type === 'box') {
      const rot = platform.rotationY || 0;
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      const hw = Math.max(0, platform.halfW - inset);
      return Math.abs(lx) <= hw + 1e-6 && lz >= minDeckZ(platform, lx) + inset - 1e-6 &&
        lz <= maxDeckZ(platform, lx) - inset + 1e-6;
    }
    return false;
  }

  // Returns the highest solid surface (platform or terrain) at (x, z), optionally <= maxY.
  function surfaceAt(world: Ground, platforms: Platform[] | null, x: number, z: number, opts: PlacementOptions = {}) {
    const inset = opts.inset || 0;
    const maxY = opts.maxY !== undefined ? opts.maxY : Infinity;
    let best = null;

    if (platforms) {
      for (let i = 0; i < platforms.length; i++) {
        const plat = platforms[i];
        if (plat.topY > maxY) continue;
        if (!pointInsidePlatform(plat, x, z, inset)) continue;
        if (!best || plat.topY > best.y) {
          best = { y: plat.topY, surface: plat.surface || 'stone', kind: 'platform', platform: plat };
        }
      }
    }

    if (world && world.getGrottoGroundHeight) {
      const gy = world.getGrottoGroundHeight(x, z);
      if (gy !== null && gy <= maxY && (!best || gy > best.y)) {
        best = { y: gy, surface: 'terrain', kind: 'terrain', platform: null };
      }
    }

    return best;
  }

  // Computes a world-space point anchored inside a platform's local footprint.
  // Box platforms: { u, v, yOffset } with u, v in [-1, 1] (or { localX, localZ }).
  // Cylinder platforms: { angle, rFrac, yOffset } with rFrac in [0, 1].
  function pointOnPlatform(platform: Platform, spec: {localX?: number, localZ?: number, u?: number, v?: number, angle?: number, rFrac?: number, yOffset?: number, allowOutside?: boolean} = {}) {
    if (!platform || !platform.position) {
      throw new Error('Placement.pointOnPlatform: platform is required');
    }
    const yOffset = spec.yOffset || 0;
    const allowOutside = Boolean(spec.allowOutside);

    if (platform.type === 'box') {
      const lx = spec.localX !== undefined ? spec.localX : (spec.u || 0) * platform.halfW;
      const lo = minDeckZ(platform, lx), hi = maxDeckZ(platform, lx);
      const lz = spec.localZ !== undefined ? spec.localZ : lo + ((spec.v || 0) + 1) * 0.5 * (hi - lo);
      if (!allowOutside && (Math.abs(lx) > platform.halfW + 1e-4 || lz < lo - 1e-4 || lz > hi + 1e-4)) {
        throw new Error(
          `Placement.pointOnPlatform: local (${lx.toFixed(2)}, ${lz.toFixed(2)}) exceeds box bounds ` +
            `(${platform.halfW.toFixed(2)}, ${platform.halfD.toFixed(2)})`
        );
      }
      const rot = platform.rotationY || 0;
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      return new THREE.Vector3(
        platform.position.x + lx * cosR + lz * sinR,
        platform.topY + yOffset,
        platform.position.z - lx * sinR + lz * cosR
      );
    }

    if (platform.type === 'cylinder') {
      const angle = spec.angle || 0;
      const rFrac = spec.rFrac !== undefined ? spec.rFrac : 0.78;
      if (!allowOutside && (rFrac < 0 || rFrac > 1 + 1e-4)) {
        throw new Error(`Placement.pointOnPlatform: rFrac=${rFrac} must be in [0, 1]`);
      }
      const r = platform.radius * rFrac;
      return new THREE.Vector3(
        platform.position.x + Math.cos(angle) * r,
        platform.topY + yOffset,
        platform.position.z + Math.sin(angle) * r
      );
    }

    throw new Error(`Placement.pointOnPlatform: unsupported platform type`);
  }

  // Returns yaw (radians, +Z forward) pointing from fromPos toward a target Vector3, platform, or { x, z }.
  function yawTowards(fromPos: XZ, target: XZ | {position: XZ}) {
    const t = 'position' in target ? target.position : target;
    if (!t || t.x === undefined || t.z === undefined) {
      throw new Error('Placement.yawTowards: target must be a Vector3, platform, or { x, z }');
    }
    return Math.atan2(t.x - fromPos.x, t.z - fromPos.z);
  }

  // Projects (x, z) onto the highest valid surface; throws in strict mode if ungrounded or underwater.
  function groundPoint(world: Ground, platforms: Platform[] | null, x: number, z: number, opts: PlacementOptions = {}) {
    const strict = opts.strict !== false;
    const label = opts.label || 'prop';
    const surf = surfaceAt(world, platforms, x, z, opts);
    if (!surf) {
      if (strict) {
        throw new Error(`Placement.groundPoint: "${label}" at (${x.toFixed(2)}, ${z.toFixed(2)}) has no surface below it`);
      }
      return null;
    }
    if (opts.minAboveWater !== undefined && world && world.waterLevel !== undefined) {
      const minY = world.waterLevel + opts.minAboveWater;
      if (surf.y < minY) {
        if (strict) {
          throw new Error(
            `Placement.groundPoint: "${label}" at (${x.toFixed(2)}, ${z.toFixed(2)}) is too close to/under water ` +
              `(y=${surf.y.toFixed(2)} < ${minY.toFixed(2)})`
          );
        }
        return null;
      }
    }
    return {
      ...surf,
      pos: new THREE.Vector3(x, surf.y + (opts.yOffset || 0), z),
    };
  }

  // Typed asset habitat, grounding & collision rules enforced at build/load time.
  // Placed world objects are solid by default; only explicitly soft clutter (e.g. reeds) opts out.
  const ASSET_RULES = {
    alder: { grounded: true, solid: true, minAboveWater: -1.3, maxSlope: 0.62, minSpacing: 5.2 },
    broadleafTree: { grounded: true, solid: true, minAboveWater: 0.2, maxSlope: 0.48, minSpacing: 3.0 },
    pineTree: { grounded: true, solid: true, minAboveWater: 1.0, maxSlope: 0.72, minSpacing: 4.5 },
    bush: { grounded: true, solid: true, minAboveWater: 0.1, maxSlope: 0.5, minSpacing: 1.1 },
    boulder: { grounded: true, solid: true, minAboveWater: -1.6, maxSlope: 0.42, minSpacing: 1.3 },
    reed: { grounded: true, solid: false, minAboveWater: -0.65, maxAboveWater: 0.9, maxSlope: 0.75 },
    signpost: { grounded: true, solid: true, minAboveWater: 0.05 },
    cairn: { grounded: true, solid: true, minAboveWater: 0.05 },
  };

  function estimateTerrainSlope(world: Ground, x: number, z: number, step = 1.2, centerY: number | undefined = undefined, earlyExitSlope = Infinity) {
    if (!world || !world.getGrottoGroundHeight) return 0;
    const hC = centerY !== undefined ? centerY : world.getGrottoGroundHeight(x, z);
    if (hC === null) return Infinity;
    const diag = step * 0.7;
    const invStep = 1 / step;
    const invDiag = 1 / Math.hypot(diag, diag);
    const offsets = [
      [step, 0, invStep], [-step, 0, invStep], [0, step, invStep], [0, -step, invStep],
      [diag, diag, invDiag], [-diag, diag, invDiag],
      [diag, -diag, invDiag], [-diag, -diag, invDiag],
    ];
    let maxSlope = 0;
    for (let i = 0; i < offsets.length; i++) {
      const [ox, oz, invD] = offsets[i];
      const hN = world.getGrottoGroundHeight(x + ox, z + oz);
      if (hN === null) return Infinity;
      const s = Math.abs(hN - hC) * invD;
      if (s > maxSlope) {
        maxSlope = s;
        if (maxSlope > earlyExitSlope) return maxSlope;
      }
    }
    return maxSlope;
  }

  // Validates whether (x, z) satisfies the habitat constraints for assetType.
  function checkHabitat(world: Ground, assetType: keyof typeof ASSET_RULES, x: number, z: number, opts: HabitatOptions = {}) {
    const rule: HabitatRule = ASSET_RULES[assetType];
    if (!rule) {
      throw new Error(`Placement.checkHabitat: unknown assetType "${assetType}"`);
    }

    // Fast spacing rejection first (pure arithmetic, 0 terrain queries)
    const minSpacing = opts.minSpacing !== undefined ? opts.minSpacing : rule.minSpacing;
    if (!opts.strict && minSpacing) {
      const minSq = minSpacing * minSpacing;
      if (opts._grid) {
        const inv = 1 / minSpacing;
        const gx = Math.floor(x * inv), gz = Math.floor(z * inv);
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            const bucket = opts._grid.get((gx + dx) * 4096 + (gz + dz));
            if (!bucket) continue;
            for (let i = 0; i < bucket.length; i++) {
              const p = bucket[i], ex = p.x - x, ez = p.z - z;
              if (ex * ex + ez * ez < minSq) {
                return { ok: false, reason: `too close to another ${assetType}`, y: null };
              }
            }
          }
        }
      } else if (opts.placed) {
        for (let i = 0; i < opts.placed.length; i++) {
          const p = opts.placed[i];
          const dx = p.x - x;
          const dz = p.z - z;
          if (dx * dx + dz * dz < minSq) {
            return { ok: false, reason: `too close to another ${assetType}`, y: null };
          }
        }
      }
    }

    const y = world && world.getGrottoGroundHeight ? world.getGrottoGroundHeight(x, z) : null;
    if (y === null) {
      const fail = { ok: false, reason: 'outside terrain bounds', y: null };
      if (opts.strict && !opts.allowOverride) {
        throw new Error(`Habitat violation for ${assetType} at (${x.toFixed(2)}, ${z.toFixed(2)}): ${fail.reason}`);
      }
      return fail;
    }

    // Fast region exclusion before expensive 8-neighbor slope checks (when not strict)
    if (!opts.strict && opts.exclude && opts.exclude(x, z, y)) {
      return { ok: false, reason: 'excluded by region filter', y };
    }

    const wl = world.getWaterLevel?.(x, z, y) ?? world.waterLevel ?? -Infinity;
    if (rule.minAboveWater !== undefined && y < wl + rule.minAboveWater) {
      const fail = {
        ok: false,
        reason: `below minAboveWater (y=${y.toFixed(2)} < ${(wl + rule.minAboveWater).toFixed(2)})`,
        y,
      };
      if (opts.strict && !opts.allowOverride) {
        throw new Error(`Habitat violation for ${assetType} at (${x.toFixed(2)}, ${z.toFixed(2)}): ${fail.reason}`);
      }
      return fail;
    }
    if (rule.maxAboveWater !== undefined && y > wl + rule.maxAboveWater) {
      const fail = {
        ok: false,
        reason: `above maxAboveWater (y=${y.toFixed(2)} > ${(wl + rule.maxAboveWater).toFixed(2)})`,
        y,
      };
      if (opts.strict && !opts.allowOverride) {
        throw new Error(`Habitat violation for ${assetType} at (${x.toFixed(2)}, ${z.toFixed(2)}): ${fail.reason}`);
      }
      return fail;
    }

    let slope = 0;
    if (rule.maxSlope !== undefined) {
      slope = estimateTerrainSlope(world, x, z, 1.2, y, rule.maxSlope);
      if (slope > rule.maxSlope) {
        const fail = { ok: false, reason: `slope too steep (${slope.toFixed(2)} > ${rule.maxSlope})`, y };
        if (opts.strict && !opts.allowOverride) {
          throw new Error(`Habitat violation for ${assetType} at (${x.toFixed(2)}, ${z.toFixed(2)}): ${fail.reason}`);
        }
        return fail;
      }
    }

    if (opts.strict) {
      if (opts.exclude && opts.exclude(x, z, y)) {
        return { ok: false, reason: 'excluded by region filter', y };
      }
      if (minSpacing && opts.placed) {
        const minSq = minSpacing * minSpacing;
        for (let i = 0; i < opts.placed.length; i++) {
          const p = opts.placed[i];
          const dx = p.x - x;
          const dz = p.z - z;
          if (dx * dx + dz * dz < minSq) {
            return { ok: false, reason: `too close to another ${assetType}`, y };
          }
        }
      }
    }

    return { ok: true, y, slope };
  }

  // Deterministically scatters up to `count` valid placements for `assetType` inside a region.
  function scatterInHabitat(world: Ground, assetType: keyof typeof ASSET_RULES, sampleFn: (rand: () => number) => [number, number], count: number, rand: () => number, opts: HabitatOptions = {}) {
    const results = [];
    const rule: HabitatRule = ASSET_RULES[assetType];
    const minSpacing = opts.minSpacing !== undefined ? opts.minSpacing : (rule && rule.minSpacing);
    const grid = minSpacing ? new Map<number, XZ[]>() : null;
    const inv = minSpacing ? 1 / minSpacing : 0;
    const addToGrid = (entry: XZ) => {
      if (!grid) return;
      const key = Math.floor(entry.x * inv) * 4096 + Math.floor(entry.z * inv);
      let b = grid.get(key);
      if (!b) grid.set(key, b = []);
      b.push(entry);
    };
    if (opts.placed) for (let i = 0; i < opts.placed.length; i++) addToGrid(opts.placed[i]);
    const checkOpts = { exclude: opts.exclude, minSpacing: opts.minSpacing, _grid: grid };
    const maxAttempts = opts.maxAttempts || Math.max(count * 12, 24);
    for (let attempt = 0; attempt < maxAttempts && results.length < count; attempt++) {
      const [x, z] = sampleFn(rand);
      const res = checkHabitat(world, assetType, x, z, checkOpts);
      if (!res.ok) continue;
      const entry = { type: assetType, x, y: res.y, z };
      results.push(entry);
      addToGrid(entry);
    }
    return results;
  }

  // Self-grounding pose solver: takes ONLY (x, z) — never a guessed Y!
  // Refuses steep slopes & underwater spots, and seats the object at the lowest terrain height
  // across its entire footprint minus `embed`, making floating items and hillside-stuck rocks impossible.
  function groundPose(world: Ground, platforms: Platform[] | null, x: number, z: number, opts: PlacementOptions = {}) {
    const r = opts.footprintRadius !== undefined ? opts.footprintRadius : 0.6;
    const maxSlope = opts.maxSlope !== undefined ? opts.maxSlope : 0.45;
    const embed = opts.embed !== undefined ? opts.embed : 0.08;
    const allowPlatforms = opts.allowPlatforms !== false;

    const surf = surfaceAt(world, allowPlatforms ? platforms : null, x, z, opts);
    if (!surf) return null;

    let minY = surf.y;
    let maxY = surf.y;

    if (surf.kind === 'terrain' && world && world.getGrottoGroundHeight) {
      const slope = estimateTerrainSlope(world, x, z, Math.max(1.0, r));
      if (slope > maxSlope) return null;

      if (r > 0.05) {
        const offsets = [[r, 0], [-r, 0], [0, r], [0, -r]];
        for (let i = 0; i < offsets.length; i++) {
          const hy = world.getGrottoGroundHeight(x + offsets[i][0], z + offsets[i][1]);
          if (hy === null) return null;
          if (hy < minY) minY = hy;
          if (hy > maxY) maxY = hy;
        }
      }
      // Reject extreme uneven creases where one edge of the footprint drops away
      if (opts.maxFootprintDrop !== undefined && maxY - minY > opts.maxFootprintDrop) {
        return null;
      }
    }

    if (opts.minAboveWater !== undefined && world && world.waterLevel !== undefined) {
      if (minY < world.waterLevel + opts.minAboveWater) return null;
    }

    const seatedY = minY - embed;
    return {
      ...surf,
      x,
      y: seatedY,
      z,
      centerY: surf.y,
      minY,
      maxY,
      pos: new THREE.Vector3(x, seatedY, z),
    };
  }

  // Computes the vertical height needed for a pillar or piling at (x, z, topY) to reach solid ground/bedrock
  // across a footprint radius (guarantees zero floating corners on sloped ground!).
  function computeBedrockDepth(world: Ground, x: number, z: number, topY: number, opts: PlacementOptions = {}) {
    const embed = opts.embed !== undefined ? opts.embed : 1.5;
    const minDepth = opts.minDepth !== undefined ? opts.minDepth : 1.0;
    const fallbackBottom = opts.fallbackBottom !== undefined ? opts.fallbackBottom : -5.0;
    const r = opts.footprintRadius || 0;
    let lowest = world && world.getGrottoGroundHeight ? world.getGrottoGroundHeight(x, z) : null;
    if (r > 0 && world && world.getGrottoGroundHeight) {
      const pts = [[r, 0], [-r, 0], [0, r], [0, -r]];
      for (let i = 0; i < pts.length; i++) {
        const hy = world.getGrottoGroundHeight(x + pts[i][0], z + pts[i][1]);
        if (hy !== null && (lowest === null || hy < lowest)) lowest = hy;
      }
    }
    const targetBottom = lowest !== null ? lowest - embed : fallbackBottom;
    return Math.max(minDepth, topY - targetBottom);
  }

  return {
    ASSET_RULES,
    minDeckZ, maxDeckZ, pointInsidePlatform,
    surfaceAt,
    pointOnPlatform,
    yawTowards,
    groundPoint,
    groundPose,
    estimateTerrainSlope,
    checkHabitat,
    scatterInHabitat,
    computeBedrockDepth,
  };
}
window.QuietAscent.Placement = createPlacement();

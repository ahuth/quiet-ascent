// Quiet Ascent — Spatial Placement, Surface Projection & Invariant Helpers
// Keeps props anchored to platforms/terrain and enforces placement rules at build time.
(function () {
  window.QuietAscent = window.QuietAscent || {};

  function pointInsidePlatform(platform, x, z, inset = 0) {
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
      const hd = Math.max(0, platform.halfD - inset);
      return Math.abs(lx) <= hw + 1e-6 && Math.abs(lz) <= hd + 1e-6;
    }
    return false;
  }

  // Returns the highest solid surface (platform or terrain) at (x, z), optionally <= maxY.
  function surfaceAt(world, platforms, x, z, opts = {}) {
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
  function pointOnPlatform(platform, spec = {}) {
    if (!platform || !platform.position) {
      throw new Error('Placement.pointOnPlatform: platform is required');
    }
    const yOffset = spec.yOffset || 0;
    const allowOutside = Boolean(spec.allowOutside);

    if (platform.type === 'box') {
      const lx = spec.localX !== undefined ? spec.localX : (spec.u || 0) * platform.halfW;
      const lz = spec.localZ !== undefined ? spec.localZ : (spec.v || 0) * platform.halfD;
      if (!allowOutside && (Math.abs(lx) > platform.halfW + 1e-4 || Math.abs(lz) > platform.halfD + 1e-4)) {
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

    throw new Error(`Placement.pointOnPlatform: unsupported platform type "${platform.type}"`);
  }

  // Returns yaw (radians, +Z forward) pointing from fromPos toward a target Vector3, platform, or { x, z }.
  function yawTowards(fromPos, target) {
    const t = target && target.position ? target.position : target;
    if (!t || t.x === undefined || t.z === undefined) {
      throw new Error('Placement.yawTowards: target must be a Vector3, platform, or { x, z }');
    }
    return Math.atan2(t.x - fromPos.x, t.z - fromPos.z);
  }

  // Projects (x, z) onto the highest valid surface; throws in strict mode if ungrounded or underwater.
  function groundPoint(world, platforms, x, z, opts = {}) {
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

  // Typed asset habitat & grounding rules enforced at build/load time.
  const ASSET_RULES = {
    broadleafTree: { grounded: true, minAboveWater: 0.2, maxSlope: 0.65, minSpacing: 3.0 },
    bush: { grounded: true, minAboveWater: 0.1, maxSlope: 0.85, minSpacing: 1.1 },
    boulder: { grounded: true, minAboveWater: -1.6, maxSlope: 1.25, minSpacing: 1.3 },
    reed: { grounded: true, minAboveWater: -0.65, maxAboveWater: 0.9, maxSlope: 0.95 },
    signpost: { grounded: true, minAboveWater: 0.05 },
    cairn: { grounded: true, minAboveWater: 0.05 },
  };

  function estimateTerrainSlope(world, x, z, step = 0.6) {
    if (!world || !world.getGrottoGroundHeight) return 0;
    const hL = world.getGrottoGroundHeight(x - step, z);
    const hR = world.getGrottoGroundHeight(x + step, z);
    const hD = world.getGrottoGroundHeight(x, z - step);
    const hU = world.getGrottoGroundHeight(x, z + step);
    if (hL === null || hR === null || hD === null || hU === null) return Infinity;
    const gx = (hR - hL) / (2 * step);
    const gz = (hU - hD) / (2 * step);
    return Math.hypot(gx, gz);
  }

  // Validates whether (x, z) satisfies the habitat constraints for assetType.
  function checkHabitat(world, assetType, x, z, opts = {}) {
    const rule = ASSET_RULES[assetType];
    if (!rule) {
      throw new Error(`Placement.checkHabitat: unknown assetType "${assetType}"`);
    }
    const y = world && world.getGrottoGroundHeight ? world.getGrottoGroundHeight(x, z) : null;
    if (y === null) {
      const fail = { ok: false, reason: 'outside terrain bounds', y: null };
      if (opts.strict && !opts.allowOverride) {
        throw new Error(`Habitat violation for ${assetType} at (${x.toFixed(2)}, ${z.toFixed(2)}): ${fail.reason}`);
      }
      return fail;
    }

    const wl = world && world.waterLevel !== undefined ? world.waterLevel : -Infinity;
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
      slope = estimateTerrainSlope(world, x, z);
      if (slope > rule.maxSlope) {
        const fail = { ok: false, reason: `slope too steep (${slope.toFixed(2)} > ${rule.maxSlope})`, y };
        if (opts.strict && !opts.allowOverride) {
          throw new Error(`Habitat violation for ${assetType} at (${x.toFixed(2)}, ${z.toFixed(2)}): ${fail.reason}`);
        }
        return fail;
      }
    }

    if (opts.exclude && opts.exclude(x, z, y)) {
      return { ok: false, reason: 'excluded by region filter', y };
    }

    const minSpacing = opts.minSpacing !== undefined ? opts.minSpacing : rule.minSpacing;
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

    return { ok: true, y, slope };
  }

  // Deterministically scatters up to `count` valid placements for `assetType` inside a region.
  function scatterInHabitat(world, assetType, sampleFn, count, rand, opts = {}) {
    const results = [];
    const existing = opts.placed ? opts.placed.slice() : [];
    const maxAttempts = opts.maxAttempts || Math.max(count * 12, 24);
    for (let attempt = 0; attempt < maxAttempts && results.length < count; attempt++) {
      const [x, z] = sampleFn(rand);
      const res = checkHabitat(world, assetType, x, z, {
        exclude: opts.exclude,
        placed: existing,
        minSpacing: opts.minSpacing,
      });
      if (!res.ok) continue;
      const entry = { type: assetType, x, y: res.y, z };
      results.push(entry);
      existing.push(entry);
    }
    return results;
  }

  // Computes the vertical height needed for a pillar or piling at (x, z, topY) to reach solid ground/bedrock.
  function computeBedrockDepth(world, x, z, topY, opts = {}) {
    const embed = opts.embed !== undefined ? opts.embed : 1.5;
    const minDepth = opts.minDepth !== undefined ? opts.minDepth : 1.0;
    const fallbackBottom = opts.fallbackBottom !== undefined ? opts.fallbackBottom : -5.0;
    const gy = world && world.getGrottoGroundHeight ? world.getGrottoGroundHeight(x, z) : null;
    const targetBottom = gy !== null ? gy - embed : fallbackBottom;
    return Math.max(minDepth, topY - targetBottom);
  }

  window.QuietAscent.Placement = {
    ASSET_RULES,
    pointInsidePlatform,
    surfaceAt,
    pointOnPlatform,
    yawTowards,
    groundPoint,
    estimateTerrainSlope,
    checkHabitat,
    scatterInHabitat,
    computeBedrockDepth,
  };
})();

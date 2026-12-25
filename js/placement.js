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

  window.QuietAscent.Placement = {
    pointInsidePlatform,
    surfaceAt,
    pointOnPlatform,
    yawTowards,
    groundPoint,
  };
})();

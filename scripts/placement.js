module.exports = function inspectPlacement(world, level) {
  const { ASSET_RULES, minDeckZ, maxDeckZ, pointInsidePlatform, surfaceAt, pointOnPlatform, checkHabitat } = window.QuietAscent.Placement;
  function hasWallColliderAt(allWalls, x, z, tol = 0.05) {
    for (let i = 0; i < allWalls.length; i++) {
      const c = allWalls[i];
      if (c.type === 'cylinder') {
        const dx = x - c.cx;
        const dz = z - c.cz;
        const r = c.radius + tol;
        if (dx * dx + dz * dz <= r * r) return true;
      } else if (c.type === 'box') {
        const dx = x - c.cx;
        const dz = z - c.cz;
        const cos = Math.cos(c.rotY || 0);
        const sin = Math.sin(c.rotY || 0);
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        if (Math.abs(lx) <= c.halfW + tol && Math.abs(lz) <= c.halfD + tol) return true;
      }
    }
    return false;
  }

  // Convex deck footprints may touch, but their interiors must stay separate.
  function decksOverlap(a, b) {
    for (const poly of [a, b]) {
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i], q = poly[(i + 1) % poly.length];
        const project = v => (v.x - p.x) * (q.z - p.z) - (v.z - p.z) * (q.x - p.x);
        const u = a.map(project), v = b.map(project);
        if (Math.max(...u) <= Math.min(...v) + 1e-5 || Math.max(...v) <= Math.min(...u) + 1e-5) return false;
      }
    }
    return true;
  }

  function validateBoardwalks(platforms, errors) {
    const decks = [];
    for (const p of platforms) {
      if (!p.cut) continue;
      const at = `Boardwalk at (${p.position.x}, ${p.position.z})`;
      // Compare the rendered deck and both edge rails to the walkable footprint.
      for (const mesh of p.mesh.children) {
        const pos = mesh.geometry.attributes.position;
        // Clipping can add interior vertices. All vertices must lie within
        // the cuts and both sides of each timber must still reach both ends.
        let left = Infinity, right = -Infinity;
        const ends = [[], []];
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i) + mesh.position.x, z = pos.getZ(i) + mesh.position.z;
          left = Math.min(left, x);
          right = Math.max(right, x);
          const lo = minDeckZ(p, x), hi = maxDeckZ(p, x);
          if (z < lo - 1e-4 || z > hi + 1e-4) {
            errors.push(at + ' has timber outside its end cuts');
            break;
          }
          if (Math.abs(z - lo) <= 1e-4) ends[0].push(x);
          if (Math.abs(z - hi) <= 1e-4) ends[1].push(x);
        }
        if (ends.some(xs => !xs.some(x => Math.abs(x-left) < 1e-4) || !xs.some(x => Math.abs(x-right) < 1e-4))) {
          errors.push(at + ' has a missing timber corner');
        }
      }
      if (p.nextSpan) {
        for (const u of [-1, 1]) {
          const a = pointOnPlatform(p, { u, v: -1 });
          const b = pointOnPlatform(p.nextSpan, { u, v: 1 });
          if (Math.hypot(a.x - b.x, a.z - b.z) > 1e-4) {
            errors.push(at + ' has mismatched corners at the next span');
            break;
          }
        }
      }
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => pointOnPlatform(p, { u, v }));
      for (const rock of platforms) {
        if (!rock.clearanceRadius || rock.topY < p.topY - p.height ||
            rock.topY - rock.height > p.topY + 0.12) continue;
        // Measure against the actual mitred edges, including their endpoints.
        const { x, z } = rock.position;
        const nearEdge = corners.some((a, i) => {
          const b = corners[(i + 1) % corners.length];
          const dx = b.x - a.x, dz = b.z - a.z;
          const t = THREE.MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
          return Math.hypot(x - a.x - t * dx, z - a.z - t * dz) < rock.clearanceRadius;
        });
        if (nearEdge || pointInsidePlatform(p, x, z)) {
          errors.push(at + ` lacks clearance from the rock at (${x}, ${z})`);
        }
      }
      for (const other of decks) {
        if (p.topY <= other.p.topY - other.p.height || other.p.topY <= p.topY - p.height) continue;
        if (decksOverlap(corners, other.corners)) errors.push(at + ' overlaps another deck');
      }
      decks.push({ p, corners });
    }
  }

  // Validates grounded props, habitat foliage, solid colliders, platform support chains, and campsite spawns.
  function validateLevel(world, level) {
    const errors = [];
    const platforms = (level && level.platforms) || [];
    const props = (level && level.placedProps) || [];
    const foliage = (world && world.placedFoliage) || [];
    const campsites = (level && level.campsites) || [];
    const allWalls = [
      ...((level && level.wallColliders) || []),
      ...((world && world.wallColliders) || []),
    ];

    // 1. Grounded props (signposts, cairns, etc.)
    for (let i = 0; i < props.length; i++) {
      const prop = props[i];
      if (!prop.grounded) continue;
      const { x, y, z } = prop.pos;
      if (prop.platform && !pointInsidePlatform(prop.platform, x, z)) {
        errors.push(`Prop[${i}] (${prop.type}) at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) is outside its anchor platform`);
        continue;
      }
      const surf = surfaceAt(world, platforms, x, z, { maxY: y + 0.25 });
      if (!surf) {
        errors.push(`Prop[${i}] (${prop.type}) at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) has no surface below it`);
        continue;
      }
      if (Math.abs(surf.y - y) > 0.15) {
        errors.push(
          `Prop[${i}] (${prop.type}) at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) floats/sinks relative to surface y=${surf.y.toFixed(2)}`
        );
      }
      const rule = ASSET_RULES[prop.type];
      if (rule && rule.minAboveWater !== undefined && world && world.waterLevel !== undefined) {
        if (y < world.waterLevel + rule.minAboveWater) {
          errors.push(`Prop[${i}] (${prop.type}) at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) is below minAboveWater`);
        }
      }
      const expectsSolid = prop.solid !== false && (!rule || rule.solid !== false);
      if (expectsSolid && !hasWallColliderAt(allWalls, x, z)) {
        errors.push(`Prop[${i}] (${prop.type}) at (${x.toFixed(2)}, ${z.toFixed(2)}) is missing a solid collider`);
      }
    }

    // 2. Habitat foliage (trees, bushes, boulders, reeds) + solid collider coverage
    for (let i = 0; i < foliage.length; i++) {
      const item = foliage[i];
      const res = checkHabitat(world, item.type, item.x, item.z);
      if (item.perched) continue; // It grows on a rock that has its own collider.
      if (!res.ok) {
        errors.push(`Foliage[${i}] (${item.type}) at (${item.x.toFixed(2)}, ${item.z.toFixed(2)}) violates habitat: ${res.reason}`);
      }
      const rule = ASSET_RULES[item.type];
      if ((!rule || rule.solid !== false) && !hasWallColliderAt(allWalls, item.x, item.z)) {
        errors.push(`Foliage[${i}] (${item.type}) at (${item.x.toFixed(2)}, ${item.z.toFixed(2)}) is missing a solid collider`);
      }
    }

    validateBoardwalks(platforms, errors);

    // 3. Platform support chains (no unanchored platforms or short pillars)
    for (let i = 0; i < platforms.length; i++) {
      const plat = platforms[i];
      const sup = plat.support;
      if (!sup || sup.kind === 'unanchored') {
        errors.push(
          `Platform[${i}] (${plat.type}/${plat.surface}) at (${plat.position.x.toFixed(2)}, ${plat.topY.toFixed(2)}, ${plat.position.z.toFixed(2)}) has no structural support`
        );
        continue;
      }
      if (sup.kind === 'floating' || sup.kind === 'shelf' || sup.kind === 'cantilever' || sup.kind === 'span' || sup.kind === 'pillar') {
        continue;
      }
      if ((sup.kind === 'bedrock' || sup.kind === 'trestle') && world && world.getGrottoGroundHeight) {
        const gy = world.getGrottoGroundHeight(plat.position.x, plat.position.z);
        if (gy !== null && sup.bottomY > gy + 0.2) {
          errors.push(
            `Platform[${i}] (${sup.kind}) at (${plat.position.x.toFixed(2)}, ${plat.topY.toFixed(2)}, ${plat.position.z.toFixed(2)}) bottomY=${sup.bottomY.toFixed(2)} stops above ground y=${gy.toFixed(2)}`
          );
        }
      }
    }

    // 4. Campsite spawns must sit on solid ground and clear of wall colliders
    for (let i = 0; i < campsites.length; i++) {
      const camp = campsites[i];
      const sp = camp.spawnPos;
      if (!sp) continue;
      const surf = surfaceAt(world, platforms, sp.x, sp.z, { maxY: sp.y + 0.35 });
      if (!surf || Math.abs(surf.y - sp.y) > 0.35) {
        errors.push(`Campsite "${camp.name}" spawn (${sp.x.toFixed(2)}, ${sp.y.toFixed(2)}, ${sp.z.toFixed(2)}) is not grounded`);
      }
      for (let w = 0; w < allWalls.length; w++) {
        const c = allWalls[w];
        if (sp.y + 0.5 < c.minY || sp.y > c.maxY) continue;
        if (c.type === 'cylinder') {
          const d = Math.hypot(sp.x - c.cx, sp.z - c.cz);
          if (d < c.radius) {
            errors.push(`Campsite "${camp.name}" spawn overlaps cylinder collider at (${c.cx.toFixed(2)}, ${c.cz.toFixed(2)})`);
            break;
          }
        }
      }
    }

    // 5. Watertight terrain perimeter skirts: all 4 rims present and every triangle faces outward
    if (world && Array.isArray(world.terrainSkirts)) {
      const requiredSides = ['east', 'west', 'north', 'south'];
      const presentSides = new Set(world.terrainSkirts.map((s) => s.side));
      for (const side of requiredSides) {
        if (!presentSides.has(side)) {
          errors.push(`Terrain perimeter is missing "${side}" cliff skirt`);
        }
      }
      for (const skirt of world.terrainSkirts) {
        const geo = skirt.mesh && skirt.mesh.geometry;
        const pos = geo && geo.attributes && geo.attributes.position;
        const idx = geo && geo.index;
        if (!pos || !idx || idx.count < 3) {
          errors.push(`Terrain "${skirt.side}" cliff skirt has no indexed triangles`);
          continue;
        }
        let invertedCount = 0;
        const ox = skirt.outward.x;
        const oz = skirt.outward.z;
        for (let t = 0; t + 2 < idx.count; t += 3) {
          const a = idx.getX(t);
          const b = idx.getX(t + 1);
          const c = idx.getX(t + 2);
          const ax = pos.getX(a), ay = pos.getY(a), az = pos.getZ(a);
          const bx = pos.getX(b), by = pos.getY(b), bz = pos.getZ(b);
          const cx = pos.getX(c), cy = pos.getY(c), cz = pos.getZ(c);
          const abx = bx - ax, aby = by - ay, abz = bz - az;
          const acx = cx - ax, acy = cy - ay, acz = cz - az;
          const nx = aby * acz - abz * acy;
          const nz = abx * acy - aby * acx;
          if (nx * ox + nz * oz <= 0) invertedCount++;
        }
        if (invertedCount > 0) {
          errors.push(`Terrain "${skirt.side}" cliff skirt has ${invertedCount} inward-facing (backface-culled) triangle(s)`);
        }
      }
    }

    return errors;
  }

  return validateLevel(world, level);
};

// Compile landscape descriptions in dependency order. Authors supply data only.
// Terrain and water precede clearances, then solids, then vegetation.
(function (QA) {
  const V = THREE.Vector3;

  // Convex volumes represented by inward-facing supporting planes. An entire
  // solid must stay outside at least one plane of each volume. The same
  // constraint then holds for every point inside every triangle.
  class ClearanceField {
    constructor() { this.volumes = []; }

    reserve(points, directions = [], kind = 'passage') {
      const axes = [new V(1, 0, 0), new V(0, 1, 0), new V(0, 0, 1)];
      const normals = [...directions, ...axes, ...axes.map(n => n.clone().multiplyScalar(-1))];
      const planes = normals.map(normal => {
        normal.normalize();
        let limit = Infinity;
        for (const point of points) limit = Math.min(limit, normal.dot(point));
        return { normal, limit: limit - .06 };
      });
      this.volumes.push({ kind, planes });
    }

    // Remove the vertical component when reserving the full column for foliage.
    blocksPlant(x, z, radius) {
      return this.volumes.some(({ planes }) => planes.every(({ normal: n, limit }) =>
        n.y !== 0 || x * n.x + z * n.z + radius >= limit));
    }

    // A bounding box projects onto a normal by the sum of its axis extents.
    overlapsFlow(x, y, z, rx, ry, rz) {
      return this.volumes.some(({ kind, planes }) => kind === 'flow' && planes.every(({ normal: n, limit }) =>
        x * n.x + y * n.y + z * n.z + Math.abs(n.x) * rx + Math.abs(n.y) * ry + Math.abs(n.z) * rz >= limit));
    }

    fitRock(rock) {
      const center = rock.position;
      const gap = plane => plane.limit - plane.normal.dot(center);
      const nearest = planes => planes.reduce((a, b) => gap(a) > gap(b) ? a : b);
      const margin = .15;
      const inside = this.volumes.find(({ planes }) => gap(nearest(planes)) < margin);
      if (inside) {
        let best = Infinity, direction;
        for (const { normal } of inside.planes) {
          let distance = 0;
          for (let step = 0; step < this.volumes.length; step++) {
            let next = distance;
            for (const { planes } of this.volumes) {
              let exit = Infinity;
              for (const plane of planes) {
                const speed = normal.dot(plane.normal);
                const depth = margin - gap(plane);
                if (speed * distance >= depth - 1e-8) { exit = distance; break; }
                if (speed > 0) exit = Math.min(exit, depth / speed);
              }
              next = Math.max(next, exit);
            }
            if (next === distance) break;
            distance = next;
          }
          if (distance < best) { best = distance; direction = normal; }
        }
        center.addScaledVector(direction, -best);
      }
      rock.updateMatrixWorld(true);
      const cuts = [];
      for (const { planes } of this.volumes) {
        const plane = nearest(planes);
        const distance = gap(plane);
        if (distance <= 0) return false;
        const local = (x, y, z) => plane.normal.dot(rock.localToWorld(new V(x, y, z)).sub(center));
        cuts.push({ axis: new V(local(1, 0, 0), local(0, 1, 0), local(0, 0, 1)), distance });
      }
      const p = rock.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const v = new V(p.getX(i), p.getY(i), p.getZ(i));
        for (const { axis, distance } of cuts) {
          const height = axis.dot(v);
          if (height > distance) v.multiplyScalar(distance / height);
        }
        p.setXYZ(i, v.x, v.y, v.z);
      }
      rock.geometry.computeVertexNormals();
      return true;
    }
  }

  // A single terrain function is shared by rendering, ground contact and slopes.
  class Basin extends QA.LevelGraph {
    constructor(plan) {
      super();
      this.plan = plan;
      for (const [id, waypoints] of Object.entries(plan.trails)) this.addEdge({ id, waypoints });
      // Shallow walk-through plunge pool beneath the right-hand (+X) waterfall
      this.addWaterway({
        id: 'horsetail',
        points: [[78, -78], [81, -78]],
        waterLevel: 21.92,
        marsh: true,
        bounds: { minX: 72, maxX: 88, minZ: -86, maxZ: -70 },
      });
      const v = plan.overlooks[0], t = plan.tower, b = plan.bridge;
      // Clear sightline corridors (kept free of tall trees):
      // 1) Overlook -> Radio Tower (-X)
      // 2) Radio Tower -> Rope Bridge (-X), Waterfall (+X), and Campsite
      // 3) Valley 3-way fork -> Campsite up the creek corridor
      this.views = [
        [v, t],
        [t, b],
        [t, plan.camp],
        [t, { x: 80, z: -78 }],
        [plan.fork, plan.camp],
      ];
    }

    computeTerrainBounds() { return { minX: -145, maxX: 145, minZ: -165, maxZ: 175 }; }
    bend(z) { return 4.6 * Math.sin((z - 38) * .058) + 2.1 * Math.sin((z - 38) * .118); }
    stage(z) { return 5.2 + (38 - z) * .154; }
    width(z) { return 5.4 + .55 * Math.sin(z * .26) + .35 * Math.cos(z * .49); }
    shore(x, z) { return Math.max(Math.abs(x - this.bend(z)) - this.width(z), z - 38, -114 - z); }

    // Secret cave behind the right-hand (+X) waterfall curtain
    insideCave({ x, y, z }) {
      return x > 82 && x < 96 && Math.abs(z + 78) < 4.5 && y < 26.5;
    }

    inView(x, z, margin = 0) {
      return this.views.some(([a, b]) => {
        const dx = b.x - a.x, dz = b.z - a.z;
        const t = THREE.MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
        return Math.hypot(x - a.x - t * dx, z - a.z - t * dz) < 5.5 + margin;
      });
    }

    // Biome weights (0..1) shared by terrain shading and foliage scatter
    isGrassland(x, z) {
      const { smoothstep: s } = THREE.MathUtils;
      return s(-x, 18, 52) * (1 - s(z, 34, 62)) * (1 - s(-z, 92, 122));
    }

    isCanyon(x, z) {
      const { smoothstep: s } = THREE.MathUtils;
      return s(x, 22, 54) * (1 - s(z, 36, 66)) * (1 - s(-z, 112, 142));
    }

    getGroundHeight(x, z) {
      const { smoothstep: s, lerp } = THREE.MathUtils;
      const trail = this.sampleSpine(x, z);
      const fold = 1.6 * Math.sin(.108 * x + .064 * z) + 1.35 * Math.cos(.142 * z - .051 * x)
        + .62 * Math.sin(.29 * x - .21 * z) + .24 * Math.cos(.57 * z + .44 * x);

      const canyon = s(x, 26, 62);       // Right side (+X): warm canyon & rock faces
      const meadow = s(-x, 22, 62);      // Left side (-X): rolling golden grassland & radio ridge
      const northRidge = s(z, 54, 108);  // High start ridge at top of sketch (+Z)

      // Base valley bowl sloping up toward the start ridge (+Z) and campsite plateau (-Z)
      let h = 6.5 + 27.5 * northRidge + 23.5 * s(-z, 0, 134) + fold;

      // Left-hand (-X) meadow ridge lifting smoothly toward the radio tower
      h += 13.5 * meadow * (1 - northRidge) * s(44 - z, 0, 56) * (1 - s(-z, 40, 105));

      // Right-hand (+X) fractured canyon walls and rocky strata
      h += canyon * (1 - northRidge) * (10.5 + 6.5 * Math.sin(x * .21 + z * .14) + fold * 1.45);

      // Tall wooded/rocky canyon shoulder between the first overlook and the waterfall
      // so the waterfall is hidden from the first overlook while remaining visible from the radio tower.
      const blocker = Math.exp(-(((x - 48) / 18) ** 2 + ((z - 2) / 22) ** 2));
      h += 28 * blocker;

      // Blend smoothly into carved trails
      h = lerp(trail.y + .05 * fold, h, s(trail.dist, 1.9, 15 - 5 * canyon));

      // Level key landmarks (overlook, campsite, radio tower, valley fork)
      const seat = this.plan.overlooks[0], camp = this.plan.camp, tower = this.plan.tower, fork = this.plan.fork;
      for (const p of [seat, camp, tower, fork]) {
        const radius = p === camp ? 8.5 : p === fork ? 6.5 : 6;
        h = lerp(p.y, h, s(Math.hypot(x - p.x, z - p.z), radius, radius + 7));
      }

      // High overlook drop-off just south (-Z) of Timber Point bench for panoramic valley view
      h -= 14 * (1 - s(Math.abs(x - 5), 6, 13)) * s(98 - z, 0, 6) * (1 - s(92 - z, 0, 22));

      // Deep ravine under the left-hand (-X) broken rope bridge
      const b = this.plan.bridge;
      const gap = Math.abs(z - b.z), cross = Math.abs(x - b.x - .12 * (z - b.z));
      h = lerp(h, b.y, s(21 - gap, 0, 4.5) * (1 - s(cross, 3.2, 9.5)));
      h = lerp(h, 5 + fold, (1 - s(gap, 11, 15.8)) * (1 - s(cross, 14, 26)));

      // Right-hand (+X) waterfall cliff, plunge pool, and secret cave notch behind the curtain
      const side = Math.abs(z + 78);
      const apron = Math.max(side - 7, Math.abs(x - 84.5) - 9.5);
      h = lerp(22, h, s(apron, 0, 5.5));
      // Cliff walls rise around the cave notch (open on x in 82..94, |z+78| < 3.8)
      const cliff = Math.max(x - 94, side - 3.8 + .35 * Math.cos(x * 1.5));
      h = lerp(h, 39 + fold * 1.3, s(cliff, 0, 2.8) * s(x, 79, 84) * (1 - s(side, 10, 18)));
      // Upper spring plateau feeding the waterfall lip
      h = lerp(h, 42 + .16 * (x - 95), s(x, 93, 96) * (1 - s(side, 3.2, 9.5)));
      // Shallow walk-through plunge pool basin
      h -= .42 * (1 - s(Math.hypot(x - 79, (z + 78) * .9), 2.5, 4.8));

      // Central creek channel with steep rocky banks
      const d = this.shore(x, z), end = Math.max(z - 38, -114 - z);
      const bank = 1 - s(end, -7, 0);
      const bed = this.stage(z) - 1.35 + 2.0 * s(d, -1.45, .52);
      h = lerp(bed + bank * 5.2 * s(d, -.35, 2.5), h, s(d, .6, 6.5));

      // Keep sightline open from valley fork up toward the campsite smoke
      const u = (44 - z) / 178;
      const sight = 6.5 + 24 * u;
      h -= Math.max(0, h - sight) * (1 - s(Math.abs(x - 18 * u), 3.5, 10)) * s(u, 0, .1) * (1 - s(u, .9, 1));

      // Keep sightline open from radio tower (-67, -20.5) across valley to waterfall (82, -78)
      const wT = THREE.MathUtils.clamp(((x + 67) * 149 + (z + 20.5) * (-57.5)) / (149 * 149 + 57.5 * 57.5), 0, 1);
      const wDist = Math.hypot(x - (-67 + 149 * wT), z - (-20.5 - 57.5 * wT));
      if (wT > .06 && wT < .95 && wDist < 20) {
        const wFloor = lerp(27, 21.5, wT);
        h -= Math.max(0, h - wFloor) * (1 - s(wDist, 7, 20)) * s(wT, .06, .16) * (1 - s(wT, .86, .95));
      }

      // Forested backdrop behind the start; outer perimeter drops off into golden valley haze
      const rim = Math.max(Math.abs(x) - 118, -z - 148) + 1.45 * fold;
      h += 18 * s(z + .5 * fold, 166, 172);
      return lerp(h, -32 + fold, s(rim, 0, 14));
    }

    getWaterLevel(x, z, groundY, hazardsOnly = false) {
      return super.getWaterLevel(x, z, groundY ?? this.getGroundHeight(x, z), hazardsOnly);
    }

    buildWaterSurface(terrain, columns, wet) {
      this.pool = super.buildWaterSurface(terrain, columns, wet);
      const geo = new THREE.BufferGeometry();
      const vertices = [], indices = [];
      for (let z = -114; z <= 38; z += .5) {
        const i = vertices.length / 3;
        for (const side of [-1, 1]) vertices.push(this.bend(z) + side * this.width(z), this.stage(z), z);
        if (i) indices.push(i - 2, i, i - 1, i - 1, i, i + 1);
        if (i) for (const k of [i - 2, i - 1]) this.shorelines.push([
          [vertices[k * 3], z - .5], [vertices[(k + 2) * 3], z]]);
      }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geo.setAttribute('marsh', new THREE.Float32BufferAttribute(new Float32Array(vertices.length / 3), 1));
      geo.setIndex(indices);
      this.registerWaterSurface(geo);
      return geo;
    }
  }
  QA.Basin = Basin;

  class Landforms {
    constructor(plan) {
      this.plan = plan;
      this.clearance = new ClearanceField();
    }

    static crossings(rows, rockBanks = false) {
      return rows.map(([x, z, r, depth, y, north = false]) => ({
        x, z, r, depth, y, north, rockBanks, axis: north ? new V(0, 0, -1) : new V(1, 0, 0),
        anchor: new V(x, y + 8, z),
      }));
    }

    // Natural fallen tree across a woodland trail: angled tapered trunk with bark,
    // broken limb stubs, a jagged splintered stump nearby, and scattered wood/stone debris.
    _fallenTree(level, ground, x, z, yaw, length, radius, stumpSide) {
      const base = ground(x, z);
      const topY = base.y + radius * 1.45;
      const barkMat = level.world.matBark;
      const heartMat = level.world.timber || level.matWood;

      // Walkable trunk span
      level.builder.mountSpan(() => {
        const group = new THREE.Group();
        // Tapered natural trunk resting cleanly below topY
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(radius * .84, radius * 1.08, length, 10),
          barkMat
        );
        trunk.rotation.x = Math.PI / 2;
        trunk.position.y = -radius * .78;
        trunk.castShadow = trunk.receiveShadow = true;
        group.add(trunk);

        // Exposed splintered butt & crown ends
        for (const end of [-1, 1]) {
          const cap = new THREE.Mesh(
            new THREE.CylinderGeometry(radius * (end > 0 ? .88 : .70), radius * (end > 0 ? .94 : .74), .14, 9),
            heartMat
          );
          cap.rotation.x = Math.PI / 2;
          cap.position.set(0, -radius * .78, end * (length * .5 + .02));
          group.add(cap);
        }

        // Broken side branches sticking out near the banks (outside trail tread)
        for (const [zFrac, side, ang, bLen, bRad] of [
          [-0.36, 1, 0.72, 1.5, 0.14],
          [-0.28, -1, -0.58, 1.15, 0.11],
          [0.34, -1, -0.82, 1.35, 0.13],
        ]) {
          const limb = new THREE.Mesh(new THREE.CylinderGeometry(bRad * .42, bRad, bLen, 6), barkMat);
          limb.position.set(side * (radius * .7 + bLen * .32), -radius * .6, zFrac * length);
          limb.rotation.z = -side * (1.1 + Math.abs(ang) * .3);
          limb.rotation.y = ang;
          limb.castShadow = true;
          group.add(limb);
        }

        level.cameraOccluders.push(trunk);
        return group;
      }, {
        x, z, topY,
        width: radius * 2.1,
        depth: length * .88,
        deckHeight: radius * 1.55,
        rotY: yaw,
        surface: 'wood',
      });

      // Jagged broken stump positioned off the trail beside the snapped butt end
      const dirX = Math.sin(yaw), dirZ = Math.cos(yaw);
      const sx = x + dirX * stumpSide * (length * .52 + .55);
      const sz = z + dirZ * stumpSide * (length * .52 + .55);
      const sp = ground(sx, sz);
      const stumpGroup = new THREE.Group();
      stumpGroup.position.set(sx, sp.y, sz);

      const stumpH = 1.05 + radius * .6;
      const stumpBody = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 1.02, radius * 1.36, stumpH, 10),
        barkMat
      );
      stumpBody.position.y = stumpH * .42;
      stumpBody.castShadow = stumpBody.receiveShadow = true;
      stumpGroup.add(stumpBody);

      // Jagged splintered teeth around the snapped crown
      for (let i = 0; i < 7; i++) {
        const a = i * (Math.PI * 2 / 7) + x * .3;
        const h = .28 + .42 * Math.abs(Math.sin(i * 2.3 + z));
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(radius * .34, h, 4), i % 2 ? heartMat : barkMat);
        tooth.position.set(Math.cos(a) * radius * .52, stumpH * .88 + h * .34, Math.sin(a) * radius * .52);
        tooth.rotation.z = Math.cos(a) * .16;
        tooth.rotation.x = Math.sin(a) * .16;
        stumpGroup.add(tooth);
      }

      // Flared surface roots gripping the forest floor
      for (let i = 0; i < 4; i++) {
        const a = i * 1.57 + yaw;
        const root = new THREE.Mesh(new THREE.CylinderGeometry(.08, radius * .36, 1.35, 6), barkMat);
        root.position.set(Math.cos(a) * radius * 1.05, .14, Math.sin(a) * radius * 1.05);
        root.rotation.z = Math.cos(a) * 1.15;
        root.rotation.x = -Math.sin(a) * 1.15;
        stumpGroup.add(root);
      }
      level.scene.add(stumpGroup);
      level.builder.registry.register({
        layer: 'structure', type: 'circle', cx: sx, cz: sz,
        radius: radius * 1.15, minY: sp.y - 1, maxY: sp.y + stumpH + .5, solid: true,
      });

      // Scattered natural windfall debris: snapped twigs, bark chunks & mossy stones
      for (let i = 0; i < 8; i++) {
        const t = (i / 7 - .5) * (length + 1.4);
        const side = (i % 2 ? 1 : -1) * (radius * 1.45 + (i % 3) * .42);
        const dx = x + dirX * t - dirZ * side;
        const dz = z + dirZ * t + dirX * side;
        const dp = ground(dx, dz);
        if (i % 3 === 0) {
          const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(.22 + (i % 2) * .14, 0), level.world.stoneMaterial);
          rock.position.set(dx, dp.y + .06, dz);
          rock.scale.set(1.2, .62, .95);
          rock.rotation.y = i * 1.3;
          level.scene.add(rock);
        } else {
          const twig = new THREE.Mesh(new THREE.CylinderGeometry(.035, .075, .95 + (i % 3) * .38, 5), barkMat);
          twig.position.set(dx, dp.y + .06, dz);
          twig.rotation.z = Math.PI / 2 - .08;
          twig.rotation.y = yaw + .4 + i * .95;
          level.scene.add(twig);
        }
      }
    }

    _ropeBridge(level) {
      const { x, z, y, decks } = this.plan.bridge;
      for (const [a, b] of decks) {
        level.builder.mountSpan(({ depth, width }) => {
          const group = new THREE.Group();
          const count = Math.ceil(depth / .46), pitch = depth / count;
          for (let i = 0; i < count; i++) {
            const plank = new THREE.Mesh(new THREE.BoxGeometry(width + .14 * Math.sin(i * 5), .16, pitch - .026),
              level.world.timber || level.matWood);
            plank.position.set(0, -.08, (i + .5) * pitch - depth / 2);
            plank.rotation.y = .022 * Math.sin(i * 7);
            plank.castShadow = plank.receiveShadow = true;
            group.add(plank);
          }
          return group;
        }, { x, z: (a + b) / 2, topY: y, width: 2.8, depth: a - b, deckHeight: .16, surface: 'wood' });
      }
      const cable = (a, b, r, mat) => {
        const delta = b.clone().sub(a);
        const piece = new THREE.Mesh(new THREE.CylinderGeometry(r, r, delta.length(), 6), mat);
        piece.quaternion.setFromUnitVectors(new V(0, 1, 0), delta.normalize());
        piece.position.copy(a).lerp(b, .5);
        piece.castShadow = true;
        level.scene.add(piece);
      };
      for (const side of [-1, 1]) {
        const point = (i, h) => new V(x + side * 1.37, y + h, z + i);
        for (const i of [-16, 16]) cable(point(i, -1.2), point(i, 2.8), .18, level.matDarkWood);
        const height = i => 1.12 + 1.45 * (i / 16) ** 2;
        for (let i = -16; i < 16; i += 2) {
          cable(point(i, height(i)), point(i + 2, height(i + 2)), .066, level.matDarkWood);
          cable(point(i, -.19), point(i + 2, -.19), .085, level.matDarkWood);
          cable(point(i, -.2), point(i, height(i)), .033, level.matWood);
        }
      }
    }

    _relay(level) {
      const { x, y, z } = this.plan.tower;
      const red = new THREE.MeshToonMaterial({ color: 0xc84326 });
      const ivory = new THREE.MeshToonMaterial({ color: 0xffebc2 });
      const steel = new THREE.MeshToonMaterial({ color: 0x383a44 });
      const legs = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
      const point = (i, h) => {
        const [u, v] = legs[i % 4], r = 2.9 - .092 * h;
        return new V(x + u * r, y + h, z + v * r);
      };
      const beams = new Map();
      function beam(a, b, r, mat) {
        const delta = b.clone().sub(a);
        const part = new THREE.Group();
        part.position.copy(a).lerp(b, .5);
        part.scale.set(r, delta.length(), r);
        part.quaternion.setFromUnitVectors(new V(0, 1, 0), delta.normalize());
        part.updateMatrix();
        if (!beams.has(mat)) beams.set(mat, []);
        beams.get(mat).push(part.matrix);
      }
      for (let i = 0; i < 4; i++) {
        const foot = point(i, 0);
        beam(point(i, -.6), point(i, .55), .52, level.matCliffRock);
        level.builder.registry.register({
          layer: 'structure', type: 'circle', cx: foot.x, cz: foot.z,
          radius: .48, minY: y - 1, maxY: y + 3, solid: true,
        });
        for (let h = 0; h < 28; h += 4) {
          const mat = h % 8 ? red : ivory;
          beam(point(i, h), point(i, h + 4), .15, mat);
          beam(point(i, h + 4), point(i + 1, h + 4), .105, mat);
          beam(point(i, h), point(i + 1, h + 4), .068, steel);
          beam(point(i + 1, h), point(i, h + 4), .068, steel);
        }
      }
      beam(new V(x, y + 27, z), new V(x, y + 34, z), .15, red);
      for (const h of [29, 31, 33]) beam(new V(x - 1.4, y + h, z), new V(x + 1.4, y + h, z), .09, ivory);
      const bulb = new THREE.MeshBasicMaterial({ color: 0xff441f });
      beam(new V(x, y + 34, z), new V(x, y + 34.8, z), .36, bulb);
      for (const [mat, parts] of beams) {
        const batch = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6), mat, parts.length);
        parts.forEach((matrix, i) => batch.setMatrixAt(i, matrix));
        batch.frustumCulled = false;
        level.scene.add(batch);
      }
      // Relay dish aimed across the valley toward the eastern cliffs
      const dish = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), ivory);
      dish.scale.set(1.75, 1.75, .36);
      dish.position.set(x + 1.1, y + 21, z - .9);
      dish.rotation.set(-.3, .75, 0);
      level.scene.add(dish);
    }

    _grotto(level, ground) {
      // Overlapping fractured sandstone/granite lintels span the secret cave behind the +X waterfall.
      for (let i = 0; i < 6; i++) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), level.world.stoneMaterial);
        rock.position.set(84 + i * 1.85, 29.8 + .35 * Math.sin(i * 3), -78);
        rock.scale.set(3.8, 4.6, 7.6);
        rock.rotation.y = .14 * Math.cos(i * 2);
        level.scene.add(rock);
        level.cameraOccluders.push(rock);
      }
      this._cascade(level, this.plan.falls);
      // Flat stone slab inside the dry back shelf of the cave holding the hand-drawn map
      const pos = ground(91, -78);
      const slab = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), level.world.stoneMaterial);
      slab.scale.set(1.15, .72, 1.35);
      slab.position.copy(pos);
      level.scene.add(slab);
      level.builder.registry.register({
        layer: 'prop', type: 'circle', cx: pos.x, cz: pos.z,
        radius: .88, minY: pos.y - 1, maxY: pos.y + .7, solid: true,
      });
      const paper = new THREE.Mesh(new THREE.BoxGeometry(.84, .025, .64),
        new THREE.MeshBasicMaterial({ color: 0xffdfa0 }));
      paper.position.copy(pos);
      paper.position.y += .69;
      paper.rotation.y = -.28;
      level.scene.add(paper);
      level._registerVirtualLight(paper.position.clone().add(new V(0, 1.1, 0)), 0xffbc67, 2.2, 8);
      level.interactables.push({
        type: 'note', id: 'pass-map', position: paper.position, radius: 2.3,
        promptText: 'Unfold the map',
        note: {
          title: 'Beyond Cinder Ridge',
          sketch: true,
          body: 'Someone sketched a route past Cinder Ridge, over the high pass, to an unmarked X in the next valley.',
          signature: 'The corner with the name has been torn away.',
        },
      });
    }

    build(level) {
      const ground = (x, z) => new V(x, level.world.getGrottoGroundHeight(x, z), z);
      level.crossings = [];
      const start = ground(this.plan.start.x, this.plan.start.z);
      level.campsites.push({
        id: 0, name: 'Hemlock Trailhead', pos: start, spawnPos: start.clone(),
        triggerRadius: 3, visited: true,
      });

      const { x, y, z } = this.plan.camp;
      level._addCampsiteFurnishings({
        id: 1, name: 'Cinder Ridge', pos: ground(x, z), spawnPos: ground(x, z + 2.4),
        tentOffset: new V(-2.4, 0, -2.6), fireOffset: new V(2.2, 0, -1.6), triggerRadius: 5.6,
        lookTarget: new V(this.plan.mountain.x, 195, this.plan.mountain.z),
      });
      for (let i = 0; i < 13; i++) {
        const mesh = new THREE.Mesh(level._sharedSmokeGeo, new THREE.MeshBasicMaterial({
          color: 0xfff0d4, transparent: true, depthWrite: false,
        }));
        level.builder.mountAir(mesh);
        level.chimneySmoke.push({ mesh, origin: new V(x + 2.2, y + .65, z - 1.6), offset: i / 13 });
      }

      const river = level.world.graph;
      // Trail fork sign at the valley opening: LEFT (-X) = Radio Ridge, RIGHT (+X) = Redrock Canyon
      level._addTrailFork(2.2, 43.5, 'Radio Ridge', 'Redrock Canyon');
      this._ropeBridge(level);
      this._relay(level);
      this._grotto(level, ground);

      level.interactables.push({
        type: 'note', id: 'camp-map', position: ground(x - 2.4, z - 2.6), radius: 2.8,
        promptText: 'Study the folded map',
        note: level.interactables.find(it => it.id === 'pass-map').note,
      });

      // Natural fallen trees with jagged stumps and debris along the tutorial woods and descent
      for (const [fx, fz, yaw, len, rad, side] of this.plan.fallenTrees) {
        this._fallenTree(level, ground, fx, fz, yaw, len, rad, side);
      }

      // Exposed sandstone/granite rock ledges along the right-hand canyon trail
      for (const [rx, rz, height, rad] of this.plan.canyonRocks) {
        level._addOutcrop(ground(rx, rz).add(new V(0, height, 0)), rad);
      }

      // Challenging creek platforming up the middle
      for (const [cz, offset, height, size, length, yaw] of this.plan.creek) {
        const pos = new V(river.bend(cz) + offset, river.stage(cz) + height, cz);
        if (length) level._addLogCrossing(pos, size, length, yaw);
        else level._addOutcrop(pos, size);
      }

      // Overlook benches
      const seat = (name, sx, sz, lookTarget, camPitch, boomPitch) => {
        const pos = ground(sx, sz);
        const yaw = Math.atan2(lookTarget.x - sx, lookTarget.z - sz);
        level._addBench(pos, yaw - Math.PI / 2);
        level.interactables.push({
          id: 'seat-' + name, type: 'bench', position: pos, seatPos: pos.clone(),
          seatYaw: yaw, lookTarget, radius: 2.5, promptText: 'Sit and rest',
          camPitch, boomPitch, camDist: 10.8, camFov: 63,
        });
      };
      for (const v of this.plan.overlooks) {
        seat(v.name, v.x, v.z, new V(this.plan.tower.x, 42, this.plan.tower.z), v.pitch, v.boom);
      }
      seat('Cinder Ridge', x + 1, z - 4.4, new V(this.plan.mountain.x, 180, this.plan.mountain.z), -.48, .18);
    }

    plantSite(world, x, z, radius) {
      const surface = QA.Placement.surfaceAt(world, world.builder.platforms, x, z);
      if (!surface || this.clearance.blocksPlant(x, z, radius)) return null;
      const water = world.getWaterLevel(x, z);
      return water !== null && water >= surface.y ? null : surface.y;
    }

    _placeBlossomTree(level, spec) {
      const mount = (x, z) => {
        const tree = level.world.createBroadleafTree(spec.scale, true);
        level.builder.mountGround(tree, {
          id: spec.id, x, z, embed: spec.embed,
          layer: 'structure', solid: true, height: spec.height,
          footprint: { type: 'circle', radius: spec.radius },
          conflictPolicy: 'warn',
        });
      };
      if (spec.node) {
        level.builder.placeInNode(spec.node, { angle: spec.angle, rFrac: spec.rFrac }, (p) => mount(p.x, p.z));
      } else {
        mount(spec.x, spec.z);
      }
    }

    _reserveFlow(sheets, top, foot) {
      const points = [];
      for (const sheet of sheets) {
        const p = sheet.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) points.push(new V(p.getX(i), p.getY(i), p.getZ(i)));
      }
      const dx = foot.x - top.x, dz = foot.z - top.z;
      const run = Math.hypot(dx, dz), drop = top.y - foot.y;
      this.clearance.reserve(points, run ? [
        new V(dx * drop, run * run, dz * drop), new V(-dz, 0, dx), new V(dz, 0, -dx),
      ] : [], 'flow');
    }

    _cascade(level, spec) {
      const fogColor = level.scene.fog ? level.scene.fog.color : new THREE.Color(0xd8b594);
      const fogDensity = level.scene.fog ? level.scene.fog.density : 0.0022;
      const makeWaterMat = (speed, isFall) => {
        const mat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: {
            uTime: { value: 0 },
            uVeil: { value: 1 },
            uSpeed: { value: speed },
            uIsFall: { value: isFall ? 1.0 : 0.0 },
            uDeepColor: { value: new THREE.Color(0x1f7f8c) },
            uBrightColor: { value: new THREE.Color(0x63c9d4) },
            uFoamColor: { value: new THREE.Color(0xf6f8f4) },
            uFogColor: { value: fogColor },
            uFogDensity: { value: fogDensity },
          },
          vertexShader: `
            varying vec2 vUv;
            varying float vFogDepth;
            void main() {
              vUv = uv;
              vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
              vFogDepth = -mvPos.z;
              gl_Position = projectionMatrix * mvPos;
            }
          `,
          fragmentShader: `
            uniform float uTime;
            uniform float uVeil;
            uniform float uSpeed;
            uniform float uIsFall;
            uniform vec3 uDeepColor;
            uniform vec3 uBrightColor;
            uniform vec3 uFoamColor;
            uniform vec3 uFogColor;
            uniform float uFogDensity;
            varying vec2 vUv;
            varying float vFogDepth;
            void main() {
              float t = uTime * uSpeed;
              float flowV = vUv.y * (uIsFall > 0.5 ? 2.6 : 4.5) - t;
              float streak1 = sin(vUv.x * 16.0 + sin(flowV * 2.2) * 0.7) * 0.5 + 0.5;
              float streak2 = sin(vUv.x * 28.0 - flowV * 3.1) * 0.5 + 0.5;
              float band = smoothstep(0.32, 0.68, streak1 * 0.65 + streak2 * 0.35);
              vec3 col = mix(uDeepColor, uBrightColor, band);

              float foamStreak = smoothstep(0.74, 0.92, streak1 * streak2 + sin(flowV * 4.5 + vUv.x * 9.0) * 0.18);
              float edgeFoam = (1.0 - smoothstep(0.0, 0.18, vUv.x)) + (1.0 - smoothstep(0.0, 0.18, 1.0 - vUv.x));
              float crestFoam = uIsFall > 0.5
                ? (1.0 - smoothstep(0.0, 0.14, vUv.y)) * 0.85 + (1.0 - smoothstep(0.0, 0.18, 1.0 - vUv.y)) * 0.95
                : 0.0;
              float foam = clamp(foamStreak * 0.75 + edgeFoam * 0.45 + crestFoam, 0.0, 1.0);
              col = mix(col, uFoamColor, foam);

              float edgeAlpha = smoothstep(0.0, 0.12, vUv.x) * smoothstep(0.0, 0.12, 1.0 - vUv.x);
              float alpha = clamp((0.76 + foam * 0.22) * edgeAlpha, 0.0, 0.95);
              float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
              col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
              gl_FragColor = vec4(col, alpha * uVeil);
              #include <tonemapping_fragment>
              #include <encodings_fragment>
            }
          `,
        });
        level.waterfallMaterials.push(mat);
        return mat;
      };

      const fallMat = makeWaterMat(2.4, true);
      const creekMat = makeWaterMat(1.15, false);

      const buildRibbon = (pts, mat) => {
        const positions = [];
        const uvs = [];
        const indices = [];
        let dist = 0;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          const prev = pts[Math.max(0, i - 1)];
          const next = pts[Math.min(pts.length - 1, i + 1)];
          if (i > 0) dist += Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z);
          let tx = next.x - prev.x;
          let tz = next.z - prev.z;
          const len = Math.hypot(tx, tz) || 1;
          tx /= len;
          tz /= len;
          const sx = -tz;
          const sz = tx;
          const w = p.w;
          const v = dist * 0.22;
          positions.push(
            p.x - sx * w, p.y, p.z - sz * w,
            p.x, p.y + (p.crown || 0), p.z,
            p.x + sx * w, p.y, p.z + sz * w
          );
          uvs.push(0, v, 0.5, v, 1, v);
          if (i < pts.length - 1) {
            const r0 = i * 3;
            const r1 = (i + 1) * 3;
            indices.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
            indices.push(r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, mat);
        level.scene.add(mesh);
        return mesh;
      };

      const segsX = 6;
      const buildFallSheet = (top, bot, topW, botW, archOut) => {
        const segsY = 12;
        const positions = [];
        const uvs = [];
        const indices = [];
        let dx = bot.x - top.x;
        let dz = bot.z - top.z;
        const hLen = Math.hypot(dx, dz) || 1;
        dx /= hLen;
        dz /= hLen;
        const sx = -dz;
        const sz = dx;

        for (let iy = 0; iy <= segsY; iy++) {
          const v = iy / segsY;
          const hFrac = Math.pow(v, 0.72);
          const yFrac = v * v * 0.72 + v * 0.28;
          const cx = THREE.MathUtils.lerp(top.x, bot.x, hFrac) + dx * Math.sin(v * Math.PI) * archOut;
          const cz = THREE.MathUtils.lerp(top.z, bot.z, hFrac) + dz * Math.sin(v * Math.PI) * archOut;
          const cy = THREE.MathUtils.lerp(top.y, bot.y, yFrac);
          const halfW = THREE.MathUtils.lerp(topW, botW, v);

          for (let ix = 0; ix <= segsX; ix++) {
            const u = ix / segsX;
            const side = (u - 0.5) * 2;
            const bulge = (1 - side * side) * 0.16;
            positions.push(
              cx + sx * side * halfW + dx * bulge,
              cy,
              cz + sz * side * halfW + dz * bulge
            );
            uvs.push(u, v);
          }
        }
        const stride = segsX + 1;
        for (let iy = 0; iy < segsY; iy++) {
          for (let ix = 0; ix < segsX; ix++) {
            const a = iy * stride + ix;
            const b = (iy + 1) * stride + ix;
            const c = a + 1;
            const d = b + 1;
            indices.push(a, b, c, c, b, d);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, fallMat);
        level.scene.add(mesh);
        return mesh;
      };

      const [px, pz] = spec.plunge;
      const poolY = level.world.getWaterLevel(px, pz);
      const footY = poolY ?? level.world.getGrottoGroundHeight(px, pz);
      if (footY === null || spec.source.length < 2) return;
      const upperPts = [];
      for (const [x, z, w] of spec.source) {
        const ground = level.world.getGrottoGroundHeight(x, z);
        if (ground === null) return;
        upperPts.push({ x, y: ground + .18, z, w, crown: .05 });
      }
      const spring = buildRibbon(upperPts, creekMat);
      this._reserveFlow([spring], upperPts[0], upperPts[upperPts.length - 1]);

      const [lx, lz] = spec.lip;
      const upperLip = new V(lx, upperPts[upperPts.length - 1].y - .1, lz);
      const midPool = new V(...spec.landing), mainLip = new V(...spec.spill);
      const plungePos = new V(px, footY, pz);

      const [a0, a1, b0, b1] = spec.widths;
      const upper = buildFallSheet(upperLip, midPool, a0, a1, spec.arches[0]);
      const lower = buildFallSheet(mainLip, plungePos, b0, b1, spec.arches[1]);
      const ledge = new THREE.BufferGeometry();
      const a = upper.geometry.attributes.position, b = lower.geometry.attributes.position;
      const row = segsX + 1;
      const strip = [], uv = [], faces = [];
      for (let i = 0; i < row; i++) {
        const j = a.count - row + i;
        strip.push(a.getX(j), a.getY(j), a.getZ(j), b.getX(i), b.getY(i), b.getZ(i));
        uv.push(i / (row - 1), 0, i / (row - 1), 1);
        const k = 2 * i;
        if (i + 1 < row) faces.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
      }
      ledge.setAttribute('position', new THREE.Float32BufferAttribute(strip, 3));
      ledge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      ledge.setIndex(faces);
      const shelf = new THREE.Mesh(ledge, creekMat);
      level.scene.add(shelf);
      level.world.graph.registerWaterSurface(spring.geometry);
      const sheets = [upper, shelf, lower];

      this._reserveFlow(sheets, upperLip, plungePos);
      if (poolY === null) return;

      const rippleGeo = new THREE.RingGeometry(0.45, 0.72, 20);
      for (let i = 0; i < 3; i++) {
        const rMat = new THREE.MeshBasicMaterial({
          color: 0xf4fbff, transparent: true, opacity: 0.45,
          depthWrite: false, side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(rippleGeo, rMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(plungePos.x, plungePos.y + 0.04, plungePos.z);
        level.scene.add(ring);
        level.waterfallRipples.push({ mesh: ring, offset: i / 3 });
      }

      const mistGeo = new THREE.DodecahedronGeometry(0.42, 1);
      for (let i = 0; i < 8; i++) {
        const isMid = i < 3;
        const origin = isMid
          ? new V(midPool.x + 0.3, midPool.y + 0.15, midPool.z + 0.3)
          : new V(plungePos.x + 0.35 + (i % 3 - 1) * 0.5, plungePos.y + 0.25, plungePos.z + 0.35);
        const mMat = new THREE.MeshBasicMaterial({
          color: 0xeef8ff, transparent: true, opacity: 0.25, depthWrite: false,
        });
        const puff = new THREE.Mesh(mistGeo, mMat);
        puff.position.copy(origin);
        level.scene.add(puff);
        level.waterfallMist.push({
          mesh: puff, origin, offset: i / 8,
          speed: isMid ? 0.42 : 0.32 + (i % 3) * 0.05,
          rise: isMid ? 1.5 : 2.2,
          driftX: 0.72, driftZ: 0.58,
          baseScale: isMid ? 0.75 : 1.05,
        });
      }
    }
  }
  QA.Landforms = Landforms;
})(window.QuietAscent);

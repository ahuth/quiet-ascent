// Level invariants: placement rules, benches, sightlines, every route on foot, the cave
// and local retries. `bash scripts/validate-level.sh [verbose]` runs it.
(function () {
  if (typeof load === 'function') load('scripts/headless.js');
  else require('./headless.js');
  const { QA, world, level, game, Vector3, MathUtils } = globalThis.headless;
  const log = typeof print === 'function' ? print : console.log;
  const given = [...(typeof process !== 'undefined' ? process.argv.slice(2) : globalThis.arguments || [])];
const verbose = given.includes('verbose');
  // The two searches for a way round take as long as everything else together, so each can be run by itself.
  const PARTS = ['routes', 'leap', 'ridge'], parts = given.some(word => PARTS.includes(word)) ? given : PARTS;
  const plan = QA.landscape, graph = world.graph;
  const ground = (x, z) => world.getGrottoGroundHeight(x, z);
  const errors = QA.Placement.validateLevel(world, level);

  // ---------------------------------------------------------------- SIGNS
  // At a fork each arrow leans the same way off the trail it names, and on that trail's side.
  for (const { at: [x, z], ways, yaw, left } of level.forkSigns) {
    const off = Object.entries(ways).map(([id, name]) => {
      const line = graph.trails[id], q = line.at(line.nearest(x, z).s + 7), side = name === left ? -1 : 1;
      return Math.acos(side * ((q.x - x) * Math.cos(yaw) - (q.z - z) * Math.sin(yaw)) / Math.hypot(q.x - x, q.z - z)) * 180 / Math.PI;
    });
    if (verbose) log(`Sign at ${x}, ${z}: arrows ${off.map(a => a.toFixed(1))} degrees off their trails`);
    if (Math.abs(off[0] - off[1]) > 2 || Math.max(...off) > 88) errors.push(`The sign at ${x}, ${z} does not point equally at both trails: ${off.map(a => a.toFixed(1))} degrees off`);
  }

  // ------------------------------------------------------------ SOLID AS DRAWN
  // Walk into every mass of rock and timber, from all round. Her body never enters what is drawn there.
  {
    const triangle = new THREE.Triangle(), closest = new Vector3(), torso = new Vector3();
    const walker = Object.assign(Object.create(game), { isCrouching: false, isSliding: false });
    for (const mass of level.builder.masses) {
      const own = new QA.RockContact();
      own.gather([mass]);
      const faces = [];
      for (const bucket of own.buckets.values()) for (const [geometry, list] of bucket) for (const i of list) faces.push([geometry, i]);
      if (!faces.length) continue;
      const inside = p => [.52, .86, 1.2].some(height => faces.some(([g, i]) => {
        triangle.setFromAttributeAndIndices(g.attributes.position, g.index.array[i], g.index.array[i + 1], g.index.array[i + 2]);
        torso.set(p.x, p.y + height, p.z);
        return triangle.closestPointToPoint(torso, closest).distanceTo(torso) < .15; // A graze is allowed
      }));
      const bounds = new THREE.Box3();
      for (const [g, i] of faces) for (let k = 0; k < 3; k++) bounds.expandByPoint(torso.fromBufferAttribute(g.attributes.position, g.index.array[i + k]));
      const cx = (bounds.min.x + bounds.max.x) / 2, cz = (bounds.min.z + bounds.max.z) / 2;
      const out = Math.hypot(bounds.max.x - cx, bounds.max.z - cz) + 2;
      let entered = null;
      for (let turn = 0; turn < 16 && !entered; turn++) {
        const dx = Math.cos(turn * Math.PI / 8), dz = Math.sin(turn * Math.PI / 8);
        walker.playerPos = new Vector3(cx + dx * out, 0, cz + dz * out);
        for (let step = 0, clear = false; step < out * 10; step++) {
          const p = walker.playerPos, fromX = p.x, fromZ = p.z;
          p.x -= dx * .1; p.z -= dz * .1;
          p.y = ground(p.x, p.z);
          if (p.y === null || graph.barred(p.x, p.z) || p.y > bounds.max.y - 1.3) { clear = false; continue; }
          if (clear) {
            walker._resolveWallCollisions(); world.drawn.move(p, fromX, fromZ, false);
            p.y = ground(p.x, p.z); // Stopped short, she stands where she is, not where she was going.
          }
          if (clear && inside(p)) { entered = p.clone(); break; }
          if (!clear && !inside(p)) {
            // Only from somewhere she could really be: not already within something that would push her out.
            const at = p.clone();
            walker._resolveWallCollisions();
            clear = p.distanceTo(at) < .01;
            p.copy(at);
          }
        }
      }
      if (entered) errors.push(`Ada can walk into the mass at ${cx.toFixed(1)}, ${cz.toFixed(1)}, as far as ${entered.x.toFixed(1)}, ${entered.z.toFixed(1)}`);
    }
  }

  // ---------------------------------------------------------------- BENCHES
  const benches = level.interactables.filter(item => item.type === 'bench');
  if (benches.length !== 2 + plan.seats.length) errors.push('Expected benches at both overlooks and the camp');
  for (const { id, seatPos: { x, z }, seatYaw } of benches) {
    const t = graph.sampleSpine(x, z), heights = QA.Features.seatHeights(ground, x, z, seatYaw);
    if (t.dist < t.width + 1.5) errors.push(`The bench at ${id} is in the trail`);
    if (Math.max(...heights) - Math.min(...heights) > QA.Features.SEAT_FALL) errors.push(`The bench at ${id} is not on level ground, ${heights.map(h => h.toFixed(2))}`);
  }
  for (const bench of benches) for (const exit of [{ moveX: 1 }, { jumpPressed: true }]) {
    const start = bench.seatPos.clone();
    start.x -= 1.6 * Math.sin(bench.seatYaw);
    start.z -= 1.6 * Math.cos(bench.seatYaw);
    const t = Object.assign(Object.create(game), {
      currentCamp: level.campsites[1], playerPos: start.clone(), playerYaw: 0, playerVel: new Vector3(), grounded: true,
      input: { moveX: 0, moveZ: 0, interactPressed: true },
    });
    t._checkCampsitesAndInteractables = QA.QuietAscentGame.prototype._checkCampsitesAndInteractables;
    t._checkCampsitesAndInteractables();
    t.input.interactPressed = false;
    for (let i = 0; i < 60; i++) t._updateBench(1 / 60);
    if (t.benchState?.phase !== 'seated' || t.playerPos.distanceTo(bench.seatPos) > .01) errors.push('Cannot sit at ' + bench.id);
    for (const action of ['crouchPressed', 'interactPressed', 'cancelPressed']) {
      t.input[action] = true;
      t._updateBench(1 / 60);
      t.input[action] = false;
      if (t.benchState?.phase !== 'seated') errors.push(action + ' interrupted ' + bench.id);
    }
    Object.assign(t.input, exit);
    for (let i = 0; i < 60; i++) t._updateBench(1 / 60);
    if (t.benchState || t.playerPos.distanceTo(start) > .01) errors.push('Cannot leave ' + bench.id);
  }

  // ------------------------------------------------------------- SIGHTLINES
  // Ground and tree crowns both block a view. Returns the fraction of rays that arrive.
  function seen(from, targets) {
    let clear = 0;
    for (const to of targets) {
      const n = Math.ceil(from.distanceTo(to) / 1.5);
      let open = true;
      for (let i = 2; i < n - 2 && open; i++) {
        const p = from.clone().lerp(to, i / n), g = ground(p.x, p.z);
        open = g === null || g < p.y;
      }
      const dx = to.x - from.x, dz = to.z - from.z, len2 = dx * dx + dz * dz;
      if (open) for (const { x, y, z, type, scale } of world.placedFoliage) {
        const pine = type === 'pineTree', h = scale * (pine ? 8.2 : 9.2);
        const t = ((x - from.x) * dx + (z - from.z) * dz) / len2;
        if (t < .01 || t > .985) continue;
        const off = Math.abs((x - from.x) * dz - (z - from.z) * dx) / Math.sqrt(len2), at = MathUtils.lerp(from.y, to.y, t);
        if (off < h * .16 && at > y + h * .2 && at < y + h) { open = false; break; }
      }
      clear += open;
    }
    return clear / targets.length;
  }
  const eye = (x, z) => new Vector3(x, ground(x, z) + 2.4, z);
  const column = (x, z, y0, y1) => [0, .2, .4, .6, .8, 1].map(t => new Vector3(x, MathUtils.lerp(y0, y1, t), z));
  const { tower, falls, camp, bridge, overlook, fork } = plan;
  const front = graph.fallsPoint(-1, 0, 0), high = graph.fallsPoint(4, 0, 0);
  const water = [...column(front.x, front.z, falls.pool + 1, falls.shelf), ...column(high.x, high.z, falls.shelf + 1, falls.lip - 1)];
  const deck = [.05, .2, .35, .5, .65, .8, .95].map(t => new Vector3(MathUtils.lerp(bridge.from[0], bridge.to[0], t),
    graph.deckAt(graph.ropeBridge, t * graph.ropeBridge.length) + .55, MathUtils.lerp(bridge.from[1], bridge.to[1], t)));
  const tent = [[-1.8, 2.6], [2.6, 1.2], [2.6, 2], [0, 1.4], [-1.8, 6]].map(([dx, dy], i) => new Vector3(camp.x + dx, camp.y + dy, camp.z + (i ? -2.4 : .6)));
  const hiker = [[-79, -10], [-82, -8], [-78, -6]].map(p => eye(...p));
  const best = targets => Math.max(...hiker.map(h => seen(h, targets)));
  const views = [
    ['overlook sees the radio tower', seen(eye(overlook.x, overlook.z), column(tower.x, tower.z, tower.y + 4, tower.y + tower.height)), .8],
    ['bench sees the radio tower', seen(eye(overlook.x, overlook.z + 1), column(tower.x, tower.z, tower.y + 4, tower.y + tower.height)), .8],
    ['tower sees the rope bridge', best(deck), .7],
    ['tower sees the waterfall', best(water), .6],
    ['tower sees the campsite', best(tent), .6],
    ['fork sees the campsite', seen(eye(0, 72), tent), .4],
  ];
  for (const [name, got, want] of views) if (got < want) errors.push(`Sightline: ${name}: ${got.toFixed(2)} of ${want}`);
  for (let dx = -7; dx <= 7; dx += 3.5) for (let dz = -2; dz <= 7; dz += 3) {
    const p = eye(overlook.x + dx, overlook.z + dz);
    if (ground(p.x, p.z) < overlook.y - 2) continue;
    if (water.some(w => seen(p, [w]))) { errors.push('Waterfall shows from the overlook at ' + [p.x, p.z]); break; }
  }

  // ----------------------------------------------------- SIGHTLINES, WOODLAND 2
  const spot = plan.places, horizon = new QA.Horizon(graph), [lake] = graph.lakes;
  // The best or the worst of several places to stand, and anything past the edge as it is drawn.
  const around = ([x, z], r = 3) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].map(([a, b]) => eye(x + a, z + b));
  const from = (places, targets) => Math.max(...places.map(p => seen(p, targets)));
  const stand = ([x, z], spread, y0, y1) => [[0, 0], [spread, 0], [-spread, 0], [0, spread], [0, -spread]].flatMap(([a, b]) => [y0, y1].map(h => new Vector3(x + a, ground(x + a, z + b) + h, z + b)));
  const surface = [];
  for (let x = lake.minX; x < lake.maxX; x += 12) for (let z = lake.minZ; z < lake.maxZ; z += 12) if (graph.shore(x, z) < -3) surface.push(new Vector3(x, lake.level + .1, z));
  const roofs = plan.homes.list.slice(0, 4).flatMap(({ at: [x, z] }) => [1, 2, 3.6].map(up => new Vector3(x, ground(x, z) + up, z)));
  const island = stand(spot.island, 7, 1, 4), rimCamp = stand(spot.camp, 4, 1, 3), hidden = stand(spot.oldStation, 4, 1, 4), mast = column(tower.x, tower.z, tower.y + 20, tower.y + tower.height);
  // Anything well below the rim of the canyon counts as seeing into it, inside the edge or past it.
  const big = graph.falls[1].line, depths = [];
  for (let s = 0; s < big.length; s += 24) for (const side of [-1, -.5, 0, .5, 1]) {
    const p = big.at(s), x = p.x - p.tz * side * p.w, z = p.z + p.tx * side * p.w, y = ground(x, z) ?? horizon.height(x, z);
    depths.push(new Vector3(x, y + 1, z), new Vector3(x, 15, z));
    if (Math.abs(side) === 1) depths.push(new Vector3(x, 40, z));
  }
  const unblocked = (a, to) => {
    const n = Math.ceil(a.distanceTo(to) / 5);
    for (let i = 1; i < n; i++) { const p = a.clone().lerp(to, i / n); if ((ground(p.x, p.z) ?? horizon.height(p.x, p.z)) > p.y) return false; }
    return true;
  };
  const sees = (places, targets) => Math.max(...places.map(a => targets.filter(to => unblocked(a, to)).length / targets.length));
  const scenic = around(spot.overlook), yard = [[54, -509], [62, -511], [46, -505], [70, -511]].map(p => eye(...p));
  const walk = (...names) => names.flatMap(name => { const line = graph.trails[name], out = []; for (let s = 0; s < line.length; s += 8) { const p = line.at(s); out.push(eye(p.x, p.z)); } return out; });
  const top = new Vector3(horizon.peak.x, 0, horizon.peak.z);
  for (let dx = -200; dx <= 200; dx += 25) for (let dz = -200; dz <= 200; dz += 25) { const x = horizon.peak.x + dx, z = horizon.peak.z + dz, y = horizon.height(x, z); if (y > top.y) top.set(x, y, z); }
  const shows = a => { // Degrees of the mountain that stand clear of everything in front of it.
    const d = a.distanceTo(top); let low = -90;
    for (let t = 8; t < d - 500 * horizon.big; t += 8) { const p = a.clone().lerp(top, t / d), h = ground(p.x, p.z) ?? horizon.height(p.x, p.z); low = Math.max(low, Math.atan2(h - a.y, t)); }
    return (Math.atan2(top.y - a.y, Math.hypot(top.x - a.x, top.z - a.z)) - low) * 180 / Math.PI;
  };
  const wanted = [
    ['scenic overlook sees the cabins', from(scenic, roofs), .8], ['scenic overlook sees the lake', from(scenic, surface), .6], ['scenic overlook sees the island', from(scenic, island), .8],
    ['scenic overlook sees the radio tower', from(scenic, mast), .6], ['pass sees the radio tower', from(around(spot.pass), mast), .6],
    ['station sees the lake', from(yard, surface), .5], ['station sees the island', from(yard, island), .8], ['station sees the canyon camp', from(yard, rimCamp), .8],
    ['canyon lip sees the canyon', sees(around(spot.lip, 4), depths.filter(p => ground(p.x, p.z) !== null)), .6],
    ['summit from Hemlock Point (part of 18 degrees)', shows(eye(overlook.x, overlook.z)) / 18, 1], ['summit from Cinder Ridge (part of 14 degrees)', shows(eye(...camp.seat)) / 14, 1],
  ];
  const approach = walk('pass'), trails = walk('pass', 'station', 'climb', 'rim', 'cabins', 'lake');
  const firstSights = [eye(overlook.x, overlook.z), ...hiker, eye(camp.x, camp.z + 4), eye(...camp.seat)];
  const unwanted = [
    ['lake from the first trail', from(approach, surface)], ['lake, island and lost station from Woodland 1', from(firstSights, [...surface, ...island, ...hidden])],
    ['lost station from the trails', from([...trails, ...scenic, ...yard], hidden)],
    ['canyon from the trails', sees(walk('pass', 'station', 'climb', 'cabins', 'lake'), depths)], ['canyon from the last trail', sees(walk('rim').slice(0, -3), depths)],
    ['canyon from the scenic overlook', sees(scenic, depths)], ['canyon from the station', sees(yard, depths)], ['canyon from Woodland 1', sees(firstSights, depths)],
  ];
  for (const [name, got, want] of wanted) { views.push([name, got]); if (got < want) errors.push(`Sightline: ${name}: ${got.toFixed(2)} of ${want}`); }
  for (const [name, got] of unwanted) { views.push(['hidden: ' + name, got]); if (got > .01) errors.push(`Shows too early: ${name}: ${(got * 100).toFixed(1)}%`); }

  // The land beyond has to meet the ground all along the edge, down the canyon walls too.
  let seam = 0;
  const { A, W, xyz } = horizon.rings;
  for (let i = 0; i < A; i++) for (let q = 0; q < 1; q += .25) {
    const a = i * 3, c = a + W * 3, mix = k => xyz[k] + (xyz[k + 3] - xyz[k]) * q;
    const [xs, ys, zs] = [0, 1, 2].map(j => [mix(a + j), mix(c + j)]);
    // Where this strip crosses the edge.
    let lo = 0, hi = 1;
    for (let n = 0; n < 12; n++) { const m = (lo + hi) / 2; if (graph.outline.inside(MathUtils.lerp(...xs, m), MathUtils.lerp(...zs, m))) lo = m; else hi = m; }
    const x = MathUtils.lerp(...xs, lo), z = MathUtils.lerp(...zs, lo), gap = Math.abs(MathUtils.lerp(...ys, lo) - horizon.rim({ x, z }));
    seam = Math.max(seam, gap);
    if (!graph.outline.inside(x, z) && graph.outline.nearest(x, z).d > .3) errors.push(`The land beyond leaves a hole at ${x.toFixed(0)},${z.toFixed(0)}`);
    if (gap > 3) errors.push(`The land beyond misses the ground by ${gap.toFixed(1)} m at ${x.toFixed(0)},${z.toFixed(0)}`);
  }
  if (verbose) log(`The land beyond meets the ground within ${seam.toFixed(1)} m`);

  // ----------------------------------------------------------------- ROUTES
  // A hiker who watches the ground: jumps where it ends, or when something is in the way.
  // Anywhere else on a trail the ground must simply be walkable, so a jump there is a fault.
  const toSegment = (x, z, [ax, az], [bx, bz]) => {
    const dx = bx - ax, dz = bz - az, t = MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    return Math.hypot(x - ax - dx * t, z - az - dz * t);
  };
  const obstacles = [
    ...plan.windfalls.map(w => (x, z) => toSegment(x, z, w.root, w.tip) - 2.5),
    ...plan.rills.map(r => (x, z) => toSegment(x, z, [r[0], r[1]], [r[2], r[3]]) - 4),
    ...plan.washouts.map(([wx, wz, r]) => (x, z) => Math.hypot(x - wx, z - wz) - r - 2.5),
    ...plan.crags.map(({ at, size, steps }) => (x, z) => Math.hypot(x - at[0], z - at[1]) - size * steps * .6 - 2),
    (x, z) => toSegment(x, z, bridge.from, bridge.to) - .5,
    (x, z) => { const r = graph._rampart(x, z); return r && r.high > 1 ? r.d - 4.5 : 9; },
  ];
  const plainTrail = (x, z) => {
    const t = graph.sampleSpine(x, z);
    return t.dist < t.width && !obstacles.some(near => near(x, z) < 0);
  };
  function hike(name, points, fps, start) {
    const t = Object.assign(Object.create(game), {
      playerPos: start ? new Vector3(start[0], ground(...start), start[1]) : level.campsites[0].spawnPos.clone(), playerVel: new Vector3(),
      grounded: true, onTerrain: true, playerYaw: Math.PI, coyoteTimer: .12, normalJumpUpgradeTimer: 0,
      jumpBufferTimer: 0, crouchGraceTimer: 0, stepTimer: 0, input: { jumpHeld: true },
    });
    const p = t.playerPos, met = new Set(), walks = QA.journalMap.walks();
    let stall = 0, jumps = 0, time = 0, walked = 0;
    for (const [x, z, exact, long] of points) {
      for (let i = 0; ; i++) {
        const d = Math.hypot(x - p.x, z - p.z);
        if (d < (exact ? .6 : 1.4) && t.grounded) break;
        const ux = (x - p.x) / (d || 1), uz = (z - p.z) / (d || 1), k = Math.min(1, d / .9);
        t.input.moveX = ux * k;
        t.input.moveZ = uz * k;
        const ahead = t._findSurfaceBelow(p.x + ux * .45, p.y, p.z + uz * .45);
        const wet = world.getHazardWaterLevel(p.x + ux * .6, p.z + uz * .6);
        const edge = d > 1.2 && (ahead === null || ahead < p.y - .72 || (wet !== null && ahead < wet + .1));
        t.input.jumpPressed = t.grounded && !t.clamberState && (edge || stall > .3);
        t.input.crouchHeld = long === true && t.input.jumpPressed;
        if (t.input.jumpPressed) {
          if (plainTrail(p.x, p.z)) errors.push(`${name} ${fps} Hz: the trail needs a jump at ${[p.x, p.y, p.z].map(n => n.toFixed(1))}`);
          jumps++; stall = 0;
        }
        const px = p.x, pz = p.z;
        t._updatePlayer(1 / fps);
        const moved = Math.hypot(p.x - px, p.z - pz);
        stall = moved * fps < 1.2 ? stall + 1 / fps : 0;
        time += 1 / fps; walked += moved;
        for (const { key, near } of places) if (near(p)) met.add(key);
        for (const { key, near } of walks) if (!mapped[name].has(key) && near(p)) mapped[name].add(key);
        if (t.respawning || !Number.isFinite(p.y) || i > fps * 14) {
          errors.push(`${name} ${fps} Hz ${t.respawning ? 'fell' : 'stuck'} at ${[p.x, p.y, p.z].map(n => n.toFixed(1))} toward ${x.toFixed(1)},${z.toFixed(1)}`);
          return;
        }
      }
    }
    if ([...met].join() !== journal[name].join()) errors.push(`${name} ${fps} Hz fills the journal with ${[...met]}, not ${journal[name]}`);
    // The map shows every trail this route takes, and no other.
    for (const { key, trail } of QA.journalMap.stretches) if (trail && mapped[name].has(key) !== taken[name].includes(trail))
      errors.push(`${name} ${fps} Hz ${mapped[name].has(key) ? 'puts' : 'leaves'} ${key} ${mapped[name].has(key) ? 'on' : 'off'} the map`);
    if (fps === 60) log(`${name}: ${walked.toFixed(0)} m, ${time.toFixed(0)} s, ${jumps} jumps`);
  }

  // Trails at walking resolution. Blocks replace the tread where it has washed out.
  const trail = name => {
    const line = graph.trails[name], out = [];
    for (let s = 0; s < line.length; s += 3) {
      const p = line.at(s);
      if (!plan.washouts.some(([x, z, r]) => Math.hypot(p.x - x, p.z - z) < r + .4)) out.push([p.x, p.z, false, s]);
    }
    for (const b of level.washoutBlocks) if (b.trail === line) out.push([b.x, b.z, true, b.s]);
    out.sort((a, b) => a[3] - b[3]);
    const end = line.at(line.length);
    out.push([end.x, end.z]);
    return out;
  };
  const span = t => [MathUtils.lerp(bridge.from[0], bridge.to[0], t), MathUtils.lerp(bridge.from[1], bridge.to[1], t), true];
  const crossing = [span(0), ...bridge.gaps.flatMap(([a, b]) => [span(a - .035), span(b + .045)]), span(1)];
  const inside = (u, v) => { const p = graph.fallsPoint(u, v, 0); return [p.x, p.z]; };
  const canyon = trail('canyon'), pool = canyon.findIndex(([x, z]) => Math.hypot(x - 95, z + 97) < 1.5);
  const last = level.creekLandings[level.creekLandings.length - 1];
  const pass = trail('pass').slice(3), turnOff = pass.findIndex(([x, z]) => Math.hypot(x - spot.cabinsFork[0], z - spot.cabinsFork[1]) < 2);
  const routes = {
    'Radio Ridge': [...trail('timber'), ...trail('meadow'), ...crossing, ...trail('ridgeHome'), [camp.x - 2, camp.z + 3]],
    'Redrock Canyon': [...trail('timber'), ...canyon],
    'Secret cave': [...trail('timber'), ...canyon.slice(0, pool + 1), inside(-3, 7), inside(3, 4.6), inside(8, 1), inside(16, 0),
      inside(8, 1), inside(3, 4.6), inside(-3, 7), ...canyon.slice(pool)],
    'Creek': [...trail('timber'), [-1, 66], [-4, 61], ...level.creekLandings.map(p => [p.x, p.z, true]),
      [last.x + 6, last.z + 5], [42, -134], [camp.x - 2, camp.z + 3]],
    // From the first step of Woodland 1 to the canyon, across the join, with both side trips.
    'Old forest': [...trail('timber'), ...canyon, ...pass, ...trail('station'), ...trail('climb'), ...trail('rim'), ...trail('brink')],
    'Cabins and lake': [...trail('timber'), ...canyon, ...pass.slice(0, turnOff + 1), ...trail('cabins'), ...trail('cabins').reverse(), ...pass.slice(turnOff), ...trail('lake'), ...trail('lake').reverse()],
  };
  // The way to the old station: through the split rock, down the ravine, over the broken trunk and out by the shore.
  const [down, upward] = level.ledgeWays, { near: nearHalf, far: farHalf, steps: boulders } = level.brokenSpan, xz = (p, exact = true) => [p.x, p.z, exact];
  const inward = (a, b, d) => { const l = Math.hypot(b.x - a.x, b.z - a.z); return [a.x + (b.x - a.x) / l * d, a.z + (b.z - a.z) / l * d]; };
  const dropIn = graph.gorge.ravine.nearest(down[0].x, down[0].z), stream = s => { const p = graph.gorge.ravine.at(s); return [p.x + p.tz * 2.6, p.z - p.tx * 2.6]; };
  routes['Old station'] = [...trail('oldWay'), ...down.slice().reverse().map(p => xz(p)), stream(dropIn.s + 4), stream(graph.gorge.ravine.nearest(boulders[0].x, boulders[0].z).s - 3),
    ...boulders.map(p => xz(p)), [...inward(...nearHalf, 3.4), true], [...inward(...farHalf, 1.2), false, true], [...inward(...farHalf, 4.4), true], ...upward.map(p => xz(p)), ...trail('oldHollow'), ...trail('oldShore')];
  const starts = { 'Old station': [-112, -433.5] };
  // The places each route puts in the journal, in the order it reaches them.
  const places = QA.Journal.places(plan, graph);
  const journal = {
    'Radio Ridge': ['overlook', 'tower', 'bridge', 'camp'],
    'Redrock Canyon': ['overlook', 'canyon', 'falls', 'camp'],
    'Secret cave': ['overlook', 'canyon', 'falls', 'cave', 'camp'],
    'Creek': ['overlook', 'creek', 'camp'],
    'Old forest': ['overlook', 'canyon', 'falls', 'camp', 'pass', 'station', 'view', 'rim'],
    'Cabins and lake': ['overlook', 'canyon', 'falls', 'camp', 'pass', 'cabins', 'lake'],
    'Old station': ['rock', 'ravine', 'upper', 'lake'],
  };
  const taken = {
    'Radio Ridge': ['timber', 'meadow', 'ridgeHome'],
    'Redrock Canyon': ['timber', 'canyon'],
    'Secret cave': ['timber', 'canyon'],
    'Creek': ['timber'],
    'Old forest': ['timber', 'canyon', 'pass', 'station', 'climb', 'rim', 'brink'],
    'Cabins and lake': ['timber', 'canyon', 'pass', 'cabins', 'lake'],
    'Old station': ['oldWay', 'oldHollow', 'oldShore'],
  };
  const mapped = {};
  // Every page has one note on the map, and every note can be reached from any other by stick.
  const { notes, stretches } = QA.journalMap, noted = Object.keys(notes).sort().join(), paged = Object.keys(QA.Journal.pages).sort().join();
  if (noted !== paged) errors.push(`Journal pages ${paged} do not match map notes ${noted}`);
  const finds = [...Object.values(journal), Object.keys(QA.Journal.pages)];
  for (const found of finds) for (const first of found) {
    const seen = new Set([first]);
    for (const key of seen) for (const way of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const hand = Object.assign(Object.create(QA.Journal.prototype), { picked: key, found: () => found, shown: ['chart', 'chart2'], pick(to) { this.picked = to; }, hold() {} });
      hand.move(...way);
      seen.add(hand.picked);
    }
    if (seen.size !== found.length) errors.push(`From ${first} only ${[...seen]} can be picked on the map, out of ${found}`);
  }
  for (const [key, page] of Object.entries(QA.Journal.pages)) if (!page.image && !QA.sketches[key] && !(page.photo in QA.Finds.shots)) errors.push('No drawing for the journal page ' + key);
  for (const { key } of places) if (!QA.Journal.pages[key]) errors.push('No journal page for ' + key);
  for (const fps of [30, 60, 120]) for (const [name, points] of Object.entries(routes)) { mapped[name] = new Set(); hike(name, points, fps, starts[name]); }
  for (const { key } of stretches) if (!Object.values(mapped).some(seen => seen.has(key))) errors.push(`No route puts ${key} on the map`);

  // Bridges carry a walker on and off at both ends, across the width of the deck, without a jump.
  function stroll(name, from, to, fps) {
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const t = Object.assign(Object.create(game), {
      playerPos: new Vector3(from[0], game._findSurfaceBelow(from[0], 1e3, from[1]), from[1]), playerVel: new Vector3(), grounded: true, onTerrain: true,
      playerYaw: 0, coyoteTimer: 0, normalJumpUpgradeTimer: 0, jumpBufferTimer: 0, crouchGraceTimer: 0, stepTimer: 0,
      input: { moveX: (to[0] - from[0]) / len, moveZ: (to[1] - from[1]) / len },
    });
    const p = t.playerPos;
    for (let i = 0; i < fps * (len / 4 + 1); i++) {
      t._updatePlayer(1 / fps);
      if (t.respawning) break;
      if ((p.x - from[0]) * t.input.moveX + (p.z - from[1]) * t.input.moveZ > len) return;
    }
    errors.push(`${name} ${fps} Hz cannot be walked: stopped at ${[p.x, p.y, p.z].map(n => n.toFixed(1))}`);
  }
  // Each rests on both banks and shows its whole deck: no ground comes up through the boards.
  for (const f of graph.spans) {
    const name = f.trail ? 'Footbridge on ' + f.trail : 'Rope bridge';
    const at = (d, side) => [f.a.x + f.tx * d - f.tz * side, f.a.z + f.tz * d + f.tx * side];
    let sunk = 0, where;
    for (let d = .05; d < f.length; d += .1) for (let side = -f.half; side <= f.half + 1e-6; side += f.half / 6) {
      const p = at(d, side), top = Math.max(...level.platforms.filter(q => QA.Placement.pointInsidePlatform(q, ...p, 0)).map(q => q.topY));
      const over = top > -Infinity ? ground(...p) - top : -1;
      if (over > sunk) { sunk = over; where = p; }
    }
    if (sunk > 0) errors.push(`${name} is ${sunk.toFixed(2)} m under the ground at ${where.map(n => n.toFixed(1))}`);
    for (const d of [0, f.length]) for (const side of [-f.half, 0, f.half]) {
      const p = at(d, side), gap = f.y - ground(...p);
      if (Math.abs(gap) > .12) errors.push(`${name} is ${gap.toFixed(2)} m off its bank at ${p.map(n => n.toFixed(1))}`);
    }
  }
  for (const f of graph.footbridges) {
    for (const fps of [30, 60, 120]) for (const side of [-.7, 0, .7]) {
      const at = (q, d) => [q.x + f.tx * d - f.tz * side, q.z + f.tz * d + f.tx * side];
      stroll('Footbridge on ' + f.trail, at(f.a, -3), at(f.b, 3), fps);
      stroll('Footbridge on ' + f.trail, at(f.b, 3), at(f.a, -3), fps);
    }
  }
  for (const [end, on] of [[bridge.from, .08], [bridge.to, .92]]) {
    const inner = [MathUtils.lerp(bridge.from[0], bridge.to[0], on), MathUtils.lerp(bridge.from[1], bridge.to[1], on)];
    const outer = [end[0] * 1.6 - inner[0] * .6, end[1] * 1.6 - inner[1] * .6];
    for (const fps of [30, 60, 120]) { stroll('Rope bridge', outer, inner, fps); stroll('Rope bridge', inner, outer, fps); }
  }

  // No log is swallowed by the ground, and none leaves its trail half blocked at head height.
  // The jump prompt sits at a log that stops a walker who never jumps, after none that do.
  if (level.fallen.length < 8) errors.push('Only ' + level.fallen.length + ' fallen giants found room');
  for (const { root, tip, duck } of [...plan.windfalls, ...level.fallen]) for (let t = .05; t < 1; t += .05) {
    if (duck) continue; // Its ends are let into the banks that hold it up.
    const x = MathUtils.lerp(root[0], tip[0], t), z = MathUtils.lerp(root[1], tip[1], t);
    const top = Math.max(...level.platforms.filter(p => QA.Placement.pointInsidePlatform(p, x, z, -.05)).map(p => p.topY));
    if (!(top > ground(x, z) + .1)) errors.push('Log sunk in the ground at ' + [x.toFixed(1), z.toFixed(1)]);
  }
  let firstJump = null;
  for (const [name, line] of Object.entries(graph.trails)) for (const fallen of plan.windfalls) {
    let at = null;
    for (let s = 0; s < line.length; s += .1) {
      const p = line.at(s), d = toSegment(p.x, p.z, fallen.root, fallen.tip);
      if (d < .2 && (!at || d < at.d)) at = { s, d, x: p.x, z: p.z };
    }
    if (!at || at.s < 5 || at.s > line.length - 5) continue;
    const from = line.at(at.s - 4);
    const t = Object.assign(Object.create(game), {
      playerPos: new Vector3(from.x, ground(from.x, from.z), from.z), playerVel: new Vector3(), grounded: true, onTerrain: true,
      playerYaw: 0, coyoteTimer: 0, normalJumpUpgradeTimer: 0, jumpBufferTimer: 0, crouchGraceTimer: 0, stepTimer: 0, input: {},
    });
    const p = t.playerPos;
    let passed = true;
    for (let d = -3.5; d <= 4 && passed; d += .5) {
      const q = line.at(at.s + d);
      for (let i = 0; Math.hypot(q.x - p.x, q.z - p.z) > .5; i++) {
        if (i > 60) { passed = false; break; }
        const len = Math.hypot(q.x - p.x, q.z - p.z);
        t.input.moveX = (q.x - p.x) / len; t.input.moveZ = (q.z - p.z) / len;
        t._updatePlayer(1 / 60);
      }
    }
    if (verbose) log(`Log on ${name} at ${at.s.toFixed(0)} m: ${passed ? 'walkable' : 'blocks'}`);
    if (!passed && name === 'timber' && (!firstJump || at.s < firstJump.s)) firstJump = at;
  }
  const hint = plan.jumpHint;
  if (!firstJump || Math.hypot(firstJump.x - hint.x, firstJump.z - hint.z) > 2) errors.push('The jump prompt is not at the first log that blocks the trail');

  // Nobody reaches the edge of the ground, however hard they push and jump at it.
  const { outline } = graph, probes = [];
  for (const { ax, az, bx, bz, nx, nz } of outline.sides) for (let x = ax, z = az; x <= bx && z <= bz; nx ? z += 5 : x += 5) {
    const px = x - nx * 26, pz = z - nz * 26;
    // Going over into a fall is checked separately, and deep water sends her back.
    if (outline.depth(px, pz, 30) > 25 && !graph.inChasm(px, pz) && world.getHazardWaterLevel(px, pz) === null) probes.push([px, pz, nx, nz]);
  }
  let nearestEdge = Infinity;
  for (const [x, z, dx, dz] of probes) for (const slant of [-.6, 0, .6]) {
    const t = Object.assign(Object.create(game), {
      playerPos: new Vector3(x, ground(x, z), z), playerVel: new Vector3(), grounded: true, onTerrain: true,
      playerYaw: 0, coyoteTimer: 0, normalJumpUpgradeTimer: 0, jumpBufferTimer: 0, crouchGraceTimer: 0, stepTimer: 0,
      currentCamp: level.campsites[0], safeGround: new Vector3(x, ground(x, z), z),
      input: { jumpHeld: true, moveX: dx + slant * dz, moveZ: dz + slant * dx },
    });
    const p = t.playerPos;
    for (let i = 0; i < 480 && !t.respawning; i++) {
      t.input.jumpPressed = i % 12 === 0;
      t._updatePlayer(1 / 60);
      const edge = outline.depth(p.x, p.z);
      if (world.getHazardWaterLevel(p.x, p.z) === null) nearestEdge = Math.min(nearestEdge, edge);
      if (edge < 5 && world.getHazardWaterLevel(p.x, p.z) === null) {
        errors.push('The edge of the ground can be reached at ' + [p.x, p.y, p.z].map(n => n.toFixed(1)));
        break;
      }
    }
  }
  if (verbose) log(`Closest approach to the edge: ${nearestEdge.toFixed(1)} m`);

  // The way in keeps Ada near the trail until the overlook opens, whichever way she pushes.
  const lane = graph.trails[plan.hollow.trail], open = plan.hollow.end - 16;
  let strayed = 0;
  for (let s = 0; s < open; s += 4) for (let a = 0; a < 12; a++) {
    const from = lane.at(s), t = Object.assign(Object.create(game), {
      playerPos: new Vector3(from.x, ground(from.x, from.z), from.z), playerVel: new Vector3(), grounded: true, onTerrain: true,
      playerYaw: 0, coyoteTimer: 0, normalJumpUpgradeTimer: 0, jumpBufferTimer: 0, crouchGraceTimer: 0, stepTimer: 0,
      input: { jumpHeld: true, moveX: Math.sin(a * Math.PI / 6), moveZ: Math.cos(a * Math.PI / 6) },
    });
    const p = t.playerPos;
    for (let i = 0; i < 360 && !t.respawning; i++) {
      t.input.jumpPressed = i % 12 === 0;
      t._updatePlayer(1 / 60);
      const n = lane.nearest(p.x, p.z);
      if (n && n.s > open) break;
      strayed = Math.max(strayed, n ? n.d : 99);
      if (!n || n.d > 14.5) { errors.push('Ada can leave the hollow at ' + [p.x, p.y, p.z].map(v => v.toFixed(1))); break; }
    }
  }
  if (verbose) log(`Furthest from the trail in the hollow: ${strayed.toFixed(1)} m`);

  // Rock stands only where Ada cannot, so what stops her is always what she sees.
  let seed = 1, worst = Infinity, where = null;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const { sheets } = QA.Cliffs.build(graph, rand, () => {});
  for (const { xyz } of sheets) for (let i = 0; i < xyz.length; i += 3) {
    if (!(xyz[i + 1] > ground(xyz[i], xyz[i + 2]))) continue;
    const depth = graph.wallDepth(xyz[i], xyz[i + 2]);
    if (depth < worst) { worst = depth; where = xyz.slice(i, i + 3); }
  }
  if (verbose) log(`Rock stands at least ${worst.toFixed(2)} m behind where Ada is stopped`);
  if (!(worst > 0)) errors.push(`Rock stands ${worst.toFixed(2)} m into open ground at ${where.map(v => v.toFixed(1))}`);

  // And it is whole. An edge with rock on one side only has to be under the ground, or it is a hole to see in through.
  const corner = (xyz, i) => [0, 1, 2].map(k => Math.round(xyz[i * 3 + k] * 200)).join(), edges = new Map();
  for (const { xyz, index } of sheets) for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = index[i + k], b = index[i + (k + 1) % 3], p = corner(xyz, a), q = corner(xyz, b), key = p < q ? p + '|' + q : q + '|' + p;
    if (p === q) continue;
    const e = edges.get(key);
    if (e) e.n++; else edges.set(key, { n: 1, at: [0, 1, 2].map(m => (xyz[a * 3 + m] + xyz[b * 3 + m]) / 2) });
  }
  const holes = [...edges.values()].filter(({ n, at }) => n === 1 && at[1] > (ground(at[0], at[2]) ?? 1e9) + .25);
  if (verbose) log(`Open edges in the rock: ${holes.length} of ${edges.size}`);
  if (holes.length) errors.push(`${holes.length} open edges in the rock, first at ` + holes.slice(0, 12).map(({ at }) => at.map(v => v.toFixed(0))).join(' | '));

  // Leaps and bluffs. Flood outward from the near bank with every running and standing jump,
  // from wherever one lands, until nothing new turns up. Long jumps are left out, so the far
  // bank must stay dry of footprints up to the end of the bluff. Then one long jump must do.
  const flight = (x, y, z, a, { speed = QA.Moves.run, late = -1, long = false }) => {
    const t = Object.assign(Object.create(game), {
      playerPos: new Vector3(x, y, z), playerVel: new Vector3(Math.sin(a) * speed, 0, Math.cos(a) * speed), grounded: true, onTerrain: true,
      playerYaw: a, coyoteTimer: QA.Moves.coyote, normalJumpUpgradeTimer: 0, jumpBufferTimer: 0, crouchGraceTimer: 0, stepTimer: 0,
      input: { jumpHeld: true, moveX: Math.sin(a), moveZ: Math.cos(a) },
    });
    const p = t.playerPos, walking = late < 0;
    let off = 0, jumped = false;
    for (let i = 0; i < 110; i++) {
      t.input.jumpPressed = !walking && !jumped && off >= late;
      t.input.crouchHeld = long && t.input.jumpPressed;
      if (t.input.jumpPressed) jumped = true;
      t._updatePlayer(1 / 60);
      if (t.respawning) return null;
      if (t.grounded && !t.clamberState && (walking ? i >= 11 : jumped)) return p;
      if (!t.grounded) off++;
      else if (!jumped && i > 20) return null;
    }
    return null;
  };
  if (parts.includes('leap')) for (const leap of graph.leaps) {
    const { line, side } = leap, bluff = graph.bluffs[0], far = p => line.nearest(p.x, p.z)?.side === side;
    // Up on the crest of the bluff, or on the beach. The foot of the bluff is no way on.
    const over = p => {
      const c = graph.creek.nearest(p.x, p.z), v = line.nearest(p.x, p.z);
      if (!c || !v || !far(p) || c.side !== bluff.side) return false;
      return c.s > bluff.from + 12 && p.y > c.v(2) + bluff.height - .5 || Math.abs(v.s - leap.s) < 6 && v.d > v.v(3) + .5;
    };
    const edge = line.at(leap.s), begin = { x: edge.x + edge.tz * side * 8, z: edge.z - edge.tx * side * 8 };
    begin.y = ground(begin.x, begin.z);
    const seen = new Set();
    const open = [begin, ...level.creekLandings.filter(p => graph.creek.nearest(p.x, p.z).s > bluff.from + 8)];
    let breach = null, steps = 0;
    while (steps < open.length && !breach) {
      const q = open[steps++];
      for (let k = 0; k < 16 && !breach; k++) for (const move of [{}, { late: 0 }, { late: 0, speed: 0 }, { late: 1 }, { late: 7 }]) {
        const p = flight(q.x, q.y, q.z, k * Math.PI / 8, move);
        // Stay in the country round the leap: below the lower fall, and not up on the Anvil.
        const c = p && graph.creek.nearest(p.x, p.z);
        if (!p || Math.hypot(p.x - edge.x, p.z - edge.z) > 42 || p.y > edge.y + 9 || p.z > edge.z + 16 || c && c.s < bluff.from + 8) continue;
        if (over(p)) { breach = [q, p]; break; }
        const key = [p.x, p.y, p.z].map(Math.round).join();
        if (!seen.has(key)) { seen.add(key); open.push({ x: p.x, y: p.y, z: p.z, from: q }); }
      }
    }
    const at = p => [p.x, p.y, p.z].map(n => n.toFixed(1));
    if (breach && verbose) for (let q = breach[0]; q; q = q.from) log(`  by way of ${at(q)}`);
    if (breach) errors.push(`The leap can be skipped with a normal jump from ${at(breach[0])} to ${at(breach[1])}`);
    if (verbose) log(`Leap: ${(2 * leap.half).toFixed(1)} m of water, ${seen.size} footholds tried`);
    const landings = [];
    for (let s = leap.s - 3; s <= leap.s + 3; s += .5) for (let d = 3; d < 6; d += .25) {
      const p = line.at(s), x = p.x + p.tz * side * d, z = p.z - p.tx * side * d;
      if (world.getHazardWaterLevel(x, z) !== null) continue;
      const q = flight(x, ground(x, z), z, Math.atan2(-p.tz * side, p.tx * side), { late: 0, long: true });
      if (q && far(q)) landings.push(q);
      break;
    }
    if (landings.length < 11) errors.push(`Only ${landings.length} of 13 long jumps clear the leap`);
  }

  // The old station's corner is shut in. Spread over the ground as far as running, jumping and even long
  // jumping could possibly carry, with nothing in the way: only the split rock lets anyone through, the broken
  // trunk needs the long jump, and there is no way back up the ridge from the shore.
  if (parts.includes('ridge')) {
    const X0 = -327, X1 = -96, Z0 = -572, Z1 = -150, W = X1 - X0 + 1, H = Z1 - Z0 + 1, high = new Float32Array(W * H), footing = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = X0 + i, z = Z0 + j, k = j * W + i, g = graph.outline.inside(x, z) ? ground(x, z) : null;
      if (g === null || graph.barred(x, z) || world.getHazardWaterLevel(x, z) !== null) { high[k] = g ?? 99; footing[k] = 0; continue; }
      high[k] = g; footing[k] = graph.slippery(x, z) && world.getTerrainGradient(x, z)?.slope > 1.28 ? 0 : 1;
    }
    const tops = new Map();
    for (const p of level.platforms) {
      const R = Math.ceil(Math.hypot(p.halfW || p.radius, p.halfD || p.radius));
      for (let x = Math.floor(p.position.x) - R; x <= p.position.x + R + 1; x++) for (let z = Math.floor(p.position.z) - R; z <= p.position.z + R + 1; z++) {
        if (x < X0 || x > X1 || z < Z0 || z > Z1 || !QA.Placement.pointInsidePlatform(p, x, z, -.5)) continue;
        const k = (z - Z0) * W + x - X0; (tops.get(k) || tops.set(k, []).get(k)).push(p.topY);
      }
    }
    const spread = (from, { shut, long, steps }) => {
      const reached = new Map(), open = [], moves = [];
      const add = (k, y, by) => { const key = k * 512 + Math.round(y * 4); if (!reached.has(key)) { reached.set(key, by); open.push([k, y, key]); } };
      // How high a jump can still be after so many metres.
      const arc = (d, speed, up) => { const t = Math.max(0, d - .4) / speed, r = QA.Moves.rise, peak = up / r, top = up * up / 2 / r; return t < peak ? top : top - QA.Moves.fall * (t - peak) ** 2 / 2; };
      for (let a = -12; a <= 12; a++) for (let b = -12; b <= 12; b++) {
        const d = Math.hypot(a, b); if (!d || d > 12) continue;
        const up = Math.max(arc(d, QA.Moves.run, QA.Moves.jump), long ? arc(d, QA.Moves.longRun, QA.Moves.longJump) : -99);
        // What it has to clear on the way there.
        const over = []; for (let m = 1.5; m < d - 1; m += 1.5) over.push([Math.round(a * m / d), Math.round(b * m / d), Math.max(arc(m, QA.Moves.run, QA.Moves.jump), long ? arc(m, QA.Moves.longRun, QA.Moves.longJump) : -99, 0)]);
        if (up > -12) moves.push([a, b, up, over]);
      }
      for (const [x, z] of from) { const k = (Math.round(z) - Z0) * W + Math.round(x) - X0; add(k, high[k], null); }
      for (let n = 0; n < open.length; n++) {
        const [k, y, key] = open[n], i = k % W, j = k / W | 0;
        for (const [a, b, up, over] of moves) {
          const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= W || v >= H) continue;
          if (over.some(([p, q, top]) => high[k + q * W + p] > y + top + .4)) continue;
          const q = v * W + u; if (shut?.(X0 + u, Z0 + v)) continue;
          if (footing[q] && high[q] <= y + up) add(q, high[q], key);
          if (steps) for (const t of tops.get(q) || []) if (t <= y + up + 1.1) add(q, t, key);
        }
      }
      // The way there, newest first, or nothing if there is none.
      return ([x, z]) => {
        const k = (Math.round(z) - Z0) * W + Math.round(x) - X0;
        for (let y = high[k] * 4 - 2 | 0; y <= high[k] * 4 + 3; y++) if (reached.has(k * 512 + y)) {
          const way = []; for (let key = k * 512 + y; key != null && way.length < 40; key = reached.get(key)) { const c = key / 512 | 0; way.push(`${X0 + c % W},${Z0 + (c / W | 0)}@${(key % 512 / 4).toFixed(0)}`); }
          return way;
        }
        return null;
      };
    };
    const { at: rock } = plan.splitRock, inRock = (x, z) => Math.hypot(x - rock[0], z - rock[1]) < 9;
    const hollow = [spot.oldStation, [-226, -400], [-212, -398]], floor = [[-180, -430], [-173, -405]], bench = [[-148, -417], [-150, -391]], outside = [[-110, -436], [-120, -250], [-240, -562]];
    const around = spread(outside, { shut: inRock, long: true }), through = spread(outside, { long: true }), plainly = spread([...floor, ...bench], { steps: true });
    for (const p of [...hollow, ...floor, ...bench]) { const way = around(p); if (way) errors.push(`The ridge can be got round to ${p}${verbose ? ' by ' + way.join(' < ') : ''}`); }
    for (const p of bench) if (!through(p)) errors.push(`The split rock does not let anyone through to ${p}`);
    for (const p of hollow) { const way = plainly(p); if (way) errors.push(`The old station can be reached without a long jump, at ${p}${verbose ? ' by ' + way.join(' < ') : ''}`); }
  }

  // The creek is deep enough to matter for its whole climb.
  const creek = graph.creek, foot = creek.nearest(...plan.creekStart).s;
  for (let s = 24; s < foot; s += 1) {
    const p = creek.at(s);
    if (world.getHazardWaterLevel(p.x, p.z) === null) errors.push('Dry creek bed at ' + [p.x.toFixed(0), p.z.toFixed(0)]);
  }

  // ------------------------------------------------------------ CAVE AND MAP
  const map = level.interactables.find(it => it.id === 'pass-map');
  if (!map || !graph.insideCave(map.position)) errors.push('The map is not in the cave');
  if (map && Math.abs(map.position.y - ground(map.position.x, map.position.z)) > 1.4) errors.push('The map is out of reach');
  if (world.getWaterLevel(...inside(0, 0)) === null) errors.push('No plunge pool below the falls');
  if (world.getHazardWaterLevel(...inside(0, 0)) !== null) errors.push('The plunge pool should be wadeable');

  // --------------------------------------------------------- FINDS AND THE LAKE
  // Everything there is to read has something on it, and a place in the journal that an old save will keep.
  const { items, box, shots, drawings } = QA.Finds;
  for (const [id, find] of [...Object.entries(items), ...box.map(find => ['box ' + find.id, find])]) {
    const picture = find.photo || find.drawn;
    if (!find.title || !find.body && !picture) errors.push('Nothing to see on ' + id);
    if (picture && !(picture in shots) && !(picture in drawings) && picture !== 'district') errors.push('No picture for ' + id);
    for (const key of [find.page].flat()) if (!QA.Journal.pages[key]) errors.push(`${id} belongs to no journal page`);
    if (find.fact && !QA.Journal.knows(find.fact)) errors.push(`A save would forget what ${id} says`);
  }
  // Walk out from a place in every direction, never jumping, until `it` is within reach.
  const walksTo = (from, it) => {
    const t = Object.assign(Object.create(game), { playerPos: new Vector3(), playerVel: new Vector3(), isCrouching: false, isSliding: false });
    const seen = new Set(), queue = [[from.x, t._findSurfaceBelow(from.x, from.y ?? ground(from.x, from.z), from.z), from.z]], p = t.playerPos;
    for (const [x, y, z] of queue) {
      if (Math.hypot(it.position.x - x, it.position.z - z) < it.radius && Math.abs(it.position.y - y) < 2.4) return true;
      for (let a = 0; a < 8; a++) {
        const u = x + Math.sin(a * Math.PI / 4) * .3, v = z + Math.cos(a * Math.PI / 4) * .3, key = Math.round(u / .3) + ',' + Math.round(v / .3);
        if (seen.has(key) || Math.hypot(u - it.position.x, v - it.position.z) > 45) continue;
        const floor = t._findSurfaceBelow(u, y, v);
        if (floor === null || Math.abs(floor - y) > .5 || world.getHazardWaterLevel(u, v) > floor) continue;
        p.set(u, floor, v); t._resolveWallCollisions();
        if (Math.hypot(p.x - u, p.z - v) > .1) continue;
        seen.add(key); queue.push([u, floor, v]);
      }
    }
    return false;
  };
  const { boat, pier } = level, isle = plan.lakes[0].island;
  const nearestTrail = ({ x, z }) => {
    let best = null;
    for (const line of Object.values(graph.trails)) for (let s = 0; s < line.length; s += 1) { const q = line.at(s), d = Math.hypot(q.x - x, q.z - z); if (!best || d < best.d) best = { x: q.x, z: q.z, d }; }
    return best;
  };
  for (const it of level.interactables) if (it.type === 'note' && it.find && !walksTo(nearestTrail(it.position), it)) errors.push('No way on foot to ' + it.id);
  for (const key of ['aunts', 'station', 'forgotten', 'open']) if (!level.sites[key]) errors.push('No building called ' + key);

  // Nothing flickers: no two boxes that look different have overlapping faces in one plane.
  {
    const { Faces } = QA, cells = new Map(), { boxes } = world.faces; let level2 = 0;
    for (const box of boxes) for (let i = 0; i < 6; i++) {
      const moved = { ...box, at: box.at.map((v, q) => v + [0, 1, 2].reduce((sum, a) => sum + box.axes[a][q] * (box.out[a * 2] - box.out[a * 2 + 1]) / 2, 0)), half: box.half.map((v, a) => v + (box.out[a * 2] + box.out[a * 2 + 1]) / 2) };
      const f = Faces.face(moved, i); f.box = box;
      for (const key of Faces.cells(f)) {
        if (!cells.has(key)) cells.set(key, []);
        for (const g of cells.get(key)) {
          if (g.box === box || g.box.look === box.look || g.n[0] * f.n[0] + g.n[1] * f.n[1] + g.n[2] * f.n[2] < .9995) continue;
          const gap = Math.abs(f.n[0] * (g.at[0] - f.at[0]) + f.n[1] * (g.at[1] - f.at[1]) + f.n[2] * (g.at[2] - f.at[2]));
          if (gap < .002 && Faces.overlap({ ...f, hu: f.hu - .01, hv: f.hv - .01 }, { ...g, hu: g.hu - .01, hv: g.hv - .01 })) { if (!level2++) errors.push('Surfaces share a plane at ' + f.at.map(n => n.toFixed(2))); }
        }
        cells.get(key).push(f);
      }
    }
    if (level2 > 1) errors.push(`${level2} pairs of surfaces share a plane`);
    if (boxes.length < 1000) errors.push('Too few boxes to check for flicker: ' + boxes.length);
  }

  // Things are solid because of their shape, not because somebody remembered to say so. Walk straight at a good
  // many of them from both sides and at the trail board: she never comes out beyond.
  const through = (x, z, yaw, reach, top) => {
    const s = Math.sin(yaw), c = Math.cos(yaw), y = game._findSurfaceBelow(x - s * reach, ground(x, z) + 1, z - c * reach);
    const t = Object.assign(Object.create(game), {
      playerPos: new Vector3(x - s * reach, y, z - c * reach), safeGround: null, playerVel: new Vector3(), grounded: true, aboard: null, fromBoat: false, currentCamp: level.campsites[1],
      playerYaw: yaw, coyoteTimer: 0, normalJumpUpgradeTimer: 0, jumpBufferTimer: 0, crouchGraceTimer: 0, stepTimer: 0, input: { moveX: s, moveZ: c }, ada: { group: { position: new Vector3() }, triggerSquash() {} },
    }), p = t.playerPos, [u, v] = [p.x, p.z];
    t._resolveWallCollisions();
    if (Math.hypot(p.x - u, p.z - v) > .01 || y > top - .4 || Math.abs(y - ground(u, v)) > .1) return false; // No room to start from, or high enough to step across
    for (let i = 0; i < 90 && !t.respawning; i++) {
      t._updatePlayer(1 / 60);
      const along = (p.x - x) * s + (p.z - z) * c, off = (p.x - x) * c - (p.z - z) * s;
      if (Math.abs(off) > .25) return false; // Slid off round the end of it
      if (along > 0) return p.y < top - .4; // Otherwise she has climbed on to something and gone over
    }
    return false;
  };
  const home = level.sites.station, board = home.at(-8.3, 0, 7.4);
  for (const turn of [0, Math.PI]) for (const off of [-.5, 0, .5]) {
    const x = board.x + Math.cos(home.yaw) * off, z = board.z - Math.sin(home.yaw) * off;
    if (through(x, z, home.yaw + turn, 1.5, board.y + 9)) errors.push(`The trail board can be walked through, ${off} m off its middle`);
  }
  if (world.solids.kept.length < 2000) errors.push('Hardly anything is solid: ' + world.solids.kept.length);
  for (const [i, w] of world.solids.kept.entries()) if (i % 7 === 0 && Math.abs(w.minY - ground(w.cx, w.cz)) < .8 && w.maxY > ground(w.cx, w.cz) + .9)
    for (const turn of [0, Math.PI]) if (through(w.cx, w.cz, (w.rotY || 0) + (w.halfD > w.halfW ? Math.PI / 2 : 0) + turn, size(w) + .5, w.maxY)) errors.push('She walks through something at ' + [w.cx, w.minY, w.cz].map(n => n.toFixed(1)));
  function size(w) { return w.radius ?? Math.min(w.halfW, w.halfD); }

  // Row from the dock and from all round the lake straight at the island. Wherever the boat fetches up, Ada
  // can step out, walk to the box, and reach the boat again.
  if (!boat.moored || Math.hypot(boat.x - pier.end.x, boat.z - pier.end.z) > 6) errors.push('The boat is not at the dock');
  const tin = level.interactables.find(it => it.type === 'box');
  // The stone it is under lies in plain sight: on level ground, clear of the earth all round, and dry.
  {
    const k = level.keepsake.position;
    for (let a = 0; a < 16; a++) for (const r of [.4, .8, 1.2]) {
      const y = ground(k.x + Math.sin(a * Math.PI / 8) * r, k.z + Math.cos(a * Math.PI / 8) * r);
      if (Math.abs(y - k.y) > .1) errors.push(`The flat stone is ${y > k.y ? 'buried' : 'hanging'} by ${Math.abs(y - k.y).toFixed(2)} m`);
    }
    if (k.y < boat.lake.level + .5) errors.push('The tin box would be in the water');
  }
  const rowTo = (x, z, ashore) => {
    for (let i = 0; i < 60 * 150; i++) {
      if (i % 20 === 0 && ashore()) return boat.landing();
      const want = Math.atan2(x - boat.x, z - boat.z) - boat.yaw, off = Math.atan2(Math.sin(want), Math.cos(want));
      boat.row(1 / 60, { moveZ: Math.abs(off) < 1.2 ? -1 : .7, moveX: MathUtils.clamp(-off * 2, -1, 1) });
    }
    return null;
  };
  const onIsle = () => { const q = boat.landing(); return q && Math.hypot(q.x - isle.x, q.z - isle.z) < isle.r + 6; };
  for (let i = -1; i < 10; i++) {
    boat.home();
    if (i >= 0) {
      const a = i * Math.PI / 5; let r = 200; // Well out on the water, on this bearing from the island
      while (r > 0 && boat.aground(isle.x + Math.sin(a) * r, isle.z + Math.cos(a) * r, a) > 0) r -= 2;
      Object.assign(boat, { x: isle.x + Math.sin(a) * r, z: isle.z + Math.cos(a) * r, yaw: a });
    }
    const from = i < 0 ? 'the dock' : 'bearing ' + i * 36, step = rowTo(isle.x, isle.z, onIsle);
    if (!step) { errors.push('No landing on the island from ' + from + ', stopped at ' + [boat.x, boat.z, boat.yaw, boat.speed].map(v => v.toFixed(1))); continue; }
    boat.sit();
    if (!walksTo(step, tin)) errors.push('No way to the tin box after landing from ' + from);
    if (!walksTo({ x: tin.position.x + .9, y: tin.position.y + 1, z: tin.position.z + .9 }, boat)) errors.push('Stranded on the island after landing from ' + from);
    if (i < 0 && !rowTo((pier.start.x + pier.end.x * 3) / 4, (pier.start.z + pier.end.z * 3) / 4, () => { const q = boat.landing(); return q && pier.inside(q.x, q.z, .5) > 0; })) errors.push('No way to bring the boat back to the dock, stopped at ' + [boat.x, boat.z, boat.yaw, boat.speed].map(v => v.toFixed(1)));
  }
  boat.home();

  // The boat is solid: she can walk or jump into it from the dock, stand anywhere in it, take it out from there,
  // and jump back to the dock. Walking at the dock climbs out on to it, the other sides hold her in, and if she goes in the water she is back in the boat.
  for (const fps of [30, 60, 120, 144, 240]) for (const jump of [false, true]) for (const v of [-1.5, -.8, 0, .7, 1.4]) {
    boat.home();
    const where = `at ${fps} Hz, ${jump ? 'jumping' : 'walking'} to ${v} m`, [tx, tz] = boat.hull(0, v), side = pier.nearest(tx, tz);
    const t = Object.assign(Object.create(game), {
      playerPos: new Vector3(side.x, pier.y, side.z), safeGround: new Vector3(side.x, pier.y, side.z), playerVel: new Vector3(), grounded: true,
      currentCamp: level.campsites[1], _checkCampsitesAndInteractables: QA.QuietAscentGame.prototype._checkCampsitesAndInteractables, _notice() {},
      aboard: null, fromBoat: false, playerYaw: 0, camYaw: 0, coyoteTimer: .1, normalJumpUpgradeTimer: 0, jumpBufferTimer: 0, crouchGraceTimer: 0, stepTimer: 0,
      input: {}, ada: { group: { position: new Vector3() }, triggerSquash() {}, updateAnimation() {}, updateTrail() {}, updateDropShadow() {}, row() {} },
    }), p = t.playerPos;
    const go = (seconds, steer, press) => { for (let i = 0; i < fps * seconds && !t.respawning; i++) { const [moveX, moveZ] = steer?.() || [0, 0]; t.input = { moveX, moveZ, jumpPressed: !i && press === 'jump', jumpHeld: press === 'jump', interactPressed: !i && press === 'use' }; t._updatePlayer(1 / fps); t._updateLake(1 / fps); } };
    const to = (x, z) => () => { const d = Math.hypot(x - p.x, z - p.z); return d < .15 ? [0, 0] : [(x - p.x) / Math.max(d, .9), (z - p.z) / Math.max(d, .9)]; };
    const standing = () => !t.respawning && t.grounded && t.fromBoat && boat.over(p.x, p.z) && p.y < boat.lake.level + .4;
    go(2, to(tx, tz), jump && 'jump');
    if (!standing()) { errors.push('The boat did not hold her ' + where); continue; }
    const docked = () => !t.respawning && t.grounded && !t.fromBoat && Math.abs(p.y - pier.y) < .01;
    for (let a = 0; a < 8 && standing(); a++) {
      for (let i = 0; i < 20 && standing(); i++) go(.05, () => [Math.sin(a * Math.PI / 4), Math.cos(a * Math.PI / 4)]);
      go(.4);
      if (docked()) go(2, to(tx, tz));
    }
    if (!standing()) { errors.push('She walked out through the side of the boat ' + where); continue; }
    go(1, to(...boat.hull(0, v)));
    if (t.interactionTarget !== boat) errors.push('Nothing to press in the boat ' + where);
    go(1.5, to(side.x, side.z));
    if (!docked()) errors.push('She could not climb out on to the dock ' + where);
    go(2, to(tx, tz)); const was = boat.local(p.x, p.z).map(n => n.toFixed(2)) + (standing() ? ' standing' : ''); go(1, to(side.x, side.z), 'jump');
    if (t.respawning || t.fromBoat || Math.abs(p.y - pier.y) > .01) errors.push(`She could not get back to the dock ${where}, from ${was}, ended ${[p.x, p.y, p.z].map(n => n.toFixed(2))}`);
    go(2, to(tx, tz), 'jump'); go(.1, null, 'use'); go(1);
    if (t.aboard !== boat) { errors.push('She could not take the boat out ' + where); continue; }
    go(1.2, null, 'jump');
    if (!standing()) { errors.push('She could not stand up in the boat ' + where); continue; }
    const [ox, oz] = boat.hull(9 * Math.sign(boat.local(side.x, side.z)[0] || 1) * -1, 0);
    go(2, to(ox, oz), 'jump');
    if (!t.respawning || t.recoveryPos?.distanceTo(boat.seat(new Vector3())) > .5) errors.push('Going in off the boat did not bring her back to it ' + where);
  }
  // Out on the lake she can stop, stand up, walk about while it glides, and take the oars again, as often as she likes.
  for (const fps of [30, 60, 120, 144, 240]) for (const lean of [-.6, 0, .6]) {
    boat.home();
    const where = `at ${fps} Hz, turning ${lean}`;
    const t = Object.assign(Object.create(game), {
      playerPos: new Vector3(pier.end.x, pier.y, pier.end.z), safeGround: null, playerVel: new Vector3(), grounded: true, currentCamp: level.campsites[1],
      _checkCampsitesAndInteractables: QA.QuietAscentGame.prototype._checkCampsitesAndInteractables, _notice() {},
      aboard: null, boarding: null, fromBoat: false, playerYaw: 0, camYaw: 0, coyoteTimer: .1, normalJumpUpgradeTimer: 0, jumpBufferTimer: 0, crouchGraceTimer: 0, stepTimer: 0,
      input: {}, ada: { group: { position: new Vector3() }, triggerSquash() {}, updateAnimation() {}, updateTrail() {}, updateDropShadow() {}, row() {} },
    }), p = t.playerPos;
    const go = (seconds, input = {}, key) => { for (let i = 0; i < fps * seconds; i++) { t.input = { moveX: 0, moveZ: 0, ...input, ...!i && key ? { [key]: true } : {} }; t._updatePlayer(1 / fps); t._updateLake(1 / fps); } };
    const within = () => !t.aboard && !t.respawning && t.fromBoat && boat.dry(p) && p.y < boat.lake.level + .4, standing = () => within() && t.grounded; // Stepping off a thwart she is in the air a moment
    t._board(boat); go(1);
    for (let round = 0; round < 3; round++) {
      // Out to open water, then away at the oars
      if (!round) Object.assign(boat, { x: -214, z: -630, yaw: 2.6 });
      go(5, { moveZ: -1, moveX: lean });
      const speed = boat.speed;
      if (boat.landing()) { errors.push('Not in open water ' + where); break; }
      go(1 / fps, {}, 'jumpPressed');
      if (!t.aboard || t.boarding) { errors.push('Jump without a direction took Ada off the oars ' + where); break; }
      go(1, {}, 'interactPressed');
      if (!standing()) { errors.push(`She could not stand up out on the lake ${where}, round ${round}`); break; }
      const from = [boat.x, boat.z]; go(1);
      if (!(speed > 1 && Math.hypot(boat.x - from[0], boat.z - from[1]) > .5)) errors.push('The boat stopped dead when she stood up ' + where);
      let out = false, far = 0;
      const [u0, v0] = boat.local(p.x, p.z);
      for (let a = 0; a < 8; a++) for (let i = 0; i < 12; i++) {
        go(.05, { moveX: Math.sin(a * Math.PI / 4), moveZ: Math.cos(a * Math.PI / 4) });
        out ||= !within(); const [u, v] = boat.local(p.x, p.z); far = Math.max(far, Math.hypot(u - u0, v - v0));
      }
      if (out) { errors.push(`She went out of the boat walking about in it ${where}, round ${round}`); break; }
      if (far < .7) errors.push('She could hardly move in the boat ' + where);
      if (t.interactionTarget !== boat || boat.promptText !== 'Take the oars') errors.push('Nothing to press to row again ' + where);
      go(1, {}, 'interactPressed');
      if (t.aboard !== boat || t.boarding) { errors.push(`She could not take the oars again ${where}, round ${round}`); break; }
    }
    if (t.aboard !== boat) continue;
    go(.1, {}, 'interactPressed'); go(20);
    const still = [boat.x, boat.z]; go(1);
    if (!standing()) errors.push('She did not stay in the boat at rest ' + where);
    if (Math.hypot(boat.x - still[0], boat.z - still[1]) > .02) errors.push('The boat never comes to rest ' + where);
  }
  boat.home();

  // ---------------------------------------------------------------- RETRIES
  function slip(kind, x, z, tx, tz, fps) {
    const bank = new Vector3(x, ground(x, z), z), len = Math.hypot(tx - x, tz - z);
    const t = Object.assign(Object.create(game), {
      playerPos: bank.clone(), safeGround: bank.clone(), playerVel: new Vector3(), grounded: true,
      playerYaw: Math.PI, coyoteTimer: .1, normalJumpUpgradeTimer: 0, jumpBufferTimer: 0,
      crouchGraceTimer: 0, stepTimer: 0, input: { moveX: (tx - x) / len, moveZ: (tz - z) / len },
      ada: { group: { position: new Vector3() }, triggerSquash() {} },
    });
    for (let i = 0; i < fps * 6 && !t.respawning; i++) t._updatePlayer(1 / fps);
    if (!t.respawning || !t.recoveryPos || (kind !== 'bridge') !== (t.splashY != null)) {
      errors.push(`No local retry at ${kind} ${fps} Hz, ended ${[t.playerPos.x, t.playerPos.y, t.playerPos.z].map(n => n.toFixed(1))}`);
      return;
    }
    t._advanceRespawn(1);
    t.input = { moveX: 0, moveZ: 0 };
    for (let i = 0; i < fps && !t.respawning; i++) t._updatePlayer(1 / fps);
    if (t.respawning || Math.hypot(t.playerPos.x - x, t.playerPos.z - z) > 16) errors.push('Retry is far from ' + kind);
  }
  function fallAt(fps, x, z, height = 3) {
    const y = ground(x, z);
    const drop = Object.assign(Object.create(game), {
      playerPos: new Vector3(x, y + height, z), safeGround: new Vector3(x, y + height, z),
      currentCamp: level.campsites[0], playerVel: new Vector3(), grounded: false, playerYaw: 0, input: { moveX: 0, moveZ: 0 },
      coyoteTimer: 0, normalJumpUpgradeTimer: 0, jumpBufferTimer: 0, crouchGraceTimer: 0, stepTimer: 0,
      ada: { group: { position: new Vector3() }, triggerSquash() {} },
    });
    for (let i = 0; i < fps * 5 && !drop.grounded && !drop.respawning; i++) drop._updatePlayer(1 / fps);
    return drop;
  }
  // Going into the gorge under the rope bridge, from the deck or either rim, puts Ada back
  // on the bank and leaves her there. Walking in from the creek is allowed.
  function plunge(fps) {
    const line = graph.chasm, len = Math.hypot(bridge.to[0] - bridge.from[0], bridge.to[1] - bridge.from[1]);
    const bx = (bridge.to[0] - bridge.from[0]) / len, bz = (bridge.to[1] - bridge.from[1]) / len;
    const jumps = [];
    for (let t = .05; t < 1; t += .05) for (const side of [-1, 1]) {
      const end = t < .5 ? bridge.from : bridge.to;
      jumps.push([bridge.from[0] + bx * len * t, bridge.from[1] + bz * len * t, -bz * side, bx * side, end]);
    }
    for (let s = 24; s < line.length; s += 6) for (const side of [-1, 1]) {
      const p = line.at(s), d = side * (p.w + 11), x = p.x - p.tz * d, z = p.z + p.tx * d;
      if (graph.barred(x, z) || ground(x, z) - ground(p.x, p.z) < 10) continue;
      jumps.push([x, z, p.tz * side, -p.tx * side, [x, z]]);
    }
    for (const [x, z, mx, mz, bank] of jumps) for (const jump of [false, true]) {
      const t = Object.assign(Object.create(game), {
        playerPos: new Vector3(x, game._findSurfaceBelow(x, 1e3, z), z), safeGround: new Vector3(bank[0], ground(...bank), bank[1]),
        playerVel: new Vector3(), grounded: true, playerYaw: 0, coyoteTimer: .1, normalJumpUpgradeTimer: 0, jumpBufferTimer: 0,
        crouchGraceTimer: 0, stepTimer: 0, input: { moveX: mx, moveZ: mz, jumpPressed: jump, jumpHeld: jump },
        ada: { group: { position: new Vector3() }, triggerSquash() {} },
      });
      const where = `${fps} Hz from ${[x, z].map(n => n.toFixed(0))}`;
      for (let i = 0; i < fps * 8 && !t.respawning; i++) { t._updatePlayer(1 / fps); t.input.jumpPressed = false; }
      const p = t.playerPos;
      if (!t.respawning) {
        const n = line.nearest(p.x, p.z);
        if (n && n.d < n.v(3) + 2 && p.y < ground(...bank) - 9) errors.push(`Survived the gorge at ${where}`);
        continue;
      }
      t._advanceRespawn(1);
      t.input = { moveX: 0, moveZ: 0 };
      for (let i = 0; i < fps && !t.respawning; i++) t._updatePlayer(1 / fps);
      if (t.respawning || p.y < ground(...bank) - 8) errors.push(`Retry leaves Ada in the gorge at ${where}`);
    }
    const start = line.at(line.length - 12);
    const t = Object.assign(Object.create(game), {
      playerPos: new Vector3(start.x, ground(start.x, start.z), start.z), safeGround: null, playerVel: new Vector3(), grounded: true, onTerrain: true,
      playerYaw: 0, coyoteTimer: 0, normalJumpUpgradeTimer: 0, jumpBufferTimer: 0, crouchGraceTimer: 0, stepTimer: 0, input: {},
    });
    for (let s = line.length - 15; s > 48; s -= 3) {
      const to = line.at(s), p = t.playerPos;
      for (let i = 0; i < fps * 3 && Math.hypot(to.x - p.x, to.z - p.z) > 1; i++) {
        const d = Math.hypot(to.x - p.x, to.z - p.z);
        t.input.moveX = (to.x - p.x) / d; t.input.moveZ = (to.z - p.z) / d;
        t._updatePlayer(1 / fps);
        if (t.respawning) { errors.push(`Walking up the gorge is a fall at ${fps} Hz, ${[p.x, p.z].map(n => n.toFixed(0))}`); return; }
      }
      if (Math.hypot(to.x - p.x, to.z - p.z) > 1) { errors.push(`Cannot walk the gorge at ${fps} Hz, ${[p.x, p.z].map(n => n.toFixed(0))}`); return; }
    }
  }
  for (const fps of [30, 60, 120]) {
    // Walk into the tarn from the campsite side and recover on the same bank.
    slip('tarn', 58, plan.tarn.z, plan.tarn.x, plan.tarn.z, fps);

    const stream = fallAt(fps, 104, 6);
    if (!stream.respawning || !stream.recoveryPos || stream.splashY == null)
      errors.push(`No local retry in waterfall stream at ${fps} Hz`);

    const shallow = fallAt(fps, ...inside(0, 0), 1);
    shallow.input.moveX = 1;
    for (let i = 0; i < fps / 3; i++) shallow._updatePlayer(1 / fps);
    const speed = Math.hypot(shallow.playerVel.x, shallow.playerVel.z);
    if (shallow.respawning || shallow.groundSurface !== 'marsh' || !(speed > 3.8 && speed < 4.3))
      errors.push(`Wading failed at ${fps} Hz, speed ${speed}`);

    const { x, z } = plan.start;
    const y = ground(x, z), drop = fallAt(fps, x, z, 25);
    if (drop.respawning || !drop.grounded || Math.abs(drop.playerPos.y - y) > .1)
      errors.push(`Cannot land a long dry drop at ${fps} Hz`);

    const leap = fallAt(fps, overlook.x, overlook.z, 1);
    leap.input = { moveX: 0, moveZ: -1, jumpPressed: true, jumpHeld: true };
    for (let i = 0; i < fps * 5 && !leap.respawning; i++) {
      leap._updatePlayer(1 / fps);
      leap.input.jumpPressed = false;
      if (leap.grounded && leap.playerPos.y < overlook.y - 8) break;
    }
    if (leap.respawning || !leap.grounded || leap.playerPos.y >= overlook.y - 8)
      errors.push(`Overlook leap failed at ${fps} Hz, ended at ${JSON.stringify(leap.playerPos)}`);

    plunge(fps);
    // Over the canyon rim, running or jumping, and back on top. The lake returns her to its shore.
    for (let x = -50; x <= 400; x += 30) for (const jump of [false, true]) {
      const line = graph.falls[1].line, n = line.nearest(x, -860), s = n && n.s, p = line.at(s || 0), d = p.w + 34;
      const side = Math.sign((-700 - p.z) * p.tx) || 1, bx = p.x - p.tz * d * side, bz = p.z + p.tx * d * side;
      if (!n || graph.barred(bx, bz) || graph.shore(bx, bz) < 2) continue;
      const t = Object.assign(Object.create(game), {
        playerPos: new Vector3(bx, ground(bx, bz), bz), safeGround: new Vector3(bx, ground(bx, bz), bz), currentCamp: level.campsites[0], playerVel: new Vector3(),
        grounded: true, playerYaw: 0, coyoteTimer: .1, normalJumpUpgradeTimer: 0, jumpBufferTimer: 0, crouchGraceTimer: 0, stepTimer: 0,
        input: { moveX: p.tz * side, moveZ: -p.tx * side, jumpPressed: jump, jumpHeld: jump }, ada: { group: { position: new Vector3() }, triggerSquash() {} },
      });
      for (let i = 0; i < fps * 12 && !t.respawning; i++) { t._updatePlayer(1 / fps); t.input.jumpPressed = jump && i % 20 === 0; }
      const where = `${fps} Hz from ${[bx, bz].map(v => v.toFixed(0))}`;
      if (!t.respawning || !t.recoveryPos) { errors.push(`Survived the canyon at ${where}, ended ${[t.playerPos.x, t.playerPos.y, t.playerPos.z].map(v => v.toFixed(0))}`); continue; }
      t._advanceRespawn(1);
      t.input = { moveX: 0, moveZ: 0 };
      for (let i = 0; i < fps && !t.respawning; i++) t._updatePlayer(1 / fps);
      if (t.respawning || t.playerPos.y < ground(bx, bz) - 8) errors.push(`Retry leaves Ada in the canyon at ${where}`);
    }
    slip('lake', ...spot.dock, lake.island.x, lake.island.z, fps);
    slip('bridge', ...bridge.from, ...bridge.to, fps);
    slip('creek', -4, 63, ...plan.creekStart, fps);
  }

  if (verbose || errors.length) for (const [name, got] of views) log(`${name}: ${(got * 100).toFixed(0)}%`);
  if (errors.length) throw new Error('\n' + errors.join('\n'));
  const done = parts.filter(part => PARTS.includes(part));
  log(done.includes('routes') ? 'PASS · All routes, sightlines, cave and retries at 30/60/120 Hz' : 'PASS · No way round the ' + done.join(' or the '));
})();

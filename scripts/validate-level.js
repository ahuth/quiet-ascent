// Level invariants: placement rules, benches, sightlines, every route on foot, the cave
// and local retries. `bash scripts/validate-level.sh [verbose]` runs it.
(function () {
  if (typeof load === 'function') load('scripts/headless.js');
  else require('./headless.js');
  const { QA, world, level, game, Vector3, MathUtils } = globalThis.headless;
  const log = typeof print === 'function' ? print : console.log;
  const verbose = typeof process !== 'undefined' ? process.argv[2] : globalThis.arguments?.length;
  const plan = QA.landscape, graph = world.graph;
  const ground = (x, z) => world.getGrottoGroundHeight(x, z);
  const errors = QA.Placement.validateLevel(world, level);

  // ---------------------------------------------------------------- BENCHES
  const benches = level.interactables.filter(item => item.type === 'bench');
  if (benches.length !== 2) errors.push('Expected benches at the overlook and the camp');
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
  ];
  const plainTrail = (x, z) => {
    const t = graph.sampleSpine(x, z);
    return t.dist < t.width && !obstacles.some(near => near(x, z) < 0);
  };
  function hike(name, points, fps) {
    const t = Object.assign(Object.create(game), {
      playerPos: level.campsites[0].spawnPos.clone(), playerVel: new Vector3(),
      grounded: true, onTerrain: true, playerYaw: Math.PI, coyoteTimer: .12, normalJumpUpgradeTimer: 0,
      jumpBufferTimer: 0, crouchGraceTimer: 0, stepTimer: 0, input: { jumpHeld: true },
    });
    const p = t.playerPos, met = new Set(), walks = QA.journalMap.walks();
    let stall = 0, jumps = 0, time = 0, walked = 0;
    for (const [x, z, exact] of points) {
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
  const routes = {
    'Radio Ridge': [...trail('timber'), ...trail('meadow'), ...crossing, ...trail('ridgeHome'), [camp.x - 2, camp.z + 3]],
    'Redrock Canyon': [...trail('timber'), ...canyon],
    'Secret cave': [...trail('timber'), ...canyon.slice(0, pool + 1), inside(-3, 7), inside(3, 4.6), inside(8, 1), inside(16, 0),
      inside(8, 1), inside(3, 4.6), inside(-3, 7), ...canyon.slice(pool)],
    'Creek': [...trail('timber'), [-1, 66], [-4, 61], ...level.creekLandings.map(p => [p.x, p.z, true]),
      [last.x + 6, last.z + 5], [42, -134], [camp.x - 2, camp.z + 3]],
  };
  // The places each route puts in the journal, in the order it reaches them.
  const places = QA.Journal.places(plan, graph);
  const journal = {
    'Radio Ridge': ['overlook', 'tower', 'bridge', 'camp'],
    'Redrock Canyon': ['overlook', 'canyon', 'falls', 'camp'],
    'Secret cave': ['overlook', 'canyon', 'falls', 'cave', 'camp'],
    'Creek': ['overlook', 'creek', 'camp'],
  };
  const taken = {
    'Radio Ridge': ['timber', 'meadow', 'ridgeHome'],
    'Redrock Canyon': ['timber', 'canyon'],
    'Secret cave': ['timber', 'canyon'],
    'Creek': ['timber'],
  };
  const mapped = {};
  // Every page has one note on the map, and every note can be reached from any other by stick.
  const { notes, stretches } = QA.journalMap, noted = Object.keys(notes).sort().join(), paged = Object.keys(QA.Journal.pages).sort().join();
  if (noted !== paged) errors.push(`Journal pages ${paged} do not match map notes ${noted}`);
  const finds = [...Object.values(journal), Object.keys(QA.Journal.pages)];
  for (const found of finds) for (const first of found) {
    const seen = new Set([first]);
    for (const key of seen) for (const way of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const hand = Object.assign(Object.create(QA.Journal.prototype), { picked: key, entries: () => ['intro', 'map', ...found], pick(to) { this.picked = to; }, hold() {} });
      hand.move(...way);
      seen.add(hand.picked);
    }
    if (seen.size !== found.length) errors.push(`From ${first} only ${[...seen]} can be picked on the map, out of ${found}`);
  }
  for (const [key, page] of Object.entries(QA.Journal.pages)) if (!page.image && !QA.sketches[key]) errors.push('No drawing for the journal page ' + key);
  for (const { key } of places) if (!QA.Journal.pages[key]) errors.push('No journal page for ' + key);
  for (const fps of [30, 60, 120]) for (const [name, points] of Object.entries(routes)) { mapped[name] = new Set(); hike(name, points, fps); }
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
  for (const { root, tip } of plan.windfalls) for (let t = .05; t < 1; t += .05) {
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
  const spot = plan.jumpHint;
  if (!firstJump || Math.hypot(firstJump.x - spot.x, firstJump.z - spot.z) > 2) errors.push('The jump prompt is not at the first log that blocks the trail');

  // Nobody reaches the edge of the ground, however hard they push and jump at it.
  const { minX, maxX, minZ, maxZ } = plan.bounds, probes = [];
  for (let x = minX + 26; x < maxX - 25; x += 5) probes.push([x, minZ + 26, 0, -1], [x, maxZ - 26, 0, 1]);
  for (let z = minZ + 26; z < maxZ - 25; z += 5) probes.push([minX + 26, z, -1, 0], [maxX - 26, z, 1, 0]);
  let nearestEdge = Infinity;
  for (const [x, z, dx, dz] of probes) for (const slant of [-.6, 0, .6]) {
    const t = Object.assign(Object.create(game), {
      playerPos: new Vector3(x, ground(x, z), z), playerVel: new Vector3(), grounded: true, onTerrain: true,
      playerYaw: 0, coyoteTimer: 0, normalJumpUpgradeTimer: 0, jumpBufferTimer: 0, crouchGraceTimer: 0, stepTimer: 0,
      input: { jumpHeld: true, moveX: dx + slant * dz, moveZ: dz + slant * dx },
    });
    const p = t.playerPos;
    for (let i = 0; i < 480 && !t.respawning; i++) {
      t.input.jumpPressed = i % 12 === 0;
      t._updatePlayer(1 / 60);
      const edge = Math.min(p.x - minX, maxX - p.x, p.z - minZ, maxZ - p.z);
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
      if (!n || n.d > 14) { errors.push('Ada can leave the hollow at ' + [p.x, p.y, p.z].map(v => v.toFixed(1))); break; }
    }
  }
  if (verbose) log(`Furthest from the trail in the hollow: ${strayed.toFixed(1)} m`);

  // Rock stands only where Ada cannot, so what stops her is always what she sees.
  let seed = 1, worst = Infinity, where = null;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const { xyz } of QA.Cliffs.build(graph, rand, () => {}).sheets) for (let i = 0; i < xyz.length; i += 3) {
    if (!(xyz[i + 1] > ground(xyz[i], xyz[i + 2]))) continue;
    const depth = graph.wallDepth(xyz[i], xyz[i + 2]);
    if (depth < worst) { worst = depth; where = xyz.slice(i, i + 3); }
  }
  if (verbose) log(`Rock stands at least ${worst.toFixed(2)} m behind where Ada is stopped`);
  if (!(worst > 0)) errors.push(`Rock stands ${worst.toFixed(2)} m into open ground at ${where.map(v => v.toFixed(1))}`);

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
  for (const leap of graph.leaps) {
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
    slip('bridge', ...bridge.from, ...bridge.to, fps);
    slip('creek', -4, 63, ...plan.creekStart, fps);
  }

  if (verbose || errors.length) for (const [name, got] of views) log(`${name}: ${(got * 100).toFixed(0)}%`);
  if (errors.length) throw new Error('\n' + errors.join('\n'));
  log('PASS · All routes, sightlines, cave and retries at 30/60/120 Hz');
})();

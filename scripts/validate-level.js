// Optional design diagnostics. Pass one or more of routes, leap, ridge and verbose.
(function () {
  require('./headless.js');
  const { QA, world, level, game, Vector3, MathUtils } = globalThis.headless;
  const log = console.log;
  const given = process.argv.slice(2);
  const verbose = given.includes('verbose');
  const available = ['routes', 'leap', 'ridge', 'gate'];
  const selected = given.filter(arg => arg !== 'verbose');
  if (selected.some(arg => !available.includes(arg))) throw new Error('Expected routes, leap, ridge, gate or verbose');
  const parts = selected.length ? selected : available;
  const plan = QA.landscape, graph = world.graph;
  const ground = (x, z) => world.getGrottoGroundHeight(x, z);
  const errors = parts.includes('routes') ? require('./routes.js')(globalThis.headless, verbose) : [];
  const spot = plan.places;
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
  // Everywhere running, jumping and even long jumping could possibly carry over one stretch of ground,
  // with nothing in the way.
  const flood = (X0, X1, Z0, Z1) => {
    const W = X1 - X0 + 1, H = Z1 - Z0 + 1, high = new Float32Array(W * H), footing = new Uint8Array(W * H);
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
    return spread;
  };

  // The old station's corner is shut in: only the split rock lets anyone through, the broken
  // trunk needs the long jump, and there is no way back up the ridge from the shore.
  if (parts.includes('ridge')) {
    const spread = flood(-327, -96, -572, -150);
    const { at: rock } = plan.splitRock, inRock = (x, z) => Math.hypot(x - rock[0], z - rock[1]) < 9;
    const hollow = [spot.oldStation, [-226, -400], [-212, -398]], floor = [[-180, -430], [-173, -405]], bench = [[-148, -417], [-150, -391]], outside = [[-110, -436], [-120, -250], [-240, -562]];
    const around = spread(outside, { shut: inRock, long: true }), through = spread(outside, { long: true }), plainly = spread([...floor, ...bench], { steps: true });
    for (const p of [...hollow, ...floor, ...bench]) { const way = around(p); if (way) errors.push(`The ridge can be got round to ${p}${verbose ? ' by ' + way.join(' < ') : ''}`); }
    for (const p of bench) if (!through(p)) errors.push(`The split rock does not let anyone through to ${p}`);
    for (const p of hollow) { const way = plainly(p); if (way) errors.push(`The old station can be reached without a long jump, at ${p}${verbose ? ' by ' + way.join(' < ') : ''}`); }
  }

  // A campsite that is a gate is the only way on to the next country. Shut the ground where Ada is
  // noted as having reached it, and nothing she does from this side gets there.
  if (parts.includes('gate')) for (const camp of level.campsites.filter(c => c.gate)) {
    const { minX, maxX } = graph.outline.bounds, Z0 = Math.round(camp.pos.z) - 90, Z1 = Math.round(camp.pos.z) + 50;
    const spread = flood(minX + 1, maxX - 1, Z0, Z1);
    const near = [], far = [];
    for (let x = minX + 1; x < maxX; x++) {
      if (graph.outline.inside(x, Z1) && ground(x, Z1) !== null && !graph.barred(x, Z1)) near.push([x, Z1]);
      for (let z = Z0; z < Z0 + 15; z += 3) if (graph.outline.inside(x, z)) far.push([x, z]);
    }
    const shut = (x, z) => Math.hypot(x - camp.pos.x, z - camp.pos.z) <= camp.triggerRadius;
    const around = spread(near, { shut, long: true, steps: true }), through = spread(near, { long: true });
    const leak = far.find(p => around(p));
    if (leak) errors.push(`${camp.name} can be passed by to reach ${leak}${verbose ? ' by ' + around(leak).join(' < ') : ''}`);
    if (!far.some(p => through(p))) errors.push(`${camp.name} does not let anyone through`);
  }

  if (errors.length) throw new Error('\n' + errors.join('\n'));
  log('PASS · ' + parts.join(', '));
})();

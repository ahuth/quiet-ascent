// Rock walls. Wherever Basin.wallDepth says Ada may not go and the ground climbs, this
// stands bedded, jointed rock in front of the slope. The rock is measured from the ground
// it covers, so a wall always meets its foot, follows its bank and closes over its crest.
(function (QA) {
  const { clamp, lerp, smoothstep } = THREE.MathUtils;
  const REACH = 7.2, STEP = .3; // How far into a bank to look for its crest, and how finely.
  const FRONT = .45;            // No rock stands nearer than this to where Ada is stopped.
  const DIP = [.05, -.035];     // The same tilt as the beds painted on the ground.

  // Lines where wallDepth crosses zero, with the wall on the left of travel.
  function trace(graph) {
    const { minX, maxX, minZ, maxZ } = graph.plan.bounds, S = 1;
    const cols = Math.round((maxX - minX) / S) + 1, rows = Math.round((maxZ - minZ) / S) + 1;
    const d = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) d[j * cols + i] = clamp(graph.wallDepth(minX + i * S, minZ + j * S), -2, 2) || 1e-4;
    const next = new Map(), entered = new Set(), point = new Map();
    // A crossing is named by its grid edge, so neighbouring cells share it.
    const cross = (i0, j0, i1, j1) => {
      const a = j0 * cols + i0, b = j1 * cols + i1, key = Math.min(a, b) * 2 + (j0 === j1 ? 0 : 1);
      if (!point.has(key)) {
        const t = d[a] / (d[a] - d[b]);
        point.set(key, [minX + S * lerp(i0, i1, t), minZ + S * lerp(j0, j1, t)]);
      }
      return key;
    };
    for (let j = 0; j + 1 < rows; j++) for (let i = 0; i + 1 < cols; i++) {
      const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], inside = c.map(([x, z]) => d[z * cols + x] > 0);
      if (inside.every(v => v === inside[0])) continue;
      const enter = [], leave = [];
      for (let k = 0; k < 4; k++) {
        const m = (k + 1) % 4;
        if (inside[k] !== inside[m]) (inside[k] ? leave : enter).push(cross(...c[k], ...c[m]));
      }
      enter.forEach((from, k) => { next.set(from, leave[k]); entered.add(leave[k]); });
    }
    const lines = [], walk = key => {
      const line = [];
      while (next.has(key)) { line.push(point.get(key)); const to = next.get(key); next.delete(key); key = to; }
      line.push(point.get(key));
      return line;
    };
    for (const key of [...next.keys()]) if (!entered.has(key)) lines.push(walk(key));
    for (const key of [...next.keys()]) if (next.has(key)) lines.push(walk(key));
    return lines.filter(line => line.length > 4);
  }

  // Even spacing and a steady inward normal.
  function rail(graph, line) {
    let pts = line;
    for (let pass = 0; pass < 3; pass++) pts = pts.map((p, i) => i && i + 1 < pts.length
      ? [0, 1].map(k => (pts[i - 1][k] + 2 * p[k] + pts[i + 1][k]) / 4) : p);
    const arc = [0];
    for (let i = 1; i < pts.length; i++) arc.push(arc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const length = arc[arc.length - 1], out = [];
    for (let s = 0, i = 0; s <= length; s += .5) {
      while (i + 2 < pts.length && arc[i + 1] < s) i++;
      const t = clamp((s - arc[i]) / (arc[i + 1] - arc[i] || 1), 0, 1);
      out.push([lerp(pts[i][0], pts[i + 1][0], t), lerp(pts[i][1], pts[i + 1][1], t)]);
    }
    const normals = out.map((_, i) => {
      const a = out[Math.max(0, i - 3)], b = out[Math.min(out.length - 1, i + 3)];
      const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
      return [-dz / len, dx / len];
    });
    // Whichever way the line was walked, inward is into the wall.
    let vote = 0;
    out.forEach((p, i) => { vote += Math.sign(graph.wallDepth(p[0] + normals[i][0], p[1] + normals[i][1])); });
    const flip = vote < 0 ? -1 : 1;
    return {
      length: (out.length - 1) * .5,
      at(s, depth) {
        const f = clamp(s * 2, 0, out.length - 1), i = Math.min(out.length - 2, Math.floor(f)), t = f - i;
        return [0, 1].map(k => lerp(out[i][k], out[i + 1][k], t) + depth * flip * lerp(normals[i][k], normals[i + 1][k], t));
      },
    };
  }

  // A field of angular masses. Each is a tilted plane cut off by sloping sides, and the
  // rock is whichever stands furthest out, so faces meet in edges instead of ripples.
  function masses(rand, wide, high, out) {
    const cells = new Map(), key = (i, j) => i * 4096 + j;
    const make = () => {
      const a = (rand() - .5) * .7;
      return { u: rand(), y: rand(), c: Math.cos(a), s: Math.sin(a), w: wide * (.45 + .6 * rand()), h: high * (.4 + .75 * rand()),
        o: out * (.25 + .75 * rand()), tu: (rand() - .5) * .5, ty: (rand() - .6) * .4, cut: .9 + rand() * 1.8 };
    };
    return (u, y) => {
      const ci = Math.floor(u / wide), cj = Math.floor(y / high);
      let best = 0;
      for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
        const k = key(i + 8, j + 64);
        if (!cells.has(k)) cells.set(k, make());
        const m = cells.get(k), du = u - (i + m.u) * wide, dy = y - (j + m.y) * high;
        const x = du * m.c + dy * m.s, z = dy * m.c - du * m.s;
        best = Math.max(best, Math.min(m.o + m.tu * x + m.ty * z, (m.w - Math.abs(x)) * m.cut, (m.h - Math.abs(z)) * m.cut));
      }
      return best;
    };
  }

  // Returns the rock as meshes and `top`, the highest rock over each metre of ground, for
  // the camera. `plant(x, y, z, soil)` is offered each spot where something could root.
  function build(graph, rand, plant) {
    const { minX, minZ, cell } = graph.plan.bounds, { cols, rows } = graph.grid, { noise } = QA.Terrain;
    const top = new Float32Array(cols * rows).fill(-Infinity), sheets = [];
    const beds = [-40];
    while (beds[beds.length - 1] < 120) beds.push(beds[beds.length - 1] + (rand() < .3 ? .7 + rand() * .5 : 1.5 + rand() * 2.3));

    for (const line of trace(graph)) {
      const path = rail(graph, line);
      if (path.length < 3) continue;
      // A wall is a few big plain slabs. Only here and there is it broken into smaller
      // blocks, and the long quiet stretches between are what make those worth seeing.
      const slabs = masses(rand, 7, 5.5, 1.7), blocks = masses(rand, 1.9, 2.3, .75), from = rand() * 99;
      const broken = (u, y) => smoothstep(noise(u * .075 + from, y * .11), .12, .42);
      const mass = (u, y) => slabs(u, y) + blocks(u, y) * broken(u, y);
      // Joints: where the wall is split from foot to crest, and how high each part stands.
      const joints = [];
      for (let u = 0; u < path.length; u += 2.5 + 12 * rand() ** 1.5) joints.push({ u, lean: (rand() - .5) * .3, deep: .35 + rand() * .75, wide: .25 + rand() * .3, crown: rand() < .4 ? .5 + 1.2 * rand() : .35 * rand(), push: .5 * rand() });

      const columns = [];
      for (let u = 0, k = 0, near = 0; u <= path.length; u += lerp(.7, .5, near)) {
        near = smoothstep(graph.biome('woods', ...path.at(u, 0)), .3, .6);
        while (k + 1 < joints.length && joints[k + 1].u < u) k++;
        columns.push(column(path, u, joints[k], joints[k + 1] || joints[k], mass, near));
      }
      weave(columns);
    }

    // One vertical line of the wall. Every point stands in front of the ground at its
    // own height, so the slope behind can never show through.
    function column(path, u, joint, after, mass, near) {
      // Look no further than the middle of the rock, or two sides of a spur would cross.
      const bank = [];
      for (let d = 0, last = -Infinity; d <= REACH; d += STEP) {
        const [x, z] = path.at(u, d), depth = graph.wallDepth(x, z);
        if (d > 1 && depth < last) break;
        last = depth;
        bank.push(graph.getGroundHeight(x, z) ?? -Infinity);
      }
      const far = (bank.length - 1) * STEP, foot = bank[0], crest = Math.max(...bank), rise = crest - foot;
      if (!(rise > 1)) return null;
      const reach = y => { const i = bank.findIndex(h => h >= y); return i < 0 ? far : Math.max(0, i - 1) * STEP; };
      const [mx, mz] = path.at(u, 1), size = Math.min(1, rise / 5);
      const dip = DIP[0] * mx + DIP[1] * mz + 1.3 * noise(u * .09, 3) + .5 * noise(u * .4, 9);
      const lip = crest + joint.crown * size, n = Math.max(3, Math.round((lip - foot + .7) / lerp(.7, .5, near))), points = [];
      for (let r = 0; r <= n; r++) {
        const inner = r > 0 && r < n, y = foot - .7 + (lip - foot + .7) * (r + (inner ? (rand() - .5) * .35 : 0)) / n;
        // Between ledges a bed stands upright, over the foot of its own stretch of slope.
        const bed = beds[Math.max(0, beds.findIndex(b => b - dip > y) - 1)] - dip;
        const slope = reach(Math.max(y, foot + .1)), stand = lerp(slope, reach(Math.max(bed, foot + .1)), .8);
        let split = 0;
        for (const j of [joint, after]) split = Math.max(split, j.deep * (1 - Math.abs(u - j.u - j.lean * (y - foot)) / j.wide));
        const wear = r === n ? .3 : 0;
        const relief = joint.push + mass(u, y), most = Math.max(FRONT, slope - .12);
        // Where the rock has no room to stand out, its shape is pressed into what room there is.
        const least = FRONT + Math.min(most - FRONT, 1.1) * clamp(1 - relief / 1.9 + split * .5, 0, 1);
        const d = Math.max(least, stand - .3 - size * relief + size * split + wear);
        points.push({ u: u + (inner ? (rand() - .5) * .12 : 0), y, d: Math.min(d, most) });
      }
      const back = Math.min(far + .3, reach(crest - .05) + 1.2);
      points.push({ u, y: lip + .05, d: Math.max(back, points[n].d + .3) }, { u, y: crest - 1.5, d: Math.max(back, points[n].d + .3) });
      for (let d = points[0].d; d <= back; d += .5) {
        const [x, z] = path.at(u, d), k = Math.round((z - minZ) / cell) * cols + Math.round((x - minX) / cell);
        // Lower ledges count only as high as they stand.
        const y = points.reduce((h, p) => p.d <= d + .3 ? Math.max(h, p.y) : h, -Infinity);
        for (const near of [k, k - 1, k + 1, k - cols, k + cols]) if (y > top[near]) top[near] = y;
      }
      const at = p => {
        let [x, z] = path.at(p.u, p.d);
        // Smoothing the line cuts its sharpest corners, so step back out of the open.
        for (let d = p.d; graph.wallDepth(x, z) < .2 && d < p.d + 1.5;) [x, z] = path.at(p.u, d += .15);
        return [x, p.y, z];
      };
      for (let r = 2; r < n; r++) if (points[r + 1].d - points[r].d > .3 && rand() < .22) {
        const [x, y, z] = at({ u, y: points[r].y + .05, d: points[r].d + .25 });
        plant(x, y, z, rand() < .5);
      }
      if (rand() < .3) {
        const [x, z] = path.at(u, .45 - rand() * .9);
        plant(x, graph.getGroundHeight(x, z), z, true);
      }
      return { foot, points: points.map(p => ({ ...p, xyz: at(p) })) };
    }

    // Sew neighbouring columns together, a cell-sized sheet at a time.
    function weave(columns) {
      const LONG = 60;
      for (let from = 0; from < columns.length - 1; from += LONG) {
        const part = columns.slice(from, from + LONG + 1), sheet = { xyz: [], ink: [], st: [], index: [] }, starts = [];
        part.forEach((c, i) => {
          starts.push(sheet.xyz.length / 3);
          if (!c) return;
          c.points.forEach((p, r) => {
            // Recesses are dark and edges are worn pale.
            let near = 0, count = 0;
            for (const o of [part[i - 2], part[i - 1], c, part[i + 1], part[i + 2]]) if (o) for (let q = r - 2; q <= r + 2; q++) {
              const v = o.points[clamp(q, 0, o.points.length - 3)];
              near += v.d; count++;
            }
            const hollow = r < c.points.length - 2 ? p.d - near / count : 0;
            sheet.xyz.push(...p.xyz);
            sheet.ink.push(clamp(1 - 1.15 * hollow, .42, 1.22), 0, 0);
            sheet.st.push(0, p.y - c.foot);
          });
        });
        for (let i = 0; i + 1 < part.length; i++) {
          const a = part[i], b = part[i + 1];
          if (!a || !b) continue;
          // Columns differ in length, so step up whichever side is lower.
          const A = a.points, B = b.points, tail = 2;
          let p = 0, q = 0;
          while (p < A.length - 1 || q < B.length - 1) {
            const upA = p < A.length - 1 && (q === B.length - 1 || (A.length - 1 - p <= tail || B.length - 1 - q <= tail
              ? A.length - p >= B.length - q : A[p + 1].y <= B[q + 1].y));
            if (upA) { sheet.index.push(starts[i] + p, starts[i + 1] + q, starts[i] + p + 1); p++; }
            else { sheet.index.push(starts[i] + p, starts[i + 1] + q, starts[i + 1] + q + 1); q++; }
          }
        }
        // The last column is the next sheet's first, so their light can be made to agree.
        sheet.head = from ? starts[1] : 0; sheet.tail = starts[starts.length - 1];
        if (sheet.index.length) sheets.push(sheet);
      }
    }
    return { sheets, top };
  }

  QA.Cliffs = { trace, build, FRONT };
})(window.QuietAscent);

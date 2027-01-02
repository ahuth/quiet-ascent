// Rock walls. Wherever Basin.wallDepth says Ada may not go and the ground climbs, this
// stands bedded, jointed rock in front of the slope. The rock is measured from the ground
// it covers, so a wall always meets its foot, follows its bank and closes over its crest.
function createCliffsModule(QA: Window['QuietAscent']) {
  const { clamp, lerp, smoothstep } = THREE.MathUtils;
  const REACH = 7.2, STEP = .3; // How far into a bank to look for its crest, and how finely.
  const FRONT = .45;            // No rock stands nearer than this to where Ada is stopped.
  const DIP = [.05, -.035];     // The same tilt as the beds painted on the ground.

  interface CliffGraph {
    outline: { bounds: { minX: number; maxX: number; minZ: number; maxZ: number; cell: number }; depth(x: number, z: number): number };
    grid: { cols: number; rows: number };
    plan: { hollow: { trail: string } };
    trails: Record<string, { cells: Map<number, number[]> }>;
    wallDepth(x: number, z: number): number;
    getGroundHeight(x: number, z: number): number | null;
    biome(name: string, x: number, z: number): number;
  }
  interface CliffJoint { u: number; lean: number; deep: number; wide: number; crown: number; push: number }
  interface CliffPoint { u?: number; y: number; d: number; xyz: [number, number, number] }
  interface CliffColumn { foot: number; points: CliffPoint[] }
  interface CliffSheet { xyz: number[]; ink: number[]; st: number[]; index: number[]; head: number; tail: number }
  interface CliffRail { length: number; at(s: number, depth: number, target?: [number, number]): [number, number] }

  // Lines where wallDepth crosses zero, with the wall on the left of travel.
  function trace(graph: CliffGraph) {
    const { minX, maxX, minZ, maxZ } = graph.outline.bounds, S = 1;
    const cols = Math.round((maxX - minX) / S) + 1, rows = Math.round((maxZ - minZ) / S) + 1;
    const d = new Float32Array(cols * rows);
    const hollowCells = graph.trails[graph.plan.hollow.trail].cells;
    for (let j = 0; j < rows; j++) {
      const z = minZ + j * S, row = j * cols, cz = Math.floor(z * 0.0625);
      for (let i = 0; i < cols; i++) {
        const x = minX + i * S;
        const edge = graph.outline.depth(x, z);
        if (edge < 0) { d[row + i] = 2; continue; }
        if (edge > 20 && !hollowCells.has(Math.floor(x * 0.0625) * 4096 + cz)) {
          d[row + i] = -2;
          continue;
        }
        const wd = graph.wallDepth(x, z);
        d[row + i] = (wd < -2 ? -2 : wd > 2 ? 2 : wd) || 1e-4;
      }
    }
    const next = new Map<number, number>(), entered = new Set<number>(), point = new Map<number, [number, number]>();
    // A crossing is named by its grid edge, so neighbouring cells share it.
    const cross = (i0: number, j0: number, i1: number, j1: number) => {
      const a = j0 * cols + i0, b = j1 * cols + i1, key = (a < b ? a : b) * 2 + (j0 === j1 ? 0 : 1);
      if (!point.has(key)) {
        const t = d[a] / (d[a] - d[b]);
        point.set(key, [minX + S * lerp(i0, i1, t), minZ + S * lerp(j0, j1, t)]);
      }
      return key;
    };
    const ci = [0, 0, 0, 0], cj = [0, 0, 0, 0], ins = [false, false, false, false];
    for (let j = 0; j + 1 < rows; j++) {
      const row = j * cols, row1 = row + cols;
      for (let i = 0; i + 1 < cols; i++) {
        const b0 = d[row + i] > 0, b1 = d[row + i + 1] > 0, b2 = d[row1 + i + 1] > 0, b3 = d[row1 + i] > 0;
        if (b0 === b1 && b1 === b2 && b2 === b3) continue;
        ci[0] = i; cj[0] = j; ins[0] = b0;
        ci[1] = i + 1; cj[1] = j; ins[1] = b1;
        ci[2] = i + 1; cj[2] = j + 1; ins[2] = b2;
        ci[3] = i; cj[3] = j + 1; ins[3] = b3;
        const enter: number[] = [], leave: number[] = [];
        for (let k = 0; k < 4; k++) {
          const m = (k + 1) & 3;
          if (ins[k] !== ins[m]) (ins[k] ? leave : enter).push(cross(ci[k], cj[k], ci[m], cj[m]));
        }
        for (let k = 0; k < enter.length; k++) { next.set(enter[k], leave[k]); entered.add(leave[k]); }
      }
    }
    const lines: [number, number][][] = [], walk = (key: number) => {
      const line: [number, number][] = [];
      while (next.has(key)) { line.push(point.get(key)!); const to = next.get(key)!; next.delete(key); key = to; }
      line.push(point.get(key)!);
      return line;
    };
    for (const key of [...next.keys()]) if (!entered.has(key)) lines.push(walk(key));
    for (const key of [...next.keys()]) if (next.has(key)) lines.push(walk(key));
    return lines.filter(line => line.length > 4);
  }

  // Even spacing and a steady inward normal.
  function rail(graph: CliffGraph, line: [number, number][]): CliffRail {
    let pts = line;
    for (let pass = 0; pass < 3; pass++) pts = pts.map((p, i: number): [number, number] => i && i + 1 < pts.length
      ? [(pts[i - 1][0] + 2 * p[0] + pts[i + 1][0]) / 4, (pts[i - 1][1] + 2 * p[1] + pts[i + 1][1]) / 4] : p);
    const arc = [0];
    for (let i = 1; i < pts.length; i++) arc.push(arc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const length = arc[arc.length - 1], out: [number, number][] = [];
    for (let s = 0, i = 0; s <= length; s += .5) {
      while (i + 2 < pts.length && arc[i + 1] < s) i++;
      const t = clamp((s - arc[i]) / (arc[i + 1] - arc[i] || 1), 0, 1);
      out.push([lerp(pts[i][0], pts[i + 1][0], t), lerp(pts[i][1], pts[i + 1][1], t)]);
    }
    const normals = out.map((_, i): [number, number] => {
      const a = out[Math.max(0, i - 3)], b = out[Math.min(out.length - 1, i + 3)];
      const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
      return [-dz / len, dx / len];
    });
    // Whichever way the line was walked, inward is into the wall.
    let vote = 0;
    for (let i = 0; i < out.length; i++) vote += Math.sign(graph.wallDepth(out[i][0] + normals[i][0], out[i][1] + normals[i][1]));
    const flip = vote < 0 ? -1 : 1;
    const nOut = out.length, maxI = nOut - 2;
    const ox = new Float64Array(nOut), oz = new Float64Array(nOut), nx = new Float64Array(nOut), nz = new Float64Array(nOut);
    for (let i = 0; i < nOut; i++) { ox[i] = out[i][0]; oz[i] = out[i][1]; nx[i] = normals[i][0] * flip; nz[i] = normals[i][1] * flip; }
    const pair: [number, number] = [0, 0];
    return {
      length: (nOut - 1) * .5,
      at(s: number, depth: number, target = pair) {
        let f = s * 2;
        if (f < 0) f = 0; else if (f > nOut - 1) f = nOut - 1;
        const i = f >= maxI ? maxI : (f | 0), t = f - i;
        target[0] = ox[i] + (ox[i + 1] - ox[i]) * t + depth * (nx[i] + (nx[i + 1] - nx[i]) * t);
        target[1] = oz[i] + (oz[i + 1] - oz[i]) * t + depth * (nz[i] + (nz[i + 1] - nz[i]) * t);
        return target;
      },
    };
  }

  // A field of angular masses. Each is a tilted plane cut off by sloping sides, and the
  // rock is whichever stands furthest out, so faces meet in edges instead of ripples.
  function masses(rand: () => number, wide: number, high: number, out: number) {
    type MassCell = { u: number; y: number; c: number; s: number; w: number; h: number; o: number; tu: number; ty: number; cut: number };
    const cells = new Map<number, MassCell>(), key = (i: number, j: number) => i * 4096 + j;
    const make = (): MassCell => {
      const a = (rand() - .5) * .7;
      return { u: rand(), y: rand(), c: Math.cos(a), s: Math.sin(a), w: wide * (.45 + .6 * rand()), h: high * (.4 + .75 * rand()),
        o: out * (.25 + .75 * rand()), tu: (rand() - .5) * .5, ty: (rand() - .6) * .4, cut: .9 + rand() * 1.8 };
    };
    return (u: number, y: number) => {
      const ci = Math.floor(u / wide), cj = Math.floor(y / high);
      let best = 0;
      for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
        const k = key(i + 8, j + 64);
        let m = cells.get(k);
        if (!m) { m = make(); cells.set(k, m); }
        const du = u - (i + m.u) * wide, dy = y - (j + m.y) * high;
        const x = du * m.c + dy * m.s, z = dy * m.c - du * m.s;
        best = Math.max(best, Math.min(m.o + m.tu * x + m.ty * z, (m.w - Math.abs(x)) * m.cut, (m.h - Math.abs(z)) * m.cut));
      }
      return best;
    };
  }

  // Returns the rock as meshes and `top`, the highest rock over each metre of ground, for
  // the camera. `plant(x, y, z, soil)` is offered each spot where something could root.
  function build(graph: CliffGraph, rand: () => number, plant: (x: number, y: number, z: number, soil: boolean) => void) {
    const { minX, minZ, cell } = graph.outline.bounds, { cols, rows } = graph.grid, { noise } = QA.Terrain;
    const top = new Float32Array(cols * rows).fill(-Infinity), sheets: CliffSheet[] = [], bank = new Float64Array(32);
    const beds = [-40];
    while (beds[beds.length - 1] < 120) beds.push(beds[beds.length - 1] + (rand() < .3 ? .7 + rand() * .5 : 1.5 + rand() * 2.3));
    for (let i = 0; beds[beds.length - 1] < 240; i++) beds.push(beds[beds.length - 1] + beds[i % 40 + 1] - beds[i % 40]); // Higher country repeats the lower beds.

    for (const line of trace(graph)) {
      const path = rail(graph, line);
      if (path.length < 3) continue;
      // A wall is a few big plain slabs. Only here and there is it broken into smaller
      // blocks, and the long quiet stretches between are what make those worth seeing.
      const slabs = masses(rand, 9, 7, 1.8), blocks = masses(rand, 2.4, 2.8, .7), from = rand() * 99;
      const broken = (u: number, y: number) => smoothstep(noise(u * .075 + from, y * .11), .30, .55);
      const mass = (u: number, y: number) => { const br = broken(u, y); return br > 0 ? slabs(u, y) + blocks(u, y) * br : slabs(u, y); };
      // Joints: where the wall is split from foot to crest, and how high each part stands.
      const joints: CliffJoint[] = [];
      for (let u = 0; u < path.length; u += 4 + 15 * rand() ** 1.4) joints.push({ u, lean: (rand() - .5) * .3, deep: .35 + rand() * .75, wide: .25 + rand() * .3, crown: rand() < .4 ? .5 + 1.2 * rand() : .35 * rand(), push: .5 * rand() });

      const columns: (CliffColumn | null)[] = [];
      for (let u = 0, k = 0, near = 0; u <= path.length; u += lerp(.7, .5, near)) {
        const pt = path.at(u, 0);
        near = smoothstep(graph.biome('woods', pt[0], pt[1]), .3, .6);
        while (k + 1 < joints.length && joints[k + 1].u < u) k++;
        columns.push(column(path, u, joints[k], joints[k + 1] || joints[k], mass, near));
      }
      for (const run of join(columns)) { weave(run); cap(run[0]); cap(run[run.length - 1]); }
    }

    // Around the nose of a spur a slice or two can find no bank to stand against, between neighbours that are
    // metres tall. Those are filled in from either side. A longer break is where the wall really ends.
    function join(columns: (CliffColumn | null)[]): CliffColumn[][] {
      const first = columns.find((c): c is CliffColumn => Boolean(c)), last = columns[columns.length - 1];
      const near = (a: CliffColumn, b: CliffColumn) => Math.hypot(a.points[0].xyz[0] - b.points[0].xyz[0], a.points[0].xyz[2] - b.points[0].xyz[2]);
      // A wall that comes all the way round is sewn to where it began.
      const ring = columns.length > 20 && columns[0] && first && last && near(first, last) < 1.6 ? [...columns, first] : [...columns];
      // A sliver with a gap either side of it is part of the gap.
      for (let i = 1; i < ring.length; i++) if (ring[i] && !ring[i - 1]) {
        let end = i; while (end < ring.length && ring[end]) end++;
        if (end < ring.length && end - i < 4) ring.fill(null, i, end);
        i = end;
      }
      const runs: CliffColumn[][] = []; let run: CliffColumn[] = [], gap = 0;
      for (const c of ring) {
        if (!c) { gap++; continue; }
        const before = run[run.length - 1];
        if (gap && before) {
          const fill = between(before, c, gap);
          if (fill) run.push(...fill); else { runs.push(run); run = []; }
        }
        run.push(c); gap = 0;
      }
      if (run.length) runs.push(run);
      return runs.filter(r => r.length > 1);
    }
    function between(a: CliffColumn, b: CliffColumn, count: number): CliffColumn[] | null {
      if (count > 14) return null;
      const A = a.points, B = b.points, n = Math.max(A.length, B.length) - 3, out: CliffColumn[] = [];
      // The same share of the way up each side. The last two points are the back of the crest.
      const pick = (P: CliffPoint[], r: number): { d: number; xyz: [number, number, number] } => {
        const top = P.length - 3;
        if (r > n) return P[top + r - n];
        const f = top * r / n, i = Math.min(top - 1, Math.floor(f)), t = f - i, p = P[i], q = P[i + 1];
        return { d: lerp(p.d, q.d, t), xyz: [lerp(p.xyz[0], q.xyz[0], t), lerp(p.xyz[1], q.xyz[1], t), lerp(p.xyz[2], q.xyz[2], t)] };
      };
      for (let i = 1; i <= count; i++) {
        const t = i / (count + 1), points: CliffPoint[] = [];
        for (let r = 0; r <= n + 2; r++) {
          const p = pick(A, r), q = pick(B, r), xyz: [number, number, number] = [lerp(p.xyz[0], q.xyz[0], t), lerp(p.xyz[1], q.xyz[1], t), lerp(p.xyz[2], q.xyz[2], t)];
          if (graph.wallDepth(xyz[0], xyz[2]) < .1) return null; // Across open ground
          points.push({ d: lerp(p.d, q.d, t), y: xyz[1], xyz });
          const k = Math.round((xyz[2] - minZ) / cell) * cols + Math.round((xyz[0] - minX) / cell);
          for (const m of [k, k - 1, k + 1, k - cols, k + cols]) if (xyz[1] > top[m]) top[m] = xyz[1];
        }
        rooted(points);
        out.push({ foot: lerp(a.foot, b.foot, t), points });
      }
      return out;
    }

    // The foot and the back of a wall both go down into whatever ground is there.
    function rooted(points: CliffPoint[]) {
      for (const p of [points[0], points[points.length - 1]]) {
        const y = graph.getGroundHeight(p.xyz[0], p.xyz[2]);
        if (y !== null && y - .5 < p.y) p.y = p.xyz[1] = y - .5;
      }
    }

    // Where a wall stops, a plain face closes its end, so there is no looking in behind it.
    function cap({ foot, points }: CliffColumn) {
      const back = points[points.length - 1].xyz, front = points[0].xyz;
      let low = Math.min(front[1], back[1]);
      for (let t = .125; t < 1; t += .125) { // Its lower edge keeps under the ground all the way back.
        const y = graph.getGroundHeight(lerp(front[0], back[0], t), lerp(front[2], back[2], t));
        if (y !== null) low = Math.min(low, front[1] + (y - .3 - front[1]) / t);
      }
      const sheet: CliffSheet = { xyz: [back[0], low, back[2]], ink: [1, 0, 0], st: [0, 0], index: [], head: 0, tail: 0 };
      points.forEach(({ xyz, y }, i) => {
        sheet.xyz.push(...xyz); sheet.ink.push(1, 0, 0); sheet.st.push(0, y - foot);
        if (i) sheet.index.push(0, i, i + 1);
      });
      sheet.tail = points.length + 1;
      sheets.push(sheet);
    }

    // One vertical line of the wall. Every point stands in front of the ground at its
    // own height, so the slope behind can never show through.
    function column(path: CliffRail, u: number, joint: CliffJoint, after: CliffJoint, mass: (u: number, y: number) => number, near: number): CliffColumn | null {
      // Look no further than the middle of the rock, or two sides of a spur would cross.
      let bLen = 0, crest = -Infinity;
      for (let d = 0, last = -Infinity; d <= REACH; d += STEP) {
        const pt = path.at(u, d), depth = graph.wallDepth(pt[0], pt[1]);
        if (d > 1 && depth < last) break;
        last = depth;
        const gh = graph.getGroundHeight(pt[0], pt[1]) ?? -Infinity;
        bank[bLen++] = gh;
        if (gh > crest) crest = gh;
      }
      const far = (bLen - 1) * STEP, foot = bank[0], rise = crest - foot;
      if (!(rise > 1)) return null;
      const reach = (y: number) => {
        for (let i = 0; i < bLen; i++) if (bank[i] >= y) return (i > 0 ? i - 1 : 0) * STEP;
        return far;
      };
      const mp = path.at(u, 1), mx = mp[0], mz = mp[1], size = rise < 5 ? rise * .2 : 1;
      const dip = DIP[0] * mx + DIP[1] * mz + 1.3 * noise(u * .09, 3) + .5 * noise(u * .4, 9);
      const lip = crest + joint.crown * size, n = Math.max(3, Math.round((lip - foot + .7) / lerp(.7, .5, near))), points: CliffPoint[] = [];
      const nBeds = beds.length;
      for (let r = 0; r <= n; r++) {
        const inner = r > 0 && r < n, y = foot - .7 + (lip - foot + .7) * (r + (inner ? (rand() - .5) * .35 : 0)) / n;
        // Between ledges a bed stands upright, over the foot of its own stretch of slope.
        const targetB = y + dip;
        let bi = 0;
        while (bi < nBeds && beds[bi] <= targetB) bi++;
        const bed = beds[bi > 0 ? bi - 1 : 0] - dip;
        const slope = reach(y > foot + .1 ? y : foot + .1), stand = lerp(slope, reach(bed > foot + .1 ? bed : foot + .1), .8);
        let split = joint.deep * (1 - Math.abs(u - joint.u - joint.lean * (y - foot)) / joint.wide);
        if (split < 0) split = 0;
        const sp2 = after.deep * (1 - Math.abs(u - after.u - after.lean * (y - foot)) / after.wide);
        if (sp2 > split) split = sp2;
        const wear = r === n ? .3 : 0;
        const relief = joint.push + mass(u, y), most = Math.max(FRONT, slope - .12);
        // Where the rock has no room to stand out, its shape is pressed into what room there is.
        const least = FRONT + Math.min(most - FRONT, 1.1) * clamp(1 - relief / 1.9 + split * .5, 0, 1);
        const d = Math.max(least, stand - .3 - size * relief + size * split + wear);
        points.push({ u: u + (inner ? (rand() - .5) * .12 : 0), y, d: d < most ? d : most, xyz: [0, 0, 0] });
      }
      const back = Math.min(far + .3, reach(crest - .05) + 1.2);
      const backD = Math.max(back, points[n].d + .3);
      points.push({ u, y: lip + .05, d: backD, xyz: [0, 0, 0] }, { u, y: crest - 1.5, d: backD, xyz: [0, 0, 0] });
      const pLen = points.length;
      for (let d = points[0].d; d <= back; d += .5) {
        const pt = path.at(u, d), k = Math.round((pt[1] - minZ) / cell) * cols + Math.round((pt[0] - minX) / cell);
        // Lower ledges count only as high as they stand.
        let y = -Infinity;
        const dLim = d + .3;
        for (let pi = 0; pi < pLen; pi++) { const p = points[pi]; if (p.d <= dLim && p.y > y) y = p.y; }
        if (y > top[k]) top[k] = y;
        if (y > top[k - 1]) top[k - 1] = y;
        if (y > top[k + 1]) top[k + 1] = y;
        if (y > top[k - cols]) top[k - cols] = y;
        if (y > top[k + cols]) top[k + cols] = y;
      }
      const at = (pu: number, py: number, pd: number): [number, number, number] => {
        let pt = path.at(pu, pd), x = pt[0], z = pt[1];
        // Smoothing the line cuts its sharpest corners, so step back out of the open.
        for (let d = pd; graph.wallDepth(x, z) < .2 && d < pd + 1.5;) { pt = path.at(pu, d += .15); x = pt[0]; z = pt[1]; }
        return [x, py, z];
      };
      for (let r = 2; r < n; r++) if (points[r + 1].d - points[r].d > .3 && rand() < .22) {
        const xyz = at(u, points[r].y + .05, points[r].d + .25);
        plant(xyz[0], xyz[1], xyz[2], rand() < .5);
      }
      if (rand() < .3) {
        const pt = path.at(u, .45 - rand() * .9);
        const gh = graph.getGroundHeight(pt[0], pt[1]);
        if (gh !== null) plant(pt[0], gh, pt[1], true);
      }
      for (let pi = 0; pi < pLen; pi++) {
        const p = points[pi];
        p.xyz = at(p.u!, p.y, p.d);
      }
      rooted(points);
      return { foot, points };
    }

    // Sew neighbouring columns together, a cell-sized sheet at a time.
    function weave(columns: CliffColumn[]) {
      const LONG = 60;
      for (let from = 0; from < columns.length - 1; from += LONG) {
        const part = columns.slice(from, from + LONG + 1), sheet: CliffSheet = { xyz: [], ink: [], st: [], index: [], head: 0, tail: 0 }, starts: number[] = [];
        const pCount = part.length;
        for (let i = 0; i < pCount; i++) {
          const c = part[i];
          starts.push(sheet.xyz.length / 3);
          if (!c) continue;
          const pts = c.points, ptsLen = pts.length, maxR = ptsLen - 3;
          for (let r = 0; r < ptsLen; r++) {
            const p = pts[r];
            // Recesses are dark and edges are worn pale.
            let near = 0, count = 0;
            const o0 = i > 1 ? i - 2 : 0, o1 = i + 2 < pCount ? i + 2 : pCount - 1;
            for (let oi = o0; oi <= o1; oi++) {
              const o = part[oi];
              if (!o) continue;
              const oPts = o.points, oMax = oPts.length - 3;
              for (let q = r - 2; q <= r + 2; q++) {
                const qi = q < 0 ? 0 : q > oMax ? oMax : q;
                near += oPts[qi].d; count++;
              }
            }
            const hollow = r < ptsLen - 2 ? p.d - near / count : 0;
            sheet.xyz.push(p.xyz[0], p.xyz[1], p.xyz[2]);
            sheet.ink.push(clamp(1 - 1.15 * hollow, .42, 1.22), 0, 0);
            sheet.st.push(0, p.y - c.foot);
          }
        }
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

  return { trace, build, FRONT };
}
window.QuietAscent.Cliffs = createCliffsModule(window.QuietAscent);

// Terrain primitives: splines, survey surfaces, carved lines and sight wedges.
// Each answers a question about a point, so landforms compose without order traps.
function createTerrainModule() {
  const { clamp, lerp, smoothstep } = THREE.MathUtils;

  // Rounds an authored polyline. Positions follow a Catmull-Rom curve. Heights
  // and widths stay linear between points, so water can never flow uphill.
  function spline(points: number[][], step = 3) {
    const out = [];
    for (let i = 0; i + 1 < points.length; i++) {
      const b = points[i], c = points[i + 1];
      const a = points[i - 1] || b, d = points[i + 2] || c;
      const n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
      for (let j = 0; j < n; j++) {
        const t = j / n, t2 = t * t, t3 = t2 * t;
        out.push(b.map((v: number, k) => typeof v !== 'number' ? v : k > 1 ? lerp(v, c[k], t)
          : .5 * (2 * v + (c[k] - a[k]) * t + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * t2 + (3 * v - a[k] - 3 * c[k] + d[k]) * t3)));
      }
    }
    out.push(points[points.length - 1].slice());
    return out;
  }

  // A smoothed line indexed by cell. `nearest` returns the distance, the side,
  // the arc length and the interpolated authored values, or null out of reach.
  class LineHit {
    _pts: number[][];
    _at: number; _bt: number; d: number; side: number; s: number;
    constructor(pts: number[][] | null, at: number, bt: number, d: number, side: number, s: number) {
      this._pts = pts ?? []; this._at = at; this._bt = bt;
      this.d = d; this.side = side; this.s = s;
    }
    v(k: number) {
      const a = this._pts[this._at][k];
      return a + (this._pts[this._at + 1][k] - a) * this._bt;
    }
  }

  class Line {
    points: number[][];
    cells: Map<number, number[]>;
    _grid: (number[] | undefined)[];
    arc: Float64Array; ax: Float64Array; az: Float64Array;
    vx: Float64Array; vz: Float64Array; invLen2: Float64Array;
    reach: number; reach2: number; length: number; minX: number; minZ: number; maxX: number; maxZ: number; _gridW: number; _gridH: number; _minCX: number; _minCZ: number;
    constructor(points: number[][], reach: number, step?: number) {
      this.points = spline(points, step);
      this.reach = reach;
      this.reach2 = reach * reach;
      const segs = this.points.length - 1;
      this.arc = new Float64Array(segs + 1);
      this.ax = new Float64Array(segs);
      this.az = new Float64Array(segs);
      this.vx = new Float64Array(segs);
      this.vz = new Float64Array(segs);
      this.invLen2 = new Float64Array(segs);
      const cellMap = new Map<number, number[]>();
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      let minCX = 1e9, maxCX = -1e9, minCZ = 1e9, maxCZ = -1e9;
      for (let i = 0; i < segs; i++) {
        const a = this.points[i], b = this.points[i + 1];
        const vx = b[0] - a[0], vz = b[1] - a[1], len2 = vx * vx + vz * vz;
        this.ax[i] = a[0]; this.az[i] = a[1];
        this.vx[i] = vx; this.vz[i] = vz;
        this.invLen2[i] = 1 / (len2 || 1);
        this.arc[i + 1] = this.arc[i] + Math.sqrt(len2);
        const loX = a[0] < b[0] ? a[0] : b[0], hiX = a[0] > b[0] ? a[0] : b[0];
        const loZ = a[1] < b[1] ? a[1] : b[1], hiZ = a[1] > b[1] ? a[1] : b[1];
        if (loX < minX) minX = loX; if (hiX > maxX) maxX = hiX;
        if (loZ < minZ) minZ = loZ; if (hiZ > maxZ) maxZ = hiZ;
        const x0 = Math.floor((loX - reach) * 0.0625);
        const x1 = Math.floor((hiX + reach) * 0.0625);
        const z0 = Math.floor((loZ - reach) * 0.0625);
        const z1 = Math.floor((hiZ + reach) * 0.0625);
        if (x0 < minCX) minCX = x0; if (x1 > maxCX) maxCX = x1;
        if (z0 < minCZ) minCZ = z0; if (z1 > maxCZ) maxCZ = z1;
        for (let x = x0; x <= x1; x++)
          for (let z = z0; z <= z1; z++) {
            const key = x * 4096 + z;
            let bucket = cellMap.get(key);
            if (!bucket) cellMap.set(key, bucket = []);
            bucket.push(i);
          }
      }
      this.cells = cellMap;
      this._minCX = minCX; this._minCZ = minCZ;
      this._gridW = maxCX >= minCX ? maxCX - minCX + 1 : 0;
      this._gridH = maxCZ >= minCZ ? maxCZ - minCZ + 1 : 0;
      this._grid = new Array(this._gridW * this._gridH);
      for (const [key, bucket] of cellMap) {
        const cz = ((key % 4096) + 6144) % 4096 - 2048;
        const cx = (key - cz) / 4096;
        this._grid[(cz - minCZ) * this._gridW + (cx - minCX)] = bucket;
      }
      this.minX = minX - reach; this.maxX = maxX + reach;
      this.minZ = minZ - reach; this.maxZ = maxZ + reach;
      this.length = this.arc[segs];
    }

    nearest(x: number, z: number, out: LineHit | null = null) {
      if (x < this.minX || x > this.maxX || z < this.minZ || z > this.maxZ) return null;
      const cx = Math.floor(x * 0.0625) - this._minCX, cz = Math.floor(z * 0.0625) - this._minCZ;
      if (cx < 0 || cx >= this._gridW || cz < 0 || cz >= this._gridH) return null;
      const list = this._grid[cz * this._gridW + cx];
      if (!list) return null;
      const ax = this.ax, az = this.az, vxA = this.vx, vzA = this.vz, invA = this.invLen2;
      let best = this.reach2, at = -1, bt = 0;
      for (let idx = 0; idx < list.length; idx++) {
        const i = list[idx];
        const rx = x - ax[i], rz = z - az[i];
        const vx = vxA[i], vz = vzA[i];
        let t = (rx * vx + rz * vz) * invA[i];
        if (t < 0) t = 0; else if (t > 1) t = 1;
        const dx = rx - vx * t, dz = rz - vz * t, d = dx * dx + dz * dz;
        if (d < best) { best = d; at = i; bt = t; }
      }
      if (at < 0) return null;
      const cross = vxA[at] * (z - az[at]) - vzA[at] * (x - ax[at]);
      const side = cross > 0 ? 1 : cross < 0 ? -1 : 1;
      const s = this.arc[at] + (this.arc[at + 1] - this.arc[at]) * bt;
      if (out) {
        out._pts = this.points; out._at = at; out._bt = bt;
        out.d = Math.sqrt(best); out.side = side; out.s = s;
        return out;
      }
      return new LineHit(this.points, at, bt, Math.sqrt(best), side, s);
    }

    // Which side of the line a point is on, however far away.
    sideOf([x, z]: number[]) {
      const a = this.points[0], b = this.points[this.points.length - 1];
      return Math.sign((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) || 1;
    }

    // Position and direction at an arc length, for placing things along the line.
    at(s: number) {
      let i = 0;
      while (i + 2 < this.points.length && this.arc[i + 1] < s) i++;
      const a = this.points[i], b = this.points[i + 1];
      const len = this.arc[i + 1] - this.arc[i] || 1, t = clamp((s - this.arc[i]) / len, 0, 1);
      return { x: lerp(a[0], b[0], t), z: lerp(a[1], b[1], t), y: lerp(a[2], b[2], t), w: lerp(a[3], b[3], t),
        tx: (b[0] - a[0]) / len, tz: (b[1] - a[1]) / len };
    }
  }

  // Thin-plate surface through every spot height.
  class Survey {
    at: (x: number, z: number) => number;
    constructor(spots: number[][]) {
      const n = spots.length, m = n + 3;
      const U = (r2: number) => r2 > 0 ? r2 * Math.log(r2) : 0;
      const A: Float64Array[] = [];
      for (let i = 0; i < m; i++) A.push(new Float64Array(m + 1));
      for (let i = 0; i < n; i++) {
        const [x, z, y] = spots[i];
        for (let j = 0; j < n; j++) A[i][j] = U((x - spots[j][0]) ** 2 + (z - spots[j][1]) ** 2);
        A[i][i] = 60; // A little give rounds off tightly spaced spots.
        [1, x, z].forEach((v, k) => { A[i][n + k] = A[n + k][i] = v; });
        A[i][m] = y;
      }
      for (let c = 0; c < m; c++) {
        let p = c;
        for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
        [A[c], A[p]] = [A[p], A[c]];
        for (let r = c + 1; r < m; r++) {
          const f = A[r][c] / A[c][c];
          if (f) for (let k = c; k <= m; k++) A[r][k] -= f * A[c][k];
        }
      }
      const w = new Float64Array(m);
      for (let r = m - 1; r >= 0; r--) {
        let v = A[r][m];
        for (let k = r + 1; k < m; k++) v -= A[r][k] * w[k];
        w[r] = v / A[r][r];
      }
      const sx = new Float64Array(n), sz = new Float64Array(n);
      for (let i = 0; i < n; i++) { sx[i] = spots[i][0]; sz[i] = spots[i][1]; }
      const wn = w[n], wn1 = w[n + 1], wn2 = w[n + 2];
      this.at = (x: number, z: number) => {
        let h = wn + wn1 * x + wn2 * z;
        for (let i = 0; i < n; i++) {
          const dx = x - sx[i], dz = z - sz[i], r2 = dx * dx + dz * dz;
          if (r2 > 0) h += w[i] * r2 * Math.log(r2);
        }
        return h;
      };
    }
  }

  // The ground is one or more surveyed rectangles that overlap where they join. This is the
  // edge of them all together: what is inside, how far in, and where the country opens.
  type Bounds = RegionPlan['bounds'];
  type EdgePoint = XZ & { d: number };
  class Outline {
    rects: Bounds[];
    bounds: Bounds;
    sides: { ax: number, az: number, bx: number, bz: number, nx: number, nz: number }[];
    centre: [number, number];
    own: Bounds[][];
    _near: EdgePoint;
    constructor(rects: Bounds[]) {
      this.rects = rects;
      const least = (k: keyof Bounds) => Math.min(...rects.map(r => r[k])), most = (k: keyof Bounds) => Math.max(...rects.map(r => r[k]));
      this.bounds = { minX: least('minX'), maxX: most('maxX'), minZ: least('minZ'), maxZ: most('maxZ'), cell: rects[0].cell };
      // Every side of every rectangle, less whatever lies inside another.
      this.sides = [];
      for (const r of rects) for (const [fixed, from, to, upright, nx, nz] of [
        [r.minX, r.minZ, r.maxZ, true, -1, 0], [r.maxX, r.minZ, r.maxZ, true, 1, 0],
        [r.minZ, r.minX, r.maxX, false, 0, -1], [r.maxZ, r.minX, r.maxX, false, 0, 1],
      ] as const) {
        let spans = [[from, to]];
        for (const o of rects) {
          if (o === r) continue;
          const [lo, hi, a, b] = upright ? [o.minX, o.maxX, o.minZ, o.maxZ] : [o.minZ, o.maxZ, o.minX, o.maxX];
          if (fixed > lo && fixed < hi) spans = spans.flatMap(([p, q]) => [[p, Math.min(q, a)], [Math.max(p, b), q]].filter(([u, v]) => v > u));
        }
        for (const [a, b] of spans) this.sides.push(upright ? { ax: fixed, az: a, bx: fixed, bz: b, nx, nz } : { ax: a, az: fixed, bx: b, bz: fixed, nx, nz });
      }
      // The middle of what the rectangles share. All of the edge can be seen from there.
      const inner = { minX: most('minX'), maxX: least('maxX'), minZ: most('minZ'), maxZ: least('maxZ') };
      if (!(inner.minX < inner.maxX && inner.minZ < inner.maxZ)) throw new Error('Regions must all overlap in one place');
      this.centre = [(inner.minX + inner.maxX) / 2, (inner.minZ + inner.maxZ) / 2];
      // Ground that belongs to one region alone.
      this.own = rects.map(r => rects.reduce((parts, o) => o === r ? parts : parts.flatMap(p => without(p, o)), [r]));
      this._near = { x: 0, z: 0, d: 0 };
    }
    inside(x: number, z: number) {
      for (const r of this.rects) if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) return true;
      return false;
    }
    // Metres in from the edge, exact up to `far`, or negative outside.
    depth(x: number, z: number, far = 20) {
      let deep = -Infinity;
      const rects = this.rects;
      for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        const m = Math.min(x - r.minX, r.maxX - x, z - r.minZ, r.maxZ - z);
        if (m > deep) deep = m;
      }
      if (deep > far) return deep;
      const d = this.nearest(x, z, this._near).d;
      return deep >= 0 ? d : -d;
    }
    // The closest point of the edge.
    nearest(x: number, z: number, out: EdgePoint | null = null) {
      let d2 = Infinity, px = 0, pz = 0;
      const sides = this.sides;
      for (let i = 0; i < sides.length; i++) {
        const { ax, az, bx, bz } = sides[i];
        const u = x < ax ? ax : x > bx ? bx : x;
        const v = z < az ? az : z > bz ? bz : z;
        const dx = x - u, dz = z - v, e = dx * dx + dz * dz;
        if (e < d2) { d2 = e; px = u; pz = v; }
      }
      const d = Math.sqrt(d2);
      if (out) { out.x = px; out.z = pz; out.d = d; return out; }
      return { x: px, z: pz, d };
    }
    // The same point, brought just inside if it is out.
    within(x: number, z: number, inset = 0) {
      if (this.inside(x, z)) return [x, z];
      const at = this.nearest(x, z);
      for (const r of this.rects) if (at.x >= r.minX && at.x <= r.maxX && at.z >= r.minZ && at.z <= r.maxZ)
        return [clamp(at.x, r.minX + inset, r.maxX - inset), clamp(at.z, r.minZ + inset, r.maxZ - inset)];
    }
    // How far a region's own survey counts here, 0 to 1. Together they make 1.
    share(i: number, x: number, z: number) {
      if (this.rects.length < 2) return 1;
      let sum = 0, mine = 0;
      for (let k = 0; k < this.own.length; k++) {
        let d = Infinity;
        for (const r of this.own[k]) d = Math.min(d, Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ)));
        if (d < 1e-6) return k === i ? 1 : 0;
        sum += 1 / d;
        if (k === i) mine = 1 / d;
      }
      return smoothstep(mine / sum, 0, 1);
    }
    // How far the edge is from the centre along a bearing.
    reach(dx: number, dz: number) {
      const [cx, cz] = this.centre;
      let far = Infinity;
      for (const { ax, az, bx, bz, nx } of this.sides) {
        const t = nx ? (ax - cx) / dx : (az - cz) / dz, at = nx ? cz + dz * t : cx + dx * t;
        if (t > 0 && at >= (nx ? az : ax) - 1e-6 && at <= (nx ? bz : bx) + 1e-6) far = Math.min(far, t);
      }
      return far;
    }
  }
  function without(a: Bounds, b: Bounds) {
    const x0 = Math.max(a.minX, b.minX), x1 = Math.min(a.maxX, b.maxX), z0 = Math.max(a.minZ, b.minZ), z1 = Math.min(a.maxZ, b.maxZ);
    if (x0 >= x1 || z0 >= z1) return [a];
    return [{ ...a, maxZ: z0 }, { ...a, minZ: z1 }, { ...a, minZ: z0, maxZ: z1, maxX: x0 }, { ...a, minZ: z0, maxZ: z1, minX: x1 }]
      .filter(r => r.maxX > r.minX && r.maxZ > r.minZ);
  }

  // Still water of any shape, from a ring of points on its shore.
  type Island = XZ & { y: number, r: number };
  class Lake {
    ring: number[][];
    island: Island;
    line: Line;
    _hit: LineHit;
    level: number; depth: number; reach: number; minX: number; minZ: number; maxX: number; maxZ: number;
    constructor({ level, pts, depth, island }: {level: number, pts: number[][], depth: number, island: Island}, reach = 30) {
      this.level = level; this.depth = depth; this.island = island; this.reach = reach;
      const n = pts.length, loop = [pts[n - 1], ...pts, pts[0], pts[1]], ring = spline(loop.map(([x, z]) => [x, z]), 6);
      // Drop the run-in at both ends, which only gives the curve its direction.
      const at = ([x, z]: number[], from: number) => { for (let i = from; i < ring.length; i++) if (Math.hypot(ring[i][0] - x, ring[i][1] - z) < 1e-6) return i; throw new Error('Lake shoreline must form a closed ring'); };
      const first = at(pts[0], 0);
      this.ring = ring.slice(first, at(pts[0], first + 1) + 1);
      this.line = new Line(this.ring, reach, 1e6);
      const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
      this.minX = Math.min(...xs); this.maxX = Math.max(...xs); this.minZ = Math.min(...zs); this.maxZ = Math.max(...zs);
      this._hit = new LineHit(null, 0, 0, 0, 1, 0);
    }
    contains(x: number, z: number) {
      if (x < this.minX || x > this.maxX || z < this.minZ || z > this.maxZ) return false;
      let inside = false;
      for (let i = 1; i < this.ring.length; i++) {
        const [ax, az] = this.ring[i - 1], [bx, bz] = this.ring[i];
        if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
      }
      return inside;
    }
    // Metres from the shore, negative on the water, and never more than `reach` either way.
    shore(x: number, z: number) {
      const r = this.reach;
      if (x < this.minX - r || x > this.maxX + r || z < this.minZ - r || z > this.maxZ + r) return r;
      const n = this.line.nearest(x, z, this._hit), d = n ? n.d : r;
      return this.contains(x, z) ? -d : d;
    }
  }

  // Value noise in [-1, 1]. Inlined hash and bilinear blend for hot terrain loops.
  function noise(x: number, z: number) {
    const i = Math.floor(x), j = Math.floor(z);
    let u = x - i, v = z - j;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const ix0 = Math.imul(i, 374761393), ix1 = (ix0 + 374761393) | 0;
    const jz0 = Math.imul(j, 668265263), jz1 = (jz0 + 668265263) | 0;
    let h = (ix0 + jz0) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); const a = ((h ^ (h >>> 16)) >>> 0);
    h = (ix1 + jz0) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); const b = ((h ^ (h >>> 16)) >>> 0);
    h = (ix0 + jz1) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); const c = ((h ^ (h >>> 16)) >>> 0);
    h = (ix1 + jz1) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); const d = ((h ^ (h >>> 16)) >>> 0);
    const r0 = a + (b - a) * u, r1 = c + (d - c) * u;
    return (r0 + (r1 - r0) * v) * 4.656612873077393e-10 - 1;
  }

  // Ceiling over a point for one line of sight. It opens like a funnel, so
  // framing trees and shoulders stay outside the picture instead of vanishing.
  function sightCeiling(view: {from: number[], to: number[], near: number, far: number}, x: number, z: number) {
    const [ax, az, ay] = view.from, [bx, bz, by] = view.to;
    const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
    const t = ((x - ax) * dx + (z - az) * dz) / len2;
    if (t < -.01 || t > .95) return Infinity;
    const off = Math.abs((x - ax) * dz - (z - az) * dx) / Math.sqrt(len2);
    return lerp(ay, by, t) + 1.15 * Math.max(0, off - lerp(view.near, view.far, t));
  }

  // Region weight with a ragged, noise-shifted edge.
  function regionWeight(blobs: number[][], x: number, z: number) {
    let d2 = Infinity;
    for (let i = 0; i < blobs.length; i++) {
      const b = blobs[i], dx = x - b[0], dz = z - b[1];
      const invR2 = b[3] || (b[3] = 1 / (b[2] * b[2]));
      const q = (dx * dx + dz * dz) * invR2;
      if (q < d2) d2 = q;
    }
    // Max noise shift is ±0.22, so outside [0.50, 1.34] the smoothstep(0.72, 1.12) is constant.
    if (d2 >= 1.8) return 0;
    if (d2 <= 0.25) return 1;
    return 1 - smoothstep(Math.sqrt(d2) + .16 * noise(x * .06, z * .06) + .06 * noise(x * .21, z * .21), .72, 1.12);
  }

  return { spline, Line, LineHit, Survey, Outline, Lake, noise, sightCeiling, regionWeight };
}
window.QuietAscent.Terrain = createTerrainModule();

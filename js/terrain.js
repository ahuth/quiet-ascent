// Terrain primitives: splines, survey surfaces, carved lines and sight wedges.
// Each answers a question about a point, so landforms compose without order traps.
(function (QA) {
  const { clamp, lerp, smoothstep } = THREE.MathUtils;

  // Rounds an authored polyline. Positions follow a Catmull-Rom curve. Heights
  // and widths stay linear between points, so water can never flow uphill.
  function spline(points, step = 3) {
    const out = [];
    for (let i = 0; i + 1 < points.length; i++) {
      const b = points[i], c = points[i + 1];
      const a = points[i - 1] || b, d = points[i + 2] || c;
      const n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
      for (let j = 0; j < n; j++) {
        const t = j / n, t2 = t * t, t3 = t2 * t;
        out.push(b.map((v, k) => typeof v !== 'number' ? v : k > 1 ? lerp(v, c[k], t)
          : .5 * (2 * v + (c[k] - a[k]) * t + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * t2 + (3 * v - a[k] - 3 * c[k] + d[k]) * t3)));
      }
    }
    out.push(points[points.length - 1].slice());
    return out;
  }

  // A smoothed line indexed by cell. `nearest` returns the distance, the side,
  // the arc length and the interpolated authored values, or null out of reach.
  class LineHit {
    constructor(pts, at, bt, d, side, s) {
      this._pts = pts; this._at = at; this._bt = bt;
      this.d = d; this.side = side; this.s = s;
    }
    v(k) {
      const a = this._pts[this._at][k];
      return a + (this._pts[this._at + 1][k] - a) * this._bt;
    }
  }

  class Line {
    constructor(points, reach, step) {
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
      this.cells = new Map();
      for (let i = 0; i < segs; i++) {
        const a = this.points[i], b = this.points[i + 1];
        const vx = b[0] - a[0], vz = b[1] - a[1], len2 = vx * vx + vz * vz;
        this.ax[i] = a[0]; this.az[i] = a[1];
        this.vx[i] = vx; this.vz[i] = vz;
        this.invLen2[i] = 1 / (len2 || 1);
        this.arc[i + 1] = this.arc[i] + Math.sqrt(len2);
        const x0 = Math.floor((Math.min(a[0], b[0]) - reach) * 0.0625);
        const x1 = Math.floor((Math.max(a[0], b[0]) + reach) * 0.0625);
        const z0 = Math.floor((Math.min(a[1], b[1]) - reach) * 0.0625);
        const z1 = Math.floor((Math.max(a[1], b[1]) + reach) * 0.0625);
        for (let x = x0; x <= x1; x++)
          for (let z = z0; z <= z1; z++) {
            const key = x * 4096 + z;
            let bucket = this.cells.get(key);
            if (!bucket) this.cells.set(key, bucket = []);
            bucket.push(i);
          }
      }
      this.length = this.arc[segs];
    }

    nearest(x, z, out = null) {
      const list = this.cells.get(Math.floor(x * 0.0625) * 4096 + Math.floor(z * 0.0625));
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
    sideOf([x, z]) {
      const a = this.points[0], b = this.points[this.points.length - 1];
      return Math.sign((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) || 1;
    }

    // Position and direction at an arc length, for placing things along the line.
    at(s) {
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
    constructor(spots) {
      const n = spots.length, m = n + 3;
      const U = r2 => r2 > 0 ? r2 * Math.log(r2) : 0;
      const A = [];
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
      this.at = (x, z) => {
        let h = wn + wn1 * x + wn2 * z;
        for (let i = 0; i < n; i++) {
          const dx = x - sx[i], dz = z - sz[i], r2 = dx * dx + dz * dz;
          if (r2 > 0) h += w[i] * r2 * Math.log(r2);
        }
        return h;
      };
    }
  }

  // Value noise in [-1, 1]. Inlined hash and bilinear blend for hot terrain loops.
  function noise(x, z) {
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
  function sightCeiling(view, x, z) {
    const [ax, az, ay] = view.from, [bx, bz, by] = view.to;
    const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
    const t = ((x - ax) * dx + (z - az) * dz) / len2;
    if (t < -.01 || t > .95) return Infinity;
    const off = Math.abs((x - ax) * dz - (z - az) * dx) / Math.sqrt(len2);
    return lerp(ay, by, t) + 1.15 * Math.max(0, off - lerp(view.near, view.far, t));
  }

  // Region weight with a ragged, noise-shifted edge.
  function regionWeight(blobs, x, z) {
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

  // How Ada moves, in metres and seconds. The movement code and the ground both read
  // these, so a crossing sized from them stays right when her jump is retuned.
  const Moves = { run: 7.6, jump: 11.4, longRun: 12.8, longJump: 8.6, rise: 25.5, fall: 29.5, coyote: .15 };
  const height = v => v * v / (2 * Moves.rise);
  const airtime = v => v / Moves.rise + Math.sqrt(2 * height(v) / Moves.fall);
  Moves.jumpHeight = height(Moves.jump);
  // Level distance from a standing edge. A bank at the waterline gives no time for a late jump.
  Moves.jumpReach = Moves.run * airtime(Moves.jump);
  Moves.longReach = Moves.longRun * airtime(Moves.longJump);
  QA.Moves = Moves;

  QA.Terrain = { spline, Line, LineHit, Survey, noise, sightCeiling, regionWeight };
})(window.QuietAscent);

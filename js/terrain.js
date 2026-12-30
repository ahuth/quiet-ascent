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
  class Line {
    constructor(points, reach, step) {
      this.points = spline(points, step);
      this.reach = reach;
      this.arc = [0];
      this.cells = new Map();
      for (let i = 0; i + 1 < this.points.length; i++) {
        const a = this.points[i], b = this.points[i + 1];
        this.arc.push(this.arc[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
        const cell = v => Math.floor(v / 16);
        for (let x = cell(Math.min(a[0], b[0]) - reach); x <= cell(Math.max(a[0], b[0]) + reach); x++)
          for (let z = cell(Math.min(a[1], b[1]) - reach); z <= cell(Math.max(a[1], b[1]) + reach); z++) {
            const key = x * 4096 + z;
            if (!this.cells.has(key)) this.cells.set(key, []);
            this.cells.get(key).push(i);
          }
      }
      this.length = this.arc[this.arc.length - 1];
    }

    nearest(x, z) {
      const list = this.cells.get(Math.floor(x * 0.0625) * 4096 + Math.floor(z * 0.0625));
      if (!list) return null;
      const pts = this.points;
      let best = this.reach * this.reach, at = -1, bt = 0;
      for (let idx = 0; idx < list.length; idx++) {
        const i = list[idx];
        const a = pts[i], b = pts[i + 1];
        const vx = b[0] - a[0], vz = b[1] - a[1];
        let t = ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz || 1);
        if (t < 0) t = 0; else if (t > 1) t = 1;
        const dx = x - a[0] - vx * t, dz = z - a[1] - vz * t, d = dx * dx + dz * dz;
        if (d < best) { best = d; at = i; bt = t; }
      }
      if (at < 0) return null;
      const a = pts[at], b = pts[at + 1];
      const side = Math.sign((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) || 1;
      return { d: Math.sqrt(best), side, s: this.arc[at] + (this.arc[at + 1] - this.arc[at]) * bt, v: k => a[k] + (b[k] - a[k]) * bt };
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

  function hash(x, z) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  // Value noise in [-1, 1].
  function noise(x, z) {
    const i = Math.floor(x), j = Math.floor(z);
    let u = x - i, v = z - j;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    return 2 * lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v) - 1;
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
      const b = blobs[i], dx = x - b[0], dz = z - b[1], r = b[2];
      const q = (dx * dx + dz * dz) / (r * r);
      if (q < d2) d2 = q;
    }
    // Max noise shift is ±0.22, so outside [0.50, 1.34] the smoothstep(0.72, 1.12) is constant.
    if (d2 >= 1.8) return 0;
    if (d2 <= 0.25) return 1;
    return 1 - smoothstep(Math.sqrt(d2) + .16 * noise(x * .06, z * .06) + .06 * noise(x * .21, z * .21), .72, 1.12);
  }

  QA.Terrain = { spline, Line, Survey, noise, sightCeiling, regionWeight };
})(window.QuietAscent);

// The country beyond the edge of the ground. Land is raised where the plan wants
// mountains and rivers then cut it down, so ridges branch, valleys join and every
// stream runs out to the lake in the west. Nothing out here can be reached.
function createHorizonModule(QA: Window['QuietAscent']) {
  const { clamp, lerp, smoothstep: s } = THREE.MathUtils;
  const HALF = 3600, MID = [0, -200], REACH = 3300; // Metres: the eroded square, and how much of it is drawn.
  const LAKE = { x: -1050, z: 150, rx: 430, rz: 250, y: -9 };
  // The creek's way from the western edge to the lake [x, z, surface].
  const RIVER = [[-180, 99, 2.4], [-260, 122, .5], [-345, 92, -2], [-450, 130, -4.5], [-560, 98, -7], [-690, 140, LAKE.y]];
  interface RiverSeg { ax: number; az: number; ay: number; vx: number; vz: number; dy: number; invLen2: number; }
  const RIVER_SEGS: RiverSeg[] = [];
  for (let i = 0; i + 1 < RIVER.length; i++) {
    const a = RIVER[i], b = RIVER[i + 1], vx = b[0] - a[0], vz = b[1] - a[1];
    RIVER_SEGS.push({ ax: a[0], az: a[1], ay: a[2], vx, vz, dy: b[2] - a[2], invLen2: 1 / (vx * vx + vz * vz) });
  }
  let _riverY = 0;
  function riverDist(x: number, z: number) {
    let best2 = 1e18, y = 0;
    for (let i = 0; i < RIVER_SEGS.length; i++) {
      const sg = RIVER_SEGS[i], rx = x - sg.ax, rz = z - sg.az;
      let t = (rx * sg.vx + rz * sg.vz) * sg.invLen2;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const dx = rx - sg.vx * t, dz = rz - sg.vz * t, d2 = dx * dx + dz * dz;
      if (d2 < best2) { best2 = d2; y = sg.ay + sg.dy * t; }
    }
    _riverY = y;
    return Math.sqrt(best2);
  }
  const INV_LAKE_RX = 1 / LAKE.rx, INV_LAKE_RZ = 1 / LAKE.rz;
  const shoreOf = (x: number, z: number) => {
    const u = (x - LAKE.x) * INV_LAKE_RX, v = (z - LAKE.z) * INV_LAKE_RZ;
    return Math.sqrt(u * u + v * v) + .16 * QA.Terrain.noise(x * .006, z * .006);
  };

  // Height over a square grid, from uplift, rivers that cut in proportion to the land
  // they drain, and slopes that slide once they are too steep to stand.
  class Erosion {
    n: number;
    h: Float32Array;
    step: number;
    constructor(uplift: (x: number, z: number) => number, base: (x: number, z: number) => number) {
      const noise = QA.Terrain.noise;
      let n = 128, h: Float32Array = new Float32Array(n * n);
      for (let k = 0; k < n * n; k++) h[k] = 20 + 9 * noise(k % n * .31, (k / n | 0) * .31);
      for (const [size, years] of [[128, 40], [256, 5]]) {
        if (size !== n) { h = this._finer(h, n); n = size; }
        h = this._age(h, n, years, uplift, base);
      }
      this.n = n; this.h = h; this.step = 2 * HALF / n;
    }
    _finer(h: Float32Array, n: number) {
      const m = n * 2, out = new Float32Array(m * m), noise = QA.Terrain.noise;
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
        const x = Math.min(n - 1.001, i / 2), z = Math.min(n - 1.001, j / 2), a = x | 0, b = z | 0, u = x - a, v = z - b, k = b * n + a;
        out[j * m + i] = (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + n] * (1 - u) + h[k + n + 1] * u) * v + 420 / m * noise(i * .47, j * .47);
      }
      return out;
    }
    _age(h: Float32Array, n: number, years: number, uplift: (x: number, z: number) => number, base: (x: number, z: number) => number) {
      const size = n * n, step = 2 * HALF / n, to = new Int32Array(size), far = new Float32Array(size), U = new Float32Array(size), floor = new Float32Array(size), rest = new Float32Array(size);
      const first = new Int32Array(size), after = new Int32Array(size), order = new Int32Array(size), stack = new Int32Array(size), area = new Float32Array(size);
      const noise = QA.Terrain.noise;
      for (let k = 0; k < size; k++) {
        const i = k % n, j = k / n | 0, x = MID[0] + (i + .5) * step - HALF, z = MID[1] + (j + .5) * step - HALF;
        floor[k] = i && j && i < n - 1 && j < n - 1 ? base(x, z) : 0; U[k] = uplift(x, z);
        rest[k] = .74 + .30 * noise(x * .004, z * .004) + .42 * s(U[k], .9, 2);
      }
      const stepDiag = step * 1.4142, invDiag = 1 / 1.4142, step2 = step * step;
      const DT = 42, CUT = .0058, cutDt = CUT * DT;
      const n1 = n + 1, nm1 = n - 1, onemN = 1 - n, negNp1 = -n - 1;
      for (let year = 0; year < years; year++) {
        first.fill(-1);
        let top = 0, count = 0;
        for (let k = 0; k < size; k++) {
          to[k] = k; area[k] = step2;
          const fl = floor[k];
          if (fl > -900) { h[k] = fl; continue; }
          const hk = h[k];
          let steep = 0, bestTo = k, bestFar = step;
          let g = hk - h[k + 1]; if (g > steep) { steep = g; bestTo = k + 1; bestFar = step; }
          g = hk - h[k - 1]; if (g > steep) { steep = g; bestTo = k - 1; bestFar = step; }
          g = hk - h[k + n]; if (g > steep) { steep = g; bestTo = k + n; bestFar = step; }
          g = hk - h[k - n]; if (g > steep) { steep = g; bestTo = k - n; bestFar = step; }
          g = (hk - h[k + n1]) * invDiag; if (g > steep) { steep = g; bestTo = k + n1; bestFar = stepDiag; }
          g = (hk - h[k + nm1]) * invDiag; if (g > steep) { steep = g; bestTo = k + nm1; bestFar = stepDiag; }
          g = (hk - h[k + onemN]) * invDiag; if (g > steep) { steep = g; bestTo = k + onemN; bestFar = stepDiag; }
          g = (hk - h[k + negNp1]) * invDiag; if (g > steep) { steep = g; bestTo = k + negNp1; bestFar = stepDiag; }
          to[k] = bestTo; far[k] = bestFar;
        }
        for (let k = 0; k < size; k++) { const tk = to[k]; if (tk !== k) { after[k] = first[tk]; first[tk] = k; } }
        for (let k = 0; k < size; k++) if (to[k] === k) {
          stack[top++] = k;
          while (top) { const c = stack[--top]; order[count++] = c; for (let d = first[c]; d >= 0; d = after[d]) stack[top++] = d; }
        }
        for (let q = size - 1; q >= 0; q--) { const k = order[q], tk = to[k]; if (tk !== k) area[tk] += area[k]; }
        // Downstream first, so each reach is cut to the level of the one below it.
        for (let q = 0; q < size; q++) {
          const k = order[q];
          if (floor[k] > -900) continue;
          const raised = h[k] + U[k] * DT;
          const tk = to[k];
          if (tk === k) { h[k] = raised; continue; }
          const low = h[tk], fk = far[k];
          const F = cutDt * Math.sqrt(area[k]) / fk;
          // Hard beds stand in cliffs and soft ones lie back.
          const hard = Math.sin((low + (.03 * k) % 7) * .041) > .25 ? 1.35 : 1;
          const cutH = (raised + F * low) / (1 + F), slipH = low + rest[k] * hard * fk;
          h[k] = cutH < slipH ? cutH : slipH;
        }
      }
      return h;
    }
    at(x: number, z: number) {
      const n = this.n, h = this.h, invStep = 1 / this.step, maxI = n - 1.001;
      let u = (x - MID[0] + HALF) * invStep - .5;
      let v = (z - MID[1] + HALF) * invStep - .5;
      if (u < 0) u = 0; else if (u > maxI) u = maxI;
      if (v < 0) v = 0; else if (v > maxI) v = maxI;
      const a = u | 0, b = v | 0, p = u - a, q = v - b, k = b * n + a;
      const h0 = h[k], h1 = h[k + n];
      return (h0 + (h[k + 1] - h0) * p) * (1 - q) + (h1 + (h[k + n + 1] - h1) * p) * q;
    }
  }

  interface HorizonLine {
    nearest(x: number, z: number, out?: unknown): { d: number; v(i: number): number } | null;
  }
  interface HorizonOutline {
    centre: [number, number];
    sides: { ax: number; az: number; bx: number; bz: number }[];
    nearest(x: number, z: number, out?: { x: number; z: number; d: number }): { x: number; z: number; d: number };
    within(x: number, z: number, margin: number): [number, number];
    reach(dx: number, dz: number): number;
  }
  interface HorizonGraph {
    plan: { camp: { x: number; z: number }; mountain: { x: number; z: number }; overlook: { x: number; y: number; z: number } };
    outline: HorizonOutline;
    falls: { line: { points: number[][] } }[];
    regions: { bounds: { minX: number; maxX: number; minZ: number; maxZ: number } }[];
    getGroundHeight(x: number, z: number): number | null;
  }
  interface HorizonRings {
    A: number;
    R: number;
    W: number;
    edges: number[][];
    outs: number[];
    xyz: Float32Array;
    rays: Float64Array;
  }

  class Horizon {
    graph: HorizonGraph;
    outline: HorizonOutline;
    peak: XZ;
    big: number;
    gorges: HorizonLine[];
    _hit: unknown;
    _near: { x: number; z: number; d: number };
    land: Erosion;
    rings!: HorizonRings;
    normals!: Float32Array;
    ink!: Float32Array;
    constructor(graph: HorizonGraph) {
      const { camp, mountain, overlook } = graph.plan, noise = QA.Terrain.noise;
      this.graph = graph; this.outline = graph.outline;
      // The mountain keeps its bearing from camp, where the view of it was composed, but
      // stands well past the last of the ground. It grows with its distance from the first
      // overlook, so it always fills the same part of the sky there.
      const along = [mountain.x - camp.x, mountain.z - camp.z], AWAY = 4.7, DRAWN = 3;
      const at = (k: number): XZ => ({ x: camp.x + along[0] * k, z: camp.z + along[1] * k }), from = (q: XZ) => Math.hypot(q.x - overlook.x, q.z - overlook.z);
      this.peak = at(AWAY);
      const P = this.peak, big = this.big = from(P) / from(at(DRAWN)) * 1.06;
      // The gorges that run on past the edge of the ground.
      this.gorges = graph.falls.slice(1).map(({ line }) => new QA.Terrain.Line(line.points, 420, 40));
      this._hit = new QA.Terrain.LineHit(null, 0, 0, 0, 1, 0);
      this._near = { x: 0, z: 0, d: 0 };
      const arms = [[.9, 620], [2.6, 700], [4.3, 560]].map(([a, len]) => [Math.cos(a), Math.sin(a), len * .4 * big, len * big]);
      // How far out a point is, as the first region counts it from its own middle.
      const middles = graph.regions.map(({ bounds: b }) => [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2, Math.hypot(b.maxX - b.minX, b.maxZ - b.minZ) / 2]);
      const baseHalf = middles[0][2], nMid = middles.length;
      const spread = (x: number, z: number) => {
        let low = Infinity;
        for (let i = 0; i < nMid; i++) {
          const m = middles[i], d = Math.hypot(x - m[0], z - m[1]) - m[2] + baseHalf;
          if (d < low) low = d;
        }
        return low;
      };
      const spires = [[1120, 175, 120], [1010, 395, 95], [1290, 470, 130], [1190, 20, 90]].map(([sx, sz, w]) => [sx, sz, 1 / (w * w)]);
      const [inv250, inv520, inv820, inv120] = [250, 520, 820, 120].map(w => 1 / (w * big) ** 2), wide = (big * 820) ** 2 * 14;
      const uplift = (x: number, z: number) => {
        const r = spread(x, z);
        const wx = x + 160 * noise(x * .0018, z * .0018), wz = z + 160 * noise(x * .0018 + 50, z * .0018);
        let u = .035 + .10 * s(r, 340, 900) * (.6 + .5 * noise(x * .002, z * .002));
        if (r > 1000) u += .46 * s(r, 1000, 2500) * s(noise(wx * .00085 + 4, wz * .00085) * .5 + .5, .22, .74);
        const dwx = wx - P.x, dwz = wz - P.z, d2 = dwx * dwx + dwz * dwz;
        const dnx = x - P.x, dnz = z - P.z, near2 = dnx * dnx + dnz * dnz;
        let mass = 0;
        if (near2 < wide) mass += 2.1 * Math.exp(-near2 * inv250);
        if (d2 < wide) {
          mass += .62 * Math.exp(-d2 * inv520) + .20 * Math.exp(-d2 * inv820);
          for (let i = 0; i < arms.length; i++) {
            const ar = arms[i], along = dwx * ar[0] + dwz * ar[1];
            if (along > 0 && along < ar[3]) {
              const off = dwx * -ar[1] + dwz * ar[0];
              mass += .5 * Math.exp(-(off * off) * inv120) * (1 - s(along, ar[2], ar[3]));
            }
          }
        }
        u += mass;
        // A row of towers over the canyon rim.
        if (x > 650 && z > -260 && z < 860) {
          for (let i = 0; i < spires.length; i++) {
            const sp = spires[i], ex = x - sp[0], ez = z - sp[1], q = (ex * ex + ez * ez) * sp[2];
            if (q < 14) u += .85 * Math.exp(-q);
          }
        }
        // The valley to the west stays low all the way to the lake and past it.
        const fromRiver = x < 320 && x > -1180 && z > -400 && z < 650 ? riverDist(x, z) : 999;
        const openR = s(fromRiver, 60, 480);
        const ldx = (x - LAKE.x) * INV_LAKE_RX, ldz = (z - LAKE.z) * INV_LAKE_RZ;
        const openL = ldx * ldx + ldz * ldz < 5.2 ? s(shoreOf(x, z), 1, 2) : 1;
        const open = openR < openL ? openR : openL;
        // Nothing rises in a gorge or on its rims, so the country beyond it stands back.
        for (let i = 0; i < this.gorges.length; i++) { const n = this.gorges[i].nearest(x, z, this._hit); if (n) u *= .1 + .9 * s(n.d, 130, 280); }
        return u * (.06 + .94 * open) * (x < LAKE.x ? .35 + .65 * s(Math.abs(z - LAKE.z), 150, 900) : 1);
      };
      const base = (x: number, z: number) => {
        const ldx = (x - LAKE.x) * INV_LAKE_RX, ldz = (z - LAKE.z) * INV_LAKE_RZ;
        if (ldx * ldx + ldz * ldz < 1.44 && shoreOf(x, z) < 1) return LAKE.y - 3;
        if (x < LAKE.x && Math.abs(z - LAKE.z) < 145 && Math.abs(z - LAKE.z - 90 * noise(x * .003, 2)) < 50) return LAKE.y - 3;
        if (x > -150 || x < -720 || z < 60 || z > 170) return -1000;
        return riverDist(x, z) < 16 ? _riverY : -1000;
      };
      if (QA.baked?.horizon) {
        const bh = QA.baked.horizon;
        this.land = Object.assign(Object.create(Erosion.prototype) as Erosion, { n: bh.n, h: bh.h, step: bh.step });
      } else {
        this.land = new Erosion(uplift, base);
        // Rivers decide the mountain's shape, but its top stands at one angle over the first overlook.
        const { h, n, step } = this.land, SUMMIT = .414, goal = overlook.y + SUMMIT * from(P);
        const cells: [number, number][] = [];
        let tallest = 0;
        for (let k = 0; k < h.length; k++) {
          const near = 1 - s(Math.hypot(MID[0] + (k % n + .5) * step - HALF - P.x, MID[1] + ((k / n | 0) + .5) * step - HALF - P.z), 450 * big, 1000 * big);
          if (near > 0) { cells.push([k, near]); if (near === 1) tallest = Math.max(tallest, h[k]); }
        }
        for (const [k, near] of cells) h[k] *= lerp(1, goal / tallest, near);
      }
      this._build();
    }

    // Height outside the edge. It leaves the ground level with it, and stays low enough
    // near by never to hide what is behind.
    height(x: number, z: number, near = this.outline.nearest(x, z, this._near), rim: number | undefined = undefined) {
      const noise = QA.Terrain.noise, out = near.d;
      if (out < .5) return (rim ?? this.rim(near)) - .25;
      const wx = x + 15 * noise(x * .011, z * .011), wz = z + 15 * noise(x * .011 + 30, z * .011);
      let wild = this.land.at(wx, wz);
      // Finer spurs and gullies than the rivers were worked out on.
      const rough = s(wild, 40, 260);
      if (rough > 0) {
        for (let o = 0, a = .0085, m = 30; o < 4; o++, a *= 2.3, m *= .42) wild += rough * m * (1 - 2 * Math.abs(noise(x * a + o * 9, z * a)));
      }
      let y = wild;
      if (out < 900) {
        if (rim === undefined) rim = this.rim(near);
        if (out < 430) {
          const nearH = rim - 10 * s(out, 10, 150) + 7 * noise(x * .013, z * .013) * s(out, 0, 60) + 2.5 * noise(x * .05, z * .05) * s(out, 0, 20);
          y = lerp(nearH, wild, s(out, 50, 430));
        }
        const roof = (rim > 44 ? rim : 44) + 4 + .055 * out;
        if (y > roof) y = lerp(Math.min(y, roof + 9 * Math.log(1 + (y - roof) / 9)), y, s(out, 450, 900));
      }
      if (x < -40 && x > -840 && z > -50 && z < 280) {
        const d = riverDist(x, z);
        if (d < 130) y = lerp(_riverY - .5, y, s(d, 10, 130));
      }
      const ldx = (x - LAKE.x) * INV_LAKE_RX, ldz = (z - LAKE.z) * INV_LAKE_RZ;
      if (ldx * ldx + ldz * ldz < 1.44 && shoreOf(x, z) < 1.02) y = Math.min(y, LAKE.y);
      for (let gi = 0; gi < this.gorges.length; gi++) {
        const n = this.gorges[gi].nearest(x, z, this._hit);
        if (!n) continue;
        // The same floor and walls as inside, under a rim that stands level for a way back.
        const d = n.d + 22 * noise(x * .012, z * .012) + 7 * noise(x * .05, z * .05), w = n.v(3), brow = 48 + 8 * noise(x * .004, z * .004);
        y = lerp(Math.max(y, brow), y, s(d, w + 90, 400));
        y = Math.min(y, lerp(n.v(2), y, .55 * s(d, w, w + 14) + .45 * s(d, w + 34, w + 50)));
        // The wall sets out from the line it has where the ground ends.
        if (out < 36 && n.d < 400) y = lerp(y, (rim ?? this.rim(near)) - .25, (1 - s(out, 0, 36)) * (1 - s(n.d, 300, 400)));
      }
      return y;
    }
    rim({ x, z }: XZ) { const [u, v] = this.outline.within(x, z, .01); return this.graph.getGroundHeight(u, v) ?? 40; }
    // How far a point is into a gorge and its bare rims, 0 to 1.
    bare(x: number, z: number) {
      let k = 0;
      for (let i = 0; i < this.gorges.length; i++) { const n = this.gorges[i].nearest(x, z, this._hit); if (n) k = Math.max(k, 1 - s(n.d, n.v(3) + 60, n.v(3) + 190)); }
      return k;
    }
    // Where trees stand, 0 to 1. The painted forest and the planted one share it.
    forest(x: number, z: number, y: number, slope: number) {
      if (slope >= .98 || y <= LAKE.y + 1.5 || y >= 275 * this.big) return 0;
      const noise = QA.Terrain.noise, patch = .5 + .5 * noise(x * .0085 + 3, z * .0085);
      const peak = 1 - s(Math.hypot(x - this.peak.x, z - this.peak.z), 650 * this.big, 1000 * this.big);
      const line = (205 + 90 * (patch - .5)) * lerp(1, this.big, peak);
      if (y >= line + 25) return 0;
      const fine = .5 + .5 * noise(x * .03, z * .03 + 8);
      const p = s(patch * .88 + fine * .12, .34, .42);
      if (p <= 0) return 0;
      const rFade = (x < -150 && x > -720 && z > 60 && z < 175) ? s(riverDist(x, z), 14, 24) : 1;
      return p * (1 - s(slope, .62, .98)) * (1 - s(y, line - 55, line + 25)) * s(y, LAKE.y + 1.5, LAKE.y + 6) * rFade * (1 - this.bare(x, z));
    }

    _build() {
      const A = 720, R = 84, W = A + 1, count = W * (R + 1), xyz = new Float32Array(count * 3), nor = new Float32Array(count * 3), ink = new Float32Array(count * 3);
      const flat = Math.hypot(QA.paint.SUN.x, QA.paint.SUN.z), rise = QA.paint.SUN.y / flat, sx = QA.paint.SUN.x / flat, sz = QA.paint.SUN.z / flat;
      // Rays go out from the middle of the join. Some are spread evenly round the compass and
      // the rest along the edge, up and down as well as along, so that neither a far side nor
      // a slanting one is left coarse, and the land meets the ground where the edge runs down a cliff.
      const [cx, cz] = this.outline.centre, FINE = 4800, turn = [0], points: [number, number, number][] = [];
      for (let i = 0; i <= FINE; i++) {
        const a = i / FINE * Math.PI * 2, dx = Math.sin(a), dz = -Math.cos(a), far = this.outline.reach(dx, dz);
        const x = cx + dx * far, z = cz + dz * far;
        points.push([x, z, this.rim({ x, z })]);
      }
      const gap = (i: number) => Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], 3 * (points[i][2] - points[i - 1][2]));
      let round = 0;
      for (let i = 1; i <= FINE; i++) round += gap(i);
      for (let i = 1; i <= FINE; i++) turn.push(turn[i - 1] + .4 / FINE + .6 * gap(i) / round);
      const rays = new Float64Array(A + 1);
      for (let i = 0, k = 1; i <= A; i++) {
        const want = i / A * turn[FINE];
        while (k < FINE && turn[k] < want) k++;
        rays[i] = (k - 1 + clamp((want - turn[k - 1]) / (turn[k] - turn[k - 1]), 0, 1)) / FINE * Math.PI * 2;
      }
      // One ray goes to every corner, so that no step cuts across it.
      for (const { ax, az, bx, bz } of this.outline.sides) for (const [x, z] of [[ax, az], [bx, bz]]) {
        const a = (Math.atan2(x - cx, cz - z) + Math.PI * 2) % (Math.PI * 2);
        let near = 1;
        for (let i = 2; i < A; i++) if (Math.abs(rays[i] - a) < Math.abs(rays[near] - a)) near = i;
        rays[near] = a;
      }
      const edges = Array.from(rays, (a, i) => {
        const dx = Math.sin(i === A ? 0 : a), dz = -Math.cos(i === A ? 0 : a), edge = this.outline.reach(dx, dz);
        // Nothing is drawn past the square that was eroded.
        const lim = Math.min((dx > 0 ? MID[0] + HALF - cx : cx - MID[0] + HALF) / Math.max(1e-6, Math.abs(dx)), (dz > 0 ? MID[1] + HALF - cz : cz - MID[1] + HALF) / Math.max(1e-6, Math.abs(dz)));
        return [dx, dz, edge, Math.min(1, (lim - edge - 40) / REACH)];
      });
      const outs = Array.from({ length: R + 1 }, (_, j) => { const t = j / R; return REACH * (.07 * t + .93 * t ** 1.75); });
      this.rings = { A, R, W, edges, outs, xyz, rays };
      for (let j = 0; j <= R; j++) {
        const rowK = j * W * 3;
        for (let i = 0; i <= A; i++) {
          const e = edges[i], k = rowK + i * 3, dist = e[2] + outs[j] * e[3], x = cx + e[0] * dist, z = cz + e[1] * dist;
          xyz[k] = x; xyz[k + 1] = i === A ? xyz[rowK + 1] : this.height(x, z); xyz[k + 2] = z;
        }
      }
      const land = this.land;
      for (let j = 0; j <= R; j++) {
        const jPrev = j > 0 ? j - 1 : 0, jNext = j < R ? j + 1 : R;
        const rowOff = j * W, prevOff = jPrev * W, nextOff = jNext * W, past = clamp(outs[j] / 400, 0, 1);
        for (let i = 0; i <= A; i++) {
          const k = (rowOff + i) * 3;
          const l = (rowOff + (i === 0 ? A - 1 : i - 1)) * 3, r = (rowOff + (i >= A - 1 ? 0 : i + 1)) * 3;
          const a = (prevOff + i) * 3, b = (nextOff + i) * 3;
          const ux = xyz[r] - xyz[l], uy = xyz[r + 1] - xyz[l + 1], uz = xyz[r + 2] - xyz[l + 2];
          const vx = xyz[b] - xyz[a], vy = xyz[b + 1] - xyz[a + 1], vz = xyz[b + 2] - xyz[a + 2];
          let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const len = Math.sqrt(nx * nx + ny * ny + nz * nz) * (ny < 0 ? -1 : 1) || 1;
          nx /= len; ny /= len; nz /= len;
          nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz;
          const x = xyz[k], y = xyz[k + 1], z = xyz[k + 2];
          // Mountains throw long shadows over the country behind them.
          let sun = 1;
          if (j > 30) for (let d = 45; d < 900 && sun > 0; d *= 1.32) {
            const v = .5 + (y + 6 + d * rise - land.at(x + sx * d, z + sz * d)) / (10 + d * .05);
            if (v < sun) sun = v;
          }
          ink[k] = sun < 0 ? 0 : sun > 1 ? 1 : sun;
          ink[k + 1] = this.forest(x, z, y, Math.sqrt(nx * nx + nz * nz) / (ny > .05 ? ny : .05));
          ink[k + 2] = past * (1 - .9 * this.bare(x, z)); // A gorge keeps the colours of the ground it runs out of.
        }
      }
      this.normals = nor; this.ink = ink;
    }

    // A point past the edge: `u` is how far round, 0 to 1, and `out` how far along that ray.
    place(u: number, out: number): [number, number] {
      const { A, rays } = this.rings, [cx, cz] = this.outline.centre, i = Math.min(A - 1, u * A | 0), a = lerp(rays[i], rays[i + 1], u * A - i);
      const dx = Math.sin(a), dz = -Math.cos(a), dist = this.outline.reach(dx, dz) + out;
      return [cx + dx * dist, cz + dz * dist];
    }
    // Ground at any point out here, read from the drawn surface itself.
    sample(x: number, z: number) {
      const { A, R, W, outs, xyz, rays, edges } = this.rings, [cx, cz] = this.outline.centre, dist = Math.hypot(x - cx, z - cz), dx = (x - cx) / dist, dz = (z - cz) / dist;
      const a = (Math.atan2(dx, -dz) + Math.PI * 2) % (Math.PI * 2);
      let i = 0, top = A;
      while (top - i > 1) { const mid = (i + top) >> 1; if (rays[mid] <= a) i = mid; else top = mid; }
      const u = (a - rays[i]) / (rays[i + 1] - rays[i]), out = (dist - lerp(edges[i][2], edges[i + 1][2], u)) / lerp(edges[i][3], edges[i + 1][3], u);
      if (!(out > 0) || out >= REACH) return null;
      let j = 0; while (j < R - 1 && outs[j + 1] < out) j++;
      const v = (out - outs[j]) / (outs[j + 1] - outs[j]), k = j * W + i;
      const mix = (from: Float32Array, o: number) => lerp(lerp(from[k * 3 + o], from[k * 3 + 3 + o], u), lerp(from[(k + W) * 3 + o], from[(k + W) * 3 + 3 + o], u), v);
      return { y: mix(xyz, 1), forest: mix(this.ink, 1), sun: mix(this.ink, 0), out };
    }

    draw(scene: THREE.Scene) {
      const { paint } = QA, { A, R, W, xyz } = this.rings;
      const pos = new THREE.BufferAttribute(xyz, 3), nor = new THREE.BufferAttribute(this.normals, 3), ink = new THREE.BufferAttribute(this.ink, 3);
      const material = paint(`
        float past=ink.z;
        // The mountain is painted as if it stood where its size in the sky suggests: the same
        // snow line, the same woods at its foot and the same air in front of it.
        float peak=1.-smoothstep(${f6(650 * this.big)},${f6(1000 * this.big)},distance(p.xz,vec2(${f6(this.peak.x)},${f6(this.peak.z)}))), scale=mix(1.,${f6(1 / this.big)},peak), tall=p.y*scale;
        vec2 w=p.xz*scale+14.*vec2(noise(p.xz*.03),noise(p.xz*.03+40.));
        float big=noise(w*.008), mid=noise(w*.035), small=noise(w*.13), rag=.55*big+.35*mid+.10*small;
        n=normalize(bed);
        float slope=1.-n.y;
        float rockMask=edge(slope+.14*(rag-.5)+.10*smoothstep(150.,330.,tall),.30,.02);
        vec3 grass=past<.35 ? mix(turf(p.xz,area),vec3(.50,.58,.38),smoothstep(0.,.35,past)) : vec3(.50,.58,.38);
        if(rockMask>.001){
          // Rock in the mountain's own violet grey, in two broad tones.
          float bedding=tall+(.10*p.x-.06*p.z)*scale+70.*(noise(w*.0045)-.5), band=noise(vec2(bedding*.03,2.))*.6+mid*.4;
          vec3 bare=mix(vec3(.52,.46,.60),vec3(.66,.57,.66),edge(band,.50,.035));
          if(past<.6) bare=mix(bare,rock(p,n,warm),1.-smoothstep(.15,.6,past));
          c=mix(grass,bare,rockMask);
        } else c=grass;
        // Forest is one mass with a clean edge. Only its light and shade are drawn.
        float wood=edge(ink.y+.30*(small-.5)+.2*(mid-.5),.45,.04);
        c=mix(c,vec3(.25,.42,.35),wood);
        // Snow lies on what is high and not too steep, and runs down the gullies.
        float snow=tall>220. ? edge(tall+110.*(rag-.5)-190.*slope+40.*(ink.x-.5)*-1.,322.,9.) : 0.;
        c=mix(c,vec3(.97,.95,.95),snow);
        float ndl=dot(n,SUN), litBase=edge(ndl+.06*(small-.5),.20,.07);
        float lit=0., hot=0.;
        if(litBase>.001 && ink.x>.4){
          float beam=ink.x*(past>.35 ? cloudLight(p) : sunlight(p,vec3(0.,2.,0.),2.));
          lit=litBase*edge(beam,.45,.12); hot=edge(ndl,.72,.07)*lit;
        }
        vec3 shade=mix(vec3(.50,.55,.78),vec3(.66,.70,.95),snow);
        c*=mix(shade*(.9+.15*n.y),mix(vec3(.98,.94,.90),vec3(1.10,1.03,.92),hot),lit);
        // The river and the lake hold the light of the sky behind them.
        if(p.x<-178. && p.y<5. && p.z>-420.){
          float wet=9e9, lie=0.; ${RIVER.slice(1).map((b, i) => { const a = RIVER[i]; return `{ vec2 a=vec2(${a[0]}.,${a[1]}.),v=vec2(${b[0] - a[0]}.,${b[1] - a[1]}.); float t=clamp(dot(p.xz-a,v)/dot(v,v),0.,1.); wet=min(wet,length(p.xz-a-v*t)-mix(${(5.5 + i * 1.5).toFixed(1)},${(7 + i * 1.5).toFixed(1)},t)); }`; }).join(' ')}
          wet+=5.*(mid-.5);
          float water=max(1.-edge(wet,0.,.8),1.-edge(p.y,${(LAKE.y + .35).toFixed(2)},.12));
          if(water>.001){
            vec3 v=normalize(p-cameraPosition); float ripple=noise(vec2(dot(p.xz,vec2(.02,.11)),dot(p.xz,vec2(.05,-.02))+time*.05));
            vec3 pool=mix(vec3(.25,.53,.62),horizonInk(v)*vec3(.86,.94,1.),smoothstep(-.35,-.02,v.y));
            pool=mix(pool,vec3(1.,.95,.82),edge(ripple,.84,.04)*.5);
            c=mix(c,pool,water);
          }
        }
      `, { side: THREE.FrontSide, finish: 'vec3 eye=cameraPosition; gl_FragColor=vec4(air(c,eye+(p-eye)*scale),1.);' });
      const SECTORS = 16, rows = [0, 36, R];
      for (let q = 0; q < SECTORS; q++) for (let b = 0; b < 2; b++) {
        const from = (A / SECTORS) * q, to = (A / SECTORS) * (q + 1), r0 = rows[b], r1 = rows[b + 1];
        const index = new Uint32Array((r1 - r0) * (to - from) * 6);
        let o = 0;
        for (let j = r0; j < r1; j++) {
          const row = j * W;
          for (let i = from; i < to; i++) {
            const k = row + i;
            index[o++] = k; index[o++] = k + 1; index[o++] = k + W;
            index[o++] = k + 1; index[o++] = k + W + 1; index[o++] = k + W;
          }
        }
        let minX = 1e9, minY = 1e9, minZ = 1e9, maxX = -1e9, maxY = -1e9, maxZ = -1e9;
        for (let j = r0; j <= r1; j++) {
          const row = j * W;
          for (let i = from; i <= to; i++) {
            const p = (row + i) * 3, x = xyz[p], y = xyz[p + 1], z = xyz[p + 2];
            if (x < minX) minX = x; if (x > maxX) maxX = x;
            if (y < minY) minY = y; if (y > maxY) maxY = y;
            if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('color', ink);
        g.setIndex(new THREE.BufferAttribute(index, 1));
        const cx = (minX + maxX) * .5, cy = (minY + maxY) * .5, cz = (minZ + maxZ) * .5;
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), Math.hypot(maxX - cx, maxY - cy, maxZ - cz));
        const mesh = new THREE.Mesh(g, material);
        mesh.matrixAutoUpdate = false; mesh.userData.noShadow = true; mesh.renderOrder = 3 + b;
        scene.add(mesh);
      }
    }

    // The sky is painted once into a panorama: cumulus banked behind the ranges and
    // long brushed cirrus above, each with a lit side and a shaded one.
    sky(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
      const { paint } = QA, target = new THREE.WebGLRenderTarget(3072, 1024, { depthBuffer: false, minFilter: THREE.LinearFilter, generateMipmaps: false });
      target.texture.wrapS = THREE.RepeatWrapping;
      const P = this.peak, summit = Math.atan2(P.x - 2, -(P.z - 35));
      const artist = new THREE.ShaderMaterial({
        uniforms: paint.uniforms, depthTest: false, depthWrite: false,
        vertexShader: 'varying vec2 at; void main(){ at=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader: `varying vec2 at; ${paint.common}
          float solid(vec3 a){ float i=floor(a.z), k=fract(a.z); k=k*k*(3.-2.*k); return mix(noise(a.xy+i*37.),noise(a.xy+(i+1.)*37.),k); }
          float puffs(vec3 a,int n){ float v=0.,w=.5; for(int o=0;o<n;o++){ v+=w*(1.-abs(2.*solid(a+float(o)*9.)-1.)); a=a*2.07+3.1; w*=.5; } return v; }
          void main(){
            float az=at.x*6.2831853, el=(at.y*1.06-.06)*1.5707963, e=max(el,0.);
            vec3 d=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el));
            float toSun=max(dot(d,SUN),0.);
            vec3 c=mix(horizonInk(d),vec3(.58,.76,.85),smoothstep(.0,.30,e));
            c=mix(c,vec3(.24,.52,.75),smoothstep(.20,.75,e)); c=mix(c,vec3(.14,.39,.66),smoothstep(.65,1.5,e));
            c+=vec3(.30,.20,.06)*pow(toSun,7.)+vec3(.5,.42,.26)*pow(toSun,90.); c=mix(c,vec3(1.,.97,.86),edge(toSun,.9989,.0003));
            // Cirrus drawn out along the wind.
            vec2 q=d.xz/(.16+d.y); q=mat2(.86,.5,-.5,.86)*q;
            float wisp=noise(q*vec2(.8,2.3)+2.6*noise(q*1.3))*.60+noise(q*vec2(2.2,7.)+1.5*noise(q*2.))*.28+noise(q*vec2(5.,17.))*.12;
            c=mix(c,vec3(1.,.95,.88),edge(wisp,.66,.14)*.46*smoothstep(.12,.42,e));
            // Cumulus: three rows, the nearest highest and largest.
            if(el>-.025 && el<.58) for(int row=0;row<3;row++){
              float R=float(row), base=.035+.085*R+.02*sin(az*2.+R*2.), size=mix(3.4,1.25,R/2.);
              float where=noise(vec2(sin(az)*1.7+R*5.+3.,cos(az)*1.7+9.)*1.3), tall=(.05+.20*R*.6)*smoothstep(.36,.75,where);
              // Leave the summit clear.
              float gap=abs(mod(az-(${f6(summit)})+3.14159,6.2831853)-3.14159); tall*=mix(.35,1.,smoothstep(.16,.5,gap));
              if(tall<.004 || el<base-.03 || el>base+tall*1.45) continue;
              vec3 a=vec3(vec2(sin(az),cos(az))*size*2.1,(el-base)*size*3.4+R*11.);
              float foot=base+.010*(puffs(a*.7,3)-.5); float h=(el-foot)/tall, body=puffs(a,6)+.24-.62*max(h,0.)-3.5*max(-h*tall*9.,0.);
              float mask=edge(body,.52,.025)*smoothstep(-.02,.0,el);
              if(mask<.002) continue;
              vec3 toward=vec3(SUN.x*cos(az)+SUN.z*sin(az),.55,0.)*.16;
              float soft=puffs(a*.8,3), thick=puffs((a+vec3(toward.x*cos(az),-toward.x*sin(az),toward.y*1.5))*.8,3);
              float lit=edge(soft-thick+.55*(h-.34)+.10*(body-.6),.02,.07), rim=edge(soft-thick+.5*(h-.55),.14,.05)*lit;
              vec3 tone=mix(mix(vec3(.74,.73,.86),horizonInk(d),.45),vec3(.98,.90,.82),lit); tone=mix(tone,vec3(1.,.98,.93),rim);
              tone=mix(tone,horizonInk(d),.45*(1.-R*.28)*(1.-smoothstep(0.,1.,h)));
              c=mix(c,tone,mask*.94);
            }
            gl_FragColor=vec4(c,1.);
          }`,
      });
      const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
      const quad = new THREE.Mesh(tri, artist); quad.frustumCulled = false;
      const stage = new THREE.Scene(); stage.add(quad);
      renderer.setRenderTarget(target); renderer.render(stage, new THREE.Camera()); renderer.setRenderTarget(null);
      artist.dispose();
      const dome = new THREE.Mesh(new THREE.SphereGeometry(5200, 48, 24), new THREE.ShaderMaterial({
        uniforms: { ...paint.uniforms, panorama: { value: target.texture } }, side: THREE.BackSide, depthWrite: false,
        vertexShader: 'varying vec3 p; void main(){ p=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
        fragmentShader: `varying vec3 p; uniform sampler2D panorama; ${paint.common} void main(){
          vec3 d=normalize(p-cameraPosition); float el=asin(clamp(d.y,-1.,1.))/1.5707963;
          vec3 c=textureLod(panorama,vec2(atan(d.x,-d.z)/6.2831853,clamp((el+.06)/1.06,.002,.998)),0.).rgb;
          gl_FragColor=vec4(c+(hash(gl_FragCoord.xy)-.5)/255.,1.); }`,
      }));
      dome.renderOrder = 9; dome.userData.noShadow = true; dome.frustumCulled = false;
      scene.add(dome);
      return dome;
    }
  }
  const f6 = (v: number) => v.toFixed(5);
  return Horizon;
}
window.QuietAscent.Horizon = createHorizonModule(window.QuietAscent);

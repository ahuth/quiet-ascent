// Compile landscape descriptions in dependency order. Authors supply data only.
// Terrain and water precede clearances, then solids, then vegetation.
function createLandformsModule(QA: Window['QuietAscent']) {
  const V = THREE.Vector3, MU = THREE.MathUtils;

  // Convex volumes represented by inward-facing supporting planes. An entire
  // solid must stay outside at least one plane of each volume. The same
  // constraint then holds for every point inside every triangle.
  interface ClearancePlane { normal: THREE.Vector3; limit: number }
  interface ClearanceVolume { kind: string; planes: ClearancePlane[] }

  class ClearanceField {
    volumes: ClearanceVolume[];
    constructor() { this.volumes = []; }

    reserve(points: THREE.Vector3[], directions: THREE.Vector3[] = [], kind = 'passage') {
      const axes = [new V(1, 0, 0), new V(0, 1, 0), new V(0, 0, 1)];
      const normals = [...directions, ...axes, ...axes.map(n => n.clone().multiplyScalar(-1))];
      const planes: ClearancePlane[] = normals.map(normal => {
        normal.normalize();
        let limit = Infinity;
        for (const point of points) limit = Math.min(limit, normal.dot(point));
        return { normal, limit: limit - .06 };
      });
      this.volumes.push({ kind, planes });
    }

    // Remove the vertical component when reserving the full column for foliage.
    blocksPlant(x: number, z: number, radius: number) {
      return this.volumes.some(({ planes }) => planes.every(({ normal: n, limit }) =>
        n.y !== 0 || x * n.x + z * n.z + radius >= limit));
    }

    // A bounding box projects onto a normal by the sum of its axis extents.
    overlapsFlow(x: number, y: number, z: number, rx: number, ry: number, rz: number) {
      return this.volumes.some(({ kind, planes }) => kind === 'flow' && planes.every(({ normal: n, limit }) =>
        x * n.x + y * n.y + z * n.z + Math.abs(n.x) * rx + Math.abs(n.y) * ry + Math.abs(n.z) * rz >= limit));
    }

    fitRock(rock: THREE.Mesh) {
      const center = rock.position;
      const gap = (plane: ClearancePlane) => plane.limit - plane.normal.dot(center);
      const nearest = (planes: ClearancePlane[]) => planes.reduce((a, b) => gap(a) > gap(b) ? a : b);
      const margin = .15;
      const inside = this.volumes.find(({ planes }) => gap(nearest(planes)) < margin);
      if (inside) {
        let best = Infinity;
        let direction: THREE.Vector3 | undefined;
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
        if (direction) center.addScaledVector(direction, -best);
      }
      rock.updateMatrixWorld(true);
      const cuts: { axis: THREE.Vector3; distance: number }[] = [];
      for (const { planes } of this.volumes) {
        const plane = nearest(planes);
        const distance = gap(plane);
        if (distance <= 0) return false;
        const local = (x: number, y: number, z: number) => plane.normal.dot(rock.localToWorld(new V(x, y, z)).sub(center));
        cuts.push({ axis: new V(local(1, 0, 0), local(0, 1, 0), local(0, 0, 1)), distance });
      }
      const p = rock.geometry.attributes.position as THREE.BufferAttribute;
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

  const JOIN = 40; // How far either side of a join the ground can feel it, in metres.

  // One height field for rendering, ground contact, slopes and planting.
  // `sculpt` composes the plan. `bake` samples it once at the mesh vertices, and
  // every later query reads those same triangles, so nothing can float or sink.
  const GIVE = 2.4; // Where the banks and the crag begin to climb

  interface TerrainLine {
    points: number[][];
    arc: number[];
    length: number;
    minX: number; maxX: number; minZ: number; maxZ: number;
    ax: Float64Array; az: Float64Array; vx: Float64Array; vz: Float64Array; invLen2: Float64Array;
    cells: Map<number, number[]>;
    faint?: boolean;
    at(s: number): { x: number; y: number; z: number; tx: number; tz: number; w: number };
    nearest(x: number, z: number, out?: TerrainLineHit): TerrainLineHit | null;
    sideOf(pt: [number, number]): number;
  }
  interface TerrainLineHit {
    d: number;
    s: number;
    side: number;
    _at: number;
    v(i: number): number;
  }
  interface TerrainOutline {
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number; cell: number };
    rects: { minX: number; maxX: number; minZ: number; maxZ: number }[];
    own: { minZ: number }[][];
    centre: [number, number];
    sides: { ax: number; az: number; bx: number; bz: number; nx: number; nz: number }[];
    inside(x: number, z: number): boolean;
    depth(x: number, z: number): number;
    within(x: number, z: number, margin?: number): [number, number];
    share(r: number, x: number, z: number): number;
    nearest(x: number, z: number, out?: { x: number; z: number; d: number }): { x: number; z: number; d: number };
    reach(dx: number, dz: number): number;
  }
  interface TerrainLake {
    level: number;
    depth: number;
    minX: number; maxX: number; minZ: number; maxZ: number;
    island?: { x: number; z: number; r: number; y: number; shelf?: { x: number; z: number; y: number } };
    shore(x: number, z: number): number;
  }
  interface BasinPlan {
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number; cell: number };
    spots: [number, number, number][];
    biomes: Record<string, [number, number, number][]>;
    trails: Record<string, number[][]>;
    faint?: string[];
    regions?: BasinPlan[];
    hollow: { trail: string; end: number; half: [number, number][] };
    windfalls: { on?: [string, number]; turn: number; span: [number, number]; root?: [number, number]; tip?: [number, number] }[];
    views: Record<string, { from: [number, number, number]; to: [number, number, number]; near: number; far: number }>;
    gorges: Record<string, number[][]>;
    bridge: { from: [number, number]; to: [number, number]; y: number; width: number; sag: number };
    falling?: string[];
    sheer?: string[];
    ramparts?: { line: number[][]; up: [number, number]; gaps?: [number, number, number][] }[];
    scarps: { line: number[][]; up: [number, number]; drop: number; reach: number }[];
    water: Record<string, { points: number[][]; marsh?: boolean }>;
    leaps: { water: string; at: [number, number] }[];
    creekStart: [number, number];
    bars: [number, number, number, number][];
    creekRoute: [number, number, number, number][];
    bluffs: { water: string; from: [number, number]; to: [number, number]; up: [number, number] }[];
    falls: { x: number; z: number; pool: number; radius: number; lip: number; out: [number, number] };
    tarn: { x: number; z: number; level: number; rx: number; rz: number; yaw: number; depth: number };
    lakes?: { level: number; pts: number[][]; depth: number; island: { x: number; z: number; r: number; y: number; shelf?: { x: number; z: number; y: number } } }[];
    keepsake?: { at: [number, number] };
    rills: [number, number, number, number, number, number][];
    jumpHint: { x: number; z: number; r: number };
    mountain: { x: number; z: number };
    start: XZ;
    camps: { at: [number, number]; name?: string }[];
    places?: Record<string, [number, number]>;
    pier?: { start: [number, number] };
    splitRock?: { at: [number, number] };
    spanner?: { at: [number, number] };
    homes?: Record<string, unknown>;
    hollowEnd?: XZ;
    fork: { x: number; z: number; y: number; r: number };
    overlook: { x: number; z: number; y: number; r: number };
    tower: { x: number; z: number; y: number; r: number };
    camp: { x: number; z: number; y: number; r: number; seat: [number, number] };
    pads?: [number, number, number, number][];
    washouts: [number, number, number][];
    vistas: { from: [number, number, number]; to: [number, number, number]; near: number; far: number }[];
    [key: string]: unknown;
  }
  interface BasinSpan {
    trail?: string;
    a: { x: number; z: number; y: number };
    b: { x: number; z: number; y: number };
    length: number;
    tx: number;
    tz: number;
    y: number;
    sag: number;
    half: number;
    bearing: number;
    board?: number;
  }
  interface BasinGrid {
    cols: number;
    rows: number;
    h: Float32Array;
    trailDist: Float32Array;
    trailWidth: Float32Array;
    canyon: Float32Array;
    faint: Uint8Array;
    live: Uint8Array;
  }
  type WaterSurfaceGeo = THREE.BufferGeometry & { inlet?: boolean; lake?: TerrainLake };

  class Basin extends QA.LevelGraph {
    plan: BasinPlan;
    regions: BasinPlan[];
    outline: TerrainOutline;
    trails: Record<string, TerrainLine>;
    _trailsList: TerrainLine[];
    _tMinCX: number; _tMinCZ: number; _tGridW: number; _tGridH: number;
    _trailGrid: ({ line: TerrainLine; list: number[] }[] | undefined)[];
    _hollowLine: TerrainLine;
    _viewsList: { ax: number; az: number; ay: number; bx: number; bz: number; by: number; dx: number; dz: number; invLen2: number; invLen: number; near: number; far: number }[];
    _minViewY: number;
    gorges: TerrainLine[];
    chasm: TerrainLine;
    falls: { line: TerrainLine; out: number }[];
    sheer: TerrainLine[];
    gorge: Record<string, TerrainLine>;
    ramparts: { line: TerrainLine; gaps: [number, number, number][]; up: number }[];
    scarps: { line: TerrainLine; up: number; drop: number; reach: number }[];
    courses: { id: string; wade: boolean; line: TerrainLine; depth: number }[];
    creek: TerrainLine;
    leaps: { line: TerrainLine; s: number; side: number; half: number }[];
    bars: { x: number; z: number; y: number; tx: number; tz: number; long: number; half: number }[];
    bluffs: { line: TerrainLine; from: number; to: number; side: number; height: number }[];
    _bluffMinX: number; _bluffMaxX: number; _bluffMinZ: number; _bluffMaxZ: number;
    pools: { x: number; z: number; level: number; rx: number; rz: number; yaw: number; depth: number; wade: boolean }[];
    lakes: TerrainLake[];
    footbridges: BasinSpan[];
    ropeBridge: BasinSpan;
    spans: BasinSpan[];
    _rills: { ax: number; az: number; dx: number; dz: number; invLen2: number; half: number; deep: number; minX: number; maxX: number; minZ: number; maxZ: number }[];
    _pads: { x: number; z: number; r: number; y: number; maxR2: number }[];
    _spanBounds: { minX: number; maxX: number; minZ: number; maxZ: number }[];
    _poolsCos: number[]; _poolsSin: number[]; _poolsInvRx: number[]; _poolsInvRz: number[];
    _tarnMaxR2: number;
    _hit: TerrainLineHit;
    _spineHit: { dist: number; y: number; width: number; faint?: boolean; kind: string };
    _hollowHit: { face: number; tread: number; depth: number; held: number };
    _bedH: Float64Array;
    _bedT: Float64Array;
    grid!: BasinGrid;
    _bMinX = 0; _bMinZ = 0; _bW = 0; _bH = 0; _bStep = 4;
    _canyonGrid!: Float32Array;
    _woodsGrid!: Float32Array;
    _meadowGrid!: Float32Array;
    _biomeGrid = false;
    surveys?: { grid: Float32Array; across: number; down: number; minX: number; minZ: number }[];

    // `near`, if given, is a finished Basin to copy, and the height at which to stop copying
    // and work things out afresh. See `alone`.
    constructor(plan: BasinPlan, near: Basin | null = null) {
      super();
      this.plan = plan;
      const T = QA.Terrain;
      this.regions = plan.regions || [plan];
      this.outline = new T.Outline(this.regions.map(region => region.bounds)) as unknown as TerrainOutline;
      this.trails = {};
      for (const [id, points] of Object.entries(plan.trails)) {
        this.trails[id] = new T.Line(points, 30) as unknown as TerrainLine;
        this.addEdge({ id, waypoints: this.trails[id].points as unknown as [number, number, number][] });
      }
      this._trailsList = Object.values(this.trails);
      // Unified flat spatial grid across all trails so sampleSpine() does 1 array lookup instead of ~20 Map lookups.
      const ob = this.outline.bounds;
      this._tMinCX = Math.floor((ob.minX - 40) * 0.0625);
      this._tMinCZ = Math.floor((ob.minZ - 40) * 0.0625);
      this._tGridW = Math.floor((ob.maxX + 40) * 0.0625) - this._tMinCX + 1;
      this._tGridH = Math.floor((ob.maxZ + 40) * 0.0625) - this._tMinCZ + 1;
      this._trailGrid = new Array(this._tGridW * this._tGridH);
      for (let ti = 0; ti < this._trailsList.length; ti++) {
        const line = this._trailsList[ti];
        for (const [key, list] of line.cells) {
          const cz = ((key % 4096) + 6144) % 4096 - 2048;
          const cx = (key - cz) / 4096;
          const gx = cx - this._tMinCX, gz = cz - this._tMinCZ;
          if (gx < 0 || gx >= this._tGridW || gz < 0 || gz >= this._tGridH) continue;
          const idx = gz * this._tGridW + gx;
          let bucket = this._trailGrid[idx];
          if (!bucket) this._trailGrid[idx] = bucket = [];
          bucket.push({ line, list });
        }
      }
      this._hollowLine = this.trails[plan.hollow.trail];
      // A trail nobody keeps has nothing to show for itself.
      for (const id of plan.faint || []) this.trails[id].faint = true;
      this._fellAcross(plan.windfalls);
      this._viewsList = Object.values(plan.views).map(v => {
        const [ax, az, ay] = v.from, [bx, bz, by] = v.to;
        const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
        return { ax, az, ay, bx, bz, by, dx, dz, invLen2: 1 / len2, invLen: 1 / Math.sqrt(len2), near: v.near, far: v.far };
      });
      this._minViewY = this._viewsList.reduce((m: number, v) => Math.min(m, v.ay, v.by), Infinity);
      const cut: Record<string, TerrainLine> = {};
      this.gorges = Object.entries(plan.gorges).map(([id, points]) => cut[id] = new T.Line(points, Math.max(60, 46 + Math.max(...points.map(p => p[3])))) as unknown as TerrainLine);
      // The gorge the rope bridge crosses is a fall, along its whole length.
      const { from, to } = plan.bridge, mid: [number, number] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
      const reach = (line: TerrainLine) => line.nearest(mid[0], mid[1])?.d ?? Infinity;
      this.chasm = this.gorges.reduce((a, b) => reach(b) < reach(a) ? b : a);
      // `out` is how far past the floor the drop begins.
      this.falls = [{ line: this.chasm, out: 10 }, ...(plan.falling || []).map(id => ({ line: cut[id], out: 26 }))];
      this.sheer = (plan.sheer || []).map(id => cut[id]);
      this.gorge = cut;
      this.ramparts = (plan.ramparts || []).map(({ line: points, up, gaps = [] }) => {
        const line = new T.Line(points.map(p => [...p, -99]), 40) as unknown as TerrainLine;
        return { line, gaps, up: line.nearest(up[0], up[1])!.side };
      });
      this.scarps = plan.scarps.map(s => {
        const line = new T.Line(s.line, 40) as unknown as TerrainLine;
        return { ...s, line, up: line.sideOf(s.up) };
      });
      this.courses = Object.entries(plan.water).map(([id, c]) => {
        const points: { steps: number }[] = [];
        // Steep reaches break into pools and falls instead of a tilted sheet.
        c.points.slice(0, -1).forEach((a, i) => {
          const b = c.points[i + 1], drop = a[2] - b[2];
          const run = Math.hypot(b[0] - a[0], b[1] - a[1]);
          points.push({ steps: drop / run > .13 ? Math.max(1, Math.round(drop / 1.15)) : 0 });
        });
        const line = new T.Line(c.points, 26, 1.4) as unknown as TerrainLine;
        this._stepLevels(line.points, c.points, points);
        return { id, wade: !!c.marsh, line, depth: c.marsh ? .42 : 1.35 };
      });
      this.creek = this.courses.find(c => c.id === 'creek')!.line;
      this.leaps = plan.leaps.map(leap => this._sizeLeap(leap));
      // Gravel bars, placed like the boulders by distance up the creek.
      const foot = this.creek.nearest(plan.creekStart[0], plan.creekStart[1])!.s;
      this.bars = plan.bars.map(([up, off, long, half]) => {
        const p = this.creek.at(foot - up);
        return { x: p.x - p.tz * off, z: p.z + p.tx * off, y: p.y, tx: p.tx, tz: p.tz, long, half };
      });
      // A bluff stands higher than a jump from the tallest thing in the creek can carry Ada.
      const perch = Math.max(...plan.creekRoute.map(([, , , lift]) => lift));
      this.bluffs = plan.bluffs.map(({ water, from, to, up }) => {
        const { line } = this.courses.find(c => c.id === water)!, ends = [from, to].map(p => line.nearest(p[0], p[1])!.s);
        return { line, from: Math.min(...ends), to: Math.max(...ends), side: line.nearest(up[0], up[1])!.side, height: perch + QA.Moves.jumpHeight + 1 };
      });
      this._bluffMinX = Infinity; this._bluffMaxX = -Infinity; this._bluffMinZ = Infinity; this._bluffMaxZ = -Infinity;
      for (const b of this.bluffs) {
        if (b.line.minX < this._bluffMinX) this._bluffMinX = b.line.minX;
        if (b.line.maxX > this._bluffMaxX) this._bluffMaxX = b.line.maxX;
        if (b.line.minZ < this._bluffMinZ) this._bluffMinZ = b.line.minZ;
        if (b.line.maxZ > this._bluffMaxZ) this._bluffMaxZ = b.line.maxZ;
      }
      const f = plan.falls;
      this.pools = [
        { ...plan.tarn, wade: false },
        { x: f.x, z: f.z, level: f.pool, rx: f.radius, rz: f.radius * .86, yaw: 0, depth: .5, wade: true },
      ];
      this.lakes = (plan.lakes || []).map(lake => new T.Lake(lake) as TerrainLake);
      // Whatever is left on an island has a small level place to itself, a step above the water.
      const keep = plan.keepsake?.at, host = keep && this.lakes.find(l => l.island && Math.hypot(l.island.x - keep[0], l.island.z - keep[1]) < l.island.r + 12);
      if (host && host.island && keep) host.island = { ...host.island, shelf: { x: keep[0], z: keep[1], y: host.level + .9 } };
      this.shorelines = [];
      this._gradeFords();
      this.footbridges = this._findFootbridges();
      this.ropeBridge = this._ropeBridge();
      this.spans = [...this.footbridges, this.ropeBridge];
      // Precompute fast bounds & constants for hot sculpt() queries.
      this._rills = plan.rills.map(([ax, az, bx, bz, half, deep]) => {
        const dx = bx - ax, dz = bz - az, pad = half + 1.6;
        return { ax, az, dx, dz, invLen2: 1 / (dx * dx + dz * dz), half, deep,
          minX: Math.min(ax, bx) - pad, maxX: Math.max(ax, bx) + pad,
          minZ: Math.min(az, bz) - pad, maxZ: Math.max(az, bz) + pad };
      });
      this._pads = [plan.fork, plan.overlook, plan.tower, plan.camp, ...(plan.pads || []).map(([x, z, y, r]) => ({ x, z, y, r }))].map(p => ({
        x: p.x, z: p.z, r: p.r, y: p.y, maxR2: (p.r + 7.5) ** 2,
      }));
      this._spanBounds = this.spans.map(sp => {
        const pad = Math.max(sp.half + 5, 16);
        return {
          minX: Math.min(sp.a.x, sp.b.x) - pad, maxX: Math.max(sp.a.x, sp.b.x) + pad,
          minZ: Math.min(sp.a.z, sp.b.z) - pad, maxZ: Math.max(sp.a.z, sp.b.z) + pad,
        };
      });
      this._poolsCos = this.pools.map(p => Math.cos(p.yaw));
      this._poolsSin = this.pools.map(p => Math.sin(p.yaw));
      this._poolsInvRx = this.pools.map(p => 1 / p.rx);
      this._poolsInvRz = this.pools.map(p => 1 / p.rz);
      this._tarnMaxR2 = (Math.max(this.pools[0].rx, this.pools[0].rz) * 1.85) ** 2;
      this._hit = new T.LineHit(null, 0, 0, 0, 1, 0) as TerrainLineHit;
      this._spineHit = { dist: 99, y: 0, width: 1.6, kind: 'dirt' };
      this._hollowHit = { face: 0, tread: 0, depth: -20, held: -20 };
      this._bedH = new Float64Array(16);
      this._bedT = new Float64Array(16);
      this.bake(near);
    }

    // The first region as it would stand with nothing joined to it. Its forest is chosen on
    // this ground, so adding country beyond never moves a tree that was already there. Away
    // from the join the two are the same, so only the ground near it is worked out again.
    alone() { return new Basin(this.regions[0], this); }

    // Water that only a long jump clears. Its width falls between the two jumps, and
    // the far side is a beach. `at` is any point on that beach.
    _sizeLeap({ water, at }: { water: string; at: [number, number] }) {
      const { line } = this.courses.find(c => c.id === water)!, n = line.nearest(at[0], at[1])!;
      const leap = { line, s: n.s, side: n.side, half: (QA.Moves.jumpReach + QA.Moves.longReach) / 4 };
      line.points.forEach((p, i) => { p[3] = MU.lerp(p[3], leap.half, this._leapReach(leap, line.arc[i])); });
      return leap;
    }
    _leapReach(leap: { s: number }, s: number) { return 1 - MU.smoothstep(Math.abs(s - leap.s), 13, 19); }

    // A windfall given by the trail it lies over is put there, root and tip.
    _fellAcross(windfalls: BasinPlan['windfalls']) {
      for (const w of windfalls) {
        if (!w.on) continue;
        const p = this.trails[w.on[0]].at(w.on[1]), c = Math.cos(w.turn), s = Math.sin(w.turn), dx = -p.tz * c + p.tx * s, dz = p.tx * c + p.tz * s;
        w.root = [p.x - dx * w.span[0], p.z - dz * w.span[0]];
        w.tip = [p.x + dx * w.span[1], p.z + dz * w.span[1]];
      }
    }

    // Metres on to the high side of the nearest stretch of a rampart, and how high it stands there.
    _rampart(x: number, z: number) {
      let best: { d: number; q: number; high: number; near: number; foot: number } | null = null;
      for (const { line, gaps, up } of this.ramparts) {
        const n = line.nearest(x, z, this._hit);
        if (!n || best && n.d > best.d) continue;
        let high = n.v(2), near = Infinity;
        for (const [gx, gz, r] of gaps) { const d = Math.hypot(x - gx, z - gz); high *= MU.smoothstep(d, r - 1.4, r); near = Math.min(near, d); }
        best = { d: n.d, q: n.d * n.side * up, high, near, foot: n.v(3) };
      }
      return best;
    }

    // Ground too sheer for a foothold, so nobody gets up it in hops.
    slippery(x: number, z: number) {
      if (this.bluffWeight(x, z) > .1) return true;
      const r = this.ramparts.length ? this._rampart(x, z) : null;
      if (r && r.high > 1 && Math.abs(r.q) < 4) return true;
      return this.sheer.some(line => { const n = line.nearest(x, z, this._hit); if (!n || n.d > n.v(3) + 20) return false; const p = line.points; return n.d > n.v(3) - 1.5 || Math.abs(p[n._at + 1][2] - p[n._at][2]) > 1.5; });
    }

    // On the near side of a leap. A bluff belongs to the far side and stops at the water.
    _beforeLeap(x: number, z: number) {
      const leaps = this.leaps, hit = this._hit;
      for (let i = 0; i < leaps.length; i++) {
        const n = leaps[i].line.nearest(x, z, hit);
        if (n && n.side !== leaps[i].side) return true;
      }
      return false;
    }

    // How far a point belongs to a bluff, from 0 to 1. Its steep face gives no footing.
    bluffWeight(x: number, z: number) {
      if (x < this._bluffMinX || x > this._bluffMaxX || z < this._bluffMinZ || z > this._bluffMaxZ) return 0;
      const { smoothstep: s } = MU, bluffs = this.bluffs, hit = this._hit;
      let k = 0;
      for (let i = 0; i < bluffs.length; i++) {
        const b = bluffs[i], n = b.line.nearest(x, z, hit);
        if (n && n.side === b.side) {
          const w = n.v(3);
          const v = s(n.s, b.from - 4, b.from) * (1 - s(n.s, b.to, b.to + 4)) * (1 - s(n.d, w + 8, w + 14));
          if (v > k) k = v;
        }
      }
      if (!k || this._beforeLeap(x, z)) return 0;
      const leaps = this.leaps;
      for (let i = 0; i < leaps.length; i++) {
        const { line, s: at } = leaps[i], n = line.nearest(x, z, hit);
        if (n) k *= s(Math.abs(n.s - at), 3, 6.5);
      }
      return k;
    }

    _stepLevels(points: number[][], authored: number[][], reaches: { steps: number }[]) {
      const { smoothstep: s } = MU;
      let at = 0;
      reaches.forEach(({ steps }, i) => {
        const a = authored[i], b = authored[i + 1];
        let end = at;
        while (end < points.length - 1 && Math.hypot(points[end][0] - b[0], points[end][1] - b[1]) > 1e-6) end++;
        for (let j = at; steps && j < end; j++) {
          const t = (j - at) / (end - at) * steps, k = Math.floor(t);
          points[j][2] = a[2] + (b[2] - a[2]) * (k + s(t - k, .62, 1)) / steps;
        }
        at = end;
      });
    }

    // Where a trail meets water shallow enough to wade, it comes down to the stream
    // at a walkable grade, whatever heights the plan gave it nearby.
    _gradeFords() {
      const { clamp } = MU, grade = .3;
      for (const trail of Object.values(this.trails)) for (const { line, wade } of this.courses) {
        if (!wade) continue;
        const fords: { s: number; y: number }[] = [];
        let before: TerrainLineHit | null = null;
        for (let s = 0; s <= trail.length; s += .5) {
          const p = trail.at(s), n = line.nearest(p.x, p.z);
          if (n && before && before.side !== n.side && n.d < 1.5) fords.push({ s, y: n.v(2) + .1 });
          before = n;
        }
        trail.points.forEach((p, i) => {
          for (const f of fords) {
            const slack = grade * Math.max(0, Math.abs(trail.arc[i] - f.s) - 3);
            p[2] = clamp(p[2], f.y - slack, f.y + slack);
          }
        });
      }
    }

    // Wherever a trail meets water too deep to wade there is a footbridge. Its ends
    // lie past the banks, and `_seatSpan` shapes the ground to carry them, so
    // the plan never states a bridge and none can hang in the air or leave a step.
    _findFootbridges(): BasinSpan[] {
      const found: BasinSpan[] = [], bank = 3.1;
      for (const [id, trail] of Object.entries(this.trails)) for (const { line, wade } of this.courses) {
        if (wade) continue;
        let from: number | null = null, level = -Infinity;
        for (let s = 0; s <= trail.length; s += .25) {
          const p = trail.at(s), n = line.nearest(p.x, p.z), wet = n && n.d < n.v(3) + bank;
          if (wet) {
            if (from === null) { from = s; level = -Infinity; }
            level = Math.max(level, n.v(2));
          } else if (from !== null) {
            const a = trail.at(from), b = trail.at(s), length = Math.hypot(b.x - a.x, b.z - a.z);
            // A trail may brush a bank without crossing.
            const side = (q: XZ) => line.nearest(q.x, q.z)?.side;
            if (side(a) !== side(b)) found.push({ trail: id, a, b, length, tx: (b.x - a.x) / length, tz: (b.z - a.z) / length,
              y: Math.max(level + 1.15, (a.y + b.y) / 2), sag: 0, half: 1.15, bearing: 1.5 });
            from = null;
          }
        }
        if (from !== null) throw new Error(`Trail ${id} ends in deep water`);
      }
      return found;
    }

    _ropeBridge(): BasinSpan {
      const { from, to, y, width, sag } = this.plan.bridge, length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const end = ([x, z]: [number, number]) => ({ x, z, y: this.sampleSpine(x, z).y });
      return { a: end(from), b: end(to), length, tx: (to[0] - from[0]) / length, tz: (to[1] - from[1]) / length,
        y, sag, half: width / 2, bearing: 1.5, board: .5 };
    }

    // Height of a bridge's deck, `along` metres from its first end. The ground, the
    // boards and the ropes all read this, so no bridge can sink into its own bank.
    deckAt({ y, sag, length }: { y: number; sag: number; length: number }, along: number) {
      const t = MU.clamp(along / length, 0, 1);
      return y - sag * (1 - (2 * t - 1) ** 2);
    }

    // Ground is flush with the deck where the deck rests on it, clear beneath the
    // span, and ramps gently back to the trail beyond.
    _seatSpan(span: BasinSpan, x: number, z: number, h: number) {
      const { a, b, tx, tz, y, sag, half, length, bearing, board = 0 } = span;
      const { smoothstep: s, lerp, clamp } = MU;
      const along = (x - a.x) * tx + (z - a.z) * tz, across = Math.abs((z - a.z) * tx - (x - a.x) * tz);
      const end = along < length / 2 ? a : b, out = end === a ? -along : along - length;
      const ramp = clamp(Math.abs(end.y - y) * 3, 4, 14);
      if (out > ramp + 1 || across > half + 5) return h;
      const deck = this.deckAt(span, along);
      // The terrain is a 1 m grid, so the cut runs more than a cell's diagonal past the boards.
      if (out < -bearing) h = Math.min(h, lerp(deck - .75, h, s(across, half + 1.5, half + 4.5)));
      if (out < -bearing - 1) return h;
      // Boards are level, so on a sloping deck the uphill half of each one sits lower than the line.
      const rest = deck - .03 - 2 * sag * board / length;
      const level = lerp(rest, h, s(out, 1.5, 1.5 + ramp));
      return lerp(level, h, Math.max(s(across, half + 1, half + 4.5), s(-out, bearing, bearing + 1)));
    }

    computeTerrainBounds() { return this.outline.bounds; }

    // Falls frame: u runs back into the cliff, v across it.
    fallsFrame(x: number, z: number) {
      const { x: fx, z: fz, out } = this.plan.falls;
      const dx = x - fx, dz = z - fz;
      return { u: -(dx * out[0] + dz * out[1]), v: dx * -out[1] + dz * out[0] };
    }
    fallsPoint(u: number, v: number, y: number) {
      const { x, z, out } = this.plan.falls;
      return new V(x - u * out[0] - v * out[1], y, z - u * out[1] + v * out[0]);
    }
    insideCave({ x, y, z }: { x: number; y: number; z: number }) {
      const { u, v } = this.fallsFrame(x, z);
      return u > 6.5 && u < 22 && Math.abs(v) < 4.5 && y < 28;
    }

    biome(name: string, x: number, z: number) {
      const k = QA.Terrain.regionWeight(this.plan.biomes[name], x, z);
      return name === 'canyon' ? Math.max(k, this.redrock(x, z)) : k;
    }
    // A great gorge is red rock from its floor to a little way back from its rim.
    redrock(x: number, z: number) {
      let k = 0;
      for (let i = 1; i < this.falls.length; i++) {
        const { line, out } = this.falls[i], n = line.nearest(x, z, this._hit);
        if (n) k = Math.max(k, 1 - MU.smoothstep(n.d + 9 * QA.Terrain.noise(x * .05, z * .05), n.v(3) + out - 4, n.v(3) + out + 22));
      }
      return k;
    }

    // Height of the nearest running water, for wetting rocks at the waterline.
    stage(x: number, z: number) {
      let best = Infinity, y = -Infinity;
      for (const c of this.courses) {
        const n = c.line.nearest(x, z);
        if (n && n.d < best) { best = n.d; y = n.v(2); }
      }
      return y;
    }

    // Distance outside the nearest standing or running water (negative within).
    shore(x: number, z: number) {
      let d = 30;
      const hit = this._hit;
      for (let i = 0; i < this.courses.length; i++) {
        const n = this.courses[i].line.nearest(x, z, hit);
        if (n) { const nd = n.d - n.v(3); if (nd < d) d = nd; }
      }
      for (let i = 0; i < this.pools.length; i++) {
        const p = this.pools[i];
        const minR = p.rx < p.rz ? p.rx : p.rz;
        const maxR = p.rx > p.rz ? p.rx : p.rz;
        const dx = x - p.x, dz = z - p.z;
        if (dx * dx + dz * dz > (maxR + d + 4) * (maxR + d + 4)) continue;
        const nd = (this._poolRadius(p, x, z, i) - 1) * minR;
        if (nd < d) d = nd;
      }
      for (let i = 0; i < this.lakes.length; i++) {
        const lake = this.lakes[i];
        let nd = lake.shore(x, z);
        if (nd < 0 && lake.island) nd = Math.max(nd, lake.island.r - this._offIsland(lake.island, x, z));
        if (nd < d) d = nd;
      }
      return d;
    }
    _offIsland(island: { x: number; z: number }, x: number, z: number) { return Math.hypot(x - island.x, (z - island.z) * 1.25) + 2 * QA.Terrain.noise(x * .15, z * .15); }
    _poolRadius(p: Basin['pools'][number], x: number, z: number, idx = -1) {
      const c = idx >= 0 ? this._poolsCos[idx] : Math.cos(p.yaw);
      const s = idx >= 0 ? this._poolsSin[idx] : Math.sin(p.yaw);
      const irx = idx >= 0 ? this._poolsInvRx[idx] : 1 / p.rx;
      const irz = idx >= 0 ? this._poolsInvRz[idx] : 1 / p.rz;
      const dx = x - p.x, dz = z - p.z;
      const u = (dx * c - dz * s) * irx, v = (dx * s + dz * c) * irz;
      return Math.sqrt(u * u + v * v) + .07 * QA.Terrain.noise(x * .16, z * .16);
    }

    // Trees and shoulders must stay under this height.
    sightCeiling(x: number, z: number) {
      let y = Infinity;
      const views = this._viewsList;
      for (let i = 0; i < views.length; i++) {
        const v = views[i];
        const rx = x - v.ax, rz = z - v.az;
        const t = (rx * v.dx + rz * v.dz) * v.invLen2;
        if (t < -.01 || t > .95) continue;
        const off = Math.abs(rx * v.dz - rz * v.dx) * v.invLen;
        const span = v.near + (v.far - v.near) * t;
        const cy = v.ay + (v.by - v.ay) * t + (off > span ? 1.15 * (off - span) : 0);
        if (cy < y) y = cy;
      }
      return y;
    }

    sampleSpine(x: number, z: number, out: { dist: number; y: number; width: number; faint?: boolean; kind: string } | null = null) {
      let best = Infinity, faint = false, y = 0, width = 1.6, wSum = 0, ySum = 0, sSum = 0;
      const gx = Math.floor(x * 0.0625) - this._tMinCX, gz = Math.floor(z * 0.0625) - this._tMinCZ;
      const entries = gx >= 0 && gx < this._tGridW && gz >= 0 && gz < this._tGridH ? this._trailGrid[gz * this._tGridW + gx] : null;
      if (entries) {
        for (let ei = 0; ei < entries.length; ei++) {
          const { line, list } = entries[ei];
          const pts = line.points, axA = line.ax, azA = line.az, vxA = line.vx, vzA = line.vz, invA = line.invLen2;
          for (let idx = 0; idx < list.length; idx++) {
            const i = list[idx];
            const rx = x - axA[i], rz = z - azA[i];
            const vx = vxA[i], vz = vzA[i];
            let t = (rx * vx + rz * vz) * invA[i];
            if (t < 0) t = 0; else if (t > 1) t = 1;
            const dx = rx - vx * t, dz = rz - vz * t;
            const d = Math.sqrt(dx * dx + dz * dz);
            const dp1 = d + 1, dp2 = dp1 * dp1, w = 1 / (dp2 * dp2 * dp2);
            const a = pts[i], b = pts[i + 1];
            wSum += w; ySum += w * (a[2] + (b[2] - a[2]) * t); sSum += w * (a[3] + (b[3] - a[3]) * t);
            if (d < best) { best = d; faint = !!line.faint; }
          }
        }
      }
      if (wSum) { y = ySum / wSum; width = sSum / wSum; }
      const dist = best < 99 ? best : 99;
      if (out) { out.dist = dist; out.y = y; out.width = width; out.faint = faint; return out; }
      return { dist, y, width, faint, kind: 'dirt' };
    }

    sculpt(x: number, z: number, surveyH: number, cacheOut: { trailDist: Float32Array; trailWidth: Float32Array; canyon: Float32Array; faint: Uint8Array } | null = null, cacheIdx = 0) {
      const { smoothstep: s, lerp, clamp } = MU, { noise } = QA.Terrain, plan = this.plan, hit = this._hit;
      const canyon = this._biomeGrid ? this._sampleBiome(this._canyonGrid, x, z) : this.biome('canyon', x, z);
      const woods = this._biomeGrid ? this._sampleBiome(this._woodsGrid, x, z) : this.biome('woods', x, z);
      const relief = (1.7 * noise(x * .036, z * .036) + .9 * noise(x * .085 + 9, z * .085)) * (1 + .55 * woods)
        + .28 * noise(x * .24, z * .24 + 5);
      let h = surveyH + relief;

      let rock = canyon;
      for (let i = 0; i < this.scarps.length; i++) {
        const g = this.scarps[i];
        const n = g.line.nearest(x, z, hit);
        if (!n) continue;
        const q = n.d * n.side * g.up + 1.6 * noise(x * .13, z * .13);
        const ends = s(Math.min(n.s, g.line.length - n.s), 0, 9);
        h += ends * g.drop * (s(q, -1.6, 1.6) - s(q, -g.reach, g.reach));
        rock = Math.max(rock, ends * (1 - s(Math.abs(q), 3, 9)));
      }
      for (let i = 0; i < this.gorges.length; i++) {
        const n = this.gorges[i].nearest(x, z, hit);
        if (!n) continue;
        const floor = n.v(2), w = n.v(3) + 1.5 * noise(x * .07, z * .07);
        if (h <= floor) continue;
        const run = 3.5 + (h - floor) * .27;
        rock = Math.max(rock, 1 - s(n.d, w + run, w + run + 10));
        h = lerp(floor + .5 * noise(x * .2, z * .2), h, s(n.d, w, w + run));
      }
      // Beds of rock weather into benches and risers that dip together.
      if (rock > .02) {
        const bed = 4.6, dip = h + .05 * x - .035 * z + 1.1 * noise(x * .05, z * .05);
        const f = dip / bed - Math.floor(dip / bed);
        h += .82 * rock * bed * (s(f, .52, .95) - f);
      }
      if (h > this._minViewY - 3.6) {
        const ceiling = this.sightCeiling(x, z) - 2.4 + 1.2 * noise(x * .09, z * .09);
        if (h > ceiling) h = ceiling + Math.min(.5, (h - ceiling) * .05);
      }

      // The point breaks off in a cliff below the bench.
      const ox = Math.abs(x - plan.overlook.x);
      if (ox < 17) {
        const lip = plan.overlook.z - 5.5 - z + 1.5 * noise(x * .2, z * .2);
        if (lip > 0 && lip < 24) h -= 9 * s(lip, 0, 5) * (1 - s(lip, 9, 24)) * (1 - s(ox, 8, 17));
      }

      const trail = this.sampleSpine(x, z, this._spineHit);
      if (cacheOut) {
        cacheOut.trailDist[cacheIdx] = trail.dist;
        cacheOut.trailWidth[cacheIdx] = trail.width;
        cacheOut.faint[cacheIdx] = trail.faint ? 1 : 0;
        cacheOut.canyon[cacheIdx] = canyon;
      }
      if (trail.dist < 29) {
        let hold = 1;
        const washouts = plan.washouts;
        for (let i = 0; i < washouts.length; i++) {
          const w0 = washouts[i], dx = x - w0[0], dz = z - w0[1], r = w0[2];
          if (dx * dx + dz * dz < r * r) hold *= s(Math.sqrt(dx * dx + dz * dz), r - 1.4, r);
        }
        const run = clamp(Math.abs(h - trail.y) * lerp(1.15, .3, rock), 2.4, 13);
        const w = trail.width + .35 + .35 * noise(x * .3, z * .3);
        h = lerp(h, lerp(trail.y + .09 * noise(x * .5, z * .5), h, s(trail.dist, w, w + run)), hold);
      }
      // Banks stand clear of the tread even where the hillside falls away behind them.
      const bank = this.hollow(x, z, this._hollowHit);
      if (bank && bank.face) h += bank.face * (Math.max(0, bank.tread - h) + 6.5 + 2 * noise(x * .06, z * .06 + 7));
      // Rills cut the tread after rain. They taper, so there is always a way to walk out.
      const rills = this._rills;
      for (let i = 0; i < rills.length; i++) {
        const rl = rills[i];
        if (x < rl.minX || x > rl.maxX || z < rl.minZ || z > rl.maxZ) continue;
        const t = clamp(((x - rl.ax) * rl.dx + (z - rl.az) * rl.dz) * rl.invLen2, 0, 1);
        const ex = x - rl.ax - rl.dx * t, ez = z - rl.az - rl.dz * t;
        const d = Math.sqrt(ex * ex + ez * ez) + .5 * noise(x * .4, z * .4);
        if (d < rl.half + 1) h -= rl.deep * (1 - s(d, rl.half * .35, rl.half + 1)) * s(t, 0, .22) * (1 - s(t, .8, 1));
      }
      const pads = this._pads;
      for (let i = 0; i < pads.length; i++) {
        const p = pads[i], dx = x - p.x, dz = z - p.z, d2 = dx * dx + dz * dz;
        if (d2 < p.maxR2) h = lerp(p.y, h, s(Math.sqrt(d2) + 1.2 * noise(x * .15, z * .15), p.r, p.r + 6));
      }
      if (this.ramparts.length) {
        const r = this._rampart(x, z);
        if (r) {
          // It stands its full height over the ground outside it, whichever way the land falls. The way in through a gap is left alone.
          const q = r.q + 1.1 * noise(x * .14, z * .14), way = Math.max(s(trail.dist, 1.6, 9), s(r.near, 75, 95));
          h += way * Math.max(r.high, r.high > 1 ? r.foot + r.high - h : 0) * s(q, -.5, 1) * (1 - s(q, 4, 30));
        }
      }
      // Before the water, so a creek leaves through its own notch and fills it.
      h = this._raiseRim(x, z, h);
      // Raise every bank before cutting any bed, so a side stream cannot dam the creek.
      let nBeds = 0;
      const sheer = this.bluffWeight(x, z);
      const bedH = this._bedH, bedT = this._bedT;
      for (let ci = 0; ci < this.courses.length; ci++) {
        const course = this.courses[ci], line = course.line, depth = course.depth;
        const n = line.nearest(x, z, hit);
        if (!n) continue;
        // The edges of a leap are true, so no narrow place gives it away.
        let ragged = .75, slope = 2.1, bank = n.v(4);
        for (let i = 0; i < this.leaps.length; i++) {
          const leap = this.leaps[i];
          if (leap.line !== line) continue;
          ragged *= 1 - this._leapReach(leap, n.s);
          if (n.side === leap.side) slope = lerp(14, slope, s(Math.abs(n.s - leap.s), 3, 6.5));
        }
        if (sheer) for (const b of this.bluffs) if (b.line === line && n.side === b.side) bank = Math.max(bank, b.height * sheer);
        const w = n.v(3) + ragged * noise(x * .22, z * .22), wall = n.v(2) + bank * s(n.d, w, w + 2.1);
        h = Math.max(h, lerp(wall, h, s(n.d, w + 3, w + 15)));
        let bed = wall - depth * (1 - s(n.d, w - 1.7, w));
        if (line === this.creek) for (let bi = 0; bi < this.bars.length; bi++) {
          const b = this.bars[bi], dx = x - b.x, dz = z - b.z;
          const along = (dx * b.tx + dz * b.tz) / b.long, across = (dz * b.tx - dx * b.tz) / b.half;
          const e2 = along * along + across * across;
          if (e2 < 1.96) {
            const e = Math.sqrt(e2) + .16 * noise(x * .5, z * .5);
            bed = Math.max(bed, lerp(b.y + .5 + .12 * noise(x * .7, z * .7), bed, s(e, .7, 1.2)));
          }
        }
        // A bluff rises straight out of the water, whichever stream is at its foot, and
        // leaves no ledge to stand on.
        bedH[nBeds] = lerp(bed, Math.min(bed, n.v(2) - depth), sheer * s(n.d, w - 2, w));
        bedT[nBeds] = s(n.d, lerp(w + .2, w - .9, sheer), lerp(w + .2 + slope, w + 1.6, sheer)); nBeds++;
      }
      const tarn = this.pools[0], tdx = x - tarn.x, tdz = z - tarn.z;
      if (tdx * tdx + tdz * tdz < this._tarnMaxR2) {
        const e = this._poolRadius(tarn, x, z, 0);
        if (e < 1.7) {
          const beach = tarn.level + 1.1 * s(e, 1, 1.35);
          h = Math.max(h, lerp(beach, h, s(e, 1.25, 1.7)));
          bedH[nBeds] = beach - tarn.depth * (1 - s(e, .55, 1)); bedT[nBeds] = s(e, 1, 1.3); nBeds++;
        }
      }
      let isle = -Infinity; // Ground that stands up out of a lake
      for (let i = 0; i < this.lakes.length; i++) {
        const lake = this.lakes[i], d = lake.shore(x, z) + 1.6 * noise(x * .09, z * .09);
        if (d >= 18) continue;
        // A shore that shelves gently both ways, so there is always a way out of the water.
        const beach = lake.level + clamp(.14 * d, 0, 1.3);
        h = Math.max(h, lerp(beach, h, s(d, 2, 18)));
        let bed = d > 0 ? beach : lake.level - Math.min(lake.depth, .05 - .3 * d);
        if (lake.island) {
          const e = this._offIsland(lake.island, x, z);
          isle = lerp(lake.island.y, lake.level - 5, s(e, 2, lake.island.r + 12));
          const { shelf } = lake.island, out = shelf ? Math.hypot(x - shelf.x, z - shelf.z) : 9;
          if (shelf && out < 4.6) isle = lerp(shelf.y, isle, s(out, 1.5, 4.6));
          bed = Math.max(bed, isle);
        }
        bedH[nBeds] = bed; bedT[nBeds] = s(d, 1, 18); nBeds++;
      }
      const banks = h;
      for (let i = 0; i < nBeds; i++) h = Math.min(h, lerp(bedH[i], banks, bedT[i]));
      h = Math.max(h, isle);
      h = this._sculptFalls(x, z, h);

      for (let i = 0; i < this.spans.length; i++) {
        const sb = this._spanBounds[i];
        if (x >= sb.minX && x <= sb.maxX && z >= sb.minZ && z <= sb.maxZ) h = this._seatSpan(this.spans[i], x, z, h);
      }

      return h;
    }

    // Between the walls of a gorge that is a fall, such as the one under the rope bridge.
    inChasm(x: number, z: number) {
      return this.falls.some(({ line, out }) => { const n = line.nearest(x, z); return !!n && n.d < n.v(3) + out; });
    }

    // Metres past the foot of a wall's ground, or negative in the open. Two things wall
    // her in: the crag that closes the country in, and the banks of the hollow.
    // js/cliffs.js stands rock behind this line, and the rock is what stops her. The floor
    // runs level for GIVE metres under it, and only there is she held regardless, so
    // there is no way out where a wall has no rock, and no invisible one in front of it.
    wallDepth(x: number, z: number) {
      const h = this.hollow(x, z, this._hollowHit);
      return Math.max(this._rimDepth(x, z), h ? h.depth : -20);
    }
    // Metres past the line that holds her, or negative short of it. The give is on the
    // side she comes from only, so the band round the hollow keeps its far edge.
    overrun(x: number, z: number) {
      const h = this.hollow(x, z, this._hollowHit);
      return Math.max(this._rimDepth(x, z) - GIVE, h ? h.held : -20);
    }
    barred(x: number, z: number) { return this.overrun(x, z) > 0; }

    _rimDepth(x: number, z: number) {
      const { noise } = QA.Terrain, edge = this.outline.depth(x, z);
      if (edge > 20) return -20;
      // At the bottom of a fall there is nobody to stop.
      for (let i = 1; i < this.falls.length; i++) { const n = this.falls[i].line.nearest(x, z, this._hit); if (n && n.d < n.v(3) + 12) return -20; }
      return 12.4 - edge - 3 * noise(x * .06, z * .06) - 1.5 * noise(x * .1, z * .1);
    }

    // How far up the bank of the hollow a point is. The floor runs level under the
    // rock, which needs the room to stand out, and beyond the crest the ground eases back to the woods.
    hollow(x: number, z: number, outObj: { face: number; tread: number; depth: number; held: number } | null = null) {
      const { end, half } = this.plan.hollow, n = this._hollowLine.nearest(x, z, this._hit);
      if (!n || n.s > end) return null;
      const { smoothstep: s, lerp } = MU;
      let i = 1;
      while (i < half.length - 1 && half[i][0] < n.s) i++;
      const s0 = half[i - 1][0], w0 = half[i - 1][1], s1 = half[i][0], w1 = half[i][1];
      const out = n.d - lerp(w0, w1, (n.s - s0) / (s1 - s0)) - 1.1 * QA.Terrain.noise(x * .11, z * .11) - .5 * QA.Terrain.noise(x * .31, z * .31);
      const fade = 1 - s(n.s, end - 16, end);
      const face = s(out, 2.4, 4.6) * (1 - s(n.d, 17, 29.5)) * fade;
      const tread = n.v(2), far = Math.min(17 - n.d, end - 5 - n.s), depth = Math.min(out, far), held = Math.min(out - GIVE, far);
      if (outObj) { outObj.face = face; outObj.tread = tread; outObj.depth = depth; outObj.held = held; return outObj; }
      return { face, tread, depth, held };
    }

    // The crag keeps under the views that look past it.
    _raiseRim(x: number, z: number, h: number) {
      const { noise } = QA.Terrain, wall = MU.smoothstep(this._rimDepth(x, z), 2.4, 6.2);
      if (!wall) return h;
      const rise = 13 + 4 * noise(x * .05 + 3, z * .05);
      return h + wall * Math.min(rise, Math.max(4, this.sightCeiling(x, z) - 1 - h));
    }

    // A cliff with a slot running back into it. js/features.js roofs the slot.
    _sculptFalls(x: number, z: number, h: number) {
      const { smoothstep: s, lerp } = MU, f = this.plan.falls;
      if (Math.abs(x - f.x) > 65 || Math.abs(z - f.z) > 65) return h;
      const { u, v } = this.fallsFrame(x, z);
      if (Math.abs(u) > 45 || Math.abs(v) > 40) return h;
      const n = QA.Terrain.noise(x * .17, z * .17), side = Math.abs(v), floor = f.pool + .3;
      const apron = Math.max(side - (u > 4 ? 3 : 8.5), -u - 9, u - 22);
      h = lerp(floor, h, s(apron, 0, 5));
      const face = s(u + 1.3 * n, 4.4, 7.4) * (1 - s(side, 14, 27)) * Math.max(s(side, 2.9, 4.6), s(u, 21, 23.5));
      h = lerp(h, f.lip + .7 * n * s(side, 2.5, 5), face * (1 - s(u, 26, 44)));
      h -= .55 * s(u, 21, 23) * (1 - s(side, 1.7, 3.6)) * (1 - s(u, 32, 38));
      const p = this.pools[1];
      return h - p.depth * (1 - s(this._poolRadius(p, x, z), .62, 1.04)) * (1 - s(u, 3, 6));
    }

    bake(near: Basin | null) {
      const { minX, maxX, minZ, maxZ, cell } = this.outline.bounds;
      const cols = Math.round((maxX - minX) / cell) + 1, rows = Math.round((maxZ - minZ) / cell) + 1;
      const count = cols * rows, { lerp } = MU;
      const index = (x: number, z: number) => Math.round((z - minZ) / cell) * cols + Math.round((x - minX) / cell);
      // Fast path: hydrate pre-baked terrain & biome grids when available (skips ~500ms of sculpt() at boot).
      const baked = !near && QA.baked?.terrain;
      if (baked && baked.cols === cols && baked.rows === rows) {
        this.grid = {
          cols, rows,
          h: baked.h, trailDist: baked.trailDist, trailWidth: baked.trailWidth,
          canyon: baked.canyon, faint: baked.faint, live: baked.live,
        };
        this._bMinX = baked.bMinX; this._bMinZ = baked.bMinZ;
        this._bW = baked.bW; this._bH = baked.bH; this._bStep = baked.bStep;
        this._canyonGrid = baked.canyonGrid; this._woodsGrid = baked.woodsGrid; this._meadowGrid = baked.meadowGrid;
        this._biomeGrid = true;
        // Fill out-of-outline cells level with the nearest edge.
        if (this.regions.length > 1) {
          const h = baked.h, rects = this.outline.rects;
          for (let j = 0; j < rows; j++) {
            const z = minZ + j * cell, row = j * cols;
            let inMinX = 1e9, inMaxX = -1e9;
            for (let ri = 0; ri < rects.length; ri++) {
              const rc = rects[ri];
              if (z >= rc.minZ && z <= rc.maxZ) {
                if (rc.minX < inMinX) inMinX = rc.minX;
                if (rc.maxX > inMaxX) inMaxX = rc.maxX;
              }
            }
            for (let i = 0; i < cols; i++) {
              const x = minX + i * cell;
              if (x >= inMinX && x <= inMaxX && this.outline.inside(x, z)) continue;
              const [u, v] = this.outline.within(x, z);
              h[row + i] = h[index(u, v)];
            }
          }
        }
        return;
      }
      const h = new Float32Array(count), live = new Uint8Array(count); // `live` marks cells with ground in all four corners.
      const trailDist = new Float32Array(count).fill(99), trailWidth = new Float32Array(count), canyon = new Float32Array(count), faint = new Uint8Array(count);
      const cache = { trailDist, trailWidth, canyon, faint };
      this.grid = { cols, rows, h, trailDist, trailWidth, canyon, faint, live };
      // Biomes transition smoothly over 15-40m; pre-sample on a 4m grid for 16x faster bake & region map.
      const bStep = 4, bW = Math.ceil((maxX - minX) / bStep) + 1, bH = Math.ceil((maxZ - minZ) / bStep) + 1;
      this._bMinX = minX; this._bMinZ = minZ; this._bW = bW; this._bH = bH; this._bStep = bStep;
      const cGrid = this._canyonGrid = new Float32Array(bW * bH);
      const wGrid = this._woodsGrid = new Float32Array(bW * bH);
      const mGrid = this._meadowGrid = new Float32Array(bW * bH);
      for (let j = 0; j < bH; j++) {
        const bz = minZ + j * bStep, row = j * bW;
        for (let i = 0; i < bW; i++) {
          const bx = minX + i * bStep;
          cGrid[row + i] = this.biome('canyon', bx, bz);
          wGrid[row + i] = this.biome('woods', bx, bz);
          mGrid[row + i] = this.biome('meadow', bx, bz);
        }
      }
      this._biomeGrid = true;
      // Thin-plate survey is smooth across 20-50m spot spacing; sample on a 4m grid and bilinearly interpolate.
      const step = 4;
      this.surveys = this.regions.map(({ bounds: b, spots }, r) => {
        if (near && near.surveys?.[r]) return near.surveys[r];
        const survey = new QA.Terrain.Survey(spots), across = Math.ceil((b.maxX - b.minX) / step) + 1, down = Math.ceil((b.maxZ - b.minZ) / step) + 1;
        const grid = new Float32Array(across * down);
        for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) grid[j * across + i] = survey.at(b.minX + i * step, b.minZ + j * step);
        return { grid, across, down, minX: b.minX, minZ: b.minZ };
      });
      const level = (r: number, x: number, z: number) => {
        const { grid, across, down, minX: x0, minZ: z0 } = this.surveys![r], u = (x - x0) / step, v = (z - z0) / step;
        const i = Math.min(across - 2, u | 0), j = Math.min(down - 2, v | 0), fx = u - i, fz = v - j, k = j * across + i;
        return (grid[k] * (1 - fx) + grid[k + 1] * fx) * (1 - fz) + (grid[k + across] * (1 - fx) + grid[k + across + 1] * fx) * fz;
      };
      // Before anything else, how high the ground outside each rampart comes.
      if (!near) for (const { line, up } of this.ramparts) {
        const foot = line.points.map(([x, z], i: number) => {
          const a = line.points[Math.max(0, i - 1)], b = line.points[Math.min(line.points.length - 1, i + 1)], len = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / len * up, nz = (b[0] - a[0]) / len * up;
          return Math.max(...[-1, -3, -5, -8].map(q => { const r = this.regions.length - 1, u = x + nx * q, v = z + nz * q; return this.sculpt(u, v, level(r, u, v)); }));
        });
        line.points.forEach((p, i: number) => { p[3] = Math.max(...foot.slice(Math.max(0, i - 2), i + 3)); });
      }
      this.regions.forEach(({ bounds: b }, r) => {
        const others: { idx: number; b: BasinPlan['bounds'] }[] = [];
        for (let o = 0; o < this.regions.length; o++) if (o !== r) others.push({ idx: o, b: this.regions[o].bounds });
        const reach = near ? near.outline.own[r].reduce((low: number, o) => Math.max(low, o.minZ), -Infinity) + JOIN : Infinity;
        for (let z = b.minZ; z <= b.maxZ; z += cell) {
          const row = index(b.minX, z);
          // Ground the other Basin already has, away from anything joined to it.
          if (near && z > reach) {
            const from = Math.round((z - near.outline.bounds.minZ) / cell) * near.grid.cols + Math.round((b.minX - near.outline.bounds.minX) / cell);
            for (const key of ['h', 'trailDist', 'trailWidth', 'canyon', 'faint', 'live'] as const) {
              this.grid[key].set(near.grid[key].subarray(from, from + cols), row);
            }
            continue;
          }
          // Pre-filter overlapping regions for this Z row.
          let rowOther = -1, rowMinX = 1e9, rowMaxX = -1e9;
          for (let oi = 0; oi < others.length; oi++) {
            const ob = others[oi].b;
            if (z >= ob.minZ && z <= ob.maxZ) { rowOther = others[oi].idx; rowMinX = ob.minX; rowMaxX = ob.maxX; break; }
          }
          const liveZ = z < b.maxZ;
          for (let x = b.minX, k = row; x <= b.maxX; x += cell, k++) {
            if (!live[k] && liveZ && x < b.maxX) live[k] = 1;
            let ground = level(r, x, z);
            if (rowOther >= 0 && x >= rowMinX && x <= rowMaxX) {
              if (rowOther < r) continue; // Already shaped with that region.
              ground = lerp(level(rowOther, x, z), ground, this.outline.share(r, x, z));
            }
            h[k] = this.sculpt(x, z, ground, cache, k);
          }
        }
      });
      // Past the edge the ground is carried out level, so nothing there counts as a cliff.
      if (this.regions.length > 1) {
        const rects = this.outline.rects;
        for (let j = 0; j < rows; j++) {
          const z = minZ + j * cell, row = j * cols;
          // Find X bounds of rects covering this z to skip interior cells fast.
          let inMinX = 1e9, inMaxX = -1e9;
          for (let ri = 0; ri < rects.length; ri++) {
            const rc = rects[ri];
            if (z >= rc.minZ && z <= rc.maxZ) {
              if (rc.minX < inMinX) inMinX = rc.minX;
              if (rc.maxX > inMaxX) inMaxX = rc.maxX;
            }
          }
          for (let i = 0; i < cols; i++) {
            const x = minX + i * cell;
            if (x >= inMinX && x <= inMaxX && this.outline.inside(x, z)) continue;
            const [u, v] = this.outline.within(x, z);
            h[row + i] = h[index(u, v)];
          }
        }
      }
    }

    _sampleBiome(grid: Float32Array, x: number, z: number) {
      const u = (x - this._bMinX) * 0.25, v = (z - this._bMinZ) * 0.25;
      const i = u <= 0 ? 0 : u >= this._bW - 2 ? this._bW - 2 : (u | 0);
      const j = v <= 0 ? 0 : v >= this._bH - 2 ? this._bH - 2 : (v | 0);
      const fx = u - i, fz = v - j, k = j * this._bW + i, w = this._bW;
      return (grid[k] * (1 - fx) + grid[k + 1] * fx) * (1 - fz) + (grid[k + w] * (1 - fx) + grid[k + w + 1] * fx) * fz;
    }

    // The exact triangle under a point, using the diagonal of PlaneGeometry.
    getGroundHeight(x: number, z: number) {
      const { minX, minZ, cell } = this.outline.bounds, { cols, rows, h } = this.grid;
      const u = (x - minX) / cell, v = (z - minZ) / cell;
      if (!this.outline.inside(x, z)) return null;
      const i = Math.min(cols - 2, Math.floor(u)), j = Math.min(rows - 2, Math.floor(v)), k = j * cols + i;
      const fx = u - i, fz = v - j, b = h[k + cols], d = h[k + 1];
      if (fx + fz <= 1) return h[k] + (d - h[k]) * fx + (b - h[k]) * fz;
      const c = h[k + cols + 1];
      return c + (b - c) * (1 - fx) + (d - c) * (1 - fz);
    }

    getWaterLevel(x: number, z: number, groundY?: number | null, filter: string | null = null) {
      return super.getWaterLevel(x, z, groundY ?? this.getGroundHeight(x, z), filter);
    }

    // Running water is a ribbon and still water a disc. Both dip a little under
    // the bank, so the shoreline is wherever they meet the ground.
    waterSurfaces(): WaterSurfaceGeo[] {
      const surfaces: WaterSurfaceGeo[] = [];
      const add = (xyz: number[], uv: number[], ink: number[], depth: number[], index: number[], kind: string) => {
        const g: WaterSurfaceGeo = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setAttribute('color', new THREE.Float32BufferAttribute(ink, 3));
        g.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
        g.setIndex(index);
        this.registerWaterSurface(g, kind);
        surfaces.push(g);
      };
      const waterDepthAt = (x: number, y: number, z: number) => {
        const g = this.getGroundHeight(x, z);
        return g === null ? 1.5 : Math.max(0, y - g);
      };
      let headSpeed = 1.5;
      const acrossOffsets = [-1, -.66, -.33, 0, .33, .66, 1];
      const acrossCols = acrossOffsets.length;
      for (const { line, wade } of this.courses) {
        const xyz: number[] = [], uv: number[] = [], ink: number[] = [], depth: number[] = [], index: number[] = [], P = line.points;
        const end = P[P.length - 1];
        const inlet = this.lakes.find(lake => lake.shore(end[0], end[1]) < 0 && Math.abs(end[2] - lake.level) < .01);
        // Seconds the current takes to get here. A pattern in (seconds - time) always
        // runs downstream, and stretches where the water is quick instead of shearing.
        let seconds = 0, last = 0;
        P.forEach((p, i: number) => {
          const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len;
          const steep = MU.clamp((a[2] - b[2]) / len * 1.5, 0, 1);
          const speed = 1.5 + 4.5 * steep;
          if (i) seconds += (line.arc[i] - line.arc[i - 1]) * 2 / (speed + last);
          if (line === this.creek && i && line.arc[i] <= this.pools[0].rz) headSpeed = line.arc[i] / seconds;
          last = speed;
          for (const t of acrossOffsets) {
            const w = t * (p[3] + .7);
            const x = p[0] + nx * w, z = p[1] + nz * w;
            xyz.push(x, p[2], z);
            uv.push(w, seconds);
            depth.push(waterDepthAt(x, p[2], z));
            // Lose the foamy margins at the shore, with a short tongue of current in the middle.
            const current = inlet ? MU.smoothstep(inlet.shore(x, z), -2.5 + 3 * t * t, 3.5) : 1;
            ink.push(steep, Math.abs(t), current);
          }
          if (i) for (let k = 0; k < acrossCols - 1; k++) {
            const q = i * acrossCols + k, r = q - acrossCols;
            index.push(r, q, r + 1, r + 1, q, q + 1);
          }
        });
        add(xyz, uv, ink, depth, index, wade ? 'marsh' : 'hazard');
        if (inlet) surfaces[surfaces.length - 1].inlet = true;
      }
      // Project the first reach back across the tarn in the creek's metres and seconds.
      const head = this.creek.at(0);
      for (const p of this.pools) {
        const tarn = p === this.pools[0];
        const xyz: number[] = [], uv: number[] = [], ink: number[] = [], depth: number[] = [], index: number[] = [], n = 48;
        const vertex = (x: number, z: number, rim: number) => {
          xyz.push(x, p.level, z);
          depth.push(waterDepthAt(x, p.level, z));
          const dx = x - head.x, dz = z - head.z;
          if (tarn) uv.push(dz * head.tx - dx * head.tz, (dx * head.tx + dz * head.tz) / headSpeed);
          else uv.push(x, z);
          ink.push(0, rim, tarn ? -1 : 0);
        };
        vertex(p.x, p.z, 0);
        for (let i = 0; i < n; i++) {
          const a = i / n * Math.PI * 2, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
          const u = 1.14 * p.rx * Math.cos(a), v = 1.14 * p.rz * Math.sin(a);
          const x = p.x + u * c + v * s, z = p.z - u * s + v * c;
          vertex(x, z, 1);
          index.push(0, 1 + (i + 1) % n, 1 + i);
        }
        add(xyz, uv, ink, depth, index, p.wade ? 'marsh' : 'hazard');
      }
      // A lake is a net of squares reaching a little under its banks.
      for (const lake of this.lakes) {
        const xyz: number[] = [], uv: number[] = [], ink: number[] = [], depth: number[] = [], index: number[] = [], seen = new Map<number, number>(), S = 4;
        const i0 = Math.floor(lake.minX / S) - 1, j0 = Math.floor(lake.minZ / S) - 1, i1 = Math.ceil(lake.maxX / S) + 1, j1 = Math.ceil(lake.maxZ / S) + 1;
        const at = (i: number, j: number) => {
          const key = i * 4096 + j;
          let idx = seen.get(key);
          if (idx === undefined) {
            idx = xyz.length / 3;
            seen.set(key, idx);
            const wx = i * S, wz = j * S;
            xyz.push(wx, lake.level, wz); uv.push(wx, wz); depth.push(waterDepthAt(wx, lake.level, wz));
            ink.push(0, MU.smoothstep(lake.shore(wx, wz), -7, -.5), 0);
          }
          return idx;
        };
        for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
          if (lake.shore((i + .5) * S, (j + .5) * S) > 7) continue;
          const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j + 1), d = at(i + 1, j);
          index.push(a, b, d, b, c, d);
        }
        add(xyz, uv, ink, depth, index, 'hazard');
        surfaces[surfaces.length - 1].lake = lake;
      }
      return surfaces;
    }
  }
  QA.Basin = Basin;

  interface CascadeSpec {
    plunge: [number, number];
    source: [number, number, number][];
    lipY?: number;
    lip: [number, number];
    landing: [number, number, number];
    spill: [number, number, number];
    widths: [number, number, number, number];
    arches: [number, number];
  }
  interface CascadeLevelLike {
    scene: THREE.Scene;
    world: {
      getWaterLevel(x: number, z: number): number | null;
      getGrottoGroundHeight(x: number, z: number): number | null;
    };
    waterfallMaterials: THREE.ShaderMaterial[];
    waterfallRipples: { mesh: THREE.Mesh; offset: number }[];
    waterfallMist: { mesh: THREE.Mesh; origin: THREE.Vector3; offset: number; speed: number; rise: number; driftX: number; driftZ: number; baseScale: number }[];
  }

  class Landforms {
    plan: BasinPlan;
    clearance: ClearanceField;
    constructor(plan: BasinPlan) {
      this.plan = plan;
      this.clearance = new ClearanceField();
    }

    build(level: Parameters<typeof QA.Features.build>[0]) {
      QA.Features.build(level, this.plan as unknown as Parameters<typeof QA.Features.build>[1]);
    }

    _reserveFlow(sheets: THREE.Mesh[], top: { x: number; y: number; z: number }, foot: { x: number; y: number; z: number }) {
      const points: THREE.Vector3[] = [];
      for (const sheet of sheets) {
        const p = sheet.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) points.push(new V(p.getX(i), p.getY(i), p.getZ(i)));
      }
      const dx = foot.x - top.x, dz = foot.z - top.z;
      const run = Math.hypot(dx, dz), drop = top.y - foot.y;
      this.clearance.reserve(points, run ? [
        new V(dx * drop, run * run, dz * drop), new V(-dz, 0, dx), new V(dz, 0, -dx),
      ] : [], 'flow');
    }

    _cascade(level: CascadeLevelLike, spec: CascadeSpec) {
      const { paint } = QA;
      const makeWaterMat = (speed: number, isFall: boolean) => {
        const own = {
          uTime: { value: 0 },
          uVeil: { value: 1 },
          uSpeed: { value: speed },
          uIsFall: { value: isFall ? 1.0 : 0.0 },
        };
        const mat = paint(`
          float t = time * uSpeed;
          float flowV = st.y * (uIsFall > .5 ? 2.6 : 4.2) - t;
          vec2 flowA = vec2(st.x * 6.5, flowV * 1.15);
          float n1 = noise(flowA + vec2(0., noise(flowA * .7) * 1.2));
          float n2 = noise(vec2(st.x * 13.5, flowV * 2.1) + n1 * .85);
          float band = edge(n1 * .62 + n2 * .38, .48, .12);
          vec3 deepCol = vec3(.09, .38, .45);
          vec3 midCol = vec3(.22, .60, .65);
          vec3 brightCol = vec3(.44, .78, .80);
          c = mix(deepCol, midCol, band);
          c = mix(c, brightCol, edge(n2 + n1 * .35, .78, .08));

          float edgeFoam = (1. - smoothstep(0., .20, st.x)) + (1. - smoothstep(0., .20, 1. - st.x));
          float crestFoam = uIsFall > .5
            ? (1. - smoothstep(0., .18, st.y)) * .90 + (1. - smoothstep(0., .24, 1. - st.y)) * 1.05
            : 0.;
          float streakFoam = edge(n1 * n2 + .18 * sin(flowV * 5.2 + st.x * 11.), .52, .10);
          float foam = clamp(streakFoam * .75 + edgeFoam * .50 + crestFoam * (.72 + .35 * n2), 0., 1.);

          n = normalize(bed);
          if (dot(n, cameraPosition - p) < 0.) n = -n;
          float beam = sunlight(p, n, 2.2);
          c *= mix(vec3(.64, .74, .90), vec3(1.06, 1.03, .97), beam);
          vec3 foamCol = mix(vec3(.76, .86, .94), vec3(.98, .99, .96), beam);
          c = mix(c, foamCol, edge(foam, .46, .12));
          float edgeAlpha = smoothstep(0., .12, st.x) * smoothstep(0., .12, 1. - st.x);
          float alpha = clamp((.76 + foam * .22) * edgeAlpha, 0., .96) * uVeil;
        `, {
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          declare: 'uniform float uSpeed, uIsFall;',
          vertex: `
            if (uIsFall > .5) {
              float mid = sin(uv.y * 3.14159);
              float billow = sin(uv.y * 9. - time * uSpeed * 3.2 + uv.x * 5.) * .11
                + sin(time * 1.7 + uv.y * 3.5) * .08;
              p += normalize(bed + vec3(0., 1e-4, 0.)) * billow * mid;
            }
          `,
          head: 'uniform float uTime, uVeil, uSpeed, uIsFall;',
          uniforms: { ...paint.uniforms, ...own },
          finish: `
            c = lamp(c, p, area.r);
            gl_FragColor = vec4(air(c, p), alpha);
          `,
        });
        level.waterfallMaterials.push(mat);
        return mat;
      };

      const fallMat = makeWaterMat(2.4, true);
      const creekMat = makeWaterMat(1.15, false);

      const buildRibbon = (pts: { x: number; y: number; z: number; w: number; crown?: number }[], mat: THREE.Material) => {
        const positions: number[] = [];
        const uvs: number[] = [];
        const colors: number[] = [];
        const indices: number[] = [];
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
          colors.push(1, 1, 1, 1, 1, 1, 1, 1, 1);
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
        geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, mat);
        mesh.userData.noShadow = true;
        level.scene.add(mesh);
        return mesh;
      };

      const segsX = 8;
      const buildFallSheet = (top: THREE.Vector3, bot: THREE.Vector3, topW: number, botW: number, archOut: number) => {
        const segsY = 16;
        const positions: number[] = [];
        const uvs: number[] = [];
        const colors: number[] = [];
        const indices: number[] = [];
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
            const bulge = (1 - side * side) * 0.18;
            positions.push(
              cx + sx * side * halfW + dx * bulge,
              cy,
              cz + sz * side * halfW + dz * bulge
            );
            uvs.push(u, v);
            colors.push(1, 1, 1);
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
        geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, fallMat);
        mesh.userData.noShadow = true;
        level.scene.add(mesh);
        return mesh;
      };

      const [px, pz] = spec.plunge;
      const poolY = level.world.getWaterLevel(px, pz);
      const footY = poolY ?? level.world.getGrottoGroundHeight(px, pz);
      if (footY === null || spec.source.length < 2) return;
      const upperPts: { x: number; y: number; z: number; w: number; crown?: number }[] = [];
      for (const [x, z, w] of spec.source) {
        const ground = level.world.getGrottoGroundHeight(x, z);
        if (ground === null) return;
        upperPts.push({ x, y: spec.lipY ?? ground + .18, z, w, crown: .05 });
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
      const strip: number[] = [], uv: number[] = [], colors: number[] = [], faces: number[] = [];
      for (let i = 0; i < row; i++) {
        const j = a.count - row + i;
        strip.push(a.getX(j), a.getY(j), a.getZ(j), b.getX(i), b.getY(i), b.getZ(i));
        uv.push(i / (row - 1), 0, i / (row - 1), 1);
        colors.push(1, 1, 1, 1, 1, 1);
        const k = 2 * i;
        if (i + 1 < row) faces.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
      }
      ledge.setAttribute('position', new THREE.Float32BufferAttribute(strip, 3));
      ledge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      ledge.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      ledge.setIndex(faces);
      ledge.computeVertexNormals();
      const shelf = new THREE.Mesh(ledge, creekMat);
      shelf.userData.noShadow = true;
      level.scene.add(shelf);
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
  return { Basin, Landforms };
}
Object.assign(window.QuietAscent, createLandformsModule(window.QuietAscent));

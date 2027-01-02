// Quiet Ascent — Correct-by-Construction World Builder, Level Graph & Spatial Registry
// Eliminates floating objects, wall gaps, level-through-rock collisions, and prop clipping by construction.
function createBuilderModule() {

  // ===========================================================================
  // 1. SPATIAL REGISTRY — Single source of truth for footprints & colliders
  // ===========================================================================
  const DEFAULT_CONFLICTS: Record<string, string[]> = {
    structure: ['structure', 'platform', 'trail'],
    platform: ['structure'],
    prop: ['structure', 'prop'],
    foliage: ['trail', 'clearing', 'vista', 'structure', 'platform', 'prop', 'foliage'],
  };

  interface SpatialFootprintInput {
    id?: string;
    layer?: string;
    type?: 'circle' | 'box';
    cx: number;
    cz: number;
    radius?: number;
    halfW?: number;
    halfD?: number;
    rotY?: number;
    minY?: number;
    maxY?: number;
    solid?: boolean;
  }

  interface SpatialFootprint {
    id: string;
    layer: string;
    type: 'circle' | 'box';
    cx: number;
    cz: number;
    radius?: number;
    halfW?: number;
    halfD?: number;
    rotY: number;
    minY?: number;
    maxY?: number;
    solid: boolean;
  }

  type WallCollider =
    | { type: 'cylinder'; cx: number; cz: number; radius: number; minY: number; maxY: number; id: string }
    | { type: 'box'; cx: number; cz: number; halfW: number; halfD: number; rotY: number; minY: number; maxY: number; id: string };

  interface Bounds2D { minX: number; maxX: number; minZ: number; maxZ: number }

  class SpatialRegistry {
    cellSize: number;
    grid: Map<number, SpatialFootprint[]>;
    entries: SpatialFootprint[];
    wallColliders: WallCollider[];
    constructor(cellSize = 10) {
      this.cellSize = cellSize;
      this.grid = new Map();
      this.entries = [];
      this.wallColliders = [];
    }

    _key(cx: number, cz: number) {
      return (cx << 16) ^ (cz & 0xffff);
    }

    _boundsOf(fp: SpatialFootprintInput): Bounds2D {
      if (fp.type === 'circle' || !fp.type) {
        const r = fp.radius || 0.5;
        return { minX: fp.cx - r, maxX: fp.cx + r, minZ: fp.cz - r, maxZ: fp.cz + r };
      }
      const rot = fp.rotY || 0;
      const cos = Math.abs(Math.cos(rot));
      const sin = Math.abs(Math.sin(rot));
      const hw = fp.halfW || 0;
      const hd = fp.halfD || 0;
      const ex = hw * cos + hd * sin;
      const ez = hw * sin + hd * cos;
      return { minX: fp.cx - ex, maxX: fp.cx + ex, minZ: fp.cz - ez, maxZ: fp.cz + ez };
    }

    _overlaps2D(a: SpatialFootprintInput, b: SpatialFootprintInput, pad = 0) {
      if ((a.type || 'circle') === 'circle' && (b.type || 'circle') === 'circle') {
        const minD = (a.radius || 0) + (b.radius || 0) + pad;
        const dx = a.cx - b.cx;
        const dz = a.cz - b.cz;
        return dx * dx + dz * dz < minD * minD;
      }
      // Circle vs OBB
      if ((a.type || 'circle') === 'circle' && b.type === 'box') {
        return this._circleOverlapsBox(a.cx, a.cz, (a.radius || 0) + pad, b);
      }
      if (a.type === 'box' && (b.type || 'circle') === 'circle') {
        return this._circleOverlapsBox(b.cx, b.cz, (b.radius || 0) + pad, a);
      }
      // Box vs Box (conservative bounding-circle + SAT in both local frames)
      const ab = this._boundsOf(a);
      const bb = this._boundsOf(b);
      if (ab.maxX + pad < bb.minX || bb.maxX + pad < ab.minX) return false;
      if (ab.maxZ + pad < bb.minZ || bb.maxZ + pad < ab.minZ) return false;
      return this._obbOverlapsObb(a, b, pad);
    }

    _circleOverlapsBox(cx: number, cz: number, r: number, box: SpatialFootprintInput) {
      const dx = cx - box.cx;
      const dz = cz - box.cz;
      const cos = Math.cos(box.rotY || 0);
      const sin = Math.sin(box.rotY || 0);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const hw = box.halfW || 0;
      const hd = box.halfD || 0;
      const clx = Math.max(-hw, Math.min(hw, lx));
      const clz = Math.max(-hd, Math.min(hd, lz));
      const ox = lx - clx;
      const oz = lz - clz;
      return ox * ox + oz * oz < r * r;
    }

    _obbOverlapsObb(a: SpatialFootprintInput, b: SpatialFootprintInput, pad = 0) {
      const getAxes = (box: SpatialFootprintInput): [number, number][] => {
        const c = Math.cos(box.rotY || 0);
        const s = Math.sin(box.rotY || 0);
        return [
          [c, -s],
          [s, c],
        ];
      };
      const getCorners = (box: SpatialFootprintInput, p: number): [number, number][] => {
        const c = Math.cos(box.rotY || 0);
        const s = Math.sin(box.rotY || 0);
        const hw = (box.halfW || 0) + p * 0.5;
        const hd = (box.halfD || 0) + p * 0.5;
        return [
          [box.cx + hw * c + hd * s, box.cz - hw * s + hd * c],
          [box.cx - hw * c + hd * s, box.cz + hw * s + hd * c],
          [box.cx - hw * c - hd * s, box.cz + hw * s - hd * c],
          [box.cx + hw * c - hd * s, box.cz - hw * s - hd * c],
        ];
      };
      const cornersA = getCorners(a, pad);
      const cornersB = getCorners(b, pad);
      const axes = [...getAxes(a), ...getAxes(b)];
      for (let i = 0; i < axes.length; i++) {
        const [ax, az] = axes[i];
        let minA = Infinity, maxA = -Infinity;
        let minB = Infinity, maxB = -Infinity;
        for (let k = 0; k < 4; k++) {
          const pa = cornersA[k][0] * ax + cornersA[k][1] * az;
          const pb = cornersB[k][0] * ax + cornersB[k][1] * az;
          if (pa < minA) minA = pa;
          if (pa > maxA) maxA = pa;
          if (pb < minB) minB = pb;
          if (pb > maxB) maxB = pb;
        }
        if (maxA <= minB || maxB <= minA) return false;
      }
      return true;
    }

    _overlapsY(a: SpatialFootprintInput, b: SpatialFootprintInput) {
      if (a.minY === undefined || a.maxY === undefined || b.minY === undefined || b.maxY === undefined) {
        return true;
      }
      return a.minY < b.maxY && b.minY < a.maxY;
    }

    findConflicts(footprint: SpatialFootprintInput, conflictLayers: string[], opts: { padding?: number; ignoreId?: string } = {}) {
      if (!conflictLayers || conflictLayers.length === 0) return [];
      const pad = opts.padding || 0;
      const ignoreId = opts.ignoreId || null;
      const b = this._boundsOf(footprint);
      const s = this.cellSize;
      const x0 = Math.floor((b.minX - pad) / s);
      const x1 = Math.floor((b.maxX + pad) / s);
      const z0 = Math.floor((b.minZ - pad) / s);
      const z1 = Math.floor((b.maxZ + pad) / s);

      const seen = new Set<SpatialFootprint>();
      const hits: SpatialFootprint[] = [];
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const bucket = this.grid.get(this._key(gx, gz));
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            const entry = bucket[i];
            if (seen.has(entry)) continue;
            seen.add(entry);
            if (ignoreId && entry.id === ignoreId) continue;
            if (!conflictLayers.includes(entry.layer)) continue;
            if (!this._overlapsY(footprint, entry)) continue;
            if (this._overlaps2D(footprint, entry, pad)) {
              hits.push(entry);
            }
          }
        }
      }
      return hits;
    }

    register(entry: SpatialFootprintInput) {
      const fp: SpatialFootprint = {
        id: entry.id || `entity-${this.entries.length}`,
        layer: entry.layer || 'prop',
        type: entry.type || 'circle',
        cx: entry.cx,
        cz: entry.cz,
        radius: entry.radius,
        halfW: entry.halfW,
        halfD: entry.halfD,
        rotY: entry.rotY || 0,
        minY: entry.minY,
        maxY: entry.maxY,
        solid: entry.solid !== false,
      };
      this.entries.push(fp);

      const b = this._boundsOf(fp);
      const s = this.cellSize;
      const x0 = Math.floor(b.minX / s);
      const x1 = Math.floor(b.maxX / s);
      const z0 = Math.floor(b.minZ / s);
      const z1 = Math.floor(b.maxZ / s);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const k = this._key(gx, gz);
          let bucket = this.grid.get(k);
          if (!bucket) {
            bucket = [];
            this.grid.set(k, bucket);
          }
          bucket.push(fp);
        }
      }

      if (fp.solid) {
        if (fp.type === 'circle') {
          this.wallColliders.push({
            type: 'cylinder',
            cx: fp.cx,
            cz: fp.cz,
            radius: fp.radius || 0.5,
            minY: fp.minY !== undefined ? fp.minY : -10,
            maxY: fp.maxY !== undefined ? fp.maxY : 50,
            id: fp.id,
          });
        } else {
          this.wallColliders.push({
            type: 'box',
            cx: fp.cx,
            cz: fp.cz,
            halfW: fp.halfW || 0.5,
            halfD: fp.halfD || 0.5,
            rotY: fp.rotY || 0,
            minY: fp.minY !== undefined ? fp.minY : -10,
            maxY: fp.maxY !== undefined ? fp.maxY : 50,
            id: fp.id,
          });
        }
      }
      return fp;
    }
  }

  // ===========================================================================
  // 2. LEVEL GRAPH — Carve-first topology (rock walls are the negative space!)
  // ===========================================================================
  const waterCellKey = (x: number,z: number) => Math.floor(x) + ',' + Math.floor(z);

  interface GraphNodeSpec {
    id: string;
    x: number;
    z: number;
    y: number;
    radius?: number;
    radiusX?: number;
    radiusZ?: number;
    flatRadius?: number;
    blendRadius?: number;
    flatFrac?: number;
    blendFrac?: number;
    kind?: string;
    excludeFoliageRadius?: number | null;
  }
  interface GraphNode {
    id: string;
    x: number;
    z: number;
    y: number;
    radiusX: number;
    radiusZ: number;
    flatRadius: number;
    blendRadius: number;
    elliptical: boolean;
    flatFrac: number;
    blendFrac: number;
    kind: string;
    excludeFoliageRadius: number | null;
  }
  type EdgeWaypointTuple = [number, number, number, number?, string?];
  interface GraphEdgeSpec {
    id: string;
    waypoints: EdgeWaypointTuple[];
    halfWidth?: number;
    kind?: string;
  }
  interface GraphWaypoint { x: number; z: number; y: number; halfWidth: number; kind: string }
  interface GraphEdge { id: string; waypoints: GraphWaypoint[]; cumLen: number[]; totalLen: number; kind: string }
  interface WaterwaySpec {
    id: string;
    points: [number, number][];
    waterLevel: number;
    marsh?: boolean;
    wadeDepth?: number;
    bedY?: number;
    bedHeight?: (x: number, z: number) => number;
    innerWidth?: number;
    outerWidth?: number;
    bounds?: Bounds2D;
  }
  interface Waterway {
    id: string;
    points: [number, number][];
    waterLevel: number;
    marsh: boolean;
    wadeDepth: number;
    bedY?: number;
    bedHeight?: (x: number, z: number) => number;
    innerWidth: number;
    outerWidth: number;
    bounds?: Bounds2D;
  }
  interface CutSpec { x: number; z: number; rx: number; rz: number; depth: number }
  interface VistaSpec { benchId: string; lipX: number; lipY: number; z: number; halfWidth: number; north: number; south: number; floor: number; feather?: number }
  interface Vista { benchId: string; lipX: number; lipY: number; z: number; halfWidth: number; north: number; south: number; floor: number; feather: number }
  interface SpineSample { dist: number; y: number; width: number; kind: string }
  interface SegmentIndex {
    count: number;
    ax: Float64Array; az: Float64Array; vx: Float64Array; vz: Float64Array;
    invLenSq: Float64Array; ay: Float64Array; dy: Float64Array; aw: Float64Array; dw: Float64Array;
    kindA: string[]; kindB: string[];
    cellSize: number; bucketMinZ: number; bucketCount: number;
    buckets: Int32Array[] | null;
  }
  type WaterFlowSample = ((px: number, pz: number) => number | null) & { kind: string };
  interface WaterCellPatch { polygon: [number, number][]; water: Waterway }

  class LevelGraph {
    nodes: Map<string, GraphNode>;
    nodeList: GraphNode[];
    vistas: Vista[];
    edges: Map<string, GraphEdge>;
    edgeList: GraphEdge[];
    waterways: Waterway[];
    cuts: CutSpec[];
    _bounds: Bounds2D | null;
    _segIndex: SegmentIndex | null;
    _lastSpine: SpineSample | null;
    _lastSdf: number;
    waterCells?: Map<string, WaterCellPatch[]>;
    shorelines: [[number, number], [number, number]][];
    flowCells?: Map<string, WaterFlowSample[]>;
    heightProfile?: (x: number, z: number, y: number) => number;
    finishHeight?: (x: number, z: number, y: number) => number;

    constructor() {
      this.nodes = new Map();
      this.nodeList = [];
      this.vistas = [];
      this.edges = new Map();
      this.edgeList = [];
      this.waterways = [];
      this.cuts = [];
      this._bounds = null;
      this._segIndex = null;
      this._lastSpine = null;
      this._lastSdf = 0;
      this.shorelines = [];
    }

    addNode(spec: GraphNodeSpec) {
      const node: GraphNode = {
        id: spec.id,
        x: spec.x,
        z: spec.z,
        y: spec.y,
        radiusX: spec.radiusX !== undefined ? spec.radiusX : spec.radius || 8,
        radiusZ: spec.radiusZ !== undefined ? spec.radiusZ : spec.radius || 8,
        flatRadius: spec.flatRadius !== undefined ? spec.flatRadius : (spec.radius || 8) * 0.85,
        blendRadius: spec.blendRadius !== undefined ? spec.blendRadius : (spec.radius || 8) * 1.35,
        elliptical: spec.radiusX !== undefined || spec.radiusZ !== undefined,
        flatFrac: spec.flatFrac !== undefined ? spec.flatFrac : 0.88,
        blendFrac: spec.blendFrac !== undefined ? spec.blendFrac : 1.32,
        kind: spec.kind || 'clearing',
        excludeFoliageRadius: spec.excludeFoliageRadius !== undefined ? spec.excludeFoliageRadius : null,
      };
      this.nodes.set(node.id, node);
      this.nodeList.push(node);
      this._bounds = null;
      return node;
    }

    addEdge(spec: GraphEdgeSpec) {
      const waypoints: GraphWaypoint[] = spec.waypoints.map((pt) => ({
        x: pt[0],
        z: pt[1],
        y: pt[2],
        halfWidth: pt[3] !== undefined ? pt[3] : spec.halfWidth || 3.1,
        kind: pt[4] || spec.kind || 'dirt',
      }));

      // Precompute cumulative arc lengths for O(1)-like normalized t sampling
      const cumLen = [0];
      let totalLen = 0;
      for (let i = 0; i < waypoints.length - 1; i++) {
        const a = waypoints[i];
        const b = waypoints[i + 1];
        totalLen += Math.hypot(b.x - a.x, b.z - a.z);
        cumLen.push(totalLen);
      }

      const edge: GraphEdge = {
        id: spec.id,
        waypoints,
        cumLen,
        totalLen: Math.max(0.001, totalLen),
        kind: spec.kind || 'dirt',
      };
      this.edges.set(edge.id, edge);
      this.edgeList.push(edge);
      this._bounds = null;
      this._segIndex = null;
      return edge;
    }

    addWaterway(spec: WaterwaySpec) {
      const ww: Waterway = {
        id: spec.id,
        points: spec.points,
        waterLevel: spec.waterLevel,
        marsh: !!spec.marsh,
        wadeDepth: spec.marsh ? (spec.wadeDepth ?? .55) : 0,
        bedY: spec.bedY,
        bedHeight: spec.bedHeight,
        innerWidth: spec.innerWidth || 3.6,
        outerWidth: spec.outerWidth || 8.0,
        bounds: spec.bounds, // { minX, maxX, minZ, maxZ }
      };
      this.waterways.push(ww);
      return ww;
    }

    addCut(spec: CutSpec) {
      this.cuts.push({
        x: spec.x,
        z: spec.z,
        rx: spec.rx,
        rz: spec.rz,
        depth: spec.depth,
      });
    }

    getNode(id: string) {
      const n = this.nodes.get(id);
      if (!n) throw new Error(`LevelGraph: unknown node "${id}"`);
      return n;
    }

    getEdge(id: string) {
      const e = this.edges.get(id);
      if (!e) throw new Error(`LevelGraph: unknown edge "${id}"`);
      return e;
    }

    // Sample a point along a named edge at normalized parameter t in [0, 1]
    sampleEdge(edgeId: string, t: number) {
      const edge = this.getEdge(edgeId);
      const clampedT = Math.max(0, Math.min(1, t));
      const targetDist = clampedT * edge.totalLen;
      const pts = edge.waypoints;

      let segIdx = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        if (targetDist <= edge.cumLen[i + 1] || i === pts.length - 2) {
          segIdx = i;
          break;
        }
      }

      const a = pts[segIdx];
      const b = pts[segIdx + 1];
      const segLen = Math.max(0.0001, edge.cumLen[segIdx + 1] - edge.cumLen[segIdx]);
      const u = Math.max(0, Math.min(1, (targetDist - edge.cumLen[segIdx]) / segLen));

      const x = a.x + (b.x - a.x) * u;
      const z = a.z + (b.z - a.z) * u;
      const y = a.y + (b.y - a.y) * u;
      const halfWidth = a.halfWidth + (b.halfWidth - a.halfWidth) * u;

      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const tx = dx / len;
      const tz = dz / len;
      // Right-hand perpendicular (+lateral = right of forward travel)
      const rx = -tz;
      const rz = tx;
      const yaw = Math.atan2(tx, tz);

      return {
        x,
        y,
        z,
        halfWidth,
        kind: u < 0.5 ? a.kind : b.kind,
        tangentX: tx,
        tangentZ: tz,
        rightX: rx,
        rightZ: rz,
        yaw,
        arcDist: targetDist,
        totalLen: edge.totalLen,
      };
    }

    // Distance to a polyline
    _distanceToPolyline(pts: [number, number][], x: number, z: number) {
      let minD = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        const ax = pts[i][0], az = pts[i][1];
        const bx = pts[i + 1][0], bz = pts[i + 1][1];
        const vx = bx - ax;
        const vz = bz - az;
        const lenSq = vx * vx + vz * vz;
        const t = THREE.MathUtils.clamp(((x - ax) * vx + (z - az) * vz) / lenSq, 0, 1);
        const d = Math.hypot(x - (ax + vx * t), z - (az + vz * t));
        if (d < minD) minD = d;
      }
      return minD;
    }

    _buildSegmentIndex(): SegmentIndex {
      const segAx: number[] = [];
      const segAz: number[] = [];
      const segVx: number[] = [];
      const segVz: number[] = [];
      const segInvLenSq: number[] = [];
      const segAy: number[] = [];
      const segDy: number[] = [];
      const segAw: number[] = [];
      const segDw: number[] = [];
      const segKindA: string[] = [];
      const segKindB: string[] = [];
      let minZ = Infinity;
      let maxZ = -Infinity;

      for (let e = 0; e < this.edgeList.length; e++) {
        const pts = this.edgeList[e].waypoints;
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          const vx = b.x - a.x;
          const vz = b.z - a.z;
          const lenSq = vx * vx + vz * vz;
          segAx.push(a.x);
          segAz.push(a.z);
          segVx.push(vx);
          segVz.push(vz);
          segInvLenSq.push(lenSq > 0 ? 1 / lenSq : 0);
          segAy.push(a.y);
          segDy.push(b.y - a.y);
          segAw.push(a.halfWidth);
          segDw.push(b.halfWidth - a.halfWidth);
          segKindA.push(a.kind);
          segKindB.push(b.kind);
          if (a.z < minZ) minZ = a.z;
          if (b.z < minZ) minZ = b.z;
          if (a.z > maxZ) maxZ = a.z;
          if (b.z > maxZ) maxZ = b.z;
        }
      }

      const count = segAx.length;
      const cellSize = 32;
      const padZ = 180;
      const useBuckets = count > 140;
      let bucketMinZ = 0;
      let bucketCount = 0;
      let typedBuckets: Int32Array[] | null = null;

      if (useBuckets) {
        bucketMinZ = Math.floor((minZ - padZ) / cellSize) * cellSize;
        bucketCount = Math.max(1, Math.ceil((maxZ + padZ - bucketMinZ) / cellSize) + 1);
        const buckets: number[][] = new Array(bucketCount);
        for (let b = 0; b < bucketCount; b++) buckets[b] = [];

        for (let s = 0; s < count; s++) {
          const z0 = Math.min(segAz[s], segAz[s] + segVz[s]) - padZ;
          const z1 = Math.max(segAz[s], segAz[s] + segVz[s]) + padZ;
          const b0 = Math.max(0, Math.floor((z0 - bucketMinZ) / cellSize));
          const b1 = Math.min(bucketCount - 1, Math.floor((z1 - bucketMinZ) / cellSize));
          for (let b = b0; b <= b1; b++) {
            buckets[b].push(s);
          }
        }

        typedBuckets = new Array<Int32Array>(bucketCount);
        for (let b = 0; b < bucketCount; b++) {
          typedBuckets[b] = new Int32Array(buckets[b]);
        }
      }

      this._segIndex = {
        count,
        ax: new Float64Array(segAx),
        az: new Float64Array(segAz),
        vx: new Float64Array(segVx),
        vz: new Float64Array(segVz),
        invLenSq: new Float64Array(segInvLenSq),
        ay: new Float64Array(segAy),
        dy: new Float64Array(segDy),
        aw: new Float64Array(segAw),
        dw: new Float64Array(segDw),
        kindA: segKindA,
        kindB: segKindB,
        cellSize,
        bucketMinZ,
        bucketCount,
        buckets: typedBuckets,
      };
      return this._segIndex;
    }

    // Smoothly-blended closest-point & elevation sampler across all edges (zero bend seams)
    sampleSpine(x: number, z: number) {
      const idx = this._segIndex || this._buildSegmentIndex();
      let bestDistSq = Infinity;
      let bestY = 0;
      let bestW = 3.0;
      let bestKind = 'dirt';
      let wSum = 0;
      let ySum = 0;
      let widthSum = 0;

      const { ax, az, vx, vz, invLenSq, ay, dy, aw, dw, kindA, kindB, buckets } = idx;
      let bucket: Int32Array | null = null;
      if (buckets !== null) {
        const bIdx = Math.floor((z - idx.bucketMinZ) / idx.cellSize);
        if (bIdx >= 0 && bIdx < idx.bucketCount && buckets[bIdx].length > 0) {
          bucket = buckets[bIdx];
        }
      }
      const len = bucket !== null ? bucket.length : idx.count;

      for (let k = 0; k < len; k++) {
        const s = bucket !== null ? bucket[k] : k;
        const sax = ax[s];
        const saz = az[s];
        const svx = vx[s];
        const svz = vz[s];
        let t = ((x - sax) * svx + (z - saz) * svz) * invLenSq[s];
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const dx = x - (sax + svx * t);
        const dz = z - (saz + svz * t);
        const dSq = dx * dx + dz * dz;
        const d = Math.sqrt(dSq);
        const sy = ay[s] + dy[s] * t;
        const sw = aw[s] + dw[s] * t;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestY = sy;
          bestW = sw;
          bestKind = t < 0.5 ? kindA[s] : kindB[s];
        }
        const u = d + 1.2;
        const u2 = u * u;
        const w = 1 / (u2 * u2 * u2);
        wSum += w;
        ySum += sy * w;
        widthSum += sw * w;
      }

      return {
        dist: bestDistSq < Infinity ? Math.sqrt(bestDistSq) : Infinity,
        y: wSum > 0 ? ySum / wSum : bestY,
        width: wSum > 0 ? widthSum / wSum : bestW,
        kind: bestKind,
      };
    }

    // Signed distance to the carved playable region (<= 0 means inside a clearing or trail corridor)
    signedDistanceToPlayable(x: number, z: number, precomputedSpine: SpineSample | null = null) {
      const s = precomputedSpine || this.sampleSpine(x, z);
      let sdf = s.dist - s.width;
      for (let i = 0; i < this.nodeList.length; i++) {
        const n = this.nodeList[i];
        let nd;
        if (n.elliptical) {
          const norm = Math.hypot((x - n.x) / n.radiusX, (z - n.z) / n.radiusZ);
          nd = (norm - n.flatFrac) * Math.min(n.radiusX, n.radiusZ);
        } else {
          nd = Math.hypot(x - n.x, z - n.z) - n.flatRadius;
        }
        if (nd < sdf) sdf = nd;
      }
      return sdf;
    }

    // East-facing overlooks widen from a level lip. Slopes are lateral metres
    // per metre outwards, so extending the terrain cannot narrow the opening.
    addVista({ benchId, lipX, lipY, z, halfWidth, north, south, floor, feather = 12 }: VistaSpec) {
      this.vistas.push({ benchId, lipX, lipY, z, halfWidth, north, south, floor, feather });
      this._bounds = null;
    }

    vistaWeight(v: Vista, x: number, z: number) {
      const d = x - v.lipX;
      if (d <= -5) return 0;
      const width = v.halfWidth + Math.max(0, d) * (z < v.z ? v.north : v.south);
      return THREE.MathUtils.smoothstep(d, -5, -1) *
        (1 - THREE.MathUtils.smoothstep(Math.abs(z - v.z), width, width + v.feather));
    }

    isInVistaArc(x: number, z: number) {
      return this.vistas.some(v => this.vistaWeight(v, x, z) > 0);
    }

    // Compute terrain domain bounds automatically from graph nodes + edges + margin
    computeTerrainBounds(margin = 26) {
      if (this._bounds) return this._bounds;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const v of this.vistas) maxX = Math.max(maxX, v.lipX);

      for (const n of this.nodeList) {
        minX = Math.min(minX, n.x - n.radiusX);
        maxX = Math.max(maxX, n.x + n.radiusX);
        minZ = Math.min(minZ, n.z - n.radiusZ);
        maxZ = Math.max(maxZ, n.z + n.radiusZ);
      }
      for (const e of this.edgeList) {
        for (const p of e.waypoints) {
          minX = Math.min(minX, p.x - p.halfWidth);
          maxX = Math.max(maxX, p.x + p.halfWidth);
          minZ = Math.min(minZ, p.z - p.halfWidth);
          maxZ = Math.max(maxZ, p.z + p.halfWidth);
        }
      }

      this._bounds = {
        minX: minX - margin,
        maxX: maxX + margin,
        minZ: minZ - margin,
        maxZ: maxZ + margin,
      };
      return this._bounds;
    }

    // Carve-first continuous heightfield evaluation:
    // Playable nodes/edges are carved smoothly; everything outside rises into continuous cliff walls!
    getGroundHeight(x: number, z: number) {
      this._lastSpine = null;
      const b = this.computeTerrainBounds();
      if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) return null;

      // 1. Check exact flat clearing interiors first
      for (let i = 0; i < this.nodeList.length; i++) {
        const n = this.nodeList[i];
        if (n.elliptical) {
          const d = Math.hypot((x - n.x) / n.radiusX, (z - n.z) / n.radiusZ);
          if (d < n.flatFrac) return n.y;
        } else {
          const d = Math.hypot((x - n.x) * 0.9, (z - n.z) * 0.9);
          if (d < n.flatRadius) return n.y;
        }
      }

      // 2. Sample continuous trail spine
      const s = this.sampleSpine(x, z);
      this._lastSpine = s;
      let y = this.heightProfile ? this.heightProfile(x, z, s.y) : s.y;

      // 3. Natural wooded embankments + continuous enclosing cliff walls in the NEGATIVE SPACE of the graph!
      // Any new edge or node added to the graph automatically carves through these walls.
      const sdf = this.signedDistanceToPlayable(x, z, s);
      this._lastSdf = sdf;
      if (sdf > 0) {
        // Gentle wooded shoulder right beside the trail
        const bank = THREE.MathUtils.smoothstep(-z, 164, 178);
        const shoulderRise = Math.pow(Math.min(sdf, 14), 1.25) * (0.52 - bank * 0.36);
        const hillNoise =
          (Math.sin(x * 0.14 + 0.5) * Math.cos(z * 0.13 - 0.3) + 0.4) *
          1.35 *
          THREE.MathUtils.smoothstep(sdf, 0, 6);

        // Steep enclosing rock valley walls rise continuously past the wooded shoulder
        let cliffWall = 0;
        if (sdf > 6.5) {
          const wallDist = sdf - 6.5;
          const crag =
            1.0 +
            Math.sin(x * 0.19 + z * 0.15) * 0.08 +
            Math.cos(x * 0.31 - z * 0.27) * 0.05;
          // Smooth S-curve climb into tall enclosing canyon/ridge walls (reaches ~45-62m high cleanly!)
          cliffWall = Math.pow(Math.min(wallDist, 24), 1.48) * 0.52 * crag;
          // Extra screening height on the eastern ridge separating the lower woods from the mountain vista
          if (x > 16 && z > -136) {
            cliffWall += THREE.MathUtils.smoothstep(x, 16, 28) * THREE.MathUtils.smoothstep(z, -136, -120) * 26.0;
          }
        }
        y += shoulderRise + hillNoise + cliffWall;
      }

      // 4. Carve declared waterways
      for (let i = 0; i < this.waterways.length; i++) {
        const ww = this.waterways[i];
        if (ww.bedY === undefined && !ww.bedHeight) continue; // Preformed basin
        const wb = ww.bounds;
        if (wb && (x < wb.minX || x > wb.maxX || z < wb.minZ || z > wb.maxZ)) continue;
        const d = this._distanceToPolyline(ww.points, x, z);
        if (d < ww.outerWidth) {
          const blend = 1 - THREE.MathUtils.smoothstep(d, ww.innerWidth, ww.outerWidth);
          const bed = ww.bedHeight
            ? ww.bedHeight(x, z)
            : (ww.bedY ?? 0) + Math.sin(x * 0.34 + z * 0.29) * 0.13;
          y = THREE.MathUtils.lerp(y, bed, blend);
          if (ww.wadeDepth) y = Math.max(y, ww.waterLevel - ww.wadeDepth);
        }
      }

      // 5. Carve local trail dips/gullies
      for (let i = 0; i < this.cuts.length; i++) {
        const cut = this.cuts[i];
        const cd = Math.hypot((x - cut.x) / cut.rx, (z - cut.z) / cut.rz);
        if (cd < 1.8) {
          const cutT = 1 - THREE.MathUtils.smoothstep(cd, 0.55, 1.75);
          y -= cutT * cut.depth;
        }
      }

      // 6. Smoothly blend into node clearings
      for (let i = 0; i < this.nodeList.length; i++) {
        const n = this.nodeList[i];
        if (n.elliptical) {
          const d = Math.hypot((x - n.x) / n.radiusX, (z - n.z) / n.radiusZ);
          if (d < n.blendFrac) {
            const fade = THREE.MathUtils.smoothstep(d, n.flatFrac, n.blendFrac);
            y = THREE.MathUtils.lerp(n.y, y, fade);
          }
        } else {
          const d = Math.hypot((x - n.x) * 0.9, (z - n.z) * 0.9);
          if (d < n.blendRadius) {
            const fade = THREE.MathUtils.smoothstep(d, n.flatRadius, n.blendRadius);
            y = THREE.MathUtils.lerp(n.y, y, fade);
          }
        }
      }

      if (this.finishHeight) y = this.finishHeight(x,z,y);

      // Build the rim first so a single continuous blend removes every layer
      // of enclosure, including local ridges added by finishHeight.
      const edgeDist = Math.min(x - b.minX, b.maxX - x, z - b.minZ, b.maxZ - z);
      const rimT = 1 - THREE.MathUtils.smoothstep(edgeDist, 0, 10);
      if (rimT > 0) {
        const crag = 1.0 + 0.14 * Math.sin(x * 0.19 + z * 0.17) + 0.08 * Math.cos(z * 0.31 - x * 0.23);
        y += 26 * Math.pow(rimT, 1.45) * crag;
      }

      for (const v of this.vistas) {
        const weight = this.vistaWeight(v, x, z);
        if (!weight) continue;
        const d = x - v.lipX;
        // Never cut through a trail if later edits put it in the view.
        const drop = THREE.MathUtils.smoothstep(d, 0, 7) * THREE.MathUtils.smoothstep(sdf, 0, 4);
        // Roll the shoulders down to the lip before the steep descent.
        y = THREE.MathUtils.lerp(y, Math.min(y, v.lipY), weight * THREE.MathUtils.smoothstep(sdf, 0, 1));
        const folds = 5 * Math.sin(x * .13 + z * .09) + 3 * Math.cos(z * .21 - x * .06);
        y = THREE.MathUtils.lerp(y, v.floor + folds, weight * drop);
      }

      return y;
    }

    *_closedBasins(p: THREE.BufferAttribute, indices: ArrayLike<number>, columns: number, water: Waterway) {
      const {waterLevel: level, bounds: b} = water;
      const inside = (i: number) => !b || (p.getX(i)>=b.minX && p.getX(i)<=b.maxX &&
        p.getZ(i)>=b.minZ && p.getZ(i)<=b.maxZ);
      // The submerged portion of a triangle is convex. Its wet corners
      // therefore belong to one basin, even across a diagonal grid edge.
      const incident = new Map<number, number[]>();
      for (let f=0; f<indices.length; f+=3) {
        for (let k=f; k<f+3; k++) {
          const i = indices[k];
          if (p.getY(i)>=level || !inside(i)) continue;
          let list = incident.get(i);
          if (!list) { list = []; incident.set(i, list); }
          list.push(f);
        }
      }
      const seen = new Set<number>();
      for (const seed of incident.keys()) {
        if (seen.has(seed)) continue;
        const basin = [seed], faces = new Set<number>();
        seen.add(seed);
        let open = false, fed = false;
        for (const i of basin) {
          if (i<columns || i>=p.count-columns || i%columns===0 || i%columns===columns-1) open=true;
          if (!fed && this._distanceToPolyline(water.points,p.getX(i),p.getZ(i))<=water.outerWidth) fed=true;
          for (const f of incident.get(i) || []) {
            if (faces.has(f)) continue;
            faces.add(f);
            for (let k=f; k<f+3; k++) {
              const j=indices[k];
              if (p.getY(j)>=level || seen.has(j)) continue;
              if (!incident.has(j)) { open=true; continue; }
              seen.add(j);
              basin.push(j);
            }
          }
        }
        if (open || !fed) continue;
        yield {basin, faces};
      }
    }

    _clipWaterFace(p: THREE.BufferAttribute, indices: ArrayLike<number>, f: number, level: number, shores: [[number, number], [number, number]][]): [number, number][] {
      let crossing: [number, number] | undefined;
      // Clip at the exact bed/water intersection on each terrain edge.
      // Interpolate from the wet end on both faces to avoid cracks.
      const polygon: [number, number][] = [];
      for (let k=0;k<3;k++) {
        const a=indices[f+k], c=indices[f+(k+1)%3];
        const wet=p.getY(a)<level;
        if (wet) polygon.push([p.getX(a),p.getZ(a)]);
        if (wet===(p.getY(c)<level)) continue;
        const lo=wet?a:c, hi=wet?c:a;
        const t=(level-p.getY(lo))/(p.getY(hi)-p.getY(lo));
        polygon.push([THREE.MathUtils.lerp(p.getX(lo),p.getX(hi),t),
          THREE.MathUtils.lerp(p.getZ(lo),p.getZ(hi),t)]);
        const hit = polygon[polygon.length-1];
        if (crossing) shores.push([crossing,hit]);
        crossing = hit;
      }
      return polygon;
    }

    // Fill the final triangulated terrain, after every trail, cut and vista.
    // Bounds limit where water can originate and escape. They are never shores.
    buildWaterSurface(terrain: THREE.BufferGeometry, columns: number, wetVertices: Uint8Array | number[]) {
      const p = terrain.attributes.position as THREE.BufferAttribute;
      const indices = terrain.index!.array;
      const vertices: number[] = [], marsh: number[] = [];
      const cells = new Map<string, WaterCellPatch[]>();
      this.waterCells = cells;
      this.shorelines = [];

      for (const water of this.waterways) {
        const level = water.waterLevel;
        for (const {basin, faces} of this._closedBasins(p, indices, columns, water)) {
          for (const i of basin) wetVertices[i]=1;
          for (const f of faces) {
            const polygon = this._clipWaterFace(p, indices, f, level, this.shorelines);
            // Both the shader and the gameplay lookup use this same footprint.
            for (let j=1;j<polygon.length-1;j++) {
              for (const [x,z] of [polygon[0],polygon[j],polygon[j+1]]) {
                vertices.push(x,level,z);
                marsh.push(water.marsh ? 1 : 0);
              }
            }
            const xs=polygon.map(v=>v[0]), zs=polygon.map(v=>v[1]);
            const patch: WaterCellPatch = {polygon,water};
            for (let x=Math.floor(Math.min(...xs));x<=Math.max(...xs);x++) {
              for (let z=Math.floor(Math.min(...zs));z<=Math.max(...zs);z++) {
                const key=waterCellKey(x,z);
                let list = cells.get(key);
                if (!list) { list = []; cells.set(key, list); }
                list.push(patch);
              }
            }
          }
        }
      }
      const surface=new THREE.BufferGeometry();
      surface.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
      surface.setAttribute('marsh',new THREE.Float32BufferAttribute(marsh,1));
      return surface;
    }

    // The exact shoreline polylines include small islands and bank corners
    // that sampling only the centre or rim of a rock would miss.
    bankDistance(x: number, z: number) {
      let distance = Infinity;
      for (const segment of this.shorelines) {
        distance = Math.min(distance, this._distanceToPolyline(segment,x,z));
      }
      return distance;
    }

    // Sloping streams and shelves use the same triangles as their visible mesh.
    registerWaterSurface(geometry: THREE.BufferGeometry, kind: string) {
      const p = geometry.attributes.position as THREE.BufferAttribute, ids = geometry.index!.array;
      const flowCells = this.flowCells ?? (this.flowCells = new Map<string, WaterFlowSample[]>());
      for (let i=0;i<ids.length;i+=3) {
        const [a,b,c] = [ids[i],ids[i+1],ids[i+2]];
        const x=p.getX(a), z=p.getZ(a);
        const bx=p.getX(b)-x, bz=p.getZ(b)-z, cx=p.getX(c)-x, cz=p.getZ(c)-z;
        const det=bx*cz-bz*cx;
        if (Math.abs(det)<1e-8) continue;
        const sample: WaterFlowSample = Object.assign((px: number, pz: number) => {
          const u=((px-x)*cz-(pz-z)*cx)/det;
          const v=((pz-z)*bx-(px-x)*bz)/det;
          if (u<0 || v<0 || u+v>1) return null;
          return p.getY(a)*(1-u-v)+p.getY(b)*u+p.getY(c)*v;
        }, { kind });
        for (let ix=Math.floor(x+Math.min(0,bx,cx));ix<=x+Math.max(0,bx,cx);ix++) {
          for (let iz=Math.floor(z+Math.min(0,bz,cz));iz<=z+Math.max(0,bz,cz);iz++) {
            const key=waterCellKey(ix,iz);
            let list = flowCells.get(key);
            if (!list) { list = []; flowCells.set(key, list); }
            list.push(sample);
          }
        }
      }
    }

    getWaterLevel(x: number, z: number, groundY?: number | null, filter: string | null = null) {
      const flows=this.flowCells?.get(waterCellKey(x,z));
      if (flows) {
        // Use the highest matching surface at confluences.
        let top: number | null = null;
        for (const sample of flows) {
          if (filter && sample.kind === 'marsh') continue;
          const height=sample(x,z);
          if (height!==null && (groundY==null || height>groundY) && (top===null || height>top)) top=height;
        }
        if (top!==null) return top;
      }
      const patches=this.waterCells?.get(waterCellKey(x,z));
      if (!patches) return null;
      for (const {polygon,water} of patches) {
        if (filter && water.marsh) continue;
        if (groundY !== undefined && (groundY===null || groundY>=water.waterLevel-(water.marsh ? .06 : 0))) continue;
        // Upward-facing terrain triangles wind clockwise in the XZ plane.
        if (polygon.every(([ax,az],i)=>{
          const [bx,bz]=polygon[(i+1)%polygon.length];
          return (bx-ax)*(z-az)-(bz-az)*(x-ax)<=1e-8;
        })) return water.waterLevel;
      }
      return null;
    }

    isInsideClearing(x: number, z: number, pad = 0) {
      for (let i = 0; i < this.nodeList.length; i++) {
        const n = this.nodeList[i];
        if (n.elliptical) {
          const d = Math.hypot((x - n.x) / (n.radiusX + pad), (z - n.z) / (n.radiusZ + pad));
          if (d < 1.02) return true;
        } else {
          const r = (n.excludeFoliageRadius !== null ? n.excludeFoliageRadius : n.flatRadius + 0.7) + pad;
          if (Math.hypot(x - n.x, z - n.z) < r) return true;
        }
      }
      return false;
    }
  }

  // ===========================================================================
  // 3. WORLD BUILDER — Mandatory Mount API + Relative Placement
  // ===========================================================================
  // Assign each patch of a walkable plane to one mesh. Terrain takes
  // precedence, then caps in mount order. Work in world XZ so this also
  // handles rotated decks, chipped corners and partial overlaps.
  const contact = .003;
  const side = (a: XZ, b: XZ, p: XZ) => (b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x);

  function clipPolygon<T extends XZ>(poly: T[], distance: (p: T) => number): XZ[] {
    const result: XZ[] = [];
    let a = poly[poly.length-1], da = distance(a);
    for (const b of poly) {
      const db = distance(b);
      if ((da<0)!==(db<0)) {
        const t = da/(da-db);
        result.push({x:a.x+t*(b.x-a.x), z:a.z+t*(b.z-a.z)});
      }
      if (db>=0) result.push(b);
      a=b;
      da=db;
    }
    return result;
  }

  // The mask is convex and clockwise. Peel off the outside of each edge
  // in turn. Only the part inside every edge belongs to the earlier mesh.
  function subtractFace(poly: XZ[], mask: XZ[]): XZ[][] {
    const pieces: XZ[][] = [];
    let inside = poly;
    for (let i=0;i<mask.length;i++) {
      const a=mask[i], b=mask[(i+1)%mask.length];
      if (inside.every(p=>side(a,b,p)<=1e-10)) continue;
      if (inside.every(p=>side(a,b,p)>=-1e-10)) return [poly];
      pieces.push(clipPolygon(inside,p=>side(a,b,p)));
      inside=clipPolygon(inside,p=>-side(a,b,p));
    }
    return pieces;
  }

  interface WalkableCap { height: number; points: XZ[] }
  type FaceVertex = number | { ids: number[]; weights: number[] };

  class WalkableFaces {
    terrain: THREE.BufferGeometry;
    columns: number;
    caps: WalkableCap[];
    constructor(terrain: THREE.BufferGeometry, columns: number) {
      this.terrain = terrain;
      this.columns = columns;
      this.caps = [];
    }

    *masks(triangle: XZ[], height: number) {
      const xs=triangle.map(p=>p.x), zs=triangle.map(p=>p.z);
      const left=Math.min(...xs), right=Math.max(...xs);
      const near=Math.min(...zs), far=Math.max(...zs);
      // Two triangles per cell, split along the same diagonal as the drawn ground.
      const p=this.terrain.attributes.position as THREE.BufferAttribute;
      const w=this.columns-1, h=p.count/this.columns-1;
      const dx=w/(p.getX(w)-p.getX(0)), dz=h/(p.getZ(p.count-1)-p.getZ(0));
      const x0=Math.max(0,Math.floor((left-p.getX(0))*dx)-1);
      const x1=Math.min(w,Math.ceil((right-p.getX(0))*dx)+1);
      const z0=Math.max(0,Math.floor((near-p.getZ(0))*dz)-1);
      const z1=Math.min(h,Math.ceil((far-p.getZ(0))*dz)+1);
      for (let z=z0;z<z1;z++) for (let x=x0;x<x1;x++) {
        const a=z*(w+1)+x, b=a+w+1;
        for (const ids of [[a,b,a+1],[b,b+1,a+1]]) {
          if (ids.every(i=>p.getY(i)<height-contact)) continue;
          const bed=ids.map(i=>({x:p.getX(i),y:p.getY(i),z:p.getZ(i)}));
          const mask=clipPolygon(bed,v=>v.y-height+contact);
          if (mask.length>=3) yield mask;
        }
      }
      for (const cap of this.caps) {
        if (Math.abs(cap.height-height)>contact) continue;
        if (cap.points.some(p=>p.x>left) && cap.points.some(p=>p.x<right) &&
            cap.points.some(p=>p.z>near) && cap.points.some(p=>p.z<far)) yield cap.points;
      }
    }

    mount(group: THREE.Object3D, height: number) {
      group.updateMatrixWorld(true);
      group.traverse(obj=>{
        if (!(obj instanceof THREE.Mesh)) return;
        const mesh = obj;
        const geo=mesh.geometry, attrs=geo.attributes, pos=attrs.position as THREE.BufferAttribute;
        const indices=geo.index?.array;
        const count=indices ? indices.length : pos.count;
        const output: FaceVertex[][] = [];
        let changed=false;
        const point=(i: number)=>mesh.localToWorld(new THREE.Vector3(pos.getX(i),pos.getY(i),pos.getZ(i)));
        for (let f=0;f<count;f+=3) {
          const ids=indices ? [indices[f],indices[f+1],indices[f+2]] : [f,f+1,f+2];
          const tri=ids.map(point);
          const [a,b,c]=tri, area=side(a,b,c);
          if (area>=-1e-10 || tri.some(p=>Math.abs(p.y-height)>contact)) {
            output.push(ids);
            continue;
          }
          let pieces: XZ[][] = [tri];
          for (const mask of this.masks(tri,height)) {
            pieces=pieces.flatMap(poly=>subtractFace(poly,mask));
            if (!pieces.length) break;
          }
          this.caps.push({height,points:tri});
          if (pieces.length===1 && pieces[0]===tri) {
            output.push(ids);
            continue;
          }
          changed=true;
          for (const poly of pieces) for (let j=1;j+1<poly.length;j++) {
            if (side(poly[0],poly[j],poly[j+1])>=-1e-10) continue;
            output.push([poly[0],poly[j],poly[j+1]].map(p=>({
              ids, weights:[side(b,c,p)/area,side(c,a,p)/area,side(a,b,p)/area],
            })));
          }
        }
        if (!changed) return;
        // Interpolate every original attribute, including local position,
        // normals, UVs and vertex paint. Never mutate shared source buffers.
        const result=new THREE.BufferGeometry();
        for (const [name,attr] of Object.entries(attrs)) {
          const buf = attr as THREE.BufferAttribute;
          const values: number[] = [], n=buf.itemSize;
          for (const face of output) for (const v of face) for (let k=0;k<n;k++) {
            values.push(typeof v==='number' ? buf.array[v*n+k] :
              v.ids.reduce((sum,id: number,i)=>sum+v.weights[i]*buf.array[id*n+k],0));
          }
          result.setAttribute(name,new THREE.Float32BufferAttribute(values,n));
        }
        mesh.geometry=result;
      });
    }
  }

  interface BuilderWorldLike {
    graph?: LevelGraph;
    waterLevel?: number;
    landscape?: {
      clearance?: {
        overlapsFlow(x: number, y: number, z: number, hx: number, hy: number, hz: number): boolean;
        blocksPlant(x: number, z: number, radius: number): boolean;
      };
    };
    getWaterLevel?(x: number, z: number): number | null;
    getGrottoGroundHeight(x: number, z: number): number | null;
    getTerrainSurface?(x: number, z: number): string;
  }
  type BuilderPlatform = Platform & {
    mesh: THREE.Object3D;
    position: THREE.Vector3;
    support: { kind: string; bottomY: number };
    rotationY?: number;
    clearanceRadius?: number;
  };
  interface FootprintSpec {
    type?: 'circle' | 'box';
    radius?: number;
    halfW?: number;
    halfD?: number;
    rotY?: number;
  }
  interface MountGroundSpec {
    id?: string;
    x: number;
    z: number;
    rotY?: number;
    embed?: number;
    layer?: string;
    allowPlatforms?: boolean;
    conflictPolicy?: 'skip' | 'warn' | 'throw' | 'ignore';
    conflictLayers?: string[];
    conflictPadding?: number;
    ignoreId?: string;
    footprint?: FootprintSpec;
    strict?: boolean;
    maxSlope?: number;
    minAboveWater?: number;
    height?: number;
    solid?: boolean;
    foundation?: { extraDepth?: number; material: THREE.Material };
    freeze?: boolean;
    occluder?: boolean;
    register?: boolean;
    trackProp?: boolean;
    propType?: string;
  }
  interface MountExtrudedSpec {
    id?: string;
    type: 'cylinder' | 'box';
    x: number;
    z: number;
    topY: number;
    rotY?: number;
    radius?: number;
    outerRadius?: number;
    halfW?: number;
    halfD?: number;
    minDepth?: number;
    embed?: number;
    surface?: string;
    freeze?: boolean;
  }
  interface MountSpanSpec {
    id?: string;
    x?: number;
    z?: number;
    rotY?: number;
    depth?: number;
    topY?: number;
    fromXZ?: [number, number];
    toXZ?: [number, number];
    clearance?: number;
    width?: number;
    deckHeight?: number;
    cut?: { start: number; end: number };
    surface?: string;
    freeze?: boolean;
  }
  interface MountOnPlatformSpec {
    id?: string;
    localX?: number;
    localZ?: number;
    offsetY?: number;
    margin?: number;
    rotY?: number;
    footprint?: FootprintSpec;
    height?: number;
    layer?: string;
    solid?: boolean;
    freeze?: boolean;
    trackProp?: boolean;
    propType?: string;
  }
  interface MountAirSpec {
    x?: number;
    y?: number;
    z?: number;
    rotY?: number;
    freeze?: boolean;
  }

  class WorldBuilder {
    scene: THREE.Scene;
    world: BuilderWorldLike;
    registry: SpatialRegistry;
    platforms: BuilderPlatform[];
    masses: THREE.Object3D[];
    placedProps: { type: string; pos: THREE.Vector3; platform: Platform | null; grounded: boolean; solid: boolean }[];
    cameraOccluders: THREE.Object3D[];
    staticRoots: THREE.Object3D[];
    mountCount: { ground: number; extrude: number; span: number; attach: number; air: number };
    walkableFaces!: WalkableFaces;

    constructor(scene: THREE.Scene, world: BuilderWorldLike, opts: { cellSize?: number } = {}) {
      this.scene = scene;
      this.world = world;
      this.registry = new SpatialRegistry(opts.cellSize || 10);
      this.platforms = [];
      this.masses = []; // Rock and timber masses. Each is solid as drawn.
      this.placedProps = [];
      this.cameraOccluders = [];
      this.staticRoots = [];
      this.mountCount = { ground: 0, extrude: 0, span: 0, attach: 0, air: 0 };
    }

    get wallColliders() {
      return this.registry.wallColliders;
    }

    // Flow takes precedence over rigid placements. Resolve the envelope
    // before constructing any meshes, supports, colliders or attachments.
    _inFlow(x: number, z: number, base: number, top: number, halfW: number, halfD: number, yaw = 0) {
      const field = this.world.landscape?.clearance;
      if (!field) return false;
      const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
      return field.overlapsFlow(x,(base+top)/2,z,c*halfW+s*halfD,(top-base)/2,s*halfW+c*halfD);
    }

    // Sample min/max/center elevation across a 2D footprint (circle or oriented box)
    sampleFootprintElevation(x: number, z: number, footprint: FootprintSpec = {}, allowPlatforms = true) {
      const P = window.QuietAscent.Placement;
      const plats = allowPlatforms ? this.platforms : null;
      const center = P.surfaceAt(this.world, plats, x, z);
      if (!center) return null;

      let minY = center.y;
      let maxY = center.y;
      const samplePts: [number, number][] = [];

      if (footprint.type === 'box' && footprint.halfW && footprint.halfD) {
        const cos = Math.cos(footprint.rotY || 0);
        const sin = Math.sin(footprint.rotY || 0);
        const hw = footprint.halfW;
        const hd = footprint.halfD;
        const corners = [
          [-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd],
          [0, -hd], [0, hd], [-hw, 0], [hw, 0],
        ];
        for (const [lx, lz] of corners) {
          samplePts.push([x + lx * cos + lz * sin, z - lx * sin + lz * cos]);
        }
      } else {
        const r = footprint.radius || 0.45;
        if (r > 0.05) {
          samplePts.push([x + r, z], [x - r, z], [x, z + r], [x, z - r]);
        }
      }

      for (let i = 0; i < samplePts.length; i++) {
        const s = P.surfaceAt(this.world, plats, samplePts[i][0], samplePts[i][1]);
        if (!s) continue;
        if (s.y < minY) minY = s.y;
        if (s.y > maxY) maxY = s.y;
      }

      return {
        centerY: center.y,
        minY,
        maxY,
        surface: center.surface,
        kind: center.kind,
        platform: center.platform,
      };
    }

    // -------------------------------------------------------------------------
    // MOUNT 1: GROUND (takes ONLY x, z — never a raw Y!)
    // Automatically seats at minY - embed, optionally adds conforming foundation skirt,
    // checks spatial conflicts, and registers unified footprint + collider.
    // -------------------------------------------------------------------------
    mountGround(object3D: THREE.Object3D, spec: MountGroundSpec) {
      const P = window.QuietAscent.Placement;
      const x = spec.x;
      const z = spec.z;
      const rotY = spec.rotY || 0;
      const embed = spec.embed !== undefined ? spec.embed : 0.04;
      const layer = spec.layer || 'prop';
      const allowPlatforms = spec.allowPlatforms !== false;
      const conflictPolicy = spec.conflictPolicy || (layer === 'foliage' ? 'skip' : 'warn');
      const fpSpec: FootprintSpec = spec.footprint || { type: 'circle', radius: 0.4 };

      const elev = this.sampleFootprintElevation(x, z, { ...fpSpec, rotY }, allowPlatforms);
      if (!elev) {
        if (spec.strict) throw new Error(`WorldBuilder.mountGround("${spec.id || layer}"): no surface at (${x}, ${z})`);
        return null;
      }

      if (spec.maxSlope !== undefined && elev.kind === 'terrain') {
        const slope = P.estimateTerrainSlope(this.world, x, z, Math.max(1.0, fpSpec.radius || 1.0));
        if (slope > spec.maxSlope) {
          if (spec.strict) throw new Error(`WorldBuilder.mountGround("${spec.id || layer}"): slope ${slope.toFixed(2)} > ${spec.maxSlope}`);
          return null;
        }
      }

      if (spec.minAboveWater !== undefined && this.world.waterLevel !== undefined) {
        const wl = this.world.getWaterLevel ? this.world.getWaterLevel(x, z) : null;
        const refWater = wl !== null ? wl : this.world.waterLevel;
        if (elev.minY < refWater + spec.minAboveWater) {
          if (spec.strict) throw new Error(`WorldBuilder.mountGround("${spec.id || layer}"): underwater at (${x}, ${z})`);
          return null;
        }
      }

      // If foundation skirt is enabled, seat the object at centerY (level) and extrude skirt down to minY - embed!
      // Otherwise seat at minY - embed so no downhill corner can ever hover.
      const hasFoundation = Boolean(spec.foundation);
      const seatY = hasFoundation ? elev.centerY : elev.minY - embed;

      const footprint: SpatialFootprint = {
        id: spec.id || `${layer}-${this.registry.entries.length}`,
        layer,
        type: fpSpec.type || 'circle',
        cx: x,
        cz: z,
        radius: fpSpec.radius,
        halfW: fpSpec.halfW,
        halfD: fpSpec.halfD,
        rotY,
        minY: elev.minY - 1.0,
        maxY: seatY + (spec.height || 3.0),
        solid: spec.solid !== false,
      };

      if (this._inFlow(x,z,footprint.minY!,footprint.maxY!,
          fpSpec.halfW ?? fpSpec.radius ?? 0.4,fpSpec.halfD ?? fpSpec.radius ?? 0.4,rotY)) return null;

      const conflictLayers = spec.conflictLayers !== undefined ? spec.conflictLayers : DEFAULT_CONFLICTS[layer] || [];
      if (conflictLayers.length > 0 && conflictPolicy !== 'ignore') {
        const hits = this.registry.findConflicts(footprint, conflictLayers, {
          padding: spec.conflictPadding || 0,
          ignoreId: spec.ignoreId,
        });
        if (hits.length > 0) {
          if (conflictPolicy === 'skip') return null;
          if (conflictPolicy === 'throw') {
            throw new Error(
              `WorldBuilder.mountGround("${footprint.id}") overlaps [${hits.map((h) => h.id).join(', ')}] at (${x.toFixed(2)}, ${z.toFixed(2)})`
            );
          }
        }
      }

      object3D.position.set(x, seatY, z);
      object3D.rotation.y = rotY;

      // Auto-conforming foundation skirt so rigid structures on sloped terrain NEVER float!
      if (spec.foundation) {
        const drop = Math.max(0, seatY - elev.minY) + (spec.foundation.extraDepth || 0.45);
        if (drop > 0.05) {
          const fMat = spec.foundation.material;
          if (fpSpec.type === 'box' && fpSpec.halfW && fpSpec.halfD) {
            const skirt = new THREE.Mesh(
              new THREE.BoxGeometry(fpSpec.halfW * 2, drop, fpSpec.halfD * 2),
              fMat
            );
            skirt.position.y = -drop / 2 + 0.04;
            skirt.castShadow = true;
            skirt.receiveShadow = true;
            object3D.add(skirt);
          } else {
            const r = fpSpec.radius || 1.0;
            const skirt = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, drop, 10), fMat);
            skirt.position.y = -drop / 2 + 0.04;
            skirt.castShadow = true;
            skirt.receiveShadow = true;
            object3D.add(skirt);
          }
        }
      }

      this.scene.add(object3D);
      if (spec.freeze !== false) this.staticRoots.push(object3D);
      if (spec.occluder) this.cameraOccluders.push(object3D);

      if (spec.register !== false) {
        this.registry.register(footprint);
      }

      if (spec.trackProp) {
        this.placedProps.push({
          type: spec.propType || layer,
          pos: new THREE.Vector3(x, seatY, z),
          platform: elev.platform,
          grounded: true,
          solid: spec.solid !== false,
        });
      }

      this.mountCount.ground++;
      return { object: object3D, pos: object3D.position.clone(), elev, footprint };
    }

    setTerrain(geometry: THREE.BufferGeometry, columns: number) {
      this.walkableFaces = new WalkableFaces(geometry, columns);
    }

    _mountPlatform(group: THREE.Object3D, x: number, topY: number, z: number, rotY: number, spec: { freeze?: boolean }) {
      group.position.set(x, topY, z);
      group.rotation.y = rotY;
      this.walkableFaces.mount(group, topY);
      this.scene.add(group);
      if (spec.freeze !== false) this.staticRoots.push(group);
    }

    // -------------------------------------------------------------------------
    // MOUNT 2: EXTRUDED (stepping stones, terraces, stumps — always extruded to bedrock!)
    // -------------------------------------------------------------------------
    mountExtruded(buildFn: (height: number) => THREE.Object3D, spec: MountExtrudedSpec) {
      const P = window.QuietAscent.Placement;
      const x = spec.x;
      const z = spec.z;
      const topY = spec.topY;
      const rotY = spec.rotY || 0;
      const fpRadius =
        spec.type === 'cylinder'
          ? (spec.radius || 1)
          : Math.hypot(spec.halfW || 1, spec.halfD || 1);

      const resolvedHeight = P.computeBedrockDepth(this.world, x, z, topY, {
        footprintRadius: fpRadius,
        minDepth: spec.minDepth !== undefined ? spec.minDepth : 1.2,
        embed: spec.embed !== undefined ? spec.embed : 1.4,
      });

      const radius = spec.outerRadius ?? spec.radius ?? 1;
      if (this._inFlow(x,z,topY-resolvedHeight,topY,spec.halfW ?? radius,spec.halfD ?? radius,rotY)) return null;
      const group = buildFn(resolvedHeight);
      this._mountPlatform(group, x, topY, z, rotY, spec);
      this.masses.push(group);

      const plat: BuilderPlatform =
        spec.type === 'cylinder'
          ? {
              type: 'cylinder',
              mesh: group,
              position: new THREE.Vector3(x, topY, z),
              radius: spec.radius || 1,
              topY,
              height: resolvedHeight,
              surface: spec.surface || 'stone',
              support: { kind: 'bedrock', bottomY: topY - resolvedHeight },
            }
          : {
              type: 'box',
              mesh: group,
              position: new THREE.Vector3(x, topY, z),
              halfW: spec.halfW || 1,
              halfD: spec.halfD || 1,
              rotationY: rotY,
              topY,
              height: resolvedHeight,
              surface: spec.surface || 'stone',
              support: { kind: 'bedrock', bottomY: topY - resolvedHeight },
            };

      this.platforms.push(plat);
      this.registry.register({
        id: spec.id || `platform-${this.platforms.length}`,
        layer: 'platform',
        type: spec.type === 'cylinder' ? 'circle' : 'box',
        cx: x,
        cz: z,
        radius: spec.radius,
        halfW: spec.halfW,
        halfD: spec.halfD,
        rotY,
        minY: topY - resolvedHeight,
        maxY: topY,
        solid: false, // Platform side-walls are handled by main.js _platGrid
      });

      this.mountCount.extrude++;
      return plat;
    }

    // -------------------------------------------------------------------------
    // MOUNT 3: SPAN (bridges, walkways, log crossings — auto-grounded pilings to bedrock!)
    // -------------------------------------------------------------------------
    mountSpan(
      buildFn: (dims: { width: number; height: number; depth: number; rotY: number; x: number; topY: number; z: number }) => THREE.Object3D,
      spec: MountSpanSpec,
      addSupportsFn?: (plat: BuilderPlatform) => void
    ) {
      let x = spec.x ?? 0;
      let z = spec.z ?? 0;
      let rotY = spec.rotY || 0;
      let depth = spec.depth ?? 0;
      let topY = spec.topY;

      if (spec.fromXZ && spec.toXZ) {
        const [x0, z0] = spec.fromXZ;
        const [x1, z1] = spec.toXZ;
        x = (x0 + x1) * 0.5;
        z = (z0 + z1) * 0.5;
        depth = Math.hypot(x1 - x0, z1 - z0);
        rotY = Math.atan2(x1 - x0, z1 - z0);
        if (topY === undefined) {
          const y0 = this.world.getGrottoGroundHeight(x0, z0);
          const y1 = this.world.getGrottoGroundHeight(x1, z1);
          topY = Math.max(y0 !== null ? y0 : 0, y1 !== null ? y1 : 0) + (spec.clearance || 0.15);
        }
      }
      const resolvedTopY = topY ?? 0;

      const width = spec.width || 3.0;
      const deckHeight = spec.deckHeight || 0.42;
      const halfD = depth/2 + (spec.cut ? width/2*Math.max(Math.abs(spec.cut.start),Math.abs(spec.cut.end)) : 0);
      if (this._inFlow(x,z,resolvedTopY-deckHeight,resolvedTopY+.5,width/2,halfD,rotY)) return null;
      const group = buildFn({ width, height: deckHeight, depth, rotY, x, topY: resolvedTopY, z });
      this._mountPlatform(group, x, resolvedTopY, z, rotY, spec);

      const plat: BuilderPlatform = {
        type: 'box',
        mesh: group,
        position: new THREE.Vector3(x, resolvedTopY, z),
        halfW: width / 2,
        cut: spec.cut,
        halfD: depth / 2,
        rotationY: rotY,
        topY: resolvedTopY,
        height: deckHeight,
        surface: spec.surface || 'wood',
        support: { kind: 'span', bottomY: resolvedTopY - deckHeight },
      };

      this.platforms.push(plat);
      if (addSupportsFn) {
        addSupportsFn(plat);
      }

      this.registry.register({
        id: spec.id || `span-${this.platforms.length}`,
        layer: 'platform',
        type: 'box',
        cx: x,
        cz: z,
        halfW: width / 2,
        halfD,
        rotY,
        minY: plat.support.bottomY,
        maxY: resolvedTopY + 0.5,
        solid: false,
      });

      this.mountCount.span++;
      return plat;
    }

    // -------------------------------------------------------------------------
    // MOUNT 4: ATTACH TO PLATFORM (derived Y from parent platform, clamped inside bounds)
    // -------------------------------------------------------------------------
    mountOnPlatform(object3D: THREE.Object3D, platform: BuilderPlatform | null, spec: MountOnPlatformSpec) {
      const P = window.QuietAscent.Placement;
      if (!platform) return null;
      const pos = P.pointOnPlatform(platform, spec);
      const rotY = spec.rotY !== undefined ? spec.rotY : platform.rotationY || 0;
      const fp: FootprintSpec = spec.footprint || {radius:.4};
      if (this._inFlow(pos.x,pos.z,pos.y,pos.y+(spec.height || 2),fp.halfW ?? fp.radius ?? .4,fp.halfD ?? fp.radius ?? .4,rotY)) return null;
      object3D.position.copy(pos);
      object3D.rotation.y = rotY;
      this.scene.add(object3D);
      if (spec.freeze !== false) this.staticRoots.push(object3D);

      const isSolid = spec.solid !== false;
      if (isSolid && !spec.footprint) {
        throw new Error(
          `WorldBuilder.mountOnPlatform("${spec.id || spec.layer || 'prop'}"): solid objects require a footprint (or pass solid: false explicitly)`
        );
      }
      if (spec.footprint) {
        this.registry.register({
          id: spec.id || `attached-${this.registry.entries.length}`,
          layer: spec.layer || 'prop',
          type: spec.footprint.type || 'circle',
          cx: pos.x,
          cz: pos.z,
          radius: spec.footprint.radius,
          halfW: spec.footprint.halfW,
          halfD: spec.footprint.halfD,
          rotY,
          minY: pos.y,
          maxY: pos.y + (spec.height || 2.0),
          solid: isSolid,
        });
      }

      if (spec.trackProp) {
        this.placedProps.push({
          type: spec.propType || spec.layer || 'prop',
          pos: pos.clone(),
          platform,
          grounded: true,
          solid: isSolid,
        });
      }

      this.mountCount.attach++;
      return { object: object3D, pos };
    }

    // -------------------------------------------------------------------------
    // MOUNT 5: AIR (visual-only atmospheric layer — cannot register colliders!)
    // -------------------------------------------------------------------------
    mountAir(object3D: THREE.Object3D, spec: MountAirSpec = {}) {
      if (spec.x !== undefined) object3D.position.set(spec.x, spec.y || 0, spec.z || 0);
      if (spec.rotY !== undefined) object3D.rotation.y = spec.rotY;
      this.scene.add(object3D);
      if (spec.freeze) this.staticRoots.push(object3D);
      this.mountCount.air++;
      return object3D;
    }

    // =========================================================================
    // TOPOLOGICAL / RELATIVE PLACEMENT HELPERS (Step 3)
    // Agents place props relative to named Edges & Nodes instead of raw (x, z)!
    // =========================================================================
    placeOnEdge<T>(
      edgeId: string,
      spec: { t?: number; lateralMeters?: number; lateral?: number; yawOffset?: number },
      callback: (ctx: { x: number; z: number; y: number; yaw: number; halfWidth: number; tangentX: number; tangentZ: number; rightX: number; rightZ: number }) => T
    ) {
      const graph = this.world.graph;
      if (!graph) throw new Error('WorldBuilder.placeOnEdge requires world.graph');
      const s = graph.sampleEdge(edgeId, spec.t !== undefined ? spec.t : 0.5);
      const latMeters =
        spec.lateralMeters !== undefined
          ? spec.lateralMeters
          : (spec.lateral || 0) * s.halfWidth;
      const x = s.x + s.rightX * latMeters;
      const z = s.z + s.rightZ * latMeters;
      const yaw = s.yaw + (spec.yawOffset || 0);
      return callback({
        x,
        z,
        y: s.y,
        yaw,
        halfWidth: s.halfWidth,
        tangentX: s.tangentX,
        tangentZ: s.tangentZ,
        rightX: s.rightX,
        rightZ: s.rightZ,
      });
    }

    placeInNode<T>(
      nodeId: string,
      spec: { angle?: number; rFrac?: number; dist?: number; rotY?: number; yawMode?: 'inward' | 'outward'; yawOffset?: number },
      callback: (ctx: { x: number; z: number; y: number; yaw: number; node: GraphNode }) => T
    ) {
      const graph = this.world.graph;
      if (!graph) throw new Error('WorldBuilder.placeInNode requires world.graph');
      const node = graph.getNode(nodeId);
      const angle = spec.angle || 0;
      const rFrac = spec.rFrac !== undefined ? spec.rFrac : 0;
      const rx = spec.dist !== undefined ? spec.dist : node.radiusX * rFrac;
      const rz = spec.dist !== undefined ? spec.dist : node.radiusZ * rFrac;
      const x = node.x + Math.cos(angle) * rx;
      const z = node.z + Math.sin(angle) * rz;
      // Default yaw faces inward toward the clearing center if yawMode === 'inward'
      let yaw = spec.rotY || 0;
      if (spec.yawMode === 'inward') {
        yaw = Math.atan2(node.x - x, node.z - z) + (spec.yawOffset || 0);
      } else if (spec.yawMode === 'outward') {
        yaw = Math.atan2(x - node.x, z - node.z) + (spec.yawOffset || 0);
      }
      return callback({ x, z, y: node.y, yaw, node });
    }

    // Reserve a clearing/trail region in the spatial registry if needed
    isBlockedForFoliage(x: number, z: number, radius: number) {
      const field = this.world.landscape?.clearance;
      if (field && field.blocksPlant(x,z,radius)) return true;
      const hits = this.registry.findConflicts(
        { type: 'circle', cx: x, cz: z, radius },
        ['structure', 'platform', 'prop']
      );
      return hits.length > 0;
    }

    freezeStaticRoots() {
      for (let i = 0; i < this.staticRoots.length; i++) {
        const root = this.staticRoots[i];
        root.updateMatrixWorld(true);
        root.traverse((obj) => {
          obj.matrixAutoUpdate = false;
        });
      }
    }
  }

  return { SpatialRegistry, LevelGraph, WorldBuilder };
}
Object.assign(window.QuietAscent, createBuilderModule());

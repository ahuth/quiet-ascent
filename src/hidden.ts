// Leaves out what can't be seen: whatever the land stands in front of, and whatever has shrunk to
// a few pixels. The two valleys are one country with no loading between them, so from either one
// most of the other is behind a ridge.
function createHiddenModule(QA: Window['QuietAscent']) {
  const NEAR = 120;      // Metres. Closer than this everything is drawn, so nothing can be seen to appear.
  const SPECK = .0035;   // Radius over distance: about four pixels across.
  const BLOCK = 8, SLACK = 2, EACH_FRAME = 120, UNSEEN = 2, SEEN = 1; // The last two are layer masks.

  type Eye = import('three').Vector3;
  type Thing = {
    o: import('three').Mesh;
    x: number; y: number; z: number; r: number;
    x0: number; x1: number; z0: number; z1: number; top: number;
  };
  interface Survey {
    computeTerrainBounds(): { minX: number, minZ: number, cell: number };
    grid: Pick<import('./types').BakedWorldData['terrain'], 'cols' | 'rows' | 'h'>;
  }
  class Hidden {
    x: number; z: number; size: number; w: number; d: number;
    low: Float32Array;
    things: Thing[];
    next: number;
    eye: Eye;
    _stale: number;
    constructor(scene: import('three').Scene, graph: Survey, moving: Iterable<import('three').Object3D>) {
      const b = graph.computeTerrainBounds(), { cols, rows, h } = graph.grid, k = Math.max(1, Math.round(BLOCK / b.cell));
      this.x = b.minX; this.z = b.minZ; this.size = k * b.cell;
      this.w = Math.ceil((cols - 1) / k); this.d = Math.ceil((rows - 1) / k);
      // The lowest ground in each block, so that the land here hides only what the real land hides.
      this.low = new Float32Array(this.w * this.d).fill(Infinity);
      for (let j = 0; j < this.d; j++) for (let i = 0; i < this.w; i++) {
        let low = Infinity;
        for (let v = j * k; v <= Math.min(rows - 1, (j + 1) * k); v++) for (let u = i * k; u <= Math.min(cols - 1, (i + 1) * k); u++) low = Math.min(low, h[v * cols + u]);
        this.low[j * this.w + i] = low - SLACK;
      }
      this.things = []; this.next = 0; this.eye = new THREE.Vector3(1e9, 0, 0); this._stale = 0;
      const skip = new Set(moving), box = new THREE.Box3(), ball = new THREE.Sphere();
      const gather = (o: import('three').Object3D) => {
        if (skip.has(o)) return;
        if (o instanceof THREE.Mesh && o.frustumCulled && !(o instanceof THREE.InstancedMesh)) {
          const g: import('three').BufferGeometry = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
          if (!g.boundingSphere) throw new Error('Missing mesh bounds');
          ball.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
          if (g instanceof THREE.InstancedBufferGeometry) ball.getBoundingBox(box); // Its own box is of one plant.
          else { if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingBox) throw new Error('Missing mesh bounds'); box.copy(g.boundingBox).applyMatrix4(o.matrixWorld); }
          if (ball.radius < 150) this.things.push({ o, x: ball.center.x, y: ball.center.y, z: ball.center.z, r: ball.radius, x0: box.min.x, x1: box.max.x, z0: box.min.z, z1: box.max.z, top: box.max.y + 1 });
        }
        o.children.forEach(gather);
      };
      gather(scene);
    }

    update(eye: Eye, all = false) {
      const { things } = this;
      if (!things.length) return;
      const moved2 = this.eye.distanceToSquared(eye);
      // Carried somewhere else, or a picture that has to be right at once
      if (moved2 > 400) all = true;
      if (all) {
        this.eye.copy(eye);
        this._stale = 0;
        for (let i = 0; i < things.length; i++) things[i].o.layers.mask = this.sees(eye, things[i]) ? SEEN : UNSEEN;
        return;
      }
      if (moved2 > 0.04) { this.eye.copy(eye); this._stale = things.length; }
      if (this._stale <= 0) return;
      const n = Math.min(this._stale, EACH_FRAME);
      for (let i = 0; i < n; i++) {
        this.next = (this.next + 1) % things.length;
        const t = things[this.next]; t.o.layers.mask = this.sees(this.eye, t) ? SEEN : UNSEEN;
      }
      this._stale -= n;
    }

    sees(eye: Eye, t: Thing) {
      const far = Math.hypot(t.x - eye.x, t.y - eye.y, t.z - eye.z);
      if (far - t.r < NEAR) return true;
      if (t.r < SPECK * far) return false;
      const n = t.r > 20 ? 4 : t.r > 6 ? 2 : 1;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) if (this.clear(eye, t.x0 + (t.x1 - t.x0) * i / n, t.top, t.z0 + (t.z1 - t.z0) * j / n)) return true;
      return false;
    }

    clear(eye: Eye, x: number, y: number, z: number) {
      const dx = x - eye.x, dz = z - eye.z, { size, w, d, low } = this, steps = Math.ceil(Math.hypot(dx, dz) / (size * .75));
      for (let s = 2; s < steps - 2; s++) {
        const f = s / steps, i = Math.floor((eye.x + dx * f - this.x) / size), j = Math.floor((eye.z + dz * f - this.z) / size);
        if (i >= 0 && j >= 0 && i < w && j < d && low[j * w + i] > eye.y + (y - eye.y) * f) return false;
      }
      return true;
    }
  }
  return Hidden;
}
window.QuietAscent.Hidden = createHiddenModule(window.QuietAscent);

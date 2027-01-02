// Two surfaces in one plane flicker, because each frame a different one is in front. So no two boxes that look
// different may share one: `settle` goes through everything that was built, biggest first, and where a face would
// lie in the same plane as one already there it stands a hair further out. Trim ends up proud of its wall.
window.QuietAscent = window.QuietAscent || {};
(function (QA) {
  const PROUD = .004;  // Enough for the depth buffer to tell apart from a hundred metres off
  const CLOSE = .003;  // Nearer than this is the same plane
  const MARGIN = .012; // Faces this near to overlapping count, since their neighbours may move out too
  const CELL = 1.5;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  class Faces {
    [key: string]: any;
    constructor() { this.boxes = []; }
    // A box about its middle, turned the way a mesh is with its rotation in the order YXZ. `look` is what it looks like.
    box(x, y, z, w, h, d, yaw, tilt, roll, look, mesh = null) {
      const c = Math.cos(yaw), s = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(roll), sr = Math.sin(roll);
      const axes = [[c * cr + s * st * sr, ct * sr, -s * cr + c * st * sr], [-c * sr + s * st * cr, ct * cr, s * sr + c * st * cr], [s * ct, -st, c * ct]];
      this.boxes.push({ at: [x, y, z], axes, half: [w / 2, h / 2, d / 2], out: [0, 0, 0, 0, 0, 0], look, mesh });
    }

    static face(box, i) {
      const a = i >> 1, side = i & 1 ? -1 : 1, n = box.axes[a].map(v => v * side), j = (a + 1) % 3, k = (a + 2) % 3;
      const at = box.at.map((v, q) => v + n[q] * box.half[a]);
      return { box, i, n, at, u: box.axes[j], v: box.axes[k], hu: box.half[j], hv: box.half[k], plane: dot(n, at) };
    }
    // Whether two faces that look the same way would overlap if they were in the same plane
    static overlap(f, g) {
      const d = g.at.map((v, q) => v - f.at[q]);
      for (const axis of [f.u, f.v, g.u, g.v]) {
        const reach = f.hu * Math.abs(dot(f.u, axis)) + f.hv * Math.abs(dot(f.v, axis)) + g.hu * Math.abs(dot(g.u, axis)) + g.hv * Math.abs(dot(g.v, axis));
        if (Math.abs(dot(d, axis)) > reach + MARGIN) return false;
      }
      return true;
    }
    static cells(f) {
      const keys = [], lo = [], hi = [];
      for (let q = 0; q < 3; q++) { const r = f.hu * Math.abs(f.u[q]) + f.hv * Math.abs(f.v[q]) + .05; lo[q] = Math.floor((f.at[q] - r) / CELL); hi[q] = Math.floor((f.at[q] + r) / CELL); }
      for (let a = lo[0]; a <= hi[0]; a++) for (let b = lo[1]; b <= hi[1]; b++) for (let c = lo[2]; c <= hi[2]; c++) keys.push(a + ',' + b + ',' + c);
      return keys;
    }

    settle() {
      const cells = new Map(), bulk = b => b.half[0] * b.half[1] * b.half[2];
      for (const box of this.boxes.sort((a, b) => bulk(b) - bulk(a))) for (let i = 0; i < 6; i++) {
        const f = Faces.face(box, i), keys = Faces.cells(f), taken = [];
        for (const key of keys) for (const g of cells.get(key) || []) {
          if (g.box !== box && g.box.look !== box.look && dot(f.n, g.n) > .9995 && !taken.includes(g) && Math.abs(dot(f.n, g.at) + g.box.out[g.i] - f.plane) < .05 && Faces.overlap(f, g)) taken.push(g);
        }
        // Out, past every one of them it would be level with
        const levels = taken.map(g => dot(f.n, g.at) + g.box.out[g.i]).sort((a, b) => a - b);
        let out = 0;
        for (const level of levels) if (Math.abs(f.plane + out - level) < CLOSE) out = level - f.plane + PROUD;
        box.out[i] = out;
        for (const key of keys) { if (!cells.has(key)) cells.set(key, []); cells.get(key).push(f); }
      }
      for (const { mesh, out } of this.boxes) if (mesh && out.some(Boolean)) {
        const p = mesh.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) p.setXYZ(i, ...[p.getX(i), p.getY(i), p.getZ(i)].map((v, a) => v > 0 ? v + out[a * 2] : v < 0 ? v - out[a * 2 + 1] : 0));
      }
    }
  }

  QA.Faces = Faces;
})(window.QuietAscent);

// What stops Ada. Everything that is built reports the shape it is drawn with, and is solid unless whoever
// makes it says otherwise. Once the level is finished, `settle` keeps the parts that stand in somebody's way:
// more than a step high, lower than her head, and not already taken care of by a floor, a wall or something bigger.
function createSolids(QA: Window["QuietAscent"]) {
  const STEP = .36, HEAD = 1.3; // Metres above whatever she is standing on
  const SLACK = .15;            // How far a thing may stick out of something bigger and still be part of it
  const SLIGHT = .04;           // Rope, wire and twigs thinner than this give way
  const FINE = .35;             // A leaning thing is taken in lengths that rise about this much

  type Point = { x: number, y: number, z: number };
  type Shape = { type: 'cylinder', radius: number } |
    { type: 'box', halfW: number, halfD: number, rotY: number, _c?: number, _s?: number };
  type Wall = Shape & { id?: string, cx: number, cz: number, minY: number, maxY: number };
  interface Ground {
    getGrottoGroundHeight(x: number, z: number): number | null;
    getHazardWaterLevel(x: number, z: number): number | null;
  }

  class Solids {
    parts: Wall[] = [];
    kept: Wall[] = [];
    _add(part: Wall) { this.parts.push(part); }

    // A box about its middle, turned the way a mesh is with its rotation in the order YXZ.
    box(x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0, tilt = 0, roll = 0) {
      const ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(roll), sr = Math.sin(roll), c = Math.cos(yaw), s = Math.sin(yaw);
      const cut = (size: number, lean: number) => Math.max(1, Math.ceil(size * Math.abs(lean) / FINE - 1e-6));
      const nx = cut(w, sr), nz = cut(d, st), ny = cut(h, Math.max(Math.abs(sr), Math.abs(st)));
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
        const a = ((i + .5) / nx - .5) * w, b = ((j + .5) / ny - .5) * h, e = ((k + .5) / nz - .5) * d, u = w / nx / 2, v = h / ny / 2, t = d / nz / 2;
        const px = a * cr - b * sr, q = a * sr + b * cr, py = q * ct - e * st, pz = q * st + e * ct;
        const rise = (u * Math.abs(sr) + v * Math.abs(cr)) * Math.abs(ct) + t * Math.abs(st);
        this._add({ type: 'box', cx: x + px * c + pz * s, cz: z - px * s + pz * c, rotY: yaw, minY: y + py - rise, maxY: y + py + rise,
          halfW: u * Math.abs(cr) + v * Math.abs(sr), halfD: (u * Math.abs(sr) + v * Math.abs(cr)) * Math.abs(st) + t * Math.abs(ct) });
      }
    }
    // Anything upright and round, from its foot to its top
    round(x: number, z: number, radius: number, minY: number, maxY: number) { this._add({ type: 'cylinder', cx: x, cz: z, radius, minY, maxY }); }
    // A tapering round from a to b
    limb(a: Point, b: Point, r0: number, r1 = r0) {
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, flat = Math.hypot(dx, dz), long = Math.hypot(flat, dy);
      if (Math.max(r0, r1) < SLIGHT || !long) return;
      const n = Math.max(1, Math.ceil(Math.min(flat, Math.abs(dy)) / FINE), Math.ceil(flat / 2)), rotY = Math.atan2(dx, dz);
      for (let i = 0; i < n; i++) {
        const t = (i + .5) / n, r = r0 + (r1 - r0) * t, cx = a.x + dx * t, cz = a.z + dz * t, y = a.y + dy * t, rise = Math.abs(dy) / n / 2 + r * flat / long;
        if (r < SLIGHT) continue;
        if (flat / n < r) this._add({ type: 'cylinder', cx, cz, radius: r, minY: y - rise, maxY: y + rise });
        else this._add({ type: 'box', cx, cz, rotY, halfW: r, halfD: flat / n / 2 + r * Math.abs(dy) / long, minY: y - rise, maxY: y + rise });
      }
    }

    settle(world: Ground, { platforms, wallColliders }: { platforms: Platform[], wallColliders: Wall[] }) {
      const CELL = 4, { pointInsidePlatform: inside } = QA.Placement;
      const grid = <T>(items: T[], reach: (item: T) => number, at: (item: T) => [number, number]) => {
        const cells = new Map<number, T[]>(), put = (item: T) => {
          const [x, z] = at(item), r = reach(item);
          for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
            const key = i * 65536 + j; const cell = cells.get(key);
            if (cell) cell.push(item); else cells.set(key, [item]);
          }
        };
        items.forEach(put);
        return { put, near: (x: number, z: number) => cells.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)) || [] };
      };
      const size = (o: Shape | Platform) => o.type === 'cylinder' ? o.radius : Math.hypot(o.halfW, o.halfD);
      const floors = grid(platforms, p => size(p) + 1 + (p.type === 'box' && p.cut ? p.halfW : 0), p => [p.position.x, p.position.z]), walls = grid<Wall>(wallColliders, size, w => [w.cx, w.cz]);
      // The levels somebody could be standing on and come up against it. None if it is part of a floor.
      const footing = ({ cx, cz, minY, maxY }: Wall) => {
        const close = floors.near(cx, cz).filter(p => p.topY - p.height <= maxY && inside(p, cx, cz, -.5)), on = close.filter(p => inside(p, cx, cz));
        if (on.some(p => p.topY >= maxY - .1)) return [];
        if (on.length) return [Math.max(...on.map(p => p.topY))];
        const out = close.map(p => p.topY), ground = world.getGrottoGroundHeight(cx, cz), water = world.getHazardWaterLevel(cx, cz);
        if (ground !== null && !(water !== null && water > ground)) out.push(ground);
        return out;
      };
      const corners = (o: Wall) => {
        if (o.type === 'cylinder') return [[o.cx - o.radius, o.cz], [o.cx + o.radius, o.cz], [o.cx, o.cz - o.radius], [o.cx, o.cz + o.radius]];
        const c = Math.cos(o.rotY), s = Math.sin(o.rotY);
        return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => [o.cx + i * o.halfW * c + j * o.halfD * s, o.cz - i * o.halfW * s + j * o.halfD * c]);
      };
      const covers = (w: Wall, points: number[][]) => {
        if (w.type === 'cylinder') {
          const rr = (w.radius + SLACK) ** 2;
          for (let i = 0; i < 4; i++) {
            const dx = points[i][0] - w.cx, dz = points[i][1] - w.cz;
            if (dx * dx + dz * dz >= rr) return false;
          }
          return true;
        }
        const c = w._c ?? (w._c = Math.cos(w.rotY)), s = w._s ?? (w._s = Math.sin(w.rotY));
        const hw = w.halfW + SLACK, hd = w.halfD + SLACK;
        for (let i = 0; i < 4; i++) {
          const dx = points[i][0] - w.cx, dz = points[i][1] - w.cz;
          if (Math.abs(dx * c - dz * s) >= hw || Math.abs(dx * s + dz * c) >= hd) return false;
        }
        return true;
      };
      this.kept = [];
      for (const part of this.parts.sort((a, b) => size(b) - size(a))) {
        const levels = footing(part).filter(y => part.maxY > y + STEP && part.minY < y + HEAD);
        if (!levels.length) continue;
        const points = corners(part), low = Math.min(...levels);
        // Something that already stops her there, and comes up as far as this does or as far as matters
        if (walls.near(part.cx, part.cz).some(w => w.minY < low + STEP && w.maxY > Math.min(part.maxY, low + HEAD) - .5 && w.maxY > low + STEP && covers(w, points))) continue;
        part.id = 'solid-' + this.kept.length;
        wallColliders.push(part); walls.put(part); this.kept.push(part);
      }
      this.parts = [];
    }
  }

  return Solids;
}
window.QuietAscent.Solids = createSolids(window.QuietAscent);

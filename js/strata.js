// Weathered rock. Wherever the ground is too steep to stand on it is redrawn finely, as
// beds worn back into ledges, buttresses and gullies. Rock is only ever cut back behind
// the ground that physics uses, never out over it, and is left alone wherever anyone can
// stand, so what Ada feels underfoot is always what is drawn.
(function (QA) {
  const { smoothstep: s, clamp } = THREE.MathUtils, N = 2; // Each metre of wall is split N ways.
  function rng(seed) { let a = seed; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // Returns `taken` (grid cells drawn here instead), `wall` (the eased height grid, which
  // the rest of the ground must be drawn from so that the two meet) and the `walls`.
  function weather(graph, pos, ink, shoreline) {
    const { h, cols, rows, trailDist } = graph.grid, { noise } = QA.Terrain;
    const size = cols * rows, steep = new Float32Array(size), depth = new Float32Array(size), taken = new Uint8Array(size);
    for (let j = 1; j + 1 < rows; j++) for (let i = 1; i + 1 < cols; i++) {
      const k = j * cols + i;
      if (shoreline[k] >= 1.2) steep[k] = Math.hypot(h[k + 1] - h[k - 1], h[k + cols] - h[k - cols]) / 2;
    }
    const round = [0, 1, -1, cols, -cols, cols + 1, cols - 1, 1 - cols, -cols - 1];
    for (let j = 1; j + 1 < rows; j++) for (let i = 1; i + 1 < cols; i++) {
      const k = j * cols + i;
      // The least steep neighbour decides, so ledges fade out before ground anyone uses.
      let least = 9;
      for (const d of round) least = Math.min(least, steep[k + d]);
      depth[k] = s(least, 1.12, 2.1) * s(trailDist[k], 2, 4.5);
    }
    // A corner shared with a cell left as it was stays exactly where it was, so no gap can open.
    for (let j = 1; j + 2 < rows; j++) for (let i = 1; i + 2 < cols; i++) {
      const k = j * cols + i;
      if (depth[k] + depth[k + 1] + depth[k + cols] + depth[k + cols + 1] > .12) taken[k] = 1;
    }
    for (let k = cols + 1; k < size; k++) if (!(taken[k] && taken[k - 1] && taken[k - cols] && taken[k - cols - 1])) depth[k] = 0;
    // Steep walls cross the grid at a slant, which saws them into ribs. Averaging along
    // the wall, never up it, takes the ribs out and leaves its profile alone.
    let wall = h;
    const ease = steep.map((v, k) => s(v, 1.3, 2) * s(trailDist[k], 1.8, 3.2)), some = [];
    for (let j = 5; j + 6 < rows; j++) for (let i = 5; i + 6 < cols; i++) if (ease[j * cols + i] >= .01) some.push(j * cols + i);
    for (let pass = 0; pass < 6; pass++) {
      const from = wall, to = Float32Array.from(from);
      const read = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, k = j * cols + i; return (from[k] * (1 - u) + from[k + 1] * u) * (1 - v) + (from[k + cols] * (1 - u) + from[k + cols + 1] * u) * v; };
      for (const k of some) {
        const i = k % cols, j = k / cols | 0;
        let gx = 0, gz = 0;
        for (let a = -3; a <= 3; a += 1.5) for (let b = -3; b <= 3; b += 1.5) { const m = k + Math.round(a) * cols + Math.round(b); gx += from[m + 1] - from[m - 1]; gz += from[m + cols] - from[m - cols]; }
        const len = Math.hypot(gx, gz) || 1, tx = -gz / len, tz = gx / len;
        let sum = from[k] * 2, w = 2;
        for (const d of [1.3, 2.6, 4]) { sum += (read(i + tx * d, j + tz * d) + read(i - tx * d, j - tz * d)) * (1.1 - d * .2); w += 2 * (1.1 - d * .2); }
        to[k] = from[k] + (sum / w - from[k]) * ease[k];
      }
      wall = to;
    }
    // A few thick beds that stand proud, with thin soft ones worn back between them.
    const random = rng(64), beds = [-40], recess = [];
    while (beds[beds.length - 1] < 130) { const thick = random() < .55; beds.push(beds[beds.length - 1] + (thick ? 3.2 + 4.2 * random() : .7 + .9 * random())); recess.push(thick ? .30 * random() : .6 + .5 * random()); }
    const at = y => { let a = 0, b = beds.length - 1; while (b - a > 1) { const m = a + b >> 1; beds[m] <= y ? a = m : b = m; } return a; };
    const cells = new Map(), M = N + 1;
    for (let j = 1; j + 2 < rows; j++) for (let i = 1; i + 2 < cols; i++) {
      const k = j * cols + i;
      if (!taken[k]) continue;
      const key = (i / 40 | 0) * 64 + (j / 40 | 0);
      if (!cells.has(key)) cells.set(key, { xyz: [], ink: [], index: [], even: [], seen: new Map() });
      const c = cells.get(key), ids = [];
      const plane = (a, u, v) => u + v <= 1 ? a[k] + (a[k + 1] - a[k]) * u + (a[k + cols] - a[k]) * v : a[k + cols + 1] + (a[k + cols] - a[k + cols + 1]) * (1 - u) + (a[k + 1] - a[k + cols + 1]) * (1 - v);
      const across = [0, 1, cols, cols + 1].map(d => [wall[k + d + 1] - wall[k + d - 1], wall[k + d + cols] - wall[k + d - cols]]);
      for (let q = 0; q <= N; q++) for (let r = 0; r <= N; r++) {
        const name = (j * N + q) * 8192 + i * N + r;
        if (!c.seen.has(name)) {
          const u = r / N, v = q / N, x = pos.getX(k) + u, z = pos.getZ(k) + v, y = plane(wall, u, v), amount = plane(depth, u, v);
          const blend = o => (across[0][o] * (1 - u) + across[1][o] * u) * (1 - v) + (across[2][o] * (1 - u) + across[3][o] * u) * v;
          const gx = blend(0), gz = blend(1), len = Math.hypot(gx, gz) || 1; // Into the hill, level: up the slope.
          const bed = y + .05 * x - .035 * z + 1.3 * noise(x * .05, z * .05), b = at(bed), f = (bed - beds[b]) / (beds[b + 1] - beds[b]);
          const buttress = noise(x * .085 + 20, z * .085), gully = Math.max(0, noise(x * .17 + 40, z * .17) - .1), block = noise(x * .42 + b * 7.7, z * .42 + b * 3.1);
          // Each bed is undercut at its foot and rounded at its brow.
          const cut = amount * clamp(.06 + recess[b] * (.8 + .3 * block) + .45 * s(f, .68, 1) ** 1.6 + .16 * (1 - s(f, 0, .16)) + .55 * Math.max(0, buttress) + 1.3 * gully * gully, 0, 2.1);
          c.seen.set(name, c.xyz.length / 3);
          c.xyz.push(x + gx / len * cut, y - .10 * cut, z + gz / len * cut);
          c.even.push(-gx, 2, -gz);
          const g = u + v <= 1 ? k : k + cols + 1;
          c.ink.push(ink[g * 3], ink[g * 3 + 1] * (1 - amount), amount);
        }
        ids.push(c.seen.get(name));
      }
      for (let q = 0; q < N; q++) for (let r = 0; r < N; r++) { const a = ids[q * M + r], b = ids[(q + 1) * M + r], d = ids[q * M + r + 1], e = ids[(q + 1) * M + r + 1]; c.index.push(a, b, d, b, e, d); }
    }
    const walls = [...cells.values()].map(c => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(c.xyz, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c.ink, 3));
      g.setIndex(c.index); g.computeVertexNormals(); g.computeBoundingSphere();
      // Light follows the wall as a whole more than each facet, so cliffs read as large forms.
      const nor = g.attributes.normal;
      for (let i = 0; i < nor.count; i++) {
        const [x, y, z] = [0, 1, 2].map(k => c.even[i * 3 + k]), len = Math.hypot(x, y, z), m = [nor.getX(i), nor.getY(i), nor.getZ(i)].map((v, k) => v * .5 + .5 * [x, y, z][k] / len), l = Math.hypot(...m);
        nor.setXYZ(i, m[0] / l, m[1] / l, m[2] / l);
      }
      return g;
    });
    return { taken, wall, walls };
  }
  QA.Strata = { weather };
})(window.QuietAscent);

// Weathered rock. Steep ground is redrawn as beds worn back into ledges,
// buttresses and gullies. RockContact uses the original grid and the replacement
// triangles below for footing, including where smoothing raises the surface.
function createStrataModule(QA: Window['QuietAscent']) {
  const { smoothstep: s, clamp } = THREE.MathUtils, N = 2; // Each metre of wall is split N ways.
  const rng = QA.random;

  // Only vertices surrounded by replacement cells may move. All seams
  // and all ordinary terrain keep the original heightfield coordinates.
  function weather(graph: {
    grid: Pick<import('./types').BakedWorldData['terrain'], 'h' | 'cols' | 'rows' | 'trailDist' | 'live'>;
    outline: { depth(x: number, z: number): number };
    wallDepth(x: number, z: number): number;
  }, pos: import('three').BufferAttribute, ink: Float32Array, shoreline: Float32Array) {
    const { h, cols, rows, trailDist, live } = graph.grid, { noise } = QA.Terrain;
    const size = cols * rows, steep = new Float32Array(size), depth = new Float32Array(size), taken = new Uint8Array(size);
    for (let j = 1; j + 1 < rows; j++) {
      const row = j * cols;
      for (let i = 1; i + 1 < cols; i++) {
        const k = row + i;
        if (shoreline[k] >= 1.2) {
          const dx = h[k + 1] - h[k - 1], dz = h[k + cols] - h[k - cols];
          steep[k] = Math.sqrt(dx * dx + dz * dz) * .5;
        }
      }
    }
    for (let j = 1; j + 1 < rows; j++) {
      const row = j * cols;
      for (let i = 1; i + 1 < cols; i++) {
        const k = row + i;
        if (steep[k] <= 1.12 || trailDist[k] <= 2) continue;
        // The least steep neighbour decides, so ledges fade out before ground anyone uses.
        let least = steep[k];
        let v = steep[k + 1]; if (v < least) least = v;
        v = steep[k - 1]; if (v < least) least = v;
        v = steep[k + cols]; if (v < least) least = v;
        v = steep[k - cols]; if (v < least) least = v;
        v = steep[k + cols + 1]; if (v < least) least = v;
        v = steep[k + cols - 1]; if (v < least) least = v;
        v = steep[k + 1 - cols]; if (v < least) least = v;
        v = steep[k - cols - 1]; if (v < least) least = v;
        // Leave the ground under separate cliff sheets intact, including
        // a margin for the 2.1 m cut and the edge of the adjoining cell.
        if (least <= 1.12) continue;
        const x = pos.getX(k), z = pos.getZ(k);
        if (graph.outline.depth(x, z) > 16 && graph.wallDepth(x, z) < -3) depth[k] = s(least, 1.12, 2.1) * s(trailDist[k], 2, 4.5);
      }
    }
    // A corner shared with a cell left as it was stays exactly where it was, so no gap can open.
    for (let j = 1; j + 2 < rows; j++) {
      const row = j * cols;
      for (let i = 1; i + 2 < cols; i++) {
        const k = row + i;
        if (depth[k] + depth[k + 1] + depth[k + cols] + depth[k + cols + 1] > .12 && live[k]) taken[k] = 1;
      }
    }
    for (let k = cols + 1; k < size; k++) {
      if (depth[k] !== 0 && !(taken[k] && taken[k - 1] && taken[k - cols] && taken[k - cols - 1])) depth[k] = 0;
    }
    // Steep walls cross the grid at a slant, which saws them into ribs. Averaging along
    // the wall, never up it, takes the ribs out and leaves its profile alone.
    const ease = new Float32Array(size), some = [];
    for (let j = 5; j + 6 < rows; j++) {
      const row = j * cols;
      for (let i = 5; i + 6 < cols; i++) {
        const k = row + i;
        if (depth[k] > 0 && steep[k] > 1.3) {
          const e = s(steep[k], 1.3, 2) * s(trailDist[k], 1.8, 3.2);
          if (e >= .01) { ease[k] = e; some.push(k); }
        }
      }
    }
    let bufA = Float32Array.from(h), bufB = Float32Array.from(h);
    const offs = [];
    for (let a = -3; a <= 3; a += 1.5) for (let b = -3; b <= 3; b += 1.5) offs.push(Math.round(a) * cols + Math.round(b));
    const nOffs = offs.length, nSome = some.length;
    const wSum = 2 + 2 * ((1.1 - 1.3 * .2) + (1.1 - 2.6 * .2) + (1.1 - 4 * .2));
    const invWSum = 1 / wSum;
    const w1 = 1.1 - 1.3 * .2, w2 = 1.1 - 2.6 * .2, w3 = 1.1 - 4 * .2;
    // Precompute wall tangent once per steep cell instead of re-running the 25-tap stencil 6 times.
    const tangX = new Float32Array(nSome), tangZ = new Float32Array(nSome);
    for (let si = 0; si < nSome; si++) {
      const k = some[si];
      let gx = 0, gz = 0;
      for (let oi = 0; oi < nOffs; oi++) {
        const m = k + offs[oi];
        gx += bufA[m + 1] - bufA[m - 1];
        gz += bufA[m + cols] - bufA[m - cols];
      }
      const len = Math.sqrt(gx * gx + gz * gz) || 1;
      tangX[si] = -gz / len; tangZ[si] = gx / len;
    }
    for (let pass = 0; pass < 6; pass++) {
      const from = bufA, to = bufB;
      for (let si = 0; si < nSome; si++) {
        const k = some[si], i = k % cols, j = (k / cols) | 0;
        const tx = tangX[si], tz = tangZ[si];
        let sum = from[k] * 2;
        // Sample at d = 1.3, 2.6, 4 on both sides along tangent (tx, tz)
        let sx = i + tx * 1.3, sz = j + tz * 1.3, xi = sx | 0, zj = sz | 0, u = sx - xi, v = sz - zj, mk = zj * cols + xi;
        let s1 = (from[mk] * (1 - u) + from[mk + 1] * u) * (1 - v) + (from[mk + cols] * (1 - u) + from[mk + cols + 1] * u) * v;
        sx = i - tx * 1.3; sz = j - tz * 1.3; xi = sx | 0; zj = sz | 0; u = sx - xi; v = sz - zj; mk = zj * cols + xi;
        s1 += (from[mk] * (1 - u) + from[mk + 1] * u) * (1 - v) + (from[mk + cols] * (1 - u) + from[mk + cols + 1] * u) * v;
        sum += s1 * w1;

        sx = i + tx * 2.6; sz = j + tz * 2.6; xi = sx | 0; zj = sz | 0; u = sx - xi; v = sz - zj; mk = zj * cols + xi;
        let s2 = (from[mk] * (1 - u) + from[mk + 1] * u) * (1 - v) + (from[mk + cols] * (1 - u) + from[mk + cols + 1] * u) * v;
        sx = i - tx * 2.6; sz = j - tz * 2.6; xi = sx | 0; zj = sz | 0; u = sx - xi; v = sz - zj; mk = zj * cols + xi;
        s2 += (from[mk] * (1 - u) + from[mk + 1] * u) * (1 - v) + (from[mk + cols] * (1 - u) + from[mk + cols + 1] * u) * v;
        sum += s2 * w2;

        sx = i + tx * 4; sz = j + tz * 4; xi = sx | 0; zj = sz | 0; u = sx - xi; v = sz - zj; mk = zj * cols + xi;
        let s3 = (from[mk] * (1 - u) + from[mk + 1] * u) * (1 - v) + (from[mk + cols] * (1 - u) + from[mk + cols + 1] * u) * v;
        sx = i - tx * 4; sz = j - tz * 4; xi = sx | 0; zj = sz | 0; u = sx - xi; v = sz - zj; mk = zj * cols + xi;
        s3 += (from[mk] * (1 - u) + from[mk + 1] * u) * (1 - v) + (from[mk + cols] * (1 - u) + from[mk + cols + 1] * u) * v;
        sum += s3 * w3;

        to[k] = from[k] + (sum * invWSum - from[k]) * ease[k];
      }
      bufA = to; bufB = from;
    }
    const wall = bufA;
    // A few thick beds that stand proud, with thin soft ones worn back between them.
    const random = rng(64), beds = [-40], recess = [];
    while (beds[beds.length - 1] < 240) { const thick = random() < .55; beds.push(beds[beds.length - 1] + (thick ? 3.2 + 4.2 * random() : .7 + .9 * random())); recess.push(thick ? .30 * random() : .6 + .5 * random()); }
    const nBeds = beds.length - 1;
    const cells = new Map(), M = N + 1, BLOCK = 80, BSTRIDE = BLOCK * N + 1;
    const ids = new Int32Array(M * M);
    const posArr = pos.array;
    for (let j = 1; j + 2 < rows; j++) {
      const row = j * cols, bj = (j / BLOCK) | 0, jBase = bj * BLOCK * N;
      for (let i = 1; i + 2 < cols; i++) {
        const k = row + i;
        if (!taken[k]) continue;
        const bi = (i / BLOCK) | 0, key = bi * 256 + bj;
        let c = cells.get(key);
        if (!c) {
          const seen = new Int32Array(BSTRIDE * BSTRIDE);
          seen.fill(-1);
          cells.set(key, c = { xyz: [], ink: [], index: [], even: [], seen });
        }
        const iBase = bi * BLOCK * N;
        const w00 = wall[k], w10 = wall[k + 1], w01 = wall[k + cols], w11 = wall[k + cols + 1];
        const d00 = depth[k], d10 = depth[k + 1], d01 = depth[k + cols], d11 = depth[k + cols + 1];
        const gx00 = wall[k + 1] - wall[k - 1], gz00 = wall[k + cols] - wall[k - cols];
        const gx10 = wall[k + 2] - wall[k], gz10 = wall[k + 1 + cols] - wall[k + 1 - cols];
        const gx01 = wall[k + cols + 1] - wall[k + cols - 1], gz01 = wall[k + cols * 2] - wall[k];
        const gx11 = wall[k + cols + 2] - wall[k + cols], gz11 = wall[k + cols * 2 + 1] - wall[k + 1];
        const px0 = posArr[k * 3], pz0 = posArr[k * 3 + 2];
        const seen = c.seen;
        for (let q = 0; q <= N; q++) {
          const v = q / N, iv = 1 - v, ly = (j * N + q - jBase) * BSTRIDE;
          for (let r = 0; r <= N; r++) {
            const slot = ly + (i * N + r - iBase);
            let id = seen[slot];
            if (id < 0) {
              const u = r / N, iu = 1 - u;
              const x = px0 + u, z = pz0 + v;
              let y, amount;
              if (u + v <= 1) {
                y = w00 + (w10 - w00) * u + (w01 - w00) * v;
                amount = d00 + (d10 - d00) * u + (d01 - d00) * v;
              } else {
                y = w11 + (w01 - w11) * iu + (w10 - w11) * iv;
                amount = d11 + (d01 - d11) * iu + (d10 - d11) * iv;
              }
              const gx = (gx00 * iu + gx10 * u) * iv + (gx01 * iu + gx11 * u) * v;
              const gz = (gz00 * iu + gz10 * u) * iv + (gz01 * iu + gz11 * u) * v;
              const len = Math.sqrt(gx * gx + gz * gz) || 1; // Into the hill, level: up the slope.
              const bed = y + .05 * x - .035 * z + 1.3 * noise(x * .05, z * .05);
              let lo = 0, hi = nBeds;
              while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (beds[mid] <= bed) lo = mid; else hi = mid; }
              const b = lo, f = (bed - beds[b]) / (beds[b + 1] - beds[b]);
              const buttress = noise(x * .085 + 20, z * .085), gully = Math.max(0, noise(x * .17 + 40, z * .17) - .1), block = noise(x * .42 + b * 7.7, z * .42 + b * 3.1);
              // Each bed is undercut at its foot and rounded at its brow.
              const sf = s(f, .68, 1);
              const cut = amount * clamp(.06 + recess[b] * (.8 + .3 * block) + .45 * (sf > 0 ? Math.pow(sf, 1.6) : 0) + .16 * (1 - s(f, 0, .16)) + .55 * (buttress > 0 ? buttress : 0) + 1.3 * gully * gully, 0, 2.1);
              id = c.xyz.length / 3;
              seen[slot] = id;
              const invLen = cut / len;
              c.xyz.push(x + gx * invLen, y - .10 * cut, z + gz * invLen);
              c.even.push(-gx, 2, -gz);
              const g = u + v <= 1 ? k : k + cols + 1;
              c.ink.push(ink[g * 3], ink[g * 3 + 1] * (1 - amount), amount);
            }
            ids[q * M + r] = id;
          }
        }
        for (let q = 0; q < N; q++) for (let r = 0; r < N; r++) {
          const a = ids[q * M + r], b = ids[(q + 1) * M + r], d = ids[q * M + r + 1], e = ids[(q + 1) * M + r + 1];
          c.index.push(a, b, d, b, e, d);
        }
      }
    }
    const walls = [];
    for (const c of cells.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(c.xyz, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(c.ink, 3));
      g.setIndex(c.xyz.length / 3 < 65536 ? new THREE.BufferAttribute(new Uint16Array(c.index), 1) : new THREE.BufferAttribute(new Uint32Array(c.index), 1));
      g.computeVertexNormals();
      g.computeBoundingSphere();
      // Light follows the wall as a whole more than each facet, so cliffs read as large forms.
      const nor = g.attributes.normal, nArr = nor.array as Float32Array, even = c.even;
      for (let i = 0, o = 0; i < nor.count; i++, o += 3) {
        const ex = even[o], ey = even[o + 1], ez = even[o + 2];
        const elen = 0.5 / Math.sqrt(ex * ex + ey * ey + ez * ez);
        const mx = nArr[o] * .5 + ex * elen, my = nArr[o + 1] * .5 + ey * elen, mz = nArr[o + 2] * .5 + ez * elen;
        const invL = 1 / Math.sqrt(mx * mx + my * my + mz * mz);
        nArr[o] = mx * invL; nArr[o + 1] = my * invL; nArr[o + 2] = mz * invL;
      }
      walls.push(g);
    }
    return { taken, walls };
  }
  return { weather };
}
window.QuietAscent.Strata = createStrataModule(window.QuietAscent);

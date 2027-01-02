// Offline build-time world baker.
// Pre-computes Basin terrain chunks (per region), 4m biome grids, Horizon 256x256 erosion
// heightfield, and the 640x640 RGBA region texture into quantized, delta-coded, gzip-compressed
// binary chunks under public/baked/. Skips work automatically when source inputs haven't changed.

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const OUT_DIR = 'public/baked';
const MANIFEST_PATH = `${OUT_DIR}/manifest.json`;
const VERSION = 3;

const HASH_INPUTS = [
  'src/landscape.ts',
  'src/woodland-2.ts',
  'src/country.ts',
  'src/random.ts',
  'src/movement.ts',
  'src/terrain.ts',
  'src/landforms.ts',
  'src/horizon.ts',
  'src/paint.ts',
  'src/world.ts',
  'scripts/bake-world.mjs',
];

function computeInputHash() {
  const h = createHash('sha256');
  h.update(`v${VERSION}\n`);
  for (const file of HASH_INPUTS) {
    h.update(file + '\n');
    h.update(readFileSync(file));
  }
  return h.digest('hex').slice(0, 12);
}

const inputHash = computeInputHash();
if (existsSync(MANIFEST_PATH)) {
  try {
    const existing = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
    if (existing.version === VERSION && existing.hash === inputHash) {
      console.log(`[bake] Up to date (${inputHash}) — skipping bake.`);
      process.exit(0);
    }
  } catch { /* re-bake */ }
}

const t0 = performance.now();
console.log(`[bake] Baking world assets (${inputHash})...`);

// Boot headless world (uses Node's native TypeScript stripping via scripts/headless.js).
require('./headless.js');
const { QA, world } = globalThis.headless;
const graph = world.graph;
const grid = graph.grid;
const bounds = graph.outline.bounds;

// Encode a Float32Array into 2D-predicted (left + up - upLeft) Uint16 planar byte streams
// for dramatically stronger gzip/brotli compression with ~2mm height precision.
function encodeHeightPlane(values, cols, rows) {
  let minH = Infinity, maxH = -Infinity;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v < minH) minH = v;
    if (v > maxH) maxH = v;
  }
  const span = maxH - minH || 1;
  const scale = 65535 / span;
  const n = cols * rows;
  const quant = new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    quant[i] = Math.max(0, Math.min(65535, Math.round((values[i] - minH) * scale)));
  }
  const hi = new Uint8Array(n);
  const lo = new Uint8Array(n);
  for (let r = 0; r < rows; r++) {
    const row = r * cols;
    const prevRow = row - cols;
    for (let c = 0; c < cols; c++) {
      const idx = row + c;
      let pred = 0;
      if (r > 0 && c > 0) pred = quant[idx - 1] + quant[prevRow + c] - quant[prevRow + c - 1];
      else if (c > 0) pred = quant[idx - 1];
      else if (r > 0) pred = quant[prevRow + c];
      if (pred < 0) pred = 0; else if (pred > 65535) pred = 65535;
      // Modular 16-bit signed residual in [-32768, 32767] -> ZigZag in [0, 65535] (lossless for any jump size).
      const d16 = (quant[idx] - pred) & 0xffff;
      const s = d16 >= 32768 ? d16 - 65536 : d16;
      const zz = s >= 0 ? (s << 1) : ((-s << 1) - 1);
      hi[idx] = (zz >>> 8) & 0xff;
      lo[idx] = zz & 0xff;
    }
  }
  return { minH, maxH, hi, lo };
}

mkdirSync(OUT_DIR, { recursive: true });
const sizes = [];

// 1. Per-region terrain chunks (scales cleanly to 10+ levels with parallel downloads).
const regionMeta = [];
for (let r = 0; r < graph.regions.length; r++) {
  const rb = graph.regions[r].bounds;
  const c0 = Math.round((rb.minX - bounds.minX) / bounds.cell);
  const r0 = Math.round((rb.minZ - bounds.minZ) / bounds.cell);
  const cols = Math.round((rb.maxX - rb.minX) / bounds.cell) + 1;
  const rows = Math.round((rb.maxZ - rb.minZ) / bounds.cell) + 1;
  const n = cols * rows;

  const hSlice = new Float32Array(n);
  const tdBuf = new Uint8Array(n);
  const twBuf = new Uint8Array(n);
  const canBuf = new Uint8Array(n);
  const flgBuf = new Uint8Array(n);

  for (let j = 0; j < rows; j++) {
    const srcRow = (r0 + j) * grid.cols + c0;
    const dstRow = j * cols;
    for (let i = 0; i < cols; i++) {
      const si = srcRow + i, di = dstRow + i;
      hSlice[di] = grid.h[si];
      const td = grid.trailDist[si];
      tdBuf[di] = td >= 31.8 ? 255 : Math.max(0, Math.min(254, Math.round(td * 8)));
      twBuf[di] = Math.max(0, Math.min(255, Math.round(grid.trailWidth[si] * 20)));
      canBuf[di] = Math.max(0, Math.min(255, Math.round(grid.canyon[si] * 255)));
      flgBuf[di] = (grid.faint[si] ? 1 : 0) | (grid.live[si] ? 2 : 0);
    }
  }

  const { minH, maxH, hi, lo } = encodeHeightPlane(hSlice, cols, rows);
  const raw = new Uint8Array(n * 6);
  raw.set(hi, 0);
  raw.set(lo, n);
  raw.set(tdBuf, n * 2);
  raw.set(twBuf, n * 3);
  raw.set(canBuf, n * 4);
  raw.set(flgBuf, n * 5);

  const gz = gzipSync(raw, { level: 9 });
  const file = `terrain-r${r}.${inputHash}.bin.gz`;
  writeFileSync(`${OUT_DIR}/${file}`, gz);
  sizes.push([file, raw.length, gz.length]);
  regionMeta.push({
    index: r,
    file,
    minX: rb.minX,
    maxX: rb.maxX,
    minZ: rb.minZ,
    maxZ: rb.maxZ,
    cols,
    rows,
    minH,
    maxH,
  });
}

// 2. 4m biome grids (canyon, woods, meadow).
{
  const bn = graph._bW * graph._bH;
  const raw = new Uint8Array(bn * 3);
  for (let i = 0; i < bn; i++) {
    raw[i] = Math.max(0, Math.min(255, Math.round(graph._canyonGrid[i] * 255)));
    raw[bn + i] = Math.max(0, Math.min(255, Math.round(graph._woodsGrid[i] * 255)));
    raw[bn * 2 + i] = Math.max(0, Math.min(255, Math.round(graph._meadowGrid[i] * 255)));
  }
  const gz = gzipSync(raw, { level: 9 });
  const file = `biomes.${inputHash}.bin.gz`;
  writeFileSync(`${OUT_DIR}/${file}`, gz);
  sizes.push([file, raw.length, gz.length]);
  var biomesMeta = { file };
}

// 3. Horizon 256x256 erosion grid.
{
  const hor = new QA.Horizon(graph);
  const { n, h, step } = hor.land;
  const { minH, maxH, hi, lo } = encodeHeightPlane(h, n, n);
  const raw = new Uint8Array(n * n * 2);
  raw.set(hi, 0);
  raw.set(lo, n * n);
  const gz = gzipSync(raw, { level: 9 });
  const file = `horizon.${inputHash}.bin.gz`;
  writeFileSync(`${OUT_DIR}/${file}`, gz);
  sizes.push([file, raw.length, gz.length]);
  var horizonMeta = { file, n, step, minH, maxH };
}

// 4. Region map texture (CELLS x CELLS RGBA, channel-planar for max gzip compression).
{
  // Stub DataTexture/RGBAFormat for world._regions()
  globalThis.THREE.DataTexture = class DataTexture {
    constructor(data, w, h) { this.data = data; this.width = w; this.height = h; }
  };
  globalThis.THREE.RGBAFormat = 1023;
  const tex = world._regions();
  const n = tex.width;
  const px = n * n;
  const src = tex.data;
  const raw = new Uint8Array(px * 4);
  for (let i = 0; i < px; i++) {
    raw[i] = src[i * 4];
    raw[px + i] = src[i * 4 + 1];
    raw[px * 2 + i] = src[i * 4 + 2];
    raw[px * 3 + i] = src[i * 4 + 3];
  }
  const gz = gzipSync(raw, { level: 9 });
  const file = `regions.${inputHash}.bin.gz`;
  writeFileSync(`${OUT_DIR}/${file}`, gz);
  sizes.push([file, raw.length, gz.length]);
  var regionMapMeta = { file, size: n };
}

const manifest = {
  version: VERSION,
  hash: inputHash,
  grid: {
    minX: bounds.minX,
    maxX: bounds.maxX,
    minZ: bounds.minZ,
    maxZ: bounds.maxZ,
    cell: bounds.cell,
    cols: grid.cols,
    rows: grid.rows,
    bMinX: graph._bMinX,
    bMinZ: graph._bMinZ,
    bW: graph._bW,
    bH: graph._bH,
    bStep: graph._bStep,
  },
  regions: regionMeta,
  biomes: biomesMeta,
  horizon: horizonMeta,
  regionMap: regionMapMeta,
};

writeFileSync(MANIFEST_PATH, JSON.stringify(manifest));

let totalRaw = 0, totalGz = 0;
for (const [name, rawLen, gzLen] of sizes) {
  totalRaw += rawLen;
  totalGz += gzLen;
  console.log(`  ${name.padEnd(34)} ${(rawLen / 1024).toFixed(1).padStart(7)} KB -> ${(gzLen / 1024).toFixed(1).padStart(6)} KB gz`);
}
console.log(`[bake] Done in ${Math.round(performance.now() - t0)} ms — total ${(totalRaw / 1024).toFixed(1)} KB -> ${(totalGz / 1024).toFixed(1)} KB gz`);

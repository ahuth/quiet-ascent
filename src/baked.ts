import type { BakedManifest, BakedWorldData } from './types.d.ts';

async function fetchGzipBytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  // Decompress .bin.gz using the browser's native C++ DecompressionStream (zero JS bundle cost).
  // If a CDN/server already sent Content-Encoding: gzip and the browser auto-decompressed, detect magic bytes.
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b && typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([buf]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  return buf;
}

function decodeHeightPlane(
  hi: Uint8Array,
  lo: Uint8Array,
  cols: number,
  rows: number,
  minH: number,
  maxH: number,
  out?: Float32Array,
  outStride?: number,
  c0 = 0,
  r0 = 0,
): Float32Array {
  const span = maxH - minH;
  const invScale = span / 65535;
  const n = cols * rows;
  const quant = new Uint16Array(n);
  const dst = out || new Float32Array(n);
  const stride = outStride ?? cols;
  for (let r = 0; r < rows; r++) {
    const srcRow = r * cols;
    const prevRow = srcRow - cols;
    const dstRow = (r0 + r) * stride + c0;
    for (let c = 0; c < cols; c++) {
      const si = srcRow + c;
      let pred = 0;
      if (r > 0 && c > 0) pred = quant[si - 1] + quant[prevRow + c] - quant[prevRow + c - 1];
      else if (c > 0) pred = quant[si - 1];
      else if (r > 0) pred = quant[prevRow + c];
      if (pred < 0) pred = 0; else if (pred > 65535) pred = 65535;
      const zz = (hi[si] << 8) | lo[si];
      const s = (zz & 1) ? -((zz + 1) >>> 1) : (zz >>> 1);
      const q = (pred + s) & 0xffff;
      quant[si] = q;
      dst[dstRow + c] = minH + q * invScale;
    }
  }
  return dst;
}

export async function preloadBakedWorld(): Promise<BakedWorldData | null> {
  if (typeof fetch === 'undefined' || typeof DecompressionStream === 'undefined') return null;
  try {
    const base = 'baked/';
    const mRes = await fetch(`${base}manifest.json`);
    if (!mRes.ok) return null;
    const manifest: BakedManifest = await mRes.json();

    // Fetch & decompress all region terrain chunks, biome grids, horizon erosion, and region map IN PARALLEL.
    const [regionBytes, biomeBytes, horizonBytes, regionMapBytes] = await Promise.all([
      Promise.all(manifest.regions.map((r) => fetchGzipBytes(base + r.file))),
      fetchGzipBytes(base + manifest.biomes.file),
      fetchGzipBytes(base + manifest.horizon.file),
      fetchGzipBytes(base + manifest.regionMap.file),
    ]);

    const { cols, rows, minX, minZ, cell, bMinX, bMinZ, bW, bH, bStep } = manifest.grid;
    const count = cols * rows;
    const h = new Float32Array(count);
    const trailDist = new Float32Array(count).fill(99);
    const trailWidth = new Float32Array(count);
    const canyon = new Float32Array(count);
    const faint = new Uint8Array(count);
    const live = new Uint8Array(count);

    for (let ri = 0; ri < manifest.regions.length; ri++) {
      const meta = manifest.regions[ri];
      const raw = regionBytes[ri];
      const n = meta.cols * meta.rows;
      const c0 = Math.round((meta.minX - minX) / cell);
      const r0 = Math.round((meta.minZ - minZ) / cell);
      const hi = raw.subarray(0, n);
      const lo = raw.subarray(n, n * 2);
      const td = raw.subarray(n * 2, n * 3);
      const tw = raw.subarray(n * 3, n * 4);
      const can = raw.subarray(n * 4, n * 5);
      const flg = raw.subarray(n * 5, n * 6);

      decodeHeightPlane(hi, lo, meta.cols, meta.rows, meta.minH, meta.maxH, h, cols, c0, r0);
      for (let j = 0; j < meta.rows; j++) {
        const srcRow = j * meta.cols;
        const dstRow = (r0 + j) * cols + c0;
        for (let i = 0; i < meta.cols; i++) {
          const si = srcRow + i, di = dstRow + i;
          trailDist[di] = td[si] === 255 ? 99 : td[si] * 0.125;
          trailWidth[di] = tw[si] * 0.05;
          canyon[di] = can[si] / 255;
          faint[di] = flg[si] & 1;
          live[di] = (flg[si] >> 1) & 1;
        }
      }
    }

    // Decode 4m biome grids.
    const bn = bW * bH;
    const canyonGrid = new Float32Array(bn);
    const woodsGrid = new Float32Array(bn);
    const meadowGrid = new Float32Array(bn);
    for (let i = 0; i < bn; i++) {
      canyonGrid[i] = biomeBytes[i] / 255;
      woodsGrid[i] = biomeBytes[bn + i] / 255;
      meadowGrid[i] = biomeBytes[bn * 2 + i] / 255;
    }

    // Decode Horizon 256x256 erosion heightfield.
    const hn = manifest.horizon.n;
    const hArea = hn * hn;
    const horizonH = decodeHeightPlane(
      horizonBytes.subarray(0, hArea),
      horizonBytes.subarray(hArea, hArea * 2),
      hn,
      hn,
      manifest.horizon.minH,
      manifest.horizon.maxH,
    );

    // Decode channel-planar region map back into interleaved RGBA.
    const rmSize = manifest.regionMap.size;
    const rmPx = rmSize * rmSize;
    const rmData = new Uint8Array(rmPx * 4);
    for (let i = 0; i < rmPx; i++) {
      rmData[i * 4] = regionMapBytes[i];
      rmData[i * 4 + 1] = regionMapBytes[rmPx + i];
      rmData[i * 4 + 2] = regionMapBytes[rmPx * 2 + i];
      rmData[i * 4 + 3] = regionMapBytes[rmPx * 3 + i];
    }

    return {
      manifest,
      terrain: {
        cols,
        rows,
        h,
        trailDist,
        trailWidth,
        canyon,
        faint,
        live,
        bMinX,
        bMinZ,
        bW,
        bH,
        bStep,
        canyonGrid,
        woodsGrid,
        meadowGrid,
      },
      horizon: {
        n: hn,
        step: manifest.horizon.step,
        h: horizonH,
      },
      regionMap: {
        size: rmSize,
        data: rmData,
      },
    };
  } catch (err) {
    console.warn('[baked] Falling back to procedural generation:', err);
    return null;
  }
}

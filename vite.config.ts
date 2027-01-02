import { defineConfig, type Plugin } from 'vite';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { gzipSync, brotliCompressSync, constants as zlibConstants } from 'node:zlib';

// Pre-compress built JS/CSS/HTML/SVG assets into .gz and .br sidecars for static hosts & CDNs.
function precompressAssets(): Plugin {
  const COMPRESSIBLE = new Set(['.js', '.css', '.html', '.svg', '.json']);
  async function walk(dir: string, out: string[] = []): Promise<string[]> {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const e of entries) {
      const full = join(dir, e.name);
      if (e.isDirectory()) await walk(full, out);
      else if (COMPRESSIBLE.has(extname(e.name))) out.push(full);
    }
    return out;
  }
  return {
    name: 'precompress-assets',
    apply: 'build',
    async closeBundle() {
      const files = await walk('dist');
      await Promise.all(files.map(async (file) => {
        const buf = await readFile(file);
        if (buf.length < 1024) return;
        const gz = gzipSync(buf, { level: 9 });
        const br = brotliCompressSync(buf, {
          params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11 },
        });
        await Promise.all([
          writeFile(file + '.gz', gz),
          writeFile(file + '.br', br),
        ]);
      }));
    },
  };
}

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'vendor-three';
          if (
            id.includes('/src/sketch') ||
            id.includes('/src/journal') ||
            id.includes('/src/trail-map')
          ) {
            return 'journal-art';
          }
          if (id.includes('/src/playtest')) return 'playtest';
        },
      },
    },
  },
  plugins: [precompressAssets()],
});

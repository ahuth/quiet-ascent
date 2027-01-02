// Crisp Stylized Art-Style Library for Quiet Ascent (Wind Waker HD / BotW inspired)
// Zero blurry repeating textures: provides crisp stepped cel-soft gradient ramps,
// soft contact-shadow & sunbeam decals, and a clean Alpine IBL map for metallic accents.
function createTexturesModule() {

  function makeCanvas(w: number, h: number) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  class TextureLibrary {
    readonly renderer: import('three').WebGLRenderer;
    readonly toonRamp: import('three').DataTexture;
    readonly toonRampSoft: import('three').DataTexture;
    readonly softShadowTex: import('three').CanvasTexture;
    readonly sunbeamTex: import('three').CanvasTexture;
    readonly envMap: import('three').Texture | null;
    constructor(renderer: import('three').WebGLRenderer) {
      this.renderer = renderer;

      // Three.js MeshToonMaterial samples u = dot(N, L) * 0.5 + 0.5 (u = 0.5 is the light/shadow terminator!)
      // Crisp 3-band Wind Waker HD ramp: shadow side relies on HemisphereLight + cool rim so self-shadows match cast shadows cleanly
      this.toonRamp = this._createToonRamp([
        { stop: 0.0, val: 0.08 },
        { stop: 0.46, val: 0.08 },
        { stop: 0.53, val: 0.74 },
        { stop: 0.78, val: 0.78 },
        { stop: 0.84, val: 1.00 },
        { stop: 1.0, val: 1.00 },
      ]);

      // Slightly softer 3-band ramp for curved foliage, clouds, mountains & Ada
      this.toonRampSoft = this._createToonRamp([
        { stop: 0.0, val: 0.14 },
        { stop: 0.42, val: 0.14 },
        { stop: 0.55, val: 0.74 },
        { stop: 0.76, val: 0.82 },
        { stop: 0.86, val: 1.00 },
        { stop: 1.0, val: 1.00 },
      ]);

      this.softShadowTex = this._createSoftShadowTexture();
      this.sunbeamTex = this._createSunbeamTexture();
      this.envMap = this._createAlpineEnvMap(renderer);
    }

    // 1D gradient DataTexture for MeshToonMaterial (LinearFilter across 128 samples keeps band edges razor-clean without jaggies!)
    _createToonRamp(stops: { stop: number, val: number }[]) {
      const width = 128;
      const data = new Uint8Array(width * 4);
      for (let i = 0; i < width; i++) {
        const t = i / (width - 1);
        let val = stops[stops.length - 1].val;
        for (let s = 0; s < stops.length - 1; s++) {
          const a = stops[s];
          const b = stops[s + 1];
          if (t >= a.stop && t <= b.stop) {
            const u = b.stop === a.stop ? 0 : (t - a.stop) / (b.stop - a.stop);
            const smooth = u * u * (3 - 2 * u);
            val = a.val + (b.val - a.val) * smooth;
            break;
          }
        }
        const byte = Math.min(255, Math.max(0, Math.round(val * 255)));
        const idx = i * 4;
        data[idx] = byte;
        data[idx + 1] = byte;
        data[idx + 2] = byte;
        data[idx + 3] = 255;
      }
      const tex = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat);
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      return tex;
    }

    // Soft radial ambient occlusion / contact shadow decal (for Ada, cabins, trees)
    _createSoftShadowTexture() {
      const size = 128;
      const c = makeCanvas(size, size);
      const ctx = window.QuietAscent.canvas2D(c);
      const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
      g.addColorStop(0.0, 'rgba(12, 24, 38, 0.88)');
      g.addColorStop(0.45, 'rgba(14, 28, 44, 0.58)');
      g.addColorStop(0.78, 'rgba(16, 32, 50, 0.16)');
      g.addColorStop(1.0, 'rgba(16, 32, 50, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.sRGBEncoding;
      return tex;
    }

    // Soft volumetric sunbeam gradient texture (for Grotto morning light shafts & Cleft exit rays)
    _createSunbeamTexture() {
      const c = makeCanvas(128, 256);
      const ctx = window.QuietAscent.canvas2D(c);
      const vGrad = ctx.createLinearGradient(0, 0, 0, 256);
      vGrad.addColorStop(0.0, 'rgba(255, 245, 210, 0.0)');
      vGrad.addColorStop(0.18, 'rgba(255, 240, 192, 0.48)');
      vGrad.addColorStop(0.62, 'rgba(255, 232, 172, 0.22)');
      vGrad.addColorStop(1.0, 'rgba(255, 224, 155, 0.0)');
      ctx.fillStyle = vGrad;
      ctx.fillRect(0, 0, 128, 256);

      ctx.globalCompositeOperation = 'destination-in';
      const hGrad = ctx.createLinearGradient(0, 0, 128, 0);
      hGrad.addColorStop(0.0, 'rgba(0,0,0,0)');
      hGrad.addColorStop(0.28, 'rgba(0,0,0,0.85)');
      hGrad.addColorStop(0.5, 'rgba(0,0,0,1)');
      hGrad.addColorStop(0.72, 'rgba(0,0,0,0.85)');
      hGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
      ctx.fillStyle = hGrad;
      ctx.fillRect(0, 0, 128, 256);

      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.sRGBEncoding;
      return tex;
    }

    // Clean Alpine Sky PMREM map (used subtly by metallic brass & iron accents)
    _createAlpineEnvMap(renderer: import('three').WebGLRenderer) {
      if (!renderer || !THREE.PMREMGenerator) return null;
      const w = 256;
      const h = 128;
      const c = makeCanvas(w, h);
      const ctx = window.QuietAscent.canvas2D(c);

      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, '#1e5cb3');
      grad.addColorStop(0.3, '#5ea8e6');
      grad.addColorStop(0.49, '#f7e1bc');
      grad.addColorStop(0.58, '#4a6b4e');
      grad.addColorStop(1.0, '#1f362b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const sunGrad = ctx.createRadialGradient(w * 0.22, h * 0.24, 2, w * 0.22, h * 0.24, 34);
      sunGrad.addColorStop(0.0, 'rgba(255, 252, 232, 1.0)');
      sunGrad.addColorStop(0.3, 'rgba(255, 238, 190, 0.7)');
      sunGrad.addColorStop(1.0, 'rgba(255, 224, 165, 0.0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, w, h);

      const equirect = new THREE.CanvasTexture(c);
      equirect.mapping = THREE.EquirectangularReflectionMapping;
      equirect.encoding = THREE.sRGBEncoding;

      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      const rt = pmrem.fromEquirectangular(equirect);
      equirect.dispose();
      pmrem.dispose();
      return rt.texture;
    }
  }

  return TextureLibrary;
}
window.QuietAscent.TextureLibrary = createTexturesModule();

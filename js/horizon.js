// The country beyond the edge of the ground. Land is raised where the plan wants
// mountains and rivers then cut it down, so ridges branch, valleys join and every
// stream runs out to the lake in the west. Nothing out here can be reached.
(function (QA) {
  const { clamp, lerp, smoothstep: s } = THREE.MathUtils;
  const HALF = 3600, MID = [0, -200], REACH = 3300; // Metres: the eroded square, and how much of it is drawn.
  const LAKE = { x: -1050, z: 150, rx: 430, rz: 250, y: -9 };
  // The creek's way from the western edge to the lake [x, z, surface].
  const RIVER = [[-180, 99, 2.4], [-260, 122, .5], [-345, 92, -2], [-450, 130, -4.5], [-560, 98, -7], [-690, 140, LAKE.y]];

  function river(x, z) {
    let best = 1e9, y = 0;
    for (let i = 0; i + 1 < RIVER.length; i++) {
      const a = RIVER[i], b = RIVER[i + 1], vx = b[0] - a[0], vz = b[1] - a[1];
      const t = clamp(((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz), 0, 1);
      const d = Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t);
      if (d < best) { best = d; y = lerp(a[2], b[2], t); }
    }
    return [best, y];
  }
  const shoreOf = (x, z) => Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) + .16 * QA.Terrain.noise(x * .006, z * .006);

  // Height over a square grid, from uplift, rivers that cut in proportion to the land
  // they drain, and slopes that slide once they are too steep to stand.
  class Erosion {
    constructor(uplift, base) {
      const noise = QA.Terrain.noise;
      let n = 128, h = new Float32Array(n * n);
      for (let k = 0; k < n * n; k++) h[k] = 20 + 9 * noise(k % n * .31, (k / n | 0) * .31);
      for (const [size, years] of [[128, 40], [256, 8]]) {
        if (size !== n) { h = this._finer(h, n); n = size; }
        h = this._age(h, n, years, uplift, base);
      }
      this.n = n; this.h = h; this.step = 2 * HALF / n;
    }
    _finer(h, n) {
      const m = n * 2, out = new Float32Array(m * m), noise = QA.Terrain.noise;
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
        const x = Math.min(n - 1.001, i / 2), z = Math.min(n - 1.001, j / 2), a = x | 0, b = z | 0, u = x - a, v = z - b, k = b * n + a;
        out[j * m + i] = (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + n] * (1 - u) + h[k + n + 1] * u) * v + 420 / m * noise(i * .47, j * .47);
      }
      return out;
    }
    _age(h, n, years, uplift, base) {
      const size = n * n, step = 2 * HALF / n, to = new Int32Array(size), far = new Float32Array(size), U = new Float32Array(size), floor = new Float32Array(size), rest = new Float32Array(size);
      const first = new Int32Array(size), after = new Int32Array(size), order = new Int32Array(size), stack = new Int32Array(size), area = new Float32Array(size);
      const noise = QA.Terrain.noise;
      for (let k = 0; k < size; k++) {
        const i = k % n, j = k / n | 0, x = MID[0] + (i + .5) * step - HALF, z = MID[1] + (j + .5) * step - HALF;
        floor[k] = i && j && i < n - 1 && j < n - 1 ? base(x, z) : 0; U[k] = uplift(x, z);
        rest[k] = .74 + .30 * noise(x * .004, z * .004) + .42 * s(U[k], .9, 2);
      }
      const near = [[1, 1], [-1, 1], [n, 1], [-n, 1], [n + 1, 1.4142], [n - 1, 1.4142], [1 - n, 1.4142], [-n - 1, 1.4142]], DT = 42, CUT = .0058;
      for (let year = 0; year < years; year++) {
        first.fill(-1);
        let top = 0, count = 0;
        for (let k = 0; k < size; k++) {
          to[k] = k; area[k] = step * step;
          if (floor[k] > -900) { h[k] = floor[k]; continue; }
          let steep = 0;
          for (let q = 0; q < 8; q++) { const m = k + near[q][0], g = (h[k] - h[m]) / near[q][1]; if (g > steep) { steep = g; to[k] = m; far[k] = near[q][1] * step; } }
        }
        for (let k = 0; k < size; k++) if (to[k] !== k) { after[k] = first[to[k]]; first[to[k]] = k; }
        for (let k = 0; k < size; k++) if (to[k] === k) {
          stack[top++] = k;
          while (top) { const c = stack[--top]; order[count++] = c; for (let d = first[c]; d >= 0; d = after[d]) stack[top++] = d; }
        }
        for (let q = size - 1; q >= 0; q--) { const k = order[q]; if (to[k] !== k) area[to[k]] += area[k]; }
        // Downstream first, so each reach is cut to the level of the one below it.
        for (let q = 0; q < size; q++) {
          const k = order[q], low = h[to[k]];
          if (floor[k] > -900) continue;
          const raised = h[k] + U[k] * DT;
          if (to[k] === k) { h[k] = raised; continue; }
          const F = CUT * DT * Math.sqrt(area[k]) / far[k];
          // Hard beds stand in cliffs and soft ones lie back.
          const hard = Math.sin((low + .03 * k % 7) * .041) > .25 ? 1.35 : 1;
          h[k] = Math.min((raised + F * low) / (1 + F), low + rest[k] * hard * far[k]);
        }
      }
      return h;
    }
    at(x, z) {
      const { n, h, step } = this, u = clamp((x - MID[0] + HALF) / step - .5, 0, n - 1.001), v = clamp((z - MID[1] + HALF) / step - .5, 0, n - 1.001);
      const a = u | 0, b = v | 0, p = u - a, q = v - b, k = b * n + a;
      return (h[k] * (1 - p) + h[k + 1] * p) * (1 - q) + (h[k + n] * (1 - p) + h[k + n + 1] * p) * q;
    }
  }

  class Horizon {
    constructor(graph) {
      const { camp, mountain } = graph.plan, noise = QA.Terrain.noise;
      this.graph = graph; this.bounds = graph.plan.bounds;
      // The mountain keeps its bearing from camp, where the view of it was composed, but
      // stands three times as far away and is far larger.
      this.peak = { x: camp.x + (mountain.x - camp.x) * 3, z: camp.z + (mountain.z - camp.z) * 3 };
      const P = this.peak, arms = [[.9, 620], [2.6, 700], [4.3, 560]];
      const spires = [[1120, 175, 120], [1010, 395, 95], [1290, 470, 130], [1190, 20, 90]];
      const uplift = (x, z) => {
        const r = Math.hypot(x - 2, z - 35), wx = x + 160 * noise(x * .0018, z * .0018), wz = z + 160 * noise(x * .0018 + 50, z * .0018);
        let u = .035 + .10 * s(r, 340, 900) * (.6 + .5 * noise(x * .002, z * .002));
        u += .46 * s(r, 1000, 2500) * s(noise(wx * .00085 + 4, wz * .00085) * .5 + .5, .22, .74);
        const d = Math.hypot(wx - P.x, wz - P.z);
        const near = Math.hypot(x - P.x, z - P.z);
        let mass = 2.1 * Math.exp(-((near / 250) ** 2)) + .62 * Math.exp(-((d / 520) ** 2)) + .20 * Math.exp(-((d / 820) ** 2));
        for (const [a, len] of arms) {
          const ax = Math.cos(a), az = Math.sin(a), along = (wx - P.x) * ax + (wz - P.z) * az, off = Math.abs((wx - P.x) * -az + (wz - P.z) * ax);
          if (along > 0) mass += .5 * Math.exp(-((off / 120) ** 2)) * (1 - s(along, len * .4, len));
        }
        u += mass;
        // A row of towers over the canyon rim.
        for (const [sx, sz, w] of spires) u += .85 * Math.exp(-(((x - sx) ** 2 + (z - sz) ** 2) / (w * w)));
        // The valley to the west stays low all the way to the lake and past it.
        const [fromRiver] = river(x, z), open = Math.min(s(fromRiver, 60, 480), s(shoreOf(x, z), 1, 2));
        return u * (.06 + .94 * open) * (x < LAKE.x ? .35 + .65 * s(Math.abs(z - LAKE.z), 150, 900) : 1);
      };
      const base = (x, z) => {
        if (shoreOf(x, z) < 1) return LAKE.y - 3;
        if (x < LAKE.x && Math.abs(z - LAKE.z - 90 * noise(x * .003, 2)) < 50) return LAKE.y - 3;
        if (x > -150) return -1000;
        const [d, y] = river(x, z);
        return d < 16 ? y : -1000;
      };
      this.land = new Erosion(uplift, base);
      this._build();
    }

    edge(dx, dz) {
      const { minX, maxX, minZ, maxZ } = this.bounds;
      return Math.min((dx > 0 ? maxX : -minX) / Math.max(1e-6, Math.abs(dx)), (dz > 0 ? maxZ - 35 : 35 - minZ) / Math.max(1e-6, Math.abs(dz)));
    }
    // Height at a bearing and a distance past the rim. It leaves the ground's own edge
    // level with it, and stays low enough near by never to hide what is behind.
    height(dx, dz, edge, out) {
      const { minX, maxX, minZ, maxZ } = this.bounds, noise = QA.Terrain.noise;
      const rx = clamp(dx * edge, minX + .01, maxX - .01), rz = clamp(35 + dz * edge, minZ + .01, maxZ - .01);
      const rim = this.graph.getGroundHeight(rx, rz) ?? 40, x = dx * (edge + out), z = 35 + dz * (edge + out);
      if (out < .5) return rim - .25;
      const wx = x + 15 * noise(x * .011, z * .011), wz = z + 15 * noise(x * .011 + 30, z * .011);
      let wild = this.land.at(wx, wz);
      // Finer spurs and gullies than the rivers were worked out on.
      const rough = s(wild, 40, 260);
      for (let o = 0, a = .0085, m = 30; o < 4; o++, a *= 2.3, m *= .42) wild += rough * m * (1 - 2 * Math.abs(noise(x * a + o * 9, z * a)));
      const near = rim - 10 * s(out, 10, 150) + 7 * noise(x * .013, z * .013) * s(out, 0, 60) + 2.5 * noise(x * .05, z * .05) * s(out, 0, 20);
      let y = lerp(near, wild, s(out, 50, 430));
      const roof = Math.max(rim, 44) + 4 + .055 * out;
      if (y > roof && out < 900) y = lerp(Math.min(y, roof + 9 * Math.log(1 + (y - roof) / 9)), y, s(out, 450, 900));
      const [d, level] = x < 0 ? river(x, z) : [1e9, 0];
      if (d < 130) y = lerp(level - .5, y, s(d, 10, 130));
      if (shoreOf(x, z) < 1.02) y = Math.min(y, LAKE.y);
      return y;
    }
    // Where trees stand, 0 to 1. The painted forest and the planted one share it.
    forest(x, z, y, slope) {
      const noise = QA.Terrain.noise, patch = .5 + .5 * noise(x * .0085 + 3, z * .0085), fine = .5 + .5 * noise(x * .03, z * .03 + 8);
      const line = 205 + 90 * (patch - .5);
      return s(patch * .88 + fine * .12, .34, .42) * (1 - s(slope, .62, .98)) * (1 - s(y, line - 55, line + 25)) * s(y, LAKE.y + 1.5, LAKE.y + 6) * s(river(x, z)[0], 14, 24);
    }

    _build() {
      const A = 640, R = 124, W = A + 1, count = W * (R + 1), xyz = new Float32Array(count * 3), nor = new Float32Array(count * 3), ink = new Float32Array(count * 3);
      const flat = Math.hypot(QA.paint.SUN.x, QA.paint.SUN.z), rise = QA.paint.SUN.y / flat, sx = QA.paint.SUN.x / flat, sz = QA.paint.SUN.z / flat;
      const edges = [];
      for (let i = 0; i <= A; i++) { const a = i % A / A * Math.PI * 2; edges.push([Math.sin(a), -Math.cos(a), this.edge(Math.sin(a), -Math.cos(a))]); }
      const outs = Array.from({ length: R + 1 }, (_, j) => { const t = j / R; return REACH * (.07 * t + .93 * t ** 1.75); });
      this.rings = { A, R, W, edges, outs, xyz };
      for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) {
        const [dx, dz, edge] = edges[i], k = (j * W + i) * 3;
        xyz[k] = dx * (edge + outs[j]); xyz[k + 1] = i === A ? xyz[j * W * 3 + 1] : this.height(dx, dz, edge, outs[j]); xyz[k + 2] = 35 + dz * (edge + outs[j]);
      }
      for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) {
        const k = (j * W + i) * 3, l = (j * W + (i + A - 1) % A) * 3, r = (j * W + (i + 1) % A) * 3, a = (Math.max(0, j - 1) * W + i) * 3, b = (Math.min(R, j + 1) * W + i) * 3;
        const ux = xyz[r] - xyz[l], uy = xyz[r + 1] - xyz[l + 1], uz = xyz[r + 2] - xyz[l + 2], vx = xyz[b] - xyz[a], vy = xyz[b + 1] - xyz[a + 1], vz = xyz[b + 2] - xyz[a + 2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const len = Math.hypot(nx, ny, nz) * Math.sign(ny) || 1;
        nor[k] = nx /= len; nor[k + 1] = ny /= len; nor[k + 2] = nz /= len;
        const x = xyz[k], y = xyz[k + 1], z = xyz[k + 2];
        // Mountains throw long shadows over the country behind them.
        let sun = 1;
        if (j > 30) for (let d = 45; d < 900 && sun > 0; d *= 1.32) sun = Math.min(sun, .5 + (y + 6 + d * rise - this.land.at(x + sx * d, z + sz * d)) / (10 + d * .05));
        ink[k] = clamp(sun, 0, 1); ink[k + 1] = this.forest(x, z, y, Math.hypot(nx, nz) / Math.max(.05, ny)); ink[k + 2] = clamp(outs[j] / 400, 0, 1);
      }
      this.normals = nor; this.ink = ink;
    }

    // Ground at any point out here, read from the drawn surface itself.
    sample(x, z) {
      const { A, R, W, outs, xyz } = this.rings, dist = Math.hypot(x, z - 35), dx = x / dist, dz = (z - 35) / dist, out = dist - this.edge(dx, dz);
      if (!(out > 0) || out >= REACH) return null;
      const a = (Math.atan2(dx, -dz) / (Math.PI * 2) + 1) % 1 * A, i = Math.min(A - 1, a | 0), u = a - i;
      let j = 0; while (j < R - 1 && outs[j + 1] < out) j++;
      const v = (out - outs[j]) / (outs[j + 1] - outs[j]), k = j * W + i;
      const mix = (from, o) => lerp(lerp(from[k * 3 + o], from[k * 3 + 3 + o], u), lerp(from[(k + W) * 3 + o], from[(k + W) * 3 + 3 + o], u), v);
      return { y: mix(xyz, 1), forest: mix(this.ink, 1), sun: mix(this.ink, 0), out };
    }

    draw(scene) {
      const { paint } = QA, { A, R, W, xyz } = this.rings;
      const pos = new THREE.BufferAttribute(xyz, 3), nor = new THREE.BufferAttribute(this.normals, 3), ink = new THREE.BufferAttribute(this.ink, 3);
      const material = paint(`
        float past=ink.z;
        vec2 w=p.xz+14.*vec2(noise(p.xz*.03),noise(p.xz*.03+40.));
        float big=noise(w*.008), mid=noise(w*.035), small=noise(w*.13), rag=.55*big+.35*mid+.10*small;
        n=normalize(bed);
        // Rock in the mountain's own violet grey, in two broad tones.
        float bedding=p.y+.10*p.x-.06*p.z+70.*(noise(w*.0045)-.5), band=noise(vec2(bedding*.03,2.))*.6+mid*.4;
        vec3 bare=mix(vec3(.52,.46,.60),vec3(.66,.57,.66),edge(band,.50,.035));
        bare=mix(bare,rock(p,n,warm),1.-smoothstep(.15,.6,past));
        vec3 grass=mix(turf(p.xz,area),vec3(.50,.58,.38),smoothstep(0.,.35,past));
        float slope=1.-n.y;
        c=mix(grass,bare,edge(slope+.14*(rag-.5)+.10*smoothstep(150.,330.,p.y),.30,.02));
        // Forest is one mass with a clean edge. Only its light and shade are drawn.
        float wood=edge(ink.y+.30*(small-.5)+.2*(mid-.5),.45,.04);
        c=mix(c,vec3(.25,.42,.35),wood);
        // Snow lies on what is high and not too steep, and runs down the gullies.
        float snow=edge(p.y+110.*(rag-.5)-190.*slope+40.*(ink.x-.5)*-1.,322.,9.);
        c=mix(c,vec3(.97,.95,.95),snow);
        float beam=ink.x*sunlight(p,vec3(0.,2.,0.),2.), lit=edge(dot(n,SUN)+.06*(small-.5),.20,.07)*edge(beam,.45,.12), hot=edge(dot(n,SUN),.72,.07)*lit;
        vec3 shade=mix(vec3(.50,.55,.78),vec3(.66,.70,.95),snow);
        c*=mix(shade*(.9+.15*n.y),mix(vec3(.98,.94,.90),vec3(1.10,1.03,.92),hot),lit);
        // The river and the lake hold the light of the sky behind them.
        if(p.x<-178. && p.y<5.){
          float wet=9e9, lie=0.; ${RIVER.slice(1).map((b, i) => { const a = RIVER[i]; return `{ vec2 a=vec2(${a[0]}.,${a[1]}.),v=vec2(${b[0] - a[0]}.,${b[1] - a[1]}.); float t=clamp(dot(p.xz-a,v)/dot(v,v),0.,1.); wet=min(wet,length(p.xz-a-v*t)-mix(${(5.5 + i * 1.5).toFixed(1)},${(7 + i * 1.5).toFixed(1)},t)); }`; }).join(' ')}
          wet+=5.*(mid-.5);
          float water=max(1.-edge(wet,0.,.8),1.-edge(p.y,${(LAKE.y + .35).toFixed(2)},.12));
          vec3 v=normalize(p-cameraPosition); float ripple=noise(vec2(dot(p.xz,vec2(.02,.11)),dot(p.xz,vec2(.05,-.02))+time*.05));
          vec3 pool=mix(vec3(.25,.53,.62),horizonInk(v)*vec3(.86,.94,1.),smoothstep(-.35,-.02,v.y));
          pool=mix(pool,vec3(1.,.95,.82),edge(ripple,.84,.04)*.5);
          c=mix(c,pool,water);
        }
      `);
      const SECTORS = 16, rows = [0, 52, R];
      for (let q = 0; q < SECTORS; q++) for (let b = 0; b < 2; b++) {
        const index = [], from = A / SECTORS * q, to = A / SECTORS * (q + 1);
        for (let j = rows[b]; j < rows[b + 1]; j++) for (let i = from; i < to; i++) { const k = j * W + i; index.push(k, k + 1, k + W, k + 1, k + W + 1, k + W); }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('color', ink); g.setIndex(index);
        const lo = new THREE.Vector3(1e9, 1e9, 1e9), hi = new THREE.Vector3(-1e9, -1e9, -1e9);
        for (const k of index) for (const [o, axis] of [[0, 'x'], [1, 'y'], [2, 'z']]) { const v = xyz[k * 3 + o]; if (v < lo[axis]) lo[axis] = v; if (v > hi[axis]) hi[axis] = v; }
        g.boundingSphere = new THREE.Sphere(lo.clone().add(hi).multiplyScalar(.5), lo.distanceTo(hi) / 2);
        const mesh = new THREE.Mesh(g, material);
        mesh.matrixAutoUpdate = false; mesh.userData.noShadow = true; mesh.renderOrder = 3 + b;
        scene.add(mesh);
      }
    }

    // The sky is painted once into a panorama: cumulus banked behind the ranges and
    // long brushed cirrus above, each with a lit side and a shaded one.
    sky(renderer, scene) {
      const { paint } = QA, target = new THREE.WebGLRenderTarget(3072, 1024, { depthBuffer: false, minFilter: THREE.LinearFilter, generateMipmaps: false });
      target.texture.wrapS = THREE.RepeatWrapping;
      const P = this.peak, summit = Math.atan2(P.x, -(P.z - 35));
      const artist = new THREE.ShaderMaterial({
        uniforms: paint.uniforms, depthTest: false, depthWrite: false,
        vertexShader: 'varying vec2 at; void main(){ at=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader: `varying vec2 at; ${paint.common}
          float solid(vec3 a){ float i=floor(a.z), k=fract(a.z); k=k*k*(3.-2.*k); return mix(noise(a.xy+i*37.),noise(a.xy+(i+1.)*37.),k); }
          float puffs(vec3 a,int n){ float v=0.,w=.5; for(int o=0;o<n;o++){ v+=w*(1.-abs(2.*solid(a+float(o)*9.)-1.)); a=a*2.07+3.1; w*=.5; } return v; }
          void main(){
            float az=at.x*6.2831853, el=(at.y*1.06-.06)*1.5707963, e=max(el,0.);
            vec3 d=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el));
            float toSun=max(dot(d,SUN),0.);
            vec3 c=mix(horizonInk(d),vec3(.58,.76,.85),smoothstep(.0,.30,e));
            c=mix(c,vec3(.24,.52,.75),smoothstep(.20,.75,e)); c=mix(c,vec3(.14,.39,.66),smoothstep(.65,1.5,e));
            c+=vec3(.30,.20,.06)*pow(toSun,7.)+vec3(.5,.42,.26)*pow(toSun,90.); c=mix(c,vec3(1.,.97,.86),edge(toSun,.9989,.0003));
            // Cirrus drawn out along the wind.
            vec2 q=d.xz/(.16+d.y); q=mat2(.86,.5,-.5,.86)*q;
            float wisp=noise(q*vec2(.8,2.3)+2.6*noise(q*1.3))*.60+noise(q*vec2(2.2,7.)+1.5*noise(q*2.))*.28+noise(q*vec2(5.,17.))*.12;
            c=mix(c,vec3(1.,.95,.88),edge(wisp,.66,.14)*.46*smoothstep(.12,.42,e));
            // Cumulus: three rows, the nearest highest and largest.
            for(int row=0;row<3;row++){
              float R=float(row), base=.035+.085*R+.02*sin(az*2.+R*2.), size=mix(3.4,1.25,R/2.);
              vec3 a=vec3(vec2(sin(az),cos(az))*size*2.1,(el-base)*size*3.4+R*11.);
              float where=noise(vec2(sin(az)*1.7+R*5.+3.,cos(az)*1.7+9.)*1.3), tall=(.05+.20*R*.6)*smoothstep(.36,.75,where);
              // Leave the summit clear.
              float gap=abs(mod(az-(${f6(summit)})+3.14159,6.2831853)-3.14159); tall*=mix(.35,1.,smoothstep(.16,.5,gap));
              if(tall<.004) continue;
              float foot=base+.010*(puffs(a*.7,3)-.5); float h=(el-foot)/tall, body=puffs(a,6)+.24-.62*max(h,0.)-3.5*max(-h*tall*9.,0.);
              float mask=edge(body,.52,.025)*smoothstep(-.02,.0,el);
              vec3 toward=vec3(SUN.x*cos(az)+SUN.z*sin(az),.55,0.)*.16;
              float soft=puffs(a*.8,3), thick=puffs((a+vec3(toward.x*cos(az),-toward.x*sin(az),toward.y*1.5))*.8,3);
              float lit=edge(soft-thick+.55*(h-.34)+.10*(body-.6),.02,.07), rim=edge(soft-thick+.5*(h-.55),.14,.05)*lit;
              vec3 tone=mix(mix(vec3(.74,.73,.86),horizonInk(d),.45),vec3(.98,.90,.82),lit); tone=mix(tone,vec3(1.,.98,.93),rim);
              tone=mix(tone,horizonInk(d),.45*(1.-R*.28)*(1.-smoothstep(0.,1.,h)));
              c=mix(c,tone,mask*.94);
            }
            gl_FragColor=vec4(c,1.);
          }`,
      });
      const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
      const quad = new THREE.Mesh(tri, artist); quad.frustumCulled = false;
      const stage = new THREE.Scene(); stage.add(quad);
      renderer.setRenderTarget(target); renderer.render(stage, new THREE.Camera()); renderer.setRenderTarget(null);
      artist.dispose();
      const dome = new THREE.Mesh(new THREE.SphereGeometry(5200, 48, 24), new THREE.ShaderMaterial({
        uniforms: { ...paint.uniforms, panorama: { value: target.texture } }, side: THREE.BackSide, depthWrite: false,
        vertexShader: 'varying vec3 p; void main(){ p=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
        fragmentShader: `varying vec3 p; uniform sampler2D panorama; ${paint.common} void main(){
          vec3 d=normalize(p-cameraPosition); float el=asin(clamp(d.y,-1.,1.))/1.5707963;
          vec3 c=textureLod(panorama,vec2(atan(d.x,-d.z)/6.2831853,clamp((el+.06)/1.06,.002,.998)),0.).rgb;
          gl_FragColor=vec4(c+(hash(gl_FragCoord.xy)-.5)/255.,1.); }`,
      }));
      dome.renderOrder = 9; dome.userData.noShadow = true; dome.frustumCulled = false;
      scene.add(dome);
      return dome;
    }
  }
  const f6 = v => v.toFixed(5);
  QA.Horizon = Horizon;
})(window.QuietAscent);

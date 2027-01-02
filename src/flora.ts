// Trees. Every tree is drawn one way for as long as the game runs, whatever the distance:
// those Ada can walk among are always built from boughs, and those past the rim are always
// flat pictures of the same trees. Nothing is ever swapped, so nothing can pop.
function createFloraModule(QA: Window['QuietAscent']) {
  const { paint } = QA, { SUN, uniforms, common } = paint, V = THREE.Vector3;
  // The one change a tree makes: far enough from the eye it becomes a picture of itself. Woodland 1 never
  // shows it, as the distance there is wider than the country. It closes in once Ada is over the pass.
  const BORDER = QA.landscape.regions![0].bounds.minZ;
  const SWAP = `uniform vec2 swap; float swapAt(vec4 seat){ return seat.z>${BORDER.toFixed(1)} ? swap.x : swap.y; }`;
  const swap = new THREE.Vector2(1e4, 125);
  uniforms.swap = { value: swap };
  const CELL = (i: number) => [i % 4 / 4 + .010, ((i >> 2) + 1) / 2 - .020, .230, -.460]; // u, v at the foot, width, height

  const rng = QA.random;

  // ------------------------------------------------------------------ LEAVES
  // Boughs in a few flat greys. The grey picks an ink later, so one drawing serves every
  // season and light. 0-1 fir bough, 2-3 aspen spray, 4-5 pine tuft, 6-7 bare twigs.
  function leaves() {
    const r = rng(421), canvas = document.createElement('canvas'), S = 256;
    canvas.width = S * 4; canvas.height = S * 2;
    const ctx = window.QuietAscent.canvas2D(canvas);
    ctx.lineCap = 'round';
    const buckets = new Map<number, { v: number; w: number; pts: number[] }>();
    const line = (x0: number, y0: number, x1: number, y1: number, w: number, k: number) => {
      const v = Math.round(255 * k), rw = Math.round(w * 2) / 2, key = v * 256 + rw;
      let b = buckets.get(key);
      if (!b) buckets.set(key, b = { v, w: rw, pts: [] });
      b.pts.push(x0, y0, x1, y1);
    };
    const flush = () => {
      for (const { v, w, pts } of buckets.values()) {
        ctx.strokeStyle = `rgb(${v},${v},${v})`; ctx.lineWidth = w;
        ctx.beginPath();
        for (let i = 0; i < pts.length; i += 4) { ctx.moveTo(pts[i], pts[i + 1]); ctx.lineTo(pts[i + 2], pts[i + 3]); }
        ctx.stroke();
      }
      buckets.clear();
    };
    for (let cell = 0; cell < 8; cell++) {
      ctx.save(); ctx.translate(cell % 4 * S, (cell >> 2) * S); ctx.beginPath(); ctx.rect(10, 10, S - 20, S - 20); ctx.clip();
      const kind = cell >> 1;
      if (kind === 0) for (const [k, w, reach] of [[.30, 34, .92], [.34, 17, 1], [.62, 15, .80]]) {
        // A flat spray in two tones: a dark mass, and the lit fingers along it.
        for (let i = 0; i < 11; i++) for (const side of [-1, 1]) {
          const t = i / 11, y = S - 12 - t * (S - 52), len = reach * (100 * Math.pow(Math.sin(Math.PI * Math.min(1, .16 + t * .86)), .75) + 8) * (.82 + .28 * r());
          const x1 = S / 2 + side * len, y1 = y - len * (.46 + .25 * t) + r() * 8, mx = S / 2 + side * len * .5, my = y - len * .12;
          line(S / 2, y, mx, my, w, k); line(mx, my, x1, y1, w * .7, k);
        }
        flush();
      }
      if (kind === 1) for (let i = 0; i < 80; i++) {
        const a = r() * 6.283, d = Math.sqrt(r()) * (82 + 24 * Math.sin(a * 3 + cell)), x = S / 2 + Math.cos(a) * d, y = S * .47 + Math.sin(a) * d * .98, size = 17 + r() * 9;
        const k = i < 48 ? .34 : .66, v = Math.round(255 * k);
        ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.beginPath(); ctx.ellipse(x, y, size, size * .78, r() * 3, 0, 6.283); ctx.fill();
      }
      if (kind === 2) {
        for (let i = 0; i < 26; i++) {
          const a = r() * 6.283, d = Math.sqrt(r()) * 74, x = S / 2 + Math.cos(a) * d, y = S * .5 + Math.sin(a) * d * .7, k = i < 15 ? .30 : .62;
          for (let j = 0; j < 9; j++) { const t = j / 9 * 6.283 + r() * .3, len = 30 + r() * 20; line(x, y, x + Math.cos(t) * len, y + Math.sin(t) * len * .8 - 8, 12, k); }
        }
        flush();
      }
      if (kind === 3) { line(S / 2, S, S / 2 + 8, 70, 5, .1); for (let i = 0; i < 12; i++) { const y = S - 30 - i * 15, side = i % 2 ? 1 : -1, len = 90 * (1 - i / 16) * (.6 + .5 * r()); line(S / 2, y, S / 2 + side * len, y - len * .6, 3.4, .12 + .1 * r()); } flush(); }
      ctx.restore();
    }
    const t = new THREE.CanvasTexture(canvas);
    t.flipY = false; t.anisotropy = 4;
    return t;
  }

  // ------------------------------------------------------------------ MODELS
  // `gold` chooses the inks. 1.5 is a dead tree.
  interface TreeKindSpec {
    name: string;
    gold: number;
    seed: number;
    start?: number;
    bulk?: number;
    tiers?: number;
    power?: number;
    pitch?: number;
    droop?: number;
    old?: boolean;
    limbs?: number;
    from?: number;
    wide?: number;
    clusters?: number;
    dead?: boolean;
    girth?: number;
    fluted?: boolean;
  }

  const KINDS: TreeKindSpec[] = [
    { name: 'hemlock', gold: 0, seed: 11, start: .37, bulk: .170, tiers: 8, power: .62, pitch: -.46, droop: -.34 }, // Old woods: bare below.
    { name: 'spruce', gold: 0, seed: 57, start: .07, bulk: .185, tiers: 11, power: .88, pitch: -.34, droop: -.18 },  // Open hills: skirted.
    { name: 'pine', gold: 0, seed: 23, old: true },
    { name: 'aspen', gold: 1, seed: 5, limbs: 8, from: .38, wide: .165, clusters: 30 },
    { name: 'snag', gold: 0, seed: 31, dead: true },
    // The old forest. `giant` marks the bark as well: thick, ribbed and mossy at the foot.
    { name: 'giant', gold: .25, seed: 83, start: .40, bulk: .105, tiers: 15, power: .5, pitch: -.30, droop: -.30, girth: .034, fluted: true },
    { name: 'cedar', gold: .25, seed: 19, start: .24, bulk: .23, tiers: 9, power: .42, pitch: -.12, droop: -.26, girth: .05, fluted: true },
  ];
  // One tree, a metre tall. ink: openness inside the crown, how freely it moves, bark or leaf.
  function model(k: TreeKindSpec) {
    const r = rng(k.seed), xyz: number[] = [], nor: number[] = [], uv: number[] = [], ink: number[] = [], idx: number[] = [];
    const vert = (p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, a: number, b: number, c: number) => { xyz.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(u, v); ink.push(a, b, c); return xyz.length / 3 - 1; };
    const bend = k.gold > .5 || k.old ? .014 : .004, lean = [(r() - .5) * .07, (r() - .5) * .07], girth = k.girth || (k.old ? .027 : k.gold ? .017 : .0225);
    const stem = (t: number) => new V(lean[0] * t * t + bend * Math.sin(t * 8 + k.seed), t, lean[1] * t * t + bend * Math.cos(t * 7 + k.seed));
    const tube = (at: (t: number) => THREE.Vector3, wide: (t: number) => number, rings: number, sides: number, flute = 0) => {
      const start = xyz.length / 3;
      for (let j = 0; j <= rings; j++) for (let i = 0; i <= sides; i++) {
        const t = j / rings, a = i / sides * Math.PI * 2, n = new V(Math.cos(a), 0, Math.sin(a));
        vert(at(t).addScaledVector(n, wide(t) * (1 + flute * Math.exp(-t * 15) * (.5 + .5 * Math.cos(a * 7 + 1.3 * Math.sin(a * 2 + k.seed))))), n, i / sides, t, 1, 0, 1);
      }
      for (let j = 0; j < rings; j++) for (let i = 0; i < sides; i++) { const a = start + j * (sides + 1) + i, b = a + sides + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    };
    // The flare of the roots sinks into the ground, so no slope shows its foot.
    const top = k.dead ? .62 : 1;
    if (k.fluted) tube((t: number) => { const y = t ** 2.2 * 1.03 - .03, p = stem(Math.max(0, y)); p.y = y; return p; },
      (t: number) => girth * (1.02 - .97 * t ** 2.2) * (1 + .42 * Math.exp(-(t ** 2.2) * 42)), 11, 21, .5);
    else tube((t: number) => { const y = (t * 1.12 - .12) * top, p = stem(Math.max(0, y)); p.y = y; return p; },
      (t: number) => girth * (1.06 - t * (k.dead ? .7 : 1)) * (1 + 1.3 * Math.exp(-Math.max(0, t - .1) * 30)), 4, 7);
    const card = (cell: number, base: THREE.Vector3, out: THREE.Vector3, side: THREE.Vector3, len: number, wide: number, droop: number, inner: number, outer: number, normal: (p: THREE.Vector3) => THREE.Vector3) => {
      const [u, v, w, h] = CELL(cell), flip = r() < .5, ids: number[] = [];
      for (let j = 0; j <= 2; j++) {
        const t = j / 2, c = base.clone().addScaledVector(out, len * t); c.y += droop * len * t * t;
        for (const s of [-.5, .5]) { const p = c.clone().addScaledVector(side, wide * s); ids.push(vert(p, normal(p), u + w * (flip ? .5 - s : .5 + s), v + h * t, inner + (outer - inner) * t, t, 0)); }
      }
      for (const q of [0, 2]) idx.push(ids[q], ids[q + 1], ids[q + 2], ids[q + 2], ids[q + 1], ids[q + 3]);
    };
    const clump = (at: THREE.Vector3, size: number, centre: THREE.Vector3, spread: number, cell: number) => {
      for (let q = 0; q < 3; q++) {
        const a = q * 1.05 + r() * .5, tilt = (r() - .5) * .8, out = new V(Math.sin(tilt) * Math.cos(a + 1.57), Math.cos(tilt), Math.sin(tilt) * Math.sin(a + 1.57)), side = new V(Math.cos(a), 0, Math.sin(a));
        const base = at.clone().addScaledVector(out, -size * .5), deep = clamp01(at.distanceTo(centre) / spread);
        card(cell + (r() < .5 ? 0 : 1), base, out, side, size, size * 1.1, 0, .35 + .4 * deep, .6 + .4 * deep, p => p.clone().sub(centre).multiplyScalar(1 / spread).add(p.clone().sub(at).multiplyScalar(.9 / size)).add(new V(0, .12, 0)).normalize());
      }
    };
    if (k.tiers) {
      const start = k.start!, bulk = k.bulk!, power = k.power!, pitch0 = k.pitch!, droop0 = k.droop!;
      // Skirts of boughs, each overhanging the next with a gap of shade between.
      for (let i = 0; i < k.tiers; i++) {
        const f = (i + (r() - .5) * .35) / k.tiers, t = start + (1 - start) * Math.pow(Math.max(0, f), .93), reach = bulk * Math.pow(1 - f, power) * (.86 + .3 * r()) + .020, n = f > .75 ? 4 : 6;
        for (let j = 0; j < n; j++) {
          if (i < 2 && r() < .35) continue;
          const a = (j + r() * .7) / n * Math.PI * 2 + i * 2.4, len = reach * (.84 + .34 * r()), pitch = pitch0 + .85 * f + (r() - .5) * .16;
          const out = new V(Math.cos(a) * Math.cos(pitch), Math.sin(pitch), Math.sin(a) * Math.cos(pitch)), flat = new V(-Math.sin(a), 0, Math.cos(a)), up = out.clone().cross(flat).normalize();
          const roll = (r() - .5) * .9, side = flat.multiplyScalar(Math.cos(roll)).addScaledVector(up, Math.sin(roll));
          card(r() < .5 ? 0 : 1, stem(Math.min(.985, t + (r() - .5) * .012)), out, side, len, len * 1.45 + .014, droop0 * (1 - f), .12, 1,
            p => { const c = stem(p.y); return new V(p.x - c.x, .055 + .03 * f, p.z - c.z).normalize(); });
        }
      }
      for (let i = 0; i < 3; i++) { const a = i * 1.05; card(0, stem(.93), new V(0, 1, 0), new V(Math.cos(a), 0, Math.sin(a)), .078, .034, 0, .8, 1, () => new V(Math.cos(a), .8, Math.sin(a)).normalize()); }
    } else if (k.old) {
      // A weathered pine: bare below, then flat plates of needles on crooked limbs.
      for (let i = 0; i < 10; i++) {
        const f = i / 10, t = .42 + .54 * f, a = i * 2.4 + r(), reach = .19 * Math.pow(1 - f, .55) * (.6 + .6 * r()) + .012, from = stem(t), to = from.clone().add(new V(Math.cos(a) * reach, .03 + .05 * r(), Math.sin(a) * reach));
        tube(s => from.clone().lerp(to, s), (s: number) => .0075 * (1.2 - s) * (1 - f * .6), 2, 4);
        for (let q = 0; q < 3; q++) { const at = from.clone().lerp(to, .55 + .5 * q / 3).add(new V((r() - .5) * .07, .012 + r() * .02, (r() - .5) * .07)); clump(at, .125 + .04 * r(), new V(0, t - .03, 0), .2, 4); }
      }
      clump(stem(.97), .12, stem(.90), .1, 4);
    } else if (k.dead) {
      for (let i = 0; i < 15; i++) { const t = .2 + .4 * i / 15, a = i * 2.4, pitch = .25 - r() * .5, out = new V(Math.cos(a) * Math.cos(pitch), Math.sin(pitch), Math.sin(a) * Math.cos(pitch)), to = .05 + .09 * r(), from = stem(t); tube((s: number) => from.clone().addScaledVector(out, to * s), (s: number) => .0042 * (1.1 - s), 1, 4); }
    } else {
      const centre = new V(0, .68, 0), limbs: [THREE.Vector3, THREE.Vector3][] = [], limbCount = k.limbs!, fromY = k.from!, wide0 = k.wide!, clusters = k.clusters!;
      for (let i = 0; i < limbCount; i++) {
        const t = fromY + (.90 - fromY) * i / limbCount, a = i * 2.4 + r(), reach = (wide0 * (1.15 - .75 * Math.abs(t - .55))) * (.7 + .5 * r()), from = stem(t), to = from.clone().add(new V(Math.cos(a) * reach, .07 + .07 * r(), Math.sin(a) * reach));
        tube(s => from.clone().lerp(to, s), (s: number) => .0052 * (1.15 - s), 2, 4); limbs.push([from, to]);
      }
      for (let i = 0; i < clusters; i++) {
        const [from, to] = limbs[i % limbs.length], high = i % 6 === 0, at = high ? stem(.74 + .22 * r()) : from.clone().lerp(to, .4 + .75 * r());
        at.add(new V((r() - .5) * .06, (r() - .5) * .07, (r() - .5) * .06)); clump(at, .165 + .05 * r(), centre, wide0 * 1.9, 2);
      }
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(ink, 3)); g.setIndex(idx);
    return g;
  }
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

  // ------------------------------------------------------------------- INKS
  // own: turn, hue, strength, gold. `v` is how bright a mark is, bark below .2.
  const skin = `
    vec3 ramp(float k,vec3 a,vec3 b,vec3 c,vec3 d){ vec3 o=mix(a,b,edge(k,.24,.035)); o=mix(o,c,edge(k,.50,.035)); return mix(o,d,edge(k,.79,.035)); }
    vec3 leafInk(float k,vec4 own){
      vec3 fir=ramp(k,vec3(.14,.29,.28),vec3(.19,.37,.31),vec3(.30,.50,.34),vec3(.40,.59,.37));
      fir*=mix(vec3(.95,.99,1.06),vec3(1.09,1.03,.92),own.y);
      vec3 gold=ramp(k,vec3(.66,.52,.22),vec3(.80,.63,.24),vec3(.94,.75,.30),vec3(.99,.84,.42));
      gold*=mix(vec3(.97,1.01,.96),vec3(1.03,.94,.88),own.y);
      return mix(fir,gold,step(.5,own.w))*own.z;
    }
    bool giant(vec4 own){ return own.w>.1 && own.w<.5; }
    vec3 barkInk(float k,vec4 own){ if(giant(own)) return mix(vec3(.25,.17,.16),vec3(.60,.38,.28),k); return own.w>.5 ? mix(vec3(.46,.44,.50),vec3(.95,.89,.76),k) : mix(vec3(.27,.20,.20),vec3(.60,.42,.32),k); }
    void leafOrBark(vec3 m,float v,float beam,vec4 area){
      n=m; float ndl=dot(m,SUN), tone=clamp((v-.3)/.7,0.,1.); tone=mix(tone,.42,.75*smoothstep(25.,140.,distance(p,cameraPosition))); // Far trees are flat shapes.
      if(v<.22){ float lit=edge(ndl,.12,.10)*beam; c=barkInk(clamp(v*3.2*.55+lit*.5,0.,1.),own)*mix(vec3(.74,.80,1.02),vec3(1.),lit); }
      else { float lit=edge(ndl+.55*(tone-.5),.10,.13)*beam; c=leafInk(.10+.50*tone+.36*lit,own)*mix(vec3(.84,.92,1.10),vec3(1.03,1.,.95),lit);
        // Leaves between the sun and the eye light up at their edges.
        float glow=pow(max(dot(normalize(p-cameraPosition),SUN),0.),5.)*beam*edge(tone,.55,.2); c+=c*glow*.28; }
    }`;
  const cut = `cover=clamp((cover-.45)/max(fwidth(cover),.0001)+.5,0.,1.); if(cover<.06) discard;`;
  const done = `c=lamp(c,p,area.r); gl_FragColor=vec4(air(c,p),cover);`;
  const FRAME = [.30, -.03, 1.05], SHEET = 1024; // One sheet: four portraits over four stands.

  type TreeInstance = [number, number, number, number, number, number, number, number];
  interface FloraKind extends TreeKindSpec { model: THREE.InstancedBufferGeometry; list: TreeInstance[] }
  interface FloraCell { mesh: THREE.Mesh; face: THREE.Mesh; home: boolean; x: number; z: number; r: number }
  interface FloraWorld { scene: THREE.Scene; textures: { renderer: THREE.WebGLRenderer }; vistaCeiling(x: number, z: number): number }
  interface FloraHorizon { place(u: number, out: number): [number, number]; sample(x: number, z: number): { y: number; forest: number } | null }
  interface FloraTreeInput { kind?: string; type: string; x: number; y: number; z: number; scale?: number }

  class Flora {
    world: FloraWorld;
    scene: THREE.Scene;
    renderer: THREE.WebGLRenderer;
    kinds: FloraKind[];
    near!: THREE.ShaderMaterial;
    nearShadow!: THREE.ShaderMaterial;
    far!: (stand: boolean, face?: boolean) => THREE.ShaderMaterial;
    portrait!: THREE.WebGLRenderTarget;
    faces!: THREE.WebGLRenderTarget;
    _posed!: (i: number) => THREE.Scene;
    _flat?: THREE.InstancedBufferGeometry;
    _face?: THREE.ShaderMaterial;
    cells: FloraCell[] = [];
    _reflVis: boolean[] = [];
    _savedSwapX = 0;
    _savedSwapY = 0;
    beyond = 0;

    // `trees` are the ones Ada can walk among. `horizon` says where the rest may grow.
    constructor(world: FloraWorld, trees: FloraTreeInput[], horizon: FloraHorizon) {
      this.world = world; this.scene = world.scene; this.renderer = world.textures.renderer;
      uniforms.leaves.value = leaves();
      this.kinds = KINDS.map(k => ({ ...k, model: model(k), list: [] }));
      const r = rng(77);
      for (const t of trees) {
        const kind = this.kinds.find(k => k.name === t.kind);
        if (!kind) continue;
        const h = (t.scale ?? 1) * (t.type === 'pineTree' ? 8.2 : 9.2);
        const look = this._look(t.x, t.z, r, kind.gold);
        kind.list.push([t.x, t.y, t.z, h, look[0], look[1], look[2], look[3]]);
      }
      this._materials(); this._portraits(); this._faces(); this._near(); this._beyond(horizon);
    }
    // Hue drifts from grove to grove, with a little difference from tree to tree.
    _look(x: number, z: number, r: () => number, gold: number): [number, number, number, number] {
      if (gold === .25) return [r() * 6.283, .35 + .4 * r(), .90 + .07 * r(), gold];
      const grove = .5 + .5 * QA.Terrain.noise(x * .021 + 9, z * .021);
      return [r() * 6.283, clamp01(grove * .95 + (r() - .5) * .12), .97 + .06 * r(), gold];
    }

    _materials() {
      const wind = (high: string) => `{ float gust=sin(time*1.1+seat.x*.21+seat.z*.17)*.6+sin(time*2.3+seat.x)*.25; float y_=${high}; p.xz+=vec2(.8,.45)*gust*y_*y_*.012*seat.w; }`;
      this.near = paint(`vec3 nb=normalize(bed); float beam=(ink.z>.5 && dot(nb,SUN)<-.15) ? 0. : sunlight(p,nb*5.,5.); leafOrBark(nb,ink.z>.5?bark:.3+.7*clamp(tone*.72+.42*ink.x-.10+.22*(thin-.5),0.,1.),beam,area);
      if(ink.z>.5 && giant(own)){ float up=self.y*50., shade=.5-.5*dot(nb.xz,normalize(SUN.xz));
        // Moss is one growth from the foot, higher on the shaded side, and its edge runs up the ridges of the bark. Above it the trunk is bare.
        float line=.3+1.9*shade*shade+1.8*noise(vec2(st.x*9.,own.x*7.))*shade+1.7*(noise(vec2(st.x*44.,up*.25))-.5)+1.3*(noise(vec2(st.x*110.,up*.5))-.5);
        c=mix(c,mix(c,moss(p.xz+up)*mix(vec3(.55,.62,.70),vec3(.94,.92,.84),beam*edge(dot(nb,SUN),.1,.1)),.82),edge(line-up,0.,.3)); }`, {
        alphaToCoverage: true,
        declare: 'attribute vec4 seat, look; flat varying vec4 own; flat varying float thin, kept; varying vec3 self; ' + SWAP,
        vertex: `kept=1.-smoothstep(-4.,16.,distance(seat.xz,cameraPosition.xz)-swapAt(seat)); float co=cos(look.x),si=sin(look.x); mat3 turn=mat3(co,0.,si,0.,1.,0.,-si,0.,co); self=position; thin=hash(vec2(float(gl_VertexID/6),look.x));
          p=turn*position*seat.w*step(.001,kept)+seat.xyz; bed=turn*normal; own=look; ${wind('position.y')}
          p+=bed*color.y*(1.-color.z)*sin(time*(2.6+look.z)+position.x*40.+position.y*31.)*.02;`,
        head: `flat varying vec4 own; flat varying float thin, kept; varying vec3 self; uniform vec3 ada; ${skin}`,
        early: `float cover=1., tone=0., bark=0.; if(kept<1. && (kept<=thin || ink.z>.5 && kept<.3)) discard;
          if(ink.z<.5){ vec4 t=texture2D(leaves,st); cover=t.a; tone=t.r/max(t.a,.01); cover*=1.+.18*min(3.,log2(max(fwidth(st.x)*1024.,1.))); ${cut} }
          else { float g=noise(vec2(st.x*13.,self.y*own.z*9.)); if(giant(own)) g=noise(vec2(st.x*44.+noise(vec2(st.x*9.,self.y*30.))*2.,self.y*16.)); bark=.02+.16*g; if(own.w>.5) bark=.17-.15*edge(noise(vec2(st.x*3.,self.y*46.)),.70,.05); }
          // No bough crosses the lens, or comes between the eye and Ada.
          if(ink.z<.5){ vec3 v=p-cameraPosition; float d2=dot(v,v); if(d2<144.){ vec3 to=ada-cameraPosition; float len=length(to), along=dot(v,to)/len; cover*=smoothstep(2.4,4.6,sqrt(d2)); if(along<len-.6) cover*=smoothstep(.6,1.7,length(v-to/len*along)); } }`,
        finish: done,
      });
      // Depth-only shadow material for castShadows: avoids running the full foliage shader or recompiling this.near.
      this.nearShadow = new THREE.ShaderMaterial({
        uniforms: { leaves: uniforms.leaves }, vertexColors: true, side: THREE.DoubleSide, colorWrite: false,
        vertexShader: `
          attribute vec4 seat, look; varying vec2 st; flat varying float thin, isBark;
          float hash(vec2 a){ vec3 q=fract(vec3(a.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
          void main(){
            float co=cos(look.x),si=sin(look.x); mat3 turn=mat3(co,0.,si,0.,1.,0.,-si,0.,co);
            thin=hash(vec2(float(gl_VertexID/6),look.x)); isBark=color.z; st=uv;
            vec3 p=turn*position*seat.w+seat.xyz;
            gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
          }`,
        fragmentShader: `
          uniform sampler2D leaves; varying vec2 st; flat varying float thin, isBark;
          void main(){ if(isBark<.5 && (thin>.50 || texture2D(leaves,st).a<.45)) discard; }`,
      });
      // Pictures turn to face the eye. look.x picks which one.
      this.far = (stand: boolean, face = false) => paint(`float beam=${stand ? 'cloudLight(p)' : 'sunlight(p,own4*20.,8.)'}; vec3 m=vec3(turn.x*q.x-turn.y*q.z,q.y,turn.y*q.x+turn.x*q.z); leafOrBark(normalize(m),v,beam,area);`, {
        alphaToCoverage: true, uniforms: { ...uniforms, portrait: { value: (face ? this.faces : this.portrait).texture } },
        declare: 'attribute vec4 seat, look; flat varying vec4 own; flat varying vec2 turn; varying vec2 at; varying vec3 own4; flat varying float kept; ' + SWAP,
        vertex: `
          vec2 to=normalize(cameraPosition.xz-seat.xz); vec3 side=vec3(to.y,0.,-to.x); own=look; turn=to;
          float up=mix(.02,.98,position.y), y=mix(${FRAME[1]},${FRAME[2].toFixed(2)},up), pick=look.x;
          ${stand ? `p=seat.xyz+side*position.x*seat.w*${(FRAME[2] - FRAME[1]).toFixed(3)}+vec3(0.,y*seat.w,0.); at=vec2((mod(pick,2.)+position.x*.49+.5)*.5,(floor(pick*.5)+up)*.25);`
          : `p=seat.xyz+side*position.x*${FRAME[0]}*seat.w+vec3(0.,y*seat.w,0.); at=vec2((pick+position.x*.49+.5)*${face ? 1 / KINDS.length : .25},${face ? 'up' : '.5+up*.5'});`}
          kept=${face ? 'smoothstep(-22.,0.,distance(seat.xz,cameraPosition.xz)-swapAt(seat))' : '1.'}; if(kept<=0.) p=seat.xyz;
          own4=vec3(to.x,.6,to.y)*.35; ${wind('max(y,0.)')}`,
        head: `flat varying vec4 own; flat varying vec2 turn; varying vec2 at; varying vec3 own4; flat varying float kept; uniform sampler2D portrait; ${skin}`,
        early: `if(kept<1. && hash(floor(gl_FragCoord.xy*.5)+own.x)>kept) discard; vec4 t=texture2D(portrait,at); float cover=t.a*(1.+.16*log2(max(fwidth(at.y)*${SHEET}.,1.))); ${cut}
          t.rgb/=max(t.a,.01); vec3 q=vec3(t.r*2.-1.,0.,t.g*2.-1.); q.y=sqrt(max(0.,1.-dot(q,q)))*.8; float v=t.b;`,
        finish: done,
      });
    }

    _portraits() {
      const gl = this.renderer, target = this.portrait = new THREE.WebGLRenderTarget(SHEET, SHEET, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
      const shot = new THREE.ShaderMaterial({ uniforms, vertexColors: true, side: THREE.DoubleSide,
        vertexShader: 'varying vec3 ink,bed; varying vec2 st; void main(){ ink=color; bed=mat3(modelMatrix)*normal; st=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec3 ink,bed; varying vec2 st; uniform sampler2D leaves;
          void main(){ float v=.12; if(ink.z<.5){ vec4 t=texture2D(leaves,st); if(t.a<.45) discard; v=.3+.7*clamp(t.r/t.a*.72+.42*ink.x-.10,0.,1.); }
            vec3 m=normalize(bed); gl_FragColor=vec4(m.xz*.5+.5,v,1.); }` });
      this._posed = (i: number) => { scene.clear(); add(i, 0, 0, 1, i * 1.7); return scene; };
      const scene = new THREE.Scene(), old = gl.getClearColor(new THREE.Color()), alpha = gl.getClearAlpha(), auto = gl.autoClear;
      const add = (i: number, x = 0, z = 0, size = 1, turn = 0) => {
        const g = new THREE.BufferGeometry(), from = this.kinds[i].model;
        for (const a of ['position', 'normal', 'uv', 'color']) g.setAttribute(a, from.attributes[a]); g.setIndex(from.index);
        const m = new THREE.Mesh(g, shot); m.frustumCulled = false; m.position.set(x, 0, z); m.scale.setScalar(size); m.rotation.y = turn; scene.add(m);
      };
      const [half, foot, head] = FRAME, r = rng(6), snap = (x: number, y: number, w: number, h: number, wide: number) => {
        const cam = new THREE.OrthographicCamera(-wide, wide, head, foot, .1, 8);
        cam.position.set(4, 0, 0); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
        target.viewport.set(x, y, w, h); gl.setRenderTarget(target); gl.render(scene, cam);
      };
      gl.setClearColor(0, 0); gl.autoClear = false; gl.setRenderTarget(target); gl.clear();
      for (let i = 0; i < 4; i++) { scene.clear(); add([1, 1, 0, 3][i], 0, 0, 1, i * 1.7); snap(i * 256, 512, 256, 512, half); }
      for (let i = 0; i < 4; i++) {
        scene.clear();
        for (let j = 0; j < 9; j++) { const off = (j / 8 - .5) * 1.66; add(i === 3 ? 3 : j % 4 ? 1 : 0, (r() - .5) * 2, off, (.62 + .36 * r()) * (1 - .4 * Math.abs(off)), r() * 6.28); }
        snap(i % 2 * 512, (i >> 1) * 256, 512, 256, head - foot);
      }
      target.viewport.set(0, 0, SHEET, SHEET); gl.setRenderTarget(null); gl.setClearColor(old, alpha); gl.autoClear = auto;
    }

    // One picture of every kind, for a tree too far off for its boughs to be told apart.
    _faces() {
      const gl = this.renderer, n = KINDS.length, target = this.faces = new THREE.WebGLRenderTarget(256 * n, 512, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
      const old = gl.getClearColor(new THREE.Color()), alpha = gl.getClearAlpha(), auto = gl.autoClear, [half, foot, head] = FRAME;
      gl.setClearColor(0, 0); gl.autoClear = false; gl.setRenderTarget(target); gl.clear();
      for (let i = 0; i < n; i++) {
        const scene = this._posed(i), cam = new THREE.OrthographicCamera(-half, half, head, foot, .1, 8);
        cam.position.set(4, 0, 0); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
        target.viewport.set(i * 256, 0, 256, 512); gl.setRenderTarget(target); gl.render(scene, cam);
      }
      target.viewport.set(0, 0, 256 * n, 512); gl.setRenderTarget(null); gl.setClearColor(old, alpha); gl.autoClear = auto;
    }

    _card() {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      return g;
    }
    // Trees never move, so each neighbourhood is one fixed batch that the eye either faces or not.
    _batch(list: TreeInstance[], from: THREE.BufferGeometry, material: THREE.Material) {
      const g = new THREE.InstancedBufferGeometry(), seat = new Float32Array(list.length * 4), look = new Float32Array(list.length * 4), lo = new V(1e9, 1e9, 1e9), hi = new V(-1e9, -1e9, -1e9);
      for (const a in from.attributes) g.setAttribute(a, from.attributes[a]); g.setIndex(from.index);
      list.forEach((d, i: number) => { for (let k = 0; k < 4; k++) { seat[i * 4 + k] = d[k]; look[i * 4 + k] = d[k + 4]; } const at = new V(d[0], d[1] + d[3] / 2, d[2]); lo.min(at); hi.max(at); });
      g.setAttribute('seat', new THREE.InstancedBufferAttribute(seat, 4)); g.setAttribute('look', new THREE.InstancedBufferAttribute(look, 4)); g.instanceCount = list.length;
      g.boundingSphere = new THREE.Sphere(lo.clone().add(hi).multiplyScalar(.5), lo.distanceTo(hi) / 2 + 20);
      const mesh = new THREE.Mesh(g, material); mesh.matrixAutoUpdate = false; this.scene.add(mesh);
      return mesh;
    }
    _near() {
      for (const kind of this.kinds) {
        const cells = new Map<number, TreeInstance[]>();
        for (const d of kind.list) { const key = Math.floor(d[0] / 48) * 128 + Math.floor(d[2] / 48); let list = cells.get(key); if (!list) { list = []; cells.set(key, list); } list.push(d); }
        for (const list of cells.values()) {
          const mesh = this._batch(list, kind.model, this.near);
          mesh.renderOrder = 1;
          mesh.userData.shadowMaterial = this.nearShadow;
          const face = this._batch(list.map((d): TreeInstance => [d[0], d[1], d[2], d[3], this.kinds.indexOf(kind), d[5], d[6], d[7]]), this._flat ??= this._card(), this._face ??= this.far(false, true));
          face.renderOrder = 2; face.userData.noShadow = true;
          this.cells.push({ mesh, face, home: list[0][2] > BORDER, x: mesh.geometry.boundingSphere!.center.x, z: mesh.geometry.boundingSphere!.center.z, r: mesh.geometry.boundingSphere!.radius });
        }
      }
      this._reflVis = [];
    }

    // Forest past the rim: single trees close by, then stands. The slopes behind are painted
    // the same colour, so these only have to give the forest its skyline.
    _beyond(horizon: FloraHorizon) {
      const r = rng(2024), SECTORS = 12, single: (TreeInstance[] | undefined)[] = [], stands: (TreeInstance[] | undefined)[] = [], card = this._card(); this.beyond = 0;
      const grow = (batches: (TreeInstance[] | undefined)[], count: number, near: number, far: number, stand: boolean) => {
        for (let i = 0; i < count; i++) {
          const u = r(), [x, z] = horizon.place(u, Math.sqrt(near * near + r() * (far * far - near * near)));
          const at = horizon.sample(x, z); if (!at || r() > at.forest) continue;
          const roof = this.world.vistaCeiling(x, z) - at.y; if (roof < 5) continue;
          // One golden hillside, across the lake valley.
          const gold = Math.hypot(x + 420, z - 330) < 95, look = this._look(x, z, r, gold ? 1 : 0), h = Math.min(roof, stand ? 15 + 7 * r() : 11 + 8 * r());
          look[0] = gold ? 3 : Math.floor(r() * 3);
          (batches[Math.floor(u * SECTORS)] ??= []).push([x, at.y - .5 - (stand ? 1 + h * .05 : 0), z, h, look[0], look[1], look[2], look[3]]);
        }
      };
      grow(single, 4000, 4, 230, false); grow(stands, 8000, 200, 1050, true);
      for (const [batches, material] of [[single, this.far(false)], [stands, this.far(true)]] as [(TreeInstance[] | undefined)[], THREE.ShaderMaterial][]) for (const list of batches) if (list) {
        const mesh = this._batch(list, card, material); mesh.userData.noShadow = true; mesh.renderOrder = 2; this.beyond += list.length;
      }
    }

    // Which neighbourhoods are solid, which are pictures, and which are changing over.
    update({ x, z }: XZ) {
      const near = swap.y, home = swap.x = near + Math.max(0, z - BORDER + 30) * 10;
      for (const c of this.cells) {
        const d = Math.hypot(c.x - x, c.z - z), at = c.home ? home : near;
        c.mesh.visible = d - c.r < at + 16; c.face.visible = d + c.r > at - 22;
      }
    }

    // During planar lake reflections, render all trees as 1-quad portraits instead of 3D fluted boughs.
    setReflectionMode(on: boolean) {
      if (!this.cells) return;
      if (on) {
        this._savedSwapX = swap.x;
        this._savedSwapY = swap.y;
        swap.set(0, 0);
        const vis = this._reflVis;
        vis.length = this.cells.length * 2;
        for (let i = 0; i < this.cells.length; i++) {
          const c = this.cells[i];
          vis[i * 2] = c.mesh.visible; vis[i * 2 + 1] = c.face.visible;
          c.mesh.visible = false; c.face.visible = true;
        }
      } else {
        swap.set(this._savedSwapX, this._savedSwapY);
        const vis = this._reflVis;
        for (let i = 0; i < this.cells.length; i++) {
          const c = this.cells[i];
          c.mesh.visible = vis[i * 2]; c.face.visible = vis[i * 2 + 1];
        }
      }
    }

    // While the sun is cast, trees are cut out hard and half their boughs let light through.
    standForShadows(on: boolean) { this.near.alphaToCoverage = !on; }
  }
  return Flora;
}
window.QuietAscent.Flora = createFloraModule(window.QuietAscent);

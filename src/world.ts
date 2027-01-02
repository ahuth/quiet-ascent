function createWorldModule() {

  const mulberry32 = window.QuietAscent.random;

  const { paint } = window.QuietAscent, { SUN, SPAN, CENTER, CELLS, uniforms, face } = paint;
  // One direction across the redwood trails. Turning individual rays at bends makes them cross.
  const SHAFT = { x: (SUN.x + SUN.z) * Math.SQRT1_2, y: SUN.y, z: (SUN.z - SUN.x) * Math.SQRT1_2 };
  const rgb = (n: number) => [n >> 16, (n >> 8) & 255, n & 255].map(v => v / 255);

  // Ground. ink.x: metres from the tread. ink.y: gravel and bare rock. ink.z: cut rock.
  const soil = `
    n=normalize(bed); vec2 a=p.xz; float mark=noise(a*1.1);
    c=turf(a,area);
    // The trail is one clear pale ribbon, with a darker lip where the turf stops.
    float off=ink.x*8.-4.+(mark-.5)*.7, worn=1.-edge(off,0.,.10);
    float lip=mix(.86,1.,edge(off,.42,.14));
    if(worn>.001){
      vec3 earth=mix(vec3(.80,.58,.40),vec3(1.,.86,.66),warm); earth*=1.-.09*edge(noise(a*.5+noise(a)*.6),.60,.05);
      // A few pebbles and dents, most of them along the edges where boots kick them. Nothing
      // fades them in: they only shrink with distance, softened by edge() to the size of a pixel.
      float fleck=noise(a*7.), kicked=.05*edge(off,-2.2,1.6);
      earth*=1.+.12*edge(fleck,.945-kicked,.03)-.13*(1.-edge(fleck,.03+kicked,.03));
      c=mix(c*lip,earth,worn);
    } else c*=lip;
    float wash=ink.y>.001 ? edge(ink.y+.4*(mark-.5),.52,.08) : 0.;
    // Steep ground sheds its soil in whole faces.
    float bare=1.-edge(n.y+.10*(mark-.5),mix(mix(.60,.72,warm),.78,edge(ink.z,.4,.2)),.02);
    if(wash>.001 || bare>.001){
      vec3 rk=rock(p,n,warm);
      if(wash>.001) c=mix(c,mix(vec3(.63,.61,.60),rk,max(warm,1.-smoothstep(.5,.8,n.y))),wash);
      if(bare>.001) c=mix(c,rk,bare);
    }
    c=celSun(c,n,p,1.3,1.,area);
  `;
  // st carries metres across the current and seconds along it. ink: steepness, edge, flow.
  // Baked waterFlow (RG: deflected world velocity, B: boulder/wake turbulence foam, A: obstacle mask)
  // drives dual-phase flow advection around rocks and logs, combined with true vertex depth (vDepth).
  const stream = `
    float current=max(ink.z,0.);
    vec4 wf=texture2D(waterFlow,mapUv(p.xz));
    vec2 wVel=(wf.rg*2.-1.)*7.0;
    float wSpeed=length(wVel);
    float obsFoam=wf.b;
    vec2 drift=p.xz*vec2(.35,1.25)+vec2(time*.05,0.);
    vec2 flowUV=vec2(st.x,(st.y-time)*1.5);
    if(ink.z<0.) {
      // Draw water from a broad, slow patch into the narrower outlet.
      float gather=smoothstep(-7.,5.,st.y);
      current=gather*(1.-smoothstep(3.5,8.5,abs(st.x)));
      flowUV.y-=.13*pow(max(0.,5.-st.y),2.);
    }
    // Dual-phase world-space flowmap advection so water visibly wraps around boulders & bends.
    float fPhase0=fract(time*.52), fPhase1=fract(time*.52+.5);
    float fBlend=abs(2.*fPhase0-1.);
    vec2 adv0=p.xz*.58-wVel*fPhase0*.55;
    vec2 adv1=p.xz*.58-wVel*fPhase1*.55;
    float m0=noise(adv0*1.35+noise(adv0*2.6)*.9);
    float m1=noise(adv1*1.35+noise(adv1*2.6)*.9);
    float mapRipple=mix(m0,m1,fBlend);
    float mapWave=mix(noise(adv0*.55+m0*.45),noise(adv1*.55+m1*.45),fBlend);

    // Blend ribbon-aligned streaks with obstacle-deflected flowmap advection.
    vec2 a=current>0.?flowUV:drift;
    float r=noise(vec2(a.x*4.6,a.y*.62)+noise(a*1.4)*1.3), wave=noise(a*vec2(.9,.30)+r*.4);
    if(current>0. && current<1.) {
      float ripple=noise(vec2(drift.x*4.6,drift.y*.62)+noise(drift*1.4)*1.3);
      wave=mix(noise(drift*vec2(.9,.30)+ripple*.4),wave,current);
      r=mix(ripple,r,current);
    }
    float useMap=smoothstep(.15,1.2,wSpeed)*(.45+.55*smoothstep(.08,.45,obsFoam));
    wave=mix(wave,mapWave,useMap);
    r=mix(r,mapRipple,useMap);

    float calm=1.-max(current,smoothstep(.2,1.6,wSpeed)*.75);
    float shallow=1.-smoothstep(.03,.58,vDepth);
    vec3 v=normalize(p-cameraPosition); float beam=sunlight(p,vec3(0.,3.,0.),3.), glance=smoothstep(-.55,-.06,v.y)*area.r;
    vec3 deepTone=mix(vec3(.06,.29,.37),vec3(.16,.49,.55),edge(wave,.50,.08));
    vec3 shallowTone=mix(vec3(.24,.54,.52),vec3(.38,.66,.58),edge(wave,.46,.10));
    c=mix(deepTone,shallowTone,shallow*.72);
    c=mix(c,vec3(.36,.70,.70),edge(wave+r*.2,.72+.14*calm,.05));
    c=mix(c,mix(vec3(.50,.72,.80),horizonInk(v),.35),glance*.45*(.6+.4*wave));
    c*=mix(vec3(.62,.72,.90),vec3(1.05,1.03,.98),beam);
    c=mix(c,vec3(1.,.97,.86),edge(wave+r*.24,.86+.17*calm,.03)*.75*beam*area.r);

    // Sample local GPU wave-equation heightfield for tarn & waterfall plunge pool ripples.
    float simCrest=0.;
    if(waterWaveActive>.5){
      vec2 wUv=(p.xz-waterWaveOrigin.xy)/waterWaveOrigin.z+.5;
      vec2 wEdge=min(wUv,1.-wUv);
      float inWin=smoothstep(0.,.08,min(wEdge.x,wEdge.y));
      if(inWin>.001){
        vec4 ws=texture2D(waterWave,clamp(wUv,0.,1.));
        float wSlope=dot(ws.ba,normalize(SUN.xz));
        c=mix(c,vec3(.92,.97,.98),edge(wSlope,.025,.018)*.48*inWin*beam);
        simCrest=smoothstep(.045,.16,length(ws.ba))*inWin;
      }
    }

    // Combine steep rapids, shoreline lapping, GPU wave crests, and baked boulder/log wakes into crisp brush foam.
    float shoreLap=1.-smoothstep(.01,.18+.05*sin(time*2.6+p.x*.9+p.z*.7),vDepth);
    float foam=ink.x*(.45+.9*r)
      + smoothstep(.82,1.,ink.y)*(.18+.38*r)*(ink.z<0.?.25*calm:.20+current)
      + obsFoam*(.62+.52*r)
      + shoreLap*(.24+.32*r)
      + simCrest*.65;
    c=mix(c,mix(vec3(.72,.82,.92),vec3(.98,.99,.96),beam),edge(foam,.54,.10));
    c*=mix(vec3(.6,.66,.8),vec3(1.),area.r);
  `;

  // Quads grouped by ground cell, so views only draw the country they face.
  // Indexed quads (4 verts + 6 indices) save 33% vertex memory & shader work.
  interface BatchCell { xyz: number[]; uv: number[]; colors: number[]; idx: number[]; count: number }

  class Batch {
    cells: Map<number, BatchCell>;
    cellSize: number;
    constructor(cellSize = 48) { this.cells = new Map(); this.cellSize = cellSize; }
    quad(a: number[], b: number[], c: number[], d: number[], col: number[], u = 0, v = 0, w = 1, h = 1) {
      const key = this.cellSize === Infinity ? 0 : Math.floor(a[0] / this.cellSize) * 4096 + Math.floor(a[2] / this.cellSize);
      let cell = this.cells.get(key);
      if (!cell) this.cells.set(key, cell = { xyz: [], uv: [], colors: [], idx: [], count: 0 });
      const base = cell.count;
      cell.xyz.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
      cell.colors.push(col[0], col[1], col[2], col[0], col[1], col[2], col[0], col[1], col[2], col[0], col[1], col[2]);
      cell.uv.push(u, v, u + w, v, u + w, v + h, u, v + h);
      cell.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      cell.count = base + 4;
    }
    draw(scene: THREE.Scene, material: THREE.Material) {
      return Array.from(this.cells.values(), ({ xyz, uv, colors, idx, count }) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        g.setIndex(count < 65536 ? new THREE.BufferAttribute(new Uint16Array(idx), 1) : new THREE.BufferAttribute(new Uint32Array(idx), 1));
        g.computeBoundingSphere?.();
        const mesh = new THREE.Mesh(g, material);
        mesh.matrixAutoUpdate = false;
        scene.add(mesh);
        return mesh;
      });
    }
  }

  // Painted plants: autumn huckleberry (0), cow parsley (1), rushes (2), heather (3),
  // golden meadow sedge (4), woody shrubs (5), sword fern (6), lupine (7).
  // Batches Canvas2D strokes by (color, width) so they flush in a few draw calls.
  function nursery() {
    const rand = mulberry32(421);
    const canvas = document.createElement('canvas');
    canvas.width = 2048; canvas.height = 512;
    const ctx = window.QuietAscent.canvas2D(canvas);
    ctx.scale(0.5, 0.5);
    const buckets = new Map<string, { color: string; w: number; pts: number[] }>();
    function stroke(x: number, y: number, u: number, v: number, w: number, color: string) {
      const rw = Math.max(1, Math.round(w));
      const key = color + '|' + rw;
      let segs = buckets.get(key);
      if (!segs) buckets.set(key, segs = { color, w: rw, pts: [] });
      segs.pts.push(x, y, u, v);
    }
    function flushStrokes() {
      for (const { color, w, pts } of buckets.values()) {
        ctx.strokeStyle = color; ctx.lineWidth = w;
        ctx.beginPath();
        for (let i = 0; i < pts.length; i += 4) {
          ctx.moveTo(pts[i], pts[i + 1]);
          ctx.lineTo(pts[i + 2], pts[i + 3]);
        }
        ctx.stroke();
      }
      buckets.clear();
    }
    for (let k = 0; k < 8; k++) {
      ctx.save(); ctx.translate(k * 512, 0);
      ctx.beginPath(); ctx.rect(4, 4, 504, 1016); ctx.clip();
      if (k === 0 || k === 3) {
        // Low twiggy mounds. Leaves sit thickest where the light reaches.
        ctx.scale(1, 2);
        const paints = k ? ['#4d4463', '#7d5f8e', '#a983b0', '#cfa9c6'] : ['#5b2f35', '#93402f', '#c9622f', '#e9a04a'];
        for (let j = 0; j < 46; j++) {
          const a = (j / 45 - .5) * 2.5, h = (190 + rand() * 120) * Math.cos(a * .55), x1 = 256 + Math.sin(a) * 205, y1 = 510 - h;
          stroke(256 + Math.sin(a) * 60, 510, x1, y1, 4, '#3a2a2e');
          for (let i = 0; i < 26; i++) {
            const t = .35 + .68 * rand(), x = 256 + Math.sin(a) * (60 + 145 * t) + rand() * 44 - 22, y = 510 - h * t + rand() * 40 - 20, lit = (510 - y) / 310 + rand() * .5 - .25;
            if (k) stroke(x, y, x + rand() * 8 - 4, y - 24, 9, paints[Math.max(0, Math.min(3, lit * 4 | 0))]);
            else stroke(x, y, x + rand() * 26 - 13, y - 14 + rand() * 12, 17, paints[Math.max(0, Math.min(3, lit * 4 | 0))]);
          }
        }
        flushStrokes();
      } else if (k === 1) {
        ctx.scale(1, 2);
        for (let j = 0; j < 30; j++) {
          const x = 130 + rand() * 250, h = 210 + rand() * 250, dx = (x - 256) * .35 + rand() * 30 - 15, top = 510 - h;
          stroke(x, 510, x + dx, top, 4, j % 2 ? '#4f6a34' : '#6f8240');
          for (let i = 0; i < 3; i++) { const y = 510 - h * (.15 + .2 * i), q = x + dx * (.15 + .2 * i); for (const side of [-1, 1]) stroke(q, y, q + side * (38 - 8 * i), y - 26, 9, i % 2 ? '#57793a' : '#3c5c34'); }
          if (j % 3) for (let i = 0; i < 17; i++) { const t = i / 16 - .5, px = x + dx + t * 84, py = top - 20 + 60 * t * t; if (i % 4 === 0) stroke(x + dx, top, px, py, 2, '#6f8240'); stroke(px, py, px + 7, py - 4, 11, i % 3 ? '#fbf4e2' : '#d9d3cf'); }
        }
        flushStrokes();
      } else if (k === 2) {
        ctx.scale(1, 2);
        for (let j = 0; j < 80; j++) {
          const x = 130 + rand() * 250, h = 240 + rand() * 250, dx = (x - 256) * .3 + rand() * 36 - 18, c = ['#31563d', '#4a7542', '#7b9a4c', '#aeb45a'][j % 4];
          ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - 6, 510); ctx.quadraticCurveTo(x, 510 - h * .5, x + dx, 510 - h); ctx.quadraticCurveTo(x + 8, 510 - h * .5, x + 6, 510); ctx.fill();
          if (j % 9 === 0) stroke(x + dx * .9, 510 - h * .93, x + dx * .8, 510 - h * .80, 13, '#6b4630');
        }
        flushStrokes();
      } else if (k === 6) {
        ctx.scale(1, 2);
        for (let j = 0; j < 17; j++) {
          const a = (j / 16 - .5) * 2.7, reach = 190 + rand() * 60, tone = ['#2f6244', '#3c774a', '#4b8a4f'][j % 3];
          let x0 = 256, y0 = 510;
          for (let i = 1; i <= 22; i++) {
            const t = i / 22, x = 256 + Math.sin(a) * reach * t, y = 510 - (Math.cos(a * .62) * 520 * t - 250 * t * t) * .92;
            stroke(x0, y0, x, y, 4 * (1 - t) + 1.5, '#28422c');
            const len = 34 * Math.sin(Math.PI * Math.min(1, t * .86 + .1));
            for (const side of [-1, 1]) stroke(x, y, x + side * len * .8, y + len * .34, 7 - 4 * t, tone);
            x0 = x; y0 = y;
          }
        }
        flushStrokes();
      } else if (k === 7) {
        ctx.scale(1, 2);
        for (let j = 0; j < 90; j++) {
          const x = 96 + rand() * 320, h = 130 + rand() * 210, dx = (x - 256) * .2 + rand() * 30 - 15;
          stroke(x, 510, x + dx, 510 - h, 3, j % 2 ? '#6d7d38' : '#93903f');
          if (j % 2) continue;
          const paints = j % 3 ? ['#7d5aa6', '#a07cc4', '#a07cc4'] : ['#7d5aa6', '#8a66b2', '#a07cc4'];
          for (let i = 0; i < 15; i++) {
            const t = .52 + .48 * i / 15, px = x + dx * t + (rand() - .5) * 22 * (1.35 - t), py = 510 - h * t;
            stroke(px, py, px + 6, py - 8, 11, paints[i % 3]);
          }
        }
        flushStrokes();
      } else {
        ctx.scale(1, 2);
        if (k === 5) { ctx.translate(56, 0); ctx.scale(.78, 1); } // Shrubs spread wide. Keep them inside their cell.
        for (let j = 0; j < 90; j++) {
          const x = 100 + rand() * 312, y = 510, h = (70 + rand() * 360) * Math.sin(x / 163);
          const dx = (x - 256) * .53 + rand() * 71 - 50;
          const c = ['#a08f3c', '#c2ab48', '#d9c05a'][Math.floor(rand() * 3)];
          if (k === 4) {
            ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.lineTo(x + dx, y - h); ctx.lineTo(x + 6, y); ctx.fill();
            if (j % 11 === 0) stroke(x + dx, y - h, x + dx * 1.12, y - h - 30, 5, '#f8d784');
          } else {
            stroke(x, y, x + dx, y - h, 4, '#243a2a');
            for (let i = 0; i < 12; i++) {
              const t = rand(), u = x + t * dx, v = y - h * t;
              stroke(u, v, u + rand() * 84 - 42, v - 23, 15, t < .5 ? '#2f5a40' : j % 3 ? '#3f7047' : '#558552');
            }
          }
        }
        flushStrokes();
      }
      ctx.restore();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    return tex;
  }

  interface PlacedTree { type: string; x: number; y: number; z: number; kind?: string; scale?: number; girth?: number }
  interface WorldLineLike { length: number; faint?: boolean; at(u: number): { x: number; z: number; tx: number; tz: number; w: number } }
  interface WorldRegionLike {
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number; cell?: number };
    trails: Record<string, unknown>;
    water: Record<string, unknown>;
    gorges: Record<string, unknown>;
    planting: {
      lone: [number, number, number, string][];
      groves: [number, number, number, number][];
      drifts: [string, number, number, number, number][];
    };
    [key: string]: unknown;
  }

  class MountainWorld {
    scene: THREE.Scene;
    textures: { renderer: THREE.WebGLRenderer; toonRamp?: THREE.Texture; toonRampSoft?: THREE.Texture; softShadowTex?: THREE.Texture } | null;
    rand: () => number;
    solids: InstanceType<typeof window.QuietAscent.Solids>;
    drawn: RockContact;
    faces: typeof window.QuietAscent.Faces.prototype;
    wallColliders: ({ type: 'cylinder'; cx: number; cz: number; radius: number; minY: number; maxY: number; id?: string } | { type: 'box'; cx: number; cz: number; halfW: number; halfD: number; rotY: number; minY: number; maxY: number; id?: string })[];
    cameraOccluders: THREE.Object3D[];
    placedFoliage: PlacedTree[];
    waterLevel: number;
    matBark: THREE.MeshToonMaterial;
    landscape: typeof window.QuietAscent.Landforms.prototype;
    graph: typeof window.QuietAscent.Basin.prototype;
    builder: typeof window.QuietAscent.WorldBuilder.prototype;
    barkMaterial?: THREE.ShaderMaterial;
    earthMaterial?: THREE.ShaderMaterial;
    riverStoneMaterial?: THREE.ShaderMaterial;
    stoneMaterial: THREE.Material;
    timber?: THREE.ShaderMaterial;
    cliffMaterial?: THREE.ShaderMaterial;
    horizon?: typeof window.QuietAscent.Horizon.prototype;
    sky?: THREE.Mesh;
    cliffTop?: Float32Array;
    rock?: RockContact;
    shoreline!: Float32Array;
    terrainSkirts: { side: string; outward: XZ; mesh: THREE.Mesh }[] = [];
    shafts?: THREE.Mesh[];
    flora?: typeof window.QuietAscent.Flora.prototype;
    hidden?: typeof window.QuietAscent.Hidden.prototype;
    underfoot?: THREE.Mesh[];
    ledgeWays?: XZ[][];
    splitRock?: { top: number };

    constructor(scene: THREE.Scene, textures: MountainWorld['textures']) {
      this.scene = scene;
      this.textures = textures;
      this.rand = mulberry32(7562);
      this.solids = new window.QuietAscent.Solids(); this.drawn = new window.QuietAscent.RockContact(); this.faces = new window.QuietAscent.Faces();
      this.wallColliders = []; this.cameraOccluders = []; this.placedFoliage = [];
      this.waterLevel = 0;
      this.matBark = new THREE.MeshToonMaterial({ color: 0x4c3426 });
      const Q = window.QuietAscent;
      this.landscape = new Q.Landforms(Q.landscape as unknown as ConstructorParameters<typeof Q.Landforms>[0]);
      this.graph = new Q.Basin(this.landscape.plan);
      this.builder = new Q.WorldBuilder(scene, this);
      if (textures) {
        paint.prepare(textures.renderer);
        uniforms.region.value = this._regions(); uniforms.plants.value = nursery();
        const moved = 'c=celSun(c,n,p,2.,1.,area);';
        this.barkMaterial = paint(`${face(.6)}
          float along=noise(p.xz*1.1+p.y*.8), grain=noise(vec2(dot(p,vec3(.9,5.,.7)),dot(p.xz,vec2(.6,.5))));
          c=mix(vec3(.41,.29,.25),vec3(.52,.37,.29),edge(grain,.5,.08)); c=mix(c,moss(p.xz),edge(n.y+.4*along,.95,.06)*(1.-warm)*(1.-area.b*.6)); ${moved}`);
        this.earthMaterial = paint(`${face(.5)} float clod=noise(p.xy*4.+p.z*3.)*.7+.3*noise(p.zy*11.);
          c=mix(vec3(.35,.245,.20),vec3(.44,.305,.23),edge(clod,.5,.12)); ${moved}`);
        // Boulders, outcrops and steps. st.x: height over the water, where there is any.
        const stone = (wet: boolean) => `${face(.72)} c=rock(p,n,warm); float blot=noise(p.xz*.8); ${wet ? 'float dry=edge(st.x+.10*(blot-.5),.20,.07);' : 'float dry=1.;'}
          c=mix(c,moss(p.xz),edge(n.y*.6+blot*.5,.88,.05)*(1.-warm)*dry); c*=mix(vec3(.52,.63,.68),vec3(1.),dry); ${moved}`;
        this.riverStoneMaterial = paint(stone(true)); this.stoneMaterial = paint(stone(false));
        this.timber = paint(`${face()}
          vec2 q=abs(dFdx(p.y))+abs(dFdy(p.y))<.001?p.xz:p.xy; float grain=noise(q*vec2(.68,24.)+noise(q*1.7)*.38), board=hash(floor(p.zz*2.2));
          c=mix(vec3(.46,.30,.22),vec3(.68,.47,.31),edge(grain+.3*(board-.5),.5,.12))*(.9+.2*board); ${moved}`);
        // Cliffs. ink.x: how exposed the rock is. st.y: height over the foot of the wall.
        this.cliffMaterial = paint(`${face()}
          // Faces that nearly agree are one plane, and only a real corner shows as an edge.
          if(dot(bed,bed)>.2){ vec3 own=normalize(bed); if(dot(own,n)<0.) own=-own; n=normalize(mix(n,own,smoothstep(.74,.90,dot(own,n)))); }
          c=rock(p,n,warm);
          float open=edge(ink.x+.08*(noise(p.xz*1.7+p.y)-.5),.60,.05); c*=mix(.88,1.,open); // Crevices.
          float damp=noise(p.xz*.6+p.y*.4);
          // Moss and soil settle on ledges and creep up from the ground.
          float grown=max(edge(n.y+.30*(damp-.5),.60,.05),1.-edge(st.y+1.3*(damp-.5),.55,.14))*(1.-.9*warm);
          c=mix(c,moss(p.xz+p.y*.4),grown);
          c=celSun(c,n,p,2.,mix(.62,1.,open),area);`);
        scene.fog = new THREE.FogExp2(0xa9b3c6, .0019);
        scene.add(new THREE.HemisphereLight(0xfff1cf, 0x6b7f9a, .92));
        const sun = new THREE.DirectionalLight(0xffe1ac, 1.55);
        sun.position.copy(SUN).multiplyScalar(100); scene.add(sun);
        this.horizon = new Q.Horizon(this.graph);
        this.horizon.draw(scene);
        this.sky = this.horizon.sky(textures.renderer, scene);
      } else this.stoneMaterial = this.matBark;
      this._terrain();
    }

    _sampleTrailSpine(x: number, z: number) { return this.graph.sampleSpine(x, z); }
    distanceToTrail(x: number, z: number) { return this.graph.sampleSpine(x, z).dist; }
    // Is this point inside standing rock? The camera must never be.
    inCliff(x: number, y: number, z: number) {
      if (!this.cliffTop || !(this.graph.wallDepth(x, z) > window.QuietAscent.Cliffs.FRONT - .15)) return false;
      const { minX, minZ, cell } = this.graph.outline.bounds;
      return this.cliffTop[Math.round((z - minZ) / cell) * this.graph.grid.cols + Math.round((x - minX) / cell)] > y - .2;
    }

    getGrottoGroundHeight(x: number, z: number): number | null {
      return this.rock ? this.rock.groundHeight(this.graph, x, z) : this.graph.getGroundHeight(x, z);
    }
    getHazardWaterLevel(x: number, z: number, groundY: number | null = this.graph.getGroundHeight(x, z)): number | null {
      const level = this.graph.getWaterLevel(x, z, groundY, 'hazard');
      if (level === null) return null;
      // Explicitly wadeable pools (e.g. the waterfall plunge pool) stay walkable even where an outflow stream begins.
      for (const pool of this.graph.pools) {
        if (!pool.wade) continue;
        const dx = (x - pool.x) / (pool.rx * 1.15), dz = (z - pool.z) / (pool.rz * 1.15);
        if (dx * dx + dz * dz <= 1) return null;
      }
      // Shin-deep water (<= WADE depth, ~0.55m) is walkable at 50% speed instead of a hazard.
      if (groundY !== null && groundY > level - window.QuietAscent.Lake.WADE) return null;
      return level;
    }
    getWaterLevel(x: number, z: number, precomputedGroundY?: number | null): number | null { return this.graph.getWaterLevel(x, z, precomputedGroundY); }

    getTerrainGradient(x: number, z: number, eps = 0.65) {
      const hL = this.getGrottoGroundHeight(x - eps, z);
      const hR = this.getGrottoGroundHeight(x + eps, z);
      const hD = this.getGrottoGroundHeight(x, z - eps);
      const hU = this.getGrottoGroundHeight(x, z + eps);
      if (hL === null || hR === null || hD === null || hU === null) return null;
      const gx = (hR - hL) / (2 * eps);
      const gz = (hU - hD) / (2 * eps);
      return { gx, gz, slope: Math.hypot(gx, gz) };
    }

    // Open sky, canyon, meadow and deep woods, sampled over the whole map.
    _regions() {
      const bakedRM = window.QuietAscent.baked?.regionMap;
      if (bakedRM && bakedRM.size === CELLS) {
        const texture = new THREE.DataTexture(bakedRM.data as Uint8Array<ArrayBuffer>, bakedRM.size, bakedRM.size, THREE.RGBAFormat);
        texture.magFilter = texture.minFilter = THREE.LinearFilter;
        texture.needsUpdate = true;
        return texture;
      }
      const n = CELLS, data = new Uint8Array(n * n * 4), g = this.graph, { smoothstep: s } = THREE.MathUtils;
      const outline = g.outline, near = { x: 0, z: 0, d: 0 };
      const { x: fx, z: fz, out: fout } = g.plan.falls, fx0 = fout[0], fx1 = fout[1];
      const baseX = CENTER[0] - SPAN * .5, baseZ = CENTER[1] - SPAN * .5, step = SPAN / n;
      for (let j = 0; j < n; j++) {
        const pz = baseZ + (j + .5) * step;
        for (let i = 0; i < n; i++) {
          const px = baseX + (i + .5) * step, k = (j * n + i) * 4;
          const inside = outline.inside(px, pz);
          let x = px, z = pz;
          if (!inside) { outline.nearest(px, pz, near); x = near.x; z = near.z; }
          const dx = x - fx, dz = z - fz;
          const u = -(dx * fx0 + dz * fx1), v = dx * -fx1 + dz * fx0;
          data[k] = Math.abs(v) < 6 && u <= 24 ? 255 * (1 - s(u, 6, 10)) : 255;
          const cVal = g._sampleBiome(g._canyonGrid, x, z);
          const canyon = inside ? cVal : Math.max(cVal, g.redrock(px, pz));
          data[k + 1] = 255 * s(canyon, .10, .32);
          data[k + 2] = 255 * s(g._sampleBiome(g._meadowGrid, x, z), .30, .62);
          data[k + 3] = 255 * s(g._sampleBiome(g._woodsGrid, x, z), .30, .62);
        }
      }
      const texture = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
      texture.magFilter = texture.minFilter = THREE.LinearFilter;
      texture.needsUpdate = true;
      return texture;
    }

    _terrain() {
      const graph = this.graph, b = graph.computeTerrainBounds(), { smoothstep: s, clamp } = THREE.MathUtils;
      const { cols, rows, h, trailDist, trailWidth, canyon, faint, live } = graph.grid;
      const geo = new THREE.BufferGeometry(), at = new Float32Array(cols * rows * 3);
      for (let i = 0, o = 0; i < cols * rows; i++) { at[o++] = b.minX + i % cols * b.cell; at[o++] = h[i]; at[o++] = b.minZ + (i / cols | 0) * b.cell; }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
      const pos = geo.attributes.position, ink = new Float32Array(pos.count * 3);
      this.shoreline = new Float32Array(pos.count);
      if (this.textures) {
        const outline = graph.outline;
        for (let i = 0, o = 0; i < pos.count; i++, o += 3) {
          const x = at[o], z = at[o + 2];
          if (!outline.inside(x, z)) { this.shoreline[i] = 30; continue; }
          const tDist = trailDist[i], tWidth = trailWidth[i], shore = this.shoreline[i] = graph.shore(x, z);
          ink[o] = faint[i] ? 1 : clamp(.5 + (tDist - tWidth * .72) / 8, 0, 1);
          const cWeight = canyon[i];
          ink[o + 1] = Math.max(
            shore < 2.8 ? 1 - s(shore, .3, 1.5 + 1.2 * this._clump(x, z, .3)) : 0,
            cWeight > 0.001 && tDist > 2 ? .75 * cWeight * s(this._clump(x, z, .07), .52, .72) * s(tDist, 2, 4) : 0
          );
        }
      }
      this.builder.setTerrain(geo, cols);
      this._buildTerrainPerimeterSkirts();
      const water = graph.waterSurfaces();
      if (!this.textures) return;
      geo.setAttribute('normal', new THREE.BufferAttribute(this._gridNormals(graph.grid), 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(ink, 3));
      const soilMat = paint(soil, { side: THREE.FrontSide });
      const { taken, walls } = window.QuietAscent.Strata.weather(graph, pos as THREE.BufferAttribute, ink, this.shoreline);
      this.rock = new window.QuietAscent.RockContact();
      this.rock.terrain({ taken, walls });
      for (const g of walls) { const mesh = new THREE.Mesh(g, soilMat); mesh.matrixAutoUpdate = false; this.scene.add(mesh); }
      // Tile terrain index buffers into spatial chunks of about 60 m sharing the same GPU vertex attributes
      // so Three.js frustum culling skips ~65-75% of terrain triangles every frame.
      const wSegs = cols - 1, dSegs = rows - 1;
      const tilesX = Math.round(wSegs / 64), tilesZ = Math.round(dSegs / 60);
      for (let tz = 0; tz < tilesZ; tz++) {
        const r0 = Math.floor(tz * dSegs / tilesZ), r1 = Math.floor((tz + 1) * dSegs / tilesZ);
        for (let tx = 0; tx < tilesX; tx++) {
          const c0 = Math.floor(tx * wSegs / tilesX), c1 = Math.floor((tx + 1) * wSegs / tilesX);
          const idx = new Uint32Array((r1 - r0) * (c1 - c0) * 6);
          let o = 0;
          let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
          for (let r = r0; r < r1; r++) {
            const row = r * cols, next = row + cols;
            for (let c = c0; c < c1; c++) {
              if (taken[row + c] || !live[row + c]) continue;
              const a = row + c, b1 = next + c, d = row + c + 1, e = next + c + 1;
              idx[o++] = a; idx[o++] = b1; idx[o++] = d;
              idx[o++] = b1; idx[o++] = e; idx[o++] = d;
            }
          }
          if (!o) continue; // No ground here
          for (let r = r0; r <= r1; r++) {
            const row = r * cols;
            for (let c = c0; c <= c1; c++) {
              const vi = row + c;
              const vx = pos.getX(vi), vy = pos.getY(vi), vz = pos.getZ(vi);
              if (vx < minX) minX = vx; if (vx > maxX) maxX = vx;
              if (vy < minY) minY = vy; if (vy > maxY) maxY = vy;
              if (vz < minZ) minZ = vz; if (vz > maxZ) maxZ = vz;
            }
          }
          const tileGeo = new THREE.BufferGeometry();
          tileGeo.setAttribute('position', pos);
          tileGeo.setAttribute('normal', geo.attributes.normal);
          tileGeo.setAttribute('color', geo.attributes.color);
          tileGeo.setIndex(new THREE.BufferAttribute(idx.slice(0, o), 1));
          const cx = (minX + maxX) * .5, cy = (minY + maxY) * .5, cz = (minZ + maxZ) * .5;
          const rad = Math.hypot(maxX - cx, maxY - cy, maxZ - cz);
          tileGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), rad);
          this.rock.add(tileGeo);
          const tileMesh = new THREE.Mesh(tileGeo, soilMat);
          tileMesh.matrixAutoUpdate = false;
          this.scene.add(tileMesh);
        }
      }
      const waterUniforms = { ...paint.uniforms, ...window.QuietAscent.Water.uniforms };
      const streamOpts = {
        declare: 'attribute float aDepth; varying float vDepth; uniform sampler2D waterWave; uniform vec4 waterWaveOrigin; uniform float waterWaveActive;',
        vertex: `
          vDepth = aDepth;
          float bankPin = 1. - smoothstep(.65, 1., ink.y);
          float depthPin = smoothstep(.02, .25, aDepth);
          float rapidLift = (ink.x * .085 + .012) * sin(uv.y * 5.2 - time * 6.5 + uv.x * 1.9) * bankPin * depthPin;
          float waveLift = 0.;
          if (waterWaveActive > .5) {
            vec2 wUv = (p.xz - waterWaveOrigin.xy) / waterWaveOrigin.z + .5;
            vec2 wEdge = min(wUv, 1. - wUv);
            float inWin = smoothstep(0., .08, min(wEdge.x, wEdge.y));
            if (inWin > .001) waveLift = texture2D(waterWave, clamp(wUv, 0., 1.)).r * .14 * inWin * depthPin;
          }
          p.y += rapidLift + waveLift;
        `,
        head: 'uniform sampler2D waterFlow; uniform sampler2D waterWave; uniform vec4 waterWaveOrigin; uniform float waterWaveActive; varying float vDepth;',
        uniforms: waterUniforms,
      };
      const flow = paint(stream, streamOpts);
      // Draw the inlet over the opaque lake so its reflection shows through the slowing current.
      const inlet = paint(stream, {
        ...streamOpts,
        transparent: true,
        finish: `
          if (ink.z <= .001) discard;
          gl_FragColor=vec4(air(lamp(c,p,area.r),p),ink.z);
        `,
      });
      for (const surface of water) this.scene.add(surface.lake ? window.QuietAscent.Lake.surfaceMesh(this, surface as typeof surface & { lake: NonNullable<typeof surface.lake> }) : new THREE.Mesh(surface, surface.inlet ? inlet : flow));
    }

    // The normal at each corner of the grid, weighing its six triangles by their size.
    _gridNormals({ cols, rows, h }: { cols: number; rows: number; h: Float32Array }) {
      const out = new Float32Array(cols * rows * 3);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const k = j * cols + i, c = h[k], l = i ? 1 : 0, r = i < cols - 1 ? 1 : 0, u = j ? 1 : 0, d = j < rows - 1 ? 1 : 0;
        const W = l ? c - h[k - 1] : 0, E = r ? h[k + 1] - c : 0, N = u ? c - h[k - cols] : 0, S = d ? h[k + cols] - c : 0;
        const ne = r && u ? h[k + 1 - cols] : 0, sw = l && d ? h[k - 1 + cols] : 0;
        // Slopes across and along, summed over the triangles that meet here.
        let gx = 0, gz = 0, n = 0;
        if (r && d) { gx += E; gz += S; n++; }
        if (l && u) { gx += W; gz += N; n++; }
        if (r && u) { gx += ne - h[k - cols] + E; gz += N + h[k + 1] - ne; n += 2; }
        if (l && d) { gx += W + h[k + cols] - sw; gz += sw - h[k - 1] + S; n += 2; }
        const len = Math.hypot(gx, gz, n) || 1, o = k * 3;
        out[o] = -gx / len; out[o + 1] = n / len; out[o + 2] = -gz / len;
      }
      return out;
    }

    // How high a tree may stand without closing a vista. It holds past the rim too.
    vistaCeiling(x: number, z: number) {
      let low = Infinity;
      for (const { from: [ax, az, ay], to: [bx, bz, by], near, far } of this.landscape.plan.vistas) {
        const vx = bx - ax, vz = bz - az, len = Math.hypot(vx, vz), t = ((x - ax) * vx + (z - az) * vz) / (len * len);
        if (t < 0 || t > 1 || Math.abs((x - ax) * vz - (z - az) * vx) / len > near + (far - near) * t) continue;
        low = Math.min(low, ay + (by - ay) * t - 1.5);
      }
      return low;
    }

    // Smooth 0..1 patchiness, so plants gather and leave gaps.
    _clump(x: number, z: number, scale: number) { return .5 + .5 * window.QuietAscent.Terrain.noise(x * scale + 31, z * scale - 17); }

    // One skirt hangs from each straight side of the edge.
    _buildTerrainPerimeterSkirts() {
      const { outline } = this.graph;
      const cTop = new THREE.Color(0x63768a);
      const cMid = new THREE.Color(0x4b5c6f);
      const cBot = new THREE.Color(0x344354);
      const bottomY = -52;

      const pushOrientedTri = (indices: number[], positions: number[], a: number, b: number, c: number, outX: number, outZ: number) => {
        const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
        const bx = positions[b * 3], by = positions[b * 3 + 1], bz = positions[b * 3 + 2];
        const cx = positions[c * 3], cy = positions[c * 3 + 1], cz = positions[c * 3 + 2];
        const abx = bx - ax, aby = by - ay, abz = bz - az;
        const acx = cx - ax, acy = cy - ay, acz = cz - az;
        const nx = aby * acz - abz * acy;
        const nz = abx * acy - aby * acx;
        if (nx * outX + nz * outZ >= 0) indices.push(a, b, c);
        else indices.push(a, c, b);
      };

      const buildRim = ({ ax, az, bx, bz, nx: outX, nz: outZ }: { ax: number; az: number; bx: number; bz: number; nx: number; nz: number }) => {
        const side = outX > 0 ? 'east' : outX < 0 ? 'west' : outZ < 0 ? 'north' : 'south';
        const positions: number[] = [], colors: number[] = [], indices: number[] = [];
        const last = Math.round(Math.hypot(bx - ax, bz - az)), tx = (bx - ax) / last, tz = (bz - az) / last;
        // Only a corner that points outward is splayed. In a corner that points in, two skirts would cross.
        const splay = (x: number, z: number, along: number): [number, number] => outline.inside(x + tx * along * .5, z + tz * along * .5) || outline.inside(x + tx * along * .5 + outX * .5, z + tz * along * .5 + outZ * .5) ? [outX, outZ] : [outX + tx * along, outZ + tz * along];
        const startCorner = splay(ax, az, -1), endCorner = splay(bx, bz, 1);
        for (let i = 0; i <= last; i++) {
          const x = ax + tx * i, z = az + tz * i, y = this.graph.getGroundHeight(x, z) ?? 0;
          const isCorner = i === 0 || i === last;
          const dirX = i === 0 ? startCorner[0] : i === last ? endCorner[0] : outX;
          const dirZ = i === 0 ? startCorner[1] : i === last ? endCorner[1] : outZ;
          const along = outX !== 0 ? z : x;
          const cragMid = isCorner ? 0 : Math.sin(along * 0.22) * 0.9 + Math.cos(along * 0.45) * 0.45;
          const midY = y * 0.4 + bottomY * 0.6;
          positions.push(x, y + 0.02, z); colors.push(cTop.r, cTop.g, cTop.b);
          positions.push(x + dirX * (1.8 + cragMid), midY, z + dirZ * (1.8 + cragMid)); colors.push(cMid.r, cMid.g, cMid.b);
          positions.push(x + dirX * (4.8 + cragMid * 1.4), bottomY, z + dirZ * (4.8 + cragMid * 1.4)); colors.push(cBot.r, cBot.g, cBot.b);
          if (i > 0) {
            const prev = (i - 1) * 3, cur = i * 3;
            pushOrientedTri(indices, positions, prev, cur, cur + 1, outX, outZ);
            pushOrientedTri(indices, positions, prev, cur + 1, prev + 1, outX, outZ);
            pushOrientedTri(indices, positions, prev + 1, cur + 1, cur + 2, outX, outZ);
            pushOrientedTri(indices, positions, prev + 1, cur + 2, prev + 2, outX, outZ);
          }
        }
        const skirtGeo = new THREE.BufferGeometry();
        skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        skirtGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        skirtGeo.setIndex(indices);
        skirtGeo.computeVertexNormals();
        const skirt = new THREE.Mesh(skirtGeo, this.stoneMaterial);
        skirt.visible = !this.textures; // js/horizon.js carries the land on from here.
        skirt.matrixAutoUpdate = false;
        skirt.updateMatrix();
        this.scene.add(skirt);
        this.cameraOccluders.push(skirt);
        return { side, outward: { x: outX, z: outZ }, mesh: skirt };
      };

      this.terrainSkirts = outline.sides.map(buildRim);
    }

    _scree(rubble: Batch | null, graph: typeof window.QuietAscent.Basin.prototype) {
      // Scree gathers where rock sheds it: stream margins, gorge floors, scarp feet.
      const r = mulberry32(4409), mine = <T>(all: T[], group: string) => all.filter((_, i) => i < Object.keys((graph.regions[0][group] as Record<string, unknown>) || {}).length);
      const sources: [WorldLineLike, number, number][] = [
        ...mine<{ line: WorldLineLike }>(graph.courses, 'water').map((c): [WorldLineLike, number, number] => [c.line, 7, .5]),
        ...mine<WorldLineLike>(graph.gorges, 'gorges').map((l): [WorldLineLike, number, number] => [l, 12, .6]),
        ...(graph.scarps as { line: WorldLineLike }[]).map((c): [WorldLineLike, number, number] => [c.line, 8, 1]),
        ...(graph.gorge.ravine ? [[graph.gorge.ravine as WorldLineLike, 11, .9] as [WorldLineLike, number, number]] : []),
      ];
      for (const [line, reach, density] of sources) for (let i = 0; i < line.length * density; i++) {
        const q = line.at(r() * line.length), off = (r() - .5) * 2 * reach, x = q.x - q.tz * off, z = q.z + q.tx * off;
        const grad = this.getTerrainGradient(x, z);
        if (graph.shore(x, z) < -.6 || this.distanceToTrail(x, z) < 1.7 || !(grad && grad.slope < 1.2)) continue;
        if (this.builder.isBlockedForFoliage(x, z, .3)) continue;
        const y = this.getGrottoGroundHeight(x, z) ?? 0, radius = .22 + .75 * r() ** 2.5;
        this.solids.round(x, z, radius * .8, y - radius, y + radius * .55);
        const a = r() * 6.28;
        if (!rubble) continue;
        const top: number[][] = [], foot: number[][] = [], white = [1, 1, 1];
        for (let j = 0; j < 5; j++) {
          const t = a + j * 1.257, dx = radius * Math.cos(t), dz = radius * .77 * Math.sin(t);
          top.push([x + dx * .71, y + radius * .44 + .34 * dx, z + dz * .71]);
          foot.push([x + dx, y - radius, z + dz]);
        }
        for (let j = 0; j < 5; j++) rubble.quad(foot[j], foot[(j + 1) % 5], top[(j + 1) % 5], top[j], white);
        rubble.quad(top[0], top[1], top[2], top[3], white);
        rubble.quad(top[0], top[3], top[4], top[4], white);
      }
    }

    _deadwood(wood: Batch | null) {
      const random = mulberry32(378);
      const ground = (x: number, z: number) => this.getGrottoGroundHeight(x, z) ?? 0, { solids } = this;
      function limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, bark: number[], sides = 6, cap = true) {
        solids.limb(a, b, r0, r1);
        if (!wood) return;
        const axis = b.clone().sub(a).normalize();
        const across = new THREE.Vector3(-axis.z, 0, axis.x).normalize();
        const up = axis.clone().cross(across);
        const step = (Math.PI * 2) / sides;
        const point = (p: THREE.Vector3, r: number, i: number) => {
          const t = i * step;
          return p.clone().addScaledVector(across, r * Math.cos(t)).addScaledVector(up, r * Math.sin(t)).toArray();
        };
        const half = sides >> 1;
        for (let i = 0; i < sides; i++) {
          const c = bark.map((v: number) => v * (i < half ? 1.18 : .62));
          const u = point(b, r1, i), v = point(b, r1, i + 1);
          wood.quad(point(a, r0, i), point(a, r0, i + 1), v, u, c);
          if (cap && r1 > .07) wood.quad(u, v, b.toArray(), b.toArray(), rgb(0xac8051));
        }
      }
      const V = THREE.Vector3;
      for (const tree of this.placedFoliage) {
        const { x, y, z, scale = 1, kind } = tree;
        if (kind === 'cedar' || this.distanceToTrail(x, z) > (kind === 'giant' ? 40 : 22)) continue; // Nobody gets close enough to see these.
        if (kind === 'giant') { window.QuietAscent.OldForest.roots(this, { ...tree, girth: tree.girth ?? 0 }, limb, random); continue; }
        const bark = rgb(0x624233);
        const base = new V(x, y + .24 * scale, z);
        for (let i = 0; i < 4; i++) {
          const angle = i * 1.57 + random(), length = scale * (.56 + random() * .45);
          const u = x + length * Math.cos(angle), v = z + length * Math.sin(angle);
          const tip = new V(u, ground(u, v) - .06, v);
          if (Math.abs(tip.y - y) > .78 || this.distanceToTrail(u, v) < 1.3) continue;
          const joint = base.clone().lerp(tip, .53);
          joint.x += .18 * Math.sin(angle);
          joint.y = ground(joint.x, joint.z) + .07;
          limb(base, joint, .14 * scale, .075 * scale, bark, 4, false);
          limb(joint, tip, .075 * scale, .016, bark, 4, false);
        }
        if (random() > .14 || this.graph.biome('meadow', x, z) > .45) continue;
        const angle = random() * 6.28, radius = .055 + random() * .16;
        const length = 1.2 + radius * 13;
        const at = (t: number) => {
          const u = x + (.56 + t * length) * Math.cos(angle), v = z + (.56 + t * length) * Math.sin(angle);
          return new V(u, ground(u, v) + radius * .52, v);
        };
        const a = at(0), b = at(1);
        if (Math.abs(a.y - b.y) > 1.2) continue;
        let clear = true;
        for (let i = 0; i <= 8; i++) {
          const p = at(i / 8), s = this.graph.sampleSpine(p.x, p.z);
          if (s.dist < s.width * .75 + .55 || this.graph.shore(p.x, p.z) < 1 ||
            Math.abs(p.y - THREE.MathUtils.lerp(a.y, b.y, i / 8)) > radius * .8) {
            clear = false; break;
          }
        }
        if (!clear) continue;
        limb(a, b, radius * 1.25, radius * .76, bark);
        for (let j = 0; j < 3; j++) {
          const p = a.clone().lerp(b, .22 + j * .3);
          const side = j % 2 ? 1 : -1;
          const tip = p.clone().add(new V(-side * .52 * Math.sin(angle), random() * .37, side * .52 * Math.cos(angle)));
          limb(p, tip, radius * .35, .019, bark);
        }
      }
    }

    // Keep shafts inside redwood stands, with giants on both sides of the trail.
    _shaftSites(region: WorldRegionLike) {
      const giants = this.placedFoliage.filter(tree => tree.kind === 'giant');
      const sites: [number, number, number][] = [], random = mulberry32(877);
      for (const id of Object.keys(region.trails)) {
        const line = this.graph.trails[id] as WorldLineLike;
        if (line.faint) continue;
        for (let u = 4; u < line.length; u += 4) {
          const q = line.at(u), crossing = 6 + random() * 3, width = 1 + random() * .75;
          const x = q.x - SHAFT.x * crossing, z = q.z - SHAFT.z * crossing;
          if (sites.some(([a, b]) => (x - a) ** 2 + (z - b) ** 2 < 9 ** 2)) continue;
          let left = 0, right = 0;
          for (const tree of giants) {
            if ((tree.x - q.x) ** 2 + (tree.z - q.z) ** 2 > 22 ** 2) continue;
            if ((tree.z - q.z) * q.tx > (tree.x - q.x) * q.tz) left++;
            else right++;
          }
          if (left >= 2 && right >= 2 && left + right >= 5) sites.push([x, z, width]);
        }
      }
      return sites;
    }

    // Use canopy shadows to vary the light, leaving a faint shaft in deep shade.
    _shafts(region: WorldRegionLike) {
      const batch = new Batch(96);
      const axis = `const vec3 axis=vec3(${SHAFT.x},${SHAFT.y},${SHAFT.z});`;
      for (const [x, z, width] of this._shaftSites(region)) {
        const ground = this.getGrottoGroundHeight(x, z);
        if (ground === null) continue;
        // Fade out above head height, leaving the ground to the ordinary sunlight.
        const y = ground + 2.5, length = 22;
        const foot = [x, y, z], head = [x + SHAFT.x * length, y + SHAFT.y * length, z + SHAFT.z * length];
        batch.quad(foot, foot, head, head, [width, Math.sin(x + z), 0]);
      }
      const meshes = batch.draw(this.scene, paint(`
        vec3 wide=normalize(cross(axis,cameraPosition-p)); float across=abs(st.x-.5)*2., far=distance(cameraPosition,p);
        float k=(1.-smoothstep(.1,1.,across))*smoothstep(0.,.30,st.y)*(1.-smoothstep(.45,1.,st.y))*smoothstep(5.,13.,far)*(1.-smoothstep(32.,52.,far));
        // Fade end-on views where the shaft would look like a vertical smear.
        vec2 viewXZ=cameraPosition.xz-p.xz;
        k*=1.-smoothstep(.75,.96,abs(dot(viewXZ,normalize(axis.xz)))/max(length(viewXZ),.001));
        if(k<.01) discard;
        float lit=sunlight(p,vec3(0.),2.);
        float shade=1.-.5*sunShadow1(p+wide*3.2)-.5*sunShadow1(p-wide*3.2);
        k*=.30+.70*lit*mix(.45,1.,shade);
        k*=.8+.2*noise(vec2(st.x*3.+ink.y*9.,time*.12));
        // Blend toward sunlight so overlapping shafts cannot blow out a sightline.
        c=vec3(1.,.86,.56);
      `, {
        declare: axis, head: axis,
        vertex: `
          p+=normalize(cross(axis,cameraPosition-p))*color.r*(uv.x-.5)*2.;
        `,
        finish: 'gl_FragColor=vec4(c,k*.34);', transparent: true, depthWrite: false,
      }));
      for (const m of meshes) { m.userData.noShadow = true; m.renderOrder = 3; m.geometry.computeBoundingSphere(); m.geometry.boundingSphere!.radius += 3; }
      this.shafts = meshes;
    }

    finalizeFoliage(level: { keepsake?: { position: XZ }; sites?: { aunts: { at(u: number, y: number, v: number): THREE.Vector3; yaw: number } }; pier?: { start: XZ; yaw: number }; interactables?: unknown[] }) {
      // Only Woodland 1 is planted so far.
      const joined = this.graph, region = joined.regions[0] as unknown as WorldRegionLike, plan = { ...this.landscape.plan, planting: region.planting }, b = region.bounds, rand = this.rand;
      let graph = joined;
      const mine = <T>(all: T[], group: string) => all.filter((_, i) => i < Object.keys(region[group] as Record<string, unknown>).length); // Lines are kept in the order of the regions.
      const { smoothstep: s } = THREE.MathUtils, P = window.QuietAscent.Placement;
      const sample = (r: () => number): [number, number] => [b.minX + 3 + r() * (b.maxX - b.minX - 6), b.minZ + 3 + r() * (b.maxZ - b.minZ - 6)];
      const clearings: [XZ, number][] = [[plan.start, 4.5], [plan.camp, 11], [plan.tower, 12], [plan.overlook, 7], [plan.fork, 8], [plan.falls, 14],
        ...[plan.bridge.from, plan.bridge.to].map(([x, z]: [number, number]): [XZ, number] => [{ x, z }, 5]), [{ x: plan.camp.seat[0], z: plan.camp.seat[1] }, 8]];
      const clear = (x: number, z: number) => clearings.some(([p, r]) => Math.hypot(x - p.x, z - p.z) < r);
      // Forest stands in clean-edged masses with open ground between them. Each area has its
      // own tree: old hemlock in the woods, spruce on the open hills, next to none in the canyon.
      const stand = (x: number, z: number) => s(this._clump(x, z, .027), .50, .57);
      const forest = (x: number, z: number) => (1 - graph.biome('canyon', x, z)) * Math.max(graph.biome('woods', x, z) * (.45 + .55 * stand(x, z)), stand(x, z) * (1 - .93 * s(graph.biome('meadow', x, z), .2, .5)));
      const put = (tree: PlacedTree, kind: string, tall: number, size: number) => {
        const { x, y, z } = tree;
        tree.kind = kind; tree.scale = Math.min(size, Math.min(graph.sightCeiling(x, z), this.vistaCeiling(x, z)) - y) / tall;
        if (tree.scale * tall < 3) return;
        this.placedFoliage.push(tree);
        this.builder.registry.register({ layer: 'foliage', type: 'circle', cx: x, cz: z,
          radius: (tree.type === 'pineTree' ? .18 : .22) * tree.scale, minY: y - 1, maxY: y + 3 * tree.scale, solid: true });
      };
      const room = (x: number, z: number, y: number) => graph.sightCeiling(x, z) - y, open = (x: number, z: number, trail: number) => !clear(x, z) && this.distanceToTrail(x, z) > trail && graph.shore(x, z) > 1.5 && !this.builder.isBlockedForFoliage(x, z, 1.5);
      // The trees that are meant to be noticed come first, and the forest keeps back from them.
      for (const [x, z, high, kind] of plan.planting.lone) put({ type: 'pineTree', x, y: graph.getGroundHeight(x, z) ?? 0, z }, kind, 8.2, high);
      for (const [cx, cz, radius, count] of plan.planting.groves) {
        const within = (r: () => number): [number, number] => { const a = r() * 6.283, d = Math.sqrt(r()) * radius; return [cx + Math.cos(a) * d, cz + Math.sin(a) * d]; };
        for (const tree of P.scatterInHabitat(this, 'broadleafTree', within, count, rand, { minSpacing: 4.2, maxAttempts: 400, exclude: (x, z, y) => !open(x, z, 3) || room(x, z, y) < 5 })) put(tree as PlacedTree, 'aspen', 9.2, 9 + 6 * rand());
      }
      const special: [number, number, number][] = [
        ...(plan.planting.groves as [number, number, number, number][]).map(([x, z, r]): [number, number, number] => [x, z, r + 3]),
        ...(plan.planting.lone as [number, number, number, string][]).map(([x, z]): [number, number, number] => [x, z, 9]),
        ...(plan.planting.drifts as [string, number, number, number, number][]).map(([, x, z, r]): [number, number, number] => [x, z, r * .8]),
      ];
      // The forest is chosen on this region's own ground, then thinned where joining another changed it.
      const grow = () => P.scatterInHabitat(this, 'pineTree', sample, 900, rand, {
        minSpacing: 4.4, maxAttempts: 12000,
        exclude: (x, z, y) => rand() > forest(x, z) || !open(x, z, 3.6) || room(x, z, y) < 5 || special.some(([a, b, r]) => Math.hypot(x - a, z - b) < r),
      });
      graph = this.graph = joined.alone();
      const trees = grow();
      const woody = trees.map(({ x, z }) => graph.biome('woods', x, z) > .45);
      graph = this.graph = joined;
      for (const [i, tree] of trees.entries()) {
        const woods = woody[i], young = rand() < .14;
        const kind = woods && !young ? 'hemlock' : 'spruce', size = young ? 5 + 3 * rand() : woods ? 17 + 9 * rand() : 11 + 7 * rand();
        if (P.checkHabitat(this, 'pineTree', tree.x, tree.z, { minSpacing: 0, exclude: (x, z, y) => !open(x, z, 3.6) || room(x, z, tree.y = y) < 5 }).ok) put(tree as PlacedTree, kind, 8.2, size);
      }
      const beyond = joined.regions[1] as unknown as WorldRegionLike | undefined;
      if (beyond) window.QuietAscent.OldForest.plant(this, { ...beyond, southOf: b.minZ + 14 } as unknown as Parameters<typeof window.QuietAscent.OldForest.plant>[1]);
      if (!this.textures) { this._deadwood(null); this._scree(null, graph); return; } // What she can walk into is there whether or not it is drawn.
      // Small growth has its own run of chance, so changing the trees or the rock leaves it alone.
      let r = mulberry32(7562 + Math.imul(28648, 0x6d2b79f5));
      const leafy = mulberry32(91), wood = new Batch(96), ground = new Batch(96);
      const GREEN = [.66, .92, .66]; // Grass in the woods, where sedge would be gold.
      const spray = (batch: Batch, x: number, y: number, z: number, w: number, h: number, k: number, angle: number, tint: number[]) => {
        const u = Math.cos(angle) * w * .5, v = Math.sin(angle) * w * .5;
        batch.quad([x - u, y, z - v], [x + u, y, z + v], [x + u, y + h, z + v], [x - u, y + h, z - v],
          tint, k / 8 + .001, 0, 1 / 8 - .002, 1);
      };
      this.flora = new window.QuietAscent.Flora({ scene: this.scene, textures: this.textures, vistaCeiling: (x, z) => this.vistaCeiling(x, z) }, this.placedFoliage, this.horizon!);
      this._deadwood(wood);
      const cliffs = window.QuietAscent.Cliffs.build(graph, mulberry32(88), (x: number, y: number, z: number, soil: boolean) => {
        const woods = graph.biome('woods', x, z) > .4;
        if (leafy() > (woods ? .75 : .3)) return;
        const fern = soil && woods, h = fern ? .5 + leafy() * .6 : .25 + leafy() * .4, turn = leafy() * 3;
        for (let j = 0; j < 2; j++) spray(ground, x, y - h * .1, z, h * (fern ? 2.3 : 2), h, fern ? 6 : 4, turn + j * 1.57, woods && !fern ? GREEN : [.9, .95, .85]);
      });
      this.cliffTop = cliffs.top;
      let before: { n: THREE.BufferAttribute; tail: number } | null = null;
      const cliffGeos: THREE.BufferGeometry[] = [];
      for (const { xyz, ink, st, index, head, tail } of cliffs.sheets) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(ink, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(st, 2));
        g.setIndex(index); g.computeVertexNormals();
        const n = g.attributes.normal as THREE.BufferAttribute;
        if (head && before && before.n.count - before.tail === head) for (let i = 0; i < head; i++) {
          const a = new THREE.Vector3().fromBufferAttribute(n, i).add(new THREE.Vector3().fromBufferAttribute(before.n, before.tail + i)).normalize();
          n.setXYZ(i, a.x, a.y, a.z); before.n.setXYZ(before.tail + i, a.x, a.y, a.z);
        }
        before = { n, tail };
        cliffGeos.push(g);
      }
      // Batch cliff sheets & end-caps into 80m spatial cells to cut ~98 draw calls down to ~20.
      const cliffCells = new Map<number, THREE.BufferGeometry[]>();
      for (const g of cliffGeos) {
        const p = g.attributes.position.array;
        if (!p.length) continue;
        const key = Math.floor(p[0] / 80) * 4096 + Math.floor(p[2] / 80);
        let list = cliffCells.get(key);
        if (!list) cliffCells.set(key, list = []);
        list.push(g);
      }
      for (const list of cliffCells.values()) {
        let totalV = 0, totalI = 0;
        for (const g of list) { totalV += g.attributes.position.count; totalI += g.index!.count; }
        const posArr = new Float32Array(totalV * 3), norArr = new Float32Array(totalV * 3);
        const colArr = new Float32Array(totalV * 3), uvArr = new Float32Array(totalV * 2);
        const idxArr = totalV < 65536 ? new Uint16Array(totalI) : new Uint32Array(totalI);
        let vOff = 0, iOff = 0;
        for (const g of list) {
          const vc = g.attributes.position.count, idx = g.index!.array;
          posArr.set(g.attributes.position.array as Float32Array, vOff * 3);
          norArr.set(g.attributes.normal.array as Float32Array, vOff * 3);
          colArr.set(g.attributes.color.array as Float32Array, vOff * 3);
          uvArr.set(g.attributes.uv.array as Float32Array, vOff * 2);
          for (let j = 0; j < idx.length; j++) idxArr[iOff++] = idx[j] + vOff;
          vOff += vc;
          g.dispose?.();
        }
        const merged = new THREE.BufferGeometry();
        merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
        merged.setAttribute('normal', new THREE.BufferAttribute(norArr, 3));
        merged.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
        merged.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
        merged.setIndex(new THREE.BufferAttribute(idxArr, 1));
        merged.computeBoundingSphere?.();
        this.rock?.add(merged);
        const mesh = new THREE.Mesh(merged, this.cliffMaterial);
        mesh.matrixAutoUpdate = false;
        this.scene.add(mesh);
      }

      // Underfoot each area has one plant, gathered in clumps with open ground between: fern
      // in the woods, sedge in the meadow. Colour comes only from the drifts in the plan.
      const KIND: Record<string, number> = { huckleberry: 0, parsley: 1, rushes: 2, heather: 3, sedge: 4, shrub: 5, fern: 6, lupine: 7 };
      const tall = [.7, .9, 1, .42, .62, 1.1, .7, .75], wide = [2, 1.5, 1.3, 2.3, 2.04, 2.04, 2.3, 2.04];
      // People can be seen from the trail: nothing grows where they stand, or between them and the way to them.
      const people = (window.QuietAscent.Hikers.spots(level as Parameters<typeof window.QuietAscent.Hikers.spots>[0]) as [number, number][]).map(([x, z]) => {
        let way = { x, z, d: Infinity };
        for (const line of Object.values(graph.trails) as WorldLineLike[]) if (!line.faint) for (let u = 0; u <= line.length; u++) { const q = line.at(u), d = Math.hypot(q.x - x, q.z - z); if (d < way.d) way = { x: q.x, z: q.z, d }; }
        return { x, z, dx: way.x - x, dz: way.z - z };
      });
      if (level.keepsake) { const { x, z } = level.keepsake.position; people.push({ x, z, dx: 0, dz: 0 }); } // Nor over the flat stone
      const hides = (x: number, z: number, pad: number) => people.some(p => {
        const t = THREE.MathUtils.clamp(((x - p.x) * p.dx + (z - p.z) * p.dz) / (p.dx * p.dx + p.dz * p.dz || 1), 0, 1);
        return Math.hypot(x - p.x - p.dx * t, z - p.z - p.dz * t) < 1.9 + pad || Math.hypot(x - p.x, z - p.z) < 3 + pad;
      });
      const plant = (kind: string, x: number, z: number, tint?: number[] | null) => {
        const k = KIND[kind], t = graph.sampleSpine(x, z), shore = graph.shore(x, z), bulky = k === 5 || k === 0;
        const grad = this.getTerrainGradient(x, z);
        if (!t.faint && t.dist < t.width + (bulky ? 1.3 : .5) || shore < .5 || (k === 2 && shore > 3.5) || (grad && grad.slope > (k === 6 ? 1.15 : .9)) || this.builder.isBlockedForFoliage(x, z, bulky ? 1.2 : .35) || (bulky && clear(x, z))) return;
        const y = this.getGrottoGroundHeight(x, z) ?? 0, h = Math.min(tall[k] * (.75 + .5 * r()), Math.max(.4, graph.sightCeiling(x, z) + .5 - y)), turn = r() * 3, v = .96 + r() * .08;
        if (hides(x, z, bulky || k === 2 ? 2 : 0)) return; // After the dice, so that everything else stays where it was
        for (let j = 0; j < 2; j++) spray(ground, x, y - h * (k === 6 ? .06 : .15), z, h * wide[k], h, k, turn + j * 1.57, tint || [v, v, v]);
      };
      const clump = (kind: string, cx: number, cz: number, radius: number, count: number) => { for (let i = 0; i < count; i++) { const a = r() * 6.283, d = radius * Math.sqrt(r()); plant(kind, cx + Math.cos(a) * d * 1.3, cz + Math.sin(a) * d * .8); } };
      for (const [kind, x, z, radius, count] of plan.planting.drifts) clump(kind, x, z, radius, count);
      for (let i = 0; i < 3800; i++) {
        const [x, z] = sample(r), meadow = graph.biome('meadow', x, z), woods = graph.biome('woods', x, z), canyon = graph.biome('canyon', x, z);
        const kind = woods > .45 ? 'fern' : meadow > .45 ? 'sedge' : canyon > .4 ? 'sedge' : 'shrub', often = { fern: .8, sedge: canyon > .4 ? .05 : .55, shrub: .12 }[kind];
        if (r() > often * s(this._clump(x, z, .04), .42, .6) || graph.wallDepth(x, z) > 2) continue;
        clump(kind, x, z, kind === 'shrub' ? 2 : 1.6 + 2.2 * r(), kind === 'shrub' ? 3 : 5 + 7 * r() | 0);
      }
      // The trail has a hem of small growth, in tufts with gaps between. Beyond it the hills stay bare.
      for (const line of mine(Object.values(graph.trails) as WorldLineLike[], 'trails')) for (let u = 3; u < line.length; u += .5) {
        const q = line.at(u), side = r() < .5 ? -1 : 1, woods = graph.biome('woods', q.x, q.z), canyon = graph.biome('canyon', q.x, q.z), meadow = graph.biome('meadow', q.x, q.z);
        if (r() > (canyon > .4 ? .18 : meadow > .45 ? .6 : .9) * s(this._clump(q.x + side * 40, q.z, .16), .34, .56)) continue;
        const roll = r(), kind = canyon > .4 || meadow > .45 ? 'sedge' : roll < .12 ? 'shrub' : roll < (woods > .45 ? .68 : .4) ? 'fern' : 'sedge';
        const width = graph.sampleSpine(q.x, q.z).width, off = side * (width + (kind === 'shrub' ? 1.7 + 1.6 * r() : .55 + 1.9 * r() ** 1.6));
        plant(kind, q.x - q.tz * off, q.z + q.tx * off, kind === 'sedge' && meadow <= .45 && canyon <= .4 ? GREEN : kind === 'fern' ? [1.12, 1.14, 1] : null);
      }

      if (beyond) {
        // The same again over the pass, with the forest floor deeper: fern and huckleberry under the big trees, moss
        // where little else grows, and sedge where the country opens towards the canyon.
        r = mulberry32(6031);
        const o = beyond.bounds, lines = (Object.entries(graph.trails) as [string, WorldLineLike][]).filter(([id]) => id in beyond.trails).map(([, line]) => line);
        for (const [kind, x, z, radius, count] of beyond.planting.drifts) clump(kind, x, z, radius, count);
        for (let i = 0; i < 11500; i++) {
          const x = o.minX + 3 + r() * (o.maxX - o.minX - 6), z = o.minZ + 3 + r() * (b.minZ - o.minZ), woods = graph.biome('woods', x, z), red = graph.redrock(x, z), patch = s(this._clump(x, z, .05), .36, .58);
          const roll = r(), kind = red > .3 ? 'sedge' : woods > .4 ? roll < .84 ? 'fern' : 'shrub' : roll < .55 ? 'sedge' : roll < .8 ? 'shrub' : 'heather';
          if (r() > (woods > .4 ? .95 : red > .3 ? .12 : .4) * patch || graph.wallDepth(x, z) > 2 || graph.inChasm(x, z)) continue;
          clump(kind, x, z, kind === 'shrub' ? 1.8 : 1.6 + 2.4 * r(), kind === 'shrub' ? 2 + 2 * r() | 0 : 5 + 7 * r() | 0);
        }
        // Where Ada walks, the wood closes in: whole beds of fern a few steps back from the tread.
        for (const line of lines) for (let u = 2; u < line.length; u += .8) {
          const q = line.at(u), off = (r() < .5 ? -1 : 1) * (q.w + 2.5 + 15 * r()), x = q.x - q.tz * off, z = q.z + q.tx * off;
          if (r() > graph.biome('woods', x, z) * s(this._clump(x, z, .09), .30, .50) || graph.wallDepth(x, z) > 2 || graph.inChasm(x, z)) continue;
          const shrub = r() < .2;
          clump(shrub ? r() < .5 ? 'huckleberry' : 'shrub' : 'fern', x, z, shrub ? 1.6 : 1.4 + 1.8 * r(), shrub ? 3 : 6 + 6 * r() | 0);
        }
        for (const line of lines) for (let u = 2; u < line.length; u += .42) {
          const q = line.at(u), side = r() < .5 ? -1 : 1, woods = graph.biome('woods', q.x, q.z), red = graph.redrock(q.x, q.z);
          if (r() > (red > .3 ? .2 : .92) * s(this._clump(q.x + side * 40, q.z, .15), .30, .54)) continue;
          const roll = r(), kind = red > .3 ? 'sedge' : roll < .14 ? 'shrub' : roll < (woods > .4 ? .82 : .35) ? 'fern' : 'sedge';
          const off = side * (line.faint ? 2.6 * r() : q.w + (kind === 'shrub' ? 1.7 + 1.8 * r() : .55 + 2.3 * r() ** 1.5));
          plant(kind, q.x - q.tz * off, q.z + q.tx * off, kind === 'sedge' && red <= .3 ? GREEN : kind === 'fern' ? [1.08, 1.12, 1] : null);
        }
      }

      if (beyond) this._shafts(beyond);

      const rubble = new Batch(96);
      this._scree(rubble, graph);
      rubble.draw(this.scene, this.stoneMaterial);
      if (this.barkMaterial) wood.draw(this.scene, this.barkMaterial);
      const groundShadow = new THREE.ShaderMaterial({
        uniforms: { plants: uniforms.plants }, side: THREE.DoubleSide, colorWrite: false,
        vertexShader: 'varying vec2 st; void main(){ st=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'uniform sampler2D plants; varying vec2 st; void main(){ if(texture2D(plants,st).a<.39) discard; }',
      });
      const groundMeshes = ground.draw(this.scene, paint(`
        c*=leaf.rgb; float beam=sunlight(p,vec3(0.,2.5,0.),3.);
        c*=mix(mix(vec3(.52,.62,.80),vec3(.62,.54,.72),warm),vec3(1.10,1.04,.94),beam)*(.80+.26*st.y);
      `, { vertex: 'float bend=uv.y*uv.y*.05; p.x+=bend*sin(time*1.4+p.x*.35+p.z*.22); p.z+=bend*.6*cos(time*1.1+p.z*.3);',
        early: 'vec4 leaf=texture2D(plants,st); if(leaf.a<.39) discard; leaf.rgb/=leaf.a;' }));
      for (const m of groundMeshes) m.userData.shadowMaterial = groundShadow;
      this.underfoot = groundMeshes; // Left out of the lake's reflection.
    }

    ridgeExposure(pos: { x: number; y: number; z: number }) {
      // Wind and a wider lens where Ada stands above the country to the south.
      const s = THREE.MathUtils.smoothstep, g = this.graph, { x, y, z } = pos;
      const drop = y - (g.getGroundHeight(x, z - 26) ?? y);
      return s(drop, 3, 14) * (1 - .7 * g.biome('woods', x, z)) + .5 * g.biome('meadow', x, z) * s(y, 28, 42) * (1 - s(drop, 3, 14));
    }

    update(dt: number, time: number, pos: THREE.Vector3, _sound: unknown, _underwater: boolean, camera: THREE.Camera) {
      this.flora?.update(camera.position);
      this.hidden?.update(camera.position, dt === 0);
      this.sky?.position.copy(camera.position);
      window.QuietAscent.Lake.tick(time);
      uniforms.time.value = time; uniforms.ada.value.copy(pos).y += 1;
    }
  }
  return MountainWorld;
}
window.QuietAscent.MountainWorld = createWorldModule();

(function () {
  window.QuietAscent = window.QuietAscent || {};

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Direct display-space inks under one low sun. A region map carries valley
  // shadow, canyon warmth, meadow and deep woods to every surface that needs them.
  const SPAN = 490, CENTER = [2.5, 35];
  const SUN = new THREE.Vector3(-.78, .62, -.42).normalize();
  const rgb = n => [n >> 16, (n >> 8) & 255, n & 255].map(v => v / 255);
  const f1 = v => Number(v).toFixed(3);
  const falls = window.QuietAscent.landscape.falls;
  const LAMP = [falls.x - 18.2 * falls.out[0] + 1.5 * falls.out[1], falls.pool + .9, falls.z - 18.2 * falls.out[1] - 1.5 * falls.out[0]].map(f1);
  const sunDir = `vec3(${f1(SUN.x)},${f1(SUN.y)},${f1(SUN.z)})`;
  function paint(uniforms, body, sway = '', earlyOut = '') {
    return new THREE.ShaderMaterial({
      uniforms, vertexColors: true, side: THREE.DoubleSide,
      extensions: { derivatives: true },
      vertexShader: `
        varying vec3 p, ink, bedNormal;
        varying vec2 st;
        uniform float time;
        void main(){
          p=(modelMatrix*vec4(position,1.)).xyz;
          bedNormal=normal; ink=color; st=uv;
          ${sway}
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader: `
        varying vec3 p,ink,bedNormal;
        varying vec2 st;
        uniform sampler2D atlas,shade,region;
        uniform float time;
        float hash(vec2 a){
          vec3 p3=fract(vec3(a.xyx)*.1031);
          p3+=dot(p3,p3.yzx+33.33);
          return fract((p3.x+p3.y)*p3.z);
        }
        float noise(vec2 a){
          vec2 i=floor(a),f=fract(a); f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
        }
        void main(){
          ${earlyOut}
          float dist=distance(cameraPosition,p);
          vec2 at=(p.xz-vec2(${CENTER.map(f1)}))/${f1(SPAN)}+.5;
          float light=texture2D(shade,at).r;
          vec4 area=texture2D(region,at);
          float day=area.r, warm=area.g, meadow=area.b, woods=area.a;
          vec3 cool=mix(mix(vec3(.56,.64,.84),vec3(.78,.70,.86),warm),vec3(1.),day);
          vec3 c=ink;
          ${body}
          // Lantern light in the cave, which is otherwise dark.
          vec3 cave=p-vec3(${LAMP});
          float in_=(1.-smoothstep(9.,13.,length(cave.xz)))*(1.-smoothstep(3.,6.,cave.y))*(1.-day);
          c*=mix(vec3(1.),vec3(.40,.42,.60)+vec3(1.75,1.25,.75)*exp(-dot(cave,cave)*.045),in_);
          // Air thickens in the valley. Near air is blue-green and far air is lit.
          float air=max(dist-22.,0.)*.0031*(1.+.55*exp(-max(p.y-8.,0.)*.045));
          vec3 haze=mix(vec3(.47,.61,.67),vec3(.96,.77,.58),smoothstep(70.,400.,dist));
          gl_FragColor=vec4(mix(c,haze,1.-exp(-air)),1.);
        }`
    });
  }

  // Bedded rock: slate granite in the woods, terracotta sandstone in the canyon.
  const stone = (ground = false) => `
    vec3 n=${ground ? 'normalize(floor(bn*5.+.5))' : 'normalize(cross(dFdx(p),dFdy(p)))'};
    ${ground ? '' : 'if(dot(n,cameraPosition-p)<0.) n=-n;'}
    vec2 q=vec2(p.x+.62*p.z,p.y*2.+p.x*.43-p.z*.24);
    float seam=noise(q*.34);
    float bed=p.y+.05*p.x-.035*p.z+.7*noise(p.xz*.06);
    float joint=fract(bed*.43);
    float layer=hash(vec2(floor(bed*.43),3.));
    float exposed=smoothstep(.40,.70,noise(vec2(q.x*.22,floor(bed*.43))));
    float sun=dot(n,${sunDir});
    vec3 coolRock=mix(vec3(.32,.34,.40),vec3(.47,.48,.49),smoothstep(-.5,.35,sun));
    coolRock=mix(coolRock,vec3(.69,.65,.56),smoothstep(.30,.72,sun));
    vec3 warmRock=mix(vec3(.44,.27,.34),vec3(.68,.38,.28),smoothstep(-.48,.34,sun));
    warmRock=mix(warmRock,vec3(.95,.66,.40),smoothstep(.28,.72,sun));
    warmRock*=mix(vec3(.90,.84,.88),vec3(1.06,1.04,.98),layer);
    vec3 granite=mix(coolRock,warmRock,warm);
    granite*=.93+.12*seam+.035*noise(q*5.);
    granite*=1.-exposed*(.20*(1.-smoothstep(.0,.05,joint))+.09*step(.80,joint));
    ${ground ? '' : 'granite*=cool;'}
  `;
  const soil = `
    vec3 bn=normalize(bedNormal);
    vec2 a=p.xz;
    float fleck=noise(a*8.);
    float mottle=noise(a*.28)+.24*noise(a*2.)+.12*fleck;
    float path=smoothstep(-.18,.15,ink.x*8.-4.+mottle*.88-.54);
    vec3 forest=mix(vec3(.17,.29,.18),vec3(.40,.47,.22),smoothstep(.3,1.05,mottle));
    vec3 needles=mix(vec3(.24,.22,.15),vec3(.44,.33,.20),mottle*.8);
    forest=mix(forest,needles,woods*smoothstep(.52,.80,noise(a*.13+7.)));
    vec3 open=mix(vec3(.31,.42,.22),vec3(.60,.58,.29),smoothstep(.26,1.,mottle));
    vec3 gold=mix(vec3(.54,.49,.24),vec3(.79,.65,.34),smoothstep(.2,1.1,mottle));
    vec3 grass=mix(mix(open,forest,woods),gold,meadow*.88);
    grass=mix(grass,vec3(.75,.55,.32)*(.8+.3*mottle),warm*.80);
    vec3 earth=mix(vec3(.45,.28,.18),vec3(.79,.57,.36),mottle*.82);
    earth=mix(earth,vec3(.86,.56,.36)*(.7+.4*mottle),warm*.7);
    earth+=.075*step(.81,fleck)-.12*step(fleck,.14);
    // Leaf litter and pebbles collect along the edges of the tread.
    c=mix(earth,grass,path);
    float wash=smoothstep(.25,.85,ink.y+.55*(mottle-.75));
    float cliff=1.-smoothstep(.69,.77,bn.y+.15*woods+.26*(mottle-.65)+.10*(noise(a*2.6)-.5));
    if(wash>.001 || cliff>.001){
      ${stone(true)}
      if(wash>.001){
        vec3 gravel=mix(vec3(.46,.43,.40),vec3(.70,.63,.52),mottle*.8)*(.86+.24*step(.55,noise(a*3.1))+.16*step(.7,fleck));
        c=mix(c,mix(gravel,granite,max(warm,1.-smoothstep(.5,.8,n.y))),wash);
      }
      c=mix(c,granite,cliff);
    }
    c*=.80+.34*smoothstep(-.1,.75,dot(bn,${sunDir}));
    c*=mix(vec3(.42,.50,.64),vec3(1.08,1.02,.93),light)*cool;
  `;
  // st carries distance across and along the current. ink: steepness, edge, flow.
  const stream = `
    vec2 a=mix(st*.45,vec2(st.x,st.y-time*(1.5+4.5*ink.x)),ink.z);
    float r=noise(vec2(a.x*4.6,a.y*.62)+noise(a*1.4)*1.3);
    float wave=noise(a*vec2(.9,.30)+r*.4);
    c=mix(vec3(.05,.27,.31),vec3(.20,.56,.58),wave);
    c=mix(c,vec3(.80,.85,.76),smoothstep(.52,.95,wave+r*.24)*(.25+.45*light)*day);
    float foam=ink.x*(.45+.9*r)+smoothstep(.80,1.,ink.y)*(.25+.5*r)*(.3+ink.z);
    c=mix(c,vec3(.94,.96,.92),smoothstep(.42,.80,foam));
    c*=mix(vec3(.74,.80,.92),vec3(1.),day);
  `;

  // Quads grouped by ground cell, so views only draw the country they face.
  // Indexed quads (4 verts + 6 indices) save 33% vertex memory & shader work.
  class Batch {
    constructor(cellSize = 48) { this.cells = new Map(); this.cellSize = cellSize; }
    quad(a, b, c, d, col, u = 0, v = 0, w = 1, h = 1) {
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
    draw(scene, material) {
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

  // Painted foliage atlas: dark hemlocks/pines (0-1), warm golden aspens/birches (2-3),
  // tall golden meadow sedge (4), woody shrubs (5), sword fern (6), lupine and paintbrush (7).
  // Batches Canvas2D strokes by (color, width) so ~108k segments flush in ~80 draw calls.
  function nursery() {
    const rand = mulberry32(421);
    const canvas = document.createElement('canvas');
    canvas.width = 2048; canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.scale(0.5, 0.5);
    let buckets = new Map();
    function stroke(x, y, u, v, w, color) {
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
      const birch = k === 2 || k === 3;
      if (k < 4) {
        const paints = birch
          ? ['#224136', '#466c32', '#7e9735', '#c4b83e', '#e5cd55']
          : ['#0e262a', '#163b31', '#235440', '#497445', '#87a354'];
        for (let j = 0; j < 62; j++) {
          const f = j / 62, side = j % 2 ? 1 : -1;
          const y = 944 - f * 894 + rand() * 32;
          const len = (.32 + .68 * rand()) * (birch ? 216 * Math.sin(f * 2.85) : 226 * Math.pow(1 - f, .6) + 12);
          const rise = birch ? -len * (.64 + rand()) : len * (.43 - f * .87) - 15;
          const bare = f < (birch ? .42 : .22) + rand() * .21;
          let x0 = 256, y0 = y;
          for (let i = 1; i <= 12; i++) {
            const t = i / 12, x = 256 + side * t * len, v = y + t * rise + Math.sin(t * 3.14) * len * .14 + rand() * 5;
            stroke(x0, y0, x, v, 1 + 5 * (1 - t), birch ? '#625e46' : '#2d2120');
            x0 = x; y0 = v;
            if (bare && t > .42) break; if (t < .19) continue;
            const lit = rand() + .42 * f - .001 * x;
            for (let b = 0; b < 6; b++) {
              const dx = side * (rand() * 32 - 6), dy = rand() * 63 - 46;
              const color = paints[Math.max(0, Math.min(4, Math.floor(lit * 2.9 + 1 - dy * .025)))];
              stroke(x, v, x + dx, v + dy, 4, color);
              for (let m = 0; m < 9; m++) {
                const px = x + dx * rand(), py = v + dy * rand();
                stroke(px, py, px + side * (rand() * 19 - 4), py + rand() * 24 - 17, birch ? 9 : 3, color);
              }
            }
          }
        }
        flushStrokes();
      } else if (k === 6) {
        ctx.scale(1, 2);
        for (let j = 0; j < 17; j++) {
          const a = (j / 16 - .5) * 2.7, reach = 190 + rand() * 60, tone = ['#1f4a33', '#2f6a3a', '#4c8a41', '#7ca548'][j % 4];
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
          const paints = j % 3 ? ['#8b5aa0', '#b07ac0', '#5f4a8c'] : ['#e0633a', '#f08c46', '#c94a33'];
          for (let i = 0; i < 15; i++) {
            const t = .52 + .48 * i / 15, px = x + dx * t + (rand() - .5) * 22 * (1.35 - t), py = 510 - h * t;
            stroke(px, py, px + 6, py - 8, 11, paints[i % 3]);
          }
        }
        flushStrokes();
      } else {
        ctx.scale(1, 2);
        for (let j = 0; j < 170; j++) {
          const x = 100 + rand() * 312, y = 510, h = (70 + rand() * 360) * Math.sin(x / 163);
          const dx = (x - 256) * .53 + rand() * 71 - 50;
          const c = ['#455a2a', '#748431', '#a5a73a', '#c9b84a', '#e3cb64'][Math.floor(rand() * 5)];
          if (k === 4) {
            ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.lineTo(x + dx, y - h); ctx.lineTo(x + 6, y); ctx.fill();
            if (j % 11 === 0) stroke(x + dx, y - h, x + dx * 1.12, y - h - 30, 5, '#f8d784');
          } else {
            stroke(x, y, x + dx, y - h, 4, '#243a2a');
            for (let i = 0; i < 12; i++) {
              const t = rand(), u = x + t * dx, v = y - h * t;
              stroke(u, v, u + rand() * 84 - 42, v - 23, 15, t < .5 ? '#1b3d31' : j % 3 ? '#466f32' : '#859838');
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

  // Pre-rendered dappled tree canopy shadow stamps (replaces ~116k Canvas2D ellipse calls with ~2.2k drawImage calls).
  function makeShadowStamps() {
    const rand = mulberry32(919);
    const treeStamps = [];
    const sz = 128;
    for (let s = 0; s < 4; s++) {
      const c = document.createElement('canvas');
      c.width = c.height = sz;
      const ctx = c.getContext('2d');
      // Normalized tree height h = 1, mapped into [0..sz] with origin at (24, 32).
      const ox = 24, oy = 32, scale = 58;
      const dx = -SUN.x * 1.1, dz = -SUN.z * 1.1;
      const ell = (x, z, rx, rz, op) => {
        ctx.fillStyle = 'rgba(0,0,0,' + op + ')';
        ctx.beginPath();
        ctx.ellipse(ox + x * scale, oy + z * scale, Math.max(0.6, rx * scale), Math.max(0.6, rz * scale), .49, 0, Math.PI * 2);
        ctx.fill();
      };
      ell(0, 0, 0.08, 0.055, .66);
      ell(dx * .5, dz * .5, .56, .022, .7);
      for (let i = 0; i < 48; i++) {
        const t = .22 + rand() * .79, off = (rand() - .5) * .34 * (1 - t * .57);
        ell(t * dx - off * .45, t * dz + off, .03 + rand() * .10, .010 + rand() * .028, .44);
      }
      treeStamps.push({ canvas: c, ox, oy, scale, sz });
    }
    const dot = document.createElement('canvas');
    dot.width = dot.height = 32;
    const dctx = dot.getContext('2d');
    dctx.fillStyle = 'rgba(0,0,0,0.52)';
    dctx.beginPath();
    dctx.ellipse(16, 16, 14, 10, .49, 0, Math.PI * 2);
    dctx.fill();
    return { treeStamps, dot };
  }

  class MountainWorld {
    constructor(scene, textures) {
      this.scene = scene;
      this.textures = textures;
      this.rand = mulberry32(7562);
      this.wallColliders = []; this.cameraOccluders = []; this.placedFoliage = [];
      this.waterLevel = 0;
      this.matBark = new THREE.MeshToonMaterial({ color: 0x4c3426 });
      const Q = window.QuietAscent;
      this.landscape = new Q.Landforms(Q.landscape);
      this.graph = new Q.Basin(this.landscape.plan);
      this.builder = new Q.WorldBuilder(scene, this);
      if (textures) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 2048;
        this.shadow = canvas.getContext('2d');
        this.shadow.scale(2048 / SPAN, 2048 / SPAN);
        this.shadow.translate(SPAN / 2 - CENTER[0], SPAN / 2 - CENTER[1]);
        this.shadow.fillStyle = 'white';
        this.shadow.fillRect(CENTER[0] - SPAN / 2, CENTER[1] - SPAN / 2, SPAN, SPAN);
        const shade = new THREE.CanvasTexture(canvas); shade.flipY = false;
        this.uniforms = { shade: { value: shade }, region: { value: this._regions() }, atlas: { value: nursery() }, time: { value: 0 } };
        this.barkMaterial = paint(this.uniforms, `
          vec3 n=normalize(cross(dFdx(p),dFdy(p))); if(dot(n,cameraPosition-p)<0.) n=-n;
          float along=noise(p.xz*1.1+p.y*.8), grain=noise(vec2(dot(p,vec3(1.7,9.,1.3)),dot(p.xz,vec2(1.1,.9)))*1.6);
          c=mix(vec3(.17,.11,.12),vec3(.49,.32,.22),.25+.6*grain);
          c=mix(c,vec3(.72,.47,.30),smoothstep(.25,.8,dot(n,${sunDir}))*.45);
          float moss=smoothstep(.35,.8,n.y+.5*along-.18)*(1.-warm)*(1.-meadow*.6);
          c=mix(c,mix(vec3(.24,.36,.15),vec3(.48,.56,.22),grain),moss*.85);
          c*=mix(.62,1.06,light)*cool;
        `);
        this.earthMaterial = paint(this.uniforms, `
          float clod=noise(p.xy*4.+p.z*3.)+.4*noise(p.zy*11.);
          c=mix(vec3(.19,.12,.10),vec3(.46,.29,.19),clod*.75)*cool;
        `);
        this.riverStoneMaterial = paint(this.uniforms, stone() + `
          float dry=smoothstep(.03,.39,st.x+.07*(seam-.5));
          float moss=smoothstep(.55,.95,n.y)*smoothstep(.42,.66,noise(p.xz*1.3)+.18*seam)*dry*(1.-warm);
          granite=mix(granite,mix(vec3(.27,.38,.18),vec3(.52,.56,.25),noise(p.xz*6.))*cool,moss*.8);
          c=granite*mix(vec3(.42,.56,.61),vec3(1.),dry)*mix(.59,1.06,light);
        `);
        this.timber = paint(this.uniforms, `
          vec2 q=abs(dFdx(p.y))+abs(dFdy(p.y))<.001?p.xz:p.xy;
          float grain=noise(q*vec2(.68,24.)+noise(q*1.7)*.38);
          float band=hash(floor(p.zz*2.2));
          vec3 normal=normalize(cross(dFdx(p),dFdy(p)));
          c=mix(vec3(.24,.14,.11),vec3(.74,.51,.30),.32+grain*.48+band*.2);
          c*=.57+.45*max(normal.y,0.);
          c*=(.74+.26*light)*cool;
        `);
        this.stoneMaterial = paint(this.uniforms, stone() + `
          float moss=smoothstep(.6,.95,n.y)*smoothstep(.40,.62,noise(p.xz*.9)+.16*seam)*(1.-warm);
          granite=mix(granite,mix(vec3(.30,.39,.18),vec3(.58,.57,.27),noise(p.xz*5.))*cool,moss*.75);
          c=granite*mix(.68,1.06,light);`);
        // Cliffs. ink.x: how exposed the rock is. st.y: height over the foot of the wall.
        this.cliffMaterial = paint(this.uniforms, `
          vec3 n=normalize(cross(dFdx(p),dFdy(p))); if(dot(n,cameraPosition-p)<0.) n=-n;
          float sun=dot(n,${sunDir});
          vec2 q=vec2(abs(n.x*.8+n.z*.6)>.7*length(n.xz)?p.x*.6-p.z*.8:p.x*.8+p.z*.6,p.y);
          // Tree shadows fall along the sun's slant, not straight down the face.
          light=texture2D(shade,at-vec2(${f1(SUN.x / SUN.y)},${f1(SUN.z / SUN.y)})*max(st.y,0.)/${f1(SPAN)}).r;
          float brush=noise(q*vec2(.9,1.6)+noise(q*.7)*2.), grit=noise(q*vec2(5.,7.)), broad=noise(q*.23+3.);
          float lit=smoothstep(-.15,.75,sun+.24*(brush-.5));
          vec3 low=mix(vec3(.31,.30,.36),vec3(.38,.27,.33),warm), mid=mix(vec3(.50,.46,.47),vec3(.62,.38,.31),warm), high=mix(vec3(.83,.70,.55),vec3(.96,.66,.40),warm);
          c=lit<.5?mix(low,mid,lit*2.):mix(mid,high,lit*2.-1.);
          c*=(.86+.22*broad)*(.93+.14*grit);
          // Beds of slightly different rock, and stains drawn down from the ledges.
          float bed=p.y+.05*p.x-.035*p.z+1.6*noise(p.xz*.09)+.25*noise(q*1.4);
          c*=.92+.15*noise(vec2(bed*1.3,2.));
          c*=1.-.30*smoothstep(.50,.80,noise(vec2(q.x*1.7+.3*brush,p.y*.13)))*(1.-max(n.y,0.));
          c=mix(c,vec3(.62,.64,.48)*(.55+.5*lit),smoothstep(.70,.76,noise(q*1.5+9.)+.1*grit)*.32*(1.-warm));
          // Moss and soil settle on ledges and creep up from the ground.
          float damp=noise(p.xz*.9+p.y*.6)+.3*(grit-.5);
          float moss=max(smoothstep(.52,.70,n.y+.32*(damp-.5)),(1.-smoothstep(.5,.75,st.y*.55+.7*damp-.1))*.85)*(1.-.85*warm);
          c=mix(c,mix(vec3(.20,.30,.16),vec3(.53,.56,.25),.4*grit+.6*lit),moss*.9);
          c*=ink.x*mix(.82,1.,smoothstep(0.,2.,st.y))*mix(vec3(.70,.70,.78),vec3(1.06,1.03,.97),light)*mix(cool,vec3(1.),.5);
        `);
        scene.fog = new THREE.FogExp2(0xc9ab98, .0031);
        scene.add(new THREE.HemisphereLight(0xfff1cf, 0x6b7f9a, .92));
        const sun = new THREE.DirectionalLight(0xffe1ac, 1.55);
        sun.position.copy(SUN).multiplyScalar(100); scene.add(sun);
        this._horizon();
      } else this.stoneMaterial = this.matBark;
      this._terrain();
    }

    _sampleTrailSpine(x, z) { return this.graph.sampleSpine(x, z); }
    distanceToTrail(x, z) { return this.graph.sampleSpine(x, z).dist; }
    // Is this point inside standing rock? The camera must never be.
    inCliff(x, y, z) {
      if (!this.cliffTop || !(this.graph.wallDepth(x, z) > window.QuietAscent.Cliffs.FRONT - .15)) return false;
      const { minX, minZ, cell } = this.graph.plan.bounds;
      return this.cliffTop[Math.round((z - minZ) / cell) * this.graph.grid.cols + Math.round((x - minX) / cell)] > y - .2;
    }

    getGrottoGroundHeight(x, z) { return this.graph.getGroundHeight(x, z); }
    getHazardWaterLevel(x, z, groundY) { return this.graph.getWaterLevel(x, z, groundY, 'hazard'); }
    getDeepWaterLevel(x, z, groundY) { return this.graph.getWaterLevel(x, z, groundY, 'deep'); }
    getWaterLevel(x, z, precomputedGroundY) { return this.graph.getWaterLevel(x, z, precomputedGroundY); }

    getTerrainGradient(x, z, eps = 0.65) {
      const hL = this.getGrottoGroundHeight(x - eps, z);
      const hR = this.getGrottoGroundHeight(x + eps, z);
      const hD = this.getGrottoGroundHeight(x, z - eps);
      const hU = this.getGrottoGroundHeight(x, z + eps);
      if (hL === null || hR === null || hD === null || hU === null) return null;
      const gx = (hR - hL) / (2 * eps);
      const gz = (hU - hD) / (2 * eps);
      return { gx, gz, slope: Math.hypot(gx, gz) };
    }

    // Valley shadow, canyon, meadow and deep woods, sampled over the whole map.
    _regions() {
      const n = 256, data = new Uint8Array(n * n * 4), g = this.graph, { smoothstep: s } = THREE.MathUtils;
      const { minX, minZ, cell } = g.plan.bounds, { cols, rows, h: gridH } = g.grid;
      const invCell = 1 / cell, maxC = cols - 1, maxR = rows - 1;
      const heightAt = (x, z) => {
        const u = (x - minX) * invCell, v = (z - minZ) * invCell;
        if (!(u >= 0 && v >= 0 && u <= maxC && v <= maxR)) return null;
        const i = u < maxC ? u | 0 : maxC - 1, j = v < maxR ? v | 0 : maxR - 1, k = j * cols + i;
        const fx = u - i, fz = v - j, h0 = gridH[k], b = gridH[k + cols], d = gridH[k + 1];
        if (fx + fz <= 1) return h0 + (d - h0) * fx + (b - h0) * fz;
        const c = gridH[k + cols + 1];
        return c + (b - c) * (1 - fx) + (d - c) * (1 - fz);
      };
      const flat = Math.hypot(SUN.x, SUN.z), rise = SUN.y / flat, dx = SUN.x / flat, dz = SUN.z / flat;
      for (let j = 0; j < n; j++) {
        const z = CENTER[1] + ((j + .5) / n - .5) * SPAN;
        for (let i = 0; i < n; i++) {
          const x = CENTER[0] + ((i + .5) / n - .5) * SPAN;
          const h = heightAt(x, z), k = (j * n + i) * 4;
          let open = 1;
          if (h !== null) for (let d = 3; d < 90 && open > 0; d += 3) {
            const y = heightAt(x + dx * d, z + dz * d);
            if (y !== null) {
              const cand = .5 + (h + .8 + d * rise - y) / (1.2 + d * .07);
              if (cand < open) open = cand;
            }
          }
          // The cave has a roof that the height field cannot know about.
          const { u, v } = g.fallsFrame(x, z);
          if (Math.abs(v) < 6) open = Math.min(open, u > 24 ? 1 : 1 - s(u, 6, 10));
          data[k] = 255 * s(open, 0, 1);
          data[k + 1] = 255 * g.biome('canyon', x, z);
          data[k + 2] = 255 * g.biome('meadow', x, z);
          data[k + 3] = 255 * g.biome('woods', x, z);
        }
      }
      const texture = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
      texture.magFilter = texture.minFilter = THREE.LinearFilter;
      texture.needsUpdate = true;
      return texture;
    }

    _terrain() {
      const graph = this.graph, b = graph.computeTerrainBounds(), { smoothstep: s, clamp } = THREE.MathUtils;
      const { cols, rows, h, trailDist, trailWidth, canyon } = graph.grid;
      const geo = new THREE.PlaneGeometry(b.maxX - b.minX, b.maxZ - b.minZ, cols - 1, rows - 1);
      geo.rotateX(-Math.PI / 2);
      geo.translate((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
      const pos = geo.attributes.position, ink = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        pos.setY(i, h[i]);
        if (!this.textures) continue;
        const x = pos.getX(i), z = pos.getZ(i);
        const tDist = trailDist[i], tWidth = trailWidth[i], shore = graph.shore(x, z);
        ink[i * 3] = clamp(.5 + (tDist - tWidth * .72) / 8, 0, 1);
        const cWeight = canyon[i];
        ink[i * 3 + 1] = Math.max(
          shore < 2.8 ? 1 - s(shore, .3, 1.5 + 1.2 * this._clump(x, z, .3)) : 0,
          cWeight > 0.001 && tDist > 2 ? .75 * cWeight * s(this._clump(x, z, .07), .52, .72) * s(tDist, 2, 4) : 0
        );
      }
      this.builder.setTerrain(geo, cols);
      this._buildTerrainPerimeterSkirts(pos, cols - 1, rows - 1);
      const water = graph.waterSurfaces();
      if (!this.textures) return;
      geo.computeVertexNormals();
      geo.setAttribute('color', new THREE.Float32BufferAttribute(ink, 3));
      const soilMat = paint(this.uniforms, soil);
      // Tile terrain index buffers into 6x8 spatial chunks sharing the same GPU vertex attributes
      // so Three.js frustum culling skips ~65-75% of terrain triangles every frame.
      const tilesX = 6, tilesZ = 8;
      const wSegs = cols - 1, dSegs = rows - 1;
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
              const a = row + c, b1 = next + c, d = row + c + 1, e = next + c + 1;
              idx[o++] = a; idx[o++] = b1; idx[o++] = d;
              idx[o++] = b1; idx[o++] = e; idx[o++] = d;
            }
          }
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
          tileGeo.setIndex(new THREE.BufferAttribute(idx, 1));
          const cx = (minX + maxX) * .5, cy = (minY + maxY) * .5, cz = (minZ + maxZ) * .5;
          const rad = Math.hypot(maxX - cx, maxY - cy, maxZ - cz);
          tileGeo.boundingSphere = THREE.Sphere ? new THREE.Sphere(new THREE.Vector3(cx, cy, cz), rad) : { center: new THREE.Vector3(cx, cy, cz), radius: rad };
          const tileMesh = new THREE.Mesh(tileGeo, soilMat);
          tileMesh.matrixAutoUpdate = false;
          this.scene.add(tileMesh);
        }
      }
      const flow = paint(this.uniforms, stream);
      for (const surface of water) this.scene.add(new THREE.Mesh(surface, flow));
    }

    // Smooth 0..1 patchiness, so plants gather and leave gaps.
    _clump(x, z, scale) { return .5 + .5 * window.QuietAscent.Terrain.noise(x * scale + 31, z * scale - 17); }

    _buildTerrainPerimeterSkirts(terrainPos, wSegs, dSegs) {
      const colsPerRow = wSegs + 1;
      const cTop = new THREE.Color(0x63768a);
      const cMid = new THREE.Color(0x4b5c6f);
      const cBot = new THREE.Color(0x344354);
      const bottomY = -52;

      const pushOrientedTri = (indices, positions, a, b, c, outX, outZ) => {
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

      const buildRim = (side, rimIndices, outX, outZ, startCorner, endCorner) => {
        const positions = [], colors = [], indices = [];
        const last = rimIndices.length - 1;
        for (let i = 0; i <= last; i++) {
          const idx = rimIndices[i];
          const x = terrainPos.getX(idx), y = terrainPos.getY(idx), z = terrainPos.getZ(idx);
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
        skirt.receiveShadow = true;
        skirt.matrixAutoUpdate = false;
        skirt.updateMatrix();
        this.scene.add(skirt);
        this.cameraOccluders.push(skirt);
        return { side, outward: { x: outX, z: outZ }, mesh: skirt };
      };

      const eastRim = [], westRim = [], northRim = [], southRim = [];
      for (let r = 0; r <= dSegs; r++) { eastRim.push(r * colsPerRow + wSegs); westRim.push(r * colsPerRow); }
      for (let c = 0; c <= wSegs; c++) { northRim.push(c); southRim.push(dSegs * colsPerRow + c); }
      this.terrainSkirts = [
        buildRim('east', eastRim, 1, 0, [1, -1], [1, 1]),
        buildRim('west', westRim, -1, 0, [-1, -1], [-1, 1]),
        buildRim('north', northRim, 0, -1, [-1, -1], [1, -1]),
        buildRim('south', southRim, 0, 1, [-1, 1], [1, 1]),
      ];
    }

    _deadwood(wood, shade) {
      const random = mulberry32(378);
      const ground = (x, z) => this.getGrottoGroundHeight(x, z);
      function limb(a, b, r0, r1, bark, sides = 6, cap = true) {
        const axis = b.clone().sub(a).normalize();
        const across = new THREE.Vector3(-axis.z, 0, axis.x).normalize();
        const up = axis.clone().cross(across);
        const step = (Math.PI * 2) / sides;
        const point = (p, r, i) => {
          const t = i * step;
          return p.clone().addScaledVector(across, r * Math.cos(t)).addScaledVector(up, r * Math.sin(t)).toArray();
        };
        const half = sides >> 1;
        for (let i = 0; i < sides; i++) {
          const c = bark.map(v => v * (i < half ? 1.18 : .62));
          const u = point(b, r1, i), v = point(b, r1, i + 1);
          wood.quad(point(a, r0, i), point(a, r0, i + 1), v, u, c);
          if (cap && r1 > .07) wood.quad(u, v, b.toArray(), b.toArray(), rgb(0xac8051));
        }
      }
      const V = THREE.Vector3;
      for (const { x, y, z, scale } of this.placedFoliage) {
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
        if (random() > .34 || this.graph.biome('meadow', x, z) > .45) continue;
        const angle = random() * 6.28, radius = .055 + random() * .16;
        const length = 1.2 + radius * 13;
        const at = t => {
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
          shade(p.x, p.z, radius * 2.4, radius * 2, .48);
          const side = j % 2 ? 1 : -1;
          const tip = p.clone().add(new V(-side * .52 * Math.sin(angle), random() * .37, side * .52 * Math.cos(angle)));
          limb(p, tip, radius * .35, .019, bark);
        }
      }
    }

    finalizeFoliage() {
      const graph = this.graph, plan = this.landscape.plan, b = plan.bounds, rand = this.rand;
      const { smoothstep: s } = THREE.MathUtils, P = window.QuietAscent.Placement;
      const sample = r => [b.minX + 3 + r() * (b.maxX - b.minX - 6), b.minZ + 3 + r() * (b.maxZ - b.minZ - 6)];
      const clearings = [[plan.start, 4.5], [plan.camp, 11], [plan.tower, 12], [plan.overlook, 7], [plan.fork, 8], [plan.falls, 14],
        ...[plan.bridge.from, plan.bridge.to].map(([x, z]) => [{ x, z }, 5]), [{ x: plan.camp.seat[0], z: plan.camp.seat[1] }, 8]];
      const clear = (x, z) => clearings.some(([p, r]) => Math.hypot(x - p.x, z - p.z) < r);
      // How willingly each tree grows at a point. Groves come from clumping, edges
      // from the regions, and riverbanks from the water itself.
      const willing = {
        pineTree: (x, z) => {
          const woods = graph.biome('woods', x, z), meadow = graph.biome('meadow', x, z), canyon = graph.biome('canyon', x, z);
          const grove = s(this._clump(x, z, .045), .34, .62);
          return Math.max(woods * (.35 + .65 * grove), .85 * grove * (1 - meadow) * (1 - canyon)) + .10 * canyon * s(this._clump(x, z, .06), .5, .8);
        },
        broadleafTree: (x, z) => {
          const woods = graph.biome('woods', x, z), meadow = graph.biome('meadow', x, z), canyon = graph.biome('canyon', x, z);
          const shore = graph.shore(x, z), bank = s(shore, 1.5, 3) * (1 - s(shore, 8, 16));
          return .75 * bank * (1 - .75 * canyon) + .7 * meadow * s(this._clump(x, z, .05), .66, .8) + .05 * woods + .10 * (1 - meadow) * (1 - canyon);
        },
      };
      for (const type of ['broadleafTree', 'pineTree']) {
        const pine = type === 'pineTree', tall = pine ? 8.6 : 9.4;
        const room = (x, z, y) => (graph.sightCeiling(x, z) - y) / tall;
        const trees = P.scatterInHabitat(this, type, sample, pine ? 1750 : 430, rand, {
          minSpacing: pine ? 3.6 : 4.6, maxAttempts: pine ? 30000 : 16000,
          exclude: (x, z, y) => rand() > willing[type](x, z) || clear(x, z) || this.distanceToTrail(x, z) < 2.5 ||
            graph.shore(x, z) < 1.5 || room(x, z, y) < .5 || this.builder.isBlockedForFoliage(x, z, 1.5),
        });
        for (const tree of trees) {
          const { x, y, z } = tree, woods = graph.biome('woods', x, z);
          // Old trees stand over a scatter of saplings.
          const young = rand() < (pine ? .2 : .15);
          const grown = pine ? 1.25 + rand() * 1.1 + woods * (.35 + rand() * .75) : 1 + rand() * .75;
          tree.scale = Math.min(young ? .5 + rand() * .45 : grown, room(x, z, y));
          this.placedFoliage.push(tree);
          this.builder.registry.register({ layer: 'foliage', type: 'circle', cx: x, cz: z,
            radius: (pine ? .18 : .22) * tree.scale, minY: y - 1, maxY: y + 3 * tree.scale, solid: true });
        }
      }
      if (!this.textures) return;
      const r = rand, wood = new Batch(96), crowns = new Batch(96), ground = new Batch(48), shadow = this.shadow;
      const stamps = makeShadowStamps();
      const spray = (batch, x, y, z, w, h, k, angle, tint) => {
        const u = Math.cos(angle) * w * .5, v = Math.sin(angle) * w * .5;
        batch.quad([x - u, y, z - v], [x + u, y, z + v], [x + u, y + h, z + v], [x - u, y + h, z - v],
          tint, k / 8 + .001, 0, 1 / 8 - .002, 1);
      };
      const dappling = (x, z, w, h) => {
        shadow.drawImage(stamps.dot, x - w, z - h, w * 2, h * 2);
      };
      for (let ti = 0; ti < this.placedFoliage.length; ti++) {
        const { x, y, z, type, scale } = this.placedFoliage[ti];
        const pine = type === 'pineTree', h = scale * (pine ? 8.2 : 9.2), rad = scale * (pine ? .18 : .22);
        const angle = r() * 6.28, lean = (r() - .5) * .05 * h;
        const point = (i, t) => {
          const a = i * Math.PI / 4 + angle, d = rad * (1.11 - t);
          return [x + d * Math.cos(a) + lean * t, y - 1 + t * h, z + d * Math.sin(a)];
        };
        for (let i = 0; i < 8; i++) {
          const a = angle + (i + .5) * Math.PI / 4;
          const lit = Math.cos(a) * SUN.x + Math.sin(a) * SUN.z > .2;
          const color = rgb(pine ? (lit ? 0x8b5b3c : 0x31262e) : (lit ? 0xe6d9aa : 0x767971));
          wood.quad(point(i, 0), point(i + 1, 0), point(i + 1, 1), point(i, 1), color);
        }
        const canyon = graph.biome('canyon', x, z), k = .88 + .24 * r();
        const tint = pine ? [k * (1 + .25 * canyon), k, k * (1.05 - .15 * canyon)] : [k * 1.05, k * (.92 + .1 * r()), k];
        for (let j = 0; j < 3; j++)
          spray(crowns, x + lean * .5, y + h * (scale < 1 ? 0 : .1), z, h * (pine ? .54 : .70), h * .92, (pine ? 0 : 2) + j % 2, angle + j * 1.047, tint);
        // Single pre-baked dappled canopy shadow stamp per tree (~50x faster than 50 ellipse() calls).
        const st = stamps.treeStamps[ti & 3];
        const drawSize = (st.sz / st.scale) * h;
        shadow.drawImage(st.canvas, x - (st.ox / st.scale) * h, z - (st.oy / st.scale) * h, drawSize, drawSize);
      }
      this._deadwood(wood, dappling);
      const cliffs = window.QuietAscent.Cliffs.build(graph, mulberry32(88), (x, y, z, soil) => {
        const fern = soil && r() < .6, h = fern ? .5 + r() * .5 : .25 + r() * .4, turn = r() * 3;
        for (let j = 0; j < 2; j++) spray(ground, x, y - h * .1, z, h * (fern ? 2.3 : 2), h, fern ? 6 : 4, turn + j * 1.57, [.9, .95, .85]);
      });
      this.cliffTop = cliffs.top;
      for (const { xyz, ink, st, index } of cliffs.sheets) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(ink, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(st, 2));
        g.setIndex(index);
        const mesh = new THREE.Mesh(g, this.cliffMaterial);
        mesh.matrixAutoUpdate = false;
        this.scene.add(mesh);
      }

      // Undergrowth belongs to its place: fern and shrub in the woods, sedge and
      // flowers in the meadow, sparse bunchgrass on canyon ledges.
      for (let i = 0; i < 150000; i++) {
        const [x, z] = sample(r), meadow = graph.biome('meadow', x, z), canyon = graph.biome('canyon', x, z);
        const woods = graph.biome('woods', x, z), patch = this._clump(x, z, .19), broad = this._clump(x, z, .05);
        const cover = .30 + .7 * meadow + .1 * woods - .24 * canyon;
        if (r() > cover * s(patch + .35 * broad, .38, .82)) continue;
        const t = graph.sampleSpine(x, z), shore = graph.shore(x, z);
        if (t.dist < t.width * .85 || shore < .5 || this.getTerrainGradient(x, z)?.slope > .95) continue;
        const roll = r(), open = t.dist > t.width + 1.3;
        const shrub = roll < (.10 + .12 * woods) * (1 - meadow) && open && !clear(x, z);
        const fern = !shrub && roll < .55 * woods + .18 * (1 - meadow) * (1 - canyon);
        const flower = !shrub && !fern && meadow > .3 && this._clump(x + 90, z, .1) > .66 && roll < .5;
        if (this.builder.isBlockedForFoliage(x, z, shrub ? 1.2 : .35)) continue;
        const y = this.getGrottoGroundHeight(x, z);
        let h = shrub ? .7 + r() * 1.2 : fern ? .55 + r() * .5 : flower ? .55 + r() * .4 : .26 + r() * .42 + meadow * .38;
        if (y + h > graph.sightCeiling(x, z) + .5) h = Math.min(h, .45);
        const k = .9 + r() * .2, tint = shrub || fern ? [k * (1 - .1 * woods), k, k] : [k * (1.02 + .1 * canyon), k * (.96 + .04 * (1 - meadow)), k * .84];
        const type = shrub ? 5 : fern ? 6 : flower ? 7 : 4, turn = r() * 3;
        for (let j = 0; j < 2; j++) spray(ground, x, y - h * (fern ? .06 : .17), z, h * (fern ? 2.3 : 2.04), h, type, turn + j * 1.57, tint);
        if (shrub) dappling(x, z, h, h * .58, .55);
      }

      // Scree gathers where rock sheds it: stream margins, gorge floors, scarp feet.
      const rubble = new Batch(96), sources = [...graph.courses.map(c => [c.line, 9, 3]), ...graph.gorges.map(l => [l, 14, 3]), ...graph.scarps.map(c => [c.line, 9, 5])];
      for (const [line, reach, density] of sources) for (let i = 0; i < line.length * density; i++) {
        const q = line.at(r() * line.length), off = (r() - .5) * 2 * reach, x = q.x - q.tz * off, z = q.z + q.tx * off;
        if (graph.shore(x, z) < -.6 || this.distanceToTrail(x, z) < 1.7 || !(this.getTerrainGradient(x, z)?.slope < 1.2)) continue;
        if (this.builder.isBlockedForFoliage(x, z, .3)) continue;
        const y = this.getGrottoGroundHeight(x, z), radius = .09 + .62 * r() ** 4;
        const a = r() * 6.28, top = [], foot = [], white = [1, 1, 1];
        for (let j = 0; j < 5; j++) {
          const t = a + j * 1.257, dx = radius * Math.cos(t), dz = radius * .77 * Math.sin(t);
          top.push([x + dx * .71, y + radius * .44 + .34 * dx, z + dz * .71]);
          foot.push([x + dx, y - radius, z + dz]);
        }
        for (let j = 0; j < 5; j++) rubble.quad(foot[j], foot[(j + 1) % 5], top[(j + 1) % 5], top[j], white);
        rubble.quad(top[0], top[1], top[2], top[3], white);
        rubble.quad(top[0], top[3], top[4], top[4], white);
        dappling(x, z, radius * 1.5, radius, .5);
      }
      this.rubble = rubble.draw(this.scene, this.stoneMaterial);
      wood.draw(this.scene, paint(this.uniforms, `
        c*=.69+.34*noise(p.xz*23.+p.y*.46);
        if(ink.g>.4 && noise(vec2(p.x+p.z,p.y*11.))>.77)c*=.31;
        c*=cool;
      `));
      const foliage = paint(this.uniforms, `
        if(st.x<.5 && dist<2.8)discard;
        c*=leaf.rgb;
        if(st.x>.5)c*=mix(vec3(.38,.48,.60),vec3(1.14,1.02,.92),light)*(.62+.6*st.y);
        c*=cool;
      `, `float bend=uv.y*uv.y*(.05+.05*step(uv.x,.5));
        p.x+=bend*sin(time*1.4+p.x*.35+p.z*.22); p.z+=bend*.6*cos(time*1.1+p.z*.3);`,
      `vec4 leaf=texture2D(atlas,st); if(leaf.a<.39)discard;`);
      crowns.draw(this.scene, foliage);
      this.undergrowth = ground.draw(this.scene, foliage);
    }

    _horizon() {
      // Warm Firewatch sunset/golden-hour sky dome
      this.sky = new THREE.Mesh(new THREE.SphereGeometry(920, 48, 24), paint(this.uniforms, `
        vec3 dir=normalize(p-cameraPosition);
        float e=max(dir.y,0.);
        vec2 uv=dir.xz/(.08+e)*2.;
        float cloud=noise(uv)+.36*noise(uv*3.)+.14*noise(uv*9.)+.055*noise(uv*29.);
        vec3 sky=mix(vec3(1.,.81,.56),vec3(.20,.50,.71),smoothstep(0.,.52,e));
        vec3 summit=normalize(vec3(${this.landscape.plan.mountain.x.toFixed(1)},195.,${this.landscape.plan.mountain.z.toFixed(1)})-cameraPosition);
        float cover=smoothstep(.74,1.05,cloud)*smoothstep(.04,.22,e);
        cover*=smoothstep(.08,.39,length(dir-summit));
        sky=mix(sky,vec3(.96,.88,.79),.62*cover);
        gl_FragColor=vec4(sky,1.);return;
      `));
      this.scene.add(this.sky);

      // Layered Firewatch atmospheric mountain ranges ringing the horizon (single merged mesh = 1 draw call)
      const peaks = new Batch(Infinity), r = mulberry32(531);
      const mountain = this.landscape.plan.mountain;
      const bearing = Math.atan2(mountain.x, -mountain.z);
      for (let layer = 0; layer < 3; layer++) {
        const radius = Math.hypot(mountain.x, mountain.z) + 20 - layer * 68;
        const palette = [[0x86687e, 0xd89f7e], [0x595874, 0x99797b], [0x274c52, 0x576a66]][layer];
        let prev, country;
        for (let i = 0; i <= 360; i++) {
          const a = i * Math.PI / 180;
          const mass = Math.max(0, 1 - Math.abs(Math.sin((a - bearing) * .5)) * 6);
          const east = a - Math.PI / 2;
          const needles = Math.max(0, 1 - Math.abs(east - .18) * 5, .76 - Math.abs(east - .42) * 7);
          const vista = THREE.MathUtils.smoothstep(Math.abs(Math.sin(a)), .53, .93);
          const ridge = 74 - layer * 22 + Math.sin(7 * a + layer) * 12 + Math.sin(20 * a) * 7 + Math.cos(47 * a) * 4 + r() * 6 + mass * (layer === 0 ? 128 : 14);
          const h = THREE.MathUtils.lerp(ridge, [ridge * .63 + needles * 69, ridge * .44, ridge * .26 - 7][layer], vista);
          const point = (angle, y, d) => {
            const depth = d + vista * layer * 23;
            return [depth * Math.sin(angle), y * 1.45 - 6, 35 - depth * Math.cos(angle)];
          };
          const top = point(a, h, radius);
          const shoulder = point(a + .013, Math.min(h - 13, 144 + r() * 21), radius - 9);
          const low = point(a + .06, -54, radius * .89);
          if (prev) {
            const lit = prev.top[1] < h;
            const shade = rgb(palette[0]);
            const ink = rgb(palette[+lit]).map((c, k) => c + vista * (layer === 0 ? 0 : .93) * (shade[k] - c));
            peaks.quad(prev.low, low, shoulder, prev.shoulder, ink);
            peaks.quad(prev.shoulder, shoulder, top, prev.top,
              h > 155 ? rgb(lit ? 0xfff2d2 : 0xc7b8c4) : ink);
            if (layer === 2) {
              for (let j = 0; j < 10; j++) {
                const t = j / 10, angle = a - (1 - t) * Math.PI / 180;
                const y = prev.top[1] * (1 - t) + h * t;
                const tip = point(angle, y + 1 + r() * 6 * (1 - .65 * vista), radius - .5);
                peaks.quad(point(angle - .0018, y - 1, radius - .5), point(angle + .0018, y - 1, radius - .5), tip, tip, ink);
              }
            }
          }
          prev = { top, low, shoulder };
          // Low country joins the edge of the ground to the foot of the nearest range,
          // so there is always land behind the rim, however high the camera is.
          if (layer === 2) {
            const { minX, maxX, minZ, maxZ } = this.graph.plan.bounds, dx = low[0], dz = low[2] - 35;
            const k = Math.min((dx > 0 ? maxX : minX) / dx, ((dz > 0 ? maxZ : minZ) - 35) / dz);
            const x = THREE.MathUtils.clamp(dx * k, minX, maxX), z = THREE.MathUtils.clamp(35 + dz * k, minZ, maxZ);
            const near = [x, this.graph.getGroundHeight(x, z) - 3, z];
            if (country) peaks.quad(country.near, near, low, country.low, rgb(palette[0]));
            country = { near, low };
          }
        }
      }
      peaks.draw(this.scene, paint(this.uniforms, `
        gl_FragColor=vec4(mix(c,vec3(.92,.77,.62),.42*(1.-smoothstep(0.,110.,p.y))),1.);
        return;
      `));
    }

    ridgeExposure(pos) {
      // Wind and a wider lens where Ada stands above the country to the south.
      const s = THREE.MathUtils.smoothstep, g = this.graph, { x, y, z } = pos;
      const drop = y - (g.getGroundHeight(x, z - 26) ?? y);
      return s(drop, 3, 14) * (1 - .7 * g.biome('woods', x, z)) + .5 * g.biome('meadow', x, z) * s(y, 28, 42) * (1 - s(drop, 3, 14));
    }

    update(dt, time, pos, sound, underwater, camera) {
      this.sky.position.copy(camera.position);
      this.uniforms.time.value = time;
      const cx = camera.position.x, cz = camera.position.z;
      // Knee-high plants and small scree stones are sub-pixel past this range.
      if (this.undergrowth) {
        for (let i = 0; i < this.undergrowth.length; i++) {
          const mesh = this.undergrowth[i], c = mesh.geometry.boundingSphere;
          const dx = c.center.x - cx, dz = c.center.z - cz, lim = 85 + c.radius;
          mesh.visible = dx * dx + dz * dz < lim * lim;
        }
      }
      if (this.rubble) {
        for (let i = 0; i < this.rubble.length; i++) {
          const mesh = this.rubble[i], c = mesh.geometry.boundingSphere;
          const dx = c.center.x - cx, dz = c.center.z - cz, lim = 125 + c.radius;
          mesh.visible = dx * dx + dz * dz < lim * lim;
        }
      }
    }
  }
  window.QuietAscent.MountainWorld = MountainWorld;
})();

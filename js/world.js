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

  // Direct display-space inks. Warm late-afternoon Firewatch palette with
  // biome-blended woods, golden grassland and terracotta sandstone canyon.
  const SHADE_SPAN = 380;
  const rgb = n => [n >> 16, (n >> 8) & 255, n & 255].map(v => v / 255);
  const vertexShader = `
    varying vec3 p, ink, bedNormal;
    varying vec2 st;
    void main(){
      p=(modelMatrix*vec4(position,1.)).xyz;
      bedNormal=normal; ink=color; st=uv;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`;
  function paint(uniforms, body) {
    return new THREE.ShaderMaterial({
      uniforms, vertexColors: true, side: THREE.DoubleSide, vertexShader,
      extensions: { derivatives: true },
      fragmentShader: `
        varying vec3 p,ink,bedNormal;
        varying vec2 st;
        uniform sampler2D atlas,shade;
        uniform float time;
        float hash(vec2 a){return fract(sin(dot(mod(a,300.),vec2(41.31,73.17)))*4375.23);}
        float noise(vec2 a){
          vec2 i=floor(a),f=fract(a); f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
        }
        void main(){
          float dist=distance(cameraPosition,p);
          float light=texture2D(shade,p.xz/${SHADE_SPAN.toFixed(1)}+.5).r;
          vec3 c=ink;
          ${body}
          float fog=1.-exp(-max(dist-14.,0.)*.0056);
          vec3 haze=mix(vec3(.50,.63,.66),vec3(.92,.74,.55),smoothstep(90.,320.,dist));
          gl_FragColor=vec4(mix(c,haze,fog),1.);
        }`
    });
  }

  // Striated bedrock: cool slate granite in the woods/creek, warming into
  // Firewatch terracotta/ochre sandstone across the +X canyon.
  const stone = (ground = false) => `
    vec3 n=normalize(cross(dFdx(p),dFdy(p)));
    if(dot(n,cameraPosition-p)<0.) n=-n;
    ${ground ? 'n=normalize(floor(normalize(bedNormal)*5.+.5));' : ''}
    vec2 q=vec2(p.x+.62*p.z,p.y*2.+p.x*.43-p.z*.24);
    float seam=noise(q*.34);
    float fault=floor((p.x-.48*p.z+.22*p.y)/5.7);
    float bed=p.y+.23*p.x-.14*p.z+.64*fault;
    float joint=fract(bed*.32);
    float exposed=smoothstep(.46,.78,noise(vec2(q.x*.22,floor(bed*.32))));
    float sun=dot(n,normalize(vec3(-.78,.68,-.42)));
    float canyonZone=smoothstep(24.,66.,p.x)*(1.-smoothstep(34.,72.,p.z));
    vec3 coolRock=mix(vec3(.19,.24,.31),vec3(.49,.49,.47),smoothstep(-.5,.35,sun));
    coolRock=mix(coolRock,vec3(.80,.74,.59),smoothstep(.36,.71,sun));
    vec3 warmRock=mix(vec3(.29,.22,.26),vec3(.68,.43,.30),smoothstep(-.48,.34,sun));
    warmRock=mix(warmRock,vec3(.89,.66,.44),smoothstep(.35,.72,sun));
    vec3 granite=mix(coolRock,warmRock,canyonZone);
    granite*=.93+.12*seam+.035*noise(q*5.);
    granite*=1.-exposed*(.21*(1.-smoothstep(.0,.022,joint))+.08*step(.86,joint));
  `;
  const soil = stone(true) + `
    vec2 a=p.xz;
    float fleck=noise(a*8.);
    float mottle=noise(a*.28)+.24*noise(a*2.)+.12*fleck;
    float path=smoothstep(-.18,.15,ink.x*8.-4.+mottle*.88-.54);
    float heavyWoods=smoothstep(74.,118.,p.z);
    vec3 deepForest=mix(vec3(.19,.30,.17),vec3(.42,.49,.23),smoothstep(.24,1.,mottle));
    vec3 openGrass=mix(vec3(.31,.42,.19),vec3(.78,.72,.32),smoothstep(.26,1.,mottle));
    vec3 grass=mix(openGrass,deepForest,heavyWoods);
    grass=mix(grass,vec3(.83,.72,.35),ink.z*.58);
    vec3 earth=mix(vec3(.46,.28,.17),vec3(.80,.58,.36),mottle*.82);
    earth+=.087*step(.81,fleck)-.14*step(fleck,.14);
    c=mix(earth,grass,path);
    c=mix(c,granite,max(1.-smoothstep(.65,.84,n.y+.16*(mottle-.65)),ink.y));
    c*=mix(vec3(.34,.44,.56),vec3(1.10,1.02,.92),light);
  `;
  const stream = `
    vec2 a=vec2(p.x,p.z-time*1.32);
    float r=noise(a*vec2(1.5,8.)+noise(a*3.+time*.5));
    float wave=noise(a*vec2(.42,1.1)+r*.23);
    c=mix(vec3(.04,.25,.27),vec3(.18,.56,.58),wave);
    c=mix(c,vec3(.72,.86,.82),smoothstep(.43,.8,wave+r*.11)*(.34+.49*light));
    c+=vec3(.52,.56,.49)*smoothstep(.79,.90,r)*.6;
  `;

  class Batch {
    constructor() { this.xyz = []; this.uv = []; this.colors = []; }
    quad(a, b, c, d, col, u = 0, v = 0, w = 1, h = 1) {
      for (const pt of [a, b, c, a, c, d]) {
        this.xyz.push(...pt);
        this.colors.push(...col);
      }
      this.uv.push(u, v, u + w, v, u + w, v + h, u, v, u + w, v + h, u, v + h);
    }
    draw(scene, material) {
      const g = new THREE.BufferGeometry();
      for (const [name, data, size] of [['position', this.xyz, 3], ['uv', this.uv, 2], ['color', this.colors, 3]])
        g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
      scene.add(new THREE.Mesh(g, material));
    }
  }

  // Painted foliage atlas: dark hemlocks/pines (0-1), warm golden aspens/birches (2-3),
  // tall golden meadow sedge (4), woody woodland shrubs (5).
  function nursery() {
    const rand = mulberry32(421);
    const canvas = document.createElement('canvas');
    canvas.width = 3072; canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    function stroke(x, y, u, v, w, color) {
      ctx.strokeStyle = color; ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(u, v); ctx.stroke();
    }
    for (let k = 0; k < 6; k++) {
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
      }
      ctx.restore();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    return tex;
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
        this.shadow.scale(2048 / SHADE_SPAN, 2048 / SHADE_SPAN);
        this.shadow.translate(SHADE_SPAN / 2, SHADE_SPAN / 2);
        this.shadow.fillStyle = 'white';
        this.shadow.fillRect(-SHADE_SPAN / 2, -SHADE_SPAN / 2, SHADE_SPAN, SHADE_SPAN);
        const shade = new THREE.CanvasTexture(canvas); shade.flipY = false;
        this.uniforms = { shade: { value: shade }, atlas: { value: nursery() }, time: { value: 0 } };
        this.riverStoneMaterial = paint(this.uniforms, stone() + `
          float dry=smoothstep(.03,.39,st.x+.07*(seam-.5));
          c=granite*mix(vec3(.42,.56,.61),vec3(1.),dry)*mix(.59,1.06,light);
        `);
        this.timber = paint(this.uniforms, `
          vec2 q=abs(dFdx(p.y))+abs(dFdy(p.y))<.001?p.xz:p.xy;
          float grain=noise(q*vec2(.68,24.)+noise(q*1.7)*.38);
          float band=hash(floor(p.zz*2.2));
          vec3 normal=normalize(cross(dFdx(p),dFdy(p)));
          c=mix(vec3(.24,.14,.11),vec3(.74,.51,.30),.32+grain*.48+band*.2);
          c*=.57+.45*max(normal.y,0.);
          c*=.74+.26*light;
        `);
        this.stoneMaterial = paint(this.uniforms, stone() + 'c=granite*mix(.59,1.06,light);');
        scene.fog = new THREE.FogExp2(0xcba88e, .0062);
        scene.add(new THREE.HemisphereLight(0xfff1cf, 0x6b7f9a, .92));
        const sun = new THREE.DirectionalLight(0xffe1ac, 1.55);
        sun.position.set(-78, 66, -42); scene.add(sun);
        this._horizon();
      } else this.stoneMaterial = this.matBark;
      this._terrain();
    }

    _sampleTrailSpine(x, z) { return this.graph.sampleSpine(x, z); }
    distanceToTrail(x, z) { return this.graph.sampleSpine(x, z).dist; }
    getGrottoGroundHeight(x, z) { return this.graph.getGroundHeight(x, z); }
    getHazardWaterLevel(x, z, groundY) { return this.graph.getWaterLevel(x, z, groundY, true); }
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

    _terrain() {
      const b = this.graph.computeTerrainBounds(26);
      const w = b.maxX - b.minX;
      const d = b.maxZ - b.minZ;
      const cx = (b.minX + b.maxX) * 0.5;
      const cz = (b.minZ + b.maxZ) * 0.5;
      const wSegs = Math.max(80, Math.min(370, Math.round(w / 0.72)));
      const dSegs = Math.max(160, Math.min(940, Math.round(d / 0.72)));

      const geo = new THREE.PlaneGeometry(w, d, wSegs, dSegs);
      geo.rotateX(-Math.PI / 2);
      geo.translate(cx, 0, cz);

      const pos = geo.attributes.position;
      const vertCount = pos.count;
      const data = new Float32Array(vertCount * 3);
      for (let i = 0; i < vertCount; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        pos.setY(i, this.getGrottoGroundHeight(x, z));
        const trail = this.graph.sampleSpine(x, z);
        data[i * 3] = THREE.MathUtils.clamp(.5 + (trail.dist - trail.width * .68) / 8, 0, 1);
        data[i * 3 + 2] = this._glade(x, z);
        data[i * 3 + 1] = Math.max(
          this._outcrop(x, z) * THREE.MathUtils.smoothstep(trail.dist, 1.4, 2.8),
          1 - THREE.MathUtils.smoothstep(this.graph.shore(x, z), 0, 1.2),
          this.graph.isCanyon(x, z) * .55 * THREE.MathUtils.smoothstep(trail.dist, 2.2, 5.5)
        );
      }
      const water = this.graph.buildWaterSurface(geo, wSegs + 1, new Uint8Array(vertCount));
      this.builder.setTerrain(geo, wSegs + 1);
      this._buildTerrainPerimeterSkirts(pos, wSegs, dSegs);
      geo.computeVertexNormals();
      if (!this.textures) return;
      geo.setAttribute('color', new THREE.Float32BufferAttribute(data, 3));
      this.scene.add(new THREE.Mesh(geo, paint(this.uniforms, soil)));
      const waterMat = paint(this.uniforms, stream);
      this.scene.add(new THREE.Mesh(water, waterMat));
      if (this.graph.pool) this.scene.add(new THREE.Mesh(this.graph.pool, waterMat));
    }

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
      function limb(a, b, r0, r1, bark) {
        const axis = b.clone().sub(a).normalize();
        const across = new THREE.Vector3(-axis.z, 0, axis.x).normalize();
        const up = axis.clone().cross(across);
        const point = (p, r, i) => {
          const t = i * Math.PI / 3;
          return p.clone().addScaledVector(across, r * Math.cos(t)).addScaledVector(up, r * Math.sin(t)).toArray();
        };
        for (let i = 0; i < 6; i++) {
          const c = bark.map(v => v * (i < 3 ? 1.18 : .62));
          const u = point(b, r1, i), v = point(b, r1, i + 1);
          wood.quad(point(a, r0, i), point(a, r0, i + 1), v, u, c);
          if (r1 > .07) wood.quad(u, v, b.toArray(), b.toArray(), rgb(0xac8051));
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
          limb(base, joint, .14 * scale, .075 * scale, bark);
          limb(joint, tip, .075 * scale, .016, bark);
        }
        if (random() > .34 || this._glade(x, z) > .45) continue;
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

    // Golden grassland meadows on the left (-X) and sunlit ridge clearings.
    _glade(x, z) {
      const edge = .09 * Math.sin(x * .52 + z * .22) + .07 * Math.cos(z * .64);
      const meadow = this.graph.isGrassland(x, z);
      const d = Math.min(
        Math.hypot((x + 56) / 26, (z - 12) / 36),
        Math.hypot((x + 70) / 18, (z + 24) / 24),
        Math.hypot((x - 4) / 14, (z - 44) / 12)
      );
      return Math.max(meadow * .92, 1 - THREE.MathUtils.smoothstep(d + edge, .7, 1.25));
    }

    _outcrop(x, z) {
      const d = Math.min(
        Math.hypot((x - 74) / 16, (z + 16) / 32),
        Math.hypot((x - 52) / 18, (z - 2) / 20),
        Math.hypot((x - 84) / 16, (z + 78) / 16)
      );
      return 1 - THREE.MathUtils.smoothstep(d + .11 * Math.sin(x + z * .35), .56, 1.1);
    }

    finalizeFoliage() {
      const sample = rand => [rand() * 236 - 118, rand() * 308 - 144];
      const plan = this.landscape.plan;
      const clear = (x, z) =>
        Math.hypot(x - plan.start.x, z - plan.start.z) < 6.5 ||
        Math.hypot(x - plan.camp.x, z - plan.camp.z) < 11.5 ||
        Math.hypot(x - plan.tower.x, z - plan.tower.z) < 11 ||
        Math.hypot(x - plan.overlooks[0].x, z - plan.overlooks[0].z) < 9 ||
        Math.hypot(x - plan.fork.x, z - plan.fork.z) < 7.5 ||
        Math.hypot(x - 80, z + 78) < 14 ||
        this.graph.shore(x, z) < 2.2 ||
        this.graph.inView(x, z, 2.2) ||
        (Math.abs(x - plan.bridge.x) < 10 && z < -62 && z > -106);

      // Biome-aware tree scattering:
      // - Heavy dark pines/hemlocks in the north tutorial woods (+Z) and valley flanks
      // - Lighter golden aspens/birches scattered across the left (-X) grassland
      // - Sparse pines tucked around the right (+X) rocky canyon
      for (const type of ['broadleafTree', 'pineTree']) {
        const pine = type === 'pineTree';
        const trees = window.QuietAscent.Placement.scatterInHabitat(this, type, sample, pine ? 1280 : 340, this.rand, {
          minSpacing: pine ? 3.9 : 5.6, maxAttempts: 24000,
          exclude: (x, z) => {
            if (clear(x, z) || this.distanceToTrail(x, z) < 2.8 || this.builder.isBlockedForFoliage(x, z, 2.4)) return true;
            const grass = this.graph.isGrassland(x, z);
            const canyon = this.graph.isCanyon(x, z);
            // Keep grassland lighter & more open with golden aspens
            if (pine && grass > .45 && this.rand() < .82) return true;
            if (!pine && z > 108 && this.rand() < .78) return true; // Heavy woods are mostly conifers
            if (canyon > .5 && this.rand() < .72) return true;       // Canyon exposes raw rock faces
            return this._outcrop(x, z) > .52;
          },
        });
        for (const tree of trees) {
          const { x, y, z } = tree;
          const heavy = z > 106 ? 1.18 : 1.0;
          const scale = tree.scale = (pine ? 1.18 + this.rand() * 1.55 : 1.08 + this.rand() * .68) * heavy;
          this.placedFoliage.push(tree);
          this.builder.registry.register({
            layer: 'foliage', type: 'circle', cx: x, cz: z,
            radius: (pine ? .18 : .22) * scale, minY: y - 1, maxY: y + 3 * scale, solid: true,
          });
        }
      }
      if (!this.textures) return;
      const r = this.rand, wood = new Batch(), leaves = new Batch(), shadow = this.shadow;
      function spray(x, y, z, w, h, k, angle, tint) {
        const u = Math.cos(angle) * w * .5, v = Math.sin(angle) * w * .5;
        leaves.quad([x - u, y, z - v], [x + u, y, z + v], [x + u, y + h, z + v], [x - u, y + h, z - v],
          tint, k / 6 + .001, 0, 1 / 6 - .002, 1);
      }
      function dappling(x, z, w, h, opacity) {
        shadow.fillStyle = 'rgba(0,0,0,' + opacity + ')';
        shadow.beginPath(); shadow.ellipse(x, z, w, h, .43, 0, Math.PI * 2); shadow.fill();
      }
      for (const { x, y, z, type, scale } of this.placedFoliage) {
        const pine = type === 'pineTree', h = scale * (pine ? 8.2 : 9.2), rad = scale * (pine ? .18 : .22);
        const angle = r() * 6.28;
        const point = (i, t) => {
          const a = i * Math.PI / 4 + angle, d = rad * (1.11 - t);
          return [x + d * Math.cos(a), y - 1 + t * h, z + d * Math.sin(a)];
        };
        for (let i = 0; i < 8; i++) {
          const a = angle + (i + .5) * Math.PI / 4;
          const lit = Math.cos(a - .43) < -.25;
          const color = rgb(pine ? (lit ? 0x8b5b3c : 0x31262e) : (lit ? 0xe6d9aa : 0x767971));
          wood.quad(point(i, 0), point(i + 1, 0), point(i + 1, 1), point(i, 1), color);
        }
        for (let j = 0; j < 3; j++)
          spray(x, y + h * .1, z, h * (pine ? .54 : .70), h * .92, (pine ? 0 : 2) + j % 2, angle + j * 1.047, [1, 1, 1]);
        dappling(x, z, rad * 3, rad * 2, .66);
        dappling(x + h * .5, z + h * .23, h * .56, rad * .8, .76);
        for (let i = 0; i < 72; i++) {
          const t = .22 + r() * .79, off = (r() - .5) * h * .34 * (1 - t * .57);
          dappling(x + t * h - off * .45, z + t * h * .46 + off, h * (.03 + r() * .09), h * (.009 + r() * .024), .44);
        }
      }
      this._deadwood(wood, dappling);

      // Undergrowth: tall golden meadow sedge in the -X grassland, woody ferns & shrubs in the +Z heavy woods
      for (let i = 0; i < 72000; i++) {
        const [x, z] = sample(r), s = this.graph.sampleSpine(x, z);
        if (s.dist < s.width * .72 || this.graph.shore(x, z) < .4 || this.getTerrainGradient(x, z).slope > .86) continue;
        if (this._outcrop(x, z) > .52 || Math.hypot(x - 80, z + 78) < 10) continue;
        const meadow = this._glade(x, z);
        if (meadow < .4 && Math.sin(x * .54 + z * .36) + Math.sin(z * .9) < -.7 && r() < .84) continue;
        const shrub = r() < .068 && meadow < .35 && s.dist > 3.2 && !this.graph.inView(x, z, 0);
        if (this.builder.isBlockedForFoliage(x, z, shrub ? 1.65 : .65)) continue;
        const h = shrub ? .68 + r() * 1.3 : .24 + r() * .56 + meadow * .32;
        const y = this.getGrottoGroundHeight(x, z) - h * .19;
        const tint = meadow > .5 ? [1.04, .98, .82] : [.94, 1.0, .90];
        for (let j = 0; j < 2; j++) spray(x, y, z, h * 2.04, h, shrub ? 5 : 4, r() * 3 + j * 1.57, tint);
        if (shrub) dappling(x, z, h, h * .58, .62);
      }

      // Natural talus & scree shards along creek margins and the +X canyon walls
      const rubble = new Batch();
      for (let i = 0; i < 5200; i++) {
        const z = r() * 210 - 125;
        const x = i % 2
          ? this.graph.bend(z) + (r() < .5 ? -1 : 1) * (this.graph.width(z) + r() * 3.2)
          : 72 + (r() < .5 ? -1 : 1) * (4 + r() * 10);
        if (this.graph.shore(x, z) < .75 || this.distanceToTrail(x, z) < 1.9 || this.getTerrainGradient(x, z).slope > 1.28) continue;
        const y = this.getGrottoGroundHeight(x, z), radius = .08 + .44 * r() ** 4;
        const a = r() * 6.28, top = [], foot = [];
        for (let j = 0; j < 5; j++) {
          const t = a + j * 1.257, dx = radius * Math.cos(t), dz = radius * .77 * Math.sin(t);
          top.push([x + dx * .71, y + radius * .44 + .34 * dx, z + dz * .71]);
          foot.push([x + dx, y - radius, z + dz]);
        }
        const white = [1, 1, 1];
        for (let j = 0; j < 5; j++) {
          const next = (j + 1) % 5;
          rubble.quad(foot[j], foot[next], top[next], top[j], white);
        }
        rubble.quad(top[0], top[1], top[2], top[3], white);
        rubble.quad(top[0], top[3], top[4], top[4], white);
        dappling(x, z, radius * 1.5, radius, .62);
      }
      rubble.draw(this.scene, this.stoneMaterial);
      wood.draw(this.scene, paint(this.uniforms, `
        c*=.69+.34*noise(p.xz*23.+p.y*.46);
        if(ink.g>.4 && noise(vec2(p.x+p.z,p.y*11.))>.77)c*=.31;
      `));
      leaves.draw(this.scene, paint(this.uniforms, `
        vec4 leaf=texture2D(atlas,st);
        if(leaf.a<.39 || (st.x<.666 && dist<2.8))discard;
        c*=leaf.rgb;
        if(st.x>.666)c*=mix(vec3(.34,.45,.56),vec3(1.14,1.02,.92),light)*(.6+.62*st.y);
      `));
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

      // Layered Firewatch atmospheric mountain ranges ringing the horizon
      const peaks = new Batch(), r = mulberry32(531);
      const mountain = this.landscape.plan.mountain;
      const bearing = Math.atan2(mountain.x, -mountain.z);
      for (let layer = 0; layer < 3; layer++) {
        const radius = Math.hypot(mountain.x, mountain.z) - layer * 56;
        const palette = [[0x86687e, 0xd89f7e], [0x595874, 0x99797b], [0x274c52, 0x576a66]][layer];
        let prev;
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
            return [depth * Math.sin(angle), y, -depth * Math.cos(angle)];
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
        }
      }
      peaks.draw(this.scene, paint(this.uniforms, `
        gl_FragColor=vec4(mix(c,vec3(.92,.77,.62),.42*(1.-smoothstep(0.,110.,p.y))),1.);
        return;
      `));
    }

    ridgeExposure(pos) {
      const s = THREE.MathUtils.smoothstep;
      return s(pos.y, 8, 28) * (1 - s(pos.z, 106, 124)) * (1 - s(pos.x, 76, 90));
    }

    update(dt, time, pos, sound, underwater, camera) {
      this.sky.position.copy(camera.position);
      this.uniforms.time.value = time;
    }
  }
  window.QuietAscent.MountainWorld = MountainWorld;
})();

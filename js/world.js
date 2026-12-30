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

  // Direct display-space inks. The character and props retain their own lighting.
  const rgb = n => [n>>16,(n>>8)&255,n&255].map(v=>v/255);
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
      uniforms, vertexColors:true, side:THREE.DoubleSide, vertexShader,
      extensions:{derivatives:true},
      fragmentShader:`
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
          float light=texture2D(shade,p.xz/224.+.5).r;
          vec3 c=ink;
          ${body}
          float fog=1.-exp(-max(dist-8.,0.)*.009);
          gl_FragColor=vec4(mix(c,mix(vec3(.38,.61,.68),vec3(.83,.91,.83),smoothstep(65.,285.,dist)),fog),1.);
        }`
    });
  }

  // The same fracture planes run through the lichen, gravel and exposed bedrock.
  const stone = (ground=false) => `
    vec3 n=normalize(cross(dFdx(p),dFdy(p)));
    if(dot(n,cameraPosition-p)<0.) n=-n;
    ${ground?'n=normalize(floor(normalize(bedNormal)*5.+.5));':''}
    vec2 q=vec2(p.x+.62*p.z,p.y*2.+p.x*.43-p.z*.24);
    float seam=noise(q*.34);
    // Tilted bedding interrupted by widely spaced shear faults.
    float fault=floor((p.x-.48*p.z+.22*p.y)/5.7);
    float bed=p.y+.23*p.x-.14*p.z+.64*fault;
    float joint=fract(bed*.32);
    float exposed=smoothstep(.46,.78,noise(vec2(q.x*.22,floor(bed*.32))));
    float sun=dot(n,normalize(vec3(-.76,.74,-.35)));
    vec3 granite=mix(vec3(.16,.218,.29),vec3(.47,.48,.46),smoothstep(-.5,.35,sun));
    granite=mix(granite,vec3(.78,.735,.60),smoothstep(.36,.71,sun));
    granite*=.93+.12*seam+.035*noise(q*5.);
    granite*=1.-exposed*(.20*(1.-smoothstep(.0,.022,joint))+.075*step(.86,joint));
  `;
  const soil = stone(true)+`
    vec2 a=p.xz;
    float fleck=noise(a*8.);
    float mottle=noise(a*.32)+.24*noise(a*2.)+.12*fleck;
    float path=smoothstep(-.18,.15,ink.x*8.-4.+mottle*.88-.54);
    vec3 grass=mix(vec3(.27,.385,.18),vec3(.71,.737,.327),smoothstep(.26,1.,mottle));
    grass=mix(grass,vec3(.76,.76,.39),ink.z*.48);
    vec3 earth=mix(vec3(.48,.29,.18),vec3(.8,.61,.38),mottle*.81);
    earth+=.087*step(.81,fleck)-.14*step(fleck,.14);
    c=mix(earth,grass,path);
    c=mix(c,granite,max(1.-smoothstep(.66,.84,n.y+.16*(mottle-.65)),ink.y));
    c*=mix(vec3(.32,.46,.57),vec3(1.08,1.03,.96),light);
  `;
  const stream = `
    vec2 a=vec2(p.x,p.z-time*1.32);
    float r=noise(a*vec2(1.5,8.)+noise(a*3.+time*.5));
    float wave=noise(a*vec2(.42,1.1)+r*.23);
    c=mix(vec3(.03,.237,.245),vec3(.164,.548,.573),wave);
    c=mix(c,vec3(.65,.84,.83),smoothstep(.43,.8,wave+r*.11)*(.34+.49*light));
    c+=vec3(.48,.54,.48)*smoothstep(.79,.90,r)*.6;
  `;

  class Batch {
    constructor(){ this.xyz=[]; this.uv=[]; this.colors=[]; }
    quad(a,b,c,d,col,u=0,v=0,w=1,h=1){
      for(const pt of [a,b,c,a,c,d]){
        this.xyz.push(...pt);
        this.colors.push(...col);
      }
      this.uv.push(u,v,u+w,v,u+w,v+h,u,v,u+w,v+h,u,v+h);
    }
    draw(scene,material){
      const g=new THREE.BufferGeometry();
      for(const [name,data,size] of [['position',this.xyz,3],['uv',this.uv,2],['color',this.colors,3]])
        g.setAttribute(name,new THREE.Float32BufferAttribute(data,size));
      scene.add(new THREE.Mesh(g,material));
    }
  }

  // Paint branch sprays once. Each crown is assembled from intersecting
  // vertical slices on a solid trunk, with independent gaps in each slice.
  function nursery(){
    const rand=mulberry32(421);
    const canvas=document.createElement('canvas');
    canvas.width=3072; canvas.height=1024;
    const ctx=canvas.getContext('2d');
    function stroke(x,y,u,v,w,color){
      ctx.strokeStyle=color; ctx.lineWidth=w;
      ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(u,v); ctx.stroke();
    }
    for(let k=0;k<6;k++){
      ctx.save(); ctx.translate(k*512,0);
      ctx.beginPath();ctx.rect(4,4,504,1016);ctx.clip();
      const birch=k===2||k===3;
      if(k<4){
        const paints=birch?['#163937','#295834','#528133','#9ab63c','#ced858']:
          ['#0c252b','#10382f','#1d5141','#447349','#86a758'];
        for(let j=0;j<62;j++){
          const f=j/62, side=j%2?1:-1;
          const y=944-f*894+rand()*32;
          const len=(.32+.68*rand())*(birch?216*Math.sin(f*2.85):226*Math.pow(1-f,.6)+12);
          const rise=birch?-len*(.64+rand()):len*(.43-f*.87)-15;
          const bare=f<(birch?.42:.22)+rand()*.21;
          let x0=256,y0=y;
          for(let i=1;i<=12;i++){
            const t=i/12,x=256+side*t*len,v=y+t*rise+Math.sin(t*3.14)*len*.14+rand()*5;
            stroke(x0,y0,x,v,1+5*(1-t),birch?'#585841':'#271e21');
            x0=x;y0=v;
            if(bare && t>.42)break; if(t<.19)continue;
            const lit=rand()+.42*f-.001*x;
            for(let b=0;b<6;b++){
              const dx=side*(rand()*32-6),dy=rand()*63-46;
              const color=paints[Math.max(0,Math.min(4,Math.floor(lit*2.9+1-dy*.025)))];
              stroke(x,v,x+dx,v+dy,4,color);
              for(let m=0;m<9;m++){
                const px=x+dx*rand(),py=v+dy*rand();
                stroke(px,py,px+side*(rand()*19-4),py+rand()*24-17,birch?9:3,color);
              }
            }
          }
        }
      }else{
        // Sedge and woody understory, with a dark root mass.
        ctx.scale(1,2);
        for(let j=0;j<170;j++){
          const x=100+rand()*312,y=510,h=(70+rand()*360)*Math.sin(x/163);
          const dx=(x-256)*.53+rand()*71-50;
          const c=['#41592a','#698232','#92a63c','#b6bc4c','#dad267'][Math.floor(rand()*5)];
          if(k===4){
            ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(x-5,y);ctx.lineTo(x+dx,y-h);ctx.lineTo(x+6,y);ctx.fill();
            if(j%13===0)stroke(x+dx,y-h,x+dx*1.12,y-h-30,5,'#f6dc91');
          }else{
            stroke(x,y,x+dx,y-h,4,'#213929');
            for(let i=0;i<12;i++){
              const t=rand(),u=x+t*dx,v=y-h*t;
              stroke(u,v,u+rand()*84-42,v-23,15,t<.5?'#193c31':j%3?'#416f32':'#779638');
            }
          }
        }
      }
      ctx.restore();
    }
    const tex=new THREE.CanvasTexture(canvas);
    tex.anisotropy=4;
    return tex;
  }

  class MountainWorld {
    constructor(scene,textures){
      this.scene=scene;
      this.textures=textures;
      this.rand=mulberry32(7562);
      this.wallColliders=[]; this.cameraOccluders=[]; this.placedFoliage=[];
      this.waterLevel=0;
      this.matBark=new THREE.MeshToonMaterial({color:0x493328});
      const Q=window.QuietAscent;
      this.landscape=new Q.Landforms(Q.landscape);
      this.graph=new Q.Basin(this.landscape.plan);
      this.builder=new Q.WorldBuilder(scene,this);
      if(textures){
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=2048;
        this.shadow=canvas.getContext('2d');
        this.shadow.scale(2048/224,2048/224);
        this.shadow.translate(112,112);
        this.shadow.fillStyle='white';this.shadow.fillRect(-112,-112,224,224);
        const shade=new THREE.CanvasTexture(canvas); shade.flipY=false;
        this.uniforms={shade:{value:shade},atlas:{value:nursery()},time:{value:0}};
        this.riverStoneMaterial=paint(this.uniforms,stone()+`
          float dry=smoothstep(.03,.39,st.x+.07*(seam-.5));
          c=granite*mix(vec3(.42,.56,.61),vec3(1.),dry)*mix(.59,1.06,light);
        `);
        this.timber=paint(this.uniforms,`
          vec2 q=abs(dFdx(p.y))+abs(dFdy(p.y))<.001?p.xz:p.xy;
          float grain=noise(q*vec2(.68,24.)+noise(q*1.7)*.38);
          float band=hash(floor(p.zz*2.2));
          vec3 normal=normalize(cross(dFdx(p),dFdy(p)));
          c=mix(vec3(.24,.14,.11),vec3(.72,.50,.29),.32+grain*.48+band*.2);
          c*=.57+.45*max(normal.y,0.);
          c*=.74+.26*light;
        `);
        this.stoneMaterial=paint(this.uniforms,stone()+'c=granite*mix(.59,1.06,light);');
        scene.fog=new THREE.FogExp2(0x98c4cb,.012);
        scene.add(new THREE.HemisphereLight(0xfff9dd,0x9199be,.89));
        const sun=new THREE.DirectionalLight(0xffefd0,1.5);
        sun.position.set(-76,74,-35);scene.add(sun);
        this._horizon();
      }else this.stoneMaterial=this.matBark;
      this._terrain();
    }
    // Delegate spine, height, and water queries directly to the Carve-First LevelGraph
    _sampleTrailSpine(x, z) {
      return this.graph.sampleSpine(x, z);
    }

    distanceToTrail(x, z) {
      return this.graph.sampleSpine(x, z).dist;
    }

    getGrottoGroundHeight(x, z) {
      return this.graph.getGroundHeight(x, z);
    }

    getHazardWaterLevel(x, z, groundY) {
      return this.graph.getWaterLevel(x, z, groundY, true);
    }

    getWaterLevel(x, z, precomputedGroundY) {
      return this.graph.getWaterLevel(x, z, precomputedGroundY);
    }

    // Continuous terrain gradient (dh/dx, dh/dz) for smooth slope-based cliff collision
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
      // Automatically derive terrain mesh dimensions from the LevelGraph bounds!
      const b = this.graph.computeTerrainBounds(26);
      const w = b.maxX - b.minX;
      const d = b.maxZ - b.minZ;
      const cx = (b.minX + b.maxX) * 0.5;
      const cz = (b.minZ + b.maxZ) * 0.5;
      const wSegs = Math.max(80, Math.min(370, Math.round(w / 0.65)));
      const dSegs = Math.max(160, Math.min(940, Math.round(d / 0.65)));

      const geo = new THREE.PlaneGeometry(w, d, wSegs, dSegs);
      geo.rotateX(-Math.PI / 2);
      geo.translate(cx, 0, cz);

      const pos = geo.attributes.position;
      const vertCount = pos.count;
      const data=new Float32Array(vertCount*3);
      for(let i=0;i<vertCount;i++){
        const x=pos.getX(i),z=pos.getZ(i);
        pos.setY(i,this.getGrottoGroundHeight(x,z));
        const trail=this.graph.sampleSpine(x,z);
        data[i*3]=THREE.MathUtils.clamp(.5+(trail.dist-trail.width*.65)/8,0,1);
        data[i*3+2]=this._glade(x,z);
        data[i*3+1]=Math.max(this._outcrop(x,z)*THREE.MathUtils.smoothstep(trail.dist,1.4,2.6),1-THREE.MathUtils.smoothstep(this.graph.shore(x,z),0,1.15),
          THREE.MathUtils.smoothstep(x,35,43)*(1-THREE.MathUtils.smoothstep(Math.abs(z),37,44)));
      }
      const water=this.graph.buildWaterSurface(geo,wSegs+1,new Uint8Array(vertCount));
      this.builder.setTerrain(geo,wSegs+1);
      this._buildTerrainPerimeterSkirts(pos,wSegs,dSegs);
      geo.computeVertexNormals();
      if(!this.textures)return;
      geo.setAttribute('color',new THREE.Float32BufferAttribute(data,3));
      this.scene.add(new THREE.Mesh(geo,paint(this.uniforms,soil)));
      this.scene.add(new THREE.Mesh(water,paint(this.uniforms,stream)));
    }

    // Auto-Extruded Watertight Perimeter Cliff Skirts along all 4 terrain rims.
    // Shares exact rim vertices with the terrain mesh and orients every triangle outward by construction
    // so inverted/backface-culled cliff walls and open paper-thin terrain edges are impossible.
    _buildTerrainPerimeterSkirts(terrainPos, wSegs, dSegs) {
      const colsPerRow = wSegs + 1;
      const cTop = new THREE.Color(0x63768a);
      const cMid = new THREE.Color(0x4b5c6f);
      const cBot = new THREE.Color(0x344354);
      const bottomY = -46;

      // Guarantee outward-facing winding by checking geometric normal against (outX, 0, outZ).
      const pushOrientedTri = (indices, positions, a, b, c, outX, outZ) => {
        const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
        const bx = positions[b * 3], by = positions[b * 3 + 1], bz = positions[b * 3 + 2];
        const cx = positions[c * 3], cy = positions[c * 3 + 1], cz = positions[c * 3 + 2];
        const abx = bx - ax, aby = by - ay, abz = bz - az;
        const acx = cx - ax, acy = cy - ay, acz = cz - az;
        const nx = aby * acz - abz * acy;
        const nz = abx * acy - aby * acx;
        if (nx * outX + nz * outZ >= 0) {
          indices.push(a, b, c);
        } else {
          indices.push(a, c, b);
        }
      };

      const buildRim = (side, rimIndices, outX, outZ, startCorner, endCorner) => {
        const positions = [];
        const colors = [];
        const indices = [];
        const last = rimIndices.length - 1;

        for (let i = 0; i <= last; i++) {
          const idx = rimIndices[i];
          const x = terrainPos.getX(idx);
          const y = terrainPos.getY(idx);
          const z = terrainPos.getZ(idx);
          const isCorner = i === 0 || i === last;
          const dirX = i === 0 ? startCorner[0] : i === last ? endCorner[0] : outX;
          const dirZ = i === 0 ? startCorner[1] : i === last ? endCorner[1] : outZ;
          const along = outX !== 0 ? z : x;
          const cragMid = isCorner ? 0 : Math.sin(along * 0.22) * 0.9 + Math.cos(along * 0.45) * 0.45;
          const midY = y * 0.4 + bottomY * 0.6;

          // 3 vertices per rim sample: exact top rim, mid crag, deep valley base
          positions.push(x, y + 0.02, z);
          colors.push(cTop.r, cTop.g, cTop.b);

          positions.push(x + dirX * (1.8 + cragMid), midY, z + dirZ * (1.8 + cragMid));
          colors.push(cMid.r, cMid.g, cMid.b);

          positions.push(x + dirX * (4.8 + cragMid * 1.4), bottomY, z + dirZ * (4.8 + cragMid * 1.4));
          colors.push(cBot.r, cBot.g, cBot.b);

          if (i > 0) {
            const prev = (i - 1) * 3;
            const cur = i * 3;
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

      const eastRim = [];
      const westRim = [];
      for (let r = 0; r <= dSegs; r++) {
        eastRim.push(r * colsPerRow + wSegs);
        westRim.push(r * colsPerRow);
      }
      const northRim = [];
      const southRim = [];
      for (let c = 0; c <= wSegs; c++) {
        northRim.push(c);
        southRim.push(dSegs * colsPerRow + c);
      }

      this.terrainSkirts = [
        buildRim('east', eastRim, 1, 0, [1, -1], [1, 1]),
        buildRim('west', westRim, -1, 0, [-1, -1], [-1, 1]),
        buildRim('north', northRim, 0, -1, [-1, -1], [1, -1]),
        buildRim('south', southRim, 0, 1, [-1, 1], [1, 1]),
      ];
    }
    _deadwood(wood,shade){
      const random=mulberry32(378);
      const ground=(x,z)=>this.getGrottoGroundHeight(x,z);
      // Tapered six-sided limbs share the standing timber's geometry batch.
      function limb(a,b,r0,r1,bark){
        const axis=b.clone().sub(a).normalize();
        const across=new THREE.Vector3(-axis.z,0,axis.x).normalize();
        const up=axis.clone().cross(across);
        const point=(p,r,i)=>{
          const t=i*Math.PI/3;
          return p.clone().addScaledVector(across,r*Math.cos(t)).addScaledVector(up,r*Math.sin(t)).toArray();
        };
        for(let i=0;i<6;i++){
          const c=bark.map(v=>v*(i<3?1.18:.62));
          const u=point(b,r1,i),v=point(b,r1,i+1);
          wood.quad(point(a,r0,i),point(a,r0,i+1),v,u,c);
          if(r1>.07)wood.quad(u,v,b.toArray(),b.toArray(),rgb(0xac8051));
        }
      }
      const V=THREE.Vector3;
      for(const {x,y,z,scale} of this.placedFoliage){
        const bark=rgb(0x624233);
        const base=new V(x,y+.24*scale,z);
        for(let i=0;i<4;i++){
          const angle=i*1.57+random(),length=scale*(.56+random()*.45);
          const u=x+length*Math.cos(angle),v=z+length*Math.sin(angle);
          const tip=new V(u,ground(u,v)-.06,v);
          if(Math.abs(tip.y-y)>.78 || this.distanceToTrail(u,v)<1.3)continue;
          const joint=base.clone().lerp(tip,.53);
          joint.x+=.18*Math.sin(angle);
          joint.y=ground(joint.x,joint.z)+.07;
          limb(base,joint,.14*scale,.075*scale,bark);
          limb(joint,tip,.075*scale,.016,bark);
        }
        if(random()>.31 || this._glade(x,z)>.4)continue;
        const angle=random()*6.28, radius=.055+random()*.16;
        const length=1.2+radius*13;
        const at=t=>{
          const u=x+(.56+t*length)*Math.cos(angle),v=z+(.56+t*length)*Math.sin(angle);
          return new V(u,ground(u,v)+radius*.52,v);
        };
        const a=at(0),b=at(1);
        if(Math.abs(a.y-b.y)>1.2)continue;
        let clear=true;
        for(let i=0;i<=8;i++){
          const p=at(i/8),s=this.graph.sampleSpine(p.x,p.z);
          if(s.dist<s.width*.75+.55 || this.graph.shore(p.x,p.z)<1 ||
             Math.abs(p.y-THREE.MathUtils.lerp(a.y,b.y,i/8))>radius*.8){
            clear=false; break;
          }
        }
        if(!clear)continue;
        limb(a,b,radius*1.25,radius*.76,bark);
        for(let j=0;j<3;j++){
          const p=a.clone().lerp(b,.22+j*.3);
          shade(p.x,p.z,radius*2.4,radius*2,.48);
          const side=j%2?1:-1;
          const tip=p.clone().add(new V(-side*.52*Math.sin(angle),random()*.37,side*.52*Math.cos(angle)));
          limb(p,tip,radius*.35,.019,bark);
        }
      }
    }

    // Open the switchback meadow, the east approach and the upper saddle.
    _glade(x,z){
      const edge=.09*Math.sin(x*.64+z*.22)+.07*Math.cos(z*.71);
      const d=Math.min(Math.hypot((x+44)/15,(z-45)/9),Math.hypot((x-34)/14,(z-66)/9),
        Math.hypot((x+31)/10,(z+55)/8),Math.hypot((x-23)/12,(z+54)/10));
      return 1-THREE.MathUtils.smoothstep(d+edge,.7,1.25);
    }
    _outcrop(x,z){
      const d=Math.min(Math.hypot((x+55)/9,(z-23)/6),Math.hypot((x-41)/8,(z-45)/7),
        Math.hypot((x+24)/6,(z+11)/10));
      return 1-THREE.MathUtils.smoothstep(d+.11*Math.sin(x+z*.35),.56,1.1);
    }
    finalizeFoliage(){
      const sample = rand => [rand()*174-87,rand()*198-96];
      const clear = (x,z) => Math.hypot(x,z-84)<9 || Math.hypot(x,z+68)<9 ||
        this.graph.shore(x,z)<2 || this.graph.inView(x,z,1.4) || this.graph.lookout(x,z)>.1 || Math.abs(x)<4 ||
        (Math.abs(x+42)<6 && z<-12 && z>-46) ||
        (x>38 && x<54 && z<40 && z>-44);
      for (const type of ['broadleafTree','pineTree']) {
        const pine = type === 'pineTree';
        const trees = window.QuietAscent.Placement.scatterInHabitat(this,type,sample,pine?810:205,this.rand,{
          minSpacing:pine?3.7:5.2, maxAttempts:14000,
          exclude:(x,z) => clear(x,z) || this.distanceToTrail(x,z)<2.5 ||
            this.builder.isBlockedForFoliage(x,z,2.3) ||
            this._glade(x,z)>.36 || this._outcrop(x,z)>.35,
        });
        for (const tree of trees) {
          const {x,y,z} = tree;
          const scale = tree.scale = pine ? 1.16+this.rand()*1.6 : 1.1+this.rand()*.62;
          this.placedFoliage.push(tree);
          this.builder.registry.register({layer:'foliage',type:'circle',cx:x,cz:z,
            radius:(pine ? .18 : .22)*scale,minY:y-1,maxY:y+3*scale,solid:true});
        }
      }
      if(!this.textures)return;
      const r=this.rand,wood=new Batch(),leaves=new Batch(),shadow=this.shadow;
      function spray(x,y,z,w,h,k,angle,tint){
        const u=Math.cos(angle)*w*.5,v=Math.sin(angle)*w*.5;
        leaves.quad([x-u,y,z-v],[x+u,y,z+v],[x+u,y+h,z+v],[x-u,y+h,z-v],
          tint,k/6+.001,0,1/6-.002,1);
      }
      function dappling(x,z,w,h,opacity){
        shadow.fillStyle='rgba(0,0,0,'+opacity+')';
        shadow.beginPath();shadow.ellipse(x,z,w,h,.43,0,Math.PI*2);shadow.fill();
      }
      for(const {x,y,z,type,scale} of this.placedFoliage){
        const pine=type==='pineTree',h=scale*(pine?7.8:9),rad=scale*(pine?.18:.22);
        const angle=r()*6.28;
        const point=(i,t)=>{
          const a=i*Math.PI/4+angle,d=rad*(1.11-t);
          return [x+d*Math.cos(a),y-1+t*h,z+d*Math.sin(a)];
        };
        for(let i=0;i<8;i++){
          const a=angle+(i+.5)*Math.PI/4;
          const lit=Math.cos(a-.43)<-.25;
          const color=rgb(pine?(lit?0x86593c:0x302731):(lit?0xe3d8ac:0x727975));
          wood.quad(point(i,0),point(i+1,0),point(i+1,1),point(i,1),color);
        }
        for(let j=0;j<3;j++)
          spray(x,y+h*.1,z,h*(pine?.53:.69),h*.92,(pine?0:2)+j%2,angle+j*1.047,[1,1,1]);
        dappling(x,z,rad*3,rad*2,.68);
        dappling(x+h*.5,z+h*.23,h*.56,rad*.8,.79);
        for(let i=0;i<92;i++){
          const t=.22+r()*.79,off=(r()-.5)*h*.34*(1-t*.57);
          dappling(x+t*h-off*.45,z+t*h*.46+off,h*(.03+r()*.09),h*(.009+r()*.024),.48);
        }
      }
      this._deadwood(wood,dappling);
      const meadowView=this.landscape.plan.overlooks.find(v=>v.meadow);
      // Establish colonies along the forest margins rather than a regular lawn.
      for(let i=0;i<58000;i++){
        const [x,z]=sample(r),s=this.graph.sampleSpine(x,z);
        if(s.dist<s.width*.7 || this.graph.shore(x,z)<.3 || this.getTerrainGradient(x,z).slope>.87)continue;
        const hillside=meadowView && x>meadowView.x-1 && Math.abs(z-meadowView.z)<12;
        if(this._outcrop(x,z)>.42 || (!hillside && this.graph.inView(x,z,-1.5)))continue;
        if(hillside && Math.hypot(x-meadowView.x,z-meadowView.z)<1.8)continue;
        const meadow=hillside?1:this._glade(x,z);
        if(meadow<.4 && Math.sin(x*.54+z*.36)+Math.sin(z*.9)<-.7 && r()<.85)continue;
        const shrub=r()<.065 && meadow<.32 && s.dist>3 && Math.abs(x)>3;
        if ((z>78 || z< -60) && this.builder.isBlockedForFoliage(x,z,shrub?1.65:.65)) continue;
        const h=shrub?.66+r()*1.3:.22+r()*.57+meadow*.27;
        const y=this.getGrottoGroundHeight(x,z)-h*.19;
        for(let j=0;j<2;j++)spray(x,y,z,h*2.04,h,shrub?5:4,r()*3+j*1.57,[.95,1,.91]);
        if(shrub)dappling(x,z,h,h*.58,.64);
      }
      // Shards gather in fans along the toe of each bluff and the stream margin.
      const rubble=new Batch();
      for(let i=0;i<4400;i++){
        const z=r()*137-64;
        const x=i%2?this.graph.bend(z)+(r()<.5?-1:1)*(this.graph.width(z)+r()*3):
          46+(r()<.5?-1:1)*(3+r()*6);
        if(this.graph.shore(x,z)<.75 || this.distanceToTrail(x,z)<1.8 || this.getTerrainGradient(x,z).slope>1.28)continue;
        const y=this.getGrottoGroundHeight(x,z),radius=.07+.42*r()**4;
        const a=r()*6.28,top=[],foot=[];
        for(let j=0;j<5;j++){
          const t=a+j*1.257,dx=radius*Math.cos(t),dz=radius*.77*Math.sin(t);
          top.push([x+dx*.71,y+radius*.44+.34*dx,z+dz*.71]);
          foot.push([x+dx,y-radius,z+dz]);
        }
        const white=[1,1,1];
        for(let j=0;j<5;j++){
          const next=(j+1)%5;
          rubble.quad(foot[j],foot[next],top[next],top[j],white);
        }
        rubble.quad(top[0],top[1],top[2],top[3],white);
        rubble.quad(top[0],top[3],top[4],top[4],white);
        dappling(x,z,radius*1.5,radius,.62);
      }
      rubble.draw(this.scene,this.stoneMaterial);
      wood.draw(this.scene,paint(this.uniforms,`
        c*=.69+.34*noise(p.xz*23.+p.y*.46);
        if(ink.g>.4 && noise(vec2(p.x+p.z,p.y*11.))>.77)c*=.31;
      `));
      leaves.draw(this.scene,paint(this.uniforms,`
        vec4 leaf=texture2D(atlas,st);
        if(leaf.a<.39 || (st.x<.666 && dist<2.8))discard;
        c*=leaf.rgb;
        if(st.x>.666)c*=mix(vec3(.31,.47,.57),vec3(1.13,1.04,.97),light)*(.6+.62*st.y);
      `));
    }

    _valley(){
      const hills=new Batch(),rand=mulberry32(914);
      // Close the gap between the last terrain samples and the horizon.
      hills.quad([-290,-28,-290],[290,-28,-290],[290,-28,290],[-290,-28,290],rgb(0x264d46));
      // Overlapping forested shoulders fall away on either side of the viaduct.
      for(let row=0;row<5;row++){
        const x=99+row*16;
        let last;
        for(let i=0;i<=800;i++){
          const z=i*.35-90;
          const ridge=6*Math.sin(.061*z+row*1.8)+3*Math.cos(.144*z-row);
          const y=-15+row*4+ridge+9*THREE.MathUtils.smoothstep(Math.abs(z-50),13,43);
          const top=[x,y,z], foot=[x,-29,z];
          const ink=rgb([0x153d36,0x225049,0x315c54,0x365e5c,0x416568][row]);
          if(last) hills.quad(last.foot,foot,top,last.top,ink);
          last={foot,top};
          const h=1.3+rand()*5.6;
          for(let k=0;k<3;k++){
            const w=h*(.21-.04*k),base=y+h*(k*.23-.1);
            const tip=[x-.2,base+h*.64,z];
            hills.quad([x-.2,base,z-w],[x-.2,base,z+w],tip,tip,ink);
          }
        }
      }
      // Stagger the nearest conifers in depth, so looking over the edge
      // reveals individual crowns between the slope and the distant forest.
      const crowns=new Batch();
      for(let i=0;i<460;i++){
        const x=91+rand()*23,z=rand()*112;
        const y=x<103?this.graph.getGroundHeight(x,z):-21;
        if(y> -6)continue;
        const h=6+rand()*11;
        for(let j=0;j<2;j++){
          const a=rand()*Math.PI,dx=Math.cos(a)*h*.25,dz=Math.sin(a)*h*.25;
          crowns.quad([x-dx,y,z-dz],[x+dx,y,z+dz],[x+dx,y+h,z+dz],[x-dx,y+h,z-dz],
            [.67,.82,.84],j/6+.001,0,1/6-.002,1);
        }
      }
      crowns.draw(this.scene,paint(this.uniforms,`
        vec4 leaf=texture2D(atlas,st);
        if(leaf.a<.42)discard;
        c*=leaf.rgb;
      `));
      hills.draw(this.scene,paint(this.uniforms,''));
      // Stone piers and curved arch openings follow the same receding deck.
      const spans=new Batch();
      const point=(z,y)=>[122+.23*(z-50),y,z];
      const strip=(a,b,lo,hi,color)=>spans.quad(point(a,lo),point(b,lo),point(b,hi),point(a,hi),rgb(color));
      for(let z=-50;z<151;z+=13){
        strip(z,z+13,8,9,0x514747);
        strip(z,z+13,9,9.24,0xb4a48a);
        // The pier, sunlit edge and cap share one plane. Tile it without overlap.
        strip(z-1,z+.55,-28,2.5,0x534943);
        strip(z+.55,z+1,-28,2.5,0x9c896d);
        strip(z-1.3,z+1.3,2.5,3,0x796956);
        let prev=point(z+1,3);
        for(let j=1;j<=16;j++){
          const angle=Math.PI*j/16;
          const next=point(z+6.5-5.5*Math.cos(angle),3+4.25*Math.sin(angle));
          spans.quad(prev,next,point(next[2],8),point(prev[2],8),rgb(0x766959));
          prev=next;
        }
        strip(z+12,z+14,3,8,0x766959);
      }
      spans.draw(this.scene,paint(this.uniforms,''));
    }

    _distantShores(){
      // Distant scenery starts beyond the playable cliff.
      const lake=new Batch(),islands=new Batch(),rand=mulberry32(904);
      lake.quad([-102,8,-120],[-240,8,-120],[-240,8,160],[-102,8,160],rgb(0x358a98));
      lake.quad([-78,8,-4],[-102,8,-50],[-102,8,78],[-78,8,32],rgb(0x358a98));
      lake.draw(this.scene,paint(this.uniforms,`
        float r=noise(p.xz*vec2(1.6,.12)+vec2(time*.22,0.));
        float shine=smoothstep(.76,.93,r)*.37;
        c=mix(c,vec3(.74,.89,.88),.22+.26*noise(p.xz*.075)+shine);
      `));
      for(const [x,z,w,h] of [[-155,-34,31,6],[-172,50,42,8],[-139,19,12,3],[-126,63,20,5]]){
        let last;
        const ink=rgb(x< -150?0x224b57:0x143d46);
        for(let i=0;i<=100;i++){
          const u=i/50-1, bank=z+u*w, px=x+Math.sin(5*u)*3;
          const y=8+(1-u*u)*(h+Math.sin(u*7)*1.3);
          const top=[px,y,bank],base=[px,8,bank];
          if(last){
            islands.quad(last.base,base,top,last.top,ink);
            const tip=[px,y+rand()*h*.53,bank];
            islands.quad(last.top,top,tip,tip,ink);
            // Broken horizontal bands pick up the wooded shoreline in the lake.
            const reach=(y-8)*(.55+rand()*.6);
            islands.quad(last.base,base,[px+reach,8.04,bank],[last.base[0]+reach,8.04,last.base[2]],rgb(0x28606a));

          }
          last={top,base};
        }
      }
      islands.draw(this.scene,paint(this.uniforms,''));
    }

    _horizon(){
      this._valley();
      this._distantShores();
      this.sky=new THREE.Mesh(new THREE.SphereGeometry(820,48,24),paint(this.uniforms,`
        vec3 dir=normalize(p-cameraPosition);
        float e=max(dir.y,0.);
        vec2 uv=dir.xz/(.08+e)*2.;
        float cloud=noise(uv)+.36*noise(uv*3.)+.14*noise(uv*9.)+.055*noise(uv*29.);
        vec3 sky=mix(vec3(1.,.98,.79),vec3(.12,.54,.81),smoothstep(0.,.55,e));
        // Leave clear blue air behind the snow line even as the camera moves.
        vec3 summit=normalize(vec3(${this.landscape.plan.mountain.x.toFixed(1)},192.,${this.landscape.plan.mountain.z.toFixed(1)})-cameraPosition);
        float cover=smoothstep(.74,1.05,cloud)*smoothstep(.04,.22,e);
        cover*=smoothstep(.08,.39,length(dir-summit));
        sky=mix(sky,vec3(.83,.91,.96),.65*cover);
        gl_FragColor=vec4(sky,1.);return;
      `));
      this.scene.add(this.sky);
      const peaks=new Batch(),r=mulberry32(531);
      const mountain=this.landscape.plan.mountain;
      const bearing=Math.atan2(mountain.x,-mountain.z);
      // Joined triangular spurs run down from the skyline. The snow line
      // falls lower on recessed faces and breaks up at the ridge.
      for(let layer=0;layer<3;layer++){
        const radius=Math.hypot(mountain.x,mountain.z)-layer*67;
        const palette=[[0x394e72,0x718fa6],[0x416682,0x618797],[0x254d59,0x366572]][layer];
        let prev;
        for(let i=0;i<=360;i++){
          const a=i*Math.PI/180;
          const mass=Math.max(0,1-Math.abs(Math.sin((a-bearing)*.5))*6);
          const east=a-Math.PI/2;
          const needles=Math.max(0,1-Math.abs(east-.18)*5, .76-Math.abs(east-.42)*7);
          const vista=THREE.MathUtils.smoothstep(Math.abs(Math.sin(a)),.53,.93);
          const ridge=70-layer*22+Math.sin(7*a+layer)*12+Math.sin(20*a)*7+Math.cos(47*a)*4+r()*6+mass*(layer===0?125:13);
          const h=THREE.MathUtils.lerp(ridge,[ridge*.63+needles*69,ridge*.44,ridge*.26-7][layer],vista);
          const point=(angle,y,d)=>{
            const depth=d+vista*layer*23;
            return [depth*Math.sin(angle),y,-depth*Math.cos(angle)];
          };
          const top=point(a,h,radius);
          const shoulder=point(a+.013,Math.min(h-13,141+r()*21),radius-9);
          const low=point(a+.06,-48,radius*.89);
          if(prev){
            const lit=prev.top[1]<h;
            const shade=rgb(palette[0]);
            const ink=rgb(palette[+lit]).map((c,k)=>c+vista*(layer===0?0:.93)*(shade[k]-c));
            peaks.quad(prev.low,low,shoulder,prev.shoulder,ink);
            peaks.quad(prev.shoulder,shoulder,top,prev.top,
              h>150?rgb(lit?0xfff8df:0xb5cbd9):ink);
            if(layer===2){
              for(let j=0;j<10;j++){
                const t=j/10,angle=a-(1-t)*Math.PI/180;
                const y=prev.top[1]*(1-t)+h*t;
                const tip=point(angle,y+1+r()*6*(1-.65*vista),radius-.5);
                peaks.quad(point(angle-.0018,y-1,radius-.5),point(angle+.0018,y-1,radius-.5),tip,tip,ink);
              }
            }
          }
          prev={top,low,shoulder};
        }
      }
      peaks.draw(this.scene,paint(this.uniforms,`
        gl_FragColor=vec4(mix(c,vec3(.82,.91,.86),.42*(1.-smoothstep(0.,100.,p.y))),1.);
        return;
      `));
    }
    ridgeExposure(pos){return THREE.MathUtils.smoothstep(pos.y,6,25);}
    update(dt,time,pos,sound,underwater,camera){
      this.sky.position.copy(camera.position);
      this.uniforms.time.value=time;
    }
  }
  window.QuietAscent.MountainWorld=MountainWorld;
})();

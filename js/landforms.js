// Compile landscape descriptions in dependency order. Authors supply data only.
// Terrain and water precede clearances, then solids, then vegetation.
(function (QA) {
  const V = THREE.Vector3;

  // Convex volumes represented by inward-facing supporting planes. An entire
  // solid must stay outside at least one plane of each volume. The same
  // constraint then holds for every point inside every triangle.
  class ClearanceField {
    constructor() { this.volumes = []; }

    reserve(points, directions = [], kind = 'passage') {
      const axes = [new V(1,0,0),new V(0,1,0),new V(0,0,1)];
      const normals = [...directions,...axes,...axes.map(n=>n.clone().multiplyScalar(-1))];
      const planes = normals.map(normal => {
        normal.normalize();
        let limit = Infinity;
        for (const point of points) limit = Math.min(limit, normal.dot(point));
        return {normal,limit:limit-.06};
      });
      this.volumes.push({kind,planes});
    }

    // Remove the vertical component when reserving the full column for foliage.
    blocksPlant(x,z,radius) {
      return this.volumes.some(({planes}) => planes.every(({normal:n,limit}) =>
        n.y!==0 || x*n.x+z*n.z+radius >= limit));
    }

    // A bounding box projects onto a normal by the sum of its axis extents.
    overlapsFlow(x,y,z,rx,ry,rz) {
      return this.volumes.some(({kind,planes}) => kind==='flow' && planes.every(({normal:n,limit}) =>
        x*n.x+y*n.y+z*n.z+Math.abs(n.x)*rx+Math.abs(n.y)*ry+Math.abs(n.z)*rz >= limit));
    }

    fitRock(rock) {
      const center = rock.position;
      const gap = plane => plane.limit-plane.normal.dot(center);
      const nearest = planes => planes.reduce((a,b) => gap(a)>gap(b) ? a : b);
      // At a bend, moving to the nearest face of one section could put
      // the centre inside its neighbour. Follow each candidate direction
      // through adjoining sections, then take the shortest clear exit.
      const margin = .15;
      const inside = this.volumes.find(({planes})=>gap(nearest(planes))<margin);
      if (inside) {
        let best = Infinity, direction;
        for (const {normal} of inside.planes) {
          let distance = 0;
          for (let step=0;step<this.volumes.length;step++) {
            let next = distance;
            for (const {planes} of this.volumes) {
              let exit = Infinity;
              for (const plane of planes) {
                const speed = normal.dot(plane.normal);
                const depth = margin-gap(plane);
                if (speed*distance>=depth-1e-8) { exit=distance; break; }
                if (speed>0) exit=Math.min(exit,depth/speed);
              }
              next=Math.max(next,exit);
            }
            if (next===distance) break;
            distance=next;
          }
          if (distance<best) { best=distance; direction=normal; }
        }
        center.addScaledVector(direction,-best);
      }
      rock.updateMatrixWorld(true);
      const cuts = [];
      for (const {planes} of this.volumes) {
        const plane = nearest(planes);
        const distance = gap(plane);
        if (distance<=0) return false;
        const local = (x,y,z) => plane.normal.dot(rock.localToWorld(new V(x,y,z)).sub(center));
        cuts.push({axis:new V(local(1,0,0),local(0,1,0),local(0,0,1)), distance});
      }
      const p = rock.geometry.attributes.position;
      for (let i=0;i<p.count;i++) {
        const v = new V(p.getX(i),p.getY(i),p.getZ(i));
        // Radial contraction preserves all previous cuts even at a bend.
        for (const {axis,distance} of cuts) {
          const height = axis.dot(v);
          if (height>distance) v.multiplyScalar(distance/height);
        }
        p.setXYZ(i,v.x,v.y,v.z);
      }
      rock.geometry.computeVertexNormals();
      return true;
    }
  }

  // A single terrain function is shared by rendering, ground contact and slopes.
  class Basin extends QA.LevelGraph {
    constructor(plan) {
      super();
      this.plan = plan;
      for (const v of plan.overlooks) {
        const side=Math.sign(v.x);
        this.addEdge({id:v.name,waypoints:[
          [side*v.start,v.z,v.grade,1.2],
          [side*(v.start+5),v.z+2,v.grade+1,1.05],
          [v.x-side*6,v.z-1,v.y-1,.8],
          [v.x-side*2,v.z,v.y,.35],
        ]});
      }
      plan.trails.forEach((points,i) => this.addEdge({
        id:'trace-'+i, waypoints:points.map(([x,z,w])=>[x,z,this.getGroundHeight(x,z),w]),
      }));
    }

    computeTerrainBounds() { return {minX:-103,maxX:103,minZ:-106,maxZ:112}; }
    signedDistanceToPlayable(x,z) {
      return Math.hypot(x*1.14,z-3)-96+2*Math.sin(x*.21+z*.09)+2*Math.cos(z*.25);
    }
    bend(z) { return 6*Math.sin((z-60)*.068)+2*Math.sin((z-60)*.13); }
    stage(z) { return 3.3+(60-z)*.198; }
    width(z) { return 5.1+.48*Math.sin(z*.41); }
    shore(x,z) { return Math.max(Math.abs(x-this.bend(z))-this.width(z),z-60,-56-z); }

    // Keep the camera boom, seat and fan of distant scenery clear of trees.
    inView(x,z,margin=0) {
      return this.plan.overlooks.some(v=>{
        const d=(x-v.x)*Math.sign(v.x);
        return d>=-12 && Math.abs(z-v.z)<3.4+Math.max(0,d)*1.35+margin;
      });
    }

    lookout(x,z) {
      const {smoothstep:s} = THREE.MathUtils;
      const north=-z-68;
      return s(north,3,11)*(1-s(Math.abs(x-4-.56*north),6+.42*north,13+.48*north));
    }

    getGroundHeight(x,z) {
      const {smoothstep:s,lerp} = THREE.MathUtils;
      const hill=(u,v,w,d)=>Math.exp(-(((x-u)/w)**2+((z-v)/d)**2));
      const noise=.47*Math.sin(.21*x+.13*z)+.35*Math.cos(.36*z-.15*x);
      // Intersect tilted planes to cut a crown, two flanks and a broken toe.
      const crag=(cx,cz,w,d,h,lean)=>{
        const a=(x-cx)/w,b=(z-cz)/d;
        const u=a+lean*b,v=b-.26*a;
        const face=Math.max(u*.93,-u,v,-v*.86,.74*u+.69*v,-.8*u-.58*v);
        // An offset lower block breaks the skyline along a diagonal joint.
        const upper=Math.min(1-.28*u+.16*v,4.6-6*face,2.4-4*(v+.46*u));
        const lower=Math.min(.57+.13*u-.25*v,4.25-5*face);
        return h*Math.max(0,upper,lower);
      };
      const base=3+noise+26*s(-z,-60,62);
      let y=base;
      if (x<0) {
        // Beds of sandstone rise in opposite directions along successive traverses.
        const t=s(x,-58,-26);
        const grade=t*s(60-z,0,10)+2*(1-t)*s(34-z,-3,3)+2*t*s(14-z,-3,3);
        let west=3+6.25*grade+noise*.42;
        west=lerp(west,22,s(-z,6,14));
        west+=8*s(-z,44,66);
        west-=17*s(-z,16,21)*(1-s(-z,37,42));
        y=lerp(base,west,s(-x,16,25));
      } else {
        // Stagger the fractures and leave broad, forgiving landing shelves.
        let wall=3+5*s(-z,-65,-36)+noise*.36;
        for (const lip of this.plan.ledges) {
          const fault=x-46;
          const center=lip+1.8*Math.sin(46*.22+lip)+.7*Math.cos(46*.47);
          const edge=center+Math.max(-2,Math.min(1.7,.41*fault*(lip%2?1:-1),2.1-.23*fault));
          wall+=1.84*s(edge-z,0,1.1);
        }
        wall+=5.4*s(-z,40,62);
        y=lerp(base,wall,s(x,18,32));
      }
      // Buttresses leave alternating shoulders along the eastern climb.
      for (let i=0;i<this.plan.ledges.length;i++) {
        const side=i%2?1:-1, lip=this.plan.ledges[i];
        y+=crag(46+side*10,lip-3,7,7+i%4,7+4*Math.sin(1.8*i),.32*side)
          +crag(46+side*7,lip,3,4,3.6,-.34*side);
      }
      const dx=Math.abs(x-this.bend(z));
      const bed=this.stage(z)-.72+noise*.12+1.5*s(dx,this.width(z)-1,this.width(z)+1);
      // Recess the bed through the entire run. Only the inlet and outlet dry out.
      const ends=Math.max(s(z,56,59),s(-z,54,56));
      const gravel=lerp(bed,this.stage(z)+.34+noise*.18,ends);
      y=lerp(y,gravel,(1-s(dx,6,13))*s(z,-62,-55)*(1-s(z,60,67)));
      // Stagger bedrock spurs along the outside of the bends. Their toes
      // start under water so there is no strip of dry ground below the bluff.
      // Leave the east trail mouth at z=30 and the west one at z=1 open.
      const east=x>this.bend(z);
      const bank=dx-this.width(z);
      if (bank>-.45 && bank<18) {
        const spur=(center,halfLength,height,lean)=>{
          const along=Math.abs(z-center+lean*Math.max(0,bank));
          const taper=1-s(along,halfLength*.53,halfLength);
          const rise=s(bank,-.45,1.65+.26*Math.sin(z*.66));
          return height*taper*rise*(1-s(bank,6,18));
        };
        const relief=east
          ? spur(46,10,6.8,.27)+spur(12,11,8,-.31)+spur(-15,12,6,.32)+spur(-42,10,7.2,-.23)
          : spur(51,8,5.8,.31)+spur(23,13,7.5,-.25)+spur(-21,12,8.4,.32)+spur(-46,9,5.7,-.33);
        y=Math.max(y,this.stage(z)+relief-.72);
      }
      y+=crag(-18,39,7,23,19,.23)+crag(-18,-28,7,20,.65,-.18)
        +crag(22,5,10,20,17,-.23)+crag(22,-35,9,14,16,.28)
        +crag(26,55,9,10,13,.45)+crag(-14,52,6,8,8,-.35);
      // The approach opens through a saddle between two tilted granite fins.
      y+=crag(-12,68,6,6,5,.34)+crag(12,64,7,8,6,-.38);
      y+=9*hill(-61,-16,9,13)+8*hill(62,11,8,15);
      y=lerp(2.8,y,s(Math.hypot(x,z-84),7,14));
      y=lerp(30,y,s(Math.hypot(x,z+68),6,13));
      y-=1.35*hill(-2,-61,5,2.4);
      const rim=this.signedDistanceToPlayable(x,z);
      y+=lerp(18*s(rim,-3,5),5.6*s(rim,-1,1.6),this.lookout(x,z));
      for(const v of this.plan.overlooks){
        const outward=x*Math.sign(v.x), d=outward-Math.abs(v.x);
        if(outward<=v.start-2) continue;
        const span=(v.meadow?9:5)+Math.max(0,d)*1.42;
        const weight=s(outward,v.start-2,v.start+3)*(1-s(Math.abs(z-v.z),span,span+11));
        const rise=lerp(v.grade,v.y,s(outward,v.start,Math.abs(v.x)-3));
        const shoulder=Math.sin(z*.43)+.52*Math.cos(z*.84);
        const edge=d+shoulder;
        // The meadow rolls down through grass to a wooded ravine. The lake
        // promontory breaks into two sloping rock faces meeting the water.
        const descent=v.meadow
          ? 2.8*s(edge,1,10)+29*s(edge,9,27)
          : 4*s(edge,1.5,7)+12*s(edge,6,16);
        y=lerp(y,rise-descent+noise*s(d,1,8),weight);
      }
      return y;
    }

    getWaterLevel(x,z,groundY,hazardsOnly=false) {
      if (this.shore(x,z)>.1) return null;
      return super.getWaterLevel(x,z,groundY ?? this.getGroundHeight(x,z),hazardsOnly);
    }

    buildWaterSurface(terrain,columns,wet) {
      // One continuous sloping mesh. Both banks follow the same bends as the bed.
      const geo=super.buildWaterSurface(terrain,columns,wet);
      const vertices=[],indices=[];
      for(let z=-56;z<=60;z+=.5) {
        const i=vertices.length/3;
        for(const side of [-1,1]) vertices.push(this.bend(z)+side*this.width(z),this.stage(z),z);
        if(i) indices.push(i-2,i,i-1,i-1,i,i+1);
        if(i) for(const k of [i-2,i-1]) this.shorelines.push([
          [vertices[k*3],z-.5],[vertices[(k+2)*3],z]]);
      }
      geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
      geo.setAttribute('marsh',new THREE.Float32BufferAttribute(new Float32Array(vertices.length/3),1));
      geo.setIndex(indices);
      this.registerWaterSurface(geo);
      return geo;
    }
  }
  QA.Basin = Basin;

  class Landforms {
    constructor(plan) {
      this.plan = plan;
      this.clearance = new ClearanceField();
    }

    static crossings(rows,rockBanks=false) {
      return rows.map(([x,z,r,depth,y,north=false]) => ({
        x,z,r,depth,y,north,rockBanks,axis:north ? new V(0,0,-1) : new V(1,0,0),
        anchor:new V(x,y+8,z),
      }));
    }

    _ropeBridge(level) {
      const {x,z,y,decks}=this.plan.bridge;
      for(const [a,b] of decks) {
        level.builder.mountSpan(({depth,width})=>{
          const group=new THREE.Group();
          const count=Math.ceil(depth/.46), pitch=depth/count;
          for(let i=0;i<count;i++) {
            const plank=new THREE.Mesh(new THREE.BoxGeometry(width+.14*Math.sin(i*5),.16,pitch-.026),
              level.world.timber || level.matWood);
            plank.position.set(0,-.08,(i+.5)*pitch-depth/2);
            plank.rotation.y=.022*Math.sin(i*7);
            plank.castShadow=plank.receiveShadow=true;
            group.add(plank);
          }
          return group;
        },{x,z:(a+b)/2,topY:y,width:2.8,depth:a-b,deckHeight:.16,surface:'wood'});
      }
      const cable=(a,b,r,mat)=>{
        const delta=b.clone().sub(a);
        const piece=new THREE.Mesh(new THREE.CylinderGeometry(r,r,delta.length(),6),mat);
        piece.quaternion.setFromUnitVectors(new V(0,1,0),delta.normalize());
        piece.position.copy(a).lerp(b,.5);
        piece.castShadow=true;
        level.scene.add(piece);
      };
      for(const side of [-1,1]) {
        const point=(i,h)=>new V(x+side*1.37,y+h,z+i);
        for(const i of [-14,14]) cable(point(i,-1),point(i,2.7),.18,level.matDarkWood);
        const height=i=>1.12+1.35*(i/14)**2;
        for(let i=-14;i<14;i+=2) {
          cable(point(i,height(i)),point(i+2,height(i+2)),.066,level.matDarkWood);
          cable(point(i,-.19),point(i+2,-.19),.085,level.matDarkWood);
          cable(point(i,-.2),point(i,height(i)),.033,level.matWood);
        }
      }
    }

    build(level) {
      const ground = (x,z) => new V(x,level.world.getGrottoGroundHeight(x,z),z);
      level.crossings = [];
      level._addCampsiteFurnishings({
        id:0, name:'Alder Fork', pos:ground(0,84), spawnPos:ground(0,84),
        tentOffset:new V(-4,0,2), fireOffset:new V(4,0,1), triggerRadius:5,
      });
      level._addCampsiteFurnishings({
        id:1, name:'Lantern Ridge', pos:ground(0,-68), spawnPos:ground(0,-66),
        tentOffset:new V(-2.5,0,2.8), fireOffset:new V(2,0,1), triggerRadius:5.4,
        lookTarget:new V(104,192,-249),
      });
      for (let i=0;i<11;i++) {
        const mesh = new THREE.Mesh(level._sharedSmokeGeo,new THREE.MeshBasicMaterial({
          color:0xfff4dd, transparent:true, depthWrite:false,
        }));
        level.builder.mountAir(mesh);
        level.chimneySmoke.push({mesh,origin:new V(2,30.65,-67),offset:i/11});
      }
      const river=level.world.graph;
      // Offset the upright so the centre approach stays open.
      level._addTrailFork(1.1,76,'Birch Ridge','Ricky Spur');
      this._ropeBridge(level);
      for (const [z,offset,height,size,length,yaw] of this.plan.creek) {
        const pos=new V(river.bend(z)+offset,river.stage(z)+height,z);
        if (length) level._addLogCrossing(pos,size,length,yaw);
        else level._addOutcrop(pos,size);
      }
      const seat=(name,x,z,lookTarget,camPitch,boomPitch)=>{
        const pos=ground(x,z);
        const yaw=Math.atan2(lookTarget.x-x,lookTarget.z-z);
        level._addBench(pos,yaw-Math.PI/2);
        level.interactables.push({id:'seat-'+name,type:'bench',position:pos,seatPos:pos.clone(),
          seatYaw:yaw,lookTarget,radius:2.4,promptText:'Sit and rest',
          camPitch,boomPitch,camDist:10.8,camFov:63});
      };
      for(const v of this.plan.overlooks)
        seat(v.name,v.x,v.z,new V(v.x*3,v.y,v.z),v.pitch,v.boom);
      seat('Lantern Ridge',1.5,-72,new V(104,175,-249),-.52,.18);
    }

    // Decorative vegetation has no author-supplied elevation. Platform
    // contacts, water and clearance all come from the finished landscape.
    plantSite(world,x,z,radius) {
      const surface = QA.Placement.surfaceAt(world,world.builder.platforms,x,z);
      if (!surface || this.clearance.blocksPlant(x,z,radius)) return null;
      const water = world.getWaterLevel(x,z);
      return water!==null && water>=surface.y ? null : surface.y;
    }

    _placeBlossomTree(level, spec) {
      const mount = (x, z) => {
        const tree = level.world.createBroadleafTree(spec.scale, true);
        level.builder.mountGround(tree, {
          id: spec.id, x, z, embed: spec.embed,
          layer: 'structure', solid: true, height: spec.height,
          footprint: { type: 'circle', radius: spec.radius },
          conflictPolicy: 'warn',
        });
      };
      if (spec.node) {
        level.builder.placeInNode(spec.node, { angle: spec.angle, rFrac: spec.rFrac }, (p) => mount(p.x, p.z));
      } else {
        mount(spec.x, spec.z);
      }
    }

    _reserveFlow(sheets,top,foot) {
      const points = [];
      for (const sheet of sheets) {
        const p = sheet.geometry.attributes.position;
        for (let i=0;i<p.count;i++) points.push(new V(p.getX(i),p.getY(i),p.getZ(i)));
      }
      const dx = foot.x-top.x, dz = foot.z-top.z;
      const run = Math.hypot(dx,dz), drop = top.y-foot.y;
      // Include the sloping back and both banks for a close fit. The shader
      // animates colour only, so these positions bound the full animation.
      this.clearance.reserve(points,run ? [
        new V(dx*drop,run*run,dz*drop), new V(-dz,0,dx),new V(dz,0,-dx),
      ] : [], 'flow');
    }

    _cascade(level, spec) {
      // Animated cel-shaded water for both ribbons and falls.
      const fogColor = level.scene.fog ? level.scene.fog.color : new THREE.Color(0xc8dce8);
      const fogDensity = level.scene.fog ? level.scene.fog.density : 0.0022;
      const makeWaterMat = (speed, isFall) => {
        const mat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: {
            uTime: { value: 0 },
            uSpeed: { value: speed },
            uIsFall: { value: isFall ? 1.0 : 0.0 },
            uDeepColor: { value: new THREE.Color(0x1f7f8c) },
            uBrightColor: { value: new THREE.Color(0x63c9d4) },
            uFoamColor: { value: new THREE.Color(0xf4fbff) },
            uFogColor: { value: fogColor },
            uFogDensity: { value: fogDensity },
          },
          vertexShader: `
            varying vec2 vUv;
            varying float vFogDepth;
            void main() {
              vUv = uv;
              vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
              vFogDepth = -mvPos.z;
              gl_Position = projectionMatrix * mvPos;
            }
          `,
          fragmentShader: `
            uniform float uTime;
            uniform float uSpeed;
            uniform float uIsFall;
            uniform vec3 uDeepColor;
            uniform vec3 uBrightColor;
            uniform vec3 uFoamColor;
            uniform vec3 uFogColor;
            uniform float uFogDensity;
            varying vec2 vUv;
            varying float vFogDepth;
            void main() {
              float t = uTime * uSpeed;
              float flowV = vUv.y * (uIsFall > 0.5 ? 2.6 : 4.5) - t;
              float streak1 = sin(vUv.x * 16.0 + sin(flowV * 2.2) * 0.7) * 0.5 + 0.5;
              float streak2 = sin(vUv.x * 28.0 - flowV * 3.1) * 0.5 + 0.5;
              float band = smoothstep(0.32, 0.68, streak1 * 0.65 + streak2 * 0.35);
              vec3 col = mix(uDeepColor, uBrightColor, band);

              float foamStreak = smoothstep(0.74, 0.92, streak1 * streak2 + sin(flowV * 4.5 + vUv.x * 9.0) * 0.18);
              float edgeFoam = (1.0 - smoothstep(0.0, 0.18, vUv.x)) + (1.0 - smoothstep(0.0, 0.18, 1.0 - vUv.x));
              float crestFoam = uIsFall > 0.5
                ? (1.0 - smoothstep(0.0, 0.14, vUv.y)) * 0.85 + (1.0 - smoothstep(0.0, 0.18, 1.0 - vUv.y)) * 0.95
                : 0.0;
              float foam = clamp(foamStreak * 0.75 + edgeFoam * 0.45 + crestFoam, 0.0, 1.0);
              col = mix(col, uFoamColor, foam);

              float edgeAlpha = smoothstep(0.0, 0.12, vUv.x) * smoothstep(0.0, 0.12, 1.0 - vUv.x);
              float alpha = clamp((0.76 + foam * 0.22) * edgeAlpha, 0.0, 0.95);
              float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
              col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
              gl_FragColor = vec4(col, alpha);
              #include <tonemapping_fragment>
              #include <encodings_fragment>
            }
          `,
        });
        level.waterfallMaterials.push(mat);
        return mat;
      };

      const fallMat = makeWaterMat(2.4, true);
      const creekMat = makeWaterMat(1.15, false);

      // Helper: build a smooth water ribbon along 3D waypoints with half-widths
      const buildRibbon = (pts, mat) => {
        const positions = [];
        const uvs = [];
        const indices = [];
        let dist = 0;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          const prev = pts[Math.max(0, i - 1)];
          const next = pts[Math.min(pts.length - 1, i + 1)];
          if (i > 0) dist += Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z);
          let tx = next.x - prev.x;
          let tz = next.z - prev.z;
          const len = Math.hypot(tx, tz) || 1;
          tx /= len;
          tz /= len;
          // Perpendicular horizontal side vector
          const sx = -tz;
          const sz = tx;
          const w = p.w;
          const v = dist * 0.22;
          positions.push(
            p.x - sx * w, p.y, p.z - sz * w,
            p.x, p.y + (p.crown || 0), p.z,
            p.x + sx * w, p.y, p.z + sz * w
          );
          uvs.push(0, v, 0.5, v, 1, v);
          if (i < pts.length - 1) {
            const r0 = i * 3;
            const r1 = (i + 1) * 3;
            indices.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
            indices.push(r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, mat);
        level.scene.add(mesh);
        return mesh;
      };

      const segsX = 6;
      // Helper: parabolic waterfall sheet between top lip and landing pool
      const buildFallSheet = (top, bot, topW, botW, archOut) => {
        const segsY = 12;
        const positions = [];
        const uvs = [];
        const indices = [];
        let dx = bot.x - top.x;
        let dz = bot.z - top.z;
        const hLen = Math.hypot(dx, dz) || 1;
        dx /= hLen;
        dz /= hLen;
        const sx = -dz;
        const sz = dx;

        for (let iy = 0; iy <= segsY; iy++) {
          const v = iy / segsY;
          // Parabolic trajectory: water shoots gently forward then accelerates downward
          const hFrac = Math.pow(v, 0.72);
          const yFrac = v * v * 0.72 + v * 0.28;
          const cx = THREE.MathUtils.lerp(top.x, bot.x, hFrac) + dx * Math.sin(v * Math.PI) * archOut;
          const cz = THREE.MathUtils.lerp(top.z, bot.z, hFrac) + dz * Math.sin(v * Math.PI) * archOut;
          const cy = THREE.MathUtils.lerp(top.y, bot.y, yFrac);
          const halfW = THREE.MathUtils.lerp(topW, botW, v);

          for (let ix = 0; ix <= segsX; ix++) {
            const u = ix / segsX;
            const side = (u - 0.5) * 2;
            const bulge = (1 - side * side) * 0.16;
            positions.push(
              cx + sx * side * halfW + dx * bulge,
              cy,
              cz + sz * side * halfW + dz * bulge
            );
            uvs.push(u, v);
          }
        }
        const stride = segsX + 1;
        for (let iy = 0; iy < segsY; iy++) {
          for (let ix = 0; ix < segsX; ix++) {
            const a = iy * stride + ix;
            const b = (iy + 1) * stride + ix;
            const c = a + 1;
            const d = b + 1;
            indices.push(a, b, c, c, b, d);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, fallMat);
        level.scene.add(mesh);
        return mesh;
      };

      const [px,pz] = spec.plunge;
      const poolY = level.world.getWaterLevel(px,pz);
      const footY = poolY ?? level.world.getGrottoGroundHeight(px,pz);
      if (footY===null || spec.source.length<2) return;
      const upperPts = [];
      for (const [x,z,w] of spec.source) {
        const ground = level.world.getGrottoGroundHeight(x,z);
        if (ground===null) return;
        upperPts.push({x,y:ground+.18,z,w,crown:.05});
      }
      const spring = buildRibbon(upperPts, creekMat);
      this._reserveFlow([spring],upperPts[0],upperPts[upperPts.length-1]);

      const [lx,lz] = spec.lip;
      const upperLip = new V(lx,upperPts[upperPts.length-1].y-.1,lz);
      const midPool = new V(...spec.landing), mainLip = new V(...spec.spill);
      const plungePos = new V(px,footY,pz);

      const [a0,a1,b0,b1] = spec.widths;
      const upper = buildFallSheet(upperLip,midPool,a0,a1,spec.arches[0]);
      const lower = buildFallSheet(mainLip,plungePos,b0,b1,spec.arches[1]);
      // Join the actual edge rows, including the curved front of each lip.
      const ledge = new THREE.BufferGeometry();
      const a = upper.geometry.attributes.position, b = lower.geometry.attributes.position;
      const row = segsX+1;
      const strip = [], uv = [], faces = [];
      for (let i=0;i<row;i++) {
        const j = a.count-row+i;
        strip.push(a.getX(j),a.getY(j),a.getZ(j),b.getX(i),b.getY(i),b.getZ(i));
        uv.push(i/(row-1),0,i/(row-1),1);
        const k = 2*i;
        if (i+1<row) faces.push(k,k+1,k+2,k+2,k+1,k+3);
      }
      ledge.setAttribute('position',new THREE.Float32BufferAttribute(strip,3));
      ledge.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      ledge.setIndex(faces);
      const shelf = new THREE.Mesh(ledge,creekMat);
      level.scene.add(shelf);
      level.world.graph.registerWaterSurface(spring.geometry);
      level.world.graph.registerWaterSurface(shelf.geometry);
      const sheets = [upper,shelf,lower];

      this._reserveFlow(sheets,upperLip,plungePos);

      // The terrain builder supplies the pool and its shoreline.
      if (poolY === null) return;

      // Animated white foam splash rings pulsing outward where the waterfall hits the plunge pool
      const rippleGeo = new THREE.RingGeometry(0.45, 0.72, 20);
      for (let i = 0; i < 3; i++) {
        const rMat = new THREE.MeshBasicMaterial({
          color: 0xf4fbff,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(rippleGeo, rMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(plungePos.x, plungePos.y + 0.04, plungePos.z);
        level.scene.add(ring);
        level.waterfallRipples.push({ mesh: ring, offset: i / 3 });
      }

      // 4. Drifting translucent waterfall mist puffs at the mid-ledge and main plunge pool
      const mistGeo = new THREE.DodecahedronGeometry(0.42, 1);
      for (let i = 0; i < 8; i++) {
        const isMid = i < 3;
        const origin = isMid
          ? new V(midPool.x - 0.3, midPool.y + 0.15, midPool.z + 0.3)
          : new V(plungePos.x - 0.35 + (i % 3 - 1) * 0.5, plungePos.y + 0.25, plungePos.z + 0.35);
        const mMat = new THREE.MeshBasicMaterial({
          color: 0xeef8ff,
          transparent: true,
          opacity: 0.25,
          depthWrite: false,
        });
        const puff = new THREE.Mesh(mistGeo, mMat);
        puff.position.copy(origin);
        level.scene.add(puff);
        level.waterfallMist.push({
          mesh: puff,
          origin,
          offset: i / 8,
          speed: isMid ? 0.42 : 0.32 + (i % 3) * 0.05,
          rise: isMid ? 1.5 : 2.2,
          driftX: -0.75,
          driftZ: 0.62,
          baseScale: isMid ? 0.75 : 1.05,
        });
      }
    }
  }
  QA.Landforms = Landforms;
})(window.QuietAscent);

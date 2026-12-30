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
      this.brook = this.addWaterway({
        id: 'stillwater', points: plan.creek, waterLevel: 0,
        outerWidth: 16, bounds: {minX:-55,maxX:48,minZ:-20,maxZ:38},
      });
      plan.trails.forEach((points,i) => this.addEdge({
        id: 'trace-'+i, waypoints: points.map(([x,z,w]) => [x,z,this.getGroundHeight(x,z),w]),
      }));
    }

    computeTerrainBounds() { return {minX:-103,maxX:103,minZ:-106,maxZ:112}; }

    signedDistanceToPlayable(x,z) {
      return Math.hypot(x * 1.18,z-3) - 95 + 2*Math.sin(x*.21+z*.09) + 2*Math.cos(z*.25);
    }

    shore(x,z) {
      const lake = Math.hypot((x+29)*1.04,(z-12)*.91) - 12 + Math.sin(z*.42+x*.19);
      const plunge = Math.hypot((x-26)*.88,z+13)-5.2 + 3*Math.max(0,-z-17);
      const channel = Math.abs(x-26-1.3*Math.sin(z*.45)) - 2.1 + Math.max(0,-13-z,z)*1.5;
      const stream = Math.min(channel,this._distanceToPolyline(this.brook.points,x,z)-2.6-.65*Math.sin(x*.48));
      return Math.min(lake,plunge,stream);
    }

    getGroundHeight(x,z) {
      const smooth = THREE.MathUtils.smoothstep;
      const hill = (cx,cz,w,d) => Math.exp(-(((x-cx)/w)**2 + ((z-cz)/d)**2));
      const roll = .44*Math.sin(.23*x+.1*z) + .33*Math.cos(.28*z-.11*x) + .13*Math.sin(.53*x+.4*z);
      let y = 1.42 + roll + 4*hill(-12,23,6,10) + 6*hill(23,23,8,7)
        + 5*hill(-39,-14,7,10) + 7*hill(32,-19,8,10) + 3*hill(10,35,5,8);
      // Two glacial scarps. Each widens into walkable shoulders at a different longitude.
      const north = -z + 1.6*Math.sin(x*.24) + .9*Math.cos(x*.39);
      const lower = smooth(Math.abs(x+3),5,21);
      const upper = smooth(Math.abs(x-4),6,24);
      y += 6*smooth(-z,2,30) + 5*smooth(north,19-12*lower,21.6+6*lower)
        + 7.6*smooth(north,30-10*upper,33.4+11*upper);
      y += 1.3*hill(-16,-15,6,7) + 2*hill(19,-32,6,9);
      // Wooded spurs screen the adjoining hollows. Their low saddles allow
      // lateral crossings between the lake, ravine and outer forest.
      y += 12*hill(-15,48,6,18) + 10*hill(15,53,6,13)
        + 10*hill(-39,32,7,8) + 12*hill(38,34,6,13)
        + 11*hill(-53,1,7,11) + 13*hill(-28,-21,6,13)
        + 14*hill(12,-10,6,13) + 15*hill(39,-9,6,17)
        + 9*hill(-29,-48,8,9) + 10*hill(32,-52,7,12);

      // The spring runs over two benches of bedrock. The lip drops away
      // ahead of each sheet, leaving space for spray behind the lower fall.
      const bank = Math.abs(x-26);
      const ledge = 1 + 7*smooth(-z,17.5,20) + 8*smooth(-z,22.5,27)
        + .32*Math.max(0,-z-27) + 2*smooth(bank,2.3,6);
      const gorge = (1-smooth(bank,4,10))*smooth(-z,11,18)*(1-smooth(-z,36,43));
      y = THREE.MathUtils.lerp(y,ledge,gorge);
      const shore = this.shore(x,z);
      y = THREE.MathUtils.lerp(-.48+.06*roll,y,smooth(shore,-1.7,4.6));
      // A broken west bank and a longer eastern ramp meet at the spring.
      // Keep the middle bench continuous beneath the spray.
      const ramp = smooth(-z,10,32);
      const shelf = x<26 ? 1.1 + 16*ramp : 1.2 + 18*smooth(-z,8,34);
      const weight = smooth(bank,4,6.6)*(1-smooth(bank,8,12))
        * smooth(-z,4,11)*(1-smooth(-z,31,38));
      y = THREE.MathUtils.lerp(y,shelf,weight);
      // Fractured upper bluff. Each seam tapers independently toward the
      // flanks, where a longer route winds up around the exposed rock.
      const fracture = 1.6*Math.sin(.29*x) + .9*Math.sin(.41*x+.13*z);
      const seam = -z + fracture * (.12+.88*smooth(Math.abs(x),2,8));
      const flank = smooth(Math.abs(x),12,32);
      y += 1.72*smooth(seam,43-5*flank,44+5*flank)
        + 1.72*smooth(seam,50-6*flank,51+4*flank)
        + 1.72*smooth(seam,57-4*flank,58+5*flank)
        + 3.9*smooth(-z,58,67)*smooth(Math.abs(x),7,18);
      y += 4.3*hill(-9,-51,4,6) + 5*hill(11,-56,4,7);
      // A little bedrock island shelters the far inlet.
      y += 2.25*hill(-30,12,4.7,3.9);
      y = THREE.MathUtils.lerp(2.8,y,smooth(Math.hypot(x,z-84),7,16));
      y = THREE.MathUtils.lerp(y,30,smooth(-z,58,64)*(1-smooth(Math.abs(x),7,18)));
      y -= 1.8*hill(-2,-33,6,2.8);
      // The bluff faces the trailhead. Its broken lip ends in walkable
      // shoulders, leaving a low traverse between the cliff and creek.
      const lip = 19 + 1.6*Math.sin(x*.33) + .55*Math.sin(x*.87);
      const face = 1.6 + 6*smooth(-z,4,37) + 12.5*smooth(-z,lip,lip+3.4) + roll*.55;
      const blend = smooth(-z,4,10)*(1-smooth(-z,35,42))
        * (1-smooth(Math.abs(x),9,17));
      y = THREE.MathUtils.lerp(y,face,blend);
      const rim = this.signedDistanceToPlayable(x,z);
      return y + (16+3*Math.sin(x*.14+z*.11))*smooth(rim,-2,6);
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

    build(level) {
      const ground = (x,z) => new V(x,level.world.getGrottoGroundHeight(x,z),z);
      level.crossings = [];
      level._addCampsiteFurnishings({
        id:0, name:'Stillwater Trailhead', pos:ground(0,84), spawnPos:ground(0,84),
        tentOffset:new V(-4,0,2), fireOffset:new V(4,0,1), triggerRadius:5,
      });
      level._addTrailheadArchway({x:0,y:2.8,z:83});
      level._addCampsiteFurnishings({
        id:1, name:'Heron Bluff', pos:ground(0,-68), spawnPos:ground(0,-66),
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
      this._cascade(level,this.plan.falls);
      for (const [x,z,r,y] of this.plan.rocks) level._addOutcrop(new V(x,Math.max(y,ground(x,z).y+.42),z),r);
      for (const [x,z,r,top] of [
        [19,-11,1.9,2.5],[18,-15,2.1,4.45],[19,-18.7,1.9,6.55],
        [34,-12,1.8,3.2],[34,-16,2.2,6.1],[34,-20,2,9.1],
        [23,-11,.8,.58],[27,-9.5,1.1,.42],
        [-5,-42,2.6,21.5],[6,-47,2.8,23.7],[-6,-53,2.4,25.5],
        [5,-59,2.6,28.1],[-12,-60,3.4,29.1],
      ]) {
        const groundY = ground(x,z).y;
        level._addOutcrop(new V(x,Math.max(top,groundY+.65),z),r);
      }
      level._addLogCrossing(new V(0,1.1,7),2.4,14,0);
      level._addLogCrossing(new V(21,1.65,1.2),1.65,11,.18);
      for (const [x,z] of [[-28,12],[-44,19],[17,12],[-19,-40],[8,-36]]) level._placeCairnAtTerrain(x,z,true);
      for (const [x,z] of [[-30,12],[-43,-8],[-39,-12],[-47,-14],[38,19],[18,-42]]) {
        this._placeBlossomTree(level,{id:'dogwood-'+x,x,z,scale:1.25,embed:.36,height:5,radius:.42});
      }
      for (const [x,z,tx,tz] of [[-43,17,-24,9],[4,-72,104,-249]]) {
        const pos = ground(x,z);
        const yaw = Math.atan2(tx-x,tz-z);
        level._addBench(pos,yaw-Math.PI/2);
        level.interactables.push({id:'seat-'+x,type:'bench',position:pos,seatPos:pos.clone(),
          seatYaw:yaw,lookTarget:new V(tx,z<0?175:1,tz),radius:2.4,promptText:'Sit and rest',
          camPitch:z<0?-.45:.12,camDist:6,camFov:62});
      }
      for (const [x,z] of [[-42,-6],[37,16],[-24,30],[14,37],[-20,-29],[4,-36]]) {
        for (let i=0;i<5;i++) level._placeFlowerAt(x+Math.sin(i*4)*1.8,z+Math.cos(i*4)*1.8,
          i%2 ? 0xffcb58 : 0xff8292,.85);
      }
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

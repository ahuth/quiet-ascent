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

  class Landforms {
    constructor(plan) {
      this.plan = plan;
      this.cave = plan.cave;
      this.clearance = new ClearanceField();
    }

    static crossings(rows,rockBanks=false) {
      return rows.map(([x,z,r,depth,y,north=false]) => ({
        x,z,r,depth,y,north,rockBanks,axis:north ? new V(0,0,-1) : new V(1,0,0),
        anchor:new V(x,y+8,z),
      }));
    }

    terrain(graph, region) {
      if (region === 'canyons') {
        graph.addEdge({
          id: 'canyon_trail', kind: 'rocky', halfWidth: 2.1,
          waypoints: this.plan.canyon.trail.map(([x, s, y]) => [x, -s, y]),
        });
      }
      for (const [kind, spec] of this.plan[region]) {
        switch (kind) {
          case 'trail': graph.addEdge(spec); break;
          case 'clearing': graph.addNode(spec); break;
          case 'vista': graph.addVista(spec); break;
          case 'cut': graph.addCut(spec); break;
          default: throw new Error('Unknown terrain feature '+kind);
        }
      }
    }

    carveCave(graph) {
      const {id,offset,sections,approach,exit} = this.cave;
      const rows = sections.map(([x,...rest]) => [x+offset,...rest]);
      graph.addEdge({id,kind:'cave',waypoints:[
        ...approach,...rows.map(row=>row.slice(0,4)),...exit,
      ]});
      // Reserve each span separately so solid spurs can remain between bends.
      for (let i=1;i<rows.length;i++) {
        const corners = [];
        for (const [x,z,y,w,roof] of [rows[i-1],rows[i]]) {
          for (const side of [-w,w]) for (const height of [y,roof]) {
            corners.push(new V(x+side,height,z));
          }
        }
        this.clearance.reserve(corners);
      }
      return rows;
    }

    carveWater(world) {
      this.pools = this.plan.cascades.map(({pool}) => {
        const {id,center,inlet,radius,depth,bankHeight,waterLevel,wadeDepth} = pool;
        const [cx,cz] = center;
        const outerWidth = radius+1.1;
        const extent = outerWidth+1;
        return world.graph.addWaterway({
          id,points:[center,inlet],waterLevel,wadeDepth,innerWidth:radius,outerWidth,
          bedHeight:(x,z) => waterLevel-depth+bankHeight*
            THREE.MathUtils.smoothstep(Math.hypot(x-cx,z-cz),radius-1.6,radius-.2),
          bounds:{minX:cx-extent,maxX:cx+extent,minZ:cz-extent,maxZ:cz+extent},
        });
      });
      for (const channel of this.plan.waterways) world.graph.addWaterway(channel);
    }

    // Decorative vegetation has no author-supplied elevation. Platform
    // contacts, water and clearance all come from the finished landscape.
    plantSite(world,x,z,radius) {
      const surface = QA.Placement.surfaceAt(world,world.builder.platforms,x,z);
      if (!surface || this.clearance.blocksPlant(x,z,radius)) return null;
      const water = world.getWaterLevel(x,z);
      return water!==null && water>=surface.y ? null : surface.y;
    }

    steppingStones(level, name) {
      for (const [x,z,y,r,blossomAngle] of this.plan.stones[name]) {
        level._addRiverBoulder(new V(x,y,z),r,{blossomAngle});
      }
    }

    boardwalks(level, name) {
      for (const run of this.plan.boardwalks[name]) level._addBoardwalk(...run);
    }

    build(level) {
      this.plan.cascades.forEach((spec,i)=>this._cascade(level,spec,this.pools[i]));
      const stone = color => new THREE.MeshToonMaterial({color,gradientMap:level.textures?.toonRamp || null});
      const materials = {slate:stone(0x3b4858),moss:stone(0x52645a)};
      for (const [x,y,z,rx,ry,rz,type,yaw=x*.7,offset=0] of this.plan.rocks) {
        const base = y ?? level.world.getGrottoGroundHeight(x,z);
        if (base===null) continue;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1,0),materials[type]);
        rock.position.set(x,base+offset,z);
        rock.scale.set(rx,ry,rz);
        rock.rotation.set(.15*Math.sin(x),yaw,.12*Math.cos(z));
        rock.castShadow = rock.receiveShadow = true;
        if (this.clearance.fitRock(rock)) level.scene.add(rock);
      }
      this._buildSections(level);
    }

    _vec(arr) {
      return arr ? new V(arr[0], arr[1], arr[2]) : null;
    }

    _mountainPeak(level, key) {
      return key === 'woodland' ? level.world.woodlandMountain.summit : level.world.canyonMountain.summit;
    }

    _placeCairns(level, list) {
      for (const entry of list) {
        if (Array.isArray(entry)) {
          level._placeCairnAtTerrain(entry[0], entry[1], !!entry[2]);
        } else if (entry.edge) {
          level.builder.placeOnEdge(entry.edge, { t: entry.t, lateral: entry.lateral },
            (p) => level._placeCairnAtTerrain(p.x, p.z, !!entry.bird));
        } else if (entry.node) {
          level.builder.placeInNode(entry.node, { angle: entry.angle, rFrac: entry.rFrac },
            (p) => level._placeCairnAtTerrain(p.x, p.z, !!entry.bird));
        }
      }
    }

    _placeFlowers(level, list) {
      for (const entry of list) {
        if (Array.isArray(entry)) {
          level._placeFlowerAt(entry[0], entry[1], entry[2], entry[3]);
        } else if (entry.edge) {
          level.builder.placeOnEdge(entry.edge, { t: entry.t, lateral: entry.lateral },
            (p) => level._placeFlowerAt(p.x, p.z, entry.color, entry.scale));
        } else if (entry.node) {
          level.builder.placeInNode(entry.node, { angle: entry.angle, rFrac: entry.rFrac },
            (p) => level._placeFlowerAt(p.x, p.z, entry.color, entry.scale));
        }
      }
    }

    _placePlatforms(level, list) {
      for (const [x, y, z, w, h, d, rotY, style] of list) {
        level._addBoxPlatform(new V(x, y, z), w, h, d, rotY, style);
      }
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

    _placeBench(level, spec) {
      if (spec.node) {
        level.builder.placeInNode(spec.node, { angle: spec.angle, rFrac: spec.rFrac }, (p) => {
          level._addBench(p, spec.rotY);
          level.interactables.push({
            id: spec.id, type: 'bench', position: new V(p.x, p.y, p.z),
            seatPos: new V(p.x, p.y, p.z).add(this._vec(spec.seatOffset)),
            seatYaw: spec.seatYaw,
            lookTarget: new V(p.x, p.y, p.z).add(this._vec(spec.lookOffset)),
            camDist: spec.camDist, camFov: spec.camFov, camPitch: spec.camPitch,
            radius: spec.radius, promptText: spec.promptText,
          });
        });
        return;
      }
      const pos = this._vec(spec.pos);
      if (spec.faceMountain) {
        const peak = this._mountainPeak(level, spec.faceMountain);
        const yaw = Math.atan2(peak.x - pos.x, peak.z - pos.z);
        level._addBench(pos, yaw - Math.PI / 2);
        level.interactables.push({
          id: spec.id, type: 'bench', position: pos, radius: spec.radius,
          seatPos: pos.clone().add(new V(0.12 * Math.sin(yaw), 0, 0.12 * Math.cos(yaw))),
          seatYaw: yaw, lookTarget: peak,
          camDist: spec.camDist, camFov: spec.camFov, camPitch: spec.camPitch, boomPitch: spec.boomPitch,
          promptText: spec.promptText,
        });
        return;
      }
      level._addBench(pos, spec.rotY || 0);
      const lookTarget = spec.lookMountain
        ? this._mountainPeak(level, spec.lookMountain).clone().setY(spec.lookY)
        : this._vec(spec.lookTarget);
      const item = {
        id: spec.id, type: 'bench',
        position: spec.interactPos ? this._vec(spec.interactPos) : pos,
        seatPos: this._vec(spec.seatPos), seatYaw: spec.seatYaw,
        lookTarget, camDist: spec.camDist, camFov: spec.camFov, camPitch: spec.camPitch,
        radius: spec.radius, promptText: spec.promptText,
      };
      if (spec.boomPitch !== undefined) item.boomPitch = spec.boomPitch;
      level.interactables.push(item);
    }

    _placeTrailMap(level, spec) {
      const cfg = { ...spec, pos: this._vec(spec.pos) };
      level._addTrailMapBoard(cfg);
    }

    _placeCampsite(level, spec) {
      const tentMats = { warm: level.matTentWarm, teal: level.matTentTeal };
      const cfg = {
        id: spec.id, name: spec.name, elevationLabel: spec.elevationLabel,
        pos: this._vec(spec.pos),
        tentOffset: this._vec(spec.tentOffset),
        fireOffset: this._vec(spec.fireOffset),
        spawnPos: this._vec(spec.spawnPos),
        triggerRadius: spec.triggerRadius,
      };
      if (spec.tentRot !== undefined) cfg.tentRot = spec.tentRot;
      if (spec.tentMat) cfg.tentMat = tentMats[spec.tentMat];
      if (spec.lookMountain) cfg.lookTarget = this._mountainPeak(level, spec.lookMountain);
      level._addCampsiteFurnishings(cfg);
    }

    _buildSections(level) {
      const s = this.plan.sections;
      if (!s) return;

      // Base Camp
      const bc = s.baseCamp;
      level._addCabin(bc.cabin);
      level._addGearShed(bc.shed);
      this._placeTrailMap(level, bc.trailMap);
      level._addTrailheadArchway(bc.archway);
      level._addPennantLine(this._vec(bc.pennant.from), this._vec(bc.pennant.to), bc.pennant.postHeight);
      this._placeFlowers(level, bc.flowers);
      this._placeCampsite(level, bc.campsite);

      // Enclosed Woodland
      const ew = s.enclosedWoodland;
      this._placeCairns(level, ew.cairnsBefore);
      this._placePlatforms(level, ew.platforms);
      this._placeCairns(level, ew.cairnsAfter);
      this._placeFlowers(level, ew.flowers);

      // Rocky Creek
      this.steppingStones(level, s.rockyCreek.stones);
      this._placeCairns(level, s.rockyCreek.cairns);

      // Woodland Interior & Discovery Nook
      const wi = s.woodlandInterior;
      this._placeCairns(level, wi.cairns);
      this._placeFlowers(level, wi.flowers);
      this._placeBlossomTree(level, { ...wi.nook.blossomTree, node: wi.nook.node });
      this._placeBench(level, { ...wi.nook.bench, node: wi.nook.node });
      this._placeCairns(level, [{ ...wi.nook.cairn, node: wi.nook.node }]);
      this._placeFlowers(level, wi.nook.flowers.map(f => ({ ...f, node: wi.nook.node })));

      // Rocky Ascent
      const ra = s.rockyAscent;
      this.steppingStones(level, ra.approachStones);
      const [lx, ly, lz, lw, ll, la] = ra.logCrossing;
      level._addLogCrossing(new V(lx, ly, lz), lw, ll, la);
      this.steppingStones(level, ra.exitStones);
      this._placePlatforms(level, ra.platforms);
      this._placeCairns(level, ra.cairns);

      // Mountain Reveal / Woodland Camp
      const mr = s.mountainReveal;
      const t = mr.terrace;
      const terrace = level._addBoxPlatform(this._vec(t.pos), t.width, t.height, t.depth, t.rotY, t.style);
      level._addOverlookRailing(terrace, t.railing);
      this._placeBench(level, mr.bench);
      this._placeBlossomTree(level, mr.blossomTree);
      level._addPennantLine(this._vec(mr.pennant.from), this._vec(mr.pennant.to), mr.pennant.postHeight);
      this._placeCairns(level, mr.cairns);
      this._placeFlowers(level, mr.flowers);
      this._placeTrailMap(level, mr.trailMap);
      this._placeCampsite(level, mr.campsite);

      // Woodland 1 (Alder Fen, Limestone Hollow, Broken Stairs, Slate Camp)
      const w1 = s.woodlandOne;
      this._placeCairns(level, w1.entryCairns);
      this.boardwalks(level, w1.fenBoardwalks);
      const spur = this.plan.stones[w1.spurStones];
      for (const [i, [x, z, y, r]] of spur.entries()) {
        const rock = level._addRiverBoulder(new V(x, y, z), r, { slate: true });
        if (rock && w1.spurCairnIndices.includes(i)) {
          level._placeCairnOn(rock, { angle: i === 13 ? 0 : i === 0 ? Math.PI / 2 : Math.PI, rFrac: 0.72 });
        }
      }
      this._placeCairns(level, w1.midCairns);
      this._placeBench(level, w1.bench);
      this._placeFlowers(level, w1.flowers);
      this._placeCairns(level, w1.bankCairns);
      level._buildSlatePassage();
      this.boardwalks(level, w1.reedsBoardwalks);
      this._placeCairns(level, w1.postReedsCairns);
      level._buildBrokenStairs(w1.brokenStairs);
      this._placeCairns(level, w1.brokenStairs.exitCairns);
      this._placeTrailMap(level, w1.trailMap);
      this._placeCampsite(level, w1.campsite);

      // Woodland 2 (Crew Shelter, Crossings, Finch Bench, Canyon Rim Camp)
      const w2 = s.woodlandTwo;
      this._placeCairns(level, w2.cairns);
      QA.WoodlandTwo.build(level, w2, this);

      // Canyons (Outcrops, Cacti, Ranges, Sun Basin Bench, Sunward Camp)
      const cy = s.canyons;
      QA.Canyons.build(level, this.plan.canyon, cy, this);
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

    _cascade(level, spec, pool) {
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

      const [px,pz] = pool.points[1];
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

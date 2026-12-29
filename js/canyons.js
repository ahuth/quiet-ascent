// The survey follows the creek. The other line is the eroded cap of the
// western wall. Distances here increase northward, opposite world Z.
(function (QA) {
  const { smoothstep: smooth, lerp } = THREE.MathUtils;
  const V = THREE.Vector3;
  const trail = [
    [70,708,68],[70,720,67],[64,731,64],[64,752,64],[65,756,63.6],[68,761,62.5],
    [74,771,59],[72,780,55],[81,791,49],[77,800,46],[77,813,46],
    [71,822,46],[76,831,46],[76,842,49],[76,853,54],
    [82,862,54],[82,888,54],[77,897,55],[69,905,53],
    [72,916,52],[84,928,52],[82,938,53],[72,947,56],
    [69,956,59],[76,966,62],[74,978,65],[82,987,66],
    [95,987,66],[101,978,66],[101,970,66],
  ];
  const crossings = [[82,876,54],[26,892,70]].map(([x,s,y]) => ({
    x,z:-s,y,r:7,north:true,rockBanks:true,axis:new V(0,0,-1),anchor:new V(x,y+8,-s),
  }));

  function terrain(graph) {
    graph.addEdge({id:'canyon_trail', kind:'rocky', halfWidth:2.1,
      waypoints:trail.map(([x,s,y])=>[x,-s,y])});
    graph.addNode({id:'sunward',kind:'campsite',x:101,z:-970,y:66,radius:11});
    const previous = graph.finishHeight;
    graph.finishHeight = (x,z,h) => {
      const s = -z;
      if (s <= 712) return previous(x,z,h);
      // Sample a cross section of the wash independently of the nearest
      // segment, so the two sides of a hairpin never form a vertical seam.
      let i = 1;
      while (s > trail[i][1] && i < trail.length-4) i++;
      const [ax,a,ay] = trail[i-1], [bx,b,by] = trail[i];
      const t = Math.min(1,(s-a)/(b-a));
      const center = lerp(ax,bx,t), dx = x-center;
      let y = lerp(ay,by,t);
      if (s >= 831 && s <= 853) y = 46 + 8*smooth(s,848,853);
      const fold = Math.sin(s*.19+x*.09) + .48*Math.cos(s*.47-x*.31);
      const basin = smooth(s,894,912)*(1-smooth(s,935,950));
      const slot = smooth(s,818,831)*(1-smooth(s,850,859));
      const width = 6 + 8*basin - 2.6*slot + fold;
      const off = Math.abs(dx);
      y += smooth(off,2.5,7)*fold*.65;
      // A dry side gorge separates the broken rim from the creek. At two
      // bends the floor spreads underneath a fan of fallen sandstone.
      const split = smooth(s,748,774)*(1-smooth(s,958,986));
      const west = smooth(-dx,width,width+5);
      const east = smooth(dx,width,width+6);
      const mouth = smooth(s,742,754)*(1-smooth(s,980,998));
      y += (18+5*fold+5*slot)*(east+west*(1-mouth));
      y = lerp(y,27+fold*2,west*split);
      // The trail rounds a sandstone nose. A short, level spur tucked
      // behind it lets an explorer turn west and jump onto the rim.
      if (s>750 && s<774) {
        const spur = smooth(s,757,760)*(1-smooth(s,763,766))*
          smooth(x,57,59)*(1-smooth(x,62,65));
        y = lerp(y,63.8,spur);
        const nose = Math.hypot((x-59+.35*Math.sin(s))/4.4,(s-755)/4.5);
        y = lerp(y,70+.65*fold,1-smooth(nose,.38,1));
        const shoulder = Math.hypot((x-59)/5.2,(s-770)/6);
        y = lerp(y,73+fold,1-smooth(shoulder,.38,1));
      }
      // A fin shelters the alternating ledges in the slot.
      y += 34*smooth(s,826,833)*(1-smooth(s,850,858))*
        smooth(x,64,69)*(1-smooth(x,70,73));
      // The rim bends west twice. A broken sandstone divide hides the
      // wash except at the ford, the two fans and a notch above the hook.
      y += (38+7*fold)*smooth(18-x,3,14)*split;
      const spine = 54 + 5*Math.sin((s-770)*.081) + 1.4*fold;
      const band = (a,b) => smooth(s,a-5,a)*(1-smooth(s,b,b+5));
      const divide = band(778,793) + band(807,816) + band(836,862)
        + band(884,929);
      const face = 1-smooth(Math.abs(x-spine),2,7);
      y = lerp(y,80 + 6*fold + 3*Math.sin(s*.34),face*divide);
      const mesa = smooth(s,777,796)*(1-smooth(s,908,933));
      y += mesa*smooth(dx,10,19)*(1-smooth(dx,23,29))*
        (7+6*Math.cos(.21*s)+4*Math.sin(.33*s+x*.27));
      if (s > 793 && s < 820) {
        // The western bank keeps the ford above the side gorge.
        const bank = smooth(s,793,797)*(1-smooth(s,815,820))*
          smooth(x,64,69)*(1-smooth(x,71,73));
        y = lerp(y,Math.max(y,47.2+.35*fold),bank);
        const creek = Math.abs(s-806-.12*(x-77));
        y = lerp(y,45.15+.08*fold,(1-smooth(creek,4,7))*(1-smooth(off,6,10)));
      }
      // Scour all the way across the trail. Solid lips give the player a
      // precise last step and a clamber target independent of mesh resolution.
      y -= 17*(1-smooth(Math.abs(s-742),5,8));
      // Let the bank cover the back of the landing across its full width.
      // A shallow, uneven apron keeps the steep cut hidden below the cap.
      if (s>746.5 && s<755) {
        const apron = smooth(s,746.5,747.5)*(1-smooth(s,752,755))*
          (1-smooth(Math.abs(x-64),6.5,8.5));
        const rise = smooth(s+.32*fold,748.5,750.5);
        y = lerp(y,63.68+.46*rise,apron);
      }
      y -= 25*(1-smooth(Math.abs(s-876),7,10));
      // Open the skyline to the south beyond the last switchback.
      const shelf = smooth(s,950,965)*smooth(x,84,96);
      y = lerp(y,66,shelf);
      y = lerp(y,66,smooth(s,973,984)*smooth(x,76,84));
      y = lerp(y,66,smooth(s,973,986)*smooth(x,59,69));
      y = lerp(y,38+3*fold,smooth(x,92,100)*(1-smooth(s,940,963)));
      // A sandy turnout on the outside of the basin bend. The two
      // channels beyond the bench split around a stepped promontory.
      if (x>84 && s>885 && s<967) {
        const d = x-88;
        const opening = 1-smooth(Math.abs(s-926),6+.52*d,12+.52*d);
        const fork = Math.abs(Math.abs(s-926+2*fold)-Math.max(0,d-13)*.44);
        const beds = 9 + 13*smooth(fork,3,6) + 12*smooth(fork,8,12) + 2*fold;
        const edge = graph.computeTerrainBounds().maxX-x;
        const gorge = lerp(6,beds,smooth(edge,0,14));
        y = lerp(y,lerp(52,gorge,smooth(d,3,10)),smooth(x,84,87)*opening);
      }
      // Extend the southern fork under the summit sightline.
      if (x>92) {
        const distance = Math.abs(s-926+.48*(x-88));
        const notch = smooth(x,92,105)*(1-smooth(distance,9,23));
        y = lerp(y,Math.min(y,13+3*fold),notch);
      }
      // The upper plateau still overlooks the western forks.
      if (x < 45 && s > 866) {
        const d = 45-x;
        const bend = 940 + 7*Math.sin(d*.09);
        const fork = Math.max(0,d-27)*.51;
        const bank = Math.abs(Math.abs(s-bend)-fork) + 1.4*fold;
        const shelf = 12 + 16*smooth(bank,5,9) + 15*smooth(bank,12,17)
          + 9*smooth(bank,22,26) + 2*fold;
        const opening = smooth(d,0,12)*smooth(s,866,900)*(1-smooth(s,999,1015));
        // Dip below the distant mesas before the perimeter ridge rises.
        const edge = x-graph.computeTerrainBounds().minX;
        y = lerp(y,lerp(6,shelf,smooth(edge,0,22)),opening);
      }
      return s < 725 ? lerp(previous(x,z,h),y,smooth(s,712,725)) : y;
    };
    graph.addWaterway({id:'willow_creek',points:[[70,-805.16],[89,-807.44]],
      waterLevel:45.62,bedY:45.15,wadeDepth:.55,innerWidth:4,outerWidth:7,
      bounds:{minX:70,maxX:89,minZ:-815,maxZ:-797}});
  }

  const sand = new THREE.Color(0xeeb775), clay = new THREE.Color(0xc77850);
  const shade = new THREE.Color(0x874634), sun = new THREE.Color(0xf5ce8c);
  // Linear values keep the packed earth distinct under bright evening light.
  const dirt = new THREE.Color(.16,.066,.033), dust = new THREE.Color(.39,.19,.085);
  const rock = new THREE.Color();
  // Paint into the ground and step tops themselves, including the bend
  // visible from the far side of the jump. Leave the rim unmarked.
  function tread(col,x,z,distance) {
    const wear = .5+.5*Math.sin(x*1.3+z*.8)*Math.cos(z*1.7);
    // Keep a broad, continuous core across the bend and feather the dusty edges.
    const width = 1.04+.12*wear+.06*Math.sin(z*2.1);
    const strength = smooth(-z,746,749)*(1-smooth(-z,795,801));
    const track = strength*(1-smooth(distance,.56,width));
    col.lerp(dust,track).lerp(dirt,track*(.64+.3*wear));
  }
  function tint(col,x,y,z,slope,distance) {
    const strata = .5+.5*Math.sin(y*1.54+.6*Math.sin(x*.18+z*.08));
    rock.lerpColors(clay,shade,smooth(slope,.48,2.4)*.7+.22*strata);
    rock.lerp(sand,(1-smooth(slope,.15,1))*(.38+.17*Math.cos(x*.5+z*.13)));
    rock.lerp(sun,(1-smooth(distance,.35,1))*.84);
    // Warm the sand before painting the tread. Fade back to the original
    // sandstone on steeper faces so the canyon walls keep their rose light.
    const floor = 1-smooth(slope,.55,1.2);
    rock.r *= 1-.44*floor;
    rock.g *= 1-.56*floor;
    rock.b *= 1-.68*floor;
    if (slope<1.2) tread(rock,x,z,distance);
    col.lerp(rock,smooth(-z,710,743));
  }

  // [center X, south edge, north edge, elevation, width]. The longer gaps
  // allow room to run out a landing before lining up the next takeoff.
  const rim = [
    [54.5,759,765,65.8,6],[50,767,774,68.5,8],[41,777,790,70,12],
    [38,799.3,812,70,9],[41,821.5,832,70,11],[52,823,831,70,12],
    [41,832,843,70,3.6],[34,842,845,70,17],[27,845,856,70,3.2],
    [26,855,864,70,9],[26,873.5,885,70,9],[26,899,910,70,10],
    [30,919.5,934,70,16],[40,933,945,70,13],[55,936,948,70,19],
    [60,951,959,68,8],[64,963,972,66,8],[68,974,982,65,8],
  ];
  const fans = [
    [[60,826,64,4],[64,826,58,4],[68,826,52,4]],
    [[67,942,65,5],[72,942,60,5]],
  ];

  // Place stepped sandstone mesas beyond the playable terrain. Recess
  // the upper beds and fade successive ranges into the dusty horizon.
  function buildRanges(world,scene,side) {
    const bounds = world.graph.computeTerrainBounds();
    const edge = side<0 ? bounds.minX : bounds.maxX;
    const positions=[], colors=[], indices=[];
    const haze = new THREE.Color(0x9986a1);
    const beds = [0x964b41,0xbb6852,0xca805b,0xa65746,0xe1a477].map(c=>new THREE.Color(c));
    for (let row=0;row<3;row++) {
      for (let i=-4;i<=4;i++) {
        const phase=7*row+3.8*i+(side>0 ? 1.7 : 0);
        const x=edge+side*(63+100*row-16*Math.sin(phase));
        const z=-940+(55+row*22)*(i+.38*Math.cos(phase));
        const peak=world.canyonMountain.summit;
        if (Math.hypot(x-peak.x,z-peak.z)<190) continue;
        const top=64+row*27+17*Math.sin(phase+1)+10*Math.cos(i*2);
        const width=23+10*Math.cos(phase);
        const sides=12;
        let last;
        for (const [height,radius,bed] of [[-36,1.55,0],[top-34,1,1],[top-31,.85,2],
          [top-12,.8,3],[top-10,.67,2],[top,.64,4],[top,0,4]]) {
          const start=positions.length/3;
          const color=beds[bed].clone().lerp(haze,.25+.25*row);
          for (let j=0;j<sides;j++) {
            const a=j*2*Math.PI/sides;
            const r=width*radius*(1+.13*Math.sin(3*a+phase)+.09*Math.cos(5*a));
            positions.push(x+r*Math.cos(a),height,z+r*Math.sin(a)*1.45);
            colors.push(color.r,color.g,color.b);
            if (last!==undefined) {
              const k=(j+1)%sides;
              indices.push(last+j,start+j,last+k,last+k,start+j,start+k);
            }
          }
          last=start;
        }
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.setIndex(indices);
    const faces=geo.toNonIndexed();
    faces.computeVertexNormals();
    scene.add(new THREE.Mesh(faces,new THREE.MeshToonMaterial({vertexColors:true})));
  }

  function build(level) {
    const {scene,world,builder} = level;
    const paint = color => new THREE.MeshToonMaterial({color,gradientMap:level.textures?.toonRampSoft || null});
    const layers = [0xe4a46e,0xb76042,0xcc8051,0x964b39,0xc16e48,0xe09862].map(paint);
    function mesh(parent,geo,mat,x,y,z) {
      const m = new THREE.Mesh(geo,mat);
      m.position.set(x,y,z);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    }
    const weathered = paint(0xb37655);
    const trailCap = new THREE.MeshToonMaterial({vertexColors:true,gradientMap:level.textures?.toonRampSoft || null});
    function outcrop(x,start,end,topY,w,joinsTrail=false) {
      const d = end-start, z = -(start+end)/2;
      return builder.mountExtruded(height => {
        const group = new THREE.Group();
        let depth = 0;
        for (let k=0; depth<height; k++) {
          const thick = Math.min(height-depth,k ? 1.8+1.3*(1+Math.sin(k*7+x)) : .46);
          const worn = !k && start>=746 && end<790 && x>=64;
          const geo = new THREE.BoxGeometry(w,thick,d,worn ? 12 : 4,1,worn ? 8 : 4);
          const p = geo.attributes.position;
          // Chip the corners and recess soft seams beneath the harder cap.
          for (let j=0;j<p.count;j++) {
            const a=p.getX(j), b=p.getZ(j);
            const corner = Math.pow(Math.abs(4*a*b/(w*d)),3);
            const seam = .16+.13*Math.sin(x+k+b+a);
            const taper = Math.min(1,depth/15);
            const cut = .5*corner + (k ? seam : 0) -
              taper*(.68+.48*Math.cos(.65*a+.43*b+x));
            p.setXYZ(j,a-Math.sign(a)*cut,p.getY(j),b-Math.sign(b)*cut);
          }
          geo.computeVertexNormals();
          let material = layers[k ? 1+(k-1)%5 : 0];
          if (!k && start<790 && x<60) material = weathered;
          if (worn) {
            const colors = [];
            for (let j=0;j<p.count;j++) {
              const px=x+p.getX(j), pz=z+p.getZ(j);
              const color = new THREE.Color(0xe4a46e);
              if (p.getY(j)>0) {
                const spine = world.graph.sampleSpine(px,pz);
                if (joinsTrail) tint(color,px,topY,pz,0,spine.dist/spine.width);
                else tread(color,px,pz,spine.dist/spine.width);
              }
              colors.push(color.r,color.g,color.b);
            }
            geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
            material = joinsTrail ? world.meadow.material : trailCap;
          }
          const m = mesh(group,geo,material,0,-depth-thick/2,0);
          level.cameraOccluders.push(m);
          depth += thick;
        }
        return group;
      },{type:'box',x,z,topY,halfW:w/2,halfD:d/2,surface:'stone'});
    }
    outcrop(64,733,737.5,64,12);
    outcrop(64,746.5,751,64,12,true);
    for (const shelf of rim) outcrop(...shelf);
    for (const fan of fans) for (const [x,s,y,w] of fan) outcrop(x,s-2.6,s+2.6,y,w);
    // Steps cut into the descent, then a shallow ford with a dry line.
    for (const [x,s,y,w,d] of [
      [74,773,59,6,4],[73,778,56.9,5,4],[74,782,55,5,4],
      [76,801,46.35,3.4,2.8],[79,805,46.65,2.6,2.7],[76,809,46.25,3,2.4],
      [74,833,48.4,4,4],[78,838,50.9,4.2,4],[74,843,53.4,4,4],
      [77,850,54,5,9],[79,890,56.5,5,4],
    ]) outcrop(x,s-d/2,s+d/2,y,w);
    outcrop(82,865,869,54,10);
    outcrop(82,883,887,54,10);
    for (const [x,s] of [[66,726],[68,757],[70,768],[79,792],[73,818],[83,860],[76,902],[81,939],[78,969]]) {
      level._placeCairnAtTerrain(x,-s,false);
    }

    const ground = (x,s) => world.getGrottoGroundHeight(x,-s);
    const sage = paint(0x618858), gold = paint(0xd9a240), bloom = paint(0xe75542);
    function cactus(x,s,y,size) {
      const stem = (dx,dy,h,r,angle=0) => {
        const m = mesh(scene,new THREE.CylinderGeometry(r*size,r*size,h*size,7),
          sage,x+dx*size,y+dy*size,-s);
        m.rotation.z = angle;
      };
      stem(0,.8,1.9,.16);
      for (const side of [-1,1]) {
        const h = .73+.24*side;
        stem(side*.22,h,.54,.11,Math.PI/2);
        stem(side*.43,h+.23,.63,.11);
      }
      mesh(scene,new THREE.DodecahedronGeometry(.13*size),bloom,x,y+1.78*size,-s);
    }
    for (const [x,s] of [[68,730],[71,759],[78,774],[81,797],[71,815],[86,859],
      [73,898],[66,915],[82,920],[89,930],[77,949],[96,982],[106,975]]) {
      cactus(x,s,ground(x,s),.65+.38*(1+Math.sin(s)));
    }
    for (const [x,s,y] of [[36,782,70],[54,829,70],[22,904,70],[35,925,70],[62,938,70]]) cactus(x,s,y,.92);
    for (let i=0;i<80;i++) {
      const [cx,s] = trail[2+i%23];
      const x = cx+Math.sin(i*13)*(4+i%6), n=s+5*Math.cos(i*1.9);
      const y = ground(x,n);
      if (y<41 || world.distanceToTrail(x,-n)<2.45 || world.getTerrainGradient(x,-n).slope>.75) continue;
      for (let j=-1;j<=1;j++) {
        const blade = mesh(scene,new THREE.ConeGeometry(.13,.65+.2*Math.cos(i+j),4),
          i%3 ? gold : sage,x+j*.13,y+.18,-n);
        blade.rotation.z = -j*.55;
      }
    }
    buildRanges(world,scene,-1);
    buildRanges(world,scene,1);
    const bench = new V(88,52,-926);
    const peak = world.canyonMountain.summit;
    const yaw = Math.atan2(peak.x-bench.x,peak.z-bench.z);
    level._addBench(bench,yaw-Math.PI/2);
    level.interactables.push({
      id:'sun-basin-bench', type:'bench', position:bench, radius:2.4,
      seatPos:bench.clone().add(new V(.12*Math.sin(yaw),0,.12*Math.cos(yaw))), seatYaw:yaw,
      lookTarget:peak, camDist:6.6, camFov:68, camPitch:-.46, boomPitch:.35,
      promptText:'Sit on Bench',
    });
    world.spawnBird(new V(60,70.2,-939));
    level._addTrailMapBoard({id:'trail-map-sunward',pos:new V(106,66,-973),rotY:-1.4,
      locationTag:'SUNWARD CAMP',elevTag:'CANYONS'});
    level._addCampsiteFurnishings({id:4,name:'Sunward Camp',elevationLabel:'Beyond the Canyons',
      pos:new V(101,66,-970),spawnPos:new V(100,66.08,-974),triggerRadius:7,lookTarget:peak,
      tentOffset:new V(-4,0,0),tentRot:1.3,tentMat:level.matTentTeal,fireOffset:new V(1,0,1)});
  }
  QA.Canyons = {terrain,build,tint,crossings};
})(window.QuietAscent);

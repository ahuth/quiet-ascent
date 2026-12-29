// Distances are in world units. The same lip positions drive terrain, rigging and recovery.
(function (QA) {
  const { smoothstep: smooth, lerp } = THREE.MathUtils;
  const V = THREE.Vector3;
  const crossings = [
    [68, -481, 5, 14, 40], [91, -454, 5.5, 17, 40], [109, -487, 6, 19, 40, true],
    [88, -530, 15, 27, 40, true],
  ].map(([x,z,r,depth,y,north=false]) => ({
    x,z,r,depth,y,north, axis: north ? new V(0,0,-1) : new V(1,0,0),
    anchor: new V(x,y+8,z),
  }));

  const ravine = crossings.find(c => c.z === -530);
  ravine.rings = [-9,9].map(offset => ravine.anchor.clone().addScaledVector(ravine.axis,offset));

  function terrain(graph) {
    const trail = (id,halfWidth,waypoints,kind='dirt') => graph.addEdge({id,halfWidth,waypoints,kind});
    trail('cedar_rise', 2.8, [[19,-433,27],[22,-447,29],[9,-463,32],[9,-474,33],
      [-12,-485,35],[0,-501,39],[0,-515,40],[0,-522,40]]);
    trail('crew_path',1.65,[
      [0,-515,40],[12,-514,40],[24,-508,41],[31,-497,43],[27,-486,43],
      [35,-476,42],[43,-478,41],[49,-481,40],[79,-481,40],[82,-469,40],
      [78,-460,40],[82,-454,40],[102,-454,40],[109,-465,40],[109,-499,40],
      [98,-503,40],[88,-509,40],[88,-512,40],[88,-515,40]]);
    trail('far_bank',2,[[88,-545,40],[88,-550,40],[68,-549,40],[49,-544,40],
      [34,-554,40],[15,-546,40],[0,-545,40]]);
    trail('high_wood',2.6,[[0,-538,40],[0,-545,40],[-15,-560,42],[-15,-572,44],
      [5,-585,48],[12,-600,51],[18,-612,52],[17,-622,53],[12,-634,54],[-6,-651,57],[-6,-661,58],
      [14,-680,62],[34,-688,65],[49,-708,68],[70,-708,68]],'rocky');
    trail('finch_spur',1.45,[[5,-585,48],[21,-581,49],[32,-584,50]],'rocky');
    graph.addNode({id:'canyon_rim',kind:'campsite',x:70,z:-708,y:68,radius:11});
    // Open northwards, keeping the wooded divide above the far bank.
    graph.addVista({
      benchId:'finch-bench', lipX:33, lipY:50, z:-584, halfWidth:8,
      north:2.35, south:.105, floor:9, feather:3.5,
    });
    // The ravine profile below already defines the bed.
    graph.addWaterway({id:'woodland_rapids',points:[[-40,-530],[128,-530]],
      waterLevel:15.2,innerWidth:8,outerWidth:15,
      bounds:{minX:-200,maxX:200,minZ:-546,maxZ:-514}});
    graph.finishHeight = (x,z,h) => {
      if (z > -441) return h;
      const bank = Math.abs(z+530);
      const shelter = Math.max(Math.abs(x-49)-3,Math.abs(z+484)-2.3);
      if (shelter < 2) h = lerp(40,h,smooth(shelter,0,2));
      const overlook = Math.hypot(x-30,z+584);
      if (overlook < 6) h = lerp(50,h,smooth(overlook,3.6,6));
      // Fold the approach behind a wooded divide, leaving the worn path open.
      h += 11 * (1-smooth(Math.hypot((x-43)/10,(z+502)/14),.15,1));
      // Low rock steps follow the contours of the climbs.
      for (const [cx,cz] of [[9,-468],[-15,-565],[-6,-656]]) {
        if (Math.abs(z-cz)>5) continue;
        h += (1-smooth(Math.abs(x-cx),2,6)) *
          (1.45*smooth(cz-z,-1.3,-.5) - 1.45*smooth(cz-z,.5,5));
      }
      const lip = 9 + (ravine.r-9)*smooth(x,62,82);
      // Cut through both enclosing walls. The river remains well below the crossing.
      if (bank < lip) return lerp(13 + Math.sin(x*.5),40,smooth(bank,lip-1.8,lip));
      for (const c of crossings) {
        if (c.z === -530) continue;
        const along = Math.abs(c.north ? z-c.z : x-c.x);
        const across = Math.abs(c.north ? x-c.x : z-c.z);
        if (along >= c.r || across >= 9) continue;
        const bankBlend = smooth(across,4,9);
        const edge = c.r - .3*Math.sin(across*1.7);
        h = lerp(c.y-c.depth+Math.sin(x+z)*.5,h,
          Math.max(bankBlend,smooth(along,edge-1.35,edge)));
      }
      // Open the eastern skyline at the last bend.
      const opening = smooth(-z,670,695)*smooth(x,76,82);
      const valley = lerp(h,9 + 3*Math.sin(z*.18),opening);
      // A continuous wooded ridge separates the riverbank from the overlook basin.
      const crest = -565 + 1.4*Math.sin(x*.17);
      const ridge = smooth(x,-9,5)*(1-smooth(Math.abs(z-crest),1,10));
      return lerp(valley,Math.max(valley,64+3*Math.sin(x*.23)),ridge);
    };
  }

  function build(level) {
    const {world,scene,matWood:wood,matDarkWood:bark,matPaper:paper} = level;
    const paint = color => new THREE.MeshToonMaterial({color});
    const brass = paint(0xffbc48), teal = paint(0x356563), cord = paint(0xd6ac73);
    const mesh = (geo,mat,x,y,z) => {
      const m = new THREE.Mesh(geo,mat);
      m.position.set(x,y,z);
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
      return m;
    };
    const box = (x,y,z,w,h,d,mat) => mesh(new THREE.BoxGeometry(w,h,d),mat,x,y,z);
    const ring = (x,y,z,r,mat,arc=Math.PI*2) =>
      mesh(new THREE.TorusGeometry(r,.055,6,16,arc),mat,x,y,z);
    const ground = (x,z) => world.getGrottoGroundHeight(x,z);
    for (const [x,z] of [[19,-449],[0,-500],[0,-548],[-15,-569],[10,-632],[33,-690]]) {
      level._placeCairnAtTerrain(x+1.9,z,false);
    }
    // Broken abutments face each other across the gorge.
    for (const side of [-1,1]) {
      const z = -530+side*9;
      for (const dx of [-1.35,1.35]) {
        box(dx,39.9,z+side*.35,.26,.32,3.4,bark);
        box(dx,40.32,z+side*.65,.22,1.9,.22,bark);
        box(dx,40.96,z-side*.12,.075,.075,1.65,cord).rotation.x = -side*.37;
        box(dx,39.48,z-side*.92,.075,2.4,.075,cord).rotation.x = side*.12;
      }
      for (let i=0;i<7;i++) {
        const plank = box(i===6 ? .64 : 0,40.1,z+side*(1.9-i*.45),i===6?1.6:3,.16,.41,wood);
        if (i>4) plank.rotation.z = (i-4)*.12*side;
      }
    }
    level.rapids = [];
    for (let i=0;i<55;i++) {
      const z = -530+Math.sin(i*4.1)*4;
      const water = world.getWaterLevel(i*2.5-30,z);
      if (water === null) continue;
      const foam = box(i*2.5-30,water+.03,z,1.2+Math.sin(i),.06,.19,paper);
      level.rapids.push(foam);
    }

    // Open-sided trail crew shelter. The workbench faces the worn track.
    for (const x of [46.8,51.2]) for (const z of [-486,-483]) {
      box(x,41.1,z,.19,4,.19,bark);
      level.builder.registry.register({layer:'structure',type:'circle',cx:x,cz:z,
        radius:.13,minY:39,maxY:43});
    }
    for (let i=0;i<9;i++) box(49,40.12+i*.29,-486,4.6,.27,.16,wood);
    for (const side of [-1,1]) box(49+side*1.3,43.25,-484.5,2.86,.22,4.4,teal).rotation.z = -side*.32;
    box(49,40.94,-484.8,4,.18,1,wood);
    for (const x of [47.3,50.7]) box(x,40.4,-484.8,.2,1.1,.7,bark);
    level.builder.registry.register({id:'crew-bench',layer:'structure',type:'box',cx:49,cz:-485,halfW:2.3,halfD:1.05,minY:39,maxY:42,rotY:0});
    for (let i=0;i<4;i++) ring(47.7,41.08+i*.09,-484.8,.38,cord).rotation.x=Math.PI/2;
    level.builder.registry.register({layer:'structure',type:'box',cx:49,cz:-486,
      halfW:2.3,halfD:.1,minY:39,maxY:42.6});
    box(49,42.16,-485.7,.14,.14,.55,bark);
    level.hookModel = [ring(49,41.68,-485.45,.25,brass,Math.PI*1.5),
      box(49,42,-485.45,.11,.63,.11,brass)];
    level.hookModel[0].rotation.z=Math.PI;
    box(50.1,41.59,-485.85,.65,.86,.04,paper).rotation.z=.08;
    level.interactables.push({id:'crew-hook',type:'hook',position:new V(49,41,-484),radius:4.3,
      promptText:'Take traverse hook and read notice',note:{title:'Upper Woodland Trail',
        body:'The spring floods took the lower bridge again. Repairs will have to wait until the river settles.\n\nThe old traverse anchors upstream are still sound. Take a hook if you need one.\n\nLook for the brass rings. Catch a ring in mid-air, then release on the upswing.',
        signature:'— Trail Crew'}});
    world.spawnBird(new V(32.8,51.1,-582));
    world.spawnBird(new V(32.8,51.1,-586.5));
    level._addBench(new V(30,50,-584));
    level.interactables.push({
      id:'finch-bench',type:'bench',position:new V(30,50,-584.4),
      seatPos:new V(30.12,50,-584.26),seatYaw:Math.PI/2,
      lookTarget:new V(70,51,-604),camDist:6.4,camFov:66,camPitch:-.19,boomPitch:.33,
      radius:2.4,promptText:'Sit on Bench',
    });
    box(30,50.53,-583.35,.36,.025,.46,paper).rotation.y=.18;
    level.interactables.push({id:'finch-note',type:'note',position:new V(30,50,-583.24),radius:1.65,
      promptText:'Read folded note',note:{title:'A quiet hour',
        body:'I sat here long enough for the birds to forget about me.\n\nTurns out there are quite a lot of them.',signature:'— Arlo'}});

    level.crossings = crossings.concat(QA.Canyons.crossings);
    for (const {x,y,z,north,r,rings,anchor} of level.crossings) {
      for (const s of [-1,1]) {
        // The high spans bear on trestles on the banks, clear of floodwater.
        for (const bank of [-1,1]) {
          const px=x+(north ? 4*s : bank*(r+1));
          const pz=z+(north ? bank*(r+1) : 4*s);
          const bottom=ground(px,pz)-.6;
          box(px,(bottom+y+9)/2,pz,.44,y+9-bottom,.44,bark);
          level.builder.registry.register({layer:'structure',type:'circle',cx:px,cz:pz,
            radius:.24,minY:bottom,maxY:y+9});
          for (let i=0;i<3;i++) box(px,y+8+i*.16,pz,.49,.1,.49,cord);
          box(px,y+1.35,pz,.48,.23,.48,brass);
        }
        if (north) box(x+4*s,y+8.42,z,.45,.48,2*r+3,wood);
        else box(x,y+8.42,z+4*s,2*r+3,.48,.45,wood);
      }
      for (const point of rings || [anchor]) {
        const {x:ax,z:az} = point;
        box(ax,y+8.8,az,north ? 9.6 : .44,.46,north ? .44 : 9.6,wood);
        box(ax,y+8.5,az,.18,.6,.18,bark);
        ring(ax,y+8,az,.43,brass).rotation.y=north ? 0 : Math.PI/2;
        box(ax+.33,y+7.73,az,.14,.81,.12,paint(0xed6854)).rotation.z=.22;
      }
    }
    // Layered sandstone spires beyond camp, with a clear sightline back to the peak.
    for (let i=0;i<17;i++) {
      const x=104+Math.sin(i*3)*11,z=-749+i*5.8;
      const h=42+15*Math.sin(i*.8)+8*Math.cos(i*2.1);
      for (let k=0;k<4;k++) mesh(new THREE.CylinderGeometry(5-k*.62,6-k*.62,h/4,7),
        paint([0x996651,0xbe805e,0xb27054,0xd69e72][k]),x,3+h*(k+.5)/4,z);
    }
    // Keep the two quiet overlooks safe for stopping and looking around.
    for (const [x,y,z] of [[32.8,50,-584],[76,68,-708]]) {
      for (const offset of [-4,0,4]) {
        box(x,y+.25,z+offset,.18,1.85,.18,bark);
      }
      box(x,y+1,z,.2,.16,8.3,wood);
      level.builder.registry.register({layer:'structure',type:'box',cx:x,cz:z,
        halfW:.12,halfD:4.15,minY:y-1,maxY:y+1.1});
    }
    level._addTrailMapBoard({id:'trail-map-rim',pos:new V(66,68,-713),rotY:.45,
      locationTag:'CANYON RIM CAMP',elevTag:'UPPER WOODLAND'});
    level._addCampsiteFurnishings({id:3,name:'Canyon Rim Camp',elevationLabel:'Above the Canyon',
      pos:new V(70,68,-708),spawnPos:new V(67,68.08,-706),triggerRadius:7,
      tentOffset:new V(-1,0,4),tentRot:2.5,tentMat:level.matTentTeal,fireOffset:new V(1,0,-1)});
  }
  QA.WoodlandTwo = {terrain,build,crossings};
})(window.QuietAscent);

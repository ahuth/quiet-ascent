// Distances are in world units. The same lip positions drive terrain, rigging and recovery.
(function (QA) {
  const { smoothstep: smooth, lerp } = THREE.MathUtils;
  const V = THREE.Vector3;
  const crossings = QA.Landforms.crossings(QA.landscape.crossings.woodland);

  const ravine = crossings.find(c => c.z === -530);
  ravine.rings = [-9,9].map(offset => ravine.anchor.clone().addScaledVector(ravine.axis,offset));

  function terrain(graph) {
    graph.finishHeight = (x,z,h) => {
      if (z > -441) return h;
      const bank = Math.abs(z+530);
      const shelter = Math.max(Math.abs(x-49)-3,Math.abs(z+484)-2.3);
      if (shelter < 2) h = lerp(40,h,smooth(shelter,0,2));
      const overlook = Math.hypot(x-30,z+584);
      if (overlook < 6) h = lerp(50,h,smooth(overlook,3.6,6));
      // Fold the approach behind a wooded divide, leaving the worn path open.
      h += 11 * (1-smooth(Math.hypot((x-43)/10,(z+502)/14),.15,1));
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

  function build(level, spec, landforms) {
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
    // Broken abutments face each other across the gorge.
    const br = spec.brokenBridge;
    for (const side of [-1,1]) {
      const z = br.z+side*br.halfSpan;
      for (const dx of [-1.35,1.35]) {
        box(dx,br.deckY-.1,z+side*.35,.26,.32,3.4,bark);
        box(dx,br.deckY+.32,z+side*.65,.22,1.9,.22,bark);
        box(dx,br.deckY+.96,z-side*.12,.075,.075,1.65,cord).rotation.x = -side*.37;
        box(dx,br.deckY-.52,z-side*.92,.075,2.4,.075,cord).rotation.x = side*.12;
      }
      for (let i=0;i<7;i++) {
        const plank = box(i===6 ? .64 : 0,br.deckY+.1,z+side*(1.9-i*.45),i===6?1.6:3,.16,.41,wood);
        if (i>4) plank.rotation.z = (i-4)*.12*side;
      }
    }
    level.rapids = [];
    const rap = spec.rapids;
    for (let i=0;i<rap.count;i++) {
      const z = rap.z+Math.sin(i*4.1)*4;
      const water = world.getWaterLevel(i*rap.stepX+rap.startX,z);
      if (water === null) continue;
      const foam = box(i*rap.stepX+rap.startX,water+.03,z,1.2+Math.sin(i),.06,.19,paper);
      level.rapids.push(foam);
    }

    // Open-sided trail crew shelter. The workbench faces the worn track.
    const sh = spec.crewShelter;
    for (const x of [sh.x-2.2,sh.x+2.2]) for (const z of [sh.z-1,sh.z+2]) {
      box(x,sh.y+1.1,z,.19,4,.19,bark);
      level.builder.registry.register({layer:'structure',type:'circle',cx:x,cz:z,
        radius:.13,minY:sh.y-1,maxY:sh.y+3});
    }
    for (let i=0;i<9;i++) box(sh.x,sh.y+.12+i*.29,sh.z-1,4.6,.27,.16,wood);
    for (const side of [-1,1]) box(sh.x+side*1.3,sh.y+3.25,sh.z+.5,2.86,.22,4.4,teal).rotation.z = -side*.32;
    box(sh.x,sh.y+.94,sh.z+.2,4,.18,1,wood);
    for (const x of [sh.x-1.7,sh.x+1.7]) box(x,sh.y+.4,sh.z+.2,.2,1.1,.7,bark);
    level.builder.registry.register({id:'crew-bench',layer:'structure',type:'box',cx:sh.x,cz:sh.z,halfW:2.3,halfD:1.05,minY:sh.y-1,maxY:sh.y+2,rotY:0});
    for (let i=0;i<4;i++) ring(sh.x-1.3,sh.y+1.08+i*.09,sh.z+.2,.38,cord).rotation.x=Math.PI/2;
    level.builder.registry.register({layer:'structure',type:'box',cx:sh.x,cz:sh.z-1,
      halfW:2.3,halfD:.1,minY:sh.y-1,maxY:sh.y+2.6});
    box(sh.x,sh.y+2.16,sh.z-.7,.14,.14,.55,bark);
    level.hookModel = [ring(sh.x,sh.y+1.68,sh.z-.45,.25,brass,Math.PI*1.5),
      box(sh.x,sh.y+2,sh.z-.45,.11,.63,.11,brass)];
    level.hookModel[0].rotation.z=Math.PI;
    box(sh.x+1.1,sh.y+1.59,sh.z-.85,.65,.86,.04,paper).rotation.z=.08;
    level.interactables.push({
      id:sh.hook.id, type:'hook', position:landforms._vec(sh.hook.position),
      radius:sh.hook.radius, promptText:sh.hook.promptText, note:sh.hook.note,
    });
    for (const b of spec.birds) world.spawnBird(landforms._vec(b));
    landforms._placeBench(level, spec.bench);
    const fn = spec.note;
    box(fn.pos[0],fn.pos[1],fn.pos[2],.36,.025,.46,paper).rotation.y=fn.rotY;
    level.interactables.push({
      id:fn.id, type:'note', position:landforms._vec(fn.interactPos),
      radius:fn.radius, promptText:fn.promptText, note:fn.note,
    });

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
    const sp = spec.spires;
    for (let i=0;i<sp.count;i++) {
      const x=sp.baseX+Math.sin(i*3)*sp.ampX,z=sp.startZ+i*sp.stepZ;
      const h=42+15*Math.sin(i*.8)+8*Math.cos(i*2.1);
      for (let k=0;k<4;k++) mesh(new THREE.CylinderGeometry(5-k*.62,6-k*.62,h/4,7),
        paint([0x996651,0xbe805e,0xb27054,0xd69e72][k]),x,3+h*(k+.5)/4,z);
    }
    // Keep the two quiet overlooks safe for stopping and looking around.
    for (const [x,y,z] of spec.overlookRailings) {
      for (const offset of [-4,0,4]) {
        box(x,y+.25,z+offset,.18,1.85,.18,bark);
      }
      box(x,y+1,z,.2,.16,8.3,wood);
      level.builder.registry.register({layer:'structure',type:'box',cx:x,cz:z,
        halfW:.12,halfD:4.15,minY:y-1,maxY:y+1.1});
    }
    landforms._placeTrailMap(level, spec.trailMap);
    landforms._placeCampsite(level, spec.campsite);
  }
  QA.WoodlandTwo = {terrain,build,crossings};
})(window.QuietAscent);

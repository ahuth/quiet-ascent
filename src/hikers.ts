function createHikersModule(QA: Window['QuietAscent']) {
  interface HikerLevel {
    sites: { aunts: { at(u: number, y: number, v: number): THREE.Vector3; yaw: number } };
    pier: { start: XZ; yaw: number };
    interactables: unknown[];
  }
  type ReplyRow = [string, (string | (() => void))?, string?];
  interface HikerSpec {
    name: string;
    start?: [number, number];
    end?: [number, number];
    yaw?: number;
    stand?: (level: HikerLevel) => [number, number, number];
    style: string;
    skin: number;
    hair: number;
    coat: number;
    trim: number;
    pack?: boolean;
    thoughts: string[];
    greeting: string;
    replies: ReplyRow[];
  }
  interface PlacedHikerSpec extends HikerSpec {
    start: [number, number];
    yaw: number;
  }
  interface HikerLookSpec {
    skin: number;
    hair: number;
    coat: number;
    trim: number;
    style: string;
    pack?: boolean;
  }

  // A reply that tells Ada something names the line it adds to her journal.
  const hikers: HikerSpec[] = [
    {
      name:'June', start:[1.8,144.2], yaw:-2.55, style:'birder',
      skin:0x704337, hair:0x241922, coat:0xe3a532, trim:0x234951,
      thoughts:['There it is again…','Three little clicks.','Why is it still on?'],
      greeting:'See the red and white tower across the valley? My handheld picks up three little clicks from it, every hour, on the hour. They closed that ridge years ago.',
      replies:[
        ['Is someone still up there?', 'I keep wondering. The old trail’s still there. You can pick it out from the bench, winding up through the yellow grass.', 'june-trail'],
        ['Um, okay… what’s the rest of the valley like?', 'There’s a canyon you can’t see from here. And a creek between here and there.', 'june-valley'],
      ],
    },
    {
      name:'Rowan', start:[-76.5,-4], yaw:2.05, style:'artist',
      skin:0xe8b18c, hair:0x983c23, coat:0x2f8be0, trim:0x1c4c9c,
      thoughts:['Two sections missing…','Right behind the water…','Nearly time for the clicks.'],
      greeting:'You can see the waterfall from here. I drew it for weeks before I noticed the cave.',
      replies:[
        ['There’s a cave?', 'Behind the falls. The pool’s only shin deep, so you can walk straight through the water. Somebody left a folded paper on the shelf at the back. I put it back how I found it.', 'rowan-cave'],
        ['Can you still cross the rope bridge?', 'Two sections have dropped out. I jumped them, and I had a sketchbook under one arm. It comes down to the same camp as everything else.', 'rowan-bridge'],
        ['Why is this tower still on?', 'It’s an old fire-lookout relay. There’s a rain gauge that reports in once an hour, and nobody ever came back up to switch it off.', 'rowan-tower'],
      ],
    },
    {
      // By his aunt's porch, with the new boards
      name:'Tomas', stand:level=>{const s=level.sites.aunts,p=s.at(2.5,0,5.5);return [p.x,p.z,s.yaw+Math.PI+.35];}, style:'walker',
      skin:0xb97a56, hair:0x2b2322, coat:0x8a4f3a, trim:0x53614a,
      thoughts:['That one’s gone soft too.','Measure it again…','It was dry when I bought it.'],
      greeting:'Mind the gap. I’ve had that board out twice this week. It’s my aunt’s place. I told her the porch would be done by summer, and I didn’t say which one.',
      replies:[
        ['How’s it going?', 'I put a new board in and the one beside it goes. Everything up here’s on its way back to being woods. I’m only slowing it down.', 'tomas-porch'],
        ['Does anyone live in the others?', 'Not any more. One’s shut up, and one’s just a chimney. The one with its door off has been open for years. Go in if you like, but don’t lean on the porch.', 'tomas-cabins'],
        ['What’s further up?', 'The ranger station. There’s nobody in it, but they never lock it. Then it’s a long climb, and a bench at the top. You can see this roof from there.', 'tomas-trail'],
      ],
    },
    {
      // On the shore beside the dock, looking out
      name:'Ines', stand:level=>{const {start,yaw}=level.pier,s=Math.sin(yaw),c=Math.cos(yaw);return [start.x+c*5.2-s*.4,start.z-s*5.2-c*.4,yaw+.15];}, style:'quiet',
      skin:0xd9a07c, hair:0x8d8a90, coat:0x54758c, trim:0xc9913f,
      thoughts:['Not a breath.','There, a fish.','It won’t last.'],
      greeting:'Oh, hello. You’ve come at the right time. It goes flat like this for an hour or so, before the wind gets up.',
      replies:[
        ['Is that your boat?', 'It’s anybody’s. Take it out, if you like. You only have to bring it back.', 'ines-boat'],
        ['Is there anything on the island?', 'Trees, mostly. There’s one round the far side that’s bent nearly double. You can’t see it from here.', 'ines-island'],
        ['What are you up to?', 'This. I used to bring a book.', 'ines-quiet'],
      ],
    },
  ];

  function conversation(spec: HikerSpec, knowledge: Record<string, unknown> | undefined) {
    const replies = spec.replies.slice();
    if (spec.name === 'Ines' && knowledge) {
      if (knowledge.box) replies[1] = ['I found a tin box out on the island.', 'Did you? And you put it back how it was? Good.'];
      else if (knowledge.map) replies[1] = ['I’ve seen a map with an X on that island.', 'Have you? There’s not much out there. There’s a pine round the far side that’s bent nearly double. You can’t see it from here.', 'ines-island'];
    }
    if (spec.name === 'Tomas' && knowledge?.station) replies[2] = ['I’ve been up to the ranger station.', 'Anybody about? No. There hasn’t been for a while. I borrow a hammer off them now and then. I always write it down.', 'tomas-station'];
    if (spec.style === 'artist' && knowledge && knowledge.cave) {
      replies[0] = knowledge.map
        ? ['I found the cave. And the map.', 'You kept it dry! Did you see the line running on past Cinder Ridge? Whatever that X is, it’s over the pass, in the next valley.']
        : ['I’ve been in that cave.', 'Then you know how quiet it gets behind all that noise. Did you see the paper on the shelf at the back? Somebody drew that by hand.', 'rowan-cave'];
    }
    return { greeting: spec.greeting, replies };
  }

  // Local +Z is forward. Limbs pivot at the shoulder and hip so a walker
  // can settle into the same standing pose as the stationary hikers.
  function makeHiker(spec: HikerLookSpec) {
    const root=new THREE.Group(), body=new THREE.Group(), head=new THREE.Group();
    head.position.y=1.36;
    // Match Ada’s standing eye line, leaving hats and hair above it.
    root.scale.setScalar(.972 / (head.position.y + .006));
    root.add(body);
    body.add(head);
    const mats=new Map<number, THREE.MeshToonMaterial>();
    const round=new THREE.SphereGeometry(1,16,12), box=new THREE.BoxGeometry(2,2,2);
    function part(parent: THREE.Object3D, color: number, x: number, y: number, z: number, w: number, h: number, d: number, geometry: THREE.BufferGeometry = round) {
      if(!mats.has(color)) mats.set(color,new THREE.MeshToonMaterial({color}));
      const mesh=new THREE.Mesh(geometry,mats.get(color)!);
      mesh.position.set(x,y,z);
      mesh.scale.set(w,h,d);
      parent.add(mesh);
      return mesh;
    }
    const {skin,hair,coat,trim,style}=spec;
    const boots=0x442b25, ink=0x211c22;
    const legs: THREE.Group[] = [], arms: THREE.Group[] = [];
    part(body,coat,0,.85,0,.267,.36,.19);
    const pack=spec.pack!==false && style!=='quiet';
    if(pack){
      part(body,trim,0,.89,-.205,.235,.29,.134,box);
      part(body,0xc49156,0,.83,-.339,.16,.096,.025,box);
    }
    part(body,trim,0,1.115,0,.245,.084,.205);
    part(head,skin,0,0,0,.293,.306,.265);
    part(head,hair,0,.107,-.068,.314,.274,.247);
    part(head,skin,0,-.033,.26,.04,.037,.034);
    part(head,0x75382f,0,-.122,.244,.054,.012,.009);
    for(const side of [-1,1]){
      part(head,skin,side*.285,-.04,0,.047,.067,.045);
      part(head,ink,side*.103,.006,.246,.021,.032,.015);
      part(head,hair,side*.11,.079,.236,.062,.015,.014).rotation.z=-side*.15;
      const leg=new THREE.Group(),arm=new THREE.Group();
      leg.position.set(.113*side,.61,0);
      arm.position.set(.255*side,1,0);
      body.add(leg,arm);
      legs.push(leg);arms.push(arm);
      part(leg,0x283647,0,-.236,0,.105,.315,.104);
      part(leg,boots,0,-.516,.046,.112,.093,.168);
      part(arm,coat,0,-.153,0,.094,.236,.098);
      part(arm,skin,0,-.36,0,.076,.095,.076);
      if(pack)part(body,trim,side*.155,.889,.143,.028,.203,.023,box);
    }
    if(style==='hat'){
      part(head,hair,0,.1,-.07,.305,.24,.24);
      part(head,0x8a7650,0,.2,0,.42,.036,.42);
      part(head,0x94805a,0,.3,0,.27,.19,.262);
      part(head,ink,0,.235,0,.29,.045,.28);
    }else if(style==='walker'){
      const rim=new THREE.TorusGeometry(.084,.011,6,24);
      for(const side of [-1,1]){
        part(head,ink,side*.104,.008,.27,1,1,1,rim);
        part(head,hair,side*.064,-.084,.254,.084,.037,.033).rotation.z=-side*.18;
      }
      part(head,ink,0,.022,.274,.024,.009,.009,box);
      part(head,0xac8347,0,.24,0,.43,.038,.434);
      part(head,0xb78f52,0,.31,0,.298,.167,.288);
      part(head,trim,0,.28,0,.311,.053,.302);
    }else if(style==='birder'){
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        part(head,hair,.252*Math.cos(a),.194+.102*Math.sin(a),.19*Math.sin(a),.122,.13,.122);
      }
      part(head,hair,.036,.39,-.14,.205,.185,.196);
      part(head,trim,0,.149,0,.33,.065,.29);
      for(const side of [-1,1]){
        part(body,ink,side*.065,.844,.233,.06,.116,.066);
        part(body,0x539492,side*.065,.79,.282,.04,.037,.019);
      }
    }else if(style==='quiet'){
      // Grey hair in a knot, a long coat, a scarf, and a cup that has gone cold
      part(head,hair,0,.15,-.05,.318,.235,.27);
      part(head,hair,0,.33,-.2,.13,.12,.12);
      for(const side of [-1,1])part(head,hair,side*.272,.01,-.03,.062,.17,.15);
      part(body,coat,0,.62,0,.262,.2,.196);
      part(body,trim,0,1.13,.03,.262,.1,.222);
      part(body,trim,.12,.93,.19,.062,.19,.03,box).rotation.z=.1;
      arms[1].rotation.x=-1.05;
      part(arms[1],0xf0e6d2,0,-.45,.03,.055,.06,.055,new THREE.CylinderGeometry(1,.85,2,12));
    }else if(style==='plain'){
      part(head,hair,0,.16,-.04,.316,.225,.272);
      for(const side of [-1,1])part(head,hair,side*.265,.05,-.03,.056,.13,.14);
    }else{
      part(head,trim,0,.241,0,.334,.22,.31);
      part(head,0x74b9f2,0,.152,0,.349,.089,.326);
      part(head,0xe9b357,0,.479,0,.085,.085,.085);
      for(const side of [-1,1]) for(let i=0;i<6;i++)
        part(head,hair,side*(.25+.036*Math.sin(i)),.085-i*.069,.012,.1,.104,.142);
      arms[0].rotation.x=-1;
      part(arms[0],0xffe3ac,0,-.36,.025,.135,.043,.183,box);
      part(arms[0],trim,0,-.36,-.02,.149,.047,.19,box);
    }
    const shadow=new THREE.Mesh(new THREE.CircleGeometry(.36,20),
      new THREE.MeshBasicMaterial({color:0x172322,opacity:.35,transparent:true,depthWrite:false}));
    shadow.rotation.x=-Math.PI/2;
    shadow.position.y=.025;
    root.add(shadow);
    return {root,body,head,legs,arms,shadow};
  }

  const placed=(spec: HikerSpec, level: HikerLevel): PlacedHikerSpec => {
    if(!spec.stand) return spec as PlacedHikerSpec;
    const [x,z,yaw]=spec.stand(level);
    return {...spec,start:[x,z],yaw};
  };

  QA.makeHiker=makeHiker;

  type HikerModel = ReturnType<typeof makeHiker>;
  interface HikerPerson extends HikerModel {
    spec: PlacedHikerSpec;
    bubble: HTMLDivElement;
    _bubbleVisible: boolean;
    _bx: number;
    _by: number;
    timer: number;
    index: number;
    travel: number;
    direction: number;
    wait: number;
    phase: number;
    position: THREE.Vector3;
    type: 'hiker';
    id: string;
    radius: number;
    promptText: string;
  }
  interface HikersGame {
    level: HikerLevel;
    scene: THREE.Scene;
    world: {
      getGrottoGroundHeight(x: number, z: number): number | null;
      getTerrainGradient(x: number, z: number): { gx: number; gz: number; slope: number } | null;
    };
    camera: THREE.Camera;
    playerPos: THREE.Vector3;
    playerVel: THREE.Vector3;
    playerYaw: number;
    ada: { group: THREE.Object3D };
    interactionTarget: unknown;
    knowledge: Record<string, unknown>;
    benchState: unknown;
    respawning: boolean;
    record(key: string, told?: boolean): void;
  }

  class Hikers {
    static spots = (level: HikerLevel) => hikers.map(spec => placed(spec, level).start);

    game: HikersGame;
    dialog: HTMLDialogElement;
    line: HTMLElement;
    options: HTMLElement;
    people: HikerPerson[];
    _anchor: THREE.Vector3;
    _screen: THREE.Vector3;
    _sample: THREE.Vector3;
    active: HikerPerson | { done?: () => void; spec?: undefined; timer?: number } | null = null;
    told = false;
    stickHeld = false;

    constructor(game: HikersGame){
      this.game=game;
      this.dialog=document.getElementById('conversation') as HTMLDialogElement;
      this.line=this.dialog.querySelector('p') as HTMLElement;
      this.options=this.dialog.querySelector('.responses') as HTMLElement;
      (this.dialog.querySelector('.leave-chat') as HTMLElement).onclick=()=>this.close();
      this.dialog.oncancel=e=>{e.preventDefault();this.close();};
      this.people=hikers.map(raw=>{
        const spec=placed(raw,game.level);
        const model=makeHiker(spec);
        const bubble=document.createElement('div');
        bubble.className='hiker-thought';
        bubble.hidden=true;
        document.getElementById('game-container')!.appendChild(bubble);
        const person: HikerPerson={...model,spec,bubble,_bubbleVisible:false,_bx:-999,_by:-999,timer:0,index:0,travel:.38,direction:1,wait:0,
          phase:0,position:model.root.position,type:'hiker',id:spec.name,radius:2.55,promptText:'Talk to '+spec.name};
        model.root.rotation.y=spec.yaw;
        this.place(person);
        game.scene.add(model.root);
        game.level.interactables.push(person);
        return person;
      });
      this._anchor=new THREE.Vector3();
      this._screen=new THREE.Vector3();
      this._sample=new THREE.Vector3();
    }

    place(p: HikerPerson){
      const {start,end=start}=p.spec;
      const x=THREE.MathUtils.lerp(start[0],end[0],p.travel);
      const z=THREE.MathUtils.lerp(start[1],end[1],p.travel);
      const world=this.game.world;
      p.position.set(x,world.getGrottoGroundHeight(x,z) ?? 0,z);
      const grad=world.getTerrainGradient(x,z);
      if (grad) {
        p.shadow.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(-grad.gx,1,-grad.gz).normalize());
        p.shadow.rotateX(-Math.PI/2);
      }
    }

    talk(p: HikerPerson){
      this.active=p;
      this.told=false;
      for(const other of this.people){
        if(other._bubbleVisible){other.bubble.hidden=true;other._bubbleVisible=false;}
      }
      this.game.interactionTarget = null;
      this.game.playerVel.set(0,0,0);
      const delta=this.game.playerPos.clone().sub(p.position);
      p.root.rotation.y=Math.atan2(delta.x,delta.z);
      this.game.playerYaw=p.root.rotation.y+Math.PI;
      this.game.ada.group.rotation.y=this.game.playerYaw;
      (this.dialog.querySelector('h2') as HTMLElement).textContent=p.spec.name;
      const chat=conversation(p.spec,this.game.knowledge);
      this.line.textContent=chat.greeting;
      this.dialog.showModal();
      this.responses(chat.replies);
      this.stickHeld=true;
    }

    // The same dialog, for choosing between things that aren't people. A row is [text, what happens].
    ask(title: string, line: string, rows: ReplyRow[], done?: () => void){
      this.active={done};
      this.game.interactionTarget=null;
      this.game.playerVel.set(0,0,0);
      (this.dialog.querySelector('h2') as HTMLElement).textContent=title;
      this.line.textContent=line;
      if(!this.dialog.open)this.dialog.showModal();
      this.responses(rows);
      this.stickHeld=true;
    }

    responses(rows: ReplyRow[]){
      this.options.replaceChildren();
      for(const [i,[text,reply,fact]] of rows.entries()){
        const button=document.createElement('button');
        const key=document.createElement('span');
        key.className='reply-key';
        key.textContent=i+1+'.';
        button.append(key,text);
        button.onclick=()=>{
          if(!reply) return this.close();
          if(typeof reply==='function'){this.active=null;this.dialog.close();return reply();}
          this.line.textContent=reply;
          if(fact && !this.game.knowledge[fact]) this.game.knowledge[fact]=this.told=true;
          this.responses([['See you on the trail.']]);
        };
        this.options.appendChild(button);
      }
      (this.options.firstChild as HTMLElement | null)?.focus();
    }

    select(step: number){
      const buttons=Array.from(this.options.children) as HTMLElement[];
      const i=buttons.indexOf(document.activeElement as HTMLElement);
      buttons[(i+step+buttons.length)%buttons.length].focus();
    }

    input(input: { moveZ: number; moveX: number; cancelPressed: boolean; interactPressed: boolean }){
      const axis=Math.abs(input.moveZ)>.5?input.moveZ:input.moveX;
      if(input.cancelPressed)return this.close();
      if(Math.abs(axis)>.5 && !this.stickHeld)this.select(Math.sign(axis));
      this.stickHeld=Math.abs(axis)>.5;
      if(input.interactPressed)(document.activeElement as HTMLElement | null)?.click();
    }

    close(){
      if(!this.active)return;
      if(!this.active.spec){const done=this.active.done;this.active=null;this.dialog.close();return done?.();}
      const spec=this.active.spec;
      this.active.timer=10;
      this.active=null;
      this.dialog.close();
      this.game.record(spec.name.toLowerCase(),this.told);
    }

    update(dt: number){
      const {playerPos,world,camera,benchState,respawning}=this.game;
      camera.updateMatrixWorld();
      const vw=window.innerWidth,vh=window.innerHeight;
      for(let pi=0;pi<this.people.length;pi++){
        const p=this.people[pi];
        const {spec,position,root,bubble}=p;
        const distance=position.distanceTo(playerPos);
        const near=distance<2.8;
        const walking=Boolean(spec.end && !near && p.wait<=0);
        if(walking && spec.end){
          const dx=spec.end[0]-spec.start[0],dz=spec.end[1]-spec.start[1];
          p.travel+=p.direction*dt*1.25/Math.hypot(dx,dz);
          if(p.travel>=1 || p.travel<=0){
            p.travel=THREE.MathUtils.clamp(p.travel,0,1);
            p.direction*=-1;
            p.wait=1.8;
          }
          this.place(p);
        }else p.wait-=dt;
        root.visible=distance<75;
        let showBubble=false;
        if(root.visible){
          const facing=near && !benchState ? Math.atan2(playerPos.x-position.x,playerPos.z-position.z)
            :spec.yaw+(p.direction<0?Math.PI:0);
          const turn=facing-root.rotation.y;
          root.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-6*dt));
          p.phase+=dt*(walking?6:1.9);
          const swing=walking?Math.sin(p.phase)*.52:0;
          if(spec.end){
            p.legs[0].rotation.x=p.arms[1].rotation.x=swing;
            p.legs[1].rotation.x=p.arms[0].rotation.x=-swing;
          }
          p.body.position.y=walking?.034*Math.abs(swing):.007*Math.sin(p.phase);
          p.head.rotation.y=near?0:Math.sin(p.phase*.58)*.17;
          if(!this.active && !benchState && !respawning && distance<=15){
            p.timer-=dt;
            if(!(p.timer>0 && p.timer<9)){
              const anchor=this._anchor.copy(position);
              anchor.y+=2*root.scale.y;
              const screen=this._screen.copy(anchor).project(camera);
              if(Math.abs(screen.x)<=.94 && screen.y<=.84 && screen.y>=-.9 && Math.abs(screen.z)<=1){
                // Hide remarks behind ridges even when the speaker is in range.
                const sample=this._sample;
                let blocked=false;
                for(let i=1;i<18;i++){
                  sample.lerpVectors(camera.position,anchor,i/18);
                  const gh = world.getGrottoGroundHeight(sample.x,sample.z);
                  if(gh !== null && gh>sample.y){blocked=true;break;}
                }
                if(!blocked){
                  if(p.timer<=0){
                    bubble.textContent=spec.thoughts[p.index++%spec.thoughts.length];
                    p.timer=13;
                  }
                  const bx=Math.round((screen.x+1)*.5*vw);
                  const by=Math.round((1-screen.y)*.5*vh);
                  if(bx!==p._bx || by!==p._by){
                    p._bx=bx; p._by=by;
                    bubble.style.left='0px';
                    bubble.style.top='0px';
                    bubble.style.transform=`translate3d(${bx}px,${by}px,0) translate(-50%,-100%)`;
                  }
                  showBubble=true;
                }
              }
            }
          }
        }
        if(showBubble!==p._bubbleVisible){
          p._bubbleVisible=showBubble;
          bubble.hidden=!showBubble;
        }
      }
    }
  }
  return { makeHiker, Hikers };
}
Object.assign(window.QuietAscent, createHikersModule(window.QuietAscent));

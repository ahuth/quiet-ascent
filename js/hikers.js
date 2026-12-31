(function (QA) {
  // A reply that tells Ada something names the line it adds to her journal.
  const hikers = [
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
  ];

  function conversation(spec, knowledge) {
    const replies = spec.replies.slice();
    if (spec.style === 'artist' && knowledge && knowledge.cave) {
      replies[0] = knowledge.map
        ? ['I found the cave. And the map.', 'You kept it dry! Did you see the line running on past Cinder Ridge? Whatever that X is, it’s over the pass, in the next valley.']
        : ['I’ve been in that cave.', 'Then you know how quiet it gets behind all that noise. Did you see the paper on the shelf at the back? Somebody drew that by hand.', 'rowan-cave'];
    }
    return { greeting: spec.greeting, replies };
  }

  // Local +Z is forward. Limbs pivot at the shoulder and hip so a walker
  // can settle into the same standing pose as the stationary hikers.
  function makeHiker(spec) {
    const root=new THREE.Group(), body=new THREE.Group(), head=new THREE.Group();
    head.position.y=1.36;
    // Match Ada’s standing eye line, leaving hats and hair above it.
    root.scale.setScalar(.972 / (head.position.y + .006));
    root.add(body);
    body.add(head);
    const mats=new Map();
    const round=new THREE.SphereGeometry(1,16,12), box=new THREE.BoxGeometry(2,2,2);
    function part(parent,color,x,y,z,w,h,d,geometry=round) {
      if(!mats.has(color)) mats.set(color,new THREE.MeshToonMaterial({color}));
      const mesh=new THREE.Mesh(geometry,mats.get(color));
      mesh.position.set(x,y,z);
      mesh.scale.set(w,h,d);
      parent.add(mesh);
      return mesh;
    }
    const {skin,hair,coat,trim,style}=spec;
    const boots=0x442b25, ink=0x211c22;
    const legs=[],arms=[];
    part(body,coat,0,.85,0,.267,.36,.19);
    part(body,trim,0,.89,-.205,.235,.29,.134,box);
    part(body,0xc49156,0,.83,-.339,.16,.096,.025,box);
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
      part(body,trim,side*.155,.889,.143,.028,.203,.023,box);
    }
    if(style==='walker'){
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

  class Hikers {
    constructor(game){
      this.game=game;
      this.dialog=document.getElementById('conversation');
      this.line=this.dialog.querySelector('p');
      this.options=this.dialog.querySelector('.responses');
      this.dialog.querySelector('.leave-chat').onclick=()=>this.close();
      this.dialog.oncancel=e=>{e.preventDefault();this.close();};
      // On the window, so keys still work after a click on the speech takes focus off the replies.
      window.addEventListener('keydown',e=>{
        if(!this.active || e.repeat || e.ctrlKey || e.metaKey || e.altKey)return;
        const digit=/^(?:Digit|Numpad)([1-9])$/.exec(e.code);
        if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){
          e.preventDefault();
          this.select(/Up|Left/.test(e.key)?-1:1);
        }else if(digit && this.options.children[digit[1]-1]){
          e.preventDefault();
          this.options.children[digit[1]-1].click();
        }
      });
      this.people=hikers.map(spec=>{
        const model=makeHiker(spec);
        const bubble=document.createElement('div');
        bubble.className='hiker-thought';
        bubble.hidden=true;
        document.getElementById('game-container').appendChild(bubble);
        const person={...model,spec,bubble,_bubbleVisible:false,_bx:-999,_by:-999,timer:0,index:0,travel:.38,direction:1,wait:0,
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

    place(p){
      const {start,end=start}=p.spec;
      const x=THREE.MathUtils.lerp(start[0],end[0],p.travel);
      const z=THREE.MathUtils.lerp(start[1],end[1],p.travel);
      const world=this.game.world;
      p.position.set(x,world.getGrottoGroundHeight(x,z),z);
      const {gx,gz}=world.getTerrainGradient(x,z);
      p.shadow.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(-gx,1,-gz).normalize());
      p.shadow.rotateX(-Math.PI/2);
    }

    talk(p){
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
      this.dialog.querySelector('h2').textContent=p.spec.name;
      const chat=conversation(p.spec,this.game.knowledge);
      this.line.textContent=chat.greeting;
      this.dialog.showModal();
      this.responses(chat.replies);
      this.stickHeld=true;
    }

    responses(rows){
      this.options.replaceChildren();
      for(const [i,[text,reply,fact]] of rows.entries()){
        const button=document.createElement('button');
        const key=document.createElement('span');
        key.className='reply-key';
        key.textContent=i+1+'.';
        button.append(key,text);
        button.setAttribute('aria-keyshortcuts',i+1);
        button.onclick=()=>{
          if(!reply) return this.close();
          this.line.textContent=reply;
          if(fact && !this.game.knowledge[fact]) this.game.knowledge[fact]=this.told=true;
          this.responses([['See you on the trail.']]);
        };
        this.options.appendChild(button);
      }
      this.options.firstChild.focus();
    }

    select(step){
      const buttons=Array.from(this.options.children);
      const i=buttons.indexOf(document.activeElement);
      buttons[(i+step+buttons.length)%buttons.length].focus();
    }

    input(input){
      const axis=Math.abs(input.moveZ)>.5?input.moveZ:input.moveX;
      if(input.cancelPressed)return this.close();
      if(input.mapStep)this.select(input.mapStep);
      else if(Math.abs(axis)>.5 && !this.stickHeld)this.select(Math.sign(axis));
      this.stickHeld=Math.abs(axis)>.5;
      if(input.interactPressed || input.jumpPressed)document.activeElement?.click();
    }

    close(){
      if(!this.active)return;
      const {spec}=this.active;
      this.active.timer=10;
      this.active=null;
      this.dialog.close();
      this.game.record(spec.name.toLowerCase(),this.told);
    }

    update(dt){
      const {playerPos,world,camera,benchState,respawning}=this.game;
      camera.updateMatrixWorld();
      const vw=window.innerWidth,vh=window.innerHeight;
      for(let pi=0;pi<this.people.length;pi++){
        const p=this.people[pi];
        const {spec,position,root,bubble}=p;
        const distance=position.distanceTo(playerPos);
        const near=distance<2.8;
        const walking=spec.end && !near && p.wait<=0;
        if(walking){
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
                  if(world.getGrottoGroundHeight(sample.x,sample.z)>sample.y){blocked=true;break;}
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
  QA.Hikers=Hikers;
})(window.QuietAscent);

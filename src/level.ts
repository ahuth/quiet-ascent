function createLevelModule() {


  interface VirtualLight {
    pos: THREE.Vector3;
    color: THREE.Color;
    baseIntensity: number;
    distance: number;
    decay: number;
    flickerPhase: number | null;
  }
  interface GrassBladeRecord { x: number; y: number; z: number; matrix: THREE.Matrix4 }
  interface CampFlame { flame: THREE.Mesh; innerFlame: THREE.Mesh; phase: number }
  interface FireParticle { mesh: THREE.Mesh; origin: THREE.Vector3; offset: number; speed: number }
  interface SmokeParticle { mesh: THREE.Mesh; origin: THREE.Vector3; offset: number; plume?: boolean }
  interface NoteSparkle { mesh: THREE.Mesh; origin: THREE.Vector3; offset: number; interactable?: { read?: boolean } }
  interface PennantRecord { mesh: THREE.Object3D; phase: number }
  interface LightPoolRecord { poolMat: THREE.MeshBasicMaterial; beamMat: THREE.MeshBasicMaterial; basePoolOpacity: number; baseBeamOpacity: number; phase: number }
  interface MistParticle { mesh: THREE.Mesh; origin: THREE.Vector3; offset: number; speed: number; driftX: number; driftZ: number; rise: number; baseScale: number }
  interface RippleParticle { mesh: THREE.Mesh; offset: number; minScale: number; maxScale: number }
  interface CampsiteRecord {
    id: number;
    name: string;
    pos: THREE.Vector3;
    spawnPos: THREE.Vector3;
    lookTarget?: THREE.Vector3;
    triggerRadius: number;
    gate?: boolean;
    visited: boolean;
  }
  interface CampsiteConfig {
    id: number;
    name: string;
    elevationLabel?: string;
    pos: THREE.Vector3;
    tentOffset?: XZ;
    tentRot?: number;
    tentMat?: THREE.Material;
    fireOffset: THREE.Vector3;
    spawnPos: THREE.Vector3;
    lookTarget?: THREE.Vector3;
    triggerRadius?: number;
    gate?: boolean;
  }

  class Phase1Level {
    scene: THREE.Scene;
    world: typeof window.QuietAscent.MountainWorld.prototype;
    textures: typeof window.QuietAscent.TextureLibrary.prototype | null;
    builder: typeof window.QuietAscent.WorldBuilder.prototype;
    platforms: typeof window.QuietAscent.WorldBuilder.prototype.platforms;
    placedProps: typeof window.QuietAscent.WorldBuilder.prototype.placedProps;
    wallColliders: typeof window.QuietAscent.WorldBuilder.prototype.wallColliders;
    cameraOccluders: THREE.Object3D[];
    campsites: CampsiteRecord[];
    interactables: { id?: string; type: string; promptText: string; position: THREE.Vector3; radius: number; read?: boolean; note?: { title?: string; heading?: string; body?: string; signature?: string }; find?: { title: string; heading?: string; body: string; signature?: string; photo?: string; drawn?: string; page: string | string[]; fact?: string }; trailMap?: { step(delta: number): void }; [key: string]: unknown }[];
    fireParticles: FireParticle[];
    noteSparkles: NoteSparkle[];
    lightPools: LightPoolRecord[];
    chimneySmoke: SmokeParticle[];
    campFlames: CampFlame[];
    pennants: PennantRecord[];
    waterfallMaterials: THREE.ShaderMaterial[];
    waterfallMist: MistParticle[];
    waterfallRipples: RippleParticle[];
    virtualLights: VirtualLight[];
    activeLightPool: THREE.PointLight[];
    _grassBlades: GrassBladeRecord[];
    _plankSeamMatrices: THREE.Matrix4[];
    _staticRoots: THREE.Object3D[];
    _sharedEmberGeo: THREE.DodecahedronGeometry;
    _sharedSmokeGeo: THREE.DodecahedronGeometry;
    _sharedMoteGeo: THREE.OctahedronGeometry;
    _sharedPennantGeo: THREE.ConeGeometry;
    _sharedPennantMats: THREE.MeshToonMaterial[];
    matGrassTop!: THREE.MeshToonMaterial;
    matGrassLip!: THREE.MeshToonMaterial;
    matGrassTuft!: THREE.MeshToonMaterial;
    matCliffRock!: THREE.MeshToonMaterial;
    matDarkRock!: THREE.MeshToonMaterial;
    matCarvedStone!: THREE.MeshToonMaterial;
    matWarmStone!: THREE.MeshToonMaterial;
    matWood!: THREE.MeshToonMaterial;
    matDarkWood!: THREE.MeshToonMaterial;
    matRoof!: THREE.MeshToonMaterial;
    matRoofSlate!: THREE.MeshToonMaterial;
    matIron!: THREE.MeshStandardMaterial;
    matCoralCue!: THREE.MeshToonMaterial;
    matAmberGlow!: THREE.MeshBasicMaterial;
    matTentWarm!: THREE.MeshStandardMaterial;
    matTentTeal!: THREE.MeshToonMaterial;
    matCream!: THREE.MeshToonMaterial;
    matPaper!: THREE.MeshToonMaterial;
    lightPoolTex!: THREE.CanvasTexture;
    ledgeWays?: unknown;
    splitRock?: unknown;
    finds?: Record<string, unknown>;
    boat?: InstanceType<typeof window.QuietAscent.Lake.Rowboat>;
    boats?: unknown[];
    lake?: unknown;
    keepsake?: { position: XZ };
    sites?: { aunts: { at(u: number, y: number, v: number): THREE.Vector3; yaw: number }; station: { at(u: number, y: number, v: number): THREE.Vector3; yaw: number }; forgotten: { at(u: number, y: number, v: number): THREE.Vector3; yaw: number }; [key: string]: { at(u: number, y: number, v: number): THREE.Vector3; yaw: number } };
    pier?: { start: XZ; yaw: number; y?: number };
    pictures?: { id: string; at: THREE.Vector3; mesh: THREE.Mesh }[];
    updateYardSwing?: (dt: number, pos: THREE.Vector3, vel: THREE.Vector3, height: number) => void;

    constructor(scene: THREE.Scene, world: typeof window.QuietAscent.MountainWorld.prototype, textures: typeof window.QuietAscent.TextureLibrary.prototype | null) {
      this.scene = scene;
      this.world = world;
      this.textures = textures;
      this.builder = world.builder || new window.QuietAscent.WorldBuilder(scene, world);

      // Single source of truth owned by WorldBuilder (meshes, footprints & colliders stay 100% in sync)
      this.platforms = this.builder.platforms;
      this.placedProps = this.builder.placedProps;
      this.wallColliders = this.builder.wallColliders;
      this.cameraOccluders = this.builder.cameraOccluders;
      this.campsites = [];
      this.interactables = [];
      this.fireParticles = [];
      this.noteSparkles = [];
      this.lightPools = [];
      this.chimneySmoke = [];
      this.campFlames = [];
      this.pennants = [];
      this.waterfallMaterials = [];
      this.waterfallMist = [];
      this.waterfallRipples = [];

      // Virtual PointLights + 3-light active GPU pool
      this.virtualLights = [];
      this.activeLightPool = [];
      for (let i = 0; i < 3; i++) {
        const pl = new THREE.PointLight(0xffb85c, 0, 12, 1.5);
        this.scene.add(pl);
        this.activeLightPool.push(pl);
      }

      this._grassBlades = [];
      this._plankSeamMatrices = [];
      this._staticRoots = this.builder.staticRoots;

      this._sharedEmberGeo = new THREE.DodecahedronGeometry(0.11, 0);
      this._sharedSmokeGeo = new THREE.DodecahedronGeometry(0.32, 0);
      this._sharedMoteGeo = new THREE.OctahedronGeometry(0.055, 0);
      this._sharedPennantGeo = new THREE.ConeGeometry(0.18, 0.42, 3);
      this._sharedPennantMats = [0xef6c7e, 0xf5b95b, 0x4ca69a, 0xfff3de, 0x5c8fc4].map(
        (c) =>
          new THREE.MeshToonMaterial({
            color: c,
            side: THREE.DoubleSide,
            gradientMap: this.textures ? this.textures.toonRampSoft : null,
          })
      );

      this._initMaterials();
      // PASS 3: Structures, Platforms, Spans & Props (all mounted through WorldBuilder)
      this.world.landscape.build(this);
      Object.assign(this.world, { ledgeWays: this.ledgeWays, splitRock: this.splitRock });
      this._flushLevelInstances();
      this.builder.freezeStaticRoots();

      // PASS 4: Finalize woodland foliage against the complete SpatialRegistry!
      if (this.world && this.world.finalizeFoliage) {
        this.world.finalizeFoliage(this);
      }
      this.world.solids.settle(this.world, this);
      this.world.drawn.gather(this.builder.masses);
    }

    _registerVirtualLight(worldPos: THREE.Vector3, colorHex: THREE.ColorRepresentation, baseIntensity: number, distance: number, decay = 1.5, flickerPhase: number | null = null) {
      this.virtualLights.push({
        pos: worldPos.clone(),
        color: new THREE.Color(colorHex),
        baseIntensity,
        distance,
        decay,
        flickerPhase,
      });
    }

    _flushLevelInstances() {
      if (this._grassBlades.length > 0) {
        const woodPlats = this.platforms.filter((p: Platform) => p.surface === 'wood' && p.type === 'box');
        const filtered = this._grassBlades.filter((b) => {
          for (let i = 0; i < woodPlats.length; i++) {
            const p = woodPlats[i];
            if (Math.abs(b.y - p.topY) > 0.75) continue;
            if (window.QuietAscent.Placement.pointInsidePlatform(p, b.x, b.z, -0.35)) return false;
          }
          return true;
        });
        if (filtered.length > 0) {
          const bladeGeo = new THREE.ConeGeometry(0.06, 0.34, 4);
          bladeGeo.translate(0, 0.16, 0);
          const inst = new THREE.InstancedMesh(bladeGeo, this.matGrassTuft, filtered.length);
          for (let i = 0; i < filtered.length; i++) inst.setMatrixAt(i, filtered[i].matrix);
          inst.instanceMatrix.needsUpdate = true;
          inst.matrixAutoUpdate = false;
          inst.updateMatrix();
          this.scene.add(inst);
        }
      }
      if (this._plankSeamMatrices.length > 0) {
        const seamGeo = new THREE.BoxGeometry(1, 0.02, 0.05);
        const inst = new THREE.InstancedMesh(seamGeo, this.matDarkWood, this._plankSeamMatrices.length);
        for (let i = 0; i < this._plankSeamMatrices.length; i++) inst.setMatrixAt(i, this._plankSeamMatrices[i]);
        inst.instanceMatrix.needsUpdate = true;
        inst.matrixAutoUpdate = false;
        inst.updateMatrix();
        this.scene.add(inst);
      }
    }

    _initMaterials() {
      const ramp = this.textures ? this.textures.toonRamp : null;
      const rampSoft = this.textures ? this.textures.toonRampSoft : null;

      this.matGrassTop = new THREE.MeshToonMaterial({ color: 0x47b538, gradientMap: rampSoft });
      this.matGrassLip = new THREE.MeshToonMaterial({ color: 0x36962f, gradientMap: rampSoft });
      this.matGrassTuft = new THREE.MeshToonMaterial({ color: 0x56cc45, gradientMap: rampSoft, side: THREE.DoubleSide });
      this.matCliffRock = new THREE.MeshToonMaterial({ color: 0x5c6b7c, gradientMap: ramp });
      this.matDarkRock = new THREE.MeshToonMaterial({ color: 0x445160, gradientMap: ramp });
      this.matCarvedStone = new THREE.MeshToonMaterial({ color: 0x8694a3, gradientMap: ramp });
      this.matWarmStone = new THREE.MeshToonMaterial({ color: 0xc9b597, gradientMap: ramp });
      this.matWood = new THREE.MeshToonMaterial({ color: 0x945c32, gradientMap: ramp });
      this.matDarkWood = new THREE.MeshToonMaterial({ color: 0x59341b, gradientMap: ramp });
      this.matRoof = new THREE.MeshToonMaterial({ color: 0xd14c38, gradientMap: ramp });
      this.matRoofSlate = new THREE.MeshToonMaterial({ color: 0x3a5b75, gradientMap: ramp });
      this.matIron = new THREE.MeshStandardMaterial({
        color: 0x323b45,
        roughness: 0.32,
        metalness: 0.78,
        envMapIntensity: 1.25,
      });
      this.matCoralCue = new THREE.MeshToonMaterial({
        color: 0xf24e6b,
        emissive: 0x691424,
        emissiveIntensity: 0.24,
        gradientMap: rampSoft,
      });
      this.matAmberGlow = new THREE.MeshBasicMaterial({ color: 0xffdc78 });
      this.matTentWarm = new THREE.MeshStandardMaterial({ color: 0xc45627, roughness: 1, side: THREE.DoubleSide });
      this.matTentTeal = new THREE.MeshToonMaterial({ color: 0x26857e, gradientMap: rampSoft, side: THREE.DoubleSide });
      this.matCream = new THREE.MeshToonMaterial({ color: 0xf0e5ce, gradientMap: rampSoft, side: THREE.DoubleSide });
      this.matPaper = new THREE.MeshToonMaterial({
        color: 0xfff6e0,
        emissive: 0xffd480,
        emissiveIntensity: 0.34,
        gradientMap: rampSoft,
      });

      this.lightPoolTex = this._createLightPoolTexture();
    }

    _createLightPoolTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const ctx = window.QuietAscent.canvas2D(canvas);
      const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
      grad.addColorStop(0.0, 'rgba(255, 240, 175, 0.78)');
      grad.addColorStop(0.36, 'rgba(255, 212, 112, 0.48)');
      grad.addColorStop(0.7, 'rgba(255, 182, 74, 0.16)');
      grad.addColorStop(1.0, 'rgba(255, 165, 60, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
      const tex = new THREE.CanvasTexture(canvas);
      tex.encoding = THREE.sRGBEncoding;
      return tex;
    }

    _addTrailFork(x: number, z: number, left: string | null, right: string | null, yaw = 0) {
      const group = new THREE.Group();
      const post = new THREE.Mesh(new THREE.BoxGeometry(.12,2.12,.12),this.matDarkWood);
      post.position.y = 1.02;
      post.castShadow = true;
      group.add(post);

      const iron = new THREE.MeshStandardMaterial({color:0x53443a,roughness:.68,metalness:.42});
      for (const [direction,name,height] of [[-1,left,1.84],[1,right,left ? 1.5 : 1.8]] as [number, string | null, number][]) {
        if (!name) continue;
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 184;
        const ctx = window.QuietAscent.canvas2D(canvas);
        ctx.fillStyle = direction<0 ? '#865235' : '#77452e';
        ctx.fillRect(0,0,1024,184);
        // Follow the grain around a knot near the square end of each plank.
        const knot = direction<0 ? 885 : 123;
        for (let row=0;row<184;row+=2) {
          const phase = row*13.73+direction;
          ctx.fillStyle = Math.sin(phase)>0 ? '#ffdc9428' : '#31170d40';
          for (let u=0;u<1024;u+=4) {
            const bend = Math.exp(-(((u-knot)/68)**2 + ((row-44)/28)**2));
            const v = row+2*Math.sin(u*.016+row*.09)+.9*Math.sin(phase+u*.07)+(row-44)*bend;
            ctx.fillRect(u,v,4,1.5);
          }
        }
        ctx.textAlign='center';
        ctx.textBaseline='middle';
        ctx.font='bold 105px "Arial Narrow", sans-serif';
        for (const [offset,color] of [[-3,'#382013'],[1,'#fff0c9']] as [number, string][]) {
          ctx.fillStyle=color;
          ctx.fillText(name.toUpperCase(),512-direction*74,96+offset,750);
          // A small chevron follows the cut end.
          for(let i=0;i<38;i++) {
            const u=512+direction*(443-i);
            ctx.fillRect(u,82-i+offset,2,19);
            ctx.fillRect(u,82+i+offset,2,19);
          }
        }
        const map=new THREE.CanvasTexture(canvas);
        map.encoding=THREE.sRGBEncoding;
        map.anisotropy=4;
        const wood=new THREE.MeshStandardMaterial({map,roughness:.95,emissiveMap:map,
          emissive:0xffffff,emissiveIntensity:.42,side:THREE.DoubleSide});

        // Cut the arrow through the full thickness, with matching grain on the edges.
        const outline=[[-.775,-.135],[.60,-.135],[.775,0],[.60,.135],[-.775,.135]];
        const positions: number[] = [], uv: number[] = [];
        function vertex(i: number, depth: number) {
          const [u,v]=outline[i];
          positions.push(direction*u,v,depth);
          // The back is bare wood, cut from above the lettering.
          uv.push(.5+direction*u/1.55,depth>0 ? .5+v/.27 : .9+v/1.5);
        }
        for (const depth of [.035,-.035]) {
          for(const i of [0,1,2,0,2,3,0,3,4]) vertex(i,depth);
        }
        for(let i=0;i<5;i++) {
          const j=(i+1)%5;
          vertex(i,.035); vertex(j,.035); vertex(j,-.035);
          vertex(i,.035); vertex(j,-.035); vertex(i,-.035);
        }
        const geometry=new THREE.BufferGeometry();
        geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
        geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
        geometry.computeVertexNormals();
        const board=new THREE.Mesh(geometry,wood);
        board.position.set(direction*.23,height,.06+.035-.006); // Let into the post a little, never flush with it
        board.castShadow=board.receiveShadow=true;
        group.add(board);
        for(const dy of [-.104,.104]) {
          const bolt=new THREE.Mesh(new THREE.CylinderGeometry(.014,.018,.014,6),iron);
          bolt.rotation.x=Math.PI/2;
          bolt.position.set(0,height+dy,.136);
          group.add(bolt);
        }
      }
      this.builder.mountGround(group,{
        id:'trail-fork',x,z,rotY:yaw,embed:.05,layer:'prop',propType:'signpost',
        trackProp:true,solid:true,height:2.08,footprint:{type:'circle',radius:.09},
      });
    }

    _addBench(pos: XZ, rotY = 0) {
      const g = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 2.0), this.matWood);
      seat.position.y = 0.48;
      seat.castShadow = true;
      const legA = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.14), this.matDarkWood);
      legA.position.set(0, 0.24, -0.78);
      const legB = legA.clone();
      legB.position.z = 0.78;
      g.add(seat, legA, legB);

      this.builder.mountGround(g, {
        x: pos.x,
        z: pos.z,
        rotY,
        embed: 0.02,
        layer: 'prop',
        solid: true,
        height: 0.7,
        footprint: { type: 'box', halfW: 0.32, halfD: 1.05 },
      });
    }

    _canvasTent(fly: THREE.Material, camp: number) {
      const group = new THREE.Group();
      const V = THREE.Vector3;
      const cloth = (color: number) => new THREE.MeshStandardMaterial({color, roughness: 1, side: THREE.DoubleSide});
      const binding = cloth(0x493632), lining = cloth(0x211e24), cord = cloth(0xd3b57d);
      const panel = (material: THREE.Material, cols: number, rows: number, sample: (u: number, v: number) => THREE.Vector3) => {
        const xyz: number[] = [], indices: number[] = [];
        for (let j=0; j<=rows; j++) for (let i=0; i<=cols; i++) {
          const p = sample(i/cols,j/rows);
          xyz.push(p.x,p.y,p.z);
          if (i && j) {
            const d = j*(cols+1)+i, a = d-cols-2;
            indices.push(a,a+1,d, a,d,d-1);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo,material);
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh);
      };
      const pole = (a: THREE.Vector3, b: THREE.Vector3, r: number, material: THREE.Material) => {
        const delta = b.clone().sub(a);
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r,r,delta.length(),6),material);
        mesh.quaternion.setFromUnitVectors(new V(0,1,0),delta.normalize());
        mesh.position.lerpVectors(a,b,.5);
        group.add(mesh);
      };

      // t runs from the low foot of the tent to the taller entrance.
      // Each side hangs from the same ridgeline and pulls out at the pegs.
      const roof = (side: number,u: number,t: number) => {
        const sag = Math.sin(Math.PI*t), bow = Math.sin(Math.PI*u);
        const crease = .036*bow*Math.sin(17*t+side*6*u+camp)*(.4+.6*u);
        const shoulder = (.13-.08*sag)*bow+crease;
        const ridge = 1.23+.43*t-(camp?.17:.12)*sag;
        return new V(
          (.14*t-.08)*(1-u)+side*(u*(.87+.17*t-.13*sag)+shoulder),
          ridge*(1-u)+.12*bow+.08*u*sag+crease,
          -1.22+2.44*t+.13*u*(2*t-1)+side*.07*u
        );
      };
      for (const side of [-1,1]) {
        panel(fly,16,24,(u,v)=>roof(side,u,v));
        panel(binding,2,24,(u: number,v)=>{
          const p=roof(side,.91+.09*u,v);
          p.x+=side*.008;
          return p;
        });
        for (const t of [0,1]) {
          const end=roof(side,1,t);
          const peg=end.clone().add(new V(side*.27,.08,t?.17:-.17));
          pole(roof(side,.86,t),peg,.012,cord);
          pole(peg.clone().add(new V(0,-.1,0)),peg,.024,binding);
        }
        // Recessed inner tent, with a flap gathered to one side of the opening.
        panel(fly,6,16,(u: number,v)=>roof(side,v,0).lerp(roof(-side,v,0),u*.5));
        panel(fly,8,16,(u: number,v: number)=>{
          const edge=roof(side,v,1);
          const gather = Math.sin(Math.PI*v);
          const opening = side<0 ? .58*v+.32*gather : .36*v+.04*gather;
          const fold=new V(.06+side*opening,edge.y,1.22+.13*v-.13*gather);
          if (!v) return edge;
          edge.lerp(fold,u);
          edge.z+=.045*Math.sin(u*11)*Math.sin(Math.PI*v);
          return edge;
        });
      }
      // A folded groundsheet and a bedroll break up the deep entrance shadow.
      const mat = new THREE.Mesh(new THREE.BoxGeometry(1.32,.075,.52),cloth(0x56443a));
      mat.position.set(0,.086,1.04);
      group.add(mat);
      pole(new V(-.55,.21,1.08),new V(-.08,.21,1.04),.12,cloth(0x537469));
      panel(lining,12,16,(u,v)=>roof(-1,v,.89).lerp(roof(1,v,.89),u));
      panel(binding,24,2,(t,u: number)=>roof(u>.5?1:-1,.021*Math.abs(u*2-1),t).add(new V(0,.009,0)));
      for(const t of [0,1]){
        const top=roof(1,0,t);
        pole(new V(top.x-.04,0,top.z),top.clone().add(new V(0,.085,0)),.029,binding);
      }
      return group;
    }

    _addCampsiteFurnishings(cfg: CampsiteConfig) {
      const { id, name, elevationLabel, pos, tentOffset, tentRot, tentMat, fireOffset, spawnPos, triggerRadius } = cfg;

      const campGroup = new THREE.Group();
      campGroup.position.copy(pos);

      if (tentOffset) {
        const tentGroup = this._canvasTent(tentMat || this.matTentWarm,id);
        this.builder.mountGround(tentGroup, {
          id: `camp-${id}-tent`,
          x: pos.x + tentOffset.x,
          z: pos.z + tentOffset.z,
          rotY: tentRot ?? (id ? 1.88 : 1.31),
          embed: 0.04,
          layer: 'structure',
          solid: true,
          height: 2.0,
          footprint: { type: 'circle', radius: 1.2 },
          conflictPolicy: 'warn',
        });
      }

      // Crackling Campfire (individually grounded via WorldBuilder!)
      const fireGroup = new THREE.Group();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), this.matCliffRock);
        rock.position.set(Math.cos(a) * 0.54, 0.08, Math.sin(a) * 0.54);
        fireGroup.add(rock);
      }
      const log1 = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.76, 6), this.matDarkWood);
      log1.rotation.z = Math.PI / 2;
      log1.rotation.y = 0.52;
      log1.position.y = 0.1;
      const log2 = log1.clone();
      log2.rotation.y = -0.6;
      fireGroup.add(log1, log2);

      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 0.62, 8),
        new THREE.MeshBasicMaterial({ color: 0xffa63d })
      );
      flame.position.y = 0.36;
      fireGroup.add(flame);

      const innerFlame = new THREE.Mesh(
        new THREE.ConeGeometry(0.13, 0.38, 7),
        new THREE.MeshBasicMaterial({ color: 0xfff2ad })
      );
      innerFlame.position.y = 0.3;
      fireGroup.add(innerFlame);

      const emberBed = new THREE.Mesh(
        new THREE.CircleGeometry(0.46, 14),
        new THREE.MeshBasicMaterial({ color: 0xff621f })
      );
      emberBed.rotation.x = -Math.PI / 2;
      emberBed.position.y = 0.03;
      fireGroup.add(emberBed);

      const fireGlowGeo = new THREE.CircleGeometry(2.3, 24);
      fireGlowGeo.rotateX(-Math.PI / 2);
      const fireGlow = new THREE.Mesh(
        fireGlowGeo,
        new THREE.MeshBasicMaterial({
          map: this.lightPoolTex,
          color: 0xffb259,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      fireGlow.position.y = 0.04;
      fireGroup.add(fireGlow);

      const mountedFire = this.builder.mountGround(fireGroup, {
        id: `camp-${id}-fire`,
        x: pos.x + fireOffset.x,
        z: pos.z + fireOffset.z,
        embed: 0.02,
        freeze: false,
        layer: 'structure',
        solid: true,
        height: 0.85,
        footprint: { type: 'circle', radius: 0.62 },
        conflictPolicy: 'warn',
      });
      const fireWorld = mountedFire ? mountedFire.pos : pos.clone().add(fireOffset);
      const fireWorldPos = fireWorld.clone().add(new THREE.Vector3(0, 0.95, 0));
      this._registerVirtualLight(fireWorldPos, 0xffa04a, 1.25, 14, 1.5, id * 1.9);
      this.campFlames.push({ flame, innerFlame, phase: id * 1.9 });

      for (let i = 0; i < 6; i++) {
        const ember = new THREE.Mesh(
          this._sharedEmberGeo,
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? 0xffe4b8 : 0xffb35c,
            transparent: true,
            opacity: 0.6,
          })
        );
        this.builder.mountAir(ember);
        this.fireParticles.push({
          mesh: ember,
          origin: fireWorld.clone(),
          offset: i / 6,
          speed: 0.24 + (i % 3) * 0.05,
        });
      }

      this.scene.add(campGroup);

      this.campsites.push({
        id,
        name,
        pos: pos.clone(),
        spawnPos: spawnPos.clone(),
        lookTarget: cfg.lookTarget,
        triggerRadius: triggerRadius || 6.5,
        gate: cfg.gate,
        visited: id === 0,
      });
    }

    // One fractured mass. Keep the landing at the physics datum, then break
    // the shoulders into sloping faces that run down into the local bed.
    _addOutcrop(pos: { x: number; y: number; z: number }, radius: number) {
      const outerRadius = radius * 1.5;
      const rock = this.builder.mountExtruded(
        (depth: number) => {
          const vertices: number[] = [], clearance: number[] = [];
          const phase = pos.x * 2.31 + pos.z * .81;
          const count = 7 + Math.floor(4*Math.abs(Math.sin(phase)));
          type P3 = { x: number; y: number; z: number };
          const ring: P3[] = [], skirt: P3[] = [], foot: P3[] = [];
          const point = (x: number, y: number, z: number): P3 => ({x,y,z});
          const peak = point(0,0,0);
          for (let i=0;i<count;i++) {
            const angle = phase+i*2*Math.PI/count;
            const dx = radius*Math.cos(angle), dz = radius*Math.sin(angle);
            const split = Math.sin(3*angle+phase);
            // Long and short axes follow each fracture, independent of the current.
            const axis = Math.cos(2*angle-phase);
            const edge = .965+.145*axis+.075*split+.04*Math.cos(4*angle);
            const spread = 1.29+.18*Math.cos(5*angle-phase);
            ring.push(point(dx*edge,0,dz*edge));
            const shoulder=Math.max(edge+.035,1.08+.15*Math.sin(2*angle+phase));
            skirt.push(point(dx*shoulder,-Math.min(depth*.55,radius*(.29+.21*split)),dz*shoulder));
            foot.push(point(dx*spread,-depth,dz*spread));
          }
          const face = (...points: P3[]) => {
            for (const {x,y,z} of points) {
              vertices.push(x,y,z);
              clearance.push(pos.y+y-this.world.graph.stage(pos.x+x,pos.z+z),0);
            }
          };
          for (let i=0;i<count;i++) {
            const j=(i+1)%count;
            face(peak,ring[j],ring[i]);
            for (const [high,low] of [[ring,skirt],[skirt,foot]]) {
              face(high[i],high[j],low[i]);
              face(low[i],high[j],low[j]);
            }
          }
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
          geometry.setAttribute('uv',new THREE.Float32BufferAttribute(clearance,2));
          geometry.computeVertexNormals();
          const mesh = new THREE.Mesh(geometry,this.world.riverStoneMaterial || this.world.stoneMaterial);
          mesh.castShadow = mesh.receiveShadow = true;
          this.cameraOccluders.push(mesh);
          const group = new THREE.Group();
          group.add(mesh);
          return group;
        },
        {
          type: 'cylinder',
          x: pos.x,
          z: pos.z,
          topY: pos.y,
          radius,
          outerRadius,
          minDepth: 1.2,
          surface: 'stone',
        }
      );
      // Reserve the flared stone base, which is wider than its walkable cap.
      if (!rock) return null;
      rock.clearanceRadius = outerRadius;
      return rock;
    }

    _addGearShed({ id, x, z, rotY }: { id: string; x: number; z: number; rotY: number }) {
      const shed = new THREE.Group();

      const shedBody = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.2, 3.0), this.matWood);
      shedBody.position.y = 1.1;
      shedBody.castShadow = true;
      shedBody.receiveShadow = true;
      shed.add(shedBody);

      if (this.textures && this.textures.softShadowTex) {
        const shedAo = new THREE.Mesh(
          new THREE.PlaneGeometry(5.6, 4.8),
          new THREE.MeshBasicMaterial({
            map: this.textures.softShadowTex,
            transparent: true,
            opacity: 0.4,
            depthWrite: false,
          })
        );
        shedAo.rotation.x = -Math.PI / 2;
        shedAo.position.y = 0.03;
        shed.add(shedAo);
      }

      const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.28, 3.6), this.matRoofSlate);
      shedRoof.position.set(0, 2.45, 0);
      shedRoof.rotation.x = 0.16;
      shedRoof.castShadow = true;
      shed.add(shedRoof);

      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.72, 0.85), this.matDarkWood);
      crate.position.set(-1.6, 0.36, 1.9);
      crate.rotation.y = 0.25;
      crate.castShadow = true;
      shed.add(crate);

      const shedWindow = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 0.14), this.matAmberGlow);
      shedWindow.position.set(0.6, 1.45, 1.5);
      shed.add(shedWindow);

      this.builder.mountGround(shed, {
        id,
        x,
        z,
        rotY,
        layer: 'structure',
        solid: true,
        height: 4.0,
        footprint: { type: 'box', halfW: 2.15, halfD: 1.75 },
        foundation: { material: this.matCliffRock, extraDepth: 0.45 },
        conflictPolicy: 'warn',
      });
    }

    update(dt: number, time: number, playerPos?: THREE.Vector3) {
      for (const cf of this.campFlames) {
        const flicker = Math.sin(time * 9.5 + cf.phase) * 0.14 + Math.sin(time * 16 + cf.phase * 2) * 0.08;
        cf.flame.scale.set(1 + flicker * 0.25, 1 + flicker * 0.45, 1 + flicker * 0.25);
        cf.innerFlame.scale.set(1 - flicker * 0.15, 1 + flicker * 0.35, 1 - flicker * 0.15);
      }

      if (playerPos && this.virtualLights.length > 0) {
        const best: (VirtualLight | null)[] = [null, null, null];
        const bestD2 = [Infinity, Infinity, Infinity];
        for (let i = 0; i < this.virtualLights.length; i++) {
          const vl = this.virtualLights[i];
          const dx = vl.pos.x - playerPos.x;
          const dy = vl.pos.y - playerPos.y;
          const dz = vl.pos.z - playerPos.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < bestD2[2]) {
            if (d2 < bestD2[0]) {
              bestD2[2] = bestD2[1]; best[2] = best[1];
              bestD2[1] = bestD2[0]; best[1] = best[0];
              bestD2[0] = d2; best[0] = vl;
            } else if (d2 < bestD2[1]) {
              bestD2[2] = bestD2[1]; best[2] = best[1];
              bestD2[1] = d2; best[1] = vl;
            } else {
              bestD2[2] = d2; best[2] = vl;
            }
          }
        }
        for (let i = 0; i < this.activeLightPool.length; i++) {
          const pl = this.activeLightPool[i];
          const vl = best[i];
          if (vl && bestD2[i] < 1600) {
            pl.position.copy(vl.pos);
            pl.color.copy(vl.color);
            pl.distance = vl.distance;
            pl.decay = vl.decay;
            const flk =
              vl.flickerPhase !== null
                ? Math.sin(time * 9.5 + vl.flickerPhase) * 0.14 + Math.sin(time * 16 + vl.flickerPhase * 2) * 0.08
                : 0;
            const dist = Math.sqrt(bestD2[i]);
            const fade = dist > 30 ? Math.max(0, 1 - (dist - 30) / 10) : 1;
            pl.intensity = (vl.baseIntensity + flk) * fade;
          } else {
            pl.intensity = 0;
          }
        }
      }

      for (const fp of this.fireParticles) {
        const t = (time * fp.speed + fp.offset) % 1;
        fp.mesh.position.set(
          fp.origin.x + Math.sin(time * 2.2 + fp.offset * 10) * 0.25,
          fp.origin.y + 0.3 + t * 2.4,
          fp.origin.z + Math.cos(time * 1.9 + fp.offset * 10) * 0.25
        );
        fp.mesh.scale.setScalar(Math.max(0.12, (1 - t) * 0.9));
        (fp.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.58;
      }

      for (const sm of this.chimneySmoke) {
        const t = (time * (sm.plume ? .045 : .22) + sm.offset) % 1;
        if (sm.plume) {
          // A tall campfire column that leans on the evening wind.
          sm.mesh.position.set(sm.origin.x + 8 * t * t + 1.8 * Math.sin(time * .5 + sm.offset * 23) * t,
            sm.origin.y + 34 * t ** 1.4, sm.origin.z + 2.4 * t * t + 1.2 * Math.cos(time * .4 + sm.offset * 31) * t);
          sm.mesh.scale.setScalar((.8 + t * 9) * (1 + .35 * Math.sin(sm.offset * 57)));
          (sm.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, t * 9) * (1 - t) * .74;
          continue;
        }
        sm.mesh.position.set(
          sm.origin.x + Math.sin(time * 1.1 + sm.offset * 6) * 0.35 + t * 1.2,
          sm.origin.y + t * 10.5,
          sm.origin.z + Math.cos(time * 0.9 + sm.offset * 6) * 0.3
        );
        sm.mesh.scale.setScalar(1.25 + t * 3.6);
        (sm.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.62;
      }

      for (const sp of this.noteSparkles) {
        if (sp.interactable && sp.interactable.read) {
          sp.mesh.visible = false;
          continue;
        }
        sp.mesh.visible = true;
        const t = (time * 0.34 + sp.offset) % 1;
        const ang = time * 1.4 + sp.offset * Math.PI * 2;
        sp.mesh.position.set(
          sp.origin.x + Math.cos(ang) * 0.28,
          sp.origin.y + 0.78 + t * 0.95,
          sp.origin.z + Math.sin(ang) * 0.28
        );
        sp.mesh.scale.setScalar(Math.sin(t * Math.PI) * 1.1 + 0.2);
        (sp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(t * Math.PI) * 0.8;
      }

      for (const p of this.pennants) {
        p.mesh.rotation.z = Math.sin(time * 4.2 + p.phase) * 0.22;
      }

      for (const lp of this.lightPools) {
        const pulse = 1 + Math.sin(time * 4.8 + lp.phase) * 0.08;
        lp.poolMat.opacity = lp.basePoolOpacity * pulse;
        lp.beamMat.opacity = lp.baseBeamOpacity * pulse;
      }

      // Thin the waterfall curtain when the follow camera looks through it into the secret cave.
      const behindFalls = playerPos && this.world.graph.insideCave(playerPos);
      for (const mat of this.waterfallMaterials) {
        if (mat.uniforms && mat.uniforms.uVeil) {
          mat.uniforms.uVeil.value += ((behindFalls ? .18 : 1) - mat.uniforms.uVeil.value) * Math.min(1, dt * 8);
        }
        if (mat.uniforms && mat.uniforms.uTime) mat.uniforms.uTime.value = time;
      }

      for (const m of this.waterfallMist) {
        const t = (time * m.speed + m.offset) % 1;
        m.mesh.position.set(
          m.origin.x + Math.sin(time * 1.4 + m.offset * 8) * 0.45 + m.driftX * t,
          m.origin.y + t * m.rise,
          m.origin.z + Math.cos(time * 1.2 + m.offset * 8) * 0.45 + m.driftZ * t
        );
        m.mesh.scale.setScalar(m.baseScale * (0.55 + t * 1.35));
        (m.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(t * Math.PI) * 0.34;
      }

      for (const rp of this.waterfallRipples) {
        const t = (time * 0.55 + rp.offset) % 1;
        rp.mesh.scale.setScalar(0.35 + t * 1.85);
        (rp.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.52;
      }
    }
  }

  return Phase1Level;
}
window.QuietAscent.Phase1Level = createLevelModule();

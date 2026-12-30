// Headless level invariant validator (runs with macOS JavaScriptCore `jsc` or Node.js).
// Instantiates MountainWorld + Phase1Level with a minimal Three.js math/scene shim
// and runs QuietAscent.Placement.validateLevel(world, level).

(function () {
  // Minimal Three.js shim sufficient to construct MountainWorld & Phase1Level headlessly.
  const MathUtils = {
    clamp(x, a, b) { return Math.max(a, Math.min(b, x)); },
    lerp(a, b, t) { return a + (b - a) * t; },
    smoothstep(x, min, max) {
      if (x <= min) return 0;
      if (x >= max) return 1;
      const t = (x - min) / (max - min);
      return t * t * (3 - 2 * t);
    },
  };

  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    setY(y) { this.y = y; return this; }
    setScalar(s) { this.x = s; this.y = s; this.z = s; return this; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    clone() { return new Vector3(this.x, this.y, this.z); }
    add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
    addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
    sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
    subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this; }
    lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; }
    lerpVectors(a, b, t) { this.x = a.x + (b.x - a.x) * t; this.y = a.y + (b.y - a.y) * t; this.z = a.z + (b.z - a.z) * t; return this; }
    length() { return Math.hypot(this.x, this.y, this.z); }
    lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
    distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
    dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
    multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
    normalize() { const l = this.length() || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
    applyAxisAngle(axis, angle) {
      const c = Math.cos(angle), s = Math.sin(angle);
      const x = this.x, z = this.z;
      this.x = x * c + z * s;
      this.z = -x * s + z * c;
      return this;
    }
  }

  class Euler {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  }

  class Quaternion {
    constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
    identity() { this.x = 0; this.y = 0; this.z = 0; this.w = 1; return this; }
    copy(q) { this.x = q.x; this.y = q.y; this.z = q.z; this.w = q.w; return this; }
    setFromEuler() { return this; }
    setFromAxisAngle() { return this; }
    setFromUnitVectors() { return this; }
  }

  class Matrix4 {
    makeScale() { return this; }
    setPosition() { return this; }
    compose() { return this; }
    makeTranslation() { return this; }
    clone() { return new Matrix4(); }
  }

  class Color {
    constructor(hex = 0xffffff) { this.r = 1; this.g = 1; this.b = 1; this._hex = hex; }
    clone() { return new Color(this._hex); }
    getHex() { return this._hex; }
    lerp() { return this; }
    lerpColors() { return this; }
    multiplyScalar() { return this; }
  }

  class Box3 {
    constructor(min = new Vector3(), max = new Vector3()) { this.min = min; this.max = max; }
    distanceToPoint(p) {
      const cx = Math.max(this.min.x, Math.min(this.max.x, p.x));
      const cy = Math.max(this.min.y, Math.min(this.max.y, p.y));
      const cz = Math.max(this.min.z, Math.min(this.max.z, p.z));
      return Math.hypot(p.x - cx, p.y - cy, p.z - cz);
    }
  }
  class Frustum {
    setFromProjectionMatrix() { return this; }
    intersectsBox() { return true; }
  }

  class BufferAttribute {
    constructor(arr, itemSize) { this.array = arr; this.itemSize = itemSize; this.count = arr.length / itemSize; }
    getX(i) { return this.array[i * this.itemSize]; }
    getY(i) { return this.array[i * this.itemSize + 1]; }
    getZ(i) { return this.array[i * this.itemSize + 2]; }
    setX(i, v) { this.array[i * this.itemSize] = v; }
    setY(i, v) { this.array[i * this.itemSize + 1] = v; }
    setZ(i, v) { this.array[i * this.itemSize + 2] = v; }
    setXYZ(i, x, y, z) { this.array[i * this.itemSize] = x; this.array[i * this.itemSize + 1] = y; this.array[i * this.itemSize + 2] = z; }
  }

  class BufferGeometry {
    constructor() {
      this.attributes = { position: new BufferAttribute(new Float32Array(18), 3) };
      this.index = null;
    }
    rotateX(angle) {
      const c = Math.cos(angle), s = Math.sin(angle);
      const p = this.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), z = p.getZ(i);
        p.setY(i, y * c - z * s);
        p.setZ(i, y * s + z * c);
      }
      return this;
    }
    rotateY(angle) {
      const c = Math.cos(angle), s = Math.sin(angle);
      const p = this.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        p.setX(i, x * c + z * s);
        p.setZ(i, -x * s + z * c);
      }
      return this;
    }
    translate(tx, ty, tz) {
      const p = this.attributes.position;
      for (let i = 0; i < p.count; i++) {
        p.setX(i, p.getX(i) + tx);
        p.setY(i, p.getY(i) + ty);
        p.setZ(i, p.getZ(i) + tz);
      }
      return this;
    }
    setAttribute(k, v) { this.attributes[k] = v; }
    setIndex(indices) {
      this.index = Array.isArray(indices) ? new BufferAttribute(indices, 1) : indices;
    }
    computeVertexNormals() {}
    toNonIndexed() { return this; }
  }

  // Keep the actual corner coordinates so boardwalk cuts can be tested headlessly.
  class BoxGeometry extends BufferGeometry {
    constructor(w = 1, h = 1, d = 1) {
      super();
      const corners = [];
      for (const x of [-w / 2, w / 2]) for (const y of [-h / 2, h / 2]) {
        for (const z of [-d / 2, d / 2]) corners.push(x, y, z);
      }
      this.attributes.position = new BufferAttribute(new Float32Array(corners), 3);
      this.setIndex([2,3,6, 6,3,7, 0,4,1, 1,4,5,
        0,1,2, 2,1,3, 4,6,5, 5,6,7, 0,2,4, 4,2,6, 1,5,3, 3,5,7]);
    }
  }

  class PlaneGeometry extends BufferGeometry {
    constructor(width = 1, height = 1, widthSegments = 1, heightSegments = 1) {
      super();
      const gridX = Math.floor(widthSegments);
      const gridY = Math.floor(heightSegments);
      const gridX1 = gridX + 1;
      const gridY1 = gridY + 1;
      const segW = width / gridX;
      const segH = height / gridY;
      const halfW = width / 2;
      const halfH = height / 2;
      const verts = new Float32Array(gridX1 * gridY1 * 3);
      let offset = 0;
      for (let iy = 0; iy < gridY1; iy++) {
        const y = iy * segH - halfH;
        for (let ix = 0; ix < gridX1; ix++) {
          verts[offset++] = ix * segW - halfW;
          verts[offset++] = -y;
          verts[offset++] = 0;
        }
      }
      this.attributes.position = new BufferAttribute(verts, 3);
      // Match the diagonal and winding of THREE.PlaneGeometry.
      const indices = new Uint32Array(gridX*gridY*6);
      let f=0;
      for (let y=0;y<gridY;y++) for (let x=0;x<gridX;x++) {
        const a=y*gridX1+x, b=a+gridX1;
        indices[f++]=a; indices[f++]=b; indices[f++]=a+1;
        indices[f++]=b; indices[f++]=b+1; indices[f++]=a+1;
      }
      this.index = new BufferAttribute(indices,1);
    }
  }

  class Shape {
    moveTo() {} lineTo() {} absarc() {} closePath() {}
  }

  class Object3D {
    constructor() {
      this.position = new Vector3();
      this.rotation = new Euler();
      this.quaternion = new Quaternion();
      this.scale = new Vector3(1, 1, 1);
      this.children = [];
      this.visible = true;
      this.matrixAutoUpdate = true;
    }
    add(...objs) {
      for (const o of objs) {
        if (o) { o.parent = this; this.children.push(o); }
      }
      return this;
    }
    localToWorld(v) {
      const {x,y,z} = this.rotation;
      v.set(v.x*this.scale.x,v.y*this.scale.y,v.z*this.scale.z);
      v.set(v.x*Math.cos(z)-v.y*Math.sin(z),v.x*Math.sin(z)+v.y*Math.cos(z),v.z);
      v.set(v.x*Math.cos(y)+v.z*Math.sin(y),v.y,v.z*Math.cos(y)-v.x*Math.sin(y));
      v.set(v.x,v.y*Math.cos(x)-v.z*Math.sin(x),v.y*Math.sin(x)+v.z*Math.cos(x)).add(this.position);
      return this.parent ? this.parent.localToWorld(v) : v;
    }
    lookAt() {}
    updateMatrix() {}
    updateMatrixWorld() {}
    traverse(fn) { fn(this); for (const c of this.children) if (c && c.traverse) c.traverse(fn); }
    clone() {
      const c = new Object3D();
      c.position.copy(this.position);
      return c;
    }
  }

  class Mesh extends Object3D {
    constructor(geo, mat) { super(); this.isMesh = true; this.geometry = geo; this.material = mat; }
  }

  class InstancedMesh extends Mesh {
    constructor(geo, mat, count) { super(geo, mat); this.count = count; this.instanceMatrix = { needsUpdate: false }; }
    setMatrixAt() {}
  }

  class Light extends Object3D {
    constructor() {
      super();
      this.target = new Object3D();
      this.shadow = { mapSize: { set() {} }, camera: { updateProjectionMatrix() {} } };
    }
  }

  class Material { constructor(opts = {}) { Object.assign(this, opts); } }
  class Texture { constructor() {} }

  globalThis.THREE = {
    MathUtils,
    Vector3,
    Euler,
    Quaternion,
    Matrix4,
    Color,
    Box3,
    Frustum,
    Float32BufferAttribute: BufferAttribute,
    BufferGeometry,
    PlaneGeometry,
    SphereGeometry: BufferGeometry,
    BoxGeometry,
    CylinderGeometry: BufferGeometry,
    ConeGeometry: BufferGeometry,
    IcosahedronGeometry: BufferGeometry,
    DodecahedronGeometry: BufferGeometry,
    OctahedronGeometry: BufferGeometry,
    CircleGeometry: BufferGeometry,
    RingGeometry: BufferGeometry,
    TorusGeometry: BufferGeometry,
    ExtrudeGeometry: BufferGeometry,
    Shape,
    FogExp2: class FogExp2 { constructor(color, density) { this.color = color; this.density = density; } },
    Object3D,
    Group: Object3D,
    Scene: Object3D,
    Mesh,
    InstancedMesh,
    HemisphereLight: Light,
    DirectionalLight: Light,
    PointLight: Light,
    MeshToonMaterial: Material,
    MeshStandardMaterial: Material,
    MeshBasicMaterial: Material,
    ShaderMaterial: Material,
    CanvasTexture: Texture,
    DoubleSide: 2,
    BackSide: 1,
    AdditiveBlending: 2,
    sRGBEncoding: 3001,
    LinearMipmapLinearFilter: 1008,
    LinearFilter: 1006,
  };

  globalThis.document = {
    querySelector() { return null; },
    createElement() {
      return {
        width: 128,
        height: 128,
        getContext() {
          return {
            createRadialGradient() { return { addColorStop() {} }; },
            createLinearGradient() { return { addColorStop() {} }; },
            fillRect() {},
            fillText() {},
            clearRect() {},
            strokeRect() {},
            save() {},
            restore() {},
            drawImage() {},
          };
        },
      };
    },
  };

  globalThis.window = globalThis;
  window.addEventListener = () => {};

  // Load landscape data with THREE hidden to guarantee level definitions stay pure data.
  const savedThree = globalThis.THREE;
  globalThis.THREE = undefined;
  if (typeof load === 'function') {
    load('js/landscape.js');
  } else {
    const fs = require('fs');
    const vm = require('vm');
    vm.runInThisContext(fs.readFileSync('js/landscape.js', 'utf8'), { filename: 'js/landscape.js' });
  }
  globalThis.THREE = savedThree;

  // Load remaining game modules in the same order as index.html
  if (typeof load === 'function') {
    load('js/placement.js');
    load('js/builder.js');
    load('js/landforms.js');
    load('js/world.js');
    load('js/level.js');
    load('js/ui.js');
    load('js/main.js');
  } else {
    const fs = require('fs');
    const vm = require('vm');
    for (const file of ['js/placement.js', 'js/builder.js', 'js/landforms.js', 'js/world.js', 'js/level.js', 'js/ui.js', 'js/main.js']) {
      vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file });
    }
  }

  const QA = globalThis.QuietAscent;
  // Verify landscape authoring data contains no functions or Three.js objects.
  (function assertPureData(value, path) {
    if (value === null || typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') return;
    if (typeof value === 'function') throw new Error(`Landscape data contains a function at ${path}`);
    if (Array.isArray(value)) {
      value.forEach((v, i) => assertPureData(v, `${path}[${i}]`));
      return;
    }
    if (Object.getPrototypeOf(value) !== Object.prototype) {
      throw new Error(`Landscape data contains a non-plain object at ${path}`);
    }
    for (const [k, v] of Object.entries(value)) assertPureData(v, `${path}.${k}`);
  })(QA.landscape, 'landscape');
  const scene = new THREE.Scene();
  const world = new QA.MountainWorld(scene, null);
  const level = new QA.Phase1Level(scene, world, null);
  const errors = QA.Placement.validateLevel(world, level);
  // Exercise movement and jump physics, without a renderer.
  const game = Object.create(QA.QuietAscentGame.prototype);
  const silent = new Proxy({}, { get: () => () => {} });
  Object.assign(game, {
    world, level, allWallColliders: [...level.wallColliders, ...world.wallColliders],
    _gridCellSize: 12, _wallGrid: new Map(), _platGrid: new Map(),
    _camFwd: new Vector3(), _camRight: new Vector3(), _inputDir: new Vector3(),
    camYaw: 0, ada: silent, sound: silent, ui: silent,
    _checkCampsitesAndInteractables() {}, _spawnDust() {}, _syncAdaVisuals() {},
  });
  game._buildSpatialGrids();
  const log=typeof print==='function'?print:console.log;
  const plan=QA.landscape;
  const benches=level.interactables.filter(item=>item.type==='bench');
  if(benches.length!==plan.overlooks.length+1) errors.push('Missing scenic bench');
  for(const bench of benches) for(const exit of [{moveX:1},{jumpPressed:true}]){
    const start=bench.seatPos.clone();
    start.x-=1.6*Math.sin(bench.seatYaw);
    start.z-=1.6*Math.cos(bench.seatYaw);
    const t=Object.assign(Object.create(game),{
      currentCamp:level.campsites[1],playerPos:start.clone(),playerYaw:0,playerVel:new Vector3(),grounded:true,
      input:{moveX:0,moveZ:0,interactPressed:true},
    });
    t._checkCampsitesAndInteractables=QA.QuietAscentGame.prototype._checkCampsitesAndInteractables;
    t._checkCampsitesAndInteractables();
    t.input.interactPressed=false;
    for(let i=0;i<60;i++) t._updateBench(1/60);
    if(t.benchState?.phase!=='seated' || t.playerPos.distanceTo(bench.seatPos)>.01)
      errors.push('Cannot sit at '+bench.id);
    for(const action of ['crouchPressed','interactPressed','cancelPressed']){
      t.input[action]=true;
      t._updateBench(1/60);
      t.input[action]=false;
      if(t.benchState?.phase!=='seated') errors.push(action+' interrupted '+bench.id);
    }
    Object.assign(t.input,exit);
    for(let i=0;i<60;i++) t._updateBench(1/60);
    if(t.benchState || t.playerPos.distanceTo(start)>.01) errors.push('Cannot leave '+bench.id);
  }
  function hike(name,points,fps) {
    const t=Object.assign(Object.create(game),{
      playerPos:level.campsites[0].spawnPos.clone(),playerVel:new Vector3(),
      grounded:true,onTerrain:true,playerYaw:Math.PI,coyoteTimer:.12,normalJumpUpgradeTimer:0,
      jumpBufferTimer:0,crouchGraceTimer:0,stepTimer:0,input:{jumpHeld:true}
    });
    const p=t.playerPos;
    for (const [x,z,jump] of points) {
      let launched=false;
      for(let i=0;i<fps*8;i++) {
        const d=Math.hypot(x-p.x,z-p.z);
        if(d<.55 && (!jump || t.grounded)) break;
        t.input.moveX=(x-p.x)/Math.max(d,1.1);
        t.input.moveZ=(z-p.z)/Math.max(d,1.1);
        t.input.jumpPressed=jump && !launched && t.grounded && d<=jump;
        if(t.input.jumpPressed) launched=true;
        t._updatePlayer(1/fps);
        if(t.respawning || !Number.isFinite(p.y) || i===fps*8-1) {
          errors.push(name+' '+fps+' Hz at '+[p.x,p.y,p.z].map(n=>n.toFixed(2))+' toward '+[x,z]);
          return;
        }
      }
    }
  }
  // Sightline raymarch against the terrain heightfield.
  function clearLine(a, b, samples = 80) {
    for (let i = 1; i < samples; i++) {
      const t = i / samples;
      const x = MathUtils.lerp(a.x, b.x, t);
      const y = MathUtils.lerp(a.y, b.y, t);
      const z = MathUtils.lerp(a.z, b.z, t);
      const g = world.getGrottoGroundHeight(x, z);
      if (g !== null && g > y) return false;
    }
    return true;
  }
  const eye = (p, lift = 2.0) => new Vector3(p.x, world.getGrottoGroundHeight(p.x, p.z) + lift, p.z);
  const ovEye = eye(plan.overlooks[0], 2.0);
  const towerTop = new Vector3(plan.tower.x, plan.tower.y + 24, plan.tower.z);
  const towerEye = new Vector3(-67, world.getGrottoGroundHeight(-67, -20.5) + 2.0, -20.5);
  const bridgeMid = new Vector3(plan.bridge.x, plan.bridge.y + 1.5, plan.bridge.z);
  const fallsMid = new Vector3(82, 30, -78);
  const campSmoke = new Vector3(plan.camp.x + 2.2, plan.camp.y + 8, plan.camp.z - 1.6);
  const forkEye = eye(plan.fork, 2.0);

  if (!clearLine(ovEye, towerTop)) errors.push('Overlook cannot see radio tower');
  if (clearLine(ovEye, fallsMid)) errors.push('Waterfall is visible from the first overlook (should be hidden)');
  if (!clearLine(towerEye, bridgeMid)) errors.push('Radio tower cannot see rope bridge');
  if (!clearLine(towerEye, fallsMid)) errors.push('Radio tower cannot see waterfall');
  if (!clearLine(towerEye, campSmoke)) errors.push('Radio tower cannot see campsite');
  if (!clearLine(forkEye, campSmoke)) errors.push('Valley fork cannot see campsite');

  // Verify the secret cave behind the waterfall is reachable and contains the map interactable
  const mapNote = level.interactables.find(it => it.id === 'pass-map');
  if (!mapNote || !world.graph.insideCave(mapNote.position)) errors.push('Missing pass-map inside waterfall cave');
  if (world.getWaterLevel(79, -78) === null) errors.push('Missing shallow plunge pool below waterfall');
  if (world.getHazardWaterLevel(79, -78) !== null) errors.push('Waterfall plunge pool should be wadeable, not a hazard');

  const trail = name => plan.trails[name].map(([x, z]) => [x, z]);
  // Jump over the natural fallen trees along the start woods & descent
  const timber = [];
  const rawTimber = trail('timber');
  for (let i = 0; i < rawTimber.length; i++) {
    const [x, z] = rawTimber[i];
    timber.push([x, z]);
    if (i < rawTimber.length - 1) {
      const [nx, nz] = rawTimber[i + 1];
      for (const [fx, fz] of plan.fallenTrees) {
        const vx = nx - x, vz = nz - z, lenSq = vx * vx + vz * vz || 1;
        const u = MathUtils.clamp(((fx - x) * vx + (fz - z) * vz) / lenSq, 0, 1);
        if (Math.hypot(fx - (x + vx * u), fz - (z + vz * u)) < 2.2) {
          timber.push([fx, fz, 4.2]);
        }
      }
    }
  }
  const leftRoute = [
    ...timber,
    ...trail('meadow'),
    [plan.bridge.x, -74],
    [plan.bridge.x, -83, 7.6],
    [plan.bridge.x, -94, 7.8],
    ...trail('ridgeHome'),
  ];
  const rightRoute = [
    ...timber,
    ...trail('canyon').map(([x, z]) => {
      const nearRock = plan.canyonRocks.some(([rx, rz]) => Math.hypot(x - rx, z - rz) < 4.5);
      return nearRock ? [x, z, 4.8] : [x, z];
    }),
  ];
  const caveVisit = [
    ...timber,
    ...trail('canyon').slice(0, 12).map(([x, z]) => {
      const nearRock = plan.canyonRocks.some(([rx, rz]) => Math.hypot(x - rx, z - rz) < 4.5);
      return nearRock ? [x, z, 4.8] : [x, z];
    }),
    [79, -78], [86, -78], [90, -78], [86, -78], [74, -78],
  ];
  const creek = [...timber, [0, 39]];
  for (const [z, offset] of plan.creek) {
    const x = world.graph.bend(z) + offset;
    const landing = level.platforms.find(p => p.position.z === z && Math.abs(p.position.x - x) < .01);
    if (!landing || landing.topY <= world.graph.stage(z)) errors.push('Missing dry landing at creek z=' + z);
    creek.push([x, z, 6.6]);
  }
  for (let z = -111; z <= 35; z += .5) {
    const x = world.graph.bend(z);
    if (world.getHazardWaterLevel(x, z) === null) errors.push('Dry creek bed at ' + z);
  }
  creek.push([world.graph.bend(-116), -116, 5.8]);
  creek.push([plan.camp.x, plan.camp.z]);

  function withoutJump(x, z, fps, kind) {
    const bank = new Vector3(x, world.getGrottoGroundHeight(x, z), z);
    const t = Object.assign(Object.create(game), {
      playerPos: bank.clone(), safeGround: bank, playerVel: new Vector3(), grounded: true,
      playerYaw: Math.PI, coyoteTimer: .1, normalJumpUpgradeTimer: 0, jumpBufferTimer: 0,
      crouchGraceTimer: 0, stepTimer: 0, input: { moveX: 0, moveZ: -1 },
      ada: { group: { position: new Vector3() }, triggerSquash() {} },
    });
    for (let i = 0; i < fps * 4 && !t.respawning; i++) t._updatePlayer(1 / fps);
    if (!t.respawning || !t.recoveryPos || (kind === 'creek') !== (t.splashY != null)) {
      errors.push('Missing local retry at ' + kind + ' ' + fps + ' ' + [t.playerPos.x, t.playerPos.z]);
      return;
    }
    t._advanceRespawn(1);
    if (t.respawning || t.playerPos.z < z - 8) errors.push('Unsafe recovery at ' + kind);
  }
  for (const fps of [30, 60, 120]) {
    withoutJump(plan.bridge.x, -74, fps, 'bridge');
    withoutJump(0, 39, fps, 'creek');
  }
  for (const fps of [30, 60, 120]) {
    hike('Left (Radio+Bridge)', leftRoute, fps);
    hike('Right (Canyon+Falls)', rightRoute, fps);
    hike('Secret Cave', caveVisit, fps);
    hike('Center (Creek)', creek, fps);
  }
  if (errors.length) throw new Error(errors.join('\n'));
  log('PASS · All routes, sightlines, cave and retries at 30/60/120 Hz');
})();

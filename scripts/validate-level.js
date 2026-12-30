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
  // The former bank-straddling stone must leave no mesh or collision entry.
  const counts = () => [scene.children.length,level.platforms.length,
    level.cameraOccluders.length,level.builder.registry.entries.length].join(',');
  const before = counts();
  if (level._addOutcrop(new Vector3(8,.85,4),1.12) || counts()!==before)
    errors.push('Rejected bank outcrop left scene or collision state behind');

  // Jump across the outlet from a standing start.
  for (const fps of [30,60,120]) {
    const trial=Object.assign(Object.create(game),{
      playerPos:new Vector3(-14,1.1,7),playerVel:new Vector3(),
      grounded:true,playerYaw:0,coyoteTimer:.12,jumpBufferTimer:0,
      normalJumpUpgradeTimer:0,stepTimer:0,crouchGraceTimer:0,
      input:{moveX:.97,moveZ:-.24,jumpPressed:true,jumpHeld:true},
    });
    for (let i=0;i<fps*2;i++) {
      trial._updatePlayer(1/fps);
      trial.input.jumpPressed=false;
      if (trial.playerPos.x >= -11) trial.input.moveX=trial.input.moveZ=0;
      if (trial.grounded) break;
    }
    const p=trial.playerPos;
    if (!trial.grounded || Math.abs(p.y-.48)>.01 || Math.hypot(p.x+10,p.z-6)>1.4)
      errors.push('Outlet jump missed at '+fps+' fps '+[p.x,p.y,p.z]);
  }
  function climb(x,z,end,fps,jumps) {
    const t=Object.assign(Object.create(game),{
      playerPos:new Vector3(x,world.getGrottoGroundHeight(x,z),z),playerVel:new Vector3(),
      grounded:true,playerYaw:0,coyoteTimer:.12,jumpBufferTimer:0,normalJumpUpgradeTimer:0,
      stepTimer:0,crouchGraceTimer:0,input:{moveX:0,moveZ:-1,jumpHeld:true},
    });
    const direction = Math.sign(end-z);
    t.input.moveZ=direction;
    let n=0;
    for (let i=0;i<fps*12 && direction*(end-t.playerPos.z)>0;i++) {
      t.input.jumpPressed=t.grounded && t.playerPos.z<=jumps[n];
      if (t.input.jumpPressed) n++;
      t._updatePlayer(1/fps);
    }
    if (t.respawning || direction*(end-t.playerPos.z)>0 || !Number.isFinite(t.playerPos.y)) {
      errors.push('Scramble from '+[x,z]+' failed at '+fps+' Hz near '+[t.playerPos.x,t.playerPos.z]);
    }
  }
  if (level.waterfallMist.length===0 || level.waterfallRipples.length===0)
    errors.push('Waterfall is missing its plunge pool');
  for (const fps of [30,60,120]) {
    // Running jumps over the seams should work across the full central landing.
    for (const x of [-2,0,2]) climb(x,-38,-65,fps,[-41,-48,-55]);
    for (const x of [19,33]) climb(x,-8,-34,fps,[-8,-11,-14,-17,-20,-23,-26,-29]);
    for (const [x,z] of [[-34,8],[26,-13],[-4,6]]) {
      const bank = level.campsites[0].spawnPos.clone();
      const trial = Object.assign(Object.create(game), {
        playerPos:new Vector3(x,.01,z),playerVel:new Vector3(0,-3,0),
        safeGround:bank,grounded:false,playerYaw:0,coyoteTimer:0,jumpBufferTimer:0,
        normalJumpUpgradeTimer:0,stepTimer:0,crouchGraceTimer:0,input:{moveX:0,moveZ:0},
      });
      trial._updatePlayer(1/fps);
      if (!trial.respawning || trial.splashY!==0 || trial.recoveryPos!==bank)
        errors.push('Missing water retry at '+[x,z]+' at '+fps+' Hz');
    }
  }

  // A short jump into the creek should splash and restore the nearby bank.
  for (const fps of [30,60,120]) {
    const trial = Object.assign(Object.create(game), {
      playerPos:new Vector3(-4,world.getGrottoGroundHeight(-4,16),16),playerVel:new Vector3(),
      grounded:true,playerYaw:0,coyoteTimer:.12,jumpBufferTimer:0,normalJumpUpgradeTimer:0,
      stepTimer:0,crouchGraceTimer:0,input:{moveX:0,moveZ:-1},
      ada:{group:{position:new Vector3()},triggerSquash(){}},
    });
    for (let i=0;i<fps*2 && !trial.respawning;i++) {
      trial.input.jumpPressed=trial.grounded && trial.playerPos.z<12;
      trial._updatePlayer(1/fps);
    }
    if (!trial.respawning || trial.splashY!==0 || !trial.recoveryPos) {
      errors.push('Missed stream jump did not trigger a local retry at '+fps+' Hz');
      continue;
    }
    trial._advanceRespawn(1);
    const p=trial.playerPos;
    if (trial.respawning || p.z<8 || p.z>16 || world.getWaterLevel(p.x,p.z)!==null)
      errors.push('Stream retry missed the dry bank at '+fps+' Hz');
  }

  function hike(points, fps, reverse=false) {
    const trial = Object.assign(Object.create(game), {
      playerPos:level.campsites[reverse ? 1 : 0].spawnPos.clone(), playerVel:new Vector3(),
      grounded:true, onTerrain:true, playerYaw:Math.PI, crouchGraceTimer:0, jumpBufferTimer:0,
      coyoteTimer:0, normalJumpUpgradeTimer:0, stepTimer:0, input:{},
    });
    const p=trial.playerPos;

    for (const [x,z] of points) {
      for (let i=0;Math.hypot(x-p.x,z-p.z)>.85;i++) {
        if (i>fps*22 || trial.respawning) return 'stuck at '+[p.x,p.y,p.z].map(n=>n.toFixed(1))+' toward '+[x,z];
        const d=Math.hypot(x-p.x,z-p.z);
        trial.input.moveX=(x-p.x)/d;
        trial.input.moveZ=(z-p.z)/d;
        trial._updatePlayer(1/fps);
      }
    }
    return null;
  }
  // All routes are walked without jump input. The inner routes turn west
  // below the cliff and split again above it.
  const routes=[
    [[0,77],[-11,69],[-25,65],[-32,54],[-32,47],[-47,43],[-53,28],[-46,18],[-44,7],[-44,-3],[-55,-11],[-58,-24],[-49,-36],[-39,-40],[-35,-49],[-41,-60],[-34,-72],[-21,-73],[0,-68]],
    [[0,77],[6,70],[17,67],[26,58],[31,53],[42,44],[50,31],[52,17],[50,4],[52,-9],[48,-23],[39,-32],[37,-41],[46,-52],[38,-64],[23,-68],[0,-68]],
    [[0,14],[0,0],[0,-15],[-9,-14],[-19,-15],[-19,-31],[-19,-40],[-20,-56],[-18,-68],[0,-68]],
    [[0,14],[0,0],[-8,-8],[-19,-15],[-19,-31],[-16,-40],[0,-39],[21,-43],[19,-62],[0,-68]],
  ];

  for (const fps of [30,60,120]) {
    for (const [i,route] of routes.entries()) {
      const issue = hike(route,fps);
      if (issue) errors.push('Route '+i+' at '+fps+' fps '+issue);
      const back = hike([...route.slice(0,-1).reverse(),[0,84]],fps,true);
      if (back) errors.push('Return '+i+' at '+fps+' fps '+back);
    }
    // Even repeated full-height jumps must not scale the front face.
    for (const x of [-6,0,6]) {
      const t=Object.assign(Object.create(game), {
        playerPos:new Vector3(x,world.getGrottoGroundHeight(x,-12),-12),
        playerVel:new Vector3(),grounded:true,playerYaw:0,coyoteTimer:.12,
        jumpBufferTimer:0,normalJumpUpgradeTimer:0,stepTimer:0,crouchGraceTimer:0,
        input:{moveX:0,moveZ:-1,jumpHeld:true},
      });
      for (let i=0;i<fps*5;i++) {
        t.input.jumpPressed=t.grounded;
        t._updatePlayer(1/fps);
        if (t.playerPos.z < -25 && Math.abs(t.playerPos.x)<9) {
          errors.push('Jumped up the front cliff at '+x+' at '+fps+' Hz');
          break;
        }
      }
    }
    if (!hike([[0,-32]],fps)) errors.push("Direct climb bypassed the lower cliff at "+fps+" Hz");
    if (!hike([[0,-68]],fps)) errors.push('Holding forward reaches camp at '+fps+' fps');
  }
  for (const [x,z] of [[-34,8],[26,-13]]) {
    if (world.getWaterLevel(x,z)!==0 || world.getHazardWaterLevel(x,z)!==0)
      errors.push('Expected hazardous water at '+[x,z]);
  }
  for (const [x,z] of [[26,-32],[26,-21]]) {
    const bed=world.getGrottoGroundHeight(x,z);
    if (!(world.getHazardWaterLevel(x,z,bed)>bed)) errors.push('Missing flowing water at '+[x,z]);
  }
  const brook=world.graph.brook;
  brook.marsh=true;
  if (world.getHazardWaterLevel(-4,6)!==null || world.getWaterLevel(-4,6)!==0)
    errors.push('Marsh should remain wadeable');
  brook.marsh=false;
  for (const rock of level.platforms) {
    const {x,z}=rock.position;
    if (rock.surface==='stone' && world.graph.bankDistance(x,z)<rock.clearanceRadius+.179)
      errors.push('Outcrop crosses shoreline at '+[x,z]);
    if (rock.topY<=world.getGrottoGroundHeight(x,z)) errors.push('Buried surface at '+[x,z]);
  }
  for (const [tx,ty,tz] of [[-2.5,30.7,-65.2],[2,34,-67]]) {
    for (let i=1;i<195;i++) {
      const t=i/200;
      if (world.getGrottoGroundHeight(tx*t,91.38+(tz-91.38)*t)>4.46+(ty-4.46)*t) {
        errors.push('Terrain obscures camp at '+[tx,ty,tz]);
        break;
      }
    }
  }
  const log = typeof print === "function" ? print : console.log;
  if (errors.length > 0) {
    log(`FAILED with ${errors.length} level invariant violation(s):`);
    for (const err of errors) {
      log(`  - ${err}`);
    }
    if (typeof quit === 'function') quit(1);
    if (typeof process !== 'undefined') process.exit(1);
    throw new Error(`Level validation failed (${errors.length} errors)`);
  }

  log('PASS · Four two-way hikes, outlet jump, waterfall banks, water retries and bluff scramble at 30/60/120 Hz. Ground, water and sightline checks passed.');
})();

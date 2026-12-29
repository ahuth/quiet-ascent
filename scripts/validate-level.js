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
    load('js/woodland2.js');
    load('js/canyons.js');
    load('js/world.js');
    load('js/trail-map.js');
    load('js/level.js');
    load('js/ui.js');
    load('js/main.js');
  } else {
    const fs = require('fs');
    const vm = require('vm');
    for (const file of ['js/placement.js', 'js/builder.js', 'js/landforms.js', 'js/woodland2.js', 'js/canyons.js', 'js/world.js', 'js/trail-map.js', 'js/level.js', 'js/ui.js', 'js/main.js']) {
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
  // Force large solids through the falls and cave, including a rock spanning
  // both. Test separation of the entire convex hull, not just each vertex.
  const field = world.landscape.clearance;
  const flows = field.volumes.filter(v=>v.kind==='flow');
  if (flows.length!==2*QA.landscape.cascades.length) errors.push('Missing spring or fall clearance');
  for (const [x,y,z,size] of [[16,12,-284,10],[24,26,-291,12],[-37,13,-353,9],[0,12,-320,140]]) {
    const rock = new THREE.Mesh(new THREE.BoxGeometry(1,1,1));
    rock.position.set(x,y,z);
    rock.rotation.set(.31,1.2,-.28);
    rock.scale.set(size,size*.8,size*.95);
    if (!field.fitRock(rock)) {
      errors.push('No stone left at clearance test site '+z);
      continue;
    }
    const p=rock.geometry.attributes.position;
    const vertices=Array.from({length:p.count},(_,i)=>
      rock.localToWorld(new THREE.Vector3(p.getX(i),p.getY(i),p.getZ(i))));
    for (const {planes} of field.volumes) {
      if (!planes.some(({normal,limit})=>vertices.every(v=>normal.dot(v)<=limit+.0001))) {
        errors.push('Rock bridges a reserved volume at '+z);
      }
    }
  }
  const [sx,sy,sz] = QA.landscape.cascades[0].spill;
  if (!world.builder.isBlockedForFoliage(sx,sz,.5) ||
      !world.builder.isBlockedForFoliage(world.cave[2][0],world.cave[2][1],.5)) {
    errors.push('Foliage can enter a protected passage');
  }
  const scratch = new QA.WorldBuilder(new THREE.Scene(),world);
  const forbidden = () => { throw new Error('Built rigid geometry inside the cascade'); };
  scratch.mountExtruded(forbidden,{type:'cylinder',x:sx,z:sz,topY:sy,radius:1});
  scratch.mountSpan(forbidden,{x:sx,z:sz,topY:sy,depth:3,width:2});
  if (scratch.platforms.length || scratch.registry.entries.length) errors.push('Phantom cascade collider');
  if (scratch._inFlow(sx,sz,sy+30,sy+32,1,1)) errors.push('Cascade blocks a bridge above the water');

  // Measure the actual top triangles, independent of the collision footprint.
  function capArea(platform, sample) {
    let area=0;
    platform.mesh.traverse(mesh=>{
      if (!mesh.isMesh) return;
      const geo=mesh.geometry, pos=geo.attributes.position;
      const vertex=i=>{
        const id=geo.index ? geo.index.getX(i) : i;
        return mesh.localToWorld(new THREE.Vector3(pos.getX(id),pos.getY(id),pos.getZ(id)));
      };
      for (let i=0;i<(geo.index?.count ?? pos.count);i+=3) {
        const tri=[vertex(i),vertex(i+1),vertex(i+2)];
        if (tri.some(p=>Math.abs(p.y-platform.topY)>.0001)) continue;
        const [a,b,c]=tri;
        const size=((b.z-a.z)*(c.x-a.x)-(b.x-a.x)*(c.z-a.z))/2;
        if (size<=1e-9) continue;
        area+=size;
        if (sample) sample((a.x+b.x+c.x)/3,(a.z+b.z+c.z)/3);
      }
    });
    return area;
  }
  {
    // A deck crosses the edge of a flat bank. Half of its cap
    // belongs to terrain. A second, rotated cap overlaps its outer half.
    const terrain=new THREE.PlaneGeometry(8,8,8,8).rotateX(-Math.PI/2);
    const pos=terrain.attributes.position;
    for (let i=0;i<pos.count;i++) pos.setY(i,Math.min(0,-pos.getX(i)));
    const builder=new QA.WorldBuilder(new THREE.Scene(),world);
    builder.setTerrain(terrain,9);
    const deck=(x,rotY)=>builder.mountSpan(()=>{
      const g=new THREE.Group();
      const slab=new THREE.Mesh(new THREE.BoxGeometry(4,.5,4),level.matWood);
      slab.position.y=-.25;
      g.add(slab);
      return g;
    },{x,z:0,topY:0,width:4,depth:4,rotY});
    const first=deck(0,0), second=deck(2,Math.PI/2);
    if (Math.abs(capArea(first)-8)>.03 || Math.abs(capArea(second)-8)>.03)
      errors.push('Shared deck surfaces have overlapping or missing area');
  }
  // Interpolate the rendered grid, including triangles straddling the trench.
  function renderedBed(x,z) {
    const p=world.meadow.geometry.attributes.position;
    const cols=world.builder.walkableFaces.columns;
    const u=(x-p.getX(0))*(cols-1)/(p.getX(cols-1)-p.getX(0));
    const v=(z-p.getZ(0))*(p.count/cols-1)/(p.getZ(p.count-1)-p.getZ(0));
    const i=Math.floor(u)+cols*Math.floor(v);
    const a=u%1, b=v%1;
    return a+b<=1 ? p.getY(i)*(1-a-b)+p.getY(i+1)*a+p.getY(i+cols)*b :
      p.getY(i+cols+1)*(a+b-1)+p.getY(i+1)*(1-b)+p.getY(i+cols)*(1-a);
  }
  for (const z of [-735.25,-748.75]) {
    const lip=level.platforms.find(p=>p.position.z===z && p.position.x===64);
    let overlap=false;
    const area=capArea(lip,(x,z)=>{
      if (renderedBed(x,z)>=lip.topY-.001) overlap=true;
    });
    if (overlap || !(area>10 && area<54)) errors.push('Invalid canyon cap at '+z);
  }
  // Cut a diagonal outlet through a tiny bowl. Widening the authoring
  // bounds cannot seal the outlet at the outer edge of the world.
  {
    const graph = new QA.LevelGraph();
    const water = graph.addWaterway({id:'bowl', points:[[-1,0],[1,0]], waterLevel:1,
      bounds:{minX:-1,maxX:1,minZ:-1,maxZ:1}});
    const terrain = new THREE.PlaneGeometry(4,4,4,4).rotateX(-Math.PI/2);
    const p = terrain.attributes.position;
    for (let i=0;i<p.count;i++) p.setY(i,i===12 ? 0 : 2);
    const fill = () => graph.buildWaterSurface(terrain,5,new Uint8Array(p.count)).attributes.position;
    const bowl = fill();
    if (!bowl.count || graph.getWaterLevel(0,0)!==1 || graph.getWaterLevel(.6,0)!==null) {
      errors.push('Shoreline does not follow the interpolated terrain');
    }
    for (let i=0;i<bowl.count;i++) {
      if (Math.max(Math.abs(bowl.getX(i)),Math.abs(bowl.getZ(i)))>.501) errors.push('Unclipped water');
    }
    p.setY(8,0);
    p.setY(4,0);
    for (const bounds of [water.bounds, undefined]) {
      water.bounds=bounds;
      if (fill().count || graph.getWaterLevel(0,0)!==null) errors.push('Open basin retained water');
    }
  }
  for (const [x,z,y] of [[0,-530,15.2],[88,-530,15.2],[14.1,-281.9,8.98],[67,-806,null]]) {
    if (world.getWaterLevel(x,z)!==y) errors.push(`Unexpected water at ${x}, ${z}`);
  }
  for (const page of [0,1,2,3,4]) {
    const {svg,markers}=level.trailMap.draw(page);
    if ((page===0 || page===3) && (/Bridge out|Crew shelter|River crossing|Traverse hook/.test(svg) || !svg.includes('Bridge'))) {
      errors.push('Trail map should show the original bridge route');
    }
    if (/NaN|undefined/.test(svg) || markers.size !== (page ? 2 : level.campsites.length)) {
      errors.push('Invalid trail sheet '+page);
    }
    for (const [id,transform] of markers) {
      if (!svg.includes(`data-camp="${id}" transform="${transform}"`)) errors.push('Missing badge '+id);
    }
  }
  const boards = level.interactables.filter(item => item.type === 'map');
  if (new Set(boards.map(b => b.markerTransform)).size !== level.campsites.length) {
    errors.push('Each campsite needs a distinct trail map marker');
  }
  const ui = Object.assign(Object.create(QA.UIManager.prototype), {
    mapModal: { classList: { add() {}, remove() {} } }, _releasePointerLock() {},
    mapPinnedNote: { style: {}, classList: { add() {}, remove() {} } },
    mapYouAreHere: { style: {}, setAttribute(key, value) { this[key] = value; } },
  });
  for (const camp of [...level.campsites, level.campsites[0]]) {
    const board = boards.find(b => b.position.distanceTo(camp.pos) < 9);
    if (!board?.markerTransform) {
      errors.push(`Missing trail map or marker at ${camp.name}`);
      continue;
    }
    ui.openMap(board);
    if (board.note) {
      const paper = board.mesh.parent.children.find(child => child.name === 'pinned-note');
      const style = ui.mapPinnedNote.style;
      // Project the physical paper back through the framed SVG viewport.
      const x = 320 + paper.position.x * 1280 / 1.76 * 340 / 553;
      const y = 170 + ((1.48 - paper.position.y) * 680 / 0.935 - 43.5) * 340 / 553;
      if (!(Math.abs(parseFloat(style.left) * 6.4 - x) < 1e-6 &&
            Math.abs(parseFloat(style.top) * 3.4 - y) < 1e-6 &&
            style.transform.includes(`rotate(${-paper.rotation.z}rad)`))) {
        errors.push(`Pinned note differs from kiosk at ${camp.name}`);
      }
    }
    if (ui.mapYouAreHere.transform !== board.markerTransform) errors.push(`Wrong marker at ${camp.name}`);
  }

  // Check the final indexed scenery, including tree and river triangles that
  // have no collision. A large face can cross the terrain with every corner outside.
  const ground = world.meadow.geometry.attributes.position;
  let minGround = Infinity;
  for (let i = 0; i < ground.count; i++) minGround = Math.min(minGround, ground.getY(i));
  const bounds = world.graph.computeTerrainBounds();
  // Measure the actual skyline from seated eye height, independent of the
  // carving formula. A fixed-width slot fails as soon as the map grows.
  const minimumView = new Map([['woodland-overlook-bench', 115], ['finch-bench', 65]]);
  for (const id of minimumView.keys()) {
    if (!world.graph.vistas.some(v => v.benchId === id)) errors.push('Missing vista ' + id);
  }
  for (const vista of world.graph.vistas) {
    const seat = level.interactables.find(item => item.id === vista.benchId);
    if (!seat?.seatPos) {
      errors.push('Missing panoramic bench ' + vista.benchId);
      continue;
    }
    const eye = seat.seatPos;
    const yaw = Math.atan2(seat.lookTarget.z - eye.z, seat.lookTarget.x - eye.x);
    let left = 0, right = 0;
    for (const sign of [-1, 1]) {
      for (let degrees = 0; degrees <= 85; degrees++) {
        const angle = yaw + sign * degrees * Math.PI / 180;
        if (Math.abs(angle) >= Math.PI / 2) break;
        let clear = true;
        for (let x = eye.x + .5; x <= bounds.maxX; x += .5) {
          const z = eye.z + (x - eye.x) * Math.tan(angle);
          const h = world.getGrottoGroundHeight(x, z);
          if (h === null || h > eye.y + 1 - Math.max(0, x - vista.lipX) * .15) {
            clear = false;
            break;
          }
        }
        if (!clear) break;
        if (sign < 0) left = degrees;
        else right = degrees;
      }
    }
    if (left + right < (minimumView.get(vista.benchId) ?? 65) || Math.min(left, right) < 25) {
      errors.push(vista.benchId + ' has only ' + left + '° left and ' + right + '° right of clear terrain');
    }
  }
  // The reveal begins on arrival, before interacting with the bench.
  const camp = world.graph.getNode('woodland_camp');
  const reveal = world.woodlandMountain.summit;
  for (const [z, woodland] of [[-152,true],[-370,false],[-970,false],[-340,true]]) {
    world._selectMountainView(z);
    if (world.woodlandMountain.group.visible !== woodland || world.canyonMountain.group.visible === woodland) {
      errors.push('Incorrect mountain backdrop at z=' + z);
    }
  }
  // The view straight across the rail must include a large summit on arrival.
  const east = reveal.x - camp.x;
  const bearing = Math.atan2(camp.z - reveal.z, east);
  const elevation = Math.atan2(reveal.y - camp.y, Math.hypot(east, camp.z - reveal.z));
  if (Math.abs(bearing) > Math.PI/10 || elevation < Math.PI/5) {
    errors.push('Woodland summit is too far off-axis or too small on arrival');
  }
  for (let x = camp.x; x < bounds.maxX; x += .5) {
    const z = camp.z + (reveal.z - camp.z) * (x - camp.x) / east;
    if (world.getGrottoGroundHeight(x, z) > camp.y + 1.2) {
      errors.push('Terrain blocks the mountain horizon on arrival at Woodland Camp');
      break;
    }
  }
  const basin = world.distantBasin.geometry;
  const vertices = basin.attributes.position;
  let intrusions = 0;
  for (let i = 0; i < basin.index.count; i += 3) {
    const a = basin.index.getX(i), b = basin.index.getX(i + 1), c = basin.index.getX(i + 2);
    if (Math.max(vertices.getY(a), vertices.getY(b), vertices.getY(c)) < minGround) continue;
    if (Math.max(vertices.getX(a), vertices.getX(b), vertices.getX(c)) < bounds.minX ||
        Math.min(vertices.getX(a), vertices.getX(b), vertices.getX(c)) > bounds.maxX ||
        Math.max(vertices.getZ(a), vertices.getZ(b), vertices.getZ(c)) < bounds.minZ ||
        Math.min(vertices.getZ(a), vertices.getZ(b), vertices.getZ(c)) > bounds.maxZ) continue;
    intrusions++;
  }
  if (intrusions) errors.push(`${intrusions} distant scenery triangles intrude into the terrain bounds`);

  // Exercise real normal-jump physics from a running start, without a renderer.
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

  // Drop onto open water, including the deepest marsh channels.
  for (const [name, x, z, shouldReset] of [
    ['lower creek', 4, -18, true], ['upper river', -2, -124.5, true],
    ['Willow Creek', 74, -805, true], ['fen channel', 34, -242, false], ['fen shallows', 30, -234, false],
    ['reed channel', 20, -346, false], ['reed shallows', 17, -346, false],
  ]) {
    const waterY = world.getWaterLevel(x, z);
    const trial = Object.assign(Object.create(game), {
      playerPos: new Vector3(x, waterY + 0.04, z), playerVel: new Vector3(0, -4, 0),
      grounded: false, playerYaw: 0, crouchGraceTimer: 0, jumpBufferTimer: 0,
      input: { moveX: 0, moveZ: 0 },
    });
    for (let i = 0; i < 20 && !trial.grounded && !trial.respawning; i++) {
      trial._updatePlayer(1 / 60);
    }
    if (waterY === null || (shouldReset ? !trial.respawning : !trial.grounded || trial.groundSurface !== 'marsh' || trial.playerPos.y >= waterY)) {
      errors.push(`Unexpected water landing at ${name}`);
    } else if (!shouldReset) {
      const speed = 7.6 * 0.55;
      trial.input.moveX = 1;
      trial.playerVel.x = speed;
      trial._updatePlayer(1 / 60);
      if (Math.abs(trial.playerVel.x - speed) > 0.01) errors.push(`Incorrect wading speed at ${name}`);
    }
  }

  function canJump(from, to, speed) {
    const direction = to.clone().sub(from).setY(0).normalize();
    const trial = Object.create(game);
    Object.assign(trial, {
      playerPos: from.clone(), playerVel: direction.clone().multiplyScalar(speed),
      grounded: true, crouchGraceTimer: 0, jumpBufferTimer: 0, playerYaw: 0,
      input: { moveX: direction.x * speed / 7.6, moveZ: direction.z * speed / 7.6,
        jumpPressed: true, jumpHeld: true },
    });
    for (let i = 0; i < 90; i++) {
      trial._updatePlayer(1 / 60);
      trial.input.jumpPressed = false;
      if (trial.respawning) return false;
      if (trial.grounded) {
        return Math.abs(trial.playerPos.y - to.y) < 0.1 && trial.playerPos.distanceTo(to) < 1.6;
      }
    }
    return false;
  }

  // A stair should work at walking speed without triggering jump or clamber.
  function canWalk(from, to) {
    const direction = to.clone().sub(from).setY(0).normalize();
    const trial = Object.assign(Object.create(game), {
      playerPos: from.clone(), playerVel: new Vector3(), grounded: true, playerYaw: 0,
      crouchGraceTimer: 0, jumpBufferTimer: 0,
      input: { moveX: direction.x * 0.55, moveZ: direction.z * 0.55 },
    });
    for (let i = 0; i < 60 * (1 + from.distanceTo(to) / 4); i++) {
      trial._updatePlayer(1 / 60);
      if (trial.respawning || trial.clamberState) return false;
      if (trial.playerPos.distanceTo(to) < 0.3) return true;
    }
    return false;
  }

  const groundPoint = (x, z) => new Vector3(x, world.getGrottoGroundHeight(x, z), z);
  // Drive both lines with the real controller. Each waypoint optionally
  // specifies a takeoff distance north of the origin, or a hook release.
  function canyonHike(start,points,fps=60) {
    const t = Object.assign(Object.create(game), {ui:silent,hasHook:true,
      playerPos:start,playerVel:new Vector3(),grounded:true,playerYaw:0,
      crouchGraceTimer:0,jumpBufferTimer:0,input:{},safeGround:start.clone()});
    for(const [x,s,takeoff,move] of points){
      let reached=false,launched=false;
      for(let tick=0;tick<fps*7;tick++){
        const p=t.playerPos,dx=x-p.x,dz=-s-p.z,d=Math.hypot(dx,dz);
        if(d<.65 && t.grounded){reached=true;break;}
        const jump=!launched && t.grounded && -p.z>=takeoff && move!=='hook';
        if(jump)launched=true;
        const speed=Math.max(d,1.5);
        t.input={moveX:dx/speed,moveZ:dz/speed,jumpPressed:jump,jumpHeld:true,
          crouchHeld:jump && move==='long',hookHeld:move==='hook' && -p.z<takeoff};
        t._updatePlayer(1/fps);
        if(t.respawning)break;
      }
      if (!reached) {
        errors.push(`Canyons at ${fps} FPS failed toward (${x}, -${s}) from ${JSON.stringify(t.playerPos)}`);
        return;
      }
    }
  }
  const canyonApproach=[[70,719],[64,731],[64,752,737.2,'long']];
  const finish=[[82,987],[95,987],[101,978],[101,970]];
  const floorRoute=[[65,756],[68,761],[74,773],[73,778],[74,782],[81,791],[77,798],
    [76,801,797.5],[79,805,801],[76,809,805],[77,813,809],[71,822],[76,829],[74,833,829],[78,838,834],[74,843,839],
    [77,848,844],[76,853],[82,862],[82,886,881,'hook'],[79,890,886],
    [77,897],[69,905],[72,916],[84,928],[82,938],[72,947],[69,956],[76,966],[74,978]];
  const rimRoute=[[64,760],[61,761],[55,762,761],[54,764],[50,770,764],[46,773],[41,782,773],[39,788],
    [39,805,789.7,'long'],[40,810],[40,827,811.7,'long'],[41,842],[40,843.5],
    [27,843.5],[27,854],[26,861],[26,880,863.7,'long'],[26,905,897,'hook'],
    [28,908],[28,926,909.7,'long'],[36,932],[37,939],[54,942],
    [59,947],[61,956,947],[63,958],[64,969,958],[68,979,971],[74,981]];
  for(const fps of [30,60,120]){
    for (const path of [floorRoute,rimRoute]) canyonHike(level.campsites[3].spawnPos.clone(),[...canyonApproach,...path,...finish],fps);
    canyonHike(new Vector3(41,70,-826),[[55,826],[60,826],[64,826],[68,826],[73,826]],fps);
    canyonHike(new Vector3(54,70,-942),[[61,942],[67,942],[72,942],[77,942]],fps);
  }

  // From the landing, the downhill trail should read first. Walking
  // around the sandstone nose reveals the unmarked shelf to the west.
  for (const [x,s,y,tx,ts,ty,visible] of [
    [64,750,66.8,54.5,762,65.9,false],
    [64,750,66.8,68,761,62.8,true],
    [64,750,66.8,72,768,60.6,true],
    [62,761,65.4,54.5,762,65.9,true],
  ]) {
    let clear=true;
    for (let i=1;i<100;i++) {
      const t=i/100;
      if (renderedBed(x+(tx-x)*t,-s-(ts-s)*t)>y+(ty-y)*t) { clear=false; break; }
    }
    if (clear!==visible) errors.push(`Canyon fork sightline from ${x},${s} to ${tx},${ts}`);
  }

  // Check eye-to-eye sightlines across the divide, including the rock
  // platforms. The ford and descent fans should be brief openings.
  for (const [s,upper,lower,visible] of [
    [781,46,75,false],[802,42,77,true],[811,42,76,false],[826,57.5,75,true],
    [838,42,76,false],[850,28,76,false],[901,30,73,false],[926,37,81,false],
    [942,64,80,true],
  ]) {
    const floor = game._findSurfaceBelow(lower,55,-s);
    let clear = true;
    for (let x=upper;x<=lower;x+=.25) {
      const eye = 71.4+(floor-70)*(x-upper)/(lower-upper);
      if (game._findSurfaceBelow(x,120,-s)>eye) { clear=false; break; }
    }
    if (clear!==visible) errors.push(`Unexpected canyon sightline at ${s}`);
  }

  // The sloping west edge above Willow Creek leaves the last retry point
  // uphill. Walking down it and briefly losing contact must not reset Ada.
  for (const fps of [30,60,120]) {
    const start = groundPoint(74.75,-784.5);
    const edge = Object.assign(Object.create(game), {
      playerPos:start.clone(), playerVel:new Vector3(0,0,-7.6), grounded:true,
      safeGround:start, playerYaw:0, crouchGraceTimer:0, jumpBufferTimer:0,
      input:{moveX:0,moveZ:-1}, currentCamp:level.campsites[3],
    });
    const standing = Object.assign(Object.create(edge), {
      playerPos:groundPoint(75,-794), playerVel:new Vector3(),
      safeGround:groundPoint(73,-778), input:{moveX:0,moveZ:0},
    });
    standing._updatePlayer(1/fps);
    if (standing.respawning || !standing.grounded) errors.push('False reset on creek approach');
    let lastFootY = start.y;
    for (let i=0;i<fps*3 && !edge.respawning;i++) {
      if (edge.grounded) lastFootY = edge.playerPos.y;
      edge._updatePlayer(1/fps);
    }
    if (!edge.respawning || edge.recoveryPos ||
        (edge.playerPos.y>=34 && lastFootY-edge.playerPos.y<12)) {
      errors.push(`Incorrect Willow Creek edge recovery at ${fps} FPS, y=${edge.playerPos.y}`);
    }
  }

  // Only the introductory long jump retries on the launch shelf.
  for (const [x,s,y] of [[64,737.5,64],[39,790,70],[40,812,70],[26,864,70],[28,910,70]]) {
    const start = new Vector3(x,y,-s+1);
    const trial = Object.assign(Object.create(game), {
      playerPos:start.clone(), playerVel:new Vector3(0,0,-7.6), grounded:true,
      safeGround:start, playerYaw:0, crouchGraceTimer:0, jumpBufferTimer:0,
      currentCamp:level.campsites[3], ada:{group:{position:new Vector3()},triggerSquash(){}},
      input:{moveX:0,moveZ:-1,jumpHeld:true},
    });
    for (let i=0;i<120 && !trial.respawning;i++) {
      trial.input.jumpPressed = i===8;
      trial._updatePlayer(1/60);
    }
    if (!trial.respawning) {
      errors.push(`Normal jump bypass at ${s}`);
      continue;
    }
    trial._completeRespawn();
    if (s===737.5 ? trial.playerPos.distanceTo(start)>1 || trial.playerPos.z<=-s
        : trial.playerPos.distanceTo(trial.currentCamp.spawnPos)>.01) {
      errors.push(`Incorrect fall recovery at ${s}`);
    }
  }

  // The canyon skirts the mountain before Hidden Valley turns inward.
  const peak = world.canyonMountain.summit;
  const summitDistance = ({pos}) => Math.hypot(peak.x-pos.x, peak.z-pos.z);
  const sunward = level.campsites[4];
  if (Math.abs(summitDistance(sunward) - summitDistance(level.campsites[3])) > 30 ||
      summitDistance(sunward) > 270 || sunward.lookTarget?.distanceTo(peak) !== 0) {
    errors.push('Sunward should face the nearby summit at roughly the same distance as Canyon Rim');
  }
  const basinBench = level.interactables.find(item => item.id === 'sun-basin-bench');
  if (basinBench?.lookTarget?.distanceTo(peak) !== 0) errors.push('Sun Basin bench should face the summit');
  for (const [x,s,h] of [[101,970,66],[100,974,66],[88,926,52],[94,987,66],[62,939,70]]) {
    for (let i=1;i<800;i++) {
      const t=i/800, px=x+(peak.x-x)*t, pz=-s+(peak.z+s)*t;
      const y=world.getGrottoGroundHeight(px,pz);
      if (y===null) break;
      if (y > h+1.5+(peak.y-h-1.5)*t) {
        errors.push(`Summit blocked from (${x}, -${s}) at (${px}, ${pz})`);
        break;
      }
    }
  }

  const canyonFall = Object.assign(Object.create(game), {
    currentCamp: level.campsites[2], safeGround: groundPoint(29, -584),
    playerPos: new Vector3(90, 37, -695), playerVel: new Vector3(0, -5, 0),
    grounded: false, playerYaw: 0, crouchGraceTimer: 0, jumpBufferTimer: 0,
    input: { moveX: 0, moveZ: 0 },
  });
  canyonFall._updatePlayer(1 / 60);
  if (!canyonFall.respawning || canyonFall.recoveryPos) errors.push('Canyon fall should reset to camp');

  // Walk into the creek from either bank, then verify manual return still goes to camp.
  for (const sign of [-1, 1]) {
    const start = groundPoint(-4 * sign, -18 - sign * 10);
    const trial = Object.assign(Object.create(game), {
      currentCamp: level.campsites[0], playerPos: start.clone(), playerVel: new Vector3(),
      ada: { group: { position: new Vector3() }, triggerSquash() {} },
      grounded: true, playerYaw: 0, crouchGraceTimer: 0, jumpBufferTimer: 0,
      input: { moveX: 0, moveZ: sign },
    });
    for (let i = 0; i < 180 && !trial.respawning; i++) trial._updatePlayer(1 / 60);
    if (!trial.respawning || !trial.recoveryPos) {
      errors.push(`Missing local creek retry in direction ${sign}`);
      continue;
    }
    const fps = sign < 0 ? 30 : 120;
    let splashes = 0, fades = 0;
    trial.sound = { playSplash() { splashes++; }, playRespawn() {} };
    trial.ui = { setFade(active, local) { if (active && local) fades++; } };
    for (let frame = 0; frame < fps && trial.respawning; frame++) trial._advanceRespawn(1 / fps);
    if (trial.respawning || splashes !== 3 || fades !== 1) errors.push(`Bad creek recovery at ${fps} fps`);
    trial.sound = trial.ui = silent;
    const bank = trial.playerPos;
    if ((bank.z + 18) * sign >= 0 || world.getWaterLevel(bank.x, bank.z) !== null ||
        bank.distanceTo(start) > 10) errors.push('Unsafe creek retry');
    trial.input = { moveX: 0, moveZ: 0, respawnPressed: true };
    trial._updatePlayer(1 / 60);
    if (!trial.respawning || trial.recoveryPos) errors.push('Manual reset used local retry');
    trial._completeRespawn();
    if (trial.playerPos.distanceTo(trial.currentCamp.spawnPos) > 0.01) errors.push('Missed camp reset');
  }

  // Walk into Willow Creek from either bank and verify soft-fail local bank recovery.
  for (const [sign, sx, sz] of [[-1, 77, -795], [1, 77, -816]]) {
    const start = groundPoint(sx, sz);
    const trial = Object.assign(Object.create(game), {
      currentCamp: level.campsites[3], playerPos: start.clone(), playerVel: new Vector3(),
      ada: { group: { position: new Vector3() }, triggerSquash() {} },
      grounded: true, playerYaw: 0, crouchGraceTimer: 0, jumpBufferTimer: 0,
      input: { moveX: 0, moveZ: sign },
    });
    for (let i = 0; i < 180 && !trial.respawning; i++) trial._updatePlayer(1 / 60);
    if (!trial.respawning || !trial.recoveryPos) {
      errors.push(`Missing local Willow Creek retry in direction ${sign}`);
      continue;
    }
    let splashes = 0, fades = 0;
    trial.sound = { playSplash() { splashes++; }, playRespawn() {} };
    trial.ui = { setFade(active, local) { if (active && local) fades++; } };
    for (let frame = 0; frame < 60 && trial.respawning; frame++) trial._advanceRespawn(1 / 60);
    if (trial.respawning || splashes !== 3 || fades !== 1) errors.push(`Bad Willow Creek recovery in direction ${sign}`);
    trial.sound = trial.ui = silent;
    const bank = trial.playerPos;
    if ((bank.z + 806) * sign >= 0 || world.getWaterLevel(bank.x, bank.z) !== null ||
        bank.distanceTo(start) > 10) errors.push(`Unsafe Willow Creek retry in direction ${sign}`);
  }

  // Collect through the same interaction used by E, and round-trip the save.
  const originalStorage = window.localStorage;
  let saved;
  window.localStorage = {getItem: () => saved, setItem: (_, value) => { saved=value; }};
  const collector = Object.assign(Object.create(game), {
    _checkCampsitesAndInteractables: QA.QuietAscentGame.prototype._checkCampsitesAndInteractables,
    currentCamp:level.campsites[2], highestCampId:2, ui:silent,
    input:{interactPressed:true}, playerPos:groundPoint(49,-481),
  });
  collector._checkCampsitesAndInteractables();
  if (!collector.hasHook || !collector._loadSave()?.hasHook || level.hookModel.some(m => m.visible)) {
    errors.push('Crew hook pickup or save failed');
  }
  let hint;
  // Both warnings should replay on reload, even with a legacy save that marked them seen.
  saved = JSON.stringify({ ...JSON.parse(saved), creekHintSeen: true, ravineHintSeen: true });
  const run = Object.assign(Object.create(collector), collector._loadSave(), {
    input: { hookButton: {} }, hasInteractPrompt: false,
    ui: { isModalOpen: () => false, showControlHint(items) { hint = items[0]; }, hideControlHint() { hint = null; } },
    moveLookHintDone: true, jumpHintDone: true,
  });
  for (const [x, z, label] of [[2, -6, 'Try to stay dry'], [0, -516, 'Better not fall down there…']]) {
    run.playerPos = groundPoint(x, z);
    run._updateContextualHints(1 / 60);
    if (hint?.label !== label || hint.key) errors.push(`Missing hint: ${label}`);
    for (let i = 0; i < 185; i++) run._updateContextualHints(1 / 60);
    if (hint) errors.push(`Repeated hint: ${label}`);
  }
  for (const [mode, pad, key] of [
    ['keyboard', null, 'Shift + Space'], ['gamepad', 'xbox', 'LT + A'],
    ['gamepad', 'playstation', 'L2 + ✕'], ['touch', null, 'Quick ↓ ↑ on left'],
  ]) {
    run.input.lastInputMode = mode;
    run.input.gamepadType = pad;
    for (const [x,z,jumping,visible] of [
      [70,-708,false,false], [70,-718,false,true], [64,-737,false,true],
      [64,-737,true,false], [64,-737,false,true], [64,-749,false,false],
    ]) {
      run.playerPos = new Vector3(x,64,z);
      run.isLongJumping = jumping;
      run._updateContextualHints(1 / 60);
      if (visible ? hint?.key !== key || !/long jump/i.test(hint.label) : hint) {
        errors.push(`Incorrect long jump prompt for ${mode} at ${z}`);
      }
    }
  }
  const arrival = Object.assign(Object.create(collector), {
    currentCamp:level.campsites[3], highestCampId:3, input:{},
    playerPos:level.campsites[4].spawnPos.clone(),
  });
  arrival._checkCampsitesAndInteractables();
  const resume = arrival._loadSave();
  if (!resume?.hasHook || resume.maxCampId !== 4 || arrival._resolveSavedCamp(resume)?.camp !== level.campsites[4]) {
    errors.push('Sunward Camp save or resume failed');
  }
  window.localStorage = originalStorage;
  // A fresh hut should offer the pickup even when inventory was restored.
  const freshHook = { ...level.interactables.find(i => i.type === 'hook'), collected: false,
    promptText: 'Take traverse hook and read notice' };
  const returning = Object.assign(Object.create(collector), {
    level: { ...level, interactables: [freshHook], hookModel: [{ visible: true }] },
  });
  returning._checkCampsitesAndInteractables();
  if (!returning.hasHook || returning.level.hookModel[0].visible || freshHook.promptText !== 'Read maintenance notice') {
    errors.push('Returning player could not collect the hut hook');
  }
  const approachSeat = groundPoint(86.6,-926);
  if (!canWalk(groundPoint(84,-928),approachSeat)) errors.push('Sun Basin bench unreachable from trail');
  const lookout = Object.assign(Object.create(collector), {
    playerPos:approachSeat.clone(), playerVel:new Vector3(), grounded:true,
    playerYaw:0, input:{interactPressed:true,moveX:0,moveZ:0},
  });
  lookout._checkCampsitesAndInteractables();
  if (!basinBench || lookout.benchState?.bench!==basinBench) errors.push('Cannot select Sun Basin bench');
  else {
    lookout.input.interactPressed=false;
    lookout._updateBench(.8);
    if (lookout.benchState.phase!=='seated' || lookout.playerPos.distanceTo(basinBench.seatPos)>.01 ||
        lookout._findSurfaceBelow(basinBench.seatPos.x,52,basinBench.seatPos.z)!==52) errors.push('Invalid Sun Basin seat');
    for (const angle of [-.45,0,.45]) {
      for (let d=5;basinBench.seatPos.x+d<=bounds.maxX;d+=.5) {
        const y=world.getGrottoGroundHeight(basinBench.seatPos.x+d,basinBench.seatPos.z+d*Math.tan(angle));
        if (y===null || y>53-.14*d) { errors.push('Blocked Sun Basin outlook at '+d); break; }
      }
    }
    lookout.input.interactPressed=true;
    lookout._updateBench(.1);
    lookout._updateBench(.6);
    if (lookout.benchState || lookout.playerPos.distanceTo(approachSeat)>.01) errors.push('Cannot leave Sun Basin seat');
  }
  const bench = level.interactables.find(item => item.id === 'finch-bench');
  const rest = Object.assign(Object.create(collector), {
    playerPos:groundPoint(29,-584.4), playerVel:new Vector3(), grounded:true,
    playerYaw:0, input:{interactPressed:true,moveX:0,moveZ:0},
  });
  rest._checkCampsitesAndInteractables();
  if (rest.benchState?.bench !== bench) errors.push('Overlook bench cannot be selected');
  else {
    rest.input.interactPressed=false;
    rest._updateBench(.8);
    if (rest.benchState.phase !== 'seated' || rest.playerPos.distanceTo(bench.seatPos)>.01)
      errors.push('Cannot sit on overlook bench');
    rest.input.interactPressed=true;
    rest._updateBench(.1);
    rest._updateBench(.6);
    if (rest.benchState) errors.push('Cannot leave overlook bench');
    let note;
    rest.ui={showPrompt(){},openNote(data){note=data;}};
    rest.playerPos.copy(groundPoint(29,-583.25));
    rest._checkCampsitesAndInteractables();
    if (!note?.signature.includes('Arlo')) errors.push('Overlook note cannot be read');
  }
  for (const c of level.crossings.filter(c => !c.north)) {
    if (groundPoint(c.x,c.z).y > c.y-10) errors.push('Shallow gap at '+c.x);
  }
  function traverse(c, sign, useHook, release = .65, fps = 60, longJump = false, transfer = true) {
    const dir = c.axis.clone().multiplyScalar(sign);
    const start = new Vector3(c.x,c.y,c.z).addScaledVector(dir,-c.r-2);
    const trial = Object.assign(Object.create(game), {
      ui:silent, hasHook:true, playerPos:start, playerVel:dir.clone().multiplyScalar(7.6),
      grounded:true, playerYaw:0, crouchGraceTimer:0, jumpBufferTimer:0,
      input:{moveX:dir.x,moveZ:dir.z,hookHeld:useHook},
    });
    const anchors = new Set();
    const offset = c.rings ? c.rings[0].distanceTo(c.anchor) : 0;
    trial.ada = {group:{position:new Vector3()},triggerSquash(){}};
    trial.currentCamp = level.campsites[c.z < -720 ? 3 : 2];
    trial.safeGround = start.clone();
    for (let i=0; i<fps*4; i++) {
      if (longJump && i===Math.floor(fps*.23)) {
        trial.input.jumpPressed = trial.input.crouchHeld = trial.input.jumpHeld = true;
      }
      trial._updatePlayer(1/fps);
      trial.input.jumpPressed = false;
      const d = trial.playerPos.clone().sub(c.anchor).dot(dir);
      if (trial.swing) anchors.add(trial.swing.anchor);
      if (c.rings && d > -offset+(c.r-offset)*release && !trial.transferred) {
        trial.input.hookHeld = transfer && !trial.swing;
      } else if (d > offset+(c.r-offset)*release) trial.input.hookHeld=false;
      if (trial.respawning) {
        trial._completeRespawn();
        if (c.brokenBridge || c.z < -720) return trial.playerPos.distanceTo(trial.currentCamp.spawnPos) < 0.01 ? 'reset' : 'bad reset';
        const bank = trial.playerPos.clone().sub(c.anchor).dot(dir);
        if (bank > -c.r || bank < -c.r-6 || trial.swing || !trial.hasHook) return 'bad reset';
        return 'reset';
      }
      if (d>c.r+.35 && trial.grounded) return anchors.size === (c.rings ? 2 : 1) ? 'swung' : 'bypass';
    }
    return 'stuck';
  }
  for (const c of level.crossings) for (const sign of [-1,1]) {
    for (const fps of [30,60,120]) for (const r of [.55,.75,.95]) {
      if (traverse(c,sign,true,r,fps)!=='swung') errors.push('Failed swing at '+c.x+' sign '+sign+' release '+r+' fps '+fps);
    }
    if (c.rings) {
      for (const fps of [30,60,120]) for (let i=0;i<=30;i++) {
        const result=traverse(c,sign,true,i/20,fps,false,false);
        if (result!=='reset' && result!=='stuck') errors.push('Single swing bypass at '+i/20);
      }
    }
    if (traverse(c,sign,false,.65,60,true)!=='reset') errors.push('Can long jump over '+c.x);
    if (traverse(c,sign,false)!=='reset') errors.push('No reset on missed crossing '+c.z);
  }
  const brokenBridge = {brokenBridge:true, axis:new Vector3(0,0,-1), x:0, z:-530, y:40, r:9, anchor:new Vector3(0,48,-530)};
  for (const sign of [-1,1]) {
    if (traverse(brokenBridge,sign,false,.65,60,true)!=='reset') errors.push('Bridge bypass or bad recovery');
  }
  for (let x=5; x<=90; x+=5) {
    if (groundPoint(x,-565).y < 60) errors.push('Low ridge behind far bank at '+x);
  }
  const ridge = world.graph.getEdge('high_wood').waypoints.filter(p => p.z <= -600 && p.z >= -634);
  for (let i=1; i<ridge.length; i++) {
    const a=groundPoint(ridge[i-1].x,ridge[i-1].z), b=groundPoint(ridge[i].x,ridge[i].z);
    if (!canWalk(a,b) || !canWalk(b,a)) errors.push('Upper ridge requires a jump or hook');
  }
  // Follow the trail continuously, including the upstream detour and return down the far bank.
  const route = ['cedar_rise','crew_path','far_bank','high_wood'].flatMap((id,i) => {
    const pts = world.graph.getEdge(id).waypoints;
    return i===0 ? pts.slice(0,-1) : i===1 ? pts.slice(1,-1) : i===2 ? pts.slice(1) : pts.slice(2);
  });
  function hike(sign) {
    const pts = sign>0 ? route.slice() : route.slice().reverse();
    const a = pts.shift();
    const t = Object.assign(Object.create(game), {ui:silent,hasHook:true,
      playerPos:groundPoint(a.x,a.z),playerVel:new Vector3(),grounded:true,playerYaw:0,
      crouchGraceTimer:0,jumpBufferTimer:0,input:{}});
    for (const target of pts) {
      let reached=false;
      for (let tick=0;tick<900;tick++) {
        const p=t.playerPos, dx=target.x-p.x, dz=target.z-p.z, distance=Math.hypot(dx,dz);
        if (distance<.65) {reached=true;break;}
        const c=t._nearCrossing(2.5);
        const progress=c && ((p.x-c.x)*dx+(p.z-c.z)*dz)/distance;
        const hookHeld=!!c && (c.rings ? (progress < -4.8 || (progress < 13.2 && (!t.swing || t.transferred))) : progress < .7*c.r);
        // The trail itself is walkable. Jump only for raised platforms.
        const jump=!c && t.grounded && level.platforms.some(plat =>
          plat.topY>p.y+.4 && plat.topY<p.y+3 && t._isOverPlatform(plat,p.x+2*dx/distance,p.z+2*dz/distance,.4));
        t.input={moveX:dx/distance,moveZ:dz/distance,hookHeld,jumpPressed:jump,jumpHeld:true};
        t._updatePlayer(1/60);
        if(t.respawning) break;
      }
      if(!reached) { errors.push('Stuck on hike '+sign+' at '+JSON.stringify(t.playerPos)+' toward '+JSON.stringify(target)); return;}
    }
  }
  hike(1);
  hike(-1);
  // Check both edges of every deck from elevated viewpoints on the far routes.
  // Use only terrain for occlusion, so a change in tree placement cannot expose the boards.
  for (const [fromX, fromZ, near, far] of [
    [-29, -242, -190, -271], [-28, -244, -190, -271],
    [-33, -347, -327, -385], [-30, -361, -327, -385],
  ]) {
    for (const span of level.platforms) {
      if (!span.cut || span.position.z > near || span.position.z < far) continue;
      for (const u of [-1, 1]) for (const v of [-1, 0, 1]) {
        const p = QA.Placement.pointOnPlatform(span, { u, v });
        let hidden = false;
        for (let j = 1; j < 80; j++) {
          const f = j / 80;
          const ground = world.getGrottoGroundHeight(fromX + f * (p.x - fromX), fromZ + f * (p.z - fromZ));
          if (ground > 23 + f * (p.y + 2 - 23)) {
            hidden = true;
            break;
          }
        }
        if (!hidden) errors.push(`Boardwalk near z=${p.z} visible from (${fromX}, ${fromZ})`);
      }
    }
  }

  const stairLip = new Vector3(6, 13.05, -396.5);
  const upperLip = new Vector3(6, 19.55, -409.5);
  // The upper flight must project past the rim and be visible from the lower flight.
  const upper = level.platforms.filter(p => p.surface === 'wood' && p.position.z < -404);
  const nose = upper[0];
  if (!nose || nose.position.z < -406.1 || !upper.some(p => p.position.z <= -417)) {
    errors.push('Missing exposed upper flight at the stair break');
  } else {
    for (let i = 0; i <= 60; i++) {
      const z = -393 + (nose.position.z + 393) * i / 60;
      const sightY = 12.6 + (nose.topY - 12.6) * i / 60;
      if (world.getGrottoGroundHeight(6, z) >= sightY) {
        errors.push('Cliff obscures the upper stair break');
        break;
      }
    }
  }
  if (world.placedFoliage.some(t => t.type === 'alder' && t.z < -397 && t.z > -420 && Math.abs(t.x - 6) < 8)) {
    errors.push('Tree crowds the upper stair flight');
  }
  const approach = world.graph.getEdge('alder_bank').waypoints.map(p => groundPoint(p.x, p.z));
  for (const [from, to] of [
    ...approach.slice(1).map((p, i) => [approach[i], p]),
    [new Vector3(35, 9.25, -251), new Vector3(19, 9.25, -267)],
    ...['limestone_hollow', 'alder_spur'].flatMap(id => {
      const pts = world.graph.getEdge(id).waypoints.map(p => groundPoint(p.x, p.z));
      if (id === 'alder_spur') return [[groundPoint(-19, -233), pts[4]], [pts[4], pts[5]], [pts[5], pts[6]], [pts[6], groundPoint(-17, -250)]];
      const indices = [0, 1, 2, 12, 13, 14];
      return indices.map(i => [pts[i], pts[i + 1]]);
    }),
    [groundPoint(9, -268), groundPoint(6, -272)],
    [groundPoint(6, -387), stairLip],
    [upperLip, new Vector3(6, 23.8, -418.95)],
    [new Vector3(6, 23.8, -418.95), groundPoint(10, -418.95)],
  ]) {
    if (!canWalk(from, to) || !canWalk(to, from)) {
      errors.push(`Blocked walking route from (${from.x}, ${from.z}) to (${to.x}, ${to.z})`);
    }
  }
  if (canWalk(stairLip, upperLip)) errors.push('Stair washout can be walked straight up');

  // Universal non-vista perimeter invariant: all 4 terrain rims outside declared
  // vista arcs must have an impassable enclosing slope (> 1.28) within 10m of the edge.
  const rimChecks = [
    { name: 'west', fixed: bounds.minX, dir: 1, axis: 'x', from: bounds.minZ + 4, to: bounds.maxZ - 4 },
    { name: 'east', fixed: bounds.maxX, dir: -1, axis: 'x', from: bounds.minZ + 4, to: bounds.maxZ - 4 },
    { name: 'north', fixed: bounds.minZ, dir: 1, axis: 'z', from: bounds.minX + 4, to: bounds.maxX - 4 },
    { name: 'south', fixed: bounds.maxZ, dir: -1, axis: 'z', from: bounds.minX + 4, to: bounds.maxX - 4 },
  ];
  for (const rim of rimChecks) {
    for (let t = rim.from; t <= rim.to; t += 4) {
      const rx = rim.axis === 'x' ? rim.fixed + rim.dir * 0.5 : t;
      const rz = rim.axis === 'z' ? rim.fixed + rim.dir * 0.5 : t;
      if (world.graph.isInVistaArc(rx, rz)) continue;
      let maxSlope = 0;
      for (let d = 1; d <= 10; d++) {
        const px = rim.axis === 'x' ? rim.fixed + rim.dir * d : t;
        const pz = rim.axis === 'z' ? rim.fixed + rim.dir * d : t;
        const grad = world.getTerrainGradient(px, pz, 0.65);
        if (grad && grad.slope > maxSlope) maxSlope = grad.slope;
      }
      if (maxSlope <= 1.28) {
        errors.push(`Unenclosed ${rim.name} terrain perimeter near (${rx.toFixed(1)}, ${rz.toFixed(1)}) (max slope ${maxSlope.toFixed(2)})`);
        break;
      }
    }
  }

  // Outside a vista arc, players must not be able to jump/run off the eastern world edge.
  for (const [startX, startY, startZ] of [
    [46, 9.25, -236], [46, 9.25, -241], [46, 9.25, -246], [46, 9.25, -250],
    [40, 9.25, -356], [40, 9.25, -365],
  ]) {
    const trial = Object.assign(Object.create(game), {
      playerPos: new Vector3(startX, startY, startZ), playerVel: new Vector3(7.6, 0, 0),
      grounded: true, crouchGraceTimer: 0, jumpBufferTimer: 0, playerYaw: 0,
      input: { moveX: 1, moveZ: 0, jumpPressed: true, jumpHeld: true },
    });
    for (let i = 0; i < 180; i++) {
      trial._updatePlayer(1 / 60);
      trial.input.jumpPressed = i % 35 === 0;
      if (trial.playerPos.x >= bounds.maxX - 0.5) {
        errors.push(`Player can reach eastern world edge near z=${startZ}`);
        break;
      }
    }
  }

  // Sample the full width, since a bank can bury just one side of a bend.
  for (const span of level.platforms) {
    if (span.surface !== 'wood' || span.position.z > -190) continue;
    const steps = Math.ceil(span.halfD * 4);
    let highest = -Infinity;
    for (let i = 0; i <= steps; i++) {
      for (const u of [-1, -0.5, 0, 0.5, 1]) {
        const p = QA.Placement.pointOnPlatform(span, { u, v: 2 * i / steps - 1 });
        highest = Math.max(highest, world.getGrottoGroundHeight(p.x, p.z));
      }
    }
    if (highest >= span.topY) errors.push(`Terrain covers the boardwalk near z=${span.position.z}`);
  }

  const stoneTops = (nearZ, farZ) => level.platforms
    .filter(p => p.surface === 'stone' && p.position.z < nearZ && p.position.z > farZ)
    .map(p => new Vector3(p.position.x, p.topY, p.position.z));
  const deck = (x, z) => new Vector3(x, 9.25, z);
  const detour = stoneTops(-215, -265);
  const cave = stoneTops(-338, -372);
  const cavePlats = level.platforms.filter(p => p.surface === 'stone' && p.position.z < -338 && p.position.z > -372);
  if (cavePlats.length !== world.cave.length || cavePlats.some((p, i) => p.type !== 'box' || p.halfW <= world.cave[i][3])) {
    errors.push('Cave ledges must be full-width stone shelves keyed into both cave walls');
  }
  // Missed landings in any trough between full-width shelves must be recoverable.
  for (let i = 1; i < cave.length; i++) {
    const midX = (cave[i - 1].x + cave[i].x) / 2;
    const midZ = (cave[i - 1].z + cave[i].z) / 2;
    const lower = cave[i - 1].y <= cave[i].y ? cave[i - 1] : cave[i];
    if (![4, 5, 6, 7.6].some(speed => canJump(groundPoint(midX, midZ), lower, speed))) {
      errors.push(`No recovery jump from cave trough ${i - 1}-${i} at (${midX.toFixed(1)}, ${midZ.toFixed(1)})`);
    }
  }
  const shelves = stoneTops(-396, -411).filter(p => p.x > 9);
  // Take off from the west half of the wide last shelf, facing the surviving flight.
  if (shelves.length) shelves[shelves.length - 1].x = 10;
  const beds = level.platforms.filter(p => p.surface === 'stone' && p.position.z < -396 && p.position.z > -411);
  if (beds.length !== 5 || beds.some(p => p.type !== 'box' || p.halfW < 2.5 * p.halfD) ||
      shelves.some((p, i) => i && (p.y <= shelves[i - 1].y || Math.abs(p.x - shelves[i - 1].x) > 3))) {
    errors.push('Slate climb needs wide, shallow steps stacked up the cliff');
  }
  for (let x = 3; x <= 18; x++) {
    if (canWalk(groundPoint(x, -393), groundPoint(x, -413))) {
      errors.push(`Walkable shortcut around the collapsed stairs at x=${x}`);
    }
  }
  if (!detour.length || !shelves.length) errors.push('Missing Woodland 1 crossing or climb');
  let jumps = 0;
  for (const route of [
    [deck(20, -205.5), deck(20, -211)],
    [deck(25, -225), deck(29.4, -229.4)],
    [deck(46, -239.5), deck(46, -245.5)],
    [deck(20, -217), ...detour.slice(0, 7), groundPoint(-19, -233)],
    [groundPoint(-17, -250), ...detour.slice(7), groundPoint(9, -268)],
    [deck(17, -343), deck(17, -349)],
    [deck(22.5, -351), deck(28.5, -351)],
    [deck(20, -370), deck(16, -374)],
    [groundPoint(-25, -337), ...cave, groundPoint(-25, -373)],
    [stairLip, ...shelves, upperLip],
  ]) {
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i];
      for (const [from, to] of [[a, b], [b, a]]) {
        jumps++;
        if (![6, 7.6, 5, 4].some(speed => canJump(from, to, speed))) {
          errors.push(`Jump failed from (${from.x}, ${from.z}) to (${to.x}, ${to.z})`);
        }
      }
    }
  }

  const log = typeof print === 'function' ? print : console.log;
  log(
    `Validated ${level.platforms.length} platforms, ${level.placedProps.length} grounded props, ` +
      `${world.placedFoliage.length} habitat foliage items, ${level.campsites.length} campsites, ${jumps} Woodland 1 jumps, ${level.crossings.length * 18} swing trials, both Woodland 2 directions and both Canyons routes and descents at 30/60/120 FPS.`
  );

  if (errors.length > 0) {
    log(`FAILED with ${errors.length} level invariant violation(s):`);
    for (const err of errors) {
      log(`  - ${err}`);
    }
    if (typeof quit === 'function') quit(1);
    if (typeof process !== 'undefined') process.exit(1);
    throw new Error(`Level validation failed (${errors.length} errors)`);
  }

  log('PASS: 0 level invariant violations.');
})();

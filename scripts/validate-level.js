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
    constructor(geo, mat) { super(); this.geometry = geo; this.material = mat; }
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
    BoxGeometry: BufferGeometry,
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

  // Load game modules in the same order as index.html
  if (typeof load === 'function') {
    load('js/placement.js');
    load('js/builder.js');
    load('js/world.js');
    load('js/level.js');
  } else {
    const fs = require('fs');
    const vm = require('vm');
    for (const file of ['js/placement.js', 'js/builder.js', 'js/world.js', 'js/level.js']) {
      vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file });
    }
  }

  const QA = globalThis.QuietAscent;
  const scene = new THREE.Scene();
  const world = new QA.MountainWorld(scene, null);
  const level = new QA.Phase1Level(scene, world, null);
  const errors = QA.Placement.validateLevel(world, level);

  const log = typeof print === 'function' ? print : console.log;
  log(
    `Validated ${level.platforms.length} platforms, ${level.placedProps.length} grounded props, ` +
      `${world.placedFoliage.length} habitat foliage items, ${level.campsites.length} campsites.`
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

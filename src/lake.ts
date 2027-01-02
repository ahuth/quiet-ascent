// The lake: a surface that holds the country upside down until something touches it, the dock,
// the boat, and the far side of the island. Nothing here takes a guessed height. The dock stands on
// the water's level, and the boat goes wherever there is depth enough to float it.
function createLakeModule(QA: Window['QuietAscent']) {
  const V = THREE.Vector3, MU = THREE.MathUtils, { Builder } = QA.Features;
  const DROPS = 40, LIFE = 9; // Rings on the water at once, and the seconds one takes to die away.
  const DRAUGHT = .3, HULL = { long: 4.3, wide: 1.5, high: .62 }, WADE = .55;

  // ------------------------------------------------------------------ WATER
  interface WaterDrop { x: number; y: number; z: number; w: number; toArray(out: number[], at: number): void }
  const drops: WaterDrop[] = Array.from({ length: DROPS }, () => ({ x: 0, y: 0, z: -99, w: 0, toArray(out: number[], at: number) { out[at] = this.x; out[at + 1] = this.y; out[at + 2] = this.z; out[at + 3] = this.w; } }));
  const activeDrops = { value: 0 };
  let clock = 0;
  const hull = new V(0, 999, 0); // Where the boat lies, and which way it points
  // Something touches the water. Each ring runs outward and fades by itself.
  function drop(x: number, z: number, strength = 1) {
    let slot = activeDrops.value;
    if (slot < DROPS) {
      activeDrops.value = slot + 1;
    } else {
      // Reuse the oldest active drop when full.
      let oldest = 0, minT = drops[0].z;
      for (let i = 1; i < DROPS; i++) if (drops[i].z < minT) { minT = drops[i].z; oldest = i; }
      slot = oldest;
    }
    const d = drops[slot];
    d.x = x; d.y = z; d.z = clock; d.w = strength;
    QA.Water?.impulse(x, z, 0.42 + 0.16 * Math.min(2, strength), 0.22 * Math.min(2, strength));
  }
  function tick(time: number) {
    clock = time;
    let n = activeDrops.value;
    if (n === 0) return;
    let write = 0;
    for (let i = 0; i < n; i++) {
      const age = time - drops[i].z;
      if (age >= 0 && age <= LIFE) {
        if (write !== i) {
          const dst = drops[write], src = drops[i];
          dst.x = src.x; dst.y = src.y; dst.z = src.z; dst.w = src.w;
        }
        write++;
      }
    }
    activeDrops.value = write;
  }

  const surface = `
    { // The boat is dry inside.
      vec2 to=p.xz-hull.xy; float s=sin(hull.z), c=cos(hull.z); vec2 b=vec2(to.x*c-to.y*s,to.x*s+to.y*c); float t=b.y/4.3+.5;
      float full=t<.55?.78+.22*sin(t*2.856):pow(max(0.,cos((t-.55)*3.49)),.62);
      if(t>.015&&t<.985&&abs(b.x)<.75*full*.90) discard;
    }
    vec3 eye=cameraPosition-p; float far=length(eye); vec3 v=-eye/far;
    vec2 g=.0035*vec2(noise(p.xz*.55+time*.10)-.5,noise(p.zx*.50-time*.08)-.5); // Hardly a breath.
    if(waterWaveActive>.5){
      vec2 wUv=(p.xz-waterWaveOrigin.xy)/waterWaveOrigin.z+.5;
      vec2 wEdge=min(wUv,1.-wUv);
      float inWin=smoothstep(0.,.08,min(wEdge.x,wEdge.y));
      if(inWin>.001){
        vec4 ws=texture2D(waterWave,clamp(wUv,0.,1.));
        g+=ws.ba*inWin*.28;
      }
    } else if(far<150. && activeDrops>0) for(int i=0;i<${DROPS};i++){
      if(i>=activeDrops) break;
      vec4 d=drops[i]; float age=time-d.z; if(age<0.||age>${LIFE}.) continue;
      vec2 to=p.xz-d.xy; float r=length(to), front=.15+age*1.15, x=r-front; if(x>1.3||x<-2.2) continue;
      float a=d.w*exp(-age*.42)*(1.-smoothstep(${LIFE - 3}.,${LIFE}.,age))/(1.+.32*r)*exp(-x*x*(x>0.?2.6:.75));
      g+=to/max(r,.06)*cos(x*4.6)*a*.16;
    }
    vec4 at=mirrorAt*vec4(p.x+g.x*7.,p.y,p.z+g.y*7.,1.);
    vec3 skyward=mix(horizonInk(v),vec3(.47,.67,.84),smoothstep(.03,.55,-v.y));
    // Far off it shows the sky, and a dark band where the woods come down to it.
    vec3 flat_=mix(skyward,vec3(.17,.32,.36),edge(ink.y+.10*noise(p.xz*.05),.34,.18)*.72);
    vec3 back=mix(flat_,texture2D(mirror,at.xy/at.w).rgb,mirrored);
    float face=1.-clamp(-v.y,0.,1.), held=mix(.30,.95,pow(face,2.2));
    float shallow=1.-smoothstep(.04,1.35,vDepth);
    vec3 depth=mix(vec3(.06,.23,.28),vec3(.24,.48,.42),max(ink.y*ink.y,shallow*.78));
    c=mix(depth,back,held*(1.-shallow*.28));
    float slope=dot(g,normalize(SUN.xz));
    c=mix(c,vec3(.88,.95,.97),edge(slope,.018,.009)*.44); c*=1.-.24*edge(-slope,.018,.009);
    // A thin bright line where it meets the land, gently lapping in the shallows.
    float shoreLine=max(edge(ink.y+.05*(noise(p.xz*1.7+time*.15)-.5),.985,.01),
      (1.-smoothstep(.01,.16+.04*sin(time*1.8+p.x*.5+p.z*.4),vDepth))*.85);
    c=mix(c,vec3(.82,.92,.92),shoreLine*.36);
  `;

  function water() {
    const { paint } = QA;
    const own = { drops: { value: drops }, activeDrops, mirror: { value: null }, mirrorAt: { value: new THREE.Matrix4() }, mirrored: { value: 0 }, hull: { value: hull } };
    const material = paint(surface, {
      declare: 'attribute float aDepth; varying float vDepth; uniform sampler2D waterWave; uniform vec4 waterWaveOrigin; uniform float waterWaveActive;',
      vertex: `
        vDepth = aDepth;
        float depthPin = smoothstep(.02, .30, aDepth);
        float swell = .014 * sin(time * 1.2 + p.x * .16) * cos(time * .9 + p.z * .14) * depthPin;
        float simH = 0.;
        if (waterWaveActive > .5) {
          vec2 wUv = (p.xz - waterWaveOrigin.xy) / waterWaveOrigin.z + .5;
          vec2 wEdge = min(wUv, 1. - wUv);
          float inWin = smoothstep(0., .08, min(wEdge.x, wEdge.y));
          if (inWin > .001) simH = texture2D(waterWave, clamp(wUv, 0., 1.)).r * .045 * inWin * depthPin;
        }
        p.y += swell + simH;
      `,
      head: `varying float vDepth; uniform sampler2D waterWave; uniform vec4 waterWaveOrigin; uniform float waterWaveActive; uniform vec4 drops[${DROPS}]; uniform int activeDrops; uniform sampler2D mirror; uniform mat4 mirrorAt; uniform float mirrored; uniform vec3 hull;`,
      uniforms: { ...paint.uniforms, ...QA.Water.uniforms, ...own },
    });
    return material;
  }

  interface LakeRef { level: number; shore(x: number, z: number): number }
  interface LakeSurfaceGeometry extends THREE.BufferGeometry { lake: LakeRef }
  interface LakeWorldRef {
    graph: { lakes: LakeRef[]; barred(x: number, z: number): boolean };
    underfoot?: THREE.Object3D[];
    shafts?: THREE.Object3D[];
    flora?: { setReflectionMode(on: boolean): void };
    solids: { round(x: number, z: number, r: number, minY: number, maxY: number): void };
    textures: unknown;
    getGrottoGroundHeight(x: number, z: number): number | null;
    getWaterLevel(x: number, z: number): number | null;
    getTerrainGradient(x: number, z: number): { slope: number } | null;
  }
  interface PierRef {
    y: number;
    half: number;
    yaw: number;
    end: THREE.Vector3;
    start: THREE.Vector3;
    inside(px: number, pz: number, pad?: number): number;
    nearest(px: number, pz: number): { x: number; z: number; d: number };
  }
  interface LakeLevelRef {
    pier?: PierRef;
    boat?: Rowboat;
    keepsake?: { type: string; id: string; position: THREE.Vector3; radius: number; promptText: string; opened: boolean; stone: THREE.Group; lift(off: boolean): void };
    wallColliders: { cx: number; cz: number; maxY: number; radius?: number; halfW?: number; halfD?: number }[];
    interactables: unknown[];
    cameraOccluders: THREE.Object3D[];
  }
  interface BoatDeck {
    type: 'box';
    position: THREE.Vector3;
    halfW: number;
    halfD: number;
    height: number;
    surface: string;
    boat: Rowboat;
    v: number;
    top: number;
    lip?: number;
    topY: number;
    rotationY: number;
  }

  // The country seen from under the water, drawn only while the lake is in view and near.
  function surfaceMesh(world: LakeWorldRef, geometry: LakeSurfaceGeometry) {
    const lake = geometry.lake, mesh = new THREE.Mesh(geometry, water()), { uniforms } = mesh.material as THREE.ShaderMaterial;
    const under = new THREE.PerspectiveCamera(), target = new THREE.WebGLRenderTarget(4, 4, { samples: 0 });
    const size = new THREE.Vector2(), view = new THREE.Vector3(), look = new THREE.Vector3();
    const plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
    const camQuat = new THREE.Quaternion(), planeN = new V(0, 1, 0);
    const lastPos = new V(1e9, 0, 0), lastQuat = new THREE.Quaternion(), lastHull = new V(1e9, 0, 0);
    let lastRenderTime = -99, hasFrame = false;
    const wasVis: boolean[] = [];
    target.texture.encoding = THREE.sRGBEncoding; target.texture.generateMipmaps = false;
    uniforms.mirror.value = target.texture;
    let busy = false;
    mesh.userData.noShadow = true; mesh.renderOrder = 1;
    mesh.onBeforeRender = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) => {
      if (busy || !(camera instanceof THREE.PerspectiveCamera)) return;
      view.setFromMatrixPosition(camera.matrixWorld);
      const away = Math.max(0, lake.shore(view.x, view.z)) + Math.max(0, view.y - lake.level - 20) * .6;
      const near = uniforms.mirrored.value = 1 - MU.smoothstep(away, 45, 85);
      if (near <= 0 || view.y < lake.level + .02) { uniforms.mirrored.value = 0; return; }
      camera.getWorldQuaternion(camQuat);
      renderer.getDrawingBufferSize(size);
      // Cap reflection resolution to 640px wide (max half-res) for 3-4x less fill-rate on HiDPI screens.
      const w = Math.max(4, Math.min(size.x >> 1, 640));
      const h = Math.max(4, Math.round(w * size.y / Math.max(1, size.x)));
      const resized = target.width !== w || target.height !== h;
      if (resized) { target.setSize(w, h); hasFrame = false; }
      // Skip re-rendering the reflection when camera and boat are completely still (refresh periodically for clouds/smoke).
      if (hasFrame && clock - lastRenderTime < 0.16 &&
        view.distanceToSquared(lastPos) < 1e-5 &&
        Math.abs(camQuat.dot(lastQuat)) > 0.999999 &&
        hull.distanceToSquared(lastHull) < 1e-5) {
        return;
      }
      busy = true;
      lastPos.copy(view); lastQuat.copy(camQuat); lastHull.copy(hull); lastRenderTime = clock; hasFrame = true;
      // The same eye, as far below the surface as it is above it.
      look.set(0, 0, -1).applyMatrix4(camera.matrixWorld); look.y = 2 * lake.level - look.y;
      under.position.set(view.x, 2 * lake.level - view.y, view.z);
      under.up.set(0, 1, 0).applyQuaternion(camQuat); under.up.y *= -1; under.up.negate();
      under.lookAt(look); under.near = camera.near; under.far = camera.far; under.updateMatrixWorld(); under.projectionMatrix.copy(camera.projectionMatrix);
      uniforms.mirrorAt.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(under.projectionMatrix).multiply(under.matrixWorldInverse);
      // Nothing below the surface belongs in the picture.
      plane.set(planeN.set(0, 1, 0), -lake.level + .02).applyMatrix4(under.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const m = under.projectionMatrix.elements;
      q.set((Math.sign(clip.x) + m[8]) / m[0], (Math.sign(clip.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
      clip.multiplyScalar(2 / clip.dot(q)); m[2] = clip.x; m[6] = clip.y; m[10] = clip.z + 1; m[14] = clip.w;
      const before = renderer.getRenderTarget();
      const underfoot = world.underfoot || [], shafts = world.shafts || [];
      const nUnder = underfoot.length, nShafts = shafts.length;
      wasVis.length = nUnder + nShafts;
      mesh.visible = false;
      for (let i = 0; i < nUnder; i++) { wasVis[i] = underfoot[i].visible; underfoot[i].visible = false; }
      for (let i = 0; i < nShafts; i++) { wasVis[nUnder + i] = shafts[i].visible; shafts[i].visible = false; }
      // Use lightweight tree portraits instead of 3D fluted boughs in the rippled reflection.
      world.flora?.setReflectionMode(true);
      renderer.setRenderTarget(target); renderer.state.buffers.depth.setMask(true); renderer.clear(); renderer.render(scene, under); renderer.setRenderTarget(before);
      world.flora?.setReflectionMode(false);
      mesh.visible = true;
      for (let i = 0; i < nUnder; i++) underfoot[i].visible = wasVis[i];
      for (let i = 0; i < nShafts; i++) shafts[i].visible = wasVis[nUnder + i];
      busy = false;
    };
    return mesh;
  }

  // -------------------------------------------------------------------- BOAT
  const STEP = 4.2; // Metres from the middle of the boat that Ada can step out to, and so step in from
  // The shape of the hull, from which comes everything that is drawn or stood on: how far it reaches to either
  // side `v` metres from the middle, and the thwarts across it as [v, width].
  const beam = (v: number) => { const t = MU.clamp(v / HULL.long + .5, 0, 1); return HULL.wide / 2 * (t < .55 ? .78 + .22 * Math.sin(t / .55 * Math.PI / 2) : Math.max(0, Math.cos((t - .55) / .45 * Math.PI / 2)) ** .62); };
  const FLOOR = -.065, GUNWALE = .42, THWART = { top: .2225, deep: .28 }, THWARTS = [[-1.55, 1.16], [-.1, 1.38], [1.15, 1.06]];
  // Ada faces the stern to row, as anyone does. `yaw` is the way the bow points.
  class Rowboat {
    world: LakeWorldRef;
    level: LakeLevelRef;
    lake: LakeRef;
    mooring: { x: number; z: number; yaw: number };
    type = 'boat';
    id = 'rowboat';
    // The thwart, over where she is put when she sits on it.
    seatTop = THWART.top - .02;
    radius = STEP + .2;
    position: THREE.Vector3;
    phase: number;
    oar: [number, number];
    time: number;
    trod: { at: number; by: number };
    decks: BoatDeck[];
    fore: number;
    x = 0;
    z = 0;
    yaw = 0;
    speed = 0;
    turn = 0;
    wake = 0;
    stroke?: { t: number; power: number; pull: number; lean: number; working: boolean };
    model?: { group: THREE.Group; oars: THREE.Group[] };

    constructor(world: LakeWorldRef, level: LakeLevelRef, mooring: { x: number; z: number; yaw: number }) {
      this.world = world; this.level = level; this.lake = world.graph.lakes[0]; this.mooring = mooring;
      this.position = new V(); this.phase = 0; this.oar = [0, 0]; this.time = 0; this.trod = { at: -99, by: 0 };
      // What she can stand on: the floor, a length at a time as the hull narrows, and the thwarts.
      const deck = (v: number, top: number, halfW: number, halfD: number, lip?: number): BoatDeck => ({ type: 'box', position: new V(), halfW, halfD, height: .3, surface: 'wood', boat: this, v, top, lip, topY: 0, rotationY: 0 });
      this.decks = THWARTS.map(([v, w]) => deck(v, THWART.top, w / 2, THWART.deep / 2, .1));
      this.fore = 0; // How far forward there is room to stand
      for (let i = 0, n = 16, d = HULL.long / n; i < n; i++) { const v = (i + .5) * d - HULL.long / 2, half = Math.min(beam(v - d / 2), beam(v + d / 2)); if (half > .25) { this.decks.push(deck(v, FLOOR, half, d / 2)); this.fore = v + d / 2; } }
      this.home();
    }
    home() { const { x, z, yaw } = this.mooring; this.x = x; this.z = z; this.yaw = yaw; this.speed = 0; this.turn = 0; this.wake = 0; this.sit(); }
    get promptText() { return this.moored ? 'Take the boat out' : 'Take the oars'; }
    get moored() { return Math.hypot(this.x - this.mooring.x, this.z - this.mooring.z) < .5; }
    sit() { this.position.set(this.x, this.lake.level + .2, this.z); hull.set(this.x, this.z, this.yaw); this.float(); }
    // The decks go wherever the boat does, and rise and fall with it.
    float() { const y = this.lake.level + this.bob; for (const d of this.decks) { const [x, z] = this.hull(0, d.v); d.position.set(x, d.topY = y + d.top, z); d.rotationY = this.yaw; } }
    local(x: number, z: number): [number, number] { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), dx = x - this.x, dz = z - this.z; return [dx * c - dz * s, dx * s + dz * c]; }
    // The sides keep her in until she jumps, or climbs out on to the dock. Gives the place inside them nearest to where she is, if she is past them.
    inside({ x, y, z }: { x: number; y: number; z: number }): [number, number] | null {
      const [u, v] = this.local(x, z), w = MU.clamp(v, .3 - HULL.long / 2, this.fore), half = beam(w) - .2;
      if (y > this.lake.level + this.bob + GUNWALE || Math.abs(v - w) > .6 || Math.abs(u) > half + .54) return null;
      const a = MU.clamp(u, -half, half);
      return a === u && w === v ? null : this.hull(a, w);
    }
    // Inside the hull there is no water, though the floor is a little below the lake.
    dry({ x, z }: XZ) { const [u, v] = this.local(x, z); return Math.abs(v) < HULL.long / 2 && Math.abs(u) < beam(v); }
    tread(by: number) { this.trod = { at: this.time, by: Math.min(1, by / 9) }; drop(this.x, this.z, .5 + this.trod.by); }
    hull(u: number, v: number, x = this.x, z = this.z, yaw = this.yaw): [number, number] { const s = Math.sin(yaw), c = Math.cos(yaw); return [x + c * u + s * v, z - s * u + c * v]; }
    over(x: number, z: number, pad = 0) { const [u, v] = this.local(x, z); return Math.abs(u) < HULL.wide / 2 + pad && Math.abs(v) < HULL.long / 2 + pad; }

    // How badly a place fails to hold the boat: nothing in open water, more the harder it is aground.
    aground(x: number, z: number, yaw: number) {
      let sum = 0;
      for (const [u, v] of [[0, 2.15], [.5, 1.2], [-.5, 1.2], [.75, 0], [-.75, 0], [.6, -1.6], [-.6, -1.6], [0, -2.1]]) {
        const [px, pz] = this.hull(u, v, x, z, yaw), g = this.world.getGrottoGroundHeight(px, pz);
        sum += Math.max(0, (g ?? 99) - this.lake.level + DRAUGHT);
        // The streams in and out are no place for a boat.
        sum += Math.max(0, this.lake.shore(px, pz) + .1);
        const pier = this.level.pier;
        if (pier) { const d = pier.inside(px, pz, .12); if (d > 0) sum += d; }
      }
      return sum;
    }
    _settle(x: number, z: number, yaw: number) { const now = this.aground(this.x, this.z, this.yaw), then = this.aground(x, z, yaw); if (then > 0 && then > now - 1e-5) return false; this.x = x; this.z = z; this.yaw = yaw; return true; }

    row(dt: number, { moveX = 0, moveZ = 0 }: { moveX?: number; moveZ?: number } = {}, splash?: (strength: number) => void) {
      const pull = MU.clamp(-moveZ, -1, 1), lean = MU.clamp(moveX, -1, 1), working = Math.abs(pull) > .12 || Math.abs(lean) > .12, before = this.phase;
      // One long stroke: the blades go in, the boat gathers way, and it glides while they come round.
      if (working || this.phase % 1 > .02) this.phase += dt / 2;
      if (!working && Math.floor(this.phase) !== Math.floor(before)) this.phase = Math.floor(this.phase);
      const t = this.phase % 1, power = t > .08 && t < .5 ? Math.sin((t - .08) / .42 * Math.PI) : 0;
      if (working) { this.speed += pull * power * (pull > 0 ? 5.2 : 2.6) * dt; this.turn -= lean * (.25 + power) * (.95 - .06 * Math.abs(this.speed)) * dt; }
      this.speed *= Math.exp(-.32 * dt); this.turn *= Math.exp(-1.15 * dt);
      const yaw = this.yaw + this.turn * dt, x = this.x + Math.sin(yaw) * this.speed * dt, z = this.z + Math.cos(yaw) * this.speed * dt;
      if (!this._settle(x, z, yaw)) {
        // Against something, it swings or slides along before it stops.
        const swung = this._settle(this.x, this.z, yaw); if (!swung) this.turn *= -.2;
        if (!this._settle(x, this.z, this.yaw) && !this._settle(this.x, z, this.yaw)) { if (Math.abs(this.speed) > .7) splash?.(.3); this.speed *= -.25; } else this.speed *= Math.exp(-3 * dt);
      }
      const caught = before % 1 < .08 && t >= .08 || Math.floor(this.phase) !== Math.floor(before) && t >= .08, left = before % 1 < .5 && t >= .5;
      if (working && (caught || left)) {
        for (const side of [-1, 1]) if (!(Math.abs(pull) < .12 && side * lean > 0)) {
          const [px, pz] = this.hull(side * 2.15, caught ? .75 : -.75);
          drop(px, pz, caught ? .8 : .55);
          QA.Water?.splash(px, this.lake.level, pz, caught ? .85 : .55, 'oar');
        }
        splash?.(caught ? .2 : .1);
      }
      this.wake += Math.abs(this.speed) * dt;
      if (this.wake > .42) {
        this.wake = 0;
        const w = .32 + .22 * Math.min(3, Math.abs(this.speed));
        for (const side of [-1, 1]) {
          const [hx, hz] = this.hull(side * .66, this.speed > 0 ? -1.45 : 1.45);
          drop(hx, hz, w);
        }
      }
      this.stroke = { t, power, pull, lean, working };
      this.sit();
    }

    // Somewhere to step out on to: dry, gentle ground within a stride of the boat, or the dock.
    landing() {
      const { world, level, lake } = this, { pier } = level; let best: THREE.Vector3 | null = null, least = Infinity;
      const offer = (x: number, y: number, z: number, cost: number) => { if (cost < least) { least = cost; best = new V(x, y, z); } };
      if (pier) { const p = pier.nearest(this.x, this.z); if (p.d < HULL.long / 2 + .9) offer(p.x, pier.y, p.z, p.d - 1); }
      // Pre-filter colliders near the boat once instead of scanning all 15,000+ colliders 120 times.
      const nearWalls: { w: LakeLevelRef['wallColliders'][number]; r: number }[] = [], reach = STEP + 5;
      for (const w of this.level.wallColliders) {
        const wr = w.radius ?? Math.hypot(w.halfW ?? 0, w.halfD ?? 0);
        if (Math.abs(w.cx - this.x) < reach + wr && Math.abs(w.cz - this.z) < reach + wr && w.maxY > lake.level) nearWalls.push({ w, r: wr + .4 });
      }
      for (let r = 1.5; r <= STEP; r += .45) for (let i = 0; i < 20; i++) {
        const a = i * Math.PI / 10, x = this.x + Math.sin(a) * r, z = this.z + Math.cos(a) * r, y = world.getGrottoGroundHeight(x, z);
        if (y === null || y < lake.level + .06 || y > lake.level + 1.7 || (pier && pier.inside(x, z, .5) > 0) || world.graph.barred(x, z) || world.getWaterLevel(x, z) !== null) continue;
        const slope = world.getTerrainGradient(x, z)?.slope;
        if (slope === undefined || !(slope < .8)) continue;
        let blocked = false;
        for (let k = 0; k < nearWalls.length; k++) {
          const nw = nearWalls[k];
          if (nw.w.maxY > y + .1 && Math.hypot(nw.w.cx - x, nw.w.cz - z) < nw.r) { blocked = true; break; }
        }
        if (blocked) continue;
        offer(x, y, z, r + slope);
      }
      return best;
    }

    // Where Ada sits, and where she looks.
    seat(out: THREE.Vector3) { const [x, z] = this.hull(0, -.1); return out.set(x, this.lake.level + this.bob + .02, z); }
    // Where she gets up to: the floor at her feet, between her thwart and the one behind it.
    stand(out: THREE.Vector3) { const [x, z] = this.hull(0, (THWARTS[0][0] + THWARTS[1][0]) / 2); return out.set(x, this.lake.level + this.bob + FLOOR, z); }
    // It sits a little on the water, and dips when she lands in it.
    get bob() { const t = this.time - this.trod.at; return .018 * Math.sin(this.time * 1.3) + .012 * Math.sin(this.time * 2.1) - (t < 2 ? .09 * this.trod.by * Math.exp(-3 * t) * Math.sin(7 * t) : 0); }

    // With nobody at the oars it glides on until the way comes off it, and sooner with nobody in it.
    glide(dt: number, carrying: boolean) {
      if (Math.abs(this.speed) + Math.abs(this.turn) < .01) { this.speed = this.turn = 0; return; }
      if (!carrying) { const k = Math.exp(-1.3 * dt); this.speed *= k; this.turn *= k; }
      this.row(dt);
    }

    // `aboard` while she is at the oars.
    update(dt: number, aboard = false) {
      this.time += dt;
      this.float();
      const { model } = this; if (!model) return;
      model.group.position.set(this.x, this.lake.level + this.bob, this.z);
      const s = this.stroke, rock = aboard && s ? s.power : 0;
      model.group.rotation.set(-.014 * Math.sin(this.time * 1.1) - .03 * rock, this.yaw, .02 * Math.sin(this.time * .9) + .05 * this.turn, 'YXZ');
      // The oars swing and dip while she pulls, and rest along the gunwales when she doesn't.
      const ease = 1 - Math.exp(-9 * dt);
      for (const i of [0, 1]) {
        const side = i ? 1 : -1, oar = model.oars[i], idle = !aboard, t = s?.t ?? 0;
        const alone = s && Math.abs(s.pull) < .12, resting = alone && side * s.lean > 0, way = s && s.pull < -.12 ? -1 : 1;
        const sweep = idle ? 1.32 : resting || !s ? .1 : way * (t < .08 ? .5 : t < .5 ? MU.lerp(.5, -.5, (t - .08) / .42) : MU.lerp(-.5, .5, (t - .5) / .5)), lift = idle ? .05 : s?.working && !resting && t > .07 && t < .5 ? -.19 : .07;
        oar.rotation.y += (side * sweep * -1 - oar.rotation.y) * ease; oar.rotation.z += (side * lift - oar.rotation.z) * ease;
      }
    }

    build(site: { mats: { plain: THREE.Material; boards: THREE.Material } }, scene: THREE.Scene) {
      const group = new THREE.Group(), { plain } = site.mats, oars: THREE.Group[] = [], tint = QA.Site.tint;
      const mesh = (g: THREE.BufferGeometry, tone: number, mat = plain, parent: THREE.Object3D = group) => { const m = new THREE.Mesh(tint(g, tone), mat); parent.add(m); return m; };
      // The hull is a run of ribs: pointed at the bow, square at the stern.
      const n = 16, xyz: number[] = [], index: number[] = [], rib = (k: number) => { const t = k / n, v = MU.lerp(-HULL.long / 2, HULL.long / 2, t), rise = .17 * t ** 3 + .05 * (1 - t) ** 3; return { v, half: beam(v), rise }; };
      for (const inner of [0, 1]) for (let k = 0; k <= n; k++) { const { v, half, rise } = rib(k), b = Math.max(.02, half - inner * .045); for (const [u, h] of [[-1, 1], [-.86, .42], [-.5, .06], [0, 0], [.5, .06], [.86, .42], [1, 1]]) xyz.push(u * b, -.2 + inner * .035 + rise * (1 - .4 * h) + h * (HULL.high + rise * .6), v); }
      const W = 7, R = (n + 1) * W;
      for (const o of [0, R]) for (let k = 0; k < n; k++) for (let i = 0; i < W - 1; i++) { const a = o + k * W + i; index.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
      const shell = (o: number, tone: number) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(xyz.slice(o * 3, (o + R) * 3), 3)); g.setIndex(index.slice(0, n * (W - 1) * 6)); g.computeVertexNormals(); return mesh(g, tone); };
      shell(0, 0xd8d0b8); shell(R, 0xb0814f);
      const back = new THREE.BufferGeometry(), stern = xyz.slice(0, W * 3); back.setAttribute('position', new THREE.Float32BufferAttribute(stern, 3)); back.setIndex([0, 1, 6, 1, 5, 6, 1, 2, 5, 2, 4, 5, 2, 3, 4]); back.computeVertexNormals(); mesh(back, 0x3e7f7c);
      const bar = (a: THREE.Vector3, b: THREE.Vector3, r: number, tone: number, parent: THREE.Object3D = group) => { const d = b.clone().sub(a), m = mesh(new THREE.CylinderGeometry(r, r, d.length() + r, 6), tone, plain, parent); m.position.lerpVectors(a, b, .5); m.quaternion.setFromUnitVectors(new V(0, 1, 0), d.normalize()); return m; };
      for (const side of [0, 6]) for (let k = 0; k < n; k++) { const at = (j: number) => { const o = (j * W + side) * 3; return new V(xyz[o], xyz[o + 1], xyz[o + 2]); }; bar(at(k), at(k + 1), .035, 0x3e7f7c); }
      for (const [v, w] of THWARTS) mesh(new THREE.BoxGeometry(w, .045, THWART.deep), 0xc08c55).position.set(0, THWART.top - .0225, v);
      mesh(new THREE.BoxGeometry(.9, .03, 2.9), 0x8c643f).position.set(0, FLOOR - .015, -.2);
      for (const side of [-1, 1]) {
        const oar = new THREE.Group(); oar.position.set(side * .74, .5, .12); group.add(oar); oars.push(oar);
        bar(new V(-side * .55, 0, 0), new V(side * 1.55, -.06, 0), .028, 0xd0a265, oar); mesh(new THREE.BoxGeometry(.6, .17, .03), 0x3e7f7c, plain, oar).position.set(side * 1.75, -.07, 0);
        bar(new V(side * .74, .42, .12), new V(side * .74, .56, .12), .03, 0x3f444a);
      }
      scene.add(group); this.model = { group, oars };
      this.update(0);
    }
  }

  interface DockSpec { from: [number, number]; toward: [number, number] }
  interface KeepsakeSpec { pine: [number, number]; at: [number, number]; lean: [number, number] }
  interface LakeSiteRef {
    y: number;
    mats: { plain: THREE.Material; boards: THREE.Material };
    at(u: number, y: number, v: number): THREE.Vector3;
    ground(u: number, v: number): number;
    box(x: number, y: number, z: number, w: number, h: number, d: number, tone: number | string, opts?: Record<string, unknown>): unknown;
    bar(a: [number, number, number], b: [number, number, number], r: number, tone: number | string, opts?: Record<string, unknown>): unknown;
    solid(x: number, z: number, w: number, d: number, minY: number, maxY: number): unknown;
  }
  interface LakeBuilderCtx {
    scene: THREE.Scene;
    world: LakeWorldRef;
    level: LakeLevelRef;
    graph: { lakes: LakeRef[] };
    builder: { mountSpan(buildFn: () => THREE.Object3D, spec: Record<string, unknown>): unknown; registry: { register(entry: Record<string, unknown>): void } };
    plan: { pier?: DockSpec; keepsake?: KeepsakeSpec };
    bark: THREE.Material;
    ground(x: number, z: number): number;
    site(spec: Record<string, unknown>): LakeSiteRef;
    at(x: number, z: number, yOff?: number): THREE.Vector3;
    limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, mat: THREE.Material, sides?: number): THREE.Object3D;
    add<T extends THREE.Object3D>(obj: T): T;
    dock(spec: DockSpec): void;
    keepsake(spec: KeepsakeSpec): void;
  }

  // ------------------------------------------------------------ DOCK, ISLAND
  Object.assign(Builder.prototype, {
    dock(this: LakeBuilderCtx, { from: [x, z], toward: [tx, tz] }: DockSpec) {
      const lake = this.graph.lakes[0], y = lake.level + .46, len = Math.hypot(tx - x, tz - z), dx = (tx - x) / len, dz = (tz - z) / len, wide = 1.7;
      const at = (s: number) => this.ground(x + dx * s, z + dz * s);
      let s0 = -8; while (s0 < 30 && at(s0) > y - .02) s0 += .2;
      let s1 = s0 + 3; while (s1 < s0 + 30 && at(s1) > lake.level - 1.1) s1 += .2;
      s0 -= .7; s1 += 2.6;
      const yaw = Math.atan2(dx, dz), S = this.site({ at: [x + dx * (s0 + s1) / 2, z + dz * (s0 + s1) / 2], yaw, size: [wide, 1], lift: 0 }), half = (s1 - s0) / 2;
      S.y = y;
      const n = Math.round(half * 2 / 1.5);
      for (let i = 0; i < n; i++) {
        const v = ((i + .5) / n - .5) * half * 2, p = S.at(0, 0, v);
        this.builder.mountSpan(() => new THREE.Group(), { x: p.x, z: p.z, topY: y, width: wide, depth: half * 2 / n + .04, deckHeight: .2, rotY: yaw, surface: 'wood' });
      }
      const boards = Math.round(half * 2 / .3), rand = QA.seeded(x, z);
      for (let i = 0; i < boards; i++) S.box((rand() - .5) * .05, -.07, ((i + .5) / boards - .5) * half * 2, wide + .1 * rand(), .07, .27, [0xa08a70, 0x94806a, 0xb0987a][rand() * 3 | 0]);
      for (const u of [-.6, .6]) S.box(u, -.24, 0, .12, .17, half * 2 - .3, 'dark');
      for (let v = -half + .9; v <= half; v += (half * 2 - 1.1) / Math.max(2, Math.round(half / 1.6))) for (const u of [-wide / 2 - .03, wide / 2 + .03]) { const tall = v > half - 1 ? .72 : .1; S.bar([u, S.ground(u, v) - y - .4, v], [u, tall, v], .09, 'dark', { sides: 8, moss: .2 }); if (tall > .5) S.solid(u, v, .2, .2, -.5, tall); }
      S.box(-.5, 0, half - 1.1, .3, .22, .22, 'teal', { turn: .3 }); S.bar([wide / 2 + .03, .3, half - .2], [wide / 2 + .7, -.1, half - .8], .015, 'cream', { sides: 4 });
      const c = Math.cos(yaw), s = Math.sin(yaw), mid = S.at(0, 0, 0);
      this.level.pier = { y, half, yaw, end: S.at(0, 0, half - .5), start: S.at(0, 0, -half),
        // How far inside the deck a point is, and the nearest place on it to stand.
        inside(px: number, pz: number, pad = 0) { const u = (px - mid.x) * c - (pz - mid.z) * s, v = (px - mid.x) * s + (pz - mid.z) * c; return Math.min(wide / 2 + pad - Math.abs(u), half + pad - Math.abs(v)); },
        nearest(px: number, pz: number) { const u = (px - mid.x) * c - (pz - mid.z) * s, v = (px - mid.x) * s + (pz - mid.z) * c, a = MU.clamp(u, -.35, .35), b = MU.clamp(v, -half + .5, half - .6), p = S.at(a, 0, b); return { x: p.x, z: p.z, d: Math.hypot(u - a, v - b) }; } };
      const berth = S.at(wide / 2 + HULL.wide / 2 + .32, 0, half - 2.1);
      const boat = this.level.boat = new Rowboat(this.world, this.level, { x: berth.x, z: berth.z, yaw });
      this.level.interactables.push(boat);
      if (this.world.textures) boat.build(S, this.scene);
    },

    // The bent pine, and what is under the stone between its roots.
    keepsake(this: LakeBuilderCtx, { pine: [x, z], at, lean: [lx, lz] }: KeepsakeSpec) {
      const S = this.site({ at, size: [.6, .6], lift: 0 }), y = this.ground(at[0], at[1]), foot = this.ground(x, z), rand = QA.seeded(x, z), len = Math.hypot(lx, lz), dx = lx / len, dz = lz / len;
      // It grew out over the water, then up.
      const spine = [[0, -.4], [.25, 1.1], [1, 2.3], [2.3, 3.2], [3.6, 4.3], [4.1, 5.9], [4, 7.6], [4.3, 9]].map(([out, up]) => new V(x + dx * out, foot + up, z + dz * out));
      for (let i = 1; i < spine.length; i++) { const r = (k: number) => .40 * (1 - k / (spine.length + .6)); const m = this.limb(spine[i - 1], spine[i], r(i - 1), r(i), this.bark, 9); if (i < 4) this.level.cameraOccluders.push(m); }
      this.builder.registry.register({ layer: 'structure', type: 'circle', cx: x, cz: z, radius: .42, minY: foot - 1, maxY: foot + 3, solid: true });
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * 6.283 + rand() * .3, reach = 1.5 + rand() * 1.5, mid = this.at(x + Math.cos(a) * reach * .5, z + Math.sin(a) * reach * .5, .1), end = this.at(x + Math.cos(a) * reach, z + Math.sin(a) * reach, -.04);
        if (Math.hypot(end.x - at[0], end.z - at[1]) < .55) continue;
        this.limb(new V(x + Math.cos(a) * .2, foot + .4, z + Math.sin(a) * .2), mid, .17, .1, this.bark, 6); this.limb(mid, end, .1, .03, this.bark, 6);
      }
      if (this.world.textures) {
        const pad = (p: THREE.Vector3, r: number) => { for (let i = 0; i < 4; i++) { const g = new THREE.IcosahedronGeometry(1, 2), q = g.attributes.position as THREE.BufferAttribute, k = rand() * 30; for (let j = 0; j < q.count; j++) { const a = q.getX(j), b = q.getY(j), c = q.getZ(j), m = 1 + .22 * Math.sin(a * 6 + k) * Math.cos(c * 6 - k) + .12 * Math.sin(b * 9 + a * 8 + k); q.setXYZ(j, a * m, b * m, c * m); } const mesh = new THREE.Mesh(QA.Site.tint(g, [0x2f6157, 0x3b7360, 0x4a8664][rand() * 3 | 0]), S.mats.plain); mesh.scale.set(r * (.6 + .4 * rand()), r * .24, r * (.6 + .4 * rand())); mesh.position.set(p.x + (rand() - .5) * r * 1.2, p.y + (rand() - .3) * r * .35, p.z + (rand() - .5) * r * 1.2); this.add(mesh); } };
        for (const [k, a, long, r] of [[3, 2.2, 1.7, 1.1], [4, .4, 2, 1.3], [4, 3.6, 1.8, 1.2], [5, 1.5, 1.9, 1.35], [5, 4.7, 1.6, 1.1], [6, .1, 1.3, 1.1], [6, 3, 1.3, 1], [7, 1, .2, 1.15]]) { const p = spine[k], tip = p.clone().add(new V(Math.cos(a) * long, .35, Math.sin(a) * long)); this.limb(p, tip, .11, .04, this.bark, 6); pad(tip, r); }
      }
      // The box is let into the ground and the stone lies flat on it.
      S.y = y; S.box(0, -.28, 0, .5, .34, .36, 0x4a7186, { turn: .3 }); S.box(0, .055, 0, .53, .05, .39, 0x3c6076, { turn: .3 }); S.box(0, -.12, .2, .07, .08, .02, 'yellow', { turn: .3 });
      const stone = new THREE.Group(); stone.position.set(at[0], y + .17, at[1]);
      if (this.world.textures) { const g = new THREE.CylinderGeometry(.62, .68, .16, 7), q = g.attributes.position as THREE.BufferAttribute; for (let j = 0; j < q.count; j++) q.setXYZ(j, q.getX(j) * 1.15, q.getY(j), q.getZ(j) * .9); const m = new THREE.Mesh(QA.Site.tint(g, 0xcfc7b4), S.mats.plain); m.rotation.y = .5; stone.add(m);
        // Three more piled at the edge of the level ground, on the uphill side, so that somebody looking would stop here.
        const up = Math.atan2(this.ground(at[0] + 3, at[1]) - this.ground(at[0] - 3, at[1]), this.ground(at[0], at[1] + 3) - this.ground(at[0], at[1] - 3)) + .5;
        let top = this.ground(at[0] + Math.sin(up) * 1.15, at[1] + Math.cos(up) * 1.15) - .05;
        for (const [r, h, tone] of [[.3, .2, 0xb9b2a4], [.22, .17, 0xd6cebb], [.14, .13, 0xc4bcab]]) {
          this.world.solids.round(at[0] + Math.sin(up) * 1.15, at[1] + Math.cos(up) * 1.15, r, top, top + h);
          const c = new THREE.Mesh(QA.Site.tint(new THREE.DodecahedronGeometry(1, 0), tone), S.mats.plain); c.scale.set(r, h * .62, r * .9); c.rotation.y = r * 20;
          c.position.set(at[0] + Math.sin(up) * 1.15, top + h * .5, at[1] + Math.cos(up) * 1.15); this.scene.add(c); top += h;
        } }
      if (this.world.textures) stone.userData.noShadow = true;
      this.scene.add(stone);
      this.level.keepsake = { type: 'box', id: 'keepsake', position: new V(at[0], y, at[1]), radius: 2.6, promptText: 'Lift the flat stone', opened: false, stone,
        // Lifted off to one side, and put back after.
        lift(off: boolean) { if (this.opened === off) return; this.opened = off; stone.position.set(at[0] + (off ? .95 : 0), y + (off ? .19 : .17), at[1] - (off ? .3 : 0)); stone.rotation.z = off ? .2 : 0; stone.updateMatrixWorld?.(true); } };
      this.level.interactables.push(this.level.keepsake);
    },

    buildLake(this: LakeBuilderCtx) { if (this.plan.pier) this.dock(this.plan.pier); if (this.plan.keepsake) this.keepsake(this.plan.keepsake); },
  });

  return { drop, surfaceMesh, Rowboat, WADE, tick, drops };
}
window.QuietAscent.Lake = createLakeModule(window.QuietAscent);

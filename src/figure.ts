// How people are made and painted. Each has a skeleton of joints sized to their own build.
// Over it go lofts (rings strung along a line), in flat cel paint with an ink line round it:
// rigid parts are built once and ride on a joint, and anything that bends, hangs or blows
// (limbs, cloth, hair) is strung again from the joints as they move. Who wears what is in cast.ts.
function createFigureModule() {
  const ANKLE = .065;
  const SUN = new THREE.Vector3(-.78, .62, -.42).normalize();

  interface Build {
    thigh: number; shin: number; hipX: number; waist: number;
    shoulderX: number; shoulderY: number; upper: number; fore: number; neck: number; headHalf: number;
  }
  // Heights that follow from the build: the soles stand at y = 0.
  const measure = (b: Build) => {
    const hip = ANKLE + b.thigh + b.shin, torso = hip + b.waist;
    return { ...b, ankle: ANKLE, hip, torso, head: b.shoulderY + b.neck + b.headHalf };
  };
  type Body = ReturnType<typeof measure>;

  interface Rig {
    root: THREE.Object3D;
    torso: THREE.Group;
    head: THREE.Group;
    legs: { hip: THREE.Group; knee: THREE.Group; foot: THREE.Group }[];
    arms: { shoulder: THREE.Group; elbow: THREE.Group }[];
    body: Body;
  }

  // Legs and torso hang in `parent`; the arms and head ride on the torso. Left comes first.
  function rig(root: THREE.Object3D, parent: THREE.Object3D, build: Build): Rig {
    const body = measure(build), torso = new THREE.Group(), head = new THREE.Group();
    torso.position.y = body.torso;
    head.position.y = body.head;
    const legs = [-1, 1].map(side => {
      const hip = new THREE.Group(), knee = new THREE.Group(), foot = new THREE.Group();
      hip.position.set(side * build.hipX, body.hip, 0);
      knee.position.y = -build.thigh;
      foot.position.y = -build.shin;
      hip.add(knee);
      knee.add(foot);
      parent.add(hip);
      return { hip, knee, foot };
    });
    const arms = [-1, 1].map(side => {
      const shoulder = new THREE.Group(), elbow = new THREE.Group();
      shoulder.position.set(side * build.shoulderX, build.shoulderY, 0);
      elbow.position.y = -build.upper;
      shoulder.add(elbow);
      torso.add(shoulder);
      return { shoulder, elbow };
    });
    torso.add(head);
    parent.add(torso);
    return { root, torso, head, legs, arms, body };
  }

  // ------------------------------------------------------------------- paint
  const materials = new Map<string, THREE.ShaderMaterial>();
  const vertex = `uniform float push; varying vec3 vN,vW,vP;
    void main(){ vP=position; vN=normalize(mat3(modelMatrix)*normal);
      vec4 w=modelMatrix*vec4(position,1.); w.xyz+=vN*push; vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
  const sun = `vec3(${SUN.toArray().map(v => v.toFixed(4))})`;

  // Two flat values and a bright edge toward the sun, written straight to the screen like the
  // painted country. The key light leans toward whoever is looking, so a face is never lost.
  function cel(color: number, face?: THREE.Texture) {
    const key = 'cel' + color;
    let m = face ? undefined : materials.get(key);
    if (m) return m;
    m = new THREE.ShaderMaterial({
      uniforms: { ink: { value: new THREE.Color(color) }, push: { value: 0 }, map: { value: face ?? null } },
      side: THREE.DoubleSide, toneMapped: false, vertexShader: vertex,
      fragmentShader: `uniform vec3 ink; ${face ? 'uniform sampler2D map;' : ''} varying vec3 vN,vW,vP;
        void main(){ vec3 view=normalize(cameraPosition-vW), n=normalize(vN); if(!gl_FrontFacing) n=-n;
          vec3 base=ink;
          ${face ? 'if(vP.z>0.){ vec4 f=texture2D(map, vP.xy/.36+.5); base=mix(base,f.rgb,f.a); }' : ''}
          float d=dot(n,normalize(${sun}+view*1.8+vec3(0.,.4,0.)));
          vec3 c=mix(base*vec3(.68,.56,.72), min(base*1.08,vec3(1.)), smoothstep(.52,.545,d));
          float rim=smoothstep(.66,.68,1.-max(0.,dot(n,view)))*step(.05,dot(n,${sun}));
          gl_FragColor=vec4(mix(c,min(base*1.45+vec3(.12,.09,.03),vec3(1.)),rim),1.); }`,
    });
    if (!face) materials.set(key, m);
    return m;
  }
  // The line is the same shape pushed out a little, seen from the inside.
  function ink(color: number) {
    const key = 'ink' + color;
    let m = materials.get(key);
    if (!m) materials.set(key, m = new THREE.ShaderMaterial({
      uniforms: { ink: { value: new THREE.Color(color).multiplyScalar(.22) }, push: { value: .0055 } },
      side: THREE.BackSide, toneMapped: false, vertexShader: vertex,
      fragmentShader: 'uniform vec3 ink; void main(){ gl_FragColor=vec4(ink,1.); }',
    }));
    return m;
  }

  // A mesh and its line. People move, so neither goes into the shadows cast when the level stands.
  function shape(parent: THREE.Object3D, geo: THREE.BufferGeometry, color: number, outline = true, material = cel(color)) {
    const mesh = new THREE.Mesh(geo, material);
    mesh.userData.noShadow = true;
    mesh.frustumCulled = false;
    parent.add(mesh);
    if (outline) {
      const edge = new THREE.Mesh(geo, ink(color));
      edge.userData.noShadow = true;
      edge.frustumCulled = false;
      mesh.add(edge);
    }
    return mesh;
  }
  function ball(parent: THREE.Object3D, color: number, x: number, y: number, z: number, w: number, h: number, d: number, outline = true) {
    const geo = new THREE.SphereGeometry(1, 18, 12);
    geo.scale(w, h, d);
    geo.computeVertexNormals();
    const mesh = shape(parent, geo, color, outline);
    mesh.position.set(x, y, z);
    return mesh;
  }

  // ------------------------------------------------------------------- lofts
  interface Ring { c: THREE.Vector3; x: THREE.Vector3; z: THREE.Vector3; rx: number; rz: number }
  interface Loft { rings: Ring[]; color: number; outline: boolean; sides: number }
  interface TubeStyle { outline?: boolean; flat?: number; smooth?: number; sharp?: boolean; sides?: number }

  // Collects lofts, then draws them under one parent. Call `begin` before drawing them again.
  function pen(parent: THREE.Object3D) {
    const lofts: Loft[] = [], meshes: { mesh: THREE.Mesh; n: number; sides: number; flip: boolean }[] = [];
    let used = 0;
    // Points for the drawing in hand, reused each time.
    const pool: THREE.Vector3[] = [];
    let spent = 0;
    const point = (x = 0, y = 0, z = 0) => (pool[spent] ??= new THREE.Vector3(), pool[spent++].set(x, y, z));

    function loft(rings: number, color: number, outline = true, sides = 16) {
      let l = lofts[used];
      if (!l || l.rings.length !== rings) {
        lofts[used] = l = { color, outline, sides, rings: Array.from({ length: rings }, () => ({ c: new THREE.Vector3(), x: new THREE.Vector3(), z: new THREE.Vector3(), rx: 0, rz: 0 })) };
      }
      l.color = color; l.outline = outline; l.sides = sides;
      used++;
      return l;
    }

    // A rounded tube through points: a limb, a strap, a lock of hair.
    const path = new THREE.CatmullRomCurve3([], false, 'centripetal'), along = new THREE.Vector3(), hint = new THREE.Vector3();
    function tube(points: THREE.Vector3[], radii: number[], color: number, { outline = true, flat = 1, smooth = 4, sharp = false, sides = 12 }: TubeStyle = {}) {
      path.points = points;
      const n = (points.length - 1) * smooth + 1, l = loft(n + 2, color, outline, sides);
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), at = t * (radii.length - 1), k = Math.min(radii.length - 2, Math.floor(at));
        const r = THREE.MathUtils.lerp(radii[k], radii[k + 1], at - k), ring = l.rings[i + 1];
        path.getPoint(t, ring.c);
        path.getTangent(t, along);
        hint.set(0, 0, 1);
        if (Math.abs(along.dot(hint)) > .9) hint.set(0, 1, 0);
        ring.x.crossVectors(along, hint).normalize();
        ring.z.crossVectors(ring.x, along);
        ring.rx = r; ring.rz = r * flat;
      }
      for (const [end, from, sign] of [[0, 1, -1], [n + 1, n, 1]]) {
        const ring = l.rings[end], next = l.rings[from];
        path.getTangent(sign < 0 ? 0 : 1, along);
        ring.c.copy(next.c).addScaledVector(along, sign * next.rx * (sharp && sign > 0 ? 2.5 : .8));
        ring.x.copy(next.x); ring.z.copy(next.z); ring.rx = next.rx * .08; ring.rz = next.rz * .08;
      }
    }

    // Rings up the y axis of the parent: [height, half-width, half-depth, forward].
    function stack(rows: number[][], color: number, outline = true, [ox, oy, oz] = [0, 0, 0]) {
      const l = loft(rows.length, color, outline);
      rows.forEach(([y, rx, rz, z = 0], i) => {
        const ring = l.rings[i];
        ring.c.set(ox, oy + y, oz + z); ring.x.set(1, 0, 0); ring.z.set(0, 0, 1); ring.rx = rx; ring.rz = rz;
      });
    }

    const at = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
    function draw() {
      for (let i = 0; i < Math.max(used, meshes.length); i++) {
        if (i >= used) { meshes[i].mesh.visible = false; continue; }
        const { rings, color, outline, sides } = lofts[i], n = rings.length;
        // Which way the rings run decides which way round the triangles go.
        const mid = rings[n >> 1], flip = b.crossVectors(mid.x, a.subVectors(rings[n - 1].c, rings[0].c)).dot(mid.z) < 0;
        let m = meshes[i];
        if (!m || m.n !== n || m.sides !== sides || m.flip !== flip) {
          if (m) { parent.remove(m.mesh); m.mesh.geometry.dispose(); }
          const geo = new THREE.BufferGeometry(), index: number[] = [];
          geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * (sides + 1) * 3), 3));
          for (let r = 0; r < n - 1; r++) for (let j = 0; j < sides; j++) {
            const p = r * (sides + 1) + j, q = p + sides + 1;
            if (flip) index.push(p, p + 1, q, q, p + 1, q + 1); else index.push(p, q, p + 1, q, q + 1, p + 1);
          }
          geo.setIndex(index);
          meshes[i] = m = { mesh: shape(parent, geo, color), n, sides, flip };
        }
        m.mesh.visible = true;
        m.mesh.material = cel(color);
        const edge = m.mesh.children[0] as THREE.Mesh;
        edge.visible = outline;
        edge.material = ink(color);
        const geo = m.mesh.geometry, xyz = geo.attributes.position as THREE.BufferAttribute;
        for (let r = 0; r < n; r++) for (let j = 0; j <= sides; j++) {
          const ring = rings[r], t = j / sides * Math.PI * 2;
          at.copy(ring.c).addScaledVector(ring.x, Math.cos(t) * ring.rx).addScaledVector(ring.z, Math.sin(t) * ring.rz);
          xyz.setXYZ(r * (sides + 1) + j, at.x, at.y, at.z);
        }
        xyz.needsUpdate = true;
        geo.computeVertexNormals();
        const normal = geo.attributes.normal as THREE.BufferAttribute; // Close the seam.
        for (let r = 0; r < n; r++) {
          const p = r * (sides + 1), q = p + sides;
          a.fromBufferAttribute(normal, p).add(b.fromBufferAttribute(normal, q)).normalize();
          normal.setXYZ(p, a.x, a.y, a.z); normal.setXYZ(q, a.x, a.y, a.z);
        }
        m.mesh.updateMatrixWorld(true);
      }
    }
    return { point, loft, tube, stack, draw, begin: () => { used = 0; spent = 0; } };
  }
  type Pen = ReturnType<typeof pen>;

  // Rigid parts: drawn once, riding on a joint.
  function fixed(node: THREE.Object3D, build: (p: Pen) => void) {
    const p = pen(node);
    build(p);
    p.draw();
  }

  // Run `redraw` when the scene settles, no more than once every `every` milliseconds.
  function living(root: THREE.Object3D, every: number, redraw: (seconds: number, dt: number) => void) {
    const settle = root.updateMatrixWorld.bind(root);
    let then = -1e9;
    root.updateMatrixWorld = (force?: boolean) => {
      settle(force);
      const now = performance.now();
      if (!root.visible || now - then < every) return;
      const dt = Math.min(.1, (now - then) / 1000);
      then = now;
      redraw(now / 1000, dt);
    };
  }

  return { ANKLE, SUN, measure, rig, cel, shape, ball, pen, fixed, living };
}
window.QuietAscent.Figure = createFigureModule();

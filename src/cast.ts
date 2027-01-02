// Who everyone is: their build, head, face and trail clothes. They are hikers, not heroes,
// but each has their own shape, so that any of them can be told apart from across a meadow.
function createCastModule(QA: Window['QuietAscent']) {
  const F = QA.Figure;
  type Build = Parameters<typeof F.rig>[2];
  type Rig = ReturnType<typeof F.rig>;
  type Pen = ReturnType<typeof F.pen>;
  type V3 = THREE.Vector3;

  interface Eyes { x: number; y: number; w: number; h: number; lid: number; iris: string; brow: number; tilt: number }
  interface Person {
    name: 'ada' | 'birder' | 'artist' | 'walker' | 'quiet' | 'other';
    skin: number; hair: number; top: number; legs: number; boots: number; accent: number;
    build: Omit<Build, 'headHalf'>;
    girth: { hip: number; waist: number; chest: number; deep: number; leg: number; arm: number; hand: number; foot: number };
    head: number[][]; // [height, half-width, half-depth, forward], chin first.
    eyes: Eyes;
    mouth: 'set' | 'small' | 'grin' | 'none' | 'wry';
    nose: { y: number; len: number; r: number; droop: number };
  }

  const ada: Person = {
    name: 'ada', skin: 0xeeb48a, hair: 0x4a2318, top: 0xd2553a, legs: 0x454c66, boots: 0x7a4426, accent: 0x2f7d73,
    build: { thigh: .23, shin: .23, hipX: .075, waist: .19, shoulderX: .148, shoulderY: .13, upper: .19, fore: .17, neck: .03 },
    girth: { hip: .105, waist: .085, chest: .12, deep: .085, leg: .052, arm: .038, hand: .045, foot: 1 },
    head: [[-.15, .02, .03, .07], [-.125, .065, .075, .045], [-.085, .11, .115, .015], [-.02, .142, .14], [.05, .15, .148], [.115, .125, .128, -.005], [.16, .06, .065, -.01]],
    eyes: { x: .058, y: -.012, w: .04, h: .047, lid: .2, iris: '#2f6b4f', brow: .012, tilt: .06 }, mouth: 'set',
    nose: { y: -.05, len: .03, r: .016, droop: .2 },
  };
  const people: Record<string, Person> = {
    ada,
    birder: { // Small and round under a rain smock, with binoculars
      name: 'birder', skin: 0x9a5a3c, hair: 0x241c2c, top: 0xf2b21e, legs: 0x2d6a72, boots: 0x7a3f2a, accent: 0x1d7f86,
      build: { thigh: .13, shin: .13, hipX: .1, waist: .17, shoulderX: .135, shoulderY: .11, upper: .16, fore: .15, neck: 0 },
      girth: { hip: .17, waist: .16, chest: .14, deep: .13, leg: .048, arm: .044, hand: .048, foot: 1.2 },
      head: [[-.13, .045, .05, .04], [-.1, .12, .11, .02], [-.04, .168, .14], [.03, .162, .142], [.095, .13, .122], [.14, .065, .065]],
      eyes: { x: .066, y: -.005, w: .046, h: .052, lid: .05, iris: '#5a3418', brow: .011, tilt: -.25 }, mouth: 'grin',
      nose: { y: -.045, len: .02, r: .024, droop: 0 },
    },
    artist: { // Very tall and thin, drawings under one arm
      name: 'artist', skin: 0xf6c3a0, hair: 0xe0601f, top: 0x3c4bb0, legs: 0x2a2440, boots: 0x4a2c3c, accent: 0xf0d89a,
      build: { thigh: .37, shin: .36, hipX: .055, waist: .2, shoulderX: .105, shoulderY: .16, upper: .26, fore: .25, neck: .1 },
      girth: { hip: .085, waist: .058, chest: .092, deep: .065, leg: .035, arm: .027, hand: .042, foot: 1.1 },
      head: [[-.2, .012, .02, .075], [-.165, .038, .05, .058], [-.1, .075, .09, .025], [-.01, .1, .112], [.08, .106, .118, -.008], [.14, .08, .09, -.015], [.175, .035, .04, -.02]],
      eyes: { x: .043, y: -.005, w: .03, h: .036, lid: .48, iris: '#35517a', brow: .008, tilt: -.1 }, mouth: 'wry',
      nose: { y: -.055, len: .085, r: .017, droop: .5 },
    },
    walker: { // Broad and solid, and in the middle of a job
      name: 'walker', skin: 0xd98a5e, hair: 0x35201a, top: 0xc0472f, legs: 0x5d6b38, boots: 0x5a341f, accent: 0xd9a75a,
      build: { thigh: .23, shin: .23, hipX: .07, waist: .22, shoulderX: .185, shoulderY: .17, upper: .23, fore: .22, neck: -.015 },
      girth: { hip: .12, waist: .13, chest: .175, deep: .13, leg: .062, arm: .049, hand: .058, foot: 1.2 },
      head: [[-.135, .075, .07, .04], [-.11, .125, .11, .025], [-.05, .128, .115, .005], [.02, .112, .11], [.08, .1, .1], [.125, .055, .06]],
      eyes: { x: .045, y: .015, w: .024, h: .024, lid: .15, iris: '#2a1a12', brow: .024, tilt: .08 }, mouth: 'none',
      nose: { y: -.03, len: .04, r: .036, droop: .1 },
    },
    quiet: { // Small, old and bundled up against the lake
      name: 'quiet', skin: 0xeab196, hair: 0xe8e4ee, top: 0x4f7fa8, legs: 0x5a4660, boots: 0x5a3a3a, accent: 0xf09a2c,
      build: { thigh: .14, shin: .14, hipX: .096, waist: .17, shoulderX: .14, shoulderY: .11, upper: .16, fore: .15, neck: -.02 },
      girth: { hip: .16, waist: .14, chest: .15, deep: .13, leg: .04, arm: .04, hand: .045, foot: .95 },
      head: [[-.14, .03, .035, .05], [-.115, .078, .08, .025], [-.06, .112, .11, .005], [.01, .125, .125], [.08, .115, .118, -.008], [.135, .06, .065, -.015]],
      eyes: { x: .05, y: -.008, w: .033, h: .036, lid: .68, iris: '#3a2c20', brow: .012, tilt: -.28 }, mouth: 'small',
      nose: { y: -.045, len: .045, r: .032, droop: .7 },
    },
  };

  // Anyone else, such as the people in old photographs, in whatever colours they are given.
  interface Colours { style: string; skin?: number; hair?: number; coat?: number; trim?: number; pack?: boolean }
  function person({ style, skin = 0xd9a07c, hair = 0x3a2a22, coat = 0x7c7360, trim = 0x8a4f3a }: Colours): Person {
    return people[style] ?? {
      name: 'other', skin, hair, top: coat, legs: 0x454650, boots: 0x503a2c, accent: trim,
      build: { thigh: .25, shin: .25, hipX: .08, waist: .2, shoulderX: .15, shoulderY: .14, upper: .2, fore: .19, neck: .02 },
      girth: { hip: .11, waist: .095, chest: .135, deep: .095, leg: .05, arm: .04, hand: .05, foot: 1.1 },
      head: people.quiet.head,
      eyes: { x: .048, y: 0, w: .03, h: .034, lid: .3, iris: '#3a2c20', brow: .012, tilt: 0 }, mouth: 'small',
      nose: { y: -.045, len: .03, r: .022, droop: .3 },
    };
  }
  const buildOf = (p: Person): Build => ({ ...p.build, headHalf: -p.head[0][0] });

  // ------------------------------------------------------------------- faces
  const css = (c: number, k = 1) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
  // Faces are painted: eyes under a lid, a brow that says something, a few strokes.
  function faceTexture(p: Person) {
    const S = 512, px = S / .36, canvas = document.createElement('canvas');
    canvas.width = canvas.height = S;
    const g = canvas.getContext('2d')!;
    const X = (x: number) => S / 2 + x * px, Y = (y: number) => S / 2 - y * px, e = p.eyes;
    const oval = (x: number, y: number, w: number, h: number, fill: string) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, Math.PI * 2); g.fill(); };
    g.lineCap = 'round';
    for (const s of [-1, 1]) {
      const cx = X(s * e.x), cy = Y(e.y), w = e.w * px / 2 * 1.15, h = e.h * px / 2 * 1.15;
      g.save();
      g.beginPath(); g.ellipse(cx, cy, w, h, 0, 0, Math.PI * 2); g.clip();
      g.fillStyle = '#fffaf0'; g.fillRect(cx - w, cy - h, w * 2, h * 2);
      oval(cx - s * w * .16, cy + h * .08, w * .66, h * .7, e.iris);
      oval(cx - s * w * .16, cy + h * .1, w * .38, h * .44, '#140c0a');
      oval(cx - w * .36, cy - h * .2, w * .17, w * .17, '#fff');
      g.fillStyle = css(p.skin, .86); g.fillRect(cx - w, cy - h, w * 2, h * 2 * e.lid);
      g.restore();
      g.strokeStyle = '#2a140f'; g.lineWidth = 4;
      if (e.lid < .4) { g.beginPath(); g.ellipse(cx, cy, w, h, 0, 0, Math.PI * 2); g.stroke(); }
      const top = cy - h + h * 2 * e.lid, half = w * Math.sqrt(Math.max(.15, 1 - (1 - 2 * e.lid) ** 2));
      g.lineWidth = 11; g.beginPath(); // The upper lid
      g.moveTo(cx - half - 3, top + h * .2); g.quadraticCurveTo(cx, top - (e.lid > .4 ? 2 : h * .34), cx + half + 3, top + h * .14); g.stroke();
      g.strokeStyle = css(p.hair === 0xe8e4ee ? 0x9a93a4 : p.hair, .8); g.lineWidth = e.brow * px;
      const by = Y(e.y + e.h * .6 + .024);
      g.beginPath(); g.moveTo(cx - s * w * 1.05, by + e.tilt * 40); g.quadraticCurveTo(cx + s * w * .1, by - 12, cx + s * w * 1.25, by - e.tilt * 22); g.stroke();
    }
    g.strokeStyle = '#6a2320'; g.lineWidth = 8;
    const my = Y(p.head[0][0] + .062);
    g.beginPath();
    if (p.mouth === 'set') { g.moveTo(X(-.022), my); g.quadraticCurveTo(X(0), my - 5, X(.026), my - 8); g.stroke(); }
    if (p.mouth === 'small') { g.moveTo(X(-.018), my); g.quadraticCurveTo(X(0), my + 9, X(.018), my); g.stroke(); }
    if (p.mouth === 'wry') { g.moveTo(X(-.02), my + 2); g.quadraticCurveTo(X(.005), my + 8, X(.03), my - 12); g.stroke(); }
    if (p.mouth === 'grin') {
      g.moveTo(X(-.045), my - 8); g.quadraticCurveTo(X(0), my + 52, X(.045), my - 8); g.closePath();
      g.fillStyle = '#5a1a18'; g.fill(); g.stroke(); g.fillStyle = '#fffaf0'; g.fillRect(X(-.028), my - 5, .056 * px, 11);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.anisotropy = 8;
    return texture;
  }

  // The head: its own shape, its face, nose and ears, and whatever stays put on it.
  function buildHead(node: THREE.Group, p: Person) {
    const rows = p.head, curve = new THREE.CatmullRomCurve3(rows.map(r => new THREE.Vector3(r[1], r[0], r[2])), false, 'centripetal');
    const forward = (t: number) => { const a = t * (rows.length - 1), k = Math.min(rows.length - 2, Math.floor(a)); return THREE.MathUtils.lerp(rows[k][3] || 0, rows[k + 1][3] || 0, a - k); };
    const N = 40, xyz: number[] = [], index: number[] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, q = curve.getPoint(t), end = i === 0 || i === N ? .02 : 1;
      for (let j = 0; j <= N; j++) { const a = j / N * Math.PI * 2; xyz.push(Math.cos(a) * q.x * end, q.y, Math.sin(a) * q.z * end + forward(t)); }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + N + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    F.shape(node, geo, p.skin, true, F.cel(p.skin, faceTexture(p)));

    const front = (y: number) => { let best = .1; for (let i = 0; i <= 60; i++) { const q = curve.getPoint(i / 60); if (Math.abs(q.y - y) < .012) best = q.z + forward(i / 60); } return best; };
    const n = p.nose;
    const nose = F.shape(node, new THREE.ConeGeometry(n.r, n.len + n.r, 12), p.skin);
    nose.position.set(0, n.y - n.len * n.droop * .35, front(n.y) + n.len * .3);
    nose.rotation.x = Math.PI / 2 + n.droop;
    const wide = curve.getPoint(.5).x;
    for (const s of [-1, 1]) F.ball(node, p.skin, s * wide * .99, -.02, -.01, .02, p.name === 'quiet' ? .05 : .04, .03);

    const ball = (color: number, x: number, y: number, z: number, w: number, h: number, d: number) => F.ball(node, color, x, y, z, w, h, d);
    // A cap of hair over the skull, tipped back to leave the face.
    const cap = (color: number, grow: number, tip: number, lift = 0) => {
      const w = Math.max(...rows.map(r => r[1])) * grow, d = Math.max(...rows.map(r => r[2])) * grow, top = rows[rows.length - 1][0] + .025;
      const dome = new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI * .5);
      dome.scale(w, top - .015 + lift, d);
      dome.computeVertexNormals();
      const mesh = F.shape(node, dome, color);
      mesh.position.set(0, .03, -.012);
      mesh.rotation.x = -tip;
    };
    const peg = (color: number, r: number, length: number, x: number, y: number, z: number) => {
      const mesh = F.shape(node, new THREE.CylinderGeometry(r, r, length, 8), color);
      mesh.position.set(x, y, z);
      return mesh;
    };

    if (p.name === 'ada') {
      cap(p.hair, 1.09, .34);
      F.fixed(node, ({ tube, point }) => { // A sweep of curls across the brow, parted off-centre
        const lock = (points: number[][], radii: number[]) => tube(points.map(([x, y, z]) => point(x, y, z)), radii, p.hair, { flat: .6, sharp: true, smooth: 6 });
        lock([[.035, .17, .07], [-.05, .15, .14], [-.1, .095, .13], [-.15, .06, .125], [-.15, .0, .095], [-.19, -.035, .08], [-.165, -.09, .075], [-.185, -.12, .055]],
          [.036, .046, .04, .036, .03, .026, .018, .006]);
        lock([[.02, .172, .072], [.09, .14, .128], [.14, .09, .11], [.148, .03, .1], [.19, .005, .07], [.165, -.055, .06], [.19, -.085, .04]],
          [.036, .042, .034, .03, .026, .018, .005]);
      });
    } else if (p.name === 'birder') {
      cap(p.hair, 1.07, .36);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; ball(p.hair, s * .17 + Math.cos(a) * .05, .13 + Math.sin(a) * .05, -.04, .058, .058, .058); }
        ball(p.hair, s * .17, .13, -.035, .08, .08, .07);
        ball(p.accent, s * .115, .09, .01, .032, .032, .032);
      }
    } else if (p.name === 'artist') {
      cap(p.hair, 1.08, .42);
      ball(0xb23a6a, .045, .15, -.04, .205, .055, .19).rotation.z = -.28;
      ball(0xb23a6a, .025, .19, -.05, .13, .07, .125).rotation.z = -.28;
      ball(p.accent, 0, .265, -.05, .028, .028, .028);
    } else if (p.name === 'walker') {
      cap(p.hair, 1.06, .5, -.02);
      for (let i = 0; i < 6; i++) ball(p.hair, (i - 2.5) * .036, .125 + Math.sin(i * 2.4) * .012, .03 - Math.abs(i - 2.5) * .016, .038, .036, .045);
      for (const [x, y, z, r] of [[0, -.14, .108, .068], [-.065, -.12, .1, .056], [.065, -.12, .1, .056], [-.11, -.08, .07, .042], [.11, -.08, .07, .042], [0, -.185, .095, .048]]) ball(p.hair, x, y, z, r, r * .85, r * .75);
      for (const s of [-1, 1]) ball(p.hair, s * .036, -.068, .163, .048, .018, .026).rotation.z = -s * .38;
      peg(0xf5c53a, .009, .17, .128, .025, -.005).rotation.x = 1.25;
    } else if (p.name === 'quiet') {
      cap(p.hair, 1.05, .74);
      ball(p.hair, 0, .1, -.13, .085, .075, .07);
      // A knitted hat with a bobble
      ball(p.accent, 0, .1, -.035, .128, .075, .128);
      ball(p.top, 0, .185, -.045, .036, .036, .036);
    } else cap(p.hair, 1.08, .45);
  }

  // ------------------------------------------------------------------- dressing
  interface Wearer {
    staff?: THREE.Object3D; // Where a walking staff is held.
    floor?: () => number; // Cloth and hair come to rest here.
    every?: number; // Milliseconds between redrawings of what hangs and bends.
  }

  function dress(rig: Rig, p: Person, { staff, floor = () => .02, every = 0 }: Wearer = {}) {
    const B = rig.body, G = p.girth, headHalf = -p.head[0][0];
    const [left, right] = rig.arms;
    buildHead(rig.head, p);

    // What is rigid: boots, hands, and the trunk with whatever is fastened to it.
    rig.legs.forEach(({ foot }, i) => F.fixed(foot, ({ tube, point }) => {
      const f = G.foot, s = i ? 1 : -1, at = (x: number, y: number, z: number) => point(x * f, y * f - F.ANKLE * (1 - f), z * f);
      tube([at(0, .075, -.005), at(0, 0, 0), at(s * .004, -.022, .05), at(s * .008, -.018, .11)], [.05 * f, .058 * f, .058 * f, .046 * f], p.boots, { flat: .8 });
      tube([at(0, .095, -.004), at(0, .062, -.004)], [G.leg * .95, G.leg * .95], p.name === 'walker' ? p.boots : 0xefe2c4, { smooth: 2 }); // Thick socks
    }));
    rig.arms.forEach(({ elbow }, i) => F.fixed(elbow, ({ tube, point }) => {
      const s = i ? 1 : -1, H = G.hand, y = -B.fore;
      tube([point(0, y + .02, 0), point(0, y - H * .45, .004), point(0, y - H * 1.25, .012)], [H * .55, H, H * .6], p.skin, { flat: .75 });
      tube([point(-s * H * .5, y - H * .2, .01), point(-s * H * .75, y - H * .8, .03)], [H * .34, H * .28], p.skin, { smooth: 2 });
      if (p.name === 'walker') tube([point(0, .03, 0), point(0, -.03, 0)], [G.arm * 1.06, G.arm * 1.06], 0xe8d8b8, { smooth: 2 });
      if (p.name === 'walker' && i) { // The hammer
        tube([point(0, y - H * .6, -.05), point(0, y - H * .6, .19)], [.016, .016], 0xc99556, { smooth: 2 });
        tube([point(0, y - H * .6 + .055, .18), point(0, y - H * .6 - .07, .18)], [.032, .032], 0x8a93a6, { smooth: 2 });
      }
    }));
    const top = B.shoulderY + .045;
    F.fixed(rig.torso, ({ tube, stack, point }) => {
      const w = B.waist, sy = B.shoulderY;
      stack([[-w - .04, .03, .03], [-w, G.hip * .9, G.deep * .9], [-w + .07, G.hip, G.deep], [-.03, G.waist, G.deep * .85], [sy * .55, G.chest, G.deep], [sy, G.chest * .92, G.deep * .85], [top, G.chest * .45, G.deep * .5], [top + .015, .03, .03]], p.top);
      stack([[-w - .045, .025, .025], [-w - .02, G.hip * .85, G.deep * .85], [-w + .05, G.hip * 1.03, G.deep * 1.03], [-w + .085, G.hip, G.deep]], p.legs, false);

      // A rucksack, as full and as high as its owner likes, with straps over the shoulders
      const rucksack = (color: number, half: number, low: number, high: number, deep: number) => {
        const z = -G.deep - deep * .75, mid = (low + high) / 2;
        tube([point(0, low, z), point(0, mid, z - .012), point(0, high, z)], [half * .88, half, half * .8], color, { flat: deep / half, smooth: 5, sides: 16 });
        tube([point(0, low + .01, z - deep * .8), point(0, mid - .02, z - deep * .85)], [half * .55, half * .55], color, { flat: .45 });
        tube([point(-half * .7, high - .035, z - deep * .9), point(0, high - .045, z - deep), point(half * .7, high - .035, z - deep * .9)], [.009, .009, .009], 0x5a3a22);
        for (const s of [-1, 1]) {
          tube([point(s * half * .6, low + .03, z + .02), point(s * G.chest * .78, -.02, .02), point(s * G.chest * .62, sy * .6, G.deep * .98), point(s * G.chest * .52, top + .012, .005), point(s * half * .5, high - .03, z + .04)],
            [.012, .012, .012, .012, .012], 0x5a3a22, { flat: .6, smooth: 5 });
        }
        return z;
      };

      if (p.name === 'ada') { // Jacket collar and zip, pack, and a bedroll on top of it
        stack([[sy + .005, .075, .065], [top + .03, .06, .055], [top + .055, .045, .043]], p.top);
        tube([point(0, top + .02, .058), point(0, sy * .55, G.deep + .004), point(0, -.04, G.deep * .86), point(0, -w + .03, G.deep + .006)], [.006, .006, .006, .006], 0x8a2c22, { outline: false });
        const z = rucksack(p.accent, .122, -.17, .13, .08);
        tube([point(-.16, -.19, z), point(.16, -.19, z)], [.052, .052], 0xe0bc74); // The bedroll, strapped underneath
        for (const s of [-1, 1]) tube([point(s * .08, -.13, z - .055), point(s * .08, -.19, z - .066), point(s * .08, -.246, z)], [.011, .011, .011], 0x5a3a22);
      } else if (p.name === 'birder') {
        stack([[sy - .02, .12, .11], [top + .01, .085, .08], [top + .035, .065, .06]], p.accent);
        rucksack(p.accent, .095, -.06, .11, .06);
      } else if (p.name === 'artist') { // Collar, a pack, and a folio of drawings under one arm
        stack([[sy - .01, .075, .055], [top + .03, .06, .05], [top + .07, .048, .045]], p.accent);
        rucksack(0x8a5a38, .085, -.12, .15, .058);
        const folio = (y: number, z: number) => point(-.15, -.08 + y, .015 + z);
        tube([folio(-.09, 0), folio(.09, 0)], [.018, .018], 0x5e7a4a, { flat: 5.8, smooth: 2 });
        tube([folio(-.072, .006), folio(.078, .006)], [.022, .022], 0xfbf3da, { flat: 4.1, smooth: 2, outline: false });
      } else if (p.name === 'walker') { // Apron, its straps, a belt with a hammer in it
        const d = G.deep;
        stack([[-w - .17, .085, .014, d * .9], [-w + .02, .105, .03, d * 1.04], [-.05, .1, .03, d * 1.05], [sy * .45, .09, .028, d * 1.06], [sy * .75, .085, .02, d * .98]], p.accent);
        for (const s of [-1, 1]) tube([point(s * .075, sy * .7, d * .9), point(s * .12, top + .015, .03), point(s * .1, top, -.09)], [.018, .018, .018], p.accent);
        tube([point(-G.waist * 1.02, -.09, 0), point(0, -.095, d * .98), point(G.waist * 1.02, -.09, 0)], [.024, .024, .024], 0x5a341f);
      } else if (p.name === 'quiet') {
        stack([[sy - .005, .09, .08], [top + .025, .082, .075], [top + .055, .058, .055]], p.accent); // Scarf
        rucksack(0x8a3f36, .092, -.1, .08, .055);
      } else if (p.name === 'other') {
        tube([point(-G.waist, -.09, 0), point(0, -.095, G.deep), point(G.waist, -.09, 0)], [.018, .018, .018], p.accent);
      }
    });

    if (staff) F.fixed(staff, ({ tube, point }) => { // A plain walking stick, about waist high
      const at = (x: number, y: number) => point(x, y, 0);
      tube([at(.002, -.54), at(.007, -.34), at(-.004, -.14), at(.001, .085)], [.01, .012, .014, .016], 0x9a6a3c);
      tube([at(0, -.025), at(.001, .045)], [.02, .02], 0x4a3a30, { smooth: 2 }); // Grip
      tube([at(.002, -.555), at(.002, -.525)], [.013, .013], 0x50525a, { smooth: 2 });
    });

    // Everything below is strung again as they move, in the frame of the whole person.
    const live = F.pen(rig.root);
    const toRoot = new THREE.Matrix4(), m = new THREE.Matrix4();
    const frame = () => ({ o: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3() });
    type Frame = ReturnType<typeof frame>;
    const torso = frame(), head = frame();
    const read = (node: THREE.Object3D, f: Frame) => {
      m.multiplyMatrices(toRoot, node.matrixWorld);
      m.extractBasis(f.x, f.y, f.z);
      f.x.normalize(); f.y.normalize(); f.z.normalize();
      f.o.setFromMatrixPosition(m);
    };
    const joint = (node: THREE.Object3D, x = 0, y = 0, z = 0) => live.point(x, y, z).applyMatrix4(m.multiplyMatrices(toRoot, node.matrixWorld));
    const put = (f: Frame, x: number, y: number, z: number, out = live.point()) => out.copy(f.o).addScaledVector(f.x, x).addScaledVector(f.y, y).addScaledVector(f.z, z);
    const copy = (v: V3) => live.point().copy(v);

    const last = new THREE.Vector3(), now = new THREE.Vector3(), moved = new THREE.Vector3(), drift = new THREE.Vector3();
    const turn = new THREE.Quaternion(), trail = new THREE.Vector3(), down = new THREE.Vector3(), behind = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    let clock = 0, ground = .02;

    // Nothing that hangs goes through what they stand or sit on.
    const rest = (v: V3) => { if (v.y < ground) v.y = ground; return v; };

    // Cloth that falls from a line on the body to a hem, which flares, and trails behind.
    const drape = (topY: number, topW: number, topD: number, bottom: number, w: number, d: number, color: number, tail = 0, lean = 0) => {
      const rows = 10, l = live.loft(rows, color);
      for (let i = 0; i < rows; i++) {
        const t = i / (rows - 1), r = l.rings[i], bell = Math.sin(t * Math.PI / 2) ** .8;
        put(torso, 0, THREE.MathUtils.lerp(topY, bottom, t), lean * t, r.c).addScaledVector(trail, t * t * tail);
        r.c.y += t * t * trail.length() * tail * .25;
        rest(r.c);
        r.x.copy(torso.x); r.z.copy(torso.z);
        r.rx = THREE.MathUtils.lerp(topW, w, bell); r.rz = THREE.MathUtils.lerp(topD, d, bell);
      }
    };

    // Long curls: a soft body of hair, and ringlets wound over and around it.
    function curls() {
      const dark = p.hair, warm = 0x6e3520;
      const rel = live.point();
      const from = (x: number, y: number, z: number, fall: number, back: number, t: number) => {
        const v = rest(put(head, x, y, z).addScaledVector(down, fall).addScaledVector(behind, back).addScaledVector(trail, t * t * 2.1));
        // Below the collar, what hangs behind her lies over the pack, not through it.
        rel.subVectors(v, torso.o);
        const height = rel.dot(torso.y), depth = rel.dot(torso.z), over = -.28;
        if (z < 0 && height < .24 && depth > over) v.addScaledVector(torso.z, (over - depth) * THREE.MathUtils.clamp((.24 - height) / .07, 0, 1));
        return v;
      };
      // One soft shape with a deeply waved edge; the curls are drawn onto it and break loose at the ends.
      const mass = live.loft(30, dark);
      mass.rings.forEach((ring, i) => {
        const t = i / 29, open = Math.sin(Math.min(1, t * 2.4) * Math.PI / 2), end = Math.max(0, t - .72) / .28, wave = Math.sin(t * Math.PI * 6.5);
        ring.c.copy(from(wave * .022 * t, .13 - .04 * t, -.05 - .065 * Math.sin(t * Math.PI * .65), .33 * t, .015 * Math.sin(t * Math.PI), t));
        ring.x.copy(head.x); ring.z.copy(head.z);
        ring.rx = (.09 + .065 * open) * (1 + .22 * wave * Math.min(1, t * 2)) * (1 - .55 * end * end);
        ring.rz = (.075 - .038 * t) * (1 + .18 * wave * Math.min(1, t * 2));
      });
      // Waves catching the light down the back, lying on the shape itself.
      for (const [across, start, stop, phase] of [[-.72, .12, .8, 0], [-.3, .05, .95, 2.1], [.12, .2, .7, 4.2], [.45, .04, .9, 1], [.8, .22, .84, 3.3]]) {
        const points: V3[] = [], radii: number[] = [];
        for (let i = 0; i <= 12; i++) {
          const t = i / 12, ring = mass.rings[Math.round((start + (stop - start) * t) * 29)];
          const a = THREE.MathUtils.clamp(across + Math.sin(t * Math.PI * 3.5 + phase) * .2, -.95, .95);
          points.push(live.point().copy(ring.c).addScaledVector(ring.x, ring.rx * a).addScaledVector(ring.z, -ring.rz * Math.sqrt(1 - a * a) - .002));
          radii.push(.002 + .013 * Math.sin(t * Math.PI));
        }
        live.tube(points, radii, warm, { smooth: 2, flat: .5, sides: 6, outline: false });
      }
      // Where each curl starts, how far it falls, which way it swings out, and how it winds.
      const curl = (x: number, y: number, z: number, top: number, length: number, out: number, turns: number, phase: number, r: number, color: number) => {
        const points: V3[] = [], n = Math.round(turns * 8);
        for (let i = 0; i <= n; i++) {
          const t = i / n, a = t * turns * Math.PI * 2 + phase, coil = .022 * Math.min(1, t * 2), fall = top + (length - top) * t;
          points.push(from(x + out * Math.sin(t * Math.PI * .6) + Math.cos(a) * coil, y, z + Math.sin(a) * coil, fall, 0, fall / .42)
            .addScaledVector(torso.x, Math.sin(clock * 2.3 + phase) * .01 * t));
        }
        live.tube(points, [r * .7, r, r * .95, r * .75, r * .45, r * .08], color, { smooth: 2, flat: .8, sides: 8 });
      };
      for (const s of [-1, 1]) {
        curl(s * .125, .09, .045, 0, .25, s * .045, 2, s * 1.2, .028, dark); // By her face
        curl(s * .14, .09, -.05, .08, .33, s * .04, 1.7, s * 2.9, .034, dark);
        curl(s * .085, .09, -.115, .22, .39, s * .025, 1.4, s * .4, .036, dark); // Loose ends
      }
      curl(.005, .09, -.12, .25, .42, .008, 1.4, 1.7, .037, dark);
    }

    F.living(rig.root, every, (seconds, dt) => {
      clock = seconds;
      ground = floor();
      rig.root.getWorldPosition(now);
      rig.root.getWorldQuaternion(turn).invert();
      // How fast they are going, in their own frame. A jump across the map isn't speed.
      if (dt > 0 && now.distanceTo(last) < 1) drift.lerp(moved.subVectors(now, last).divideScalar(dt).applyQuaternion(turn).clampLength(0, 7), Math.min(1, dt * 7));
      last.copy(now);
      // A mountain breeze, and whatever moving adds.
      trail.set(1, .1, -.25).multiplyScalar(.04 + .006 * Math.sin(clock * 2.6)).applyQuaternion(turn).addScaledVector(drift, -.028);

      toRoot.copy(rig.root.matrixWorld).invert();
      live.begin();
      read(rig.torso, torso);
      read(rig.head, head);
      // Things hang toward the ground more than along the back.
      down.copy(torso.y).multiplyScalar(-.3).addScaledVector(UP, -.7).normalize();
      behind.copy(torso.z).negate().setY(0).normalize();

      const { tube } = live;
      rig.legs.forEach(({ hip, knee, foot }) => tube([joint(hip), joint(knee), joint(foot)], [G.leg * 1.15, G.leg * .85, G.leg * .72], p.legs));
      rig.arms.forEach(({ shoulder, elbow }, i) => {
        const s = i ? 1 : -1, A = G.arm;
        const a = joint(shoulder, -s * .05, -.01, 0), b = joint(shoulder, 0, -.05, 0), c = joint(elbow), d = joint(elbow, 0, -B.fore + .02, 0);
        if (p.name === 'walker') {
          tube([a, b, c], [A * 1.5, A * 1.35, A * .95], p.top);
          tube([c, joint(elbow, 0, -B.fore * .45, 0), d], [A * .8, A * 1.05, A * .6], p.skin);
        } else tube([a, b, c, d], [A, A * 1.05, A * .95, A * (p.name === 'artist' || p.name === 'birder' ? 1.55 : 1.1)], p.top);
      });
      const thick = p.name === 'walker' ? .07 : p.name === 'artist' ? .027 : .036;
      tube([put(torso, 0, B.shoulderY, 0), put(head, 0, -headHalf * .55, -.01)], [thick, thick * .9], p.skin);

      const w = B.waist, sy = B.shoulderY;
      // Both hands together, for what is held in two.
      const held = () => joint(left.elbow, 0, -B.fore - .03, .02).add(joint(right.elbow, 0, -B.fore - .03, .02)).multiplyScalar(.5);
      if (p.name === 'ada') {
        drape(-.07, .093, .078, -w - .035, G.hip * 1.14, G.deep * 1.14, p.top, .25); // Jacket hem
        curls();
      } else if (p.name === 'birder') { // A short rain smock
        drape(top - .01, .07, .06, -w - .035, .215, .17, p.top, .35);
        drape(-w - .02, .214, .169, -w - .045, .218, .173, p.accent, .35);
        const grip = held(); // Binoculars, much too big for her
        for (const s of [-1, 1]) {
          const at = (z: number) => copy(grip).addScaledVector(torso.x, s * .052).addScaledVector(torso.z, z).addScaledVector(torso.y, .02);
          tube([at(-.03), at(.04), at(.12)], [.033, .04, .052], 0x33313c);
          tube([at(.118), at(.135)], [.04, .04], 0x8fd8e8, { smooth: 2 });
        }
      } else if (p.name === 'artist') { // A long field jacket and a scarf
        drape(-.06, .07, .06, -w - B.thigh * .4, .13, .1, p.top, .6);
        tube([put(torso, -.04, top, .05), put(torso, -.055, -.02, .095), put(torso, -.07, -.17, .09).addScaledVector(trail, 2)], [.03, .035, .042], p.accent, { flat: .3 });
        const braid = [put(head, .07, .02, -.07), put(head, .13, -.08, -.02), put(torso, .13, sy - .05, .09), put(torso, .11, -.07, .11), put(torso, .1, -.2, .1).addScaledVector(trail, 2)];
        tube(braid, [.032, .05, .033, .046, .028, .039, .024, .03, .012], p.hair, { smooth: 7 });
        tube([braid[4], copy(braid[4]).addScaledVector(torso.y, -.045).addScaledVector(trail, 1)], [.018, .032], p.hair, { sharp: true });
        for (const s of [-1, 1]) tube([put(head, s * .05, .1, .075), put(head, s * .11, .03, .075), put(head, s * .1, -.09, .06), put(head, s * .14, -.17, .04)], [.026, .024, .018, .006], p.hair, { flat: .6, sharp: true });
      } else if (p.name === 'quiet') { // A thick quilted coat, banded across
        drape(top, .06, .055, -w - .07, .2, .17, p.top, .25);
        drape(-.035, .176, .148, -.085, .19, .16, p.accent, .25);
        tube([put(head, -.07, .02, -.09), put(head, -.14, -.08, -.01), put(torso, -.12, .04, .17), put(torso, -.1, -.1, .2), put(torso, -.09, -.22, .19).addScaledVector(trail, 2)],
          [.03, .042, .027, .038, .022, .03, .012], p.hair, { smooth: 7 });
        tube([put(torso, -.092, -.195, .192), put(torso, -.09, -.22, .19)], [.021, .021], 0xc0472f, { smooth: 2 });
        const cup = held().add(live.point(0, 0, .02)); // Long cold
        const over = (y: number) => copy(cup).addScaledVector(UP, y);
        tube([over(-.035), over(.045)], [.036, .046], 0xf4ecd8, { smooth: 2 });
        tube([over(.044), over(.05)], [.036, .036], 0x7a4a2a, { outline: false, smooth: 2 });
      } else if (p.name === 'other') {
        drape(-.09, .095, .08, -w - .06, G.hip * 1.35, G.deep * 1.35, p.top, .5);
      }
      live.draw();
    });
  }

  // How each of them stands about. Nobody stands to attention.
  function stance(rig: Rig, p: Person) {
    const [a, b] = rig.arms;
    const arm = (side: typeof a, x: number, z: number, bend: number, across = 0) => { side.shoulder.rotation.set(x, 0, z); side.elbow.rotation.set(bend, 0, across); };
    if (p.name === 'birder') { arm(a, -.55, -.35, -1.9, .65); arm(b, -.55, .35, -1.9, -.65); } else if (p.name === 'artist') {
      arm(a, .05, -.28, -.35, .2); arm(b, .15, .32, -.25);
      rig.head.rotation.z = .16; rig.torso.rotation.z = -.05;
    } else if (p.name === 'walker') {
      arm(a, .04, -.17, -.25); arm(b, -.3, .16, -1.05, -.35);
      rig.legs[0].hip.rotation.z = -.07; rig.legs[1].hip.rotation.z = .07; rig.head.rotation.z = -.06;
    } else if (p.name === 'quiet') {
      arm(a, -.35, -.1, -1.2, .7); arm(b, -.4, .1, -1.25, -.6);
      rig.torso.rotation.x = .16; rig.head.rotation.z = .1; rig.head.position.z = .07;
    } else { arm(a, 0, -.12, -.14); arm(b, 0, .12, -.14); }
  }

  return { person, buildOf, dress, stance };
}
window.QuietAscent.Cast = createCastModule(window.QuietAscent);

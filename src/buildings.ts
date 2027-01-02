// What people have put up in the old forest: the cabins, the ranger station and the station
// nobody uses. Everything is made from walls with openings in them, so a doorway that can be
// seen is a doorway that can be walked through, and floors and steps take their heights from the
// ground. Measurements are metres from the middle of a building: x along it, z out of its front.
function createBuildingsModule(QA: Window['QuietAscent']) {
  const V = THREE.Vector3, { Builder } = QA.Features;
  const INK: Record<string, number> = {
    red: 0xa9462f, blue: 0x5b8296, ochre: 0xc48f45, cream: 0xe9dcc0, wood: 0xa97a4e, dark: 0x5d4334, grey: 0x8f877b, old: 0x7b7468, stone: 0x8b8a90, iron: 0x3f444a,
    slate: 0x4e6069, green: 0x4f6b4c, rust: 0x9c5535, paper: 0xf2e6c8, white: 0xf3efe2, pine: 0xd0a265, cloth: 0x8c4b45, khaki: 0xa99a6a, night: 0x2b3038, yellow: 0xe0ac3c, teal: 0x3e7f7c, rose: 0xcf7f76,
  };
  type Tone = keyof typeof INK | number;
  const ink = (tone: Tone) => typeof tone === 'string' ? INK[tone] : tone;
  const channels = (n: number) => [n >> 16, n >> 8 & 255, n & 255].map(v => v / 255);

  interface SiteMaterials {
    boards: THREE.Material;
    shingles: THREE.Material;
    plain: THREE.Material;
    [key: string]: THREE.Material;
  }
  interface SiteSpec { at: [number, number]; yaw?: number; lift?: number; size: [number, number] }
  interface SiteWorld {
    textures: unknown;
    matBark: THREE.Material;
    solids: { box(x: number, y: number, z: number, w: number, h: number, d: number, yaw: number, tilt: number, roll: number): void; round(x: number, z: number, r: number, y0: number, y1: number): void; limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number): void };
    faces: { box(x: number, y: number, z: number, w: number, h: number, d: number, yaw: number, tilt: number, roll: number, look: string, mesh: THREE.Mesh | null): void };
  }
  interface SiteLevel {
    boardMaterials?: SiteMaterials;
    cameraOccluders: THREE.Object3D[];
    _sharedSmokeGeo: THREE.BufferGeometry;
    chimneySmoke: { mesh: THREE.Object3D; origin: THREE.Vector3; offset: number }[];
    finds?: Record<string, { position: THREE.Vector3; reach: number; sheet: THREE.Vector3 }>;
    pictures?: { id: string; mesh: THREE.Mesh }[];
    updateYardSwing?: (dt: number, feet: THREE.Vector3, velocity: THREE.Vector3, height: number) => void;
    sites?: Record<string, Site>;
  }
  interface SiteBuildCtx {
    world: SiteWorld;
    level: SiteLevel;
    scene: THREE.Scene;
    builder: {
      registry: { register(entry: Record<string, unknown>): void };
      mountExtruded(fn: () => THREE.Object3D, spec: Record<string, unknown>): unknown;
      mountAir(obj: THREE.Object3D): THREE.Object3D;
    };
    ground(x: number, z: number): number;
    add<T extends THREE.Object3D>(mesh: T): T;
    limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, mat: THREE.Material, sides?: number, solid?: boolean): THREE.Mesh;
    boulder(x: number, y: number, z: number, r: number, rand: () => number): THREE.Mesh;
    powerLine(poles: [number, number, number?][]): void;
    site(spec: SiteSpec): Site;
    sign(at: THREE.Vector3, text: string, yaw: number, opts?: { hang?: THREE.Vector3 }): void;
    cabinYard(spec: YardSpec): void;
    plan: { homes?: { list: (SiteSpec & { id: string; make: HomeMaker })[]; yard: YardSpec; poles: [number, number, number?][] } };
    auntsCabin(spec: SiteSpec): Site;
    shutteredCabin(spec: SiteSpec): Site;
    openCabin(spec: SiteSpec): Site;
    ruinedCabin(spec: SiteSpec): Site;
    rangerStation(spec: SiteSpec): Site;
    toolShed(spec: SiteSpec): Site;
    forgottenStation(spec: SiteSpec): Site;
  }
  type HomeMaker = 'auntsCabin' | 'shutteredCabin' | 'openCabin' | 'ruinedCabin' | 'rangerStation' | 'toolShed' | 'forgottenStation';
  interface YardSpec { at: [number, number]; line: [[number, number], [number, number]]; swing: [number, number]; ring: [number, number] }
  type WallOpening = [number, number, number, number, 'door' | 'window' | 'pane' | 'shuttered' | 'shut'];
  type ShelfItem = [number, number, number?, Tone?];

  // Painted boards, shingles and plain things. st.x is how far the moss has got.
  function materials(world: SiteWorld): SiteMaterials {
    if (!world.textures) return { boards: world.matBark, shingles: world.matBark, plain: world.matBark };
    const { paint } = QA, { face } = paint, finish = `c=mix(c,moss(p.xz+p.y),edge(n.y*.45+noise(p.xz*.9+p.y*.7)*.8+st.x-1.,.42,.06)*step(.01,st.x)); c=celSun(c,n,p,2.,1.,area);`;
    return {
      boards: paint(`${face()} float u=abs(n.x)>abs(n.z)?p.z:p.x, row=p.y*4.4, seam=abs(fract(row)-.5), fine=1.-smoothstep(.04,.22,fwidth(row));
        float each=noise(vec2(u*.35+floor(row)*7.1,floor(row)*3.7)), grain=noise(vec2(u*1.6,p.y*24.));
        c=ink*(.90+.15*each+.07*edge(grain,.62,.08)); c*=1.-.30*fine*edge(seam,.45,.03)*(1.-step(.8,abs(n.y))); ${finish}`),
      shingles: paint(`${face()} float u=p.x*.8+p.z*.8, row=p.y*3.1, k=floor(row), fine=1.-smoothstep(.05,.25,fwidth(row));
        float each=hash(vec2(floor(u*2.4+k*.5),k)); c=ink*(.92+.16*(each-.5)*fine); c*=1.-.26*fine*edge(1.-fract(row),.86,.05); ${finish}`),
      plain: paint(`${face()} float rough=noise(p.xz*3.+p.y*5.); c=ink*(.95+.09*edge(rough,.55,.06)); ${finish}`),
    };
  }

  // One building's own ground plan. Nothing here knows where in the world it is.
  class Site {
    build: SiteBuildCtx;
    x: number;
    z: number;
    yaw: number;
    c: number;
    s: number;
    w: number;
    d: number;
    mats: SiteMaterials;
    draws: boolean;
    low: number;
    y: number;

    constructor(build: SiteBuildCtx, { at: [x, z], yaw = 0, lift = .3, size: [w, d] }: SiteSpec) {
      this.build = build; this.x = x; this.z = z; this.yaw = yaw; this.c = Math.cos(yaw); this.s = Math.sin(yaw); this.w = w; this.d = d;
      this.mats = build.level.boardMaterials ??= materials(build.world);
      this.draws = !!build.world.textures;
      let high = -Infinity; this.low = Infinity;
      for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) { const g = this.ground(u * w / 2, v * d / 2); high = Math.max(high, g); this.low = Math.min(this.low, g); }
      this.y = high + lift; // The floor. It clears the highest ground under it.
    }
    at(x: number, y: number, z: number) { return new V(this.x + x * this.c + z * this.s, this.y + y, this.z - x * this.s + z * this.c); }
    ground(x: number, z: number) { return this.build.ground(this.x + x * this.c + z * this.s, this.z - x * this.s + z * this.c); }
    get registry() { return this.build.builder.registry; }

    // `y` is the underside. All of these stop Ada unless they say `solid: false`.
    box(x: number, y: number, z: number, w: number, h: number, d: number, tone: Tone, { mat = 'plain', moss = 0, turn = 0, tilt = 0, roll = 0, solid = true }: { mat?: string; moss?: number; turn?: number; tilt?: number; roll?: number; solid?: boolean } = {}) {
      const { solids, faces } = this.build.world, p = this.at(x, y + h / 2, z), place: [number, number, number, number, number, number, number, number, number] = [p.x, p.y, p.z, w, h, d, this.yaw + turn, tilt, roll];
      if (solid) solids.box(...place);
      const mesh = this.draws ? new THREE.Mesh(tint(new THREE.BoxGeometry(w, h, d), tone, moss), this.mats[mat]) : null;
      faces.box(...place, [ink(tone), mat, moss].join(), mesh);
      if (!mesh) return null;
      mesh.position.copy(p);
      mesh.rotation.set(tilt, this.yaw + turn, roll, 'YXZ');
      return this.build.add(mesh);
    }
    round(x: number, y: number, z: number, r: number, h: number, tone: Tone, { top = r, sides = 10, tilt = 0, turn = 0, roll = 0, moss = 0, solid = true }: { top?: number; sides?: number; tilt?: number; turn?: number; roll?: number; moss?: number; solid?: boolean } = {}) {
      const { solids, faces } = this.build.world, p = this.at(x, y + h / 2, z), wide = Math.max(r, top), place: [number, number, number, number, number, number, number, number, number] = [p.x, p.y, p.z, wide * 2, h, wide * 2, this.yaw + turn, tilt, roll];
      if (solid) { if (tilt || roll) solids.box(...place); else solids.round(p.x, p.z, wide, p.y - h / 2, p.y + h / 2); }
      const mesh = this.draws ? new THREE.Mesh(tint(new THREE.CylinderGeometry(top, r, h, sides), tone, moss), this.mats.plain) : null;
      faces.box(...place, [ink(tone), 'plain', moss].join(), mesh);
      if (!mesh) return null;
      mesh.position.copy(p);
      mesh.rotation.set(tilt, this.yaw + turn, roll, 'YXZ');
      return this.build.add(mesh);
    }
    // A bar between two points.
    bar(a: [number, number, number], b: [number, number, number], r: number, tone: Tone, { sides = 6, moss = 0, to = r, solid = true }: { sides?: number; moss?: number; to?: number; solid?: boolean } = {}) {
      if (solid) this.build.world.solids.limb(this.at(...a), this.at(...b), r, to);
      if (!this.draws) return null;
      const mesh = this.build.limb(this.at(...a), this.at(...b), r, to, this.mats.plain, sides, false);
      tint(mesh.geometry, tone, moss);
      return mesh;
    }
    sheet(points: [number, number, number][], tone: Tone, mat = 'boards', moss = 0) {
      if (!this.draws) return;
      const g = new THREE.BufferGeometry(), at = points.map((p: [number, number, number]) => this.at(...p)), mid = at[0];
      g.setAttribute('position', new THREE.Float32BufferAttribute(at.flatMap(p => [p.x - mid.x, p.y - mid.y, p.z - mid.z]), 3));
      g.setIndex(points.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]);
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(tint(g, tone, moss), this.mats[mat]);
      mesh.position.copy(mid);
      return this.build.add(mesh);
    }
    // For filling in: one plain body round something made of many parts.
    solid(x: number, z: number, w: number, d: number, y0: number, y1: number, turn = 0) {
      const p = this.at(x, 0, z);
      this.registry.register({ layer: 'structure', type: 'box', cx: p.x, cz: p.z, halfW: w / 2, halfD: d / 2, rotY: this.yaw + turn, minY: this.y + y0, maxY: this.y + y1, solid: true });
    }
    screen(x: number, y: number, z: number, w: number, h: number, d: number, { turn = 0, tilt = 0 }: { turn?: number; tilt?: number } = {}) {
      if (!this.draws) return;
      const mesh = Object.assign(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.mats.plain), { isWall: true });
      mesh.position.copy(this.at(x, y + h / 2, z)); mesh.rotation.set(tilt, this.yaw + turn, 0, 'YXZ');
      mesh.updateMatrixWorld(true);
      this.build.level.cameraOccluders.push(mesh);
    }
    deck(x: number, z: number, w: number, d: number, { y = 0, tone = 'wood', moss = 0, visible = true }: { y?: number; tone?: Tone; moss?: number; visible?: boolean } = {}) {
      const p = this.at(x, y, z);
      this.build.builder.mountExtruded(() => new THREE.Group(), { type: 'box', x: p.x, z: p.z, topY: p.y, halfW: w / 2, halfD: d / 2, rotY: this.yaw, surface: 'wood', minDepth: .5, embed: .4 });
      if (!visible) return;
      const n = Math.max(1, Math.round(w / .8));
      for (let i = 0; i < n; i++) this.box(x + ((i + .5) / n - .5) * w, y - .09, z, w / n - .025, .09, d, tone, { moss, solid: false });
      this.box(x, this.low - this.y - .4, z, w - .15, this.y + y - .09 - this.low + .4, d - .15, 'stone', { moss: moss * .6, solid: false });
    }
    // Steps down from the edge of a floor to wherever the ground is. [x, z] is on the edge, and they run out along [dx, dz].
    steps(x: number, z: number, [dx, dz]: [number, number], width = 1.8, tone: Tone = 'dark', y = 0) {
      for (let i = 1, top = y; i < 12; i++) {
        const u = x + dx * .42 * (i - .5), v = z + dz * .42 * (i - .5);
        if (this.ground(x + dx * .42 * i, z + dz * .42 * i) - this.y > top - .36) break;
        top -= .3;
        const across = dx ? [.44, width] : [width, .44], p = this.at(u, top, v), foot = Math.max(.3, top + this.y - this.ground(u, v) + .3);
        this.build.builder.mountExtruded(() => new THREE.Group(), { type: 'box', x: p.x, z: p.z, topY: p.y, halfW: across[0] / 2, halfD: across[1] / 2, rotY: this.yaw, surface: 'wood', minDepth: .3, embed: .2 });
        this.box(u, top - foot, v, across[0], foot, across[1], tone, { solid: false });
      }
    }

    // A wall from a to b. Openings are [metres from a, width, bottom, top, kind]: a 'door' to walk through, a
    // 'window' with no glass left to hide the room behind it, a 'pane' that is lit, one that is 'shuttered', or a door that is 'shut'.
    wall([ax, az]: [number, number], [bx, bz]: [number, number], h: number, { tone = 'wood', trim = 'dark', openings = [], moss = 0, y = 0, thick = .16, upto, inner }: { tone?: Tone; trim?: Tone; openings?: WallOpening[]; moss?: number; y?: number; thick?: number; upto?: number; inner?: Tone } = {}) {
      const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len, turn = Math.atan2(-uz, ux), at = (s: number) => [ax + ux * s, az + uz * s];
      const end = upto ?? len;
      const piece = (s0: number, s1: number, y0: number, y1: number, t = thick, c: Tone = tone, out = 0, mat = 'boards') => {
        s1 = Math.min(s1, end);
        if (s1 - s0 < .02 || y1 - y0 < .02) return;
        const [x, z] = at((s0 + s1) / 2);
        this.box(x - uz * out, y + y0, z + ux * out, s1 - s0, y1 - y0, t, c, { mat, turn, moss, solid: false }); // The barrier is the wall.
      };
      const barrier = (s0: number, s1: number) => {
        s1 = Math.min(s1, end);
        if (s1 - s0 < .05) return;
        const [x, z] = at((s0 + s1) / 2);
        this.solid(x, z, s1 - s0, thick + .08, y - .6, y + h, turn); this.screen(x, y, z, s1 - s0, h, thick, { turn });
      };
      let s = 0, blocked = 0;
      for (const [mid, width, low, high, kind] of [...openings].sort((p, q) => p[0] - q[0])) {
        const s0 = mid - width / 2, s1 = mid + width / 2, rim = .09;
        piece(s, s0, 0, h); piece(s0, s1, 0, low); piece(s0, s1, high, h);
        for (const [a, b, c, d] of [[s0 - rim, s0, low, high + rim], [s1, s1 + rim, low, high + rim], [s0, s1, high, high + rim], ...kind === 'door' || kind === 'shut' ? [] : [[s0 - rim, s1 + rim, low - rim, low]]])
          piece(a, b, c, d, thick + .09, trim, 0, 'plain');
        if (kind === 'window' || kind === 'pane') {
          if (kind === 'pane') piece(s0, s1, low, high, .05, 0xffcf7a, 0, 'plain');
          piece(mid - .025, mid + .025, low, high, .07, trim, 0, 'plain'); piece(s0, s1, (low + high) / 2 - .025, (low + high) / 2 + .025, .07, trim, 0, 'plain');
        } else if (kind === 'shuttered') {
          for (const [a, b] of [[s0, mid - .02], [mid + .02, s1]]) piece(a, b, low, high, thick + .05, inner || trim, 0, 'boards');
        } else if (kind === 'shut') {
          piece(s0, s1, low, high, .09, inner || trim, 0, 'plain');
          const [x, z] = at(s1 - .16); this.box(x, y + low + .95, z, .07, .07, thick + .12, 'iron', { turn });
        }
        if (kind === 'door') {
          barrier(blocked, s0); blocked = s1;
          if (s1 <= end) { const [x, z] = at(mid); this.screen(x, y + high, z, width, h - high, thick, { turn }); }
        }
        s = s1;
      }
      piece(s, len, 0, h); barrier(blocked, len);
    }

    // A gable roof with its ridge along x. `sides` picks the slopes that are still up.
    roof(x: number, z: number, w: number, d: number, y: number, pitch: number, { tone = 'slate', wall = 'wood', over = .5, moss = 0, sides = [1, -1], ends = [1, -1], along = 'x' }: { tone?: Tone; wall?: Tone; over?: number; moss?: number; sides?: number[]; ends?: number[]; along?: string } = {}) {
      const rise = d / 2 * Math.tan(pitch), run = d / 2 + over, swap = along === 'z', P = (a: number, h: number, b: number): [number, number, number] => swap ? [x + b, h, z + a] : [x + a, h, z + b];
      for (const end of ends) this.sheet([P(end * w / 2, y, -d / 2), P(end * w / 2, y, d / 2), P(end * w / 2, y + rise, 0)], wall, 'boards', moss);
      for (const side of sides) {
        const slope = run / Math.cos(pitch), h = y + rise - run * Math.tan(pitch) / 2, tilt = side * pitch, c = P(0, h, side * run / 2), turn = swap ? Math.PI / 2 : 0;
        const k = swap ? side : side;
        this.box(c[0], h, c[2], w + over * 1.6, .13, slope + .04, tone, { mat: 'shingles', moss, tilt: k * pitch, turn });
        this.screen(c[0], h, c[2], w + over * 1.6, .13, slope, { tilt, turn });
      }
      if (sides.length === 2) { const c = P(0, y + rise, 0); this.box(c[0], y + rise + .05, c[2], swap ? .3 : w + over * 1.6, .1, swap ? w + over * 1.6 : .3, tone, { moss }); }
      return y + rise;
    }
    chimney(x: number, z: number, top: number, { from = 0, w = .8, d = .8, smoke = false, moss = 0 }: { from?: number; w?: number; d?: number; smoke?: boolean; moss?: number } = {}) {
      const rand = QA.seeded(this.x + x, this.z + z);
      for (let y = from, i = 0; y < top; y += .34, i++) this.box(x, y, z, w * (1 + .06 * rand()), .36, d * (1 + .06 * rand()), i % 3 === 1 ? 0x9a9690 : i % 2 ? 0x77777f : 'stone', { moss });
      this.box(x, top, z, w + .2, .12, d + .2, 'iron');
      if (!smoke) return;
      const { level, builder } = this.build, origin = this.at(x, top + .2, z);
      for (let i = 0; i < 6; i++) {
        const puff = new THREE.Mesh(level._sharedSmokeGeo, new THREE.MeshBasicMaterial({ color: 0xf7f5ef, transparent: true, opacity: .45 }));
        builder.mountAir(puff); level.chimneySmoke.push({ mesh: puff, origin: origin.clone(), offset: i / 6 });
      }
    }
    // A lean roof on posts over a deck along the front.
    porch(x: number, z: number, w: number, d: number, { y = 0, h = 2.5, tone = 'slate', rail = true, gap = 0, gapAt = 0, posts = 3, moss = 0, drop = .5, deck = 'wood', roof = true }: { y?: number; h?: number; tone?: Tone; rail?: boolean; gap?: number; gapAt?: number; posts?: number; moss?: number; drop?: number; deck?: Tone; roof?: boolean } = {}) {
      this.deck(x, z, w, d, { y, tone: deck, moss });
      const front = z + d / 2 - .12;
      for (let i = 0; i < posts; i++) {
        const u = x - w / 2 + .12 + (w - .24) * i / (posts - 1);
        this.box(u, y, front, .15, h - drop, .15, 'dark', { moss });
        if (i && rail) {
          const a = u - (w - .24) / (posts - 1), within = gapAt > a && gapAt < u;
          for (const [p, q] of within ? [[a, gapAt - gap / 2], [gapAt + gap / 2, u]] : [[a, u]]) if (q - p > .2) {
            for (const up of [.45, .88]) this.box((p + q) / 2, y + up, front, q - p, .07, .07, 'dark', { moss });
            this.solid((p + q) / 2, front, q - p, .12, y, y + .9);
          }
        }
      }
      if (roof) { const run = d + .55, tilt = Math.atan2(drop, run); this.box(x, y + h - drop / 2 - .02, z + .2, w + .5, .1, run / Math.cos(tilt), tone, { mat: 'shingles', moss, tilt }); this.screen(x, y + h - drop / 2 - .02, z + .2, w + .5, .1, run / Math.cos(tilt), { tilt }); }
    }

    // ------------------------------------------------------------- FURNITURE
    table(x: number, z: number, w: number, d: number, { h = .76, tone = 'wood', turn = 0 }: { h?: number; tone?: Tone; turn?: number } = {}) {
      this.box(x, h - .06, z, w, .06, d, tone, { turn });
      const c = Math.cos(turn), s = Math.sin(turn);
      for (const i of [-1, 1]) for (const j of [-1, 1]) { const a = i * (w / 2 - .08), b = j * (d / 2 - .08); this.box(x + a * c + b * s, 0, z - a * s + b * c, .07, h - .06, .07, 'dark', { turn }); }
      this.solid(x, z, w, d, 0, h, turn);
    }
    chair(x: number, z: number, turn = 0, tone: Tone = 'dark') {
      const c = Math.cos(turn), s = Math.sin(turn), P = (a: number, b: number) => [x + a * c + b * s, z - a * s + b * c];
      this.box(x, .42, z, .44, .05, .44, tone, { turn });
      const back = P(0, -.2); this.box(back[0], .47, back[1], .44, .5, .05, tone, { turn });
      for (const i of [-.18, .18]) for (const j of [-.18, .18]) { const p = P(i, j); this.box(p[0], 0, p[1], .05, .42, .05, tone, { turn }); }
      this.solid(x, z, .4, .4, 0, .9, turn);
    }
    // Shelves against a wall, with whatever is on them. They face +z before they are turned.
    shelves(x: number, z: number, w: number, h: number, turn: number, fill: (rand: () => number, row: number) => ShelfItem, { rows = 4, tone = 'wood', moss = 0 }: { rows?: number; tone?: Tone; moss?: number } = {}) {
      const c = Math.cos(turn), s = Math.sin(turn), rand = QA.seeded(this.x + x * 3, this.z + z * 3), P = (a: number, b: number) => [x + a * c + b * s, z - a * s + b * c];
      for (const i of [-1, 1]) { const p = P(i * w / 2, 0); this.box(p[0], 0, p[1], .05, h, .34, tone, { turn, moss }); }
      for (let r = 0; r < rows; r++) {
        const y = .12 + (h - .3) * r / (rows - 1); this.box(x, y, z, w, .04, .34, tone, { turn, moss });
        for (let u = -w / 2 + .12; u < w / 2 - .1;) { const it = fill(rand, r), p = P(u + it[0] / 2, 0); if (it[1] && it[3] !== undefined) this.box(p[0], y + .04, p[1], it[0] * .92, it[1], it[2] || .24, it[3], { turn }); u += it[0]; }
      }
      this.solid(x, z, w, .36, 0, h, turn);
    }
    bunk(x: number, z: number, turn: number, { blanket = 'cloth', high = 2, bare = false, moss = 0 }: { blanket?: Tone; high?: number; bare?: boolean; moss?: number } = {}) {
      const c = Math.cos(turn), s = Math.sin(turn), P = (a: number, b: number) => [x + a * c + b * s, z - a * s + b * c];
      for (let i = 0; i < high; i++) {
        const y = .38 + i * .95; this.box(x, y, z, .86, .1, 1.95, 'wood', { turn, moss });
        if (!bare || i === 0) this.box(x, y + .1, z, .78, .12, 1.85, bare ? 0xb9ab8d : 'white', { turn });
        if (!bare) { const p = P(0, .25), q = P(0, -.72); this.box(p[0], y + .16, p[1], .82, .09, 1.3, blanket, { turn }); this.box(q[0], y + .2, q[1], .5, .1, .3, 'cream', { turn }); }
      }
      for (const i of [-.42, .42]) for (const j of [-.97, .97]) { const p = P(i, j); this.box(p[0], 0, p[1], .07, .5 + (high - 1) * 1.15, .07, 'dark', { turn }); }
      this.solid(x, z, .86, 1.95, 0, .5 + (high - 1) * 1.1, turn);
    }
    stove(x: number, z: number, pipe: number, { rusted = false }: { rusted?: boolean } = {}) {
      const tone = rusted ? 'rust' : 'night';
      this.round(x, .25, z, .34, .75, tone, { sides: 12 }); this.round(x, 1, z, .38, .06, tone, { sides: 12 }); this.box(x, .5, z + .32, .26, .26, .06, rusted ? 0x7c4630 : 'iron');
      for (const i of [-.2, .2]) for (const j of [-.2, .2]) this.box(x + i, 0, z + j, .05, .26, .05, tone);
      if (pipe) this.round(x, 1.05, z, .08, pipe - 1.05, tone, { sides: 8 });
      this.solid(x, z, .76, .76, 0, 1.1);
    }
    crate(x: number, z: number, size: number, { y = 0, turn = 0, tone = 'pine', moss = 0, solid = true }: { y?: number; turn?: number; tone?: Tone; moss?: number; solid?: boolean } = {}) {
      this.box(x, y, z, size, size * .78, size * .8, tone, { mat: 'boards', turn, moss });
      for (const e of [-.42, .42]) { const c = Math.cos(turn), s = Math.sin(turn); this.box(x + e * size * c, y, z - e * size * s, .07, size * .8, size * .84, 'wood', { turn, moss }); }
      if (solid) this.solid(x, z, size, size * .8, y, y + size * .78, turn);
    }
    woodpile(x: number, z: number, w: number, h: number, turn = 0, { roof = true, tone = 'pine' }: { roof?: boolean; tone?: Tone } = {}) {
      const c = Math.cos(turn), s = Math.sin(turn), rand = QA.seeded(this.x + x, this.z + z), base = this.ground(x, z) - this.y, P = (a: number, b: number) => [x + a * c + b * s, z - a * s + b * c];
      if (this.draws) for (let r = 0, y = .1; y < h; r++, y += .19) for (let u = -w / 2 + (r % 2 ? .1 : .2); u < w / 2 - .05; u += .21) {
        const p = P(u, (rand() - .5) * .08), rad = .085 + .03 * rand();
        this.round(p[0], base + y + .1 - .3, p[1], rad, .6, rand() < .5 ? tone : 0xb98a58, { sides: 6, tilt: Math.PI / 2, turn });
      }
      for (const e of [-1, 1]) { const p = P(e * (w / 2 + .06), 0); this.box(p[0], base - .2, p[1], .09, h + .5, .6, 'dark', { turn }); }
      if (roof) this.box(x, base + h + .28, z, w + .5, .07, .95, 'rust', { turn, tilt: .1 });
      this.solid(x, z, w + .2, .64, base - .4, base + h + .2, turn);
    }
    // Something to read: paper on a surface or a wall, and where Ada has to be to read it.
    paper(id: string, x: number, y: number, z: number, w: number, h: number, { turn = 0, flat = true, tone = 'paper', reach = 1.9, read }: { turn?: number; flat?: boolean; tone?: Tone; reach?: number; read?: [number, number, number] } = {}) {
      if (flat) this.box(x, y, z, w, .012, h, tone, { turn }); else this.box(x, y, z, w, h, .015, tone, { turn });
      (this.build.level.finds ??= {})[id] = { position: this.at(...(read || [x, 0, z])), reach, sheet: this.at(x, y, z) };
    }
    // A picture on a wall, filled in once there is a landscape to take it of.
    picture(id: string, x: number, y: number, z: number, w: number, h: number, turn = 0, frame: Tone = 'dark') {
      const c = Math.cos(turn), s = Math.sin(turn);
      this.box(x, y - .04, z, w + .08, h + .08, .03, frame, { turn });
      if (!this.draws) return;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0xcbb994 }));
      mesh.position.copy(this.at(x + s * .022, y + h / 2, z + c * .022)); mesh.rotation.y = this.yaw + turn; mesh.userData.noShadow = true;
      this.build.scene.add(mesh);
      (this.build.level.pictures ??= []).push({ id, mesh });
    }
  }
  function stationFlag() {
    const cloth = new THREE.PlaneGeometry(1.15, .7, 24, 16);
    const { position, uv } = cloth.attributes;
    // The hoist stays taut. The lower edge gathers closer to the pole as the fly drops.
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      const reach = u * (.32 + .35 * v + .15 * (1 - u));
      const drop = u * (1.08 - .19 * v + .08 * u);
      const fold = .065 * Math.sin(10 * v - 2 * u) + .025 * Math.sin(17 * v + u);
      position.setXYZ(i, .04 + reach, -.7 * (1 - v) - drop, fold * (1 - Math.exp(-5 * u)));
    }
    const material = QA.paint(`
      ${QA.paint.face()}
      vec2 edgeDist=abs(st-.5)*vec2(1.15,.7)-.15;
      float d=max(edgeDist.x,edgeDist.y), aa=max(.001,fwidth(d));
      c=mix(vec3(${channels(INK.cream)}),vec3(${channels(INK.green)}),smoothstep(-aa,aa,d));
      c=celSun(c,n,p,2.,1.,area);
    `, {
      vertex: `
        float breeze=.65+.35*sin(time*.73);
        float ripple=sin(uv.x*5.-time*2.4+uv.y*1.3);
        vec3 flutter=vec3(.045*sin(time*1.4-uv.x),.018*ripple,.055*ripple);
        p+=mat3(modelMatrix)*flutter*uv.x*uv.x*breeze;
      `,
    });
    const flag = new THREE.Mesh(cloth, material);
    flag.userData.noShadow = true;
    return flag;
  }

  // Two point masses at the knots. Each hangs from its own anchor, and the
  // plank keeps the knots a fixed distance apart even when one leads the other.
  function yardSwing(frame: THREE.Group, ropes: THREE.Mesh[], seat: THREE.Mesh, length: number) {
    const span = .6, up = new V(0, 1, 0);
    const ends = ropes.map(rope => ({
      rope, anchor: new V(rope.position.x, 0, 0), p: new V(rope.position.x, -length, 0),
      previous: new V(), v: new V(),
    }));
    const [a, b] = ends;
    const axis = new V(), normal = new V(), player = new V(), relative = new V();
    const across = new V(), back = new V(), basis = new THREE.Matrix4();
    let resting = true;

    return (dt: number, feet: THREE.Vector3, velocity: THREE.Vector3, height: number) => {
      player.subVectors(feet, frame.position);
      if (dt <= 0 || (resting && (Math.abs(player.x) > .83 || Math.abs(player.z) > .47))) return;
      const steps = Math.ceil(dt * 120), h = dt / steps, drag = Math.exp(-.65 * h);
      for (let i = 0; i < steps; i++) {
        // Find the closest point along the moving board. A push at an end
        // transfers most of its momentum to that knot, producing a twist.
        axis.subVectors(b.p, a.p);
        across.set(axis.x, 0, axis.z);
        const along = relative.subVectors(player, a.p).dot(across);
        const t = THREE.MathUtils.clamp(along / Math.max(.0001, across.lengthSq()), 0, 1);
        normal.copy(a.p).addScaledVector(axis, t);
        const y = normal.y;
        normal.sub(player).y = 0;
        const distance = normal.length();
        if (distance < .47 && y >= player.y - .03 && y <= player.y + height + .03) {
          if (distance > .0001) normal.divideScalar(distance);
          else if (velocity.x || velocity.z) normal.set(velocity.x, 0, velocity.z).normalize();
          else normal.set(0, 0, 1);
          relative.lerpVectors(a.v, b.v, t).sub(velocity);
          relative.y = 0;
          const closing = -relative.dot(normal);
          const push = Math.max(0, 1.08 * closing + Math.min(1, (.47 - distance) * 18));
          if (push > 0) {
            // A little friction carries the board along with a glancing hit.
            relative.addScaledVector(normal, closing).clampLength(0, push * .32);
            normal.multiplyScalar(push).sub(relative).divideScalar((1 - t) ** 2 + t ** 2);
            a.v.addScaledVector(normal, 1 - t);
            b.v.addScaledVector(normal, t);
          }
        }
        for (const end of ends) {
          end.previous.copy(end.p);
          end.v.y -= 9.81 * h;
          end.p.addScaledVector(end.v.clampLength(0, 5).multiplyScalar(drag), h);
        }
        // Project onto the two rope arcs and restore the rigid span. Keep
        // the plank inside the A-frame on sideways impacts.
        for (let pass = 0; pass < 6; pass++) {
          for (const { p, anchor } of ends) {
            p.x = THREE.MathUtils.clamp(p.x, -1.12, 1.12);
            p.y = Math.min(p.y, -.55); // Keep both knots below the crossbar.
            p.sub(anchor).setLength(length).add(anchor);
          }
          axis.subVectors(b.p, a.p);
          axis.multiplyScalar(.5 * (1 - span / axis.length()));
          a.p.add(axis);
          b.p.sub(axis);
        }
        for (const end of ends) end.v.subVectors(end.p, end.previous).divideScalar(h);
      }

      resting = ends.every(({ p, v, anchor }) => v.lengthSq() < .00001 && Math.hypot(p.x - anchor.x, p.z) < .002);
      for (const { p, anchor, rope, v } of ends) {
        if (resting) { p.set(anchor.x, -length, 0); v.set(0, 0, 0); }
        rope.position.lerpVectors(anchor, p, .5);
        rope.quaternion.setFromUnitVectors(up, normal.subVectors(anchor, p).normalize());
      }
      seat.position.lerpVectors(a.p, b.p, .5);
      across.subVectors(b.p, a.p).normalize();
      back.crossVectors(across, normal.copy(seat.position).negate()).normalize();
      normal.crossVectors(back, across);
      seat.quaternion.setFromRotationMatrix(basis.makeBasis(across, normal, back));
    };
  }

  function tint(g: THREE.BufferGeometry, tone: Tone, moss = 0) {
    if (!g.attributes.position.array) return g;
    const n = g.attributes.position.count, c = channels(ink(tone)), color = new Float32Array(n * 3), st = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { color[i * 3] = c[0]; color[i * 3 + 1] = c[1]; color[i * 3 + 2] = c[2]; st[i * 2] = moss; }
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(st, 2));
    return g;
  }
  const books = (rand: () => number, row: number): ShelfItem => rand() < .16 ? [.14, 0] : rand() < .12 && row ? [.3, .2, .24, 'khaki'] : [.05 + .05 * rand(), .2 + .09 * rand(), .2, ['cloth', 'teal', 'khaki', 'night', 'rust', 'green'][rand() * 6 | 0]];
  const files = (rand: () => number): ShelfItem => rand() < .1 ? [.12, 0] : [.09, .27, .26, ['khaki', 0xb9a678, 0x8d9a86, 0xc9b48a][rand() * 4 | 0]];
  const stores = (rand: () => number, row: number): ShelfItem => rand() < .25 ? [.18, 0] : row === 0 ? [.36, .28, .28, rand() < .5 ? 'pine' : 'rust'] : [.16, .17 + .1 * rand(), .16, ['rust', 'teal', 'cream', 'yellow', 'iron'][rand() * 5 | 0]];
  const few = (rand: () => number, row: number): ShelfItem => rand() < .72 ? [.22, 0] : stores(rand, row);

  Object.assign(Builder.prototype, {
    site(this: SiteBuildCtx, spec: SiteSpec) { return new Site(this, spec); },

    // The one in use. Somebody is replacing the boards on its porch.
    auntsCabin(this: SiteBuildCtx, spec: SiteSpec) {
      const S = this.site(spec), { w, d } = S, H = 2.6, wall = { tone: 'red', trim: 'cream' }, front = d / 2, side = w / 2;
      S.deck(0, 0, w, d);
      S.wall([-side, front], [side, front], H, { ...wall, inner: 'green', openings: [[w / 2, .95, 0, 2.05, 'shut'], [1.45, 1, .95, 1.9, 'pane'], [w - 1.45, 1, .95, 1.9, 'pane']] });
      S.wall([side, front], [side, -front], H, { ...wall, openings: [[d / 2, 1, .95, 1.9, 'pane']] });
      S.wall([side, -front], [-side, -front], H, wall); S.wall([-side, -front], [-side, front], H, { ...wall, openings: [[d / 2, 1, .95, 1.9, 'pane']] });
      const ridge = S.roof(0, 0, w, d, H, .66, { tone: 'green', wall: 'red' });
      S.chimney(-side + 1.3, -.7, ridge + .9, { from: H, smoke: true });
      // The porch has a gap in it, and the new boards are stacked beside it.
      const pz = front + .95, n = 15;
      S.deck(0, pz, w, 1.9, { visible: false });
      for (let i = 0; i < n; i++) if (i !== 9 && i !== 10) S.box(((i + .5) / n - .5) * w, -.09, pz, w / n - .03, .09, 1.9, i > 10 ? 'pine' : i === 4 || i === 7 ? 0xc19460 : 'grey');
      S.box(0, S.low - S.y - .4, pz, w - .2, S.y - S.low + .28, 1.7, 'night');
      for (const u of [-side + .12, -1.15, 1.15, side - .12]) { S.box(u, 0, front + 1.76, .14, 2.15, .14, 'cream'); }
      S.box(0, 2.28, front + 1, w + .6, .1, 2.35, 'green', { mat: 'shingles', tilt: .16 });
      S.steps(0, front + 1.9, [0, 1], 1.9);
      S.chair(-2.35, front + .75, .25, 'teal'); S.chair(-1.5, front + .7, -.2, 'rose');
      S.round(-1.95, 0, front + .62, .16, .42, 'wood'); S.round(-1.95, .42, front + .62, .05, .1, 'cream');
      for (let i = 0; i < 6; i++) S.box(side + 1.5 + i * .17, S.ground(side + 1.6, front + 1) - S.y + .32, front + .9 + .02 * i, .15, .05, 2.6, 'pine', { turn: .05 });
      for (const v of [front + .1, front + 1.8]) { S.box(side + 1.9, S.ground(side + 1.9, v) - S.y - .1, v, 1.3, .1, .1, 'dark'); for (const u of [side + 1.35, side + 2.45]) S.box(u, S.ground(u, v) - S.y - .2, v, .08, .52, .08, 'dark'); }
      S.solid(side + 1.9, front + .95, 1.3, 2.7, -.6, .4);
      S.box(1.9, 0, front + 1.15, .42, .2, .22, 'cloth', { turn: .4 }); S.bar([2.2, .1, front + 1.5], [2.5, .1, front + 1.35], .025, 'wood');
      S.round(side + .35, S.ground(side + .4, -1) - S.y - .1, -1, .32, .85, 'iron', { sides: 12 });
      S.woodpile(-side - .55, .3, 3, 1.3, Math.PI / 2);
      S.box(-1.9, .95, front + .14, .95, .16, .2, 'dark'); for (let i = 0; i < 5; i++) S.round(-2.2 + i * .16, 1.1, front + .15, .05, .12, i % 2 ? 'rose' : 'yellow', { sides: 5 });
      return S;
    },

    shutteredCabin(this: SiteBuildCtx, spec: SiteSpec) {
      const S = this.site(spec), { w, d } = S, H = 2.5, wall = { tone: 'blue', trim: 'white', inner: 'teal' }, f = d / 2, e = w / 2;
      S.deck(0, 0, w, d);
      S.wall([-e, f], [e, f], H, { ...wall, openings: [[1.7, .95, 0, 2, 'shut'], [w - 1.6, 1.2, .9, 1.9, 'shuttered']] });
      S.wall([e, f], [e, -f], H, { ...wall, openings: [[d / 2, 1, .9, 1.9, 'shuttered']] }); S.wall([e, -f], [-e, -f], H, wall);
      S.wall([-e, -f], [-e, f], H, { ...wall, openings: [[d / 2, 1, .9, 1.9, 'shuttered']] });
      const ridge = S.roof(0, 0, w, d, H, .72, { tone: 'rust', wall: 'blue', over: .6 });
      S.chimney(e - .9, .5, ridge + .6, { from: H });
      S.porch(-e + 1.7, f + .6, 2.2, 1.2, { rail: false, posts: 2, tone: 'rust', h: 2.6 }); S.steps(-e + 1.7, f + 1.2, [0, 1], 1.6);
      // A canoe laid up for the winter, and a stack left by the door.
      const g = S.ground(e + 1.3, 0) - S.y;
      for (const v of [-1.1, 1.1]) { S.box(e + 1.3, g - .1, v, 1, .6, .12, 'dark'); }
      for (let i = 0; i < 9; i++) { const t = (i + .5) / 9 - .5, k = Math.sqrt(1 - 4 * t * t * .96); S.round(e + 1.3, g + .5 - .26, t * 4.4, .42 * k, .52, 'yellow', { top: .42 * k, sides: 10, tilt: Math.PI / 2 }); }
      S.solid(e + 1.3, 0, .9, 4.2, g - .5, g + .9);
      S.woodpile(-1, -f - .45, 2.4, .8);
      return S;
    },

    // Nobody has closed this one up. The porch roof has come down on one side and the door is off.
    openCabin(this: SiteBuildCtx, spec: SiteSpec) {
      const S = this.site(spec), { w, d } = S, H = 2.5, wall = { tone: 'ochre', trim: 'cream', moss: .25 }, f = d / 2, e = w / 2;
      S.deck(0, 0, w, d, { tone: 'grey' });
      S.wall([-e, f], [e, f], H, { ...wall, openings: [[w / 2, 1.3, 0, 2.1, 'door'], [1.15, .9, .9, 1.85, 'window'], [w - 1.15, .9, .9, 1.85, 'window']] });
      S.wall([e, f], [e, -f], H, { ...wall, openings: [[d / 2, 1, .9, 1.85, 'window']] });
      S.wall([e, -f], [-e, -f], H, { ...wall, openings: [[1.5, 1, .9, 1.85, 'window']] });
      S.wall([-e, -f], [-e, f], H, wall);
      const ridge = S.roof(0, 0, w, d, H, .7, { tone: 'slate', wall: 'ochre', moss: .5 });
      S.chimney(-e + .5, -.3, ridge + .7, { w: .9, d: 1.1, moss: .2 });
      S.box(-e + .98, .12, -.3, .06, .75, .75, 'night'); S.box(-e + .9, 1.2, -.3, .5, .09, 1.5, 'wood'); S.solid(-e + .6, -.3, 1, 1.2, 0, 2.2);
      S.round(-e + .95, 1.29, .1, .06, .16, 'rust'); S.box(-e + .95, 1.29, -.7, .1, .14, .2, 'teal');
      S.deck(0, f + .9, w - .6, 1.8, { tone: 'grey', moss: .4 }); S.steps(.3, f + 1.8, [0, 1], 2);
      S.box(-e + .5, 0, f + 1.66, .14, 2.1, .14, 'grey', { moss: .3 });
      S.box(-1.35, 2.12, f + .95, 2.9, .09, 2.1, 'slate', { mat: 'shingles', tilt: .18, moss: .5 });
      S.box(1.75, .78, f + 1.15, 2.1, .09, 2.35, 'slate', { mat: 'shingles', tilt: .62, roll: -.34, moss: .6 }); S.bar([e - .55, 0, f + 1.5], [1.2, .12, f + 2.5], .07, 'grey');
      S.solid(2.05, f + 1, 1.2, 1.6, 0, 1.9);
      S.box(e + .35, S.ground(e + .4, f - 1) - S.y - .1, f - 1, .07, 2, .95, 'teal', { roll: .22, moss: .2 }); // The door
      // The door frame has somebody's summers on it.
      for (const [y, t] of [[1.02, 'night'], [1.1, 'rust'], [1.17, 'night'], [1.21, 'teal'], [1.27, 'rust'], [1.33, 'night'], [1.36, 'teal'], [1.46, 'teal']] as [number, Tone][]) S.box(.655, y, f, .012, .016, .17, t);
      S.paper('marks', .7, 1.2, f - .11, .05, .05, { flat: false, tone: 'cream', read: [.35, 0, f - .2], reach: 1.3 });
      S.bunk(e - .6, -f + 1.2, 0, { bare: true }); S.bunk(-e + 1.7, -f + .6, Math.PI / 2, { bare: true, high: 1 });
      S.table(.9, .75, 1.1, .7, { tone: 'grey', turn: .1 }); S.chair(1.0, 1.35, Math.PI + .2, 'grey');
      S.round(.7, .76, .7, .05, .1, 'white', { sides: 8 }); S.box(1.15, .76, .85, .3, .04, .22, 'teal', { turn: .5 });
      S.round(-.4, 0, -1.9, .13, .2, 'cloth', { sides: 8 }); S.box(-1.2, 0, 1.1, .3, .12, .5, 'rose', { turn: .6 });
      return S;
    },

    ruinedCabin(this: SiteBuildCtx, spec: SiteSpec) {
      const S = this.site(spec), { w, d } = S, f = d / 2, e = w / 2, moss = .55;
      S.deck(0, 0, w, d, { tone: 'old', moss: .5 });
      S.wall([e, -f], [-e, -f], 1.5, { tone: 'old', trim: 'old', moss, upto: 2.6 }); S.wall([-e, f], [-e, -f], .55, { tone: 'old', moss, upto: 2.2 });
      S.chimney(0, -f + .2, 4.6, { w: 1.5, d: 1, moss: .3 }); S.box(0, .1, -f + .72, .8, .8, .08, 'night'); S.solid(0, -f + .2, 1.6, 1.1, 0, 4.4);
      S.bar([1.9, .1, -1.4], [-1.2, .16, 1.9], .1, 'old', { moss }); S.bar([2.1, .1, .4], [.2, .55, -1.6], .08, 'old', { moss });
      S.steps(0, f, [0, 1], 1.6, 'old');
      const bed = S.at(1.5, 0, .9); for (let i = 0; i < 5; i++) S.bar([1 + i * .25, .32, .2], [1 + i * .25, .32, 1.8], .012, 'rust', { sides: 4 });
      for (const u of [1, 2]) for (const v of [.2, 1.8]) S.bar([u, 0, v], [u, .62, v], .02, 'rust', { sides: 5 });
      return S;
    },

    // What stands between the cabins: a line of washing, a swing and somewhere to sit round.
    cabinYard(this: SiteBuildCtx, { at, line, swing, ring }: YardSpec) {
      const S = this.site({ at, size: [1, 1], lift: 0 }), local = ([x, z]: [number, number]): [number, number] => [x - at[0], z - at[1]], foot = (x: number, z: number) => S.ground(x, z) - S.y;
      const [a, b] = line.map(local);
      for (const [x, z] of [a, b]) { S.bar([x, foot(x, z) - .4, z], [x, foot(x, z) + 2, z], .06, 'dark'); }
      const P = (t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, foot(a[0], a[1]) * (1 - t) + foot(b[0], b[1]) * t + 1.92 - .35 * Math.sin(Math.PI * t), a[1] + (b[1] - a[1]) * t], turn = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
      for (let i = 0; i < 8; i++) S.bar(P(i / 8), P((i + 1) / 8), .012, 'cream', { sides: 3 });
      for (const [t, wide, long, tone] of [[.2, .7, .62, 'white'], [.36, .44, .8, 'teal'], [.5, .3, .34, 'rose'], [.62, .8, .55, 'yellow'], [.8, .5, .7, 'cloth']] as [number, number, number, string][]) { const p = P(t); S.box(p[0], p[1] - long, p[2], wide, long, .02, tone, { turn, solid: false }); }
      const [sx, sz] = local(swing), y = foot(sx, sz);
      for (const u of [-1.3, 1.3]) { for (const v of [-.9, .9]) S.bar([sx + u, y - .2, sz + v], [sx + u, y + 2.4, sz], .065, 'wood'); S.solid(sx + u, sz, .2, 1.5, y - .5, y + 1.6); }
      S.bar([sx - 1.45, y + 2.4, sz], [sx + 1.45, y + 2.4, sz], .075, 'wood');
      if (S.draws) {
        const frame = new THREE.Group();
        frame.position.copy(S.at(sx, y + 2.4, sz));
        const length = 1.9;
        const ropes = [-.3, .3].map(x => {
          const rope = new THREE.Mesh(tint(new THREE.CylinderGeometry(.012, .012, length, 3), 'cream'), S.mats.plain);
          rope.position.set(x, -length / 2, 0);
          frame.add(rope);
          return rope;
        });
        const seat = new THREE.Mesh(tint(new THREE.BoxGeometry(.72, .05, .24), 'rose'), S.mats.plain);
        seat.position.y = -length;
        frame.add(seat);
        // The forest shadow map is baked at rest.
        frame.children.forEach(part => part.userData.noShadow = true);
        this.scene.add(frame);
        this.level.updateYardSwing = yardSwing(frame, ropes, seat, length);
      }
      const [rx, rz] = local(ring), q = foot(rx, rz), rand = QA.seeded(ring[0], ring[1]);
      for (let i = 0; i < 9; i++) { const t = i / 9 * 6.283; if (S.draws) this.boulder(at[0] + rx + Math.cos(t) * .75, S.y + q + .05, at[1] + rz + Math.sin(t) * .75, .2, rand); }
      S.round(rx, q - .05, rz, .6, .08, 'night', { sides: 9 }); S.solid(rx, rz, 1.6, 1.6, q - .4, q + .3);
      for (const t of [.4, 2.3, 4.4]) { const x = rx + Math.cos(t) * 2.1, z = rz + Math.sin(t) * 2.1, g = foot(x, z); S.round(x, g - .2, z, .27, .62, 'dark', { sides: 9 }); S.round(x, g + .42, z, .25, .02, 'pine', { sides: 9 }); S.solid(x, z, .5, .5, g - .5, g + .44); }
    },

    // ------------------------------------------------------- RANGER STATION
    rangerStation(this: SiteBuildCtx, spec: SiteSpec) {
      const S = this.site(spec), H = 3, wall = { tone: 'red', trim: 'cream' }, inside = { tone: 'pine', trim: 'dark', thick: .12 };
      // The long house: front office, records, bunk room. x runs from -9 to 9, and the front is at z 3.5.
      S.deck(0, 0, 18, 7);
      S.wall([-9, 3.5], [9, 3.5], H, { ...wall, openings: [[1.5, 1.3, .9, 2, 'window'], [4, 1.5, 0, 2.25, 'door'], [6.6, 1.3, .9, 2, 'window'], [9.7, 1.3, .9, 2, 'window'], [12.9, 1.1, .9, 2, 'window'], [15, 1.4, 0, 2.2, 'door'], [17, 1.1, .9, 2, 'window']] });
      S.wall([9, 3.5], [9, -3.5], H, { ...wall, openings: [[3.5, 1.3, .9, 2, 'window']] });
      S.wall([9, -3.5], [-9, -3.5], H, { ...wall, openings: [[2.5, 1.2, .9, 2, 'window'], [8.5, 1.2, .9, 2, 'window'], [14.5, 1.3, .9, 2, 'window']] });
      S.wall([-9, -3.5], [-9, 3.5], H, { ...wall, openings: [[2.2, 1.4, 0, 2.2, 'door']] });
      S.wall([-1.6, 3.5], [-1.6, -3.5], H, { ...inside, openings: [[4.6, 1.4, 0, 2.2, 'door']] });
      S.wall([3, 3.5], [3, -3.5], H, { ...inside, openings: [[1.8, 1.3, 0, 2.2, 'door']] });
      const ridge = S.roof(0, 0, 18, 7, H, .52, { tone: 'slate', wall: 'red', over: .7 });
      for (let x = -8; x <= 8; x += 2) { S.box(x, H - .12, 0, .14, .16, 7, 'dark'); S.box(x, H, 0, .1, 1.75, .1, 'dark'); }
      S.chimney(-5.2, -2.9, ridge + .8, { from: 0, w: 1.3, d: .9 }); S.solid(-5.2, -2.7, 1.5, 1.2, 0, H); S.box(-5.2, .12, -2.42, .75, .75, .06, 'night'); S.box(-5.2, 1.3, -2.35, 1.6, .1, .3, 'dark');

      // The wing at the west end is the store and the radio room, with a deck that looks out at the lake.
      const wx = -12.1;
      S.deck(wx, -2.5, 6.2, 9);
      S.wall([-9, 2], [-15.2, 2], H, { ...wall, openings: [[3.1, 1.3, .9, 2, 'window']] }); S.wall([-15.2, 2], [-15.2, -7], H, { ...wall, openings: [[2.4, 1.4, 0, 2.2, 'door'], [6, 1.6, .9, 2, 'window']] });
      S.wall([-15.2, -7], [-9, -7], H, { ...wall, openings: [[3.1, 1.3, .9, 2, 'window']] }); S.wall([-9, -7], [-9, -3.5], H, wall);
      S.roof(wx, -2.5, 9, 6.2, H, .58, { tone: 'slate', wall: 'red', over: .6, along: 'z' });
      S.porch(-2.5, 4.7, 13, 2.4, { h: 2.9, posts: 6, gap: 2.2, gapAt: -5, tone: 'slate' }); S.steps(-5, 5.9, [0, 1], 2.2);
      S.deck(6, 4.3, 4, 1.6); S.steps(6, 5.1, [0, 1], 2); S.box(6, 2.5, 4.5, 4.4, .1, 2.3, 'slate', { mat: 'shingles', tilt: .2 });
      for (const u of [4.15, 7.85]) { S.box(u, 0, 5, .14, 2.3, .14, 'dark'); }
      // The lake deck, open on its long side.
      S.deck(-16.6, -2.5, 2.8, 7); for (const v of [-5.9, .9]) { S.box(-17.9, 0, v, .14, 2.3, .14, 'dark'); }
      S.box(-16.7, 2.38, -2.5, 3.2, .1, 7.6, 'slate', { mat: 'shingles', roll: .16 });
      for (const up of [.45, .88]) S.box(-17.9, up, -2.5, .07, .07, 6.8, 'dark'); S.solid(-17.9, -2.5, .12, 6.8, 0, .9); S.steps(-16.6, 1, [0, 1], 1.8);
      S.chair(-16.9, -1.2, -Math.PI / 2 + .2, 'wood'); S.chair(-16.9, -3.1, -Math.PI / 2 - .15, 'wood'); S.round(-17, 0, -2.15, .2, .46, 'wood');

      // Front office: a counter, the map of the district and a desk nobody has cleared.
      S.table(-3.3, 1.2, 3, .7, { h: 1.02, tone: 'pine' }); S.box(-3.3, .1, 1.2, 2.9, .85, .06, 'wood');
      S.table(-7.6, .2, .8, 1.7, { tone: 'wood' }); S.chair(-6.9, .2, Math.PI / 2 + Math.PI, 'dark'); S.round(-7.7, .76, .75, .05, .11, 'teal', { sides: 9 }); S.box(-7.65, .76, -.25, .34, .18, .3, 'night', { turn: .1 });
      S.bar([-7.85, .76, -.55], [-7.85, 1.12, -.5], .015, 'iron'); S.round(-7.75, 1.1, -.48, .1, .1, 'green', { top: .05 });
      S.picture('district', -8.88, 1, 1.9, 1.5, 1.1, Math.PI / 2, 'wood');
      S.box(-3.2, 1.02, 1.2, .5, .03, .36, 'cloth', { turn: -.1 }); S.round(-2.2, 1.02, 1.2, .07, .13, 'yellow', { sides: 8 }); S.paper('bear', -4.2, 1.03, 1.25, .2, .26, { turn: .25, read: [-4.2, 0, 2.1] });
      for (let i = 0; i < 5; i++) { S.box(-8.2 + i * .42, 1.72, 3.38, .06, .12, .12, 'dark'); if (i !== 2) S.box(-8.2 + i * .42, .85, 3.3, .32, .9, .12, ['green', 'khaki', 'yellow', 'green', 'cloth'][i]); }
      S.picture('crew', -3.9, 1.35, -3.38, .78, .54, 0); S.picture('split', -2.75, 1.32, -3.38, .78, .54, 0); S.picture('before', -6.9, 1.4, -3.38, .72, .5, 0);
      (this.level.finds ??= {}).district = { position: S.at(-7.9, 0, 2.1), reach: 1.3, sheet: S.at(-8.9, 1.6, 1.9) };
      for (const [id, x] of [['crew', -3.9], ['split', -2.75], ['before', -6.9]] as [string, number][]) (this.level.finds ??= {})[id] = { position: S.at(x, 0, -2.5), reach: 1.25, sheet: S.at(x, 1.5, -3.3) };
      // Records.
      S.shelves(1.2, -3.15, 3.1, 2.2, 0, files, { rows: 5 }); S.shelves(-1.3, 2.2, 2.2, 2.2, Math.PI / 2, books, { rows: 5 });
      for (const z of [-2.7, -2.1, -1.5]) { S.box(2.66, 0, z, .5, 1.35, .56, 'slate'); for (const y of [.15, .58, 1]) S.box(2.4, y + .14, z, .03, .04, .2, 'cream'); } S.solid(2.66, -2.1, .5, 1.8, 0, 1.35);
      S.table(.7, .3, 1.9, 1, { tone: 'wood' }); S.chair(.6, -.55, 0); S.paper('survey', .25, .77, .3, .5, .34, { turn: .08, read: [.2, 0, 1.2], reach: 1.6 }); S.paper('ledger', 1.15, .78, .25, .34, .44, { turn: -.16, tone: 'cloth', read: [1.3, 0, 1.2], reach: 1.5 });
      S.box(1.15, .79, .25, .3, .02, .4, 'paper', { turn: -.16 }); S.round(.72, .76, .62, .05, .1, 'cream', { sides: 8 });
      // Bunk room.
      S.bunk(8.45, -2.4, 0, { blanket: 'green' }); S.bunk(8.45, 2.2, 0, { blanket: 'cloth' }); S.bunk(4.2, -2.4, 0, { blanket: 'khaki' });
      S.stove(6.2, -2.7, 4.2); S.table(6.3, .1, 1.3, .9, { tone: 'pine', turn: .06 }); S.chair(5.5, .2, Math.PI / 2); S.chair(7.1, 0, -Math.PI / 2);
      for (let i = 0; i < 5; i++) S.box(6.05 + .16 * i, .77, .05 + .1 * Math.sin(i * 3), .09, .008, .13, i % 2 ? 'cream' : 'rose', { turn: i * .7 });
      // Store and radio room.
      S.shelves(-10, -6.65, 1.9, 2.2, 0, stores); S.shelves(-12.2, -6.65, 2.2, 2.2, 0, stores); S.table(-9.5, -5.2, .7, 1.6, { tone: 'wood' });
      S.box(-9.35, .76, -5.3, .4, .42, .8, 'iron'); S.round(-9.56, .9, -5.1, .07, .03, 'yellow', { tilt: 0, roll: Math.PI / 2 }); S.bar([-9.4, 1.18, -5.6], [-9.4, 2.4, -5.6], .012, 'iron', { sides: 4 });
      const tools = [-14.3, -13.6, -12.9, -11.2, -10.5, -9.9];
      for (const [i, x] of tools.entries()) { S.bar([x, .5, 1.86], [x + .05, 2, 1.84], .028, 'pine'); S.box(x + .05, i % 2 ? .35 : 1.85, 1.84, i % 3 ? .34 : .16, i % 2 ? .3 : .12, .05, 'iron'); }
      S.crate(-14.5, -6.3, .8); S.crate(-14.4, -6.3, .55, { y: .63, turn: .3, solid: false }); S.round(-11, 0, .9, .3, .9, 'green', { sides: 12 });

      // The board by the steps, with the list of trails on it.
      const bx = -8.3, g = S.ground(bx, 7.4) - S.y;
      for (const u of [-.75, .75]) { S.bar([bx + u, g - .4, 7.4], [bx + u, g + 2, 7.4], .07, 'dark'); }
      S.box(bx, g + .85, 7.4, 1.6, 1.02, .08, 'green'); S.box(bx, g + 2, 7.4, 2, .1, .5, 'slate'); S.paper('trails', bx - .32, g + .95, 7.46, .62, .8, { flat: false, read: [bx - .2, g, 8.3], reach: 1.9 }); S.box(bx + .42, g + 1.2, 7.46, .5, .4, .02, 'cream');
      this.sign(S.at(-5, 0, 6.3), 'Ranger Station', S.yaw, { hang: S.at(-5, 2.56, 6.5) });
      // Yard: logs on trestles, blanks for signs, the pole and its flag.
      for (const [x, z, n] of [[3.4, 9, 2], [-.6, 10.4, 1]]) { const y = S.ground(x, z) - S.y; for (const u of [-1, 1]) for (const v of [-.35, .35]) S.bar([x + u, y - .1, z + v], [x + u, y + .8, z - v], .05, 'dark'); for (let i = 0; i < n; i++) S.bar([x - 1.9, y + .84, z - .15 + i * .3], [x + 1.9, y + .84, z - .15 + i * .3], .15, i ? 'wood' : 'pine', { sides: 9 }); S.solid(x, z, 3.4, .7, y - .4, y + 1); }
      { const x = -1.2, z = 7.3, y = S.ground(x, z) - S.y; for (let i = 0; i < 6; i++) S.box(x + .03 * (i % 2), y + .07 * i, z, 1.5, .05, .34, i % 2 ? 'pine' : 'wood', { turn: .1 * (i % 3) }); S.box(x + .4, y + .42, z, .9, .05, .3, 'green', { turn: .5 }); S.solid(x, z, 1.5, .5, y - .3, y + .42); }
      {
        const x = -11.5, z = 6.5, y = S.ground(x, z) - S.y;
        S.bar([x, y - .4, z], [x, y + 7, z], .07, 'cream', { to: .04 });
        if (S.draws) {
          const flag = stationFlag();
          flag.position.copy(S.at(x, y + 6.8, z));
          flag.rotation.y = S.yaw + .15;
          this.scene.add(flag);
        }
      }
      S.woodpile(10.1, -1.5, 3.4, 1.4, Math.PI / 2);
      return S;
    },

    toolShed(this: SiteBuildCtx, spec: SiteSpec) {
      const S = this.site(spec), { w, d } = S, H = 2.3, f = d / 2, e = w / 2, wall = { tone: 'grey', trim: 'dark' };
      S.deck(0, 0, w, d, { tone: 'grey' }); S.wall([-e, f], [e, f], H, { ...wall, openings: [[w / 2, 2.1, 0, 2.05, 'door']] }); S.wall([e, f], [e, -f], H, wall); S.wall([e, -f], [-e, -f], H, wall); S.wall([-e, -f], [-e, f], H, wall);
      S.roof(0, 0, w, d, H, .5, { tone: 'rust', wall: 'grey' }); S.steps(0, f, [0, 1], 2.1);
      S.table(-.9, -f + .5, 2.4, .7, { tone: 'wood' }); S.bar([-1.6, .8, -f + .6], [-.3, .84, -f + .5], .02, 'iron'); S.box(.05, .76, -f + .5, .25, .2, .18, 'iron');
      for (let i = 0; i < 5; i++) S.bar([-e + .25 + i * .2, 0, -f + .2], [-e + .2 + i * .2, 1.7, -f + .1], .025, i % 2 ? 'pine' : 'wood');
      S.round(e - .5, 0, -.9, .3, .6, 'yellow', { sides: 10 }); S.round(e - .5, 0, -.1, .28, .5, 'rust', { sides: 10 }); S.solid(e - .5, -.5, .6, 1.4, 0, .6); S.bar([.9, 1.2, -f + .12], [2, 1.2, -f + .12], .03, 'iron'); S.box(1.45, 1.05, -f + .13, 1, .16, .02, 'iron');
      // Fuel stands outside under its own roof.
      const x = e + 1.3, y = S.ground(x, 0) - S.y; for (const v of [-.75, 0, .75]) { S.round(x, y - .05, v, .31, .9, v ? 'cloth' : 'teal', { sides: 12 }); } for (const u of [-.6, .6]) for (const v of [-1.2, 1.2]) S.bar([x + u, y - .3, v], [x + u, y + 1.75 - u * .2, v], .05, 'dark');
      S.box(x, y + 1.75, 0, 1.7, .07, 2.9, 'rust', { roll: -.16 }); S.solid(x, 0, 1.2, 2.3, y - .4, y + 1.4);
      return S;
    },

    // ----------------------------------------------------- THE OTHER STATION
    // One room and a lean-to. The back half of the roof has come down and the wood is coming up through the floor.
    forgottenStation(this: SiteBuildCtx, spec: SiteSpec) {
      const S = this.site(spec), { w, d } = S, H = 2.5, f = d / 2, e = w / 2, moss = .62, wall = { tone: 'old', trim: 0x6a6258, moss };
      S.deck(0, 0, w, d, { tone: 'old', moss: .4 });
      S.wall([-e, f], [e, f], H, { ...wall, openings: [[w / 2 + .6, 1.35, 0, 2.1, 'door'], [1.5, 1.1, .9, 1.9, 'window']] });
      S.wall([e, f], [e, -f], H, { ...wall, openings: [[2.4, 1.2, .9, 1.9, 'window']] }); S.wall([e, -f], [-e, -f], 1.6, { ...wall, upto: 4.3 }); S.wall([-e, -f], [-e, f], H, { ...wall, openings: [[3.4, 1.3, 0, 2.1, 'door']] });
      S.roof(0, 0, w, d, H, .64, { tone: 0x59615a, wall: 'old', moss: .85, sides: [1], over: .6 });
      const top = H + d / 2 * Math.tan(.64);
      S.bar([-e - .4, top - .05, 0], [e + .5, top - .05, 0], .1, 'old', { moss }); for (let x = -e + .3; x < e; x += 1.05) { const gone = x > -.6 && x < 1.5; S.bar([x, top - .06, 0], gone ? [x + .3, .1, -f + 1.3] : [x, H - .5, -f - .3], .06, 'old', { moss }); }
      S.box(.5, .32, -f + 1.25, 3.3, .1, 2.2, 0x59615a, { mat: 'shingles', moss: .9, tilt: -.42, turn: .12 }); S.solid(.5, -f + .95, 3, 1.2, 0, 1.2);
      // Lean-to, open at the front, where the crates were kept dry.
      const lx = -e - 1.5; S.deck(lx, .3, 3, d - .8, { tone: 'old', moss: .5 }); S.wall([lx - 1.5, -f + .7], [lx - 1.5, f - .1], 1.9, wall); S.wall([-e, -f + .7], [lx - 1.5, -f + .7], 1.9, wall);
      S.bar([lx - 1.4, 0, f - .15], [lx - 1.4, 1.95, f - .15], .08, 'old', { moss }); S.box(lx - .1, 2, .2, 3.4, .1, d, 0x59615a, { mat: 'shingles', moss: .9, roll: .2 });
      S.crate(lx - .6, -.9, 1, { tone: 'old', moss: .3 }); S.crate(lx + .55, -1, .9, { tone: 'old', turn: .2, moss: .3 }); S.crate(lx - .5, -.9, .8, { y: .78, tone: 'old', turn: -.15, moss: .4, solid: false });
      S.paper('slip', lx + .55, .71, -1, .2, .15, { turn: .5, read: [lx + .5, 0, .1], reach: 1.5 });
      S.steps(.6, f, [0, 1], 1.7, 'old'); S.steps(lx, f - .1, [0, 1], 2, 'old');
      // The desk has kept its papers, under the half of the roof that held.
      S.table(-1.9, 1.2, 1.7, .8, { tone: 'old' }); S.chair(-1.9, .4, 0, 'old'); S.paper('logbook', -2.3, .77, 1.15, .32, .42, { turn: .15, tone: 'paper', read: [-2.2, 0, .3], reach: 1.35 }); S.paper('weather', -1.55, .77, 1.2, .3, .4, { turn: -.2, read: [-1.3, 0, .3], reach: 1.2 });
      S.round(-1.2, .76, 1.4, .05, .1, 'cream', { sides: 8 }); S.stove(e - .6, .55, 2.4, { rusted: true }); S.shelves(-e + .28, -.9, 1.5, 1.8, Math.PI / 2, few, { rows: 4, tone: 'old', moss: .2 });
      S.bunk(e - .55, 1.55, 0, { bare: true, high: 1, moss: .3 });
      S.picture('rangers', .35 - 1.0, 1.35, f - .11, .62, .44, Math.PI, 'old'); (this.level.finds ??= {}).rangers = { position: S.at(-.55, 0, f - .8), reach: 1.25, sheet: S.at(-.65, 1.5, f - .2) };
      const rand = QA.seeded(spec.at[0], spec.at[1]);
      // A mast on the corner, and what is left of its wire.
      const my = S.ground(e + .9, f - .8) - S.y; S.bar([e + .9, my - .5, f - .8], [e + 1.2, my + 6.4, f - 1], .09, 'old', { to: .05, moss: .4 }); S.bar([e + 1.18, my + 6.1, f - 1.5], [e + 1.18, my + 6.1, f - .5], .03, 'rust'); S.bar([e + 1.18, my + 6, f - 1], [e + .1, top, 0], .012, 'iron', { sides: 3 });
      for (let i = 0; i < 9; i++) { const a = rand() * 6.28, r = 4.6 + rand() * 1.6, p: [number, number] = [Math.cos(a) * r, Math.sin(a) * r * .8], y = S.ground(p[0], p[1]) - S.y; if (p[1] < 2) S.box(p[0], y - .03, p[1], .2, .05, 1 + rand(), 'old', { turn: rand() * 3, moss: .7 }); }
      return S;
    },

    // A painted board with a name on it: on two posts, or hung where it is told to.
    sign(this: SiteBuildCtx, at: THREE.Vector3, text: string, yaw: number, { hang }: { hang?: THREE.Vector3 } = {}) {
      if (!this.world.textures) return;
      const canvas = document.createElement('canvas'), wide = Math.max(1.6, text.length * .155); canvas.width = Math.round(wide * 260); canvas.height = 104;
      const ctx = window.QuietAscent.canvas2D(canvas), W = canvas.width, rand = QA.seeded(text.length, W);
      ctx.fillStyle = '#4b3324'; ctx.fillRect(0, 0, W, 104);
      for (let i = 0; i < 60; i++) { ctx.fillStyle = i % 2 ? '#ffdc9416' : '#2a170c2c'; ctx.fillRect(0, rand() * 104, W, 1 + rand() * 2); }
      ctx.strokeStyle = '#f0dfb4'; ctx.lineWidth = 3; ctx.strokeRect(8, 8, W - 16, 88);
      ctx.fillStyle = '#f4e6c0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 56px "Arial Narrow", sans-serif'; ctx.fillText(text.toUpperCase(), W / 2, 55, W - 40);
      const map = new THREE.CanvasTexture(canvas); map.encoding = THREE.sRGBEncoding; map.anisotropy = 4;
      const board = new THREE.Mesh(new THREE.BoxGeometry(wide, .4, .06), new THREE.MeshStandardMaterial({ map, roughness: .95, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: .4 }));
      board.position.copy(hang || at); if (!hang) board.position.y += 1.5; board.rotation.y = yaw; this.scene.add(board);
    },

    buildHomes(this: SiteBuildCtx) {
      const { homes } = this.plan;
      if (!homes) return;
      this.level.sites = {};
      for (const spec of homes.list) this.level.sites[spec.id] = this[spec.make](spec);
      this.cabinYard(homes.yard);
      this.powerLine(homes.poles);
    },
  });

  return Object.assign(Site, { tint });
}
window.QuietAscent.Site = createBuildingsModule(window.QuietAscent);

// The rock that splits the ridge, and the old way through the ravine behind it. Ledges, the
// broken trunk and the gap in it all take their sizes from the ground and from how Ada moves.
function createRavineModule(QA: Window['QuietAscent']) {
  const V = THREE.Vector3, MU = THREE.MathUtils, { Builder } = QA.Features;

  // The widest break an ordinary run and jump can cross to something she can grab, and the
  // widest a long jump can. A gap half way between needs the long one and leaves it some room.
  const reach = (speed: number, up: number, late: number) => {
    const { rise, fall, coyote } = QA.Moves, high = up * up / (2 * rise), grab = 1.18, arms = .62 + .34;
    return speed * (up / rise + Math.sqrt(2 * (high + grab) / fall) + late * coyote) + arms;
  };
  const LONG_GAP = (reach(QA.Moves.run, QA.Moves.jump, 1) + reach(QA.Moves.longRun, QA.Moves.longJump, 0)) / 2;

  interface LedgeWaySpec { gorge: string; side: [number, number]; from: [number, number]; to: [number, number]; low?: number; high: number; cedar?: boolean }
  interface BrokenSpanSpec { gorge: string; at: [number, number]; turn: number; rise: number; r: number; near: [number, number] }
  interface SplitBoulderSpec { at: [number, number]; toward: [number, number]; gap: number; size: [number, number, number] }
  interface RavineBuilderCtx {
    graph: { gorge: Record<string, { nearest(x: number, z: number): { s: number; side: number; v(i: number): number }; at(s: number): { x: number; y: number; z: number; tx: number; tz: number; w: number } }> };
    level: {
      ledgeWays?: THREE.Vector3[][];
      brokenSpan?: { top: number; near: THREE.Vector3[] | null; far: THREE.Vector3[] | null; gap: number; steps?: THREE.Vector3[] };
      splitRock?: { top: number; yaw: number; deadfall?: THREE.Object3D[] };
      cameraOccluders: THREE.Object3D[];
    };
    builder: {
      mountSpan(buildFn: () => THREE.Object3D, spec: Record<string, unknown>): unknown;
      registry: { register(entry: Record<string, unknown>): void };
      masses: THREE.Object3D[];
    };
    plan: { splitRock?: SplitBoulderSpec; ledges?: LedgeWaySpec[]; spanner?: BrokenSpanSpec };
    bark: THREE.Material;
    wood: THREE.Material;
    stone: THREE.Material;
    ground(x: number, z: number): number;
    block(x: number, z: number, y: number, w: number, d: number, yaw: number): unknown;
    limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, mat: THREE.Material, sides?: number, solid?: boolean): THREE.Object3D;
    add<T extends THREE.Object3D>(obj: T): T;
    splitBoulder(spec: SplitBoulderSpec): void;
    ledgeWay(spec: LedgeWaySpec): void;
    brokenSpan(spec: BrokenSpanSpec): void;
  }

  Object.assign(Builder.prototype, {
    // Blocks up the wall of a gorge, each standing out of it at its own height. None asks for more than a jump.
    ledgeWay(this: RavineBuilderCtx, { gorge, side, from, to, low = 0, high, cedar }: LedgeWaySpec) {
      const line = this.graph.gorge[gorge], a = line.nearest(from[0], from[1]), b = line.nearest(to[0], to[1]), way = line.nearest(side[0], side[1]).side;
      const base = a.v(2) + low, count = Math.ceil((high - base) / (QA.Moves.jumpHeight * .69)), steps: THREE.Vector3[] = [];
      for (let i = 1; i <= count; i++) {
        const s = MU.lerp(a.s, b.s, i / count), p = line.at(s), y = MU.lerp(base, high, i / count);
        const place = (d: number): [number, number] => [p.x - p.tz * d * way, p.z + p.tx * d * way];
        let d = p.w;
        while (d < p.w + 28) { const [px, pz] = place(d); if (this.ground(px, pz) >= y - .1) break; d += .2; }
        const [x, z] = place(d - (i === count ? 0 : .55)), yaw = Math.atan2(p.tx, p.tz);
        this.block(x, z, y, 1.45, 1.3, yaw);
        steps.push(new V(x, y, z));
      }
      (this.level.ledgeWays ??= []).push(steps);
      // Roots run down the wall beside the steps and grip them. They are part of the footing, not in the way of it.
      const rand = seeded(from[0], from[1]);
      for (let k = 0; k < (cedar ? 3 : 1); k++) for (let i = steps.length - 1; i > 0; i--) {
        const grip = (q: THREE.Vector3) => q.clone().add(new V((rand() - .5) * 1.1, .05 + .16 * k, (rand() - .5) * 1.1));
        const u = grip(steps[i]), v = grip(steps[i - 1]), mid = u.clone().lerp(v, .5); mid.y = Math.max(mid.y, this.ground(mid.x, mid.z) + .1);
        const thick = (cedar ? .24 : .12) * (.5 + .5 * i / steps.length) * (1 - .22 * k);
        this.limb(u, mid, thick, thick * .9, this.bark, 7, false); this.limb(mid, v, thick * .9, thick * .8, this.bark, 7, false);
      }
    },

    // A giant down across the stream, with its middle gone. Boulders lead up on to the near half.
    brokenSpan(this: RavineBuilderCtx, { gorge, at, turn, rise, r, near }: BrokenSpanSpec) {
      const line = this.graph.gorge[gorge], n = line.nearest(at[0], at[1]), p = line.at(n.s), top = p.y + rise;
      const c = Math.cos(turn), s = Math.sin(turn), hand = line.nearest(near[0], near[1]).side, dx = -hand * p.tz * c + p.tx * s, dz = hand * p.tx * c + p.tz * s, yaw = Math.atan2(dx, dz);
      const end = (way: number) => { let d = 2; while (d < 34 && this.ground(p.x + dx * d * way, p.z + dz * d * way) < top - .9) d += .25; return d; };
      const middle = (end(1) - end(-1)) / 2, X = (d: number) => p.x + dx * (middle + d), Z = (d: number) => p.z + dz * (middle + d), half = LONG_GAP / 2;
      const span: { top: number; near: THREE.Vector3[] | null; far: THREE.Vector3[] | null; gap: number; steps?: THREE.Vector3[] } = this.level.brokenSpan = { top, near: null, far: null, gap: LONG_GAP };
      for (const way of [1, -1]) {
        const far = Math.abs(end(way) - middle * way) + 3.5, count = Math.round((far - half) / .95), step = (far - half) / count;
        for (let i = 0; i < count; i++) {
          const d = way * (half + (i + .5) * step);
          this.builder.mountSpan(() => new THREE.Group(), { x: X(d), z: Z(d), topY: top, width: r * 1.5, depth: step + .1, deckHeight: r * 1.9, rotY: yaw, surface: 'wood' });
        }
        span[way > 0 ? 'near' : 'far'] = [half, far].map(d => new V(X(way * d), top, Z(way * d)));
        const a = new V(X(way * half), top - r * .97, Z(way * half)), b = new V(X(way * (far + 3)), top - r * 1.05, Z(way * (far + 3)));
        this.level.cameraOccluders.push(this.limb(b, a, r * 1.08, r, this.bark, 18));
        // Torn wood round the break, longest underneath where it gave way last.
        const rand = seeded(a.x, a.z), axis = a.clone().sub(b).normalize(), across = new V(Math.cos(yaw), 0, -Math.sin(yaw));
        for (let i = 0; i < 26; i++) {
          const t = i / 26 * Math.PI * 2, out = across.clone().multiplyScalar(Math.cos(t)).add(new V(0, Math.sin(t), 0)), k = i % 2 ? .55 : .86;
          const root = a.clone().addScaledVector(out, r * k).addScaledVector(axis, -.5), long = .7 + rand() * (.7 + .9 * Math.max(0, -Math.sin(t)));
          this.limb(root, root.clone().addScaledVector(axis, long).addScaledVector(out, -.15), r * .2, .02, i % 3 ? this.wood : this.bark, 4);
        }
        for (let i = 0; i < 5; i++) {
          const d = way * (half + 1 + rand() * (far - half)), q = new V(X(d), top - r, Z(d)), lean = i % 2 ? 1 : -1;
          this.limb(q.clone().addScaledVector(across, lean * r * .7), q.clone().addScaledVector(across, lean * (r + .5 + rand())).add(new V(0, rand() - .3, 0)), .2, .05, this.bark, 6);
        }
      }
      // Boulders by the near half make the climb. They stand upstream of it.
      const up = Math.sign(-(dz * p.tx - dx * p.tz)) || 1, sx = dz * up, sz = -dx * up;
      span.steps = [[half - .6, r + 6.2, .25], [half + .3, r + 3.9, .5], [half + 1.6, r + 1.35, .76]].map(([d, off, k]) => {
        const x = X(d) + sx * off, z = Z(d) + sz * off, y = MU.lerp(p.y, top, k);
        this.block(x, z, y, 1.35, 1.35, yaw + .3);
        return new V(x, y, z);
      });
    },

    // A boulder the size of a house, split by frost. The way through is the crack.
    splitBoulder(this: RavineBuilderCtx, { at: [x, z], toward, gap, size: [wide, high, long] }: SplitBoulderSpec) {
      const fx = toward[0] - x, fz = toward[1] - z, len = Math.hypot(fx, fz), f: [number, number] = [fx / len, fz / len], r = [f[1], -f[0]], yaw = Math.atan2(f[0], f[1]);
      const foot = this.ground(x, z) - 1.6, tall = high + 1.6, { noise } = QA.Terrain;
      const P = (across: number, y: number, along: number) => new V(x + r[0] * across + f[0] * along, foot + y, z + r[1] * across + f[1] * along);
      const deadfall: THREE.Object3D[] = [];
      this.level.splitRock = { top: foot + tall, yaw, deadfall };
      for (const side of [-1, 1]) {
        const mid = P(side * (gap / 2 + wide * .42), 0, 0);
        this.builder.registry.register({ layer: 'structure', type: 'box', cx: mid.x, cz: mid.z, halfW: wide * .42, halfD: long * .8, rotY: yaw, minY: foot - 3, maxY: foot + tall, solid: true });
        const g = new THREE.SphereGeometry(1, 30, 20), p = g.attributes.position as THREE.BufferAttribute, round = (v: number) => Math.sign(v) * Math.abs(v) ** .62;
        for (let i = 0; i < p.count; i++) {
          const [a, b, c] = [p.getX(i), p.getY(i), p.getZ(i)].map(round), k = 1 + .09 * noise(a * 2.3 + side * 7, b * 2.1 + c * 1.9) + .035 * noise(a * 7 + b * 5, c * 7 + side * 3);
          let out = wide * (a * k + .55) / 1.55; // Everything short of the crack is cut off flat.
          if (out < 0) out = .1 * noise(b * 3, c * 3 + 9);
          const q = P(side * (gap / 2 + out + (1 - b) * .05), tall * (.5 + .5 * b * k) * (side > 0 ? 1 : .9), c * k * long);
          p.setXYZ(i, q.x, q.y, q.z);
        }
        if (side < 0 && g.index) for (let i = 0; i < g.index.count; i += 3) { const a = g.index.getX(i); g.index.setX(i, g.index.getX(i + 1)); g.index.setX(i + 1, a); }
        g.computeVertexNormals();
        const mesh = this.add(new THREE.Mesh(g, this.stone));
        this.level.cameraOccluders.push(mesh);
        this.builder.masses.push(mesh);
      }
      // The cedar sits over the crack and sends its roots down both sides of the rock.
      const rand = seeded(x, z), over = (side: number, t: number, along: number) => P(side * (gap / 2 + wide * (Math.cos(t) ** .62 + .55) / 1.55 + .05), tall * (.5 + .5 * Math.sin(t) ** .62) * (side > 0 ? 1 : .9) + .06, along);
      for (let i = 0; i < 16; i++) {
        const side = i % 2 ? 1 : -1, lean = (rand() - .5) * long * 1.3, far = .1 + rand() * .7, thick = .2 + rand() * .22;
        let from = P(0, tall + .4, lean * .12);
        for (let k = 1; k <= 7; k++) {
          const t = MU.lerp(1.5, far, k / 7), to = over(side, t, lean * (k / 7) ** .7 + .3 * Math.sin(k * 1.7 + i));
          this.limb(from, to, thick * (1.1 - k * .12), thick * (1.1 - (k + 1) * .12), this.bark, 7);
          from = to;
        }
      }
      for (let i = 0; i < 7; i++) { // Into the crack itself, out of reach.
        const along = (rand() - .5) * long, a = P(0, tall + .2, along * .2), b = P((rand() - .5) * gap * .8, tall * (.45 + rand() * .3), along);
        this.limb(a, a.clone().lerp(b, .5), .2, .15, this.bark, 6); this.limb(a.clone().lerp(b, .5), b, .15, .04, this.bark, 6);
      }
      // Dead branches have come down across the front. None is big enough to stop anyone.
      for (let i = 0; i < 16; i++) {
        const along = (i % 2 ? 1 : -1) * long * (.55 + rand() * .5), a = P((rand() - .5) * 3, 0, along), b = P((rand() - .5) * 3, 0, along + (rand() - .5) * 2);
        a.y = this.ground(a.x, a.z) + rand() * .9; b.y = this.ground(b.x, b.z) + rand() * 1.5;
        deadfall.push(this.limb(a, b, .06, .02, this.bark, 5, false));
      }
      // Just past the gap: rotten timber trail steps and a leaning blank signpost, confirming the old way through.
      for (let i = 0; i < 4; i++) {
        const along = long + 1.2 + i * 1.45, half = 1.05 + (i % 2) * .12, tilt = (rand() - .5) * .18;
        const left = P(-half, 0, along + tilt), right = P(half, 0, along - tilt);
        left.y = this.ground(left.x, left.z) + .05; right.y = this.ground(right.x, right.z) + .05;
        this.limb(left, right, .11, .1, this.wood, 6, false);
        for (const end of [left, right]) {
          this.limb(new V(end.x, end.y - .18, end.z), new V(end.x, end.y + .2, end.z), .05, .045, this.bark, 5, false);
        }
      }
      const postBase = P(1.65, 0, long + 5.8);
      postBase.y = this.ground(postBase.x, postBase.z) - .2;
      const postTop = postBase.clone().add(new V(r[0] * .18 + f[0] * .12, 1.65, r[1] * .18 + f[1] * .12));
      this.limb(postBase, postTop, .075, .068, this.wood, 6, false);
      const armStart = postBase.clone().lerp(postTop, .82);
      const armEnd = armStart.clone().add(new V(f[0] * .75, -.08, f[1] * .75));
      this.limb(armStart, armEnd, .06, .04, this.wood, 5, false);
    },

    buildRavine(this: RavineBuilderCtx) {
      const { plan } = this;
      if (plan.splitRock) this.splitBoulder(plan.splitRock);
      for (const way of plan.ledges || []) this.ledgeWay(way);
      if (plan.spanner) this.brokenSpan(plan.spanner);
    },
  });

  const seeded = QA.seeded;
  return LONG_GAP;
}
window.QuietAscent.LONG_GAP = createRavineModule(window.QuietAscent);

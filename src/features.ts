// Natural and built features. Every one takes plan coordinates and reads its
// heights from the terrain, a trail or a water surface. None takes a guessed Y.
function createFeaturesModule(QA: Window['QuietAscent']) {
  const V = THREE.Vector3, MU = THREE.MathUtils;

  const seeded = QA.seeded;

  // The ground under a bench: at both ends and the middle, front and back. `yaw` is the way it faces.
  const SEAT_FALL = .2; // The most those may differ
  const seatHeights = (ground: (x: number, z: number) => number | null, x: number, z: number, yaw: number) => [-.9, 0, .9].flatMap(along => [-.25, .25].map(out =>
    ground(x + Math.cos(yaw) * along + Math.sin(yaw) * out, z - Math.sin(yaw) * along + Math.cos(yaw) * out) ?? 0));

  interface FeatureTrailLine {
    length: number;
    faint?: boolean;
    at(s: number): { x: number; y: number; z: number; tx: number; tz: number; w: number };
    nearest(x: number, z: number): { s: number; d: number; side: number; v(i: number): number } | null;
  }
  interface FeatureSpan {
    a: { x: number; z: number; y: number };
    b: { x: number; z: number; y: number };
    length: number;
    tx: number;
    tz: number;
    y: number;
    half: number;
    board?: number;
  }
  interface FeaturePlan {
    start: { x: number; z: number; name: string };
    camp: { x: number; z: number; name: string; seat: [number, number] };
    mountain: { x: number; z: number };
    overlook: { x: number; z: number; name: string; pitch: number; boom: number };
    benchLook: [number, number, number];
    tower: { x: number; y: number; z: number; height: number; shed: [number, number, number]; poles: [number, number, number?][] };
    bridge: { from: [number, number]; to: [number, number]; width: number; gaps: [number, number][] };
    falls: { lip: number; shelf: number; out: [number, number] };
    windfalls: { root: [number, number]; tip: [number, number]; r?: number; snapped?: boolean; duck?: boolean; hang?: number }[];
    washouts: [number, number, number][];
    crags: { at: [number, number]; yaw?: number; size?: number; rise?: number; steps?: number }[];
    creekStart: [number, number];
    creekRoute: [number, number, number, number, number?, number?][];
    camps: { id: number; name: string; at: [number, number]; tent: [number, number]; tentRot?: number; fire: [number, number]; spawn: [number, number]; look: [number, number, number] }[];
    seats?: { name: string; at?: [number, number]; corner?: [string, string]; look: [number, number, number]; pitch: number; boom: number }[];
    signs: ([number, number, string | null, string | null, number] | { at: [number, number]; ways: Record<string, string> })[];
    [key: string]: unknown;
  }
  interface FeatureLevel {
    world: typeof window.QuietAscent.MountainWorld.prototype;
    scene: THREE.Scene;
    builder: typeof window.QuietAscent.WorldBuilder.prototype;
    matWood: THREE.Material;
    matDarkWood: THREE.Material;
    matCliffRock: THREE.Material;
    matDarkRock: THREE.Material;
    matAmberGlow: THREE.Material;
    cameraOccluders: THREE.Object3D[];
    campsites: { id?: number; name?: string; pos?: THREE.Vector3; spawnPos?: THREE.Vector3; triggerRadius?: number; visited?: boolean; lookTarget?: THREE.Vector3 | null }[];
    interactables: Record<string, unknown>[];
    chimneySmoke: { mesh: THREE.Object3D; origin: THREE.Vector3; offset: number; plume?: boolean }[];
    beacon?: THREE.Mesh;
    waterfallMaterials: THREE.ShaderMaterial[];
    waterfallRipples: { mesh: THREE.Mesh; offset: number; minScale: number; maxScale: number }[];
    waterfallMist: { mesh: THREE.Mesh; origin: THREE.Vector3; offset: number; speed: number; rise: number; driftX: number; driftZ: number; baseScale: number }[];
    sites?: { station: { at(u: number, y: number, v: number): THREE.Vector3; yaw: number }; forgotten: { at(u: number, y: number, v: number): THREE.Vector3; yaw: number }; [key: string]: { at(u: number, y: number, v: number): THREE.Vector3; yaw: number } };
    pier?: { start: XZ; yaw: number };
    fallen?: { root: [number, number]; tip: [number, number]; r: number; mid: [number, number] }[];
    washoutBlocks?: { trail: FeatureTrailLine; s: number; x: number; z: number }[];
    creekLandings?: THREE.Vector3[];
    _addOutcrop(pos: THREE.Vector3, radius: number): unknown;
    _addGearShed(spec: { id: string; x: number; z: number; rotY: number }): void;
    _registerVirtualLight(pos: THREE.Vector3, color: number, intensity: number, dist: number): void;
    _addCampsiteFurnishings(cfg: { id: number; name: string; elevationLabel?: string; pos: THREE.Vector3; tentOffset?: XZ; tentRot?: number; tentMat?: THREE.Material; fireOffset: THREE.Vector3; spawnPos: THREE.Vector3; lookTarget?: THREE.Vector3; triggerRadius?: number; gate?: boolean }): void;
    _addBench(pos: THREE.Vector3, rotY: number): void;
    _addTrailFork(x: number, z: number, left: string | null, right: string | null, yaw: number): void;
  }

  class Builder {
    parts: THREE.Mesh[];
    level: FeatureLevel;
    plan: FeaturePlan;
    world: typeof window.QuietAscent.MountainWorld.prototype;
    graph: typeof window.QuietAscent.Basin.prototype;
    scene: THREE.Scene;
    builder: typeof window.QuietAscent.WorldBuilder.prototype;
    wood: THREE.Material;
    bark: THREE.Material;
    stone: THREE.Material;
    // Mixed in by ravine.ts, buildings.ts, lake.ts
    declare buildRavine: () => void;
    declare buildHomes: () => void;
    declare buildLake: () => void;

    constructor(level: FeatureLevel, plan: FeaturePlan) {
      this.parts = [];
      this.level = level;
      this.plan = plan;
      this.world = level.world;
      this.graph = level.world.graph;
      this.scene = level.scene;
      this.builder = level.builder;
      this.wood = this.world.timber || level.matWood;
      this.bark = this.world.barkMaterial || this.world.matBark;
      this.stone = this.world.stoneMaterial;
    }
    ground(x: number, z: number) { return this.graph.getGroundHeight(x, z) ?? 0; }
    at(x: number, z: number, lift = 0) { return new V(x, this.ground(x, z) + lift, z); }
    add(mesh: THREE.Mesh) {
      mesh.castShadow = mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.parts.push(mesh);
      return mesh;
    }

    // Twigs, rungs and stones never move, so draw them together by neighbourhood.
    // Camera occluders stay whole for their raycasts.
    merge() {
      if (!this.world.textures) return;
      const whole = new Set<THREE.Object3D>(this.level.cameraOccluders), groups = new Map<string, THREE.Mesh[]>();
      for (const mesh of this.parts) {
        if (whole.has(mesh)) continue;
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        const key = [mat.uuid, Math.floor(mesh.position.x / 48), Math.floor(mesh.position.z / 48)].join();
        let list = groups.get(key);
        if (!list) { list = []; groups.set(key, list); }
        list.push(mesh);
      }
      for (const meshes of groups.values()) {
        const hasColor = !!meshes[0].geometry.attributes.color;
        const prepared: THREE.BufferGeometry[] = [];
        let totalVerts = 0;
        for (const mesh of meshes) {
          mesh.updateMatrix();
          const g = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry).applyMatrix4(mesh.matrix);
          prepared.push(g);
          totalVerts += g.attributes.position.count;
          this.scene.remove(mesh);
        }
        const pos = new Float32Array(totalVerts * 3), nor = new Float32Array(totalVerts * 3), uv = new Float32Array(totalVerts * 2);
        const col = hasColor ? new Float32Array(totalVerts * 3) : null;
        let vOff = 0;
        for (const g of prepared) {
          const vc = g.attributes.position.count;
          pos.set(g.attributes.position.array as Float32Array, vOff * 3);
          nor.set(g.attributes.normal.array as Float32Array, vOff * 3);
          uv.set(g.attributes.uv.array as Float32Array, vOff * 2);
          if (col) col.set(g.attributes.color.array as Float32Array, vOff * 3);
          vOff += vc;
          g.dispose?.();
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        g.computeBoundingSphere?.();
        const merged = new THREE.Mesh(g, meshes[0].material);
        merged.matrixAutoUpdate = false;
        this.scene.add(merged);
      }
    }

    // A tapered round between two points. It stops Ada unless it is told not to, as does everything here.
    limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, material: THREE.Material, sides = 7, solid = true) {
      if (solid) this.world.solids.limb(a, b, r0, r1);
      const d = b.clone().sub(a);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, d.length(), sides), material);
      mesh.position.lerpVectors(a, b, .5);
      mesh.quaternion.setFromUnitVectors(new V(0, 1, 0), d.normalize());
      return this.add(mesh);
    }

    // ---------------------------------------------------------------- TIMBER
    // A tree thrown by wind. It lies wherever the ground supports it, so on a
    // slope it tilts, and over a hollow it leaves room to duck underneath.
    // A sign at a fork stands in the wedge between the two ways on, as near as it can be and off both treads, and
    // faces straight back down the middle of the fork, so each arrow leans the same way off its own trail.
    fork({ at: [x, z], ways }: { at: [number, number]; ways: Record<string, string> }): [number, number, string, string, number] {
      const { trails } = this.graph, along = (id: string, d: number) => { const line = trails[id], q = line.at(line.nearest(x, z)!.s + d); return [q.x - x, q.z - z]; };
      const unit = ([a, b]: number[]) => { const l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
      const [p, q] = Object.keys(ways).map(id => unit(along(id, 7))), out = unit([p[0] + q[0], p[1] + q[1]]), yaw = Math.atan2(-out[0], -out[1]);
      for (let d = 1.5; d < 9; d += .1) {
        const u = x + out[0] * d, v = z + out[1] * d, t = this.graph.sampleSpine(u, v);
        const clear = this.plan.windfalls.every(({ root: [ax, az], tip: [bx, bz], r = .6 }) => {
          const k = MU.clamp(((u - ax) * (bx - ax) + (v - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1);
          return Math.hypot(u - ax - k * (bx - ax), v - az - k * (bz - az)) > r + .35;
        });
        if (t.dist < t.width + .45 || !clear) continue;
        const names = Object.entries(ways).map(([, name], i): [number, string] => [[p, q][i][0] * Math.cos(yaw) - [p, q][i][1] * Math.sin(yaw), name]).sort((a, b) => a[0] - b[0]);
        return [u, v, names[0][1], names[1][1], yaw];
      }
      throw new Error('No room for a sign at the fork at ' + [x, z]);
    }

    // Giants that came down long ago and lie back from the trails, wherever the ground will take their whole length.
    fallenGiants() {
      const { graph, level } = this, { world } = level, region = graph.regions[1], out: { root: [number, number]; tip: [number, number]; r: number; mid: [number, number] }[] = level.fallen = [];
      if (!region) return;
      const rand = seeded(53, 977), open = QA.OldForest.clearings(world, region as unknown as Parameters<typeof QA.OldForest.clearings>[1]) as [number, number, number][];
      for (const id of Object.keys(region.trails)) {
        const line = graph.trails[id];
        if (line.faint) continue;
        for (let u = 6; u < line.length - 6; u += 1.5) {
          const q = line.at(u), side = rand() < .5 ? -1 : 1, off = side * (q.w + 5 + 13 * rand()), r = .75 + .7 * rand(), half = r * (7.5 + 3 * rand()), turn = rand() * 6.283;
          const mid: [number, number] = [q.x - q.tz * off, q.z + q.tx * off], end = (k: number): [number, number] => [mid[0] + Math.sin(turn) * half * k, mid[1] + Math.cos(turn) * half * k], root = end(-1), tip = end(1);
          if (out.some(o => Math.hypot(o.mid[0] - mid[0], o.mid[1] - mid[1]) < 26)) continue;
          const y0 = graph.getGroundHeight(root[0], root[1]), y1 = graph.getGroundHeight(tip[0], tip[1]);
          let lies = y0 !== null && y1 !== null && Math.abs(y1 - y0) < half * .7;
          for (let k = -1.1; k <= 1.1 && lies; k += .1) {
            const [x, z] = end(k), t = graph.sampleSpine(x, z), y = graph.getGroundHeight(x, z);
            lies = y !== null && y0 !== null && y1 !== null && Math.abs(y - MU.lerp(y0, y1, (k + 1) / 2)) < r * .7 && t.dist > t.width + r + (t.faint ? 9 : 1.8) && graph.biome('woods', x, z) > .5 && graph.shore(x, z) > 3 && graph.wallDepth(x, z) < .5
              && !graph.inChasm(x, z) && graph.sightCeiling(x, z) > y + r * 2.4 && !open.some(([cx, cz, c]) => Math.hypot(x - cx, z - cz) < c + r) && !this.builder.isBlockedForFoliage(x, z, r + .6);
          }
          if (!lies) continue;
          out.push({ root, tip, r, mid }); this.windfall({ root, tip, r });
        }
      }
    }

    windfall({ root, tip, r = .6, snapped = false, duck = false, hang = 0 }: { root: [number, number]; tip: [number, number]; r?: number; snapped?: boolean; duck?: boolean; hang?: number }) {
      const rand = seeded(root[0], root[1]);
      const len = Math.hypot(tip[0] - root[0], tip[1] - root[1]);
      const n = Math.max(5, Math.round(len / .95)), radius = (t: number) => r * (1 - .42 * t);
      const xz = (t: number): [number, number] => [MU.lerp(root[0], tip[0], t), MU.lerp(root[1], tip[1], t)];
      // A rigid trunk rests on the two high spots either side of its middle, so no
      // rise in the ground can swallow it.
      const rests: [number, number][] = [];
      for (let i = 0; i <= n * 2; i++) {
        const t = i / n / 2;
        const pt = xz(t);
        rests.push([t, this.ground(pt[0], pt[1]) + radius(t) * (i === 0 ? .92 : i === n * 2 ? .75 : .5)]);
      }
      let a = 0, b = 0, sag = Infinity;
      for (const [t0, y0] of rests) for (const [t1, y1] of rests) {
        if (t0 > .5 || t1 <= .5) continue;
        const k = (y1 - y0) / (t1 - t0), at = (t: number) => y0 + k * (t - t0);
        if (at(.5) < sag && rests.every(([t, y]) => y <= at(t) + 1e-6)) { sag = at(.5); a = at(0); b = at(1); }
      }
      // Over a trail it is either an obstacle or a roof. One hanging at head height is
      // raised until Ada walks beneath it across the whole tread.
      let low = Infinity, middle = 0, nearest = Infinity;
      for (let d = 0; d <= len; d += .25) {
        const t = d / len, [x, z] = xz(t), spine = this.graph.sampleSpine(x, z);
        if (spine.dist > spine.width) continue;
        const gap = MU.lerp(a, b, t) - radius(t) * .85 - .03 - this.ground(x, z);
        low = Math.min(low, gap);
        if (spine.dist < nearest) { nearest = spine.dist; middle = gap; }
      }
      // Unless the plan wants it low enough to slide under, or well overhead.
      const gap = duck ? 1 : hang;
      if (gap) { a += gap - low; b += gap - low; }
      else if (middle > .9 && low < 1.6) { a += 1.6 - low; b += 1.6 - low; }
      const point = (t: number) => { const p = xz(t); return new V(p[0], MU.lerp(a, b, t), p[1]); };
      const yaw = Math.atan2(tip[0] - root[0], tip[1] - root[1]);
      const from = point(0), to = point(1);
      for (let i = 0; i < n; i++) {
        const t = (i + .5) / n, p = point(t);
        this.builder.mountSpan(() => new THREE.Group(), {
          x: p.x, z: p.z, topY: p.y + radius(t) - .03, width: radius(t) * 1.75, depth: len / n + .12,
          deckHeight: radius(t) * 1.85, rotY: yaw, surface: 'wood',
        });
      }
      const trunk = this.limb(from, to, r, radius(1), this.bark, 11, false); // The spans along it are what she meets.
      this.level.cameraOccluders.push(trunk);
      // Whatever it is held up on stands under both ends.
      if (gap) for (const t of [.06, .9]) {
        const p = point(t), foot = this.ground(p.x, p.z);
        if (p.y - radius(t) > foot + .3) this.block(p.x, p.z, p.y - radius(t) * .8, r * 1.5 + .3, r * 1.3 + .2, yaw + .4);
      }
      const axis = to.clone().sub(from).normalize(), across = new V(Math.cos(yaw), 0, -Math.sin(yaw));
      // Broken branches bristle from the crown half, clear of the walking line.
      for (let i = 0; i < 9; i++) {
        const t = .38 + .6 * rand(), side = i % 2 ? 1 : -1, p = point(t), out = .5 + rand() * (i < 5 ? 1.5 : .8);
        const tipAt = p.clone().addScaledVector(across, side * (radius(t) + out)).addScaledVector(axis, .35 + rand() * .8);
        tipAt.y += (rand() - .55) * .9;
        this.limb(p.clone().addScaledVector(across, side * radius(t) * .6), tipAt, .05 + .11 * (1 - t) + rand() * .05, .025, this.bark, 5);
      }
      if (snapped) this._splinteredStump(from.clone().addScaledVector(axis, -r * 2.4), r, axis);
      else this._rootPlate(from, axis, across, r, rand);
      // Twigs and bark along the impact.
      for (let i = 0; i < 12; i++) {
        const t = rand(), side = (rand() < .5 ? -1 : 1) * (r * 1.5 + rand() * 1.4), p = point(t).addScaledVector(across, side);
        const q = p.clone().addScaledVector(axis, (rand() - .5) * 1.7).addScaledVector(across, (rand() - .5) * 1.2);
        p.y = this.ground(p.x, p.z) + .05; q.y = this.ground(q.x, q.z) + .05;
        this.limb(p, q, .05, .02, this.bark, 4);
      }
      this.builder.registry.register({ layer: 'structure', type: 'box', cx: (from.x + to.x) / 2, cz: (from.z + to.z) / 2,
        halfW: r * 1.6, halfD: len / 2 + 1, rotY: yaw, solid: false });
    }

    // What a fallen tree pulls up with it: a flat, ragged plate of earth, and roots that held it. They were flat
    // in the ground, so they keep to the plate, fork and wander, and sag where nothing holds them now.
    _rootPlate(at: THREE.Vector3, axis: THREE.Vector3, across: THREE.Vector3, r: number, rand: () => number) {
      const middle = at.clone().addScaledVector(axis, -r * .3);
      middle.y = Math.max(middle.y, this.ground(at.x, at.z) + r * .8);
      this.builder.registry.register({ layer: 'structure', type: 'circle', cx: middle.x, cz: middle.z,
        radius: r * 1.45, minY: middle.y - 3, maxY: middle.y + r * 2.1, solid: true });
      const earth = this.world.earthMaterial || this.stone, up = axis.clone().cross(across);
      if (up.y < 0) up.negate();
      const wave = [2, 3, 5, 9].map((n, i): [number, number, number] => [n, rand() * 6.283, [.13, .11, .09, .05][i]]);
      const rim = (t: number) => r * 1.75 * (1 + wave.reduce((sum, [n, k, high]) => sum + high * Math.sin(n * t + k), 0));
      // A place on the plate: an angle, how far out, and how far off its face
      const on = (t: number, d: number, off: number) => middle.clone().addScaledVector(across, Math.cos(t) * d).addScaledVector(up, Math.sin(t) * d).addScaledVector(axis, -off);
      const face = (t: number, k: number) => r * ((.34 - .30 * k * k) + .10 * Math.sin(3 * t + wave[0][1] + k * 5) + .07 * Math.sin(7 * t - k * 9 + wave[1][1])) * (1 - .5 * k ** 4);

      // Torn face, rim, and a back that draws in to the trunk.
      const AROUND = 26, rings = [[.33, 1], [.66, 1], [.9, 1], [1, 1], [.97, -1], [.62, -1]], xyz: number[] = [...on(0, 0, face(0, 0)).toArray()], index: number[] = [];
      for (const [k, side] of rings) for (let i = 0; i < AROUND; i++) {
        const t = i / AROUND * Math.PI * 2, crumb = 1 + (rand() - .5) * (k > .8 ? .11 : .05);
        xyz.push(...on(t, rim(t) * k * crumb, side > 0 ? face(t, k) : -r * (k > .9 ? .16 : .62)).toArray());
      }
      for (let i = 0; i < AROUND; i++) {
        const j = (i + 1) % AROUND; index.push(0, 1 + i, 1 + j);
        for (let q = 0; q + 1 < rings.length; q++) { const p = 1 + q * AROUND; index.push(p + i, p + AROUND + i, p + j, p + j, p + AROUND + i, p + AROUND + j); }
      }
      if (this.world.textures) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(xyz.map((v, i) => v - middle.getComponent(i % 3)), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(xyz.length / 3 * 2), 2));
      g.setIndex(index); g.computeVertexNormals();
      const plate = new THREE.Mesh(g, earth);
      plate.position.copy(middle);
      this.add(plate);
      this.level.cameraOccluders.push(plate);
      }
      this.limb(middle.clone().addScaledVector(axis, r * 1.9), middle.clone().addScaledVector(axis, r * .2), r * .97, r * 1.3, this.bark, 11); // The trunk flares into it.

      // One root, from `k` of the way out to `far` times the rim. What is past the rim hangs by its own weight.
      const root = (t: number, k: number, far: number, thick: number, fork: boolean) => {
        const points: THREE.Vector3[] = [], radii: number[] = [], steps = fork ? 7 : 5, bend = (rand() - .5) * 1.1, turn = rand() * 6.283, lean = .25 + rand() * .5;
        let forkAt: [number, number, number] | null = null;
        for (let i = 0; i <= steps; i++) {
          const f = i / steps, d = lerp(k, far, f), past = Math.max(0, d - .95), a = t + bend * f * f + .13 * Math.sin(f * 7 + turn);
          const p = on(a, rim(t) * d, d < 1 ? face(a, d) + thick * .25 : face(a, 1) + r * past * lean * Math.sin(turn));
          p.y -= r * (.30 + .55 * rand()) * past * past * 1.5;
          if (i && p.y < this.ground(p.x, p.z) - .1) { points.push(p); radii.push(thick * (1 - .8 * f)); break; } // Into the ground
          points.push(p); radii.push(Math.max(.018, thick * (1 - f * .9) * (i === steps ? .45 : 1)));
          if (i === (fork ? 3 + (rand() * 2 | 0) : -1)) forkAt = [a, d, radii[i]];
        }
        if (points.length > 2) this.root(points, radii, thick > r * .1 ? 7 : 4);
        if (forkAt) for (const side of rand() < .55 ? [1, -1] : [rand() < .5 ? 1 : -1]) root(forkAt[0] + side * .1, forkAt[1], forkAt[1] + .25 + .4 * rand(), forkAt[2] * .72, false);
      };
      const lerp = MU.lerp, count = 7 + (rand() * 3 | 0);
      for (let i = 0, t = rand() * 6.283; i < count; i++) {
        t += 6.283 / count * (.55 + .9 * rand());
        const big = rand();
        root(t, .08 + .12 * rand(), .98 + .75 * big * big + .12 * rand(), r * (.13 + .17 * rand()), true);
      }
      // Broken rootlets along the rim
      for (let i = 0; i < 20; i++) root(rand() * 6.283, .78 + .16 * rand(), 1.06 + .28 * rand(), r * (.03 + .04 * rand()), false);
    }

    // A tapering tube bent through some points
    root(points: THREE.Vector3[], radii: number[], sides: number) {
      for (let i = 1; i < points.length; i++) this.world.solids.limb(points[i - 1], points[i], radii[i - 1], radii[i]);
      if (!this.world.textures) return;
      const curve = new THREE.CatmullRomCurve3(points), n = (points.length - 1) * (sides > 5 ? 2 : 1), xyz: number[] = [], index: number[] = [], from = points[0];
      const ahead = new V(), a = new V(), b = new V(0, 1, 0);
      if (Math.abs(curve.getTangent(0).y) > .9) b.set(1, 0, 0);
      for (let i = 0; i <= n; i++) {
        const f = i / n, p = curve.getPoint(f), w = f * (points.length - 1), k = Math.min(points.length - 2, Math.floor(w)), r = MU.lerp(radii[k], radii[k + 1], w - k);
        curve.getTangent(f, ahead); a.crossVectors(ahead, b).normalize(); b.crossVectors(a, ahead).normalize(); // Carried along, so it never twists
        for (let j = 0; j < sides; j++) { const t = j / sides * 6.283, c = Math.cos(t) * r, s = Math.sin(t) * r; xyz.push(p.x + a.x * c + b.x * s - from.x, p.y + a.y * c + b.y * s - from.y, p.z + a.z * c + b.z * s - from.z); }
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) { const p = i * sides + j, q = i * sides + (j + 1) % sides; index.push(p, q, p + sides, q, q + sides, p + sides); }
      for (let j = 1; j + 1 < sides; j++) index.push(n * sides, n * sides + j, n * sides + j + 1);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(xyz.length / 3 * 2), 2));
      g.setIndex(index); g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, this.bark);
      mesh.position.copy(from);
      return this.add(mesh);
    }

    _splinteredStump(p: THREE.Vector3, r: number, axis: THREE.Vector3) {
      const y = this.ground(p.x, p.z), h = r * 1.9;
      this.limb(new V(p.x, y - .4, p.z), new V(p.x, y + h, p.z), r * 1.35, r * 1.02, this.bark, 11);
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), lean = Math.max(0, c * axis.x + s * axis.z);
        const base = new V(p.x + c * r * .66, y + h - .12, p.z + s * r * .66);
        this.limb(base, base.clone().add(new V(axis.x * .12, .3 + r * (.35 + 1.5 * lean), axis.z * .12)), r * .3, .02, i % 3 ? this.wood : this.bark, 4);
      }
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + .4, q = new V(p.x + Math.cos(a) * r * 2.6, 0, p.z + Math.sin(a) * r * 2.6);
        q.y = this.ground(q.x, q.z) - .08;
        this.limb(new V(p.x + Math.cos(a) * r, y + r * .5, p.z + Math.sin(a) * r), q, r * .34, .07, this.bark, 6);
      }
      this.builder.registry.register({ layer: 'structure', type: 'circle', cx: p.x, cz: p.z, radius: r * 1.15, minY: y - 1, maxY: y + h + .3, solid: true });
    }

    // ------------------------------------------------------------------ ROCK
    // A joint-bounded block. Beds step in and out down its sides and it runs
    // to bedrock, so it reads as part of the slope it stands on. Nothing of it
    // sticks out past the footprint she stands on and is stopped by.
    block(x: number, z: number, topY: number, halfL: number, halfW: number, yaw: number, material = this.stone) {
      return this.builder.mountExtruded((depth: number) => {
        const rand = seeded(x, z), n = 10, rim: [number, number][] = [];
        for (let i = 0; i < n; i++) {
          const a = (i + .35 * (rand() - .5)) / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
          const k = 1 / Math.max(Math.abs(c), Math.abs(s)) ** .55 * (.9 + rand() * .3);
          rim.push([c * k, s * k]);
        }
        const wide = Math.max(...rim.map(p => Math.abs(p[0]))), long = Math.max(...rim.map(p => Math.abs(p[1])));
        for (const p of rim) { p[0] *= halfW / wide; p[1] *= halfL / long; }
        const rings = [[0, .84, 0], [.1, .94, 0], [.42, 1, 0]];
        for (let y = .42; y < depth;) {
          y = Math.min(depth, y + .5 + rand() * 1.1);
          rings.push([y - .1, .95 + rand() * .05, .06], [y, .9 + rand() * .09, .06]);
        }
        const xyz: number[] = [], uv: number[] = [];
        const at = (ring: number, i: number): [number, number, number] => {
          const [y, k] = rings[ring], [px, pz] = rim[i % n], chip = (1 + .07 * Math.sin(ring * 5.1 + i * 2.7 + x)) / 1.07;
          return [px * k * (ring ? chip : 1), -y - (ring === 1 ? .12 * (1 + Math.sin(i * 3.1 + z)) : 0), pz * k * (ring ? chip : 1)];
        };
        const face = (...pts: [number, number, number][]) => pts.forEach(p => { xyz.push(...p); uv.push(1, 0); });
        for (let i = 0; i < n; i++) {
          face([0, 0, 0], at(0, i + 1), at(0, i));
          for (let r = 0; r + 1 < rings.length; r++) {
            face(at(r, i), at(r, i + 1), at(r + 1, i));
            face(at(r + 1, i), at(r, i + 1), at(r + 1, i + 1));
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.computeVertexNormals();
        const mesh = new THREE.Mesh(g, material), group = new THREE.Group();
        group.add(mesh);
        this.level.cameraOccluders.push(mesh);
        return group;
      }, { type: 'box', x, z, topY, halfW, halfD: halfL, rotY: yaw, minDepth: 1.4, embed: 1.2, surface: 'stone' });
    }

    // Broken rock, too small to climb. It breaks up the foot of anything standing.
    boulder(x: number, y: number, z: number, r: number, rand: () => number) {
      const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position as THREE.BufferAttribute, k = rand() * 40;
      for (let i = 0; i < p.count; i++) {
        const a = p.getX(i), b = p.getY(i), c = p.getZ(i), n = 1 + .2 * Math.sin(a * 5 + k) * Math.cos(b * 4 - k) + .14 * Math.sin(c * 7 + k * 2);
        p.setXYZ(i, a * n, Math.min(b * n, .62), c * n);
      }
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.count * 2).fill(1), 2));
      const mesh = new THREE.Mesh(g, this.stone);
      const wide = r * (.8 + rand() * .5), high = r * (.55 + rand() * .35);
      mesh.scale.set(wide, high, r);
      this.world.solids.round(x, z, (wide + r) / 2, y - high, y + high * .6);
      mesh.position.set(x, y, z);
      mesh.rotation.set((rand() - .5) * .5, rand() * 6.28, (rand() - .5) * .5);
      return this.add(mesh);
    }
    scree(x: number, z: number, reach: number, count: number, rand: () => number) {
      for (let i = 0; i < count; i++) {
        const a = rand() * 6.28, d = reach * (.55 + .7 * rand()), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, r = .16 + .5 * rand() ** 2;
        if (this.graph.sampleSpine(px, pz).dist > 1.7 + r) this.boulder(px, this.ground(px, pz) + r * .05, pz, r, rand);
      }
    }

    // An exposed knob: one mass split into blocks that step down with the dip.
    crag({ at: [x, z], yaw = 0, size = 3, rise = 1.7, steps = 4 }: { at: [number, number]; yaw?: number; size?: number; rise?: number; steps?: number }) {
      const rand = seeded(x, z), c = Math.cos(yaw), s = Math.sin(yaw), base = this.ground(x, z);
      let along = 0;
      for (let i = 0; i < steps; i++) {
        const k = 1 - i / (steps + .6), half = size * (.42 + .2 * rand()), off = (rand() - .5) * size * .5;
        const px = x + s * along + c * off, pz = z + c * along - s * off;
        const top = Math.max(base + rise * k * (i ? .92 : 1), this.ground(px, pz) + .3);
        this.block(px, pz, top, half, size * (.4 + .25 * rand()), yaw + (rand() - .5) * .3);
        along += half * (1.25 + rand() * .3);
      }
      this.scree(x + s * along * .45, z + c * along * .45, size * 1.5, 11, rand);
    }

    // What is left of a trail bench where the slope has given way. The pieces sit
    // on the line of the lost tread and never ask for more than a running jump.
    washout([wx, wz, r]: [number, number, number]) {
      let trail: FeatureTrailLine | undefined, best = 4;
      for (const line of Object.values(this.graph.trails) as FeatureTrailLine[]) {
        const n = line.nearest(wx, wz);
        if (n && n.d < best) { best = n.d; trail = line; }
      }
      if (!trail) return;
      const mid = trail.nearest(wx, wz)!.s, rand = seeded(wx, wz);
      const s0 = mid - r + .8, s1 = mid + r - .8, climb = Math.abs(trail.at(s1).y - trail.at(s0).y);
      const count = Math.max(2, Math.round((s1 - s0) / 4), Math.ceil(climb / 1.25));
      for (let i = 0; i < count; i++) {
        const s = MU.lerp(s0, s1, (i + .5) / count), p = trail.at(s), side = (i % 2 ? 1 : -1) * .45;
        this.level.washoutBlocks!.push({ trail, s, x: p.x - p.tz * side, z: p.z + p.tx * side });
        this.block(p.x - p.tz * side, p.z + p.tx * side, p.y + (climb > 2 ? 0 : .35 * (rand() - .4)),
          climb > 2 ? 1.25 : 1.15 + .3 * rand(), 1.25 + .3 * rand(), Math.atan2(p.tx, p.tz) + (rand() - .5) * .5);
      }
    }

    // The creek's own debris. [metres upstream of the last item, offset, size, lift, log length, log turn]
    creekRoute(route: FeaturePlan['creekRoute']) {
      const line = this.graph.creek;
      let s = line.nearest(this.plan.creekStart[0], this.plan.creekStart[1])!.s;
      this.level.creekLandings = [];
      for (const [step, off, size, lift, length, turn = 0] of route) {
        s -= step;
        const p = line.at(s), x = p.x - p.tz * off, z = p.z + p.tx * off;
        // Size 0 is a gravel bar, already part of the bed.
        const pos = size ? new V(x, p.y + lift, z) : this.at(x, z);
        if (length) this.driftLog(pos, size / 2, length, Math.atan2(p.tx, p.tz) + turn);
        else if (size) this.level._addOutcrop(pos, size);
        this.level.creekLandings.push(pos);
        // Floods pack smaller stones against whatever holds still.
        const rand = seeded(x, z);
        for (let i = 0; i < 4 + rand() * 4; i++) {
          const a = rand() * 6.28, d = (length ? 1.6 : size * 1.45 + .3) + rand() * 1.5, bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
          const r = .22 + .5 * rand() ** 1.6;
          this.boulder(bx, Math.max(p.y - .12, this.ground(bx, bz)) + r * .1, bz, r, rand);
        }
      }
      // Bigger blocks lean along the banks.
      const rand = seeded(7, 3);
      for (let u = s; u < line.length - 40; u += 3 + rand() * 6) {
        const p = line.at(u), off = (rand() < .5 ? -1 : 1) * (p.w + .2 + rand() * 1.6), x = p.x - p.tz * off, z = p.z + p.tx * off, r = .35 + .75 * rand();
        const grad = this.world.getTerrainGradient(x, z);
        if (grad && grad.slope < .8) this.boulder(x, this.ground(x, z) + r * .1, z, r, rand);
      }
    }

    // A flood-stranded trunk, one end higher than the other.
    driftLog(pos: THREE.Vector3, r: number, length: number, yaw: number) {
      const s = Math.sin(yaw), c = Math.cos(yaw), n = Math.round(length / .9), tilt = .5, rand = seeded(pos.x, pos.z);
      const P = (t: number) => new V(pos.x + s * length * (t - .5), pos.y + tilt * (t - .5), pos.z + c * length * (t - .5));
      for (let i = 0; i < n; i++) {
        const p = P((i + .5) / n);
        this.builder.mountSpan(() => new THREE.Group(), { x: p.x, z: p.z, topY: p.y, width: r * 1.8, depth: length / n + .1, deckHeight: r * 1.8, rotY: yaw, surface: 'wood' });
      }
      const drop = new V(0, r * .97, 0), a = P(-.03).sub(drop), b = P(1.03).sub(drop);
      this.level.cameraOccluders.push(this.limb(a, b, r, r * .86, this.bark, 11));
      for (let i = 0; i < 6; i++) {
        const t = .1 + .8 * rand(), side = i % 2 ? 1 : -1, p = P(t).sub(drop), out = r + .35 + rand() * .8;
        this.limb(p, p.clone().add(new V(c * side * out + s * .5, rand() * .5 - .1, -s * side * out + c * .5)), .12, .03, this.bark, 5);
      }
    }

    // ----------------------------------------------------------------- BUILT
    ropeBridge() {
      const { from, to, width, gaps } = this.plan.bridge, { limb, level, graph } = this, span = graph.ropeBridge;
      const { y, length: len } = span, yaw = Math.atan2(span.tx, span.tz);
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const deck = (t: number) => graph.deckAt(span, t * len);
      const P = (t: number, side: number, h: number) => new V(MU.lerp(from[0], to[0], t) + c * side, deck(t) + h, MU.lerp(from[1], to[1], t) - s * side);
      const count = Math.round(len / (span.board ?? .5)), missing = (t: number) => gaps.some(([a, b]) => t > a && t < b);
      for (let i = 0; i < count; i++) {
        const t = (i + .5) / count;
        if (missing(t)) continue;
        const p = P(t, 0, 0), skew = .05 * Math.sin(i * 7.3);
        this.builder.mountSpan(({ depth }: { depth: number }) => {
          const g = new THREE.Group();
          const plank = new THREE.Mesh(new THREE.BoxGeometry(width + .16 * Math.sin(i * 5), .11, depth - .1), this.wood);
          plank.position.y = -.055;
          plank.rotation.y = skew;
          g.add(plank);
          return g;
        }, { x: p.x, z: p.z, topY: p.y, width, depth: len / count + .06, deckHeight: .14, rotY: yaw, surface: 'wood' });
      }
      const w = width / 2 + .05, rope = level.matDarkWood, rail = (t: number) => 1.08 + 1.7 * (2 * t - 1) ** 2;
      for (const side of [-w, w]) {
        for (const t of [-.012, 1.012]) {
          const foot = P(t, side * 1.12, 0);
          limb.call(this, new V(foot.x, y - 1.6, foot.z), new V(foot.x, y + 3.1, foot.z), .24, .18, this.wood, 8);
        }
        const n = 22;
        for (let i = 0; i < n; i++) {
          const a = i / n, b = (i + 1) / n;
          limb.call(this, P(a, side, rail(a)), P(b, side, rail(b)), .075, .075, level.matWood, 5);
          limb.call(this, P(a, side, -.16), P(b, side, -.16), .085, .085, rope, 5);
          limb.call(this, P(a, side, -.16), P(a, side, rail(a)), .025, .025, level.matWood, 4);
        }
      }
      // Split boards hang from the broken edges.
      for (const [a, b] of gaps) for (const [t, side] of [[a, -.7], [a, .5], [b, .6], [b, -.4]])
        limb.call(this, P(t, side, -.08), P(t + (t === a ? .006 : -.006), side * 1.2, -1.15 - Math.abs(side)), .075, .055, this.wood, 4);
    }

    // Spans come from the terrain, which has already shaped the banks to carry them.
    footbridge({ a, b, y, length: len, half }: FeatureSpan) {
      const x0 = a.x, z0 = a.z, x1 = b.x, z1 = b.z, yaw = Math.atan2(x1 - x0, z1 - z0);
      const c = Math.cos(yaw), s = Math.sin(yaw), at = (side: number, along: number, h: number) =>
        new V((x0 + x1) / 2 + c * side + s * along, y + h, (z0 + z1) / 2 - s * side + c * along);
      this.builder.mountSpan(({ depth, width }: { depth: number; width: number }) => {
        const g = new THREE.Group(), n = Math.round(depth / .42);
        for (let i = 0; i < n; i++) {
          const plank = new THREE.Mesh(new THREE.BoxGeometry(width + .12 * Math.sin(i * 4.1), .1, .37), this.wood);
          plank.position.set(0, -.05, (i + .5) * depth / n - depth / 2);
          g.add(plank);
        }
        return g;
      }, { x: (x0 + x1) / 2, z: (z0 + z1) / 2, topY: y, width: half * 2, depth: len, deckHeight: .3, rotY: yaw, surface: 'wood' });
      for (const side of [-1.02, 1.02]) {
        this.limb(at(side * .8, -len / 2, -.26), at(side * .8, len / 2, -.26), .2, .17, this.bark, 8);
        for (let i = 0; i <= 3; i++) this.limb(at(side, (i / 3 - .5) * (len - .6), -.4), at(side, (i / 3 - .5) * (len - .6), 1), .07, .06, this.level.matDarkWood, 6);
        this.limb(at(side, -len / 2 + .1, .92), at(side, len / 2 - .1, .92), .055, .05, this.level.matWood, 6);
      }
      // Log bents stand on the bed under anything longer than a trunk can carry.
      const bents = Math.floor(len / 8);
      for (let i = 1; i <= bents; i++) {
        const t = (i / (bents + 1) - .5) * len;
        this.limb(at(-1.3, t, -.5), at(1.3, t, -.5), .16, .15, this.bark, 7);
        for (const side of [-.95, .95]) {
          const top = at(side, t, -.45), foot = at(side * 1.35, t, 0);
          foot.y = this.ground(foot.x, foot.z) - .4;
          this.limb(foot, top, .18, .15, this.bark, 7);
        }
      }
    }

    relay() {
      const { x, y, z, height } = this.plan.tower, { level } = this;
      const tone = (color: number) => new THREE.MeshToonMaterial({ color });
      const red = tone(0xd23f22), ivory = tone(0xfff0cf), steel = tone(0x46444c), dark = tone(0x33363d);
      const point = (i: number, h: number) => {
        const [u, v] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][i % 4], r = MU.lerp(3.1, .55, h / height);
        return new V(x + u * r, y + h, z + v * r);
      };
      const bay = height / 9;
      for (let i = 0; i < 4; i++) {
        const foot = point(i, 0);
        this.limb(point(i, -1), point(i, .45), .6, .5, level.matCliffRock, 8);
        this.builder.registry.register({ layer: 'structure', type: 'circle', cx: foot.x, cz: foot.z, radius: .5, minY: y - 1, maxY: y + 3, solid: true });
        for (let k = 0; k < 9; k++) {
          const h = k * bay, paint = Math.floor(k / 1.5) % 2 ? ivory : red;
          this.limb(point(i, h), point(i, h + bay), .2, .18, paint, 6);
          this.limb(point(i, h + bay), point(i + 1, h + bay), .11, .11, paint, 5);
          this.limb(point(i, h), point(i + 1, h + bay), .075, .075, steel, 4);
          this.limb(point(i + 1, h), point(i, h + bay), .075, .075, steel, 4);
        }
      }
      const top = y + height;
      this.limb(new V(x, top - 1, z), new V(x, top + 7, z), .17, .1, red, 6);
      for (const h of [1.5, 3.2, 4.9]) this.limb(new V(x - 1.7, top + h, z), new V(x + 1.7, top + h, z), .07, .07, ivory, 5);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(.5, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff4a24, fog: false }));
      lamp.position.set(x, top + 7.2, z);
      this.scene.add(lamp);
      level.beacon = lamp;
      // A service landing with drums aimed over the valley.
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, .2, 8), dark);
      deck.position.set(x, y + height * .72, z);
      this.add(deck);
      for (const [a, h, r] of [[.9, .66, 1.7], [-.7, .8, 1.25], [2.6, .56, 1.4]]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(r, r * .92, .8, 18), ivory), reach = 2.1;
        drum.rotation.set(Math.PI / 2, 0, -a, 'YXZ');
        drum.rotation.y = a;
        drum.position.set(x + Math.sin(a) * reach, y + height * h, z + Math.cos(a) * reach);
        this.add(drum);
      }
      // Guys run out to deadmen on the shoulder of the hill.
      for (const a of [.35, 2.45, 4.55]) {
        const gx = x + 17 * Math.cos(a), gz = z + 17 * Math.sin(a);
        this.limb(this.at(gx, gz, .3), new V(x, y + height * .8, z), .035, .035, steel, 4);
        this.limb(this.at(gx, gz, -.5), this.at(gx, gz, .55), .3, .22, level.matCliffRock, 7);
      }
      const [sx, sz, sr] = this.plan.tower.shed;
      level._addGearShed({ id: 'relay-hut', x: sx, z: sz, rotY: sr });
      this.powerLine(this.plan.tower.poles);
    }

    powerLine(poles: [number, number, number?][]) {
      const tops = poles.map(([x, z, lean = 0], i: number) => {
        const next = poles[i + 1] || poles[i - 1], yaw = Math.atan2(next[0] - x, next[1] - z);
        const foot = this.at(x, z, -.6), top = this.at(x, z, 7.6);
        top.x += lean;
        this.limb(foot, top, .19, .13, this.level.matDarkWood, 7);
        const c = Math.cos(yaw), s = Math.sin(yaw), arm = (side: number) => top.clone().add(new V(c * side, -.7, -s * side));
        this.limb(arm(-1.1), arm(1.1), .08, .08, this.level.matWood, 5);
        this.builder.registry.register({ layer: 'structure', type: 'circle', cx: x, cz: z, radius: .22, minY: foot.y, maxY: foot.y + 4, solid: true });
        return [arm(-.95), arm(.95)];
      });
      for (let i = 0; i + 1 < tops.length; i++) for (const side of [0, 1]) {
        let prev = tops[i][side];
        for (let k = 1; k <= 8; k++) {
          const t = k / 8, p = tops[i][side].clone().lerp(tops[i + 1][side], t);
          p.y -= 1.3 * Math.sin(Math.PI * t);
          this.limb(prev, p, .022, .022, this.level.matDarkRock, 3);
          prev = p;
        }
      }
    }

    // The slot behind the falls gets a roof of solid rock and a dark dry shelf.
    grotto() {
      const { falls } = this.plan, { graph, level } = this, F = (u: number, v: number, y: number) => graph.fallsPoint(u, v, y);
      const yaw = Math.atan2(-falls.out[0], -falls.out[1]);
      const roof = 27.6, c = F(14.2, 0, 0);
      this.block(c.x, c.z, falls.lip - .4, 8.6, 4.6, yaw)?.mesh.traverse((o: THREE.Object3D) => { if (o instanceof THREE.Mesh) o.visible = false; });
      const plat = this.builder.platforms[this.builder.platforms.length - 1];
      plat.height = falls.lip - .4 - roof;
      // Its visible mass: overlapping beds between cave roof and lip.
      for (let y = roof + 1.6, i = 0; y < falls.lip; y += 3.1, i++) {
        const bed = new THREE.Mesh(new THREE.BoxGeometry(10.5, 3.5, 18.2, 5, 1, 7), this.stone);
        const p = bed.geometry.attributes.position as THREE.BufferAttribute, rand = seeded(y, i);
        for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k) + (rand() - .5) * .5, p.getY(k) + (rand() - .5) * .2, p.getZ(k) + (rand() - .5) * .7);
        bed.position.copy(F(14.6 + .55 * Math.sin(i * 2.1), 0, Math.min(y, falls.lip - 1.9)));
        bed.rotation.y = yaw + .035 * Math.sin(i * 3);
        this.add(bed);
        level.cameraOccluders.push(bed);
      }
      // The shelf that breaks the fall in two, and the ribs of rock beside it.
      const chips = seeded(3, 9);
      for (const [u, v, r, dy] of [[4.7, 0, 4.4, 0], [5.6, -4, 3.1, .4], [5.5, 4.3, 3.3, -.3], [6.2, -6.2, 2.6, -2.6], [6.4, 6.4, 2.8, 2.2], [6.3, -4.8, 2.2, -5.5]]) {
        const fp = F(u, v, falls.shelf - r * .5 + dy);
        this.boulder(fp.x, fp.y, fp.z, r, chips).rotation.x = 0;
      }
      const xz = (u: number, v: number): [number, number] => { const p = F(u, v, 0); return [p.x, p.z]; };
      this.world.landscape._cascade(level, {
        source: [[...xz(34, 0), 1.9], [...xz(22, 0), 2.2], [...xz(6.4, 0), 3.2]], lip: xz(5.9, 0),
        landing: F(3.2, 0, falls.shelf).toArray() as [number, number, number], spill: F(1.9, 0, falls.shelf - .1).toArray() as [number, number, number], plunge: xz(.2, 0),
        widths: [3.3, 4.3, 4.2, 4.9], arches: [1.1, .9], lipY: falls.lip - .2,
      });

      const shelf = F(18.6, .4, 0), base = this.ground(shelf.x, shelf.z);
      this.block(shelf.x, shelf.z, base + .75, .8, 1.15, yaw);
      const paper = new THREE.Mesh(new THREE.BoxGeometry(.9, .025, .66), new THREE.MeshBasicMaterial({ color: 0xffe4ab }));
      paper.position.set(shelf.x, base + .775, shelf.z);
      paper.rotation.y = yaw + .3;
      this.scene.add(paper);
      const lamp = F(18.2, -1.5, 0);
      const glow = new THREE.Mesh(new THREE.CylinderGeometry(.1, .12, .3, 7), level.matAmberGlow);
      glow.position.set(lamp.x, this.ground(lamp.x, lamp.z) + .2, lamp.z);
      this.scene.add(glow);
      level._registerVirtualLight(paper.position.clone().add(new V(0, 1.2, 0)), 0xffb35e, 2.4, 11);
      level.interactables.push({
        type: 'note', id: 'pass-map', position: paper.position.clone(), radius: 3.2, promptText: 'Unfold the map', note: {
          title: 'Beyond Cinder Ridge', sketch: true,
          body: 'Someone sketched a route past Cinder Ridge, over the high pass, to a lake in the next valley. There’s an X on the island.',
        },
      });
    }

    camp() {
      const { level, plan } = this, { x, z, name } = plan.camp, look = new V(plan.mountain.x, 210, plan.mountain.z);
      level._addCampsiteFurnishings({
        id: 1, name, pos: this.at(x, z), spawnPos: this.at(x - 1, z + 4.5), tentOffset: new V(2.6, 0, -2.4), tentRot: -.55,
        fireOffset: new V(-1.8, 0, .6), triggerRadius: 16, lookTarget: look, gate: true,
      });
      const fire = this.at(x - 1.8, z + .6);
      const c = document.createElement('canvas'), ink = window.QuietAscent.canvas2D(c);
      c.width = c.height = 64;
      const soft = ink.createRadialGradient(32, 32, 2, 32, 32, 31);
      [[0, .8], [.45, .5], [1, 0]].forEach(([t, a]) => soft.addColorStop(t, `rgba(255,255,255,${a})`));
      ink.fillStyle = soft;
      ink.fillRect(0, 0, 64, 64);
      const map = new THREE.CanvasTexture(c);
      for (let i = 0; i < 34; i++) {
        const mesh = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xf6e6d6, transparent: true, depthWrite: false, fog: false }));
        this.builder.mountAir(mesh);
        level.chimneySmoke.push({ mesh, origin: fire.clone().add(new V(0, .8, 0)), offset: i / 34, plume: true });
      }
      for (const [dx, dz, turn] of [[-4.4, .2, .15], [-2.3, 3.3, 1.4]]) {
        const a = this.at(x + dx, z + dz, .24), d = new V(Math.sin(turn), 0, Math.cos(turn));
        this.limb(a.clone().addScaledVector(d, -1.1), a.clone().addScaledVector(d, 1.1), .3, .27, this.bark, 9);
        this.builder.registry.register({ layer: 'prop', type: 'box', cx: a.x, cz: a.z, halfW: .28, halfD: 1.1, rotY: turn, minY: a.y - 1, maxY: a.y + .25, solid: true });
      }
      this.seat(name, plan.camp.seat[0], plan.camp.seat[1], look, -.2, .14);
    }

    // Where one trail ends and the next turns back from it: inside the bend, as near the corner as a bench will go
    // with room to walk round it.
    insideCorner(one: string, other: string): [number, number] {
      const [a, b] = [one, other].map(id => this.graph.trails[id]), turn = b.at(0), back = (line: FeatureTrailLine) => line === a ? a.at(a.length - 8) : b.at(8);
      const ways = [a, b].map(line => { const q = back(line), x = q.x - turn.x, z = q.z - turn.z, d = Math.hypot(x, z); return [x / d, z / d]; });
      const x = ways[0][0] + ways[1][0], z = ways[0][1] + ways[1][1], l = Math.hypot(x, z);
      for (let d = 1; d < 20; d += .1) {
        const u = turn.x + x / l * d, v = turn.z + z / l * d, t = this.graph.sampleSpine(u, v);
        if (t.dist > t.width + 1.7) return [u, v];
      }
      throw new Error(`No room for a seat where ${one} meets ${other}`);
    }

    // A bench stands on level ground. The plan says about where, and it goes to the nearest spot that will take it.
    levelSpot(name: string, x: number, z: number, lookTarget: XZ): [number, number] {
      const ground = (u: number, v: number) => this.world.getGrottoGroundHeight(u, v);
      for (let d = 0; d <= 8; d += .25) for (let i = 0; i < (d ? 32 : 1); i++) {
        const u = x + d * Math.cos(i * Math.PI / 16), v = z + d * Math.sin(i * Math.PI / 16), trail = this.graph.sampleSpine(u, v);
        const heights = seatHeights(ground, u, v, Math.atan2(lookTarget.x - u, lookTarget.z - v));
        if (Math.max(...heights) - Math.min(...heights) > SEAT_FALL || trail.dist < trail.width + 1.5 || this.graph.barred(u, v)) continue;
        if (d && this.builder.registry.findConflicts({ type: 'circle', cx: u, cz: v, radius: 1.2 }, ['structure', 'platform', 'prop']).length) continue;
        return [u, v];
      }
      throw new Error(`No level ground for the seat at ${name}`);
    }

    seat(name: string, atX: number, atZ: number, lookTarget: THREE.Vector3, camPitch: number, boomPitch: number) {
      const [x, z] = this.levelSpot(name, atX, atZ, lookTarget);
      const pos = this.at(x, z), yaw = Math.atan2(lookTarget.x - x, lookTarget.z - z);
      this.level._addBench(pos, yaw - Math.PI / 2);
      this.level.interactables.push({ id: 'seat-' + name, type: 'bench', position: pos, seatPos: pos.clone(), seatYaw: yaw,
        lookTarget, radius: 2.5, promptText: 'Sit and rest', camPitch, boomPitch, camDist: 9.6, camFov: 60 });
    }

    // A later camp: a tent, a fire and somewhere to start from.
    outpost({ id, name, at: [x, z], tent, tentRot, fire, spawn, look }: FeaturePlan['camps'][number]) {
      this.level._addCampsiteFurnishings({
        id, name, pos: this.at(x, z), spawnPos: this.at(x + spawn[0], z + spawn[1]), tentOffset: new V(tent[0], 0, tent[1]), tentRot,
        fireOffset: new V(fire[0], 0, fire[1]), triggerRadius: 8, lookTarget: new V(...look),
      });
    }

    build() {
      const { level, plan } = this, { start, overlook } = plan;
      const spawn = this.at(start.x, start.z);
      level.campsites.push({ id: 0, name: start.name, pos: spawn, spawnPos: spawn.clone(), triggerRadius: 3, visited: true, lookTarget: null });
      this.camp();
      for (const spec of plan.camps) this.outpost(spec);
      this.seat(overlook.name, overlook.x, overlook.z, new V(...plan.benchLook), overlook.pitch, overlook.boom);
      for (const { name, at, corner, look, pitch, boom } of plan.seats || []) { const p = at || this.insideCorner(corner![0], corner![1]); this.seat(name, p[0], p[1], new V(look[0], look[1], look[2]), pitch, boom); }
      for (const spec of plan.signs) {
        const [x, z, left, right, yaw] = Array.isArray(spec) ? spec : this.fork(spec);
        level._addTrailFork(x, z, left, right, yaw);
      }
      for (const bridge of this.graph.footbridges) this.footbridge(bridge);
      this.relay();
      this.ropeBridge();
      this.grotto();
      for (const spec of plan.windfalls) this.windfall(spec);
      this.fallenGiants();
      level.washoutBlocks = [];
      for (const w of plan.washouts) this.washout(w);
      for (const spec of plan.crags) this.crag(spec);
      this.creekRoute(plan.creekRoute);
      this.buildRavine();
      this.buildHomes();
      this.buildLake();
      QA.Finds.place(level as unknown as Parameters<typeof QA.Finds.place>[0]);
      this.world.faces.settle();
      this.merge();
    }
  }

  return { Builder, build: (level: FeatureLevel, plan: FeaturePlan) => new Builder(level, plan).build(), seatHeights, SEAT_FALL };
}
window.QuietAscent.Features = createFeaturesModule(window.QuietAscent);

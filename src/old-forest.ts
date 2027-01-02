// The old forest. Giants stand where the views leave room for them, closest along the trails,
// and everything smaller fills in around them. Nothing here is placed by hand but what the
// plan names. A tree that will not fit under a view is left out, never shrunk.
function createOldForestModule(QA: Window['QuietAscent']) {
  const { smoothstep: s, lerp, clamp } = THREE.MathUtils;
  const rng = (seed: number) => QA.seeded(seed, seed * .37 + 1);
  const GIRTH = .035; // Radius of a giant at the ground, for each metre it is tall.

  interface OldForestRegion {
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    southOf: number;
    places: { lip: [number, number]; dock: [number, number]; island: [number, number]; cabins: [number, number]; splitRock: [number, number] };
    pads: [number, number, number, number][];
    camps: { at: [number, number] }[];
    planting: {
      clear?: [number, number, number][];
      lone?: [number, number, number, string, boolean?][];
      groves?: [number, number, number, number][];
    };
  }
  interface OldForestTree {
    type: string;
    kind?: string;
    x: number;
    y: number;
    z: number;
    scale?: number;
    girth?: number;
    perched?: boolean;
  }
  interface OldForestTrailLine {
    length: number;
    faint?: boolean;
    at(u: number): { x: number; z: number; tx: number; tz: number; w: number };
  }
  interface OldForestWorld {
    graph: {
      regions: { trails: Record<string, unknown> }[];
      trails: Record<string, OldForestTrailLine>;
      sightCeiling(x: number, z: number): number;
      getGroundHeight(x: number, z: number): number | null;
      sampleSpine(x: number, z: number): { dist: number; width: number; faint?: boolean };
      shore(x: number, z: number): number;
      wallDepth(x: number, z: number): number;
      inChasm(x: number, z: number): boolean;
      biome(name: string, x: number, z: number): number;
      redrock(x: number, z: number): number;
    };
    builder: {
      registry: { register(entry: { layer: string; type: 'circle'; cx: number; cz: number; radius: number; minY: number; maxY: number; solid: boolean }): void };
      isBlockedForFoliage(x: number, z: number, radius: number): boolean;
    };
    placedFoliage: OldForestTree[];
    cameraOccluders: THREE.Object3D[];
    textures: unknown;
    matBark: THREE.Material;
    ledgeWays?: XZ[][];
    ledge?: { top: number };
    splitRock?: { top: number };
    vistaCeiling(x: number, z: number): number;
    getTerrainGradient(x: number, z: number): { slope: number } | null;
    getGrottoGroundHeight(x: number, z: number): number | null;
    _clump(x: number, z: number, scale: number): number;
  }

  // Ground kept clear, from the plan: what people built, where they look from, and the ways up.
  function clearings(world: OldForestWorld, region: OldForestRegion): [number, number, number][] {
    const { places, pads, camps, planting } = region, out: [number, number, number][] = pads.map(([x, z, , r]) => [x, z, r + 4]);
    for (const { at } of camps) out.push([at[0], at[1], 17]);
    out.push([places.lip[0], places.lip[1], 20], [places.dock[0], places.dock[1], 15], [places.island[0], places.island[1], 26], [places.cabins[0], places.cabins[1], 27], [places.splitRock[0], places.splitRock[1], 11]);
    for (const way of world.ledgeWays || []) for (const p of way) out.push([p.x, p.z, 6]);
    for (const c of planting.clear || []) out.push(c);
    return out;
  }

  function plant(world: OldForestWorld, region: OldForestRegion) {
    const { graph, builder } = world, { planting, bounds: b } = region, open = clearings(world, region);
    const clear = (x: number, z: number, pad = 0) => open.some(([cx, cz, r]) => (x - cx) ** 2 + (z - cz) ** 2 < (r + pad) ** 2);
    // How tall a tree may be before it gets in the way of something meant to be seen.
    const room = (x: number, z: number, y: number) => Math.min(graph.sightCeiling(x, z), world.vistaCeiling(x, z)) - y;
    const grid = new Map<number, OldForestTree[]>(), cell = (x: number, z: number) => Math.floor(x / 8) * 4096 + Math.floor(z / 8);
    const crowded = (x: number, z: number, gap: number) => {
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const t of grid.get(cell(x + i * 8, z + j * 8)) || [])
        if ((t.x - x) ** 2 + (t.z - z) ** 2 < (gap + (t.girth ?? 0)) ** 2) return true;
      return false;
    };
    const put = (x: number, z: number, kind: string, high: number, { y = graph.getGroundHeight(x, z) ?? 0, solid = true }: { y?: number; solid?: boolean } = {}) => {
      const girth = high * (kind === 'giant' ? GIRTH : .0225), tree: OldForestTree = { type: 'pineTree', kind, x, y, z, scale: high / 8.2, girth, perched: !solid };
      world.placedFoliage.push(tree);
      const key = cell(x, z);
      let list = grid.get(key);
      if (!list) { list = []; grid.set(key, list); }
      list.push(tree);
      if (solid) builder.registry.register({ layer: 'foliage', type: 'circle', cx: x, cz: z, radius: girth, minY: y - 2, maxY: y + high * .4, solid: true });
      if (solid && kind === 'giant' && world.textures) { // The eye goes round a trunk this wide, not through it.
        const post = new THREE.Mesh(new THREE.CylinderGeometry(girth * .95, girth * 1.05, 16, 9), world.matBark);
        post.position.set(x, y + 6, z); post.updateMatrixWorld(true); world.cameraOccluders.push(post);
      }
      return tree;
    };
    const fits = (x: number, z: number, { trail, gap, steep = .7, reach = 1 }: { trail: number; gap: number; steep?: number; reach?: number }) => {
      if (x < b.minX + 4 || x > b.maxX - 4 || z < b.minZ + 4 || z > region.southOf || clear(x, z)) return false;
      const t = graph.sampleSpine(x, z);
      const grad = world.getTerrainGradient(x, z);
      return t.dist > t.width + trail && graph.shore(x, z) > 2.5 + gap * .3 && graph.wallDepth(x, z) < 1 && !graph.inChasm(x, z)
        && Boolean(grad && grad.slope < steep) && !builder.isBlockedForFoliage(x, z, reach) && !crowded(x, z, gap)
        && QA.Placement.checkHabitat(world, 'pineTree', x, z, { minSpacing: 0 }).ok;
    };
    // The deep woods give way to open pine country towards the canyon.
    const deep = (x: number, z: number) => graph.biome('woods', x, z) * (1 - graph.redrock(x, z));
    const masses = (x: number, z: number) => s(world._clump(x, z, .022), .30, .52);

    for (const [x, z, high, kind, lift] of planting.lone || []) put(x, z, kind, high, { y: lift ? world.ledge?.top ?? 0 : undefined });
    const rock = world.splitRock;
    if (rock) put(region.places.splitRock[0], region.places.splitRock[1], 'cedar', 23, { y: rock.top + .2, solid: false });

    // Giants shoulder the trail first, a stride or two off the tread, then fill the woods.
    const r = rng(311);
    const giant = (x: number, z: number, trail: number) => {
      const high = 42 + 21 * r() ** 1.3, girth = high * GIRTH;
      if (deep(x, z) < .5 || !fits(x, z, { trail: trail + girth, gap: 7.5, steep: .7, reach: girth + .8 })) return;
      const y = graph.getGroundHeight(x, z) ?? 0, space = room(x, z, y);
      if (space > 42) put(x, z, 'giant', Math.min(high, space));
    };
    Object.values(graph.trails).forEach((line, i) => {
      if (i < Object.keys(graph.regions[0].trails).length || line.faint) return;
      for (let u = 4; u < line.length; u += 1.1) { const q = line.at(u), side = r() < .5 ? -1 : 1, off = side * (q.w + 2.4 + 9 * r() ** 1.5 + 2.2); giant(q.x - q.tz * off, q.z + q.tx * off, 1.5); }
    });
    const somewhere = (rand: () => number): [number, number] => [b.minX + rand() * (b.maxX - b.minX), b.minZ + rand() * (b.maxZ - b.minZ)];
    for (let i = 0; i < 14000; i++) { const [x, z] = somewhere(r); if (r() < masses(x, z)) giant(x, z, 3); }

    // Then the trees that live in their shade, and the young ones in the gaps.
    const m = rng(457);
    for (const [cx, cz, radius, count] of planting.groves || []) for (let i = 0, n = 0; i < count * 30 && n < count; i++) {
      const a = m() * 6.283, d = Math.sqrt(m()) * radius, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (!fits(x, z, { trail: 2, gap: 3.6, reach: 1 })) continue;
      const y = graph.getGroundHeight(x, z) ?? 0, high = Math.min(room(x, z, y), 9 + 6 * m());
      if (high > 6) { put(x, z, 'aspen', high); n++; }
    }
    for (let i = 0; i < 11000; i++) {
      const [x, z] = somewhere(m), woods = deep(x, z), red = graph.redrock(x, z), stand = s(world._clump(x, z, .03), .44, .58), far = m(), size = m();
      if (m() > Math.max(woods * (.30 + .5 * masses(x, z)), stand * .8 * (1 - red), red * .10)) continue;
      const young = far < .30, pine = red > .25 || woods < .4 && far > .88, kind = red > .3 || pine ? 'pine' : woods > .45 && !young ? 'hemlock' : 'spruce';
      if (!fits(x, z, { trail: young ? 1.3 : 2.1, gap: young ? 2 : 4.4, steep: .7, reach: 1 })) continue;
      const y = graph.getGroundHeight(x, z) ?? 0, want = young ? 2.6 + 5 * size : kind === 'hemlock' ? 16 + 13 * size : kind === 'pine' ? 7 + 6 * size : 10 + 8 * size;
      const high = Math.min(want, room(x, z, y));
      if (high > 2.4) put(x, z, kind, high);
    }
  }

  // The feet of a giant. Each root leaves the trunk as a buttress and runs out over the ground. Where it
  // crosses a trail it has been worn down to something Ada steps over without thinking.
  function roots(
    world: OldForestWorld,
    { x, y, z, girth }: { x: number; y: number; z: number; girth: number },
    limb: (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, bark: number[], sides?: number, cap?: boolean) => void,
    random: () => number
  ) {
    const V = THREE.Vector3, ground = (u: number, v: number) => world.getGrottoGroundHeight(u, v), count = 8 + (random() * 4 | 0), bark = [.43, .30, .25];
    for (let i = 0; i < count; i++) {
      let turn = i / count * 6.283 + random() * .45, radius = girth * (.26 + .16 * random()), reach = girth * .8;
      const long = girth * (1.9 + 2.2 * random()), steps = 5;
      let from = new V(x + Math.cos(turn) * reach, y + girth * (.75 + .3 * random()), z + Math.sin(turn) * reach);
      for (let k = 1; k <= steps; k++) {
        reach += long / steps; turn += (random() - .5) * .34;
        const u = x + Math.cos(turn) * reach, v = z + Math.sin(turn) * reach, h = ground(u, v);
        if (h === null || Math.abs(h - from.y) > girth * 1.6) break;
        const thin = radius * (1 - k / steps) + .035, spine = world.graph.sampleSpine(u, v), worn = spine.dist < spine.width + .6 && !spine.faint;
        const to = new V(u, h + (worn ? .05 : thin * .55), v), fat = k === 1 ? radius : radius * (1 - (k - 1) / steps) + .035;
        limb(from, to, worn ? Math.min(fat, .13) : fat, worn ? Math.min(thin, .12) : thin, bark, 7, false);
        from = to;
      }
    }
  }

  return { plant, clearings, roots, GIRTH };
}
window.QuietAscent.OldForest = createOldForestModule(window.QuietAscent);

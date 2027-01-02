// One country from several regions. Lists and named things are put together, so the engine
// reads every trail, stream and view from one plan. Each region keeps its own survey and its
// own planting. Landmarks there is one of, such as the tower, stay where Woodland 1 puts them.
(function (QA) {
  const first: RegionPlan = QA.landscape, rest: RegionPlan[] = [QA.woodland2], all = [first, ...rest];
  const named = (key: string) => {
    const out: Record<string, LandscapeValue> = {};
    for (const plan of all) for (const [id, value] of Object.entries(plan[key] || {})) {
      if (id in out) throw new Error(`Two regions both have ${key} called ${id}`);
      out[id] = value;
    }
    return out;
  };
  const listed = (key: string) => all.flatMap(plan => {
    const items = plan[key];
    return Array.isArray(items) ? items : [];
  });
  const edge = (k: keyof RegionPlan['bounds'], pick: (...xs: number[]) => number) => pick(...all.map(plan => plan.bounds[k]));
  const biomes: RegionPlan['biomes'] = {};
  for (const plan of all) for (const [name, blobs] of Object.entries(plan.biomes)) (biomes[name] ??= []).push(...blobs);

  QA.landscape = {
    ...first,
    ...Object.assign({}, ...rest.map(({ splitRock, spanner, homes, pier, keepsake }) => ({ splitRock, spanner, homes, pier, keepsake }))),
    ...Object.fromEntries(['trails', 'gorges', 'water', 'views', 'places'].map(key => [key, named(key)])),
    ...Object.fromEntries(['scarps', 'leaps', 'bluffs', 'rills', 'washouts', 'windfalls', 'crags', 'signs', 'seats', 'vistas', 'lakes', 'pads', 'falling', 'sheer', 'ramparts', 'ledges', 'faint', 'camps'].map(key => [key, listed(key)])),
    biomes,
    bounds: { minX: edge('minX', Math.min), maxX: edge('maxX', Math.max), minZ: edge('minZ', Math.min), maxZ: edge('maxZ', Math.max), cell: first.bounds.cell },
    regions: all,
  };
})(window.QuietAscent);

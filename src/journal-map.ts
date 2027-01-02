// Ada's map of Woodland 1, on one 1000 × 1200 page. The way she walks runs up the sheet, so
// what was on her left is on the left. It is what she remembers, not a survey: there is no
// scale, nothing marks where she is, and a place she has not been leaves no gap.
//
// Everything here is authored, then drawn when it is earned. Positions come from the level
// plan, so a landmark that moves takes its drawing and its note with it.
// Woodland 2 is on a second sheet, drawn by the same rules. Whatever has `sheet` is on that one.
function createJournalMapModule(QA: Window['QuietAscent']) {
  const plan = QA.landscape, WIDTH = 1000, HEIGHT = 1200;
  interface MapStretch {
    key: string;
    trail?: string;
    water?: string;
    from: number;
    to: number;
    seen?: number[];
    trees?: [number, number, number, number?][];
    sheet?: string;
  }
  interface MapNoteEntry {
    text: string;
    at: [number, number];
    aside?: boolean;
    sheet?: string;
  }
  const at = (x: number, z: number): [number, number] => [500 + x * 2.95, 565 + z * 2.29];
  const spot = ({ x, z }: XZ, dx = 0, dy = 0): [number, number] => { const [u, v] = at(x, z); return [u + dx, v + dy]; };
  const middle = ({ from, to }: { from: number[]; to: number[] }) => ({ x: (from[0] + to[0]) / 2, z: (from[1] + to[1]) / 2 });
  const [gx, gz] = plan.gorges.redrock[2], [cx, cz] = plan.water.creek.points[10];
  const canyon = { x: gx, z: gz }, creek = { x: cx, z: cz };

  // Lengths of trail and water, by the points they run between in the plan. One is drawn when
  // Ada has been at both its ends, so it never shows a way she hasn't gone. `trees` are
  // [x, y, height, aspen] on the page.
  const stretches: MapStretch[] = [
    { key: 'way-hollow', trail: 'timber', from: 0, to: 5, trees: [[655, 1090, 78], [690, 1108, 60], [485, 1100, 72], [447, 1080, 58], [435, 1020, 68], [620, 1040, 62]] },
    { key: 'way-woods', trail: 'timber', from: 5, to: 10, trees: [[685, 1010, 70], [720, 992, 55], [515, 965, 62], [480, 980, 52]] },
    { key: 'way-down', trail: 'timber', from: 10, to: 15, trees: [[360, 915, 60], [335, 890, 50]] },
    { key: 'way-fork', trail: 'timber', from: 15, to: 22, trees: [[387, 825, 50, 1], [635, 800, 52]] },
    { key: 'way-ford', trail: 'meadow', from: 0, to: 4, trees: [[350, 800, 55, 1]] },
    { key: 'way-shoulder', trail: 'meadow', from: 4, to: 8, trees: [[140, 680, 62, 1], [110, 662, 52, 1]] },
    { key: 'way-tower', trail: 'meadow', from: 8, to: 11 },
    { key: 'way-gorge', trail: 'meadow', from: 11, to: 16, trees: [[45, 470, 55]] },
    { key: 'way-bank', trail: 'ridgeHome', from: 0, to: 4, trees: [[145, 270, 55]] },
    { key: 'way-grove', trail: 'ridgeHome', from: 4, to: 8, trees: [[340, 285, 55, 1], [373, 272, 48, 1]] },
    { key: 'way-tarn', trail: 'ridgeHome', from: 8, to: 11 },
    { key: 'way-mouth', trail: 'canyon', from: 0, to: 3 },
    { key: 'way-rim', trail: 'canyon', from: 3, to: 6 },
    { key: 'way-canyon', trail: 'canyon', from: 6, to: 10 },
    { key: 'way-floor', trail: 'canyon', from: 10, to: 13 },
    { key: 'way-pool', trail: 'canyon', from: 13, to: 17 },
    { key: 'way-out', trail: 'canyon', from: 17, to: 21 },
    // The footbridge is as much of this as the meadow trail sees
    { key: 'creek-ford', water: 'creek', from: 17, to: 19, seen: [18] },
    { key: 'creek-shallows', water: 'creek', from: 17, to: 13 },
    { key: 'creek-bend', water: 'creek', from: 13, to: 10 },
    { key: 'creek-ridge', water: 'creek', from: 10, to: 7 },
    { key: 'creek-fall', water: 'creek', from: 7, to: 3 },
    { key: 'creek-head', water: 'creek', from: 3, to: 1 },
  ];

  // The old forest. Further across, so drawn smaller.
  const over = (x: number, z: number): [number, number] => [540 + x * 1.6, 1150 + (z + 215) * 1.56], there = (name: string, dx = 0, dy = 0): [number, number] => { const p = plan.places![name], [x, y] = over(p[0], p[1]); return [x + dx, y + dy]; };
  for (const stretch of [
    { key: 'on-pass', trail: 'pass', from: 3, to: 4, seen: [1, 4], trees: [[618, 1120, 50], [742, 1060, 56]] },
    { key: 'on-descent', trail: 'pass', from: 4, to: 9, trees: [[610, 1040, 62]] },
    { key: 'on-giants', trail: 'pass', from: 9, to: 14, trees: [[590, 980, 84], [640, 880, 92], [700, 905, 70]] },
    { key: 'on-fork', trail: 'pass', from: 14, to: 18, trees: [[520, 965, 88], [560, 935, 76], [470, 925, 70]] },
    { key: 'on-cabins', trail: 'cabins', from: 0, to: 5, trees: [[742, 1010, 46]] },
    { key: 'on-station', trail: 'station', from: 0, to: 4, trees: [[560, 860, 66]] },
    { key: 'on-wires', trail: 'station', from: 4, to: 8, trees: [[546, 770, 60]] },
    { key: 'on-climb', trail: 'climb', from: 0, to: 4, trees: [[724, 662, 52]] },
    { key: 'on-corners', trail: 'climb', from: 4, to: 9, trees: [[690, 560, 48], [800, 590, 52]] },
    { key: 'on-top', trail: 'climb', from: 9, to: 14, trees: [[740, 490, 40]] },
    { key: 'on-shoulder', trail: 'rim', from: 0, to: 5, trees: [[735, 330, 44]] },
    { key: 'on-rim', trail: 'rim', from: 5, to: 10, trees: [[640, 290, 42]] },
    { key: 'on-brink', trail: 'brink', from: 0, to: 4 },
    { key: 'on-bend', trail: 'lake', from: 0, to: 4, trees: [[440, 890, 70]] },
    { key: 'on-shade', trail: 'lake', from: 4, to: 8, trees: [[400, 740, 60], [355, 690, 56]] },
    { key: 'on-shore', trail: 'lake', from: 8, to: 12 },
    { key: 'on-ledge', trail: 'oldWay', from: 0, to: 6 },
    { key: 'on-brow', trail: 'oldWay', from: 6, to: 10 },
    { key: 'on-beck', water: 'beck', from: 4, to: 7, seen: [5] },
    { key: 'on-hollow', trail: 'oldHollow', from: 0, to: 4 },
    { key: 'on-ridge', trail: 'oldShore', from: 0, to: 5 },
    { key: 'on-round', trail: 'oldShore', from: 5, to: 13 },
  ] as MapStretch[]) stretches.push({ ...stretch, sheet: 'chart2' });
  const points = ({ trail, water }: MapStretch): number[][] => trail ? plan.trails[trail] : plan.water[water!].points;

  // The same shape as Journal.places. Each call starts a fresh walk, with nowhere been yet.
  function walks() {
    return stretches.map(stretch => {
      const line = points(stretch), been = new Set<number>(), reach = stretch.water ? 14 : 8;
      const ends = stretch.seen || [stretch.from, stretch.to];
      return { key: stretch.key, near(p: XZ) {
        for (const i of ends) if (Math.hypot(p.x - line[i][0], p.z - line[i][1]) < reach) been.add(i);
        return been.size === ends.length;
      } };
    });
  }

  function drawStretch(s: JournalPencil, stretch: MapStretch) {
    const { pine, aspen } = QA.sketchParts, [a, b] = [stretch.from, stretch.to].sort((m, n) => m - n);
    for (const [x, y, h, gold] of stretch.trees || []) (gold ? aspen : pine)(s, x, y, h);
    const line = QA.Sketch.trace(points(stretch).slice(a, b + 1).flatMap(([x, z]) => (stretch.sheet ? over : at)(x, z)), { step: 4 });
    if (stretch.trail) {
      for (let i = 0; i + 1 < line.length; i += 7) s.line(line.slice(i, i + 5).flat(), { w: 4.6, wobble: .8 });
      return;
    }
    for (const side of [-7, 7]) s.line(line.map(([x, y], i: number) => {
      const [px, py] = line[Math.max(0, i - 1)], [qx, qy] = line[Math.min(line.length - 1, i + 1)], len = Math.hypot(qx - px, qy - py) || 1;
      return [x - (qy - py) / len * side, y + (qx - px) / len * side];
    }).filter((_, i: number, all) => i % 4 === 0 || i === all.length - 1).flat(), { w: 2.2 });
  }

  // Small drawings, by the journal page that earns them.
  const landmarks: Record<string, (s: JournalPencil) => void> = {
    overlook(s) { const [x, y] = spot(plan.overlook, 124, -18); QA.sketchParts.bench(s, x, y, 80); },
    tower(s) { const [x, y] = spot(plan.tower, 60, -19); QA.sketchParts.tower(s, x, y, 116); QA.sketchParts.tuft(s, x - 22, y + 6, 12); QA.sketchParts.tuft(s, x + 22, y + 4, 12); },
    bridge(s) {
      const [a, b] = [plan.bridge.from, plan.bridge.to].map((p: number[]) => at(p[0], p[1])), dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), [nx, ny] = [-dy / len * 8, dx / len * 8];
      for (const k of [-1, 1]) s.line([a[0] + nx * k, a[1] + ny * k, b[0] + nx * k, b[1] + ny * k], { w: 3 });
      for (let t = .05; t < 1; t += .09) if (!plan.bridge.gaps.some(([from, to]: number[]) => t > from && t < to)) {
        const x = a[0] + dx * t, y = a[1] + dy * t;
        s.line([x - nx, y - ny, x + nx, y + ny], { w: 2.6, wobble: .4 });
      }
    },
    canyon(s) {
      const [x, y] = spot(canyon);
      for (const wall of [[x - 24, y - 76, x - 10, y - 112, x - 13, y - 152], [x + 112, y - 24, x + 120, y - 80, x + 110, y - 138]]) {
        s.line(wall, { w: 4 });
        for (const t of [0, .5, 1, 1.5, 2]) {
          const i = Math.min(1, t | 0) * 2, k = t - i / 2, u = wall[i] + (wall[i + 2] - wall[i]) * k, v = wall[i + 1] + (wall[i + 3] - wall[i + 1]) * k;
          s.line([u, v, u + (wall[0] > x ? 18 : -18), v + 9], { w: 2.4, wobble: .5 });
        }
      }
    },
    falls(s) {
      const [x, y] = spot(plan.falls, 75, 12);
      s.line([x - 52, y - 42, x - 36, y - 78, x - 12, y - 92], { w: 3.4 }).line([x + 12, y - 92, x + 34, y - 84, x + 46, y - 30], { w: 3.4 });
      QA.sketchParts.falls(s, x, y - 90, y - 46, y, 26);
    },
    cave(s) { const [x, y] = spot(plan.falls, 106, 12); s.shape([x - 8, y, x - 7, y - 20, x, y - 27, x + 8, y - 20, x + 9, y], '#2b2830', { strength: 2 }); },
    camp(s) {
      const [x, y] = spot(plan.camp, 84, -30);
      s.shape([x - 32, y, x - 2, y - 40, x + 30, y - 2], '#e58a4e', { curve: false, w: 3.6 }).line([x - 2, y - 40, x - 9, y - 1], { w: 2.6 }).line([x - 2, y - 40, x + 7, y - 1], { w: 2.6 });
    },
  };

  // Ada draws the lake the first time she is beside it.
  const outline = (): number[] => { const { pts } = plan.lakes![0]; return pts.flatMap(([x, z]: number[]) => over(x, z)); };
  const landmarks2: Record<string, (s: JournalPencil) => void> = {
    pass(s) { const [x, y] = there('pass'); for (const k of [-1, 1]) s.line([x + k * 74, y + 26, x + k * 46, y - 22, x + k * 20, y + 20], { w: 3.4 }).line([x + k * 46, y - 20, x + k * 40, y + 16], { w: 2, faint: true }); },
    cabins(s) { for (const [x, z, k] of [[184, -374, 1], [166, -374, .8], [194, -351, .85]]) { const [u, v] = over(x, z); QA.sketchParts.house(s, u - 12, v + 8, 34 * k, 18 * k, 15 * k, { door: 0, chimney: k === 1 ? .6 : 0 }); } },
    station(s) { const [x, y] = there('station', -6, 4); QA.sketchParts.house(s, x, y, 74, 24, 22, { door: .4, chimney: .25, pitch: .5, roof: '#4e6069' }); },
    view(s) { const [x, y] = there('overlook', 52, -14); QA.sketchParts.bench(s, x, y, 62); },
    lake(s) {
      const edge = outline(), [x, y] = there('island'); s.line(edge, { close: true, w: 3.6 }); for (const [u, v, r] of [[-44, 92, 18], [52, 60, 16], [8, 128, 20], [-20, -66, 15], [70, -20, 14]]) QA.sketchParts.ripples(s, [[x + u, y + v, r]]);
      const a = over(plan.pier!.from[0], plan.pier!.from[1]), b = over(plan.pier!.from[0] - 8, plan.pier!.from[1] - 15); for (const k of [-4, 4]) s.line([a[0] + k, a[1], b[0] + k, b[1]], { w: 2.8 });
    },
    island(s) { const [x, y] = there('island'); s.line([x - 26, y + 6, x - 18, y - 12, x + 4, y - 18, x + 24, y - 6, x + 22, y + 12, x - 4, y + 18], { close: true, w: 3 }); QA.sketchParts.pine(s, x + 10, y + 4, 34); s.line([x - 10, y + 4, x - 14, y - 10, x - 26, y - 18, x - 27, y - 30], { w: 3 }).line([x - 40, y - 28, x - 27, y - 34, x - 14, y - 28], { w: 2.6 }); },
    box(s) { const [x, y] = there('island', -8, 10); s.line([x - 6, y - 6, x + 6, y + 6], { w: 4 }).line([x + 6, y - 6, x - 6, y + 6], { w: 4 }); },
    rock(s) { const [x, y] = there('splitRock', 0, -4); s.shape([x - 24, y + 10, x - 22, y - 12, x - 6, y - 20, x - 3, y + 10], '#9a97a0', { curve: false, w: 3.4 }).shape([x + 4, y + 10, x + 6, y - 20, x + 22, y - 12, x + 25, y + 10], '#9a97a0', { curve: false, w: 3.4 }); QA.sketchParts.pine(s, x, y - 16, 46); },
    ravine(s) { const line = plan.gorges.ravine.slice(3, 11) as [number, number][]; for (const k of [-1, 1]) { const edge = line.map(([x, z]) => over(x + k * 15, z)); s.line(edge.flat(), { w: 3.4 }); for (const [u, v] of QA.Sketch.trace(edge.flat(), { step: 13 }) as [number, number][]) s.line([u, v, u - k * 9, v + 5], { w: 2, wobble: .3 }); } },
    upper(s) { const [x, y] = there('oldStation', -8, 2); QA.sketchParts.house(s, x, y, 34, 18, 16, { door: .5, chimney: 0, roof: '#59615a' }); },
    rim(s) {
      const [x, y] = there('lip'); s.line([x - 190, y - 26, x - 110, y - 14, x - 50, y - 26, x, y - 12, x + 60, y - 24, x + 130, y - 12, x + 220, y - 30], { w: 4 }); for (let i = 0; i < 15; i++) { const u = x - 180 + i * 27; s.line([u, y - 22 + s.vary(5), u + 4, y - 44 - s.rand() * 16], { w: 2.2, wobble: .5 }); }
      const [u, v] = there('camp', -44, 10); s.shape([u - 20, v, u - 1, v - 26, u + 19, v - 1], '#e58a4e', { curve: false, w: 3 }).line([u - 1, v - 26, u - 6, v], { w: 2 });
    },
  };

  // A note for every page in the journal, by where it belongs. Several can share a place.
  // `aside` is written smaller, under the name of the place.
  const notes: Record<string, MapNoteEntry> = {
    overlook: { text: 'Hemlock Point', at: spot(plan.overlook, 292, -18) },
    june: { text: 'met June', at: spot(plan.overlook, 272, 30), aside: true },
    tower: { text: 'radio tower', at: spot(plan.tower, 146, 12) },
    rowan: { text: 'met Rowan', at: spot(plan.tower, 146, 57), aside: true },
    creek: { text: 'up the creek', at: spot(creek, 158, -12) },
    canyon: { text: 'Redrock Canyon', at: spot(canyon, -94, -46) },
    falls: { text: 'the falls', at: spot(plan.falls, -190, -30) },
    cave: { text: 'behind the water', at: spot(plan.falls, -196, 18), aside: true },
    map: { text: 'somebody’s map', at: spot(plan.falls, -194, 62), aside: true },
    bridge: { text: 'rope bridge', at: spot(middle(plan.bridge), 146, 22) },
    camp: { text: 'Cinder Ridge', at: spot(plan.camp, 142, -98) },
  };
  for (const [key, text, pos, aside] of [
    ['pass', 'over the pass', there('pass', 190, 6)], ['cabins', 'the cabins', there('cabins', 30, 62)], ['tomas', 'met Tomas', there('cabins', 30, 106), 1],
    ['station', 'ranger station', there('station', 210, -4)], ['split', 'the 1938 crew', there('station', 206, 42), 1], ['before', 'the lake, 1931', there('station', 206, 84), 1],
    ['view', 'the long view', there('overlook', 70, -62)], ['island', 'the island', there('island', 250, -84)], ['box', 'a tin box', there('island', 250, -36), 1], ['family', '“Lake, August”', there('island', 264, 6), 1],
    ['lake', 'the lake', there('dock', 176, -58)], ['ines', 'met Ines', there('dock', 180, -12), 1], ['rock', 'split rock', there('splitRock', 134, -48)],
    ['ravine', 'the ravine', there('splitRock', 50, 140)], ['upper', 'old station', there('oldStation', -48, 64)], ['rangers', 'forty crates', there('oldStation', -46, 108), 1], ['rim', 'Canyon Rim', there('camp', 150, -18)],
  ] as [string, string, [number, number], number?][]) notes[key] = { text, at: pos, aside: !!aside, sheet: 'chart2' };

  // What there is to draw, given what Ada knows. The page she starts with has one thing on it.
  const marks = (known: Record<string, unknown>, chart = 'chart'): { key: string; draw: (s: JournalPencil) => void }[] => chart === 'chart' ? [
    { key: 'start', draw(s: JournalPencil) {
      const [x, y] = spot(plan.start);
      s.line([x - 9, y - 8, x + 9, y + 10], { w: 4 }).line([x + 9, y - 9, x - 8, y + 9], { w: 4 }).write('started here', x + 26, y + 30, { size: 42 });
    } },
    ...stretches.filter(({ key, sheet }) => known[key] && !sheet).map(stretch => ({ key: stretch.key, draw: (s: JournalPencil) => drawStretch(s, stretch) })),
    ...Object.entries(landmarks).filter(([key]) => known[key]).map(([key, draw]) => ({ key, draw })),
  ] : [
    ...stretches.filter(({ key, sheet }) => known[key] && sheet).map(stretch => ({ key: stretch.key, draw: (s: JournalPencil) => drawStretch(s, stretch) })),
    ...Object.entries(landmarks2).filter(([key]) => known[key]).map(([key, draw]) => ({ key, draw })),
  ];

  return { WIDTH, HEIGHT, stretches, walks, notes, marks };
}
window.QuietAscent.journalMap = createJournalMapModule(window.QuietAscent);

// Ada's map of Woodland 1, on one 1000 × 1200 page. The way she walks runs up the sheet, so
// what was on her left is on the left. It is what she remembers, not a survey: there is no
// scale, nothing marks where she is, and a place she has not been leaves no gap.
//
// Everything here is authored, then drawn when it is earned. Positions come from the level
// plan, so a landmark that moves takes its drawing and its note with it.
// Another level needs its own `stretches`, `landmarks` and `notes`.
(function (QA) {
  const plan = QA.landscape, WIDTH = 1000, HEIGHT = 1200;
  const at = (x, z) => [500 + x * 2.95, 565 + z * 2.29];
  const spot = ({ x, z }, dx = 0, dy = 0) => { const [u, v] = at(x, z); return [u + dx, v + dy]; };
  const middle = ({ from, to }) => ({ x: (from[0] + to[0]) / 2, z: (from[1] + to[1]) / 2 });
  const [gx, gz] = plan.gorges.redrock[2], [cx, cz] = plan.water.creek.points[10];
  const canyon = { x: gx, z: gz }, creek = { x: cx, z: cz };

  // Lengths of trail and water, by the points they run between in the plan. One is drawn when
  // Ada has been at both its ends, so it never shows a way she hasn't gone. `trees` are
  // [x, y, height, aspen] on the page.
  const stretches = [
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
  const points = ({ trail, water }) => trail ? plan.trails[trail] : plan.water[water].points;

  // The same shape as Journal.places. Each call starts a fresh walk, with nowhere been yet.
  function walks() {
    return stretches.map(stretch => {
      const line = points(stretch), been = new Set(), reach = stretch.water ? 14 : 8;
      const ends = stretch.seen || [stretch.from, stretch.to];
      return { key: stretch.key, near(p) {
        for (const i of ends) if (Math.hypot(p.x - line[i][0], p.z - line[i][1]) < reach) been.add(i);
        return been.size === ends.length;
      } };
    });
  }

  function drawStretch(s, stretch) {
    const { pine, aspen } = QA.sketchParts, [a, b] = [stretch.from, stretch.to].sort((m, n) => m - n);
    for (const [x, y, h, gold] of stretch.trees || []) (gold ? aspen : pine)(s, x, y, h);
    const line = QA.Sketch.trace(points(stretch).slice(a, b + 1).flatMap(([x, z]) => at(x, z)), { step: 4 });
    if (stretch.trail) {
      for (let i = 0; i + 1 < line.length; i += 7) s.line(line.slice(i, i + 5).flat(), { w: 4.6, wobble: .8 });
      return;
    }
    for (const side of [-7, 7]) s.line(line.map(([x, y], i) => {
      const [px, py] = line[Math.max(0, i - 1)], [qx, qy] = line[Math.min(line.length - 1, i + 1)], len = Math.hypot(qx - px, qy - py) || 1;
      return [x - (qy - py) / len * side, y + (qx - px) / len * side];
    }).filter((_, i, all) => i % 4 === 0 || i === all.length - 1).flat(), { w: 2.2 });
  }

  // Small drawings, by the journal page that earns them.
  const landmarks = {
    overlook(s) { const [x, y] = spot(plan.overlook, 124, -18); QA.sketchParts.bench(s, x, y, 80); },
    tower(s) { const [x, y] = spot(plan.tower, 60, -19); QA.sketchParts.tower(s, x, y, 116); QA.sketchParts.tuft(s, x - 22, y + 6, 12); QA.sketchParts.tuft(s, x + 22, y + 4, 12); },
    bridge(s) {
      const [a, b] = [plan.bridge.from, plan.bridge.to].map(p => at(...p)), dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), [nx, ny] = [-dy / len * 8, dx / len * 8];
      for (const k of [-1, 1]) s.line([a[0] + nx * k, a[1] + ny * k, b[0] + nx * k, b[1] + ny * k], { w: 3 });
      for (let t = .05; t < 1; t += .09) if (!plan.bridge.gaps.some(([from, to]) => t > from && t < to)) {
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

  // A note for every page in the journal, by where it belongs. Several can share a place.
  // `aside` is written smaller, under the name of the place.
  const notes = {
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

  // What there is to draw, given what Ada knows. The page she starts with has one thing on it.
  const marks = known => [
    { key: 'start', draw(s) {
      const [x, y] = spot(plan.start);
      s.line([x - 9, y - 8, x + 9, y + 10], { w: 4 }).line([x + 9, y - 9, x - 8, y + 9], { w: 4 }).write('started here', x + 26, y + 30, { size: 42 });
    } },
    ...stretches.filter(({ key }) => known[key]).map(stretch => ({ key: stretch.key, draw: s => drawStretch(s, stretch) })),
    ...Object.entries(landmarks).filter(([key]) => known[key]).map(([key, draw]) => ({ key, draw })),
  ];

  QA.journalMap = { WIDTH, HEIGHT, stretches, walks, notes, marks };
})(window.QuietAscent);

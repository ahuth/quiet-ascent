// What Ada draws in the old forest. Same pencil, same sheet, same rule as js/sketches.js: each
// one follows what can be seen at that spot.
function createSketches2Module(QA: Window['QuietAscent']) {
  const { C, oval, place, summit, pine, aspen, woods, tuft, fern, stone, ripples, flecks, face, tower, bench } = QA.sketchParts;

  // A giant, mostly trunk. The top is off the sheet.
  function giant(s: JournalPencil, x: number, y: number, r: number, top = -20) {
    const edge = [x - r * 1.9, y + 6, x - r * 1.15, y - r * .5, x - r * .92, y - r * 2, x - r * .8, (y + top) / 2, x - r * .68, top, x + r * .66, top, x + r * .8, (y + top) / 2, x + r * .95, y - r * 2, x + r * 1.2, y - r * .5, x + r * 2, y + 8];
    s.rub(edge).wash(edge, C.wood, { strength: 1.1 }).line(edge.slice(0, 10), { w: 4 }).line(edge.slice(10), { w: 4 });
    for (let i = 0; i < Math.max(4, r / 7); i++) { const u = x + r * (-.66 + 1.35 * (i + .5) / Math.max(4, r / 7)); let v = y - r * .2; while (v > top + 30) { const long = 50 + 120 * s.rand(); s.line([u + s.vary(3), v, u + s.vary(6), v - long / 2, u + s.vary(4), Math.max(top, v - long)], { w: 2.1, faint: s.rand() < .5 }); v -= long + 20 + 50 * s.rand(); } }
    s.hatch([x + r * .2, top, x + r * .66, top, x + r * .8, (y + top) / 2, x + r * .95, y - r * 2, x + r * 1.1, y, x + r * .3, y], { gap: 10, slant: 1.3 });
    for (const k of [-1.4, -.5, .5, 1.5]) s.line([x + r * k * .6, y - r * .5, x + r * k, y - r * .05, x + r * k * 1.5, y + r * .22], { w: 2.6 });
  }

  // A small building, seen at a corner. x is the corner nearest, w the long wall, d the gable end.
  function house(s: JournalPencil, x: number, y: number, w: number, d: number, h: number, { roof = C.pine, wall = C.wood, pitch = .62, door = .5, windows = Array<number>(), chimney = .8, side = 1 } = {}) {
    const X = (u: number) => x + side * u, drop = w * .07, far = d * .12, peak = h + d * pitch;
    const front = [X(0), y, X(0), y - h, X(w), y - h + drop * .3, X(w), y - drop], gable = [X(0), y, X(-d), y - far, X(-d), y - h - far * .2, X(-d * .5), y - peak, X(0), y - h];
    if (chimney) s.shape([X(w * chimney), y - peak + 14, X(w * chimney), y - peak - h * .42, X(w * chimney + w * .09), y - peak - h * .42, X(w * chimney + w * .09), y - peak + 20], C.rock, { curve: false });
    s.shape(front, wall, { curve: false, w: 3.4 }).shape(gable, wall, { curve: false, w: 3.4, strength: 1.3 });
    s.shape([X(w * .02 + d * .06), y - h + 12, X(-d * .5), y - peak - 6, X(w - d * .42), y - peak + 2, X(w + d * .1), y - h + 14], roof, { curve: false, w: 3.8, strength: 1.2 });
    for (let i = 1; i < 4; i++) s.line([X(-d * .5 + d * .14 * i), y - peak - 6 + (peak - h + 18) * i / 4, X(w - d * .42 + d * .13 * i), y - peak + 2 + (peak - h + 12) * i / 4], { w: 1.6, faint: true });
    s.line([X(-d * .5), y - peak - 6, X(-d * 1.08), y - h - far * .2 + 14], { w: 3.6 });
    for (let i = 1; i < 5; i++) s.line([X(4), y - h * i / 5, X(w - 4), y - h * i / 5 - drop * (1 - i / 5) * .8], { w: 1.4, faint: true });
    if (door) s.shape([X(w * door), y - drop * door, X(w * door), y - h * .72, X(w * door + h * .36), y - h * .72, X(w * door + h * .36), y - drop * door - 2], C.dark, { curve: false, strength: 1.6, w: 2.8 });
    for (const t of windows) { const u = w * t, v = y - h * .66, k = h * .3; s.shape([X(u), v + k, X(u), v, X(u + k), v, X(u + k), v + k], C.dark, { curve: false, w: 2.6, strength: 1.1 }).line([X(u + k / 2), v, X(u + k / 2), v + k], { w: 1.8 }).line([X(u), v + k / 2, X(u + k), v + k / 2], { w: 1.8 }); }
  }
  function smoke(s: JournalPencil, x: number, y: number, h: number) { s.line([x, y, x - 10, y - h * .25, x + 14, y - h * .5, x - 4, y - h * .75, x + 20, y - h], { w: 2.4, faint: true }).line([x + 9, y, x + 4, y - h * .28, x + 28, y - h * .55, x + 12, y - h * .8], { w: 2, faint: true }); }
  function wire(s: JournalPencil, a: number[], b: number[], sag: number) { s.line([...a, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + sag, ...b], { w: 1.8 }); }
  // Still water holds things the other way up, in broken strokes.
  function mirrored(s: JournalPencil, x0: number, x1: number, y: number, h: number, count = 40) { for (let i = 0; i < count; i++) { const u = x0 + (x1 - x0) * s.rand(), v = y + 8 + h * s.rand() ** 1.4, w = 14 + 40 * s.rand(); s.line([u - w, v, u + w, v + s.vary(1.5)], { w: 2, faint: s.rand() < .5, wobble: .5 }); } }
  function boat(s: JournalPencil, x: number, y: number, k: number) {
    s.shape([x - 120 * k, y - 26 * k, x - 104 * k, y + 14 * k, x - 50 * k, y + 32 * k, x + 50 * k, y + 32 * k, x + 104 * k, y + 8 * k, x + 138 * k, y - 36 * k, x + 60 * k, y - 20 * k, x - 50 * k, y - 18 * k], '#3e7f7c', { w: 3.8, strength: 1.3 });
    s.line([x - 112 * k, y - 12 * k, x - 20 * k, y - 4 * k, x + 80 * k, y - 8 * k, x + 128 * k, y - 26 * k], { w: 2.2 });
    for (const u of [-52, 12, 70]) s.line([x + u * k, y - 20 * k, x + (u + 20) * k, y - 4 * k], { w: 3 });
    s.line([x - 30 * k, y - 22 * k, x + 90 * k, y - 62 * k, x + 176 * k, y - 78 * k], { w: 3.2 }).shape([x + 160 * k, y - 86 * k, x + 212 * k, y - 96 * k, x + 214 * k, y - 82 * k, x + 164 * k, y - 70 * k], '#3e7f7c', { curve: false });
  }
  function bentPine(s: JournalPencil, x: number, y: number, k: number) {
    s.line([x, y, x - 14 * k, y - 60 * k, x - 64 * k, y - 104 * k, x - 130 * k, y - 138 * k, x - 166 * k, y - 196 * k, x - 160 * k, y - 270 * k], { w: 7 }).line([x + 22 * k, y, x + 8 * k, y - 70 * k, x - 46 * k, y - 122 * k, x - 112 * k, y - 156 * k, x - 146 * k, y - 204 * k, x - 150 * k, y - 270 * k], { w: 4 });
    s.hatch([x, y, x + 22 * k, y, x + 8 * k, y - 70 * k, x - 46 * k, y - 122 * k, x - 64 * k, y - 104 * k, x - 14 * k, y - 60 * k], { gap: 7 });
    for (const [u, v, r] of [[-96, 226, 62], [-222, 218, 66], [-120, 290, 70], [-206, 300, 54], [-158, 346, 48]]) { const pad = [x + (u - r) * k, y - v * k, x + (u - r * .6) * k, y - (v + 20) * k, x + u * k, y - (v + 26) * k, x + (u + r * .7) * k, y - (v + 16) * k, x + (u + r) * k, y - (v - 4) * k, x + u * k, y - (v - 14) * k]; s.shape(pad, C.pine, { strength: 1.5, w: 2.6 }); for (let i = 0; i < 7; i++) { const a = x + (u + r * (-.8 + .26 * i)) * k; s.line([a, y - (v + 12) * k, a + 5, y - (v - 2) * k], { w: 1.8 }); } }
    for (const d of [-1, 1]) s.line([x + 10 * k, y - 14 * k, x + 10 * k + d * 50 * k, y + 6, x + 10 * k + d * 92 * k, y + 14], { w: 3.4 });
  }

  Object.assign(QA.sketches, {
    pass(s: JournalPencil) {
      // Back the way she came
      s.line([15, 300, 120, 262, 230, 284, 350, 240, 470, 276, 610, 246, 760, 282, 985, 238], { w: 2.2 }).wash([15, 300, 120, 262, 230, 284, 350, 240, 470, 276, 610, 246, 760, 282, 985, 238, 985, 330, 15, 340], C.purple, { strength: .55 });
      s.line([140, 372, 300, 338, 440, 318, 560, 330, 720, 372], { w: 2.6 }).wash([140, 372, 300, 338, 440, 318, 560, 330, 720, 372, 720, 440, 140, 440], C.dry, { strength: .9 });
      tower(s, 446, 320, 130); woods(s, 170, 740, (x: number) => 404 + 8 * Math.sin(x / 50), 54, { gap: .4, gold: .4 });
      const left = [15, 250, 110, 330, 220, 440, 330, 520, 420, 600, 15, 640], right = [985, 210, 880, 300, 790, 420, 700, 510, 610, 596, 985, 640];
      s.shape(left, C.rock, { curve: false, w: 3.6 }).shape(right, C.rock, { curve: false, w: 3.6 }); s.hatch([15, 260, 210, 440, 400, 596, 15, 620], { curve: false, slant: 1.2, gap: 15 }); s.hatch([985, 230, 870, 320, 780, 450, 860, 600, 985, 610], { curve: false, slant: -1.2, gap: 15 });
      pine(s, 96, 402, 190); pine(s, 180, 470, 150); pine(s, 890, 380, 200); pine(s, 812, 470, 140);
      const ground = [15, 612, 250, 584, 500, 572, 760, 584, 985, 606, 985, 692, 15, 692]; s.rub(ground).wash(ground, C.grass).line(ground.slice(0, 10), { w: 3.4 });
      s.line([470, 574, 450, 620, 480, 692], { w: 2.4 }).line([540, 574, 552, 620, 620, 692], { w: 2.4 });
      for (const [y, r] of [[628, 42], [600, 34], [576, 27], [556, 20], [540, 13]]) stone(s, 690, y, r);
      tuft(s, 250, 650, 40); tuft(s, 860, 660, 44); fern(s, 120, 660, 54); flecks(s, 200, 420, 610, 680, 9);
      s.write('I was up there!', 560, 200, { size: 50 }).line([604, 214, 560, 226, 492, 214], { w: 2.2 }).line([508, 202, 490, 214, 508, 226], { w: 2.2 });
    },

    cabins(s: JournalPencil) {
      woods(s, 20, 985, (x: number) => 330 + 14 * Math.sin(x / 130), 220, { gap: .24, gold: .18 });
      const field = [15, 420, 300, 400, 640, 404, 985, 418, 985, 692, 15, 692]; s.rub(field).wash(field, C.grass).line(field.slice(0, 8), { w: 2.6 });
      house(s, 690, 470, 170, 84, 74, { roof: '#4e6069', wall: C.rock, windows: [.2, .68], door: 0, chimney: .5 });
      house(s, 250, 560, 300, 150, 116, { windows: [.12, .76], door: .42, chimney: .68 }); smoke(s, 462, 342, 190);
      // The porch, with a gap in it
      s.line([236, 566, 560, 546], { w: 4 }).line([250, 592, 576, 570], { w: 4 }); for (let i = 0; i < 12; i++) if (i !== 7 && i !== 8) s.line([244 + i * 27, 566 - i * 1.7, 256 + i * 27, 592 - i * 1.7], { w: 2 });
      // Somebody's washing
      for (const x of [650, 930]) s.line([x, 640, x + 2, 490], { w: 4 }); wire(s, [652, 498], [932, 498], 26);
      for (const [x, w, h, tone] of [[690, 44, 54, '#f3efe2'], [746, 30, 70, C.water], [790, 24, 30, C.red], [828, 50, 48, C.aspen], [892, 26, 56, C.red]] as [number, number, number, string][]) s.shape([x, 514, x + w, 516, x + w - 3, 516 + h, x + 3, 512 + h], tone, { curve: false, w: 2.6 });
      for (const [x, y] of [[120, 640], [205, 664], [70, 596]]) s.shape([x - 20, y, x - 18, y - 30, x + 20, y - 30, x + 20, y], C.wood, { curve: false }).shape(oval(x + 1, y - 31, 19, 8), C.aspen, { w: 2.2 });
      flecks(s, 300, 960, 600, 680, 20); tuft(s, 420, 666, 34); tuft(s, 590, 670, 38);
    },

    tomas(s: JournalPencil) {
      const skin = '#c48a66', hair = '#3b2f2c', coat = '#9a5a44', hat = '#c19a58';
      s.shape([310, 690, 322, 590, 364, 516, 430, 484, 500, 476, 570, 484, 636, 516, 678, 590, 690, 690], coat, { w: 4, strength: 1.1 }); s.line([500, 510, 502, 690], { w: 2.6 }); for (const y of [552, 610, 664]) s.line(oval(516, y, 6, 6, 7), { close: true, w: 2 });
      for (const k of [-1, 1]) s.line([500, 500, 500 + k * 44, 540, 500 + k * 62, 498], { w: 3 });
      s.hatch([604, 524, 640, 528, 680, 600, 684, 688, 610, 688], { curve: false, gap: 10 });
      const head = [366, 300, 376, 240, 430, 218, 500, 212, 570, 218, 624, 240, 634, 300, 620, 376, 572, 426, 500, 442, 428, 426, 380, 376];
      for (const k of [-1, 1]) s.shape(oval(500 + k * 138, 322, 18, 28), skin); s.shape(head, skin, { w: 4, strength: .9 });
      s.shape([390, 262, 380, 300, 372, 290, 368, 236, 430, 200, 570, 200, 632, 236, 628, 292, 618, 300, 608, 262], hair, { strength: 1.5, w: 2.6 });
      s.shape([270, 226, 340, 196, 500, 184, 660, 196, 730, 226, 660, 252, 500, 260, 340, 252], hat, { w: 4 }).shape([368, 202, 380, 126, 430, 92, 500, 84, 570, 92, 620, 126, 632, 202, 500, 192], hat, { w: 4 }); s.shape([368, 202, 372, 172, 500, 158, 628, 172, 632, 202, 500, 192], coat, { w: 2.8, strength: 1.4 });
      face(s, 500, 326, { blush: '#b06a50', smile: 28 }); for (const k of [-1, 1]) s.line(oval(500 + k * 52, 326, 36, 33, 12), { close: true, w: 2.8 }); s.line([464 + 24, 322, 512, 322], { w: 2.4 });
      for (const [x, y, k] of [[440, 384, -1], [560, 384, 1]]) s.shape([500, 374, x, y - 8, x + k * 20, y + 8, x, y + 10, 500, 390], hair, { strength: 1.6, w: 2 });
      // A board over one shoulder, and it has a bend in it
      s.shape([40, 560, 300, 500, 560, 452, 820, 420, 968, 412, 970, 446, 820, 456, 560, 490, 300, 538, 46, 600], C.aspen, { w: 3.8, strength: .8 }); s.line([70, 574, 300, 520, 560, 472, 820, 440, 950, 430], { w: 1.8, faint: true }).line([200, 548, 330, 520], { w: 1.8 });
      s.shape([640, 470, 672, 446, 706, 452, 718, 486, 700, 512, 660, 510], skin, { w: 3 }); for (const y of [464, 478, 492]) s.line([690, y, 716, y + 3], { w: 2 });
      s.write('has lost count', 30, 84, { size: 52 }).write('of the boards', 44, 138, { size: 52 });
    },

    station(s: JournalPencil) {
      woods(s, 20, 985, (x: number) => 300 + 10 * Math.sin(x / 90), 200, { gap: .25, gold: .12 }); giant(s, 930, 560, 40); giant(s, 60, 520, 34);
      const yard = [15, 540, 260, 520, 600, 516, 985, 560, 985, 692, 15, 692]; s.rub(yard).wash(yard, C.grass).line([15, 540, 90, 532], { w: 2.6 });
      house(s, 270, 540, 560, 150, 126, { roof: '#4e6069', wall: C.red, pitch: .5, door: 0, windows: [.08, .46, .62, .78, .9], chimney: .3 });
      // The porch along the front
      s.shape([300, 432, 292, 406, 690, 392, 706, 420], '#4e6069', { curve: false, w: 3.4 }); for (const x of [306, 394, 560, 640, 698]) s.shape([x, 556 - (x - 300) * .05, x, 430, x + 11, 430, x + 11, 556 - (x - 300) * .05], '#e9dcc0', { curve: false, w: 2.6 });
      s.shape([292, 556, 712, 534, 716, 552, 294, 576], C.wood, { curve: false }); for (const i of [0, 1, 2]) s.line([424 - i * 5, 568 + i * 15, 540 + i * 5, 562 + i * 15], { w: 4 });
      s.shape([440, 404, 540, 400, 540, 424, 440, 428], '#e9dcc0', { curve: false, w: 2.6 }); s.line([452, 416, 528, 412], { w: 3 });
      // Flag, pole and the line coming in
      s.line([176, 640, 172, 190], { w: 4.4 }); s.shape([174, 200, 236, 206, 262, 198, 258, 250, 220, 256, 174, 246], C.pine, { w: 3 });
      s.line([860, 600, 866, 130], { w: 5 }).line([826, 160, 902, 156], { w: 4 }).line([832, 190, 898, 186], { w: 3.4 }); for (const y of [158, 188]) { wire(s, [834, y], [752, 372], 30); wire(s, [894, y], [985, y - 40], 14); }
      const path = [400, 692, 430, 650, 440, 612, 540, 606, 560, 650, 620, 692]; s.rub(path).wash(path, C.trail).line(path.slice(0, 6)).line(path.slice(6));
      for (const i of [0, 1]) s.shape([690, 632 - i * 24, 860, 622 - i * 24, 862, 644 - i * 24, 692, 654 - i * 24], C.wood, { curve: false }).shape(oval(690, 643 - i * 24, 8, 12), C.aspen, { w: 2.2 });
      tuft(s, 300, 660, 34); tuft(s, 90, 640, 40); flecks(s, 210, 380, 600, 680, 10);
      s.write('anyone home?', 360, 66, { size: 54 });
    },

    view(s: JournalPencil) {
      s.line([15, 236, 130, 214, 260, 226, 400, 196, 560, 216, 720, 190, 880, 212, 985, 196], { w: 2.2 }).wash([15, 236, 130, 214, 260, 226, 400, 196, 560, 216, 720, 190, 880, 212, 985, 196, 985, 270, 15, 280], C.purple, { strength: .55 });
      tower(s, 640, 236, 66); woods(s, 20, 985, (x: number) => 286 + 10 * Math.sin(x / 120), 44, { gap: .4, gold: .2 }); woods(s, 480, 985, (x: number) => 340 + 12 * Math.sin(x / 80), 66, { gap: .36, gold: .25 });
      // The lake with its island, the roofs in their clearing
      const lake = [36, 372, 120, 346, 250, 338, 380, 350, 440, 378, 380, 412, 240, 426, 110, 414]; s.rub(lake).wash(lake, C.water, { strength: 1.2 }).line(lake, { close: true, w: 2.6 }); mirrored(s, 80, 390, 352, 50, 16);
      const island = [176, 384, 200, 366, 240, 362, 276, 370, 292, 386, 236, 394]; s.shape(island, C.grass, { w: 2.2 }); pine(s, 216, 372, 40); pine(s, 238, 368, 34); pine(s, 262, 376, 30);
      for (const [x, y, k] of [[800, 404, 1], [864, 392, .8], [836, 428, .9]]) house(s, x, y, 40 * k, 20 * k, 15 * k, { door: 0, chimney: 0, roof: [C.red, '#4e6069', C.pine][(x / 10 | 0) % 3] }); smoke(s, 826, 384, 110);
      woods(s, 20, 470, (x: number) => 500 - x * .05, 110, { gap: .32, gold: .1 }); woods(s, 470, 985, (x: number) => 486 + (x - 470) * .04, 92, { gap: .34, gold: .12 });
      const top = [15, 560, 200, 530, 420, 520, 640, 524, 840, 548, 985, 580, 985, 692, 15, 692]; s.rub(top).wash(top, C.grass, { strength: 1.1 }).line(top.slice(0, 12), { w: 3.8 }); bench(s, 500, 620, 220);
      for (const [x, y, r] of [[120, 640, 46], [250, 600, 34], [770, 620, 40], [900, 654, 48]]) tuft(s, x, y, r); flecks(s, 100, 920, 570, 680, 24);
      s.write('this morning', 700, 130, { size: 50 }).line([720, 142, 690, 150, 660, 160], { w: 2.2 }).line([678, 144, 658, 161, 682, 166], { w: 2.2 });
    },

    lake(s: JournalPencil) {
      s.line([15, 250, 160, 200, 300, 226, 430, 160, 560, 210, 720, 176, 860, 222, 985, 190], { w: 2.6 }).wash([15, 250, 160, 200, 300, 226, 430, 160, 560, 210, 720, 176, 860, 222, 985, 190, 985, 300, 15, 310], C.purple, { strength: .7 });
      woods(s, 20, 985, (x: number) => 338 + 6 * Math.sin(x / 70), 110, { gap: .24, gold: .14 }); s.line([15, 348, 985, 344], { w: 3.4 });
      for (const [x, w] of [[90, 60], [210, 80], [360, 70], [480, 90], [640, 70], [790, 90], [920, 60]]) s.hatch([x - w / 2, 356, x + w / 2, 356, x + w * .3, 440, x, 470, x - w * .3, 440], { gap: 9, slant: .02 });
      mirrored(s, 40, 960, 352, 180, 46); const isle = [620, 346, 660, 322, 720, 314, 790, 322, 830, 346]; s.rub(isle).line(isle, { w: 3 }).hatch(isle, { gap: 8 }); pine(s, 690, 326, 74); pine(s, 742, 322, 62);
      // The dock, and a boat anyone can take
      const dock = [360, 692, 430, 470, 520, 470, 560, 692]; s.rub(dock, { curve: false }).wash(dock, C.wood, { curve: false }).line([360, 692, 430, 470], { w: 4 }).line([520, 470, 560, 692], { w: 4 }); for (let i = 0; i < 9; i++) { const t = (i / 9) ** 1.35, y = 470 + 222 * t; s.line([430 - 70 * t, y, 520 + 40 * t, y + 2], { w: 2 + 1.6 * t }); }
      for (const [x, y, h] of [[424, 486, 66], [526, 486, 66], [392, 590, 46], [548, 592, 46]]) s.shape([x - 8, y + 20, x - 8, y - h, x + 8, y - h, x + 8, y + 20], C.wood, { curve: false, strength: 1.4 });
      boat(s, 720, 560, 1); mirrored(s, 620, 850, 596, 40, 9); wire(s, [536, 440], [606, 530], 26); ripples(s, [[260, 520, 40], [270, 522, 66], [200, 640, 30]]);
      for (const x of [40, 74, 108, 146, 946, 972]) { s.line([x, 692, x + s.vary(8), 610, x + s.vary(18), 540 + s.vary(20)], { w: 2.6 }); s.shape(oval(x + s.vary(6), 560, 5, 18, 8), C.wood, { strength: 1.8, w: 2 }); }
      s.write('shh', 200, 120, { size: 70 });
    },

    ines(s: JournalPencil) {
      const skin = '#dcae8c', hair = '#a8a6ac', coat = '#6c8ba0', scarf = '#cf9d4e';
      s.shape([300, 690, 318, 590, 364, 522, 430, 490, 500, 482, 570, 490, 636, 522, 682, 590, 700, 690], coat, { w: 4 }); s.line([470, 520, 462, 690], { w: 2.6 }); for (const y of [570, 630, 680]) s.line(oval(486, y, 7, 7, 7), { close: true, w: 2 });
      s.hatch([612, 530, 646, 534, 690, 604, 694, 688, 618, 688], { curve: false, gap: 10 });
      s.shape(oval(560, 106, 52, 46), hair, { w: 3.4 }); for (let i = 0; i < 5; i++) s.line([526 + i * 14, 92 + i * 3, 552 + i * 6, 74 + i * 12, 590 - i * 2, 96 + i * 10], { w: 2 });
      s.shape([352, 330, 340, 250, 376, 170, 440, 130, 510, 122, 590, 138, 644, 186, 664, 260, 650, 334, 620, 300, 500, 250, 380, 300], hair, { w: 4 });
      const head = [368, 310, 378, 250, 430, 226, 500, 218, 570, 226, 622, 250, 632, 310, 620, 380, 572, 430, 500, 446, 428, 430, 380, 380]; s.shape(head, skin, { w: 4 });
      for (const k of [-1, 1]) { s.shape([470, 196, 470 + k * 50 + (k > 0 ? 40 : 0), 206, 500 + k * 112, 250, 500 + k * 138, 318, 500 + k * 128, 352, 500 + k * 110, 300, 500 + k * 74, 250], hair, { w: 3 }); for (let i = 0; i < 6; i++) s.line([474 + k * 6, 192 - i * 9, 500 + k * (54 + i * 9), 200 - i * 11, 500 + k * (118 + i * 5), 264 - i * 16, 500 + k * (134 + i * 3), 324 - i * 14], { w: 2 }); }
      for (const k of [-1, 1]) { s.wash(oval(500 + k * 82, 372, 26, 17), '#d08a70', { strength: .7 }); s.line([500 + k * 34, 326, 500 + k * 54, 336, 500 + k * 74, 324], { w: 5 }); s.line([500 + k * 32, 292, 500 + k * 54, 284, 500 + k * 78, 292], { w: 5 }); for (const d of [0, 9]) s.line([500 + k * 84, 322 + d, 500 + k * 98, 318 + d * 1.6], { w: 1.8 }); }
      s.line([494, 338, 486, 360, 506, 364], { w: 3 }).line([472, 390, 490, 398, 512, 397, 530, 388], { w: 3.4 });
      s.shape([396, 452, 440, 436, 500, 450, 560, 436, 604, 452, 612, 500, 556, 522, 500, 526, 444, 522, 388, 500], scarf, { strength: 1.2, w: 3.6 }).shape([544, 512, 596, 502, 616, 640, 566, 652], scarf, { strength: 1.2, w: 3.2 }); for (const i of [0, 1, 2, 3]) s.line([568 + i * 13, 650 - i * 3, 571 + i * 13, 676 - i * 3], { w: 2 }); s.line([404, 480, 500, 500, 598, 478], { w: 2 });
      s.shape([330, 566, 410, 560, 404, 652, 342, 656], '#f0e6d2', { curve: false, w: 3.6 }).line(oval(370, 563, 40, 9), { close: true, w: 2.6 }).line([332, 584, 304, 590, 308, 630, 338, 634], { w: 3.4 }); s.shape([396, 600, 430, 590, 446, 620, 424, 648, 394, 644], skin, { w: 3 });
      s.write('not a', 64, 180, { size: 66 }).write('breath', 74, 244, { size: 66 }); s.line([730, 470, 985, 466], { w: 2.4 }); mirrored(s, 760, 960, 472, 90, 12); woods(s, 730, 985, () => 466, 60, { gap: .34, gold: 0 });
    },

    island(s: JournalPencil) {
      s.line([15, 236, 200, 190, 380, 222, 560, 172, 760, 214, 985, 180], { w: 2.2 }); woods(s, 20, 985, (x: number) => 300 + 5 * Math.sin(x / 60), 90, { gap: .26, gold: .1 }); s.line([15, 306, 985, 302], { w: 3 }); mirrored(s, 20, 980, 308, 130, 34);
      const land = [985, 440, 860, 428, 700, 446, 560, 480, 430, 520, 300, 560, 150, 600, 60, 650, 30, 692, 985, 692]; s.rub(land).wash(land, C.grass, { strength: 1.1 }).line(land.slice(0, 16), { w: 3.6 });
      bentPine(s, 620, 500, 1.15); stone(s, 820, 560, 40); stone(s, 880, 590, 24); fern(s, 760, 640, 60); fern(s, 300, 640, 54); flecks(s, 380, 940, 540, 680, 22); tuft(s, 480, 600, 34); tuft(s, 900, 660, 42);
      boat(s, 190, 560, .62); ripples(s, [[90, 500, 30], [300, 470, 36]]);
      s.write('a hundred years', 650, 84, { size: 52 }).write('of wind', 700, 136, { size: 52 });
    },

    box(s: JournalPencil) {
      // Between the roots, with the lid leaning
      for (const root of [[15, 250, 200, 300, 380, 420, 420, 560], [985, 210, 820, 290, 700, 400, 690, 540], [15, 520, 140, 560, 260, 660], [985, 480, 880, 560, 800, 680]]) { s.line(root, { w: 6 }).line(root.map((v, i) => v + (i % 2 ? 34 : 6)), { w: 4 }); }
      s.hatch([15, 260, 200, 310, 370, 424, 400, 560, 380, 470, 200, 340, 15, 290], { gap: 9 });
      const inside = [330, 420, 690, 410, 710, 500, 320, 512]; s.shape(inside, C.dark, { curve: false, strength: 1.5 });
      s.shape([318, 512, 712, 500, 690, 640, 340, 652], '#4a7186', { curve: false, w: 4 }).shape([318, 512, 330, 420, 340, 428, 342, 512], '#4a7186', { curve: false }).line([344, 540, 696, 528], { w: 2 }); s.shape([492, 520, 536, 518, 536, 556, 492, 558], C.aspen, { curve: false });
      s.shape([300, 330, 690, 250, 716, 380, 336, 424], '#5b8296', { curve: false, w: 4, strength: .9 }).line([326, 346, 680, 274, 698, 366, 350, 404, 326, 346], { curve: false, w: 1.8 });
      // What is in it
      s.shape([372, 436, 480, 424, 492, 494, 384, 504], '#f0e2c0', { curve: false, w: 3 }).line([386, 448, 470, 440, 478, 484, 394, 492, 386, 448], { curve: false, w: 1.8 }); for (const x of [412, 430, 446]) { s.line(oval(x, 460, 5, 5, 6), { close: true, w: 1.8 }); s.line([x, 466, x, 482], { w: 2.6 }); }
      s.shape([500, 430, 610, 424, 604, 492, 508, 498], '#fbf3dc', { curve: false, w: 3 }); for (const y of [444, 458, 472]) s.line([518, y, 592, y - 4], { w: 1.8 }); s.shape(oval(650, 470, 22, 22, 12), '#3f8fd0', { w: 3, strength: 1.3 }); s.line([636, 478, 650, 464, 666, 462], { w: 2 });
      s.shape([740, 560, 830, 520, 930, 540, 950, 590, 860, 630, 760, 610], C.rock, { w: 4 }).hatch([760, 606, 860, 626, 944, 590, 930, 560, 850, 590], { gap: 9 }); tuft(s, 120, 660, 46); fern(s, 560, 690, 50); flecks(s, 60, 940, 660, 690, 10);
      s.write('under the flat stone', 90, 130, { size: 60 });
    },

    rock(s: JournalPencil) {
      woods(s, 20, 985, () => 420, 260, { gap: .28, gold: .05 }); const bank = [15, 540, 220, 500, 420, 486, 620, 490, 800, 512, 985, 560, 985, 692, 15, 692];
      // The cedar stands over the gap with a foot on either side
      s.line([470, 262, 462, 160, 474, 20], { w: 6 }).line([540, 262, 546, 160, 528, 20], { w: 6 }); s.hatch([470, 262, 462, 160, 474, 20, 528, 20, 546, 160, 540, 262], { gap: 9, slant: 1.4 }); for (const [x, y, k] of [[420, 90, -1], [590, 70, 1], [400, 170, -1], [610, 160, 1], [430, 30, -1], [570, 20, 1]]) { s.line([500 + k * 30, y + 20, x + k * 30, y, x + k * 120, y + 30], { w: 3.4 }); for (const t of [0, 40, 80]) s.line([x + k * (30 + t), y + 2 + t * .1, x + k * (40 + t), y + 34 + t * .1, x + k * (24 + t), y + 50], { w: 2.2 }); }
      const left = [190, 540, 196, 400, 250, 300, 360, 250, 470, 256, 482, 380, 470, 540], right = [560, 546, 548, 380, 556, 258, 660, 246, 780, 300, 830, 410, 826, 560];
      s.shape(left, C.rock, { curve: false, w: 4.4 }).shape(right, C.rock, { curve: false, w: 4.4 }); s.hatch([400, 270, 470, 262, 480, 380, 468, 536, 400, 536], { curve: false, slant: 1.3, gap: 9 }); s.hatch([700, 290, 780, 306, 828, 410, 822, 550, 720, 550], { curve: false, slant: 1.3, gap: 12 });
      for (const l of [[200, 420, 300, 400, 400, 410], [230, 340, 330, 330, 380, 300], [600, 360, 700, 350, 760, 372], [580, 460, 680, 450, 800, 470]]) s.line(l, { w: 2 });
      for (const root of [[480, 262, 440, 300, 420, 380, 390, 470, 350, 540], [494, 266, 476, 330, 464, 420, 446, 540], [540, 262, 580, 310, 600, 400, 640, 480, 660, 546], [528, 266, 556, 340, 566, 440, 590, 546]]) s.line(root, { w: 5 });
      s.hatch([484, 300, 546, 300, 552, 520, 476, 520], { curve: false, gap: 7 }); s.rub(bank).wash(bank, C.grass).line(bank.slice(0, 12), { w: 3.2 });
      fern(s, 500, 556, 66); fern(s, 540, 590, 54); fern(s, 460, 600, 58); fern(s, 180, 620, 62); fern(s, 840, 640, 66); stone(s, 700, 624, 34); tuft(s, 340, 660, 40);
      s.write('?', 506, 440, { size: 90 });
    },

    ravine(s: JournalPencil) {
      const left = [15, 20, 250, 20, 300, 160, 290, 300, 350, 430, 420, 540, 330, 692, 15, 692], right = [985, 20, 760, 20, 720, 170, 700, 300, 640, 420, 600, 530, 700, 692, 985, 692];
      woods(s, 300, 720, () => 60, 90, { gap: .3, gold: 0 }); s.shape(left, C.rock, { curve: false, w: 4, strength: 1.2 }).shape(right, C.rock, { curve: false, w: 4, strength: 1.2 }); s.hatch([15, 30, 240, 30, 290, 300, 400, 540, 250, 690, 15, 690], { curve: false, slant: 1.35, gap: 15 }); s.hatch([985, 30, 770, 30, 710, 300, 610, 530, 780, 690, 985, 690], { curve: false, slant: -1.35, gap: 18 });
      for (const [x0, y, x1] of [[60, 200, 280], [80, 340, 300], [140, 480, 370], [740, 230, 930], [700, 360, 900], [660, 500, 880]]) s.line([x0, y, (x0 + x1) / 2, y - 12, x1, y + 6], { w: 3 });
      const water = [480, 300, 470, 380, 500, 460, 440, 560, 360, 692, 660, 692, 600, 560, 560, 460, 530, 380, 520, 300]; s.rub(water).wash(water, C.water).line(water.slice(0, 10)).line(water.slice(10)); ripples(s, [[510, 420, 16], [520, 520, 30], [500, 620, 50]]);
      // The fallen giant across it, with the middle gone
      s.shape([60, 250, 200, 236, 410, 228, 424, 250, 404, 280, 200, 296, 60, 312], C.wood, { strength: 1.5, w: 4.2 }); s.shape([590, 222, 780, 206, 985, 190, 985, 252, 780, 268, 596, 274, 574, 248], C.wood, { strength: 1.5, w: 4.2 }); for (const y of [0, 14, 28]) { s.line([90, 264 + y, 250, 252 + y, 396, 246 + y], { w: 1.8 }); s.line([610, 236 + y, 780, 222 + y, 960, 206 + y], { w: 1.8 }); }
      for (const [x, k] of [[412, 1], [584, -1]]) for (const d of [-10, 2, 14]) s.line([x, 252 + d, x + k * (16 + 10 * s.rand()), 248 + d], { w: 2.6 });
      s.line([424, 200, 470, 150, 530, 148, 574, 192], { w: 2.6 }).line([560, 166, 577, 195, 546, 192], { w: 2.6 }); s.write('hmm', 452, 130, { size: 56 }); stone(s, 430, 650, 40); stone(s, 600, 612, 30); stone(s, 556, 668, 24); fern(s, 250, 660, 60); fern(s, 760, 660, 56);
    },

    upper(s: JournalPencil) {
      woods(s, 20, 985, (x: number) => 330 + 8 * Math.sin(x / 90), 260, { gap: .25, gold: .05 }); giant(s, 110, 560, 46); giant(s, 900, 580, 52);
      const ground = [15, 560, 300, 540, 700, 540, 985, 570, 985, 692, 15, 692]; s.rub(ground).wash(ground, C.grass).line([230, 546, 300, 540], { w: 2 });
      house(s, 340, 560, 360, 150, 140, { roof: '#59615a', wall: '#7b7468', door: .5, windows: [.16], chimney: 0 });
      // Half the roof is on the floor
      s.rub([560, 330, 720, 340, 730, 420, 640, 430, 560, 400], { curve: false }); for (let i = 0; i < 6; i++) s.line([560 + i * 28, 330 + i * 3, 590 + i * 26, 436 - i * 2], { w: 3 }); s.line([540, 326, 712, 344], { w: 4.4 }).line([690, 556, 694, 436], { w: 4 }).line([600, 436, 700, 432], { w: 3 });
      s.shape([190, 560, 200, 440, 350, 424, 346, 566], '#7b7468', { curve: false, strength: .8 }).shape([170, 446, 196, 420, 352, 402, 352, 430], '#59615a', { curve: false }); for (const [x, y, k] of [[220, 556, 44], [272, 560, 48], [240, 514, 40]]) s.shape([x, y, x, y - k, x + k, y - k - 3, x + k, y - 3], C.wood, { curve: false, w: 3 }).line([x, y, x + k, y - k], { w: 2 });
      s.line([760, 600, 770, 210, 776, 150], { w: 4.4 }).line([746, 196, 800, 188], { w: 3 }); wire(s, [772, 200], [660, 340], 24); for (const [x, y, r] of [[330, 600, 56], [700, 610, 62], [470, 640, 50], [600, 664, 54]]) fern(s, x, y, r); tuft(s, 230, 650, 40); tuft(s, 850, 660, 44);
      for (const y of [352, 366]) for (let x = 380; x < 540; x += 26) s.line([x, y, x + 8, y - 8, x + 16, y], { w: 2 });
      s.write('not on the map', 330, 60, { size: 56 });
    },

    rim(s: JournalPencil) {
      // Wall behind wall, and no far side to speak of
      s.line([15, 150, 200, 128, 400, 146, 640, 118, 820, 140, 985, 116], { w: 2 }).wash([15, 150, 200, 128, 400, 146, 640, 118, 820, 140, 985, 116, 985, 190, 15, 200], C.purple, { strength: .5 }); summit(s, 640, 168, 220, 120);
      const walls: [number[], number][] = [[[15, 190, 130, 186, 190, 210, 260, 204, 330, 260, 360, 380, 420, 470, 15, 520], 1], [[985, 176, 860, 180, 790, 206, 700, 210, 640, 270, 610, 380, 550, 470, 985, 530], 1.2], [[330, 250, 420, 244, 470, 262, 540, 250, 640, 262, 600, 390, 540, 460, 430, 462, 360, 380], .8]];
      for (const [wall, strength] of [walls[2], walls[0], walls[1]]) { s.shape(wall, C.orange, { curve: false, w: 3.6, strength }); }
      for (const t of [0, 1, 2, 3]) { s.line([20, 250 + t * 62, 160, 244 + t * 62, 290 + t * 24, 262 + t * 56], { w: 2 }); s.line([980, 240 + t * 66, 840, 232 + t * 64, 690 - t * 30, 262 + t * 58], { w: 2 }); s.line([372, 296 + t * 40, 480, 290 + t * 42, 612 - t * 14, 300 + t * 38], { w: 1.8, faint: true }); }
      s.hatch([200, 216, 260, 210, 330, 264, 356, 380, 410, 468, 260, 490], { curve: false, slant: 1.4, gap: 11 }); s.hatch([700, 216, 646, 274, 616, 380, 560, 470, 740, 496], { curve: false, slant: 1.6, gap: 9 });
      const river = [430, 470, 480, 490, 470, 530, 400, 580, 330, 640, 560, 640, 560, 580, 570, 530, 545, 490, 540, 466]; s.rub(river).wash(river, C.water, { strength: 1.3 }).line(river.slice(0, 10)).line(river.slice(10)); ripples(s, [[520, 540, 22], [460, 600, 40]]);
      const lip = [15, 560, 150, 540, 280, 566, 380, 610, 470, 660, 560, 672, 700, 640, 820, 590, 985, 570, 985, 692, 15, 692]; s.rub(lip).wash(lip, C.grass).line(lip.slice(0, 18), { w: 4.4 }); for (let x = 60; x < 960; x += 46) s.line([x, 600 + s.vary(20), x + s.vary(8), 560 + Math.abs(x - 510) * -.05 + 60], { w: 1.8, faint: true });
      pine(s, 110, 560, 190); pine(s, 900, 590, 150); tuft(s, 250, 640, 38); tuft(s, 760, 664, 42); stone(s, 660, 672, 26);
      s.write('oh', 440, 96, { size: 84 });
    },
  });
  const extraParts = { house, bentPine, boat };
  Object.assign(QA.sketchParts, extraParts);
  return extraParts;
}
createSketches2Module(window.QuietAscent);

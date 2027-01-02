// What Ada draws, on a 1000 × 700 sheet. Each one follows what the player can see
// at that spot. If a landmark changes its looks, change it here too.
function createSketchesModule() {
  // What colour things are. The pencil only takes how dark to shade them from it.
  const C = {
    purple: '#8d6f93', pine: '#4f8068', aspen: '#e6b13c', grass: '#a9ab55', dry: '#d3b04e',
    water: '#4a9fae', orange: '#e58a4e', red: '#d4512f', rock: '#9a97a0', trail: '#c9784c', wood: '#a86a3e', dark: '#4b4550', sky: '#a5c6d6',
  };
  const map = (flat: number[], f: (x: number, y: number) => number[]) => { const out = []; for (let i = 0; i < flat.length; i += 2) out.push(...f(flat[i], flat[i + 1])); return out; };
  const place = (x: number, y: number, sx: number, sy = sx) => (flat: number[]) => map(flat, (u: number, v: number) => [x + u * sx, y + v * sy]);
  const oval = (x: number, y: number, rx: number, ry = rx, n = 10) => Array.from({ length: n }, (_, i) => [x + rx * Math.cos(i * 6.283 / n), y + ry * Math.sin(i * 6.283 / n)]).flat();

  // -------------------------------------------------------------- THINGS
  function summit(s: JournalPencil, x: number, y: number, w: number, h: number) {
    const at = place(x, y, w, -h);
    const edge = at([-.5, 0, -.4, .17, -.31, .34, -.24, .47, -.19, .61, -.12, .74, -.075, .9, -.02, 1, .03, .97, .065, .87, .13, .78, .17, .64, .25, .52, .32, .36, .41, .19, .5, 0]);
    const snow = at([-.19, .61, -.12, .74, -.075, .9, -.02, 1, .03, .97, .065, .87, .13, .78, .17, .64, .13, .69, .1, .6, .06, .7, .02, .58, -.02, .69, -.06, .57, -.09, .68, -.14, .56]);
    const body = at([-.5, 0, -.4, .17, -.31, .34, -.24, .47, -.19, .61, -.14, .56, -.09, .68, -.06, .57, -.02, .69, .02, .58, .06, .7, .1, .6, .13, .69, .17, .64, .25, .52, .32, .36, .41, .19, .5, 0]);
    s.rub(edge, { curve: false }).wash(body, C.purple, { curve: false, strength: .95 });
    s.line(edge, { curve: false, w: 3.4 });
    s.line(at([-.19, .61, -.14, .56, -.09, .68, -.06, .57, -.02, .69, .02, .58, .06, .7, .1, .6, .13, .69, .17, .64]), { curve: false, w: 2.4 });
    s.hatch(at([.02, .56, .1, .58, .17, .62, .32, .36, .47, .04, .2, .04, .09, .3]), { curve: false, slant: 1.05, gap: 13 });
    s.line(at([0, .97, .015, .84, -.005, .74]), { w: 1.6 }).line(at([-.1, .5, -.16, .34, -.13, .2]), { w: 1.6 });
    return snow;
  }

  function pine(s: JournalPencil, x: number, y: number, h: number) {
    const near = h > 100, w = h * (.17 + .05 * s.rand()), lean = s.vary(h * .012), rows = near ? 9 : 5, left: number[][] = [], right: number[][] = [], boughs = [];
    for (let i = 0; i < rows; i++) {
      const t = (i + .6) / rows, v = y - h * (.97 - .82 * t), reach = w * (.12 + .95 * t);
      for (const side of [-1, 1]) {
        const r = reach * (.7 + .5 * s.rand()), droop = h * (.035 + .035 * s.rand());
        (side < 0 ? left : right).push([x + side * r, v + droop], [x + side * r * .5, v + droop * 1.1]);
        boughs.push([x + lean * (1 - t), v - droop * .5, x + side * r * .55, v + droop * .35, x + side * r, v + droop]);
      }
    }
    const outline = [x + lean, y - h * 1.03, ...left.flat(), ...right.reverse().flat()];
    s.rub(outline, { curve: false }).wash(outline, C.pine, { curve: false, strength: 1.15 });
    s.line([x + lean, y - h * 1.04, x + s.vary(1.5), y - h * .5, x, y], { w: near ? 3 : 1.8, wobble: .7 });
    for (const [a, b, c, d, e, f] of boughs) {
      s.line([a, b, c, d, e, f], { w: near ? 2.6 : 1.9, wobble: .6 });
      if (near) for (const t of [.5, .78]) s.line([a + (e - a) * t, b + (f - b) * t, a + (e - a) * (t + .06), b + (f - b) * t + h * .035], { w: 1.8, wobble: .3 });
    }
  }

  function aspen(s: JournalPencil, x: number, y: number, h: number) {
    const top = y - h * .62, rx = h * (.17 + .05 * s.rand()), ry = h * .35, big = h > 90;
    // A lumpy crown, never an egg.
    const n = big ? 11 : 7, crown = [];
    for (let i = 0; i < n; i++) { const a = i * 6.283 / n, k = .82 + .34 * s.rand(); crown.push(x + rx * k * Math.cos(a), top + ry * k * Math.sin(a)); }
    s.rub(crown).wash(crown, C.aspen, { strength: 1.35 });
    s.line([x - h * .018, y, x - h * .01, y - h * .4, x + s.vary(3), top - ry * .5], { w: big ? 2.6 : 1.7, wobble: .7 }).line([x + h * .02, y, x + h * .014, y - h * .36], { w: big ? 2.6 : 1.7, wobble: .5 });
    if (big) {
      for (let i = 0; i < 5; i++) s.line([x - h * .015, y - h * (.05 + .06 * i), x + h * .006, y - h * (.055 + .06 * i)], { w: 2.6, wobble: 0 });
      for (const side of [-1, 1]) s.line([x, top + ry * .5, x + side * rx * .5, top + ry * .05], { w: 1.8 });
    }
    // Leaves as little hooks, thicker towards the shaded side, and round the edge in broken scallops.
    for (let i = 0, count = big ? 46 : 9; i < count; i++) {
      const a = i * 2.4, r = .95 * Math.sqrt((i + .5) / count), u = x + rx * r * Math.cos(a), v = top + ry * r * Math.sin(a), q = big ? h * .02 + 2 : 3;
      s.line([u - q, v, u, v + q * .9, u + q, v - q * .2], { w: big ? 2 : 1.5, wobble: .3 });
    }
    for (let i = 0; i < n; i++) if (s.rand() < .8) {
      const j = (i + 1) % n, [a, b, c, d] = [crown[i * 2], crown[i * 2 + 1], crown[j * 2], crown[j * 2 + 1]], k = 1.14;
      s.line([a, b, x + ((a + c) / 2 - x) * k, top + ((b + d) / 2 - top) * k, c, d], { w: big ? 2.6 : 1.8, wobble: .6 });
    }
  }

  function woods(s: JournalPencil, x0: number, x1: number, y: (x: number) => number, h: number, { slope = 0, gap = .3, gold = .3 } = {}) {
    for (let x = x0; x < x1; x += h * (gap + gap * .7 * s.rand())) {
      const size = h * (.7 + .5 * s.rand()), foot = y(x) + s.vary(h * .08);
      (s.rand() < gold ? aspen : pine)(s, x, foot + slope, size);
    }
  }

  function tuft(s: JournalPencil, x: number, y: number, r: number) {
    for (let i = -2; i <= 2; i++) s.line([x + i * r * .1, y, x + i * r * .22, y - r * .6, x + i * r * .42 + s.vary(2), y - r * (1 - .13 * Math.abs(i))], { w: 1.9, wobble: .5 });
  }
  function fern(s: JournalPencil, x: number, y: number, r: number) {
    s.wash(oval(x, y - r * .3, r, r * .42), C.pine, { strength: .7 });
    for (const a of [-1.15, -.6, 0, .6, 1.15]) {
      const tip = [x + Math.sin(a) * r, y - Math.cos(a) * r * .55 - r * .1], mid = [x + Math.sin(a) * r * .5, y - Math.cos(a) * r * .5 - r * .2];
      s.line([x, y, ...mid, ...tip], { w: 2.2, wobble: .5 });
      for (const t of [.45, .7]) s.line([x + (tip[0] - x) * t - 5, y + (tip[1] - y) * t - r * .22, x + (tip[0] - x) * t, y + (tip[1] - y) * t - r * .1, x + (tip[0] - x) * t + 6, y + (tip[1] - y) * t + 3], { w: 1.4, wobble: .3 });
    }
  }
  function stone(s: JournalPencil, x: number, y: number, r: number, color = C.rock) {
    const at = place(x, y, r), edge = at([-1, .3, -.85, -.25, -.3, -.6, .4, -.55, .9, -.1, 1, .35, .4, .5, -.5, .5]);
    s.shape(edge, color, { curve: false, w: 3, strength: .7 });
    s.line(at([-.85, -.2, -.1, -.1, .85, -.12]), { w: 1.8 }).line(at([-.1, -.1, 0, .45]), { w: 1.8 });
    s.hatch(at([0, -.08, .85, -.08, .95, .35, .4, .46, .02, .46]), { curve: false, gap: 8, slant: 1.2 });
  }
  function ripples(s: JournalPencil, spots: number[][]) { for (const [x, y, r] of spots) s.line([x - r, y, x - r * .4, y - r * .12, x + r * .2, y + r * .06, x + r, y - r * .06], { w: 2, wobble: .8 }); }

  function tower(s: JournalPencil, x: number, y: number, h: number, fine = h > 250) {
    const half = (t: number) => h * (.082 - .07 * t), X = (side: number, t: number) => x + side * half(t), Y = (t: number) => y - h * t, bays = fine ? 9 : 5;
    s.rub([X(-1, 0), y, X(1, 0), y, X(1, 1), Y(1), X(-1, 1), Y(1)], { curve: false });
    for (let k = 0; k < bays; k++) {
      const a = k / bays, b = (k + 1) / bays, red = Math.floor(k / (fine ? 1.5 : 1)) % 2 === 0;
      if (red) s.wash([X(-1, a), Y(a), X(1, a), Y(a), X(1, b), Y(b), X(-1, b), Y(b)], C.red, { curve: false, strength: 1.1 });
      const pen = { w: fine ? 2.2 : 1.4, wobble: fine ? .8 : .3, curve: false };
      s.line([X(-1, a), Y(a), X(1, b), Y(b)], pen).line([X(1, a), Y(a), X(-1, b), Y(b)], pen).line([X(-1, b), Y(b), X(1, b), Y(b)], pen);
    }
    for (const side of [-1, 1]) s.line([X(side, 0), y + 3, X(side, 1), Y(1)], { w: fine ? 4 : 2.2, wobble: fine ? 1 : .4, curve: false });
    s.line([x, Y(1), x, Y(1.14)], { w: fine ? 3.4 : 2, wobble: .3 });
    if (fine) for (const t of [1.03, 1.065, 1.1]) s.line([x - h * .028, Y(t), x + h * .028, Y(t)], { w: 2, wobble: .3 });
    s.wash(oval(x, Y(1.15), fine ? 9 : 5), C.red, { strength: 2 }).line(oval(x, Y(1.15), fine ? 6 : 3.4), { close: true, w: 2, wobble: .3 });
    if (!fine) return;
    s.shape([x - h * .058, Y(.71), x + h * .058, Y(.71), x + h * .052, Y(.735), x - h * .052, Y(.735)], C.dark, { curve: false });
    for (const [u, t, r] of [[-.05, .8, .026], [.045, .66, .033], [-.055, .57, .028]]) {
      s.shape(oval(x + u * h, Y(t), r * h * .75, r * h), null, { w: 3 });
      s.line(oval(x + u * h + 3, Y(t), r * h * .42, r * h * .66), { close: true, w: 1.5 });
    }
  }

  function bench(s: JournalPencil, x: number, y: number, w: number) {
    const at = place(x, y, w);
    s.shape(at([-.5, -.2, .48, -.28, .54, -.2, -.44, -.11]), C.orange, { curve: false, w: 3.4 });
    s.shape(at([-.44, -.11, .54, -.2, .54, -.15, -.44, -.06]), C.wood, { curve: false });
    for (const u of [-.36, .42]) s.shape(at([u, -.08 - u * .08, u + .08, -.09 - u * .08, u + .08, .12 - u * .08, u, .13 - u * .08]), C.wood, { curve: false });
  }

  // The two drops, the ledge between them and the pool.
  function falls(s: JournalPencil, x: number, top: number, ledge: number, pool: number, w: number) {
    const upper = [x - w * .32, top, x + w * .32, top, x + w * .42, ledge, x - w * .4, ledge], lower = [x - w * .5, ledge + w * .1, x + w * .5, ledge + w * .1, x + w * .62, pool, x - w * .58, pool];
    for (const part of [upper, lower]) {
      s.rub(part, { curve: false }).wash(part, C.water, { curve: false, strength: .8 });
      const [a, y0, b, , c, y1, d] = part;
      for (let i = 0; i <= 5; i++) {
        const t = i / 5, edge = i % 5 === 0, u = a + (b - a) * t, v = d + (c - d) * t;
        s.line([u, y0 + (edge ? 0 : s.rand() * (y1 - y0) * .3), (u + v) / 2, (y0 + y1) / 2, v, y1 - (edge ? 0 : s.rand() * (y1 - y0) * .25)], { w: edge ? 3 : 1.7, wobble: 1.4, faint: !edge });
      }
    }
    for (const [cx, cy, r, n] of [[x, ledge, w * .55, 6], [x, pool, w * .9, 9]])
      for (let i = 0; i < n; i++) s.line(oval(cx + (i / (n - 1) - .5) * 2 * r, cy + s.vary(5), r * .2, r * .13, 6).slice(0, 10), { w: 1.8 });
  }

  function flecks(s: JournalPencil, x0: number, x1: number, y0: number, y1: number, count: number) {
    for (let i = 0; i < count; i++) {
      const y = y0 + (y1 - y0) * s.rand(), x = x0 + (x1 - x0) * s.rand(), r = 6 + 9 * (y - 300) / 400;
      s.line([x - r * .5, y, x - r * .7, y - r], { w: 1.6, wobble: .2 }).line([x, y, x + 1, y - r * 1.2], { w: 1.6, wobble: .2 }).line([x + r * .5, y, x + r * .8, y - r * .9], { w: 1.6, wobble: .2 });
    }
  }

  function trees(s: JournalPencil, list: number[][]) { for (const [kind, x, y, h] of list) (kind ? aspen : pine)(s, x, y, h); }

  // -------------------------------------------------------------- PAGES
  const sketches: Record<string, (s: JournalPencil) => void> = {
    overlook(s: JournalPencil) {
      s.line([20, 318, 90, 296, 160, 306, 240, 276, 300, 292, 380, 268, 450, 292, 540, 300], { w: 2.2 });
      s.wash([20, 318, 90, 296, 160, 306, 240, 276, 300, 292, 380, 268, 450, 292, 540, 300, 540, 340, 20, 350], C.purple, { strength: .55 });
      summit(s, 690, 330, 430, 268);
      s.wash([15, 380, 130, 345, 260, 322, 380, 330, 500, 372, 640, 350, 760, 345, 760, 520, 15, 520], C.grass, { strength: .8 });
      s.line([15, 382, 130, 345, 260, 322, 380, 330, 500, 372]).line([500, 372, 600, 348, 740, 342], { w: 2 });
      woods(s, 30, 215, (x: number) => 385 - (x - 30) * .16, 52, { gold: .35 });
      woods(s, 380, 735, (x: number) => 392 - Math.abs(x - 500) * .05, 44, { gold: .35 });
      woods(s, 40, 480, (x: number) => 446 + 14 * Math.sin(x / 60), 60, { gap: .42, gold: .4 });
      tower(s, 292, 326, 150);
      // Creek, working back up the valley
      const creek = [690, 382, 662, 402, 700, 420, 640, 446, 668, 470, 610, 500, 574, 500, 618, 470, 590, 446, 660, 418, 634, 400, 670, 380];
      s.rub(creek).wash(creek, C.water).line(creek.slice(0, 12), { w: 2 }).line(creek.slice(12), { w: 2 });
      // The canyon wall closing off the right
      const wall = [985, 250, 925, 282, 880, 330, 820, 372, 790, 430, 760, 520, 985, 560];
      s.shape(wall, C.orange, { curve: false });
      for (const y of [0, 34, 72, 116]) s.line([985, 296 + y, 920, 326 + y * .95, 850 - y * .2, 384 + y * .75], { w: 1.8, faint: true });
      s.hatch([820, 372, 790, 430, 760, 520, 860, 535, 850, 430], { curve: false, slant: 1.3, gap: 12 });
      const knoll = [10, 610, 160, 540, 330, 502, 520, 492, 700, 510, 860, 560, 990, 630, 990, 690, 10, 690];
      s.rub(knoll).wash(knoll, C.grass, { strength: 1.1 }).line(knoll.slice(0, 14), { w: 3.8 });
      flecks(s, 120, 900, 560, 670, 26);
      bench(s, 520, 590, 210);
      fern(s, 200, 630, 60); fern(s, 790, 645, 66); fern(s, 330, 560, 38); tuft(s, 690, 600, 34); tuft(s, 110, 640, 40);
      s.write('the summit!', 770, 110, { size: 50 }).line([846, 124, 816, 148, 752, 152], { w: 2.2 }).line([768, 140, 750, 152, 767, 163], { w: 2.2 });
      s.write('some kind of tower?', 50, 132, { size: 50 }).line([210, 146, 240, 168, 272, 180], { w: 2.2 }).line([256, 166, 273, 181, 253, 186], { w: 2.2 });
    },

    june(s: JournalPencil) {
      const skin = '#8f5a48', hair = '#55393c', coat = '#f0b63c', teal = '#3f8086';
      s.write('three little', 40, 130, { size: 68 }).write('clicks,', 74, 194, { size: 68 }).write('every hour', 30, 258, { size: 68 });
      // What it is about: the tower, small, talking to itself
      const hill = [700, 640, 760, 560, 850, 528, 930, 548, 985, 590, 985, 660, 700, 672];
      s.wash(hill, C.dry).line(hill.slice(0, 10), { w: 2.6 });
      tower(s, 850, 532, 240);
      for (const side of [-1, 1]) for (const r of [24, 42, 60]) s.line([850 + side * r * .8, 256 - r * .62, 850 + side * r, 256, 850 + side * r * .8, 256 + r * .62], { w: 2.4 });
      // Jacket
      const jacket = [330, 690, 338, 590, 372, 520, 430, 488, 500, 480, 570, 488, 630, 520, 664, 590, 672, 690];
      s.shape(jacket, coat, { w: 4 });
      s.line([402, 690, 408, 610], { w: 2.6 }).line([600, 690, 594, 610], { w: 2.6 });
      for (const side of [-1, 1]) {
        const strap = [500 + side * 68, 494, 500 + side * 92, 502, 500 + side * 78, 690, 500 + side * 52, 690];
        s.wash(strap, teal, { curve: false, strength: 1.4 }).line(strap, { close: true, curve: false, w: 2.6 });
      }
      s.hatch([600, 520, 630, 524, 662, 600, 668, 688, 606, 688], { curve: false, gap: 10 });
      // Curls, a big loose bun, and the band
      const curls = (cx: number, cy: number, rx: number, ry: number, n: number) => {
        s.rub(oval(cx, cy, rx, ry)).wash(oval(cx, cy, rx, ry), hair, { strength: 1.9 });
        for (let i = 0; i < n; i++) {
          const a = i * 2.4, r = .92 * Math.sqrt((i + .6) / n), x = cx + rx * r * Math.cos(a), y = cy + ry * r * Math.sin(a), q = 15 + 8 * s.rand();
          s.line([x + q, y, x + q * .3, y - q, x - q, y - q * .1, x - q * .2, y + q * .8, x + q * .55, y + q * .2, x, y - q * .3], { w: 2.4, wobble: .8 });
        }
      };
      curls(506, 96, 72, 58, 14);
      curls(500, 212, 158, 92, 34);
      const face = [362, 296, 372, 268, 430, 244, 500, 238, 570, 244, 628, 268, 638, 296, 622, 372, 572, 424, 500, 440, 428, 424, 378, 372];
      for (const side of [-1, 1]) s.shape(oval(500 + side * 140, 318, 19, 29), skin, { strength: 1.05 });
      s.shape(face, skin, { strength: 1.05, w: 4 });
      const band = [362, 262, 420, 224, 500, 214, 580, 224, 638, 262, 640, 292, 580, 258, 500, 248, 420, 258, 360, 292];
      s.shape(band, teal, { strength: 2.6, curve: false });
      face_(s, 500, 318, { blush: '#d0785c', smile: 30 });
      s.hatch([600, 300, 632, 300, 618, 372, 572, 420, 530, 432, 586, 380], { slant: -1, gap: 10 });
      const scarf = [410, 446, 450, 440, 500, 452, 550, 440, 590, 446, 598, 486, 550, 506, 500, 510, 450, 506, 402, 486];
      s.shape(scarf, teal, { strength: 1.6 }).line([420, 470, 500, 484, 580, 468], { w: 1.8 });
      // Binoculars
      s.line([446, 500, 452, 556, 470, 580], { w: 2.6 }).line([554, 500, 548, 556, 530, 580], { w: 2.6 });
      for (const side of [-1, 1]) {
        s.shape([500 + side * 10, 574, 500 + side * 44, 574, 500 + side * 52, 652, 500 + side * 4, 652], C.dark, { curve: false, strength: 2, w: 3.4 });
        s.shape(oval(500 + side * 28, 654, 25, 12), '#7fb5b8', { w: 3 });
      }
      s.shape([488, 588, 512, 588, 512, 612, 488, 612], C.dark, { curve: false, strength: 2 });
    },

    tower(s: JournalPencil) {
      s.line([20, 470, 110, 440, 200, 452, 300, 420], { w: 2 }).line([660, 432, 760, 402, 850, 424, 985, 396], { w: 2 });
      s.wash([20, 470, 110, 440, 200, 452, 300, 420, 300, 500, 20, 510], C.purple, { strength: .55 }).wash([660, 432, 760, 402, 850, 424, 985, 396, 985, 500, 660, 500], C.purple, { strength: .55 });
      // Clouds going by behind it
      for (const [x, y, r] of [[230, 150, 70], [800, 220, 84], [700, 92, 46]]) {
        s.wash([x - r * 1.5, y + r * .3, x - r, y - r * .5, x + r * .4, y - r * .6, x + r * 1.6, y + r * .2, x, y + r * .5], C.sky, { strength: .8 });
        s.line([x - r * 1.4, y + r * .3, x - r * 1.1, y - r * .15, x - r * .6, y - r * .2, x - r * .2, y - r * .55, x + r * .4, y - r * .4, x + r * .7, y - r * .05, x + r * 1.3, y, x + r * 1.5, y + r * .3], { w: 2, faint: true });
      }
      woods(s, 40, 300, (x: number) => 545 - x * .1, 130, { gap: .33, gold: .25 });
      woods(s, 690, 980, (x: number) => 500 + (x - 690) * .06, 120, { gap: .36, gold: .4 });
      const hill = [10, 610, 160, 560, 330, 536, 500, 526, 680, 536, 840, 572, 990, 640, 990, 692, 10, 692];
      s.rub(hill).wash(hill, C.dry, { strength: 1.1 }).line(hill.slice(0, 14), { w: 3.6 });
      for (const [x, y] of [[250, 590], [860, 612]]) s.line([500, 200, (500 + x) / 2 + 4, (200 + y) / 2 + 12, x, y], { w: 1.8, wobble: .6 }).shape(oval(x, y + 6, 14, 9), C.rock);
      tower(s, 500, 540, 425);
      for (const x of [462, 538]) s.shape(oval(x, 548, 17, 9), C.rock);
      // The hut
      s.shape([300, 560, 300, 502, 372, 496, 396, 508, 396, 566, 372, 574], C.wood, { curve: false, strength: 1.4 });
      s.shape([288, 504, 316, 478, 388, 474, 408, 506, 372, 500], '#4d7f88', { curve: false, strength: 1.3 });
      s.line([372, 500, 372, 574], { w: 2.6 }).shape([318, 566, 318, 520, 346, 518, 346, 570], C.dark, { curve: false });
      const path = [640, 690, 610, 640, 660, 606, 610, 566, 634, 566, 700, 606, 668, 642, 730, 690];
      s.wash(path, C.trail).line(path.slice(0, 8), { w: 2 }).line(path.slice(8), { w: 2 });
      for (const [x, y, r] of [[90, 640, 44], [190, 655, 36], [420, 640, 34], [820, 662, 44], [940, 668, 40], [520, 660, 30], [270, 640, 30]]) tuft(s, x, y, r);
      flecks(s, 60, 940, 590, 670, 34);
      s.write('still switched on', 590, 74, { size: 50 }).line([580, 62, 556, 50, 522, 50], { w: 2.2 }).line([536, 40, 520, 50, 536, 60], { w: 2.2 });
    },

    rowan(s: JournalPencil) {
      const skin = '#f0c3a0', hair = '#d2603a', coat = '#3d8fd6', navy = '#2f5fa8';
      const jacket = [320, 690, 330, 590, 368, 516, 430, 482, 500, 474, 570, 482, 632, 516, 670, 590, 680, 690];
      s.shape(jacket, coat, { w: 4, strength: 1.1 });
      for (const side of [-1, 1]) {
        const strap = [500 + side * 72, 488, 500 + side * 98, 500, 500 + side * 86, 690, 500 + side * 58, 690];
        s.wash(strap, navy, { curve: false, strength: 1.3 }).line(strap, { close: true, curve: false, w: 2.6 });
      }
      s.hatch([600, 520, 634, 524, 668, 600, 674, 688, 606, 688], { curve: false, gap: 10 });
      // Long hair either side
      for (const side of [-1, 1]) {
        const lock = map([96, 218, 150, 250, 172, 320, 160, 390, 178, 450, 150, 520, 112, 500, 100, 430, 92, 330], (u: number, v: number) => [500 + side * u, v]);
        s.shape(lock, hair, { strength: 1.5 });
        for (let i = 0; i < 6; i++) s.line(map([112 + i * 8, 250, 122 + i * 9, 320, 108 + i * 9, 390, 122 + i * 8, 440, 114 + i * 7, 494], (u: number, v: number) => [500 + side * (u + s.vary(4)), v]), { w: 2 });
      }
      s.shape([410, 440, 450, 428, 500, 440, 550, 428, 590, 440, 604, 484, 550, 508, 500, 514, 450, 508, 396, 484], navy, { strength: 1.3 }).line([418, 466, 500, 482, 582, 464], { w: 1.8 });
      const face = [366, 300, 376, 236, 430, 212, 500, 206, 570, 212, 624, 236, 634, 300, 620, 374, 572, 424, 500, 440, 428, 424, 380, 374];
      s.shape(face, skin, { w: 4 });
      // Fringe, then the hat over it
      s.shape([384, 268, 420, 236, 500, 230, 580, 236, 616, 268, 580, 262, 560, 282, 520, 256, 480, 280, 440, 258, 420, 284], hair, { strength: 1.4, w: 2.4 });
      s.shape([356, 222, 366, 140, 420, 82, 500, 66, 580, 82, 634, 140, 644, 222], navy, { strength: 1.5, w: 4 });
      for (const [a, b] of [[410, 442], [455, 470], [500, 500], [545, 530], [590, 558]]) s.line([a, 206, (a + b) / 2 - (500 - a) * .1, 140, b, 84], { w: 2 });
      s.shape([346, 208, 420, 188, 500, 182, 580, 188, 654, 208, 658, 250, 580, 232, 500, 226, 420, 232, 342, 250], '#86bfe8', { w: 3.6 });
      for (let x = 366; x < 650; x += 21) s.line([x, 212 - 20 * Math.cos((x - 500) / 110), x, 242 - 18 * Math.cos((x - 500) / 110)], { w: 2 });
      s.shape(oval(500, 54, 32, 29), C.aspen, { w: 3 });
      for (let i = 0; i < 12; i++) s.line([500 + s.vary(14), 54 + s.vary(12), 500 + 34 * Math.cos(i * .52), 54 + 31 * Math.sin(i * .52)], { w: 1.8 });
      face_(s, 500, 322, { blush: '#ea8066', smile: 34 });
      for (const [x, y] of [[418, 352], [434, 362], [446, 350], [556, 351], [570, 362], [582, 350]]) s.line(oval(x, y, 1.6, 1.6, 5), { close: true, w: 2, wobble: 0 });
      s.hatch([602, 304, 630, 304, 616, 374, 572, 420, 530, 432, 588, 380], { slant: -1, gap: 11 });
      // The sketchbook, waterfall and all
      const book = [540, 548, 770, 514, 806, 660, 574, 698];
      s.rub(book, { curve: false }).wash(book, '#f3dfae', { curve: false }).line(book, { close: true, curve: false, w: 3.8 });
      s.line([566, 554, 598, 690], { w: 2 });
      for (let i = 0; i < 8; i++) s.line(oval(549 + i * 4.4, 562 + i * 17.5, 9, 5, 7), { close: true, w: 2 });
      s.line([620, 570, 664, 562, 668, 600, 664, 660], { w: 2.4 }).line([752, 548, 712, 556, 716, 594, 724, 650], { w: 2.4 });
      s.wash([666, 564, 710, 556, 720, 646, 668, 656], C.water, { curve: false });
      for (const x of [676, 688, 700]) s.line([x, 568, x + 2, 610, x + 7, 646], { w: 1.8 });
      s.line([650, 662, 690, 650, 740, 654], { w: 2 });
      s.shape([520, 592, 552, 580, 578, 592, 584, 612, 566, 630, 530, 632, 512, 616], skin, { w: 3 }).line([552, 596, 580, 600], { w: 2 }).line([550, 610, 580, 614], { w: 2 });
      s.write('Rowan’s', 730, 336, { size: 68, turn: -.07 }).write('is better', 734, 400, { size: 68, turn: -.07 }).line([826, 430, 822, 466, 784, 496], { w: 2.2 }).line([804, 476, 782, 498, 806, 502], { w: 2.2 });
    },

    canyon(s: JournalPencil) {
      summit(s, 500, 400, 260, 170);
      s.line([380, 402, 640, 400], { w: 2, faint: true });
      trees(s, [[0, 404, 430, 70], [0, 432, 426, 60], [1, 590, 432, 62]]);
      // The falls, small and far away
      const end = [470, 440, 480, 372, 520, 350, 600, 352, 650, 380, 650, 446];
      s.shape(end, C.orange, { curve: false, strength: .8, w: 2.4 });
      falls(s, 556, 352, 392, 440, 22);
      const left = [15, 20, 330, 20, 352, 130, 380, 250, 420, 390, 452, 480, 380, 560, 240, 640, 130, 692, 15, 692];
      s.shape(left, C.orange, { curve: false, strength: 1.1, w: 3.6 }).wash(left, C.purple, { curve: false, strength: 1.1 });
      s.hatch([15, 26, 326, 26, 372, 250, 440, 470, 260, 610, 15, 640], { curve: false, slant: 1.35, gap: 17 });
      for (const y of [120, 260, 400, 520]) s.line([18, y, 160, y + 12, 330 + y * .12, y - 6 - y * .02], { w: 2, faint: true });
      const right = [985, 20, 760, 60, 690, 150, 660, 260, 640, 380, 622, 474, 700, 540, 985, 640];
      s.shape(right, C.orange, { curve: false, strength: 1.25, w: 3.6 });
      for (const t of [0, 1, 2, 3, 4, 5]) s.line([984, 90 + t * 88, 860, 122 + t * 76, 745 - t * 8, 176 + t * 60, 684 - t * 9, 226 + t * 46], { w: 2.2 });
      s.hatch([690, 150, 720, 170, 700, 460, 636, 470, 640, 380, 660, 260], { curve: false, slant: 1.5, gap: 9 });
      const floor = [452, 480, 622, 474, 700, 540, 985, 640, 985, 692, 130, 692, 240, 640, 380, 560];
      s.rub(floor, { curve: false }).wash(floor, C.dry, { curve: false, strength: .9 });
      const stream = [548, 446, 520, 480, 560, 520, 500, 580, 420, 640, 380, 692, 560, 692, 570, 640, 616, 580, 632, 520, 560, 480, 566, 446];
      s.rub(stream).wash(stream, C.water, { strength: 1.3 }).line(stream.slice(0, 12)).line(stream.slice(12));
      ripples(s, [[560, 545, 20], [530, 610, 32], [480, 662, 36]]);
      const path = [985, 610, 860, 574, 760, 540, 690, 520, 640, 486, 662, 482, 720, 506, 800, 522, 985, 566];
      s.rub(path).wash(path, C.trail, { strength: 1.2 }).line(path.slice(0, 10)).line(path.slice(10));
      s.line([860, 576, 856, 612], { w: 2 }).line([760, 542, 752, 574], { w: 2 });
      aspen(s, 716, 600, 210); aspen(s, 652, 520, 90);
      flecks(s, 240, 380, 640, 684, 6);
      stone(s, 300, 662, 34, C.orange); stone(s, 646, 666, 26, C.orange); tuft(s, 820, 664, 30); tuft(s, 230, 682, 26);
      s.write('straight up!', 420, 110, { size: 50 }).line([390, 124, 384, 80, 378, 40], { w: 2.4 }).line([364, 58, 377, 38, 394, 54], { w: 2.4 }).line([640, 116, 650, 76, 664, 38], { w: 2.4 }).line([644, 50, 665, 36, 676, 58], { w: 2.4 });
    },

    falls(s: JournalPencil) {
      summit(s, 175, 372, 300, 220);
      s.line([20, 380, 120, 366, 260, 372, 330, 360], { w: 2 });
      trees(s, [[0, 270, 398, 120], [1, 60, 404, 90], [0, 118, 402, 84], [1, 212, 404, 80]]);
      const rock = [30, 640, 60, 470, 160, 440, 250, 424, 330, 396, 380, 300, 420, 180, 470, 96, 560, 66, 700, 72, 860, 104, 985, 50, 985, 692, 30, 692];
      s.shape(rock, C.orange, { curve: false, strength: 1.2, w: 3.8 });
      for (const t of [0, 1, 2, 3, 4]) s.line([985, 130 + t * 82, 860, 172 + t * 76, 740, 180 + t * 78], { w: 2 });
      for (const t of [0, 1, 2]) s.line([450 - t * 34, 200 + t * 80, 480, 212 + t * 80, 500, 208 + t * 84], { w: 2 });
      for (let x = 666; x < 742; x += 15) s.line([x, 90 + s.rand() * 30, x + s.vary(6), 300, x + s.vary(9), 480 + s.rand() * 40], { w: 1.9, faint: true });
      s.hatch([420, 190, 500, 110, 508, 500, 350, 520, 330, 410, 384, 306], { curve: false, slant: 1.4, gap: 15 });
      pine(s, 800, 98, 86); pine(s, 852, 104, 66); pine(s, 760, 86, 52);
      // Where the cave is, if you know
      s.shape([636, 566, 640, 486, 668, 468, 700, 486, 706, 570], C.dark, { strength: 2.2 }).hatch([638, 560, 642, 488, 668, 470, 698, 488, 702, 566], { gap: 6 });
      falls(s, 580, 74, 262, 560, 104);
      for (const [x, y, r] of [[660, 262, 34], [508, 270, 24], [650, 300, 22]]) stone(s, x, y, r, C.orange);
      const ground = [20, 640, 180, 590, 360, 566, 470, 568, 580, 588, 700, 572, 840, 590, 985, 620, 985, 692, 20, 692];
      s.rub(ground).wash(ground, C.dry).line(ground.slice(0, 16));
      const pool = [470, 586, 520, 560, 640, 556, 700, 578, 660, 606, 540, 616, 470, 640, 430, 692, 300, 692, 350, 640, 440, 606];
      s.rub(pool).wash(pool, C.water, { strength: 1.4 }).line(pool, { close: true });
      ripples(s, [[560, 590, 30], [630, 584, 22], [470, 624, 24], [390, 672, 34]]);
      // Footbridge below the pool
      for (const y of [0, 34]) s.line([262, 606 + y, 380, 598 + y, 500, 610 + y], { w: 4 });
      for (const x of [268, 326, 384, 440, 494]) s.line([x, 600, x, 652], { w: 3.4, wobble: .5 });
      stone(s, 760, 634, 30); stone(s, 200, 652, 26); stone(s, 830, 656, 20); tuft(s, 906, 668, 40); tuft(s, 110, 664, 34);
    },

    creek(s: JournalPencil) {
      summit(s, 560, 286, 370, 226);
      s.line([330, 290, 430, 280, 700, 284, 780, 268], { w: 2 });
      woods(s, 390, 760, () => 318, 46, { gold: .5 });
      const right = [985, 150, 900, 206, 800, 280, 700, 330, 600, 344, 600, 400, 640, 470, 660, 560, 630, 692, 985, 692];
      s.rub(right, { curve: false }).wash([985, 150, 900, 206, 800, 280, 860, 300, 985, 270], C.orange, { curve: false }).wash([985, 270, 860, 300, 800, 280, 700, 330, 600, 344, 600, 400, 640, 470, 660, 560, 630, 692, 985, 692], C.grass, { curve: false, strength: .9 });
      s.line(right.slice(0, 10), { w: 3.6 }).line([985, 206, 900, 250, 836, 282], { w: 2 }).line([985, 270, 900, 292, 830, 300], { w: 2 });
      const left = [15, 380, 180, 352, 340, 332, 470, 336, 600, 344, 600, 400, 480, 520, 300, 692, 15, 692];
      s.rub(left, { curve: false }).wash(left, C.grass, { curve: false, strength: .9 }).line(left.slice(0, 10), { w: 3 });
      flecks(s, 40, 330, 460, 560, 16);
      flecks(s, 780, 960, 380, 670, 18);
      woods(s, 40, 440, (x: number) => 420 - x * .16, 190, { gap: .27, gold: .55 });
      const creek = [560, 344, 520, 380, 440, 460, 280, 570, 100, 692, 640, 692, 700, 600, 690, 520, 640, 440, 610, 392, 616, 346];
      s.rub(creek).wash(creek, C.water, { strength: 1.4 }).line(creek.slice(0, 10), { w: 3.6 }).line(creek.slice(10), { w: 3.6 });
      s.hatch([520, 380, 440, 460, 280, 570, 130, 680, 100, 676, 260, 552, 420, 440], { gap: 9, slant: 1.4 });
      const bar = [650, 470, 706, 476, 750, 520, 756, 580, 712, 600, 668, 560];
      s.shape(bar, C.dry, { w: 2.6 });
      for (let i = 0; i < 16; i++) s.line(oval(690 + s.vary(34), 536 + s.vary(38), 5, 3, 6), { close: true, w: 1.6, wobble: .3 });
      ripples(s, [[560, 402, 20], [530, 470, 30], [600, 500, 28], [420, 550, 40], [600, 590, 38], [300, 640, 46], [530, 660, 44], [220, 668, 30]]);
      // The way up: rock, rock, log, rock
      const log = [560, 440, 650, 412, 658, 428, 570, 458];
      s.shape(log, C.wood, { curve: false, strength: 1.5 }).line(oval(566, 449, 6, 10, 7), { close: true, w: 2 }).line([590, 442, 640, 426], { w: 1.8 });
      stone(s, 584, 386, 16); stone(s, 556, 424, 18); stone(s, 520, 500, 34); stone(s, 462, 566, 32); stone(s, 556, 600, 44); stone(s, 392, 634, 62);
      const hops = [392, 590, 430, 520, 458, 540, 482, 460, 514, 474, 530, 392, 560, 404, 580, 340, 586, 366];
      for (let i = 0; i + 5 < hops.length; i += 4) s.line(hops.slice(i, i + 6), { w: 2.4, wobble: .6 });
      s.write('hop', 262, 528, { size: 50 }).write('hop', 366, 432, { size: 44 }).write('hop', 484, 356, { size: 38 });
      tuft(s, 860, 480, 40); tuft(s, 900, 620, 48); fern(s, 830, 580, 46); tuft(s, 90, 610, 44); pine(s, 930, 420, 150);
    },

    bridge(s: JournalPencil) {
      // Looking along it to the far side
      s.line([20, 190, 140, 150, 260, 176, 420, 130, 600, 168, 760, 140, 985, 176], { w: 2 });
      s.wash([20, 190, 140, 150, 260, 176, 420, 130, 600, 168, 760, 140, 985, 176, 985, 250, 20, 260], C.purple, { strength: .6 });
      woods(s, 40, 980, (x: number) => 262 + 10 * Math.sin(x / 90), 150, { gap: .3, gold: .22 });
      const far = [15, 262, 220, 268, 420, 258, 640, 276, 820, 262, 985, 280, 985, 560, 860, 640, 700, 692, 300, 692, 180, 600, 15, 520];
      s.shape(far, C.rock, { curve: false, strength: .8 });
      s.wash([15, 258, 420, 254, 820, 258, 985, 276, 985, 304, 640, 300, 420, 284, 15, 292], C.grass);
      for (let x = 40; x < 980; x += 34 + s.rand() * 26) s.line([x, 296 + s.vary(8), x + s.vary(12), 400, x + s.vary(18), 470 + s.rand() * 110], { w: 2, faint: true });
      s.hatch([15, 300, 300, 292, 330, 680, 180, 596, 15, 516], { curve: false, slant: 1.4, gap: 14 });
      s.line([300, 380, 420, 396, 540, 386], { w: 1.8 }).line([640, 450, 760, 440, 850, 456], { w: 1.8 });
      woods(s, 380, 690, () => 690, 66, { gap: .4, gold: .1 });
      // The near bank, then the bridge between the posts
      const near = [15, 470, 120, 452, 230, 470, 280, 530, 262, 610, 300, 692, 15, 692];
      s.shape(near, C.grass);
      const A = [196, 470], B = [830, 268], deck = (t: number) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t + 96 * (1 - (2 * t - 1) ** 2)];
      const gone = (t: number) => t > .3 && t < .42 || t > .6 && t < .73, wide = (t: number) => 34 - 20 * t, rail = (t: number) => (78 - 40 * t) * (1 + .5 * (2 * t - 1) ** 2);
      const run = (from: number, to: number, f: (x: number) => number[]) => Array.from({ length: 13 }, (_, i) => f(from + (to - from) * i / 12)).flat();
      for (const side of [-1, 1]) {
        const edge = (t: number, up = 0) => { const [x, y] = deck(t); return [x + side * wide(t) * .35, y + side * wide(t) * .5 - up]; };
        s.line(run(0, 1, (t: number) => edge(t, rail(t))), { w: 3.6 }).line(run(0, 1, (t: number) => edge(t)), { w: 3 });
        for (let t = .04; t < 1; t += .064) s.line([...edge(t, rail(t)), ...edge(t)], { w: 1.8, wobble: .5 });
      }
      for (let t = .015; t < 1; t += .021 - .006 * t) {
        if (gone(t)) continue;
        const [x, y] = deck(t), w = wide(t), d = 9 - 4 * t;
        const plank = [x - w * .4, y - w * .55, x - w * .4 + d, y - w * .55 - d * .3, x + w * .4 + d, y + w * .55 - d * .3, x + w * .4, y + w * .55];
        s.wash(plank, C.wood, { curve: false, strength: 1.5 }).line(plank, { curve: false, close: true, w: 2, wobble: .5 });
      }
      for (const t of [.3, .42, .6, .73]) { const [x, y] = deck(t); s.line([x, y, x + s.vary(5), y + 26, x + s.vary(9), y + 46], { w: 3.4 }); }
      for (const [x, y, h, w] of [[178, 440, 170, 15], [214, 494, 180, 17], [822, 256, 78, 8], [842, 276, 82, 8]])
        s.shape([x - w / 2, y, x - w / 2, y - h, x + w / 2, y - h, x + w / 2, y], C.wood, { curve: false, strength: 1.6 });
      tuft(s, 70, 520, 44); tuft(s, 140, 610, 50); tuft(s, 226, 660, 40); fern(s, 70, 660, 56);
      s.write('gap', 446, 610, { size: 52 }).line([466, 570, 448, 540, 432, 520], { w: 2.6 }).line([432, 542, 431, 518, 452, 528], { w: 2.6 });
      s.write('bigger gap', 680, 560, { size: 52 }).line([730, 522, 704, 486, 660, 452], { w: 2.6 }).line([664, 474, 659, 451, 682, 454], { w: 2.6 });
      flecks(s, 40, 240, 500, 660, 12);
    },

    cave(s: JournalPencil) {
      const outer = [20, 20, 985, 20, 985, 692, 20, 692], mouth = [264, 612, 250, 604, 236, 430, 280, 250, 390, 150, 520, 122, 640, 160, 730, 270, 762, 430, 752, 604, 738, 612];
      // From inside, looking out through the water
      s.wash(outer, C.dark, { curve: false, strength: 1.5 }).wash(outer, C.purple, { curve: false, strength: .8 });
      s.hatch(outer, { curve: false, gap: 14, slant: -.8 });
      s.hatch([20, 20, 985, 20, 985, 240, 760, 300, 640, 150, 390, 140, 240, 300, 20, 240], { curve: false, gap: 13, slant: .7 });
      s.hatch([770, 300, 985, 240, 985, 692, 770, 640], { curve: false, gap: 12, slant: 1.5 });
      s.rub(mouth).wash(mouth, C.water, { strength: .8 }).wash([290, 600, 300, 460, 520, 420, 710, 470, 724, 600], C.aspen, { strength: .45 });
      s.line(mouth, { w: 5 });
      for (let i = 0; i < 25; i++) {
        const x = 268 + i * 19.5, top = 140 + ((x - 510) / 240) ** 2 * 215;
        s.line([x, top + s.rand() * 50, x + s.vary(8), 390, x + s.vary(12), 588 - s.rand() * 60], { w: 1.6 + s.rand() * 1.8, faint: i % 3 > 0 });
      }
      for (let i = 0; i < 11; i++) s.line(oval(276 + i * 46, 600 + s.vary(8), 26, 15, 6).slice(0, 10), { w: 2.2 });
      const floor = [20, 660, 140, 622, 260, 610, 500, 622, 750, 612, 880, 632, 985, 670, 985, 692, 20, 692];
      s.line(floor.slice(0, 14), { w: 3.6 });
      // The dry shelf, the paper and the lamp
      s.shape([640, 690, 630, 560, 700, 530, 900, 536, 944, 566, 950, 690], C.rock, { curve: false, strength: 1.4, w: 4 });
      s.line([630, 560, 760, 574, 944, 566], { w: 3 }).hatch([640, 684, 634, 572, 760, 584, 940, 576, 946, 684], { curve: false, gap: 12, slant: 1.3 });
      s.shape([724, 550, 818, 540, 840, 558, 744, 570], '#f7e3a6', { curve: false, w: 3 }).line([760, 554, 780, 552, 800, 556], { w: 1.8 });
      const glow = oval(886, 500, 92, 88);
      s.rub(oval(886, 502, 78, 74)).wash(glow, C.aspen, { strength: 1.1 }).wash(oval(886, 506, 48, 46), C.orange, { strength: .8 });
      s.shape([866, 546, 868, 490, 906, 490, 908, 546], '#ffd36b', { curve: false }).shape([862, 490, 886, 472, 912, 490], C.dark, { curve: false, strength: 2 });
      s.line([872, 474, 886, 446, 902, 474], { w: 2.4 }).line([886, 536, 880, 522, 887, 506, 893, 522, 886, 536], { w: 2.4 });
    },

    camp(s: JournalPencil) {
      summit(s, 430, 366, 640, 336);
      s.line([20, 330, 120, 300, 200, 318, 250, 340], { w: 2.2 }).line([660, 330, 780, 296, 880, 316, 985, 290], { w: 2.2 });
      // The low crag that closes in the basin
      const crag = [15, 440, 20, 380, 110, 360, 200, 376, 330, 368, 470, 380, 610, 366, 740, 374, 800, 340, 985, 330, 985, 460, 15, 470];
      s.shape(crag, C.rock, { curve: false, strength: .9 });
      for (let x = 40; x < 980; x += 26 + s.rand() * 22) s.line([x, 384 + s.vary(8), x + s.vary(6), 440], { w: 2, faint: true });
      s.line([20, 410, 300, 402, 600, 408, 980, 392], { w: 2 });
      const field = [15, 452, 200, 436, 480, 444, 760, 436, 985, 446, 985, 692, 15, 692];
      s.rub(field).wash(field, C.grass, { strength: 1.1 }).line(field.slice(0, 10));
      trees(s, [[0, 770, 460, 190], [0, 850, 470, 220], [1, 916, 480, 210], [0, 966, 474, 190], [1, 90, 474, 130], [0, 40, 470, 110]]);
      // Tent
      s.shape([520, 590, 596, 452, 628, 448, 712, 474, 776, 578, 690, 610], C.orange, { curve: false, w: 4, strength: 1.5 });
      s.line([628, 448, 690, 610], { w: 3 }).shape([566, 602, 604, 478, 648, 606], C.dark, { curve: false, strength: 1.8 });
      s.hatch([640, 466, 712, 478, 772, 576, 694, 604], { curve: false, gap: 12, slant: 1 });
      s.line([520, 590, 486, 610], { w: 2 }).line([776, 578, 810, 594], { w: 2 }).line([596, 452, 584, 436], { w: 3 }).line([628, 448, 634, 432], { w: 3 });
      // Fire, its smoke, and the two logs
      flecks(s, 40, 960, 490, 670, 34);
      s.rub(oval(376, 566, 62, 58)).wash(oval(376, 566, 70, 62), C.aspen, { strength: .9 });
      s.shape([346, 606, 338, 570, 360, 542, 366, 562, 382, 516, 396, 556, 410, 546, 416, 580, 404, 608], C.orange, { strength: 1.6 }).line([366, 604, 366, 582, 380, 558, 390, 584, 386, 604], { w: 2.4 });
      for (let i = 0; i < 8; i++) stone(s, 376 + 56 * Math.cos(i * .785), 612 + 17 * Math.sin(i * .785), 13);
      s.line([380, 498, 366, 460, 396, 420, 374, 380, 402, 330, 386, 290], { w: 2.4, faint: true }).line([392, 496, 384, 456, 412, 414, 392, 372, 420, 318], { w: 2, faint: true });
      for (const [x, y, k] of [[176, 612, -.16], [440, 640, .1]]) {
        s.shape([x, y, x + 140, y + 140 * k, x + 144, y + 140 * k + 34, x + 4, y + 36], C.wood, { curve: false, strength: 1.5 });
        s.shape(oval(x + 2, y + 18, 11, 18), '#dcb485', { w: 2.6 }).line(oval(x + 2, y + 18, 5, 9, 7), { close: true, w: 1.6 });
        s.line([x + 30, y + 14 + 30 * k, x + 110, y + 14 + 110 * k], { w: 1.8 });
      }
      tuft(s, 90, 570, 36); tuft(s, 880, 600, 44); tuft(s, 730, 666, 38); tuft(s, 110, 672, 42); fern(s, 900, 676, 50);
      s.write('tomorrow…', 660, 110, { size: 54 });
    },
  };

  // Dots for eyes, as everyone on this mountain has.
  function face_(s: JournalPencil, x: number, y: number, { blush, smile }: { blush: string, smile: number }) {
    for (const side of [-1, 1]) {
      s.wash(oval(x + side * 82, y + 44, 26, 17), blush, { strength: .7 });
      s.dot(x + side * 52, y, 11, 15);
      s.line([x + side * 30, y - 34, x + side * 54, y - 44, x + side * 80, y - 34], { w: 6 });
    }
    s.line([x - 5, y + 12, x - 13, y + 32, x + 6, y + 36], { w: 3 });
    s.line([x - smile, y + 62, x - smile * .4, y + 72, x + smile * .4, y + 72, x + smile, y + 60], { w: 3.6 });
  }

  // The ones small enough to use on a map as well.
  const sketchParts = { C, oval, place, summit, pine, aspen, woods, tuft, fern, stone, ripples, flecks, tower, bench, falls, face: face_ };
  return { sketches, sketchParts };
}
Object.assign(window.QuietAscent, createSketchesModule());

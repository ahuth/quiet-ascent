// Things to read and look at. What each says is here. Where it lies comes from the building or
// the island it was left in, which puts an anchor in `level.finds`.
//
// The photographs are of the real country. The camera stands where the photographer did, and the
// print is made from what it sees, so a picture can't drift from the place when something moves.
function createFindsModule(QA: Window['QuietAscent']) {
  const V = THREE.Vector3, MU = THREE.MathUtils;

  // `page` is the journal page a find belongs to, and `fact` the line it adds there.
  type Find = {
    title: string;
    page: PageId | [PageId, ...PageId[]];
    fact?: JournalFact;
    photo?: keyof typeof shots | 'district';
    drawn?: keyof typeof drawings;
    body: string;
    [field: string]: unknown;
  };
  const items = {
    split: { page: 'split', promptText: 'Look at the photo', photo: 'split', title: 'Upper Station trail, 1938', body: 'On the mount: “Two days to clear the way through Split Rock. Nobody would touch the cedar.”' },
    district: { page: 'station', fact: 'station-map', promptText: 'Look at the map', photo: 'district', title: 'Ranger District, 1949', body: 'Someone has crossed out the ravine bridge in red pencil and written “closed ’52” by Upper Station.' },
    trails: { page: 'station', fact: 'station-trails', promptText: 'Read the trail list', title: 'Trails kept from this station', body: 'Pass trail, to Cinder Ridge\nCabins\nLake trail and dock\nOverlook\nCanyon Rim\n\nUpper Station trail: withdrawn 1952, bridge out.' },
    survey: { page: 'station', fact: 'station-survey', promptText: 'Read the survey', title: 'Timber survey', heading: 'Lower basin, sheet 4', body: '118 trees measured. Tallest 63 metres. The widest would not go round with the tape, so we used the clothes line and measured that.\n\nAsked for a figure in board feet. Recommend they come and look at it first.' },
    ledger: { page: 'station', fact: 'station-ledger', promptText: 'Open the ledger', title: 'Snow and rain', body: 'Jan 9.   Snow, 140 cm at the stake.\nJan 10.  Snow. Stake gone.\nJan 14.  Found the stake.\nMar 2.   Rain on snow. Creek up over the second step.\nMar 3.   Rain.\nMar 4.   Rain.\nMar 5.   Clear. Could see all the way to the tower.' },
    bear: { page: 'station', fact: 'station-bear', promptText: 'Read the note', title: 'To whoever’s on next', body: 'The bear has worked out the pantry latch. I’ve put a bolt on it, and a second bolt.\n\nShe doesn’t want any trouble. She wants the syrup.' },

    logbook: { page: 'upper', fact: 'upper-log', promptText: 'Read the logbook', title: 'Upper Station, day book', heading: 'The last page used', body: 'Sept 28.  Bridge went in the night. No one on it.\nOct 2.    Walked round by the rock. Three hours.\nOct 9.    Last crates went up with the mules.\nOct 11.   Told to close for winter. Not told about spring.\nOct 12.   Stove out. Shutters to. Left the kettle.' },
    weather: { page: 'upper', fact: 'upper-weather', promptText: 'Read the weather sheets', title: 'Weather, every three hours', body: 'Three columns of figures, day and night, in two people’s handwriting. None of them are missing.\n\nStamped at the foot of each sheet: COPY TO THE LABORATORY.' },
    slip: { page: 'upper', fact: 'upper-slip', promptText: 'Read the slip', title: 'Delivery', body: 'Four crates for the laboratory.\nHold here until the upper road is clear.\nKeep dry. This way up.' },
    rangers: { page: 'rangers', promptText: 'Look at the photo', photo: 'rangers', title: 'A photograph', body: 'On the back: “Forty crates since May. My back has asked to be transferred.”' },

    marks: { page: 'cabins', fact: 'cabins-marks', promptText: 'Look at the door frame', drawn: 'marks', title: 'Marks on the door frame', body: 'Three children, every summer from 1969 to 1974. After that nobody grew.' },
  } satisfies Record<string, Find & { promptText: string }>;

  // What is in the tin. Each can be taken out and looked at on its own.
  const box = [
    { id: 'photo', fact: 'box-photo', page: ['box', 'family'], label: 'A photograph', photo: 'family', title: 'A photograph', body: 'On the back: “Lake, August. Annie would not stand still.”' },
    { id: 'letter', fact: 'box-letter', page: 'box', label: 'A letter', title: 'To us', body: 'Hello from when we were kids.\n\nPeter is going to fly planes, or else drive the bus. Ruth is going to live here all year and not just summer. Annie wants a dog. If you are old and Annie still hasn’t got a dog, get her one.\n\nIf you aren’t us, you can look, but please put it all back.', signature: 'Ruth (I have the best writing)' },
    { id: 'drawing', fact: 'box-drawing', page: 'box', label: 'A drawing', drawn: 'lake', title: 'A drawing', body: 'Crayon. The fish is bigger than the boat.' },
    { id: 'marble', fact: 'box-marble', page: 'box', label: 'A marble', drawn: 'marble', title: 'A glass marble', body: 'Blue, with a white twist through it and a chip on one side. It’s still cold from the ground.' },
    { id: 'note', fact: 'box-note', page: 'box', label: 'A note', title: 'August 9, 1974', body: 'Peter, Ruth and Annie buried this. Annie is six so she only dug a bit.\n\nWe are coming back when we are old.' },
  ] satisfies (Find & { id: string, label: string })[];

  // ------------------------------------------------------------- PHOTOGRAPHS
  // Where the photographer stood, what at, and who was in the way. `people` are [x, z, facing, size].
  interface PhotoSite { at(u: number, y: number, v: number): THREE.Vector3; yaw: number }
  interface PhotoLevel {
    sites: { station: PhotoSite; forgotten: PhotoSite };
    pier: { yaw: number; y: number; start: XZ; end: XZ };
    boat?: { model?: { group: THREE.Object3D } };
    splitRock?: { deadfall?: THREE.Object3D[] };
    pictures?: { id: string; mesh: THREE.Mesh }[];
    finds?: Record<string, { position: THREE.Vector3; reach: number }>;
    interactables: Record<string, unknown>[];
  }
  interface ShotSpec {
    from: [number, number, number];
    look: [number, number, number];
    fov: number;
    years: number;
    people: [number, number, number, number, number?][];
  }
  type ShotFn = (level: PhotoLevel, plan: { splitRock: { at: [number, number] } }) => ShotSpec;

  const at = (site: PhotoSite, u: number, v: number): [number, number] => { const p = site.at(u, 0, v); return [p.x, p.z]; };
  const shots: Record<string, ShotFn> = {
    split: (_, { splitRock: { at: [x, z] } }) => ({ from: [x + 15, z - 1, 1.7], look: [x, z, 4.3], fov: 58, years: 1938,
      people: [[x + 5.9, z - 3.4, 1.4, 1], [x + 6.3, z - 2.1, 1.5, .95], [x + 6.5, z + .9, 1.6, 1.05], [x + 6.2, z + 2.3, 1.7, 1]] }),
    rangers: ({ sites: { forgotten: s } }) => ({ from: [...at(s, -6.4, 8.6), 1.7], look: [...at(s, -4.2, 0), 1.3], fov: 42, years: 1951,
      people: [[...at(s, -4, 3.7), s.yaw - .2, 1.05], [...at(s, -3.1, 3.9), s.yaw - .35, .97]] }),
    family: ({ pier }) => { const s = Math.sin(pier.yaw), c = Math.cos(pier.yaw), { start: a, end: b } = pier, p = (along: number, off: number, turn: number, size: number): [number, number, number, number, number] => [MU.lerp(a.x, b.x, along) + c * off, MU.lerp(a.z, b.z, along) - s * off, pier.yaw + Math.PI + turn, size, pier.y];
      return { from: [a.x - s * 2.4 - c * .5, a.z - c * 2.4 + s * .5, 2], look: [b.x + s * 14, b.z + c * 14, 2.6], fov: 46, years: 1974, people: [p(.44, -.42, 0, 1.12), p(.47, .06, .1, .86), p(.43, .42, -.2, .78), p(.5, .62, 1.9, .58)] }; },
  };
  const COATS = [0x6b5b48, 0x3d4a52, 0x8a7a60, 0x55403a, 0x4d5a48], HAIR = [0x2a2024, 0x6a4a34, 0x3a2c28, 0x8a6a48, 0x4a3a38], SKIN = [0xe2b394, 0xc08a66, 0x8a5a44, 0xe8c0a0, 0xa87454];
  const W = 840, H = 600, EDGE = 26;

  // A print of its age: brown and soft before the war, faded orange by the seventies.
  function develop(source: HTMLCanvasElement, years: number) {
    const canvas = document.createElement('canvas'), ctx = window.QuietAscent.canvas2D(canvas, { willReadFrequently: true });
    canvas.width = W + EDGE * 2; canvas.height = H + EDGE * 2;
    ctx.fillStyle = years > 1960 ? '#f1eadb' : '#ece0c8'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const { width: sw, height: sh } = source, wide = Math.min(sw, sh * W / H), high = wide * H / W;
    ctx.imageSmoothingQuality = 'high'; ctx.drawImage(source, (sw - wide) / 2, (sh - high) / 2, wide, high, EDGE, EDGE, W, H);
    const image = ctx.getImageData(EDGE, EDGE, W, H), d = image.data, rand = QA.seeded(years, 7), colour = years > 1960;
    // Whoever printed it chose the paper to suit: the darkest and lightest things in it come out dark and light.
    const tone = (i: number) => (d[i] * .34 + d[i + 1] * .5 + d[i + 2] * .16) / 255, tones: number[] = []; for (let i = 0; i < d.length; i += 404) tones.push(tone(i)); tones.sort((a, b) => a - b); const low = tones[tones.length * .01 | 0], high_ = tones[tones.length * .985 | 0];
    const dark = [52, 38, 32], mid = [150, 122, 94], light = [240, 226, 196];
    for (let i = 0; i < d.length; i += 4) {
      const x = (i / 4 % W) / W - .5, y = (i / 4 / W | 0) / H - .5, edge = 1 - .9 * Math.max(0, x * x + y * y - .12), grain = (rand() - .5) * 15;
      const sum = MU.clamp((tone(i) - low) / (high_ - low), 0, 1), l = MU.clamp((sum ** .82 * .9 + .05) * edge, 0, 1), k = l < .5 ? l * 2 : l * 2 - 1, from = l < .5 ? dark : mid, to = l < .5 ? mid : light;
      for (let j = 0; j < 3; j++) { const print = from[j] + (to[j] - from[j]) * k; d[i + j] = (colour ? .52 * (d[i + j] * .86 + [40, 24, 8][j]) * edge + .48 * print + [8, 2, -6][j] : print) + grain; }
    }
    ctx.putImageData(image, EDGE, EDGE);
    for (let i = 0; i < 5; i++) { ctx.strokeStyle = `rgba(250,240,215,${.12 + .2 * rand()})`; ctx.lineWidth = .8; const x = EDGE + rand() * W, y = EDGE + rand() * H; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rand() - .5) * 90, y + (rand() - .5) * 60); ctx.stroke(); }
    return canvas;
  }

  // The map on the office wall, drawn from the ground itself. Trails nobody keeps up are not on it.
  function district(world: { graph: { inChasm(x: number, z: number): boolean }; getGrottoGroundHeight(x: number, z: number): number | null }) {
    const plan = QA.woodland2, graph = world.graph, x0 = -322, x1 = 236, z0 = -878, z1 = -196, k = 1.5, w = Math.round((x1 - x0) * k), h = Math.round((z1 - z0) * k);
    const canvas = document.createElement('canvas'), ctx = window.QuietAscent.canvas2D(canvas), pad = 34; canvas.width = h + pad * 2; canvas.height = Math.round((h + pad * 2) * .76);
    // It hangs the long way, with north at the left.
    const X = (_x: number, z: number) => pad + (z1 - z) * k, Y = (x: number) => pad + (x - x0) * k * (canvas.height - pad * 2) / w;
    ctx.fillStyle = '#e9ddbf'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const step = 4, high = (x: number, z: number) => graph.inChasm(x, z) ? -20 : world.getGrottoGroundHeight(x, z) ?? 60, old: { was?: number; now: number }[] = [];
    for (let x = x0; x < x1; x += step) for (let z = z0, i = 0; z < z1; z += step, i++) {
      const y = high(x, z), band = Math.floor(y / 8), near = old[i], left = i ? old[i - 1]?.now : undefined; old[i] = { was: near?.now, now: band };
      const t = MU.clamp((y + 20) / 110, 0, 1); ctx.fillStyle = `rgb(${205 + 28 * t | 0},${212 - 8 * t | 0},${172 + 8 * t | 0})`;
      if (near && near.now !== band || i && left !== band) ctx.fillStyle = '#b79a70';
      ctx.fillRect(X(x, z + step), Y(x), step * k + .6, step * k * (canvas.height - pad * 2) / w + .6);
    }
    const line = (pts: number[][], style: string, width: number, dash: number[] = []) => { ctx.strokeStyle = style; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.lineJoin = ctx.lineCap = 'round'; ctx.beginPath(); (QA.Sketch.trace(pts.flatMap(([x, z]) => [X(x, z), Y(x)])) as [number, number][]).forEach(([u, v], i) => i ? ctx.lineTo(u, v) : ctx.moveTo(u, v)); ctx.stroke(); };
    ctx.save(); ctx.beginPath(); ctx.rect(pad, pad, canvas.width - pad * 2, canvas.height - pad * 2); ctx.clip();
    for (const { pts, island } of plan.lakes) {
      ctx.fillStyle = '#9fc0c0'; ctx.beginPath(); (QA.Sketch.trace(pts.flatMap(([x, z]) => [X(x, z), Y(x)]), { close: true }) as [number, number][]).forEach(([u, v], i) => i ? ctx.lineTo(u, v) : ctx.moveTo(u, v)); ctx.fill(); ctx.strokeStyle = '#4f7c86'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#d3d6ae'; ctx.beginPath(); ctx.ellipse(X(0, island.z), Y(island.x), 24, 17, 0, 0, 7); ctx.fill(); ctx.stroke();
    }
    for (const { points } of Object.values(plan.water)) line(points, '#4f7c86', 2);
    for (const [id, pts] of Object.entries(plan.trails)) if (!plan.faint.includes(id)) line(pts, '#9c3f2b', 2.6, [9, 7]);
    // In 1949 the Upper Station trail was still open; draw it through Split Rock and across the ravine, with the bridge crossed out in red pencil.
    line(plan.trails.oldWay, '#9c3f2b', 2.2, [6, 6]);
    line(plan.trails.oldHollow, '#9c3f2b', 2.2, [6, 6]);
    line([[-153.5, -367], [-170, -384], [-184, -397.6]], '#9c3f2b', 2, [4, 5]);
    { const bx = X(-170, -384), by = Y(-170); ctx.strokeStyle = '#b43424'; ctx.lineWidth = 3.2; ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(bx - 9, by - 9); ctx.lineTo(bx + 9, by + 9); ctx.moveTo(bx + 9, by - 9); ctx.lineTo(bx - 9, by + 9); ctx.stroke(); }
    line(plan.homes.poles, '#6d6356', 1.2, [2, 6]);
    ctx.setLineDash([]); ctx.fillStyle = '#3b2c22'; ctx.textAlign = 'center';
    const { places } = plan, name = (text: string, [x, z]: number[], dx: number, dy: number, size = 24, dot = true) => { ctx.font = `italic ${size}px Georgia, serif`; if (dot) { ctx.beginPath(); ctx.arc(X(x, z), Y(x), 4.5, 0, 7); ctx.fill(); } ctx.strokeStyle = '#e4dbba'; ctx.lineWidth = 5; ctx.strokeText(text, X(x, z) + dx, Y(x) + dy); ctx.fillText(text, X(x, z) + dx, Y(x) + dy); };
    name('Cabins', places.cabins, 0, 34); name('Ranger Station', places.station, 20, 36); name('Overlook', places.overlook, 0, 34); name('Canyon Rim', places.camp, -52, 36); name('Dock', places.dock, -42, 6); name('Split Rock', places.splitRock, 0, -14); name('Upper Station', places.oldStation, 0, -16); name('The pass', places.pass, 30, 34);
    ctx.fillStyle = '#9c3424'; ctx.font = 'italic 18px Georgia, serif'; ctx.strokeStyle = '#e4dbba'; ctx.lineWidth = 4;
    ctx.strokeText('(closed ’52)', X(places.oldStation[0], places.oldStation[1]), Y(places.oldStation[0]) + 24);
    ctx.fillText('(closed ’52)', X(places.oldStation[0], places.oldStation[1]), Y(places.oldStation[0]) + 24);
    ctx.fillStyle = '#3b2c22';
    name('The Lake', [-205, -640], 0, 0, 32, false);
    ctx.restore(); ctx.strokeStyle = '#3b2c22'; ctx.lineWidth = 3; ctx.strokeRect(pad, pad, canvas.width - pad * 2, canvas.height - pad * 2);
    return canvas;
  }

  // ---------------------------------------------------------- DRAWN BY HAND
  const sheet = (w: number, h: number, paper: string): [HTMLCanvasElement, CanvasRenderingContext2D] => { const canvas = document.createElement('canvas'), ctx = window.QuietAscent.canvas2D(canvas); canvas.width = w; canvas.height = h; ctx.fillStyle = paper; ctx.fillRect(0, 0, w, h); return [canvas, ctx]; };
  const drawings: Record<string, () => HTMLCanvasElement> = {
    // Annie, aged six: everything from the side, and the sun in the corner.
    lake() {
      // Annie, aged six: everything from the side, the sun in the corner, and the same jagged peaks and X as the cave map.
      const [canvas, ctx] = sheet(900, 620, '#f4ecd8'), s = new QA.Sketch(1974), crayon = (color: string, w = 11) => ({ color, w, wobble: 3.4, grain: [-.25, 1.5] as [number, number] });
      s.line([140, 290, 230, 175, 310, 255, 420, 130, 520, 245, 610, 160, 710, 265, 860, 220], crayon('#6d6870', 9));
      for (let i = 0; i < 11; i++) s.line([30, 392 + i * 19, 240, 384 + i * 19 + s.vary(8), 480, 396 + i * 19, 700, 386 + i * 19 + s.vary(8), 872, 394 + i * 19], crayon(i % 3 ? '#3f86b8' : '#5aa7c9', 13));
      s.line([560, 392, 600, 340, 660, 316, 740, 330, 800, 392], crayon('#4f8f4a', 14)); for (let i = 0; i < 9; i++) s.line([582 + i * 23, 384, 594 + i * 23, 348 - 16 * Math.sin(i / 8 * 3.14)], crayon('#5c9f52', 15));
      s.line([700, 322, 716, 250, 770, 206, 838, 196], crayon('#7a4a2c', 15)); for (const [x, y] of [[838, 190], [804, 184], [858, 212], [780, 196]]) s.line([x - 26, y, x, y - 18, x + 26, y, x, y + 14, x - 22, y - 4], crayon('#2f7344', 13));
      // The red X at the roots of the bent pine, matching the map behind the falls.
      s.line([654, 322, 694, 360], crayon('#a33b28', 11)).line([694, 322, 654, 360], crayon('#a33b28', 11));
      s.write('?', 766, 294, { size: 54, color: '#4e4537' });
      s.line([150, 372, 176, 418, 330, 418, 364, 368, 150, 372], crayon('#c8442f', 13)).line([170, 390, 346, 388], crayon('#c8442f', 15)).line([180, 404, 334, 404], crayon('#c8442f', 15));
      for (const [x, h, hair, shirt] of [[196, 96, '#6a4326', '#2f6fb0'], [254, 84, '#c77a2c', '#d8a22a'], [306, 56, '#c77a2c', '#d0529a']] as [number, number, string, string][]) {
        const y = 368 - h; s.line(Array.from({ length: 9 }, (_, i) => [x + 19 * Math.cos(i * .8), y + 19 * Math.sin(i * .8)]).flat(), crayon('#2b2530', 5)).line([x - 18, y - 8, x, y - 24, x + 18, y - 8], crayon(hair, 10)).line([x, y + 20, x, 366], crayon(shirt, 17)).line([x - 30, y + 30, x, y + 36, x + 30, y + 24], crayon('#2b2530', 5)).line([x - 9, y + 4, x, y + 10, x + 9, y + 4], crayon('#c8442f', 4)); for (const d of [-7, 7]) s.line([x + d, y - 4, x + d + 1, y - 2], crayon('#2b2530', 6));
      }
      s.line([390, 520, 450, 478, 560, 470, 650, 512, 560, 560, 450, 556, 390, 520], crayon('#e08a2e', 13)).line([648, 512, 704, 474, 698, 556, 648, 512], crayon('#e08a2e', 13)).line([440, 504, 444, 508], crayon('#2b2530', 13)).line([410, 530, 430, 540, 450, 534], crayon('#2b2530', 6));
      s.line(Array.from({ length: 11 }, (_, i) => [70 + 44 * Math.cos(i * .68), 74 + 44 * Math.sin(i * .68)]).flat(), crayon('#efb52c', 16)); for (let i = 0; i < 7; i++) { const a = i * .3 - .1; s.line([70 + 66 * Math.cos(a), 74 + 66 * Math.sin(a), 70 + 116 * Math.cos(a), 74 + 116 * Math.sin(a)], crayon('#efb52c', 10)); }
      s.write('ME', 292, 232, { size: 46, color: '#d0529a' }).write('ANNIE', 690, 600, { size: 62, color: '#7b4aa0' }); s.draw(ctx); return canvas;
    },
    marble() {
      const [canvas, ctx] = sheet(900, 480, '#e8dcc4'), x = 450, y = 226, r = 158;
      const shade = ctx.createRadialGradient(x + 40, y + r + 14, 10, x + 40, y + r + 14, 210); shade.addColorStop(0, 'rgba(70,60,70,.55)'); shade.addColorStop(1, 'rgba(70,60,70,0)'); ctx.save(); ctx.translate(0, y + r + 14); ctx.scale(1, .2); ctx.translate(0, -(y + r + 14)); ctx.fillStyle = shade; ctx.fillRect(x - 220, y - 100, 520, 560); ctx.restore();
      const glow = ctx.createRadialGradient(x + 62, y + 74, 8, x + 62, y + 74, 120); glow.addColorStop(0, 'rgba(110,190,235,.65)'); glow.addColorStop(1, 'rgba(110,190,235,0)');
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
      const glass = ctx.createRadialGradient(x + 60, y + 78, 10, x, y, r); glass.addColorStop(0, '#8fd0ee'); glass.addColorStop(.42, '#3f8fd0'); glass.addColorStop(.8, '#1f569c'); glass.addColorStop(1, '#143a70'); ctx.fillStyle = glass; ctx.fillRect(x - r, y - r, r * 2, r * 2);
      for (const [turn, tone] of [[0, '#f2f6f4'], [.5, '#bfe0ee'], [1, '#e9f2f0']] as [number, string][]) { ctx.strokeStyle = tone; ctx.lineCap = 'round'; for (let i = 0; i < 60; i++) { const t = i / 59, a = t * 4.6 + turn * 1.2, u = x - 104 + 208 * t, v = y + Math.sin(a) * 52 * Math.sin(Math.PI * t) + (t - .5) * -70; ctx.globalAlpha = .5; ctx.lineWidth = 3 + 11 * Math.abs(Math.cos(a)) * Math.sin(Math.PI * t); ctx.beginPath(); ctx.moveTo(u, v); ctx.lineTo(u + 5, v - 1); ctx.stroke(); } }
      ctx.globalAlpha = 1; ctx.fillStyle = glow; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.ellipse(x - 62, y - 76, 34, 20, -.7, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(x - 98, y - 30, 8, 12, .3, 0, 7); ctx.fill();
      ctx.fillStyle = '#dceaf0'; ctx.beginPath(); ctx.moveTo(x + 138, y - 74); ctx.lineTo(x + 110, y - 58); ctx.lineTo(x + 126, y - 34); ctx.lineTo(x + 156, y - 26); ctx.fill(); ctx.restore(); return canvas;
    },
    // Pencil on cream paint. Everyone's line gets higher until the last summer.
    marks() {
      const [canvas, ctx] = sheet(900, 560, '#e3d8bd'), rand = QA.seeded(1969, 5), s = new QA.Sketch(69);
      for (let i = 0; i < 26; i++) { ctx.fillStyle = i % 2 ? 'rgba(150,120,80,.10)' : 'rgba(255,250,230,.16)'; ctx.fillRect(rand() * 900, 0, 2 + rand() * 9, 560); }
      ctx.fillStyle = '#6a5040'; ctx.fillRect(0, 0, 120, 560); ctx.fillRect(790, 0, 110, 560); ctx.fillStyle = 'rgba(40,24,18,.35)'; ctx.fillRect(112, 0, 8, 560); ctx.fillRect(790, 0, 8, 560);
      const kids: [string, number, string, (number | null)[]][] = [['P', 212, '#39404e', [286, 250, 216, 176, 134, 88]], ['R', 408, '#8a3a2c', [392, 352, 318, 282, 244, 210]], ['A', 604, '#2f6a66', [null, null, 498, 446, 400, 362]]];
      for (const [name, x, color, heights] of kids) heights.forEach((y, i) => { if (y === null) return; s.line([x - 52, y + s.vary(3), x + 52, y + s.vary(3)], { color, w: 5, wobble: 1 }); s.write(`${name} ’${69 + i}`, x + 62, y + 10, { size: 36, turn: s.vary(.05), color }); });
      s.draw(ctx); return canvas;
    },
  };

  interface AlbumGame {
    scene: THREE.Scene;
    renderer: THREE.WebGLRenderer;
    camera: THREE.Camera;
    world: { graph: { inChasm(x: number, z: number): boolean }; getGrottoGroundHeight(x: number, z: number): number | null; flora: { update(p: THREE.Vector3): void }; sky: { position: THREE.Vector3 } };
    level: PhotoLevel;
    ada: { group: THREE.Object3D; dropShadow: THREE.Object3D };
    hikers: { people: { root: THREE.Object3D }[] };
    dustPuffs: { mesh: THREE.Object3D }[];
  }

  // ----------------------------------------------------------------- ALBUM
  // Prints and drawings, each made once, when somebody is about to look at it.
  class Album {
    game: AlbumGame;
    made: Record<string, HTMLCanvasElement>;
    wall: { id: string; mesh: THREE.Mesh }[];
    spot?: THREE.Vector3;

    constructor(game: AlbumGame) { this.game = game; this.made = {}; this.wall = game.level.pictures || []; }

    get(id: string) {
      if (!this.made[id]) this.made[id] = drawings[id] ? drawings[id]() : id === 'district' ? district(this.game.world) : this.take(id);
      return this.made[id];
    }
    // A second copy, since a canvas can only be in one place on a page.
    copy(id: string) { const from = this.get(id), to = document.createElement('canvas'); to.width = from.width; to.height = from.height; window.QuietAscent.canvas2D(to).drawImage(from, 0, 0); return to; }

    take(id: string, shot: ShotFn = shots[id]) {
      const { game } = this, { scene, renderer, world, level } = game, { from, look, fov, people, years } = shot(level, QA.landscape as unknown as { splitRock: { at: [number, number] } }), ground = (x: number, z: number) => world.getGrottoGroundHeight(x, z) ?? 0;
      const aspect = renderer.domElement.width / renderer.domElement.height, lens = new THREE.PerspectiveCamera(fov, aspect, .2, 6000);
      if (aspect < W / H) { lens.fov = 2 * MU.RAD2DEG * Math.atan(Math.tan(fov * MU.DEG2RAD / 2) * W / H / aspect); lens.updateProjectionMatrix(); }
      lens.position.set(from[0], Math.max(ground(from[0], from[1]), id === 'family' ? level.pier.y : -99) + from[2], from[1]);
      const aim = new V(look[0], id === 'before' || id === 'family' ? look[2] : ground(look[0], look[1]) + look[2], look[1]); lens.lookAt(aim); lens.layers.enable(1); lens.updateMatrixWorld(true);
      const posed = people.map(([x, z, yaw, size, y = ground(x, z)], i: number) => { const { root, legs, arms } = QA.makeHiker({ skin: SKIN[i % 5], hair: HAIR[(i * 2 + years) % 5], coat: COATS[(i + years) % 5], trim: COATS[(i * 3 + 1) % 5], style: years < 1960 ? 'hat' : 'plain', pack: false }); root.scale.multiplyScalar(size); root.position.set(x, y, z); root.rotation.y = yaw; arms[0].rotation.z = -.12; arms[1].rotation.z = .12; legs[0].rotation.x = .05; scene.add(root); return root; });
      // Nobody from today is in it, and the boat and Split Rock deadfall came later than some.
      const away = [game.ada.group, game.ada.dropShadow, ...game.hikers.people.map(p => p.root), ...game.dustPuffs.map(p => p.mesh), ...(years < 1960 && level.boat?.model ? [level.boat.model.group] : []), ...(id === 'split' && level.splitRock?.deadfall ? level.splitRock.deadfall : [])].filter(o => o?.visible);
      for (const o of away) o.visible = false;
      world.flora.update(lens.position); world.sky.position.copy(lens.position);
      const clear = scene.fog;
      renderer.render(scene, lens);
      const print = develop(renderer.domElement, years);
      for (const o of away) o.visible = true;
      for (const root of posed) scene.remove(root);
      world.flora.update(game.camera.position); world.sky.position.copy(game.camera.position); scene.fog = clear;
      return print;
    }

    // Pictures on a wall are printed one at a time as she comes near.
    update(pos: THREE.Vector3) {
      if (!this.wall.length) return;
      const i = this.wall.findIndex(({ mesh }) => mesh.getWorldPosition(this.spot ??= new V()).distanceTo(pos) < 30);
      if (i < 0) return;
      const [{ id, mesh }] = this.wall.splice(i, 1), map = new THREE.CanvasTexture(this.get(id));
      map.encoding = THREE.sRGBEncoding; map.anisotropy = 4; mesh.material = new THREE.MeshBasicMaterial({ map, color: 0xd8d2c6 });
    }
  }

  // Everything that was left lying about becomes something to read.
  function place(level: PhotoLevel) {
    const itemMap: Record<string, Find & { promptText: string }> = items;
    for (const [id, { position, reach }] of Object.entries(level.finds || {})) {
      if (!itemMap[id]) throw new Error('Nothing is written on ' + id);
      level.interactables.push({ type: 'note', id, position, radius: reach, promptText: itemMap[id].promptText, find: itemMap[id] });
    }
  }

  return { items, box, place, Album, shots, drawings, album: undefined as InstanceType<typeof Album> | undefined };
}
window.QuietAscent.Finds = createFindsModule(window.QuietAscent);

window.QuietAscent = window.QuietAscent || {};
// WOODLAND 1. Data only: js/landforms.js compiles it, js/features.js builds it.
//
// +Z is the top of the design sketch (start) and -Z the bottom (campsite).
// Ada walks towards -Z, so -X is her LEFT (radio tower) and +X her RIGHT (falls).
// Metres throughout. Heights are absolute.
window.QuietAscent.landscape = {
  bounds: { minX: -190, maxX: 195, minZ: -205, maxZ: 275, cell: 1 },

  // ---------------------------------------------------------------- GEOGRAPHY
  // Surveyed spot heights [x, z, y]. A thin-plate surface passes through all of
  // them, so moving one point reshapes a hill rather than a polygon.
  spots: [
    // Hemlock ridge: hummocky high woods above the valley
    [30, 236, 48], [-20, 230, 53], [80, 235, 52], [0, 262, 56], [60, 265, 55], [-70, 215, 50],
    [-120, 230, 44], [130, 225, 50], [180, 230, 46], [-180, 220, 38], [6, 204, 53], [38, 173, 46],
    [75, 185, 55], [110, 170, 52], [-30, 180, 54], [8, 143, 54], [28, 152, 53], [-75, 165, 44],
    [-130, 165, 36], [-180, 160, 28], [170, 165, 50],
    // Escarpment below the overlook
    [8, 126, 44], [-15, 120, 37], [30, 122, 38], [60, 128, 44], [-45, 130, 38], [10, 104, 23],
    [-20, 100, 20], [40, 102, 26], [70, 104, 36], [100, 110, 46], [140, 110, 54], [180, 110, 54],
    [-60, 112, 18], [-110, 125, 17], [-150, 118, 12],
    // Valley floor and the creek's way out to the west
    [4, 78, 12], [-28, 76, 11.5], [30, 72, 13], [-38, 90, 11], [-70, 96, 10], [-110, 100, 9],
    [-150, 98, 7], [-185, 100, 4], [-60, 64, 14], [14, 40, 14], [-24, 40, 14.5],
    // The Anvil: a butte between creek and canyon. It hides the falls from the overlook.
    [62, 28, 62], [50, 44, 45], [74, 44, 52], [36, 30, 28], [36, 6, 27], [60, 0, 61], [72, -20, 58],
    [74, -42, 50], [52, -20, 39], [76, -60, 37], [66, -78, 28], [50, -60, 27], [30, -30, 21], [18, 4, 18],
    // Canyon rim
    [130, 70, 58], [140, 35, 60], [150, 0, 62], [145, -35, 62], [142, -70, 60], [145, -108, 57],
    [150, -145, 54], [175, -60, 64], [185, 40, 60], [185, -120, 58], [185, -180, 50], [120, 90, 50],
    // Camp knoll and the tarn at the head of the valley
    [72, -150, 34.5], [100, -150, 38], [120, -140, 45], [50, -124, 30.5], [58, -100, 27], [30, -90, 25.5],
    [28, -156, 29], [28, -186, 34], [70, -182, 39], [110, -185, 46], [-10, -174, 33], [0, -196, 39],
    // Creek valley, climbing up to the western grassland
    [0, -14, 18.5], [-22, -56, 22], [-32, -78, 24], [-24, -100, 27], [-6, -122, 31], [-45, -40, 26],
    [-50, -10, 27], [-40, 20, 20], [-60, -60, 34], [-56, -112, 37], [-40, -132, 35], [-50, -154, 37],
    // Radio Ridge: a long grassy shoulder
    [-85, -138, 42], [-110, -120, 45], [-112, -93, 46], [-90, -86, 42], [-141, -68, 46], [-92, -40, 41], [-108, -30, 43],
    [-86, 6, 42], [-78, -6, 41.5], [-58, 8, 33], [-70, 40, 24], [-92, 30, 29], [-112, 14, 35],
    [-132, 22, 35], [-150, 50, 27], [-165, 0, 41], [-165, -50, 51], [-172, -92, 51], [-140, -135, 48], [-150, -170, 49],
    [-100, -175, 46], [-55, -186, 43], [-185, -20, 44], [-185, -180, 44],
  ],

  // Steep-walled cuts [x, z, floor, half width]
  gorges: {
    redrock: [
      [34, 66, 12, 9], [66, 66, 13.2, 9], [94, 56, 14.5, 9], [109, 34, 16, 9.5], [107, 8, 17.4, 9],
      [96, -16, 19, 9], [98, -40, 20, 10], [106, -64, 20.8, 11], [106, -88, 21.6, 14], [103, -101, 21.8, 14],
    ],
    kestrel: [
      [-196, -140, 32, 3], [-165, -122, 29, 4], [-140, -100, 26, 5], [-126, -81, 24, 5], [-112, -64, 23.5, 5],
      [-94, -60, 23.5, 5], [-76, -68, 23.7, 5.5], [-58, -78, 23.8, 6], [-40, -78, 24, 5],
    ],
  },

  // Cross-valley rock bands. The creek is the only way through them.
  // `up` is any point on the high side.
  scarps: [
    { line: [[-52, -8], [-24, -3], [2, -1], [20, -5], [38, -12]], up: [0, -40], drop: 5.5, reach: 20 },
    { line: [[-62, -104], [-30, -112], [0, -110], [28, -106], [58, -112]], up: [0, -150], drop: 5, reach: 16 },
  ],

  // Running water [x, z, surface, half width, bank height], listed downstream.
  water: {
    creek: { points: [
      [26, -152, 31.2, 7, 1.0], [15, -139, 31.1, 4.2, 1.6], [6, -128, 30.9, 4.2, 2.6], [-3, -118, 29.8, 4, 4],
      [-10, -110, 27.6, 3.8, 5], [-20, -102, 25.4, 4.2, 4], [-31, -88, 24.2, 5, 2.8], [-34, -74, 23.4, 5.8, 1.8],
      [-27, -58, 21.6, 4.6, 2.6], [-14, -42, 19.8, 3.7, 3], [-4, -26, 18.6, 6.2, 2], [1, -12, 17.8, 4.2, 3.4],
      [2, -2, 15.6, 3.8, 5], [5, 8, 13.4, 4.2, 4], [9, 22, 12.6, 4.2, 2.4], [7, 36, 11.8, 6, 1.5],
      [-2, 50, 11, 5, 1.6], [-14, 63, 10.4, 5, 1.0], [-27, 74, 10, 4.4, 1.0], [-42, 84, 9.5, 4.4, 1.2],
      [-72, 93, 8.6, 4.4, 1.4], [-110, 98, 7.4, 5, 1.4], [-150, 97, 5.4, 5, 1.4], [-186, 100, 2.6, 5, 1.4],
    ] },
    // Snowmelt from the falls. Like the main creek, contact triggers a local retry.
    veil: { points: [
      [110, -102, 21.75, 1.5, .2], [103, -97.5, 21.5, 1.6, .3], [98, -82, 21.1, 1.7, .4], [100, -62, 20.4, 1.7, .4], [104, -42, 19.6, 1.8, .4],
      [101, -18, 18.6, 1.8, .4], [104, 6, 17, 1.9, .4], [104, 32, 15.4, 1.9, .4], [92, 49, 14, 2, .4],
      [66, 60, 12.8, 2, .4], [40, 59, 11.9, 2.1, .4], [14, 54, 11.2, 2.4, .5], [0, 52, 10.9, 2.6, .5],
    ] },
  },
  // Crossings only a long jump clears. `at` is any point on the far bank. The engine sets
  // the width of the water there and grades the far side to a beach.
  // This one leaves the fork for the east bank of the creek.
  leaps: [{ water: 'veil', at: [21.5, 48] }],
  // Banks cut too high to jump up to from anything in the water, with no footing on the
  // face. They run along the stream between two points. `up` is any point on the high side.
  bluffs: [
    // Keeps the boulders below the lower fall from skipping the leap
    { water: 'creek', from: [-4.5, 52], to: [3.6, 2.8], up: [20, 30] },
    // Keeps the canyon's end of the stream from being a way round it
    { water: 'veil', from: [28, 57], to: [44, 59], up: [36, 46] },
  ],
  tarn: { x: 30, z: -158, level: 31.2, rx: 23, rz: 13, yaw: .35, depth: 2.6 },

  // Trails [x, z, y, tread half width]
  trails: {
    timber: [
      [30, 238, 48, 1.7], [27, 226, 48.4, 1.6], [15, 216, 50, 1.5], [3, 206, 52.4, 1.6], [7, 194, 53.6, 1.6],
      [21, 187, 51.4, 1.5], [35, 180, 47.6, 1.5], [41, 168, 47.4, 1.6], [36, 157, 50.4, 1.6], [24, 150, 53, 1.8],
      [10, 147, 54, 2.6], [-6, 146, 53, 1.7], [-24, 140, 49, 1.5], [-32, 131, 45.4, 1.5], [-20, 124, 41.4, 1.5],
      [0, 120, 37, 1.5], [20, 116, 32.4, 1.6], [28, 107, 28.6, 1.5], [14, 100, 24, 1.5], [-6, 97, 19.6, 1.5],
      [-15, 90, 16, 1.6], [-7, 83, 13, 1.9], [4, 78, 12, 2.6],
    ],
    meadow: [
      [4, 78, 12, 2.6], [-12, 80, 12, 1.8], [-24, 80.5, 12, 1.6], [-42, 73, 12.4, 1.6], [-62, 63, 14.4, 1.6],
      [-82, 52, 18.4, 1.5], [-80, 40, 22.6, 1.5], [-94, 31, 28, 1.5], [-112, 18, 34, 1.5], [-108, 4, 38, 1.5],
      [-96, -3, 41, 1.7], [-84, -7, 42, 2.8], [-94, -17, 42.6, 1.7], [-108, -31, 43.4, 1.6],
      [-125, -43, 44.6, 1.5], [-138, -55, 45.6, 1.6], [-141, -68, 46, 1.7],
    ],
    ridgeHome: [
      [-111, -94, 46, 1.7], [-101, -104, 45.4, 1.6], [-97, -119, 44, 1.6], [-89, -131, 42.4, 1.5], [-76, -140, 40.6, 1.5],
      [-56, -154, 37.4, 1.5], [-34, -166, 34.8, 1.5], [-12, -174, 33.2, 1.6], [12, -180, 33, 1.6],
      [40, -181, 33.6, 1.6], [58, -172, 34.2, 1.7], [68, -160, 34.5, 2.6],
    ],
    canyon: [
      [4, 78, 12, 2.6], [24, 77, 12.8, 1.8], [46, 73, 13.6, 1.7], [68, 71, 15.6, 1.6], [90, 65.5, 18.4, 1.5],
      [107, 55, 21, 1.5], [118, 41, 23.4, 1.5], [120.5, 24, 24.6, 1.5], [117.5, 7, 24.8, 1.5], [109, -6, 22.4, 1.5],
      [96, -14, 19.6, 1.6], [91, -28, 20.4, 1.6], [93, -44, 21, 1.6], [104, -56, 21.6, 1.6], [111, -70, 22.2, 1.7],
      [110, -84, 22.4, 2.2], [97, -95, 22.6, 1.8], [90, -108, 23.4, 1.7], [89, -120, 26, 1.6],
      [92, -131, 31.6, 1.6], [87, -142, 34, 1.7], [76, -149, 34.5, 2.6],
    ],
  },
  // The way in is a wooded hollow with banks Ada cannot climb. It opens at the overlook.
  // `half` is the width of its floor each side of the trail, by metres walked.
  hollow: { trail: 'timber', end: 128, half: [[0, 6.6], [14, 5.6], [24, 8.8], [34, 8.8], [46, 5.6], [66, 6.2], [76, 10.6], [86, 10.6], [97, 6.6], [112, 6.4], [128, 9]] },
  // Rainwater cuts across the tread [x, z, x, z, half width, depth]
  rills: [[62, 176, 22, 163, 1.5, 1.5], [15, 128, 5, 108, 1.4, 1.4]],
  // Lengths where the bench has fallen away [x, z, radius]
  washouts: [[113.5, 48, 4.6], [120, 17, 5.2], [90.4, -124.5, 5]],

  // --------------------------------------------------------------- LANDMARKS
  start: { x: 30, z: 236, name: 'Hemlock Trailhead' },
  // Where the jump prompt shows, once: at the first log that has to be jumped.
  jumpHint: { x: 28.8, z: 183.7, r: 6 },
  fork: { x: 4, z: 78, y: 12, r: 5 },
  overlook: { name: 'Hemlock Point', x: 6, z: 140.5, y: 54, r: 5, pitch: .02, boom: .12 },
  tower: { x: -88, z: 6, y: 42, r: 11, height: 48, shed: [-95, 12.5, 2.1],
    // Poles follow the trail up from the valley [x, z, lean]
    poles: [[-30, 88, .3], [-52, 74, -.2], [-78, 62, .4], [-88, 44, .1], [-103, 30, -.5], [-114, 11, .2], [-97.5, 8]] },
  camp: { name: 'Cinder Ridge', x: 72, z: -152, y: 34.5, r: 9, seat: [62.5, -157.5] },
  bridge: { from: [-140, -70], to: [-112, -92], y: 46, width: 2.6, sag: 1.5, gaps: [[.3, .42], [.6, .73]] },
  // Water leaves the lip, strikes a shelf, then falls to the pool. `out` faces the tower.
  falls: { x: 112, z: -103, out: [-.887, .461], pool: 21.8, shelf: 39, lip: 55, radius: 7 },
  benchLook: [-88, 58, 6],
  signs: [[-1.5, 74.6, 'Radio Ridge', 'Redrock Canyon']],
  creekStart: [-8, 57],
  mountain: { x: 86, z: -560 },

  // Lines of sight. Terrain is planed and trees are chosen to stay below them.
  // [x, z, y] at each end and the half width of the view there.
  views: {
    overlookTower: { from: [6, 141, 55.6], to: [-88, 6, 44], near: 9, far: 13 },
    overlookValley: { from: [6, 141, 55.6], to: [-10, 40, 36], near: 9, far: 26 },
    towerFalls: { from: [-80, -8, 43.2], to: [110, -102, 25], near: 5, far: 11 },
    towerCamp: { from: [-80, -8, 43.2], to: [70, -150, 35], near: 5, far: 10 },
    towerBridge: { from: [-84, -8, 43.4], to: [-126, -81, 43], near: 5, far: 20 },
    canyonFalls: { from: [97, -46, 22.8], to: [111, -101, 25], near: 4, far: 8 },
    creekCamp: { from: [0, 74, 13.4], to: [70, -148, 35.4], near: 4, far: 9 },
    campMountain: { from: [63, -152, 36.4], to: [85, -230, 49.3], near: 12, far: 34 },
    benchTower: { from: [-8, 146, 55], to: [-88, 6, 46], near: 5, far: 10 },
  },
  // Lines kept open by the trees alone. The ground is not touched. The trail walks west
  // off Hemlock Point with the lake at the end of the valley in front of it.
  vistas: [{ from: [0, 145, 54.5], to: [-700, 150, -6], near: 9, far: 190 }],

  // Regions [x, z, radius] with ragged edges. They drive colour, light and planting.
  biomes: {
    woods: [[30, 225, 80], [-60, 215, 75], [120, 215, 80], [20, 170, 45]],
    meadow: [[-75, 25, 48], [-90, -20, 42], [-55, -20, 34], [-105, -48, 30], [-40, 60, 24], [4, 76, 14], [-95, -122, 26]],
    canyon: [[90, 60, 34], [120, 25, 44], [70, 15, 36], [105, -25, 46], [75, -30, 28], [118, -80, 46], [95, -112, 26], [130, -115, 40]],
    alpine: [[30, -160, 46], [72, -155, 36], [-10, -170, 40]],
  },

  // ---------------------------------------------------------------- PLANTING
  // Each area keeps to one kind of tree and one plant underfoot, chosen by its biome.
  // Everything that should catch the eye is listed here instead, and nowhere else.
  planting: {
    // Golden trees [x, z, radius, count]. They mark water and the turning points.
    groves: [
      [-42, 55, 13, 9],     // Over the creek from the fork, where the way to Radio Ridge climbs
      [-118, 34, 13, 8],    // Where that trail bends up on to the shoulder
      [-60, -128, 12, 8],   // Halfway home from the bridge
      [4, -152, 11, 8],     // Across the tarn from camp
      [16, 62, 7, 2],       // The creek route's way in
      [98, -79, 3, 1],      // The only tree on the canyon floor, by the falls
    ],
    // Trees with a story, each alone [x, z, height, kind]
    lone: [
      [62, 29, 11, 'pine'],       // On the Anvil
      [-147, -58, 13, 'snag'],    // Before the rope bridge
      [50, -186, 14, 'pine'],     // Left of the mountain, from the seat at camp
    ],
    // Flowers and colour, one kind to a place [kind, x, z, radius, count]
    drifts: [
      ['fern', 33.5, 231, 2, 6], ['fern', 25, 231, 2.2, 7], ['shrub', 22, 225, 1.6, 3], ['fern', 24, 229, 4, 9], ['fern', 36, 224, 4, 9], ['fern', 14, 208, 5, 10], // Framing the first steps
      ['fern', 11, 138, 4, 8],           // The brow of Hemlock Point
      ['huckleberry', 27, 166, 7, 26],   // The last of the woods before the view
      ['parsley', 14, 68, 7, 24],        // The fork
      ['lupine', -72, -10, 11, 70],      // Below the tower
      ['lupine', -98, 16, 7, 30],
      ['heather', 84, -166, 12, 60],     // Camp
      ['heather', 52, -172, 8, 30],
      ['rushes', 9, -160, 9, 34],        // The tarn
      ['rushes', 44, -146, 8, 26],
    ],
  },

  // ---------------------------------------------------------------- FEATURES
  // Windthrown trees. `root` is the torn-up root plate and `tip` the crown end.
  windfalls: [
    { root: [10, 221.5], tip: [19.5, 209], r: .42 },
    { root: [34, 190], tip: [22.5, 176], r: .6, snapped: true },
    { root: [45.8, 176], tip: [43, 161], r: .46 },
    { root: [-23.5, 131], tip: [-35.5, 139.5], r: .5 },
    { root: [-4.5, 91], tip: [-17.5, 81.5], r: .5, snapped: true },
    { root: [-57.5, 69.5], tip: [-66, 56], r: .4 },
    { root: [-29, -173], tip: [-38.5, -159], r: .56 },
  ],
  // Exposed or fallen rock standing in blocks. `yaw` is the way it steps down.
  crags: [
    { at: [90.6, -23], yaw: 3.1, size: 2.3, rise: 1.7, steps: 5 },
    { at: [44, 77.5], yaw: 1.3, size: 2.4, rise: 1.5, steps: 3 },
  ],
  // Gravel bars in the creek [metres up from creekStart, offset, half length, half width]
  bars: [[26.2, -3.0, 5, 2.6], [88.2, 3.0, 6.5, 3], [138.0, -3.0, 5, 2.4], [164.6, 3.2, 6, 2.8]],
  // Boulders and drift logs left in the creek, in the order Ada meets them.
  // [metres upstream of the last, offset, radius or width, height over the water, log length, log turn]
  // Size 0 lands on a gravel bar.
  creekRoute: [
    // Shallows below the confluence
    [2, -2.4, 1.35, .6], [5.6, .5, 1.15, .7], [6, -1.4, 1.6, .65], [6.2, .9, .95, .85], [6.4, -3, 0, 0],
    [9.4, -.2, 1.3, .95, 8, .38], [8, 1.6, 1.15, .75], [5.4, -.8, 1.9, .8],
    // The lower fall, climbed on its own boulders
    [5.8, 1.1, 1.05, .9], [4.6, -.7, 1.4, 1.1], [5, 1.3, 1.1, 1], [5, -.7, 1.7, .9], [5.4, 1.4, 1, .75],
    // Long bend under the ridge
    [6, -1.2, 1.3, .7], [7.4, 3, 0, 0], [8.4, -.4, 1.4, .8], [5.6, 1.5, .95, .85],
    [8.6, -.2, 1.2, 1, 8.5, -.34], [8.8, 1.2, 1.7, .7], [6.2, -1.6, 1.05, .9], [5.6, .4, 1.3, .75], [6.6, -3, 0, 0],
    // Where Kestrel Gorge comes in
    [7.4, .4, 1.2, .8], [6.2, -1.5, 1.5, .7], [6.4, 1.3, 1, .9], [6.6, 3.2, 0, 0], [7.6, -.4, 1.25, .8], [6, 1.4, 1.1, .9],
    // The upper fall, then slack water to the tarn
    [5.6, -.6, 1.5, .9], [5, 1.2, 1.05, 1], [4.8, -.8, 1.3, 1.05], [5, .9, 1.1, 1], [5.2, -.8, 1.6, .9], [5.8, 1, 1.1, .8],
    [8.6, 0, 1.25, .9, 8, .4], [8.4, -.6, 1.5, .8],
  ],
};

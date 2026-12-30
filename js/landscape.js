window.QuietAscent = window.QuietAscent || {};
// Orientation: Start is at +Z (top of design sketch), Campsite is at -Z (bottom).
// Facing -Z: -X is player's LEFT (grassland, radio tower, rope bridge),
//            +X is player's RIGHT (canyon, exposed rock faces, waterfall & secret cave).
// Each trail sample is [x, z, elevation, tread radius]. The creek has no dirt trace.
window.QuietAscent.landscape = {
  trails: {
    // Heavy woods tutorial -> high scenic overlook -> switchback descent to 3-way fork
    timber: [
      [8, 162, 32, 2.2], [7, 152, 32, 2.0], [5, 144, 32.3, 1.9], [3, 134, 33, 1.9],
      [-3, 125, 33.4, 2.0], [-2, 115, 34, 2.2], [4, 106, 34, 3.2],
      [14, 102, 32, 2.2], [22, 93, 28, 2.0], [18, 82, 24, 2.0], [6, 76, 20, 2.0],
      [-10, 71, 16, 2.0], [-16, 62, 12, 2.0], [-8, 53, 8.8, 2.2], [0, 44, 6, 3.6],
    ],
    // Player's LEFT (-X): lighter trees & golden grassland -> radio tower -> ascend -> rope bridge
    meadow: [
      [0, 44, 6, 3.2], [-18, 41, 7.2, 2.2], [-36, 36, 9.5, 2.1], [-54, 28, 12.5, 2.0],
      [-68, 16, 16, 2.0], [-74, 4, 20, 2.0], [-68, -8, 25, 2.1], [-70, -20, 30, 3.2],
      [-64, -34, 29.2, 2.1], [-68, -48, 30.5, 2.0], [-74, -60, 31.6, 2.0], [-74, -68, 32, 1.8],
    ],
    // After the rope bridge (-X) winding to the ending campsite
    ridgeHome: [
      [-74, -100, 32, 1.8], [-72, -112, 31.2, 2.1], [-60, -124, 30.5, 2.2],
      [-42, -132, 30, 2.2], [-20, -136, 29.5, 2.2], [0, -135, 30, 2.2], [18, -134, 30, 3.6],
    ],
    // Player's RIGHT (+X): warm canyon & exposed rock faces -> waterfall -> climb up -> campsite
    canyon: [
      [0, 44, 6, 3.2], [18, 42, 7.2, 2.1], [38, 36, 9, 2.0], [56, 26, 11, 1.9],
      [70, 14, 13, 1.9], [74, 0, 14.5, 1.8], [66, -14, 16, 1.8], [68, -28, 17.5, 1.8],
      [78, -42, 19, 1.8], [78, -56, 20.5, 1.8], [72, -68, 21.5, 2.1], [74, -78, 22, 3.0],
      [70, -90, 24.5, 1.9], [64, -104, 27, 1.9], [52, -118, 28.5, 2.0],
      [36, -128, 29.5, 2.2], [18, -134, 30, 3.6],
    ],
  },
  start: { x: 8, z: 162, y: 32 },
  fork: { x: 0, z: 44, y: 6 },
  overlooks: [{ name: 'Timber Point', x: 5, z: 102, y: 34, pitch: 0.05, boom: 0.14 }],
  tower: { x: -77, z: -24, y: 30 },
  camp: { x: 18, z: -134, y: 30 },
  mountain: { x: 48, z: -340, radius: 132, shoulder: { x: -120, y: -16, z: 18, r: 42, h: 52, snow: false } },
  bridge: { x: -74, z: -84, y: 32, decks: [[-68, -76], [-78.8, -87], [-90, -100]] },
  falls: {
    source: [[104, -78, 1.8], [98, -78, 2.2], [93, -78, 2.5]],
    lip: [93, -78],
    landing: [85, 32, -78],
    spill: [82, 32, -78],
    plunge: [79, -78],
    widths: [2.4, 3.1, 3.1, 3.9],
    arches: [1.15, 0.8],
  },
  // Natural fallen trees across trails: [x, z, yaw, length, radius, stumpSide (+1/-1)]
  fallenTrees: [
    [5, 144, 1.28, 7.2, 0.56, 1],
    [-2.5, 122, 1.86, 6.4, 0.48, -1],
    [19.5, 86, 1.18, 6.2, 0.46, 1],
    [-12.5, 67, 1.98, 6.0, 0.45, -1],
  ],
  // Exposed rock ledges along the right-hand canyon trail: [x, z, heightOffset, radius]
  canyonRocks: [
    [74, 0, 1.15, 2.3],
    [66, -16, 1.22, 2.2],
    [77, -44, 1.12, 2.25],
    [75, -60, 1.18, 2.2],
    [69, -92, 1.16, 2.2],
    [62, -106, 1.15, 2.15],
  ],
  // Downstream (+Z) to upstream (-Z).
  // Boulders: [z, cross-current offset, freeboard, radius]
  // Fallen creek logs: [z, offset, freeboard, width, length, yaw]
  creek: [
    [33.5, 0.2, 0.36, 1.85],
    [27, -0.75, 0.50, 1.58],
    [20.5, 0.85, 0.30, 1.65],
    [14, 1.20, 0.56, 1.45],
    [7.5, -0.35, 0.42, 1.95, 5.4, 0.82],
    [1, -1.20, 0.34, 1.50],
    [-5.5, 0.35, 0.56, 1.48],
    [-12, 1.30, 0.28, 1.55],
    [-18.5, -0.2, 0.45, 1.45],
    [-25, -1.10, 0.54, 2.0, 5.0, -0.68],
    [-31.5, 0.6, 0.33, 1.58],
    [-38, 1.20, 0.55, 1.42],
    [-44.5, -0.5, 0.32, 1.52],
    [-51, -1.20, 0.52, 1.54],
    [-57.5, 0.15, 0.35, 1.85, 5.3, 0.74],
    [-64, 0.9, 0.54, 1.50],
    [-70.5, -0.35, 0.36, 1.60],
    [-77, -1.15, 0.54, 1.48],
    [-83.5, 0.45, 0.38, 1.58],
    [-90, 1.05, 0.55, 1.9, 5.1, -0.78],
    [-96.5, -0.45, 0.36, 1.55],
    [-103, 0.6, 0.52, 1.54],
    [-109.5, -0.2, 0.38, 1.78],
  ],
};

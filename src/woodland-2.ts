// WOODLAND 2. Data only, in the same metres and heights as Woodland 1. js/country.js joins them.
//
// The old forest past Cinder Ridge: over the pass, down through the big trees to a fork, up
// to the ranger station and the scenic overlook, and round the shoulder to the canyon rim.
// The design is in docs/woodland-2/PLAN.md.
window.QuietAscent.woodland2 = {
  // Overlaps Woodland 1 along the pass. The two surveys blend there.
  bounds: { minX: -328, maxX: 242, minZ: -914, maxZ: -174, cell: 1 },

  // ---------------------------------------------------------------- GEOGRAPHY
  spots: [
    [82, -225, 46], [2, -252, 63], [24, -314, 56], [-6, -343, 50], [76, -314, 39], [102, -257, 44], [177, -361, 34], [212, -349, 46],
    [197, -309, 48], [137, -329, 40], [137, -369, 35], [177, -399, 29], [227, -399, 44], [-28, -407, 30], [12, -377, 32], [47, -354, 34.5],
    [-68, -369, 48], [-98, -309, 58], [-138, -262, 58], [-58, -304, 58], [-62, -461, 45], [-38, -449, 39], [-78, -489, 36], [-48, -499, 32],
    [42, -449, 38], [102, -439, 40], [-114, -401, 44], [-128, -369, 51], [-136, -329, 54], [-138, -459, 36], [-132, -429, 36], [-98, -427, 28],
    [-150, -407, 38], [-146, -379, 42], [-278, -389, 60], [-253, -359, 56], [-218, -344, 52], [-228, -453, 52], [-273, -437, 40], [-313, -429, 62],
    [-208, -304, 52], [-263, -299, 58], [-260, -483, 34], [-283, -494, 18], [-313, -499, 38], [-193, -554, 5.5], [-168, -514, 13], [-268, -554, 6],
    [-128, -649, 8], [-138, -709, 10], [-313, -579, 30], [-318, -659, 34], [-198, -754, 14], [-258, -759, 10], [-313, -724, 10], [-103, -549, 17],
    [12, -579, 20], [-48, -609, 15], [-88, -669, 11], [-28, -679, 18], [32, -649, 23], [82, -609, 32], [32, -709, 32], [-58, -724, 25],
    [92, -689, 40], [-8, -539, 25], [172, -459, 24], [187, -519, 30], [142, -489, 30], [217, -479, 38], [217, -579, 58], [132, -806, 81],
    [177, -806, 92], [77, -806, 74], [42, -796, 62], [-6, -802, 60], [-6, -834, 68], [-50, -806, 70], [-93, -806, 68], [-148, -822, 62], [-216, -812, 62], [-318, -800, 60],
    [32, -829, 73], [-56, -832, 70], [-233, -401, 30], [-218, -389, 30], [-245, -415, 30], [-204, -423, 50], [-210, -407, 44], [-218, -435, 50],
    [-220, -475, 42], [64, -499, 42], [88, -477, 44], [34, -505, 38], [66, -531, 36], [38, -469, 39.5], [16, -427, 34], [102, -551, 42],
    [132, -549, 47], [144, -577, 51], [118, -591, 51], [138, -617, 57], [177, -615, 62], [177, -647, 66.5], [138, -651, 63], [172, -687, 72],
    [214, -684, 79], [158, -755, 81], [206, -744, 91], [118, -727, 60], [84, -757, 55], [56, -765, 54], [-120, -467, 24], [-144, -495, 18],
    [-160, -539, 12], [-140, -581, 11], [224, -189, 52], [-228, -189, 58], [-313, -189, 60], [32, -211, 50], [-48, -211, 52],
    [-118, -215, 58], [127, -209, 48], [84, -219, 46], [182, -214, 44],
    // Level with Woodland 1 where they join
    [-186, -189, 42.7], [-186, -167, 43.7], [-148, -189, 48.1], [-148, -167, 47.4], [-110, -189, 46.5], [-110, -167, 46], [-72, -189, 43.5],
    [-72, -167, 41.6], [-34, -189, 41.8], [-34, -167, 34.7], [4, -189, 34.8], [4, -167, 31.5], [42, -189, 37.5], [42, -167, 28.8], [80, -189, 39.9],
    [80, -167, 35.8], [118, -189, 46.9], [118, -167, 44], [156, -189, 50.6], [156, -167, 51.1], [194, -189, 49.2], [194, -167, 51.8],
    // The land the canyon was cut from. It stands high by the lake, to hide what lies ahead
    [227, -905, 72], [172, -900, 66], [72, -905, 68], [-6, -905, 68], [-108, -905, 68], [-188, -905, 64], [-258, -905, 64], [-313, -905, 64],
  ],
  gorges: {
    // The ravine behind the stone ridge. Two falls break its floor, each too high to climb: one
    // below the old bridge, and one where the ridge crosses it. Below that it opens to the lake.
    ravine: [
      [-212, -180, 50, 2.5], [-206, -210, 45, 3], [-200, -242, 39, 3], [-184, -305, 30, 4], [-170, -344, 23.4, 5], [-169.5, -360.6, 22, 5], [-169.4, -362, 16.4, 5.5],
      [-169, -379, 15, 5.5], [-173, -405, 12.4, 5.5], [-177, -424, 11.4, 6], [-188, -449, 10.8, 6], [-206, -468, 10.5, 6], [-214, -478.3, 10.3, 6], [-219.6, -486.6, 10.2, 6], [-220.4, -487.8, 4.4, 6], [-227, -497.8, 4.2, 6.4],
      [-236, -519, 3.6, 7], [-237, -559, 2.4, 8],
    ],
    // The country ahead. It runs on past the edge of the ground both ways, and turns away
    // from the lake so that the overlook and the station never see into it.
    bigCanyon: [
      [1656, -1420, -14, 70], [1006, -1240, -15, 66], [576, -1080, -16, 60], [306, -968, -17, 54], [156, -928, -18, 52], [-6, -920, -18, 52],
      [-144, -930, -19, 54], [-264, -968, -20, 56], [-384, -1070, -22, 60], [-484, -1230, -23, 62], [-584, -1470, -24, 64], [-804, -1740, -25, 70], [-1544, -1900, -26, 80],
    ],
  },
  // Gorges that are a fall, like the one under the rope bridge: going over returns Ada to the rim.
  falling: ['bigCanyon'],
  // Gorges whose walls give no footing, so the only ways up are the ones built below.
  sheer: ['ravine'],
  // The stone ridge: a long cliff that shuts in the old station's corner of the forest, all the
  // way from the rim of the country to the rim again [x, z, height]. `up` is a point on the high side.
  // The split rock stands in its one opening. Where it meets the ravine, the fall does its work.
  ramparts: [{ up: [-150, -405], gaps: [[-133, -425, 7]], line: [
    [-186, -172, 6], [-178, -200, 6], [-170, -235, 6], [-158, -275, 6], [-146, -320, 6], [-140, -365, 6], [-135, -400, 6], [-133, -425, 6], [-136, -450, 6],
    [-148, -472, 6], [-170, -483, 6], [-196, -491, 6], [-208, -495, 6], [-216, -489.8, 6], [-217, -489.2, .2], [-223, -485.2, .2], [-224, -484.5, 6], [-232, -480, 6], [-246, -486, 6], [-264, -495, 6], [-290, -502, 6], [-322, -508, 6],
  ] },
  // Cinder Ridge: the crag between the two valleys. It runs from the stone ridge to the far rim, under the
  // high shoulder, and the only way over is the notch behind the campsite.
  { up: [4, -220], clear: 4.5, gaps: [[74, -165, 5]], line: [
    [-181, -190, 6], [-150, -193, 5], [-110, -194, 6.5], [-70, -194, 4.5], [-30, -193, 6], [4, -195, 5], [34, -194, 5.5],
    [50, -186, 4], [59, -173, 3.5], [66, -166, 3], [74, -165, 3], [82, -165, 3], [93, -170, 3.5], [108, -179, 5],
    [134, -187, 6], [166, -190, 4.5], [200, -189, 6], [228, -190, 6], [234, -191, .2], [242, -192, .2],
  ] }],
  // Ways up and down a wall of a gorge, ledge by ledge. Each runs from a point low on the gorge's line
  // to a point further along it, on the side that `side` is on, from the floor (or `low` metres over it) to `high`.
  ledges: [
    { gorge: 'ravine', side: [-150, -385], from: [-174, -404], to: [-170, -368], high: 35 },
    { gorge: 'ravine', side: [-200, -400], from: [-178, -422], to: [-172, -400], low: 6.2, high: 31, cedar: true },
  ],
  // The fallen giant over the stream. Its middle is out, and only a long jump clears the gap.
  spanner: { gorge: 'ravine', at: [-177.5, -427], turn: .5, rise: 6.2, r: 1.5, near: [-150, -427] },
  splitRock: { at: [-133, -425], toward: [-141, -425], gap: 1.9, size: [7.4, 9, 5.4] },
  water: {
    // The stream in the ravine. Ada can wade it
    beck: { marsh: true, points: [
      [-184, -305, 30.1, .8, .3], [-170, -344, 23.5, .9, .3], [-169.5, -360.6, 22.1, 1, .3], [-169.4, -362, 16.5, 1.3, .3], [-170.5, -379, 15.1, 1, .3], [-175, -405, 12.5, 1, .3],
      [-178, -424, 11.5, 1.2, .3], [-188, -449, 10.9, 1.1, .3], [-206, -468, 10.6, 1.1, .3], [-214, -478.3, 10.4, 1.1, .3], [-219.6, -486.6, 10.3, 1.2, .3], [-220.4, -487.8, 4.5, 1.6, .3], [-227, -497.8, 4.3, 1.4, .3], [-236, -519, 3.7, 1.3, .3], [-237, -556, 2.3, 1.7, .2], [-238, -576, 2, 2.4, .1],
    ] },
    outlet: { points: [
      [-282, -722, 2, 3.4, .6], [-290, -746, 1.4, 3, 1.2], [-299, -766, -3, 3, 2], [-297, -809, -11, 3.6, 2], [-284, -852, -18, 4, 1.2], [-278, -880, -19.6, 5, .6],
    ] },
  },
  lakes: [{ level: 2, depth: 7,
    pts: [
      [-193, -573], [-233, -569], [-268, -581], [-290, -614], [-296, -659], [-294, -704], [-284, -731], [-250, -733], [-208, -725], [-174, -709], [-152, -679],
      [-148, -639], [-160, -603],
    ],
    island: { x: -242, z: -677, r: 17, y: 7 } }],
  trails: {
    // Cinder Ridge over the pass to the lake fork
    pass: [
      [76, -157, 34.5, 2.2], [74, -170, 36.6, 1.6], [75, -192, 40.3, 1.6], [89, -208, 44, 1.6], [84, -229, 46, 1.7], [76, -247, 44.5, 1.6],
      [84, -267, 43, 1.6], [98, -283, 41, 1.6], [94, -299, 39.8, 1.6], [76, -309, 39, 2.4], [68, -325, 37.6, 1.6], [76, -341, 36, 1.6],
      [66, -357, 34.6, 1.6], [42, -359, 34, 1.6], [24, -353, 33.8, 1.6], [8, -369, 32.6, 1.6], [-4, -385, 31.4, 1.6], [-28, -391, 30.6, 1.6],
      [-38, -405, 30, 2.6],
    ],
    // Up to the ranger station
    station: [
      [-38, -405, 30, 2.6], [-34, -421, 31.5, 1.6], [-16, -429, 33, 1.6], [0, -423, 34.3, 1.6], [18, -429, 36, 1.6], [24, -447, 38, 1.6],
      [36, -461, 39.8, 1.6], [54, -467, 41, 1.6], [58, -483, 42, 2.4],
    ],
    // The long climb to the scenic overlook
    climb: [
      [58, -483, 42, 2.4], [84, -501, 42.5, 1.6], [80, -523, 42, 1.6], [96, -541, 43.4, 1.6], [120, -543, 46, 1.5], [138, -555, 48.6, 1.5],
      [132, -575, 50.6, 1.5], [118, -591, 52.4, 1.5], [126, -611, 55.4, 1.5], [152, -615, 59, 1.5], [172, -623, 62.5, 1.5], [166, -641, 65.4, 1.5],
      [148, -653, 67.2, 1.5], [156, -671, 70, 1.5], [171, -685, 72, 2.6],
    ],
    // Round the shoulder to the canyon rim
    rim: [
      [171, -685, 72, 2.6], [154, -697, 69.5, 1.5], [148, -717, 66, 1.5], [128, -727, 62, 1.5], [104, -727, 58, 1.5], [88, -743, 55.4, 1.5],
      [70, -757, 54.4, 1.5], [48, -757, 54.4, 1.5], [34, -773, 56, 1.5], [16, -787, 58.4, 1.6], [-4, -800, 60, 2.6],
    ],
    // The last steps, from the camp up to where the canyon opens
    brink: [
      [-4, -800, 60, 2.6], [-12, -812, 60.4, 1.6], [-16, -822, 62.6, 1.5], [-6, -829, 65.4, 1.5], [-6, -842, 67.2, 2.6],
    ],
    // To the cabins
    cabins: [
      [76, -309, 39, 2.4], [94, -319, 39, 1.5], [116, -331, 39.4, 1.5], [134, -341, 38, 1.5], [156, -351, 35.5, 1.5], [172, -361, 34, 2.4],
    ],
    // Down to the dock
    lake: [
      [-38, -405, 30, 2.6], [-56, -401, 30, 1.6], [-74, -411, 29, 1.5], [-94, -419, 27.6, 1.5], [-110, -435, 26, 1.6], [-108, -457, 24.4, 1.5],
      [-120, -477, 22, 1.5], [-142, -483, 19.6, 1.5], [-158, -499, 17, 1.5], [-156, -519, 14.6, 1.5], [-168, -535, 11.6, 1.5], [-178, -549, 8.4, 1.5],
      [-186, -565, 4, 2],
    ],
    // What is left of the way to the upper station. Nobody has kept it up, so there is no tread to see
    oldWay: [
      [-114, -432.5, 26.6, 1.1], [-121, -430, 30, 1.1], [-127, -427, 33.6, 1.1], [-133, -425, 36, 1], [-141, -425, 36.8, 1.1], [-148, -417, 37.2, 1.2], [-151, -404, 37.4, 1.2],
      [-150, -391, 37.4, 1.2], [-149, -374, 37, 1.2], [-150.5, -368, 36, 1.2], [-153.5, -367, 35.4, 1.2],
    ],
    oldHollow: [
      [-184, -397.6, 31, 1.4], [-192, -396.6, 31, 1.3], [-200, -395, 31, 1.2], [-212, -398, 30.6, 1.2], [-226, -400, 30, 1.6],
    ],
    // Out past the knoll, over the ridge and round the shore. The ridge is a drop, and there is no climbing back
    oldShore: [
      [-238, -408, 30, 1.4], [-250, -422, 30.6, 1.2], [-258, -442, 31, 1.2], [-260, -466, 31, 1.2], [-264, -484, 31, 1.2], [-268, -497, 29, 1.2], [-274, -515, 22, 1.2], [-280, -532, 14, 1.2],
      [-272, -549, 6.4, 1.2], [-252, -560, 3.6, 1.3], [-236, -562, 2.7, 1.3], [-214, -563, 3.4, 1.3], [-198, -564, 3.8, 1.4], [-189, -563, 4.2, 1.6],
    ],
  },
  // Trails nobody keeps up any more. They are as easy underfoot, but nothing shows where they run.
  faint: ['oldWay', 'oldHollow', 'oldShore'],
  // Lengths where the bench has fallen away [x, z, radius]
  washouts: [[135.5, -566, 4.4]],
  // Rain has cut across the old bench [x, z, x, z, half width, depth]. Running at it crouched clears it
  rills: [[-132, -383, -166, -382, 3, 2.5]],
  // Trees down. `on` is a trail and how far along it, and `turn` is how far off square the tree lies. `duck` hangs
  // one low enough to slide under.
  windfalls: [
    { on: ['pass', 186], turn: .4, span: [6, 9], r: .55 },
    { on: ['pass', 250], turn: -.3, span: [9, 13], r: 1.05, hang: 2.5 },
    { on: ['station', 62], turn: .3, span: [7, 5], r: .5, snapped: true },
    { on: ['climb', 62], turn: -.45, span: [6, 9], r: .6 },
    { on: ['climb', 218], turn: .2, span: [5, 7], r: .5 },
    { on: ['rim', 128], turn: -.35, span: [8, 5], r: .5, snapped: true },
    { on: ['oldWay', 58], turn: .15, span: [6, 7], r: .6, duck: true },
  ],
  // Level ground [x, z, height, radius]
  pads: [[84, -227, 46, 5], [76, -309, 39, 4], [177, -361, 34, 20], [-38, -405, 30, 5], [64, -500, 42, 19], [172, -687, 72, 7], [-6, -804, 60, 12], [-233, -401, 30, 9]],

  // --------------------------------------------------------------- LANDMARKS
  places: {
    pass: [84, -229], cabinsFork: [76, -309], cabins: [177, -361], lakeFork: [-38, -405], station: [64, -499], overlook: [172, -687],
    camp: [-6, -802], lip: [-6, -842], dock: [-189, -572], island: [-242, -677], splitRock: [-133, -425], oldStation: [-233, -401],
  },
  // The dock runs out from the shore towards a point on the lake until the water is deep enough for a boat.
  pier: { from: [-190.5, -566.5], toward: [-214, -606] },
  // Under a flat stone among the roots of the bent pine, on the side of the island away from the dock
  keepsake: { pine: [-248.6, -687], at: [-246.6, -688.6], lean: [-.55, -.85] },
  // Boards at the forks. The sign goes up between the two trails it names, pointing equally at each.
  // Where there is one way on, they are [x, z, left, right, yaw]. Nothing points to the old trail.
  signs: [
    { at: [76, -309], ways: { pass: 'Ranger Station', cabins: 'Cabins' } }, { at: [-38, -405], ways: { lake: 'Lake', station: 'Ranger Station' } },
    [61.8, -480.6, null, 'Overlook', .1], [175.6, -690, 'Canyon Rim', null, -.4],
  ],
  // Somewhere to sit at the top of the climb, turned so that the lake, the cabins and the way she came are all in view
  seats: [{ name: 'the long view', corner: ['climb', 'rim'], look: [6, 20, -656], pitch: .02, boom: .16 }],
  camps: [{ id: 2, name: 'Canyon Rim', at: [-6, -804], tent: [-5.5, 4], tentRot: -2.2, fire: [-1.5, 1.5], spawn: [1, 5.5], look: [-6, 20, -1000] }],
  // What people built. Each `make` is a plan in js/buildings.js. Size is along the ridge and across it.
  homes: {
    list: [
      { id: 'aunts', make: 'auntsCabin', at: [188, -371], yaw: -.72, size: [6.8, 5.2] },
      { id: 'shuttered', make: 'shutteredCabin', at: [168, -374], yaw: .5, size: [5.8, 4.6] },
      { id: 'open', make: 'openCabin', at: [191.5, -353], yaw: -1.95, size: [6, 4.8] },
      { id: 'ruin', make: 'ruinedCabin', at: [166, -348], yaw: 2.3, size: [5, 4.4] },
      { id: 'station', make: 'rangerStation', at: [69, -506], yaw: 0, size: [18, 8] },
      { id: 'shed', make: 'toolShed', at: [79, -489.5], yaw: -1.87, size: [5, 3.8] },
      { id: 'forgotten', make: 'forgottenStation', at: [-234.5, -402.2], yaw: 1.42, size: [7, 5.4] },
    ],
    yard: { at: [178, -361], line: [[181.5, -374], [175.4, -377]], swing: [178.5, -347.5], ring: [180.5, -362] },
    // The line comes in from the next valley to the east [x, z, lean]
    poles: [[236, -462, .2], [212, -468, -.1], [186, -473, .2], [160, -478, -.3], [134, -484, .1], [110, -491, .2], [92, -509, -.2], [80.5, -512.5]],
  },

  // Lines of sight, as in Woodland 1
  views: {
    overlookCabins: { from: [172, -687, 74.4], to: [177, -361, 37], near: 6, far: 24 },
    overlookIsland: { from: [172, -687, 74.4], to: [-242, -677, 8], near: 6, far: 34 },
    stationLake: { from: [54, -509, 44.4], to: [-242, -677, 5], near: 6, far: 40 },
    stationRim: { from: [56, -511, 44.4], to: [-6, -802, 61], near: 10, far: 24 },
  },
  // Lines only the trees keep below. Each ends well up the thing looked at, so its foot can be wooded.
  vistas: [
    { from: [84, -229, 48.4], to: [-88, 6, 58], near: 5, far: 14 },       // Back to the radio tower from the pass,
    { from: [172, -687, 74.4], to: [-88, 6, 60], near: 5, far: 16 },      // and from the scenic overlook
    { from: [6, 141, 55.6], to: [86, -1400, 128], near: 30, far: 330 },   // The mountain from Hemlock Point,
    { from: [62, -156, 36.4], to: [86, -1400, 190], near: 10, far: 190 }, // and from the seat at Cinder Ridge
    { from: [172, -687, 74.4], to: [170, -372, 36], near: 9, far: 30 },   // The cabins and the whole of the lake from the overlook
    { from: [172, -687, 74.4], to: [-222, -655, 2], near: 9, far: 92 },
    { from: [54, -509, 44.4], to: [-228, -660, 2], near: 8, far: 84 },    // The lake from the station porch
    { from: [-108, -442, 27.5], to: [-133, -425, 38], near: 3.5, far: 8 }, // The split rock from the bend in the lake trail
    { from: [-189, -566, 6], to: [-242, -677, 4], near: 8, far: 30 },     // The island from the dock
  ],
  planting: {
    lone: [[-235.5, -672, 11, 'pine'], [-243.5, -669.5, 7.5, 'spruce'], [-232, -676.5, 7, 'pine'], [-250.5, -674.5, 12.5, 'spruce'], [-253, -679, 8, 'pine'], [-40, -816, 12, 'pine'], [18, -822, 10, 'pine'], [160, -674, 12, 'snag'], [-96, -790, 11, 'pine']],
    groves: [[-172, -560, 9, 7], [-148, -600, 8, 5], [-262, -566, 9, 6], [-150, -660, 9, 6], [206, -366, 9, 6], [150, -380, 7, 4]],
    drifts: [
      ['fern', -133, -425, 4.4, 44], ['fern', -144, -418, 6, 34], ['rushes', -196, -570, 7, 30], ['rushes', -164, -592, 8, 30], ['rushes', -232, -566, 7, 30], ['rushes', -272, -700, 9, 26], ['rushes', -258, -668, 4, 12],
      ['lupine', 160, -372, 7, 30], ['parsley', 182, -349, 7, 26], ['lupine', 164, -690, 7, 34], ['huckleberry', 178, -678, 6, 20], ['heather', -14, -812, 11, 50], ['heather', 12, -800, 9, 30], ['heather', -4, -838, 8, 26],
      ['huckleberry', -40, -398, 7, 20], ['huckleberry', 80, -316, 7, 18], ['parsley', 60, -484, 6, 16], ['fern', -236, -408, 8, 40], ['huckleberry', -240, -396, 6, 20], ['heather', -240, -684, 9, 24], ['fern', -251, -676, 6, 26], ['huckleberry', -236, -670, 6, 16], ['parsley', -247, -668, 6, 18], ['rushes', -228, -680, 5, 16], ['rushes', -258, -686, 5, 14], ['fern', -237, -682, 6, 22],
    ],
    clear: [[-236, -403, 9], [64, -500, 22], [-200, -566, 8], [224, -465, 6], [212, -468, 7], [199, -470.5, 6], [186, -473, 7], [173, -475.5, 6], [160, -478, 7], [147, -481, 6], [134, -484, 7], [122, -487.5, 6], [110, -491, 7], [92, -509, 8]],
  },
  // The canyon colours its own rim, so only the forest is placed here.
  biomes: {
    woods: [[6, -330, 95], [116, -350, 95], [96, -470, 110], [-34, -480, 120], [-94, -600, 130], [36, -620, 110], [-224, -420, 110], [-264, -640, 120], [136, -590, 60]],
  },
} satisfies RegionPlan;

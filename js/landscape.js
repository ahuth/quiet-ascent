// Landscape authoring data. Positions use world X,Y,Z, paths use X,Z,height.
// The compiler supplies the scene, materials, collision and ground contacts.
// Pure data only: no Three.js objects, scene references, or functions belong here.
window.QuietAscent = window.QuietAscent || {};
window.QuietAscent.landscape = {
  foothills: [
    ['clearing', {
      id: 'base_camp',
      x: -8.0,
      z: 88.0,
      y: 0.0,
      radius: 14.0,
      flatRadius: 12.8,
      blendRadius: 20.0,
      excludeFoliageRadius: 13.5,
      kind: 'campsite',
    }],
    ['clearing', {
      id: 'discovery_nook',
      x: -24.5,
      z: -84.5,
      y: 8.5,
      radius: 4.5,
      flatRadius: 4.0,
      blendRadius: 7.0,
      excludeFoliageRadius: 5.0,
      kind: 'discovery',
    }],
    ['clearing', {
      id: 'woodland_camp',
      x: 46.0,
      z: -152.0,
      y: 19.0,
      radiusX: 12.6,
      radiusZ: 10.2,
      flatFrac: 0.88,
      blendFrac: 1.32,
      kind: 'campsite',
    }],
    ['vista', {
      benchId: 'woodland-overlook-bench', lipX: 58.2, lipY: 19, z: -152, halfWidth: 12,
      north: 2, south: 1.55, floor: -23,
    }],
    ['trail', {
      id: 'stage1_trailhead',
      waypoints: [
        [-8.0, 92.0, 0.0, 4.5, 'dirt'],
        [-8.0, 76.0, 0.0, 3.2, 'dirt'],
        [-13.5, 65.5, 0.0, 3.1, 'dirt'],
        [-18.0, 55.0, 0.0, 3.1, 'dirt'],
      ],
    }],
    ['trail', {
      id: 'stage2_slopes',
      waypoints: [
        [-18.0, 55.0, 0.0, 3.1, 'dirt'],
        [-18.5, 45.0, 1.35, 3.0, 'dirt'],
        [-13.0, 36.5, 2.45, 3.0, 'dirt'],
        [-4.5, 32.5, 1.9, 3.0, 'dirt'],
        [3.5, 28.5, 1.55, 3.0, 'dirt'],
      ],
    }],
    ['trail', {
      id: 'stage3_walkway',
      waypoints: [
        [3.5, 28.5, 1.55, 3.0, 'dirt'],
        [5.0, 21.5, 1.55, 3.0, 'walkwayDip'],
        [6.5, 14.5, 1.55, 3.0, 'dirt'],
      ],
    }],
    ['trail', {
      id: 'stage4_woods',
      waypoints: [
        [6.5, 14.5, 1.55, 3.0, 'dirt'],
        [10.5, 5.5, 1.25, 3.1, 'dirt'],
        [8.0, -3.5, 0.75, 3.1, 'dirt'],
        [2.0, -10.5, 0.35, 3.1, 'dirt'],
      ],
    }],
    ['trail', {
      id: 'stage5_creek',
      waypoints: [
        [2.0, -10.5, 0.35, 3.1, 'dirt'],
        [0.0, -18.5, -1.1, 4.8, 'creek'],
        [-2.0, -27.5, 0.9, 3.2, 'dirt'],
      ],
    }],
    ['trail', {
      id: 'stage6_rock_bends',
      waypoints: [
        [-2.0, -27.5, 0.9, 3.2, 'dirt'],
        [-10.5, -35.5, 2.0, 3.1, 'dirt'],
        [-15.5, -45.5, 3.1, 3.1, 'dirt'],
        [-14.0, -56.5, 4.0, 3.1, 'dirt'],
        [-4.5, -63.0, 4.9, 3.1, 'dirt'],
        [7.0, -66.5, 5.7, 3.1, 'dirt'],
        [11.5, -75.5, 6.5, 3.1, 'dirt'],
        [2.0, -82.5, 7.2, 3.1, 'dirt'],
        [-10.5, -86.5, 8.0, 3.1, 'dirt'],
        [-15.5, -94.0, 9.2, 3.1, 'dirt'],
        [-5.5, -100.5, 10.6, 3.1, 'dirt'],
        [2.5, -106.5, 11.2, 3.2, 'dirt'],
      ],
    }],
    ['trail', {
      id: 'stage7_upper_river',
      waypoints: [
        [2.5, -106.5, 11.2, 3.2, 'dirt'],
        [3.5, -115.0, 9.6, 5.2, 'upperRiver'],
        [-2.0, -124.5, 9.6, 5.4, 'upperRiver'],
        [-7.5, -134.5, 9.6, 5.4, 'upperRiver'],
        [-4.0, -143.5, 13.8, 3.2, 'rocky'],
        [4.5, -148.0, 15.6, 3.0, 'rocky'],
        [13.5, -151.0, 17.2, 3.0, 'dirt'],
        [22.0, -152.0, 18.2, 3.1, 'dirt'],
      ],
    }],
    ['trail', {
      id: 'stage8_reveal_approach',
      waypoints: [
        [22.0, -152.0, 18.2, 3.1, 'dirt'],
        [30.0, -152.0, 18.75, 3.4, 'dirt'],
        [37.5, -152.0, 19.0, 4.5, 'dirt'],
        [46.0, -152.0, 19.0, 8.0, 'dirt'],
        [54.5, -152.0, 19.0, 5.5, 'dirt'],
      ],
    }],
    ['trail', {
      id: 'discovery_spur',
      waypoints: [
        [-10.5, -86.5, 8.0, 2.4, 'dirt'],
        [-18.5, -85.5, 8.3, 2.4, 'dirt'],
        [-24.5, -84.5, 8.5, 4.0, 'dirt'],
      ],
    }],
  ],
  fen: [
    ['trail', {
      id: 'woodland_descent',
      waypoints: [
        [45, -152, 19], [45, -163, 19], [39, -173, 16],
        [27, -180, 13], [20, -190, 10], [20, -198, 9],
      ],
    }],
    ['trail', {
      id: 'fen_walk', kind: 'marsh', halfWidth: 7,
      waypoints: [[20, -198, 9], [20, -220, 9], [36, -236, 9], [46, -236, 9],
        [46, -250, 9], [36, -250, 9], [21, -265, 9], [6, -272, 9]],
    }],
    ['trail', {
      id: 'alder_spur', kind: 'marsh', halfWidth: 5,
      waypoints: [[20, -217, 9], [6, -222, 10], [-8, -227, 13],
        [-17, -233, 15], [-27, -233, 16], [-29, -241, 17], [-27, -250, 16], [-15, -251, 15],
        [-4, -255, 14], [8, -256.5, 11], [12.5, -259, 10], [12, -264, 9], [9, -268, 9]],
    }],
    ['clearing', { id: 'sun_pool', x: 6, z: -272, y: 9, radius: 11 }],
    ['trail', {
      id: 'alder_bank',
      waypoints: [[6, -272, 9], [-3, -283, 9], [-6, -292, 10],
        [2, -301, 11.4], [13, -307, 10.8], [15, -316, 9.8], [6, -327, 9]],
    }],
  ],
  reeds: [
    ['trail', {
      id: 'reed_walk', kind: 'marsh', halfWidth: 6,
      waypoints: [[6, -327, 9], [17, -338, 9], [17, -351, 9], [35, -351, 9],
        [40, -356, 9], [40, -365, 9], [25, -365, 9], [6, -384, 9]],
    }],
  ],
  slate: [
    ['trail', {
      id: 'slate_rise', kind: 'rocky',
      waypoints: [[6, -384, 9], [6, -397, 10.5], [6, -406, 21],
        [6, -415, 23], [16, -424, 25], [19, -433, 27]],
    }],
    ['trail', {
      id: 'slate_bench', kind: 'rocky', halfWidth: 6,
      waypoints: [[6, -399, 10], [15, -399, 10]],
    }],
    ['trail', {
      id: 'slate_rim', kind: 'rocky', halfWidth: 4,
      waypoints: [[15, -407, 21], [6, -407, 21]],
    }],
  ],
  cuts: [
    ['cut', { x: 5.0, z: 21.5, rx: 4.0, rz: 5.2, depth: 1.25 }],
    ['cut', { x: 0.2, z: -145.8, rx: 2.6, rz: 2.6, depth: 1.8 }],
  ],
  reedPoolWater: {
    id: 'reed_pool', points: [[17, -340], [17, -351], [35, -351], [40, -356], [40, -365], [25, -365], [14, -375]],
    waterLevel: 8.45, marsh: true, wadeDepth: 0.45, innerWidth: 7, outerWidth: 10,
    bounds: { minX: 3, maxX: 51, minZ: -386, maxZ: -329 },
  },
  fenWater: {
    id: 'alder_fen', points: [[20, -215], [30, -234], [36, -243], [30, -250]],
    waterLevel: 8.45, marsh: true, wadeDepth: 0.45, innerWidth: 16, outerWidth: 20,
    bounds: { minX: -1, maxX: 53, minZ: -270, maxZ: -194 },
  },
  slateCamp: {id:'slate_camp',kind:'campsite',x:19,z:-433,y:27,radius:10},
  woodland2: [
    ['clearing', {id:'canyon_rim',kind:'campsite',x:70,z:-708,y:68,radius:11}],
    // Open northwards, keeping the wooded divide above the far bank.
    ['vista', {
      benchId:'finch-bench', lipX:33, lipY:50, z:-584, halfWidth:8,
      north:2.35, south:.105, floor:9, feather:3.5,
    }],
  ],
  canyons: [
    ['clearing', {id:'sunward',kind:'campsite',x:101,z:-970,y:66,radius:11}],
  ],
  mountains: {
    woodland: {x:248,z:-200,radius:98,shoulder:{x:-102,y:-16,z:18,r:34,h:46,snow:false}},
    canyon: {x:305,z:-822,radius:160,shoulder:{x:-58,y:-16,z:-92,r:68,h:147,snow:false}},
  },
  trails: [
    {id:'cedar_rise',halfWidth:2.8,kind:'dirt',waypoints:[[19,-433,27],[22,-447,29],[9,-463,32],[9,-474,33],
      [-12,-485,35],[0,-501,39],[0,-515,40],[0,-522,40]]},
    {id:'crew_path',halfWidth:1.65,kind:'dirt',waypoints:[
      [0,-515,40],[12,-514,40],[24,-508,41],[31,-497,43],[27,-486,43],
      [35,-476,42],[43,-478,41],[49,-481,40],[79,-481,40],[82,-469,40],
      [78,-460,40],[82,-454,40],[102,-454,40],[109,-465,40],[109,-499,40],
      [98,-503,40],[88,-509,40],[88,-512,40],[88,-515,40]]},
    {id:'far_bank',halfWidth:2,kind:'dirt',waypoints:[[88,-545,40],[88,-550,40],[68,-549,40],[49,-544,40],
      [34,-554,40],[15,-546,40],[0,-545,40]]},
    {id:'high_wood',halfWidth:2.6,kind:'rocky',waypoints:[[0,-538,40],[0,-545,40],[-15,-560,42],[-15,-572,44],
      [5,-585,48],[12,-600,51],[18,-612,52],[17,-622,53],[12,-634,54],[-6,-651,57],[-6,-661,58],
      [14,-680,62],[34,-688,65],[49,-708,68],[70,-708,68]]},
    {id:'finch_spur',halfWidth:1.45,kind:'rocky',waypoints:[[5,-585,48],[21,-581,49],[32,-584,50]]},
  ],
  waterways: [
    // The ravine terrain already defines the bed.
    {id:'woodland_rapids',points:[[-40,-530],[128,-530]],
      waterLevel:15.2,innerWidth:8,outerWidth:15,
      bounds:{minX:-200,maxX:200,minZ:-546,maxZ:-514}},
    {id:'willow_creek',points:[[70,-805.16],[89,-807.44]],
      waterLevel:45.62,bedY:45.15,wadeDepth:.55,innerWidth:4,outerWidth:7,
      bounds:{minX:70,maxX:89,minZ:-815,maxZ:-797}},
    {
      id: 'lower_creek',
      points: [[-26, -21], [-10, -19.5], [0, -18.5], [10, -17.5], [24, -16]],
      waterLevel: -.35,
      bedY: -1.2,
      innerWidth: 3.4,
      outerWidth: 7.8,
      bounds: { minX: -26, maxX: 24, minZ: -28, maxZ: -10 },
    },
    {
      id: 'upper_river',
      points: [[14, -109], [4, -114], [-2, -124.5], [-7.5, -134.5], [-18, -142]],
      waterLevel: 10.6,
      bedY: 9.45,
      innerWidth: 4.2,
      outerWidth: 9.2,
      bounds: { minX: -22, maxX: 18, minZ: -143, maxZ: -106 },
    },
  ],
  cascades: [{
    // Half widths along the spring and the two lips.
    source: [
      [27.0, -291.6, 0.55],
      [25.2, -291.2, 0.72],
      [23.4, -290.5, 0.85],
      [21.6, -289.7, 0.95],
      [19.8, -288.9, 1.05],
    ],
    lip: [19.6,-288.7], landing: [17.2,14.9,-285.8], spill: [16.7,14.85,-285.3],
    widths: [.95,1.25,1.15,1.65], arches: [.45,.55],
    pool: {
      id:'plunge_pool', center:[13.6,-281.3], inlet:[14.1,-281.9],
      waterLevel:8.98, depth:.43, bankHeight:.8, radius:3.4, wadeDepth:.45,
    },
  }],
  // Decorative stone. [x, y (null for ground), z, rx, ry, rz, stone, yaw, ground offset].
  rocks: [
    [28,null,-292,2.2,1.6,1.9,'moss',.5,.6],
    [26.6,null,-293,1.7,1.3,1.4,'slate',1.1,-.2],
    [24.4,null,-289.4,1.3,.9,1.1,'moss',.3,.2],
    [22.4,null,-291.6,1.5,1.1,1.3,'slate',.8,.3],
    [20.8,null,-287.6,1.3,1,1.2,'moss',1.4,.2],
    [18.9, 17.2, -287.8, 2.3, 3.2, 1.8, 'slate', 0.69],
    [16.0, 11.8, -284.4, 2.9, 3.4, 2.1, 'slate', 0.69],
    [17.1, 17.6, -289.2, 1.8, 2.8, 1.6, 'moss', 0.4],
    [20.6, 17.0, -286.6, 1.9, 2.6, 1.7, 'moss', 1.1],
    [14.2, 12.2, -286.0, 2.1, 3.1, 1.8, 'slate', 0.2],
    [17.8, 11.6, -282.6, 2.2, 2.7, 1.8, 'moss', 0.9],
    [17.2, 14.3, -285.8, 2.0, 0.95, 1.7, 'slate', 0.69],
    [11.3, 9.25, -282.1, 0.95, 0.55, 0.85, 'moss'],
    [11.8, 9.15, -280.0, 0.72, 0.42, 0.65, 'slate'],
    [13.0, 9.12, -278.9, 0.65, 0.36, 0.58, 'moss'],
    [14.9, 9.18, -283.6, 1.05, 0.62, 0.88, 'slate'],
    [16.2, 9.22, -282.2, 0.85, 0.48, 0.78, 'moss'],
    [12.4, 9.35, -283.5, 1.15, 0.75, 0.95, 'slate'],
  ],
  cave: {
    id:'limestone_hollow', offset:-20,
    approach:[[6,-327,9],[-6,-328,10],[-16,-334,11],[-25,-337,9]],
    exit:[[-25,-373,9],[-16,-379,10.5],[-4,-383,9],[6,-384,9]],
    // x, z, floor, clear half-width, roof
    sections: [
      [-9, -340, 9.0, 3.9, 16], [-13, -344, 9.3, 5.3, 18.8],
      [-17, -348, 9.9, 5.8, 21], [-17, -353, 9.6, 4.4, 19.5],
      [-13, -357, 8.3, 4.7, 16.8], [-10, -361, 8.9, 5.6, 19.3],
      [-11, -366, 9.0, 4.8, 17.9], [-8, -370, 9.0, 3.7, 15.8],
    ],
    // shelf z, elevation and half-depth. X and span follow the cave.
    shelves:[[-341.1,10.1,1.05],[-344.5,11.5,1.15],[-348.5,12.9,1.25],[-353,11.5,1.2],
      [-357,9.8,1.2],[-361.2,11.4,1.25],[-365.4,10.7,1.15],[-368.9,9.9,1.05]],
  },
  // X, Z, elevation, radius, optional blossom angle
  stones: {
    creek: [[1,-15.4,.35,2.1,.7],[-.6,-20.8,.58,2.1,2.3]],
    approach: [[3.4,-111.8,11.35,2,.6],[.4,-117.2,11.65,1.95,2.4]],
    exit: [[-5.8,-131,12.45,1.95,-.7],[-7,-136.6,13.05,2,2.2]],
    spur: [
      [15.5, -218, 10.1, 2.1], [11, -221, 11.4, 2.5], [6, -222, 12.8, 2.8],
      [1, -224, 14.2, 2.9], [-4, -226, 15.5, 3.1], [-9, -228, 16, 3.3],
      [-14, -231, 16.4, 3.2],
      [-12, -252, 16.3, 3.2], [-7, -254, 17.3, 3], [-2, -255, 16.5, 2.8],
      // Curve back toward the clearing so the last jump faces the onward trail.
      [3, -256, 15, 2.8], [8, -256.5, 13.6, 2.7], [12.5, -259, 12, 2.5], [12, -264, 10.9, 2.1],
    ],
  },
  // Each continuous run holds an XZ polyline, optional deck heights and width.
  boardwalks: {
    fen: [
      [[[20, -190], [20, -192], [20, -194], [20, -196], [20, -198], [20, -207]], [10.25, 10, 9.75, 9.5, 9.25]],
      [[[20, -209.4], [20, -220], [26, -226]]],
      [[[28.3, -228.3], [36, -236], [46, -236], [46, -241]]],
      [[[46, -244], [46, -250], [36, -250], [18, -268], [13, -270]]],
    ],
    reeds: [
      [[[6, -327], [17, -338], [17, -344.5]]],
      [[[17, -347.5], [17, -351], [24, -351]]],
      [[[27, -351], [35, -351], [40, -356], [40, -365], [25, -365], [19, -371]]],
      [[[17, -373], [6, -384]]],
    ],
  },
  crossings: {
    // X, Z, half-gap, depth, bank height, northbound
    woodland: [
      [68, -481, 5, 14, 40], [91, -454, 5.5, 17, 40], [109, -487, 6, 19, 40, true],
      [88, -530, 15, 27, 40, true],
    ],
    canyons: [[82,-876,7,0,54,true],[26,-892,7,0,70,true]],
  },
  canyon: {
    // X, northing, height
    trail: [
      [70,708,68],[70,720,67],[64,731,64],[64,752,64],[65,756,63.6],[68,761,62.5],
      [74,771,59],[72,780,55],[81,791,49],[77,800,46],[77,813,46],
      [71,822,46],[76,831,46],[76,842,49],[76,853,54],
      [82,862,54],[82,888,54],[77,897,55],[69,905,53],
      [72,916,52],[84,928,52],[82,938,53],[72,947,56],
      [69,956,59],[76,966,62],[74,978,65],[82,987,66],
      [95,987,66],[101,978,66],[101,970,66],
    ],
    // X, south and north edges, cap height, width
    rim: [
      [54.5,759,765,65.8,6],[50,767,774,68.5,8],[41,777,790,70,12],
      [38,799.3,812,70,9],[41,821.5,832,70,11],[52,823,831,70,12],
      [41,832,843,70,3.6],[34,842,845,70,17],[27,845,856,70,3.2],
      [26,855,864,70,9],[26,873.5,885,70,9],[26,899,910,70,10],
      [30,919.5,934,70,16],[40,933,945,70,13],[55,936,948,70,19],
      [60,951,959,68,8],[64,963,972,66,8],[68,974,982,65,8],
    ],
    fans: [
      [[60,826,64,4],[64,826,58,4],[68,826,52,4]],
      [[67,942,65,5],[72,942,60,5]],
    ],
    steps: [
      [74,773,59,6,4],[73,778,56.9,5,4],[74,782,55,5,4],
      [76,801,46.35,3.4,2.8],[79,805,46.65,2.6,2.7],[76,809,46.25,3,2.4],
      [74,833,48.4,4,4],[78,838,50.9,4.2,4],[74,843,53.4,4,4],
      [77,850,54,5,9],[79,890,56.5,5,4],
    ],
    cacti: [[68,730],[71,759],[78,774],[81,797],[71,815],[86,859],
      [73,898],[66,915],[82,920],[89,930],[77,949],[96,982],[106,975]],
    rimCacti: [[36,782],[54,829],[22,904],[35,925],[62,938]],
    // Approach & washout lips: [x, start, end, topY, width, joinsTrail]
    lips: [
      [64, 733, 737.5, 64, 12, false],
      [64, 746.5, 751, 64, 12, true],
      [82, 865, 869, 54, 10, false],
      [82, 883, 887, 54, 10, false],
    ],
    grassCount: 80,
    ranges: [-1, 1],
  },
  // Pure level data for all structures, platforms, props, campsites and views.
  // No Three.js objects or scene references belong here.
  sections: {
    baseCamp: {
      cabin: { id: 'base-camp-cabin', x: -16.6, z: 92.0, rotY: 0.48 },
      shed: { id: 'base-camp-shed', x: 0.4, z: 91.2, rotY: -0.52 },
      trailMap: {
        id: 'trail-map-base',
        pos: [-11.8, 0, 82.0],
        rotY: 0.38,
        locationTag: 'PINEHEAD BASE CAMP — FOOTHILLS TRAILHEAD',
        elevTag: 'TRAILHEAD',
        notePin: { x: 569, y: 166, rot: 0.1 },
        note: {
          title: 'Trailhead Register',
          body:
            'The foothills trail to Woodland Camp winds through the trees, across the shallow creek, up the wooded valley, and over the northern river crossing. Follow the dirt footpath and coral-ribbon cairns.\n\nYou will not catch sight of the mountain down here in the woods. Take your time, enjoy the walk, and wait for the clearing at the top of the ridge.',
          signature: '- Pinehead Warden',
        },
      },
      archway: { x: -8, y: 0, z: 75.5 },
      pennant: { from: [-10.6, 1.2, 75.5], to: [-5.4, 1.2, 75.5], postHeight: 2.7 },
      flowers: [
        [-12.8, 79.2, 0xef6c84, 1.15],
        [-3.1, 78.8, 0xf28c5c, 1.15],
        [-2.2, 87.5, 0xef6c84, 1.15],
        [-14.0, 86.0, 0xf2b84b, 1.15],
      ],
      campsite: {
        id: 0,
        name: 'Pinehead Base Camp',
        elevationLabel: 'Foothills',
        pos: [-8, 0, 88],
        tentOffset: null,
        fireOffset: [2.8, 0, -2.2],
        spawnPos: [-8, 0.08, 92.0],
        triggerRadius: 9.0,
      },
    },
    enclosedWoodland: {
      cairnsBefore: [
        { edge: 'stage1_trailhead', t: 0.62, lateral: 0.95, bird: true },
        { edge: 'stage2_slopes', t: 0.52, lateral: -0.95, bird: true },
      ],
      platforms: [
        [4.4, 1.6, 25.0, 3.2, 0.42, 4.8, -0.22, 'wood'],
        [5.8, 1.6, 17.8, 3.2, 0.42, 4.8, -0.22, 'wood'],
      ],
      cairnsAfter: [
        { edge: 'stage4_woods', t: 0.62, lateral: 0.95, bird: true },
      ],
      flowers: [
        { edge: 'stage1_trailhead', t: 0.85, lateral: -0.95, color: 0xf2b84b, scale: 1.05 },
        { edge: 'stage2_slopes', t: 0.36, lateral: -0.95, color: 0xef6c84, scale: 1.05 },
        { edge: 'stage4_woods', t: 0.25, lateral: -0.95, color: 0xf28c5c, scale: 1.05 },
        { edge: 'stage4_woods', t: 0.78, lateral: -0.95, color: 0xf2b84b, scale: 1.05 },
      ],
    },
    rockyCreek: {
      stones: 'creek',
      cairns: [[-4.8, -28.0, true]],
    },
    woodlandInterior: {
      cairns: [[-5.5, -65.2, true], [-9.5, -88.2, false]],
      flowers: [
        [-15.5, -52.5, 0xf2b84b, 1.1],
        [8.5, -71.0, 0xef6c84, 1.1],
        [-12.5, -90.5, 0xf28c5c, 1.1],
      ],
      nook: {
        node: 'discovery_nook',
        blossomTree: { id: 'discovery-blossom-tree', angle: -2.6, rFrac: 0.75, scale: 0.88, embed: 0.2, height: 4.0, radius: 0.5 },
        bench: {
          id: 'discovery-nook-bench', angle: 1.8, rFrac: 0.28, rotY: 0.72,
          seatOffset: [0.09, 0, -0.08], seatYaw: Math.PI / 2 + 0.72,
          lookOffset: [5, 1, -4.4], camDist: 4.2, camFov: 58, camPitch: -0.12,
          radius: 2.4, promptText: 'Sit on Bench',
        },
        cairn: { angle: 0.7, rFrac: 0.65, bird: true },
        flowers: [
          { angle: 2.9, rFrac: 0.3, color: 0xef6c84, scale: 1.2 },
          { angle: -0.6, rFrac: 0.5, color: 0xf2b84b, scale: 1.15 },
        ],
      },
    },
    rockyAscent: {
      approachStones: 'approach',
      logCrossing: [-1.8, 12.0, -124.2, 2.0, 7.6, 0.34],
      exitStones: 'exit',
      platforms: [
        [-3.8, 14.3, -143.6, 3.0, 0.45, 5.6, -1.04, 'wood'],
        [4.6, 15.9, -148.0, 3.0, 0.45, 5.6, -1.04, 'wood'],
      ],
      cairns: [[14.5, -149.8, true]],
    },
    mountainReveal: {
      terrace: {
        pos: [55.4, 19.1, -152.0], width: 4.2, height: 'auto', depth: 9.4, rotY: 0, style: 'stone',
        railing: { id: 'woodland-overlook-railing', localX: 1.8, localZ: 0 },
      },
      bench: {
        id: 'woodland-overlook-bench',
        pos: [55.0, 19.1, -152.0], rotY: 0,
        seatPos: [55.12, 19.1, -152.0], seatYaw: Math.PI / 2,
        lookMountain: 'woodland', lookY: 86,
        camDist: 7.4, camFov: 72, camPitch: -0.44, boomPitch: 0.36,
        radius: 2.4, promptText: 'Sit on Bench',
      },
      blossomTree: { id: 'woodland-blossom-tree', x: 38.0, z: -157.5, scale: 0.95, embed: 0.1, height: 4.4, radius: 0.55 },
      pennant: { from: [38.5, 19.0, -146.0], to: [49.5, 19.0, -146.0], postHeight: 3.0 },
      cairns: [[51.2, -157.2, true]],
      flowers: [
        [40.5, -147.5, 0xef6c84, 1.1],
        [52.0, -148.2, 0xf2b84b, 1.1],
        [49.0, -157.5, 0xf28c5c, 1.1],
      ],
      trailMap: {
        id: 'trail-map-woodland',
        pos: [48.8, 19.0, -155.4],
        rotY: -0.55,
        locationTag: 'WOODLAND CAMP — FIRST RIDGE OVERLOOK',
        elevTag: 'FIRST RIDGE',
        notePin: { x: 569, y: 166, rot: 0.14 },
        note: {
          title: 'First Sight of the Peak',
          body:
            'There it is. All morning through the foothills you could barely see past the pines, and then the ridge opens and the whole mountain stands right across the valley.\n\nTake the path between the tent and the map board. Past the first missing planks, the boardwalk bends right. I like to take the rocks on the left. Around the bluff the boards disappear, and for a stretch all you can hear is the wind in the alders. Look for coral ribbons on the shelves above the clearing. Rest by the fire as long as you like—the mountain is not going anywhere.',
          signature: '- Arlo',
        },
      },
      campsite: {
        id: 1,
        name: 'Woodland Camp',
        elevationLabel: 'First Ridge',
        pos: [45.5, 19.0, -152.0],
        tentOffset: [-4.0, 0, -4.4],
        tentRot: 0.45,
        tentMat: 'warm',
        fireOffset: [-0.5, 0, -1.0],
        spawnPos: [39.0, 19.08, -152.0],
        triggerRadius: 11.5,
      },
    },
    woodlandOne: {
      entryCairns: [[46.6, -162, true], [26, -179, false], [18.3, -195, false]],
      fenBoardwalks: 'fen',
      spurStones: 'spur',
      spurCairnIndices: [0, 6, 7, 13],
      midCairns: [[-27, -242, true], [17, -266, true]],
      bench: {
        id: 'alder-fen-bench',
        pos: [6, 9, -278], rotY: 0.69,
        seatPos: [6.09, 9, -278.08], seatYaw: Math.PI / 2 + 0.69,
        lookTarget: [17.2, 14.2, -285.6],
        camDist: 7.4, camFov: 64, camPitch: -0.34,
        radius: 2.4, promptText: 'Sit on Bench',
      },
      flowers: [
        [1, -276, 0xffdc88, 1.35], [2, -275, 0xffdc88, 1.35],
        [8, -279, 0xffdc88, 1.35], [12, -278, 0xffdc88, 1.35],
        [7, -265, 0xffdc88, 1.35], [5, -266, 0xffdc88, 1.35],
      ],
      bankCairns: [[-4, -292, true], [12, -309, false], [4, -326, true]],
      reedsBoardwalks: 'reeds',
      postReedsCairns: [[4, -385, true]],
      brokenStairs: {
        x: 6, startZ: -390, baseY: 9.8, run: 0.5, rise: 0.25, width: 3.6,
        upperStart: 32, flights: [[0, 13], [32, 55]],
        landing: { z: -418.95, y: 23.8, width: 3.6, depth: 2.4, eastSteps: [23.66, 23.52] },
        wreck: {
          x: 5.6, z: -400, rotY: -0.38, depth: 3.6,
          planks: [[3, -398, 2.3, 0.7], [7, -402.6, 3.5, -0.2], [4, -402.4, 2.1, -0.65], [8.2, -399, 3, 1.1], [5, -397.6, 1.8, 0.12]],
          rail: [5, -400, 4.8, 0.76],
        },
        // [x, z, y, width, hasCairn]
        ledges: [
          [11.8, -396.7, 14.75, 6.4, true],
          [12.8, -399, 16.5, 7.4, false],
          [12, -401.3, 18.25, 7.1, false],
          [12.8, -403.6, 19.75, 7.8, false],
          [11.8, -405.9, 20.95, 6.8, true],
        ],
        exitCairns: [[12, -409, true], [15, -425, true]],
      },
      trailMap: {
        id: 'trail-map-slate', pos: [24, 27, -433], rotY: -0.85,
        locationTag: 'SLATE CAMP — ABOVE ALDER FEN', elevTag: 'SLATE RIDGE',
        notePin: { x: 569, y: 166, rot: -0.12 },
        note: {
          title: 'Above the Alders',
          body: 'I came up here with wet socks and a pocket full of alder cones. I hung the socks by the fire. The cones opened in the warmth.\n\nThere are tiny winged seeds all through my bedroll now.',
          signature: '- Arlo',
        },
      },
      campsite: {
        id: 2, name: 'Slate Camp', elevationLabel: 'Above Alder Fen',
        pos: [19, 27, -433], spawnPos: [22, 27.08, -430], triggerRadius: 7,
        tentOffset: [-4, 0, -3], tentRot: 0.75, tentMat: 'teal',
        fireOffset: [0, 0, -1],
      },
    },
    woodlandTwo: {
      cairns: [
        [20.9, -449, false], [1.9, -500, false], [1.9, -548, false],
        [-13.1, -569, false], [11.9, -632, false], [34.9, -690, false],
      ],
      brokenBridge: { z: -530, halfSpan: 9, deckY: 40 },
      rapids: { z: -530, count: 55, startX: -30, stepX: 2.5 },
      crewShelter: {
        x: 49, y: 40, z: -485,
        hook: {
          id: 'crew-hook', position: [49, 41, -484], radius: 4.3,
          promptText: 'Take traverse hook and read notice',
          note: {
            title: 'Upper Woodland Trail',
            body: 'The spring floods took the lower bridge again. Repairs will have to wait until the river settles.\n\nThe old traverse anchors upstream are still sound. Take a hook if you need one.\n\nLook for the brass rings. Catch a ring in mid-air, then release on the upswing.',
            signature: '— Trail Crew',
          },
        },
      },
      birds: [[32.8, 51.1, -582], [32.8, 51.1, -586.5]],
      bench: {
        id: 'finch-bench', pos: [30, 50, -584], interactPos: [30, 50, -584.4], rotY: 0,
        seatPos: [30.12, 50, -584.26], seatYaw: Math.PI / 2,
        lookTarget: [70, 51, -604], camDist: 6.4, camFov: 66, camPitch: -0.19, boomPitch: 0.33,
        radius: 2.4, promptText: 'Sit on Bench',
      },
      note: {
        id: 'finch-note', pos: [30, 50.53, -583.35], interactPos: [30, 50, -583.24],
        rotY: 0.18, radius: 1.65, promptText: 'Read folded note',
        note: {
          title: 'A quiet hour',
          body: 'I sat here long enough for the birds to forget about me.\n\nTurns out there are quite a lot of them.',
          signature: '— Arlo',
        },
      },
      spires: { count: 17, baseX: 104, ampX: 11, startZ: -749, stepZ: 5.8 },
      overlookRailings: [[32.8, 50, -584], [76, 68, -708]],
      trailMap: {
        id: 'trail-map-rim', pos: [66, 68, -713], rotY: 0.45,
        locationTag: 'CANYON RIM CAMP', elevTag: 'UPPER WOODLAND',
      },
      campsite: {
        id: 3, name: 'Canyon Rim Camp', elevationLabel: 'Above the Canyon',
        pos: [70, 68, -708], spawnPos: [67, 68.08, -706], triggerRadius: 7,
        tentOffset: [-1, 0, 4], tentRot: 2.5, tentMat: 'teal', fireOffset: [1, 0, -1],
      },
    },
    canyons: {
      cairns: [
        [66, -726, false], [68, -757, false], [70, -768, false],
        [79, -792, false], [73, -818, false], [83, -860, false],
        [76, -902, false], [81, -939, false], [78, -969, false],
      ],
      bench: {
        id: 'sun-basin-bench', pos: [88, 52, -926], faceMountain: 'canyon',
        camDist: 6.6, camFov: 68, camPitch: -0.46, boomPitch: 0.35,
        radius: 2.4, promptText: 'Sit on Bench',
      },
      birds: [[60, 70.2, -939]],
      trailMap: {
        id: 'trail-map-sunward', pos: [106, 66, -973], rotY: -1.4,
        locationTag: 'SUNWARD CAMP', elevTag: 'CANYONS',
      },
      campsite: {
        id: 4, name: 'Sunward Camp', elevationLabel: 'Beyond the Canyons',
        pos: [101, 66, -970], spawnPos: [100, 66.08, -974], triggerRadius: 7,
        lookMountain: 'canyon',
        tentOffset: [-4, 0, 0], tentRot: 1.3, tentMat: 'teal', fireOffset: [1, 0, 1],
      },
    },
  },
};

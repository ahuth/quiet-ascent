# Quiet Ascent · Woodland 1

Open [index.html](index.html) and choose **New Climb**. Three.js loads from a CDN.

Move with WASD, look with the mouse or arrow keys, hold Space to jump higher, and use E to sit, talk or read. In conversation, the number keys pick a reply. J opens Ada's journal, where she draws the places and people she comes across. R returns to the last camp. Gamepad and touch controls are also available.

See design principles in DESIGN.md.

## Authoring

[Landscape data](js/landscape.js) is the whole plan, as plain data in metres. +Z is the start and -Z the camp, so the tower is on Ada's left (-X) and the falls on her right (+X).

| Part | What it does |
| --- | --- |
| `spots` | Surveyed heights. A smooth surface passes through them |
| `gorges`, `scarps`, `rills`, `washouts` | Cuts in that surface |
| `water`, `tarn`, `bars` | Streams, still water and gravel bars |
| `trails` | Benches cut into the ground, with their own heights |
| `views` | Lines of sight. Ground and trees are kept below them |
| `biomes` | Regions that drive colour, light and planting |
| `windfalls`, `crags`, `creekRoute` | Fallen trees, rock and the creek's debris |
| `hollow` | A stretch of trail closed in by banks that Ada cannot pass, with its floor width |
| `jumpHint` | Where the jump prompt shows, once |
| `bounds` | Extent of the ground. The engine closes it in with a crag that Ada cannot pass |

[Terrain](js/terrain.js) has the geometry these use. [Basin](js/landforms.js) composes them into one height grid that rendering, physics and planting all read. [Cliffs](js/cliffs.js) stands rock along every line Ada cannot cross. [Features](js/features.js) builds everything that stands on it, taking heights from the ground, a trail or the water. [MountainWorld](js/world.js) paints and plants.

[Journal](js/journal.js) holds the words on each page and where it is met, taken from the plan. [Sketches](js/sketches.js) are the drawings, made with the pencil in [Sketch](js/sketch.js). A new landmark needs a page, a place and a drawing.

Change the geography first, then check `views`, then adjust trails and obstacles.

Never author a footbridge. Route a trail across deep water and the engine adds one, sized to the banks, with the ground at each end shaped to meet the deck. Across shallow water the trail is graded down to a ford. Checks fail if a trail needs a jump anywhere except at a planned obstacle.

The gorge the rope bridge crosses is a fall along its whole length: dropping 8 m below her last bank returns Ada to it. Never author a retry zone. Walking in from the creek is allowed.

Running water is a hazard and returns Ada to her last bank or stone. Deep standing water returns her to camp. Mark a shallow wetland with `marsh: true` to allow wading at 55% speed. The shallow waterfall pool also permits wading.

## Checks

`bash scripts/validate-level.sh` runs the real level and movement code without a renderer ([headless.js](scripts/headless.js)). It walks all three routes and the cave at 30, 60 and 120 Hz, and checks sightlines through ground and trees, benches, the map and local retries. Add `verbose` to print how much of each view is clear.

[Playtest mode](PLAYTEST.md) drives the game in a browser. Look at it as well: the checks cannot tell whether a place feels natural.

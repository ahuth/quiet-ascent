# Quiet Ascent · Woodland 1

Open [index.html](index.html) and choose **New Climb**. Three.js loads from a CDN.

Move with WASD, look with the mouse or arrow keys, hold Space to jump higher, and use E to sit, talk or read. In conversation, the number keys pick a reply. J opens Ada's journal at her map, where she draws the ways she has walked and the places and people she comes across. Pick a note on the map with the arrows, WASD or the mouse and press E to open its page. Esc goes back to the map. Pressing J while a message says something was drawn opens that page instead. R returns to the last camp. Gamepad and touch controls are also available.

See design principles in DESIGN.md.

## Authoring

[Landscape data](js/landscape.js) is the whole plan, as plain data in metres. +Z is the start and -Z the camp, so the tower is on Ada's left (-X) and the falls on her right (+X).

| Part | What it does |
| --- | --- |
| `spots` | Surveyed heights. A smooth surface passes through them |
| `gorges`, `scarps`, `rills`, `washouts` | Cuts in that surface |
| `water`, `tarn`, `bars` | Streams, still water and gravel bars |
| `leaps` | Places a stream can only be crossed with a long jump |
| `bluffs` | Banks too high to jump up to from the water |
| `trails` | Benches cut into the ground, with their own heights |
| `views` | Lines of sight. Ground and trees are kept below them |
| `biomes` | Regions that drive colour, light and planting |
| `windfalls`, `crags`, `creekRoute` | Fallen trees, rock and the creek's debris |
| `hollow` | A stretch of trail closed in by banks that Ada cannot pass, with its floor width |
| `jumpHint` | Where the jump prompt shows, once |
| `bounds` | Extent of the ground. The engine closes it in with a crag that Ada cannot pass |

[Terrain](js/terrain.js) has the geometry these use. [Basin](js/landforms.js) composes them into one height grid that rendering, physics and planting all read. [Cliffs](js/cliffs.js) stands rock along every line Ada cannot cross. [Features](js/features.js) builds everything that stands on it, taking heights from the ground, a trail or the water. [MountainWorld](js/world.js) paints and plants.

### How it is drawn

Everything is painted in code. There are no image files, so the game still opens straight from disk.

- [Paint](js/paint.js) holds the inks, the brush edge, one low sun and the layered air. Every natural surface uses it, which is what keeps the country looking like one picture. Shadows are cast once, when the level stands.
- [Horizon](js/horizon.js) makes the land past the edge of the ground. Ranges are raised where the plan wants them and rivers then cut them down, so ridges and valleys drain the way real ones do. It also paints the sky.
- [Flora](js/flora.js) builds the trees from layered boughs. Trees in the level are always solid and those past its edge are always flat cards. No tree ever changes from one to the other, so none can pop.
- [Strata](js/strata.js) wears steep ground into beds and ledges. It only ever cuts back behind the ground that physics uses, and never where anyone can stand.

Each area has one ground colour and one main plant. `planting` in the landscape data places the few things meant to stand out: aspen groves, lone trees and drifts of flowers. Small growth keeps to the trail's edge and the foot of the rock. Leave the ground between empty. `vistas` in the landscape data are lines that only trees keep clear. On a machine that cannot keep up, the game lowers its resolution before its frame rate.

[Journal](js/journal.js) holds the words on each page and where it is met, taken from the plan. [Sketches](js/sketches.js) are the drawings, made with the pencil in [Sketch](js/sketch.js). A new landmark needs a page, a place, a drawing and a note on the map.

[Journal map](js/journal-map.js) is the map the journal opens on. It is authored by hand and takes its positions from the plan. `stretches` are lengths of trail and water, each drawn once Ada has been at both its ends. `landmarks` are small drawings that come with a page. `notes` say where each page is written on the map, and several can share a place. A red star marks a page she hasn't looked at since something went on it. It never marks where she is or where to go.

Change the geography first, then check `views`, then adjust trails and obstacles.

Never author a footbridge. Route a trail across deep water and the engine adds one, sized to the banks, with the ground at each end shaped to meet the deck. Across shallow water the trail is graded down to a ford. Checks fail if a trail needs a jump anywhere except at a planned obstacle.

Never set the width of a leap or the height of a bluff. The engine takes both from Ada's jumps (`Moves` in [Terrain](js/terrain.js)), grades the far side of a leap to a beach, and gives the face of a bluff no footing. Checks fail if normal jumps find a way round a leap nearby, or if a long jump falls short of it.

The gorge the rope bridge crosses is a fall along its whole length: dropping 8 m below her last bank returns Ada to it. Never author a retry zone. Walking in from the creek is allowed.

Running water is a hazard and returns Ada to her last bank or stone. Deep standing water returns her to camp. Mark a shallow wetland with `marsh: true` to allow wading at 55% speed. The shallow waterfall pool also permits wading.

## Checks

`bash scripts/validate-level.sh` runs the real level and movement code without a renderer ([headless.js](scripts/headless.js)). It walks all three routes and the cave at 30, 60 and 120 Hz, and checks sightlines through ground and trees, benches, the map and local retries. Add `verbose` to print how much of each view is clear.

[Playtest mode](PLAYTEST.md) drives the game in a browser. Look at it as well: the checks cannot tell whether a place feels natural.

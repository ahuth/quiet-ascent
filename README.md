# Quiet Ascent

Open [index.html](index.html) and choose **New Climb**. Three.js loads from a CDN.

Move with WASD, look with the mouse or arrow keys, hold Space to jump higher, and use E to sit, talk or read. In conversation, the number keys pick a reply. J opens Ada's journal at her map, where she draws the ways she has walked and the places and people she comes across. Pick a note on the map with the arrows, WASD or the mouse and press E to open its page. Esc goes back to the map. Pressing J while a message says something was drawn opens that page instead. In the boat, E takes the oars and E again stands up to walk about in it. Beside land E steps ashore, and Space stands up. R returns to the last camp. Gamepad and touch controls are also available.

See design principles in DESIGN.md.

## Authoring

The world is one continuous piece of ground made of regions. [Woodland 1](js/landscape.js) and [Woodland 2](js/woodland-2.js) are each a plan, as plain data in the same metres, and [Country](js/country.js) joins them. +Z is the start and -Z the way on, so the radio tower is on Ada's left (-X) and the falls on her right (+X). Woodland 2's design, and what changed while building it, is in [PLAN.md](docs/woodland-2/PLAN.md).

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
| `bounds` | Extent of a region's ground. Regions overlap where they join, and their surveys blend there. The engine closes the joined outline in with a crag that Ada cannot pass |
| `lakes` | Still water of any shape, from points on its shore, with an island |
| `falling` | Gorges that return Ada to the rim if she goes over, like the one under the rope bridge. They run on past the edge of the ground and colour their own rims |
| `pads`, `places` | Level ground, and named spots the checks use |
| `camps` | Later camps |
| `homes` | What people built: where each stands, which way it faces and which plan in `buildings.js` it uses |
| `seats` | Later benches, each with its view |
| `ledges`, `spanner`, `splitRock` | Ways up and down a gorge wall, the broken trunk over a stream, and the split boulder |
| `pier`, `keepsake` | The dock, and the tin box under its stone |
| `faint` | Trails nobody keeps up. They walk as easily but are not drawn |

[Terrain](js/terrain.js) has the geometry these use. [Basin](js/landforms.js) composes them into one height grid that rendering, physics and planting all read. [Cliffs](js/cliffs.js) stands rock along every line Ada cannot cross. [Features](js/features.js) builds everything that stands on it, taking heights from the ground, a trail or the water. [MountainWorld](js/world.js) paints and plants.

Woodland 2 adds to these:

- [Ravine](js/ravine.js) and [Old forest](js/old-forest.js): the hidden way round, and the giant trees. A tree that won't fit under a view is left out, never shrunk.
- [Buildings](js/buildings.js): every wall is made with its openings, so a doorway that can be seen can be walked through. Walls are also what the camera stops at.
- [Solids](js/solids.js): whatever is built with `box`, `round`, `bar`, `limb` or `boulder` stops Ada, from the shape it is drawn with. Something she should pass through says so with `solid: false`.
- [Faces](js/faces.js): no two boxes or rounds in a building share a plane, so nothing flickers. The smaller one stands a hair proud.
- [Lake](js/lake.js): the reflection, ripples, dock and rowboat. Landings come from the shore, and Ada can board from as far as she can step out.
- [Finds](js/finds.js): everything there is to read, and the box. Photographs are taken of the real landscape from a fixed spot, so they always match it.
- [Hidden](js/hidden.js): leaves out whatever the land stands in front of, and whatever is only a few pixels across. Nothing within 120 m is ever left out.

### How it is drawn

Everything is painted in code. There are no image files, so the game still opens straight from disk.

- [Paint](js/paint.js) holds the inks, the brush edge, one low sun and the layered air. Every natural surface uses it, which is what keeps the country looking like one picture. Shadows are cast once, when the level stands.
- [Horizon](js/horizon.js) makes the land past the edge of the ground. Ranges are raised where the plan wants them and rivers then cut them down, so ridges and valleys drain the way real ones do. It also paints the sky.
- [Flora](js/flora.js) builds the trees from layered boughs. Trees in the level are always solid and those past its edge are always flat cards. No tree ever changes from one to the other, so none can pop.
- [Strata](js/strata.js) wears steep ground into beds and ledges. It only ever cuts back behind the ground that physics uses, and never where anyone can stand.

Each area has one ground colour and one main plant. `planting` in the landscape data places the few things meant to stand out: aspen groves, lone trees and drifts of flowers. Small growth keeps to the trail's edge and the foot of the rock. Leave the ground between empty. `vistas` in the landscape data are lines that only trees keep clear. On a machine that cannot keep up, the game lowers its resolution before its frame rate.

[Journal](js/journal.js) holds the words on each page and where it is met, taken from the plan. [Sketches](js/sketches.js) are the drawings, made with the pencil in [Sketch](js/sketch.js). A new landmark needs a page, a place, a drawing and a note on the map.

[Journal map](js/journal-map.js) is the map the journal opens on. It is authored by hand and takes its positions from the plan. `stretches` are lengths of trail and water, each drawn once Ada has been at both its ends. `landmarks` are small drawings that come with a page. `notes` say where each page is written on the map, and several can share a place. A red star marks a page she hasn't looked at since something went on it. It never marks where she is or where to go.

Woodland 1's forest is chosen on its own ground before anything is joined to it, so country added beyond never moves its trees. The summit's height comes from its angle over Hemlock Point, and its snow, woods and haze from its size there, so it can be moved without changing that view.

Change the geography first, then check `views`, then adjust trails and obstacles.

Never author a footbridge. Route a trail across deep water and the engine adds one, sized to the banks, with the ground at each end shaped to meet the deck. Across shallow water the trail is graded down to a ford. Checks fail if a trail needs a jump anywhere except at a planned obstacle.

Never set the width of a leap or the height of a bluff. The engine takes both from Ada's jumps (`Moves` in [Terrain](js/terrain.js)), grades the far side of a leap to a beach, and gives the face of a bluff no footing. Checks fail if normal jumps find a way round a leap nearby, or if a long jump falls short of it.

The gorge the rope bridge crosses is a fall along its whole length: dropping 8 m below her last bank returns Ada to it. Never author a retry zone. Walking in from the creek is allowed.

Running water is a hazard and returns Ada to her last bank or stone. Deep standing water returns her to camp. Mark a shallow wetland with `marsh: true` to allow wading at 55% speed. The shallow waterfall pool also permits wading.

## Checks

`bash scripts/validate-level.sh` runs the real level and movement code without a renderer ([headless.js](scripts/headless.js)). It walks Woodland 1's three routes and the cave, every Woodland 2 trail from Hemlock Trailhead to the canyon and the way to the old station, at 30, 60 and 120 Hz, and checks sightlines through ground and trees, benches, the map and local retries. Sightlines include what must stay hidden, and the country past the edge. It also walks to every document, and rows to the island from all sides to make sure Ada can land, reach the box and get back. Add `verbose` to print how much of each view is clear.

[Playtest mode](PLAYTEST.md) drives the game in a browser. Look at it as well: the checks cannot tell whether a place feels natural.

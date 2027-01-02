# Woodland 2: design and implementation plan

Built. The sections from "Settled" on are the plan as approved. This part says what stands now.

![Woodland 2 from above](map.png)

The map is the finished level seen from above, turned like the sketch: the way in at the top and the canyon at the bottom. Dotted lines are the unmarked way to the forgotten station. In the game's coordinates the cabins are at +X and the lake at -X.

## What changed from the plan

- **Cinder Ridge is a crag.** It runs the width of the country between the two valleys, and the only way over is the notch behind the campsite. `node scripts/validate-level.js gate` checks that nothing gets past the camp unnoticed. Any camp marked `gate` is checked.
- **Mirrored.** The plan first had the cabins and lake on the wrong sides. The level was flipped to match the sketch. [geography.json](geography.json) is the first model, from before that, and nothing reads it.
- **Everything loads up front.** Building in slices while Ada walks was not needed. Loading takes about 2 s where it took 0.7 s.
- **No tree changes between solid and flat near Ada.** Far neighbourhoods of trees are pictures, and the land hides the rest ([hidden.js](../../js/hidden.js)).
- **The photographs** are the landscape itself, printed in old tones. Figures are the game's own people.
- **The district map** is an extra on the office wall, drawn from the ground.
- **The station** is one long building with a tool shed, not an L.

## Settled

- **The cave map** now shows an X on an island in a lake, beside a bent pine. Done.
- **No traverse hook.** The ravine uses only moves Ada already has.
- **One continuous world.** The trail runs on from Cinder Ridge. No loading screen and no travel prompt.
- **The loose stroke on the sketch** is not a path.
- **Power line** comes in from the upper right, and can move if the forest needs it to.
- **Deep water** returns Ada to her last safe place. If she left the boat, that is the boat.

- **The snowy summit** has moved back to make room for the canyon. Its height is set by its original angle over Hemlock Point, so it stays as prominent there. From Cinder Ridge it is a little smaller, and the crag that hid its foot is gone.

## 1. Geography

Woodland 2 covers 570 × 740 m, about twice the ground of Woodland 1. It begins just past the Cinder Ridge tent, where the closing crag is today.

- **The pass (46 m).** An easy 12 m climb from camp, matching "beyond pass" on the cave map. It keeps the two valleys out of sight of each other.
- **Camp shoulder (60 m).** High ground beside the first trail. It hides the lake from camp.
- **West valley (23 m).** Below the cabins, and open to the overlook.
- **Station bench (42 m).** A level shelf on the edge of the basin, facing the lake and the canyon rim.
- **Old forest basin (13–28 m).** Falls to the lake. It is the country seen from both the station and the overlook.
- **Stone ridge and ravine.** A rocky ridge with a ravine 25–30 m deep behind it, draining to the lake.
- **Lake (2 m).** It leaves by falls at its far corner, down to the canyon.
- **South shoulder (81–92 m).** Stands behind the overlook and hides the canyon.
- **Canyon rim (60 m).** The ground drops 80 m beyond it.

![Elevation profile](profile.png)

## 2. Sightlines

Measured at 2.4 m above the ground, which is how Woodland 1's checks model the camera. This is **bare ground only**. Trees, buildings and the country past the level's edge are not in the model yet.

| Must be seen | Target visible |
| --- | --- |
| Overlook to cabins | 100% |
| Overlook to lake / island | 95% / 100% |
| Station to lake / island | 86% / 100% |
| Station to canyon camp | 100% |
| Canyon lip to the canyon | 90% |

| Must be hidden | Most seen from any point |
| --- | --- |
| Lake from Cinder Ridge and the whole first trail | 0% |
| Lake, forgotten station and canyon from Hemlock Point, the radio tower and the rope bridge | 0% |
| Forgotten station from every trail, overlook, shore and the split rock | 0% |
| Canyon from every trail, the overlook, the station and the ending camp | 0% |

Each required view becomes a `views` entry, which keeps ground and trees below it. The cabins are 310 m from the overlook, so they need help to read: a clearing, coloured roofs and a thread of chimney smoke.

**A view back.** Woodland 1's radio tower clears the ground from both the pass and the scenic overlook, 700 m off. I'd keep it open, so Ada can see how far she has come.

The canyon stays hidden even from the ending camp. A short path climbs from the camp between two rises, and the canyon opens at the end of it.

## 3. Trails

| Trail | Length | Character |
| --- | --- | --- |
| Cinder Ridge to lake fork | 368 m | Over the pass, then a gentle descent among the biggest trees |
| Lake fork to station | 147 m | Easy climb, passing under the power line |
| Station to overlook | 322 m | The long climb, 30 m up with switchbacks |
| Overlook to canyon camp | 225 m | Down round the shoulder, thinning trees, more rock |
| Cabins spur | 109 m each way | Nearly level |
| Lake spur | 252 m each way | Winding descent to the water |

The main hike is 1,060 m. Woodland 1's two main routes are 870 m and 682 m, so the whole walk from Hemlock Trailhead is now close to 2 km.

Trails are at most 26% steep and never need a jump except at a marked obstacle. The main hike gets five or six: fallen trunks to hop or duck, and one washed-out corner on the climb. The way over the pass, the lake spur and the last stretch to the overlook stay quiet.

Signs stand at the two junctions in your sketch. I'd add two small ones, at the station and the dock. Nothing points to the old trail.

## 4. The old forest

- **Giants:** new tree models 45–65 m tall with trunks 3–5 m across. Woodland 1's are 17–26 m. About 120 stand close to the trails, with solid trunks and root flares.
- **Roots and logs:** roots Ada can walk over, and moss-covered fallen trunks as tall as she is. A few can be walked along.
- **Below them:** mid-height hemlock, saplings in the gaps, ferns and moss. Clear ground between groups keeps the trail readable.
- **Where they fit:** giants can line the full length of the lower trails. They fit beside just over half of the two upper trails, because of the views. That suits the thinning you asked for.

Trees that don't fit under a view are left out. Woodland 1 shrinks them, which would make toy giants.

## 5. Split rock and the forgotten station

**The landmark** is a house-sized boulder split in two, with an ancient cedar standing over the gap and its roots down both sides. It stands 25 m above a bend in the lake trail. It is the only cedar of that shape in the level.

**The photograph** shows a trail crew standing in the gap, with the trail running *through* it. Today the gap is choked with fern and deadfall and looks like a dead end. The photo is what tells you it's a way through. Anyone who pushes in without it gets the same route.

**The photo will be a picture of the real place.** The game renders it from a fixed spot on the lake trail, with the gap cleared, younger trees and figures added, then prints it in faded tones. It can't drift from the landscape when something moves.

**The route, without the hook:**

1. Through the gap and along the overgrown bench. No signs, no clear tread.
2. A fallen trunk to slide under, then one to walk along. Both are easy to walk out of.
3. A washed-out gully 7.5 m wide. Ada's running jump reaches 6.6 m and her long jump 8.3 m, so it teaches the long jump over soft ground 2 m down.
4. Down the ravine wall by roots and ledges, with drops she can take.
5. Upstream through the narrow floor: wet boulders, a low slot to crouch through, the stream alongside.
6. Up on to a fallen giant that spans the stream. Its middle has gone, and crossing it takes a long jump from a short run.
7. Up the far wall, climbing ledge to ledge over the roots of a leaning cedar, to the station's hollow.
8. Out past the knoll to the lake, ending in a drop too high to climb back up. It rejoins by the dock.

The fallen giant is the hard part, and the last climb is the long part. Falling in the ravine lands Ada on ground she can walk out of, close to where she fell. The stream returns her to her last safe place, as streams do now.

## 6. Places and what is found there

**Cabins.** Four, no two alike: one in use, one shuttered, one with a caved porch, one reduced to its chimney and floor. Wood stacks, a washing line, height marks on a door frame, a swing.

**Ranger station.** An L-shaped main building Ada can walk through: front office, records room, bunk room. Also a porch, a tool shed, a fuel store and a yard with sawn logs and old sign blanks.

| Main station | Purpose |
| --- | --- |
| Crew photo on the porch | People |
| Photo of the lake before the dock | History, and a view to compare |
| **Photo: "Crew at the Split Rock, 1938"** | The landmark |
| Trail list, with "Upper Station trail: withdrawn 1952, bridge out" | Supports the photo without directions |
| Timber survey | History |
| Snow and rain ledger | Ordinary work |
| Note about a bear in the pantry | Ordinary life |

**Forgotten station.** One room and a lean-to, roof half down, moss on the sills.

| Forgotten station | Purpose |
| --- | --- |
| Logbook, last entries | The station closing |
| Photo of two rangers with crates | People |
| Weather sheets, "copy to the laboratory" | First reference |
| Delivery slip: "Four crates for the laboratory. Hold here until the upper road is clear." | Second reference |

Nothing says what the laboratory does, and no one is alarmed by it.

**Island.** The box is under a flat stone among the roots of a bent pine, on the side away from the landing. The redrawn map shows a bent tree by the X. Inside are five things, each inspected on its own:

- a family photo on the shore
- a letter to their future selves
- a child's drawing of the lake
- a blue glass marble
- a dated note, signed by three siblings

Draft of the note: *"August 9, 1974. Peter, Ruth and Annie buried this. Annie is six so she only dug a bit. We are coming back when we are old."*

The two chains share no names, dates or objects.

**People.** Draft parts, neither tied to a chain:

- **Tomas**, at the cabins, is replacing boards on his aunt's porch and losing to the damp.
- **Ines**, at the lake, comes for the quiet before the wind gets up. She mentions anyone can take the boat.

## 7. Lake and rowboat

- **Surface:** a mirrored view of the landscape, drawn at reduced resolution and only when the lake is in sight. From the distant overlooks it uses a cheaper version.
- **Ripples:** a small moving patch of simulated water around Ada and the boat. Oars, wake, wading and splashes all feed it. It settles in about eight seconds, and the rest of the lake stays flat.
- **Boat:** press E to board. Forward rows, left and right turn, and it glides to a stop. Press E near any gentle shore or the dock to step out.
- **Leaving the boat:** stepping into deep water splashes, ripples, and puts Ada back in the boat. It counts as her last safe place until she stands on land.
- **No stranding:** the boat is always on the same shore as Ada. If she returns to camp, it is back at the dock.

## 8. Journal

Woodland 2 gets its own map sheet, and the journal turns between the two. Photographs, papers and the box's contents each get a page, and photos open large enough to compare with the view. Pages appear only once found. Nothing marks a connection between two finds.

Whether Ada found the box is saved by item, ready for the later conversation.

## 9. One continuous world

The engine is built for one piece of ground with one of everything. It needs to hold a world made of joined regions.

| Area | Change |
| --- | --- |
| `landscape.js` | One data file per region, in shared coordinates |
| `landforms.js` | Each region keeps its own survey, and they blend across a 25 m strip north of camp. Woodland 1's ground stays as it is outside that strip. Many lakes, gorges and streams, not one of each |
| `cliffs.js` | The closing crag follows the outline of the whole world, and opens at the pass |
| `paint.js`, `world.js` | Ground colour, shadows and planting work region by region |
| `horizon.js` | The far country starts at the new edge. The mountain moves back and a canyon lies ahead |
| `flora.js` | Giant trees, and a lighter version of any tree far from Ada |
| `features.js`, `journal.js`, `journal-map.js`, `hikers.js` | Things, pages, map sheets and people listed by region |
| `main.js` | The boat as a safe place. Fall limits taken from the ground instead of fixed heights, because the canyon floor is below zero |

**How it loads without a screen.** The opening loading bar stays. All of the ground is shaped then: Woodland 1's takes 0.16 s in the checks, so twice as much more is affordable. Woodland 2's trees and buildings are built in small slices while Ada walks Woodland 1, nearest first. The pass hides the work. Continuing from a Woodland 2 camp builds that side first.

**A rule to bend.** Today no tree ever changes between solid and flat, so none can pop. Two regions of solid trees at once is too much to draw. I'd allow one soft change far from Ada, and check it by eye.

Following the correct-by-construction rule, these are derived and never typed in:

- long jump gaps and the one-way drop, from Ada's moves
- the photo, from the landscape
- boat landings, from the shoreline
- the dock, from the water level
- the join between regions, from both surveys

## 10. Build order

All nine steps are done.

1. **Make room for a second region.** Woodland 1 passes its checks, and its screenshots match.
2. **Bare geography.** Walk from Hemlock Trailhead to the canyon on plain ground, with block-in buildings. Check every sightline from the real camera, and the summit from Woodland 1.
3. **Trails and signs.** All routes pass the walking checks.
4. **Ravine.** The whole optional route, with plain shapes.
5. **Split rock, photo and both stations.**
6. **Lake, boat and island.**
7. **Old forest,** canyon country ahead, and the change in the last stretch.
8. **Documents, box, journal, people and sound.**
9. **Playtest and tune.**

## 11. Checks

Added to the validator, at 30, 60 and 120 Hz where movement is involved:

- a single walk from Hemlock Trailhead to the canyon camp, across the join, with no jump needed at the seam
- main hike, cabins spur and lake spur on foot, without finding anything
- the optional route without the photo, and the way out
- the way out cannot be climbed back up
- the gully and the broken trunk need a long jump, and have no easier way round
- required and forbidden sightlines, with trees, from many points
- row to the island from the dock and back, board and step out at each landing, step off into deep water and end up back in the boat, and never strand Ada
- every find has a page, a drawing or photo, and a note on the map
- saves from before this change still load

By eye, in the playtest browser: whether the trail reads, photo against place, the lake at rest and after rowing, the canyon reveal, and whether the forest feels old.

**Performance.** I'll record Woodland 1's load time, draw calls and frame time in step 1 and compare after each step. I'll also check that building Woodland 2 in the background causes no stutter.

## 12. Risks

- **The continuous world** is the largest piece of work, and every frame now has more to draw. Step 1 is where it would show.
- **Reflections** draw the forest twice. If the cost is too high, distant trees and far views get simpler first.
- **Shadows** are one fixed picture of the whole level. Three times the ground means softer edges, so each region gets its own.
- **The distant canyon** is outside the terrain model. Hiding it from the overlook has to be checked again once it is drawn.
- **Trees can close views the ground leaves open.** Step 7 repeats every sightline check.

# Quiet Ascent · Alder Fork

Open [index.html](index.html) and choose **New Climb**. Three.js loads from a CDN. The first camp is Alder Fork. Look for smoke on Lantern Ridge. The mountain beyond it is out of reach in this slice.

Move with WASD, look with the mouse or arrow keys, hold Space to jump higher, and use E to sit. R returns to the last camp. Gamepad and touch controls are also available. The slice uses its own save slot.

## First playtest

Try it without a route guide. Where did you first leave the dirt? When the smoke disappeared, what drew you forward? After reaching the bluff, was there somewhere you still wanted to go?

The western trail climbs switchbacks to a suspension bridge with two missing sections. The eastern path reaches nine rock ledges. The central creek runs continuously between its banks, with split cedars and partly submerged granite outcrops. Look for opportunities to cross between approaches. Missed creek jumps return you to a recent landing. Falling through the bridge returns you to the approach.

[Playtest mode](PLAYTEST.md) supports deterministic input and position logging. Run `bash scripts/validate-level.sh` to exercise all three routes, local retries and the first cliff at 30, 60 and 120 Hz.

## Authoring

[Landscape data](js/landscape.js) holds the dirt traces, watercourse, granite and summit. [Basin](js/landforms.js) defines the terrain independently of the trails. Change the relief to change where Ada can walk. Change trail widths to adjust how much of the ground looks worn. Landforms places camps, props and landmarks before [MountainWorld](js/world.js) scatters vegetation.

The engine fills enclosed basins on the finished terrain mesh. Each water edge meets the terrain at the water level. If a submerged channel reaches the terrain perimeter or runs outside its bounds, the entire connected basin drains. To retain water, shape a continuous bank above the waterline. Bounds alone cannot hold water.

Rendering, wading and water hazards share the generated footprint. Use `world.getWaterLevel(x, z)` to anchor surface effects. Landing in water returns Ada to the last safe bank. Only waterways marked `marsh: true` allow wading. Sloping streams and shelves register their rendered triangles with `registerWaterSurface`. Vertical spray remains decorative.

## Walkable surfaces

The engine builds static platforms with `WorldBuilder.mountExtruded` or `mountSpan`. Place the walkable top at local Y = 0 and supply its world elevation as `topY`. The builder clips upward-facing top triangles against the rendered terrain and earlier caps at the same elevation. Terrain owns the contact area, then the first platform placed. Collision footprints and jump heights stay unchanged.

This happens once during construction. Raw scene meshes, decorative overlays, vertical walls and geometry moved after mounting are outside this guarantee.

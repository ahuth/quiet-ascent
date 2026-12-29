# Quiet Ascent

A continuous 3D climbing platformer set across a hidden forest grotto and an alpine mountain trail, linked by quiet campsites along the ascent.

![Quiet Ascent](screenshot.png)

## Design Principles

1. **Trail-Led Exploration** — A recognizable trail provides the primary route up the mountain, helping orient the player and point the way forward—even when it winds vertically, crosses a broken bridge, or becomes faint and harder to pick up. Curious players are still invited to venture off the main trail to explore, take in alternate views, and discover secrets.
2. **Curiosity over Urgency** — Players explore and climb at their own pace, driven by wonder and the desire to see what lies ahead rather than timers or pressure.
3. **No One-Way Doors** — Traversal is reversible. Players can always make their way back to earlier sections and campsites; no previous area becomes permanently inaccessible.
4. **Environmental Challenges** — Platforming emerges naturally from the geography, structures, and conditions of the mountain. Everything in the world should belong there and make physical sense in its setting—no arbitrary floating obstacles.
5. **Space to Breathe** — Uneventful walking, winding paths, campsites, and scenic overlooks are an intentional part of the journey, not filler.
6. **Depth over Novelty** — Mechanics are introduced gradually and given room to develop, breathe, and combine rather than rushing through a checklist of gimmicks.
7. **Challenge Without Stress** — Favor observation, spatial reasoning, and thoughtful navigation over twitch reflexes and time pressure.

## Authoring water

Declare creeks, rivers, marshes and pools with `LevelGraph.addWaterway`. Supply the channel points, water level, widths and bounds. Use `bedY` or `bedHeight` to carve a bed, or omit both for an existing depression. Set `wadeDepth` for shallow crossings.

The engine fills enclosed basins on the finished terrain mesh. Each water edge meets the terrain at the water level. If a submerged channel reaches the terrain perimeter or runs outside its bounds, the entire connected basin drains. To retain water, shape a continuous bank above the waterline. Bounds alone cannot hold water.

Rendering, wading and water hazards share the generated footprint. Use `world.getWaterLevel(x, z)` to anchor surface effects. Waterfall curtains and sloping ribbons are separate effects. Their receiving pools use the same basin system.

## Walkable surfaces

Build static platforms with `WorldBuilder.mountExtruded` or `mountSpan`. Place the walkable top at local Y = 0 and supply its world elevation as `topY`. The builder clips upward-facing top triangles against the rendered terrain and earlier caps at the same elevation. Terrain owns the contact area, then the first platform placed. Collision footprints and jump heights stay unchanged.

This happens once during construction. Raw scene meshes, decorative overlays, vertical walls and geometry moved after mounting are outside this guarantee.

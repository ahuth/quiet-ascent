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

## Authoring a landscape

Edit the feature descriptions in [js/landscape.js](js/landscape.js). This data works when opening the game directly from disk. The engine reads it in dependency order, so moving a rock earlier in the file cannot give it priority over a water channel.

| Feature | Author supplies | Engine supplies |
| --- | --- | --- |
| Trails | Waypoints, material and width | Terrain corridor and surface paint |
| Waterways | Polyline, banks and water level | Basin, shoreline, wading and hazard footprint |
| Two-tier cascades | Source path, lips, widths, arcs and receiving pool | Water sheets, middle connection, flow clearance, foam and mist |
| Decorative rocks | Position, dimensions and stone type | Ground contact when Y is null, geometry fitted around reserved spaces |
| Cave | Cross sections and shelf elevations | Trail, walls, roof, shelf spans and clear passage for scenery |
| Stepping stones, canyon shelves and boardwalks | Route, dimensions and elevations | Bedrock or supports, walkable caps and collision |
| Canyon plants | Horizontal position | Dry supporting surface and clearance |

For example, an entry in `rocks` can place a mossy boulder on the ground at X 12 and Z −282.

```js
[12, null, -282, 1.2, 0.8, 1.1, 'moss']
```

[Landforms](js/landforms.js) reserves the space occupied by the spring, waterfall sheets and cave spans before generating scenery. A decorative rock is reshaped to stay on one side of each reserved volume. If its centre is buried, it moves to a nearby clear face. Rigid placements whose declared envelopes intersect the flow are omitted before the builder creates meshes and colliders. This can leave a gap in a route. Foliage avoids the reserved columns.

These rules apply to the feature data and builder mounts. Bespoke scenery that engine code adds directly to Three.js and meshes moved after construction are outside this contract.

## Authoring water

Declare creeks and rivers in `waterways`. The engine passes these and custom marsh beds to `LevelGraph.addWaterway`. Supply the channel points, water level, widths and bounds. Use `bedY` or `bedHeight` to carve a bed, or omit both for an existing depression. Set `wadeDepth` for shallow crossings.

The engine fills enclosed basins on the finished terrain mesh. Each water edge meets the terrain at the water level. If a submerged channel reaches the terrain perimeter or runs outside its bounds, the entire connected basin drains. To retain water, shape a continuous bank above the waterline. Bounds alone cannot hold water.

Rendering, wading and water hazards share the generated footprint. Use `world.getWaterLevel(x, z)` to anchor surface effects. Waterfall curtains and sloping ribbons are separate effects. Their receiving pools use the same basin system.

## Walkable surfaces

The engine builds static platforms with `WorldBuilder.mountExtruded` or `mountSpan`. Place the walkable top at local Y = 0 and supply its world elevation as `topY`. The builder clips upward-facing top triangles against the rendered terrain and earlier caps at the same elevation. Terrain owns the contact area, then the first platform placed. Collision footprints and jump heights stay unchanged.

This happens once during construction. Raw scene meshes, decorative overlays, vertical walls and geometry moved after mounting are outside this guarantee.

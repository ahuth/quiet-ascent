# Quiet Ascent

A chill, exploration-focused, 3D platformer.

![Hemlock Point overlook](docs/overlook.png)

## Development checks

Use Node 24 or newer. Run `npm run types` and `npm test` for routine changes.
The first command checks the full project and applies strict mode to the modules
in `tsconfig.strict.json`. The fast tests use small fixtures without building the mountain.

For terrain or physics changes, `npm run validate:rock` compares footing and camera
contact with rendered rock triangles. For level design, `npm run diagnose` builds
one headless world and runs all three diagnostics once. Select individual reports
with `npm run diagnose -- routes`, `npm run diagnose -- leap` or
`npm run diagnose -- ridge`. Append `verbose` for route statistics and sightlines.
The route report includes placement, traversal, discovery and recovery checks.
The leap and ridge reports search for unintended shortcuts.

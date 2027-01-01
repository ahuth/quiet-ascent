# Quiet Ascent — Agent Playtest Mode

Quiet Ascent includes a browser-native playtest harness designed for AI agents driving the game through a browser automation tool (Playwright, DevTools, preview browser, etc.) without needing real-time reflexes or a separate CLI.

## Enabling Playtest Mode

Open the game with `?playtest=true`:

```text
index.html?playtest=true
```

Optional on-screen debug HUD (coordinates, velocity, state flags, and a 1m ASCII ledge radar rendered right into screenshots):

```text
index.html?playtest=true&hud=true
```

When `?playtest=true` is active:
- The simulation is **paused between actions** (no `requestAnimationFrame` loop).
- Time advances only in deterministic **fixed `1/60s` physics ticks** via `window.playtest`.
- Real keyboard, mouse, and gamepad events are ignored; all input flows through the game's normal `InputManager`, physics, collision, and gameplay systems.
- Normal gameplay (without `?playtest=true`) is completely unaffected.

---

## Playtest Console

Open `index.html?playtest=true&console=true` to play without DevTools. The console opens automatically. Enter one command per line using space-separated JSON arguments, then press Enter or click Execute.

```text
help
help controls
observe
scanTerrain {"radius":4}
step {"moveZ":-1} 30
stepUntil {"moveZ":-1,"jump":true} {"stopOn":["landed","clambered"]}
```

Use `help <command>` for an example, or try `help events`, `help tips`, and `help examples`. Movement commands print a summary. Use `observe` for the full snapshot. Up and Down recall commands. Use `clear` to clear the output. Toggle the console with the backtick/tilde key or the on-screen button to inspect the paused frame.

## Virtual Controller Input Schema

Every stepping method accepts a plain `input` object (all fields optional, defaulting to `0` / `false`):

| Field | Type | Range / Meaning |
| --- | --- | --- |
| `moveX` | number | `-1` (strafe left) to `+1` (strafe right), relative to camera |
| `moveZ` | number | `-1` (forward) to `+1` (backward), relative to camera |
| `lookX` | number | `-1` (turn camera left) to `+1` (turn camera right) at gamepad rate (`2.6 rad/s`) |
| `lookY` | number | `-1` (pitch up) to `+1` (pitch down) at gamepad rate (`2.13 rad/s`) |
| `lookDeltaX` | number | Direct camera yaw delta in radians, consumed on the first tick (`+` turns right) |
| `lookDeltaY` | number | Direct camera pitch delta in radians, consumed on the first tick (`+` tilts down) |
| `hook` | boolean | Hold on approach to a brass ring, release on the upswing. Check `player.hasHook` and `player.swinging`. |
| `jump` | boolean | Hold Jump (rising edge on tick 1; holding gives full jump height) |
| `crouch` | boolean | Hold Crouch / Slide (while running) |
| `interact` | boolean | Press Interact (read letter, inspect trail map, close modal) |
| `respawn` | boolean | Press Return to Camp (`R`) |
| `cancel` | boolean | Press Cancel (`Esc` — close modal) |
| `help` | boolean | Toggle controls help modal |
| `mute` | boolean | Toggle sound mute |
| `journal` | boolean | Open or close Ada's journal (`J`). On its map, `moveX` and `moveZ` pick a note and `interact` opens it. On a page, `moveX` turns pages and `interact` or `cancel` goes back to the map |
| `preserveEdges` | boolean | Optional; if `true`, button held states carry into the next `step()` call instead of releasing between calls |

> **Moveset tips:**
> - **Standard Jump**: `jump: true` (hold for ~15–20 ticks for full arc; release early for a short hop).
> - **Slide**: run forward (`moveZ: -1`) until speed `>= 4.2`, then press `crouch: true`.
> - **Long Jump**: press `jump: true` while sliding or crouching at speed. Use `stepSequence()` for reliable combos.
> - **Ledge Clamber**: triggers automatically when reaching a platform rim slightly below its top surface while moving toward it.

---

## `window.playtest` API Reference

### `playtest.step(input = {}, ticks = 1)`
Advances the simulation by `ticks` fixed `1/60s` steps (max `3600`), renders once at the end, releases virtual inputs (unless `input.preserveEdges` is `true`), and returns:

```js
{
  ticksAdvanced, // number of ticks executed
  tickCount,     // cumulative ticks since load/reset
  elapsedTime,   // simulated seconds
  events,        // array of transitions that occurred (see Events below)
  state          // same object returned by observe()
}
```

### `playtest.stepUntil(input = {}, options = {})`
Holds `input` until a notable event occurs or `maxTicks` is reached. Great for avoiding micro-stepping jumps, runs, or respawns.

```js
playtest.stepUntil(
  { moveZ: -1, jump: true },
  {
    maxTicks: 120,
    minTicks: 1,
    stopOn: ['airborne', 'landed', 'clambered', 'campsiteReached', 'respawned', 'interactPromptShown', 'modalOpened']
  }
)
```

Returns `{ stoppedReason, ticksAdvanced, tickCount, elapsedTime, events, state }`.
- `'airborne'` fires only when Ada steps off a ledge *without* jumping (`vy <= 0.5`), so it guards walks without interrupting intentional jumps (which emit `'jumped'`).
- `stopOn` also supports `'stopped'` (grounded with horizontal speed `< 0.05`).

### `playtest.stepSequence(segments)`
Executes an array of `{ input, ticks }` segments back-to-back **without** releasing buttons between segments, then renders once at the end. Ideal for multi-step moves like Slide → Long Jump:

```js
playtest.stepSequence([
  { input: { moveZ: -1 }, ticks: 25 },
  { input: { moveZ: -1, crouch: true }, ticks: 5 },
  { input: { moveZ: -1, crouch: true, jump: true }, ticks: 45 },
])
```

### `playtest.observe(options = {})`
Returns a compact structured snapshot without advancing time:
- `tick`, `elapsedTime`
- `player`: `pos`, `vel`, `speed`, `yaw`, `grounded`, `surface`, `crouching`, `sliding`, `longJumping`, `clambering`, `respawning`, `headroom`
- `camera`: `pos`, `yaw`, `pitch`, `fov`, `forward` (`[fx, fz]`), `right` (`[rx, rz]`)
- `camp`: `currentId`, `currentName`, `highestId`, `visitedCount`, `totalCamps`
- `ui`: `modal` (`null | 'note' | 'map' | 'help' | 'journal'`), `modalContent`, `interactPrompt`
- `nearby`: `interactables`, `campsites`, `platforms` (sorted by distance, each with `pos`, `dist`, `dy`, and `bearingDeg` relative to camera forward where `0°` = straight ahead, `+90°` = right, `-90°` = left; platforms also include `size`, `rotationY`, and `edgeDist`, the signed horizontal distance in meters from Ada to the nearest platform rim—negative when standing on it)

> **Camera sign convention:** `bearingDeg` and `lookDeltaX` both use `+ = right`, so `lookDeltaX: bearingDeg * Math.PI / 180` turns the camera directly toward a target. (`camera.yaw` uses Three.js's right-handed `+ = left` convention.)

Pass `{ nearbyRadius: 24 }` to adjust the search radius (default `18`).

### `playtest.scanTerrain(options = {})`
Samples walkable surfaces, water, and walls around Ada and returns both a structured 2D `rows` array and a compact top-down `ascii` map (forward at the top, right on the right):

```js
const scan = playtest.scanTerrain({ radius: 8, step: 1.0, frame: 'camera' });
console.log(scan.ascii);
```

- `radius`: grid half-width in cells (default `8`, max `20`)
- `step`: meters per cell (default `1.0`)
- `frame`: `'camera'` (default; top of map = `moveZ: -1`) or `'world'` (top of map = `-Z`)
- **Legend**: `@` player, `.` level ground, `+` step-up (`+0.45..+2.2m`), `^` high (`>+2.2m`), `-` drop (`-2.5..-0.55m`), `v` cliff (`<-2.5m`), `~` hazardous water, `=` crouchable overhang (slide/crouch under), `#` solid wall/obstacle, `' '` void/chasm.

### `playtest.getDiagnostics()`
Returns detailed internal state for debugging: physics timers (`coyoteTimer`, `jumpBufferTimer`, `crouchGraceTimer`, `slideTimer`, `respawnTimer`), `clamberState`, full lists of all `campsites` and `interactables`, spatial grid counts, and WebGL renderer draw calls/triangles.

### `playtest.reset(campIndex = 0)`
Resets immediately to Base Camp (`0`, full reset including visited camps, knowledge & tick counter) or jumps directly to campsite `campIndex` (`1..N`), renders, and returns `observe()`.

### `playtest.setCamera(yaw, pitch)`
Sets `camYaw` and `camPitch` directly (useful for framing screenshots or inspecting geometry), renders, and returns `observe()`. For normal playtesting, prefer `lookX`/`lookY` or `lookDeltaX`/`lookDeltaY` inside `step()`.

### `playtest.screenshot(type = 'image/jpeg', quality = 0.85)`
Renders the current frame and returns a canvas data URL (`canvas.toDataURL(type, quality)`). Note: your browser tool's viewport screenshot captures both the WebGL canvas and the HTML HUD/modals.

---

## Transition Events

Returned in `events` by `step()`, `stepUntil()`, and `stepSequence()`:

`jumped`, `airborne`, `landed`, `clamberStarted`, `clambered`, `campsiteReached`, `respawnStarted`, `respawned`, `modalOpened`, `modalClosed`, `interactPromptShown`

---

## Recommended Agent Loop

1. Open `index.html?playtest=true` (add `&hud=true` if you want telemetry baked into screenshots).
2. Call `playtest.observe()` and `playtest.scanTerrain()` to orient yourself, plus take a screenshot when evaluating visuals or framing.
3. Align camera toward your target (`lookDeltaX` using `bearingDeg * Math.PI / 180`), then move with `playtest.step()` or `playtest.stepUntil()`.
4. Use `playtest.reset(campIndex)` to rapidly re-test a specific area after code edits.

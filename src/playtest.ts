// Agent-accessible Playtesting Harness (enabled via ?playtest=true, optional overlay via &hud=true)
// Exposes window.playtest with fixed-tick stepping, virtual controller inputs, structured perception,
// local terrain scanning, diagnostics, reset/checkpoint jumping, and canvas screenshots.
function createPlaytestModule() {

  const FIXED_DT = 1 / 60;
  const MAX_TICKS_PER_CALL = 3600; // 60 simulated seconds safety cap

  const DEFAULT_STOP_ON = [
    'airborne',
    'landed',
    'clambered',
    'campsiteReached',
    'respawned',
    'interactPromptShown',
    'modalOpened',
  ];

  function r2(n: number) {
    return Math.round(n * 100) / 100;
  }

  function r3(n: number) {
    return Math.round(n * 1000) / 1000;
  }

  function normalizeAngleDeg(rad: number) {
    let deg = (rad * 180) / Math.PI;
    while (deg > 180) deg -= 360;
    while (deg < -180) deg += 360;
    return Math.round(deg * 10) / 10;
  }

  interface PlaytestVirtualInput {
    moveX?: number;
    moveZ?: number;
    lookX?: number;
    lookY?: number;
    jump?: boolean;
    jumpPressed?: boolean;
    longJump?: boolean;
    crouch?: boolean;
    crouchPressed?: boolean;
    interact?: boolean;
    cancel?: boolean;
    respawn?: boolean;
    journal?: boolean;
    help?: boolean;
    mute?: boolean;
    mapStep?: number;
    preserveEdges?: boolean;
  }

  interface PlaytestSegment {
    ticks?: number;
    input?: PlaytestVirtualInput;
  }

  interface PlaytestStepUntilOptions {
    maxTicks?: number;
    minTicks?: number;
    stopOn?: string[];
    preserveEdges?: boolean;
  }

  interface PlaytestObserveOptions {
    nearbyRadius?: number;
  }

  interface PlaytestScanOptions {
    radius?: number;
    step?: number;
    frame?: 'camera' | 'world';
  }

  interface PlaytestTransitionSnapshot {
    grounded: boolean;
    clambering: boolean;
    campId: number;
    respawning: boolean;
    modal: 'note' | 'map' | 'help' | 'journal' | null;
    hasPrompt: boolean;
  }

  interface PlaytestInteractable {
    id?: string;
    type: string;
    promptText: string;
    read?: boolean;
    position: THREE.Vector3;
    radius: number;
  }

  interface PlaytestCampsite {
    id: number;
    name: string;
    visited?: boolean;
    pos: THREE.Vector3;
    spawnPos: THREE.Vector3;
  }

  type PlaytestPlatform =
    | { type: 'cylinder'; surface?: string; position: THREE.Vector3; topY: number; radius: number; rotationY?: number }
    | { type: 'box'; surface?: string; position: THREE.Vector3; topY: number; halfW: number; halfD: number; rotationY?: number; cut?: { start: number; end: number } };

  type PlaytestWall =
    | { type: 'cylinder'; cx: number; cz: number; radius: number; minY: number; maxY: number }
    | { type: 'box'; cx: number; cz: number; halfW: number; halfD: number; rotY: number; minY: number; maxY: number };

  interface PlaytestGame {
    grounded: boolean;
    clamberState: { timer: number; duration: number; endPos: THREE.Vector3 } | null;
    currentCamp: { id: number; name: string } | null;
    highestCampId: number;
    respawning: boolean;
    ui: {
      noteOpen: boolean;
      mapOpen: boolean;
      helpOpen: boolean;
      noteTitle: HTMLElement | null;
      noteBody: HTMLElement | null;
      noteSignature: HTMLElement | null;
    };
    journal: { open: boolean; read(): unknown };
    hasInteractPrompt: boolean;
    playerPos: THREE.Vector3;
    playerVel: THREE.Vector3;
    playerYaw: number;
    groundSurface: string;
    isCrouching: boolean;
    isSliding: boolean;
    isLongJumping: boolean;
    elapsedTime: number;
    camYaw: number;
    camPitch: number;
    currentFov: number;
    camera: THREE.PerspectiveCamera;
    scene: THREE.Scene;
    canvas: HTMLCanvasElement;
    renderer: THREE.WebGLRenderer;
    input: {
      setVirtualInput(input: PlaytestVirtualInput): void;
      resetVirtualInput(): void;
    };
    level: {
      interactables: PlaytestInteractable[];
      campsites: PlaytestCampsite[];
      platforms: PlaytestPlatform[];
    };
    world: {
      getHazardWaterLevel(x: number, z: number): number | null;
    };
    coyoteTimer: number;
    jumpBufferTimer: number;
    crouchGraceTimer: number;
    slideTimer: number;
    respawnTimer: number;
    allWallColliders: PlaytestWall[];
    _wallGrid: Map<number, PlaytestWall[]>;
    _platGrid: Map<number, PlaytestPlatform[]>;
    cameraOccluders: THREE.Mesh[];
    _step(dt: number, render?: boolean): void;
    _hasStandingHeadroom(): boolean;
    _getNearbyWalls(x: number, z: number): PlaytestWall[] | undefined;
    _findSurfaceBelow(x: number, y: number, z: number): number | null;
    resetToCamp(campIndex?: number): void;
    _forget(): void;
    renderCurrentFrame(): void;
  }

  class PlaytestController {
    game: PlaytestGame;
    active: boolean;
    tickRate: number;
    fixedDt: number;
    tickCount: number;
    hudEnabled: boolean;
    _hudEl: HTMLPreElement | null;

    constructor(game: PlaytestGame) {
      this.game = game;
      this.active = true;
      this.tickRate = 60;
      this.fixedDt = FIXED_DT;
      this.tickCount = 0;

      const params = new URLSearchParams(location.search);
      const hudParam = params.get('hud');
      this.hudEnabled = hudParam === 'true' || hudParam === '1';
      this._hudEl = null;

      if (this.hudEnabled) {
        this._initHud();
        this._updateHud();
      }
    }

    _initHud() {
      if (typeof document === 'undefined' || !document.body) return;
      const el = document.createElement('pre');
      el.id = 'playtest-hud';
      el.style.cssText =
        'position:fixed;top:10px;left:10px;z-index:9998;margin:0;padding:8px 10px;' +
        'background:rgba(12,16,22,0.78);color:#e6f1ff;font:11px/1.35 ui-monospace,SFMono-Regular,Menlo,monospace;' +
        'border:1px solid rgba(255,255,255,0.16);border-radius:6px;pointer-events:none;white-space:pre;';
      document.body.appendChild(el);
      this._hudEl = el;
    }

    _updateHud() {
      if (!this._hudEl) return;
      const obs = this.observe();
      const p = obs.player;
      const c = obs.camera;
      const flags = [];
      if (p.grounded) flags.push('GND');
      else flags.push('AIR');
      if (p.crouching) flags.push('CROUCH');
      if (p.sliding) flags.push('SLIDE');
      if (p.longJumping) flags.push('LJUMP');
      if (p.clambering) flags.push('CLAMB');
      if (p.respawning) flags.push('RESPAWN');

      const scan = this.scanTerrain({ radius: 4, step: 1.0, frame: 'camera' });
      const lines = [
        `PLAYTEST  tick=${obs.tick}  t=${obs.elapsedTime}s`,
        `POS  (${p.pos[0]}, ${p.pos[1]}, ${p.pos[2]})  VEL (${p.vel[0]}, ${p.vel[1]}, ${p.vel[2]})`,
        `STATE [${flags.join(' ')}]  surf=${p.surface}  camp=${obs.camp.currentId}:${obs.camp.currentName}`,
        `CAM  yaw=${c.yaw}  pitch=${c.pitch}  prompt=${obs.ui.interactPrompt ? obs.ui.interactPrompt.text : '-'}`,
        `RADAR (cam-fwd up, 1m):`,
        scan.ascii,
      ];
      this._hudEl.textContent = lines.join('\n');
    }

    _snapshotTransitions(): PlaytestTransitionSnapshot {
      const g = this.game;
      return {
        grounded: g.grounded,
        clambering: !!g.clamberState,
        campId: g.currentCamp ? g.currentCamp.id : 0,
        respawning: g.respawning,
        modal: g.ui.noteOpen ? 'note' : g.ui.mapOpen ? 'map' : g.ui.helpOpen ? 'help' : g.journal.open ? 'journal' : null,
        hasPrompt: g.hasInteractPrompt,
      };
    }

    _diffTransitions(before: PlaytestTransitionSnapshot, after: PlaytestTransitionSnapshot): string[] {
      const ev: string[] = [];
      if (before.grounded && !after.grounded) ev.push(this.game.playerVel.y > 0.5 ? 'jumped' : 'airborne');
      if (!before.grounded && after.grounded) ev.push('landed');
      if (!before.clambering && after.clambering) ev.push('clamberStarted');
      if (before.clambering && !after.clambering) ev.push('clambered');
      if (before.campId !== after.campId) ev.push('campsiteReached');
      if (!before.respawning && after.respawning) ev.push('respawnStarted');
      if (before.respawning && !after.respawning) ev.push('respawned');
      if (!before.modal && after.modal) ev.push('modalOpened');
      if (before.modal && !after.modal) ev.push('modalClosed');
      if (!before.hasPrompt && after.hasPrompt) ev.push('interactPromptShown');
      return ev;
    }

    _runOneTick(render: boolean): string[] {
      const before = this._snapshotTransitions();
      this.game._step(FIXED_DT, render);
      this.tickCount += 1;
      const after = this._snapshotTransitions();
      return this._diffTransitions(before, after);
    }

    step(input: PlaytestVirtualInput = {}, ticks = 1) {
      const count = Math.max(1, Math.min(MAX_TICKS_PER_CALL, Math.floor(ticks || 1)));
      this.game.input.setVirtualInput(input);

      const allEvents: string[] = [];
      for (let i = 0; i < count; i++) {
        const isLast = i === count - 1;
        const tickEvents = this._runOneTick(isLast);
        for (const e of tickEvents) {
          if (!allEvents.includes(e)) allEvents.push(e);
        }
      }

      if (!input || !input.preserveEdges) {
        this.game.input.resetVirtualInput();
      }
      // Guarantee canvas matches final state even if a modal closed on the final tick
      this.game.renderer.render(this.game.scene, this.game.camera);
      this._updateHud();

      return {
        ticksAdvanced: count,
        tickCount: this.tickCount,
        elapsedTime: r3(this.game.elapsedTime),
        events: allEvents,
        state: this.observe(),
      };
    }

    stepSequence(segments: PlaytestSegment[] = []) {
      if (!Array.isArray(segments) || segments.length === 0) {
        return {
          ticksAdvanced: 0,
          tickCount: this.tickCount,
          elapsedTime: r3(this.game.elapsedTime),
          events: [] as string[],
          state: this.observe(),
        };
      }

      let totalTicks = 0;
      const allEvents: string[] = [];

      for (let sIdx = 0; sIdx < segments.length; sIdx++) {
        const seg = segments[sIdx] || {};
        const count = Math.max(0, Math.min(MAX_TICKS_PER_CALL - totalTicks, Math.floor(seg.ticks || 0)));
        if (count === 0) continue;
        this.game.input.setVirtualInput(seg.input || {});
        for (let i = 0; i < count; i++) {
          const tickEvents = this._runOneTick(false);
          totalTicks += 1;
          for (const e of tickEvents) {
            if (!allEvents.includes(e)) allEvents.push(e);
          }
        }
        if (totalTicks >= MAX_TICKS_PER_CALL) break;
      }

      this.game.input.resetVirtualInput();
      this.game.renderer.render(this.game.scene, this.game.camera);
      this._updateHud();

      return {
        ticksAdvanced: totalTicks,
        tickCount: this.tickCount,
        elapsedTime: r3(this.game.elapsedTime),
        events: allEvents,
        state: this.observe(),
      };
    }

    stepUntil(input: PlaytestVirtualInput = {}, options: PlaytestStepUntilOptions = {}) {
      const maxTicks = Math.max(1, Math.min(MAX_TICKS_PER_CALL, Math.floor(options.maxTicks || 180)));
      const minTicks = Math.max(1, Math.floor(options.minTicks || 1));
      const stopOn = new Set(Array.isArray(options.stopOn) ? options.stopOn : DEFAULT_STOP_ON);

      this.game.input.setVirtualInput(input);

      const allEvents: string[] = [];
      let ticksAdvanced = 0;
      let stoppedReason = 'maxTicks';

      for (let i = 0; i < maxTicks; i++) {
        const tickEvents = this._runOneTick(false);
        ticksAdvanced += 1;

        for (const e of tickEvents) {
          if (!allEvents.includes(e)) allEvents.push(e);
        }

        if (ticksAdvanced >= minTicks) {
          const hit = tickEvents.find((e) => stopOn.has(e));
          if (hit) {
            stoppedReason = hit;
            break;
          }
          if (stopOn.has('stopped')) {
            const hSpd = Math.hypot(this.game.playerVel.x, this.game.playerVel.z);
            if (this.game.grounded && hSpd < 0.05) {
              stoppedReason = 'stopped';
              break;
            }
          }
        }
      }

      if (!options.preserveEdges) {
        this.game.input.resetVirtualInput();
      }
      this.game.renderer.render(this.game.scene, this.game.camera);
      this._updateHud();

      return {
        stoppedReason,
        ticksAdvanced,
        tickCount: this.tickCount,
        elapsedTime: r3(this.game.elapsedTime),
        events: allEvents,
        state: this.observe(),
      };
    }

    _relativeBearingDeg(dx: number, dz: number) {
      // Camera forward in XZ is (-sin(camYaw), -cos(camYaw)); right is (cos(camYaw), -sin(camYaw))
      const g = this.game;
      const fwdX = -Math.sin(g.camYaw);
      const fwdZ = -Math.cos(g.camYaw);
      const rightX = Math.cos(g.camYaw);
      const rightZ = -Math.sin(g.camYaw);
      const forwardDot = dx * fwdX + dz * fwdZ;
      const rightDot = dx * rightX + dz * rightZ;
      return normalizeAngleDeg(Math.atan2(rightDot, forwardDot));
    }

    observe(options: PlaytestObserveOptions = {}) {
      const g = this.game;
      const nearbyRadius = typeof options.nearbyRadius === 'number' ? options.nearbyRadius : 18;
      const p = g.playerPos;
      const v = g.playerVel;

      // Active interactable prompt details
      let activePrompt = null;
      if (g.hasInteractPrompt) {
        let best = null;
        let bestDist = Infinity;
        for (const item of g.level.interactables) {
          const d = p.distanceTo(item.position);
          if (d < item.radius && d < bestDist) {
            bestDist = d;
            best = item;
          }
        }
        if (best) {
          activePrompt = {
            id: best.id,
            type: best.type,
            text: best.promptText,
            distance: r2(bestDist),
          };
        }
      }

      const modal = g.ui.noteOpen ? 'note' : g.ui.mapOpen ? 'map' : g.ui.helpOpen ? 'help' : g.journal.open ? 'journal' : null;
      let modalContent = null;
      if (modal === 'note') {
        modalContent = {
          title: g.ui.noteTitle ? g.ui.noteTitle.textContent : '',
          body: g.ui.noteBody ? g.ui.noteBody.textContent : '',
          signature: g.ui.noteSignature ? g.ui.noteSignature.textContent : '',
        };
      }

      if (modal === 'journal') modalContent = { pages: g.journal.read() };

      // Nearby interactables
      const nearbyInteractables = [];
      for (const it of g.level.interactables) {
        const dx = it.position.x - p.x;
        const dy = it.position.y - p.y;
        const dz = it.position.z - p.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist <= nearbyRadius) {
          nearbyInteractables.push({
            id: it.id,
            type: it.type,
            promptText: it.promptText,
            read: !!it.read,
            pos: [r2(it.position.x), r2(it.position.y), r2(it.position.z)],
            dist: r2(dist),
            bearingDeg: this._relativeBearingDeg(dx, dz),
          });
        }
      }
      nearbyInteractables.sort((a, b) => a.dist - b.dist);

      // Nearby campsites
      const nearbyCampsites = [];
      for (const c of g.level.campsites) {
        const dx = c.pos.x - p.x;
        const dy = c.pos.y - p.y;
        const dz = c.pos.z - p.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist <= nearbyRadius * 2) {
          nearbyCampsites.push({
            id: c.id,
            name: c.name,
            visited: !!c.visited,
            pos: [r2(c.pos.x), r2(c.pos.y), r2(c.pos.z)],
            dist: r2(dist),
            dy: r2(dy),
            bearingDeg: this._relativeBearingDeg(dx, dz),
          });
        }
      }
      nearbyCampsites.sort((a, b) => a.dist - b.dist);

      // Nearby platforms (capped to 12 closest so output stays compact)
      const nearbyPlatforms = [];
      for (const plat of g.level.platforms) {
        const dx = plat.position.x - p.x;
        const dy = plat.topY - p.y;
        const dz = plat.position.z - p.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist <= nearbyRadius) {
          nearbyPlatforms.push({
            type: plat.type,
            surface: plat.surface,
            pos: [r2(plat.position.x), r2(plat.topY), r2(plat.position.z)],
            size: plat.type === 'cylinder' ? [r2(plat.radius * 2), r2(plat.radius * 2)] : [r2(plat.halfW * 2), r2(plat.halfD * 2)],
            rotationY: r3(plat.rotationY || 0),
            edgeDist: r2(this._platformEdgeDist(plat, p.x, p.z)),
            dist: r2(dist),
            dy: r2(dy),
            bearingDeg: this._relativeBearingDeg(dx, dz),
          });
        }
      }
      nearbyPlatforms.sort((a, b) => a.dist - b.dist);

      const fwdX = -Math.sin(g.camYaw);
      const fwdZ = -Math.cos(g.camYaw);
      const rightX = Math.cos(g.camYaw);
      const rightZ = -Math.sin(g.camYaw);

      return {
        tick: this.tickCount,
        elapsedTime: r3(g.elapsedTime),
        player: {
          pos: [r2(p.x), r2(p.y), r2(p.z)],
          vel: [r2(v.x), r2(v.y), r2(v.z)],
          speed: r2(Math.hypot(v.x, v.z)),
          yaw: r3(g.playerYaw),
          grounded: g.grounded,
          surface: g.groundSurface,
          crouching: g.isCrouching,
          sliding: g.isSliding,
          longJumping: g.isLongJumping,
          clambering: !!g.clamberState,
          respawning: g.respawning,
          headroom: g._hasStandingHeadroom(),
        },
        camera: {
          pos: [r2(g.camera.position.x), r2(g.camera.position.y), r2(g.camera.position.z)],
          yaw: r3(g.camYaw),
          pitch: r3(g.camPitch),
          fov: r2(g.currentFov),
          forward: [r3(fwdX), r3(fwdZ)],
          right: [r3(rightX), r3(rightZ)],
        },
        camp: {
          currentId: g.currentCamp ? g.currentCamp.id : 0,
          currentName: g.currentCamp ? g.currentCamp.name : '',
          highestId: g.highestCampId,
          visitedCount: g.level.campsites.filter((c) => c.visited).length,
          totalCamps: g.level.campsites.length,
        },
        ui: {
          modal,
          modalContent,
          interactPrompt: activePrompt,
        },
        nearby: {
          interactables: nearbyInteractables,
          campsites: nearbyCampsites,
          platforms: nearbyPlatforms.slice(0, 12),
        },
      };
    }

    _platformEdgeDist(plat: PlaytestPlatform, x: number, z: number) {
      const dx = x - plat.position.x;
      const dz = z - plat.position.z;
      if (plat.type === 'cylinder') {
        return Math.hypot(dx, dz) - plat.radius;
      }
      const rot = plat.rotationY || 0;
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const ox = Math.abs(lx) - plat.halfW;
      const P = window.QuietAscent.Placement;
      const oz = Math.max(P.minDeckZ(plat, lx) - lz, lz - P.maxDeckZ(plat, lx));
      if (ox > 0 || oz > 0) {
        return Math.hypot(Math.max(0, ox), Math.max(0, oz));
      }
      return Math.max(ox, oz); // negative inside footprint
    }

    _isWallAt(x: number, y: number, z: number, maxH = 1.25) {
      const g = this.game;
      const pR = 0.3;
      const pyMin = y + 0.15;
      const pyMax = y + maxH;
      const nearbyWalls = g._getNearbyWalls(x, z);
      if (nearbyWalls) {
        for (const w of nearbyWalls) {
          if (pyMax < w.minY || pyMin > w.maxY) continue;
          if (w.type === 'cylinder') {
            if (Math.hypot(x - w.cx, z - w.cz) < w.radius + pR) return true;
          } else if (w.type === 'box') {
            const dx = x - w.cx;
            const dz = z - w.cz;
            const cos = Math.cos(w.rotY);
            const sin = Math.sin(w.rotY);
            const lx = dx * cos - dz * sin;
            const lz = dx * sin + dz * cos;
            if (Math.abs(lx) < w.halfW + pR && Math.abs(lz) < w.halfD + pR) return true;
          }
        }
      }
      return false;
    }

    scanTerrain(options: PlaytestScanOptions = {}) {
      const g = this.game;
      const radius = Math.max(1, Math.min(20, Math.floor(options.radius || 8)));
      const step = Math.max(0.5, Math.min(4, Number(options.step) || 1.0));
      const frame = options.frame === 'world' ? 'world' : 'camera';

      const yaw = frame === 'camera' ? g.camYaw : 0;
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);

      const ox = g.playerPos.x;
      const oy = g.playerPos.y;
      const oz = g.playerPos.z;

      const asciiLines = [];
      const rows = [];

      // Forward goes from +radius (top) down to -radius (bottom); right goes -radius (left) to +radius (right)
      for (let f = radius; f >= -radius; f--) {
        let line = '';
        const rowData = [];
        for (let r = -radius; r <= radius; r++) {
          const wx = ox + fwdX * f * step + rightX * r * step;
          const wz = oz + fwdZ * f * step + rightZ * r * step;

          const surfaceY = g._findSurfaceBelow(wx, oy + 3.5, wz);
          const waterY = g.world.getHazardWaterLevel(wx, wz);
          const blockedLow = this._isWallAt(wx, oy, wz, 0.68);
          const overhang = !blockedLow && this._isWallAt(wx, oy, wz, 1.25);
          const dy = surfaceY !== null ? r2(surfaceY - oy) : null;
          const isWaterHazard = waterY !== null && (surfaceY === null || surfaceY <= waterY);

          let ch = ' ';
          if (f === 0 && r === 0) {
            ch = '@';
          } else if (blockedLow) {
            ch = '#';
          } else if (overhang) {
            ch = '=';
          } else if (isWaterHazard) {
            ch = '~';
          } else if (dy === null) {
            ch = ' ';
          } else if (dy > 2.2) {
            ch = '^';
          } else if (dy > 0.45) {
            ch = '+';
          } else if (dy >= -0.55) {
            ch = '.';
          } else if (dy >= -2.5) {
            ch = '-';
          } else {
            ch = 'v';
          }

          line += ch;
          rowData.push({ dy, water: isWaterHazard, blocked: blockedLow, overhang });
        }
        asciiLines.push(line);
        rows.push(rowData);
      }

      return {
        origin: [r2(ox), r2(oy), r2(oz)],
        frame,
        yaw: r3(yaw),
        radius,
        step,
        legend: {
          '@': 'player',
          '#': 'solid wall/obstacle',
          '=': 'crouchable overhang (slide/crouch under)',
          '~': 'water',
          '^': 'high (>+2.2m)',
          '+': 'step-up (+0.45..+2.2m)',
          '.': 'level (-0.55..+0.45m)',
          '-': 'drop (-2.5..-0.55m)',
          'v': 'cliff (<-2.5m)',
          ' ': 'void/chasm',
        },
        ascii: asciiLines.join('\n'),
        rows,
      };
    }

    getDiagnostics() {
      const g = this.game;
      return {
        tick: this.tickCount,
        elapsedTime: r3(g.elapsedTime),
        timers: {
          coyoteTimer: r3(g.coyoteTimer),
          jumpBufferTimer: r3(g.jumpBufferTimer),
          crouchGraceTimer: r3(g.crouchGraceTimer),
          slideTimer: r3(g.slideTimer),
          respawnTimer: r3(g.respawnTimer),
        },
        clamberState: g.clamberState
          ? {
              timer: r3(g.clamberState.timer),
              duration: r3(g.clamberState.duration),
              endPos: [r2(g.clamberState.endPos.x), r2(g.clamberState.endPos.y), r2(g.clamberState.endPos.z)],
            }
          : null,
        campsites: g.level.campsites.map((c) => ({
          id: c.id,
          name: c.name,
          visited: !!c.visited,
          pos: [r2(c.pos.x), r2(c.pos.y), r2(c.pos.z)],
          spawnPos: [r2(c.spawnPos.x), r2(c.spawnPos.y), r2(c.spawnPos.z)],
        })),
        interactables: g.level.interactables.map((it) => ({
          id: it.id,
          type: it.type,
          promptText: it.promptText,
          read: !!it.read,
          pos: [r2(it.position.x), r2(it.position.y), r2(it.position.z)],
        })),
        worldStats: {
          platforms: g.level.platforms.length,
          wallColliders: g.allWallColliders.length,
          wallGridCells: g._wallGrid.size,
          platGridCells: g._platGrid.size,
          occluders: g.cameraOccluders.length,
        },
        renderer: g.renderer && g.renderer.info
          ? {
              drawCalls: g.renderer.info.render.calls,
              triangles: g.renderer.info.render.triangles,
            }
          : null,
      };
    }

    reset(campIndex = 0) {
      this.game.resetToCamp(campIndex);
      if (!campIndex) {
        this.game._forget();
        this.tickCount = 0;
      }
      this._updateHud();
      return this.observe();
    }

    setCamera(yaw: number, pitch: number) {
      if (typeof yaw === 'number' && Number.isFinite(yaw)) {
        this.game.camYaw = yaw;
      }
      if (typeof pitch === 'number' && Number.isFinite(pitch)) {
        this.game.camPitch = Math.max(-0.98, Math.min(1.08, pitch));
      }
      this.game.renderCurrentFrame();
      this._updateHud();
      return this.observe();
    }

    screenshot(type = 'image/jpeg', quality = 0.85) {
      this.game.renderer.render(this.game.scene, this.game.camera);
      return this.game.canvas.toDataURL(type, quality);
    }
  }

  return PlaytestController;
}

window.QuietAscent.PlaytestController = createPlaytestModule();

declare global {
  interface QuietAscentNamespace {
    PlaytestController: ReturnType<typeof createPlaytestModule>;
  }
  interface Window {
    playtest?: InstanceType<ReturnType<typeof createPlaytestModule>>;
  }
}

export {};

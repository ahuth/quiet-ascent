function createMainModule() {
  const QA = window.QuietAscent;
  const SAVE_STORAGE_KEY = 'quiet-ascent:cinder:save';

  const SPLASH_DURATION = 0.85;
  const RETRY_FADE = 0.24;
  const CHASM_FALL = 8; // metres below her last bank

  interface SaveCampEntry {
    id: number;
    name: string;
  }

  interface SavedProgress {
    knowledge: Record<string, boolean>;
    unread: Record<string, boolean>;
    startedOn: number | undefined;
    maxCampId: number;
    campName: string;
    camps: SaveCampEntry[] | null;
  }

  interface StartChoice {
    mode: 'new' | 'continue';
    campId: number;
  }

  interface DustPuff {
    mesh: THREE.Mesh;
    life: number;
    maxLife: number;
    vel: THREE.Vector3;
  }

  interface ReachState {
    turnBy: number;
    k: number;
    way: number;
    age: number;
    pos: THREE.Vector3;
    turn: THREE.Quaternion;
    pose: [number, number, number][];
  }

  interface ClamberState {
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    timer: number;
    duration: number;
  }

  interface GameFind {
    label?: string;
    title: string;
    heading?: string;
    body: string;
    signature?: string;
    photo?: string;
    drawn?: string;
    page: string | string[];
    fact?: string;
  }

  interface BenchInteractable {
    type: 'bench';
    id?: string;
    promptText: string;
    jumpText?: string | null;
    position: THREE.Vector3;
    radius: number;
    seatPos: THREE.Vector3;
    seatYaw: number;
    lookTarget: THREE.Vector3;
    camPitch?: number;
    camFov?: number;
    camDist?: number;
    boomPitch?: number;
  }

  interface BenchState {
    bench: BenchInteractable;
    phase: 'sitting' | 'seated' | 'standing';
    t: number;
    fromPos: THREE.Vector3;
    fromYaw: number;
    standFromPos: THREE.Vector3;
    standFromSit: number;
    sitBlend: number;
    yawOffset: number;
    pitchOffset: number;
    baseCamYaw: number;
    baseCamPitch: number;
  }

  interface BoardingState {
    t: number;
    from: THREE.Vector3;
    yaw: number;
    up?: boolean;
  }

  interface OccluderBound {
    mesh: THREE.Mesh;
    center: THREE.Vector3;
    radius: number;
  }

  type GameWallCollider =
    | { type: 'cylinder'; cx: number; cz: number; radius: number; minY: number; maxY: number; id?: string }
    | { type: 'box'; cx: number; cz: number; halfW: number; halfD: number; rotY: number; minY: number; maxY: number; id?: string };

  type GamePlatform = (
    | { type: 'cylinder'; radius: number }
    | { type: 'box'; halfW: number; halfD: number; rotationY?: number; cut?: { start: number; end: number } }
  ) & {
    position: THREE.Vector3;
    topY: number;
    height: number;
    surface?: string;
    lip?: number;
    boat?: GameBoat;
  };

  interface GameCampsite {
    id: number;
    name: string;
    pos: THREE.Vector3;
    spawnPos: THREE.Vector3;
    triggerRadius: number;
    visited?: boolean;
    lookTarget?: THREE.Vector3;
  }

  type GameBoat = InstanceType<typeof QA.Lake.Rowboat>;

  interface GameBoxInteractable {
    type: 'box';
    id?: string;
    promptText: string;
    jumpText?: string | null;
    position: THREE.Vector3;
    radius: number;
    lift(open: boolean): void;
  }

  interface GameInteractableBase {
    id?: string;
    type?: string;
    promptText: string;
    jumpText?: string | null;
    position?: THREE.Vector3;
    radius?: number;
    read?: boolean;
    note?: unknown;
    find?: GameFind;
    trailMap?: { step(delta: number): void };
  }

  type GameInteractable = GameInteractableBase | BenchInteractable | GameBoat | GameBoxInteractable;

  interface PlaceWatch {
    key: string;
    near(pos: THREE.Vector3): boolean;
  }

  interface AdaAnimState {
    horizSpeed: number;
    splashTime: number | null;
    vy: number;
    grounded: boolean;
    crouching: boolean;
    sliding: boolean;
    longJumping: boolean;
    clambering: boolean;
    sitBlend: number;
    seatTop?: number;
  }

  class QuietAscentGame {
    playtestMode: boolean;
    _forcedFpsCap: number;
    _adaptiveCap60: boolean;
    _avgFrameIntervalMs: number;
    _avgFrameWorkMs: number;
    _slowHighRefreshFrames: number;
    _fastCappedFrames: number;
    _missedFrames = 0;

    canvas: HTMLCanvasElement;
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;

    sound: InstanceType<typeof QA.SoundManager>;
    input: InstanceType<typeof QA.InputManager>;
    ui: InstanceType<typeof QA.UIManager>;
    loadingScreen: HTMLElement | null;
    loadingStatus: HTMLElement | null;
    btnContinue: HTMLButtonElement | null;
    btnNewClimb: HTMLButtonElement | null;
    continuePopover: HTMLElement | null;
    continueCampList: HTMLElement | null;
    _savedProgress: SavedProgress | null;
    knowledge: Record<string, boolean>;
    startedOn: number | undefined;
    journal: InstanceType<typeof QA.Journal>;
    reach: ReachState | null;
    _worldReady: boolean;
    _gameStarted: boolean;
    _pendingStartChoice: StartChoice | null;
    _continuePopoverOpen: boolean;
    _loadingCleanup: (() => void) | null;

    elapsedTime: number;
    lastFrameTime: number;
    safeGround: THREE.Vector3 | null;
    recoveryPos: THREE.Vector3 | null;
    splashY: number | null = null;
    respawning: boolean;
    respawnTimer: number;
    benchState: BenchState | null;
    aboard: GameBoat | null;
    boarding: BoardingState | null = null;
    fromBoat = false;
    _rested = 0;
    _rowed = 0;
    rowHintDone = false;
    _rise: number | undefined;
    _landingAt = -Infinity;
    _landing: THREE.Vector3 | null = null;
    _places: PlaceWatch[] | null = null;
    _walks: PlaceWatch[] | null = null;

    benchCamBlend: number;
    benchCamPitchOff: number;
    benchCamFov: number;
    benchCamDist: number;
    benchBoomPitch = 0.08;
    camRise = 0;

    interactionTarget: GameInteractable | null;
    moveHintAccum: number;
    lookHintAccum: number;
    moveLookHintDone: boolean;
    jumpHintShown: boolean;
    jumpHintDone: boolean;
    jumpHintDismissTimer: number;

    currentCamp: GameCampsite | null;
    highestCampId: number;
    playerPos: THREE.Vector3;
    playerVel: THREE.Vector3;
    playerYaw: number;
    grounded: boolean;
    groundSurface: string;
    coyoteTimer: number;
    jumpBufferTimer: number;
    normalJumpUpgradeTimer: number;
    stepTimer: number;

    isCrouching: boolean;
    isSliding: boolean;
    slideTimer: number;
    slideDustTimer: number;
    onTerrain: boolean;
    crouchGraceTimer: number;
    isLongJumping: boolean;
    clamberState: ClamberState | null;

    dustPuffs: DustPuff[];

    camYaw: number;
    camPitch: number;
    camDist: number;
    currentCamDist: number;
    currentFov: number;
    camLookTarget: THREE.Vector3;
    camRaycaster: THREE.Raycaster;
    cameraOccluders: THREE.Mesh[];
    allWallColliders: GameWallCollider[];
    _gridCellSize: number;
    _wallGrid: Map<number, GameWallCollider[]>;
    _platGrid: Map<number, GamePlatform[]>;
    occluderBounds: OccluderBound[];
    _nearbyOccluders: THREE.Mesh[];

    _camFwd: THREE.Vector3;
    _camRight: THREE.Vector3;
    _inputDir: THREE.Vector3;
    _boomDir: THREE.Vector3;
    _up: THREE.Vector3;
    _normal: THREE.Vector3;
    _camPos: THREE.Vector3;
    _finalLook: THREE.Vector3;
    _baseTarget: THREE.Vector3;
    _fwdHoriz: THREE.Vector3;
    _adaAnimState: AdaAnimState;
    _lastOpenness: number;
    _lastAmbienceCheck: number;

    textures!: InstanceType<typeof QA.TextureLibrary>;
    world!: InstanceType<typeof QA.MountainWorld>;
    level!: InstanceType<typeof QA.Phase1Level>;
    ada!: InstanceType<typeof QA.AdaCharacter>;
    hikers!: InstanceType<typeof QA.Hikers>;
    album!: InstanceType<typeof QA.Finds.Album>;
    playtest?: InstanceType<typeof QA.PlaytestController>;

    constructor() {
      // Enable proper linear color management in Three.js r147 so sRGB colors stay rich & bold (no double-gamma washout!)
      if (THREE.ColorManagement) {
        const cm = THREE.ColorManagement as { legacyMode?: boolean; enabled?: boolean };
        if ('legacyMode' in cm) cm.legacyMode = false;
        if ('enabled' in cm) cm.enabled = true;
      }

      const urlParams = new URLSearchParams(location.search);
      const ptParam = urlParams.get('playtest');
      this.playtestMode = ptParam === 'true' || ptParam === '1';

      // Native display refresh rate (120Hz+ on ProMotion / high-refresh displays) with
      // optional ?fps=60 override and lightweight adaptive 60fps fallback for slower GPUs.
      const fpsParam = Number(urlParams.get('fps'));
      this._forcedFpsCap = fpsParam === 60 ? 60 : 0;
      this._adaptiveCap60 = this._forcedFpsCap === 60;
      this._avgFrameIntervalMs = 16.67;
      this._avgFrameWorkMs = 2.0;
      this._slowHighRefreshFrames = 0;
      this._fastCappedFrames = 0;

      this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        powerPreference: 'default',
        preserveDrawingBuffer: this.playtestMode,
      });
      // Cap DPR at 1.25 for crisp visuals with much lower Retina pixel fill-rate & heat
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      // js/paint.js casts the sun once when the level stands; no Three.js light casts shadow maps.
      this.renderer.shadowMap.enabled = false;
      this.renderer.outputEncoding = THREE.sRGBEncoding;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;

      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.15, 6000);

      // Core non-world modules
      this.sound = new QA.SoundManager();
      this.input = new QA.InputManager(this.canvas);
      this.ui = new QA.UIManager(this.input);
      this.loadingScreen = document.getElementById('loading-screen');
      this.loadingStatus = document.getElementById('loading-status');
      this.btnContinue = document.getElementById('btn-continue') as HTMLButtonElement | null;
      this.btnNewClimb = document.getElementById('btn-new-climb') as HTMLButtonElement | null;
      this.continuePopover = document.getElementById('continue-popover');
      this.continueCampList = document.getElementById('continue-camp-list');
      this._savedProgress = this._loadSave();
      this.knowledge = { ...this._savedProgress?.knowledge };
      // Saves from before the journal was dated have no start date, and none is made up for them.
      this.startedOn = this._savedProgress ? this._savedProgress.startedOn : Date.now();
      this.journal = this.ui.journal = new QA.Journal(() => this.knowledge, { still: this.playtestMode, started: () => this.startedOn ?? null });
      for (const [key, isNew] of Object.entries(this._savedProgress?.unread || {})) this.journal.add(key, isNew);
      this.journal.onread = () => this._saveProgress(this.highestCampId, this.currentCamp?.name || '');
      this.journal.onturn = () => this.sound.playPageTurn();
      this.journal.onclose = () => { if (this.reach) this.reach.way = -1; };
      this.reach = null; // Ada getting her journal out, or putting it away
      this._worldReady = false;
      this._gameStarted = false;
      this._pendingStartChoice = null;
      this._continuePopoverOpen = false;
      this._loadingCleanup = null;

      // Game progression
      this.elapsedTime = 0;
      this.lastFrameTime = performance.now();
      this.safeGround = null;
      this.recoveryPos = null;
      this.respawning = false;
      this.respawnTimer = 0;
      this.benchState = null;
      this.aboard = null; // The boat, while she is in it
      this.benchCamBlend = 0;
      this.benchCamPitchOff = 0;
      this.benchCamFov = 65;
      this.benchCamDist = 9.2;

      // Contextual control hint progression
      this.interactionTarget = null;
      this.moveHintAccum = 0;
      this.lookHintAccum = 0;
      this.moveLookHintDone = false;
      this.jumpHintShown = false;
      this.jumpHintDone = false;
      this.jumpHintDismissTimer = 0;

      // Player physics state (populated once level is built)
      this.currentCamp = null;
      this.highestCampId = 0;
      this.playerPos = new THREE.Vector3();
      this.playerVel = new THREE.Vector3();
      this.playerYaw = Math.PI; // Facing North (-Z) through Base Camp toward the Timber Archway!
      this.grounded = true;
      this.groundSurface = 'grass';
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.normalJumpUpgradeTimer = 0;
      this.stepTimer = 0;

      // Crouch, Slide, Long Jump, Ledge Clamber state
      this.isCrouching = false;
      this.isSliding = false;
      this.slideTimer = 0;
      this.slideDustTimer = 0;
      this.onTerrain = true;
      this.crouchGraceTimer = 0; // Allows tap-crouch + jump Long Jump smoothly!
      this.isLongJumping = false;
      this.clamberState = null; // { startPos, endPos, timer, duration }

      // Dust puff pool
      this.dustPuffs = [];
      this._initDustPool();

      // Orbit Camera state
      this.camYaw = 0.0; // 0 = camera behind Ada at +Z looking toward -Z (Archway & Grotto)
      this.camPitch = 0.065;
      this.camDist = 7.4;
      this.currentCamDist = 7.4;
      this.currentFov = 58;
      this.camLookTarget = new THREE.Vector3();
      this.camRaycaster = new THREE.Raycaster();
      this.cameraOccluders = [];
      this.allWallColliders = [];
      this._gridCellSize = 12;
      this._wallGrid = new Map();
      this._platGrid = new Map();
      this.occluderBounds = [];
      this._nearbyOccluders = [];

      // Reusable scratch vectors for zero-GC 60fps loops
      this._camFwd = new THREE.Vector3();
      this._camRight = new THREE.Vector3();
      this._inputDir = new THREE.Vector3();
      this._boomDir = new THREE.Vector3();
      this._up = new THREE.Vector3(0, 1, 0);
      this._normal = new THREE.Vector3();
      this._camPos = new THREE.Vector3();
      this._finalLook = new THREE.Vector3();
      this._baseTarget = new THREE.Vector3();
      this._fwdHoriz = new THREE.Vector3();
      this._adaAnimState = {
        horizSpeed: 0, splashTime: null, vy: 0, grounded: true,
        crouching: false, sliding: false, longJumping: false, clambering: false, sitBlend: 0,
      };
      this._lastOpenness = 0;
      this._lastAmbienceCheck = -1;

      this.input.allowPointerLock = false;

      this._bindUIEvents();
      this._bindAudioUnlock();
      window.addEventListener('resize', () => this._onResize());
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.sound.setPaused(true);
        } else {
          this.lastFrameTime = performance.now();
          this.sound.setPaused(false);
        }
      });

      if (this.playtestMode) {
        this._hideLoadingScreen(true);
        this._initTexturesAndWorld();
        this._initLevel();
        this._initAda();
        this._finishWorldSetup();
        this.input.setVirtualMode(true);
        this.renderCurrentFrame();
        if (QA.PlaytestController) {
          this._surveyHidden();
          this.playtest = new QA.PlaytestController(this);
          window.playtest = this.playtest;
          if (['true', '1'].includes(urlParams.get('console') || '')) QA.initPlaytestConsole(this.playtest as unknown as Parameters<typeof QA.initPlaytestConsole>[0]);
        }
      } else {
        this._initLoadingScreenChoices();
        this._startStagedInit();
      }
    }

    _loadSave(): SavedProgress | null {
      try {
        const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as {
          maxCampId?: unknown;
          campName?: unknown;
          camps?: unknown;
          knowledge?: Record<string, unknown>;
          unread?: Record<string, unknown>;
          startedOn?: unknown;
        } | null;
        if (!parsed || typeof parsed.maxCampId !== 'number' || !Number.isInteger(parsed.maxCampId) || parsed.maxCampId < 0) {
          return null;
        }
        const camps = Array.isArray(parsed.camps)
          ? parsed.camps.filter((c): c is SaveCampEntry => !!c && typeof c === 'object' && Number.isInteger((c as SaveCampEntry).id) && (c as SaveCampEntry).id >= 0 && typeof (c as SaveCampEntry).name === 'string')
          : null;
        return {
          // Key order is the order things were found in.
          knowledge: Object.fromEntries(Object.keys(parsed.knowledge || {}).filter(key => parsed.knowledge?.[key] === true && QA.Journal.knows(key)).map(key => [key, true])),
          // Pages with something new on them, and whether the drawing is new too.
          unread: Object.fromEntries(Object.entries(parsed.unread || {}).filter(([key]) => QA.Journal.pages[key] && parsed.knowledge?.[key] === true).map(([key, isNew]) => [key, isNew === true])),
          startedOn: typeof parsed.startedOn === 'number' && Number.isFinite(parsed.startedOn) ? parsed.startedOn : undefined,
          maxCampId: parsed.maxCampId,
          campName: typeof parsed.campName === 'string' ? parsed.campName : '',
          camps,
        };
      } catch (_) {
        return null;
      }
    }

    _saveProgress(maxCampId: number, campName = '') {
      if (this.playtestMode || !Number.isInteger(maxCampId) || maxCampId < 0) return;
      try {
        const existing = this._loadSave();
        const nextMax = existing ? Math.max(existing.maxCampId, maxCampId) : maxCampId;
        const nextName = nextMax === maxCampId && campName
          ? campName
          : (existing && existing.campName) || campName;
        const camps = this.level && this.level.campsites
          ? (this.level.campsites as GameCampsite[])
            .filter((c: GameCampsite) => c.id <= nextMax)
            .sort((a: GameCampsite, b: GameCampsite) => a.id - b.id)
            .map((c: GameCampsite) => ({ id: c.id, name: c.name }))
          : (existing && existing.camps) || null;
        const payload: SavedProgress = {
          knowledge: { ...this.knowledge },
          unread: Object.fromEntries(this.journal.fresh),
          startedOn: this.startedOn,
          maxCampId: nextMax, campName: nextName, camps,
        };
        window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
        this._savedProgress = payload;
      } catch (_) {
        // Ignore storage quota / privacy mode errors
      }
    }

    _forget() {
      this.knowledge = {};
      this.startedOn = Date.now();
      this._walks = null;
      this.journal.clear();
      this.ui.dropToasts();
    }

    // Ada has come across something, or been told more about it. It goes in the journal once.
    record(key: string, told = false) {
      const isNew = !this.knowledge[key];
      this.knowledge[key] = true;
      if (isNew || told) this.journal.add(key, isNew);
      this._saveProgress(this.highestCampId, this.currentCamp?.name || '');
      if (!isNew && !told) return;
      this.sound.playPencil();
      const opens = ({ touch: '📖', gamepad: 'D-Pad ↑' } as Record<string, string>)[this.input.lastInputMode] || this.input.keyLabel('KeyJ');
      this.ui.showToast(!isNew ? 'Written in your journal' : QA.Journal.pages[key].image ? 'Pressed into your journal' : 'Drawn in your journal', 5000, opens, key);
    }

    _clearSave() {
      this._forget();
      this._savedProgress = null;
      try {
        window.localStorage.removeItem(SAVE_STORAGE_KEY);
      } catch (_) {
        // Ignore storage errors
      }
    }

    _resolveSavedCamp(saved: SavedProgress | null) {
      if (!saved || !this.level || !this.level.campsites || !this.level.campsites.length) {
        return null;
      }
      let best: GameCampsite | null = null;
      let bestIdx = -1;
      for (let i = 0; i < this.level.campsites.length; i++) {
        const camp = this.level.campsites[i] as GameCampsite;
        if (camp.id <= saved.maxCampId && (!best || camp.id > best.id)) {
          best = camp;
          bestIdx = i;
        }
      }
      if (!best) return null;
      return { camp: best, index: bestIdx };
    }

    _getUnlockedCampsForMenu(): SaveCampEntry[] {
      if (!this._savedProgress) return [];
      const maxId = this._savedProgress.maxCampId;
      if (this.level && this.level.campsites && this.level.campsites.length) {
        return (this.level.campsites as GameCampsite[])
          .filter((c: GameCampsite) => c.id <= maxId)
          .sort((a: GameCampsite, b: GameCampsite) => a.id - b.id)
          .map((c: GameCampsite) => ({ id: c.id, name: c.name }));
      }
      if (this._savedProgress.camps && this._savedProgress.camps.length) {
        return this._savedProgress.camps
          .filter((c: SaveCampEntry) => c.id <= maxId)
          .sort((a: SaveCampEntry, b: SaveCampEntry) => a.id - b.id);
      }
      return [
        { id: 0, name: 'Hemlock Trailhead' },
        { id: maxId, name: this._savedProgress.campName || `Campsite ${maxId}` },
      ];
    }

    _renderContinuePopover() {
      const list = this.continueCampList;
      if (!list) return;
      const camps = this._getUnlockedCampsForMenu();
      list.textContent = '';

      camps.forEach((camp: SaveCampEntry, idx: number) => {
        const li = document.createElement('li');
        li.setAttribute('role', 'none');

        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'continue-camp-item';
        item.setAttribute('role', 'menuitem');
        item.dataset.campId = String(camp.id);

        const numEl = document.createElement('span');
        numEl.className = 'continue-camp-num';
        numEl.textContent = `${idx + 1}.`;
        item.appendChild(numEl);

        const nameEl = document.createElement('span');
        nameEl.textContent = camp.name;
        item.appendChild(nameEl);

        item.addEventListener('click', (e) => {
          e.stopPropagation();
          this._chooseStartMode('continue', camp.id, camp.name);
        });

        li.appendChild(item);
        list.appendChild(li);
      });
    }

    _openContinuePopover(focusFirst = false) {
      if (!this._worldReady || !this._savedProgress || this._gameStarted || this._pendingStartChoice) return;
      if (!this.continuePopover) {
        this._chooseStartMode('continue', this._savedProgress.maxCampId, this._savedProgress.campName);
        return;
      }
      this._renderContinuePopover();
      this._continuePopoverOpen = true;
      this.continuePopover.classList.remove('hidden');
      if (this.btnContinue) this.btnContinue.setAttribute('aria-expanded', 'true');

      if (focusFirst) {
        const items = this.continueCampList ? Array.from(this.continueCampList.querySelectorAll('.continue-camp-item')) as HTMLElement[] : [];
        if (items.length) items[0].focus();
      }
    }

    _closeContinuePopover(restoreFocus = false) {
      if (!this._continuePopoverOpen) return;
      this._continuePopoverOpen = false;
      if (this.continuePopover) this.continuePopover.classList.add('hidden');
      if (this.btnContinue) {
        this.btnContinue.setAttribute('aria-expanded', 'false');
        if (restoreFocus && !this.btnContinue.disabled) this.btnContinue.focus();
      }
    }

    _setLoadingStatus(label: string | undefined, ready = false) {
      if (this.loadingStatus && label !== undefined) this.loadingStatus.textContent = label;
      if (this.loadingScreen) this.loadingScreen.classList.toggle('ready', !!ready);
    }

    // Each stage blocks the page, so the bar is a transform animation, which the browser keeps
    // moving by itself. It paces each stage by how long that stage took here last time.
    async _runWithProgress(stages: (() => void)[]) {
      const KEY = 'quiet-ascent-load-ms', START = .1;
      let expected = [640, 260, 100, 120];
      try {
        const raw = window.localStorage.getItem(KEY);
        const last: unknown = raw ? JSON.parse(raw) : null;
        if (Array.isArray(last) && last.length === stages.length && last.every((ms): ms is number => typeof ms === 'number' && ms > 0)) expected = last;
      } catch (_) { /* The defaults will do. */ }
      const bar = document.getElementById('loading-bar'), fill = bar?.firstElementChild;
      const total = expected.reduce((a, b) => a + b), took: number[] = [];
      // Wait until the bar's next move has really been painted before blocking again.
      const painted = () => new Promise<void>(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
      let at = START;
      for (let i = 0; i < stages.length; i++) {
        const to = at + (1 - START) * expected[i] / total;
        fill?.animate?.([{ transform: `scaleX(${at})` }, { transform: `scaleX(${to})` }], { duration: expected[i], fill: 'forwards' });
        bar?.setAttribute('aria-valuenow', String(Math.round(at * 100)));
        await painted();
        const began = performance.now();
        stages[i]();
        took.push(Math.max(1, Math.round(performance.now() - began)));
        at = to;
      }
      bar?.setAttribute('aria-valuenow', '100');
      try { window.localStorage.setItem(KEY, JSON.stringify(took)); } catch (_) { /* Private windows refuse. */ }
    }

    _hideLoadingScreen(immediate = false) {
      if (!this.loadingScreen) return;
      if (immediate) {
        this.loadingScreen.classList.add('hidden');
        return;
      }
      this.loadingScreen.classList.add('fade-out');
      setTimeout(() => {
        if (this.loadingScreen) this.loadingScreen.classList.add('hidden');
      }, 680);
    }

    _initLoadingScreenChoices() {
      // Keep both start actions disabled until the world finishes loading.
      if (this.btnContinue) this.btnContinue.disabled = true;
      if (this.btnNewClimb) this.btnNewClimb.disabled = true;

      const onContinueClick = (e: MouseEvent) => {
        if (e) e.stopPropagation();
        if (this._continuePopoverOpen) {
          this._closeContinuePopover(true);
        } else {
          // detail === 0 indicates keyboard/programmatic activation; mouse clicks have detail >= 1
          const fromKeyboard = !e || e.detail === 0;
          this._openContinuePopover(fromKeyboard);
        }
      };
      const onNewClimbClick = (e: MouseEvent) => {
        if (e) e.stopPropagation();
        this._closeContinuePopover(false);
        this._chooseStartMode('new');
      };
      const onBackdropClick = (e: MouseEvent) => {
        if (!this._continuePopoverOpen) return;
        const target = e && e.target as Node | null;
        if (this.continuePopover && this.continuePopover.contains(target)) return;
        if (this.btnContinue && this.btnContinue.contains(target)) return;
        this._closeContinuePopover(false);
      };

      if (this.btnContinue) this.btnContinue.addEventListener('click', onContinueClick);
      if (this.btnNewClimb) this.btnNewClimb.addEventListener('click', onNewClimbClick);
      if (this.loadingScreen) this.loadingScreen.addEventListener('click', onBackdropClick);

      const getButtons = (): HTMLButtonElement[] =>
        [this.btnContinue, this.btnNewClimb].filter((b): b is HTMLButtonElement => !!b && !b.disabled);
      const getPopoverItems = (): HTMLElement[] => (this.continueCampList
        ? Array.from(this.continueCampList.querySelectorAll('.continue-camp-item')) as HTMLElement[]
        : []);

      const onKeyDown = (e: KeyboardEvent) => {
        if (!this._worldReady || this._gameStarted || this._pendingStartChoice) return;

        if (this._continuePopoverOpen) {
          const items = getPopoverItems();
          if (e.code === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            this._closeContinuePopover(true);
            return;
          }
          if (items.length && (e.code === 'ArrowUp' || e.code === 'KeyW')) {
            e.preventDefault();
            e.stopPropagation();
            const curIdx = items.indexOf(document.activeElement as HTMLElement);
            const nextIdx = curIdx <= 0 ? items.length - 1 : curIdx - 1;
            items[nextIdx].focus();
            return;
          }
          if (items.length && (e.code === 'ArrowDown' || e.code === 'KeyS')) {
            e.preventDefault();
            e.stopPropagation();
            const curIdx = items.indexOf(document.activeElement as HTMLElement);
            const nextIdx = curIdx === -1 ? 0 : (curIdx + 1) % items.length;
            items[nextIdx].focus();
            return;
          }
          if (items.length && (e.code === 'Enter' || e.code === 'Space')) {
            e.preventDefault();
            e.stopPropagation();
            this.input.prevKeys[e.code] = true;
            const active = items.includes(document.activeElement as HTMLElement) ? document.activeElement as HTMLElement : items[items.length - 1];
            active.click();
            return;
          }
          return;
        }

        const buttons = getButtons();
        if (!buttons.length) return;

        if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'ArrowUp' || e.code === 'ArrowDown'
          || e.code === 'KeyA' || e.code === 'KeyD' || e.code === 'KeyW' || e.code === 'KeyS') {
          e.preventDefault();
          e.stopPropagation();
          const curIdx = buttons.indexOf(document.activeElement as HTMLButtonElement);
          const nextIdx = curIdx === -1 ? 0 : (curIdx + 1) % buttons.length;
          buttons[nextIdx].focus();
        } else if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          e.stopPropagation();
          this.input.prevKeys[e.code] = true;
          const active = buttons.includes(document.activeElement as HTMLButtonElement) ? document.activeElement as HTMLButtonElement : buttons[0];
          active.click();
        }
      };

      let gpPollId = 0;
      let prevNavX = 0;
      let prevNavY = 0;
      const initialGpPressed = new Set();
      const readGamepads = () => (navigator.getGamepads ? navigator.getGamepads() : []);
      for (const gp of readGamepads()) {
        if (!gp) continue;
        gp.buttons.forEach((b, idx) => {
          if (b && b.pressed) initialGpPressed.add(`${gp.index}:${idx}`);
        });
      }

      const pollGamepad = () => {
        if (this._gameStarted || this._pendingStartChoice) return;
        if (!this._worldReady) {
          gpPollId = requestAnimationFrame(pollGamepad);
          return;
        }
        for (const gp of readGamepads()) {
          if (!gp) continue;
          const axisX = gp.axes && gp.axes.length > 0 ? gp.axes[0] : 0;
          const axisY = gp.axes && gp.axes.length > 1 ? gp.axes[1] : 0;
          const dpadUp = !!(gp.buttons[12] && gp.buttons[12].pressed);
          const dpadDown = !!(gp.buttons[13] && gp.buttons[13].pressed);
          const dpadLeft = !!(gp.buttons[14] && gp.buttons[14].pressed);
          const dpadRight = !!(gp.buttons[15] && gp.buttons[15].pressed);
          const navX = (dpadRight || axisX > 0.5) ? 1 : (dpadLeft || axisX < -0.5) ? -1 : 0;
          const navY = (dpadDown || axisY > 0.5) ? 1 : (dpadUp || axisY < -0.5) ? -1 : 0;

          if (this._continuePopoverOpen) {
            const items = getPopoverItems();
            if (navY !== 0 && prevNavY === 0 && items.length > 1) {
              const curIdx = items.indexOf(document.activeElement as HTMLElement);
              const base = curIdx === -1 ? items.length - 1 : curIdx;
              const nextIdx = (base + navY + items.length) % items.length;
              items[nextIdx].focus();
            }
          } else {
            const buttons = getButtons();
            if (navX !== 0 && prevNavX === 0 && buttons.length > 1) {
              const curIdx = buttons.indexOf(document.activeElement as HTMLButtonElement);
              const nextIdx = curIdx === -1 ? 0 : (curIdx + 1) % buttons.length;
              buttons[nextIdx].focus();
            }
          }
          prevNavX = navX;
          prevNavY = navY;

          // B / Circle closes popover
          const cancelKey = `${gp.index}:1`;
          const cancelPressed = !!(gp.buttons[1] && gp.buttons[1].pressed);
          if (!cancelPressed) {
            initialGpPressed.delete(cancelKey);
          } else if (!initialGpPressed.has(cancelKey) && this._continuePopoverOpen) {
            initialGpPressed.add(cancelKey);
            this._closeContinuePopover(true);
            continue;
          }

          for (const idx of [0, 9]) {
            const key = `${gp.index}:${idx}`;
            const pressed = !!(gp.buttons[idx] && gp.buttons[idx].pressed);
            if (!pressed) {
              initialGpPressed.delete(key);
            } else if (!initialGpPressed.has(key)) {
              initialGpPressed.add(key);
              this.input.prevGpButtons[idx] = true;
              if (this._continuePopoverOpen) {
                const items = getPopoverItems();
                const active = items.includes(document.activeElement as HTMLElement) ? document.activeElement as HTMLElement : items[items.length - 1];
                if (active) active.click();
              } else {
                const buttons = getButtons();
                const active = buttons.includes(document.activeElement as HTMLButtonElement) ? document.activeElement as HTMLButtonElement : buttons[0];
                if (active) active.click();
              }
              return;
            }
          }
        }
        gpPollId = requestAnimationFrame(pollGamepad);
      };

      window.addEventListener('keydown', onKeyDown, true);
      gpPollId = requestAnimationFrame(pollGamepad);

      this._loadingCleanup = () => {
        if (this.btnContinue) this.btnContinue.removeEventListener('click', onContinueClick);
        if (this.btnNewClimb) this.btnNewClimb.removeEventListener('click', onNewClimbClick);
        if (this.loadingScreen) this.loadingScreen.removeEventListener('click', onBackdropClick);
        window.removeEventListener('keydown', onKeyDown, true);
        if (gpPollId) cancelAnimationFrame(gpPollId);
      };
    }

    _chooseStartMode(mode: 'new' | 'continue', campId: number | null = null, campName = '') {
      if (!this._worldReady || this._gameStarted || this._pendingStartChoice) return;
      if (mode === 'continue' && !this._savedProgress) return;

      this._closeContinuePopover(false);
      const selectedCampId = mode === 'continue'
        ? (typeof campId === 'number' && Number.isInteger(campId) ? campId : this._savedProgress!.maxCampId)
        : 0;
      this._pendingStartChoice = { mode, campId: selectedCampId };
      this.sound.init();

      if (mode === 'new') {
        this._clearSave();
      }

      if (this.btnContinue) {
        this.btnContinue.classList.toggle('selected', mode === 'continue');
        this.btnContinue.disabled = true;
      }
      if (this.btnNewClimb) {
        this.btnNewClimb.classList.toggle('selected', mode === 'new');
        this.btnNewClimb.disabled = true;
      }

      if (this._worldReady) {
        this._beginSelectedClimb(this._pendingStartChoice);
      } else {
        const label = mode === 'continue'
          ? (campName ? `Loading ${campName}…` : 'Loading your climb…')
          : 'Starting a new climb…';
        this._setLoadingStatus(label, false);
      }
    }

    _beginSelectedClimb(choice: 'new' | 'continue' | StartChoice) {
      if (this._gameStarted) return;
      this._gameStarted = true;
      this._closeContinuePopover(false);
      if (this._loadingCleanup) {
        this._loadingCleanup();
        this._loadingCleanup = null;
      }

      const mode = typeof choice === 'string' ? choice : choice.mode;
      if (mode === 'continue') {
        const resolvedMax = this._resolveSavedCamp(this._savedProgress);
        if (resolvedMax) {
          const requestedId = typeof choice === 'object' && Number.isInteger(choice.campId)
            ? Math.min(choice.campId, resolvedMax.camp.id)
            : resolvedMax.camp.id;
          let targetIdx = resolvedMax.index;
          let targetCamp = resolvedMax.camp;
          for (let i = 0; i < this.level.campsites.length; i++) {
            const c = this.level.campsites[i];
            if (c.id === requestedId) {
              targetIdx = i;
              targetCamp = c;
              break;
            }
          }
          this.resetToCamp(targetIdx);
          for (const c of this.level.campsites) {
            if (c.id <= targetCamp.id) c.visited = true;
          }
          this.highestCampId = resolvedMax.camp.id;
          if (targetCamp.id > 0) {
            this.moveLookHintDone = true;
            this.jumpHintDone = true;
          }
        }
      } else {
        this._clearSave();
        this.resetToCamp(0);
      }

      this.input.jumpPressed = false;
      this.input.interactPressed = false;
      this.input.allowPointerLock = !this.playtestMode;

      this.lastFrameTime = performance.now();
      this._hideLoadingScreen(false);
      this._loop();
    }

    _initTexturesAndWorld() {
      this.textures = new QA.TextureLibrary(this.renderer);
      if (this.textures.envMap) {
        this.scene.environment = this.textures.envMap;
      }
      this.world = new QA.MountainWorld(this.scene, this.textures);
    }

    _initLevel() {
      this.level = new QA.Phase1Level(this.scene, this.world, this.textures);
    }

    _initAda() {
      this.ada = new QA.AdaCharacter(this.scene, this.textures);
    }

    _finishWorldSetup() {
      this.hikers = new QA.Hikers(this as unknown as ConstructorParameters<typeof QA.Hikers>[0]);
      this.album = new QA.Finds.Album(this as unknown as ConstructorParameters<typeof QA.Finds.Album>[0]);
      QA.Finds.album = this.album;
      const startCamp = this.level.campsites[0] as GameCampsite;
      this.currentCamp = startCamp;
      this.playerPos.copy(startCamp.spawnPos);
      this.camLookTarget.copy(this.playerPos).add(new THREE.Vector3(0, 1.15, 0));

      this.cameraOccluders = [...this.level.cameraOccluders, ...this.world.cameraOccluders] as THREE.Mesh[];
      this.allWallColliders = [...this.level.wallColliders, ...this.world.wallColliders];
      this._buildSpatialGrids();
      QA.Water.buildFlowMap(this.world, { wallColliders: this.allWallColliders, pier: this.level.pier });
      QA.Water.initEffects(this.scene, this.world);
      QA.Water.initWaveSim(this.renderer, this.world);

      // Precompute world bounding spheres on all camera occluders for ~20x faster per-frame raycast culling!
      this.scene.updateMatrixWorld(true);
      this.occluderBounds = this.cameraOccluders.map((mesh: THREE.Mesh) => {
        if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
        const sphere = mesh.geometry.boundingSphere!.clone();
        sphere.applyMatrix4(mesh.matrixWorld);
        return { mesh, center: sphere.center, radius: sphere.radius };
      });

      this.ada.group.position.copy(this.playerPos);
      this.ada.group.rotation.y = this.playerYaw;
      QA.paint.castShadows(this.renderer, this.scene, this.world, [this.ada.group, this.level.boat?.model?.group].filter((o): o is THREE.Group => !!o));
    }

    _surveyHidden() {
      this.world.hidden = new QA.Hidden(this.scene, this.world.graph, [this.world.sky, this.ada.group, this.ada.dropShadow, this.level.boat?.model?.group,
        ...QA.Water.state.effectMeshes,
        ...this.hikers.people.map((p: { root: THREE.Object3D }) => p.root),
        ...this.level.chimneySmoke.map((p: { mesh: THREE.Object3D }) => p.mesh),
        ...this.dustPuffs.map((p: DustPuff) => p.mesh)].filter((o): o is THREE.Object3D => !!o));
    }

    _startStagedInit() {
      const stages = [
        () => this._initTexturesAndWorld(),
        () => this._initLevel(),
        () => { this._initAda(); this._finishWorldSetup(); },
        () => this.renderCurrentFrame(), // Compiles the shaders behind the story screen
      ];
      (async () => {
        await this._runWithProgress(stages);

        setTimeout(() => this._surveyHidden(), 0);

        this._worldReady = true;

        // Reconcile saved checkpoint against actual level campsites
        let canContinue = false;
        if (this._savedProgress) {
          const resolved = this._resolveSavedCamp(this._savedProgress);
          if (!resolved) {
            this._clearSave();
            this._closeContinuePopover(false);
          } else {
            canContinue = true;
            if (this._continuePopoverOpen) this._renderContinuePopover();
          }
        }

        if (this.btnNewClimb) this.btnNewClimb.disabled = false;
        if (this.btnContinue) this.btnContinue.disabled = !canContinue;

        if (this._pendingStartChoice) {
          this._beginSelectedClimb(this._pendingStartChoice);
        } else {
          this._setLoadingStatus('', true);
          const defaultBtn = canContinue && this.btnContinue ? this.btnContinue : this.btnNewClimb;
          if (defaultBtn) defaultBtn.focus();
        }
      })();
    }

    _initDustPool() {
      const geo = new THREE.DodecahedronGeometry(0.14, 0);
      for (let i = 0; i < 20; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: 0xf4eee0,
          transparent: true,
          opacity: 0,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.visible = false;
        this.scene.add(mesh);
        this.dustPuffs.push({ mesh, life: 0, maxLife: 0.45, vel: new THREE.Vector3() });
      }
    }

    _spawnDust(pos: THREE.Vector3, count = 2, spread = 1.2, colorHex = 0xf4eee0, riseSpeed = 0.7) {
      let spawned = 0;
      for (const p of this.dustPuffs) {
        if (p.life <= 0) {
          p.life = p.maxLife;
          p.mesh.visible = true;
          (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
          p.mesh.position.set(
            pos.x + (Math.random() - 0.5) * 0.35,
            pos.y + 0.09,
            pos.z + (Math.random() - 0.5) * 0.35
          );
          p.vel.set(
            (Math.random() - 0.5) * spread,
            riseSpeed + Math.random() * 0.75,
            (Math.random() - 0.5) * spread
          );
          p.mesh.scale.setScalar(0.75 + Math.random() * 0.5);
          spawned++;
          if (spawned >= count) break;
        }
      }
    }

    _updateDust(dt: number) {
      for (const p of this.dustPuffs) {
        if (p.life > 0) {
          p.life -= dt;
          if (p.life <= 0) {
            p.mesh.visible = false;
          } else {
            p.mesh.position.addScaledVector(p.vel, dt);
            const t = p.life / p.maxLife;
            (p.mesh.material as THREE.MeshBasicMaterial).opacity = t * 0.48;
            p.mesh.scale.setScalar(1.35 - t * 0.5);
          }
        }
      }
    }

    _openPinnedNoteFromMap() {
      const mapData = this.ui.activeMapData;
      if (!mapData || !mapData.note) return;
      mapData.read = true;
      this.ui.closeMap();
      this.sound.playNoteOpen();
      this.ui.openNote(mapData.note, this.input.gamepadConnected, this.input.gamepadType, this.input.lastInputMode === 'touch');
    }

    _bindUIEvents() {
      this.input.bindSettings();
      this.ui.noteCloseBtn.addEventListener('click', () => this.ui.closeNote());
      this.ui.mapCloseBtn.addEventListener('click', () => this.ui.closeMap());
      if (this.ui.mapPinnedNote) {
        this.ui.mapPinnedNote.addEventListener('click', () => this._openPinnedNoteFromMap());
      }
      this.ui.helpCloseBtn.addEventListener('click', () => this.ui.closeHelp());
      this.journal.modal.querySelector('.journal-close')?.addEventListener('click', () => this.journal.close());

      this.ui.btnMute.addEventListener('click', () => {
        this.sound.init();
        const muted = this.sound.toggleMute();
        this.ui.setMuted(muted);
      });

      this.ui.btnHelp.addEventListener('click', () => {
        if (this.ui.helpOpen) this.ui.closeHelp();
        else this.ui.openHelp();
      });

      this.ui.controlHint.addEventListener('click', (e: MouseEvent) => {
        if (!(e.currentTarget as HTMLElement | null)?.classList.contains('interactive')) return;
        e.stopPropagation();
        this.input.triggerInteract();
      });

      this.ui.btnJournal.addEventListener('click', () => this._toggleJournal());

      this.input.onGamepadChange = (connected: boolean) => {
        this.ui.setGamepadConnected(connected);
      };
    }

    _toggleJournal() {
      if (this.journal.open) { this.journal.close(); return; }
      if (this.reach) { this.reach.way *= -1; return; }
      if (this.ui.isModalOpen() || this.hikers?.active || this.respawning || !this._gameStarted && !this.playtestMode) return;
      this.sound.playPageTurn();
      // Busy hands, or no wish for movement: straight to the page.
      const busy = !this.grounded || this.clamberState || this.isSliding || this.benchState && this.benchState.phase !== 'seated';
      this.journal.from = null;
      if (busy || this.journal.still) { this.ui.openJournal(); return; }
      this.playerVel.set(0, 0, 0);
      // She turns side-on, so the book can be seen in front of her. Facing the camera already, she stays as she is.
      const away = Math.atan2(this.playerPos.x - this.camera.position.x, this.playerPos.z - this.camera.position.z);
      const facing = Math.atan2(Math.sin(this.playerYaw - away), Math.cos(this.playerYaw - away));
      const turn = Math.abs(facing) > 1.35 ? 0 : (facing > .3 ? 1.35 : -1.35) - facing;
      this.reach = {
        turnBy: this.benchState ? THREE.MathUtils.clamp(turn, -1.1, 1.1) : turn,
        k: 0, way: 1, age: 0, pos: this.camera.position.clone(), turn: this.camera.quaternion.clone(),
        pose: this.ada.joints.map(({ x, y, z }: THREE.Euler) => [x, y, z] as [number, number, number]),
      };
    }

    // The world waits while she gets the book out. The camera only travels between where
    // it was and Ada, which is already clear, and goes back exactly the way it came.
    _updateReach(dt: number) {
      const r = this.reach!, { smoothstep, lerp } = THREE.MathUtils;
      r.age += dt;
      r.k = THREE.MathUtils.clamp(r.k + r.way * dt / (r.way > 0 ? .42 : .32), 0, 1);
      this._syncAdaVisuals(dt);
      // Ease out of a stride instead of snapping upright.
      const settle = smoothstep(r.age, 0, .16);
      this.ada.joints.forEach((joint: THREE.Euler, i: number) => {
        const cur = joint.toArray();
        joint.set(
          lerp(r.pose[i][0], Number(cur[0]), settle),
          lerp(r.pose[i][1], Number(cur[1]), settle),
          lerp(r.pose[i][2], Number(cur[2]), settle)
        );
      });
      const seated = !!this.benchState;
      this.ada.takeJournal(r.k, seated ? r.turnBy : 0);
      if (!seated) this.ada.group.rotation.y += r.turnBy * smoothstep(r.k, 0, .9);

      const chest = this.playerPos.clone().setY(this.playerPos.y + (this.benchState ? .75 : .86)), near = smoothstep(r.k, 0, 1);
      const travel = Math.max(0, 1 - 2.1 / r.pos.distanceTo(chest));
      this.camera.position.lerpVectors(r.pos, chest, travel * near);
      this.camera.lookAt(chest);
      this.camera.quaternion.slerpQuaternions(r.turn, this.camera.quaternion.clone(), near);

      if (r.k === 1 && r.way > 0) {
        if (this.ui.isModalOpen()) r.way = -1;
        else {
          this.scene.updateMatrixWorld();
          this.camera.updateMatrixWorld();
          const at = this.ada.book.getWorldPosition(new THREE.Vector3()).project(this.camera);
          this.journal.from = { x: (at.x + 1) / 2 * innerWidth, y: (1 - at.y) / 2 * innerHeight };
          this.ui.openJournal();
        }
      } else if (r.k === 0 && r.way < 0) this._endReach();
    }

    _endReach() {
      this.reach = null;
      this.ada.takeJournal(0);
    }

    _bindAudioUnlock() {
      const unlock = () => {
        this.sound.init();
        window.removeEventListener('keydown', unlock);
        window.removeEventListener('touchstart', unlock);
        window.removeEventListener('pointerdown', unlock);
      };
      window.addEventListener('keydown', unlock, { passive: true });
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('touchstart', unlock, { passive: true });
    }

    get hasInteractPrompt() {
      return !!this.interactionTarget;
    }

    _updateContextualHints(dt: number) {
      if (this.ui.isModalOpen()) {
        this.ui.hideHint();
        return;
      }

      const isGamepad = this.input.lastInputMode === 'gamepad';
      const isTouch = this.input.lastInputMode === 'touch';
      const isPlayStation = this.input.gamepadType === 'playstation';

      if (this.interactionTarget) {
        const key = isTouch ? 'Tap' : isGamepad ? (isPlayStation ? '□' : 'X') : this.input.keyLabel('KeyE');
        const { promptText } = this.interactionTarget;
        const jumpText = 'jumpText' in this.interactionTarget ? this.interactionTarget.jumpText : null;
        const hints = [{ key, label: promptText }];
        if (jumpText) hints.push({ key: isTouch ? 'Jump' : isGamepad ? (isPlayStation ? '✕' : 'A') : this.input.keyLabel('Space'), label: jumpText });
        this.ui.showHint(hints, { interactive: true });
        return;
      }

      // The oars explain themselves once, until she has pulled away.
      if (this.aboard && !this.rowHintDone) {
        this._rowed = (this._rowed || 0) + Math.abs(this.aboard.speed) * dt;
        if (this._rowed > 9) this.rowHintDone = true;
        this.ui.showHint(isTouch ? [{ key: 'Drag Left', label: 'Row and steer' }] : isGamepad ? [{ key: 'L Stick', label: 'Row and steer' }]
          : [{ key: ['KeyW', 'KeyS'].map(code => this.input.keyLabel(code)).join(' '), label: 'Row' }, { key: ['KeyA', 'KeyD'].map(code => this.input.keyLabel(code)).join(' '), label: 'Steer' }]);
        return;
      }

      // 1. Track move & look completion at the start of the game
      if (!this.moveLookHintDone) {
        if (Math.hypot(this.input.moveX, this.input.moveZ) > 0.15) {
          this.moveHintAccum += dt;
        }
        if (this.input.hasLookInput) {
          this.lookHintAccum += Math.abs(this.input.lookX) + Math.abs(this.input.lookY);
        }
        if ((this.moveHintAccum >= 0.7 && this.lookHintAccum >= 0.18) || this.playerPos.distanceTo(this.level.campsites[0].spawnPos) > 14) {
          this.moveLookHintDone = true;
        }
      }

      // The jump prompt has one marked place. It goes for good on a jump or on leaving.
      const spot = this.world.landscape.plan.jumpHint;
      const atJumpHint = !this.jumpHintDone && Math.hypot(this.playerPos.x - spot.x, this.playerPos.z - spot.z) < spot.r;
      if (atJumpHint) {
        this.jumpHintShown = true;
        if (this.input.jumpPressed && this.jumpHintDismissTimer === 0) this.jumpHintDismissTimer = 0.45;
      } else if (this.jumpHintShown) {
        this.jumpHintDone = true;
      }
      if (this.jumpHintDismissTimer > 0) {
        this.jumpHintDismissTimer -= dt;
        if (this.jumpHintDismissTimer <= 0) this.jumpHintDone = true;
      }

      if (!this.moveLookHintDone) {
        if (isTouch) {
          this.ui.showHint([
            { key: 'Drag Left', label: 'Move' },
            { key: 'Swipe Right', label: 'Look' },
          ]);
        } else if (isGamepad) {
          this.ui.showHint([
            { key: 'L Stick', label: 'Move' },
            { key: 'R Stick', label: 'Look' },
          ]);
        } else {
          this.ui.showHint([
            { key: ['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(code => this.input.keyLabel(code)).join(' '), label: 'Move' },
            { key: 'Click / Drag', label: 'Look' },
          ]);
        }
      } else if (atJumpHint) {
        this.ui.showHint([
          { key: isTouch ? 'Swipe Up Left (while moving)' : isGamepad ? (isPlayStation ? '✕' : 'A') : this.input.keyLabel('Space'), label: 'Jump' },
        ]);
      } else {
        this.ui.hideHint();
      }
    }

    _onResize() {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    // Horizontal footprint test against a platform (with forgiving foot padding)
    _isOverPlatform(plat: GamePlatform, x: number, z: number, pad = 0.34) {
      return QA.Placement.pointInsidePlatform(plat, x, z, -Math.min(pad, plat.lip ?? pad));
    }

    // Compute closest point slightly INSIDE the platform edge for smooth Ledge Clamber landing
    _computeClamberTarget(plat: GamePlatform, x: number, z: number) {
      if (plat.type === 'cylinder') {
        const dx = x - plat.position.x;
        const dz = z - plat.position.z;
        const dist = Math.hypot(dx, dz) || 1;
        const targetR = Math.max(0.2, plat.radius - 0.36);
        return new THREE.Vector3(
          plat.position.x + (dx / dist) * targetR,
          plat.topY,
          plat.position.z + (dz / dist) * targetR
        );
      } else if (plat.type === 'box') {
        const dx = x - plat.position.x;
        const dz = z - plat.position.z;
        const cos = Math.cos(plat.rotationY || 0);
        const sin = Math.sin(plat.rotationY || 0);
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        const tx = THREE.MathUtils.clamp(lx, -Math.max(0.1, plat.halfW - 0.36), Math.max(0.1, plat.halfW - 0.36));
        const tz = THREE.MathUtils.clamp(lz, QA.Placement.minDeckZ(plat, tx) + 0.36,
          QA.Placement.maxDeckZ(plat, tx) - 0.36);
        return new THREE.Vector3(
          plat.position.x + tx * cos + tz * sin,
          plat.topY,
          plat.position.z - tx * sin + tz * cos
        );
      }
      return null;
    }

    _gridKey(cx: number, cz: number) {
      return (cx << 16) ^ (cz & 0xffff);
    }

    _insertGridItem<T>(grid: Map<number, T[]>, minX: number, maxX: number, minZ: number, maxZ: number, item: T) {
      const s = this._gridCellSize;
      const x0 = Math.floor(minX / s);
      const x1 = Math.floor(maxX / s);
      const z0 = Math.floor(minZ / s);
      const z1 = Math.floor(maxZ / s);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const key = this._gridKey(gx, gz);
          let bucket = grid.get(key);
          if (!bucket) {
            bucket = [];
            grid.set(key, bucket);
          }
          bucket.push(item);
        }
      }
    }

    _buildSpatialGrids() {
      const pad = 1.2;
      for (const w of this.allWallColliders) {
        if (w.type === 'cylinder') {
          const r = w.radius + pad;
          this._insertGridItem(this._wallGrid, w.cx - r, w.cx + r, w.cz - r, w.cz + r, w);
        } else if (w.type === 'box') {
          const cos = Math.abs(Math.cos(w.rotY));
          const sin = Math.abs(Math.sin(w.rotY));
          const ex = w.halfW * cos + w.halfD * sin + pad;
          const ez = w.halfW * sin + w.halfD * cos + pad;
          this._insertGridItem(this._wallGrid, w.cx - ex, w.cx + ex, w.cz - ez, w.cz + ez, w);
        }
      }
      for (const p of this.level.platforms) {
        if (p.type === 'cylinder') {
          const r = p.radius + pad;
          this._insertGridItem(this._platGrid, p.position.x - r, p.position.x + r, p.position.z - r, p.position.z + r, p);
        } else if (p.type === 'box') {
          const cos = Math.abs(Math.cos(p.rotationY || 0));
          const sin = Math.abs(Math.sin(p.rotationY || 0));
          const depth = p.halfD + (p.cut ? p.halfW * Math.max(Math.abs(p.cut.start), Math.abs(p.cut.end)) : 0);
          const ex = p.halfW * cos + depth * sin + pad;
          const ez = p.halfW * sin + depth * cos + pad;
          this._insertGridItem(this._platGrid, p.position.x - ex, p.position.x + ex, p.position.z - ez, p.position.z + ez, p);
        }
      }
    }

    _getNearbyWalls(x: number, z: number) {
      const s = this._gridCellSize;
      return this._wallGrid.get(this._gridKey(Math.floor(x / s), Math.floor(z / s)));
    }

    _getNearbyPlatforms(x: number, z: number) {
      const s = this._gridCellSize;
      const near = this._platGrid.get(this._gridKey(Math.floor(x / s), Math.floor(z / s))), { boat } = this.level;
      // The boat moves about, so it is in no grid. She is part of it while she rows.
      return boat && !this.aboard && boat.over(x, z, 1.2) ? [...near || [], ...boat.decks] : near;
    }

    // Check if Ada has vertical headroom to stand up (prevents uncrouching inside the Fallen Cedar Trunk!)
    _hasStandingHeadroom() {
      const pR = 0.32;
      const headLow = this.playerPos.y + 0.66;
      const headHigh = this.playerPos.y + 1.34;
      const nearbyWalls = this._getNearbyWalls(this.playerPos.x, this.playerPos.z);
      if (!nearbyWalls) return true;
      for (const w of nearbyWalls) {
        if (headHigh < w.minY || headLow > w.maxY) continue;
        if (w.type === 'cylinder') {
          const d = Math.hypot(this.playerPos.x - w.cx, this.playerPos.z - w.cz);
          if (d < w.radius + pR) return false;
        } else if (w.type === 'box') {
          const dx = this.playerPos.x - w.cx;
          const dz = this.playerPos.z - w.cz;
          const cos = Math.cos(w.rotY);
          const sin = Math.sin(w.rotY);
          const lx = dx * cos - dz * sin;
          const lz = dx * sin + dz * cos;
          if (Math.abs(lx) < w.halfW + pR && Math.abs(lz) < w.halfD + pR) return false;
        }
      }
      return true;
    }

    // Highest solid walkable surface directly below (x, y, z) for crisp drop shadow
    _findSurfaceBelow(x: number, y: number, z: number): number | null {
      let bestY: number | null = null;
      const grottoY = this.world.getGrottoGroundHeight(x, z);
      if (grottoY !== null && grottoY <= y + 0.45) {
        bestY = grottoY;
      }
      const nearbyPlats = this._getNearbyPlatforms(x, z);
      if (nearbyPlats) {
        for (const plat of nearbyPlats) {
          if (plat.topY <= y + 0.55 && this._isOverPlatform(plat, x, z, 0.36)) {
            if (bestY === null || plat.topY > bestY) {
              bestY = plat.topY;
            }
          }
        }
      }
      return bestY;
    }

    // Automatic forgiving Ledge Clamber check when Ada reaches the rim of a platform slightly low
    _tryStartLedgeClamber(inputDir: THREE.Vector3, standing = false) {
      if (this.grounded && !standing || this.clamberState || this.playerVel.y > 4.6) return false;

      const nearbyPlats = this._getNearbyPlatforms(this.playerPos.x, this.playerPos.z);
      if (!nearbyPlats) return false;
      for (const plat of nearbyPlats) {
        if (plat.boat) continue; // She steps into that, or lands in it.
        const dy = plat.topY - this.playerPos.y;
        // Hands/chest reach window: 0.12m to 1.18m below platform top!
        if (dy < 0.12 || dy > 1.18) continue;

        // Must be just outside the platform lip (within 0.62m grab pad), NOT already well inside
        if (!this._isOverPlatform(plat, this.playerPos.x, this.playerPos.z, standing ? 0.95 : 0.62)) continue;
        if (this._isOverPlatform(plat, this.playerPos.x, this.playerPos.z, -0.05)) continue;

        const target = this._computeClamberTarget(plat, this.playerPos.x, this.playerPos.z);
        if (!target) continue;

        // Require moving or pressing loosely toward the ledge so Ada doesn't grab behind her back
        const toTarget = new THREE.Vector3(target.x - this.playerPos.x, 0, target.z - this.playerPos.z).normalize();
        const velHoriz = new THREE.Vector3(this.playerVel.x, 0, this.playerVel.z);
        const towardVel = velHoriz.lengthSq() > 0.2 ? velHoriz.clone().normalize().dot(toTarget) : 0;
        const towardInput = inputDir.lengthSq() > 0.05 ? inputDir.dot(toTarget) : 0;
        if (towardVel < 0.15 && towardInput < 0.25) continue;

        // Start crisp 0.22s clamber onto the ledge!
        this.clamberState = {
          startPos: this.playerPos.clone(),
          endPos: target,
          timer: 0,
          duration: 0.22,
        };
        this.playerVel.set(0, 0, 0);
        this.isLongJumping = false;
        this.playerYaw = Math.atan2(toTarget.x, toTarget.z);
        this.ada.triggerSquash(1.18);
        this.sound.playClamber();
        this._spawnDust(target, 3, 1.4);
        return true;
      }
      return false;
    }

    _nearWater(x: number, y: number, z: number) {
      if (this.world.getWaterLevel(x,z)!==null) return true;
      for (const water of this.world.graph.waterways) {
        const b = water.bounds;
        if (b && (x < b.minX - 1 || x > b.maxX + 1 || z < b.minZ - 1 || z > b.maxZ + 1)) continue;
        if (y < water.waterLevel + 0.15 ||
            this.world.getWaterLevel(x, z) !== null ||
            this.world.getWaterLevel(x + 1, z) !== null || this.world.getWaterLevel(x - 1, z) !== null ||
            this.world.getWaterLevel(x, z + 1) !== null || this.world.getWaterLevel(x, z - 1) !== null) return true;
      }
      return false;
    }

    _rememberBank() {
      const { x, y, z } = this.playerPos;
      // Keep a little room to run up again. Never save a stepping stone or wet bank.
      if (this.safeGround && this.safeGround.distanceTo(this.playerPos) < 0.5) return;
      const gradient = this.world.getTerrainGradient(x, z);
      if (!gradient || gradient.slope >= 0.65 || this._nearWater(x, y, z)) return;
      // A ledge or floor she dropped to in the gorge is part of the fall. Ground she walked in on is not.
      if (this.safeGround && y < this.safeGround.y - 3 && this.world.graph.inChasm(x, z)) return;
      if (this.safeGround) this.safeGround.copy(this.playerPos);
      else this.safeGround = this.playerPos.clone();
    }

    _triggerRespawn(retryFrom: THREE.Vector3 | null = null, waterY: number | null = null) {
      if (this.respawning) return;
      this.respawning = true;
      this.recoveryPos = retryFrom;
      this.splashY = retryFrom ? waterY : null;
      this.respawnTimer = retryFrom ? (waterY === null ? 0.46 : SPLASH_DURATION) : 0.32;
      this.clamberState = null;
      this.isLongJumping = false;
      if (!retryFrom) {
        this.sound.playRespawn();
        this.ui.setFade(true);
      }
    }

    _advanceRespawn(dt: number) {
      const previous = this.respawnTimer;
      this.respawnTimer -= dt;
      if (this.recoveryPos && previous > RETRY_FADE && this.respawnTimer <= RETRY_FADE) {
        this.ui.setFade(true, true);
      }
      if (this.respawnTimer <= 0) {
        this._completeRespawn();
        return;
      }
      if (!this.recoveryPos) return;

      const t = this.splashY === null ? null : SPLASH_DURATION - this.respawnTimer;
      this._syncAdaVisuals(dt, t);
      if (t === null || this.splashY === null) return;

      // Sink on impact, then bob up as each hand hits the surface. Keep the camera stable.
      const dip = 1 - Math.exp(-14 * t);
      this.ada.group.position.y = this.splashY - dip * (0.43 + 0.11 * Math.sin(18 * t));
      for (const [beat, side] of [[0.22, -1], [0.40, 1], [0.58, -1]]) {
        if (SPLASH_DURATION - previous >= beat || t < beat) continue;
        const offset = side * 0.44;
        const hand = new THREE.Vector3(this.playerPos.x + Math.cos(this.playerYaw) * offset,
          this.splashY, this.playerPos.z - Math.sin(this.playerYaw) * offset);
        this._spawnDust(hand, 4, 1.6, 0xe8fbff, 1.1);
        this.sound.playSplash(0.24);
      }
    }

    _completeRespawn() {
      this.splashY = null;
      this.playerPos.copy(this.recoveryPos || this.currentCamp!.spawnPos);
      this.safeGround = this.recoveryPos;
      this.groundSurface = 'grass';
      this.jumpBufferTimer = this.coyoteTimer = this.crouchGraceTimer = 0;
      const back = this.fromBoat && this.recoveryPos && this.level.boat;
      if (!this.recoveryPos) this.level.boat?.home(); // At camp, so the boat is back at the dock.
      this.recoveryPos = null;
      this.fromBoat = false;
      this.playerVel.set(0, 0, 0);
      this.grounded = true;
      this.isCrouching = false;
      this.isSliding = false;
      this.ada.group.position.copy(this.playerPos);
      this.ui.setFade(false);
      this.respawning = false;
      this.respawnTimer = 0;
      if (back) { this.safeGround = null; this._board(back); this.boarding = null; }
    }

    resetToCamp(campIndex = 0) {
      const camps = this.level.campsites;
      const idx = Math.max(0, Math.min(camps.length - 1, Math.floor(campIndex || 0)));
      const camp = camps[idx];

      this.hikers?.close();
      // Close any open modals & clear overlays
      this.ui.afterNote = null;
      if (this.ui.noteOpen) this.ui.closeNote();
      if (this.ui.mapOpen) this.ui.closeMap();
      if (this.ui.helpOpen) this.ui.closeHelp();
      if (this.journal.open) this.journal.close();
      if (this.reach) this._endReach();
      this.ui.setFade(false);
      this.ui.setLetterbox(false);
      this.ui.hideHint();

      this.splashY = this.recoveryPos = this.safeGround = null;
      this.currentCamp = camp;
      if (idx === 0) {
        this.highestCampId = 0;
        this.elapsedTime = 0;
        this.moveHintAccum = 0;
        this.lookHintAccum = 0;
        this.moveLookHintDone = false;
        this.jumpHintShown = false;
        this.jumpHintDone = false;
        this.jumpHintDismissTimer = 0;
        for (const c of camps) c.visited = c.id === 0;
        for (const it of this.level.interactables) {
          if (it.type === 'map' && it.note) it.read = false;
        }
      } else {
        camp.visited = true;
        if (camp.id > this.highestCampId) this.highestCampId = camp.id;
      }

      this.respawning = false;
      this.respawnTimer = 0;
      this.benchState = null;
      this.aboard = this.boarding = null;
      this.fromBoat = false;
      this.level.boat?.home();
      this.benchCamBlend = 0;
      this.benchCamPitchOff = 0;
      this.benchCamFov = 65;
      this.benchCamDist = 9.2;
      this.interactionTarget = null;

      this.playerPos.copy(camp.spawnPos);
      this.playerVel.set(0, 0, 0);
      this.grounded = true;
      this.groundSurface = 'grass';
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.normalJumpUpgradeTimer = 0;
      this.stepTimer = 0;

      this.isCrouching = false;
      this.isSliding = false;
      this.slideTimer = 0;
      this.slideDustTimer = 0;
      this.crouchGraceTimer = 0;
      this.isLongJumping = false;
      this.clamberState = null;

      this.camYaw = camp.lookTarget ? Math.atan2(camp.spawnPos.x-camp.lookTarget.x,
        camp.spawnPos.z-camp.lookTarget.z) : 0;
      this.playerYaw = this.camYaw + Math.PI;
      this.camPitch = camp.lookTarget ? -.32 : .065;
      this.currentCamDist = this.camDist;
      this.currentFov = 58;
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
      this.camLookTarget.copy(this.playerPos).add(new THREE.Vector3(0, 1.18, 0));

      this.input.resetVirtualInput();
      this.renderCurrentFrame();
    }

    renderCurrentFrame() {
      this._syncAdaVisuals(0);
      this._updateCamera(0);
      const camWaterY = this.world.getWaterLevel(this.camera.position.x, this.camera.position.z);
      const cameraUnderwater = camWaterY !== null && this.camera.position.y < camWaterY - 0.04;
      this.world.update(0, this.elapsedTime, this.playerPos, this.sound, cameraUnderwater, this.camera);
      this.renderer.render(this.scene, this.camera);
    }

    _checkCampsitesAndInteractables() {
      // 1. Check Campsite auto-save zones
      for (const camp of this.level.campsites) {
        const dx = this.playerPos.x - camp.pos.x;
        const dz = this.playerPos.z - camp.pos.z;
        const dy = Math.abs(this.playerPos.y - camp.pos.y);
        if (dx * dx + dz * dz <= camp.triggerRadius * camp.triggerRadius && dy < 2.8) {
          if (this.currentCamp!.id !== camp.id) {
            this.currentCamp = camp;
            this.safeGround = camp.spawnPos.clone();
            if (camp.id > this.highestCampId) {
              this.highestCampId = camp.id;
              this._saveProgress(this.highestCampId, camp.name);
            }
            if (!camp.visited) {
              camp.visited = true;
              this.sound.playCampSave();
              this.ui.showToast(camp.name + ' · Progress saved.', 3200);
            } else {
              this.ui.showToast('Resting at camp.', 1800);
            }
          }
        }
      }

      this._notice();

      // 2. Nearest interactable
      let nearest: GameInteractable | null = null;
      let nearestDist = Infinity;
      for (const item of this.level.interactables) {
        if (item.type === 'hiker' && (!this.grounded || this.clamberState)) continue;
        const d = this.playerPos.distanceTo(item.position);
        if (d < item.radius && d < nearestDist) {
          nearestDist = d;
          nearest = item as unknown as GameInteractable;
        }
      }

      if (this.fromBoat && this.grounded && this.level.boat) nearest = this.level.boat; // Standing in it, she means the boat.
      this.interactionTarget = nearest;
      if (nearest && this.input.interactPressed) {
        const target = nearest as GameInteractableBase;
        if (target.type === 'note') {
          if (target.find) { this._read(target.find); return; }
          this.sound.playNoteOpen();
          if (target.id === 'pass-map') this.record('map');
          this.ui.openNote(target.note as Parameters<typeof this.ui.openNote>[0], this.input.gamepadConnected, this.input.gamepadType,
            this.input.lastInputMode === 'touch');
        } else if (target.type === 'map') {
          this.sound.playNoteOpen();
          this.ui.openMap(target as unknown as Parameters<typeof this.ui.openMap>[0], this.input.lastInputMode, this.input.gamepadType);
        } else if (target.type === 'hiker') {
          this.hikers.talk(target as unknown as Parameters<typeof this.hikers.talk>[0]);
        } else if (target.type === 'boat') {
          this._board(nearest as GameBoat);
        } else if (target.type === 'box') {
          this._openBox(nearest as GameBoxInteractable);
        } else if (target.type === 'bench' && this.grounded && !this.clamberState) {
          this._startBenchSit(nearest as BenchInteractable);
        }
      }
    }

    // Something left where it was last used, or taken out of the box.
    _read(find: GameFind) {
      const { title, heading, body, signature, photo, drawn, page, fact } = find, image = photo || drawn;
      this.sound.playNoteOpen();
      this.ui.openNote({ title, heading, body, signature, picture: image ? this.album.copy(image) : undefined },
        this.input.gamepadConnected, this.input.gamepadType, this.input.lastInputMode === 'touch');
      const told = !!fact && !this.knowledge[fact];
      if (told && fact) this.knowledge[fact] = true;
      for (const [i, key] of [page].flat().entries()) this.record(key, told && !i);
    }

    // What is in the tin comes out one thing at a time, and it all goes back.
    _openBox(box: GameBoxInteractable, looked = false) {
      box.lift(true);
      this.sound.playStep('stone');
      this.hikers.ask('A tin box', looked ? 'There’s a dry leaf stuck to the bottom.' : 'The lid takes some pushing. It’s dry inside.',
        [...(QA.Finds.box as GameFind[]).map((item: GameFind): [string, () => void] => [item.label || item.title, () => { this._read(item); this.ui.afterNote = () => this._openBox(box, true); }]), ['Put it all back'] as [string]],
        () => { box.lift(false); this.sound.playStep('stone'); });
    }

    // Places go in the journal when she comes to them, on foot or in the boat.
    _notice() {
      this._places ??= QA.Journal.places(this.world.landscape.plan as unknown as Parameters<typeof QA.Journal.places>[0], this.world.graph as unknown as Parameters<typeof QA.Journal.places>[1]);
      for (const { key, near } of this._places!) if (!this.knowledge[key] && near(this.playerPos)) this.record(key);
      // The map fills in behind her without a word.
      this._walks ??= QA.journalMap.walks();
      for (const { key, near } of this._walks!) if (!this.knowledge[key] && near(this.playerPos)) {
        this.knowledge[key] = true;
        this.journal.walked(key);
        this._saveProgress(this.highestCampId, this.currentCamp?.name || '');
      }
    }

    _startBenchSit(bench: BenchInteractable) {
      const baseCamYaw = Math.atan2(
        bench.seatPos.x - bench.lookTarget.x,
        bench.seatPos.z - bench.lookTarget.z
      );
      this.benchState = {
        bench,
        phase: 'sitting',
        t: 0,
        fromPos: this.playerPos.clone(),
        fromYaw: this.playerYaw,
        standFromPos: this.playerPos.clone(),
        standFromSit: 0,
        sitBlend: 0,
        yawOffset: 0,
        pitchOffset: 0,
        baseCamYaw,
        baseCamPitch: bench.camPitch !== undefined ? bench.camPitch : -0.44,
      };
      this.benchCamFov = bench.camFov || 65;
      this.benchCamDist = bench.camDist || 9.2;
      this.benchBoomPitch = bench.boomPitch ?? 0.08;
      this.playerVel.set(0, 0, 0);
      this.isCrouching = false;
      this.isSliding = false;
      this.isLongJumping = false;
      this.interactionTarget = null;
    }

    _updateBench(dt: number) {
      const bs = this.benchState;
      if (!bs) return;

      const wantsStand =
        Math.hypot(this.input.moveX, this.input.moveZ) > 0.12 ||
        this.input.jumpPressed;

      if (bs.phase === 'sitting') {
        bs.t = Math.min(1, bs.t + dt / 0.75);
        const s = bs.t * bs.t * bs.t * (bs.t * (bs.t * 6 - 15) + 10);
        this.playerPos.lerpVectors(bs.fromPos, bs.bench.seatPos, s);
        this.playerPos.y += Math.sin(s * Math.PI) * 0.08;
        const yawDiff = Math.atan2(
          Math.sin(bs.bench.seatYaw - bs.fromYaw),
          Math.cos(bs.bench.seatYaw - bs.fromYaw)
        );
        this.playerYaw = bs.fromYaw + yawDiff * s;
        bs.sitBlend = s;
        if (bs.t >= 1) {
          this.playerPos.copy(bs.bench.seatPos);
          this.playerYaw = bs.bench.seatYaw;
          bs.sitBlend = 1;
          bs.phase = 'seated';
          bs.t = 0;
        } else if (wantsStand && bs.t > 0.25) {
          bs.phase = 'standing';
          bs.t = 0;
          bs.standFromPos.copy(this.playerPos);
          bs.standFromSit = bs.sitBlend;
        }
      } else if (bs.phase === 'seated') {
        this.playerPos.copy(bs.bench.seatPos);
        this.playerYaw = bs.bench.seatYaw;
        bs.sitBlend = 1;
        if (wantsStand) {
          bs.phase = 'standing';
          bs.t = 0;
          bs.standFromPos.copy(this.playerPos);
          bs.standFromSit = bs.sitBlend;
        }
      } else if (bs.phase === 'standing') {
        bs.t = Math.min(1, bs.t + dt / 0.5);
        const s = bs.t * bs.t * bs.t * (bs.t * (bs.t * 6 - 15) + 10);
        this.playerPos.lerpVectors(bs.standFromPos, bs.fromPos, s);
        this.playerPos.y += Math.sin(s * Math.PI) * 0.05;
        bs.sitBlend = bs.standFromSit * (1 - s);
        if (bs.t >= 1) {
          this.playerPos.copy(bs.fromPos);
          this.playerVel.set(0, 0, 0);
          this.grounded = true;
          this.benchState = null;
        }
      }
    }

    // ------------------------------------------------------------- THE BOAT
    // The boat waits wherever she left it, and is back at the dock once she has gone off without it.
    // Now and then a fish comes up.
    _updateLake(dt: number) {
      const { boat } = this.level, p = this.playerPos;
      if (!boat) return;
      if (!this.aboard) {
        // Standing in it, or only just off it, she goes where it goes.
        const at = this.fromBoat && !this.respawning && !this.clamberState && boat.over(p.x, p.z, .4) && boat.local(p.x, p.z), { yaw } = boat;
        boat.glide(dt, !!at);
        boat.update(dt, false);
        if (at) { [p.x, p.z] = boat.hull(...at); this.playerYaw += boat.yaw - yaw; }
        if (!boat.moored && !this.fromBoat && Math.hypot(boat.x - p.x, boat.z - p.z) > 80) boat.home();
      }
      this._rise = (this._rise ?? 4) - dt;
      if (this._rise < 0 && boat.lake.shore(p.x, p.z) < 60) {
        this._rise = 7 + Math.random() * 9;
        const a = Math.random() * 6.28, r = 12 + Math.random() * 30, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
        if (boat.lake.shore(x, z) < -4) {
          QA.Lake.drop(x, z, .8);
          QA.Water.splash(x, boat.lake.level, z, .75, 'fish');
        }
      }
    }

    _board(boat: GameBoat) {
      this.aboard = boat;
      this.boarding = { t: 0, from: this.playerPos.clone(), yaw: this.playerYaw };
      this.fromBoat = false;
      this._rested = 0;
      this.playerVel.set(0, 0, 0);
      this.isCrouching = this.isSliding = this.isLongJumping = false;
      this.clamberState = this.interactionTarget = null;
      this.grounded = true;
      this.groundSurface = 'wood';
      QA.Lake.drop(boat.x, boat.z, .9);
      this.sound.playStep('wood');
    }

    _updateBoat(dt: number) {
      const boat = this.aboard!, p = this.playerPos, { boarding } = this, rising = !!boarding?.up;
      boat.row(dt, boarding ? {} : this.input, (level: number) => this.sound.playOar?.(level));
      if (rising) boat.stand(p); else boat.seat(p);
      const facing = boat.yaw + Math.PI; // She rows with her back to the bow.
      if (boarding) {
        boarding.t = Math.min(1, boarding.t + dt / .6);
        const s = boarding.t * boarding.t * (3 - 2 * boarding.t);
        if (rising) boarding.from.copy(boat.seat(boarding.from)); // The boat is still moving under her.
        p.set(THREE.MathUtils.lerp(boarding.from.x, p.x, s), THREE.MathUtils.lerp(boarding.from.y, p.y, s) + (rising ? 0 : .35 * Math.sin(Math.PI * s)), THREE.MathUtils.lerp(boarding.from.z, p.z, s));
        this.playerYaw = boarding.yaw + Math.atan2(Math.sin(facing - boarding.yaw), Math.cos(facing - boarding.yaw)) * s;
        if (boarding.t >= 1) {
          this.boarding = null;
          if (rising) { this.aboard = null; this.fromBoat = this.grounded = true; }
        }
      } else {
        this.playerYaw = facing;
        // The view comes round with the boat, and settles behind the bow once she is under way.
        const behind = boat.yaw + Math.PI, off = Math.atan2(Math.sin(behind - this.camYaw), Math.cos(behind - this.camYaw));
        this.camYaw += boat.turn * dt + (this.input.hasLookInput ? 0 : off * Math.min(1, dt * .55 * Math.min(1, Math.abs(boat.speed))));
        if (!(this.elapsedTime - this._landingAt < .2)) { this._landingAt = this.elapsedTime; this._landing = boat.landing(); }
        // She can get up whenever she likes. It is only mentioned once she has stopped rowing.
        this._rested = boat.stroke?.working ? 0 : (this._rested || 0) + dt;
        const getUp = this._rested > .6 ? 'Stand up' : null;
        this.interactionTarget = this._landing ? { promptText: 'Step ashore', jumpText: getUp } : getUp && { promptText: getUp };
        const { interactPressed, jumpPressed } = this.input, heading = Math.hypot(this.input.moveX, this.input.moveZ) > .2;
        if (this._landing && interactPressed) this._stepAshore(this._landing);
        else if (jumpPressed && heading) this._leapFrom(boat);
        else if (this._landing ? jumpPressed : interactPressed) this._standUp();
        else if (this.input.respawnPressed) { this.aboard = null; this._triggerRespawn(); return; }
      }
      boat.update(dt, !!this.aboard && !rising);
      this._syncAdaVisuals(dt);
      if (this.aboard) this._notice();
    }

    _keepInBoat(dt: number) {
      const p = this.playerPos, v = this.playerVel, to = this.level.boat!.inside(p);
      if (!to) return false;
      const dx = to[0] - p.x, dz = to[1] - p.z, d = Math.hypot(dx, dz), out = -(v.x * dx + v.z * dz) / d;
      if (out > 0) { v.x += dx / d * out; v.z += dz / d * out; }
      const k = 1 - Math.exp(-18 * dt);
      p.x += dx * k; p.z += dz * k;
      return true;
    }

    _stepAshore(to: THREE.Vector3) {
      this.aboard!.speed = this.aboard!.turn = 0;
      this.aboard = this.interactionTarget = null;
      this.safeGround = to.clone();
      this.clamberState = { startPos: this.playerPos.clone(), endPos: to.clone(), timer: 0, duration: .5 };
      this.playerYaw = Math.atan2(to.x - this.playerPos.x, to.z - this.playerPos.z);
      this.sound.playStep('wood');
    }

    // Up from the oars and on to her feet, free to move about. The boat glides on under her.
    _standUp() {
      this.boarding = { t: 0, from: this.playerPos.clone(), yaw: this.playerYaw, up: true };
      this.interactionTarget = null;
      this.playerVel.set(0, 0, 0);
      this.sound.playStep('wood');
    }

    // Out over the side. Unless she makes land, the boat is where she ends up.
    _leapFrom(boat: GameBoat) {
      const yaw = this.camYaw + Math.atan2(-this.input.moveX, -this.input.moveZ);
      this.aboard = this.interactionTarget = null;
      this.fromBoat = true;
      this.playerPos.y = boat.lake.level + .55;
      this.playerVel.set(-Math.sin(yaw) * 5.5, QA.Moves.jump, -Math.cos(yaw) * 5.5);
      this.playerYaw = yaw + Math.PI;
      this.grounded = false;
      this.coyoteTimer = this.jumpBufferTimer = 0;
      QA.Lake.drop(boat.x, boat.z, 1.2);
      this.sound.playJump();
    }

    _updatePlayer(dt: number) {
      if (this.respawning) return;

      // Active scenic bench sit / stand transition
      if (this.aboard) {
        this._updateBoat(dt);
        return;
      }
      if (this.benchState) {
        this._updateBench(dt);
        this._syncAdaVisuals(dt);
        return;
      }

      // Active Ledge Clamber takes brief smooth control (0.22s)
      if (this.clamberState) {
        const c = this.clamberState;
        c.timer += dt;
        const t = Math.min(1, c.timer / c.duration);
        const ease = 1 - Math.pow(1 - t, 2);
        this.playerPos.x = THREE.MathUtils.lerp(c.startPos.x, c.endPos.x, ease);
        this.playerPos.z = THREE.MathUtils.lerp(c.startPos.z, c.endPos.z, ease);
        this.playerPos.y = THREE.MathUtils.lerp(c.startPos.y, c.endPos.y, Math.min(1, t * 1.25)) + Math.sin(t * Math.PI) * 0.24;

        if (t >= 1) {
          this.playerPos.copy(c.endPos);
          this.clamberState = null;
          this.grounded = true;
          this.playerVel.y = 0;
          this.ada.triggerSquash(0.84);
        }
        this._syncAdaVisuals(dt);
        return;
      }


      // Camera-relative movement direction (reusing scratch vectors for zero GC!)
      this._camFwd.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
      this._camRight.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));

      const inputDir = this._inputDir.set(0, 0, 0);
      inputDir.addScaledVector(this._camRight, this.input.moveX);
      inputDir.addScaledVector(this._camFwd, -this.input.moveZ);
      const inputMag = Math.min(1, inputDir.length());
      if (inputMag > 0.01) inputDir.normalize();

      // Crouch & Running Slide state (stays low if under an overhang like the Fallen Cedar or Stone Arch!)
      if (this.input.crouchPressed) {
        this.crouchGraceTimer = 0.24;
      } else {
        this.crouchGraceTimer = Math.max(0, this.crouchGraceTimer - dt);
      }

      const currentHorizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);

      // Trigger a crisp forward SLIDE if running and Crouch is pressed!
      if (this.grounded && this.groundSurface !== 'marsh' && !this.isSliding && this.input.crouchPressed && currentHorizSpeed >= 4.2) {
        this._startSlide(inputDir, inputMag, false);
      }

      // Compute directional terrain slope along Ada's velocity (+ = uphill, 0 = flat/platform, - = downhill)
      let slideDirSlope = 0;
      if (this.isSliding && this.grounded && this.onTerrain && this.world && this.world.getTerrainGradient) {
        const spd = Math.hypot(this.playerVel.x, this.playerVel.z);
        if (spd > 0.25) {
          const grad = this.world.getTerrainGradient(this.playerPos.x, this.playerPos.z, 0.65);
          if (grad) {
            slideDirSlope = (this.playerVel.x * grad.gx + this.playerVel.z * grad.gz) / spd;
          }
        }
      }

      // Update active Slide decay or exit (downhill lasts longer than flat, flat lasts longer than uphill)
      if (this.isSliding) {
        // Scale slide timer rate by terrain slope: downhill stretches duration, uphill shortens it
        const slopeTimerRate =
          slideDirSlope < -0.06
            ? Math.max(0.18, 1 + slideDirSlope * 2.5)
            : 1 + Math.max(0, slideDirSlope) * 1.45;
        this.slideTimer += dt * slopeTimerRate;
        const spd = Math.hypot(this.playerVel.x, this.playerVel.z);
        const underLowRoof = !this._hasStandingHeadroom();

        // Gentle dust trail kicking up behind Ada's boots while sliding
        this.slideDustTimer -= dt;
        if (this.slideDustTimer <= 0 && spd > 3.6) {
          this.slideDustTimer = 0.08;
          this._spawnDust(this.playerPos, 1, 1.1);
        }

        // End slide if airborne, slowed down, timed out, or player released crouch with clear headroom
        const releasedEarly = !this.input.crouchHeld && this.slideTimer > 0.22 && !underLowRoof;
        if (!this.grounded || spd < 3.4 || (this.slideTimer > 0.85 && !underLowRoof) || releasedEarly) {
          this.isSliding = false;
          this.isCrouching = this.input.crouchHeld || underLowRoof;
        }
      } else {
        const wantsCrouch = this.input.crouchHeld && this.grounded;
        if (wantsCrouch) {
          this.isCrouching = true;
        } else if (this.isCrouching) {
          if (!this.grounded || this._hasStandingHeadroom()) {
            this.isCrouching = false;
          }
        }
      }

      // Rotate Ada smoothly toward movement direction
      if (inputMag > 0.01 && !this.isSliding) {
        const targetYaw = Math.atan2(inputDir.x, inputDir.z);
        let diff = targetYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turnRate = this.isLongJumping ? 5.5 : 13.5;
        this.playerYaw += diff * Math.min(1, dt * turnRate);
      }

      // Horizontal acceleration (preserves forward burst cleanly during a Slide or Long Jump!)
      if (this.isSliding && this.grounded) {
        // Smooth momentum slide: downhill reduces friction (or gently accelerates on steep slopes), uphill brakes faster
        const spd = Math.hypot(this.playerVel.x, this.playerVel.z);
        if (spd > 0.01) {
          const underLowRoof = !this._hasStandingHeadroom();
          const baseFriction = underLowRoof ? 3.2 : 6.2;
          const slopeNetDecel =
            slideDirSlope < 0
              ? baseFriction + slideDirSlope * 16.5 // downhill: less friction, can gently accelerate on steep hills
              : baseFriction + slideDirSlope * 18.0; // uphill: extra gravity drag
          const newSpd = Math.min(13.8, Math.max(0, spd - slopeNetDecel * dt));
          const scale = newSpd / spd;
          this.playerVel.x *= scale;
          this.playerVel.z *= scale;
        }
        // Subtle steering so Ada can curve cleanly under arches and along downhill trails
        this.playerVel.x += inputDir.x * inputMag * 5.0 * dt;
        this.playerVel.z += inputDir.z * inputMag * 5.0 * dt;
        const curSpd = Math.hypot(this.playerVel.x, this.playerVel.z);
        if (curSpd > 0.5) {
          this.playerYaw = Math.atan2(this.playerVel.x, this.playerVel.z);
        }
      } else if (this.isLongJumping && !this.grounded) {
        // Gentle mid-air steering while keeping Long Jump momentum!
        const steer = 11.5 * dt;
        this.playerVel.x += inputDir.x * inputMag * steer;
        this.playerVel.z += inputDir.z * inputMag * steer;
        const curSpd = Math.hypot(this.playerVel.x, this.playerVel.z);
        if (curSpd > 12.8) {
          this.playerVel.x = (this.playerVel.x / curSpd) * 12.8;
          this.playerVel.z = (this.playerVel.z / curSpd) * 12.8;
        }
      } else {
        const wading = this.grounded && this.groundSurface === 'marsh';
        const maxSpeed = (this.isCrouching ? 3.4 : QA.Moves.run) * (wading ? 0.5 : 1);
        const accel = this.grounded ? 42 : 18;
        const targetVx = inputDir.x * maxSpeed * inputMag;
        const targetVz = inputDir.z * maxSpeed * inputMag;
        this.playerVel.x += (targetVx - this.playerVel.x) * Math.min(1, dt * (accel / 4));
        this.playerVel.z += (targetVz - this.playerVel.z) * Math.min(1, dt * (accel / 4));
      }

      // Coyote time & Jump buffer
      if (this.grounded) {
        this.coyoteTimer = QA.Moves.coyote;
      } else {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      }

      if (this.input.jumpPressed) {
        this.jumpBufferTimer = 0.15;
      } else {
        this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      }

      if (this.normalJumpUpgradeTimer > 0) {
        this.normalJumpUpgradeTimer = Math.max(0, this.normalJumpUpgradeTimer - dt);
      }

      // Upgrade a just-launched normal jump into a Long Jump on mobile double-tap
      if (this.input.longJumpPressed && this.normalJumpUpgradeTimer > 0 && !this.isLongJumping && this._hasStandingHeadroom()) {
        const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
        const launchDir =
          inputMag > 0.15
            ? inputDir.clone()
            : horizSpeed > 0.5
            ? new THREE.Vector3(this.playerVel.x / horizSpeed, 0, this.playerVel.z / horizSpeed)
            : new THREE.Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
        this.playerVel.x = launchDir.x * QA.Moves.longRun;
        this.playerVel.z = launchDir.z * QA.Moves.longRun;
        this.playerVel.y = Math.max(this.playerVel.y * 0.8, 7.6);
        this.playerYaw = Math.atan2(launchDir.x, launchDir.z);
        this.isLongJumping = true;
        this.normalJumpUpgradeTimer = 0;
        this.jumpBufferTimer = 0;
        this.ada.triggerSquash(1.3);
        this.sound.playLongJump();
        this._spawnDust(this.playerPos, 6, 2.2);
      }

      // Execute Jump OR Long Jump (from either Crouch OR Slide!)
      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
        const crouchOrSlideActive = this.isSliding || this.input.crouchHeld || this.crouchGraceTimer > 0 || this.isCrouching;
        const canStandJump = this._hasStandingHeadroom();

        if (crouchOrSlideActive && (this.isSliding || horizSpeed > 2.3 || inputMag > 0.55) && canStandJump) {
          // EXPRESSIVE LONG JUMP (from Slide or running Crouch!)
          const launchDir =
            inputMag > 0.15
              ? inputDir.clone()
              : horizSpeed > 0.5
              ? new THREE.Vector3(this.playerVel.x / horizSpeed, 0, this.playerVel.z / horizSpeed)
              : new THREE.Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
          this.playerVel.x = launchDir.x * QA.Moves.longRun;
          this.playerVel.z = launchDir.z * QA.Moves.longRun;
          this.playerVel.y = QA.Moves.longJump;
          this.playerYaw = Math.atan2(launchDir.x, launchDir.z);
          this.isLongJumping = true;
          this.isCrouching = false;
          this.isSliding = false;
          this.grounded = false;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          this.ada.triggerSquash(1.3);
          this.sound.playLongJump();
          this._spawnDust(this.playerPos, 6, 2.2);
        } else if (canStandJump) {
          // Crisp Variable-Height Standard Jump
          this.playerVel.y = QA.Moves.jump;
          this.isLongJumping = false;
          this.isCrouching = false;
          this.isSliding = false;
          this.grounded = false;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          this.normalJumpUpgradeTimer = 0.24;
          this.ada.triggerSquash(1.24);
          this.sound.playJump();
          this._spawnDust(this.playerPos, 3, 1.3);
        } else {
          // Blocked by low trunk overhead — consume buffer gently
          this.jumpBufferTimer = 0;
        }
      }

      // Variable jump height cut on early release (for normal jumps)
      if (!this.isLongJumping && !this.input.jumpHeld && this.playerVel.y > 4.2) {
        this.playerVel.y *= Math.pow(0.45, dt * 10);
      }

      // Snappy Gravity (slightly heavier on descent for crisp landings!)
      const gravity = this.playerVel.y > 0 ? QA.Moves.rise : QA.Moves.fall;
      this.playerVel.y -= gravity * dt;
      if (this.playerVel.y < -30) this.playerVel.y = -30;

      // Integrate position
      const prevX = this.playerPos.x;
      const prevY = this.playerPos.y;
      const prevZ = this.playerPos.z;
      this.playerPos.x += this.playerVel.x * dt;
      this.playerPos.z += this.playerVel.z * dt;
      this.playerPos.y += this.playerVel.y * dt;

      // Resolve solid wall & prop colliders + continuous heightfield slope cliffs (zero wall gaps!)
      this._resolveWallCollisions();
      this._resolveTerrainCliffCollision(prevX, prevZ);
      this.world.rock?.move(this.playerPos, prevX, prevZ, this.isCrouching || this.isSliding);
      this.world.drawn.move(this.playerPos, prevX, prevZ, this.isCrouching || this.isSliding);
      // Rock pushes her after the line has been checked, so the line has the last word.
      this._slideAlongBarrier(prevX, prevZ);
      const held = this.fromBoat && this.playerVel.y <= .8 && this._keepInBoat(dt);

      // Vertical Landing / Ground Check
      const wasGrounded = this.grounded;
      this.grounded = false;

      let landedY: number | null = null;
      let landedSurface = 'grass';
      let landedOnTerrain = false;
      let ledgeY: number | null = null, ledgeSurface: string, deck: GameBoat | null = null;

      const nearbyPlats = this._getNearbyPlatforms(this.playerPos.x, this.playerPos.z);
      if (nearbyPlats) {
        for (const plat of nearbyPlats) {
          if (!this._isOverPlatform(plat, this.playerPos.x, this.playerPos.z, 0.34)) continue;
          const top = plat.topY;
          const snapTol = wasGrounded ? 0.52 : 0.28;
          if (this.playerVel.y <= 0.8 && prevY >= top - snapTol && this.playerPos.y <= top + 0.16) {
            if (landedY === null || top > landedY) {
              landedY = top;
              landedSurface = plat.surface || 'grass';
              deck = plat.boat || null;
            }
          }
        }
      }

      ledgeY = landedY; ledgeSurface = landedSurface;
      const ledgeDeck = deck;
      // Check Grotto meadow floor (only inside the Grotto; returns null over Cloud Sea!)
      const grottoY = this.world.getGrottoGroundHeight(this.playerPos.x, this.playerPos.z);
      if (grottoY !== null) {
        // Never snap Ada back to the ground while she is actively launching upward (playerVel.y > 0.8),
        // which previously cancelled Long Jumps on frame 1 on high-refresh displays or uphill slopes!
        const grottoSnap = wasGrounded ? 0.24 : 0.06;
        if (this.playerVel.y <= 0.8 && this.playerPos.y <= grottoY + grottoSnap && (landedY === null || grottoY > landedY)) {
          landedY = grottoY;
          landedSurface = 'grass';
          landedOnTerrain = true;
          deck = null;
        } else if (this.playerVel.y > 0.8 && this.playerPos.y < grottoY) {
          // Jumping up a steep slope: keep Ada above the terrain surface without killing her upward jump velocity
          this.playerPos.y = grottoY;
        }
      }

      // The face of a bluff gives no footing, so nobody climbs it in hops.
      if (landedOnTerrain && landedY !== null && this.world.graph.slippery(this.playerPos.x, this.playerPos.z)) {
        const grad = this.world.getTerrainGradient(this.playerPos.x, this.playerPos.z);
        if (grad && grad.slope > 1.28) {
          // Unless there is a ledge right there to stand on instead.
          if (ledgeY !== null && landedY - ledgeY < 1.2) { landedY = ledgeY; landedSurface = ledgeSurface; landedOnTerrain = false; deck = ledgeDeck; }
          else {
          this.playerPos.y = landedY;
          this.playerVel.x = -grad.gx / grad.slope * 4;
          this.playerVel.z = -grad.gz / grad.slope * 4;
          this.playerVel.y = Math.min(this.playerVel.y, -4);
          this.coyoteTimer = this.jumpBufferTimer = 0;
          landedY = null;
          landedOnTerrain = false;
          }
        }
      }

      // Resolve stepping stones before testing water, and fail before a ledge grab.
      const waterY = this.world.getHazardWaterLevel(this.playerPos.x, this.playerPos.z, grottoY);
      if (waterY !== null && !deck && !(this.fromBoat && this.level.boat?.dry(this.playerPos)) && (landedY ?? this.playerPos.y) <= waterY) {
        const impactStrength = Math.min(1.4, 0.55 + Math.abs(this.playerVel.y) * 0.08);
        this.sound.playSplash(Math.min(1.2, 0.45 + Math.abs(this.playerVel.y) * 0.06));
        QA.Water.splash(this.playerPos.x, waterY, this.playerPos.z, impactStrength, 'plunge');
        QA.Lake.drop(this.playerPos.x, this.playerPos.z, 2);
        const { boat } = this.level;
        if (this.fromBoat && boat) this._triggerRespawn(boat.seat(new THREE.Vector3()), waterY);
        else this._triggerRespawn(this.safeGround, waterY);
        return;
      }

      if (landedY !== null) {
        // From here on the boat is where she ends up if she goes in.
        this.fromBoat = !!deck;
        if (deck && !wasGrounded && this.playerVel.y < -3) deck.tread(-this.playerVel.y);
        const impact = -this.playerVel.y;
        const wasLongJumping = this.isLongJumping;
        this.playerPos.y = landedY;
        this.playerVel.y = 0;
        this.grounded = true;
        this.isLongJumping = false;
        const marshY = landedOnTerrain ? this.world.getWaterLevel(this.playerPos.x, this.playerPos.z, grottoY) : null;
        if (marshY !== null) {
          landedSurface = 'marsh';
          this.isSliding = false;
          if (!wasGrounded || this.groundSurface !== 'marsh') {
            this.sound.playSplash(0.45);
            QA.Water.splash(this.playerPos.x, marshY, this.playerPos.z, 0.8, 'wade');
          }
        }
        this.groundSurface = landedSurface;
        this.onTerrain = landedOnTerrain;

        // Land directly into a sleek Slide if holding Crouch after a Jump or Long Jump!
        const landHorizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
        if (marshY === null && !wasGrounded && this.input.crouchHeld && (wasLongJumping || landHorizSpeed >= 2.8 || inputMag > 0.25)) {
          this._startSlide(inputDir, inputMag, true);
        } else if (marshY === null && !wasGrounded && impact > 3.2) {
          this.ada.triggerSquash(Math.max(0.74, 1 - impact * 0.017));
          this.sound.playLand(impact);
          this._spawnDust(this.playerPos, 4, 1.5);
        }
      } else {
        // Not grounded: check for automatic forgiving Ledge Clamber!
        if (this._tryStartLedgeClamber(inputDir)) {
          this._syncAdaVisuals(dt);
          return;
        }
      }

      // Up against the side of the boat, with the dock beyond it, she climbs out.
      if (held && deck && this._tryStartLedgeClamber(inputDir, true)) {
        this._syncAdaVisuals(dt);
        return;
      }

      // Footsteps & tiny dust puffs while running (paused during a Slide)
      const hSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
      if (this.grounded && !this.isSliding && hSpeed > 1.3) {
        this.stepTimer -= dt * (0.72 + hSpeed * 0.22);
        if (this.stepTimer <= 0) {
          this.stepTimer = 0.56;
          this.sound.playStep(this.groundSurface);
          if (this.groundSurface === 'marsh') {
            const surface = this.playerPos.clone();
            const marshLevel = this.world.getWaterLevel(surface.x, surface.z, grottoY);
            if (marshLevel !== null) surface.y = marshLevel;
            QA.Water.splash(surface.x, surface.y, surface.z, 0.5, 'wade');
            QA.Lake.drop(surface.x, surface.z, .7);
          } else {
            this._spawnDust(this.playerPos, 1, 0.8);
          }
        }
      } else {
        this.stepTimer = 0.12;
      }

      const p = this.playerPos;
      // Check hazards before a landing can replace the retry point.
      // Measured from the retry point, so a retry can never land her in another fall.
      const fellInChasm = !!this.safeGround && p.y < this.safeGround.y - CHASM_FALL && this.world.graph.inChasm(p.x, p.z);
      // Gentle respawn if Ada falls off the outer rim
      const fellOffWorldEdge = !(this.world.graph.outline.depth(p.x, p.z) >= 3) || p.y < (this.world.getGrottoGroundHeight(p.x, p.z) ?? 0) - 15;
      if (fellInChasm || fellOffWorldEdge) {
        this._triggerRespawn(this.safeGround);
        return;
      }

      if (this.grounded && landedOnTerrain) this._rememberBank();
      if (this.grounded && !landedOnTerrain && !deck && this.world.graph.shore(p.x,p.z)<0) {
        const stone = nearbyPlats?.find((q: GamePlatform) => q.topY === p.y && QA.Placement.pointInsidePlatform(q, p.x, p.z, .5));
        if (stone) this.safeGround = stone.position.clone();
      }

      // Manual quick return to last campsite (R / Select)
      if (this.input.respawnPressed) {
        this._triggerRespawn();
        return;
      }

      this._syncAdaVisuals(dt);
      this._checkCampsitesAndInteractables();
    }

    _startSlide(inputDir: THREE.Vector3, inputMag: number, fromAir = false) {
      const currentHorizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
      this.isSliding = true;
      this.isCrouching = true;
      this.slideTimer = 0;
      this.slideDustTimer = 0;
      const slideDir =
        inputMag > 0.15
          ? inputDir.clone()
          : currentHorizSpeed > 0.5
          ? new THREE.Vector3(this.playerVel.x / currentHorizSpeed, 0, this.playerVel.z / currentHorizSpeed)
          : new THREE.Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
      const burstSpeed = fromAir
        ? Math.max(9.8, Math.min(13.2, currentHorizSpeed * 1.05))
        : Math.max(9.8, currentHorizSpeed * 1.2);
      this.playerVel.x = slideDir.x * burstSpeed;
      this.playerVel.z = slideDir.z * burstSpeed;
      this.playerYaw = Math.atan2(slideDir.x, slideDir.z);
      this.ada.triggerSquash(0.76);
      this.sound.playSlide(this.groundSurface);
      this._spawnDust(this.playerPos, 5, 1.8);
    }

    _syncAdaVisuals(dt: number, splashTime: number | null = null) {
      this.ada.group.position.copy(this.playerPos);
      this.ada.group.rotation.y = this.playerYaw;
      const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);

      const s = this._adaAnimState;
      s.horizSpeed = horizSpeed;
      s.splashTime = splashTime;
      s.vy = this.playerVel.y;
      s.grounded = this.grounded;
      s.crouching = this.isCrouching;
      s.sliding = this.isSliding;
      s.longJumping = this.isLongJumping;
      s.clambering = !!this.clamberState;
      s.sitBlend = this.benchState ? this.benchState.sitBlend : this.aboard ? (!this.boarding ? 1 : this.boarding.up ? 1 - this.boarding.t : this.boarding.t) : 0;
      s.seatTop = this.aboard?.seatTop;
      this.ada.updateAnimation(dt, s);
      if (this.aboard && !this.boarding && this.aboard.stroke) this.ada.row(this.aboard.stroke);

      this.ada.updateTrail(dt, this.isLongJumping && !this.grounded, this.playerPos);

      const belowY = this.aboard ? this.playerPos.y + .04 : this._findSurfaceBelow(this.playerPos.x, this.playerPos.y, this.playerPos.z);
      this.ada.updateDropShadow(this.playerPos.x, belowY, this.playerPos.z, this.playerPos.y);
    }

    // Smooth continuous slope-based cliff collision: slides Ada cleanly along steep (>52 deg)
    // negative-space valley walls both on foot and mid-air, with zero cracks between segments.
    _resolveTerrainCliffCollision(prevX: number, prevZ: number) {
      if (!this.world || !this.world.getTerrainGradient) return;

      // The rim of the world and the banks of the hollow are solid at any height.
      this._slideAlongBarrier(prevX, prevZ);
      const p = this.playerPos;

      // Skip if Ada is standing on or landing onto a constructed platform (bridges, terraces, stones)
      const nearbyPlats = this._getNearbyPlatforms(this.playerPos.x, this.playerPos.z);
      if (nearbyPlats) {
        for (let i = 0; i < nearbyPlats.length; i++) {
          const p = nearbyPlats[i];
          if (this._isOverPlatform(p, this.playerPos.x, this.playerPos.z, 0.36) && this.playerPos.y >= p.topY - 0.5) {
            return;
          }
        }
      }

      const maxWalkableSlope = 1.28; // ~52 degrees
      const curY = this.world.getGrottoGroundHeight(this.playerPos.x, this.playerPos.z);
      const grad = this.world.getTerrainGradient(this.playerPos.x, this.playerPos.z, 0.65);

      if (curY !== null && grad && grad.slope > maxWalkableSlope && curY > this.playerPos.y - 0.45) {
        // Unit downhill normal (-gx, -gz) / slope
        const nx = -grad.gx / grad.slope;
        const nz = -grad.gz / grad.slope;

        // Project movement onto tangent plane so Ada slides smoothly along curved cliffs
        const stepX = this.playerPos.x - prevX;
        const stepZ = this.playerPos.z - prevZ;
        const intoWall = -(stepX * nx + stepZ * nz);
        if (intoWall > 0) {
          this.playerPos.x += nx * (intoWall + 0.04);
          this.playerPos.z += nz * (intoWall + 0.04);
        } else if (curY > this.playerPos.y + 0.45) {
          this.playerPos.x += nx * 0.14;
          this.playerPos.z += nz * 0.14;
        }

        // Remove uphill velocity component while preserving tangent sliding speed
        const vInto = -(this.playerVel.x * nx + this.playerVel.z * nz);
        if (vInto > 0) {
          this.playerVel.x += nx * vInto;
          this.playerVel.z += nz * vInto;
        }
      }
    }

    // A step over the line is turned aside, only as far as it takes to stay in the open, and
    // shortened to match. That carries her along a wall however it lies or however ragged it is.
    _slideAlongBarrier(prevX: number, prevZ: number) {
      const p = this.playerPos, graph = this.world.graph;
      if (!graph.barred(p.x, p.z)) return;
      const dx = p.x - prevX, dz = p.z - prevZ;
      // First square to the wall as it runs here.
      for (let i = 0, e = .1; i < 4 && graph.barred(p.x, p.z); i++) {
        const depth = graph.overrun(p.x, p.z);
        const gx = (graph.overrun(p.x + e, p.z) - graph.overrun(p.x - e, p.z)) / (2 * e);
        const gz = (graph.overrun(p.x, p.z + e) - graph.overrun(p.x, p.z - e)) / (2 * e);
        const steep = gx * gx + gz * gz;
        if (steep < 1e-6) break;
        p.x -= gx * (depth + .005) / steep;
        p.z -= gz * (depth + .005) / steep;
      }
      if (!graph.barred(p.x, p.z) && Math.hypot(p.x - prevX, p.z - prevZ) <= Math.hypot(dx, dz) + .02) return;
      for (let turn = 10; turn < 90; turn += 10) for (const side of [1, -1]) {
        const a = turn * side * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
        p.x = prevX + (dx * c - dz * s) * c;
        p.z = prevZ + (dx * s + dz * c) * c;
        if (!graph.barred(p.x, p.z)) return;
      }
      p.x = prevX; p.z = prevZ;
    }

    // How far along its ray the camera can go and still stand clear of a wall it meets at a slant.
    _clearOf({ distance, face, object }: { distance: number; face?: { normal: THREE.Vector3 } | null; object: THREE.Object3D }) {
      if (!face) return distance;
      const slant = Math.abs(this._normal.copy(face.normal).transformDirection(object.matrixWorld).dot(this.camRaycaster.ray.direction));
      return Math.max(0, distance - 0.36 / Math.max(0.2, slant));
    }

    _resolveWallCollisions() {
      const pR = 0.35;
      const pyMin = this.playerPos.y + 0.08;
      // Crucially uses CROUCHED/SLIDE height (0.68m) vs STANDING height (1.32m) so Ada slips cleanly under low trunks & arches!
      const pyMax = this.playerPos.y + (this.isCrouching || this.isSliding ? 0.68 : 1.32);

      // 1. Resolve nearby wall, cliff, building, tree & prop colliders (O(1) spatial grid lookup)
      const nearbyWalls = this._getNearbyWalls(this.playerPos.x, this.playerPos.z);
      if (nearbyWalls) {
        for (const w of nearbyWalls) {
          if (pyMax < w.minY || pyMin > w.maxY) continue;
          if (w.type === 'cylinder') {
            this._pushOutOfCylinder(w.cx, w.cz, w.radius, pR);
          } else if (w.type === 'box') {
            this._pushOutOfBox(w.cx, w.cz, w.halfW, w.halfD, w.rotY, pR);
          }
        }
      }

      // 2. Resolve solid side-walls of nearby platform bodies when Ada is below their top surface
      const nearbyPlats = this._getNearbyPlatforms(this.playerPos.x, this.playerPos.z);
      if (nearbyPlats) {
        for (const plat of nearbyPlats) {
          const solidTop = plat.topY - 0.28;
          const solidBottom = plat.topY - plat.height;
          if (pyMax < solidBottom || pyMin > solidTop) continue;

          if (plat.type === 'cylinder') {
            this._pushOutOfCylinder(plat.position.x, plat.position.z, plat.radius * 0.98, pR);
          } else if (plat.type === 'box') {
            this._pushOutOfBox(plat.position.x, plat.position.z, plat.halfW, plat.halfD, plat.rotationY || 0, pR, 'cut' in plat ? plat.cut : undefined);
          }
        }
      }
    }

    _pushOutOfCylinder(cx: number, cz: number, radius: number, pR: number) {
      const dx = this.playerPos.x - cx;
      const dz = this.playerPos.z - cz;
      const dist = Math.hypot(dx, dz);
      const minDist = radius + pR;
      if (dist < minDist && dist > 0.0001) {
        const push = (minDist - dist) / dist;
        this.playerPos.x += dx * push;
        this.playerPos.z += dz * push;
      }
    }

    _pushOutOfBox(cx: number, cz: number, halfW: number, halfD: number, rotY: number, pR: number, cut?: { start: number; end: number }) {
      const dx = this.playerPos.x - cx;
      const dz = this.playerPos.z - cz;
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      let lx = dx * cos - dz * sin;
      let lz = dx * sin + dz * cos;

      const clampedX = THREE.MathUtils.clamp(lx, -halfW, halfW);
      const lo = -halfD + (cut ? cut.end * clampedX : 0);
      const hi = halfD + (cut ? cut.start * clampedX : 0);
      const clampedZ = THREE.MathUtils.clamp(lz, lo, hi);
      const ox = lx - clampedX;
      const oz = lz - clampedZ;
      const distSq = ox * ox + oz * oz;

      if (distSq < pR * pR) {
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const push = pR - dist;
          lx += (ox / dist) * push;
          lz += (oz / dist) * push;
        } else {
          const penX = halfW - Math.abs(lx) + pR;
          const penZ = Math.min(hi - lz, lz - lo) + pR;
          if (penX < penZ) lx += lx >= 0 ? penX : -penX;
          else lz += hi - lz <= lz - lo ? penZ : -penZ;
        }
        this.playerPos.x = cx + lx * cos + lz * sin;
        this.playerPos.z = cz - lx * sin + lz * cos;
      }
    }

    _softLookOffset(offset: number, input: number, limit: number) {
      const fraction = offset / limit;
      const gain = offset * input > 0 ? 1 - fraction * fraction : 1;
      return THREE.MathUtils.clamp(offset + input * gain, -limit, limit);
    }

    _updateCamera(dt: number) {
      const bs = this.benchState;
      const benchActive = !!bs && bs.phase !== 'standing';
      this.benchCamBlend += (Number(benchActive) - this.benchCamBlend) * (1 - Math.exp(-(benchActive ? 2.0 : 2.8) * dt));
      const benchEase = this.benchCamBlend * this.benchCamBlend * (3 - 2 * this.benchCamBlend);

      if (benchActive) {
        const yawOffset = this._softLookOffset(bs.yawOffset, -this.input.lookX, 0.42);
        const pitchOffset = this._softLookOffset(bs.pitchOffset, this.input.lookY, 0.34);
        this.camYaw += yawOffset - bs.yawOffset;
        this.camPitch += pitchOffset - bs.pitchOffset;
        bs.yawOffset = yawOffset;
        bs.pitchOffset = pitchOffset;
        this.benchCamPitchOff = pitchOffset;

        const targetYaw = bs.baseCamYaw + bs.yawOffset;
        const deltaYaw = targetYaw - this.camYaw;
        const turnYaw = Math.atan2(Math.sin(deltaYaw), Math.cos(deltaYaw));
        const tiltPitch = (bs.baseCamPitch + bs.pitchOffset) - this.camPitch;
        const turnRate = 0.5 + 2.2 * benchEase;
        const blend = 1 - Math.exp(-turnRate * dt);
        this.camYaw += turnYaw * blend;
        this.camPitch += tiltPitch * blend;
      } else {
        this.camYaw -= this.input.lookX;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + this.input.lookY, -0.98, 1.08);
        this.benchCamPitchOff *= Math.exp(-3.0 * dt);
      }

      const overlookOpen = this.world.ridgeExposure(this.playerPos);
      this._lastOpenness = overlookOpen;
      const baseFov = THREE.MathUtils.lerp(58, 62, overlookOpen);
      const targetFov = THREE.MathUtils.lerp(baseFov, this.benchCamFov, benchEase);
      if (Math.abs(this.currentFov - targetFov) > 0.05) {
        this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * (benchActive ? 2.2 : 2.6));
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }

      const targetHeight = this.isCrouching || this.isSliding ? 0.85 : THREE.MathUtils.lerp(1.18, 1.32, benchEase);
      this._baseTarget.set(this.playerPos.x, this.playerPos.y + targetHeight, this.playerPos.z);
      this.camLookTarget.lerp(this._baseTarget, Math.min(1, dt * (benchActive ? 7.5 : 15)));

      const skyTilt = Math.max(0, -this.camPitch - 0.06);
      const skyFrac = THREE.MathUtils.clamp(skyTilt / 0.92, 0, 1);
      // Raise the viewpoint independently of aim so a rail can frame a valley.
      const benchBoomPitch = (this.benchBoomPitch ?? 0.08) +
        THREE.MathUtils.clamp(this.benchCamPitchOff * 0.45, -0.12, 0.16);
      const boomPitch = THREE.MathUtils.lerp(Math.max(-0.06, this.camPitch), benchBoomPitch, benchEase);

      this._boomDir
        .set(
          Math.sin(this.camYaw) * Math.cos(boomPitch),
          Math.sin(boomPitch),
          Math.cos(this.camYaw) * Math.cos(boomPitch)
        )
        .normalize();

      const openDist = THREE.MathUtils.lerp(this.camDist, 8.0, overlookOpen);
      let desiredDist = THREE.MathUtils.lerp(openDist, 3.8, skyFrac * 0.85);
      desiredDist = THREE.MathUtils.lerp(desiredDist, this.benchCamDist, benchEase);

      // Fast bounding-sphere pre-filter: only raycast the ~3-6 occluders near Ada instead of all 130+ world meshes!
      this._nearbyOccluders.length = 0;
      const cx = this.camLookTarget.x;
      const cy = this.camLookTarget.y;
      const cz = this.camLookTarget.z;
      for (let i = 0; i < this.occluderBounds.length; i++) {
        const ob = this.occluderBounds[i];
        const dx = ob.center.x - cx;
        const dy = ob.center.y - cy;
        const dz = ob.center.z - cz;
        const maxR = ob.radius + desiredDist + 1.5;
        if (dx * dx + dy * dy + dz * dz <= maxR * maxR) {
          this._nearbyOccluders.push(ob.mesh);
        }
      }

      let occluded = false, indoors = Infinity;
      if (this._nearbyOccluders.length > 0) {
        this.camRaycaster.set(this.camLookTarget, this._boomDir);
        this.camRaycaster.near = 0.25;
        this.camRaycaster.far = desiredDist;
        const hits = this.camRaycaster.intersectObjects(this._nearbyOccluders, false);
        if (hits.length > 0) {
          desiredDist = Math.max(2.1, hits[0].distance - 0.45);
          occluded = true;
        }
        const wall = hits.find((hit) => !!(hit.object as THREE.Object3D & { isWall?: boolean }).isWall);
        if (wall) indoors = this._clearOf(wall);
      }

      // Terrain-aware boom march: pull camera in before the boom can enter a hillside slope
      const boomSteps = 8;
      for (let i = 1; i <= boomSteps; i++) {
        const d = (desiredDist * i) / boomSteps;
        const sx = cx + this._boomDir.x * d;
        const sy = cy + this._boomDir.y * d;
        const sz = cz + this._boomDir.z * d;
        const groundY = this.world.getGrottoGroundHeight(sx, sz);
        if (groundY !== null && sy < groundY + 0.55) {
          desiredDist = Math.max(1.8, d - 0.45);
          occluded = true;
          break;
        }
      }

      const zoomSpeed =
        occluded && desiredDist < this.currentCamDist
          ? 18
          : this.benchCamBlend > 0.01
            ? 4.2
            : desiredDist < this.currentCamDist
              ? 10
              : 6.5;
      this.currentCamDist += (desiredDist - this.currentCamDist) * Math.min(1, dt * zoomSpeed);

      // Rock and the walls of buildings are a hard limit. With one close behind, the camera rises over Ada instead.
      let room = Math.min(this.currentCamDist, indoors);
      for (let d = 0.15; d < this.currentCamDist + 0.3; d += 0.15) {
        if (this.world.inCliff(cx + this._boomDir.x * d, cy + this._boomDir.y * d, cz + this._boomDir.z * d)) {
          room = Math.min(room, Math.max(0, d - 0.45));
          break;
        }
      }
      // Enclose the entire near plane, including its corners at wide aspect ratios.
      const halfHeight = this.camera.near * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      const radius = Math.hypot(this.camera.near, halfHeight, halfHeight * this.camera.aspect);
      room = this.world.rock!.limit(this.camLookTarget, this._boomDir, room, radius);
      this.currentCamDist = Math.max(1.8, Math.min(this.currentCamDist, room));
      const rise = THREE.MathUtils.clamp(1 - room / 1.8, 0, 1);
      this.camRise = (this.camRise || 0) + (rise - (this.camRise || 0)) * Math.min(1, dt * 12);
      this._camPos.copy(this.camLookTarget).addScaledVector(this._boomDir, Math.min(room, this.currentCamDist));
      if (this.camRise > 0.01) {
        // As far as the roof, if she is under one
        let lift = 1.7 * this.camRise;
        this.camRaycaster.set(this._camPos, this._up);
        this.camRaycaster.near = 0;
        this.camRaycaster.far = lift + 1;
        const roof = this.camRaycaster.intersectObjects(this._nearbyOccluders, false).find((hit) => !!(hit.object as THREE.Object3D & { isWall?: boolean }).isWall);
        if (roof) lift = Math.min(lift, this._clearOf(roof));
        this._camPos.y += lift;
      }

      // Unconditional terrain clearance floor + platform clearance so camera can NEVER clip below ground!
      const terrainAtCam = this.world.getGrottoGroundHeight(this._camPos.x, this._camPos.z);
      const surfaceBelowCam = this._findSurfaceBelow(this._camPos.x, this._camPos.y + 3.0, this._camPos.z);
      let minCamY = -Infinity;
      if (terrainAtCam !== null) minCamY = Math.max(minCamY, terrainAtCam + 0.65);
      if (surfaceBelowCam !== null) minCamY = Math.max(minCamY, surfaceBelowCam + 0.65);
      if (this._camPos.y < minCamY) {
        this._camPos.y = minCamY;
      }

      this._fwdHoriz.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
      this._finalLook.copy(this.camLookTarget);
      this._finalLook.addScaledVector(this._fwdHoriz, 2.4 * this.camRise);
      if (skyTilt > 0.001) {
        const liftDist = 14.0;
        this._finalLook.x += this._fwdHoriz.x * liftDist * skyFrac;
        this._finalLook.z += this._fwdHoriz.z * liftDist * skyFrac;
        this._finalLook.y += Math.tan(skyTilt * 0.92) * liftDist;
      }

      // Smoothing can leave the pivot behind a corner. Recheck from Ada
      // herself after all vertical adjustments, including the terrain floor.
      const ray = this._boomDir.subVectors(this._camPos, this._baseTarget);
      const distance = ray.length();
      ray.normalize();
      const clear = this.world.rock!.limit(this._baseTarget, ray, distance, radius);
      this.camera.position.copy(this._baseTarget).addScaledVector(ray, clear);
      this.camera.lookAt(this._finalLook);
    }

    _step(dt: number, render = true) {
      if (this.input.settings?.open) return;
      this.elapsedTime += dt;

      this.input.setPlayerContext(Math.hypot(this.playerVel.x, this.playerVel.z));
      this.input.poll(dt);

      // Unlock Web Audio on first gamepad activity as well
      if (!this.sound.initialized && this.input.lastInputMode === 'gamepad' && (Math.hypot(this.input.moveX, this.input.moveZ) > 0.1 || this.input.hasLookInput || this.input.jumpPressed)) {
        this.sound.init();
      }

      // Advance dt-driven respawn timer
      if (this.respawning) this._advanceRespawn(dt);

      // Global shortcuts (Mute / Help)
      if (this.input.mutePressed) {
        this.sound.init();
        const muted = this.sound.toggleMute();
        this.ui.setMuted(muted);
      }
      if (this.hikers.active) {
        this.hikers.input(this.input);
        return;
      }
      if (this.input.helpPressed && !this.ui.noteOpen && !this.ui.mapOpen && !this.journal.open) {
        if (this.ui.helpOpen) this.ui.closeHelp();
        else this.ui.openHelp();
      }

      if (this.journal.open) {
        this.journal.input(this.input);
        this.ui.hideHint();
        return; // Freeze 3D rendering while reading the journal
      }
      if (this.input.journalPressed && !this.ui.isModalOpen()) {
        this._toggleJournal();
        if (!this.reach) return;
      }
      if (this.reach) {
        this._updateReach(dt);
        this.ui.hideHint();
        this.world.update(dt, this.elapsedTime, this.playerPos, this.sound, false, this.camera);
        if (render) this.renderer.render(this.scene, this.camera);
        return;
      }
      if (this.ui.noteOpen) {
        if (this.input.interactPressed || this.input.cancelPressed) {
          this.ui.closeNote();
        }
        this.ui.hideHint();
        return; // Freeze 3D rendering while reading a note
      } else if (this.ui.mapOpen) {
        const board = this.ui.activeMapData;
        if (this.input.mapStep && board?.trailMap) {
          board.trailMap.step(this.input.mapStep);
        } else if (this.input.jumpPressed && board?.note && !this.ui.mapPinnedNote.classList.contains('hidden')) {
          this._openPinnedNoteFromMap();
        } else if (this.input.interactPressed || this.input.cancelPressed) {
          this.ui.closeMap();
        }
        this.ui.hideHint();
        return; // Freeze 3D rendering while viewing the trail map
      } else if (this.ui.helpOpen) {
        if (this.input.cancelPressed) {
          this.ui.closeHelp();
        }
        this.ui.hideHint();
        return; // Freeze 3D rendering while viewing controls help
      } else {
        this._updatePlayer(dt);
      }

      if (this.hikers.active) this.ui.hideHint();
      else {
        this._updateContextualHints(dt);
        if (!this.ui.isModalOpen()) this.ui.updateToasts(dt);
      }

      this.level.update(dt, this.elapsedTime, this.playerPos);
      this.level.updateYardSwing?.(dt, this.playerPos, this.playerVel, this.isCrouching || this.isSliding ? .68 : 1.32);
      this._updateLake(dt);
      this.album.update(this.playerPos);
      this._updateCamera(dt);
      this.hikers.update(dt);
      this.world.update(dt, this.elapsedTime, this.playerPos, this.sound, false, this.camera);
      QA.Water.update(dt, this.camera.position, !!this.world.graph.insideCave(this.playerPos));
      if (render) QA.Water.stepWaves(this.renderer, dt, this.playerPos.x, this.playerPos.z, this.level.boat);
      this._updateDust(dt);

      if (this.elapsedTime - this._lastAmbienceCheck >= 0.12) {
        this._lastAmbienceCheck = this.elapsedTime;
        const { x, z } = this.playerPos;
        const falls = this.world.landscape.plan.falls;
        const waterAmb = QA.Water.sampleAmbience(x, z, falls);
        const shoreProx = 1 - THREE.MathUtils.smoothstep(this.world.graph.shore(x, z), 0, 17);
        const brookProx = Math.max(shoreProx * (0.75 + 0.45 * waterAmb.rapids), waterAmb.cascade);
        this.sound.updateAmbience(this._lastOpenness, brookProx, this.elapsedTime, Math.max(waterAmb.cascade, shoreProx * waterAmb.rapids * 0.55));
      }

      if (render) {
        this.renderer.render(this.scene, this.camera);
      }
    }

    _loop() {
      requestAnimationFrame(() => this._loop());

      // Pause all simulation & rendering when tab is hidden
      if (document.hidden) return;

      const now = performance.now();
      const elapsedMs = now - this.lastFrameTime;

      // Only throttle to 60fps if explicitly requested (?fps=60) or adaptive fallback engaged
      if (this._adaptiveCap60 && elapsedMs < 15.5) return;
      if (elapsedMs < 1.0) return;

      const dt = Math.min(0.05, elapsedMs / 1000);
      this.lastFrameTime = now;

      this._step(dt, true);

      // Lightweight adaptive high-refresh pacing: if a >60Hz device can't sustain smooth
      // high refresh (juddering between 10.5–15.2ms or >7.2ms JS/render work), lower the
      // resolution first, then lock cleanly to 60fps; unlock back to native refresh if work drops comfortably below 4.2ms.
      if (!this._forcedFpsCap && elapsedMs < 50) {
        const workMs = performance.now() - now;
        this._avgFrameIntervalMs = this._avgFrameIntervalMs * 0.92 + elapsedMs * 0.08;
        this._avgFrameWorkMs = this._avgFrameWorkMs * 0.92 + workMs * 0.08;

        // A 60 Hz screen that keeps missing frames gives up a little sharpness too.
        this._missedFrames = this._avgFrameIntervalMs > 18.5 ? (this._missedFrames || 0) + 1 : 0;
        if (this._missedFrames > 90) { this._missedFrames = 0; this._softenPicture(); }

        if (!this._adaptiveCap60) {
          const judderingHighHz = this._avgFrameIntervalMs > 10.5 && this._avgFrameIntervalMs < 15.2;
          if (judderingHighHz || this._avgFrameWorkMs > 7.2) {
            this._slowHighRefreshFrames++;
            if (this._slowHighRefreshFrames > 60 && QA.Water.state.quality > 0.45) {
              QA.Water.state.quality = Math.max(0.4, QA.Water.state.quality - 0.3);
              this._slowHighRefreshFrames = 0;
            } else if (this._slowHighRefreshFrames > 90 && this._softenPicture()) {
              this._slowHighRefreshFrames = 0;
            } else if (this._slowHighRefreshFrames > 90) {
              this._adaptiveCap60 = true;
              this._slowHighRefreshFrames = 0;
              this._fastCappedFrames = 0;
            }
          } else {
            this._slowHighRefreshFrames = Math.max(0, this._slowHighRefreshFrames - 2);
            if (this._avgFrameWorkMs < 4.2 && QA.Water.state.quality < 1.0) {
              QA.Water.state.quality = Math.min(1.0, QA.Water.state.quality + 0.002);
            }
          }
        } else {
          if (this._avgFrameWorkMs < 4.2) {
            this._fastCappedFrames++;
            if (this._fastCappedFrames > 240) {
              this._adaptiveCap60 = false;
              this._fastCappedFrames = 0;
            }
          } else {
            this._fastCappedFrames = 0;
          }
        }
      }
    }

    // Trade sharpness for speed. Returns false once there is none left to give.
    _softenPicture() {
      const ratio = this.renderer.getPixelRatio();
      if (ratio <= 1) return false;
      this.renderer.setPixelRatio(Math.max(1, ratio - .25));
      return true;
    }

  }

  return QuietAscentGame;
}
window.QuietAscent.QuietAscentGame = createMainModule();

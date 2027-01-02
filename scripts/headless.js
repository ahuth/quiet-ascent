// Headless game (macOS JavaScriptCore `jsc` or Node.js). Builds the real MountainWorld and
// Phase1Level without a renderer and exposes them as globalThis.headless.

(function () {
  // The real library, so what is checked here is the geometry the game draws.
  if (typeof load === 'function') load('node_modules/three/build/three.js');
  else globalThis.THREE = require('../node_modules/three/build/three.cjs');
  const { MathUtils, Vector3 } = globalThis.THREE;

  globalThis.document = {
    querySelector() { return null; },
    createElement() {
      return {
        width: 128,
        height: 128,
        getContext() {
          return {
            createRadialGradient() { return { addColorStop() {} }; },
            createLinearGradient() { return { addColorStop() {} }; },
            fillRect() {},
            fillText() {},
            clearRect() {},
            strokeRect() {},
            save() {},
            restore() {},
            drawImage() {},
          };
        },
      };
    },
  };

  globalThis.window = globalThis;
  window.addEventListener = () => {};

  const runFile = (file) => {
    if (typeof load === 'function') { load(file); return; }
    let src = require('fs').readFileSync(file, 'utf8');
    const mod = require('module');
    if (file.endsWith('.ts') && typeof mod.stripTypeScriptTypes === 'function') {
      src = mod.stripTypeScriptTypes(src);
    }
    require('vm').runInThisContext(src, { filename: file });
  };

  // Load landscape data with THREE hidden to guarantee level definitions stay pure data.
  const savedThree = globalThis.THREE;
  globalThis.THREE = undefined;
  for (const file of ['src/landscape.ts', 'src/woodland-2.ts', 'src/country.ts']) {
    runFile(file);
  }
  globalThis.THREE = savedThree;

  // Load the remaining modules in the order entry.ts gives, minus the browser-only ones.
  const files = ['placement', 'solids', 'rock-contact', 'faces', 'terrain', 'builder', 'landforms', 'cliffs', 'journal-map', 'journal', 'sketch', 'sketches', 'sketches-2', 'features', 'ravine', 'old-forest', 'buildings', 'lake', 'finds', 'paint', 'horizon', 'world', 'level', 'ui', 'main'].map(f => `src/${f}.ts`);
  for (const file of files) runFile(file);

  const QA = globalThis.QuietAscent;
  // Verify landscape authoring data contains no functions or Three.js objects.
  (function assertPureData(value, path) {
    if (value === null || typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') return;
    if (typeof value === 'function') throw new Error(`Landscape data contains a function at ${path}`);
    if (Array.isArray(value)) {
      value.forEach((v, i) => assertPureData(v, `${path}[${i}]`));
      return;
    }
    if (Object.getPrototypeOf(value) !== Object.prototype) {
      throw new Error(`Landscape data contains a non-plain object at ${path}`);
    }
    for (const [k, v] of Object.entries(value)) assertPureData(v, `${path}.${k}`);
  })(QA.landscape, 'landscape');
  const scene = new THREE.Scene();
  const world = new QA.MountainWorld(scene, null);
  const level = new QA.Phase1Level(scene, world, null);
  // Exercise movement and jump physics, without a renderer.
  const game = Object.create(QA.QuietAscentGame.prototype);
  const silent = new Proxy({}, { get: () => () => {} });
  Object.assign(game, {
    world, level, allWallColliders: [...level.wallColliders, ...world.wallColliders],
    _gridCellSize: 12, _wallGrid: new Map(), _platGrid: new Map(),
    _camFwd: new Vector3(), _camRight: new Vector3(), _inputDir: new Vector3(),
    camYaw: 0, ada: silent, sound: silent, ui: silent, knowledge: {}, record() {},
    _checkCampsitesAndInteractables() {}, _spawnDust() {}, _syncAdaVisuals() {},
  });
  game._buildSpatialGrids();
  globalThis.headless = { QA, scene, world, level, game, silent, Vector3, MathUtils };
})();

import type * as THREE_NS from 'three';

export interface BakedRegionChunk {
  index: number;
  file: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  cols: number;
  rows: number;
  minH: number;
  maxH: number;
}

export interface BakedManifest {
  version: number;
  hash: string;
  grid: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    cell: number;
    cols: number;
    rows: number;
    bMinX: number;
    bMinZ: number;
    bW: number;
    bH: number;
    bStep: number;
  };
  regions: BakedRegionChunk[];
  biomes: {
    file: string;
  };
  horizon: {
    file: string;
    n: number;
    step: number;
    minH: number;
    maxH: number;
  };
  regionMap: {
    file: string;
    size: number;
  };
}

export interface BakedWorldData {
  manifest: BakedManifest;
  terrain: {
    cols: number;
    rows: number;
    h: Float32Array;
    trailDist: Float32Array;
    trailWidth: Float32Array;
    canyon: Float32Array;
    faint: Uint8Array;
    live: Uint8Array;
    bMinX: number;
    bMinZ: number;
    bW: number;
    bH: number;
    bStep: number;
    canyonGrid: Float32Array;
    woodsGrid: Float32Array;
    meadowGrid: Float32Array;
  };
  horizon: {
    n: number;
    step: number;
    h: Float32Array;
  };
  regionMap: {
    size: number;
    data: Uint8Array;
  };
}

declare global {
  const THREE: typeof THREE_NS;
  namespace THREE {
    export type Box3 = THREE_NS.Box3;
    export type BufferAttribute = THREE_NS.BufferAttribute;
    export type BufferGeometry = THREE_NS.BufferGeometry;
    export type Camera = THREE_NS.Camera;
    export type CanvasTexture = THREE_NS.CanvasTexture;
    export type Color = THREE_NS.Color;
    export type ColorRepresentation = THREE_NS.ColorRepresentation;
    export type ConeGeometry = THREE_NS.ConeGeometry;
    export type DataTexture = THREE_NS.DataTexture;
    export type DirectionalLight = THREE_NS.DirectionalLight;
    export type DodecahedronGeometry = THREE_NS.DodecahedronGeometry;
    export type Euler = THREE_NS.Euler;
    export type FogExp2 = THREE_NS.FogExp2;
    export type Group = THREE_NS.Group;
    export type HemisphereLight = THREE_NS.HemisphereLight;
    export type InstancedBufferAttribute = THREE_NS.InstancedBufferAttribute;
    export type InstancedBufferGeometry = THREE_NS.InstancedBufferGeometry;
    export type InstancedMesh = THREE_NS.InstancedMesh;
    export type IUniform<T = unknown> = THREE_NS.IUniform<T>;
    export type Light = THREE_NS.Light;
    export type Line = THREE_NS.Line;
    export type Material = THREE_NS.Material;
    export type Matrix4 = THREE_NS.Matrix4;
    export type Mesh = THREE_NS.Mesh;
    export type MeshBasicMaterial = THREE_NS.MeshBasicMaterial;
    export type MeshLambertMaterial = THREE_NS.MeshLambertMaterial;
    export type MeshStandardMaterial = THREE_NS.MeshStandardMaterial;
    export type MeshToonMaterial = THREE_NS.MeshToonMaterial;
    export type Object3D = THREE_NS.Object3D;
    export type OctahedronGeometry = THREE_NS.OctahedronGeometry;
    export type OrthographicCamera = THREE_NS.OrthographicCamera;
    export type PerspectiveCamera = THREE_NS.PerspectiveCamera;
    export type Plane = THREE_NS.Plane;
    export type PointLight = THREE_NS.PointLight;
    export type Points = THREE_NS.Points;
    export type Quaternion = THREE_NS.Quaternion;
    export type Raycaster = THREE_NS.Raycaster;
    export type Scene = THREE_NS.Scene;
    export type ShaderMaterial = THREE_NS.ShaderMaterial;
    export type ShaderMaterialParameters = THREE_NS.ShaderMaterialParameters;
    export type Side = THREE_NS.Side;
    export type Sphere = THREE_NS.Sphere;
    export type Sprite = THREE_NS.Sprite;
    export type Texture = THREE_NS.Texture;
    export type Vector2 = THREE_NS.Vector2;
    export type Vector3 = THREE_NS.Vector3;
    export type Vector4 = THREE_NS.Vector4;
    export type WebGLRenderer = THREE_NS.WebGLRenderer;
    export type WebGLRenderTarget = THREE_NS.WebGLRenderTarget;
  }

  interface QuietAscentNamespace {
    random: typeof randomStream;
    seeded(x: number, z: number): () => number;
    canvas2D(canvas: HTMLCanvasElement, options?: CanvasRenderingContext2DSettings): CanvasRenderingContext2D;
    Placement: ReturnType<typeof createPlacement>;
    Solids: ReturnType<typeof createSolids>;
    RockContact: typeof RockContact;
    Moves: ReturnType<typeof movementProfile>;
    Pencil: ReturnType<typeof createDrawingTools>['Pencil'];
    Sketch: ReturnType<typeof createDrawingTools>['Sketch'];
    landscape: CountryPlan;
    woodland2: Woodland2Plan;
    TextureLibrary: ReturnType<typeof createTexturesModule>;
    SoundManager: ReturnType<typeof createAudioModule>;
    InputManager: ReturnType<typeof createControlsModule>;
    Figure: ReturnType<typeof createFigureModule>;
    Cast: ReturnType<typeof createCastModule>;
    AdaCharacter: ReturnType<typeof createAdaModule>;
    Terrain: ReturnType<typeof createTerrainModule>;
    Faces: ReturnType<typeof createFacesModule>;
    paint: ReturnType<typeof createPaintModule>;
    Water: ReturnType<typeof createWaterModule>;
    Strata: ReturnType<typeof createStrataModule>;
    Hidden: ReturnType<typeof createHiddenModule>;
    Horizon: ReturnType<typeof createHorizonModule>;
    SpatialRegistry: ReturnType<typeof createBuilderModule>['SpatialRegistry'];
    LevelGraph: ReturnType<typeof createBuilderModule>['LevelGraph'];
    WorldBuilder: ReturnType<typeof createBuilderModule>['WorldBuilder'];
    Basin: ReturnType<typeof createLandformsModule>['Basin'];
    Landforms: ReturnType<typeof createLandformsModule>['Landforms'];
    Cliffs: ReturnType<typeof createCliffsModule>;
    OldForest: ReturnType<typeof createOldForestModule>;
    LONG_GAP: ReturnType<typeof createRavineModule>;
    Flora: ReturnType<typeof createFloraModule>;
    Lake: ReturnType<typeof createLakeModule>;
    Site: ReturnType<typeof createBuildingsModule>;
    Features: ReturnType<typeof createFeaturesModule>;
    MountainWorld: ReturnType<typeof createWorldModule>;
    TrailMap: ReturnType<typeof createTrailMapModule>;
    Phase1Level: ReturnType<typeof createLevelModule>;
    sketches: ReturnType<typeof createSketchesModule>['sketches'];
    sketchParts: ReturnType<typeof createSketchesModule>['sketchParts'] & ReturnType<typeof createSketches2Module>;
    journalMap: ReturnType<typeof createJournalMapModule>;
    Journal: ReturnType<typeof createJournalModule>;
    Finds: ReturnType<typeof createFindsModule>;
    makeHiker: ReturnType<typeof createHikersModule>['makeHiker'];
    Hikers: ReturnType<typeof createHikersModule>['Hikers'];
    UIManager: ReturnType<typeof createUIModule>;
    QuietAscentGame: ReturnType<typeof createMainModule>;
    baked?: BakedWorldData | null;
    bakedReady?: Promise<BakedWorldData | null>;
  }

  interface Window {
    THREE: typeof THREE_NS;
    QuietAscent: QuietAscentNamespace;
    webkitAudioContext?: typeof AudioContext;
    game?: InstanceType<ReturnType<typeof createMainModule>>;
  }
}

declare global {
  type LandscapeValue = null | boolean | number | string | LandscapeValue[] | { [name: string]: LandscapeValue };
  type RegionPlan = {
    bounds: { minX: number, maxX: number, minZ: number, maxZ: number, cell: number };
    biomes: Record<string, [number, number, number][]>;
    trails: Record<string, number[][]>;
    [key: string]: LandscapeValue;
  };
  type Woodland2Plan = RegionPlan & {
    lakes: { level: number; pts: number[][]; depth: number; island: { x: number; z: number; r: number; y: number } }[];
    water: Record<string, { points: number[][]; marsh?: boolean }>;
    faint: string[];
    homes: { poles: number[][]; [key: string]: unknown };
    places: Record<string, number[]>;
    pier: { from: number[]; [key: string]: unknown };
    camps: { id?: number; name?: string; at?: number[]; [key: string]: unknown }[];
    splitRock?: { at: number[]; [key: string]: unknown };
  };
  type CountryPlan = RegionPlan & {
    regions?: RegionPlan[];
    falls: { x: number; z: number; pool: number; radius: number; lip: number; shelf?: number; out: number[]; [key: string]: unknown };
    jumpHint: { x: number; z: number; r: number };
    overlook: { x: number; z: number; y: number; r: number; [key: string]: unknown };
    tower: { x: number; z: number; y: number; r: number; [key: string]: unknown };
    camp: XZ & { [key: string]: unknown };
    start: XZ & { [key: string]: unknown };
    bridge: { from: number[]; to: number[]; y: number; width: number; sag: number; gaps: number[][]; [key: string]: unknown };
    gorges: Record<string, number[][]>;
    water: Record<string, { points: number[][]; marsh?: boolean }>;
    places?: Record<string, number[]>;
    lakes?: { level: number; pts: number[][]; depth: number; island: { x: number; z: number; r: number; y: number } }[];
    faint?: string[];
    homes?: { poles: number[][]; [key: string]: unknown };
    pier?: { from: number[]; [key: string]: unknown };
    camps?: { id?: number; name?: string; at?: number[]; [key: string]: unknown }[];
    splitRock?: { at: number[]; [key: string]: unknown };
  };
}

declare global {
  type XZ = { x: number, z: number };
  type RectDeck = { type: 'box', halfW: number, halfD: number, rotationY?: number, cut?: { start: number, end: number } };
  type Platform = (RectDeck | { type: 'cylinder', radius: number }) & {
    position: XZ, topY: number, height: number, surface?: string
  };
}

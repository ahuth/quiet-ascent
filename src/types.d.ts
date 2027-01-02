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
  const THREE: typeof THREE_NS & Record<string, any>;

  interface Window {
    THREE: typeof THREE_NS & Record<string, any>;
    QuietAscent: Record<string, any> & {
      baked?: BakedWorldData | null;
      bakedReady?: Promise<BakedWorldData | null>;
    };
    webkitAudioContext?: typeof AudioContext;
    game?: any;
    playtest?: any;
  }
}

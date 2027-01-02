import './three-global.ts';
import { preloadBakedWorld } from './baked.ts';

// Kick off parallel downloads & native gzip decompression of baked world chunks immediately
// while the rest of the application modules evaluate.
window.QuietAscent.bakedReady = preloadBakedWorld().then((data) => {
  window.QuietAscent.baked = data;
  return data;
});

import './random.ts';
import './canvas.ts';
import './textures.ts';
import './placement.ts';
import './solids.ts';
import './faces.ts';
import './builder.ts';
import './landscape.ts';
import './woodland-2.ts';
import './country.ts';
import './movement.ts';
import './terrain.ts';
import './landforms.ts';
import './cliffs.ts';
import './sketch.ts';
import './sketches.ts';
import './sketches-2.ts';
import './journal-map.ts';
import './journal.ts';
import './features.ts';
import './ravine.ts';
import './old-forest.ts';
import './buildings.ts';
import './lake.ts';
import './finds.ts';
import './audio.ts';
import './controls.ts';
import './figure.ts';
import './cast.ts';
import './ada.ts';
import './paint.ts';
import './water.ts';
import './strata.ts';
import './horizon.ts';
import './flora.ts';
import './hidden.ts';
import './rock-contact.ts';
import './world.ts';
import './trail-map.ts';
import './level.ts';
import './ui.ts';
import './hikers.ts';
import './main.ts';

// Only load playtest harness & console when ?playtest=1 or ?playtest=true is requested.
const params = new URLSearchParams(window.location.search);
const ptParam = params.get('playtest');
const isPlaytest = ptParam === 'true' || ptParam === '1';

async function boot() {
  if (isPlaytest) {
    await import('./playtest.ts');
    if (['true', '1'].includes(params.get('console') || '')) {
      await import('./playtest-console.ts');
    }
  }
  // Wait for parallel baked world chunks before constructing QuietAscentGame
  // (fast: fetches started at module evaluation time and decompress natively).
  if (window.QuietAscent.bakedReady) {
    await window.QuietAscent.bakedReady;
  }
  window.game = new window.QuietAscent.QuietAscentGame();
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => { void boot(); }, { once: true });
} else {
  void boot();
}

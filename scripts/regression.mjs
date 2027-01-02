import assert from 'node:assert/strict';
import * as THREE from 'three';

globalThis.window = globalThis;
await import('../src/three-global.ts');
await import('../src/placement.ts');
await import('../src/solids.ts');
await import('../src/rock-contact.ts');
const { Placement, RockContact, Solids } = window.QuietAscent;

const ground = { getGrottoGroundHeight: () => 1, getHazardWaterLevel: () => null };
const deck = { type: 'box', position: { x: 4, z: 3 }, topY: 5, height: .2,
  halfW: 2, halfD: 3, rotationY: .7, cut: { start: .3, end: -.1 } };
for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) {
  const { x, y, z } = Placement.pointOnPlatform(deck, { u, v });
  assert.equal(Placement.surfaceAt(ground, [deck], x, z).y, y);
  assert.equal(Placement.surfaceAt(ground, [deck], x, z, { maxY: 4 }).y, 1);
}
assert.throws(() => Placement.pointOnPlatform(deck, { u: 2 }));
const solids = new Solids();
solids.round(0, 0, .5, 1, 1.2);
solids.box(3, 2, 0, 1, 2, 1);
const wallColliders = [];
solids.settle(ground, { platforms: [], wallColliders });
assert.deepEqual(wallColliders.map(w => w.type), ['box']);
const rock = new RockContact();
const plane = new THREE.PlaneGeometry(20, 10);
rock.add(plane);
const V = THREE.Vector3;
const p = new V(-1, 0, -1);
rock.move(p, -2, 1, false);
assert.ok(p.z >= .35 && p.z < .6 && Math.abs(p.x + 1) < 1e-9, 'slide along a thin wall');
p.z = 2;
rock.move(p, -1, .35, true);
assert.equal(p.z, 2, 'back away from contact');
assert.ok(rock.limit(new V(0, 1, 1), new V(0, 0, -1), 8, .3) <= .7);

for (const fps of [30, 60, 120]) {
  const walker = new V(0, 0, 2);
  for (let i = 0; i < fps; i++) {
    const previous = walker.z;
    walker.z -= 6 / fps;
    rock.move(walker, 0, previous, false);
  }
  assert.ok(Math.abs(walker.z - .35) < 1e-6, 'wall contact at ' + fps + ' Hz');
}
console.log('PASS · platform anchors, solid selection, movement and camera contact');

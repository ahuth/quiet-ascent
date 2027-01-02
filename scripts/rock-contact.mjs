// Run with Node's TypeScript support. Exercise real Three.js triangles, including
// the weathering pass omitted by the lightweight headless renderer.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import './headless.js';
const { QA, world } = globalThis.headless;
globalThis.THREE = THREE;
await import('../src/rock-contact.ts');
await import('../src/strata.ts');
const rock = new QA.RockContact();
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

const graph = world.graph, { cols, rows } = graph.grid;
const { minX, minZ, cell } = graph.outline.bounds;
const pos = new THREE.BufferAttribute(new Float32Array(cols * rows * 3), 3);
const shore = new Float32Array(cols * rows);
for (let i = 0; i < shore.length; i++) {
  const x = minX + i % cols * cell, z = minZ + Math.floor(i / cols) * cell;
  pos.setXYZ(i, x, graph.grid.h[i], z);
  shore[i] = graph.outline.inside(x, z) ? graph.shore(x, z) : 30;
}
const { walls, taken } = QA.Strata.weather(graph, pos, new Float32Array(pos.array.length), shore);
const canyon = new QA.RockContact();
canyon.terrain({ taken, walls });
world.rock = canyon;
const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
const meshes = walls.map(g => new THREE.Mesh(g, material));
let hits = 0;
for (let x = 90; x <= 120; x++) for (let z = -110; z <= -75; z++) {
  const y = graph.getGroundHeight(x, z);
  if (y === null || graph.barred(x, z)) continue;
  for (const dx of [-1, 1]) {
    const origin = new V(x, y + 1.18, z), direction = new V(dx, 0, 0);
    const hit = new THREE.Raycaster(origin, direction, 0, 1.8).intersectObjects(meshes, false)[0];
    if (hit && hit.distance > .45 && hit.face.normal.y < .6) {
      const clear = canyon.limit(origin, direction, 6, .3);
      assert.ok(clear <= hit.distance - .3 + 1e-6, 'near plane stays in front of rendered rock');
      hits++;
      const end = new V(x + dx * 6, y, z);
      canyon.move(end, x, z, false);
      assert.ok(Math.abs(end.x - x) < 6, 'stop or slide at canyon wall');
    }
  }
}
assert.ok(hits > 0);
console.log(hits, 'close waterfall-area camera and movement checks passed');

// Compare footing to independent downward raycasts on both sides of the
// seam between the ordinary hillside and subdivided rock.
const ground = new THREE.BufferGeometry();
const indices = [];
for (let i = 0; i < taken.length; i++) {
  if (taken[i] || !graph.grid.live[i]) continue;
  if (pos.getX(i) < 49 || pos.getX(i) > 130 || pos.getZ(i) < -131 || pos.getZ(i) > -35) continue;
  indices.push(i, i + cols, i + 1, i + cols, i + cols + 1, i + 1);
}
ground.setAttribute('position', pos);
ground.setIndex(indices);
meshes.push(new THREE.Mesh(ground, material));
let samples = 0, buried = 0;
for (let x = 50.25; x < 130; x += 1.5) for (let z = -129.75; z < -35; z += 1.5) {
  if (graph.barred(x, z)) continue;
  const hit = new THREE.Raycaster(new V(x, 500, z), new V(0, -1, 0)).intersectObjects(meshes, false)[0];
  if (!hit) continue;
  if (hit.point.y > graph.getGroundHeight(x, z) + .5) buried++;
  assert.ok(Math.abs(hit.point.y - world.getGrottoGroundHeight(x, z)) < .0001, 'footing at ' + [x,z]);
  samples++;
}
assert.ok(buried > 0);
console.log(samples, 'ground checks passed, including', buried, 'previously buried positions');

type RockVector = import('three').Vector3;
type RockGeometry = import('three').BufferGeometry;
type IndexedRock = { position: import('three').BufferAttribute | import('three').InterleavedBufferAttribute, indices: ArrayLike<number> };
interface RockGround {
  getGroundHeight(x: number, z: number): number | null;
  outline: { bounds: { minX: number, minZ: number, cell: number } };
  grid: { cols: number };
}

// Index the final triangles, including the offsets carved into weathered rock.
// Each 3 m bucket stores index offsets grouped by geometry, not copies of vertices.
class RockContact {
  buckets = new Map<number, Map<IndexedRock, number[]>>();
  triangle = new THREE.Triangle();
  point = new THREE.Vector3();
  closest = new THREE.Vector3();

  // Weathered cells replace the regular grid. Keep every facet for footing,
  // including flat caps that should never block horizontal motion.
  surface = new Map<number, Map<IndexedRock, number[]>>();
  down = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));

  groundHeight(graph: RockGround, x: number, z: number) {
    const base = graph.getGroundHeight(x, z);
    if (base === null) return null;
    const bucket = this.surface.get(Math.floor(x / 3) * 4096 + Math.floor(z / 3));
    if (!bucket) return base;
    const { minX, minZ, cell } = graph.outline.bounds;
    const k = Math.floor((z - minZ) / cell) * graph.grid.cols + Math.floor((x - minX) / cell);
    // A carved face can extend across a cell edge. Take the upper surface
    // wherever it overlaps an ordinary grid triangle.
    let top = this.taken[k] ? -Infinity : base;
    const { a, b, c } = this.triangle;
    for (const [geometry, list] of bucket) {
      const pos = geometry.position, indices = geometry.indices;
      for (const i of list) {
        this.triangle.setFromAttributeAndIndices(pos, indices[i], indices[i+1], indices[i+2]);
        this.down.origin.set(x, Math.max(a.y, b.y, c.y) + 1, z);
        if (this.down.intersectTriangle(a, b, c, false, this.point)) top = Math.max(top, this.point.y);
      }
    }
    return top === -Infinity ? base : top;
  }

  taken: Uint8Array = new Uint8Array(0);

  terrain({ taken, walls }: { taken: Uint8Array, walls: RockGeometry[] }) {
    this.taken = taken;
    for (const g of walls) {
      this.add(g, this.surface);
      this.add(g);
    }
  }

  add(source: RockGeometry, buckets = this.buckets) {
    const position = source.getAttribute('position');
    const geometry = { position, indices: source.index?.array ?? Uint32Array.from({ length: position.count }, (_, i) => i) };
    const pos = geometry.position, indices = geometry.indices;
    const { a, b, c } = this.triangle;
    for (let i = 0; i < indices.length; i += 3) {
      this.triangle.setFromAttributeAndIndices(pos, indices[i], indices[i+1], indices[i+2]);
      // The heightfield handles walkable ground. Keep steep faces and overhangs.
      if (buckets === this.buckets && this.triangle.getNormal(this.closest).y > .6157) continue;
      for (let x = Math.floor(Math.min(a.x,b.x,c.x)/3); x <= Math.floor(Math.max(a.x,b.x,c.x)/3); x++)
        for (let z = Math.floor(Math.min(a.z,b.z,c.z)/3); z <= Math.floor(Math.max(a.z,b.z,c.z)/3); z++) {
          const key = x * 4096 + z;
          let bucket = buckets.get(key);
          if (!bucket) buckets.set(key, bucket = new Map());
          let list = bucket.get(geometry);
          if (!list) bucket.set(geometry, list = []);
          list.push(i);
        }
    }
  }

  // Whatever is drawn in these groups stops her exactly where it is seen to be,
  // however far it flares past the footprint its maker declared.
  gather(groups: Iterable<import('three').Object3D>) {
    for (const group of groups) {
      group.updateMatrixWorld(true);
      group.traverseVisible(mesh => {
        if (!(mesh instanceof THREE.Mesh)) return;
        const source = mesh.geometry, geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', source.attributes.position.clone().applyMatrix4(mesh.matrixWorld));
        geometry.setIndex(source.index);
        this.add(geometry);
      });
    }
  }

  // Walk the step in short pieces, and after each push her straight back out of any
  // face she has come too near. What is left of the step carries her along it.
  move(position: RockVector, prevX: number, prevZ: number, low: boolean) {
    const toX = position.x, toZ = position.z, heights = low ? [.43] : [.52, .86, 1.2];
    const length = Math.hypot(toX - prevX, toZ - prevZ), pieces = Math.max(1, Math.ceil(length / .15));
    // Every piece is as long as the first, however long she has been held, and
    // what the pushes have taken from the step is carried along beside it.
    let heldX = 0, heldZ = 0;
    position.x = prevX;
    position.z = prevZ;
    for (let piece = 0; piece < pieces; piece++) {
      const fromX = position.x, fromZ = position.z, before = this.press(position, heights).depth;
      const left = 1 - (piece + 1) / pieces;
      const aimX = toX - (toX - prevX) * left, aimZ = toZ - (toZ - prevZ) * left;
      position.x = aimX + heldX;
      position.z = aimZ + heldZ;
      let worst = this.press(position, heights);
      for (let pass = 0; pass < 8 && worst.depth > 1e-4; pass++) {
        position.x += worst.x * worst.depth;
        position.z += worst.z * worst.depth;
        worst = this.press(position, heights);
      }
      // A push only takes from her step. It never carries her farther than she was
      // going, so rock cannot drag her off a ledge while she stands still.
      const gone = Math.hypot(position.x - fromX, position.z - fromZ);
      if (gone > length / pieces + 1e-9) {
        const keep = length / pieces / gone;
        position.x = fromX + (position.x - fromX) * keep;
        position.z = fromZ + (position.z - fromZ) * keep;
        worst = this.press(position, heights);
      }
      // Caught in a cleft that closes on her: stay where she was rather than go in.
      if (worst.depth > Math.max(before, .03)) { position.x = fromX; position.z = fromZ; break; }
      heldX = position.x - aimX;
      heldZ = position.z - aimZ;
    }
  }

  // The face she is furthest into: how far she must go, level, to clear it and which way.
  pressed = { depth: 0, x: 0, z: 0 };
  press(position: RockVector, heights: number[], radius = .35) {
    const found = this.pressed, point = this.point, closest = this.closest;
    found.depth = 0;
    for (let x = Math.floor((position.x - radius) / 3); x <= Math.floor((position.x + radius) / 3); x++)
      for (let z = Math.floor((position.z - radius) / 3); z <= Math.floor((position.z + radius) / 3); z++) {
        const bucket = this.buckets.get(x * 4096 + z);
        if (!bucket) continue;
        for (const [geometry, list] of bucket) {
          const pos = geometry.position, indices = geometry.indices;
          for (const i of list) {
            this.triangle.setFromAttributeAndIndices(pos, indices[i], indices[i+1], indices[i+2]);
            for (const height of heights) {
              point.set(position.x, position.y + height, position.z);
              this.triangle.closestPointToPoint(point, closest);
              const dx = point.x - closest.x, dy = point.y - closest.y, dz = point.z - closest.z;
              const level = Math.hypot(dx, dz), depth = Math.sqrt(Math.max(0, radius * radius - dy * dy)) - level;
              if (depth <= found.depth || level < 1e-5) continue;
              found.depth = depth;
              found.x = dx / level;
              found.z = dz / level;
            }
          }
        }
      }
    return found;
  }

  // Advance in intervals shorter than the radius. Inflate each probe by half
  // the interval so even a glancing contact between probes is covered.
  limit(origin: RockVector, direction: RockVector, distance: number, radius: number) {
    const count = Math.ceil(distance / .15);
    if (!count) return distance;
    const step = distance / count, r = radius + step / 2;
    for (let n = 0; n < count; n++) {
      const p = this.point.copy(origin).addScaledVector(direction, (n + .5) * step);
      for (let x = Math.floor((p.x-r)/3); x <= Math.floor((p.x+r)/3); x++)
        for (let z = Math.floor((p.z-r)/3); z <= Math.floor((p.z+r)/3); z++) {
          const bucket = this.buckets.get(x * 4096 + z);
          if (!bucket) continue;
          for (const [geometry, list] of bucket) {
            const pos = geometry.position, indices = geometry.indices;
            for (const i of list) {
              this.triangle.setFromAttributeAndIndices(pos, indices[i], indices[i+1], indices[i+2]);
              this.triangle.closestPointToPoint(p, this.closest);
              if (p.distanceToSquared(this.closest) >= r*r) continue;
              return n * step;
            }
          }
        }
    }
    return distance;
  }
}
window.QuietAscent.RockContact = RockContact;

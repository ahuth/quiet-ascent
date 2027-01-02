// Index the final triangles, including the offsets carved into weathered rock.
// Each 3 m bucket stores index offsets grouped by geometry, not copies of vertices.
class RockContact {
  buckets = new Map<number, Map<any, number[]>>();
  triangle = new THREE.Triangle();
  point = new THREE.Vector3();
  closest = new THREE.Vector3();

  // Weathered cells replace the regular grid. Keep every facet for footing,
  // including flat caps that should never block horizontal motion.
  surface = new Map<number, Map<any, number[]>>();
  down = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));

  groundHeight(graph, x, z) {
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
      const pos = geometry.attributes.position, indices = geometry.index.array;
      for (const i of list) {
        this.triangle.setFromAttributeAndIndices(pos, indices[i], indices[i+1], indices[i+2]);
        this.down.origin.set(x, Math.max(a.y, b.y, c.y) + 1, z);
        if (this.down.intersectTriangle(a, b, c, false, this.point)) top = Math.max(top, this.point.y);
      }
    }
    return top === -Infinity ? base : top;
  }

  taken: Uint8Array;

  terrain({ taken, walls }) {
    this.taken = taken;
    for (const g of walls) {
      this.add(g, this.surface);
      this.add(g);
    }
  }

  add(geometry, buckets = this.buckets) {
    const pos = geometry.attributes.position, indices = geometry.index.array;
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

  origin = new THREE.Vector3();
  direction = new THREE.Vector3();
  normal = new THREE.Vector3();

  move(position, prevX, prevZ, low) {
    const start = this.origin.set(prevX, position.y, prevZ);
    const delta = this.direction;
    // Check the torso and head. Project the remaining step along the face.
    for (let pass = 0; pass < 3; pass++) {
      delta.set(position.x - start.x, 0, position.z - start.z);
      const length = delta.length();
      if (length < 1e-6) break;
      delta.divideScalar(length);
      let free = length;
      for (const height of low ? [.43] : [.52, .86, 1.2]) {
        start.y = position.y + height;
        free = this.limit(start, delta, free, .35, true);
      }
      start.addScaledVector(delta, free);
      if (free === length) break;
      const n = this.normal.setY(0).normalize();
      delta.addScaledVector(n, -delta.dot(n));
      position.x = start.x + delta.x * (length - free);
      position.z = start.z + delta.z * (length - free);
    }
    position.x = start.x;
    position.z = start.z;
  }

  // Advance in intervals shorter than the radius. Inflate each probe by half
  // the interval so even a glancing contact between probes is covered.
  limit(origin, direction, distance, radius, sliding = false) {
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
            const pos = geometry.attributes.position, indices = geometry.index.array;
            for (const i of list) {
              this.triangle.setFromAttributeAndIndices(pos, indices[i], indices[i+1], indices[i+2]);
              this.triangle.closestPointToPoint(p, this.closest);
              if (p.distanceToSquared(this.closest) >= r*r) continue;
              if (sliding) {
                // The closest point defines a separating plane. Moving parallel
                // to or away from it is safe even if already touching.
                this.triangle.closestPointToPoint(origin, this.closest);
                this.closest.subVectors(origin, this.closest);
                if (this.closest.dot(direction) >= -1e-8) continue;
                this.normal.copy(this.closest);
              }
              return n * step;
            }
          }
        }
    }
    return distance;
  }
}
window.QuietAscent.RockContact = RockContact;

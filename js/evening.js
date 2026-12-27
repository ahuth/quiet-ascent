// Optional late-summer art direction. Visit ?style=classic for the original lighting.
(function () {
  function lightValley(w) {
    const sky = w.skyUniforms;
    sky.topColor.value.setHex(0x414676);
    sky.midColor.value.setHex(0xd78691);
    sky.horizonColor.value.setHex(0xffcd89);
    sky.bottomColor.value.setHex(0xb68aa6);
    const direction = new THREE.Vector3(-0.22, 0.58, -1).normalize();
    sky.sunDir.value.copy(direction);
    w.sunDisc.position.copy(direction).multiplyScalar(410);
    w.sunDisc.material.color.setHex(0xffedb8);
    w.sunDisc.updateMatrix();

    // Rotate the fixed shadow footprint with the sun, keeping its long
    // axis along the trail. Each region reuses its shadows until Ada crosses the ridge.
    const sun = w.sunLight;
    sun.position.copy(sun.target.position).addScaledVector(direction, 195);
    sun.color.setHex(0xffb375);
    sun.intensity = 2.05;
    sun.shadow.mapSize.set(1024, 2048);
    Object.assign(sun.shadow.camera, { left: -88, right: 88, top: 136, bottom: -136, far: 365 });
    sun.shadow.camera.updateProjectionMatrix();
    w.skyLight.color.setHex(0xc6b9f2);
    w.skyLight.groundColor.setHex(0x765172);
    w.skyLight.intensity = 0.8;
    w.rimLight.color.setHex(0x988ad5);
    w.rimLight.intensity = 0.36;
    w.grottoFogColor.setHex(0xb18da6);
    w.revealFogColor.setHex(0xe5ad9e);
    w.currentFogColor.copy(w.grottoFogColor);
    w.scene.fog.color.copy(w.currentFogColor);
    w.valleyDensity = 0.008;
    w.overlookDensity = 0.0042;
    w.scene.fog.density = w.valleyDensity;

    for (const mat of [w.waterShaderMat, w.waterfallShaderMat].filter(Boolean)) {
      const u = mat.uniforms;
      u.uDeepColor.value.setHex(0x224565);
      (u.uShallowColor || u.uTopColor).value.setHex(0x649e99);
      u.uFoamColor.value.setHex(0xffdfb7);
    }
  }

  // A mipmapped tile of overlapping dry brush marks. Both scales stay
  // anchored to the terrain, including through camera orbits.
  function paintTile(random) {
    const size = 256;
    const data = new Uint8Array(size * size * 4).fill(128);
    for (let i = 0; i < 4200; i++) {
      const x = Math.floor(random() * size), y = Math.floor(random() * size);
      const width = 3 + Math.floor(random() * 16);
      const tone = 255 * random();
      for (let j = 0; j < width; j++) {
        const h = Math.ceil(Math.sin(Math.PI * j / width) * width * 0.22);
        for (let k = 0; k < h; k++) {
          const row = (y + k + Math.floor(j * 0.25)) % size;
          data[4 * (row * size + (x + j) % size)] = tone;
        }
      }
    }
    const tile = new THREE.DataTexture(data, size, size);
    tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
    tile.generateMipmaps = true;
    tile.minFilter = THREE.LinearMipmapLinearFilter;
    tile.magFilter = THREE.LinearFilter;
    tile.needsUpdate = true;
    return tile;
  }

  function paintSurfaces(w, level, tile) {
    const palette = [
      [w.matFoliageA, 0x53633a], [w.matFoliageB, 0x98923d], [w.matFoliageC, 0x294039],
      [w.matPineA, 0x213337], [w.matPineB, 0x344948], [w.matBark, 0x432838],
      [w.matGrassCap, 0x97933e], [w.matVine, 0x65652d], [w.matCliffSolid, 0x646078],
      [w.matBlossom, 0xcd493f], [w.matBlossomSoft, 0xff9671],
      [level.matGrassTop, 0xa6a14b], [level.matGrassLip, 0x626832],
      [level.matGrassTuft, 0xd2b45a], [level.matWood, 0x986043],
      [level.matDarkWood, 0x4b3035], [level.matCliffRock, 0x686078],
      [level.matDarkRock, 0x423853], [level.matRoof, 0xac4431],
    ];
    for (const [material, hex] of palette) material.color.setHex(hex);

    const colors = w.meadow.geometry.attributes.color;
    for (let i = 0; i < colors.count; i++) {
      const r = colors.getX(i), g = colors.getY(i), b = colors.getZ(i);
      if (g > r) colors.setXYZ(i, g * 0.82, g * 0.83, b * 0.84);
    }

    const paint = shader => {
      shader.uniforms.qaPaint = { value: tile };
      shader.vertexShader = 'varying vec3 qaWorld;\n' + shader.vertexShader.replace('#include <project_vertex>', `
        vec4 qaPoint = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          qaPoint = instanceMatrix * qaPoint;
        #endif
        qaWorld = (modelMatrix * qaPoint).xyz;
        #include <project_vertex>
      `);
      shader.fragmentShader = 'varying vec3 qaWorld;\nuniform sampler2D qaPaint;\n' +
        shader.fragmentShader.replace('#include <output_fragment>', `
          vec2 uvPaint = qaWorld.xz + qaWorld.y * vec2(0.53, 1.41);
          float broad = texture2D(qaPaint, uvPaint / 37.0).r - 0.5;
          float fine = texture2D(qaPaint, uvPaint.yx / 6.3).r - 0.5;
          float shade = 1.0 - smoothstep(0.035, 0.32, dot(outgoingLight, vec3(0.3, 0.6, 0.1)));
          outgoingLight *= 1.0 + 0.29 * broad + 0.18 * fine;
          outgoingLight += vec3(0.026, 0.012, 0.045) * shade;
          #include <output_fragment>
        `).replace('#include <fog_fragment>', `
          // A low veil of rose light separates successive canyon walls.
          float d = length(cameraPosition - qaWorld);
          float air = (1.0 - exp(-0.007 * max(0.0, d - 6.0))) * 0.55;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, air);
          #include <fog_fragment>
        `);
    };
    for (const mat of [w.meadow.material, w.matCliffRock, w.matCliffDark, ...palette.map(pair => pair[0])]) {
      mat.onBeforeCompile = paint;
    }
  }

  // Scatter directly on the rendered triangles so strokes follow the banks
  // and never hover over the stream. One batch for the whole valley floor.
  function seedMeadow(w, random) {
    const ground = w.meadow.geometry;
    const points = ground.attributes.position;
    const meta = w.meadow.userData || {};
    const vertDist = meta.vertDist || null;
    const vertSdf = meta.vertSdf || null;
    const vertInWater = meta.vertInWater || null;
    const positions = [], colors = [];
    const gold = new THREE.Color(0xe8bf58), green = new THREE.Color(0x596530);
    const blossom = new THREE.Color(), grass = new THREE.Color();
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < ground.index.count; i += 3) {
      const ia = ground.index.getX(i);
      a.fromBufferAttribute(points, ia);
      if (a.x < -30 || a.x > 56 || a.z > 102 || a.y < -0.2) continue;
      if (a.z < -336 && a.z > -374 && a.x < 1) continue;
      if (a.z < -164) {
        const inW = vertInWater ? vertInWater[ia] === 1 : w.getWaterLevel(a.x, a.z, a.y) !== null;
        if (inW) continue;
        const sdf = vertSdf ? vertSdf[ia] : w.graph.signedDistanceToPlayable(a.x, a.z);
        if (sdf > 3) continue;
      }
      if (Math.hypot(a.x + 8, a.z - 88) < 9.5) continue;
      const trailDist = vertDist ? vertDist[ia] : (w.distanceToTrail ? w.distanceToTrail(a.x, a.z) : Infinity);
      if (trailDist < 2.9) continue;
      b.fromBufferAttribute(points, ground.index.getX(i + 1));
      c.fromBufferAttribute(points, ground.index.getX(i + 2));
      const patch = Math.sin(a.x * 0.92 + a.z * 0.36) + Math.cos(a.z * 1.24);
      if (patch < -0.55 || random() < 0.34) continue;
      blossom.setHex(random() < 0.55 ? 0xf56146 : 0xffe6a0);
      for (let j = 0; j < 6; j++) {
        const u = Math.sqrt(random()), v = random() * u;
        const x = a.x * (1 - u) + b.x * (u - v) + c.x * v;
        const y = a.y * (1 - u) + b.y * (u - v) + c.y * v;
        const z = a.z * (1 - u) + b.z * (u - v) + c.z * v;
        if (y < -0.55) continue;
        const height = 0.11 + random() * 0.22 + patch * 0.05;
        const dx = 0.05 * Math.cos(j), dz = 0.05 * Math.sin(j);
        const tip = x + 0.38 * height;
        positions.push(x - dx, y - 0.05, z - dz, x + dx, y - 0.05, z + dz, tip, y + height, z);
        grass.copy(green).lerp(gold, random() * 0.7);
        colors.push(green.r, green.g, green.b, green.r, green.g, green.b, grass.r, grass.g, grass.b);
        if (patch > 0.6 && random() < 0.28) {
          positions.push(tip, y + height - 0.03, z, tip + 0.08, y + height + 0.08, z + dz,
            tip - 0.07, y + height + 0.05, z - dz);
          for (let k = 0; k < 3; k++) colors.push(blossom.r, blossom.g, blossom.b);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const field = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    field.receiveShadow = true;
    w.scene.add(field);
  }

  // Short angular sprays interrupt the round crowns, especially against the sky.
  function edgeCanopies(w, random) {
    const crowns = [...w._broadleafCanopyCastA, ...w._broadleafCanopyA,
      ...w._broadleafCanopyB, ...w._broadleafCanopyC];
    const sprigs = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
      new THREE.MeshToonMaterial(), crowns.length * 12);
    const sprig = new THREE.Object3D();
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    let index = 0;
    for (const crown of crowns) {
      for (let i = 0; i < 12; i++) {
        const y = random() * 1.6 - 0.65, r = Math.sqrt(1 - y * y);
        const a = i * 2.4 + random();
        sprig.position.set(r * Math.cos(a), y, r * Math.sin(a));
        sprig.rotation.set(0, -a, 0.7 * random() - 0.15);
        sprig.scale.set(0.16 + random() * 0.21, 0.12, 0.23);
        sprig.updateMatrix();
        sprigs.setMatrixAt(index, matrix.multiplyMatrices(crown, sprig.matrix));
        color.setHex(y < 0 ? 0x304331 : random() < 0.75 ? 0x7f8736 : 0xc09835);
        sprigs.setColorAt(index++, color);
      }
    }
    sprigs.receiveShadow = true;
    w.scene.add(sprigs);
  }

  function softenCampLights(level) {
    const scale = 0.88;
    for (const light of level.virtualLights) {
      // Only the map and letter lanterns share this brass light color.
      if (light.color.getHex() === 0xffcf6e || light.color.getHex() === 0xffa04a) {
        light.baseIntensity *= scale;
      }
    }
    for (const pool of level.lightPools) {
      pool.basePoolOpacity *= scale;
      pool.baseBeamOpacity *= scale;
    }
    level.scene.traverse(obj => {
      const mat = obj.material;
      if (mat && mat.map === level.lightPoolTex && mat.color.getHex() === 0xffb259) {
        mat.opacity *= scale;
      }
    });
  }

  window.QuietAscent.applyEvening = (world, level) => {
    let seed = 813;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    lightValley(world);
    softenCampLights(level);
    paintSurfaces(world, level, paintTile(random));
    seedMeadow(world, random);
    edgeCanopies(world, random);
  };
})();

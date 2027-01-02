// How the country is painted. Every natural surface mixes its colour from the same few
// inks, is lit by one low sun in flat bands, and sits in the same layered air.
//  - `paint(body)` makes a material. The body picks the colour `c` and the normal `n`.
//  - Shadows are cast once, when the level stands, because nothing that casts one moves.
// Colours are written as they appear on screen, so there is no grading afterwards.
function createPaintModule(QA: Window['QuietAscent']) {
  const SUN = new THREE.Vector3(-.78, .62, -.42).normalize();
  const f = (v: number) => Number(v).toFixed(4);
  const { regions = [], bounds: plan } = QA.landscape;
  // The square that the region map covers, a little past the ground on every side.
  const TEXEL = 490 / 256, CELLS = Math.ceil((Math.max(plan.maxX - plan.minX, plan.maxZ - plan.minZ) + 24) / TEXEL / 32) * 32;
  const SPAN = CELLS * TEXEL, CENTER = [(plan.minX + plan.maxX) / 2, (plan.minZ + plan.maxZ) / 2];
  const falls = QA.landscape.falls;
  const LAMP = [falls.x - 18.2 * falls.out[0] + 1.5 * falls.out[1], falls.pool + .9, falls.z - 18.2 * falls.out[1] - 1.5 * falls.out[0]].map(f);

  // A table of random numbers. The sampler blends them, so noise costs one read.
  function grain() {
    const data = new Uint8Array(256 * 256 * 4);
    let a = 4711;
    for (let i = 0; i < data.length; i++) { a = Math.imul(a ^ a >>> 15, 0x2c1b3c6d) + 0x6d2b79f5 | 0; data[i] = (a ^ a >>> 13) >>> 8; }
    const t = new THREE.DataTexture(data, 256, 256, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  }

  interface PaintUniforms {
    [key: string]: THREE.IUniform<unknown>;
    time: THREE.IUniform<number>;
    grain: THREE.IUniform<THREE.DataTexture | null>;
    region: THREE.IUniform<THREE.Texture | null>;
    plants: THREE.IUniform<THREE.Texture | null>;
    leaves: THREE.IUniform<THREE.Texture | null>;
    shadowOn: THREE.IUniform<number>;
    ada: THREE.IUniform<THREE.Vector3>;
  }

  const uniforms: PaintUniforms = {
    time: { value: 0 }, grain: { value: null }, region: { value: null }, plants: { value: null }, leaves: { value: null },
    shadowOn: { value: 0 }, ada: { value: new THREE.Vector3() },
  };
  const sunMatrices: THREE.Matrix4[] = [];

  // Each region has the sun cast over it separately, so none has softer shadows for the others.
  regions.forEach((_: unknown, i: number) => {
    const mat = new THREE.Matrix4();
    sunMatrices.push(mat);
    uniforms['sunMap' + i] = { value: null };
    uniforms['sunMatrix' + i] = { value: mat };
  });

  const common = `
    precision highp sampler2DShadow;
    uniform sampler2D grain, region;
    ${regions.map((_: unknown, i: number) => `uniform highp sampler2DShadow sunMap${i}; uniform mat4 sunMatrix${i};`).join(' ')} uniform float shadowOn, time;
    const vec3 SUN=vec3(${SUN.toArray().map(f)});
    vec2 mapUv(vec2 a){ return (a-vec2(${CENTER.map(f)}))/${f(SPAN)}+.5; }
    float hash(vec2 a){ vec3 q=fract(vec3(a.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    float noise(vec2 a){ vec2 i=floor(a),f=fract(a); return textureLod(grain,(i+f*f*(3.-2.*f)+.5)/256.,0.).r; }
    // The edge of a brush mark: nearly hard, but never finer than a pixel.
    #ifdef BRUSH
    float edge(float v,float at,float soft){ soft=max(soft*.42,fwidth(v)*.75); return smoothstep(at-soft,at+soft,v); }
    #else
    float edge(float v,float at,float soft){ return smoothstep(at-soft,at+soft,v); }
    #endif
    // 1 in sun, 0 in shade. Slow clouds darken whole hillsides.
    float cloudLight(vec3 p){
      float cloud=noise(p.xz*.0042-vec2(time*.007,time*.003))*.7+noise(p.xz*.013-vec2(time*.012,0.))*.3;
      return 1.-.50*edge(cloud,.68,.045);
    }
    float sunlight(vec3 p,vec3 n,float soft){
      float lit=cloudLight(p);
      if(shadowOn<.5) return lit;
      vec4 at=vec4(p+n*.14+SUN*.08,1.); vec3 s; float k=soft/4096.;
      ${regions.map((_: unknown, i: number) => `s=(sunMatrix${i}*at).xyz;
      if(all(lessThan(abs(s-.5),vec3(.499)))) return lit*smoothstep(.22,.78,(texture(sunMap${i},s+vec3(-.7,-.35,0)*k)+texture(sunMap${i},s+vec3(.35,-.75,0)*k)+texture(sunMap${i},s+vec3(.75,.35,0)*k)+texture(sunMap${i},s+vec3(-.35,.75,0)*k))*.25);`).join('\n      ')}
      return lit;
    }
    // Lightweight 1-tap shadow test (no cloud noise) for flanking volumetric checks.
    float sunShadow1(vec3 p){
      if(shadowOn<.5) return 1.;
      vec4 at=vec4(p+SUN*.08,1.); vec3 s;
      ${regions.map((_: unknown, i: number) => `s=(sunMatrix${i}*at).xyz;
      if(all(lessThan(abs(s-.5),vec3(.499)))) return texture(sunMap${i},s);`).join('\n      ')}
      return 1.;
    }
    // Two flat tones and a thin warm one where the sun strikes square. Shade is blue
    // under the trees and plum in the canyon, and never black.
    vec3 cel(vec3 c,vec3 n,float beam,float hollow,vec4 area){
      float ndl=dot(n,SUN);
      #ifdef BRUSH
      ndl+=.16*(noise(vec2(p.x+.4*p.y,p.z-.7*p.y)*1.5)-.5); // Light ends in a brush mark, even on a gentle slope.
      #endif
      float lit=edge(ndl,.06,.07)*beam, high=edge(ndl,.66,.08)*beam;
      vec3 shade=mix(mix(vec3(.60,.69,.80),vec3(.76,.70,.72),area.b),vec3(.78,.64,.70),area.g)*(.90+.16*n.y)*mix(.66,1.,hollow);
      return c*mix(shade,mix(vec3(.97,.94,.90),vec3(1.10,1.04,.92),high)*mix(.86,1.,hollow),lit);
    }
    // Same as cel(c, n, sunlight(p, n, soft), hollow, area), skipping shadow & cloud reads on faces turned away from the sun.
    vec3 celSun(vec3 c,vec3 n,vec3 p,float soft,float hollow,vec4 area){
      float ndl=dot(n,SUN);
      #ifdef BRUSH
      ndl+=.16*(noise(vec2(p.x+.4*p.y,p.z-.7*p.y)*1.5)-.5);
      #endif
      float lit=edge(ndl,.06,.07), high=edge(ndl,.66,.08);
      if(lit>.001){ float beam=sunlight(p,n,soft); lit*=beam; high*=beam; }
      vec3 shade=mix(mix(vec3(.60,.69,.80),vec3(.76,.70,.72),area.b),vec3(.78,.64,.70),area.g)*(.90+.16*n.y)*mix(.66,1.,hollow);
      return c*mix(shade,mix(vec3(.97,.94,.90),vec3(1.10,1.04,.92),high)*mix(.86,1.,hollow),lit);
    }
    // The sky where it meets the land: gold towards the sun, rose and lilac away from it.
    vec3 horizonInk(vec3 v){
      float s=dot(normalize(v.xz+1e-5),normalize(SUN.xz))*.5+.5;
      return mix(vec3(.80,.74,.84),vec3(1.,.85,.64),s*s*(3.-2.*s));
    }
    // Air gathers in the valleys, so each ridge stands clear of the one behind it.
    vec3 air(vec3 c,vec3 p){
      vec3 v=p-cameraPosition; float d2=dot(v,v);
      if(d2<=900.) return c;
      float d=sqrt(d2);
      float low=exp(-max(p.y-8.,0.)*.011);
      float a=1.-exp(-(d-30.)*(.00036+.00205*low*exp(-d*.0006)));
      vec3 haze=mix(vec3(.47,.64,.73),vec3(.60,.64,.79),smoothstep(60.,600.,d));
      haze=mix(haze,horizonInk(v),smoothstep(260.,2600.,d)*.92);
      return mix(c,haze,a);
    }
    // Lantern light in the cave, which is otherwise dark.
    vec3 lamp(vec3 c,vec3 p,float open){
      if(open>.999) return c;
      vec3 q=p-vec3(${LAMP}); float in_=(1.-smoothstep(9.,13.,length(q.xz)))*(1.-smoothstep(3.,6.,q.y))*(1.-open);
      return c*mix(vec3(1.),vec3(.42,.46,.66)+vec3(2.3,1.55,.85)*exp(-dot(q,q)*.045),in_);
    }
    // Open ground. Each area has one colour, in two close tones that change over tens of
    // metres, so the ground is a quiet field for whatever stands on it.
    vec3 turf(vec2 a,vec4 area){
      vec2 w=a+9.*vec2(noise(a*.05),noise(a*.05+40.));
      float t=edge(noise(w*.032)*.8+noise(a*.21)*.2,.5,.035);
      vec3 open=mix(vec3(.40,.54,.30),vec3(.47,.60,.33),t), high=mix(vec3(.50,.61,.42),vec3(.57,.67,.46),t);
      vec3 wood=mix(vec3(.31,.50,.31),vec3(.38,.57,.33),t), gold=mix(vec3(.75,.65,.34),vec3(.83,.72,.39),t), sand=mix(vec3(.91,.64,.43),vec3(.96,.72,.49),t);
      open=mix(open,high,1.-smoothstep(-132.,-100.,a.y));
      // Over the pass the forest floor is old: cushions of moss, and needles lying where little grows.
      float old=area.a*(1.-smoothstep(-250.,-215.,a.y));
      if(old>.01){
        float litter=edge(noise(w*.085+17.)*.75+noise(a*.6)*.25,.60,.05), cushion=edge(noise(a*.28+71.)*.7+noise(a*1.3)*.3,.60,.05);
        wood=mix(wood,mix(wood,vec3(.47,.66,.32),.75),cushion*old);
        wood=mix(wood,mix(vec3(.47,.41,.30),vec3(.55,.46,.32),edge(noise(a*2.2),.55,.08)),litter*(1.-cushion)*.62*old);
      }
      return mix(mix(mix(open,wood,area.a),gold,area.b),sand,area.g);
    }
    // Bedded rock: slate in the woods, red sandstone in the canyon. A few broad beds run
    // through the whole country at one tilt. The shape of the rock does the rest.
    vec3 rock(vec3 q,vec3 n,float warm){
      float bed=q.y+.05*q.x-.035*q.z+2.6*(noise(q.xz*.035)-.5), brush=noise(vec2(q.x+q.z,q.y)*vec2(.22,.5));
      float t=edge(noise(vec2(bed*.15,5.1))+.14*(brush-.5),.48,.05);
      vec3 hot=mix(vec3(.88,.54,.38),vec3(.97,.70,.47),t); hot=mix(hot,vec3(.74,.38,.31),edge(noise(vec2(bed*.42,9.)),.78,.03)*.6);
      vec3 c=mix(mix(vec3(.61,.59,.60),vec3(.72,.69,.67),t),hot,warm);
      // Each face takes one of three flat tones from the way it is turned, in sun and shade alike.
      float turned=dot(n,vec3(-.48,.60,.64))+.10*(brush-.5);
      turned=(edge(turned,.02,.03)+edge(turned,.52,.03))*.5;
      turned=mix(turned,.6,warm*.7); // The canyon has its stripes, so it needs less.
      c*=mix(vec3(.82,.84,.91),vec3(1.12,1.08,1.01),turned);
      // Here and there two beds part along a thin dark seam.
      #ifdef BRUSH
      float course=bed*.43+.10*brush, seam=abs(fract(course)-.5), fine=1.-smoothstep(.03,.16,fwidth(course));
      float parted=(1.-edge(seam,.026,.02))*edge(noise(vec2((q.x-q.z)*.11,floor(course)*7.3)),.80,.08);
      c*=1.-fine*parted*mix(.20,.11,warm);
      #endif
      return c;
    }
    vec3 moss(vec2 a){ return mix(vec3(.33,.47,.27),vec3(.41,.55,.30),edge(noise(a*.35),.5,.06)); }
  `;
  const tail = `
    c=lamp(c,p,area.r);
    gl_FragColor=vec4(air(c,p),1.);
  `;

  const vertCommon = `
    uniform float time;
    float hash(vec2 a){ vec3 q=fract(vec3(a.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  `;

  interface PaintOptions extends THREE.ShaderMaterialParameters {
    declare?: string;
    vertex?: string;
    head?: string;
    early?: string;
    finish?: string;
  }

  // `vertex` may move p. `early` runs before anything costly, to discard or to finish.
  function paint(body: string, { declare = '', vertex = '', head = '', early = '', finish = tail, ...options }: PaintOptions = {}) {
    return new THREE.ShaderMaterial({
      uniforms, vertexColors: true, side: THREE.DoubleSide, ...options,
      vertexShader: `
        varying vec3 p, ink, bed; varying vec2 st;
        ${vertCommon}${declare}
        void main(){
          p=(modelMatrix*vec4(position,1.)).xyz; bed=mat3(modelMatrix)*normal; ink=color; st=uv;
          ${vertex}
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader: `
        #define BRUSH
        varying vec3 p, ink, bed; varying vec2 st;
        uniform sampler2D plants, leaves;
        vec3 c, n; // What the surface is, and which way it faces.
        ${common}${head}
        void main(){
          ${early}
          vec4 area=texture2D(region,mapUv(p.xz)); float warm=area.g;
          c=ink; n=vec3(0.,1.,0.);
          ${body}
          ${finish}
        }`,
    });
  }
  // The flat face under this pixel, turned towards the eye, softened by `k` of the
  // mesh's own normal. Blocks have hard corners and boulders do not.
  const face = (k = 0) => `
    n=normalize(cross(dFdx(p),dFdy(p))); if(dot(n,cameraPosition-p)<0.) n=-n;
    ${k ? `if(dot(bed,bed)>.2){ vec3 own=normalize(bed); if(dot(own,n)<0.) own=-own; n=normalize(mix(n,own,${f(k)})); }` : ''}`;

  // ------------------------------------------------------------------ SHADOWS
  const SIZE = 4096;
  function depthTarget(size: number) {
    const t = new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RedFormat });
    t.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
    t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.LinearFilter;
    return t;
  }
  // Let the GPU compare and blend depths itself.
  function comparing(renderer: THREE.WebGLRenderer, texture: THREE.Texture) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    renderer.state.activeTexture(gl.TEXTURE0);
    const props = renderer.properties.get(texture) as { __webglTexture?: WebGLTexture };
    renderer.state.bindTexture(gl.TEXTURE_2D, props.__webglTexture ?? null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    renderer.state.unbindTexture();
  }
  // Until the sun has been cast, a blank map keeps the sampler valid.
  function prepare(renderer: THREE.WebGLRenderer) {
    uniforms.grain.value = grain(); uniforms.shadowOn.value = 0;
    const none = depthTarget(1);
    renderer.setRenderTarget(none); renderer.clear(); renderer.setRenderTarget(null);
    comparing(renderer, none.depthTexture);
    regions.forEach((_: unknown, i: number) => {
      sunMatrices[i].identity();
      uniforms['sunMatrix' + i].value = sunMatrices[i];
      uniforms['sunMap' + i].value = none.depthTexture;
    });
  }
  // A view from the sun that just holds a region, from its lowest ground to its highest.
  function sunOver({ minX, maxX, minZ, maxZ }: { minX: number; maxX: number; minZ: number; maxZ: number }) {
    const centre = new THREE.Vector3((minX + maxX) / 2, 30, (minZ + maxZ) / 2), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 10);
    cam.position.copy(centre).addScaledVector(SUN, 10); cam.lookAt(centre); cam.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const half = [0, 0, 0];
    for (const x of [minX, maxX]) for (const z of [minZ, maxZ]) for (const y of [-22, 82]) {
      const v = new THREE.Vector3(x, y, z).sub(centre);
      [right, up, SUN].forEach((axis, i) => { half[i] = Math.max(half[i], Math.abs(v.dot(axis))); });
    }
    const depth = half[2] + 90;
    cam.left = -half[0]; cam.right = half[0]; cam.top = half[1]; cam.bottom = -half[1]; cam.far = depth * 2;
    cam.position.copy(centre).addScaledVector(SUN, depth); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    return cam;
  }
  // Draw the whole level once from the sun using lightweight depth-only shaders. `skip` names what moves.
  function castShadows(renderer: THREE.WebGLRenderer, scene: THREE.Scene, _world: unknown, skip: THREE.Object3D[]) {
    const hidden: THREE.Object3D[] = [], swapped: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [], moves = new Set<THREE.Object3D>();
    for (const root of skip) root.traverse((o: THREE.Object3D) => moves.add(o));
    scene.updateMatrixWorld(true);
    const depthOpaque = new THREE.ShaderMaterial({
      colorWrite: false, side: THREE.DoubleSide,
      vertexShader: `void main(){ vec4 p=vec4(position,1.);
        #ifdef USE_INSTANCING
        p=instanceMatrix*p;
        #endif
        gl_Position=projectionMatrix*modelViewMatrix*p; }`,
      fragmentShader: 'void main(){}',
    });
    scene.traverse((o: THREE.Object3D) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite || o instanceof THREE.Line || o instanceof THREE.Points) || !o.visible) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (o instanceof THREE.Sprite || moves.has(o) || o.userData.noShadow || m.transparent || m.opacity < 1) { hidden.push(o); o.visible = false; }
      else if (o instanceof THREE.Mesh) { swapped.push([o, o.material]); o.material = (o.userData.shadowMaterial as THREE.Material | undefined) || depthOpaque; }
    });
    regions.forEach(({ bounds: b }: { bounds: { minX: number; maxX: number; minZ: number; maxZ: number } }, i: number) => {
      const cam = sunOver(b), target = depthTarget(SIZE);
      renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null);
      comparing(renderer, target.depthTexture);
      sunMatrices[i].set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      uniforms['sunMap' + i].value = target.depthTexture;
    });
    uniforms.shadowOn.value = 1;
    for (const [o, m] of swapped) o.material = m;
    for (const o of hidden) o.visible = true;
    depthOpaque.dispose();
  }

  return Object.assign(paint, { SUN, SPAN, CENTER, CELLS, uniforms, common, face, prepare, castShadows });
}
window.QuietAscent.paint = createPaintModule(window.QuietAscent);

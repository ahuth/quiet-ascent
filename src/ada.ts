// Player Character: Ada — adult climber with flowing dark wavy hair, explorer backpack & bedroll
// Animations: Idle, Run, Crouch, Jump, Long Jump (with stylized white wind trail), and Ledge Clamber
function createAdaModule() {

  type Group = import('three').Group;
  type CharacterTextures = { toonRamp: import('three').Texture, toonRampSoft: import('three').Texture, softShadowTex: import('three').Texture };
  interface Pose {
    horizSpeed: number; vy: number; grounded: boolean; crouching: boolean; sliding: boolean;
    longJumping: boolean; clambering: boolean; sitBlend?: number; splashTime?: number | null;
  }
  class AdaCharacter {
    scene: import('three').Scene;
    textures: CharacterTextures;
    group: Group;
    bodyPivot: Group;
    animTime: number; squash: number; crouchBlend: number; slideTilt: number;
    maxTrailPoints: number; trailCount: number;
    trailPool: import('three').Vector3[];
    _rowed = false;
    wavyStrands: {pivot: Group, angle: number, phase: number}[] = [];
    bookHalves: Group[] = [];
    dropShadow!: import('three').Mesh<import('three').BufferGeometry, import('three').MeshBasicMaterial>;
    trailLine!: import('three').Line<import('three').BufferGeometry, import('three').LineBasicMaterial>;
    leftLeg!: Group;
    leftKnee!: Group;
    leftFoot!: Group;
    rightLeg!: Group;
    rightKnee!: Group;
    rightFoot!: Group;
    torso!: Group;
    scarfTail!: Group;
    leftArm!: Group;
    book!: Group;
    rightArm!: Group;
    walkingStick!: Group;
    headGroup!: Group;
    hairGroup!: Group;
    constructor(scene: import('three').Scene, textures: CharacterTextures) {
      this.scene = scene;
      this.textures = textures;
      this.group = new THREE.Group();
      this.bodyPivot = new THREE.Group();
      this.group.add(this.bodyPivot);

      this.animTime = 0;
      this.squash = 1;
      this.crouchBlend = 0;
      this.slideTilt = 0;

      // Stylized white wind ribbon trail for Long Jumps (pre-allocated pool for zero GC)
      this.maxTrailPoints = 18;
      this.trailPool = [];
      for (let i = 0; i < this.maxTrailPoints; i++) {
        this.trailPool.push(new THREE.Vector3());
      }
      this.trailCount = 0;

      this._buildModel();
      // Ada uses her dedicated crisp stylized dropShadow decal, so skip dynamic 3D shadow-casting on her sub-meshes
      // (allows the world directional shadow map to stay static throughout the climb without leaving ghost shadows!)
      this.bodyPivot.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.castShadow = false;
      });
      this._buildDropShadow(scene);
      this._buildJumpTrail(scene);
      scene.add(this.group);
    }

    // Build a smooth tapered S-wave hair ribbon/strand along a 3D curve (no spheres!)
    _createWavyStrandGeometry(points: import('three').Vector3[], baseRadiusX: number, baseRadiusZ: number, tubularSegs = 16, radialSegs = 7) {
      const curve = new THREE.CatmullRomCurve3(points);
      const frames = curve.computeFrenetFrames(tubularSegs, false);
      const positions = [];
      const indices = [];

      for (let i = 0; i <= tubularSegs; i++) {
        const t = i / tubularSegs;
        const p = curve.getPointAt(t);
        const N = frames.normals[i];
        const B = frames.binormals[i];

        // Smooth organic taper: full near root/mid, gently narrowing to a soft wavy point at tip
        const widthProfile = Math.sin(Math.pow(t, 0.55) * Math.PI * 0.88 + 0.16);
        const tipTaper = 1 - Math.pow(t, 2.2) * 0.82;
        const rx = Math.max(0.006, baseRadiusX * widthProfile * tipTaper);
        const rz = Math.max(0.005, baseRadiusZ * widthProfile * tipTaper);

        for (let j = 0; j <= radialSegs; j++) {
          const theta = (j / radialSegs) * Math.PI * 2;
          const cos = Math.cos(theta) * rx;
          const sin = Math.sin(theta) * rz;
          positions.push(
            p.x + cos * N.x + sin * B.x,
            p.y + cos * N.y + sin * B.y,
            p.z + cos * N.z + sin * B.z
          );
        }
      }

      const ringStride = radialSegs + 1;
      for (let i = 0; i < tubularSegs; i++) {
        for (let j = 0; j < radialSegs; j++) {
          const a = i * ringStride + j;
          const b = (i + 1) * ringStride + j;
          const c = (i + 1) * ringStride + (j + 1);
          const d = i * ringStride + (j + 1);
          // Outward-facing winding (B x T = +N) so curls catch sunlight & cel-shading properly
          indices.push(a, d, b);
          indices.push(b, d, c);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    }

    _buildModel() {
      const ramp = this.textures ? this.textures.toonRamp : null;
      const rampSoft = this.textures ? this.textures.toonRampSoft : null;

      // Crisp untextured Wind Waker HD cel-soft shading on Ada, with real metallic brass accents!
      const matSkin = new THREE.MeshToonMaterial({ color: 0xf1bc98, gradientMap: rampSoft });
      const matNose = new THREE.MeshToonMaterial({ color: 0xe8ab85, gradientMap: rampSoft });
      const matHair = new THREE.MeshToonMaterial({ color: 0x3b2316, gradientMap: rampSoft });
      const matBrow = new THREE.MeshToonMaterial({ color: 0x2c1a10, gradientMap: rampSoft });
      const matTunic = new THREE.MeshToonMaterial({ color: 0xf6f7f2, gradientMap: rampSoft });
      const matVest = new THREE.MeshToonMaterial({ color: 0x247875, gradientMap: rampSoft });
      const matScarf = new THREE.MeshToonMaterial({ color: 0xeb4d60, gradientMap: rampSoft });
      const matPants = new THREE.MeshToonMaterial({ color: 0x283045, gradientMap: ramp });
      const matBoots = new THREE.MeshToonMaterial({ color: 0x693d22, gradientMap: ramp });
      const matPack = new THREE.MeshToonMaterial({ color: 0xd9bb84, gradientMap: rampSoft });
      const matPackStrap = new THREE.MeshToonMaterial({ color: 0x734526, gradientMap: ramp });
      const matBedroll = new THREE.MeshToonMaterial({ color: 0xd14f30, gradientMap: rampSoft });
      const matBrass = new THREE.MeshStandardMaterial({ color: 0xf5be48, roughness: 0.22, metalness: 0.86, envMapIntensity: 1.35 });
      const matSclera = new THREE.MeshToonMaterial({ color: 0xfaf7f2, gradientMap: rampSoft });
      const matIris = new THREE.MeshStandardMaterial({ color: 0x3e2415, roughness: 0.22, envMapIntensity: 0.85 });
      const matPupil = new THREE.MeshStandardMaterial({ color: 0x120b08, roughness: 0.12, envMapIntensity: 1.0 });
      const matCatchlight = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const matMouth = new THREE.MeshToonMaterial({ color: 0xb85c54, gradientMap: rampSoft });
      const matCheek = new THREE.MeshToonMaterial({ color: 0xeda090, gradientMap: rampSoft });

      // Articulated legs (thigh -> knee -> shin -> ankle/boot; standing height ~1.30m, sole at y = 0)
      const buildLeg = (side: number) => {
        const hip = new THREE.Group();
        hip.position.set(side * 0.105, 0.37, 0);

        const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.052, 0.145, 8), matPants);
        thigh.position.y = -0.0725;
        thigh.castShadow = true;
        hip.add(thigh);

        const knee = new THREE.Group();
        knee.position.set(0, -0.145, 0);
        const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), matPants);
        knee.add(kneeCap);

        const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.048, 0.145, 8), matPants);
        shin.position.y = -0.0725;
        shin.castShadow = true;
        knee.add(shin);

        const foot = new THREE.Group();
        foot.position.set(0, -0.145, 0);
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.1, 0.165), matBoots);
        boot.position.set(0, -0.03, 0.03);
        boot.castShadow = true;
        foot.add(boot);

        knee.add(foot);
        hip.add(knee);
        return { hip, knee, foot };
      };

      const leftRig = buildLeg(-1);
      this.leftLeg = leftRig.hip;
      this.leftKnee = leftRig.knee;
      this.leftFoot = leftRig.foot;

      const rightRig = buildLeg(1);
      this.rightLeg = rightRig.hip;
      this.rightKnee = rightRig.knee;
      this.rightFoot = rightRig.foot;

      this.bodyPivot.add(this.leftLeg, this.rightLeg);

      // Torso: crisp light alpine tunic with rich teal climber's vest & coral scarf
      this.torso = new THREE.Group();
      this.torso.position.y = 0.57;

      const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 0.42, 10), matTunic);
      tunic.castShadow = true;
      tunic.receiveShadow = true;
      this.torso.add(tunic);

      const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.205, 0.25, 10), matVest);
      vest.position.y = 0.055;
      vest.castShadow = true;
      this.torso.add(vest);

      // Coral scarf collar + lively streaming tail
      const scarfCollar = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.044, 8, 14), matScarf);
      scarfCollar.rotation.x = Math.PI / 2;
      scarfCollar.position.y = 0.205;
      scarfCollar.castShadow = true;
      this.torso.add(scarfCollar);

      this.scarfTail = new THREE.Group();
      this.scarfTail.position.set(0.08, 0.18, -0.13);
      const tailMesh = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.26, 0.03), matScarf);
      tailMesh.position.set(0, -0.12, -0.02);
      tailMesh.rotation.x = 0.22;
      tailMesh.castShadow = true;
      this.scarfTail.add(tailMesh);
      this.torso.add(this.scarfTail);

      // Explorer Backpack + Rolled Terracotta Bedroll + Brass Buckle (seated cleanly below Ada's curly-wavy hair!)
      const packGroup = new THREE.Group();
      packGroup.position.set(0, -0.015, -0.22);

      const packBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.17), matPack);
      packBody.castShadow = true;
      packGroup.add(packBody);

      const packFlap = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.085, 0.18), matPack);
      packFlap.position.set(0, 0.105, -0.01);
      packGroup.add(packFlap);

      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.055, 0.03), matBrass);
      buckle.position.set(0, 0.035, -0.095);
      packGroup.add(buckle);

      const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.34, 10), matBedroll);
      bedroll.rotation.z = Math.PI / 2;
      bedroll.position.set(0, 0.195, 0.005);
      bedroll.castShadow = true;
      packGroup.add(bedroll);

      for (const sx of [-0.1, 0.1]) {
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.071, 0.013, 6, 12), matPackStrap);
        strap.rotation.y = Math.PI / 2;
        strap.position.set(sx, 0.195, 0.005);
        packGroup.add(strap);
      }

      this.torso.add(packGroup);

      // Arms
      this.leftArm = new THREE.Group();
      this.leftArm.position.set(-0.2, 0.15, 0);
      const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.26, 8), matTunic);
      lSleeve.position.y = -0.13;
      lSleeve.castShadow = true;
      const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), matSkin);
      lHand.position.y = -0.27;
      this.leftArm.add(lSleeve, lHand);
      this.torso.add(this.leftArm);

      // Her journal, out of sight in the pack until she reaches for it
      this.book = new THREE.Group();
      this.book.position.y = -0.32;
      this.book.visible = false;
      this.bookHalves = [1, -1].map((side) => {
        const half = new THREE.Group();
        const cover = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.23, 0.01), new THREE.MeshToonMaterial({ color: 0x7a452f, gradientMap: rampSoft }));
        cover.position.set(0.085, 0, side * 0.021);
        const leaves = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.21, 0.016), new THREE.MeshToonMaterial({ color: 0xf6eddb, gradientMap: rampSoft }));
        leaves.position.set(0.079, 0, side * 0.0085);
        half.add(cover, leaves);
        this.book.add(half);
        return half;
      });
      this.leftArm.add(this.book);

      this.rightArm = new THREE.Group();
      this.rightArm.position.set(0.2, 0.15, 0);
      const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.26, 8), matTunic);
      rSleeve.position.y = -0.13;
      rSleeve.castShadow = true;
      const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), matSkin);
      rHand.position.y = -0.27;
      this.rightArm.add(rSleeve, rHand);

      // Handcrafted alpine wooden walking stick held in Ada's right hand!
      this.walkingStick = new THREE.Group();
      this.walkingStick.position.set(0.03, -0.26, 0.03);
      const matStickWood = new THREE.MeshToonMaterial({ color: 0x73492a, gradientMap: ramp });

      const staffShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.015, 1.02, 7), matStickWood);
      staffShaft.position.y = -0.02;
      staffShaft.castShadow = true;
      this.walkingStick.add(staffShaft);

      // Coral cloth grip wrap right where Ada holds the staff
      const gripWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.15, 8), matScarf);
      gripWrap.position.y = 0.02;
      this.walkingStick.add(gripWrap);

      // Small rounded wooden knob + tiny brass ring near the top of the staff
      const staffKnob = new THREE.Mesh(new THREE.SphereGeometry(0.026, 7, 6), matStickWood);
      staffKnob.position.y = 0.49;
      const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 6, 10), matBrass);
      topRing.rotation.x = Math.PI / 2;
      topRing.position.y = 0.42;
      // Brass ferrule tip at the bottom
      const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.013, 0.08, 7), matBrass);
      ferrule.position.y = -0.5;
      this.walkingStick.add(staffKnob, topRing, ferrule);

      this.walkingStick.rotation.x = 0.24;
      this.rightArm.add(this.walkingStick);

      this.torso.add(this.rightArm);

      // Head (soft oval with expressive human features facing +Z local)
      this.headGroup = new THREE.Group();
      this.headGroup.position.y = 0.39;

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.205, 24, 20), matSkin);
      head.scale.set(0.98, 1.03, 0.96);
      head.castShadow = true;
      this.headGroup.add(head);

      // Cute ears peeking out from the sides of her curls
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), matSkin);
        ear.scale.set(0.48, 1.08, 0.78);
        ear.position.set(side * 0.196, -0.008, -0.004);
        ear.rotation.y = side * -0.18;
        this.headGroup.add(ear);
      }

      // Expressive human eyes (sclera, warm brown iris, pupil, bright catchlight & upper lash line)
      for (const side of [-1, 1]) {
        const eyeGroup = new THREE.Group();
        eyeGroup.position.set(side * 0.068, 0.012, 0.178);
        eyeGroup.rotation.y = side * 0.30;
        eyeGroup.rotation.x = -0.04;

        const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.031, 14, 12), matSclera);
        sclera.scale.set(1.05, 1.14, 0.42);
        eyeGroup.add(sclera);

        const iris = new THREE.Mesh(new THREE.SphereGeometry(0.021, 14, 12), matIris);
        iris.scale.set(1.0, 1.12, 0.32);
        iris.position.set(0, 0.001, 0.008);
        eyeGroup.add(iris);

        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 10), matPupil);
        pupil.scale.set(1.0, 1.08, 0.28);
        pupil.position.set(0, 0.001, 0.0125);
        eyeGroup.add(pupil);

        const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.0052, 8, 8), matCatchlight);
        catchlight.position.set(-0.007, 0.01, 0.0155);
        eyeGroup.add(catchlight);

        this.headGroup.add(eyeGroup);

        // Single soft, friendly arched eyebrow cleanly above each eye
        const brow = new THREE.Mesh(
          new THREE.TorusGeometry(0.034, 0.0046, 6, 12, Math.PI * 0.56),
          matBrow
        );
        brow.position.set(side * 0.068, 0.044, 0.177);
        brow.rotation.y = side * 0.30;
        brow.rotation.z = Math.PI * 0.22 + side * 0.05;
        brow.scale.set(1.06, 0.65, 0.6);
        this.headGroup.add(brow);

        // Subtle soft cheek blush
        const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), matCheek);
        cheek.scale.set(1.15, 0.6, 0.24);
        cheek.position.set(side * 0.106, -0.036, 0.163);
        cheek.rotation.y = side * 0.52;
        this.headGroup.add(cheek);
      }

      // Cute small button nose
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), matNose);
      nose.scale.set(0.92, 0.82, 0.85);
      nose.position.set(0, -0.024, 0.199);
      this.headGroup.add(nose);

      // Warm, gentle smile
      const smile = new THREE.Mesh(
        new THREE.TorusGeometry(0.034, 0.0052, 6, 14, Math.PI * 0.62),
        matMouth
      );
      smile.position.set(0, -0.044, 0.188);
      smile.rotation.z = Math.PI + Math.PI * 0.19;
      smile.rotation.x = 0.12;
      smile.scale.set(1.05, 0.76, 0.55);
      this.headGroup.add(smile);

      // =====================================================================
      // SCULPTED CURLY-WAVY DARK BROWN HAIR (Open forehead, soft framing curls, zero pack clipping!)
      // =====================================================================
      this.hairGroup = new THREE.Group();

      // Sculpted crown cap tilted cleanly back so her forehead, eyebrows & eyes are completely clear
      const crownGeo = new THREE.SphereGeometry(0.214, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.49);
      const crown = new THREE.Mesh(crownGeo, matHair);
      crown.position.set(0, 0.022, -0.020);
      crown.rotation.x = -0.46;
      crown.scale.set(1.01, 1.04, 1.02);
      crown.castShadow = true;
      this.hairGroup.add(crown);

      // Softly parted curly-wavy bangs framing her forehead and temples (well above her eyebrows!)
      const bangLeftGeo = this._createWavyStrandGeometry(
        [
          new THREE.Vector3(-0.035, 0.195, 0.075),
          new THREE.Vector3(-0.095, 0.172, 0.148),
          new THREE.Vector3(-0.155, 0.125, 0.162),
          new THREE.Vector3(-0.192, 0.055, 0.132),
          new THREE.Vector3(-0.215, -0.028, 0.105),
        ],
        0.036,
        0.026,
        18,
        7
      );
      const bangLeft = new THREE.Mesh(bangLeftGeo, matHair);
      bangLeft.castShadow = true;
      this.hairGroup.add(bangLeft);

      const bangRightGeo = this._createWavyStrandGeometry(
        [
          new THREE.Vector3(-0.03, 0.198, 0.075),
          new THREE.Vector3(0.045, 0.182, 0.152),
          new THREE.Vector3(0.125, 0.142, 0.166),
          new THREE.Vector3(0.182, 0.072, 0.142),
          new THREE.Vector3(0.212, -0.025, 0.105),
        ],
        0.038,
        0.028,
        18,
        7
      );
      const bangRight = new THREE.Mesh(bangRightGeo, matHair);
      bangRight.castShadow = true;
      this.hairGroup.add(bangRight);

      // Soft secondary wave tucking along the upper-right temple for natural curly volume
      const bangRightInnerGeo = this._createWavyStrandGeometry(
        [
          new THREE.Vector3(0.01, 0.202, 0.055),
          new THREE.Vector3(0.095, 0.175, 0.128),
          new THREE.Vector3(0.168, 0.108, 0.128),
          new THREE.Vector3(0.205, 0.015, 0.088),
        ],
        0.032,
        0.024,
        14,
        7
      );
      const bangRightInner = new THREE.Mesh(bangRightInnerGeo, matHair);
      this.hairGroup.add(bangRightInner);

      // Two-tiered bouncy curly-wavy locks:
      // - Front/side locks frame her cheeks & neck with natural downward-draping spiral waves
      // - Back locks form a lively, full curly-wavy bob ending cleanly ABOVE the bedroll!
      this.wavyStrands = [];
      const strandConfigs = [
        // Lower tier — side face-framers (soft curls framing cheeks & ears)
        { angle: -1.24, rootY: 0.11, len: 0.28, curlAmp: 0.036, turns: 2.2, rx: 0.046, rz: 0.034, flare: 0.032, spin: 1 },
        { angle: 1.24, rootY: 0.11, len: 0.28, curlAmp: 0.036, turns: 2.2, rx: 0.046, rz: 0.034, flare: 0.032, spin: -1 },
        { angle: -1.62, rootY: 0.11, len: 0.27, curlAmp: 0.042, turns: 2.3, rx: 0.050, rz: 0.036, flare: 0.040, spin: -1 },
        { angle: 1.62, rootY: 0.11, len: 0.27, curlAmp: 0.042, turns: 2.3, rx: 0.050, rz: 0.036, flare: 0.040, spin: 1 },
        // Lower tier — back curly-wavy bob (full & bouncy, trimmed cleanly above bedroll!)
        { angle: -2.02, rootY: 0.11, len: 0.23, curlAmp: 0.044, turns: 2.2, rx: 0.054, rz: 0.038, flare: 0.048, spin: 1 },
        { angle: 2.02, rootY: 0.11, len: 0.23, curlAmp: 0.044, turns: 2.2, rx: 0.054, rz: 0.038, flare: 0.048, spin: -1 },
        { angle: -2.42, rootY: 0.12, len: 0.22, curlAmp: 0.046, turns: 2.3, rx: 0.056, rz: 0.040, flare: 0.052, spin: -1 },
        { angle: 2.42, rootY: 0.12, len: 0.22, curlAmp: 0.046, turns: 2.3, rx: 0.056, rz: 0.040, flare: 0.052, spin: 1 },
        { angle: -2.80, rootY: 0.12, len: 0.21, curlAmp: 0.046, turns: 2.3, rx: 0.058, rz: 0.042, flare: 0.055, spin: 1 },
        { angle: 2.80, rootY: 0.12, len: 0.21, curlAmp: 0.046, turns: 2.3, rx: 0.058, rz: 0.042, flare: 0.055, spin: -1 },
        { angle: Math.PI, rootY: 0.12, len: 0.21, curlAmp: 0.048, turns: 2.35, rx: 0.060, rz: 0.042, flare: 0.055, spin: 1 },

        // Upper layered volume tier — bouncy ringlets cascading over the crown & sides
        { angle: -1.46, rootY: 0.17, len: 0.21, curlAmp: 0.038, turns: 2.1, rx: 0.044, rz: 0.032, flare: 0.052, spin: 1 },
        { angle: 1.46, rootY: 0.17, len: 0.21, curlAmp: 0.038, turns: 2.1, rx: 0.044, rz: 0.032, flare: 0.052, spin: -1 },
        { angle: -2.18, rootY: 0.18, len: 0.20, curlAmp: 0.042, turns: 2.2, rx: 0.048, rz: 0.034, flare: 0.062, spin: -1 },
        { angle: 2.18, rootY: 0.18, len: 0.20, curlAmp: 0.042, turns: 2.2, rx: 0.048, rz: 0.034, flare: 0.062, spin: 1 },
        { angle: -2.68, rootY: 0.19, len: 0.19, curlAmp: 0.044, turns: 2.2, rx: 0.050, rz: 0.036, flare: 0.065, spin: 1 },
        { angle: 2.68, rootY: 0.19, len: 0.19, curlAmp: 0.044, turns: 2.2, rx: 0.050, rz: 0.036, flare: 0.065, spin: -1 },
      ];

      for (let i = 0; i < strandConfigs.length; i++) {
        const cfg = strandConfigs[i];
        const pivot = new THREE.Group();
        const rootR = cfg.rootY > 0.15 ? 0.135 : 0.165;
        const rootX = Math.sin(cfg.angle) * rootR;
        const rootZ = Math.cos(cfg.angle) * rootR - 0.015;
        pivot.position.set(rootX, cfg.rootY, rootZ);

        const outX = Math.sin(cfg.angle);
        const outZ = Math.cos(cfg.angle);
        const tanX = Math.cos(cfg.angle);
        const tanZ = -Math.sin(cfg.angle);

        const pts = [];
        const segs = 12;
        for (let s = 0; s <= segs; s++) {
          const t = s / segs;
          const env = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.9 + 0.15);
          const theta = t * Math.PI * 2 * cfg.turns;

          // True 3D spiral-wave helix + lively curled-out tip!
          const radialBase = 0.05 * Math.sin(t * Math.PI * 0.65) + t * cfg.flare;
          const spiralOut = Math.cos(theta) * cfg.curlAmp * 0.72 * env;
          const spiralTan = Math.sin(theta) * cfg.curlAmp * cfg.spin * env;

          // Slight upward ringlet curl at the very tip (keeps hair extra bouncy & away from the pack!)
          const tipLift = t > 0.78 ? Math.pow((t - 0.78) / 0.22, 2) * 0.022 : 0;

          const px = outX * (radialBase + spiralOut) + tanX * spiralTan;
          const py = -t * cfg.len + tipLift;
          const pz = outZ * (radialBase + spiralOut) + tanZ * spiralTan;
          pts.push(new THREE.Vector3(px, py, pz));
        }

        const strandGeo = this._createWavyStrandGeometry(pts, cfg.rx, cfg.rz, 22, 7);
        const strandMesh = new THREE.Mesh(strandGeo, matHair);
        strandMesh.castShadow = true;
        pivot.add(strandMesh);

        this.hairGroup.add(pivot);
        this.wavyStrands.push({ pivot, angle: cfg.angle, phase: i * 0.65 });
      }

      this.headGroup.add(this.hairGroup);
      this.torso.add(this.headGroup);
      this.bodyPivot.add(this.torso);
    }

    _buildDropShadow(scene: import('three').Scene) {
      const hasSoft = this.textures && this.textures.softShadowTex;
      const geo = hasSoft ? new THREE.PlaneGeometry(1.24, 1.24) : new THREE.CircleGeometry(0.46, 24);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: hasSoft ? 0xffffff : 0x091018,
        map: hasSoft ? this.textures.softShadowTex : null,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      });
      this.dropShadow = new THREE.Mesh(geo, mat);
      this.dropShadow.position.y = 0.04;
      scene.add(this.dropShadow);
    }

    _buildJumpTrail(scene: import('three').Scene) {
      const positions = new Float32Array(this.maxTrailPoints * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.LineBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.84,
      });
      this.trailLine = new THREE.Line(geo, mat);
      this.trailLine.visible = false;
      this.trailLine.frustumCulled = false;
      scene.add(this.trailLine);
    }

    get joints() {
      return [this.torso, this.headGroup, this.leftArm, this.rightArm, this.leftLeg, this.rightLeg,
        this.leftKnee, this.rightKnee, this.leftFoot, this.rightFoot].map(part => part.rotation);
    }

    // Laid over whatever pose she is in. 0 is empty handed, 1 is reading: up and back over
    // the shoulder into the pack, then round to the front, where the book falls open.
    // `twist` turns her from the waist, for when her feet have to stay put.
    takeJournal(k: number, twist = 0) {
      const { lerp, smoothstep } = THREE.MathUtils, reach = smoothstep(k, 0, 0.42), hold = smoothstep(k, 0.42, 0.92), open = smoothstep(k, 0.62, 1);
      const arm = this.leftArm.rotation, head = this.headGroup.rotation;
      arm.x = lerp(lerp(arm.x, -4.25, reach), -1.3, hold);
      arm.z = lerp(lerp(arm.z, 0.2, reach), 0.55, hold) - 0.45 * Math.sin(Math.PI * reach) - 0.75 * Math.sin(Math.PI * hold);
      this.torso.rotation.y = twist * smoothstep(k, 0, 1) + 0.16 * reach * (1 - hold);
      head.x = lerp(head.x, 0.3, hold);
      this.book.visible = k > 0.36;
      // However the arm turns, the book stays upright, then leans back to be read.
      this.book.quaternion.setFromEuler(arm).invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.6 * hold, 0, 0)));
      this.bookHalves[0].rotation.y = 0.2 * open;
      this.bookHalves[1].rotation.y = (Math.PI - 0.2) * open;
      for (const half of this.bookHalves) half.position.x = -0.085 * (1 - open);
    }

    triggerSquash(amount: number) {
      this.squash = amount;
    }

    updateTrail(dt: number, active: boolean, worldPos: import('three').Vector3) {
      if (active) {
        const limit = Math.min(this.trailCount, this.maxTrailPoints - 1);
        for (let i = limit; i > 0; i--) {
          this.trailPool[i].copy(this.trailPool[i - 1]);
        }
        this.trailPool[0].set(worldPos.x, worldPos.y + 0.42, worldPos.z);
        if (this.trailCount < this.maxTrailPoints) this.trailCount++;
      } else if (this.trailCount > 0) {
        this.trailCount--;
      }

      if (this.trailCount >= 2) {
        this.trailLine.visible = true;
        const posAttr = this.trailLine.geometry.attributes.position;
        for (let i = 0; i < this.maxTrailPoints; i++) {
          const p = this.trailPool[Math.min(i, this.trailCount - 1)];
          posAttr.setXYZ(i, p.x, p.y, p.z);
        }
        posAttr.needsUpdate = true;
        this.trailLine.material.opacity = Math.min(0.84, (this.trailCount / this.maxTrailPoints) * 0.9);
      } else {
        this.trailLine.visible = false;
      }
    }

    // At the oars: a long pull with the back in it, then the arms go out again.
    row(stroke: { t: number, working: boolean } | null) {
      const t = stroke ? stroke.t : 0, { lerp, smoothstep } = THREE.MathUtils, still = !stroke || (!stroke.working && t < .03);
      const pull = still ? .35 : t < .08 ? 0 : t < .5 ? smoothstep(t, .08, .5) : 1 - smoothstep(t, .5, 1);
      this.leftArm.rotation.x = this.rightArm.rotation.x = lerp(-1.42, -.72, pull);
      this.leftArm.rotation.z = lerp(-.06, .34, pull); this.rightArm.rotation.z = -lerp(-.06, .34, pull);
      this.torso.rotation.x = lerp(.34, -.16, pull);
      if (this.walkingStick) this.walkingStick.visible = false;
      this._rowed = true;
    }

    updateAnimation(dt: number, state: Pose) {
      if (this._rowed) { this._rowed = false; if (this.walkingStick) this.walkingStick.visible = true; }
      const { horizSpeed, vy, grounded, crouching, sliding, longJumping, clambering, sitBlend = 0 } = state;

      this.squash += (1 - this.squash) * Math.min(1, dt * 14);
      const invSqrt = 1 / Math.sqrt(Math.max(0.55, this.squash));

      const targetCrouch = crouching && grounded && !clambering && !sliding ? 1 : 0;
      this.crouchBlend += (targetCrouch - this.crouchBlend) * Math.min(1, dt * 13);

      const targetSlideTilt = sliding ? -0.44 : 0;
      this.slideTilt += (targetSlideTilt - this.slideTilt) * Math.min(1, dt * 11);
      this.bodyPivot.rotation.x = this.slideTilt;

      // Preserve Ada's true proportions during crouch/slide (only transient jump/land squash-and-stretch applies here)
      this.bodyPivot.scale.set(invSqrt, this.squash, invSqrt);

      const speedNorm = Math.min(1, horizSpeed / 7.2);
      const lerp = THREE.MathUtils.lerp;

      // Default standing hip offsets & head pitch (overridden smoothly by crouch/slide below)
      let targetHipY = 0.37;
      let targetHipX = 0.105;
      let targetHipZ = 0;
      let targetHeadRx = 0;
      let targetTorsoZ = 0;

      if (state.splashTime != null) {
        const t = state.splashTime;
        const stroke = Math.cos((t - 0.22) * Math.PI / 0.18);
        const reach = Math.min(1, t * 10);
        this.animTime += dt * 9;
        this.torso.position.y = 0.56;
        this.torso.rotation.x = -0.18 + 0.12 * stroke;
        targetHeadRx = -0.32;
        this.leftArm.rotation.x = -0.45;
        this.rightArm.rotation.x = -0.45;
        this.leftArm.rotation.z = -reach * (1.37 - 0.98 * stroke);
        this.rightArm.rotation.z = reach * (1.37 + 0.98 * stroke);
        this.leftLeg.rotation.x = -0.35 + 0.52 * stroke;
        this.rightLeg.rotation.x = -0.35 - 0.52 * stroke;
        this.leftKnee.rotation.x = 0.65 - 0.35 * stroke;
        this.rightKnee.rotation.x = 0.65 + 0.35 * stroke;
        this.leftFoot.rotation.x = this.rightFoot.rotation.x = 0.18;
        this.scarfTail.rotation.x = 1.1 + 0.25 * stroke;
      } else if (sitBlend > 0.001) {
        // Seated resting pose on a scenic overlook bench (smoothly blended via sitBlend 0..1)
        const s = THREE.MathUtils.clamp(sitBlend, 0, 1);
        this.animTime += dt * 1.8;
        const breathe = Math.sin(this.animTime) * 0.012;
        const footSway = Math.sin(this.animTime * 0.75) * 0.05;
        targetHipY = lerp(0.37, 0.53, s);
        targetHipX = lerp(0.105, 0.115, s);
        targetHipZ = lerp(0, 0.04, s);
        targetTorsoZ = lerp(0, -0.02, s);
        targetHeadRx = lerp(0, -0.1, s);

        const smooth = Math.min(1, dt * 10);
        this.leftLeg.rotation.x += (-1.48 * s - this.leftLeg.rotation.x) * smooth;
        this.rightLeg.rotation.x += (-1.48 * s - this.rightLeg.rotation.x) * smooth;
        this.leftKnee.rotation.x += ((1.46 + footSway) * s - this.leftKnee.rotation.x) * smooth;
        this.rightKnee.rotation.x += ((1.46 - footSway) * s - this.rightKnee.rotation.x) * smooth;
        this.leftFoot.rotation.x += (0.1 * s - this.leftFoot.rotation.x) * smooth;
        this.rightFoot.rotation.x += (0.1 * s - this.rightFoot.rotation.x) * smooth;
        this.leftArm.rotation.x += (-0.24 * s - this.leftArm.rotation.x) * smooth;
        this.rightArm.rotation.x += (-0.22 * s - this.rightArm.rotation.x) * smooth;
        this.leftArm.rotation.z += (0.16 * s - this.leftArm.rotation.z) * smooth;
        this.rightArm.rotation.z += (-0.16 * s - this.rightArm.rotation.z) * smooth;
        this.torso.position.y = lerp(0.57, 0.72, s) + breathe;
        this.torso.rotation.x += (-0.05 * s - this.torso.rotation.x) * smooth;
        this.scarfTail.rotation.x = 0.28 + Math.sin(this.animTime * 1.4) * 0.1;
      } else if (sliding && grounded) {
        // Athletic low forward slide! Lead foot out, trailing knee tucked, arms wide for balance
        this.animTime += dt * 7;
        targetHipY = 0.20;
        targetHeadRx = 0.34;
        this.torso.position.y = 0.36;
        this.torso.rotation.x = -0.14;
        this.leftLeg.rotation.x = -1.28;
        this.leftKnee.rotation.x = 0.24;
        this.leftFoot.rotation.x = 0.38;
        this.rightLeg.rotation.x = -0.42;
        this.rightKnee.rotation.x = 1.92;
        this.rightFoot.rotation.x = -0.62;
        this.leftArm.rotation.x = 0.35;
        this.rightArm.rotation.x = -0.55;
        this.leftArm.rotation.z = 0.48;
        this.rightArm.rotation.z = -0.48;
        this.scarfTail.rotation.x = 1.15 + Math.sin(this.animTime * 2) * 0.14;
      } else if (clambering) {
        this.animTime += dt * 10;
        this.leftArm.rotation.z *= 0.8;
        this.rightArm.rotation.z *= 0.8;
        this.torso.position.y = 0.54;
        this.torso.rotation.x = 0.36;
        this.leftArm.rotation.x = -2.1;
        this.rightArm.rotation.x = -2.0;
        this.leftLeg.rotation.x = -0.75;
        this.leftKnee.rotation.x = 1.35;
        this.leftFoot.rotation.x = -0.35;
        this.rightLeg.rotation.x = 0.25;
        this.rightKnee.rotation.x = 0.55;
        this.rightFoot.rotation.x = 0.1;
        this.scarfTail.rotation.x = 0.8;
      } else if (longJumping && !grounded) {
        this.animTime += dt * 7;
        this.leftArm.rotation.z *= 0.8;
        this.rightArm.rotation.z *= 0.8;
        targetHeadRx = -0.35;
        this.torso.position.y = 0.52;
        this.torso.rotation.x = 0.62;
        this.leftArm.rotation.x = -1.65;
        this.rightArm.rotation.x = -1.45;
        this.leftLeg.rotation.x = -0.75;
        this.leftKnee.rotation.x = 0.45;
        this.leftFoot.rotation.x = 0.2;
        this.rightLeg.rotation.x = 0.72;
        this.rightKnee.rotation.x = 0.78;
        this.rightFoot.rotation.x = 0.25;
        this.scarfTail.rotation.x = 1.25 + Math.sin(this.animTime * 2.5) * 0.18;
      } else if (!grounded) {
        this.animTime += dt * 4.5;
        this.leftArm.rotation.z *= 0.8;
        this.rightArm.rotation.z *= 0.8;
        const tuck = vy > 0 ? 0.58 : -0.22;
        this.leftLeg.rotation.x = -tuck;
        this.rightLeg.rotation.x = tuck * 0.68;
        this.leftKnee.rotation.x = vy > 0 ? 0.95 : 0.38;
        this.rightKnee.rotation.x = vy > 0 ? 0.55 : 0.28;
        this.leftFoot.rotation.x = 0.15;
        this.rightFoot.rotation.x = 0.15;
        this.leftArm.rotation.x = vy > 0 ? -1.15 : -0.62;
        this.rightArm.rotation.x = vy > 0 ? -0.95 : -0.45;
        this.torso.rotation.x = 0.12;
        this.torso.position.y = 0.57;
        this.scarfTail.rotation.x = 0.8 + Math.sin(this.animTime * 2.2) * 0.14;
      } else {
        // Grounded Idle / Run seamlessly blended with articulated Crouch / Crouch-Walk via crouchBlend
        const c = this.crouchBlend;
        const standRate = speedNorm > 0.06 ? 8 + speedNorm * 6.8 : 2.2;
        const crouchRate = 3.2 + speedNorm * 8.5;
        this.animTime += dt * lerp(standRate, crouchRate, c);

        // Standing / running pose
        let standLThigh = 0;
        let standRThigh = 0;
        let standLKnee = 0;
        let standRKnee = 0;
        let standLArmX = 0;
        let standRArmX = -0.14;
        let standTorsoY = 0.57 + Math.sin(this.animTime) * 0.012;
        let standTorsoRx = 0;
        let standScarfRx = 0.2 + Math.sin(this.animTime * 1.3) * 0.08;

        if (speedNorm > 0.06) {
          const swing = Math.sin(this.animTime) * 0.74 * speedNorm;
          standLThigh = swing;
          standRThigh = -swing;
          standLKnee = Math.max(0, swing) * 0.62;
          standRKnee = Math.max(0, -swing) * 0.62;
          standLArmX = -swing * 0.88;
          standRArmX = swing * 0.88;
          standTorsoY = 0.57 + Math.abs(Math.cos(this.animTime)) * 0.048 * speedNorm;
          standTorsoRx = 0.16 * speedNorm;
          standScarfRx = 0.38 + speedNorm * 0.58 + Math.sin(this.animTime * 1.5) * 0.14;
        }

        // Articulated crouch / crouch-walk pose (real knee bend, lowered hips, forward torso lean, eyes forward)
        const baseThigh = -1.22;
        const baseKnee = 2.12;
        const waddle = Math.sin(this.animTime) * 0.42 * speedNorm;
        const crouchLThigh = baseThigh + waddle;
        const crouchRThigh = baseThigh - waddle;
        const crouchLKnee = baseKnee - waddle * 0.45;
        const crouchRKnee = baseKnee + waddle * 0.45;
        const crouchLFoot = -(crouchLThigh + crouchLKnee) * 0.88;
        const crouchRFoot = -(crouchRThigh + crouchRKnee) * 0.88;

        // Exact leg kinematics for neutral squat at current blend `c` so boots stay planted at y = 0!
        const neutralThigh = baseThigh * c;
        const neutralKnee = baseKnee * c;
        targetHipY = 0.08 + 0.145 * Math.cos(neutralThigh) + 0.145 * Math.cos(neutralThigh + neutralKnee);
        targetHipX = 0.105 + 0.015 * c;
        targetHipZ = -0.02 * c;
        targetTorsoZ = -0.02 * c;
        targetHeadRx = -0.46 * c;

        const crouchBob =
          Math.abs(Math.cos(this.animTime)) * 0.018 * speedNorm +
          Math.sin(this.animTime) * 0.008 * (1 - speedNorm);
        const crouchTorsoY = targetHipY + 0.165 + crouchBob;
        const crouchTorsoRx = 0.74 + 0.08 * speedNorm;
        const crouchLArmX = -0.74 - waddle * 0.55;
        const crouchRArmX = -0.68 + waddle * 0.55;
        const crouchScarfRx = 0.46 + speedNorm * 0.32;

        const smooth = Math.min(1, dt * 16);
        this.leftLeg.rotation.x += (lerp(standLThigh, crouchLThigh, c) - this.leftLeg.rotation.x) * smooth;
        this.rightLeg.rotation.x += (lerp(standRThigh, crouchRThigh, c) - this.rightLeg.rotation.x) * smooth;
        this.leftKnee.rotation.x += (lerp(standLKnee, crouchLKnee, c) - this.leftKnee.rotation.x) * smooth;
        this.rightKnee.rotation.x += (lerp(standRKnee, crouchRKnee, c) - this.rightKnee.rotation.x) * smooth;
        this.leftFoot.rotation.x += (lerp(0, crouchLFoot, c) - this.leftFoot.rotation.x) * smooth;
        this.rightFoot.rotation.x += (lerp(0, crouchRFoot, c) - this.rightFoot.rotation.x) * smooth;

        this.leftArm.rotation.x += (lerp(standLArmX, crouchLArmX, c) - this.leftArm.rotation.x) * smooth;
        this.rightArm.rotation.x += (lerp(standRArmX, crouchRArmX, c) - this.rightArm.rotation.x) * smooth;
        this.leftArm.rotation.z += (lerp(0, 0.14, c) - this.leftArm.rotation.z) * smooth;
        this.rightArm.rotation.z += (lerp(0, -0.14, c) - this.rightArm.rotation.z) * smooth;

        this.torso.position.y = lerp(standTorsoY, crouchTorsoY, c);
        this.torso.rotation.x += (lerp(standTorsoRx, crouchTorsoRx, c) - this.torso.rotation.x) * smooth;
        this.scarfTail.rotation.x = lerp(standScarfRx, crouchScarfRx, c);
      }

      // Apply hip offsets, torso Z, and head counter-tilt cleanly across all states
      const jointSmooth = Math.min(1, dt * 16);
      this.leftLeg.position.x += (-targetHipX - this.leftLeg.position.x) * jointSmooth;
      this.rightLeg.position.x += (targetHipX - this.rightLeg.position.x) * jointSmooth;
      this.leftLeg.position.y += (targetHipY - this.leftLeg.position.y) * jointSmooth;
      this.rightLeg.position.y += (targetHipY - this.rightLeg.position.y) * jointSmooth;
      this.leftLeg.position.z += (targetHipZ - this.leftLeg.position.z) * jointSmooth;
      this.rightLeg.position.z += (targetHipZ - this.rightLeg.position.z) * jointSmooth;
      this.torso.position.z += (targetTorsoZ - this.torso.position.z) * jointSmooth;
      this.headGroup.rotation.x += (targetHeadRx - this.headGroup.rotation.x) * jointSmooth;

      // Natural walking-stick angle across states (planted in idle/run, tucked sleekly during slides/jumps!)
      if (this.walkingStick) {
        let targetStickRx = 0.24;
        if (sitBlend > 0.001) {
          targetStickRx = lerp(0.16, 0.36, sitBlend);
        } else if (sliding || longJumping || clambering) {
          targetStickRx = 0.95; // Tucked cleanly back along her forearm
        } else if (!grounded) {
          targetStickRx = 0.55;
        } else if (this.crouchBlend > 0.05) {
          const baseStick = speedNorm > 0.06 ? 0.28 + speedNorm * 0.18 : 0.16;
          targetStickRx = lerp(baseStick, 0.68, this.crouchBlend);
        } else if (speedNorm > 0.06) {
          targetStickRx = 0.28 + speedNorm * 0.18;
        } else {
          // Planted comfortably near her right boot while standing idle
          targetStickRx = 0.16;
        }
        this.walkingStick.rotation.x += (targetStickRx - this.walkingStick.rotation.x) * Math.min(1, dt * 12);
      }

      // Smooth bouncy wind sway on Ada's curly-wavy locks (always lifting UP/OUT, never dipping into backpack!)
      if (this.wavyStrands) {
        const swayAmp = grounded ? 0.025 + speedNorm * 0.075 : 0.11;
        const streamBack =
          longJumping || sliding
            ? 0.34
            : !grounded
            ? THREE.MathUtils.clamp(-vy * 0.022, 0.02, 0.28)
            : speedNorm * 0.16 + this.crouchBlend * 0.14;
        for (const s of this.wavyStrands) {
          const flutter = Math.sin(this.animTime * 1.8 + s.phase) * swayAmp;
          s.pivot.rotation.x = Math.max(0, streamBack + flutter);
          s.pivot.rotation.z = Math.cos(this.animTime * 1.3 + s.phase) * swayAmp * 0.45;
        }
      }
    }

    updateDropShadow(x: number, y: number | null, z: number, playerY: number) {
      if (y === null || y === undefined) {
        this.dropShadow.visible = false;
        return;
      }
      const dist = Math.max(0, playerY - y);
      if (dist > 26) {
        this.dropShadow.visible = false;
        return;
      }
      this.dropShadow.visible = true;
      this.dropShadow.position.set(x, y + 0.035, z);
      // Expressive reciprocal height curve: shrinks dramatically as Ada rises and blooms back to meet her boots on landing
      const closeness = 1 / (1 + dist * 0.95);
      const scale = 0.18 + 0.9 * closeness;
      this.dropShadow.scale.set(scale, 1, scale);
      this.dropShadow.material.opacity = 0.22 + 0.52 * closeness;
    }
  }

  return AdaCharacter;
}
window.QuietAscent.AdaCharacter = createAdaModule();

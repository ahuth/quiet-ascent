// Player Character: Ada — adult climber with long dark curls, a red capelet and a bedroll
// Animations: Idle, Run, Crouch, Jump, Long Jump (with stylized white wind trail), and Ledge Clamber
function createAdaModule() {

  type Group = import('three').Group;
  type CharacterTextures = { toonRamp: import('three').Texture, toonRampSoft: import('three').Texture, softShadowTex: import('three').Texture };
  interface Pose {
    horizSpeed: number; vy: number; grounded: boolean; crouching: boolean; sliding: boolean;
    longJumping: boolean; clambering: boolean; sitBlend?: number; splashTime?: number | null;
    seatTop?: number; // Height of what she sits on, over her feet.
  }
  type Body = ReturnType<typeof window.QuietAscent.Figure.measure>;
  class AdaCharacter {
    scene: import('three').Scene;
    textures: CharacterTextures;
    group: Group;
    bodyPivot: Group;
    animTime: number; squash: number; crouchBlend: number; slideTilt: number;
    maxTrailPoints: number; trailCount: number;
    trailPool: import('three').Vector3[];
    bookHalves: Group[] = [];
    body!: Body;
    floor = .02; // Where her hair and cape come to rest.
    dropShadow!: import('three').Mesh<import('three').BufferGeometry, import('three').MeshBasicMaterial>;
    trailLine!: import('three').Line<import('three').BufferGeometry, import('three').LineBasicMaterial>;
    leftLeg!: Group;
    leftKnee!: Group;
    leftFoot!: Group;
    rightLeg!: Group;
    rightKnee!: Group;
    rightFoot!: Group;
    torso!: Group;
    leftArm!: Group;
    book!: Group;
    rightArm!: Group;
    leftElbow!: Group;
    rightElbow!: Group;
    walkingStick!: Group;
    headGroup!: Group;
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
      this._buildDropShadow(scene);
      this._buildJumpTrail(scene);
      scene.add(this.group);
    }

    _buildModel() {
      const { Figure: F, Cast } = window.QuietAscent, ada = Cast.person({ style: 'ada' });
      const rig = F.rig(this.group, this.bodyPivot, Cast.buildOf(ada));
      this.body = rig.body;
      this.torso = rig.torso;
      this.headGroup = rig.head;
      [{ hip: this.leftLeg, knee: this.leftKnee, foot: this.leftFoot }, { hip: this.rightLeg, knee: this.rightKnee, foot: this.rightFoot }] = rig.legs;
      [{ shoulder: this.leftArm, elbow: this.leftElbow }, { shoulder: this.rightArm, elbow: this.rightElbow }] = rig.arms;
      const grip = -this.body.fore - .04;

      // Her journal, out of sight in the pack until she reaches for it
      this.book = new THREE.Group();
      this.book.position.y = grip - .05;
      this.book.visible = false;
      this.bookHalves = [1, -1].map((side) => {
        const half = new THREE.Group();
        for (const [color, x, z, w, h, d] of [[0x8a4a30, .065, .017, .13, .18, .008], [0xf4ead2, .061, .007, .118, .165, .012]]) {
          F.shape(half, new THREE.BoxGeometry(w, h, d), color).position.set(x, 0, side * z);
        }
        this.book.add(half);
        return half;
      });
      this.leftElbow.add(this.book);

      // Her staff, held in the right hand
      this.walkingStick = new THREE.Group();
      this.walkingStick.position.set(0.012, grip, 0.012);
      this.rightElbow.add(this.walkingStick);

      Cast.dress(rig, ada, { staff: this.walkingStick, floor: () => this.floor });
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
        this.leftKnee, this.rightKnee, this.leftFoot, this.rightFoot, this.leftElbow, this.rightElbow].map(part => part.rotation);
    }

    // Laid over whatever pose she is in. 0 is empty handed, 1 is reading: up and back over
    // the shoulder into the pack, then round to the front, where the book falls open.
    // `twist` turns her from the waist, for when her feet have to stay put.
    takeJournal(k: number, twist = 0) {
      const { lerp, smoothstep } = THREE.MathUtils, reach = smoothstep(k, 0, 0.42), hold = smoothstep(k, 0.42, 0.92), open = smoothstep(k, 0.62, 1);
      const arm = this.leftArm.rotation, elbow = this.leftElbow.rotation, head = this.headGroup.rotation;
      arm.x = lerp(lerp(arm.x, -3.2, reach), -0.42, hold);
      arm.z = lerp(lerp(arm.z, -0.35, reach), 0.24, hold) - 0.4 * Math.sin(Math.PI * hold);
      elbow.x = lerp(lerp(elbow.x, -2.1, reach), -1.35, hold);
      elbow.z = lerp(0, 0.42, hold);
      this.torso.rotation.y = twist * smoothstep(k, 0, 1) + 0.16 * reach * (1 - hold);
      head.x = lerp(head.x, 0.3, hold);
      this.book.visible = k > 0.36;
      // However the arm turns, the book stays upright, then leans back to be read.
      this.book.quaternion.setFromEuler(arm).multiply(new THREE.Quaternion().setFromEuler(elbow)).invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.6 * hold, 0, 0)));
      this.bookHalves[0].rotation.y = 0.2 * open;
      this.bookHalves[1].rotation.y = (Math.PI - 0.2) * open;
      for (const half of this.bookHalves) half.position.x = -0.065 * (1 - open);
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
        this.trailPool[0].set(worldPos.x, worldPos.y + 0.55, worldPos.z);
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
      this.leftArm.rotation.x = this.rightArm.rotation.x = lerp(-1.3, -.25, pull);
      this.leftElbow.rotation.x = this.rightElbow.rotation.x = lerp(-.12, -1.5, pull);
      this.leftArm.rotation.z = lerp(-.06, .14, pull); this.rightArm.rotation.z = -lerp(-.06, .14, pull);
      this.torso.rotation.x = lerp(.34, -.16, pull);
      this.walkingStick.visible = false;
    }

    updateAnimation(dt: number, state: Pose) {
      const BODY = this.body;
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
      let targetHipY = BODY.hip;
      let targetHipX = BODY.hipX;
      let targetHipZ = 0;
      let targetHeadRx = 0;
      let targetTorsoZ = 0;
      let targetElbowL = -0.12, targetElbowR = -0.12;
      this.leftElbow.rotation.z = 0;

      this.floor = .02;
      if (state.splashTime != null) {
        const t = state.splashTime;
        const stroke = Math.cos((t - 0.22) * Math.PI / 0.18);
        const reach = Math.min(1, t * 10);
        this.animTime += dt * 9;
        this.torso.position.y = BODY.torso - 0.01;
        targetElbowL = targetElbowR = -0.25;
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
      } else if (sitBlend > 0.001) {
        // Seated resting pose on a scenic overlook bench (smoothly blended via sitBlend 0..1)
        const s = THREE.MathUtils.clamp(sitBlend, 0, 1);
        this.animTime += dt * 1.8;
        const breathe = Math.sin(this.animTime) * 0.012;
        const footSway = Math.sin(this.animTime * 0.75) * 0.05;
        const sitHip = (state.seatTop ?? 0.51) + 0.085;
        this.floor = sitBlend > 0.5 ? (state.seatTop ?? 0.51) + 0.04 : .02;
        targetHipY = lerp(BODY.hip, sitHip, s);
        targetHipX = lerp(BODY.hipX, BODY.hipX + 0.012, s);
        targetElbowL = targetElbowR = lerp(-0.12, -0.85, s);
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
        this.torso.position.y = lerp(BODY.torso, sitHip + BODY.waist, s) + breathe;
        this.torso.rotation.x += (-0.05 * s - this.torso.rotation.x) * smooth;
      } else if (sliding && grounded) {
        // Athletic low forward slide! Lead foot out, trailing knee tucked, arms wide for balance
        this.animTime += dt * 7;
        targetHipY = 0.22;
        targetElbowL = -0.3;
        targetElbowR = -0.6;
        targetHeadRx = 0.34;
        this.torso.position.y = 0.41;
        this.torso.rotation.x = -0.14;
        this.leftLeg.rotation.x = -1.4;
        this.leftKnee.rotation.x = 0.15;
        this.leftFoot.rotation.x = 0.38;
        this.rightLeg.rotation.x = -1.15;
        this.rightKnee.rotation.x = 2.35;
        this.rightFoot.rotation.x = -0.62;
        this.leftArm.rotation.x = 0.35;
        this.rightArm.rotation.x = -0.55;
        this.leftArm.rotation.z = 0.48;
        this.rightArm.rotation.z = -0.48;
      } else if (clambering) {
        this.animTime += dt * 10;
        this.leftArm.rotation.z *= 0.8;
        this.rightArm.rotation.z *= 0.8;
        this.torso.position.y = BODY.torso - 0.03;
        targetElbowL = targetElbowR = -0.45;
        this.torso.rotation.x = 0.36;
        this.leftArm.rotation.x = -2.1;
        this.rightArm.rotation.x = -2.0;
        this.leftLeg.rotation.x = -0.75;
        this.leftKnee.rotation.x = 1.35;
        this.leftFoot.rotation.x = -0.35;
        this.rightLeg.rotation.x = 0.25;
        this.rightKnee.rotation.x = 0.55;
        this.rightFoot.rotation.x = 0.1;
      } else if (longJumping && !grounded) {
        this.animTime += dt * 7;
        this.leftArm.rotation.z *= 0.8;
        this.rightArm.rotation.z *= 0.8;
        targetHeadRx = -0.35;
        this.torso.position.y = BODY.torso - 0.05;
        targetElbowL = targetElbowR = -0.25;
        this.torso.rotation.x = 0.62;
        this.leftArm.rotation.x = -1.65;
        this.rightArm.rotation.x = -1.45;
        this.leftLeg.rotation.x = -0.75;
        this.leftKnee.rotation.x = 0.45;
        this.leftFoot.rotation.x = 0.2;
        this.rightLeg.rotation.x = 0.72;
        this.rightKnee.rotation.x = 0.78;
        this.rightFoot.rotation.x = 0.25;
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
        this.torso.position.y = BODY.torso;
        targetElbowL = targetElbowR = -0.65;
      } else {
        // Grounded Idle / Run seamlessly blended with articulated Crouch / Crouch-Walk via crouchBlend
        const c = this.crouchBlend;
        const standRate = speedNorm > 0.06 ? 7.5 + speedNorm * 5.8 : 2.2;
        const crouchRate = 3.2 + speedNorm * 8.5;
        this.animTime += dt * lerp(standRate, crouchRate, c);

        // Standing / running pose
        let standLThigh = 0;
        let standRThigh = 0;
        let standLKnee = 0;
        let standRKnee = 0;
        let standLArmX = 0;
        let standRArmX = -0.08;
        let standElbowL = -0.12, standElbowR = -1.05; // The right hand rests on the staff
        let standTorsoY = BODY.torso + Math.sin(this.animTime) * 0.006;
        let standTorsoRx = 0;

        if (speedNorm > 0.06) {
          const swing = Math.sin(this.animTime) * 0.74 * speedNorm, carry = Math.cos(this.animTime);
          standLThigh = swing;
          standRThigh = -swing;
          // The knee folds as its leg comes through
          standLKnee = (0.12 + Math.max(0, -carry) * 1.25) * speedNorm;
          standRKnee = (0.12 + Math.max(0, carry) * 1.25) * speedNorm;
          standLArmX = -swing * 0.8;
          standRArmX = swing * 0.45;
          standElbowL = -0.12 - 1.25 * speedNorm;
          standElbowR = -1.05 - 0.2 * speedNorm;
          standTorsoY = BODY.torso - 0.02 * speedNorm + Math.abs(carry) * 0.04 * speedNorm;
          standTorsoRx = 0.16 * speedNorm;
        }

        // Articulated crouch / crouch-walk pose (real knee bend, lowered hips, forward torso lean, eyes forward)
        const baseThigh = -1.3;
        const baseKnee = 2.3;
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
        targetHipY = BODY.ankle + BODY.thigh * Math.cos(neutralThigh) + BODY.shin * Math.cos(neutralThigh + neutralKnee);
        targetHipX = BODY.hipX + 0.015 * c;
        targetHipZ = -0.02 * c;
        targetTorsoZ = -0.02 * c;
        targetHeadRx = -0.46 * c;

        const crouchBob =
          Math.abs(Math.cos(this.animTime)) * 0.018 * speedNorm +
          Math.sin(this.animTime) * 0.008 * (1 - speedNorm);
        const crouchTorsoY = targetHipY + 0.17 + crouchBob;
        targetElbowL = lerp(standElbowL, -0.7, c);
        targetElbowR = lerp(standElbowR, -0.9, c);
        const crouchTorsoRx = 0.74 + 0.08 * speedNorm;
        const crouchLArmX = -0.74 - waddle * 0.55;
        const crouchRArmX = -0.68 + waddle * 0.55;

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
      this.leftElbow.rotation.x += (targetElbowL - this.leftElbow.rotation.x) * jointSmooth;
      this.rightElbow.rotation.x += (targetElbowR - this.rightElbow.rotation.x) * jointSmooth;

      // The staff's angle to the ground, whatever the arm is doing: upright when she stands,
      // trailing as she moves, tucked back for slides and jumps. Put down while she sits.
      let lean = 0.04;
      if (sliding) lean = 1.35;
      else if (longJumping || clambering) lean = 1.15;
      else if (!grounded) lean = 0.55;
      else if (this.crouchBlend > 0.05) lean = lerp(0.04 + speedNorm * 0.5, 0.9, this.crouchBlend);
      else if (speedNorm > 0.06) lean = 0.2 + speedNorm * 0.4;
      const held = lean - this.rightArm.rotation.x - this.rightElbow.rotation.x;
      this.walkingStick.rotation.x += (held - this.walkingStick.rotation.x) * Math.min(1, dt * 12);
      this.walkingStick.visible = sitBlend < 0.5 && !clambering && state.splashTime == null;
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

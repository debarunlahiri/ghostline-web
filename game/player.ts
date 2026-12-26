import * as THREE from "three";
import { findLedge, findWall, type Ledge } from "./parkour";
import type { Action } from "./controls";

const RADIUS = 0.35;
const HEIGHT = 1.8;
const CROUCH_HEIGHT = 1.3;
const PRONE_HEIGHT = 0.55;
const PRONE_SPEED = 0.8;
const RUN_SPEED = 5.4;
const SPRINT_SPEED = 7.4;
const WALK_SPEED = 2.6;
const CROUCH_SPEED = 2;
const BACKPEDAL = 0.85;
/** Ground acceleration and friction, per second. */
const ACCELERATION = 11;
const FRICTION = 7;
/** Below this speed friction stops shrinking, so the player comes to rest. */
const STOP_SPEED = 2;
/** In the air only a little steering is possible and momentum carries. */
const AIR_ACCELERATION = 2;
const AIR_SPEED = 1;
const GRAVITY = 16;
const JUMP_SPEED = 5.4;
/** Grace after leaving a ledge, and how early a jump press still counts. */
const COYOTE_TIME = 0.1;
const JUMP_BUFFER = 0.12;
/** Sliding: start above MIN, burst to SPEED, then bleed off. */
const SLIDE_MIN_SPEED = 5.8;
const SLIDE_SPEED = 9.4;
const SLIDE_DRAG = 6;
const SLIDE_SECONDS = 0.75;
const SLIDE_HEIGHT = 1.05;
const SLIDE_COOLDOWN = 0.15;
/** A cancel is ignored this long, so one press cannot start and stop a slide. */
const SLIDE_CANCEL_AFTER = 0.1;
const LEAN_DISTANCE = 0.45;
const STEP_HEIGHT = 0.45;
/** Wall running: weak gravity, a time limit, and the kick off the wall. */
const WALL_SECONDS = 1.5;
const WALL_GRAVITY = 4;
const WALL_MIN_SPEED = 3.5;
const WALL_JUMP_OUT = 5.5;
const WALL_JUMP_UP = 5.8;
/** Landing faster than HURT costs health unless it is turned into a roll. */
const ROLL_SPEED = 8;
const HURT_SPEED = 10.5;
const ROLL_SECONDS = 0.55;
const ROLL_WINDOW = 0.4;

export type Traversal = "vault" | "climb" | "roll";

export interface PlayerEvents {
  step: boolean;
  /** Impact speed, or 0. */
  landing: number;
  slid: boolean;
  /** A vault, climb or wall jump began. */
  parkour: boolean;
  fallDamage: number;
}

export class Player {
  /** Multiplies gravity; some sectors are lighter. */
  gravity = 1;
  /** Feet position. */
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  /** Camera lean while strafing, radians. */
  roll = 0;
  /** Landing spring offset, metres (negative is down). */
  dip = 0;
  grounded = true;
  crouching = false;
  /** Stay prone only while the key is held, instead of toggling. */
  holdProne = false;
  /** Lying flat on the front. Counts as crouching too. */
  prone = false;
  sliding = false;
  sprinting = false;
  /** -1 leaning fully left, 1 fully right. */
  lean = 0;
  /** A vault, climb or roll in progress, and how far through it is. */
  traversal: Traversal | null = null;
  progress = 0;
  /** -1 wall on the left, 1 on the right, 0 when not wall running. */
  wall = 0;

  private readonly path = {
    from: new THREE.Vector3(),
    to: new THREE.Vector3(),
    top: 0,
    time: 0,
    duration: 1,
  };
  private readonly wallNormal = new THREE.Vector3();
  private readonly spentWall = new THREE.Vector3();
  private wallTime = 0;
  private rollWindow = 0;
  private jumpHeld = false;

  private height = HEIGHT;
  private dipVelocity = 0;
  private stride = 0;
  private bobAmount = 0;
  private coyote = 0;
  private jumpBuffer = 0;
  private strafeRoll = 0;
  private slideTime = 0;
  private slideCooldown = 0;
  private crouchPressed = false;
  private pronePressed = false;
  private sprintPressed = false;
  /** Set by a slide cancel: stand up even though the key is still held. */
  private ignoreCrouch = false;

  reset(start: THREE.Vector3, yaw = 0) {
    this.position.copy(start);
    this.velocity.set(0, 0, 0);
    this.traversal = null;
    this.progress = 0;
    this.wall = 0;
    this.spentWall.set(0, 0, 0);
    this.wallTime = 0;
    this.rollWindow = 0;
    this.jumpHeld = false;
    this.yaw = yaw;
    this.pitch = 0;
    this.roll = 0;
    this.dip = 0;
    this.dipVelocity = 0;
    this.stride = 0;
    this.bobAmount = 0;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.grounded = true;
    this.crouching = false;
    this.prone = false;
    this.pronePressed = false;
    this.sliding = false;
    this.sprinting = false;
    this.sprintPressed = false;
    this.lean = 0;
    this.strafeRoll = 0;
    this.slideTime = 0;
    this.slideCooldown = 0;
    this.crouchPressed = false;
    this.ignoreCrouch = false;
    this.height = HEIGHT;
  }

  /** Where the footstep cycle is, in radians; π is one step. */
  get footfall() {
    return this.stride;
  }

  get speed() {
    return Math.hypot(this.velocity.x, this.velocity.z);
  }

  /** Where bullets leave from and what bots aim at. */
  get eye() {
    const side = this.lean * LEAN_DISTANCE;
    return new THREE.Vector3(
      this.position.x + Math.cos(this.yaw) * side,
      this.position.y + this.height - 0.15 - Math.abs(this.lean) * 0.08,
      this.position.z - Math.sin(this.yaw) * side,
    );
  }

  /** The eye with head bob and landing dip, for rendering only. */
  /** `motion` scales the bob and landing dip; aiming turns it down. */
  cameraPosition(motion: number) {
    const bob = this.bobAmount * motion;
    const sway = Math.cos(this.stride) * 0.022 * bob;
    const lift = Math.sin(this.stride) ** 2 * 0.045 * bob;
    const camera = this.eye;
    camera.x += Math.cos(this.yaw) * sway;
    camera.z -= Math.sin(this.yaw) * sway;
    camera.y += lift + this.dip * motion;
    return camera;
  }

  look(dx: number, dy: number, radiansPerPixel: number) {
    this.yaw -= dx * radiansPerPixel;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - dy * radiansPerPixel,
      -1.5,
      1.5,
    );
  }

  pressCrouch() {
    this.crouchPressed = true;
  }

  pressProne() {
    this.pronePressed = true;
  }

  pressSprint() {
    this.sprintPressed = true;
  }

  queueJump() {
    this.jumpBuffer = JUMP_BUFFER;
  }

  /** canSprint is false while firing or aiming, which drop you out of a sprint. */
  update(
    dt: number,
    keys: Set<Action>,
    solids: THREE.Box3[],
    mobility: number,
    canSprint: boolean,
  ): PlayerEvents {
    const events: PlayerEvents = {
      step: false,
      landing: 0,
      slid: false,
      parkour: false,
      fallDamage: 0,
    };
    this.rollWindow -= dt;
    if (this.crouchPressed && !this.grounded) this.rollWindow = ROLL_WINDOW;
    this.jumpHeld = keys.has("jump");
    if (this.traversal === "vault" || this.traversal === "climb") {
      this.traverse(dt);
      return events;
    }
    const forward = Number(keys.has("forward")) - Number(keys.has("back"));
    const strafe = Number(keys.has("right")) - Number(keys.has("left"));
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const wish = new THREE.Vector2(
      -sin * forward + cos * strafe,
      -cos * forward - sin * strafe,
    ).normalize();

    const rolling = this.traversal === "roll";
    if (rolling) {
      this.progress += dt / ROLL_SECONDS;
      if (this.progress >= 1) {
        this.traversal = null;
        this.progress = 0;
      }
    }
    this.updateProne(keys, solids);
    events.slid = this.updateSlide(dt, keys, mobility);
    const wantsCrouch =
      this.prone ||
      this.sliding ||
      (keys.has("crouch") && !this.ignoreCrouch);
    if (wantsCrouch) this.crouching = true;
    else if (this.crouching && !this.collides(this.position, HEIGHT, solids))
      this.crouching = false;
    const stance = this.prone
      ? PRONE_HEIGHT
      : this.sliding || rolling
        ? SLIDE_HEIGHT
        : this.crouching
          ? CROUCH_HEIGHT
          : HEIGHT;
    this.height = THREE.MathUtils.damp(this.height, stance, 14, dt);
    this.updateLean(dt, keys, solids);

    const shift = keys.has("sprint");
    const slow = keys.has("walk");
    this.sprinting =
      canSprint && shift && !slow && forward > 0 && !this.crouching;
    let top = this.prone
      ? PRONE_SPEED
      : this.crouching
        ? CROUCH_SPEED
        : slow
          ? WALK_SPEED
          : this.sprinting
            ? SPRINT_SPEED
            : RUN_SPEED;
    top *= mobility * (1 - Math.abs(this.lean) * 0.3);
    if (forward < 0) top *= BACKPEDAL;

    this.coyote = this.grounded ? COYOTE_TIME : this.coyote - dt;
    this.jumpBuffer -= dt;
    // Ledges come first: jump near one, or hold jump in the air, to take it.
    // Sprinting into something low vaults it without a press.
    const jumping = this.jumpBuffer > 0 || (!this.grounded && this.jumpHeld);
    if (
      forward > 0 &&
      !this.crouching &&
      !rolling &&
      (jumping || (this.sprinting && this.grounded))
    ) {
      const ledge = findLedge(this.position, this.yaw, solids);
      if (ledge && (jumping || ledge.kind === "vault")) {
        this.startTraversal(ledge);
        events.parkour = true;
        return events;
      }
    }
    if (this.jumpBuffer > 0 && this.wall !== 0) {
      this.velocity.x += this.wallNormal.x * WALL_JUMP_OUT;
      this.velocity.z += this.wallNormal.z * WALL_JUMP_OUT;
      this.velocity.y = WALL_JUMP_UP;
      this.jumpBuffer = 0;
      this.leaveWall();
      events.parkour = true;
    }
    if (this.jumpBuffer > 0 && this.coyote > 0) {
      this.velocity.y = JUMP_SPEED;
      this.grounded = false;
      this.coyote = 0;
      this.jumpBuffer = 0;
      // Jumping out of a slide keeps its momentum.
      this.endSlide();
    }

    if (this.sliding) {
      this.glide(dt, wish);
    } else if (this.grounded && !rolling) {
      this.applyFriction(dt);
    }
    if (!this.sliding && (forward !== 0 || strafe !== 0)) {
      // Only speed along the wished direction is limited, so pressing the
      // opposite key brakes harder than letting go (counter-strafing).
      const limit = this.grounded ? top : AIR_SPEED;
      const missing =
        limit - (this.velocity.x * wish.x + this.velocity.z * wish.y);
      if (missing > 0) {
        const gain = Math.min(
          (this.grounded ? ACCELERATION : AIR_ACCELERATION) * top * dt,
          missing,
        );
        this.velocity.x += wish.x * gain;
        this.velocity.z += wish.y * gain;
      }
    }
    this.updateWall(dt, forward, solids);
    this.velocity.y -=
      (this.wall !== 0 ? WALL_GRAVITY : GRAVITY) * this.gravity * dt;

    const wasAirborne = !this.grounded;
    const fallSpeed = -this.velocity.y;
    this.moveAxis("x", this.velocity.x * dt, solids);
    this.moveAxis("z", this.velocity.z * dt, solids);
    this.grounded = false;
    this.moveAxis("y", this.velocity.y * dt, solids);

    events.landing =
      wasAirborne && this.grounded && fallSpeed > 2.5 ? fallSpeed : 0;
    if (events.landing > 0) {
      if (fallSpeed > ROLL_SPEED && this.rollWindow > 0) {
        // A timed roll keeps the momentum and takes no damage.
        this.traversal = "roll";
        this.progress = 0;
      } else {
        this.dipVelocity -= Math.min(events.landing * 0.2, 1.6);
        this.velocity.x *= 0.7;
        this.velocity.z *= 0.7;
        events.fallDamage = Math.max(0, fallSpeed - HURT_SPEED) * 9;
      }
    }
    events.step = this.animate(dt);
    return events;
  }

  private startTraversal(ledge: Ledge) {
    this.endSlide();
    this.leaveWall();
    this.traversal = ledge.kind;
    this.progress = 0;
    this.jumpBuffer = 0;
    this.grounded = false;
    this.lean = 0;
    const rise = ledge.top - this.position.y;
    this.path.from.copy(this.position);
    this.path.to.copy(ledge.end);
    this.path.top = ledge.top;
    this.path.time = 0;
    this.path.duration = ledge.kind === "vault" ? 0.42 : 0.3 + rise * 0.15;
  }

  private traverse(dt: number) {
    const path = this.path;
    path.time += dt;
    const t = Math.min(1, path.time / path.duration);
    this.progress = t;
    const { smoothstep } = THREE.MathUtils;
    let across: number;
    let height: number;
    if (this.traversal === "vault") {
      across = t;
      // Rise over the obstacle, then come down the far side.
      const peak = path.top + 0.12;
      height =
        t < 0.5
          ? path.from.y + (peak - path.from.y) * Math.sin(t * Math.PI)
          : path.to.y + (peak - path.to.y) * Math.sin(t * Math.PI);
    } else {
      // Pull up first, then step forward over the lip.
      across = smoothstep(t, 0.45, 1);
      height =
        path.from.y + (path.to.y - path.from.y) * smoothstep(t, 0.05, 0.75);
    }
    this.position.lerpVectors(path.from, path.to, across);
    this.position.y = height;
    this.height = THREE.MathUtils.damp(this.height, CROUCH_HEIGHT, 8, dt);
    this.roll = THREE.MathUtils.damp(
      this.roll,
      this.traversal === "vault" ? Math.sin(t * Math.PI) * 0.16 : 0,
      12,
      dt,
    );
    this.dip = THREE.MathUtils.damp(
      this.dip,
      this.traversal === "climb" ? -Math.sin(t * Math.PI) * 0.22 : 0,
      12,
      dt,
    );
    this.bobAmount = 0;
    if (t < 1) return;

    const direction = path.to.clone().sub(path.from).setY(0).normalize();
    const speed = this.traversal === "vault" ? RUN_SPEED : 2;
    this.velocity.set(direction.x * speed, 0, direction.z * speed);
    this.position.copy(path.to);
    this.grounded = this.traversal === "climb";
    // Stay ducked if the space on top is too low to stand in.
    this.crouching = false;
    this.traversal = null;
    this.progress = 0;
    this.dipVelocity = 0;
  }

  /** Starts and keeps a wall run while airborne beside a wall. */
  private updateWall(dt: number, forward: number, solids: THREE.Box3[]) {
    if (this.grounded) {
      this.spentWall.set(0, 0, 0);
      this.leaveWall();
      return;
    }
    const found =
      forward > 0 && this.speed > WALL_MIN_SPEED
        ? findWall(this.position, this.yaw, solids)
        : null;
    if (!found) return this.leaveWall();
    if (this.wall === 0) {
      // One run per wall until the feet touch ground again.
      if (found.normal.dot(this.spentWall) > 0.9 || this.velocity.y > 3) return;
      this.wallTime = 0;
      this.velocity.y = Math.max(this.velocity.y, 1.6);
    }
    this.wallTime += dt;
    this.wall = found.side;
    this.wallNormal.copy(found.normal);
    // Keep the speed running along the wall, not into it.
    const into =
      this.velocity.x * found.normal.x + this.velocity.z * found.normal.z;
    this.velocity.x -= found.normal.x * into;
    this.velocity.z -= found.normal.z * into;
    this.velocity.y = Math.max(this.velocity.y, -1.5);
    if (this.wallTime > WALL_SECONDS) this.leaveWall();
  }

  private leaveWall() {
    if (this.wall === 0) return;
    this.wall = 0;
    this.spentWall.copy(this.wallNormal);
  }

  /**
   * Drops to the ground and gets up again. Jump, crouch and sprint also get up,
   * if there is headroom for it.
   */
  private updateProne(keys: Set<Action>, solids: THREE.Box3[]) {
    const pressed = this.pronePressed;
    this.pronePressed = false;
    if (this.traversal) return;
    if (!this.prone) {
      if (!pressed || !this.grounded) return;
      this.endSlide();
      this.prone = true;
      return;
    }
    // Holding: letting go gets up. Toggling: pressing again does.
    const done = this.holdProne ? !keys.has("prone") : pressed;
    const rise =
      done || this.jumpBuffer > 0 || this.crouchPressed || this.sprintPressed;
    if (!rise || this.collides(this.position, CROUCH_HEIGHT, solids)) return;
    this.prone = false;
    // The press that got you up does nothing else.
    this.jumpBuffer = 0;
    this.crouchPressed = false;
    this.sprintPressed = false;
  }

  /** Starts, cancels and finishes slides. Returns true when one begins. */
  private updateSlide(dt: number, keys: Set<Action>, mobility: number) {
    const pressed = this.crouchPressed;
    const sprintPressed = this.sprintPressed;
    this.crouchPressed = false;
    this.sprintPressed = false;
    this.slideCooldown -= dt;
    if (!keys.has("crouch")) this.ignoreCrouch = false;

    if (this.sliding) {
      this.slideTime += dt;
      if ((pressed || sprintPressed) && this.slideTime > SLIDE_CANCEL_AFTER) {
        // Cancel: pop straight back up and carry the speed into a run.
        this.endSlide();
        this.ignoreCrouch = true;
      } else if (
        this.slideTime > SLIDE_SECONDS ||
        this.speed < CROUCH_SPEED + 0.5 ||
        !this.grounded
      ) {
        this.endSlide();
      }
      return false;
    }

    // As in most shooters, only a sprint can turn into a slide.
    const ready =
      this.sprinting &&
      this.grounded &&
      this.slideCooldown <= 0 &&
      this.speed >= SLIDE_MIN_SPEED;
    if (!pressed || !ready) return false;
    const boost = Math.max(this.speed, SLIDE_SPEED * mobility) / this.speed;
    this.velocity.x *= boost;
    this.velocity.z *= boost;
    this.sliding = true;
    this.sprinting = false;
    this.slideTime = 0;
    this.ignoreCrouch = false;
    return true;
  }

  private endSlide() {
    if (!this.sliding) return;
    this.sliding = false;
    this.slideCooldown = SLIDE_COOLDOWN;
  }

  /** Slide physics: speed bleeds away, with a little steering. */
  private glide(dt: number, wish: THREE.Vector2) {
    const speed = this.speed;
    if (speed === 0) return;
    const remaining = Math.max(0, speed - SLIDE_DRAG * dt);
    const x = this.velocity.x + wish.x * 5 * dt;
    const z = this.velocity.z + wish.y * 5 * dt;
    const scale = remaining / (Math.hypot(x, z) || 1);
    this.velocity.x = x * scale;
    this.velocity.z = z * scale;
  }

  /** Q and E lean the head out, stopping short of walls. */
  private updateLean(dt: number, keys: Set<Action>, solids: THREE.Box3[]) {
    const wanted =
      this.sliding || this.sprinting || this.prone
        ? 0
        : Number(keys.has("leanRight")) - Number(keys.has("leanLeft"));
    const head = new THREE.Vector3(
      this.position.x,
      this.position.y + this.height - 0.15,
      this.position.z,
    );
    const reach = [1, 0.75, 0.5, 0.25].find((fraction) => {
      const side = wanted * fraction * LEAN_DISTANCE;
      const point = head.clone();
      point.x += Math.cos(this.yaw) * side;
      point.z -= Math.sin(this.yaw) * side;
      const space = new THREE.Box3().setFromCenterAndSize(
        point,
        new THREE.Vector3(0.3, 0.2, 0.3),
      );
      return !solids.some((solid) => solid.intersectsBox(space));
    });
    this.lean = THREE.MathUtils.damp(this.lean, wanted * (reach ?? 0), 12, dt);
  }

  /** Updates bob, lean and the landing spring. Returns true on a footfall. */
  private animate(dt: number) {
    this.dipVelocity += (-this.dip * 170 - this.dipVelocity * 18) * dt;
    this.dip += this.dipVelocity * dt;

    const lateral =
      this.velocity.x * Math.cos(this.yaw) -
      this.velocity.z * Math.sin(this.yaw);
    const tilt =
      (-lateral / RUN_SPEED) * 0.018 +
      (this.sliding ? 0.07 : 0) -
      this.wall * 0.14;
    this.strafeRoll = THREE.MathUtils.damp(this.strafeRoll, tilt, 9, dt);
    this.roll = this.strafeRoll - this.lean * 0.17;

    const speed = this.speed;
    const moving =
      (this.grounded || this.wall !== 0) && !this.sliding && speed > 0.4;
    this.bobAmount = THREE.MathUtils.damp(
      this.bobAmount,
      moving ? Math.min(speed / RUN_SPEED, 1.35) : 0,
      8,
      dt,
    );
    if (!moving) return false;
    const previous = Math.floor(this.stride / Math.PI);
    this.stride += (speed * dt * Math.PI) / 1.9;
    // Walking and crouching are silent.
    return Math.floor(this.stride / Math.PI) !== previous && speed > 3.3;
  }

  private applyFriction(dt: number) {
    const speed = this.speed;
    if (speed === 0) return;
    const scale =
      Math.max(0, speed - Math.max(speed, STOP_SPEED) * FRICTION * dt) / speed;
    this.velocity.x *= scale;
    this.velocity.z *= scale;
  }

  private bounds(position: THREE.Vector3, height: number) {
    return new THREE.Box3(
      new THREE.Vector3(
        position.x - RADIUS,
        position.y + 0.00001,
        position.z - RADIUS,
      ),
      new THREE.Vector3(
        position.x + RADIUS,
        position.y + height,
        position.z + RADIUS,
      ),
    );
  }

  private collides(
    position: THREE.Vector3,
    height: number,
    solids: THREE.Box3[],
  ) {
    const body = this.bounds(position, height);
    return solids.some((solid) => solid.intersectsBox(body));
  }

  private moveAxis(
    axis: "x" | "y" | "z",
    amount: number,
    solids: THREE.Box3[],
  ) {
    if (amount === 0) return;
    this.position[axis] += amount;
    const height = this.prone
      ? PRONE_HEIGHT
      : this.crouching
        ? CROUCH_HEIGHT
        : HEIGHT;
    for (const solid of solids) {
      if (!solid.intersectsBox(this.bounds(this.position, height))) continue;
      // Kerbs and stairs are walked up, not bumped into.
      const rise = solid.max.y - this.position.y;
      if (
        axis !== "y" &&
        this.velocity.y <= 0 &&
        rise > 0 &&
        rise <= STEP_HEIGHT
      ) {
        const raised = this.position.clone().setY(solid.max.y);
        if (!this.collides(raised, height, solids)) {
          this.position.y = solid.max.y;
          // The camera catches up smoothly.
          this.dip -= rise;
          continue;
        }
      }
      if (axis === "y") {
        if (amount < 0) {
          this.position.y = solid.max.y;
          this.grounded = true;
        } else {
          this.position.y = solid.min.y - height - 0.001;
        }
      } else {
        this.position[axis] =
          amount > 0
            ? solid.min[axis] - RADIUS - 0.001
            : solid.max[axis] + RADIUS + 0.001;
      }
      this.velocity[axis] = 0;
    }
  }
}

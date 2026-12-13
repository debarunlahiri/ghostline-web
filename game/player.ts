import * as THREE from "three";
import { PLAYER_START } from "./level";

const RADIUS = 0.35;
const HEIGHT = 1.8;
const CROUCH_HEIGHT = 1.3;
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

export class Player {
  /** Feet position. */
  readonly position = PLAYER_START.clone();
  readonly velocity = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  /** Camera lean while strafing, radians. */
  roll = 0;
  /** Landing spring offset, metres (negative is down). */
  dip = 0;
  grounded = true;
  crouching = false;
  sliding = false;
  sprinting = false;
  /** -1 leaning fully left, 1 fully right. */
  lean = 0;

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
  private sprintPressed = false;
  /** Set by a slide cancel: stand up even though the key is still held. */
  private ignoreCrouch = false;

  reset() {
    this.position.copy(PLAYER_START);
    this.velocity.set(0, 0, 0);
    this.yaw = 0;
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
  get cameraPosition() {
    const sway = Math.cos(this.stride) * 0.022 * this.bobAmount;
    const lift = Math.abs(Math.sin(this.stride)) * 0.045 * this.bobAmount;
    const camera = this.eye;
    camera.x += Math.cos(this.yaw) * sway;
    camera.z -= Math.sin(this.yaw) * sway;
    camera.y += lift + this.dip;
    return camera;
  }

  look(dx: number, dy: number, radiansPerPixel: number) {
    this.yaw -= dx * radiansPerPixel;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * radiansPerPixel, -1.5, 1.5);
  }

  pressCrouch() {
    this.crouchPressed = true;
  }

  pressSprint() {
    this.sprintPressed = true;
  }

  queueJump() {
    this.jumpBuffer = JUMP_BUFFER;
  }

  /** step: a footstep landed. landing: impact speed, or 0. slid: a slide began. */
  /** canSprint is false while firing or aiming, which drop you out of a sprint. */
  update(dt: number, keys: Set<string>, solids: THREE.Box3[], mobility: number, canSprint: boolean) {
    const forward = Number(keys.has("KeyW")) - Number(keys.has("KeyS"));
    const strafe = Number(keys.has("KeyD")) - Number(keys.has("KeyA"));
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const wish = new THREE.Vector2(-sin * forward + cos * strafe, -cos * forward - sin * strafe).normalize();

    const slid = this.updateSlide(dt, keys, mobility);
    const wantsCrouch = this.sliding || (keys.has("KeyC") && !this.ignoreCrouch);
    if (wantsCrouch) this.crouching = true;
    else if (this.crouching && !this.collides(this.position, HEIGHT, solids)) this.crouching = false;
    const stance = this.sliding ? SLIDE_HEIGHT : this.crouching ? CROUCH_HEIGHT : HEIGHT;
    this.height = THREE.MathUtils.damp(this.height, stance, 14, dt);
    this.updateLean(dt, keys, solids);

    const shift = keys.has("ShiftLeft") || keys.has("ShiftRight");
    const slow = keys.has("ControlLeft") || keys.has("ControlRight");
    this.sprinting = canSprint && shift && !slow && forward > 0 && !this.crouching;
    let top = this.crouching ? CROUCH_SPEED : slow ? WALK_SPEED : this.sprinting ? SPRINT_SPEED : RUN_SPEED;
    top *= mobility * (1 - Math.abs(this.lean) * 0.3);
    if (forward < 0) top *= BACKPEDAL;

    this.coyote = this.grounded ? COYOTE_TIME : this.coyote - dt;
    this.jumpBuffer -= dt;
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
    } else if (this.grounded) {
      this.applyFriction(dt);
    }
    if (!this.sliding && (forward !== 0 || strafe !== 0)) {
      // Only speed along the wished direction is limited, so pressing the
      // opposite key brakes harder than letting go (counter-strafing).
      const limit = this.grounded ? top : AIR_SPEED;
      const missing = limit - (this.velocity.x * wish.x + this.velocity.z * wish.y);
      if (missing > 0) {
        const gain = Math.min((this.grounded ? ACCELERATION : AIR_ACCELERATION) * top * dt, missing);
        this.velocity.x += wish.x * gain;
        this.velocity.z += wish.y * gain;
      }
    }
    this.velocity.y -= GRAVITY * dt;

    const wasAirborne = !this.grounded;
    const fallSpeed = -this.velocity.y;
    this.moveAxis("x", this.velocity.x * dt, solids);
    this.moveAxis("z", this.velocity.z * dt, solids);
    this.grounded = false;
    this.moveAxis("y", this.velocity.y * dt, solids);

    const landing = wasAirborne && this.grounded && fallSpeed > 2.5 ? fallSpeed : 0;
    if (landing > 0) {
      this.dipVelocity -= Math.min(landing * 0.2, 1.6);
      this.velocity.x *= 0.7;
      this.velocity.z *= 0.7;
    }
    return { step: this.animate(dt), landing, slid };
  }

  /** Starts, cancels and finishes slides. Returns true when one begins. */
  private updateSlide(dt: number, keys: Set<string>, mobility: number) {
    const pressed = this.crouchPressed;
    const sprintPressed = this.sprintPressed;
    this.crouchPressed = false;
    this.sprintPressed = false;
    this.slideCooldown -= dt;
    if (!keys.has("KeyC")) this.ignoreCrouch = false;

    if (this.sliding) {
      this.slideTime += dt;
      if ((pressed || sprintPressed) && this.slideTime > SLIDE_CANCEL_AFTER) {
        // Cancel: pop straight back up and carry the speed into a run.
        this.endSlide();
        this.ignoreCrouch = true;
      } else if (this.slideTime > SLIDE_SECONDS || this.speed < CROUCH_SPEED + 0.5 || !this.grounded) {
        this.endSlide();
      }
      return false;
    }

    // As in most shooters, only a sprint can turn into a slide.
    const ready = this.sprinting && this.grounded && this.slideCooldown <= 0 && this.speed >= SLIDE_MIN_SPEED;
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
  private updateLean(dt: number, keys: Set<string>, solids: THREE.Box3[]) {
    const wanted = this.sliding || this.sprinting ? 0 : Number(keys.has("KeyE")) - Number(keys.has("KeyQ"));
    const head = new THREE.Vector3(this.position.x, this.position.y + this.height - 0.15, this.position.z);
    const reach = [1, 0.75, 0.5, 0.25].find((fraction) => {
      const side = wanted * fraction * LEAN_DISTANCE;
      const point = head.clone();
      point.x += Math.cos(this.yaw) * side;
      point.z -= Math.sin(this.yaw) * side;
      const space = new THREE.Box3().setFromCenterAndSize(point, new THREE.Vector3(0.3, 0.2, 0.3));
      return !solids.some((solid) => solid.intersectsBox(space));
    });
    this.lean = THREE.MathUtils.damp(this.lean, wanted * (reach ?? 0), 12, dt);
  }

  /** Updates bob, lean and the landing spring. Returns true on a footfall. */
  private animate(dt: number) {
    this.dipVelocity += (-this.dip * 170 - this.dipVelocity * 18) * dt;
    this.dip += this.dipVelocity * dt;

    const lateral = this.velocity.x * Math.cos(this.yaw) - this.velocity.z * Math.sin(this.yaw);
    const tilt = (-lateral / RUN_SPEED) * 0.018 + (this.sliding ? 0.07 : 0);
    this.strafeRoll = THREE.MathUtils.damp(this.strafeRoll, tilt, 9, dt);
    this.roll = this.strafeRoll - this.lean * 0.17;

    const speed = this.speed;
    const moving = this.grounded && !this.sliding && speed > 0.4;
    this.bobAmount = THREE.MathUtils.damp(this.bobAmount, moving ? Math.min(speed / RUN_SPEED, 1.35) : 0, 8, dt);
    if (!moving) return false;
    const previous = Math.floor(this.stride / Math.PI);
    this.stride += (speed * dt * Math.PI) / 1.9;
    // Walking and crouching are silent.
    return Math.floor(this.stride / Math.PI) !== previous && speed > 3.3;
  }

  private applyFriction(dt: number) {
    const speed = this.speed;
    if (speed === 0) return;
    const scale = Math.max(0, speed - Math.max(speed, STOP_SPEED) * FRICTION * dt) / speed;
    this.velocity.x *= scale;
    this.velocity.z *= scale;
  }

  private bounds(position: THREE.Vector3, height: number) {
    return new THREE.Box3(
      new THREE.Vector3(position.x - RADIUS, position.y + 0.00001, position.z - RADIUS),
      new THREE.Vector3(position.x + RADIUS, position.y + height, position.z + RADIUS),
    );
  }

  private collides(position: THREE.Vector3, height: number, solids: THREE.Box3[]) {
    const body = this.bounds(position, height);
    return solids.some((solid) => solid.intersectsBox(body));
  }

  private moveAxis(axis: "x" | "y" | "z", amount: number, solids: THREE.Box3[]) {
    if (amount === 0) return;
    this.position[axis] += amount;
    const height = this.crouching ? CROUCH_HEIGHT : HEIGHT;
    for (const solid of solids) {
      if (!solid.intersectsBox(this.bounds(this.position, height))) continue;
      if (axis === "y") {
        if (amount < 0) {
          this.position.y = solid.max.y;
          this.grounded = true;
        } else {
          this.position.y = solid.min.y - height - 0.001;
        }
      } else {
        this.position[axis] =
          amount > 0 ? solid.min[axis] - RADIUS - 0.001 : solid.max[axis] + RADIUS + 0.001;
      }
      this.velocity[axis] = 0;
    }
  }
}

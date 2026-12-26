import * as THREE from "three";
import { ANKLE, Pose, type Grips, type Rig } from "./rig";

export type Motion =
  | "spawn"
  | "move"
  | "slide"
  | "prone"
  | "air"
  | "vault"
  | "climb"
  | "roll"
  | "wallrun"
  | "dance"
  | "dead";
/** The moves a dance can be made of, picked by number. */
export const DANCE = {
  wave: 0,
  disco: 1,
  pump: 2,
  moonwalk: 3,
  windmill: 4,
  headspin: 5,
  robot: 6,
  floss: 7,
  backflip: 8,
};
export const DANCE_MOVES = Object.keys(DANCE).length;

export type DeathStyle = "back" | "front" | "left" | "right";

export interface AnimationInput {
  motion: Motion;
  /** Velocity in rig space: x is the rig's left, z is forward. */
  vx: number;
  vz: number;
  vy: number;
  /** 0 standing, 1 fully crouched. */
  crouch: number;
  /** Aim elevation, radians up. */
  pitch: number;
  /** 0..1 progress of a vault, climb or roll. */
  progress: number;
  /** 0..1 through a reload, throw or melee; 0 when not doing it. */
  reload: number;
  toss: number;
  melee: number;
  /** 1 just after firing, decaying. */
  recoil: number;
  /** -1..1 tilted out to one side; positive is toward the rig's +x. */
  lean: number;
  /** -1..1 just after being hit, for a flinch. */
  flinch: number;
  /** 1 when the wall is on the rig's left, -1 on its right. */
  wall: number;
  death: DeathStyle;
}

export const IDLE_INPUT: AnimationInput = {
  motion: "move",
  vx: 0,
  vz: 0,
  vy: 0,
  crouch: 0,
  pitch: 0,
  progress: 0,
  reload: 0,
  toss: 0,
  melee: 0,
  recoil: 0,
  flinch: 0,
  lean: 0,
  wall: 0,
  death: "back",
};

/** Seconds to blend from one kind of movement into the next. */
const BLEND = 0.18;
const DEATH_SECONDS = 0.75;
const NO_GRIPS: Grips = {
  right: new THREE.Vector3(),
  left: new THREE.Vector3(0, 0.02, 0.3),
  muzzle: new THREE.Vector3(0, 0, 0.5),
};

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const ease = (t: number) => smoothstep(clamp(t, 0, 1), 0, 1);
/** Rises to 1 and falls back to 0 as t runs 0..1. */
const arc = (t: number) => Math.sin(clamp(t, 0, 1) * Math.PI);

/**
 * Procedural animation. Every frame builds a full target pose, then crossfades
 * from a snapshot whenever the kind of movement changes, so there are no pops.
 */
export class Animator {
  grips: Grips = NO_GRIPS;
  /** A gun too heavy to shoulder, carried at the waist. */
  waistCarry = false;
  /** Gait cycle position, 0..1. One cycle is a left and a right step. */
  phase = 0;
  readonly pose = new Pose();

  private readonly target = new Pose();
  private readonly from = new Pose();
  private motion: Motion = "move";
  private blend = 1;
  private time = Math.random() * 10;
  private gait = 0;
  private dirX = 0;
  private dirZ = 1;
  /** How far the hips are turned toward the way it is going. */
  private legYaw = 0;
  private backpedal = false;
  private deathTime = 0;
  private landing = 0;
  private airTime = 0;
  private crouch = 0;

  constructor(private readonly rig: Rig | null) {}

  update(dt: number, input: AnimationInput) {
    this.time += dt;
    // Stances change over a few frames even when the input flips at once.
    this.crouch = THREE.MathUtils.damp(this.crouch, input.crouch, 14, dt);
    if (input.motion !== this.motion) {
      // Touching down squashes the knees, harder after a long fall.
      if (this.motion === "air" && input.motion === "move")
        this.landing = Math.min(1, this.airTime * 1.6);
      this.from.copy(this.pose);
      // A finished roll is a full turn, which is the same as no turn.
      this.from.spin %= Math.PI * 2;
      if (this.from.spin > Math.PI) this.from.spin -= Math.PI * 2;
      this.motion = input.motion;
      this.blend = 0;
      this.deathTime = 0;
    }
    this.airTime = input.motion === "air" ? this.airTime + dt : 0;
    this.landing = Math.max(0, this.landing - dt * 4.5);
    this.build(dt, input);

    this.blend = Math.min(1, this.blend + dt / BLEND);
    if (this.blend < 1)
      this.pose.copy(this.from).lerp(this.target, ease(this.blend));
    else this.pose.copy(this.target);
    this.rig?.apply(this.pose);
  }

  private build(dt: number, input: AnimationInput) {
    const pose = this.target;
    const breathe = Math.sin(this.time * 1.9);

    pose.hips.set(0, 0.95, 0);
    pose.hipsRot.set(0, 0, 0);
    pose.spine.set(0.02 + breathe * 0.012, 0, 0);
    pose.chest.set(breathe * 0.01, 0, 0);
    pose.head.set(0, 0, 0);
    pose.footL.set(0.14, ANKLE, 0.07);
    pose.footR.set(-0.14, ANKLE, -0.09);
    pose.feet.set(0, 0);
    pose.spin = 0;

    this.aimGun(input);

    switch (input.motion) {
      case "spawn":
        this.spawn(input.progress);
        return;
      case "move":
        this.walk(dt, input);
        break;
      case "wallrun":
        this.walk(dt, input);
        pose.hips.x = -input.wall * 0.1;
        pose.hipsRot.z = input.wall * 0.28;
        pose.head.z = -input.wall * 0.2;
        // The hand on the wall side reaches out to brush it.
        if (input.wall > 0)
          pose.handL.set(0.55, 0.12 + Math.sin(this.time * 12) * 0.04, 0.12);
        break;
      case "slide":
        this.slide();
        break;
      case "prone":
        this.prone(input);
        break;
      case "air":
        this.air(input);
        break;
      case "vault":
        this.vault(input.progress);
        break;
      case "climb":
        this.climb(input.progress);
        break;
      case "roll":
        this.roll(input.progress);
        break;
      case "dead":
        this.die(dt, input.death);
        return;
      // For a dance, progress is the song's beat and vx picks the moves.
      case "dance":
        this.dance(input.progress, input.vx);
        return;
    }

    if (input.reload > 0) this.reload(input.reload);
    if (input.toss > 0) this.toss(input.toss);
    if (input.melee > 0) this.melee(input.melee);

    if (this.landing > 0) {
      const squash = arc(1 - this.landing) * this.landing;
      pose.hips.y -= squash * 0.3;
      pose.spine.x += squash * 0.35;
    }
    pose.hips.x += input.lean * 0.12;
    pose.spine.z -= input.lean * 0.4;
    // The head stays nearer level than the body.
    pose.head.z += input.lean * 0.2;
    pose.spine.x -= Math.abs(input.flinch) * 0.22;
    pose.spine.y += input.flinch * 0.3;
    pose.head.x -= Math.abs(input.flinch) * 0.25;
  }

  /** The default upper body: gun shouldered and pointed along the aim. */
  private aimGun(input: AnimationInput) {
    const pose = this.target;
    pose.chest.x -= input.pitch * 0.35;
    pose.head.x -= input.pitch * 0.25;
    const angle = -input.pitch * 0.65 - input.recoil * 0.12;
    pose.gunRot.set(angle, 0, 0);
    // Swing the gun about the shoulders so the hands stay within reach.
    const offset = new THREE.Vector3(-0.1, -0.11, 0.17 - input.recoil * 0.06);
    offset.applyAxisAngle(AXIS_X, angle);
    pose.gun.set(offset.x, 0.19 + offset.y, offset.z);
    if (this.waistCarry) {
      // Out to the right of the hip, leaning back against the weight.
      pose.gun.set(-0.2, -0.2 - angle * 0.15, 0.24 - input.recoil * 0.04);
      pose.spine.x -= 0.08;
    }
    this.holdGun(true, true);
  }

  private holdGun(right: boolean, left: boolean) {
    const pose = this.target;
    const turn = new THREE.Euler(pose.gunRot.x, pose.gunRot.y, pose.gunRot.z);
    if (right) pose.handR.copy(this.grips.right).applyEuler(turn).add(pose.gun);
    if (left) pose.handL.copy(this.grips.left).applyEuler(turn).add(pose.gun);
  }

  /**
   * Walking and running. A planted foot travels backwards at exactly the body's
   * speed, so feet never skate.
   */
  private walk(dt: number, input: AnimationInput) {
    const pose = this.target;
    const speed = Math.hypot(input.vx, input.vz);
    const moving = clamp(speed / 0.9, 0, 1);
    this.gait = THREE.MathUtils.damp(this.gait, moving, 10, dt);
    if (speed > 0.15) {
      // Turning round passes through a short step instead of snapping the feet.
      this.dirX = THREE.MathUtils.damp(this.dirX, input.vx / speed, 12, dt);
      this.dirZ = THREE.MathUtils.damp(this.dirZ, input.vz / speed, 12, dt);
    }
    const run = clamp((speed - 1.8) / 2.6, 0, 1);
    // The hips turn into the direction of travel and the chest stays on aim,
    // so going sideways is a run at an angle, not a frantic shuffle. Moving
    // mostly backwards, the hips face the other way and the legs backpedal.
    if (this.dirZ < -0.45) this.backpedal = true;
    else if (this.dirZ > -0.25) this.backpedal = false;
    const ahead = this.backpedal ? -1 : 1;
    const wanted =
      speed > 0.15
        ? clamp(
            Math.atan2(this.dirX * ahead, this.dirZ * ahead),
            -MAX_LEG_YAW,
            MAX_LEG_YAW,
          )
        : 0;
    this.legYaw = THREE.MathUtils.damp(this.legYaw, wanted, 9, dt);
    const yaw = this.legYaw * this.gait;

    // Ground covered while one foot stays planted, and how long it stays.
    const stride = lerp(0.72, 0.94, run) * (1 - this.crouch * 0.35);
    const duty = lerp(0.62, 0.34, run);
    this.phase = (this.phase + (speed * dt * duty) / stride) % 1;

    const gait = this.gait;
    const lift = lerp(0.09, 0.34, run) * (1 - this.crouch * 0.4);
    // A swinging foot leaves and meets the ground already moving with it.
    const carry = (-(1 - duty) / duty) * 0.6;
    const foot = (offset: number, out: THREE.Vector3, side: number) => {
      const t = (this.phase + offset) % 1;
      let along: number;
      let height = 0;
      let pitch = 0;
      if (t < duty) {
        along = stride * (0.5 - t / duty);
        // The heel peels up before the foot leaves.
        pitch = ease((t / duty - 0.65) / 0.35) * lerp(0.35, 0.7, run);
      } else {
        const q = (t - duty) / (1 - duty);
        const q2 = q * q;
        const q3 = q2 * q;
        along =
          stride *
          (-0.5 * (2 * q3 - 3 * q2 + 1) +
            0.5 * (3 * q2 - 2 * q3) +
            carry * (2 * q3 - 3 * q2 + q));
        // Highest early on, as the heel kicks up behind.
        height = Math.sin(q ** 0.8 * Math.PI) * lift;
        pitch =
          lerp(0.35, 0.7, run) * (1 - ease(q / 0.5)) +
          Math.sin(q * Math.PI) * lerp(0.1, 0.5, run) -
          ease((q - 0.6) / 0.4) * 0.2 * (1 - run);
      }
      out.set(
        lerp(out.x, side * 0.11 * Math.cos(yaw) + this.dirX * along, gait),
        ANKLE + height * gait,
        lerp(out.z, -side * 0.11 * Math.sin(yaw) + this.dirZ * along, gait),
      );
      return pitch * gait;
    };
    pose.feet.set(foot(0, pose.footL, 1), foot(0.5, pose.footR, -1));

    const step = Math.cos((this.phase - duty / 2) * Math.PI * 4);
    // Walking vaults over the planted leg; running sinks into it.
    const bounce = lerp(0.022, -0.04, run) * step * gait;
    pose.hips.y =
      0.95 -
      gait * lerp(0.07, 0.11, run) +
      bounce -
      this.crouch * 0.4 +
      Math.sin(this.time * 1.9) * 0.004;
    pose.hips.z -= this.crouch * 0.08;
    // Weight rides over whichever foot is down.
    const swing = Math.cos(this.phase * Math.PI * 2);
    const weight = Math.sin(this.phase * Math.PI * 2);
    pose.hips.x += weight * gait * lerp(0.025, 0.012, run);
    // The hip leads the forward foot and the shoulders answer it.
    const twist = -swing * 0.1 * gait * ahead;
    pose.hipsRot.y = yaw + twist;
    pose.hipsRot.z = weight * 0.035 * gait;
    pose.spine.y -= yaw + twist * 1.3;
    pose.spine.x += gait * run * 0.22 * this.dirZ + this.crouch * 0.4;
    pose.spine.z = -this.dirX * gait * run * 0.1 - pose.hipsRot.z;
    pose.head.x -= gait * run * 0.14 + this.crouch * 0.3;

    // Flat out, the gun comes down across the chest instead of staying up.
    const sprint =
      clamp((speed - 3.8) / 0.9, 0, 1) *
      clamp(1 - input.recoil * 4, 0, 1) *
      (this.waistCarry ? 0 : 1);
    pose.gun.x += sprint * 0.05;
    pose.gun.y -= sprint * 0.1;
    pose.gun.z -= sprint * 0.03;
    pose.gunRot.x += sprint * 0.3;
    pose.gunRot.y += sprint * 0.55;

    // The gun rides the stride.
    const jog = gait * lerp(0.008, 0.022, run);
    pose.gun.x += swing * jog;
    pose.gun.y += Math.abs(Math.cos(this.phase * Math.PI * 2)) * jog;
    this.holdGun(true, true);
  }

  /** Flat on the front, propped on the elbows with the gun out ahead. */
  private prone(input: AnimationInput) {
    const pose = this.target;
    pose.hips.set(0, 0.17, -0.25);
    pose.hipsRot.set(1.45, 0, 0);
    pose.spine.set(-0.1, 0, 0);
    pose.chest.set(-0.15 - input.pitch * 0.3, 0, 0);
    pose.head.set(-1.05 - input.pitch * 0.25, 0, 0);
    pose.footL.set(0.2, 0.09, -1.08);
    pose.footR.set(-0.22, 0.09, -1.02);
    pose.feet.set(1.3, 1.3);
    // The chest is nearly level, so the gun is turned back to point ahead.
    pose.gunRot.set(-1.2 - input.pitch * 0.5 - input.recoil * 0.1, 0, 0);
    pose.gun.set(-0.1, 0.34 - input.recoil * 0.05, 0.14);
    this.holdGun(true, true);
  }

  private slide() {
    const pose = this.target;
    pose.hips.set(0, 0.36, -0.06);
    pose.hipsRot.set(-0.55, 0.25, 0.1);
    pose.spine.x = 0.3;
    pose.chest.x += 0.2;
    pose.head.x += 0.1;
    pose.footL.set(0.14, ANKLE + 0.04, 0.78);
    pose.footR.set(-0.3, ANKLE, 0.22);
    pose.feet.set(-0.5, 0);
  }

  private air(input: AnimationInput) {
    const pose = this.target;
    // 1 while rising, 0 once falling fast.
    const rising = clamp((input.vy + 3) / 7, 0, 1);
    pose.hips.y = 0.95;
    pose.spine.x = lerp(0.08, 0.2, rising);
    pose.footL.set(0.14, lerp(0.18, 0.48, rising), lerp(0.16, 0.26, rising));
    pose.footR.set(-0.14, lerp(0.12, 0.3, rising), lerp(-0.14, -0.26, rising));
    pose.feet.set(lerp(-0.1, 0.4, rising), lerp(0.2, 0.7, rising));
  }

  /**
   * Dropping in: fall with arms out, land in a deep crouch with one hand on
   * the floor, then rise and bring the gun up.
   */
  private spawn(t: number) {
    const pose = this.target;
    const land = ease((t - 0.28) / 0.12);
    const rise = ease((t - 0.55) / 0.4);
    const down = land * (1 - rise);
    const falling = 1 - land;

    // Start from the combat stance the sequence ends in.
    const handL = pose.handL.clone();
    const handR = pose.handR.clone();
    const gun = pose.gun.clone();

    pose.hips.y = 0.95 - down * 0.52;
    pose.spine.x = down * 0.55 + falling * 0.1;
    pose.head.x = -down * 0.4 + falling * 0.15;
    pose.footL.set(
      0.14 + down * 0.1,
      ANKLE + falling * 0.34,
      0.07 + down * 0.22,
    );
    pose.footR.set(
      -0.14 - down * 0.08,
      ANKLE + falling * 0.18,
      -0.09 - down * 0.3,
    );
    pose.feet.set(falling * 0.5, falling * 0.7 + down * 0.5);
    pose.gun.lerp(tmp.set(-0.24, -0.08, 0.12), 1 - rise).lerp(gun, rise);
    pose.gunRot.x = pose.gunRot.x * rise + 0.9 * (1 - rise);
    this.holdGun(true, false);
    pose.handR.lerp(handR, rise);
    // The free hand flies out in the air, then braces on the floor.
    tmp.set(0.56, 0.34, 0).lerp(tmp2.set(0.3, -0.38, 0.36), land);
    pose.handL.copy(tmp).lerp(handL, rise);
  }

  /** One hand plants on the obstacle and the legs swing over to the side. */
  private vault(t: number) {
    const pose = this.target;
    const over = arc(t);
    pose.hips.set(-over * 0.14, 0.95 - over * 0.12, 0);
    pose.hipsRot.set(0, -over * 0.3, -over * 0.55);
    pose.spine.set(0.3 * over, 0, over * 0.35);
    pose.head.z = over * 0.2;
    pose.footL.set(0.14 - over * 0.5, ANKLE + over * 0.55, 0.07 + over * 0.1);
    pose.footR.set(
      -0.14 - over * 0.45,
      ANKLE + over * 0.42,
      -0.09 - over * 0.2,
    );
    pose.feet.set(over * 0.4, over * 0.6);
    pose.handL.lerp(tmp.set(0.34, -0.3, 0.26), over);
  }

  /** Reach up, pull, then push down and step up. */
  private climb(t: number) {
    const pose = this.target;
    const push = ease((t - 0.35) / 0.5);
    const hands = arc(t * 0.85 + 0.15);
    pose.gun.set(0.02, 0.06, -0.26);
    pose.gunRot.set(-1.25, 0, 0.5);
    for (const [hand, side] of [
      [pose.handL, 1],
      [pose.handR, -1],
    ] as const) {
      tmp.set(side * 0.23, lerp(0.7, -0.14, push), lerp(0.28, 0.32, push));
      hand.set(side * 0.25, -0.2, 0.2).lerp(tmp, hands);
    }
    pose.spine.x = lerp(-0.1, 0.5, push) * arc(t);
    pose.head.x = -0.35 * (1 - push) * arc(t);
    const scramble = arc(t);
    pose.hips.y = 0.95 - scramble * 0.1;
    pose.footL.set(0.14, ANKLE + arc(t / 0.7) * 0.3, 0.07 + scramble * 0.12);
    pose.footR.set(
      -0.14,
      ANKLE + arc((t - 0.3) / 0.7) * 0.62,
      -0.09 + arc((t - 0.3) / 0.7) * 0.34,
    );
    pose.feet.set(scramble * 0.5, scramble * 0.2);
  }

  private roll(t: number) {
    const pose = this.target;
    const tuck = ease(arc(t) * 1.8);
    pose.spin = Math.PI * 2 * ease(t);
    pose.hips.y = 0.95 - tuck * 0.45;
    pose.spine.x = tuck * 0.9;
    pose.chest.x += tuck * 0.4;
    pose.head.x = tuck * 0.5;
    pose.footL.set(0.13, ANKLE + tuck * 0.16, tuck * 0.24);
    pose.footR.set(-0.13, ANKLE + tuck * 0.22, tuck * 0.08);
  }

  /** A mag change: the support hand drops to the belt and comes back. */
  /** One move of the dance, in time with the beat. */
  private dance(beat: number, style: number) {
    const pose = this.target;
    const bounce = Math.abs(Math.sin(beat * Math.PI));
    const sway = Math.sin(beat * Math.PI);
    // Which half of a two beat figure this is.
    const side = Math.floor(beat / 2) % 2 === 0 ? 1 : -1;
    pose.hips.set(sway * 0.09, 0.95 - (1 - bounce) * 0.11, 0);
    pose.hipsRot.set(0, sway * 0.22, sway * 0.07);
    pose.spine.set(0.05, -sway * 0.15, -sway * 0.12);
    pose.head.set((1 - bounce) * 0.22 - 0.08, sway * 0.2, sway * 0.1);
    pose.footL.set(0.2, ANKLE + (side > 0 ? bounce * 0.07 : 0), 0.04);
    pose.footR.set(-0.2, ANKLE + (side < 0 ? bounce * 0.07 : 0), -0.04);
    switch (style) {
      case DANCE.wave:
        // Both hands in the air, waving together.
        pose.handL.set(0.28 + sway * 0.14, 0.62 + bounce * 0.08, 0.08);
        pose.handR.set(-0.28 + sway * 0.14, 0.62 + bounce * 0.08, 0.08);
        break;
      case DANCE.disco: {
        // Pointing to the sky and across the body, swapping sides.
        const [up, down] =
          side > 0 ? [pose.handL, pose.handR] : [pose.handR, pose.handL];
        up.set(side * 0.5, 0.62, 0.1);
        down.set(-side * 0.2, -0.22 + bounce * 0.06, 0.16);
        pose.chest.y = side * 0.25;
        break;
      }
      case DANCE.pump: {
        const reach = Math.sin(beat * Math.PI * 2) * 0.17;
        pose.handL.set(0.25, 0.2 + reach, 0.3);
        pose.handR.set(-0.25, 0.2 - reach, 0.3);
        break;
      }
      case DANCE.moonwalk: {
        // One foot slides back flat while the other waits up on its toe.
        const step = beat % 2;
        const slide = (at: number) => (at < 1 ? 0.3 - at * 0.6 : -0.3 + (at - 1) * 0.6);
        const toe = (at: number) => (at < 1 ? 0 : arc(at - 1));
        const other = (step + 1) % 2;
        pose.hips.set(0, 0.9, 0);
        pose.hipsRot.set(0, 0, 0);
        pose.spine.set(0.22, 0, 0);
        pose.head.set(-0.12, sway * 0.25, 0);
        pose.footL.set(0.11, ANKLE + toe(step) * 0.1, slide(step));
        pose.footR.set(-0.11, ANKLE + toe(other) * 0.1, slide(other));
        pose.feet.set(toe(step) * 0.7, toe(other) * 0.7);
        pose.handL.set(0.27, -0.25, -slide(step) * 0.5);
        pose.handR.set(-0.27, -0.25, -slide(other) * 0.5);
        break;
      }
      case DANCE.windmill: {
        // Flat on its back, legs wide in the air and scissoring round.
        const scissor = Math.sin(beat * Math.PI * 2);
        pose.hips.set(0, 0.95, 0);
        pose.hipsRot.set(0, 0, 0);
        pose.spine.set(0.12, 0, 0);
        pose.head.set(0.3, 0, 0);
        pose.footL.set(0.62, 0.34, 0.4 + scissor * 0.3);
        pose.footR.set(-0.62, 0.34, 0.4 - scissor * 0.3);
        // Arms folded across the chest.
        pose.handL.set(-0.08, -0.04, 0.24);
        pose.handR.set(0.08, -0.1, 0.24);
        pose.spin = -Math.PI / 2;
        break;
      }
      case DANCE.headspin: {
        // Upside down on head and hands, legs in a wide split.
        const split = 0.6 + Math.sin(beat * Math.PI) * 0.1;
        pose.hips.set(0, 0.95, 0);
        pose.hipsRot.set(0, 0, 0);
        pose.spine.set(0, 0, 0);
        pose.head.set(0, 0, 0);
        pose.footL.set(split, 0.36, 0.12);
        pose.footR.set(-split, 0.36, -0.12);
        pose.handL.set(0.36, 0.55, 0.16);
        pose.handR.set(-0.36, 0.55, 0.16);
        pose.spin = Math.PI;
        break;
      }
      case DANCE.backflip: {
        // Crouch and swing on one beat, over in a tucked flip on the next.
        const t = (beat % 2) - 1;
        pose.hipsRot.set(0, 0, 0);
        if (t < 0) {
          const dip = arc(t + 1);
          pose.hips.set(0, 0.93 - dip * 0.35, 0);
          pose.spine.set(dip * 0.5, 0, 0);
          pose.handL.set(0.28, -0.2, -dip * 0.3);
          pose.handR.set(-0.28, -0.2, -dip * 0.3);
        } else {
          const tuck = arc(t);
          pose.hips.set(0, 0.93, 0);
          pose.spine.set(tuck * 0.5, 0, 0);
          pose.footL.set(0.14, ANKLE + tuck * 0.45, tuck * 0.3);
          pose.footR.set(-0.14, ANKLE + tuck * 0.45, tuck * 0.3);
          pose.handL.set(0.2, 0.05, 0.35);
          pose.handR.set(-0.2, 0.05, 0.35);
          pose.spin = -ease(t) * Math.PI * 2;
        }
        break;
      }
      case DANCE.robot: {
        // Stiff, jumping from one held shape to the next on each beat.
        const frame = Math.floor(beat) % 4;
        const shapes = [
          [0.42, 0.16, 0.28, -0.42, -0.22, 0.2],
          [0.42, 0.45, 0.12, -0.42, 0.16, 0.28],
          [0.22, 0.16, 0.45, -0.42, 0.45, 0.12],
          [0.42, -0.22, 0.2, -0.22, 0.16, 0.45],
        ];
        const [lx, ly, lz, rx, ry, rz] = shapes[frame];
        const look = [-0.5, 0, 0.5, 0][frame];
        pose.hips.set(0, 0.93, 0);
        pose.hipsRot.set(0, look * 0.5, 0);
        pose.spine.set(0, 0, 0);
        pose.head.set(0, look, 0);
        pose.footL.set(0.16, ANKLE, 0);
        pose.footR.set(-0.16, ANKLE, 0);
        pose.handL.set(lx, ly, lz);
        pose.handR.set(rx, ry, rz);
        break;
      }
      case DANCE.floss: {
        // Straight arms one way, hips the other, front then behind.
        const swing = Math.sin(beat * Math.PI * 2);
        const depth = Math.floor(beat) % 2 === 0 ? 0.2 : -0.18;
        pose.hips.x = -swing * 0.14;
        pose.hipsRot.z = -swing * 0.12;
        pose.spine.z = swing * 0.1;
        pose.handL.set(0.12 + swing * 0.34, -0.33, depth);
        pose.handR.set(-0.12 + swing * 0.34, -0.33, -depth);
        break;
      }
    }
  }

  private reload(t: number) {
    const pose = this.target;
    const dip = arc(t);
    pose.gunRot.x += dip * 0.35;
    pose.gunRot.z += dip * 0.6;
    this.holdGun(true, true);
    const fetch = arc((t - 0.12) / 0.66);
    pose.handL.lerp(tmp.set(0.17, -0.34, 0.14), ease(fetch));
    pose.head.x += dip * 0.18;
  }

  /** Wind back with the free arm, then throw over the shoulder. */
  private toss(t: number) {
    const pose = this.target;
    const wind = ease(t / 0.45);
    const throwing = ease((t - 0.45) / 0.25);
    const settle = ease((t - 0.75) / 0.25);
    const held = pose.handL.clone();
    const back = tmp.set(0.36, 0.36, -0.22);
    pose.handL
      .lerp(back, wind)
      .lerp(tmp2.set(0.14, 0.16, 0.6), throwing)
      .lerp(held, settle);
    pose.chest.y += (wind * 0.45 - throwing * 0.85) * (1 - settle);
    pose.spine.x += throwing * 0.2 * (1 - settle);
  }

  /** A forward jab with the gun. */
  private melee(t: number) {
    const pose = this.target;
    const strike = arc(t);
    pose.gun.z += strike * 0.2;
    pose.gun.y += strike * 0.04;
    pose.gunRot.y += strike * 0.7;
    pose.spine.y -= strike * 0.3;
    pose.spine.x += strike * 0.2;
    this.holdGun(true, true);
  }

  /** Knees give way, then the body goes over in the direction it was hit. */
  private die(dt: number, style: DeathStyle) {
    const pose = this.target;
    this.deathTime += dt;
    const t = clamp(this.deathTime / DEATH_SECONDS, 0, 1);
    const buckle = ease(t / 0.4);
    // Gravity: slow to start, fast at the end.
    const fall = clamp((t - 0.18) / 0.82, 0, 1) ** 2;
    const lean = style === "back" ? -1 : style === "front" ? 1 : 0;
    const roll = style === "left" ? -1 : style === "right" ? 1 : 0;

    pose.hips.set(
      -roll * fall * 0.35,
      lerp(0.95 - buckle * 0.35, 0.17, fall),
      lean * fall * 0.25,
    );
    pose.hipsRot.set(lean * fall * 1.5, 0, roll * fall * 1.5);
    pose.spine.set(
      lean * buckle * 0.2 * (1 - fall),
      0,
      roll * buckle * 0.2 * (1 - fall),
    );
    pose.chest.set(0, 0, 0);
    pose.head.set(
      lean * buckle * 0.45 * (1 - fall * 0.6),
      0,
      roll * buckle * 0.4,
    );
    // Legs trail on the opposite side from where the body ends up.
    // Face down, the knees bend toward the floor, so the feet come up to keep
    // them from sinking through it.
    const heels = lean > 0 ? fall * 0.28 : 0;
    pose.footL.set(
      0.17 + roll * fall * 0.45,
      ANKLE + fall * 0.04 + heels,
      0.07 - lean * fall * 0.6,
    );
    pose.footR.set(
      -0.17 + roll * fall * 0.45,
      ANKLE + heels,
      -0.09 - lean * fall * 0.45,
    );
    pose.feet.set(-lean * fall * 0.9, -lean * fall * 0.7);
    pose.handL.set(0.3 + fall * 0.2, lerp(-0.25, 0.3, fall), 0.12);
    pose.handR.set(-0.3 - fall * 0.2, lerp(-0.25, 0.05, fall), 0.16);
    pose.spin = 0;
  }
}

const AXIS_X = new THREE.Vector3(1, 0, 0);
/** As far as the hips twist from the chest, in radians. */
const MAX_LEG_YAW = 1.15;
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

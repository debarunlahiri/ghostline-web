import * as THREE from "three";
import { ANKLE, Pose, type Grips, type Rig } from "./rig";

export type Motion =
  | "spawn"
  | "move"
  | "slide"
  | "air"
  | "vault"
  | "climb"
  | "roll"
  | "wallrun"
  | "dead";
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
    }

    if (input.reload > 0) this.reload(input.reload);
    if (input.toss > 0) this.toss(input.toss);
    if (input.melee > 0) this.melee(input.melee);

    if (this.landing > 0) {
      const squash = arc(1 - this.landing) * this.landing;
      pose.hips.y -= squash * 0.3;
      pose.spine.x += squash * 0.35;
    }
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
    // Ground covered while one foot stays planted, and how long it stays.
    const stride = lerp(0.5, 0.68, run) * (1 - this.crouch * 0.25);
    const duty = lerp(0.62, 0.36, run);
    this.phase = (this.phase + (speed * dt * duty) / stride) % 1;

    const gait = this.gait;
    const lift = lerp(0.1, 0.3, run) * (1 - this.crouch * 0.4);
    const foot = (offset: number, out: THREE.Vector3, side: number) => {
      const t = (this.phase + offset) % 1;
      let along: number;
      let height = 0;
      let pitch = 0;
      if (t < duty) {
        along = stride * (0.5 - t / duty);
      } else {
        const q = (t - duty) / (1 - duty);
        along = stride * (-0.5 + ease(q));
        height = Math.sin(q * Math.PI) * lift;
        // Toe trails on the way up and lifts before the heel strikes.
        pitch = Math.sin(q * Math.PI * 2) * lerp(0.35, 0.8, run);
      }
      out.set(
        lerp(out.x, side * 0.11 + this.dirX * along, gait),
        ANKLE + height * gait,
        lerp(out.z, this.dirZ * along, gait),
      );
      return pitch * gait;
    };
    pose.feet.set(foot(0, pose.footL, 1), foot(0.5, pose.footR, -1));

    const step = Math.cos((this.phase - duty / 2) * Math.PI * 4);
    // Walking vaults over the planted leg; running sinks into it.
    const bounce = lerp(0.022, -0.045, run) * step * gait;
    pose.hips.y =
      0.95 -
      gait * lerp(0.07, 0.11, run) +
      bounce -
      this.crouch * 0.4 +
      Math.sin(this.time * 1.9) * 0.004;
    pose.hips.z -= this.crouch * 0.08;
    const swing = Math.sin(this.phase * Math.PI * 2);
    pose.hipsRot.y = swing * 0.12 * gait * this.dirZ;
    pose.hipsRot.z = swing * 0.04 * gait;
    pose.spine.y -= pose.hipsRot.y * 1.4;
    pose.spine.x += gait * run * 0.2 * this.dirZ + this.crouch * 0.4;
    pose.spine.z = -this.dirX * gait * run * 0.12;
    pose.head.x -= gait * run * 0.12 + this.crouch * 0.3;

    // The gun rides the stride.
    const jog = gait * lerp(0.008, 0.022, run);
    pose.gun.x += swing * jog;
    pose.gun.y += Math.abs(Math.cos(this.phase * Math.PI * 2)) * jog;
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
    pose.footL.set(
      0.17 + roll * fall * 0.45,
      ANKLE + fall * 0.04,
      0.07 - lean * fall * 0.6,
    );
    pose.footR.set(
      -0.17 + roll * fall * 0.45,
      ANKLE,
      -0.09 - lean * fall * 0.45,
    );
    pose.feet.set(-lean * fall * 0.9, -lean * fall * 0.7);
    pose.handL.set(0.3 + fall * 0.2, lerp(-0.25, 0.3, fall), 0.12);
    pose.handR.set(-0.3 - fall * 0.2, lerp(-0.25, 0.05, fall), 0.16);
    pose.spin = 0;
  }
}

const AXIS_X = new THREE.Vector3(1, 0, 0);
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

import * as THREE from "three";
import type { Difficulty } from "../config";

/** How much of what they notice the enemies act on. */
const SKILL: Record<Difficulty, number> = {
  rookie: 0.5,
  agent: 0.8,
  phantom: 1,
};
/** Seconds between looks at how you are moving. */
const SAMPLE = 0.2;
/** Slower than this counts as standing still. */
const MOVING = 2;

interface Mover {
  velocity: THREE.Vector3;
  yaw: number;
  /** -1 leaning left, 1 right. */
  lean: number;
}

/**
 * What the enemies have picked up about how you play, shared by all of them.
 * Recent behaviour counts most, so changing your ways shakes it off. A new
 * round starts from nothing.
 */
export class Habits {
  /** 0 to 1: how well your movement has been guessed lately. */
  predictability = 0;
  /** -1 to 1: the side you tend to come out on. */
  private bias = 0;
  private sightings = 0;
  private sinceSighting = 0;
  private sample = 0;
  private readonly velocity = new THREE.Vector3();
  private readonly guess = new THREE.Vector3();
  private yaw = 0;
  private lean = 0;
  /** Which way you last strafed, for how long, and how long you usually do. */
  private strafe = 0;
  private held = 0;
  private holds: number[] = [];
  readonly skill: number;

  constructor(difficulty: Difficulty) {
    this.skill = SKILL[difficulty];
  }

  update(dt: number, { velocity, yaw, lean }: Mover) {
    this.velocity.set(velocity.x, 0, velocity.z);
    this.yaw = yaw;
    this.lean = lean;
    this.sinceSighting += dt;
    this.held += dt;

    const across = this.across();
    const strafe = Math.abs(across) < MOVING ? 0 : Math.sign(across);
    if (strafe !== 0 && strafe !== this.strafe) {
      if (this.strafe !== 0 && this.held < 2) {
        this.holds.push(this.held);
        if (this.holds.length > 4) this.holds.shift();
      }
      this.strafe = strafe;
      this.held = 0;
    }

    this.sample += dt;
    if (this.sample < SAMPLE) return;
    this.sample = 0;
    // Grade the last guess, then make the next one.
    if (this.velocity.length() > MOVING || this.guess.length() > MOVING) {
      const miss = this.velocity.distanceTo(this.guess);
      const right = Math.max(0, 1 - miss / 5);
      this.predictability += (right - this.predictability) * 0.06;
    }
    this.guess.copy(this.velocity);
    // A steady left-right rhythm gives away the next turn.
    const rhythm = this.rhythm();
    if (rhythm && this.held + SAMPLE >= rhythm) {
      const side = this.side();
      this.guess.addScaledVector(side, -2 * this.guess.dot(side));
    }
  }

  /** The side you are coming out on now: -1 left, 1 right, 0 neither. */
  exit() {
    if (Math.abs(this.lean) > 0.5) return Math.sign(this.lean);
    const across = this.across();
    return Math.abs(across) < MOVING ? 0 : Math.sign(across);
  }

  /**
   * Notes you coming into view, and returns 0 to 1 for how much that was
   * expected.
   */
  sighted() {
    const side = this.exit();
    if (side === 0) return 0;
    const sure = Math.min(1, this.sightings / 5);
    const expected = Math.max(0, this.bias * side) * sure * this.skill;
    // One appearance, however many of them see it.
    if (this.sinceSighting > 1) {
      this.sinceSighting = 0;
      this.sightings += 1;
      this.bias += (side - this.bias) * 0.2;
    }
    return expected;
  }

  /** Where you are likely to have got to after this long, as an offset. */
  lead(seconds: number) {
    return this.velocity
      .clone()
      .multiplyScalar(seconds * this.predictability * this.skill);
  }

  private side() {
    return new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }

  private across() {
    return this.velocity.dot(this.side());
  }

  /** How long you hold each strafe, when you are regular about it. */
  private rhythm() {
    if (this.holds.length < 3) return 0;
    const mean = this.holds.reduce((a, b) => a + b, 0) / this.holds.length;
    const spread = Math.max(...this.holds.map((h) => Math.abs(h - mean)));
    return spread < mean * 0.3 ? mean : 0;
  }
}

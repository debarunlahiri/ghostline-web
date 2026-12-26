import * as THREE from "three";
import type { Motion } from "../animator";
import { STEP, type Move, type NavGrid } from "../nav";
import type { Archetype } from "../enemies";
import {
  GRAVITY,
  BODY_RADIUS,
  PERSONAL_SPACE,
  type BotWorld,
  type Traversal,
} from "./types";

/** Where an enemy is and how it gets about. */
export abstract class BotBody {
  abstract readonly group: THREE.Group;
  abstract readonly type: Archetype;

  dead = false;

  /** Where the player is, while there is a clear view of them. */
  protected keepOff: THREE.Vector3 | null = null;

  protected readonly velocity = new THREE.Vector3();
  protected traversal: Traversal | null = null;
  protected airHeight = 0;
  protected airVelocity = 0;
  protected crouching = false;
  /** Prone, to shoot. */
  prone = false;
  /** -1 to 1, tilted out to one side of its cover. */
  protected lean = 0;
  protected cover: THREE.Vector3 | null = null;

  get position() {
    return this.group.position;
  }

  /** Centre of mass, for blasts and melee. */
  get chest() {
    return new THREE.Vector3(
      this.position.x,
      this.position.y + (this.prone ? 0.3 : 1.25) * this.type.size,
      this.position.z,
    );
  }

  protected hop(dt: number, world: BotWorld) {
    this.airVelocity -= GRAVITY * dt;
    const rise = this.airVelocity * dt;
    this.airHeight += rise;
    this.position.y += rise;
    // Keep drifting sideways while in the air.
    this.step(this.velocity.x * dt, this.velocity.z * dt, world.nav, true);
    if (this.airHeight <= 0) {
      this.position.y -= this.airHeight;
      this.airHeight = 0;
      this.airVelocity = 0;
    }
  }

  protected startTraversal(to: THREE.Vector3, move: Move) {
    this.prone = false;
    const from = this.position.clone();
    const rise = to.y - from.y;
    const gap = Math.hypot(to.x - from.x, to.z - from.z);
    const motion: Motion =
      move === "climb" ? (rise <= 1.35 ? "vault" : "climb") : "air";
    const duration =
      motion === "vault"
        ? 0.45
        : motion === "climb"
          ? 0.45 + rise * 0.16
          : move === "leap"
            ? 0.3 + gap * 0.13
            : 0.3 + Math.sqrt(-rise) * 0.2;
    this.traversal = {
      motion,
      from,
      to: to.clone(),
      time: 0,
      duration: duration / Math.min(1.25, this.type.speed),
    };
    this.crouching = false;
  }

  protected traverse(dt: number): { motion: Motion; progress: number } {
    const path = this.traversal!;
    path.time += dt;
    const t = Math.min(1, path.time / path.duration);
    const rise = path.to.y - path.from.y;
    let across = t;
    let height: number;
    if (path.motion === "air") {
      // A jump arc from one height to the other.
      height =
        path.from.y +
        rise * t * t +
        Math.sin(t * Math.PI) * (rise < -1 ? 0.45 : 0.9);
      this.airVelocity = (0.5 - t) * 8;
    } else {
      // Up first, then over the lip.
      across = THREE.MathUtils.smoothstep(t, 0.55, 1);
      height =
        path.from.y +
        rise * THREE.MathUtils.smoothstep(t, 0, 0.6) +
        Math.sin(t * Math.PI) * 0.15;
    }
    this.position.lerpVectors(path.from, path.to, across);
    this.position.y = height;
    const motion = path.motion;
    if (t === 1) {
      this.position.copy(path.to);
      this.airVelocity = 0;
      this.traversal = null;
    }
    return { motion, progress: t };
  }

  /** Moves if it can, sliding along whatever is in the way. */
  protected step(
    dx: number,
    dz: number,
    nav: NavGrid,
    airborne = false,
  ): boolean {
    const { x, y, z } = this.position;
    for (const [sx, sz] of [
      [dx, dz],
      [dx, 0],
      [0, dz],
    ]) {
      if (!sx && !sz) continue;
      // Never close in past the player's space. Standing there is not being stuck.
      const player = this.keepOff;
      if (
        player &&
        this.crowds(x + sx, z + sz) &&
        Math.hypot(x + sx - player.x, z + sz - player.z) <
          Math.hypot(x - player.x, z - player.z)
      ) {
        return true;
      }
      if (airborne) {
        if (!nav.isFree(x + sx, y, z + sz, BODY_RADIUS)) continue;
        this.position.set(x + sx, y, z + sz);
        return true;
      }
      const ground = nav.groundAt(x + sx, z + sz, y);
      // Do not walk off ledges; dropping is a deliberate move.
      if (
        y - ground <= STEP &&
        y - nav.groundAt(x + sx, z + sz, y, 0) <= STEP &&
        nav.isFree(x + sx, ground, z + sz, BODY_RADIUS)
      ) {
        this.position.set(x + sx, ground, z + sz);
        return true;
      }
    }
    return false;
  }

  /**
   * Eases away from anything solid beside it. The body and its gun are wider
   * than the space it needs to get through, so without this they sink into
   * walls. It is a nudge rather than a block, so narrow gaps stay passable.
   */
  protected keepClear(
    solids: THREE.Box3[],
    nav: NavGrid,
    dt: number,
    /** How far its middle stays from a face. */
    room = Math.min(0.7, 0.55 * this.type.size),
    /** The way it faces while standing still, so its gun stays out too. */
    heading: number | null = null,
  ) {
    const { x, y, z } = this.position;
    const size = this.type.size;
    let pushX = 0;
    let pushZ = 0;
    for (const { min, max } of solids) {
      // Only what stands beside the body, not the floor or a roof overhead.
      if (max.y <= y + STEP || min.y >= y + 1.7 * size) continue;
      const dx = x - THREE.MathUtils.clamp(x, min.x, max.x);
      const dz = z - THREE.MathUtils.clamp(z, min.z, max.z);
      const gap = Math.hypot(dx, dz);
      if (gap < 0.001 || gap >= room) continue;
      pushX += (dx / gap) * (room - gap);
      pushZ += (dz / gap) * (room - gap);
    }
    if (heading !== null) {
      const ahead = new THREE.Vector3(
        x + Math.sin(heading) * 0.75 * size,
        y + 1.2 * size,
        z + Math.cos(heading) * 0.75 * size,
      );
      if (solids.some((solid) => solid.containsPoint(ahead))) {
        pushX -= Math.sin(heading) * 0.3;
        pushZ -= Math.cos(heading) * 0.3;
      }
    }
    const push = Math.hypot(pushX, pushZ);
    if (push < 0.01) return;
    const pace = Math.min(1, (6 * dt) / push);
    const nx = x + pushX * pace;
    const nz = z + pushZ * pace;
    const ground = nav.groundAt(nx, nz, y);
    if (Math.abs(y - ground) <= STEP && nav.isFree(nx, ground, nz, BODY_RADIUS))
      this.position.set(nx, ground, nz);
  }

  /** True when standing at (x, z) would be on top of the player. */
  protected crowds(x: number, z: number) {
    const player = this.keepOff;
    return (
      player !== null &&
      Math.abs(this.position.y - player.y) < 1.5 &&
      Math.hypot(x - player.x, z - player.z) < PERSONAL_SPACE
    );
  }

  protected separate(others: BotBody[], nav: NavGrid, dt: number) {
    for (const other of others) {
      if (other === this || other.dead) continue;
      const dx = this.position.x - other.position.x;
      const dz = this.position.z - other.position.z;
      const gap = Math.hypot(dx, dz);
      if (
        gap > 0.001 &&
        gap < 0.85 &&
        Math.abs(this.position.y - other.position.y) < 1
      ) {
        this.step((dx / gap) * dt, (dz / gap) * dt, nav);
      }
    }
  }
}

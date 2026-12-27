import * as THREE from "three";
import type { BotWorld } from "./types";
import { hasLineOfSight } from "./sight";
import { EVADE_SECONDS, BOLD_COVER_REACH, BOLD_COVER_SECONDS } from "./tuning";
import { BotMoves } from "./moves";
import { findCover, findPost } from "./tactics";

/** What an enemy decides to do: when to hide, hold, close in or move on. */
export abstract class BotBrain extends BotMoves {
  /** Armour and health together, as a share of what it started with. */
  abstract get healthLeft(): number;

  /**
   * Drops what it was doing: gets out of sight, or in later sectors turns on
   * the player.
   */
  protected alarm(seconds: number) {
    if (this.bold) {
      this.underFire = EVADE_SECONDS;
      this.prone = false;
      this.post = null;
      this.holdTime = 0;
      // Long enough to close in before it thinks about a new place.
      this.postTime = Math.max(this.postTime, seconds);
      return;
    }
    this.pressure = Math.max(this.pressure, seconds);
    this.prone = false;
    this.post = null;
    if (!this.cover) this.coverSearch = Math.min(this.coverSearch, 0);
    // Ducks, if it was up from cover.
    this.peeking = false;
    this.peekTime = 0.7;
  }

  /** Notices a sniper scope resting on it, after a moment to react. */
  protected watchForScope(dt: number, world: BotWorld) {
    const { scope, eye } = world;
    const chest = this.chest;
    // Within about six degrees of the middle of the scope, and in view.
    const aimedAt =
      scope !== null &&
      chest.clone().sub(eye).normalize().dot(scope) > 0.994 &&
      hasLineOfSight(chest, eye, world.solids);
    this.watched = aimedAt ? this.watched + dt : 0;
    // Quick enough to be a threat, slow enough to be shot by a quick scope.
    if (this.watched < 0.25 + world.rules.reaction * 0.4) return;
    this.watched = 0;
    this.alarm(2);
  }

  /** Decides where to walk, and when to use an ability. */
  protected think(
    dt: number,
    world: BotWorld,
    visible: boolean,
    distance: number,
    toPlayer: THREE.Vector3,
  ) {
    const { rules, nav, eye } = world;
    const spec = this.gunSpec;
    const engaged = visible && this.seenFor > 0.15;
    const speed =
      rules.speed * this.type.speed * (this.boss?.enraged ? 1.6 : 1);
    const move = new THREE.Vector3();
    const wasLow = this.crouching || this.prone;
    this.crouching = false;

    // A juggernaut uses no tricks: it walks you down and keeps firing.
    if (this.type.id === "juggernaut") {
      const move = new THREE.Vector3();
      if (
        !visible ||
        distance > (this.boss?.enraged ? 4 : 7) ||
        this.blocked > 0.3
      )
        this.followPath(dt, world, move, eye);
      if (move.lengthSq() > 0.0001) {
        move.normalize().multiplyScalar(speed * dt);
        this.step(move.x, move.z, nav);
      }
      return;
    }

    // Badly hurt, reloading or being shot at: get out of sight.
    const hiding =
      !this.bold &&
      (this.reloadTime > 0 || this.retreatTime > 0 || this.pressure > 0);
    if (hiding && world.combat && !this.cover && this.coverSearch <= 0) {
      this.coverSearch = 0.6;
      this.cover = findCover(world, this.position, this.type.size);
      if (this.cover) {
        this.coverTime = 0;
        this.path = [];
        this.repathTimer = 0;
      }
    }

    this.stanceTime -= dt;
    if (this.stanceTime <= 0) {
      const roll = Math.random();
      this.stance = roll < 0.5 ? "crouch" : roll < 0.75 ? "stand" : "prone";
      this.stanceTime = 2 + Math.random() * 2;
    }
    // A bold one that is hurt or empty ducks behind anything close by, for a
    // short spell, and shoots from there.
    if (
      this.bold &&
      this.underFire > 0 &&
      !this.cover &&
      this.coverSearch <= 0 &&
      (this.reloadTime > 0 || this.healthLeft < 0.6)
    ) {
      this.coverSearch = 1;
      const near = findCover(world, this.position, this.type.size);
      if (near && near.distanceTo(this.position) < BOLD_COVER_REACH) {
        this.cover = near;
        this.coverTime = 0;
        this.path = [];
        this.repathTimer = 0;
      }
    }
    // Otherwise it stays on the move while it is shot at.
    if (this.bold && this.underFire > 0 && visible && !this.cover) {
      this.evade(dt, world, distance, toPlayer, speed);
      return;
    }

    // Not while being shot at: then it keeps moving.
    if (
      engaged &&
      this.reloadTime === 0 &&
      !this.cover &&
      this.pressure === 0
    ) {
      const blocked = this.blocked > 0.15;
      // Low behind something: stand up to shoot over it.
      if (blocked && wasLow) {
        this.prone = false;
        this.standTime = 2.5;
        return;
      }
      // A bold one only leans when that is its one way to a shot.
      let lean = this.bold ? 0 : this.findLean(eye, this.heading, world.solids);
      if (lean === 0 && this.peek !== 0) lean = this.peek;
      if (lean) {
        // Hold the cover and tilt out from it.
        this.wantedLean = lean;
        this.crouching = wasLow;
        this.prone = false;
        this.path = [];
        return;
      }
      if (lean === null && blocked) {
        // No angle from here, so shuffle along until there is one.
        this.prone = false;
        this.strafeTimer -= dt;
        if (this.strafeTimer <= 0) {
          this.strafeDirection *= -1;
          this.strafeTimer = 0.8 + Math.random();
        }
        const pace = speed * 0.7 * this.strafeDirection * dt;
        if (!this.step(toPlayer.z * pace, -toPlayer.x * pace, nav))
          this.strafeTimer = 0;
        this.separate(world.bots, nav, dt);
        return;
      }
    }

    if (this.cover) {
      this.prone = false;
      this.coverTime += dt;
      const gap = Math.hypot(
        this.cover.x - this.position.x,
        this.cover.z - this.position.z,
      );
      this.running = gap >= 0.7;
      if (!this.running) {
        this.path = [];
        this.peekTime -= dt;
        if (this.peekTime <= 0) {
          this.peeking = !this.peeking;
          // Up for long enough to react and fire.
          this.peekTime = this.peeking
            ? rules.reaction + 1 + Math.random()
            : 0.6 + Math.random() * 0.9;
        }
        const up = this.peeking && this.reloadTime === 0;
        this.crouching = !up;
        if (up && this.peek !== 0) this.wantedLean = this.peek;
        // Flanked, or stayed long enough: move on.
        if (
          this.coverTime > (this.bold ? BOLD_COVER_SECONDS : 8) ||
          (!up && this.coverTime > 1 && this.seesFrom(0.9, eye, world))
        )
          this.leaveCover();
      } else {
        this.followPath(dt, world, move, eye, this.cover);
        // It cannot be reached after all.
        if (this.coverTime > 6) this.leaveCover();
        if (this.bold) this.weave(move, toPlayer, nav);
      }
      this.walk(dt, world, move, Math.max(4.5, speed * 1.7));
      return;
    }

    if (this.pressure > 0) {
      this.prone = false;
      this.stance = "stand";
    }

    if (this.prone) {
      if (visible && distance > 6 && this.stance === "prone") return;
      this.prone = false;
    }

    if (engaged) this.useAbility(world, distance, toPlayer);
    if (
      this.traversal ||
      this.rollTime > 0 ||
      this.slideTime > 0 ||
      this.airVelocity > 0
    )
      return;

    // Pick somewhere to fight from, and go there rather than straight at you.
    if (world.combat && this.postTime <= 0 && this.airHeight === 0) {
      this.postTime = 5 + Math.random() * 4;
      const sniper = this.type.id === "marksman";
      this.post = findPost(world, {
        from: this.position,
        size: this.type.size,
        range: spec.range,
        flank:
          !sniper &&
          (this.flanker ||
            this.type.id === "runner" ||
            this.type.id === "elite"),
        climb: sniper ? 1.4 : this.type.id === "heavy" ? 0.8 : 0.4,
      });
      this.repathTimer = 0;
    }
    if (this.post && this.position.distanceTo(this.post) < 0.8) {
      this.post = null;
      this.holdTime = 2 + Math.random() * 2;
    }

    // A player who is low and slow is a shot worth stopping for.
    // A bold one with you in sight fights where it is instead of moving off.
    if (this.post && !(engaged && (world.easyTarget || this.bold))) {
      this.followPath(dt, world, move, eye, this.post);
      // No way there, so think of something else.
      if (this.path.length === 0 && !this.traversal && move.lengthSq() === 0)
        this.post = null;
    } else if (
      engaged &&
      world.easyTarget &&
      distance < spec.range * 1.6 &&
      // Not while hanging between two levels of a route.
      this.airHeight === 0
    ) {
      // Stop, get low and take the shot, whatever the sector.
      this.path = [];
      if (
        this.stance === "prone" &&
        distance > 10 &&
        this.seesFrom(0.4, eye, world)
      )
        this.goProne(world);
      else
        this.crouching =
          this.stance !== "stand" && this.seesFrom(1.2, eye, world);
    } else if (engaged && distance < spec.range * 1.6) {
      // Strafe, closing in or backing off to keep a preferred range.
      this.path = [];
      this.repathTimer = 0;
      this.strafeTimer -= dt;
      if (this.strafeTimer <= 0) {
        this.strafeDirection *= -1;
        this.strafeTimer = 0.45 + Math.random() * 1.1;
        this.crouching = false;
      }
      const approach =
        distance > spec.range ? 0.8 : distance < spec.range * 0.5 ? -0.8 : 0;
      // Snipers and crouching shooters hold still to aim.
      const kneeling =
        this.stance === "crouch" && this.burst > 0 && spec.id !== "shotgun";
      const planted =
        kneeling ||
        this.windup > 0 ||
        (this.burst > 0 && spec.id !== "smg" && spec.id !== "shotgun");
      this.crouching = kneeling || planted;
      // Long-range shooters sometimes go prone once they have settled.
      if (
        planted &&
        distance > 14 &&
        (this.type.id === "marksman" || this.type.id === "heavy") &&
        this.stance === "prone" &&
        this.seesFrom(0.4, eye, world)
      )
        this.goProne(world);
      if (!planted) {
        move
          .set(
            toPlayer.z * this.strafeDirection,
            0,
            -toPlayer.x * this.strafeDirection,
          )
          .addScaledVector(toPlayer, approach);
      }
    } else if (this.holdTime <= 0 || this.bold) {
      this.followPath(dt, world, move, eye);
    }

    // Closing in while in view, it does not come in a straight line.
    if (this.bold && this.lastSeen < 2 && this.path.length > 0)
      this.weave(move, toPlayer, nav);
    this.walk(dt, world, move, speed * (engaged ? 0.75 : 1));
  }

  protected leaveCover() {
    this.cover = null;
    this.running = false;
    this.pressure = 0;
    // A bold one pushes on for a while before it hides again.
    this.coverSearch = this.bold ? 3 : 0.5;
    this.postTime = 0;
    this.path = [];
    this.repathTimer = 0;
  }

  /** Whether the player would still be in view from this height off the ground. */
  protected seesFrom(height: number, eye: THREE.Vector3, world: BotWorld) {
    const from = this.position.clone();
    from.y += height * this.type.size;
    return hasLineOfSight(from, eye, world.solids);
  }

  /** Which side it could lean out to and see the player, or 0 for neither. */
  protected peekSide(
    head: THREE.Vector3,
    toPlayer: THREE.Vector3,
    world: BotWorld,
  ) {
    const side = new THREE.Vector3(toPlayer.z, 0, -toPlayer.x);
    for (const lean of [1, -1]) {
      const out = head.clone().addScaledVector(side, lean * 0.45);
      if (
        hasLineOfSight(head, out, world.solids) &&
        hasLineOfSight(out, world.eye, world.solids)
      )
        return lean;
    }
    return 0;
  }

  /** Lies down, unless its head or legs would end up inside something. */
  protected goProne(world: BotWorld) {
    const { x, y, z } = this.position;
    if (this.standTime > 0 || !world.nav.isFree(x, y, z, 0.9 * this.type.size))
      return;
    this.prone = true;
    this.crouching = false;
  }
}

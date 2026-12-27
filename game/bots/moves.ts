import * as THREE from "three";
import type { Waypoint } from "../nav";
import type { Motion } from "../animator";
import { ROLL_SECONDS, SLIDE_SECONDS, type BotWorld } from "./types";
import { BotArms } from "./arms";
import { Boss } from "./boss";

/** How an enemy walks its routes, dodges and uses its abilities. */
export abstract class BotMoves extends BotArms {
  protected abstract readonly boss: Boss | null;
  /** Never hides or falls back: hit or aimed at, it comes and fights. */
  protected abstract readonly bold: boolean;

  /** Seconds a bold one still counts itself under fire. */
  protected underFire = 0;
  /** Puts its weaving out of step with the others'. */
  protected readonly swayPhase = Math.random() * Math.PI * 2;
  /** How it likes to fight just now, and for how much longer. */
  protected stance: "stand" | "crouch" | "prone" = "crouch";
  protected stanceTime = 0;
  /** Seconds left falling back after being badly hurt, which happens once. */
  protected retreatTime = 0;
  protected retreated = false;
  /** Seconds it still feels shot at, and wants to be out of sight. */
  protected pressure = 0;
  /** How long it has been using its cover. */
  protected coverTime = 0;
  protected coverSearch = 0;
  /** Seconds a scope has been on it without its acting yet. */
  protected watched = 0;
  /** Sprinting to cover, with its back to you if need be. */
  protected running = false;
  /** Popped up to shoot from cover, or ducked, and for how much longer. */
  protected peeking = false;
  protected peekTime = 0;
  /** The place it has chosen to fight from, and when to think again. */
  protected post: THREE.Vector3 | null = null;
  protected postTime = Math.random();
  /** Seconds to wait at a post it has reached, watching for you. */
  protected holdTime = 0;
  protected readonly flanker = Math.random() < 0.35;
  /** The side it has to lean to even to see the player, or 0. */
  protected peek = 0;
  protected wantedLean = 0;
  /** Seconds to stay up after finding cover in the way while low. */
  protected standTime = 0;
  /** Seconds since it last had sight of the player. */
  unseen = 0;
  protected age = 0;
  protected strafeDirection = Math.random() < 0.5 ? -1 : 1;
  protected strafeTimer = 0;
  protected heading = 0;
  protected path: Waypoint[] = [];
  protected repathTimer = Math.random();
  protected rollTime = 0;
  protected slideTime = 0;
  protected readonly burstDirection = new THREE.Vector3();
  protected abilityCooldown = 1.5 + Math.random() * 2;
  protected lastSeen = 99;
  protected flash = 0;

  /** Under fire: jinks from side to side, rolling or hopping now and then. */
  protected evade(
    dt: number,
    world: BotWorld,
    distance: number,
    toPlayer: THREE.Vector3,
    speed: number,
  ) {
    this.prone = false;
    this.path = [];
    this.repathTimer = 0;
    this.strafeTimer -= dt;
    if (this.strafeTimer <= 0) {
      this.strafeDirection *= -1;
      // Uneven, so that the turn cannot be timed.
      this.strafeTimer = 0.3 + Math.random() * 0.5;
      this.useAbility(world, distance, toPlayer);
    }
    const { range } = this.gunSpec;
    const approach = distance > range ? 0.7 : distance < range * 0.5 ? -0.7 : 0;
    const move = new THREE.Vector3(toPlayer.z, 0, -toPlayer.x)
      .multiplyScalar(this.strafeDirection)
      .addScaledVector(toPlayer, approach);
    this.walk(dt, world, move, speed * 1.15);
  }

  /** Bends a stride from side to side, where there is room for it. */
  protected weave(
    move: THREE.Vector3,
    toPlayer: THREE.Vector3,
    nav: BotWorld["nav"],
  ) {
    // Not on the last stride to a waypoint, or it could circle it.
    if (move.length() < 1.2) return;
    const sway = Math.sin(this.age * 5 + this.swayPhase) > 0 ? 0.9 : -0.9;
    const bent = move
      .clone()
      .normalize()
      .add(new THREE.Vector3(toPlayer.z * sway, 0, -toPlayer.x * sway));
    const ahead = this.position.clone().addScaledVector(bent, 0.8);
    if (nav.isClear(this.position, ahead)) move.copy(bent);
  }

  /** Takes a step the way it wants to go, and keeps clear of the others. */
  protected walk(
    dt: number,
    world: BotWorld,
    move: THREE.Vector3,
    speed: number,
  ) {
    const { nav } = world;
    if (move.lengthSq() > 0.0001) {
      move.normalize();
      const pace =
        speed * (this.crouching ? 0.5 : 1) * (this.tossTime > 0 ? 0.4 : 1);
      if (!this.step(move.x * pace * dt, move.z * pace * dt, nav)) {
        this.strafeDirection *= -1;
        this.strafeTimer = 0.5;
        this.repathTimer = 0;
      }
    }
    this.separate(world.bots, nav, dt);
  }

  protected followPath(
    dt: number,
    world: BotWorld,
    move: THREE.Vector3,
    eye: THREE.Vector3,
    /** Where to go instead of after the player. */
    to?: THREE.Vector3,
  ) {
    const { nav, combat } = world;
    this.repathTimer -= dt;
    // Every enemy hunts in combat; otherwise they patrol.
    const chasing = combat;
    if (this.repathTimer <= 0) {
      const goal = to
        ? to
        : chasing
          ? new THREE.Vector3(eye.x, world.playerFeet.y, eye.z)
          : nav.randomPointNear(this.position, 14);
      // Even before parkour unlocks, they climb after a player who is up high.
      this.path = goal ? nav.path(this.position, goal, true) : [];
      // Spread repaths out so the bots do not all search on one frame.
      this.repathTimer = (chasing ? 1.4 : 4) + Math.random();
    }
    // Skip waypoints that can be walked past in a straight line.
    while (
      this.path.length > 1 &&
      this.path[0].move === "walk" &&
      this.path[1].move === "walk" &&
      nav.isClear(this.position, this.path[1].point)
    ) {
      this.path.shift();
    }
    const next = this.path[0];
    if (!next) return;
    if (next.move !== "walk") {
      this.startTraversal(next.point, next.move);
      this.path.shift();
      return;
    }
    move.subVectors(next.point, this.position).setY(0);
    if (move.length() < 0.35) {
      this.path.shift();
      if (this.path.length === 0)
        this.repathTimer = Math.min(this.repathTimer, 0.5);
      move.set(0, 0, 0);
    }
  }

  /** Dodge rolls, slides and combat jumps, unlocked in later sectors. */
  protected useAbility(
    world: BotWorld,
    distance: number,
    toPlayer: THREE.Vector3,
  ) {
    const { nav } = world;
    if (
      this.abilityCooldown > 0 ||
      this.type.id === "heavy" ||
      this.type.id === "marksman"
    )
      return;
    const side = new THREE.Vector3(toPlayer.z, 0, -toPlayer.x).multiplyScalar(
      this.strafeDirection,
    );
    const roomFor = (direction: THREE.Vector3) =>
      nav.isClear(
        this.position,
        this.position.clone().addScaledVector(direction, 2.5),
      );

    // Only a real opening gets a move, so they are not constant.
    const roll = Math.random();
    if (
      distance > 7 &&
      this.gunSpec.range < 10 &&
      roll < 0.45 &&
      roomFor(toPlayer)
    ) {
      this.slideTime = SLIDE_SECONDS;
      this.burstDirection.copy(toPlayer);
    } else if (this.flash > 0.2 && roll < 0.6 && roomFor(side)) {
      this.rollTime = ROLL_SECONDS;
      this.burstDirection.copy(side);
    } else if (distance < 18 && roll < 0.75) {
      this.airVelocity = 5;
    }
    this.abilityCooldown = 1.6 + Math.random() * 2.5;
  }

  protected burstMove(
    dt: number,
    world: BotWorld,
  ): { motion: Motion; progress: number } {
    const rolling = this.rollTime > 0;
    const duration = rolling ? ROLL_SECONDS : SLIDE_SECONDS;
    const left = (rolling ? this.rollTime : this.slideTime) - dt;
    if (rolling) this.rollTime = Math.max(0, left);
    else this.slideTime = Math.max(0, left);
    const progress = 1 - Math.max(0, left) / duration;
    const speed = rolling ? 5.5 : 8.5 * (1 - progress * 0.6);
    this.crouching = false;
    this.step(
      this.burstDirection.x * speed * dt,
      this.burstDirection.z * speed * dt,
      world.nav,
    );
    return { motion: rolling ? "roll" : "slide", progress };
  }
}

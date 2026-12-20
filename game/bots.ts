import * as THREE from "three";
import { Animator, IDLE_INPUT, type DeathStyle, type Motion } from "./animator";
import type { WeaponId } from "./arsenal";
import type { HitZone } from "./config";
import {
  ARCHETYPES,
  ENEMY_GUNS,
  enemyGunModel,
  type ArchetypeId,
  type SectorRules,
} from "./enemies";
import { STEP, type Move, type NavGrid, type Waypoint } from "./nav";
import { Rig } from "./rig";

const trim = new THREE.MeshStandardMaterial({
  color: 0x16161b,
  roughness: 0.6,
  metalness: 0.4,
});
const laserMaterial = new THREE.MeshBasicMaterial({
  color: 0xff2030,
  transparent: true,
  opacity: 0.7,
  toneMapped: false,
  depthWrite: false,
});
const laserGeometry = new THREE.BoxGeometry(0.008, 0.008, 1);

const TOSS_SECONDS = 0.8;
/** How long the drop-in takes, and how high it starts. */
export const SPAWN_SECONDS = 1.1;
const SPAWN_HEIGHT = 3.2;
const ROLL_SECONDS = 0.55;
const SLIDE_SECONDS = 0.7;
const GRAVITY = 16;
/** A little narrower than the routes are planned for, so corners do not snag. */
const BODY_RADIUS = 0.26;
/** Enemies in sight of the player stay at least this far off. */
export const PERSONAL_SPACE = 3.5;
const BACK_OFF_SPEED = 1.6;

export interface BotWorld {
  eye: THREE.Vector3;
  playerFeet: THREE.Vector3;
  playerSpeed: number;
  rules: SectorRules;
  solids: THREE.Box3[];
  combat: boolean;
  nav: NavGrid;
  bots: Bot[];
}

export interface BotAction {
  /** Gunfire this frame. */
  shot?: {
    sound: WeaponId;
    hits: number;
    pellets: number;
    damage: number;
    distance: number;
    muzzle: THREE.Vector3;
  };
  /** A grenade leaving the hand this frame. */
  grenade?: { from: THREE.Vector3; velocity: THREE.Vector3 };
}

interface Traversal {
  motion: Motion;
  from: THREE.Vector3;
  to: THREE.Vector3;
  time: number;
  duration: number;
}

export class Bot {
  readonly group: THREE.Group;
  readonly hitMeshes: THREE.Mesh[];
  readonly type;
  health: number;
  dead = false;
  /** Where the player is, while there is a clear view of them. */
  private keepOff: THREE.Vector3 | null = null;
  /** Seconds since it last had sight of the player. */
  unseen = 0;

  private readonly gunSpec;
  private readonly rig: Rig;
  private readonly animator: Animator;
  private readonly gun: THREE.Group;
  private readonly grips;
  private readonly cloth: THREE.MeshStandardMaterial;
  private readonly armour: THREE.MeshStandardMaterial;
  private laser: THREE.Mesh | null = null;

  private age = 0;
  private deathTime = 0;
  private deathStyle: DeathStyle = "back";
  private heading = 0;
  private pitch = 0;
  private readonly velocity = new THREE.Vector3();
  private strafeDirection = Math.random() < 0.5 ? -1 : 1;
  private strafeTimer = 0;
  private path: Waypoint[] = [];
  private repathTimer = Math.random();
  private traversal: Traversal | null = null;
  private rollTime = 0;
  private slideTime = 0;
  private readonly burstDirection = new THREE.Vector3();
  private abilityCooldown = 1.5 + Math.random() * 2;
  private grenadeCooldown = 6 + Math.random() * 8;
  private tossTime = 0;
  private thrown = false;
  private airHeight = 0;
  private airVelocity = 0;
  private crouch = 0;
  private crouching = false;
  private seenFor = 0;
  private lastSeen = 99;
  private cooldown = 0;
  private burst = 0;
  private windup = 0;
  private ammo: number;
  private reloadTime = 0;
  private cover: THREE.Vector3 | null = null;
  private flinch = 0;
  private flash = 0;
  private recoil = 0;
  private stun = 0;
  private spawnTime = 0;
  private readonly floor: number;
  /** Highest it can start without poking through a ceiling. */
  private readonly dropHeight: number;

  constructor(
    spawn: THREE.Vector3,
    archetype: ArchetypeId,
    rules: SectorRules,
    solids: THREE.Box3[] = [],
  ) {
    this.type = ARCHETYPES[archetype];
    this.gunSpec = ENEMY_GUNS[this.type.gun];
    this.health = this.type.health * rules.health;
    this.ammo = this.gunSpec.mag;

    const material = (color: number, metalness: number) =>
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.55,
        metalness,
        emissive: 0x000000,
      });
    this.cloth = material(this.type.cloth, 0.15);
    this.armour = material(this.type.armour, 0.45);
    this.rig = new Rig({ cloth: this.cloth, armour: this.armour, trim }, this);
    this.group = this.rig.root;
    this.hitMeshes = this.rig.hitMeshes;
    this.animator = new Animator(this.rig);
    const { group, grips } = enemyGunModel(this.type.gun);
    this.gun = group;
    this.grips = grips;
    this.animator.grips = grips;
    this.rig.gunMount.add(group);

    let ceiling = spawn.y + SPAWN_HEIGHT;
    for (const { min, max } of solids) {
      if (
        min.y < spawn.y + 1.8 ||
        spawn.x < min.x ||
        spawn.x > max.x ||
        spawn.z < min.z ||
        spawn.z > max.z
      )
        continue;
      ceiling = Math.min(ceiling, min.y - 2);
    }
    this.floor = spawn.y;
    this.dropHeight = Math.max(0, ceiling - spawn.y);
    this.group.position.copy(spawn);
    this.group.position.y += this.dropHeight;
    this.group.scale.setScalar(0.01);
    this.animator.update(0, { ...IDLE_INPUT, motion: "spawn" });
  }

  get position() {
    return this.group.position;
  }

  get spawning() {
    return !this.dead && this.spawnTime < SPAWN_SECONDS;
  }

  get removable() {
    return this.dead && this.deathTime > 2.4;
  }

  /** Centre of mass, for blasts and melee. */
  get chest() {
    return new THREE.Vector3(
      this.position.x,
      this.position.y + 1.25 * this.type.size,
      this.position.z,
    );
  }

  /** Returns true when this hit kills the bot. `from` is where it came from. */
  hit(damage: number, zone: HitZone, from: THREE.Vector3, stun = 0): boolean {
    if (this.dead) return false;
    this.health -= damage;
    const angle =
      Math.atan2(from.x - this.position.x, from.z - this.position.z) -
      this.heading;
    const side = Math.sin(angle);
    this.flinch = side >= 0 ? -1 : 1;
    this.flash = 1;
    this.stun = Math.max(this.stun, stun);
    this.lastSeen = Math.min(this.lastSeen, 0.5);
    // Under fire it is in the fight, however far off it is.
    this.unseen = 0;
    if (this.health > 0) return false;

    this.dead = true;
    // Fall away from whatever did it; legs shot out drop it forward.
    if (zone === "legs") this.deathStyle = "front";
    else if (Math.cos(angle) < -0.5) this.deathStyle = "front";
    else if (Math.abs(side) > 0.8)
      this.deathStyle = side > 0 ? "right" : "left";
    else this.deathStyle = "back";
    this.removeLaser();
    return true;
  }

  update(dt: number, world: BotWorld): BotAction {
    this.age += dt;
    this.flash = Math.max(0, this.flash - dt * 7);
    this.flinch = THREE.MathUtils.damp(this.flinch, 0, 9, dt);
    this.recoil = THREE.MathUtils.damp(this.recoil, 0, 13, dt);
    const glow = this.flash > 0.35 ? 0x999999 : 0x000000;
    this.cloth.emissive.setHex(glow);
    this.armour.emissive.setHex(glow);

    if (this.dead) {
      this.fallDead(dt, world);
      return {};
    }
    if (this.spawning) {
      this.dropIn(dt, world);
      return {};
    }

    this.stun = Math.max(0, this.stun - dt);
    this.abilityCooldown -= dt;
    this.grenadeCooldown -= dt;

    const { eye, rules, combat } = world;
    const from = this.chest;
    from.y += 0.25;
    const distance = from.distanceTo(eye);
    const visible =
      combat &&
      distance < this.gunSpec.reach &&
      hasLineOfSight(from, eye, world.solids);
    this.lastSeen = visible ? 0 : this.lastSeen + dt;
    this.unseen = visible ? 0 : this.unseen + dt;
    this.keepOff = visible ? world.playerFeet : null;
    this.seenFor = visible ? this.seenFor + dt : 0;
    const toPlayer = new THREE.Vector3(
      eye.x - this.position.x,
      0,
      eye.z - this.position.z,
    ).normalize();

    const before = this.position.clone();
    let motion: Motion = "move";
    let progress = 0;
    if (this.traversal) {
      ({ motion, progress } = this.traverse(dt));
    } else if (this.rollTime > 0 || this.slideTime > 0) {
      ({ motion, progress } = this.burstMove(dt, world));
    } else if (this.airHeight > 0 || this.airVelocity > 0) {
      motion = "air";
      this.hop(dt, world);
    } else if (this.stun === 0) {
      this.think(dt, world, visible, distance, toPlayer);
      // Give ground to a player who walks up, slowly enough to be caught.
      if (this.crowds(this.position.x, this.position.z)) {
        this.step(
          -toPlayer.x * BACK_OFF_SPEED * dt,
          -toPlayer.z * BACK_OFF_SPEED * dt,
          world.nav,
        );
      }
    }

    // Velocity comes from real movement, so the legs match what the body does.
    if (dt > 0) {
      const moved = this.position.clone().sub(before).divideScalar(dt);
      this.velocity.lerp(moved, Math.min(1, dt * 18));
    }

    // Face the player when fighting, otherwise face where it is going.
    const travelling =
      this.velocity.x * this.velocity.x + this.velocity.z * this.velocity.z >
      0.4;
    let facing =
      this.lastSeen < 1.2 ? toPlayer : travelling ? this.velocity : null;
    if (this.traversal)
      facing = this.traversal.to.clone().sub(this.traversal.from);
    else if (this.rollTime > 0 || this.slideTime > 0)
      facing = this.burstDirection;
    let turn = 0;
    if (facing) {
      const wanted = Math.atan2(facing.x, facing.z);
      turn = Math.atan2(
        Math.sin(wanted - this.heading),
        Math.cos(wanted - this.heading),
      );
      this.heading += turn * Math.min(1, dt * 10);
      this.group.rotation.y = this.heading;
    }

    const flat = Math.hypot(eye.x - this.position.x, eye.z - this.position.z);
    const elevation =
      this.lastSeen < 1.2
        ? Math.atan2(eye.y - 0.3 - (this.position.y + 1.4), flat)
        : 0;
    this.pitch = THREE.MathUtils.damp(
      this.pitch,
      THREE.MathUtils.clamp(elevation, -0.9, 0.9),
      8,
      dt,
    );
    this.crouch = THREE.MathUtils.damp(
      this.crouch,
      this.crouching ? 1 : 0,
      9,
      dt,
    );

    const sin = Math.sin(this.heading);
    const cos = Math.cos(this.heading);
    this.animator.update(dt, {
      ...IDLE_INPUT,
      motion,
      vx: (this.velocity.x * cos - this.velocity.z * sin) / this.type.size,
      vz: (this.velocity.x * sin + this.velocity.z * cos) / this.type.size,
      vy: this.airVelocity,
      crouch: this.crouch,
      pitch: this.pitch,
      progress,
      reload:
        this.reloadTime > 0 ? 1 - this.reloadTime / this.gunSpec.reload : 0,
      toss: this.tossTime > 0 ? this.tossTime / TOSS_SECONDS : 0,
      recoil: this.recoil,
      flinch: this.flinch,
    });

    const busy = this.traversal !== null || this.rollTime > 0 || this.stun > 0;
    const action: BotAction = {};
    if (this.tossTime > 0) this.updateToss(dt, world, action);
    else if (!busy)
      this.updateGun(dt, world, visible, distance, Math.abs(turn), action);
    else this.removeLaser();
    return action;
  }

  private dropIn(dt: number, world: BotWorld) {
    this.spawnTime = Math.min(SPAWN_SECONDS, this.spawnTime + dt);
    const t = this.spawnTime / SPAWN_SECONDS;
    // Accelerate down, touching the floor as the knees start to bend.
    const fall = Math.min(1, t / 0.3);
    this.position.y = this.floor + this.dropHeight * (1 - fall * fall);
    // Stretch in from a thin beam of light.
    const grow = THREE.MathUtils.smoothstep(t, 0, 0.2);
    this.group.scale
      .set(0.15 + grow * 0.85, 1.6 - grow * 0.6, 0.15 + grow * 0.85)
      .multiplyScalar(this.type.size);
    const glow = new THREE.Color(0x39e6d8).multiplyScalar(
      Math.max(0, 1 - t / 0.55),
    );
    this.cloth.emissive.copy(glow);
    this.armour.emissive.copy(glow);

    this.heading = Math.atan2(
      world.eye.x - this.position.x,
      world.eye.z - this.position.z,
    );
    this.group.rotation.y = this.heading;
    this.animator.update(dt, { ...IDLE_INPUT, motion: "spawn", progress: t });
  }

  /** Decides where to walk, and when to use an ability. */
  private think(
    dt: number,
    world: BotWorld,
    visible: boolean,
    distance: number,
    toPlayer: THREE.Vector3,
  ) {
    const { rules, nav, eye } = world;
    const spec = this.gunSpec;
    const engaged = visible && this.seenFor > 0.15;
    const speed = rules.speed * this.type.speed;
    const move = new THREE.Vector3();
    this.crouching = false;

    if (engaged) this.useAbility(world, distance, toPlayer);
    if (
      this.traversal ||
      this.rollTime > 0 ||
      this.slideTime > 0 ||
      this.airVelocity > 0
    )
      return;

    // Reloading under fire: break line of sight if a spot is close by.
    if (this.reloadTime > 0 && rules.cover && engaged && !this.cover)
      this.cover = this.findCover(world);
    if (this.reloadTime === 0) this.cover = null;

    if (this.cover) {
      move.subVectors(this.cover, this.position).setY(0);
      if (move.length() < 0.35) {
        this.crouching = true;
        move.set(0, 0, 0);
      }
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
      const planted =
        this.windup > 0 ||
        (rules.cover &&
          this.burst > 0 &&
          spec.id !== "smg" &&
          spec.id !== "shotgun");
      this.crouching = planted && rules.cover;
      if (!planted) {
        move
          .set(
            toPlayer.z * this.strafeDirection,
            0,
            -toPlayer.x * this.strafeDirection,
          )
          .addScaledVector(toPlayer, approach);
      }
    } else {
      this.followPath(dt, world, move, eye);
    }

    if (move.lengthSq() > 0.0001) {
      move.normalize();
      const pace =
        speed *
        (engaged ? 0.75 : 1) *
        (this.crouching ? 0.5 : 1) *
        (this.tossTime > 0 ? 0.4 : 1);
      if (!this.step(move.x * pace * dt, move.z * pace * dt, nav)) {
        this.strafeDirection *= -1;
        this.strafeTimer = 0.5;
        this.repathTimer = 0;
      }
    }
    this.separate(world.bots, nav, dt);
  }

  private followPath(
    dt: number,
    world: BotWorld,
    move: THREE.Vector3,
    eye: THREE.Vector3,
  ) {
    const { nav, combat, rules } = world;
    this.repathTimer -= dt;
    // Every enemy hunts in combat; otherwise they patrol.
    const chasing = combat;
    if (this.repathTimer <= 0) {
      const goal = chasing
        ? new THREE.Vector3(eye.x, world.playerFeet.y, eye.z)
        : nav.randomPointNear(this.position, 14);
      // Even before parkour unlocks, they climb after a player who is up high.
      const agile = rules.parkour || (chasing && world.playerFeet.y > 1);
      this.path = goal ? nav.path(this.position, goal, agile) : [];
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
  private useAbility(
    world: BotWorld,
    distance: number,
    toPlayer: THREE.Vector3,
  ) {
    const { rules, nav } = world;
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
      rules.slide &&
      distance > 7 &&
      this.gunSpec.range < 10 &&
      roll < 0.45 &&
      roomFor(toPlayer)
    ) {
      this.slideTime = SLIDE_SECONDS;
      this.burstDirection.copy(toPlayer);
    } else if (rules.dodge && this.flash > 0.2 && roll < 0.6 && roomFor(side)) {
      this.rollTime = ROLL_SECONDS;
      this.burstDirection.copy(side);
    } else if (rules.jump && distance < 18 && roll < 0.75) {
      this.airVelocity = 5;
    }
    this.abilityCooldown = 1.6 + Math.random() * 2.5;
  }

  private burstMove(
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

  private hop(dt: number, world: BotWorld) {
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

  private startTraversal(to: THREE.Vector3, move: Move) {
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
    this.cover = null;
  }

  private traverse(dt: number): { motion: Motion; progress: number } {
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
      across = THREE.MathUtils.smoothstep(t, 0.3, 1);
      height =
        path.from.y +
        rise * THREE.MathUtils.smoothstep(t, 0, 0.7) +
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

  private updateGun(
    dt: number,
    world: BotWorld,
    visible: boolean,
    distance: number,
    turn: number,
    action: BotAction,
  ) {
    const spec = this.gunSpec;
    const { rules, eye } = world;
    this.cooldown -= dt;

    if (this.reloadTime > 0) {
      this.reloadTime = Math.max(0, this.reloadTime - dt);
      if (this.reloadTime === 0) this.ammo = spec.mag;
      this.removeLaser();
      return;
    }

    if (
      rules.grenades &&
      visible &&
      this.grenadeCooldown <= 0 &&
      distance > 7 &&
      distance < 22 &&
      (this.type.id === "breacher" ||
        this.type.id === "trooper" ||
        this.type.id === "elite")
    ) {
      this.grenadeCooldown = 11 + Math.random() * 9;
      this.tossTime = 0.001;
      this.thrown = false;
      return;
    }

    // Only fire once it has actually turned toward the player.
    const ready = visible && this.seenFor >= rules.reaction && turn < 0.5;
    if (!ready) {
      this.windup = 0;
      this.burst = 0;
      this.removeLaser();
      return;
    }

    if (spec.windup) {
      if (this.cooldown > 0) return;
      this.windup += dt;
      this.showLaser(eye);
      if (this.windup < spec.windup) return;
      this.windup = 0;
      this.removeLaser();
    }

    if (this.cooldown > 0) return;
    if (this.burst === 0) {
      const [low, high] = spec.burst;
      this.burst = low + Math.floor(Math.random() * (high - low + 1));
    }
    this.burst -= 1;
    this.ammo -= 1;
    this.cooldown =
      this.burst > 0 ? spec.interval : spec.pause * (0.8 + Math.random() * 0.5);
    if (this.ammo <= 0) {
      this.reloadTime = spec.reload;
      this.burst = 0;
    }
    this.recoil = 1;

    const near = THREE.MathUtils.clamp(
      spec.range / Math.max(distance, 1),
      0.2,
      1.25,
    );
    const chance = Math.min(
      0.9,
      rules.accuracy *
        spec.accuracy *
        near *
        (world.playerSpeed > 3 ? 0.55 : 1),
    );
    let hits = 0;
    for (let i = 0; i < spec.pellets; i++) if (Math.random() < chance) hits++;
    // Difficulty scales damage relative to the middle setting's value of 7.
    action.shot = {
      sound: spec.sound,
      hits,
      pellets: spec.pellets,
      damage: spec.damage * (rules.damage / 7),
      distance,
      muzzle: this.muzzle(),
    };
  }

  private updateToss(dt: number, world: BotWorld, action: BotAction) {
    this.tossTime += dt;
    this.removeLaser();
    if (!this.thrown && this.tossTime >= TOSS_SECONDS * 0.6) {
      this.thrown = true;
      const from = this.chest;
      from.y += 0.4;
      const to = world.playerFeet;
      // Lob it so it lands near the player after about a second.
      const flight = 1.1;
      const velocity = to.clone().sub(from).divideScalar(flight);
      velocity.y += 0.5 * 12 * flight;
      action.grenade = { from, velocity };
    }
    if (this.tossTime >= TOSS_SECONDS) this.tossTime = 0;
  }

  private muzzle() {
    this.group.updateMatrixWorld(true);
    return this.grips.muzzle.clone().applyMatrix4(this.gun.matrixWorld);
  }

  private showLaser(eye: THREE.Vector3) {
    if (!this.laser) {
      this.laser = new THREE.Mesh(laserGeometry, laserMaterial);
      this.group.parent?.add(this.laser);
    }
    const from = this.muzzle();
    const to = eye.clone();
    to.y -= 0.3;
    this.laser.position.lerpVectors(from, to, 0.5);
    this.laser.lookAt(to);
    this.laser.scale.z = from.distanceTo(to);
  }

  private removeLaser() {
    this.laser?.removeFromParent();
    this.laser = null;
  }

  private findCover(world: BotWorld): THREE.Vector3 | null {
    for (let attempt = 0; attempt < 10; attempt++) {
      const point = world.nav.randomPointNear(this.position, 5);
      if (!point || !world.nav.isClear(this.position, point)) continue;
      const head = point.clone();
      head.y += 1.1;
      if (!hasLineOfSight(head, world.eye, world.solids)) return point;
    }
    return null;
  }

  private fallDead(dt: number, world: BotWorld) {
    this.deathTime += dt;
    // It may have been killed while still stretching in.
    this.group.scale.setScalar(this.type.size);
    // A bot killed in mid-air drops to whatever is below.
    const ground = world.nav.groundAt(
      this.position.x,
      this.position.z,
      this.position.y,
    );
    if (this.position.y > ground) {
      this.airVelocity = Math.min(this.airVelocity, 0) - GRAVITY * dt;
      this.position.y = Math.max(
        ground,
        this.position.y + this.airVelocity * dt,
      );
    }
    // The gun leaves its hands.
    if (this.deathTime > 0.2) this.gun.visible = false;
    if (this.deathTime > 1.9) this.position.y -= dt * 0.6;
    this.animator.update(dt, {
      ...IDLE_INPUT,
      motion: "dead",
      death: this.deathStyle,
    });
  }

  /** Moves if it can, sliding along whatever is in the way. */
  private step(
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
        nav.isFree(x + sx, ground, z + sz, BODY_RADIUS)
      ) {
        this.position.set(x + sx, ground, z + sz);
        return true;
      }
    }
    return false;
  }

  /** True when standing at (x, z) would be on top of the player. */
  private crowds(x: number, z: number) {
    const player = this.keepOff;
    return (
      player !== null &&
      Math.abs(this.position.y - player.y) < 1.5 &&
      Math.hypot(x - player.x, z - player.z) < PERSONAL_SPACE
    );
  }

  private separate(others: Bot[], nav: NavGrid, dt: number) {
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

  dispose() {
    this.removeLaser();
    this.group.removeFromParent();
    this.cloth.dispose();
    this.armour.dispose();
  }
}

export function hasLineOfSight(
  from: THREE.Vector3,
  to: THREE.Vector3,
  solids: THREE.Box3[],
): boolean {
  const direction = to.clone().sub(from);
  const distance = direction.length();
  const ray = new THREE.Ray(from, direction.normalize());
  const point = new THREE.Vector3();
  return !solids.some(
    (solid) =>
      ray.intersectBox(solid, point) && point.distanceTo(from) < distance,
  );
}

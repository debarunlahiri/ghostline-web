import * as THREE from "three";
import {
  Animator,
  IDLE_INPUT,
  DANCE,
  type DeathStyle,
  type Motion,
} from "../animator";
import type { Waypoint } from "../nav";
import {
  ARCHETYPES,
  ENEMY_GUNS,
  enemyGunModel,
  type ArchetypeId,
  type SectorRules,
} from "../enemies";
import type { HitZone } from "../config";
import { Rig } from "../rig";
import {
  TOSS_SECONDS,
  SPAWN_SECONDS,
  SPAWN_HEIGHT,
  ROLL_SECONDS,
  SLIDE_SECONDS,
  GRAVITY,
  PERSONAL_SPACE,
  BACK_OFF_SPEED,
  type BotWorld,
  type BotAction,
} from "./types";
import { hasLineOfSight } from "./sight";
import { BotArms } from "./arms";
import { Boss, type BossEvent } from "./boss";
import { findCover, findPost } from "./tactics";

const trim = new THREE.MeshStandardMaterial({
  color: 0x16161b,
  roughness: 0.6,
  metalness: 0.4,
});

const visor = new THREE.MeshBasicMaterial({
  color: 0xff3a20,
  toneMapped: false,
});

export class Bot extends BotArms {
  /** Set for a juggernaut only. */
  private readonly boss: Boss | null = null;
  readonly group: THREE.Group;
  readonly hitMeshes: THREE.Mesh[];
  readonly type;
  health: number;
  /** How it likes to fight just now, and for how much longer. */
  private stance: "stand" | "crouch" | "prone" = "crouch";
  private stanceTime = 0;
  /** Seconds left falling back after being badly hurt, which happens once. */
  private retreatTime = 0;
  private retreated = false;
  /** Seconds it still feels shot at, and wants to be out of sight. */
  private pressure = 0;
  /** How long it has been using its cover. */
  private coverTime = 0;
  private coverSearch = 0;
  /** Seconds a scope has been on it without its acting yet. */
  private watched = 0;
  /** Sprinting to cover, with its back to you if need be. */
  private running = false;
  /** Popped up to shoot from cover, or ducked, and for how much longer. */
  private peeking = false;
  private peekTime = 0;
  /** The place it has chosen to fight from, and when to think again. */
  private post: THREE.Vector3 | null = null;
  private postTime = Math.random();
  /** Seconds to wait at a post it has reached, watching for you. */
  private holdTime = 0;
  private readonly flanker = Math.random() < 0.35;
  private readonly healthScale: number;
  /** The side it has to lean to even to see the player, or 0. */
  private peek = 0;
  private wantedLean = 0;
  /** Seconds to stay up after finding cover in the way while low. */
  private standTime = 0;
  /** Armour left. It takes hits before health does. */
  plates: number;

  /** Seconds since it last had sight of the player. */
  unseen = 0;

  protected readonly gunSpec;
  private readonly rig: Rig;
  private readonly animator: Animator;
  protected readonly gun: THREE.Group;
  protected readonly grips: ReturnType<typeof enemyGunModel>["grips"];
  private readonly cloth: THREE.MeshStandardMaterial;
  private readonly armour: THREE.MeshStandardMaterial;
  private age = 0;
  private deathTime = 0;
  private deathStyle: DeathStyle = "back";
  private heading = 0;
  private pitch = 0;
  private strafeDirection = Math.random() < 0.5 ? -1 : 1;
  private strafeTimer = 0;
  private path: Waypoint[] = [];
  private repathTimer = Math.random();
  private rollTime = 0;
  private slideTime = 0;
  private readonly burstDirection = new THREE.Vector3();
  private abilityCooldown = 1.5 + Math.random() * 2;
  private crouch = 0;
  private lastSeen = 99;
  private flinch = 0;
  private flash = 0;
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
    super();
    this.type = ARCHETYPES[archetype];
    this.gunSpec = ENEMY_GUNS[this.type.gun];
    // Armour is carved out of the total, so it does not make anything tougher.
    const total = this.type.health * rules.health;
    this.healthScale = rules.health;
    this.plates = total * (this.type.plate ?? 0);
    this.health = total - this.plates;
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
    this.animator.waistCarry = this.type.gun === "minigun";
    this.rig.gunMount.add(group);
    if (archetype === "juggernaut") {
      this.boss = new Boss();
      this.volley = 3;
      this.grenadeCooldown = 8;
      this.rig.bulk(this.armour, visor, this);
    }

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

  get spawning() {
    return !this.dead && this.spawnTime < SPAWN_SECONDS;
  }

  get removable() {
    return this.dead && this.deathTime > 2.4;
  }

  /** Armour and health together, as a share of what it started with. */
  get healthLeft() {
    const full = this.type.health * this.healthScale;
    return Math.max(0, this.health + this.plates) / full;
  }

  /** Returns true when this hit kills the bot. `from` is where it came from. */
  hit(damage: number, zone: HitZone, from: THREE.Vector3, stun = 0): boolean {
    if (this.dead) return false;
    const soaked = Math.min(this.plates, damage);
    this.plates -= soaked;
    this.health -= damage - soaked;
    const angle =
      Math.atan2(from.x - this.position.x, from.z - this.position.z) -
      this.heading;
    const side = Math.sin(angle);
    this.flinch = (side >= 0 ? -1 : 1) * (zone === "head" ? 1.8 : 1.3);
    this.flash = 1;
    // A juggernaut is not staggered.
    const heavy = this.type.id === "juggernaut";
    if (!heavy) this.stun = Math.max(this.stun, stun);
    this.lastSeen = Math.min(this.lastSeen, 0.5);
    // Under fire it is in the fight, however far off it is.
    this.unseen = 0;
    // Run for it at once. Only a juggernaut stands and takes it.
    if (!heavy) this.alarm(3);
    if (this.health > 0) {
      const full = this.type.health * this.healthScale;
      if (!heavy && !this.retreated && this.health + this.plates < full * 0.45) {
        this.retreated = true;
        this.retreatTime = 3;
      }
      return false;
    }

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

  /** Drops what it was doing and gets out of sight. */
  private alarm(seconds: number) {
    this.pressure = Math.max(this.pressure, seconds);
    this.prone = false;
    this.post = null;
    if (!this.cover) this.coverSearch = Math.min(this.coverSearch, 0);
    // Ducks, if it was up from cover.
    this.peeking = false;
    this.peekTime = 0.7;
  }

  /** Notices a sniper scope resting on it, after a moment to react. */
  private watchForScope(dt: number, world: BotWorld) {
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

  update(dt: number, world: BotWorld): BotAction {
    this.age += dt;
    this.flash = Math.max(0, this.flash - dt * 7);
    this.flinch = THREE.MathUtils.damp(this.flinch, 0, 9, dt);
    this.recoil = THREE.MathUtils.damp(this.recoil, 0, 13, dt);
    // The juggernaut smoulders once enraged and blazes before a slam.
    const heat = this.boss?.slamming
      ? Math.sin(this.age * 30) > 0
        ? 0xaa1500
        : 0x440800
      : this.boss?.enraged
        ? 0x3a0600
        : 0x000000;
    const glow = this.flash > 0.35 ? (this.boss ? 0x555555 : 0x999999) : heat;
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
    this.retreatTime = Math.max(0, this.retreatTime - dt);
    this.pressure = Math.max(0, this.pressure - dt);
    this.coverSearch -= dt;
    this.postTime -= dt;
    this.holdTime -= dt;
    if (!this.boss && world.combat) this.watchForScope(dt, world);
    this.abilityCooldown -= dt;
    this.grenadeCooldown -= dt;

    const { eye, rules, combat } = world;
    const from = this.chest;
    from.y += 0.25;
    const distance = from.distanceTo(eye);
    const toPlayer = new THREE.Vector3(
      eye.x - this.position.x,
      0,
      eye.z - this.position.z,
    ).normalize();
    const inReach = combat && distance < this.gunSpec.reach;
    const ahead = inReach && hasLineOfSight(from, eye, world.solids);
    this.peek = inReach && !ahead ? this.peekSide(from, toPlayer, world) : 0;
    const visible = ahead || this.peek !== 0;
    if (visible && this.lastSeen > 0.8)
      this.anticipation = world.habits.sighted();
    this.lastSeen = visible ? 0 : this.lastSeen + dt;
    this.unseen = visible ? 0 : this.unseen + dt;
    this.keepOff = visible ? world.playerFeet : null;
    this.seenFor = visible ? this.seenFor + dt : 0;
    this.wantedLean = 0;
    this.standTime = Math.max(0, this.standTime - dt);
    if (!visible) this.blocked = 0;

    // Decided afresh by think, and kept through a climb or jump on the way.
    if (!this.cover) this.running = false;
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
    } else if (this.stun === 0 && !this.boss?.slamming) {
      this.think(dt, world, visible, distance, toPlayer);
      // Give ground to a player who walks up, slowly enough to be caught.
      // Nothing makes a juggernaut give ground.
      if (!this.boss && this.crowds(this.position.x, this.position.z)) {
        this.step(
          -toPlayer.x * BACK_OFF_SPEED * dt,
          -toPlayer.z * BACK_OFF_SPEED * dt,
          world.nav,
        );
      }
    }

    if (!this.traversal && this.airHeight === 0) {
      const still = this.path.length === 0 && !this.running;
      this.keepClear(
        world.solids,
        world.nav,
        dt,
        undefined,
        // Leaning out from a corner needs to stay close to it.
        still && this.wantedLean === 0 ? this.heading : null,
      );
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
      this.lastSeen < 1.2 && !this.running
        ? toPlayer
        : travelling
          ? this.velocity
          : null;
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
        ? Math.atan2(
            eye.y - 0.3 - (this.position.y + (this.prone ? 0.35 : 1.4)),
            flat,
          )
        : 0;
    this.pitch = THREE.MathUtils.damp(
      this.pitch,
      THREE.MathUtils.clamp(elevation, -0.9, 0.9),
      8,
      dt,
    );
    if (this.standTime > 0) this.crouching = false;
    this.lean = THREE.MathUtils.damp(this.lean, this.wantedLean, 8, dt);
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
      motion: this.prone ? "prone" : motion,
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
      lean: this.lean,
    });

    const busy = this.traversal !== null || this.rollTime > 0 || this.stun > 0;
    // No grenades from flat on the ground.
    if (this.prone) this.grenadeCooldown = Math.max(this.grenadeCooldown, 1);
    const action: BotAction = {};
    if (this.boss) action.boss = this.updateBoss(dt, this.boss, world, before);
    if (this.boss?.slamming) this.removeLaser();
    else if (this.tossTime > 0) this.updateToss(dt, world, action);
    else if (!busy)
      // No shooting on the run, though a reload carries on.
      this.updateGun(
        dt,
        world,
        visible && !this.running,
        distance,
        Math.abs(turn),
        action,
      );
    else this.removeLaser();
    return action;
  }

  private updateBoss(
    dt: number,
    boss: Boss,
    world: BotWorld,
    before: THREE.Vector3,
  ): BossEvent {
    const { playerFeet, combat } = world;
    // A player well above or below is out of reach of its fists.
    const gap =
      Math.abs(playerFeet.y - this.position.y) < 2
        ? Math.hypot(
            playerFeet.x - this.position.x,
            playerFeet.z - this.position.z,
          )
        : Infinity;
    const walked = before.distanceTo(this.position);
    const event = boss.update(dt, this.healthLeft, walked, gap, combat);
    if (event.enraged) {
      this.pauseScale = 0.55;
      this.damageScale = 1.2;
      this.grenadeCooldown = Math.min(this.grenadeCooldown, 1.5);
    }
    return event;
  }

  /** Where it stands to dance, so travelling moves come back. */
  private stage: THREE.Vector3 | null = null;

  /** Off duty: puts the gun away and dances, facing `watcher`. */
  dance(dt: number, beat: number, style: number, watcher: THREE.Vector3) {
    this.gun.visible = false;
    this.group.scale.setScalar(this.type.size);
    const stage = (this.stage ??= this.position.clone());
    let facing = Math.atan2(watcher.x - stage.x, watcher.z - stage.z);
    this.position.copy(stage);
    if (style === DANCE.moonwalk) {
      // Side on to the watcher: out one way, then turning to glide home,
      // always travelling with its back leading.
      const lap = (beat / 8) % 1;
      const returning = lap >= 0.5;
      const along = returning ? 3 - lap * 4 : lap * 4 - 1;
      const axis = facing + Math.PI / 2;
      this.position.x += Math.sin(axis) * along * 0.9;
      this.position.z += Math.cos(axis) * along * 0.9;
      facing = returning ? axis : axis + Math.PI;
    } else if (style === DANCE.headspin) {
      // Lifted so that the head, not the hips, is on the floor.
      this.position.y += 0.7 * this.type.size;
      facing += beat * Math.PI * 2;
    } else if (style === DANCE.windmill) {
      // Lowered until its back is on the floor, and turning fast.
      this.position.y -= 0.33 * this.type.size;
      facing += beat * Math.PI * 1.5;
    } else if (style === DANCE.backflip) {
      this.position.y +=
        Math.sin(Math.max(0, (beat % 2) - 1) * Math.PI) * 1.1 * this.type.size;
    }
    this.group.rotation.y = facing;
    this.animator.update(dt, {
      ...IDLE_INPUT,
      motion: "dance",
      progress: beat,
      vx: style,
    });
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
    const speed =
      rules.speed * this.type.speed * (this.boss?.enraged ? 1.6 : 1);
    const move = new THREE.Vector3();
    const wasLow = this.crouching || this.prone;
    this.crouching = false;

    // A juggernaut uses no tricks: it walks you down and keeps firing.
    if (this.type.id === "juggernaut") {
      const move = new THREE.Vector3();
      if (!visible || distance > (this.boss?.enraged ? 4 : 7) || this.blocked > 0.3)
        this.followPath(dt, world, move, eye);
      if (move.lengthSq() > 0.0001) {
        move.normalize().multiplyScalar(speed * dt);
        this.step(move.x, move.z, nav);
      }
      return;
    }

    // Badly hurt, reloading or being shot at: get out of sight.
    const hiding =
      this.reloadTime > 0 || this.retreatTime > 0 || this.pressure > 0;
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
    // Not while being shot at: then it keeps moving.
    if (engaged && this.reloadTime === 0 && !this.cover && this.pressure === 0) {
      const blocked = this.blocked > 0.15;
      // Low behind something: stand up to shoot over it.
      if (blocked && wasLow) {
        this.prone = false;
        this.standTime = 2.5;
        return;
      }
      let lean = this.findLean(eye, this.heading, world.solids);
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
          this.coverTime > 8 ||
          (!up && this.coverTime > 1 && this.seesFrom(0.9, eye, world))
        )
          this.leaveCover();
      } else {
        this.followPath(dt, world, move, eye, this.cover);
        // It cannot be reached after all.
        if (this.coverTime > 6) this.leaveCover();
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
    if (this.post && !(engaged && world.easyTarget)) {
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
        (
          this.burst > 0 &&
          spec.id !== "smg" &&
          spec.id !== "shotgun");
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
    } else if (this.holdTime <= 0) {
      this.followPath(dt, world, move, eye);
    }

    this.walk(dt, world, move, speed * (engaged ? 0.75 : 1));
  }

  /** Takes a step the way it wants to go, and keeps clear of the others. */
  private walk(
    dt: number,
    world: BotWorld,
    move: THREE.Vector3,
    speed: number,
  ) {
    const { nav } = world;
    if (move.lengthSq() > 0.0001) {
      move.normalize();
      const pace =
        speed *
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

  private leaveCover() {
    this.cover = null;
    this.running = false;
    this.pressure = 0;
    this.coverSearch = 0.5;
    this.postTime = 0;
    this.path = [];
    this.repathTimer = 0;
  }

  /** Whether the player would still be in view from this height off the ground. */
  private seesFrom(height: number, eye: THREE.Vector3, world: BotWorld) {
    const from = this.position.clone();
    from.y += height * this.type.size;
    return hasLineOfSight(from, eye, world.solids);
  }

  /** Which side it could lean out to and see the player, or 0 for neither. */
  private peekSide(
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
  private goProne(world: BotWorld) {
    const { x, y, z } = this.position;
    if (this.standTime > 0 || !world.nav.isFree(x, y, z, 0.9 * this.type.size))
      return;
    this.prone = true;
    this.crouching = false;
  }

  private followPath(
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
  private useAbility(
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

  private fallDead(dt: number, world: BotWorld) {
    this.deathTime += dt;
    // Shift clear as it goes down, so that it does not lie inside a wall.
    if (this.deathTime < 0.8)
      this.keepClear(world.solids, world.nav, dt * 0.5, 1.1);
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
      motion: this.prone ? "prone" : "dead",
      death: this.deathStyle,
    });
  }

  dispose() {
    this.removeLaser();
    this.group.removeFromParent();
    this.cloth.dispose();
    this.armour.dispose();
  }
}

export { firstBlock, hasLineOfSight } from "./sight";
export { PERSONAL_SPACE, SPAWN_SECONDS } from "./types";
export type { BotAction, BotWorld } from "./types";

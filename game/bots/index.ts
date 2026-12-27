import * as THREE from "three";
import {
  Animator,
  IDLE_INPUT,
  DANCE,
  type DeathStyle,
  type Motion,
} from "../animator";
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
  GRAVITY,
  BACK_OFF_SPEED,
  type BotWorld,
  type BotAction,
} from "./types";
import { hasLineOfSight } from "./sight";
import { BOLD_SECTOR, EVADE_SECONDS } from "./tuning";
import { BotBrain } from "./brain";
import { Boss, type BossEvent } from "./boss";

const trim = new THREE.MeshStandardMaterial({
  color: 0x16161b,
  roughness: 0.6,
  metalness: 0.4,
});

const visor = new THREE.MeshBasicMaterial({
  color: 0xff3a20,
  toneMapped: false,
});

export class Bot extends BotBrain {
  /** Set for a juggernaut only. */
  protected readonly boss: Boss | null = null;
  readonly group: THREE.Group;
  readonly hitMeshes: THREE.Mesh[];
  readonly type;
  protected readonly bold: boolean;
  health: number;
  private readonly healthScale: number;
  /** Armour left. It takes hits before health does. */
  plates: number;
  protected readonly gunSpec;
  private readonly rig: Rig;
  private readonly animator: Animator;
  protected readonly gun: THREE.Group;
  protected readonly grips: ReturnType<typeof enemyGunModel>["grips"];
  private readonly cloth: THREE.MeshStandardMaterial;
  private readonly armour: THREE.MeshStandardMaterial;
  private deathTime = 0;
  private deathStyle: DeathStyle = "back";
  private pitch = 0;
  private crouch = 0;
  private flinch = 0;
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
    this.bold = rules.sector >= BOLD_SECTOR;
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
    // React at once, unless it is a juggernaut, which just takes it.
    if (!heavy) this.alarm(3);
    if (this.health > 0) {
      const full = this.type.health * this.healthScale;
      const badly = this.health + this.plates < full * 0.45;
      if (!heavy && !this.bold && !this.retreated && badly) {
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
    this.underFire = Math.max(0, this.underFire - dt);
    // Shots coming its way, whether or not they land.
    if (
      this.bold &&
      world.firing &&
      this.lastSeen < 0.5 &&
      this.chest.sub(world.eye).normalize().dot(world.firing) > 0.9
    )
      this.underFire = EVADE_SECONDS;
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

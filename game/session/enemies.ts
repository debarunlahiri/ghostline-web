import * as THREE from "three";
import { DANCE_MOVES } from "../animator";
import { JUGGERNAUT_SECTOR, SUIT_SECTOR } from "../enemies";
import { Bot, firstBlock, type BotAction, type BotWorld } from "../bots";
import { SLAM_REACH, type BossEvent } from "../bots/boss";
import { WEAPONS } from "../arsenal";
import { QUALITY } from "../config";
import {
  SPAWN_CLEARANCE,
  MIN_SPAWN_CLEARANCE,
  LOST_SECONDS,
  LOST_RANGE,
} from "./constants";
import { GameCombat } from "./combat";

/** Spawning, running and removing enemies. */
export abstract class GameEnemies extends GameCombat {
  protected updateBots(dt: number) {
    const world: BotWorld = {
      eye: this.player.eye,
      scope:
        this.hud.ads && WEAPONS[this.equipped].scope
          ? this.lookDirection()
          : null,
      // Held a moment past the shot, to cover the gap between two.
      firing: this.sinceShot < 0.35 ? this.lookDirection() : null,
      playerFeet: this.player.position,
      playerSpeed: this.player.speed,
      habits: this.habits,
      easyTarget:
        this.player.crouching && !this.player.sliding && this.player.speed < 3,
      playerCrouched: this.player.crouching && !this.player.prone,
      rules: this.director.rules,
      solids: this.level.solids,
      combat: this.hud.phase === "live",
      nav: this.nav,
      bots: this.bots,
    };

    for (const bot of this.bots) {
      const action = bot.update(dt, world);
      this.perform(action, world.eye);
      if (action.boss) this.performBoss(action.boss, bot);
    }

    // Anything that has lost the player is pulled out, so that a replacement
    // drops in nearby instead of the sector stalling on a straggler.
    this.bots = this.bots.filter((bot) => {
      const lost =
        this.hud.phase === "live" &&
        !bot.dead &&
        bot.type.id !== "juggernaut" &&
        (bot.unseen > LOST_SECONDS * 2 ||
          (bot.unseen > LOST_SECONDS &&
            bot.position.distanceTo(this.player.position) > LOST_RANGE));
      if (bot.removable || lost) bot.dispose();
      return !bot.removable && !lost;
    });
    this.hud.threat = null;
    const threat = this.grenades.threat(this.player.position);
    if (threat) this.hud.threat = this.bearing(threat);

    this.quiet = Math.max(0, this.quiet - dt);
    const alive = this.bots.filter((bot) => !bot.dead).length;
    const { count, quota, sector } = this.director.rules;
    const horde = sector === SUIT_SECTOR;
    // Never field more enemies than the sector still needs.
    const wanted = Math.min(
      count,
      // The horde is allowed twice what the quality setting usually fields.
      QUALITY[this.settings.quality].maxBots * (horde ? 2 : 1),
      quota - this.director.sectorKills,
    );
    if (this.quiet === 0 && this.director.breather === 0 && alive < wanted) {
      this.respawnTimer += dt;
      if (this.respawnTimer > (horde ? 0.25 : 0.6)) {
        this.respawnTimer = 0;
        this.spawnBot();
      }
    }
  }

  /** Turns what a bot did this frame into effects and damage. */
  protected perform({ shot, grenades }: BotAction, eye: THREE.Vector3) {
    for (const { from, velocity } of grenades ?? [])
      this.grenades.throw(from, velocity, false);
    if (!shot) return;
    let landed = 0;
    for (let i = 0; i < shot.pellets; i++) {
      const target = eye.clone();
      target.y -= 0.25;
      const miss = i >= shot.hits;
      const spread = miss ? 0.9 : shot.pellets > 1 ? 0.35 : 0;
      target.add(new THREE.Vector3().randomDirection().multiplyScalar(spread));
      // Cover stops the round, even when the shooter can see over or past it.
      const { solids } = this.level;
      const block =
        firstBlock(shot.body, shot.muzzle, solids) ??
        firstBlock(shot.muzzle, target, solids);
      this.effects.tracer(shot.muzzle, block?.point ?? target, "enemy");
      if (!block && !miss) landed++;
    }
    this.effects.muzzleFlash(shot.muzzle, eye);
    this.effects.puff(shot.muzzle, new THREE.Vector3(0, 0.3, 0), 0.25);
    this.sound.enemyShot(shot.distance, shot.sound);
    if (landed > 0) this.hurt(shot.damage * landed, shot.muzzle);
  }

  /** The juggernaut's footfalls, slam and rage, as the player feels them. */
  private performBoss(event: BossEvent, bot: Bot) {
    const distance = bot.position.distanceTo(this.player.position);
    // The view rocks more the nearer it is.
    const shake = (strength: number) => {
      const near = Math.max(0, 1 - distance / 22);
      this.punch += (Math.random() < 0.5 ? -1 : 1) * strength * near;
    };
    if (event.step) {
      shake(0.012);
      if (distance < 18) this.sound.land(1 - distance / 18);
    }
    if (event.warn) {
      this.announce("GROUND SLAM", "Get back!");
      this.sound.spinUp();
    }
    if (event.enraged) {
      this.announce("ENRAGED", "Faster, harder and throwing more.");
      this.sound.spinUp();
      shake(0.05);
    }
    if (!event.slam) return;
    const centre = bot.position.clone().setY(bot.position.y + 0.3);
    this.effects.explosion(centre);
    this.sound.explosion(distance);
    shake(0.12);
    // Solid cover or height between you takes you out of it.
    if (
      distance < SLAM_REACH &&
      !firstBlock(bot.chest, this.player.eye, this.level.solids)
    )
      this.hurt(60 * (this.director.rules.damage / 7), centre);
  }

  protected fill() {
    const wanted = Math.min(
      this.director.rules.count,
      this.director.rules.quota,
    );
    for (let i = 0; i < wanted; i++) this.spawnBot();
  }

  protected spawnBot() {
    const { position } = this.player;
    const forward = this.lookDirection();
    const { sector } = this.director.rules;
    const open = this.level.spawns.filter(
      (spawn) =>
        // The juggernaut is too heavy to start on a rooftop.
        (sector !== JUGGERNAUT_SECTOR || spawn.y < 0.5) &&
        this.bots.every(
          (bot) => bot.dead || bot.position.distanceTo(spawn) > 3,
        ),
    );
    // Measured along the ground, so a roof overhead does not count as far off.
    const beyond = (clearance: number) =>
      open.filter(
        (spawn) =>
          Math.hypot(spawn.x - position.x, spawn.z - position.z) > clearance,
      );
    const roomy = beyond(SPAWN_CLEARANCE);
    const free = roomy.length > 0 ? roomy : beyond(MIN_SPAWN_CLEARANCE);
    if (free.length === 0) return;
    // In a large map, keep targets close enough that there is always a fight,
    // and mostly in front, so the drop-in can be seen.
    const near = free.filter((spawn) => spawn.distanceTo(position) < 34);
    const ahead = near.filter(
      (spawn) => spawn.clone().sub(position).normalize().dot(forward) > 0.4,
    );
    const choices =
      ahead.length > 0 && Math.random() < 0.6
        ? ahead
        : near.length > 0
          ? near
          : free;
    const spawn = choices[Math.floor(Math.random() * choices.length)];
    const type = this.director.pick(
      this.bots.filter((bot) => !bot.dead).map((bot) => bot.type.id),
    );
    const bot = new Bot(spawn, type, this.director.rules, this.level.solids);
    bot.group.traverse((object) => {
      if (
        object instanceof THREE.Mesh &&
        !(object.material instanceof THREE.MeshBasicMaterial)
      )
        object.castShadow = object.receiveShadow = true;
    });
    this.bots.push(bot);
    this.scene.add(bot.group);
    this.effects.puff(
      spawn.clone().setY(spawn.y + 0.2),
      new THREE.Vector3(0, 0.6, 0),
      0.5,
    );
  }

  /** Gathers a crowd in front of the player, and moves it to the beat. */
  protected danceBots(dt: number, beat: number) {
    if (this.dancers.length === 0) this.gatherDancers();
    this.dancers.forEach((bot, i) =>
      // Neighbours dance differently, and each changes every eight beats.
      bot.dance(
        dt,
        beat,
        (i * 3 + Math.floor(beat / 8)) % DANCE_MOVES,
        this.player.position,
      ),
    );
  }

  private gatherDancers() {
    const kinds = ["grunt", "trooper", "breacher", "elite", "heavy"] as const;
    const { position, yaw } = this.player;
    for (let attempt = 0; attempt < 80 && this.dancers.length < 14; attempt++) {
      const angle = yaw + (Math.random() - 0.5) * 2.6;
      const reach = 5 + Math.random() * 9;
      const near = position.clone();
      near.x -= Math.sin(angle) * reach;
      near.z -= Math.cos(angle) * reach;
      const spot = this.nav.randomPointNear(near, 1);
      if (!spot) continue;
      spot.y = this.nav.groundAt(spot.x, spot.z, position.y + 1);
      if (this.dancers.some((bot) => bot.position.distanceTo(spot) < 1.8))
        continue;
      const bot = new Bot(
        spot,
        kinds[this.dancers.length % kinds.length],
        this.director.rules,
        this.level.solids,
      );
      bot.position.copy(spot);
      this.dancers.push(bot);
      this.scene.add(bot.group);
    }
  }

  protected clearBots() {
    for (const bot of this.dancers) bot.dispose();
    this.dancers = [];
    for (const bot of this.bots) bot.dispose();
    this.bots = [];
  }
}

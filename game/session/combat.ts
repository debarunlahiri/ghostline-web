import * as THREE from "three";
import { hasLineOfSight } from "../bots";
import { BLAST_RADIUS } from "../grenades";
import { MELEE_SECONDS, TOSS_SECONDS } from "../weapon";
import { MELEE_REACH } from "./constants";
import { GameGunplay } from "./gunplay";

/** Melee, grenades and explosions. */
export abstract class GameCombat extends GameGunplay {
  protected melee() {
    if (this.meleeTime > 0 || this.tossTime > 0 || this.player.traversal)
      return;
    if (this.juggernaut && this.slamWait > 0) return;
    this.meleeTime = MELEE_SECONDS;
    this.meleeLanded = false;
    this.reloadTime = 0;
    this.plateTime = 0;
    this.weapon.melee();
    this.sound.whoosh();
  }

  private canToss() {
    return (
      this.meleeTime === 0 &&
      this.tossTime === 0 &&
      !this.player.traversal &&
      this.hud.grenades > 0
    );
  }

  /** Starts lining up a throw; letting go of the key makes it. */
  protected readyThrow() {
    if (this.canToss()) this.aimingThrow = true;
  }

  protected cancelThrow() {
    this.aimingThrow = false;
    this.grenades.hidePath();
  }

  /** Where a grenade thrown now would start, and how fast. */
  private throwFrom() {
    const forward = this.lookDirection();
    const from = this.player.eye.addScaledVector(forward, 0.3);
    // Never start on the far side of a wall.
    if (this.level.solids.some((solid) => solid.containsPoint(from)))
      from.copy(this.player.eye);
    const velocity = forward
      .multiplyScalar(16)
      .add(new THREE.Vector3(0, 2.5, 0))
      .add(this.player.velocity);
    return { from, velocity };
  }

  protected toss() {
    if (!this.canToss()) return;
    this.hud.grenades -= 1;
    this.tossTime = TOSS_SECONDS;
    this.thrown = false;
    this.reloadTime = 0;
    this.plateTime = 0;
    this.weapon.toss();
    this.sound.whoosh();
  }

  /** Fires a shell from under the rifle; it goes off where it lands. */
  /** Fires the launcher, which comes with the juggernaut suit. */
  protected launch() {
    if (
      !this.juggernaut ||
      this.hud.shells === 0 ||
      this.launcherWait > 0 ||
      this.drawTime > 0 ||
      this.reloadTime > 0 ||
      this.plateTime > 0 ||
      this.meleeTime > 0 ||
      this.tossTime > 0 ||
      this.player.traversal
    )
      return;
    this.hud.shells -= 1;
    this.launcherWait = 1.2;
    const { from, velocity } = this.throwFrom();
    velocity
      .copy(this.lookDirection())
      .multiplyScalar(34)
      .add(new THREE.Vector3(0, 1.5, 0));
    this.grenades.throw(from, velocity, true, (point) =>
      this.bots.some(
        (bot) =>
          !bot.dead && bot.chest.distanceTo(point) < 0.7 * bot.type.size,
      ),
    );
    this.recoilPitch = Math.min(0.2, this.recoilPitch + 0.04);
    this.punch += 0.03;
    this.sound.shot("shotgun");
  }

  /** Lands the melee blow and releases the grenade partway through their swings. */
  protected updateActions(dt: number) {
    this.launcherWait = Math.max(0, this.launcherWait - dt);
    this.slamWait = Math.max(0, this.slamWait - dt);
    if (this.aimingThrow) {
      if (this.canToss()) {
        const { from, velocity } = this.throwFrom();
        this.grenades.showPath(from, velocity, this.level.solids);
      } else this.cancelThrow();
    }
    if (this.meleeTime > 0) {
      this.meleeTime = Math.max(0, this.meleeTime - dt);
      if (!this.meleeLanded && this.meleeTime < MELEE_SECONDS * 0.55) {
        this.meleeLanded = true;
        this.strike();
      }
    }
    if (this.tossTime > 0) {
      this.tossTime = Math.max(0, this.tossTime - dt);
      if (!this.thrown && this.tossTime < TOSS_SECONDS * 0.5) {
        this.thrown = true;
        const { from, velocity } = this.throwFrom();
        // The suit throws three, fanned out.
        const up = new THREE.Vector3(0, 1, 0);
        for (const turn of this.juggernaut ? [-0.2, 0, 0.2] : [0])
          this.grenades.throw(
            from,
            velocity.clone().applyAxisAngle(up, turn),
            true,
          );
      }
    }
  }

  /** The suit's melee: everything close by takes it, cover permitting. */
  private slam() {
    this.slamWait = 3;
    const eye = this.player.eye;
    const centre = this.player.position.clone();
    centre.y += 0.3;
    this.effects.explosion(centre);
    this.sound.explosion(0);
    this.punch += 0.1;
    for (const bot of this.bots) {
      if (bot.dead || bot.position.distanceTo(this.player.position) > 6)
        continue;
      if (!hasLineOfSight(eye, bot.chest, this.level.solids)) continue;
      const { killed, armoured } = this.damageBot(
        bot,
        260,
        "body",
        eye,
        1,
        true,
      );
      this.mark(killed ? "kill" : armoured ? "armour" : "hit");
      if (killed) this.registerKill(bot, [["SLAM", 75]], 0);
    }
  }

  protected strike() {
    if (this.juggernaut) return this.slam();
    const eye = this.player.eye;
    const forward = this.lookDirection();
    // Sliding and dropping attacks hit twice as hard.
    const momentum = this.player.sliding || !this.player.grounded;
    for (const bot of this.bots) {
      if (bot.dead) continue;
      const to = bot.chest.sub(eye);
      const distance = to.length();
      if (distance > MELEE_REACH || to.normalize().dot(forward) < 0.55)
        continue;
      if (!hasLineOfSight(eye, bot.chest, this.level.solids)) continue;
      const blow = momentum ? 180 : 75;
      const { killed, armoured } = this.damageBot(bot, blow, "body", eye, 0.6);
      this.effects.impact(bot.chest, "bot");
      this.mark(killed ? "kill" : armoured ? "armour" : "hit");
      this.sound.hit();
      if (killed)
        this.registerKill(
          bot,
          [[momentum ? "DROP KICK" : "MELEE", momentum ? 100 : 50]],
          distance,
        );
      return;
    }
  }

  protected explode(at: THREE.Vector3, friendly: boolean) {
    this.effects.explosion(at);
    this.sound.explosion(at.distanceTo(this.player.position));
    const above = at.clone();
    above.y += 0.3;
    const reaches = (target: THREE.Vector3) => {
      const distance = above.distanceTo(target);
      if (
        distance > BLAST_RADIUS ||
        !hasLineOfSight(above, target, this.level.solids)
      )
        return 0;
      return Math.min(1, 1.35 - distance / BLAST_RADIUS);
    };

    if (friendly) {
      for (const bot of this.bots) {
        const force = bot.dead ? 0 : reaches(bot.chest);
        if (force === 0) continue;
        const { killed, armoured } = this.damageBot(
          bot,
          190 * force,
          "body",
          at,
          0.7,
          true,
        );
        this.mark(killed ? "kill" : armoured ? "armour" : "hit");
        if (killed) this.registerKill(bot, [["GRENADE", 25]], 0);
      }
    }
    // Your own grenades hurt you too, though less.
    const force = reaches(this.player.eye);
    if (force === 0) return;
    const { health, armour } = this;
    this.hurt((friendly ? 45 : 65) * force, at);
    // Say what the blast cost, and how much of it the plates took.
    const lost = Math.ceil(health - this.health);
    const soaked = Math.ceil(armour - this.armour);
    if (lost + soaked === 0) return;
    this.hud.blast = { id: (this.hud.blast?.id ?? 0) + 1, health: lost, armour: soaked };
  }
}

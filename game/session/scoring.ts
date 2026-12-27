import * as THREE from "three";
import { damageAt, PIERCE_KEPT, LOADOUT, WEAPONS } from "../arsenal";
import type { Shot } from "../ballistics";
import { Bot } from "../bots";
import { ARMOUR, HEALTH_PER_KILL, type HitZone } from "../config";
import type { GunAmmo, PickupKind } from "../director";
import { fullReserves, magSize, MAX_GRENADES, MAX_SHELLS } from "./constants";
import { GameDisplay } from "./display";
import { formatNumber } from "../format";
import { SUIT_SECTOR } from "../enemies";

/** Which weapon a dropped gun's rounds go to. */
export const ammoFor = ({ gun }: GunAmmo) =>
  // There is no light machine gun to carry; its rounds feed the rifle.
  gun === "lmg" ? "rifle" : gun;

/** Hits, kills, bonuses and supplies. */
export abstract class GameScoring extends GameDisplay {
  /** Scoring counts each trigger pull once, however many pellets land. */
  protected registerHit(
    bot: Bot,
    zone: HitZone,
    distance: number,
    shot: Shot,
    from: THREE.Vector3,
    through = 0,
  ) {
    const live = this.hud.phase === "live";
    const head = zone === "head";
    const firstHit = !shot.hit;
    const firstHead = head && !shot.head;
    shot.hit = true;
    if (head) shot.head = true;
    const damage =
      damageAt(shot.weapon, zone, distance) * PIERCE_KEPT ** through;
    const { killed, armoured } = this.damageBot(bot, damage, zone, from);

    if (live) {
      if (firstHit) {
        this.hud.hits += 1;
        this.hud.score += 10;
      }
      if (firstHead) {
        this.hud.headshots += 1;
        this.hud.score += 15;
      }
    }
    if (killed) {
      // Once a round has gone through someone, only its own hit counts as a
      // headshot.
      const bonuses: [string, number][] = [];
      if (through > 0) bonuses.push(["PIERCED", 75]);
      if (through > 0 ? head : shot.head) bonuses.push(["HEADSHOT", 50]);
      if (shot.noScope) bonuses.push(["NO SCOPE", 100]);
      this.registerKill(bot, bonuses, distance);
    }

    if (firstHit || firstHead || killed) {
      this.mark(
        killed ? "kill" : armoured ? "armour" : shot.head ? "head" : "hit",
      );
      if (firstHead) this.sound.headshot();
      else if (firstHit) this.sound.hit();
    }
  }

  /** Scores a kill, with bonuses for how it was done, and drops supplies. */
  protected registerKill(
    bot: Bot,
    bonuses: [string, number][],
    distance: number,
  ) {
    this.sound.kill();
    this.dropSupplies(bot);
    if (this.hud.phase !== "live") return;
    this.heal(HEALTH_PER_KILL);

    const { player } = this;
    if (player.wall !== 0) bonuses.push(["WALL RUN", 75]);
    else if (player.sliding) bonuses.push(["SLIDING", 50]);
    else if (player.traversal)
      bonuses.push([player.traversal.toUpperCase(), 75]);
    else if (!player.grounded) bonuses.push(["AIRBORNE", 50]);
    if (distance > 30) bonuses.push(["LONG SHOT", 50]);

    const bonus = bonuses.reduce((sum, [, points]) => sum + points, 0);
    const clearing = this.director.breather > 0;
    const score = this.director.kill(bot.type.score, bonus);
    this.hud.kills += 1;
    this.hud.score += score;
    const combo = this.director.combo > 1 ? ` x${this.director.combo}` : "";
    const names = [
      bot.type.name.toUpperCase(),
      ...bonuses.map(([name]) => name),
    ].join(" · ");
    this.hud.feed = {
      id: this.hud.feed.id + 1,
      text: `${names}  +${formatNumber(score)}${combo}`,
    };

    if (!clearing && this.director.breather > 0) {
      // The last sector has a transition of its own.
      if (this.director.rules.sector !== SUIT_SECTOR)
        this.announce("SECTOR CLEAR", "Resupplied. Get ready.");
      this.resupply();
    }
  }

  protected dropSupplies(bot: Bot) {
    const at = bot.position.clone();
    at.y = this.nav.groundAt(at.x, at.z, at.y) + 0.4;
    // Plates are rolled for on their own, so one can lie beside other supplies.
    // Anyone who wore armour always leaves one, and there is never a long wait.
    this.plateless += 1;
    if (bot.type.plate || this.plateless >= 2 || Math.random() < 0.4) {
      this.plateless = 0;
      this.pickups.drop(at.clone().setX(at.x + 0.45), "armour");
    }

    // Its gun, with whatever it had not fired. Spare ammo is unlimited in a
    // timed session, and the suit never runs dry, so neither has a use for it.
    const rounds = bot.roundsLeft;
    if (rounds > 0 && this.settings.mode !== "timed" && !this.juggernaut)
      this.pickups.drop(at.clone().setX(at.x - 0.45), "ammo", {
        gun: bot.type.gun,
        rounds,
      });

    const roll = Math.random();
    const kind =
      this.health < 60 && roll < 0.35
        ? "health"
        : roll >= 0.55 && roll < 0.65
          ? "grenade"
          : null;
    if (kind) this.pickups.drop(at, kind);
  }

  protected collect(kind: PickupKind["kind"], load?: GunAmmo) {
    if (load) {
      const id = ammoFor(load);
      const room =
        fullReserves(this.director.rules.sector)[id] - this.reserves[id];
      if (this.settings.mode !== "freeroam" || room <= 0) return false;
      const rounds = Math.min(room, load.rounds);
      this.reserves[id] += rounds;
      this.sound.pickup();
      this.hud.feed = {
        id: this.hud.feed.id + 1,
        text: `+${rounds} ${WEAPONS[id].name} ammo`,
      };
      return true;
    }
    if (kind === "health") {
      if (this.health >= 100) return false;
      this.health = Math.min(100, this.health + 35);
      this.hud.health = Math.ceil(this.health);
    } else if (kind === "armour") {
      // Into the pouch; it protects nothing until it is put in.
      if (this.hud.plates >= ARMOUR.carry) return false;
      this.hud.plates += 1;
    } else if (kind === "grenade") {
      // In the suit the pickup tops up the launcher as well.
      if (
        this.hud.grenades >= MAX_GRENADES &&
        (!this.juggernaut || this.hud.shells >= MAX_SHELLS)
      )
        return false;
      this.hud.grenades = Math.min(MAX_GRENADES, this.hud.grenades + 1);
      this.hud.shells = Math.min(MAX_SHELLS, this.hud.shells + 1);
    } else {
      const { sector } = this.director.rules;
      const full = fullReserves(sector);
      if (
        this.settings.mode !== "freeroam" ||
        LOADOUT.every((id) => this.reserves[id] >= full[id])
      )
        return false;
      for (const id of LOADOUT)
        this.reserves[id] = Math.min(
          full[id],
          this.reserves[id] + Math.min(magSize(id, sector), 50),
        );
    }
    this.sound.pickup();
    const text = {
      health: "+35 health",
      armour: `+1 armour plate (${this.hud.plates}/${ARMOUR.carry})`,
      ammo: "+Ammo for all weapons",
      grenade: this.juggernaut
        ? `+Frag grenade (${this.hud.grenades}/${MAX_GRENADES}) and launcher shell (${this.hud.shells}/${MAX_SHELLS})`
        : `+1 frag grenade (${this.hud.grenades}/${MAX_GRENADES})`,
    };
    this.hud.feed = { id: this.hud.feed.id + 1, text: text[kind] };
    return true;
  }

  protected resupply() {
    this.health = 100;
    this.hud.health = 100;
    this.reserves = fullReserves(this.director.rules.sector);
    this.hud.grenades = Math.min(MAX_GRENADES, this.hud.grenades + 2);
    this.hud.shells = Math.min(MAX_SHELLS, this.hud.shells + 2);
  }
}

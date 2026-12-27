import * as THREE from "three";
import type { HudState } from "../config";
import { CARBINE } from "./carbine";
import { kineticEnergy, recoilImpulse } from "./physics";
import { BOLT, SWAP } from "./tuning";
import { MissionReport } from "./mission-report";

/** Working and firing the two rifles. */
export abstract class MissionGuns extends MissionReport {
  abstract reload(): void;

  protected updateRifle(dt: number, ads: boolean) {
    const { weapon, player, sound, hud: read } = this.context;
    const hud = read();
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.pulled -= dt;
    if (this.bolting && this.cooldown < BOLT * 0.6) {
      this.bolting = false;
      sound.bolt();
      this.handling.bump(0.05);
    }
    if (this.reloadTime > 0) {
      this.reloadTime -= dt;
      if (this.reloadTime <= 0) {
        this.reloadTime = 0;
        const rounds = Math.min(this.magazine.size - this.mag, this.reserve);
        this.mag += rounds;
        this.reserve -= rounds;
      }
    } else if (
      this.pulled > 0 &&
      this.cooldown === 0 &&
      this.mag > 0 &&
      this.swapping === 0 &&
      !player.traversal
    ) {
      this.shoot(hud);
    }
    if (
      this.mag === 0 &&
      this.cooldown === 0 &&
      this.context.settings.autoReload
    )
      this.reload();

    hud.weapon = "sniper";
    hud.ammo = this.mag;
    hud.mag = this.magazine.size;
    hud.reserve = this.reserve;
    hud.reloading = this.reloadTime > 0;

    const reload =
      this.reloadTime > 0
        ? Math.max(0.001, 1 - this.reloadTime / this.magazine.reload)
        : 0;
    weapon.parkour(dt, player.traversal, player.progress, player.wall);
    weapon.plate(dt, 0);
    weapon.ammo(this.mag, this.magazine.size, this.reloadTime > 0);
    this.pose(dt, ads, reload);
  }

  protected updateCarbine(dt: number, ads: boolean) {
    const { weapon, player, settings } = this.context;
    const hud = this.context.hud();
    const { carbine } = this;
    this.pulled -= dt;
    if (carbine.reloadTime > 0) {
      carbine.reloadTime -= dt;
      if (carbine.reloadTime <= 0) {
        carbine.reloadTime = 0;
        const rounds = Math.min(
          CARBINE.magazine - carbine.mag,
          carbine.reserve,
        );
        carbine.mag += rounds;
        carbine.reserve -= rounds;
      }
    } else if (
      (this.triggerHeld || this.pulled > 0) &&
      carbine.cooldown === 0 &&
      carbine.mag > 0 &&
      this.swapping === 0 &&
      !player.traversal
    ) {
      this.burstFire(hud, ads);
    }
    if (carbine.mag === 0 && carbine.cooldown === 0 && settings.autoReload)
      this.reload();

    hud.weapon = "rifle";
    hud.ammo = carbine.mag;
    hud.mag = CARBINE.magazine;
    hud.reserve = carbine.reserve;
    hud.reloading = carbine.reloadTime > 0;

    const reload =
      carbine.reloadTime > 0
        ? Math.max(0.001, 1 - carbine.reloadTime / CARBINE.reload)
        : 0;
    weapon.parkour(dt, player.traversal, player.progress, player.wall);
    weapon.plate(dt, 0);
    weapon.ammo(carbine.mag, CARBINE.magazine, carbine.reloadTime > 0);
    this.pose(dt, ads, reload);
  }

  protected burstFire(hud: HudState, ads: boolean) {
    const { player, sound, weapon, effects } = this.context;
    const { carbine, carbineLoad: load } = this;
    this.pulled = 0;
    if (!this.context.infiniteAmmo()) carbine.mag -= 1;
    hud.shots += 1;

    // Fired without the sights, the shooter is far the biggest source of error.
    const unsteady = (ads ? 0 : 0.011) + player.speed * (ads ? 0.0004 : 0.003);
    const off = carbine.discharge(
      kineticEnergy(load.cartridge.mass, load.velocity),
      unsteady,
    );
    const aim = new THREE.Euler(
      player.pitch + this.aimPitch + this.carbineZero + off.pitch,
      player.yaw + this.aimYaw + off.yaw,
      0,
      "YXZ",
    );
    const origin = player.eye;
    const direction = new THREE.Vector3(0, 0, -1).applyEuler(aim);
    this.ballistics.fire(load, origin, direction, this.wind);
    const loudness = this.carbineMuzzle.noise;
    this.crowd.heardShot(origin, CARBINE.noise * loudness);
    effects.casing(
      new THREE.Vector3(0.16, -0.12, -0.4).applyEuler(aim).add(origin),
      new THREE.Vector3(1.6, 1.2, 0.2).applyEuler(aim),
      () => sound.casing(),
    );
    weapon.fire();
    if (this.context.setup.carbine === "suppressor") sound.suppressed(0.9);
    else sound.shot("rifle");
    sound.echo(1.6 * loudness);

    const braced = player.prone ? 0.45 : player.crouching ? 0.7 : 1;
    const { kick, climb, drift } = carbine.recoil(
      recoilImpulse(load.cartridge, load.velocity),
      braced,
    );
    this.handling.recoil(kick);
    player.look(drift, -climb, 1);
  }

  protected pose(dt: number, ads: boolean, reload: number) {
    const { weapon, player } = this.context;
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    const { velocity } = player;
    weapon.update(
      dt,
      player.speed,
      player.grounded,
      ads,
      reload,
      1 - this.swapping / SWAP,
      player.dip,
      -player.lean * 0.12,
      player.sprinting,
      {
        side: velocity.x * cos - velocity.z * sin,
        ahead: -velocity.x * sin - velocity.z * cos,
        rise: velocity.y,
        low: player.crouching ? 1 : 0,
        stride: player.footfall,
      },
    );
  }

  protected shoot(hud: HudState) {
    const { player, sound, weapon, effects } = this.context;
    this.pulled = 0;
    this.cooldown = BOLT;
    this.bolting = true;
    if (!this.context.infiniteAmmo()) this.mag -= 1;
    hud.shots += 1;

    const aim = new THREE.Euler(
      player.pitch + this.aimPitch + this.zeroElevation,
      player.yaw + this.aimYaw,
      0,
      "YXZ",
    );
    // Straight down the bore: no cone and no chance.
    const direction = new THREE.Vector3(0, 0, -1).applyEuler(aim);
    const origin = player.eye;
    this.ballistics.fire(this.load, origin, direction, this.wind);
    const loudness = this.ammo.noise * this.barrel.noise;
    this.crowd.heardShot(origin, this.suppressor.noise * loudness);
    effects.casing(
      new THREE.Vector3(0.16, -0.12, -0.4).applyEuler(aim).add(origin),
      new THREE.Vector3(1.6, 1.2, 0.2).applyEuler(aim),
      () => sound.casing(),
    );
    weapon.fire();
    sound.suppressed(loudness);
    sound.echo(loudness);

    const braced = player.prone ? 0.5 : player.crouching ? 0.75 : 1;
    // Momentum is conserved: what leaves the muzzle pushes a rifle of this
    // weight back that much faster.
    const weight = 6 + this.barrel.weight;
    const backwards = recoilImpulse(this.ammo, this.load.velocity) / weight;
    const kick =
      0.006 * backwards * this.suppressor.recoil * this.stock.recoil * braced;
    this.handling.recoil(kick);
    // Some of the climb stays, to be pulled back down by hand.
    player.look(0, -1, kick * 0.25);
  }
}

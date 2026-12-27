import * as THREE from "three";
import { CARBINE } from "./carbine";
import { zeroAngle } from "./physics";
import { ZEROS, RESERVE, SHOULDER, BREATH_SECONDS, SWAP } from "./tuning";
import type { MissionContext } from "./mission-base";
import { MissionGuns } from "./mission-guns";

export type { MissionContext };

/** One sniper round: the rifle, the shooter's body, and the town below. */
export class SniperMission extends MissionGuns {
  /** How fast the shooter moves with this rifle. */
  get mobility() {
    return this.arms === "ar" ? 1 : this.stock.mobility * this.barrel.mobility;
  }

  /** Changes to the named rifle, or to whichever is not in hand. */
  switchTo(arms: "sniper" | "ar" = this.arms === "sniper" ? "ar" : "sniper") {
    if (arms === this.arms) return;
    this.arms = arms;
    this.swapping = SWAP;
    this.raised = 0;
    this.pulled = 0;
    // A reload left half done has to be started again.
    this.reloadTime = this.carbine.reloadTime = 0;
    this.context.equip(arms === "ar" ? "rifle" : "sniper");
    this.context.sound.draw();
  }

  // ---- Controls ----

  trigger() {
    this.pulled = 0.15;
    if ((this.arms === "ar" ? this.carbine.mag : this.mag) === 0)
      this.context.sound.empty();
  }

  reload() {
    if (this.arms === "ar") {
      const { carbine } = this;
      if (
        carbine.reloadTime > 0 ||
        carbine.mag === CARBINE.magazine ||
        carbine.reserve === 0
      )
        return;
      carbine.reloadTime = CARBINE.reload;
      return this.context.sound.reload(CARBINE.reload);
    }
    if (
      this.reloadTime > 0 ||
      this.mag === this.magazine.size ||
      this.reserve === 0
    )
      return;
    this.reloadTime = this.magazine.reload;
    this.context.sound.reload(this.magazine.reload);
  }

  changeZoom(step: number) {
    if (!this.scoped) return;
    this.zoom = THREE.MathUtils.clamp(
      this.zoom * 1.15 ** step,
      this.scope.min,
      this.scope.max,
    );
  }

  changeZero(step: number) {
    if (!this.scoped) return;
    this.zero = THREE.MathUtils.clamp(this.zero + step, 0, ZEROS.length - 1);
    this.zeroElevation = zeroAngle(this.load, this.air, ZEROS[this.zero]);
    this.context.sound.empty();
  }

  changeFocus(step: number) {
    if (!this.scoped) return;
    this.manualFocus = true;
    this.focus = THREE.MathUtils.clamp(this.focus * 1.2 ** step, 25, 600);
    this.context.sound.empty();
  }

  refill() {
    this.mag = this.magazine.size;
    this.reserve = RESERVE;
    this.reloadTime = 0;
    this.carbine.mag = CARBINE.magazine;
    this.carbine.reserve = CARBINE.reserve;
    this.carbine.reloadTime = 0;
  }

  /** Vertical field of view through the scope, for a hip view of `base`. */
  fov(base: number) {
    const half = Math.tan(THREE.MathUtils.degToRad(base) / 2) / this.zoom;
    return THREE.MathUtils.radToDeg(Math.atan(half)) * 2;
  }

  // ---- Each frame ----

  /** Returns how the round has ended, or null while it goes on. */
  update(
    dt: number,
    keys: Set<string>,
    aiming: boolean,
    firing: boolean,
  ): "won" | "dry" | null {
    this.triggerHeld = firing;
    this.swapping = Math.max(0, this.swapping - dt);
    this.carbine.cool(dt);
    const { player, level, sound } = this.context;
    const hud = this.context.hud();
    this.time += dt;
    const wants =
      aiming &&
      this.swapping === 0 &&
      (this.scoped ? this.reloadTime : this.carbine.reloadTime) === 0 &&
      !player.traversal &&
      !player.sprinting;
    // A long rifle takes a moment to shoulder, and less to drop.
    this.raised = THREE.MathUtils.clamp(
      this.raised + (wants ? dt / SHOULDER : -dt / 0.15),
      0,
      1,
    );
    const ads = wants && this.raised === 1;
    hud.ads = ads;

    const due = this.pending.filter((event) => event.at <= this.time);
    this.pending = this.pending.filter((event) => event.at > this.time);
    for (const event of due) event.run();
    // Lowering the rifle hands the focus back to automatic.
    if (!aiming) this.manualFocus = false;
    this.blowWind();
    this.updateBody(dt, ads && keys.has("sprint"));
    this.updateAim(dt, ads);
    if (this.scoped) this.updateRifle(dt, wants);
    else this.updateCarbine(dt, wants);

    this.ballistics.update(
      dt,
      this.wind,
      level.solids,
      this.crowd.actors,
      (impact) => this.land(impact),
      (from, to, origin) => this.crowd.crack(from, to, origin),
    );
    this.crowd.update(dt, {
      eye: player.eye,
      feet: player.position,
      speed: player.speed,
      stance: player.prone ? "prone" : player.crouching ? "crouch" : "stand",
      glint:
        ads && this.scoped && this.context.setup.accessory !== "killflash"
          ? this.scope.glint
          : 0,
    });
    level.blow(this.wind, this.time, this.crowd.alarm);

    // Out of the fight for a while, the wounds are patched up.
    if (hud.health < this.lastHealth) {
      this.sinceHurt = 0;
      this.stress = 1;
      sound.crack();
    }
    this.sinceHurt += dt;
    if (this.sinceHurt > 8) this.context.heal(4 * dt);
    this.lastHealth = hud.health;

    this.report(dt, ads);

    const spent =
      this.mag + this.reserve + this.carbine.mag + this.carbine.reserve === 0 &&
      this.ballistics.inFlight === 0;
    if (this.crowd.goons > 0 && !spent) {
      this.over = 0;
      return null;
    }
    // A moment to watch the last one fall.
    this.over += dt;
    if (this.over < 2.5) return null;
    if (this.crowd.goons > 0) return "dry";
    if (this.civiliansHit === 0) hud.score += 500;
    if (!this.crowd.detected) hud.score += 500;
    return "won";
  }

  /** Lungs and heart. */
  private updateBody(dt: number, wantsHold: boolean) {
    const { player, sound, setup } = this.context;
    const lasts =
      BREATH_SECONDS * (setup.accessory === "rangefinder" ? 1.33 : 1);
    if (this.winded && this.breath > 0.6) this.winded = false;
    const holding = wantsHold && !this.winded && this.breath > 0;
    if (holding !== this.holding) sound.breath(holding);
    this.holding = holding;
    this.held = holding ? this.held + dt : 0;
    this.breath = THREE.MathUtils.clamp(
      this.breath + (holding ? -dt / lasts : dt / 4),
      0,
      1,
    );
    if (holding && this.breath === 0) {
      this.winded = true;
      sound.breath(false);
    }
    this.stress = Math.max(0, this.stress - dt / 8);
    const target =
      66 +
      player.speed * 11 +
      this.stress * 45 +
      (this.winded ? 35 : 0) +
      (this.crowd.alarm ? 18 : 0) -
      (holding ? 8 : 0);
    this.heart = THREE.MathUtils.damp(this.heart, target, 0.5, dt);
    this.beat += (dt * this.heart) / 60;
    if (this.beat >= 1) {
      this.beat %= 1;
      if (holding || this.winded) sound.heartbeat();
    }
  }

  /** Where the sights point: the body, the rifle's weight and its kick. */
  private updateAim(dt: number, ads: boolean) {
    const { player } = this.context;
    const stance = player.prone
      ? "prone"
      : player.crouching
        ? "crouch"
        : "stand";
    // The short rifle has no rest and no heavy stock, only the body behind it.
    const carbine =
      { stand: 2, crouch: 1.2, prone: 0.7 }[stance] * (0.55 + this.heart / 150);
    const sniper =
      { stand: 3.2, crouch: 1.7, prone: 0.8 }[stance] *
      (player.speed < 0.3 ? this.support[stance] : 1) *
      this.stock.sway *
      this.suppressor.sway *
      this.scope.sway *
      this.barrel.sway *
      (0.55 + this.heart / 150);
    this.handling.update(dt, player.pitch, player.yaw, ads, {
      steadiness: this.scoped ? sniper : carbine,
      heart: this.heart,
      beat: this.beat,
      speed: player.speed,
      holding: this.holding,
      held: this.held,
      winded: this.winded,
    });
    this.aimPitch = this.handling.pitch;
    this.aimYaw = this.handling.yaw;
  }

  dispose() {
    this.crowd.dispose();
    this.ballistics.clear();
  }
}

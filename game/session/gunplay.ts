import * as THREE from "three";
import { loadoutFor, WEAPONS, type WeaponId } from "../arsenal";
import type { Shot } from "../ballistics";
import { DRAW_SECONDS, MAX_SHELLS, magSize } from "./constants";
import { GameScoring } from "./scoring";
import { ARMOUR } from "../config";

/** Switching, firing, recoil and reloading. */
export abstract class GameGunplay extends GameScoring {
  protected equip(id: WeaponId) {
    // The suit comes with the minigun and nothing else.
    if (
      this.juggernaut ||
      id === this.equipped ||
      !loadoutFor(this.director.rules.sector).includes(id)
    )
      return;
    this.previous = this.equipped;
    this.equipped = id;
    this.drawTime = DRAW_SECONDS;
    this.reloadTime = 0;
    this.plateTime = 0;
    this.fireCooldown = 0;
    this.triggerBuffer = 0;
    this.spin = 0;
    this.burstShots = 0;
    this.bloom = 0;
    // A held trigger should not fire the new weapon the moment it is raised.
    this.firing = false;
    this.weapon.equip(id);
    this.emit();
  }

  protected suitUp() {
    this.juggernaut = false;
    this.cancelAim();
    this.equip("minigun");
    this.juggernaut = true;
    this.magazines.minigun = magSize("minigun", this.director.rules.sector);
    this.reloadTime = 0;
    this.slamWait = 0;
    this.health = this.hud.health = 100;
    this.armour = this.hud.armour = ARMOUR.max;
    this.hud.grenades = 4;
    this.hud.shells = MAX_SHELLS;
    this.hud.juggernaut = true;
  }

  protected standDown() {
    this.juggernaut = false;
    this.hud.juggernaut = false;
    this.equip("rifle");
  }

  private cancelAim() {
    this.aiming = false;
    this.plateTime = 0;
  }

  /** Starts slotting a carried plate into the vest. */
  protected insertPlate() {
    if (
      this.plateTime > 0 ||
      this.meleeTime > 0 ||
      this.tossTime > 0 ||
      this.player.traversal ||
      this.hud.plates === 0 ||
      this.armour >= ARMOUR.max
    )
      return;
    this.plateTime = ARMOUR.seconds;
    this.reloadTime = 0;
    this.sound.reload(ARMOUR.seconds);
  }

  private updatePlate(dt: number) {
    if (this.plateTime === 0) return;
    this.plateTime = Math.max(0, this.plateTime - dt);
    if (this.plateTime > 0) return;
    this.hud.plates -= 1;
    this.armour = Math.min(ARMOUR.max, this.armour + ARMOUR.plate);
    this.hud.armour = Math.ceil(this.armour);
    this.sound.pickup();
    // Holding the key keeps them going in.
    if (this.keys.has("plate")) this.insertPlate();
  }

  protected updateWeapon(dt: number) {
    const spec = WEAPONS[this.equipped];
    const mag = magSize(spec.id, this.director.rules.sector);
    this.fireCooldown -= dt;
    this.drawTime = Math.max(0, this.drawTime - dt);
    this.triggerBuffer -= dt;
    this.sinceShot += dt;
    this.bloom = THREE.MathUtils.damp(this.bloom, 0, 13, dt);
    this.punch = THREE.MathUtils.damp(this.punch, 0, 14, dt);
    if (this.sinceShot > Math.max(0.35, spec.interval * 1.5))
      this.burstShots = 0;

    // The sights settle back once the trigger stops cycling.
    if (this.sinceShot > 0.14) {
      this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 11, dt);
      this.recoilYaw = THREE.MathUtils.damp(this.recoilYaw, 0, 11, dt);
    }

    this.updatePlate(dt);
    const handsFull =
      this.player.traversal !== null ||
      this.meleeTime > 0 ||
      this.tossTime > 0 ||
      this.plateTime > 0;
    this.hud.plating =
      this.plateTime > 0 ? 1 - this.plateTime / ARMOUR.seconds : 0;
    const buffered = this.triggerBuffer > 0 && !spec.spinUp;
    const wantsShot = !handsFull && (buffered || (spec.auto && this.firing));
    // A rotary gun has to be turning first; aiming keeps it turning, ready.
    if (spec.spinUp) {
      const turning =
        (this.firing || this.aiming) &&
        !handsFull &&
        this.reloadTime === 0 &&
        this.drawTime === 0;
      if (turning && this.spin === 0) this.sound.spinUp();
      this.spin = THREE.MathUtils.clamp(
        this.spin + (turning ? dt / spec.spinUp : -dt / (spec.spinUp * 1.5)),
        0,
        1,
      );
    }
    const ready = !spec.spinUp || this.spin === 1;
    // Shells go in one at a time, so a shot can interrupt the reload.
    if (spec.perShell && wantsShot && this.magazines[spec.id] > 0)
      this.reloadTime = 0;

    if (this.reloadTime > 0) {
      this.reloadTime -= dt;
      if (this.reloadTime <= 0) {
        this.reloadTime = 0;
        const room = mag - this.magazines[spec.id];
        let rounds = spec.perShell ? Math.min(1, room) : room;
        if (this.settings.mode === "freeroam") {
          rounds = Math.min(rounds, this.reserves[spec.id]);
          this.reserves[spec.id] -= rounds;
        }
        this.magazines[spec.id] += rounds;
        if (spec.perShell && this.magazines[spec.id] < mag) this.reload();
      }
    } else if (
      wantsShot &&
      this.drawTime === 0 &&
      this.sprintOut === 0 &&
      this.fireCooldown <= 0
    ) {
      if (this.magazines[spec.id] > 0 && ready) this.shoot();
    }
    // A short beat after the last round, so the shot is seen before the reload.
    if (
      this.settings.autoReload &&
      this.magazines[spec.id] === 0 &&
      this.reloadTime === 0 &&
      this.drawTime === 0 &&
      this.sinceShot > 0.25 &&
      !handsFull
    )
      this.reload();
    // Carry at most one frame of debt so the fire rate does not depend on fps.
    this.fireCooldown = Math.max(this.fireCooldown, -dt);

    const ads =
      this.aiming && !handsFull && this.reloadTime === 0 && this.drawTime === 0;
    this.hud.ads = ads;
    this.hud.reloading = this.reloadTime > 0;
    this.hud.weapon = spec.id;
    this.hud.ammo = this.magazines[spec.id];
    this.hud.mag = mag;
    this.hud.reserve =
      this.settings.mode === "freeroam" ? this.reserves[spec.id] : -1;
    this.hud.spread = 4 + (this.spread() + spec.pelletSpread) * 700;
    // Never exactly 0 while reloading, or each new shell would look like the end.
    const reload =
      this.reloadTime > 0
        ? Math.max(0.001, 1 - this.reloadTime / spec.reload)
        : 0;
    const draw = 1 - this.drawTime / DRAW_SECONDS;
    const tilt = this.player.sliding ? 0.25 : -this.player.lean * 0.12;
    const { speed, grounded, dip, sprinting, traversal, progress, wall } =
      this.player;
    this.weapon.parkour(dt, traversal, progress, wall);
    this.weapon.plate(dt, this.hud.plating);
    this.weapon.spin(dt, this.spin);
    this.weapon.ammo(
      this.magazines[spec.id],
      mag,
      this.reloadTime > 0 && !spec.perShell,
    );
    this.weapon.update(
      dt,
      speed,
      grounded,
      ads,
      reload,
      draw,
      dip,
      tilt,
      sprinting,
      this.bodyMotion(),
    );
  }

  /** The point this far into the world that lines up with the drawn muzzle. */
  private muzzleInWorld(depth: number) {
    const { x, y } = this.weapon.muzzleOnScreen();
    const half =
      Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) * depth;
    return new THREE.Vector3(x * half * this.camera.aspect, y * half, -depth)
      .applyQuaternion(this.camera.quaternion)
      .add(this.camera.position);
  }

  /** The player's movement as the gun feels it, relative to the view. */
  private bodyMotion() {
    const { velocity, yaw, crouching, prone, sliding } = this.player;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    return {
      side: velocity.x * cos - velocity.z * sin,
      ahead: -velocity.x * sin - velocity.z * cos,
      rise: velocity.y,
      low: (crouching || prone) && !sliding ? 1 : 0,
      stride: this.player.footfall,
    };
  }

  /** Bullet cone half-angle in radians. */
  protected spread() {
    const spec = WEAPONS[this.equipped];
    // Slow movement keeps a gun accurate; running does not.
    // Sliding is far steadier than running at the same speed.
    const movement =
      Math.max(0, this.player.speed - 1.7) *
      spec.moveSpread *
      (this.player.sliding ? 0.35 : 1);
    const air = this.player.grounded ? 0 : 0.07;
    const { prone, crouching } = this.player;
    const stance = prone ? 0.4 : crouching ? 0.6 : 1;
    // A rested gun puts its first round almost where it points. Shotguns and
    // unscoped snipers are meant to be loose, so they are left alone.
    const rested = this.burstShots === 0 && spec.pellets === 1 && !spec.scope;
    const settled = !spec.scope || Math.abs(this.camera.fov - spec.adsFov) < 3;
    // Through a settled scope the round goes where the crosshair is, and only
    // drop and travel time are left to judge.
    if (spec.scope && this.hud.ads && settled && this.player.grounded) return 0;
    const aim = this.hud.ads && settled ? spec.adsSpread : 1;
    const base = spec.spread * aim * (rested ? 0.35 : 1);
    return (base + movement + air + this.bloom) * stance;
  }

  protected reload() {
    const spec = WEAPONS[this.equipped];
    const mag = magSize(spec.id, this.director.rules.sector);
    if (this.reloadTime > 0 || this.magazines[spec.id] === mag) return;
    if (this.settings.mode === "freeroam" && this.reserves[spec.id] === 0)
      return;
    this.plateTime = 0;
    this.reloadTime = spec.reload;
    if (spec.perShell) this.sound.shell();
    else this.sound.reload(spec.reload);
  }

  protected shoot() {
    const spec = WEAPONS[this.equipped];
    this.fireCooldown += spec.interval;
    this.triggerBuffer = 0;
    this.sinceShot = 0;
    // The suit carries its own belt, which never runs dry.
    if (!this.juggernaut && !this.cheats.infiniteAmmo)
      this.magazines[spec.id] -= 1;
    if (this.hud.phase === "live") this.hud.shots += 1;

    const origin = this.player.eye;
    const aim = new THREE.Euler(
      this.player.pitch + this.recoilPitch,
      this.player.yaw + this.recoilYaw,
      0,
      "YXZ",
    );
    const local = (x: number, y: number, z: number) =>
      new THREE.Vector3(x, y, z).applyEuler(aim);
    // Behind a scope there is no gun to see, so the round starts just under it.
    const muzzle =
      spec.scope && this.hud.ads
        ? local(0, -0.09, -0.7).add(origin)
        : this.muzzleInWorld(0.7);

    const wander = (cone: number) =>
      new THREE.Vector3()
        .randomDirection()
        .multiplyScalar(cone * Math.random());
    const centre = local(0, 0, -1).add(wander(this.spread())).normalize();
    const shot: Shot = {
      weapon: spec,
      hit: false,
      head: false,
      noScope: Boolean(spec.scope) && !this.hud.ads,
    };
    for (let i = 0; i < spec.pellets; i++) {
      const direction = centre
        .clone()
        .add(wander(spec.pelletSpread))
        .normalize();
      this.ballistics.fire(origin, direction, muzzle, shot, this.level.solids);
    }

    // Brass leaves to the right and keeps the player's momentum.
    const ejection = local(1.4 + Math.random(), 1 + Math.random(), 0.2).add(
      this.player.velocity,
    );
    this.effects.casing(local(0.16, -0.12, -0.4).add(origin), ejection, () =>
      this.sound.casing(),
    );
    if (this.burstShots > 5 || spec.pellets > 1 || spec.scope) {
      this.effects.puff(muzzle, new THREE.Vector3(0, 0.4, 0), 0.08);
    }

    // A rotary gun shakes the view, floods the floor with brass and spits fire.
    if (spec.id === "minigun") {
      this.punch += (Math.random() - 0.5) * 0.012;
      this.effects.casing(
        local(0.22, -0.2, -0.35).add(origin),
        local(1 + Math.random() * 2, 0.5 + Math.random(), 0.4),
        () => {},
      );
      if (Math.random() < 0.5)
        this.effects.puff(muzzle, new THREE.Vector3(0, 0.5, 0), 0.1);
    }

    this.weapon.fire();
    this.sound.shot(spec.id);
    this.kickRecoil();
    this.emit();
  }

  protected kickRecoil() {
    const spec = WEAPONS[this.equipped];
    const [climb, drift] = spec.recoil(this.burstShots++);
    const control =
      (this.hud.ads ? 0.65 : 1) *
      (this.player.prone ? 0.5 : this.player.crouching ? 0.7 : 1);
    this.recoilPitch = Math.min(0.2, this.recoilPitch + climb * control);
    this.recoilYaw += (drift + (Math.random() - 0.5) * 0.0024) * control;
    this.punch += (Math.random() - 0.5) * (0.008 + climb * 0.5);
    this.bloom = Math.min(
      spec.maxBloom,
      this.bloom + spec.bloom * (this.hud.ads ? 0.65 : 1),
    );
  }
}

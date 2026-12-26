import * as THREE from "three";
import { enemyGunModel, type EnemyGun } from "../enemies";
import {
  LEAN_REACH,
  TOSS_SECONDS,
  type BotWorld,
  type BotAction,
} from "./types";
import { hasLineOfSight } from "./sight";
import { BotBody } from "./body";

const laserMaterial = new THREE.MeshBasicMaterial({
  color: 0xff2030,
  transparent: true,
  opacity: 0.7,
  toneMapped: false,
  depthWrite: false,
});
const laserGeometry = new THREE.BoxGeometry(0.008, 0.008, 1);

/** An enemy's shooting and grenade throwing. */
export abstract class BotArms extends BotBody {
  protected abstract readonly gunSpec: EnemyGun;
  protected abstract readonly gun: THREE.Group;
  protected abstract readonly grips: ReturnType<typeof enemyGunModel>["grips"];

  protected laser: THREE.Mesh | null = null;
  protected cooldown = 0;
  protected burst = 0;
  protected windup = 0;
  protected ammo!: number;
  protected reloadTime = 0;
  protected recoil = 0;
  protected seenFor = 0;
  /** 0 to 1: how much it expected you where you appeared. */
  protected anticipation = 0;
  protected grenadeCooldown = 6 + Math.random() * 8;
  protected tossTime = 0;
  protected thrown = false;
  /** Raised for a juggernaut that has lost its temper. */
  protected pauseScale = 1;
  protected damageScale = 1;
  /** Grenades per throw, spread side by side when more than one. */
  protected volley = 1;

  /** Rounds still in its gun; none while it reloads. */
  get roundsLeft() {
    return Math.max(0, this.ammo);
  }

  /** Seconds it has wanted to fire with something in front of the gun. */
  protected blocked = 0;

  /**
   * Where to lean for a clear shot: 0 for none needed, -1 or 1 for a side, null
   * when neither side helps. `heading` is the way it faces.
   */
  protected findLean(
    eye: THREE.Vector3,
    heading: number,
    solids: THREE.Box3[],
  ): number | null {
    // The rig's own +x, which positive lean moves toward.
    const side = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading));
    const gun = this.muzzle().addScaledVector(side, -this.lean * LEAN_REACH);
    const target = eye.clone();
    target.y -= 0.25;
    // The side already leaned to is tried first, so it does not flip about.
    const last = this.lean < 0 ? -1 : 1;
    for (const lean of [0, last, -last]) {
      const muzzle = gun.clone().addScaledVector(side, lean * LEAN_REACH);
      const body = this.chest.addScaledVector(side, lean * LEAN_REACH * 0.6);
      if (
        hasLineOfSight(body, muzzle, solids) &&
        hasLineOfSight(muzzle, target, solids)
      )
        return lean;
    }
    return null;
  }

  protected updateGun(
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
      visible &&
      this.grenadeCooldown <= 0 &&
      distance > 7 &&
      distance < (this.volley > 1 ? 34 : 22) &&
      (this.type.id === "juggernaut" ||
        this.type.id === "breacher" ||
        this.type.id === "trooper" ||
        this.type.id === "elite")
    ) {
      this.grenadeCooldown =
        this.volley > 1 ? 9 * this.pauseScale : 11 + Math.random() * 9;
      this.tossTime = 0.001;
      this.thrown = false;
      return;
    }

    // Only fire once it has actually turned toward the player.
    // A crouched or prone player is picked up sooner.
    const reaction =
      rules.reaction *
      (world.easyTarget ? 0.6 : 1) *
      // Waiting on your favourite side halves it.
      (1 - 0.5 * this.anticipation);
    const ready = visible && this.seenFor >= reaction && turn < 0.5;
    if (!ready) {
      this.windup = 0;
      this.burst = 0;
      this.removeLaser();
      return;
    }

    // Never fire into cover: the gun itself needs a clear line.
    const muzzle = this.muzzle();
    const target = eye.clone();
    target.y -= 0.25;
    if (
      !hasLineOfSight(this.chest, muzzle, world.solids) ||
      !hasLineOfSight(muzzle, target, world.solids)
    ) {
      this.blocked += dt;
      this.windup = 0;
      this.burst = 0;
      this.removeLaser();
      return;
    }
    this.blocked = 0;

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
      this.burst > 0
        ? spec.interval
        : spec.pause * this.pauseScale * (0.8 + Math.random() * 0.5);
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
        // Moving spoils their aim, less so once they can read the movement.
        (world.playerSpeed > 3
          ? 0.55 + 0.35 * world.habits.predictability * world.habits.skill
          : 1) *
        (world.easyTarget && world.playerCrouched ? 1.35 : 1) *
        (this.prone ? 1.15 : 1),
    );
    let hits = 0;
    for (let i = 0; i < spec.pellets; i++) if (Math.random() < chance) hits++;
    // Difficulty scales damage relative to the middle setting's value of 7.
    action.shot = {
      sound: spec.sound,
      hits,
      pellets: spec.pellets,
      damage: spec.damage * (rules.damage / 7) * this.damageScale,
      distance,
      muzzle: this.muzzle(),
      body: this.chest,
    };
  }

  protected updateToss(dt: number, world: BotWorld, action: BotAction) {
    this.tossTime += dt;
    this.removeLaser();
    if (!this.thrown && this.tossTime >= TOSS_SECONDS * 0.6) {
      this.thrown = true;
      const from = this.chest;
      from.y += 0.4;
      // Lob it to where the player is likely to be when it lands.
      const flight = 1.1;
      const to = world.playerFeet.clone().add(world.habits.lead(flight));
      const side = new THREE.Vector3(to.z - from.z, 0, from.x - to.x)
        .normalize()
        .multiplyScalar(4.5);
      action.grenades = Array.from({ length: this.volley }, (_, i) => {
        const at = to
          .clone()
          .addScaledVector(side, i - (this.volley - 1) / 2);
        const velocity = at.sub(from).divideScalar(flight);
        velocity.y += 0.5 * 12 * flight;
        return { from: from.clone(), velocity };
      });
    }
    if (this.tossTime >= TOSS_SECONDS) this.tossTime = 0;
  }

  protected muzzle() {
    this.group.updateMatrixWorld(true);
    return this.grips.muzzle.clone().applyMatrix4(this.gun.matrixWorld);
  }

  protected showLaser(eye: THREE.Vector3) {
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

  protected removeLaser() {
    this.laser?.removeFromParent();
    this.laser = null;
  }
}

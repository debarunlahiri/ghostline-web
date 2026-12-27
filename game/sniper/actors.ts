import * as THREE from "three";
import { Animator, IDLE_INPUT, type DeathStyle } from "../animator";
import { enemyGunModel } from "../enemies";
import type { HitZone } from "../config";
import type { NavGrid, Waypoint } from "../nav";
import { Rig, type RigMaterials } from "../rig";

export type ActorKind = "goon" | "civilian";

const paint = (color: number) => new THREE.MeshLambertMaterial({ color });

/** One set of materials for the whole crowd. */
export function createWardrobe() {
  const skins = [0xc99576, 0x9a6b4f, 0xe0b394, 0x6f4a37].map(paint);
  const shirts = [
    0xe8e2d4, 0x2f79c4, 0xd9a22b, 0x3ea77a, 0xc25a8a, 0xf08a3c,
  ].map(paint);
  const hair = [0x241a14, 0x5b3a22, 0x8a8580].map(paint);
  const goonCloth = [0x3b4030, 0x33362f].map(paint);
  const armour = paint(0x17181b);
  const trim = paint(0x101114);
  const band = new THREE.MeshBasicMaterial({ color: 0xd11f1f });
  const all = [...skins, ...shirts, ...hair, ...goonCloth, armour, trim, band];
  return {
    skins,
    shirts,
    hair,
    goonCloth,
    armour,
    trim,
    band,
    dispose: () => all.forEach((material) => material.dispose()),
  };
}

export type Wardrobe = ReturnType<typeof createWardrobe>;

const pick = <T>(from: T[], at: number) => from[at % from.length];

/** A goon or a civilian: a body that walks routes, takes hits and falls. */
export class Actor {
  readonly group: THREE.Group;
  readonly hitMeshes: THREE.Mesh[];
  private readonly rig: Rig;
  private readonly animator: Animator;

  health = 100;
  dead = false;
  /** Which way it faces; forward is (sin, cos). */
  heading = Math.random() * Math.PI * 2;
  speed = 0;
  route: Waypoint[] = [];
  crouching = false;
  /** Hands over the head, hiding. */
  cowering = false;
  /** Seconds of standing about left before the next stroll. */
  idle = Math.random() * 6;
  /** A patrolling goon or a calm civilian stays about here. */
  readonly home = new THREE.Vector3();

  /** 0 to 1: how close this goon is to making out the sniper. */
  awareness = 0;
  /** Heard or saw something, and is looking for its source. */
  suspicion = 0;
  lookAt: THREE.Vector3 | null = null;
  /** Seconds left before its radio call goes through; 0 when not calling. */
  calling = 0;
  /** The call will give away where the sniper is. */
  sawSniper = false;
  /** Bodies it has already reported or walked past. */
  reported = false;
  /** Seconds until it can fire again. */
  cooldown = 1 + Math.random() * 2;
  /** Seconds until it looks for a new route. */
  repath = Math.random();
  /** Holds its ground and shoots, instead of rushing the sniper. */
  readonly marksman = Math.random() < 0.4;
  /** A civilian that has found its hiding place. */
  hidden = false;
  /** Everyone has their own pace. */
  readonly pace = 0.8 + Math.random() * 0.4;
  /** Squatting to rest, or stooping over something. */
  resting = false;
  /** Someone nearby this one is talking with. */
  partner: Actor | null = null;
  /** Seconds left of flinching from a wound. */
  private flinch = 0;
  private clock = Math.random() * 20;

  /** Seconds left of standing its ground to shoot. */
  holding = 0;

  private gun: THREE.Object3D | null = null;
  private recoil = 0;
  private death: DeathStyle = "back";
  private fallen = 0;

  constructor(
    readonly kind: ActorKind,
    at: THREE.Vector3,
    wardrobe: Wardrobe,
    index: number,
  ) {
    const goon = kind === "goon";
    const materials: RigMaterials = goon
      ? {
          cloth: pick(wardrobe.goonCloth, index),
          armour: wardrobe.armour,
          trim: wardrobe.trim,
          skin: pick(wardrobe.skins, index),
        }
      : {
          cloth: pick(wardrobe.shirts, index),
          armour: pick(wardrobe.hair, index),
          trim: wardrobe.trim,
          skin: pick(wardrobe.skins, index + 1),
        };
    this.rig = new Rig(materials, this, false, !goon);
    this.group = this.rig.root;
    this.hitMeshes = this.rig.hitMeshes;
    this.animator = new Animator(this.rig);
    if (goon) {
      const { group, grips } = enemyGunModel("rifle");
      this.animator.grips = grips;
      this.rig.gunMount.add(group);
      this.gun = group;
      this.rig.armband(wardrobe.band);
      if (index % 3 === 0) this.rig.dress("beret", wardrobe.band);
      if (index % 2 === 0) this.rig.dress("scarf", pick(wardrobe.hair, index));
    } else {
      const cloth = pick(wardrobe.shirts, index + 2);
      if (index % 3 === 0) this.rig.dress("skirt", cloth);
      if (index % 4 === 1) this.rig.dress("cap", cloth);
      if (index % 3 === 2) this.rig.dress("bag", wardrobe.trim);
      if (index % 5 === 3) this.rig.dress("scarf", cloth);
    }
    // No two the same height or build.
    const height = 0.92 + Math.random() * 0.13;
    this.group.scale.set(
      height * (0.94 + Math.random() * 0.12),
      height,
      height,
    );
    this.group.position.copy(at);
    this.home.copy(at);
    this.animate(0);
  }

  get position() {
    return this.group.position;
  }

  get chest() {
    const height = this.dead ? 0.3 : this.crouching ? 0.8 : 1.2;
    return this.position.clone().setY(this.position.y + height);
  }

  get eye() {
    return this.position
      .clone()
      .setY(this.position.y + (this.crouching ? 1.1 : 1.6));
  }

  /** True when the point is within its field of view, in a half angle. */
  faces(point: THREE.Vector3, half: number) {
    const dx = point.x - this.position.x;
    const dz = point.z - this.position.z;
    const angle = Math.atan2(dx, dz) - this.heading;
    return Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) < half;
  }

  turnTo(point: THREE.Vector3, dt: number) {
    const wanted = Math.atan2(
      point.x - this.position.x,
      point.z - this.position.z,
    );
    const gap = Math.atan2(
      Math.sin(wanted - this.heading),
      Math.cos(wanted - this.heading),
    );
    this.heading += THREE.MathUtils.clamp(gap, -5 * dt, 5 * dt);
  }

  /** Walks the route. Returns true while there is still ground to cover. */
  follow(dt: number, speed: number, nav: NavGrid) {
    const next = this.route[0];
    if (!next) return false;
    const dx = next.point.x - this.position.x;
    const dz = next.point.z - this.position.z;
    const gap = Math.hypot(dx, dz);
    if (gap < 0.3) {
      this.route.shift();
      return this.route.length > 0;
    }
    const stride = Math.min(gap, speed * dt);
    this.position.x += (dx / gap) * stride;
    this.position.z += (dz / gap) * stride;
    this.position.y = nav.groundAt(
      this.position.x,
      this.position.z,
      this.position.y,
    );
    this.turnTo(next.point, dt);
    this.speed = speed;
    return true;
  }

  /** Returns true if this blow killed it. */
  hit(damage: number, zone: HitZone, from: THREE.Vector3) {
    if (this.dead) return false;
    this.flinch = 1;
    this.resting = false;
    this.health -=
      zone === "head" ? damage * 4 : zone === "legs" ? damage * 0.55 : damage;
    if (this.health > 0) return false;
    this.dead = true;
    this.calling = 0;
    this.route = [];
    this.death = this.faces(from, Math.PI / 2) ? "back" : "front";
    return true;
  }

  fire() {
    this.recoil = 1;
  }

  muzzle() {
    return new THREE.Vector3(
      this.position.x + Math.sin(this.heading) * 0.8,
      this.position.y + (this.crouching ? 0.95 : 1.4),
      this.position.z + Math.cos(this.heading) * 0.8,
    );
  }

  /** A wounded leg or a hole in the side slows anyone down. */
  get limp() {
    return this.health < 100 ? 0.45 : 1;
  }

  animate(dt: number) {
    // A body that has finished falling is left as it lies.
    if (this.dead && (this.fallen += dt) > 2) return;
    // The rifle drops from its hands, or it would stick up from the body.
    if (this.gun && this.fallen > 0.2) this.gun.visible = false;
    this.recoil = Math.max(0, this.recoil - dt * 8);
    this.group.rotation.y = this.heading;
    this.clock += dt;
    this.flinch = Math.max(0, this.flinch - dt * 2.5);
    this.animator.update(dt, {
      ...IDLE_INPUT,
      motion: this.dead ? "dead" : "move",
      vz: this.speed,
      crouch: this.crouching || this.resting ? 1 : 0,
      flinch: this.flinch,
      recoil: this.recoil,
      death: this.death,
    });
    const { pose } = this.animator;
    const standing = !this.dead && this.speed === 0;
    // Looking about, shifting weight: nobody stands like a post.
    if (standing) {
      pose.head.y +=
        Math.sin(this.clock * 0.7) * Math.sin(this.clock * 0.23) * 0.9;
      pose.hips.x += Math.sin(this.clock * 0.4) * 0.03;
    }
    const talking =
      standing && this.partner && !this.partner.dead && !this.cowering;
    if (this.kind === "goon" && !this.dead) {
      // Off guard, the rifle is let down to point at the ground.
      if (this.suspicion === 0 && this.calling === 0) {
        pose.gunRot.x += 0.55;
        pose.gun.y -= 0.14;
        pose.handR.y -= 0.14;
        pose.handL.y -= 0.34;
      }
      if (this.calling > 0) pose.handL.set(0.1, 0.36, 0.12);
      this.rig.apply(pose);
    }
    if (this.kind === "civilian" && !this.dead) {
      // No gun to hold, so the arms hang, swing, or cover the head.
      const swing =
        Math.sin(this.animator.phase * Math.PI * 2) *
        0.18 *
        Math.min(1, this.speed);
      if (this.cowering) {
        pose.handL.set(0.14, 0.42, 0.1);
        pose.handR.set(-0.14, 0.42, 0.1);
      } else {
        pose.handL.set(0.25, -0.32, 0.03 - swing);
        pose.handR.set(-0.25, -0.32, 0.03 + swing);
        // Hands move with the talk.
        if (talking) {
          const wave = Math.max(0, Math.sin(this.clock * 1.3));
          pose.handR.set(-0.2, -0.3 + wave * 0.32, 0.05 + wave * 0.25);
        }
      }
      this.rig.apply(pose);
    }
  }

  dispose() {
    this.group.removeFromParent();
  }
}

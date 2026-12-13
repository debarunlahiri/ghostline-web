import * as THREE from "three";
import { DIFFICULTY, type Difficulty, type HitZone } from "./config";
import type { NavGrid } from "./nav";

const CHEST = 1.35;

const geometries = {
  head: new THREE.SphereGeometry(0.16, 18, 14),
  visor: new THREE.BoxGeometry(0.22, 0.05, 0.05),
  neck: new THREE.CylinderGeometry(0.055, 0.065, 0.1, 10),
  chest: new THREE.CapsuleGeometry(0.2, 0.2, 6, 14),
  waist: new THREE.CapsuleGeometry(0.12, 0.14, 4, 10),
  hips: new THREE.CapsuleGeometry(0.13, 0.12, 4, 10),
  upperLimb: new THREE.CapsuleGeometry(0.075, 0.3, 4, 8),
  lowerLimb: new THREE.CapsuleGeometry(0.06, 0.34, 4, 8),
  foot: new THREE.BoxGeometry(0.12, 0.08, 0.26),
  gun: new THREE.BoxGeometry(0.07, 0.11, 0.6),
};

const visorMaterial = new THREE.MeshBasicMaterial({ color: 0x1a0d0d });
const gunMaterial = new THREE.MeshStandardMaterial({ color: 0x15161c, roughness: 0.5, metalness: 0.6 });

export class Bot {
  readonly group = new THREE.Group();
  readonly hitMeshes: THREE.Mesh[] = [];
  health = 100;
  dead = false;

  private readonly skin = new THREE.MeshStandardMaterial({
    color: 0xd9b9b2,
    roughness: 0.45,
    metalness: 0.3,
    emissive: 0x551008,
  });
  private age = 0;
  private deathTime = 0;
  private strafeDirection = Math.random() < 0.5 ? -1 : 1;
  private strafeTimer = 0;
  /** Hunters head for the player; the rest wander until they spot them. */
  private readonly hunter = Math.random() < 0.65;
  private readonly preferredRange = 6 + Math.random() * 9;
  private path: THREE.Vector3[] = [];
  private repathTimer = Math.random();
  private heading = 0;
  private walkPhase = 0;
  private walkAmount = 0;
  private readonly legs: THREE.Group[] = [];
  private seenFor = 0;
  private cooldown = 0;
  private flinch = 0;

  constructor(spawn: THREE.Vector3) {
    this.group.position.copy(spawn);
    this.group.rotation.order = "YXZ";

    const part = (
      geometry: THREE.BufferGeometry,
      zone: HitZone,
      x: number,
      y: number,
      z: number,
      rx = 0,
      rz = 0,
      parent: THREE.Group = this.group,
    ) => {
      const mesh = new THREE.Mesh(geometry, this.skin);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, 0, rz);
      mesh.userData.zone = zone;
      mesh.userData.bot = this;
      parent.add(mesh);
      this.hitMeshes.push(mesh);
      return mesh;
    };

    // The bot faces +z in local space.
    part(geometries.head, "head", 0, 1.72, 0);
    part(geometries.neck, "body", 0, 1.56, 0);
    part(geometries.chest, "body", 0, 1.33, 0).scale.set(1, 1, 0.7);
    part(geometries.waist, "body", 0, 1.08, 0);
    part(geometries.hips, "body", 0, 0.93, 0, 0, Math.PI / 2);
    for (const side of [-1, 1]) {
      // Each leg hangs from a hip pivot so it can swing.
      const leg = new THREE.Group();
      leg.position.set(side * 0.14, 0.9, 0);
      this.group.add(leg);
      this.legs.push(leg);
      part(geometries.upperLimb, "legs", 0, -0.22, 0, 0, side * 0.09, leg);
      part(geometries.lowerLimb, "legs", side * 0.05, -0.62, 0, 0, side * 0.08, leg);
      part(geometries.foot, "legs", side * 0.07, -0.86, 0.05, 0, 0, leg);
      part(geometries.upperLimb, "body", side * 0.29, 1.27, 0.08, -0.6, side * 0.2);
      part(geometries.lowerLimb, "body", side * 0.19, 1.19, 0.3, -1.45, side * -0.55);
    }

    const visor = new THREE.Mesh(geometries.visor, visorMaterial);
    visor.position.set(0, 1.74, 0.135);
    const gun = new THREE.Mesh(geometries.gun, gunMaterial);
    gun.position.set(0.06, 1.24, 0.45);
    this.group.add(visor, gun);
    this.group.scale.setScalar(0.01);
  }

  get position() {
    return this.group.position;
  }

  get removable() {
    return this.dead && this.deathTime > 1.1;
  }

  /** Returns true when this hit kills the bot. */
  hit(damage: number): boolean {
    if (this.dead) return false;
    this.health -= damage;
    this.flinch = 1;
    if (this.health > 0) return false;
    this.dead = true;
    return true;
  }

  /** Moves and aims the bot. Returns a shot result when it fires this frame. */
  update(
    dt: number,
    eye: THREE.Vector3,
    playerSpeed: number,
    difficulty: Difficulty,
    solids: THREE.Box3[],
    combat: boolean,
    nav: NavGrid,
    others: Bot[],
  ): { hit: boolean; damage: number; distance: number; muzzle: THREE.Vector3 } | null {
    this.age += dt;
    this.flinch = Math.max(0, this.flinch - dt * 6);
    this.skin.emissive.setHex(this.flinch > 0.3 ? 0xffffff : 0x551008);

    if (this.dead) {
      this.deathTime += dt;
      const fall = Math.min(this.deathTime * 3.2, 1);
      this.group.rotation.x = (-fall * fall * Math.PI) / 2;
      this.group.position.y = fall * 0.12;
      return null;
    }

    this.group.scale.setScalar(Math.min(1, this.age * 5));
    const settings = DIFFICULTY[difficulty];
    const from = new THREE.Vector3(this.position.x, CHEST, this.position.z);
    const distance = from.distanceTo(eye);
    const visible = hasLineOfSight(from, eye, solids);
    const engaged = combat && visible && distance < 24;

    const toPlayer = new THREE.Vector3(eye.x - this.position.x, 0, eye.z - this.position.z).normalize();
    const move = new THREE.Vector3();
    if (engaged) {
      // Strafe, closing in or backing off to keep a preferred range.
      this.path = [];
      // Search again as soon as the player is out of sight.
      this.repathTimer = 0;
      this.strafeTimer -= dt;
      if (this.strafeTimer <= 0) {
        this.strafeDirection *= -1;
        this.strafeTimer = 0.45 + Math.random() * 1.1;
      }
      const approach = distance > this.preferredRange ? 0.7 : distance < 4 ? -0.8 : 0;
      move
        .set(toPlayer.z * this.strafeDirection, 0, -toPlayer.x * this.strafeDirection)
        .addScaledVector(toPlayer, approach)
        .normalize();
    } else {
      this.repathTimer -= dt;
      const chasing = combat && this.hunter;
      if (this.repathTimer <= 0) {
        const goal = chasing ? new THREE.Vector3(eye.x, 0, eye.z) : nav.randomPointNear(this.position, 12);
        this.path = goal ? nav.path(this.position, goal) : [];
        // Spread repaths out so the bots do not all search on one frame.
        this.repathTimer = (chasing ? 1.2 : 4) + Math.random();
      }
      // Skip waypoints that can be walked past in a straight line.
      while (this.path.length > 1 && nav.isClear(this.position, this.path[1])) this.path.shift();
      if (this.path.length > 0) {
        move.subVectors(this.path[0], this.position).setY(0);
        if (move.length() < 0.4) {
          this.path.shift();
          // Arrived: pick somewhere new soon instead of standing still.
          if (this.path.length === 0) this.repathTimer = Math.min(this.repathTimer, 0.5);
        }
        move.normalize();
      }
    }

    const speed = settings.speed * (engaged ? 0.8 : 1) * (this.flinch > 0 ? 0.4 : 1);
    const before = this.position.clone();
    if (move.lengthSq() > 0 && this.age > 0.3 && !this.step(move.x * speed * dt, move.z * speed * dt, nav)) {
      this.strafeDirection *= -1;
      this.strafeTimer = 0.5;
      this.repathTimer = 0;
    }
    this.separate(others, nav, dt);
    this.animateLegs(before.distanceTo(this.position), dt);

    // Face the player when fighting, otherwise face where it is walking.
    const facing = engaged || move.lengthSq() === 0 ? toPlayer : move;
    const wanted = Math.atan2(facing.x, facing.z);
    const turn = Math.atan2(Math.sin(wanted - this.heading), Math.cos(wanted - this.heading));
    this.heading += turn * Math.min(1, dt * 9);
    this.group.rotation.y = this.heading;

    if (!combat || !visible) {
      this.seenFor = 0;
      return null;
    }
    this.seenFor += dt;
    this.cooldown -= dt;
    // Only fire once it has actually turned toward the player.
    const aimed = Math.abs(turn) < 0.6 && engaged;
    if (!aimed || this.seenFor < settings.reaction || this.cooldown > 0) return null;

    this.cooldown = 0.55 + Math.random() * 0.6;
    const chance = settings.accuracy * THREE.MathUtils.clamp(14 / distance, 0.35, 1.2) * (playerSpeed > 3 ? 0.6 : 1);
    this.group.updateMatrixWorld(true);
    const muzzle = new THREE.Vector3(0.06, 1.24, 0.78).applyMatrix4(this.group.matrixWorld);
    return { hit: Math.random() < chance, damage: settings.damage, distance, muzzle };
  }

  /** Moves if it can, sliding along whatever is in the way. */
  private step(dx: number, dz: number, nav: NavGrid): boolean {
    const { x, z } = this.position;
    for (const [sx, sz] of [
      [dx, dz],
      [dx, 0],
      [0, dz],
    ]) {
      if ((sx || sz) && nav.isFree(x + sx, z + sz)) {
        this.position.set(x + sx, 0, z + sz);
        return true;
      }
    }
    return false;
  }

  private separate(others: Bot[], nav: NavGrid, dt: number) {
    for (const other of others) {
      if (other === this || other.dead) continue;
      const dx = this.position.x - other.position.x;
      const dz = this.position.z - other.position.z;
      const gap = Math.hypot(dx, dz);
      if (gap > 0.001 && gap < 0.9) this.step((dx / gap) * dt, (dz / gap) * dt, nav);
    }
  }

  private animateLegs(travelled: number, dt: number) {
    this.walkPhase += travelled * 3.4;
    this.walkAmount = THREE.MathUtils.damp(this.walkAmount, travelled > 0.005 ? 1 : 0, 8, dt);
    this.legs.forEach((leg, i) => {
      leg.rotation.x = Math.sin(this.walkPhase + i * Math.PI) * 0.6 * this.walkAmount;
    });
  }

  dispose() {
    this.group.removeFromParent();
    this.skin.dispose();
  }
}

export function hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3, solids: THREE.Box3[]): boolean {
  const direction = to.clone().sub(from);
  const distance = direction.length();
  const ray = new THREE.Ray(from, direction.normalize());
  const point = new THREE.Vector3();
  return !solids.some((solid) => ray.intersectBox(solid, point) && point.distanceTo(from) < distance);
}

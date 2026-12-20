import * as THREE from "three";
import type { WeaponSpec } from "./arsenal";
import type { Bot } from "./bots";
import type { HitZone } from "./config";
import type { Effects } from "./effects";

const GRAVITY = 9.8;
const MAX_RANGE = 150;
/** Distance over which the tracer blends from the muzzle onto the real path. */
const CONVERGE = 10;

/** One trigger pull, shared by every pellet it fires. */
export interface Shot {
  weapon: WeaponSpec;
  hit: boolean;
  head: boolean;
}

interface Bullet {
  shot: Shot;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  travelled: number;
  muzzleOffset: THREE.Vector3;
  tail: THREE.Vector3;
}

/** Bullets with travel time and drop, swept segment by segment each frame. */
export class Ballistics {
  private bullets: Bullet[] = [];
  private readonly raycaster = new THREE.Raycaster();

  constructor(private readonly effects: Effects) {}

  fire(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    muzzle: THREE.Vector3,
    shot: Shot,
  ) {
    this.bullets.push({
      shot,
      position: origin.clone(),
      velocity: direction.clone().multiplyScalar(shot.weapon.muzzleVelocity),
      travelled: 0,
      muzzleOffset: muzzle.clone().sub(origin),
      tail: muzzle.clone(),
    });
  }

  clear() {
    this.bullets = [];
  }

  update(
    dt: number,
    solids: THREE.Box3[],
    bots: Bot[],
    onBot: (
      bot: Bot,
      zone: HitZone,
      distance: number,
      shot: Shot,
      from: THREE.Vector3,
    ) => void,
  ) {
    for (const bot of bots) bot.group.updateMatrixWorld(true);

    this.bullets = this.bullets.filter((bullet) => {
      bullet.velocity.y -= GRAVITY * dt;
      const length = bullet.velocity.length() * dt;
      const direction = bullet.velocity.clone().normalize();
      const ray = new THREE.Ray(bullet.position, direction);

      let distance = length;
      let struck: THREE.Box3 | null = null;
      const point = new THREE.Vector3();
      for (const solid of solids) {
        if (!ray.intersectBox(solid, point)) continue;
        const d = point.distanceTo(bullet.position);
        if (d <= distance) {
          distance = d;
          struck = solid;
        }
      }

      this.raycaster.set(bullet.position, direction);
      this.raycaster.far = distance;
      const meshes = bots
        .filter((bot) => !bot.dead)
        .flatMap((bot) => bot.hitMeshes);
      const [first] = this.raycaster.intersectObjects(meshes, false);
      if (first) distance = first.distance;

      const end = ray.at(distance, new THREE.Vector3());
      bullet.travelled += distance;
      const blend = Math.max(0, 1 - bullet.travelled / CONVERGE);
      const head = end.clone().addScaledVector(bullet.muzzleOffset, blend);
      this.effects.tracer(bullet.tail, head, "friendly");
      bullet.tail.copy(head);
      bullet.position.copy(end);

      if (first) {
        this.effects.impact(end, "bot");
        onBot(
          first.object.userData.bot as Bot,
          first.object.userData.zone as HitZone,
          bullet.travelled,
          bullet.shot,
          end.clone().addScaledVector(direction, -bullet.travelled),
        );
        return false;
      }
      if (struck) {
        this.effects.wallHit(end, faceNormal(end, struck));
        return false;
      }
      return bullet.travelled < MAX_RANGE;
    });
  }
}

/** Outward normal of the box face the point lies on. */
function faceNormal(point: THREE.Vector3, box: THREE.Box3): THREE.Vector3 {
  const normal = new THREE.Vector3();
  let best = Infinity;
  (["x", "y", "z"] as const).forEach((axis) => {
    for (const [face, sign] of [
      [box.min[axis], -1],
      [box.max[axis], 1],
    ]) {
      const gap = Math.abs(point[axis] - face);
      if (gap < best) {
        best = gap;
        normal.set(0, 0, 0)[axis] = sign;
      }
    }
  });
  return normal;
}

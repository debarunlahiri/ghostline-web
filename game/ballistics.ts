import * as THREE from "three";
import type { WeaponSpec } from "./arsenal";
import { METAL } from "./level/types";
import type { Bot } from "./bots";
import { firstBlock } from "./bots/sight";
import type { HitZone } from "./config";
import type { Effects } from "./effects";

/** Stronger than real, and the rounds slower, so that drop and lead show. */
const GRAVITY = 15;
const MAX_RANGE = 150;
/** Distance over which the tracer blends from the muzzle onto the real path. */
const CONVERGE = 10;
/** How far ahead the gun itself must have a clear path, for edges of cover. */
const COVER_REACH = 2.5;

/** One trigger pull, shared by every pellet it fires. */
export interface Shot {
  weapon: WeaponSpec;
  hit: boolean;
  head: boolean;
  /** Fired from a scoped weapon without looking through the scope. */
  noScope: boolean;
}

interface Bullet {
  shot: Shot;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  travelled: number;
  muzzleOffset: THREE.Vector3;
  tail: THREE.Vector3;
  /** Enemies already passed through. */
  passed: Set<Bot>;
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
    solids: THREE.Box3[],
  ) {
    // Bullets fly from the eye, which can see past an edge the gun is still
    // behind. So the path from the gun has to be clear too.
    const ahead = origin.clone().addScaledVector(direction, COVER_REACH);
    const seen = firstBlock(origin, ahead, solids)?.distance ?? COVER_REACH;
    // Right up against a wall, the bullet's own sweep hits it where aimed.
    if (seen > 1) {
      const aim = origin.clone().addScaledVector(direction, seen - 0.05);
      const block =
        firstBlock(origin, muzzle, solids) ?? firstBlock(muzzle, aim, solids);
      if (block) {
        this.effects.tracer(muzzle, block.point, "friendly");
        this.effects.wallHit(
          block.point,
          faceNormal(block.point, block.solid),
        );
        return;
      }
    }
    this.bullets.push({
      shot,
      position: origin.clone(),
      velocity: direction.clone().multiplyScalar(shot.weapon.muzzleVelocity),
      travelled: 0,
      muzzleOffset: muzzle.clone().sub(origin),
      tail: muzzle.clone(),
      passed: new Set(),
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
      /** Enemies this round went through to get here. */
      through: number,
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
        .filter((bot) => !bot.dead && !bullet.passed.has(bot))
        .flatMap((bot) => bot.hitMeshes);
      // Nearest first. A rifle or sniper round carries on through some of them.
      let stopped = false;
      for (const hit of this.raycaster.intersectObjects(meshes, false)) {
        const bot = hit.object.userData.bot as Bot;
        if (bullet.passed.has(bot)) continue;
        const through = bullet.passed.size;
        bullet.passed.add(bot);
        this.effects.impact(hit.point, "bot");
        const travelled = bullet.travelled + hit.distance;
        onBot(
          bot,
          hit.object.userData.zone as HitZone,
          travelled,
          bullet.shot,
          hit.point.clone().addScaledVector(direction, -travelled),
          through,
        );
        if (through >= (bullet.shot.weapon.pierce ?? 0)) {
          distance = hit.distance;
          stopped = true;
          break;
        }
      }

      const end = ray.at(distance, new THREE.Vector3());
      bullet.travelled += distance;
      const blend = Math.max(0, 1 - bullet.travelled / CONVERGE);
      const head = end.clone().addScaledVector(bullet.muzzleOffset, blend);
      this.effects.tracer(bullet.tail, head, "friendly", 0.6);
      if (bullet.shot.weapon.scope)
        this.effects.tracer(bullet.tail, head, "vapour", 0.8);
      bullet.tail.copy(head);
      bullet.position.copy(end);

      if (stopped) return false;
      if (struck) {
        const normal = faceNormal(end, struck);
        this.effects.wallHit(end, normal, METAL.has(struck));
        // A shallow strike throws sparks on along the surface.
        if (Math.abs(direction.dot(normal)) < 0.35)
          this.effects.ricochet(end, direction.clone().reflect(normal));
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
